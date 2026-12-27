/* A screen with one of its parts taken off: a condition, the ranking, a sector, a Radar list. One rule for the two that need it: the page, when a person takes a part off, and the service (apps/screener-table
   src/ask.ts), which says beforehand what that would find. */
interface Parts { logic: 'all' | 'any' | 'some'; need: number; conds: { id: string }[]; uni: any; rank?: unknown; like?: unknown }
/** the lists of the Radar as one part ("in any of the 7 lists") */
export const RADAR = 'any';
/** whether anything is asked at all */
export const asks = (a: Parts): boolean => { const u = a.uni; return !!(a.conds.length || a.rank || a.like || u.only?.length || u.idx.length || u.sec.length || u.ind.length || u.grp.length || u.cap.some((x: number | null) => x !== null) || u.adv !== null || u.price !== null || Object.keys(u.radar).length) };
/** the screen without the part `k`, `v` (words.ts Part; a condition is "cond" and its id), or null when nothing is left to ask */
export function without<A extends Parts>(a: A, k: string, v: string): A | null {
  const b: A = structuredClone(a), u = b.uni;
  if (k === 'cond') b.conds = b.conds.filter(c => c.id !== v); else if (k === 'rank') delete b.rank; else if (k === 'like') delete b.like; else if (k === 'only') u.only = []; else if (k === 'cap') u.cap = [null, null];
  else if (k === 'radar') { if (v === RADAR) u.radar = {}; else delete u.radar[v]; const n = Object.keys(u.radar).length; if (u.radar_min != null) u.radar_min = n < 2 ? null : Math.min(u.radar_min, n) }
  else if (Array.isArray(u[k])) u[k] = u[k].filter((x: string) => x !== v); else u[k] = null;
  if (b.conds.length < 2) b.logic = 'all'; b.need = Math.max(1, Math.min(b.need, b.conds.length)); return asks(b) ? b : null;
}
