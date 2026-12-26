/* POST /v1/run and POST /v1/counts: a definition -> its result, through the screener core only (report TARGET
   ARCHITECTURE 6.9 condition engine, 6.10 planner; API CONTRACT 8.5, 8.6). The worker computes nothing of its own:
   validation and the definition hash (validate.ts), the stages S0-S4 with the pruning rule (screen.ts runScreen over
   condition.ts, evaluate.ts, plan.ts, xsection.ts, universe.ts), every series through the one series() path
   (metrics.ts) are the core's. This file is the worker's half around them:

   Main thread: the request envelope (fields outside the definition: schema_version, client_order, data_version,
   options; every object closed), normalize (validateDefinition + definitionHash), the result cache key (the snapshot,
   the engine and registry versions, the definition hash and the two options that change the answer's bytes; nothing of
   the owner, 6d.2), and the worst case before any compute (6.10 "Counts and budget"; estimateCost): S0 without the
   metric filters (an upper bound of the survivors), each enabled condition bound as screen.ts binds it, its stage
   (S1 cross-section; S2 when every series is pre-warmed or it reads a universe attribute; S3 otherwise), the predicted
   ms per ticker of its series that are not pre-warmed (plan.ts CostTracker), plan.ts costEstimate over the survivors,
   plus the metric filters' series on every survivor. A request above SCREENER_MAX_CPU_MS is refused before it reaches a
   lane (pool.ts).
   Compute thread (runTask): the snapshot as screen.ts's ScreenEnv (screenEnv): the listed rows, a ticker's bars
   materialized from the shared columns with a per-request Calc, the one series() path over the thread's SeriesCache
   (pinned snapshot tails and its custom-parameter LRU), IHSG for vs_index and its calendar, the cancel flag; the answer
   built there (schema_version, versions and data first: edge-bff reads them from the gzip head), held to
   SCREENER_MAX_RESPONSE_BYTES, gzipped there (no JSON work on the HTTP thread). The measured time of every series
   computed on a miss goes back to the main thread's cost model (observe). */
import zlib from 'node:zlib';
import crypto from 'node:crypto';
import type { CountsEntry, DataStatus, Definition, MetricRef, PatternRef, RunResponse, UniverseCounts, UniverseDef, Versions } from '../../edge-bff/screener/src/core/contract.ts';
import { METRICS_CATALOG, POINT_IN_TIME_RIGHT, SHOWN_ATTRIBUTES, flowAdminOnly } from '../../edge-bff/screener/src/core/catalog.ts';
import { bindCondition, bindTest } from '../../edge-bff/screener/src/core/condition.ts';
import type { BindContext } from '../../edge-bff/screener/src/core/condition.ts';
import { series, seriesKey, tickerCalc } from '../../edge-bff/screener/src/core/metrics.ts';
import { BY_ID, indicatorTimeframes } from '../../edge-bff/backtest/src/core/registry.ts';
import { Calc } from '../../edge-bff/backtest/src/core/conditions.ts';
import { frameSet } from '../../edge-bff/backtest/src/core/frames.ts';
import type { DataVersions, ResolvedSeries, SeriesContext, SeriesSource, Tail, TickerBars, TickerCalc } from '../../edge-bff/screener/src/core/metrics.ts';
import { costEstimate, costTracker } from '../../edge-bff/screener/src/core/plan.ts';
import type { CostTracker, PlanCondition } from '../../edge-bff/screener/src/core/plan.ts';
import { SBY_ID, SCREENER_REGISTRY } from '../../edge-bff/screener/src/core/registry.ts';
import { beyondFace, servedProblem } from '../../edge-bff/screener/src/core/served.ts';
import { CANDLE_IDS } from '../../edge-bff/backtest/src/core/candles.ts';
import { DAILY, isIntradayTf, tfMinutes } from '../../edge-bff/backtest/src/core/timekey.ts';
import { conditionTf, runScreen } from '../../edge-bff/screener/src/core/screen.ts';
import type { ScreenEnv, ScreenFrame } from '../../edge-bff/screener/src/core/screen.ts';
import { applyUniverse } from '../../edge-bff/screener/src/core/universe.ts';
import { FLOW_BY_ID, FLOW_PRESENCE, TRADE_PRESENCE } from '../../edge-bff/screener/src/core/flowmetrics.ts'; import { isRefParam } from '../../edge-bff/terminal/src/calc/flow.ts';
import { argsRead, operandReach, resolveSignal } from '../../edge-bff/screener/src/core/transforms.ts';
import { definitionHash, validateDefinition } from '../../edge-bff/screener/src/core/validate.ts';
import type { ValidateContext } from '../../edge-bff/screener/src/core/validate.ts';
import { canonicalJson } from '../../edge-bff/backtest/src/core/hash.ts';
import { TickerView, barCount, brokerCounts, brokerRowCount, flowContextOf } from './snapshot.ts';
import { BROKER_DAY_SESSIONS } from './broker.ts';
import type { SnapshotDesc, ThreadSnapshot } from './snapshot.ts';
import type { FrameView } from './intraday.ts';
import { CapabilityError, refuse, toApiError } from './errors.ts';
import type { ErrorBody } from './errors.ts';

/* ================================================================================================================ */
/* the request envelope (report 8.5, 8.6; the definition itself is validate.ts's)                                  */
/* ================================================================================================================ */

const HEX64 = /^[0-9a-f]{64}$/;
const PAGE = /^[A-Za-z0-9._:-]{1,100}$/;             // edge-bff backtest.py preview_order (the page id it relays)
const obj = (v: unknown): v is Record<string, unknown> => !!v && typeof v === 'object' && !Array.isArray(v);
const bad = (field: string, message: string) => refuse('INVALID_INPUT', message, field);
function closed(v: Record<string, unknown>, allowed: readonly string[], at: string): void {
  for (const k of Object.keys(v)) if (!allowed.includes(k)) throw bad(at ? `${at}.${k}` : k, `${at ? `${at}.` : ''}${k} is not a field of this request; send only ${allowed.join(', ')}.`);
}
export interface RunOptionsN { exhaustive: boolean; explain: boolean }
export interface Envelope { client_order: { page: string; seq: number } | null; data_version: string | null; definition: unknown; options: RunOptionsN; ticker?: string; definitions?: { item_id: string; definition: unknown }[]; rights: string[]; allow: Allow; limits: ContextLimits }

/* The body's `context`, which edge-bff sets from the session (a page never sends it): {rights?, allow, limits?}. Read
   by the HTTP envelopes only (the internal calls, the presets of a refresh and the tests of the core, never build one
   and keep ALLOW_ALL). Since step 3 of the 3b deploy order (CONTRACT 8b "3b follow-up") allow is required: a body with
   no context, or a context without allow, is refused INVALID_CONTEXT naming context.allow, with how to pass it and a
   right example. Every malformed part is refused INVALID_CONTEXT naming its field (a context edge-bff did not form).
   - rights (EXEC-BACKTEST-REVAMP P5, user K8 b, 2026-11-15; absent: none, fail closed): the Screener's versions of the
     indicators that choose their brokers with later data in the Terminal (catalog.ts flowAdminOnly) need
     POINT_IN_TIME_RIGHT; read anywhere in a definition without it, CONDITION_RESTRICTED names the field (restrict).
   - allow (EXEC-MU-ACCOUNTS Phase 3b, verification/edge_multiuser/access_tiers/CONTRACT.md section 8b "3b in detail"):
     {indicator, flow_indicator, candle_pattern, screener_metric, timeframe}, each "*" (every id) or a list of distinct
     ids (possibly empty), edge-bff's expansion of the principal's grants against releases.json (the indicator and Flow
     kinds from the Terminal's terminal.indicator and terminal.flow_indicator, the 3b follow-up; the candlestick
     patterns from screener.candle_pattern, the metrics from screener.metric; the intraday timeframes from
     screener.timeframe, EXEC-MULTI-TIMEFRAME). Required, the first four kinds named; `timeframe` may be left out, which
     is [] (an edge-bff before the kind sends four: daily only, as before; OPTIONAL_KINDS). An item outside it is
     refused 403 CAPABILITY_REQUIRED (checkAllow).
   - limits: a plan's ceilings, only the keys of CONTEXT_LIMITS (edge-bff's allow.py WORKER_LIMITS: max_timeframes,
     EXEC-MULTI-TIMEFRAME UD179 B, when the plan sets screener.max_timeframes); each takes min(the worker's own SCREENER_*
     ceiling, the value) for this request (effectiveLimits). A PLAN_ONLY limit has no ceiling of the worker's own: the
     plan's value is the limit, absent none.
   - served (UD666; absent: none): the indicators the account has the public face of (screener core served.ts): a setting or another output of
     one is refused by gateSent, and a definition told back is without its settings. */
export const KNOWN_RIGHTS: readonly string[] = [POINT_IN_TIME_RIGHT];
export const ALLOW_KINDS = ['indicator', 'flow_indicator', 'candle_pattern', 'screener_metric', 'timeframe'] as const;
export type AllowKind = typeof ALLOW_KINDS[number];
/** The kinds context.allow may leave out (an empty list then: fail closed). EXEC-MULTI-TIMEFRAME: `timeframe`, so an
    edge-bff that does not send it yet keeps the Screener daily only (backtest-worker access.ts OPTIONAL_KINDS alike). */
export const OPTIONAL_KINDS: readonly AllowKind[] = ['timeframe'];
export type Allow = Readonly<Record<AllowKind, '*' | ReadonlySet<string>>>;
/** Everything allowed: every internal call (tests of the core, the presets of a refresh); never an HTTP body. */
export const ALLOW_ALL: Allow = Object.freeze({ indicator: '*', flow_indicator: '*', candle_pattern: '*', screener_metric: '*', timeframe: '*' });
/** The Screener's capability family of each kind, the one edge-bff expands for this worker (app/allow.py FAMILIES;
    edge-bff tests/test_allow.py reads this table and fails when the two differ): details.capability = family:id, so it
    names the grant the plan lacks and edge-bff's display_name finds it in the catalog. CONTRACT 8b "3b follow-up"
    (user decision 2026-11-18, "gate-nya adalah terminal"): the indicator and Flow items are the Terminal's grants.
    EXEC-MULTI-TIMEFRAME: the intraday timeframes are the Screener's own (screener.timeframe). */
export const CAPABILITY_FAMILY: Readonly<Record<AllowKind, string>> = Object.freeze({
  indicator: 'terminal.indicator', flow_indicator: 'terminal.flow_indicator', candle_pattern: 'screener.candle_pattern', screener_metric: 'screener.metric',
  timeframe: 'screener.timeframe',
});
export type ContextLimitName = 'max_cpu_ms' | 'owner_cpu_ms' | 'owner_inflight' | 'max_conditions' | 'max_metric_filters' | 'max_counts' | 'max_timeframes';
/** The limits a plan sets that the worker has no ceiling of its own for: the plan's value is the limit, absent none.
    max_timeframes (EXEC-MULTI-TIMEFRAME UD179 B, UD180 A): the different timeframes one screen combines, daily counting
    as one (validate.ts through the backtest core's tflimit.ts); a screen cannot combine more than the publication
    serves anyway. */
export type PlanOnlyLimit = 'max_timeframes';
/** The worker's per-request and per-owner ceilings a plan may lower, with the smallest value each accepts (config.ts:
    SCREENER_MAX_CPU_MS, SCREENER_OWNER_CPU_MS, SCREENER_OWNER_INFLIGHT, SCREENER_MAX_CONDITIONS,
    SCREENER_MAX_METRIC_FILTERS, SCREENER_MAX_COUNTS), and the plan-only max_timeframes (at least 1: the screen's own
    timeframe; edge-bff's capability value_min, tests/test_allow.py compares them). */
export const CONTEXT_LIMITS: Readonly<Record<ContextLimitName, number>> = Object.freeze({
  max_cpu_ms: 1, owner_cpu_ms: 1, owner_inflight: 1, max_conditions: 1, max_metric_filters: 0, max_counts: 1, max_timeframes: 1,
});
export type ContextLimits = Partial<Record<ContextLimitName, number>>;
export interface Context { rights: string[]; allow: Allow; limits: ContextLimits; served?: readonly string[] }
const badContext = (field: string, message: string) => refuse('INVALID_CONTEXT', message, field);
export function parseContext(c: unknown): Context {
  if (c === undefined) throw badContext('context.allow', `The body has no context: edge-bff sends context {rights, allow, limits} on every call; ${ALLOW_HOW}.`);
  if (!obj(c)) throw badContext('context', 'context must be an object {rights?, allow, limits?} set by edge-bff.');
  for (const k of Object.keys(c)) if (!['rights', 'allow', 'limits', 'served'].includes(k)) throw badContext(`context.${k}`, `context.${k} is not a field of the context; send only rights, allow, limits, served.`);
  const wrong = servedProblem(c.served);
  if (wrong) throw badContext('context.served', `context.served ${wrong}.`);
  return { rights: contextRights(c.rights), allow: contextAllow(c.allow), limits: contextLimits(c.limits), ...(c.served === undefined ? {} : { served: c.served as string[] }) };
}
function contextRights(v: unknown): string[] {
  if (v === undefined) return [];
  if (!Array.isArray(v) || v.some(x => typeof x !== 'string' || !KNOWN_RIGHTS.includes(x)) || new Set(v).size !== v.length)
    throw badContext('context.rights', `context.rights must be a list of distinct rights (${KNOWN_RIGHTS.join(', ')}).`);
  return v as string[];
}
const ALLOW_HOW = `context.allow names each of ${ALLOW_KINDS.filter(k => !OPTIONAL_KINDS.includes(k)).join(', ')} (${OPTIONAL_KINDS.join(', ')} may be left out), each "*" or a list of distinct ids (right: {"indicator": "*", "flow_indicator": ["FL01"], "candle_pattern": [], "screener_metric": "*", "timeframe": ["1h"]}; wrong: no allow, or {"indicator": "I01"})`;
function contextAllow(v: unknown): Allow {
  if (v === undefined) throw badContext('context.allow', `context.allow is required: edge-bff sends the plan's items on every call; ${ALLOW_HOW}.`);
  if (!obj(v)) throw badContext('context.allow', `context.allow must be an object: ${ALLOW_HOW}.`);
  for (const k of Object.keys(v)) if (!(ALLOW_KINDS as readonly string[]).includes(k)) throw badContext(`context.allow.${k}`, `context.allow.${k} is not a kind; ${ALLOW_HOW}.`);
  const out = {} as Record<AllowKind, '*' | ReadonlySet<string>>;
  for (const k of ALLOW_KINDS) {
    const x = v[k];
    if (x === undefined && OPTIONAL_KINDS.includes(k)) { out[k] = new Set<string>(); continue }
    if (x === undefined) throw badContext(`context.allow.${k}`, `context.allow.${k} is missing: ${ALLOW_HOW}.`);
    if (x === '*') { out[k] = '*'; continue }
    if (!Array.isArray(x) || x.some(i => typeof i !== 'string' || !i) || new Set(x).size !== x.length) throw badContext(`context.allow.${k}`, `context.allow.${k} must be "*" or a list of distinct ids: ${ALLOW_HOW}.`);
    out[k] = new Set(x as string[]);
  }
  return Object.freeze(out);
}
function contextLimits(v: unknown): ContextLimits {
  if (v === undefined) return {};
  const names = Object.keys(CONTEXT_LIMITS) as ContextLimitName[];
  if (!obj(v)) throw badContext('context.limits', `context.limits must be an object of the plan's limits (${names.join(', ')}), {} for none.`);
  const out: ContextLimits = {};
  for (const [k, x] of Object.entries(v)) {
    if (!(names as string[]).includes(k)) throw badContext(`context.limits.${k}`, `context.limits.${k} is not a limit of the Screener worker; send only ${names.join(', ')}.`);
    const min = CONTEXT_LIMITS[k as ContextLimitName];
    if (!Number.isSafeInteger(x) || (x as number) < min) throw badContext(`context.limits.${k}`, `context.limits.${k} must be a whole number of at least ${min}.`);
    out[k as ContextLimitName] = x as number;
  }
  return out;
}
/** The worker's own ceilings, each lowered to the plan's where the plan sets a lower one (min(own, context.limits)), and
    a plan-only limit as the plan sets it (absent: none). */
export function effectiveLimits<T extends Record<Exclude<ContextLimitName, PlanOnlyLimit>, number>>(own: T, limits: ContextLimits): T & Partial<Record<PlanOnlyLimit, number>> {
  const out: T & Partial<Record<PlanOnlyLimit, number>> = { ...own };
  for (const [k, x] of Object.entries(limits) as [ContextLimitName, number][]) {
    const mine = (own as Partial<Record<ContextLimitName, number>>)[k];
    (out as Record<ContextLimitName, number>)[k] = mine === undefined ? x : Math.min(mine, x);
  }
  return out;
}

/** The items a definition names, each with its kind, id and JSON path (of the normalized definition: validate.ts keeps
    the order of conditions and filters, so the path is the request's). Every reference anywhere counts: conditions on
    or switched off, window inner tests, both sides of a comparison, a rank's or a transform's `of` and its reference
    arguments, universe.metric_filters, and the conditions an extra column or a saved My metric is sent as. A pattern
    type is a candle_pattern when it is a candle id (candles.ts CANDLE_IDS), else a screener_metric. A transform `fn`
    (the four transform metrics hi52, lo52, rs and vol_ratio reach the wire as their transform, with no id of their
    own) and a price field are not gated by id (CONTRACT 8b). Nor is a universe attribute every answer shows
    (catalog.ts SHOWN_ATTRIBUTES: last, chg_1d_pct, adv20_idr, bars, index_membership, read from the catalog's `row`;
    CONTRACT 8b O3b-2 and re-check R1-35, user 2026-11-19 "1a"): /universe and every result row carry its value
    whatever the plan, so the page's extra-column anchor (bars gt 0) needs no grant either. EXEC-MULTI-TIMEFRAME: an
    intraday timeframe the definition or one of its conditions names (`timeframe`, backtest core timekey.ts
    isIntradayTf) is a `timeframe` item; daily is none (timeframeRefs). */
export function definitionItems(definition: unknown, field = 'definition'): { kind: AllowKind; id: string; field: string }[] {
  const out: { kind: AllowKind; id: string; field: string }[] = [];
  for (const r of itemRefs(definition, field)) if (typeof r.id === 'string' && r.kind) out.push({ kind: r.kind, id: r.id, field: r.field });
  return out;
}
/** Where each item reference keeps its id, and the allow kind an id there is (null: not gated by id). One table for
    the gate's walk: a reference kind added here is gated in every place a definition can hold it. */
const ITEM_REFS: Readonly<Record<string, { key: string; kind: (id: string) => AllowKind | null }>> = {
  indicator: { key: 'indicator', kind: () => 'indicator' },
  flow: { key: 'metric', kind: () => 'flow_indicator' },
  pattern: { key: 'type', kind: id => CANDLE_IDS.includes(id) ? 'candle_pattern' : 'screener_metric' },
  xsection: { key: 'metric', kind: () => 'screener_metric' },
  universe: { key: 'attr', kind: id => SHOWN_ATTRIBUTES.has(id) ? null : 'screener_metric' },
};
/** Every item reference of a definition with its id as sent (any JSON value, or undefined when it has none), its allow
    kind (null for a string id that is not gated, undefined for an id that is not a string) and the JSON path of the id. */
function itemRefs(definition: unknown, field: string): { ref: string; key: string; id: unknown; kind: AllowKind | null | undefined; field: string }[] {
  const out: { ref: string; key: string; id: unknown; kind: AllowKind | null | undefined; field: string }[] = [];
  out.push(...timeframeRefs(definition, field));
  eachObject(definition, field, (x, at) => {
    const spec = typeof x.kind === 'string' && Object.prototype.hasOwnProperty.call(ITEM_REFS, x.kind) ? ITEM_REFS[x.kind] : undefined;
    if (!spec) return;
    const id = x[spec.key];
    out.push({ ref: x.kind as string, key: spec.key, id, kind: typeof id === 'string' ? spec.kind(id) : undefined, field: `${at()}.${spec.key}` });
  });
  return out;
}
/** The timeframes a definition names (EXEC-MULTI-TIMEFRAME, UD172 B): its own `timeframe` and each condition's, on or
    switched off. An intraday one (`<number><m|h>`) is a `timeframe` item; "daily" is none (null). A value that is not a
    string is left to the normalizer, which refuses it naming the field with the timeframes it may take (validate.ts
    checkTimeframe), so it is not listed here. */
function timeframeRefs(definition: unknown, field: string): { ref: string; key: string; id: unknown; kind: AllowKind | null | undefined; field: string }[] {
  const out: { ref: string; key: string; id: unknown; kind: AllowKind | null | undefined; field: string }[] = [];
  if (!obj(definition)) return out;
  const one = (x: unknown, at: string) => {
    if (typeof x === 'string') out.push({ ref: 'timeframe', key: 'timeframe', id: x, kind: isIntradayTf(x) ? 'timeframe' : null, field: at });
  };
  one(definition.timeframe, `${field}.timeframe`);
  if (Array.isArray(definition.conditions))
    definition.conditions.forEach((c, i) => { if (obj(c)) one(c.timeframe, `${field}.conditions[${i}].timeframe`) });
  // EXEC-ALPHA-SMI-MTF: a timeframe an indicator's parameter names (its value, else the default) is a timeframe item too
  eachObject(definition, field, (x, at) => {
    const r = x.kind === 'indicator' && typeof x.indicator === 'string' ? BY_ID[x.indicator] : undefined;
    if (r) for (const q of r.params) if (q.reads_timeframe) one((obj(x.params) ? x.params[q.key] : undefined) ?? q.default, `${at()}.params.${q.key}`);
  });
  return out;
}
/** Every object of a JSON value in document order (an object before what it holds, list items and keys in their order),
    each with its JSON path (`at`, built only when asked). The walk keeps its own list instead of calling itself, so a
    request nested thousands of levels deep is read like a flat one: restrict reads the definition as sent, before the
    normalizer refuses any shape (ERRORS M524: the walk that called itself overflowed the stack at about 2,000 levels and
    answered 500, where the normalizer answers 422 naming the field). */
function eachObject(root: unknown, field: string, visit: (x: Record<string, unknown>, at: () => string) => void): void {
  interface Step { x: unknown; up: Step | null; key: string | number }
  const at = (s: Step): string => {
    const keys: (string | number)[] = [];
    for (let t: Step | null = s; t && t.up; t = t.up) keys.push(t.key);
    let f = field;
    for (let i = keys.length - 1; i >= 0; i--) f += typeof keys[i] === 'number' ? `[${keys[i]}]` : `.${keys[i]}`;
    return f;
  };
  const todo: Step[] = [{ x: root, up: null, key: '' }];
  while (todo.length) {
    const s = todo.pop()!;
    if (Array.isArray(s.x)) { for (let k = s.x.length - 1; k >= 0; k--) todo.push({ x: s.x[k], up: s, key: k }); continue }
    if (!obj(s.x)) continue;
    visit(s.x, () => at(s));
    const entries = Object.entries(s.x);
    for (let k = entries.length - 1; k >= 0; k--) todo.push({ x: entries[k][1], up: s, key: entries[k][0] });
  }
}
/** The distinct items a preset's definition reads ({kind, id}, sorted), by the allow check's own walk (C2 Phase 3b F1). */
export function presetItems(definition: unknown): { kind: AllowKind; id: string }[] {
  const seen = new Map<string, { kind: AllowKind; id: string }>();
  for (const { kind, id } of definitionItems(definition)) seen.set(`${kind}\u0000${id}`, { kind, id });
  return [...seen.values()].sort((a, b) => a.kind.localeCompare(b.kind) || a.id.localeCompare(b.id));
}
const KIND_WORDS: Readonly<Record<AllowKind, string>> = { indicator: 'indicator', flow_indicator: 'flow indicator', candle_pattern: 'candlestick pattern', screener_metric: 'Screener metric', timeframe: 'timeframe' };
/** The first item of the definition outside `allow`, refused 403 CAPABILITY_REQUIRED (CONTRACT 8b "Worker refusal"):
    field its JSON path, details {kind, id, capability}, the message naming the item and how to pass. server.ts calls it
    (through gateSent) on the definition as sent and again (through gate) right after normalize and before any cache
    read, so a result cached for another principal is never served to one without the item. A reference whose id is
    not a string, or has none, is refused 422 INVALID_CONDITION by its field only when allow is not everything: it holds
    no id allow could hold, and the normalizer would answer it with the registry's lists (test-out wf_c72ae04c-a73,
    L2-CAT-3). */
export function checkAllow(definition: unknown, allow: Allow, field = 'definition'): void {
  if (everything(allow)) return;
  for (const it of itemRefs(definition, field)) {
    if (typeof it.id !== 'string')
      throw refuse('INVALID_CONDITION', `${it.field}: a ${it.ref} reference names its item by its id, a string (right: "${it.key}": an id the catalog lists; wrong: a number, a list, an object, null or no "${it.key}"). Choose the item from the catalog.`, it.field);
    if (!it.kind) continue;
    const a = allow[it.kind];
    if (a === '*' || a.has(it.id)) continue;
    const capability = `${CAPABILITY_FAMILY[it.kind]}:${it.id}`;
    // 3f checker L2, CAT-3 (the lab gap; the user's go 2026-11-22): an item outside allow is named by the id the request
    // sent, never by a registry name (a lab item's name stays out of every answer); edge-bff adds its display name
    const how = it.kind === 'timeframe'
      ? 'choose "daily" or a timeframe the catalog lists for you (right: "timeframe": "daily"; wrong: a timeframe the catalog does not list)'
      : 'remove it (a condition, a switched-off condition, a filter or an extra column)';
    throw new CapabilityError(`${it.field}: the ${KIND_WORDS[it.kind]} ${it.id} is not included in your plan. To run the screen, ${how}, or upgrade the plan.`,
      it.field, { kind: it.kind, id: it.id, capability });
  }
}
const everything = (allow: Allow): boolean => ALLOW_KINDS.every(k => allow[k] === '*');
/** Every catalog item id with its allow kind, derived from the registries the normalizer looks items up in (the
    indicator, Flow and candlestick registries and the Screener's metrics catalog; a universe attribute every answer
    shows is no item). */
const ITEM_KIND: ReadonlyMap<string, AllowKind> = (() => {
  const m = new Map<string, AllowKind>();
  for (const x of METRICS_CATALOG.metrics) if (!SHOWN_ATTRIBUTES.has(x.id)) m.set(x.id, 'screener_metric');
  for (const id of Object.keys(SBY_ID)) m.set(id, 'indicator');
  for (const id of Object.keys(FLOW_BY_ID)) m.set(id, 'flow_indicator');
  for (const id of CANDLE_IDS) m.set(id, 'candle_pattern');
  return m;
})();
const heldBy = (allow: Allow, v: unknown): boolean => {
  // an intraday timeframe (EXEC-MULTI-TIMEFRAME) is an item by its form (timekey.ts), the names the publisher lists
  const kind = typeof v === 'string' ? ITEM_KIND.get(v) ?? (isIntradayTf(v) ? 'timeframe' : undefined) : undefined;
  if (!kind) return true;                                              // not an item: an output, an option, an operator
  const a = allow[kind];
  return a === '*' || a.has(v as string);
};
/** A refusal as it may leave the worker for a principal (test-out wf_c72ae04c-a73, L2-CAT-3: no refusal to a principal
    whose allow is not everything names an item outside it). The core's refusals that list the registry carry the list
    in details.allowed (registry.ts, flowmetrics.ts, validate.ts); one that lists an item outside allow keeps its code
    and field, its list is cut to the items held and its message, which was made from that list, names the field only.
    Every other refusal, and every refusal to a principal holding everything (or before allow is read), is as it was. */
export function forAllow(error: ErrorBody, allow: Allow | null): ErrorBody {
  const list = (error.details as { allowed?: unknown } | undefined)?.allowed;
  if (!allow || everything(allow) || !Array.isArray(list) || list.every(v => heldBy(allow, v))) return error;
  const kept = list.filter(v => heldBy(allow, v)), f = error.field ?? 'definition';
  return { code: error.code, ...(error.field ? { field: error.field } : {}),
    message: `${f}: not a value your plan offers here; use one of the items the catalog lists for you${kept.length ? ` (${kept.join(', ')})` : ''}.`,
    details: { ...error.details, allowed: kept } };
}
/** The definition's references to an admin-only flow entry, refused without the right (CONDITION_RESTRICTED). */
export function restrict(definition: unknown, rights: readonly string[], field = 'definition'): void {
  if (rights.includes(POINT_IN_TIME_RIGHT)) return;
  eachObject(definition, field, (x, at) => {
    const e = x.kind === 'flow' && typeof x.metric === 'string' ? FLOW_BY_ID[x.metric] : undefined;
    if (e && flowAdminOnly(e)) { const f = at(); throw refuse('CONDITION_RESTRICTED', `${f}: ${e.id} ${e.name} (the Screener's version) is available to admins only; remove this condition to run the screen.`, f) }
  });
}
/** Both gates of a normalized definition, in this order: the admin-only flow versions (rights), then the plan (allow).
    Internal callers pass ALLOW_ALL; only the HTTP layer reads `allow` from the body. */
export function gate(definition: unknown, e: Pick<Envelope, 'rights' | 'allow'>, field = 'definition'): void {
  restrict(definition, e.rights, field);
  checkAllow(definition, e.allow, field);
}
/** 3f checker L2, CAT-3 (FUTURE_PLAN.md "Before the first lab item or tab"; the user's go 2026-11-22): both gates on the
    definition as sent, before the normalizer, as the Backtest worker checks its request first. The normalizer looks an
    item up and refuses an unknown one with every registry id (UNKNOWN_INDICATOR's details.allowed) or a bad parameter
    naming the item's outputs and parameters; an item outside allow (an unknown id included: allow lists only held ids)
    is now refused here, by its id only, so those answers reach only a principal holding the item. `gate` runs again on
    the normalized definition (a default or a synonym the normalizer fills). */
export function gateSent(definition: unknown, e: Pick<Envelope, 'rights' | 'allow' | 'served'>, field = 'definition'): void {
  gate(definition, e, field);
  // UD666: an indicator the account has the public face of, by its conditions only; asked here alone, as the normalizer fills its settings in
  const more = beyondFace(definition, field, e.served ?? []);
  if (more) throw refuse('INVALID_CONDITION', more.message, more.field);
}

function schema(b: Record<string, unknown>): void {
  if (b.schema_version !== 1) throw bad('schema_version', 'schema_version must be 1.');
}
function order(v: unknown): { page: string; seq: number } | null {
  if (v === undefined) return null;
  if (!obj(v) || typeof v.page !== 'string' || !PAGE.test(v.page) || !Number.isSafeInteger(v.seq) || (v.seq as number) < 0)
    throw bad('client_order', 'client_order is {page, seq}: page an id of 1-100 characters A-Z a-z 0-9 . _ : -, seq a whole number from 0.');
  closed(v, ['page', 'seq'], 'client_order');
  return { page: v.page, seq: v.seq as number };
}
function version(v: unknown, required: boolean): string | null {
  if (v === undefined || v === null) { if (required) throw bad('data_version', 'data_version is required: the price_data of the catalog the page shows.'); return null }
  if (typeof v !== 'string' || !HEX64.test(v)) throw bad('data_version', 'data_version must be the 64-hex price_data of the catalog.');
  return v;
}
/** POST /v1/run {schema_version, client_order, data_version?, definition, options?}. */
export function runEnvelope(b: unknown): Envelope {
  if (!obj(b)) throw bad('body', 'The body must be a run request {schema_version, client_order, definition, options}.');
  closed(b, ['schema_version', 'client_order', 'data_version', 'definition', 'options', 'context'], '');
  schema(b);
  let options: RunOptionsN = { exhaustive: false, explain: false };
  if (b.options !== undefined) {
    if (!obj(b.options)) throw bad('options', 'options must be {exhaustive?, explain?}.');
    closed(b.options, ['exhaustive', 'explain'], 'options');
    for (const k of ['exhaustive', 'explain'] as const) if (b.options[k] !== undefined && typeof b.options[k] !== 'boolean') throw bad(`options.${k}`, `options.${k} must be true or false.`);
    options = { exhaustive: b.options.exhaustive === true, explain: b.options.explain === true };
  }
  return { client_order: order(b.client_order), data_version: version(b.data_version, false), definition: b.definition, options, ...parseContext(b.context) };
}
/** POST /v1/preview {schema_version, client_order, definition, ticker, data_version}. */
export function previewEnvelope(b: unknown): Envelope {
  if (!obj(b)) throw bad('body', 'The body must be a preview request {schema_version, client_order, definition, ticker, data_version}.');
  closed(b, ['schema_version', 'client_order', 'data_version', 'definition', 'ticker', 'context'], '');
  schema(b);
  if (typeof b.ticker !== 'string' || !/^[A-Z0-9]{1,12}$/.test(b.ticker)) throw bad('ticker', 'ticker must be a listed ticker (1-12 capital letters or digits).');
  return { client_order: order(b.client_order), data_version: version(b.data_version, true), definition: b.definition, options: { exhaustive: true, explain: false }, ticker: b.ticker, ...parseContext(b.context) };
}
/** POST /v1/counts {schema_version, data_version?, definitions: [{item_id, definition}]} (at most max_counts). */
export function countsEnvelope(b: unknown, maxCounts: number): Envelope {
  if (!obj(b)) throw bad('body', 'The body must be a counts request {schema_version, definitions}.');
  closed(b, ['schema_version', 'data_version', 'definitions', 'context'], '');
  schema(b);
  const context = parseContext(b.context);
  if (context.limits.max_counts !== undefined) maxCounts = Math.min(maxCounts, context.limits.max_counts);   // Phase 3b: min(own, plan)
  if (!Array.isArray(b.definitions)) throw bad('definitions', 'definitions must be a list of {item_id, definition}.');
  if (b.definitions.length > maxCounts)
    throw refuse('LIMIT_EXCEEDED', `A counts request holds at most ${maxCounts} definitions; this one has ${b.definitions.length}. Ask for the rest in a second request.`, 'definitions', { limit: 'max_counts', allowed: maxCounts, needed: b.definitions.length });
  const seen = new Set<string>();
  const definitions = b.definitions.map((d: unknown, k: number) => {
    const f = `definitions[${k}]`;
    if (!obj(d) || typeof d.item_id !== 'string' || !d.item_id || d.item_id.length > 100) throw bad(`${f}.item_id`, `${f} must be {item_id, definition} with an item_id of 1-100 characters.`);
    closed(d, ['item_id', 'definition'], f);
    if (seen.has(d.item_id)) throw bad(`${f}.item_id`, `${f}.item_id ${d.item_id} appears twice.`);
    seen.add(d.item_id);
    return { item_id: d.item_id, definition: d.definition };
  });
  return { client_order: null, data_version: version(b.data_version, false), definition: null, options: { exhaustive: false, explain: false }, definitions, ...context };
}
/** POST /v1/validate {schema_version, definition}. */
export function validateEnvelope(b: unknown): Envelope {
  if (!obj(b)) throw bad('body', 'The body must be {schema_version, definition}.');
  closed(b, ['schema_version', 'definition', 'context'], '');
  schema(b);
  return { client_order: null, data_version: null, definition: b.definition, options: { exhaustive: false, explain: false }, ...parseContext(b.context) };
}

/* ================================================================================================================ */
/* main thread                                                                                                     */
/* ================================================================================================================ */

/** The normalized definition and its hash (validate.ts; 8.3), or the first refusal. */
export async function normalize(definition: unknown, vctx: ValidateContext, field = 'definition'): Promise<{ normalized: Definition; hash: string }> {
  const normalized = validateDefinition(definition, vctx, field);
  return { normalized, hash: await definitionHash(normalized) };
}

/** The result cache key (8.10, 6d.2): the snapshot, the engine and registry versions, the definition hash and the two
    options that change the answer's bytes (exhaustive counts, explain's plan), and flow_data (P4: the broker days the
    answer was computed with; sid names it too). No owner, page or order. EXEC-MULTI-TIMEFRAME F3: the intraday frames
    the answer reads (timeframe -> frames.ts frameId, the file's sha256 and the session), appended only when there are
    any, so a daily key is the key it was. */
export const resultKey = (desc: SnapshotDesc, hash: string, options: RunOptionsN, kind = 'run', frames?: Readonly<Record<string, string>>): string =>
  canonicalJson([kind, desc.sid, desc.versions.screener_engine, desc.versions.registry, desc.versions.screener_registry, desc.versions.flow_data, hash, options.exhaustive, options.explain,
    ...(frames && Object.keys(frames).length ? [frames] : [])]);
/** EXEC-MULTI-TIMEFRAME F3 (UD172 B): the intraday timeframes a screen reads, each enabled condition's (its own, else
    the definition's base; screen.ts conditionTf), shortest first; [] for a daily screen. A preview reads the base as
    well (its chart is on the base's bars). */
export function definitionTimeframes(def: Pick<Definition, 'timeframe' | 'conditions'> & { universe?: Pick<Definition['universe'], 'metric_filters'> }, withBase = false): string[] {
  const s = new Set<string>();
  for (const c of def.conditions) if (c.enabled) {
    const tf = conditionTf(def, c); if (tf !== DAILY) s.add(tf);
    // EXEC-ALPHA-SMI-MTF: the timeframes its indicators' parameters name are loaded for their formulas
    for (const r of indicatorTimeframes(c.test, '')) if (r.timeframe !== DAILY) s.add(r.timeframe);
  }
  // ... and those of the universe's metric filters (ERRORS M730, rc1215 A3-02: a filter's frame was never loaded)
  for (const t of def.universe?.metric_filters ?? []) for (const r of indicatorTimeframes(t, '')) if (r.timeframe !== DAILY) s.add(r.timeframe);
  if (withBase && def.timeframe && def.timeframe !== DAILY) s.add(def.timeframe);
  return [...s].sort((a, b) => tfMinutes(a) - tfMinutes(b));
}

/* ---- cost (6.10 "Counts and budget") ------------------------------------------------------------------------- */

export const COST_ALPHA = 0.2;          // weight of a new measurement in plan.ts's exponentially weighted mean
/** The cost key of the broker-data series (flowmetrics.ts FLOW_PRESENCE: the candles of a ticker with broker data, read
    once per ticker before its first flow series). */
export const PRESENCE_KEY = `flow:${String((FLOW_PRESENCE.ref as { metric: string }).metric)}`;
/** The same of the trade flow's series (TRADE_PRESENCE): one row a session, observed on its own. */
export const TRADE_PRESENCE_KEY = `flow:${String((TRADE_PRESENCE.ref as { metric: string }).metric)}`;
/** The cost key of a ticker's window context (flowmetrics.ts contextOf: its rows into FlowRows, once per view, timed
    apart by the thread's meter, snapshot.ts ThreadSnapshot.contexts). */
export const CONTEXT_KEY = 'flow:context';
const CONTEXT_UNIT: CostUnit = { key: CONTEXT_KEY, costClass: 'O(N)', length: 1, flow: { rows: 1, brokers: 0 } };
/** The suffixes of a pattern's unit keys (`pattern:<type>` is its fixed work per bar): the window its core reads, and
    for a recursive pattern (no window) the rule it had before QA unit C, kept (costUnits). */
const PATTERN_WINDOW = ':window', PATTERN_LENGTH = ':length';
/** The prior of a cost key before its first measurement (QA unit B, QA4; screener-overlay.json cost_model.flow,
    measured: verification/screener/BENCHMARK_FLOW_COST.md): a flow kernel's ns per unit of its work (CostUnit flow: a
    broker row read or a cell of the brokers x sessions grid) by how its entry is computed (the registry's `compute`:
    the Terminal's computeFlow, the anchor N sessions back, the Screener's Broker Inventory, the foreign net), a window
    context's and the broker-data series' per row; a pattern's (QA unit C; cost_model.pattern, measured: the same
    section 6) per bar for its fixed work, and a candlestick pattern's per bar and session of the window candles.ts reads
    (an older pattern's window, a registry kernel's, and every other kernel: the indicators' ns per bar and length,
    cost_model.ns_per_bar_length). */
export const costPrior = (key: string): number => {
  const m = SCREENER_REGISTRY.cost_model;
  if (key === PRESENCE_KEY) return m.flow.presence_ns_per_row;
  if (key === CONTEXT_KEY) return m.flow.context_ns_per_row;
  if (key.startsWith('pattern:')) {
    // a candlestick pattern's window is candles.ts's own loops (measured); an older pattern's a registry kernel's
    // (Calc.out: Donchian, a rolling extreme, the stochastic), priced as the indicators are
    if (key.endsWith(PATTERN_WINDOW)) return CANDLE_IDS.includes(key.slice(8, -PATTERN_WINDOW.length)) ? m.pattern.candle_ns_per_bar_session : m.ns_per_bar_length;
    return key.endsWith(PATTERN_LENGTH) ? m.ns_per_bar_length : m.pattern.ns_per_bar;
  }
  if (!key.startsWith('flow:')) return m.ns_per_bar_length;
  const e = FLOW_BY_ID[key.slice(5).split('{')[0]];
  return m.flow.ns_per_unit[e?.compute ?? 'terminal'] ?? m.flow.ns_per_unit.terminal;
};
export const newCostTracker = (): CostTracker => costTracker(costPrior, COST_ALPHA);

/** One kernel a series runs when it is computed: its cost key, class and length (the multiplier of an O(N·n) class);
    bars: the bars it runs over when they are not the ticker's (P5a: an operator on a flow series runs over the loaded
    broker window's sessions); flow: a flow kernel's count is the ticker's broker rows in the window times flow.rows
    plus its brokers in the window times flow.brokers (QA unit B, QA4, measured in BENCHMARK_FLOW_COST.md: computeFlow
    reads every row into its grid of brokers x (sessions + 1) cells per measure, and a Top-N ranking visits every broker
    on every session; the window's context, built once per stock, is costed apart, CONTEXT_KEY; a large stock holds
    some 13,000 rows of 100 brokers, a small one 500 rows of fewer brokers). */
export interface CostUnit { key: string; costClass: 'O(N)' | 'O(N·n)'; length: number; bars?: number; flow?: { rows: number; brokers: number } }
/** Whether a reference reads a flow indicator (directly or through operators). */
const readsFlowRef = (ref: unknown): boolean => obj(ref) && (ref.kind === 'flow' || (ref.kind === 'transform' && (readsFlowRef(ref.of) || (obj(ref.args) && Object.values(ref.args).some(readsFlowRef)))) || (ref.kind === 'rank' && readsFlowRef(ref.of)));
const maxNumber = (m: unknown): number => {
  let n = 1;
  if (obj(m)) for (const v of Object.values(m)) if (typeof v === 'number' && Number.isFinite(v) && v > n) n = v;
  return n;
};
/** The kernels computing a reference runs from the bars (a transform computes its operands in full, through the
    ticker's Calc, whatever is pre-warmed): an indicator with the registry's cost class and the largest value of its
    O(N·n) parameters; a transform as O(N·n) over its largest numeric argument it reads at its arguments (transforms.ts
    argsRead: gap's length only in its unit sd, EXEC-ALERT-LINE-GAP open part b; conservative: a rolling window may be
    linear in its implementation; the measured mean corrects the prediction); a pattern as its fixed work per bar plus
    the window its core reads (QA unit C). */
export function costUnits(ref: unknown, sessions = BROKER_DAY_SESSIONS, reach?: number | null): CostUnit[] {
  if (!obj(ref)) return [];
  switch (ref.kind) {
    // P5a: one computeFlow per (ticker, indicator, parameters) over the window's candles (QA unit B, QA4: a count of
    // sessions said nothing of the work, so a flow condition was predicted about 3000 times too low): its grid reads
    // every row once and holds brokers x (sessions + 1) cells per measure, and a Top-N ranking visits every broker on
    // every session. The window's context it reads is built once per ticker (CONTEXT_KEY, costed and observed apart).
    // The key names the indicator and its choices (the select and switch parameters that decide what it computes:
    // FL23's Top-K holders cost several times its selected brokers), so each is learned on its own.
    // P5b: an anchored entry (anchor_sessions N) runs one computeFlow over N + 1 candles per session it computes: every
    // session of the window from the N-th on, or, resolved for a screen under a reach R (metrics.ts flowReach), the
    // last R + 1 (flowmetrics.ts lazy series); each call reads its slice's rows, about rows x (N + 1) / sessions, and
    // its grid of brokers x (N + 2) cells. The broker-data series reads the rows' dates once.
    case 'flow': {
      const id = String(ref.metric), e = FLOW_BY_ID[id];
      if (`flow:${id}` === TRADE_PRESENCE_KEY) return [{ key: TRADE_PRESENCE_KEY, costClass: 'O(N)', length: 1 }];
      if (`flow:${id}` === PRESENCE_KEY) return [{ key: PRESENCE_KEY, costClass: 'O(N)', length: 1, flow: { rows: 1, brokers: 0 } }];
      const p = obj(ref.params) ? ref.params : {};
      const choices = (e?.params ?? []).filter(q => q.condition && (q.kind === 'select' || q.kind === 'bool') && !isRefParam(q)).map(q => `${q.key}=${String(p[q.key] ?? q.default)}`);   // EXEC-FL-SD-REF: not the Reference line's choice (a test over the computed series, not a computation)
      const key = `flow:${id}${choices.length ? `{${choices.join(',')}}` : ''}`;
      if (e?.compute === 'anchored') {
        const n = Number(p.anchor_sessions ?? e.params.find(q => q.key === 'anchor_sessions')?.default) || 1;
        const computed = Math.max(1, typeof reach === 'number' ? Math.min(sessions - n, reach + 1) : sessions - n);
        return [{ key, costClass: 'O(N)', length: 1, flow: { rows: computed * (n + 1) / sessions, brokers: computed * (n + 2) } }];
      }
      return [{ key, costClass: 'O(N)', length: 1, flow: { rows: 1, brokers: sessions + 1 } }];
    }
    case 'indicator': {
      const ind = SBY_ID[ref.indicator as string];
      if (!ind) return [];
      const params = obj(ref.params) ? ref.params : {};
      const length = Math.max(1, ...ind.params.filter(p => p.cost_class === 'O(N·n)').map(p => Number(params[p.key] ?? p.default) || 1));
      return [{ key: `indicator:${ind.key}`, costClass: ind.cost_class === 'O(N·n)' ? 'O(N·n)' : 'O(N)', length }];
    }
    case 'transform': {
      // its operands under the reach it gives them (transforms.ts operandReach, as the core resolves them)
      const r2 = operandReach(String(ref.fn), obj(ref.args) ? ref.args : {}, reach, obj(ref.of) ? ref.of.kind : null);
      const inner = costUnits(ref.of, sessions, r2);
      if (obj(ref.args)) for (const a of Object.values(ref.args)) if (obj(a)) inner.push(...costUnits(a, sessions, r2));
      // an operator on a flow series works on the window's values only (the bars before it are empty)
      return [...inner, { key: `transform:${String(ref.fn)}`, costClass: 'O(N·n)', length: maxNumber(argsRead(String(ref.fn), obj(ref.args) ? ref.args : {})), ...(readsFlowRef(ref) ? { bars: sessions } : {}) }];
    }
    // QA unit C (verification/screener/BENCHMARK_FLOW_COST.md section 6): a pattern's work per bar is a fixed part (its
    // guards, its rules and the copies of the bars: an O(N) unit) plus one step per session of the window its core reads
    // (an O(N·n) unit of that length: candles.ts candleLookback for a candlestick pattern, transforms.ts PATTERNS window
    // for the others; transforms.ts resolveSignal's window, its parameters completed), never the largest parameter value
    // (min_range_ticks 50 is no length; Hammer's 30 % body was taken as one, and its 10-session trend was not). The key
    // is the pattern's type, so each pattern is learned on its own. A recursive pattern (window Infinity, the
    // whole history: macd_divergence) keeps, beside its fixed part, the O(N·n) unit over its largest parameter it had:
    // its work was measured flat in its parameters, but dropping that unit lowers its class, which needs a reviewed
    // reason first (ERRORS M300).
    case 'pattern': {
      const s = resolveSignal(ref as unknown as PatternRef, 'pattern', { capBudgetMs: Infinity }), type = (s.ref as PatternRef).type;
      return [{ key: `pattern:${type}`, costClass: 'O(N)', length: 1 },
        Number.isFinite(s.window) ? { key: `pattern:${type}${PATTERN_WINDOW}`, costClass: 'O(N·n)', length: s.window }
          : { key: `pattern:${type}${PATTERN_LENGTH}`, costClass: 'O(N·n)', length: maxNumber((s.ref as PatternRef).params) }];
    }
    case 'rank': return costUnits(ref.of, sessions, reach);    // operator 11: the ranked series is what is computed
  }
  return [];
}
/** A ticker's broker data in the loaded window as the flow costs read it: its rows and its distinct brokers. */
export interface FlowSize { rows: number; brokers: number }
const NO_FLOW: FlowSize = { rows: 0, brokers: 0 };
/** What a unit runs over on a ticker of `bars` bars and broker data `f`. */
const unitBars = (u: CostUnit, bars: number, f: FlowSize): number => u.flow ? f.rows * u.flow.rows + f.brokers * u.flow.brokers : u.bars ?? bars;
/** Predicted ms of computing one series on one ticker of `bars` bars and broker data `f` in the loaded window (under the
    reach it was resolved with, P5b). */
export const predictMs = (tracker: CostTracker, r: Pick<ResolvedSeries, 'ref' | 'flowReach'>, bars: number, sessions = BROKER_DAY_SESSIONS, f: FlowSize = NO_FLOW): number =>
  costUnits(r.ref, sessions, r.flowReach).reduce((s, u) => s + tracker.predict(u.key, u.costClass, u.length, unitBars(u, bars, f)), 0);

/** The parts of a held snapshot the estimate reads. */
export interface CostView { desc: SnapshotDesc; pinned: Set<string>; position: Map<string, number>; index: TickerBars }
/** EXEC-MULTI-TIMEFRAME F3: an intraday frame as the estimate reads it (frames.ts HeldFrame): its IHSG bars (a
    condition on it is bound with them, as screen.ts binds it) and its mean bars per stock. */
export interface FrameCost { index: TickerBars | undefined; avgBars: number }
export interface Estimate { needed_ms: number; costliest: string | null; perTicker: number; eligible: number; s0_ms: number }
/** The worst case of a definition on its S0 survivors (header). `only`: one ticker (a preview). EXEC-MULTI-TIMEFRAME
    F3: a condition on an intraday timeframe is bound and costed on its frame (`frames`, by timeframe): its series are
    never pre-warmed (stage S3), each predicted over the frame's mean bars per stock. */
export function estimateCost(def: Definition, held: CostView, tracker: CostTracker, env: { capBudgetMs: number; withinMax: number }, only?: string, frames?: ReadonlyMap<string, FrameCost>): Estimate {
  const t0 = performance.now();
  const u = only === undefined ? applyUniverse(held.desc.rows, def.universe) : null;
  const survivors = only === undefined ? (u as ReturnType<typeof applyUniverse>).eligible.map(r => r.ticker) : [only];
  const s0_ms = performance.now() - t0;
  let bars = 0, rows = 0, brokers = 0;
  const counts = brokerCounts(held.desc);
  for (const t of survivors) { const j = held.position.get(t); if (j !== undefined) { bars += barCount(held.desc, j); rows += brokerRowCount(held.desc, j); brokers += counts[j] } }
  const n = survivors.length || 1, avg = bars / n, avgRows: FlowSize = { rows: rows / n, brokers: brokers / n };
  const dv = { price_data: held.desc.versions.price_data, screener_engine: held.desc.versions.screener_engine };
  const flow = flowContextOf(held.desc), sessions = flow.sessions || BROKER_DAY_SESSIONS;
  // bound as runScreen binds a screen (screen.ts screenBinding: an anchored flow series is computed where it is read)
  const ctx: BindContext = { capBudgetMs: env.capBudgetMs, index: held.index, withinMax: env.withinMax, catalog: METRICS_CATALOG, flow, flowLazy: true };
  const pinned = (r: ResolvedSeries) => r.kind === 'price' || held.pinned.has(seriesKey(dv, r));   // a bar field is the snapshot itself (screen.ts)
  let readsFlow = false;
  const conds: PlanCondition[] = def.conditions.flatMap((c, k) => {
    if (!c.enabled) return [];
    const tf = conditionTf(def, c), fr = tf === DAILY ? null : frames?.get(tf);
    if (tf !== DAILY && !fr) throw refuse('METRIC_UNAVAILABLE', `definition.conditions[${k}].timeframe: the ${tf} bars are not loaded on this replica; run the screen again, or choose daily.`, `definition.conditions[${k}].timeframe`,
      { metric: 'timeframe', timeframe: tf, availability: 'REQUIRES_DATA', reason: `The ${tf} bars are not loaded.` });
    const b = bindCondition(c, `definition.conditions[${k}]`, fr ? { ...ctx, index: fr.index } : ctx);
    const on = (r: ResolvedSeries) => r.kind === 'price' || (!fr && pinned(r));       // a frame's series are never pre-warmed
    const stage = b.xsection ? 'S1' : b.universeAttr !== null || b.series.every(on) ? 'S2' : 'S3';
    // a rank across stocks (S1, operator 11) computes its series on every survivor: costed as screen.ts does
    const computes = stage === 'S3' || !!b.xsection?.rankOf;
    if (computes && b.readsFlow) readsFlow = true;
    const predictedMs = computes ? b.series.filter(r => !on(r)).reduce((ms, r) => ms + (fr ? predictMs(tracker, r, fr.avgBars, sessions) : predictMs(tracker, r, avg, sessions, avgRows)), 0) : 0;
    return [{ id: c.id, stage, predictedMs, evaluate: () => { throw new Error('estimate only') } }];
  });
  const est = costEstimate(conds, survivors.length);
  // the metric filters the core evaluates in S0 (universe.ts pending): on every survivor, never pruned
  let filters = 0;
  if (u) for (const i of u.pending) {
    const b = bindTest(`f${i}`, (def.universe.metric_filters ?? [])[i], `definition.universe.metric_filters[${i}]`, { ...ctx, place: 'filter' });
    if (b.readsFlow) readsFlow = true;
    filters += b.series.filter(r => !pinned(r)).reduce((ms, r) => ms + predictMs(tracker, r, avg, sessions, avgRows), 0) * survivors.length;
  }
  // a flow condition first reads the broker-data series of each ticker (condition.ts withFlow), then builds the window's
  // context (CONTEXT_KEY): once per ticker, whatever the number of flow conditions
  const presence = readsFlow ? (predictMs(tracker, FLOW_PRESENCE, avg, sessions, avgRows) + tracker.predict(CONTEXT_KEY, 'O(N)', 1, unitBars(CONTEXT_UNIT, avg, avgRows))) * survivors.length : 0;
  const perTicker = conds.reduce((s, c) => s + c.predictedMs, 0);
  return { needed_ms: Math.ceil(est.needed_ms + filters + presence), costliest: est.costliest, perTicker, eligible: survivors.length, s0_ms };
}

/* ================================================================================================================ */
/* compute thread                                                                                                  */
/* ================================================================================================================ */

export interface ThreadEnv { capBudgetMs: number; withinMax: number; maxResponseBytes: number }
/** Tickers whose price columns and Calc (with its memo of full outputs) one request keeps: the planner holds every
    survivor's view to the end of the screen, so a view that falls out of this LRU (by its last use) is released
    (snapshot.ts TickerView.release) and makes them again if it is read later. Bounds a request's transient memory to
    about this many tickers' bars and outputs, whatever the number of custom series. */
export const CALC_KEEP = 256;

/** The measured time of the series of one cost signature (their units' keys, classes and lengths) a request computed
    cold: the sum of their ms and, per unit, of the bars (or broker rows) it ran over; the main thread shares the time
    among the units in proportion to their predicted cost (plan.ts observeShared), so a series of several kernels (a flow
    indicator under an operator) teaches the model too. */
export interface Observation { units: { key: string; costClass: 'O(N)' | 'O(N·n)'; length: number }[]; ms: number; bars: number[]; series: number }
/** What a request measured on the snapshot: pinned tails read, series computed, of them those that reused work made
    before (a memo entry of an earlier series: not a cold measurement, not observed), and the observations by cost
    signature. */
export interface Measured { pinned_hits: number; lru_hits: number; computed: number; reused: number; observe: Map<string, Observation> }

/** The snapshot as screen.ts reads it (header). A ticker is the thread's TickerView (dates kept by the thread, columns
    and Calc made on first use, missingInput from the snapshot's mask), so a screen of pre-warmed series is lookups
    only; the LRU of views is touched on every use and releases what falls out of it (CALC_KEEP). Each resolved
    series' cache key is computed once per request. */
export function screenEnv(snap: ThreadSnapshot, env: ThreadEnv, cancelled: () => boolean, keep = CALC_KEEP, frames?: ReadonlyMap<string, FrameView>): { env: ScreenEnv; measured: Measured; calc(ticker: string): TickerCalc | undefined; frameCalc(tf: string, ticker: string): TickerCalc | undefined } {
  const calcs = new Map<string, TickerView>();
  const measured: Measured = { pinned_hits: 0, lru_hits: 0, computed: 0, reused: 0, observe: new Map() };
  const sctx = { versions: snap.dv, tailLength: snap.desc.tailLength, cache: snap.cache };
  const keys = new WeakMap<ResolvedSeries, string>();
  const keyOf = (r: ResolvedSeries): string => { let k = keys.get(r); if (k === undefined) keys.set(r, k = seriesKey(snap.dv, r)); return k };
  const touch = (ticker: string, c: TickerView): void => {
    calcs.delete(ticker); calcs.set(ticker, c);
    if (calcs.size > keep) { const [k, old] = calcs.entries().next().value as [string, TickerView]; calcs.delete(k); old.release() }
  };
  const calc = (ticker: string): TickerView | undefined => {
    const c = calcs.get(ticker) ?? snap.view(ticker);
    if (c) touch(ticker, c);
    return c;
  };
  // P5a: a flow condition is bound against the snapshot's loaded window (K1 depth, anchors); its availability (a
  // window still loading) was checked on the main thread with the current publication's data (validate.ts), so a
  // thread never refuses it again on its own copy of that data
  const flow = { ...snap.flowContext, complete: true }, sessions = flow.sessions || BROKER_DAY_SESSIONS, avgRows = snap.avgFlowSize;
  /** sums one measurement into its cost signature's observation (the units' keys, classes and lengths) */
  const record = (units: CostUnit[], ms: number, bars: number[], n: number): void => {
    const sig = units.map(u => `${u.key}|${u.costClass}|${u.length}`).join(';');
    let o = measured.observe.get(sig);
    if (!o) measured.observe.set(sig, o = { units: units.map(u => ({ key: u.key, costClass: u.costClass, length: u.length })), ms: 0, bars: units.map(() => 0), series: 0 });
    o.ms += Math.max(0, ms); o.series += n;
    bars.forEach((b, k) => { o.bars[k] += b });
  };
  /** one series of a ticker through the one series() path, on the snapshot (ctx sctx) or on a frame (its own data
      version, the same LRU); `lru`: the view's key in the request's LRU of views */
  const seriesOn = (ctx: SeriesContext, key: string, r: ResolvedSeries, t: TickerBars, lru: string, base?: string): { tail: Tail; source: SeriesSource } => {
    const hit = snap.cache.get(key, t.ticker);
    if (hit) { if (hit.pinned) measured.pinned_hits++; else measured.lru_hits++; return { tail: hit.tail, source: hit.pinned ? 'precomputed' : 'dynamic' } }
    if (t instanceof TickerView) touch(lru, t);
    const tc = base !== undefined ? withFrames(t, base) : t instanceof TickerView || (t as TickerCalc).calc ? t as TickerCalc : tickerCalc(t);
    snap.reuse.begin();
    const c0 = snap.contexts.ms, r0 = snap.contexts.rows, n0 = snap.contexts.built;
    const t0 = performance.now(), out = series(ctx, tc, r), ms = performance.now() - t0;
    measured.computed++;
    // the window's context this series built (once per view): its own cost, observed on its own
    if (snap.contexts.built > n0) record([{ ...CONTEXT_UNIT }], snap.contexts.ms - c0, [snap.contexts.rows - r0], snap.contexts.built - n0);
    // QA unit B, QA4: every series computed cold teaches the cost model, whatever the number of its kernels (one that
    // read a memo entry of an earlier series did less than its units say: not observed)
    if (snap.reuse.reused) { measured.reused++; return out }
    const units = costUnits(r.ref, sessions, r.flowReach);
    if (!units.length) return out;
    const f = t instanceof TickerView ? t.flowSize : NO_FLOW;
    record(units, ms - (snap.contexts.ms - c0), units.map(u => unitBars(u, t.dates.length, f)), 1);
    return out;
  };
  /* EXEC-MULTI-TIMEFRAME F3: each intraday frame the task holds as screen.ts reads it (ScreenFrame): a stock's view on
     the frame (kept in the request's LRU of views under timeframe + ticker), its series in the snapshot's series LRU
     under the frame's own data version (the file's sha256: never a daily entry, never pinned), IHSG's bars of the frame,
     the window start (UD176 A), evaluated at session E (the frame holds no bar after it) */
  const frameCalc = (tf: string, ticker: string): TickerView | undefined => {
    const fv = frames?.get(tf);
    if (!fv) return undefined;
    const k = `${tf}\u0000${ticker}`, c = calcs.get(k) ?? fv.view(ticker, snap.reuse);
    if (c) touch(k, c);
    return c;
  };
  /* EXEC-ALPHA-SMI-MTF (UD252): a series whose formula reads other timeframes (its reference names them through an
     indicator's parameters) is computed on a Calc that holds them (core Calc withFrames): the snapshot's daily view and
     the frames this task loaded (definitionTimeframes), each as its own dates and bars; its cache key holds the data
     version of every timeframe it reads, so it is never another data's entry, and it is never pinned (snapshot.ts) */
  const readTfs = new WeakMap<ResolvedSeries, string[]>();
  const tfsOf = (r: ResolvedSeries): string[] => { let v = readTfs.get(r); if (!v) readTfs.set(r, v = [...new Set(indicatorTimeframes(r.ref, '').map(x => x.timeframe))].sort()); return v };
  /* the data versions such a series is computed on: its own and every timeframe it reads. The series is looked up AND
     stored under them (series() keys its entry by its context's versions), so a republished frame is another entry
     (ERRORS M749, rc1215 A3-01: the lookup key alone held them, the entry was stored without them) */
  const mtfVersions = (dv: DataVersions, r: ResolvedSeries): DataVersions => ({ ...dv, price_data: `${dv.price_data}|${tfsOf(r).map(tf =>
    `${tf}:${tf === DAILY ? snap.dv.price_data : frames?.get(tf)?.dv.price_data ?? '-'}`).join(',')}` });
  /* where the intraday data such a series reads starts for one stock: the latest window start of the frames it reads
     (each holds a stock's newest window_bars, UD176 A), so a test whose window reaches before it carries the window
     remark (condition.ts cellOf; UD260 A, the user 2026-12-15: a daily screen reading 5m through I67 counted only what
     the frame holds, without a remark) */
  const mtfWindowStart = (r: ResolvedSeries, ticker: string): string | undefined => {
    let ws: string | undefined;
    for (const tf of tfsOf(r)) {
      if (tf === DAILY) continue;
      const w = frames?.get(tf)?.windowStart(ticker);
      if (w !== undefined && (ws === undefined || w > ws)) ws = w;
    }
    return ws;
  };
  const mtfSeries = (ctx: SeriesContext, dv: DataVersions, r: ResolvedSeries, t: TickerBars, lru: string, base: string) => {
    const versions = mtfVersions(dv, r);
    const out = seriesOn({ ...ctx, versions }, seriesKey(versions, r), r, t, lru, base), ws = mtfWindowStart(r, t.ticker);
    return ws === undefined ? out : { ...out, windowStart: ws };
  };
  /* the session ends are the latest close of a session over the market's bars of the base timeframe (IHSG's frame)
     and the stock's own, as the Backtest's (engine.ts frameSet with the run's IHSG; timekey.ts sessionEnds): a stock
     without its last bars of a session does not make a higher bar known before the market's session ends (ERRORS
     M731, rc1215 A4-01: the market was left out here) */
  const marketDates = (base: string): readonly string[] => base === DAILY ? [] : frames?.get(base)?.index?.dates ?? [];
  const withFrames = (t: TickerBars, base: string): TickerCalc => {
    const read = frameSet(base, t.dates, marketDates(base), tf => {
      const v = tf === DAILY ? calc(t.ticker) : frameCalc(tf, t.ticker);
      return v && v.dates.length ? { keys: v.dates, calc: new Calc(v.bars, undefined, { dates: v.dates }) } : null;
    });
    return { ...t, calc: new Calc(t.bars, undefined, { dates: t.dates, readFrames: read }) };
  };
  const screenFrames = new Map<string, ScreenFrame>();
  const frame = (tf: string): ScreenFrame | undefined => {
    const known = screenFrames.get(tf);
    if (known) return known;
    const fv = frames?.get(tf);
    if (!fv) return undefined;
    const ctx: SeriesContext = { versions: fv.dv, tailLength: snap.desc.tailLength, cache: snap.cache };
    const fkeys = new WeakMap<ResolvedSeries, string>();
    const fkeyOf = (r: ResolvedSeries): string => { let k = fkeys.get(r); if (k === undefined) fkeys.set(r, k = seriesKey(fv.dv, r)); return k };
    const f: ScreenFrame = {
      timeframe: tf, evaluationDate: snap.desc.data.evaluation_date, avgBars: fv.avgBars,
      bars: ticker => frameCalc(tf, ticker),
      series: (r, t) => tfsOf(r).length ? mtfSeries(ctx, fv.dv, r, t, `${tf}\u0000${t.ticker}`, tf) : seriesOn(ctx, fkeyOf(r), r, t, `${tf}\u0000${t.ticker}`),
      windowStart: ticker => fv.windowStart(ticker),
      predictMs: (r, bars) => predictMs(threadTracker, r, bars, sessions),
      ...(fv.index ? { index: fv.index } : {}),
    };
    screenFrames.set(tf, f);
    return f;
  };
  const screen: ScreenEnv = {
    capBudgetMs: env.capBudgetMs, index: snap.ihsg, withinMax: env.withinMax, catalog: METRICS_CATALOG, flow,
    evaluationDate: snap.desc.data.evaluation_date, rows: snap.desc.rows, ihsgCalendar: snap.ihsgCalendar,
    bars: ticker => calc(ticker),
    series: (r: ResolvedSeries, t: TickerBars) => tfsOf(r).length ? mtfSeries(sctx, snap.dv, r, t, t.ticker, DAILY) : seriesOn(sctx, keyOf(r), r, t, t.ticker),
    frame,
    // EXEC-PRICE-DISTORTION D-5: the ticker's actions in the broker window whose lots are not on one basis (snapshot.ts)
    flowBasisDates: ticker => snap.desc.flowBasis?.[ticker] ?? [],
    isPrewarmed: r => snap.pinned.has(keyOf(r)),
    predictMs: (r, bars) => predictMs(threadTracker, r, bars, sessions, avgRows),
    xsectionValues: need => snap.crossSection(need),
    cacheHits: () => measured.pinned_hits + measured.lru_hits,
    cancelled,
  };
  return { env: screen, measured, calc, frameCalc };
}
/** The thread's own cost model orders S3 only (the budget was checked on the main thread with the measured one). */
const threadTracker = newCostTracker();

export interface RunTask {
  kind: 'run' | 'counts';
  sid: string; definition: Definition; hash: string; options: RunOptionsN;
  queue_ms: number; s0_ms: number;
  /** the answer's blocks, from the main thread (published_at advances without a new snapshot, 6d.2) */
  versions: Omit<Versions, 'definition_hash'>; data: Omit<DataStatus, 'refresh'>;
  /** EXEC-MULTI-TIMEFRAME F3: the intraday frames the screen reads, timeframe -> frames.ts frameKey (held while it runs) */
  frames?: Record<string, string>;
}
/** POST /v1/counts as one job: each definition's match and near counts (8.6), one after the other on one thread
    (frames: every intraday frame any of them reads). */
export interface CountsTask { kind: 'counts_list'; sid: string; items: { item_id: string; definition: Definition; hash: string }[]; frames?: Record<string, string> }
export type CountsEntryOut = { item_id: string; match_count: number; near_count: number; busy_ms: number } | { item_id: string; error: { code: string; field?: string; message?: string; details?: Record<string, unknown> } };
/** The counts answer's entries, one per requested definition in request order (contract.ts CountsEntry[]): its cached
    counts or its refusal (`settled[k]`, null while it waits for the thread), else the thread's answer for its item_id
    (item ids are unique, countsEnvelope); an item the thread did not answer becomes that entry's error, as an
    unexpected failure of the thread is (errors.ts toApiError: INTERNAL_ERROR, the detail in the log), never a null
    entry the contract does not allow. `missing` names those items for the log. */
export function countsAnswer(defs: readonly { item_id: string }[], settled: readonly (CountsEntryOut | null)[], computed: readonly CountsEntryOut[]): { counts: CountsEntry[]; missing: string[] } {
  const by = new Map(computed.map(g => [g.item_id, g])), missing: string[] = [];
  const counts = defs.map((d, k): CountsEntry => {
    const x = settled[k] ?? by.get(d.item_id);
    if (!x) { missing.push(d.item_id); return { item_id: d.item_id, error: toApiError(new Error('counts: the thread answered no entry for this item')).error } }
    return 'error' in x ? { item_id: x.item_id, error: x.error } : { item_id: x.item_id, match_count: x.match_count, near_count: x.near_count };
  });
  return { counts, missing };
}
export interface RunLog { stages: { name: string; in: number; out: number; ms: number }[]; conditions: { id: string; source: string; evaluated: number; exhaustive: boolean }[]; pruned: number; pinned_hits: number; lru_hits: number; computed: number; reused: number }
export interface RunOutcome {
  kind: 'run' | 'counts';
  gzip: Uint8Array | null; etag: string | null; json_bytes: number;
  match_count: number; near_count: number; busy_ms: number;
  log: RunLog;
  observe: Observation[];
}

/** One screen (or one definition's counts) on a snapshot, through core runScreen; `cancelled` is checked between
    tickers (plan.ts). The plan is always asked for (it names the stages and survivors the log explains) and left out of
    the answer unless options.explain. */
export function runTask(task: RunTask, snap: ThreadSnapshot, env: ThreadEnv, cancelled: () => boolean, frames?: ReadonlyMap<string, FrameView>): RunOutcome {
  const t0 = performance.now();
  const s = screenEnv(snap, env, cancelled, CALC_KEEP, frames);
  const r = runScreen(task.definition, s.env, { exhaustive: task.options.exhaustive, explain: true });
  const busy = () => Math.round(performance.now() - t0);
  const log: RunLog = {
    stages: (r.plan?.stages ?? []).map(x => ({ name: x.name, in: x.in, out: x.out, ms: Math.round(x.ms) })), pruned: r.plan?.pruned ?? 0,
    conditions: r.conditions.map(c => ({ id: c.id, source: c.source, evaluated: c.evaluated, exhaustive: c.exhaustive })),
    pinned_hits: s.measured.pinned_hits, lru_hits: s.measured.lru_hits, computed: s.measured.computed, reused: s.measured.reused,
  };
  const observe = [...s.measured.observe.values()];
  if (task.kind === 'counts') return { kind: 'counts', gzip: null, etag: null, json_bytes: 0, match_count: r.match_count, near_count: r.near_count, busy_ms: busy(), log, observe };
  // the answer (8.5): schema_version, versions and data open it (edge-bff reads them from the gzip head)
  const answer: RunResponse = {
    schema_version: 1,
    versions: { ...task.versions, definition_hash: task.hash } as Versions,
    data: task.data as DataStatus,
    mode: r.mode, universe: r.universe as UniverseCounts, conditions: r.conditions, need: r.need, match_count: r.match_count, near_count: r.near_count,
    rows: r.rows, warnings: r.warnings,
    timings_ms: { queue: Math.round(task.queue_ms), s0: Math.round(r.timings.s0), s1: Math.round(r.timings.s1), s2: Math.round(r.timings.s2), s3: Math.round(r.timings.s3), s4: Math.round(r.timings.s4), total: 0 },
  };
  if (task.options.explain && r.plan) answer.plan = r.plan;
  answer.timings_ms.total = Math.round(task.queue_ms + task.s0_ms + performance.now() - t0);
  return { kind: 'run', ...pack(answer, env.maxResponseBytes), match_count: r.match_count, near_count: r.near_count, busy_ms: busy(), log, observe };
}

/** An answer's JSON as gzip with its ETag (sha256 of the JSON bytes), or LIMIT_EXCEEDED max_response_bytes. */
export function pack(answer: unknown, maxBytes: number): { gzip: Uint8Array; etag: string; json_bytes: number } {
  const json = Buffer.from(JSON.stringify(answer));
  if (json.byteLength > maxBytes)
    throw refuse('LIMIT_EXCEEDED', `The answer would have ${json.byteLength} bytes of JSON; the limit is ${maxBytes}. Narrow the universe (price, ADV20, sectors) or add a condition so fewer tickers match or come near.`, undefined, { limit: 'max_response_bytes', allowed: maxBytes, needed: json.byteLength });
  const packed = zlib.gzipSync(json, { level: 6 }), gzip = new Uint8Array(packed.byteLength);
  gzip.set(packed);
  return { gzip, etag: `"${crypto.createHash('sha256').update(json).digest('hex')}"`, json_bytes: json.byteLength };
}

/** A run stopped by its cancel flag (plan.ts PlanCancelledError; the caller left, or the deadline passed). */
export const isCancelled = (e: unknown): boolean => (e as Error)?.name === 'PlanCancelledError' || (e as Error)?.name === 'CancelledRun';
export class CancelledRun extends Error { constructor() { super('cancelled'); this.name = 'CancelledRun' } }

/** Every metric reference a definition reads (the presets' references; used where binding is not possible). */
export function definitionRefs(d: Definition | undefined): MetricRef[] {
  const out: MetricRef[] = [];
  const add = (s: unknown) => { if (obj(s) && typeof s.kind === 'string') out.push(s as unknown as MetricRef) };
  for (const c of d?.conditions ?? []) {
    let t = c?.test as unknown as Record<string, any> | undefined;
    if (t?.kind === 'window') t = t.test;                     // operators 5, 9, 10: the inner comparison's references
    if (!t) continue;
    if (t.kind === 'value') add(t.metric);
    else if (t.kind === 'state') { add(t.lhs); add(t.rhs); add(t.pattern) }
    else if (t.kind === 'event') { add(t.signal?.lhs); add(t.signal?.rhs); add(t.signal?.pattern) }
  }
  for (const t of d?.universe?.metric_filters ?? []) add(t?.metric);
  return out;
}
export type { UniverseDef };
