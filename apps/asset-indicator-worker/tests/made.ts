/* One made-up coin in one timeframe, laid out as the service lays it out: the candles, and the contract's figures on them. */
import { Rows } from '../../edge-bff/terminal/src/data/derivativeRows.ts';
import { TF_S } from '../src/bars.ts';
import type { Bars } from '../src/bars.ts';
import { contractOf, walk } from './fakes.ts';
const COLS = ['t', 'c', 'f', 'fu', 's', 'su', 'oi', 'ls', 'fr', 'lo', 'sh', 'tp', 'fv', 'sv'];
export function frame(seed: number, tf: string, n: number): { tf: string; bars: Bars; contract: any; frames: Record<string, Bars> } {
  const s = TF_S[tf], bars = { ...walk(seed, n), t: Array.from({ length: n }, (_, i) => 1796083200 - 1796083200 % s + i * s) }, raw = contractOf(bars, seed + 1), rows = new Rows(s);
  rows.addFile({ ...Object.fromEntries(COLS.map((c, k) => [c, raw.map(r => r[k])])), paid: { t: [], rate: [], h: [] }, every: s } as any);
  return { tf, bars, contract: Object.assign(rows.on(bars.t, false) as any, { step: s, lsBefore: [] }), frames: { [tf]: bars } };
}
