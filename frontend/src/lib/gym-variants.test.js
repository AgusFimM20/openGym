import { describe, expect, it } from 'vitest'
import { familyName, routineForActiveGym } from './gym-variants.js'
import { effectiveRoutineIds } from './history.js'

const base = active => ({
  activeEquipId: active,
  equipProfiles: [{ id: 'sv', name: 'SV' }, { id: 'casa', name: 'Club Norte' }],
  routines: [
    { id: 'push', name: 'Push', ex: [{ id: '0025' }] },
    { id: 'pushsv', name: 'Push SV', ex: [{ id: '0025' }], gyms: ['sv'] },
    { id: 'pull', name: 'Pull', ex: [{ id: '0027' }] },
    { id: 'legsv', name: 'Piernas - SV', ex: [{ id: '0043' }], gyms: ['sv'] },
    { id: 'legs', name: 'Piernas', ex: [{ id: '0043' }], gyms: ['casa'] },
  ],
  week: {}, dayPlan: {},
})

describe('familyName', () => {
  it('takes the gym names out, as whole words only', () => {
    const S = base('sv')
    expect(familyName(S, { name: 'Push SV' })).toBe('push')
    expect(familyName(S, { name: 'Piernas - SV' })).toBe('piernas')
    expect(familyName(S, { name: 'Svelte day' })).toBe('svelte day')
    expect(familyName(S, { name: 'Pecho Club Norte' })).toBe('pecho')
  })
})

describe('routineForActiveGym', () => {
  it('at SV, Push becomes Push SV', () => {
    expect(routineForActiveGym(base('sv'), 'push')).toBe('pushsv')
  })
  it('elsewhere, Push SV becomes Push', () => {
    expect(routineForActiveGym(base('casa'), 'pushsv')).toBe('push')
    expect(routineForActiveGym(base('casa'), 'push')).toBe('push')
  })
  it('prefers the one linked to the gym over one for any gym', () => {
    expect(routineForActiveGym(base('casa'), 'legsv')).toBe('legs')
    expect(routineForActiveGym(base('sv'), 'legs')).toBe('legsv')
  })
  it('leaves a routine without variants, or with no gym active, as planned', () => {
    expect(routineForActiveGym(base('sv'), 'pull')).toBe('pull')
    expect(routineForActiveGym(base(null), 'push')).toBe('push')
    expect(routineForActiveGym(base('sv'), 'gone')).toBe('gone')
  })
})

describe('today’s plan follows the gym', () => {
  it('a weekday planned with Push gives Push SV at SV and Push elsewhere', () => {
    const iso = '2026-12-14' // a Monday
    const S = base('sv')
    S.week = { 1: ['push'] }
    expect(effectiveRoutineIds(S, iso, iso)).toEqual(['pushsv'])
    S.activeEquipId = 'casa'
    expect(effectiveRoutineIds(S, iso, iso)).toEqual(['push'])
  })
  it('a day picked by hand stays what you picked', () => {
    const iso = '2026-12-14'
    const S = base('sv')
    S.dayPlan = { [iso]: 'push' }
    expect(effectiveRoutineIds(S, iso, iso)).toEqual(['push'])
  })
})
