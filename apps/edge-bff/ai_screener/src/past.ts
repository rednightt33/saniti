/* What the candles of the Terminal's chart and its broker rows tell of the past (EXEC UD1034 stage 2; the user 2026-12-30: "Mulai tahap 2"): its big days and who bought or sold most on them, the periods in which one broker or all foreigners
   gathered and let go, what came after a condition held, and days in a row as one period. Worked out in the reader's browser from what the chart already holds; a case of a test by the rule of the service's own test (shared/after-rule.ts).
   Only the regular market counts, as in every sum of net buying the chat tells. */
import { ended, heldFor, locked, nextOpen, touched, type Prices } from '../../shared/after-rule.ts';
import { INVESTORS, type Rows } from './broker-sides.ts';

export interface Series { dates: readonly string[]; o: ArrayLike<number>; h: ArrayLike<number>; l: ArrayLike<number>; c: ArrayLike<number>; v: ArrayLike<number | null>; rows?: Rows & { bl: ArrayLike<number>; sl: ArrayLike<number> } }
export const median = (xs: readonly number[]): number => { const y = [...xs].sort((a, b) => a - b), n = y.length; return n % 2 ? y[n >> 1] : (y[n / 2 - 1] + y[n / 2]) / 2 };
export const mean = (xs: readonly number[]): number => xs.reduce((a, b) => a + b, 0) / xs.length;

/* ---- the big days ---- */
/** a usual move: the middle one of so many candles before, of so many at least */
export const USUAL = 60, LEAST_BEFORE = 20;
export interface Big { k: number; chg: number; /** how many times a usual move */ times: number; /** who bought most on a day up, sold most on a day down: a broker's code, or "Foreign" for all foreigners; null where the chart has no broker data of it */ who: string | null; net: number | null }
/** the candles from `a` to `z` that moved so many times a usual move or more. A stock whose usual move is none at all is held against its average one */
export function bigDays(x: Series, times: number, a: number, z: number): Big[] {
  const { c } = x, move = (k: number) => (c[k] / c[k - 1] - 1) * 100, out: Big[] = []; for (let k = Math.max(a, LEAST_BEFORE + 1); k <= z; k++) { const xs: number[] = []; for (let j = Math.max(1, k - USUAL); j < k; j++) xs.push(Math.abs(move(j))); const u = median(xs) || mean(xs), chg = move(k); if (u > 0 && Math.abs(chg) >= times * u) out.push({ k, chg, times: Math.abs(chg) / u, who: null, net: null }) }
  const R = x.rows; if (!R?.n || !out.length) return out; const at = new Map(out.map((b, j) => [b.k, j])), net = out.map(() => new Float64Array(R.brokers.length)), all = new Float64Array(out.length), has = new Uint8Array(out.length);
  for (let i = 0; i < R.n; i++) { const j = R.brd[i] === 0 ? at.get(R.t[i]) : undefined; if (j === undefined) continue; const v = R.bv[i] - R.sv[i]; net[j][R.b[i]] += v; has[j] = 1; if (R.inv[i] === 0) all[j] += v }
  for (const [j, b] of out.entries()) { if (!has[j]) continue; const s = Math.sign(b.chg); let who = 'Foreign', v = all[j] * s; net[j].forEach((y, n) => { if (y * s > v) { v = y * s; who = R.brokers[n] } }); if (v > 0) { b.who = who; b.net = v * s } } return out;
}

/* ---- the candles of days ---- */
/** the candle a day falls in, as a name that grows with time: a week's by its Monday, a month's by its month */
const holds1 = (d: string, tf: string): string => tf === 'monthly' ? d.slice(0, 7) : tf === 'weekly' ? ((t: number) => new Date(t - (new Date(t).getUTCDay() + 6) % 7 * 864e5).toISOString().slice(0, 10))(Date.parse(`${d.slice(0, 10)}T00:00:00Z`)) : d.slice(0, 10);
/** The first and the last candle of a stretch of days on a chart of this timeframe: the one that holds its first day to the one that holds its last. A week's candle stands under the day it begins on, so a day within it was before every candle and after none, and "kenapa naik di S1?" had no answer on a weekly chart (ERRORS M2020).
    Where the last comes before the first there is no candle of it: a day without trading, or one the chart does not reach */
export function candlesOf(dates: readonly string[], tf: string, d: { from: string; to: string }): [number, number] {
  const N = dates.length, timed = d.from.length > 10 && !/^(?:daily|weekly|monthly)$/.test(tf) /* of a coin's shorter candles, each with its time: a longer one holds it */, first = timed ? Math.max(0, dates.findLastIndex(k => k <= d.from)) : dates.findIndex(k => holds1(k, tf) >= holds1(d.from, tf)); return [first < 0 ? N : first, dates.findLastIndex(k => timed ? k <= d.to : holds1(k, tf) <= holds1(d.to, tf))];
}

/* ---- one party's trail ---- */
/** a period ends where the party turns by so much of its largest swing */
export const TURN = .3;
export interface Leg { from: number; to: number; /** in rupiah */ net: number; /** what it paid while it gathered, or got while it let go, a share; null where the lots are not told */ avg: number | null; /** the price over it, in % */ chg: number | null }
/** The periods in which a broker, or all foreigners ("Foreign") or domestic clients ("Domestic"), bought more than it sold and the other way round, over the candles from `a` to `z` that have broker data; null where there are none. What it did after its last turn counts only where it is a swing of that size itself */
export function trail(x: Series, who: string, a: number, z: number): { legs: Leg[]; from: number; to: number } | null {
  const R = x.rows; if (!R?.n) return null; const inv = INVESTORS.indexOf(who as (typeof INVESTORS)[number]), b = inv < 0 ? R.brokers.indexOf(who) : -1, N = x.dates.length, S = Array.from({ length: 4 }, () => new Float64Array(N)), seen = new Uint8Array(N);
  for (let i = 0; i < R.n; i++) { const t = R.t[i]; if (t < a || t > z) continue; seen[t] = 1; if (R.brd[i] !== 0 || (inv < 0 ? R.b[i] !== b : R.inv[i] !== inv)) continue; S[0][t] += R.bv[i]; S[1][t] += R.sv[i]; S[2][t] += R.bl[i]; S[3][t] += R.sl[i] }
  const from = seen.indexOf(1), to = seen.lastIndexOf(1); if (from < 0) return null; const cum = [0]; for (let k = from; k <= to; k++) cum.push(cum[cum.length - 1] + S[0][k] - S[1][k]); /* cum[j] stands after candle from + j - 1 */
  let top = 0, low = 0; for (const y of cum) { top = Math.max(top, y); low = Math.min(low, y) } const turn = TURN * (top - low); if (!(turn > 0)) return { legs: [], from, to };
  const pivots = [0]; let hi = 0, lo = 0, way = 0; cum.forEach((y, j) => { if (y > cum[hi]) hi = j; if (y < cum[lo]) lo = j; if (way >= 0 && cum[hi] - y >= turn) { if (hi > pivots[pivots.length - 1]) pivots.push(hi); way = -1; lo = hi = j } else if (way <= 0 && y - cum[lo] >= turn) { if (lo > pivots[pivots.length - 1]) pivots.push(lo); way = 1; lo = hi = j } });
  pivots.push(way > 0 ? hi : way < 0 ? lo : cum.length - 1); if (pivots[pivots.length - 1] < cum.length - 1) pivots.push(cum.length - 1);
  const legs = pivots.slice(1).flatMap((q, n): Leg[] => { const p = pivots[n], net = cum[q] - cum[p]; if (q <= p || Math.abs(net) < turn) return []; const i = from + p, j = from + q - 1, sum = (s: Float64Array) => { let y = 0; for (let k = i; k <= j; k++) y += s[k]; return y }, [v, l] = net > 0 ? [sum(S[0]), sum(S[2])] : [sum(S[1]), sum(S[3])]; return [{ from: i, to: j, net, avg: l > 0 ? v / l / 100 : null, chg: i ? (x.c[j] / x.c[i - 1] - 1) * 100 : null }] }); return { legs, from, to };
}

/* ---- what came after ---- */
export interface Held { held: number; least: number; target?: number; stop?: number }
/** one signal: bought on candle `k` + 1; `r` null while its time is not over */
export interface Case { k: number; buy: number; end: number; sold: number; r: number | null; /** of a test with a target and a stop */ how?: 0 | 1 | 2; /** it reached both on one candle */ both?: boolean; /** candles held */ n: number; /** it stood so much higher on the way */ touch: boolean }
export interface Tested { cases: Case[]; /** bought on any candle at all, held as long */ any: { n: number; avg: number } | null; /** left out: nobody could buy at the limit, or a price that is not adjusted for a split */ shut: number; torn: number; from: number; to: number }
/** The signals among the candles on which the conditions held: the first of each stretch, as the service counts them. The first candle on which they are known is none, for it is not told whether they held before it */
export function tested(on: { on: readonly { k: number }[]; from: number; to: number }, x: Series, t: Held, a: number, z: number, torn: readonly number[] = [], look = 0): Tested {
  const N = x.dates.length, b: Prices = { O: x.o, H: x.h, L: x.l, C: x.c, V: x.v }, was = new Set(on.on.map(y => y.k)), most = t.held, whole = (k: number, h: number) => !torn.some(d => d > k && d <= k + h), out: Tested = { cases: [], any: null, shut: 0, torn: 0, from: Math.max(a, on.from + 1), to: Math.min(z, on.to) }; let n = 0, sum = 0;
  for (let k = out.from; k <= out.to; k++) { const buy = nextOpen(b, k, N), full = buy > 0 && k + most < N && whole(k, most); if (full) { n++; sum += heldFor(b, k, buy, most) } if (!was.has(k) || was.has(k - 1)) continue; if (k + 1 < N && !buy) { if (locked(b, k, N)) out.shut++; continue } if (torn.some(d => d <= k && d > k - look)) { out.torn++; continue }
    const base = { k, buy, touch: buy > 0 && !!touched(b, k, buy, t.least, most, N) }; if (!full) { out.cases.push({ ...base, end: k, sold: 0, r: null, n: 0 }); continue } if (t.target === undefined || t.stop === undefined) { out.cases.push({ ...base, end: k + most, sold: x.c[k + most], r: heldFor(b, k, buy, most), n: most }); continue }
    const e = ended(b, k, buy, t.target, t.stop, most); out.cases.push({ ...base, end: k + e.k, sold: buy * (1 + e.r / 100), r: e.r, how: e.how, both: e.both, n: e.k }) }
  out.any = n ? { n, avg: sum / n } : null; return out;
}

/* ---- days in a row ---- */
/** candles that follow one another as one stretch */
export function runs<T extends { k: number }>(xs: readonly T[]): T[][] { const out: T[][] = []; for (const x of xs) { const l = out[out.length - 1]; if (l && l[l.length - 1].k === x.k - 1) l.push(x); else out.push([x]) } return out }
