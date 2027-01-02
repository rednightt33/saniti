/* Whether a question is a new one or goes on from an answer above is the model's to say (`above`, EXEC UD1163; the user 2027-01-01: "kenapa tidak biarkan AI yang menangkap maksud dari pertanyaan"). Where it read it the other way than it was meant, one press puts it right: what stands beside "Understood as"
   gives the same question with the conditions of that answer taken along, or without them. Both are in the conversation already, so no model is asked and nothing is paid. */
import { MAX_CONDITIONS, Refused, type Ask, type Cond, type Screener } from './screen.ts';
import type { Turn } from './chat.ts';

export type Way = 'one' | 'both';
/** what stands beside the chips, and what is asked by pressing it, in the language of the answer */
export const LINKS: Record<Way, { t: string; id: string; en: string }> = { one: { t: 'Only the new one', id: 'Hanya yang baru', en: 'Only the new one' }, both: { t: 'Add the ones above', id: 'Gabungkan dengan syarat di atas', en: 'Add the ones above' } };
/** the press, or the same words typed */
export const wayIn = (q: string): Way | null => { const w = q.toLowerCase().replace(/[^a-z ]/g, ' ').replace(/\s+/g, ' ').trim(); return (Object.keys(LINKS) as Way[]).find(k => LINKS[k].id.toLowerCase() === w || LINKS[k].en.toLowerCase() === w) ?? null };
/** What an answer gave, as the page tells it: names, days and how many, in one line. No bracket, for the line it stands in is the program's own */
export const MOST_TOLD = 320;
export const gaveOf = (x: unknown): string => { const t = typeof x !== 'string' ? '' : x.replace(/[[\]{}\s]+/g, ' ').trim(); if (t.length <= MOST_TOLD) return t; const s = t.slice(0, MOST_TOLD - 4), k = s.lastIndexOf(', '); return `${k > 0 ? s.slice(0, k) : s} ...` } /* never half a day or half a name */;

type Any = { id: string; i: string; f: string; after?: string; span?: number; g?: string; p?: unknown; br?: string; n?: number; w?: number; st?: unknown; op?: string; v?: unknown; as?: object };
const sorted1 = (x: object): string => JSON.stringify(Object.entries(x).filter(([, v]) => v !== undefined).sort(([a], [b]) => a < b ? -1 : 1));
/** all a condition says, without its place among others. A state is its name: "turns positive" is kept as "crossed above 0" where it was heard in a number, and as the state once it has gone round by the model (ERRORS M2021). Of one that stands in an order, how far back it looks is told by the order */
const whole = (c: Any, tied: boolean): string => { const { id: _1, after: _2, span: _3, g: _4, as: _5, ...x } = c; if (x.st) { delete x.op; delete x.v } if (tied) { delete x.n; delete x.w } return sorted1(x) };
/** The same condition written twice, each within its own list. The settings its indicator had on the chart count where both have them written out */
export function sameOf<C extends Any>(as: readonly C[], bs: readonly C[]): (a: C, b: C) => boolean {
  const ties = (xs: readonly C[]) => new Set(xs.flatMap(c => c.after === undefined ? [] : [c.id, c.after])), A = ties(as), B = ties(bs); return (a, b) => { const tied = A.has(a.id) || B.has(b.id); return whole(a, tied) === whole(b, tied) && (!a.as || !b.as || sorted1(a.as) === sorted1(b.as)) };
}
/** the same figure with the same settings, whatever it is held against: one of them stands in the other's place */
const figure = (c: Any): string => JSON.stringify([c.i, c.f, c.p ?? {}, c.br ?? '']);
/** The conditions of one list or more as one, each with its own number. One that stood in an order and stands in none now is of its own day again: how far back it was looked for went with the order ("in the last 20 days" of a break that was asked for over all the days, ERRORS M2021) */
const numbered = <C extends Any>(groups: readonly (readonly C[])[]): C[] => {
  const at = new Map<string, string>(); let n = 0; for (const [k, g] of groups.entries()) for (const c of g) at.set(`${k}:${c.id}`, `c${++n}`);
  return groups.flatMap((g, k) => g.map(c => { const { after, span, ...x } = c, to = after === undefined ? undefined : at.get(`${k}:${after}`); return { ...x, id: at.get(`${k}:${c.id}`)!, ...(to ? { after: to, ...(span !== undefined ? { span } : {}) } : {}) } as C }));
};
const loosed = <C extends Any>(all: readonly C[], left: readonly C[]): C[] => { const ties = (xs: readonly C[]) => new Set(xs.flatMap(c => c.after === undefined || !xs.some(y => y.id === c.after) ? [] : [c.id, c.after])), was = ties(all), now = ties(left); return left.map(c => { if (!was.has(c.id) || now.has(c.id)) return c; const { w: _, ...x } = c; return { ...x, ...(x.n === undefined ? {} : { n: 1 }) } as C }) };
/** The conditions of the other reading. Those of the answer above stand in this one, all of them: it without them. None of them does: both together. Some of them: something was changed, and there is no other reading */
export function otherConds<C extends Any>(above: readonly C[], now: readonly C[]): { way: Way; conds: C[] } | null {
  if (!above.length) return null; const same = sameOf(above, now), stands = (a: C) => now.some(c => same(a, c)); if (above.every(stands)) return { way: 'one', conds: numbered([loosed(now, now.filter(c => !above.some(a => same(a, c))))]) };
  return above.some(stands) || now.some(c => above.some(y => figure(y) === figure(c))) || above.length + now.length > MAX_CONDITIONS ? null : { way: 'both', conds: numbered([above, now]) };
}
/** of whom an answer is: its one stock, or the market */
const whose = (t: Turn): string => t.stock ?? (t.measure ? t.measure.of.join() : t.test && t.ask?.uni.only.length === 1 ? t.ask.uni.only[0] : '');
const fits = (t: Turn): boolean => !!t.ask && !t.alike && (!t.seek || !!t.seek.test) && !t.ask.like && !t.measure?.whose;
/** the answer a question went on from, or for a new one the newest it could have gone on from */
function baseOf(turns: readonly Turn[], now: Turn, /** it narrows the stocks: a question may carry those alone (ERRORS M2037) */ narrows: (a: Ask) => boolean): Turn | undefined { const before = turns.filter(t => t !== now && (t.n ?? 0) < (now.n ?? Infinity)), ok = (t: Turn) => fits(t) && (whose(t) === whose(now) && (t.ask!.conds.length > 0 || !!t.ask!.topics) || !whose(now) && !t.stock && narrows(t.ask!)); const named = now.above ? before.findIndex(t => t.n === now.above) : -1; return (named >= 0 ? before.slice(0, named + 1) : before).findLast(ok) }
/** the request of the other reading, checked; null where there is none. `S`: of the day the answer is of, for that is no part of a request its caller gives away */
export function otherOf(S: Screener, turns: readonly Turn[], now: Turn): { way: Way; ask: Ask; of: number } | null {
  if (now.above === undefined || !fits(now) || now.table?.free?.cases) return null; const bare = S.ask({ conds: [], uni: {} }).uni as unknown as Record<string, unknown>, eq = (x: unknown, y: unknown) => JSON.stringify(x ?? null) === JSON.stringify(y ?? null), B = baseOf(turns, now, x => Object.keys(bare).some(k => !eq((x.uni as any)[k], bare[k]))), a = now.ask!, b = B?.ask; if (!B || !b || (a.as_of ?? null) !== (b.as_of ?? null) /* two days are two markets: what of it is meant, one press cannot say (ERRORS M2020) */ || a.logic !== 'all' && a.conds.length > 1 || b.logic !== 'all' && b.conds.length > 1 || [...a.conds, ...b.conds].some(c => c.g)) return null;
  const ua = a.uni as unknown as Record<string, unknown>, ub = b.uni as unknown as Record<string, unknown>, keys = Object.keys(bare), T = (xs: Ask['topics']) => (xs ?? []).map(x => JSON.stringify(x));
  const x = b.conds.length ? otherConds(b.conds as Cond[], a.conds as Cond[]) : { way: (b.topics ? T(b.topics).every(t => T(a.topics).includes(t)) : keys.every(k => eq(ub[k], bare[k]) || eq(ua[k], ub[k]))) ? 'one' as const : 'both' as const, conds: a.conds as Cond[] }; if (!x) return null; const { rank: _1, topics: _2, same: _3, ...rest } = a;
  const topics = x.way === 'one' ? (a.topics ?? []).filter(t => !T(b.topics).includes(JSON.stringify(t))) : [...b.topics ?? [], ...(a.topics ?? []).filter(t => !T(b.topics).includes(JSON.stringify(t)))], rank = x.way === 'one' ? eq(a.rank, b.rank) ? undefined : a.rank : a.rank ?? b.rank;
  const uni = Object.fromEntries(keys.map(k => [k, x.way === 'one' ? eq(ua[k], ub[k]) ? bare[k] : ua[k] : eq(ua[k], bare[k]) ? ub[k] : ua[k]])); if (x.way === 'one' && !now.table && !x.conds.length && !topics.length && !rank && keys.every(k => eq(uni[k], bare[k]))) return null /* nothing was added: the same answer asked for again */;
  try { const ask = S.ask({ ...rest, conds: x.conds, uni, ...(topics.length ? { topics } : {}), ...(rank ? { rank } : {}) }); return eq({ ...ask, aside: 0 }, { ...a, aside: 0 }) ? null : { way: x.way, ask, of: B.n ?? 0 } } catch (e) { if (e instanceof Refused) return null; throw e }
}
