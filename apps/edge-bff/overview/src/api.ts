/* EXEC-OVERVIEW O5: the page's only data path, edge-bff's /api/v1/overview (app/overview.py on app/pages.py) with this
   EDGE session. A file is asked for with its sha256, so the browser keeps it for good under that URL and a newer
   publication is a new URL. */
import { accessText, isAccessRefusal, readError } from '../../shared/edge-session.ts';
import { pageRead } from '../../shared/opening-ask.ts';   // UD627: a read the shell sent ahead is taken, and noted for the next opening
import type { OverviewApi, OverviewIndex } from './types.ts';

export class OverviewError extends Error {
  constructor(public code: string, message: string, public status: number) { super(message) }
}

async function getJson<T>(url: string): Promise<T> {
  let r: Response;
  try {
    r = await pageRead(url, { credentials: 'same-origin', headers: { accept: 'application/json' } });
  } catch {
    throw new OverviewError('OFFLINE', 'The overview could not reach EDGE. Check the connection and reload the page.', 0);
  }
  if (r.status === 401) throw new OverviewError('SIGNED_OUT', 'Your EDGE session ended. Sign in again, then open the overview.', 401);
  let body: any = null;
  try { body = await r.json() } catch { body = null }
  if (!r.ok) {
    // EXEC-MU-ACCOUNTS Phase 0 (M471): a plan refusal keeps the session and is shown as its message (shared/edge-session.ts)
    const info = readError(r.status, body, r.headers.get('Retry-After'));
    if (isAccessRefusal(info)) throw new OverviewError(info.code, accessText(info) as string, r.status);
    const e = body?.error;
    throw new OverviewError(e?.code || 'OVERVIEW_UNAVAILABLE', e?.message || 'The market overview could not be read. Try again in a minute.', r.status);
  }
  return body as T;
}

const pageApi = (base: string): OverviewApi => ({
  index: () => getJson<OverviewIndex>(`${base}/index`),
  file: <T>(name: string, sha: string) => getJson<T>(`${base}/file/${encodeURIComponent(name)}?sha=${sha}`),
});
export const live = pageApi('/api/v1/overview');
/* EXEC-MU-ACCOUNTS 3e, the example mode (user 2026-11-21; ERRORS M527): the opening view of the latest market date, for
   overview.example (edge-bff app/examples.py trims the live files to it), in the same shapes as the live files */
export const example = pageApi('/api/v1/examples/overview');

/** One copy of each file per page: a file is fetched once per sha and kept in memory. */
export function cached(api: OverviewApi): OverviewApi {
  const files = new Map<string, Promise<any>>();
  return {
    index: () => api.index(),
    file<T>(name: string, sha: string): Promise<T> {
      const k = `${name}@${sha}`;
      if (!files.has(k)) files.set(k, api.file<T>(name, sha).catch(e => { files.delete(k); throw e }));
      return files.get(k) as Promise<T>;
    },
  };
}
