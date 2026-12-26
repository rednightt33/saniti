/* EXEC-CHART-PATTERNS F3: the page's only data path, edge-bff's /api/pattern-scan/v1 routes on this origin with this EDGE
   session (verification/pattern_scan/CONTRACT.md section 3), as the Broker P&L page's api.ts:
     POST /scan {timeframes, profile}   a scan of the market: 200 done (the stored results while they are of the newest
                                        data) or 202 running (its progress); the write carries the session's CSRF token
                                        (shared/edge-session.ts send)
     GET  /scan/{key}                   the same shapes for the key a POST gave (polled while 202; 404 after a restart:
                                        the page posts again)
     GET  /stored?timeframes=&profile=  CP56: the stored results as they are (the page shows them when it opens); state
                                        "none" when none is stored
     GET  /candles?profile=&<timeframe>=<stocks>   CP241: the candles the first view of these stocks' patterns needs, kept
                                        since the scan; read for the rows in view before a click (ahead.ts)
     /api/terminal/v1/reference/logos, /logo/<T>   the Terminal's issuer logos (shared/issuer-logos.ts)
   The chart's candles (CP70 B, the user 2026-12-18: "B"): no longer the worker's /bars (which waited for a sleeping worker)
   but the stock's published files through terminal-api, the path the Terminal reads: POST /api/terminal/v1/bundle
   {ticker, datasets: ['price'], packs: true} for 1D (the daily rows), {ticker, datasets: [], packs: true, timeframe} for 15m,
   1h and 4h (the intraday parts, keyed by their open time with the answer's utc_offset_seconds); each file read by its
   content (shared/reference-file.ts: the browser's file cache, checked against the announced sha256 and size) and decoded
   by the Terminal's own code (shared/price-rows.ts). A dataset the plan does not hold answers locked: its message.
   A refusal keeps edge-bff's {error: {code, field, message, details}}: the page shows its message, which names the fix; a
   timeframe the publication does not serve (400 TIMEFRAME_UNAVAILABLE, details {timeframes, served}) is left out and the
   others are screened (runServedScan, CP76). */
import { accessText, edge, isAccessRefusal, readError } from '../../shared/edge-session.ts';
import { pageAhead, pageRead } from '../../shared/opening-ask.ts';   // UD647: a read the shell sent ahead is taken, and noted for the next opening
import { issuerLogoSrc, readIssuerLogos } from '../../shared/issuer-logos.ts';
import { barRows, priceRows, type PriceRow } from '../../shared/price-rows.ts';
import { readReferenceBytes, refCache, referenceJson, type RefAnswer, type RefCache } from '../../shared/reference-file.ts';
import { warmDelay } from '../../shared/warming.ts';
import { historyBars } from './model.ts';
import type { Bars, KeptCandles, PatternScanApi, Profile, Result, ScanAnswer, Shares, Tf } from './types.ts';

/* UD647 (shared/opening-ask.ts): the reads this page makes through the session client while it opens are taken from the shell
   when it sent them ahead, and noted for the next opening */
edge.ahead = pageAhead();

export class PatternScanError extends Error {
  constructor(public code: string, message: string, public status: number, public field?: string,
    public retryAfter: number | null = null, public details: Record<string, unknown> | null = null) { super(message) }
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
  throw new PatternScanError(e?.code || `HTTP_${r.status}`, e?.message || UNAVAILABLE, r.status, e?.field, info.retryAfter ?? null,
    e?.details && typeof e.details === 'object' ? e.details : null);
}
async function get<T>(url: string): Promise<T> {
  let r: Response;
  try { r = await pageRead(url, { credentials: 'same-origin', headers: { accept: 'application/json' } }) }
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

/* ---------- CP70 B: the candles from the stock's published files (the Terminal's path) ---------- */
export const TERMINAL = '/api/terminal/v1';
/** the window the chart draws: about a year (15m: 1,500 bars, about 67 sessions) */
export const CHART_BARS: Record<Tf, number> = { '1D': 250, '4h': 500, '1h': 1500, '15m': 1500 };
/** D5 (EXEC-REFINE-23DEC, the user 2026-12-23): the window reaches back to what the first view shows before the pattern
    (model.ts historyBars) and FROM_PAD bars more; at most MOST_BARS (a daily pattern on 15m candles: every frame of a glide
    draws the candles in view, PAGE_PERFORMANCE section 1) */
const FROM_PAD = 10;
export const MOST_BARS = 6000;
/** the newest window of rows; further back when a pattern that starts at `from` needs it for the history of its first view:
    its length is not known here, so it is taken as the most it can be, from its start to the newest bar */
export function windowRows<T extends { d: string }>(rows: T[], tf: Tf, from: string | null = null): T[] {
  const n = rows.length; let a = Math.max(0, n - CHART_BARS[tf]);
  if (from) { let i = 0; while (i < n && rows[i].d < from) i++; a = Math.max(0, n - Math.max(MOST_BARS, CHART_BARS[tf]), Math.min(a, i - historyBars(n - i) - FROM_PAD)) }
  return rows.slice(a);
}
/** a file's key as the rows of a pattern write it: a date, or 'YYYY-MM-DD HH:MM' WIB (the files' 'YYYY-MM-DDTHH:MM') */
export const rowKeyOf = (d: string) => (d.length > 10 ? d.slice(0, 10) + ' ' + d.slice(11, 16) : d);
/** the rows (oldest first) as the chart's bars, `held` the bars the data holds */
export function barsOf(ticker: string, tf: Tf, rows: PriceRow[], from: string | null): Bars {
  const keyed = rows.map(r => ({ ...r, d: rowKeyOf(r.d) })), w = windowRows(keyed, tf, from);
  return { ticker, tf, t: w.map(r => r.d), o: w.map(r => r.o), h: w.map(r => r.h), l: w.map(r => r.l), c: w.map(r => r.c), v: w.map(r => r.v), held: keyed.length };
}
const LOCK_NAME: Record<string, string> = { 'terminal.dataset:intraday': 'Intraday charts', 'terminal.dataset:price': 'Price data', 'terminal.history_days': 'The history these candles need' };
/** a dataset the plan does not hold: the shell's words for it (static/edge-labels.js locked, as the Terminal's lock box) */
export function lockedText(capability: string | undefined, tf: Tf): string {
  let L: any = null;
  try { L = (parent as any)?.EdgeLabels?.locked } catch { L = null }
  const name = (L?.features?.[capability || ''] as string) || LOCK_NAME[capability || ''] || 'This data';
  const title = (typeof L?.upgradeTitle === 'string' ? L.upgradeTitle : '{name} is not in your plan').replace('{name}', name);
  return `${title}. ` + (tf === '1D' ? 'Your EDGE plan does not include this yet.' : `The ${tf} candles need it; choose 1D in Candles to see the pattern on daily candles.`);
}
const READ_FAILED = 'The bars could not be read. Try again in a minute.';
const CHECK_FAILED = 'A data file did not match its published checksum; reload the page.';
let files: RefCache | null = null;
/** one stock's candles of `tf` from its published files; `read` reads one announced file's bytes (a test passes its own) */
export async function bundleBars(ticker: string, tf: Tf, from: string | null = null,
  read: (a: RefAnswer) => Promise<Uint8Array> = a => readReferenceBytes(a, files ||= refCache())): Promise<Bars> {
  const intraday = tf !== '1D';
  const a = await post<any>(`${TERMINAL}/bundle`, intraday ? { ticker, datasets: [], packs: true, timeframe: tf } : { ticker, datasets: ['price'], packs: true });
  const ds = a?.datasets?.[intraday ? 'intraday' : 'price'];
  if (ds?.locked === true) throw new PatternScanError('LOCKED', lockedText(ds.capability, tf), 403);
  const list: RefAnswer[] = Array.isArray(ds?.files) ? ds.files.filter((f: any) => f && typeof f.url === 'string').map((f: any) => ({ url: f.url, sha256: f.sha256 ?? null, bytes: f.bytes ?? null })) : [];
  let docs: any[];
  try { docs = await Promise.all(list.map(f => read(f).then(referenceJson))) }
  catch (e) { throw new PatternScanError('DATA_UNAVAILABLE', /announced bytes/.test(String((e as Error)?.message)) ? CHECK_FAILED : READ_FAILED, 0) }
  const rows = intraday ? barRows(docs, Number(ds?.utc_offset_seconds) || 0) : priceRows(docs);
  return barsOf(ticker, tf, rows, from);
}

/** one address for the stocks of every timeframe, short enough for the door that sends a page's reads with the click (shared/opening-ask.ts READ) */
export const candlesUrl = (profile: Profile, asked: Partial<Record<Tf, string[]>>) => `${BASE}/candles?profile=${profile}` + Object.entries(asked).map(([tf, t]) => `&${tf}=${(t as string[]).map(enc).join(',')}`).join('');

export const live: PatternScanApi = {
  scan: (timeframes: Tf[], profile: Profile) => post<ScanAnswer>(`${BASE}/scan`, { timeframes, profile }),
  poll: (key: string) => get<ScanAnswer>(`${BASE}/scan/${enc(key)}`),
  stored: (timeframes: Tf[], profile: Profile) => get<(ScanAnswer & { stored?: Record<string, { fresh?: boolean | null }> }) | { state: 'none' }>(`${BASE}/stored?timeframes=${enc(timeframes.join(','))}&profile=${enc(profile)}`)
    .then(a => (a && a.state === 'done' ? { result: a.result, stale: timeframes.filter(t => !a.result.timeframes[t] || a.stored?.[t]?.fresh === false) } : null)),
  bars: (ticker: string, tf: Tf, from?: string | null) => bundleBars(ticker, tf, from ?? null),
  candles: (profile: Profile, asked: Partial<Record<Tf, string[]>>) => get<KeptCandles>(candlesUrl(profile, asked)),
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

/** the bars of one stock on one timeframe, read once per page (a failed read is asked again next time); a service still
    starting (503 WARMING or SCREENER_NOT_READY) is waited for */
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
    replaced. A poll the server could not answer (5xx, or no answer) is asked again, POLL_AGAIN times in a row at most: the worker goes
    on meanwhile, and one lost answer ended a screen of minutes (ERRORS M1430) */
export const POLL_AGAIN = 4;
export async function runScan(api: PatternScanApi, timeframes: Tf[], profile: Profile, progress: (p: number, by?: Shares) => void,
  cancelled: () => boolean = () => false, waitMs = 700) {
  let a = await api.scan(timeframes, profile), again = true, lost = 0;
  while (a.state === 'running') {
    progress(a.progress, a.timeframes);
    await new Promise(r => setTimeout(r, waitMs));
    if (cancelled()) return null;
    try { a = await warmRead(() => api.poll(a.key)); lost = 0 }
    catch (e) {
      const status = e instanceof PatternScanError ? e.status : 0;
      if (again && status === 404) { again = false; a = await api.scan(timeframes, profile); continue }
      if ((status === 0 || status >= 500) && ++lost <= POLL_AGAIN) { await new Promise(r => setTimeout(r, waitMs * 2 ** lost)); continue }
      throw e;
    }
  }
  progress(1);
  return a.result;
}

/** CP76: the timeframes of `asked` a refusal says the publication does not serve (400 TIMEFRAME_UNAVAILABLE: the ones
    outside its `details.served`, else its `details.timeframes`); [] for any other refusal */
export function unservedOf(e: unknown, asked: Tf[]): Tf[] {
  if (!(e instanceof PatternScanError) || e.code !== 'TIMEFRAME_UNAVAILABLE' || !e.details) return [];
  const named = Array.isArray(e.details.timeframes) ? e.details.timeframes : null, served = Array.isArray(e.details.served) ? e.details.served : null;
  return asked.filter(t => (served ? !served.includes(t) : named ? named.includes(t) : false));
}

/** CP76 (the user 2026-12-18: "Diubah: halaman tetap memindai timeframe yang tersedia, lalu menulis bahwa 15m sedang tidak
    ada"): a screen of the timeframes chosen; a timeframe the publication does not serve (400 TIMEFRAME_UNAVAILABLE, before
    the worker or from it) is left out and the others are screened again, so a day without 15m still screens 1h, 4h and 1D.
    `missing`: the timeframes left out, in the page's order. When none of the chosen is served, the refusal reaches the page
    (its message names the ones that are). null: a newer screen replaced this one. */
export async function runServedScan(api: PatternScanApi, timeframes: Tf[], profile: Profile, progress: (p: number, by?: Shares) => void,
  cancelled: () => boolean = () => false, waitMs = 700): Promise<{ result: Result; missing: Tf[] } | null> {
  let tfs = timeframes.slice();
  const missing: Tf[] = [];
  for (;;) {
    try {
      const result = await runScan(api, tfs, profile, progress, cancelled, waitMs);
      return result ? { result, missing: timeframes.filter(t => missing.includes(t)) } : null;
    } catch (e) {
      const off = unservedOf(e, tfs);
      if (!off.length || off.length === tfs.length) throw e;
      missing.push(...off); tfs = tfs.filter(t => !off.includes(t));
      if (cancelled()) return null;
      progress(0);
    }
  }
}
