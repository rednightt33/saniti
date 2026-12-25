/* The Screener's indicator contract at run time (EXEC-SCREENER; report TARGET ARCHITECTURE 6.8): loads the generated
   screener-registry.json (scripts/build-screener-registry.mjs), checks it against the base registry it was built from,
   and validates an indicator reference's parameters. Parameter rules are never written twice: every value first passes
   the backtest core's resolveParams (unknown key, type, min/max, enum; nothing rounded or clamped), then only the
   screener narrowing is added (report 6.8 rules a-c and the caps): an exclusive minimum, integer-only, a hidden
   parameter, a derived length cap. Narrow-only, so a parameter set the Screener accepts is one the Backtest accepts.
   Worker-side module (imports the backtest core); the page reads the same data from GET /catalog (catalogIndicators)
   and never imports this file (report I1, 9.1). */
import type { Params } from '../../../terminal/src/calc/indicators.ts';
import { BY_ID, REGISTRY_VERSION, ValidationError, resolveParams } from '../../../backtest/src/core/registry.ts';
import { canonicalJson } from '../../../backtest/src/core/hash.ts';
import { CANDLES } from '../../../backtest/src/core/candles.ts';
import type {
  CatalogIndicator, CatalogOutput, CatalogParam, CostClass, DefaultTest, DisabledTestForm, HistoryClass, ParamMap,
  OutputCategory, Shape, TestFormSpec,
} from './contract.ts';
import type { FlowData, FlowNeed } from './contract.ts';
import { ScreenerError } from './errors.ts';
import doc from './screener-registry.json' with { type: 'json' };

/* ---- the generated document (field meanings: scripts/build-screener-registry.mjs and report 6.8) -------------- */

/** Why a parameter is narrower than the base: the derived probe, the overlay override, or a user decision on the
    offered options (P17 a), with its evidence. */
export interface Narrowing { rule: 'exclusive_min' | 'integer' | 'options'; source: 'degeneracy_probe' | 'floor_probe' | 'override' | 'decision'; evidence: string }
export interface ScreenerParam {
  key: string; type: 'integer' | 'number' | 'enum' | 'boolean'; label: string | null;
  default: number | string | boolean;   // the registry default, unchanged (narrow-only; is_default compares with it)
  min?: number; max?: number; step?: number;
  options?: string[];                // the offered options: the base's, or a decided subset (narrowing rule 'options')
  start?: string;                    // only where the registry default is not offered: the value a card opens with (P17)
  exclusive_min: boolean;            // the value must be above min (derived degeneracy probe, or an override)
  integer: boolean;                  // whole numbers only (the base type, or the floor probe)
  narrowing: Narrowing[];
  cost_class?: CostClass;            // integer parameters: how the compute grows with the value (decides the cap)
  cost_review?: { reason: string; reviewed: string };   // a class lowered to O(N) with its reviewed reason (overlay cost_reviews)
  /** the outputs it changes, when only some (the smoothing settings, EXEC-TERMINAL-ALERTS UD338 B'): a name or a card shows
      it only where one of them is read; every reference still states it (normalization unchanged) */
  of?: string[];
}
/** Units the scaling and shift probes derive (report 6.8): a price level (comparable with close), a price change, a
    volume level or quantity, a product of price and volume, dimensionless (percent, ratio, index), other (EOM, MFI-BW). */
export type Unit = 'price' | 'price_change' | 'volume' | 'price_x_volume' | 'dimensionless' | 'other';
export const UNITS: readonly Unit[] = ['price', 'price_change', 'volume', 'price_x_volume', 'dimensionless', 'other'];
/** Why a recursive output has no effective window (build-screener-registry.mjs EFFECTIVE_REASONS): its values are whole
    numbers (a flag, a direction, a category), a difference from a later start lasts to the end of a probe shape (not
    bounded), ends far above the tolerance (reset: a Parabolic SAR, a ratcheting band), grows (no decay: a stochastic of
    a quiet series), or the reach probe moved it out of window (a state a later swing rebuilds, UD36). */
export type EffectiveReason = 'discrete' | 'not_bounded' | 'reset' | 'no_decay' | 'reach';
/** UD55 (generated, effectiveScaling): how a recursive output's effective window grows with its whole-number parameters,
    W(p) = bars at R = 1, else ceil(bars x R^exponent x (1 + margin)) for R <= max_ratio, R = max(1, the largest
    p_k / start_k over `whole_number`); a parameter below its start value only when `lower`; a number parameter only
    inside its number_ranges entry; any other setting reads the whole history (historyOf). probes: the measurements the
    rule was fitted and checked on. */
export interface EffectiveScaling {
  whole_number: string[]; exponent: number; margin: number; max_ratio: number; lower: boolean;
  number_ranges: Record<string, [number, number]>;
  probes: { role: 'fit' | 'check' | 'lower' | 'number'; params: ParamMap; ratio: number; bars: number | null }[];
  stopped: string | null;
}
/** UD55 (generated, effectiveProbe): a recursive output's effective window, in moving bars (effective.ts), at the start
    configuration (with its scaling rule) or at one option (history_by_option, without one); bars null: the whole history,
    for `reason`. at: the probe shape and cut that gave it; decay and end: the probe's largest ratios (null: infinite). */
export interface EffectiveWindow {
  bars: number | null; reason: EffectiveReason | null; at: string | null; decay?: number | null; end?: number | null;
  scaling?: EffectiveScaling;
}
/** UD52 (generated, historyByOption): an output's history at one option of an enum or switch parameter, the others at
    the start configuration. */
export interface OptionHistory { history_class: HistoryClass; effective_window?: EffectiveWindow }
export interface ScreenerOutput {
  key: string; label: string | null; display_unit: string | null;
  unit: Unit; level_comparable: boolean; comparable_with: 'close' | 'volume' | null;
  price_compare_lag: { gt: 0 | 1; lt: 0 | 1 };
  /** at the start configuration (start_params); another setting reads historyOf */
  history_class: HistoryClass;
  /** UD55: a recursive output's effective window at the start configuration (absent on the other classes) */
  effective_window?: EffectiveWindow;
  /** UD52: param -> option -> the history there, only where it differs from the start configuration's */
  history_by_option?: Record<string, Record<string, OptionHistory>>;
  /** UD52: the class of two or more options away from the start, only where the worst of theirs would be lower */
  history_class_combined?: HistoryClass;
  first_valid_bar: number | null;    // at the start configuration (start_params), on the probe fixture
  inputs: string[];                  // O H L C V needed at the start configuration (poison probe)
  /** enum parameter -> option -> the fields needed with that option and the other parameters at the start
      configuration; [] when the option leaves the output without any value (I43 upper1 / lower1 at bands_mode None). */
  inputs_by_source: Record<string, Record<string, string[]>>;
  tests: TestFormSpec[]; disabled_tests: DisabledTestForm[];
  /** the categories of an output coded in them (indRegistry outs[].categories; EXEC-PINE-INDICATORS): the values its
      series takes, each with a key the category transforms name and a label */
  categories?: OutputCategory[];
  /** an output that only colours another one in the Terminal (indRegistry paletteFrom) and has no test: not offered as a
      series by the operator panel (checker SC-7) */
  drawing_only?: true;
}
export interface OracleRow { output: string; params: ParamMap; table: string; column?: string; expr?: string; columns?: string[] }
export interface ScreenerIndicator {
  id: string; key: string; name: string; category: string; short: string | null; formula_version: string;
  /** the groups that list it besides its category (indRegistry.json `collections`, e.g. ["EDGE"]; EXEC-ALPHA-GROUP) */
  collections?: string[];
  /** one plain-English line (screener-overlay.json): the catalog's tooltip and search text */
  description: string;
  params: ScreenerParam[];
  /** The start configuration, complete: the registry defaults, with each parameter's `start` where the registry default
      is not offered (I43: anchor Week). A new card opens with it and the snapshot pre-warms it (report 6.7); the derived
      fields are measured on it. Equal to the registry defaults wherever default_offered is true. */
  start_params: ParamMap;
  default_offered: boolean;          // false when a registry default is not offered (no "Default" chip; P17 consequence)
  hidden_params: { key: string; reason: string }[];                  // not read by F: hidden, value never shown (rule c)
  fixed_params: { key: string; value: unknown; reason: string }[];   // fixed in the workbook (not a parameter)
  outputs: ScreenerOutput[]; history_class: HistoryClass; cost_class: CostClass;
  overlay: { shape: Shape; synonyms: string[]; default_test: DefaultTest | null };
  probe_params: { params: ParamMap; evidence: string } | null;
  oracle: OracleRow[]; oracle_note: string | null;
}
/** flow (QA unit B, QA4): the prior of a flow kernel's cost per unit of its work (a broker row read or a cell of its
    brokers x sessions grid; computeFlow over the window, or an anchored call's slice) per way an entry is computed
    (ns_per_unit by FlowCompute), of a ticker's window context per row and of the broker-data series' per row, measured
    on the worker (evidence); the worker learns each key's own from every run (run.ts costUnits). */
export interface CostModel {
  status: string; rule: string; ns_per_bar_length: number; reference_bars: number; evidence: string;
  flow: { ns_per_unit: Record<string, number>; context_ns_per_row: number; presence_ns_per_row: number; evidence: string };
  /** QA unit C: a pattern's prior, measured (screener-worker run.ts costUnits): ns per bar of its fixed work, and ns per
      bar and session of the window a candlestick pattern's candles.ts reads (an older pattern's window is a registry
      kernel's: ns_per_bar_length) */
  pattern: { ns_per_bar: number; candle_ns_per_bar_session: number; evidence: string };
}
/** One parameter of a flow indicator as flowRegistry.json has it (the Terminal's setup), with `condition`: false for
    the kinds that only draw (levels, button, fixed; P5_FLOW.md section 1). options: [value, label] pairs for a select,
    values for a multi. */
export interface FlowRegistryParam {
  key: string; label: string; status?: string;
  kind: 'int' | 'num' | 'select' | 'multi' | 'bool' | 'date' | 'brokers' | 'levels' | 'button' | 'fixed';
  options?: (string | [string, string])[]; default?: unknown; min?: number | null; max?: number | null; text?: string;
  condition: boolean;
  /** P5b: a parameter of the Screener's version, not the Terminal's (flow-kinds.json `screener`; its default is its own) */
  screener?: boolean;
  /** QA unit B (QA5): a select or switch whose every option gives the same values on the generator's probe (the
      Terminal's display options, "Plot"; build-screener-registry.mjs displayOnlyParams): condition false, refused if
      sent, computeFlow takes its default */
  display_only?: boolean;
  /** EXEC-FL-UPDATE (UD267 = A): a broker list whose entries may carry their investor type ("AK:F") or name a group
      ("@inst:D"), shared/broker-entries.ts (the Flow registry's `typed`) */
  typed?: boolean;
  /** EXEC-FL-SD-REF: a field shown only with another field's choices (flowRegistry.json `when`: the reference line's
      numbers), and, on the reference line's choice `ref`, each line's words in a condition and the choices that are a band */
  when?: Record<string, string[]>;
  /** the outputs the parameter changes, where it does not change them all (ERRORS M1404) */
  of?: string[];
  lines?: Record<string, string>; bands?: string[];
}
/** The datasets a resolved flow series reads (one resolved without the word reads the broker rows). */
export const flowDataOf = (r: { readonly flowData?: readonly FlowData[] }): readonly FlowData[] => r.flowData?.length ? r.flowData : ['broker'];
/** An output's kind (flow-kinds.json): a letter of OPERATORS.md section 4, {kind, unit}, or by a select parameter (whose
    options may again follow another select parameter, FL23's value by series, then by unit). */
export type FlowKindSpec = string | { kind: string; unit: string } | ({ by: string } & Record<string, unknown>);
/** How the core computes a flow entry (P5b; flowscreener.ts): the Terminal's computeFlow as it is, the anchor N sessions
    back, the Screener's Broker Inventory, the rupiah foreign net, or never (its data is not published). */
export type FlowCompute = 'terminal' | 'anchored' | 'inventory' | 'foreign_net' | 'none';
/** One flow entry of the generated registry (build-screener-registry.mjs flowEntries): the 48 Terminal indicators, some
    as the Screener's version (P5b), then the Screener's own entries (fnet, ksei_net). */
/** EXEC-PRICE-DISTORTION D-5: what a corporate action or a price break distorts that a flow output reads (the
    generator's basis probe, build-screener-registry.mjs basisReads): the broker lots, the close, the volume. */
export type FlowRead = 'lots' | 'close' | 'volume';
export const FLOW_READS: readonly FlowRead[] = ['lots', 'close', 'volume'];
/** One output of a flow entry: its kind and (D-5, generated; absent on an entry never computed, compute none) what it
    reads, whether its value at a candle reads only its depth's sessions or every candle from the loaded window's start,
    and whether the probe measured that or could not tell (then every read, from the window's start). */
export interface FlowRegistryOutput {
  key: string; kind: FlowKindSpec;
  /** the Terminal's own words for the output (flowRegistry.json draw[key].label), absent where it names none */
  label?: string;
  reads?: FlowRead[]; reads_from?: 'depth' | 'window_start'; reads_probe?: 'measured' | 'cannot_tell';
  /** EXEC-FL-SD-REF: a reference test (build-screener-registry.mjs refOutputsOf, computeFlow's `<of>_<test>`): 1 where the
      series `of` is above its reference line, below it, or outside a band, 0 where not, missing until the line exists;
      given only while the parameter `ref` names a line (`out` a band) */
  ref?: { of: string; test: 'above' | 'below' | 'out' };
}
export interface FlowRegistryEntry {
  id: string; name: string; family: string; unit: string; place: string; tip: string | null; needs_frequency: boolean;
  /** the groups that list it besides its family (flowRegistry.json `collections`; EXEC-ALPHA-GROUP) */
  collections?: string[];
  outputs: FlowRegistryOutput[]; default_output: string;
  params: FlowRegistryParam[];
  adv_floor: boolean; requires: 'insider' | 'ksei' | null; needs_classification: boolean;
  /** EXEC-TRADE-FLOW-IND: data the entry reads besides the broker rows (flowRegistry.json `needs`): `trade_flow`, the
      stock's trade flow, which a publication may or may not carry (FlowBindContext.tradeFlow). Absent on every other entry. */
  needs?: FlowNeed;
  /** 'screener' when the Screener changes the Terminal's parameters or outputs, or the entry is the Screener's own */
  version: 'terminal' | 'screener';
  compute: FlowCompute;
  /** P5b point-in-time guard (FL34): read only at the last date of the loaded broker window, n/a on every earlier one */
  current_only: boolean;
  /** the catalog's words for a screener version or entry (flow-kinds.json); null: the Terminal's indicator as it is */
  formula: string | null; misuse: string | null;
}
/** One candlestick pattern of the generated registry (EXEC-SCREENER-FLOW-CANDLES P6; build-screener-registry.mjs
    candleEntries): generated from the Backtest core's candle-registry.json, which candles.ts evaluates. params are in
    the catalog's parameter shape with the registry's plain meaning; sessions_at_defaults the bars a signal reads at
    the defaults (candles.ts candleLookback). */
export interface CandleRegistryEntry {
  id: string; name: string; side: 'bullish' | 'bearish'; pair: string; mirror: string; bars: number; trend: 'down' | 'up';
  params: (CatalogParam & { meaning: string })[];
  formula: string; interpretation: string; misuse: string; synonyms: string[]; sessions_at_defaults: number;
}
export interface ScreenerRegistryDoc {
  schema_version: number; screener_registry_version: string; registry_version: string; generated_by: string;
  sources: { role: string; file: string; sha256: string }[];
  probe: Record<string, unknown>; cost_model: CostModel; indicators: ScreenerIndicator[];
  /** EXEC-SCREENER-FLOW-CANDLES P5a: the Terminal's flow indicators FL01-FL48 (flowRegistry.json + flow-kinds.json),
      P5b: with the Screener's versions and its own flow entries */
  flows: FlowRegistryEntry[];
  /** EXEC-SCREENER-FLOW-CANDLES P6: the 20 candlestick patterns of the Backtest core (candle-registry.json) */
  candles: CandleRegistryEntry[];
}

export const SCREENER_REGISTRY = doc as unknown as ScreenerRegistryDoc;
/** sha256(canonical JSON of the generated document without this field)[:16] (report 6.8 Versions). */
export const SCREENER_REGISTRY_VERSION: string = SCREENER_REGISTRY.screener_registry_version;
export const INDICATORS: readonly ScreenerIndicator[] = SCREENER_REGISTRY.indicators;
export const SBY_ID: Readonly<Record<string, ScreenerIndicator>> = Object.fromEntries(INDICATORS.map(r => [r.id, r]));
/** The source files and their hashes when the file was generated. The worker compares those present in its image at
    start (the oracle script is build-only and absent there) and refuses to start on a mismatch (report 6.8 Consumers). */
export const SOURCES = SCREENER_REGISTRY.sources;

/** What disagrees between this file and the base registry the code runs on: another registry_version, an indicator,
    output or parameter that is missing or added, or a range wider than the base (narrow-only). Empty when sound. */
export function registryProblems(): string[] {
  const out: string[] = [];
  if (SCREENER_REGISTRY.registry_version !== REGISTRY_VERSION)
    out.push(`screener-registry.json was built from registry ${SCREENER_REGISTRY.registry_version}, the code runs ${REGISTRY_VERSION}: run npm run registry in apps/edge-bff/screener`);
  const ids = Object.keys(BY_ID);
  for (const id of ids) if (!SBY_ID[id]) out.push(`${id} is missing from screener-registry.json`);
  for (const s of INDICATORS) {
    const b = BY_ID[s.id];
    if (!b) { out.push(`${s.id} is not a base indicator`); continue }
    if (s.key !== b.key || s.outputs.map(o => o.key).join() !== b.outputs.join()) out.push(`${s.id}: key or outputs differ from the base`);
    if (s.params.map(p => p.key).join() !== b.params.map(p => p.key).join()) out.push(`${s.id}: parameters differ from the base`);
    for (const p of s.params) {
      const q = b.params.find(x => x.key === p.key);
      if (q && (p.type !== q.type || p.min !== q.min || p.max !== q.max || p.default !== q.default || (q.type === 'integer' && !p.integer)
        || (q.options && (!p.options?.length || p.options.some(o => !q.options!.includes(o))))))
        out.push(`${s.id}.${p.key}: wider than or different from the base (narrow-only)`);
      const offered = !p.options || p.options.includes(p.default as string);
      if (offered ? p.start !== undefined : !p.options!.includes(p.start as string) || s.start_params?.[p.key] !== p.start)
        out.push(`${s.id}.${p.key}: start must be an offered option exactly when the registry default is not offered`);
    }
    if (s.default_offered !== s.params.every(p => p.start === undefined)) out.push(`${s.id}: default_offered disagrees with its parameters`);
    if (typeof s.description !== 'string' || !s.description.trim()) out.push(`${s.id}: description is missing (screener-overlay.json)`);
  }
  // P6: the candle entries are the core registry's patterns, with the same parameters (a stale file is rebuilt)
  const core = CANDLES.patterns, gen = SCREENER_REGISTRY.candles || [];
  if (core.map(p => p.id).join() !== gen.map(c => c.id).join()) out.push('screener-registry.json candles are not the patterns of the core candle registry: run npm run registry in apps/edge-bff/screener');
  for (const c of gen) {
    const p = core.find(x => x.id === c.id);
    if (p && JSON.stringify(p.params.map(q => [q.key, q.type, q.default, q.min, q.max, q.options])) !== JSON.stringify(c.params.map(q => [q.key, q.type, q.default, q.min, q.max, q.options])))
      out.push(`candle ${c.id}: its parameters differ from the core candle registry: run npm run registry in apps/edge-bff/screener`);
  }
  return out;
}
const PROBLEMS = registryProblems();
if (PROBLEMS.length) throw new Error(`screener registry: ${PROBLEMS.join('; ')}`);

/* ---- lookups ---------------------------------------------------------------------------------------------------- */

/** The indicator of a reference, or UNKNOWN_INDICATOR with the allowed ids (from the file, never a list in code). */
export function screenerIndicator(id: unknown, field = 'indicator'): ScreenerIndicator {
  const r = typeof id === 'string' && Object.prototype.hasOwnProperty.call(SBY_ID, id) ? SBY_ID[id] : undefined;
  if (!r) throw new ScreenerError('UNKNOWN_INDICATOR', `${field}: ${JSON.stringify(id)} is not an indicator of the registry; use one of the catalog's indicator ids.`, field, { allowed: Object.keys(SBY_ID) });
  return r;
}
/** One output of an indicator, or INVALID_CONDITION with the outputs it has. */
export function screenerOutput(ind: ScreenerIndicator, output: unknown, field = 'output'): ScreenerOutput {
  const o = ind.outputs.find(x => x.key === output);
  if (!o) throw new ScreenerError('INVALID_CONDITION', `${field}: ${JSON.stringify(output)} is not an output of ${ind.id} ${ind.name}; use one of ${ind.outputs.map(x => x.key).join(', ')}.`, field, { allowed: ind.outputs.map(x => x.key) });
  return o;
}

/** The bar fields (O H L C V) an output needs at resolved parameters (report 6.8 poison probe, "each option's volume
    need"): the union over the indicator's enum parameters of inputs_by_source[key][value], or the output's inputs when
    it has none; [] when one of the chosen options leaves the output without any value (validate.ts refuses such a
    condition). A ticker without one of these fields (IHSG has no volume: an I27 VWMA basis) has no value for reasons
    other than its history, so its NA is NULL_AT_EVALUATION (metrics.ts missingInput, evaluate.ts naReason; TEST PLAN
    10b.3), while the same cell at an SMA basis has a value. */
export type BarField = 'O' | 'H' | 'L' | 'C' | 'V';
export const BAR_FIELDS: readonly BarField[] = ['O', 'H', 'L', 'C', 'V'];
export function inputsOf(output: ScreenerOutput, params: Params): BarField[] {
  const per = Object.entries(output.inputs_by_source).map(([k, byOption]) => byOption[params[k] as string]);
  if (!per.length) return BAR_FIELDS.filter(f => output.inputs.includes(f));
  if (per.some(f => !f || !f.length)) return [];
  return BAR_FIELDS.filter(f => per.some(x => x.includes(f)));
}

const HISTORY_ORDER: readonly HistoryClass[] = ['window', 'calendar', 'recursive', 'cumulative'];
const worstOf = (cs: readonly HistoryClass[]): HistoryClass => cs.reduce((w, c) => HISTORY_ORDER.indexOf(c) > HISTORY_ORDER.indexOf(w) ? c : w, 'window');
/** The history an output reads at resolved parameters (EXEC-PRICE-DISTORTION; the user 2026-11-25, "3. Ok boleh": UD52
    (a) "one class per output and setting", UD55 (a) "an effective window per output ... 0.1 % of its size"), which the
    lookback rule reads (evaluate.ts seriesLookbackStart: the cell mark, the row badge D-1, the Backtest's trade flag):
    - the class: at the start configuration's enum and switch options the output's history_class; with one of them at
      another option that option's (history_by_option, or the start's where it is not listed); with two or more, the
      generator's history_class_combined, else the worst of their classes (the generator checked every combination);
    - the effective window (recursive only, in moving bars), else null (the whole history): at the start configuration's
      options the start's window grown by its scaling rule (EffectiveScaling, 5 % above the fitted curve: every
      whole-number parameter within max_ratio of its start value, below it only when `lower`, every number parameter
      inside its range); at one other
      option that option's window with every other parameter at its start value; at two or more options, none.
    Any setting the generator did not measure reads the whole history: a remark may be set where the value has forgotten
    the date, never left out where it has not. */
export function historyOf(ind: ScreenerIndicator, output: ScreenerOutput, params: Params): { historyClass: HistoryClass; effectiveWindow: number | null } {
  const start = ind.start_params as Params;
  const away = ind.params.filter(p => (p.type === 'enum' || p.type === 'boolean') && params[p.key] !== start[p.key]);
  const startHistory: OptionHistory = { history_class: output.history_class, ...(output.effective_window ? { effective_window: output.effective_window } : {}) };
  const at = (p: ScreenerParam): OptionHistory => output.history_by_option?.[p.key]?.[String(params[p.key])] ?? startHistory;
  if (away.length > 1) return { historyClass: output.history_class_combined ?? worstOf(away.map(p => at(p).history_class)), effectiveWindow: null };
  const h = away.length ? at(away[0]) : startHistory;
  const w = h.effective_window;
  if (h.history_class !== 'recursive' || !w || w.bars === null) return { historyClass: h.history_class, effectiveWindow: null };
  const changed = ind.params.filter(p => p.type !== 'enum' && p.type !== 'boolean' && params[p.key] !== start[p.key]);
  if (!changed.length) return { historyClass: 'recursive', effectiveWindow: w.bars };
  const s = away.length ? undefined : w.scaling;
  if (!s) return { historyClass: 'recursive', effectiveWindow: null };
  let R = 1, lowered = false;
  for (const p of changed) {
    const v = params[p.key], v0 = start[p.key];
    if (typeof v !== 'number' || typeof v0 !== 'number') return { historyClass: 'recursive', effectiveWindow: null };
    if (!p.integer) {
      const range = s.number_ranges[p.key];
      if (!range || !(v >= range[0] && v <= range[1])) return { historyClass: 'recursive', effectiveWindow: null };
      continue;
    }
    if (!s.whole_number.includes(p.key) || !(v0 > 0)) return { historyClass: 'recursive', effectiveWindow: null };
    if (v < v0) lowered = true;
    R = Math.max(R, v / v0);
  }
  if ((lowered && !s.lower) || R > s.max_ratio) return { historyClass: 'recursive', effectiveWindow: null };
  return { historyClass: 'recursive', effectiveWindow: R > 1 ? Math.ceil(w.bars * R ** s.exponent * (1 + s.margin)) : w.bars };
}

/* ---- caps (report 6.8 "Caps") ------------------------------------------------------------------------------------ */

/** The derived cap of an integer parameter whose cost grows with its value (cost_class O(N·n)): the largest value whose
    full-market cold compute stays within capBudgetMs (SCREENER_CAP_BUDGET_MS) on one thread, under the provisional
    cost model of the file (P5). Undefined for an O(N) parameter (its cost does not grow with the value). The same file
    and budget always give the same caps, so a saved screen stays valid across restarts (report 6.8: no start-up
    micro-benchmark). */
export function capOf(p: ScreenerParam, capBudgetMs: number): number | undefined {
  if (p.cost_class !== 'O(N·n)') return undefined;
  if (!(Number.isFinite(capBudgetMs) && capBudgetMs > 0)) throw new RangeError(`capOf: capBudgetMs must be a positive number, not ${capBudgetMs}`);
  const m = SCREENER_REGISTRY.cost_model;
  return Math.floor(capBudgetMs * 1e6 / (m.ns_per_bar_length * m.reference_bars));
}
/** The highest value a parameter accepts: the base max or the derived cap, whichever is lower. */
export function maxOf(p: ScreenerParam, capBudgetMs: number): number | undefined {
  const cap = capOf(p, capBudgetMs);
  return cap === undefined ? p.max : p.max === undefined ? cap : Math.min(p.max, cap);
}
/** The budget's problems: a cap below a parameter's default would refuse the registry defaults (and the snapshot). The
    worker refuses to start with such a SCREENER_CAP_BUDGET_MS. */
export function capProblems(capBudgetMs: number): string[] {
  const out: string[] = [];
  for (const r of INDICATORS) for (const p of r.params) {
    const cap = capOf(p, capBudgetMs);
    if (cap !== undefined && typeof p.default === 'number' && cap < p.default) out.push(`${r.id}.${p.key}: cap ${cap} at ${capBudgetMs} ms is below its default ${p.default}`);
  }
  return out;
}

/* ---- parameters ------------------------------------------------------------------------------------------------- */

/** oneStock (EXEC-ALERT-LAYOUTS L7, ERRORS M908 A-01): a reading of one stock, an alert's (condition.ts BindContext.oneStock):
    an enum takes every option the indicator computes (the chart's), not the Screener's narrowing for a screen of many stocks
    (P17 a: VWAP's anchor Session is not offered there). The Screener and the Backtest never set it. */
export interface ParamOptions { capBudgetMs: number; oneStock?: boolean }

const rangeDetails = (p: ScreenerParam, f: string, capBudgetMs: number) => {
  const max = maxOf(p, capBudgetMs);
  return { field: f, ...(p.min !== undefined ? { min: p.min } : {}), ...(max !== undefined ? { max } : {}), exclusive_min: p.exclusive_min, integer: p.integer };
};
const rangeText = (p: ScreenerParam, capBudgetMs: number) => {
  const max = maxOf(p, capBudgetMs), parts: string[] = [];
  if (p.min !== undefined) parts.push(`${p.exclusive_min ? 'above' : 'at least'} ${p.min}`);
  if (max !== undefined) parts.push(`at most ${max}`);
  return `${p.integer ? 'a whole number' : 'a number'}${parts.length ? ' ' + parts.join(' and ') : ''}`;
};

/** The backtest core's refusal of one parameter, translated to a screener refusal (report 8.8): ranges and whole
    numbers to PARAM_OUT_OF_RANGE with {field, min, max, exclusive_min, integer}; an unknown or hidden parameter, a
    wrong type or an option that is not listed to INVALID_CONDITION with the allowed values. */
export function mapCoreError(e: unknown, ind: ScreenerIndicator, field: string, opts: ParamOptions): unknown {
  if (!(e instanceof ValidationError)) return e;
  const key = e.field.startsWith(`${field}.`) ? e.field.slice(field.length + 1) : null;
  const p = key === null ? undefined : ind.params.find(x => x.key === key);
  switch (e.code) {
    case 'PARAM_OUT_OF_RANGE':
      if (p) return new ScreenerError('PARAM_OUT_OF_RANGE', `${e.field} must be ${rangeText(p, opts.capBudgetMs)}.`, e.field, rangeDetails(p, e.field, opts.capBudgetMs));
      break;
    case 'INVALID_PARAM':
      if (p && (p.type === 'integer' || p.type === 'number') && typeof (e as ValidationError).message === 'string' && /whole number/.test(e.message))
        return new ScreenerError('PARAM_OUT_OF_RANGE', `${e.field} must be ${rangeText(p, opts.capBudgetMs)}.`, e.field, rangeDetails(p, e.field, opts.capBudgetMs));
      if (p?.type === 'enum') return new ScreenerError('INVALID_CONDITION', `${e.field} must be one of ${(p.options || []).join(', ')}.`, e.field, { allowed: p.options || [] });
      if (p?.type === 'boolean') return new ScreenerError('INVALID_CONDITION', `${e.field} must be true or false.`, e.field, { allowed: [true, false] });
      if (p) return new ScreenerError('INVALID_CONDITION', `${e.field} must be ${rangeText(p, opts.capBudgetMs)}.`, e.field);
      break;
    case 'PARAM_NOT_ACCEPTED': {
      const hidden = ind.hidden_params.find(h => h.key === key);
      const allowed = ind.params.map(x => x.key);
      return new ScreenerError('INVALID_CONDITION', `${e.field}: ${ind.id} does not accept ${key}${hidden ? ` (${hidden.reason})` : ''}; ${allowed.length ? `use only ${allowed.join(', ')}` : 'it takes no parameter'}.`, e.field, { allowed });
    }
    case 'INVALID_PARAMS':
      return new ScreenerError('INVALID_CONDITION', `${e.field} must be an object of parameters.`, e.field);
    case 'UNKNOWN_INDICATOR':
      return new ScreenerError('UNKNOWN_INDICATOR', e.message, e.field, { allowed: Object.keys(SBY_ID) });
  }
  return new ScreenerError('INVALID_CONDITION', e.message, e.field);
}

/** An indicator reference's parameters, checked and complete (missing ones take the registry default), or a
    ScreenerError naming the field: first the backtest core's resolveParams (one copy of the parameter rules), then the
    screener narrowing: exclusive minimum, whole numbers, the derived cap. Nothing is rounded, clamped or reordered (I7). */
export function resolveScreenerParams(ind: ScreenerIndicator, given: unknown, field: string, opts: ParamOptions): Params {
  let params: Params;
  try { params = resolveParams(BY_ID[ind.id], given, field) }
  catch (e) { throw mapCoreError(e, ind, field, opts) }
  for (const p of ind.params) {
    if (p.type === 'enum' && p.options && !opts.oneStock && !p.options.includes(params[p.key] as string)) {
      // a base option the screener does not offer (P17 a), including a registry default left out of the request
      const f = `${field}.${p.key}`, sent = !!given && typeof given === 'object' && Object.prototype.hasOwnProperty.call(given, p.key);
      throw new ScreenerError('INVALID_CONDITION', `${f}: ${JSON.stringify(params[p.key])} is not offered for ${ind.id} ${ind.name}${sent ? '' : ` (it is the registry default, taken because ${p.key} was left out)`}; use one of ${p.options.join(', ')}.`, f, { allowed: p.options });
    }
    if (p.type !== 'integer' && p.type !== 'number') continue;
    const v = params[p.key] as number, f = `${field}.${p.key}`, max = maxOf(p, opts.capBudgetMs);
    const bad = (p.exclusive_min && p.min !== undefined && !(v > p.min)) || (p.integer && !Number.isInteger(v)) || (max !== undefined && v > max);
    if (bad) {
      const why = p.narrowing.find(n => (n.rule === 'exclusive_min' && p.min !== undefined && !(v > p.min)) || (n.rule === 'integer' && !Number.isInteger(v)));
      throw new ScreenerError('PARAM_OUT_OF_RANGE', `${f} must be ${rangeText(p, opts.capBudgetMs)}${why ? ` (${why.evidence})` : max !== undefined && v > max ? ' (the length cap keeps a full-market computation within the screener budget)' : ''}.`, f, rangeDetails(p, f, opts.capBudgetMs));
    }
  }
  return params;
}

/** The registry defaults of an indicator, complete (resolveParams of {}): what is_default compares with. For an
    indicator whose registry default is not offered (default_offered false, I43) the screener refuses them. */
export function defaultParams(ind: ScreenerIndicator): Params { return resolveParams(BY_ID[ind.id], {}, 'params') }
/** The start configuration (ScreenerIndicator.start_params), checked: what a new card opens with and what the snapshot
    pre-warms for the 53 indicators (report 6.7; I43 at anchor Week, P17). Equals defaultParams where default_offered. */
export function startParams(ind: ScreenerIndicator, opts: ParamOptions): Params { return resolveScreenerParams(ind, ind.start_params, 'start_params', opts) }
/** canonicalJson of resolved parameters: the parameter part of a series key (report 6.7). */
export const paramsKey = (params: Params): string => canonicalJson(params);
/** Whether resolved parameters are the registry defaults (a condition's is_default, report 8.5). */
export const isDefaultParams = (ind: ScreenerIndicator, params: Params): boolean => paramsKey(params) === paramsKey(defaultParams(ind));

/* ---- the catalog view (GET /catalog indicators[], report 8.4) ---------------------------------------------------- */

export function catalogIndicator(ind: ScreenerIndicator, opts: ParamOptions): CatalogIndicator {
  const params: CatalogParam[] = ind.params.map(p => {
    const max = maxOf(p, opts.capBudgetMs);
    return {
      key: p.key, type: p.type, label: p.label, default: p.start ?? p.default,   // the value a card opens with (contract.ts)
      ...(p.min !== undefined ? { min: p.min } : {}), ...(max !== undefined ? { max } : {}),
      exclusive_min: p.exclusive_min, integer: p.integer,
      ...(p.options ? { options: p.options } : {}), ...(p.step !== undefined ? { step: p.step } : {}),
      ...(p.of ? { of: p.of } : {}),
    };
  });
  const outputs: CatalogOutput[] = ind.outputs.map(o => ({
    key: o.key, shape: ind.overlay.shape, tests: o.tests, unit: o.unit, level_comparable: o.level_comparable,
    price_compare_lag: o.price_compare_lag, inputs_by_source: o.inputs_by_source, label: o.label, display_unit: o.display_unit,
    comparable_with: o.comparable_with, disabled_tests: o.disabled_tests, history_class: o.history_class, first_valid_bar: o.first_valid_bar,
    ...(o.categories ? { categories: o.categories } : {}), ...(o.drawing_only ? { drawing_only: true as const } : {}),
  }));
  return {
    id: ind.id, key: ind.key, name: ind.name, category: ind.category, synonyms: ind.overlay.synonyms,
    formula_version: ind.formula_version, params, outputs, history_class: ind.history_class, cost_class: ind.cost_class,
    overlay: { shape: ind.overlay.shape, default_test: ind.overlay.default_test },
    default_offered: ind.default_offered, short: ind.short, description: ind.description,
    ...(ind.collections?.length ? { collections: ind.collections } : {}),
  };
}
export const catalogIndicators = (opts: ParamOptions): CatalogIndicator[] => INDICATORS.map(r => catalogIndicator(r, opts));
