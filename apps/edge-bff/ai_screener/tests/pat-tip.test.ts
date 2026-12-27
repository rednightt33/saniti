/* The small chart of a pattern beside the pointer (src/pat-tip.ts, UD957), on invented candles. */
import { describe, expect, it } from 'vitest';
import { chart, type Drawn, type Shown } from '../src/pat-tip.ts';
import { packCandles } from '../../shared/candle-pack.ts';

const n = 60, t = Array.from({ length: n }, (_, k) => new Date(Date.UTC(2026, 9, 1 + k)).toISOString().slice(0, 10)), c = t.map((_, k) => 100 + (k % 5)), o = c.map(x => x - 1), h = c.map(x => x + 2), l = c.map(x => x - 3), candles = packCandles(t, o, h, l, c)!;
const drawn = (x: Partial<Drawn['shape']> = {}): Drawn => ({ shape: { from: t[30], broke: t[50], lines: [['upper', t[30], 106, t[45], 106], ['lower', t[30], 97, t[45], 98]], ...x }, candles }), p = (x: Partial<Shown> = {}): Shown => ({ t: 'AAAA', k: 'bullish_flag', d: 1, st: 'confirmed', b: 106, g: 120, to: null, age: 9, tf: 'daily', n: 'PT Satu Tbk', ...x });
const count = (s: string, x: string) => s.split(x).length - 1, ys = (s: string) => [...s.matchAll(/ y="([\d.-]+)"/g)].map(m => Number(m[1]));
describe('the chart of a pattern', () => {
  it('draws the candles from some way before it, its lines to where it broke out, the breakout and the target', () => {
    const s = chart(drawn(), p()); expect(count(s, '<rect') - 2).toBeLessThan(n); expect(count(s, '<rect') - 2).toBeGreaterThan(30); expect(count(s, 'class="ln"')).toBe(2); expect(count(s, 'class="ln da"')).toBe(2); expect(count(s, 'class="in"')).toBe(1); expect(s).toContain('class="u ar"'); expect(s).toContain('class="u go"'); expect(s).toContain('>120<'); expect(s).toContain('>106<');
    expect(ys(s).every(y => y >= 0 && y <= 178)).toBe(true); expect(s).not.toMatch(/NaN|Infinity|undefined/);
  });
  it('points down for a pattern that breaks down, dots a pole and leaves out what is not there yet', () => {
    const s = chart(drawn({ lines: [['pole', t[20], 130, t[30], 100], ['neckline', t[30], 97, t[45], 97]] }), p({ d: -1, b: 97, g: 85 })); expect(s).toContain('class="d ar"'); expect(count(s, 'class="pole"')).toBe(1); expect(s).not.toContain('class="in"');
    const open = chart(drawn({ broke: null }), p({ st: 'awaiting', g: null })); expect(open).not.toContain(' ar"'); expect(open).not.toContain(' go"'); expect(open).toContain('>106<');
  });
  it('is none without candles, and two prices close to each other keep one label', () => { expect(chart({ ...drawn(), candles: null }, p())).toBe(''); expect(count(chart(drawn(), p({ g: 106.5 })), 'class="bd')).toBe(1) });
  it('writes its days apart from one another', () => { const at = [...chart(drawn({ from: t[58], broke: null }), p()).matchAll(/<text x="([\d.]+)" y="174"/g)].map(m => Number(m[1])); expect(at.length).toBeGreaterThan(0); at.slice(1).forEach((x, k) => expect(x - at[k]).toBeGreaterThan(40)) });
});
