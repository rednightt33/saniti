/* The current Screener's own answer to a condition of the new one, for the comparisons (table.test.ts, bench/compare.ts): its
   planner and evaluation (screen.ts runScreen through run.ts screenEnv) on a snapshot of the same publication. */
import '@edge-lab';
import { runScreen } from '../../edge-bff/screener/src/core/screen.ts';
import { screenEnv } from '../../screener-worker/src/run.ts';
import { ThreadSnapshot, type SnapshotDesc } from '../../screener-worker/src/snapshot.ts';
import { FrameView, type FrameDesc } from '../../screener-worker/src/intraday.ts';
import type { Cond } from '../src/screen.ts';
import { DAY, atTf, fits, seriesKey, unitOf, type Catalog } from '../src/keys.ts';
import { infoOf } from '../src/build.ts';
import { membersOf, onFrame, type SeriesDef } from '../src/calc.ts';
const ENV = { capBudgetMs: 1e9, withinMax: 130, maxResponseBytes: 1e9 };
export function oldScreener(desc: SnapshotDesc, frames: readonly FrameDesc[], list: { day: Record<string, string>; same: Record<string, string>; series: SeriesDef[] }, catalog: Catalog) {
  const snap = new ThreadSnapshot(desc, 64e6), views = new Map(frames.map(f => [f.timeframe, new FrameView(f, 'x')])), defs = new Map([...list.series, ...frames.filter(f => catalog.timeframes.includes(f.timeframe)).flatMap(f => onFrame(list.series, list.day, f.timeframe, infoOf(f)))].map(s => [s.key, s])), inds = new Map(catalog.indicators.map(i => [i.id, i]));
  // brokers by their type of today on past days too, as the table has them (UD992): then those days are compared as well
  Object.defineProperty(snap, 'flowContext', { value: { ...snap.flowContext, allDates: true } });
  const own: Record<string, any> = Object.fromEntries(['last', 'chg_1d_pct', 'adv20_idr', 'bars', 'cap'].map(k => [k, { kind: 'universe', attr: k }]));
  const run = (test: unknown, tf: string): any => runScreen({ universe: { security_types: ['stock'], traded_on_eval_date: false, exclude_price_breaks: false }, conditions: [{ id: 'a', enabled: true, test, ...(tf === DAY ? {} : { timeframe: tf }) }], logic: 'all' } as any, screenEnv(snap, ENV, () => false, 256, views as any).env, { exhaustive: true });
  /** the stocks that pass, each with its figure where the old answer carries one */
  return (c: Cond): Map<string, { v: number | null; ago: number | null }> => {
    const i = inds.get(c.i)!, f = i.f.find(x => x.k === c.f)!, key = seriesKey(i, { f: c.f, p: c.p, ...(f.two ? { two: c.two } : {}), ...(f.pick ? { pick: c.pick } : {}) }), base = defs.get(atTf(list.same[key] ?? key, c.tf)), d: any = own[c.i] ? { kind: 'num', ref: own[c.i] } : c.i === 'return_rank' ? { kind: 'num', ref: { kind: 'xsection', metric: 'return_rank', params: { window: i.p[0].o[c.p.period].s.window } } } : JSON.parse(JSON.stringify(membersOf(base!, desc.brokerClasses ?? {})).replaceAll('"brokers":["YP"]', `"brokers":[${JSON.stringify(c.br || 'YP')}]`));
    const unit = unitOf(i, f, c.p), k = unit === 'Rp T' ? 1e12 : unit === 'Rp B' ? 1e9 : unit === 'Rp M' ? 1e6 : 1, a = (c.v ?? 0) * k, z = (c.v2 ?? 0) * k, tests: any[] = [];
    if (d.kind === 'num') { if (c.op[0] === 'x') tests.push({ kind: 'event', within: c.n, signal: { lhs: d.ref, op: c.op === 'xu' ? 'crosses_above' : 'crosses_below', rhs: { value: a } } }); else { const metric = c.sh ? { kind: 'transform', fn: 'change', of: d.ref, args: { bars: c.sh } } : d.ref; tests.push(c.op === 'gt' || c.op === 'lt' ? { kind: 'value', op: c.op, value: a, metric } : { kind: 'value', op: c.op === 'bt' ? 'between' : 'outside', value: a, value2: z, metric }) } }
    else if (d.kind === 'line') tests.push(c.op[0] === 'x' ? { kind: 'event', within: c.n, signal: { lhs: d.lhs, op: c.op === 'xu' ? 'crosses_above' : 'crosses_below', rhs: d.rhs } } : { kind: 'state', lhs: d.lhs, op: c.op === 'ab' ? 'gt' : 'lt', rhs: d.rhs });
    else { if (d.now) tests.push(c.n === 1 ? d.now : { kind: 'window', mode: 'ever', length: c.n, test: d.now }); if (d.ev) tests.push(d.ev.kind === 'event' ? { ...d.ev, within: c.n } : { kind: 'window', mode: 'ever', length: c.n, test: d.ev }) }
    const out = new Map<string, { v: number | null; ago: number | null }>(); for (const t of tests) for (const r of run(t, c.tf).rows) if (r.status === 'match' || r.cells?.[0]?.status === 'pass') { const x = r.cells[0], was = out.get(r.ticker); out.set(r.ticker, { v: x.value ?? null, ago: was?.ago != null && x.bars_ago != null ? Math.min(was.ago, x.bars_ago) : x.bars_ago ?? was?.ago ?? null }) } return out;
  };
}
/** how far a figure of the table may stand from the exact one: six digits of it, and for a change six digits of the two figures it is the difference of */
export const slackOf = (column: (c: Cond) => { v: Float64Array }, c: Cond, v: Float64Array): ((k: number) => number) => { const now = c.sh ? column({ ...c, sh: 0, op: 'gt', v: 0 }).v : null; return k => now ? 5e-7 * Math.max(Math.abs(now[k]), Math.abs(now[k] - v[k])) : 2e-6 * Math.max(1, Math.abs(v[k])) };
/** a condition of the page drawn at random from the catalog; numbers come from the table itself, so that they divide the stocks */
export function anyCondition(rnd: () => number, catalog: Catalog, brokers: readonly string[], figure: (c: Cond) => number[], only?: (id: string) => boolean, table?: { day: Record<string, string>; frames: Record<string, any> }): Cond {
  const pick = <T>(xs: readonly T[]) => xs[Math.floor(rnd() * xs.length)], i = pick(catalog.indicators.filter(x => !only || only(x.id))), f = pick(i.f), p = Object.fromEntries(i.p.map(q => [q.k, Math.floor(rnd() * q.o.length)])), op = pick(f.kind === 'number' ? ['gt', 'lt', 'bt', 'no', ...(f.x ? ['xu', 'xd'] : [])] : f.kind === 'line' ? ['ab', 'be', 'xu', 'xd'] : ['in']);
  const c: Cond = { id: 'a', i: i.id, f: f.k, op, v: null, v2: null, n: op[0] === 'x' || op === 'in' ? 1 + Math.floor(rnd() * 20) : 1, p, sh: f.kind === 'number' && f.ch && op[0] !== 'x' && rnd() < .4 ? pick([5, 10]) : 0, br: i.p.some(q => q.o[p[q.k]].b) ? pick(brokers) : '', two: 0, pick: f.pick ? pick(f.pick).v : '', tf: DAY };
  if (table && !(i.id in table.day) && rnd() < .75) { const tf = pick(Object.keys(table.frames)); if (i.p.every(q => fits(q.o[p[q.k]].s, table.frames[tf]))) c.tf = tf }
  if (f.two) { const n = i.p[0].o.length; c.two = (p[i.p[0].k] + 1 + Math.floor(rnd() * (n - 1))) % n } if (f.kind === 'number') { const xs = figure({ ...c, op: 'gt', v: 0, n: 1 }).sort((a, b) => a - b), at = (q: number) => Number((xs.length ? xs[Math.floor(q * (xs.length - 1))] : 0).toPrecision(4)), q = rnd(); c.v = at(q); c.v2 = Math.max(c.v, at(q + (1 - q) * rnd())) } return c;
}
export function random(seed: number): () => number { let s = seed >>> 0 || 1; return () => { s ^= s << 13; s >>>= 0; s ^= s >>> 17; s ^= s << 5; s >>>= 0; return s / 4294967296 } }
