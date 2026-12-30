/* "Cari kondisi serupa seperti ini" (EXEC UD1034; the user 2026-12-29: "hanya refer ke indikator yang aktif saja. Indikator yang tidak di-hide di terminal", "A by default, tapi B juga bisa kalau ditanyakan"): when a stretch of candles was like the one
   picked, told by the indicators shown on the chart. One rule for the other times of the stock on the chart (terminal/src/app/lab/chat) and for the stocks that look so now (apps/screener-table/src/alike-now.ts). Series in, periods out.

   A period is as many candles as those picked. Of each indicator shown two things are compared, its average over the candles and where it went (the average of the last quarter less that of the first); a period is like the picked one when each of them is
   no further from it than NEAR of what is usual for that figure on this chart (its standard deviation over all periods of that length). One that is further in a single one is not named: nothing is called alike because it is the least different. */
/** `MOST`: how many of them are drawn; all are counted: twelve stood there as the count of 51, and the share that rose was of the twelve alone (ERRORS M1753) */
export const NEAR = .7, NONE = 10, MOST = 12, WHOLE = .75, BEFORE = 60;
/** a figure on the candles: `way` alone where its level says nothing (a running total); `of`: what its values are */
export interface Figure { name: string; v: ArrayLike<number | null>; way?: true; /** worked out anew within each period: the price as a change since its first candle, the volume beside that of the sixty candles before */ own?: 'price' | 'volume' }
export type Two = readonly [average: number, went: number];
export interface Period { from: number; to: number; figs: Two[]; /** how far the furthest of its figures is, in NEARs: 1 at most where it is like the picked one */ far: number; /** which figure that is, and whether it is its average or its way */ at: [number, 0 | 1] }
export interface Alike { from: number; to: number; figs: Two[]; /** what is usual of each: the standard deviations of its averages and of its ways */ sd: number[][]; near: Period[]; /** the closest where none is near */ next: Period | null; /** the candles looked through, and which figure begins last */ since: number; until: number; late: number; looked: number }

/** the average of some values and where they went; null where too few of them are there */
export function two(x: ArrayLike<number | null>, from = 0, n = x.length): Two | null { const y: number[] = []; for (let j = from; j < from + n; j++) { const v = x[j]; if (typeof v === 'number' && Number.isFinite(v)) y.push(v) } if (!y.length || y.length < WHOLE * n) return null; const q = Math.max(1, Math.floor(y.length / 4)); return [mean(y), mean(y.slice(-q)) - mean(y.slice(0, q))] }
/** up, down, or neither where it is little beside what is usual */
export const wayOf = (went: number, usual: number): -1 | 0 | 1 => Math.abs(went) <= .2 * usual ? 0 : went > 0 ? 1 : -1;
/** the candles picked, and how many of them are compared: the newest of them, where they are more than there are of the others */
export interface Span { from: string; to: string; n: number }
/** a figure of them: its average, where it went, and what is usual of both */
export type Was = [average: number, went: number, usual: number, usualWent: number];
/** how far some candles are from those, in the furthest figure: 1 at most where they are alike; null where a figure is missing */
export function farOf(was: readonly Was[], now: readonly (Two | null)[]): number | null { let far = 0; for (let k = 0; k < was.length; k++) { const y = now[k]; if (!y) return null; for (const j of [0, 1] as const) { const d = Math.abs(y[j] - was[k][j]); if (d) far = Math.max(far, d / (NEAR * was[k][2 + j])) } } return far }
const mean = (xs: readonly number[]) => xs.reduce((s, x) => s + x, 0) / xs.length;
function twoOf(f: Figure, i: number, n: number): Two | null {
  let base = 1; if (f.own) { if (f.own === 'price') { if (i < 1 || !(Number(f.v[i - 1]) > 0)) return null; base = Number(f.v[i - 1]) } else { if (i < BEFORE) return null; let s = 0; for (let j = i - BEFORE; j < i; j++) s += Number(f.v[j] ?? 0); if (!(s > 0)) return null; base = s / BEFORE } }
  if (!f.own) return two(f.v, i, n); return two(Array.from({ length: n }, (_, k) => { const y = f.v[i + k]; return typeof y !== 'number' ? null : f.own === 'price' ? (y / base - 1) * 100 : y / base }));
}
/** null where the picked candles have not every figure */
export function alike(figures: readonly Figure[], from: number, to: number, N: number): Alike | null {
  const n = to - from + 1; if (!figures.length || n < 1 || from < 0 || to >= N) return null; const all: { i: number; two: Two[] }[] = [], starts = figures.map(() => N); let me: Two[] | null = null;
  for (let i = 0; i + n <= N; i++) { const two: Two[] = []; let whole = true; figures.forEach((f, k) => { const x = twoOf(f, i, n); if (x) { starts[k] = Math.min(starts[k], i); two.push(x) } else whole = false }); if (!whole) continue; all.push({ i, two }); if (i === from) me = two }
  if (!me) return null; const mine = me, sd = figures.map((_, k) => ([0, 1] as const).map(j => { const m = mean(all.map(p => p.two[k][j])); return Math.sqrt(mean(all.map(p => (p.two[k][j] - m) ** 2))) }));
  const far = all.filter(p => Math.abs(p.i - from) >= n).map((p): Period => { let most = -1, at: [number, 0 | 1] = [0, 0]; figures.forEach((f, k) => { for (const j of f.way ? [1] as const : [0, 1] as const) { const d = Math.abs(p.two[k][j] - mine[k][j]), x = d === 0 ? 0 : d / (NEAR * sd[k][j]); if (x > most) { most = x; at = [k, j] } } }); return { from: p.i, to: p.i + n - 1, figs: p.two, far: most, at } }).sort((a, b) => a.far - b.far || b.from - a.from);
  const near: Period[] = []; for (const p of far) { if (p.far > 1) break; if (near.every(x => Math.abs(x.from - p.from) >= n)) near.push(p) }
  const late = starts.indexOf(Math.max(...starts)); return { from, to, figs: mine, sd, near, next: near.length ? null : far[0] ?? null, since: Math.max(all[0].i, ...figures.map(f => { let i = 0; while (i < N && typeof f.v[i] !== 'number') i++; return f.own ? 0 : i })), until: all[all.length - 1].i + n - 1, late, looked: far.length };
}
