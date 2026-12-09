import { makeAutoObservable, runInAction } from 'mobx'
import clamp from 'licia/clamp'
import filter from 'licia/filter'
import find from 'licia/find'
import isErr from 'licia/isErr'
import isObj from 'licia/isObj'
import isStr from 'licia/isStr'
import isStrBlank from 'licia/isStrBlank'
import raf from 'licia/raf'
import some from 'licia/some'
import toNum from 'licia/toNum'
import trim from 'licia/trim'
import uuid from 'licia/uuid'
import BaseStore, { storage } from 'tinker-share/store/Base'
import { errorMessage } from 'tinker-share/lib/util'
import { DEFAULT_MODEL_ID } from '../common/catalog'
import type { DownloadSource, ModelStatus } from '../common/types'
import { createMcpApi } from './mcp'
import type { AudioItem, GenerateTask } from './types'

const STORAGE_TEXT = 'text'
const STORAGE_DURATION = 'durationSec'
const STORAGE_NEGATIVE = 'negativePrompt'
const TRANSLATE_PLUGIN = 'tinker-translate'

function storedStr(key: string, fallback = '') {
  const value = storage.get(key)
  return isStr(value) ? value : fallback
}

interface TaskWaiter {
  resolve: (item: AudioItem) => void
  reject: (err: unknown) => void
}

export class Store extends BaseStore {
  readonly mcp = createMcpApi(() => this)

  text = storedStr(
    STORAGE_TEXT,
    'A wooden door creaks open slowly in a quiet hallway',
  )
  durationSec = clamp(toNum(storage.get(STORAGE_DURATION)) || 8, 1, 30)
  negativePrompt = storedStr(STORAGE_NEGATIVE)

  models: ModelStatus[] = []
  selectedModelId = DEFAULT_MODEL_ID
  downloadSource: DownloadSource = 'modelscope'

  audios: AudioItem[] = []
  tasks: GenerateTask[] = []
  isDownloading = false
  isTranslating = false
  hasTranslatePlugin = false
  toastOpen = false
  toastMsg = ''

  private cancelRequested = false
  private running = false
  private taskWaiters = new Map<string, TaskWaiter>()

  constructor() {
    super()
    makeAutoObservable(this, {
      mcp: false,
      cancelRequested: false,
      running: false,
      taskWaiters: false,
    } as Record<string, false>)
  }

  get selectedModel(): ModelStatus | undefined {
    return find(this.models, (m) => m.id === this.selectedModelId)
  }

  get isGenerating() {
    return some(this.tasks, (t) => t.status === 'generating')
  }

  get canGenerate() {
    return !isStrBlank(this.text) && !this.isDownloading
  }

  showError(msg: string) {
    this.toastMsg = msg
    this.toastOpen = false
    raf(() => {
      this.toastOpen = true
    })
  }

  setToastOpen(open: boolean) {
    this.toastOpen = open
  }

  setText(text: string) {
    this.text = text
    storage.set(STORAGE_TEXT, text)
  }

  clearText() {
    this.setText('')
  }

  async pasteText() {
    try {
      const text = await navigator.clipboard.readText()
      if (!isStrBlank(text)) this.setText(text)
    } catch (err) {
      this.showError(errorMessage(err))
    }
  }

  async translateToEnglish() {
    if (isStrBlank(this.text) || this.isTranslating) return

    if (!(await tinker.hasPlugin(TRANSLATE_PLUGIN))) {
      runInAction(() => {
        this.hasTranslatePlugin = false
        this.showError('translateMissing')
      })
      return
    }

    runInAction(() => {
      this.hasTranslatePlugin = true
      this.isTranslating = true
    })

    try {
      await tinker.openPlugin(TRANSLATE_PLUGIN)
      const raw = await tinker.callMcpTool(TRANSLATE_PLUGIN, 'translate', {
        text: this.text,
        source_lang: 'auto',
        target_lang: 'en',
      })
      const translated = parseTranslated(raw)
      runInAction(() => {
        this.setText(translated)
      })
    } catch (err) {
      this.showError(errorMessage(err) || 'translateFailed')
    } finally {
      runInAction(() => {
        this.isTranslating = false
      })
    }
  }

  setDurationSec(sec: number) {
    this.durationSec = clamp(sec, 1, 30)
    storage.set(STORAGE_DURATION, this.durationSec)
  }

  setNegativePrompt(text: string) {
    this.negativePrompt = text
    storage.set(STORAGE_NEGATIVE, text)
  }

  applyDraft(draft: {
    text: string
    durationSec: number
    negativePrompt: string
  }) {
    // MCP runs mirror the request in the UI without touching saved drafts or preferences.
    runInAction(() => {
      this.text = draft.text
      this.durationSec = draft.durationSec
      this.negativePrompt = draft.negativePrompt
    })
  }

  async load() {
    try {
      const [models, settings, hasTranslatePlugin] = await Promise.all([
        soundEffect.listModels(),
        soundEffect.getSettings(),
        tinker.hasPlugin(TRANSLATE_PLUGIN),
      ])
      runInAction(() => {
        this.models = models
        this.downloadSource = settings.downloadSource
        this.selectedModelId = settings.selectedModelId
        this.hasTranslatePlugin = hasTranslatePlugin
      })
    } catch (err) {
      this.showError(errorMessage(err))
    }
  }

  selectModel(id: string) {
    this.selectedModelId = id
    void soundEffect.setSelectedModelId(id)
    this.refreshModels()
  }

  setDownloadSource(source: DownloadSource) {
    this.downloadSource = source
    soundEffect.setDownloadSource(source)
  }

  async downloadSelected() {
    const model = this.selectedModel
    if (!model || this.isDownloading) return

    this.refreshModels()
    if (this.selectedModel?.installed) return

    runInAction(() => {
      this.isDownloading = true
    })

    try {
      await this.downloadModel(this.selectedModelId)
      runInAction(() => {
        this.refreshModels()
        this.isDownloading = false
      })
    } catch (err) {
      runInAction(() => {
        this.showError(errorMessage(err))
        this.isDownloading = false
        this.refreshModels()
      })
    }
  }

  async downloadModel(modelId: string, source?: DownloadSource) {
    const model = find(this.refreshModels(), (m) => m.id === modelId)
    if (!model) throw new Error(`Unknown model: ${modelId}`)
    if (model.installed) {
      return {
        modelId,
        installed: true,
        queued: false,
      }
    }

    const item = soundEffect.getDownloadItem(modelId, source)
    const saveDir = soundEffect.resolveDownloadSaveDir(item)
    await tinker.openPlugin('tinker-downloader')
    await tinker.callMcpTool('tinker-downloader', 'add', {
      url: item.url,
      fileName: item.fileName,
      saveDir,
    })

    return {
      modelId,
      installed: false,
      queued: true,
      url: item.url,
      fileName: item.fileName,
      saveDir,
    }
  }

  refreshModels() {
    this.models = soundEffect.listModels()
    return this.models
  }

  createTask() {
    this.refreshModels()
    if (isStrBlank(this.text)) return
    if (!this.selectedModel?.installed) {
      this.showError('modelsRequired')
      void this.downloadSelected()
      return
    }
    if (!this.canGenerate) return

    void this.enqueueTask(this.text).catch(() => undefined)
  }

  enqueueTask(
    text: string,
    options: {
      durationSec?: number
      negativePrompt?: string
      modelId?: string
    } = {},
  ): Promise<AudioItem> {
    const task: GenerateTask = {
      id: uuid(),
      text: trim(text),
      status: 'wait',
      durationSec: options.durationSec,
      negativePrompt: options.negativePrompt,
      modelId: options.modelId,
    }

    const done = new Promise<AudioItem>((resolve, reject) => {
      this.taskWaiters.set(task.id, { resolve, reject })
    })

    this.tasks = [...this.tasks, task]
    this.toastOpen = false
    void this.processQueue().catch(() => undefined)

    return done
  }

  findReadyModel(modelId: string): ModelStatus {
    const model = find(this.refreshModels(), (m) => m.id === modelId)
    if (!model) {
      throw new Error(
        `Unknown model: ${modelId}. Call list_models for valid ids.`,
      )
    }
    if (!model.installed) {
      throw new Error(
        `Model is not installed: ${modelId}. Call download_model first.`,
      )
    }
    return model
  }

  async generateAudio(options: {
    text: string
    durationSec?: number
    negativePrompt?: string
    model?: ModelStatus
  }): Promise<AudioItem> {
    const text = trim(options.text)
    if (isStrBlank(text)) throw new Error('text is required')

    const model = options.model || this.findReadyModel(this.selectedModelId)
    return this.enqueueTask(text, {
      durationSec: options.durationSec,
      negativePrompt: options.negativePrompt,
      modelId: model.id,
    })
  }

  private async processQueue() {
    if (this.running) return
    this.running = true

    try {
      while (this.tasks.length > 0) {
        const task = this.tasks[0]

        runInAction(() => {
          task.status = 'generating'
          this.cancelRequested = false
        })

        try {
          const result = await soundEffect.generate({
            text: task.text,
            modelId: task.modelId || this.selectedModelId,
            durationSec: task.durationSec ?? this.durationSec,
            negativePrompt: isStrBlank(task.negativePrompt ?? '')
              ? undefined
              : task.negativePrompt,
          })

          const audioUrl = soundEffect.readAudioDataUrl(
            result.audioPath,
            result.mimeType,
          )
          const item: AudioItem = {
            id: uuid(),
            text: task.text,
            audioPath: result.audioPath,
            audioUrl,
          }

          runInAction(() => {
            this.audios = [item, ...this.audios]
            this.tasks = this.tasks.slice(1)
          })
          this.resolveTask(task.id, item)
        } catch (err) {
          const cancelled =
            this.cancelRequested ||
            (isErr(err) &&
              (err.name === 'AbortError' || err.message === 'cancelled')) ||
            err === 'cancelled'
          runInAction(() => {
            if (!cancelled) this.showError(errorMessage(err))
            this.tasks = this.tasks.slice(1)
          })
          this.rejectTask(task.id, err)
        } finally {
          this.cancelRequested = false
        }
      }
    } finally {
      this.running = false
    }
  }

  cancelGenerate() {
    this.cancelRequested = true
    soundEffect.cancelGenerate()

    const pending = this.tasks.filter((t) => t.status === 'wait')
    if (pending.length === 0) return

    this.tasks = this.tasks.filter((t) => t.status !== 'wait')
    for (const task of pending) {
      this.rejectTask(task.id, new Error('cancelled'))
    }
  }

  async removeAudio(id: string) {
    const item = find(this.audios, (a) => a.id === id)
    if (!item) return
    this.audios = filter(this.audios, (a) => a.id !== id)
    await soundEffect.removeTempFile(item.audioPath)
  }

  async saveAudio(id: string) {
    const item = find(this.audios, (a) => a.id === id)
    if (!item) return
    const { filePath, canceled } = await tinker.showSaveDialog({
      defaultPath: 'sfx.wav',
      filters: [{ name: 'WAV', extensions: ['wav'] }],
    })
    if (canceled || !filePath) return
    await soundEffect.saveAudio(item.audioPath, filePath)
  }

  async saveAudioTo(id: string, filePath: string) {
    const item = find(this.audios, (a) => a.id === id)
    if (!item) throw new Error(`Audio not found: ${id}`)
    await soundEffect.saveAudio(item.audioPath, filePath)
    return filePath
  }

  private resolveTask(id: string, item: AudioItem) {
    const waiter = this.taskWaiters.get(id)
    if (!waiter) return
    this.taskWaiters.delete(id)
    waiter.resolve(item)
  }

  private rejectTask(id: string, err: unknown) {
    const waiter = this.taskWaiters.get(id)
    if (!waiter) return
    this.taskWaiters.delete(id)
    waiter.reject(err)
  }
}

function parseTranslated(raw: string) {
  const data = JSON.parse(raw)
  if (!isObj(data)) throw new Error('translateFailed')
  const translated = (data as Record<string, unknown>).translated
  if (!isStr(translated) || isStrBlank(translated)) {
    throw new Error('translateFailed')
  }
  return translated
}

const store = new Store()
export default store
