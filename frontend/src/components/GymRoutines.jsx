// Routines per gym and the gym's spot for the web app (lib/gym-routines.js): the rows under
// Settings → Equipment → Your gym, the sheet that links routines, and the Plan's filter bar.
import { useEffect, useRef, useState } from 'react'
import { useStore } from '../store/useStore.js'
import { useUI } from '../store/useUI.js'
import { t } from '../lib/i18n.js'
import { MOBILE } from '../lib/mobile.js'
import { gymsOf, gymLabel, activeGym } from '../lib/gym-inventory.ts'
import { routineGyms, setRoutineGym, readPlaces, writePlace, browserPosition, gymFilterApplies, checkinOf, setGymCheckin, openCheckin } from '../lib/gym-routines.js'
import { webGymHere } from '../lib/gym-auto.js'
import { Button, Row, Switch, Segmented } from './ui.jsx'
import Icon from './Icon.jsx'
import { menuSheet } from '../sheets.jsx'
import { findPlaces, placeOfPick } from '../lib/gym-places.js'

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
  const here = async () => {
    if (busy) return
    setBusy(true)
    const pos = await browserPosition()
    setBusy(false)
    if (!pos) { toast(t('Couldn’t read your location. Allow it for this site in Safari and try again.')); return }
    setPlaces(writePlace(gym.id, pos))
    toast(t('Location of {0} saved', gymLabel(gym)))
  }
  const search = () => useUI.getState().openSheet(close => <PlaceSearchSheet gym={gym} close={close}
    onPick={pos => { setPlaces(writePlace(gym.id, pos)); toast(t('Location of {0} saved', gymLabel(gym))) }} />)
  const forget = () => { setPlaces(writePlace(gym.id, null)); toast(t('Location removed')) }
  const choose = () => menuSheet({
    title: t('Location of {0}', gymLabel(gym)),
    items: [
      { icon: 'location', label: t('Use where I am now'), onClick: here },
      { icon: 'magnifier', label: t('Search an address or a gym'), onClick: search },
      ...(spot ? [{ icon: 'trash', label: t('Remove location'), danger: true, onClick: forget }] : []),
    ],
  })
  return <>
    <Row icon="clipboard" iconTint="var(--acc)" title={t('Routines at {0}', gymLabel(gym))} accessory="chevron"
      subtitle={n ? t('Linked: {0}', n) : t('None linked, so every routine shows here.')} onClick={() => gymRoutinesSheet(gym)} />
    {!MOBILE && <Row icon="pin" iconTint="var(--red)" title={t('Location of {0}', gymLabel(gym))} accessory="chevron"
      subtitle={busy ? t('Reading your location…') : spot ? t('Saved on this phone. Opening the app here makes it the active gym.') : t('Tap to use where you are or to search the address.')}
      onClick={choose} />}
    <Row icon="qr" iconTint="var(--indigo)" title={t('Check-in at {0}', gymLabel(gym))} accessory="chevron"
      subtitle={checkinOf(gym) ? t('Runs the shortcut “{0}”', checkinOf(gym)) : t('Open your gym’s app with one tap.')}
      onClick={() => checkinSheet(gym)} />
  </>
}

export const checkinSheet = gym => useUI.getState().openSheet(close => <CheckinSheet gymId={gym.id} close={close} />)

// The gym's check-in app, opened through a shortcut of the iPhone's Shortcuts app (lib/gym-routines.js).
function CheckinSheet({ gymId, close }) {
  const S = useStore(s => s.S)
  const gym = gymsOf(S).find(g => g.id === gymId)
  const [name, setName] = useState(() => checkinOf(gym) || t('Check-in {0}', gymLabel(gym)))
  if (!gym) return null
  const save = () => { update(s => { setGymCheckin(s, gymId, name) }); toast(t('Check-in saved')); close() }
  const clear = () => { update(s => { setGymCheckin(s, gymId, '') }); close() }
  return <>
    <h3>{t('Check-in at {0}', gymLabel(gym))}</h3>
    <ol className="small" style={{ margin: '0 0 12px', paddingInlineStart: 20, lineHeight: 1.5 }}>
      <li>{t('Open the Shortcuts app, tap + and add the action “Open App”.')}</li>
      <li>{t('Pick your gym’s app (for example Fiter) and name the shortcut.')}</li>
      <li>{t('Write that same name here and try it.')}</li>
    </ol>
    <input className="input" value={name} maxLength={80} onChange={e => setName(e.target.value)}
      aria-label={t('Shortcut name')} placeholder={t('Shortcut name')} style={{ marginBottom: 10 }} />
    <div className="row" style={{ gap: 8, flexWrap: 'wrap', marginBottom: 10 }}>
      <Button variant="tinted" icon="qr" disabled={!name.trim()} onClick={() => openCheckin({ checkin: name })}>{t('Try it')}</Button>
      {checkinOf(gym) && <Button variant="danger" icon="trash" onClick={clear}>{t('Remove')}</Button>}
    </div>
    <Button variant="primary" disabled={!name.trim()} data-checkin-save onClick={save}>{t('Save')}</Button>
  </>
}

/** One tap to the active gym's check-in app, wherever it is placed. Nothing without a shortcut. */
export function CheckinButton({ style }) {
  const S = useStore(s => s.S)
  const gym = activeGym(S)
  if (!checkinOf(gym)) return null
  return <Button size="sm" variant="tinted" icon="qr" style={style} data-checkin onClick={() => openCheckin(gym)}>{t('Check in at {0}', gymLabel(gym))}</Button>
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

// Search a place for the gym's spot, from anywhere: OpenStreetMap's search (lib/gym-places.js).
function PlaceSearchSheet({ gym, close, onPick }) {
  const [q, setQ] = useState('')
  const [rows, setRows] = useState([])
  const [state, setState] = useState('idle')
  const seq = useRef(0)
  useEffect(() => {
    const n = ++seq.current
    if (q.trim().length < 3) { setRows([]); setState('idle'); return }
    setState('busy')
    const tm = setTimeout(async () => {
      try {
        const r = await findPlaces(q)
        if (n !== seq.current || r === null) return
        setRows(r.slice(0, 8)); setState(r.length ? 'idle' : 'none')
      } catch { if (n === seq.current) setState('error') }
    }, 450)
    return () => clearTimeout(tm)
  }, [q])
  const pick = async row => {
    const p = await placeOfPick(row).catch(() => null)
    if (!p) { toast(t('Couldn’t find that place. Try another.')); return }
    onPick({ lat: p.lat, lng: p.lng })
    close()
  }
  return <>
    <h3>{t('Location of {0}', gymLabel(gym))}</h3>
    <input className="input" type="search" autoFocus value={q} onChange={e => setQ(e.target.value)}
      placeholder={t('Gym name or address, with the city')} aria-label={t('Gym name or address, with the city')} style={{ marginBottom: 10 }} />
    <div className="list" style={{ marginBottom: 8 }} data-place-results>
      {rows.map(r => <Row key={r.id || r.lat + ',' + r.lng} icon="pin" iconTint="var(--red)" title={r.name} subtitle={r.address} accessory="chevron" onClick={() => pick(r)} />)}
      {state === 'busy' && <div className="item small dim">{t('Searching…')}</div>}
      {state === 'none' && <div className="item small dim">{t('Nothing found. Add the city or the street number.')}</div>}
      {state === 'error' && <div className="item small dim">{t('No connection. Try again with internet.')}</div>}
    </div>
    <div className="muted small" style={{ marginBottom: 12 }}>{t('Search by OpenStreetMap. Only what you type is sent.')}</div>
    <Button onClick={close}>{t('Cancel')}</Button>
  </>
}
