import { useEffect, useRef } from 'react'
import waitUntil from 'licia/waitUntil'

interface WebviewHostProps {
  src: string
  onReady: () => void
  onError: (message: string) => void
}

/**
 * The guest asks for a blank tab and navigates it to the real target
 * afterwards, so the address only exists inside the guest. The hook keeps
 * a stand-in window around to capture that navigation.
 */
const OPEN_HOOK = `
(function () {
  if (window.__dshOpenHook) return 'already'
  window.__dshOpenHook = true
  window.__dshOpenCaptured = ''
  var orig = window.open
  window.open = function (url, target, features) {
    var opened = orig.apply(window, arguments)
    if (opened) return opened
    var location = {
      href: 'about:blank',
      replace: function (next) {
        window.__dshOpenCaptured = String(next)
        return location
      },
      assign: function (next) {
        window.__dshOpenCaptured = String(next)
        return location
      },
      reload: function () {},
      toString: function () { return 'about:blank' }
    }
    return {
      closed: false,
      opener: null,
      location: location,
      close: function () {},
      focus: function () {},
      blur: function () {},
      postMessage: function () {},
      document: { write: function () {}, open: function () {}, close: function () {} }
    }
  }
  return 'ok'
})()`

/** Milliseconds to wait for the guest to reveal the address of a blank tab. */
const CAPTURE_TIMEOUT = 20000
const CAPTURE_INTERVAL = 400

const isBlank = (url: string) => !url || url === 'about:blank'

export default function WebviewHost({
  src,
  onReady,
  onError,
}: WebviewHostProps) {
  const containerRef = useRef<HTMLDivElement>(null)
  const aliveRef = useRef(true)

  useEffect(() => {
    aliveRef.current = true

    const container = containerRef.current
    if (!container) return

    const view = document.createElement('webview')
    view.setAttribute('partition', 'persist:dsh')
    view.setAttribute('allowpopups', '')
    view.style.position = 'absolute'
    view.style.inset = '0'
    view.style.width = '100%'
    view.style.height = '100%'
    view.style.border = 'none'
    view.style.display = 'flex'
    view.src = src

    const openExternal = (url: string) => {
      if (url && !isBlank(url)) tinker.openExternal(url)
    }

    /** Ask the guest for the address it wanted the blank tab to open. */
    const captureTarget = async () => {
      try {
        const captured = await waitUntil(
          () => {
            if (!aliveRef.current) throw new Error('webview closed')
            return view
              .executeJavaScript('window.__dshOpenCaptured || ""')
              .catch(() => '')
          },
          CAPTURE_TIMEOUT,
          CAPTURE_INTERVAL,
        )
        openExternal(String(captured))
      } catch {
        // the guest never revealed the address, or the view is gone
      }
    }

    const handleDomReady = () => {
      view.executeJavaScript(OPEN_HOOK).catch(() => {})
      onReady()
    }
    const handleFail = (event: Event) => {
      const detail = event as Event & {
        errorCode?: number
        errorDescription?: string
      }
      if (detail.errorCode === -3) return
      onError(
        detail.errorDescription ||
          `Failed to load the DeepSeek Harness UI (${detail.errorCode})`,
      )
    }
    const handleNewWindow = (event: Event) => {
      const detail = event as Event & { url?: string }
      event.preventDefault()
      if (isBlank(detail.url || '')) {
        void captureTarget()
        return
      }
      openExternal(detail.url || '')
    }

    view.addEventListener('dom-ready', handleDomReady)
    view.addEventListener('did-fail-load', handleFail)
    view.addEventListener('new-window', handleNewWindow)

    container.appendChild(view)

    return () => {
      aliveRef.current = false
      view.removeEventListener('dom-ready', handleDomReady)
      view.removeEventListener('did-fail-load', handleFail)
      view.removeEventListener('new-window', handleNewWindow)
      view.remove()
    }
  }, [src, onReady, onError])

  return <div ref={containerRef} className="absolute inset-0" />
}
