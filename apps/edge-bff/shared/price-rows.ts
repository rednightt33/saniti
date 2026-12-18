/* The reading of a ticker's published price files, one code for every page that draws candles from them (EXEC-CHART-PATTERNS
   CP70 B, the user 2026-12-18: "B": the Pattern Scan page's candles come from the stock's published files through
   terminal-api, the same path the Terminal uses). Moved here from the Terminal (terminal/src/data/worker.ts priceRows,
   barRows; timeframe.ts barKey), which imports it back, so the two never read a file differently: the pages outside the
   Terminal are built without terminal/ (Dockerfile), with shared/. Pure: no DOM, no storage, no network. */

/** one candle: its key (a session date 'YYYY-MM-DD', or an intraday bar's open time 'YYYY-MM-DDTHH:MM' on the exchange's
    clock), its prices and its volume (null when the file has none) */
export interface PriceRow { d: string; o: number; h: number; l: number; c: number; v: number | null }
interface Columnar { columns?: string[]; [k: string]: any }

/* An intraday candle's key is its open time on the exchange's clock, 'YYYY-MM-DDTHH:MM': it sorts like the time, and its
   first ten characters are its session date, so every comparison with a session date keeps working. */
export function barKey(epochSeconds: number, offsetSeconds: number): string {
  return new Date((epochSeconds + offsetSeconds) * 1000).toISOString().slice(0, 16);
}

/** the daily price files (columns d,o,h,l,c,v) as rows with four finite prices, oldest first */
export function priceRows(docs: Columnar[]): PriceRow[] {
  const out: PriceRow[] = [];
  for (const doc of docs) {
    const { d, o, h, l, c, v } = doc;
    for (let k = 0; k < d.length; k++) {
      if ([o[k], h[k], l[k], c[k]].every(Number.isFinite)) out.push({ d:d[k], o:o[k], h:h[k], l:l[k], c:c[k], v:v ? v[k] : null });
    }
  }
  return out.sort((a, b) => a.d < b.d ? -1 : a.d > b.d ? 1 : 0);
}

/* EXEC-INTRADAY-FEATURES C3: intraday bars (columns t,o,h,l,c,v; t the bar's open in UTC seconds) as price rows keyed by
   their open time on the exchange's clock (barKey, `offset` its seconds east of UTC); the archive and the current period do
   not overlap */
export function barRows(docs: Columnar[], offset: number): PriceRow[] {
  const out: PriceRow[] = [];
  for (const doc of docs) {
    const { t, o, h, l, c, v } = doc;
    for (let k = 0; k < t.length; k++) {
      if ([o[k], h[k], l[k], c[k]].every(Number.isFinite)) out.push({ d:barKey(t[k], offset), o:o[k], h:h[k], l:l[k], c:c[k], v:v ? v[k] : null });
    }
  }
  return out.sort((a, b) => a.d < b.d ? -1 : a.d > b.d ? 1 : 0);
}
