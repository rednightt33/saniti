/* ==========================================================================
   The figures behind Loaders' views (UD658): the brokers' net lots per price and per day, and a group of brokers read as one.
   Pure functions; the formula of a row (net lots, average buy, buy days, running cost) is calc/flow.ts loadersTable's own, also
   for a group: its brokers' rows are handed to it as one broker's, so a group's average is weighted by lots by construction.
   ========================================================================== */
import { BOARDS, INVESTORS, loadersTable, type FlowContext, type FlowParams, type FlowRows, type LoaderRow } from '../calc/flow';

export const SHAPES = ['lines', 'days', 'combo', 'zone'] as const;
export type Shape = typeof SHAPES[number];
export const SHAPE_LABELS: Record<Shape, string> = { lines:'Lines', days:'Profile + days', combo:'Profile + zone', zone:'Zone only' };
export const shapeOf = (p: any): Shape => (SHAPES as readonly string[]).includes(p?.shape) ? p.shape : 'lines';

/** the loaders in warm colours, the sellers in greys: which side a bar belongs to is read before which broker it is */
export const LOAD_COLORS = ['#9a3412', '#f08c00', '#f7cf4b', '#c2571a', '#fbb666', '#7c2d12', '#fde08a', '#d97706', '#e9a15b', '#b98900'];
export const SELL_COLORS = ['#334155', '#7c8aa0', '#bcc6d3', '#556579', '#98a6ba', '#1e293b', '#a8b3c2', '#64748b', '#cbd5e1', '#475569'];
export const MINE_COLORS = ['#4d7c0f', '#a3b86c', '#365314', '#84a63a', '#6b8e23'];
export const GROUP_COLORS = ['#6d28d9', '#0e7490', '#be185d'];

/** a group the user made: `c` its colour (its place in GROUP_COLORS, one of its own as long as it lives), `m` its brokers */
export interface LoaderGroup { c: number; m: string[]; on: boolean }
export const GROUPS_MAX = GROUP_COLORS.length;
export function groupsOf(p: any): LoaderGroup[] {
  const seen = new Set<number>(), out: LoaderGroup[] = [];
  for (const g of Array.isArray(p?.groups) ? p.groups : []) {
    const m = Array.isArray(g?.m) ? [...new Set((g.m as unknown[]).filter((b): b is string => typeof b === 'string' && !!b))] : [];
    if (!m.length || !(g.c >= 0 && g.c < GROUPS_MAX) || seen.has(g.c)) continue;
    seen.add(g.c); out.push({ c:g.c, m, on:g.on !== false });
  }
  return out;
}
export const groupName = (m: readonly string[]) => m.length < 3 ? m.join(' + ') : `${m[0]} + ${m.length - 1} more`;
/** a new group of these brokers, in the first free colour; null when there is no room */
export function withGroup(gs: readonly LoaderGroup[], m: readonly string[]): LoaderGroup[] | null {
  const c = GROUP_COLORS.findIndex((_, i) => !gs.some(g => g.c === i));
  return c < 0 || m.length < 2 ? null : [...gs, { c, m:[...m], on:true }];
}

/** where each broker's rows stand, read once per set of rows: a stock holds some hundred thousand, a group asks for a few brokers' */
const places = new WeakMap<FlowRows, Map<string, number[]>>();
function rowsOf(R: FlowRows, code: string): readonly number[] {
  let m = places.get(R);
  if (!m) { m = new Map(R.brokers.map(b => [b, []])); for (let k = 0; k < R.n; k++) m.get(R.brokers[R.b[k]])!.push(k); places.set(R, m) }
  return m.get(code) ?? [];
}
/** the brokers' rows as one broker's, on the same candles */
export function asOne(R: FlowRows, codes: readonly string[]): FlowRows {
  const at = [...new Set(codes)].flatMap(c => rowsOf(R, c));
  const F = (a: Float64Array) => Float64Array.from(at, k => a[k]);
  return { n:at.length, N:R.N, t:Int32Array.from(at, k => R.t[k]), b:new Uint16Array(at.length), inv:Uint8Array.from(at, k => R.inv[k]), brd:Uint8Array.from(at, k => R.brd[k]),
    bv:F(R.bv), sv:F(R.sv), bl:F(R.bl), sl:F(R.sl), bf:F(R.bf), sf:F(R.sf), brokers:[codes.join('+')], has:R.has };
}
/** the row of a set of brokers read as one; null where they did not trade in the period, or net to exactly 0 */
export function combinedRow(cx: FlowContext, p: FlowParams, codes: readonly string[]): LoaderRow | null {
  if (!codes.length) return null;
  const one = { ...cx, rows:asOne(cx.rows, codes) };
  for (const side of ['load', 'sell']) { const r = loadersTable(one, { ...p, side, top:'1' }).rows[0]; if (r) return r }
  return null;
}

/** one broker's day (a candle of the context): its net lots and the average price of the side it was on */
export interface NetDay { t: number; net: number; price: number }
/** each broker's days from candle s to e, on the chosen boards and investor types, every day once (the types and boards added) */
export function netDays(R: FlowRows, codes: readonly string[], p: { boards?: unknown; investors?: unknown }, s: number, e: number): Map<string, NetDay[]> {
  const pick = (all: readonly string[], v: unknown) => Array.isArray(v) && v.length ? new Set(all.map((x, i) => (v as string[]).includes(x) ? i : -1)) : null;
  const brd = pick(BOARDS, p.boards), inv = pick(INVESTORS, p.investors);
  const sums = new Map<string, Map<number, [number, number, number, number]>>(codes.map(c => [c, new Map()]));
  for (const c of sums.keys()) for (const k of rowsOf(R, c)) {
    const t = R.t[k]; if (t < s || t > e || (brd && !brd.has(R.brd[k])) || (inv && !inv.has(R.inv[k]))) continue;
    const m = sums.get(c)!, x = m.get(t) ?? [0, 0, 0, 0]; x[0] += R.bl[k]; x[1] += R.sl[k]; x[2] += R.bv[k]; x[3] += R.sv[k]; m.set(t, x);
  }
  return new Map([...sums].map(([c, m]) => [c, [...m].sort((a, b) => a[0] - b[0]).flatMap(([t, [bl, sl, bv, sv]]) => {
    const net = bl - sl, lots = net > 0 ? bl : sl, val = net > 0 ? bv : sv;
    return net === 0 || !(lots > 0) ? [] : [{ t, net, price:val / (100 * lots) }] })]));
}

/** a round step of price (1, 2, 2.5 or 5 times a power of ten) of at least `raw` */
export function niceStep(raw: number): number {
  if (!(raw > 0) || !Number.isFinite(raw)) return 1;
  const p = 10 ** Math.floor(Math.log10(raw)); for (const k of [1, 2, 2.5, 5, 10]) if (k * p >= raw * .999) return k * p;
  return 10 * p;
}
/** lots per price step on one side: the days the broker net bought (`up`) or net sold */
export function perPrice(days: readonly NetDay[], step: number, up: boolean): Map<number, { lots: number; t: number[] }> {
  const out = new Map<number, { lots: number; t: number[] }>();
  for (const d of days) { if (up !== d.net > 0) continue; const k = Math.floor(d.price / step + 1e-9), x = out.get(k) ?? { lots:0, t:[] }; x.lots += Math.abs(d.net); x.t.push(d.t); out.set(k, x) }
  return out;
}
/** the height one day's bar is drawn to at most: a few very large days are cut (marked) so the others stay readable */
export function dayCap(values: readonly number[]): number {
  const a = values.map(Math.abs).filter(v => v > 0).sort((x, y) => x - y); if (!a.length) return 1;
  return Math.min(a[a.length - 1], a[Math.floor((a.length - 1) * .95)] * 1.15);
}
