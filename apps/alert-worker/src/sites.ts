/* EXEC-TERMINAL-ALERTS A5 (apps/edge-bff/alerts/CONTRACT.md section 5, POST /v1/exchange): what the worker holds per
   site (beta: edge-bff on main, live: edge-bff-live; one worker serves both, each site's alerts apart).
   - The feed: the site's active alerts as edge-bff last handed them (with each drawing condition's geometry as saved),
     kept until edge-bff hands a new one (it sends the feed only when its version changed: `alerts` null otherwise). A
     worker that holds no feed for a site (a restart) answers `resend` so edge-bff hands it on its next call.
   - An alert's state: the worker's own while the alert's definition (conditions, timeframe, trigger; not the drawing's
     geometry) stays the same; edge-bff's (the feed's) when it changed (an edit resets it there) or the worker has none.
   - Firings wait until edge-bff acknowledges them (`acks` of the next call): a lost answer hands them again, and
     edge-bff writes a firing id once. At most PENDING_MAX wait per site (the oldest go first).
   - States changed since the last call go with the answer. */
import { checkConditions } from './conditions.ts';
import type { AlertCondition, DrawingCondition } from './conditions.ts';
import { TRIGGERS, stateOf } from './engine.ts';
import type { AlertState, Firing, Trigger } from './engine.ts';
import { ASSET_TIMEFRAMES, isAsset, rolls } from './coins.ts';
import { contractNeed, readsBoth } from './contract.ts';
import type { ContractNeed } from './contract.ts';
import type { Blind } from './market.ts';
import { ALERT_TIMEFRAMES } from './market.ts';
import type { GrammarLimits } from '../../backtest-worker/src/grammar.ts';

export const SITES = ['beta', 'live'] as const;
export type Site = typeof SITES[number];
/* check round r2 L-06: one reading of 10,000 alerts made 3,550 firings, and the waiting ones past 5,000 were dropped
   unseen (the alert's state had moved on, so the firing was lost for good). The bound stays (a memory guard) at 50,000 a
   site, edge-bff takes the waiting ones page after page at once (`more`, app/alerts.py AlertLoop), and a firing that is
   still dropped is counted (/health pending_dropped) and logged. */
export const PENDING_MAX = 50_000;
export const FIRINGS_PER_ANSWER = 500;

export interface HeldAlert {
  alert_id: string; ticker: string; timeframe: string; trigger: Trigger;
  conditions: AlertCondition[];        // checked and normalized, each drawing condition with its geometry
  reads_flow: boolean;
  reads_bars: boolean;                  // with reads_flow: read on the live bar too (conditions.ts Checked)
  /** reads a share's HAKA/HAKI beside its broker rows (contract.ts readsBoth): its files are loaded with it, and a day counts once both are there */
  reads_day: boolean;
  /** a coin's: a condition reads a futures indicator, so the alert is read on whole candles (coins.ts) */
  reads_contract: ContractNeed | null;
  def: string;                          // the definition's identity (conditions without geometry, timeframe, trigger)
  look: string;                         // def plus the geometry: an evaluation is kept while it stays
  state: AlertState | null;
  /** EXEC-ALERT-LAYOUTS L3 (ERRORS M996): edge-bff's revision of the alert; a state is handed with it, and handed again when
      a feed brings a new revision of the same definition (an edit of its name, its notices), so edge-bff never loses it */
  rev: number | null;
  error?: { code: string; field: string; message: string };
  /** why it is not being read as it should, and since when (ms): told to edge-bff at every exchange, for the person whose alert it is (ERRORS M1767) */
  blind?: { why: Blind; since: number; message?: string };
}
interface SiteHeld { version: string; alerts: Map<string, HeldAlert> }

const TICKER = /^[A-Z0-9]{1,12}$/;
const isObj = (x: unknown): x is Record<string, unknown> => !!x && typeof x === 'object' && !Array.isArray(x);
/** the timeframes an alert of a ticker can have: those of its chart */
export const timeframesOf = (ticker: string): readonly string[] => isAsset(ticker) ? ASSET_TIMEFRAMES : ALERT_TIMEFRAMES;
export const isTicker = (x: unknown): x is string => typeof x === 'string' && (TICKER.test(x) || isAsset(x));

/** One feed entry as the worker holds it (an entry it cannot read is held with its error and never fires). */
export function heldOf(a: unknown, before: HeldAlert | undefined, limits?: GrammarLimits): HeldAlert | null {
  if (!isObj(a) || typeof a.alert_id !== 'string' || !/^a_[0-9a-f]{20}$/.test(a.alert_id)) return null;
  const ticker = isTicker(a.ticker) ? a.ticker : '';
  const timeframe = (timeframesOf(ticker) as readonly string[]).includes(a.timeframe as string) ? a.timeframe as string : '';
  const trigger = (TRIGGERS as readonly string[]).includes(a.trigger as string) ? a.trigger as Trigger : 'bar';
  const raw = Array.isArray(a.conditions) ? a.conditions : [];
  const def = JSON.stringify([raw.map(c => isObj(c) ? Object.fromEntries(Object.entries(c).filter(([k]) => k !== 'geometry')) : c), timeframe, trigger]);
  const look = def + JSON.stringify(raw.map(c => isObj(c) ? c.geometry ?? null : null));
  const state = before && before.def === def ? before.state : stateOf(a.state);
  const rev = typeof a.revision === 'number' && Number.isInteger(a.revision) ? a.revision : null;
  const base = { alert_id: a.alert_id, ticker, timeframe, trigger, def, look, state, rev };
  if (!ticker || !timeframe) return { ...base, conditions: [], reads_flow: false, reads_bars: false, reads_day: false, reads_contract: null, error: { code: 'INVALID_ALERT', field: !ticker ? 'ticker' : 'timeframe', message: 'the alert names no ticker or timeframe the worker reads' } };
  try {
    const checked = checkConditions(raw, limits, isAsset(ticker), rolls(ticker, timeframe));
    const conditions = checked.conditions.map((c, k): AlertCondition => c.kind === 'drawing' ? { ...c, geometry: (raw[k] as DrawingCondition).geometry ?? null } : c);
    return { ...base, conditions, reads_flow: checked.reads_flow, reads_bars: checked.reads_bars, reads_day: readsBoth(checked.conditions), reads_contract: contractNeed(checked.conditions) };
  } catch (e) {
    const x = e as { code?: string; field?: string; message?: string };
    return { ...base, conditions: [], reads_flow: false, reads_bars: false, reads_day: false, reads_contract: null, error: { code: x.code ?? 'INVALID_CONDITION', field: x.field ?? 'conditions', message: x.message ?? String(e) } };
  }
}

export class Sites {
  private held = new Map<Site, SiteHeld>();
  private pending = new Map<Site, Map<string, Firing>>();
  private changed = new Map<Site, Map<string, AlertState>>();
  private limits?: GrammarLimits;
  /** the waiting firings dropped past PENDING_MAX since the start (check round r2 L-06; /health) */
  dropped = 0;
  private droppedLoggedAt = 0;
  constructor(limits?: GrammarLimits) { this.limits = limits }

  /** what a reading found of an alert: `why` it is not read as it should be, null when it is */
  see(site: Site, alertId: string, why: Blind | null, now: number, message?: string): void {
    const h = this.held.get(site)?.alerts.get(alertId); if (!h) return;
    if (!why) delete h.blind; else if (h.blind?.why !== why) h.blind = { why, since: h.blind?.since ?? now, ...(message ? { message: message.slice(0, 200) } : {}) };
  }
  /** the alerts of both sites that are not read as they should be, for /health: how many, since when, and the reasons */
  blind(): Record<string, { alerts: number; since: number }> {
    const out: Record<string, { alerts: number; since: number }> = {};
    for (const { blind: b } of SITES.flatMap(s => this.alerts(s))) if (b) { const o = out[b.why] ??= { alerts: 0, since: b.since }; o.alerts++; o.since = Math.min(o.since, b.since) }
    return out;
  }
  alerts(site: Site): HeldAlert[] { return [...(this.held.get(site)?.alerts.values() ?? [])] }
  version(site: Site): string | null { return this.held.get(site)?.version ?? null }
  counts(): Record<string, { alerts: number; unreadable: number; pending: number }> {
    return Object.fromEntries(SITES.map(s => { const a = this.alerts(s); return [s, { alerts: a.length, unreadable: a.filter(x => x.error).length, pending: this.pending.get(s)?.size ?? 0 }] }));
  }

  /** The firings and the new state of an evaluation of one alert of a site. `def`: the definition it was read under; an
      evaluation of a definition the feed has since replaced (the person edited the alert while the cycle ran) records
      nothing: the edited alert starts afresh at the next reading (CONTRACT 2.2; check round r2 E-04). */
  record(site: Site, alertId: string, firings: readonly Firing[], state: AlertState, def?: string): void {
    const h = this.held.get(site)?.alerts.get(alertId);
    if (!h || (def !== undefined && h.def !== def)) return;
    const was = JSON.stringify(h.state);
    h.state = state;
    if (was !== JSON.stringify(state)) { let m = this.changed.get(site); if (!m) this.changed.set(site, m = new Map()); m.set(alertId, state) }
    if (!firings.length) return;
    let p = this.pending.get(site);
    if (!p) this.pending.set(site, p = new Map());
    for (const f of firings) p.set(f.firing_id, f);
    while (p.size > PENDING_MAX) {
      p.delete(p.keys().next().value as string);
      this.dropped++;
      const t = Date.now();
      if (t - this.droppedLoggedAt > 60_000) { this.droppedLoggedAt = t; console.warn(JSON.stringify({ event: 'alert_firings_dropped', site, dropped: this.dropped, pending_max: PENDING_MAX })) }
    }
  }

  /** POST /v1/exchange: the acks applied, the feed replaced when one came, the waiting firings and changed states. */
  exchange(site: Site, version: string, alerts: unknown[] | null, acks: readonly string[]): { firings: Firing[]; states: Record<string, AlertState>; revs?: Record<string, number | null>; resend: boolean; more?: boolean; blind?: Record<string, { why: Blind; since: number; message?: string }> } {
    const p = this.pending.get(site);
    for (const id of acks) p?.delete(id);
    if (alerts === null) {
      if (!this.held.has(site)) return { firings: [], states: {}, resend: true };
    } else {
      const before = this.held.get(site)?.alerts, next = new Map<string, HeldAlert>(), now = Date.now();
      for (const a of alerts) {
        const was = before?.get((a as { alert_id?: string })?.alert_id ?? ''), h = heldOf(a, was, this.limits);
        if (!h) continue;
        next.set(h.alert_id, h);
        if (h.error) h.blind = { why: 'unreadable', since: was?.blind?.why === 'unreadable' ? was.blind.since : now, message: h.error.message }; else if (was?.blind && was.blind.why !== 'unreadable') h.blind = was.blind;
        // check round r2 E-04: an alert whose definition changed starts afresh (heldOf takes the state edge-bff reset): the
        // state the old definition left, not yet handed over, is not handed (edge-bff would save it onto the edited alert),
        // and a firing of the old definition still waiting goes to the Log without a state
        if (was && was.def !== h.def) {
          this.changed.get(site)?.delete(h.alert_id);
          for (const f of this.pending.get(site)?.values() ?? []) if (f.alert_id === h.alert_id) delete (f as { state?: unknown }).state;      // edge-bff writes none of another arm (ERRORS M1763); one from before the arm goes to the Log
        } else if (was && was.rev !== h.rev && h.state) {
          // L3 (ERRORS M996): the same definition at a new revision: its state is handed again, under the new revision
          let m = this.changed.get(site); if (!m) this.changed.set(site, m = new Map()); m.set(h.alert_id, h.state);
        }
      }
      this.held.set(site, { version, alerts: next });
    }
    const states = Object.fromEntries(this.changed.get(site) ?? []);
    this.changed.delete(site);
    // L3: the revision each state was read under (the alert's revision held now: a reading records only onto its definition)
    const held = this.held.get(site)?.alerts, revs = Object.fromEntries(Object.keys(states).map(k => [k, held?.get(k)?.rev ?? null]));
    const waiting = this.pending.get(site)?.size ?? 0;
    // r2 L-06: `more` tells edge-bff that more firings wait than one answer carries, so it asks again at once
    return { firings: [...(this.pending.get(site)?.values() ?? [])].slice(0, FIRINGS_PER_ANSWER), states, revs, resend: false, more: waiting > FIRINGS_PER_ANSWER, blind: Object.fromEntries(this.alerts(site).filter(a => a.blind).map(a => [a.alert_id, a.blind!])) };
  }
}
