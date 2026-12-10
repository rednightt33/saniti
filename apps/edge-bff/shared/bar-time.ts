/* EXEC-MULTI-TIMEFRAME F4 (the user's go 2026-12-07, "A - jalankan"): a bar's key as the time a lightweight-charts series
   takes, for every page that draws the Screener's or the Backtest's bars. A daily key 'YYYY-MM-DD' stays the business
   day string it always was. An intraday key 'YYYY-MM-DDTHH:MM' (the exchange's clock, the backtest core's timekey.ts
   barKey) becomes the seconds of that clock read as UTC, so the axis shows the exchange's hours whatever the viewer's
   time zone, and two keys keep their order. No chart import: the caller casts the result to the library's Time. */

const INTRADAY_KEY = /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}$/;
/** a bar key as a chart time: the date string of a daily key, the seconds of an intraday key's clock read as UTC; a key
    of any other shape is returned as it is (the chart refuses it as before, never a wrong time) */
export function chartTime(key: string): string | number {
  if (!INTRADAY_KEY.test(key)) return key;
  const t = Date.parse(`${key}:00Z`);
  return Number.isFinite(t) ? t / 1000 : key;
}
/** two chart times in order (a marker list sorted before the chart takes it): numbers by value, strings as text */
export const chartTimeOrder = (a: string | number, b: string | number): number =>
  typeof a === 'number' && typeof b === 'number' ? a - b : String(a) < String(b) ? -1 : String(a) > String(b) ? 1 : 0;
