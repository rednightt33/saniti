/* What a condition says, in a few words: the chips under an answer of the AI Screener ("RSI 14 below 60", "Bullish Flag on 4h, in play"). They are written from the condition that was asked, never by the
   model, so a person sees what the question was read as. The names are the catalog's own. */
import type { Range } from './flows.ts';
import { codesOf, isTime } from './sums.ts';
import { DAY, unitOf, type Filter, type Ind } from './keys.ts';
import { ACTIVE, isPattern } from './patterns.ts';
import type { Ask, Avg, Cond, RefFigure, Uni } from './screen.ts';
import { RADAR } from '../../edge-bff/ai_screener/src/without.ts';
import { sideOf, after, partsOf, ranks } from '../../edge-bff/shared/screen-parts.ts';
export interface Words { id: string; /** the chip */ text: string; /** the head of its column */ head: string; kind: 'number' | 'line' | 'signal' | 'pattern'; unit: string; tf: string; /** a state that is on or not, no event of a day */ st?: 1; /** asked that it is not so: a stock found has no day of it */ not?: 1; /** a figure without decimals: a place in a list */ whole?: 1; /** a figure of the stock's industry: the table names that beside it, not the sector */ industry?: 1; /** the average it is compared with: of which group, how much and of how many stocks */ avg?: { of: string; v: number | null; n: number } }
/** a part of the market the screen is narrowed to: where it stands in the request (`uni[k]`, its value `v` in a list) and its chip */
export interface Part { k: string; v: string; text: string; /** of the Radar's lists told as one part: each list, its name and what is asked of it */ lists?: { id: string; n: string; text: string }[] }

const TF: Record<string, string> = { [DAY]: '1D' }, tfOf = (tf: string) => TF[tf] ?? tf, step = (tf: string, n: number) => `${n} ${tf === DAY ? 'day' : 'candle'}${n === 1 ? '' : 's'}`, plain = (x: number) => x.toLocaleString('en-US', { maximumFractionDigits: 6 }).replace('-', '−');
const date = (d: string) => new Date(d + 'T00:00:00Z').toLocaleDateString('en-GB', { weekday: 'short', day: 'numeric', month: 'short', timeZone: 'UTC' }).replace(',', '');
const value = (x: number | null, u: string) => x === null ? '' : x === 0 ? '0' : u.startsWith('Rp') ? `Rp ${plain(x)}${u.slice(3)}` : u === '%' || u === '×' ? plain(x) + u : plain(x) + (u ? ` ${u}` : ''), OP: Record<string, string> = { gt: 'above', lt: 'below', bt: 'between', no: 'outside', xu: 'crossed above', xd: 'crossed below', ab: 'above', be: 'below' };
/** two days as a stretch of time: "2 Mar to 29 May 2026, 54 days" */
export const spanOf = (r: Range): string => { const day = (d: string, year: boolean) => new Date(d + 'T00:00:00Z').toLocaleDateString('en-GB', { day: 'numeric', month: 'short', ...(year ? { year: 'numeric' } : {}), timeZone: 'UTC' }).replace('Sept', 'Sep'); return `${day(r.from, r.from.slice(0, 4) !== r.to.slice(0, 4))} to ${day(r.to, true)}, ${r.sessions} trading ${r.sessions === 1 ? 'day' : 'days'}` };
/** one broker, or several counted as one: "brokers AK + BK + RX" */
const brokers = (br: string): string => { const xs = codesOf(br); return xs.length > 1 ? `brokers ${xs.join(' + ')}` : `broker ${br}` };
/** settings a reader needs even when they are the default ones: whose trades, over how long. The market is told where it is not the usual one, the regular market: a crossing in Nego is in the figure then, also of one that has no other (FL56) */
const ALL = 'All markets', TOLD = /^(who|window|group|since|top|anchor|period|against)$/;
/** the group an average is of: a list's name (screen.ts meta.lists has a group's), else the name itself */
const groupOf = (a: Avg, called: Map<string, string>) => a.k === 'all' ? 'every stock' : a.k === 'own_sec' ? 'its own sector' : a.k === 'own_ind' ? 'its own industry' : called.get(a.n) ?? a.n;
function name(i: Ind & { p: any[] }, c: Cond): { len: string; rest: string[] } {
  const own = i.p.filter(p => !(p as any).len && !(p as any).as).filter(p => TOLD.test(p.k) || c.p[p.k] !== p.d || p.k === 'board' && p.o[c.p[p.k]].t === ALL).map(p => c.dates && isTime(p) ? spanOf(c.dates) : p.o[c.p[p.k]].b ? brokers(c.br) : p.o[c.p[p.k]].t); return { len: i.p.filter(p => (p as any).len).map(p => p.o[c.p[p.k]].t).join(' '), rest: own };
}
/** an indicator's name with the filter's: a filter that begins with the indicator's name is said once ("Profit or loss, Rp") */
const both = (i: Ind & { h: string; f: Filter[] }, f: Filter & { alone?: 1 }, len: string): string => { const title = `${i.h}${len ? ` ${len}` : ''}`; return i.f.length === 1 || f.l === i.h ? title : f.alone || !len && f.l.startsWith(`${i.h},`) ? f.l : `${title}: ${f.l}` };
/** a setting that says what the name is of (`as`: "Sector") puts its choice into the name: "Industry gain vs IHSG", and is not told beside it */
const naming = <T extends Ind & { p: any[] }>(i: T, c: Cond): T => { const as = i.p.find(p => p.as && c.p[p.k] !== p.d); if (!as) return i; const to = as.o[c.p[as.k]].t as string, put = (t: string) => t.replace(new RegExp(as.as, 'gi'), m => m[0] === m[0].toUpperCase() ? to : to.toLowerCase()); const x = i as any; return { ...x, h: put(x.h), ...(x.s ? { s: put(x.s) } : {}), f: x.f.map((f: Filter) => ({ ...f, l: put(f.l) })) } };
/** the unit of the figure a condition has: a place among stocks is a percent of them */
export const unitIn = (i: Ind, f: Filter, c: Cond): string => c.place ? '%' : unitOf(i, f, c.p);
const placeT = (c: Cond, lists?: Map<string, string>) => `place among ${c.place!.k === 'all' ? 'all stocks' : groupOf(c.place!, lists ?? new Map())}`;
/** a figure by its name, without what it is compared with: "Net buying in a row (Foreign)" */
export function titleOf(c: Cond, i0: Ind & { h: string; f: Filter[] }, lists?: Map<string, string>): string { const i = naming(i0 as any, c) as typeof i0, f = i.f.find(x => x.k === c.f)!, { len, rest } = name(i as any, c); return `${both(i, f, len)}${rest.length ? ` (${rest.join(', ')})` : ''}${c.tf === DAY ? '' : ` on ${tfOf(c.tf)}`}${c.place ? `, ${placeT(c, lists)}` : ''}` }
/** a figure as it is said, three digits of it: "53.7%", "Rp 12.3 B" */
export const figureOf = (v: number, i: Ind & { f: Filter[] }, f: Filter, c: Cond): string => value(Math.abs(v) >= 1000 ? Math.round(v) : Number(v.toPrecision(3)), unitOf(i, f, c.p));
export function wordsOf(c: Cond, i0: Ind & { h: string; s?: string; f: Filter[] }, many: boolean, lists: Map<string, string>, avg?: { v: number | null; n: number }, ref?: RefFigure): Words {
  const i = naming(i0 as any, c) as typeof i0, f = i.f.find(x => x.k === c.f)!, unit = unitIn(i, f, c), { len, rest } = name(i as any, c), on = c.tf !== DAY || many ? ` on ${tfOf(c.tf)}` : '', back = (n: number) => n === 1 ? c.tf === DAY ? 'today' : 'on the last candle' : `in the last ${step(c.tf, n)}`, base = { id: c.id, unit, tf: c.tf, ...((f as any).whole ? { whole: 1 as const } : {}), ...(i.p.some(p => p.o[c.p[p.k]].s.group === 'industry') ? { industry: 1 as const } : {}) };
  // on one of the newest so many candles, where that is asked of a number, a line or a pattern (`w`)
  const held = c.w ? `, on one of the last ${step(c.tf, c.w)}` : '';
  // the head of a number: a change says that it is one
  const headOf = `${i.f.length === 1 ? i.s ?? i.h : f.l}${c.sh ? ` (${c.sh}-${c.tf === DAY ? 'day' : 'candle'} change)` : ''}`;
  const none = c.op === 'out' ? { not: 1 as const } : {}; if (isPattern(i.id)) return { ...base, ...none, kind: c.op === 'out' ? 'signal' : 'pattern', head: c.op === 'out' ? i.n : 'Stage', text: `${c.op === 'out' ? 'No ' : ''}${i.n} on ${tfOf(c.tf)}, ${c.pick === ACTIVE ? 'still active' : c.pick === 'awaiting' ? 'awaiting breakout' : c.pick === 'reached' ? 'target reached' : (f.pick!.find(p => p.v === c.pick)?.t ?? c.pick).toLowerCase()}${c.w ? `, ${c.pick === 'confirmed' || c.pick === 'reached' ? 'broke out' : 'first seen'} ${back(c.w)}` : ''}` };
  const who = rest.length ? ` (${rest.join(', ')})` : '', title = `${i.h}${len ? ` ${len}` : ''}`, one = i.f.length === 1;
  if (f.kind === 'signal') return { ...base, ...none, ...(f.st && c.n === 1 ? { st: 1 as const } : {}), kind: 'signal', head: i.s && i.s.length < 18 ? i.s : 'Seen', text: `${title}${(one || f.l === i.h) && !f.pick ? '' : `: ${one ? '' : f.l}${f.pick ? `${one ? '' : ' '}${f.pick.find(p => p.v === c.pick)?.t ?? ''}` : ''}`}${who}${on}${c.op === 'out' ? `: not ${f.st && c.n === 1 ? 'now' : back(c.n)}` : f.st && c.n === 1 ? '' : `, ${back(c.n)}`}` };
  if (f.kind === 'line') { const two = f.two ? i.p[0].o[c.two].t : '', side = f.two ? `${i.h} ${len} ${OP[c.op]} ${i.h} ${two}` : f.b === i.h ? `${f.a} ${OP[c.op]} ${title}` : f.a === 'Price' || f.a === i.h || f.a === 'Volume' ? `${f.a} ${OP[c.op]} ${f.b}${f.a === i.h || one ? '' : ` of ${title}`}` : `${title}: ${f.a} ${OP[c.op]} ${f.b}`; return { ...base, kind: 'line', head: f.two ? 'Gap' : `vs ${f.b}`.length < 18 ? `vs ${f.b}` : 'Gap', text: `${side}${who}${on}${c.op[0] === 'x' ? `, ${back(c.n)}` : held}` } }
  // its place among stocks in place of the figure
  if (c.place && !ranks(c)) { const of = c.op === 'gt' ? `over ${plain(c.v!)}%` : c.op === 'lt' ? `under ${plain(c.v!)}%` : c.op === 'bt' ? `${plain(c.v!)}% to ${plain(c.v2!)}%` : `under ${plain(c.v!)}% or over ${plain(c.v2!)}%`; return { ...base, kind: 'number', head: `${headOf}, ${placeT(c, lists)}`, text: `${both(i, f, len)}${who}${on} higher than that of ${of} of ${c.place.k === 'all' ? 'all stocks' : `the stocks of ${groupOf(c.place, lists)}`}` } }
  // the first so many by it: of all stocks, or of those that pass the rest (UD972)
  if (ranks(c)) return { ...base, unit: c.past === 'sd' ? 'SD' : c.past === 'pct' ? '%' : unit, kind: 'number', head: c.past ? `${i.f.length === 1 ? i.s ?? i.h : f.l} vs its past` : headOf, text: `${both(i, f, len)}${who}${on}${c.place ? `, ${placeT(c, lists)}` : ''}${c.sh ? `, change over ${step(c.tf, c.sh)}` : c.past ? ' against its own past' : ''}: among the ${plain(c.v ?? 0)} ${c.op === 'top' ? 'highest' : 'lowest'}${after(c) ? ' of those that pass the rest' : ''}` };
  // against its own past: said as a person says it, "the highest 10% of its last 40 days", with how far it stands as the figure of its column
  if (c.past) { const [, days] = f.past![c.past]!, at = `${both(i, f, len)}${who}${on} `, its = `its last ${days} days`, k = plain(c.v ?? 0); return { ...base, unit: c.past === 'sd' ? 'SD' : c.past === 'pct' ? '%' : unit, ...(c.past === 'avg' ? { avg: { of: `its own ${days} days`, v: null, n: 0 } } : {}), kind: 'number', head: c.past === 'avg' ? headOf : `${i.f.length === 1 ? i.s ?? i.h : f.l} vs its past`,
    text: `${at}${c.past === 'avg' ? `${sideOf(c, v => value(v, unit))} its ${days}-day average` : c.past === 'pct' ? c.op === 'gt' ? `in the highest ${plain(100 - c.v!)}% of ${its}` : `in the lowest ${k}% of ${its}` : c.op === 'no' ? `more than ${k} SD from the average of ${its}` : `more than ${k} SD ${OP[c.op]} the average of ${its}`}${c.n > 1 ? `, on one of the last ${c.n} days` : ''}` } }
  // against one stock: as much or more, as little or less, with that figure and its day
  if (c.ref) { const day = c.ref.d ? `, ${ref?.day ? date(ref.day) : `${step(c.tf, c.ref.d)} ago`}` : ''; return { ...base, kind: 'number', head: headOf, text: `${both(i, f, len)}${who}${on}${c.sh ? `, change over ${step(c.tf, c.sh)}` : ''}${c.by ? ` ${sideOf(c, v => value(v, unit))}` : `: ${c.op === 'gt' ? 'as much as' : 'as little as'}`} ${c.ref.t}${ref?.v == null ? '' : ` (${value(Number(ref.v.toPrecision(3)), unit)}${day})`}${c.by ? '' : ` or ${c.op === 'gt' ? 'more' : 'less'}`}` } }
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
export interface Told { groups?: Joined[]; conds: Words[]; rank: Words | null; stocks: Part[]; /** the stock the others are to be like, and the figures they are compared by */ like?: { text: string; t: string; figures: Words[] } | null }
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
export function tellWords(a: Ask, inds: Map<string, any>, lists: { code: string; name: string }[], radar: { id: string; n: string }[], avg: Record<string, { v: number | null; n: number }> = {}, ref: Record<string, RefFigure> = {}, likeDay: string | null = null): Told {
  const called = new Map(lists.map(l => [l.code, l.name])), many = [...a.conds, ...(a.rank ? [a.rank.c] : [])].some(c => c.tf !== DAY), one = (c: Cond) => wordsOf(c, inds.get(c.i), many, called, avg[c.id], ref[c.id]);
  const stocks = narrowed(a.uni, called, radar);
  if (a.like) { const l = a.like, subs = [...new Set(l.of.map(c => inds.get(c.i).sub as string))], figures = l.of.map(c => ({ ...one(c), text: titleOf(c, inds.get(c.i)) })), of = l.of.length === 1 ? figures[0].text : `${subs.length === 1 ? subs[0].toLowerCase() : 'together'}, ${l.of.length} figures`; return { conds: apart(a.conds.map(one), a.conds, inds), rank: null, stocks, like: { t: l.t, figures, text: `Like ${l.t}${l.d ? ` of ${likeDay ? date(likeDay) : `${l.d} days ago`}` : ''}: ${of}, nearest ${l.n}` } } }
  const g = joinedOf(a, a.conds.map(one), inds), tied = g.length ? { groups: g } : {};
  if (!a.rank) return { ...tied, conds: apart(a.conds.map(one), a.conds, inds), rank: null, stocks }; const w = one({ ...a.rank.c, op: 'gt', v: 0 });
  // the figure of the stocks named, all of them shown: no ranking to a reader ("RSI BBCA berapa?")
  if (a.uni.only.length && a.uni.only.length <= a.rank.n && !a.conds.length) return { conds: [], stocks, rank: { ...w, id: 'rank', text: titleOf(a.rank.c, inds.get(a.rank.c.i)) } };
  return { ...tied, conds: apart(a.conds.map(one), a.conds, inds), stocks, rank: { ...w, id: 'rank', text: `${a.rank.dir === 'high' ? 'Highest' : 'Lowest'} ${a.rank.c.place ? titleOf(a.rank.c, inds.get(a.rank.c.i), called) : a.rank.c.past ? `${titleOf(a.rank.c, inds.get(a.rank.c.i))} against its own past` : w.text.replace(/ (above \S+( \S+)?|\d+\+ days)$/, '')}, first ${a.rank.n}` } };
}
