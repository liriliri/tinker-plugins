import { clipboard, contextBridge } from 'electron'
import Emitter from 'licia/Emitter'
import { DSH_PACKAGE } from '../common/constants'
import { getDshInfo, installDsh } from './dsh'
import { startDshServer, stopDshServer } from './server'
import type { DshEvent } from '../common/types'

const EVENT = 'dsh-event'
const emitter = new Emitter()

function emit(event: DshEvent) {
  emitter.emit(EVENT, event)
}

const api = {
  getInfo: () => getDshInfo(),

  install: async () => {
    await installDsh((text) => emit({ type: 'log', text }))
    const info = await getDshInfo()
    if (!info.binPath) {
      throw new Error(
        `${DSH_PACKAGE} was installed but the dsh binary was not found`,
      )
    }
    return info
  },

  start: async () => {
    const info = await getDshInfo()
    if (!info.binPath) {
      throw new Error('DeepSeek Harness is not installed')
    }
    return startDshServer({
      binPath: info.binPath,
      onLog: (text) => emit({ type: 'log', text }),
      onExit: (code) => emit({ type: 'exit', code }),
    })
  },

  stop: async () => {
    stopDshServer()
  },

  copyText: (text: string) => clipboard.writeText(text),

  onEvent: (listener: (event: DshEvent) => void) => {
    const wrapped = (event: DshEvent) => {
      try {
        listener(event)
      } catch (err) {
        console.error('dsh event listener failed', err)
      }
    }
    emitter.on(EVENT, wrapped)
    return () => {
      emitter.off(EVENT, wrapped)
    }
  },
}

contextBridge.exposeInMainWorld('dshApi', api)

declare global {
  const dshApi: typeof api
}

process.on('exit', () => stopDshServer())
