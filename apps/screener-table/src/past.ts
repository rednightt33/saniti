/* A figure against the stock's own past (UD948, the user 2026-12-27: "diluar (atas /bawah) standard deviation, percentile, average / ambil default dari termianl saja setiap indicatornya"): the Terminal's Reference line as
   something to search by. Which filters have it and with which numbers comes from the Terminal's own registry; the lines are the Terminal's own functions. Kept of each figure for its newest PAST_WHEN days: how many standard
   deviations it stands from its average, its place among its days, how far it is over its average, so that any number of deviations and any percentile can be asked. */
import REG from '../../edge-bff/terminal/src/data/flowRegistry.json' with { type: 'json' };
import { pastBand, refKeysOf, refRead } from '../../edge-bff/terminal/src/calc/flow.ts';
import type { SeriesDef } from './calc.ts';
import { placeCode } from './place.ts';
import { PAST_WHEN, pastKey, seriesKey, type Ind, type Past, type PastKind } from './keys.ts';

/** the broker days read for these figures: 120 before the oldest day kept, of a figure over 20 days (120 + 9 + 19 + 1, and a few more for days without a trade of the stock). All others read BASE_DAYS */
export const PAST_DAYS = 160;
/** a deviation that has no size (a figure that stood still for its whole past, then moved): so many, no more */
const MOST = 99;
type Reg = { id: string; params: { key: string; default?: unknown; options?: [string, string][] }[] };
const regs = new Map((REG as unknown as { indicators: Reg[] }).indicators.map(r => [r.id, r]));
/** the output of the indicator a number filter reads: "flow|value|value|gt" */
const outputOf = (f: any): string => String(f.o?.val ?? '').split('|')[1] ?? '';
export interface PastRules { only: Record<string, PastKind[]>; out: Record<string, string> }
/** the indicators the Terminal draws a reference line for */
export const lined = (id: string): boolean => refKeysOf(id).length > 0;
const plain = (v: unknown): string => Array.isArray(v) ? [...v].sort().join() : String(v).split(',').sort().join();
/** What the Terminal's registry says of every filter that has these comparisons ("FL58.n1"): written to past.json by scripts/build-series.mjs, so the server and the page's mock-up need not hold the Terminal's formulas */
export function pastOf(cat: { indicators: any[]; past: PastRules }): Record<string, { past: Past; start?: Record<string, number> }> {
  const out: Record<string, { past: Past; start?: Record<string, number> }> = {}; for (const i of cat.indicators) {
    const r = regs.get(i.id); if (i.from || !r || i.id in cat.past.out || !lined(i.id)) continue; const d = Object.fromEntries(r.params.map(p => [p.key, p.default])) as Record<string, any>, all: Past = { sd: [d.ref_sd, d.ref_sd_len], pct: [d.ref_pct, d.ref_window], avg: [null, d.ref_avg] }, kinds = cat.past.only[i.id] ?? (Object.keys(all) as PastKind[]), past = Object.fromEntries(kinds.map(k => [k, all[k]])) as Past;
    // a setting's choice that is the Terminal's own start, where it is another than the default here
    const start = Object.fromEntries((i.p as Ind['p']).flatMap(q => { const n = q.o.findIndex(o => !o.b && Object.entries(o.s).every(([k, v]) => k in d && plain(d[k]) === plain(v))); return n < 0 || n === q.d ? [] : [[q.k, n]] }));
    for (const f of i.f) if (f.kind === 'number' && refKeysOf(i.id).includes(outputOf(f))) out[`${i.id}.${f.k}`] = { past, ...(Object.keys(start).length ? { start } : {}) } } return out;
}
/** The series of these comparisons, one for each figure they are made of: of every choice but "One broker", whose figures are too many to keep so long (UD948) */
export function pastSeries(cat: { indicators: any[] }, series: readonly SeriesDef[], same: Record<string, string>): SeriesDef[] {
  const of = new Map(series.map(s => [s.key, s])), out = new Map<string, SeriesDef>();
  for (const i of cat.indicators as Ind[]) for (const f of i.f) if (f.past) for (const p of i.p.reduce((xs: Record<string, number>[], q) => xs.flatMap(x => q.o.flatMap((o, n) => o.b ? [] : [{ ...x, [q.k]: n }])), [{}])) {
    const k = seriesKey(i, { f: f.k, p }), s = of.get(same[k] ?? k); if (!s) throw new Error(`${k} has no series`);
    for (const [kind, [, n]] of Object.entries(f.past) as [PastKind, [number | null, number]][]) out.set(pastKey(s.key, kind), { key: pastKey(s.key, kind), group: s.group === 'trade' ? 'trade' : 'past', kind: 'past', ref: s.ref, past: [kind, n] }) }
  return [...out.values()];
}
type Xs = ArrayLike<number | null | undefined>;
/** the newest PAST_WHEN days of a comparison, read at bar `at`, into `out` at `o` */
export function pastInto(s: Xs, [kind, n]: [PastKind, number], at: number, out: Float32Array, o: number): void {
  const from = Math.max(0, at - PAST_WHEN - n + 1), x = Array.from({ length: at - from + 1 }, (_, k) => { const v = s[from + k]; return typeof v === 'number' && Number.isFinite(v) ? v : null }), last = x.length - 1;
  if (kind === 'sd') { const { upper, lower } = pastBand(x, n); for (let d = 0; d < PAST_WHEN && d <= last; d++) { const t = last - d; if (upper[t] === null || x[t] === null) continue; const m = (upper[t]! + lower[t]!) / 2, sd = (upper[t]! - lower[t]!) / 2, far = x[t]! - m, hair = 1e-9 * Math.max(1, Math.abs(m));
    // the Terminal's tolerance (pastBand): what arithmetic leaves of a figure that never moved is no distance
    out[o + d] = Math.abs(far) <= hair ? 0 : Math.max(-MOST, Math.min(MOST, sd > hair ? far / sd : Math.sign(far) * MOST)) } return }
  if (kind === 'avg') { const { line, above, below } = refRead(x, { kind: 'avg', n, q: 0 }); for (let d = 0; d < PAST_WHEN && d <= last; d++) { const t = last - d; if (above[t] === null) continue; out[o + d] = above[t] || below[t] ? x[t]! - line[t]! : 0 } return }
  // its place: how many of the n days (today one of them) are lower, and how many are lower or the same; from the two, any percentile's line is known to be under or over it (percentileOfLast, linear between the ranks)
  for (let d = 0; d < PAST_WHEN; d++) { const t = last - d; if (t - n + 1 < 0) break; const v = x[t]; let lo = 0, up = 0, whole = v !== null; for (let k = t - n + 1; k <= t && whole; k++) { const y = x[k]; if (y === null) whole = false; else { lo += +(y < v!); up += +(y <= v!) } } if (whole) out[o + d] = placeCode(lo, up - 1) }
}
