/* A screen with one of its parts taken off: a condition, the ranking, a sector, a Radar list. One rule for the two that need it: the page, when a person takes a part off, and the service (apps/screener-table
   src/ask.ts), which says beforehand what that would find. */
import { after, partsOf } from '../../shared/screen-parts.ts';
interface Parts { logic: 'all' | 'any' | 'some'; need: number; conds: { id: string; op?: string; among?: string; g?: string; after?: string }[]; uni: any; rank?: unknown; like?: unknown; topics?: { t: string; is?: string[] }[]; same?: 1 }
/** the lists of the Radar as one part ("in any of the 7 lists") */
export const RADAR = 'any';
/** whether anything is asked at all */
export const asks = (a: Parts): boolean => { const u = a.uni; return !!(a.conds.length || a.rank || a.like || a.topics?.some(t => t.is) || u.only?.length || u.idx.length || u.sec.length || u.ind.length || u.grp.length || u.cap.some((x: number | null) => x !== null) || u.adv !== null || u.price !== null || Object.keys(u.radar).length || Object.values(u.not ?? {}).some((x: any) => x.length)) };
/** the screen without the part `k`, `v` (words.ts Part; a condition is "cond" and its id, those joined with one another "group" and their ids), or null when nothing is left to ask */
export function without<A extends Parts>(a: A, k: string, v: string, /** of a table: with nothing asked it is of every stock */ bare = false): A | null {
  const b: A = structuredClone(a), u = b.uni;
  if (k === 'cond') b.conds = b.conds.filter(c => c.id !== v); else if (k === 'group') { const ids = v.split(','); b.conds = b.conds.filter(c => !ids.includes(c.id)) } else if (k === 'rank') delete b.rank; else if (k === 'like') delete b.like; else if (k === 'topic') { b.topics = b.topics?.filter(t => t.t !== v); if (!b.topics?.length) { delete b.topics; delete b.same } } else if (k.startsWith('not.')) { const f = k.slice(4), xs = f === 'only' ? [] : (u.not?.[f] ?? []).filter((x: string) => x !== v); if (xs.length) u.not[f] = xs; else if (u.not) delete u.not[f]; if (u.not && !Object.keys(u.not).length) delete u.not } else if (k === 'only') u.only = []; else if (k === 'cap') u.cap = [null, null];
  else if (k === 'radar') { if (v === RADAR) u.radar = {}; else delete u.radar[v]; const n = Object.keys(u.radar).length; if (u.radar_min != null) u.radar_min = !n || n < 2 && u.radar_min ? null : Math.min(u.radar_min, n) }
  else if (Array.isArray(u[k])) u[k] = u[k].filter((x: string) => x !== v); else u[k] = null;
  for (const c of b.conds) if (c.after && !b.conds.some(x => x.id === c.after)) delete c.after; /* what it came after is gone: it then stands alone (M1620) */
  if (b.conds.length < 2) b.logic = 'all'; b.need = Math.max(1, Math.min(b.need, partsOf(b.conds.filter(c => !after(c))).length)); return bare || asks(b) ? b : null;
}
