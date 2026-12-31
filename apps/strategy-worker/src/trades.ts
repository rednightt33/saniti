/* What a signal would do and how a trade ends (HYPEUSDT_STRATEGIES.md 8.3; EXEC-STRATEGY-ENGINE E). A trade is its own stored
   prices: the end of an open trade never depends on the signal being found again (EXEC-STRATEGY-ENGINE D). */
import { HOUR, STEP, TF_S } from './bars.ts';
import type { Bars } from './bars.ts';
import type { Compiled, Signal } from './engine.ts';

export interface Plan { price: number; stop: number; dist_pct: number; target: number | null; emergency: number | null; too_far: boolean }
/** the prices of a trade bought (or sold short) at `price`: the stop lies at the extreme, at least min_pct away */
export function plan(c: Compiled, extreme: number, atr: number | null, price: number): Plan {
  const { stop: s, target, side } = c.setup, q = side === 'long' ? 1 : -1, near = price * (1 - q * s.min_pct / 100), stop = q > 0 ? Math.min(extreme, near) : Math.max(extreme, near), risk = q * (price - stop);
  return { price, stop, dist_pct: risk / price * 100, target: target === null ? null : 'r' in target ? price + q * target.r * risk : atr === null ? null : price + q * target.atr * atr,
    emergency: s.emergency_r === null ? null : price - q * s.emergency_r * risk, too_far: risk / price * 100 > s.max_pct };
}
/** the ATR a target reads: of the last closed candle of its timeframe at the signal's close */
export function atrAt(c: Compiled, i: number): number | null { const t = c.setup.target; if (t === null || !('atr' in t)) return null; const j = c.x.of(t.tf).at(i); return j < 0 ? null : c.x.atr(t.tf, t.length)[j] }

export type Why = 'target' | 'stop' | 'time' | 'emergency';
/** what a trade holds: `entry_t` the open of its first candle, `until` the moment the time limit ends */
export interface Held { side: 'long' | 'short'; entry_t: number; stop: number; target: number | null; emergency: number | null; close_tf: string; until: number }
export interface End { t: number; price: number; why: Why }
/** the first candle that ends the trade, or null. In one candle the emergency stop comes first (which of two prices was touched
    first is not known, so the worse one counts), then the target, the stop at the close of its timeframe, the time limit.
    `t` is the moment it ended: the close of that candle. */
export function end(b: Bars, h: Held): End | null {
  const q = h.side === 'long' ? 1 : -1, s = TF_S[h.close_tf], n = b.t.length; let i = 0;
  { let a = 0, z = n; while (a < z) { const m = (a + z) >> 1; if (b.t[m] < h.entry_t) a = m + 1; else z = m } i = a }
  for (; i < n; i++) {
    const t = b.t[i], bad = q > 0 ? b.l[i] : b.h[i], good = q > 0 ? b.h[i] : b.l[i], out = (price: number, why: Why): End => ({ t: t + STEP, price, why });
    if (h.emergency !== null && q * (bad - h.emergency) <= 0) return out(q > 0 ? Math.min(b.o[i], h.emergency) : Math.max(b.o[i], h.emergency), 'emergency');
    if (h.target !== null && q * (good - h.target) >= 0) return out(q > 0 ? Math.max(b.o[i], h.target) : Math.min(b.o[i], h.target), 'target');
    const ends = (t + STEP) % s === 0 || (i + 1 < n && Math.floor(b.t[i + 1] / s) !== Math.floor(t / s));
    if (ends && q * (b.c[i] - h.stop) < 0) return out(b.c[i], 'stop');
    if (t + STEP >= h.until) return out(b.c[i], 'time');
  }
  return null;
}
/** the same of the candle that still runs, `now` being the time (s): only what no later price of it can change, which is the emergency stop (or the target of a trade that has none), told when it is touched and not up to five
    minutes later (ERRORS M1918). Its target and its stop wait for the close, as `end` reads them */
export function endNow(f: { t: number; o: number; h: number; l: number }, h: Held, now: number): End | null {
  if (f.t < h.entry_t) return null; const q = h.side === 'long' ? 1 : -1, bad = q > 0 ? f.l : f.h, good = q > 0 ? f.h : f.l, out = (price: number, why: Why): End => ({ t: Math.floor(Math.min(f.t + STEP, Math.max(now, f.t))), price, why });
  if (h.emergency !== null) return q * (bad - h.emergency) <= 0 ? out(q > 0 ? Math.min(f.o, h.emergency) : Math.max(f.o, h.emergency), 'emergency') : null;
  return h.target !== null && q * (good - h.target) >= 0 ? out(q > 0 ? Math.max(f.o, h.target) : Math.min(f.o, h.target), 'target') : null;
}
/** a signal as a trade entered at `entry_t`, the open of the candle after it */
export function held(c: Compiled, p: Plan, entry_t: number): Held {
  return { side: c.setup.side, entry_t, stop: p.stop, target: p.target, emergency: p.emergency, close_tf: c.setup.stop.close_tf, until: entry_t + c.setup.hold_hours * HOUR };
}
/** every signal of the candles walked to its end with the book's own rules, without the emergency stop when `emergency` is false: the parity test's and the replay's */
export interface Replayed { signal: Signal; entry_t: number; price: number; stop: number; end: End | null; ret: number | null; r: number | null; skipped: boolean }
export function replay(c: Compiled, signals: readonly Signal[], fee: number, emergency = true): Replayed[] {
  const b = c.x.b, q = c.setup.side === 'long' ? 1 : -1;
  return signals.filter(s => s.i + 1 < b.t.length).map(s => {
    const atr = atrAt(c, s.i), p = plan(c, s.extreme, atr, b.o[s.i + 1]), skipped = plan(c, s.extreme, atr, b.c[s.i]).too_far || p.too_far, h = held(c, p, b.t[s.i + 1]);
    const e = skipped ? null : end(b, emergency ? h : { ...h, emergency: null }), ret = e ? q * (e.price / p.price - 1) - fee : null;
    return { signal: s, entry_t: h.entry_t, price: p.price, stop: p.stop, end: e, ret, r: ret === null ? null : ret / (p.dist_pct / 100), skipped };
  });
}
