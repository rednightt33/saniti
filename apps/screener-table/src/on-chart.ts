/* A question asked over a chart: the Terminal's chat is this same AI Screener, asked from the chart of one stock (EXEC UD1034; the user 2026-12-29: "Kalau lewat page terminal berarti tinggal mengambil ticker yang saat itu ada. Itu di
   display"). What the page sends as `on` is the stock in its field, the candles its chart stands on and the days picked on it. The stock is the one asked about unless the question names another or asks which stocks; the program holds that
   where the model leaves the stock out, and says it to the model in a line before the question, so the text it always reads stays the same for both pages (and is paid for once).

   The days on which something held are told by the page over its whole chart, from the candles it has already ("yang cepat dan efisien"): `readOf` gives it the series and the numbers to read them by, the same the figures of the service come from. */
import { inDigits } from './said-in.ts';
import { heldIn, onDays } from './after.ts';
import type { OnDays, SeriesDef } from './calc.ts';
import { CANDLES } from './facts.ts';
import { settingsOf, type Shown } from './alike-now.ts';
import FLOW from '../../edge-bff/terminal/src/data/flowRegistry.json' with { type: 'json' };
import type { SaidTest } from './chat.ts';
import { askedFor, nearestOf, numberOf, wordOf, type Exact } from './exact.ts';
import { DAY, unitOf, type Filter } from './keys.ts';
import { framed, seriesOf } from './panes.ts';
import { STATE_RULE, howOf, nameOf, paramsOf, readState, sayState, wordsOf, type Marked, type Read1, type Words } from './marks.ts';
import { Refused, scaleOf, type Ask, type Cond, type Screener } from './screen.ts';
import { defaultsOf, drawnAs, unitDrawn } from './states.ts';
import { partsOf, ranks } from '../../edge-bff/shared/screen-parts.ts';

export interface On { /** the stock in the field */ t: string; /** the candles of its chart, by the names the levels are asked by; what is not there is said with the day's */ tf: string; /** the days picked on it */ from?: string; to?: string; /** the indicators shown on it, with their settings there: what "like this" is told by */ shown?: Shown[]; /** the other charts beside it, each with the indicators shown on it: where the one in front has an indicator not, theirs is taken for a list of stocks */ others?: { t: string; shown: Shown[] }[]; /** the period of the last marks that is looked at, and its side; `all`: every one of them, the oldest first */ mark?: { from: string; to: string; s: -1 | 0 | 1; all?: [from: string, to: string, s: -1 | 0 | 1][] } }
const DATE = /^\d{4}-\d\d-\d\d$/, real = (d: unknown): d is string => typeof d === 'string' && DATE.test(d) && !Number.isNaN(Date.parse(`${d}T00:00:00Z`)) && new Date(`${d}T00:00:00Z`).toISOString().slice(0, 10) === d;
/** `on` of a request, or undefined where it was asked over no chart */
export function onOf(x: any, S: Screener): On | undefined {
  if (x === undefined || x === null) return undefined; const no = (f: string, m: string): never => { throw new Refused(`on${f}`, m) }, SEND = 'Send on as {"t":"BBCA","tf":"daily"}, with "from" and "to" ("2026-12-01") where days were picked, or leave it out.';
  if (typeof x !== 'object' || Array.isArray(x)) no('', SEND); const t = String(x.t ?? '').trim().toUpperCase(); if (S.at(t) < 0) no('.t', `There is no stock ${JSON.stringify(x.t)?.slice(0, 20)} here. ${SEND}`); if (typeof x.tf !== 'string' || !x.tf || x.tf.length > 10) no('.tf', `tf is ${JSON.stringify(x.tf)?.slice(0, 20)}. Send the candles of the chart: ${Object.keys(CANDLES).map(k => `"${k}"`).join(', ')}.`);
  const shown = x.shown === undefined ? {} : { shown: Array.isArray(x.shown) && x.shown.length <= 60 && x.shown.every((y: any) => y && typeof y.id === 'string' && y.id.length <= 20 && y.params && typeof y.params === 'object' && !Array.isArray(y.params)) ? x.shown.map((y: any) => ({ id: y.id, params: y.params })) as Shown[] : no('.shown', 'shown is the indicators on the chart: [{"id":"I13","params":{"length":14}}], or leave it out.') };
  const others = x.others === undefined ? {} : { others: Array.isArray(x.others) && x.others.length <= 8 && x.others.every((o: any) => o && typeof o.t === 'string' && o.t.length <= 40 && Array.isArray(o.shown) && o.shown.length <= 60 && o.shown.every((y: any) => y && typeof y.id === 'string' && y.id.length <= 20 && y.params && typeof y.params === 'object' && !Array.isArray(y.params))) ? x.others.map((o: any) => ({ t: o.t, shown: o.shown.map((y: any) => ({ id: y.id, params: y.params })) })) as On['others'] : no('.others', 'others is the other charts beside this one: [{"t":"BMRI","shown":[{"id":"I13","params":{"length":10}}]}], or leave it out.') };
  const m = x.mark, mark = m == null ? {} : { mark: typeof m === 'object' && real(m.from) && real(m.to) && m.from <= m.to && [-1, 0, 1].includes(m.s) && (m.all === undefined || Array.isArray(m.all) && m.all.length <= 400 && m.all.every((y: any) => Array.isArray(y) && real(y[0]) && real(y[1]) && [-1, 0, 1].includes(y[2]))) ? { from: m.from, to: m.to, s: m.s, ...(m.all ? { all: m.all.map((y: any) => [y[0], y[1], y[2]]) } : {}) } : no('.mark', 'mark is the period of the marks that is looked at: {"from":"2026-01-05","to":"2026-01-08","s":1}, or leave it out.') };
  if (x.from == null && x.to == null) return { t, tf: x.tf, ...shown, ...others, ...mark }; for (const k of ['from', 'to'] as const) if (!real(x[k])) no(`.${k}`, `${k} is ${JSON.stringify(x[k])?.slice(0, 20)}. Send both days as "2026-12-01", or neither.`); if (x.from > x.to) no('.to', `to (${x.to}) is before from (${x.from}). Send the earlier day as from.`); return { t, tf: x.tf, from: x.from, to: x.to, ...shown, ...others, ...mark };
}
/** what the model is told of it, right before the question */
export function toldOn(o: On, S: Screener): string {
  const C = CANDLES[o.tf], other = C && o.tf !== DAY, here = (o.shown ?? []).slice(0, 12).flatMap(x => { try { const i = S.ind(x.id) as any; return [`${x.id} ${nameOf(i, { ...defaultsOf(x.id), ...x.params })}`] } catch { return [] } }).join('; ');
  return `[Asked over the chart of ${o.t} (${S.name(o.t)})${C ? `, ${C.en} candles` : ''}. Where the question names no stock and does not ask which stocks, it is about ${o.t}: write stock "${o.t}", or only ["${o.t}"], whatever stock the answers above were of. "gambar", "tarik garis" (draw) support or resistance is answer "stock", part "levels"; "tandai", "mark" the days or candles on which something held is answer "days", which here takes filters of every kind (number, line, signal) and reaches over the whole chart. The page draws both.${other ? ` A figure that has ${o.tf} is read with tf "${o.tf}" unless the question names other candles; days stay daily.` : ''}${o.from ? ` The person picked ${o.from} to ${o.to} on the chart: "di sini", "here", "periode ini", and a question that names no time, are of those days. Brokers: over "${o.from}..${o.to}"; a figure that takes dates: "${o.from}..${o.to}".` : ''} When else it was like ${o.from ? 'these days' : 'now'} ("cari kondisi serupa seperti ini", "kapan lagi begini", "pernah kayak gini nggak") is answer "days", stock "${o.t}", conditions [], like {"stock":"${o.t}","figures":[],"count":10}; only which stocks look so now ("saham apa yang sekarang seperti ini") is answer "screen" with that same like; a day named as the pattern ("seperti yang saya tandai di 5 Januari") goes in as_of, "2026-01-05". figures stays []: the program compares by the indicators shown on the chart, never by others. Right: "figures":[]; only where the question names one of them ("serupa dari RSI-nya") that one stands in it. Also found on the chart: its several big moves ("kenapa naik turun tajam", "hari-hari besarnya", not the move of one day) are answer "stock", part "why", over "4x", 4 times a usual move, or the times the question names; when over time one broker, or all foreigners, gathered or let go and at what price ("kapan AZ akumulasi, di harga berapa") is answer "stock", part "brokers", over the code "AZ", or "Foreign", "Domestic"; what came after something ("5 hari kemudian gimana", "kalau target 10% stop 5%") is answer "test", only ["${o.t}"], with filters of every kind, held the days the question names. A length the dictionary does not offer is written as asked there and in "days": RSI 10 is set ["period=10"], not the nearest. ${STATE_RULE}${here ? ` Shown on the chart: ${here}. "ini", "indikator ini" and a name in the question are these; their settings are taken as they stand there, so set names only what the question itself names.` : ''}]\n`;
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
export interface ReadCond { id: string; def: SeriesDef; br: string; how: OnDays; /** within how many of its newest candles, where the question named a time */ back?: number; with?: { def: SeriesDef; br: string }; /** a state of its indicator in place of a number (marks.ts) */ st?: Marked }
export interface DaysRead { /** the candles they are read on: the chart's own, or the day's where one of them has no others (what brokers did) */ tf: string; conds: ReadCond[]; logic: Ask['logic']; need: number; /** which conditions are one part: joined, they hold together */ parts: number[][]; /** the class of each broker, for the figures of a class */ classes: Record<string, string>; /** of a test: the days on which the price was split or changed and is not adjusted for it, and how many days the conditions look back over */ torn?: string[]; look?: number }
/** what happens on one candle: a signal, or a figure or a line that crosses. Its day is that one; "within 20" of it says how far back to look, and is no reason to mark the nineteen after it (ERRORS M1701) */
const event = (how: OnDays): boolean => how.kind === 'signal' || how.op[0] === 'x';
/** the conditions of a form about days as they are asked over a chart: an event without a time is looked for on all of it, where a screen looks back so many candles */
export const everTime = <T extends { op: string; within: number | null }>(xs: readonly T[] | undefined): T[] => (xs ?? []).map(c => c.within === null && (c.op === 'is' || c.op === 'is_not' || c.op.startsWith('crosses')) ? { ...c, within: 1 } : c);
/** and told so: without the "today" that one candle is called in a screen */
export const saidOver = (text: string): string => text.replace(/, (?:today|on the last candle)$/, '').replace(/: not (?:today|on the last candle)$/, ': not that day');
/** An indicator is called over a chart what the chart's own legend calls it: "Net Ratio 1D above 10%", where the catalog's plain name for it is "Aggressive buys − sells (1 day)". Of one with a single figure; the others name the figure they are of */
const LEGEND = new Map((FLOW as any).indicators.map((r: any) => [r.id, String(r.name).split(' · ').pop()!])) as Map<string, string>;
export function calledHere<T extends { text: string; head: string; say?: string }>(w: T, i: { id: string; h?: string; n: string; s?: string; f: unknown[] }): T {
  const move = /^(?:Price change \(1 day\)|1-day change|Price change today)(?:, %)? (above|below) 0%?$/i.exec(w.text); if (move) return { ...w, text: `Price ${move[1] === 'above' ? 'up' : 'down'} that day`, say: undefined }; const name = LEGEND.get(i.id), own = i.h ?? i.n; if (!name || i.f.length !== 1) return w;
  const put = (t: string) => t.startsWith(own) ? `${name}${t.slice(own.length).replace(/^ \((\d+) days?\)/, ' $1D')}` : t; return { ...w, text: put(w.text), ...(w.say ? { say: put(w.say) } : {}), head: w.head === own || w.head === i.s ? name : w.head };
}
/** the series of a condition on the candles of a chart, with the settings its indicator has there (ERRORS M1721) */
const drawn = (S: Screener, c: Cond, t: string): SeriesDef | undefined => { const d0 = seriesOf(S, c), d = d0 && c.as ? drawnAs(d0, c.i, c.as) : d0; return !d ? undefined : t === DAY ? d : d.group === 'tech' ? framed(S, d, t) : undefined };
/** a state as it is read on these candles, with the unit of its figure; null where its indicator has no such state there */
export function stateRead(S: Screener, c: Cond, t: string): (Read1 & { unit: string }) | null {
  const i = S.ind(c.i), bare = (f: string, pick = ''): Cond => ({ ...c, st: undefined, lim: undefined, f, pick, two: 0, op: 'gt', v: 0, v2: null }), r = readState(i, c, (f, pick) => i.f.some((x: Filter) => x.k === f) ? drawn(S, bare(f, pick ?? (f === c.f ? c.pick : '')), t) : undefined); if (!r) return null;
  const f = r.f && i.f.find((x: Filter) => x.k === r.f), u = !f ? '' : f.kind === 'line' ? r.st.pct ? '%' : '' : unitDrawn(r.def, c.as ? drawn(S, { ...bare(f.k), as: undefined }, t) : undefined, unitOf(i, f, c.p)); return { ...r, unit: u };
}
/** The conditions of an answer about days, for the page to read over its chart; null where one of them has no days on a chart (a pattern, a place among stocks, two days) */
export function readOf(S: Screener, a: Ask, tf: string): DaysRead | null {
  const all = a.conds.map(c => S.asChange(c)), no = (c: Cond) => c.tf !== DAY || !!c.past || !!c.place || ranks(c) || !!c.avg || !!c.ref || c.after !== undefined || !!c.dates || !!c.br?.includes('+'); if (!all.length || all.some(c => no(c) || c.with && no(S.asChange(c.with.c)))) return null;
  const on = (t: string): ReadCond[] | null => { const of = (c: Cond) => { const def = drawn(S, c, t); return def ? { def, br: c.br } : null }, xs = all.map((c): ReadCond | null => { if (c.st) { const r = stateRead(S, c, t); return r && { id: c.id, def: r.def, br: c.br, how: howOf(c, scaleOf(r.unit), r.unit), ...((c.w ?? 1) > 1 && !c.times ? { back: c.w } : {}), st: r.st } } const x = of(c), y = c.with ? of(S.asChange(c.with.c)) : null; if (!x || c.with && !y) return null; const { w, ...how0 } = onDays(S, c), u = c.as && x.def.kind === 'num' ? unitDrawn(x.def, drawn(S, { ...c, as: undefined }, t), unitOf(S.ind(c.i), S.ind(c.i).f.find((y: Filter) => y.k === c.f)!, c.p)) : null, how = u === null ? how0 : { ...how0, scale: scaleOf(u) }, far = event(how) ? c.n : w ?? 1, held = c.times ? { how: { ...how, w } /* so many of so many: a day is the last of them */ } : { how: { ...how, n: 1 }, ...(far > 1 ? { back: far } : {}) }; return { id: c.id, ...x, ...held, ...(y ? { with: y } : {}) } }); return xs.every(x => x !== null) ? xs : null };
  const own = tf in CANDLES && tf !== DAY ? on(tf) : null, conds = own ?? on(DAY); return conds && { tf: own ? tf : DAY, conds, logic: a.logic, need: a.need, parts: partsOf(all), classes: S.classes() };
}

/** A length the person does not name is the one of the chart: "net ratio di atas 10%" over a pane that says "Net Ratio (1D)" is of one day, where a screen takes the catalog's usual five (ERRORS M1704). The model writes only what differs from the usual, so a
    usual length whose number stands in the conversation was named and stays; so does an indicator that stands on the chart more than once, and a pair of lines */
export function asShown<T extends { i: string; set?: string[]; second?: string | null }>(x: T, shown: readonly Shown[], S: Screener, words0: Words): T {
  const own = shown.filter(y => y.id === x?.i); if (own.length !== 1 || x.second) return x; const i = S.ind(x.i), words = wordsOf(words0, i as never), { p } = settingsOf(i, own[0].params), set = x.set ?? [], n = (t: string) => /\d+/.exec(t)?.[0] ?? '';
  const more = i.p.filter((q: any) => p[q.k] !== undefined && p[q.k] !== q.d && q.o.every((o: any) => n(o.t) && Object.values(o.s).every(v => typeof v === 'number')) && !set.some(y => String(y).split('=')[0].trim() === q.k) && !new RegExp(`(?<![\\d.,])${n(q.o[q.d].t)}(?![\\d.,]*\\d|\\s*(?:%|persen|percent))`).test(words)).map((q: any) => { const s = Object.keys(q.o[0].s), v = s.length === 1 ? own[0].params[s[0]] : undefined; return `${q.k}=${typeof v === 'number' && v !== numberOf(q.o[p[q.k]]) && askedFor(q, String(v)) !== null ? wordOf(q, v) /* the number it has there, also one no choice has */ : q.o[p[q.k]].t}` });
  return more.length ? { ...x, set: [...set, ...more] } : x;
}

/** "When else was it like this", or which stocks look so now: over a chart, with no figure named, or with days picked on it; null where the form asks something else */
export interface Likened { /** which: other times of the stock, or other stocks */ of: 'days' | 'stocks'; /** the indicators the question names, by their ids */ ids: string[]; /** candles after each period; none said: five */ after?: number }
const AFTER = /(\d{1,3})\s*(?:hari|candle|bar|days?|candles?|bars?)\s*(?:kemudian|berikutnya|sesudah\w*|setelah\w*|later|after)/i;
export function likened(o: On, q: string, said: { answer: string; like?: { figures?: readonly { i?: string }[] } | null }, timed: boolean): Likened | null {
  if (!said.like || said.answer !== 'days' && said.answer !== 'screen') return null; const ids = [...new Set((said.like.figures ?? []).map(f => String(f?.i ?? '')).filter(Boolean))]; if (ids.length && said.answer === 'screen' && (!o.from || timed)) return null /* like a stock as it is today, by figures of its own */;
  const n = Number(AFTER.exec(q)?.[1]); return { of: said.answer === 'days' ? 'days' : 'stocks', ids, ...(n >= 1 && n <= 250 ? { after: n } : {}) };
}

/** What the page finds on the chart in front, by the candles and the broker rows it has (EXEC UD1034 stage 2): its days that moved so many times a usual move, the periods in which one broker or all foreigners gathered and let go, or what came after the conditions held */
export interface Seek { big?: number; who?: string; test?: SaidTest }
const TIMES = /^\s*(\d{1,2}(?:[.,]\d+)?)\s*(?:x|×|times|kali)\s*$/i, WHO = /^\s*(?:broker\s+)?([a-z]{2})\s*$/i, ALL: [RegExp, string][] = [[/^\s*(?:foreign(?:ers?)?|asing)\s*$/i, 'Foreign'], [/^\s*(?:domestic|lokal|domestik)\s*$/i, 'Domestic']], LEAST_TIMES = 2, MOST_TIMES = 20;
/** what `over` of a card asks for where it names no days: how many times a usual move, or whose trades; null where it is another thing */
export function soughtIn(part: string, over: unknown, S: Screener): Seek | null {
  const x = String(over ?? ''); if (part === 'why') { const m = TIMES.exec(x); if (!m) return null; const n = Number(m[1].replace(',', '.')); if (n < LEAST_TIMES || n > MOST_TIMES) throw new Refused('over', `over is ${JSON.stringify(x)}: a big move is ${LEAST_TIMES} to ${MOST_TIMES} times a usual one. Right: "4x"; wrong: "1x", which is every day.`); return { big: n } }
  if (part !== 'brokers') return null; const all = ALL.find(([r]) => r.test(x))?.[1]; if (all) return { who: all }; const code = WHO.exec(x)?.[1].toUpperCase(); if (!code) return null; if (!(code in S.classes())) throw new Refused('over', `There is no broker ${code} here. Write the code of one broker, for example "AZ", or "Foreign" or "Domestic"; days are written as "5" or "2026-12-01..2026-12-15".`); return { who: code };
}
/** as an earlier answer has it, held to what it can be */
export function seekOf(x: any, S: Screener): Seek | undefined {
  if (!x || typeof x !== 'object' || Array.isArray(x)) return undefined; if (typeof x.big === 'number') return x.big >= LEAST_TIMES && x.big <= MOST_TIMES ? { big: x.big } : undefined; if (typeof x.who === 'string') return x.who === 'Foreign' || x.who === 'Domestic' || x.who in S.classes() ? { who: x.who } : undefined;
  return x.test ? { test: testHere(x.test) } : undefined;
}
/** a test on one chart: held for one length, the one named or five candles; what the service refuses over the years is refused here in the same words */
export function testHere(t: SaidTest): SaidTest {
  const days = t.held?.length ? [t.held.includes(5) ? 5 : t.held[0]] : t.target ? undefined : [5], h = heldIn({ days, least: t.least, target: t.target, stop: t.stop }); for (const k of ['from', 'to'] as const) if (t[k] && !real(t[k])) throw new Refused(k, `${k} is ${JSON.stringify(t[k])?.slice(0, 30)}. Write a day, for example "2024-01-02", or leave it out for all the chart has.`);
  return { held: [days ? days[0] : h.most], ...(t.least ? { least: t.least } : {}), ...(h.target !== null ? { target: h.target, stop: h.stop } : {}), ...(t.from ? { from: t.from } : {}), ...(t.to ? { to: t.to } : {}) };
}
/** the question itself says how long: "5 hari", "two weeks", "sebulan" */
export const lasts = (q: string): boolean => /(?:\b(?:\d+|a|an)\s*(?:hari|hr|minggu|pekan|bulan|bln|tahun|thn|days?|weeks?|months?|years?|candles?|bars?)|\bse(?:minggu|pekan|bulan|tahun))\b/i.test(inDigits(q));
/** Conditions whose settings are numbers no choice has: each with the nearest choice in its place, and beside it the number as it was asked for. `said`: the figure with both, for the words of an answer that has to take the nearest */
export function numbered<T extends { i: string; set?: string[] }>(xs: readonly T[] | undefined, S: Screener): { of: T[]; x: (Exact | undefined)[]; said: { name: string; asked: string; near: string }[] } {
  const said: { name: string; asked: string; near: string }[] = [], x: (Exact | undefined)[] = [], of = (xs ?? []).map((c, k): T => {
    let i: any; try { i = S.ind(c.i) } catch { return c /* no such indicator: said by the reading */ } if (!i || !Array.isArray(c.set)) return c; return { ...c, set: c.set.map(y => { const [, key, word] = /^\s*([^=]+?)\s*=\s*(.*?)\s*\*?\s*$/.exec(String(y)) ?? [], q = key && i.p.find((q: any) => [q.k, q.l].some(n => String(n).toLowerCase() === key.toLowerCase())), v = q ? askedFor(q, word) : null; if (v === null) return y; const n = nearestOf(q, v); (x[k] ??= {})[q.k] = v; said.push({ name: i.s ?? i.h ?? i.n, asked: wordOf(q, v), near: q.o[n].t }); return `${q.k}=${q.o[n].t}` }) } }); return { of, x: of.map((_, k) => x[k]), said };
}

/** The words of a condition with the name its indicator has on the chart: before the comparison where the figure itself is read, else in the place of its name wherever that stands ("Price crossed above SMA 35"; a coin's said "SMA 35 above SMA 35", ERRORS M1748) */
export function withName<T extends { text: string; head: string }>(i: { f: readonly { k: string; kind: string }[]; h?: string; n: string }, f: { k: string; kind: string; l?: string }, w0: T, name: string): { text: string; head: string; say: undefined } {
  const its = /\(([^()]*)\)$/.exec(name)?.[1].split(', ') ?? [], w = its.length ? { ...w0, text: w0.text.replace(/ \(([^()]*)\)/g, (all, t: string) => t.split(', ').every(x => its.includes(x)) ? '' : all) } : w0 /* its settings are told once, with its name */;
  const op = / (above|below|crosse[sd] above|crosse[sd] below|between|outside|not )/.exec(w.text), one = i.f.length === 1 || f.k === 'n1' && f.kind === 'number' && !/^(?:Distance|Position)/.test(f.l ?? ''); if (one && op) return { text: `${name}${w.text.slice(op.index)}`, head: name, say: undefined };
  const bare = name.replace(/ \(.*$/, ''), at = w.text.toLowerCase().indexOf(bare.toLowerCase()); if (at >= 0) return { text: `${w.text.slice(0, at)}${name}${w.text.slice(at + bare.length)}`, head: w.head, say: undefined };
  const base = nameOf(i as never, {}), b = w.text.toLowerCase().indexOf(base.toLowerCase()); return { text: base && b >= 0 ? `${w.text.slice(0, b)}${name}${w.text.slice(b + base.length)}` : `${w.text}, ${name}`, head: w.head, say: undefined };
}
/** The words of a condition as a chart reads it: a state in its own words, a number with the settings its indicator has there */
export function wordsHere<T extends { text: string; head: string; unit: string; kind: string; say?: string }>(S: Screener, c0: Cond, w: T, tf: string, shown?: readonly Shown[]): T & { sides?: [string, string]; flat?: string; note?: string } {
  const c = S.asChange(c0), i = S.ind(c.i); if (c.st) { const r = stateRead(S, c, tf); if (!r) return w; const x = sayState(i, c, r, tf, shown ? shown.some(y => y.id === c.i) : undefined); return { ...w, text: x.text, say: undefined, head: x.name, unit: r.unit, kind: r.f ? 'number' : 'signal', ...(x.sides ? { sides: x.sides } : {}), ...(x.flat ? { flat: x.flat } : {}), ...(x.note ? { note: x.note } : {}) } }
  const own = calledHere({ ...w, text: saidOver(w.text) }, i); if (!c.as) return own; const f = i.f.find((y: Filter) => y.k === c.f)!, name = nameOf(i, paramsOf(i, c));
  const d = drawn(S, c, tf), u = f.kind === 'number' && d ? unitDrawn(d, drawn(S, { ...c, as: undefined }, tf), unitOf(i, f, c.p)) : own.unit; return { ...own, ...withName(i, f, own, name), unit: u };
}
