// EXEC-ALPHA-SMI-MTF F0 (UD252, UD256 A): terminal/src/calc/mtf.ts restates the Backtest's rule of when a timeframe's bar
// is known and which bar a chart bar reads (backtest/src/core timekey.ts, frames.ts), because the Terminal cannot import
// the core. This test holds the two equal on many calendars: every timeframe pair, lower and higher, daily included,
// sessions cut short, missing bars, and the sessions' ends from the base's calendar.
import test from 'node:test';
import assert from 'node:assert/strict';
import * as M from '../../edge-bff/terminal/src/calc/mtf.ts';
import { alignIndex, knownKeys } from '../../edge-bff/backtest/src/core/frames.ts';
import { closeKey, sessionEnds, tfMinutes } from '../../edge-bff/backtest/src/core/timekey.ts';

const TFS = ['5m', '15m', '1h', '4h', 'daily'];
/** bar keys of a timeframe over `days` sessions (09:00-12:00 and 13:30-16:10), some bars missing */
function calendar(tf: string, days: number, seed: number): string[] {
  let s = seed; const rnd = () => (s = (s * 1103515245 + 12345) % 2147483648) / 2147483648;
  const out: string[] = [];
  for (let d = 0; d < days; d++) {
    const date = new Date(Date.UTC(2026, 10, 2 + d + Math.floor(d / 5) * 2)).toISOString().slice(0, 10);
    if (tf === 'daily') { if (rnd() > 0.05) out.push(date); continue }
    const len = tfMinutes(tf), opens: number[] = [];
    for (let m = 9 * 60; m < 12 * 60; m += len) opens.push(m);
    for (let m = 13 * 60 + 30; m < 16 * 60 + 10; m += len) opens.push(m);
    for (const m of [...new Set(opens)].sort((a, b) => a - b)) if (rnd() > 0.08) out.push(`${date}T${String(Math.floor(m / 60)).padStart(2, '0')}:${String(m % 60).padStart(2, '0')}`);
  }
  return out;
}

test('mtf.ts gives the bar each chart bar reads exactly as frames.ts and timekey.ts, for every pair of timeframes', () => {
  let pairs = 0;
  for (const base of TFS) for (const tf of TFS) for (const seed of [1, 7, 42]) {
    const baseKeys = calendar(base, 12, seed), frameKeys = calendar(tf, 12, seed + 100);
    const ends = sessionEnds(base, baseKeys), mEnds = M.sessionEnds(base, baseKeys);
    assert.deepEqual([...mEnds], [...ends]);
    const close = baseKeys.map(k => closeKey(k, base, ends.get(k.slice(0, 10)))), mClose = baseKeys.map(k => M.closeKey(k, base, mEnds.get(k.slice(0, 10))));
    assert.deepEqual(mClose, close);
    const want = alignIndex(knownKeys(frameKeys, tf, ends), close);
    const input = { base, close: mClose, ends: mEnds, frames: {} };
    assert.deepEqual(Array.from(M.frameIndex(input, tf, { T: frameKeys, O: [], H: [], L: [], C: [] })), Array.from(want), `${base} reading ${tf}, seed ${seed}`);
    pairs++;
  }
  assert.equal(pairs, 75);
});
