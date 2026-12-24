import type { CSSProperties } from 'react'

export const shellStyle: CSSProperties = {
  minHeight: '100%',
  background: 'var(--bg)',
}

export const emptyStyle: CSSProperties = {
  padding: 14,
  textAlign: 'center',
  color: 'var(--muted)',
  border: '1px solid var(--border)',
  borderRadius: 6,
  background: 'var(--panel)',
  fontSize: 12,
}

export const errorBoxStyle: CSSProperties = {
  marginBottom: 10,
  padding: 8,
  borderRadius: 6,
  background: 'var(--error-bg)',
  color: 'var(--error)',
  fontSize: 12,
}
