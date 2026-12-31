/* EXEC-TERMINAL-ALERTS A5 (go user 2026-12-17: "Go 1A 2A"; apps/edge-bff/alerts/CONTRACT.md 2.2, 2.3): when an alert
   fires, from its conditions' signal on the bars of its timeframe and its state. Pure: no clock, no I/O (`now` is given).

   - The bars: a key per bar, when its close was known (null: the bar is still forming, the live bar from Redis) and the
     signal (1 where every condition holds on that bar).
   - The state (kept by edge-bff between restarts, edge_bff.alerts.state): `seen` the newest closed bar already read,
     `fired` the bar of the last firing and `at` its time, `day` the newest broker data date read (a Flow alert).
   - First reading of an alert (no `seen`): the candle that is the price now fires when its conditions hold (UD470 B, the
     user 2026-12-19: "langsung lah"): the live bar (once, bar, minute), or with no live bar (the market closed) the newest
     closed candle, once, `at_creation`; older closed candles never fire. A Flow alert: its newest data date the same.
   - Closed bars after `seen`, in order: each fires when its conditions held at its close, unless the bar already fired
     while it was forming (once, bar, minute) - bar_close fires only here. A firing for a bar that closed more than
     LATE_MS before is `late`, more than LOG_ONLY_MS before `log_only` (written to the log, nothing sent: UD330 3A); a bar
     closed more than CATCH_UP_MS before is passed over, and one reading fires at most MAX_FIRINGS (a worker down for a
     week does not flood the log).
   - The live bar: once and bar fire once on it; minute fires again when MINUTE_MS have passed since the last firing.
   - once: the first firing ends the alert (edge-bff marks it triggered); nothing after it fires in the same reading.
   - A Flow alert (CONTRACT 2.2): its evaluation points are the bars with broker data (`dataDays`); each data date after
     `day` is read in order, and fires with its data date (several days published at once fire day by day, UD329 2A).
     The first reading reads nothing published before the alert was made.
   - An alert that reads the bars and the broker data (EXEC-ALERT-LINE-GAP, the user 2026-12-18: decision 6 "Intraday
     terhadap garis terbaru yang sudah terbit (T-1)", decision 7 "benar": once per bar is once per candle): read as a price
     alert on its bars, the live bar against the latest published Flow values (market.ts carryFlow); then each broker data
     date after `day`, read again on the data of that day, fires with its data date unless that candle already fired (the
     same firing id, so edge-bff writes one). The first reading marks `day` and fires nothing from the data.
   - `current` (the audit of 2026-12-30, ERRORS M1762): whether the newest candle is the price now, which the source says (its live prices answered, they are still being written, nothing is missing between them and
     the published candles). When it is not, only what has closed is read: an alert read for the first time waits (it fired on yesterday's close, or on a candle 40 days old, as if it were the price now), and a
     candle still marked as forming is not judged (it fired once a minute for hours on a price that had stopped).
   A firing's id is the alert's id, its `arm` (the state edge-bff starts at each edit and each turning on again, ERRORS M1763) and its bar (and the minute, for minute), so a firing handed twice is written once
   (edge-bff's unique (owner_key, firing_id)), and an alert that was changed can fire again on a candle that already fired. */

import type { Began, Touch } from './touch.ts';

export type Trigger = 'once' | 'bar' | 'bar_close' | 'minute';
export const TRIGGERS: readonly Trigger[] = ['once', 'bar', 'bar_close', 'minute'];
/** The message placeholders a firing carries (CONTRACT 2.5): the bar's close, the first condition's subject and its
    other side, the bar's time (WIB, the bar's key); `label`: what the subject is when it is not the close (readingLabel). */
export interface Values { close: number | null; value: number | null; target: number | null; time: string; /** the price only touched it: `close` is the price it reached (UD1071) */ touch?: true; label?: string; /** a coin's pair as its exchange names it (BTCUSDT): what a message calls it */ pair?: string }
export interface Evaluated {
  keys: readonly string[];
  closeMs: readonly (number | null)[];
  signal: ArrayLike<number>;
  values(i: number): Values;
  dataDays?: ArrayLike<number> | null;
  /** an alert that reads the bars and the broker data (EXEC-ALERT-LINE-GAP decisions 6, 7): read on its bars as a price
      alert (the live bar against the latest published Flow values), then its broker data dates after `day` once more */
  intraday?: boolean;
  /** the candles whose price reached what the conditions ask for and came back (touch.ts, UD1071): the forming one and the one that closed last, by index */
  touch?: ReadonlyMap<number, Touch>;
  /** the forming candle now */
  forming?: Began | null;
  /** a candle runs that is not among these (a coin's, read on whole candles alone) and what is asked for happens on one candle: on the newest closed one it has been, not now (ERRORS M1838) */
  past?: boolean;
}
export interface AlertState {
  v: 1;
  seen?: string;
  fired?: string;
  at?: number;
  day?: string;
  /** candles before `day` whose broker data had not come when a later day was read: read when it comes (ERRORS M1836) */
  open?: string[];
  /** the candle that was forming when the alert was first read, as it stood then: its high and low before that are no touch (touch.ts, UD1071) */
  began?: Began;
  /** which life of the alert this state is of (edge-bff `fresh_state`): it goes with the state and ends with it */
  arm?: string;
  /** a current-only Flow value as read at its last data date `d`, and the one read at the data date before (`pd`,
      `pv`), by series key (CONTRACT 2.4) */
  prev?: Record<string, { d: string; v: number | null; pd?: string; pv?: number | null }>;
}
export interface Firing {
  firing_id: string; alert_id: string; bar_time: string; data_date?: string;
  late: boolean; log_only?: boolean; values: Values; state: AlertState;
  /** the arm it was read under, null for a state without one: edge-bff writes no firing of a life that has ended */
  arm?: string | null;
  detected_at?: number;                  // ERRORS D-03: when the worker read it (ms); edge-bff dates the firing by it
  /** UD470 B: fired at the alert's first reading because the newest candle (or data date) already met its conditions */
  at_creation?: boolean;
}

export const LATE_MS = 5 * 60_000;
export const LOG_ONLY_MS = 60 * 60_000;
export const CATCH_UP_MS = 24 * 3600_000;
export const MAX_FIRINGS = 50;
export const MINUTE_MS = 60_000;
/** how many candles without their broker data are waited for */
export const OPEN_MAX = 10;

/** A state as edge-bff hands it back (anything else reads as no state: the alert's first reading). */
export function stateOf(x: unknown): AlertState | null {
  if (!x || typeof x !== 'object' || Array.isArray(x) || (x as { v?: unknown }).v !== 1) return null;
  const s = x as Record<string, unknown>, out: AlertState = { v: 1 };
  for (const k of ['seen', 'fired', 'day', 'arm'] as const) if (typeof s[k] === 'string') out[k] = s[k] as string;
  if (Array.isArray(s.open) && s.open.length && s.open.every(x => typeof x === 'string')) out.open = (s.open as string[]).slice(-OPEN_MAX);
  if (typeof s.at === 'number' && Number.isFinite(s.at)) out.at = s.at;
  const b = s.began as Began | undefined; if (b && typeof b === 'object' && typeof b.k === 'string' && [b.h, b.l, b.c].every(x => typeof x === 'number' && Number.isFinite(x))) out.began = { k: b.k, h: b.h, l: b.l, c: b.c };
  if (s.prev && typeof s.prev === 'object' && !Array.isArray(s.prev)) {
    const prev: NonNullable<AlertState['prev']> = {};
    for (const [k, p] of Object.entries(s.prev as Record<string, unknown>)) {
      const q = p as { d?: unknown; v?: unknown; pd?: unknown; pv?: unknown } | null;
      const num = (x: unknown) => x === null || (typeof x === 'number' && Number.isFinite(x));
      if (!q || typeof q.d !== 'string' || !num(q.v)) continue;
      prev[k] = { d: q.d, v: q.v as number | null, ...(typeof q.pd === 'string' && num(q.pv) ? { pd: q.pd, pv: q.pv as number | null } : {}) };
    }
    out.prev = prev;
  }
  return out;
}

const minuteOf = (ms: number) => new Date(ms).toISOString().slice(0, 16);

/** The candles with broker data that are to be read now, in order: the ones after `day`, and the earlier ones that had none when they were passed (`open`). `s` is moved on: a candle passed now without its data is noted, the newest
    OPEN_MAX of them (ERRORS M1836: the files of a day come apart, and one that came after the next day's was lost for good). */
function unread(e: Evaluated, s: AlertState, newest: number): number[] {
  const day = s.day!, open = new Set(s.open ?? []), out: number[] = [], still: string[] = [];
  for (let i = 0; i <= newest; i++) { const k = e.keys[i]; if (k <= day && !open.has(k)) continue; if (e.dataDays![i]) out.push(i); else still.push(k) }
  if (e.keys[newest] > day) s.day = e.keys[newest];
  if (still.length) s.open = still.slice(-OPEN_MAX); else delete s.open;
  return out;
}
const dataState = (s: AlertState): Partial<AlertState> => ({ ...(s.day !== undefined ? { day: s.day } : {}), ...(s.open ? { open: s.open } : {}) });

export function step(id: string, trigger: Trigger, e: Evaluated, state: AlertState | null, now: number, current = true): { firings: Firing[]; state: AlertState } {
  const n = e.keys.length, s: AlertState = state ? { ...state } : { v: 1 }, firings: Firing[] = [], alertId = s.arm ? `${id}:${s.arm}` : id;
  if (!n) return { firings, state: s };
  // a touch counts from the first reading on: the candle that forms then is written down once (also for an alert that was read before this rule)
  if (e.forming && !s.began && current) s.began = e.forming;
  const hit = (i: number): Partial<Firing> | null => { const t = e.touch?.get(i); return t ? { values: { ...e.values(i), close: t.price, value: t.value, target: t.target, touch: true } } : null };
  let done = false;
  const fire = (i: number, extra: Partial<Firing> = {}, fid = `${alertId}:${e.keys[i]}`) => {
    if (done || firings.length >= MAX_FIRINGS) return;
    // ERRORS M1837: a log-only firing told nobody: the day's own reading of the same candle, when its broker data comes, is not held back by it (and has its own id)
    const only = !!extra.log_only && !!e.intraday && !!e.dataDays; if (only) fid += ':late'; else s.fired = e.keys[i];
    s.at = now;
    firings.push({ firing_id: fid, alert_id: id, arm: s.arm ?? null, bar_time: e.keys[i], late: false, values: e.values(i), detected_at: now, ...extra, state: { ...s } });
    // ERRORS T-04: a log-only firing (a bar closed over an hour before, read after an outage) is recorded but does not
    // spend a "once only" alert: it goes on reading the bars after it and the live one
    if (trigger === 'once' && !extra.log_only) done = true;
  };

  if (e.dataDays && !e.intraday) {
    // a Flow alert: the data dates after `day`, in order (the first reading only marks where it starts)
    let newest = -1;
    for (let i = n - 1; i >= 0; i--) if (e.dataDays[i]) { newest = i; break }
    if (newest < 0) return { firings, state: s };
    if (s.day === undefined) {
      s.day = e.keys[newest];
      // UD470 B (the user 2026-12-19: "langsung lah"): the newest data date already meets the conditions: it fires once now
      if (e.signal[newest]) { fire(newest, { data_date: e.keys[newest], at_creation: true }); for (const f of firings) f.state = { ...f.state, day: s.day } }
      return { firings, state: s };
    }
    for (const i of unread(e, s, newest)) { if (done) break; if (e.signal[i] && s.fired !== e.keys[i]) fire(i, { data_date: e.keys[i] }) }
    for (const f of firings) f.state = { ...f.state, ...dataState(s) };
    return { firings, state: s };
  }

  const last = n - 1, live = e.closeMs[last] === null;
  const newestClosed = live ? last - 1 : last;
  if (s.seen === undefined) {
    if (!current) return { firings, state: s };                   // the price now is not known: read for the first time when it is
    // the first reading: what closed before the alert was made is not read; the live bar is
    if (newestClosed >= 0) s.seen = e.keys[newestClosed];
    else s.seen = '';
    if (live && e.signal[last] && trigger !== 'bar_close') fire(last, {}, trigger === 'minute' ? `${alertId}:${e.keys[last]}:${minuteOf(now)}` : undefined);
    /* UD470 B (the user 2026-12-19: "langsung lah"; "A harusnya alert langsung bunyi, B tidak"): with no candle forming (the
       market closed), the newest closed candle is the price now: when it already meets every condition the alert fires
       once at once, dated by that candle; a line that starts after it (B) has no value on it, so nothing fires. With a
       candle forming, that candle is judged (above), as it is the price now. */
    else if (!live && !e.past && newestClosed >= 0 && e.signal[newestClosed]) fire(newestClosed, { at_creation: true });
    // an alert on the bars and the broker data marks its newest data date too: nothing published before it fires
    if (e.intraday && e.dataDays) for (let i = n - 1; i >= 0; i--) if (e.dataDays[i]) { s.day = e.keys[i]; break }
    for (const f of firings) f.state = { ...f.state, seen: s.seen, ...(s.day !== undefined ? { day: s.day } : {}) };
    return { firings, state: s };
  }
  // closed bars after `seen`: the ones that hold, then which of them fire (ERRORS E2-02, the re-check of 2026-12-18): after a
  // long gap the firings that reach the person (closed within the hour) come first and the log-only ones (older) fill
  // what is left of MAX_FIRINGS, newest first, so a real hit is never crowded out by the catch-up; a "once only" alert
  // records at most its newest log-only bar, then fires its first real hit
  const cand: { i: number; old: boolean; late: boolean }[] = [];
  for (let i = 0; i <= newestClosed; i++) {
    const key = e.keys[i];
    if (key <= s.seen) continue;
    const age = now - (e.closeMs[i] ?? now);                      // a candle that others follow has closed, whatever its mark says (it was passed over, unread)
    if (e.intraday && age > LOG_ONLY_MS && e.dataDays?.[i] && s.day !== undefined && key > s.day) continue;      // its broker data is here: read with them below, and told (M1837)
    if (age > CATCH_UP_MS || !e.signal[i] && (trigger === 'bar_close' || !e.touch?.has(i))) continue;
    if (trigger !== 'bar_close' && s.fired === key) continue;     // fired while it was forming
    cand.push({ i, old: age > LOG_ONLY_MS, late: age > LATE_MS });
  }
  if (newestClosed >= 0 && e.keys[newestClosed] > s.seen) s.seen = e.keys[newestClosed];
  const real = cand.filter(c => !c.old), old = cand.filter(c => c.old);
  const chosen = trigger === 'once' ? [...old.slice(-1), ...real.slice(0, 1)]
    : [...old.slice(Math.max(0, old.length - Math.max(0, MAX_FIRINGS - real.length))), ...real.slice(-MAX_FIRINGS)];
  for (const c of chosen) fire(c.i, { late: c.late, ...(e.signal[c.i] ? {} : hit(c.i)), ...(c.old ? { log_only: true } : {}) }, trigger === 'minute' ? `${alertId}:${e.keys[c.i]}:close` : undefined);
  // the live bar
  if (live && current && !done && trigger !== 'bar_close' && (e.signal[last] || e.touch?.has(last))) {
    const key = e.keys[last], how = e.signal[last] ? {} : hit(last)!;
    if (trigger === 'minute') { if (s.fired !== key || s.at === undefined || now - s.at >= MINUTE_MS) fire(last, how, `${alertId}:${key}:${minuteOf(now)}`) }
    else if (s.fired !== key) fire(last, how);
  }
  // an alert that reads the bars and the broker data: the data dates after `day`, read on that day's own data (decision 7:
  // a candle that already fired does not fire again; the first reading marks where it starts)
  if (e.intraday && e.dataDays) {
    let newest = -1;
    for (let i = n - 1; i >= 0; i--) if (e.dataDays[i]) { newest = i; break }
    if (newest >= 0) {
      if (s.day === undefined) s.day = e.keys[newest];
      else {
        for (const i of unread(e, s, newest)) { if (done) break; if (e.signal[i] && s.fired !== e.keys[i]) fire(i, { data_date: e.keys[i] }) }
      }
    }
  }
  for (const f of firings) f.state = { ...f.state, seen: s.seen, ...dataState(s) };
  return { firings, state: s };
}
