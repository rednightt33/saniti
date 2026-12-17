/* ERRORS M821 (the user's go 2026-12-17: "jalankan ini"): the ticker a page opens on, from what the person holds. The
   plan's `terminal.tickers` is a list of the tickers it may read, or no list (every ticker). The first candidate it holds
   wins, else the plan's own first ticker; undefined when none is held. One rule for the Terminal (terminal/src/data/live.ts,
   `guess` and the loaded ticker) and the Backtest (backtest/src/api/live.ts `opening`), so a page never draws a ticker
   the person cannot open and then another. */
export function openingTicker(candidates: readonly (string | null | undefined)[], held: unknown): string | undefined {
  const list = Array.isArray(held) ? held.filter((t): t is string => typeof t === 'string' && t !== '') : null;
  const holds = (t: string) => !list || list.includes(t);
  return [...candidates, list?.[0]].find((t): t is string => typeof t === 'string' && t !== '' && holds(t));
}
