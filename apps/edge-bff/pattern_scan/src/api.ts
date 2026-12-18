/* EXEC-CHART-PATTERNS F3: the page's only data path, edge-bff's /api/pattern-scan/v1 routes on this origin with this EDGE
   session (verification/pattern_scan/CONTRACT.md section 3), as the Broker P&L page's api.ts:
     POST /scan {timeframes, profile}   a scan of the market: 200 done (the stored results while they are of the newest
                                        data) or 202 running (its progress); the write carries the session's CSRF token
                                        (shared/edge-session.ts send)
     GET  /scan/{key}                   the same shapes for the key a POST gave (polled while 202; 404 after a restart:
                                        the page posts again)
     GET  /stored?timeframes=&profile=  CP56: the stored results as they are (the page shows them when it opens); state
                                        "none" when none is stored
     GET  /bars?ticker=&tf=             one stock's bars for the chart
     /api/terminal/v1/reference/logos, /logo/<T>   the Terminal's issuer logos (shared/issuer-logos.ts)
   A refusal keeps edge-bff's {error: {code, field, message}}: the page shows its message, which names the fix. */
import { accessText, edge, isAccessRefusal, readError } from '../../shared/edge-session.ts';
import { issuerLogoSrc, readIssuerLogos } from '../../shared/issuer-logos.ts';
import { warmDelay } from '../../shared/warming.ts';
import type { Bars, PatternScanApi, Profile, ScanAnswer, Tf } from './types.ts';

export class PatternScanError extends Error {
  constructor(public code: string, message: string, public status: number, public field?: string,
    public retryAfter: number | null = null) { super(message) }
}

export const BASE = '/api/pattern-scan/v1';
const OFFLINE = 'Pattern Scan could not reach EDGE. Check the connection and try again.';
const SIGNED_OUT = 'Your EDGE session ended. Sign in again, then open Pattern Scan.';
const UNAVAILABLE = 'The pattern scan service did not answer. Try again in a minute; nothing on this page changed.';

async function answer<T>(r: Response): Promise<T> {
  let body: any = null;
  try { body = await r.json() } catch { body = null }
  if (r.ok) return body as T;
  if (r.status === 401) throw new PatternScanError('SIGNED_OUT', SIGNED_OUT, 401);
  // a plan refusal keeps the session and is shown as its message (shared/edge-session.ts)
  const info = readError(r.status, body, r.headers.get('Retry-After')), e = body && typeof body.error === 'object' ? body.error : null;
  if (isAccessRefusal(info)) throw new PatternScanError(info.code, accessText(info) as string, r.status, e?.field);
  throw new PatternScanError(e?.code || `HTTP_${r.status}`, e?.message || UNAVAILABLE, r.status, e?.field, info.retryAfter ?? null);
}
async function get<T>(url: string): Promise<T> {
  let r: Response;
  try { r = await fetch(url, { credentials: 'same-origin', headers: { accept: 'application/json' } }) }
  catch { throw new PatternScanError('OFFLINE', OFFLINE, 0) }
  return answer<T>(r);
}
async function post<T>(url: string, body: unknown): Promise<T> {
  let r: Response;
  try { r = await edge.send(url, { method: 'POST', headers: { 'content-type': 'application/json', accept: 'application/json' }, body: JSON.stringify(body) }) }
  catch { throw new PatternScanError('OFFLINE', OFFLINE, 0) }
  return answer<T>(r);
}
const enc = encodeURIComponent;

export const live: PatternScanApi = {
  scan: (timeframes: Tf[], profile: Profile) => post<ScanAnswer>(`${BASE}/scan`, { timeframes, profile }),
  poll: (key: string) => get<ScanAnswer>(`${BASE}/scan/${enc(key)}`),
  stored: (timeframes: Tf[], profile: Profile) => get<ScanAnswer | { state: 'none' }>(`${BASE}/stored?timeframes=${enc(timeframes.join(','))}&profile=${enc(profile)}`)
    .then(a => (a && a.state === 'done' ? a.result : null)),
  bars: (ticker: string, tf: Tf, from?: string | null) => get<Bars>(`${BASE}/bars?ticker=${enc(ticker)}&tf=${enc(tf)}${from ? `&from=${enc(from)}` : ''}`),
  // the Terminal's issuer logos: the Watchlist's list and images (shared/issuer-logos.ts); a viewer without them sees
  // monograms (the reference answers a presigned URL on the bucket: the page's policy is the Watchlist's, app/main.py)
  logos: () => readIssuerLogos(() => get<{ url: string; sha256: string | null }>('/api/terminal/v1/reference/logos')).catch(() => ({})),
  logoSrc: issuerLogoSrc,
  nav: (route: string, ticker?: string) => {
    if (ticker) try { localStorage.setItem('ml.symbol', ticker) } catch { /* storage off: the Terminal opens on its own symbol */ }
    try { parent.postMessage({ type: 'edge-nav', route }, location.origin) } catch { /* not framed */ }
  },
};

const pause = (ms: number) => new Promise<void>(r => setTimeout(r, ms));

/** a read of the worker kept as loading while the worker starts (the user 2026-12-18: "Pattern Scan saja"; UD203's rule,
    shared/warming.ts): a 503 SCREENER_NOT_READY or WARMING is asked again after its Retry-After while the waits stay
    under WARM_WAIT_MS; any other refusal reaches the page at once */
export async function warmRead<T>(read: () => Promise<T>, sleep: (ms: number) => Promise<void> = pause): Promise<T> {
  for (let waited = 0; ;) {
    try { return await read() }
    catch (e) {
      const wait = e instanceof PatternScanError ? warmDelay(e.code, e.retryAfter, waited) : null;
      if (wait === null) throw e;
      waited += wait;
      await sleep(wait);
    }
  }
}

/** the bars of one stock on one timeframe, read once per page (a failed read is asked again next time); a worker still
    starting (asleep when the page opened) is waited for */
export function cachedBars(api: PatternScanApi, sleep: (ms: number) => Promise<void> = pause): (ticker: string, tf: Tf, from?: string | null) => Promise<Bars> {
  const kept = new Map<string, Promise<Bars>>();
  return (ticker, tf, from = null) => {
    // `from`: the pattern's first bar, so a pattern that starts past the chart's year is drawn whole (the worker reaches
    // back to it); one read per stock, timeframe and start
    const k = `${ticker}|${tf}|${from ?? ''}`;
    if (!kept.has(k)) kept.set(k, warmRead(() => api.bars(ticker, tf, from), sleep).catch(e => { kept.delete(k); throw e }));
    return kept.get(k) as Promise<Bars>;
  };
}

/** runs a scan to its end: POST, then GET the key while the worker answers 202 (`progress` gets its share, 0 to 1); a key
    the worker no longer knows (404, a restart) is posted again once. `cancelled` stops the polling of a scan a newer one
    replaced. */
export async function runScan(api: PatternScanApi, timeframes: Tf[], profile: Profile, progress: (p: number) => void,
  cancelled: () => boolean = () => false, waitMs = 700) {
  let a = await api.scan(timeframes, profile), again = true;
  while (a.state === 'running') {
    progress(a.progress);
    await new Promise(r => setTimeout(r, waitMs));
    if (cancelled()) return null;
    try { a = await warmRead(() => api.poll(a.key)) }
    catch (e) { if (again && e instanceof PatternScanError && e.status === 404) { again = false; a = await api.scan(timeframes, profile); continue } throw e }
  }
  progress(1);
  return a.result;
}
