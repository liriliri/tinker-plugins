import { spawn, type ChildProcess } from 'node:child_process'
import extractUrls from 'licia/extractUrls'
import isStrBlank from 'licia/isStrBlank'
import isWindows from 'licia/isWindows'
import type { DshServer } from '../common/types'
import { spawnCommand } from './command'

const START_TIMEOUT = 60000

/**
 * The dsh server must die with the plugin window. Electron does not run
 * preload exit hooks when a webContents is destroyed, so the child runs
 * inside a shell that watches this process and kills dsh once the parent
 * is gone. A zombie parent still answers kill -0, so its state is checked
 * as well.
 */
const POSIX_WATCHDOG = [
  'parent=$PPID',
  'bin=$1',
  'shift',
  '"$bin" "$@" &',
  'child=$!',
  'while kill -0 "$parent" 2>/dev/null; do',
  '  case "$(ps -o state= -p "$parent" 2>/dev/null)" in',
  '    Z*) break ;;',
  '  esac',
  '  sleep 1',
  'done',
  'kill "$child" 2>/dev/null',
  'wait "$child" 2>/dev/null',
].join('\n')

/** Splits a stream into complete lines, holding back the trailing partial one. */
function lineReader(onLine: (line: string) => void) {
  let buffer = ''
  return (chunk: string) => {
    buffer += chunk
    const lines = buffer.split(/\r?\n/)
    buffer = lines.pop() ?? ''
    lines.forEach(onLine)
  }
}

export interface DshServerOptions {
  binPath: string
  onLog: (line: string) => void
  onExit: (code: number | null) => void
}

let current: ChildProcess | null = null

function killTree(child: ChildProcess) {
  const pid = child.pid
  if (!pid || child.exitCode !== null) return
  try {
    if (isWindows) {
      spawn('taskkill', ['/pid', String(pid), '/T', '/F'], {
        windowsHide: true,
      })
    } else {
      process.kill(-pid, 'SIGTERM')
    }
  } catch {
    try {
      child.kill('SIGTERM')
    } catch {
      // already gone
    }
  }
}

export function stopDshServer() {
  const child = current
  current = null
  if (child) killTree(child)
}

function spawnDsh(binPath: string): ChildProcess {
  const args = ['web', '--no-open', '--port', '0']
  if (isWindows) {
    return spawnCommand(binPath, args, {
      env: process.env,
      windowsHide: true,
    })
  }
  return spawn('/bin/sh', ['-c', POSIX_WATCHDOG, '_', binPath, ...args], {
    detached: true,
    env: process.env,
  })
}

export function startDshServer(options: DshServerOptions): Promise<DshServer> {
  stopDshServer()

  return new Promise((resolve, reject) => {
    const child = spawnDsh(options.binPath)
    current = child

    let settled = false
    let stderr = ''

    const timer = setTimeout(() => {
      if (settled) return
      settled = true
      stopDshServer()
      reject(new Error(stderr.trim() || 'Timed out while starting dsh web'))
    }, START_TIMEOUT)

    const handleLine = (line: string) => {
      if (isStrBlank(line)) return
      options.onLog(line)
      if (settled) return
      const [url] = extractUrls(line)
      if (!url) return
      settled = true
      clearTimeout(timer)
      resolve({ url })
    }

    child.stdout?.setEncoding('utf8')
    child.stdout?.on('data', lineReader(handleLine))
    child.stderr?.setEncoding('utf8')
    const readStderr = lineReader(handleLine)
    child.stderr?.on('data', (chunk: string) => {
      stderr += chunk
      readStderr(chunk)
    })

    child.on('error', (err) => {
      if (settled) return
      settled = true
      clearTimeout(timer)
      reject(err)
    })
    child.on('close', (code) => {
      if (current === child) current = null
      options.onExit(code)
      if (settled) return
      settled = true
      clearTimeout(timer)
      reject(
        new Error(stderr.trim() || 'dsh web exited with code ' + String(code)),
      )
    })
  })
}
