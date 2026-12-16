/* EXEC-BACKTEST-REVAMP Stage D (D5; user 2026-11-15 "satu bahasa kondisi bersama", decision 2a; 2026-11-16 "Opsi C"): the
   shared condition grammar on the page. The condition window lists the Screener's catalog (its own entries.ts entriesOf,
   the rows the design's CWDATA was taken from); a row the page's own cards cannot write exactly becomes a card of kind
   'test', the Screener's own card (forms.ts) whose wire condition the worker computes (the page never does: CONTRACT.md
   13.9, tests/worker-only.test.mjs). Whether the Backtest can read a row is derived, never listed here: the backtest
   catalog's grammar_refusals (the worker's reference kinds without a per-day value), its flow_indicators (each Flow
   indicator's availability and reason; the point-in-time ones only in an admin's catalog, edge-bff rights.py) and the
   Screener catalog's own availability of the entry on this publication. Pure: no DOM. */
import type { BrokerRef, CatalogMetric, CatalogResponse } from '../../screener/src/core/contract.ts';
import { entriesOf, type Entry } from '../../screener/src/entries.ts';
import { cardErrors, condText, newCard, toWire as screenerWire, type Card as ScreenerCard } from '../../screener/src/forms.ts';
import { defaultOp, opText } from '../../screener/src/operators.ts';
import type { Catalog, Condition } from './core/contract.ts';
import { CAT } from './env.ts';
import type { TestCard } from './api/types.ts';

/** the Screener catalog as entries (empty until it answers); `brokers` its published broker list (code, name, domicile,
    class: the names and class dots of the broker field, brokerfield.ts; EXEC-TERMINAL-REFINE R9); `cat` the catalog as
    it answered (the entries are made again from it when the Backtest catalog answers later: withBacktestDefaults) */
export const SC: { entries: Entry[]; by: Map<string, Entry>; state: 'loading' | 'ready' | 'failed'; reason: string; brokers: BrokerRef[]; cat: CatalogResponse | null } =
  { entries: [], by: new Map(), state: 'loading', reason: '', brokers: [], cat: null };
export function setScreenerCatalog(cat: CatalogResponse) {
  SC.cat = cat;
  SC.entries = entriesOf(withBacktestDefaults(cat)); SC.by = new Map(SC.entries.map(e => [e.key, e])); SC.state = 'ready';
  SC.brokers = cat.data?.brokers ?? [];
}
/** the Backtest catalog answered after the Screener's: its entries again, at the Backtest's own numbers (a card already
    on the strategy keeps its settings: before this catalog no Flow row can be added, refusalOf) */
export function backtestCatalogArrived() { if (SC.cat) setScreenerCatalog(SC.cat) }

/* UD306, UD308, UD311 (the user 2026-12-16: "306 307 308 setuju", "Ok setuju"; ERRORS M796). The Screener holds the last
   60 sessions of broker data, and its catalog fits a Flow condition to them (K1): FL08, FL09 and FL21's built-in baseline
   opens at 59 and FL37's at 40 where the registry's is 250, a Reference line's look-back at 59 where it is 120 (UD282),
   a "Within" or an operator's length above what the window leaves is refused, an operator opens within half of it (FL01's
   percentile at 29 sessions), and a line that reads more than 60 sessions is not offered. The Backtest reads the whole
   history. One rule, derived from the Backtest catalog (its flow_indicators[]), never listed: on this page a Flow
   condition has the Backtest's window, the whole history:
   - its numbers open at the Backtest's (`defaults`: the registry's, no session cap);
   - the window holds every session (`sessions` Infinity), so nothing is refused, left out or opened smaller for it (the
     shared entries.ts, operators.ts and forms.ts read the window from here; the worker's own limits still hold);
   - a number the window lowers (`filled`: what a run takes when the request leaves it out at the default setup) is
     stated on the wire unless the card is at its default setup and shows exactly `filled` (forms.ts flowRef). A run
     fills a left-out number at the Screener's window (the worker's validation, grammar.ts checkTest), so FL08's baseline
     left out runs at 59 (measured on the run's own path; M796 said 250, wrongly): stated, the 250 the card shows runs,
     and a request saved before (left out) computes and hashes as it did.
   A Reference line's numbers are stated with their line (forms.ts flowRef `when`). A Backtest catalog without `defaults`
   (an older worker) keeps the Screener's catalog as it is. The Screener page is not touched: it reads its own catalog. */
export function withBacktestDefaults(cat: CatalogResponse, flows: Catalog['flow_indicators'] = CAT?.flow_indicators): CatalogResponse {
  const by = new Map((flows ?? []).flatMap(f => f.defaults ? [[f.id, f] as const] : []));
  if (!by.size) return cat;
  const own = (m: CatalogMetric): CatalogMetric => {
    const f = m.flow ? by.get(m.id) : undefined;
    if (!f || !m.flow) return m;
    const d = f.defaults!, filled = f.filled ?? {}, has = (o: object, k: string) => Object.prototype.hasOwnProperty.call(o, k);
    return { ...m, flow: { ...m.flow, sessions: Number.POSITIVE_INFINITY,
      params: m.flow.params.map(p => has(d, p.key) ? { ...p, default: d[p.key], ...(has(filled, p.key) ? { filled: filled[p.key] } : {}) } : p) } };
  };
  return { ...cat, metrics: cat.metrics.map(own) };
}
export const screenerCatalogFailed = (message: string) => { SC.state = 'failed'; SC.reason = message };

/** the Screener's reference kind of an entry (an indicator entry has none: it is read per bar) */
const kindOf = (e: Entry): string => e.flow ? 'flow' : e.kind === 'indicator' ? 'indicator' : e.metricKind ?? e.kind;

/** Why the Backtest cannot read an entry, from the engine and the catalogs (null: it can). */
export function refusalOf(e: Entry): string | null {
  const refused = CAT?.grammar_refusals?.[kindOf(e)];
  if (refused) return `Not in the backtest: ${refused}.`;
  if (e.flow) {
    const f = (CAT?.flow_indicators ?? []).find(x => x.id === e.key);
    if (!f) return 'Not in the backtest for this account.';
    if (!f.available) return `Not in the backtest: ${f.reason ?? 'the broker data is not available'}.`;
  }
  if (!e.available) return e.reason || 'Not available on the published data.';
  return null;
}

/** a new test card on an entry at its defaults, or at condition `opt` with that condition's own defaults (the Screener's
    newCard: a category choice is the condition's default; checker B-1 2026-11-23: the window built the entry's default
    condition and then only renamed it, so a category form opened with an empty choice); its id the page's own */
export function mkTest(e: Entry, id: string, opt?: string): TestCard {
  const sc = newCard(e, [], opt ? { opt } : {});
  // an entry offered through the catalog's universal operators only (a flow series such as FL01's lots per transaction):
  // its default operator, as the Screener's builder opens it (operators.ts defaultOp)
  if (!opt && !e.opts.some(o => !o.pin) && e.ops) sc.op = defaultOp(e.ops, e, undefined, sc.params);   // a Reference line condition is not its own (EXEC-FL-SD-REF)
  return { id, type: 'test', on: true, entry: e.key, sc: { ...sc, id } };
}
/** the key a card's choice has in the window when it is an operator (no option of the entry) */
export const OP_CHOICE = '__op';
/** the operator's words (the window's only choice for such an entry) */
export const opWords = (e: Entry, c: TestCard): string => c.sc.op && e.ops ? opText(e.ops, e, c.sc.op, c.sc.params) : 'Operator';
export const entryOf = (c: TestCard): Entry | undefined => SC.by.get(c.entry);

/** the card's wire condition (kind 'test'), as the worker validates it */
export function testWire(c: TestCard): Condition {
  const e = entryOf(c), d = screenerWire(e, { ...c.sc, id: c.id, on: c.on });
  return { id: c.id, kind: 'test', enabled: c.on, test: d.test } as unknown as Condition;
}
/** whether the card can be sent: its entry is known and readable, and its fields are valid (the Screener's own checks) */
export function testReady(c: TestCard): boolean {
  const e = entryOf(c);
  return !!e && !refusalOf(e) && Object.keys(cardErrors(e, c.sc)).length === 0;
}
/** the card's plain name: the entry and its rule in the Screener's words ("RSI (14) greater than 70") */
export function testName(c: TestCard, tf = 'daily'): string {
  const e = entryOf(c);
  // EXEC-MULTI-TIMEFRAME F4c: on an intraday timeframe (timeframes.ts cardTf) the Screener's words name it
  return e ? condText(e, c.sc, tf) : 'Condition';
}
/** the card's group in the page's terms (the lanes' colour groups and needsFlow) */
export const testGroup = (c: TestCard): 'tech' | 'flow' | 'price' => {
  const e = entryOf(c);
  return !e ? 'tech' : e.flow || e.group === 'Flow' ? 'flow' : e.group === 'Candlestick' || e.group === 'PriceVolume' ? 'price' : 'tech';
};
export type { Entry, ScreenerCard };
