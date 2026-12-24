import {
  execFile,
  spawn,
  type ChildProcess,
  type SpawnOptions,
} from 'node:child_process'
import { promisify } from 'node:util'
import contain from 'licia/contain'
import isWindows from 'licia/isWindows'

const execFileAsync = promisify(execFile)

/**
 * Node refuses to spawn `.cmd` / `.bat` on Windows unless a shell is used
 * (CVE-2024-27980). Quote only paths that contain spaces: wrapping a bare
 * `npm.cmd` makes npm resolve its CLI from the current directory.
 */
function shellFile(file: string) {
  if (!isWindows) return file
  if (contain(file, ' ')) return `"${file}"`
  return file
}

export function spawnCommand(
  file: string,
  args: string[],
  options: SpawnOptions,
): ChildProcess {
  return spawn(shellFile(file), args, {
    ...options,
    shell: isWindows,
  })
}

export function execCommand(
  file: string,
  args: string[],
  options: {
    encoding: 'utf8'
    timeout?: number
    windowsHide?: boolean
  },
) {
  return execFileAsync(shellFile(file), args, {
    ...options,
    shell: isWindows,
  })
}
