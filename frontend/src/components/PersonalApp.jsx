import { useEffect, useState } from 'react'
import { Row } from './ui.jsx'
import { t } from '../lib/i18n.js'
import { useStore } from '../store/useStore.js'
import { allMediaUrls, countCached, downloadAllMedia, checkForUpdate } from '../lib/personal-app.js'
import { MEDIA_CACHE } from '../lib/media-prefetch.js'

// Settings → Your data, in the personal iPhone build: the update button and the offline animations.
export function PersonalAppRows() {
  const [upd, setUpd] = useState(null)
  const [media, setMedia] = useState({ have: null, total: 0, busy: false })
  useEffect(() => {
    let gone = false
    const urls = allMediaUrls(useStore.getState().S)
    ;(async () => {
      try {
        const have = await countCached(urls, globalThis.caches ? await caches.open(MEDIA_CACHE) : null)
        if (!gone) setMedia(m => ({ ...m, have, total: urls.length }))
      } catch { if (!gone) setMedia(m => ({ ...m, have: 0, total: urls.length })) }
    })()
    return () => { gone = true }
  }, [])

  const update = async () => {
    if (upd === 'checking') return
    setUpd('checking')
    setUpd(await checkForUpdate().catch(() => 'offline'))
  }
  const download = async () => {
    if (media.busy) return
    setMedia(m => ({ ...m, busy: true }))
    try {
      await downloadAllMedia(useStore.getState().S, { progress: (have, total) => setMedia(m => ({ ...m, have, total })) })
    } finally { setMedia(m => ({ ...m, busy: false })) }
  }

  const updText = { checking: t('Checking for an update…'), latest: t('You have the latest version.'), updating: t('Update found. Restarting…'), offline: t('No connection. Try again with internet.') }[upd]
  const all = media.have != null && media.total > 0 && media.have >= media.total
  const mediaText = media.have == null ? '' : all ? t('All saved on this phone.') : t('{0} of {1} saved', media.have, media.total)
  return <>
    <Row icon="lock" iconTint="var(--acc)" title={t('All data stays on this phone')} subtitle={t('No account, no cloud. Back it up anytime in Data & backup.')} />
    <Row icon="reset" iconTint="var(--blue)" title={t('Update the app')} subtitle={updText || 'v' + __APP_VERSION__} accessory="chevron" onClick={update} />
    <Row icon="download" iconTint="var(--indigo)" title={t('Exercise animations offline')} subtitle={mediaText}
      accessory={all || media.busy ? 'none' : 'chevron'} onClick={all ? undefined : download} />
  </>
}
