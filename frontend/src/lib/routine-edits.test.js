import { describe, expect, it } from 'vitest'
import { routineEdits, applyRoutineEdit } from './routine-edits.js'

const routine = () => ({ id: 'r1', name: 'Push A', ex: [
  { id: '0025', sets: 3, reps: 8, weight: 60 },
  { id: '0047', sets: 3, reps: 10, weight: 20 },
  { id: '0334', sets: 3, reps: 12, weight: 8 },
] })
const done = (w, r) => ({ w, r, done: true })
const entry = (id, extra = {}) => ({ id, rid: 'r1', target: { sets: 2, reps: 10, weight: 30 }, sets: [done(30, 10), done(30, 10)], ...extra })
const active = entries => ({ id: 'a', routineIds: ['r1'], routineId: 'r1', entries })

describe('routineEdits', () => {
  it('says nothing when the session followed the routine', () => {
    expect(routineEdits(active([entry('0025'), entry('0047'), entry('0334')]), [routine()])).toEqual([])
  })

  it('reads a swap: the slot keeps its place, the new exercise its setup of today', () => {
    const [e] = routineEdits(active([entry('0025'), entry('0294'), entry('0334')]), [routine()])
    expect(e).toMatchObject({ routineId: 'r1', name: 'Push A', swaps: [{ from: '0047', to: '0294' }], added: [], removed: [], moved: false })
    expect(e.ex.map(x => x.id)).toEqual(['0025', '0294', '0334'])
    expect(e.ex[1]).toMatchObject({ sets: 2, reps: 10, weight: 30 })
    expect(e.ex[1].rid).toBeUndefined()
    // The exercises the routine had keep its own setup, not today's numbers.
    expect(e.ex[0]).toEqual({ id: '0025', sets: 3, reps: 8, weight: 60 })
  })

  it('reads a new order, a removal and an addition', () => {
    const [e] = routineEdits(active([entry('0334'), entry('0025'), entry('0586', { addedInSession: true })]), [routine()])
    expect(e.moved).toBe(true)
    expect(e.removed).toEqual(['0047'])
    expect(e.added).toEqual(['0586'])
    expect(e.ex.map(x => x.id)).toEqual(['0334', '0025', '0586'])
  })

  it('leaves out an exercise added and never done', () => {
    const skipped = entry('0586', { addedInSession: true, sets: [{ w: 10, r: 10 }] })
    expect(routineEdits(active([entry('0025'), entry('0047'), entry('0334'), skipped]), [routine()])).toEqual([])
  })

  it('does nothing for a workout logged into the past or edited later', () => {
    const swapped = [entry('0025'), entry('0294'), entry('0334')]
    expect(routineEdits({ ...active(swapped), backfill: {} }, [routine()])).toEqual([])
    expect(routineEdits({ ...active(swapped), editingWorkoutId: 'w1' }, [routine()])).toEqual([])
  })

  it('works per routine on a combined day', () => {
    const r2 = { id: 'r2', name: 'Pull', ex: [{ id: '0027', sets: 3, reps: 8, weight: 40 }] }
    const list = routineEdits({ id: 'a', routineIds: ['r1', 'r2'], entries: [
      entry('0025'), entry('0047'), entry('0334'), { ...entry('0294'), rid: 'r2' },
    ] }, [routine(), r2])
    expect(list.map(e => e.routineId)).toEqual(['r2'])
    expect(list[0].swaps).toEqual([{ from: '0027', to: '0294' }])
  })
})

describe('applyRoutineEdit', () => {
  it('writes the new line-up into the routine and nothing else', () => {
    const routines = [routine()]
    const [e] = routineEdits(active([entry('0025'), entry('0294'), entry('0334')]), routines)
    expect(applyRoutineEdit(routines, e)).toBe(true)
    expect(routines[0].ex.map(x => x.id)).toEqual(['0025', '0294', '0334'])
    expect(routines[0].name).toBe('Push A')
    expect(routineEdits(active([entry('0025'), entry('0294'), entry('0334')]), routines)).toEqual([])
    expect(applyRoutineEdit(routines, { routineId: 'nope', ex: [] })).toBe(false)
  })
})
