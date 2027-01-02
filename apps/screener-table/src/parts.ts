/* The parts of an answer, changed by hand (EXEC UD1174 and UD1175, the user 2027-01-01: "saya mau buat apapun yang saya tanda panahi merah tersebut filterable. Bisa dihapus, bisa di-adjust, tanpa perlu request ke AI"): every chip of "Understood as" has a
   menu of what may stand in its place, can be taken off, and others can be put beside them. No model is asked.

   A part is named by its kind and which of its kind it is (`k`, `v`): a condition by its id, a figure of a table by its place. What its menu holds is read off the catalog, and a choice is offered only where the request it makes is one this service takes:
   each is put in its place and checked the way every request is (`checked`), so an indicator, a setting or a timeframe that is new needs nothing here. What was changed is told from the first request and the one that stands now, by the same rows (`handOf`). */
import { without } from '../../edge-bff/ai_screener/src/without.ts';
import { beginsAt, counts, firstPick } from '../../edge-bff/shared/filter-start.ts';
import { optT } from '../../edge-bff/screener2/src/tf.ts';
import { WHO, type Average } from './average.ts';
import { askedFor, nearestOf, numberOf, wordOf } from './exact.ts';
import { GROUP_ROWS, TIME_ROWS, isTimeRow, type FreeBy, type FreeCol } from './free-parts.ts';
import { asOld, baseOf } from './free-said.ts';
import type { Cat, TableAsk } from './chat.ts';
import { DAY, unitOf, type Filter, type Ind } from './keys.ts';
import { isOwnFig } from './measure.ts';
import { BROKERS, besideLine, besideOf, isBeside, listT, nearest, ownersOf, type Setting } from './payers.ts';
import { MAX_FIGURES, Refused, type Ask, type Cond, type Screener } from './screen.ts';
import { CHANGED, isTime, settingsIn, sumsOf } from './sums.ts';
import { tableOf } from './tables.ts';
import { TOPICS } from './topics.ts';
import { MOST_NAMES, type Top } from './top-brokers.ts';
import { bareName, shortSpan, unitIn, value } from './words.ts';
import { LEADS, type Lead } from './recap-parts.ts';
import { isEvent, isWord } from './word-cells.ts';

export interface Choice { t: string; /** what a change is sent with */ to: string | number | null; on?: 1; /** brokers of one's own are asked for first: the change is sent with their list (`br`) */ pick?: 1 }
/** One line of a menu: choices, a number of one's own beside them or alone, and a second one of a range. `now`: what stands there, in the words a change is told with */
export interface Row { k: string; t: string; xs: Choice[]; any?: { v: number | null; u?: string }; end?: { v: number | null }; /** two days in place of a number of them: those it is over now, and the first and last there are */ dates?: { from: string; to: string; on?: 1; first: string; last: string }; /** the brokers that are named now */ br?: string; now: string }
export interface Menu { title: string; rows: Row[]; /** of the chips that say which stocks: every list and stock that is named, each taken off by itself */ which?: { k: string; v: string; t: string; name?: string; not?: 1 }[] }
export interface Held { ask: Ask; table?: TableAsk }
/** `set` and `to`: a row of the part's menu and a choice of it (`end` the second number of a range). `off`: the part is taken off. `add`: an indicator, or a name of a list, beside the others; with `c` a condition as it stood above, put back (`logic`, `need`: how those conditions went together) */
export interface Change { k: string; v?: string; set?: string; to?: unknown; end?: unknown; off?: 1; add?: 1; c?: Cond; logic?: Ask['logic']; need?: number }
/** What a person changed, in a few words; `of`: of which figure */
export interface Hand { t: string; of?: string }

const LISTS = ['only', 'sec', 'ind', 'idx', 'grp'] as const, NAMED: Record<string, string> = { sec: 'sectors', ind: 'industries', idx: 'indices', grp: 'groups' }, TF: [string, string][] = [['15m', '15m'], ['1h', '1h'], ['4h', '4h'], [DAY, '1D'], ['weekly', '1W'], ['monthly', '1M']], tfT = (tf: string) => TF.find(x => x[0] === tf)?.[1] ?? tf;
const ROW_T: Record<string, string> = { sector: 'Sector', industry: 'Industry', index: 'Index', group: 'Group', size: 'Size', stock: 'Stock', all: 'All as one', day: 'Day', week: 'Week', month: 'Month', year: 'Year', weekday: 'Day of the week', yearmonth: 'Month of the year', investor: 'Kind of investor', broker: 'Broker', case: 'Kind' };
const HOW_T: Record<string, string> = { sum: 'Total', average: 'Average', median: 'Median', share: 'Share of the total', weighted: 'By market cap', highest: 'Highest', lowest: 'Lowest', count: 'How many above 0' }, TELL: Record<string, string> = { lowest: 'Lowest', highest: 'Highest', average: 'Average', total: 'Total', change: 'Change', last: 'Last' };
const no = (f: string, m: string): never => { throw new Refused(f, m) }, cap = (t: string) => t[0].toUpperCase() + t.slice(1), num = (x: number) => x.toLocaleString('en-US', { maximumFractionDigits: 6 }).replace('-', '−'), daysT = (n: number, tf = DAY) => `${n} ${tf === DAY ? 'day' : 'candle'}${n === 1 ? '' : 's'}`, number = (x: unknown, f: string): number => typeof x === 'number' && Number.isFinite(x) ? x : no(f, 'Write a number.');
const indOf = (S: Screener, c: Cond) => S.ind(c.i) as Ind & { h: string; d?: string; p: Setting[]; f: (Filter & { l: string; v?: number; op?: string })[] }, settingsOf = (i: { p: readonly unknown[] }) => i.p as Setting[], filterOf = (S: Screener, c: Cond) => indOf(S, c).f.find(f => f.k === c.f)!;

/* ---- where a part stands ---- */
type Slot = { role: 'cond' | 'col' | 'rank' | 'fig'; c: Cond; box: any } | { role: 'over'; over: any; c?: Cond; box: any } | { role: 'avg'; avg: Average; box: any } | { role: 'top'; top: Top; box: any } | { role: 'br'; box: any } | { role: 'plain'; box: any };
/** the figures of a table in the order their chips stand */
function figsOf(t: TableAsk): Slot[] {
  if (t.free) return t.free.cols.map((x: FreeCol): Slot => 'c' in x ? { role: 'fig', c: x.c, box: x } : 'over' in x ? { role: 'over', over: x.over, box: x, ...(isOwnFig(x.over.fig) ? {} : { c: x.over.fig as Cond }) } : 'avg' in x ? { role: 'avg', avg: x.avg, box: x } : 'br' in x ? { role: 'br', box: x } : { role: 'plain', box: x });
  return [...t.figures.map((x): Slot => ({ role: 'fig', c: x, box: x })), ...(t.averages ?? []).map((x): Slot => ({ role: 'avg', avg: x, box: x })), ...(t.tops ?? []).map((x): Slot => ({ role: 'top', top: x, box: x }))];
}
function slotOf(h: Held, k: string, v: string): Slot | null {
  const as = (role: 'cond' | 'col' | 'rank', c: any, box = c): Slot | null => c && !('own' in c) ? { role, c, box } : null;
  return k === 'cond' ? as('cond', h.ask.conds.find(c => c.id === v)) : k === 'col' ? as('col', h.ask.cols?.find(c => c.id === v)) : k === 'rank' ? as('rank', h.ask.rank?.c, h.ask.rank) : k === 'fig' && h.table ? figsOf(h.table)[Number(v)] ?? null : null;
}
/** the request as this service takes it, or refused with the reason */
function checked(S: Screener, h: Held): Held {
  const ask = S.ask({ ...h.ask, aside: 1 } /* a question in words: stocks whose figures would be untrue are left out and named, also once the stocks it named are gone */, 'ask.'), table = h.table && tableOf(h.table, S);
  for (const s of [...ask.conds, ...(ask.cols ?? []), ...(ask.rank ? [ask.rank.c] : []), ...(table ? figsOf(table).flatMap(x => 'c' in x && x.c ? [x.c] : []) : [])]) if (!('own' in s) && (s.x || s.as) && !S.pays(s.i) && !S.takes(s)) no('x', `${indOf(S, s).n} is not worked out with this setting for a list of stocks.`);
  return { ask, ...(table ? { table } : {}) };
}

/* ---- the settings of a figure ---- */
/** the setting that says over how long what was paid is counted: so many days, or since a day so long ago */
const spans = (q: Setting): boolean => isTime(q as never) || q.k === 'since';
/** a setting as its row names it, and its choices without the words the row says already */
function named(i: Ind, q: Setting, tf: string, /** of what brokers paid: a stretch may be two days as well */ pays = false): { t: string; xs: string[] } {
  if (pays && spans(q)) { const ago = / ago$/.test(q.o[0].t); return { t: ago ? 'Since' : 'Period', xs: q.o.map(o => `${parseInt(o.t)}d${ago ? ' ago' : ''}`) } }
  const ts = q.o.map(o => optT(o as never, tf)), step = tf === DAY ? 'Days' : 'Candles'; for (const [re, t] of [[/^(\d+) (?:day|candle)s?$/, step], [/^(\d+) (?:day|candle)s ago$/, `${step} ago`], [/^Top (\d+)(?: \w+)?$/, 'Top']] as [RegExp, string][]) if (ts.filter(x => re.test(x)).length > 1 && (t !== 'Top' || q.o.every(o => o.b || re.test(o.t) || o.t === 'All of them')) /* "Top 3" beside "Institutions" keeps its words */) { const xs = ts.map(x => re.exec(x)?.[1] ?? x.replace(/^All of them$/, 'All')); return new Set(xs).size === xs.length ? { t: t === 'Top' && ts.every(x => !/^Top/.test(x) || /sellers?$/.test(x)) ? 'Top sellers' : t, xs } : { t, xs: ts.map(x => x.replace(new RegExp(`^${t} `), '').replace(/^All of them$/, 'All')) } /* "3 sellers", "3 buyers": a word that tells two choices apart stays */ }
  return { t: i.id === CHANGED ? step : /length$/i.test(q.l) ? 'Length' : /^Who$/i.test(q.l) ? ts.some(t => /seller/i.test(t)) || !ts.some(t => /buyer/i.test(t)) ? 'Who' : 'Buyer' : /^Investors$/.test(q.l) ? 'Investor' : q.l, xs: ts.map(t => t.replace(/^All (?:brokers|investors)$/, 'All').replace(/^(Foreign|Domestic) only$/, '$1')) };
}
/** a number that is none of the choices put in place of one: null where the setting is no number */
function typed(q: Setting, c: Cond, n: number): { p: number; x?: number } | null {
  if (q.any) { const own = q.o[c.p[q.k]], rank = own.s.rank ?? q.o.find(o => o.s.rank)?.s.rank, its = q.o.findIndex(o => o.s[q.any![0]] === n && o.s.rank === rank); if (its >= 0) return { p: its }; const p = nearest(q, n, rank); return p < 0 ? null : { p, x: n } }
  const its = q.o.findIndex(o => numberOf(o as never) === n); return its >= 0 ? { p: its } : askedFor(q as never, String(n)) === null ? null : { p: nearestOf(q as never, n), x: n };
}
const numbered = (q: Setting, c: Cond): number | null => c.x?.[q.k] ?? null;
/** a choice put in a setting: what belonged to the one before it goes (its own number, the broker it read, a stretch of days, the same setting of a chart) */
function set(S: Screener, c: Cond, q: Setting, p: number, x?: number): void {
  const was = q.o[c.p[q.k]], now = q.o[p] ?? no(`p.${q.k}`, `There is no such choice of ${q.l}.`), I = indOf(S, c), F = filterOf(S, c), at = (ps: Record<string, number>) => F.kind === 'number' ? beginsAt(I as never, F, ps) : null, stood = at(c.p); c.p = { ...c.p, [q.k]: p }; if (stood !== null && c.v === stood && (c.op === 'gt' || c.op === 'lt')) c.v = at(c.p) /* a number nobody chose goes with the choice: 50% of all buying, but 120% where 100 is equal */; const { [q.k]: _, ...rest } = c.x ?? {}; const xs = x === undefined ? rest : { ...rest, [q.k]: x }; if (Object.keys(xs).length) c.x = xs; else delete c.x; if (isTime(q as never)) delete c.dates; if (was?.b && !now.b && !indOf(S, c).p.some(y => y.o[c.p[y.k]].b)) c.br = '';
  if (c.as) { const as = Object.fromEntries(Object.entries(c.as).filter(([k]) => !(k in now.s))); if (Object.keys(as).length) c.as = as; else delete c.as }
}
const SIDES: Record<Filter['kind'], [string, string][]> = { number: [['gt', 'Above'], ['lt', 'Below'], ['bt', 'Between']], line: [['ab', 'Above'], ['be', 'Below'], ['xu', 'Crossed above'], ['xd', 'Crossed below']], signal: [['in', 'Yes'], ['out', 'No']] }, OTHER: Record<string, string> = { no: 'Outside', xu: 'Crossed above', xd: 'Crossed below', top: 'Highest', bot: 'Lowest' };
/** how far back a signal or a crossing may be */
const dated = (f: Filter, c: Cond) => c.op[0] === 'x' || f.kind === 'signal' && c.op === 'in' && isEvent(c.i, f);
const USUAL_BACK = [1, 3, 5, 10, 20];

/** The same figure of other people, where no setting of its indicator says so: the net buying of foreigners in rupiah is one indicator, that of institutions another. Read off what each is added up from (sums.ts), none is named here. Empty where its own settings have them all */
function kinOf(S: Screener, c: Cond): { t: string; to: string; on?: 1; i: string; f: string; k: string; n: number }[] {
  const i0 = indOf(S, c), s = sumsOf(c.i, c.f, settingsIn(i0 as never, c)); if (!s || s.one || c.as || c.with || c.past) return []; const unit = unitIn(i0, filterOf(S, c), c), out: ReturnType<typeof kinOf> = [], rest = Object.assign({}, ...i0.p.filter(q => q.o.some(o => 'boards' in o.s)).map(q => q.o[c.p[q.k] ?? q.d].s));
  for (const i of S.indicators() as ReturnType<typeof indOf>[]) for (const f of i.f) if (f.kind === 'number') { const qs = i.p.filter(q => !isTime(q as never) && !q.o.some(o => 'boards' in o.s) && q.k !== 'clients'), q = qs[0]; if (qs.length > 1) continue;
    for (const [n, o] of (q ? q.o : [{ t: '', s: {} }]).entries()) { const y = sumsOf(i.id, f.k, { ...o.s, ...rest }); if (!y || y.one || unitOf(i, f, Object.fromEntries(i.p.map(z => [z.k, z === q ? n : z.d]))) !== unit) continue; const t = o.t || (y.rows('').length === 1 && /(?:^|[^A-Z])F$/.test(y.rows('')[0]) ? 'Foreign' : i.h); out.push({ t, to: `${i.id}.${f.k}.${q?.k ?? ''}.${n}`, i: i.id, f: f.k, k: q?.k ?? '', n, ...(i.id === c.i && f.k === c.f && (!q || c.p[q.k] === n) ? { on: 1 as const } : {}) }) } }
  return new Set(out.map(x => x.i)).size > 1 ? out : [];
}
/** the same figure of another buyer: over as many days and in the same market */
function asBuyer(S: Screener, c: Cond, to: string): void {
  const k = kinOf(S, c).find(x => x.to === to) ?? no('buyer', 'There is no such buyer of this figure.') as never as ReturnType<typeof kinOf>[number], was = indOf(S, c), own = S.ind(k.i) as unknown as ReturnType<typeof indOf>, p: Record<string, number> = {}, x: Record<string, number> = {};
  for (const q of own.p) { const o = was.p.find(y => y.k === q.k), t = o?.o[c.p[o.k] ?? o.d]?.t, n = c.x?.[q.k] ?? (isTime(q as never) && o ? numberOf(o.o[c.p[o.k]] as never) : null), its = q.k === k.k ? k.n : q.o.findIndex(y => y.t === t); p[q.k] = its >= 0 ? its : q.d; if (q.k !== k.k && typeof n === 'number') { const y = typed(q, { ...c, p: { ...p } } as Cond, n); if (y) { p[q.k] = y.p; if (y.x !== undefined) x[q.k] = y.x } } }
  c.i = k.i; c.f = k.f; c.p = p; c.br = ''; if (Object.keys(x).length) c.x = x; else delete c.x;
}
/** the numbers people hold a figure against: where a topic (topics.json) says it turns or changes its word, "above 70: overbought", and the one it starts with */
const USUAL = (() => { const m = new Map<string, Set<number>>(); for (const t of Object.values(TOPICS)) for (const g of t.figs as { i?: string; f?: string; up?: unknown; down?: unknown; on?: unknown[]; words?: unknown[][] }[]) if (g.i && g.f) { const s = m.get(`${g.i}|${g.f}`) ?? new Set<number>(); for (const v of [g.up, g.down, g.on?.[1], ...(g.words ?? []).map(w => w[0])]) if (typeof v === 'number') s.add(v); m.set(`${g.i}|${g.f}`, s) } return m })();
const usual = (c: Cond, f: Filter): number[] => { const s = new Set(USUAL.get(`${c.i}|${c.f}`)); if (!s.size) return []; const v = (f as { v?: unknown }).v; if (typeof v === 'number') s.add(v); return s.size > 1 ? [...s].sort((a, b) => a - b) : [] };
/** the two days a figure is over: those asked for, else those its number of days comes to on the days there is broker data of */
function spanOfRow(S: Screener, c: Cond, pays: boolean, n: number): Row['dates'] | null {
  const W = pays ? S.deals : S.flows; if (!W) return null; const D = pays ? S.deals!.dates : null, first = W.first, last = W.last; return c.dates ? { from: c.dates.from, to: c.dates.to, on: 1, first, last } : D && n > 0 ? { from: D.at(-Math.min(n, D.length))!, to: last, first, last } : null;
}
/** a unit as the field's label has it: in Indonesian "M" is miliar, so a million is written out (ERRORS M2094) */
const unitT = (u: string): string => u === 'pts' ? 'points' : u.replace(/^Rp ([MBT])$/, (_, x: string) => `Rp ${({ M: 'million', B: 'billion', T: 'trillion' } as Record<string, string>)[x]}`);
/** the rows of a figure: what it is held against, its settings, and the candles it is read on */
function rowsOf(S: Screener, c: Cond, held: boolean): Row[] {
  const i = indOf(S, c), f = filterOf(S, c), out: Row[] = [], alone = !c.avg && !c.ref && !c.past && !c.place, unit = c.past === 'sd' ? 'SD' : c.past ? '%' : unitIn(i, f, c), pays = S.pays(c.i);
  // how far the price is from what somebody paid: under it, or so much over it at most (the picture of EXEC UD1175); any other side keeps the two rows of every number
  if (held && pays && alone && f.kind === 'number' && unit === '%' && c.op === 'lt' && c.v !== null && c.v >= 0 && c.n === 1 && !c.w) out.push({ k: 'v', t: 'Price', xs: [{ t: 'Below', to: 0, ...(c.v === 0 ? { on: 1 as const } : {}) }, { t: 'Up to', to: c.v || ((f as { v?: number }).v ?? 0) || 2, ...(c.v > 0 ? { on: 1 as const } : {}) }], any: { v: c.v || null, u: '% above' }, now: `below ${value(c.v, unit)}` });
  else if (held) {
    const sides = c.op === 'top' || c.op === 'bot' ? [['top', 'Highest'], ['bot', 'Lowest']] as [string, string][] : f.kind === 'number' && !alone ? SIDES.number.slice(0, 2) : SIDES[f.kind], all = sides.some(x => x[0] === c.op) ? sides : [...sides, [c.op, OTHER[c.op] ?? c.op] as [string, string]];
    out.push({ k: 'op', t: f.kind === 'signal' ? 'Signal' : 'Side', xs: all.map(([to, t]) => ({ t, to, ...(to === c.op ? { on: 1 as const } : {}) })), now: f.kind === 'signal' ? all.find(x => x[0] === c.op)![1].toLowerCase() : all.find(x => x[0] === c.op)![1].toLowerCase() });
    if (f.kind === 'number' && c.v !== null) { const two = c.op === 'bt' || c.op === 'no', u = c.op === 'top' || c.op === 'bot' ? '' : unit, known = alone && (c.op === 'lt' || c.op === 'gt') ? usual(c, f) : []; out.push({ k: 'v', t: c.op === 'top' || c.op === 'bot' ? 'Stocks' : 'Value', xs: known.map(v => ({ t: value(v, u), to: v, ...(v === c.v ? { on: 1 as const } : {}) })), any: { v: known.includes(c.v) ? null : c.v, ...(u ? { u: unitT(u) } : {}) }, ...(two ? { end: { v: c.v2 } } : {}), now: [c.v, ...(two ? [c.v2] : [])].map(x => value(x, u)).join(' and ') }) }
    const back = dated(f, c) ? 'n' : c.w ? 'w' : ''; if (back) { const n = c[back as 'n' | 'w'] ?? 1; out.push({ k: back, t: 'Within', xs: USUAL_BACK.map(x => ({ t: daysT(x, c.tf), to: x, ...(x === n ? { on: 1 as const } : {}) })), any: { v: USUAL_BACK.includes(n) ? null : n }, now: `within ${daysT(n, c.tf)}` }) }
  }
  if (f.pick?.length) out.push({ k: 'pick', t: f.pick.length < 9 /* a wide name leaves twenty choices a narrow column */ && f.l.replace(/ is$|,? from$/, '').length < 17 ? f.l.replace(/ is$|,? from$/, '') : 'Which', xs: f.pick.map((x: any) => ({ t: cap(x.t), to: x.v, ...(x.v === c.pick ? { on: 1 as const } : {}) })), now: String(f.pick.find((x: any) => x.v === c.pick)?.t ?? c.pick) });
  const kin = kinOf(S, c), people = kin.length ? i.p.find(q => 'group' in q.o[0].s || 'class' in q.o[0].s || q.k === 'who') : undefined, qs = settingsOf(i), order: (Setting | null)[] = qs.some(q => q.any) ? [...qs] : [...qs.filter(q => isTime(q as never)), ...qs.filter(q => !isTime(q as never))];
  const buyers = (): void => { const now = kin.find(k => k.on); if (now) out.push({ k: 'buyer', t: 'Buyer', xs: kin.map(k => ({ t: k.t, to: k.to, ...(k.on ? { on: 1 as const } : {}) })), now: now.t.toLowerCase() }) }; if (kin.length && !people) order.splice(order.filter(q => q && isTime(q as never)).length, 0, null);
  for (const q of order) {
    if (!q || q as unknown === people) { buyers(); continue } if (!counts(q as never, f)) continue; const at = c.p[q.k] ?? q.d, { t, xs } = named(i, q, c.tf, pays), x = numbered(q, c), days = !!c.dates && (isTime(q as never) || pays && spans(q)), own = q.o[at], word = days ? shortSpan(c.dates!) : x !== null ? q.any ? own.t.replace(String(own.s[q.any[0]]), String(x)) : wordOf(q as never, x) : own.b ? `broker ${listT(c.br)}` : own.t;
    const choices = q.o.flatMap((o, n): Choice[] => o.b && n !== at ? [] /* one broker is chosen by its code */ : (o as { old?: 1 }).old ? [] : [{ t: o.b ? listT(c.br) : xs[n], to: n, ...(n === at && x === null && !days ? { on: 1 as const } : {}) }]); if (q.k === BROKERS && q.o.some(o => o.b)) choices.push({ t: 'Choose brokers…', to: '', pick: 1 });
    if (t.startsWith('Top')) { const of = (c: Choice) => c.t.replace(/^\d+ ?|s$/g, ''), at = (c: Choice) => parseInt(c.t), kinds = [...new Set(choices.filter(c => at(c) > 0).map(of))]; choices.sort((a, b) => (at(a) > 0 ? kinds.indexOf(of(a)) : 99) - (at(b) > 0 ? kinds.indexOf(of(b)) : 99) || at(a) - at(b) || 0) } /* the smallest first, whatever order the setting has them in */
    const over = pays && spans(q) || days ? spanOfRow(S, c, pays, Number(x ?? /\d+/.exec(own.t)?.[0] ?? 0) + (/ ago$/.test(own.t) ? 1 : 0)) : null; out.push({ k: `p.${q.k}`, t, xs: choices, ...(over ? { dates: x !== null ? { ...over, on: 1 as const } : over } /* any stretch at all is two days */ : { any: { v: x } }), ...(q.k === BROKERS && own.b ? { br: c.br } : {}), now: /^(?:5|9|\d+)$/.test(word) && i.id === CHANGED ? daysT(Number(word), c.tf) : /length$/i.test(q.l) ? `length ${word}` : word });
  }
  if (f.two) { const q = i.p[0]; out.push({ k: 'two', t: 'Second', xs: q.o.flatMap((o, n) => n === c.p[q.k] ? [] : [{ t: o.t, to: n, ...(n === c.two ? { on: 1 as const } : {}) }]), now: `second ${q.o[c.two]?.t}` }) }
  out.push({ k: 'tf', t: 'Candle', xs: TF.map(([to, t]) => ({ t, to, ...(to === c.tf ? { on: 1 as const } : {}) })), now: tfT(c.tf) }); return out;
}
/** a choice of a row put into a figure */
function putFig(S: Screener, c: Cond, k: string, to: unknown, end?: unknown): void {
  const f = filterOf(S, c), i = indOf(S, c);
  if (k === 'op') {
    const was = c.op, op = String(to); c.op = op; if (f.kind !== 'number') { if (dated(f, c)) c.n = Math.max(c.n, was[0] === 'x' ? c.n : 1); else c.n = 1; if (!dated(f, c)) delete c.ago; return }
    if (op === 'bt' && c.v !== null && c.v2 === null) { const v = c.v, far = Number((v === 0 ? Math.abs((f as { v?: number }).v || 1) : Math.abs(v) / 2).toPrecision(2)); [c.v, c.v2] = was === 'gt' ? [v, Number((v + far).toPrecision(6))] : [Number((v - far).toPrecision(6)), v] } else if (op !== 'bt' && op !== 'no' && c.v2 !== null) { if (op === 'lt') c.v = c.v2; c.v2 = null } return;
  }
  if (k === 'v') { c.v = number(to, 'v'); if (end !== undefined) c.v2 = number(end, 'v2'); if (c.v2 !== null && c.v2 !== undefined && c.v! > c.v2) [c.v, c.v2] = [c.v2, c.v]; return }
  if (k === 'n' || k === 'w') { c[k] = number(to, k); if (c.ago && c.ago >= c[k]!) delete c.ago; if (k === 'w' && c.times && c.times > c.w!) c.times = c.w; return } if (k === 'pick') { c.pick = String(to); return } if (k === 'two') { c.two = number(to, 'two'); return } if (k === 'tf') { c.tf = String(to); return }
  if (k === 'buyer') return asBuyer(S, c, String(to)); if (k === 'dates') { const r = to as { from: string; to: string }; c.dates = { from: String(r?.from), to: String(r?.to) } as Cond['dates']; return }
  if (k === 'br') { c.br = String(to); const q = i.p.find(q => q.k === BROKERS) ?? i.p.find(q => q.o.some(o => o.b)); if (!q) no('br', `${i.n} is of no broker by name.`); const own = q!.o.findIndex(o => o.b); if (own >= 0) c.p = { ...c.p, [q!.k]: own }; return }
  const m = /^(p|x)\.(\w+)$/.exec(k), q = m && i.p.find(q => q.k === m[2]); if (!q) return no('set', `${i.n} has no setting ${JSON.stringify(k).slice(0, 40)}.`); if (m![1] === 'p') return set(S, c, q, number(to, k));
  const y = typed(q, c, number(to, k)); if (!y) return no(k, `${q.l} takes one of its choices: ${q.o.map(o => o.t).join(', ')}.`); set(S, c, q, y.p, y.x);
}

/* ---- the other parts ---- */
const AVG_DAYS = [5, 10, 20, 60], choice = (xs: readonly (readonly [unknown, string])[], now: unknown): Choice[] => xs.map(([to, t]) => ({ t, to: to as string, ...(to === now ? { on: 1 as const } : {}) })), daysRow = (x: { days?: number; dates?: { from: string; to: string } }): Row => ({ k: 'days', t: 'Days', xs: choice(AVG_DAYS.map(n => [n, String(n)] as const), x.dates ? null : x.days), any: { v: x.dates || AVG_DAYS.includes(x.days!) ? null : x.days ?? null }, now: x.dates ? shortSpan(x.dates) : daysT(x.days ?? 0) }), clientsRow = (now?: string): Row => ({ k: 'clients', t: 'Investor', xs: choice([[null, 'All'], ['Foreign', 'Foreign'], ['Domestic', 'Domestic']], now ?? null), now: now ? `${now.toLowerCase()} investors` : 'all investors' });
/** the questions of one stock's flow (recap.ts) in its menu */
const LEAD_T: Record<Lead, string> = { buyers: 'Who is buying', paid: 'What they paid', holding: 'Are they still in', flow: 'All of it' };
const PERIODS = [['1m', '1 month'], ['3m', '3 months'], ['6m', '6 months'], ['ytd', 'This year']] as const;
/** the rows of a figure of a table: how stocks are put together in it, and its own */
function figRows(S: Screener, h: Held, s: Slot): Row[] {
  const t = h.table!, by = t.free ? t.free.by : t.shape === 'groups' ? t.by! : 'stock', many = by !== 'stock' && by !== 'broker' && by !== 'investor' && !isTimeRow(by);
  const ways = (money: boolean): Row[] => { if (!many) return []; const how = s.box.how ?? (money ? 'sum' : 'average'), xs = [...(money ? ['sum'] : []), 'average', 'median', ...(money ? ['share'] : [])]; return [{ k: 'how', t: 'Stocks', xs: choice([...new Set([...xs, how])].map(x => [x, HOW_T[x] ?? x] as const), how), now: (HOW_T[how] ?? how).toLowerCase() }] };
  const limits: Row[] = (['above', 'below'] as const).flatMap(k => typeof s.box[k] === 'number' ? [{ k, t: `Only ${k}`, xs: [], any: { v: s.box[k] as number }, now: `${k} ${num(s.box[k])}` }] : []);
  if (s.role === 'fig') { const u = unitOf(indOf(S, s.c), filterOf(S, s.c), s.c.p), own = rowsOf(S, s.c, false).filter(r => t.shape !== 'time' || r.k !== 'tf' /* a table through time is read on the days */), word = isWord(filterOf(S, s.c)); return [...own, ...(word ? [] : ways(u.startsWith('Rp') && u !== 'Rp')), ...(s.box.last ? [{ k: 'last', t: 'Each of the last', xs: choice([5, 10, 20].map(n => [n, daysT(n)] as const), s.box.last), any: { v: [5, 10, 20].includes(s.box.last) ? null : s.box.last }, now: `each of the last ${daysT(s.box.last)}` }] : s.box.every ? [{ k: 'every', t: 'Each', xs: choice([['week', 'Week'], ['month', 'Month']], s.box.every), now: `each ${s.box.every}` }] : []), ...limits] }
  if (s.role === 'over') { const tells = Object.keys(TELL).includes(s.over.tell) ? Object.entries(TELL) : []; return [...(tells.length ? [{ k: 'tell', t: 'Tell', xs: choice(tells, s.over.tell), now: TELL[s.over.tell].toLowerCase() }] : []), ...(s.c ? rowsOf(S, s.c, false).filter(r => r.k !== 'tf') : []), ...limits] }
  // one stock's flow in short (recap.ts) is of every broker: which of its questions, and over which days
  if (s.role === 'avg' && t.recap) return [{ k: 'lead', t: 'Question', xs: choice(LEADS.map(l => [l, LEAD_T[l]] as const), t.recap), now: LEAD_T[t.recap].toLowerCase() }, daysRow(s.avg)];
  if (s.role === 'avg') return [{ k: 'who', t: 'Who', xs: choice(WHO.filter(w => w === s.avg.who || w !== 'One broker' && w !== 'Every broker').map(w => [w, w === 'One broker' ? s.avg.br ?? w : w] as const), s.avg.who), now: s.avg.who === 'One broker' ? `broker ${s.avg.br}` : s.avg.who.toLowerCase() }, ...(s.avg.who === 'Foreign' || s.avg.who === 'Domestic' ? [] : [clientsRow(s.avg.clients)]), daysRow(s.avg), ...limits];
  if (s.role === 'top') { const x = s.top; return [x.held ? { k: 'side', t: 'Side', xs: choice([['loss', 'In loss'], ['gain', 'In profit']], x.held), now: x.held === 'loss' ? 'in loss' : 'in profit' } : { k: 'side', t: 'Side', xs: choice([['buy', 'Buyers'], ['sell', 'Sellers']], x.low ? 'sell' : 'buy'), now: x.low ? 'sellers' : 'buyers' }, { k: 'n', t: 'Brokers', xs: choice(Array.from({ length: MOST_NAMES }, (_, k) => [k + 1, String(k + 1)] as const), x.n), now: `${x.n} broker${x.n === 1 ? '' : 's'}` }, clientsRow(x.clients), x.held ? { k: 'period', t: 'Over', xs: choice(PERIODS, x.period), now: (PERIODS.find(p => p[0] === x.period)?.[1] ?? '').toLowerCase() } : daysRow(x)] }
  if (s.role === 'br') return [...(s.box.period ? [{ k: 'period', t: 'Over', xs: choice(PERIODS, s.box.period), now: (PERIODS.find(p => p[0] === s.box.period)?.[1] ?? '').toLowerCase() }] : [daysRow(s.box)]), ...limits]; return [];
}
function putTable(S: Screener, h: Held, s: Slot, k: string, to: unknown): void {
  if (k === 'lead' && s.role === 'avg' && h.table!.recap) { if (!LEADS.includes(to as Lead)) no('set', 'This part has no such setting.'); h.table!.recap = to as Lead; return }
  if (k === 'above' || k === 'below') { s.box[k] = number(to, k); return } if (k === 'how' && s.role === 'fig') { s.box.how = String(to); return } if ((k === 'last' || k === 'every') && s.role === 'fig') { if (k === 'last') s.box.last = number(to, k); else s.box.every = String(to); return }
  if (s.role === 'fig') return putFig(S, s.c, k, to); if (s.role === 'over') { if (k === 'tell') { s.over.tell = String(to); return } if (s.c) return putFig(S, s.c, k, to) }
  // one period and one kind of people is said of an average price, of the brokers by name or of what each broker did, in all of its columns
  const same = (s.role === 'avg' && h.table!.free ? h.table!.free.cols.flatMap(c => 'avg' in c && JSON.stringify(c.avg) === JSON.stringify(s.avg) ? [c.avg] : []) : s.role === 'br' ? h.table!.free!.cols.filter(c => 'br' in c && ('period' in c) === ('period' in s.box)) : [s.role === 'avg' ? s.avg : s.role === 'top' ? s.top : {}]) as any[];
  for (const x of same) { if (k === 'days' || k === 'x.days') { x.days = number(to, 'days'); delete x.dates } else if (k === 'clients') { if (to) x.clients = to; else delete x.clients } else if (k === 'who') { x.who = to; if (to !== 'One broker') delete x.br; if (to === 'Foreign' || to === 'Domestic') delete x.clients } else if (k === 'n') x.n = number(to, 'n'); else if (k === 'period') x.period = to; else if (k === 'side') { if (x.held) x.held = to; else if (to === 'sell') x.low = 1; else delete x.low } else no('set', 'This part has no such setting.') }
}
/** how many, above or below what, which month: what stands beside the figures of a table */
function besideRows(h: Held, k: string): Row[] {
  const t = h.table!; if (k === 'first') return [{ k: 'n', t: 'Stocks', xs: choice([1, 3, 5, 10].map(n => [n, String(n)] as const), t.first), any: { v: [1, 3, 5, 10].includes(t.first!) ? null : t.first ?? null }, now: `${t.first} stock${t.first === 1 ? '' : 's'}` }];
  if (k === 'count' && t.count) return [{ k: 'op', t: 'Days', xs: choice([['below', 'Below'], ['above', 'Above']], t.count.op), now: t.count.op }, { k: 'v', t: 'Value', xs: [], any: { v: t.count.v }, now: num(t.count.v) }];
  if (k === 'month') { const M = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December']; return [{ k: 'n', t: 'Month', xs: choice([[null, 'All'], ...M.map((m, j) => [j + 1, m.slice(0, 3)] as const)], t.month ?? null), now: t.month ? M[t.month - 1] : 'every month' }] } return [];
}
const USUAL_ROWS = ['sector', 'industry', 'index', 'group', 'stock'] as const;
function byRows(h: Held): Row[] { const t = h.table!, by = (t.free ? t.free.by : t.by ?? 'stock') as string, xs: string[] = isTimeRow(by) ? [...TIME_ROWS] : by === 'investor' || by === 'broker' ? [by] : [...USUAL_ROWS, ...(by === 'size' || by === 'all' || by === 'case' ? [by] : [])]; return [{ k: 'by', t: '', xs: choice(xs.map(x => [x, ROW_T[x] ?? x] as const), by), now: `by ${(ROW_T[by] ?? by).toLowerCase()}` }] }

/** the rows of any part, each with every choice it has, whether or not this answer can take it */
function rows(S: Screener, cat: Cat, h: Held, k: string, v: string): { title: string; rows: Row[] } | null {
  const u = h.ask.uni, one = (title: string, ...xs: Row[]) => ({ title, rows: xs }), range = (key: string, t: string, x: number | null, unit: string): Row => ({ k: key, t, xs: [], any: { v: x, u: unitT(unit) }, now: x === null ? 'none' : `${num(x)} ${unit}` });
  const s = slotOf(h, k, v); if (s && 'c' in s && s.c && s.role !== 'over') { const title = bareName(s.c, indOf(S, s.c)), own = s.role === 'fig' ? figRows(S, h, s) : rowsOf(S, s.c, s.role === 'cond'); return one(title, ...(!h.table && (s.role === 'cond' || s.role === 'col') ? [{ k: 'use', t: 'Use as', xs: choice([['cond', 'Filter'], ['col', 'Only show']], s.role), now: s.role === 'cond' ? 'filter' : 'only shown' }] : []), ...(s.role === 'rank' ? [{ k: 'dir', t: 'First', xs: choice([['high', 'Highest'], ['low', 'Lowest']], h.ask.rank!.dir), now: h.ask.rank!.dir === 'high' ? 'highest' : 'lowest' }, { k: 'many', t: 'Stocks', xs: choice([5, 10, 20, 50].map(n => [n, String(n)] as const), h.ask.rank!.n), any: { v: [5, 10, 20, 50].includes(h.ask.rank!.n) ? null : h.ask.rank!.n }, now: `first ${h.ask.rank!.n}` }] : []), ...own) }
  if (s) return s.role === 'plain' ? null : one(s.role === 'avg' ? h.table?.recap ? 'Largest buyers' : 'Average price' : s.role === 'top' ? 'Top brokers' : s.role === 'br' ? 'What each broker did' : (s as any).c ? bareName((s as any).c, indOf(S, (s as any).c)) : cap(String((s as any).over?.fig?.own ?? 'Figure')), ...figRows(S, h, s));
  if (k === 'by') return h.table ? one('One row for each', ...byRows(h)) : null; if (k === 'first' || k === 'count' || k === 'month') return h.table ? one(k === 'first' ? 'Stocks of each row' : k === 'count' ? 'Days counted' : 'Month', ...besideRows(h, k)) : null;
  if (k === 'cap') return one('Market cap', range('from', 'From', u.cap[0], 'Rp T'), range('to', 'To', u.cap[1], 'Rp T')); if (k === 'adv') return one('Value a day', range('from', 'From', u.adv, 'Rp B')); if (k === 'price') return one('Price', range('from', 'From', u.price, 'Rp'));
  if (k === 'radar' && u.radar[v]) { const r = cat.radar.find((x: any) => x.id === v) as any; return one(`Radar: ${r?.n ?? v}`, { k: 'level', t: 'Level', xs: choice((r?.lv ?? []).map((l: any) => [l[0], l[0]] as const), u.radar[v].l), now: u.radar[v].l }) }
  if (k === 'topic') { const T = TOPICS[v], is = h.ask.topics?.find(t => t.t === v)?.is; return T && h.ask.topics?.some(t => t.t === v) ? one(T.n, { k: 'is', t: 'Reads', xs: [{ t: 'Any', to: null, ...(is?.length ? {} : { on: 1 as const }) }, ...T.levels.map((l: any): Choice => ({ t: l[0], to: l[0], ...(is?.includes(l[0]) ? { on: 1 as const } : {}) }))], now: is?.length ? is.join(' or ') : 'any' }) : null }
  if (k === 'like' && h.ask.like) return one(`Like ${h.ask.like.t}`, { k: 'many', t: 'Stocks', xs: choice([5, 10, 20, 50].map(n => [n, String(n)] as const), h.ask.like.n), any: { v: [5, 10, 20, 50].includes(h.ask.like.n) ? null : h.ask.like.n }, now: `first ${h.ask.like.n}` });
  if (k === 'logic' && h.ask.conds.length > 1) return one('A stock must pass', { k: 'logic', t: '', xs: choice([['all', 'All of them'], ['any', 'Any of them'], ...(h.ask.logic === 'some' ? [['some', `At least ${h.ask.need}`] as const] : [])], h.ask.logic), now: h.ask.logic === 'all' ? 'all of them' : h.ask.logic === 'any' ? 'any of them' : `at least ${h.ask.need}` }); return null;
}

/* ---- a change ---- */
const place = (u: any, k: string): string[] => { const [not, f] = k.startsWith('not.') ? [true, k.slice(4)] : [false, k]; if (!not) return u[f] ??= []; u.not ??= {}; return u.not[f] ??= [] };
/** the request with one change in it, as this service takes it */
export async function changed(S: Screener, cat: Cat, h0: Held, ch: Change): Promise<Held> {
  const h = await changedOnly(S, cat, h0, ch), at = (c: Cond) => indOf(S, c).f.find(f => f.k === c.f), was = ownersOf<Cond>(h0.ask as never, at); let moved = false; if (!h.ask.cols?.length || ch.set === 'use') return h;
  // what stands beside a condition goes with it: "Top 6 → 3" of the loaders' line gives the line and the names of those three
  const cols = h.ask.cols.flatMap((x): typeof x[] => { const x0 = h0.ask.cols?.find(y => y.id === x.id), c0 = x0 && !('own' in x0) ? besideOf(x0, was, indOf(S, x0 as Cond).f.find(f => f.k === (x0 as Cond).f)) : undefined; if (!c0 || ch.k === 'col' && ch.v === x.id) return [x]; const c = ownersOf<Cond>(h.ask as never, at).find(y => y.id === c0.id && y.i === c0.i); moved = true; if (!c) return []; const { x: _, dates: _1, br: _2, ...rest } = x as Cond; return [{ ...rest, p: c.p, br: c.br, ...(c.x ? { x: c.x } : {}), ...(c.dates ? { dates: c.dates } : {}) } as typeof x] });
  return moved ? checked(S, { ...h, ask: { ...h.ask, cols } }) : h;
}
async function changedOnly(S: Screener, cat: Cat, h0: Held, ch: Change): Promise<Held> {
  let h = structuredClone(h0) as Held; const k = String(ch.k), v = String(ch.v ?? ''), u = h.ask.uni as any; if (ch.add && ch.c) { const a = h.ask; a.conds.push({ ...ch.c, id: a.conds.some(x => x.id === ch.c!.id) ? freeId(a.conds.map(x => x.id)) : ch.c.id }); if (ch.logic && a.conds.length > 1) { a.logic = ch.logic; a.need = ch.logic === 'some' ? Math.min(ch.need ?? 1, a.conds.length) : 1 } return checked(S, h) } if (ch.add) return checked(S, await added(S, cat, h, k, v));
  if (ch.off) {
    if (k === 'fig') { const t = h.table ?? no('k', 'This answer is no table.') as never as TableAsk, n = Number(v), many = figsOf(t).length; if (!figsOf(t)[n]) no('v', 'There is no such figure.'); if (many < 2) no('v', 'A table has at least one figure.');
      if (t.free) { const f = t.free; f.cols.splice(n, 1); for (const x of ['sort', 'say'] as const) if (f[x] !== undefined) { if (f[x] === n) delete f[x]; else if (f[x]! > n) f[x]! -= 1 } } else { const a = t.figures.length, b = a + (t.averages?.length ?? 0); if (n < a) t.figures.splice(n, 1); else if (n < b) t.averages!.splice(n - a, 1); else t.tops!.splice(n - b, 1); if (!t.averages?.length) delete t.averages; if (!t.tops?.length) delete t.tops; delete t.sort; if (!t.figures.length || !t.averages && !t.tops) delete t.lead } return checked(S, h) }
    if (k === 'first' || k === 'count' || k === 'levels') { if (!h.table) no('k', 'This answer is no table.'); delete h.table![k]; return checked(S, h) } if (k === 'as_of') { delete h.ask.as_of; return checked(S, h) } if (k === 'which') { for (const f of LISTS) u[f] = []; delete u.not; return h.table || without(h.ask, '', '') ? checked(S, h) : no('k', 'Nothing is left to look for. Change it, or ask a new question.') } if (k === 'col') { h.ask.cols = h.ask.cols?.filter(c => c.id !== v); return checked(S, h) }
    if (ch.set === 'name') { const xs = place(u, k), at = xs.indexOf(v); if (at < 0) no('v', `${v} is not there.`); xs.splice(at, 1); if (k.startsWith('not.') && !xs.length) delete u.not[k.slice(4)] } else h.ask = without(h.ask, k, v, true)!; if (!h.table && !without(h.ask, '', '')) no('k', 'Nothing is left to look for. Change it, or ask a new question.'); return checked(S, h);
  }
  if (ch.set === undefined) return no('set', 'Say what of it is to change.'); const to = ch.to, s = slotOf(h, k, v); if (ch.set === 'use') return (await usedAs(S, cat, h0, k, v, to === 'col' ? 'col' : 'cond')).h;
  if (k === 'by') return checked(S, await rowsBy(S, h, String(to) as FreeBy)); if (k === 'rank' && (ch.set === 'dir' || ch.set === 'many')) { if (ch.set === 'dir') h.ask.rank!.dir = to as 'high'; else h.ask.rank!.n = number(to, 'n') } else if (s && (s.role === 'cond' || s.role === 'col' || s.role === 'rank')) putFig(S, s.c, ch.set, to, ch.end); else if (s) putTable(S, h, s, ch.set, to);
  else if (k === 'first' || k === 'month') { if (to === null) delete h.table![k]; else h.table![k] = number(to, k) } else if (k === 'count') { if (ch.set === 'op') h.table!.count!.op = to as 'above'; else h.table!.count!.v = number(to, 'v') } else if (k === 'cap') u.cap[ch.set === 'to' ? 1 : 0] = to === null ? null : number(to, 'cap'); else if (k === 'adv' || k === 'price') u[k] = to === null ? null : number(to, k);
  else if (k === 'radar' && u.radar[v]) u.radar[v].l = String(to); else if (k === 'topic') { const T = h.ask.topics?.find(x => x.t === v) ?? no('v', 'There is no such topic.') as never; if (to === null) delete T.is; else T.is = [String(to)] as never } else if (k === 'like' && h.ask.like) h.ask.like.n = number(to, 'n'); else if (k === 'logic') { h.ask.logic = to as 'all'; if (to !== 'some') h.ask.need = 1 } else no('k', `This answer has no part ${JSON.stringify(k).slice(0, 40)}.`);
  return checked(S, h);
}
/** other rows for the same figures: as the one table, told by the display there was before where that holds it (free-said.ts) */
async function rowsBy(S: Screener, h: Held, by: FreeBy): Promise<Held> {
  const t = h.table ?? no('k', 'This answer is no table.') as never as TableAsk; if (t.shape === 'groups' && by !== 'stock' && (GROUP_ROWS as readonly string[]).includes(by)) return { ...h, table: { ...t, by: by as TableAsk['by'] } }; const b = await baseOf({ q: '', ask: h.ask, table: t } as never, S) ?? no('by', 'These figures have no other rows.') as never as NonNullable<Awaited<ReturnType<typeof baseOf>>>;
  const f = { ...b.free, by, ...(b.free.and === by ? { and: undefined } : {}) }; if (by === 'stock') f.cols = f.cols.flatMap(c => 'n' in c ? [] : [(({ how: _, ...x }) => x)(c) as FreeCol]); if (by === 'stock') delete f.and; return asOld(S, b.ask, f);
}
const freeId = (taken: (string | undefined)[]): string => { let n = 1; while (taken.includes(`h${n}`)) n++; return `h${n}` };
/** the figure an indicator starts with, and what it is held against there: as the Screener page opens it */
function start(S: Screener, cat: Cat, id: string): Cond {
  const i = cat.indicators.find(x => x.id === id) as any ?? no('v', `There is no indicator ${JSON.stringify(id).slice(0, 40)}.`), f = i.f.find((x: any) => x.k === i.d) ?? i.f[0]; if (!S.has(id) && !i.made) no('v', `${i.n} is not in the data now.`);
  const p = Object.fromEntries(i.p.map((q: any) => [q.k, q.o[q.d].b ? q.o.findIndex((o: any) => !o.b) : q.d])) as Record<string, number>; Object.assign(p, f.begin); return { id: 'x', i: id, f: f.k, op: f.op ?? (f.kind === 'number' ? 'gt' : f.kind === 'line' ? 'ab' : 'in'), v: f.kind === 'number' ? beginsAt(i, f, p) : null, v2: null, n: f.kind === 'signal' && isEvent(id, f) ? 5 : 1, p, sh: 0, br: '', two: f.two ? i.p[0].o.findIndex((_: unknown, n: number) => n !== p[i.p[0].k]) : 0, pick: firstPick(f), tf: DAY } as Cond;
}
async function added(S: Screener, cat: Cat, h: Held, k: string, v: string): Promise<Held> {
  if (k.replace('not.', '') in { only: 1, ...NAMED }) { const xs = place(h.ask.uni as any, k); if (!xs.includes(v)) xs.push(v); return h } if (k !== 'fig') no('k', 'An indicator, a stock or a list can be put beside the others.'); const c = start(S, cat, v);
  if (!h.table) { c.id = freeId(h.ask.conds.map(x => x.id)); h.ask.conds.push(c); const its = besideLine([c as never]); if (its.length && (h.ask.cols?.length ?? 0) + its.length <= MAX_FIGURES) h.ask.cols = [...h.ask.cols ?? [], ...its] as never; return h } const b = await baseOf({ q: '', ask: h.ask, table: h.table } as never, S) ?? no('k', 'This table takes no other figures.') as never as NonNullable<Awaited<ReturnType<typeof baseOf>>>, { op: _, v: _1, ...x } = c;
  // what a table says of a figure it does not take is written for the model, with the names of fields
  try { return await asOld(S, b.ask, { ...b.free, cols: [...b.free.cols, { c: { ...x, id: 'fig', op: 'gt', v: 0, v2: null, n: 1 } as Cond }] }) } catch (e) { if (!(e instanceof Refused) || /not here now/.test(e.message)) throw e; return no('v', `This table has no figure of ${indOf(S, c).n} to show. Choose another indicator.`) as never }
}
/** a condition shown beside the stocks alone, or a column that picks them */
export async function usedAs(S: Screener, cat: Cat, h0: Held, k: string, v: string, as: 'cond' | 'col'): Promise<{ h: Held; v: string }> {
  const h = structuredClone(h0) as Held, s = slotOf(h, k, v); if (!s || s.role !== k || k === as) return { h: h0, v }; const c = (s as { c: Cond }).c; if (as === 'col') { h.ask = without(h.ask, 'cond', v, true)!; if (!without(h.ask, '', '')) no('k', 'Nothing is left to look for. Change it, or ask a new question.'); h.ask.cols = [...h.ask.cols ?? [], { ...c, g: undefined, after: undefined }] as never; const x = checked(S, h); return { h: x, v: x.ask.cols!.at(-1)!.id } }
  const y = start(S, cat, c.i), f = filterOf(S, c) as any, id = freeId(h.ask.conds.map(x => x.id)); h.ask.cols = h.ask.cols!.filter(x => x.id !== v); h.ask.conds.push({ ...c, id, op: f.op ?? y.op, v: f.kind === 'number' ? beginsAt(indOf(S, c) as never, f, c.p) : null, v2: null, n: f.kind === 'signal' && isEvent(c.i, f) ? 5 : 1 }); return { h: checked(S, h), v: id };
}

/** What the window of the "+" is made of: every indicator there is, by its name on a chip, with the words it is found by, and those most questions are about (the picture of EXEC UD1175) */
export interface Adds { often: string[]; all: { i: string; n: string; s: string; y: string[]; sub: string }[] }
const OFTEN = ['I13', 'fnet', 'I37', 'FL51'];
export function addsOf(S: Screener): Adds { const all = (S.indicators() as any[]).filter(i => (S.has(i.id) || i.made && !!S.deals) && !i.p.some((q: Setting) => q.o.every(o => o.b)) /* of a broker that has to be named first */).map(i => ({ i: i.id, n: i.h, s: i.s ?? i.h, y: [...new Set([i.n, ...(i.y ?? [])])].filter((t: string) => t !== i.h), sub: i.sub })); return { often: OFTEN.filter(i => all.some(x => x.i === i)), all } }

/* ---- the menu ---- */
/** what may stand in place of a part: no choice that this answer does not take */
export async function menuOf(S: Screener, cat: Cat, h: Held, k: string, v: string): Promise<Menu> {
  const list = k.replace('not.', ''), u = h.ask.uni as any; if ((LISTS as readonly string[]).includes(list)) { const called = new Map(S.called().map(l => [l.code, l.name])), of = (x: any, pre: string): NonNullable<Menu['which']> => LISTS.flatMap(f => (x?.[f] ?? []).map((n: string) => ({ k: pre + f, v: n, t: f === 'only' ? n : called.get(n) ?? n, ...(f === 'only' ? { name: S.name(n) } : {}), ...(pre ? { not: 1 as const } : {}) }))); return { title: 'Which stocks', rows: [], which: [...of(u, ''), ...of(u.not, 'not.')] } }
  const x = rows(S, cat, h, k, v) ?? no('k', 'This part has nothing to choose from.') as never as NonNullable<ReturnType<typeof rows>>, out: Row[] = [], takes = async (set: string, to: unknown): Promise<boolean> => { try { await changed(S, cat, h, { k, v, set, to }); return true } catch (e) { if (e instanceof Refused) return false; throw e } };
  for (const r of x.rows) { const xs: Choice[] = []; for (const c of r.xs) if (c.on || c.pick || await takes(r.k, c.to)) xs.push(c); let any = r.any; if (any && r.xs.length && r.k !== 'v') { const own = r.xs.map(c => Number(/^\d+/.exec(c.t)?.[0])).filter(Number.isFinite), probe = own.length > 1 ? [...own.map(n => n + 1), 2].find(n => n > 0 && !own.includes(n)) : undefined, key = r.k.replace(/^p\./, 'x.'); if (probe === undefined || any.v === null && !await takes(key, probe)) any = undefined } if (xs.length > 1 || any) out.push({ ...r, xs, any }) }
  return { title: x.title, rows: out };
}

/* ---- the calculator ---- */
/** what was changed in a question of the calculator, whose parts have their menus by themselves (measure.ts): part by part where they stand as they stood, else what went and what came */
export const handOfParts = (a: readonly { k: string; text: string }[], b: readonly { k: string; text: string }[]): Hand[] => a.length === b.length && a.every((x, k) => x.k === b[k].k) ? a.flatMap((x, k) => x.text === b[k].text ? [] : [{ t: `${x.text} → ${b[k].text}` }]) : [...a.filter(x => !b.some(y => y.text === x.text)).map(x => ({ t: `${x.text} taken off` })), ...b.filter(y => !a.some(x => x.text === y.text)).map(y => ({ t: `${y.text} added` }))];

/* ---- what was changed ---- */
const textOf = (S: Screener, c: Cond, r: Row[]) => { const at = (k: string) => r.find(x => x.k === k)?.now, f = filterOf(S, c); return [bareName(c, indOf(S, c)), ...(f.kind === 'number' ? [at('op'), at('v')] : [])].filter(Boolean).join(' ') };
/** What a new answer has again of what was changed by hand above it: a condition taken off that stands there, a setting that is the old one. In the words of its chip */
export function backOf(S: Screener, now: Held, hand: readonly Hand[]): string[] {
  const cs: { c: Cond; r: Row[]; use?: string }[] = [...now.ask.conds.map(c => ({ c, r: rowsOf(S, c, true), use: 'filter' })), ...(now.ask.cols ?? []).flatMap(c => 'own' in c ? [] : [{ c: c as Cond, r: rowsOf(S, c, false) }]), ...(now.table ? figsOf(now.table).flatMap(s => 'c' in s && s.c ? [{ c: s.c, r: figRows(S, now, s) }] : []) : [])], u = now.ask.uni, names = [...u.only, ...u.sec, ...u.ind, ...u.idx, ...u.grp], called = new Map(S.called().map(l => [l.code, l.name]));
  return [...new Set(hand.flatMap(h => {
    const gone = /^(?:column )?(.*) taken off$/.exec(h.t)?.[1], [from, to] = h.t.split(' → '); if (gone !== undefined) return cs.some(({ c, r }) => gone === textOf(S, c, r) || gone === bareName(c, indOf(S, c))) || names.some(n => gone === n || gone === called.get(n)) ? [gone] : []; if (!h.of || to === undefined) return [];
    return cs.some(({ c, r, use }) => { const at = (k: string) => r.find(x => x.k === k)?.now, its = [...r.map(x => x.now), `${at('op')} ${at('v')}`, use]; return bareName(c, indOf(S, c)) === h.of && its.includes(from) }) ? [`${h.of}: ${from}`] : [];
  }))];
}
/** "below 60 → 50": the word both begin with is said once */
const arrow = (a: string, b: string): string => { const w = /^([a-z][a-z ]*) (?=\S)/i.exec(a)?.[1]; return w && b.startsWith(`${w} `) ? `${a} → ${b.slice(w.length + 1)}` : `${a} → ${b}` };
/** From the first request to the one that stands now, whatever lay between them (EXEC UD1174, gap 2): each line in the words of its menu */
export function handOf(S: Screener, cat: Cat, first: Held, now: Held): Hand[] {
  const out: Hand[] = [], a = first.ask, b = now.ask, called = new Map(S.called().map(l => [l.code, l.name]));
  for (const f of LISTS) for (const pre of ['', 'not.']) { const get = (x: Ask): string[] => (pre ? (x.uni.not as any)?.[f] : (x.uni as any)[f]) ?? [], x = get(a), y = get(b), name = (n: string) => `${pre ? 'not ' : ''}${f === 'only' ? n : called.get(n) ?? n}`, gone = x.filter(n => !y.includes(n)), more = y.filter(n => !x.includes(n)); if (gone.length) out.push({ t: gone.length > 1 && f === 'only' ? `${gone.length} stocks taken off` : `${gone.map(name).join(', ')} taken off` }); if (more.length) out.push({ t: `${more.map(name).join(', ')} added` }) }
  const days = (t: string) => t.replace(/\bcandle(s?)\b/, 'day$1') /* as many of them, on other candles */, same = (of: string, x: Row[], y: Row[]) => { for (const r of y) { const w = x.find(q => q.k === r.k); if (w && days(w.now) !== days(r.now) && !(r.k === 'op' && y.some(q => q.k === 'v'))) out.push({ of, t: r.k === 'v' ? arrow([x.find(q => q.k === 'op')?.now, w.now].filter(Boolean).join(' '), [y.find(q => q.k === 'op')?.now, r.now].filter(Boolean).join(' ')) : arrow(w.now, r.now) }); else if (w && r.k === 'v' && x.find(q => q.k === 'op')?.now !== y.find(q => q.k === 'op')?.now) out.push({ of, t: `${x.find(q => q.k === 'op')?.now} → ${y.find(q => q.k === 'op')?.now} ${r.now}` }) } };
  const both = <T>(xs: T[], ys: T[], key: (x: T) => string, met: (x: T, y: T) => void, gone: (x: T) => void, more: (y: T) => void) => { const left = [...xs], pairs: [T, T][] = [], rest: T[] = []; for (const y of ys) { const at = left.findIndex(x => key(x) === key(y)); if (at < 0) rest.push(y); else pairs.push([left.splice(at, 1)[0], y]) } for (const [x, y] of pairs) met(x, y); left.forEach(gone); rest.forEach(more) };
  const keyed = (c: Cond) => kinOf(S, c)[0]?.to ?? `${c.i}.${c.f}`, cond = (c: Cond) => rowsOf(S, c, true), colN = (c: any) => 'own' in c ? String(c.own) : bareName(c, indOf(S, c));
  const shown = (x: Ask) => (x.cols ?? []).filter(c => !(c as { off?: 1 }).off && ('own' in c || !besideOf(c, ownersOf<Cond>(x as never, y => indOf(S, y).f.find(f => f.k === y.f)), indOf(S, c as Cond).f.find(f => f.k === (c as Cond).f)))) /* what stands beside a condition is told with it */, figs = (x: Ask) => shown(x).filter((c): c is Cond & { id: string } => !('own' in c));
  // a condition that is only shown now, and a column that picks the stocks
  const turned = (xs: Cond[], ys: Cond[], gone: (x: Cond) => boolean, came: (y: Cond) => boolean, t: string) => xs.flatMap(x => { const y = gone(x) ? ys.find(y => came(y) && keyed(y) === keyed(x)) : undefined; if (!y) return []; const of = bareName(y, indOf(S, y)); out.push({ of, t }); same(of, rowsOf(S, x, false), rowsOf(S, y, false)); return [x, y] });
  const less = new Set<unknown>([...turned(a.conds, figs(b), x => !b.conds.some(y => y.id === x.id && keyed(y) === keyed(x)), y => !figs(a).some(z => keyed(z) === keyed(y)), 'filter → only shown'), ...turned(figs(a), b.conds, x => !figs(b).some(y => keyed(y) === keyed(x)), y => !a.conds.some(z => z.id === y.id && keyed(z) === keyed(y)), 'only shown → filter')]), rest = <T,>(xs: readonly T[]): T[] => xs.filter(x => !less.has(x));
  both(rest(a.conds), rest(b.conds), c => `${c.id} ${keyed(c)}`, (x, y) => same(bareName(y, indOf(S, y)), cond(x), cond(y)), x => out.push({ t: `${textOf(S, x, cond(x))} taken off` }), y => out.push({ t: `${textOf(S, y, cond(y))} added` }));
  both(rest(shown(a)), rest(shown(b)), c => 'own' in c ? c.own : keyed(c), (x, y) => { if (!('own' in x) && !('own' in y)) same(bareName(y, indOf(S, y)), rowsOf(S, x, false), rowsOf(S, y, false)) }, x => out.push({ t: `column ${colN(x)} taken off` }), y => out.push({ t: `column ${colN(y)} added` }));
  for (const [k, v] of [['rank', ''], ['like', ''], ['cap', ''], ['adv', ''], ['price', ''], ...Object.keys(a.uni.radar).map(r => ['radar', r]), ...(a.topics ?? []).map(t => ['topic', t.t])] as [string, string][]) { const there = (x: Held) => k === 'rank' ? !!x.ask.rank : k === 'like' ? !!x.ask.like : k === 'cap' ? x.ask.uni.cap.some(n => n !== null) : k === 'adv' || k === 'price' ? x.ask.uni[k] !== null : k === 'radar' ? !!x.ask.uni.radar[v] : !!x.ask.topics?.some(t => t.t === v), x = there(first) ? rows(S, cat, first, k, v) : null, y = there(now) ? rows(S, cat, now, k, v) : null; if (x && y) same(x.title, x.rows, y.rows); else if (x) out.push({ t: `${x.title} taken off` }); else if (y) out.push({ t: `${y.title} added` }) }
  if (a.logic !== b.logic && b.conds.length > 1 && a.conds.length > 1) out.push({ t: b.logic === 'all' ? 'any of them → all of them' : 'all of them → any of them' });
  if (first.table && now.table) {
    const [x, y] = [byRows(first)[0].now, byRows(now)[0].now]; if (x !== y) out.push({ t: `${x} → ${y}` }); const key = (s: Slot) => 'c' in s && s.c ? keyed(s.c) : `${s.role} ${s.role === 'br' ? s.box.br : s.role === 'avg' ? s.box.of ?? '' : s.role === 'over' ? s.over.fig.own : s.role === 'plain' ? JSON.stringify(s.box) : ''}`, name = (h: Held, s: Slot) => 'c' in s && s.c ? bareName(s.c, indOf(S, s.c)) : s.role === 'avg' ? h.table?.recap ? 'largest buyers' : `average price${s.box.of ? ` (${s.box.of})` : ''}` : s.role === 'top' ? 'top brokers' : s.role === 'br' ? `broker ${s.box.br}` : 'a figure';
    both(figsOf(first.table).map(s => ({ s, h: first })), figsOf(now.table).map(s => ({ s, h: now })), z => key(z.s), (p, q) => { const [m, n] = [figRows(S, p.h, p.s), figRows(S, q.h, q.s)]; same(name(q.h, q.s), m.filter(r => n.some(z => z.k === r.k)), n) }, z => out.push({ t: `${name(z.h, z.s)} taken off` }), z => out.push({ t: `${name(z.h, z.s)} added` }));
    for (const k of ['first', 'count', 'month'] as const) { const has = (h: Held) => h.table![k] !== undefined; if (has(first) && !has(now)) out.push({ t: `${besideRows(first, k)[0]?.now ?? k}${k === 'first' ? ' in each' : ''} taken off` }); else if (has(first) && has(now)) same('', besideRows(first, k), besideRows(now, k)) }
  }
  return out.filter((x, k) => out.findIndex(y => y.t === x.t && y.of === x.of) === k);
}
