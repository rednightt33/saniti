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

/* UD306, UD308 (the user 2026-12-16: "306 307 308 setuju"; ERRORS M796). The Screener holds the last 60 sessions of broker
   data and its catalog caps a Flow number to them (K1): FL08, FL09 and FL21's built-in baseline at 59 and FL37's at 40
   where the registry's is 250, a Reference line's look-back at 59 where it is 120 (UD282), the Average and Percentile
   look-backs of FL08, FL21, FL33 and FL37 lower too. The Backtest reads the whole history: a number left out of the
   request is the registry's there, so this page showed 59 and the run computed 250. One rule, derived, never listed: a
   Flow condition on this page opens at the number the Backtest's run computes for each parameter left out (its own
   catalog's flow_indicators[].defaults, the Screener core's rule over the whole history), over the Screener catalog's.
   The wire is as before (forms.ts flowRef: a number at its default is left out, a Reference line's look-back stated with
   its line), so a request made before computes and hashes as it did (the run took 250 then too: the card now says so),
   and a number the user changes is stated and run as shown. A Backtest catalog without `defaults` (an older worker)
   keeps the Screener's numbers. The Screener page is not touched: it reads its own catalog.
   The same window also judged which Reference line conditions this page offers: the Screener catalog's `ref_depth` (the
   sessions each line reads at the Screener's capped numbers) against its 60 sessions, so FL08, FL21 and FL37's lines
   showed "The Screener holds the last 60 sessions ... not offered" here although the Backtest computes them (its run
   has no session cap, and its validation takes them: a line at 120 reads more than 60 on every indicator). With the
   Backtest's numbers the entry carries no `ref_depth`: every line is offered (entries.ts flowEntry offers a line whose
   depth it is not given). */
export function withBacktestDefaults(cat: CatalogResponse, flows: Catalog['flow_indicators'] = CAT?.flow_indicators): CatalogResponse {
  const by = new Map((flows ?? []).flatMap(f => f.defaults ? [[f.id, f.defaults] as const] : []));
  if (!by.size) return cat;
  const own = (m: CatalogMetric): CatalogMetric => {
    const d = m.flow ? by.get(m.id) : undefined;
    if (!d || !m.flow) return m;
    const { ref_depth: _window, ...flow } = m.flow;
    return { ...m, flow: { ...flow, params: flow.params.map(p => Object.prototype.hasOwnProperty.call(d, p.key) ? { ...p, default: d[p.key] } : p) } };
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
