/* One side of one stock (UD1011, the user 2026-12-29: "Bangun semuanya"): at what prices its support, resistance and averages are ("levels"), what moved beside it on the day ("why"), how it stands on six sides ("sides"), and which brokers
   bought and sold it most ("brokers"). The model names the stock and the part; every figure and every sentence is made here. No cause is named and nothing is advised: news is not in the data, and whether to buy is the reader's to decide.

   What is not in the data is left out or said, never made into a number: a stock without a sector or an owner's group has no such row, broker figures say the day they are of (they come later than the prices), and a chart whose candles
   do not hold together is left out while the list stays (tests/facts.test.ts; verification/screener/new_screener/facts_check.py looks at every stock).

   The brokers of a stock by name are the AI Screener's alone. No route of the connector asks for them (the user 2026-12-28: "Saya tidak mau data raw broker summary bisa ditarik melalui konektor."). */
import { DAY, type Ind } from './keys.ts';
import { Later, longer } from './history.ts';
import { INDEX } from './prices.ts';
import { Refused, type Cond, type Screener } from './screen.ts';
import { LONG, lengthOf, sumsOf } from './sums.ts';
import { readings, TOPICS } from './topics.ts';
import type { Range } from './flows.ts';
import type { TickerBars } from '../../edge-bff/screener/src/core/metrics.ts';
import { dayT, gapT, stopped, tornOf, tornT } from './idle.ts';
import { MINUS, int, num, price, rp } from '../../edge-bff/shared/fmt.ts';
import { esc, spoken } from '../../edge-bff/ai_screener/src/table-words.ts';

export const PARTS = ['all', 'levels', 'why', 'sides', 'brokers'] as const;
/** what an answer about one stock may show: the model names one of PARTS; its chart patterns alone are read off the question (about.ts `patternsAsked`) */
export const SHOWS = [...PARTS, 'patterns'] as const;
export type Part = (typeof SHOWS)[number];
/** the days of a chart, how far back it goes to show where a level comes from, and the fewest it is drawn of */
const SHOWN = 125, BACK = 380, FEWEST = 20;
/** the brokers' names by their codes, without what every name ends in */
export const brokersOf = (S: Screener): Map<string, string> => new Map((S.table.file.meta.brokers ?? []).map((b: any) => [b.code, String(b.name).replace(/( Indonesia)?( Tbk\.?)?$/, '')]));
/** brokers told of each side, over how many days where none are named, and at most */
export const MOST_BROKERS = 5, USUAL_DAYS = 10, MOST_DAYS = 250;
/** a stock that trades this much a day (Rp) counts among its sector's */
const ACTIVE = 1e9;

/** The candles the levels are read on, in both languages: what the person names ("support BBCA di 1 jam"), else the day's. They go with a request as `over`, the days a part is asked for having the same place. Every card says which
    ones it was read on: a level of another candle is another price (the user 2026-12-29: "maksud saya resistance timeframe 1 jam?" was answered with the day's, and nothing said so; ERRORS M1598) */
export const CANDLES: Record<string, { id: string; en: string; one: { id: string; en: string } }> = {
  '15m': { id: '15 menit', en: '15-minute', one: { id: '15 menit', en: '15 minutes' } }, '1h': { id: '1 jam', en: '1-hour', one: { id: 'satu jam', en: 'an hour' } }, '4h': { id: '4 jam', en: '4-hour', one: { id: '4 jam', en: '4 hours' } },
  [DAY]: { id: 'harian', en: 'daily', one: { id: 'satu hari bursa', en: 'a trading day' } }, weekly: { id: 'mingguan', en: 'weekly', one: { id: 'satu minggu', en: 'a week' } }, monthly: { id: 'bulanan', en: 'monthly', one: { id: 'satu bulan', en: 'a month' } } };
export function candlesOf(over: unknown): string { const w = String(over ?? '').trim().toLowerCase(); if (!w) return DAY; if (!(w in CANDLES)) throw new Refused('over', `With part "levels" over holds the candles they are read on, and it is ${JSON.stringify(over)?.slice(0, 40)}. Write ${Object.keys(CANDLES).map(x => `"${x}"`).join(', ')}, or null for the day's.`); return w }

export type Tone = -2 | -1 | 0 | 1 | 2;
export interface Level { n: string; v: number; /** % from the last price */ off: number | null; k: 'last' | 'res' | 'sup' | 's20' | 's50' | 's200' | 'edge'; /** the price is past it */ broken?: 1 }
export interface Chart { /** the days, then each candle's prices; the averages and the foreign net buying (Rp B) null where there is none */ d: string[]; o: number[]; h: number[]; l: number[]; c: number[]; s20: (number | null)[]; s50: (number | null)[]; s200: (number | null)[]; f: (number | null)[] }
export interface Beside { n: string; small: string; v: number; own?: 1 }
export interface Own { /** the day it is of, where that is not the day of the price: told wherever there is room for one thing alone */ of?: string; n: string; small: string; text: string; word: string; tone: Tone }
export interface Side { n: string; /** 0 weak to 4 good; null: it cannot be read */ at: number | null; word: string; tone: Tone; text: string }
export interface Traded { c: string; n: string; /** Rp B */ v: number }
export interface Facts {
  part: Exclude<Part, 'all' | 'patterns'>; t: string; name: string; last: number | null; chg: number | null; /** the day of the price, and of the newest broker data where it is told */ day: string | null; flow?: string | null;
  says: { id: string; en: string }; note: string; next: { id: string[]; en: string[] };
  /** of the levels: the candles they are read on */ candles?: string; levels?: Level[]; range?: { rp: number; pct: number } | null; chart?: Chart | null; /** why there is no chart */ bare?: string;
  same?: Beside[]; own?: Own[]; sides?: Side[]; brokers?: { days: number; from: string; to: string; /** of several periods: each of them, the two days above being the first and the last of all */ spans?: [string, string][]; buy: Traded[]; sell: Traded[]; buyers: number; of: number };
}

/** a figure of the catalog as the Screener asks for it, its settings by their words */
function condOf(S: Screener, id: string, f: string, set: Record<string, string> = {}, tf = DAY): Cond {
  const i = S.ind(id) as Ind, p = Object.fromEntries(i.p.map(q => { const w = set[q.k], n = w === undefined ? q.d : q.o.findIndex(o => o.t === w); if (n < 0) throw new Error(`${id} has no ${q.k}=${w}`); return [q.k, n] }));
  return { id: '', i: id, f, op: 'gt', v: 0, v2: null, n: 1, p, sh: 0, br: '', two: 0, pick: '', tf } as Cond;
}
/** of one stock, in the unit the catalog names (rupiah in billions); NaN where the table or the stock has none */
const figure = (S: Screener, k: number, id: string, f: string, set?: Record<string, string>, tf = DAY): number => { if (!S.has(id)) return NaN; try { return S.column(condOf(S, id, f, set, tf)).v[k] } catch (e) { if (!(e instanceof Later) || !S.made) throw e; return S.alone(e.key, S.stock(k).ticker) } };
const settings = (S: Screener, c: Cond): Record<string, unknown> => Object.assign({}, ...(S.ind(c.i) as Ind).p.map(q => q.o[c.p[q.k]].s));

/* ---- words ---- */
export { dayT };
const B = (t: string) => `<b>${t}</b>`, comma = (t: string) => t.replace(/[.,]/g, x => x === '.' ? ',' : '.');
/** a share or a change: "6.2%", "6,2%" */
const pc = (v: number, id: boolean, signed = false): string => { const t = num(Math.abs(v), 1), s = signed && /[1-9]/.test(t) ? v < 0 ? MINUS : '+' : ''; return `${s}${id ? comma(t) : t}%` };
const at = (v: number, id: boolean): string => id ? comma(price(v)) : price(v), and = (xs: string[], id: boolean) => xs.length < 2 ? xs.join('') : `${xs.slice(0, -1).join(', ')} ${id ? 'dan' : 'and'} ${xs.at(-1)}`;
/** a list whose parts may hold a comma */ const run = (xs: string[], id: boolean) => xs.length < 2 ? xs.join('') : `${xs.slice(0, -1).join(', ')}, ${id ? 'dan' : 'and'} ${xs.at(-1)}`;
const signed = (v: number, d = 1): string => { const t = num(Math.abs(v), d); return `${/[1-9]/.test(t) ? v < 0 ? MINUS : '+' : ''}${t}` };
/** a move that reads 0.0% is none */
const moved = (v: number | null): number => v === null || Math.abs(v) < .05 ? 0 : Math.sign(v);

export interface One { k: number; t: string; name: string; last: number | null; chg: number | null; day: string | null; /** the day of the market, where the stock did not trade on it */ idle: string | null; /** the day of the data */ now: string; /** the newest day of its broker figures: never after it last traded */ flow: string | null; /** the day of a split or another corporate action its prices do not carry yet, in the year its figures reach over */ torn: string | null; /** where its last 21 trading days start, of one that did not trade for long */ gap: string | null }
export function oneOf(S: Screener, t: string): One {
  const k = S.at(t), r = S.stock(k) as any, M = S.table.file.meta as any, now = (M.price ?? null) as string | null, on = (r.last_bar ?? now) as string | null, idle = on && now && on < now ? now : null;
  const flow = (S.flows?.last ?? M.broker ?? null) as string | null; return { k, t, name: r.name, last: r.last, chg: r.chg_1d_pct, day: on, idle, now: now ?? '', flow: idle && flow && flow > on! ? on : flow, torn: tornOf(S, k), gap: S.gap(k) };
}
const head = (x: One) => ({ t: x.t, name: x.name, last: x.last, chg: x.chg, day: x.day, ...(x.idle ? { idle: x.idle } : {}) });
/** what is wrong with a stock's own prices, in a sentence that stands before what is told of it: it stopped trading, a split is not carried, it was long away */
export const old = (x: One, id: boolean) => (x.idle ? stopped(x.t, x.day, x.now, id) : '') + tornT(x.t, x.torn, x.now, id) + gapT(x.t, x.gap, x.now, id);
/** the broker data is of an earlier day than the price */
const later = (x: One): string => x.flow && x.day && x.flow < x.day ? ` Broker data to ${dayT(x.flow, false, x.now)}.` : '';

/* ---- support, resistance and averages ---- */
/** a level's name in Indonesian */
const NAME = (n: string) => n.replace(/^52-week high$/, 'tertinggi 52 minggu').replace(/^52-week low$/, 'terendah 52 minggu').replace(/^(\d+)-(day|week|month|candle) average$/, (_, k, u) => `rata-rata ${k} ${{ day: 'hari', week: 'minggu', month: 'bulan', candle: 'candle' }[u as 'day']}`).replace(/^Resistance$/, 'resistance');
/** The candles of a chart, or why there are none: every price is there, no body stands outside its candle, and the last close is the price the table has */
export function chartOf(S: Screener, x: One, /** prices it has to show where they come from */ marks: readonly (readonly [number, 'h' | 'l'])[], /** weekly and monthly: the day's candles put together */ tf = DAY, /** its candles, where they are not made of the day's (one.ts) */ given?: TickerBars, /** a day it has to reach back to */ since?: string): { chart: Chart | null; bare?: string } {
  const own = given ?? S.bars?.bars(x.t, undefined, true), b = own && !given && tf !== DAY ? longer(own, LONG[tf].every) : own, no = (bare: string) => ({ chart: null, bare }); if (!b) return no('The prices of past days are being prepared.'); const { O, H, L, C } = b.bars as unknown as Record<string, (number | null)[]>, N = b.dates.length, torn = S.breaks(x.k).filter(d => d <= (b.dates.at(-1) ?? '')).sort().at(-1);
  if (N && x.last !== null && Math.abs(C[N - 1]! - x.last) > 1e-6 * x.last) return no('The prices of past days are being prepared.');
  let from = Math.max(0, N - SHOWN); const start = torn ? b.dates.findIndex(d => d >= torn) : 0;
  // a level older than the chart: it goes back to the candle the level is of
  for (const [m, X] of marks) for (let i = N - 1; i >= Math.max(0, N - BACK); i--) if (Math.abs((X === 'h' ? H : L)[i]! - m) <= 5e-4 * m) { from = Math.min(from, Math.max(0, i - 5)); break }
  if (since) { const i = b.dates.findIndex(d => d >= since); if (i >= 0) from = Math.min(from, Math.max(0, i - 5)) }
  from = Math.max(from, start); const n = N - from; if (n < FEWEST) return no(`It has traded on ${N - start} ${tf === DAY ? 'days' : tf === 'weekly' ? 'weeks' : tf === 'monthly' ? 'months' : 'candles'}${torn ? ' since its price was split or changed' : ''}, too few for a chart.`);
  const cut = (xs: (number | null)[]) => xs.slice(from) as number[], [o, h, l, c] = [O, H, L, C].map(cut); let lo = Infinity, hi = 0;
  for (let i = 0; i < n; i++) { if (![o[i], h[i], l[i], c[i]].every(y => typeof y === 'number' && Number.isFinite(y) && y > 0) || h[i] < Math.max(o[i], c[i]) * (1 - 1e-9) || l[i] > Math.min(o[i], c[i]) * (1 + 1e-9)) return no('Its prices of the last months do not hold together.'); lo = Math.min(lo, l[i]); hi = Math.max(hi, h[i]) }
  if (hi <= lo) return no('Its price has not moved in the last months.');
  const mean = (w: number) => { const out: (number | null)[] = []; let s = 0; for (let i = start; i < N; i++) { s += C[i]!; if (i - start >= w) s -= C[i - w]!; if (i >= from) out.push(i - start >= w - 1 ? Number((s / w).toPrecision(7)) : null) } return out };
  const d = b.dates.slice(from); return { chart: { d, o, h, l, c, s20: mean(20), s50: mean(50), s200: mean(200), f: tf === DAY ? foreign(S, x.t, d) : d.map(() => null) } };
}
/** the foreign net buying of each of these days in Rp B; null of a day whose broker data is not there */
function foreign(S: Screener, t: string, days: readonly string[]): (number | null)[] {
  const c = S.has('fnet') ? condOf(S, 'fnet', 'n1') : null, s = c && S.flows ? sumsOf('fnet', 'n1', settings(S, c)) : null; if (!s) return days.map(() => null);
  return S.flows!.daily(s.rows(''), t, days).map(v => v === null ? null : Number((v / 1e9).toPrecision(6)));
}
/** whether candles are a stock's own file, and not made of the day's */
export const isShort = (tf: string): boolean => tf !== DAY && !(tf in LONG);
/** the prices that stand out on candles of a timeframe, the highest first */
export function levelsOf(S: Screener, x: One, tf: string): Level[] {
  const { k, last } = x, n0 = (n: string) => tf === DAY ? `${n}-day average` : tf === 'weekly' ? `${n}-week average` : tf === 'monthly' ? `${n}-month average` : `${n}-candle average`;
  const off = (id: string, f: string, set?: Record<string, string>, on = tf) => { const y = figure(S, k, id, f, set, on); return last !== null && Number.isFinite(y) ? last / (1 + y / 100) : NaN };
  const res = off('I64', 'n1'), sup = off('I64', 'n2'), xs: [string, number, Level['k']][] = [['52-week high', off('hi52', 'n1', { period: '52 weeks' }, DAY), 'edge'], ['Resistance', res, 'res'], [n0('200'), off('I01', 'n1', { period: '200' }), 's200'], [n0('20'), off('I01', 'n1', { period: '20' }), 's20'], [n0('50'), off('I01', 'n1', { period: '50' }), 's50'], ['Support', sup, 'sup'], ['52-week low', off('lo52', 'n1', { period: '52 weeks' }, DAY), 'edge']];
  const under = last !== null && sup > last * (1 + 1e-6), over = last !== null && res < last * (1 - 1e-6), rows: Level[] = xs.filter(y => Number.isFinite(y[1])).map(([n, v, kind]) => ({ n, v: Number(v.toPrecision(6)), off: last ? Number(((v / last - 1) * 100).toPrecision(5)) : null, k: kind, ...(kind === 'sup' && under || kind === 'res' && over ? { broken: 1 as const } : {}) }));
  if (last !== null) rows.push({ n: 'Last price', v: last, off: null, k: 'last' }); return rows.sort((a, b) => b.v - a.v || +(b.k === 'last') - +(a.k === 'last'));
}
function levels(S: Screener, x: One, on?: unknown, given?: TickerBars | string): Facts {
  const tf = candlesOf(on), C = CANDLES[tf], short = isShort(tf); if (short && !(tf in S.frames)) throw new Refused('over', `The prices of ${C.en} candles are not here. Leave over null for the day's.`);
  const { k, last } = x, rows = levelsOf(S, x, tf), of = (kind: Level['k']) => rows.find(l => l.k === kind), res = of('res')?.v ?? NaN, sup = of('sup')?.v ?? NaN, under = !!of('sup')?.broken, over = !!of('res')?.broken;
  const { chart, bare } = short && typeof given !== 'object' ? { chart: null, bare: given ?? 'its candles are being prepared.' } : chartOf(S, x, ([[res, 'h'], [sup, 'l']] as const).filter(y => Number.isFinite(y[0])), tf, given as TickerBars | undefined), atr = figure(S, k, 'I31', 'n1', undefined, tf), f = chart?.f.findLast(y => y !== null) ?? null, fd = f === null ? null : chart!.d[chart!.f.findLastIndex(y => y !== null)];
  const say = (id: boolean): string => {
    if (last === null) return id ? `${B(x.t)} belum punya harga.` : `${B(x.t)} has no price yet.`; const here = id ? `${x.idle ? 'harga terakhirnya' : 'harganya sekarang'} ${at(last, id)}` : x.idle ? `its last price was ${at(last, id)}` : `it is at ${at(last, id)} now`, of = (v: number) => `${B(at(v, id))} (${pc((v / last - 1) * 100, id, true)})`, R = Number.isFinite(res), P = Number.isFinite(sup);
    const out = !R && !P ? [id ? `${B(x.t)} belum punya support dan resistance: puncak dan dasar harganya belum cukup jelas.` : `${B(x.t)} has no support and resistance yet: its peaks and bottoms are not clear enough.`]
      : [under ? id ? `${x.t} ${B('sudah turun menembus support')} ${at(sup, id)}: ${here}.` : `${x.t} ${B('has fallen through its support')} at ${at(sup, id)}: ${here}.` : '', over ? id ? `${x.t} ${B('sudah naik melewati resistance')} ${at(res, id)}: ${here}.` : `${x.t} ${B('has risen past its resistance')} at ${at(res, id)}: ${here}.` : '',
        R && P && !under && !over ? id ? `Resistance ${x.t} di ${of(res)} dan support di ${of(sup)}.` : `The resistance of ${x.t} is at ${of(res)} and its support at ${of(sup)}.` : [R && !over && (id ? `Resistance ${under ? '' : `${x.t} `}di ${of(res)}.` : `${under ? 'Its resistance is' : `The resistance of ${x.t} is`} at ${of(res)}.`), P && !under && (id ? `Support ${over ? '' : `${x.t} `}di ${of(sup)}.` : `${over ? 'Its support is' : `The support of ${x.t} is`} at ${of(sup)}.`)].filter(Boolean).join(' ')];
    if (f && Math.abs(f) >= .05) out.push(id ? `Asing ${f < 0 ? 'jual' : 'beli'} bersih ${spoken(Math.abs(f), 'Rp B', id, false)} pada ${dayT(fd!, id, x.now)}.` : `Foreigners net ${f < 0 ? 'sold' : 'bought'} ${spoken(Math.abs(f), 'Rp B', id, false)} on ${dayT(fd!, false, x.now)}.`); const next = under ? rows.filter(l => l.v < last * (1 - 1e-6) && l.k !== 'sup').sort((a, b) => b.v - a.v)[0] : undefined; if (next) out.splice(1, 0, id ? `Level berikutnya di bawahnya: ${NAME(next.n)} di ${of(next.v)}.` : `The next level below it: its ${next.n} at ${of(next.v)}.`); const whole = out.filter(Boolean).join(' '); return old(x, id) + (tf === DAY ? whole : `${id ? `Di candle ${C.id}, ` : `On ${C.en} candles, `}${/^(Resistance|Support|The) /.test(whole) ? whole[0].toLowerCase() + whole.slice(1) : whole}`) };
  return { part: 'levels', ...head(x), candles: tf, flow: x.flow, says: { id: say(true), en: say(false) }, levels: rows, range: Number.isFinite(atr) && last !== null ? { rp: Number((last * atr / 100).toPrecision(5)), pct: Number(atr.toPrecision(4)) } : null, chart, ...(bare ? { bare } : {}),
    note: `Read on ${C.en} candles: one candle is ${C.one.en}. Support and resistance: the last bottom and the last peak, from EDGE’s Support / Resistance indicator. “From last” is how far the price has to move to get there. Levels of the past, not a price to buy, sell or stop at.${chart && tf === DAY ? later(x) : ''}`,
    next: { id: [`Trennya gimana di ${x.t}?`, tf === DAY ? `Kalau ${x.t} di candle 1 jam?` : `Kalau ${x.t} di candle harian?`, 'Saham lain yang dekat support'], en: [`How is the trend of ${x.t}?`, tf === DAY ? `And ${x.t} on 1-hour candles?` : `And ${x.t} on daily candles?`, 'Other stocks near their support'] } };
}

/* ---- what moved beside it ---- */
const median = (xs: number[]): number => { const y = [...xs].sort((a, b) => a - b), n = y.length; return n % 2 ? y[n >> 1] : (y[n / 2 - 1] + y[n / 2]) / 2 };
/** how the stocks of a list moved on the day of the market, those that did not trade on it left out */
function together(S: Screener, now: string | null, ks: number[], down: boolean) { const xs = ks.map(k => S.stock(k) as any).filter(r => r.chg_1d_pct !== null && r.chg_1d_pct !== undefined && (!now || !r.last_bar || r.last_bar === now)).map(r => r.chg_1d_pct as number); return xs.length ? { n: xs.length, mid: median(xs), with: xs.filter(v => moved(v) === (down ? -1 : 1)).length } : null }
function why(S: Screener, x: One): Facts {
  const me = S.stock(x.k) as any, M = S.table.file.meta as any, now = M.price as string | null, chg = x.chg, way = moved(chg), down = (chg ?? 0) < 0, all = Array.from({ length: S.n }, (_, k) => k), called = new Map<string, string>((M.lists ?? []).map((l: any) => [l.code, l.name]));
  const ihsg = ((): number | null => { const b = S.bars, d = x.day && b ? b.dayAt(x.day) : -1; if (!b || d < 1 || b.days[d] !== x.day) return null; const c = b.column(INDEX, 'c'), v = (c[d] / c[d - 1] - 1) * 100; return Number.isFinite(v) ? v : null })();
  const sec = me.sector && !x.idle ? together(S, now, all.filter(k => { const r = S.stock(k) as any; return r.sector === me.sector && (k === x.k || (r.adv20_idr ?? 0) >= ACTIVE) }), down) : null;
  // of several owner's groups the closest: the one with the fewest stocks, three at least
  const own = x.idle ? undefined : (me.groups ?? []).map((g: string) => ({ g, ks: all.filter(k => (S.stock(k).groups ?? []).includes(g)) })).filter((y: any) => y.ks.length > 2).sort((a: any, b: any) => a.ks.length - b.ks.length)[0], grp = own ? together(S, now, own.ks, down) : null, verb = down ? 'fell' : 'rose', small = (g: { n: number; with: number }) => way ? `${g.with} of ${g.n} ${verb}` : `${g.n} stocks`;
  const same: Beside[] = chg === null ? [] : ([{ n: x.t, small: '', v: chg, own: 1 }, ...(ihsg === null ? [] : [{ n: 'IHSG', small: '', v: ihsg }]), ...(sec && sec.n > 2 ? [{ n: me.sector, small: small(sec), v: sec.mid }] : []), ...(grp && grp.n > 2 ? [{ n: called.get(own!.g) ?? own!.g, small: small(grp), v: grp.mid }] : [])] as Beside[]).map(y => ({ ...y, v: Number(y.v.toPrecision(5)) }));
  const net = figure(S, x.k, 'fnet', 'n1', { window: '1 day' }) , row = figure(S, x.k, 'FL26', 'n1', { who: 'Foreign' }), vol = figure(S, x.k, 'vol_ratio', 'n1'), top = figure(S, x.k, 'FL24', 'n1', { top: 'Top 3', window: '1 day' }), pct = figure(S, x.k, 'FL11', 'n1', { window: '1 day' }), atr = figure(S, x.k, 'I31', 'n1');
  const late = !!(x.flow && x.day && x.flow !== x.day), of = late ? dayT(x.flow!, false, x.now) : '', streak = Math.abs(row), nth = (n: number) => `${n}${n % 100 > 10 && n % 100 < 14 ? 'th' : ['th', 'st', 'nd', 'rd'][n % 10] ?? 'th'}`, mine: Own[] = [];
  const flat = !Number.isFinite(net) || Math.abs(net) < 5e-5 /* under Rp 50 thousand; a net sale of Rp 3 million is one (ERRORS M1624) */; if (Number.isFinite(net)) mine.push({ n: 'Foreigners', ...(of ? { of } : {}), small: [of, streak > 1 && Math.sign(row) === Math.sign(net) ? `${nth(streak)} day of ${row < 0 ? 'selling' : 'buying'}` : ''].filter(Boolean).join(', '), text: flat ? 'Rp 0' : Math.abs(net) < .001 ? `${net < 0 ? MINUS : ''}Rp ${int(Math.abs(net) * 1e9)}` : rp(net * 1e9), word: flat ? 'None' : net < 0 ? 'Selling' : 'Buying', tone: flat ? 0 : net < 0 ? -2 : 2 });
  if (Number.isFinite(vol)) mine.push({ n: 'Volume', small: 'vs its 20-day average', text: `${num(vol, vol < 1 ? 2 : 1)}×`, word: vol > 1.5 ? 'Busy' : vol < .7 ? 'Quiet' : 'Usual', tone: 0 });
  if (Number.isFinite(top)) mine.push({ n: 'Top 3 brokers', ...(of ? { of } : {}), small: [of, 'net, of the value'].filter(Boolean).join(', '), text: `${signed(top)}%`, word: top > 6 ? 'Buying' : top < -6 ? 'Selling' : 'Balanced', tone: top > 6 ? 2 : top < -6 ? -2 : 0 });
  const wide = Number.isFinite(atr) && chg !== null && Math.abs(chg) > atr; if (Number.isFinite(atr)) mine.push({ n: 'Usual daily range', small: '', text: `${num(atr, 1)}%`, word: chg === null ? '' : wide ? 'More than it' : 'Within it', tone: 0 });
  const say = (id: boolean): string => {
    if (chg === null || !x.day) return id ? `${B(x.t)} belum punya perubahan harga.` : `${B(x.t)} has no price change yet.`; const d = dayT(x.day, id, x.now), go = (v: number) => moved(v) ? id ? `${v < 0 ? 'turun' : 'naik'} ${pc(v, id)}` : `${v < 0 ? 'fell' : 'rose'} ${pc(v, id)}` : id ? 'tetap' : 'did not move', far = ihsg !== null && moved(ihsg) && way && moved(ihsg) !== way;
    const first = `${tornT(x.t, x.torn, x.now, id)}${x.t} ${way ? go(chg).replace(/[\d.,]+%$/, m => B(m)) : B(go(chg))} ${id ? 'pada' : 'on'} ${d}${ihsg === null ? '' : far ? `, ${id ? 'padahal' : 'while'} IHSG ${go(ihsg)}` : `; IHSG ${go(ihsg)}`}.`, idle = x.idle ? id ? ` Itu hari terakhir sahamnya diperdagangkan, sebelum ${dayT(x.idle, id)}.` : ` That was the last day it traded, before ${dayT(x.idle)}.` : '';
    const stood = [Number.isFinite(net) && !flat && !late && (Math.abs(pct) >= 10 || streak >= 5) ? `${B(id ? `asing ${net < 0 ? 'jual' : 'beli'} bersih ${spoken(Math.abs(net), 'Rp B', id, false)}` : `foreigners net ${net < 0 ? 'sold' : 'bought'} ${spoken(Math.abs(net), 'Rp B', id, false)}`)}${streak > 1 && Math.sign(row) === Math.sign(net) ? id ? `, hari ke-${streak} berturut-turut` : `, the ${nth(streak)} day in a row` : ''}` : '',
      Number.isFinite(top) && !late && Math.abs(top) >= 20 ? id ? `3 broker ${top < 0 ? 'penjual' : 'pembeli'} terbesar unggul ${pc(top, id)} dari nilai transaksi` : `its 3 biggest ${top < 0 ? 'sellers' : 'buyers'} led by ${pc(top, id)} of the value traded` : '',
      vol > 1.5 ? id ? `volumenya ${comma(num(vol, 1))}× biasanya` : `its volume was ${num(vol, 1)}× the usual` : '', sec && way && sec.n > 4 && sec.with >= .7 * sec.n ? id ? `${sec.with} dari ${sec.n} saham sektornya ikut ${down ? 'turun' : 'naik'}` : `${sec.with} of ${sec.n} stocks of its sector ${verb} too` : '',
      grp && way && grp.with >= .7 * grp.n ? id ? `${grp.with} dari ${grp.n} saham grupnya ikut ${down ? 'turun' : 'naik'}` : `${grp.with} of ${grp.n} stocks of its group ${verb} too` : '', wide ? id ? 'geraknya lebih besar daripada biasanya' : 'it moved more than on a usual day' : ''].filter(Boolean).slice(0, 3);
    const what = !way ? '' : stood.length ? id ? ` Yang menonjol hari itu: ${run(stood, id)}.` : ` What stood out that day: ${run(stood, id)}.` : id ? ' Tidak ada yang menonjol di data hari itu.' : ' Nothing stood out in the data of that day.', wait = late ? id ? ` Data broker baru sampai ${dayT(x.flow!, id, x.now)}.` : ` Broker data goes to ${dayT(x.flow!, false, x.now)} only.` : '';
    return first + idle + what + wait + (id ? ' Beritanya tidak ada di data EDGE, jadi penyebabnya tidak bisa dipastikan.' : ' News is not in EDGE’s data, so the cause cannot be told.') };
  const sells = Number.isFinite(row) && row <= -5, buys = row >= 5; return { part: 'why', ...head(x), flow: x.flow, says: { id: say(true), en: say(false) }, same, own: mine, note: `${same.length > 2 ? 'Sector and group: the middle stock’s change' : ''}${same.some(y => y.n === me.sector) ? ', of the sector’s stocks trading Rp 1B a day or more. ' : same.length > 2 ? '. ' : ''}What moved on the same day, not why it moved.`, next: { id: [`Trennya gimana di ${x.t}?`, `Siapa yang paling banyak beli dan jual ${x.t}?`, ...(sells ? ['Saham lain yang dijual asing 5 hari berturut-turut'] : buys ? ['Saham lain yang dibeli asing 5 hari berturut-turut'] : [])], en: [`How is the trend of ${x.t}?`, `Who bought and sold ${x.t} most?`, ...(sells ? ['Other stocks foreigners sold 5 days in a row'] : buys ? ['Other stocks foreigners bought 5 days in a row'] : [])] } };
}

/* ---- six sides on one scale ---- */
const SIX = ['foreign', 'brokers', 'momentum', 'trend', 'volume', 'position'];
function sides(S: Screener, x: One): Facts {
  const { k } = x, there = SIX.filter(t => S.made1.get(t)!.every(m => !m.needed || m.cs.some(c => S.has(c.i)))), F = (id: string, f: string, set?: Record<string, string>) => figure(S, k, id, f, set), pct = (v: number) => `${signed(v)}%`, all = (...xs: [number, string][]) => xs.filter(y => Number.isFinite(y[0])).map(y => y[1]).join(', ');
  const text: Record<string, () => string> = { foreign: () => { const v = F('fnet', 'n1', { window: '5 days' }); return all([v, `${rp(v * 1e9)} in 5 days`]) }, brokers: () => { const v = F('FL24', 'n1', { top: 'Top 3', window: '10 days' }); return all([v, `Top 3 ${v < 0 ? 'sellers' : 'buyers'} ahead by ${num(Math.abs(v), 1)}%`]) }, momentum: () => { const a = F('I17', 'n1', { period: '21' }), r = F('I13', 'n1', { period: '14' }); return all([a, `${pct(a)} in 21 days`], [r, `RSI ${int(r)}`]) },
    trend: () => { const a = F('I01', 'n1', { period: '50' }), b = F('I01', 'n1', { period: '200' }); return all([a, `${pct(a)} vs 50-day`], [b, `${pct(b)} vs 200-day`]) }, volume: () => { const v = F('vol_ratio', 'n1'); return all([v, `${num(v, 2)}× its average`]) }, position: () => { const v = F('hi52', 'n1', { period: '52 weeks' }); return all([v, `${pct(v)} from 52-week high`]) } };
  const rows = readings(S, S.made1, there.map(t => ({ t }))).map((r): Side & { t: string } => { const l = r.level[k], L = l < 0 ? null : r.T.levels[l]; return { t: r.t, n: r.T.n, at: L ? L[2] + 2 : null, word: L ? L[0] : 'Too little data', tone: (L ? L[2] : 0) as Tone, text: text[r.t]() } }).sort((a, b) => (a.at ?? 9) - (b.at ?? 9)), known = rows.filter(r => r.at !== null), weak = known.filter(r => r.at! < 2), good = known.filter(r => r.at! > 2).reverse(), mid = known.length - weak.length - good.length;
  const say = (id: boolean): string => { const names = (xs: typeof rows) => ` (${and(xs.map(r => (id ? TOPICS[r.t].id : r.n).toLowerCase()), id).replace(', dan ', ' dan ')})`, own = id ? 'Keputusan beli atau jual tetap di Anda; EDGE tidak memberi rekomendasi.' : 'Whether to buy or sell is yours to decide; EDGE gives no advice.'; if (!known.length) return `${own} ${id ? `Data ${x.t} belum cukup untuk dibaca.` : `There is too little data on ${x.t} to read.`}`;
    const parts = [weak.length ? `${B(id ? `${weak.length} lemah` : `${weak.length} ${weak.length > 1 ? 'are' : 'is'} weak`)}${names(weak)}` : '', mid ? id ? `${mid} di tengah` : `${mid} in between` : '', good.length ? `${B(id ? `${good.length} baik` : `${good.length} ${good.length > 1 ? 'are' : 'is'} good`)}${names(good)}` : ''].filter(Boolean); return `${old(x, id)}${own} ${id ? `Dari ${known.length} sisi ${x.t} yang dibaca, ` : `Of ${known.length} sides of ${x.t}, `}${parts.join(', ')}${!good.length ? id ? '; belum ada yang baik' : '; none is good' : !weak.length ? id ? '; tidak ada yang lemah' : '; none is weak' : ''}.` };
  return { part: 'sides', ...head(x), flow: x.flow, says: { id: say(true), en: say(false) }, sides: rows.map(({ t: _, ...r }) => r), note: `The same readings for every stock, from the Screener’s topics. Not in the data: news, profits, valuation.${later(x)}`, next: { id: [`Support dan resistance ${x.t} di berapa?`, `Trennya gimana di ${x.t}?`], en: [`Where are the support and resistance of ${x.t}?`, `How is the trend of ${x.t}?`] } };
}

/* ---- who bought and sold it most ---- */
/** "10" broker days, or two days; the usual where nothing is said */
export function stretch(over: unknown, S: Screener): Range {
  const W = S.flows, no = (m: string): never => { throw new Refused('over', m) }; if (!W) no('The broker data by the day is being prepared here. Ask again in a few minutes.'); const w = String(over ?? '').trim(), two = /^(\d{4}-\d\d-\d\d)\s*\.\.\s*(\d{4}-\d\d-\d\d)$/.exec(w);
  if (two) return W!.range(two[1], two[2]) ?? no(`There is no broker data from ${two[1]} to ${two[2]}: it runs from ${W!.first} to ${W!.last}. Take days in it.`); const n = w ? Number(w) : USUAL_DAYS; if (!Number.isInteger(n) || n < 1 || n > MOST_DAYS) no(`over is ${JSON.stringify(over)?.slice(0, 40)}. Write how many trading days, 1 to ${MOST_DAYS} ("10"), or two days ("2026-12-01..2026-12-23").`); return W!.ending(0, n) ?? no(`The broker data starts on ${W!.first}: there are not ${n} days of it. Take fewer.`);
}
/** "a..b,c..d": several periods, those of the answer above ("broker yang paling banyak beli di periode2 itu"; ERRORS M1978). What the broker data has of them, and how many it has nothing of */
export const SPANS = ',', MOST_SPANS = 60; const isSpans = (over: unknown): boolean => String(over ?? '').includes(SPANS);
export function stretches(over: unknown, S: Screener): { rs: Range[]; gone: number } {
  if (!isSpans(over)) return { rs: [stretch(over, S)], gone: 0 }; const xs = String(over).split(SPANS).map(x => x.trim()).filter(Boolean); if (xs.length > MOST_SPANS || !xs.every(x => /^\d{4}-\d\d-\d\d\.\.\d{4}-\d\d-\d\d$/.test(x))) throw new Refused('over', `Write 1 to ${MOST_SPANS} periods, each as two days: "2026-01-05..2026-01-20,2026-03-02..2026-03-13".`);
  const first = S.flows?.first ?? '', rs = xs.flatMap(x => { const [a, b] = x.split('..'); if (S.flows && (b < first || a > S.flows.last)) return []; return [stretch(`${a < first ? first : a}..${b}`, S)] }); if (!rs.length) throw new Refused('over', `The broker data runs from ${first} to ${S.flows?.last}, and none of these periods is in it.`); return { rs, gone: xs.length - rs.length };
}
function brokers(S: Screener, x: One, over: unknown): Facts {
  const { rs, gone } = stretches(over, S), many = isSpans(over), W = S.flows!, r: Range = many ? { from: rs.map(y => y.from).sort()[0], to: rs.map(y => y.to).sort().at(-1)!, sessions: rs.reduce((s, y) => s + y.sessions, 0) } : rs[0], names = brokersOf(S), each = rs.map(y => W.brokers(x.t, y)), added = () => { const m = new Map<string, number>(); for (const ys of each) for (const y of ys) m.set(y.c, (m.get(y.c) ?? 0) + y.v); return [...m].map(([c, v]) => ({ c, v })) }, all = (many ? added() : each[0]).filter(y => Math.abs(y.v) >= 1e4).sort((a, b) => b.v - a.v), side = (xs: typeof all): Traded[] => xs.slice(0, MOST_BROKERS).map(y => ({ c: y.c, n: (names.get(y.c) ?? '').replace(/( and)? Sekuritas$/, ''), v: Number((y.v / 1e9).toPrecision(6)) })), up = all.filter(y => y.v > 0), dn = all.filter(y => y.v < 0).reverse(), buy = side(up), sell = side(dn), bought = up.reduce((s, y) => s + y.v, 0) / 1e9, n = r.sessions;
  const inEach = (id: boolean) => !many || rs.length < 2 || rs.length > 6 ? '' : ` ${id ? 'Per periode' : 'In each'}: ${rs.map((y, k) => { const top = each[k].filter(z => z.v > 0).sort((a, b) => b.v - a.v)[0]; return `${dayT(y.from, id)} – ${dayT(y.to, id)} ${top ? `${B(top.c)} ${spoken(top.v / 1e9, 'Rp B', id, false)}` : id ? 'tidak ada' : 'none'}` }).join('; ')}.`, none = (id: boolean) => !gone ? '' : id ? ` ${gone} periode lain sebelum data broker dimulai (${dayT(W.first, true)}), jadi tidak ikut dihitung.` : ` ${gone} other ${gone === 1 ? 'period is' : 'periods are'} from before the broker data starts (${dayT(W.first)}) and not counted.`;
  const say = (id: boolean): string => { const when = many ? id ? `Di ${rs.length} periode itu (${n} hari bursa)` : `Over those ${rs.length} periods (${n} trading days)` : String(over ?? '').includes('..') ? id ? `Dari ${dayT(r.from, id)} sampai ${dayT(r.to, id)}` : `From ${dayT(r.from)} to ${dayT(r.to)}` : n === 1 ? id ? `Pada ${dayT(r.to, id)}` : `On ${dayT(r.to)}` : id ? `Dalam ${n} hari terakhir sampai ${dayT(r.to, id)}` : `Over the ${n} trading days to ${dayT(r.to)}`, who = (y: Traded) => `${esc(names.get(y.c) || 'broker')} (${y.c})`, sum = (y: Traded) => spoken(Math.abs(y.v), 'Rp B', id, false);
    if (!buy.length && !sell.length) return id ? `${when} tidak ada transaksi ${B(x.t)} di pasar reguler.` : `${when} ${B(x.t)} was not traded in the regular market.`; const share = buy.length && bought ? buy[0].v / bought * 100 : 0;
    return `${when} ${buy.length ? id ? `yang paling banyak mengumpulkan ${x.t} adalah ${B(who(buy[0]))}: beli bersih ${B(sum(buy[0]))}, ${Math.round(share)}% dari semua pembelian bersih.` : `${B(who(buy[0]))} bought the most ${x.t}: net ${B(sum(buy[0]))}, ${Math.round(share)}% of all net buying.` : ''}${sell.length ? id ? ` Yang paling banyak menjual: ${who(sell[0])}, ${sum(sell[0])}.` : ` The most was sold by ${who(sell[0])}, ${sum(sell[0])}.` : ''}${inEach(id)}${none(id)}` };
  return { part: 'brokers', ...head(x), flow: r.to, says: { id: say(true), en: say(false) }, brokers: { days: n, from: r.from, to: r.to, ...(many ? { spans: rs.map(y => [y.from, y.to] as [string, string]) } : {}), buy, sell, buyers: up.length, of: all.length }, note: `Net buying in the regular market, ${MOST_BROKERS} brokers a side at most. Broker data to ${dayT(W.last)}. A broker trades for its clients: it does not say who they are.`,
    next: { id: [n === 5 ? 'Kalau 20 hari?' : 'Kalau 5 hari?', ...(buy.length ? [`${buy[0].c} beli saham apa lagi?`] : []), `Asing gimana di ${x.t}?`], en: [n === 5 ? 'And over 20 days?' : 'And over 5 days?', ...(buy.length ? [`What else did ${buy[0].c} buy?`] : []), `What do foreigners do in ${x.t}?`] } };
}

/** one part of one stock; `over` is for its brokers alone */
export function factsOf(S: Screener, t: string, part: Exclude<Part, 'all' | 'patterns'>, over?: unknown, /** of candles shorter than a day: them, or why they are not there */ given?: TickerBars | string): Facts { const x = oneOf(S, t); return part === 'levels' ? levels(S, x, over, given) : part === 'why' ? why(S, x) : part === 'sides' ? sides(S, x) : brokers(S, x, over) }
/** What a card was worked out from, when it is asked about afterwards ("itu timeframe berapa?"): the program's own words, so no model tells what it does not know */
export function readFrom(S: Screener, t: string, part: Part, over: string | undefined, id: boolean): { n: string; text: string } {
  const x = oneOf(S, t), day = x.day ? dayT(x.day, id) : '', flow = x.flow ? dayT(x.flow, id) : '', C = CANDLES[part === 'levels' ? candlesOf(over) : DAY], one = id ? `Timeframe-nya ${C.id}: satu candle adalah ${C.one.id}${day ? `, sampai ${day}` : ''}.` : `It is read on ${C.en} candles: one candle is ${C.one.en}${day ? `, to ${day}` : ''}.`;
  if (part === 'levels') return { n: `Price levels, ${x.t}`, text: id ? `${one} Support dan resistance adalah dasar dan puncak terakhir di candle itu, dan garis rata-ratanya dari 20, 50 dan 200 candle. Harga tertinggi dan terendah 52 minggu selalu dari candle harian. Level ini juga bisa dibaca di candle 15 menit, 1 jam, 4 jam, harian, mingguan atau bulanan: sebut saja timeframe-nya.` : `${one} Support and resistance are the last bottom and the last peak on those candles, and the averages are of 20, 50 and 200 of them. The 52-week high and low are always of daily candles. These levels can be read on 15-minute, 1-hour, 4-hour, daily, weekly or monthly candles: just name the timeframe.` };
  if (part === 'why') return { n: `What moved with ${x.t}`, text: id ? `${one} Yang dibandingkan adalah hari bursa terbarunya: IHSG, sektor dan grupnya di hari yang sama, volume terhadap rata-rata 20 hari, dan data broker sampai ${flow}.` : `${one} It compares its newest trading day: IHSG, its sector and its group on that same day, its volume with the 20-day average, and broker data to ${flow}.` };
  if (part === 'sides') return { n: `Both sides of ${x.t}`, text: id ? `${one} Enam sisinya memakai angka topik yang sama dengan pertanyaan seperti "trennya gimana?", dan data broker sampai ${flow}.` : `${one} Its six sides use the figures of the same topics as a question like "how is its trend?", and broker data to ${flow}.` };
  if (part === 'patterns') { const as = Object.entries(S.scans).map(([tf, y]) => `${CANDLES[tf]?.[id ? 'id' : 'en'] ?? tf} ${id ? 'sampai' : 'to'} ${dayT(y.as_of.slice(0, 10), id)}`).join(', '); return { n: `Chart patterns of ${x.t}`, text: id ? `Ini pola yang ditemukan Pattern Scan di pemindaian terbarunya, per candle: ${as}. Pola yang belum breakout, sudah breakout atau masih terbentuk ditampilkan; yang sudah mencapai target tidak.` : `These are the patterns Pattern Scan found in its newest scan, by candle: ${as}. Those before their breakout, past it or still forming are shown; those that reached their target are not.` } }
  if (part === 'brokers' && isSpans(over)) { const { rs } = stretches(over, S); return { n: `Top brokers of ${x.t}`, text: id ? `Ini jumlah beli dikurangi jual tiap broker di pasar reguler selama ${rs.length} periode: ${rs.map(r => `${dayT(r.from, id)} sampai ${dayT(r.to, id)}`).join('; ')}. Tidak ada candle yang dipakai.` : `It is what each broker bought less what it sold in the regular market over ${rs.length} periods: ${rs.map(r => `${dayT(r.from)} to ${dayT(r.to)}`).join('; ')}. No candles are used.` } }
  if (part === 'brokers') { const r = stretch(over, S); return { n: `Top brokers of ${x.t}`, text: id ? `Ini jumlah beli dikurangi jual tiap broker di pasar reguler selama ${r.sessions} hari bursa, dari ${dayT(r.from, id)} sampai ${dayT(r.to, id)}. Tidak ada candle yang dipakai.` : `It is what each broker bought less what it sold in the regular market over ${r.sessions} trading days, from ${dayT(r.from)} to ${dayT(r.to)}. No candles are used.` } }
  return { n: x.t, text: id ? `Semua filter, preset, daftar Radar dan pola chart dilihat untuk ${x.t}. Harganya sampai ${day} dan data brokernya sampai ${flow}; pola chart menyebut timeframe-nya sendiri.` : `Every filter, preset, Radar list and chart pattern was looked through for ${x.t}. Its prices go to ${day} and its broker data to ${flow}; a chart pattern names its own timeframe.` };
}
