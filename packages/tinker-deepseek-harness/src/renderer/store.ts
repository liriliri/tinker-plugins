import { makeAutoObservable, runInAction } from 'mobx'
import i18n from 'i18next'
import isStrBlank from 'licia/isStrBlank'
import BaseStore from 'tinker-share/store/Base'
import { errorMessage } from 'tinker-share/lib/util'
import type { DshEvent, DshPhase } from '../common/types'

const MAX_LOGS = 300

let disposeEvents: (() => void) | null = null

export class Store extends BaseStore {
  phase: DshPhase = 'checking'
  version = ''
  url = ''
  error = ''
  logs: string[] = []
  webReady = false
  toastOpen = false
  toastMsg = ''
  toastType: 'success' | 'error' = 'success'

  constructor() {
    super()
    makeAutoObservable(this)
  }

  get busy() {
    return (
      this.phase === 'checking' ||
      this.phase === 'installing' ||
      this.phase === 'starting'
    )
  }

  get hasLogs() {
    return this.logs.length > 0
  }

  bindEvents() {
    disposeEvents?.()
    disposeEvents = dshApi.onEvent((event: DshEvent) => this.handleEvent(event))
  }

  unbindEvents() {
    disposeEvents?.()
    disposeEvents = null
  }

  handleEvent(event: DshEvent) {
    if (event.type === 'log') {
      this.appendLog(event.text)
      return
    }
    if (event.type === 'exit' && this.phase === 'ready') {
      this.appendLog(`dsh web exited with code ${String(event.code)}`)
      this.webReady = false
      this.phase = 'stopped'
    }
  }

  appendLog(text: string) {
    const lines = text.split(/\r?\n/).filter((line) => !isStrBlank(line))
    if (!lines.length) return
    this.logs = [...this.logs, ...lines].slice(-MAX_LOGS)
  }

  setToastOpen(open: boolean) {
    this.toastOpen = open
  }

  showToast(msg: string, type: 'success' | 'error' = 'success') {
    this.toastMsg = msg
    this.toastType = type
    this.toastOpen = true
  }

  setWebReady(ready: boolean) {
    this.webReady = ready
  }

  setError(message: string) {
    this.error = message
  }

  async bootstrap() {
    runInAction(() => {
      this.phase = 'checking'
      this.error = ''
      this.webReady = false
    })
    try {
      const info = await dshApi.getInfo()
      runInAction(() => {
        this.version = info.version
      })
      if (!info.installed) {
        runInAction(() => {
          this.phase = 'installing'
        })
        const installed = await dshApi.install()
        runInAction(() => {
          this.version = installed.version
        })
      }
      runInAction(() => {
        this.phase = 'starting'
      })
      const server = await dshApi.start()
      runInAction(() => {
        this.url = server.url
        this.phase = 'ready'
      })
    } catch (err) {
      this.fail(err)
    }
  }

  async restart() {
    await dshApi.stop()
    runInAction(() => {
      this.url = ''
      this.webReady = false
    })
    await this.bootstrap()
  }

  async reinstall() {
    runInAction(() => {
      this.phase = 'installing'
      this.error = ''
    })
    try {
      await dshApi.install()
      await this.bootstrap()
    } catch (err) {
      this.fail(err)
    }
  }

  private fail(err: unknown) {
    runInAction(() => {
      this.error = errorMessage(err)
      this.phase = 'error'
    })
  }

  openInBrowser() {
    if (this.url) tinker.openExternal(this.url)
  }

  async copyUrl() {
    if (!this.url) return false
    try {
      dshApi.copyText(this.url)
      this.showToast(i18n.t('urlCopied'))
      return true
    } catch (err) {
      this.showToast(errorMessage(err), 'error')
      return false
    }
  }
}

const store = new Store()
export default store
