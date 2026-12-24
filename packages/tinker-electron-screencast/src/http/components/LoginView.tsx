import { useState, type CSSProperties } from 'react'
import { observer } from 'mobx-react-lite'
import { useTranslation } from 'react-i18next'
import store from '../store'
import { shellStyle } from '../lib/styles'

const labelStyle: CSSProperties = {
  display: 'flex',
  flexDirection: 'column',
  gap: 4,
  fontSize: 11,
  color: 'var(--muted)',
}

const inputStyle: CSSProperties = {
  height: 30,
  padding: '0 8px',
  border: '1px solid var(--border)',
  borderRadius: 5,
  background: 'var(--panel)',
  color: 'var(--text)',
  fontSize: 13,
  outline: 'none',
}

const primaryBtnStyle: CSSProperties = {
  height: 30,
  border: 0,
  borderRadius: 5,
  background: 'var(--primary)',
  color: 'var(--on-primary)',
  fontSize: 13,
  fontWeight: 500,
  cursor: 'pointer',
}

const LoginView = observer(function LoginView() {
  const { t } = useTranslation()
  const [username, setUsername] = useState('')
  const [password, setPassword] = useState('')
  const [submitting, setSubmitting] = useState(false)

  return (
    <div style={shellStyle}>
      <div style={{ maxWidth: 360, margin: '0 auto', padding: '28px 16px' }}>
        <form
          style={{ display: 'flex', flexDirection: 'column', gap: 10 }}
          onSubmit={async (event) => {
            event.preventDefault()
            setSubmitting(true)
            try {
              await store.login(username, password)
            } finally {
              setSubmitting(false)
            }
          }}
        >
          <label style={labelStyle}>
            <span>{t('username')}</span>
            <input
              type="text"
              autoComplete="username"
              autoFocus
              value={username}
              onChange={(e) => setUsername(e.target.value)}
              style={inputStyle}
            />
          </label>
          <label style={labelStyle}>
            <span>{t('password')}</span>
            <input
              type="password"
              autoComplete="current-password"
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              style={inputStyle}
            />
          </label>
          {store.authError ? (
            <div style={{ color: 'var(--error)', fontSize: 12 }}>
              {t(store.authError)}
            </div>
          ) : null}
          <button
            type="submit"
            disabled={submitting}
            style={{
              ...primaryBtnStyle,
              opacity: submitting ? 0.6 : 1,
              marginTop: 4,
            }}
          >
            {t('login')}
          </button>
        </form>
      </div>
    </div>
  )
})

export default LoginView
