import { observer } from 'mobx-react-lite'
import { useTranslation } from 'react-i18next'
import map from 'licia/map'
import store from '../store'
import { MODEL_SIZES } from '../lib/options'
import OptionList from './OptionList'

const ModelSelector = observer(() => {
  const { t } = useTranslation()
  const options = map(MODEL_SIZES, (model) => ({
    value: model,
    label: t(`model_${model}`),
  }))

  return (
    <OptionList
      options={options}
      value={store.model}
      onSelect={(model) => store.setModel(model)}
    />
  )
})

export default ModelSelector
