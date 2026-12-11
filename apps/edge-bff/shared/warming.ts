/** UD203 (the user 2026-12-11: "Worker tidur saat sepi, dan dibangunkan begitu halaman Broker P&L atau Leaderboard
    dibuka"; ERRORS M656): a worker that sleeps when idle, or loads a page's data only when the page is opened, answers
    the first ask with 503 WARMING and a wait of seconds (app/terminal_access.py, WARMING_MAX_S). A page keeps such an ask
    as loading and asks again after the wait, at most WARM_TRIES times (about three minutes in all), then shows the
    failure. One rule for every page that reads a worker: a new one imports this instead of writing its own. */
export const WARMING = 'WARMING';
export const WARM_TRIES = 8;
/** the milliseconds to wait before asking again, or null: not a warming refusal, or the tries are used up */
export function warmDelay(code: string | undefined, retryAfter: number | null | undefined, tries: number): number | null {
  if (code !== WARMING || tries >= WARM_TRIES) return null;
  return Math.min(30, Math.max(1, Number(retryAfter) || 5)) * 1000;
}
