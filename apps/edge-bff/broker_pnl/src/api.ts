/* EXEC-BROKER-PNL P5: the page's only data path, edge-bff's /api/v1/broker_pnl (and the beta's /api/v1/broker_pnl_lab)
   with this EDGE session, as the Corporate Actions page's (corp_actions/src/api.ts). A file is asked for with its sha256
   (the index names it), so a newer publication is a new URL; edge-bff answers gzip bytes with Content-Encoding gzip, so
   the browser hands the JSON over as it is. The POST routes carry the session's CSRF token (shared/edge-session.ts send). */
import { accessText, edge, isAccessRefusal, readError } from '../../shared/edge-session.ts';
import { pageAhead, pageRead } from '../../shared/opening-ask.ts';   // UD647: a read the shell sent ahead is taken, and noted for the next opening
import { issuerLogoSrc, readIssuerLogos } from '../../shared/issuer-logos.ts';
import type { AggregateAnswer, AggregateAsk, CriteriaAnswer, CustomAnswer, PageIndex, PnlApi, StockBundle } from './types.ts';
import { W } from './words.ts';

/* UD647 (shared/opening-ask.ts): the reads this page makes through the session client while it opens are taken from the shell
   when it sent them ahead, and noted for the next opening */
edge.ahead = pageAhead();

export class PnlError extends Error {
  constructor(public code: string, message: string, public status: number, public retryAfter: number | null = null) { super(message) }
}

async function answer<T>(r: Response): Promise<T> {
  if (r.status === 401) throw new PnlError('SIGNED_OUT', W.err.signedOut, 401);
  let body: any = null;
  try { body = await r.json() } catch { body = null }
  if (!r.ok) {
    // a plan refusal keeps the session and is shown as its message (shared/edge-session.ts)
    const info = readError(r.status, body, r.headers.get('Retry-After'));
    const wait = Number(r.headers.get('Retry-After')) || null;
    if (isAccessRefusal(info)) throw new PnlError(info.code, accessText(info) as string, r.status, wait);
    const e = body?.error, why = typeof e?.details?.reason === 'string' ? W.err.reason[e.details.reason] : undefined;
    throw new PnlError(e?.code || 'BROKER_PNL_UNAVAILABLE', why || e?.message || W.err.unavailable, r.status, wait);
  }
  return body as T;
}
async function get<T>(url: string): Promise<T> {
  let r: Response;
  try { r = await pageRead(url, { credentials: 'same-origin', headers: { accept: 'application/json' } }) }
  catch { throw new PnlError('OFFLINE', W.err.offline, 0) }
  return answer<T>(r);
}
async function post<T>(url: string, body: unknown, signal?: AbortSignal): Promise<T> {
  let r: Response;
  try { r = await edge.send(url, { method: 'POST', headers: { 'content-type': 'application/json', accept: 'application/json' }, body: JSON.stringify(body), signal }) }
  catch (e) { if ((e as Error)?.name === 'AbortError') throw e; throw new PnlError('OFFLINE', W.err.offline, 0) }
  return answer<T>(r);
}

export const BASE = '/api/v1/broker_pnl';
export const LAB = '/api/v1/broker_pnl_lab';
/** the main page's Custom periods (the beta's only, UD126): the session must hold this */
export const CUSTOM_CAPABILITY = 'broker_pnl_lab.custom';
export const live: PnlApi = {
  index: () => get<PageIndex>(`${BASE}/index`),
  criteria: () => get<CriteriaAnswer>(`${BASE}/criteria`),
  file: <T>(name: string, sha: string) => get<T>(`${BASE}/file/${encodeURIComponent(name)}?sha=${sha}`),
  aggregate: (ask: AggregateAsk, signal?: AbortSignal) => post<AggregateAnswer>(`${BASE}/aggregate`, ask, signal),
  stock: (ticker: string) => get<StockBundle>(`${BASE}/stock/${encodeURIComponent(ticker)}`),
  custom: (from: string, to: string) => post<CustomAnswer>(`${LAB}/custom`, { from, to }),
  can: async (capability: string) => { try { await edge.session(); return edge.can(capability) } catch { return false } },
  nav: (route: string, ticker?: string) => {
    if (ticker) try { localStorage.setItem('ml.symbol', ticker) } catch { /* storage off: the Terminal opens on its own symbol */ }
    try { parent.postMessage({ type: 'edge-nav', route }, location.origin) } catch { /* not framed */ }
  },
  // the Terminal's issuer logos: the Watchlist's list and images (shared/issuer-logos.ts); a viewer without them sees
  // monograms (the reference answers a presigned URL on the bucket: the page's policy is the Watchlist's, app/main.py)
  logos: () => readIssuerLogos(() => get<{ url: string; sha256: string | null }>('/api/terminal/v1/reference/logos')).catch(() => ({})),
  logoSrc: issuerLogoSrc,
};

/** A file of the family: the index, then the file by its sha256; a file replaced (409) or gone (404) between the two reads
    is asked for once more with a fresh index, as the Sector page does. */
export async function readFile<T>(api: PnlApi, name: string, index?: PageIndex): Promise<{ index: PageIndex; doc: T }> {
  for (let again = true; ; again = false) {
    const ix = index ?? await api.index();
    const e = ix?.files?.[name];
    if (!e) throw new PnlError('BROKER_PNL_FILE_NOT_PUBLISHED', W.err.notPublished, 404);
    try {
      return { index: ix, doc: await api.file<T>(name, e.sha256) };
    } catch (err) {
      if (again && err instanceof PnlError && (err.status === 409 || err.status === 404)) { index = undefined; continue }
      throw err;
    }
  }
}
