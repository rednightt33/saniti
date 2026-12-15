// EXEC-ALPHA-SMI-MTF F0 (UD252; the user 2026-12-14: "Opsi B", "249 A / 250 A / 251 A"): the lab formula Alpha SMI
// Multitimeframe (src/lab/index.ts alphaSmiMtf, not registered until its registry row) and the alignment of calc/mtf.ts,
// against the user's Pine "Nic - SMI V4 (Custom Timeframe)" run on TradingView (tradingview/antm_smi_mtf_2026-12-14.json,
// IDX:ANTM): on a daily chart (SMI 1h, 4h, daily, their EMA and every alert bit) and on a 1h chart (4h and daily on the
// hours). Plus: a lower timeframe gives its last bar of the day (UD255 A), a higher one is read at its nominal close
// (UD256 A, UD183), a missing timeframe gives no value, and the value on bar t never reads a later bar.
import { describe, expect, it } from 'vitest';
import { alphaSmiMtf, smiOfBars, windowHighLow } from '../../src/lab/index';
import { closeKey, sessionEnds, type FrameBars, type MtfInput } from '../../src/calc/mtf';
import alpha from './tradingview/antm_alpha_2026-12-14.json';
import fx from './tradingview/antm_smi_mtf_2026-12-14.json';

type N = number | null;
const key = (t: number, intraday: boolean) => { const s = new Date((t + 7 * 3600) * 1000).toISOString(); return intraday ? s.slice(0, 16) : s.slice(0, 10) };
const D = alpha.bars, nD = D.c.length, TD = fx.daily_chart, mD = TD.t.length;
// the daily chart: the run's last dates from TradingView, earlier bars dated before any intraday bar
const dates = Array.from({ length: nD }, (_, i) => i >= nD - mD ? key(TD.t[i - (nD - mD)], false) : `1990-01-${String(1 + (i % 28)).padStart(2, '0')}`);
const frameOf = (b: { t: number[]; h: number[]; l: number[]; c: number[] }): FrameBars => ({ T: b.t.map(t => key(t, true)), O: b.c, H: b.h, L: b.l, C: b.c });
const H1 = frameOf(fx.bars_1h), H4 = frameOf(fx.bars_4h), DAILY: FrameBars = { T: dates, O: D.c, H: D.h, L: D.l, C: D.c };
const dailyChart = (frames: MtfInput['frames']) => ({ O: D.c, H: D.h, L: D.l, C: D.c, V: D.c.map(() => 1), T: dates,
  mtf: { base: 'daily', close: dates.map(d => d + '~'), frames } });
// the sessions' ends are the exchange's calendar (the Backtest reads them from the market's bars too): from the whole set
const ENDS = sessionEnds('1h', H1.T);
const hourlyChart = (cut = fx.bars_1h.t.length) => {
  const T = H1.T.slice(0, cut), ends = ENDS;
  return { O: (H1.C as number[]).slice(0, cut), H: (H1.H as number[]).slice(0, cut), L: (H1.L as number[]).slice(0, cut), C: (H1.C as number[]).slice(0, cut), V: T.map(() => 1), T,
    mtf: { base: '1h', close: T.map(k => closeKey(k, '1h', ends.get(k.slice(0, 10)))), ends, frames: { '4h': H4, daily: DAILY } } };
};

describe('Alpha SMI Multitimeframe against the Pine on TradingView', () => {
  it('daily chart: SMI 1h, 4h, daily and their EMA within 1e-9, every alert bit exact (the forming last bar left out)', () => {
    const o = alphaSmiMtf(dailyChart({ '1h': H1, '4h': H4 }) as any, {}), bits = fx.flag_bits;
    for (let j = 5; j < mD - 1; j++) {                       // from the 5th bar: the 1h bars start four sessions before
      const i = nD - mD + j;
      for (const [tv, ours] of [['smi1', 'smi1'], ['smi2', 'smi2'], ['smi3', 'smi3'], ['e1', 'smi1_ema'], ['e2', 'smi2_ema'], ['e3', 'smi3_ema']] as const)
        expect(Math.abs((o[ours][i] as number) - (TD as any)[tv][j])).toBeLessThan(1e-9);
      expect(bits.reduce((s, k, b) => s + (o[k][i] ? 1 << b : 0), 0)).toBe(TD.flags[j]);
    }
  });
  it('1h chart: the 4h value on every hour and the daily value from the session\'s last hour, as TradingView', () => {
    const B = hourlyChart(), o = alphaSmiMtf(B as any, {}), T = fx.hourly_chart;
    T.t.forEach((t, j) => {
      const i = B.T.indexOf(key(t, true));
      expect(Math.abs((o.smi1[i] as number) - T.smi1[j])).toBeLessThan(1e-9);
      expect(Math.abs((o.smi2[i] as number) - T.smi2[j])).toBeLessThan(1e-9);
      if (j < T.t.length - 1) expect(Math.abs((o.smi3[i] as number) - T.smi3[j])).toBeLessThan(1e-9);   // the last: today's daily bar formed after the fetch
    });
  });
});

describe('Alpha SMI Multitimeframe rules', () => {
  it('a lower timeframe on a daily bar reads the last bar of that session (UD255 A)', () => {
    const o = alphaSmiMtf(dailyChart({ '1h': H1, '4h': H4 }) as any, {}), { smi } = smiOfBars(H1.H, H1.L, H1.C, 10, 3, 3);
    for (const i of [nD - 3, nD - 2]) {
      const last = H1.T.map((k, j) => [k, j] as const).filter(([k]) => k.slice(0, 10) === dates[i]).pop()!;
      expect(o.smi1[i]).toBe(smi[last[1]]);
    }
  });
  it('a higher timeframe is read from its nominal close (UD256 A): the 09:00 4h bar from the 13:00 hour on', () => {
    const B = hourlyChart(), o = alphaSmiMtf(B as any, {}), { smi } = smiOfBars(H4.H, H4.L, H4.C, 10, 3, 3);
    // the 09:00 bar is read from the hour that closes at 13:00 or later, until the 13:00 bar is known at the session's end
    const day = B.T[B.T.length - 10].slice(0, 10), k4 = H4.T.indexOf(`${day}T09:00`), end = ENDS.get(day)!;
    let seen = 0;
    for (let i = 0; i < B.T.length; i++) if (B.T[i].slice(0, 10) === day) {
      const c = B.mtf.close[i];
      if (c < `${day}T13:00`) expect(o.smi2[i]).toBe(smi[k4 - 1]);
      else if (c < end) { expect(o.smi2[i]).toBe(smi[k4]); seen++ }
      else expect(o.smi2[i]).toBe(smi[k4 + 1]);
    }
    expect(seen).toBeGreaterThan(0);
  });
  it('a timeframe the input does not hold gives no value; the others still do', () => {
    const o = alphaSmiMtf(dailyChart({ '4h': H4 }) as any, {});
    expect(o.smi1.every(v => v === null)).toBe(true);
    expect(o.smi2[nD - 2]).not.toBeNull();
    expect(o.both_os.every(v => v === null)).toBe(true);
  });
  it('without an input, the bars are daily: the daily timeframe has values, the intraday ones none', () => {
    const o = alphaSmiMtf({ O: D.c, H: D.h, L: D.l, C: D.c, V: D.c, T: dates } as any, {});
    expect(o.smi3[nD - 2]).not.toBeNull();
    expect([o.smi1, o.smi2].every(s => s.every(v => v === null))).toBe(true);
  });
  it('causal: on a 1h chart cut at bar t (its frames cut by what is known at t) the value on t is unchanged', () => {
    const full = alphaSmiMtf(hourlyChart() as any, {});
    for (const cut of [120, 200, 260]) {
      const B = hourlyChart(cut), t = cut - 1, at = B.mtf.close[t];
      const known = (f: FrameBars, tf: string, ends: Map<string, string>) => {
        const keep = f.T.filter(k => closeKey(k, tf, ends.get(k.slice(0, 10))) <= at).length;
        return { T: f.T.slice(0, keep), O: Array.from(f.O).slice(0, keep), H: Array.from(f.H).slice(0, keep), L: Array.from(f.L).slice(0, keep), C: Array.from(f.C).slice(0, keep) };
      };
      B.mtf.frames = { '4h': known(H4, '4h', B.mtf.ends), daily: known(DAILY, 'daily', B.mtf.ends) };
      const o = alphaSmiMtf(B as any, {});
      for (const k of Object.keys(full)) expect(o[k][t] as N).toBe(full[k][t] as N);
    }
  });
});

/* UD259 B (the user 2026-12-15): the highest high and lowest low of the last K bars come from two monotonic deques
   (windowHighLow); they equal the K-bar loop on every bar, with bars that lack a high or a low, flat runs and equal
   highs, at lengths 1 to longer than the series */
describe('smiOfBars window (monotonic deques, UD259 B)', () => {
  const loop = (H: number[], L: number[], K: number) => {
    const n = H.length, hh: N[] = new Array(n).fill(null), ll: N[] = new Array(n).fill(null);
    for (let i = K - 1; i < n; i++) {
      let h = -Infinity, l = Infinity, ok = true;
      for (let j = i - K + 1; j <= i; j++) { const a = H[j], b = L[j]; if (!Number.isFinite(a) || !Number.isFinite(b)) { ok = false; break } if (a > h) h = a; if (b < l) l = b }
      if (ok) { hh[i] = h; ll[i] = l }
    }
    return { hh, ll };
  };
  let seed = 7; const rnd = () => ((seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0) / 4294967296);
  it('equals the K-bar loop on random bars with gaps, flat runs and equal highs', () => {
    let compared = 0;
    for (let run = 0; run < 60; run++) {
      const n = 30 + Math.floor(rnd() * 300), H: number[] = [], L: number[] = [];
      let p = 100;
      for (let i = 0; i < n; i++) {
        p = rnd() < 0.2 ? p : Math.round(p * (1 + (rnd() - 0.5) * 0.06));
        const gap = rnd() < 0.03;
        H.push(gap ? NaN : p + Math.round(rnd() * 3)); L.push(gap && rnd() < 0.5 ? NaN : p - Math.round(rnd() * 3));
      }
      for (const K of [1, 2, 3, 10, 37, n, n + 5]) {
        const want = loop(H, L, K), got = windowHighLow(H, L, K);
        expect(got.hh).toEqual(want.hh); expect(got.ll).toEqual(want.ll);
        compared += want.hh.filter(v => v !== null).length;
      }
    }
    expect(compared).toBeGreaterThan(10000);
  });
});
