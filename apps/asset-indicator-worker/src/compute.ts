/* Every indicator of the catalog on one timeframe of one coin, called as the Terminal's page calls it (app/indicators.ts regDef): the same formulas, the
   same defaults, the settle rule of EDGE KAMA, the other timeframes EDGE SMI Multitimeframe reads. A formula that fails is named and leaves its own
   indicator empty; it never empties the sheet. */
import { F } from '../../edge-bff/terminal/src/calc/indicators.ts';
import { closeKey, sessionEnds } from '../../edge-bff/terminal/src/calc/mtf.ts';
import type { FrameBars, MtfInput } from '../../edge-bff/terminal/src/calc/mtf.ts';
import { cutOf, SETTLE, settled } from '../../edge-bff/terminal/src/calc/settle.ts';
import type { Figures } from '../../edge-bff/terminal/src/data/derivativeRows.ts';
import { DAY, keyOf } from './bars.ts';
import type { Bars } from './bars.ts';
import { ITEMS, paramsFor } from './catalog.ts';
import type { Item } from './catalog.ts';
import type { Col } from './read.ts';

export type Values = Record<string, Col>;
export interface Computed { values: Map<string, Values>; failed: { key: string; error: string }[]; ms: Record<string, number> }
export interface Input { tf: string; bars: Bars; contract: Figures | null; frames: Record<string, Bars | undefined>; yearBars: number }

const columns = (b: Bars, tf: string) => ({ T: b.t.map(t => keyOf(t, tf)), O: b.o, H: b.h, L: b.l, C: b.c, V: b.v });
const frameName = (tf: string) => tf === '1D' ? 'daily' : tf;

/** `read`: called with each indicator's values as soon as they are there, which are then let go. Holding those of all indicators until the last one was computed cost as much processor in
    clearing memory as the formulas themselves (2026-12-28) */
export function compute(q: Input, items: readonly Item[] = ITEMS, read?: (x: Item, v: Values) => void): Computed { const all = computing(q, items, read); for (;;) { const x = all.next(); if (x.done) return x.value } }
/** the same an indicator at a time, for a caller that has others to answer meanwhile */
export function* computing(q: Input, items: readonly Item[], read?: (x: Item, v: Values) => void): Generator<void, Computed> {
  const B = columns(q.bars, q.tf), base = frameName(q.tf), out: Computed = { values: new Map(), failed: [], ms: {} };
  let mtf: MtfInput | null = null;
  const others = (): MtfInput => {
    if (mtf) return mtf;
    const ends = q.tf === '1D' ? undefined : sessionEnds(q.tf, B.T), frames: Record<string, FrameBars> = {};
    for (const [tf, b] of Object.entries(q.frames)) if (b && frameName(tf) !== base) frames[frameName(tf)] = columns(b, tf);
    return mtf = { base, close: B.T.map(k => q.tf === '1D' ? `${k}~` : closeKey(k, q.tf, ends!.get(k.slice(0, 10)))), ends, frames };
  };
  for (const x of items) {
    if (x.dailyOnly && q.tf !== '1D') continue;                // it reads days: it stands in the sheet of the day
    if (x.source === 'contract' && (!q.contract || !x.outs.length)) continue;
    const t0 = performance.now(), p = paramsFor(x, q.tf, q.yearBars);
    try {
      const input: any = x.source === 'contract' ? { ...B, D: q.contract } : x.mtf.length ? { ...B, mtf: others() } : B, rule = SETTLE[x.key];
      const v = (rule ? settled(F[x.key], input, p, rule, x.req, cutOf(rule, q.tf === '1D' ? 'D' : q.tf)).out : F[x.key](input, p)) as unknown as Values;
      if (read) read(x, v); else out.values.set(x.key, v);
    } catch (e) { out.failed.push({ key: x.key, error: (e as Error).message }) }
    out.ms[x.key] = performance.now() - t0;
    yield;
  }
  return out;
}
/** candles in a year of a market that never closes */
export const yearBarsOf = (seconds: number) => 365 * DAY / seconds;
