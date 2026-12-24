import { observer } from 'mobx-react-lite'
import { useTranslation } from 'react-i18next'
import { Loader2, AlertCircle } from 'lucide-react'
import className from 'licia/className'
import { DSH_PACKAGE } from '../../common/constants'
import { tw } from '../theme'
import store from '../store'

const StatusView = observer(() => {
  const { t } = useTranslation()

  const content = (() => {
    switch (store.phase) {
      case 'checking':
        return { title: t('checking'), hint: '' }
      case 'installing':
        return {
          title: t('installing', { package: DSH_PACKAGE }),
          hint: t('installingHint', { package: DSH_PACKAGE }),
        }
      case 'starting':
        return { title: t('starting'), hint: t('startingHint') }
      case 'stopped':
        return { title: t('stopped'), hint: t('stoppedHint') }
      case 'error':
        return { title: t('error'), hint: '' }
      default:
        return { title: t('working'), hint: '' }
    }
  })()

  return (
    <div className="flex-1 min-h-0 flex flex-col items-center justify-center px-8 py-10 overflow-y-auto">
      <div className="w-full max-w-xl flex flex-col items-center text-center">
        {store.phase === 'error' ? (
          <AlertCircle className={className('w-7 h-7', tw.text.accent)} />
        ) : (
          <Loader2
            className={className('w-7 h-7 animate-spin', tw.text.accent)}
            aria-hidden
          />
        )}

        <p
          className={className('mt-4 text-[13px] font-medium', tw.text.primary)}
        >
          {content.title}
        </p>

        {content.hint && (
          <p
            className={className(
              'mt-1.5 text-[12px] leading-relaxed',
              tw.text.secondary,
            )}
          >
            {content.hint}
          </p>
        )}

        {store.error && (
          <p
            className={className(
              'mt-3 max-w-full text-[12px] leading-relaxed break-all',
              tw.text.secondary,
            )}
          >
            {store.error}
          </p>
        )}

        {store.phase === 'error' && (
          <button
            type="button"
            onClick={() => void store.bootstrap()}
            className={className('mt-4', tw.button.secondary)}
          >
            {t('retry')}
          </button>
        )}

        {store.phase === 'stopped' && (
          <button
            type="button"
            onClick={() => void store.restart()}
            className={className('mt-4', tw.button.secondary)}
          >
            {t('restart')}
          </button>
        )}

        {store.hasLogs && (
          <div className={className(tw.log.view)}>{store.logs.join('\n')}</div>
        )}
      </div>
    </div>
  )
})

export default StatusView
