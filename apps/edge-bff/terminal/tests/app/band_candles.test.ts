/* EXEC-REFINE-23DEC D26: which candles left a band and what came next (data/bandCandles.ts). */
import { describe, expect, it } from 'vitest';
import { BAND_LOOK, bandKeys, bandMarks, holdsOwnBar, markColor, markText, PENDING } from '../../src/data/bandCandles';
// @ts-expect-error: the Terminal's tsconfig has no Node types; vitest runs in Node
import { readFileSync } from 'node:fs';
import { calcAll, INDS as inds } from './band_calc';

const SCREENER = JSON.parse(readFileSync(new URL('../../../screener/src/core/screener-registry.json', import.meta.url), 'utf8'));
const flat = (n: number, v: number) => Array.from({ length:n }, () => v);
const bars = (c: number[], w = 0) => ({ C:c, H:c.map(v => v + w), L:c.map(v => v - w) });

describe('which indicators have a band', () => {
  it('derives them from the outputs of the registry', () => {
    expect(inds.filter(i => bandKeys(i)).map(i => i.key).sort()).toEqual(['alpha_sma_band', 'bollinger', 'donchian', 'ema', 'keltner', 'sma', 'vwap']);
    expect(bandKeys(inds.find(i => i.key === 'vwap'))).toEqual(['upper1', 'lower1']);
    expect(bandKeys(inds.find(i => i.key === 'sma'))).toEqual(['smooth_upper', 'smooth_lower']);
  });
  it('leaves out a panel (its bounds are no prices)', () => { expect(bandKeys(inds.find(i => i.key === 'rsi'))).toBeNull(); expect(bandKeys(undefined)).toBeNull() });
});

describe('a candle outside the band', () => {
  const U = flat(12, 110), D = flat(12, 90);
  it('touching counts, and a run of candles on one side is one exit judged from its first candle', () => {
    const m = bandMarks(bars([100, 110, 112, 100, 100, 100, 105, 100, 100, 100, 100, 100]), U, D, 5);
    expect(m.map(x => x?.side ?? null)).toEqual([null, 'upper', 'upper', null, null, null, null, null, null, null, null, null]);
    expect([m[1]!.outcome, m[2]!.outcome]).toEqual(['bounced', 'bounced']);       // the close of candle 6 (105) is below candle 1's (110)
  });
  it('continued when the price is further out after the candles it is judged by', () => {
    const m = bandMarks(bars([100, 89, 88, 87, 86, 85, 84, 100, 100, 100, 100, 100]), U, D, 5);
    expect(m.slice(1, 7).every(x => x!.outcome === 'continued')).toBe(true);
  });
  it('not judged yet near the end, or when the close is the same price again', () => {
    expect(bandMarks(bars([...flat(10, 100), 111, 112]), U, D, 5)[10]!.outcome).toBe('pending');
    expect(bandMarks(bars([100, 111, 100, 100, 100, 100, 111, 100, 100, 100, 100, 100]), U, D, 5)[1]!.outcome).toBe('pending');
  });
  it('a new exit after a candle inside is judged again', () => {
    const m = bandMarks(bars([111, 100, 111, 100, 120, 100, 100, 130, 100, 100, 100, 100]), U, D, 5);
    expect([m[0]!.outcome, m[2]!.outcome]).toEqual(['bounced', 'continued']);
  });
  it('outside on both sides: the side its close is nearer to', () => {
    expect(bandMarks({ C:[95], H:[115], L:[85] }, [110], [90], 5)[0]!.side).toBe('lower');
  });
  it('no band on a candle: no mark, and it takes the inside colour', () => {
    const m = bandMarks(bars([200, 200]), [null, 110], [null, 90], 5);
    expect(m[0]).toBeNull(); expect(markColor(m[0], { ...BAND_LOOK })).toBe(BAND_LOOK.inside);
  });
  it('the label is the close minus the band, and says when the candle closed back inside', () => {
    const p = (v: number) => String(Math.round(v)), m = bandMarks({ C:[2590, 3040], H:[2750, 3160], L:[2590, 3030] }, [4000, 3154], [2705, 2000], 5);
    expect(markText(m[0]!, p)).toBe('−115 (−4.3%)');
    expect(markText(m[1]!, p)).toBe('−114 (−3.6%) inside');
    expect(markColor(m[0], { ...BAND_LOOK })).toBe(PENDING);
  });
});

describe('a channel that holds the candle itself (Donchian, ERRORS M950)', () => {
  const n = 260, C = Array.from({ length:n }, (_, i) => 1000 + Math.round(120 * Math.sin(i / 9) + 40 * Math.sin(i / 2.3)));
  const H = C.map((v, i) => v + 5 + i % 7), L = C.map((v, i) => v - 4 - i % 5);
  it('is found from the values: the same outputs the Screener registry measured', () => {
    const seen: string[] = [];
    for (const i of inds) { const k = bandKeys(i); if (!k) continue;
      const v = calcAll(i.key, { H, L, C }), r = SCREENER.indicators.find((x: any) => x.id === i.id);
      expect([i.key, !!v?.[k[0]]?.some((x: any) => typeof x === 'number')]).toEqual([i.key, true]); seen.push(i.key);
      const lag = (o: string) => r.outputs.find((x: any) => x.key === o).price_compare_lag;
      expect([i.key, holdsOwnBar(v![k[0]], H, true), holdsOwnBar(v![k[1]], L, false)]).toEqual([i.key, !!lag(k[0]).gt, !!lag(k[1]).lt]);
    }
    expect(seen).toHaveLength(7);
  });
  it('is read against the candle before, so a new high does leave it', () => {
    const v = calcAll('donchian', { H, L, C })!, m = bandMarks({ H, L, C }, v.upper, v.lower, 5), i = m.findIndex(x => x?.side === 'upper');
    expect(i).toBeGreaterThan(0); expect(m[i]!.band).toBe(v.upper[i - 1]);
  });
});
