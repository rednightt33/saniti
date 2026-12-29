/* One stock's figures drawn (UD1014; the user 2026-12-29: "Jadi di atasnya itu adalah chart, candle saja. Kemudian di bawahnya ya panel, maksimal 3 panel deh dalam satu jawaban. Ditambah chart jadi 4."): its candles, on them what is read
   on the price (averages, bands, a Supertrend), and under them at most three panes. No indicator has a drawing of its own here: what its lines are, which are bars, where its limits lie and whether it stands on the price is the Terminal's
   registry's to say, so an indicator that is added there is drawn without a line written for it. A figure that is no indicator of the registry (a distance from the high, the broker figures) is the one line or the bars of its own series, the
   same series the table is made of (calc.ts).

   Every value is worked out from the candles shown, on the timeframe asked. Daily, weekly and monthly ones are on the disk; shorter ones, and what the brokers did on each day, are the stock's own files (one.ts). */
import IND from '../../edge-bff/terminal/src/data/indRegistry.json' with { type: 'json' };
import FLOW from '../../edge-bff/terminal/src/data/flowRegistry.json' with { type: 'json' };
import { BY_ID, calculate, readsTimeframes, resolveParams } from '../../edge-bff/backtest/src/core/registry.ts';
import type { TickerBars } from '../../edge-bff/screener/src/core/metrics.ts';
import { num, price } from '../../edge-bff/shared/fmt.ts';
import { spoken } from '../../edge-bff/ai_screener/src/table-words.ts';
import { readSeries } from './build.ts';
import { bindAll, oneBroker, onFrame, reader, type Bound, type SeriesDef } from './calc.ts';
import { CANDLES, chartOf, levelsOf, oneOf, type Level } from './facts.ts';
import { longer } from './history.ts';
import { DAY, unitOf, type Ind } from './keys.ts';
import type { Traded } from './one.ts';
import { INDEX } from './prices.ts';
import { scaleOf, type Cond, type Screener } from './screen.ts';
import { LONG } from './sums.ts';
import { headOf, titleOf } from './words.ts';

/** panes under the candles; figures one chart is told with: more are a table's; candles of a day its broker figures reach back over */
export const MOST_PANES = 3, MOST_DRAWN = 6, DAYS_BACK = 125;
/** a line: how it is drawn, and its values on the candles shown. `by`: green and red by the side of the candle, of nothing, or of the price it stands on; `up`: of marks, which way they point */
export interface Line { n: string; r: 'line' | 'bar' | 'dots' | 'marks'; v: (number | null)[]; by?: 'candle' | 'zero' | 'price'; up?: 0 | 1 }
export interface Pane { /** which of the figures asked it is: its chip has the same colour */ k: number; /** the indicator */ i: string; n: string; s: string; tf: string; u: string; lines: Line[]; guides?: number[]; /** the first and the last line hold a band */ band?: 1; /** the last day it has a figure of, where that is before the candles' */ to?: string }
export interface Drawing { t: string; name: string; tf: string; d: string[]; o: number[]; h: number[]; l: number[]; c: number[]; over: Pane[]; panes: Pane[]; levels?: Level[]; /** figures told and not drawn, for a chart takes three panes */ left?: string[] }

type Out = { k: string; label: string; r: string; vis: boolean; marker?: { shape?: string; position?: string } };
type Entry = { id: string; key: string; name: string; short: string; zone: 'overlay' | 'panel' | 'volume'; outs: Out[]; guides: number[]; fill: string | null; params: { k: string; def: unknown }[] };
const REG = new Map((IND as unknown as Entry[]).map(r => [r.id, r])), FLOWS = new Map((FLOW as any).indicators.map((r: any) => [r.id, r])) as Map<string, any>;
let defs: Map<string, SeriesDef> | null = null; const defOf = (k: string): SeriesDef | undefined => (defs ??= new Map(readSeries().series.map(s => [s.key, s]))).get(k);
const walk = (o: any, see: (x: any) => void): void => { if (!o || typeof o !== 'object') return; if (o.kind) see(o); Object.values(o).forEach(x => walk(x, see)) };
export interface Read { c: Cond; ind: Ind & { h: string; s?: string; f: any[] }; def: SeriesDef; /** the registry's indicator it is a figure of */ reg?: Entry; params?: Record<string, unknown>; /** which of its outputs the figure is read from: some are not drawn in the Terminal, a last peak for example */ output?: string; volume?: number }

/** how a figure can be drawn, or null: what is one number of today (a market cap), of a stretch between two days, of several timeframes at once, or of another page has no days to draw */
export function drawable(S: Screener, c: Cond): Read | null {
  const ind = S.ind(c.i) as Read['ind'], daily = c.tf === DAY; if (c.with || c.dates || c.sh || c.place || c.past || c.br?.includes('+')) return null; const def = defOf(S.baseKey(c)); if (!def || def.kind !== 'num' || def.group === 'mtf') return null;
  if (def.group !== 'tech') return daily && S.one ? { c, ind, def } : null; if (!daily && c.i in readSeries().day) return null; let reg: Entry | undefined, params: Record<string, unknown> | undefined, output = '', volume = 0, index = false; const frame = framed(S, def, c.tf); if (!frame) return null;
  walk(frame.ref, x => { if (x.kind === 'indicator' && !reg) { reg = REG.get(x.indicator); params = x.params ?? {}; output = x.output } if (x.kind === 'price' && x.field === 'volume') volume ||= 20; if (x.fn === 'vs_index') index = true });
  if (index && !daily && !(c.tf in LONG)) return null; if (reg && readsTimeframes(reg.key, params as any).length) return null; if (!(c.tf in LONG) && !daily && !S.one) return null; if (daily || c.tf in LONG ? !S.bars : !S.frames[c.tf]) return null;
  return { c, ind, def, ...(reg ? { reg, params, output } : volume ? { volume } : {}) };
}
/** the series on the candles of a timeframe: a figure scaled to a year takes the candles a year of it has (calc.ts); undefined where it is not read on them */
function framed(S: Screener, def: SeriesDef, tf: string): SeriesDef | undefined { const f = tf in LONG ? { through: '', per_year: LONG[tf].per_year, window: Infinity } : S.frames[tf]; return tf === DAY ? def : f && onFrame([def], readSeries().day, tf, f)[0] }
/** the timeframe one chart of these figures is on; null where they are of more than one */
export const frameOf = (cs: readonly Cond[]): string | null => { const tfs = new Set(cs.map(c => c.tf)); return tfs.size === 1 ? [...tfs][0] : null };

const six = (x: unknown): number | null => typeof x === 'number' && Number.isFinite(x) ? Number(x.toPrecision(6)) : null;
/** the settings a reader needs that the name does not say: the lengths of an indicator that has none of its own to choose */
const lengths = (r: Entry, p: Record<string, unknown>): string => { const hidden = r.params.some(q => q.k === 'bb_mult'), xs = r.params.filter(q => /length$/.test(q.k) && !(hidden && q.k === 'ma_length')).map(q => p[q.k] ?? q.def); return xs.length && xs.length < 4 ? xs.join(', ') : '' };
/** the series of a figure on candles that are not the table's: bound as the table's are, read on every one of them */
function bound(S: Screener, def: SeriesDef, tf: string, x: Traded | null): Bound | null {
  const on = [framed(S, def, tf)].filter(d => !!d), idx = S.bars!.bars(INDEX), trade = x?.trade?.dates.length ? x.trade : null, d = x?.rows.dates;
  return bindAll(on, { capBudgetMs: 1e9, withinMax: 130, index: tf in LONG ? longer(idx, LONG[tf].every) : idx, brokerClasses: S.classes(), ...(d ? { flow: { sessions: d.length, first: d[0], last: d.at(-1), complete: true, classification: true, tradeFlow: !!trade, ...(trade ? { trade: { sessions: trade.dates.length, first: trade.dates[0], last: trade.dates.at(-1) } } : {}) } } : {}) } as any).bound[0] ?? null;
}
/** the days a broker figure looks back over: before so many of them there is no whole figure */
const depth = (def: SeriesDef): number => { let n = 0; walk({ kind: '', ...def.ref }, x => Object.values(x.params ?? {}).forEach(v => { if (typeof v === 'number' && Number.isInteger(v) && v > n && v <= 250) n = v })); return n };

/** what it takes to draw them: the stock's candles of their timeframe, and its broker files where one of them is read from those */
export async function fetchFor(S: Screener, t: string, rs: readonly Read[], tf: string): Promise<{ bars: TickerBars; traded: Traded | null }> {
  const flow = rs.filter(r => r.def.group !== 'tech'), day = S.bars!.bars(t, undefined, true), short = tf !== DAY && !(tf in LONG);
  const [bars, traded] = await Promise.all([short ? S.one!.candles(t, tf, S.frames[tf].window) : tf === DAY ? day : longer(day, LONG[tf].every), flow.length ? S.one!.brokers(t, DAYS_BACK + Math.max(...flow.map(r => depth(r.def))) + 1, flow.some(r => r.def.group === 'trade')) : null]); return { bars, traded };
}

/** The chart of these figures, or why there is none. `levels`: with its support and resistance on the candles */
export function draw(S: Screener, t: string, rs: readonly Read[], tf: string, bars: TickerBars, traded: Traded | null, levels = false): { drawing: Drawing | null; bare?: string } {
  const x = oneOf(S, t), lv = levels ? levelsOf(S, x, tf).filter(l => l.k === 'res' || l.k === 'sup') : [], { chart, bare } = chartOf(S, x, lv.map(l => [l.v, l.k === 'res' ? 'h' : 'l'] as const), tf, bars); if (!chart) return { drawing: null, bare };
  const N = bars.dates.length, n = chart.d.length, from = N - n, B = bars.bars as any, cut = (xs: ArrayLike<unknown> | undefined, scale = 1): (number | null)[] => Array.from({ length: n }, (_, k) => { const y = xs?.[from + k]; return typeof y === 'number' ? six(y / scale) : null }), over: Pane[] = [], panes: Pane[] = [], left: string[] = [], had = new Set<string>();
  for (const r of rs) {
    const { c, ind, def, reg } = r, h = headOf(c, ind), one = ind.f.length === 1 ? h.head : `${ind.s ?? ind.h}`, id = reg ? `${reg.id} ${JSON.stringify(r.params)}${reg.outs.some(o => o.k === r.output && o.vis) ? '' : r.output}` : r.volume ? 'volume' : S.baseKey(c) + c.br; if (had.has(id)) continue; had.add(id); let p: Pane; const k = Number(c.id.slice(1)) - 1 || 0;
    if (reg?.zone === 'volume' || r.volume) { const w = Number((r.params as any)?.length ?? r.volume ?? 20), ema = reg?.id === 'I36', V = B.V as (number | null)[], avg = calculate(BY_ID[ema ? 'I36' : 'I35'], B, resolveParams(BY_ID[ema ? 'I36' : 'I35'], { length: w }) as any) as any;
      p = { k, i: c.i, n: 'Volume', s: `shares, with its ${w}-${tf === DAY ? 'day' : 'candle'} average`, tf, u: '', lines: [{ n: 'Volume', r: 'bar', by: 'candle', v: cut(V) }, { n: `Average ${w}`, r: 'line', v: cut(Object.values(avg)[0] as any) }], guides: [0] } }
    else if (reg) { const E = BY_ID[reg.id], ps = resolveParams(E, r.params ?? {}) as any, out = calculate(E, B, ps) as any, on = reg.zone === 'overlay';
      const hidden = !reg.outs.some(o => o.k === r.output && o.vis), alone = hidden && !on /* on a scale of its own */, lines = reg.outs.filter(o => o.k === r.output && hidden || o.vis && o.r !== 'state' && !alone).map((o): Line => { const v = cut(out[o.k]); return o.r === 'marker' && o.vis ? { n: o.label, r: 'marks', v, up: /down|top|above/i.test(`${o.marker?.shape ?? ''} ${o.marker?.shape ? '' : o.marker?.position ?? ''}`) ? 0 : 1 } : { n: o.label, r: o.r === 'histogram' ? 'bar' : o.r === 'dots' ? 'dots' : 'line', v, ...(o.r === 'segmented_line' || o.r === 'dots' && on ? { by: 'price' as const } : o.r === 'histogram' || o.r === 'dots' ? { by: 'zero' as const } : {}) } }).filter(l => l.v.some(y => y !== null));
      if (!lines.length) { left.push(one); continue } // a line that never moves is a limit of the pane, drawn as one: the 60 and -60 of a wave
      const still = (l: Line) => { const y = l.v.filter(z => z !== null); return l.r === 'line' && !l.by && y.length > 1 && y.every(z => z === y[0]) }, limits = on ? [] : lines.filter((l, j) => j && still(l)).map(l => l.v.findLast(y => y !== null)!), moving = on ? lines : lines.filter((l, j) => !j || !still(l)), s = [h.sub, /\d/.test(h.head + h.sub) ? '' : lengths(reg, ps)].filter(Boolean).join(', '); p = { k, i: c.i, n: alone && ind.f.length > 1 ? `${ind.s ?? ind.h}: ${h.head}` : ind.f.length === 1 ? h.head : `${ind.s ?? ind.h}${/ (\d+)$/.exec(h.head)?.[0] ?? ''}`, s, tf, u: on ? 'Rp' : unitOf(ind, ind.f.find(f => f.k === c.f)!, c.p), lines: moving, ...(limits.length || reg.guides.length && !on && !alone ? { guides: [...new Set([...(alone ? [] : reg.guides), ...limits])].sort((a, b) => a - b) } : lines.some(l => l.r === 'bar') ? { guides: [0] } : {}), ...(reg.fill && lines.length > 2 ? { band: 1 as const } : {}) }; if (on) { over.push(p); continue } }
    else { // the one series of the figure, on every candle
      const flow = def.group !== 'tech', b = bound(S, def, tf, traded); if (!b?.num) { left.push(one); continue } const R = traded?.rows, rows = flow && R ? c.br ? oneBroker(R as any, c.br) : R as any : undefined, T = traded?.trade, unit = unitOf(ind, ind.f.find(f => f.k === c.f)!, c.p);
      const rd = reader({ bars, rows: () => rows, flow: { first: R?.dates[0] ?? null, last: R?.dates.at(-1) ?? null, classification: S.classes(), ...(T?.dates.length ? { trade: () => T, tradeWindow: { first: T.dates[0], last: T.dates.at(-1) } } : {}) } as any }, () => rows, false), all = rd.full(b.num), v = cut(all as any, scaleOf(unit));
      // before the files read reach far enough back a figure is of fewer days than it says
      if (flow) { const D = def.group === 'trade' ? T?.dates : R?.dates, first = D?.[Math.min(D.length - 1, depth(def))] ?? '9'; if (R && D !== undefined && D[0] > bars.dates[0]) chart.d.forEach((d, k) => { if (d < first) v[k] = null }) } if (!v.some(y => y !== null)) { left.push(one); continue }
      const below = v.some(y => y !== null && y < 0), kind = flow ? FLOWS.get(c.i)?.params.find((q: any) => q.key === 'plot')?.default : 'line', bar = flow && kind !== 'line' && (below || unit.startsWith('Rp') || unit === 'days'); const at = v.findLastIndex(y => y !== null);
      p = { k, i: c.i, n: ind.f.length === 1 ? h.head : `${ind.s ?? ind.h}: ${h.head}`, s: [h.sub, unit && unit !== '%' && unit !== '×' ? unit : ''].filter(Boolean).join(', '), tf, u: unit, lines: [{ n: h.head, r: bar ? 'bar' : 'line', v, ...(bar && below ? { by: 'zero' as const } : {}) }], ...(below || bar ? { guides: [0] } : {}), ...(at < n - 1 ? { to: chart.d[at] } : {}) } }
    if (panes.length < MOST_PANES) panes.push(p); else left.push(p.n);
  }
  if (!panes.length && !over.length) return { drawing: null }; return { drawing: { t, name: x.name, tf, d: chart.d, o: chart.o, h: chart.h, l: chart.l, c: chart.c, over, panes, ...(lv.length ? { levels: lv } : {}), ...(left.length ? { left } : {}) } };
}

/* ---- what they say ---- */
const B1 = (t: string) => `<b>${t}</b>`, dec = (t: string, id: boolean) => id ? t.replace(/[.,]/g, x => x === '.' ? ',' : '.') : t;
/** a figure as a sentence has it, in its unit */
export const told = (v: number, u: string, id: boolean): string => u === 'Rp' ? dec(price(v), id) : /^(days|brokers|lots|shares)$/.test(u) ? `${dec(num(v, 0), id)} ${id ? ({ days: 'hari', brokers: 'broker', lots: 'lot', shares: 'lembar' } as any)[u] : u}` : u === '' ? dec(num(v, Math.abs(v) >= 1000 ? 0 : Math.abs(v) >= 1 ? 1 : 2), id) : spoken(v, u, id);
const SIGNAL = /signal|^%?d$|ema$/i;
/** a figure by its name, as a line on a chart is called: without the timeframe, which stands beside it, and without what of the line the number tells */
export const plainOf = (c: Cond, ind: Read['ind']): string => { const t = bareOf(c, ind); return ind.g === 'Technical' && ind.f.find(f => f.kind === 'number')?.k === c.f ? t.replace(/^([^(]*?): [^(]*$/, '$1') : t };
/** its name without the candles it is read on, which stand beside it */
export const bareOf = (c: Cond, ind: Read['ind']): string => titleOf(c, ind, new Map()).replace(/ on (?:1D|15m|1h|4h|weekly|monthly)$/, '');
/** one figure in words: its value, and where it stands by the limits the indicator itself has (its guide lines, its signal line, its band). No figure is called good or bad */
export function says(S: Screener, r: Read | null, c: Cond, v: number | null, p: Pane | undefined, close: number | null, id: boolean): string {
  const ind = S.ind(c.i) as Read['ind'], n = plainOf(c, ind), f = ind.f.find(x => x.k === c.f)!, u = unitOf(ind, f, c.p), t = (a: string, b: string) => id ? a : b; if (v === null) return t(`${n} belum ada angkanya`, `${n} has no figure yet`);
  const last = (l: Line | undefined) => l?.v.findLast(y => y !== null) ?? null;
  if (p && r?.reg?.zone === 'overlay' && close !== null) {
    if (p.band) { const hi = last(p.lines[0]), lo = last(p.lines.at(-1)); if (hi !== null && lo !== null) return close > hi ? t(`harga ${B1('di atas')} ${n}`, `the price is ${B1('above')} the ${n}`) : close < lo ? t(`harga ${B1('di bawah')} ${n}`, `the price is ${B1('below')} the ${n}`) : t(`harga ${B1('di dalam')} ${n}`, `the price is ${B1('inside')} the ${n}`) }
    if (u === '%' && p.lines.filter(l => l.r !== 'marks').length === 1) return t(`harga ${B1(dec(`${num(Math.abs(v), 1)}%`, id))} ${v < 0 ? 'di bawah' : 'di atas'} ${n}`, `the price is ${B1(`${num(Math.abs(v), 1)}%`)} ${v < 0 ? 'below' : 'above'} the ${n}`) }
  if (r?.volume) return t(`volume ${B1(told(v, u, id))} rata-rata 20 ${c.tf === DAY ? 'hari' : 'candle'} sebelumnya`, `volume ${B1(told(v, u, id))} the average of the 20 ${c.tf === DAY ? 'days' : 'candles'} before`);
  const g = p?.guides ?? [], sig = p?.lines.find((l, k) => k > 0 && l.r === 'line' && SIGNAL.test(l.n)), s = last(sig), m = last(p?.lines[0]), side = (a: number, b: number) => a > b ? t('di atas', 'above') : a < b ? t('di bawah', 'below') : t('tepat di', 'right at'), head = `${n} ${B1(told(v, u, id))}`, w = (x: number) => dec(num(x, Number.isInteger(x) ? 0 : 1), id).replace('-', '−');
  if (g.length === 2 && f.k === 'n1') return `${head}, ${v < g[0] ? t(`di bawah ${w(g[0])}`, `below ${w(g[0])}`) : v > g[1] ? t(`di atas ${w(g[1])}`, `above ${w(g[1])}`) : t(`di antara ${w(g[0])} dan ${w(g[1])}`, `between ${w(g[0])} and ${w(g[1])}`)}`;
  if (s !== null && m !== null) return `${head}, ${side(m, s)} ${t('garis sinyalnya', 'its signal line')}`; return head;
}
/** "Di candle 1 jam": every answer of one stock says which candles its figures are of */
export const onCandles = (tf: string, id: boolean): string => id ? `di candle ${CANDLES[tf].id}` : `on ${CANDLES[tf].en} candles`;
