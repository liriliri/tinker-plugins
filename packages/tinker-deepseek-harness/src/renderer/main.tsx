import { useCallback, useEffect } from 'react'
import { observer } from 'mobx-react-lite'
import * as Toast from '@radix-ui/react-toast'
import { Loader2, X } from 'lucide-react'
import className from 'licia/className'
import renderApp from 'tinker-share/lib/renderApp'
import Toolbar from './components/Toolbar'
import StatusView from './components/StatusView'
import WebviewHost from './components/WebviewHost'
import { tw } from './theme'
import store from './store'
import enUS from './i18n/en-US.json'
import zhCN from './i18n/zh-CN.json'
import './index.scss'

const App = observer(() => {
  const handleReady = useCallback(() => {
    store.setWebReady(true)
  }, [])

  const handleError = useCallback((message: string) => {
    store.setWebReady(false)
    store.setError(message)
  }, [])

  useEffect(() => {
    store.bindEvents()
    void store.bootstrap()
    return () => store.unbindEvents()
  }, [])

  return (
    <Toast.Provider duration={2500}>
      <div
        className={className(
          'h-screen flex flex-col overflow-hidden relative',
          tw.background.app,
        )}
      >
        <Toolbar />
        {store.phase === 'ready' && store.url ? (
          <div className="relative flex-1 min-h-0 overflow-hidden">
            <WebviewHost
              src={store.url}
              onReady={handleReady}
              onError={handleError}
            />
            {!store.webReady && (
              <div
                className={className(
                  'absolute inset-0 flex items-center justify-center',
                  tw.background.app,
                )}
              >
                {store.error ? (
                  <p className={className('text-[12px]', tw.text.secondary)}>
                    {store.error}
                  </p>
                ) : (
                  <Loader2
                    className={className(
                      'w-6 h-6 animate-spin',
                      tw.text.secondary,
                    )}
                  />
                )}
              </div>
            )}
          </div>
        ) : (
          <StatusView />
        )}
      </div>

      <Toast.Root
        open={store.toastOpen}
        onOpenChange={(open) => store.setToastOpen(open)}
        className={className(
          tw.toast.root,
          store.toastType === 'error' ? tw.toast.error : tw.toast.success,
        )}
      >
        <Toast.Description className={tw.toast.description}>
          {store.toastMsg}
        </Toast.Description>
        <Toast.Close className={tw.toast.close}>
          <X className="w-3.5 h-3.5" />
        </Toast.Close>
      </Toast.Root>
      <Toast.Viewport className={tw.toast.viewport} />
    </Toast.Provider>
  )
})

renderApp(App, { 'en-US': enUS, 'zh-CN': zhCN })
