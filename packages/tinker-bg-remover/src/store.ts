import { makeAutoObservable, observable, runInAction } from 'mobx'
import base64 from 'licia/base64'
import dataUrl from 'licia/dataUrl'
import splitPath from 'licia/splitPath'
import BaseStore, { storage } from 'tinker-share/store/Base'
import { errorMessage, isOnline } from 'tinker-share/lib/util'
import type { BgRemoverProgress, ModelSize, RemoveMode } from './types'
import {
  bytesToDataUrl,
  blobToDataUrl,
  imageDataToDataUrl,
  loadImageData,
  toBlob,
  toPng,
} from './lib/image'
import { removeBackground } from './lib/removeBackground'
import { MODEL_SIZES, MODES } from './lib/options'
import {
  applyChromaKey,
  detectKeyColor,
  hexToRgb,
  restoreChromaOptions,
  type ChromaKeyOptions,
} from './lib/chromaKey'
import {
  afterPaint,
  isAbortError,
  pickImageFileWeb,
  saveBlobWeb,
  storedEnum,
} from './lib/util'

const STORAGE_MODE = 'mode'
const STORAGE_MODEL = 'model'
const STORAGE_CHROMA = 'chroma'

class Store extends BaseStore {
  originalImage: string | null = null
  resultImage: string | null = null
  isProcessing = false
  model: ModelSize = storedEnum(STORAGE_MODEL, MODEL_SIZES, 'medium')
  mode: RemoveMode = storedEnum(STORAGE_MODE, MODES, 'ai')
  chroma: ChromaKeyOptions = restoreChromaOptions(storage.get(STORAGE_CHROMA))
  originalName = ''
  progress: BgRemoverProgress | null = null
  sourceImage: ImageData | null = null
  isPickingColor = false

  constructor() {
    super()
    makeAutoObservable(this, { sourceImage: observable.ref })
  }

  get canApply() {
    return !!this.originalImage && !this.isProcessing
  }

  get displayImage() {
    return this.resultImage || this.originalImage
  }

  async setOriginalImage(dataUrl: string, name = '') {
    this.originalImage = dataUrl
    this.resultImage = null
    this.originalName = name
    this.sourceImage = await loadImageData(dataUrl)
  }

  setModel(model: ModelSize) {
    this.model = model
    this.resultImage = null
    storage.set(STORAGE_MODEL, model)
  }

  setMode(mode: RemoveMode) {
    if (this.mode === mode) return
    this.mode = mode
    this.resultImage = null
    this.isPickingColor = false
    storage.set(STORAGE_MODE, mode)
  }

  updateChroma(patch: Partial<ChromaKeyOptions>) {
    this.chroma = { ...this.chroma, ...patch }
    storage.set(STORAGE_CHROMA, {
      ...this.chroma,
      keyColor: { ...this.chroma.keyColor },
    })
  }

  autoDetectKeyColor() {
    if (!this.sourceImage) return
    this.updateChroma({ keyColor: detectKeyColor(this.sourceImage) })
  }

  setKeyColor(hex: string) {
    this.updateChroma({ keyColor: hexToRgb(hex) })
  }

  /**
   * Pick a color with the browser's own screen picker. Browsers without
   * the EyeDropper API fall back to picking from the image itself.
   */
  async pickColorFromScreen() {
    const Picker = window.EyeDropper
    if (!Picker) {
      this.togglePickColor()
      return
    }

    try {
      const result = await new Picker().open()
      if (result.sRGBHex) this.setKeyColor(result.sRGBHex)
    } catch (err) {
      if (isAbortError(err)) return
      this.togglePickColor()
    }
  }

  togglePickColor() {
    this.isPickingColor = !this.isPickingColor
  }

  pickKeyColorAt(x: number, y: number) {
    const image = this.sourceImage
    if (!image) return
    const px = Math.min(image.width - 1, Math.max(0, Math.floor(x)))
    const py = Math.min(image.height - 1, Math.max(0, Math.floor(y)))
    const offset = (py * image.width + px) * 4
    this.updateChroma({
      keyColor: {
        r: image.data[offset],
        g: image.data[offset + 1],
        b: image.data[offset + 2],
      },
    })
    this.isPickingColor = false
  }

  async applyChromaKey() {
    const image = this.sourceImage
    if (!image || this.isProcessing) return

    this.isProcessing = true

    try {
      // The solver blocks the main thread, so give the browser a frame to
      // paint the loading overlay before the work starts.
      await afterPaint()
      const result = applyChromaKey(image, this.chroma)
      const imageData = new ImageData(
        new Uint8ClampedArray(result.data),
        result.width,
        result.height,
      )
      this.resultImage = imageDataToDataUrl(imageData)
    } catch (err) {
      console.error('Chroma key failed:', errorMessage(err))
    } finally {
      this.isProcessing = false
    }
  }

  async removeBackground() {
    if (!this.originalImage || this.isProcessing) return

    this.isProcessing = true
    this.resultImage = null
    this.progress = null

    try {
      const input = await toBlob(await toPng(this.originalImage))
      const result = await removeBackground(input, this.model, (progress) => {
        runInAction(() => {
          this.progress = progress
        })
      })
      this.resultImage = await blobToDataUrl(result)
    } catch (err) {
      console.error('Background removal failed:', errorMessage(err))
    } finally {
      this.isProcessing = false
      this.progress = null
    }
  }

  async openFile() {
    if (isOnline()) {
      const file = await pickImageFileWeb()
      if (!file) return
      await this.loadBytes(await file.arrayBuffer(), file.name, file.name)
      return
    }

    const result = await tinker.showOpenDialog({
      properties: ['openFile'],
      filters: [
        { name: 'Images', extensions: ['png', 'jpg', 'jpeg', 'webp', 'bmp'] },
      ],
    })

    if (result.canceled || !result.filePaths.length) return

    const filePath = result.filePaths[0]
    const buffer = (await tinker.readFile(filePath)) as unknown as ArrayBuffer
    await this.loadBytes(buffer, filePath, splitPath(filePath).name)
  }

  async saveResult() {
    if (!this.resultImage) return

    const parsed = dataUrl.parse(this.resultImage)

    if (!parsed || !parsed.base64) return

    const buffer = new Uint8Array(base64.decode(parsed.data))
    const { name, ext } = splitPath(this.originalName)
    const fileName = `${name.slice(0, name.length - ext.length)}.png`

    if (isOnline()) {
      await saveBlobWeb(new Blob([buffer], { type: 'image/png' }), fileName)
      return
    }

    const result = await tinker.showSaveDialog({
      defaultPath: fileName,
      filters: [{ name: 'PNG Image', extensions: ['png'] }],
    })

    if (result.canceled || !result.filePath) return

    await tinker.writeFile(result.filePath, buffer)
  }

  async handleDrop(file: File) {
    await this.loadBytes(await file.arrayBuffer(), file.name, file.name)
  }

  /** `source` only provides the mime type, `name` is what the UI shows. */
  private async loadBytes(buffer: ArrayBuffer, source: string, name: string) {
    await this.setOriginalImage(
      bytesToDataUrl(new Uint8Array(buffer), source),
      name,
    )
  }
}

const store = new Store()

export default store
