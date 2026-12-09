export const ERROR_CODES = [
  'emptyText',
  'noAudioData',
  'runtimeMissing',
  'modelsRequired',
  'modelUnsupported',
  'modelMissing',
  'generateFailed',
  'engineStartTimeout',
  'textTooLong',
  'cancelled',
  'portUnavailable',
  'translateMissing',
  'translateFailed',
] as const

export type ErrorCode = (typeof ERROR_CODES)[number]
