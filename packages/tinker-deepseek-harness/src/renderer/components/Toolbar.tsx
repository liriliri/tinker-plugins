import { useEffect, useState } from 'react'
import { observer } from 'mobx-react-lite'
import { useTranslation } from 'react-i18next'
import { Check, Copy, ExternalLink, RotateCw, Download } from 'lucide-react'
import className from 'licia/className'
import { tw } from '../theme'
import store from '../store'

const Toolbar = observer(() => {
  const { t } = useTranslation()
  const [copied, setCopied] = useState(false)

  useEffect(() => {
    if (!copied) return
    const timer = setTimeout(() => setCopied(false), 2000)
    return () => clearTimeout(timer)
  }, [copied])

  const handleCopy = async () => {
    if (await store.copyUrl()) setCopied(true)
  }

  const dotClass =
    store.phase === 'ready'
      ? tw.status.running
      : store.phase === 'error'
        ? tw.status.error
        : tw.status.idle

  return (
    <div
      className={className(
        'flex items-center gap-2 h-9 px-3 shrink-0 border-b',
        tw.background.toolbar,
        tw.border.divider,
      )}
    >
      <span className={className(tw.status.dot, dotClass)} />
      <span className={className('text-[12px] font-medium', tw.text.primary)}>
        {t('title')}
      </span>
      {store.version && (
        <span className={className('text-[11px]', tw.text.secondary)}>
          v{store.version}
        </span>
      )}
      {store.url && (
        <button
          type="button"
          onClick={() => void handleCopy()}
          title={t('copyUrl')}
          className={className(
            'ml-1 text-[11px] truncate max-w-[360px] hover:underline',
            tw.text.secondary,
          )}
        >
          {store.url}
        </button>
      )}

      <div className="flex-1" />

      {store.phase === 'ready' && (
        <>
          <button
            type="button"
            onClick={() => void handleCopy()}
            title={t('copyUrl')}
            className={tw.button.icon}
          >
            {copied ? <Check size={13} /> : <Copy size={13} />}
          </button>
          <button
            type="button"
            onClick={() => store.openInBrowser()}
            title={t('openInBrowser')}
            className={tw.button.icon}
          >
            <ExternalLink size={13} />
          </button>
        </>
      )}
      <button
        type="button"
        onClick={() => void store.restart()}
        title={t('restart')}
        disabled={store.busy}
        className={tw.button.icon}
      >
        <RotateCw size={13} />
      </button>
      <button
        type="button"
        onClick={() => void store.reinstall()}
        title={t('reinstall')}
        disabled={store.busy}
        className={tw.button.icon}
      >
        <Download size={13} />
      </button>
    </div>
  )
})

export default Toolbar
