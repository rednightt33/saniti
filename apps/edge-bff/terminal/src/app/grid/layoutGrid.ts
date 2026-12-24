/* EXEC-TERMINAL-MULTICHART step 1.5 (the user 2026-12-14: "lanjut simpan susunan multi-chart ke layout server"; UD235-3
   "ya": a multi-chart layout remembers each chart's ticker): the grid's part of a saved layout, as data. A layout's
   `state` stays chart 1's settings; `grid` (data/layoutsApi.ts LayoutGrid, null with one chart) holds the arrangement,
   Maximise, Sync across charts and, per chart, its ticker and (charts 2-4) its settings. The selected chart is not part
   of it: choosing another chart is no change of the layout. Pure functions: the coordinator gives them the page's state
   and writes what they return (tests/data/multichart.test.ts). */
import type { LayoutGrid } from '../../data/layoutsApi';
import { TICKER } from '../tab';
import { ARRANGEMENTS, MAX_CHARTS, arrangement, count, shares, type Arrangement, type Sizes } from './arrange';

export const GRID_VERSION = 1;
export type Switches = Record<string, boolean>;

/** what a layout holds of the grid: null with one chart. `ticker(k)` and `state(k)` are chart k's (0 = the main chart,
    whose settings are the layout's own `state`); a ticker not known yet is left out */
export function gridOf(p: { a: Arrangement; max: boolean; sync: Switches; ticker: (k: number) => string; state: (k: number) => Record<string, string>; sizes?: Sizes }): LayoutGrid | null {
  const n = count(p.a); if (n < 2) return null;
  const cells: LayoutGrid['cells'] = {};
  for (let k = 0; k < n; k++) { const s = p.ticker(k); cells[k] = { ...(TICKER.test(s) ? { s } : {}), ...(k ? { state:p.state(k) } : {}) } }
  const sizes = sizesOf(p.a, p.sizes);
  return { v:GRID_VERSION, a:p.a.id, max:p.max, sync:{ ...p.sync }, cells, ...(sizes ? { sizes } : {}) };
}

/** UD247: the dragged shares of an arrangement as a layout keeps them: only the ones that fit it and are not equal,
    rounded to 1/10,000 (the last one takes the rest, so they add up to 1); null when every share is equal */
export function sizesOf(a: Arrangement, sz: Sizes | null | undefined): Sizes | null {
  const one = (f: number[] | undefined, n: number) => {
    const sh = shares(f, n); if (sh.every(x => Math.abs(x - 1 / n) < 1e-4)) return undefined;
    const r = sh.slice(0, -1).map(x => Math.round(x * 1e4) / 1e4); return [...r, Math.round((1 - r.reduce((t, x) => t + x, 0)) * 1e4) / 1e4];
  };
  const c = one(sz?.c, a.m[0].length), r = one(sz?.r, a.m.length);
  return c || r ? { ...(c ? { c } : {}), ...(r ? { r } : {}) } : null;
}

/** chart k's own settings in a saved grid kept as text (app/layouts.ts GRID_BASE_KEY); null when it holds none */
export function layoutCell(raw: string | null, k: number): Record<string, string> | null {
  try { const s = JSON.parse(raw || 'null')?.cells?.[k]?.state; return s && typeof s === 'object' && !Array.isArray(s) ? s : null } catch { return null }
}

/** the arrangement a layout's grid opens in: its own; one this build does not know opens as the first arrangement of as
    many charts (its id starts with their number), so no chart of the layout is dropped; at most MAX_CHARTS */
export function arrangementOf(g: LayoutGrid | null): Arrangement {
  if (!g || typeof g.a !== 'string') return ARRANGEMENTS[0];
  const own = arrangement(g.a); if (own) return own;
  const n = Math.min(MAX_CHARTS, +(/^[1-9]/.exec(g.a)?.[0] || 1));
  return ARRANGEMENTS.find(a => count(a) === n) || ARRANGEMENTS[0];
}

/** what opening a layout makes of the page's grid: the arrangement, Maximise, the switches this page knows (`now` names
    them; one the layout does not hold is off), the ticker of every chart the layout names and the settings of charts 2-4
    (a chart it does not hold opens with none, as a setting a layout does not hold goes back to its default). A layout
    of one chart (null) is one chart with every switch off. */
export function openGrid(g: LayoutGrid | null, now: Switches) {
  const a = arrangementOf(g), n = count(a), many = n > 1 && !!g;
  const sync: Switches = {}; for (const k of Object.keys(now)) sync[k] = many && g!.sync?.[k] === true;
  const tickers: Record<number, string> = {}, states: Record<number, Record<string, string>> = {};
  if (many) for (let k = 0; k < n; k++) { const c = g!.cells?.[k]; if (c?.s && TICKER.test(c.s)) tickers[k] = c.s; if (k) states[k] = c?.state && typeof c.state === 'object' ? c.state : {} }
  const sizes = many ? sizesOf(a, g!.sizes as Sizes | undefined) : null;
  return { a, max:many && g!.max === true, sync, tickers, states, sizes };
}
