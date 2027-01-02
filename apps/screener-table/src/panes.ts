/* One stock's figures drawn (UD1014; the user 2026-12-29: "Jadi di atasnya itu adalah chart, candle saja. Kemudian di bawahnya ya panel, maksimal 3 panel deh dalam satu jawaban. Ditambah chart jadi 4."): its candles, on them what is read
   on the price (averages, bands, a Supertrend), and under them at most three panes. No indicator has a drawing of its own here: what its lines are, which are bars, where its limits lie and whether it stands on the price is the Terminal's
   registry's to say, so an indicator that is added there is drawn without a line written for it. A figure that is no indicator of the registry (a distance from the high, the broker figures) is the one line or the bars of its own series, the
   same series the table is made of (calc.ts).

   Every value is worked out from the candles shown, on the timeframe asked. Daily, weekly and monthly ones are on the disk; shorter ones, and what the brokers did on each day, are the stock's own files (one.ts). */
import IND from '../../edge-bff/terminal/src/data/indRegistry.json' with { type: 'json' };
import FLOW from '../../edge-bff/terminal/src/data/flowRegistry.json' with { type: 'json' };
import { BY_ID, calculate, readsTimeframes, resolveParams } from '../../edge-bff/backtest/src/core/registry.ts';
import type { TickerBars } from '../../edge-bff/screener/src/core/metrics.ts';
import { num } from '../../edge-bff/shared/fmt.ts';
import { rupiah, spoken } from '../../edge-bff/ai_screener/src/table-words.ts';
import { oneBroker, onFrame, reader, type Bound, type SeriesDef } from './calc.ts';
import { bindAll, ownReach, ownRef } from '../../edge-bff/shared/own-bar.ts';
import { listed } from './own.ts';
import { CANDLES, chartOf, levelsOf, oneOf, type Level } from './facts.ts';
import { exactly } from './exact.ts';
import { longer } from './history.ts';
import { DAY, unitOf, type Ind } from './keys.ts';
import type { Traded } from './one.ts';
import { INDEX } from './prices.ts';
import { scaleOf, type Cond, type Screener } from './screen.ts';
import { allSeries, defOf, seriesAt } from './series-at.ts';
import { drawnAs } from './states.ts';
import { LONG } from './sums.ts';
import { headOf, titleOf } from './words.ts';

/** panes under the candles; figures one chart is told with: more are a table's; candles of a day its broker figures reach back over. Of what brokers, foreigners and trades did one pane at most (the user 2026-12-31: "maksimal satu saja. Lebih dari satu, sudah pakai table") */
export const FLOW_PANES = 1, MOST_PANES = 3, MOST_DRAWN = 6, DAYS_BACK = 125;
/** a line: how it is drawn, and its values on the candles shown. `by`: green and red by the side of the candle, of nothing, or of the price it stands on; `up`: of marks, which way they point */
export interface Line { n: string; r: 'line' | 'bar' | 'dots' | 'marks'; v: (number | null)[]; by?: 'candle' | 'zero' | 'price'; up?: 0 | 1 }
export interface Pane { /** which of the figures asked it is: its chip has the same colour */ k: number; /** the indicator */ i: string; n: string; s: string; tf: string; u: string; lines: Line[]; guides?: number[]; /** the first and the last line hold a band */ band?: 1; /** the last day it has a figure of, where that is before the candles' */ to?: string }
/** days brought out on the chart (remarks.ts): `n`, the number it carries; `key`, the row of the answer's table it is */
export interface Mark { n: number; key: string; from: string; to: string }
export interface Drawing { /** the days marked, and where they were asked for the remark of each, as HTML */ marks?: Mark[]; remarks?: { id: string[]; en: string[] }; t: string; name: string; tf: string; d: string[]; o: number[]; h: number[]; l: number[]; c: number[]; over: Pane[]; panes: Pane[]; levels?: Level[]; /** figures told and not drawn, for a chart takes three panes */ left?: string[]; /** those with no figure on any candle shown */ blank?: string[] }

type Out = { k: string; label: string; r: string; vis: boolean; marker?: { shape?: string; position?: string } };
type Entry = { id: string; key: string; name: string; short: string; zone: 'overlay' | 'panel' | 'volume'; outs: Out[]; guides: number[]; fill: string | null; params: { k: string; def: unknown }[] };
const REG = new Map((IND as unknown as Entry[]).map(r => [r.id, r])), FLOWS = new Map([...(FLOW as any).indicators, ...listed.values()].map((r: any) => [r.id, r])) as Map<string, any>;
/** the series a condition reads on the days' candles, where it is one a chart can be read by; none of a pattern, of several timeframes at once or of what a figure is against its past */
export function seriesOf(S: Screener, c: Cond): SeriesDef | null { if (S.parted(c)) return null; const i = S.ind(c.i), own = i.f.some(f => f.k === c.f) ? seriesAt(c, S) : undefined, def = own && c.x ? exactly(i, c.p, c.x, p => seriesAt({ ...c, p }, S)) : own; return def && def.kind !== 'past' && (def.group === 'tech' || def.group === 'flow' || def.group === 'trade') ? def : null }
const walk = (o: any, see: (x: any) => void): void => { if (!o || typeof o !== 'object') return; if (o.kind) see(o); Object.values(o).forEach(x => walk(x, see)) };
export interface Read { c: Cond; ind: Ind & { h: string; s?: string; f: any[] }; def: SeriesDef; /** the registry's indicator it is a figure of */ reg?: Entry; params?: Record<string, unknown>; /** which of its outputs the figure is read from: some are not drawn in the Terminal, a last peak for example */ output?: string; volume?: number; /** by whose clients, or of several brokers as one: the files of a stock have it not in one series, the sums of net buying have it by the day, as the answer beside the chart does (ERRORS M1953) */ sums?: true }

/** how a figure can be drawn, or null: what is one number of today (a market cap), of a stretch between two days, of several timeframes at once, or of another page has no days to draw */
export function drawable(S: Screener, c: Cond): Read | null {
  const ind = S.ind(c.i) as Read['ind'], daily = c.tf === DAY; if (c.with || c.dates || c.sh || c.place || c.past) return null; const sums = S.parted(c) || !!c.br?.includes('+'); if (sums && !(daily && S.bars && S.summed(c))) return null; const own = c.as && seriesOf(S, c), def = c.as ? own && drawnAs(own, c.i, c.as) : c.x ? seriesOf(S, c) : defOf(S.baseKey(c)); if (!def || def.kind !== 'num' && def.kind !== 'line' || def.group === 'mtf') return null;
  if (def.group !== 'tech') return sums ? { c, ind, def, sums } : daily && S.one ? { c, ind, def } : null; if (!daily && c.i in allSeries().day) return null; let reg: Entry | undefined, params: Record<string, unknown> | undefined, output = '', volume = 0, index = false; const frame = framed(S, def, c.tf); if (!frame) return null;
  walk(def.kind === 'line' ? [frame.lhs, frame.rhs] : frame.ref, x => { if (x.kind === 'indicator' && !reg) { reg = REG.get(x.indicator); params = x.params ?? {}; output = x.output } if (x.kind === 'price' && x.field === 'volume') volume ||= 20; if (x.fn === 'vs_index') index = true });
  if (index && !daily && !(c.tf in LONG)) return null; if (reg && readsTimeframes(reg.key, params as any).length) return null; if (!(c.tf in LONG) && !daily && !S.one) return null; if (daily || c.tf in LONG ? !S.bars : !S.frames[c.tf]) return null;
  return { c, ind, def, ...(reg ? { reg, params, output } : volume ? { volume } : {}) };
}
/** the series on the candles of a timeframe: a figure scaled to a year takes the candles a year of it has (calc.ts); undefined where it is not read on them */
export function framed(S: Screener, def: SeriesDef, tf: string): SeriesDef | undefined { const f = tf in LONG ? { through: '', per_year: LONG[tf].per_year, window: Infinity } : S.frames[tf]; return tf === DAY ? def : f && onFrame([def], allSeries().day, tf, f)[0] }
/** the timeframe one chart of these figures is on; null where they are of more than one */
export const frameOf = (cs: readonly Cond[]): string | null => { const tfs = new Set(cs.map(c => c.tf)); return tfs.size === 1 ? [...tfs][0] : null };

const six = (x: unknown): number | null => typeof x === 'number' && Number.isFinite(x) ? Number(x.toPrecision(6)) : null;
/** the settings a reader needs that the name does not say: the lengths of an indicator that has none of its own to choose */
const lengths = (r: Entry, p: Record<string, unknown>): string => { const hidden = r.params.some(q => q.k === 'bb_mult'), xs = r.params.filter(q => /length$/.test(q.k) && !(hidden && q.k === 'ma_length')).map(q => p[q.k] ?? q.def); return xs.length && xs.length < 4 ? xs.join(', ') : '' };
/** the series of a figure on candles that are not the table's: bound as the table's are, read on every one of them */
export function boundOn(S: Screener, def: SeriesDef, tf: string, x: Traded | null): Bound | null {
  const on = [framed(S, def, tf)].filter(d => !!d), idx = S.bars!.bars(INDEX), trade = x?.trade?.dates.length ? x.trade : null, d = x?.rows.dates;
  return bindAll(on, { capBudgetMs: 1e9, withinMax: 130, index: tf in LONG ? longer(idx, LONG[tf].every) : idx, brokerClasses: S.classes(), ...(d ? { flow: { sessions: d.length, first: d[0], last: d.at(-1), complete: true, classification: true, tradeFlow: !!trade, ...(trade ? { trade: { sessions: trade.dates.length, first: trade.dates[0], last: trade.dates.at(-1) } } : {}) } } : {}) } as any).bound[0] ?? null;
}
/** the days a broker figure looks back over: before so many of them there is no whole figure */
export const depth = (def: SeriesDef): number => { const own = ownRef(def); if (own) return ownReach(own); let n = 0; walk(def.kind === 'line' ? [def.lhs, def.rhs] : { kind: '', ...def.ref }, x => Object.values(x.params ?? {}).forEach(v => { if (typeof v === 'number' && Number.isInteger(v) && v > n && v <= 250) n = v })); return n };

/** what it takes to draw them: the stock's candles of their timeframe, and its broker files where one of them is read from those */
export async function fetchFor(S: Screener, t: string, rs: readonly Read[], tf: string, back = DAYS_BACK): Promise<{ bars: TickerBars; traded: Traded | null }> {
  const flow = rs.filter(r => r.def.group !== 'tech' && !r.sums), day = S.bars!.bars(t, undefined, true), short = tf !== DAY && !(tf in LONG);
  const [bars, traded] = await Promise.all([short ? S.one!.candles(t, tf, S.frames[tf].window) : tf === DAY ? day : longer(day, LONG[tf].every), flow.length ? S.one!.brokers(t, back + Math.max(...flow.map(r => depth(r.def))) + 1, flow.some(r => r.def.group === 'trade')) : null]); return { bars, traded };
}

/** the series of a figure on every candle, by the reader the table's figures are read with; of a line its two sides */
function readerOf(S: Screener, r: Read, tf: string, bars: TickerBars, traded: Traded | null): { num?: ArrayLike<unknown>; sides?: [ArrayLike<unknown>, ArrayLike<unknown>] } {
  if (r.sums) { const m = S.sumsByDay(r.c), k = S.at(bars.ticker); return { num: bars.dates.map(d => m.of(k, d)) } }
  const b = boundOn(S, r.def, tf, traded); if (!b) return {}; const flow = r.def.group !== 'tech', R = traded?.rows, T = traded?.trade, rows = flow && R ? r.c.br ? oneBroker(R as any, r.c.br) : R as any : undefined;
  const rd = reader({ bars, rows: () => rows, flow: { first: R?.dates[0] ?? null, last: R?.dates.at(-1) ?? null, classification: S.classes(), ...(T?.dates.length ? { trade: () => T, tradeWindow: { first: T.dates[0], last: T.dates.at(-1) } } : {}) } as any }, () => rows, false); return b.num ? { num: rd.full(b.num) as any } : b.above && 'r' in b.above[0] && 'r' in b.above[1] ? { sides: [rd.full((b.above[0] as any).r) as any, rd.full((b.above[1] as any).r) as any] } : {};
}
/** the days a broker figure is whole from: before the files read reach far enough back it is of fewer days than it says */
const wholeFrom = (r: Read, traded: Traded | null): string => { if (r.def.group === 'tech' || r.sums) return ''; const D = r.def.group === 'trade' ? traded?.trade?.dates : traded?.rows.dates; return D?.[Math.min(D.length - 1, depth(r.def))] ?? '9' };
/** a number of one stock on every candle there is, in its own unit; null where it is no series of a chart */
export async function valuesOf(S: Screener, t: string, c: Cond): Promise<{ d: readonly string[]; v: (number | null)[] } | null> {
  const r = drawable(S, c); if (!r || r.def.kind !== 'num') return null; const { bars, traded } = await fetchFor(S, t, [r], c.tf, 250 /* a year: the days picked may lie further back than a card's chart */), num = readerOf(S, r, c.tf, bars, traded).num; if (!num) return null; const scale = scaleOf(unitOf(r.ind, r.ind.f.find(f => f.k === c.f)!, c.p)), first = wholeFrom(r, traded);
  return { d: bars.dates, v: bars.dates.map((d, k) => { const y = num[k]; return typeof y === 'number' && Number.isFinite(y) && d >= first ? y / scale : null }) };
}

/** The chart of these figures, or why there is none. `levels`: with its support and resistance on the candles */
export function draw(S: Screener, t: string, rs: readonly Read[], tf: string, bars: TickerBars, traded: Traded | null, levels = false, /** a day it has to reach back to */ since?: string): { drawing: Drawing | null; bare?: string } {
  const x = oneOf(S, t), lv = levels ? levelsOf(S, x, tf).filter(l => l.k === 'res' || l.k === 'sup') : [], { chart, bare } = chartOf(S, x, lv.map(l => [l.v, l.k === 'res' ? 'h' : 'l'] as const), tf, bars, since); if (!chart) return { drawing: null, bare };
  const N = bars.dates.length, n = chart.d.length, from = N - n, B = bars.bars as any, cut = (xs: ArrayLike<unknown> | undefined, scale = 1): (number | null)[] => Array.from({ length: n }, (_, k) => { const y = xs?.[from + k]; return typeof y === 'number' ? six(y / scale) : null }), over: Pane[] = [], panes: Pane[] = [], left: string[] = [], blank: string[] = [], had = new Set<string>(), flows = new Set<Pane>();
  const own = (r: Read) => readerOf(S, r, tf, bars, traded);
  for (const r of rs) {
    const { c, ind, def, reg } = r, h = headOf(c, ind), one = plainOf(c, ind, true), id = reg ? `${reg.id} ${JSON.stringify(r.params)}${reg.outs.some(o => o.k === r.output && o.vis) ? '' : r.output}` : r.volume ? 'volume' : S.baseKey(c) + c.br + (r.sums ? JSON.stringify(c.p) : ''); if (had.has(id)) continue; had.add(id); let p: Pane; const k = Number(c.id.slice(1)) - 1 || 0;
    if (reg?.zone === 'volume' || r.volume) { const w = Number((r.params as any)?.length ?? r.volume ?? 20), ema = reg?.id === 'I36', V = B.V as (number | null)[], avg = calculate(BY_ID[ema ? 'I36' : 'I35'], B, resolveParams(BY_ID[ema ? 'I36' : 'I35'], { length: w }) as any) as any;
      p = { k, i: c.i, n: 'Volume', s: `shares, with its ${w}-${tf === DAY ? 'day' : 'candle'} average`, tf, u: '', lines: [{ n: 'Volume', r: 'bar', by: 'candle', v: cut(V) }, { n: `Average ${w}`, r: 'line', v: cut(Object.values(avg)[0] as any) }], guides: [0] } }
    else if (reg) { const E = BY_ID[reg.id], ps = resolveParams(E, r.params ?? {}) as any, out = calculate(E, B, ps) as any, on = reg.zone === 'overlay';
      const hidden = !reg.outs.some(o => o.k === r.output && o.vis), alone = hidden && !on /* on a scale of its own */, lines = reg.outs.filter(o => o.k === r.output && hidden || o.vis && o.r !== 'state' && !alone).map((o): Line => { const v = cut(out[o.k]); if (on) v.forEach((y, j) => { if (y !== null && y <= 0) v[j] = null }) /* no price is there (screen.ts isFar) */; return o.r === 'marker' && o.vis ? { n: o.label, r: 'marks', v, up: /down|top|above/i.test(`${o.marker?.shape ?? ''} ${o.marker?.shape ? '' : o.marker?.position ?? ''}`) ? 0 : 1 } : { n: o.label, r: o.r === 'histogram' ? 'bar' : o.r === 'dots' ? 'dots' : 'line', v, ...(o.r === 'segmented_line' || o.r === 'dots' && on ? { by: 'price' as const } : o.r === 'histogram' || o.r === 'dots' ? { by: 'zero' as const } : {}) } }).filter(l => l.v.some(y => y !== null));
      // an average that is no output of the indicator, but what the filter sets it against: the EMA 20 of an OBV
      const mean = def.kind === 'line' && (def.rhs as any)?.kind === 'transform' ? own(r).sides?.[1] : undefined; if (mean) lines.push({ n: `${(def.rhs as any).args?.ma ?? 'Average'} ${(def.rhs as any).args?.length ?? ''}`.trim(), r: 'line', v: cut(mean) });
      if (!lines.length) { blank.push(one); continue } // a line that never moves is a limit of the pane, drawn as one: the 60 and -60 of a wave
      const still = (l: Line) => { const y = l.v.filter(z => z !== null); return l.r === 'line' && !l.by && y.length > 1 && y.every(z => z === y[0]) }, limits = on ? [] : lines.filter((l, j) => j && still(l)).map(l => l.v.findLast(y => y !== null)!), moving = on ? lines : lines.filter((l, j) => !j || !still(l)), s = [h.sub, /\d/.test(h.head + h.sub) ? '' : lengths(reg, ps)].filter(Boolean).join(', '); p = { k, i: c.i, n: alone && ind.f.length > 1 ? `${ind.s ?? ind.h}: ${h.head}` : ind.f.length === 1 ? h.head : `${ind.s ?? ind.h}${/ (\d+)$/.exec(h.head)?.[0] ?? ''}`, s, tf, u: on ? 'Rp' : unitOf(ind, ind.f.find(f => f.k === c.f)!, c.p), lines: moving, ...(limits.length || reg.guides.length && !on && !alone ? { guides: [...new Set([...(alone ? [] : reg.guides), ...limits])].sort((a, b) => a - b) } : lines.some(l => l.r === 'bar') ? { guides: [0] } : {}), ...(reg.fill && lines.length > 2 ? { band: 1 as const } : {}) }; if (on) { over.push(p); continue } }
    else { // the one series of the figure, on every candle
      const flow = def.group !== 'tech', mine = own(r), price0 = mine.sides && (def.lhs as any)?.field === 'close', all = mine.num ?? (price0 ? mine.sides![1] : undefined); if (!all) { blank.push(one); continue } const R = traded?.rows, T = traded?.trade, unit = unitOf(ind, ind.f.find(f => f.k === c.f)!, c.p), v = cut(all, price0 ? 1 : scaleOf(unit));
      // before the files read reach far enough back a figure is of fewer days than it says
      if (flow) { const D = def.group === 'trade' ? T?.dates : R?.dates, first = wholeFrom(r, traded); if (R && D !== undefined && D[0] > bars.dates[0]) chart.d.forEach((d, k) => { if (d < first) v[k] = null }) } if (!v.some(y => y !== null)) { blank.push(one); continue }
      if (price0) { over.push({ k, i: c.i, n: ind.s ?? ind.h, s: h.sub, tf, u: 'Rp', lines: [{ n: ind.s ?? ind.h, r: 'line', v }] }); continue }
      const below = v.some(y => y !== null && y < 0), kind = flow ? FLOWS.get(c.i)?.params.find((q: any) => q.key === 'plot')?.default : 'line', bar = flow && kind !== 'line' && (below || unit.startsWith('Rp') || unit === 'days'); const at = v.findLastIndex(y => y !== null);
      p = { k, i: c.i, n: ind.f.length === 1 ? h.head : `${ind.s ?? ind.h}: ${h.head}`, s: [h.sub, unit && unit !== '%' && unit !== '×' ? unit : ''].filter(Boolean).join(', '), tf, u: unit, lines: [{ n: h.head, r: bar ? 'bar' : 'line', v, ...(bar && below ? { by: 'zero' as const } : {}) }], ...(below || bar ? { guides: [0] } : {}), ...(at < n - 1 ? { to: chart.d[at] } : {}) } }
    if (panes.length < MOST_PANES && (def.group === 'tech' || panes.filter(y => flows.has(y)).length < FLOW_PANES)) { panes.push(p); if (def.group !== 'tech') flows.add(p) } else left.push(one);
  }
  if (!panes.length && !over.length) return { drawing: null }; return { drawing: { t, name: x.name, tf, d: chart.d, o: chart.o, h: chart.h, l: chart.l, c: chart.c, over, panes, ...(lv.length ? { levels: lv } : {}), ...(left.length ? { left } : {}), ...(blank.length ? { blank } : {}) } };
}

/* ---- what they say ---- */
const B1 = (t: string) => `<b>${t}</b>`, dec = (t: string, id: boolean) => id ? t.replace(/[.,]/g, x => x === '.' ? ',' : '.') : t;
/** "33,5 juta lembar" */
const shares = (x: number, id: boolean): string => { const [k, w] = Math.abs(x) >= 1e9 ? [1e9, ['miliar', 'billion']] : Math.abs(x) >= 1e6 ? [1e6, ['juta', 'million']] : [1, ['', '']] as [number, string[]], y = x / k; return `${dec(num(y, k === 1 || Math.abs(y) >= 100 ? 0 : 1), id)} ${w[id ? 0 : 1]}`.trim() + (id ? ' lembar' : ' shares') };
/** a figure as a sentence has it, in its unit */
export const told = (v: number, u: string, id: boolean): string => u === 'Rp' ? dec(rupiah(v), id) : u === 'shares' && Math.abs(v) >= 1e6 ? shares(v, id) : !u && Math.abs(v) >= 1e6 ? shares(v, id).replace(/ (?:lembar|shares)$/, '') : /^(days|brokers|lots|shares)$/.test(u) ? `${dec(num(v, 0), id)} ${id ? ({ days: 'hari', brokers: 'broker', lots: 'lot', shares: 'lembar' } as any)[u] : u}` : u === '' || u === '×' && Math.abs(v) < 1 ? dec(num(v, Math.abs(v) >= 1000 ? 0 : Math.abs(v) >= 1 ? 1 : 2), id) + u : spoken(v, u, id);
const SIGNAL = /signal|^%?d$|ema$/i;
/** which line a distance is to, in a word: "resistance", "bottom", "low 1"; '' where it is the indicator's own */
const lineOf = (l: string): string => (/^Distance(?:, | to )(.+)$/.exec(l)?.[1] ?? '').replace(/^resist\.$/, 'resistance').replace(/^(upper|lower)$/, '$1 band');
/** a figure by its name, as a line on a chart is called: without the timeframe, which stands beside it, and without what of the line the number tells */
export const plainOf = (c: Cond, ind: Read['ind'], /** beside its picture, where a band is one thing */ drawn = false): string => { const f = ind.f.find(x => x.k === c.f); if (f?.kind === 'line') { const h = headOf(c, ind).sub; return `${ind.s ?? ind.h}${h ? ` (${h})` : ''}` } const t = bareOf(c, ind), m = /^([^(]*?): ([^(]*?)(?: \((.*)\))?$/.exec(t); if (ind.g !== 'Technical' || !f || !m) return t; const [, name, l, set = ''] = m, whole = `${name}${set && ` (${set})`}` /* "4% below VWAP: Distance in % (This month)" (ERRORS M1685) */, line = lineOf(f.l), says1 = (x: string) => x.toLowerCase().includes((ind.s ?? ind.h).toLowerCase());
  // which of its lines it is stays in the name: "4% under Support & resistance" was under the resistance, and "Aroon 0" its Up line (ERRORS M1680)
  if (f.l === 'Distance in %' || drawn && /^(?:Position in band|Average volume)$/.test(f.l)) return whole; if (line) return / \d+$/.test(name) || /\d/.test(line) || !new RegExp(line.replace(/ \d+$/, '').slice(0, 5), 'i').test(name) || set ? `${line} (${name}${set && `, ${set}`})` : line; return says1(f.l) ? f.l : t };
/** its name without the candles it is read on, which stand beside it */
export const bareOf = (c: Cond, ind: Read['ind']): string => titleOf(c, ind, new Map()).replace(/ on (?:1D|15m|1h|4h|weekly|monthly)$/, '');
/** one figure in words: its value, and where it stands by the limits the indicator itself has (its guide lines, its signal line, its band). No figure is called good or bad */
export function says(S: Screener, r: Read | null, c: Cond, v: number | null, p: Pane | undefined, close: number | null, id: boolean): string {
  const ind = S.ind(c.i) as Read['ind'], n = plainOf(c, ind, !!p), f = ind.f.find(x => x.k === c.f)!, u = unitOf(ind, f, c.p), t = (a: string, b: string) => id ? a : b; if (v === null) return t(`${n} belum ada angkanya`, `${n} has no figure yet`);
  const last = (l: Line | undefined) => l?.v.findLast(y => y !== null) ?? null;
  // one line against another: on which side of it, and how far where that is a percent of the price
  if (f.kind === 'line') { const at = v >= 0 ? t('di atas', 'above') : t('di bawah', 'below'), far = r?.def.pct ? `${B1(dec(`${num(Math.abs(v), 1)}%`, id))} ${at}` : B1(at), m = r?.def.rhs?.kind === 'transform' ? `${r.def.rhs.args?.ma} ${r.def.rhs.args?.length}` : ''; return f.a === 'Price' ? t(`harga ${far} ${n}`, `the price is ${far} the ${n}`) : `${n} ${id ? '' : 'is '}${far} ${m ? id ? `${m}-nya` : `its ${m}` : f.b}` }
  // how far the price is from a line, with or without its picture
  if (u === '%' && ind.g === 'Technical' && /^Distance (?:in|to) |^Distance, /.test(f.l)) return t(`harga ${B1(dec(`${num(Math.abs(v), 1)}%`, id))} ${v < 0 ? 'di bawah' : 'di atas'} ${n}`, `the price is ${B1(`${num(Math.abs(v), 1)}%`)} ${v < 0 ? 'below' : 'above'} the ${n}`);
  if (p && r?.reg?.zone === 'overlay' && close !== null) {
    if (p.band) { const hi = last(p.lines[0]), lo = last(p.lines.at(-1)); if (hi !== null && lo !== null) return close > hi ? t(`harga ${B1('di atas')} ${n}`, `the price is ${B1('above')} the ${n}`) : close < lo ? t(`harga ${B1('di bawah')} ${n}`, `the price is ${B1('below')} the ${n}`) : t(`harga ${B1('di dalam')} ${n}`, `the price is ${B1('inside')} the ${n}`) }
    if (u === '%' && p.lines.filter(l => l.r !== 'marks').length === 1) return t(`harga ${B1(dec(`${num(Math.abs(v), 1)}%`, id))} ${v < 0 ? 'di bawah' : 'di atas'} ${n}`, `the price is ${B1(`${num(Math.abs(v), 1)}%`)} ${v < 0 ? 'below' : 'above'} the ${n}`) }
  // the volume of the day beside its average, which is all the filter's own number tells
  if (r?.reg?.zone === 'volume' && p) { const now = last(p.lines[0]), mean = last(p.lines[1]); if (now !== null && mean) return t(`volume ${B1(shares(now, true))}, ${told(now / mean, '×', true)} ${p.lines[1].n.replace('Average', 'rata-rata')} ${c.tf === DAY ? 'hari' : 'candle'} (${shares(mean, true)})`, `volume ${B1(shares(now, false))}, ${told(now / mean, '×', false)} its ${p.lines[1].n.replace(/^Average (\d+)$/, `$1-${c.tf === DAY ? 'day' : 'candle'} average`)} (${shares(mean, false)})`) }
  if (r?.volume) return t(`volume ${B1(told(v, u, id))} rata-rata 20 ${c.tf === DAY ? 'hari' : 'candle'} sebelumnya`, `volume ${B1(told(v, u, id))} the average of the 20 ${c.tf === DAY ? 'days' : 'candles'} before`);
  const g = p?.guides ?? [], sig = p?.lines.find((l, k) => k > 0 && l.r === 'line' && SIGNAL.test(l.n)), s = last(sig), m = last(p?.lines[0]), side = (a: number, b: number) => a > b ? t('di atas', 'above') : a < b ? t('di bawah', 'below') : t('tepat di', 'right at'), head = `${n} ${B1(told(v, u, id))}`, w = (x: number) => dec(num(x, Number.isInteger(x) ? 0 : 1), id).replace('-', '−');
  if (g.length === 2 && f.k === 'n1') return `${head}, ${v < g[0] ? t(`di bawah ${w(g[0])}`, `below ${w(g[0])}`) : v > g[1] ? t(`di atas ${w(g[1])}`, `above ${w(g[1])}`) : t(`di antara ${w(g[0])} dan ${w(g[1])}`, `between ${w(g[0])} and ${w(g[1])}`)}`;
  if (s !== null && m !== null) return `${head}, ${side(m, s)} ${t('garis sinyalnya', 'its signal line')}`; return head;
}
/** "Di candle 1 jam": every answer of one stock says which candles its figures are of */
export const onCandles = (tf: string, id: boolean): string => id ? `di candle ${CANDLES[tf].id}` : `on ${CANDLES[tf].en} candles`;
