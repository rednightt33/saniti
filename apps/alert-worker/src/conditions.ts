/* EXEC-TERMINAL-ALERTS A5 (go user 2026-12-17: "Go 1A 2A"; apps/edge-bff/alerts/CONTRACT.md 2.1, 2.4, 3): an alert's
   conditions checked (POST /v1/validate) and read on every bar of a ticker (the evaluation loop). No formula here: a test
   condition is the shared grammar's (Screener core bindCondition + conditionSignal, the A1 additions `crosses` and
   `channel` included) on the series the Backtest reads (backtest-worker grammar.ts seriesOfRef: IHSG, the whole broker
   history, the point-in-time guard of a Flow value across a broker basis); a drawing condition is the subject's series
   against the drawing's value per bar (shared/alert-geometry.ts) with the backtest core's compare and channel.

   The check:
   - a test is checked by the grammar's binding (bindCondition: every reference resolved, its parameters completed and
     capped, the sides' units comparable, the channel's and the cross's own rules: bounds the wrong way round, a cross
     either way against a level the price reads one bar late), after the refusals of the references with no per-bar
     value (a universe attribute, a cross-section value or rank, a Flow entry a backtest cannot read). Not the Screener's
     catalog of offered forms: those cards are chosen for comparing many stocks on one date (a Flow line in lots "is not
     comparable with a fixed number" across stocks), and an alert reads one stock, where any of the thirteen conditions
     on any output is the user's choice (the user 2026-12-17: the thirteen conditions on the indicators, the Alpha and
     the Flow indicators);
   - the eight Flow indicators that choose their brokers with later data (FL18, FL19, FL20, FL23, FL44, FL45, FL51, FL52)
     are read, as the Backtest reads them, in their point-in-time versions (pit/): each bar's value is the one the data
     up to that bar gave, so a cross compares yesterday's value as yesterday's data gave it (at the newest bar it is the
     Terminal's own value; the reasoning of the current-only values, CONTRACT 2.4);
   - a drawing condition: its subject checked as the left side of a test, its op against the drawing's kind (the
     geometry edge-bff hands with it), a fib retracement's level.
   Refusals name the field and how to pass (AGENTS.md "Gates and evidence"). */
import { CHANNEL_OPS, Calc, channel, compare } from '../../edge-bff/backtest/src/core/conditions.ts';
import type { ChannelOp, Op } from '../../edge-bff/backtest/src/core/conditions.ts';
import { ValidationError } from '../../edge-bff/backtest/src/core/registry.ts';
import { bindCondition, conditionSignal } from '../../edge-bff/screener/src/core/condition.ts';
import type { BoundCondition } from '../../edge-bff/screener/src/core/condition.ts';
import { METRICS_CATALOG } from '../../edge-bff/screener/src/core/catalog.ts';
import { FLOW_DATA_WORDS } from '../../edge-bff/screener/src/core/contract.ts';
import type { ConditionDef, Test } from '../../edge-bff/screener/src/core/contract.ts';
import { ScreenerError } from '../../edge-bff/screener/src/core/errors.ts';
import { FLOW_BY_ID, readsFlow } from '../../edge-bff/screener/src/core/flowmetrics.ts';
import { resolveSeries } from '../../edge-bff/screener/src/core/metrics.ts';
import type { ResolvedSeries, TickerBars } from '../../edge-bff/screener/src/core/metrics.ts';
import { GRAMMAR_DEFAULTS, checkTest, flowRefs, seriesOfRef, trimFlowShare } from '../../backtest-worker/src/grammar.ts';
import type { GrammarLimits } from '../../backtest-worker/src/grammar.ts';
import { hasD } from '../../backtest-worker/src/pit/evaluate.ts';
import { D_SPECS, isD } from '../../backtest-worker/src/pit/spec.ts';
import { asFlows, asLines } from './pit.ts';
import { SBY_ID } from '../../edge-bff/screener/src/core/registry.ts';
import { refOf, refRead } from '../../edge-bff/terminal/src/calc/flow.ts';
import FLOWS from '../../edge-bff/terminal/src/data/flowRegistry.json' with { type: 'json' };
import { drawingSeries, opsOf } from '../../edge-bff/shared/alert-geometry.ts';
import type { AlertDrawing } from '../../edge-bff/shared/alert-geometry.ts';
import type { AlertState } from './engine.ts';
import { contractEvent, contractFlag, contractLabel, contractRunning, readsContract, readsDay, readsShare } from './contract.ts';
import KINDS from '../../edge-bff/shared/alert-output-kinds.json' with { type: 'json' };

export const MAX_CONDITIONS = 5;
export const LINE_OPS = ['crosses', 'crosses_above', 'crosses_below', 'gt', 'lt'] as const;
export const POSITION_OPS = ['target_hit', 'stop_hit'] as const;

/** Reference kinds with no value on every bar (grammar.ts NOT_PER_DAY): refused in an alert. */
const NOT_A_SERIES = new Set(['universe', 'xsection', 'rank']);
/** the transforms that read IHSG beside the ticker's bars (transforms.ts) */
const INDEXED = new Set(['vs_index']);

export class AlertError extends Error {
  code: string; field: string; details?: Record<string, unknown>;
  constructor(code: string, field: string, message: string, details?: Record<string, unknown>) { super(message); this.code = code; this.field = field; this.details = details }
}
const bad = (field: string, message: string, details?: Record<string, unknown>): never => { throw new AlertError('INVALID_CONDITION', field, message, details) };
const isObj = (x: unknown): x is Record<string, unknown> => !!x && typeof x === 'object' && !Array.isArray(x);
/** a series with each missing value the last one before it (none before the first value): only the past is read */
function carried(s: ArrayLike<number | null | undefined>): (number | null)[] {
  const out: (number | null)[] = new Array(s.length);
  let last: number | null = null;
  for (let i = 0; i < s.length; i++) { const v = s[i]; if (typeof v === 'number' && Number.isFinite(v)) last = v; out[i] = typeof v === 'number' && Number.isFinite(v) ? v : last }
  return out;
}

export interface TestCondition { kind: 'test'; test: Test }
export interface DrawingRef { set_id: string; drawing_id: string; level?: number; /** where the figure stands in the pane the line is drawn in, [k, b]: at k x itself + b (ERRORS M2073); absent: at itself */ height?: [number, number] }
export interface DrawingCondition { kind: 'drawing'; subject: Record<string, unknown>; op: string; drawing: DrawingRef; geometry?: AlertDrawing | null }
export type AlertCondition = TestCondition | DrawingCondition;
/** reads_flow: a condition reads broker data (a Flow series); reads_bars: one reads the ticker's own bars (a price, an
    indicator, a pattern, a transform of one, a drawing's price subject). An alert that reads both is read on the live bar
    against the latest published Flow values and again when the day's broker data is out (EXEC-ALERT-LINE-GAP decisions 6
    and 7; engine.ts); one that reads broker data only, at its data dates. */
export interface Checked { reads_flow: boolean; reads_bars: boolean; line_gap: boolean; conditions: AlertCondition[] }
/** line_gap: a condition reads a price's distance from a line (the shared grammar's transform `gap`: Above By / Below By).
    edge-bff counts such an alert, and one that reads both bars and Flow data, within the plan's line alerts (UD465). */
export function readsGap(x: unknown): boolean {
  if (Array.isArray(x)) return x.some(readsGap);
  if (!isObj(x)) return false;
  return (x.kind === 'transform' && x.fn === 'gap') || Object.values(x).some(readsGap);
}
/** Whether a checked reference tree names the ticker's own bars: a price, an indicator or a pattern anywhere in it (a
    Flow series reads broker data; a transform reads its operands). */
export function readsBars(x: unknown): boolean {
  if (Array.isArray(x)) return x.some(readsBars);
  if (!isObj(x)) return false;
  if (x.kind === 'contract') return !readsDay(x);                      // a share's that reads the day's files is read as a Flow series
  if (x.kind === 'price' || x.kind === 'indicator' || x.kind === 'pattern') return true;
  if (x.kind === 'flow') return false;
  return Object.values(x).some(readsBars);
}
/** Whether a checked test reads the ticker's own bars, from the grammar's own account of what each series reads (a
    resolved series' `inputs`: a transform that reads the close itself, as a distance from a line does, counts though it
    names no price). */
function testReadsBars(test: unknown, limits: GrammarLimits): boolean {
  if (readsBars(test)) return true;
  try {
    const b = bindCondition({ id: 'bars', enabled: true, test: asLines(test) } as unknown as ConditionDef, 'bars', { capBudgetMs: limits.capBudgetMs, withinMax: limits.withinMax, catalog: METRICS_CATALOG, oneStock: true });
    return b.series.some(r => (r.inputs ?? []).length > 0);
  } catch { return false }
}

/** A grammar refusal (the Backtest's ValidationError or the Screener's ScreenerError) as an AlertError, with `rename`
    applied to its field and words (a channel checked as its sides names the channel's own fields). */
function asAlert(e: unknown, field: (s: string) => string = s => s): unknown {
  // the Backtest's words name its own place ("in a backtest"); an alert reads the same rule
  const rename = (s: string) => field(s).split('in a backtest').join('in an alert').split('a backtest ').join('an alert ');
  if (e instanceof ValidationError) return new AlertError(e.code, rename(e.field), rename(e.message), (e as { details?: Record<string, unknown> }).details);
  if (e instanceof ScreenerError) return new AlertError(e.code, rename(e.field ?? ''), rename(e.message), e.details);
  return e;
}

/** A test as the tests the Backtest's validation reads; `rename` per part puts a refusal's field on the alert's own test. */
interface Parts { tests: unknown[]; renames: ((s: string) => string)[] }
function partsOf(t: unknown, at: string): Parts {
  if (isObj(t) && t.kind === 'channel') {
    if (!CHANNEL_OPS.includes(t.op as ChannelOp)) bad(`${at}.op`, `${at}.op: a channel test's op is one of ${CHANNEL_OPS.join(', ')} (right: "enters"; wrong: "into").`);
    // each bound as the comparison the catalog offers for it: the subject above the upper bound, below the lower one
    // (a VALUE test against a number, a STATE comparison against a series)
    const part = (b: unknown, op: 'gt' | 'lt') => isObj(b) && !('kind' in b) && 'value' in b
      ? { kind: 'value', metric: t.of, op, value: b.value } : { kind: 'state', lhs: t.of, op, rhs: b };
    const side = (which: 'upper' | 'lower') => (s: string) => s.split(`${at}.lhs`).join(`${at}.of`).split(`${at}.metric`).join(`${at}.of`)
      .split(`${at}.rhs`).join(`${at}.${which}`).split(`${at}.value`).join(`${at}.${which}.value`);
    return { tests: [part(t.upper, 'gt'), part(t.lower, 'lt')], renames: [side('upper'), side('lower')] };
  }
  if (isObj(t) && t.kind === 'event' && isObj(t.signal) && t.signal.op === 'crosses')
    return { tests: [{ ...t, signal: { ...t.signal, op: 'crosses_above' } }], renames: [s => s] };
  if (isObj(t) && t.kind === 'window') {
    const inner = partsOf(t.test, `${at}.test`);
    return { tests: inner.tests.map(x => ({ ...t, test: x })), renames: inner.renames };
  }
  return { tests: [t], renames: [s => s] };
}

/** whether a point-in-time Flow line is read through a transform somewhere (a distance from it, how far it moved) */
const moved = (x: unknown, inside = false): boolean => Array.isArray(x) ? x.some(y => moved(y, inside)) : isObj(x) && (inside && x.kind === 'flow' && isD(x.metric) || Object.values(x).some(y => moved(y, inside || x.kind === 'transform')));
/** One test checked and normalized (parameters complete), or an AlertError naming its field. */
export function checkAlertTest(test: unknown, field: string, limits: GrammarLimits = GRAMMAR_DEFAULTS): Test {
  if (!isObj(test)) bad(`${field}.test`, `${field}.test is a test of the shared condition grammar, e.g. {"kind": "state", "lhs": {"kind": "price", "field": "close"}, "op": "gt", "rhs": {"value": 1000}}.`);
  refuseRefs(test, `${field}.test`);
  if (hasD(test) && !moved(test)) {
    // a point-in-time Flow line compared as it is: the Backtest's own refusals first (pit/: its parameters, the two sides'
    // units), a channel or a cross either way checked as its parts; what it takes is then bound below as it will be read
    const parts = partsOf(test, `${field}.test`);
    parts.tests.forEach((t, k) => { try { checkTest({ test: t }, field, limits) } catch (e) { throw asAlert(e, parts.renames[k]) } });
  }
  valueShape(test, `${field}.test`);
  // the grammar's binding: every reference resolved (ids, outputs, parameters complete, the length caps), the sides'
  // units comparable, the channel's and the cross's own rules; its test is the normalized one
  let bound: Test;
  try { bound = asFlows(bindCondition({ id: 'check', enabled: true, test: asLines(test) } as unknown as ConditionDef, field, { capBudgetMs: limits.capBudgetMs, withinMax: limits.withinMax, catalog: METRICS_CATALOG, oneStock: true }).test as Test) }
  catch (e) { throw asAlert(e) }
  return offered(bound, `${field}.test`);
}

/** ERRORS M1415: what the dialog does not offer the worker does not take either, however the request came. Read on the
    normalized condition (every output named): an output whose kind is `none` in shared/alert-output-kinds.json, the file
    the dialog is built from, has no alert (a set of lines, a band's edge, a level that is drawn). */
function offered<T>(x: T, field: string): T {
  for (const r of flowRefs(x, field)) noAlert('flows', String(r.ref.metric), r.ref.output, `${r.field}.output`);
  walkRefs(x, field, (v, f) => { if (v.kind === 'indicator') noAlert('indicators', String(v.indicator), v.output, `${f}.output`) });
  return x;
}
function noAlert(group: 'indicators' | 'flows', id: string, output: unknown, field: string): void {
  const kinds = KIND_OF[group][id];
  if (!kinds || typeof output !== 'string' || kinds[output] !== 'none') return;
  const right = Object.keys(kinds).filter(o => kinds[o] !== 'none');
  bad(field, `${field}: ${id}'s output ${output} has no alert (it is only drawn on the chart); use ${right.length ? `one of ${right.join(', ')} (right: "${right[0]}"; wrong: "${output}")` : 'a price field, an indicator or another Flow output'}.`, { allowed: right });
}
/** Every object of a condition with its field, outside in. */
function walkRefs(x: unknown, field: string, see: (v: Record<string, unknown>, f: string) => void): void {
  if (Array.isArray(x)) return x.forEach((y, k) => walkRefs(y, `${field}[${k}]`, see));
  if (!isObj(x)) return;
  see(x, field);
  for (const [k, w] of Object.entries(x)) if (k !== 'kind') walkRefs(w, `${field}.${k}`, see);
}
/** Why a Flow entry has no value on every bar an alert reads; null when it has one. `needs` names a dataset beside the
    broker data (the trade flow) that this worker does not load, so the entry would be read without a value, for ever
    silent (ERRORS M1415). */
type FlowEntry = { id: string; compute?: string; requires?: string; needs?: keyof typeof FLOW_DATA_WORDS };
const notPerBar = (e: FlowEntry | undefined): string | null => !e ? null : e.requires ? `it needs data not published: ${e.requires}`
  : e.needs ? `it reads the ${FLOW_DATA_WORDS[e.needs]}, which alerts do not read yet` : e.compute !== 'terminal' ? "it is the Screener's own entry on its broker window" : null;

/** The references of a test the alert cannot read on every bar (a universe attribute, a cross-section value or rank: a
    screen-date value), and the Flow entries with no per-bar value (the Backtest's refusals, grammar.ts flowRefusal). */
function refuseRefs(test: unknown, field: string): void {
  const todo: [unknown, string][] = [[test, field]];
  while (todo.length) {
    const [v, f] = todo.pop()!;
    if (Array.isArray(v)) { v.forEach((x, k) => todo.push([x, `${f}[${k}]`])); continue }
    if (!isObj(v)) continue;
    if (typeof v.kind === 'string' && NOT_A_SERIES.has(v.kind))
      bad(`${f}.kind`, `${f}: a ${v.kind} reference is a value on the screen date only, so an alert cannot read it on every bar; use a price field, an indicator or a Flow output.`);
    if (v.kind === 'flow' && typeof v.metric === 'string' && !isD(v.metric)) {
      const e = FLOW_BY_ID[v.metric] as FlowEntry | undefined, why = notPerBar(e);
      if (why) bad(`${f}.metric`, `${f}.metric: ${e!.id} has no value on every bar of the stock (${why}); use another Terminal Flow indicator (right: "FL24").`);
    }
    for (const [k, w] of Object.entries(v)) if (k !== 'kind') todo.push([w, `${f}.${k}`]);
  }
}
const VALUE_OPS = ['gt', 'lt', 'ge', 'le', 'eq', 'ne', 'between', 'outside'];
/** A VALUE test's operator and numbers (the binding reads them as given), also inside a window. */
function valueShape(t: Record<string, unknown>, f: string): void {
  if (t.kind === 'window' && isObj(t.test)) return valueShape(t.test, `${f}.test`);
  if (t.kind !== 'value') return;
  if (!VALUE_OPS.includes(t.op as string)) bad(`${f}.op`, `${f}.op is one of ${VALUE_OPS.join(', ')} (right: "ge"; wrong: ">=").`, { allowed: VALUE_OPS });
  if (typeof t.value !== 'number' || !Number.isFinite(t.value)) bad(`${f}.value`, `${f}.value is a number (right: 3; wrong: "3%").`);
  if (t.op === 'between' || t.op === 'outside') {
    if (typeof t.value2 !== 'number' || !Number.isFinite(t.value2)) bad(`${f}.value2`, `${f}.value2 is the upper number of the range (right: value 30, value2 70).`);
    if ((t.value2 as number) < (t.value as number)) bad(`${f}.value2`, `${f}.value2 is at least value (right: value 30, value2 70; wrong: value 70, value2 30).`);
  }
}

/** A drawing condition's subject: one series reference (a price field, an indicator or Flow output, a transform of one),
    resolved as the grammar resolves a side (parameters complete), with the refusals of a test's references. */
export function checkSubject(x: unknown, field: string, limits: GrammarLimits = GRAMMAR_DEFAULTS): Record<string, unknown> {
  if (!isObj(x) || typeof x.kind !== 'string')
    return bad(field, `${field} is the price field or a series the drawing is compared with (right: {"kind": "price", "field": "close"}; wrong: "close").`);
  if (NOT_A_SERIES.has(x.kind)) bad(`${field}.kind`, `${field}: a ${x.kind} reference has no value on every bar, so a drawing cannot be compared with it; use a price field, an indicator or a Flow output.`);
  // a point-in-time Flow version is checked by the Backtest's own check of its parameters (as a side of a state test), before
  // the refusal of the Screener's own entries, which it is not (ERRORS E2-05: a drawing on FL18-FL20, FL44, FL45 was refused)
  if (hasD(x)) return (checkAlertTest({ kind: 'state', lhs: x, op: 'gt', rhs: { value: 0 } }, field.replace(/\.subject$/, ''), limits) as unknown as { lhs: Record<string, unknown> }).lhs;
  for (const r of flowRefs(x, field)) {
    const e = typeof r.ref.metric === 'string' ? FLOW_BY_ID[r.ref.metric] as FlowEntry | undefined : undefined, why = notPerBar(e);
    if (why) bad(`${r.field}.metric`, `${r.field}.metric: ${e!.id} has no value on every bar of the stock (${why}); use another Terminal Flow indicator (right: "FL24").`);
  }
  let ref: Record<string, unknown>;
  try { ref = resolveSeries(x as never, field, { capBudgetMs: limits.capBudgetMs, catalog: METRICS_CATALOG, oneStock: true }).ref as unknown as Record<string, unknown> }
  catch (e) { throw asAlert(e) }
  return offered(ref, field);
}

/* ERRORS T-01: "Appears" on an event output (1 on each bar it happens) is the output on this bar. The dialog wrote it before
   as a cross above 0.5, which misses an event on two bars in a row and one right after a bar without data; an alert stored
   that way is read the new way (the output's kind from shared/alert-output-kinds.json, the file the dialog reads). */
const KIND_OF = KINDS as { indicators: Record<string, Record<string, string>>; flows: Record<string, Record<string, string>> };
const eventOutput = (r: unknown) => isObj(r) && ((r.kind === 'indicator' && KIND_OF.indicators[String(r.indicator)]?.[String(r.output)] === 'event')
  || (r.kind === 'flow' && KIND_OF.flows[String(r.metric)]?.[String(r.output)] === 'event') || contractEvent(r));
/** an output that holds or happens (1 or 0), beside the 0.5 the window writes for it */
const flagged = (r: unknown): boolean => { const kind = isObj(r) ? r.kind === 'indicator' ? KIND_OF.indicators[String(r.indicator)]?.[String(r.output)] : r.kind === 'flow' ? KIND_OF.flows[String(r.metric)]?.[String(r.output)] : contractFlag(r) : null; return kind === 'event' || kind === 'state' };
const halved = (g: Record<string, unknown> | undefined): boolean => isObj(g?.rhs) && !('kind' in g!.rhs) && g!.rhs.value === 0.5 && flagged(g!.lhs);
/** Whether a condition is about such an output, so its message has no figure to tell */
export const tellsAFlag = (c: AlertCondition | undefined): boolean => { const t = (c as { test?: Record<string, unknown> } | undefined)?.test; return !!t && (halved(t) || isObj(t.signal) && halved(t.signal)) };
/** Whether what a condition asks for happens on one candle (a crossing, a new breakout), rather than holding from then on */
export const momentary = (c: AlertCondition): boolean => { const t = (c as { test?: Record<string, unknown> }).test; return c.kind === 'drawing' ? !['gt', 'lt', 'inside', 'outside'].includes(c.op) : !!t && (t.kind === 'event' && (t.within ?? 1) === 1 || t.kind === 'state' && eventOutput(t.lhs)) };
export function appearsOf(t: unknown): unknown {
  if (!isObj(t) || t.kind !== 'event' || (t.within ?? 1) !== 1 || !isObj(t.signal)) return t;
  const g = t.signal as Record<string, unknown>, rhs = g.rhs as Record<string, unknown> | undefined;
  return g.op === 'crosses_above' && isObj(rhs) && !('kind' in rhs) && rhs.value === 0.5 && eventOutput(g.lhs)
    ? { kind: 'state', lhs: g.lhs, op: 'gt', rhs: { value: 0.5 } } : t;
}

/* ERRORS M1026: the Terminal hands an indicator's settings as its chart holds them, the ones that only draw it included
   (how it is plotted, its guide levels, the contrast colour of its reference line, a note). A condition has no such setting
   and refused the alert, on 35 of the 47 Flow indicators the dialog offers (and on ADR and RVOL). A setting the chart's
   own registry marks as drawing only, or the calculation does not read, changes no value: it is left out here, so the
   alert reads what the chart draws. Derived per indicator from the registries; a setting that does change a value and a
   condition does not take (FL49's window), or one no registry names, is still refused by name. */
const DRAWN_KINDS = new Set(['levels', 'button', 'fixed']);
interface FlowParam { key: string; kind: string; terminal_only?: boolean }
const CHART_PARAMS = new Map<string, Map<string, FlowParam>>((FLOWS as unknown as { indicators: { id: string; params: FlowParam[] }[] }).indicators
  .map(r => [r.id, new Map(r.params.map(p => [p.key, p]))]));
/** Whether setting `key` of indicator or Flow `id` only draws it (see above). */
export function onlyDraws(kind: 'indicator' | 'flow', id: string, key: string): boolean {
  if (kind === 'indicator') return !!SBY_ID[id]?.hidden_params.some(h => h.key === key);
  const p = CHART_PARAMS.get(id)?.get(key);
  if (!p) return false;
  // a point-in-time version (pit/spec.ts) names what it takes; a switch it does not take only shows or hides a line (FL23's total)
  if (isD(id)) return !!D_SPECS[id] && !D_SPECS[id].keys.includes(key) && (DRAWN_KINDS.has(p.kind) || p.kind === 'bool' || !!p.terminal_only);
  if (p.terminal_only) return true;                                     // the chart's plot, contrast colour and STD band (flowRegistry.json)
  const q = (FLOW_BY_ID[id] as unknown as { params?: { key: string; condition?: boolean; display_only?: boolean }[] } | undefined)?.params?.find(x => x.key === key);
  return !!q && !q.condition && (DRAWN_KINDS.has(p.kind) || !!q.display_only);
}
/** A condition without the settings that only draw its indicators (a copy where one is left out, the same object otherwise). */
export function withoutDrawing(x: unknown): unknown {
  if (Array.isArray(x)) { const y = x.map(withoutDrawing); return y.some((v, i) => v !== x[i]) ? y : x }
  if (!isObj(x)) return x;
  const id = x.kind === 'indicator' ? x.indicator : x.kind === 'flow' ? x.metric : null;
  let out: Record<string, unknown> = x;
  for (const [k, v] of Object.entries(x)) {
    if (k === 'params' && typeof id === 'string') {
      if (!isObj(v)) continue;
      const kept = Object.entries(v).filter(([q]) => !onlyDraws(x.kind as 'indicator' | 'flow', id, q));
      if (kept.length < Object.keys(v).length) out = { ...out, params: Object.fromEntries(kept) };
      continue;
    }
    if (k === 'geometry') continue;                                     // the drawing edge-bff hands: no reference in it
    const y = withoutDrawing(v);
    if (y !== v) out = { ...out, [k]: y };
  }
  return out;
}

/** EXEC-COIN-ALERTS: what the ticker's market has. A coin has no brokers and is not measured against IHSG; a share has no perpetual contract, and its own indicators (FL902) no coin. */
function ofMarket(x: unknown, field: string, asset: boolean): void {
  if (!asset) { let futures = false; walkRefs(x, field, v => { futures ||= v.kind === 'contract' && !readsShare(v) }); if (futures) bad(field, `${field}: a futures indicator belongs to a coin; a stock has none (right on a stock: {"kind": "indicator", "indicator": "I13", "output": "rsi"}).`); return }
  walkRefs(x, field, (v, f) => {
    if (v.kind === 'contract' && readsShare(v)) bad(`${f}.indicator`, `${f}: ${String(v.indicator)} is counted on a stock's days; a coin has its own (right on a coin: {"kind": "contract", "indicator": "DV21", "output": "new_up", "params": {}}).`);
    if (v.kind === 'flow') bad(`${f}.metric`, `${f}: ${String(v.metric)} reads the brokers of a stock; a coin has none (right on a coin: {"kind": "contract", "indicator": "DV10", "output": "is_xl", "params": {}} or a price indicator).`);
    if (v.kind === 'transform' && INDEXED.has(String(v.fn))) bad(`${f}.fn`, `${f}: ${String(v.fn)} compares with IHSG, which a coin is not measured against.`);
  });
}

/** a sum since the first candle that is loaded (OBV, ADL, a cumulative CVD): the registry says so of an indicator (history_class), the list of its outputs of a futures one */
const running = (r: unknown): boolean => isObj(r) && (contractRunning(r) || r.kind === 'indicator' && (SBY_ID[String(r.indicator)]?.outputs as readonly { key: string; history_class?: string }[] | undefined)?.find(o => o.key === r.output)?.history_class === 'cumulative');
/** ERRORS M1769: on a coin's candles shorter than a day the oldest file goes at the turn of a month or a year, and with it a part of every such sum: no number and no drawing stays beside it. Its own line and how far it moves do */
function noLevelOfASum(x: unknown, field: string): void {
  const no = (f: string) => bad(f, `${f}: this is a sum since the first candle that is loaded, so its height changes when an old month goes; compare it with its own average or reference line, or ask how far it moves (right: {"kind": "value", "metric": {"kind": "transform", "fn": "change", "of": ..., "args": {"bars": 3}}, "op": "ge", "value": 100}; wrong: "above 500"), or read it on 1D.`);
  const number = (y: unknown) => isObj(y) && !('kind' in y);
  walkRefs(x, field, (v, f) => {
    if ('lhs' in v && (running(v.lhs) && number(v.rhs) || running(v.rhs) && number(v.lhs))) no(f);
    if (v.kind === 'channel' && running(v.of) && (number(v.upper) || number(v.lower))) no(f);
    if (v.kind === 'value' && (running(v.metric) || isObj(v.metric) && v.metric.fn === 'change_pct' && running(v.metric.of))) no(`${f}.metric`);
    if (v.kind === 'drawing' && running(v.subject)) no(`${f}.subject`);
  });
}

/** The conditions of an alert checked (CONTRACT 2.1): 1-5 conditions, each a test or a drawing condition. `rolls`: the candles read begin at a moment that moves (a coin's, shorter than a day). */
export function checkConditions(conditions: unknown, limits: GrammarLimits = GRAMMAR_DEFAULTS, asset = false, rolls = false): Checked {
  if (!Array.isArray(conditions) || conditions.length < 1 || conditions.length > MAX_CONDITIONS)
    bad('conditions', `conditions is a list of 1 to ${MAX_CONDITIONS} conditions, all read on the same bar.`);
  let flow = false, bars = false;
  const out = (conditions as unknown[]).map((given, k): AlertCondition => {
    const field = `conditions[${k}]`, c = withoutDrawing(given);
    ofMarket(c, field, asset);
    if (!isObj(c) || (c.kind !== 'test' && c.kind !== 'drawing')) return bad(`${field}.kind`, `${field} is {"kind": "test", "test": {...}} or {"kind": "drawing", "subject": ..., "op": ..., "drawing": {...}}.`);
    if (c.kind === 'test') {
      const test = checkAlertTest(appearsOf(c.test), field, limits);
      flow ||= flowRefs(test, `${field}.test`).length > 0 || readsDay(test);
      bars ||= testReadsBars(test, limits);
      return { kind: 'test', test };
    }
    const subject = checkSubject(c.subject, `${field}.subject`, limits);
    flow ||= flowRefs(subject, `${field}.subject`).length > 0 || readsDay(subject);
    bars ||= testReadsBars({ kind: 'state', lhs: subject, op: 'gt', rhs: { value: 0 } }, limits);
    const d = c.drawing as Record<string, unknown> | undefined;
    if (!isObj(d) || typeof d.set_id !== 'string' || typeof d.drawing_id !== 'string')
      bad(`${field}.drawing`, `${field}.drawing is {"set_id": "chart" | "flow" | "pane_<16 hex>", "drawing_id": "...", "level"?: number}.`);
    const geo = c.geometry as AlertDrawing | null | undefined;
    if (!isObj(geo)) return bad(`${field}.drawing`, `${field}.drawing: the drawing is not saved on this ticker any more; draw it again, or make the alert on another one.`);
    const kind = String(geo.type ?? geo.kind ?? ''), ops = opsOf(kind);
    if (!ops.length) bad(`${field}.drawing`, `${field}.drawing: a ${kind || 'drawing of this kind'} has no alert; alerts are made on lines, channels, rectangles, price ranges, fib retracements and long or short positions.`);
    if (!ops.includes(String(c.op))) bad(`${field}.op`, `${field}.op: on a ${kind} the op is one of ${ops.join(', ')} (right: "${ops[0]}"; wrong: "${ops.includes('enters') ? 'crosses' : 'enters'}").`, { allowed: [...ops] });
    if (kind === 'fib-retracement' && (typeof d!.level !== 'number' || !Number.isFinite(d!.level as number)))
      bad(`${field}.drawing.level`, `${field}.drawing.level is the fib level the alert reads (right: 0.618; wrong: "61.8%").`);
    const h = d!.height as unknown, height = h === undefined ? null : Array.isArray(h) && h.length === 2 && (h[0] === 1 || h[0] === -1) && typeof h[1] === 'number' && Number.isFinite(h[1]) ? h as [number, number]
      : bad(`${field}.drawing.height`, `${field}.drawing.height is where the figure stands in its pane, [k, b]: at k (1 or -1) times itself plus b (right: [-1, 0]; wrong: [0, 50]).`) as never;
    const drawing: DrawingRef = { set_id: d!.set_id as string, drawing_id: d!.drawing_id as string, ...(typeof d!.level === 'number' ? { level: d!.level as number } : {}), ...(height ? { height } : {}) };
    return { kind: 'drawing', subject, op: String(c.op), drawing };
  });
  if (rolls) out.forEach((c, k) => noLevelOfASum(c, `conditions[${k}]`));
  // a share's figure of the day beside anything else, or a Flow figure beside what its prices tell: read with the day's files, all of it on that day's candle (ERRORS M1839)
  if (flow && readsShare(out)) bars = false;
  return { reads_flow: flow, reads_bars: bars, line_gap: readsGap(out), conditions: out };
}

/* ---- reading on every bar -------------------------------------------------------------------------------------------- */

/** A frame's Calc when its alerts have been read: what it computed for them is let go (every indicator output and series,
    this file's own shared series). A reading builds a new Calc, so nothing reads these again; but a Calc itself can stay
    (the Flow computations shared across a ticker's live bars were built on one, grammar.ts tickerFlow), and with it
    everything it computed for its alerts stayed (the load test of 2026-12-18: the heap it held). */
export function releaseCalc(c: Calc): void {
  c.memo.clear(); c.seriesMemo.clear(); c.flowMemo.clear();
  SERIES_OF.delete(c); for (const m of DATA_DAYS) m.delete(c);
  // the Flow lines computed for them are in the shared memo; the rankings they were computed from go
  if (c.meta.flowShare) trimFlowShare(c.meta.flowShare);
}

/** One condition on every bar: its signal and, for the message, its subject and its other side per bar. */
export interface ConditionRead { signal: Uint8Array; value: ArrayLike<number | null | undefined> | null; target: ArrayLike<number | null | undefined> | number | null;
  /** nothing to judge on the newest bars: a figure or its line that has no value there (too few candles for it), a drawing that cannot be read. Such an alert cannot ring (ERRORS M1769) */
  dark: boolean; /** and none on the newest 300 either: not a reading that is late or missing just now, but one that is not there */ never: boolean }
/** no value on the newest three bars, or on the newest `of` */
const empty = (s: ArrayLike<number | null | undefined>, of = 3): boolean => { for (let i = Math.max(0, s.length - of); i < s.length; i++) { const v = s[i]; if (typeof v === 'number' && Number.isFinite(v)) return false } return true };

/** The current-only Flow entries a series reads (flowRegistry `current_only`: FL34, FL56, FL57; CONTRACT 2.4). */
export function currentOnlyIn(r: ResolvedSeries): boolean {
  if (!readsFlow(r)) return false;
  return (r.key.match(/FL\d+/g) ?? []).some(id => (FLOW_BY_ID[id] as { current_only?: boolean } | undefined)?.current_only === true);
}

/** The bars of a Calc with broker data (its broker rows' dates): a Flow alert's evaluation points. One array per Calc,
    shared by its alerts (never written after it is made). `trade`: for an alert that reads HAKA/HAKI too (contract.ts readsBoth), the ones with both: the two files of a day are published apart, and a day read
    with one of them would be passed over without a value, for good */
const DATA_DAYS = [new WeakMap<Calc, Uint8Array>(), new WeakMap<Calc, Uint8Array>()];
export function dataDaysOf(c: Calc, trade = false): Uint8Array {
  let out = DATA_DAYS[+trade].get(c);
  if (out) return out;
  const dates = c.meta.dates ?? [], cols = c.meta.broker?.columns;
  out = new Uint8Array(dates.length);
  DATA_DAYS[+trade].set(c, out);
  if (!cols) return out;
  const have = new Set(cols.dates), both = trade ? new Set(c.meta.broker?.trade?.dates ?? []) : have;
  for (let i = 0; i < dates.length; i++) out[i] = +(have.has(dates[i]) && both.has(dates[i]));
  return out;
}

/** A current-only Flow series as the alert reads it (CONTRACT 2.4): its value at the newest data date, the value the
    alert read before that date at the data date before it (its stored `prev`), nothing elsewhere. Updates `prev`. */
export function currentOnlySeries(s: ArrayLike<number | null | undefined>, key: string, dates: readonly string[], days: Uint8Array, prev: NonNullable<AlertState['prev']>): (number | null)[] {
  const out: (number | null)[] = new Array(s.length).fill(null);
  let last = -1, before = -1;
  for (let i = days.length - 1; i >= 0; i--) if (days[i]) { if (last < 0) last = i; else { before = i; break } }
  if (last < 0) return out;
  const now = s[last], v = typeof now === 'number' && Number.isFinite(now) ? now : null, d = dates[last], p = prev[key];
  out[last] = v;
  let earlier: number | null | undefined;
  if (p && p.d === d) { earlier = p.pv; prev[key] = { ...p, v } }
  else if (p && p.d < d) { earlier = p.v; prev[key] = { d, v, pd: p.d, pv: p.v } }
  else prev[key] = { d, v };
  if (before >= 0 && earlier !== undefined) out[before] = earlier;
  return out;
}

/** `from`: the first bar whose signal the caller reads (the loop: the bars its state has not read, loop.ts tailOf). A
    test's signal is then computed on those bars only, from the same series on every bar: each rule of the grammar reads
    a bar and a known number of bars before it (signalReach), so a bar's signal is the same computed on the bars from
    `from` minus that reach as on every bar (tests/dialog-contract.test.ts reads every condition both ways). The signal
    before `from` is 0 and not to be read. Not given: every bar. */
export interface ReadContext { limits?: GrammarLimits; prev: NonNullable<AlertState['prev']>; from?: number }

/** The bars before a bar that a bound test's signal on it reads: 1 for a comparison, a cross or a channel (the bar
    before; conditions.ts compare and channel), the window's length more for a test over a window (condition.ts
    conditionSignal), `within` more for an event read through its window (readCondition). */
export function signalReach(b: BoundCondition): number {
  if (b.window) return b.window.length + signalReach(b.window.inner);
  const w = b.test.kind === 'event' ? Number((b.test as { within?: number }).within ?? 1) : 0;
  return 1 + (Number.isFinite(w) && w > 0 ? Math.ceil(w) : 0);
}
const sliced = (s: ArrayLike<number | null | undefined>, start: number): ArrayLike<number | null | undefined> =>
  Array.isArray(s) ? s.slice(start) : Array.prototype.slice.call(s, start);

/** EXEC-ALERT-TELEGRAM: what the value of a firing is (Reading.value, the first condition's subject), in the words of a short
    message ("RSI 28.6", "High 4,350"): the price field, or the indicator's name with its output where that says more. null
    when the close says it: the close itself, a price's distance from a line, a change, a signal or state (0 and 1). */
export function readingLabel(cond: AlertCondition | undefined): string | null {
  if (!cond) return null;
  const t = (cond.kind === 'test' ? (cond as { test: unknown }).test : null) as Record<string, unknown> | null;
  const r = (cond.kind === 'drawing' ? cond.subject : t?.kind === 'value' ? t.metric : t?.kind === 'state' ? t.lhs
    : t?.kind === 'event' ? (t.signal as Record<string, unknown> | undefined)?.lhs : t?.kind === 'channel' ? t.of : null) as Record<string, unknown> | null | undefined;
  if (!isObj(r)) return null;
  if (r.kind === 'price') return typeof r.field === 'string' && r.field !== 'close' ? r.field[0].toUpperCase() + r.field.slice(1) : null;
  if (r.kind === 'contract') return contractLabel(r);
  const id = String(r.kind === 'flow' ? r.metric : r.indicator), flow = r.kind === 'flow';
  if (!flow && r.kind !== 'indicator') return null;
  type Out = { key: string; label: string; ref?: { of: string } };
  const e = (flow ? FLOW_BY_ID[id] : SBY_ID[id]) as unknown as { name: string; short?: string; outputs?: readonly Out[] } | undefined;
  const ref = e?.outputs?.find(o => o.key === r.output)?.ref, key = ref ? ref.of : r.output;
  const kind = KIND_OF[flow ? 'flows' : 'indicators'][id]?.[String(key)];
  if (!e || (kind !== undefined && kind !== 'value')) return null;
  const own = (e.outputs ?? []).filter(o => !o.ref), out = own.find(o => o.key === key), name = e.short || e.name;
  return out && own.length > 1 && out.label && out.label !== name ? `${name} ${out.label}` : name;
}

/** UD545: what a test on a Flow indicator's Reference line reads (`<series>_above`, `_below`, `_out`: calc/flow.ts
    withRefTests), for the alert's message: the series, and the line it is past (above: the line or a band's upper one;
    below: the line or the lower one; outside: the one nearer the value). null for any other series.
    Read on the chart's own days (a Calc that carries nothing), then each bar takes the last day the test itself was read
    on, as the test does (T-07): the three are of one day. A line that contradicts the test there is left out (the message
    writes a dash): after a session without broker rows an indicator that reads the prices (FL28) keeps its line while the
    series here starts it again. */
type Values = ArrayLike<number | null | undefined>;
const PLAIN = new WeakMap<Calc, Calc>();
function refReading(c: Calc, r: ResolvedSeries, field: string, limits: GrammarLimits, shared: Map<string, Values>): { value: Values; target: Values } | null {
  const lhs = r.ref as unknown as { kind?: string; metric?: string; output?: string; params?: Record<string, unknown> };
  if (lhs.kind !== 'flow') return null;
  const o = (FLOW_BY_ID[String(lhs.metric)] as { outputs?: readonly { key: string; ref?: { of: string; test: string } }[] } | undefined)?.outputs?.find(x => x.key === lhs.output)?.ref;
  const choice = o && refOf(lhs.params ?? {});
  if (!o || !choice) return null;
  const keys = [`${r.key}|value`, `${r.key}|line`], kept = keys.map(k => shared.get(k));
  if (kept[0] && kept[1]) return { value: kept[0], target: kept[1] };
  let plain = PLAIN.get(c);
  if (!plain) PLAIN.set(c, plain = new Calc(c.bars, undefined, { ...c.meta, carryFlow: undefined }));
  const x = Array.from(seriesOfRef(plain, { ...lhs, output: o.of }, field, limits), v => typeof v === 'number' && Number.isFinite(v) ? v : null);
  const test = seriesOfRef(plain, lhs, field, limits), g = refRead(x, choice), n = c.n;
  const value: (number | null)[] = new Array(n).fill(null), line: (number | null)[] = new Array(n).fill(null);
  for (let i = 0; i < n; i++) {
    if (typeof test[i] !== 'number') { if (i) { value[i] = value[i - 1]; line[i] = line[i - 1] } continue }
    const v = x[i], hi = g.line[i], lo = g.lower?.[i] ?? null, own = o.test === 'above' ? g.above[i] : o.test === 'below' ? g.below[i] : g.out?.[i];
    value[i] = v;
    if (own !== test[i]) continue;
    line[i] = lo === null || hi === null || v === null || o.test === 'above' ? hi : o.test === 'below' || Math.abs(v - lo) < Math.abs(v - hi) ? lo : hi;
  }
  shared.set(keys[0], value); shared.set(keys[1], line);
  return { value, target: line };
}

/** A condition on every bar of the Calc (its dates are the timeframe's bar keys). */
const BOUND = new Map<string, BoundCondition>(), BOUND_MAX = 50_000;
const SERIES_OF = new WeakMap<Calc, Map<string, ArrayLike<number | null | undefined>>>();
export function readCondition(c: Calc, cond: AlertCondition, field: string, ctx: ReadContext): ConditionRead {
  // L7 (ERRORS M908 A-01): an alert reads one stock, so an indicator takes every parameter the chart computes
  const limits = { ...(ctx.limits ?? GRAMMAR_DEFAULTS), oneStock: true }, n = c.n, dates = c.meta.dates ?? [];
  let days: Uint8Array | null = null;
  // a series is read once per Calc, whichever of the frame's alerts asks first (SERIES_OF: its key is the grammar's own,
  // the resolved series'); a current-only Flow value is each alert's own (its stored `prev`)
  let shared = SERIES_OF.get(c);
  if (!shared) SERIES_OF.set(c, shared = new Map());
  const series = (ref: unknown, r?: ResolvedSeries) => {
    const own = !!r && currentOnlyIn(r);
    let s = r && !own ? shared.get(r.key) : undefined;
    if (s) return s;
    try { s = seriesOfRef(c, ref, field, limits) } catch (e) { throw asAlert(e) }
    if (r && own) return currentOnlySeries(s, r.key, dates, days ??= dataDaysOf(c), ctx.prev);
    // ERRORS T-07: a Flow value on a session without broker data is the last one known (only the past), so a cross or a
    // change on the next data day compares with the data day before it instead of reading nothing. The Flow series carry
    // it themselves on a frame that reads broker data (CalcMeta.carryFlow, flowmetrics.ts TickerFlow.carry), so a
    // transform over a Flow line and the price reads the day's price against the line (check round r2 P-01: carrying the
    // transform's result repeated the day before's distance); here only a Flow series read as it is (a point-in-time one
    // carries its own, pit.ts) is carried, never a transform's result
    if (r && r.kind === 'flow' && readsFlow(r)) s = carried(s);
    if (r) shared.set(r.key, s);
    return s;
  };
  if (cond.kind === 'test') {
    // the binding depends on the test, not on the bars (conditionSignal reads every series through `full` below; IHSG's
    // bars serve a vs-index transform when it computes, in seriesOfRef, so the binding takes none: metrics.ts
    // resolveSeries "validation needs none"): kept per test (EXEC-ALERT-LINE-GAP, the load test of 2026-12-18: a live
    // reading bound every alert again, 10% of its time; a binding that held IHSG's dates kept a copy of them per alert)
    const bk = `${field}|${limits.capBudgetMs}|${limits.withinMax}|${JSON.stringify(cond.test)}`;
    let b = BOUND.get(bk);
    if (!b) {
      try { b = bindCondition({ id: field, enabled: true, test: asLines(cond.test) } as ConditionDef, field, { capBudgetMs: limits.capBudgetMs, withinMax: limits.withinMax, catalog: METRICS_CATALOG, oneStock: true }) }
      catch (e) { throw asAlert(e) }
      if (BOUND.size >= BOUND_MAX) BOUND.clear();
      BOUND.set(bk, b);
    }
    const memo = new Map<string, ArrayLike<number | null | undefined>>();
    const full = (r: ResolvedSeries) => { let s = memo.get(r.key); if (!s) { s = series(r.ref, r); memo.set(r.key, s) } return s };
    // the bars the signal is computed on: every bar, or (ReadContext.from) the bars the caller reads with the bars before
    // them the test's rules reach (two more than that: a margin that costs two bars)
    const start = ctx.from === undefined ? 0 : Math.max(0, Math.min(n, ctx.from) - signalReach(b) - 2), m = n - start;
    const part = new Map<string, ArrayLike<number | null | undefined>>();
    const tail = (r: ResolvedSeries) => { let s = part.get(r.key); if (!s) { s = sliced(full(r), start); part.set(r.key, s) } return s };
    const raw = conditionSignal(b, start ? tail : full, m);
    if (!raw) throw new AlertError('CONDITION_UNAVAILABLE', `${field}.test`, `${field}: this test has no per-bar value (a universe attribute or a cross-section value is read on the screen date only).`);
    if (m && !start) raw[0] = 0;
    let on = raw;
    if (b.test.kind === 'event') {
      const w = (b.test as { within: number }).within;
      on = new Uint8Array(m);
      for (let i = 0, last = -1e9; i < m; i++) { if (raw[i]) last = i; on[i] = +(i - last < w) }
    }
    let signal = on;
    if (start) { signal = new Uint8Array(n); const f = Math.min(n, ctx.from as number); signal.set(on.subarray(f - start), f) }
    const t = b.test as { kind: string; rhs?: { value?: number }; signal?: { rhs?: { value?: number } } };
    const rhs = t.kind === 'state' ? t.rhs : t.kind === 'event' ? t.signal?.rhs : undefined;
    const value = b.series.length ? full(b.series[0]) : null;
    const target = rhs && typeof rhs.value === 'number' ? rhs.value : b.series.length > 1 ? full(b.series[1]) : null;
    // UD545: a Flow value against its own Reference line is a 0/1 output; the message says the value and the line it is past
    const ref = b.series.length ? refReading(c, b.series[0], field, limits, shared) : null;
    return { signal, ...(ref ?? { value, target }), dark: b.series.some(r => empty(full(r))), never: b.series.some(r => empty(full(r), 300)) };
  }
  // a drawing condition: the subject against the drawing's value per bar; the subject resolved as a test's side, so a
  // current-only Flow output (FL34, FL56, FL57) is read as CONTRACT 2.4 says (ERRORS T-03) and a Flow one carried (T-07)
  let subjectRef: ResolvedSeries | undefined; const given = asLines(cond.subject);
  try { subjectRef = resolveSeries(given as never, `${field}.subject`, { capBudgetMs: limits.capBudgetMs, catalog: METRICS_CATALOG }) } catch { subjectRef = undefined }
  const subject = series(given, subjectRef), keys = dates as string[];
  const geo = cond.geometry ? drawingSeries(cond.geometry, keys, cond.drawing.level) : null;
  // ERRORS M2073: what was sold is drawn below zero, a part of a hundred around its middle: judged at the height it is drawn at, told as the figure it is
  const [k, b] = cond.drawing.height ?? [1, 0], itself = k === 1 && b === 0, each = (x: Values, f: (v: number) => number): Values => itself ? x : Array.from(x, v => typeof v === 'number' && Number.isFinite(v) ? f(v) : null);
  const drawn = each(subject, v => k * v + b), told = (x: unknown): Values => each(x as Values, v => (v - b) / k);
  const signal = new Uint8Array(n), dark = !geo || empty(subject), never = !geo || empty(subject, 300);
  if (!geo) return { signal, value: subject, target: null, dark, never };
  const kind = String(cond.geometry?.type ?? cond.geometry?.kind ?? '');
  if (geo.value) {
    const sig = compare(drawn as never, cond.op as Op, geo.value as never, 0, n);
    return { signal: sig, value: subject, target: told(geo.value), dark, never };
  }
  if (geo.upper && geo.lower && (cond.op === 'target_hit' || cond.op === 'stop_hit')) {
    // a long position's target is above it, its stop below; a short position's the other way round (the price touches
    // the level within the bar: the high for a level above, the low for a level below)
    // ERRORS T-09: a hit is the bar the price first reaches the level after the entry (one firing, as a position closes
    // there), not every bar it stays beyond; the level runs from the entry to the newest bar (ERRORS E2-07: whether it should
    // end at the position's drawn edge is the user's, register UD348)
    const long = kind === 'long-position', H = c.bars.H, L = c.bars.L;
    const above = (cond.op === 'target_hit') === long, level = above ? geo.upper : geo.lower;
    for (let i = 1, hit = false; i < n && !hit; i++) {
      const lv = level[i], h = H[i] as number | null, l = L[i] as number | null;
      if (!Number.isFinite(lv)) continue;
      hit = above ? typeof h === 'number' && h >= lv : typeof l === 'number' && l <= lv;
      signal[i] = +hit;
    }
    return { signal, value: subject, target: level, dark, never };
  }
  if (geo.upper && geo.lower) return { signal: channel(drawn as never, cond.op as ChannelOp, geo.upper as never, 0, geo.lower as never, 0, n), value: subject, target: told(geo.upper), dark, never };
  return { signal, value: subject, target: null, dark, never };
}
