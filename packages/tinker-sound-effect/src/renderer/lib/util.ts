import contain from 'licia/contain'
import { ERROR_CODES } from '../../common/errors'

export function resolveErrorLabel(
  t: (key: string) => string,
  error: string,
): string {
  const key = error.split(':')[0]
  return contain(ERROR_CODES, key) ? t(key) : error
}
