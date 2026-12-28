/* What prices did in each month of the year, since 2018 (UD989 B, the user 2026-12-28: "Bangun B dan C"): "saham apa yang biasanya naik di Januari". A month is the last close in it against the last close of the month before; the month that runs is
   not counted. Eight years are eight Januaries: how many there were stands beside every figure. */
import { pause } from './history.ts';
import { INDEX } from './prices.ts';
import { TRADED } from './after.ts';
import { Refused, type Ask, type Screener } from './screen.ts';

/** the fewest years of a month a stock is told of in a list, and the most stocks whose twelve months stand side by side */
export const YEARS = 5, SIDE = 5;
export interface Season { /** how many of them, and how many rose */ n: number; up: number; avg: number; median: number; best: [number, string]; worst: [number, string] }
export interface Seasons { ask: Ask; usual?: 1; from: string; to: string; of: number; month?: number; ihsg?: Season | null; count?: number; stocks?: ({ t: string; name: string; sector: string | null; last: number | null } & Season)[]; /** without a month: each of the twelve, of IHSG, of all the stocks together and of each one named */ months?: { month: number; ihsg: Season | null; all?: { n: number; up: number; avg: number }; each?: (Season | null)[] }[]; names?: string[] }
const short = (x: number) => Number(x.toPrecision(5));
const seasonOf = (xs: readonly [string, number][]): Season | null => { if (!xs.length) return null; const v = xs.map(x => x[1]).sort((a, b) => a - b), n = v.length, best = xs.reduce((a, b) => b[1] > a[1] ? b : a), worst = xs.reduce((a, b) => b[1] < a[1] ? b : a); return { n, up: v.filter(x => x > 0).length, avg: short(v.reduce((a, b) => a + b, 0) / n), median: short(n % 2 ? v[n >> 1] : (v[n / 2 - 1] + v[n / 2]) / 2), best: [short(best[1]), best[0]], worst: [short(worst[1]), worst[0]] } };

export async function seasons(S: Screener, a0: Ask, month?: number, low = false): Promise<Seasons> {
  const B = S.bars!, D = B.days, ends: { m: string; k: number }[] = []; D.forEach((d, k) => { const m = d.slice(0, 7), x = ends.at(-1); if (x?.m === m) x.k = k; else ends.push({ m, k }) }); ends.pop();
  if (month !== undefined && !(Number.isInteger(month) && month >= 1 && month <= 12)) throw new Refused('month', `month is ${JSON.stringify(month)}. Send 1 (January) to 12 (December), or leave it out for all twelve.`); if (a0.conds.length || a0.rank || a0.like) throw new Refused('conds', 'The months are told of stocks, not of conditions: send stocks alone.');
  /** the years and changes of each month of a price */
  const of = (t: string): [string, number][][] => { const c = B.column(t, 'c'), last = (j: number) => { for (let k = ends[j].k, from = j ? ends[j - 1].k : -1; k > from; k--) if (Number.isFinite(c[k])) return c[k]; return NaN }, out: [string, number][][] = Array.from({ length: 12 }, () => []); let was = last(0); for (let j = 1; j < ends.length; j++) { const now = last(j); if (was > 0 && Number.isFinite(now)) out[Number(ends[j].m.slice(5)) - 1].push([ends[j].m.slice(0, 4), (now / was - 1) * 100]); was = now } return out };
  const u = a0.uni, narrow = u.adv === null && u.price === null && !u.only.length, a = narrow ? S.ask({ conds: [], uni: { ...u, ...TRADED } }) : a0, { inside } = S.matching({ ...a, conds: [] }), ks = Array.from(inside.keys()).filter(k => inside[k]), rest = pause(), index = of(INDEX), head = { ask: a, ...(narrow ? { usual: 1 as const } : {}), from: ends[1]?.m ?? ends[0].m, to: ends.at(-1)!.m, of: ks.length };
  if (!ks.length) throw new Refused('uni', 'No stock is left by the narrowing.');
  if (month !== undefined) { const xs: NonNullable<Seasons['stocks']> = []; for (const k of ks) { const x = S.stock(k), s = seasonOf(of(x.ticker)[month - 1]); if (s && (s.n >= YEARS || u.only.length)) xs.push({ t: x.ticker, name: x.name, sector: x.sector, last: x.last, ...s }); await rest() }
    const w = low ? -1 : 1; return { ...head, month, ihsg: seasonOf(index[month - 1]), count: xs.length, stocks: xs.sort((p, q) => (q.up / q.n - p.up / p.n) * w || (q.median - p.median) * w || (p.t < q.t ? -1 : 1)) } }
  const each = u.only.length && ks.length <= SIDE ? ks.map(k => of(S.stock(k).ticker)) : null, sums = Array.from({ length: 12 }, () => [0, 0, 0]); if (!each) for (const k of ks) { of(S.stock(k).ticker).forEach((xs, m) => { for (const [, v] of xs) { sums[m][0]++; sums[m][1] += +(v > 0); sums[m][2] += v } }); await rest() }
  return { ...head, ...(each ? { names: ks.map(k => S.stock(k).ticker) } : {}), months: index.map((xs, m) => ({ month: m + 1, ihsg: seasonOf(xs), ...(each ? { each: each.map(y => seasonOf(y[m])) } : { all: { n: sums[m][0], up: sums[m][1], avg: sums[m][0] ? short(sums[m][2] / sums[m][0]) : 0 } }) })) };
}
