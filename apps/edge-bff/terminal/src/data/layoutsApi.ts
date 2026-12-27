/* EXEC-TERMINAL-LAYOUTS (user 2026-11-06: "di akun edge"): the owner's saved chart layouts on edge-bff
   (apps/edge-bff/app/layouts.py, /api/v1/terminal/layouts; table edge_bff.terminal_layouts). Writes carry the EDGE
   session's CSRF token, read once from /api/v1/auth/session.

   QA round 3 (M6): every failure reaches the user as a sentence that says what to do; the backend's own message is kept
   where it names the field and the fix (422, 409), and a status without one gets a plain sentence here. */

export interface LayoutMeta { layout_id: string; name: string; summary: string; favorite: boolean; revision: number;
  created_at: string; updated_at: string; opened_at: string }
/** EXEC-TERMINAL-MULTICHART step 1.5: what a layout of a multi-chart Terminal holds beside chart 1's settings (`state`):
    the arrangement (its id starts with the number of charts), Maximise, Sync across charts and, per chart ("0" = the main
    chart), its ticker (UD235-3) and, for charts 2-4, its settings in the shape of `state`. edge-bff checks the shape and
    the size (apps/edge-bff/app/layouts.py checked_grid); null = a layout of one chart. */
export interface LayoutGrid { v: 1; a: string; max?: boolean; sync?: Record<string, boolean>;
  cells: Record<string, { s?: string; state?: Record<string, string> }>;
  /** UD247: the shares of the columns (c) and rows (r) where the user dragged the borders; absent: equal */
  sizes?: { c?: number[]; r?: number[] } }
export interface Layout extends LayoutMeta { state: Record<string, string>; grid?: LayoutGrid | null }
/** a save: without `grid` the stored grid stays as it is (the page of one chart); null makes it a layout of one chart.
    drawings_from (a new layout only, RF36): the drawings it starts with, a copy of the open layout's or ('no_layout') of
    those kept without a layout; absent, it starts with none (apps/edge-bff/app/layouts.py) */
export interface LayoutBody { name: string; state: Record<string, string>; summary: string; revision?: number; grid?: LayoutGrid | null;
  drawings_from?: string }

import { accessText, edge, isAccessRefusal, readError, SessionError, type EdgeError } from '../../../shared/edge-session';

/* access: the plan (or the second factor) does not let this account use the feature (the shared module's kinds
   'upgrade' and 'mfa'), never an outage: a caller with an offline path keeps nothing for it (re-check R1-19). A cap
   reached (LIMIT_REACHED, kind 'limit') is not one: the feature stays, one item more is refused. */
export class LayoutApiError extends Error {
  constructor(public status: number, public code: string, message: string, public details?: any, public access = false, public field?: string) { super(message) }
}

const LATER = 'Try again in a minute; your chart is unchanged.';
const locks = (info: EdgeError) => info.kind === 'upgrade' || info.kind === 'mfa';
/* EXEC-MU-ACCOUNTS Phase 0 (M471): the session, CSRF and the error contract are the shared module's
   (apps/edge-bff/shared/edge-session.ts): only a 403 CSRF_INVALID reads the session again and repeats the write once; a
   plan refusal (CAPABILITY_REQUIRED, PLAN_EXPIRED, LIMIT_REACHED, MFA_REQUIRED) is shown as its message and keeps the
   session; only a 401 says to sign in again. */
const token = () => edge.session().then(s => s.csrf, (e: any) => Promise.reject(e instanceof SessionError && e.error
  ? new LayoutApiError(e.error.status, e.error.kind === 'signin' ? 'SESSION' : e.error.code,
      e.error.kind === 'signin' ? 'Your EDGE sign-in has ended: sign in to EDGE again, then reload this page.'
        : accessText(e.error) || `Saved layouts are not available right now (EDGE answered ${e.error.status}). ${LATER}`,
      e.error.details, locks(e.error))
  : new LayoutApiError(0, 'NETWORK', `Saved layouts could not be reached: check the connection. ${LATER}`)));

/** the plain sentence for a refusal without its own message (or with one meant for developers); `what` names the saved
    objects ("layout", "preset") */
function sentence(status: number, e: any, what = 'layout', info?: EdgeError): string {
  if (status === 401) return 'Your EDGE sign-in has ended: sign in to EDGE again, then reload this page.';
  if (info && isAccessRefusal(info)) return accessText(info) as string;
  if (status === 403) return 'This page’s sign-in check failed: reload the page and try again.';
  if (status === 404 || e.code === 'NOT_FOUND') return `That ${what} no longer exists (it was deleted on another device or tab).`;
  if (status === 409 && e.code === 'REVISION_CONFLICT') return `This ${what} was changed on another device or tab. Open the list again, then try again.`;
  if (status === 413) return `This ${what} is too large to save.`;
  if (status >= 500 && !/_NOT_READY$/.test(e.code || '')) return `Saved ${what}s are not available right now (server error ${status}). ${LATER}`;
  return e.message || `Saved ${what}s answered ${status}. ${LATER}`;
}

/** EXEC-IND-PRESETS: one client for the EDGE account's saved objects (layouts, presets): session, CSRF, plain messages.
    ERRORS M1081, UD601: the same read asked for by several parts at once is one request (each part gets its own copy of the
    answer), and a read the opening page will need may be asked before the part that takes it exists (`prime`): its answer
    serves every part that asks while the page is built, until the page is shown (endOpeningReads, main.ts). A write through
    the client, and `fresh` (EDGE said something changed), forget both: what is asked after it is read after it. */
interface Answer { status: number; ok: boolean; text: string; retry: string | null }
const PRIMED_MS = 15_000;                                    // an answer older than this is old: the part asks for itself
const openings: (() => void)[] = [];
/** the page is shown: every read after it asks again */
export const endOpeningReads = () => openings.forEach(end => end());
/** `right`: the capability every route of BASE requires (the server's, app/<file>.py CAPABILITY). A read of a reader whose access
    lacks it is refused here as the server would, without the round trip: the visitor's and the Free account's first view
    waited for a refusal known before it was asked (ERRORS M1490). Without a readable access the server decides, as before */
export const savedClient = (BASE: string, what: string, right?: string) => {
  const flying = new Map<string, Promise<Answer>>(), primed = new Map<string, { answer: Promise<Answer>; at: number }>();
  const ask = async (method: string, path: string, body?: unknown): Promise<Answer> => {
    const headers: Record<string, string> = {};
    if (method === 'GET' && right && edge.access() && !edge.can(right))
      return { status:403, ok:false, text:JSON.stringify({ error:{ code:'CAPABILITY_REQUIRED', message:'', details:{ visitor:edge.guest } } }), retry:null };
    if (method !== 'GET') { flying.clear(); primed.clear(); await token(); headers['content-type'] = 'application/json' }
    try {
      const res = await edge.send(BASE + path, { method, headers, body:body === undefined ? undefined : JSON.stringify(body) });
      return { status:res.status, ok:res.ok, text:res.status === 204 ? '' : await res.text().catch(() => ''), retry:res.headers.get('Retry-After') };
    } catch (e) { if (e instanceof LayoutApiError) throw e; throw new LayoutApiError(0, 'NETWORK', `Saved ${what}s could not be reached: check the connection. ${LATER}`) }
    finally { if (method !== 'GET') { flying.clear(); primed.clear() } }
  };
  const read = (path: string): Promise<Answer> => {
    const early = primed.get(path);
    if (early) { if (Date.now() - early.at < PRIMED_MS) return early.answer; primed.delete(path) }
    let p = flying.get(path);
    if (!p) { p = ask('GET', path); flying.set(path, p); const gone = () => { if (flying.get(path) === p) flying.delete(path) }; p.then(gone, gone) }
    return p;
  };
  const call = async <T>(method: string, path: string, body?: unknown): Promise<T> => {
    const res = method === 'GET' ? await read(path) : await ask(method, path, body);
    if (res.status === 204) return undefined as T;
    let data: any = {}; try { data = JSON.parse(res.text) } catch { /* no JSON: the status speaks */ }
    if (!res.ok) {
      const info = readError(res.status, data, res.retry), e = data?.error || {};
      throw new LayoutApiError(res.status, e.code || (info.legacy ? info.code : String(res.status)), sentence(res.status, e, what, info), e.details,
        locks(info), typeof e.field === 'string' ? e.field : undefined);
    }
    return data as T;
  };
  call.prime = (path: string) => { const answer = read(path); answer.catch(() => {}); primed.set(path, { answer, at:Date.now() }) };
  call.fresh = () => { flying.clear(); primed.clear() };
  openings.push(() => primed.clear());
  return call;
};
const BASE = '/api/v1/terminal/layouts';
const call = savedClient(BASE, 'layout', 'terminal.layouts');

/** EXEC-DRAW-PANES: a write sent as the page goes away (keepalive; no answer read), for any saved object of the account */
export const sendOnLeave = (url: string, method: string, body: unknown) => {
  const csrfNow = edge.current?.csrf;
  if (!csrfNow) return;
  try { fetch(url, { method, keepalive:true, credentials:'same-origin', headers:{ 'x-csrf-token':csrfNow, 'content-type':'application/json' }, body:JSON.stringify(body) }) } catch { /* the page is leaving */ }
};
/** the CSRF token is read before the page needs to leave (sendOnLeave) */
export const primeToken = () => { token().catch(() => {}) };

export const newLayoutId = () => 'lay_' + [...crypto.getRandomValues(new Uint8Array(16))].map(b => b.toString(16).padStart(2, '0')).join('');

export const layoutsApi = {
  list: () => call<{ layouts: LayoutMeta[]; limit: number }>('GET', ''),
  get: (id: string) => call<Layout>('GET', `/${id}`),
  put: (id: string, body: LayoutBody) => call<Layout>('PUT', `/${id}`, body),
  mark: (id: string, body: { favorite?: boolean; opened?: true }) => call<LayoutMeta>('PATCH', `/${id}`, body),
  /** RF36: withAlerts, the person said yes to deleting the alerts that read the layout's drawings (409 LAYOUT_ALERTS before) */
  remove: (id: string, withAlerts = false) => call<void>('DELETE', `/${id}${withAlerts ? '?alerts=delete' : ''}`),
  prime: () => { token().catch(() => {}) },
  /** QA round 3 (L2): a change still waiting for its autosave is sent as the page goes away (keepalive; no answer read) */
  putOnLeave: (id: string, body: LayoutBody & { revision: number }) => {
    const csrfNow = edge.current?.csrf;
    if (!csrfNow) return;
    try { fetch(`${BASE}/${id}`, { method:'PUT', keepalive:true, credentials:'same-origin', headers:{ 'x-csrf-token':csrfNow, 'content-type':'application/json' }, body:JSON.stringify(body) }) } catch { /* the page is leaving */ }
  }
};
