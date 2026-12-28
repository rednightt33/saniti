/* What the page may ask (CONTRACT.md), answered from the table in use. A condition reads one block of the table: which
   stocks pass, their figure, and how many trading days ago. Every refusal says which part of the request it is about and
   how to put it right. */
import { DAY, NOBODY, PAST_WHEN, WITHIN, atTf, brokerKey, fits, pastKey, seriesKey, unitOf, type Catalog, type Filter, type FrameInfo, type Ind, type PastKind } from './keys.ts';
import { placeOf } from './place.ts';
import type { RadarDay } from './build.ts';
import { found, isPattern, type Pattern, type Scans } from './patterns.ts';
import type { Table } from './table.ts';
import type { Flows, Range } from './flows.ts';
import type { Made } from './history.ts';
import type { Bars } from './prices.ts';
import { CHANGED, CLIENTS, LEAST_DAYS, LONG, MOST_TOGETHER, codesOf, isTime, lengthOf, sumsOf } from './sums.ts';
import { edgeOf, type By, after, holds, partsOf, ranks, untied } from '../../edge-bff/shared/screen-parts.ts';

export const MAX_CONDITIONS = 20, MAX_SCREENS = 100, MAX_RANK = 100, MAX_TOP = 500, MAX_FIGURES = 12;
/** how many days of a number are kept: today and the 20 before it (calc.ts KEEP) */
export const DAYS_KEPT = 21;
/** a group of stocks whose average a figure is compared with: every stock, an index, sector, industry or group by its name, or each stock's own sector or industry */
export interface Avg { k: 'all' | 'idx' | 'sec' | 'ind' | 'grp' | 'own_sec' | 'own_ind' | /** the stocks named in `n`: "BBCA,BBRI" */ 'set'; n: string }
/** the setting read from the broker sums and not from the table (sums.ts withClients) */
const summed = (q: object): boolean => 'sum' in q;
const AVG: Record<Avg['k'], [field: string, name: string]> = { all: ['', 'every stock'], idx: ['indices', 'an index'], sec: ['sector', 'a sector'], ind: ['industry', 'an industry'], grp: ['groups', 'a group'], own_sec: ['sector', 'its own sector'], own_ind: ['industry', 'its own industry'], set: ['ticker', 'the stocks named'] };
/** how many rupiah one of a unit is; 1 for what is no rupiah in millions or more */
export const scaleOf = (u: string): number => u === 'Rp T' ? 1e12 : u === 'Rp B' ? 1e9 : u === 'Rp M' ? 1e6 : 1, money = (u: string): boolean => u.startsWith('Rp');
/** the most stocks a person's own group holds */
export const MAX_SET = 50;
/** a figure as far from `m` as asked, or further */
const far = (v: number, m: number, c: { op: string; by?: By }): boolean => c.op === 'gt' ? v >= edgeOf(m, c) : v <= edgeOf(m, c);
export interface Cond { id: string; i: string; f: string; op: string; v: number | null; v2: number | null; n: number; p: Record<string, number>; sh: 0 | 5 | 10; br: string; two: number; pick: string; tf: string; avg?: Avg; ref?: Ref; /** the figure against the stock's own past (keys.ts): `v` is then a number of standard deviations or a percentile, `n` how many days back it may have been so */ past?: PastKind; /** of a ranking (`op` top, bot): "all" ranks every stock the filters leave; without it those that pass the rest */ among?: 'all'; /** of a net buying figure: between two broker days in place of its last so many (flows.ts); as asked, then the broker days there are in it and how many */ dates?: Range; /** of a number against an average or one stock: how far from it (shared/screen-parts.ts) */ by?: By; /** the figure's place among the stocks of a group in place of the figure itself: how many of the others, in %, have a lower one (UD989) */ place?: Avg; /** of a number, a line or a chart pattern: it held on one of the newest `w` candles (a pattern: broke out, or was first seen, in them); without it, now. A crossing and a signal say this with `n`, which the pages send for every condition */ w?: number; /** the group it is joined in (shared/screen-parts.ts) */ g?: string;
  /** another figure taken from this one, or this one divided by it: of another period, of other people, of all trading (UD989 A) */ with?: { how: 'minus' | 'per'; c: Cond }; /** it held on at least so many of the newest `w` candles */ times?: number; /** the id of a condition that held on an earlier day */ after?: string; /** its earlier days are told (a list of days, the days of one stock): for its words, never sent */ back?: 1 }
/** the figure of one stock in place of a number: of its newest day, or of `d` of its own days (candles) before */
export interface Ref { t: string; d: number }
/** the `n` stocks nearest to one stock, by several figures together: each is taken as its place among all stocks today, so a percent and a rupiah weigh the same */
export interface Like extends Ref { of: Cond[]; n: number }
/** the first `n` of the stocks that match, by a figure from its highest (or lowest) */
export interface Rank { c: Cond; dir: 'high' | 'low'; n: number }
/** a Radar list in a screen: its level; `near`: the near misses in place of the stocks found; `run`: found that many result days in a row or more, "new" the first day, "" any number */
export interface RadarPick { l: string; near: boolean; run: string }
/** what the page offers beside any number of days, and is given the counts of */
const RUNS = ['new', '2', '3', '5'];
/** the lists a stock may be left out by: named stocks, indices, sectors, industries, groups */
const NOTS = ['only', 'idx', 'sec', 'ind', 'grp'] as const;
export type Not = Partial<Record<(typeof NOTS)[number], string[]>>;
export interface Uni { /** none of these: "selain bank", "bukan LQ45"; absent where nothing is left out */ not?: Not; /** only these stocks, named by the person; [] for all */ only: string[]; idx: string[]; sec: string[]; ind: string[]; grp: string[]; cap: [number | null, number | null]; adv: number | null; price: number | null; stale: boolean; brk: boolean; radar: Record<string, RadarPick>; /** in how many of these lists a stock must be; null: in every one; 0: in none */ radar_min: number | null; /** result days before the Radar's newest */ radar_day: number; liquid: boolean }
export interface Ask { /** the past day it is asked of (history.ts) */ as_of?: string; /** the stocks whose figures would make the answer untrue are left out and named (`Answer.aside`): what a question in words means by "stocks" (the AI Screener and the connector; the Screener's page has its own switches, `uni.stale` and `uni.brk`) */ aside?: 1; logic: 'all' | 'any' | 'some'; need: number; conds: Cond[]; uni: Uni; rank?: Rank; like?: Like }
/** what a figure is compared with was, and on which day; how many of all stocks have less, in % */
export interface RefFigure { t: string; v: number | null; day: string | null; above: number | null; /** a round number just under (over) it: the same stocks as a condition */ bound: number | null }
/** the days, the newest first, on which one stock met the conditions */
export interface Days { t: string; name: string; days: { day: string | null; ago: number; chg: number | null; since: number | null; v: Record<string, number | null> }[]; of: number; from: string | null; to: string | null; /** where no day does: the nearest it came, of one condition */ best?: { day: string | null; v: number }; ref?: Record<string, RefFigure> }
export interface Cell { ok: boolean; v: number | null; ago: number | null; /** of a ranking: the stock's place in it, from 1 */ at?: number; /** on how many of the candles asked it held (`times`) */ held?: number; /** a figure less another: both of them (ask.ts) */ two?: [number | null, number | null]; na?: 1; /** the average the stock's own sector or industry has */ lim?: number | null; pat?: Pattern[] }
export interface Row { t: string; name: string; sector: string | null; industry: string | null; last: number | null; chg: number | null; adv: number | null; cap: number | null; /** the change over 5 days and over the days of `line`, in %; today's volume over that of the 20 days before; the newest closes (line.ts) */ d5: number | null; d30: number | null; vol: number | null; line: string; note: string; met: number; near: boolean; cells: Record<string, Cell>; radar: Record<string, boolean>; /** of a past day: what the price did since, in % */ since?: number | null }
/** One condition short of several. A stock that meets none of what is asked is not close to it: one condition, or Match Any (ERRORS M1259). */
const almost = (met: number, need: number) => need > 1 && met === need - 1;
/** a number with as few digits as can stand between a figure and the next one down (or up) the ranking; null where the two are equal */
const between = (last: number, next: number, dir: 'high' | 'low'): number | null => { if (!Number.isFinite(last)) return null; if (!Number.isFinite(next)) next = last - (dir === 'high' ? 1 : -1) * Math.max(1e-6, Math.abs(last) * .05); const lo = Math.min(last, next), hi = Math.max(last, next); if (lo === hi) return null; for (let d = 1; d < 16; d++) { const x = Number(((lo + hi) / 2).toPrecision(d)); if (x > lo && x < hi) return x } return (lo + hi) / 2 };
/** a stock left out of an answer it would have stood in, and why: no trade on the day the figures are of (its last one is `day`), or a price that is not adjusted for a split, a bonus or a rights issue of `day` */
export interface Aside { t: string; why: 'trade' | 'price'; day: string | null }
export interface Answer { /** those left out (`Ask.aside`) */ aside?: Aside[]; rows: Row[]; match: number; near: number; eligible: number; total: number; pass: Record<string, number>; /** of each group: how many stocks it holds for */ groups?: Record<string, number>; need: number; /** of a ranking: how many stocks were ranked */ ranked?: Record<string, number>; /** of a condition against a group's average: that average, and of how many stocks */ avg?: Record<string, { v: number | null; n: number }>; /** of a condition against one stock's figure */ ref?: Record<string, RefFigure>; /** of a search for the nearest: the stock compared with, its own figures, and of how many stocks */ like?: { row: Row | null; day: string | null; v: Record<string, number | null>; of: number }; /** what the ranking cut: the figure of the last stock kept, and how many matched before it */ rank?: { v: number | null; of: number; /** how many have the very figure of the last one kept, where some of them were cut */ tied?: number; /** a round number between the last stock kept and the next one: the same stocks as a condition */ bound: number | null } }
/** whether two words are one letter apart: one more, one less or another one */
export function nearly(a: string, b: string): boolean { if (Math.abs(a.length - b.length) > 1) return false; let i = 0, j = 0, d = 0; while (i < a.length && j < b.length) if (a[i] === b[j]) { i++; j++ } else { if (++d > 1) return false; if (a.length > b.length) i++; else if (b.length > a.length) j++; else { i++; j++ } } return d + (a.length - i) + (b.length - j) <= 1 }
export class Refused extends Error { readonly field: string; constructor(field: string, message: string) { super(message); this.field = field } }

/** what a figure is compared with, of its own past */
const PASTS: Record<PastKind, string> = { sd: 'standard deviations from its average', pct: 'its place among its days', avg: 'its own average' };
const OPS: Record<Filter['kind'], Record<string, string>> = { number: { gt: 'greater than', lt: 'less than', bt: 'between', no: 'not in', xu: 'crosses above', xd: 'crosses below', top: 'the highest', bot: 'the lowest' }, line: { ab: 'above', be: 'below', xu: 'crosses above', xd: 'crosses below' }, signal: { in: 'signal', out: 'no signal' } };
const list = (xs: readonly string[], n = 12) => xs.slice(0, n).join(', ') + (xs.length > n ? `, ... (${xs.length} in all)` : ''), show = (x: unknown) => JSON.stringify(x)?.slice(0, 60) ?? 'nothing';
interface Column { held?: Uint8Array; /** the places of a ranking, and of how many stocks */ at?: Uint16Array; of?: number; ref?: RefFigure; ok: Uint8Array; v: Float64Array; ago: Int8Array; lim?: Float64Array; avg?: { v: number | null; n: number }; pat?: Map<string, Pattern[]> }

export class Screener {
  private d5: Float64Array; private vol: Float64Array;
  /** indicators the table has under other settings than the catalog */
  private moved = new Set<string>();
  /** the Radar's result days, the newest first; a table made before 27 December 2026 has the stocks found on the newest one only */
  private radarDays: RadarDay[];
  /** Pattern Scan's newest scans (patterns.ts); the server puts a newer one in place */
  scans: Scans = {};
  /** the broker sums between any two days (flows.ts); null until they are made. The server puts newer ones in place */
  flows: Flows | null = null;
  /** every daily bar since 2018 (prices.ts); null until they are there */
  bars: Bars | null = null;
  /** the series worked out when they are asked for (history.ts): longer candles, and all there is of a past day */
  made: Made | null = null;
  /** the past day this Screener stands on (history.ts `onDay`); null: the newest one */
  on: string | null = null;
  /** what there is of a past day, for a question of what there is not */
  only(name: string): string { const W = this.table.file.meta.flows_from as string | null; return `On a past day there are the figures worked out from prices (since ${this.bars?.days[0]}) and, since ${this.flows?.first ?? W ?? 'the broker data starts'}, sums of net buying: ${this.nets()}. ${name} is ${this.flows ? 'kept for its newest days alone' : 'not of days this old'}. Choose another one, or ask without as_of.` }
  /** the same of every day there is, for a condition over the years */
  kindsOver(name: string): string { return `Over the years there are the figures worked out from daily prices (since ${this.bars!.days[0]})${this.flows ? ` and, since ${this.flows.first}, sums of net buying: ${this.nets()}` : ''}. ${name} is kept for its newest days alone. Choose another one.` }
  /** the sums of net buying there are, with whose they can be; without the price change, which is a figure of prices */
  private nets(): string { return this.between().replace(/^I17 [^;]*; /, '') }
  private wide(key: string): number { return this.made?.width(key) || this.table.width(key) }
  private got(key: string, days: number) { return this.made?.width(key) ? this.made.read(key, days) : this.table.read(key, days) }
  readonly table: Table; private catalog: Catalog & { radar: { id: string; lv: [string, string][] }[] }; readonly n: number; private rows: any[]; private broken: Uint8Array; private inds: Map<string, Ind>; /** as the table names their series: without the setting the sums alone have */ private own1: Map<string, Ind>; private brokers: Set<string>; private same: Record<string, string>; private place: Map<string, number>; private day: Record<string, string>; private frames: Record<string, FrameInfo>;
  constructor(table: Table, catalog: Catalog & { radar: { id: string; lv: [string, string][] }[] }) {
    this.table = table; this.catalog = catalog; const M = table.file.meta; this.rows = M.rows; this.n = this.rows.length; this.same = M.same; this.brokers = new Set(M.brokers.map((b: any) => b.code)); this.place = table.at; this.day = M.day ?? {}; this.frames = M.frames ?? {}; const r = M.radar;
    this.radarDays = !r ? [] : r.days ?? [{ date: r.date, at: Object.fromEntries(Object.entries(r.hits).map(([c, x]: any) => [c, Object.fromEntries(Object.entries(x).map(([l, y]: any) => [l, Object.fromEntries(Object.entries(y).map(([g, hit]) => [g, { hit, run: [], near: [] }]))]))])) }];
    this.inds = new Map(catalog.indicators.map(i => [i.id, i])); this.own1 = new Map(catalog.indicators.map(i => [i.id, i.p.some(summed) ? { ...i, p: i.p.filter(q => !summed(q)) } : i])); this.broken = Uint8Array.from(this.rows, r => +r.remarks.some((x: any) => x.code === 'PRICE_BREAK'));
    // the table was made with another list of settings (a deploy, its new table still being calculated): an indicator whose places mean something else there has no figure until then
    const was = M.settings as Record<string, Record<string, string[]>> | undefined; if (was) for (const i of catalog.indicators) if (!isPattern(i.id) && (!was[i.id] || i.p.some(p => !summed(p) && p.o.some((o, k) => was[i.id][p.k]?.[k] !== JSON.stringify(o.s))))) this.moved.add(i.id); this.d5 = this.day0('I17', { period: '5' }); this.vol = this.day0('vol_ratio');
  }

  /** What of a stock would make an answer of these figures untrue (`Ask.aside`): it did not trade on the day they are of (two days of their own are another matter), or its price has a split, a bonus or a rights issue in it that is not
      adjusted, within the days a figure of prices reaches over: its own two days, the length of a price change, a year of any other, all there are of longer candles */
  private untrue(cs: readonly Cond[]): (k: number) => Aside | null {
    const M = this.table.file.meta, now = M.price as string, all = cs.flatMap(c => c.with ? [c, c.with.c] : [c]), live = all.some(c => !c.dates), t0 = Date.parse(now), back = (n: number) => Number.isNaN(t0) ? '' : new Date(t0 - n * 864e5).toISOString().slice(0, 10);
    const over = all.flatMap((c): [string, string][] => { const i = this.inds.get(c.i)!; if (i.g === 'Flow' || M.kinds?.market?.includes(c.i)) return []; if (c.dates) return [[c.dates.from, c.dates.to]]; if (i.g === 'Price & size') return [[now, now]]; const n = c.i === CHANGED ? Number(i.p[0].o[c.p[i.p[0].k]].t) : NaN; const B = this.bars; return [[c.tf in LONG ? '' : n && B && c.tf === DAY ? B.days[Math.max(0, B.dayAt(now) - n + 1)] : back(n ? Math.ceil(n * 1.5) + 4 : 365), now]] });
    return k => { const r = this.rows[k]; if (live && r.stale) return { t: r.ticker, why: 'trade', day: r.last_bar }; const x = over.length ? r.remarks.find((y: any) => y.code === 'PRICE_BREAK' && y.kind !== 'uncertain' && over.some(([a, z]) => y.ex_date >= a && y.ex_date <= z)) : undefined; return x ? { t: r.ticker, why: 'price', day: x.ex_date } : null };
  }
  /** a figure no stock has at all is refused with the reason, never answered with "no stock matches": too few days before a past day, too few weeks or months for the length asked, data that has not come */
  private must(c: Cond, v: Float64Array, field: string): void {
    const long = LONG[c.tf]; if (v.some(Number.isFinite) || this.scans[c.tf] && isPattern(c.i)) return; const i = this.inds.get(c.i)!, B = this.bars; if (this.moved.has(c.i)) throw new Refused(field, `${i.n} is being worked out again here. Ask again in a few minutes, or take another figure.`);
    const n = B ? long ? B.periods({ from: B.days[0], to: this.on ?? B.days.at(-1)! }, long.every).length : B.dayAt(this.on ?? '9') + 1 : 0; throw new Refused(field, long || this.on && !this.bySums(c) ? `No stock has ${i.n} with these settings${this.on ? ` on ${this.on}` : ''}: the prices start on ${B?.days[0]}, and ${n} ${long ? `${long.every}s` : 'trading days'} are too few for it. Take a shorter length${long ? ', or shorter candles' : ' or a later day'}.` : `No stock has ${i.n} with these settings now: its data is not there. Take another figure, or say that it is not there.`);
  }
  /** On how few broker days a broker by name is told apart by a figure: its own days, or those two stretches of it do not share, for one taken from the other leaves them alone. A figure of its newest days as the Screener's own list has
      it is no matter here (Infinity), nor is one that comes to nothing */
  private apart(c: Cond): number {
    const W = this.flows, on = new Map<string, Map<number, number>>(), own = new Map<string, boolean>(); if (!W) return Infinity;
    [c, ...(c.with ? [c.with.c] : [])].forEach((x, k) => { const i = this.inds.get(x.i)!, s = x.br ? this.sums(i, i.f.find(y => y.k === x.f)!, x.p) : null; if (!s) return; const len = lengthOf(Object.assign({}, ...i.p.map(q => q.o[x.p[q.k]].s))), sign = k ? -1 : 1;
      for (const [d, m] of [[0, sign], ...(x.sh ? [[x.sh, -sign]] : [])]) { const r = x.dates ?? W.ending(d, len); if (!r) continue; for (const name of s.rows(x.br)) { own.set(name, !own.has(name) && !x.dates && !x.sh && !this.on); const days = on.get(name) ?? new Map<number, number>(); for (const p of W.places(r)) days.set(p, (days.get(p) ?? 0) + m); on.set(name, days) } } });
    return Math.min(Infinity, ...[...on].filter(([name]) => !own.get(name)).map(([, days]) => [...days.values()].filter(Boolean).length).filter(Boolean));
  }
  /** Broker data given out (CONTRACT.md; the user 2026-12-28: "Saya tidak mau data raw broker summary bisa ditarik"): of many stocks a broker by name is told over LEAST_DAYS trading days or more, whichever way the figure is put together */
  given(cs: readonly (readonly [Cond, string])[], /** they are of one stock alone */ one: boolean): void {
    if (one) return; for (const [c, field] of cs) { const n = this.apart(c); if (n < LEAST_DAYS) throw new Refused(field, `This tells what one broker did on ${n} trading ${n === 1 ? 'day' : 'days'} in many stocks, and that is told over ${LEAST_DAYS} days or more. ${c.with ? `Take two stretches that differ by ${LEAST_DAYS} days or more, for example this week and last week` : c.sh ? `Take a longer window` : `Take a window of ${LEAST_DAYS} days or more`}, or ask for one stock alone.`) }
  }
  /** the change of one day as the price change that is kept for every day: the newest day's own figure has no past */
  asChange(c: Cond): Cond { const i = this.inds.get(CHANGED); return c.i !== 'chg_1d_pct' || !i ? c : { ...c, i: CHANGED, f: 'n1', p: Object.fromEntries(i.p.map(q => [q.k, q.o.findIndex(o => o.t === '1')])) } }

  /* ---- the request ---- */
  ask(body: any, at = ''): Ask {
    if (!body || typeof body !== 'object' || Array.isArray(body)) throw new Refused(at || 'body', 'Send an object {logic, need, conds, uni}, for example {"logic": "all", "need": 1, "conds": [], "uni": {}}.');
    const no = (f: string, m: string): never => { throw new Refused(at + f, m) };
    const logic = body.logic ?? 'all'; if (!['all', 'any', 'some'].includes(logic)) no('logic', `logic is ${show(logic)}. Use "all", "any" or "some" (with need).`);
    if (!Array.isArray(body.conds)) no('conds', 'conds must be a list of conditions; send [] for none.'); if (body.conds.length > MAX_CONDITIONS) no('conds', `${body.conds.length} conditions; a screen takes at most ${MAX_CONDITIONS}. Take some out.`);
    const ids = new Set<string>(), conds = body.conds.map((c: any, k: number) => { const x = this.cond(c, `${at}conds[${k}].`); if (ids.has(x.id)) no(`conds[${k}].id`, `The id ${show(x.id)} is used twice. Give each condition its own id.`); ids.add(x.id); return x }) as Cond[];
    for (const [k, c] of conds.entries()) { if (c.after === undefined) continue; const at1 = `conds[${k}].after`, b = conds.find(x => x.id === c.after); if (!b || b === c) no(at1, b ? 'A condition does not come after itself.' : `There is no condition ${show(c.after)}. Send the id of the one that came first: ${conds.filter(x => x !== c).map(x => x.id).join(', ')}.`); if (logic !== 'all' || c.g || b!.g) no(at1, 'One after the other is asked of conditions that must all hold (logic "all"), none of them in a group.');
      for (const x of [b!, c]) { const i = this.inds.get(x.i)!, f = i.f.find(y => y.k === x.f)!; if (x.tf !== DAY) no(at1, `The order is told by the day, and ${i.n} is read on ${x.tf}. Send tf "${DAY}".`); if (f.st || f.kind === 'line' && x.op[0] !== 'x' || x.op === 'out' || ranks(x) || x.avg || x.ref || x.past || x.place || x.dates || x.with?.c.dates || x.times) no(at1, `On which day "${i.n}" ${f.st ? 'came about is not kept, for it is a state. Take the event that begins it, where there is one' : 'held is not known this way. Take a number, a crossing, an event or a chart pattern'}.`) }
      for (let x: Cond | undefined = b, n = 0; x?.after !== undefined; x = conds.find(y => y.id === x!.after)) if (x.after === c.id || ++n > conds.length) no(at1, 'The conditions wait for one another. One of them has to come first, without after.') }
    const parts = partsOf(untied(conds).filter(c => !after(c))).length, need = logic === 'some' ? body.need : 1; if (logic === 'some' && !(Number.isInteger(need) && need >= 1 && need <= Math.max(1, parts))) no('need', `need is ${show(need)}. With logic "some" send a whole number from 1 to the number of conditions (${parts}${parts < conds.length ? ', a group counts as one' : ''}).`);
    let rank: Rank | undefined; if (body.rank != null) { const r = body.rank, n = r.n ?? 10; if (r.dir !== 'high' && r.dir !== 'low') no('rank.dir', `rank.dir is ${show(r.dir)}. Send "high" for the highest figures first, or "low".`); if (!Number.isInteger(n) || n < 1 || n > MAX_RANK) no('rank.n', `rank.n is ${show(n)}. Send how many stocks to keep, 1 to ${MAX_RANK}.`);
      const F = this.inds.get(r.c?.i)?.f.find(f => f.k === r.c.f); if (F && F.kind !== 'number') no('rank.c.f', `${F.l} is not a figure, and a ranking needs one: choose a filter of the kind number.`); if (r.c?.past === 'avg') no('rank.c.past', 'A ranking against the past goes by "sd" (how many standard deviations) or "pct" (its place among its days).'); rank = { c: this.cond({ ...r.c, id: 'rank', op: 'gt', v: r.c?.past ? 1 : 0, avg: undefined, n: 1 }, `${at}rank.c.`), dir: r.dir, n } }
    let like: Like | undefined; if (body.like != null) { const l = body.like, n = l.n ?? 10; if (rank) no('like', 'A screen has a ranking or a stock to be like, not both. Leave one out.'); if (!Number.isInteger(n) || n < 1 || n > MAX_RANK) no('like.n', `like.n is ${show(n)}. Send how many stocks to keep, 1 to ${MAX_RANK}.`);
      if (!Array.isArray(l.of) || !l.of.length || l.of.length > MAX_FIGURES) no('like.of', `like.of must be a list of 1 to ${MAX_FIGURES} figures.`); const r = this.ref(l, `${at}like.`), of = l.of.map((c: any, k: number) => { const f = this.inds.get(c?.i)?.f.find(f => f.k === c.f), p = `like.of[${k}].`; if (f && f.kind !== 'number') no(`${p}f`, `${f.l} is not a figure: choose a filter of the kind number.`); const x = this.cond({ ...c, id: `f${k + 1}`, op: 'gt', v: 0, avg: undefined, ref: undefined, past: undefined }, at + p); this.reach(x, r.d, `${at}like.d`); return x }); like = { ...r, of, n } }
    const uni = this.uni(body.uni ?? {}, `${at}uni.`), aside = body.aside && !uni.only.length ? { aside: 1 as const } : {} /* a stock that is named is told, with what is wrong beside it */; if (this.on && Object.keys(uni.radar).length) throw new Refused(`${at}uni.radar`, this.only('The Radar'));
    return { ...(this.on ? { as_of: this.on } : {}), ...aside, logic, need, conds, uni, ...(rank ? { rank } : {}), ...(like ? { like } : {}) };
  }
  /** a stock of the table and how many days back its figure is read */
  private ref(r: any, at: string): Ref {
    const no = (f: string, m: string): never => { throw new Refused(at + f, m) }, t = String(r?.t ?? '').trim().toUpperCase(), d = r?.d ?? 0; if (!this.place.has(t)) no('t', this.none(t) ?? `There is no stock ${show(r?.t)} here. Send the four letters of a stock, for example "BBCA".`);
    if (!Number.isInteger(d) || d < 0 || d >= DAYS_KEPT) no('d', `d is ${show(d)}. Send how many trading days back the figure is read: 0 (its newest) to ${DAYS_KEPT - 1}; older days are not kept.`); return { t, d };
  }
  /** a day back is asked only of figures that are kept that far back (a few are of today alone: the price, the market cap) */
  reach(c: Cond, d: number, field: string, /** the first of the numbers that are asked: 0 days back, or on 1 candle */ first = 0): void { const i = this.inds.get(c.i)!, f = i.f.find(x => x.k === c.f)!, w = this.widthOf(c, i, f), most = w - 1 - c.sh; if (w && d > most) throw new Refused(field, `${i.n} is kept for ${most <= 0 ? `the newest day only: send ${first}` : `${most} days back: send ${first} to ${most + first}`}.`) }
  /** how many of its newest candles a figure is kept on */
  kept(c: Cond): number { const i = this.inds.get(c.i)!; return Math.max(0, this.widthOf(c, i, i.f.find(x => x.k === c.f)!) - c.sh) }
  /** the day the newest candle of a shorter timeframe is of */
  framesTo(tf: string): string[] { return [this.frames[tf]?.through].filter(Boolean) }
  private widthOf(c: Cond, i: Ind, f: Filter): number { if (c.with) { const o = c.with.c, I = this.inds.get(o.i)!; return Math.min(this.widthOf({ ...c, with: undefined }, i, f), Math.max(0, this.widthOf(o, I, I.f.find(x => x.k === o.f)!) - o.sh)) } if (c.place || c.dates) return 1; if (this.bySums(c)) return c.br || this.daysOf(this.key(c, i, f)) !== 1 ? DAYS_KEPT : 1; const k = this.key(c, i, f); return Math.max(this.daysOf(c.br ? brokerKey(k, c.br) : k), c.br ? this.daysOf(brokerKey(k, NOBODY)) : 0) }
  /** on how many of its newest days a series has a figure of any stock: a question of days it has not is refused, never answered by those it has (ERRORS M1567) */
  private kept1 = new Map<string, number>();
  private daysOf(key: string): number { const w = this.wide(key); if (w !== DAYS_KEPT) return w; let n = this.kept1.get(key); if (n === undefined) { const b = this.got(key, w); n = 0; if (b) for (let d = b.days - 1; d >= 0 && !n; d--) for (let k = 0; k < b.n; k++) if (Number.isFinite(b.v[d * b.n + k])) { n = d + 1; break } if (this.kept1.size > 5000) this.kept1.clear(); this.kept1.set(key, n = n || (b?.n ? 1 : w)) } return n }
  private cond(c: any, at: string): Cond {
    const no = (f: string, m: string): never => { throw new Refused(at + f, m) }; if (!c || typeof c !== 'object') no('', 'A condition is an object {id, i, f, op, v, n, p}.');
    if (c.i === 'chg_1d_pct' && c.f === 'n1' && (c.w > 1 || c.times != null || c.after != null || c.dates != null || c.op === 'xu' || c.op === 'xd' || (c.tf ?? DAY) !== DAY)) c = this.asChange(c);
    if (typeof c.id !== 'string' || !c.id || c.id.length > 40) no('id', 'Give the condition an id of 1 to 40 characters, for example "a".');
    const i = this.inds.get(c.i) ?? no('i', `There is no indicator ${show(c.i)}. Use an id of the catalog, for example "I13" (RSI).`) as never, f = (i as Ind).f.find(x => x.k === c.f) ?? no('f', `${(i as Ind).n} has no filter ${show(c.f)}. It has: ${(i as Ind).f.map(x => `${x.k} (${x.l})`).join(', ')}.`) as never;
    const I = i as Ind, F = f as Filter, ops = OPS[F.kind], op = c.op; if (typeof op !== 'string' || !Object.hasOwn(ops, op) || ((op === 'xu' || op === 'xd') && F.kind === 'number' && !F.x)) no('op', `op is ${show(op)}. For ${I.n}, ${F.l} use ${Object.entries(ops).filter(([k]) => F.kind !== 'number' || F.x || (k !== 'xu' && k !== 'xd')).map(([k, t]) => `"${k}" (${t})`).join(', ')}.`);
    const tf = c.tf ?? DAY, given = [DAY, ...this.catalog.timeframes.filter(x => x in this.frames), ...(this.made ? Object.keys(LONG) : [])]; if (!this.catalog.timeframes.includes(tf) && !(this.made && tf in LONG)) no('tf', `tf is ${show(c.tf)}. Send one of ${this.catalog.timeframes.map(x => `"${x}"`).join(', ')}, or leave it out for the day's candles.`);
    if (tf !== DAY && I.id in this.day) no('tf', `${I.n} is ${this.day[I.id]}: it is read on the day's candles only. Send tf "${DAY}" or leave it out.`); if (!given.includes(tf)) no('tf', `This publication holds no ${tf} candles. Send ${given.map(x => `"${x}"`).join(' or ')}.`);
    const p: Record<string, number> = {}; let broker = false;
    for (const q of I.p) { const n = c.p?.[q.k] ?? q.d; if (!(Number.isInteger(n) && n >= 0 && n < q.o.length)) no(`p.${q.k}`, `${q.l} is ${show(n)}. Send the place of a choice, from 0: ${q.o.map((o, k) => `${k} = ${o.t}`).join(', ')}.`); p[q.k] = n; broker ||= !!q.o[n].b; if (!fits(q.o[n].s, this.frames[tf])) no(`p.${q.k}`, `${q.o[n].t} is longer than the ${this.frames[tf].window} candles of ${tf} that are kept. Send another choice of ${q.l}, or a longer tf.`) }
    for (const k of Object.keys(c.p ?? {})) if (!(k in p)) no(`p.${k}`, `${I.n} has no setting ${show(k)}. ${I.p.length ? `It has: ${I.p.map(q => q.k).join(', ')}.` : 'It has none: leave p out.'}`);
    const group = (a: any, at1: string): Avg => { if (typeof a !== 'object' || !a || !Object.hasOwn(AVG, a.k)) no(`${at1}.k`, `${at1}.k is ${show(a?.k)}. Send ${Object.entries(AVG).map(([k, x]) => `"${k}" (${x[1]})`).join(', ')}.`);
      if (a.k === 'set') { const xs = [...new Set(String(a.n ?? '').toUpperCase().split(/[,\s]+/).filter(Boolean))], lost = xs.find(t => !this.place.has(t)); if (!xs.length || xs.length > MAX_SET || lost) no(`${at1}.n`, lost ? `There is no stock ${show(lost)} here. Send codes, for example "BBCA,BBRI".` : `Send 1 to ${MAX_SET} codes, for example "BBCA,BBRI".`); return { k: 'set', n: xs.join(',') } }
      const own = a.k === 'all' || a.k.startsWith('own'), names = own ? [] : this.names(AVG[a.k as Avg['k']][0]); if (!own && !names.includes(a.n)) no(`${at1}.n`, `There is no ${show(a.n)} among the names of ${AVG[a.k as Avg['k']][1]}. Use one of ${list(names, 70)}.`); return { k: a.k, n: own ? '' : a.n } };
    const num = (x: unknown) => typeof x === 'number' && Number.isFinite(x); let v = c.v ?? null, v2 = c.v2 ?? null, avg: Avg | undefined;
    if (c.avg != null) { const a = c.avg; if (F.kind !== 'number') no('avg', `${I.n}, ${F.l} is not a number, so it has no average to compare with. Leave avg out.`); if (op !== 'gt' && op !== 'lt') no('op', `op is ${show(op)}. A figure is above ("gt") or below ("lt") an average.`); avg = group(a, 'avg'); v = v2 = null }
    let ref: Ref | undefined; if (c.ref != null) { if (avg) no('ref', 'A figure is compared with an average or with one stock, not with both. Leave one out.'); if (F.kind !== 'number') no('ref', `${I.n}, ${F.l} is not a number, so there is no figure of a stock to compare with. Leave ref out.`); if (op !== 'gt' && op !== 'lt') no('op', `op is ${show(op)}. A figure is as much as that of a stock or more ("gt"), or as little or less ("lt").`); ref = this.ref(c.ref, `${at}ref.`); v = v2 = null }
    let place: Avg | undefined; if (c.place != null) { const a = c.place; if (F.kind !== 'number') no('place', `${I.n}, ${F.l} is not a number, so it has no place among stocks. Leave place out.`); if (avg || ref || c.past != null || c.by != null) no('place', 'A place among stocks is compared with a number of percent: no avg, ref, past or by beside it.'); if (op[0] === 'x' || c.w != null || c.sh) no('place', 'A place among stocks is known for the newest day: no crossing, no change and no time back beside it.');
      if (!ranks({ op }) && [v, v2].some(x => x !== null && !(num(x) && x >= 0 && x <= 100))) no('v', `v is ${show(c.v)}. A place is a percent, 0 to 100: above 80 is higher than 80% of the others.`); place = group(a, 'place') }
    let past: PastKind | undefined; if (c.past != null) { const P = F.past, kinds = Object.keys(P ?? {}) as PastKind[]; if (!P || !kinds.length) no('past', `${I.n}, ${F.l} is not compared with its own past. Leave past out.`); if (!kinds.includes(c.past)) no('past', `past is ${show(c.past)}. For ${I.n} send ${kinds.map(k => `"${k}" (${PASTS[k]})`).join(' or ')}.`); past = c.past as PastKind;
      if (avg || ref) no('past', 'A figure is compared with its own past, with an average of stocks or with one stock: one of the three. Leave the others out.'); if (broker) no(`p.${I.p.find(q => q.o[p[q.k]].b)!.k}`, `One broker's figures are not kept long enough for a comparison with their own past. Send another choice: ${I.p.flatMap(q => q.o.flatMap((o, k) => q.o.some(x => x.b) && !o.b ? [`${k} = ${o.t}`] : [])).join(', ')}.`); for (const q of I.p) if (summed(q) && p[q.k]) no(`p.${q.k}`, `${q.o[p[q.k]].t} alone are not compared with their own past: take ${q.o[0].t}.`); if (c.sh) no('sh', 'A change is not compared with the past: send sh 0.');
      const its = past === 'sd' ? ['gt', 'lt', 'no', 'top', 'bot'] : past === 'pct' ? ['gt', 'lt', 'top', 'bot'] : ['gt', 'lt']; if (!its.includes(op)) no('op', `op is ${show(op)}. Against its own past a figure is above ("gt")${past === 'sd' ? ', below ("lt") or outside on either side ("no")' : ' or below ("lt")'}${past === 'avg' ? '' : ', or among the furthest above or below ("top", "bot")'}.`); v2 = null;
      if (ranks(c)) { /* the number of a ranking is checked below */ } else if (past === 'avg') v = null; else if (!num(v) || !(v! > 0) || v! > (past === 'sd' ? 10 : 99)) no('v', `v is ${show(c.v)}. Send ${past === 'sd' ? 'how many standard deviations, over 0 to 10: 1 is the usual one' : 'the percentile, 1 to 99: above 90 is the highest tenth of its days, below 10 the lowest'}.`);
      // a period too long for the days there are has no such figure at all, in a table that holds the others
      const O = this.own1.get(I.id)!, k = this.same[seriesKey(O, { f: F.k, p })] ?? seriesKey(O, { f: F.k, p }); if (this.table.file.meta.past_days && !this.wide(pastKey(k, past)) && !this.moved.has(I.id)) no('past', `${I.n} with these settings has no figure against its last ${P[past]![1]} days for any stock: too few days, or too few brokers, for them. Choose another period or fewer brokers.`) }
    const br = c.br ?? '', codes = typeof br === 'string' ? codesOf(br) : []; if (broker && (!codes.length || !codes.every(b => this.brokers.has(b)) || codes.length > MOST_TOGETHER || new Set(codes).size < codes.length)) no('br', `br is ${show(br)}. This setting reads one broker: send its code, for example "${this.brokers.values().next().value ?? 'YP'}", or up to ${MOST_TOGETHER} different ones to be added up as one: "AK+BK".`);
    // whose clients, and several brokers as one, are read from the sums and nowhere else
    const side = I.p.find(q => summed(q) && p[q.k]) /* whose clients, the market of a figure the table has for all of them */, sum = side || broker && codes.length > 1 ? this.sums(I, F, p) : null; const chosen = () => I.p.filter(q => !summed(q) && !isTime(q as any)).map(q => q.o[p[q.k]].t).join(', '); if (side && !sum) no(`p.${side.k}`, `${side.o[p[side.k]].t} are told apart for ${this.between(CLIENTS)}; of a broker by name in the Regular market. ${I.n} with ${chosen()} is not one of them: take ${side.o[0].t}, or another of its choices.`);
    if (broker && codes.length > 1 && !sum?.one) no('br', `Several brokers are added up as one for ${this.between('br')}, in the Regular market, not for ${I.n}${chosen() ? ` with ${chosen()}` : ''}. Send one code, or one of those.`);
    if (sum && !this.flows) throw new Refused(`${at}${side ? `p.${side.k}` : 'br'}`, `Broker data by ${side ? side.l.toLowerCase() : 'several brokers together'} is being prepared here. Ask again in a few minutes.`);
    let dates: Range | undefined; if (c.dates != null) { const y = c.dates, sums = this.sums(I, F, p), price = I.id === CHANGED && F.k === 'n1' && tf === DAY && this.bars, iso = (x: unknown) => typeof x === 'string' && /^\d{4}-\d\d-\d\d$/.test(x) && !Number.isNaN(Date.parse(x)) && new Date(x).toISOString().startsWith(x);
      if (!sums && !price) no('dates', `${I.n}, with these settings, is not counted between two days. These are: ${this.between()}.`); if (c.sh || past || op[0] === 'x' || c.w != null) no('dates', 'Between two days a figure is one number: no change, no crossing, no comparison with its own past and no time back beside dates.');
      if (typeof y !== 'object' || !iso(y.from) || !iso(y.to) || y.from > y.to) no('dates', `dates is ${show(y)}. Send two days, the earlier first: {"from": "2026-03-01", "to": "2026-05-31"}.`);
      if (price) { const D = price.days, last = this.on ?? D.at(-1)!; if (y.from <= D[0]) no('dates', `The prices start on ${D[0]}, and a change is counted from the close before the first day. Send from a later day.`); dates = price.between(y.from, y.to > last ? last : y.to) ?? no('dates', `There is no trading day from ${y.from} to ${y.to}: the newest is ${last}.`) as never as Range } else { const W = this.flows; if (!W) throw new Refused(`${at}dates`, 'Broker data between two days is being prepared here. Ask again in a few minutes, or take the figure of its last days.');
      if (y.from < W.first) no('dates', `The broker data starts on ${W.first}, and ${y.from} is before it. Send from "${W.first}" or later.`); const r = W.range(y.from, y.to) ?? no('dates', `There is no trading day with broker data from ${y.from} to ${y.to}: the newest is ${W.last}.`) as never as Range;
      if (sums!.one && r.sessions < LEAST_DAYS) no('dates', `${y.from} to ${y.to} is ${r.sessions} trading ${r.sessions === 1 ? 'day' : 'days'}. One broker is told over ${LEAST_DAYS} trading days or more: send from "${W.back(r.to, LEAST_DAYS)}" or earlier. Its days one by one are told for one stock at a time.`); dates = r } }
    // a sum over more days than there are has no figure of any stock: said with the day from which it has
    if (!dates && this.flows) { const s = this.sums(I, F, p), len = s ? lengthOf(Object.assign({}, ...I.p.map(q => q.o[p[q.k]].s))) : 0; if (s && (this.on || side || codes.length > 1) && !this.flows.ending(0, len)) { const W = this.flows, n = W.places({ from: W.first, to: W.last }).length, time = I.p.find(q => isTime(q as any)); no(`p.${time?.k ?? 'window'}`, `${I.n} over ${len} days needs ${len} days of broker data, and${this.on ? ` up to ${this.on}` : ''} there ${n === 1 ? 'is 1' : `are ${n}`}: it starts on ${W.first}. Take a shorter window${this.on ? ', or a later day' : ''}.`) } }
    let by: By | undefined; if (c.by != null) { const y = c.by; if (!avg && !ref && past !== 'avg') no('by', 'by says how far from an average or from one stock the figure must be, and it is compared with neither. Leave by out: a plain number is v.');
      if (typeof y !== 'object' || !num(y.v) || !(y.v > 0) || !['', '%', 'x'].includes(y.u)) no('by', `by is ${show(y)}. Send {v, u}: v a number above 0, u "" (in the figure's own unit), "%" (of what it is compared with) or "x" (so many times it).`);
      // a share of a figure that can be nothing or less says nothing: twice a net selling of 3 is more selling
      if (y.u && (c.sh || c.with?.how === 'minus' || (this.range(I.id, F.k)?.[0] ?? 0) < 0)) no('by', `${I.n}${c.sh ? ', a change,' : ''} can be below nothing, so ${y.v}${y.u} of an average has no meaning. Say how far in its own unit${unitOf(I, F, p) ? ` (${unitOf(I, F, p)})` : ''}: a number without % or x.`); by = { v: y.v, u: y.u } }
    const among = c.among ?? 'rest', first = F.kind === 'number' && ranks({ op }); if (!first && c.among != null) no('among', 'among belongs to a ranking (op "top" or "bot"). Leave it out.');
    if (first) { if (!Number.isInteger(v) || v! < 1 || v! > MAX_TOP) no('v', `v is ${show(c.v)}. "${op}" keeps the first stocks by this figure: send how many, a whole number from 1 to ${MAX_TOP}.`); if (among !== 'rest' && among !== 'all') no('among', `among is ${show(c.among)}. Send "rest" (the stocks that pass the other conditions) or "all" (every stock the filters leave).`); if (among === 'rest' && c.g) no('among', 'A ranking joined with another condition ranks all stocks: send among "all", or leave g out.'); v2 = null }
    if (F.kind === 'number' && !avg && !ref && !past && !first) { if (!num(v)) no('v', `v is ${show(c.v)}. Send the number to compare ${F.l} with${F.u ? ` (${F.u})` : ''}.`); if (op === 'bt' || op === 'no') { if (!num(v2)) no('v2', `v2 is ${show(c.v2)}. "${ops[op]}" takes two numbers: v and v2.`); if ((v2 as number) < (v as number)) no('v2', `v2 (${v2}) is below v (${v}). Send the smaller number as v.`) } }
    const sh = c.sh ?? 0; if (![0, 5, 10].includes(sh)) no('sh', `sh is ${show(sh)}. Send 0 (the value), 5 or 10 (its change over that many days).`); if (sh && (F.kind !== 'number' || !F.ch)) no('sh', `${I.n}, ${F.l} is read as a value only. Send sh 0.`); if (sh && op[0] === 'x') no('sh', 'A change is compared with a number, not crossed. Send sh 0, or op "gt", "lt", "bt" or "no".');
    const dated = op[0] === 'x' || F.kind === 'signal' || !!past && !first, n = c.n ?? 1, most = past ? PAST_WHEN : WITHIN; if (dated && !(Number.isInteger(n) && n >= 1 && n <= most)) no('n', `n is ${show(n)}. Send how many ${tf === DAY ? 'trading days' : `candles of ${tf}`} back to look, a whole number from 1 (${tf === DAY ? 'today' : 'the last one'}) to ${most}.`);
    const pattern = isPattern(I.id), w = c.w ?? undefined; if (w !== undefined) { if (op === 'top' || op === 'bot' || op === 'out' || avg || ref || past || op[0] === 'x' || F.kind === 'signal' && !pattern) no('w', op[0] === 'x' || past || F.kind === 'signal' && !pattern ? 'How far back it may be is n here. Leave w out.' : `${op === 'out' ? 'That a pattern is not there' : avg ? 'The average of a group' : ref ? 'A comparison with one stock' : 'A ranking'} is known for the newest ${tf === DAY ? 'day' : 'candle'} only. Leave w out.`);
      if (!(Number.isInteger(w) && w >= 1 && w <= WITHIN)) no('w', `w is ${show(w)}. Send on how many of the last ${tf === DAY ? 'trading days' : `candles of ${tf}`} it may have held, a whole number from 1 (${tf === DAY ? 'today' : 'the last one'}) to ${WITHIN}.`) }
    let mix: Cond['with']; if (c.with != null) { const y = c.with; if (F.kind !== 'number') no('with', `${I.n}, ${F.l} is not a number, so no other figure can be taken from it. Leave it out.`); if (y?.how !== 'minus' && y?.how !== 'per') no('with.how', `how is ${show(y?.how)}. Send "minus" (the other figure taken from this one) or "per" (this one divided by the other).`); if (past || op[0] === 'x' || c.sh) no('with', 'Two figures together are read as a value: no crossing, no change and no comparison with their own past.');
      const line = this.inds.get(y.c?.i)?.f.find(x => x.k === y.c.f); if (line && line.kind !== 'number') no('with.c.f', `${line.l} is not a number. Choose a filter that is one.`);
      const o = this.cond({ ...y.c, id: 'with', op: 'gt', v: 0, v2: null, n: 1, avg: undefined, ref: undefined, past: undefined, by: undefined, place: undefined, w: undefined, with: undefined, times: undefined, after: undefined, g: undefined }, `${at}with.c.`), J = this.inds.get(o.i)!, G = J.f.find(x => x.k === o.f)!, ua = unitOf(I, F, p), ub = unitOf(J, G, o.p);
      if (o.tf !== tf) no('with.c.tf', `Both figures are read on the same candles: ${tf} here, ${o.tf} there.`); if (ua !== ub && !(money(ua) && money(ub))) no('with.c.i', `${I.n} is in ${ua || 'a number of its own'} and ${J.n} in ${ub || 'a number of its own'}: they do not go together. Take two amounts in rupiah, or two figures in the same unit.`); mix = { how: y.how, c: o } }
    let times: number | undefined; if (c.times != null) { if (F.kind !== 'number' || past || op[0] === 'x' || avg || ref || place || ranks({ op })) no('times', `${F.kind !== 'number' ? `Of ${I.n}, ${F.l} only the last time is kept` : 'A crossing, a ranking and a comparison with other stocks or its own past are not counted'}, so on how many candles it held is not known. Take a number above, below or between.`); if (!(Number.isInteger(c.w) && c.w > 1)) no('times', 'times says on how many of the newest w candles it held: send w too, 2 to ' + WITHIN + '.'); if (!Number.isInteger(c.times) || c.times < 1 || c.times > c.w) no('times', `times is ${show(c.times)}. Send on how many of the ${c.w} candles it must have held, 1 to ${c.w}.`); times = c.times }
    if (c.after != null && (typeof c.after !== 'string' || !c.after)) no('after', `after is ${show(c.after)}. Send the id of the condition that came first.`);
    const g = c.g ?? ''; if (g !== '' && !(typeof g === 'string' && /^\w{1,12}$/.test(g))) no('g', `g is ${show(g)}. Conditions of one group carry the same short name, for example "g1"; leave g out for a condition of its own.`);
    const two = F.two ? c.two : 0; if (F.two) { const o = I.p[0].o; if (!(Number.isInteger(two) && two >= 0 && two < o.length) || two === p[I.p[0].k]) no('two', `two is ${show(c.two)}. Send the place of the second ${I.p[0].l.toLowerCase()}, another than the first: ${o.map((x, k) => `${k} = ${x.t}`).join(', ')}.`) }
    const pick = F.pick ? c.pick : ''; if (F.pick && !F.pick.some(x => x.v === pick)) no('pick', `pick is ${show(c.pick)}. Send one of ${list(F.pick.map(x => `"${x.v}"`), 20)}.`);
    const x: Cond = { id: c.id, i: I.id, f: F.k, op, v, v2, n: dated ? n : 1, p, sh, br: broker ? br : '', two, pick, tf, ...(avg ? { avg } : {}), ...(ref ? { ref } : {}), ...(past ? { past } : {}), ...(by ? { by } : {}), ...(dates ? { dates } : {}), ...(place ? { place } : {}), ...(first && among === 'all' ? { among: 'all' as const } : {}), ...(w !== undefined && (pattern || w > 1) ? { w } : {}), ...(g ? { g } : {}), ...(mix ? { with: mix } : {}), ...(times ? { times } : {}), ...(c.after != null ? { after: c.after } : {}) }; if (this.on && !this.knows(x, I, F)) no('i', this.only(`${I.n}${past ? ' against its own past' : ''}${Object.keys(p).length ? ' with these settings' : ''}`)); if (ref) this.reach(x, ref.d, `${at}ref.d`); if (x.w && F.kind === 'number') this.reach(x, x.w - 1, `${at}w`, 1); return x;
  }
  /** the rows a figure with its settings is the sum of, when it is one */
  private sums(i: Ind, f: Filter, p: Record<string, number>) { return sumsOf(i.id, f.k, Object.assign({}, ...i.p.map(q => q.o[p[q.k]].s))) }
  /** whether a condition is read from the broker sums and not from the table: between two days, by whose clients, or of several brokers as one */
  private bySums(c: Partial<Cond>): boolean { return !!c.dates || !!this.on && !!c.i && !!c.f && !!c.p && !!this.sums(this.inds.get(c.i)!, this.inds.get(c.i)!.f.find(x => x.k === c.f)!, c.p) || !!c.br?.includes('+') || !!c.i && !!c.p && this.inds.get(c.i)!.p.some(q => summed(q) && c.p![q.k]) }
  /** whether a past day has the figure */
  private knows(c: Cond, i: Ind, f: Filter): boolean { return !isPattern(i.id) && !c.past && (this.bySums(c) ? c.i === CHANGED || !!this.flows : this.wide(this.key(c, i, f)) > 0) }
  /** the newest candle of each week or month read: from when to when, and how many days it holds. One that has just begun is small in all that adds up */
  candles(cs: readonly { tf?: string; with?: { c: { tf?: string } } }[]): Record<string, Range> { const B = this.bars, tfs = [...new Set(cs.flatMap(c => [c.tf, c.with?.c.tf]))].filter((t): t is string => !!t && t in LONG); return !B ? {} : Object.fromEntries(tfs.map(t => [t, B.periods({ from: B.days[Math.max(0, B.dayAt(this.on ?? '9') - 30)], to: this.on ?? B.days.at(-1)! }, LONG[t].every)[0]])) }
  /** the market days of a figure's weeks or months: of the prices, or of the broker data */
  periods(c: Cond, every: 'week' | 'month'): Range[] | null { return !c.dates || c.with ? null : (c.i === CHANGED ? this.bars : this.flows)?.periods(c.dates, every) ?? null }
  /** the figures that can be told between two days, with the settings they can be told of; `by` CLIENTS: also by whose clients they are, "br": of several brokers as one */
  between(by?: typeof CLIENTS | 'br'): string { return [...!by && this.bars ? ['I17 Price change'] : [], ...[...this.inds.values()].flatMap(i => { const p0 = Object.fromEntries(i.p.map(q => [q.k, by === CLIENTS && q.k === CLIENTS ? 1 : q.d])), who = i.p.find(q => q.k === 'who' || q.k === 'group'), of = (p: Record<string, number>) => i.f.some(f => { const x = this.sums(i, f, p); return x && (by !== 'br' || x.one) }); if (by === CLIENTS && !i.p.some(q => q.k === CLIENTS)) return []; if (!who) return of(p0) ? [`${i.id} ${i.n}`] : [];
    const xs = who.o.filter((_, k) => of({ ...p0, [who.k]: k })).map(o => o.t); return xs.length ? [`${i.id} ${i.n} (${xs.join(', ')})`] : [] })].join('; ') }
  /** a figure of the sums for every stock, between two days or over its last so many broker days, on each of the days asked (0 the newest), laid out as the table's own blocks are; a stock nobody traded in them has no percent */
  private spans(c: Cond, i: Ind, f: Filter, days: readonly number[]): { n: number; days: number; t: Uint16Array; v: Float32Array } | null {
    if (c.i === CHANGED) { const B = this.bars, r = c.dates; if (!B || !r) return null; const names = this.rows.map(x => x.ticker), was = B.closes(B.dayAt(r.from) - 1, names), now = B.closes(B.dayAt(r.to), names); return { n: this.n, days: days.length, t: Uint16Array.from(names.keys()), v: Float32Array.from({ length: this.n * days.length }, (_, k) => (now[k % this.n] / was[k % this.n] - 1) * 100) } }
    const W = this.flows, s = this.sums(i, f, c.p); if (!W || !s) return null; const len = lengthOf(Object.assign({}, ...i.p.map(q => q.o[c.p[q.k]].s))), at = W.stocks.flatMap((x, k) => { const t = this.place.get(x); return t === undefined ? [] : [[k, t]] }), n = at.length, v = new Float32Array(n * days.length).fill(NaN);
    days.forEach((d, j) => { const r = c.dates ?? W.ending(d, len); if (!r) return; const net = W.sum(s.rows(c.br), r), all = s.of ? W.sum([s.of], r) : null; at.forEach(([k], m) => { if (!all || all[k]) v[j * n + m] = all ? 100 * net[k] / all[k] : net[k] }) });
    return { n, days: days.length, t: Uint16Array.from(at, x => x[1]), v };
  }
  /** the newest `need` days of a figure, wherever it is kept; of one broker every stock first as if the broker had not traded it, then those it did */
  private blocks(c: Cond, i: Ind, f: Filter, key: string, need: number) { return this.bySums(c) ? [this.spans(c, i, f, Array.from({ length: need }, (_, d) => d))] : c.br ? [this.got(brokerKey(key, NOBODY), need), this.got(brokerKey(key, c.br), need)] : [this.got(key, need)] }
  private lists = new Map<string, string[]>();
  /** the names of a field of the stocks (sector, industry, indices, groups), those of the most stocks first */
  /** for the figures of every day (after.ts): an indicator, the series a condition reads, and whether that is a sum of net buying */
  ind(id: string): Ind { return this.inds.get(id)! }
  keyOf(c: Cond): string { const i = this.inds.get(c.i)!; return this.key(c, i, i.f.find(x => x.k === c.f)!) }
  summed(c: Cond): boolean { const i = this.inds.get(c.i)!; return !!this.flows && !!this.sums(i, i.f.find(x => x.k === c.f)!, c.p) }
  /** a sum of net buying on every broker day, over its own length: of a stock by its place in the table; NaN where there is none */
  sumsByDay(c: Cond): { first: string; of(k: number, day: string): number } {
    const W = this.flows!, i = this.inds.get(c.i)!, s = this.sums(i, i.f.find(x => x.k === c.f)!, c.p)!, len = lengthOf(Object.assign({}, ...i.p.map(q => q.o[c.p[q.k]].s))), net = W.every(s.rows(c.br), len), all = s.of ? W.every([s.of], len) : null, at = new Map(W.stocks.flatMap((x, k) => { const t = this.place.get(x); return t === undefined ? [] : [[t, k] as const] }));
    return { first: net.days[len - 1] ?? W.last, of: (k, day) => { const p = at.get(k), d = net.at.get(day); if (p === undefined || d === undefined) return NaN; const x = net.v[d * W.stocks.length + p], y = all ? all.v[d * W.stocks.length + p] : 1; return all ? y ? 100 * x / y : NaN : x } };
  }
  /** the names of a list with how many stocks each holds, the largest first */
  sizes(field: string): [string, number][] { const m = new Map<string, number>(); for (const r of this.rows) for (const y of [(r as any)[field]].flat()) if (y) m.set(y, (m.get(y) ?? 0) + 1); return this.names(field).map(n => [n, m.get(n)!]) }
  names(field: string): string[] { let x = this.lists.get(field); if (!x) { const m = new Map<string, number>(); for (const r of this.rows) for (const y of [r[field]].flat()) if (y) m.set(y, (m.get(y) ?? 0) + 1); this.lists.set(field, x = [...m].sort((a, b) => b[1] - a[1] || (a[0] < b[0] ? -1 : 1)).map(y => y[0])) } return x }
  private uni(u: any, at: string): Uni {
    const no = (f: string, m: string): never => { throw new Refused(at + f, m) }; if (!u || typeof u !== 'object' || Array.isArray(u)) no('', 'uni must be an object; send {} for every stock.');
    const yes = (k: string): boolean => { const x = u[k] ?? false; return typeof x === 'boolean' ? x : no(k, `${k} is ${show(x)}. Send true or false.`) as never }, texts = (k: string) => { const x = u[k] ?? []; if (!Array.isArray(x) || x.length > 200 || !x.every(y => typeof y === 'string')) no(k, `${k} must be a list of names; send [] for all.`); return x as string[] }, n = (k: string, x: unknown) => x === null || x === undefined ? null : typeof x === 'number' && Number.isFinite(x) ? x : no(k, `${k} is ${show(x)}. Send a number, or null for none.`) as never;
    const cap = u.cap ?? [null, null]; if (!Array.isArray(cap) || cap.length !== 2) no('cap', 'cap must be [from, to] in trillions of rupiah, each a number or null.'); const radar = u.radar ?? {}; if (typeof radar !== 'object' || Array.isArray(radar)) no('radar', 'radar must be an object {list: level}, for example {"S1": "Standard"} or {"S1": {"l": "Standard", "run": "2"}}.');
    const picks = Object.fromEntries(Object.entries(radar).map(([k, x]: [string, any]): [string, RadarPick] => { const f = `radar.${k}`, r = this.catalog.radar.find(x => x.id === k) ?? no(f, `There is no Radar list ${show(k)}. Use ${list(this.catalog.radar.map(x => x.id))}.`) as never, q = typeof x === 'string' ? { l: x } : x ?? {}, l = q.l, near = q.near ?? false, run = q.run ?? '';
      if (!r.lv.some(x => x[0] === l)) no(f, `The level is ${show(l)}. ${k} has ${r.lv.map(x => x[0]).join(', ')}.`); if (typeof near !== 'boolean') no(f, `near is ${show(near)}. Send true for the near misses, or false.`);
      if (run !== '' && !(typeof run === 'string' && /^(new|[2-9]|[1-9]\d)$/.test(run))) no(f, `run is ${show(run)}. Send "new" for the first day, "2" to "99" for that many result days in a row or more, or "".`); if (near && run) no(f, 'A near miss has no result days in a row: send run "" with near true.'); return [k, { l, near, run }] }));
    const lists = Object.keys(picks).length, least = u.radar_min ?? null; if (least !== null && !(Number.isInteger(least) && least >= 0 && least <= Math.max(1, lists))) no('radar_min', `radar_min is ${show(least)}. Send in how many of the Radar lists chosen a stock must be, 1 to ${Math.max(1, lists)}, null for every one, or 0 for none of them.`);
    const back = u.radar_day ?? 0, most = Math.max(1, this.radarDays.length) - 1; if (!Number.isInteger(back) || back < 0 || back > most) no('radar_day', `radar_day is ${show(back)}. Send how many result days before the newest one: 0 to ${most}.`);
    const only = [...new Set(texts('only').map(x => x.trim().toUpperCase()))]; for (const t of only) if (!this.place.has(t)) no('only', this.none(t) ?? `There is no stock ${show(t)} here. Send the four letters of each stock, for example "BBCA".`);
    // what is left out: names of the lists as they stand here, each asked for or left out, not both
    const not: Not = {}; if (u.not != null) { if (typeof u.not !== 'object' || Array.isArray(u.not)) no('not', 'not must be an object of lists, for example {"idx": ["LQ45"]}; leave it out where nothing is left out.');
      for (const k of Object.keys(u.not)) { if (!(NOTS as readonly string[]).includes(k)) no(`not.${k}`, `Stocks are left out by ${NOTS.map(x => `"${x}"`).join(', ')}, not by ${show(k)}.`); const xs = u.not[k] ?? []; if (!Array.isArray(xs) || xs.length > 200 || !xs.every((y: unknown) => typeof y === 'string')) no(`not.${k}`, `not.${k} must be a list of names; leave it out for none.`);
        const ys = [...new Set((xs as string[]).map(x => k === 'only' ? x.trim().toUpperCase() : x))], both = ys.find(y => (u[k] ?? []).includes(y)); if (k === 'only') for (const t of ys) if (!this.place.has(t)) no('not.only', `There is no stock ${show(t)} here. Send the four letters of each stock, for example "BBCA".`); if (both) no(`not.${k}`, `${show(both)} is asked for and left out at once. Take it out of one of the two.`); if (ys.length) not[k as keyof Not] = ys } }
    return { ...(Object.keys(not).length ? { not } : {}), only, idx: texts('idx'), sec: texts('sec'), ind: texts('ind'), grp: texts('grp'), cap: [n('cap[0]', cap[0]), n('cap[1]', cap[1])], adv: n('adv', u.adv), price: n('price', u.price), stale: yes('stale'), brk: yes('brk'), radar: picks, radar_min: least === null || !lists || least >= lists ? null : least /* one form for one meaning */, radar_day: back, liquid: yes('liquid') };
  }

  /* ---- the answer ---- */
  /** today's figure of every stock of an indicator's first filter, its settings by their words: two of the page's own columns are figures of the table */
  private day0(id: string, words: Record<string, string> = {}): Float64Array {
    const out = new Float64Array(this.n).fill(NaN), i = this.inds.get(id); if (!i) return out; const k = seriesKey(this.own1.get(id)!, { f: i.f[0].k, p: Object.fromEntries(i.p.map(q => [q.k, words[q.k] ? q.o.findIndex(o => o.t === words[q.k]) : q.d])) }), b = this.got(this.same[k] ?? k, 1); if (b) for (let j = 0; j < b.n; j++) out[b.t[j]] = b.v[j]; return out;
  }
  private key(c: Cond, i: Ind, f: Filter): string { const k = seriesKey(this.own1.get(i.id)!, { f: f.k, p: c.p, ...(f.two ? { two: c.two } : {}), ...(f.pick ? { pick: c.pick } : {}) }), own = this.same[k] ?? k; return atTf(own, c.tf) }
  /** whether any figure of an indicator is in this table: one whose data was not published is not offered (chat.ts dictionary) */
  has(id: string): boolean { this.held ??= new Set(this.table.keys().map(k => k.split('.')[0])); return isPattern(id) || !this.moved.has(id) && (this.held.has(id) || Object.keys(this.same).some(k => k.startsWith(`${id}.`))) }
  private held?: Set<string>;
  /** where the figures of a filter lie now, from its lowest twentieth to its highest, in the catalog's unit, the settings the default ones; null where fewer than 20 stocks have one: it tells a reader the sign and the size of a number */
  range(id: string, filter: string): [number, number] | null {
    const i = this.inds.get(id), f = i?.f.find(x => x.k === filter); if (!i || f?.kind !== 'number') return null; const p = Object.fromEntries(i.p.map(q => [q.k, q.o[q.d].b ? 0 : q.d]));
    const v = Array.from(this.column({ id: '', i: id, f: filter, op: 'gt', v: 0, v2: null, n: 1, p, sh: 0, br: '', two: 0, pick: '', tf: DAY }).v).filter(Number.isFinite).sort((a, b) => a - b); if (v.length < 20) return null; const at = (q: number) => Number(v[Math.floor(q * (v.length - 1))].toPrecision(2)); return [at(.05), at(.95)];
  }
  /** One condition on every stock. The figures are kept in single precision, so a number typed is compared in it too: 0.7
      then equals a stored 0.7, and is not a hair above it. */
  column(c: Cond): Column {
    const N = this.n, ok = new Uint8Array(N), v = new Float64Array(N).fill(NaN), ago = new Int8Array(N).fill(-1), i = this.inds.get(c.i)!, f = i.f.find(x => x.k === c.f)!, unit = unitOf(i, f, c.p), scale = scaleOf(unit);
    const cross = c.op[0] === 'x', key = this.key(c, i, f), W = c.w ?? 1, days = f.kind !== 'number' ? 6 : cross ? c.n + 1 : (c.sh || 0) + W;
    const out = c.op === 'out'; if (isPattern(c.i)) { const pat = found(this.scans[c.tf], c.i, c.pick, c.w); if (out) { if (this.scans[c.tf]) for (let k = 0; k < N; k++) { v[k] = 0; ok[k] = +!pat.has(this.rows[k].ticker) } return { ok, v, ago } } for (const t of pat.keys()) { const k = this.place.get(t); if (k !== undefined) { ok[k] = 1; v[k] = 0; ago[k] = 0 } } if (this.scans[c.tf]) for (let k = 0; k < N; k++) v[k] = 0; return { ok, v, ago, pat } }
    if (this.moved.has(c.i)) return { ok, v, ago }; if (c.past) return this.own(c, f, key, scale, { ok, v, ago });
    if (c.place) return this.among(c, this.column({ ...c, place: undefined, op: 'gt', v: 0, v2: null }).v, ago);
    if (c.with || c.times) { if (!c.avg && !c.ref) return this.daily(c); const x = this.past(c, 0); return c.avg ? this.against(c, x, ago) : this.beside(c, x, ago) }
    for (const b of this.blocks(c, i, f, key, days)) { if (!b) continue; const { n, v: X } = b; for (let k = 0; k < n; k++) { ok[b.t[k]] = 0; v[b.t[k]] = NaN; ago[b.t[k]] = -1 }
    if (f.kind === 'number') {
      const a = Math.fround((c.v ?? 0) * scale), z = Math.fround((c.v2 ?? 0) * scale);
      // a percent of a billionth is what arithmetic leaves of a price that stands on its average: it is on it, not above
      if (unit === '%') for (let k = 0; k < X.length; k++) if (Math.abs(X[k]) < 1e-9) X[k] = 0;
      for (let k = 0; k < n; k++) {
        const s = b.t[k], now = X[k]; if (cross) { v[s] = now / scale; for (let d = 0; d < c.n; d++) { const x = X[d * n + k], y = X[(d + 1) * n + k]; if (c.op === 'xu' ? y <= a && x > a : y >= a && x < a) { ok[s] = 1; ago[s] = d; break } } continue }
        // on one of the newest W candles: the nearest one on which it held is told, with its figure; where it held on none, the newest figure
        for (let d = 0; d < W && d + (c.sh || 0) < b.days; d++) {
          // a change of two stored figures is as exact as the larger of them
          const y = X[d * n + k], old = c.sh ? X[(d + c.sh) * n + k] : 0, x = c.sh ? y - old : y, e = c.sh ? 1.2e-7 * Math.max(Math.abs(y), Math.abs(old)) : 0; if (!d) v[s] = x / scale;
          if (c.op === 'gt' ? x > a + e : c.op === 'lt' ? x < a - e : c.op === 'bt' ? x >= a - e && x <= z + e : x < a - e || x > z + e) { ok[s] = 1; if (W > 1) { v[s] = x / scale; ago[s] = d } break }
        }
      }
    } else if (f.kind === 'line') for (let k = 0; k < n; k++) { const s = b.t[k]; v[s] = X[k]; if (!cross) { ok[s] = +((X[n + k] & (c.op === 'ab' ? 1 : 2)) !== 0);
      // how long ago it last stood there; a table from before that was kept has it until the candle before it last crossed to the other side
      if (W > 1) { const d = ok[s] ? 0 : b.days > 4 ? X[(c.op === 'ab' ? 4 : 5) * n + k] : X[(c.op === 'ab' ? 3 : 2) * n + k] + 1; if (ok[s]) ago[s] = 0; else if (d >= +(b.days <= 4) && d < W) { ok[s] = 1; ago[s] = d } } } else { const d = X[(c.op === 'xu' ? 2 : 3) * n + k]; if (d >= 0 && d < c.n) { ok[s] = 1; ago[s] = d } } }
    // a signal is seen while its state is on, or on the day it happened, whichever is nearer
    else for (let k = 0; k < n; k++) { const s = b.t[k], x = X[k], y = X[n + k], d = x >= 0 && y >= 0 ? Math.min(x, y) : x >= 0 ? x : y >= 0 ? y : -1; v[s] = 0; const on = d >= 0 && d < c.n; ok[s] = +(on !== out); if (on) ago[s] = d }
    }
    return c.avg ? this.against(c, v, ago) : c.ref ? this.beside(c, v, ago) : { ok, v, ago };
  }
  /** A figure against the stock's own past, on any of its newest `n` days, the nearest one told; `v` is then how far it stood on that day (in standard deviations, or its place in percent), or the figure itself with its average beside it */
  private own(c: Cond, f: Filter, key: string, scale: number, to: Column): Column {
    const kind = c.past!, b = this.got(pastKey(key, kind), c.n), { ok, v, ago } = to; if (!b) return to; const len = f.past![kind]![1], a = Math.fround(c.v ?? 0), raw = kind === 'avg' ? this.past({ ...c, n: 1, past: undefined }, 0) : null, lim = raw ? new Float64Array(this.n).fill(NaN) : undefined, olds = raw ? Array.from({ length: b.days }, (_, d) => d ? this.past({ ...c, n: 1, past: undefined }, d) : raw) : [];
    for (let k = 0; k < b.n; k++) { const s = b.t[k]; let at = -1;
      for (let d = 0; d < b.days && at < 0; d++) { const x = b.v[d * b.n + k]; if (Number.isNaN(x)) continue; if (kind === 'pct') { const [lo, hi] = placeOf(x, len); if (c.op === 'gt' ? lo > a : hi < a) at = d } else if (raw && c.by ? far(olds[d][s], olds[d][s] - x / scale, c) : c.op === 'gt' ? x > a : c.op === 'lt' ? x < -a : Math.abs(x) > a) at = d }
      const d = Math.max(0, at), x = b.v[d * b.n + k]; if (at >= 0) { ok[s] = 1; if (c.n > 1) ago[s] = at } if (Number.isNaN(x)) continue;
      if (raw) { v[s] = olds[d][s]; lim![s] = v[s] - x / scale } else v[s] = kind === 'pct' ? placeOf(x, len).reduce((p, q) => p + q) / 2 : x }
    return lim ? { ...to, lim } : to;
  }
  /** every stock's figure of `d` days before its newest, in the catalog's unit */
  past(c: Cond, d: number): Float64Array {
    if (c.with) return this.two(c, d); const i = this.inds.get(c.i)!, f = i.f.find(x => x.k === c.f)!, key = this.key(c, i, f), unit = unitOf(i, f, c.p), scale = scaleOf(unit), v = new Float64Array(this.n).fill(NaN), need = d + c.sh + 1; if (this.moved.has(c.i)) return v;
    // of the sums only the days that are wanted are added up
    if (this.bySums(c)) { const b = this.spans(c, i, f, c.sh ? [d, d + c.sh] : [d]); if (b) for (let k = 0; k < b.n; k++) v[b.t[k]] = (b.v[k] - (c.sh ? b.v[b.n + k] : 0)) / scale; return v }
    for (const b of this.blocks(c, i, f, key, need)) { if (!b) continue; for (let k = 0; k < b.n; k++) v[b.t[k]] = b.days < need ? NaN : (b.v[d * b.n + k] - (c.sh ? b.v[(d + c.sh) * b.n + k] : 0)) / scale } return v;
  }
  /** one figure less another, or divided by it, on the same day: broker data may be some days behind the prices, so earlier days are matched by their dates. Divided by nothing or less there is no figure */
  private two(c: Cond, d: number): Float64Array {
    const { how, c: o } = c.with!, own = { ...c, with: undefined }, uo = (x: Cond) => { const i = this.inds.get(x.i)!; return unitOf(i, i.f.find(f => f.k === x.f)!, x.p) }, ua = uo(own), k0 = scaleOf(uo(o)) / scaleOf(ua), a = this.past(own, d), seen = new Map<number, Float64Array>(), other = (n: number) => { let x = seen.get(n); if (!x) seen.set(n, x = this.past(o, n)); return x }, most = d ? this.kept(o) : 1;
    for (let k = 0; k < this.n; k++) { if (Number.isNaN(a[k])) continue; let n = d; if (d) { const day = this.dayOf(k, own, d); if (day !== null && day !== this.dayOf(k, o, d)) { n = -1; for (let m = 0; m < most; m++) if (this.dayOf(k, o, m) === day) { n = m; break } } } const b = n < 0 ? NaN : other(n)[k] * k0; a[k] = how === 'minus' ? a[k] - b : b > 0 ? a[k] / b * (money(ua) ? 100 : 1) : NaN }
    return a;
  }
  /** a number read day by day: on how many of the newest candles it held, or the nearest on which it did */
  private daily(c: Cond): Column {
    const N = this.n, ok = new Uint8Array(N), v = new Float64Array(N).fill(NaN), ago = new Int8Array(N).fill(-1), held = new Uint8Array(N), W = c.w ?? 1, need = c.times ?? 1, a = Math.fround(c.v ?? 0), z = Math.fround(c.v2 ?? 0);
    for (let d = 0; d < W; d++) { const x = this.past(c, d); for (let k = 0; k < N; k++) { const y = Math.fround(x[k]); if (Number.isNaN(y)) continue; if (Number.isNaN(v[k])) v[k] = x[k]; if (c.op === 'gt' ? y > a : c.op === 'lt' ? y < a : c.op === 'bt' ? y >= a && y <= z : y < a || y > z) { if (!held[k]++ && W > 1 && !c.times) { v[k] = x[k]; ago[k] = d } } } }
    for (let k = 0; k < N; k++) ok[k] = +(held[k] >= need); return { ok, v, ago, ...(c.times ? { held } : {}) };
  }
  /** the days, the newest first, on which a condition held for a stock: every one of a number's, the last one of an event's */
  private daysHeld(c: Cond, col: Column): (k: number) => { d: number; day: string; v: number }[] {
    const f = this.inds.get(c.i)!.f.find(x => x.k === c.f)!, one = (d: number, v: number, k: number) => { const day = this.dayOf(k, c, d); return day === null ? [] : [{ d, day, v }] };
    if (f.kind !== 'number') return k => !col.ok[k] ? [] : one(isPattern(c.i) ? col.pat!.get(this.rows[k].ticker)![0].age : col.ago[k], NaN, k);
    const cross = c.op[0] === 'x', W = cross ? c.n : c.w ?? 1, vs = Array.from({ length: W + +cross }, (_, d) => this.past(c, d)), a = Math.fround(c.v ?? 0), z = Math.fround(c.v2 ?? 0), on = (d: number, k: number) => { const y = Math.fround(vs[d][k]); return cross ? c.op === 'xu' ? y > a && vs[d + 1][k] <= a : y < a && vs[d + 1][k] >= a : c.op === 'gt' ? y > a : c.op === 'lt' ? y < a : c.op === 'bt' ? y >= a && y <= z : y < a || y > z };
    return k => Array.from({ length: W }, (_, d) => d).flatMap(d => on(d, k) ? one(d, vs[d][k], k) : []);
  }
  /** Conditions that came one after the other: the first on the earliest day it held, each next one on the earliest day after that; the cells then tell those days */
  private inOrder(a: Ask, cols: Column[]): void {
    const at = new Map(a.conds.map((c, j) => [c.id, j])), next = (id: string) => a.conds.flatMap((c, j) => c.after === id ? [j] : []), tell = (j: number, k: number, x: { d: number; v: number } | undefined) => { const q = cols[j]; q.ok[k] = +!!x; if (x) { q.ago[k] = x.d; if (Number.isFinite(x.v)) q.v[k] = x.v } };
    for (const [j0, c0] of a.conds.entries()) { if (c0.after !== undefined && at.has(c0.after) || !next(c0.id).length) continue;
      const walk = (j: number, was: Map<number, string> | null) => { const held = this.daysHeld(a.conds[j], cols[j]), mine = new Map<number, string>(); for (let k = 0; k < this.n; k++) { const x = was && !was.has(k) ? undefined : held(k).filter(y => !was || y.day > was.get(k)!).at(-1); if (was || x) tell(j, k, x); if (x) mine.set(k, x.day) } for (const n of next(a.conds[j].id)) walk(n, mine) }; walk(j0, null) }
  }
  /** a figure against that of one stock: as much or more, as little or less. The stock itself is what the others are compared with, so it is not found; of an earlier day it may be */
  private beside(c: Cond, v: Float64Array, ago: Int8Array): Column {
    const { t, d } = c.ref!, me = this.place.get(t)!, x = this.past(c, d)[me], e = edgeOf(x, c), ok = new Uint8Array(this.n), up = c.op === 'gt'; let below = 0, has = 0, next = up ? -Infinity : Infinity;
    if (Number.isFinite(x)) for (let k = 0; k < this.n; k++) { if (!Number.isFinite(v[k])) continue; has++; if (v[k] < x) below++; if (up ? v[k] >= e : v[k] <= e) ok[k] = +(k !== me || d > 0); else next = up ? Math.max(next, v[k]) : Math.min(next, v[k]) }
    return { ok, v, ago, ref: { t, v: Number.isFinite(x) ? Number(x.toPrecision(7)) : null, day: this.dayOf(me, c, d), above: has ? Math.round(100 * below / has) : null, bound: between(e, next, up ? 'high' : 'low') } };
  }
  /** how many days before its newest a stock's figure of a day is, or of the last day before it; the earliest kept where that is older */
  back(t: string, c: Pick<Cond, 'i' | 'tf'>, day: string): number { const k = this.at(t); for (let d = 0; d < DAYS_KEPT; d++) { const x = this.dayOf(k, c, d); if (x !== null && x <= day) return d } return DAYS_KEPT - 1 }
  /** the day a stock's figure of `d` days before its newest is of; null for a shorter timeframe, and for days older than are listed */
  dayOf(k: number, c: Pick<Cond, 'i' | 'tf'> & Partial<Cond>, d: number): string | null {
    if (this.bySums(c)) return this.flows?.day(d) ?? null; const M = this.table.file.meta, days: string[] = M.days ?? []; if (c.tf !== DAY || !days.length) return null; if (M.kinds?.broker?.includes(c.i)) return days[(M.last?.flow ?? 0) + d] ?? null; const r = this.rows[k], g = M.kinds?.flow?.includes(c.i) ? 'flow' : M.kinds?.trade?.includes(c.i) ? 'trade' : '', from = g ? r.cal?.last?.[g] ?? M.last?.[g] ?? 0 : 0, pos: number[] | undefined = r.cal?.pos;
    if (!pos || M.kinds?.market?.includes(c.i)) return days[from + d] ?? null; const a = pos.findIndex(p => p < 0 || p >= from), p = a < 0 ? -1 : pos[a + d] ?? -1; return p < 0 ? null : days[p];
  }
  /** the groups a stock is in, of the kind an average or a place is of */
  private groupsOf(a: Avg): (k: number) => string[] { const field = AVG[a.k][0], set = a.k === 'set' ? new Set(a.n.split(',')) : null; return k => set ? set.has(this.rows[k].ticker) ? [a.n] : [] : !field ? [''] : [this.rows[k][field]].flat().filter(Boolean) }
  /** where a figure stands among the stocks of a group: how many of the others have a lower one, in %; the group's own stocks and any other are placed among it alike */
  private among(c: Cond, x: Float64Array, ago: Int8Array): Column {
    const N = this.n, ok = new Uint8Array(N), v = new Float64Array(N).fill(NaN), a = c.place!, own = a.k.startsWith('own'), has = new Map<string, number[]>(), of = this.groupsOf(a);
    for (let k = 0; k < N; k++) if (Number.isFinite(x[k])) for (const g of of(k)) { const xs = has.get(g); if (xs) xs.push(x[k]); else has.set(g, [x[k]]) } for (const xs of has.values()) xs.sort((p, q) => p - q);
    for (let k = 0; k < N; k++) { if (!Number.isFinite(x[k])) continue; const mine = of(k), g = own ? mine[0] ?? '\0' : a.n, xs = has.get(g) ?? [], others = xs.length - +mine.includes(g); if (others < 1) continue; let lo = 0, hi = xs.length; while (lo < hi) { const m = lo + hi >> 1; if (xs[m] < x[k]) lo = m + 1; else hi = m }
      const y = v[k] = 100 * lo / others; ok[k] = +(c.op === 'gt' ? y > c.v! : c.op === 'lt' ? y < c.v! : c.op === 'bt' ? y >= c.v! && y <= c.v2! : y < c.v! || y > c.v2!) }
    return { ok, v, ago };
  }
  /** a figure against the average of a group's own figures: the stocks of the group that have one, however few */
  private against(c: Cond, v: Float64Array, ago: Int8Array): Column {
    const N = this.n, ok = new Uint8Array(N), lim = new Float64Array(N).fill(NaN), a = c.avg!, sum = new Map<string, [number, number]>(), of = this.groupsOf(a);
    for (let k = 0; k < N; k++) if (Number.isFinite(v[k])) for (const g of of(k)) { const s = sum.get(g) ?? [0, 0]; s[0] += v[k]; s[1]++; sum.set(g, s) }
    const mean = (g: string) => { const s = sum.get(g); return s?.[1] ? s[0] / s[1] : NaN }, own = a.k.startsWith('own'), all = mean(a.n);
    for (let k = 0; k < N; k++) { const m = lim[k] = own ? mean(of(k)[0] ?? '\0') : all; ok[k] = +(c.by ? far(v[k], m, c) : c.op === 'gt' ? v[k] > m : v[k] < m) }
    return { ok, v, ago, lim, ...(own ? {} : { avg: { v: Number.isFinite(all) ? Number(all.toPrecision(6)) : null, n: sum.get(a.n)?.[1] ?? 0 } }) };
  }
  private radar(id: string, p: RadarPick, liquid: boolean, back: number): number[] { const x = this.radarDays[back]?.at[id]?.[p.l.toLowerCase()]?.[liquid ? 'liquid' : 'broad']; if (!x) return []; return p.near ? x.near : !p.run ? x.hit : x.hit.filter((_, i) => p.run === 'new' ? x.run[i] === 1 : x.run[i] >= +p.run) }
  /** which stocks the sectors and industries chosen leave. A sector and an industry both say what a company does, so "banks, infrastructure" (an industry and a sector) is the stocks of either, not of both at once, which none is;
      an industry of a chosen sector narrows that sector: Energy with Coal is coal alone, and Infrastructures beside them stays whole (the user 2026-12-27: "cari saham bang, infra") */
  private trades(sec: string[], ind: string[]): (r: { sector: string | null; industry: string | null }) => boolean {
    if (!sec.length || !ind.length) return r => (!sec.length || sec.includes(r.sector!)) && (!ind.length || ind.includes(r.industry!));
    const within = new Set<string>(), narrowed = new Set<string>(); for (const r of this.rows) if (sec.includes(r.sector!) && ind.includes(r.industry!)) { within.add(r.industry!); narrowed.add(r.sector!) }
    return r => ind.includes(r.industry!) && (!within.has(r.industry!) || sec.includes(r.sector!)) || sec.includes(r.sector!) && !narrowed.has(r.sector!);
  }
  /** which stocks the page's filter bar leaves */
  private inside(u: Uni): Uint8Array {
    const has = (xs: string[], x: any) => !xs.length || (Array.isArray(x) ? x.some(y => xs.includes(y)) : xs.includes(x)), trades = this.trades(u.sec, u.ind), gone = u.not, off = (xs: string[] | undefined, x: any) => !!xs?.length && [x].flat().some(y => xs.includes(y)), out = Uint8Array.from(this.rows, (r, k) => +(!(gone && (off(gone.only, r.ticker) || off(gone.idx, r.indices ?? []) || off(gone.sec, r.sector) || off(gone.ind, r.industry) || off(gone.grp, r.groups ?? []))) && has(u.only, r.ticker) && has(u.idx, r.indices ?? []) && trades(r) && has(u.grp, r.groups ?? [])
      && (u.cap[0] === null && u.cap[1] === null || r.cap != null && r.cap >= (u.cap[0] ?? 0) * 1e12 && r.cap < (u.cap[1] ?? Infinity) * 1e12) && (u.adv === null || (r.adv20_idr ?? 0) >= u.adv * 1e9) && (u.price === null || (r.last ?? 0) >= u.price) && !(u.stale && r.stale) && !(u.brk && this.broken[k])));
    const lists = Object.entries(u.radar); if (lists.length) { const n = new Uint8Array(this.n), need = u.radar_min ?? lists.length; for (const [id, p] of lists) for (const k of new Set(this.radar(id, p, u.liquid, u.radar_day))) n[k]++; for (let k = 0; k < out.length; k++) if (need ? n[k] < need : n[k]) out[k] = 0 }
    return out;
  }
  /** the first `v` of the stocks `on` by a figure; equal ones by their code. A stock without the figure is not ranked */
  private first(c: Cond, on: (k: number) => boolean): Column {
    const { v } = this.column({ ...c, op: 'gt', v: c.past ? 1 : 0 }), ok = new Uint8Array(this.n), at = new Uint16Array(this.n), xs: number[] = []; for (let k = 0; k < this.n; k++) if (Number.isFinite(v[k]) && on(k)) xs.push(k);
    xs.sort((x, y) => (v[y] - v[x]) * (c.op === 'top' ? 1 : -1) || (this.rows[x].ticker < this.rows[y].ticker ? -1 : 1)).forEach((k, j) => { at[k] = j + 1; ok[k] = +(j < c.v!) }); return { ok, v, ago: new Int8Array(this.n).fill(-1), at, of: xs.length };
  }
  private run(a: Ask, /** figures told beside the answer, that it is untrue without as well */ seen: readonly Cond[] = []) {
    // a ranking of all stocks is a condition as any other; one of the stocks that pass the rest comes after them all
    const inside = this.inside(a.uni), last = a.conds.map(after), gone: (Aside & { k: number })[] = [];
    if (a.aside) { const cs = [...a.conds, ...(a.rank ? [a.rank.c] : []), ...(a.like?.of ?? []), ...seen], why = cs.length ? this.untrue(cs) : () => null; for (let k = 0; k < this.n; k++) { const x = inside[k] ? why(k) : null; if (x) { inside[k] = 0; gone.push({ ...x, k }) } } }
    const cols = a.conds.map((c, j) => last[j] ? null! : ranks(c) ? this.first(c, k => !!inside[k]) : this.column(c)); if (a.aside || this.on || this.made) cols.forEach((x, j) => { if (x && (a.aside || this.on || a.conds[j].tf in LONG)) this.must(a.conds[j], x.v, `conds[${j}].i`) }); if (a.conds.some(c => c.after !== undefined)) this.inOrder(a, cols);
    const parts = partsOf(a.conds).filter(p => !last[p[0]]), need = a.logic === 'all' ? parts.length : Math.min(a.logic === 'any' ? 1 : a.need, parts.length), met = new Uint8Array(this.n), groups: Record<string, Uint8Array> = {};
    for (const p of parts) { let ok = cols[p[0]].ok; if (p.length > 1) { ok = ok.slice(); for (const j of p.slice(1)) for (let k = 0; k < this.n; k++) ok[k] = a.logic === 'any' ? ok[k] & cols[j].ok[k] : ok[k] | cols[j].ok[k]; groups[a.conds[p[0]].g!] = ok } for (let k = 0; k < this.n; k++) met[k] += ok[k] }
    const hit = met.map((m, k) => +(!!inside[k] && m >= need)), rest = hit.slice(), more = last.filter(Boolean).length; a.conds.forEach((c, j) => { if (last[j]) { const { ok } = cols[j] = this.first(c, k => !!rest[k]); for (let k = 0; k < this.n; k++) { met[k] += ok[k]; hit[k] &= ok[k] } } });
    return { cols, need: need + more, met, hit, /** what one condition short means where nothing comes after */ near: more ? null : need, groups, inside, gone }
  }
  private row(k: number, a: Ask, r: ReturnType<Screener['run']>): Row {
    const x = this.rows[k], cells: Record<string, Cell> = {}, num = (v: number) => Number.isFinite(v) ? Number(v.toPrecision(7)) : null; a.conds.forEach((c, j) => { const q = r.cols[j], v = q.v[k], none = Number.isNaN(v), line = this.inds.get(c.i)!.f.find(f => f.k === c.f)!.kind; cells[c.id] = { ok: !!q.ok[k], v: line === 'signal' ? null : num(v), ago: q.ago[k] < 0 ? null : q.ago[k], ...(none && !q.ok[k] ? { na: 1 as const } : {}), ...(q.lim && (c.past || c.avg?.k.startsWith('own')) ? { lim: num(q.lim[k]) } : {}), ...(q.at?.[k] ? { at: q.at[k] } : {}), ...(q.held ? { held: q.held[k] } : {}), ...(q.pat?.has(x.ticker) ? { pat: q.pat.get(x.ticker)! } : {}) } });
    const basis = this.table.file.meta.basis?.[x.ticker], note = x.stale ? `Last traded ${x.last_bar}` : this.broken[k] ? 'Price break: a corporate action the prices do not carry yet' : basis ? `Broker lots before ${basis[basis.length - 1]} are on another basis (split, bonus or rights)` : '';
    // its own data may end before the day the page names: told only when a condition reads that data
    const day0 = [...new Set(a.conds.map(c => c.tf !== DAY ? c.tf : this.inds.get(c.i)!.g === 'Flow' ? 'broker' : ''))].flatMap(k => x.late?.[k] ? [`${k === 'broker' ? 'Its broker data' : `Its ${k} candles`} end${k === 'broker' ? 's' : ''} ${x.late[k]}`] : []).join('. ');
    return { t: x.ticker, name: x.name, sector: x.sector, industry: x.industry, last: x.last, chg: x.chg_1d_pct, adv: x.adv20_idr, cap: x.cap ?? null, d5: num(this.d5[k]), d30: x.d30 ?? null, vol: num(this.vol[k]), line: x.line ?? '', note: [note, day0].filter(Boolean).join('. '), met: r.met[k], near: !r.hit[k] && r.near !== null && almost(r.met[k], r.near), ...(this.on ? { since: x.last && x.now ? num((x.now / x.last - 1) * 100) : null } : {}), ...(x.late ? { late: x.late } : {}), cells, radar: Object.fromEntries(Object.entries(a.uni.radar).map(([id, l]) => [id, this.radar(id, l, a.uni.liquid, a.uni.radar_day).includes(k)])) };
  }
  /** which stocks match, and which the narrowing leaves, by their place in the table (groups.ts) */
  matching(a: Ask, seen: readonly Cond[] = []): { hit: Uint8Array; inside: Uint8Array; /** those left out (`Ask.aside`) */ gone: Aside[] } { const { hit, inside, gone } = this.run(a, seen); return { hit, inside, gone: gone.map(({ k: _, ...x }) => x) } }
  /** a stock of the table by its place, and the names of the lists */
  stock(k: number): { ticker: string; name: string; last: number | null; chg_1d_pct: number | null; sector: string | null; industry: string | null; indices?: string[]; groups?: string[]; cap: number | null } { return this.rows[k] }
  /** the days on which a stock's price has a split, a bonus or a rights issue in it that is not adjusted: a change over one is no change of its price */
  breaks(k: number): string[] { return this.rows[k].remarks.filter((x: any) => x.code === 'PRICE_BREAK' && x.kind !== 'uncertain').map((x: any) => x.ex_date) }
  called(): { code: string; name: string }[] { return this.table.file.meta.lists ?? [] }
  /** rows of the broker sums between two broker days, by a stock's place in the table */
  netOf(rows: readonly string[], r: Pick<Range, 'from' | 'to'>): Float64Array { const W = this.flows!, x = W.sum(rows, r), out = new Float64Array(this.n); W.stocks.forEach((t, k) => { const at = this.place.get(t); if (at !== undefined) out[at] = x[k] }); return out }
  /** The stocks that match, then those one condition short. */
  screen(a: Ask): Answer {
    const r = this.run(a), hit: Row[] = [], near: Row[] = [], pass = a.conds.map(() => 0), held = Object.entries(r.groups).map(([g, ok]) => ({ g, ok, n: 0 })); let eligible = r.gone.length;
    for (let k = 0; k < this.n; k++) { if (!r.inside[k]) continue; eligible++; r.cols.forEach((c, j) => { pass[j] += c.ok[k] }); for (const h of held) h.n += h.ok[k]; if (r.hit[k]) hit.push(this.row(k, a, r)); else if (r.near !== null && almost(r.met[k], r.near)) near.push(this.row(k, a, r)) }
    const pass1 = Object.fromEntries(a.conds.map((c, j) => [c.id, pass[j]])), some = <T,>(f: (c: Column) => T | undefined) => Object.fromEntries(a.conds.flatMap((c, j) => { const x = f(r.cols[j]); return x === undefined ? [] : [[c.id, x]] })) as Record<string, T>, avg = some(c => c.avg), ref = some(c => c.ref), ranked = some(c => c.of), more = { ...(Object.keys(ranked).length ? { ranked } : {}), ...(held.length ? { groups: Object.fromEntries(held.map(h => [h.g, h.n])) } : {}), ...(Object.keys(avg).length ? { avg } : {}), ...(Object.keys(ref).length ? { ref } : {}), ...this.missed(a, r.gone) };
    if (a.like) { const near = this.nearest(a.like, hit), { of, d, t } = a.like, me = this.place.get(t)!; return { rows: near.rows, match: near.rows.length, near: 0, eligible, total: this.n, need: r.need, pass: pass1, ...more, like: { row: this.withFigures(this.row(me, { ...a, conds: [] }, { ...r, cols: [] }), of, near.now, null), day: this.dayOf(me, of[0], d), v: Object.fromEntries(of.map((c, j) => [c.id, near.ref[j]])), of: near.of } } }
    if (a.rank) { const { c, dir, n } = a.rank, { v } = this.column(c); if (a.aside || this.on || c.tf in LONG) this.must(c, v, 'rank.c.i'); const of = (x: Row) => v[this.place.get(x.t)!], all = hit.filter(x => Number.isFinite(of(x))).sort((x, y) => (of(y) - of(x)) * (dir === 'high' ? 1 : -1) || (x.t < y.t ? -1 : 1)), xs = all.slice(0, n), next = all.length > n ? of(all[n]) : NaN; for (const x of xs) x.cells.rank = { ok: true, v: Number(of(x).toPrecision(7)), ago: null };
      return { rows: xs, match: xs.length, near: 0, eligible, total: this.n, need: r.need, pass: pass1, ...more, rank: { v: xs.length ? xs[xs.length - 1].cells.rank.v : null, of: hit.length, ...(Number.isFinite(next) && xs.length && of(xs[xs.length - 1]) === next ? { tied: all.filter(x => of(x) === next).length } : {}), bound: between(xs.length ? of(xs[xs.length - 1]) : NaN, next, dir) } } }
    return { rows: [...hit, ...near], match: hit.length, near: near.length, eligible, total: this.n, need: r.need, pass: pass1, ...more };
  }
  /** of the stocks left out, those that would have stood in the answer */
  private missed(a: Ask, gone: readonly Aside[]): { aside?: Aside[] } { if (!gone.length) return {}; const { aside: _, ...all } = a, in1 = new Set(this.screen(all).rows.filter(x => !x.near).map(x => x.t)), xs = gone.filter(x => in1.has(x.t)).map(({ t, why, day }) => ({ t, why, day })); return xs.length ? { aside: xs } : {} }
  private withFigures(x: Row, of: readonly Cond[], now: readonly Float64Array[], like: number | null): Row { const k = this.place.get(x.t)!; of.forEach((c, j) => { const v = now[j][k]; x.cells[c.id] = { ok: true, v: Number.isFinite(v) ? Number(v.toPrecision(7)) : null, ago: null, ...(Number.isFinite(v) ? {} : { na: 1 as const }) } }); x.cells.like = { ok: true, v: like, ago: null }; return x }
  /** The stocks of `hit` nearest to one stock. A figure counts as its place among all stocks today, from 0 to 1; the distance is the root of the mean of the squared differences, so 100 is the same place in every
      figure. A stock without one of the figures is not compared; where the stock itself has none, nothing is found */
  private nearest(l: Like, hit: readonly Row[]): { rows: Row[]; now: Float64Array[]; ref: (number | null)[]; of: number } {
    const me = this.place.get(l.t)!, now = l.of.map(c => this.past(c, 0)), was = l.of.map((c, j) => (l.d ? this.past(c, l.d) : now[j])[me]), sorted = now.map(v => v.filter(Number.isFinite).sort()), at = (xs: Float64Array, x: number) => { if (!Number.isFinite(x) || xs.length < 2) return NaN; let a = 0, b = xs.length; while (a < b) { const m = a + b >> 1; xs[m] < x ? a = m + 1 : b = m } let e = a; while (e < xs.length && xs[e] === x) e++; return Math.min(1, (a + Math.max(a, e - 1)) / 2 / (xs.length - 1)) };
    const mine = sorted.map((xs, j) => at(xs, was[j])), use = mine.map(Number.isFinite), n = use.filter(Boolean).length, ref = was.map(x => Number.isFinite(x) ? Number(x.toPrecision(7)) : null); if (!n) return { rows: [], now, ref, of: 0 };
    const all = hit.flatMap(x => { const k = this.place.get(x.t)!; if (k === me) return []; let s = 0; for (let j = 0; j < now.length; j++) if (use[j]) { const p = at(sorted[j], now[j][k]); if (Number.isNaN(p)) return []; s += (p - mine[j]) ** 2 } return [[x, 1 - Math.sqrt(s / n)] as [Row, number]] }).sort((x, y) => y[1] - x[1] || (x[0].t < y[0].t ? -1 : 1));
    return { rows: all.slice(0, l.n).map(([x, s]) => this.withFigures(x, l.of, now, Math.round(s * 100))), now, ref, of: all.length };
  }
  /** The days, of the last 21, on which one stock met the conditions: figures only, each read on the day it is of. Beside each day what the price did on it, and since */
  days(t: string, a: Ask): Days {
    const k = this.place.get(this.ref({ t }, '').t)!, x = this.rows[k]; if (!a.conds.length) throw new Refused('conds', 'Which days are looked for: send at least one condition on a number.');
    for (const [j, c] of a.conds.entries()) { const i = this.inds.get(c.i)!, f = i.f.find(f => f.k === c.f)!, no = (m: string): never => { throw new Refused(`conds[${j}].f`, m) }; if (f.kind !== 'number') no(`${i.n}, ${f.l} is kept for today only, so its earlier days are not known. Ask for days with a filter of the kind number.`); if (c.tf !== DAY) no(`The days of a stock are looked for in its daily figures. Send tf "${DAY}".`); if (c.past) no('Against its own past a figure is known for its newest days only: ask for the stocks, not for the days of one.'); if (ranks(c)) no('A ranking is of the newest day only: ask for the stocks, not for the days of one.'); if (c.avg) no('The average of a group is known for today only. Compare with a number or with one stock.'); if (c.after !== undefined || c.times) no('One after the other, and on how many days, are asked of many stocks: ask for the stocks, or for the days of one condition.'); if (this.widthOf(c, i, f) === 1) no(`${i.n} is kept for the newest day only.`) }
    const refs: Record<string, RefFigure> = {}, at = new Map<string, Record<string, { v: number; ok: boolean }>>(), seen = a.conds.map(c => {
      const i = this.inds.get(c.i)!, f = i.f.find(f => f.k === c.f)!, w = this.widthOf(c, i, f), vs = Array.from({ length: Math.max(0, w - c.sh) }, (_, d) => this.past(c, d)[k]); let lo = c.v ?? NaN; if (c.ref) { const r = this.beside(c, this.past(c, 0), new Int8Array(this.n)).ref!; refs[c.id] = r; lo = edgeOf(this.past(c, c.ref.d)[this.place.get(c.ref.t)!], c) }
      const hi = c.v2 ?? NaN, pass = (d: number) => { const y = vs[d], b = vs[d + 1]; if (!Number.isFinite(y) || !Number.isFinite(lo)) return false; const q = Math.fround(y), l = Math.fround(lo), h = Math.fround(hi); return c.op === 'gt' ? c.ref ? y >= lo : q > l : c.op === 'lt' ? c.ref ? y <= lo : q < l : c.op === 'bt' ? q >= l && q <= h : c.op === 'no' ? q < l || q > h : Number.isFinite(b) && (c.op === 'xu' ? Math.fround(b) <= l && q > l : Math.fround(b) >= l && q < l) };
      vs.forEach((v, d) => { const day = this.dayOf(k, c, d); if (!day || !Number.isFinite(v)) return; const o = at.get(day) ?? {}; o[c.id] = { v: Number(v.toPrecision(7)), ok: pass(d) && d < (c.w ?? (c.op[0] === 'x' ? c.n : Infinity)) }; at.set(day, o) }); return c });
    // the price's own change on each day, and from that day's close to the newest one
    const roc = this.inds.get('I17')!, one = { id: '', i: 'I17', f: 'n1', op: 'gt', v: 0, v2: null, n: 1, p: Object.fromEntries(roc.p.map(q => [q.k, q.o.findIndex(o => o.t === '1')])), sh: 0, br: '', two: 0, pick: '', tf: DAY } as Cond, chg = Array.from({ length: DAYS_KEPT }, (_, d) => this.past(one, d)[k]), price = new Map(chg.map((_, d) => [this.dayOf(k, one, d), d]));
    const since = (d: number) => { let m = 1; for (let j = 0; j < d; j++) m *= 1 + chg[j] / 100; return Number.isFinite(m) ? Number(((m - 1) * 100).toPrecision(5)) : null }, parts = partsOf(a.conds), need = a.logic === 'all' ? parts.length : a.logic === 'any' ? 1 : a.need, met = (o: Record<string, { ok: boolean }>) => parts.filter(p => holds(a.logic, p.map(j => o[a.conds[j].id].ok))).length >= need, all = [...at].sort((p, q) => p[0] < q[0] ? 1 : -1).filter(([, o]) => Object.keys(o).length === seen.length);
    const days = all.filter(([, o]) => met(o)).map(([day, o]) => { const d = price.get(day); return { day, ago: d ?? -1, chg: d === undefined || !Number.isFinite(chg[d]) ? null : Number(chg[d].toPrecision(5)), since: d === undefined ? null : since(d), v: Object.fromEntries(Object.entries(o).map(([id, y]) => [id, y.v])) } }), c0 = seen[0], best = !days.length && seen.length === 1 && (c0.op === 'gt' || c0.op === 'lt') ? all.map(([day, o]) => ({ day, v: o[c0.id].v })).sort((p, q) => (q.v - p.v) * (c0.op === 'gt' ? 1 : -1))[0] : undefined;
    return { t: x.ticker, name: x.name, days, of: all.length, from: all.at(-1)?.[0] ?? null, to: all[0]?.[0] ?? null, ...(best ? { best } : {}), ...(Object.keys(refs).length ? { ref: refs } : {}) };
  }
  count(a: Ask): number { if (a.rank || a.like) return this.screen(a).match; const r = this.run(a); let n = 0; for (let k = 0; k < this.n; k++) n += r.hit[k]; return n }
  /** what a stock that is here today is told as of a day before its first one */
  none(ticker: string): string | null { return this.table.file.meta.later?.includes(ticker) ? `${ticker} had not traded yet on ${this.on}: it was listed later. Leave it out, or take a later day.` : null }
  /** a stock's place in the table */
  at(ticker: string): number { return this.place.get(ticker) ?? -1 }
  /** a stock's own sector or industry, as the lists name it */
  groupOf(ticker: string, field: 'sector' | 'industry'): string | null { return this.rows[this.at(ticker)]?.[field] ?? null }
  name(ticker: string): string { return this.rows[this.at(ticker)]?.name ?? '' }
  /** every stock's code and name, the most traded first: what a person chooses one from with @ */
  stocks(): [string, string][] { return [...this.rows].sort((a, b) => (b.adv20_idr ?? 0) - (a.adv20_idr ?? 0) || (a.ticker < b.ticker ? -1 : 1)).map(r => [r.ticker, r.name]) }
  /** the stocks a word may mean, the most traded first: a code that holds it or is one letter away, or a company's name */
  guess(word: string): [string, string][] { const w = word.trim().toUpperCase(); if (w.length < 2) return [];
    const xs = this.rows.filter(r => nearly(r.ticker, w) || r.ticker.includes(w) || w.length > 2 && (r.name ?? '').toUpperCase().split(/\W+/).includes(w)); return xs.sort((a, b) => (b.adv20_idr ?? 0) - (a.adv20_idr ?? 0)).slice(0, 4).map(r => [r.ticker, r.name]) }
  why(ticker: string, a: Ask): Row | null { const k = this.place.get(ticker); return k === undefined ? null : this.row(k, a, this.run(a)) }
  find(q: string): [string, string][] { const s = q.trim().toLowerCase(); if (!s) return []; const starts = this.rows.filter(r => r.ticker.toLowerCase().startsWith(s)), named = this.rows.filter(r => !r.ticker.toLowerCase().startsWith(s) && (r.name ?? '').toLowerCase().includes(s)); return [...starts, ...named].slice(0, 8).map(r => [r.ticker, r.name]) }
  /** the result days back a page asks the counts of, within those there are */
  backOf(x: string | null): number { const n = Number(x ?? 0); return Number.isInteger(n) ? Math.max(0, Math.min(n, this.radarDays.length - 1)) : 0 }
  /** `back`: the Radar's counts of that many result days before its newest */
  meta(liquid: boolean, back = 0): Record<string, unknown> {
    const M = this.table.file.meta, tally = (k: string): [string, number][] => { const m = new Map<string, number>(); for (const r of this.rows) for (const x of [r[k]].flat()) if (x) m.set(x, (m.get(x) ?? 0) + 1); return [...m].sort((a, b) => b[1] - a[1] || (a[0] < b[0] ? -1 : 1)) };
    return { timeframes: this.catalog.timeframes.filter(x => x === DAY || x in this.frames), frames: this.frames, day_only: this.day, price: M.price, broker: M.broker, broker_from: M.broker_first, trade: M.trade, radar_date: M.radar?.date ?? null, published: M.published_at, table: this.table.file.id, total: this.n, idx: tally('indices'), grp: tally('groups'), sec: tally('sector'), ind: tally('industry'), brokers: M.brokers, patterns: Object.fromEntries(Object.entries(this.scans).map(([tf, x]) => [tf, { version: x.version, as_of: x.as_of, finished_at: x.finished_at, n: x.rows.length }])), stale: this.rows.filter(r => r.stale).length, brk: this.broken.reduce((a, b) => a + b, 0),
      radar_days: this.radarDays.map(d => d.date), radar_day: back, radar: Object.fromEntries(this.catalog.radar.map(r => [r.id, Object.fromEntries(r.lv.map(([l]) => [l, this.radar(r.id, { l, near: false, run: '' }, liquid, back).length]))])),
      // the same list as near misses, and by the result days in a row; not of a table made before these were kept
      ...(M.radar?.days ? { radar_more: Object.fromEntries(this.catalog.radar.map(r => [r.id, Object.fromEntries(r.lv.map(([l]) => [l, { near: this.radar(r.id, { l, near: true, run: '' }, liquid, back).length, ...Object.fromEntries(RUNS.map(run => [run, this.radar(r.id, { l, near: false, run }, liquid, back).length])) }]))])) } : {}), lists: M.lists,
      // the series no stock has a figure of in this publication (their data is not published, or reaches less far back than they read)
      waiting: [...Object.keys(M.waiting), ...M.empty, ...this.moved] };
  }
}
