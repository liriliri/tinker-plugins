import clamp from 'licia/clamp'
import fileSize from 'licia/fileSize'
import find from 'licia/find'
import lowerCase from 'licia/lowerCase'
import map from 'licia/map'
import trim from 'licia/trim'
import { createPluginMcpApi } from 'tinker-share/lib/mcp'
import { errorMessage } from 'tinker-share/lib/util'
import type { ErrorCode } from '../common/errors'
import type { DownloadSource } from '../common/types'
import type { Store } from './store'

const DOWNLOAD_SOURCES: DownloadSource[] = [
  'modelscope',
  'huggingface',
  'mirror',
]

const ERROR_MESSAGES: Record<ErrorCode, string> = {
  emptyText: 'text is required',
  noAudioData: 'No audio data received',
  runtimeMissing: 'audiocpp-static runtime is not available',
  modelsRequired: 'Model is missing. Call download_model first.',
  modelUnsupported: 'Unsupported model',
  modelMissing:
    'Model file is missing. Call download_model and wait until it is installed.',
  generateFailed:
    'Generation failed. Check ~/.tinker/tinker-sound-effect/logs for details.',
  engineStartTimeout: 'Engine start timed out',
  textTooLong: 'text is too long (max 4000 characters)',
  cancelled: 'Generation was cancelled',
  portUnavailable: 'Could not allocate a local port',
  translateMissing: 'tinker-translate is not installed',
  translateFailed: 'Translation failed',
}

export function createMcpApi(getStore: () => Store) {
  return createPluginMcpApi(getStore, {
    list_models: listModels,
    download_model: downloadModel,
    generate: generate,
    list_audios: listAudios,
    cancel_generate: cancelGenerate,
  })
}

function describeError(err: unknown): string {
  const message = errorMessage(err)
  const mapped: string | undefined = ERROR_MESSAGES[message as ErrorCode]
  return mapped || message
}

function listModels(store: Store) {
  const models = store.refreshModels()
  return {
    defaultModel: store.selectedModelId,
    models: map(models, (model) => ({
      id: model.id,
      name: model.name,
      family: model.family,
      precision: model.precision,
      size: model.size,
      sizeText: fileSize(model.size),
      installed: model.installed,
      installedPath: model.installedPath,
    })),
  }
}

async function downloadModel(
  store: Store,
  args: { model_id?: string; source?: string },
) {
  const modelId = trim(args.model_id || '') || store.selectedModelId
  const source = resolveSource(args.source)

  try {
    return await store.downloadModel(modelId, source)
  } catch (err) {
    throw new Error(describeError(err))
  }
}

async function generate(
  store: Store,
  args: {
    text?: string
    duration_sec?: number
    negative_prompt?: string
    model_id?: string
    output_path?: string
  },
) {
  const text = trim(args.text || '')
  if (!text) throw new Error('text is required')

  const durationSec = clamp(
    Math.round(args.duration_sec ?? store.durationSec),
    1,
    30,
  )
  const negativePrompt = trim(args.negative_prompt ?? store.negativePrompt)
  const modelId = trim(args.model_id || '') || store.selectedModelId
  const outputPath = trim(args.output_path || '')

  try {
    const model = store.findReadyModel(modelId)

    store.applyDraft({
      text,
      durationSec,
      negativePrompt,
    })
    if (model.id !== store.selectedModelId) store.selectModel(model.id)

    const item = await store.generateAudio({
      text,
      durationSec,
      negativePrompt: negativePrompt || undefined,
      model,
    })
    const filePath = outputPath
      ? await store.saveAudioTo(item.id, outputPath)
      : item.audioPath

    return {
      id: item.id,
      text: item.text,
      path: filePath,
      mimeType: 'audio/wav',
      durationSec,
      modelId: model.id,
    }
  } catch (err) {
    throw new Error(describeError(err))
  }
}

function listAudios(store: Store) {
  return {
    audios: map(store.audios, (item) => ({
      id: item.id,
      text: item.text,
      path: item.audioPath,
      mimeType: 'audio/wav',
    })),
  }
}

function cancelGenerate(store: Store) {
  store.cancelGenerate()
  return {
    cancelled: true,
  }
}

function resolveSource(source?: string): DownloadSource | undefined {
  if (!source) return undefined
  const key = lowerCase(trim(source))
  const match = find(DOWNLOAD_SOURCES, (item) => item === key)
  if (!match) {
    throw new Error(
      `Unknown download source: ${source}. Use modelscope, huggingface, or mirror.`,
    )
  }
  return match
}
