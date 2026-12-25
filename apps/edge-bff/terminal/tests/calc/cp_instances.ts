/* EXEC-CHART-PATTERNS CP82: one SYNTHETIC instance of each of the engine's 32 types, the ones mockup v1 of I68's drawing
   drew (verification/pattern_scan/mockup_i68_drawing_data.json; made-up daily bars of a seeded walk in trend regimes, never
   market data). Each is the walk of `seed` cut at `bars` bars, a few bars after the instance's breakout (`confirmed`), so
   it stands "Breakout confirmed" with its target drawn. The walk is the one the comparison of 2026-12-18 scanned
   (300 walks of 1,500 bars; one instance per type picked with no other of its type in view). Six types have another
   instance than the mockup's since the fine-tune of the engine (MOCKUP_GONE below). */
import '../../src/lab/index.ts';
import { DRAWINGS } from '../../src/calc/indicators';
import { FLAG_V0, scanPatterns } from '../../../chartpatterns/src/index.ts';
// @ts-expect-error: the Terminal's tsconfig has no Node types; vitest runs in Node
import { readFileSync } from 'node:fs';

import { walk, type Walk } from './cp_walk';
export { walk, type Walk };
/** type: [seed, bars, the breakout bar] */
export const INSTANCES: Record<string, [number, number, number]> = {
  bullish_flag: [30, 246, 240], bearish_flag: [1, 775, 769], bullish_pennant: [14, 66, 60], bearish_pennant: [21, 1318, 1312], bullish_tight_flag: [10, 1282, 1276],
  bearish_tight_flag: [7, 80, 74], double_bottom: [92, 249, 243], double_top: [39, 608, 602], triple_bottom: [41, 477, 471], triple_top: [2, 112, 106],
  inverse_head_and_shoulders: [49, 482, 476], head_and_shoulders: [169, 1429, 1423], ascending_triangle_up: [274, 249, 243], ascending_triangle_down: [219, 1445, 1439],
  descending_triangle_up: [144, 841, 835], descending_triangle_down: [40, 602, 596], symmetrical_triangle_up: [109, 438, 432], symmetrical_triangle_down: [8, 357, 351],
  rectangle_up: [231, 1211, 1205], rectangle_down: [164, 444, 438], falling_wedge: [1, 116, 110], rising_wedge: [4, 70, 64], cup_and_handle: [67, 220, 214],
  inverted_cup_and_handle: [15, 1417, 1411], cup_breakout: [46, 286, 280], inverted_cup_breakout: [3, 790, 784], cup_short_handle: [8, 484, 478],
  inverted_cup_short_handle: [27, 935, 929],
  continuation_up: [1, 641, 635], continuation_down: [1, 84, 78], resistance_breakout: [101, 430, 424], support_breakdown: [144, 97, 91],
};
/** the types whose mockup instance the engine no longer shows, with that instance: the limits of the wedges and of the
    doubles and triples are derived from the user's gallery answers since the mockup (chartpatterns/src/calibration.ts) and
    move with them (ERRORS M1312). INSTANCES holds another instance of each, one verification/pattern_scan/
    find_cp_instance.ts gives that passes the drawing and painting tests (not always its first: re-check rc1 A4-5); the
    drawing test fails when the engine shows a mockup instance listed here again */
export const MOCKUP_GONE: Record<string, [number, number, number]> = {
  triple_bottom: [287, 304, 298], triple_top: [241, 962, 956], falling_wedge: [6, 361, 355], rising_wedge: [54, 290, 284],
  /* the two continuations: breakouts after a blade too short and shallow against its pole, not shown since the blade rule
     (wave.minReach, CP177 and CP182; ERRORS M1322, the user 2026-12-25: "tukar contoh tes") */
  continuation_up: [14, 66, 60], continuation_down: [10, 351, 345],
  /* the two sideways breaks: the same bar still breaks a box, another one: its lines stand at the candle bodies and its
     start is the longest level box's since CP221 (ERRORS M1340) */
  resistance_breakout: [4, 507, 501], support_breakdown: [14, 326, 320],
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
/** the first bar of an instance's card (the mockup's `A`): before the pattern's first point (the lead-in aside), three
    tenths of the bars from that point to the breakout, rounded up. It is the mockup's own number for every instance that is
    still the mockup's (the drawing test compares them); an instance of MOCKUP_GONE gets its card by the same rule */
export function cardStart(type: string): number {
  const { x } = instance(type), first = Math.min(...x.anchors.filter((a: any) => a.role !== 'lead_in').map((a: any) => a.index));
  return Math.max(0, first - Math.ceil((x.times.confirmed - first) * 0.3));
}
