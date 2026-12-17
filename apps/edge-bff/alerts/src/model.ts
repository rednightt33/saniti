/* EXEC-TERMINAL-ALERTS A8: the Alerts page's pure rules (the tests' target): what an alert watches (its kind, from its
   conditions and the registries' names), its status group, the words of an interval, a trigger, a time and a log row's
   data date and channels. The page computes no figure: every value is the alert's or the log row's as edge-bff wrote it. */
import REG from '../../terminal/src/data/indRegistry.json';
import FLOW from '../../terminal/src/data/flowRegistry.json';
import type { Alert, AlertEvent, Status, Trigger } from './types.ts';

export type Kind = 'Price' | 'Indicator' | 'Alpha' | 'Flow' | 'Drawing';
export const KINDS: Kind[] = ['Price', 'Indicator', 'Alpha', 'Flow', 'Drawing'];
export type Group = 'active' | 'triggered' | 'paused' | 'stopped';
export const GROUPS: [Group | 'all', string][] = [['all', 'All'], ['active', 'Active'], ['triggered', 'Triggered'], ['paused', 'Paused'], ['stopped', 'Stopped']];

const IND = new Map<string, { name: string; short: string }>((REG as any[]).map(r => [r.id, { name: r.name, short: r.short || r.name }]));
const FLOWS = new Map<string, string>(((Array.isArray(FLOW) ? FLOW : (FLOW as any).indicators || []) as any[]).map(r => [r.id, r.short || r.name || r.id]));
/** an Alpha indicator: its registry name starts with "Alpha" (the Terminal's Alpha group; derived, never listed) */
export const isAlpha = (id: string) => /^Alpha\b/.test(IND.get(id)?.name || '');

/** every series reference inside a condition: {kind:'indicator', indicator} / {kind:'flow', metric} / {kind:'price'} */
function refs(v: unknown, out: Record<string, any>[] = []): Record<string, any>[] {
  if (Array.isArray(v)) v.forEach(x => refs(x, out));
  else if (v && typeof v === 'object') {
    const o = v as Record<string, any>;
    if (o.kind === 'indicator' || o.kind === 'flow' || o.kind === 'price') out.push(o);
    Object.values(o).forEach(x => refs(x, out));
  }
  return out;
}
/** What an alert watches: a drawing first, then a Flow, an Alpha, another indicator, else the price. */
export function kindOf(a: Pick<Alert, 'conditions'>): Kind {
  if (a.conditions.some(c => c.kind === 'drawing')) return 'Drawing';
  const r = refs(a.conditions);
  if (r.some(x => x.kind === 'flow' || /^FL\d+$/.test(String(x.metric || x.indicator || '')))) return 'Flow';
  if (r.some(x => x.kind === 'indicator' && isAlpha(String(x.indicator)))) return 'Alpha';
  if (r.some(x => x.kind === 'indicator')) return 'Indicator';
  return 'Price';
}
/** The line under an alert's name: its kind and the series it reads ("Indicator · RSI", "Drawing · trend line"). */
export function watches(a: Pick<Alert, 'conditions'>): string {
  const k = kindOf(a), names = new Set<string>();
  for (const x of refs(a.conditions)) {
    if (x.kind === 'indicator') names.add(IND.get(String(x.indicator))?.short || String(x.indicator));
    else if (x.kind === 'flow') names.add(FLOWS.get(String(x.metric)) || String(x.metric));
    else names.add(x.field ? x.field[0].toUpperCase() + x.field.slice(1) : 'Price');
  }
  return [k, ...[...names].slice(0, 2)].join(' · ');
}
export const groupOf = (s: Status): Group => (s === 'expired' ? 'stopped' : s);
export const STATUS_WORDS: Record<Status, string> = { active: 'Active', paused: 'Paused', triggered: 'Triggered · stopped', expired: 'Stopped · expired' };
export const TRIGGER_WORDS: Record<Trigger, string> = { once: 'Once only', bar: 'Once per bar', bar_close: 'Once per bar close', minute: 'Once per minute' };
export const intervalWords = (tf: string) => ({ '1D': '1D', '1W': '1W', '1M': '1M' } as Record<string, string>)[tf] || tf;
/** the Terminal's own timeframe key for an alert's (data/timeframe.ts: D, W, M, 5m ... 4h) */
export const terminalTf = (tf: string) => ({ '1D': 'D', '1W': 'W', '1M': 'M' } as Record<string, string>)[tf] || tf;

const WIB_DAY = new Intl.DateTimeFormat('en-GB', { timeZone: 'Asia/Jakarta', weekday: 'short', day: '2-digit', month: 'short' });
const WIB_HM = new Intl.DateTimeFormat('en-GB', { timeZone: 'Asia/Jakarta', hour: '2-digit', minute: '2-digit', hourCycle: 'h23' });
const WIB_ISO = new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Jakarta', year: 'numeric', month: '2-digit', day: '2-digit' });
const dayOf = (d: Date) => WIB_DAY.format(d).replace(',', '');
/** a time on the exchange's clock: "Today 14:45" for today, "Tue 16 Dec 16:05" before */
export function whenWords(iso: string | null, now = new Date()): string {
  if (!iso) return '—';
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return '—';
  return WIB_ISO.format(d) === WIB_ISO.format(now) ? `Today ${WIB_HM.format(d)}` : `${dayOf(d)} ${WIB_HM.format(d)}`;
}
/** a date as the pages write it: "Sun 17 Jan" (an expiry), "—" without */
export const dateWords = (iso: string | null) => (iso ? dayOf(new Date(iso)) : '—');
/** what a log row's firing read: the broker data's date (Flow) or the bar's time */
export function dataOf(e: Pick<AlertEvent, 'data_date' | 'bar_time' | 'timeframe' | 'late'>): string {
  const late = e.late ? ' · late' : '';
  if (e.data_date) return `Broker data of ${dayOf(new Date(e.data_date + 'T00:00:00+07:00'))}${late}`;
  if (e.bar_time) return `${intervalWords(e.timeframe)} bar of ${e.bar_time}${late}`;
  return late ? 'late' : '—';
}
const SENT_WORDS: Record<string, string> = { muted_schedule: 'Muted', email_limit: 'Email not sent: daily limit', email_failed: 'Email failed',
  too_late: 'Not sent: too late', plan_ended: 'Not sent: plan ended' };
/** a log row's channels: "Toast, Browser, Email" for what went, the reasons for what did not */
export function sentWords(sent: Record<string, string>): string {
  const went = Object.entries(sent).filter(([, v]) => v === 'sent').map(([k]) => k[0].toUpperCase() + k.slice(1));
  const not = [...new Set(Object.values(sent).filter(v => v !== 'sent' && v !== 'queued').map(v => SENT_WORDS[v] || v))];
  return [...(went.length ? [went.join(', ')] : []), ...not].join(' · ') || '—';
}
/** the counts of the status groups */
export function counts(alerts: Pick<Alert, 'status'>[]): Record<Group | 'all', number> {
  const out = { all: alerts.length, active: 0, triggered: 0, paused: 0, stopped: 0 };
  for (const a of alerts) out[groupOf(a.status)]++;
  return out;
}
