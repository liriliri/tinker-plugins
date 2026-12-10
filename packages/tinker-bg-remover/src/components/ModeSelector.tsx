import { observer } from 'mobx-react-lite'
import { useTranslation } from 'react-i18next'
import map from 'licia/map'
import store from '../store'
import { MODES } from '../lib/options'
import OptionList from './OptionList'

const ModeSelector = observer(() => {
  const { t } = useTranslation()
  const options = map(MODES, (mode) => ({
    value: mode,
    label: t(`mode_${mode}`),
  }))

  return (
    <OptionList
      options={options}
      value={store.mode}
      onSelect={(mode) => store.setMode(mode)}
    />
  )
})

export default ModeSelector
