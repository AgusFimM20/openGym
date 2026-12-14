// The same session in each gym (fork feature, with lib/gym-routines.js). "Push" at home and
// "Push SV" at the SV gym are one plan slot done on different machines: a routine's name without
// the names of your gyms is its family, and today's planned routine becomes the member of its
// family that fits the active gym. Pure and import-free: lib/history/day-plan.ts (and through it the MCP
// server) reads it.

const list = v => (Array.isArray(v) ? v : [])
const fold = s => String(s || '').toLocaleLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '')
const escape = s => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')

const gymIds = S => new Set(list(S?.equipProfiles).filter(p => p && p.id != null).map(p => p.id))
const linkedGyms = (S, r, ids = gymIds(S)) => list(r?.gyms).filter(id => ids.has(id))

/** A routine's name with every gym's name taken out: "Push SV" and "Push" share "push". */
export function familyName(S, r) {
  let name = ' ' + fold(r?.name) + ' '
  for (const p of list(S?.equipProfiles)) {
    const g = fold(p?.name).trim()
    if (g) name = name.replace(new RegExp('(^|[^\\p{L}\\p{N}])' + escape(g) + '(?=$|[^\\p{L}\\p{N}])', 'gu'), '$1')
  }
  return name.replace(/[\s\-–—·|/()[\]_.,:]+/g, ' ').trim()
}

/**
 * The routine to do for planned routine `id` at the active gym: the family member linked to that
 * gym, else the planned one if it can be done there, else a member that can. `id` itself when
 * nothing fits better, no gym is active, or the routine is gone.
 */
export function routineForActiveGym(S, id) {
  const gym = S?.activeEquipId
  const ids = gymIds(S)
  if (gym == null || !ids.has(gym)) return id
  const routines = list(S?.routines)
  const planned = routines.find(r => r?.id === id)
  if (!planned) return id
  const base = familyName(S, planned)
  if (!base) return id
  const family = routines.filter(r => r && familyName(S, r) === base)
  if (family.length < 2) return id
  const here = family.filter(r => linkedGyms(S, r, ids).includes(gym))
  if (here.some(r => r.id === id)) return id
  if (here.length) return here[0].id
  const fits = r => { const g = linkedGyms(S, r, ids); return !g.length || g.includes(gym) }
  if (fits(planned)) return id
  return (family.find(fits) || planned).id
}
