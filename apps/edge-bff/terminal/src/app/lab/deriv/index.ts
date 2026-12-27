/* EXEC-ASSET-DERIVATIVES (the user 2026-12-27; mockup v1, "Ok boleh"): what the registry form does not say of DV01-DV10: which lines a choice
   shows, how a figure is written, the words beside it, and where the figures come from (data/derivatives.ts). The formulas are
   formulas.ts. This module is the alias '@edge-lab-deriv' of the lab build only (vite.config.ts). */
import './deriv.css';
import { FORMS } from './formulas';
import ROWS from './registry.json';
import { contractOf } from '../../../data/derivatives';
import { numberFormat } from '../../../data/intlCache';
import { CONTRAST_GREY } from '../../../data/refLine';
import { codeText } from '../../../../../shared/instrument-code';
import { derivHooks, type DerivApi } from '../../derivHooks';

const whole = numberFormat('en-US');
const units: [number, string][] = [[1e12, 'T'], [1e9, 'B'], [1e6, 'M'], [1e3, 'K']];
const scaled = (a: number): [number, string] => { const u = units.find(([n]) => a >= (n === 1e3 ? 1e4 : n)); return u ? [a / u[0], u[1]] : [a, ''] };
const minus = (v: number) => v < 0 ? '−' : '', sign = (v: number) => v < 0 ? '−' : v > 0 ? '+' : '';
/** under a hundredth of a coin (one of BTC's quiet candles) two figures, never "0.00" */
const small = (n: number) => n < .01 ? String(+n.toPrecision(2)) : n.toFixed(2);
const amount = (v: number) => { const [n, u] = scaled(Math.abs(v)); return !v ? '0' : minus(v) + (u || n < 100 ? small(n) : whole.format(Math.round(n))) + u };
/** the axis keeps four figures: its column stays as narrow as every other indicator's */
const axis = (v: number) => { const [n, u] = scaled(Math.abs(v)); return !v ? '0' : minus(v) + (n >= 1000 ? whole.format(Math.round(n)) : n >= 10 ? n.toFixed(n >= 100 ? (u ? 1 : 0) : u ? 2 : 1) : small(n)) + u };

/** the lines each choice of Show draws (the first one: no such choice), the band beside them */
const LINES: Record<string, Record<string, string[]>> = {
  dv_cvd_futures:{ Cumulative:['cvd'], 'Per candle':['delta'] }, dv_cvd_spot:{ Cumulative:['cvd'], 'Per candle':['delta'] },
  dv_open_interest:{ Level:['oi'], 'Change %':['change'] }, dv_funding:{ 'Running rate':['rate'], 'Paid rate':['paid'] },
  dv_long_short:{ Ratio:['ls'], 'Long %':['ls'], 'Short %':['ls'] }, dv_liquidations:{ '':['short', 'long'] }, dv_short_interest:{ '':['short'] }, dv_ls_zscore:{ '':['z'] }, dv_ls_top:{ '':['all', 'top'] }, dv_oi_flow:{ '':['open_l', 'open_s', 'close_l', 'close_s', 'xl', 'xs', 'yl', 'ys'] },
};
interface Range { minValue: number; maxValue: number }
/** the figures of one candle alone: their bars stand on zero and take their colour from the sign. The others are levels */
const FLOW = new Set(['delta', 'change', 'rate', 'paid', 'long', 'z']), figureOf = (o: any): string => FORMS[o.k] ?? o.k;
const onZero = (key: string, o: any) => FLOW.has(figureOf(o)) || key === 'dv_liquidations' || key === 'dv_oi_flow';
/** the four parts of Open Interest Flow in the legend: a bar that stands on the shorts is drawn to the end of both, its figure is its own; the pale ones are read in a darker ink */
const OWN:Record<string, string> = { open_l:'xl', open_s:'xs', close_l:'yl', close_s:'ys' }, INKS:Record<string, string> = { xl:'var(--green)', xs:'var(--red)', yl:'#4fa396', ys:'#d9717c' };
/** bars green above the chosen line and grey at or below it (FL34's contrast): a level against any line, a signed figure against its average. Against a band or a percentile a signed
    figure keeps the colour of its sign, full outside and faint inside. A line is one colour, as the Flow indicators' (the user 2026-12-27: "saya suka deh bagian line chart
    yang saya screenshot ini. Terlihat rapi dan bagus": the ratio in one ink, no piece of it green or red) */
const against = (key: string, p: any, o: any) => o.r === 'histogram' && key !== 'dv_liquidations' && p.ref && p.ref !== 'Off' && (!FLOW.has(figureOf(o)) || p.ref === 'Average');
const linesOf = (key: string, p: any) => LINES[key][p?.show ?? ''] ?? Object.values(LINES[key])[0];
const words = (coin: string): Record<string, any> => {
  const unit = (p: any) => p.unit === 'USDT' ? 'USDT' : coin, titled = (name: string, by: Record<string, string>) => (p: any) => { const w = [by[p.show], p.unit && unit(p)].filter(Boolean); return name + (w.length ? ` (${w.join(', ')})` : '') };
  const figure = { format:amount, axisFmt:(_p: any, v: number) => axis(v) }, cvd = (name: string) => ({ ...figure, title:titled(name, { 'Per candle':'per candle' }) });
  return {
    dv_cvd_futures:cvd('CVD Futures'), dv_cvd_spot:cvd('CVD Spot'),
    dv_open_interest:{ format:amount, axisFmt:(p: any, v: number) => p.show === 'Change %' ? `${minus(v)}${Math.abs(v).toFixed(1)}%` : axis(v), words:(p: any, v: number) => p.show === 'Change %' ? `${sign(v)}${Math.abs(v).toFixed(2)}%` : amount(v),
      title:(p: any) => p.show === 'Change %' ? `Open Interest (change over ${p.change_len} candles)` : `Open Interest (${unit(p)})` },
    dv_funding:{ format:(v: number) => `${sign(v)}${Math.abs(v).toFixed(4)}%`, axisFmt:(_p: any, v: number) => minus(v) + Math.abs(v).toFixed(4), minMove:.0001, title:titled('Funding Rate', { 'Running rate':'running, %', 'Paid rate':'paid, %' }) },
    dv_liquidations:{ format:(v: number) => amount(Math.abs(v)), axisFmt:(_p: any, v: number) => axis(Math.abs(v)), title:titled('Liquidations', {}) },
    dv_short_interest:{ format:(v: number) => `${v.toFixed(1)}%`, axisFmt:(_p: any, v: number) => v.toFixed(1), minMove:.01, title:() => 'Short Interest (short accounts, %)' },
    dv_ls_zscore:{ format:(v: number) => `${sign(v)}${Math.abs(v).toFixed(1)} SD`, axisFmt:(_p: any, v: number) => `${sign(v)}${+Math.abs(v).toFixed(1)}`, minMove:.1, title:(p: any) => `Long/Short Z-Score (${p.days} days)` },
    dv_oi_flow:{ format:(v: number) => amount(Math.abs(v)), words:(p: any, v: number) => { const a = Math.abs(v); return p.unit === 'USDT' ? amount(a) : a && a < .01 ? '<0.01%' : `${a.toFixed(a && a < .1 ? 2 : 1)}%` }, minMove:.01,
      axisFmt:(p: any, v: number) => p.unit === 'USDT' ? axis(v) : !v ? '0%' : `${minus(v)}${Math.abs(v).toFixed(Math.abs(v) < 1 ? 2 : 1)}%`, title:(p: any) => `Open Interest Flow (${p.unit === 'USDT' ? 'USDT per candle' : 'per candle'}, Binance)`,
      figure:(pt: any, i: number, raw: any) => raw[OWN[pt.o.k]]?.[i] ?? null },
    dv_ls_top:{ format:(v: number) => `${v.toFixed(1)}%`, axisFmt:(_p: any, v: number) => v.toFixed(1), minMove:.01, title:() => 'Long/Short (% long)' },
    dv_long_short:{ format:(v: number) => v.toFixed(3), words:(p: any, v: number) => p.show === 'Ratio' ? v.toFixed(3) : `${v.toFixed(1)}%`, axisFmt:(p: any, v: number) => v.toFixed(p.show === 'Ratio' ? 2 : 1), minMove:.001,
      guidesFor:(p: any, at: number[]) => p.show === 'Ratio' ? at : at.map(v => v === 1 ? 50 : v),        // as many long as short
      title:titled('Long/Short', { Ratio:'all accounts', 'Long %':'long accounts, %', 'Short %':'short accounts, %' }) },
  };
};
/** the settings only the chosen measure reads */
const WHEN: Record<string, (p: any) => boolean> = { ref_sd:p => p.ref === 'Standard deviation', ref_pct:p => p.ref === 'Percentile', ref_len:p => p.ref !== 'Off' && p.ref !== 'Average', ref_avg:p => p.ref === 'Average' };

const nth = (v: number) => { const n = Math.round(v), t = n % 100, u = n % 10; return n + (t > 10 && t < 14 ? 'th' : u === 1 ? 'st' : u === 2 ? 'nd' : u === 3 ? 'rd' : 'th') };
const mark = (up: boolean, text: string) => `<b class="${up ? 'up' : 'down'}">${text}</b>`;
/** how unusual the value is, in the words of the chosen measure */
export function unusual(p: any, score: number | null, st: number | null): string {
  if (score === null || score === undefined) return '';
  const pct = p.ref === 'Percentile';
  const out = st === 1 ? mark(true, pct ? 'unusually high' : 'above the band') : st === -1 ? mark(false, pct ? 'unusually low' : 'below the band') : '';
  return [pct ? `${nth(Math.max(1, score))} percentile` : `${Math.abs(score) < .05 ? '' : sign(score)}${Math.abs(score).toFixed(1)} SD`, out].filter(Boolean).join(' ');
}
/** the words after the value on candle i: how unusual it is, or why there is none */
export function said(key: string, i: number, raw: any, p: any, last: number, state: string, late: boolean): string {
  if (state !== 'ready') return state === 'loading' ? 'Loading' : state === 'failed' ? 'Could not be loaded: trying again' : 'No futures data for this coin';
  if (!raw) return '';
  if (linesOf(key, p).every(k => (raw[k]?.[i] ?? null) === null)) return i < last ? 'No data on this candle' : late ? 'Live figures are late' : 'Read when the candle closes';
  const paused = late && i === last ? 'live figures are late' : '';
  if (key === 'dv_liquidations') {
    const s = p.ref !== 'Off' && raw.bar_s[i] === 1, l = p.ref !== 'Off' && raw.bar_l[i] === 1;
    return [s && l ? mark(true, 'Both sides unusually large') : s ? mark(true, 'Shorts unusually large') : l ? mark(false, 'Longs unusually large') : '', paused].filter(Boolean).join(' · ');
  }
  if (key === 'dv_ls_zscore') {
    const beyond = Math.abs(raw.z[i]) > p.sd ? mark(raw.z[i] > 0, raw.z[i] > 0 ? 'unusually many longs' : 'unusually few longs') : '';
    return [`ratio ${raw.ls[i].toFixed(2)}, usually ${raw.mean[i].toFixed(2)}`, beyond, paused].filter(Boolean).join(' · ');
  }
  if (key === 'dv_oi_flow') return paused;
  if (key === 'dv_ls_top') return [raw.top[i] === null ? 'Top traders follow a day later' : '', paused].filter(Boolean).join(' · ');
  const c = key === 'dv_open_interest' && p.show !== 'Change %' ? raw.change[i] : null;
  const versus = p.ref !== 'Average' ? unusual(p, raw.score[i], raw.st[i]) : raw.up[i] === null ? '' : raw.st[i] === 1 ? mark(true, `above its average of ${p.ref_avg}`) : raw.st[i] === -1 ? `below its average of ${p.ref_avg}` : `at its average of ${p.ref_avg}`;
  return [c === null ? '' : `${sign(c)}${Math.abs(c).toFixed(2)}% in ${p.change_len} candles`, versus, paused].filter(Boolean).join(' · ');
}

/* a list of their own beside data/indRegistry.json (the user's plan, 2026-12-27): the Screener, the Backtest and the alerts read that one,
   and none of them has a coin's contract; an id no list of theirs holds is lab (catalog/releases.json) */
derivHooks.rows = ROWS;
let off: (() => void) | null = null;                         // the chart built last listens; the one before it no more
derivHooks.def = (r, base, api: DerivApi) => {
  if (!LINES[r.key]) return null;
  off?.(); off = null;
  /* asked with the first value one of the indicators needs, never with the chart: a chart without them reads nothing */
  const figures = () => {
    const c = contractOf(api.symbol, api.tf);
    if (!off) { const end = c.listen(() => { if (!api.again()) { end(); if (off === end) off = null } }); off = end; api.hold(c.first) }
    return c;
  };
  const last = api.keys.length - 1;
  return {
    ...base, ...words(codeText(api.symbol))[r.key], job:undefined,
    /* the value's own colour in the legend: open interest's against its line, a bar's by its sign; null: the colour it is drawn in */
    inkOf:(pt: any, i: number, v: number, raw: any) => r.key === 'dv_oi_flow' ? INKS[OWN[pt.o.k] ?? pt.o.k] : pt.o.contrast ? (raw.hit[i] === 1 ? 'var(--green)' : 'var(--text-2)') : pt.kind === 'hist' && onZero(r.key, pt.o) ? (v > 0 ? 'var(--green)' : v < 0 ? 'var(--red)' : 'var(--text-3)') : null, noteClass:'dv-note', noteOuts:r.outs.map((o: any) => o.k),
    inputs:base.inputs.map((q: any) => WHEN[q.key] ? { ...q, when:WHEN[q.key] } : q),
    /* the figure of Show in the form of Plot; an average is one line, under its own name */
    outsOf:(p: any) => r.outs.filter((o: any) => o.r === 'state' || (o.mute ? p.ref !== 'Off' && (o.k === 'up' || p.ref !== 'Average') : linesOf(r.key, p).includes(figureOf(o)) && (o.k === 'top' || (o.r === 'histogram') === (p.plot !== 'Line'))))
      .map((o: any) => o.mute && p.ref === 'Average' ? { ...o, label:'Average line' } : against(r.key, p, o) ? { ...o, contrast:true, paletteFrom:'hit', palette:[CONTRAST_GREY, '#089981'], paletteLabels:['Below the line', 'Above the line'] } : o),
    compute:(p: any) => api.live ? api.run(r.key, p, figures().on(api.keys)) : api.run(r.key, p, undefined as any),
    note:(i: number, raw: any, p: any, shift = 0) => { if (!api.live) return 'Needs live data'; const c = contractOf(api.symbol, api.tf); return said(r.key, i - shift, raw, p, last, c.state, c.late) },
    /* the band never flattens the figure: the pane follows the figure, with a little room to see the band's edge; a level's bars start at
       the lowest in view (117,000 and 116,000 coins from zero are the same bar), the others stand on zero */
    scaleOf:(pt: any, whole: Range, seen?: () => Range | null) => { if (pt.o.mute) return r.key === 'dv_ls_zscore' ? whole : null;      // its two lines are what it is read against
      const at = pt.kind === 'hist' && !onZero(r.key, pt.o) ? seen?.() ?? whole : whole;
      if (pt.kind === 'hist' && onZero(r.key, pt.o)) return { minValue:Math.min(0, at.minValue), maxValue:Math.max(0, at.maxValue) };
      const pad = (at.maxValue - at.minValue) * (pt.kind === 'hist' ? .18 : .06); return { minValue:at.minValue - pad, maxValue:at.maxValue + pad } },
  };
};
