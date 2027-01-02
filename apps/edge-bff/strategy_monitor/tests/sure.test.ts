/* How sure the figures of Stats are (src/sure.ts; EXEC-STRATEGY-ENGINE UD1179, mockup v19). */
import { expect, test } from 'vitest';
import { sums, type Done } from '../src/report.ts';
import { curve, LEAST, range, student, tail, told, verdict, type Sure } from '../src/sure.ts';

const D = 86400, of = (pct: number[]): Done[] => pct.map((p, i) => ({ t: i * D, end: i * D + 3600, pct: p, why: p > 0 ? 'target' : 'stop', paper: false })), fig = (T: Done[], k: string) => told(T)!.figs.find(q => q.k === k)!;
const mixed = [...Array(13).fill(0).flatMap((_, i) => [4 + i % 3, -3 - i % 2]), 5, 4, 6, 5];       // 30 trades, 17 won
test('the range of the expectancy is the one EDGE shows for a strategy of an AI trader (app/counted.py)', () => {
  const q = fig(of(mixed), 'each'), m = sums(of(mixed)).each!, sd = Math.sqrt(mixed.reduce((s, x) => s + (x - m) ** 2, 0) / 29); expect(student(29)).toBeCloseTo(2.04523, 4); expect(student(9)).toBeCloseTo(2.262, 2);
  expect(q.now).toBe(m); expect(q.hi - m).toBeCloseTo(student(29) * sd / Math.sqrt(30), 9); expect(m - q.lo).toBeCloseTo(q.hi - m, 9);
});
test('the same trades give the same figures every time, and the order of the trades changes no average', () => {
  const a = told(of(mixed))!, b = told(of(mixed))!; expect(a.figs.map(range)).toEqual(b.figs.map(range)); expect(a.good).toBe(b.good); for (const q of a.figs.slice(0, -1)) { expect(q.lo).toBeLessThanOrEqual(q.now); expect(q.hi).toBeGreaterThanOrEqual(q.now) }
  expect(a.figs.map(q => q.k)).toEqual(['each', 'win', 'loss', 'won', 'factor', 'fall']);
});
test('95% holds what is true about 95 times of 100, with few trades as well; the plain shares of the draws do not', () => {
  let s = 11; const r = () => (s = s * 48271 % 2147483647) / 2147483647, N = 400, world = () => r() < .6 ? 4 + 3 * (r() - .5) : -3 + 2 * (r() - .5), truth = .6 * 4 - .4 * 3; let each = 0, won = 0, win = 0, plain = 0, seen = 0;
  for (let i = 0; i < N; i++) { const T = of(Array.from({ length: 12 }, world)), t = told(T); if (!t) continue; seen++; const q = (k: string) => t.figs.find(x => x.k === k), e = q('each')!, w = q('won')!, a = q('win'); each += +(e.lo <= truth && truth <= e.hi); won += +(w.lo <= 60 && 60 <= w.hi); win += a ? +(a.lo <= 4 && 4 <= a.hi) : 1; plain += +(w.v[50] <= 60 && 60 <= w.v[1949]) }
  const pct = (v: number) => 100 * v / seen; expect(pct(each)).toBeGreaterThan(91); expect(pct(won)).toBeGreaterThan(91); expect(pct(win)).toBeGreaterThan(89); expect(won).toBeGreaterThanOrEqual(plain); expect(tail(12)).toBeLessThan(.015); expect(tail(500)).toBeCloseTo(.025, 3);
}, 60000);
test('what cannot be told is not told: too few trades, none lost, few won, draws that lost nothing', () => {
  expect(told(of(mixed.slice(0, LEAST - 1)))).toBeNull(); expect(told(of(Array(12).fill(3)))).toBeNull(); expect(told(of(Array(12).fill(-3)))).toBeNull();
  const few = told(of([20, 18, ...Array(10).fill(-3)]))!; expect(few.figs.map(q => q.k)).toEqual(['each', 'loss', 'won', 'factor', 'fall']);
  const f = fig(of([...Array(10).fill(4), -3, -2]), 'factor'); expect(f.hi).toBe(Infinity); expect(range(f)).toMatch(/^\d+\.\d or more$/); expect(curve(f, 400, 200).svg).not.toMatch(/NaN|Infinity/);
  const same = told(of(Array.from({ length: 20 }, (_, i) => i % 2 ? 4 : -3)))!; for (const q of same.figs) expect(curve(q, 400, 200).svg).not.toMatch(/NaN|Infinity/); expect(range(same.figs.find(q => q.k === 'win')!)).toBe('+4.0% to +4.0%');
});
test('the line in words and the count of trades follow the range, never another rule', () => {
  const good = told(of(mixed.map(x => x > 0 ? x + 3 : x)))!; expect(verdict(good.figs[0])).toBe('Makes money even at its low end'); expect(good.needs!).toBeLessThanOrEqual(30); expect(good.good).toBeGreaterThan(97);
  const thin = told(of([...Array(6).fill(6), ...Array(9).fill(-3)]))!; expect(verdict(thin.figs[0])).toBe('Its low end loses: may still be luck'); expect(thin.needs!).toBeGreaterThan(15);
  const bad = told(of(mixed.map(x => x > 0 ? -x - 3 : -x)))!; expect(verdict(bad.figs[0])).toBe('Loses money even at its high end'); expect(bad.needs).toBeNull(); expect(bad.good).toBeLessThan(3);
  expect(verdict({ lo: -3, hi: 1, now: -1 } as Sure)).toBe('Loses so far: may still be bad luck');
});
test('trades that came in a lucky order fell less than their draws: the mark stands outside the range, where its figure is', () => {
  const q = fig(of(mixed), 'fall'), c = curve(q, 400, 200), mark = +c.svg.match(/class="nw" x1="([\d.]+)"/)![1]; expect(q.now).toBeGreaterThan(q.hi); expect(c.at(mark).v).toBeCloseTo(q.now, 1); expect(c.svg).not.toMatch(/NaN/);
});
test('a place on the curve says its value and how often the draws were worse', () => {
  const q = fig(of(mixed), 'each'), c = curve(q, 400, 200), a = c.at(4), m = c.at(200), z = c.at(396); expect(a.v).toBeLessThan(m.v); expect(m.v).toBeLessThan(z.v); expect(a.worse).toBeLessThan(2); expect(z.worse).toBeGreaterThan(98); expect(m.worse).toBeGreaterThan(5);
});
