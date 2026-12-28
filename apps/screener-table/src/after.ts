/* What happened after a condition came true, over every stock and every day since 2018 (UD989 C, the user 2026-12-28: "Kita kerjakan A sampai C"): "setelah syarat ini terpenuhi, 5 hari kemudian naik berapa".

   A signal is the first day on which everything asked holds; the days it goes on holding are not counted again. It is bought at the open of the stock's next trading day, for the figures of a day are known after its close, and sold at the close
   of the 1st, 5th, ... trading day held. No costs. A stock that does not trade on that next day is not bought. Beside it stand IHSG over the same days, and what the same stocks did on any day at all: a signal is worth
   something where it does better than that.

   The figures are those of the Screener, by its own code on the same bars (calc.ts everyBar), and read nothing of a later day (tests/history.test.ts: a day of this is the Screener of that day). The stocks are those listed now: one that left the
   exchange is not here, and its sector and indices are today's. The limits on value a day and price are read on each day as it was. */
import { DAY, unitOf, type Filter, type Ind } from './keys.ts';
import { everyBar, reader, type Bound } from './calc.ts';
import { alone, boundTo, isPrice, pause, priceInput } from './history.ts';
import { INDEX } from './prices.ts';
import { holds, partsOf, ranks } from '../../edge-bff/shared/screen-parts.ts';
import { Refused, scaleOf, type Ask, type Cond, type Screener } from './screen.ts';

export const HELD = [1, 5, 10, 20, 60], MOST_HELD = 250, NEWEST = 10, /** what a stock trades a day (Rp B) and costs at least, where the caller does not say it */ TRADED = { adv: 1, price: 50 };
export interface Outcome { days: number; n: number; /** % of them above 0 */ win: number; avg: number; median: number; /** the average of those above 0, and of the others */ up: number | null; down: number | null; /** all that was won over all that was lost */ factor: number | null; best: number; worst: number; ihsg: number | null; /** the same stocks bought on any day */ any: { avg: number; win: number } }
export interface After { ask: Ask; usual?: 1; /** the days held the years are told of */ main: number; from: string; to: string; signals: number; stocks: number; days: number; held: Outcome[]; years: { year: string; n: number; win: number; avg: number; ihsg: number | null }[]; of: number; newest: { t: string; day: string; ret: (number | null)[] }[] }
const short = (x: number) => Number(x.toPrecision(5)), mean = (xs: readonly number[]) => xs.reduce((a, b) => a + b, 0) / xs.length;

/** a condition on each bar of a stock, or why it cannot be told of every day */
function check(S: Screener, c: Cond, k: number): void {
  const no = (f: string, m: string): never => { throw new Refused(`conds[${k}].${f}`, m) };
  if (c.tf !== DAY) no('tf', `Over the years a condition is read on the day's candles. Send tf "${DAY}".`); if (c.avg || c.ref || c.place || c.past || ranks(c)) no('op', 'Over the years a condition is a number, a line or a signal of the stock itself: no average, no place among stocks, no other stock and no ranking.');
  if (c.after !== undefined) no('after', 'One after the other is not told over the years. Ask for the conditions on the same day, or each with a time of its own (within).'); if (c.dates || c.with?.c.dates) no('dates', 'Two days are one stretch, not a condition of every day. Take the figure with its own length.');
  for (const x of [c, ...(c.with ? [c.with.c] : [])]) if (!S.summed(x) && !isPrice(S.keyOf(x))) no('i', `Over the years there are the figures of prices since ${S.bars!.days[0]}${S.flows ? ` and net buying since ${S.flows.first}: ${S.between()}` : ''}. ${S.ind(x.i).n}${Object.keys(x.p).length ? ' with these settings' : ''} is kept for its newest days alone. Choose another one.`);
}
type Series = (i: number) => number;
export interface Over { from?: string; to?: string; days?: number[]; /** every signal there is, for the tests */ every?: (t: string, day: string) => void }
/** one test at a time, whoever asks: each is a second or two of one core and some 25 MB (UD993, the user 2026-12-28) */
export const afterwards = (S: Screener, a: Ask, o: Over = {}): Promise<After> => alone(() => test(S, a, o));
async function test(S: Screener, a0: Ask, o: Over): Promise<After> {
  const B = S.bars!, D = B.days, held = [...new Set(o.days?.length ? o.days : HELD)].sort((x, y) => x - y), no = (f: string, m: string): never => { throw new Refused(f, m) };
  if (!a0.conds.length) no('conds', 'After what: send at least one condition.'); a0.conds.forEach((c, k) => check(S, c, k)); if (Object.keys(a0.uni.radar).length) no('uni.radar', 'The Radar is kept for its last 20 result days, not for years. Leave it out.');
  if (held.length > 6 || !held.every(d => Number.isInteger(d) && d >= 1 && d <= MOST_HELD)) no('days', `days is how many trading days the stock is held, up to 6 numbers from 1 to ${MOST_HELD}, for example [5, 20].`);
  const u = a0.uni, narrow = u.adv === null && u.price === null && !u.only.length, uni = narrow ? { ...u, ...TRADED } : u, a = { ...a0, uni }, inside = S.matching({ ...a, conds: [], rank: undefined, like: undefined, uni: { ...uni, adv: null, price: null, cap: [null, null], stale: false, brk: false } }).inside;
  const lo = o.from ? B.dayAt(o.from) + +(D[B.dayAt(o.from)] !== o.from) : 0, hi = o.to ? B.dayAt(o.to) : D.length - 1; if (hi < lo) no('from', `There is no trading day in that time: prices run from ${D[0]} to ${D.at(-1)}.`);
  // what is read of every bar: series of prices, and sums of net buying by the broker days
  const flat = a.conds.flatMap(c => c.with ? [c, c.with.c] : [c]), priced = flat.filter(c => !S.summed(c)), bound = new Map<string, Bound>(boundTo([...new Set(priced.map(c => S.keyOf(c)))], B, D.length - 1).map(b => [b.def.key, b])), rest = pause(), lost = priced.find(c => !bound.has(S.keyOf(c))); if (lost) no('conds', `${S.ind(lost.i).n} cannot be worked out over the years.`);
  const idOf = (c: Cond) => JSON.stringify([c.i, c.f, c.p, c.br]), sums = new Map<string, ReturnType<Screener['sumsByDay']>>(); for (const c of flat) if (S.summed(c) && !sums.has(idOf(c))) { sums.set(idOf(c), S.sumsByDay(c)); await rest() }
  const at = new Map(D.map((d, k) => [d, k])), io = B.column(INDEX, 'o'), ic = B.column(INDEX, 'c'), rets = held.map(() => [] as number[]), idx = held.map(() => [] as number[]), any = held.map(() => [0, 0, 0]), byYear = new Map<string, { r: number[]; x: number[] }>(), main = held.includes(5) ? held.indexOf(5) : 0, seenDays = new Set<number>(), seenStocks = new Set<number>(), newest: { t: string; k: number; ret: (number | null)[] }[] = []; let signals = 0, first = Infinity, of = 0;
  for (let s = 0; s < S.n; s++) { if (!inside[s]) continue; await rest(); const x = S.stock(s), b = B.bars(x.ticker), N = b.dates.length; if (N < 2) continue; of++;
    const { O, C, V } = b.bars as unknown as Record<string, (number | null)[]>, days = b.dates.map(d => at.get(d)!), r = reader(priceInput(b), () => undefined), shares = x.cap && x.last ? x.cap / x.last : null, val = new Float64Array(N); { let q = 0; for (let i = 0; i < N; i++) { q += C[i]! * (V[i] ?? 0); if (i >= 20) q -= C[i - 20]! * (V[i - 20] ?? 0); val[i] = i >= 19 ? q / 20 : NaN } }
    const series = (c: Cond): Series => { const m = S.summed(c) ? sums.get(idOf(c)) : undefined; if (m) return i => m.of(s, b.dates[i]); const e = everyBar(bound.get(S.keyOf(c))!, r.t, r.full).num!; return i => { const y = e[i]; return typeof y === 'number' ? Math.fround(y) : NaN } };
    const met = a.conds.map(c => onBars(S, c, N, series, () => everyBar(bound.get(S.keyOf(c))!, r.t, r.full))), parts = partsOf(a.conds), need = a.logic === 'all' ? parts.length : a.logic === 'any' ? 1 : a.need, all = (i: number) => { let n = 0; for (const p of parts) n += +holds(a.logic, p.map(j => !!met[j][i])); return n >= need };
    const may = (i: number) => days[i] >= lo && days[i] <= hi && (uni.adv === null || (val[i] || 0) >= uni.adv * 1e9) && (uni.price === null || C[i]! >= uni.price) && (uni.cap[0] === null && uni.cap[1] === null || shares !== null && C[i]! * shares >= (uni.cap[0] ?? 0) * 1e12 && C[i]! * shares < (uni.cap[1] ?? Infinity) * 1e12);
    let was = N ? all(0) : false; for (let i = 0; i < N; i++) { const now = i ? all(i) : was, fresh = i > 0 && now && !was; was = now; if (!may(i)) continue; const buy = i + 1 < N && (O[i + 1] ?? 0) > 0 && (V[i + 1] ?? 0) > 0 ? O[i + 1]! : 0; if (first > days[i]) first = days[i];
      const ret = held.map((h, q) => { if (!buy || i + h >= N) return null; const y = (C[i + h]! / buy - 1) * 100; any[q][0]++; any[q][1] += y; any[q][2] += +(y > 0); return y }); if (!fresh || i + 1 < N && !buy) continue;
      signals++; o.every?.(x.ticker, b.dates[i]); seenDays.add(days[i]); seenStocks.add(s); newest.push({ t: x.ticker, k: days[i], ret: ret.map(y => y === null ? null : short(y)) }); if (newest.length > 4000) { newest.sort((p, q) => q.k - p.k); newest.length = NEWEST }
      ret.forEach((y, q) => { if (y === null) return; rets[q].push(y); const from = io[days[i + 1]], to = ic[days[i + held[q]]], z = Number.isFinite(from) && from > 0 && Number.isFinite(to) ? (to / from - 1) * 100 : NaN; if (Number.isFinite(z)) idx[q].push(z); if (q === main) { const y0 = b.dates[i].slice(0, 4), g = byYear.get(y0) ?? { r: [], x: [] }; g.r.push(y); if (Number.isFinite(z)) g.x.push(z); byYear.set(y0, g) } }) } }
  const out = held.map((days, q): Outcome => { const r = Float64Array.from(rets[q]).sort(), n = r.length, up = r.filter(y => y > 0), down = r.filter(y => y <= 0), sum = (xs: Float64Array) => xs.reduce((p, y) => p + y, 0); return { days, n, win: n ? short(100 * up.length / n) : 0, avg: n ? short(sum(r) / n) : 0, median: n ? short(n % 2 ? r[n >> 1] : (r[n / 2 - 1] + r[n / 2]) / 2) : 0, up: up.length ? short(sum(up) / up.length) : null, down: down.length ? short(sum(down) / down.length) : null, factor: sum(down) < 0 ? short(sum(up) / -sum(down)) : null, best: n ? short(r[n - 1]) : 0, worst: n ? short(r[0]) : 0, ihsg: idx[q].length ? short(mean(idx[q])) : null, any: { avg: any[q][0] ? short(any[q][1] / any[q][0]) : 0, win: any[q][0] ? short(100 * any[q][2] / any[q][0]) : 0 } } });
  // the first day on which every one of the conditions can be known at all: before it none can come true
  const since = Math.max(first === Infinity ? lo : first, ...[...sums.values()].map(m => B.dayAt(m.first)));
  return { ask: a, main: held[main], ...(narrow ? { usual: 1 as const } : {}), from: D[Math.min(since, hi)], to: D[hi], signals, stocks: seenStocks.size, days: seenDays.size, of, held: out, years: [...byYear].sort((p, q) => p[0] < q[0] ? -1 : 1).map(([year, g]) => ({ year, n: g.r.length, win: short(100 * g.r.filter(y => y > 0).length / g.r.length), avg: short(mean(g.r)), ihsg: g.x.length ? short(mean(g.x)) : null })), newest: newest.sort((p, q) => q.k - p.k || (p.t < q.t ? -1 : 1)).slice(0, NEWEST).map(x => ({ t: x.t, day: D[x.k], ret: x.ret })) };
}
/** on which bars a condition holds, as the Screener would say on each of them (screen.ts column, daily) */
export function onBars(S: Screener, c: Cond, N: number, series: (c: Cond) => Series, bars: () => ReturnType<typeof everyBar>): Uint8Array {
  const i = S.ind(c.i) as Ind, f = i.f.find((x: Filter) => x.k === c.f)!, now = new Uint8Array(N), cross = c.op[0] === 'x'; let last = c.w ?? 1;
  if (f.kind === 'number') { const unit = unitOf(i, f, c.p), scale = scaleOf(unit), x0 = series(c); let x: Series = i => { const y = x0(i); return unit === '%' && Math.abs(y) < 1e-9 ? 0 : y }, k = scale;
    if (c.with) { const o = c.with.c, io = S.ind(o.i) as Ind, ko = scaleOf(unitOf(io, io.f.find((y: Filter) => y.k === o.f)!, o.p)), y = series(o), rp = unit.startsWith('Rp'), own = x; x = c.with.how === 'minus' ? j => own(j) / scale - y(j) / ko * (ko / scale) : j => { const z = y(j) / scale; return z > 0 ? own(j) / scale / z * (rp ? 100 : 1) : NaN }; k = 1 }
    const lo = Math.fround((c.v ?? 0) * k), hi = Math.fround((c.v2 ?? 0) * k), at = c.sh ? (j: number) => x(j) - x(j - c.sh) : x; let was = NaN;
    for (let j = c.sh; j < N; j++) { const y = Math.fround(at(j)); if (cross) { now[j] = +(c.op === 'xu' ? was <= lo && y > lo : was >= lo && y < lo); was = y } else now[j] = +(c.op === 'gt' ? y > lo : c.op === 'lt' ? y < lo : c.op === 'bt' ? y >= lo && y <= hi : y < lo || y > hi) } if (cross) last = c.n;
  } else if (f.kind === 'line') { const b = bars(); for (let j = 0; j < N; j++) now[j] = +(cross ? (c.op === 'xu' ? b.up! : b.down!)(j) : (b.side!(j) & (c.op === 'ab' ? 1 : 2)) !== 0); if (cross) last = c.n }
  else { const on = bars().on!; for (let j = 0; j < N; j++) now[j] = +on.some(s => !!s[j]); last = c.n }
  // on one, or on so many, of the newest candles; no signal is none in all of them
  const out = new Uint8Array(N), need = c.times ?? 1; let n = 0; for (let j = 0; j < N; j++) { n += now[j]; if (j >= last) n -= now[j - last]; out[j] = +(c.op === 'out' ? n === 0 : n >= need) } return out;
}
