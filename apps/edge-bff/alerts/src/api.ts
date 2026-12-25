/* EXEC-TERMINAL-ALERTS A8: the page's only data path, /api/v1/alerts on this origin with the EDGE session (app/alerts.py);
   every write carries the session's CSRF token (shared/edge-session.ts, as the Watchlist page's api.ts). A refusal keeps
   edge-bff's {error: {code, field, message}}: the page shows its message, which names the fix. */
import { accessText, edge, isAccessRefusal, readError, SessionError } from '../../shared/edge-session.ts';
import { pageAhead } from '../../shared/opening-ask.ts';
import type { LinkCode, TelegramState } from '../../shared/telegram-link.ts';
import type { Alert, AlertEvent, Limits, Settings } from './types.ts';

/* UD627 (shared/opening-ask.ts): the reads this page makes through the session client while it opens are taken from the shell
   when it sent them ahead, and noted for the next opening */
edge.ahead = pageAhead();

export class AlertsError extends Error {
  constructor(public code: string, message: string, public status: number, public field?: string) { super(message) }
}
const OFFLINE = 'The Alerts page could not reach EDGE. Check the connection and try again.';
const SIGNED_OUT = 'Your EDGE session ended. Sign in again, then open Alerts.';

const csrf = () => edge.session().then(s => s.csrf, e => {
  const info = e instanceof SessionError ? e.error : null;
  if (!info) throw new AlertsError('OFFLINE', OFFLINE, 0);
  if (isAccessRefusal(info)) throw new AlertsError(info.code, e.message, info.status);
  throw new AlertsError('SIGNED_OUT', SIGNED_OUT, info.status);
});

async function call<T>(method: string, url: string, body?: unknown): Promise<T> {
  const headers: Record<string, string> = { accept: 'application/json' };
  if (method !== 'GET') { await csrf(); if (body !== undefined) headers['Content-Type'] = 'application/json' }
  let r: Response;
  try { r = await edge.send(url, { method, headers, body: body === undefined ? undefined : JSON.stringify(body) }) }
  catch { throw new AlertsError('OFFLINE', OFFLINE, 0) }
  if (r.status === 204) return undefined as T;
  let data: any = null;
  try { data = await r.json() } catch { data = null }
  if (!r.ok) {
    const e = data && typeof data.error === 'object' ? data.error : null;
    const info = readError(r.status, data, r.headers.get('Retry-After'));
    if (r.status === 401) throw new AlertsError('SIGNED_OUT', SIGNED_OUT, 401);
    if (isAccessRefusal(info)) throw new AlertsError(info.code, accessText(info) as string, r.status, e?.field);
    throw new AlertsError(e?.code || `HTTP_${r.status}`, e?.message || 'The alerts could not be read or saved. Try again in a minute.', r.status, e?.field);
  }
  return data as T;
}

const A = '/api/v1/alerts';
export const api = {
  list: () => call<{ alerts: Alert[]; held: number; line_held?: number; unread: number; limits: Limits }>('GET', A),
  patch: (a: Alert, change: Partial<Alert>) => call<Alert>('PATCH', `${A}/${a.alert_id}`, { ...change, revision: a.revision }),
  remove: (id: string) => call<void>('DELETE', `${A}/${id}`),
  create: (a: Alert, name: string) => call<Alert>('POST', A, {
    name, message: a.message, ticker: a.ticker, timeframe: a.timeframe, conditions: a.conditions, trigger: a.trigger,
    expires_at: a.expires_at, notify: a.notify }),
  bulk: (action: 'pause' | 'resume' | 'delete' | 'telegram_on', ids: string[]) => call<{ changed: number }>('POST', `${A}/bulk`, { action, ids }),
  log: (days: number, before?: number) => call<{ events: AlertEvent[]; unread: number; total?: number; more?: boolean; since?: string }>('GET', `${A}/log?days=${days}${before ? `&before=${before}` : ''}`),
  /** the log's firings marked read: these (a row clicked, the user 2026-12-19), every unread one when none named */
  read: (ids?: number[]) => call<{ read: number }>('POST', `${A}/log/read`, ids ? { ids } : {}),
  settings: () => call<{ settings: Settings }>('GET', `${A}/settings`),
  /** EXEC-ALERT-TELEGRAM: the account's Telegram: its state, a one-time link, a test message, disconnected */
  telegram: () => call<TelegramState>('GET', `${A}/telegram`),
  telegramLink: () => call<LinkCode>('POST', `${A}/telegram/link`, {}),
  telegramTest: () => call<{ sent: boolean }>('POST', `${A}/telegram/test`, {}),
  telegramOff: () => call<TelegramState>('DELETE', `${A}/telegram`),
  putSettings: (s: Settings) => call<{ settings: Settings }>('PUT', `${A}/settings`, s),
  // ERRORS P2-08: the search the reader typed goes with it (the server filters the same words)
  csv: (days: number, ticker = '', q = '') => `${A}/log.csv?days=${days}${ticker ? `&ticker=${encodeURIComponent(ticker)}` : ''}${q.trim() ? `&q=${encodeURIComponent(q.trim().slice(0, 100))}` : ''}`,
  /** UD343 (ALERTS_PAGE_MOCKUP's head pills): the publication's dates (terminal-api GET /state through edge-bff; it grants
      no file) */
  dates: () => call<{ price_through?: string | null; broker_through?: string | null }>('GET', '/api/terminal/v1/state'),
};
export type Api = typeof api;
