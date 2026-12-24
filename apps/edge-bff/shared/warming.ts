/** UD203 (the user 2026-12-11: "Worker tidur saat sepi, dan dibangunkan begitu halaman Broker P&L atau Leaderboard
    dibuka"; ERRORS M656): a worker that sleeps when idle, or loads a page's data only when the page is opened, answers
    the first ask with 503 WARMING and a wait of seconds (app/terminal_access.py, WARMING_MAX_S). A page keeps such an ask
    as loading and asks again after the wait while the waits so far stay under WARM_WAIT_MS, then shows the failure.
    UD207 (EXEC-WAKE-FIXES, the user 2026-12-13: "UD207 percepat pemuatan"): the wait is counted in time, not in tries
    (before: 8 tries of 5 s, about 40 s, against a load measured at 34-47 s from a sleeping worker). One rule for every
    page that reads a worker: a new one imports this instead of writing its own. */
export const WARMING = 'WARMING';
/** the codes of a worker that is starting or still loading: edge-bff's WARMING, and SCREENER_NOT_READY, the 503 the
    screener-worker's protocol gives with its Retry-After and the pattern-worker speaks too (the Pattern Scan page's bars
    and its scan's key, the user 2026-12-18: "Pattern Scan saja") */
export const WARMING_CODES: readonly string[] = [WARMING, 'SCREENER_NOT_READY'];
/** the longest a page waits for a warming worker, its waits added up: 2 minutes (24 asks of 5 s) */
export const WARM_WAIT_MS = 120_000;
/** the milliseconds to wait before asking again, or null: not a warming refusal, or `waitedMs` (the waits so far of this
    ask) has reached WARM_WAIT_MS */
export function warmDelay(code: string | undefined, retryAfter: number | null | undefined, waitedMs: number): number | null {
  if (!code || !WARMING_CODES.includes(code) || waitedMs >= WARM_WAIT_MS) return null;
  return Math.min(30, Math.max(1, Number(retryAfter) || 5)) * 1000;
}
