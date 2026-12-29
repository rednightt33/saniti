/* EXEC-INDICATOR-BOARD stage 1: the longer candles made of the 5-minute files are those the page makes of the live 5 minutes, and those of the publisher */
import { describe, expect, it } from 'vitest';
import { foldCandles, foldContract } from '../../../src/app/lab/board/fold';
import { COLUMNS, DAY, Rows, STEP } from '../../../src/data/derivativeRows';

const rnd = (() => { let s = 5; return () => (s = s * 16807 % 2147483647) / 2147483647 })(), T0 = Date.UTC(2026, 11, 1) / 1000, days = 6, n = days * DAY / STEP, t = Array.from({ length:n }, (_, i) => T0 + i * STEP);
const doc = (skip: (i: number) => boolean = () => false, every = { futures:true, spot:true }) => { const at = t.map((_, i) => i).filter(i => !skip(i)); return { every, ticker:'CRYPTO:X', t:at.map(i => t[i]), ...Object.fromEntries(COLUMNS.map((name, k) => [name, at.map(i => 1 + (i * (k + 3)) % 97)])), paid:{ t:[T0 + 8 * 3600], rate:[1e-4], h:[8] } } as any };
describe('longer candles from the 5-minute files', () => {
  it('prices: first open, highest, lowest, last close, all of the volume; a candle the files begin inside is left out', () => {
    const five = { t, o:t.map(() => rnd()), h:t.map(() => 1 + rnd()), l:t.map(() => -rnd()), c:t.map(() => rnd()), v:t.map(() => rnd()) };
    for (const step of [900, 3600, 14400, DAY]) { const k = step / STEP, out = foldCandles(five, step); expect(out.t).toEqual(Array.from({ length:n / k }, (_, i) => T0 + i * step));
      out.t.forEach((_, i) => { const w = (a: number[]) => a.slice(i * k, (i + 1) * k); expect([out.o[i], out.h[i], out.l[i], out.c[i]]).toEqual([w(five.o)[0], Math.max(...w(five.h)), Math.min(...w(five.l)), w(five.c).at(-1)]); expect(out.v[i]).toBeCloseTo(w(five.v).reduce((a, b) => a + b, 0), 9) }) }
    const late = Object.fromEntries(Object.entries(five).map(([k, v]) => [k, v.slice(5)])) as any; expect(foldCandles(late, 3600).t[0]).toBe(T0 + 3600); expect(foldCandles({ t:[], o:[], h:[], l:[], c:[], v:[] }, 900).t).toEqual([]);
  });
  it('the contract: sums and last readings, as the page lays the same 5 minutes over a file', () => {
    const two = doc(), cut = 3 * DAY / STEP, part = (a: number, b: number) => ({ ...two, ...Object.fromEntries(['t', ...COLUMNS].map(k => [k, two[k].slice(a, b)])), paid:a ? two.paid : { t:[], rate:[], h:[] } });
    for (const step of [900, 3600, 14400]) { const f = foldContract([part(cut, n), part(0, cut)], step), k = step / STEP, i = 7; expect(f.t).toHaveLength(n / k); const w = (c: string) => two[c].slice(i * k, (i + 1) * k) as number[];
      for (const c of ['f', 'fu', 's', 'su', 'lo', 'sh', 'fv', 'sv', 'xl', 'xs', 'yl', 'ys']) expect(f[c][i], c).toBe(w(c).reduce((a, b) => a + b, 0)); for (const c of ['c', 'oi', 'ls', 'fr', 'tp', 'tl', 'ts', 'el', 'es']) expect(f[c][i], c).toBe(w(c).at(-1));
      const rows = new Rows(step); rows.addFile(f); const on = rows.on(f.t, false); expect(on.fu).toEqual(f.fu); expect(on.paid.filter(x => x !== null).length).toBeGreaterThan(0) }
  });
  it('a missing 5 minutes: no trade where the files of the day are in, a hole in the newest days of a market that trades all the time', () => {
    const old = 13, fresh = n - 20, lost = (i: number) => i === old || i === fresh, hour = (i: number) => Math.floor(i / 12), f = foldContract([doc(lost)], 3600), quiet = foldContract([doc(lost, { futures:false, spot:false })], 3600);
    expect(f.fu[hour(old)]).toBeGreaterThan(0); expect([f.fu[hour(fresh)], f.s[hour(fresh)], f.xl[hour(fresh)]]).toEqual([null, null, null]); expect(f.oi[hour(fresh)]).not.toBeNull(); expect(f.fu[hour(fresh) + 1]).not.toBeNull(); expect(quiet.fu[hour(fresh)]).toBeGreaterThan(0);
  });
});
