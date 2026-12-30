/* What is out of the ordinary on the newest day, over the whole market (UD989 A, the user 2026-12-28: "Kita kerjakan A sampai C"): no condition is asked for. Two things, both of figures the Screener has: how far a stock's
   figure stands from its own usual, in standard deviations of its last 120 days (past.ts), and the signals that few stocks gave. What is remarkable is not judged: it is what is rare. */
import { DAY, unitOf, type Ind } from './keys.ts';
import { isPattern } from './patterns.ts';
import { Refused, type Aside, type Ask, type Cond, type Screener } from './screen.ts';
import { titleOf, wordsOf } from './words.ts';

export const FAR = 3, /** a signal is rare where no more than this part of the stocks gave it */ RARE = .02, MOST_SIGNALS = 12, NAMED = 12, MARKS = 4;
/** what a stock has to trade to have a usual at all, where the caller does not say it */
const TRADED = { adv: 1, price: 50 };
export interface Mark { text: string; /** how many standard deviations from its own average, and the figure itself */ sd: number; v: number | null; unit: string }
export interface Unusual { /** stocks left out (screen.ts `Ask.aside`) */ aside?: Aside[]; ask: Ask; of: number; /** the usual limits were put in */ usual?: 1; /** how many stocks have a mark */ count: number; stocks: { t: string; name: string; sector: string | null; last: number | null; chg: number | null; marks: Mark[]; more: number }[]; signals: { text: string; /** its name, and what happened */ n: string; what: string; count: number; stocks: string[] }[] }
interface Seen { conds: Cond[]; figures: { sub: string; text: string; unit: string; far: Float64Array; v: Float64Array }[]; signals: { i: string; text: string; ok: Uint8Array }[] }
/** worked out once for a table, a figure at a time, so others are answered between two of them (all together take a second and a half) */
const seen = new WeakMap<Screener, Promise<Seen>>();
async function look(cat: any, S: Screener): Promise<Seen> {
  const out: Seen = { conds: [], figures: [], signals: [] };
  for (const i of cat.indicators as (Ind & { h: string })[]) { if (isPattern(i.id) || !S.has(i.id)) continue; for (const f of i.f) {
    const p = { ...Object.fromEntries(i.p.map(q => [q.k, q.d])), ...f.start }, base = { id: 'a', i: i.id, f: f.k, op: 'gt', v: 0, v2: null, n: 1, p, sh: 0, br: '', two: 0, pick: '', tf: DAY } as Cond; if (i.p.some(q => q.o[p[q.k]].b)) continue; await new Promise(next => setImmediate(next));
    if (f.past?.sd) try { out.conds.push(base); const far = S.column(S.ask({ conds: [{ ...base, op: 'no', v: 1e-6, past: 'sd' }], uni: {} }).conds[0]).v; out.figures.push({ sub: i.sub, text: titleOf(base, i as any), unit: unitOf(i, f, p), far, v: S.past(base, 0) }) } catch (e) { if (!(e instanceof Refused)) throw e }
    // a state is how things stand; only what came about on the newest day is a signal here
    else if (f.kind === 'signal' && !f.st && !f.pick) { const c = { ...base, op: 'in' } as Cond; out.signals.push({ i: i.id, text: wordsOf(c, i as any, false, new Map()).text, ok: S.column(c).ok }) } } }
  return out;
}
/** "Supertrend: Turned up, today" in two: the name, and what happened (nothing beside the name of a candle pattern) */
const parted = (t: string): { n: string; what: string } => { const x = t.replace(/, today$/, ''), k = x.indexOf(': '); return k < 0 ? { n: x, what: '' } : { n: x.slice(0, k), what: x.slice(k + 2) } };
export async function unusual(a0: Ask, cat: any, S: Screener): Promise<Unusual> {
  let x = seen.get(S); if (!x) { seen.set(S, x = look(cat, S)); x.catch(() => seen.delete(S)) } const found = await x, short = (y: number) => Number(y.toPrecision(7));
  const narrow = a0.uni.adv === null && a0.uni.price === null && !a0.uni.only.length, a = narrow ? S.ask({ conds: [], uni: { ...a0.uni, ...TRADED }, aside: a0.aside }) : a0, { inside, gone } = S.matching({ ...a, conds: [] }, found.conds), ks = Array.from(inside.keys()).filter(k => inside[k]), named = new Set<string>();
  // one figure of a kind, the furthest: five of the same trades say one thing. Stocks with more kinds of it come first
  const xs = ks.flatMap(k => { const kinds = new Set<string>(), best = found.figures.filter(y => Math.abs(y.far[k]) >= FAR).sort((p, q) => Math.abs(q.far[k]) - Math.abs(p.far[k])).filter(y => !kinds.has(y.sub) && kinds.add(y.sub)); return best.length ? [{ k, best }] : [] }).sort((p, q) => q.best.length - p.best.length || Math.abs(q.best[0].far[q.k]) - Math.abs(p.best[0].far[p.k]));
  const signals = found.signals.map(({ i, text, ok }) => ({ i, text, on: ks.filter(k => ok[k]) })).filter(y => y.on.length && y.on.length <= RARE * ks.length).sort((p, q) => p.on.length - q.on.length).filter(y => !named.has(y.i) && named.add(y.i)).slice(0, MOST_SIGNALS);
  return { ask: a, ...(gone.length ? { aside: gone } : {}), of: ks.length, ...(narrow ? { usual: 1 as const } : {}), count: xs.length, stocks: xs.map(({ k, best }) => { const r = S.stock(k); return { t: r.ticker, name: r.name, sector: r.sector, last: r.last, chg: r.chg_1d_pct, marks: best.slice(0, MARKS).map(y => ({ text: y.text, sd: short(y.far[k]), v: Number.isFinite(y.v[k]) ? short(y.v[k]) : null, unit: y.unit })), more: Math.max(0, best.length - MARKS) } }), signals: signals.map(y => ({ text: y.text, ...parted(y.text), count: y.on.length, stocks: y.on.slice(0, NAMED).map(k => S.stock(k).ticker) })) };
}
