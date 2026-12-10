export type ModelSize = 'small' | 'medium'

export type RemoveMode = 'ai' | 'chroma'

type BgRemoverStage = 'download' | 'inference'

export type BgRemoverProgress = {
  stage: BgRemoverStage
  current: number
  total: number
}

/** The browser's own screen color picker. */
export interface EyeDropperResult {
  sRGBHex: string
}

export interface EyeDropper {
  open(options?: { signal?: AbortSignal }): Promise<EyeDropperResult>
}

declare global {
  interface Window {
    EyeDropper?: new () => EyeDropper
  }
}
