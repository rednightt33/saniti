/* EXEC-COIN-ALERTS UD1071 (the user 2026-12-30: "Ok agree", to "sentuhan ikut dihitung untuk semua pilihan kecuali Once per bar close"): a price that touched its level counts. The engine reads the last price about every 15
   seconds, so one that went there and came back in between was never seen (the audit of 2026-12-30, A5-1-F2, A5-5-F3), though the candle's high and low say it.

   The conditions are judged at the last price as before and, where they do not hold there, at the highest and at the lowest price since the alert began to be read: the same candles with that price as the newest one's close
   (Frame.what), every condition of the alert at that one price. So an average or a line beside the price is what it was at that moment, and of two conditions both must have held at once.
   A crossing is told as well when the price stands on the other side of where it was within the candle: up when it was at or below the line since then and is above it now. The candle's own rule, against the close before it,
   does not know that (made at 99 under a level of 100 after a close of 101, "Crossing Up" said nothing at 102).

   Read of the forming candle and of the one that closed since the last reading. Not for Once per bar close (a close is no touch), nor where the price is not what is compared: an RSI, a futures figure, a signal, a volume. */
import { readCondition } from './conditions.ts';
import type { AlertCondition } from './conditions.ts';
import type { GrammarLimits } from '../../backtest-worker/src/grammar.ts';
import type { Frame } from './market.ts';


/** a candle as an alert found it when it was first read: its key and its high, low and close then. What came before is no touch */
export interface Began { k: string; h: number; l: number; c: number }

const isObj = (x: unknown): x is Record<string, unknown> => !!x && typeof x === 'object' && !Array.isArray(x);
const isClose = (x: unknown): boolean => isObj(x) && (x.kind === 'price' ? x.field === 'close' : x.kind === 'transform' && (x.fn === 'gap' ? ((x.args as Record<string, unknown> | undefined)?.base ?? 'close') === 'close' : (x.fn === 'change' || x.fn === 'change_pct') && isClose(x.of)));
/** whether a condition compares the last price itself: with a number, a line or a drawing, or how far it moved */
export function readsPrice(c: AlertCondition): boolean {
  if (c.kind === 'drawing') return isClose(c.subject);
  const t = c.test as unknown as Record<string, unknown>, g = t.signal as Record<string, unknown> | undefined;
  return t.kind === 'state' ? isClose(t.lhs) || isClose(t.rhs) : t.kind === 'event' ? !!g && (isClose(g.lhs) || isClose(g.rhs)) : t.kind === 'channel' ? isClose(t.of) : t.kind === 'value' && isClose(t.metric);
}
/** the way a condition asks to be crossed: 1 up, -1 down, 0 either; null: it asks for no crossing */
function wayOf(c: AlertCondition): 1 | -1 | 0 | null {
  const t = c.kind === 'test' ? c.test as unknown as Record<string, unknown> : null, op = c.kind === 'drawing' ? c.op : t?.kind === 'event' ? (t.signal as { op?: string } | undefined)?.op : null;
  return op === 'crosses_above' ? 1 : op === 'crosses_below' ? -1 : op === 'crosses' ? 0 : null;
}

export interface Touch { /** the price at which every condition held */ price: number; value: number | null; target: number | null }
type Read = { on: boolean; side: number | null; value: number | null; target: number | null };

/** the candle's highest and lowest price the alert may count: all of it, or for the candle it began in (`began`) what came after */
export function reached(f: Frame, i: number, began: Began | undefined): { hi: number; lo: number } | null {
  const b = f.calc.bars, h = b.H[i], l = b.L[i], c = b.C[i]; if (![h, l, c].every(x => typeof x === 'number' && Number.isFinite(x))) return null;
  if (!began || began.k !== f.keys[i]) return { hi: h, lo: l };
  return { hi: Math.max(c, h > began.h ? h : began.c), lo: Math.min(c, l < began.l ? l : began.c) };
}

/** candle `i` judged at what its price reached, where the conditions do not hold at its last price; null: they did not hold there either */
export function touched(conditions: readonly AlertCondition[], f: Frame, i: number, began: Began | undefined, limits?: GrammarLimits): Touch | null {
  const at = reached(f, i, began); if (!at) return null; const last = f.calc.bars.C[i], n = (x: unknown) => typeof x === 'number' && Number.isFinite(x) ? x : null;
  const read = (price: number): Read[] => conditions.map((c, k) => {
    const r = readCondition(f.what(i, price), c, `conditions[${k}]`, { limits, prev: {}, from: i }), value = r.value ? n(r.value[i]) : null, target = typeof r.target === 'number' ? r.target : r.target ? n(r.target[i]) : null;
    return { on: r.signal[i] === 1, side: value === null || target === null ? null : Math.sign(value - target), value, target };
  });
  const ends = [at.hi, at.lo].filter(p => p !== last); if (!ends.length) return null; const made = ends.map(p => [p, read(p)] as const);
  for (const [price, r] of made) if (r.every(x => x.on)) return { price, value: r[0].value, target: r[0].target };
  // crossed within the candle: it was on one side since then and stands on the other now
  if (!conditions.some(c => wayOf(c) !== null)) return null;
  const now = read(last), over = conditions.map((c, k) => { const way = wayOf(c), s = now[k].side; if (now[k].on) return true; if (way === null || !readsPrice(c) || !s || way && s !== way) return false; return made.some(([, r]) => r[k].side !== null && r[k].side! * s <= 0) });
  return over.every(Boolean) ? { price: last, value: now[0].value, target: now[0].target } : null;
}

