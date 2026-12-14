// @vitest-environment happy-dom
import { describe, expect, it } from 'vitest'
import {
  routineGyms, fitsGym, gymFilterApplies, routinesForActiveGym, setRoutineGym, gymToOffer,
  readPlaces, writePlace, gymAt, PLACES_KEY,
} from './gym-routines.js'
import { webGymHere } from './gym-auto.js'

const state = () => ({
  activeEquipId: 'sv',
  equipProfiles: [{ id: 'sv', name: 'SV' }, { id: 'home', name: 'Casa' }],
  routines: [
    { id: 'a', name: 'Pecho SV', ex: [], gyms: ['sv'] },
    { id: 'b', name: 'Piernas casa', ex: [], gyms: ['home'] },
    { id: 'c', name: 'Core', ex: [] },
    { id: 'd', name: 'Vieja', ex: [], gyms: ['gone'] },
  ],
})
const memory = () => { const m = {}; return { getItem: k => m[k] ?? null, setItem: (k, v) => { m[k] = v } } }

describe('routines per gym', () => {
  it('reads only gyms that still exist', () => {
    const S = state()
    expect(routineGyms(S, S.routines[0])).toEqual(['sv'])
    expect(routineGyms(S, S.routines[3])).toEqual([])
  })

  it('a routine without a gym fits every gym', () => {
    const S = state()
    expect(fitsGym(S, S.routines[2], 'home')).toBe(true)
    expect(fitsGym(S, S.routines[0], 'home')).toBe(false)
  })

  it('shows the active gym’s routines and those for any gym', () => {
    expect(routinesForActiveGym(state()).map(r => r.id)).toEqual(['a', 'c', 'd'])
  })

  it('filters nothing until a routine is linked, or with no active gym', () => {
    const S = state()
    S.routines.forEach(r => { delete r.gyms })
    expect(gymFilterApplies(S)).toBe(false)
    expect(routinesForActiveGym(S)).toHaveLength(4)
    expect(gymFilterApplies({ ...state(), activeEquipId: null })).toBe(false)
  })

  it('links and unlinks, leaving no empty list behind', () => {
    const S = state()
    setRoutineGym(S, 'c', 'sv', true)
    expect(S.routines[2].gyms).toEqual(['sv'])
    setRoutineGym(S, 'c', 'sv', false)
    expect('gyms' in S.routines[2]).toBe(false)
    expect(setRoutineGym(S, 'nope', 'sv', true)).toBe(false)
  })

  it('offers the routine’s gym only when it cannot be done at the active one', () => {
    const S = state()
    expect(gymToOffer(S, ['b'])?.id).toBe('home')
    expect(gymToOffer(S, ['a'])).toBeNull()
    expect(gymToOffer(S, ['c'])).toBeNull()
    expect(gymToOffer(S, ['b', 'c'])).toBeNull()
    expect(gymToOffer(S, [])).toBeNull()
  })
})

describe('gym spots on this device', () => {
  it('saves, reads back and removes a spot', () => {
    const st = memory()
    writePlace('sv', { lat: -34.6, lng: -58.4 }, st)
    expect(readPlaces(st).sv).toMatchObject({ lat: -34.6, lng: -58.4, radius: 150 })
    writePlace('sv', null, st)
    expect(readPlaces(st)).toEqual({})
    st.setItem(PLACES_KEY, '{broken')
    expect(readPlaces(st)).toEqual({})
  })

  it('finds the nearest gym whose radius holds the spot', () => {
    const S = state()
    const places = { sv: { lat: -34.6, lng: -58.4, radius: 150 }, home: { lat: -34.61, lng: -58.4, radius: 150 } }
    expect(gymAt(places, { lat: -34.6005, lng: -58.4 }, S)).toBe('sv')
    expect(gymAt(places, { lat: -34.7, lng: -58.4 }, S)).toBeNull()
    expect(gymAt({ gone: places.sv }, { lat: -34.6, lng: -58.4 }, S)).toBeNull()
  })
})

describe('webGymHere', () => {
  const store = S => {
    const box = { S }
    return { getState: () => ({ S: box.S, update: f => f(box.S) }), box }
  }
  const places = { home: { lat: 1, lng: 1, radius: 150 } }

  it('switches to the gym it is standing in, when the browser already allows location', async () => {
    const s = store(state())
    const toasts = []
    const id = await webGymHere({ store: s, toast: m => toasts.push(m), places, perm: async () => 'granted', locate: async () => ({ lat: 1, lng: 1 }) })
    expect(id).toBe('home')
    expect(s.box.S.activeEquipId).toBe('home')
    expect(toasts).toHaveLength(1)
  })

  it('never asks for location on its own', async () => {
    let asked = false
    const id = await webGymHere({ store: store(state()), places, perm: async () => 'prompt', locate: async () => { asked = true; return null } })
    expect(id).toBe(false)
    expect(asked).toBe(false)
  })

  it('asks when a button says so, and does nothing without spots', async () => {
    const s = store(state())
    expect(await webGymHere({ store: s, ask: true, places, perm: async () => 'prompt', locate: async () => ({ lat: 1, lng: 1 }), toast: () => {} })).toBe('home')
    expect(await webGymHere({ store: s, ask: true, places: {}, locate: async () => ({ lat: 1, lng: 1 }) })).toBe(false)
  })
})

describe('check-in shortcut', async () => {
  const { checkinOf, setGymCheckin, shortcutUrl, openCheckin } = await import('./gym-routines.js')
  it('keeps a trimmed name on the gym and clears it when empty', () => {
    const S = state()
    setGymCheckin(S, 'sv', '  Check-in SV ')
    expect(checkinOf(S.equipProfiles[0])).toBe('Check-in SV')
    setGymCheckin(S, 'sv', '')
    expect('checkin' in S.equipProfiles[0]).toBe(false)
    expect(setGymCheckin(S, 'nope', 'x')).toBe(false)
  })
  it('runs the shortcut by name through the Shortcuts app', () => {
    expect(shortcutUrl('Check-in SV')).toBe('shortcuts://run-shortcut?name=Check-in%20SV')
    const went = []
    expect(openCheckin({ checkin: 'Abrir Fiter' }, u => went.push(u))).toBe(true)
    expect(went).toEqual(['shortcuts://run-shortcut?name=Abrir%20Fiter'])
    expect(openCheckin({}, u => went.push(u))).toBe(false)
  })
})
