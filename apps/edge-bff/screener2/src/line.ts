/* The line of a stock's newest closes in the table of the Screener: made once by the service with its table, drawn by the page. A close is one letter
   of 64 levels between the lowest and the highest of the days shown, so 30 days are 30 bytes of an answer that may hold hundreds of stocks. */
/** as long as the Watchlist's line (apps/terminal-publisher/watchlist.py TREND_SESSIONS) */
export const LINE_DAYS = 30;
const LEVELS = 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789-_';
export function lineOf(closes: readonly (number | null | undefined)[]): string {
  const xs = closes.filter((x): x is number => typeof x === 'number' && Number.isFinite(x)); if (xs.length < 2) return '';
  const lo = Math.min(...xs), hi = Math.max(...xs); return xs.map(x => LEVELS[hi === lo ? 32 : Math.round((x - lo) / (hi - lo) * 63)]).join('');
}
/** the line ends lower than it starts */
export const falls = (line: string): boolean => LEVELS.indexOf(line[line.length - 1]) < LEVELS.indexOf(line[0]);
/** the points of a polyline as wide as `w`, half a stroke inside `h` */
export function pointsOf(line: string, w: number, h: number): string {
  const n = line.length - 1; return [...line].map((c, i) => `${(i / n * w).toFixed(1)},${(1.5 + (63 - LEVELS.indexOf(c)) / 63 * (h - 3)).toFixed(1)}`).join(' ');
}
