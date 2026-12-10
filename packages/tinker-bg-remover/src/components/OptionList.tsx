import className from 'licia/className'
import map from 'licia/map'
import { tw } from '../theme'

interface Option<T extends string> {
  value: T
  label: string
}

interface OptionListProps<T extends string> {
  options: Option<T>[]
  value: T
  onSelect: (value: T) => void
}

/** Radio-style picker shared by the mode and model selectors. */
const OptionList = <T extends string>({
  options,
  value,
  onSelect,
}: OptionListProps<T>) => (
  <div className="flex flex-col gap-1.5">
    {map(options, (option) => (
      <button
        key={option.value}
        onClick={() => onSelect(option.value)}
        className={className(
          'flex items-center gap-2.5 px-3 py-2 rounded-lg text-xs cursor-pointer transition-all duration-150 border',
          value === option.value ? tw.radio.active : tw.radio.inactive,
        )}
      >
        <div
          className={className(
            'w-3 h-3 rounded-full border-2 flex items-center justify-center shrink-0 transition-colors duration-150',
            value === option.value
              ? tw.radio.dot.active
              : tw.radio.dot.inactive,
          )}
        >
          {value === option.value && (
            <div
              className={className('w-1.5 h-1.5 rounded-full', tw.accent.dot)}
            />
          )}
        </div>
        {option.label}
      </button>
    ))}
  </div>
)

export default OptionList
