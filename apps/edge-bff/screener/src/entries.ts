/* The catalog as the builder offers it (report 9.2 "Adder", "Indicator browser", "Condition card"): one Entry per
   registry indicator (catalog.indicators, I01-I53 today) and per non-indicator metric (catalog.metrics, fundamentals),
   each with its parameters and the choices of its operator select. Everything comes from the catalog answer; the page
   holds no indicator list, no synonym table and no default of its own (report 6.9, 9.2 P6). Pure: no DOM. */
import { entryLabel, listProblem } from '../../shared/broker-entries.ts';
import { searchCache, searchRank, type SearchFields } from '../../shared/indicator-search.ts';
import type {
  Availability, BrokerWindow, CatalogFlow, CatalogIndicator, CatalogOperators, CatalogMetric, CatalogOutput, CatalogParam, CatalogResponse,
  MetricKind, ParamMap, ParamValue, PatternSide, TestForm, TestFormSpec, TestKind, TestOp,
} from './core/contract.ts';
import { FLOW_DATA_WORDS, type FlowData, type FlowNeed } from './core/contract.ts';
import { formatOfMetric, formatOfOutput, type ValueFormat } from './format.ts';

/** The prototype's group order (GORD): the 53-indicator catalogue first, then technical metrics, the candlestick patterns
    (EXEC-SCREENER-FLOW-CANDLES P6: the catalog's group Candlestick), flow and fundamental metrics. */
export const GORD = ['Trend', 'Momentum', 'Volatility', 'Volume', 'PriceVolume', 'Technical', 'Candlestick', 'Flow', 'Fundamental'];
export const GL = (g: string) => ({ Fundamental:'Fund', PriceVolume:'Price·Vol' } as Record<string, string>)[g] || g;
export const GHEAD = (g: string) => ({ Flow:'Flow & bandarmology', PriceVolume:'Price & volume', Candlestick:'Candlestick patterns', 'My metrics':'My metrics · your saved parameters' } as Record<string, string>)[g] || g;
export const OPLABEL: Record<string, string> = { gt:'greater than', lt:'less than', between:'between', crosses_above:'crosses above', crosses_below:'crosses below' };
const cap = (s: string) => s ? s[0].toUpperCase() + s.slice(1) : s;

/** One choice of a card's operator select. */
export interface Opt {
  key: string;                 // unique in its entry: `${form}|${output}|${op}`
  label: string;
  kind: TestKind;
  /** a test form of the catalog; 'metric' a metric's own test; 'gap' (EXEC-ALERT-LINE-GAP step 6) "Close above / below
      <line> by", derived on every line that is a price level (gapOpts), its unit and sessions on the card */
  form: TestForm | 'metric' | 'gap';
  output?: string;             // indicator output the test reads
  with_output?: string;        // state_output / event_output: the other output
  op: TestOp;
  value: 'input' | 'fixed' | 'none';   // input: the card shows value fields; fixed: defaults.value; none: no value
  between: boolean;
  within: boolean;
  unit: string | null;         // unit of the value fields
  defaults: Record<string, ParamValue>;
  disabled?: string;           // a form shown disabled with its reason (raw cumulative levels), at every setup
  /** a flow condition: what it reads beyond the indicator's own sessions at the card's setup (a cross 1, the session
      before), so whether it fits the broker sessions held is read at the setup, never once at the defaults (optOff) */
  reads?: { more: number; what: string };
  /** a category form's choice (state_category: the categories; event_category_change: the from -> to changes), a list
      of the output's categories (catalog outputs[].categories) the card keeps as Card.pick and sends as the transform's
      argument (EXEC-PINE-INDICATORS) */
  pick?: EntryParam;
  /** EXEC-FL-SD-REF: the parameters the condition sets itself (a Reference line condition, "Above the Average line", sets
      the Reference line's choice), not shown as fields while it is chosen (withPins, shownParams) */
  pin?: ParamMap;
}
export interface Entry {
  key: string;                 // indicator id ('I13') or metric id
  kind: 'indicator' | 'metric' | 'fundamental';
  group: string;
  label: string; short: string; desc: string; xid?: string;
  params: EntryParam[];
  opts: Opt[];
  def: { opt: string; value: number | ''; value2: number | ''; within: number };
  available: boolean; availability: Availability; reason: string | null;
  synonyms: string[];
  /** the groups the pickers also list it in besides `group` (the catalog's `collections`: "EDGE"; EXEC-ALPHA-GROUP, the
      user 2026-12-06, answered "Muncul di keduanya"); absent when none */
  collections?: string[];
  history: string | null;      // history_class note ("level depends on history start" for cumulative)
  indicator?: CatalogIndicator; metric?: CatalogMetric; metricKind?: MetricKind;
  /** the catalog's universal operators (GET /catalog `operators`, P3) on an indicator entry, on a flow indicator (P5c)
      and on a pattern (its 0/1 signal, QA of unit C item 1): the measures and tests a card on it may add (operators.ts);
      absent from an older catalog, and on the other metrics */
  ops?: CatalogOperators;
  /** a pattern's side (the catalog's additive `side`, P6: bullish or bearish), shown on its row and card and searched;
      absent where the catalog gives none */
  side?: PatternSide;
  /** EXEC-SCREENER-FLOW-CANDLES P5c: one of the Terminal's flow indicators (the catalog's `flow`: its parameters,
      outputs and their kinds, the sessions it reads at its defaults) and the loaded broker window (data.broker_window) */
  flow?: CatalogFlow;
  window?: BrokerWindow | null;
}

const GROUP_OF_METRIC = (g: string, kind: string) => GORD.includes(g) ? g
  : /fund/i.test(g) ? 'Fundamental' : /flow|bandar|broker|foreign/i.test(g) || kind === 'flow' ? 'Flow' : 'Technical';
const PCT_FORMS: TestForm[] = ['value_pct_distance', 'value_band_position'];

function outLabel(ind: CatalogIndicator, o: CatalogOutput | undefined, key: string) {
  return o?.label || (ind.outputs.length === 1 ? shortOf(ind) : key.replace(/_/g, ' '));
}
/** the indicator's short name: the catalog's `short` (additive, the generated registry's), else its first upper-case
    synonym, else its key */
export const shortOf = (ind: CatalogIndicator) => (ind as any).short || (ind.synonyms || []).find(s => /^[A-Z%][A-Za-z0-9 %/+()-]{0,11}$/.test(s)) || ind.key.replace(/_/g, ' ').toUpperCase();

/** The kinds of a flow indicator's parameters the page edits besides the catalog's four (EXEC-SCREENER-FLOW-CANDLES
    P5c; flowRegistry.json `multi`, `date`, `brokers`): a list of options (the boards, the investor types), kept on the
    card as its values joined by commas and sent as a list; an anchor date, 'view' (the first session of the loaded
    broker window) or YYYY-MM-DD inside it; a list of broker codes, kept joined by commas, '' meaning the Terminal's
    default (no broker, or its own token such as the top holders). */
export type FlowParamType = 'multi' | 'date' | 'brokers';
/** A catalog parameter as the page holds it: option_labels, the words of the options whose wire value is no word (a
    line of another indicator, 'I40.obv', in a pattern's "Line" select; a value with an underscore, Keltner's
    'HL_RANGE'; a flow select's own labels), derived from the catalog. A flow indicator's parameter may be one of
    FlowParamType; `sessions` marks a whole number of sessions it reads back (its depth grows with it, K1); `wire`
    the default as the Terminal states it (a list, or a broker token), `count` the brokers a list takes (min, max). */
export type EntryParam = Omit<CatalogParam, 'type'> & {
  type: CatalogParam['type'] | FlowParamType;
  option_labels?: Record<string, string>;
  sessions?: boolean; wire?: unknown; count?: { min: number; max: number | null };
  /** EXEC-FL-UPDATE: a broker list whose brokers carry their investor type or that names groups (shared/broker-entries.ts) */
  typed?: boolean;
  /** a date parameter: the loaded broker window it must fall in (data.broker_window) */
  dates?: { first: string | null; last: string | null };
  /** EXEC-FL-SD-REF: a flow parameter shown only with another's choices (the registry's `when`: the reference line's
      numbers); the reference line's choice carries each line's words in a condition (`lines`) and its band choices
      (`bands`); `pinned`: a condition of the entry sets it (it is no field of the card) */
  when?: Record<string, string[]>; /** as `when`, for what a card shows alone: the definition still sends it (scopeWhen) */ shownWith?: Record<string, string[]>; lines?: Record<string, string>; bands?: string[]; pinned?: boolean;
  /** UD306, UD308 (the Backtest page only, its catalog's `filled`): the number a run takes for this parameter when a
      request leaves it out at the default setup, where it differs from what the card may show (forms.ts flowRef states
      it unless the card is at its default setup and shows exactly this). The Screener's catalog never sets it. */
  filled?: ParamValue;
};
export const isFlowType = (p: EntryParam): p is EntryParam & { type: FlowParamType } => p.type === 'multi' || p.type === 'date' || p.type === 'brokers';
/** the separator of a list kept on the card (multi, brokers): no option value of the registry holds it */
export const LIST_SEP = ',';
export const listOf = (v: unknown): string[] => typeof v === 'string' && v ? v.split(LIST_SEP).filter(Boolean) : [];
/** EXEC-FL-SD-REF: whether a parameter shown only with another field's choices (`when`) is shown at these parameters */
export const whenHolds = (p: EntryParam, params: ParamMap, all: readonly EntryParam[]): boolean =>
  holds(p.when, params, all);
const holds = (w: Record<string, string[]> | undefined, params: ParamMap, all: readonly EntryParam[]): boolean =>
  !w || Object.entries(w).every(([k, vs]) => vs.includes(String(params[k] ?? all.find(x => x.key === k)?.default)));
/** The parameters a card shows as fields at these parameters: not one its condition sets (pinned: the Reference line of
    a reference condition), nor one shown only with a choice that is not made (the Percentile's numbers while the line is
    the Average). Every card, Add a condition and the Backtest's condition window show these. */
export const shownParams = (e: Entry, params: ParamMap, reads: readonly string[] = []): EntryParam[] =>
  e.params.filter(p => !p.pinned && whenHolds(p, params, e.params) && holds(p.shownWith, params, e.params) && (!p.of || p.of.some(k => reads.includes(k))));
/* EXEC-TERMINAL-ALERTS UD338 B' (the user 2026-12-17 "Option B prime"): a parameter that changes only some outputs (`of`:
   the smoothing's on SMA, EMA, RSI, CCI, OBV) is a field and a word of a card only where the card reads one of them, so
   an RSI card reads "Relative Strength Index (14, close)" as before; the definition still states it (normalization). */
/** A card's parameters for its condition `opt`: what the condition pins is set, and a pinned parameter it does not pin goes
    back to its default (choosing "Greater than" after "Above the Average line" turns the Reference line off again). */
export function withPins(e: Entry, params: ParamMap, opt: string | undefined): ParamMap {
  const out: ParamMap = { ...params }, pin = e.opts.find(o => o.key === opt)?.pin;
  for (const p of e.params) if (p.pinned) out[p.key] = p.default as ParamValue;
  return pin ? { ...out, ...pin } : out;
}
/** an option (or any parameter value) as the page shows it: its label, else the value itself; a list by its labels;
    an anchor at the window start and a broker list left at the default in words */
export const optionText = (p: EntryParam, x: unknown): string => {
  if (p.type === 'multi') { const l = listOf(x); return l.length ? l.map(v => p.option_labels?.[v] ?? v).join(' + ') : 'none' }
  if (p.type === 'date') return x === 'view' || x === '' || x == null ? 'start of the broker data' : String(x);
  if (p.type === 'brokers') { const l = listOf(x); return l.length ? l.map(entryLabel).join(' + ') : noBrokers(p) }
  return p.option_labels?.[String(x)] ?? String(x);
};
/** a broker list left empty in words (it is read as the Terminal's default): no broker where that default is a list
    ("none named"; it was "default brokers", so a field's default read "default default brokers": QA5 unit B item 3),
    the class of a classification token ("class:Institutional-heavy": the Institutional-heavy brokers), any other token
    as the default list */
const noBrokers = (p: EntryParam): string => {
  if (typeof p.wire !== 'string' || !p.wire) return 'none named';
  const cls = /^class:(.+)$/.exec(p.wire)?.[1];
  return cls ? `the ${cls} brokers` : 'the standard list';
};
/** option_labels of an entry's parameters: an option '<indicator id>.<output>' is named by that indicator (and the
    output, for one of several), as the catalog's indicators name them; an option with underscores by its words (the
    first as written, the others in lower case: 'HL_RANGE' is "HL range") */
function withOptionLabels(params: CatalogParam[], indicators: readonly CatalogIndicator[]): EntryParam[] {
  return params.map(p => {
    const labels: Record<string, string> = {};
    for (const o of p.options || []) {
      const m = /^(I\d+)\.(\w+)$/.exec(o), ind = m ? indicators.find(i => i.id === m[1]) : undefined;
      if (ind) {
        const out = ind.outputs.find(x => x.key === m![2]);
        labels[o] = ind.outputs.length > 1 && out?.label ? `${ind.name}, ${out.label}` : ind.name;
      } else if (o.includes('_')) labels[o] = o.split('_').filter(Boolean).map((w, i) => i ? w.toLowerCase() : w).join(' ');
    }
    return Object.keys(labels).length ? { ...p, option_labels:labels } : p;
  });
}

/** the label of an indicator test option when the overlay gives none (the prototype's words where it had them) */
function optLabel(ind: CatalogIndicator, o: CatalogOutput, spec: TestFormSpec, op: TestOp, valueOuts: number): string {
  const s = shortOf(ind), out = outLabel(ind, o, o.key), other = spec.with_output ? outLabel(ind, ind.outputs.find(x => x.key === spec.with_output), spec.with_output) : '';
  const up = op === 'gt' || op === 'crosses_above', word = op === 'gt' ? 'above' : op === 'lt' ? 'below' : OPLABEL[op];
  const d = spec.defaults || {};
  const level = o.comparable_with === 'volume' ? 'Volume' : 'Close';
  switch (spec.form) {
    case 'value': case 'event_value': return valueOuts > 1 ? `${out} ${OPLABEL[op]}` : cap(OPLABEL[op]);
    case 'value_pct_distance': case 'value_band_position': return cap(OPLABEL[op]);
    case 'state_level': return `${level} ${word} ${out}`;
    case 'event_level': return `${level} ${OPLABEL[op]} ${out}`;
    case 'state_value': return `${out} ${word} ${d.value ?? 0}`;
    case 'state_output': return `${out} ${word} ${other}`;
    case 'event_output': return `${out} ${OPLABEL[op]} ${other}`;
    case 'state_instance': return `${s} ${word} ${s} (second)`;
    case 'event_instance': return `${s} ${OPLABEL[op]} ${s} (second)`;
    case 'state_rising': return `${s} ${up ? 'rising' : 'falling'} (vs ${d.bars ?? 5} sessions ago)`;
    case 'state_vs_ma': return `${up ? 'Above' : 'Below'} its ${d.length ?? 20}-session ${d.ma ?? 'EMA'}`;
    case 'event_vs_ma': return `${OPLABEL[op] === 'crosses above' ? 'Crosses above' : 'Crosses below'} its ${d.length ?? 20}-session ${d.ma ?? 'EMA'}`;
    case 'state_category': return `${out} is one of`;
    case 'event_category_change': return `${out} changed`;
  }
  return cap(OPLABEL[op] || op);
}
const kindOf = (f: TestForm): TestKind => f.startsWith('value') ? 'value' : f.startsWith('state') ? 'state' : 'event';

/** EXEC-ALERT-LINE-GAP step 6 (ALERT_LINE_GAP_MOCKUP box 4, approved 2026-12-18; decisions 3 and 8): the two tests
    "Close above <line> by" and "Close below <line> by" (the transform gap: the close minus the line, in rupiah, in percent
    of the line, or in standard deviations of the close around it, at least an amount; forms.ts gapTest), on a line whose
    values are a price level. Derived, never listed: an indicator's output is one when the catalog says it compares with
    the close (comparable_with, the attribute "Close above SMA" is offered by), a flow indicator's when its kind is a price
    level (flowOutputs `comparable`); a new indicator with such an output gets them with no change here. `line`: the
    line's words for each side, as the card's "Close above" condition names it. */
function gapOpts(output: string, line: (op: TestOp) => string): Opt[] {
  return (['gt', 'lt'] as TestOp[]).map(op => ({ key:`gap|${output}|${op}`, label:`Close ${op === 'gt' ? 'above' : 'below'} ${line(op)} by`, kind:'value' as TestKind, form:'gap' as const,
    output, op, value:'input' as const, between:false, within:false, unit:null, defaults:{} }));
}
/** The words the gap tests name an output by on side `op`: a line the card compares with at the session before
    (price_compare_lag, Donchian's bands: forms.ts gapLine reads it there too) by its label and "(prior session)" on that
    side; the indicator's short name where the line is the indicator itself (its label is the short name: SMA, EMA, VWAP);
    else the words its "Close above / below" condition names it by (the catalog's label, "Close above upper band": "upper
    band"); else the output's own label (optLabel's) */
function lineWords(ind: CatalogIndicator, o: CatalogOutput, op: TestOp): string {
  const lag = o.price_compare_lag;
  if (lag && (lag.gt || lag.lt)) return `${(o.label || o.key).toLowerCase()}${lag[op === 'gt' ? 'gt' : 'lt'] ? ' (prior session)' : ''}`;
  if (o.label && o.label.toLowerCase() === shortOf(ind).toLowerCase()) return o.label;
  for (const t of o.tests) if (t.form === 'state_level') for (const l of Object.values(t.labels ?? {})) { const m = /^Close (?:above|below) (.+)$/.exec(l ?? ''); if (m) return m[1] }
  return outLabel(ind, o, o.key);
}

/** Display scale of a value field by unit: IDR values are typed in Rp B, as the prototype's money fields. */
export const displayScale = (unit: string | null | undefined) => (unit || '').toUpperCase() === 'IDR' ? 1e9 : 1;

/** The card's default from a catalog default test (ERRORS M409): the catalog writes the value in the wire's unit (IDR in
    rupiah), the card's fields hold it in the field's display unit (forms.ts displayScale, IDR in Rp B), so it is divided
    by the scale of the option it opens on. Every reader of `def` (newCard, Add a condition, the builder) gets field
    units; toWire multiplies back. */
function cardDefault(dt: { value?: number; value2?: number; within?: number } | undefined, o: Opt | undefined): Entry['def'] {
  const scale = displayScale(o?.unit), v = (x: number | undefined) => (typeof x === 'number' ? x / scale : undefined);
  return { opt:o?.key || '', value:v(dt?.value) ?? 0, value2:v(dt?.value2) ?? '', within:dt?.within ?? 5 };
}

/** The choice of a category form, derived from the output's categories (EXEC-PINE-INDICATORS, the user 2026-11-23): the
    categories themselves (state_category), or every change from one category to another, from -> to (event_category_
    change); a 'multi' list the page edits as the flow lists are edited, its value the keys joined by LIST_SEP. */
export function categoryPick(o: CatalogOutput, spec: TestFormSpec): EntryParam | undefined {
  const cats = o.categories;
  if (!cats?.length || (spec.form !== 'state_category' && spec.form !== 'event_category_change')) return undefined;
  const set = spec.form === 'state_category';
  const options = set ? cats.map(c => c.key) : cats.flatMap(a => cats.filter(b => b.key !== a.key).map(b => `${a.key}>${b.key}`));
  const label = (k: string) => set ? cats.find(c => c.key === k)!.label : k.split('>').map(x => cats.find(c => c.key === x)!.label).join(' → ');
  return { key:set ? 'categories' : 'changes', label:set ? 'Categories' : 'Changes (from → to)', type:'multi', default:String(spec.defaults?.[set ? 'categories' : 'changes'] ?? ''),
    exclusive_min:false, integer:false, options, option_labels:Object.fromEntries(options.map(k => [k, label(k)])) };
}

function indicatorEntry(ind: CatalogIndicator, indicators: readonly CatalogIndicator[] = []): Entry {
  const opts: Opt[] = [];
  const valueOuts = ind.outputs.filter(o => o.tests.some(t => t.form === 'value' || t.form === 'event_value')).length;
  for (const o of ind.outputs) {
    // a price level's two gap tests, before its "Close above" ones (mockup box 4: after "% distance from", before "Close
    // above"), or after its other tests when it has none; not on a cumulative level, whose level depends on where the
    // history starts (its level tests are disabled, `history`)
    const gap = o.comparable_with === 'close' && !o.drawing_only && o.history_class !== 'cumulative' ? gapOpts(o.key, op => lineWords(ind, o, op)) : [];
    const at = o.tests.findIndex(t => t.form === 'state_level' || t.form === 'event_level');
    o.tests.forEach((spec, k) => { if (k === at) opts.push(...gap); for (const op of spec.ops) {
      const kind = kindOf(spec.form), given = spec.labels?.[op], labelled = !!given;
      const label = given || optLabel(ind, o, spec, op, valueOuts);
      const valued = spec.form === 'value' || PCT_FORMS.includes(spec.form) || spec.form === 'event_value' || spec.form === 'state_value';
      opts.push({
        key:`${spec.form}|${o.key}|${op}`, label, kind, form:spec.form, output:o.key, with_output:spec.with_output, op,
        value:!valued ? 'none' : (spec.form === 'state_value' || spec.form === 'event_value') && (labelled || spec.defaults?.value != null) ? 'fixed' : 'input',
        between:op === 'between', within:kind === 'event',
        unit:PCT_FORMS.includes(spec.form) ? '%' : o.unit || null, defaults:spec.defaults || {},
        ...(categoryPick(o, spec) ? { pick:categoryPick(o, spec) } : {}),
      });
    } });
    if (at < 0) opts.push(...gap);
    for (const d of o.disabled_tests || []) for (const op of ['gt', 'lt'] as TestOp[])
      opts.push({ key:`${d.form}|${o.key}|${op}`, label:cap(OPLABEL[op]), kind:kindOf(d.form), form:d.form, output:o.key, op, value:'input', between:false, within:false, unit:o.unit, defaults:{}, disabled:d.reason });
  }
  const dt = ind.overlay?.default_test;
  const defOpt = (dt && opts.find(x => x.form === dt.form && x.output === dt.output && x.op === dt.op && !x.disabled)) || opts.find(x => !x.disabled);
  const short = shortOf(ind);
  return {
    key:ind.id, kind:'indicator', group:ind.category, label:ind.name, short, xid:ind.id, ...(ind.collections?.length ? { collections:ind.collections } : {}),
    desc:(ind as any).description || `${ind.name} (${ind.id}).`,
    params:withOptionLabels(ind.params, indicators), opts,
    def:cardDefault(dt, defOpt),
    available:opts.some(o => !o.disabled), availability:'AVAILABLE', reason:opts.some(o => !o.disabled) ? null : 'No test is offered for this indicator.',
    synonyms:ind.synonyms || [],
    history:ind.history_class === 'cumulative' ? 'Level depends on where history starts; only relative tests are offered.' : null,
    indicator:ind,
  };
}

function metricEntry(m: CatalogMetric, kind: 'metric' | 'fundamental', indicators: readonly CatalogIndicator[] = []): Entry {
  const opts: Opt[] = [];
  const pattern = m.kind === 'pattern';
  for (const t of m.tests) {
    if (t === 'value') for (const op of ['gt', 'lt', 'between'] as TestOp[])
      opts.push({ key:`metric|value|${op}`, label:cap(OPLABEL[op]), kind:'value', form:'metric', op, value:'input', between:op === 'between', within:false, unit:m.unit, defaults:{} });
    else if (pattern) opts.push({ key:`metric|${t}|on`, label:t === 'event' ? 'Detected (event)' : 'Detected', kind:t, form:'metric', op:'gt', value:'none', between:false, within:t === 'event', unit:null, defaults:{} });
    else for (const op of (t === 'event' ? ['crosses_above', 'crosses_below'] : ['gt', 'lt']) as TestOp[])
      opts.push({ key:`metric|${t}|${op}`, label:cap(OPLABEL[op] || op), kind:t, form:'metric', op, value:'input', between:false, within:t === 'event', unit:m.unit, defaults:{} });
  }
  const available = m.availability === 'AVAILABLE';
  const def = (m as any).default_test as { op?: string; test?: string; value?: number; value2?: number; within?: number } | undefined;
  // a pattern's default names its test only (state or event, no operator): it opens on that test (ERRORS M398)
  const defOpt = (def && opts.find(o => (def.op === undefined ? pattern : o.op === def.op) && (!def.test || o.kind === def.test))) || opts[0];
  return {
    key:m.id, kind, group:kind === 'fundamental' ? 'Fundamental' : GROUP_OF_METRIC(m.group, m.kind),
    label:(m as any).label || (m as any).name || m.id, short:(m as any).short || (m as any).label || m.id,
    desc:m.interpretation || m.formula || '',
    params:withOptionLabels(m.params || [], indicators), opts,
    def:cardDefault(def, defOpt),
    available, availability:m.availability, reason:available ? null : (m.reason || 'Not available.'),
    synonyms:(m as any).synonyms || [], history:null, metric:m, metricKind:m.kind, ...(m.side ? { side:m.side } : {}),
  };
}

/* ---- the Terminal's flow indicators (EXEC-SCREENER-FLOW-CANDLES P5c; verification/screener/P5_FLOW.md sections 1, 2
   and 4): an entry per catalog metric that carries `flow`, with the Terminal's own parameters (the catalog's flow.params,
   the kinds that only draw left out, as the core's flowmetrics.ts conditionParams), one condition per output and test
   the output's kind takes (the operators block's not_on, OPERATORS.md section 4), and the universal operators. Nothing
   here names an indicator: every rule is read from the catalog's parameters, outputs, kinds and depth. ------------ */

/** An int parameter that counts sessions read back (a window, a baseline, a length, a look-back, the recent sessions; its label or
    key says so): the indicator's depth grows with it, one session per session (K1; the core's depth probe
    gives exactly that for every such parameter of the registry the indicator reads at that setup). */
const SESSION_PARAM = /\b(days?|sessions?|candles|window|baseline|length|look-?back|recent)\b/i;
/** The kinds whose values are whole numbers, where "=" and "!=" apply (K7, user 2026-11-07: a day count, a 0/1 signal,
    a broker count): the operators block's own `whole` flag on a type where the catalog gives one, else these. */
const WHOLE_KINDS: readonly string[] = ['D', 'F', 'B'];
export const wholeKind = (ops: CatalogOperators | undefined, kind: string | null | undefined): boolean => {
  if (!kind) return false;
  const t = ops?.types?.[kind] as { whole?: boolean } | undefined;
  return typeof t?.whole === 'boolean' ? t.whole : WHOLE_KINDS.includes(kind);
};
/** Whether a test of the operators block takes a series of this output type (its not_on; not_against_value for a cross
    of a fixed value, the only cross the page builds) */
export function testTakes(ops: CatalogOperators | undefined, key: string, type: string | null | undefined, againstValue = false): boolean {
  if (!ops || !type) return true;
  const t = ops.tests.find(x => x.key === key) as (CatalogOperators['tests'][number] & { not_against_value?: string[] }) | undefined;
  if (!t) return false;
  return !(t.not_on || []).includes(type) && !(againstValue && (t.not_against_value || []).includes(type));
}

const words = (k: string) => cap(k.replace(/_/g, ' '));
/** a flow output's words: the Terminal's own (the catalog's label, "FA", "Volume z-score"; EXEC-ALPHA-GROUP, the user
    2026-12-06: "font FA harusnya CAPS."), else its key's ("Buy", "Net") */
const outWords = (f: CatalogFlow, k: string) => f.outputs.find(o => o.key === k)?.label || words(k);
/** the choice of brokers a parameter belongs to, as the Terminal shows them (flowIndicators.ts topnOnly): Top N and its ranking
    with the Top-N cohort, the broker list with the selected ones. A card named "Top N 3" over all brokers, which no top 3
    decides (ERRORS M1107) */
function scopeWhen(f: CatalogFlow, key: string): Record<string, string[]> | undefined {
  const m = /^(.*?)(top|rank|ranking|brokers)$/.exec(key), scope = m && f.params.find(q => q.key === `${m[1]}scope`);
  if (!m || !scope || (m[1] && !m[1].endsWith('_'))) return undefined;
  const want = m[2] === 'brokers' ? 'selected' : 'topn', has = (scope.options || []).some(o => String(Array.isArray(o) ? o[0] : o) === want);
  return has ? { [scope.key]:[want] } : undefined;
}
/** A flow indicator's condition parameters as the page edits them (the kinds that only draw are not among them). */
function flowParamsOf(f: CatalogFlow, w: BrokerWindow | null | undefined): EntryParam[] {
  const out: EntryParam[] = [];
  for (const q of f.params) {
    if (!q.condition || q.default === undefined) continue;
    const filled = (q as { filled?: unknown }).filled;   // the Backtest page's (EntryParam.filled)
    const label = q.label || q.key, base = { key:q.key, label, exclusive_min:false, integer:false,
      ...(q.when ? { when:q.when } : {}), ...(q.of ? { of:q.of } : {}), ...(scopeWhen(f, q.key) ? { shownWith:scopeWhen(f, q.key) } : {}), ...(q.lines ? { lines:q.lines } : {}), ...(q.bands ? { bands:q.bands } : {}),
      ...(typeof filled === 'number' || typeof filled === 'string' || typeof filled === 'boolean' ? { filled } : {}) };
    const opts = (q.options || []) as (string | [string, string])[];
    const values = opts.map(o => String(Array.isArray(o) ? o[0] : o));
    const labels: Record<string, string> = Object.fromEntries(opts.filter((o): o is [string, string] => Array.isArray(o)).map(o => [String(o[0]), String(o[1])]));
    const ol = Object.keys(labels).length ? { option_labels:labels } : {};
    const range = { ...(q.min != null ? { min:q.min } : {}), ...(q.max != null ? { max:q.max } : {}) };
    switch (q.kind) {
      case 'int': out.push({ ...base, type:'integer', integer:true, default:Number(q.default), step:1, ...range, sessions:SESSION_PARAM.test(`${q.key} ${label}`) }); break;
      case 'num': out.push({ ...base, type:'number', default:Number(q.default), ...range }); break;
      case 'select': out.push({ ...base, type:'enum', default:String(q.default), options:values, ...ol }); break;
      case 'bool': out.push({ ...base, type:'boolean', default:q.default === true }); break;
      case 'multi': out.push({ ...base, type:'multi', default:(Array.isArray(q.default) ? q.default : []).map(String).join(LIST_SEP), options:values, ...ol, wire:q.default }); break;
      case 'date': out.push({ ...base, type:'date', default:typeof q.default === 'string' && q.default ? q.default : 'view', dates:{ first:w?.first ?? null, last:w?.last ?? null } }); break;
      case 'brokers': out.push({ ...base, type:'brokers', default:Array.isArray(q.default) ? q.default.map(String).join(LIST_SEP) : '', wire:q.default, count:{ min:q.min ?? 0, max:q.max ?? null }, ...((q as { typed?: boolean }).typed ? { typed:true } : {}) }); break;
    }
  }
  return out;
}

/** One output of a flow indicator at a setup: its key and words, its kind of OPERATORS.md section 4 (the catalog's
    kind: a letter, {kind, unit}, or following a select parameter), its unit as the core names the series' unit (a
    price level is 'price', comparable with the close; else the kind's or the indicator's unit), and whether the setup
    draws it (why not, in words, when it does not). */
export interface FlowOutput { key: string; label: string; kind: string; unit: string; comparable: 'close' | null; drawn: boolean; why: string | null;
  /** EXEC-FL-SD-REF: a reference test (the catalog's output `ref`: where series `of` is against its Reference line) */
  ref?: { of: string; test: 'above' | 'below' | 'out' } }
/** an output's kind and unit at a setup (the core's flowmetrics.ts outputKind, on the catalog's kind spec) */
export function flowKindAt(f: CatalogFlow, spec: unknown, params: ParamMap): { kind: string; unit: string } | null {
  let s = spec as any;
  for (let i = 0; i < 3 && s && typeof s === 'object' && typeof s.by === 'string'; i++) s = s[String(params[s.by])];
  if (typeof s === 'string') return { kind:s, unit:f.unit };
  if (s && typeof s === 'object' && typeof s.kind === 'string') return { kind:s.kind, unit:String(s.unit ?? f.unit) };
  return null;
}
/** Why a setup does not draw an output, or null when it does (the Terminal's own rules, as the core's flowmetrics.ts
    seriesKeyOf refuses them, read from the catalog's parameters): a select whose options name two or more of the
    outputs (Side: Buy, Sell, Both) draws the one it names, or all of them for an option that names none (Both); a
    switch named as an output (the cohort total) draws it when on; one line per broker (an output named lines) is one
    series only with exactly one broker named. */
function notDrawn(e: Entry, key: string, params: ParamMap): string | null {
  const keys = e.flow!.outputs.map(o => o.key);
  // EXEC-FL-SD-REF: a reference test is read only while the Reference line names a line (a band, for "outside")
  const rt = e.flow!.outputs.find(o => o.key === key)?.ref, line = rt && e.params.find(p => p.key === 'ref');
  if (rt) { const why = notDrawn(e, rt.of, params); if (why) return why }   // its series first (a side)
  if (rt && line) {
    const ok = (line.options || []).filter(v => v !== String(line.default) && (rt.test !== 'out' || (line.bands || []).includes(v)));
    if (!ok.includes(String(params[line.key] ?? line.default)))
      return `${outWords(e.flow!, key)} is read only with ${line.label || line.key} ${ok.map(v => optionText(line, v)).join(' or ')}: choose one of its conditions ("Above the ${line.lines?.[ok[0]] ?? 'line'}"), or read ${outWords(e.flow!, rt.of)}.`;
  }
  for (const p of e.params) {
    const opts = p.options || [];
    if (p.type === 'enum' && opts.filter(o => keys.includes(o)).length >= 2 && opts.includes(key)) {
      const v = String(params[p.key]);
      if (v !== key && keys.includes(v)) {
        const all = opts.filter(o => !keys.includes(o)).map(o => optionText(p, o));
        return `${outWords(e.flow!, key)} is drawn only with ${p.label || p.key} ${[optionText(p, key), ...all].join(' or ')}: set it, or read ${outWords(e.flow!, v)}.`;
      }
    }
    if (p.type === 'boolean' && p.key === key && params[p.key] !== true) return `${outWords(e.flow!, key)} is drawn only with ${p.label || p.key} on: switch it on, or read another line.`;
  }
  if (key === 'lines') {
    const b = e.params.find(p => p.type === 'brokers');
    if (b && listOf(params[b.key]).length !== 1) return `${outWords(e.flow!, key)} draws one line per broker and a condition reads one: name exactly one broker in ${b.label || b.key} (right: YP; wrong: none, or YP, AK).`;
  }
  return null;
}
/** The outputs of a flow entry at a setup (the card's parameters; the catalog defaults when none are given). */
export function flowOutputs(e: Entry, params: ParamMap = defaultParams(e)): FlowOutput[] {
  const f = e.flow; if (!f) return [];
  // EXEC-FL-SD-REF: the reference tests are no lines of their own (an indicator with one series stays one line)
  const multi = f.outputs.filter(o => !o.ref).length > 1;
  return f.outputs.map(o => {
    const k = flowKindAt(f, o.kind, params), why = k ? notDrawn(e, o.key, params) : `${outWords(f, o.key)} has no series at this setup.`;
    const level = k?.kind === 'H';
    return { key:o.key, label:multi || o.ref ? outWords(f, o.key) : e.short || e.label, kind:k?.kind ?? '', unit:level ? 'price' : k?.unit ?? f.unit, comparable:level ? 'close' : null, drawn:!why, why,
      ...(o.ref ? { ref:o.ref } : {}) };
  });
}
/** The sessions of broker data a flow indicator reads back at a setup (K1), as a hint: the catalog's depth at its
    defaults (the worker's own figure), plus the change of each session-count parameter, which a select, a capped
    baseline or a run limit can make wrong; null when the catalog does not know it. The worker is the one authority
    (its refusal LIMIT_EXCEEDED broker_depth is shown on the card that reads too far): the page never refuses by it. */
export function flowOwnDepth(e: Entry, params: ParamMap = defaultParams(e), output?: string): number | null {
  const f = e.flow; if (!f || typeof f.depth !== 'number') return null;
  // EXEC-FL-SD-REF: with a Reference line chosen (a reference condition) the card reads its reference test, whose sessions at
  // the defaults the catalog gives per choice (ref_depth); a number shown only with another choice reads nothing
  const line = e.params.find(p => p.key === 'ref'), rd = line ? f.ref_depth?.[String(params[line.key] ?? line.default)] : undefined;
  let d = typeof rd === 'number' ? rd : f.depth;
  // an output that reads another number of sessions than the entry's own (ERRORS M1493; the core's flowmetrics.ts OutputDepth, a module this page never
  // imports); a reference test by the output it tests
  const own = output && (f as { output_depth?: Record<string, number> }).output_depth?.[f.outputs.find(o => o.key === output)?.ref?.of ?? output];
  if (typeof own === 'number') d += own - f.depth;
  for (const p of e.params) if (p.sessions && whenHolds(p, params, e.params)) { const v = params[p.key], d0 = p.default; if (typeof v === 'number' && Number.isFinite(v) && typeof d0 === 'number') d += v - d0 }
  return Math.max(1, d);
}
/** The sessions an operator and its test may still read on a flow series at this setup (K1, OPERATORS.md section 3:
    the indicator's own sessions plus the operator's N, length or within are at most the loaded broker sessions), as a
    hint (flowOwnDepth); null when not known or not a flow entry. */
export function flowBudget(e: Entry, params: ParamMap = defaultParams(e), output?: string): number | null {
  const own = flowOwnDepth(e, params, output);
  return own == null || !e.flow ? null : e.flow.sessions - own;
}
/** The sessions left at the catalog's own setup, where the depth is the worker's figure: what the page may leave out of
    its lists (a measure or a test over sessions that cannot fit); null at any other setup (the worker judges it). */
export function flowExactBudget(e: Entry, params: ParamMap = defaultParams(e), output?: string): number | null {
  return e.flow && e.params.every(p => isDefP(p, params[p.key])) ? flowBudget(e, params, output) : null;
}
/** The broker sessions the Screener holds: the hard maximum of a session field on a flow series (none fits beyond it). */
export const flowSessions = (e: Entry): number | null => e.flow ? e.flow.sessions : null;
/** The data a flow entry reads (ERRORS M1403: each has its own sessions and last date), and its words */
export const flowDataOfEntry = (e: { flow?: { needs?: FlowNeed } | undefined } | null | undefined): FlowData => e?.flow?.needs ?? 'broker';
export const flowWords = (e: Entry): string => FLOW_DATA_WORDS[flowDataOfEntry(e)];
/** Why a condition is not offered at a setup, or undefined (ERRORS M1404): its own reason at every setup (`disabled`), or a
    flow condition whose sessions there (flowOwnDepth, what it pins set, plus what the test reads itself) are more than the
    broker sessions held. Read at the card's parameters: Unexplained Move at its baseline of 55 fills all 60 sessions and has
    no room for a Reference line or a cross, at a baseline of 30 it has. The words name the numbers to lower. */
export function optOff(e: Entry, o: Opt, params: ParamMap = defaultParams(e)): string | undefined {
  if (o.disabled || !o.reads || !e.flow) return o.disabled;
  const at = withPins(e, params, o.key), own = flowOwnDepth(e, at, o.output), S0 = e.flow.sessions;
  if (own == null || own + o.reads.more <= S0) return undefined;
  const lower = shownParams(e, at, o.output ? [o.output] : []).filter(p => p.sessions && typeof at[p.key] === 'number' && (at[p.key] as number) > (p.min ?? 1)).map(p => p.label || p.key);
  return `The Screener holds the last ${S0} sessions of ${flowWords(e)} and ${e.label}${o.reads.what ? ` ${o.reads.what}` : ''} reads ${own + o.reads.more} at these settings, more than it holds, so this condition is not offered${lower.length ? ` until ${lower.join(' or ')} is lower` : ''}.`;
}
/** The hint of a session field on a flow series (OPERATORS.md section 5: the field shows its maximum for that
    indicator): about how many sessions of broker data the setup leaves; the worker refuses beyond what it reads. */
export function depthHint(left: number | null, words: string = FLOW_DATA_WORDS.broker): string {
  return left == null ? '' : left < 1 ? `about no session of ${words} left at this setup` : `about ${left} session${left === 1 ? '' : 's'} of ${words} left at this setup`;
}
/** The words of a flow entry's broker choice rule (the core's flowmetrics.ts emptyChoice: a scope of selected brokers
    names at least one), where the entry has that scope: param key -> message. */
export function flowSetupErrors(e: Entry, params: ParamMap): Record<string, string> {
  const out: Record<string, string> = {};
  for (const p of e.params) {
    if (p.type !== 'brokers') continue;
    // the scope beside the list (its own prefix: brokers and scope, num_brokers and num_scope); without one the core
    // judges the list itself
    const scope = p.key.endsWith('brokers') ? e.params.find(x => x.key === `${p.key.slice(0, -'brokers'.length)}scope` && x.type === 'enum') : undefined;
    // an empty list: none typed where the Terminal's default is a list (a default token such as the top holders is not one)
    const empty = !listOf(params[p.key]).length && (params[p.key] !== p.default || Array.isArray(p.wire));
    if (scope && empty && params[scope.key] === 'selected')
      out[p.key] = `${p.label || p.key}: ${scope.label || scope.key} is ${optionText(scope, 'selected')}, so name at least one broker, or choose another scope (right: YP; wrong: none).`;
  }
  return out;
}

function flowEntry(m: CatalogMetric, cat: CatalogResponse): Entry {
  const f = m.flow!, w = cat.data.broker_window ?? null, ops = cat.operators;
  const base: Entry = { ...metricEntry(m, 'metric', cat.indicators), params:flowParamsOf(f, w), flow:f, window:w, opts:[], ...(ops ? { ops } : {}),
    ...(f.collections?.length ? { collections:f.collections } : {}) };
  const outs = flowOutputs(base), multi = outs.filter(o => !o.ref).length > 1;
  const opts: Opt[] = [];
  for (const o of outs) {
    if (o.ref) continue;                   // a reference test is read through its own conditions (below)
    // a price level (its kind compares with the close): the close above or below it, as an indicator's level is offered
    // ("Close above SMA"), where the catalog's operators compare the output with the close (a measure with a second
    // series that its kind takes); read at the stock's broker data date, both sides (P10 a; the card says so)
    if (o.comparable && ops?.measures.some(m => m.second && !m.not_on.includes(o.kind))) for (const op of ['gt', 'lt'] as TestOp[])
      opts.push({ key:`flow_level|${o.key}|state|${op}`, label:`${cap(o.comparable)} ${op === 'gt' ? 'above' : 'below'} ${o.label}`, kind:'state', form:'state_level', output:o.key, op,
        value:'none', between:false, within:false, unit:o.unit, defaults:{} });
    // EXEC-ALERT-LINE-GAP step 6: a price level's gap tests (gapOpts), as an indicator's; read at the stock's broker data
    // date, the newest line (decision 8; P10 a), where the sessions of Std dev fit the broker sessions held (K1: the worker
    // judges a setup, its refusal shown on the card)
    if (o.comparable === 'close') opts.push(...gapOpts(o.key, () => o.label));
    const label = (op: TestOp) => multi ? `${o.label} ${OPLABEL[op]}` : cap(OPLABEL[op]);
    const add = (kind: TestKind, op: TestOp) => opts.push({ key:`flow|${o.key}|${kind}|${op}`, label:label(op), kind, form:'metric', output:o.key, op, value:'input',
      between:op === 'between', within:kind === 'event', unit:o.unit, defaults:{}, reads:kind === 'event' ? { more:1, what:'and the session before' } : { more:0, what:'' } });
    if (testTakes(ops, 'value', o.kind)) { add('value', 'gt'); add('value', 'lt') }
    if (testTakes(ops, 'range', o.kind)) add('value', 'between');
    // a cross reads the session before as well, and at least one session of `within` (K1): optOff
    if (testTakes(ops, 'cross', o.kind, true)) { add('event', 'crosses_above'); add('event', 'crosses_below') }
  }
  /* EXEC-FL-SD-REF (the user 2026-12-15: "ya, termasuk diatas percentile dan average line juga"; "di luar pita SD"): each
     series against each line of its Reference line, the condition setting the line's choice itself (`pin`): above and
     below the Average line and the Percentile line, and above, below and outside the SD band (a band's tests: above its
     upper line, below its lower line, either). Read from the catalog (the outputs' `ref`, the choice's `lines` and
     `bands`), never listed. A 0/1 test read as > 0.5, as the category forms are (forms.ts toWire). */
  const line = base.params.find(p => p.key === 'ref' && p.lines);
  // per series, per line (Average, Percentile, SD band), its tests (above, below, outside)
  if (line) for (const s0 of outs.filter(x => !x.ref)) for (const v of line.options || []) for (const o of outs.filter(x => x.ref?.of === s0.key)) {
    const words = line.lines?.[v], band = (line.bands || []).includes(v);
    if (!words || !o.ref || (o.ref.test === 'out' && !band)) continue;
    const of = outs.find(x => x.key === o.ref!.of), what = `${o.ref.test === 'out' ? 'Outside' : o.ref.test === 'above' ? 'Above' : 'Below'} the ${words}`;
    // K1: a line whose sessions do not fit the broker sessions held at the card's setup is shown, not offered, with why
    // (optOff): the worker would refuse it
    opts.push({ key:`flow_ref|${o.key}|${v}`, label:multi && of ? `${of.label} ${what[0].toLowerCase()}${what.slice(1)}` : what, kind:'value', form:'metric', output:o.key, op:'gt', value:'fixed',
      between:false, within:false, unit:null, defaults:{ value:0.5 }, pin:{ [line.key]:v }, reads:{ more:0, what:`with its ${words}` } });
  }
  // the parameters a condition pins are no fields (withPins, shownParams)
  const params = base.params.map(p => opts.some(o => o.pin && p.key in o.pin) ? { ...p, pinned:true } : p);
  // the entry opens on its own conditions, never on a Reference line's (an entry with none of its own opens on the operator)
  const first = opts.find(x => !x.pin && outs.find(o => o.key === x.output)?.drawn) ?? opts.find(x => !x.pin);
  // "within" opens on what every cross that is offered has room for
  const within = Math.min(5, ...opts.filter(o => o.within && !optOff(base, o)).map(o => flowBudget(base, undefined, o.output) ?? 5));
  const usable = opts.length > 0 || (!!ops && outs.some(o => o.drawn));
  return { ...base, params, opts, def:{ opt:first?.key || '', value:0, value2:'', within },
    ...(base.available && !usable ? { available:false, availability:'REQUIRES_DATA' as Availability, reason:'No test is offered on this flow indicator here yet.' } : {}) };
}

/** Every entry of the catalog, indicators first (registry order), then metrics, then fundamentals. */
export function entriesOf(cat: CatalogResponse): Entry[] {
  return [
    ...cat.indicators.map(ind => { const e = indicatorEntry(ind, cat.indicators); if (cat.operators) e.ops = cat.operators; return e }),
    // a pattern is a 0/1 signal: the operators' window tests count the sessions it is detected (operators.ts isSignal)
    ...cat.metrics.map(m => m.flow ? flowEntry(m, cat) : { ...metricEntry(m, 'metric', cat.indicators), ...(m.kind === 'pattern' && cat.operators ? { ops:cat.operators } : {}) }),
    ...cat.fundamentals.map(m => metricEntry(m, 'fundamental', cat.indicators)),
  ];
}
export const byGroup = <T extends { group: string }>(list: T[]) => [...list].sort((x, y) => GORD.indexOf(x.group) - GORD.indexOf(y.group));

/** The adder's and browser's search words of an entry (prototype drawSuggest; EXEC-TERMINAL-REFINE R18, the user
    2026-12-15: one search for the Screener, the Terminal and the Backtest, shared/indicator-search.ts): its label, short
    name, code, the registry key and the names of an indicator's lines ("ADX", "+DI", "−DI"), the catalog's synonyms, the
    heading of its group as the page shows it (GHEAD: "candlestick" or "pattern" finds the candlestick patterns, "flow" or
    "bandarmology" the flow entries, "momentum" the momentum indicators; QA of unit C item 3), its collections and a
    pattern's side ("bullish", "bearish"), and last its description. The Backtest's condition window reads the same
    words (backtest/src/condwin.ts). */
export const entryFields = (e: Entry): SearchFields => ({
  name:e.label, short:e.short, id:e.key, key:e.indicator?.key ?? null,
  outputs:e.indicator ? e.indicator.outputs.map(o => o.label) : [],
  synonyms:e.synonyms,
  groups:[GHEAD(e.group), ...(e.collections || []), e.side ?? ''],
  text:[e.desc],
});
/** an entry's search words, prepared once per entry */
export const entrySearch = searchCache(entryFields);
/** whether an entry matches the typed text (every entry for none); the rank orders the list (add-condition.ts listItems) */
export function matches(e: Entry, q: string): boolean {
  return !q.trim() || searchRank(entrySearch(e), q) > 0;
}

/** Default parameters of an entry, as a full map. */
export const defaultParams = (e: Entry): ParamMap => Object.fromEntries(e.params.map(p => [p.key, p.default])) as ParamMap;
/** A parameter equals its default (the prototype's isDefP, by value, not by string). */
export const isDefP = (p: EntryParam | CatalogParam, v: ParamValue | undefined) => v === undefined || String(v) === String(p.default);

const BROKER_CODE = /^[A-Z0-9]{1,6}$/, ISO_DATE = /^\d{4}-\d{2}-\d{2}$/;
const isIsoDate = (s: string) => ISO_DATE.test(s) && !Number.isNaN(Date.parse(s + 'T00:00:00Z')) && new Date(s + 'T00:00:00Z').toISOString().slice(0, 10) === s;
/** Check one parameter value against the catalog (report 9.2: invalid input is refused in place with the field and
    the allowed range, never rounded or ignored). Returns the error text or null. A flow indicator's list, anchor date
    and broker codes by the Terminal's rules (flowRegistry.json; the core's flowmetrics.ts checkParam), each message
    with a right and a wrong example. */
export function paramError(p: EntryParam, v: ParamValue): string | null {
  if (p.type === 'multi') {
    const l = listOf(v), all = p.options || [];
    if (!l.length) return `Pick at least one of ${all.map(x => optionText(p, x)).join(', ')}.`;
    if (l.some(x => !all.includes(x)) || new Set(l).size !== l.length) return `Pick each of ${all.map(x => optionText(p, x)).join(', ')} at most once.`;
    return null;
  }
  if (p.type === 'date') {
    if (v === 'view') return null;
    const w = p.dates;
    if (typeof v !== 'string' || !isIsoDate(v)) return `Enter a date (YYYY-MM-DD), or leave it empty for the first session of the broker data${w?.first ? ` (right: ${w.first}; wrong: last week)` : ''}.`;
    if (w?.first && w.last && (v < w.first || v > w.last)) return `Pick a date inside the broker data the Screener holds, ${w.first} to ${w.last} (right: ${w.first}; wrong: a date before ${w.first}).`;
    return null;
  }
  if (p.type === 'brokers') {
    const l = listOf(v);
    if (!l.length) return null;                                     // the Terminal's default
    /* EXEC-FL-UPDATE: a typed list, the shared rule's words (shared/broker-entries.ts listProblem: what is wrong, the rule, an example) */
    if (p.typed) { const why = listProblem(l, c => BROKER_CODE.test(c)); if (why) return `The list ${why}.`; const c = p.count;
      if (c?.max != null && l.length > c.max) return `Name at most ${c.max} brokers or groups.`; return null }
    if (l.some(x => !BROKER_CODE.test(x))) return 'Enter broker codes of up to 6 letters or digits, separated by commas (right: YP, AK; wrong: Mirae).';
    if (new Set(l).size !== l.length) return 'Name each broker once (right: YP, AK; wrong: YP, YP).';
    const c = p.count;
    if (c && l.length < c.min) return `Name at least ${c.min} broker${c.min === 1 ? '' : 's'}.`;
    if (c?.max != null && l.length > c.max) return `Name at most ${c.max} brokers (right: ${['YP', 'AK', 'CC', 'PD', 'XL', 'NI'].slice(0, c.max).join(', ')}; wrong: one more).`;
    return null;
  }
  if (p.type === 'enum') return (p.options || []).includes(String(v)) ? null : `Pick one of ${(p.options || []).map(x => optionText(p, x)).join(', ')}.`;
  if (p.type === 'boolean') return typeof v === 'boolean' ? null : 'Pick true or false.';
  if (typeof v !== 'number' || !Number.isFinite(v)) return 'Enter a number.';
  if ((p.integer || p.type === 'integer') && !Number.isInteger(v)) return 'Enter a whole number.';
  if (p.min != null && (p.exclusive_min ? v <= p.min : v < p.min)) return p.exclusive_min ? `Must be above ${p.min}.` : `Must be at least ${p.min}.`;
  if (p.max != null && v > p.max) return `Must be at most ${p.max}.`;
  return null;
}
export const rangeText = (p: EntryParam | CatalogParam) => p.type === 'date' ? ((p as EntryParam).dates?.first ? `${(p as EntryParam).dates!.first} to ${(p as EntryParam).dates!.last}` : '')
  : p.type === 'enum' || p.type === 'boolean' || p.type === 'multi' || p.type === 'brokers' ? ''
  : `${p.min != null ? (p.exclusive_min ? `> ${p.min}` : `≥ ${p.min}`) : ''}${p.min != null && p.max != null ? ', ' : ''}${p.max != null ? `≤ ${p.max}` : ''}`;

/* EXEC-SCREENER-V21 (integration, data audit D-1): how a value of an entry's test is written, from the catalog (the
   output's unit and display_unit, the test form, a metric's unit), never from the wire's coarse Cell.unit, which says
   'dimensionless' for a percent distance, ROC, ATR % and historical volatility (core transforms.ts pct_distance). */
/** The format of the value an option reads (`form` value / value_pct_distance / value_band_position / metric). */
export function formatOfOpt(e: Entry | undefined, o: Opt | undefined): ValueFormat {
  if (!e) return formatOfMetric(o?.unit);
  // a flow output: its own unit at the catalog's setup (an amount in rupiah, a percent, a day count, a price level)
  if (e.flow) return formatOfMetric(o?.unit ?? flowOutputs(e)[0]?.unit ?? e.metric?.unit);
  if (e.kind === 'indicator') {
    const out = e.indicator?.outputs.find(x => x.key === o?.output) ?? e.indicator?.outputs[0];
    return formatOfOutput(out?.unit, out?.display_unit, o?.form);
  }
  return formatOfMetric(e.metric?.unit ?? o?.unit);
}
/** The format of a STATE side: the series the option compares (a price level for a moving average or a band). */
export function formatOfSide(e: Entry | undefined, o: Opt | undefined): ValueFormat {
  if (e?.kind !== 'indicator') return formatOfMetric(e?.metric?.unit ?? o?.unit);
  const out = e.indicator?.outputs.find(x => x.key === o?.output) ?? e.indicator?.outputs[0];
  return formatOfOutput(out?.unit, out?.display_unit, null);
}
