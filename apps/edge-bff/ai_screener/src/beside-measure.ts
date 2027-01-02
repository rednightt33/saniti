/* The calculator's answer over a chart (EXEC UD1087 stage 1; the mockup the user took on 2026-12-30): the figure of an indicator on every candle the chart has, worked out in the reader's browser by the same calculator the service has (shared/measure.ts), its
   stretches as numbered bands on the chart, the one that holds the answer marked, and the candle of the answer as a point in the pane of its indicator. What the service told of days is drawn the same way. */
import type { Shape } from '../../shared/chart-chat.ts';
import { furthest, measure, ownFigure, type Column, type Group, type OwnFig, type Parts } from '../../shared/measure.ts';
import { arrow, opener, under } from './inside.ts';
import { candlesOf } from './past.ts';
import { cellT, sayMeasured, tableM, type Name, type Pack } from './measure-words.ts';
import type { MeasureAsk } from './api.ts';
import type { ChartData, OverChart } from './over-days.ts';
import { esc } from './view.ts';

export interface Told { pack: Pack; names: Name[] }
/** most days that are marked one by one; more are no answer to look at */
const DAYS = 60, TOP = 5;
/** the figures of a chart's own candles. `y`: where the conditions held, with the figure on every candle (over-days.ts) */
export function toldHere(p: Pack, m: MeasureAsk, x: ChartData, y: OverChart, torn: readonly string[] = [], days?: { from: string; to: string }, /** the candles it is read on */ tf = 'daily'): Told {
  const N = x.dates.length, cut = new Set(torn.map(d => x.dates.findIndex(k => k.slice(0, 10) >= d)).filter(k => k > 0)), own = 'own' in m.fig ? m.fig.own as OwnFig : null, v = own ? ownFigure(own, x.c, x.v, cut) : y.fig ?? null, on = new Uint8Array(N); for (const o of y.on) on[o.k] = 1;
  let from = own === 'change' ? Math.max(1, y.from) : y.from, to = Math.min(y.to, N - 1); if (v && !own) { while (from <= to && v[from] === null) from++; while (to >= from && v[to] === null) to-- }
  const col: Column = { d: x.dates, c: x.c, v, on, from, to, ...(torn.length ? { torn } : {}) }, own1 = m.from || m.to ? { from: m.from ?? undefined, to: m.to ?? undefined } /* the question's own, one of them open: the days picked are not its other end */ : { from: days?.from, to: days?.to }, parts = { per: m.per, tell: m.tell, which: m.which, h: p.h, ...(own1.from ? { from: own1.from } : {}), ...(own1.to ? { to: own1.to } : {}) } as Parts, key = (d: string, end: 0 | 1): string => tf === 'weekly' || tf === 'monthly' ? x.dates[candlesOf(x.dates, tf, { from: d, to: d })[end]]?.slice(0, 10) ?? d : d /* the candle that holds the day */, read = { ...parts, ...(parts.from ? { from: key(parts.from, 0) } : {}), ...(parts.to ? { to: key(parts.to, 1) } : {}) }, got = measure(col, read);
  return { pack: { ...p, now: x.dates[N - 1].slice(0, 10), ...(parts.from ? { from: parts.from } : {}), ...(parts.to ? { to: parts.to } : {}) }, names: [{ t: m.of[0], m: got, ...(!m.per && (m.tell === 'lowest' || m.tell === 'highest') && v ? { top: furthest(col, read, m.tell === 'lowest', TOP) } : {}), ...(!m.per && v === null ? {} : {}) }] };
}
export interface Drawn { shapes: Shape[]; /** the number of each on the chart, by its key */ n: Map<string, number>; /** the one that holds the answer */ lead?: string }
/** What of it can be drawn: its stretches, its days, or the one week or month that is the answer. `ids`: the indicator the figure is of; '' is the price itself */
export function drawnOf(x: Told, m: MeasureAsk): Drawn {
  const q = x.names[0], g = q?.m, none: Drawn = { shapes: [], n: new Map() }; if (!g || x.names.length > 1 || m.against) return none; const span = (k: { from: string; to: string }, n: number): Shape => ({ id: k.from, kind: 'day', tone: 'ink', label: '', note: '', at: k.from, ...(k.to === k.from ? {} : { to: k.to }), n });
  const own = 'own' in m.fig ? m.fig.own : null, id = own ? own === 'price' ? '' : null : (m.fig as { i: string }).i.split('.')[0], point = (at: string | undefined, v: number | null): Shape[] => at && v !== null && id !== null && (m.tell === 'lowest' || m.tell === 'highest') ? [{ id: 'point', kind: 'point', tone: 'ink', label: `${m.tell === 'lowest' ? 'Lowest' : 'Highest'} ${cellT(v, x.pack.fig.u, false)}`, note: '', at, of: id }] : [], all = (xs: { from: string; to: string }[]) => new Map(xs.map((k, j) => [k.from, j + 1]));
  if (m.per === 'period') { const hit: Group | undefined = g.groups[g.hit[0]]; return { shapes: [...g.groups.map((k, j) => span(k, j + 1)), ...point(hit?.at, hit?.v ?? null)], n: all(g.groups), ...(hit ? { lead: hit.from } : {}) } }
  if (q.top?.length) { const xs = q.top.map(k => ({ from: k.at, to: k.at })).sort((a, b) => a.from < b.from ? -1 : 1); return { shapes: [...xs.map((k, j) => span(k, j + 1)), ...point(q.top[0].at, q.top[0].v)], n: all(xs), lead: q.top[0].at } }
  if (m.per && m.per !== 'weekday' && m.per !== 'yearmonth' && m.which !== null) { const xs = g.hit.map(k => g.groups[k]).filter(Boolean).slice(0, DAYS); return { shapes: xs.map((k, j) => span(k, j + 1)), n: all(xs), lead: xs[0]?.from } }
  return none;
}
/** its table in the measures of the Terminal's panels: the stretches by time, the newest first, as they are numbered on the chart; the row of the answer marked, and on top where it would not be seen */
export function tableHere(x: Told, d: Drawn, all: boolean, more: (t: string) => string, /** the answer it is of, whose rows open */ r0: object, seen = 6): string {
  const m = tableM(x.pack, x.names, all ? Infinity : seen); if (!m) return ''; const cv = arrow(m), asked = x.pack.tell === 'length' ? 1 : m.heads.length - (x.pack.tell === 'later' ? 1 : 2); /* the column that holds what was asked */ const timed = x.pack.per === 'period' && x.names.length === 1, rows = timed ? [...m.rows].sort((a, b) => a.key < b.key ? 1 : -1) : m.rows, at = rows.findIndex(r => r.hi), xs = all || rows.length <= seen ? rows : at >= seen ? [rows[at], ...rows.slice(0, seen - 1)] : rows.slice(0, seen);
  return `<table class="t dy pd ms1"><thead><tr>${m.heads.map(h => `<th>${esc(h)}</th>`).join('')}</tr></thead><tbody>${xs.map(r => { const n = d.n.get(r.key); return `<tr${n ? ` data-k="${esc(r.key)}" tabindex="0"` : ''}${opener(r0, r.open).replace(n ? ' tabindex="0"' : '\n', '')}${r.hi ? ' class="hi"' : ''}>${r.cells.map((c, k) => `<td${c.tone ? ` class="${c.tone}"` : ''}>${k ? r.hi && k === asked ? `<b>${esc(c.t)}</b>` : esc(c.t) : `${cv}${n ? `<i class="dot">${n}</i>` : ''}<b>${esc(c.t)}</b>`}</td>`).join('')}</tr>${under(r0, m, x.pack, r.open)}` }).join('')}</tbody></table>${rows.length > seen ? more(all ? 'Show less' : `Show all ${m.all}`) : ''}`;
}
export const noteOf = (x: Told): string => tableM(x.pack, x.names, 1)?.note ?? '';
export const sentenceOf = (x: Told, id: boolean): string => sayMeasured(x.pack, x.names, id);
