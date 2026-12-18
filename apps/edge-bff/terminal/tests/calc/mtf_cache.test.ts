// ERRORS M714: calc/mtf.ts keeps the stand-in's times per dates array and frameIndex's alignment per (frame times, chart
// close keys, session ends, lengths), so the Screener generator's thousands of probe calls of a multi-timeframe formula
// align once. Kept values must equal values made afresh: the frames of probeMtf equal a direct construction on every
// probe of the same dates (scaled prices, a cut), and frameIndex equals the alignment computed directly, also after an
// array grows (another length is another key).
import { describe, expect, it } from 'vitest';
import { PROBE_SPLIT, alignIndex, afterSession, closeKey, frameIndex, knownKeys, probeMtf, sessionEnds, tfMinutes, type FrameBars, type MtfInput } from '../../src/calc/mtf';

const days = Array.from({ length: 300 }, (_, i) => new Date(Date.UTC(2024, 0, 1 + i)).toISOString().slice(0, 10));
let seed = 11; const rnd = () => ((seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0) / 4294967296);
const bars = (scale = 1, T: string[] = days) => {
  const C = T.map((_, i) => (100 + Math.sin(i / 7) * 10 + rnd()) * scale), O = C.map((c, i) => i ? C[i - 1] : c);
  return { T, O, C, H: C.map((c, i) => Math.max(c, O[i]) + scale), L: C.map((c, i) => Math.min(c, O[i]) - scale) };
};
/** probeMtf's construction written out, without any kept times */
const direct = (B: ReturnType<typeof bars>, tf: string, k: number): FrameBars => {
  const len = tfMinutes(tf), T: string[] = [], O: number[] = [], H: number[] = [], L: number[] = [], C: number[] = [];
  B.C.forEach((c, i) => {
    const o = B.O[i], top = Math.max(o, c), bottom = Math.min(o, c);
    for (let s = 0; s < k; s++) {
      const m = 9 * 60 + s * len, a = o + (c - o) * s / k, b = o + (c - o) * (s + 1) / k;
      T.push(`${B.T[i]}T${String(Math.floor(m / 60)).padStart(2, '0')}:${String(m % 60).padStart(2, '0')}`);
      O.push(a); C.push(b); H.push(Math.max(a, b) + (B.H[i] - top)); L.push(Math.min(a, b) - (bottom - B.L[i]));
    }
  });
  return { T, O, H, L, C };
};
const plain = (f: FrameBars) => ({ T: [...f.T], O: Array.from(f.O), H: Array.from(f.H), L: Array.from(f.L), C: Array.from(f.C) });

describe('the stand-in frames with kept times (ERRORS M714)', () => {
  it('equal a direct construction on every probe of the same dates and on a cut', () => {
    const B = bars(), scaled = { ...bars(3), T: B.T }, cut = bars(1, days.slice(120));
    for (const b of [B, scaled, B, cut]) {
      const m = probeMtf(b);
      expect(m.close).toEqual(b.T.map(afterSession));
      for (const [tf, k] of Object.entries(PROBE_SPLIT)) expect(plain(m.frames[tf])).toEqual(direct(b, tf, k));
    }
  });
  it('reuse the times of the same dates array, and make new ones for another', () => {
    const B = bars(), scaled = { ...bars(2), T: B.T }, copy = { ...B, T: [...B.T] };
    expect(probeMtf(scaled).frames['1h'].T).toBe(probeMtf(B).frames['1h'].T);
    expect(probeMtf(copy).frames['1h'].T).not.toBe(probeMtf(B).frames['1h'].T);
    expect(probeMtf(copy).frames['1h'].T).toEqual(probeMtf(B).frames['1h'].T);
  });
});

describe('frameIndex kept per its arrays (ERRORS M714)', () => {
  const B = bars(), m = probeMtf(B);
  it('equals the alignment computed directly, for each timeframe, twice', () => {
    for (const tf of Object.keys(PROBE_SPLIT)) for (let r = 0; r < 2; r++)
      expect(Array.from(frameIndex(m, tf, m.frames[tf]))).toEqual(Array.from(alignIndex(knownKeys(m.frames[tf].T, tf, new Map()), m.close)));
  });
  it('aligns again when the chart close keys or the frame grow (another length), and on an intraday chart with its ends', () => {
    const close = [...m.close], input: MtfInput = { ...m, close }, f = m.frames['4h'];
    const before = Array.from(frameIndex(input, '4h', f));
    close.push(afterSession('2024-12-31'));
    const after = Array.from(frameIndex(input, '4h', f));
    expect(after.length).toBe(before.length + 1);
    expect(after).toEqual(Array.from(alignIndex(knownKeys(f.T, '4h', new Map()), close)));
    // a 1h chart reading the 4h frame: the session ends are part of the key
    const h1 = m.frames['1h'], ends = sessionEnds('1h', h1.T), keys = h1.T.map(t => closeKey(t, '1h', ends.get(t.slice(0, 10))));
    const intraday: MtfInput = { base: '1h', close: keys, ends, frames: m.frames };
    expect(Array.from(frameIndex(intraday, '4h', f))).toEqual(Array.from(alignIndex(knownKeys(f.T, '4h', ends), keys)));
  });
});

describe('the stand-in times of a dates array that grows in place (ERRORS M736, rc1215 A5-01)', () => {
  it('are made again at the new length, equal to a direct construction', () => {
    const T = days.slice(0, 50), B = bars(1, T), first = probeMtf(B);
    expect(first.close.length).toBe(50);
    T.push(days[50]);
    const grown = bars(1, T), m = probeMtf(grown);
    expect(m.close).toEqual(T.map(afterSession));
    for (const [tf, k] of Object.entries(PROBE_SPLIT)) expect(plain(m.frames[tf])).toEqual(direct(grown, tf, k));
  });
});
