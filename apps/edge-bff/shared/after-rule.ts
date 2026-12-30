/* What a signal of the past would have made, in one place: the service's test over every stock (apps/screener-table src/after.ts) and the boxes of a test on the Terminal's chart (ai_screener/src/over-past.ts, EXEC UD1034 stage 2) both read it here,
   so a case told beside the chart is the case the Screener counts. A signal is known after its close: it is bought at the open of the next candle, and sold at a close, a target or a stop. No costs. */
export interface Prices { O: ArrayLike<number | null>; H: ArrayLike<number | null>; L: ArrayLike<number | null>; C: ArrayLike<number | null>; V: ArrayLike<number | null> }
/** A day of one price alone, so far above the close before: held at the upper limit from the open on, where nobody sells. Its open cannot be bought, and counting it as bought flattered every breakout (36 of 2,866 signals, up 37% on average; ERRORS M1676).
    The narrowest limit of the exchange is 10%, and a tick less of a low price */
const LOCKED = 1.09;
/** held at its upper limit from the open of the next candle on: nobody could buy */
export const locked = (b: Prices, i: number, n: number): boolean => i + 1 < n && b.H[i + 1] === b.L[i + 1] && b.O[i + 1]! >= b.C[i]! * LOCKED;
/** what the next candle opens at, or 0 where it cannot be bought: there is none yet, it did not trade, or it was held at its limit */
export const nextOpen = (b: Prices, i: number, n: number): number => i + 1 < n && !locked(b, i, n) && (b.O[i + 1] ?? 0) > 0 && (b.V[i + 1] ?? 0) > 0 ? b.O[i + 1]! : 0;
/** the return in % over so many candles held, sold at the close of the last */
export const heldFor = (b: Prices, i: number, buy: number, h: number): number => (b.C[i + h]! / buy - 1) * 100;
/** the first candle held, 1 the one bought on, on which it stood so much higher; 0: on none of them */
export function touched(b: Prices, i: number, buy: number, least: number, h: number, n: number): number { for (let j = i + 1; j <= Math.min(n - 1, i + h); j++) if (b.H[j]! / buy - 1 >= least / 100 - 1e-9) return j - i; return 0 }
/** Sold at the target or the stop, whichever comes first, or at the close of the last candle held (`how`: 0 the target, 1 the stop, 2 neither). A candle does not tell which of two in it came first: it counts as the stop. One that opens past either is sold at that open */
export interface Ended { r: number; k: number; how: 0 | 1 | 2; both: boolean }
export function ended(b: Prices, i: number, buy: number, target: number, stop: number, most: number): Ended {
  const up = buy * (1 + target / 100), dn = buy * (1 - stop / 100), near = 1e-9; for (let j = i + 1; j <= i + most; j++) { const o = j > i + 1 && (b.O[j] ?? 0) > 0 ? b.O[j]! : buy, k = j - i, u = b.H[j]! >= up * (1 - near), d = b.L[j]! <= dn * (1 + near);
    if (o <= dn) return { r: (o / buy - 1) * 100, k, how: 1, both: false }; if (o >= up) return { r: (o / buy - 1) * 100, k, how: 0, both: false }; if (d) return { r: -stop, k, how: 1, both: u }; if (u) return { r: target, k, how: 0, both: false } } return { r: heldFor(b, i, buy, most), k: most, how: 2, both: false };
}
