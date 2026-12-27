/* The Terminal's 48 flow indicators as Screener series (EXEC-SCREENER-FLOW-CANDLES P5a; the contract is
   verification/screener/P5_FLOW.md sections 1 and 2; decisions in EXEC.md: G1 the registry's Regular board, G2 the
   stock's own price bars, K1 the 60-session broker window, K7 "=" and "!=" only on D, F and B outputs).

   One formula source: every value is apps/edge-bff/terminal/src/calc/flow.ts computeFlow(id, ctx, params) called as the
   Terminal calls it, on a FlowRows built by flowRows-equivalent code (brokerFlowRows) from the broker rows the worker
   holds (P4: ThreadSnapshot.brokerRows), so a value equals the Terminal's for the same rows. Nothing here computes a
   flow figure itself.
   - Sessions (G2): the candles are the stock's own price bars whose dates fall inside the loaded broker window; each
     broker row goes to its candle by date, a row on a date without a price bar is not counted (as the Terminal's
     flowRows). The P4 files code investor types Domestic=0, Foreign=1 and boards Regular, Nego, Tunai; flow.ts reads
     INVESTORS Foreign=0, Domestic=1 and BOARDS Regular, Nego, Cash: the codes are converted by name through flow.ts's own
     investorIndex and boardIndex (Tunai = Cash).
   - Context: close and volume of the same bars, dates the bars' dates, the broker classification of the reference file
     `brokers` (IDX_Broker_Profile, the file the Terminal reads; FL34), insider none (FL31 needs data the Screener does
     not hold: REQUIRES_DATA).
   - Parameters (resolveFlowParams): the registry's (flowRegistry.json through the generated screener-registry.json
     `flows`), each checked against its kind, range and options; a parameter left out takes flowDefaults' value, except a
     built-in percentile baseline (FL08, FL09, FL21, FL37, FL47) that does not fit the loaded window: it is capped to the
     window less the indicator's own window (K1, derived from the depth, never listed); the kinds that only draw
     (levels, button, fixed) and a select or switch the generator finds changes no value (display_only, the Terminal's
     "Plot") are refused, and computeFlow takes their default.
   - Output: one series the registry names and computeFlow gives at these parameters (a sided indicator draws its sell
     line only with side sell or both; FL23 draws one line per broker: `lines` reads the line of the one broker named,
     `total` needs total true).
   - Depth (K1): the sessions an indicator reads back at its parameters, derived by running computeFlow on a synthetic
     context with broker data on every candle (flowDepth: the first candle with a value, plus one); the operators' N,
     length and within are added by their callers (transforms.ts, condition.ts), and the sum may not exceed the loaded
     window's sessions (LIMIT_EXCEEDED broker_depth).
   - Series: the output aligned to the stock's bars (null outside the window), so every operator applies to it as to an
     indicator; one computeFlow per (ticker, id, parameters) through the caller's memo (TickerFlow.memo, the thread's
     per-snapshot memo), the outputs of one call shared.
   P5b (P5_FLOW.md section 3): the Screener's versions (FL18-FL20, FL44, FL45 with the anchor N sessions back; FL23's
   Broker Inventory series a, b, c and the count of holders that moved), FL34's point-in-time guard and the Screener's
   own entries (fnet; ksei_net REQUIRES_DATA) are computed by flowscreener.ts on top of the same computeFlow (computeEntry
   dispatches on the entry's `compute`).
   Worker-side module (imports the Terminal's flow module); the page reads the entries from GET /catalog. */
import { boardIndex, computeFlow, flowDefaults, investorIndex } from '../../../terminal/src/calc/flow.ts';
import type { TradeFlow } from '../../../terminal/src/calc/flow.ts';
import { listProblem, unknownBroker, unknownBrokerText } from '../../../shared/broker-entries.ts';
import type { FlowContext, FlowOut, FlowRows, Num } from '../../../terminal/src/calc/flow.ts';
import { canonicalJson } from '../../../backtest/src/core/hash.ts';
import { isIsoDate } from '../../../backtest/src/core/signals.ts';
import type { FlowData, FlowParamValue, FlowRef, MetricRef } from './contract.ts';
import { FLOW_DATA_WORDS } from './contract.ts';
import { ScreenerError } from './errors.ts';
import { FLOW_REASONS } from './catalog.ts';
import { anchoredAt, anchoredLazy, computeEntry, terminalParams } from './flowscreener.ts';
import type { FlowCall } from './flowscreener.ts';
import { FLOW_READS, SCREENER_REGISTRY } from './registry.ts';
import { probeContext, probeLength } from './flowprobe.ts';
import type { FlowKindSpec, FlowRead, FlowRegistryEntry, FlowRegistryParam } from './registry.ts';
import kindsDoc from './flow-kinds.json' with { type: 'json' };
import type { ResolvedSeries, TickerBars, TickerCalc } from './metrics.ts';

/* ---- the entries ------------------------------------------------------------------------------------------------ */

export const FLOWS: readonly FlowRegistryEntry[] = SCREENER_REGISTRY.flows;
export const FLOW_BY_ID: Readonly<Record<string, FlowRegistryEntry>> = Object.fromEntries(FLOWS.map(f => [f.id, f]));
/** K1 (user 2026-11-07): the broker window the publisher writes (P4 BROKER_DAY_SESSIONS), the window a left-out
    baseline is capped to when the caller names no loaded window (flow-kinds.json window_sessions). */
export const FLOW_DESIGN_SESSIONS: number = (kindsDoc as { window_sessions: number }).window_sessions;

/** The loaded broker window a binding is checked against (the worker's data.broker_window and its reference file):
    its sessions and dates, whether every day of it is loaded, and whether the broker classification is published. */
export interface FlowBindContext {
  sessions: number; first: string | null; last: string | null; complete: boolean; classification: boolean;
  /** EXEC-TRADE-FLOW-IND: the publication carries the stocks' trade flow (the loaded window's sessions of it); an entry
      that needs it is METRIC_UNAVAILABLE without it, never a series of empty values */
  tradeFlow?: boolean;
  /** ERRORS M1403: the trade flow's own loaded sessions (its first, its last and how many); absent where the caller holds
      the whole history of both (the Backtest) */
  trade?: { sessions: number; first: string; last: string };
  /** EXEC-BACKTEST-REVAMP P3: the caller reads every candle of the ticker's whole broker history (the Backtest worker,
      per bar): an entry kept on the last date only (current_only, FL34's guard on today's classification) keeps every
      date, because the Backtest uses today's classification on every date (user decision 5, 2026-11-15). The Screener
      never sets it. */
  allDates?: boolean;
  /** ERRORS M757 (A2-02): the published broker list's codes (terminal-api /reference/brokers), when the caller has it: a
      list naming a broker outside it is refused, as the Backtest refuses it, instead of reading no rows (a value 0) */
  brokers?: readonly string[];
}

/** The flow entry of a reference, or INVALID_CONDITION with the 48 ids. */
export function flowEntry(id: unknown, field: string): FlowRegistryEntry {
  const e = typeof id === 'string' && Object.prototype.hasOwnProperty.call(FLOW_BY_ID, id) ? FLOW_BY_ID[id] : undefined;
  if (!e) throw new ScreenerError('INVALID_CONDITION', `${field}: ${JSON.stringify(id)} is not a flow indicator; use one of ${FLOWS.map(f => f.id).join(', ')}.`, field, { allowed: FLOWS.map(f => f.id) });
  return e;
}
/** The value of a select option or multi option of the registry ([value, label] or value). */
const optionValue = (o: string | [string, string]): string => Array.isArray(o) ? o[0] : o;
/** An output's kind and unit at resolved parameters (flow-kinds.json through the entry: a letter, {kind, unit}, or by a
    select parameter's value, which may again follow another select parameter: FL23's value by series, then by unit). */
export function outputKind(e: FlowRegistryEntry, output: string, params: Record<string, FlowParamValue>): { kind: string; unit: string } {
  const o = e.outputs.find(x => x.key === output);
  let s: FlowKindSpec | undefined = o?.kind;
  while (s && typeof s === 'object' && 'by' in s) s = (s as Record<string, unknown>)[String(params[(s as { by: string }).by])] as FlowKindSpec | undefined;
  if (typeof s === 'string') return { kind: s, unit: e.unit };
  if (s && typeof s === 'object' && 'kind' in s) return { kind: String(s.kind), unit: String((s as { unit: string }).unit) };
  throw new RangeError(`flow: ${e.id}.${output} has no kind at ${JSON.stringify(params)}`);
}
/** The parameters a condition takes (the kinds that only draw are not among them). */
const conditionParams = (e: FlowRegistryEntry): FlowRegistryParam[] => e.params.filter(p => p.condition && p.default !== undefined);
/** A broker list given as the registry's own default token (FL23 'auto_c', FL34 'class:Institutional-heavy'): the
    Terminal resolves it from the rows or the classification (flow.ts resolveBrokers). */
const isToken = (v: unknown, p: FlowRegistryParam) => typeof v === 'string' && v === p.default;
const BROKER = /^[A-Z0-9]{1,6}$/;

/* ---- parameters ---------------------------------------------------------------------------------------------------- */

const range = (p: FlowRegistryParam, whole: boolean) => `${whole ? 'a whole number' : 'a number'}${p.min !== undefined && p.min !== null ? ` from ${p.min}` : ''}${p.max !== undefined && p.max !== null ? ` to ${p.max}` : ''}`;
/** One parameter's value checked against the registry (kind, range, options); the refusal names the field, the rule and
    a right and a wrong value (AGENTS.md "Gates and evidence"). */
function checkParam(e: FlowRegistryEntry, p: FlowRegistryParam, v: unknown, f: string): FlowParamValue {
  const bad = (rule: string, details?: Record<string, unknown>) => new ScreenerError('INVALID_CONDITION', `${f}: ${e.id} ${e.name} "${p.label}" ${rule}.`, f, details);
  switch (p.kind) {
    case 'int': case 'num': {
      const whole = p.kind === 'int';
      if (typeof v !== 'number' || !Number.isFinite(v)) throw bad(`must be ${range(p, whole)} (right: ${p.default}; wrong: "${p.default}")`);
      const lo = p.min ?? undefined, hi = p.max ?? undefined;
      if ((whole && !Number.isInteger(v)) || (lo !== undefined && v < lo) || (hi !== undefined && v > hi))
        throw new ScreenerError('PARAM_OUT_OF_RANGE', `${f}: ${e.id} ${e.name} "${p.label}" must be ${range(p, whole)} (right: ${p.default}; wrong: ${hi !== undefined ? hi + 1 : (lo ?? 0) - 1}).`, f,
          { field: f, ...(lo !== undefined ? { min: lo } : {}), ...(hi !== undefined ? { max: hi } : {}), integer: whole });
      return v;
    }
    case 'bool':
      if (typeof v !== 'boolean') throw bad('must be true or false', { allowed: [true, false] });
      return v;
    case 'select': {
      const allowed = (p.options || []).map(optionValue);
      if (typeof v !== 'string' || !allowed.includes(v)) throw bad(`must be one of ${allowed.join(', ')} (right: ${JSON.stringify(p.default)}; wrong: "other")`, { allowed });
      return v;
    }
    case 'multi': {
      const allowed = (p.options || []).map(optionValue);
      if (!Array.isArray(v) || !v.length || v.some(x => typeof x !== 'string' || !allowed.includes(x)) || new Set(v).size !== v.length)
        throw bad(`is a list of at least one of ${allowed.join(', ')}, each once (right: ${JSON.stringify(p.default)}; wrong: [] or ${JSON.stringify([allowed[0], allowed[0]])})`, { allowed });
      return [...v] as string[];
    }
    case 'date':
      if (v !== 'view' && !(typeof v === 'string' && isIsoDate(v)))
        throw bad('is "view" (the first session of the loaded broker window) or a date YYYY-MM-DD inside that window (right: "view"; wrong: "last week")', { allowed: ['view'] });
      return v as string;
    case 'brokers': {
      if (isToken(v, p)) return v as string;
      const lo = p.min ?? 0, hi = p.max ?? undefined;
      /* EXEC-FL-UPDATE (UD267 = A): a list the registry marks `typed` may give each broker its investor type or name a
         group (shared/broker-entries.ts); the rule, how to pass it and an example of each are in the refusal */
      if (p.typed) { const why = listProblem(v, c => BROKER.test(c)); if (why) throw bad(why) }   // M757 (A2-03): a string as a typed list's rule too
      if (p.typed && Array.isArray(v) && (v.length < lo || (hi !== undefined && v.length > hi)))
        throw bad(`is a list of ${lo && hi !== undefined ? `${lo} to ${hi} ` : hi !== undefined ? `at most ${hi} ` : lo ? `at least ${lo} ` : ''}brokers or groups (right: ["AK:F", "BK:D"]; wrong: ${JSON.stringify(Array.from({ length: (hi ?? 1) + 1 }, (_, k) => `B${k}:F`))})`);
      if (p.typed && Array.isArray(v)) { const why = listProblem(v, c => BROKER.test(c)); if (why) throw bad(why); return [...v] as string[] }
      if (!Array.isArray(v) || v.some(x => typeof x !== 'string' || !BROKER.test(x)) || new Set(v).size !== v.length || v.length < lo || (hi !== undefined && v.length > hi))
        throw bad(`is ${typeof p.default === 'string' ? `${JSON.stringify(p.default)} or ` : ''}a list of ${lo && hi !== undefined ? `${lo} to ${hi} ` : hi !== undefined ? `at most ${hi} ` : lo ? `at least ${lo} ` : ''}broker codes, each once (right: ["YP", "AK"]; wrong: ["yp", "YP", "YP"])`);
      return [...v] as string[];
    }
  }
  throw bad('only draws on the Terminal\'s chart (a reference line, a button or a fixed text); a condition does not take it');
}
/** The Terminal's "nothing chosen" rules (flowIndicators.ts emptyChoice, ratioRefusal): a scope of selected brokers
    with no broker named has no line, so it is refused naming the field; P5b: so are FL23's holders "Selected brokers"
    with none named (its other holders do not read the list). */
function emptyChoice(e: FlowRegistryEntry, params: Record<string, FlowParamValue>, field: string): void {
  for (const pre of ['', 'num_', 'den_']) {
    const brokers = params[`${pre}brokers`], scope = params[`${pre}scope`] ?? params[`${pre}holders`];
    if (Array.isArray(brokers) && !brokers.length && (scope === undefined || scope === 'selected') && e.params.some(p => p.key === `${pre}brokers`))
      throw new ScreenerError('INVALID_CONDITION', `${field}.params.${pre}brokers: ${e.id} ${e.name} reads the selected brokers, and none is named: name at least one broker, or choose another ${params[`${pre}holders`] !== undefined ? 'holders setting' : 'broker scope'} (right: ["YP"]; wrong: []).`, `${field}.params.${pre}brokers`);
  }
}

/** The parameters of a flow reference, checked and complete (normalized: every condition parameter stated, so a request
    that leaves a default out hashes as one that states it). A parameter left out takes the registry default (flow.ts
    flowDefaults; a screener parameter its own default, P5b), except its baseline when the indicator at its default would read more sessions than `sessions` (the
    loaded window, FLOW_DESIGN_SESSIONS without one): it is lowered by the excess, never below its minimum (K1: "60
    dikurangi jendela"). An unknown key, a kind that only draws, or a value outside its rule is refused. */
export function resolveFlowParams(e: FlowRegistryEntry, given: unknown, field: string, sessions = FLOW_DESIGN_SESSIONS, output?: string): Record<string, FlowParamValue> {
  if (given !== undefined && (!given || typeof given !== 'object' || Array.isArray(given))) throw new ScreenerError('INVALID_CONDITION', `${field}.params must be an object of the indicator's parameters.`, `${field}.params`);
  const g = (given || {}) as Record<string, unknown>, specs = conditionParams(e), keys = specs.map(p => p.key);
  for (const k of Object.keys(g)) {
    const p = e.params.find(x => x.key === k);
    if (p && !p.condition) throw new ScreenerError('INVALID_CONDITION', `${field}.params.${k}: "${p.label}" of ${e.id} ${e.name} ${p.display_only ? 'only changes how the Terminal draws the indicator (each of its options gives the same values)' : 'only draws on the Terminal\'s chart (a reference line, a button or a fixed text)'}; a condition does not take it, so remove it (the parameters a condition takes: ${keys.join(', ')}; right: ${keys.length ? `{"${keys[0]}": ${JSON.stringify(conditionParams(e)[0].default)}}` : '{}'}; wrong: {"${k}": ...}).`, `${field}.params.${k}`, { allowed: keys });
    if (!p) throw new ScreenerError('INVALID_CONDITION', `${field}.params.${k}: not a parameter of ${e.id} ${e.name}; use only ${keys.join(', ')}.`, `${field}.params.${k}`, { allowed: keys });
  }
  const defaults = flowDefaults(e.id), out: Record<string, FlowParamValue> = {};
  for (const p of specs) out[p.key] = checkParam(e, p, Object.prototype.hasOwnProperty.call(g, p.key) ? g[p.key] : p.screener ? structuredClone(p.default) : defaults[p.key], `${field}.params.${p.key}`);
  emptyChoice(e, out, field);
  // K1: a built-in baseline (FL57 calls it `lookback`) left out is capped to the window less the indicator's own window (derived, flowDepth), by
  // the output that reads the most: one number for the whole entry, the one its card shows (ERRORS M636, A3-8)
  const base = specs.find(p => (p.key === 'baseline' || p.key === 'lookback') && p.kind === 'int' && !p.screener);
  if (base && !Object.prototype.hasOwnProperty.call(g, base.key)) {
    const v = out[base.key] as number, d = Math.max(0, ...e.outputs.filter(o => !o.ref).map(o => indicatorDepth(e, o.key, out) ?? 0));
    if (d > sessions) out[base.key] = Math.min(v, Math.max(base.min ?? 1, v - (d - sessions)));
  }
  /* EXEC-FL-SD-REF: the Reference line's parameters are stated only while a line is chosen, each number only with its
     own choice (a condition without a line keeps the form, and the hashes, it had before the line reached the Screener),
     and a look-back left out is capped like the baseline, at its choice, to what the loaded window holds: in the
     Screener's 60 sessions a Standard deviation of a one-session series over 59, over the whole history (the Backtest)
     the registry's (UD282: 120). The page states the numbers of the chosen line (forms.ts flowRef), so a card computes
     the number it shows. */
  // (the test read, or the first one: a Sell line's test is capped on the Sell line)
  const test = e.outputs.find(o => o.ref && o.key === output) ?? e.outputs.find(o => o.ref), line = specs.find(p => p.key === 'ref');
  for (const p of specs) {
    const choice = p.when?.ref;
    if (!choice) continue;
    if (!choice.includes(String(out.ref))) { delete out[p.key]; continue }
    if (p.kind !== 'int' || !test || Object.prototype.hasOwnProperty.call(g, p.key)) continue;
    const d = indicatorDepth(e, test.key, out);
    if (d !== null && d > sessions) {
      const lowered = Math.max(p.min ?? 1, (out[p.key] as number) - (d - sessions));
      if (lowered < (out[p.key] as number)) out[p.key] = lowered;
    }
  }
  if (line && out.ref === line.default) delete out.ref;
  return out;
}
/** The parameters a catalog opens a flow entry with (the worker's catalog and the page fixture's): its defaults resolved
    at the loaded window and, EXEC-FL-SD-REF, each number of the Reference line at its own choice's (resolveFlowParams
    with that choice: capped as a condition with that line reads it), so a card on a reference condition opens at the
    number it computes. */
export function catalogParams(e: FlowRegistryEntry, sessions: number): Record<string, FlowParamValue> {
  const out = resolveFlowParams(e, undefined, 'catalog', sessions), line = e.params.find(p => p.key === 'ref' && p.condition);
  if (!line) return out;
  out.ref = line.default as FlowParamValue;
  for (const v of (line.options || []).map(optionValue).filter(x => x !== line.default)) {
    const at = resolveFlowParams(e, { ref: v }, 'catalog', sessions);
    for (const p of e.params) if (p.when?.ref?.includes(v) && p.key in at) out[p.key] = at[p.key];
  }
  return out;
}
/** EXEC-FL-SD-REF: the sessions each choice of the Reference line reads at the catalog's numbers for it (the depth of the
    entry's first reference test, indicatorDepth; null where the probe gives it no value): the page offers a reference
    condition only where it fits the loaded window, and its hint counts from it. null without a Reference line. */
export function refDepths(e: FlowRegistryEntry, sessions: number): Record<string, number | null> | null {
  const test = e.outputs.find(o => o.ref), line = e.params.find(p => p.key === 'ref' && p.condition);
  if (!test || !line) return null;
  return Object.fromEntries((line.options || []).map(optionValue).filter(v => v !== line.default)
    .map(v => [v, indicatorDepth(e, test.key, resolveFlowParams(e, { ref: v }, 'catalog', sessions))]));
}
/** The catalog's word for outputDepths' answer, beside `depth` in an entry's `flow` part (screener-worker catalog.ts writes it, the page's entries.ts reads
    it). Here and not in contract.ts: the chart pattern engine's identity reads that file, and a change there makes every stored pattern scan stale. */
export interface OutputDepth { output_depth?: Record<string, number> }
/** The outputs that read another number of sessions than the entry's own output at the catalog's numbers (FL54: an average of 55 beside a z-score of
    60), so the page judges each output by its own (ERRORS M1493). null where every output reads the same. */
export function outputDepths(e: FlowRegistryEntry, sessions: number): Record<string, number> | null {
  const at = catalogParams(e, sessions), own = indicatorDepth(e, e.default_output, at), out: Record<string, number> = {};
  for (const o of e.outputs) if (!o.ref) { const d = indicatorDepth(e, o.key, at); if (d !== null && d !== own) out[o.key] = d }
  return Object.keys(out).length ? out : null;
}

/* ---- outputs -------------------------------------------------------------------------------------------------------- */

const EMPTY_ROWS = (N: number): FlowRows => ({ n: 0, N, t: new Int32Array(0), b: new Uint16Array(0), inv: new Uint8Array(0), brd: new Uint8Array(0),
  bv: new Float64Array(0), sv: new Float64Array(0), bl: new Float64Array(0), sl: new Float64Array(0), bf: new Float64Array(0), sf: new Float64Array(0),
  brokers: [], has: new Uint8Array(N) });
const outputMemo = new Map<string, string[]>();
/** The output keys computeFlow gives at these parameters (computed once on an empty context, as the Terminal's
    flowIndicators.ts probes an indicator): a sided indicator's lines follow its side. A screener version or entry (P5b)
    gives every output it names. */
export function producedOutputs(id: string, params: Record<string, FlowParamValue>): string[] {
  const e = FLOW_BY_ID[id];
  if (e && e.compute !== 'terminal') return e.outputs.map(o => o.key);
  const key = canonicalJson([id, params]);
  let keys = outputMemo.get(key);
  if (!keys) {
    const ones = [1];
    keys = Object.keys(computeFlow(id, { rows: EMPTY_ROWS(1), dates: ['2000-01-03'], close: ones, volume: ones, insider: [], classification: {} }, params));
    if (outputMemo.size > 4096) outputMemo.clear();
    outputMemo.set(key, keys);
  }
  return keys;
}
/** The series key of the output in computeFlow's answer, or the refusal naming the field: an output the entry does
    not name; a sided line the side does not draw; `total` without total. */
export function seriesKeyOf(e: FlowRegistryEntry, output: string, params: Record<string, FlowParamValue>, field: string): string {
  if (!e.outputs.some(o => o.key === output))
    throw new ScreenerError('INVALID_CONDITION', `${field}.output: ${JSON.stringify(output)} is not an output of ${e.id} ${e.name}; use one of ${e.outputs.map(o => o.key).join(', ')}.`, `${field}.output`, { allowed: e.outputs.map(o => o.key) });
  const produced = producedOutputs(e.id, params);
  // EXEC-FL-SD-REF: a reference test is given only while the Reference line names a line (a band for `out`)
  const rt = e.outputs.find(o => o.key === output)?.ref, line = e.params.find(p => p.key === 'ref');
  if (!produced.includes(output) && rt && line) {
    if (!produced.includes(rt.of)) seriesKeyOf(e, rt.of, params, field);   // its series is not drawn at all (a side): that refusal
    const now = params.ref ?? line.default, all = (line.options || []).map(optionValue).filter(v => v !== line.default);
    const ok = rt.test === 'out' ? all.filter(v => (line.bands || []).includes(v)) : all, f = `${field}.params.ref`;
    throw new ScreenerError('INVALID_CONDITION', `${f}: ${e.id} ${e.name} gives no ${output} series while its Reference line is ${JSON.stringify(now)}: set params.ref to ${ok.map(v => JSON.stringify(v)).join(' or ')} (right: ${JSON.stringify(ok[0])}; wrong: ${JSON.stringify(now)}).`, f, { allowed: ok });
  }
  if (!produced.includes(output)) {
    const side = e.params.find(p => p.key === 'side'), total = e.params.find(p => p.key === 'total' && p.kind === 'bool');
    const how = side && (output === 'buy' || output === 'sell') ? `set params.side to ${output} or both (it is ${JSON.stringify(params.side)}), or read output ${produced[0]}`
      : total && output === 'total' ? 'set params.total to true' : `read one of ${produced.join(', ')}`;
    const f = side ? `${field}.params.side` : total ? `${field}.params.total` : `${field}.output`;
    throw new ScreenerError('INVALID_CONDITION', `${f}: ${e.id} ${e.name} gives no ${output} series at these parameters: ${how} (right: output ${produced[0]}; wrong: output ${output}).`, f, { allowed: produced });
  }
  return output;
}

/* ---- depth (K1) ------------------------------------------------------------------------------------------------------ */

/* ---- computing an entry (P5b): flowscreener.ts computeEntry, the one function the registry's probes run too --------- */

export { computeEntry };
const depthMemo = new Map<string, number | null>();
/** The sessions the indicator reads back at these parameters (K1): on the probe context with broker data on every
    candle, the first candle of the output with a value, plus one (each(R, W, ...) gives W; a percentile over a
    baseline of a W-session series W + baseline; an anchored line 1, its anchor being the first candle). The probe is
    as long as any sum of the indicator's session parameters can reach. null when the output has no value on the probe
    at all (its emptiness is not a matter of history, e.g. a net of every broker over both investor types). An anchor
    date is probed at the first candle (its place in the window is checked by the caller). P5b: a screener version is
    probed the same way through computeEntry (the anchor N sessions back reads N + 1 sessions, FL23's lookback L). */
export function indicatorDepth(e: FlowRegistryEntry, output: string, params: Record<string, FlowParamValue>): number | null {
  if (e.compute === 'none') return null;                       // never computed (its data is not published)
  const p: Record<string, FlowParamValue> = { ...params };
  for (const q of e.params) if (q.kind === 'date' && typeof p[q.key] === 'string') p[q.key] = 'view';
  const key = canonicalJson([e.id, output, p]);
  const hit = depthMemo.get(key);
  if (hit !== undefined) return hit;
  const c = probeContext(probeLength(e.params, p)), s = computeEntry(e, c, p)[output];
  let first = -1;
  if (s) for (let t = 0; t < s.length; t++) if (typeof s[t] === 'number' && Number.isFinite(s[t] as number)) { first = t; break }
  const depth = first < 0 ? null : first + 1;
  if (depthMemo.size > 4096) depthMemo.clear();
  depthMemo.set(key, depth);
  return depth;
}
/** The refusal of a flow condition that reads more sessions than the loaded window holds (K1; OPERATORS.md section 5
    "Flow window beyond the broker data": the message names the indicator's sessions, the operators' and the window). */
export function depthRefusal(field: string, what: string, own: number, extra: number, sessions: number, words = FLOW_DATA_WORDS.broker): ScreenerError {
  const total = own + extra;
  return new ScreenerError('LIMIT_EXCEEDED', `${field}: ${what} reads ${own} session${own === 1 ? '' : 's'} of ${words}${extra ? ` and its operators ${extra} more, ${total} in all` : ''}; the Screener holds the last ${sessions} sessions of ${words}, so a flow condition may read at most ${sessions} (the indicator's own window plus the operator's N, length or within). Use a shorter window or N (right: Top Brokers · % window 10 with a percentile over 40 = 50 sessions; wrong: a percentile over 55 = 65).`,
    field, { limit: 'broker_depth', allowed: sessions, needed: total });
}

/* ---- the broker rows -> FlowRows (G2) ------------------------------------------------------------------------------- */

/** One ticker's broker rows as the worker's store gives them (P4: ThreadSnapshot.brokerRows, broker.ts BrokerRows):
    D indexes dates, B brokers, I investor_types (Domestic, Foreign), M boards (Regular, Nego, Tunai); a null bf or sf
    is NaN; ordered by date, then the file's order. */
export interface BrokerRowsLike {
  rows: number; dates: readonly string[]; brokers: readonly string[]; investor_types: readonly string[]; boards: readonly string[];
  D: ArrayLike<number>; B: ArrayLike<number>; I: ArrayLike<number>; M: ArrayLike<number>;
  BV: ArrayLike<number>; SV: ArrayLike<number>; BL: ArrayLike<number>; SL: ArrayLike<number>; BF: ArrayLike<number>; SF: ArrayLike<number>;
}
/** flow.ts flowRows on the store's columns, value for value (tests/core/flow.test.ts holds the two equal): the rows whose
    date is a candle, in their order; brokers the sorted codes of those rows; investor type and board by name through
    flow.ts investorIndex and boardIndex (Domestic -> 1, Foreign -> 0; Tunai -> Cash 2); values `|| 0`; a missing
    transaction count NaN; has[t] = 1 on a candle with a row. */
export function brokerFlowRows(v: BrokerRowsLike, candles: readonly string[]): FlowRows {
  const at = new Map(candles.map((d, k) => [d, k]));
  const day = Int32Array.from(v.dates, d => at.get(d) ?? -1), used = new Uint8Array(v.brokers.length);
  let n = 0;
  for (let k = 0; k < v.rows; k++) if (day[v.D[k]] >= 0) { n++; used[v.B[k]] = 1 }
  const brokers = [...new Set(v.brokers.filter((_, j) => used[j]))].sort();
  const id = new Map(brokers.map((c, j) => [c, j])), map = Int32Array.from(v.brokers, c => id.get(c) ?? -1);
  const inv = Uint8Array.from(v.investor_types, x => investorIndex(x)), brd = Uint8Array.from(v.boards, x => boardIndex(x));
  const N = candles.length;
  const R: FlowRows = { n, N, t: new Int32Array(n), b: new Uint16Array(n), inv: new Uint8Array(n), brd: new Uint8Array(n),
    bv: new Float64Array(n), sv: new Float64Array(n), bl: new Float64Array(n), sl: new Float64Array(n), bf: new Float64Array(n), sf: new Float64Array(n),
    brokers, has: new Uint8Array(N) };
  let j = 0;
  for (let k = 0; k < v.rows; k++) {
    const t = day[v.D[k]];
    if (t < 0) continue;
    R.t[j] = t; R.b[j] = map[v.B[k]]; R.inv[j] = inv[v.I[k]]; R.brd[j] = brd[v.M[k]];
    R.bv[j] = v.BV[k] || 0; R.sv[j] = v.SV[k] || 0; R.bl[j] = v.BL[k] || 0; R.sl[j] = v.SL[k] || 0;
    R.bf[j] = v.BF[k]; R.sf[j] = v.SF[k];
    R.has[t] = 1; j++;
  }
  return R;
}

/** A ticker's broker data as the series path reads it (metrics.ts TickerBars.flow; the worker's TickerView): the loaded
    window's first and last date, the ticker's rows in it, the broker classification, and the memo of computeFlow
    answers (the thread's, per snapshot) so one call per (ticker, id, parameters) serves every output and request. */
/** EXEC-TRADE-FLOW-IND: one ticker's trade flow as a caller's store gives it: one entry per session in date order, the
    aggressive buys' and sells' Rupiah, lots and trades (a count the source lacks NaN). */
export interface TradeDaysLike {
  dates: readonly string[];
  bv: ArrayLike<number>; sv: ArrayLike<number>; bl: ArrayLike<number>; sl: ArrayLike<number>; bf: ArrayLike<number>; sf: ArrayLike<number>;
}
/** flow.ts tradeFlow on a store's columns: the sessions that are candles, each on its candle (a session that is no candle
    is left out, never moved); has[t] = 1 on a candle with a session. */
export function tradeOnCandles(v: TradeDaysLike, candles: readonly string[]): TradeFlow {
  const N = candles.length, at = new Map(candles.map((d, k) => [d, k]));
  const T: TradeFlow = { has: new Uint8Array(N), bv: new Float64Array(N), sv: new Float64Array(N), bl: new Float64Array(N), sl: new Float64Array(N), bf: new Float64Array(N), sf: new Float64Array(N) };
  for (let k = 0; k < v.dates.length; k++) {
    const t = at.get(v.dates[k]); if (t === undefined) continue;
    T.has[t] = 1; T.bv[t] += v.bv[k] || 0; T.sv[t] += v.sv[k] || 0; T.bl[t] += v.bl[k] || 0; T.sl[t] += v.sl[k] || 0; T.bf[t] += v.bf[k]; T.sf[t] += v.sf[k];
  }
  return T;
}
export interface TickerFlow {
  first: string | null; last: string | null;
  rows(): BrokerRowsLike | undefined;
  /** EXEC-TRADE-FLOW-IND: the ticker's trade flow sessions (undefined: none loaded or none published for it); read only
      when the window's context is built */
  trade?(): TradeDaysLike | undefined;
  /** the trade flow's own loaded window (its first and last session); absent: the broker window's */
  tradeWindow?: { first: string; last: string };
  classification: Readonly<Record<string, string>>;
  memo?: { get(key: string): FlowOut | undefined; set(key: string, v: FlowOut): void };
  /** the caller's meter (the worker's cost model, QA unit B, QA4): the window's context is built through it, once per
      view, so its time is the context's own and not the flow series' that happens to build it first */
  meter?: { context<T>(build: () => T): T };
  /** EXEC-ALERT-LINE-GAP decision 6: a value series reads, on every bar from its first value, the latest value published
      up to it (the alert worker's readings, CalcMeta.carryFlow): on the bars after the window (the live bar) and on a
      candle inside it whose value is empty (ERRORS T-07; check round r2 P-01: carried here, at the Flow series, so a
      transform over it and the price, such as gap, reads the day's price against the line, not the day before's result).
      The Screener and the Backtest never set it: a candle reads its own value there. */
  carry?: boolean;
}
/** The candles of a ticker inside the window: bars [lo, lo + N) (found by date, cheap), and the FlowContext on them
    (built on the first computeFlow the memo does not answer). */
interface Frame { lo: number; N: number; ctx?: FlowContext }
const frames = new WeakMap<object, Partial<Record<FlowData, Frame>>>();
/** The dataset a flow entry reads: its own `needs`, else the broker rows. */
export const dataOf = (e: Pick<FlowRegistryEntry, 'needs'>): FlowData => e.needs ?? 'broker';
/** The sessions of a dataset the caller holds. */
export const heldSessions = (w: FlowBindContext, d: FlowData): number => d === 'trade_flow' && w.trade ? w.trade.sessions : w.sessions;
/** The candles of a ticker inside a dataset's own window (ERRORS M1403: the trade flow may end before the broker data, or
    after it; cut to the broker window its values missed sessions it holds). */
function windowOf(t: TickerBars, data: FlowData = 'broker'): Frame {
  const f = t.flow;
  if (!f) throw new RangeError(`flow: ${t.ticker} has no broker rows on this view (TickerBars.flow); a flow series is computed on the worker's snapshot`);
  let of = frames.get(f);
  if (!of) frames.set(f, of = {});
  let fr = of[data];
  if (fr) return fr;
  const { first, last } = data === 'trade_flow' && f.tradeWindow ? f.tradeWindow : f;
  // the bars from the first on or after the window's first date to the last on or before its last date
  const D = t.dates, bound = (x: string, upper: boolean) => { let a = 0, b = D.length; while (a < b) { const h = (a + b) >>> 1; if (upper ? D[h] <= x : D[h] < x) a = h + 1; else b = h } return a };
  const open = first === null || last === null, lo = open ? 0 : bound(first!, false), hi = open ? 0 : bound(last!, true);
  fr = { lo, N: Math.max(0, hi - lo) };
  of[data] = fr;
  return fr;
}
function contextOf(t: TickerBars, data: FlowData = 'broker'): FlowContext {
  const fr = windowOf(t, data);
  if (fr.ctx) return fr.ctx;
  const build = (): FlowContext => {
    const { lo, N } = fr, dates = t.dates.slice(lo, lo + N) as string[];
    const num = (x: unknown): Num => typeof x === 'number' && Number.isFinite(x) ? x : null;
    const C = t.bars.C as ArrayLike<unknown>, V = t.bars.V as ArrayLike<unknown>;
    const close: Num[] = [], volume: Num[] = [];
    for (let i = lo; i < lo + N; i++) { close.push(num(C[i])); volume.push(num(V[i])) }
    // each dataset's context holds its own rows (an entry reads one of them, `needs`)
    const rows = N && data === 'broker' ? t.flow!.rows() : undefined, trade = N && data === 'trade_flow' ? t.flow!.trade?.() : undefined;
    /* ERRORS M1404: the close before the window's first candle, so that candle's own change is the Terminal's */
    return { rows: rows ? brokerFlowRows(rows, dates) : EMPTY_ROWS(N), dates, close, before: lo > 0 ? num(C[lo - 1]) : null, volume, insider: [], classification: { ...t.flow!.classification },
      ...(trade ? { trade: tradeOnCandles(trade, dates) } : {}) };
  };
  fr.ctx = t.flow!.meter && data === 'broker' ? t.flow!.meter.context(build) : build();   // the meter counts broker rows
  return fr.ctx;
}
/** computeFlow on a ticker's window context through the memo (one call per ticker, id and parameters). */
const memoCall = (t: TickerBars): FlowCall => (id, ctx, params) => {
  const key = canonicalJson([t.ticker, id, params]);
  let out = t.flow!.memo?.get(key);
  if (!out) { out = computeFlow(id, ctx, params); t.flow!.memo?.set(key, out) }
  return out;
};
/** An anchored entry's value at one candle of a ticker's window (flowscreener.ts anchoredAt) through the memo, one
    entry per (ticker, indicator, parameters, output, candle): the full series and the lazy one share it. */
const anchoredAtMemo = (t: TickerBars, e: FlowRegistryEntry, params: Record<string, FlowParamValue>, output: string) => {
  const ctx = contextOf(t, dataOf(e)), q = terminalParams(e, params), n = params.anchor_sessions as number, memo = t.flow!.memo;
  return (s: number): Num => {
    const key = canonicalJson([t.ticker, e.id, params, output, s]), hit = memo?.get(key);
    if (hit) return hit.v[0];
    const v = anchoredAt(e.id, ctx, q, n, output, s);
    memo?.set(key, { v: [v] });
    return v;
  };
};
/** Every output of one entry on a ticker (the memo's answer when it has one; computeEntry; an anchored entry's
    candles through anchoredAtMemo). */
function flowOutOf(t: TickerBars, e: FlowRegistryEntry, params: Record<string, FlowParamValue>): { lo: number; out: FlowOut } {
  const data = dataOf(e), fr = windowOf(t, data);
  if (e.compute === 'terminal') return { lo: fr.lo, out: memoCall(t)(e.id, contextOf(t, data), params) };
  const key = canonicalJson([t.ticker, e.id, params]);
  let out = t.flow!.memo?.get(key);
  if (!out) {
    out = e.compute === 'anchored' ? Object.fromEntries(e.outputs.map(o => { const at = anchoredAtMemo(t, e, params, o.key); return [o.key, Array.from({ length: fr.N }, (_, s) => at(s))] }))
      : computeEntry(e, contextOf(t, data), params, memoCall(t));
    t.flow!.memo?.set(key, out);
  }
  return { lo: fr.lo, out };
}
/** An anchored entry's output only where a condition reads it (flowscreener.ts anchoredLazy: the last `reach` + 1
    candles with broker data), through the same per-candle memo; not kept as a whole (its candles are). */
function lazyOutOf(t: TickerBars, e: FlowRegistryEntry, params: Record<string, FlowParamValue>, output: string, reach: number): { lo: number; s: Num[] } {
  return { lo: windowOf(t, dataOf(e)).lo, s: anchoredLazy(contextOf(t, dataOf(e)), params.anchor_sessions as number, reach, anchoredAtMemo(t, e, params, output)) };
}
/** FL34's point-in-time guard (P5b; old FL19, FLOW_MAP.md item 8): the broker classification is today's, so the value
    is kept only on the last date of the loaded window and missing on every earlier candle. */
function currentOnly(t: TickerBars, lo: number, s: ArrayLike<Num> | undefined): Num[] | undefined {
  if (!s) return undefined;
  const last = t.flow!.last;
  return Array.from(s, (v, k) => last !== null && t.dates[lo + k] === last ? v : null);
}
/** The candles with broker data, 1 or null per candle (memoized as computeFlow answers are): brokerFlowRows' `has` read
    from the rows' dates alone, without building the window's context (a flow series builds it when it first needs it;
    the worker's cost model times it apart, QA unit B, QA4). */
function presenceOf(t: TickerBars, data: FlowData): { lo: number; out: FlowOut } {
  const fr = windowOf(t, data), key = canonicalJson([t.ticker, `${data}_data`]);
  let out = t.flow!.memo?.get(key);
  if (!out && data === 'trade_flow') {
    out = { has: Array.from(contextOf(t, data).trade?.has ?? new Uint8Array(fr.N), v => v ? 1 : null) };
    t.flow!.memo?.set(key, out);
  }
  if (!out) {
    const has: Num[] = new Array(fr.N).fill(null), v = fr.N ? t.flow!.rows() : undefined;
    if (v) {
      const at = new Map(t.dates.slice(fr.lo, fr.lo + fr.N).map((d, k) => [d, k])), day = Int32Array.from(v.dates, d => at.get(d) ?? -1);
      for (let k = 0; k < v.rows; k++) { const c = day[v.D[k]]; if (c >= 0) has[c] = 1 }
    }
    out = { has };
    t.flow!.memo?.set(key, out);
  }
  return { lo: fr.lo, out };
}
/** A series of the window's candles placed on the ticker's bars (null outside). */
function aligned(n: number, lo: number, s: ArrayLike<Num> | undefined, carry = false): Num[] {
  const o: Num[] = new Array(n).fill(null);
  if (s) for (let k = 0; k < s.length; k++) o[lo + k] = s[k];
  // TickerFlow.carry: from the first value on, an empty bar (inside the window, and every bar after it) reads the latest
  // value published up to it
  if (carry && s && s.length) {
    let v: number | null = null;
    for (let i = lo; i < n; i++) { const x = o[i]; if (typeof x === 'number' && Number.isFinite(x)) v = x; else if (v !== null) o[i] = v }
  }
  return o;
}

/* ---- references ---------------------------------------------------------------------------------------------------- */

const NO_LAG = Object.freeze({ gt: 0, lt: 0 }) as { gt: 0 | 1; lt: 0 | 1 };
/** Extra fields of a resolved flow series (metrics.ts ResolvedSeries): the entry, the output's kind (OPERATORS.md
    section 4) and the sessions it reads. */
export interface FlowSeriesFields { flowEntry: FlowRegistryEntry; outputKind: string; flowDepth: number | null }
/** A flow reference resolved to a series (metrics.ts ResolvedSeries kind 'flow'): parameters checked and complete,
    the output and its series key in computeFlow's answer, the kind and unit (an H output a price level comparable with
    the close), the sessions it reads (flowDepth), and how to compute it on a ticker (the window's candles, aligned).
    With `ctx.flow` (the worker's loaded window): a window that is not complete, a publication without broker days,
    FL31 (no insider data), ksei_net (no KSEI data) and FL34 without the broker classification are METRIC_UNAVAILABLE
    (FLOW_UNAVAILABLE while the window loads); an anchor date outside the window is refused. */
export function resolveFlow(ref: FlowRef, field: string, ctx: { flow?: FlowBindContext; flowReach?: number | null }): ResolvedSeries & FlowSeriesFields {
  const e = flowEntry(ref.metric, `${field}.metric`);
  if (ref.output !== undefined && typeof ref.output !== 'string') throw new ScreenerError('INVALID_CONDITION', `${field}.output must be the name of one of the indicator's outputs (${e.outputs.map(o => o.key).join(', ')}).`, `${field}.output`, { allowed: e.outputs.map(o => o.key) });
  const output = ref.output ?? e.default_output;
  const params = resolveFlowParams(e, ref.params, field, ctx.flow ? heldSessions(ctx.flow, dataOf(e)) : FLOW_DESIGN_SESSIONS, output);
  // the output first (a shape refused whatever the data), then what the publication holds
  const key = seriesKeyOf(e, output, params, field);
  const unavailable = (reason: string, code?: 'FLOW_UNAVAILABLE') => new ScreenerError('METRIC_UNAVAILABLE', `${field}: ${e.name} is not available: ${reason}`, field,
    { metric: e.id, availability: 'REQUIRES_DATA', reason, ...(code ? { reason_code: code } : {}) });
  if (e.requires) throw unavailable(FLOW_REASONS[e.requires]);
  const w = ctx.flow;
  if (w) {
    if (e.needs === 'trade_flow' && !w.tradeFlow) throw unavailable(FLOW_REASONS.trade_flow);
    if (!e.needs && !w.sessions) throw unavailable(FLOW_REASONS.none);
    if (!e.needs && !w.complete) throw unavailable(FLOW_REASONS.loading(w.sessions), 'FLOW_UNAVAILABLE');
    if (e.needs_classification && !w.classification && Object.values(params).some(v => typeof v === 'string' && v.startsWith('class:'))) throw unavailable(FLOW_REASONS.classification);
    if (w.brokers?.length) { const known = new Set(w.brokers);
      for (const q of e.params) if (q.kind === 'brokers') { const miss = unknownBroker(params[q.key], c => known.has(c));
        if (miss) { const f = `${field}.params.${q.key}[${miss.index}]`; throw new ScreenerError('INVALID_CONDITION', unknownBrokerText(f, miss.code) + '.', f) } } }
    for (const q of e.params) {
      const v = params[q.key];
      if (q.kind === 'date' && typeof v === 'string' && v !== 'view' && (w.first === null || w.last === null || v < w.first || v > w.last))
        throw new ScreenerError('INVALID_CONDITION', `${field}.params.${q.key}: the anchor ${v} is outside the loaded broker window (${w.first} to ${w.last}, the last ${w.sessions} sessions): use a date inside it, or "view" for its first session (right: "${w.first}"; wrong: a date before ${w.first}).`, `${field}.params.${q.key}`, { allowed: ['view'] });
    }
  }
  const { kind, unit } = outputKind(e, output, params);
  const norm: FlowRef = { kind: 'flow', metric: e.id, output, params };
  const level = kind === 'H';
  // P5b cost: an anchored entry a condition reads at its last `reach` sessions only is computed there only (lazy), as its
  // own series (its key names the reach, so a cached part never serves a reader that needs more)
  const reach = e.compute === 'anchored' && typeof ctx.flowReach === 'number' ? ctx.flowReach : undefined;
  // EXEC-PRICE-DISTORTION D-5: what the output reads that an action or a price break distorts (the generator's basis
  // probe); an output the probe did not measure reads everything from the window's start (a cell may be marked where it
  // need not be, never left unmarked)
  const probed = e.outputs.find(o => o.key === output);
  const flowReads: readonly FlowRead[] = probed?.reads ?? FLOW_READS, flowFromStart = probed?.reads ? probed.reads_from === 'window_start' : true;
  return {
    kind: 'flow', key: reach === undefined ? canonicalJson(norm) : canonicalJson([norm, { reach }]), ref: norm as MetricRef, label: `${e.id}.${output}`,
    unit: level ? 'price' : unit, historyClass: 'window', inputs: [], comparableWith: level ? 'close' : null, compareLag: NO_LAG,
    integer: kind === 'D' || kind === 'F' || kind === 'B',
    flowEntry: e, outputKind: kind, flowDepth: indicatorDepth(e, output, params), flowData: [dataOf(e)], flowReads, flowFromStart, flowPriceSides: [],
    full: (t: TickerCalc) => {
      if (reach !== undefined) { const { lo, s } = lazyOutOf(t, e, params, key, reach); return aligned(t.dates.length, lo, s, !!t.flow!.carry) }
      const { lo, out } = flowOutOf(t, e, params);
      // EXEC-FL-SD-REF: a reference test reads the series' earlier values, which the point-in-time guard leaves missing, so
      // it is missing too (as an operator over the history is)
      return aligned(t.dates.length, lo, e.current_only && !w?.allDates ? (probed?.ref ? undefined : currentOnly(t, lo, out[key])) : out[key], !!t.flow!.carry);
    },
  };
}
/** The 0/1 series of the bars that have broker data (1 on a candle with at least one row, null elsewhere): where a flow
    condition is evaluated (its last 1 on or before the evaluation bar, P10 a) and why a session of it is
    FLOW_UNAVAILABLE. Read through the one series() path, so it is computed once per ticker. */
export const FLOW_PRESENCE: ResolvedSeries = Object.freeze({
  kind: 'flow', key: canonicalJson({ kind: 'flow', metric: 'broker_data' }), ref: { kind: 'flow', metric: 'broker_data' } as MetricRef, label: 'broker data',
  unit: null, historyClass: 'window', inputs: [], comparableWith: null, compareLag: NO_LAG, flowDepth: 1, flowReads: [], flowFromStart: false, flowPriceSides: [],
  full: (t: TickerCalc) => { const { lo, out } = presenceOf(t, 'broker'); return aligned(t.dates.length, lo, out.has) },
}) as ResolvedSeries;
/** The same of the trade flow: where a condition that reads it is evaluated (ERRORS M1403). */
export const TRADE_PRESENCE: ResolvedSeries = Object.freeze({
  ...FLOW_PRESENCE, key: canonicalJson({ kind: 'flow', metric: 'trade_flow_data' }), ref: { kind: 'flow', metric: 'trade_flow_data' } as MetricRef, label: FLOW_DATA_WORDS.trade_flow,
  flowData: ['trade_flow'], full: (t: TickerCalc) => { const { lo, out } = presenceOf(t, 'trade_flow'); return aligned(t.dates.length, lo, out.has) },
}) as ResolvedSeries;
/** each dataset's presence series */
export const PRESENCE_OF: Record<FlowData, ResolvedSeries> = { broker: FLOW_PRESENCE, trade_flow: TRADE_PRESENCE };
/** Whether a series reads a flow indicator (directly or through an operator). */
export const readsFlow = (r: ResolvedSeries): boolean => r.flowDepth !== undefined;
