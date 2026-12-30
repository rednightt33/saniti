/* EXEC-INDICATOR-BOARD: longer candles from the live 5-minute ones */
import { expect, it } from 'vitest';
import { foldCandles } from '../../../src/app/lab/board/fold';

it('first open, highest, lowest, last close, all of the volume; a candle that began before the 5 minutes are known since is left out, one whose first 5 minutes had no trade is not', () => {
  const rnd = (() => { let s = 5; return () => (s = s * 16807 % 2147483647) / 2147483647 })(), T0 = Date.UTC(2026, 11, 29) / 1000, t = Array.from({ length:576 }, (_, i) => T0 + i * 300), five = { t, o:t.map(rnd), h:t.map(() => 1 + rnd()), l:t.map(() => -rnd()), c:t.map(rnd), v:t.map(rnd) };
  for (const step of [300, 900, 3600, 14400, 86400]) { const k = step / 300, out = foldCandles(five, step, T0); expect(out.t).toEqual(Array.from({ length:576 / k }, (_, i) => T0 + i * step));
    out.t.forEach((_, i) => { const w = (a: number[]) => a.slice(i * k, (i + 1) * k); expect([out.o[i], out.h[i], out.l[i], out.c[i]]).toEqual([w(five.o)[0], Math.max(...w(five.h)), Math.min(...w(five.l)), w(five.c).at(-1)]); expect(out.v[i]).toBeCloseTo(w(five.v).reduce((a, b) => a + b, 0), 9) }) }
  const late = Object.fromEntries(Object.entries(five).map(([k, v]) => [k, v.slice(5)])) as any; expect(foldCandles(late, 3600, T0 + 1500).t[0]).toBe(T0 + 3600); expect(foldCandles(late, 3600, T0).t[0]).toBe(T0); expect(foldCandles({ t:[], o:[], h:[], l:[], c:[], v:[] }, 900, T0).t).toEqual([]);
});
