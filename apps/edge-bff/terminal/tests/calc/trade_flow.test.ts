// EXEC-TRADE-FLOW-IND (2026-12-24): the lab Flow indicators FL58-FL62 (Trade Flow · Net Ratio, Up-Day Net, Price Gap,
// Unexplained Move, Ticket Size Ratio), registered from src/lab/index.ts, against values computed by hand on a few made-up
// sessions and, for the regression of FL61, against a plain second implementation (INDICATOR_BETA_TO_LIVE.md "A lab Flow
// indicator", step 3). The page tests run the public build, whose registry leaves the lab entries out, so every call
// names the parameters it reads. The values of real stocks are compared with the study's (indicator_study/) by
// trade_flow_parity.test.ts, which runs only where the study's files are (they are market data, never in Git).
import { describe, expect, it } from 'vitest';
import '../../src/lab/index';
import { computeFlow, flowRows, tradeFlow, type FlowContext } from '../../src/calc/flow';

type Day = { d: string; bv: number; sv: number; bl: number; sl: number; bf?: number | null; sf?: number | null };
const dates = (n: number) => Array.from({ length:n }, (_, k) => new Date(Date.UTC(2026, 0, 5 + k)).toISOString().slice(0, 10));
function ctx(days: (Day | null)[], close: (number | null)[]): FlowContext {
  const D = dates(close.length), at = new Map(D.map((d, k) => [d, k]));
  const rows = days.flatMap((x, k) => x ? [{ ...x, d:D[k] }] : []);
  return { rows:flowRows([], D.length, () => -1), dates:D, close, volume:close.map(() => 1), insider:[], classification:{}, trade:tradeFlow(rows, D.length, d => at.get(d) ?? -1) };
}
const day = (bv: number, sv: number, bl = 0, sl = 0, bf: number | null = 1, sf: number | null = 1): Day => ({ d:'', bv, sv, bl, sl, bf, sf });

describe('the trade flow context', () => {
  it('adds the sessions of one candle and keeps a candle without a row empty', () => {
    const T = tradeFlow([{ d:'a', bv:1, sv:2, bl:3, sl:4, bf:5, sf:6 }, { d:'a', bv:10, sv:20, bl:30, sl:40, bf:50, sf:60 }, { d:'x', bv:9, sv:9, bl:9, sl:9 }], 3, d => d === 'a' ? 1 : -1);
    expect([...T.has]).toEqual([0, 1, 0]);
    expect([T.bv[1], T.sv[1], T.bl[1], T.sl[1], T.bf[1], T.sf[1]]).toEqual([11, 22, 33, 44, 55, 66]);
    expect(T.bv[0]).toBe(0);
  });
  it('no trade flow in the context: every output is empty, never 0', () => {
    const c = ctx([day(1, 1)], [100]); delete (c as any).trade;
    for (const id of ['FL58', 'FL59', 'FL60', 'FL61', 'FL62'])
      for (const s of Object.values(computeFlow(id, c, { window:1, slow_window:2, baseline:3, level:1.5 }))) expect(s).toEqual([null]);
  });
});

describe('FL58 Trade Flow · Net Ratio', () => {
  const c = ctx([null, day(60, 40), day(30, 70), null, day(0, 0), day(100, 0)], [1, 1, 1, 1, 1, 1]);
  it('100 x (B - S) / (B + S) over the window, by hand', () => {
    const o = computeFlow('FL58', c, { window:1, slow_window:2 });
    expect(o.value).toEqual([null, 20, -40, null, null, 100]);       // no row: empty; a row without a trade: no ratio
    /* slow over 2: [1,2] = (90 - 110) / 200; candle 3 has no row; [3,4] = 0 / 0; [4,5] = 100 / 100 */
    expect(o.slow).toEqual([null, null, -10, null, null, 100]);
  });
  it('a window that reaches before the first candle with trade flow has no value; a gap inside it adds nothing', () => {
    const o = computeFlow('FL58', c, { window:3, slow_window:4 });
    expect(o.value.slice(0, 3)).toEqual([null, null, null]);
    expect(o.value[4]).toBeCloseTo(100 * (30 - 70) / 100, 12);       // candles 2..4: 30/70, no row, 0/0
    expect(o.value[5]).toBeCloseTo(100, 12);                         // candles 3..5
    expect(o.slow[4]).toBeCloseTo(100 * (90 - 110) / 200, 12);       // candles 1..4
  });
});

describe('FL59 Trade Flow · Up-Day Net', () => {
  /* closes: -, up, down, flat, up, down, missing */
  const close = [100, 110, 105, 105, 120, 90, null];
  const c = ctx([day(1, 9), day(80, 20), day(10, 30), day(50, 50), day(30, 10), day(5, 15), day(7, 3)], close);
  it('the net ratio of the rising candles of the window, and of the falling ones', () => {
    const o = computeFlow('FL59', c, { window:4 });
    expect(o.value.slice(0, 3)).toEqual([null, null, null]);
    expect(o.value[3]).toBeCloseTo(100 * (80 - 20) / 100, 12);                    // candles 0..3: only candle 1 rose
    expect(o.down[3]).toBeCloseTo(100 * (10 - 30) / 40, 12);                      // only candle 2 fell
    expect(o.value[4]).toBeCloseTo(100 * ((80 - 20) + (30 - 10)) / 140, 12);      // candles 1..4: 1 and 4 rose
    expect(o.value[5]).toBeCloseTo(100 * (30 - 10) / 40, 12);                     // candles 2..5: candle 4
    expect(o.down[5]).toBeCloseTo(100 * ((10 - 30) + (5 - 15)) / 60, 12);         // candles 2 and 5
    expect(o.value[6]).toBeCloseTo(100 * (30 - 10) / 40, 12);                     // a missing close is neither up nor down
  });
  it('no rising candle in the window: no value', () => {
    const flat = ctx([day(1, 1), day(1, 1), day(1, 1)], [5, 5, 5]);
    expect(computeFlow('FL59', flat, { window:2 }).value).toEqual([null, null, null]);
    expect(computeFlow('FL59', flat, { window:2 }).down).toEqual([null, null, null]);
  });
});

describe('FL60 Trade Flow · Price Gap', () => {
  it('each candle its buy average over its sell average, weighted by the traded Rupiah, in %', () => {
    /* candle 0: 1,020 / 1,000 - 1 = 2 %, weight 2,020,000; candle 1: 505 / 500 - 1 = 1 % (after a 1:2 split), weight 505,000 + 250,000;
       candle 2: no lots on the sell side, left out */
    const c = ctx([day(1_020_000, 1_000_000, 1000, 1000), day(505_000, 250_000, 1000, 500), day(400, 0, 4, 0)], [1, 1, 1]);
    const o = computeFlow('FL60', c, { window:1 }).value;
    expect(o[0]).toBeCloseTo(2, 10); expect(o[1]).toBeCloseTo(1, 10); expect(o[2]).toBeNull();
    const w = computeFlow('FL60', c, { window:3 }).value;
    expect(w.slice(0, 2)).toEqual([null, null]);
    expect(w[2]).toBeCloseTo(100 * (0.02 * 2_020_000 + 0.01 * 755_000) / (2_020_000 + 755_000), 10);
  });
});

describe('FL62 Trade Flow · Ticket Size Ratio', () => {
  it('Rupiah per buy trade over Rupiah per sell trade, each summed over the window first', () => {
    const c = ctx([day(1000, 600, 0, 0, 10, 3), day(3000, 400, 0, 0, 10, 2), day(500, 500, 0, 0, null, 5), day(100, 100, 0, 0, 2, 0)], [1, 1, 1, 1]);
    const o = computeFlow('FL62', c, { window:1 }).value;
    expect(o[0]).toBeCloseTo((1000 / 10) / (600 / 3), 12);
    expect(o[2]).toBeNull();                                          // a count the source lacks: no value
    expect(o[3]).toBeNull();                                          // no sell trade: no ratio
    const w = computeFlow('FL62', c, { window:2 }).value;
    expect(w[1]).toBeCloseTo((4000 / 20) / (1000 / 5), 12);
    expect(w[2]).toBeNull();                                          // the window reads the candle without a count
  });
  it('ERRORS M1414: a missing count empties only the windows that read it, never the candles after them', () => {
    const c = ctx([day(1000, 600, 0, 0, 10, 3), day(500, 500, 0, 0, null, 5), day(100, 300, 0, 0, 2, 3), day(200, 100, 0, 0, 4, 1), day(50, 90, 0, 0, 5, 9)], [1, 1, 1, 1, 1]);
    const o = computeFlow('FL62', c, { window:2 }).value;
    expect(o.slice(0, 3)).toEqual([null, null, null]);
    expect(o[3]).toBeCloseTo((300 / 6) / (400 / 4), 12); expect(o[4]).toBeCloseTo((250 / 9) / (190 / 10), 12);
  });
});

describe('FL61 Trade Flow · Unexplained Move', () => {
  /* a second, plain implementation: for each candle the least-squares line of the F candles before it, the residual, the
     sum of the last W residuals over sd(y of the last F candles) x sqrt(W) */
  function plain(B: number[], S: number[], close: number[], W: number, F: number): (number | null)[] {
    const N = close.length, x = B.map((b, t) => b + S[t] > 0 ? (b - S[t]) / (b + S[t]) : 0);
    const y = close.map((c, t) => t === 0 ? 0 : Math.max(-35, Math.min(35, 100 * (c / close[t - 1] - 1))));
    const res: (number | null)[] = close.map(() => null);
    for (let k = F; k < N; k++) {
      const xs = x.slice(k - F, k), ys = y.slice(k - F, k), mx = xs.reduce((a, v) => a + v, 0) / F, my = ys.reduce((a, v) => a + v, 0) / F;
      const vx = xs.reduce((a, v) => a + (v - mx) ** 2, 0) / F, cov = xs.reduce((a, v, i) => a + (v - mx) * (ys[i] - my), 0) / F;
      if (vx > 1e-12) res[k] = y[k] - (my + (cov / vx) * (x[k] - mx));
    }
    return close.map((_, t) => {
      if (t < F + W - 1) return null;
      const part = res.slice(t - W + 1, t + 1); if (part.some(v => v === null)) return null;
      const ys = y.slice(t - F + 1, t + 1), my = ys.reduce((a, v) => a + v, 0) / F, sd = Math.sqrt(ys.reduce((a, v) => a + (v - my) ** 2, 0) / (F - 1));
      return sd > 0 ? (part as number[]).reduce((a, v) => a + v, 0) / (sd * Math.sqrt(W)) : null;
    });
  }
  /* made-up sessions from a fixed generator (no random source): flows and closes that vary */
  const N = 40; let seed = 7; const rnd = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
  const B = Array.from({ length:N }, () => Math.round(1000 + 9000 * rnd())), S = Array.from({ length:N }, () => Math.round(1000 + 9000 * rnd()));
  const close: number[] = [1000]; for (let t = 1; t < N; t++) close.push(Math.round(close[t - 1] * (1 + 0.04 * (rnd() - 0.5) + 0.02 * (B[t] - S[t]) / (B[t] + S[t]))));
  const c = ctx(B.map((b, t) => day(b, S[t])), close);
  it('equals the plain implementation on every candle, and is empty until its windows are full', () => {
    for (const [W, F] of [[5, 20], [1, 10], [3, 30]] as const) {
      const got = computeFlow('FL61', c, { window:W, baseline:F, level:1.5 }).value, want = plain(B, S, close, W, F);
      expect(got.slice(0, F + W - 1).every(v => v === null)).toBe(true);
      expect(got[F + W - 1]).not.toBeNull();
      got.forEach((v, t) => { if (want[t] === null) expect(v).toBeNull(); else expect(v as number).toBeCloseTo(want[t] as number, 9) });
    }
  });
  it('ERRORS M1404: a window cut from a longer history reads the close before it, as the whole history does', () => {
    const at = N - 26, cut = (before?: number | null) => ({ ...ctx(B.slice(at).map((b, t) => day(b, S[at + t])), close.slice(at)), ...(before === undefined ? {} : { before }) });
    for (const [id, p] of [['FL59', { window:3 }], ['FL61', { window:5, baseline:20, level:1.5 }]] as const) {
      const full = computeFlow(id, c, p).value.slice(at), got = computeFlow(id, cut(close[at - 1]), p).value;
      got.forEach((v, t) => { if (v !== null) expect(v, `${id} ${t}`).toBeCloseTo(full[t] as number, 9) });
      expect(got.at(-1), id).not.toBeNull();
      expect(got.some((v, t) => v !== null && v !== computeFlow(id, cut(), p).value[t]), id).toBe(true);   // without it the first move counts as none
    }
  });
  it('zone: 1 at or above the level, 2 at or below its negative, 0 inside', () => {
    const o = computeFlow('FL61', c, { window:1, baseline:10, level:0.5 });
    o.value.forEach((v, t) => expect(o.zone[t]).toBe(v === null ? null : v >= 0.5 ? 1 : v <= -0.5 ? 2 : 0));
    expect(new Set(o.zone.filter(v => v !== null)).size).toBe(3);    // the made-up sessions reach all three
  });
  it('a close that jumps more than 35 % counts as 35 %; a value never reads a later candle', () => {
    const jump = close.slice(); jump[30] = jump[29] * 3;
    const a = computeFlow('FL61', ctx(B.map((b, t) => day(b, S[t])), jump), { window:1, baseline:10, level:1.5 }).value;
    const capped = close.slice(); capped[30] = capped[29] * 1.35;
    const b = computeFlow('FL61', ctx(B.map((x, t) => day(x, S[t])), capped), { window:1, baseline:10, level:1.5 }).value;
    expect(a[30]).toBeCloseTo(b[30] as number, 9);
    const full = computeFlow('FL61', c, { window:5, baseline:20, level:1.5 }).value;
    for (const n of [25, 30, 39]) {
      const cut = computeFlow('FL61', ctx(B.slice(0, n + 1).map((x, t) => day(x, S[t])), close.slice(0, n + 1)), { window:5, baseline:20, level:1.5 }).value;
      expect(cut[n]).toBeCloseTo(full[n] as number, 12);
    }
  });
});
