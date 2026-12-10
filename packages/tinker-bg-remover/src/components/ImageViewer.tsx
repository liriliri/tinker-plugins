import { observer } from 'mobx-react-lite'
import { useCallback, useRef } from 'react'
import className from 'licia/className'
import store from '../store'
import { tw } from '../theme'
import ProcessingOverlay from './ProcessingOverlay'

const ImageViewer = observer(() => {
  const imgRef = useRef<HTMLImageElement>(null)

  const handleClick = useCallback((e: React.MouseEvent<HTMLImageElement>) => {
    if (!store.isPickingColor) return
    const img = imgRef.current
    if (!img || !img.naturalWidth) return
    const rect = img.getBoundingClientRect()
    const x = ((e.clientX - rect.left) / rect.width) * img.naturalWidth
    const y = ((e.clientY - rect.top) / rect.height) * img.naturalHeight
    store.pickKeyColorAt(x, y)
  }, [])

  return (
    <div className="h-full flex items-center justify-center relative animate-fade-in p-3">
      {store.isProcessing && <ProcessingOverlay />}
      <img
        ref={imgRef}
        src={store.displayImage || ''}
        alt=""
        onClick={handleClick}
        className={className(
          'max-w-full max-h-full object-contain rounded-md',
          store.resultImage && tw.checkerboard,
          store.isPickingColor && tw.cursor.pick,
        )}
      />
    </div>
  )
})

export default ImageViewer
