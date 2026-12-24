import { useEffect } from 'react'
import { observer } from 'mobx-react-lite'
import { useTranslation } from 'react-i18next'
import map from 'licia/map'
import renderApp from 'tinker-share/lib/renderApp'
import LoginView from './components/LoginView'
import PagePicker from './components/PagePicker'
import ScreencastView from './components/ScreencastView'
import store from './store'
import { emptyStyle, errorBoxStyle, shellStyle } from './lib/styles'
import enUS from './i18n/en-US.json'
import zhCN from './i18n/zh-CN.json'
import './index.scss'

const App = observer(function App() {
  const { t } = useTranslation()

  useEffect(() => {
    return () => store.dispose()
  }, [])

  if (!store.authReady) {
    return null
  }

  if (store.needsLogin) {
    return <LoginView />
  }

  if (store.pageId) {
    return <ScreencastView pageId={store.pageId} />
  }

  if (store.selectingPages) {
    return <PagePicker />
  }

  const errorText =
    store.error === 'noPages'
      ? t('noPages')
      : store.error === 'sessionGone'
        ? t('sessionGone')
        : store.error
          ? store.error
          : ''

  return (
    <div style={shellStyle}>
      <div style={{ maxWidth: 680, margin: '0 auto', padding: '16px 12px' }}>
        {errorText ? <div style={errorBoxStyle}>{errorText}</div> : null}

        {store.apps.length === 0 ? (
          <div style={emptyStyle}>
            {store.launching ? t('launching') : t('noApps')}
          </div>
        ) : (
          <div
            style={{
              display: 'grid',
              gridTemplateColumns: 'repeat(auto-fill, minmax(76px, 1fr))',
              gap: 4,
              background: 'var(--panel)',
              border: '1px solid var(--border)',
              borderRadius: 8,
              padding: 6,
            }}
          >
            {map(store.apps, (app) => (
              <button
                key={app.path}
                type="button"
                disabled={store.launching}
                title={app.path}
                onClick={() => store.launchApp(app)}
                style={{
                  display: 'flex',
                  flexDirection: 'column',
                  alignItems: 'center',
                  gap: 6,
                  padding: 8,
                  border: '1px solid transparent',
                  borderRadius: 6,
                  background: 'transparent',
                  cursor: store.launching ? 'wait' : 'pointer',
                  color: 'var(--text)',
                }}
              >
                <img
                  src={app.icon}
                  alt={app.name}
                  width={36}
                  height={36}
                  style={{ objectFit: 'contain' }}
                  draggable={false}
                />
                <span
                  style={{
                    fontSize: 11,
                    textAlign: 'center',
                    lineHeight: 1.25,
                    color: 'var(--secondary)',
                    display: '-webkit-box',
                    WebkitLineClamp: 2,
                    WebkitBoxOrient: 'vertical',
                    overflow: 'hidden',
                    width: '100%',
                  }}
                >
                  {app.name}
                </span>
              </button>
            ))}
          </div>
        )}
      </div>
    </div>
  )
})

void renderApp(App, { 'en-US': enUS, 'zh-CN': zhCN })
