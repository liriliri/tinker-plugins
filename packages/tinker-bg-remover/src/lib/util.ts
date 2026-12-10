import { storage } from 'tinker-share/store/Base'

/**
 * Yield until the browser has painted. A loading overlay raised right before a
 * blocking computation is invisible otherwise, because the paint would only
 * happen after the main thread is released.
 */
export function afterPaint(): Promise<void> {
  return new Promise((resolve) => {
    requestAnimationFrame(() => setTimeout(resolve, 0))
    // A hidden tab never fires rAF, so keep a timer as a fallback.
    setTimeout(resolve, 100)
  })
}

/** Read one of a fixed set of values from persistent storage. */
export function storedEnum<T extends string>(
  key: string,
  allowed: readonly T[],
  fallback: T,
): T {
  const value = storage.get(key)
  return typeof value === 'string' && allowed.includes(value as T)
    ? (value as T)
    : fallback
}

/** The native screen picker reports a cancelled pick as an abort. */
export function isAbortError(err: unknown): boolean {
  return (err as { name?: string })?.name === 'AbortError'
}

interface WritableFileStream {
  write(data: Blob): Promise<void>
  close(): Promise<void>
}

interface SaveFileHandle {
  createWritable(): Promise<WritableFileStream>
}

interface SaveFilePickerOptions {
  suggestedName?: string
  types?: { description: string; accept: Record<string, string[]> }[]
}

declare global {
  interface Window {
    showSaveFilePicker?: (
      options?: SaveFilePickerOptions,
    ) => Promise<SaveFileHandle>
  }
}

/** Browser file picker — the web counterpart of `tinker.showOpenDialog`. */
export function pickImageFileWeb(): Promise<File | null> {
  return new Promise((resolve) => {
    const input = document.createElement('input')
    input.type = 'file'
    input.accept = 'image/*'
    input.onchange = () => resolve(input.files?.[0] ?? null)
    input.click()
  })
}

/** Browser download — the web counterpart of `tinker.showSaveDialog`. */
export async function saveBlobWeb(blob: Blob, filename: string): Promise<void> {
  if (window.showSaveFilePicker) {
    try {
      const handle = await window.showSaveFilePicker({
        suggestedName: filename,
        types: [
          { description: 'PNG Image', accept: { 'image/png': ['.png'] } },
        ],
      })
      const writable = await handle.createWritable()
      await writable.write(blob)
      await writable.close()
      return
    } catch (err) {
      // A cancelled pick needs no handling; any other failure (a missing
      // user gesture, for one) falls back to a direct download.
      if ((err as Error).name === 'AbortError') return
    }
  }

  const url = URL.createObjectURL(blob)
  const link = document.createElement('a')
  link.href = url
  link.download = filename
  document.body.appendChild(link)
  link.click()
  link.remove()
  setTimeout(() => URL.revokeObjectURL(url), 1000)
}
