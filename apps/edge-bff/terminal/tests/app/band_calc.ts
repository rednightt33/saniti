/* one indicator of the registry computed with its default parameters on made-up bars (band_candles.test.ts) */
import '../../src/lab/index.ts';
import { F } from '../../src/calc/indicators';
// @ts-expect-error: the Terminal's tsconfig has no Node types; vitest runs in Node
import { readFileSync } from 'node:fs';
/* the registry as committed (an import would pass the release filter, which leaves the lab's EDGE SMA Band out) */
const raw = JSON.parse(readFileSync(new URL('../../src/data/indRegistry.json', import.meta.url), 'utf8'));
export const INDS = (Array.isArray(raw) ? raw : raw.indicators) as any[];
export function calcAll(key: string, b: { H: number[]; L: number[]; C: number[] }): Record<string, any[]> | null {
  const reg = INDS.find(i => i.key === key), n = b.C.length;
  const p = Object.fromEntries((reg.params || []).map((x: any) => [x.k, x.def]));
  const dates = b.C.map((_, i) => new Date(Date.UTC(2025, 0, 1 + i)).toISOString().slice(0, 10));
  return (F as any)[key]({ O:b.C, H:b.H, L:b.L, C:b.C, V:b.C.map(() => 1e6), dates, time:dates, T:dates, n }, p);
}
