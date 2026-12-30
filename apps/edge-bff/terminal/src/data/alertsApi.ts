/* EXEC-TERMINAL-ALERTS A6 (go user 2026-12-17: "Go 1A 2A"; apps/edge-bff/alerts/CONTRACT.md section 5): the account's
   alerts at /api/v1/alerts through the one client of the account's saved objects (layoutsApi.ts savedClient: session,
   CSRF, the plan's refusals as their own words). The page holds no rule of its own: what an alert may hold is checked by
   edge-bff and the alert worker, and their refusal names the field and how to pass. */
import type { LinkCode, TelegramState } from '../../../shared/telegram-link';
import { savedClient } from './layoutsApi';

export type Trigger = 'once' | 'bar' | 'bar_close' | 'minute';
export type AlertTimeframe = '5m' | '15m' | '30m' | '1h' | '4h' | '1D' | '1W' | '1M';
/** a notification schedule (WIB): 24/7, market_hours (IDX sessions, Monday to Friday) or custom days (Monday 1) and hours */
export interface Schedule { mode: '24/7' | 'market_hours' | 'custom'; days?: number[]; from?: string; to?: string }
/** an alert's notifications; `schedule`, the alert's own (UD343, ALERTS_MOCKUP box 8), else the account's decides */
export interface Notify { toast: boolean; browser: boolean; email: boolean; telegram?: boolean; sound: null | 'chime' | 'bell' | 'pop'; schedule?: Schedule }
export interface DrawingRef { set_id: string; drawing_id: string; level?: number; layout_id?: string }
/** EXEC-ALERT-LAYOUTS L1: the chart's indicator a source of the condition was read from (app/alertModel.ts SrcRef) */
export interface SrcRef { at: string; iid: string; layout_id?: string }
export type Condition =
  | { kind: 'test'; test: Record<string, unknown>; src?: SrcRef[] }
  | { kind: 'drawing'; subject: Record<string, unknown>; op: string; drawing: DrawingRef; src?: SrcRef[] };
export interface AlertBody {
  name: string; message: string; ticker: string; timeframe: AlertTimeframe; conditions: Condition[];
  trigger: Trigger; expires_at: string | null; notify: Notify;
}
export interface Alert extends AlertBody {
  alert_id: string; status: 'active' | 'paused' | 'triggered' | 'expired'; revision: number;
  created_at: string; updated_at: string; last_fired_at: string | null;
  /** UD465: a line alert (Above By / Below By, or a price against a Flow line), counted within the plan's line alerts */
  line_alert?: boolean;
  /** an active alert that is not being checked now, and why (ERRORS M1767) */
  not_checked?: { why: string; since: string; message?: string };
}
export interface AlertEvent {
  event_id: number; alert_id: string; alert_name: string; ticker: string; timeframe: string; fired_at: string;
  bar_time: string | null; data_date: string | null; late: boolean; message: string; sent: Record<string, string>; read_at: string | null;
}
/** the account's alerts, as its one list answers them */
export interface AlertList { alerts: Alert[]; held: number; line_held?: number; unread: number; limits: Limits }
export interface Limits { alerts: number; line_alerts?: number; emails_day: number | null; conditions: number; plan_limited?: boolean }

const call = savedClient('/api/v1/alerts', 'alert', 'terminal.alerts');
export const alertsApi = {
  /** the opening page's reads, asked before the chart is there (main.ts askEarly) */
  prime: () => { call.prime(''); call.prime('/settings') },
  /** EDGE said a firing came: the next read is not one asked before it */
  fresh: () => call.fresh(),
  list: (ticker?: string) => call<AlertList>('GET', ticker ? `?ticker=${encodeURIComponent(ticker)}` : ''),
  create: (body: AlertBody) => call<Alert>('POST', '', body),
  get: (id: string) => call<Alert>('GET', `/${id}`),
  patch: (id: string, change: Partial<AlertBody> & { status?: 'active' | 'paused' }, revision: number) => call<Alert>('PATCH', `/${id}`, { ...change, revision }),
  remove: (id: string) => call<void>('DELETE', `/${id}`),
  bulk: (action: 'pause' | 'resume' | 'delete', ids: string[]) => call<{ changed: number }>('POST', '/bulk', { action, ids }),
  log: (days = 30, ticker?: string) => call<{ events: AlertEvent[]; unread: number; total?: number; more?: boolean }>('GET', `/log?days=${days}${ticker ? `&ticker=${encodeURIComponent(ticker)}` : ''}`),
  read: () => call<{ read: number }>('POST', '/log/read', {}),
  /** the user 2026-12-19: the firings clicked in the Log marked read */
  readSome: (ids: number[]) => call<{ read: number }>('POST', '/log/read', { ids }),
  settings: () => call<{ settings: Record<string, unknown> }>('GET', '/settings'),
  /** EXEC-ALERT-TELEGRAM: the account's Telegram (none where the site has no bot), and a one-time link to it */
  telegram: () => call<TelegramState>('GET', '/telegram'),
  telegramLink: () => call<LinkCode>('POST', '/telegram/link', {}),
  putSettings: (settings: Record<string, unknown>) => call<{ settings: Record<string, unknown> }>('PUT', '/settings', settings),
};

/** The alerts of a ticker that read a drawing, by drawing id (the alarm mark on a drawing, the confirm before removing). */
/** ERRORS R2-03 (re-check agents_20261218-alerts-r1): an alert past its expiry cannot be turned on again without a later one,
    whatever its status (the server refuses it: app/alerts.py patch); the worker's expire() marks only active ones */
export const expiredNow = (a: Pick<Alert, 'status' | 'expires_at'>, now = Date.now()) => a.status === 'expired' || (!!a.expires_at && Date.parse(a.expires_at) <= now);

export function alertsByDrawing(alerts: readonly Alert[], ticker: string): Map<string, Alert[]> {
  const out = new Map<string, Alert[]>();
  for (const a of alerts) {
    if (a.ticker !== ticker) continue;
    for (const c of a.conditions) if (c.kind === 'drawing') {
      const k = `${c.drawing.set_id}/${c.drawing.drawing_id}`, l = out.get(k) ?? [];
      if (!l.includes(a)) l.push(a);
      out.set(k, l);
    }
  }
  return out;
}
