// Routines per gym and the gym's spot for the web app (lib/gym-routines.js): the rows under
// Settings → Equipment → Your gym, the sheet that links routines, and the Plan's filter bar.
import { useState } from 'react'
import { useStore } from '../store/useStore.js'
import { useUI } from '../store/useUI.js'
import { t } from '../lib/i18n.js'
import { MOBILE } from '../lib/mobile.js'
import { gymsOf, gymLabel, activeGym } from '../lib/gym-inventory.js'
import { routineGyms, setRoutineGym, readPlaces, writePlace, browserPosition, gymFilterApplies } from '../lib/gym-routines.js'
import { webGymHere } from '../lib/gym-auto.js'
import { Button, Row, Switch, Segmented } from './ui.jsx'
import Icon from './Icon.jsx'

const update = (...a) => useStore.getState().update(...a)
const toast = m => useUI.getState().toast(m)

export const gymRoutinesSheet = gym => useUI.getState().openSheet(close => <GymRoutinesSheet gymId={gym.id} close={close} />)

function GymRoutinesSheet({ gymId, close }) {
  const S = useStore(s => s.S)
  const [q, setQ] = useState('')
  const gym = gymsOf(S).find(g => g.id === gymId)
  if (!gym) return null
  const needle = q.trim().toLocaleLowerCase()
  const shown = (S.routines || []).filter(r => !needle || String(r.name || '').toLocaleLowerCase().includes(needle))
  const linked = r => routineGyms(S, r).includes(gymId)
  const all = shown.length > 0 && shown.every(linked)
  const setAll = on => update(s => { for (const r of shown) setRoutineGym(s, r.id, gymId, on) })
  return <>
    <h3>{t('Routines at {0}', gymLabel(gym))}</h3>
    <div className="muted small" style={{ marginBottom: 12 }}>
      {t('Plan shows the routines of the active gym. One linked to no gym shows everywhere.')}
    </div>
    <input className="input" type="search" value={q} onChange={e => setQ(e.target.value)}
      placeholder={t('Search routines')} aria-label={t('Search routines')} style={{ marginBottom: 10 }} />
    {(needle ? shown.length > 0 : shown.length > 1) && <Button size="sm" variant="tinted" icon={all ? 'xmark' : 'checkCircle'} style={{ marginBottom: 10 }}
      data-gym-all onClick={() => setAll(!all)}>
      {all ? t('Unlink all shown') : t('Link all shown')}
    </Button>}
    <div className="list" style={{ marginBottom: 12 }}>
      {shown.map(r => {
        const others = routineGyms(S, r).filter(id => id !== gymId).map(id => gymLabel(gymsOf(S).find(g => g.id === id)))
        return <Row key={r.id} icon="clipboard" iconTint="var(--acc)" title={r.name}
          subtitle={others.length ? t('Also at {0}', others.join(', ')) : undefined}>
          <Switch checked={linked(r)} aria-label={t('{0} at {1}', r.name, gymLabel(gym))}
            onChange={v => update(s => { setRoutineGym(s, r.id, gymId, v) })} />
        </Row>
      })}
      {!shown.length && <div className="item small dim">{t('No routines match.')}</div>}
    </div>
    <Button variant="primary" onClick={close}>{t('Done')}</Button>
  </>
}

/** Under Settings → Your gym: the active gym's routines, and on the web its spot. */
export function GymRoutineRows() {
  const S = useStore(s => s.S)
  const gym = activeGym(S)
  const [places, setPlaces] = useState(() => readPlaces())
  const [busy, setBusy] = useState(false)
  if (!gym) return null
  const n = (S.routines || []).filter(r => routineGyms(S, r).includes(gym.id)).length
  const spot = places[gym.id]
  const save = async () => {
    if (busy) return
    setBusy(true)
    const pos = await browserPosition()
    setBusy(false)
    if (!pos) { toast(t('Couldn’t read your location. Allow it for this site in Safari and try again.')); return }
    setPlaces(writePlace(gym.id, pos))
    toast(t('Location of {0} saved', gymLabel(gym)))
  }
  const forget = () => { setPlaces(writePlace(gym.id, null)); toast(t('Location removed')) }
  return <>
    <Row icon="clipboard" iconTint="var(--acc)" title={t('Routines at {0}', gymLabel(gym))} accessory="chevron"
      subtitle={n ? t('Linked: {0}', n) : t('None linked, so every routine shows here.')} onClick={() => gymRoutinesSheet(gym)} />
    {!MOBILE && <Row icon="pin" iconTint="var(--red)" title={t('Location of {0}', gymLabel(gym))} accessory={spot ? 'none' : 'chevron'}
      subtitle={busy ? t('Reading your location…') : spot ? t('Saved on this phone. Opening the app here makes it the active gym.') : t('Stand in the gym and tap to save it.')}
      onClick={spot ? undefined : save}>
      {spot && <button className="iconbtn" aria-label={t('Remove location')} onClick={forget}><Icon name="trash" /></button>}
    </Row>}
  </>
}

/** Plan → Routines: the active gym's routines or all of them. */
export function GymFilterBar({ all, setAll }) {
  const S = useStore(s => s.S)
  const [busy, setBusy] = useState(false)
  if (!gymFilterApplies(S)) return null
  const gym = activeGym(S)
  const others = gymsOf(S).length > 1
  const detect = async () => {
    if (busy) return
    setBusy(true)
    const id = await webGymHere({ ask: true, toast })
    setBusy(false)
    if (!id) toast(t('No saved gym around here.'))
    else if (id === gym?.id) toast(t('You’re at {0}', gymLabel(gym)))
  }
  const hasSpots = !MOBILE && Object.keys(readPlaces()).length > 0
  return <div className="plan-gymbar" data-gym-filter style={{ display: 'flex', gap: 8, alignItems: 'center', margin: '4px 0 10px' }}>
    <Segmented className="grow" value={all ? 'all' : 'gym'} onChange={v => setAll(v === 'all')}
      options={[{ value: 'gym', label: gymLabel(gym) }, { value: 'all', label: t('All routines') }]} />
    {others && hasSpots && <button className="iconbtn" aria-label={t('Find my gym')} title={t('Find my gym')} disabled={busy} onClick={detect}><Icon name="pin" /></button>}
  </div>
}
