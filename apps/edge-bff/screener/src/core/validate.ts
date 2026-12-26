/* Refusals of a screen definition (EXEC-SCREENER; report TARGET ARCHITECTURE 6.1 I7, 6.9, 6.12; API CONTRACT 8.5,
   8.8, 8.9). Invalid input is refused with the field and the fix, never clamped, rounded or reordered (I7): the first
   problem is thrown as a ScreenerError (errors.ts) whose `field` is the path in the request body
   ('definition.conditions[2].test.metric.params.length', 'definition.universe.sectors_in[0]') and whose message says
   what to change; details carry the allowed values, the range or the limit (report 8.8):
   - INVALID_INPUT: an unknown field (every object is closed), a wrong JSON type, schema_version other than 1;
   - INVALID_CONDITION: a wrong test shape; between with value > value2 (field value2; value = value2 is accepted); an
     operator or test form the output does not allow (the catalog's tests[].ops); price vs an output that is not
     level_comparable; an output the chosen options leave without any value (registry.ts inputsOf empty: I43 upper1 or
     lower1 at bands_mode None), naming that parameter, so no cell is NA for a reason that is not the ticker's; a within
     that is not a whole number of at least 1; a duplicate or malformed condition id; logic at_least without a whole
     at_least >= 1 (and at_least with another logic); an unknown sector, industry or ticker (refused by name, with the
     allowed list); EXEC-SCREENER-STOCK-LISTS: an index or group code that is not a list of that kind in
     catalog.stock_lists, one listed twice, or one both included and excluded (each with a right and a wrong example);
     a non-empty index or group filter while the stock-lists file is not available is METRIC_UNAVAILABLE {metric
     'stock_lists', availability REQUIRES_DATA, reason} (remove the filter to run); a value on the left of a comparison (the metric goes left, never reordered); a reference that is
     not a series where a series is needed (a pattern or a value per stock as a transform's series, a rank's series, a
     side of a comparison, a pattern in a value test; metrics.ts notSeriesRefusal: the reason, how to pass where the
     test sits, a right and a wrong example);
   - UNKNOWN_INDICATOR / PARAM_OUT_OF_RANGE: through registry.ts (resolveScreenerParams; the backtest core's
     resolveParams first, then the narrowing and the caps) and catalog.ts (transform arguments, pattern and cross-section
     parameters); an enum option the screener does not offer (P17 a: the I43 anchors Session, Decade and Century,
     including Session taken as the registry default when anchor is left out) is INVALID_CONDITION with the offered
     options;
   - METRIC_UNAVAILABLE {metric, availability, reason}: a metric whose availability is not AVAILABLE (derived at run
     time from screener-metrics.json `requires` against the files indexed in state.json that the worker reads; report
     6.12) in an enabled condition or a metric filter (a switched-off condition is kept and checked for shape only);
   - LIMIT_EXCEEDED {limit, allowed, needed}: more than max_conditions enabled conditions, more than
     max_metric_filters metric filters (VALUE tests only), a within above within_max (a published limit of 8.9, so its
     rule and examples are in catalog.limits[] before the user meets it); P5a: a flow condition reading more sessions
     than the loaded broker window holds (broker_depth, condition.ts); EXEC-MULTI-TIMEFRAME UD179 B: more different
     timeframes than the plan's max_timeframes (the base and every condition's, daily counting as one; the backtest
     core's tflimit.ts, details.timeframes with the conditions of each; a plan limit, not in catalog.limits[]: the page
     reads the plan's value from the session's access.limits);
   - P5a flow indicators (flowmetrics.ts): their parameters through the registry's rules (PARAM_OUT_OF_RANGE,
     INVALID_CONDITION), availability from the loaded broker window (ValidateContext.flow; METRIC_UNAVAILABLE with
     reason_code FLOW_UNAVAILABLE while it loads), a flow series against a value or a series of the same unit.
   The valid ids (indicator ids, transform fn, pattern type, flow and cross-section metric, universe attr) are read from
   the generated registry and screener-metrics.json, never from a list in this file (report 6.9). The normalized
   definition has every parameter and argument resolved (defaults filled in; condition.ts builds it from the resolved
   references), the universe with its defaults stated and empty lists left out; definitionHash is taken over it with
   the labels removed (report 8.3), so a request that leaves a default out hashes as one that states it.
   Worker-side module (imports the registry and the backtest core through condition.ts). */
import { canonicalJson, sha256Hex } from '../../../backtest/src/core/hash.ts';
import { DAILY, atLeast, isTimeframe, tfMinutes } from '../../../backtest/src/core/timekey.ts';
import { timeframesOver } from '../../../backtest/src/core/tflimit.ts';
import { indicatorTimeframes } from '../../../backtest/src/core/registry.ts';
import { dailyOnlyRef } from './dailyonly.ts';
import type {
  Availability, ConditionDef, Definition, Grouping, MetricKind, MetricRef, Side, StockListKind, StockListsBlock, Test, TestForm, TestKind, UniverseDef, ValueTest,
} from './contract.ts';
import { CONDITION_ID, VALUE_OPS, WINDOW_MODES } from './contract.ts';
import { ScreenerError } from './errors.ts';
import { FLOW_REASONS, METRICS_CATALOG, PRESETS, metricSpec, resolveCatalogParams, transformSpec } from './catalog.ts';
import { FLOW_BY_ID, FLOW_DESIGN_SESSIONS, dataOf, heldSessions, resolveFlowParams } from './flowmetrics.ts';
import type { FlowBindContext } from './flowmetrics.ts';
import type { MetricDefinition, MetricsCatalog, PresetDefinition, TransformDefinition } from './catalog.ts';
import { bindTest } from './condition.ts';
import { NOT_SERIES_KINDS, notSeriesRefusal, resolveIndicator } from './metrics.ts';
import type { SeriesUse, TestPlace } from './metrics.ts';
import { screenerIndicator, screenerOutput } from './registry.ts';
import type { ScreenerOutput } from './registry.ts';

export type { MetricDefinition, MetricsCatalog, TransformDefinition, PresetDefinition } from './catalog.ts';

/** Availability of a metric at run time (report 6.12): REQUIRES_DECISION when `decision` is set; REQUIRES_DATA when its
    `requires.file` is not in the state.json xsection index or lacks a column (an index entry without a `columns` list
    is not checked for columns: the worker may add the columns of the decoded file to its index first), or when the
    index names it but `reads` (the files the reader reads: the worker's file list) does not, so a file the publisher
    writes before the worker reads it never shows its metrics enabled to be refused at bind; else AVAILABLE
    (NOT_APPLICABLE is per ticker, from applies_to). reason: plain words the page shows as they are (tooltips, the
    METRIC_UNAVAILABLE refusal): the decision, or the metric's unavailable_reason followed by what the publication lacks
    (its data; with some of the columns, how many it lacks) or that the Screener does not read it yet, never a file or
    column name. `reads` omitted (the core's own tests): every indexed file counts as read. */
export function availabilityOf(m: MetricDefinition, index: Readonly<Record<string, { columns?: string[] }>>, reads?: ReadonlySet<string>, flow?: FlowBindContext): { availability: Availability; reason: string | null } {
  // EXEC-SCREENER-FLOW-CANDLES P5a: a flow entry needs data the Screener does not hold (FL31: insider; P5b ksei_net:
  // KSEI), the loaded broker window (none: no broker days; not complete: still loading, the FLOW_UNAVAILABLE rule) and,
  // for a default classification list (FL34), the brokers' classification
  if (m.flow) {
    if (m.flow.requires) return { availability: 'REQUIRES_DATA', reason: FLOW_REASONS[m.flow.requires] };
    // an entry of another dataset stands on that dataset alone (ERRORS M1403)
    if (m.flow.needs === 'trade_flow') return flow?.tradeFlow ? { availability: 'AVAILABLE', reason: null } : { availability: 'REQUIRES_DATA', reason: FLOW_REASONS.trade_flow };
    if (!flow || !flow.sessions) return { availability: 'REQUIRES_DATA', reason: FLOW_REASONS.none };
    if (!flow.complete) return { availability: 'REQUIRES_DATA', reason: FLOW_REASONS.loading(flow.sessions) };
    if (m.flow.needs_classification && !flow.classification) return { availability: 'REQUIRES_DATA', reason: FLOW_REASONS.classification };
    return { availability: 'AVAILABLE', reason: null };
  }
  if (m.decision) return { availability: 'REQUIRES_DECISION', reason: m.decision };
  if (m.requires) {
    const e = Object.prototype.hasOwnProperty.call(index, m.requires.file) ? index[m.requires.file] : undefined;
    const why = m.unavailable_reason ? `${m.unavailable_reason} ` : '';
    const missing = e && e.columns ? m.requires.columns.filter(c => !e.columns!.includes(c)) : [];
    if (!e || (missing.length && missing.length === m.requires.columns.length)) return { availability: 'REQUIRES_DATA', reason: `${why}It needs data that this publication does not carry.` };
    if (missing.length) return { availability: 'REQUIRES_DATA', reason: `${why}This publication carries only part of its data: ${missing.length} of the ${m.requires.columns.length} columns it needs ${missing.length > 1 ? 'are' : 'is'} missing.` };
    if (reads && !reads.has(m.requires.file)) return { availability: 'REQUIRES_DATA', reason: `${why}It needs data that the Screener does not read yet.` };
  }
  return { availability: 'AVAILABLE', reason: null };
}
/** availabilityOf for every metric of the catalog, by id (ValidateContext.availability); `reads` as there. */
export const availabilityMap = (index: Readonly<Record<string, { columns?: string[] }>>, catalog: MetricsCatalog = METRICS_CATALOG, reads?: ReadonlySet<string>, flow?: FlowBindContext): Map<string, { availability: Availability; reason: string | null }> =>
  new Map(catalog.metrics.map(m => [m.id, availabilityOf(m, index, reads, flow)]));

/** What validation needs besides the definition. limits: the worker's environment values (report 8.9); capBudgetMs:
    SCREENER_CAP_BUDGET_MS (registry.ts caps); tickers: the listed stocks of the snapshot; groupings: catalog.groupings
    (the allowed sector and industry values); metrics: screener-metrics.json; availability: availabilityMap of it
    against the publication's index (a metric missing from the map counts as AVAILABLE). */
export interface ValidateContext {
  /** max_timeframes (UD179 B, UD180 A): a plan's cap on the different timeframes one screen combines (the backtest
      core's tflimit.ts); absent: no cap but what the publication serves. */
  limits: { max_conditions: number; max_metric_filters: number; within_max: number; max_timeframes?: number };
  capBudgetMs: number;
  tickers: ReadonlySet<string>;
  groupings: readonly Grouping[];
  metrics: MetricsCatalog;
  availability: ReadonlyMap<string, { availability: Availability; reason: string | null }>;
  /** P5a: the loaded broker window (the worker's data.broker_window and its reference file's classification): a flow
      condition's depth (K1), availability and anchor are checked against it; absent, they are not */
  flow?: FlowBindContext;
  /** EXEC-SCREENER-STOCK-LISTS: the lists an index or group filter may name (the catalog's stock_lists block); absent,
      or not AVAILABLE, a non-empty list filter is refused METRIC_UNAVAILABLE */
  stockLists?: StockListsBlock;
  /** EXEC-MULTI-TIMEFRAME F3: the intraday timeframes the publication serves (catalog.timeframes, the worker's
      `intraday-{tf}` files); a definition or an enabled condition naming another one is refused METRIC_UNAVAILABLE.
      Absent: none (daily only) */
  timeframes?: readonly string[];
}

/* ---- JSON shape --------------------------------------------------------------------------------------------------- */

const isObj = (x: unknown): x is Record<string, unknown> => !!x && typeof x === 'object' && !Array.isArray(x);
const has = (o: Record<string, unknown>, k: string) => Object.prototype.hasOwnProperty.call(o, k);
function object(x: unknown, field: string, keys: readonly string[], what: string): Record<string, unknown> {
  if (!isObj(x)) throw new ScreenerError('INVALID_INPUT', `${field} must be an object (${what}).`, field);
  for (const k of Object.keys(x)) if (!keys.includes(k))
    throw new ScreenerError('INVALID_INPUT', `${field}.${k} is not a field of ${what}; use only ${keys.join(', ')}.`, `${field}.${k}`, { allowed: [...keys] });
  return x;
}
const finite = (x: unknown, field: string, what = 'a number'): number => {
  if (typeof x !== 'number' || !Number.isFinite(x)) throw new ScreenerError('INVALID_INPUT', `${field} must be ${what}.`, field);
  return x;
};
const bool = (x: unknown, field: string, absent: boolean): boolean => {
  if (x === undefined) return absent;
  if (typeof x !== 'boolean') throw new ScreenerError('INVALID_INPUT', `${field} must be true or false.`, field);
  return x;
};

/* ---- metric references --------------------------------------------------------------------------------------------- */

const REF_KEYS: Record<string, readonly string[]> = {
  indicator: ['kind', 'indicator', 'params', 'output'], price: ['kind', 'field'], transform: ['kind', 'fn', 'of', 'args'],
  pattern: ['kind', 'type', 'params'], flow: ['kind', 'metric', 'output', 'params'], xsection: ['kind', 'metric', 'params'], universe: ['kind', 'attr'],
  rank: ['kind', 'of'],
};
/** How deep tests and references may nest (a window's test, a transform's or rank's operand, a reference argument):
    far above anything the page or the AI builds (a few levels), and low enough that the checks, which call themselves
    once per level, answer a request nested thousands of levels deep 422 naming its field, never 500 for a full stack
    (3f W2, test-out wf_c72ae04c-a73: a 6,000-level window or transform overflowed in both workers). */
export const MAX_NESTING = 32;
const nestedTooDeep = (field: string) => new ScreenerError('INVALID_CONDITION',
  `${field}: tests and metric references nest at most ${MAX_NESTING} levels (a window's test, a transform's or rank's operand); this one nests deeper. Write it with fewer levels (right: a window of a value test; wrong: a window of a window of ... ${MAX_NESTING + 1} times).`, field);
/** Every metric reference of a test with its field (transform operands and reference arguments included), outer first.
    An operand that must be a series (a transform's `of` and second series, the series a rank orders) and is not (a
    pattern, a value per stock: metrics.ts NOT_SERIES_KINDS) is refused before anything else of it or of the test is
    checked, with the words of metrics.ts notSeriesRefusal for the test form at `place`: so a moving average of a pattern
    is never answered with the test forms a moving average is offered in (QA unit C), which no test form would pass. */
function walkRefs(ref: unknown, field: string, visit: (r: MetricRef, field: string) => void, place: TestPlace, catalog: MetricsCatalog, depth = 0): void {
  if (depth > MAX_NESTING) throw nestedTooDeep(field);
  if (!isObj(ref)) throw new ScreenerError('INVALID_CONDITION', `${field} must be a metric reference {"kind": ...}.`, field);
  const keys = REF_KEYS[ref.kind as string];
  if (!keys) throw new ScreenerError('INVALID_CONDITION', `${field}.kind must be one of ${Object.keys(REF_KEYS).join(', ')}.`, `${field}.kind`, { allowed: Object.keys(REF_KEYS) });
  object(ref, field, keys, `a ${ref.kind} reference`);
  visit(ref as unknown as MetricRef, field);
  const operand = (x: unknown, f: string, use: SeriesUse) => {
    if (isObj(x) && NOT_SERIES_KINDS.includes(x.kind as MetricKind)) throw notSeriesRefusal(x as unknown as MetricRef, f, use, place, catalog);
    walkRefs(x, f, visit, place, catalog, depth + 1);
  };
  if (ref.kind === 'rank') operand(ref.of, `${field}.of`, { as: 'rank' });
  if (ref.kind === 'transform') {
    const spec = transformSpec(ref.fn, `${field}.fn`);
    operand(ref.of, `${field}.of`, { as: 'operand', fn: spec.fn });
    if (ref.args !== undefined && !isObj(ref.args)) throw new ScreenerError('INVALID_CONDITION', `${field}.args must be an object.`, `${field}.args`);
    for (const a of spec.ref_args) if (ref.args && has(ref.args as Record<string, unknown>, a.key)) operand((ref.args as Record<string, unknown>)[a.key], `${field}.args.${a.key}`, { as: 'operand', fn: spec.fn, arg: a.key });
  }
}
/** The catalog entry a reference names (pattern, flow, cross-section, universe), or null (indicator, price, transform). */
function entryOf(r: MetricRef, field: string, catalog: MetricsCatalog): MetricDefinition | null {
  switch (r.kind) {
    case 'pattern': return metricSpec('pattern', r.type, `${field}.type`, catalog);
    case 'flow': return metricSpec('flow', r.metric, `${field}.metric`, catalog);
    case 'xsection': return metricSpec('xsection', r.metric, `${field}.metric`, catalog);
    case 'universe': return metricSpec('universe', r.attr, `${field}.attr`, catalog);
  }
  return null;
}
function checkRef(r: MetricRef, field: string, ctx: ValidateContext, enabled: boolean): void {
  const m = entryOf(r, field, ctx.metrics);
  if (m && enabled) {
    const a = ctx.availability.get(m.id);
    // P5a: a flow indicator while the broker window is still loading carries the NA code FLOW_UNAVAILABLE beside the
    // catalog's words (P5_FLOW.md section 1 Availability)
    const loading = !!m.flow && !!ctx.flow && ctx.flow.sessions > 0 && !ctx.flow.complete && !m.flow.requires && !m.flow.needs;
    if (a && a.availability !== 'AVAILABLE')
      throw new ScreenerError('METRIC_UNAVAILABLE', `${field}: ${m.label || m.id} is not available: ${a.reason}`, field, { metric: m.id, availability: a.availability, reason: a.reason ?? '', ...(loading ? { reason_code: 'FLOW_UNAVAILABLE' } : {}) });
  }
  if (r.kind === 'indicator') {
    const ri = resolveIndicator(r, field, { capBudgetMs: ctx.capBudgetMs });
    if (!ri.inputs.length) {
      const key = Object.entries(ri.output.inputs_by_source).find(([k, by]) => !(by[ri.params[k] as string] || []).length)?.[0];
      const f = key ? `${field}.params.${key}` : `${field}.output`;
      throw new ScreenerError('INVALID_CONDITION', `${f}: ${ri.indicator.id} ${ri.output.key} has no value at ${key ? `${key} ${JSON.stringify(ri.params[key])}` : 'these parameters'}; choose another option.`, f,
        key ? { allowed: Object.entries(ri.output.inputs_by_source[key]).filter(([, v]) => v.length).map(([o]) => o) } : undefined);
    }
  }
}

/* ---- test forms (report 6.9.1; the overlay's tests per output) ----------------------------------------------------- */

const formRefusal = (field: string, what: string, allowed?: string[]) =>
  new ScreenerError('INVALID_CONDITION', `${field}: ${what}${allowed && allowed.length ? `; the catalog offers ${allowed.join(', ')}` : ''}.`, field, allowed ? { allowed } : undefined);
/** The output's test form allows the operator (catalog tests[].ops), else INVALID_CONDITION with what it offers. */
/** The operator of the overlay's form lists an operator belongs to (OPERATORS.md 1 and 15: the inclusive ge / le and
    the exact eq / ne are the same test form as gt / lt, outside the same as between; the overlay lists gt, lt and
    between). eq and ne need a whole-number value besides (condition.ts, K7). */
const FORM_OP: Record<string, string> = { ge: 'gt', le: 'lt', eq: 'gt', ne: 'gt', outside: 'between' };
function requireForm(out: ScreenerOutput, id: string, form: TestForm, op0: string, field: string, withOutput?: string): void {
  const op = FORM_OP[op0] ?? op0;
  const spec = out.tests.find(t => t.form === form && (withOutput === undefined || t.with_output === withOutput));
  const offered = out.tests.flatMap(t => t.ops.map(o => `${t.form} ${o}${t.with_output ? ` with ${t.with_output}` : ''}`));
  const disabled = out.disabled_tests.find(d => d.form === form);
  if (disabled) throw formRefusal(field, `${id}.${out.key} does not offer ${form}: ${disabled.reason}`, offered);
  if (!spec || !spec.ops.includes(op as never)) throw formRefusal(field, `${id}.${out.key} does not offer ${form} with ${op}`, offered);
}
const indOut = (r: { indicator: string; output: string }) => { const ind = screenerIndicator(r.indicator); return { ind, out: screenerOutput(ind, r.output) } };
const sameRef = (a: unknown, b: unknown, ctx: ValidateContext) => {
  try { return canonicalJson(resolveIndicator(a as never, 'a', { capBudgetMs: ctx.capBudgetMs }).ref) === canonicalJson(resolveIndicator(b as never, 'b', { capBudgetMs: ctx.capBudgetMs }).ref) }
  catch { return false }
};
const sameParams = (a: MetricRef, b: MetricRef, ctx: ValidateContext) => {
  const p = (r: MetricRef) => canonicalJson(resolveIndicator(r as never, 'p', { capBudgetMs: ctx.capBudgetMs }).params);
  return p(a) === p(b);
};
function transformAllows(r: MetricRef, kind: TestKind, field: string): void {
  if (r.kind !== 'transform') return;
  const t = transformSpec(r.fn, `${field}.fn`);
  if (!t.tests.includes(kind)) throw formRefusal(field, `the transform ${t.fn} is offered in ${t.tests.join(' or ')} tests, not in a ${kind} test`);
}
function entryAllows(m: MetricDefinition | null, kind: TestKind, field: string): void {
  if (m && !m.tests.includes(kind)) throw formRefusal(field, `${m.id} is offered in ${m.tests.join(' or ')} tests, not in a ${kind} test`);
}
/** VALUE: the metric's form (indicator output 'value'; pct_distance / band_position of an output; a transform, pattern
    or catalog metric by its tests). */
function valueForm(m: MetricRef, op: string, field: string, ctx: ValidateContext, place: TestPlace): void {
  if (m.kind === 'rank') return;                                     // operator 11: any series that compares across stocks (condition.ts bindRank)
  if (m.kind === 'indicator') { const { ind, out } = indOut(m); requireForm(out, ind.id, 'value', op, field); return }
  if (m.kind === 'transform' && (m.fn === 'pct_distance' || m.fn === 'band_position') && isObj(m.of) && (m.of as MetricRef).kind === 'indicator') {
    const { ind, out } = indOut(m.of as { indicator: string; output: string });
    requireForm(out, ind.id, m.fn === 'pct_distance' ? 'value_pct_distance' : 'value_band_position', op, field);
    return;
  }
  // the category transforms on an indicator output: the output must offer the form (EXEC-PINE-INDICATORS; the transform
  // itself refuses an output without categories and a key that is not one, transforms.ts categoryArg)
  if (m.kind === 'transform' && (m.fn === 'in_categories' || m.fn === 'category_change') && isObj(m.of) && (m.of as MetricRef).kind === 'indicator') {
    const { ind, out } = indOut(m.of as { indicator: string; output: string });
    requireForm(out, ind.id, m.fn === 'in_categories' ? 'state_category' : 'event_category_change', op, field);
    return;
  }
  // a pattern is a 0/1 signal tested on its own (metrics.ts notSeriesRefusal: Detected, Detected within N sessions, or a
  // window over Detected; in a universe filter, a condition instead)
  if (m.kind === 'pattern') throw notSeriesRefusal(m, field, { as: 'value' }, place, ctx.metrics);
  transformAllows(m, 'value', field);
  entryAllows(entryOf(m, field, ctx.metrics), 'value', field);
}
/** STATE / EVENT comparison: the indicator forms of report 6.9.1 (level, value, output, instance, rising, vs_ma), a
    bar field against a comparable transform or a value, a catalog metric against a value. */
function compareForm(kind: 'state' | 'event', lhs: Side, op: string, rhs: Side, field: string, ctx: ValidateContext, place: TestPlace): void {
  const isVal = (s: Side) => isObj(s) && !has(s as Record<string, unknown>, 'kind');
  const pre = kind === 'state' ? 'state' : 'event';
  if (isVal(lhs)) throw formRefusal(`${field}.lhs`, 'the left side must be the metric and the right side the value or the second metric (never reordered)');
  const L = lhs as MetricRef, R = rhs as MetricRef;
  // a side that is not a series (a pattern, tested on its own; a value per stock at the evaluation date: a universe
  // attribute, a cross-sectional value, a rank): metrics.ts notSeriesRefusal, naming that side
  for (const [s, side] of [[lhs, 'lhs'], [rhs, 'rhs']] as const)
    if (!isVal(s) && NOT_SERIES_KINDS.includes((s as MetricRef).kind)) throw notSeriesRefusal(s as MetricRef, `${field}.${side}`, { as: 'side', test: kind }, place, ctx.metrics);
  // P5a: a flow series against a value or a second series of the same unit (operators 1, 7, 8), a price against a flow
  // price level (close against Buy VWAP): the units are checked on the resolved series (condition.ts sameUnit)
  if (L.kind === 'flow' || (!isVal(rhs) && R.kind === 'flow')) {
    if (L.kind === 'flow') entryAllows(entryOf(L, `${field}.lhs`, ctx.metrics), kind, `${field}.lhs`);
    if (!isVal(rhs) && R.kind === 'flow') entryAllows(entryOf(R, `${field}.rhs`, ctx.metrics), kind, `${field}.rhs`);
    return;
  }
  if (L.kind === 'indicator') {
    const { ind, out } = indOut(L);
    if (isVal(rhs)) return requireForm(out, ind.id, `${pre}_value` as TestForm, op, field);
    if (R.kind === 'indicator') {
      if (R.indicator !== L.indicator) throw formRefusal(`${field}.rhs`, `${ind.id} is compared with its own outputs or a second ${ind.id} instance, not with ${R.indicator}`);
      if (R.output !== L.output) {
        if (!sameParams(L, R, ctx)) throw formRefusal(`${field}.rhs.params`, `${pre}_output compares two outputs of the same instance: give both sides the same parameters`);
        return requireForm(out, ind.id, `${pre}_output` as TestForm, op, field, R.output);
      }
      return requireForm(out, ind.id, `${pre}_instance` as TestForm, op, field);
    }
    if (R.kind === 'transform' && (R.fn === 'lag' || R.fn === 'ma')) {
      if (!sameRef(R.of, L, ctx)) throw formRefusal(`${field}.rhs.of`, `${R.fn} must be taken of the left side itself (the same output and parameters)`);
      if (R.fn === 'lag') { if (kind !== 'state') throw formRefusal(field, 'rising (lag) is a state test'); return requireForm(out, ind.id, 'state_rising', op, field) }
      return requireForm(out, ind.id, `${pre}_vs_ma` as TestForm, op, field);
    }
    if (R.kind === 'price') throw formRefusal(field, `put the price on the left: {"lhs": {"kind":"price","field":"${out.comparable_with || 'close'}"}, "rhs": ${ind.id}.${out.key}}`);
    throw formRefusal(`${field}.rhs`, `${ind.id}.${out.key} is not compared with this reference`);
  }
  if (L.kind === 'price') {
    if (isVal(rhs)) return;                                          // a price level, e.g. close crosses above 1000
    if (R.kind === 'indicator') {
      const { ind, out } = indOut(R);
      if (!out.comparable_with) throw formRefusal(`${field}.rhs`, `${ind.id}.${out.key} is not a level comparable with the price (level_comparable false)`);
      if (L.field !== out.comparable_with) throw formRefusal(`${field}.lhs.field`, `${ind.id}.${out.key} is compared with ${out.comparable_with}`, [out.comparable_with]);
      return requireForm(out, ind.id, `${pre}_level` as TestForm, op, field);
    }
    if (R.kind === 'transform') {
      transformAllows(R, kind, `${field}.rhs`);
      return;                                                        // comparability is checked on the resolved series below
    }
    throw formRefusal(`${field}.rhs`, `the price is compared with an indicator level, a transform of a level or a value`);
  }
  if (!isVal(rhs)) throw formRefusal(`${field}.rhs`, `${L.kind} metrics are compared with a value`);
  if (L.kind === 'transform') {
    const of = L.of as MetricRef;
    if ((L.fn === 'pct_distance' || L.fn === 'band_position') && isObj(of) && of.kind === 'indicator') {
      const { ind, out } = indOut(of as { indicator: string; output: string });
      throw formRefusal(field, `${L.fn} of ${ind.id}.${out.key} is a value test ({"kind":"value"})`);
    }
    return transformAllows(L, kind, `${field}.lhs`);
  }
  entryAllows(entryOf(L, `${field}.lhs`, ctx.metrics), kind, `${field}.lhs`);
}

/* ---- tests ----------------------------------------------------------------------------------------------------------- */

const STATE_OPS = ['gt', 'lt'], EVENT_OPS = ['crosses_above', 'crosses_below'];
const TWO_BOUNDS = ['between', 'outside'];
/** One test (a condition card's, a metric filter's or a My metric's), normalized. `enabled` false checks the shape and
    the parameters only (a switched-off condition may name a metric that is not available yet). `place`: where the test
    sits (a condition, a window's inner test, a universe filter), so a refusal of a reference that is not a series says
    how to pass there (metrics.ts notSeriesRefusal). */
export function validateTest(input: unknown, field: string, ctx: ValidateContext, enabled = true, place: TestPlace = 'condition', depth = 0): Test {
  if (depth > MAX_NESTING) throw nestedTooDeep(field);
  if (!isObj(input)) throw new ScreenerError('INVALID_INPUT', `${field} must be a test object.`, field);
  const kind = input.kind;
  const refs = (ref: unknown, f: string) => walkRefs(ref, f, (r, rf) => checkRef(r, rf, ctx, enabled), place, ctx.metrics);
  if (kind === 'value') {
    const t = object(input, field, ['kind', 'metric', 'op', 'value', 'value2'], 'a value test');
    if (!(VALUE_OPS as readonly string[]).includes(t.op as string)) throw new ScreenerError('INVALID_CONDITION', `${field}.op must be one of ${VALUE_OPS.join(', ')}.`, `${field}.op`, { allowed: [...VALUE_OPS] });
    finite(t.value, `${field}.value`);
    if (TWO_BOUNDS.includes(t.op as string)) {
      finite(t.value2, `${field}.value2`, `a number (the upper bound of ${t.op})`);
      if ((t.value as number) > (t.value2 as number)) throw new ScreenerError('INVALID_CONDITION', `${field}.value2 must be at least the lower value (${t.value}): "${t.op}" takes the lower bound first, both bounds ${t.op === 'between' ? 'included' : 'excluded from the outside range'}, and never swaps them (right: 2 to 8; wrong: 8 to 2).`, `${field}.value2`);
    } else if (has(t, 'value2')) throw new ScreenerError('INVALID_CONDITION', `${field}.value2 is used only with the operators "between" and "outside"; remove it.`, `${field}.value2`);
    refs(t.metric, `${field}.metric`);
    valueForm(t.metric as MetricRef, t.op as string, `${field}.metric`, ctx, place);
  } else if (kind === 'state') {
    if (has(input, 'pattern')) {
      const t = object(input, field, ['kind', 'pattern'], 'a state pattern test');
      if (!isObj(t.pattern) || t.pattern.kind !== 'pattern') throw new ScreenerError('INVALID_CONDITION', `${field}.pattern must be a pattern reference {"kind":"pattern","type":...}.`, `${field}.pattern`);
      refs(t.pattern, `${field}.pattern`);
      entryAllows(entryOf(t.pattern as unknown as MetricRef, `${field}.pattern`, ctx.metrics), 'state', `${field}.pattern`);
    } else {
      const t = object(input, field, ['kind', 'lhs', 'op', 'rhs'], 'a state test');
      if (!STATE_OPS.includes(t.op as string)) throw new ScreenerError('INVALID_CONDITION', `${field}.op must be one of ${STATE_OPS.join(', ')}.`, `${field}.op`, { allowed: STATE_OPS });
      sides(t, field, refs);
      compareForm('state', t.lhs as Side, t.op as string, t.rhs as Side, field, ctx, place);
    }
  } else if (kind === 'event') {
    const t = object(input, field, ['kind', 'signal', 'within'], 'an event test');
    const w = t.within;
    if (typeof w !== 'number' || !Number.isInteger(w) || w < 1) throw new ScreenerError('INVALID_CONDITION', `${field}.within must be a whole number of sessions of at least 1 (at most ${ctx.limits.within_max}).`, `${field}.within`);
    if (w > ctx.limits.within_max) throw new ScreenerError('LIMIT_EXCEEDED', `${field}.within is at most ${ctx.limits.within_max} sessions.`, `${field}.within`, { limit: 'within_max', allowed: ctx.limits.within_max, needed: w });
    if (!isObj(t.signal)) throw new ScreenerError('INVALID_CONDITION', `${field}.signal must be a cross {"lhs","op","rhs"} or a pattern {"pattern"}.`, `${field}.signal`);
    const sf = `${field}.signal`;
    if (has(t.signal, 'pattern')) {
      const s = object(t.signal, sf, ['pattern'], 'an event pattern');
      if (!isObj(s.pattern) || s.pattern.kind !== 'pattern') throw new ScreenerError('INVALID_CONDITION', `${sf}.pattern must be a pattern reference {"kind":"pattern","type":...}.`, `${sf}.pattern`);
      refs(s.pattern, `${sf}.pattern`);
      entryAllows(entryOf(s.pattern as unknown as MetricRef, `${sf}.pattern`, ctx.metrics), 'event', `${sf}.pattern`);
    } else {
      const s = object(t.signal, sf, ['lhs', 'op', 'rhs'], 'an event cross');
      if (!EVENT_OPS.includes(s.op as string)) throw new ScreenerError('INVALID_CONDITION', `${sf}.op must be one of ${EVENT_OPS.join(', ')}.`, `${sf}.op`, { allowed: EVENT_OPS });
      sides(s, sf, refs);
      compareForm('event', s.lhs as Side, s.op as string, s.rhs as Side, sf, ctx, place);
    }
  } else if (kind === 'window') {
    const t = object(input, field, ['kind', 'mode', 'length', 'count', 'test'], 'a window test');
    if (!(WINDOW_MODES as readonly string[]).includes(t.mode as string)) throw new ScreenerError('INVALID_CONDITION', `${field}.mode must be one of ${WINDOW_MODES.join(', ')}.`, `${field}.mode`, { allowed: [...WINDOW_MODES] });
    const L = t.length;
    if (typeof L !== 'number' || !Number.isInteger(L) || L < 1) throw new ScreenerError('INVALID_CONDITION', `${field}.length must be a whole number of sessions of at least 1 (at most ${ctx.limits.within_max}).`, `${field}.length`);
    if (L > ctx.limits.within_max) throw new ScreenerError('LIMIT_EXCEEDED', `${field}.length is at most ${ctx.limits.within_max} sessions (the sessions the Screener keeps per series).`, `${field}.length`, { limit: 'within_max', allowed: ctx.limits.within_max, needed: L });
    if (!isObj(t.test)) throw new ScreenerError('INVALID_CONDITION', `${field}.test must be the value test or state comparison counted over the window.`, `${field}.test`);
    validateTest(t.test, `${field}.test`, ctx, enabled, 'window', depth + 1);
  } else throw new ScreenerError('INVALID_CONDITION', `${field}.kind must be value, state, event or window.`, `${field}.kind`, { allowed: ['value', 'state', 'event', 'window'] });
  // normalize through the binding: every reference resolved (parameters, arguments), and a bar field compared with a
  // transform only where the transform is a level of that field. A switched-off condition is bound too, so a shape the
  // binding refuses (a ratio without its `by`, vs_index of anything but the close, the close against a volume level) is
  // refused on or off, and a saved screen never holds a card that fails the moment it is switched on; only the
  // metric's availability is not asked of it (it may wait for data: METRIC_UNAVAILABLE), and it normalizes without the
  // binding (same shape, so the hash is the same on and off)
  let b: ReturnType<typeof bindTest> | null;
  try { b = bindTest('v', input as unknown as Test, field, { capBudgetMs: ctx.capBudgetMs, withinMax: ctx.limits.within_max, catalog: ctx.metrics, flow: ctx.flow, place }) }
  catch (e) { if (enabled || !(e instanceof ScreenerError && e.code === 'METRIC_UNAVAILABLE')) throw e; b = null }
  if (!enabled) { if (b) comparable(b, field); return normalizeTest(input as unknown as Test, field, ctx) }
  comparable(b!, field);
  return b!.test;
}
/** A bar field compared with a transform only where the transform is a level of that field (validateTest). */
function comparable(b: ReturnType<typeof bindTest>, field: string): void {
  if (b.test.kind === 'state' || b.test.kind === 'event') {
    const s = (b.test.kind === 'state' ? b.test : b.test.signal) as { lhs?: Side; rhs?: Side };
    const lf = s.lhs && (s.lhs as MetricRef).kind === 'price' ? (s.lhs as { field: string }).field : null;
    if (lf && s.rhs && ((s.rhs as MetricRef).kind === 'transform' || (s.rhs as MetricRef).kind === 'flow')) {
      const level = b.series[b.series.length - 1];
      if (!level || level.comparableWith !== lf)
        throw formRefusal(`${field}${b.test.kind === 'event' ? '.signal' : ''}.rhs`, `${level ? level.label : 'the right side'} is not a level comparable with ${lf}${level?.comparableWith ? ` (it is comparable with ${level.comparableWith})` : ''}`);
    }
  }
}
/** A reference with its parameters and arguments complete, without binding it to a computation (a switched-off
    condition may name a metric that has no data yet, report 6.12). */
function normalizeRef(r: MetricRef, field: string, ctx: ValidateContext): MetricRef {
  switch (r.kind) {
    case 'indicator': return resolveIndicator(r, field, { capBudgetMs: ctx.capBudgetMs }).ref;
    case 'price': return { kind: 'price', field: r.field };
    case 'transform': {
      const spec = transformSpec(r.fn, `${field}.fn`), refKeys = spec.ref_args.map(a => a.key), given = (r.args || {}) as Record<string, unknown>;
      const args: Record<string, unknown> = resolveCatalogParams(spec.args, Object.fromEntries(Object.entries(given).filter(([k]) => !refKeys.includes(k))), `${field}.args`, refKeys);
      for (const k of refKeys) if (has(given, k)) args[k] = normalizeRef(given[k] as MetricRef, `${field}.args.${k}`, ctx);
      return { kind: 'transform', fn: spec.fn, of: normalizeRef(r.of, `${field}.of`, ctx), args } as MetricRef;
    }
    case 'flow': {
      // P5a: a flow entry's parameters through the registry's rules (flowmetrics.ts), its output stated
      const e = FLOW_BY_ID[metricSpec('flow', r.metric, `${field}.metric`, ctx.metrics).id], output = r.output ?? e.default_output;
      return { kind: 'flow', metric: e.id, output, params: resolveFlowParams(e, r.params, field, ctx.flow ? heldSessions(ctx.flow, dataOf(e)) : FLOW_DESIGN_SESSIONS, output) } as MetricRef;
    }
    case 'pattern': case 'xsection': {
      const id = r.kind === 'pattern' ? r.type : r.metric, spec = metricSpec(r.kind, id, `${field}.${r.kind === 'pattern' ? 'type' : 'metric'}`, ctx.metrics);
      const params = resolveCatalogParams(spec.params, r.params, `${field}.params`);
      return (r.kind === 'pattern' ? { kind: 'pattern', type: spec.id, params } : { kind: r.kind, metric: spec.id, params }) as MetricRef;
    }
    case 'universe': return { kind: 'universe', attr: metricSpec('universe', r.attr, `${field}.attr`, ctx.metrics).id };
    case 'rank': return { kind: 'rank', of: normalizeRef(r.of, `${field}.of`, ctx) };
  }
}
function normalizeTest(t: Test, field: string, ctx: ValidateContext): Test {
  const side = (s: Side, f: string): Side => isObj(s) && !has(s as Record<string, unknown>, 'kind') ? { value: (s as { value: number }).value } : normalizeRef(s as MetricRef, f, ctx);
  if (t.kind === 'value') return { kind: 'value', metric: normalizeRef(t.metric, `${field}.metric`, ctx), op: t.op, value: t.value, ...(TWO_BOUNDS.includes(t.op) ? { value2: t.value2 } : {}) };
  if (t.kind === 'window') return { kind: 'window', mode: t.mode, length: t.length, ...(t.mode === 'at_least' ? { count: t.count } : {}), test: normalizeTest(t.test, `${field}.test`, ctx) as typeof t.test };
  if (t.kind === 'state') return 'pattern' in t && t.pattern ? { kind: 'state', pattern: normalizeRef(t.pattern, `${field}.pattern`, ctx) as never }
    : { kind: 'state', lhs: side((t as { lhs: Side }).lhs, `${field}.lhs`), op: (t as { op: 'gt' | 'lt' }).op, rhs: side((t as { rhs: Side }).rhs, `${field}.rhs`) };
  // EXEC-TERMINAL-ALERTS A1: a channel test is bound by the alerts only (validateTest refuses its kind: the Screener and
  // Backtest pages do not offer it, decision 1A); normalized here for the type's completeness
  if (t.kind === 'channel') return { kind: 'channel', of: normalizeRef(t.of, `${field}.of`, ctx), op: t.op, upper: side(t.upper, `${field}.upper`), lower: side(t.lower, `${field}.lower`) };
  const s = t.signal as { pattern?: MetricRef; lhs?: Side; op?: 'crosses_above' | 'crosses_below' | 'crosses'; rhs?: Side };
  return s.pattern ? { kind: 'event', signal: { pattern: normalizeRef(s.pattern, `${field}.signal.pattern`, ctx) as never }, within: t.within }
    : { kind: 'event', signal: { lhs: side(s.lhs!, `${field}.signal.lhs`), op: s.op!, rhs: side(s.rhs!, `${field}.signal.rhs`) }, within: t.within };
}
function sides(t: Record<string, unknown>, field: string, refs: (ref: unknown, f: string) => void): void {
  for (const k of ['lhs', 'rhs'] as const) {
    const s = t[k], f = `${field}.${k}`;
    if (isObj(s) && !has(s, 'kind')) { object(s, f, ['value'], 'a value side'); finite(s.value, `${f}.value`); continue }
    refs(s, f);
  }
}

/* ---- the universe ---------------------------------------------------------------------------------------------------- */

const UNIVERSE_KEYS = ['security_types', 'sectors_in', 'sectors_out', 'industries_in', 'industries_out', 'indices_in', 'indices_out', 'groups_in',
  'groups_out', 'include_unclassified', 'price_min', 'adv20_min_idr', 'min_history_bars', 'traded_on_eval_date', 'exclude_price_breaks', 'tickers',
  'metric_filters'] as const;
function stringList(x: unknown, field: string, allowed: readonly string[], what: string): string[] {
  if (!Array.isArray(x)) throw new ScreenerError('INVALID_INPUT', `${field} must be a list of ${what}.`, field);
  const seen = new Set<string>();
  x.forEach((v, i) => {
    const f = `${field}[${i}]`;
    if (typeof v !== 'string') throw new ScreenerError('INVALID_INPUT', `${f} must be a string.`, f);
    if (!allowed.includes(v)) throw new ScreenerError('INVALID_CONDITION', `${f}: ${JSON.stringify(v)} is not ${what === 'tickers' ? 'a listed stock' : `one of the ${what} in the reference file`}; use one of the catalog's values.`, f, { allowed: [...allowed] });
    if (seen.has(v)) throw new ScreenerError('INVALID_CONDITION', `${f}: ${v} is listed twice; list it once.`, f);
    seen.add(v);
  });
  return x as string[];
}
/* EXEC-SCREENER-STOCK-LISTS (user 2026-11-09): the index and group filters. Each refusal names where (the field), how
   to pass (the code as the Index or Group list shows it; remove the filter while the lists are not available) and a
   right and a wrong example (AGENTS.md "Gates and evidence"). */
export const STOCK_LIST_KEYS = [['indices_in', 'INDEX'], ['indices_out', 'INDEX'], ['groups_in', 'KONGLO'], ['groups_out', 'KONGLO']] as const;
const LIST_WORDS: Record<StockListKind, { one: string; a: string; list: string; example: string }> = {
  INDEX: { one: 'index', a: 'an index', list: 'Index', example: 'LQ45' }, KONGLO: { one: 'group', a: 'a group', list: 'Group', example: 'SALIM' },
};
/** The reason a list filter cannot run, the block's own or, without a block, that the lists are not loaded. */
export const STOCK_LISTS_MISSING = 'The index and group lists are not loaded on this server.';
function listCodes(x: unknown, field: string, kind: StockListKind, ctx: ValidateContext): string[] {
  const w = LIST_WORDS[kind];
  if (!Array.isArray(x)) throw new ScreenerError('INVALID_INPUT', `${field} must be a list of ${w.one} codes, for example ["${w.example}"].`, field);
  if (!x.length) return [];
  const block = ctx.stockLists;
  if (!block || block.availability !== 'AVAILABLE') {
    const reason = (block?.reason || STOCK_LISTS_MISSING).trim();
    throw new ScreenerError('METRIC_UNAVAILABLE', `${field}: ${w.a} filter needs the index and group lists, which are not available: ${reason.replace(/[.\s]+$/, '')}. Remove the ${w.list} filter to run the screen (the same screen without it runs; with ${w.list} "${w.example}" it waits for the lists).`,
      field, { metric: 'stock_lists', availability: 'REQUIRES_DATA', reason });
  }
  const allowed = block.lists.filter(l => l.kind === kind).map(l => l.code);
  const ex = allowed.includes(w.example) ? w.example : allowed[0] ?? w.example;
  const seen = new Set<string>();
  x.forEach((v, i) => {
    const f = `${field}[${i}]`;
    if (typeof v !== 'string') throw new ScreenerError('INVALID_INPUT', `${f} must be the code of ${w.a} as a string, for example "${ex}".`, f);
    if (!allowed.includes(v)) {
      const near = allowed.find(c => c.toLowerCase() === v.trim().toLowerCase());
      throw new ScreenerError('INVALID_CONDITION', `${f}: ${JSON.stringify(v)} is not the code of ${w.a} the Screener holds. ${near ? `Write it as the ${w.list} list shows it: "${near}" is accepted, ${JSON.stringify(v)} is refused.` : `Pick it from the ${w.list} list, which shows each by its code: "${ex}" is accepted, ${JSON.stringify(v)} is refused.`}`,
        f, { allowed: [...allowed] });
    }
    if (seen.has(v)) throw new ScreenerError('INVALID_CONDITION', `${f}: "${v}" is listed twice; list it once ("${v}" once is accepted, "${v}" twice is refused).`, f);
    seen.add(v);
  });
  return [...x as string[]];
}
const bound = (x: unknown, field: string, integer: boolean, min: number): number | null => {
  if (x === undefined || x === null) return null;
  if (typeof x !== 'number' || !Number.isFinite(x)) throw new ScreenerError('INVALID_INPUT', `${field} must be a number or null.`, field);
  if ((integer && !Number.isInteger(x)) || x < min)
    throw new ScreenerError('PARAM_OUT_OF_RANGE', `${field} must be ${integer ? 'a whole number' : 'a number'} of at least ${min}, or null for no bound.`, field, { field, min, integer });
  return x;
};
/** The universe block, normalized (contract.ts UniverseDef; P15 classification values from the groupings). The P4 chips
    traded_on_eval_date and exclude_price_breaks are false when absent (EXEC-PRICE-DISTORTION; were true, P4) and include_unclassified
    false; a present value that is not a boolean is INVALID_INPUT. The normalized block always holds security_types,
    the three booleans, the three bounds (null for none) and tickers (null for all); the include and exclude lists and
    metric_filters only when not empty (the page leaves empty ones out). So the definition hash of a request that leaves
    a default out equals that of one that states it. */
export function validateUniverse(input: unknown, field: string, ctx: ValidateContext): UniverseDef {
  const u = object(input, field, UNIVERSE_KEYS, 'the universe');
  if (u.security_types !== undefined) {
    if (!Array.isArray(u.security_types) || u.security_types.length !== 1 || u.security_types[0] !== 'stock')
      throw new ScreenerError('INVALID_CONDITION', `${field}.security_types must be ["stock"]: stocks are the only security type today.`, `${field}.security_types`, { allowed: ['stock'] });
  }
  const values = (key: 'sector' | 'industry') => ctx.groupings.find(g => g.key === key)?.values.map(v => v.value) ?? [];
  const out: UniverseDef = { security_types: ['stock'] };
  for (const [k, g] of [['sectors_in', 'sector'], ['sectors_out', 'sector'], ['industries_in', 'industry'], ['industries_out', 'industry']] as const) {
    if (u[k] === undefined) continue;
    const list = stringList(u[k], `${field}.${k}`, values(g), g === 'sector' ? 'sectors' : 'industries');
    if (list.length) out[k] = [...list];
  }
  // EXEC-SCREENER-STOCK-LISTS: the index and group filters, empty ones left out (so a definition without them hashes as
  // before); a code both included and excluded leaves no stock of that kind, so it is refused
  for (const [k, kind] of STOCK_LIST_KEYS) {
    if (u[k] === undefined) continue;
    const list = listCodes(u[k], `${field}.${k}`, kind, ctx);
    if (list.length) out[k] = list;
  }
  for (const [inc, exc, kind] of [['indices_in', 'indices_out', 'INDEX'], ['groups_in', 'groups_out', 'KONGLO']] as const) {
    const j = (out[exc] ?? []).findIndex(c => out[inc]?.includes(c));
    if (j < 0) continue;
    const c = out[exc]![j], other = ctx.stockLists?.lists.find(l => l.kind === kind && l.code !== c)?.code, w = LIST_WORDS[kind];
    throw new ScreenerError('INVALID_CONDITION', `${field}.${exc}[${j}]: "${c}" is both included and excluded, which leaves no stock; keep it on one side (include "${c}"${other ? ` and exclude "${other}"` : ''} is accepted; include and exclude "${c}" is refused). Each ${w.one} is either included or excluded.`, `${field}.${exc}[${j}]`);
  }
  out.include_unclassified = bool(u.include_unclassified, `${field}.include_unclassified`, false);
  out.price_min = bound(u.price_min, `${field}.price_min`, false, 0);
  out.adv20_min_idr = bound(u.adv20_min_idr, `${field}.adv20_min_idr`, false, 0);
  out.min_history_bars = bound(u.min_history_bars, `${field}.min_history_bars`, true, 1);
  out.traded_on_eval_date = bool(u.traded_on_eval_date, `${field}.traded_on_eval_date`, false);
  out.exclude_price_breaks = bool(u.exclude_price_breaks, `${field}.exclude_price_breaks`, false);
  out.tickers = u.tickers === undefined || u.tickers === null ? null : [...stringList(u.tickers, `${field}.tickers`, [...ctx.tickers], 'tickers')];
  if (u.metric_filters !== undefined) {
    if (!Array.isArray(u.metric_filters)) throw new ScreenerError('INVALID_INPUT', `${field}.metric_filters must be a list of value tests.`, `${field}.metric_filters`);
    const max = ctx.limits.max_metric_filters;
    if (u.metric_filters.length > max)
      throw new ScreenerError('LIMIT_EXCEEDED', `${field}.metric_filters holds at most ${max} filters; remove ${u.metric_filters.length - max}.`, `${field}.metric_filters`, { limit: 'max_metric_filters', allowed: max, needed: u.metric_filters.length });
    const filters = u.metric_filters.map((t, i) => {
      const f = `${field}.metric_filters[${i}]`;
      if (!isObj(t) || t.kind !== 'value') throw new ScreenerError('INVALID_CONDITION', `${f} must be a value test ({"kind":"value", ...}): metric filters are values at the evaluation bar.`, `${f}.kind`, { allowed: ['value'] });
      // a rank is ranked within the filtered universe, so it cannot be one of the filters that make it (metrics.ts
      // notSeriesRefusal: a condition instead)
      if (isObj(t.metric) && t.metric.kind === 'rank') throw notSeriesRefusal(t.metric as unknown as MetricRef, `${f}.metric`, { as: 'value' }, 'filter', ctx.metrics);
      return validateTest(t, f, ctx, true, 'filter') as ValueTest;
    });
    if (filters.length) out.metric_filters = filters;
  }
  return out;
}

/* ---- timeframes (EXEC-MULTI-TIMEFRAME F3, user go 2026-12-07; UD172 B) -------------------------------------------- */

/* The daily-only references (a Flow indicator, a cross-section, a rank, a universe attribute) and their walk live in
   dailyonly.ts, shared with the page (F4). */
const servedTimeframes = (ctx: ValidateContext): string[] => [DAILY, ...[...(ctx.timeframes ?? [])].sort((a, b) => tfMinutes(a) - tfMinutes(b))];
/** A timeframe value's shape ('daily' or `<number><m|h>`), and, when `served`, that the publication serves it. */
function checkTimeframe(x: unknown, field: string, ctx: ValidateContext, served: boolean, absent: string): string {
  const allowed = servedTimeframes(ctx);
  if (!isTimeframe(x))
    throw new ScreenerError('INVALID_CONDITION', `${field} must be "daily" or one of catalog.timeframes (${allowed.join(', ')}), or left out to read ${absent} (right: "timeframe": "${allowed[allowed.length - 1]}"; wrong: "timeframe": ${JSON.stringify(x)}).`, field, { allowed });
  if (served && x !== DAILY && !allowed.includes(x)) {
    const reason = `The ${x} bars are not published on this data, so a screen cannot read them; ${allowed.length > 1 ? `choose one of ${allowed.join(', ')}` : 'only daily bars are published now'}.`;
    throw new ScreenerError('METRIC_UNAVAILABLE', `${field}: ${reason}`, field, { metric: 'timeframe', timeframe: x, availability: 'REQUIRES_DATA', reason, allowed });
  }
  return x;
}
/** A condition's timeframe (UD172 B): the definition's base when left out; the base or a higher one (backtest core
    timekey.ts atLeast); daily for a test that reads a daily-only reference (left out or "daily", never another);
    served by the publication when the condition is enabled (a switched-off one is checked for shape only). */
function conditionTimeframe(x: unknown, test: Test, base: string, f: string, ctx: ValidateContext, enabled: boolean): string {
  const at = `${f}.timeframe`;
  if (x !== undefined) checkTimeframe(x, at, ctx, false, 'the definition\'s timeframe');
  const daily = dailyOnlyRef(test, `${f}.test`, MAX_NESTING * 4);
  if (daily) {
    if (x !== undefined && x !== DAILY)
      throw new ScreenerError('INVALID_CONDITION', `${at}: this condition reads ${daily.why} (${daily.field}), so it reads the daily bars; set its timeframe to "daily" or leave it out (right: "timeframe": "daily"; wrong: "timeframe": ${JSON.stringify(x)}).`, at, { allowed: [DAILY] });
    return DAILY;
  }
  const own = (x as string | undefined) ?? base;
  if (!atLeast(own, base))
    throw new ScreenerError('INVALID_CONDITION', `${at}: a condition reads the definition's timeframe or a higher one; this definition is ${base}, so ${own} is too short. Leave the timeframe out or choose ${base} or higher (right: "timeframe": "${base}"; wrong: "timeframe": "${own}").`, at,
      { allowed: servedTimeframes(ctx).filter(t => atLeast(t, base)) });
  if (enabled) checkTimeframe(own, at, ctx, true, 'the definition\'s timeframe');
  return own;
}

/* ---- the definition -------------------------------------------------------------------------------------------------- */

const LOGICS = ['all', 'any', 'at_least'];
const LABEL_MAX = 120;
/** The whole definition, normalized (rules above), or the first ScreenerError. `field` is the path of the definition
    in the request body ('definition'). */
export function validateDefinition(input: unknown, ctx: ValidateContext, field = 'definition'): Definition {
  const d = object(input, field, ['universe', 'conditions', 'logic', 'at_least', 'timeframe'], 'a screen definition');
  // EXEC-MULTI-TIMEFRAME F3: the base timeframe (absent: daily); the normalized definition leaves daily out
  const base = d.timeframe === undefined ? DAILY : checkTimeframe(d.timeframe, `${field}.timeframe`, ctx, true, 'the daily bars');
  if (d.universe === undefined) throw new ScreenerError('INVALID_INPUT', `${field}.universe is required.`, `${field}.universe`);
  const universe = validateUniverse(d.universe, `${field}.universe`, ctx);
  if (!Array.isArray(d.conditions)) throw new ScreenerError('INVALID_INPUT', `${field}.conditions must be a list (empty lists the universe).`, `${field}.conditions`);
  const ids = new Set<string>();
  const enabled = d.conditions.filter(c => isObj(c) && c.enabled === true).length;
  if (enabled > ctx.limits.max_conditions)
    throw new ScreenerError('LIMIT_EXCEEDED', `${field}.conditions: at most ${ctx.limits.max_conditions} enabled conditions; switch off or remove ${enabled - ctx.limits.max_conditions}.`, `${field}.conditions`, { limit: 'max_conditions', allowed: ctx.limits.max_conditions, needed: enabled });
  const conditions: ConditionDef[] = d.conditions.map((c, i) => {
    const f = `${field}.conditions[${i}]`, x = object(c, f, ['id', 'enabled', 'label', 'test', 'timeframe'], 'a condition');
    if (typeof x.id !== 'string' || !CONDITION_ID.test(x.id)) throw new ScreenerError('INVALID_CONDITION', `${f}.id must be 1 to 6 characters of 0-9 and a-z.`, `${f}.id`);
    if (ids.has(x.id)) throw new ScreenerError('INVALID_CONDITION', `${f}.id ${x.id} is used twice; give each condition its own id.`, `${f}.id`);
    ids.add(x.id);
    if (typeof x.enabled !== 'boolean') throw new ScreenerError('INVALID_INPUT', `${f}.enabled must be true or false.`, `${f}.enabled`);
    if (x.label !== undefined && (typeof x.label !== 'string' || x.label.length > LABEL_MAX)) throw new ScreenerError('INVALID_INPUT', `${f}.label must be a text of at most ${LABEL_MAX} characters.`, `${f}.label`);
    if (x.test === undefined) throw new ScreenerError('INVALID_INPUT', `${f}.test is required.`, `${f}.test`);
    const test = validateTest(x.test, `${f}.test`, ctx, x.enabled);
    // a condition's timeframe is kept only when it is not the base (a daily definition hashes as before)
    const tf = conditionTimeframe(x.timeframe, test, base, f, ctx, x.enabled);
    /* EXEC-ALPHA-SMI-MTF (UD252): a timeframe an indicator's parameter names is read by its formula, lower than the
       condition's too (UD255 A); served by the publication when the condition is enabled, as a condition's own */
    if (x.enabled) for (const r of indicatorTimeframes(test, `${f}.test`)) if (r.timeframe !== DAILY) checkTimeframe(r.timeframe, r.place, ctx, true, 'its default');
    return { id: x.id, enabled: x.enabled, ...(x.label !== undefined ? { label: x.label as string } : {}), test, ...(tf !== base ? { timeframe: tf } : {}) };
  });
  /* EXEC-ALPHA-SMI-MTF (ERRORS M730, rc1215 A3-02): a metric filter is a value test too, so the timeframes its
     indicator reads are served and counted as a condition's (every place of a definition that holds a test: the
     conditions and the universe's metric filters; the worker loads the same, run.ts definitionTimeframes) */
  const filterTfs = (universe.metric_filters ?? []).flatMap((t, i) => indicatorTimeframes(t, `${field}.universe.metric_filters[${i}]`)
    .map(r => ({ timeframe: r.timeframe, place: r.place, id: `metric_filters[${i}]` })));
  for (const r of filterTfs) if (r.timeframe !== DAILY) checkTimeframe(r.timeframe, r.place, ctx, true, 'its default');
  // UD179 B (UD180 A): the plan's cap on the different timeframes, daily included, every condition on or off
  // ... and (UD257 A) the timeframes the conditions' and the filters' indicators read count like the conditions' own
  const over = timeframesOver(base, [...conditions.flatMap((c, i) => [{ timeframe: c.timeframe ?? base, place: `${field}.conditions[${i}]`, id: c.id },
    ...indicatorTimeframes(c.test, `${field}.conditions[${i}].test`).map(r => ({ timeframe: r.timeframe, place: r.place, id: c.id }))]), ...filterTfs], ctx.limits.max_timeframes, 'screen');
  if (over) throw new ScreenerError('LIMIT_EXCEEDED', over.message, over.field, over.details);
  if (!LOGICS.includes(d.logic as string)) throw new ScreenerError('INVALID_CONDITION', `${field}.logic must be one of ${LOGICS.join(', ')}.`, `${field}.logic`, { allowed: LOGICS });
  const out: Definition = { universe, conditions, logic: d.logic as Definition['logic'], ...(base !== DAILY ? { timeframe: base } : {}) };
  if (d.logic === 'at_least') {
    const k = d.at_least;
    if (typeof k !== 'number' || !Number.isInteger(k) || k < 1) throw new ScreenerError('INVALID_CONDITION', `${field}.at_least must be a whole number of at least 1 with logic at_least (above the enabled count it means all).`, `${field}.at_least`);
    out.at_least = k;
  } else if (d.at_least !== undefined) throw new ScreenerError('INVALID_CONDITION', `${field}.at_least is used only with logic at_least; remove it.`, `${field}.at_least`);
  return out;
}

/** The definition without condition labels (a label never changes a number, so it never changes the hash). */
export function withoutLabels(d: Definition): Definition {
  return { ...d, conditions: d.conditions.map(({ label: _label, ...c }) => c) };
}
/** definition_hash (report 8.3): sha256 hex of canonicalJson (backtest core hash.ts) of the normalized definition with
    labels removed. The result cache, counts and saved items key on it (report 8.6, 8.10). */
export const definitionHash = (normalized: Definition): Promise<string> => sha256Hex(canonicalJson(withoutLabels(normalized)));

/* ---- presets (report 6.12 "Presets") ------------------------------------------------------------------------------- */

/** A preset's availability at run time: AVAILABLE only when every enabled leg (and metric filter) is; otherwise
    REQUIRES_DECISION when a leg waits for a decision, else REQUIRES_DATA, with the unavailable legs (condition ids, and
    `metric_filters[i]` for a filter) and a reason naming them as the page numbers its cards ("condition 2 (Foreign net
    value)", "universe filter 1 (Market cap)"), one sentence per distinct metric reason. A preset never runs with a leg
    removed (report 6.12). */
export function presetAvailability(p: PresetDefinition, availability: ReadonlyMap<string, { availability: Availability; reason: string | null }>, catalog: MetricsCatalog = METRICS_CATALOG): { availability: Availability; reason: string | null; unavailable_legs: string[] } {
  const legs: { leg: string; place: string; metric: string; a: Availability; reason: string | null }[] = [];
  const look = (leg: string, place: string, test: unknown) => {
    const visit = (r: MetricRef) => {
      const id = r.kind === 'pattern' ? r.type : r.kind === 'flow' || r.kind === 'xsection' ? r.metric : r.kind === 'universe' ? r.attr : null;
      const m = id === null ? undefined : catalog.metrics.find(x => x.kind === r.kind && x.id === id);
      const a = m ? availability.get(m.id) : undefined;
      if (m && a && a.availability !== 'AVAILABLE') legs.push({ leg, place, metric: m.label || m.id, a: a.availability, reason: a.reason });
    };
    const each = (x: unknown) => { if (isObj(x) && typeof x.kind === 'string' && REF_KEYS[x.kind]) { visit(x as unknown as MetricRef); if (x.kind === 'rank') each(x.of); if (x.kind === 'transform') { each(x.of); if (isObj(x.args)) Object.values(x.args).forEach(each) } } };
    const t = test as Record<string, unknown>;
    if (!isObj(t)) return;
    if (t.kind === 'window') { look(leg, place, t.test); return }
    each(t.metric); each(t.lhs); each(t.rhs); each(t.pattern);
    if (isObj(t.signal)) { each(t.signal.lhs); each(t.signal.rhs); each(t.signal.pattern) }
  };
  p.definition.conditions.forEach((c, i) => { if (c.enabled) look(c.id, `condition ${i + 1}`, c.test) });
  (p.definition.universe.metric_filters || []).forEach((t, i) => look(`metric_filters[${i}]`, `universe filter ${i + 1}`, t));
  if (!legs.length) return { availability: 'AVAILABLE', reason: null, unavailable_legs: [] };
  const availabilityOut: Availability = legs.some(l => l.a === 'REQUIRES_DECISION') ? 'REQUIRES_DECISION' : legs.some(l => l.a === 'REQUIRES_DATA') ? 'REQUIRES_DATA' : 'NOT_APPLICABLE';
  const unavailable_legs = [...new Set(legs.map(l => l.leg))];
  const byReason = new Map<string, string[]>();
  for (const l of legs) {
    const named = `${l.place} (${l.metric})`, list = byReason.get(l.reason ?? '') ?? [];
    if (!list.includes(named)) list.push(named);
    byReason.set(l.reason ?? '', list);
  }
  const reason = `Not available: ${[...byReason].map(([why, named]) => `${named.join(', ')}: ${why || 'no data yet.'}`).join(' ')}`;
  return { availability: availabilityOut, reason, unavailable_legs };
}
/** The presets of presets.json (catalog.ts PRESETS). */
export const presetDefinitions = (): readonly PresetDefinition[] => PRESETS.presets;
