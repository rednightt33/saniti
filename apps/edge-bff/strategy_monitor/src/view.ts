/* From the engine's answer to what the chart draws (chart.ts View): the candles laid on a grid of 5 minutes, each condition's pane over
   them, the marks, the standby and the levels of a setup now or of a trade. */
import { num } from '../../shared/fmt.ts';
import { INK, STEP, type Bars, type Level, type Mark, type Pane, type View } from './chart.ts';
import { ENDS } from './model.ts';
import type { BarsAnswer, ChartAnswer, Facts, Forming, Nn, PaneAnswer, Row, Trade } from './types.ts';

const RED = 'var(--red-600, var(--red))', GRN = 'var(--green-600, var(--green))', GREY = '#6b6b6b';
/** the lines of moving averages, told apart: the first, the second, ... */
export const LINES = ['var(--amber-500, #f5a623)', '#8b5cf6', '#0ea5a4', '#db2777', '#64748b'];
/** the candles on the grid and, for each candle sent, its place there */
export interface Grid { bars: Bars; at: Int32Array; closed: number }
export function grid(a: BarsAnswer, forming: Forming | null): Grid {
  const at = new Int32Array(a.n); let gap = 0, s = 0; for (let i = 0; i < a.n; i++) { while (s < a.skip.length && a.skip[s][0] === i) gap += a.skip[s++][1]; at[i] = i + gap }
  const closed = a.n ? at[a.n - 1] : -1, f = forming ? (forming.t - a.t0) / STEP : -1, n = f > closed && f - closed < 300 ? f + 1 : closed + 1, b: Bars = { t: Array.from({ length: n }, (_, i) => a.t0 + i * STEP), o: Array(n), h: Array(n), l: Array(n), c: Array(n), none: new Uint8Array(n).fill(1) };
  for (let i = 0; i < a.n; i++) { const k = at[i]; b.o[k] = a.o[i]; b.h[k] = a.h[i]; b.l[k] = a.l[i]; b.c[k] = a.c[i]; b.none[k] = 0 }
  if (n - 1 > closed && forming) { b.o[n - 1] = forming.o; b.h[n - 1] = forming.h; b.l[n - 1] = forming.l; b.c[n - 1] = forming.c; b.none[n - 1] = 0 }
  for (let i = 1; i < n; i++) if (b.none[i]) b.o[i] = b.h[i] = b.l[i] = b.c[i] = b.c[i - 1];
  return { bars: b, at, closed };
}
/** a pane's reading at a place on the grid: its own candle there, once closed */
function pane(p: PaneAnswer, g: Grid): Pane {
  const n = g.bars.t.length, t0 = g.bars.t[0], own = new Int32Array(n).fill(-1), on = new Uint8Array(n), k = p.tf_s / STEP;
  if (k === 1 && !p.t.length) for (let i = 0; i < p.v.length; i++) own[g.at[i]] = i; else p.t.forEach((t, i) => { const a = (t - t0) / STEP; for (let q = Math.max(0, a); q < Math.min(n, a + k); q++) own[q] = i });
  for (const [a, z] of p.met) for (let q = Math.max(0, (a - t0) / STEP); q < Math.min(n, (z - t0) / STEP); q++) on[q] = 1;
  const of = (s: Nn[] | null) => (i: number): Nn => { const j = own[i] ?? -1; return j < 0 || !s ? null : s[j] }, hot = (i: number) => { const j = own[i] ?? -1; return j >= 0 && p.hot?.[j] === 1 };
  return { k: 'p' + p.n, n: p.active ? '' : String(p.n), ...(p.active ? { dot: p.on === true } : {}), name: p.name, short: '', at: of(p.v), now: p.now, fmt: v => num(v, p.decimals), met: i => on[i] === 1, ...(p.ref === null ? {} : { ref: { v: p.ref, c: 'var(--green)', below: p.below } }),
    series: p.kind === 'dots' ? [{ t: 'line', v: of(p.band), c: () => 'var(--green)', w: 1.4 }, { t: 'dots', v: of(p.v), c: i => hot(i) ? 'var(--red)' : 'var(--blue)', every: k }] : [{ t: 'line', v: of(p.v), c: () => 'var(--blue)' }] };
}
/** `f`: where the conditions were met, of the setup now or of the trade */
function base(id: string, label: string, dec: number, g: Grid, a: ChartAnswer, f: Facts): View {
  const t0 = g.bars.t[0], ix = (t: number) => (t - t0) / STEP, of = (p: PaneAnswer) => p.short ?? p.name.split(' · ')[0], panes = a.panes.map(p => ({ ...pane(p, g), short: a.panes.some(q => q !== p && of(q) === of(p) && q.tf_s !== p.tf_s) ? `${of(p)} ${p.name.split(' · ')[1]}` : of(p) })), i = g.bars.t.length - 1, marks: Mark[] = [];
  for (const m of f.marks) { const k = m.pane === null ? -1 : a.panes.findIndex(p => p.n === m.pane); if (m.pane !== null && k < 0) continue; marks.push({ i: ix(m.t) + (k < 0 ? 0 : a.panes[k].tf_s / STEP / 2 - (a.panes[k].tf_s === STEP ? .5 : 0)), n: String(m.n), pane: k, v: m.v, ...(m.below ? { below: true } : {}) }) }
  const lines = a.lines.map((l, n) => { const at = new Map(l.t.map((t, k) => [t, l.v[k]])); let last: Nn = null; const v = g.bars.t.map(t => { const h = t - t % l.tf_s; if (at.has(h)) last = at.get(h)!; return last }); return { k: 'line' + n, c: LINES[n % LINES.length], v: (k: number) => v[k] ?? null } });
  const from = f.from === null ? null : Math.max(0, ix(f.from)), a0 = from === null ? i - 230 : Math.min(Math.max(from - 30, i - 190), i - 130);
  return { id, label, bars: g.bars, now: i, dec, home: [a0, i + (i - a0) * .3], from, to: f.to === null ? null : ix(f.to), levels: [], lines, seg: f.segs.filter(s => ix(s.b) >= 0).map(s => ({ k: 'swing', a: Math.max(0, ix(s.a)), b: ix(s.b), v: s.v, n: String(s.n) })), marks, panes, zone: null };
}
export function setupView(r: Row, symbol: string, dec: number, g: Grid, a: ChartAnswer): View {
  const V = base(`${r.ticker}|${r.setup}`, `${symbol}, ${r.tf ? r.tf : '5-minute'} candles, ${r.name}`, dec, g, a, a.facts), L: Level[] = a.levels.map(l => ({ k: 'c' + l.n, v: l.v, lab: l.active ? l.word : `${l.n} ${l.word}`, c: INK, dash: '4 3' })), p = r.plan;
  if (p) { L.push({ k: 'sl', v: p.stop, lab: r.signal ? 'Stop loss' : 'Stop', c: RED }); if (r.signal && p.target !== null) L.push({ k: 'tp', v: p.target, lab: 'Take profit', c: GRN }) }
  if (r.tf) { const k = ({ '5m': 1, '15m': 3, '1h': 12, '4h': 48, '1D': 288 } as Record<string, number>)[r.tf] ?? 12; V.home = [V.now - 96 * k, V.now + 26 * k] } else if (r.order === 'together') V.home = [V.now - 300, V.now + 90];
  V.levels = L; return V;
}
/** the levels of a trade as they stand in its chart, and as they would stand with others */
export function tradeView(t: Trade, symbol: string, name: string, dec: number, g: Grid, a: ChartAnswer): View {
  const V = base(`trade${t.id}`, `${symbol}, 5-minute candles, the ${name} trade`, dec, g, a, t.facts), t0 = g.bars.t[0], ix = (s: number) => (s - t0) / STEP, now = V.now;
  if (t.status === 'skipped' || t.entry_t === null || t.entry === null || t.stop === null) {
    const i = Math.min(now, ix(t.signal_t)), a0 = Math.max((V.from ?? i - 110) - 24, i - 110); V.home = [a0, i + 70]; V.end = Math.min(now, i);
    if (t.skipped_for === 'stop_too_far') V.levels = [{ k: 'sl', v: t.close * (1 - (t.side === 'long' ? 1 : -1) * t.dist_pct / 100), lab: 'Stop too far', c: GREY }]; return V;
  }
  const e0 = ix(t.entry_t), out = t.ended_t === null ? null : ix(t.ended_t) - 1, e = out ?? now, a0 = Math.max((V.from ?? e0 - 110) - 24, e0 - 110), pad = Math.max(30, (e - a0) * .3), at = (k: string, v: number, lab: string, c: string, dash?: string, grip?: Level['grip']): Level => ({ k, v, lab, c, from: e0, ...(dash ? { dash } : {}), ...(grip && out === null ? { grip } : {}) });
  V.panes = V.panes.map(p => p.dot === undefined ? p : { ...p, dot: true });         // each was active on the candle that bought
  V.home = [a0, e + pad]; V.end = e; V.zone = { e: e0, x: out ?? now + pad * .5, p: t.entry, sl: t.stop, tp: t.target };
  // one that was moved by hand: where the rule has it stays as a thin line (UD1179)
  const ruled = (v: number | null | undefined, now_: number | null, lab: string) => v === null || v === undefined || now_ !== null && num(v, dec) === num(now_, dec) ? [] : [at('r' + lab, v, lab, GREY, '1 4')];
  V.levels = [at('en', t.entry, 'Entry', INK), at('sl', t.stop, 'Stop loss', RED, undefined, 'stop'), ...(t.target === null ? [] : [at('tp', t.target, 'Take profit', GRN, undefined, 'target')]), ...ruled(t.rule?.stop, t.stop, 'Rule stop'), ...ruled(t.rule?.target, t.target, 'Rule target')];
  if (out === null) { if (t.emergency !== null) V.levels.push(at('em', t.emergency, 'Emergency stop', GREY, '2 3')) }
  else V.marks.push({ i: out, n: '×', pane: -1, v: g.bars.h[Math.round(out)] ?? t.exit!, text: t.ended_by ? ENDS[t.ended_by] : '', c: (t.result_pct ?? 0) > 0 ? '--green' : '--red' });
  return V;
}
