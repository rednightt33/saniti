/* EXEC-CORP-ACTION F5: the page's only data path, edge-bff's /api/v1/corp_actions with this EDGE session, as the Sector
   page's (sector/src/api.ts). The file is asked for with its sha256 (the index names it), so a newer publication is a new
   URL; edge-bff answers its gzip bytes with Content-Encoding gzip, so the browser hands the JSON over as it is. The issuer
   logos are the Terminal's reference (shared/issuer-logos.ts), as the Radar's and the Watchlist's. */
import { accessText, isAccessRefusal, readError } from '../../shared/edge-session.ts';
import { issuerLogoSrc, readIssuerLogos } from '../../shared/issuer-logos.ts';
import type { CorpApi, CorpIndex } from './types.ts';
import { W } from './words.ts';

export class CorpError extends Error {
  constructor(public code: string, message: string, public status: number) { super(message) }
}

async function getJson<T>(url: string): Promise<T> {
  let r: Response;
  try {
    r = await fetch(url, { credentials: 'same-origin', headers: { accept: 'application/json' } });
  } catch {
    throw new CorpError('OFFLINE', W.err.offline, 0);
  }
  if (r.status === 401) throw new CorpError('SIGNED_OUT', W.err.signedOut, 401);
  let body: any = null;
  try { body = await r.json() } catch { body = null }
  if (!r.ok) {
    // EXEC-MU-ACCOUNTS Phase 0 (M471): a plan refusal keeps the session and is shown as its message (shared/edge-session.ts)
    const info = readError(r.status, body, r.headers.get('Retry-After'));
    if (isAccessRefusal(info)) throw new CorpError(info.code, accessText(info) as string, r.status);
    const e = body?.error;
    throw new CorpError(e?.code || 'CORP_ACTIONS_UNAVAILABLE', e?.message || W.err.unavailable, r.status);
  }
  return body as T;
}

export const BASE = '/api/v1/corp_actions';
/** the one file of the family (apps/terminal-publisher/corp_actions.py FILE) */
export const FILE = 'corp_actions-events';
export const live: CorpApi = {
  index: () => getJson<CorpIndex>(`${BASE}/index`),
  file: <T>(name: string, sha: string) => getJson<T>(`${BASE}/file/${encodeURIComponent(name)}?sha=${sha}`),
  // the Terminal's issuer logos: the Watchlist's list and images; a viewer without them sees monograms
  logos: () => readIssuerLogos(() => getJson('/api/terminal/v1/reference/logos')).catch(() => ({})),
  logoSrc: issuerLogoSrc,
};

/** The events document: the index, then the file by its sha256; a file replaced (409) or gone (404) between the two reads
    is asked for once more with a fresh index, as the Sector page does. */
export async function readEvents<T>(api: CorpApi): Promise<{ index: CorpIndex; doc: T }> {
  for (let again = true; ; again = false) {
    const index = await api.index();
    const e = index?.files?.[FILE];
    if (!e) throw new CorpError('CORP_ACTIONS_FILE_NOT_PUBLISHED', W.err.notPublished, 404);
    try {
      return { index, doc: await api.file<T>(FILE, e.sha256) };
    } catch (err) {
      if (again && err instanceof CorpError && (err.status === 409 || err.status === 404)) continue;
      throw err;
    }
  }
}
