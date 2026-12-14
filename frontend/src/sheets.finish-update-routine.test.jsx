// @vitest-environment happy-dom
// #1705: a workout started from a routine that ended up different offers the differences to the
// routine on the finish summary. Each part can be unticked, "Not now" changes nothing, and the
// update goes through the store, so the routine is stamped for sync like any other edit.
// Fork: a session whose line-up changed (an exercise swapped, left out, added or moved) gets the
// fork's Save changes / Discard (RoutineChanges, lib/routine-edits.js) for that routine instead,
// so the summary never asks twice about one routine. Update routine keeps the rest: sets, reps
// and typed weights.
import React, { act } from 'react'
import { afterEach, beforeEach, describe, expect, it } from 'vitest'
import { createRoot } from 'react-dom/client'
import { DEF, useStore } from './store/useStore.js'
import { useUI } from './store/useUI.js'
import { finishWorkoutNow } from './sheets.jsx'
import { mergeEntry } from './lib/sync-merge.ts'
import { _setLangState } from './lib/i18n-core.ts'
import de from './locales/de.js'
import ptBR from './locales/pt-BR.js'

const clone = v => JSON.parse(JSON.stringify(v))
const S = () => useStore.getState().S
const mounted = []
let host

function renderTopSheet() {
  const sheet = useUI.getState().sheets.at(-1)
  host = document.createElement('div')
  document.body.appendChild(host)
  const root = createRoot(host)
  mounted.push(root)
  act(() => root.render(sheet.render(() => useUI.getState().closeSheet(sheet.id))))
}
const settle = () => act(async () => {})
const button = text => [...host.querySelectorAll('button')].find(b => b.textContent.trim() === text)
const done = (w, r, extra = {}) => ({ w, r, done: true, ...extra })
const prog = { policy: 'linear', kind: 'up' }

const routine = () => ({ id: 'r1', name: 'Push A', ex: [
  { id: '0025', sets: 3, reps: 8, weight: 60, restSec: 150, note: 'Pause at the chest', sg: 'g1' },
  { id: '0334', sets: 3, reps: 12, weight: 8, sg: 'g1', side: true },
  { id: '0291', sets: 3, reps: 10, weight: 20 },
] })
const bench = (sets = [done(60, 8), done(60, 8), done(60, 8), done(60, 8)]) => ({ id: '0025', rid: 'r1', sg: 'g1', target: { sets: 3, reps: 8, weight: 60 }, planned: { sets: 3, reps: 8, weight: 60 }, plan: prog, sets })
const raise = () => ({ id: '0334', rid: 'r1', sg: 'g1', target: { sets: 3, reps: 12, weight: 8, side: true }, planned: { sets: 3, reps: 12, weight: 8 }, plan: prog, sets: [done(8, 12), done(8, 12), done(8, 12)] })

function install(entries, edit) {
  const st = clone(DEF)
  st.routines = [routine()]
  st.active = { id: 'fin', d: '2026-12-08', start: Date.now() - 30 * 60000, routineIds: ['r1'], routineId: 'r1', name: 'Push A', bw: null, cur: 0, entries }
  if (edit) edit(st)
  useStore.setState({ S: st, user: null })
}
async function finish() {
  act(() => finishWorkoutNow())
  renderTopSheet()
  await settle()
}

beforeEach(() => {
  globalThis.IS_REACT_ACT_ENVIRONMENT = true
  localStorage.clear()
  useUI.setState({ sheets: [], timer: null, work: null })
})
afterEach(() => {
  mounted.splice(0).forEach(r => act(() => r.unmount()))
  document.body.innerHTML = ''
})

const curl = () => ({ id: '0291', rid: 'r1', target: { sets: 3, reps: 10, weight: 20 }, planned: { sets: 3, reps: 10, weight: 20 }, plan: prog, sets: [done(20, 10), done(20, 10), done(20, 10)] })

describe('finish summary: Update routine', () => {
  it('lists the differences, all ticked, and changes nothing until the tap', async () => {
    install([bench(), raise(), curl()])
    await finish()
    const offer = host.querySelector('[data-update-routine]')
    expect(offer).toBeTruthy()
    expect(offer.textContent).toContain('Different from “Push A”')
    const lines = [...offer.querySelectorAll('[data-change]')].map(x => x.textContent)
    expect(lines.some(l => l.includes('3 → 4 sets'))).toBe(true)
    expect(lines.some(l => l.includes('Drop'))).toBe(false)
    expect([...offer.querySelectorAll('[role="checkbox"]')].every(c => c.getAttribute('aria-checked') === 'true')).toBe(true)
    expect(S().routines[0]).toEqual(routine())
    expect(button('Keep 1 change')).toBeTruthy()
    expect(host.querySelector('[data-routine-changes]')).toBeNull()
  })

  it('applies what is ticked, keeps what the slots had, and stamps the routine for sync', async () => {
    install([bench(), raise(), curl()])
    const before = S().routines[0]
    await finish()
    const workout = JSON.stringify(S().workouts.at(-1))
    act(() => button('Keep 1 change').click())
    const r = S().routines[0]
    expect(r.ex.map(x => x.id)).toEqual(['0025', '0334', '0291'])
    expect(r.ex[0]).toEqual({ ...routine().ex[0], sets: 4 })
    // Superset, per side, rest and note are untouched.
    expect(r.ex[1]).toEqual(routine().ex[1])
    expect(host.textContent).toContain('“Push A” is up to date')
    // The saved workout is as it was logged.
    expect(JSON.stringify(S().workouts.at(-1))).toBe(workout)
    // Stamped like any routine edit: a newer time, and `ex` marked as the field changed.
    expect(r._ts).toBeGreaterThan(Number(before._ts) || 0)
    expect(r._f?.ex).toBe(r._ts)
    // Another device that only renamed the routine earlier keeps its name and takes the new exercises.
    const other = { ...clone(before), name: 'Push day', _ts: r._ts - 10, _f: { name: r._ts - 10 } }
    const merged = mergeEntry(other, r)
    expect(merged.name).toBe('Push day')
    expect(merged.ex[0].sets).toBe(4)
  })

  it('names a removal in words of its own, not as a drop set (QA 1.4.7)', () => {
    expect(de['Remove {0} from the routine']).toMatch(/ aus der Routine entfernen$/)
    expect(ptBR['Remove {0} from the routine']).toBe('Tirar {0} da rotina')
    expect(ptBR['Remove {0} from the routine']).not.toBe(ptBR['Drop {0}'])
  })

  it('"Not now" takes the offer away and leaves the routine alone', async () => {
    install([bench(), raise(), curl()])
    await finish()
    act(() => button('Not now').click())
    expect(host.querySelector('[data-offer]')).toBeNull()
    expect(S().routines[0].ex).toEqual(routine().ex)
  })

  it('refuses a routine edited or deleted meanwhile on another device', async () => {
    install([bench(), raise(), curl()])
    await finish()
    act(() => useStore.getState().update(s => { s.routines[0].ex[2].note = 'from the tablet' }))
    act(() => button('Keep 1 change').click())
    expect(S().routines[0].ex[0].sets).toBe(3)
    expect(S().routines[0].ex[2].note).toBe('from the tablet')
    expect(host.querySelector('[data-offer]')).toBeNull()
  })

  it('says nothing when the session followed the routine', async () => {
    install([bench([done(60, 8), done(60, 8), done(60, 8)]), raise(), curl()])
    await finish()
    expect(host.querySelector('[data-update-routine]')).toBeNull()
    expect(host.querySelector('[data-routine-changes]')).toBeNull()
  })

  it('a changed line-up gets Save changes / Discard instead, and only once', async () => {
    install([bench(), raise()])
    await finish()
    expect(host.querySelector('[data-update-routine]')).toBeNull()
    const box = host.querySelector('[data-routine-changes]')
    expect(box).toBeTruthy()
    expect(box.textContent).toContain('Changes to “Push A”')
    expect(box.textContent).toContain('Left out:')
    act(() => button('Discard').click())
    expect(S().routines[0].ex).toEqual(routine().ex)
    expect(host.textContent).toContain('Discarded. The routine stays as it was.')
  })

  it('an exercise added in the session joins the routine on Save changes', async () => {
    const added = { id: '0700', rid: 'r1', addedInSession: true, target: { sets: 2, reps: 10 }, sets: [done(10, 10), done(10, 10)] }
    install([bench([done(60, 8), done(60, 8), done(60, 8)]), raise(), curl(), clone(added)])
    await finish()
    expect(host.querySelector('[data-update-routine]')).toBeNull()
    expect(host.querySelector('[data-routine-changes]').textContent).toContain('New:')
    act(() => button('Save changes').click())
    expect(S().routines[0].ex.map(x => x.id)).toEqual(['0025', '0334', '0291', '0700'])
  })
})
