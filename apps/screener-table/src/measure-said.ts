/* The calculator's parts as the model writes them (EXEC UD1087): the rule it reads, and its form turned into a request (measure.ts). The parts have the names a person would give them; what a part may be is said once, and no question is listed for its own sake. */
import { hereOn, read, slip, stockOf, theStock, type Cat, type Said, type SaidCond, type SaidFigure, type Turn, type SaidStocks } from './chat.ts';
import { INDEX } from './prices.ts';
import { isOwnFig, measureOf, type MeasureAsk } from './measure.ts';
import { readOf, type DaysRead, type On, type ReadCond } from './on-chart.ts';
import { ownOf } from './listed.ts';
import { DAY } from './keys.ts';
import type { Words } from './marks.ts';
import { Refused, type Ask, type Cond, type Screener } from './screen.ts';
import { OF_DAYS, OWN_FIGS, PERS, TELLS, WHICHES, type OwnFig, type Tell } from '../../edge-bff/shared/measure.ts';

export interface SaidMeasure { of: string[]; figure: { i: string; f: string; set: string[]; broker: string | null; tf?: string } | null; tell: string; per: string | null; which: string | null; from: string | null; to: string | null; against: string | null }
/** the parts as the model reads them */
export const MEASURE = `- "measure": what a figure of 1 to 10 named stocks, or of IHSG, was over time: how low, high or long, how often, on average, in total, when, against last week, or how two move together ("paling lama turun beruntun berapa hari?", "kapan golden cross terakhir?", "hari apa paling sering naik?", "volume minggu ini dibanding minggu lalu", "gerak ANTM dan INCO mirip?", "IHSG trennya gimana?"). conditions: what held on the days that count, each on its own day (within null); [] is every day. stocks empty, rank null. In measure:
  of: the codes, or "IHSG", which has prices and technical indicators alone. figure: i, f, set, broker of a number of the dictionary, or i "price", "change" (of a day, %), "volume", "value" (traded), "from_peak" (% under its highest close) with f "", set []; null: that of the condition, else the price's change.
  tell: lowest, highest, average, total, last (now), change (of the price over it), length (days in a row), times, share (% of the days), when, together (against: the other code). per: "period" each stretch of days the conditions held, "week", "month", "year", "weekday", "yearmonth" (month of the year), null all days as one. which: "newest", "most", "least", the one asked for; null the usual one. from, to: two days, null all there is.
  Right: "IHSG paling lama turun beruntun tahun ini?": chg_1d_pct below 0, "measure":{"of":["IHSG"],"figure":null,"tell":"length","per":"period","which":null,"from":"2026-01-01","to":null,"against":null}. "Serendah apa RSI ANTM tiap turun di bawah 30, sampai naik lagi?": I13 below 30, tell "lowest", per "period". Wrong: "cannot".`;

const blank = (x: unknown) => x === null || x === undefined || x === '' || typeof x === 'string' && x.trim().toLowerCase() === 'null', isIndex = (t: unknown) => /^\s*(?:ihsg|jci|jkse|composite)\s*$/i.test(String(t));
export interface MeasureRead { ask: Ask; measure: MeasureAsk; note: string; /** its chart tells it, on its own candles */ read?: DaysRead & { fig?: ReadCond } }
export interface Over { q: string; turns: readonly Turn[]; again: boolean; prompt: string; on?: On; words?: Words; /** the question names a time of its own */ timed?: boolean }
/** The request of an answer "measure", or of "days", which asks when alone. Throws Refused by the names of the form */
export function readMeasure(said: Said, cat: Cat, S: Screener, heard: string, o: Over): MeasureRead {
  const no = (f: string, m: string): never => { throw new Refused(f, m) }, on = o.on, s = (said.measure ?? null) as SaidMeasure | null; if (said.answer === 'measure' && !s) no('measure', `With answer "measure" write its parts: ${MEASURE.split('\n').slice(1, 3).join(' ').trim().slice(0, 700)}`);
  const m: SaidMeasure = s ?? { of: [], figure: null, tell: 'when', per: 'period', which: null, from: null, to: null, against: null }, name = (t: unknown, f: string) => isIndex(t) ? INDEX : stockOf(t, S, heard) || f;
  const wide = Object.entries(said.stocks ?? {}).filter(([k, v]) => k !== 'only' && v !== null && !(Array.isArray(v) && !v.length)); if (said.answer === 'measure' && wide.length) no(`stocks.${wide[0][0]}`, 'With answer "measure" the names stand in measure.of, 1 to 10 of them, and stocks stays empty. For every stock of a sector or an index write "screen" or "table".');
  const listed = (Array.isArray(m.of) ? m.of : []).filter(x => !blank(x)), of = listed.length ? listed.map((t, k) => name(t, `measure.of[${k}]`)) : said.stocks?.only?.length ? said.stocks.only.map(t => name(t, 'measure.of')) : isIndex(said.stock) || !said.stock && /\b(?:IHSG|JCI|JKSE)\b/i.test(o.q) ? [INDEX] : [theStock(said.stock, o.q, o.turns, o.again, S, heard, o.prompt, on)];
  // each condition is of its own day: within how many days it was so is a question about today
  const conditions = (Array.isArray(said.conditions) ? said.conditions : []).map((c): SaidCond => !blank(c.times) ? c : { ...c, within: c.op === 'is' || c.op === 'is_not' || String(c.op).startsWith('crosses') ? 1 : null }), tf = conditions[0]?.tf ?? m.figure?.tf ?? DAY, f = m.figure && !blank(m.figure.i) ? m.figure : null, own = f ? OWN_FIGS.find(k => k === String(f.i).trim().toLowerCase()) : undefined;
  const bare = { ...said, answer: 'measure' as const, stock: null, stocks: {} as SaidStocks, rank: null, like: null, topics: [], columns: [], same: false, table: null, test: null, as_of: null }, over = on && of.length === 1 && of[0] === on.t ? on : undefined, reads = (cs: SaidCond[]) => over ? hereOn({ ...bare, conditions: cs }, over, S, cat, heard, o.q, o.words) : read({ ...bare, conditions: cs }, cat, S, heard, true);
  // the figure is read as a condition is, with the settings of the chart where it was asked over one; the settings of a condition on the same indicator are its own, unless it writes others
  const F = f && !own ? (() => { const i = cat.indicators.find(x => String(x.id).toLowerCase() === String(f.i).trim().toLowerCase()), y = i && (i.f.find((g: any) => g.k === f.f && g.kind === 'number') ?? i.f.find((g: any) => g.kind === 'number')), twin = conditions.find(c => c.i === i?.id && !f.set?.length && blank(f.broker)); return { ...EMPTY, ...ownOf(f as never), i: i?.id ?? f.i, f: y?.k ?? f.f, set: twin ? twin.set : f.set ?? [], broker: twin ? twin.broker : f.broker ?? null, op: 'above', v: 0, tf } as SaidCond })() : null;
  let all: ReturnType<typeof reads>; try { all = reads(F ? [...conditions, F] : conditions) } catch (e) { throw e instanceof Refused && F ? new Refused(e.field.replace(`conditions[${conditions.length}]`, 'measure.figure'), e.message) : e } const conds = F ? all.ask.conds.slice(0, -1) : all.ask.conds, ask: Ask = { ...all.ask, conds, need: all.ask.logic === 'some' ? all.ask.need : 1 };
  const tell = String(m.tell ?? '').trim().toLowerCase() as Tell, one = conds.length === 1 && !conds[0].with && kindOf(S, conds[0]) === 'number' ? conds[0] : null, fig: MeasureAsk['fig'] = own ? { own } : F ? all.ask.conds.at(-1)! : one ? one : { own: 'change' as OwnFig };
  if (!own && !F && !one && !OF_DAYS.has(tell) && !['change', 'together', 'last'].includes(tell) && TELLS.includes(tell)) no('measure.figure', `The ${tell} of what? Write in figure the number that is measured: {"i":"I13","f":"n1","set":[],"broker":null}, or i "price", "volume", "value", "from_peak".`);
  const picked = on?.from && on.to && !o.timed && blank(m.from) && blank(m.to) ? { from: on.from, to: on.to } : {}, measure = measureOf({ of, fig: tell === 'last' && !F && !own && !one ? { own: 'price' } : fig, tell, per: blank(m.per) ? null : String(m.per).trim().toLowerCase(), which: blank(m.which) ? null : String(m.which).trim().toLowerCase(), from: blank(m.from) ? null : m.from, to: blank(m.to) ? null : m.to, against: blank(m.against) ? null : name(m.against, 'measure.against'), ...picked }, ask, S);
  const read1 = over ? hereRead(S, ask, measure, over.tf) : null; return { ask, measure, note: all.note, ...(read1 ? { read: read1 } : {}) };
}
const EMPTY = { v2: null, within: null, second: null, pick: null, change: 0, average_of: null, value_of: null, by: null, past: null, group: null, dates: null, minus: null, per: null, times: null, after: null, ago: null };
const kindOf = (S: Screener, c: Cond): string => (S.ind(c.i) as any).f.find((f: any) => f.k === c.f).kind;
/** How a chart reads it on its own candles: stretches of what it can tell, and one figure over all of them on candles shorter or longer than a day. What is told by the week or by the day of the week is of days, whatever candles stand in front */
export function hereRead(S: Screener, a: Ask, m: MeasureAsk, tf: string): (DaysRead & { fig?: ReadCond }) | null {
  if (m.against || !(m.per === 'period' || m.per === null && tf !== DAY && !(isOwnFig(m.fig) && m.fig.own === 'change')) || !a.conds.length) return null; const x = readOf(S, a, tf); if (!x) return null; if (isOwnFig(m.fig)) return x;
  const y = readOf(S, { ...a, conds: [m.fig], logic: 'all', need: 1 }, tf); return !y || y.tf !== x.tf ? null : { ...x, fig: y.conds[0] };
}
/** a stock, or the index, the question names and the answer has not */
export function lostNames(q: string, m: MeasureAsk, a: Ask, S: Screener): Refused | null {
  const has = new Set([...m.of, m.against ?? '', ...a.conds.flatMap(c => c.ref ? [c.ref.t] : [])]), big = /[a-z]/.test(q) ? [...new Set(q.match(/\b[A-Z]{4}\b/g) ?? [])].filter(t => t === INDEX || S.at(t) >= 0) : [], gone = big.filter(t => !has.has(t)); return gone.length ? new Refused('measure.of', `The question names ${gone.join(', ')}, and measure does not. Put ${gone.length > 1 ? 'them' : 'it'} in of, beside the others, or in against where two are held together.`) : null;
}
/** a request in the words of the form, as the model wrote it: for the next question */
export function tellMeasure(m: MeasureAsk, figure: (c: Cond) => SaidFigure): SaidMeasure { return { of: m.of, figure: isOwnFig(m.fig) ? { i: m.fig.own, f: '', set: [], broker: null } : (({ i, f, set, broker }) => ({ i, f, set, broker }))(figure(m.fig)), tell: m.tell, per: m.per, which: m.which, from: m.from ?? null, to: m.to ?? null, against: m.against ?? null } }
export { PERS, TELLS, WHICHES };
