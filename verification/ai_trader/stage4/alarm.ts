/* EXEC-AI-TRADER stage 4, before anything is built: how often an alarm on EDGE's futures and spot indicators would call the AI, and whether the price moves more after it (the user 2026-12-28: "ok, ukur dulu di data
   lama"). The published files of every coin with a contract, asset-indicator-worker's own reading of them and the Terminal's own band. It stands in apps/asset-indicator-worker of the job (alarm_job.py).

   A SIGN: a figure beyond the band of its last 100 values, at the percentile named, as the full colour on the Terminal. Signs are put together by the data they read, so that two signs of one kind are one evidence:
     F futures flow: CVD Futures, Taker Futures, Absorption    S spot flow: CVD Spot, Taker Spot    O open interest: its change over 12 candles    L liquidations    C crowd: long accounts, trapped positions    R funding
   AN ALARM at a candle's close: at least K kinds beyond their band, one of them new at this candle, and none of the coin's alarms within the COOL hours before. One call holds every coin that alarms at the same close.
   AFTER IT: |return| over H hours, beside what the same coin did after candles that looked the same in price (five classes of the last 24 hours' movement by five of this candle's own), so that a restless market is not
   taken for information. 1.00 = the alarm says no more than the price already shows. The interval: 1,000 draws of whole days. */
import { AssetFiles } from './src/files.ts';
import { TF_S } from './src/bars.ts';
import { ITEMS } from './src/catalog.ts';
import { compute, yearBarsOf } from './src/compute.ts';
import { Rows } from '../edge-bff/terminal/src/data/derivativeRows.ts';
import { measure } from '../edge-bff/terminal/src/app/lab/deriv/formulas.ts';
type Col = (number | null)[]; type Kind = 'F' | 'S' | 'O' | 'L' | 'C' | 'R';
export const KINDS: Kind[] = ['F', 'S', 'O', 'L', 'C', 'R'], COST = .2;
export interface Coin { name: string; t: number[]; c: number[]; h: number[]; l: number[]; from: number; v: Record<string, Record<string, Col>> }

export function coinOf(name: string, tf: string, bars: any, docs: any[]): Coin {
  const rows = new Rows(TF_S[tf]); for (const d of docs) rows.addFile(d);
  const D = { ...rows.on(bars.t, false), step: TF_S[tf], lsBefore: rows.ratiosBefore(bars.t[0]) } as any, got = compute({ tf, bars, contract: D, frames: {}, yearBars: yearBarsOf(TF_S[tf]) }, ITEMS.filter(x => x.source === 'contract'));
  if (got.failed.length) throw new Error(JSON.stringify(got.failed));
  const delta = got.values.get('dv_cvd_futures')!.delta; return { name, t: bars.t, c: bars.c, h: bars.h, l: bars.l, from: delta.findIndex(x => x !== null), v: { ...Object.fromEntries(got.values), vol: bars.v } as any };
}
/** every sign of a coin at a percentile: 1 on, 0 off, null where nothing is known */
export function signs(x: Coin, q: number): Record<string, (0 | 1 | null)[]> {
  const st = (v: Col) => measure(v, { ref: 'Percentile', ref_pct: q, ref_len: 100 }).st, V = x.v, minus = (v: Col) => v.map(y => y === null ? null : -y);
  const sided = (v: Col, mid = 0) => { const s = st(v); return v.map((y, i) => y === null || s[i] === null ? null : s[i] === (y > mid ? 1 : -1) ? 1 : 0) as (0 | 1 | null)[] }, any = (v: Col) => st(v).map(s => s === null ? null : s ? 1 : 0) as (0 | 1 | null)[];
  const high = (v: Col) => { const s = st(v); return v.map((y, i) => y === null || s[i] === null ? null : s[i] === 1 && y > 0 ? 1 : 0) as (0 | 1 | null)[] }, or = (a: (0 | 1 | null)[], b: (0 | 1 | null)[]) => a.map((y, i) => y === null && b[i] === null ? null : y || b[i] ? 1 : 0) as (0 | 1 | null)[];
  return { cvd_futures: sided(V.dv_cvd_futures.delta), taker_futures: sided(V.dv_taker_futures.pct, 50), absorption: V.dv_absorption.big as any, cvd_spot: sided(V.dv_cvd_spot.delta), taker_spot: sided(V.dv_taker_spot.pct, 50), open_interest: any(V.dv_open_interest.change),
    liquidations: or(high(V.dv_liquidations.short), high(minus(V.dv_liquidations.long))), long_short: any(V.dv_long_short.ls), trap: or(high(V.dv_trap.trap_s), high(minus(V.dv_trap.trap_l))), funding: any(V.dv_funding.rate) };
}
const OF: Record<string, Kind> = { cvd_futures: 'F', taker_futures: 'F', absorption: 'F', cvd_spot: 'S', taker_spot: 'S', open_interest: 'O', liquidations: 'L', long_short: 'C', trap: 'C', funding: 'R' };
export const kindsOf = (s: Record<string, (0 | 1 | null)[]>): Record<Kind, boolean[]> => Object.fromEntries(KINDS.map(k => { const list = Object.keys(OF).filter(n => OF[n] === k); return [k, s[list[0]].map((_, i) => list.some(n => s[n][i] === 1))] })) as any;
/** the candles of a coin that alarm. `ok`: which set of kinds is one */
export function alarms(n: number, on: Record<Kind, boolean[]>, ok: (set: Kind[]) => boolean, cool: number, from: number): number[] {
  const out: number[] = []; let last = -Infinity;
  for (let i = Math.max(1, from); i < n; i++) { const set = KINDS.filter(k => on[k][i]); if (i - last < cool || !ok(set) || !set.some(k => !on[k][i - 1])) continue; out.push(i); last = i } return out;
}
const mean = (v: number[]) => v.reduce((a, b) => a + b, 0) / v.length;
/** the class of a candle by what the price alone shows: five of the last day's mean movement, five of this candle's own, in the coin's own history */
export function classes(c: number[], day: number): number[] {
  const r = c.map((x, i) => i ? Math.abs(x / c[i - 1] - 1) : 0), m = r.map((_, i) => i < day ? NaN : mean(r.slice(i - day + 1, i + 1))), five = (v: number[]) => { const s = v.filter(Number.isFinite).sort((a, b) => a - b), q = [.2, .4, .6, .8].map(p => s[Math.floor(p * s.length)]); return v.map(x => Number.isFinite(x) ? q.filter(y => x > y).length : -1) };
  const a = five(m), b = five(r.map((x, i) => i < day ? NaN : x)); return a.map((x, i) => x < 0 ? -1 : 5 * x + b[i]);
}
export function rng(s: number) { return () => { s |= 0; s = s + 0x6D2B79F5 | 0; let t = Math.imul(s ^ s >>> 15, 1 | s); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296 } }
/** the ratio of two sums and the middle 90 % of 1,000 draws of whole days */
export function drawn(e: { d: number; x: number; b: number }[], ratio = true): [number, number, number] {
  const by = new Map<number, [number, number]>(); for (const q of e) { const w = by.get(q.d) ?? [0, 0]; w[0] += q.x; w[1] += q.b; by.set(q.d, w) } const L = [...by.values()], R = rng(7), one = (v: [number, number][]) => { let a = 0, b = 0; for (const w of v) { a += w[0]; b += w[1] } return a / b };
  const all = Array.from({ length: 1000 }, () => { let a = 0, b = 0; for (let i = 0; i < L.length; i++) { const w = L[Math.floor(R() * L.length)]; a += w[0]; b += w[1] } return a / b }).sort((a, b) => a - b); return [one(L), all[50], all[949]];
}
export function report(coins: Coin[], tf: string, say: (s: string) => void = console.log) {
  const step = TF_S[tf], per = 3600 / step, H = [4, 12, 24].map(h => Math.round(h * per)), dayBars = Math.round(86400 / step), end = Math.max(...coins.map(x => x.t.at(-1)!)), YEAR = end - 365 * 86400, f = (x: number, d = 2) => Number.isFinite(x) ? x.toFixed(d) : '-';
  const start = coins.map(x => Math.max(x.from, 0) + 400), cls = coins.map(x => classes(x.c, dayBars)), move = (x: Coin, i: number, h: number) => i + h < x.c.length ? Math.abs(x.c[i + h] / x.c[i] - 1) * 100 : NaN;
  const base = coins.map((x, k) => H.map(h => { const s = Array.from({ length: 25 }, () => [0, 0]); for (let i = start[k]; i + h < x.c.length; i++) { const q = cls[k][i]; if (q >= 0) { s[q][0] += move(x, i, h); s[q][1]++ } } return s.map(([a, n]) => a / n) }));
  const flat = coins.map((x, k) => H.map(h => { let a = 0, n = 0; for (let i = start[k]; i + h < x.c.length; i++) { a += move(x, i, h); n++ } return a / n }));
  function judge(name: string, list: number[][]) {
    const since = Math.max(YEAR, Math.min(...coins.map((x, k) => x.t[start[k]]))), closes = new Set<number>(), days = (end - since) / 86400; let n = 0, all = 0; list.forEach((v, k) => v.forEach(i => { all++; if (coins[k].t[i] >= since) { closes.add(coins[k].t[i]); n++ } }));
    const cells = H.map((h, j) => { const e: { d: number; x: number; b: number; u: number }[] = []; list.forEach((v, k) => v.forEach(i => { const x = move(coins[k], i, h), b = base[k][j][cls[k][i]]; if (Number.isFinite(x) && Number.isFinite(b)) e.push({ d: Math.floor(coins[k].t[i] / 86400), x, b, u: flat[k][j] }) }));
      if (e.length < 30) return 'few'; const [r, a, z] = drawn(e), mid = e.map(q => q.d).sort((p, q) => p - q)[e.length >> 1], half = (g: (d: number) => boolean) => { const w = e.filter(q => g(q.d)); return mean(w.map(q => q.x)) / mean(w.map(q => q.b)) };
      return `${f(r)} (${f(a)}-${f(z)}) halves ${f(half(d => d < mid))}/${f(half(d => d >= mid))} vs any ${f(mean(e.map(q => q.x)) / mean(e.map(q => q.u)))}` });
    say(`R ${tf} ${name} | calls/day ${f(closes.size / days, 1)} alarms/day ${f(n / days, 1)} all ${all} | 4h ${cells[0]} | 12h ${cells[1]} | 24h ${cells[2]}`);
  }
  coins.forEach((x, k) => say(`HELD ${tf} ${x.name} ${x.t.length} candles, contract from ${new Date(x.t[Math.max(0, x.from)] * 1000).toISOString().slice(0, 10)}, judged from ${new Date(x.t[Math.min(x.t.length - 1, start[k])] * 1000).toISOString().slice(0, 10)}`));
  const cool = (h: number) => Math.max(1, Math.round(h * per)), n = coins.map(x => x.t.length), Q = [95, 97.5, 99], sig = Object.fromEntries(Q.map(q => [q, coins.map(x => signs(x, q))])), on = Object.fromEntries(Q.map(q => [q, sig[q].map(kindsOf)]));
  // how often each sign stands, and how much of the time one stands with CVD Futures: signs that read the same data
  for (const s of Object.keys(OF)) { let a = 0, b = 0, w = 0, z = 0; sig[95].forEach((g, k) => { for (let i = start[k]; i < n[k]; i++) { if (g[s][i] === null) continue; b++; if (g[s][i]) { a++; if (g.cvd_futures[i]) w++ } if (g.cvd_futures[i]) z++ } }); say(`S ${tf} ${s} stands ${f(100 * a / b, 1)}% of candles; with CVD Futures ${f(100 * w / a, 0)}% of those (CVD Futures itself ${f(100 * z / b, 0)}%)`) }
  judge('price alone: |return| beyond 95 of 100, cool 4h', coins.map((x, k) => { const r = measure(x.c.map((c, i) => i ? Math.abs(c / x.c[i - 1] - 1) : null), { ref: 'Percentile', ref_pct: 90, ref_len: 100 }).st.map(s => s === 1), none = r.map(() => false); return alarms(n[k], { F: r, S: none, O: none, L: none, C: none, R: none }, v => v.length > 0, cool(4), start[k]) }));
  for (const q of Q) for (const K of [1, 2, 3, 4]) for (const h of K === 2 || K === 3 ? [4, 12] : [4]) judge(`pct ${q}, ${K}+ kinds, cool ${h}h`, coins.map((_, k) => alarms(n[k], on[q][k], v => v.length >= K, cool(h), start[k])));
  for (let a = 0; a < 6; a++) for (let b = a + 1; b < 6; b++) judge(`pct 95, ${KINDS[a]}+${KINDS[b]}, cool 4h`, coins.map((_, k) => alarms(n[k], on[95][k], v => v.includes(KINDS[a]) && v.includes(KINDS[b]), cool(4), start[k])));
  // the direction, only as a hint for the AI's own tests: the return in the direction of the futures flow of the alarm's candle, before and after the cost of going in and out
  for (const [name, ok] of [['F alone or with others', (v: Kind[]) => v.includes('F')], ['F+L', (v: Kind[]) => v.includes('F') && v.includes('L')], ['F+O', (v: Kind[]) => v.includes('F') && v.includes('O')], ['F+S', (v: Kind[]) => v.includes('F') && v.includes('S')], ['F+C', (v: Kind[]) => v.includes('F') && v.includes('C')]] as const)
    for (const h of [H[0], H[2]]) { const e: { d: number; x: number; b: number }[] = []; coins.forEach((x, k) => alarms(n[k], on[95][k], ok, cool(4), start[k]).forEach(i => { const s = Math.sign(x.v.dv_cvd_futures.delta[i] ?? 0); if (s && i + h < x.c.length) e.push({ d: Math.floor(x.t[i] / 86400), x: s * (x.c[i + h] / x.c[i] - 1) * 100, b: 1 }) })); if (e.length > 30) { const [m, a, z] = drawn(e); say(`D ${tf} ${name}, ${h / per}h: with the flow ${f(m, 3)}% a time (${f(a, 3)} to ${f(z, 3)}), ${e.length} times; the cost is ${COST}%`) } }
}
/** the second look, at the alarms the first one liked: they stand on the rarest candles, and "the fifth of the candles that moved most" is a loose peer for those. Here a candle's peers are of all coins (each in its own usual movement), in
    nine classes of the last day by nine of its own movement by three of its volume, split to the last hundredth, without the alarm's own candles; and price-only alarms as rare as the indicators' go through the same */
export function strict(coins: Coin[], tf: string, say: (s: string) => void = console.log) {
  const step = TF_S[tf], per = 3600 / step, dayBars = Math.round(86400 / step), end = Math.max(...coins.map(x => x.t.at(-1)!)), f = (x: number, d = 2) => Number.isFinite(x) ? x.toFixed(d) : '-', CUT = [.2, .4, .6, .8, .9, .95, .98, .99];
  const start = coins.map(x => Math.max(x.from, 0) + 400), ret = coins.map(x => x.c.map((c, i) => i ? Math.abs(c / x.c[i - 1] - 1) : 0)), n = coins.map(x => x.t.length), H = [1, 4, 12, 24].map(h => Math.max(1, Math.round(h * per)));
  const rank = (v: number[], cut: number[]) => { const s = v.filter(Number.isFinite).sort((a, b) => a - b), q = cut.map(p => s[Math.floor(p * s.length)]); return v.map(x => Number.isFinite(x) ? q.filter(y => x > y).length : -1) };
  const day = ret.map(r => { let a = 0; return r.map((x, i) => { a += x - (i >= dayBars ? r[i - dayBars] : 0); return i < dayBars ? NaN : a / dayBars }) }), rel = coins.map((x, k) => ret[k].map((r, i) => r / day[k][i])), vol = coins.map(x => x.v.vol as unknown as number[]);
  const cls = coins.map((x, k) => { const a = rank(day[k], CUT), b = rank(rel[k], CUT), c = rank(vol[k], [.5, .9]); return a.map((y, i) => y < 0 || b[i] < 0 || c[i] < 0 ? -1 : (9 * y + b[i]) * 3 + c[i]) });
  const move = (k: number, i: number, h: number) => i + h < n[k] ? Math.abs(coins[k].c[i + h] / coins[k].c[i] - 1) * 100 : NaN, flat = coins.map((_, k) => H.map(h => { let a = 0, m = 0; for (let i = start[k]; i + h < n[k]; i++) { a += move(k, i, h); m++ } return a / m }));
  const sums = H.map((h, j) => { const s = Array.from({ length: 243 }, () => [0, 0]); coins.forEach((_, k) => { for (let i = start[k]; i + h < n[k]; i++) { const q = cls[k][i]; if (q >= 0) { s[q][0] += move(k, i, h) / flat[k][j]; s[q][1]++ } } }); return s });
  function judge(name: string, list: number[][]) {
    const YEAR = end - 365 * 86400, closes = new Set<number>(); let all = 0; list.forEach((v, k) => v.forEach(i => { all++; if (coins[k].t[i] >= YEAR) closes.add(coins[k].t[i]) }));
    const cells = H.map((h, j) => { const own = new Map<number, [number, number]>(), e: { d: number; x: number; b: number; k: number }[] = []; list.forEach((v, k) => v.forEach(i => { const q = cls[k][i], x = move(k, i, h) / flat[k][j]; if (q >= 0 && Number.isFinite(x)) { const w = own.get(q) ?? [0, 0]; w[0] += x; w[1]++; own.set(q, w) } }));
      list.forEach((v, k) => v.forEach(i => { const q = cls[k][i], x = move(k, i, h) / flat[k][j]; if (q < 0 || !Number.isFinite(x)) return; const [a, m] = sums[j][q], [oa, om] = own.get(q)!; if (m - om >= 15) e.push({ d: Math.floor(coins[k].t[i] / 86400), x, b: (a - oa) / (m - om), k }) }));
      if (e.length < 30) return 'few'; const [r, lo, hi] = drawn(e), mid = e.map(q => q.d).sort((p, q) => p - q)[e.length >> 1], part = (g: (q: typeof e[0]) => boolean) => { const w = e.filter(g); return w.length < 10 ? NaN : mean(w.map(q => q.x)) / mean(w.map(q => q.b)) }, by = coins.map((_, k) => part(q => q.k === k)).filter(Number.isFinite);
      return `${f(r)} (${f(lo)}-${f(hi)}) halves ${f(part(q => q.d < mid))}/${f(part(q => q.d >= mid))} coins ${by.filter(x => x > 1).length}/${by.length} left out ${all - e.length}` });
    say(`T ${tf} ${name} | calls/day ${f(closes.size / 365, 1)} all ${all} | 1h ${cells[0]} | 4h ${cells[1]} | 12h ${cells[2]} | 24h ${cells[3]}`);
  }
  const none = n.map(m => new Array(m).fill(false)), cool = (h: number) => Math.max(1, Math.round(h * per)), solo = (on: boolean[][], h: number) => coins.map((_, k) => alarms(n[k], { F: on[k], S: none[k], O: none[k], L: none[k], C: none[k], R: none[k] }, v => v.length > 0, cool(h), start[k]));
  const high = (v: number[], q: number) => measure(v, { ref: 'Percentile', ref_pct: q, ref_len: 100 }).st.map(s => s === 1);
  for (const q of [90, 95, 98, 99]) judge(`PRICE alone: |return| among the top ${100 - q}% of 100`, solo(ret.map(r => high(r, q)), 4));
  for (const q of [95, 99]) judge(`PRICE and VOLUME both among the top ${100 - q}% of 100`, solo(ret.map((r, k) => { const a = high(r, q), b = high(vol[k], q); return a.map((x, i) => x && b[i]) }), 4));
  for (const [q, K] of [[95, 2], [95, 3], [95, 4], [97.5, 2], [97.5, 3], [97.5, 4], [99, 2], [99, 3]] as const) { const on = coins.map(x => kindsOf(signs(x, q))); judge(`pct ${q}, ${K}+ kinds`, coins.map((_, k) => alarms(n[k], on[k], v => v.length >= K, cool(4), start[k]))) }
  const on = coins.map(x => kindsOf(signs(x, 95))); for (const [a, b] of [['L', 'R'], ['O', 'R'], ['O', 'L'], ['F', 'L'], ['F', 'R'], ['C', 'R'], ['L', 'C']] as [Kind, Kind][]) judge(`pct 95, ${a}+${b}`, coins.map((_, k) => alarms(n[k], on[k], v => v.includes(a) && v.includes(b), cool(4), start[k])));
}
if (process.argv[2] === 'run') {
  const files = new AssetFiles({ url: process.env.TERMINAL_URL!, proxyKey: process.env.TERMINAL_PROXY_KEY!, fileOrigin: process.env.INDICATOR_FILE_ORIGIN!, timeoutMs: 120000, maxBytes: 256 * 1024 * 1024 }), got: Record<string, Coin[]> = { '1h': [], '4h': [] };
  for (const ticker of process.argv.slice(3)) { const p = (await files.read(ticker))!; for (const tf of ['1h', '4h']) got[tf].push(coinOf(ticker.split(':')[1], tf, p.bars[tf], p.contract!.docs[tf])); console.log(`READ ${ticker}`) }
  if (process.env.LOOK !== 'strict') for (const tf of ['1h', '4h']) report(got[tf], tf); else for (const tf of ['1h', '4h']) strict(got[tf], tf);
}
