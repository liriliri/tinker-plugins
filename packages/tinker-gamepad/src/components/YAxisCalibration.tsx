import { useEffect, useRef } from 'react'
import { useTranslation } from 'react-i18next'
import { colors, panelStyle, tw } from '../theme'

interface YAxisCalibrationProps {
  value: number
  onDetected: (factor: number) => void
  onSkip: () => void
}

const THRESHOLD = 0.6
const HOLD_MS = 600

export function YAxisCalibration({
  value,
  onDetected,
  onSkip,
}: YAxisCalibrationProps) {
  const { t } = useTranslation()
  const latest = useRef(value)
  const holdSince = useRef(0)

  useEffect(() => {
    latest.current = value
  }, [value])

  useEffect(() => {
    const timer = setInterval(() => {
      const current = latest.current
      if (Math.abs(current) < THRESHOLD) {
        holdSince.current = 0
        return
      }
      if (!holdSince.current) {
        holdSince.current = Date.now()
        return
      }
      if (Date.now() - holdSince.current >= HOLD_MS) {
        clearInterval(timer)
        onDetected(-Math.sign(current))
      }
    }, 50)
    return () => clearInterval(timer)
  }, [onDetected])

  return (
    <div
      className="absolute inset-0 z-10 flex items-center justify-center"
      style={{ background: colors.overlay }}
    >
      <div
        className="rounded p-4 space-y-3 text-center max-w-xs"
        style={panelStyle}
      >
        <div
          className="text-sm tracking-widest uppercase"
          style={{ color: colors.accent }}
        >
          {t('calibrateTitle')}
        </div>
        <div className="text-xs" style={{ color: tw.sectionLabel }}>
          {t('calibrateHint')}
        </div>
        <button
          onClick={onSkip}
          className="text-xs tracking-widest uppercase px-2 py-1 rounded"
          style={{
            border: `1px solid ${colors.clearBtnBorder}`,
            color: colors.clearBtnText,
          }}
        >
          {t('calibrateSkip')}
        </button>
      </div>
    </div>
  )
}
