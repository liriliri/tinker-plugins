import { execFile, spawn } from 'node:child_process'
import fs from 'node:fs'
import path from 'node:path'
import { promisify } from 'node:util'
import isWindows from 'licia/isWindows'
import { DSH_PACKAGE } from '../common/constants'
import type { DshInfo } from '../common/types'

const execFileAsync = promisify(execFile)

const BIN_NAMES = isWindows ? ['dsh.cmd', 'dsh.exe', 'dsh'] : ['dsh']

function npmBin() {
  return isWindows ? 'npm.cmd' : 'npm'
}

function isExecutable(file: string) {
  try {
    fs.accessSync(file, fs.constants.X_OK)
    return fs.statSync(file).isFile()
  } catch {
    return false
  }
}

function pathDirs() {
  return (process.env.PATH || '').split(path.delimiter).filter(Boolean)
}

function findBinary(dirs: string[]) {
  for (const dir of dirs) {
    for (const name of BIN_NAMES) {
      const candidate = path.join(dir, name)
      if (isExecutable(candidate)) return candidate
    }
  }
  return null
}

/** Global bin dir of the npm that owns the global prefix. */
async function npmGlobalBinDirs() {
  const dirs: string[] = []
  try {
    const { stdout } = await execFileAsync(npmBin(), ['prefix', '-g'], {
      encoding: 'utf8',
      timeout: 20000,
      windowsHide: true,
    })
    const prefix = (stdout || '').trim()
    if (prefix) {
      dirs.push(prefix)
      if (!isWindows) dirs.push(path.join(prefix, 'bin'))
    }
  } catch {
    // npm unreachable, PATH lookup is the only option
  }
  return dirs
}

async function resolveDshBin() {
  const onPath = findBinary(pathDirs())
  if (onPath) return onPath
  return findBinary(await npmGlobalBinDirs())
}

export async function getDshInfo(): Promise<DshInfo> {
  const binPath = await resolveDshBin()
  if (!binPath) return { installed: false, version: '', binPath: '' }

  let version = ''
  try {
    const { stdout } = await execFileAsync(binPath, ['--version'], {
      encoding: 'utf8',
      timeout: 20000,
      windowsHide: true,
    })
    version = (stdout || '').trim().split(/\r?\n/)[0] || ''
  } catch {
    // binary found but not runnable, reported by the caller
  }
  return { installed: true, version, binPath }
}

export function installDsh(onLog: (line: string) => void): Promise<void> {
  return new Promise((resolve, reject) => {
    const child = spawn(npmBin(), ['install', '-g', DSH_PACKAGE], {
      shell: isWindows,
      env: process.env,
      windowsHide: true,
    })

    let stderr = ''
    child.stdout?.setEncoding('utf8')
    child.stdout?.on('data', (chunk: string) => onLog(chunk.trimEnd()))
    child.stderr?.setEncoding('utf8')
    child.stderr?.on('data', (chunk: string) => {
      stderr += chunk
      onLog(chunk.trimEnd())
    })
    child.on('error', reject)
    child.on('close', (code) => {
      if (code === 0) {
        resolve()
        return
      }
      reject(
        new Error(stderr.trim() || `npm install failed with exit code ${code}`),
      )
    })
  })
}
