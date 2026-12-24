import { type CSSProperties } from 'react'
import { observer } from 'mobx-react-lite'
import { useTranslation } from 'react-i18next'
import map from 'licia/map'
import store from '../store'
import { emptyStyle, errorBoxStyle, shellStyle } from '../lib/styles'

const backStyle: CSSProperties = {
  color: 'var(--secondary)',
  textDecoration: 'none',
  fontSize: 12,
  flexShrink: 0,
}

const PagePicker = observer(function PagePicker() {
  const { t } = useTranslation()
  const errorText =
    store.error === 'sessionGone'
      ? t('sessionGone')
      : store.error
        ? store.error
        : ''

  return (
    <div style={shellStyle}>
      <div style={{ maxWidth: 680, margin: '0 auto', padding: '16px 12px' }}>
        <div style={{ marginBottom: 12 }}>
          <a href="/" style={backStyle}>
            ← {t('back')}
          </a>
        </div>

        {errorText ? <div style={errorBoxStyle}>{errorText}</div> : null}

        {store.pages.length === 0 ? (
          <div style={emptyStyle}>
            {store.pagesLoading || !errorText
              ? t('waitingWindows')
              : t('noPages')}
          </div>
        ) : (
          <ul
            style={{
              listStyle: 'none',
              margin: 0,
              padding: 0,
              display: 'flex',
              flexDirection: 'column',
              gap: 4,
            }}
          >
            {map(store.pages, (page) => (
              <li key={page.id}>
                <button
                  type="button"
                  onClick={() => store.openPage(page)}
                  style={{
                    width: '100%',
                    padding: '8px 10px',
                    border: '1px solid var(--border)',
                    borderRadius: 6,
                    background: 'var(--panel)',
                    color: 'var(--text)',
                    cursor: 'pointer',
                    textAlign: 'left',
                    fontSize: 13,
                    fontWeight: 500,
                    overflow: 'hidden',
                    textOverflow: 'ellipsis',
                    whiteSpace: 'nowrap',
                  }}
                >
                  {page.title || page.url || page.id}
                </button>
              </li>
            ))}
          </ul>
        )}
      </div>
    </div>
  )
})

export default PagePicker
