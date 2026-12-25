/* EXEC-CORP-ACTION F5: the page's only data path, edge-bff's /api/v1/corp_actions with this EDGE session, as the Sector
   page's (sector/src/api.ts). A file is asked for with its sha256 (the index names it), so a newer publication is a new
   URL; edge-bff answers its gzip bytes with Content-Encoding gzip, so the browser hands the JSON over as it is. The issuer
   logos are the Terminal's reference (shared/issuer-logos.ts), as the Radar's and the Watchlist's.
   ERRORS M653 item 5 (the user 2026-12-11, UD198): the page draws from the recent part of the file (what its first view
   needs, asked together with the index) and reads the older part after its first paint; a publication without parts is
   read whole, as before. */
import { accessText, isAccessRefusal, readError } from '../../shared/edge-session.ts';
import { pageRead } from '../../shared/opening-ask.ts';   // UD647: a read the shell sent ahead is taken, and noted for the next opening
import { issuerLogoSrc, readIssuerLogos } from '../../shared/issuer-logos.ts';
import type { CorpApi, CorpDoc, CorpIndex } from './types.ts';
import { W } from './words.ts';

export class CorpError extends Error {
  constructor(public code: string, message: string, public status: number) { super(message) }
}

async function getJson<T>(url: string): Promise<T> {
  let r: Response;
  try {
    r = await pageRead(url, { credentials: 'same-origin', headers: { accept: 'application/json' } });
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
/** the family's files (apps/terminal-publisher/corp_actions.py FILE, RECENT, OLDER): the whole document and its two parts */
export const FILE = 'corp_actions-events', RECENT = 'corp_actions-recent', OLDER = 'corp_actions-older';
export const live: CorpApi = {
  index: () => getJson<CorpIndex>(`${BASE}/index`),
  file: <T>(name: string, sha?: string) => getJson<T>(`${BASE}/file/${encodeURIComponent(name)}${sha ? `?sha=${sha}` : ''}`),
  // the Terminal's issuer logos: the Watchlist's list and images; a viewer without them sees monograms
  logos: () => readIssuerLogos(() => getJson('/api/terminal/v1/reference/logos')).catch(() => ({})),
  logoSrc: issuerLogoSrc,
};

const replaced = (e: unknown) => e instanceof CorpError && (e.status === 409 || e.status === 404);

/** What the page draws first, and how to get the rest. With a publication that has parts: `doc` is the recent part, started
    together with the index (without a sha: the current file) so the two answers take one step, and `rest` reads the older
    part (null when it holds no row). Without parts (a publication before the split): `doc` is the whole file by its sha256
    and `rest` is null. A file replaced (409) or gone (404) between two reads is asked for once more with a fresh index, as
    the Sector page does. */
export async function readEvents<T extends CorpDoc = CorpDoc>(api: CorpApi): Promise<{ index: CorpIndex; doc: T; rest: (() => Promise<T>) | null }> {
  // not the page's read yet: its failure is dropped, and the part is asked again by its sha when the index names it
  const early: Promise<T | null> = api.file<T>(RECENT).then(d => d, () => null);
  for (let again = true; ; again = false) {
    const index = await api.index();
    const files = index?.files || {};
    try {
      if (files[RECENT]) {
        const doc = (again ? await early : null) ?? await api.file<T>(RECENT, files[RECENT].sha256);
        const rest = (doc?.part?.older_rows ?? 0) > 0 ? () => readOlder<T>(api, index, doc) : null;
        return { index, doc, rest };
      }
      const e = files[FILE];
      if (!e) throw new CorpError('CORP_ACTIONS_FILE_NOT_PUBLISHED', W.err.notPublished, 404);
      return { index, doc: await api.file<T>(FILE, e.sha256), rest: null };
    } catch (err) {
      if (again && replaced(err)) continue;
      throw err;
    }
  }
}

/** The older part of the publication `recent` belongs to. A part of another publication (its `part.set` differs: one came
    out between the two reads) is refused as replaced (409), after one more read with a fresh index; the page then reads
    both parts again. */
export async function readOlder<T extends CorpDoc = CorpDoc>(api: CorpApi, index: CorpIndex, recent: T): Promise<T> {
  for (let again = true; ; again = false) {
    try {
      const e = index?.files?.[OLDER];
      if (!e) throw new CorpError('CORP_ACTIONS_FILE_NOT_PUBLISHED', W.err.notPublished, 404);
      const older = await api.file<T>(OLDER, e.sha256);
      if (!older?.part || older.part.set !== recent.part?.set) throw new CorpError('CORP_ACTIONS_FILE_REPLACED', W.err.unavailable, 409);
      return older;
    } catch (err) {
      if (!again || !replaced(err)) throw err;
      index = await api.index();
    }
  }
}
