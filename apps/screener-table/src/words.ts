/* What a condition says, in a few words: the chips under an answer of the AI Screener ("RSI 14 below 60", "Bullish Flag on 4h, in play"). They are written from the condition that was asked, never by the
   model, so a person sees what the question was read as. The names are the catalog's own. */
import { USUAL_PAST, asAsked, withNumbers } from './exact.ts';
import { besides } from './marks.ts';
import type { Range } from './flows.ts';
import { CHANGED, codesOf, isTime, sumsOf } from './sums.ts';
import { DAY, unitOf, type Filter, type Ind } from './keys.ts';
import { optT } from '../../edge-bff/screener2/src/tf.ts';
import { ACTIVE, isPattern } from './patterns.ts';
import { GROUPS, MENU, OWN, firstOf, named, ownOf, startOf, type ColTold, type Figure, type Own } from '../../edge-bff/shared/screen-columns.ts';
import type { Ask, Avg, Cond, Col, RefFigure, Uni } from './screen.ts';
import { chipsOf } from './topics.ts';
import { RADAR } from '../../edge-bff/ai_screener/src/without.ts';
import { sideOf, after, partsOf, ranks } from '../../edge-bff/shared/screen-parts.ts';
export interface Words { id: string; /** the chip */ text: string; /** the head of its column */ head: string; kind: 'number' | 'line' | 'signal' | 'pattern'; unit: string; tf: string; /** a state that is on or not, no event of a day */ st?: 1; /** asked that it is not so: a stock found has no day of it */ not?: 1; /** read on candles, which its badge names */ on?: 1; /** a figure without decimals: a place in a list */ whole?: 1; /** a figure of the stock's industry: the table names that beside it, not the sector */ industry?: 1; /** the chip on a page, where it is shorter than `text`: two days as "1–23 Dec" */ say?: string; /** a figure less another: the head and the days of each, for a table that shows both beside each other */ pair?: [Head, Head]; /** on how many candles it is counted (`times`): the column tells on how many of them it held */ of?: number; /** its figure is one that every row has a column of (shared/screen-columns.ts OWN) */ own?: Own; /** the average it is compared with: of which group, how much and of how many stocks */ avg?: { of: string; v: number | null; n: number } }
/** the head of a column in two lines: the figure, and over which days or whose it is */
export interface Head { head: string; sub: string }
/** a part of the market the screen is narrowed to: where it stands in the request (`uni[k]`, its value `v` in a list) and its chip */
export interface Part { k: string; v: string; text: string; /** nothing to take off by itself */ fix?: 1; /** what it stands for, line by line */ tip?: string; /** of the Radar's lists told as one part: each list, its name and what is asked of it */ lists?: { id: string; n: string; text: string }[] }

const TF: Record<string, string> = { [DAY]: '1D' }, tfOf = (tf: string) => TF[tf] ?? tf, step = (tf: string, n: number) => `${n} ${tf === DAY ? 'day' : 'candle'}${n === 1 ? '' : 's'}`, plain = (x: number) => x.toLocaleString('en-US', { maximumFractionDigits: 6 }).replace('-', '−');
const date = (d: string) => new Date(d + 'T00:00:00Z').toLocaleDateString('en-GB', { weekday: 'short', day: 'numeric', month: 'short', timeZone: 'UTC' }).replace(',', '');
const value = (x: number | null, u: string) => x === null ? '' : x === 0 ? '0' : u.startsWith('US$') ? `${x < 0 ? '−' : ''}$${plain(Math.abs(x))}${u.slice(4)}` : u.startsWith('Rp') ? `Rp ${plain(x)}${u.slice(3)}` : u === '%' || u === '×' ? plain(x) + u : plain(x) + (u ? ` ${u}` : ''), OP: Record<string, string> = { gt: 'above', lt: 'below', bt: 'between', no: 'outside', xu: 'crossed above', xd: 'crossed below', ab: 'above', be: 'below' };
/** two days as a stretch of time: "2 Mar to 29 May 2026, 54 days" */
export const spanOf = (r: Range): string => { const day = (d: string, year: boolean) => new Date(d + 'T00:00:00Z').toLocaleDateString('en-GB', { day: 'numeric', month: 'short', ...(year ? { year: 'numeric' } : {}), timeZone: 'UTC' }).replace('Sept', 'Sep'); return `${day(r.from, r.from.slice(0, 4) !== r.to.slice(0, 4))} to ${day(r.to, true)}, ${r.sessions} trading ${r.sessions === 1 ? 'day' : 'days'}` };
/** two days as short as a chip has room for: "1–23 Dec", "1 Jul–30 Sep"; with its year where that is not the year of `now`, the newest day */
export const shortSpan = (r: { from: string; to: string }, now = ''): string => { const [y, m, d] = r.from.split('-'), [Y, M, D] = r.to.split('-'), mon = (x: string) => 'Jan Feb Mar Apr May Jun Jul Aug Sep Oct Nov Dec'.split(' ')[Number(x) - 1], year = Y === now.slice(0, 4) ? '' : ` ${Y}`; return r.from === r.to ? `${+D} ${mon(M)}${year}` : `${+d}${y === Y && m === M ? '' : ` ${mon(m)}${y === Y ? '' : ` ${y}`}`}–${+D} ${mon(M)}${year}` };
const spans = (c: Cond): Range[] => [c.dates, c.with?.c.dates].filter((r): r is Range => !!r);
/** a text with its stretches of days in short */
export const brieflyOf = (t: string, c: Cond, now = ''): string => spans(c).reduce((s, r) => s.replaceAll(spanOf(r), shortSpan(r, now)), t);
/** the types of brokers are those of today, whatever days a figure is of: told wherever it is of days before the newest (the user 2026-12-28, UD992) */
export const TYPES_TODAY = 'based on current broker type';
/** whether a figure is of brokers by their type: a choice of it names one, or the indicator is always of them (`types`) */
export const byType = (i: { types?: 1; p: any[] }, p: Record<string, number>): boolean => !!i.types || i.p.some(q => { const s = q.o[p[q.k]].s; return typeof s.class === 'string' || s.group === 'inst' || s.group === 'retail' });
const earlier = (c: Cond): boolean => !!(c.back || c.dates || c.w && c.w > 1 || c.n > 1 || c.op[0] === 'x' || c.sh || c.past || c.ref?.d);
/** one broker, or several counted as one: "brokers AK + BK + RX" */
const brokers = (br: string): string => { const xs = codesOf(br); return xs.length > 1 ? `brokers ${xs.join(' + ')}` : `broker ${br}` };
/** settings a reader needs even when they are the default ones: whose trades, over how long. The market is told where it is not the usual one, the regular market: a crossing in Nego is in the figure then, also of one that has no other (FL56) */
const ALL = 'All markets', TOLD = /^(who|window|group|since|top|anchor|period|against)$/;
/** the group an average is of: a list's name (screen.ts meta.lists has a group's), else the name itself */
const groupOf = (a: Avg, called: Map<string, string>) => a.k === 'all' ? 'every stock' : a.k === 'own_sec' ? 'its own sector' : a.k === 'own_ind' ? 'its own industry' : a.k === 'set' ? a.n.split(',').join(', ') : a.k === 'idx' ? `the stocks in ${called.get(a.n) ?? a.n}` /* each counted the same: not the index's own figure */ : called.get(a.n) ?? a.n;
function name(i: Ind & { p: any[] }, c0: Cond): { len: string; rest: string[] } {
  const c = withNumbers(i, c0);
  // a change of the price is told as one, over how long beside it, as a person says it: "Price change (5 days)"
  if (i.id === CHANGED) return { len: '', rest: [c.dates ? spanOf(c.dates) : step(c.tf, Number(i.p[0].o[c.p[i.p[0].k]].t))] };
  const own = i.p.filter(p => !(p as any).len && !(p as any).as).filter(p => TOLD.test(p.k) || c.p[p.k] !== p.d || c.x?.[p.k] !== undefined || p.k === 'board' && p.o[c.p[p.k]].t === ALL).map(p => c.dates && isTime(p) ? spanOf(c.dates) : p.o[c.p[p.k]].b ? brokers(c.br) : optT(p.o[c.p[p.k]] as any, c.tf)); if (c.as) own.push(...besides(i, c.as)); if (earlier(c) && byType(i as any, c.p)) own.push(TYPES_TODAY); return { len: i.p.filter(p => (p as any).len).map(p => p.o[c.p[p.k]].t).join(' '), rest: own };
}
/** an indicator's name with the filter's: a filter that begins with the indicator's name is said once ("Profit or loss, Rp") */
const both = (i: Ind & { h: string; f: Filter[] }, f: Filter & { alone?: 1 }, len: string): string => { const title = `${i.h}${len ? ` ${len}` : ''}`; return i.f.length === 1 || f.l === i.h ? title : f.alone || !len && f.l.startsWith(`${i.h},`) ? f.l : `${title}: ${f.l}` };
/** a setting that says what the name is of (`as`: "Sector") puts its choice into the name: "Industry gain vs IHSG", and is not told beside it */
const naming = <T extends Ind & { p: any[] }>(i0: T, c0: Cond): T => { const c = withNumbers(i0, c0), i = asAsked(i0, c); const called = (t: string) => ({ ...i, h: t, n: t, s: t, f: (i as any).f.map((f: Filter) => f.k === c.f ? { ...f, l: t } : f) }); if (i.id === CHANGED) return called('Price change');
  // what one broker bought less what it sold, in rupiah, is its net buying, whichever indicator has it
  if (c.br && c.p) { const s = sumsOf(i.id, c.f, Object.assign({}, ...i.p.map(q => q.o[c.p[q.k]]?.s))); if (s?.one && !s.of) return called('Net buying') } const as = (i.p as (Ind['p'][number] & { as?: string })[]).find(p => p.as && c.p[p.k] !== p.d); if (!as) return i; const to = as.o[c.p[as.k]].t as string, put = (t: string) => t.replace(new RegExp(as.as!, 'gi'), m => m[0] === m[0].toUpperCase() ? to : to.toLowerCase()); const x = i as any; return { ...x, h: put(x.h), ...(x.s ? { s: put(x.s) } : {}), f: x.f.map((f: Filter) => ({ ...f, l: put(f.l) })) } };
/** the unit of the figure a condition has: a place among stocks is a percent of them */
export const unitIn = (i: Ind, f: Filter, c: Cond): string => { const u = unitOf(i, f, c.p); return c.place ? '%' : c.with?.how === 'per' ? u.startsWith('Rp') ? '%' : '×' : u };
const placeT = (c: Cond, lists?: Map<string, string>) => `place among ${c.place!.k === 'all' ? 'all stocks' : groupOf(c.place!, lists ?? new Map())}`;
/** a figure by its name, without what it is compared with: "Net buying in a row (Foreign)" */
export function titleOf(c: Cond, i0: Ind & { h: string; f: Filter[] }, lists?: Map<string, string>, inds?: Map<string, any>): string {
  if (c.with) { const o = c.with.c, i1 = inds?.get(o.i) ?? i0; return `${titleOf({ ...c, with: undefined, place: undefined }, i0)} ${c.with.how === 'minus' ? 'minus' : unitOf(i0, i0.f.find(x => x.k === c.f)!, c.p).startsWith('Rp') ? 'as % of' : 'divided by'} ${titleOf(o, i1)}${c.place ? `, ${placeT(c, lists)}` : ''}` } const i = naming(i0 as any, c) as typeof i0, f = i.f.find(x => x.k === c.f)!, { len, rest } = name(i as any, c); return `${both(i, f, len)}${rest.length ? ` (${rest.join(', ')})` : ''}${c.tf === DAY ? '' : ` on ${tfOf(c.tf)}`}${c.place ? `, ${placeT(c, lists)}` : ''}` }
/** a figure as the head of a column: its short name, and under it what of its settings a reader needs */
export function headOf(c: Cond, i0: Ind & { h: string; s?: string; f: Filter[] }, now = ''): Head { const i = naming(i0 as any, c) as typeof i0, f = i.f.find(x => x.k === c.f)!, { len, rest } = name(i as any, c); return { head: `${i.f.length === 1 ? i.s ?? i.h : f.l}${len ? ` ${len}` : ''}`, sub: rest.filter(t => t !== TYPES_TODAY && t !== ALL).map(t => brieflyOf(t, c, now)).join(', ') } }
/** the words of a condition for a page: its days in short; of a figure less another both heads; and on how many candles it is counted */
function short(w: Words, c: Cond, inds: Map<string, any>, now: string): Words {
  const out: Words = { ...w }, i = inds.get(c.i), plain0 = c.with?.how === 'minus' && !c.place && !c.avg && !c.ref; if (c.dates && !c.with && !w.head.endsWith(')')) out.head = `${w.head} (${shortSpan(c.dates, now)})`; let say = brieflyOf(w.text, c, now);
  if (plain0) { const o = c.with!.c, a = headOf(c, i, now), b = headOf(o, inds.get(o.i), now); out.pair = [a, b];
    // the same figure of two stretches of days, or of two kinds of people: said once, and what differs beside it
    if (o.i === c.i && o.f === c.f && (c.op === 'gt' || c.op === 'lt') && c.v === 0 && a.sub && b.sub && a.sub !== b.sub) say = `${titleOf({ ...c, with: undefined }, i).replace(/ \([^()]*\)$/, '')}: ${a.sub} ${c.op === 'gt' ? 'above' : 'below'} ${b.sub}` }
  if (c.times) { out.of = c.w; out.head = `Days ${OP[c.op]} ${c.op === 'bt' || c.op === 'no' ? `${value(c.v, w.unit)} ${c.op === 'bt' ? 'and' : 'to'} ${value(c.v2, w.unit)}` : value(c.v, w.unit)} (last ${step(c.tf, c.w!)})` }
  return say === w.text ? out : { ...out, say };
}
/** a figure as it is said, three digits of it: "53.7%", "Rp 12.3 B" */
export const figureOf = (v: number, i: Ind & { f: Filter[] }, f: Filter, c: Cond): string => value(Math.abs(v) >= 1000 ? Math.round(v) : Number(v.toPrecision(3)), unitOf(i, f, c.p));
export function wordsOf(c: Cond, i0: Ind & { h: string; s?: string; f: Filter[] }, many: boolean, lists: Map<string, string>, avg?: { v: number | null; n: number }, ref?: RefFigure, inds?: Map<string, any>): Words {
  const i = naming(i0 as any, c) as typeof i0, f = i.f.find(x => x.k === c.f)!, unit = unitIn(i, f, c), { len, rest } = name(i as any, c), on = c.tf !== DAY || many ? ` on ${tfOf(c.tf)}` : '', back = (n: number) => n === 1 ? c.tf === DAY ? 'today' : 'on the last candle' : `in the last ${step(c.tf, n)}`, base = { id: c.id, unit, tf: c.tf, ...((i0 as any).g === 'Technical' || (i0 as any).g === 'Candlestick patterns' || isPattern(i0.id) ? { on: 1 as const } : {}), ...((f as any).whole ? { whole: 1 as const } : {}), ...(i.p.some(p => p.o[c.p[p.k]].s.group === 'industry') ? { industry: 1 as const } : {}), ...((own => own ? { own } : {})(f.kind === 'number' && !c.past && !c.place && !c.times ? ownOf(c, i0 as any) : null)) };
  // on one of the newest so many candles, where that is asked of a number, a line or a pattern (`w`)
  const held = c.times ? `, on ${c.times === c.w ? `all ${c.w}` : `${c.times} or more`} of the last ${step(c.tf, c.w!)}` : c.w ? `, on one of the last ${step(c.tf, c.w)}` : '';
  // two figures together are told in full, for neither alone is the one in the column
  if (c.with) { const t = titleOf({ ...c, place: undefined }, i0, lists, inds), whole = { ...base, kind: 'number' as const, head: c.with.how === 'minus' ? 'Difference' : unit === '%' ? 'Share' : 'Ratio' }, lim = c.avg ? `the average of ${groupOf(c.avg, lists)}` : c.ref ? c.ref.t : c.op === 'bt' || c.op === 'no' ? `${value(c.v, unit)} ${c.op === 'bt' ? 'and' : 'to'} ${value(c.v2, unit)}` : value(c.v, unit); if (!ranks(c) && !c.place) return { ...whole, text: `${t} ${c.avg || c.ref ? sideOf(c, v => value(v, unit)) : OP[c.op]} ${lim}${held}` } }
  // the head of a number: a change says that it is one
  const headOf = `${i.f.length === 1 ? i.s ?? i.h : f.l}${c.sh ? ` (${c.sh}-${c.tf === DAY ? 'day' : 'candle'} change)` : ''}`;
  const none = c.op === 'out' ? { not: 1 as const } : {}; if (isPattern(i.id)) return { ...base, ...none, kind: c.op === 'out' ? 'signal' : 'pattern', head: c.op === 'out' ? i.n : 'Stage', text: `${c.op === 'out' ? 'No ' : ''}${i.n} on ${tfOf(c.tf)}, ${c.pick === ACTIVE ? 'still active' : c.pick === 'awaiting' ? 'awaiting breakout' : c.pick === 'reached' ? 'target reached' : (f.pick!.find(p => p.v === c.pick)?.t ?? c.pick).toLowerCase()}${c.w ? `, ${c.pick === 'confirmed' || c.pick === 'reached' ? 'broke out' : 'first seen'} ${back(c.w)}` : ''}` };
  const who = rest.length ? ` (${rest.join(', ')})` : '', title = `${i.h}${len ? ` ${len}` : ''}`, one = i.f.length === 1;
  if (f.kind === 'signal') return { ...base, ...none, ...(f.st && c.n === 1 ? { st: 1 as const } : {}), kind: 'signal', head: i.s && i.s.length < 18 ? i.s : 'Seen', text: `${title}${(one || f.l === i.h) && !f.pick ? '' : `: ${one ? '' : f.l}${f.pick ? `${one ? '' : ' '}${f.pick.find(p => p.v === c.pick)?.t ?? ''}` : ''}`}${who}${on}${c.op === 'out' ? `: not ${f.st && c.n === 1 ? 'now' : back(c.n)}` : f.st && c.n === 1 ? '' : `, ${back(c.n)}`}` };
  if (f.kind === 'line') { const two = f.two ? i.p[0].o[c.two].t : '', side = f.two ? `${i.h} ${len} ${OP[c.op]} ${i.h} ${two}` : f.b === i.h ? `${f.a} ${OP[c.op]} ${title}` : f.a === 'Price' || f.a === i.h || f.a === 'Volume' ? `${f.a} ${OP[c.op]} ${f.b}${f.a === i.h || one ? '' : ` of ${title}`}` : `${title}: ${f.a} ${OP[c.op]} ${f.b}`; return { ...base, kind: 'line', head: f.two ? 'Gap' : `vs ${f.b}`.length < 18 ? `vs ${f.b}` : 'Gap', text: `${side}${who}${on}${c.op[0] === 'x' ? `, ${back(c.n)}` : held}` } }
  const named = c.with ? titleOf({ ...c, place: undefined }, i0, lists, inds) : `${both(i, f, len)}${who}${on}`;
  // its place among stocks in place of the figure
  if (c.place && !ranks(c)) { const of = c.op === 'gt' ? `over ${plain(c.v!)}%` : c.op === 'lt' ? `under ${plain(c.v!)}%` : c.op === 'bt' ? `${plain(c.v!)}% to ${plain(c.v2!)}%` : `under ${plain(c.v!)}% or over ${plain(c.v2!)}%`; return { ...base, kind: 'number', head: `${headOf}, ${placeT(c, lists)}`, text: `${named} higher than that of ${of} of ${c.place.k === 'all' ? 'all stocks' : c.place.k === 'idx' ? groupOf(c.place, lists) : `the stocks of ${groupOf(c.place, lists)}`}` } }
  // the first so many by it: of all stocks, or of those that pass the rest (UD972)
  if (ranks(c)) return { ...base, unit: c.past === 'sd' ? 'SD' : c.past === 'pct' ? '%' : unit, kind: 'number', head: c.past ? `${i.f.length === 1 ? i.s ?? i.h : f.l} vs its past` : headOf, text: `${named}${c.place ? `, ${placeT(c, lists)}` : ''}${c.sh ? `, change over ${step(c.tf, c.sh)}` : c.past ? ' against its own past' : ''}: among the ${plain(c.v ?? 0)} ${c.op === 'top' ? 'highest' : 'lowest'}${after(c) ? ' of those that pass the rest' : ''}` };
  // against its own past: said as a person says it, "the highest 10% of its last 40 days", with how far it stands as the figure of its column
  if (c.past) { const [, days] = f.past?.[c.past] ?? USUAL_PAST.sd, at = `${both(i, f, len)}${who}${on} `, its = `its last ${days} days`, k = plain(c.v ?? 0); return { ...base, unit: c.past === 'sd' ? 'SD' : c.past === 'pct' ? '%' : unit, ...(c.past === 'avg' ? { avg: { of: `its own ${days} days`, v: null, n: 0 } } : {}), kind: 'number', head: c.past === 'avg' ? headOf : `${i.f.length === 1 ? i.s ?? i.h : f.l} vs its past`,
    text: `${at}${c.past === 'avg' ? `${sideOf(c, v => value(v, unit))} its ${days}-day average` : c.past === 'pct' ? c.op === 'gt' ? `in the highest ${plain(100 - c.v!)}% of ${its}` : `in the lowest ${k}% of ${its}` : c.op === 'no' ? `more than ${k} SD from the average of ${its}` : `more than ${k} SD ${OP[c.op]} the average of ${its}`}${c.n > 1 ? `, on one of the last ${c.n} days` : ''}` } }
  // against one stock: as much or more, as little or less, with that figure and its day
  if (c.ref) { const day = c.ref.d || ref?.old ? `, ${ref?.day ? date(ref.day) : `${step(c.tf, c.ref.d)} ago`}` : ''; return { ...base, kind: 'number', head: headOf, text: `${both(i, f, len)}${who}${on}${c.sh ? `, change over ${step(c.tf, c.sh)}` : ''}${c.by ? ` ${sideOf(c, v => value(v, unit))}` : `: ${c.op === 'gt' ? 'as much as' : 'as little as'}`} ${c.ref.t}${ref?.v == null ? '' : ` (${value(Number(ref.v.toPrecision(3)), unit)}${day})`}${c.by ? '' : ` or ${c.op === 'gt' ? 'more' : 'less'}`}` } }
  // a count of days in a row whose other side is written as less than nothing: "below −3 days" of net buying is 4 days or more of net selling
  const other = unit === 'days' && c.op === 'lt' && Number.isInteger(c.v) && c.v! <= 0 && /net buying/i.test(title) && !c.avg; if (other) return { ...base, kind: 'number', head: headOf, text: `${title.replace(/net buying/i, 'Net selling')}${who}${on} ${plain(1 - c.v!)}+ days${held}` };
  const whole = unit === 'days' && c.op === 'gt' && Number.isInteger(c.v), limit = c.avg ? `the average of ${groupOf(c.avg, lists)}${avg?.v == null ? '' : ` (${plain(Number(avg.v.toPrecision(3)))})`}` : c.op === 'bt' || c.op === 'no' ? `${value(c.v, unit)} ${c.op === 'bt' ? 'and' : 'to'} ${value(c.v2, unit)}` : value(c.v, unit);
  return { ...base, ...(c.avg && avg ? { avg: { of: groupOf(c.avg, lists), v: avg.v, n: avg.n } } : {}), kind: 'number', head: headOf, text: `${both(i, f, len)}${who}${on}${c.sh ? `, change over ${step(c.tf, c.sh)}` : ''} ${whole ? `${plain(c.v! + 1)}+ days` : `${c.avg ? sideOf(c, v => value(v, unit)) : OP[c.op]} ${limit}`}${c.op[0] === 'x' ? `, ${back(c.n)}` : held}` };
}
/** Two columns under one head cannot be told apart ("YP dan PD dua-duanya rugi"): each takes what is its own, a broker's code, whose trades, over how long, the candles, the change */
function apart(ws: Words[], cs: Cond[], inds: Map<string, any>): Words[] {
  const own = cs.map((c, k) => { const i = inds.get(c.i), f = i.f.find((x: Filter) => x.k === c.f); return [...i.p.map((p: any) => p.o[c.p[p.k]].b ? c.br : p.o[c.p[p.k]].t), f.pick?.find((p: any) => p.v === c.pick)?.t ?? '', c.tf === DAY ? '' : tfOf(c.tf)] as string[] });
  return ws.map((w, k) => { const same = ws.flatMap((x, j) => j !== k && x.head === w.head && cs[j].i === cs[k].i ? [j] : []), mine = own[k].filter((t, n) => t && same.some(j => own[j][n] !== t)); return mine.length ? { ...w, head: w.head.endsWith(')') ? `${w.head.slice(0, -1)}, ${mine.join(', ')})` : `${w.head} (${mine.join(', ')})` } : w });
}
/** Conditions joined with one another, in as few words as a phone has room for (the user 2026-12-27: "yang mobile ... jangan lebar begini, kecilin aja"): `same`, what they have in common, said once, and what is each one's own ("YP", "CC");
    without it `own` is each one in short */
export interface Joined { ids: string[]; same?: string; own: string[] }
export interface Told { groups?: Joined[]; conds: Words[]; rank: Words | null; stocks: Part[]; /** the stock the others are to be like, and the figures they are compared by */ like?: { text: string; t: string; figures: Words[] } | null; /** the topics, each a chip; one that only shows has nothing to take off (`fix`) */ topics?: Part[] }
const LIST = { sec: 'Sector', ind: 'Industry', idx: 'Index', grp: 'Group' } as const, NOT = { idx: 'Not in ', sec: 'Not ', ind: 'Not ', grp: 'Not in group ' } as const;
function narrowed(u: Uni, called: Map<string, string>, radar: { id: string; n: string }[]): Part[] {
  const [a, b] = u.cap, t = (x: number) => `Rp ${plain(x)}T`, out: Part[] = u.only.length ? [{ k: 'only', v: '', text: u.only.length > 6 ? `Only ${u.only.length} stocks: ${u.only.slice(0, 5).join(', ')} ...` : `Only ${u.only.join(', ')}` }] : []; out.push(...(Object.keys(LIST) as (keyof typeof LIST)[]).flatMap(k => u[k].map(v => ({ k, v, text: `${LIST[k]}: ${called.get(v) ?? v}` }))));
  // what is left out, each list's name by itself: taken off one by one
  if (u.not?.only) out.push({ k: 'not.only', v: '', text: u.not.only.length > 6 ? `Not ${u.not.only.length} stocks: ${u.not.only.slice(0, 5).join(', ')} ...` : `Not ${u.not.only.join(', ')}` }); for (const k of Object.keys(LIST) as (keyof typeof LIST)[]) for (const v of u.not?.[k] ?? []) out.push({ k: `not.${k}`, v, text: `${NOT[k]}${called.get(v) ?? v}` });
  if (a !== null || b !== null) out.push({ k: 'cap', v: '', text: `Market cap ${a === null ? `below ${t(b!)}` : b === null ? `${t(a)} or more` : `${t(a)} to ${t(b)}`}` }); if (u.adv !== null) out.push({ k: 'adv', v: '', text: `Value a day Rp ${plain(u.adv)}B or more` }); if (u.price !== null) out.push({ k: 'price', v: '', text: `Price Rp ${plain(u.price)} or more` });
  const how = (p: Uni['radar'][string]) => `${p.l}${p.near ? ', near miss' : p.run === 'new' ? ', first day' : p.run ? `, ${p.run}+ days in a row` : ''}`, lists = Object.entries(u.radar).map(([id, p]) => ({ id, n: radar.find(r => r.id === id)?.n ?? id, text: how(p) }));
  if (u.radar_min === null || !lists.length || lists.length < 2 && u.radar_min) return [...out, ...lists.map(x => ({ k: 'radar', v: x.id, text: `Radar: ${x.n}, ${x.text}` }))];
  // in some of several lists is one part: taking one list off it would find fewer, not more. A list without the level asked keeps its own (lists[].text says which)
  const same = [...new Set(lists.map(x => x.text))].filter(t => lists.filter(x => x.text === t).length * 2 > lists.length)[0];
  return [...out, { k: 'radar', v: RADAR, text: `Radar: in ${u.radar_min === 0 ? 'none' : u.radar_min === 1 ? 'any' : `at least ${u.radar_min}`} of ${lists.length === radar.length ? `the ${lists.length} lists` : lists.length === 1 ? lists[0].n : lists.length < 4 ? lists.map(x => x.n).join(' / ') : `${lists.length} lists`}${same ? `, ${same}` : ''}`, lists }];
}
const brief = (t: string) => t.replace(/\bbroker (?=[A-Z]{2}\b)/g, '').replace(/, in the last /g, ', last ').replace(/: not in the last /g, ': not in the last ');
function joinedOf(a: Ask, ws: Words[], inds: Map<string, any>): Joined[] {
  return partsOf(a.conds).filter(p => p.length > 1).map(p => { const cs = p.map(k => a.conds[k]), is = cs.map(c => naming(inds.get(c.i), c) as any), short = p.map((k, j) => { const i = is[j], t = ws[k].text; return brief(i.s && i.s.length < i.h.length && t.startsWith(i.h) ? i.s + t.slice(i.h.length) : t) }), ids = cs.map(c => c.id);
    // one indicator asked the same way of two brokers, two groups of people or two windows: the one thing that differs is each one's own
    const names = cs.map((c, j) => name(is[j], c)), rest = names.map(n => n.rest), alike = cs.every(c => c.i === cs[0].i && c.f === cs[0].f && c.op === cs[0].op && c.v === cs[0].v && c.v2 === cs[0].v2 && c.n === cs[0].n && c.sh === cs[0].sh && c.tf === cs[0].tf && c.two === cs[0].two && c.past === cs[0].past && !c.ref && !c.avg) && names.every(n => n.len === names[0].len) && rest.every(r => r.length === rest[0].length), at = alike ? rest[0].flatMap((_, k) => rest.some(r => r[k] !== rest[0][k]) ? [k] : []) : [];
    // the same state, one or another of its choices ("Stands in Leading or Improving")
    if (alike && !at.length && cs.some(c => c.pick !== cs[0].pick)) { const own = cs.map((c, j) => is[j].f.find((f: Filter) => f.k === c.f)!.pick?.find((x: any) => x.v === c.pick)?.t ?? ''); if (own.every(Boolean) && short.every((t, j) => t.includes(` ${own[j]}`))) { const same = new Set(short.map((t, j) => t.replace(` ${own[j]}`, ''))); if (same.size === 1) return { ids, same: [...same][0], own } } }
    if (cs.some(c => c.pick !== cs[0].pick)) return { ids, own: short };
    if (at.length !== 1) return { ids, own: short }; const said = `(${rest[0].map(brief).join(', ')})`, left = rest[0].filter((_, k) => k !== at[0]).map(brief).join(', '); if (!short[0].includes(said)) return { ids, own: short };
    return { ids, same: short[0].replace(` ${said}`, left ? ` (${left})` : ''), own: rest.map(r => brief(r[at[0]])) } });
}
/** the words of every condition of a request, and of its ranking ("Highest Foreign net buying (5 days), first 10") */
export function tellWords(a: Ask, ...of: More): Told { const w = told(a, ...of); return a.topics ? { ...w, topics: chipsOf(a.topics) } : w }
type More = Parameters<typeof told> extends [any, ...infer X] ? X : never;
function told(a: Ask, inds: Map<string, any>, lists: { code: string; name: string }[], radar: { id: string; n: string }[], avg: Record<string, { v: number | null; n: number }> = {}, ref: Record<string, RefFigure> = {}, likeDay: string | null = null, /** the newest day of the prices */ now = ''): Told {
  // of a past day every figure is of one before the newest
  if (a.as_of) a = { ...a, conds: a.conds.map(c => ({ ...c, back: 1 as const })), ...(a.rank ? { rank: { ...a.rank, c: { ...a.rank.c, back: 1 as const } } } : {}) };
  const called = new Map(lists.map(l => [l.code, l.name])), many = [...a.conds, ...(a.rank ? [a.rank.c] : [])].some(c => c.tf !== DAY), one1 = (c: Cond) => wordsOf(c, inds.get(c.i), many, called, avg[c.id], ref[c.id], inds), /** a condition that has to come after another one says which */ one = (c: Cond): Words => { const w = short(one1(c), c, inds, now), b = a.conds.find(x => x.id === c.after); if (!b) return w; const then = `, later than "${one1(b).text.replace(/, (in|on one of) the last .*$/, '')}"`; return { ...w, text: w.text + then, ...(w.say ? { say: w.say + then } : {}) } };
  const stocks = narrowed(a.uni, called, radar);
  if (a.like) { const l = a.like, subs = [...new Set(l.of.map(c => inds.get(c.i).sub as string))], figures = l.of.map(c0 => { const c = l.d ? { ...c0, back: 1 as const } : c0; return { ...one(c), text: titleOf(c, inds.get(c.i), called, inds) } }), of = l.of.length === 1 ? figures[0].text : `${subs.length === 1 ? subs[0].toLowerCase() : 'together'}, ${l.of.length} figures`; return { conds: apart(a.conds.map(one), a.conds, inds), rank: null, stocks, like: { t: l.t, figures, text: l.span ? `Like ${l.t} from ${date(l.span.from)} to ${date(l.span.to)}: ${figures.map(f => f.text).join(', ')}` : `Like ${l.t}${l.d ? ` of ${likeDay ? date(likeDay) : `${l.d} days ago`}` : ''}: ${of}, nearest ${l.n}` } } }
  const g = joinedOf(a, a.conds.map(one), inds), tied = g.length ? { groups: g } : {};
  if (!a.rank) return { ...tied, conds: apart(a.conds.map(one), a.conds, inds), rank: null, stocks }; const w = one({ ...a.rank.c, op: 'gt', v: 0 }), /** the rank's own words in short, not those of the condition it was told as */ said = (x: Words): Words => { const { say: _, ...y } = x, s = brieflyOf(x.text, a.rank!.c, now); return s === x.text ? y : { ...y, say: s } };
  // the figure of the stocks named, all of them shown: no ranking to a reader ("RSI BBCA berapa?")
  if (a.uni.only.length && a.uni.only.length <= a.rank.n && !a.conds.length) return { conds: [], stocks, rank: said({ ...w, id: 'rank', text: titleOf(a.rank.c, inds.get(a.rank.c.i), called, inds) }) };
  // the figure ranked by stands beside those of the conditions: told apart with them ("Net buying (YP)", "Net buying (CC)"; ERRORS M1683)
  const cols = apart([...a.conds.map(one), w], [...a.conds, a.rank.c], inds), by = cols.pop()!;
  return { ...tied, conds: cols, stocks, rank: said({ ...by, id: 'rank', text: `${a.rank.dir === 'high' ? 'Highest' : 'Lowest'} ${a.rank.c.place || a.rank.c.with ? titleOf(a.rank.c, inds.get(a.rank.c.i), called, inds) : a.rank.c.past ? `${titleOf(a.rank.c, inds.get(a.rank.c.i))} against its own past` : w.text.replace(/ (above \S+( \S+)?|\d+\+ days)$/, '')}, first ${a.rank.n}` }) };
}
/** What the columns asked for are called, in the order they stand: a figure of the Columns menu as the menu says it, any other by the catalog's names; two under one head take what is each one's own. Both pages write their heads and
    figures from this. `low`: the least a figure can be, as the table has it */
export function tellCols(a: Pick<Ask, 'cols'>, inds: Map<string, any>, low: (i: string, f: string) => number | undefined, lists?: Map<string, string>, now = ''): ColTold[] {
  const out = (a.cols ?? []).map((c: Col): ColTold => { if ('own' in c) return { id: c.id, own: c.own, ...(c.off ? { off: 1 as const } : {}), text: OWN[c.own][0], head: OWN[c.own][1], sub: '', unit: '' };
    const i = inds.get(c.i), f = i.f.find((x: Filter) => x.k === c.f), n = named(c, i), h = c.with ? { head: c.with.how === 'minus' ? 'Difference' : 'Share', sub: '' } : headOf(c, i, now), tf = c.tf === DAY ? '' : tfOf(c.tf), change = c.sh ? `${step(c.tf, c.sh)} change` : '', more = [change, tf].filter(Boolean).join(', '), signed = !!c.sh || c.with?.how === 'minus' || (low(c.i, c.f) ?? 0) < 0;
    return { id: c.id, text: n?.t ?? `${brieflyOf(titleOf(c, i, lists, inds), c, now)}${change ? `, ${change}` : ''}`, head: n?.h ?? h.head, sub: n?.sub ?? [h.sub, more].filter(Boolean).join(', '), unit: unitIn(i, f, c), ...(f.whole ? { whole: 1 as const } : {}), ...(signed ? { signed: 1 as const } : {}) } });
  // two heads that read the same are told apart by the whole name of each
  return out.map((x, k) => out.some((y, j) => j !== k && y.head === x.head && y.sub === x.sub) ? { ...x, sub: x.text.startsWith(x.head) ? x.text.slice(x.head.length).replace(/^[\s,(]+|\)$/g, '') || x.sub : x.text } : x);
}
/** The Columns menu of the AI Screener's page, which has no catalog: the groups of the shared menu, then every other indicator with a figure of its own, by name, for its search. `c` is what a request holds; what this table has not is left out */
export interface ColMenu { groups: { g: string; xs: { t: string; w?: string; c: { own: Own } | Figure }[] }[]; more: { n: string; s: string; y: string[]; sub: string; c: { own: Own } | Figure }[] }
export function columnMenu(cat: { indicators: any[] }, has: (id: string) => boolean): ColMenu {
  const by = new Map<string, any>(cat.indicators.filter(i => has(i.id)).map(i => [i.id, i]));
  return { groups: GROUPS.map(g => ({ g, xs: MENU.flatMap((e): ColMenu['groups'][number]['xs'] => { if (e.g !== g) return []; if ('own' in e) return [{ t: OWN[e.own][0], c: { own: e.own } }]; const c = startOf(e, by); return c ? [{ t: named(c, by.get(c.i))!.t, w: e.w, c }] : [] }) })),
    more: [...by.values()].flatMap(i => { const c = firstOf(i), own = c && ownOf(c, i); return !c || own === 'last' || own === 'd1' || own === 'adv' ? [] : [{ n: i.n, s: i.s ?? i.h, y: i.y ?? [], sub: i.sub, c: own ? { own } : c }] }) };
}
