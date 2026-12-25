/* The production ScreenerApi: edge-bff /api/v1/screener/* (report API CONTRACT 8.2). Session and CSRF as the Backtest
   page (apps/edge-bff/backtest/src/api/live.ts csrf() and call(); P27 b, a third copy now, a shared module later):
   GET /api/v1/auth/session once for the token, the token on every PUT, POST and DELETE. GETs carry only the cookie.
   Catalog and universe are kept twice: by the browser (`private, no-cache` with an ETag since UD200, revalidated on
   every read) and by the page's own pointer (report 6c.5 item 5). They are asked as plain GETs, so the hint of the
   frame's document is the page's own read (UD199, app/shell_files.py: a request carrying its own If-None-Match makes a
   second one), and the answer's ETag tells the page whether its kept copy is current (`conditional`).
   Errors keep the contract's shape {"error": {code, field, message, details}}; the TEMPORARY 401/403 {"detail": ...}
   of the auth dependencies (report 8.1, ERRORS M261) is mapped the same way.
   EXEC-MU-ACCOUNTS Phase 0 (M471): the session, CSRF and that error contract are the shared module's
   (apps/edge-bff/shared/edge-session.ts): only a 403 CSRF_INVALID reads the session again and repeats the write once;
   a plan refusal (CAPABILITY_REQUIRED, PLAN_EXPIRED, LIMIT_REACHED, MFA_REQUIRED) keeps the session and is shown as its
   message; only a 401 is "sign in". */
import type {
  CatalogResponse, CountsRequest, CountsResponse, Definition, ItemKind, ItemsResponse, PreviewRequest, PreviewResponse,
  PutItemRequest, RunRequest, SavedItem, UniverseResponse, ValidateResponse, WatchlistResponse,
} from '../core/contract.ts';
import { SCHEMA_VERSION } from '../core/contract.ts';
import { ApiFailure, isAbort, type CallOpts, type Conditional, type RunAnswer, type ScreenerApi, type Session } from './types.ts';
import { errorText, T } from '../texts.ts';
import { accessText, isAccessRefusal, readError, retryAfter as readRetryAfter, SessionError, sessionClient } from '../../../shared/edge-session.ts';
import { pageAhead } from '../../../shared/opening-ask.ts';
import { issuerLogoSrc, readIssuerLogos } from '../../../shared/issuer-logos.ts';

const BASE = '/api/v1/screener';
/** the Terminal's issuer logo list (the Watchlist's and the Radar's, apps/edge-bff/shared/issuer-logos.ts) */
const LOGOS = '/api/terminal/v1/reference/logos';

/** Reads Retry-After (seconds, or an HTTP date) as whole seconds; null when absent or unreadable. */
export function retryAfter(h: string | null, now = Date.now()): number | null { return readRetryAfter(h, now) }

/** An edge-bff answer that is not ok, as the page's ApiFailure: the contract's error body, or the auth dependencies'
    {"detail": ...} (TEMPORARY, M261), or no JSON at all. The message is the page's own wording per code (texts.ts),
    with the server's message where the page has none, so every refusal names where and how to fix (report 8.8). */
export async function failure(res: Response): Promise<ApiFailure> {
  let data: any = null;
  try { data = await res.json() } catch { /* no JSON body */ }
  const err = data && data.error && typeof data.error === 'object' ? data.error : null;
  const ra = retryAfter(res.headers.get('Retry-After'));
  const info = readError(res.status, data, res.headers.get('Retry-After'));
  if (res.status === 401) return new ApiFailure(T.signIn, 'UNAUTHENTICATED', 401);
  if (res.status === 403 && !err) return new ApiFailure(T.forbidden, 'FORBIDDEN', 403);
  if (isAccessRefusal(info)) return new ApiFailure(accessText(info) as string, info.code, res.status, err?.field, info.retryAfter, info.details, err);
  const code = err ? String(err.code || '') : '';
  const details = err && err.details && typeof err.details === 'object' ? err.details : null;
  const msg = errorText(code, { field:err?.field, details, retryAfter:ra, server:err?.message || (typeof data?.detail === 'string' ? data.detail : '') })
    || `The screener answered ${res.status}${code ? ` (${code})` : ''}.`;
  return new ApiFailure(msg, code || `HTTP_${res.status}`, res.status, err?.field, ra, details, err);
}

const unquote = (etag: string | null) => etag ? etag.replace(/^W\//, '').replace(/^"|"$/g, '') : null;
const newId = () => typeof crypto !== 'undefined' && 'randomUUID' in crypto ? crypto.randomUUID().replace(/-/g, '') : Math.random().toString(36).slice(2) + Date.now().toString(36);

/** The session's access.limits as the page reads them: an object of numbers and string lists, anything else none. */
function limitsOf(x: unknown): Record<string, number | string[]> {
  if (!x || typeof x !== 'object' || Array.isArray(x)) return {};
  const out: Record<string, number | string[]> = {};
  for (const [k, v] of Object.entries(x)) if (typeof v === 'number' || (Array.isArray(v) && v.every(i => typeof i === 'string'))) out[k] = v as number | string[];
  return out;
}
/** `fetchImpl`: a test passes its own fetch. */
export function liveApi(opts: { fetchImpl?: typeof fetch } = {}): ScreenerApi {
  const f: typeof fetch = opts.fetchImpl ?? ((...a) => fetch(...a));
  const edge = sessionClient(f);
  /* UD647 (shared/opening-ask.ts): the reads this page makes through the session client while it opens are taken from the
     shell when it sent them ahead, and noted for the next opening */
  edge.ahead = pageAhead();
  const session = (): Promise<Session> => edge.session().then(s => ({ login:s.login, csrf:s.csrf,
    access:typeof (s.access as { version?: unknown } | null)?.version === 'string' ? (s.access as { version: string }).version : null,
    limits:limitsOf((s.access as { limits?: unknown } | null)?.limits) }), e => {
    const info = e instanceof SessionError ? e.error : null;
    if (!info) throw new ApiFailure(T.unreachable, 'NETWORK');
    if (!isAccessRefusal(info)) throw new ApiFailure(T.signIn, 'UNAUTHENTICATED', info.status);
    throw new ApiFailure(e.message, info.code, info.status, undefined, info.retryAfter, info.details);
  });

  async function send(method: string, path: string, body?: unknown, o: CallOpts & { etag?: string | null } = {}): Promise<Response> {
    const headers: Record<string, string> = {};
    if (method !== 'GET') { await session(); if (body !== undefined) headers['Content-Type'] = 'application/json' }
    if (o.etag) headers['If-None-Match'] = `"${o.etag}"`;
    let res: Response;
    try { res = await edge.send(BASE + path, { method, headers, body:body === undefined ? undefined : JSON.stringify(body), signal:o.signal }) }
    catch (e) { if (isAbort(e)) throw e; throw new ApiFailure(T.unreachable, 'NETWORK') }
    if (res.status === 304) return res;
    if (!res.ok) throw await failure(res);
    return res;
  }
  const bytesOf = async (res: Response, o: CallOpts = {}) => {
    try { return new Uint8Array(await res.arrayBuffer()) }
    catch (e) { if (isAbort(e) || o.signal?.aborted) throw e; throw new ApiFailure(T.unreachable, 'NETWORK') }
  };
  const decode = <T>(bytes: Uint8Array): T => {
    try { return JSON.parse(new TextDecoder().decode(bytes)) as T }
    catch { throw new ApiFailure(T.unreachable, 'NETWORK') }
  };
  async function json<T>(method: string, path: string, body?: unknown, o: CallOpts = {}): Promise<T> {
    const res = await send(method, path, body, o);
    if (res.status === 204) return undefined as T;
    return decode<T>(await bytesOf(res, o));
  }
  /* A plain GET (UD199): the browser revalidates its own copy (a 304 on the network, its body served from the cache),
     and an answer whose ETag is the one the page keeps is that copy: 304 to the page, its body not read again. A server
     304 (a page that sent its own If-None-Match through another path) is taken as it comes. */
  async function conditional<T>(path: string, etag?: string | null): Promise<Conditional<T>> {
    const res = await send('GET', path);
    const tag = unquote(res.headers.get('ETag'));
    if (res.status === 304 || (etag && tag === etag)) { res.body?.cancel().catch(() => {}); return { status:304, etag:tag ?? etag ?? null } }
    const bytes = await bytesOf(res);
    return { status:200, etag:tag, body:decode<T>(bytes), bytes };
  }

  // latest wins per page (report 8.1 client_order): one page id per page load, one sequence for run and preview each;
  // the extra columns' runs (CallOpts lane 'aux') go on a second page id with their own sequence, so they never
  // replace the table's run nor are replaced by it (edge-bff screener.py latest: slot = (owner, lane, page))
  const page = 'pg_' + newId().slice(0, 32), auxPage = 'px_' + newId().slice(0, 32);
  let runs = 0, auxRuns = 0, previews = 0;

  return {
    kind:'live',
    session,
    catalog: etag => conditional<CatalogResponse>('/catalog', etag),
    universe: etag => conditional<UniverseResponse>('/universe', etag),
    async run(req, o = {}): Promise<RunAnswer> {
      const order = o.lane === 'aux' ? { page:auxPage, seq:++auxRuns } : { page, seq:++runs };
      const res = await send('POST', '/run', { ...req, schema_version:SCHEMA_VERSION, client_order:order } satisfies RunRequest, o);
      const bytes = await bytesOf(res, o);
      return { body:decode(bytes), bytes };
    },
    preview: (req, o = {}) => json<PreviewResponse>('POST', '/preview', { ...req, schema_version:SCHEMA_VERSION, client_order:{ page, seq:++previews } } satisfies PreviewRequest, o),
    validate: (definition: Definition) => json<ValidateResponse>('POST', '/validate', { schema_version:SCHEMA_VERSION, definition }),
    counts: (req: CountsRequest) => json<CountsResponse>('POST', '/counts', req),
    items: (kind: ItemKind) => json<ItemsResponse>('GET', `/items?kind=${encodeURIComponent(kind)}`),
    putItem: (id: string, req: PutItemRequest) => json<SavedItem>('PUT', `/items/${encodeURIComponent(id)}`, req),
    async deleteItem(id: string) { await json('DELETE', `/items/${encodeURIComponent(id)}`) },
    watchlist: () => json<WatchlistResponse>('GET', '/watchlist'),
    async watch(ticker: string, on: boolean) { await json(on ? 'PUT' : 'DELETE', `/watchlist/${encodeURIComponent(ticker)}`) },
    // the Terminal's issuer logos (shared/issuer-logos.ts, the Watchlist's and the Radar's list under the same key): the
    // reference answers a presigned URL on the bucket (the page's connect-src, app/main.py). A refused read (a plan
    // without the Terminal) or a failed one is no logo, and every stock keeps its monogram.
    logos: () => readIssuerLogos(async () => {
      const res = await edge.send(LOGOS, { headers:{ accept:'application/json' } });
      if (!res.ok) throw await failure(res);
      return decode<{ url: string; sha256: string | null }>(await bytesOf(res));
    }).catch(() => ({})),
    logoSrc: issuerLogoSrc,
  };
}
