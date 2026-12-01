import { existsSync } from 'node:fs'
import fs from 'node:fs/promises'
import { homedir } from 'node:os'
import path from 'node:path'
import contain from 'licia/contain'
import endWith from 'licia/endWith'
import isWindows from 'licia/isWindows'
import map from 'licia/map'
import rtrim from 'licia/rtrim'
import some from 'licia/some'
import type { IShellSetupPreview, IShellSetupResult } from '../common/types'
import { getFnmBinaryPath } from './fnm'

const BEGIN = '# >>> tinker-node-manager >>>'
const END = '# <<< tinker-node-manager <<<'
const STABLE_DIR = path.join(homedir(), '.tinker', 'tinker-node-manager', 'bin')

interface IShellTarget {
  shell: string
  rcPath: string
}

function shellName(shellPath: string) {
  const base = path.basename(shellPath).toLowerCase()
  if (contain(base, 'zsh')) return 'zsh'
  if (contain(base, 'bash')) return 'bash'
  if (contain(base, 'fish')) return 'fish'
  if (contain(base, 'pwsh') || contain(base, 'powershell')) return 'powershell'
  return base || 'sh'
}

function detectShell() {
  const fromEnv = process.env.SHELL || ''
  const name = shellName(fromEnv)
  if (isWindows) {
    if (name === 'bash' || name === 'zsh' || name === 'fish') return name
    return 'powershell'
  }
  return fromEnv ? name : 'zsh'
}

function envDir(key: string, fallback = '') {
  return process.env[key] || fallback
}

function candidatePaths(base: string, rest: string[]) {
  if (!base) return []
  return [path.join(base, ...rest)]
}

function detectPwsh() {
  const candidates = [
    ...candidatePaths(envDir('LOCALAPPDATA'), [
      'Microsoft',
      'WindowsApps',
      'pwsh.exe',
    ]),
    ...candidatePaths(envDir('ProgramFiles', 'C:\\Program Files'), [
      'PowerShell',
      '7',
      'pwsh.exe',
    ]),
    ...candidatePaths(envDir('ProgramFiles(x86)', 'C:\\Program Files (x86)'), [
      'PowerShell',
      '7',
      'pwsh.exe',
    ]),
  ]
  return some(candidates, existsSync)
}

function detectGitBash() {
  const candidates = [
    ...candidatePaths(envDir('ProgramFiles', 'C:\\Program Files'), [
      'Git',
      'bin',
      'bash.exe',
    ]),
    ...candidatePaths(envDir('ProgramFiles(x86)', 'C:\\Program Files (x86)'), [
      'Git',
      'bin',
      'bash.exe',
    ]),
    ...candidatePaths(envDir('LOCALAPPDATA'), [
      'Programs',
      'Git',
      'bin',
      'bash.exe',
    ]),
  ]
  return some(candidates, existsSync)
}

function resolvePowerShellProfile(home: string) {
  const docs = path.join(home, 'Documents')
  const pwsh = path.join(docs, 'PowerShell', 'Microsoft.PowerShell_profile.ps1')
  const winPs = path.join(
    docs,
    'WindowsPowerShell',
    'Microsoft.PowerShell_profile.ps1',
  )
  if (existsSync(winPs) && !existsSync(pwsh)) return winPs
  return pwsh
}

function windowsPowerShellProfile(home: string) {
  return path.join(
    home,
    'Documents',
    'WindowsPowerShell',
    'Microsoft.PowerShell_profile.ps1',
  )
}

function pwshProfile(home: string) {
  return path.join(
    home,
    'Documents',
    'PowerShell',
    'Microsoft.PowerShell_profile.ps1',
  )
}

function resolveRcPath(shell: string, home: string) {
  if (shell === 'powershell') return resolvePowerShellProfile(home)
  if (shell === 'zsh') return path.join(home, '.zshrc')
  if (shell === 'fish') return path.join(home, '.config', 'fish', 'config.fish')
  if (shell === 'bash') return path.join(home, '.bashrc')
  return path.join(home, '.profile')
}

function resolveWindowsTargets(home: string): IShellTarget[] {
  const targets: IShellTarget[] = [
    { shell: 'powershell', rcPath: windowsPowerShellProfile(home) },
  ]
  if (detectPwsh()) {
    targets.push({ shell: 'powershell', rcPath: pwshProfile(home) })
  }
  if (detectGitBash()) {
    targets.push({ shell: 'bash', rcPath: path.join(home, '.bashrc') })
  }
  return targets
}

function resolveTargets(home: string): IShellTarget[] {
  if (!isWindows) {
    const shell = detectShell()
    return [{ shell, rcPath: resolveRcPath(shell, home) }]
  }
  return resolveWindowsTargets(home)
}

function quotePwsh(filePath: string) {
  return `'${filePath.replace(/'/g, "''")}'`
}

function buildInitBlock(shell: string, fnmBin: string) {
  let body: string
  if (shell === 'powershell') {
    body = `(& ${quotePwsh(fnmBin)} env --shell powershell) | Out-String | Invoke-Expression`
  } else if (shell === 'fish') {
    body = `${JSON.stringify(fnmBin)} env --shell fish | source`
  } else if (shell === 'bash') {
    body = `eval "$(${JSON.stringify(fnmBin)} env --shell bash)"`
  } else if (shell === 'zsh') {
    body = `eval "$(${JSON.stringify(fnmBin)} env --shell zsh)"`
  } else {
    body = `eval "$(${JSON.stringify(fnmBin)} env)"`
  }
  return `${BEGIN}\n${body}\n${END}`
}

function upsertBlock(content: string, block: string) {
  const start = content.indexOf(BEGIN)
  const end = content.indexOf(END)
  let next: string
  if (start !== -1 && end !== -1 && end > start) {
    const before = content.slice(0, start)
    const after = content.slice(end + END.length).replace(/^\n/, '')
    next = `${before}${block}\n${after}`
  } else {
    const base = rtrim(content)
    next = base ? `${base}\n\n${block}\n` : `${block}\n`
  }
  return endWith(next, '\n') ? next : `${next}\n`
}

async function installStableFnm(source: string) {
  await fs.mkdir(STABLE_DIR, { recursive: true })
  const target = path.join(STABLE_DIR, isWindows ? 'fnm.exe' : 'fnm')
  try {
    await fs.unlink(target)
  } catch {
    // missing is fine
  }
  try {
    await fs.symlink(source, target)
  } catch {
    await fs.copyFile(source, target)
    if (!isWindows) await fs.chmod(target, 0o755)
  }
  return target
}

export function getShellSetupPreview(): IShellSetupPreview {
  const home = homedir()
  const targets = resolveTargets(home)
  return {
    shell: targets[0].shell,
    rcPath: targets[0].rcPath,
    rcPaths: map(targets, (target) => target.rcPath),
  }
}

export async function setupShellEnv(): Promise<IShellSetupResult> {
  const source = getFnmBinaryPath()
  const home = homedir()
  const targets = resolveTargets(home)
  const fnmPath = await installStableFnm(source)

  for (const target of targets) {
    const block = buildInitBlock(target.shell, fnmPath)
    await fs.mkdir(path.dirname(target.rcPath), { recursive: true })

    let existing = ''
    try {
      existing = await fs.readFile(target.rcPath, 'utf8')
    } catch {
      existing = ''
    }

    await fs.writeFile(target.rcPath, upsertBlock(existing, block), 'utf8')
  }

  return {
    shell: targets[0].shell,
    rcPath: targets[0].rcPath,
    rcPaths: map(targets, (target) => target.rcPath),
    fnmPath,
  }
}
