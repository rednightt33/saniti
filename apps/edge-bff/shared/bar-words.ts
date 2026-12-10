/* EXEC-MULTI-TIMEFRAME (ERRORS M632): how a count of bars is written on the Screener and the Backtest pages. The pages'
   words and the catalog's own (option labels such as "SMA rising (vs 5 sessions ago)", measures such as "Change over N
   sessions", fields such as "Sessions back") count a condition's bars in sessions, the stock's trading days, which is
   right on daily only; a condition that reads an intraday timeframe counts the bars of that timeframe. One rewrite where
   a text is shown beside the timeframe its condition reads, so every label, help, error and cell text, the catalog's
   own included and any added later, follows without a list of words:
     "5 sessions ago" -> "5 bars ago", "20-session EMA" -> "20-bar EMA", "Sessions back" -> "Bars back",
     "the stock's own trading sessions" -> "the stock's own bars".
   The timeframe itself is named beside the text (the card's "on 1h bars", its chip, the column's tag). Daily, or no
   timeframe, returns the text as it is, so a daily condition reads exactly as before. A daily-only reference (Flow, a
   cross-section, a rank, a stock attribute) always reads daily, so its "broker sessions" are never rewritten. Display
   only: no figure depends on it. */

/** the daily timeframe's key (the backtest core's timekey.ts DAILY) */
const DAILY = 'daily';

/** `text` as it reads for a condition on timeframe `tf`: unchanged on daily (or without one), its sessions written as
    bars on an intraday timeframe */
export function onTimeframe(text: string, tf: string | null | undefined): string {
  if (!text || !tf || tf === DAILY) return text;
  return text
    .replace(/\btrading ([sS])ession(s?)\b/g, (_m, _s: string, pl: string) => `bar${pl}`)
    .replace(/\b([sS])ession(s?)\b/g, (_m, s: string, pl: string) => `${s === 'S' ? 'B' : 'b'}ar${pl}`);
}
