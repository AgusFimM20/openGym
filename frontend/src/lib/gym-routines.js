// Routines per gym, and the gym found by Safari's location (fork feature).
//
// Each gym (an equipment profile, lib/gym-inventory.js) has its own machines, so a routine can say
// where it is done: `routine.gyms`, a list of profile ids. No list, or an empty one, is a routine
// for any gym, which is every routine until you link one. The Plan list shows the active gym's
// routines (plus those for any gym) with a way to see all; starting a routine linked elsewhere asks
// first whether to switch the gym.
//
// The phone apps find the gym through the gym reminder's places (lib/gym-auto.js, native). The web
// app has no such places, so this keeps its own: one spot per gym, saved from "Use my location
// here" while standing in it, on this device only (localStorage, never in the synced state or a
// backup, like the native places). Location is read only when the browser already allows it, or
// when you tap a button that asks.
import { gymsOf } from './gym-inventory.ts'
import { distanceM, validLatLng } from './gym-reminder.js'

const list = v => (Array.isArray(v) ? v : [])
export const PLACES_KEY = 'opengym_web_gym_places_v1'
export const PLACE_RADIUS_M = 150

/** The gyms a routine is linked to that still exist in S. */
export function routineGyms(S, r) {
  const ids = new Set(gymsOf(S).map(g => g.id))
  return list(r?.gyms).filter(id => ids.has(id))
}

/** True when the routine can be done at gym `gymId` (no link means any gym). */
export function fitsGym(S, r, gymId) {
  const g = routineGyms(S, r)
  return !g.length || gymId == null || g.includes(gymId)
}

/** Whether filtering by gym means anything: a gym is active and some routine is linked to one. */
export function gymFilterApplies(S) {
  return S?.activeEquipId != null && gymsOf(S).some(g => g.id === S.activeEquipId) &&
    list(S?.routines).some(r => routineGyms(S, r).length > 0)
}

/** The routines to show for the active gym, in their own order. */
export function routinesForActiveGym(S) {
  if (!gymFilterApplies(S)) return list(S?.routines)
  return list(S.routines).filter(r => fitsGym(S, r, S.activeEquipId))
}

/** Link or unlink one routine and one gym (a store draft). */
export function setRoutineGym(S, routineId, gymId, on) {
  const r = list(S?.routines).find(x => x?.id === routineId)
  if (!r) return false
  const now = list(r.gyms).filter(id => id !== gymId)
  if (on) now.push(gymId)
  if (now.length) r.gyms = now
  else delete r.gyms
  return true
}

/**
 * Starting these routines at the active gym: the gym to offer instead when none of them can be
 * done here, else null. The first linked gym of the first routine that has one.
 */
export function gymToOffer(S, routineIds) {
  const active = S?.activeEquipId
  if (active == null) return null
  const routines = [].concat(routineIds || []).map(id => list(S?.routines).find(r => r?.id === id)).filter(Boolean)
  if (!routines.length || routines.some(r => fitsGym(S, r, active))) return null
  const id = routineGyms(S, routines[0])[0]
  return gymsOf(S).find(g => g.id === id) || null
}

/* ---------------- this device's spots ---------------- */

export function readPlaces(storage = globalThis.localStorage) {
  try {
    const o = JSON.parse(storage?.getItem(PLACES_KEY) || 'null')
    if (!o || typeof o !== 'object') return {}
    const out = {}
    for (const [id, p] of Object.entries(o)) {
      if (p && validLatLng(Number(p.lat), Number(p.lng))) out[id] = { lat: Number(p.lat), lng: Number(p.lng), radius: Number(p.radius) > 0 ? Number(p.radius) : PLACE_RADIUS_M }
    }
    return out
  } catch { return {} }
}

/** Save the spot of gym `id` (null removes it). */
export function writePlace(id, pos, storage = globalThis.localStorage) {
  const all = readPlaces(storage)
  if (pos && validLatLng(Number(pos.lat), Number(pos.lng))) all[id] = { lat: Number(pos.lat), lng: Number(pos.lng), radius: PLACE_RADIUS_M }
  else delete all[id]
  try { storage?.setItem(PLACES_KEY, JSON.stringify(all)) } catch { /* private mode: not kept */ }
  return all
}

/** The gym whose spot holds `pos`, nearest first; a rough fix counts for up to 50 m more. */
export function gymAt(places, pos, S) {
  if (!pos || !validLatLng(Number(pos.lat), Number(pos.lng))) return null
  const ids = new Set(gymsOf(S).map(g => g.id))
  const slack = Math.min(50, Math.max(0, Number(pos.accuracy) || 0))
  let best = null
  for (const [id, p] of Object.entries(places || {})) {
    if (!ids.has(id)) continue
    const d = distanceM(pos, p)
    if (d <= p.radius + slack && (!best || d < best.d)) best = { d, id }
  }
  return best ? best.id : null
}

/** Where the browser says we are, or null (denied, no fix in time, no geolocation). */
export function browserPosition({ nav = globalThis.navigator, timeout = 12000 } = {}) {
  return new Promise(resolve => {
    const geo = nav?.geolocation
    if (!geo) { resolve(null); return }
    try {
      geo.getCurrentPosition(
        p => resolve({ lat: p.coords.latitude, lng: p.coords.longitude, accuracy: p.coords.accuracy }),
        () => resolve(null),
        { enableHighAccuracy: true, timeout, maximumAge: 60000 },
      )
    } catch { resolve(null) }
  })
}

/** 'granted', 'prompt', 'denied' or 'unknown' (Safari before 16 has no Permissions API for it). */
export async function locationPermission(nav = globalThis.navigator) {
  try {
    const r = await nav?.permissions?.query?.({ name: 'geolocation' })
    return r?.state || 'unknown'
  } catch { return 'unknown' }
}

/* ---------------- check-in in the gym's own app ---------------- */
// A web page cannot open another app by itself unless that app publishes a link for it, and most
// gym apps do not. The iPhone's Shortcuts app can: a shortcut with "Open app" opens any app, and a
// page may run a shortcut by name. So a gym keeps the name of that shortcut (`checkin` on the
// equipment profile, synced like its other fields) and the button runs it.

/** The shortcut that opens the gym's check-in app, or ''. */
export const checkinOf = g => String(g?.checkin || '').trim()

/** Set or clear (empty name) a gym's check-in shortcut (a store draft). */
export function setGymCheckin(S, gymId, name) {
  const g = list(S?.equipProfiles).find(p => p?.id === gymId)
  if (!g) return false
  const v = String(name || '').trim().slice(0, 80)
  if (v) g.checkin = v
  else delete g.checkin
  return true
}

/** The link that runs a shortcut by its name in the iPhone's Shortcuts app. */
export const shortcutUrl = name => 'shortcuts://run-shortcut?name=' + encodeURIComponent(String(name || '').trim())

/** Run a gym's check-in shortcut. False when it has none. */
export function openCheckin(g, go = url => { globalThis.location.href = url }) {
  const name = checkinOf(g)
  if (!name) return false
  go(shortcutUrl(name))
  return true
}
