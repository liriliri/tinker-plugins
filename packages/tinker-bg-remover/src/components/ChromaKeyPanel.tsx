import { observer } from 'mobx-react-lite'
import { useTranslation } from 'react-i18next'
import className from 'licia/className'
import map from 'licia/map'
import { Pipette, Wand2 } from 'lucide-react'
import store from '../store'
import {
  CHROMA_RANGES,
  hexToRgb,
  rgbToHex,
  type ChromaKeyField,
} from '../lib/chromaKey'
import { tw } from '../theme'
import Slider from './Slider'

const percent = (value: number) => `${Math.round(value * 100)}%`
const pixels = (value: number) => `${value}px`

const SLIDERS: { field: ChromaKeyField; format: (value: number) => string }[] =
  [
    { field: 'tolerance', format: percent },
    { field: 'softness', format: percent },
    { field: 'decontaminate', format: percent },
    { field: 'spill', format: percent },
    { field: 'edgeRefine', format: percent },
    { field: 'shrink', format: pixels },
    { field: 'feather', format: pixels },
  ]

const ChromaKeyPanel = observer(() => {
  const { t } = useTranslation()
  const hex = rgbToHex(store.chroma.keyColor)
  const swatchStyle = { backgroundColor: hex }

  return (
    <div className="flex flex-col gap-2.5">
      <div className="flex items-center gap-1.5">
        <label
          className={className(
            'relative w-6 h-6 rounded-md overflow-hidden shrink-0 cursor-pointer border',
            tw.border.swatch,
          )}
          style={swatchStyle}
          title={t('keyColor')}
        >
          <input
            type="color"
            value={hex}
            onChange={(e) =>
              store.updateChroma({ keyColor: hexToRgb(e.target.value) })
            }
            className="absolute inset-0 w-full h-full opacity-0 cursor-pointer"
          />
        </label>
        <span
          className={className('flex-1 text-[10px] font-mono', tw.text.value)}
        >
          {hex}
        </span>
        <button
          onClick={() => store.autoDetectKeyColor()}
          title={t('detectColor')}
          className={className(
            'w-6 h-6 flex items-center justify-center rounded-md transition-colors duration-150',
            tw.button.icon.default,
            tw.button.icon.hover,
          )}
        >
          <Wand2 className="w-3.5 h-3.5" />
        </button>
        <button
          onClick={() => void store.pickColorFromScreen()}
          title={t('pickColor')}
          className={className(
            'w-6 h-6 flex items-center justify-center rounded-md transition-colors duration-150',
            store.isPickingColor
              ? tw.button.icon.active
              : tw.button.icon.default,
            tw.button.icon.hover,
          )}
        >
          <Pipette className="w-3.5 h-3.5" />
        </button>
      </div>

      {map(SLIDERS, ({ field, format }) => (
        <Slider
          key={field}
          label={field}
          value={store.chroma[field]}
          min={CHROMA_RANGES[field].min}
          max={CHROMA_RANGES[field].max}
          step={CHROMA_RANGES[field].step}
          format={format}
          onChange={(value) => store.updateChroma({ [field]: value })}
        />
      ))}
    </div>
  )
})

export default ChromaKeyPanel
