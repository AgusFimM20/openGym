import { entryRoutineId } from './history.ts'
import { hasCompletedWork } from './workout-model.ts'
import { copiedEntry } from './session-routines.js'

// "Save changes" / "Discard" on the finish summary. A machine was taken, so a routine's exercise
// was swapped for another, moved, dropped or joined by a new one during the session. Finishing
// shows what changed against each routine the session came from, and one tap writes the session's
// line-up back into that routine. Closing the summary or Discard leaves the routine as it was, so
// the next session starts the way this one did.
//
// Only the line-up is compared: which exercises, in what order, in which superset. An exercise the
// routine already had keeps the routine's own setup (sets, reps, rule): today's numbers are the
// progression's business, not a change of plan. An exercise new to the routine is copied with the
// setup it was done with today (copiedEntry, the copy Save as routine makes).

const list = v => (Array.isArray(v) ? v : [])

// A superset tag left on one exercise is no superset.
function tidyGroups(ex) {
  return ex.map((cfg, i) => {
    if (cfg.sg == null || cfg.sg === '') { const { sg, ...rest } = cfg; return rest }
    const prev = ex[i - 1]?.sg, next = ex[i + 1]?.sg
    if (prev === cfg.sg || next === cfg.sg) return cfg
    const { sg, ...rest } = cfg
    return rest
  })
}

const sameLineup = (a, b) => a.length === b.length && a.every((x, i) => x.id === b[i].id && (x.sg ?? null) === (b[i].sg ?? null))

/**
 * What the session changed in each routine it was built from. One record per changed routine:
 * { routineId, name, ex, added, removed, swaps, moved }, where `ex` is the routine's new line-up
 * and added/removed are exercise ids (a removed one paired with a swapped-in one is a swap).
 */
export function routineEdits(active, routines = []) {
  if (!active || active.backfill || active.editingWorkoutId) return []
  const entries = list(active.entries)
  const out = []
  for (const routine of list(routines)) {
    if (!routine || routine.id == null || !Array.isArray(routine.ex)) continue
    const mine = entries.filter(e => e && e.id != null && entryRoutineId(active, e) === routine.id)
    if (!mine.length) continue
    const used = new Array(routine.ex.length).fill(false)
    const ex = []
    const fresh = []
    for (const entry of mine) {
      const at = routine.ex.findIndex((cfg, i) => !used[i] && cfg?.id === entry.id)
      if (at >= 0) {
        used[at] = true
        const cfg = structuredClone(routine.ex[at])
        if (entry.sg != null && entry.sg !== '') cfg.sg = entry.sg
        else delete cfg.sg
        ex.push(cfg)
        continue
      }
      // Added and never done: it was not part of the workout. A swap is kept even if skipped:
      // it is the exercise chosen for that slot.
      const done = list(entry.sets).some(hasCompletedWork)
      if (entry.addedInSession === true && !done) continue
      if (ex.some(c => c.id === entry.id) && !done) continue
      const cfg = copiedEntry(entry, routine)
      delete cfg.addedInSession
      ex.push(cfg)
      fresh.push(entry)
    }
    const removed = routine.ex.filter((cfg, i) => !used[i] && cfg?.id != null).map(cfg => cfg.id)
    const next = tidyGroups(ex)
    if (!next.length || sameLineup(tidyGroups(routine.ex.filter(Boolean)), next)) continue
    // Pair what left with what came in without the Add exercise marker: those are swaps.
    const swappedIn = fresh.filter(e => e.addedInSession !== true).map(e => e.id)
    const swaps = []
    const left = [...removed]
    while (swappedIn.length && left.length) swaps.push({ from: left.shift(), to: swappedIn.shift() })
    const added = [...swappedIn, ...fresh.filter(e => e.addedInSession === true).map(e => e.id)]
    const kept = routine.ex.filter((cfg, i) => used[i]).map(cfg => cfg.id)
    const keptNow = next.filter(cfg => kept.includes(cfg.id)).map(cfg => cfg.id)
    const moved = kept.join('|') !== keptNow.join('|')
    out.push({ routineId: routine.id, name: routine.name, ex: next, added, removed: left, swaps, moved })
  }
  return out
}

/** Write a record from routineEdits into the routine (a store draft). True when it was found. */
export function applyRoutineEdit(routines, edit) {
  const routine = list(routines).find(r => r?.id === edit?.routineId)
  if (!routine || !Array.isArray(edit.ex) || !edit.ex.length) return false
  routine.ex = structuredClone(edit.ex)
  return true
}
