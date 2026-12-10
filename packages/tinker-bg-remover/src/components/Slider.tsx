import { useTranslation } from 'react-i18next'
import className from 'licia/className'
import type { CSSProperties } from 'react'
import { tw } from '../theme'

interface SliderProps {
  label: string
  value: number
  min: number
  max: number
  step: number
  format?: (value: number) => string
  onChange: (value: number) => void
}

const Slider = ({
  label,
  value,
  min,
  max,
  step,
  format,
  onChange,
}: SliderProps) => {
  const { t } = useTranslation()

  const percent = ((value - min) / (max - min)) * 100
  const trackStyle = { '--range-progress': `${percent}%` } as CSSProperties

  return (
    <label className="flex flex-col gap-1.5">
      <span className="flex items-center justify-between text-[10px] leading-none">
        <span className={tw.text.muted}>{t(label)}</span>
        <span className={className(tw.text.value, 'font-medium tabular-nums')}>
          {format ? format(value) : value}
        </span>
      </span>
      <input
        type="range"
        min={min}
        max={max}
        step={step}
        value={value}
        onChange={(e) => onChange(Number(e.target.value))}
        className={tw.range.input}
        style={trackStyle}
      />
    </label>
  )
}

export default Slider
