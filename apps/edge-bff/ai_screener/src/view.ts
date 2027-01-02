/* What an answer looks like, as text: no DOM and no request here (tests/view.test.ts). The words of a condition are the service's; the sentences around it are in the language of the question. */
import { esc, face, picture, tfTag } from './bits.ts';
import { named, type Kind, type Name, type Named } from './names.ts';
import { cls, int, millions, num, pct, price, rp } from '../../shared/fmt.ts';
import { orderRows, sortClick, sortMark, sortNote, type SortKey } from '../../shared/table-sort.ts';
import { markOf, partsOf as joined } from '../../shared/screen-parts.ts';
import { OWN, told as figT, toneOf, type Own } from '../../shared/screen-columns.ts';
import { pointsOf } from '../../screener2/src/line.ts';
import { PBY, STAGES, glyph } from '../../pattern_scan/src/model.ts';
import { rupiah } from './table-words.ts';
import { follow } from './tables.ts';
import type { Aside, About, Ask, Cell, Cond, Dates, Days, Hand, Model, Part, Pattern, RefFigure, Told, Reply, Row, Screen, Topics, Words } from './api.ts';

export { esc, face, tfTag };
export const svg = (d: string) => `<svg viewBox="0 0 16 16" width="16" height="16" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="${d}"/></svg>`;
const X = svg('M4 4l8 8M12 4l-8 8'), BACK = svg('M6 4L3 7l3 3M3 7h6.5a3 3 0 010 6H7'), /* the Screener's own */ PLAY = '<svg class="ic" width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linejoin="round" aria-hidden="true"><path d="M7 5v14l11-7Z"/></svg>';
/** `id`: inside an Indonesian sentence */
/** `now`: the day of the data; one of another year is told with its year */
export const day = (d: string | null, id = false, now = '') => d ? new Date(d.slice(0, 10) + 'T00:00:00Z').toLocaleDateString(id ? 'id-ID' : 'en-GB', { weekday: 'short', day: 'numeric', month: 'short', timeZone: 'UTC' }).replace(',', '') + (now && now.slice(0, 4) !== d.slice(0, 4) ? ` ${d.slice(0, 4)}` : '') : '—';
export const clock = (iso: string) => new Intl.DateTimeFormat('en-GB', { hour: '2-digit', minute: '2-digit', hour12: false, timeZone: 'Asia/Jakarta' }).format(new Date(iso)), dayOf = (iso: string) => new Date(Date.parse(iso) + 7 * 3600_000).toISOString().slice(0, 10);

/* ---- a condition's figure in its column ---- */
const signed = new Set(['%', 'pts', 'Rp B', 'Rp M']), SCALE: Record<string, number> = { 'Rp T': 1e12, 'Rp B': 1e9, 'Rp M': 1e6 };
export function figure(w: Words, c: Cell | undefined): string {
  if (!c || c.na) return '—'; const step = ({ daily: 'd', weekly: 'w', monthly: 'mo' } as Record<string, string>)[w.tf] ?? (c.ago === 1 ? ' candle' : ' candles'); if (w.not && c.ok) return 'No'; if (w.shows && c.ok && c.v !== null) return figure({ ...w, kind: 'number', unit: w.shows, st: undefined, shows: undefined }, { ...c, ago: null }); if (w.st) return c.ok || w.not ? 'Yes' : '—'; if (w.kind === 'signal') return c.ago === null ? c.ok || w.not ? 'Yes' : '—' : c.ago === 0 ? w.tf === 'daily' ? 'Today' : 'Now' : `${c.ago}${step} ago`; const v = c.v; if (v === null) return '—';
  // the figure of the day it held, where that is not the newest one: "in the last 5 days" (ERRORS M1555)
  // how far apart two lines are is known of the newest candle alone: said, where they stood on the side asked some candles ago (ERRORS M1584)
  if (c.ago) return `${figure(w, { ...c, ago: null })}${w.kind === 'line' ? ' now' : ''} (${c.ago}${step} ago)`;
  if (w.kind === 'line') return pct(v, 1); const u = w.unit, a = Math.abs(v), d = a >= 100 ? 0 : a >= 10 ? 1 : 2; if (SCALE[u]) return rp(v * SCALE[u]); if (u === 'Rp') return rupiah(v); if (w.whole || u !== 'pts' && /s$/.test(u) /* days, brokers, lots, shares */) return int(v);
  return /%|pts/.test(u) ? num(v, d) + u.replace('pts', '') : u === '×' ? num(v, 2) + u : !u && a >= 1e6 ? millions(v) : num(v, a < 1 ? 3 : a >= 1000 ? 0 : d || 1);
}
/** whether a figure takes the colours of up and down: money and percent that can be on either side of nothing */
export const tone = (w: Words, c: Cell | undefined) => w.kind === 'number' && signed.has(w.unit) && /net|change|position|gain|\bprofit (or|already)/i.test(w.text) ? cls(c?.v) : '';

/* ---- a chart pattern (Pattern Scan's names, stages and glyphs) ---- */
const TIP: Record<string, string> = { forming: 'Still taking shape', awaiting: 'Complete, waiting for a close beyond the breakout price', confirmed: 'Broken out, on its way to the target', reached: 'The target was reached' };
export const nameOf = (p: Pattern) => PBY[p.k]?.n ?? p.k.replace(/_/g, ' ');
export const stage = (p: Pattern) => { const s = STAGES[p.st as keyof typeof STAGES]; return `<span class="qt ${s?.c ?? ''}" title="${TIP[p.st] ?? ''}"><i class="qd"></i>${esc(s?.n ?? p.st)}</span>` };
/** what the card of its chart needs (pat-tip.ts) */
const charted = (p: Pattern, s: Screen, r: Row, /** the candles of its column, where no condition asks for it */ tf = patIn(s, r)?.tf ?? 'daily') => ` data-pt="${esc(JSON.stringify({ ...p, t: r.t, n: r.name, tf }))}"`;
const patName = (p: Pattern, s: Screen, r: Row) => `<span class="pnm"${charted(p, s, r)}><span class="pgw ${p.d === 1 ? 'u' : 'd'}">${glyph(PBY[p.k]?.s ?? '', p.d)}</span>Potential ${esc(nameOf(p))}</span>`;
/** a column of words (EXEC UD1173): a chart pattern by its name, where the column is of any, and its stage as the pages draw it; else the words themselves */
function wordCell(s: Screen, r: Row, c: { id: string }, wide: boolean): string {
  const x = r.cells[c.id], ps = x?.pat; if (!ps?.length) return x?.w ? esc(x.w) : '<span class="mut0">—</span>'; const a = s.ask.cols?.find(y => y.id === c.id) as { i?: string; tf?: string } | undefined, tf = a?.tf ?? 'daily', at = charted(ps[0], s, r, tf), any = /^cp_any_/.test(a?.i ?? ''), more = ps.length > 1 ? `<span class="mre" title="${esc(ps.slice(1).map(nameOf).join(', '))}">+${ps.length - 1}</span>` : '', st = stage(ps[0]).replace(/ title="[^"]*"/, any ? '' : at);
  return any ? `<span class="wp0"><span class="pnm"${at}>${wide ? `<span class="pgw ${ps[0].d === 1 ? 'u' : 'd'}">${glyph(PBY[ps[0].k]?.s ?? '', ps[0].d)}</span>Potential ` : ''}${esc(nameOf(ps[0]))}</span>${more}${st}</span>` : st + more;
}
const RANK = ['awaiting', 'forming', 'confirmed', 'reached'];

/* ---- the candles a figure is read on ---- */
const onTf = (w: Words) => w.on ? tfTag(w.tf) : '', bareTf = (w: Words, t: string) => w.on ? t.replace(/ on (?:15m|1h|4h|1D|weekly|monthly)(?=[ :,]|$)/, '') : t;

/* ---- the table of an answer ---- */
/** the condition whose patterns the table shows: the first of that kind */
const patOf = (s: Screen) => s.words.conds.find(w => w.kind === 'pattern');
/** the pattern a stock is shown with; with "any" of several patterns it may have none */
const patIn = (s: Screen, r: Row) => s.words.conds.find(w => w.kind === 'pattern' && r.cells[w.id]?.pat?.length);
export const shown = (s: Screen, r: Row): Pattern | undefined => { const w = patIn(s, r); return w && r.cells[w.id].pat![0] };
/** a ranking keeps its order; a pattern's stocks come by how near their breakout is; else by the first figure */
export function ordered(s: Screen): Row[] {
  const rows = [...s.answer.rows]; if (s.words.rank || s.answer.topics) return rows; const p = patOf(s), first = s.words.conds.find(w => w.kind === 'number'), op = first && s.ask.conds.find(c => c.id === first.id)?.op;
  if (s.words.like) return rows; if (p) { const near = (r: Row) => { const x = shown(s, r); return x ? RANK.indexOf(x.st) * 1000 + Math.min(900, Math.abs(x.to ?? 0)) : 9e6 }; return rows.sort((a, b) => near(a) - near(b)) } if (!first) return rows.sort((a, b) => (b.adv ?? 0) - (a.adv ?? 0));
  /* days that are counted come by how many, the figure itself is of one of them */
  const v = (r: Row) => (first.of ? r.cells[first.id]?.held : r.cells[first.id]?.v) ?? NaN, up = !first.of && (op === 'lt' || op === 'be') ? 1 : -1; return rows.sort((a, b) => (Number.isNaN(v(a)) ? 1 : 0) - (Number.isNaN(v(b)) ? 1 : 0) || (v(a) - v(b)) * up);
}
/** a column: its name in a sort, its head, the attributes of its cells, a cell, and what it is sorted by (null: last in either direction) */
export interface Col<T = Row> { k: string; h: string; a: string; d: (r: T) => string; v: (r: T) => number | string | null }
export const col = <T = Row,>(k: string, h: string, a: string, d: Col<T>['d'], v: Col<T>['v']): Col<T> => ({ k, h, a, d, v });
const dayN = (d: string) => day(d).replace(/^\w+ /, '');
const change = (v: number | null) => `<span class="${cls(v)}">${pct(v)}</span>`, L = 'class="l"';
/** the list of logos has come: every stock drawn before it takes its logo where it stands, an example, a question asked and a pill in the field as well as an answer (ERRORS M1484) */
export const logosCame = (root: ParentNode, logo: (t: string) => string | null) => root.querySelectorAll<HTMLElement>('i.fc[data-tk]').forEach(x => { if (!x.querySelector('img')) x.insertAdjacentHTML('beforeend', picture(x.dataset.tk!, logo(x.dataset.tk!))) });
/** a figure's head in two lines at most, so that the heads of a table are of one height: its name, and under it the days or who (the user 2026-12-27: "kolomnya kurang rapih", a head of three lines beside those of two) */
const two = (name: string, of: string, t = name, tag = '') => `<span class="fg1" title="${esc(t)}">${esc(name)}${tag}</span>${of ? `<small>${esc(of)}</small>` : ''}`, headOf = (t: string, tag = '') => { const [, name, of] = /^(.+?) \(([^()]+)\)$/.exec(t) ?? [t, t, '']; return two(name, of, t, tag) };
/** a head without the candles it is read on: those stand beside it as a badge */
const named1 = (w: Words) => w.on ? w.head.replace(/ \((?:15m|1h|4h|weekly|monthly)\)$|, (?:15m|1h|4h|weekly|monthly)(?=\)$)/, '') : w.head;
/** the days counted of net buying above nothing are days bought */
const bought = (s: Screen, w: { id: string; head: string; text: string }) => { const c = s.ask.conds.find(y => y.id === w.id); return c && c.v === 0 && (c.op === 'gt' || c.op === 'lt') && /net (buying|by)/i.test(w.text) ? w.head.replace(/^Days (above|below) 0/, c.op === 'gt' ? 'Days bought' : 'Days sold') : w.head };
export function columns(s: Screen, wide: boolean, logo: (t: string) => string | null): Col[] {
  const pats = s.words.conds.filter(w => w.kind === 'pattern'), like = s.words.like, rest = [...(s.words.rank ? [s.words.rank] : []), ...(like ? like.figures.slice(0, wide ? 3 : 0) : []), ...s.words.conds.filter(w => w.kind !== 'pattern')], several = pats.length > 1 || pats.some(w => /^cp_any_/.test(s.ask.conds.find(c => c.id === w.id)!.i));
  const byInd = rest.some(w => w.industry), any = s.ask.uni.radar_min === 0 ? undefined : s.words.stocks.find(p => p.lists), dash = '<span class="mut0">—</span>', of = (r: Row, f: (p: Pattern) => string) => { const p = shown(s, r); return p ? f(p) : dash };
  /* two periods or days counted: their own columns take the room of those that say how the stock did lately (the mockup of UD1001) */
  const past = [...s.ask.conds, ...(s.ask.rank ? [s.ask.rank.c] : [])].some(c => c.dates || c.with || c.times);
  const stock = col('t', 'Stock', L, r => { const p = several && !wide ? shown(s, r) : undefined; return `<span class="rs1">${face(r.t, logo(r.t))}<span><b>${esc(r.t)}</b>${r.note && wide ? `<i class="rk" title="${esc(r.note)}">${markOf(r.note)}</i>` : ''}${wide ? `<small>${esc(r.name)}</small>` : p || r.note ? `<small>${r.note ? `<i class="rk" title="${esc(r.note)}">${markOf(r.note)}</i>${p ? ' · ' : ''}` : ''}${p ? esc(nameOf(p)) : ''}</small>` : ''}</span></span>` }, r => r.t);
  // of a past day: the price of then, and what it did since
  const then = s.ask.as_of, since = then ? [col('since', two('Price since', `${dayN(then)} to now`), 'class="fg"', r => change(r.since ?? null), r => r.since ?? null)] : [];
  const how = like ? [col('like', 'Alike', '', r => { const v = r.cells.like?.v; return v == null ? '<span class="mut0" title="The stock the others are compared with">100%</span>' : `<b>${int(v)}%</b>` }, r => r.cells.like?.v ?? null)] : [];
  const by = <T,>(f: (p: Pattern) => T) => (r: Row) => { const p = shown(s, r); return p ? f(p) : null }, when = (x: boolean, ...cs: Col[]) => x ? cs : [], last = col('last', then ? two('Price', dayN(then)) : 'Last', then ? 'class="fg" data-o="1"' : 'data-o="1"', r => price(r.last), r => r.last), lists = (r: Row) => any!.lists!.filter(l => r.radar?.[l.id]).map(l => l.n);
  const { more, off } = asked1(s), figs = new Set<string | undefined>(rest.map(w => w.own)), mid0: Col[] = pats.length ? [...when(wide, col('pattern', 'Pattern', `${L} title=""` /* the card says it, not the row's own hint */, r => of(r, p => { const all = pats.flatMap(w => r.cells[w.id]?.pat ?? []); return patName(p, s, r) + (all.length > 1 ? `<span class="mre" title="${esc(all.slice(1).map(nameOf).join(', '))}">+${all.length - 1}</span>` : '') }), by(nameOf))), /* a narrow table has no Pattern column: the chart is then beside the stage */ col('stage', 'Stage', wide ? L : `${L} title=""`, r => of(r, p => wide ? stage(p) : stage(p).replace(/ title="[^"]*"/, charted(p, s, r))), by(p => STAGES[p.st as keyof typeof STAGES]?.n ?? p.st)), last,
      ...when(wide, col('d1', '1 day', '', r => change(r.chg), r => r.chg), col('breakout', 'Breakout', '', r => of(r, p => price(p.b)), by(p => p.b))), col('to', 'To breakout', 'data-o="2"', r => of(r, p => p.to === null ? '<span class="mut0">passed</span>' : pct(p.to, 1)), by(p => p.to)), ...when(wide, col('target', 'Target', '', r => of(r, p => price(p.g)), by(p => p.g)))]
    : [...how, ...when(wide && !any && !like, col('sector', byInd ? 'Industry' : 'Sector', `${L} data-o="3"`, r => byInd ? `<span class="cut" title="${esc(r.industry ?? '')}">${esc(r.industry ?? '—')}</span>` : esc(r.sector ?? '—'), r => (byInd ? r.industry : r.sector) ?? null)), last, ...when(!then, col('d1', '1 day', 'data-o="2"', r => change(r.chg), r => r.chg)), ...when(wide && !like && !past && !then, col('d5', '5 days', '', r => change(r.d5), r => r.d5)),
      ...when(!!any, col('radar', 'Radar lists', L, r => { const xs = lists(r); return xs.length ? wide ? `${esc(xs[0])}${xs.length > 1 ? `<span class="mre" title="${esc(xs.slice(1).join(', '))}">+${xs.length - 1}</span>` : ''}` : `${xs.length}` : dash }, r => lists(r).length || null))];
  /* a figure stands in one column: the 5 days' change a ranking is by is not told beside it again (ERRORS M1687); what a person took away is gone */ const has = (c: Col) => !off.has(c.k) && !(figs.has(c.k as Own) && ['d5', 'vol', 'adv', 'cap'].includes(c.k)), mid = mid0.filter(has);
  const asCol = (xs: typeof more) => xs.filter(c => !c.own || !mid.some(m => m.k === c.own)).map(c => c.own ? own1(c.own) : c.word ? col(`k:${c.id}`, c.sub ? two(c.head, c.sub, c.text) : `<span title="${esc(c.text)}">${esc(c.head)}</span>`, `class="${c.sub ? 'fg ' : ''}l" title=""`, r => wordCell(s, r, c, wide), r => r.cells[c.id]?.v ?? null) : col(`k:${c.id}`, c.sub ? two(c.head, c.sub, c.text) : esc(c.head), c.sub ? 'class="fg"' : '', r => { const v = r.cells[c.id]?.v; return `<span class="${toneOf(v, c)}">${esc(figT(v, c))}</span>` }, r => r.cells[c.id]?.v ?? null)), beside1 = asCol(more.filter(c => !c.of)), /* what stands beside a condition comes after its figure, which is what was asked */ its = asCol(more.filter(c => c.of));
  // a figure already in the table under its own head is not shown twice
  const seen = new Set(mid.map(c => c.h)), key = (c: any) => JSON.stringify([c.i, c.f, c.p, c.br, c.dates, c.tf, c.sh, c.place, c.past, c.with]), conds = new Map(s.ask.conds.map(c => [c.id, c as any])), told = new Set([...(s.ask.rank ? [key(s.ask.rank.c)] : []), ...s.words.conds.filter(w => w.pair).flatMap(w => { const c = conds.get(w.id); return c?.with?.c ? [key({ ...c, with: undefined }), key(c.with.c)] : [] })]);
  // nor the figure of a condition that a ranking, or a difference beside it, tells already
  const own = rest.filter(w => (!seen.has(w.head) || !['1 day', 'Last'].includes(w.head)) && !((c: any) => c && w.kind === 'number' && !c.w && !c.times && !c.avg && !c.ref && told.has(key(c)))(conds.get(w.id)));
  const tp = s.answer.topics, mine = own.flatMap(w => w.pair ? w.pair.map((h, k) => col(`c:${w.id}${k || ''}`, headOf(`${h.head} (${h.sub || w.text})`), 'class="fg"', r => { const v = r.cells[w.id]?.two?.[k] ?? null, c = { ok: true, v, ago: null }, y = { ...w, text: h.head }; return `<span class="${tone(y, c)}">${esc(figure(y, c))}</span>` }, r => r.cells[w.id]?.two?.[k] ?? null))
    : w.of ? [col(`c:${w.id}`, headOf(wide ? bought(s, w) : /^Days (bought|sold)/.test(bought(s, w)) ? `${bought(s, w)[5].toUpperCase()}${bought(s, w).slice(6).split(' ')[0]} (of ${w.of} days)` : `Days (of last ${w.of})`), 'class="fg"', r => { const n = r.cells[w.id]?.held; return n == null ? '<span class="mut0">—</span>' : wide ? `${n} of ${w.of}` : `${n}` }, r => r.cells[w.id]?.held ?? null)] : [col(`c:${w.id}`, like?.figures.includes(w) ? headOf(w.text) : named1(w).endsWith(')') ? headOf(named1(w), onTf(w)) : esc(named1(w)) + onTf(w), like?.figures.includes(w) || named1(w).endsWith(')') ? 'class="fg"' : '', r => { const c = r.cells[w.id]; return `<span class="${tone(w, c)}">${esc(figure(w, c))}</span>` }, r => { const c = r.cells[w.id]; return !c || c.na ? null : c.v ?? (c.ago === null ? null : -c.ago) /* the newest first */ })]);
  // topics are told with the figures they are read from: those take the room of how the stock did lately
  if (tp) return [stock, ...tp.cols.flatMap((c, j) => when(wide || !!c.b, col(`p${j}`, two(c.h, wide ? c.s : c.s.replace('average', 'avg')), 'class="fg"', r => { const [t, u, n] = r.topics![j], x = `<span class="${cls(n)}">${esc(t)}</span>`; return (c.r ? `<b>${x}</b>` : x) + (u ? `<small>${esc(u)}</small>` : '') }, r => r.topics![j][3]))), ...when(wide, ...mine)];
  const last1 = when(wide && !pats.length && !like && !past && !then && own.length < 4 && !own.some(w => w.head === 'Value a day') && !more.some(c => c.own === 'adv'), own1('adv')).filter(has); if (!beside1.length && !its.length) return [stock, ...mid, ...mine, ...since, ...last1];
  // with columns of the person's own none gives way, nor the logo: what has no room is a swipe away, and where that is little they stand first
  const n = wide ? mid.length : how.length; return [{ ...stock, a: 'class="l fx0"' }, ...mid.slice(0, n), ...beside1, ...mid.slice(n), ...mine, ...its, ...since, ...last1];
}
/** the stocks by the heads a person clicked, as the Screener's table does; without any, in the answer's own order */
const TEXT = ['t', 'pattern', 'stage', 'sector', 'g', 'm', 'r.t', 'r.u'], isText = (k: string) => TEXT.includes(k);
export const sortBy = (keys: SortKey[], k: string, wide = true) => sortClick(keys, k, isText(k), wide ? 'multiple' : 'single' /* a narrow card has no room for the places of several keys */);
export function sorted<T>(rows: T[], cols: Col<T>[], keys: SortKey[]): T[] {
  const of = new Map(cols.map(c => [c.k, c.v])), ks = keys.filter(x => of.has(x.k)); if (!ks.length) return rows;
  return orderRows(rows, ks, (a, b, { k, dir }) => { const x = of.get(k)!(a), y = of.get(k)!(b); return x === null || y === null ? x === y ? 0 : x === null ? 1 : -1 : (typeof x === 'string' ? x.localeCompare(String(y)) : x - (y as number)) * dir });
}
/** a table as it is written: its heads, its rows one by one in their order (a long list draws those in view: list.ts), `first` a row that stays on top, whatever the
    order: the stock the others are compared with; `size` a row nobody sees with the longest cell of every column of all the rows: the widths stay when the order or the
    number of rows shown changes */
export interface Lay { /** of `n` those that stand inside another one */ in?: number; n: number; head: string; first: string; line: (k: number) => string; size: () => string; note: string; sorted: boolean }
export interface Rows<T> { cols: Col<T>[]; all: T[]; row: (r: T) => string; first?: T; foot?: string; /** a card too narrow for the whole row under its table */ tight?: boolean; /** what an open row holds stands as rows of the list, one by one: a window draws those in view alone */ flat?: boolean; keep?: (r: T) => boolean }
/** about how wide a cell is: the longer of its lines (a name stands under its code), and a full stop takes less than half of a digit */
const about = (t: string) => Math.max(...t.split(/(?=<small)/).map(x => { let n = 0; for (const c of x.replace(/<[^>]*>/g, '')) n += '.,: ilI|'.includes(c) ? .45 : 'MWm%'.includes(c) ? 1.4 : 1; return n }));
export function lay<T>(x: Rows<T>, sort: SortKey[] = []): Lay {
  const { cols } = x, keys = sort.filter(k => cols.some(c => c.k === k.k)), kids = (r: any): T[] => r.on ? sorted(r.sub ?? [], cols, keys) : [] /* a row of several stocks that was opened (press.ts `unfold`) */, own = sorted(x.keep ? x.all.filter(x.keep) : x.all, cols, keys), rows = x.flat ? own.flatMap(r => [r, ...kids(r)]) : own, line = (r: T, a: string) => `<tr ${a}>${cols.map(c => `<td ${c.a}>${c.d(r)}</td>`).join('')}</tr>`;
  // the mark stands in the room after the head, so a click moves no column (UI_TABLES_LAYOUT.md T9)
  const th = (c: Col<T>) => { const on = keys.find(k => k.k === c.k); return `<th scope="col" ${c.a} aria-sort="${on ? on.dir > 0 ? 'ascending' : 'descending' : 'none'}"><button type="button" class="hs" data-s="${esc(c.k)}"><span>${c.h}</span><i class="ar">${sortMark(keys, c.k).trim()}</i></button></th>` };
  const long = (c: Col<T>) => x.all.flatMap(r => [r, ...kids(r)]).reduce((best, r) => { const t = c.d(r), n = about(t); return n > best[0] ? [n, t] as [number, string] : best }, [-1, ''] as [number, string])[1];
  return { n: rows.length, in: rows.length - own.length, head: `<tr>${cols.map(th).join('')}</tr>`, first: x.first ? line(x.first, `class="rf" ${x.row(x.first)}`) : '', line: k => [rows[k], ...(x.flat ? [] : kids(rows[k]))].map(r => line(r, x.row(r))).join(''), size: () => `<tr class="sz" aria-hidden="true">${cols.map(c => `<td ${c.a}>${long(c).replace(/ (?:data-logo|title)="[^"]*"/g, '')}</td>`).join('')}</tr>`, note: sortNote(keys, k => cols.find(c => c.k === k)!.h), sorted: keys.length > 0 };
}
/** a table of an answer, its first `most` rows: all of them are a press away, in a window of their own */
export function grid<T>(x: Rows<T>, most: number, sort?: SortKey[], /** which of the answer's tables it is, where there are two */ which = ''): string {
  const l = lay(x, sort), left = `${l.n > most ? `<button type="button" class="btn sm" data-a="all"${which ? ` data-n="${which}"` : ''} aria-haspopup="dialog"${x.tight ? ` aria-label="Show all ${int(l.n)}">All` : '>Show all'} ${int(l.n)}</button>` : ''}${l.sorted ? `${l.note ? `<span class="sn0">${l.note}</span>` : ''}<button type="button" class="btn ghost sm" data-a="unsort">Clear sort</button>` : ''}`;
  return `<div class="rt"><div class="rt-w"><table><thead>${l.head}</thead><tbody>${l.first}${Array.from({ length: Math.min(l.n, most) }, (_, k) => l.line(k)).join('')}${l.n > 1 ? l.size() : ''}</tbody></table></div>${left || x.foot ? `<div class="rt-f">${left}<span class="grow"></span>${x.foot ?? ''}</div>` : ''}</div>`;
}
/** a column's mark, beside its name in a chip and on the button */
const COLUMNS = '<svg viewBox="0 0 16 16" width="14" height="14" fill="none" stroke="currentColor" stroke-width="1.6" aria-hidden="true"><rect x="2" y="3" width="12" height="10" rx="1.5"/><path d="M6.2 3v10M9.8 3v10"/></svg>';
/** the row's own columns, by their name (shared/screen-columns.ts OWN); those a table shows by itself are the same ones */
const own1 = (k: Own, a = ''): Col => { const [h, d, v] = ({ last: ['Last', r => price(r.last), r => r.last], d1: ['1 day', r => change(r.chg), r => r.chg], d5: ['5 days', r => change(r.d5), r => r.d5], adv: ['Value a day', r => rp(r.adv), r => r.adv], cap: ['Market cap', r => rp(r.cap), r => r.cap ?? null], vol: ['Volume', r => r.vol == null ? '—' : `${num(r.vol, r.vol >= 10 ? 0 : 1)}×`, r => r.vol ?? null],
  sector: ['Sector', r => esc(r.sector ?? '—'), r => r.sector], industry: ['Industry', r => `<span class="cut" title="${esc(r.industry ?? '')}">${esc(r.industry ?? '—')}</span>`, r => r.industry], line: ['30 days', r => r.line && r.line.length > 1 ? `<svg class="ln0 ${(r.d30 ?? 0) < 0 ? 'down' : 'up'}" width="64" height="24" viewBox="0 0 64 24" role="img" aria-label="${pct(r.d30 ?? null)} in 30 days"><polyline points="${pointsOf(r.line, 64, 24)}"/></svg>` : '—', r => r.d30 ?? null] } as Record<Own, [string, Col['d'], Col['v']]>)[k]; return col(k, h, a || (k === 'sector' || k === 'industry' ? L : ''), d, v) };
/** the columns a person asked for, and those the table shows by itself that they took away */
const asked1 = (s: Screen) => { const xs = s.words.cols ?? []; return { more: xs.filter(c => !c.off), off: new Set(xs.filter(c => c.off).map(c => c.own as string)) } };
/** the columns a table shows by itself, without a word from the person: what the Columns menu has ticked */
export const usual = (s: Screen, wide: boolean, logo: (t: string) => string | null): Set<string> => new Set(columns({ ...s, words: { ...s.words, cols: [] } }, wide, logo).map(c => c.k).filter(k => Object.hasOwn(OWN, k)));
/** the logos the page has: a chip that names stocks shows them (page.ts hands them over once) */
let pic: Logo = () => null; export const pictures = (l: Logo) => { pic = l };
/** what a screen asks for, part by part, in the order of its chips */
/** how many conditions a screen is told to have: those joined with one another are one */
const condsN = (s: Pick<Screen, 'words' | 'ask'>): number => joined(s.words.conds.map(w => ({ g: s.ask.conds.find(c => c.id === w.id)?.g }))).length;
export const counted = (s: Pick<Screen, 'words' | 'ask'>): number => s.words.stocks.length + condsN(s) + (s.words.topics?.filter(p => !p.fix).length ?? 0) + (s.words.rank ? 1 : 0) + (s.words.like ? 1 : 0);
const ORD = ['', '', 'kedua', 'ketiga', 'keempat', 'kelima'];
/** nothing matches: what each part costs, so the next step is one press and no guess. The press takes the part off; it screens nothing */
function none(s: Screen, id: boolean, last: boolean): string {
  const n = counted(s) - (s.words.rank ? 1 : 0), xs = s.answer.loose ?? [], a = s.answer.alone, { logic, need } = s.ask, some = logic !== 'all' && condsN(s) > 1;
  if (s.ask.same) return ''; if (n < 2) return `<div class="no0">${id ? 'Tidak ada saham yang memenuhi syarat ini sekarang.' : 'No stock meets this condition now.'}</div>`;
  const say = some ? id ? `Tidak ada saham yang memenuhi ${logic === 'any' ? 'satu pun' : need} dari ${condsN(s)} syarat ini.` : `No stock meets ${logic === 'any' ? 'any' : need} of these ${condsN(s)} conditions.` : id ? `Tidak ada saham yang memenuhi ${ORD[n] ? `${ORD[n]} syarat` : `${n} syarat`} ini sekaligus.` : `No stock meets these ${n} conditions at once.`;
  if (!xs.length) return `<div class="no0"><p>${say} ${id ? 'Menghapus satu syarat saja belum cukup.' : 'Taking one off is not enough.'}</p>${a ? `<p>${id ? `Yang paling ketat: <b>${esc(a.text)}</b>, ${a.n ? `hanya ${int(a.n)} saham yang memenuhinya` : 'tidak ada saham yang memenuhinya'}.` : `The strictest is <b>${esc(a.text)}</b>: ${a.n ? `only ${int(a.n)} ${a.n === 1 ? 'stock meets' : 'stocks meet'} it` : 'no stock meets it'}.`}</p>` : ''}</div>`;
  return `<div class="ls"><p>${say} ${id ? 'Kalau satu dihapus:' : 'With one taken off:'}</p>${xs.map(x => `<button type="button" data-x="${esc(x.k)}" data-v="${esc(x.v)}"${last ? '' : ' disabled'}><span>${id ? 'Tanpa' : 'Without'} <b>${esc(x.text)}</b></span><em>${int(x.n)} ${id ? 'saham' : x.n === 1 ? 'stock' : 'stocks'}</em></button>`).join('')}</div>`;
}
/** the conditions of the screen before that an answer left out though it holds none of its own: "semua radar" read as a new question. Told, and put back with one press, whatever the question was read as */
export const leftOut = (r: Reply, before: Screen | null): Words[] => r.kind === 'screen' && before && !r.ask.conds.length && !r.ask.rank && !r.ask.like && !r.ask.topics ? before.words.conds.filter(w => before.ask.conds.some(c => c.id === w.id)) : [];
/** conditions of the answer above that were left out of this one stay in sight, and one press puts each in */
export const leftT = (xs: readonly string[], all: boolean, wide: boolean): string => {
  if (!xs.length) return ''; const see = xs.map((t, k) => [t, k] as const).slice(0, all ? undefined : wide ? 2 : 1), more = xs.length - see.length;
  return `<div class="un gn"><span>Left out</span>${see.map(([t, k]) => `<span class="uc"><span>${esc(t)}</span><button type="button" class="bk" data-back="${k}" title="Put back" aria-label="Put back ${esc(t)}">${BACK}</button></span>`).join('')}${more ? `<button type="button" class="mo1" data-a="gone">${more} more</button>` : ''}</div>`;
};
/** candles whose newest one is still open on most days */
const LONG: Record<string, [string, string]> = { weekly: ['Weekly', 'week'], monthly: ['Monthly', 'month'] };
/** a condition whose card there keeps them (apps/screener-table src/payers.ts) */
const kept1 = (s: Screen, c: Ask['conds'][number]) => !!(c === s.ask.rank?.c ? s.words.rank : s.words.conds.find(w => w.id === c.id))?.card;
/** whether the Screener can hold the screen of an answer: not stocks like another, which have no conditions, nor what its page has no place for (a setting that is none of its choices and two days, but of what brokers paid; two figures, days counted, an order, a past day, the candles of weeks and months) */
export const holds = (s: Screen) => !s.words.like && !s.ask.topics && !s.ask.as_of && ![...s.ask.conds, ...(s.ask.rank ? [s.ask.rank.c] : [])].some(c => (c.dates || c.x) && !kept1(s, c) || c.with || c.times || c.after || c.ago || c.place || c.as || LONG[c.tf]);
/** the words of a condition for its chip */
/** the chip's words; that brokers are counted by the type they have now is said once under the figures, as under a table, and not in every chip */
const BY_TYPE = ', based on current broker type';
export const say = (w: { say?: string; text: string }): string => (w.say ?? w.text).replace(BY_TYPE, '');
/** under an answer that is a screen: kept as one of the person's own (save.ts), and opened in the Screener. `kept`: the name it was saved under; in the small panel and on a phone in one word, so that the row stays one line */
export const colBtn = (s: Screen, wide: boolean) => { const n = asked1(s).more.length; return `<button type="button" class="btn sm cb0" data-a="cols" aria-haspopup="dialog" aria-expanded="false"${wide ? '' : ' aria-label="Columns"'} title="Add or remove columns">${COLUMNS}${wide || !holds(s) ? `<span>Columns</span>${n ? `<i>${n}</i>` : ''}` : ''}</button>` };
export const acts = (kept: string | undefined, wide: boolean) => `<span class="act">${kept ? `<span class="kp" role="status" title="Saved as ${esc(kept)}">${svg('M3.5 8.5l3 3 6-7')}<span>${wide ? `Saved as <b>${esc(kept)}</b>` : 'Saved'}</span></span>` : `<button type="button" class="btn sm" data-a="save" aria-haspopup="dialog"${wide ? '' : ' aria-label="Save screen"'}>Save${wide ? ' screen' : ''}</button>`}<button type="button" class="btn sm" data-a="open">Open in Screener</button></span>`;
interface Seen { /** the name this answer was saved under */ kept?: string; wide: boolean; logo: (t: string) => string | null; sort?: SortKey[] }
const stocks = (s: Screen, o: Seen): Rows<Row> => { const pat = !!patOf(s);
  return { cols: columns(s, o.wide, o.logo), all: ordered(s), first: s.answer.like?.row ? { ...s.answer.like.row, cells: { ...s.answer.like.row.cells, ...Object.fromEntries(Object.entries(s.answer.like.v).map(([k, v]) => [k, { ok: true, v, ago: null }])), like: { ok: true, v: null, ago: null } } } : undefined,
    row: r => `data-t="${esc(r.t)}" tabindex="0" title="${pat && shown(s, r) ? `Open the pattern of ${esc(r.t)} in Pattern Scan` : `Open ${esc(r.t)} in the Terminal`}${r.note ? `. ${esc(r.note)}` : ''}"`, tight: !o.wide && holds(s), foot: `${colBtn(s, o.wide)}${holds(s) ? acts(o.kept, o.wide) : ''}` } };
export const table = (s: Screen, o: Seen & { last: boolean; id: boolean }): string => s.answer.rows.length ? grid(stocks(s, o), o.wide ? 8 : 6, o.sort) : none(s, o.id, o.last) + (holds(s) ? acts(o.kept, o.wide) : '');
/** all the stocks of an answer, or those whose code or name has `q` */
/** the first five stocks as they stand in the table */
export const topOf = (s: Screen, o: Seen, n = 5): string[] => { const x = stocks(s, o); return sorted(x.all, x.cols, o.sort ?? []).slice(0, n).map(r => r.t) };
export const allStocks = (s: Screen, q: string, o: Seen): Lay => lay({ ...stocks(s, o), ...(q ? { keep: (r: Row) => `${r.t} ${r.name}`.toLowerCase().includes(q) } : {}) }, o.sort);
type Dayed = { stock: string; words: Told; found: Days };
/** the days of one stock, the newest first: the figures of each, what the price did on it and since */
const daily = (x: Dayed): Rows<Days['days'][number]> => ({ cols: [col('t', 'Day', L, d => day(d.day), d => d.day), ...x.words.conds.map(w => col<Days['days'][number]>(`c:${w.id}`, esc(w.head), '', d => { const c = { ok: true, v: d.v[w.id], ago: null }; return `<span class="${tone(w, c)}">${esc(figure(w, c))}</span>` }, d => d.v[w.id])), col('d1', 'That day', 'data-o="1"', d => change(d.chg), d => d.chg), col('since', 'Since then', '', d => change(d.since), d => d.since)],
  all: x.found.days, row: d => `data-t="${esc(x.stock)}" data-c="${esc(x.stock)}, ${day(d.day)}" tabindex="0" title="Open ${esc(x.stock)} in the Terminal"` });
export const daysTable = (x: Dayed, o: { wide: boolean; sort?: SortKey[] }): string => x.found.days.length ? grid(daily(x), o.wide ? 10 : 7, o.sort) : '';
export const allDays = (x: Dayed, sort?: SortKey[]): Lay => lay(daily(x), sort);
/** one stock through every filter: what few stocks have comes first in each part */
export function aboutCard(x: { stock: string; about: About }, o: { logo: (t: string) => string | null; id: boolean }): string {
  const a = x.about, id = o.id, n = (k: number) => `${int(k)} ${id ? 'saham' : k === 1 ? 'stock' : 'stocks'}`, row = (d: string, left: string, right: string, small = '') => `<button type="button" ${d}><span><b>${left}</b>${small ? `<small>${small}</small>` : ''}</span><em>${right}</em></button>`, part = (t: string, xs: string[]) => xs.length ? `<div class="ab-p"><h3>${t}</h3>${xs.join('')}</div>` : '';
  const at = (k: string, j: number) => `data-f="${k}:${j}"`, val = (e: About['edges'][number]) => esc(figure({ id: '', text: '', head: '', kind: 'number', unit: e.unit, tf: 'daily' }, { ok: true, v: e.v, ago: null })), place = (p: number) => p >= 50 ? id ? `lebih tinggi dari ${num(p, 0)}% saham` : `higher than ${num(p, 0)}% of stocks` : id ? `lebih rendah dari ${num(100 - p, 0)}% saham` : `lower than ${num(100 - p, 0)}% of stocks`;
  return `<div class="ab"><div class="ab-h">${face(a.t, o.logo(a.t))}<span><b>${esc(a.t)}</b><small>${esc(a.name)}</small></span><dl><div><dt>Last</dt><dd>${price(a.last)}</dd></div><div><dt>1 day</dt><dd>${change(a.chg)}</dd></div><div><dt>5 days</dt><dd>${change(a.d5)}</dd></div><div><dt>Value a day</dt><dd>${rp(a.adv)}</dd></div></dl></div>`
    + part(id ? 'Masuk di filter ini' : 'In these filters', a.filters.map((f, j) => row(at('filters', j), `${f.k === 'radar' ? 'Radar: ' : ''}${esc(f.n)}`, n(f.count), esc(f.why)))) + part(id ? 'Kurang satu syarat' : 'One condition short', a.near.map((f, j) => row(at('near', j), esc(f.n), '', `${id ? 'Belum' : 'Not'}: ${esc(f.lacks.join(', '))}`)))
    + part(id ? 'Pola chart' : 'Chart patterns', a.patterns.map((p, j) => row(at('patterns', j), `Potential ${esc(p.n)}`, stage(p), `${p.tf === 'daily' ? '1D' : p.tf} · Breakout ${price(p.b)} · Target ${price(p.g)}`))) + part(id ? 'Sinyal di hari terakhirnya' : 'Signals of its newest day', a.signals.map((f, j) => row(at('signals', j), esc(f.text), n(f.count))))
    + part(id ? 'Angka yang tidak biasa' : 'Unusual figures', a.edges.map((e, j) => row(at('edges', j), esc(e.text), val(e), place(e.above)))) + '</div>';
}

/* ---- the words around it ---- */
const DOWN = '<svg class="cv" viewBox="0 0 12 12" width="12" height="12" aria-hidden="true"><path d="M3.5 5L6 7.5 8.5 5"/></svg>', OFF = '<svg viewBox="0 0 12 12" width="12" height="12" aria-hidden="true"><path d="M3.5 3.5l5 5M8.5 3.5l-5 5"/></svg>';
/** A part of an answer that is changed by hand (EXEC UD1174): its words open what may stand in its place (parts.ts), the cross takes it off. `fixed`: words alone, in a list of its own or in an answer that is not worked out again from its parts */
export const partChip = (fixed: boolean, inner: string, t: string, k: string, v = '', o: { /** it cannot go: a table has rows */ stays?: boolean; /** nothing to choose from */ bare?: boolean; title?: string } = {}): string => {
  const tip = o.title ? ` title="${esc(o.title)}"` : ''; if (fixed || o.stays && o.bare) return `<span class="uc"${tip}>${inner}</span>`; const at = `data-p="${esc(k)}" data-v="${esc(v)}"`;
  return `<span class="uc ed"${tip}>${o.bare ? `<span class="ed-b">${inner}</span>` : `<button type="button" class="ed-b" ${at} aria-haspopup="dialog" aria-expanded="false">${inner}${DOWN}</button>`}${o.stays ? '' : `<button type="button" class="ed-x" data-x="${esc(k)}" data-v="${esc(v)}" aria-label="Remove ${esc(t)}">${OFF}</button>`}</span>`;
};
export function chips(s: Pick<Screen, 'words' | 'ask'>, off: boolean, hue: (id: string) => number = id => s.words.conds.findIndex(w => w.id === id), /** on a phone or in the small panel: joined conditions in short */ small = false): string {
  const any = condsN(s) > 1 && s.ask.logic !== 'all' ? partChip(off, `<span class="lg0">${s.ask.logic === 'any' ? 'Any of' : `At least ${s.ask.need} of`}</span>`, '', 'logic', '', { stays: true }) : '', sq = (c: string) => `<i class="sq" style="background:var(--${c})"></i>`;
  const one = (w: Words, short?: string) => partChip(off, `${sq(`c${hue(w.id) % 6 + 1}`)}<span>${esc(short ?? bareTf(w, say(w)))}</span>${short ? '' : onTf(w)}`, say(w), 'cond', w.id, short || w.say ? { title: w.text } : {});
  const part = (p: Part, n = 0) => { const t = p.tip ?? p.lists?.map(l => `${l.n}: ${l.text}`).join('\n'); return partChip(off, `${n ? sq(`c${n}`) : ''}${p.k === 'only' ? `<span class="hy-g">${(p.text.match(/\b[A-Z]{4}\b/g) ?? []).slice(0, 5).map(t => face(t, pic(t))).join('')}</span>` : ''}<span>${esc(p.text)}</span>`, p.text, p.k, p.v, { stays: !!p.fix, bare: p.k === 'same' || !!p.lists, ...(t ? { title: t } : {}) }) };
  return `<div class="un"><span>Understood as</span>${s.ask.as_of ? partChip(off, `As of ${day(s.ask.as_of)}`, `as of ${day(s.ask.as_of)}`, 'as_of', '', { bare: true }) : ''}${s.words.stocks.map(p => part(p)).join('')}${any}${joined(s.words.conds.map(w => ({ g: s.ask.conds.find(c => c.id === w.id)?.g }))).map(p => { const ws = p.map(k => s.words.conds[k]); if (ws.length < 2) return one(ws[0]); const j = small ? s.words.groups?.find(g => ws.every(w => g.ids.includes(w.id))) : undefined;
    // the word that joins them stands after a chip, so that a chip on the next line starts at the edge
    return `<span class="uc any${j ? j.same ? ' same' : ' each' : ''}" role="group">${j?.same ? `<b>${esc(j.same)}</b><span class="pl">` : ''}${ws.map((w, k) => `<span class="rw">${one(w, j?.own[j.ids.indexOf(w.id)])}${k < ws.length - 1 ? `<em>${s.ask.logic === 'any' ? 'and' : 'or'}</em>` : ''}</span>`).join('')}${j?.same ? '</span>' : ''}</span>` }).join('')}${(s.words.topics ?? []).map((p, k) => part(p, (s.words.conds.length + k) % 6 + 1)).join('')}${s.words.rank ? partChip(off, `${sq('text-3')}<span>${esc(bareTf(s.words.rank, say(s.words.rank)))}</span>${onTf(s.words.rank)}`, say(s.words.rank), 'rank') : ''}${s.words.like ? partChip(off, `${sq('text-3')}<span>${esc(s.words.like.text)}</span>`, s.words.like.text, 'like', '', { title: s.words.like.figures.map(w => w.text).join('\n') }) : ''}</div>${(cs => cs.length ? `<div class="un cl0"><span>Columns</span>${cs.map(c => partChip(off, `${COLUMNS}<span>${esc(say(c))}</span>`, say(c), 'col', c.id, { title: 'Only shown: it picks no stock', bare: !!c.own })).join('')}</div>` : '')((s.words.cols ?? []).filter(c => !c.off && !c.of))}`;
}
/** What was changed by hand, under the chips: from the first version to the one that stands, and the way back (EXEC UD1174). Of two that say the same, which figure each is of */
export const changedBy = (hand: readonly Hand[]): string => !hand.length ? '' : `<div class="ch0"><span>Changed by you: <b>${hand.map(h => `<span${h.of ? ` title="${esc(h.of)}"` : ''}>${esc(h.of && (/only shown/.test(h.t) || hand.filter(x => x.t === h.t).length > 1) ? `${h.of}: ${h.t}` : h.t)}</span>`).join(' · ')}</b></span><button type="button" data-a="reset">Reset</button></div>`;
/** what an answer has to do with one that was changed above it: it uses the version before, or the one that stands; and what it has again of what was changed */
export const sinceChange = (o: { before?: boolean; from?: string; back?: readonly string[] }): string => `${o.before ? '<div class="ch0"><span>Uses the version before your change</span></div>' : o.from ? `<div class="ch0"><span>From your changed answer: <b>“${esc(o.from.length > 34 ? `${o.from.slice(0, 33).trimEnd()}…` : o.from)}”</b></span></div>` : ''}${o.back?.length ? `<div class="ch0"><span>Is back: <b>${o.back.map(esc).join(' · ')}</b></span></div>` : ''}`;
/** how many, in the language of the question; an average it was compared with is told with its number of stocks */
/** what the stock compared with has itself: its figure, the day, and how it stands among all stocks. A "spike" it does not have is said */
export function beside(conds: Words[], ref: Record<string, RefFigure> | undefined, id: boolean, spike: boolean): string {
  return conds.flatMap(w => { const f = ref?.[w.id]; if (!f) return []; const v = esc(figure(w, { ok: true, v: f.v, ago: null })).replace('.', id ? ',' : '.'), when = f.day ? ` (${day(f.day, id)})` : ''; if (f.v === null) return [id ? `${esc(f.t)} tidak punya angka ini${when}. ` : `${esc(f.t)} has no such figure${when}. `];
    return [`${id ? `Angka ${esc(f.t)}: <b>${v}</b>${when}, lebih tinggi dari ${int(f.above ?? 0)}% saham.` : `${esc(f.t)} has <b>${v}</b>${when}, more than ${int(f.above ?? 0)}% of stocks.`}${spike && w.unit === '×' && f.v < 1.5 ? id ? ' Itu belum lonjakan: hari biasa 1×.' : ' That is no spike: a usual day is 1×.' : ''} `] }).join('');
}
export const SPIKE = /spike|lonjak|melonjak|meledak/i;
export function daysSentence(x: { stock: string; words: Told; found: Days }, id: boolean, spike: boolean): string {
  const c = x as { alike?: unknown; seek?: unknown; coin?: { name: string } }, at = esc(c.coin?.name ?? x.stock); if (c.alike || c.seek || c.coin) return id ? `${c.alike ? 'Periode yang serupa dicari' : 'Jawabannya dihitung'} di chart ${at} di Terminal.` : `${c.alike ? 'The times like it are found' : 'This is worked out'} on the chart of ${at} in the Terminal.`;
  const f = x.found, more = [f.idle ? id ? ` Terakhir diperdagangkan ${day(f.idle, true, '0')}.` : ` It last traded on ${day(f.idle, false, '0')}.` : '', f.torn ? id ? ' Harganya belum disesuaikan dengan split atau aksi korporasinya, jadi angka di sekitar hari itu belum benar.' : ' Its price is not adjusted for a split or other corporate action, so figures around that day are not right.' : ''].join(''), n = f.days.length, span = f.from ? ` (${day(f.from, id)} ${id ? 'sampai' : 'to'} ${day(f.to, id)})` : '', b = f.best, w = x.words.conds[0]; return beside(x.words.conds, f.ref, id, spike) + (n ? id ? `${esc(x.stock)} mengalaminya di <b>${int(n)} hari</b> dari ${int(f.of)} hari bursa terakhir${span}.${more}` : `${esc(x.stock)} did on <b>${int(n)} ${n === 1 ? 'day' : 'days'}</b> of the last ${int(f.of)} trading days${span}.${more}`
    : !f.of ? id ? `Data ${esc(x.stock)} belum cukup panjang untuk angka ini.` : `${esc(x.stock)} has too short a history for this figure.` : id ? `${esc(x.stock)} belum pernah mengalaminya dalam ${int(f.of)} hari bursa terakhir${span}.${b ? ` Paling dekat: ${esc(figure(w, { ok: true, v: b.v, ago: null })).replace('.', ',')} pada ${day(b.day, true)}.` : ''}` : `${esc(x.stock)} did not in the last ${int(f.of)} trading days${span}.${b ? ` The nearest: ${esc(figure(w, { ok: true, v: b.v, ago: null }))} on ${day(b.day)}.` : ''}`);
}
export function aboutSentence(a: About, id: boolean): string { if (a.says) return a.says[id ? 'id' : 'en'];
  const f = a.filters[0], n = a.filters.length; if (!n) return id ? `<b>${esc(a.t)}</b> sekarang tidak ada di preset maupun daftar Radar mana pun.${a.near.length || a.patterns.length || a.signals.length || a.edges.length ? ' Yang lain dari saham ini:' : ''}` : `<b>${esc(a.t)}</b> is in no preset and no Radar list now.${a.near.length || a.patterns.length || a.signals.length || a.edges.length ? ' What else there is:' : ''}`;
  return id ? `<b>${esc(a.t)}</b> ada di <b>${int(n)} filter</b>. Yang paling langka: ${esc(f.n)}, hanya ${int(f.count)} saham.` : `<b>${esc(a.t)}</b> is in <b>${int(n)} ${n === 1 ? 'filter' : 'filters'}</b>. The rarest: ${esc(f.n)}, with ${int(f.count)} ${f.count === 1 ? 'stock' : 'stocks'}.`;
}
/** what something means, under its name in the catalog: which one the question was read as */
const listed = (xs: string[], and: string) => xs.length < 2 ? xs.join('') : `${xs.slice(0, -1).join(', ')} ${and} ${xs[xs.length - 1]}`;
/** what the screen above used, all of it: so what is not named was not used */
const usedIn = (u: NonNullable<Extract<Reply, { kind: 'explain' }>['used']>, id: boolean, small: boolean) => { const n = counted(u), not = u.not.map(x => `<b>${esc(x)}</b>`);
  return `<p>${not.length ? id ? `${listed(not, 'dan')} tidak dipakai di hasil di atas. ` : `${listed(not, 'and')} ${not.length > 1 ? 'are' : 'is'} not used in the result above. ` : ''}${id ? `Yang dipakai ${n === 1 ? 'hanya satu syarat ini' : `${n} syarat ini, tidak ada yang lain`}.` : n === 1 ? 'It uses this one condition alone.' : `It uses these ${n} conditions and no other.`}</p>${chips(u, true, undefined, small)}${u.how.map(x => `<div class="ex"><b>${esc(x.n)}</b><p>${esc(x.text)}</p></div>`).join('')}` };
export const explained = (r: Extract<Reply, { kind: 'explain' }>, small = false): string => (r.used ? usedIn(r.used, r.language === 'id', small) : '') + r.items.map(x => `<div class="ex"><b>${esc(x.n)}</b><p>${esc(x.text)}</p></div>`).join('') + (r.plain && r.language === 'id' ? '<p class="dt0">Ini teks katalognya apa adanya, dalam bahasa Inggris.</p>' : '');
/** two figures in two columns, the rows in the order of what lies between them (`ordered`): said, for that stands in no column. Not once a person has put them in another order */
export function apart(s: Screen, id: boolean): string { const w = s.words.conds.find(y => y.kind === 'number'), op = s.ask.conds.find(c => c.id === w?.id)?.op; return s.answer.rows.length < 2 || s.words.rank || s.words.like || patOf(s) || !w?.pair || op !== 'gt' && op !== 'lt' ? '' : id ? ` Urutan: selisih ${op === 'gt' ? 'terbesar' : 'paling minus'} di atas.` : ` The ${op === 'gt' ? 'largest' : 'lowest'} difference comes first.` }
/** a stock that has stopped, or whose price is torn, says so beside its one figure */
const note0 = (s: Screen) => { const t = s.answer.rows[0]?.note; return t ? ` ${esc(t)}.` : '' };
export function sentence(s: Screen, id: boolean, more: boolean, spike = false): string {
  if (s.words.like && s.answer.like) { const l = s.answer.like, n = s.answer.match, when = l.day ? ` (${day(l.day, id)})` : ''; if (Object.values(l.v).every(v => v === null)) return id ? `${esc(s.words.like.t)} tidak punya angka-angka ini${when}, jadi tidak ada yang bisa dibandingkan.` : `${esc(s.words.like.t)} has none of these figures${when}: there is nothing to compare.`; if (n) return id ? `Ini <b>${int(n)} saham</b> yang paling mirip dengan ${esc(s.words.like.t)}${when}, dari ${int(l.of)} yang dibandingkan.` : `These <b>${int(n)} stocks</b> are the most like ${esc(s.words.like.t)}${when}, of ${int(l.of)} compared.` }
  const n = s.answer.match, avg = s.words.conds.filter(w => w.avg && w.avg.v !== null).map(w => id ? `Rata-rata ${esc(w.head)} dari ${int(w.avg!.n)} saham (${esc(w.avg!.of)}) sekarang ${num(w.avg!.v, 1).replace('.', ',')}. ` : `The average ${esc(w.head)} of ${int(w.avg!.n)} stocks (${esc(w.avg!.of)}) is ${num(w.avg!.v, 1)} now. `).join('') + beside(s.words.conds, s.answer.ref, id, spike);
  const tp = s.answer.topics?.says[id ? 'id' : 'en']; if (tp) return tp;
  if (!n) return avg + (id ? 'Belum ada yang cocok.' : 'No stock matches.'); const own = s.words.rank && !s.ask.conds.length && s.ask.uni.only?.length === n ? s.words.rank : null;
  // the figure of the stocks that were named: said, for one of them
  if (own) return n === 1 ? `${esc(s.answer.rows[0].t)}: ${esc(own.text)} <b>${esc((t => id ? t.replace(/[.,]/g, x => x === '.' ? ',' : '.') : t)(figure(own, s.answer.rows[0].cells.rank)))}</b>.${note0(s)}` : id ? `Ini angkanya untuk ${int(n)} saham itu.` : `Here are the figures of these ${int(n)} stocks.`;
  if (s.answer.rank) return avg + (n === 1 ? id ? `Ini saham teratasnya: <b>${esc(s.answer.rows[0].t)}</b>.` : `The first is <b>${esc(s.answer.rows[0].t)}</b>.` : id ? `Ini <b>${int(n)} saham</b> teratas${s.ask.conds.length ? ` dari ${int(s.answer.rank.of)} yang cocok` : ''}.` : `These are the first <b>${int(n)} stocks</b>${s.ask.conds.length ? ` of the ${int(s.answer.rank.of)} that match` : ''}.`);
  if (s.ask.as_of) { const up = s.answer.rows.map(r => r.since).filter((v): v is number => typeof v === 'number'), rose = up.filter(v => v > 0).length, mean = up.reduce((a, b) => a + b, 0) / up.length, mid = [...up].sort((a, b) => a - b)[up.length >> 1], on = day(s.ask.as_of, id, '0'); return avg + (id ? `Pada ${on} ada <b>${int(n)} saham</b> yang cocok.${up.length ? ` Sejak itu ${int(rose)} dari ${int(up.length)} naik, rata-rata ${pct(mean, 1).replace('.', ',')}${up.length > 2 ? `, yang di tengah ${pct(mid, 1).replace('.', ',')}` : ''}.` : ''}` : `On ${on} <b>${int(n)} ${n === 1 ? 'stock' : 'stocks'}</b> matched.${up.length ? ` Since then ${int(rose)} of ${int(up.length)} rose, ${pct(mean, 1)} on average${up.length > 2 ? `, the middle one ${pct(mid, 1)}` : ''}.` : ''}`) }
  return avg + (id ? `Ada <b>${int(n)} saham</b> yang cocok${more ? ' dari hasil sebelumnya' : ''}.` : `<b>${int(n)} ${n === 1 ? 'stock matches' : 'stocks match'}</b>${more ? ', following the last answer' : ''}.`);
}
/** "tambahkan kolom RSI": which columns came or went, before the words of the list, whose stocks are the same */
export function changed(c: { added: string[]; removed: string[] }, words: string, id: boolean): string {
  const list = (xs: string[]) => { const ys = xs.map(x => `<b>${esc(x)}</b>`), z = ys.pop(); return ys.length ? `${ys.join(', ')} ${id ? 'dan' : 'and'} ${z}` : z }, many = (n: number) => id ? '' : n === 1 ? '' : 's', out = [c.added.length ? id ? `Kolom ${list(c.added)} ditambahkan.` : `Column${many(c.added.length)} ${list(c.added)} added.` : '', c.removed.length ? id ? `Kolom ${list(c.removed)} dihapus.` : `Column${many(c.removed.length)} ${list(c.removed)} removed.` : ''].filter(Boolean).join(' ') || (id ? 'Kolom itu sudah ada.' : 'That column is there already.');
  return `${out} ${id ? 'Sahamnya tetap sama: ' : 'The stocks are the same: '}${words.replace(/^(?:Ini|Ada|These) /, '')}`;
}
/** whether a screen can only hold stocks of the one before it: every condition and list of that one is kept as it was. Only then are its stocks "from the last answer"; a condition made looser finds others (ERRORS M1578) */
export function narrower(a: Ask, b: Ask): boolean {
  if (a.rank || a.like || a.topics || b.like || [a, b].some(x => x.logic !== 'all' && x.conds.length > 1)) return false; const bare = (c: Cond) => JSON.stringify({ ...c, id: '', n: c.n, g: undefined }), has = new Set(b.conds.map(bare)), calm = (v: any) => v === null || v === false || v === 0 || Array.isArray(v) && v.every(x => x === null) || typeof v === 'object' && !Object.keys(v).length, u = a.uni, w = b.uni;
  return a.conds.every(c => has.has(bare(c))) && Object.keys(u).every(k => k === 'radar_min' || calm(u[k]) || JSON.stringify(u[k]) === JSON.stringify(w[k])) && (a.conds.length > 0 || Object.keys(u).some(k => !calm(u[k])));
}
/** how a stock stands that a question names which cannot be answered: "kenapa BBRI anjlok?" of a stock that rose is not left standing */
export const stands = (r: Extract<Reply, { kind: 'cannot' }>, id: boolean): string => !r.stocks?.length ? '' : `<p>${r.stocks.map(x => { const t = (v: number | null) => v === null ? '—' : id ? pct(v).replace('.', ',') : pct(v); return `<b>${esc(x.t)}</b>${r.dates ? `, ${day(r.dates.price, id)}` : ''}: ${id ? price(x.last).replace(/,/g, '.') : price(x.last)}, ${t(x.chg)} ${id ? 'dalam sehari' : 'in a day'}${x.d5 === null ? '' : `, ${t(x.d5)} ${id ? 'dalam 5 hari' : 'in 5 days'}`}.${x.note ? ` ${esc(x.note)}.` : ''}` }).join(' ')}</p>`;
/** the same screen asked again ("coba lagi, sudah saya hapus"): said in words of its own, so it is plain what was counted; null for another screen */
export function same(was: Ask, now: Ask, gone: number, left: number, id: boolean): string | null {
  const bare = (a: Ask) => JSON.stringify([a.conds.length > 1 ? a.logic : 'all', a.need, a.conds.map(c => ({ ...c, id: '' })), a.uni, a.rank ? { ...a.rank, c: { ...a.rank.c, id: '' } } : null, a.like ?? null, a.topics]); if (bare(was) !== bare(now)) return null;
  return gone ? id ? `Saya pakai ${left} syarat yang tersisa. ${gone} syarat yang Anda hapus tidak ikut dihitung.` : `Screened with the ${left} ${left === 1 ? 'condition' : 'conditions'} left; the ${gone} you took off ${gone === 1 ? 'is' : 'are'} not counted.` : id ? `Saya hitung lagi dengan ${left} syarat yang sama.` : `Screened again with the same ${left} ${left === 1 ? 'condition' : 'conditions'}.`;
}
/** the days of the data a screen reads, and the day the prices of its patterns are of (not the hour the scan ran: one at 15:00 reads the day before, ERRORS M1607): behind a small "!" after the sentence (the user 2026-12-27: "tanda seru dalam lingkaran, kecil saja"). What makes an answer doubtful is no small print:
    a scan older than the prices, or none yet, stays in sight under the table (`late`) */
export function dates(s: Pick<Screen, 'dates' | 'words'>): { why: string; late: string } {
  const d = s.dates, tfs = [...new Set(s.words.conds.filter(w => w.kind === 'pattern').map(w => w.tf))], scans = tfs.map(tf => d.patterns[tf]).filter(Boolean), oldest = scans.map(x => x.as_of).sort()[0], to = oldest && day(oldest.slice(0, 10)), late = oldest && oldest.slice(0, 10) < d.price;
  const none = scans.length < tfs.length, told = none ? 'Not scanned yet by Pattern Scan' : late ? `Patterns are of ${to}: Pattern Scan has not read the newest prices yet` : '';
  return { why: why(d, !!d.flow, oldest && !none ? ` · patterns of ${to}` : ''), late: told ? `<div class="dt0 wn">${told}</div>` : '' };
}
/** the stocks left out, and why, under the figures: those that would have matched by a price or a day that is not true now (ERRORS M1581); of a table, which counts them all, the first few by name */
export function leftAside(xs: Aside[] | undefined, now: string): string {
  if (!xs?.length) return ''; const some = (ys: Aside[], f: (y: Aside) => string) => `${ys.slice(0, 4).map(f).join(', ')}${ys.length > 4 ? ` and ${int(ys.length - 4)} more` : ''}`, on = (d: string | null) => d ? `${day(d).replace(/^\w+ /, '')}${d.slice(0, 4) === now.slice(0, 4) ? '' : ` ${d.slice(0, 4)}`}` : '', idle = xs.filter(x => x.why === 'trade').sort((a, b) => ((a.day ?? '') < (b.day ?? '') ? 1 : -1)), torn = xs.filter(x => x.why === 'price'), lots = xs.filter(x => x.why === 'lots');
  return `Left out: ${[idle.length ? `${some(idle, x => `${x.t} (last traded ${on(x.day)})`)}` : '', torn.length ? `${some(torn, x => x.t)} (price not adjusted for a split or rights issue)` : '', lots.length ? `${some(lots, x => `${x.t} (${on(x.day)})`)}: what brokers paid is not known yet across a split or rights issue` : ''].filter(Boolean).join('; ')}.`;
}
/** what a reader has to know of the list under it: who was left out, and that the last place is shared */
export function below(s: Screen): string { const r = s.answer.rank, tp = s.answer.topics, note = (t = '', c = '') => t && `<div class="dt0${c}">${esc(t)}</div>`, out = [leftAside(s.answer.aside, s.dates.price), r?.tied ? r.flat ? `All ${int(r.tied)} stocks have the same figure, so none comes first: shown by code.` : `${int(r.tied)} stocks share the last figure; of those the first by code are shown.` : '', s.answer.blank ? `${int(s.answer.blank)} ${s.answer.blank === 1 ? 'stock has' : 'stocks have'} no figure for this, most often too short a history.` : ''].filter(Boolean); for (const [k, [n, p]] of Object.entries(LONG)) if ([...s.ask.conds, ...(r && s.ask.rank ? [s.ask.rank.c] : [])].some(c => c.tf === k)) out.push(`${n} candles: the newest runs to ${day(s.dates.price)} and can change until the ${p} ends.`); if ([...s.words.conds, s.words.rank, ...(s.words.cols ?? [])].some(w => w && w.text.includes(BY_TYPE))) out.push('Based on current broker type.'); return note(tp?.far, ' wn') + note(tp?.tell) + note(out.join(' ')) }
/** the "!" itself, on the line of the sentence's last word */
export const why = (d: Screen['dates'], broker: boolean, more = ''): string => `&nbsp;<button type="button" class="why" data-why="${`Prices to ${day(d.price)}${broker ? ` · broker data to ${day(d.broker)}` : ''}${d.trade ? ` · trade data to ${day(d.trade)}` : ''}${more}`.replace(/(?<!·) (?!·)/g, '\u00a0')}" aria-label="Days of the data"><svg viewBox="0 0 16 16" width="14" height="14" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" aria-hidden="true"><circle cx="8" cy="8" r="6"/><path d="M8 4.8v4M8 11v.1"/></svg></button>`;
export const usd = (x: number) => x < .0001 ? 'under $0.0001' : `$${x.toFixed(4)}`;

/* ---- the way to the Screener ---- */
/** the screen as the Screener's page opens it: a ranking is its last condition, which ranks the stocks that pass the rest (UD972) */
export function forScreener(s: Screen): { name: string; conds: Ask['conds']; uni: Ask['uni']; logic: Ask['logic']; need: number; cols?: Ask['cols'] } {
  // a figure of another stock becomes the number that finds the same stocks today
  const r = s.ask.rank, conds = s.ask.conds.map(c => { const { ref, by, ...x } = c, f = s.answer.ref?.[c.id]; return ref ? { ...x, v: f?.bound ?? f?.v ?? 0, v2: null } : { ...c } }); if (r) conds.push({ ...r.c, id: 'rank', op: r.dir === 'high' ? 'top' : 'bot', v: r.n, v2: null, n: 1 });
  // the same stocks there: that page leaves out those without a trade by a switch of its own, and one whose price is not true by its code
  const torn = (s.answer.aside ?? []).filter(x => x.why === 'price').map(x => x.t), uni = !s.ask.aside ? s.ask.uni : { ...s.ask.uni, ...(s.answer.aside?.some(x => x.why === 'trade') ? { stale: true } : {}), ...(torn.length ? { not: { ...s.ask.uni.not, only: [...new Set([...s.ask.uni.not?.only ?? [], ...torn])] } } : {}) };
  return { name: 'From a question', conds, uni, logic: s.ask.logic, need: s.ask.need, ...(s.ask.cols ? { cols: s.ask.cols } : {}) };
}

/* ---- what is chosen with @ (names.ts) ---- */
const KINDS: Record<Exclude<Kind, 'stock'>, string> = { sector: 'Sector', industry: 'Industry', index: 'Index', group: 'Group', radar: 'Radar list', preset: 'Preset', indicator: 'Indicator', candle: 'Candle', pattern: 'Chart pattern', broker: 'Broker' };
export type Logo = (t: string) => string | null;
/** a row of the list an @ opens; a stock has its logo, and nothing else has an icon (the user 2026-12-27: "selain saham, gak usah pake icon") */
export const nameRow = ([k, n, more]: Name, logo: Logo) => `${k === 'stock' ? face(n, logo(n)) : '<i class="nf"></i>'}<b>${esc(n)}</b><small>${esc(more)}</small>${k === 'stock' ? '' : `<em>${KINDS[k]}</em>`}`;
const parts = (q: string, xs: readonly Named[], pill: (x: Named, text: string) => string) => { let out = '', at = 0; for (const x of xs) { if (x.at < at) continue; const end = x.at + 1 + x.n.length; out += esc(q.slice(at, x.at)) + pill(x, q.slice(x.at + 1, end)); at = end } return out + esc(q.slice(at)) };
/** a question as it is shown: each name chosen a pill that starts with the stock's logo, or with its @; until the list is read, the codes of stocks */
export const asked = (q: string, names: readonly Name[] | null, logo: Logo): string => parts(q, names ? named(q, names) : [...q.matchAll(/(?<![^\s(,.])@([A-Z]{2,6})\b/g)].map(m => ({ at: m.index, k: 'stock' as const, n: m[1] })), (x, t) => `<span class="tk${x.k === 'stock' ? '' : ' nl'}">${x.k === 'stock' ? face(x.n, logo(x.n)) : '<i>@</i>'}${esc(t)}</span>`);
/** the same under the field a question is written in: every letter where the field has it, the logo in the place of the @ */
export const dressed = (q: string, xs: readonly Named[], logo: Logo): string => parts(q, xs, (x, t) => `<span class="tp${/\s|^$/.test(q[x.at + 1 + x.n.length] ?? '') ? '' : ' r0'}${x.k === 'stock' ? '' : ' nl'}"><span>@${x.k === 'stock' ? face(x.n, logo(x.n)) : ''}</span>${esc(t)}</span>`) + '\u200b';

/* ---- questions to go on with ---- */
export const FIRST = ['Bullish flag di 4 jam dan RSI harian di bawah 60', 'RSI di bawah 55 dan asing beli minimal 3 hari berturut-turut', 'Saham bank yang RSI-nya di bawah rata-rata saham bank', '10 saham dengan net buy asing terbesar minggu ini', 'Saham yang trade flow-nya mirip @BBCA'];
/** of a state of the money flow the one it turns into, or came from */
const TURNS: Record<string, string> = { strong_buying: 'buying fades', buying_fades: 'strong buying', normal_buying: 'strong buying', buying: 'strong buying', strong_selling: 'selling eases', selling_eases: 'strong selling', normal_selling: 'strong selling', selling: 'strong selling' };
/** what a person is likely to ask next of this answer */
export function next(r: Reply, /** no chart stands beside it */ alone = false): string[] {
  if (r.kind === 'table') return follow({ ...r });
  if (r.kind === 'ask') return []; if ('next' in r && r.next) return r.next[r.language]; if (r.kind === 'stock') return r.facts ? r.facts.next[r.language].filter((_, k) => !alone || k !== r.facts!.onChart) : [`Saham yang trade flow-nya mirip ${r.stock}`, `Kapan frekuensi ${r.stock} melonjak?`]; if (r.kind === 'days') return [`${r.stock} muncul di filter mana saja?`]; if (r.kind !== 'screen') return FIRST.slice(0, 3); if (!r.answer.match) return []; if (r.answer.topics) return r.answer.topics.next[r.language]; const id = r.language === 'id', one = r.ask.uni.only ?? []; if (one.length === 1) return id ? [`Trennya gimana di ${one[0]}?`, `Support ${one[0]} di mana?`] : [`How is the trend of ${one[0]}?`, `Where is the support of ${one[0]}?`]; /* of one stock there is nothing to narrow */ const cs = r.ask.conds, pat = cs.find(c => c.i.startsWith('cp_')), out: string[] = [], flow = cs.find(c => c.i === 'FL906' && c.pick && TURNS[c.pick]);
  // stocks by where their money flow stands: the state beside it, and who it is in the one that trades most
  if (flow) { const t = [...r.answer.rows].sort((a, b) => (b.adv ?? 0) - (a.adv ?? 0))[0]?.t, to = TURNS[flow.pick!]; out.push(id ? `Yang ${to}` : `Those with ${to}`); if (t) out.push(id ? `Siapa yang beli ${t}?` : `Who is buying ${t}?`) }
  if (pat) { if (pat.pick !== 'confirmed') out.push(id ? 'Yang sudah breakout saja' : 'Only those that broke out'); if (pat.pick !== 'awaiting') out.push(id ? 'Yang hampir breakout saja' : 'Only those near a breakout'); out.push(pat.tf === 'daily' ? id ? 'Kalau di 4 jam?' : 'And on 4 hours?' : id ? 'Kalau di harian?' : 'And on daily?') } if (!cs.some(c => ['FL26', 'fnet', 'FL11'].includes(c.i))) out.push(id ? 'Yang asing juga beli 3 hari berturut-turut' : 'That foreigners also bought 3 days in a row'); if (!r.ask.uni.ind.length && !r.ask.uni.sec.length) out.push(id ? 'Yang bank saja' : 'Banks only'); if (r.ask.uni.adv === null) out.push(id ? 'Yang likuid saja' : 'Liquid ones only'); return out.slice(0, 4);
}
export const levelName = (l: string) => l[0].toUpperCase() + l.slice(1);
export type { Dates };
