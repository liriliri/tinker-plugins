import { observer } from 'mobx-react-lite'
import { useTranslation } from 'react-i18next'
import className from 'licia/className'
import dateFormat from 'licia/dateFormat'
import fileSize from 'licia/fileSize'
import map from 'licia/map'
import { Download, File, Folder, Trash2 } from 'lucide-react'
import store from '../store'
import { tw } from '../theme'

const FileList = observer(function FileList() {
  const { t } = useTranslation()
  const items = store.currentItems

  if (!items.length) {
    return (
      <div
        className={className(
          'rounded-lg border px-4 py-10 text-center text-[13px]',
          tw.border.divider,
          tw.background.panel,
          tw.text.muted,
        )}
      >
        {store.currentPath ? t('emptyFolder') : t('empty')}
      </div>
    )
  }

  return (
    <div
      className={className(
        'rounded-lg border overflow-hidden',
        tw.border.divider,
        tw.background.panel,
      )}
    >
      <div
        className={className(
          'hidden sm:grid grid-cols-[24px_1fr_80px_128px_56px] gap-2 px-3 py-2 text-[11px] border-b',
          tw.border.divider,
          tw.text.muted,
        )}
      >
        <span />
        <span>{t('name')}</span>
        <span>{t('size')}</span>
        <span>{t('modified')}</span>
        <span />
      </div>
      {map(items, (item) => (
        <div
          key={item.relativePath}
          className={className(
            'grid grid-cols-[24px_1fr_auto] sm:grid-cols-[24px_1fr_80px_128px_56px] gap-2 items-center px-3 py-2.5 border-b last:border-b-0 text-[13px]',
            tw.border.divider,
            tw.background.rowHover,
          )}
        >
          <span className={item.isFolder ? tw.text.folder : tw.text.muted}>
            {item.isFolder ? <Folder size={15} /> : <File size={15} />}
          </span>
          {item.isFolder ? (
            <button
              type="button"
              className={className('text-left truncate', tw.text.link)}
              onClick={() => store.navigateTo(item.relativePath)}
            >
              {item.name}
            </button>
          ) : (
            <span className="truncate">{item.name}</span>
          )}
          <span
            className={className('hidden sm:block text-[12px]', tw.text.muted)}
          >
            {item.isFolder ? '—' : fileSize(item.size)}
          </span>
          <span
            className={className('hidden sm:block text-[12px]', tw.text.muted)}
          >
            {item.lastModified
              ? dateFormat(new Date(item.lastModified), 'yyyy-mm-dd HH:MM')
              : '—'}
          </span>
          <span className="flex items-center justify-end gap-3">
            {item.isFolder ? null : (
              <a
                className={tw.button.icon}
                href={`/download/${encodeURIComponent(item.relativePath)}`}
                title={t('download')}
              >
                <Download size={14} />
              </a>
            )}
            <button
              type="button"
              className={tw.button.iconDanger}
              title={t('delete')}
              onClick={() => void store.deletePath(item.relativePath)}
            >
              <Trash2 size={14} />
            </button>
          </span>
        </div>
      ))}
    </div>
  )
})

export default FileList
