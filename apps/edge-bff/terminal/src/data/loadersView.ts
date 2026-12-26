/* ==========================================================================
   The figures behind Loaders' views (UD658): the brokers' net lots per price and per day, and a group of brokers read as one.
   Pure functions; the formula of a row (net lots, average buy, buy days, running cost) is calc/flow.ts loadersTable's own, also
   for a group: its brokers' rows are handed to it as one broker's, so a group's average is weighted by lots by construction.
   ========================================================================== */
import { brokerColors } from './brokerColors';
import { BOARDS, INVESTORS, loadersTable, type FlowContext, type FlowParams, type FlowRows, type LoaderRow } from '../calc/flow';

export const SHAPES = ['lines', 'days', 'combo', 'zone'] as const;
export type Shape = typeof SHAPES[number];
export const SHAPE_LABELS: Record<Shape, string> = { lines:'Lines', days:'Profile + days', combo:'Profile + zone', zone:'Zone only' };
export const shapeOf = (p: any): Shape => (SHAPES as readonly string[]).includes(p?.shape) ? p.shape : 'lines';

/* UD660 (the user 2026-12-26: "warnanya benar-benar sulit untuk dibaca. Across broker"; "Pakai Usulan 1"): the loaders in warm
   colours, the sellers in cool ones, the brokers the user added in greens. Which side a bar belongs to is read before which
   broker it is, and the brokers of a side are told apart by hue, not by a step of light and dark: the first five of a side
   stand 14 or more apart (OKLab, times 100), 8 or more to a colour-blind eye, and 10 or more from the candles' two colours. A
   list longer than five takes the second five, 9 or more apart. Held to it by tests/data/loaders_views.test.ts */
export const LOAD_COLORS = ['#f0903a', '#f8dc78', '#a03e74', '#f2aed0', '#6e5526', '#bf4f12', '#e3d9c6', '#4a1430', '#b08e1e', '#c98a83'];
export const SELL_COLORS = ['#34489c', '#7accf3', '#a873d6', '#1b2333', '#2a7483', '#9aa3b5', '#4a86d8', '#5a1fa3', '#c9e6f5', '#5f8f9e'];
export const MINE_COLORS = ['#8fd14f', '#47780f', '#c5cf92', '#7d8a2e', '#2c5217'];
export const GROUP_COLORS = ['#7a22f0', '#1273e6', '#6b1016'];
const SIDE = { l:brokerColors(LOAD_COLORS), s:brokerColors(SELL_COLORS), x:brokerColors(MINE_COLORS) }, FIRST = 5;
/** a broker keeps its colour on its side while a Loaders (`owner`) lists it, whatever its place (data/brokerColors.ts, the rule
    of Broker Inventory); a list of five or fewer stays within the five that are told apart best */
export function holdColors(owner: string, ents: { id: string; side: string; c: string; listed?: boolean }[]) {
  for (const k of ['l', 's', 'x'] as const) { const own = ents.filter(e => e.side === k && e.listed !== false), R = SIDE[k];
    R.hold(owner, own.map(e => e.id), Math.max(FIRST, own.length)); for (const e of own) e.c = R.color(e.id) }
}
export const releaseColors = (owner: string) => { for (const R of Object.values(SIDE)) R.release(owner) };
/** the page is built again (a ticker, a timeframe): the lists are gone, a broker that comes back finds its colour */
export const clearColors = () => { for (const R of Object.values(SIDE)) R.clear() };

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
