import { observer } from 'mobx-react-lite'
import { Save, FolderOpen, Eraser, Scissors } from 'lucide-react'
import { useTranslation } from 'react-i18next'
import className from 'licia/className'
import store from '../store'
import { tw } from '../theme'
import SectionLabel from './SectionLabel'
import ModelSelector from './ModelSelector'
import ModeSelector from './ModeSelector'
import ChromaKeyPanel from './ChromaKeyPanel'

const Sidebar = observer(() => {
  const { t } = useTranslation()
  const isAi = store.mode === 'ai'

  return (
    <div
      className={className(
        'w-[220px] shrink-0 flex flex-col border-r',
        tw.background.sidebar,
        tw.border.sidebar,
      )}
    >
      <div className="flex-1 p-4 flex flex-col gap-5 overflow-y-auto">
        <div className="animate-slide-in-left [animation-delay:0ms]">
          <button
            onClick={() => store.openFile()}
            className={className(
              'w-full flex items-center justify-center gap-2 px-3 py-2 rounded-lg text-xs font-medium cursor-pointer transition-all duration-150',
              tw.button.secondary.default,
              tw.button.secondary.hover,
            )}
          >
            <FolderOpen className="w-3.5 h-3.5" />
            {t('openImage')}
          </button>
        </div>

        <div className="animate-slide-in-left [animation-delay:50ms]">
          <SectionLabel>{t('mode')}</SectionLabel>
          <ModeSelector />
        </div>

        {isAi ? (
          <div className="animate-slide-in-left [animation-delay:100ms]">
            <SectionLabel>{t('model')}</SectionLabel>
            <ModelSelector />
          </div>
        ) : (
          <div className="animate-slide-in-left [animation-delay:100ms]">
            <ChromaKeyPanel />
          </div>
        )}

        <div className={className('h-px', tw.divider)} />

        <div className="flex flex-col gap-2 animate-slide-in-left [animation-delay:150ms]">
          <button
            onClick={() =>
              isAi ? store.removeBackground() : store.applyChromaKey()
            }
            disabled={!store.canApply}
            className={className(
              'w-full flex items-center justify-center gap-2 px-3 py-2.5 rounded-lg text-xs font-semibold transition-all duration-150',
              store.canApply
                ? className(
                    'cursor-pointer',
                    tw.button.primary.default,
                    tw.button.primary.hover,
                  )
                : tw.button.primary.disabled,
            )}
          >
            {isAi ? (
              <Eraser className="w-3.5 h-3.5" />
            ) : (
              <Scissors className="w-3.5 h-3.5" />
            )}
            {isAi ? t('removeBackground') : t('chromaRemove')}
          </button>
        </div>
      </div>

      <div className="p-4 pt-0">
        <button
          onClick={() => store.saveResult()}
          disabled={!store.resultImage}
          className={className(
            'w-full flex items-center justify-center gap-2 px-3 py-2 rounded-lg text-xs font-semibold transition-all duration-150',
            store.resultImage
              ? className(
                  'cursor-pointer',
                  tw.button.primary.default,
                  tw.button.primary.hover,
                )
              : tw.button.primary.disabled,
          )}
        >
          <Save className="w-3.5 h-3.5" />
          {t('save')}
        </button>
      </div>
    </div>
  )
})

export default Sidebar
