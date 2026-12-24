export type DshPhase =
  'checking' | 'installing' | 'starting' | 'ready' | 'stopped' | 'error'

export interface DshInfo {
  installed: boolean
  version: string
  binPath: string
}

export interface DshServer {
  url: string
}

export type DshEvent =
  { type: 'log'; text: string } | { type: 'exit'; code: number | null }
