/* EXEC-INDICATOR-BOARD: longer candles from the live 5-minute ones, so a table of many tickers in several timeframes holds one stream and not one for each timeframe. A coin trades all
   day and its clock is UTC; a stock's candles are cut at its sessions and are not made here. */
export interface Candles { t: number[]; o: number[]; h: number[]; l: number[]; c: number[]; v: number[] }

/** candles of `step` seconds from shorter ones, oldest first. `from`: the moment the shorter ones are known since; a candle that began before it is left out, never shown in part */
export function foldCandles(five: Candles, step: number, from: number): Candles {
  const out: Candles = { t:[], o:[], h:[], l:[], c:[], v:[] };
  for (let i = 0; i < five.t.length; i++) {
    const open = five.t[i] - five.t[i] % step, j = out.t.length - 1; if (open < from) continue;
    if (j < 0 || out.t[j] !== open) { out.t.push(open); out.o.push(five.o[i]); out.h.push(five.h[i]); out.l.push(five.l[i]); out.c.push(five.c[i]); out.v.push(five.v[i] || 0); continue }
    out.h[j] = Math.max(out.h[j], five.h[i]); out.l[j] = Math.min(out.l[j], five.l[i]); out.c[j] = five.c[i]; out.v[j] += five.v[i] || 0;
  }
  return out;
}
