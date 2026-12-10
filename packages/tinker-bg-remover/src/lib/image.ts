import dataUrl from 'licia/dataUrl'
import mime from 'licia/mime'
import splitPath from 'licia/splitPath'
import startWith from 'licia/startWith'

const DEFAULT_IMAGE_MIME = 'image/png'

const DIRECTLY_SUPPORTED_TYPES = new Set([
  'image/png',
  'image/jpeg',
  'image/jpg',
  'image/webp',
])

function getImageMime(name: string, fallback = DEFAULT_IMAGE_MIME) {
  const ext = splitPath(name).ext.replace(/^\./, '').toLowerCase()
  const resolvedMime = ext ? mime(ext) : undefined
  return resolvedMime && startWith(resolvedMime, 'image/')
    ? resolvedMime
    : fallback
}

export function bytesToDataUrl(bytes: Uint8Array, name: string) {
  return dataUrl.stringify(bytes, getImageMime(name))
}

export function toBlob(inputDataUrl: string): Promise<Blob> {
  return fetch(inputDataUrl).then((res) => res.blob())
}

export async function blobToDataUrl(blob: Blob): Promise<string> {
  const buffer = await blob.arrayBuffer()
  return bytesToDataUrl(new Uint8Array(buffer), 'result.png')
}

function loadImageElement(inputDataUrl: string): Promise<HTMLImageElement> {
  return new Promise((resolve, reject) => {
    const img = new Image()
    img.onload = () => resolve(img)
    img.onerror = reject
    img.src = inputDataUrl
  })
}

export function toPng(inputDataUrl: string): Promise<string> {
  const parsed = dataUrl.parse(inputDataUrl)

  if (parsed && DIRECTLY_SUPPORTED_TYPES.has(parsed.mime)) {
    return Promise.resolve(inputDataUrl)
  }

  return loadImageElement(inputDataUrl).then((img) => {
    const canvas = document.createElement('canvas')
    canvas.width = img.width
    canvas.height = img.height
    const ctx = canvas.getContext('2d')
    if (!ctx) {
      throw new Error('Failed to get canvas 2d context')
    }
    ctx.drawImage(img, 0, 0)
    const url = canvas.toDataURL('image/png')
    canvas.width = 0
    canvas.height = 0
    return url
  })
}

/** Decode an image into raw pixels, which the chroma keyer works on. */
export async function loadImageData(inputDataUrl: string): Promise<ImageData> {
  const img = await loadImageElement(inputDataUrl)
  const canvas = document.createElement('canvas')
  canvas.width = img.width
  canvas.height = img.height
  const ctx = canvas.getContext('2d', { willReadFrequently: true })
  if (!ctx) {
    throw new Error('Failed to get canvas 2d context')
  }
  ctx.drawImage(img, 0, 0)
  const imageData = ctx.getImageData(0, 0, img.width, img.height)
  canvas.width = 0
  canvas.height = 0
  return imageData
}

/** Encode raw pixels back into a PNG data url. */
export function imageDataToDataUrl(imageData: ImageData): string {
  const canvas = document.createElement('canvas')
  canvas.width = imageData.width
  canvas.height = imageData.height
  const ctx = canvas.getContext('2d')
  if (!ctx) {
    throw new Error('Failed to get canvas 2d context')
  }
  ctx.putImageData(imageData, 0, 0)
  const url = canvas.toDataURL('image/png')
  canvas.width = 0
  canvas.height = 0
  return url
}
