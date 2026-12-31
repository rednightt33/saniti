/* EXEC-TERMINAL-ALERTS A8: the Alerts page's pure rules (the tests' target): what an alert watches (its kind, from its
   conditions and the registries' names), its status group, the words of an interval, a trigger, a time and a log row's
   data date and channels. The page computes no figure: every value is the alert's or the log row's as edge-bff wrote it. */
import REG from '../../terminal/src/data/indRegistry.json';
import FLOW from '../../terminal/src/data/flowRegistry.json';
import OUT_KINDS from '../../shared/alert-output-kinds.json';
import { CHANNELS, OP_LABEL, DRAWING_NAMES, bandTestOf, bandWords, channelsOf, levelWords, outputKind, refTestOf, refTestWords, sdWords } from '../../shared/alert-words.ts';
import type { Alert, AlertEvent, Status, Trigger } from './types.ts';

export type Kind = 'Price' | 'Indicator' | 'EDGE' | 'Flow' | 'Drawing' | 'Futures';
export const KINDS: Kind[] = ['Price', 'Indicator', 'EDGE', 'Flow', 'Drawing', 'Futures'];
export type Group = 'active' | 'triggered' | 'paused' | 'stopped';
export const GROUPS: [Group | 'all', string][] = [['all', 'All'], ['active', 'Active'], ['triggered', 'Triggered'], ['paused', 'Paused'], ['stopped', 'Stopped']];

const IND = new Map<string, { name: string; short: string; edge: boolean }>((REG as any[]).map(r => [r.id, { name: r.name, short: r.short || r.name, edge: (r.collections || []).includes('EDGE') }]));
const FLOWS = new Map<string, string>(((Array.isArray(FLOW) ? FLOW : (FLOW as any).indicators || []) as any[]).map(r => [r.id, r.short || r.name || r.id]));
/** an indicator of the Terminal's EDGE group ("Alpha" until 2026-12-23, EXEC-REFINE-23DEC D24): its registry `collections` name the
    group (derived, never listed, and never read from its name: a renamed indicator keeps its kind) */
export const isEdge = (id: string) => IND.get(id)?.edge === true;

/** every series reference inside a condition: {kind:'indicator', indicator} / {kind:'flow', metric} / {kind:'price'} */
function refs(v: unknown, out: Record<string, any>[] = []): Record<string, any>[] {
  if (Array.isArray(v)) v.forEach(x => refs(x, out));
  else if (v && typeof v === 'object') {
    const o = v as Record<string, any>;
    if (o.kind === 'indicator' || o.kind === 'flow' || o.kind === 'price' || o.kind === 'contract') out.push(o);
    Object.values(o).forEach(x => refs(x, out));
  }
  return out;
}
/** What an alert watches: a drawing first, then a Flow, an EDGE indicator, another indicator, else the price. */
export function kindOf(a: Pick<Alert, 'conditions'>): Kind {
  if (a.conditions.some(c => c.kind === 'drawing')) return 'Drawing';
  const r = refs(a.conditions);
  if (r.some(x => x.kind === 'contract' && !/^FL\d+$/.test(String(x.indicator)))) return 'Futures';       // a share's (EXEC-BREAKOUT-ALERTS) is a Flow one, below
  if (r.some(x => x.kind === 'flow' || /^FL\d+$/.test(String(x.metric || x.indicator || '')))) return 'Flow';
  if (r.some(x => x.kind === 'indicator' && isEdge(String(x.indicator)))) return 'EDGE';
  if (r.some(x => x.kind === 'indicator')) return 'Indicator';
  return 'Price';
}
/** The line under an alert's name: its kind and the series it reads ("Indicator · RSI", "Drawing · trend line"). */
export function watches(a: Pick<Alert, 'conditions'>): string {
  const k = kindOf(a), names = new Set<string>();
  for (const x of refs(a.conditions.map(said))) {
    if (x.kind === 'indicator') names.add(IND.get(String(x.indicator))?.short || String(x.indicator));
    else if (x.kind === 'contract') { if (x.says) names.add(String(x.says)) }
    else if (x.kind === 'flow') names.add(FLOWS.get(String(x.metric)) || String(x.metric));
    else names.add(x.field ? x.field[0].toUpperCase() + x.field.slice(1) : 'Price');
  }
  return [k, ...[...names].slice(0, 2)].join(' · ');
}
/* UD343 (ALERTS_PAGE_MOCKUP, the user 2026-12-17: "UD343 ikuti mockup untuk semua item"): the line under an alert's name says
   its conditions in words ("Close Crossing trend line", "EDGE KAMA · ENTER LONG appears", "RSI Crossing 70"), read back
   from the shared grammar (the Terminal's alertModel.ts writes it: lineCondition, signalCondition, drawingCondition) with
   the operators' and drawings' words of that same file and the outputs' names and kinds of the registries; derived, so a
   new indicator, output or drawing needs no change here. */
const OUTS = new Map<string, { label: string; categories?: { key: string; label: string }[] }>((REG as any[]).flatMap(r => (r.outs || [])
  .map((o: any) => [`${r.id}.${o.k}`, { label: String(o.label || o.k), categories: o.categories }])));
const FIRST_OUT = new Map<string, string>((REG as any[]).map(r => [r.id, r.outs?.[0]?.k]));
const NUM = { format: levelWords };
/** a condition with its futures figures in the words it was made with (`src`: says, out; ERRORS M1775): this page's build does not hold those indicators (lab items) */
export function said(c: Record<string, any>): Record<string, any> {
  const named = (Array.isArray(c.src) ? c.src : []).filter((r: any) => r && typeof r.says === 'string' && typeof r.at === 'string'); if (!named.length) return c;
  const out = structuredClone(c);
  for (const r of named) { const o = String(r.at).split('.').reduce((x: any, k) => x?.[k], out); if (o?.kind === 'contract') Object.assign(o, { says: r.says, out: r.out }) }
  return out;
}
const outKind = (s: Record<string, any>): string | undefined => s?.kind === 'indicator' ? outputKind((OUT_KINDS as any).indicators?.[s.indicator], s.output)
  : s?.kind === 'flow' ? outputKind((OUT_KINDS as any).flows?.[s.metric], s.output) : s?.kind === 'contract' && s.out ? String(s.out) : 'value';
/** UD545: a Flow value against its own Reference line, in the dialog's words ("Above Percentile 90 (40)"), the value named where
    the indicator has more than one of its own ("Buy above Average 20") */
const flowTest = (o: Record<string, any>): string | null => {
  const kinds = (OUT_KINDS as any).flows?.[o.metric] as Record<string, string> | undefined, t = refTestOf(o.output);
  if (!t || kinds?.[o.output] !== undefined || kinds?.[t.of] !== 'value') return null;
  const many = Object.entries(kinds).filter(([k, v]) => v === 'value' && k !== 'change').length > 1;
  return refTestWords(o.output, o.params, many ? t.of.replace(/^./, c => c.toUpperCase()) : '');
};
/** a series or a value in words: "Close", "RSI", "EDGE KAMA · ENTER LONG", "Institutional vs Retail Net · change", "70" */
export function seriesWords(s: unknown): string {
  if (!s || typeof s !== 'object') return '';
  const o = s as Record<string, any>;
  if (!('kind' in o) && typeof o.value === 'number') return NUM.format(o.value);
  if (o.kind === 'price') return o.field ? o.field[0].toUpperCase() + o.field.slice(1) : 'Close';
  if (o.kind === 'indicator') {
    const n = IND.get(String(o.indicator))?.short || String(o.indicator), out = OUTS.get(`${o.indicator}.${o.output}`)?.label || String(o.output || '');
    return o.output && o.output !== FIRST_OUT.get(String(o.indicator)) && out !== n ? `${n} · ${out}` : n;
  }
  if (o.kind === 'flow') { const n = FLOWS.get(String(o.metric)) || String(o.metric), t = flowTest(o); return t ? `${n} · ${t}` : o.output && o.output !== 'value' ? `${n} · ${o.output}` : n }
  if (o.kind === 'contract') return o.says || 'Futures figure';
  if (o.kind === 'transform') return seriesWords(o.of);
  return '';
}
const opWords = (op: unknown) => OP_LABEL[String(op)] || String(op ?? '').replace(/_/g, ' ').replace(/^./, c => c.toUpperCase());
/** a signal output read the dialog's way (a 0/1 series past 0.5): "appears" (an event), "starts" (a state) */
const isSignal = (lhs: any, rhs: any) => !!rhs && rhs.value === 0.5 && ['event', 'state'].includes(String(outKind(lhs)));
function testWords(t: Record<string, any>): string {
  // UD548: a price against a Flow line's Deviation bands ("Close Crossing Buy VWAP Rolling Upper band (2 std dev)")
  const band = bandTestOf(t);
  if (band) return `${band.base[0].toUpperCase()}${band.base.slice(1)} ${opWords(band.op)} ${seriesWords(band.line)} ${bandWords(band.side, band.sd, band.bars)}`;
  if (t.kind === 'event' && t.signal) {
    const g = t.signal;
    if (g.op === 'crosses_above' && isSignal(g.lhs, g.rhs)) return `${seriesWords(g.lhs)} ${outKind(g.lhs) === 'state' ? 'starts' : 'appears'}`;
    return `${seriesWords(g.lhs)} ${opWords(g.op)} ${seriesWords(g.rhs)}`;
  }
  // ERRORS T-01: the dialog writes "appears" as the event output on this bar (over 0.5)
  if (t.kind === 'state' && t.op === 'gt' && isSignal(t.lhs, t.rhs)) return `${seriesWords(t.lhs)} ${outKind(t.lhs) === 'event' ? 'appears' : 'is on'}`;
  if (t.kind === 'state') return `${seriesWords(t.lhs)} ${opWords(t.op)} ${seriesWords(t.rhs)}`;
  if (t.kind === 'window' && t.mode === 'streak' && t.test) return `${seriesWords(t.test.lhs)} holds ${t.length} bars`;
  if (t.kind === 'channel') return `${seriesWords(t.of)} ${opWords(t.op)} ${seriesWords(t.upper)}–${seriesWords(t.lower)}`;
  if (t.kind === 'value' && t.metric?.kind === 'transform') {
    const m = t.metric, of = seriesWords(m.of);
    if (m.fn === 'category_change') {
      const to = String(m.args?.changes || '').split(',')[0].split('>')[1] || '';
      const cat = OUTS.get(`${m.of?.indicator}.${m.of?.output}`)?.categories?.find(c => c.key === to)?.label || to;
      return `${of} changes to ${cat}`;
    }
    // EXEC-ALERT-LINE-GAP (ALERT_LINE_GAP_MOCKUP box 2): "Low Below By 3% SMA", "Close Above By 2 std dev VWAP Rolling"; the bars
    // of a Std dev unit only when not the default 20 (the Terminal's name, alertModel.ts lineName)
    if (m.fn === 'gap') {
      const n = NUM.format(Math.abs(Number(t.value))), op = t.op === 'outside' ? 'either_by' : t.op === 'ge' ? 'above_by' : 'below_by', u = String(m.args?.unit ?? 'pct');
      const by = u === 'pct' ? `${n}%` : u === 'sd' ? sdWords(Number(t.value), m.args?.length) : n;
      const base = String(m.args?.base ?? 'close');
      return `${base[0].toUpperCase()}${base.slice(1)} ${opWords(op)} ${by} ${of}`;
    }
    if (m.fn === 'change' || m.fn === 'change_pct')
      return `${of} ${opWords(`moving_${t.op === 'ge' ? 'up' : 'down'}${m.fn === 'change_pct' ? '_pct' : ''}`)} ${NUM.format(Math.abs(Number(t.value)))}${m.fn === 'change_pct' ? '%' : ''} in ${m.args?.bars} bars`;
  }
  return 'Custom condition';
}
/** one condition in words; `kinds` names the drawings by "<set_id>/<drawing_id>" (the list route's drawing_kinds) */
export function conditionWords(given: Record<string, any>, kinds: Record<string, string> = {}): string {
  const c = said(given);
  if (c.kind === 'drawing') {
    const k = kinds[`${c.drawing?.set_id}/${c.drawing?.drawing_id}`];
    // ERRORS P2-10: a Fibonacci or other level drawing names its level, as the Terminal's name does (alertDialog.ts conditionOf)
    const lv = typeof c.drawing?.level === 'number' && Number.isFinite(c.drawing.level) ? ` ${c.drawing.level}` : '';
    return `${seriesWords(c.subject)} ${opWords(String(c.op))} ${k ? `${DRAWING_NAMES[k] || k.replace(/-/g, ' ')}${lv}` : 'a drawing no longer on the chart'}`;
  }
  return testWords(c.test || {});
}
/** ERRORS P2-09: a copy's name within the 120 characters a name may have: "(copy)", then "(copy 2)", … for a copy of a copy,
    the name before it cut on a word when the whole does not fit */
export function copyName(name: string, max = 120): string {
  const m = /^(.*?) \(copy(?: (\d+))?\)$/.exec(name), base = m ? m[1] : name, n = m ? (m[2] ? +m[2] + 1 : 2) : 1;
  const tail = n === 1 ? ' (copy)' : ` (copy ${n})`;
  if (base.length + tail.length <= max) return base + tail;
  const room = max - tail.length - 1, cut = base.slice(0, room), sp = cut.lastIndexOf(' ');
  return `${(sp > room * 0.6 ? cut.slice(0, sp) : cut).trimEnd()}…${tail}`;
}
/** the line under an alert's name: its conditions in words, joined */
export const conditionsWords = (a: Pick<Alert, 'conditions'> & { drawing_kinds?: Record<string, string> }) =>
  a.conditions.map(c => conditionWords(c, a.drawing_kinds || {})).join(' · ');
export const groupOf = (s: Status): Group => (s === 'expired' ? 'stopped' : s);
export const STATUS_WORDS: Record<Status, string> = { active: 'Active', paused: 'Paused', triggered: 'Triggered · stopped', expired: 'Stopped · expired' };
export const TRIGGER_WORDS: Record<Trigger, string> = { once: 'Once only', bar: 'Once per bar', bar_close: 'Once per bar close', minute: 'Once per minute' };
/** an alert's interval: its timeframe; a Flow alert's "Daily" (it reads the day's broker data, ALERTS_PAGE_MOCKUP); a share's breakout is read on weeks and months too (ERRORS M1839) */
export const intervalWords = (tf: string, kind?: Kind) => kind === 'Flow' && tf === '1D' ? 'Daily' : tf;
/** the Terminal's own timeframe key for an alert's (data/timeframe.ts: D, W, M, 5m ... 4h) */
export { terminalTf } from '../../shared/alert-open.ts';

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
/** what a log row's firing read, in the server's words (app/alerts.py data_words: one wording for the Log, the toast, the
    browser notification and the email, ERRORS M847): the broker data's date (Flow) or the bar's time; "—" without */
export const dataOf = (e: Pick<AlertEvent, 'data_words'>): string => e.data_words || '—';
const SENT_WORDS: Record<string, string> = { no_page: 'Not shown: no EDGE page open', no_permission: 'Browser notification not shown: this browser does not allow it', muted_schedule: 'Muted', email_limit: 'Email not sent: daily limit', email_failed: 'Email failed',
  email_suppressed: 'Email not sent: the address refuses mail', email_expired: 'Email not sent: expired',
  telegram_not_linked: 'Telegram not sent: not linked', telegram_blocked: 'Telegram not sent: the bot is blocked', telegram_failed: 'Telegram failed', telegram_expired: 'Telegram not sent: expired',
  // UD467: a firing that read broker data after the schedule closed waits for its next opening; one whose alert stopped first
  deferred: 'Held until the schedule opens', stopped: 'Not sent: the alert stopped first', too_late: 'Not sent: too late', plan_ended: 'Not sent: plan ended',
  plan_item: 'Not sent: not in your plan' };
/** the ways of an alert in this page's order (ALERTS_PAGE_MOCKUP: the sound beside the notices it plays with), from the one
    list (shared/alert-words.ts CHANNELS) */
export const WAYS = CHANNELS.flatMap(k => k === 'browser' ? [k, 'sound' as const] : [k]);
export const waysOf = (n: Alert['notify']) => { const on = channelsOf(n); return WAYS.filter(k => on.includes(k)) };
/** a log row's channels: "Toast, Browser, Email" for what went, the reasons for what did not */
export function sentWords(sent: Record<string, string>): string {
  const went = Object.entries(sent).filter(([, v]) => v === 'sent').map(([k]) => k[0].toUpperCase() + k.slice(1));
  const not = [...new Set(Object.values(sent).filter(v => v !== 'sent' && v !== 'queued').map(v => SENT_WORDS[v] || v))];
  return [...(went.length ? [went.join(', ')] : []), ...not].join(' · ') || '—';
}
/** UD343 (ALERTS_PAGE_MOCKUP, Log): a log row's channels as the page draws them: those that went (icons, in the alert's
    order) and the reasons of those that did not (pills: "Muted", "Email failed") */
export function sentParts(sent: Record<string, string>): { went: string[]; not: string[] } {
  const went = WAYS.filter(k => sent[k] === 'sent');
  return { went, not: [...new Set(Object.values(sent).filter(v => v !== 'sent' && v !== 'queued').map(v => SENT_WORDS[v] || v))] };
}
/** ERRORS R2-03, R2-04: an alert past its expiry cannot be turned on again without a later one, whatever its status (the
    server refuses it); its menu offers Edit expiry, and a bulk Resume names it apart */
export const expiredNow = (a: Pick<Alert, 'status' | 'expires_at'>, now = Date.now()) => a.status === 'expired' || (!!a.expires_at && Date.parse(a.expires_at) <= now);
/** the counts of the status groups */
export function counts(alerts: Pick<Alert, 'status'>[]): Record<Group | 'all', number> {
  const out = { all: alerts.length, active: 0, triggered: 0, paused: 0, stopped: 0 };
  for (const a of alerts) out[groupOf(a.status)]++;
  return out;
}

/** ERRORS P2-04 and check round r2 P-02: on a refresh of the Log, the older rows a reader opened with Show older (more
    rows held than the fresh page) are kept below the fresh page: those older than its oldest row, and only while they are
    still inside the period (the server's start, `since`: Today rolls at 00:00 WIB); a row that left it goes. */
export function olderKept<T extends { event_id: number; fired_at: string }>(held: readonly T[], fresh: readonly T[], since?: string | null): T[] {
  if (held.length <= fresh.length) return [];
  const oldest = fresh.reduce((m, x) => Math.min(m, x.event_id), Infinity), from = since ? Date.parse(since) : -Infinity;
  return held.filter(x => x.event_id < oldest && !(Date.parse(x.fired_at) < from));
}
