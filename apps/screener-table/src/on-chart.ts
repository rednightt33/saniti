/* A question asked over a chart: the Terminal's chat is this same AI Screener, asked from the chart of one stock (EXEC UD1034; the user 2026-12-29: "Kalau lewat page terminal berarti tinggal mengambil ticker yang saat itu ada. Itu di
   display"). What the page sends as `on` is the stock in its field, the candles its chart stands on and the days picked on it. The stock is the one asked about unless the question names another or asks which stocks; the program holds that
   where the model leaves the stock out, and says it to the model in a line before the question, so the text it always reads stays the same for both pages (and is paid for once).

   The days on which something held are told by the page over its whole chart, from the candles it has already ("yang cepat dan efisien"): `readOf` gives it the series and the numbers to read them by, the same the figures of the service come from. */
import { onDays } from './after.ts';
import type { OnDays, SeriesDef } from './calc.ts';
import { CANDLES } from './facts.ts';
import { settingsOf, type Shown } from './alike-now.ts';
import { DAY } from './keys.ts';
import { framed, seriesOf } from './panes.ts';
import { Refused, type Ask, type Cond, type Screener } from './screen.ts';
import { partsOf, ranks } from '../../edge-bff/shared/screen-parts.ts';

export interface On { /** the stock in the field */ t: string; /** the candles of its chart, by the names the levels are asked by; what is not there is said with the day's */ tf: string; /** the days picked on it */ from?: string; to?: string; /** the indicators shown on it, with their settings there: what "like this" is told by */ shown?: Shown[] }
const DATE = /^\d{4}-\d\d-\d\d$/, real = (d: unknown): d is string => typeof d === 'string' && DATE.test(d) && !Number.isNaN(Date.parse(`${d}T00:00:00Z`)) && new Date(`${d}T00:00:00Z`).toISOString().slice(0, 10) === d;
/** `on` of a request, or undefined where it was asked over no chart */
export function onOf(x: any, S: Screener): On | undefined {
  if (x === undefined || x === null) return undefined; const no = (f: string, m: string): never => { throw new Refused(`on${f}`, m) }, SEND = 'Send on as {"t":"BBCA","tf":"daily"}, with "from" and "to" ("2026-12-01") where days were picked, or leave it out.';
  if (typeof x !== 'object' || Array.isArray(x)) no('', SEND); const t = String(x.t ?? '').trim().toUpperCase(); if (S.at(t) < 0) no('.t', `There is no stock ${JSON.stringify(x.t)?.slice(0, 20)} here. ${SEND}`); if (typeof x.tf !== 'string' || !x.tf || x.tf.length > 10) no('.tf', `tf is ${JSON.stringify(x.tf)?.slice(0, 20)}. Send the candles of the chart: ${Object.keys(CANDLES).map(k => `"${k}"`).join(', ')}.`);
  const shown = x.shown === undefined ? {} : { shown: Array.isArray(x.shown) && x.shown.length <= 60 && x.shown.every((y: any) => y && typeof y.id === 'string' && y.id.length <= 20 && y.params && typeof y.params === 'object' && !Array.isArray(y.params)) ? x.shown.map((y: any) => ({ id: y.id, params: y.params })) as Shown[] : no('.shown', 'shown is the indicators on the chart: [{"id":"I13","params":{"length":14}}], or leave it out.') };
  if (x.from == null && x.to == null) return { t, tf: x.tf, ...shown }; for (const k of ['from', 'to'] as const) if (!real(x[k])) no(`.${k}`, `${k} is ${JSON.stringify(x[k])?.slice(0, 20)}. Send both days as "2026-12-01", or neither.`); if (x.from > x.to) no('.to', `to (${x.to}) is before from (${x.from}). Send the earlier day as from.`); return { t, tf: x.tf, from: x.from, to: x.to, ...shown };
}
/** what the model is told of it, right before the question */
export function toldOn(o: On, S: Screener): string {
  const C = CANDLES[o.tf], other = C && o.tf !== DAY;
  return `[Asked over the chart of ${o.t} (${S.name(o.t)})${C ? `, ${C.en} candles` : ''}. Where the question names no stock and does not ask which stocks, it is about ${o.t}: write stock "${o.t}", or only ["${o.t}"], whatever stock the answers above were of. "gambar", "tarik garis" (draw) support or resistance is answer "stock", part "levels"; "tandai", "mark" the days or candles on which something held is answer "days", which here takes filters of every kind (number, line, signal) and reaches over the whole chart. The page draws both.${other ? ` A figure that has ${o.tf} is read with tf "${o.tf}" unless the question names other candles; days stay daily.` : ''}${o.from ? ` The person picked ${o.from} to ${o.to} on the chart: "di sini", "here", "periode ini", and a question that names no time, are of those days. Brokers: over "${o.from}..${o.to}"; a figure that takes dates: "${o.from}..${o.to}".` : ''} When else it was like ${o.from ? 'these days' : 'now'} ("cari kondisi serupa seperti ini", "kapan lagi begini", "pernah kayak gini nggak") is answer "days", stock "${o.t}", conditions [], like {"stock":"${o.t}","figures":[],"count":10}; only which stocks look so now ("saham apa yang sekarang seperti ini") is answer "screen" with that same like. figures stays []: the program compares by the indicators shown on the chart, never by others. Right: "figures":[]; only where the question names one of them ("serupa dari RSI-nya") that one stands in it.]\n`;
}
/** a question that asks for stocks, or names a part of the market: what stands on the chart is not what it is about */
const MANY = /\b(?:saham|stocks?|emiten|tickers?|sektor\w*|sectors?|industri|industry|industries|market|pasar|bursa|ihsg|jci|lq45|idx\w*|indeks|index|mana (?:aja|saja)|apa (?:aja|saja)|carik?an?|cari|find|filter|screen\w*|list|daftar|semua|all|top|peringkat\w*|ranking|rank|radar|konglo\w*|grup|group|bank|banks|banking|perbankan)\b/i;
export const asksMany = (q: string): boolean => MANY.test(q);
/** A list of the whole market for a question that names no stock and asks for none, over the chart of one. Asked for once: a second answer without it stands, for the words may mean something else */
export function overChart(o: On, q: string, a: Ask, goesOn: boolean): Refused | null {
  if (asksMany(q) || goesOn || a.uni.only.length || a.uni.sec.length || a.uni.ind.length || a.uni.idx.length || a.uni.grp.length || a.like?.t || Object.keys(a.uni.radar).length) return null;
  return new Refused('stocks.only', `The question names no stock and does not ask which ones, and it was asked over the chart of ${o.t}: right is only ["${o.t}"] (or answer "stock" or "days" with stock "${o.t}"), wrong is only [], which lists the whole market. Where the question does ask for stocks of the market, write the same answer again.`);
}

/** a condition as the page reads it on the candles of its chart */
export interface ReadCond { id: string; def: SeriesDef; br: string; how: OnDays; /** within how many of its newest candles, where the question named a time */ back?: number; with?: { def: SeriesDef; br: string } }
export interface DaysRead { /** the candles they are read on: the chart's own, or the day's where one of them has no others (what brokers did) */ tf: string; conds: ReadCond[]; logic: Ask['logic']; need: number; /** which conditions are one part: joined, they hold together */ parts: number[][]; /** the class of each broker, for the figures of a class */ classes: Record<string, string> }
/** what happens on one candle: a signal, or a figure or a line that crosses. Its day is that one; "within 20" of it says how far back to look, and is no reason to mark the nineteen after it (ERRORS M1701) */
const event = (how: OnDays): boolean => how.kind === 'signal' || how.op[0] === 'x';
/** the conditions of a form about days as they are asked over a chart: an event without a time is looked for on all of it, where a screen looks back so many candles */
export const everTime = <T extends { op: string; within: number | null }>(xs: readonly T[] | undefined): T[] => (xs ?? []).map(c => c.within === null && (c.op === 'is' || c.op === 'is_not' || c.op.startsWith('crosses')) ? { ...c, within: 1 } : c);
/** and told so: without the "today" that one candle is called in a screen */
export const saidOver = (text: string): string => text.replace(/, (?:today|on the last candle)$/, '').replace(/: not (?:today|on the last candle)$/, ': not that day');
/** The conditions of an answer about days, for the page to read over its chart; null where one of them has no days on a chart (a pattern, a place among stocks, two days) */
export function readOf(S: Screener, a: Ask, tf: string): DaysRead | null {
  const all = a.conds.map(c => S.asChange(c)), no = (c: Cond) => c.tf !== DAY || !!c.past || !!c.place || ranks(c) || !!c.avg || !!c.ref || c.after !== undefined || !!c.dates || !!c.br?.includes('+'); if (!all.length || all.some(c => no(c) || c.with && no(S.asChange(c.with.c)))) return null;
  const on = (t: string): ReadCond[] | null => { const of = (c: Cond) => { const d = seriesOf(S, c), def = d && t !== DAY ? d.group === 'tech' ? framed(S, d, t) : undefined : d; return def ? { def, br: c.br } : null }, xs = all.map((c): ReadCond | null => { const x = of(c), y = c.with ? of(S.asChange(c.with.c)) : null; if (!x || c.with && !y) return null; const { w, ...how } = onDays(S, c), far = event(how) ? c.n : w ?? 1, held = c.times ? { how: { ...how, w } /* so many of so many: a day is the last of them */ } : { how: { ...how, n: 1 }, ...(far > 1 ? { back: far } : {}) }; return { id: c.id, ...x, ...held, ...(y ? { with: y } : {}) } }); return xs.every(x => x !== null) ? xs : null };
  const own = tf in CANDLES && tf !== DAY ? on(tf) : null, conds = own ?? on(DAY); return conds && { tf: own ? tf : DAY, conds, logic: a.logic, need: a.need, parts: partsOf(all), classes: S.classes() };
}

/** A length the person does not name is the one of the chart: "net ratio di atas 10%" over a pane that says "Net Ratio (1D)" is of one day, where a screen takes the catalog's usual five (ERRORS M1702). The model writes only what differs from the usual, so a
    usual length whose number stands in the conversation was named and stays; so does an indicator that stands on the chart more than once, and a pair of lines */
export function asShown<T extends { i: string; set?: string[]; second?: string | null }>(x: T, shown: readonly Shown[], S: Screener, words: string): T {
  const own = shown.filter(y => y.id === x?.i); if (own.length !== 1 || x.second) return x; const i = S.ind(x.i), { p } = settingsOf(i, own[0].params), set = x.set ?? [], n = (t: string) => /\d+/.exec(t)?.[0] ?? '';
  const more = i.p.filter((q: any) => p[q.k] !== undefined && p[q.k] !== q.d && q.o.every((o: any) => n(o.t) && Object.values(o.s).every(v => typeof v === 'number')) && !set.some(y => String(y).split('=')[0].trim() === q.k) && !new RegExp(`(?<![\\d.,])${n(q.o[q.d].t)}(?![\\d.,]*\\d|\\s*(?:%|persen|percent))`).test(words)).map((q: any) => `${q.k}=${q.o[p[q.k]].t}`);
  return more.length ? { ...x, set: [...set, ...more] } : x;
}

/** "When else was it like this", or which stocks look so now: over a chart, with no figure named, or with days picked on it; null where the form asks something else */
export interface Likened { /** which: other times of the stock, or other stocks */ of: 'days' | 'stocks'; /** the indicators the question names, by their ids */ ids: string[]; /** candles after each period; none said: five */ after?: number }
const AFTER = /(\d{1,3})\s*(?:hari|candle|bar|days?|candles?|bars?)\s*(?:kemudian|berikutnya|sesudah\w*|setelah\w*|later|after)/i;
export function likened(o: On, q: string, said: { answer: string; like?: { figures?: readonly { i?: string }[] } | null }, timed: boolean): Likened | null {
  if (!said.like || said.answer !== 'days' && said.answer !== 'screen') return null; const ids = [...new Set((said.like.figures ?? []).map(f => String(f?.i ?? '')).filter(Boolean))]; if (ids.length && said.answer === 'screen' && (!o.from || timed)) return null /* like a stock as it is today, by figures of its own */;
  const n = Number(AFTER.exec(q)?.[1]); return { of: said.answer === 'days' ? 'days' : 'stocks', ids, ...(n >= 1 && n <= 250 ? { after: n } : {}) };
}
