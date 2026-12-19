/* EXEC-CHART-PATTERNS CP82: one SYNTHETIC instance of each of the engine's 36 types, the ones mockup v1 of I68's drawing
   drew (verification/pattern_scan/mockup_i68_drawing_data.json; made-up daily bars of a seeded walk in trend regimes, never
   market data). Each is the walk of `seed` cut at `bars` bars, a few bars after the instance's breakout (`confirmed`), so
   it stands "Breakout confirmed" with its target drawn. The walk is the one the comparison of 2026-12-18 scanned
   (300 walks of 1,500 bars; one instance per type picked with no other of its type in view). */
import '../../src/lab/index.ts';
import { DRAWINGS } from '../../src/calc/indicators';
import { FLAG_V0, scanPatterns } from '../../../chartpatterns/src/index.ts';
// @ts-expect-error: the Terminal's tsconfig has no Node types; vitest runs in Node
import { readFileSync } from 'node:fs';

export interface Walk { T: string[]; O: number[]; H: number[]; L: number[]; C: number[]; V: number[] }
/** the seeded walk: business days from 2019-01-02, regimes of 5 to 34 bars (up, down or flat), prices on a 5-rupiah tick */
export function walk(seed: number, nb: number): Walk {
  let a = seed * 7919 + 13; const r = () => { a |= 0; a = a + 0x6D2B79F5 | 0; let t = Math.imul(a ^ a >>> 15, 1 | a); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296 };
  const tick = (x: number) => Math.max(5, Math.round(x / 5) * 5);
  const B: Walk = { T: [], O: [], H: [], L: [], C: [], V: [] };
  let p = 3000, drift = 0, left = 0, vol = .02;
  for(let d = new Date(Date.UTC(2019, 0, 2)); B.C.length < nb; d.setUTCDate(d.getUTCDate() + 1)) {
    if([0, 6].includes(d.getUTCDay())) continue;
    if(left-- <= 0) { const k = r(); drift = k < .3 ? .004 + r() * .008 : k < .55 ? -(.004 + r() * .008) : (r() - .5) * .002; vol = .012 + r() * .02; left = 5 + Math.floor(r() * 30) }
    const o = p; p = Math.max(50, p * (1 + drift + (r() - .5) * vol * 2));
    B.T.push(d.toISOString().slice(0, 10)); B.O.push(tick(o)); B.H.push(tick(Math.max(o, p) * (1 + r() * .01))); B.L.push(tick(Math.min(o, p) * (1 - r() * .01))); B.C.push(tick(p)); B.V.push(Math.round(1e6 * (0.5 + r())));
  }
  return B;
}
/** type: [seed, bars, the breakout bar] */
export const INSTANCES: Record<string, [number, number, number]> = {
  bullish_flag: [30, 246, 240], bearish_flag: [1, 775, 769], bullish_pennant: [14, 66, 60], bearish_pennant: [21, 1318, 1312], bullish_tight_flag: [10, 1282, 1276],
  bearish_tight_flag: [7, 80, 74], double_bottom: [92, 249, 243], double_top: [39, 608, 602], triple_bottom: [287, 304, 298], triple_top: [241, 962, 956],
  inverse_head_and_shoulders: [49, 482, 476], head_and_shoulders: [169, 1429, 1423], ascending_triangle_up: [274, 249, 243], ascending_triangle_down: [219, 1445, 1439],
  descending_triangle_up: [144, 841, 835], descending_triangle_down: [40, 602, 596], symmetrical_triangle_up: [109, 438, 432], symmetrical_triangle_down: [8, 357, 351],
  rectangle_up: [231, 1211, 1205], rectangle_down: [164, 444, 438], falling_wedge: [6, 361, 355], rising_wedge: [54, 290, 284], cup_and_handle: [67, 220, 214],
  inverted_cup_and_handle: [15, 1417, 1411], cup_breakout: [46, 286, 280], inverted_cup_breakout: [3, 790, 784], cup_short_handle: [8, 484, 478],
  inverted_cup_short_handle: [27, 935, 929], rally_base_rally: [14, 66, 60], drop_base_drop: [10, 562, 556], drop_base_rally: [26, 135, 129], rally_base_drop: [16, 1447, 1441],
  continuation_up: [14, 66, 60], continuation_down: [10, 351, 345], resistance_breakout: [4, 507, 501], support_breakdown: [14, 326, 320],
};
/** the mockup's own data of every instance (its anchors, lines and levels as the engine gave them, and the window it drew) */
export const MOCKUP = JSON.parse(readFileSync(new URL('../../../../../verification/pattern_scan/mockup_i68_drawing_data.json', import.meta.url), 'utf8')).types as Record<string, any>;

export interface Instance { type: string; B: Walk; x: any; drawn: any; drawing: any }
const cache = new Map<string, Instance>();
/** the instance of a type: its bars, the engine's pattern, the drawing of the chart with only that type ticked, and its item */
export function instance(type: string): Instance {
  const got = cache.get(type); if(got) return got;
  const [seed, bars, confirmed] = INSTANCES[type], B = walk(seed, bars);
  const x = scanPatterns(B as any, FLAG_V0).patterns.find(p => p.type === type && p.times.confirmed === confirmed && !p.duplicateOf);
  if(!x) throw new Error(`${type}: no instance confirmed at ${confirmed} on walk ${seed}`);
  const types = Object.keys(INSTANCES), drawing: any = DRAWINGS.chart_patterns(B as any, { hidden_types: types.filter(t => t !== type) });
  const drawn = drawing.patterns.find((q: any) => q.breakout?.i === confirmed);   // only this type is ticked
  const out = { type, B, x, drawn, drawing }; cache.set(type, out); return out;
}
