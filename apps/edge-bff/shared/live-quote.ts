/* EXEC-TERMINAL-ALERTS A7 (the user 2026-12-17: "327 A" live prices in the Terminal's Watchlist panel, "7B" the Watchlist
   page too): the one rule both pages use to show a list's live quotes over the published daily closes
   (WATCHLIST_FORMULAS.md section 3).

   - A quote (edge-bff GET /api/v1/live/quotes, app/live_prices.py quote_of) is a ticker's newest daily bar in Redis: its
     day, its close (the last price), and the day and, when Redis still holds it, the close of the bar it links to.
   - A quote is shown only when its day is after the published prices' date; on that date or before, the published close
     is the final one and stays.
   - The change is measured against the close of the session before the quote's day: the one Redis holds, else the
     published close when its date is that session (after a weekend Redis no longer holds Friday's bar). When neither is
     that session's close (the published file is older), the price is shown without a change, never a change across two
     sessions.
   - The words say the data's delay as the Terminal's badge does (SY14 A): "Delayed 10 min · updated 14:35 WIB".
   The page asks again every QUOTE_POLL_MS while it is seen (pollQuotes); without the live prices right (401, 403) or the
   route (404) it stops and the page keeps the published closes. */

export const QUOTE_POLL_MS = 30_000;
const RETRY_MS = 60_000;                 // after a 503 or a network error: the next try
/** ERRORS R2-05: live figures kept through one failed answer while they are this young (two polls), so a single hiccup does
    not drop every row to the close and back; older, they go (R-04) */
export const QUOTE_GRACE_MS = 75_000;

export interface LiveQuote {
  t: string; day: string; c: number; st: 'live' | 'closed';
  prev_day: string | null; prev_c: number | null; at_ms: number | null; delay_s: number | null;
}
/** a ticker's published daily close and the date of the published prices ('' when not loaded) */
export interface Published { last: number | null; through: string }
export interface QuoteFigures { last: number; chg: number | null; pct: number | null; day: string; at_ms: number | null; delay_s: number | null }

/** The figures a quote gives over the published close, or null when the published close stands (no quote, or the
 * quote's day is not after the published date). */
export function quoteFigures(q: LiveQuote | null | undefined, pub: Published): QuoteFigures | null {
  if (!q || !Number.isFinite(q.c)) return null;
  if (pub.through && q.day <= pub.through) return null;
  const prev = q.prev_c ?? (q.prev_day != null && q.prev_day === pub.through ? pub.last : null);
  const chg = prev != null ? q.c - prev : null;
  const pct = prev ? (q.c / prev - 1) * 100 : null;
  return { last: q.c, chg, pct, day: q.day, at_ms: q.at_ms, delay_s: q.delay_s };
}

const WIB = new Intl.DateTimeFormat('en-GB', { timeZone: 'Asia/Jakarta', hour: '2-digit', minute: '2-digit', hourCycle: 'h23' });

/** The words of the shown quotes' time: the newest update and the largest delay among them, as the Terminal's badge
 * (liveCandles.ts badgeText): "Delayed 10 min · updated 14:35 WIB", "Live · updated 14:35 WIB" without a delay. */
export function quoteWords(shown: QuoteFigures[]): string {
  if (!shown.length) return '';
  const at = Math.max(...shown.map(f => f.at_ms ?? 0)), delays = shown.map(f => f.delay_s).filter((d): d is number => d != null);
  const delay = delays.length ? Math.max(...delays) : null;
  const when = at > 0 ? ` · updated ${WIB.format(new Date(at))} WIB` : '';
  return delay != null && delay > 0 ? `Delayed ${Math.round(delay / 60)} min${when}` : `Live${when}`;
}

/** The quotes of `tickers`, asked now and every QUOTE_POLL_MS while the page is seen; onQuotes gets them by ticker.
 * Stops for good without the right or the route (401, 403, 404: onOff); a 503 or a network error waits RETRY_MS.
 * Returns stop(). */
export function pollQuotes(tickers: string[], onQuotes: (q: Map<string, LiveQuote>) => void, onOff: () => void = () => {}): () => void {
  let timer: ReturnType<typeof setTimeout> | null = null, stopped = !tickers.length, inFlight = false, okAt = 0;
  const failed = () => { if (!stopped && Date.now() - okAt > QUOTE_GRACE_MS) onQuotes(new Map()) };
  const url = `/api/v1/live/quotes?tickers=${tickers.map(encodeURIComponent).join(',')}`;
  const later = (ms: number) => { if (!stopped) timer = setTimeout(tick, ms) };
  async function tick() {
    timer = null;
    if (stopped || inFlight) return;
    if (document.visibilityState === 'hidden') return;          // asked again when the page is seen (onVisible)
    inFlight = true;
    try {
      const r = await fetch(url, { credentials: 'same-origin', headers: { accept: 'application/json' } });
      if (r.status === 401 || r.status === 403 || r.status === 404) { stop(); onOff(); return }
      // ERRORS R-04: a failed answer, or the route saying the live prices are off, leaves no old live figure on the screen:
      // the page goes back to the published closes (and their date) until the live prices answer again
      if (!r.ok) { failed(); later(RETRY_MS); return }
      const body = await r.json() as { quotes?: LiveQuote[]; live?: boolean };
      if (!stopped) onQuotes(body.live === false ? new Map() : new Map((body.quotes || []).map(q => [q.t, q])));
      okAt = body.live === false ? 0 : Date.now();
      later(QUOTE_POLL_MS);
    } catch { failed(); later(RETRY_MS) } finally { inFlight = false }
  }
  const onVisible = () => { if (document.visibilityState === 'visible' && !stopped && timer === null) void tick() };
  document.addEventListener('visibilitychange', onVisible);
  function stop() { stopped = true; if (timer !== null) clearTimeout(timer); timer = null; document.removeEventListener('visibilitychange', onVisible) }
  void tick();
  return stop;
}
