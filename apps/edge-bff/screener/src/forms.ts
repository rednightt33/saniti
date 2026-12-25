/* A condition card as the page keeps it, and its wire form (report API CONTRACT 8.5 tests and metric references;
   contract.ts TestForm, the 14 forms of report 6.9.1). toWire builds the ConditionDef the worker validates; fromWire
   maps a wire condition (a preset's, a saved screen's, a My metric's) back onto a card. A wire condition the page
   cannot map is kept as it is (a "raw" card): it runs, it can be switched off or removed, never edited or changed
   silently (report 9.5 "nothing is adjusted silently"). Pure: no DOM, no formula. */
import type {
  ConditionDef, IndicatorRef, MetricRef, ParamMap, ParamValue, Side, Test, TestOp, ValueTest,
} from './core/contract.ts';
import { defaultParams, displayScale, flowSessions, flowSetupErrors, flowWords, formatOfOpt, isDefP, LIST_SEP, listOf, OPLABEL, optionText, optOff, shownParams, testTakes, whenHolds, withPins, type Entry, type EntryParam, type Opt } from './entries.ts';
import type { ValueFormat } from './format.ts';
import { GAP_N, GAP_UNITS, type GapUnit } from '../../shared/alert-words.ts';   // EXEC-ALERT-LINE-GAP: the units and sessions the alert dialog offers
import { isSignal, opErrors, opFromTest, opShort, opTest, opText, seriesList, seriesOf, signalInner, testsFor, type OpState } from './operators.ts';
import { onTimeframe } from '../../shared/bar-words.ts';   // ERRORS M632: an intraday condition counts bars, not sessions

export interface Card {
  id: string;                  // ^[0-9a-z]{1,6}$, unique in the screen
  on: boolean;
  entry: string | null;        // Entry.key; null = a raw card (wire kept as is)
  params: ParamMap;            // the entry's parameters, every key present
  opt: string;                 // Opt.key
  value: number | ''; value2: number | ''; within: number | '';
  second: ParamMap;            // the second instance's parameters (state_instance / event_instance)
  pick?: string;               // a category form's choice (Opt.pick): category keys or from>to changes joined by LIST_SEP
  /** EXEC-ALERT-LINE-GAP step 6 (ALERT_LINE_GAP_MOCKUP box 4): a "Close above / below <line> by" card's unit of its amount
      (the transform gap's `unit`: price, pct, sd; 'pct' unless chosen) and, in Std dev, the sessions of the spread (5 to
      250, 20 unless chosen); set only on such a card (newCard), its amount in `value` */
  gapUnit?: GapUnit; gapN?: number | '';
  label?: string;
  metric?: { item_id: string; name: string; params: ParamMap };   // a My metric link (prototype c.m / mName / mp)
  raw?: Test;                  // a raw card's wire test
  rawName?: string;            // a raw card's name: the catalog's name of what its test reads (fromWire; never on the wire)
  review?: string[];           // needs_review fields of a loaded saved screen (report 9.5), shown, never adjusted
  /** a universal operator on the card's indicator (operators.ts, P3): the card's test is then the operator's; opt keeps
      the entry's default condition, so every reader of the card's option still finds one */
  op?: OpState;
  /** EXEC-MULTI-TIMEFRAME F4 (UD172 B): the card's own timeframe, set only when it is above the screen's base (state.ts
      S.timeframe); left out, the card reads the base. A card whose test reads a daily-only reference reads daily
      whatever this holds (core dailyonly.ts; timeframes.ts cardTf). */
  tf?: string;
}

/** Display scale of a value field by unit: IDR values are typed in Rp B, as the prototype's money fields. */
export { displayScale } from './entries.ts';   // kept in entries.ts, which builds the card defaults with it (no import cycle)
export const displayUnit = (unit: string | null | undefined) => {
  const u = (unit || '').toLowerCase();
  return u === 'idr' ? 'Rp B' : u === '%' || u === 'percent' || u === 'pct' ? '%' : u === 'x' || u === 'ratio' || u === 'multiple' ? '×' : u === 'days' || u === 'sessions' ? 'sessions' : '';
};

let uid = 0;
/** a fresh condition id not used by `taken` (base 36 of a counter: '1', '2', ... 'a', ...; contract CONDITION_ID) */
export function newCardId(taken: Iterable<string>): string {
  const used = new Set(taken);
  let id: string;
  do id = (++uid).toString(36); while (used.has(id) || id.length > 6);
  return id;
}

/** A card keeps its My metric link only while its parameters are the metric's (the builder and the Customize panel; the
    re-check of 2026-11-23, recheck2/NEW-2: the panel kept a link the builder drops). */
export const syncMetric = (c: Card) => { if (c.metric && JSON.stringify(c.metric.params) !== JSON.stringify(c.params)) delete c.metric };

/** A new card on an entry, at its default test (the overlay's default_test) and default parameters. */
export function newCard(e: Entry, taken: Iterable<string>, over: Partial<Card> = {}): Card {
  // a Reference line condition only when asked for (EXEC-FL-SD-REF): an entry with no condition of its own opens without one
  const opt = e.opts.find(o => o.key === (over.opt ?? e.def.opt)) || e.opts.find(o => !optOff(e, o) && !o.pin) || e.opts.find(o => !o.pin);
  return {
    // EXEC-FL-SD-REF: a condition that pins a parameter (a Reference line condition) sets it (entries.ts withPins)
    id:newCardId(taken), on:true, entry:e.key, params:withPins(e, { ...defaultParams(e), ...(over.params || {}) }, opt?.key), opt:opt?.key || '',
    value:over.value ?? e.def.value, value2:over.value2 ?? e.def.value2, within:over.within ?? e.def.within,
    second:{ ...defaultParams(e), ...(opt?.defaults ? pick(opt.defaults, e) : {}), ...(over.second || {}) },
    ...(opt?.pick ? { pick:over.pick ?? String(opt.pick.default ?? '') } : {}),
    ...(opt?.form === 'gap' ? { gapUnit:over.gapUnit ?? GAP_UNIT_DEFAULT, gapN:over.gapN ?? GAP_N.default } : {}),
    ...(over.metric ? { metric:over.metric } : {}), ...(over.op ? { op:{ ...over.op, margs:{ ...over.op.margs } } } : {}),
    ...(over.tf ? { tf:over.tf } : {}),
  };
}
/* ---- EXEC-ALERT-LINE-GAP step 6 (ALERT_LINE_GAP_MOCKUP box 4, approved 2026-12-18: "aight G thats good"): "Close above
   <line> by" and "Close below <line> by", on every line whose values are a price level (entries.ts gapOpts), are VALUE
   tests of the shared grammar's transform gap: above by X is gap >= X, below by X is gap <= -X, the amount never negative
   (the Terminal's alert dialog, alertModel.ts lineCondition, writes the same). ------------------------------------- */
/** the unit a new gap card opens in (the alert dialog's, and the catalog's default of gap's `unit`) */
export const GAP_UNIT_DEFAULT: GapUnit = 'pct';
/** One field of a gap card, as the Screener's card, its Add a condition window, the results header's editor and the
    Backtest's condition window draw it: "At least" the amount, its unit (Price, %, Std dev) and, only in Std dev, "Std
    dev over" N sessions. `k` is the card's own key (value, gapUnit, gapN). */
export interface GapField { k: 'value' | 'gapUnit' | 'gapN'; label: string; unit: string; v: number | string; def: number | string; options?: { v: string; t: string }[]; min?: number; max?: number; step: number | 'any' }
export function gapFields(e: Entry, c: Card): GapField[] {
  const unit = c.gapUnit ?? GAP_UNIT_DEFAULT;
  return [
    { k:'value', label:'At least', unit:'', v:c.value, def:e.def.value, min:0, step:'any' },
    { k:'gapUnit', label:'Unit', unit:'', v:unit, def:GAP_UNIT_DEFAULT, options:GAP_UNITS.map(u => ({ v:u.v, t:u.t })), step:'any' },
    ...(unit === 'sd' ? [{ k:'gapN' as const, label:'Std dev over', unit:'sessions', v:c.gapN ?? GAP_N.default, def:GAP_N.default, min:GAP_N.min, max:GAP_N.max, step:1 }] : []),
  ];
}
/** a gap card's fields as they leave its condition: an option that is not gap holds none (a choice belongs to its
    condition, as a category's); one that is keeps them, else the defaults */
export function gapOfOpt(o: Opt | undefined, c: Pick<Card, 'gapUnit' | 'gapN'>): Pick<Card, 'gapUnit' | 'gapN'> {
  return o?.form === 'gap' ? { gapUnit:c.gapUnit ?? GAP_UNIT_DEFAULT, gapN:c.gapN ?? GAP_N.default } : {};
}
/** The format of a card's cell value (cell-text.ts, the preview's summary): a gap card's in its unit (a price difference,
    a signed percent, standard deviations), any other card's by its condition (entries.ts formatOfOpt). */
export function formatOfCard(e: Entry | undefined, c: Card): ValueFormat {
  const o = e ? optOf(e, c) : undefined;
  if (o?.form !== 'gap') return formatOfOpt(e, o);
  return c.gapUnit === 'price' ? 'price_change' : c.gapUnit === 'sd' ? 'fraction' : 'pct_signed';
}
/** The amount of a gap card in words: "3%", "150", "2 std dev (20 sessions)" (an intraday condition's words count bars,
    condText) */
function gapAmountText(c: Card): string {
  const v = vtxt(c.value), u = c.gapUnit ?? GAP_UNIT_DEFAULT;
  return u === 'pct' ? `${v}%` : u === 'sd' ? `${v} std dev (${vtxt(c.gapN)} sessions)` : v;
}
/** Whether an indicator's gap card reads its line at the session before, as its "Close above / below" condition compares
    the close with it there (the output's price_compare_lag on that side: Donchian's bands, whose band of the session
    includes its own high or low; entries.ts lineWords says "(prior session)"); the core's gap reads the line it is given,
    so the card gives it lag(line, 1) */
const gapLagged = (e: Entry, o: Opt): boolean => !!e.indicator?.outputs.find(x => x.key === o.output)?.price_compare_lag?.[o.op === 'gt' ? 'gt' : 'lt'];
/** The VALUE test of a gap card on its line (an indicator's output or a flow indicator's): the price compared is the
    close, the level the line is drawn against (entries.ts gapOpts reads comparable_with close); the sessions only in
    Std dev (the catalog fills in a length the other units never read: transforms.ts argsRead) */
function gapTest(o: Opt, c: Card, line: MetricRef, v: number): ValueTest {
  const unit = c.gapUnit ?? GAP_UNIT_DEFAULT, above = o.op === 'gt';
  return { kind:'value', metric:{ kind:'transform', fn:'gap', of:line, args:{ unit, base:'close', ...(unit === 'sd' ? { length:num(c.gapN) } : {}) } } as MetricRef,
    op:above ? 'ge' : 'le', value:above || v === 0 ? v : -v };
}
/** the defaults of a form that are the second instance's parameters (keys that are entry parameters) */
const pick = (d: Record<string, ParamValue>, e: Entry) => Object.fromEntries(Object.entries(d).filter(([k]) => e.params.some(p => p.key === k)));

export const optOf = (e: Entry, c: Card): Opt | undefined => e.opts.find(o => o.key === c.opt);
/** The outputs a card reads (its line, and the second line of its condition or measure), for entries.ts shownParams'
    output-scoped parameters (EXEC-TERMINAL-ALERTS UD338 B'). */
export function cardReads(e: Entry | undefined, c: Card): string[] {
  if (!e) return [];
  if (c.op) { const by = String(c.op.by ?? ''); return [c.op.output, ...(by.startsWith('out:') ? [by.slice(4)] : [])].filter(Boolean) }
  const o = optOf(e, c);
  return o ? [o.output, o.with_output].filter((x): x is string => !!x) : [];
}
/** The entry's registry defaults are offered (catalog default_offered; P17 a: false for I43, whose registry default
    anchor Session the screener does not offer, so its card has no Default chip and its params' `default` is the value a
    card opens with, not the registry default). Metrics and indicators of an older catalog without the field: true. */
export const defaultOffered = (e: Entry | undefined) => (e?.indicator as { default_offered?: boolean } | undefined)?.default_offered !== false;
/** Custom = some parameter differs from its default (the prototype's isCustom), or the registry defaults are not
    offered (P17 consequence: such a card is always Custom) */
export const isCustom = (e: Entry, c: Card) => !defaultOffered(e) || e.params.some(p => !p.pinned && !isDefP(p, c.params[p.key]));   // a pinned one is the condition's (EXEC-FL-SD-REF)
/** the parameters the wire needs: those that differ from the registry default (missing ones take it). Where the
    registry default is not offered (default_offered false) every parameter is sent, because a missing one would take
    the registry default the worker refuses (registry.ts resolveScreenerParams, P17 a). */
const changed = (e: Entry, p: ParamMap): ParamMap => Object.fromEntries(e.params.filter(x => !defaultOffered(e) || !isDefP(x, p[x.key])).map(x => [x.key, p[x.key]]));

/** A flow indicator's reference (EXEC-SCREENER-FLOW-CANDLES P5a FlowRef; P5c): the entry's id, the output it reads
    (always stated), and only the parameters that differ from the catalog's defaults (a left-out one takes the core's
    default, as an indicator's does), in the Terminal's shapes: a list for the boards, investor types and brokers, 'view'
    or a date for an anchor, the select's value, the number. */
export function flowRef(e: Entry, params: ParamMap, output: string): MetricRef {
  const out: Record<string, unknown> = {};
  // UD306, UD308 (the Backtest page: a parameter with `filled`): the setup at which the worker fills a left-out number with
  // `filled`: every other parameter the card shows at its default (a pinned one is its condition's; a `when` one does not
  // move the window's cut)
  const atDefaults = (k: string) => e.params.every(q => q.key === k || q.pinned || q.when || isDefP(q, params[q.key]));
  for (const p of e.params) {
    const v = params[p.key];
    // the Backtest page: a number the Screener's window lowers is left out only where the run fills in exactly it, so the
    // number shown is the number run (a request saved before, left out, keeps its form)
    if (p.filled !== undefined) { if (String(v) === String(p.filled) && atDefaults(p.key)) continue }
    // EXEC-FL-SD-REF: a number shown with a choice (a Reference line's look-back) is stated while its choice is made, even
    // at the catalog's default: the worker fills a left-out one at the Screener's window, which a Backtest card (the whole
    // history) does not show
    else if (isDefP(p, v) && !(p.when && whenHolds(p, params, e.params))) continue;
    out[p.key] = p.type === 'multi' || p.type === 'brokers' ? listOf(v) : p.type === 'date' ? (v === '' || v == null ? 'view' : v) : v;
  }
  return { kind:'flow', metric:e.key, output, ...(Object.keys(out).length ? { params:out } : {}) } as MetricRef;
}
/** A flow reference's parameters as the card keeps them (every key, the catalog defaults where left out), or null when
    one cannot be kept as it is (an unknown key, a value of the wrong shape, an empty list where the default is not one):
    the card is then kept raw, never changed. */
export function flowParamsFromWire(e: Entry, wire: unknown): ParamMap | null {
  const out = defaultParams(e);
  if (wire == null) return out;
  if (typeof wire !== 'object' || Array.isArray(wire)) return null;
  const listOk = (v: unknown): v is string[] => Array.isArray(v) && v.every(x => typeof x === 'string' && x !== '' && !x.includes(LIST_SEP));
  for (const [k, v] of Object.entries(wire as Record<string, unknown>)) {
    const p = e.params.find(x => x.key === k); if (!p) return null;
    if (p.type === 'multi') { if (!listOk(v)) return null; out[k] = v.join(LIST_SEP) }
    else if (p.type === 'brokers') {
      if (typeof v === 'string') { if (v !== p.wire) return null; out[k] = '' }
      else if (listOk(v)) { if (!v.length && !(Array.isArray(p.wire) && !p.wire.length) && p.default === '') return null; out[k] = v.join(LIST_SEP) }
      else return null;
    }
    else if (p.type === 'date' || p.type === 'enum') { if (typeof v !== 'string') return null; out[k] = v }
    else if (p.type === 'boolean') { if (typeof v !== 'boolean') return null; out[k] = v }
    else { if (typeof v !== 'number') return null; out[k] = v }
  }
  return out;
}
const ind = (e: Entry, params: ParamMap, output: string): IndicatorRef => {
  const ch = changed(e, params);
  return Object.keys(ch).length ? { kind:'indicator', indicator:e.key, params:ch, output } : { kind:'indicator', indicator:e.key, output };
};
/** the metric reference of a non-indicator entry: its catalog template (an additive `ref` field) when the catalog
    gives one, else the reference of its kind named by its id (report 8.5 MetricRef) */
export function metricRef(e: Entry, params: ParamMap): MetricRef {
  const m = e.metric!, tmpl = (m as any).ref as MetricRef | undefined, ch = changed(e, params);
  const withParams = (r: any) => Object.keys(ch).length || r.params ? { ...r, params:{ ...(r.params || {}), ...ch } } : r;
  if (tmpl) {
    if (tmpl.kind === 'transform') { const args = { ...(tmpl.args || {}), ...ch }; return Object.keys(args).length ? { ...tmpl, args } : tmpl }
    return tmpl.kind === 'universe' || tmpl.kind === 'price' ? tmpl : withParams(tmpl);
  }
  switch (m.kind) {
    case 'pattern': return withParams({ kind:'pattern', type:m.id });
    case 'xsection': return withParams({ kind:'xsection', metric:m.id });
    case 'flow': return { kind:'flow', metric:m.id, params:{ window:Number(params.window ?? 5), ...ch } as any };
    case 'universe': return { kind:'universe', attr:m.id };
    case 'price': return { kind:'price', field:m.id as any };
    case 'transform': return Object.keys(ch).length ? { kind:'transform', fn:m.id, of:{ kind:'price', field:'close' }, args:ch } : { kind:'transform', fn:m.id, of:{ kind:'price', field:'close' } };
    default: return { kind:'indicator', indicator:m.id, output:m.id };
  }
}

const num = (v: number | '' | undefined, scale = 1) => v === '' || v == null ? NaN : Number(v) * scale;

/** The problems of a card before it is sent (report 9.2: refused in place, never rounded): field -> message. */
export function cardErrors(e: Entry | undefined, c: Card, withinMax = 130): Record<string, string> {
  const out: Record<string, string> = {};
  if (!e || c.raw) return out;
  // a flow indicator's choice of brokers (the core's rule: a scope of selected brokers names one), under its field
  const setup = e.flow ? flowSetupErrors(e, c.params) : {};
  if (c.op && e.ops) return { ...setup, ...opErrors(e.ops, e, c.op, withinMax, c.params) };
  Object.assign(out, setup);
  const o = optOf(e, c);
  if (!o) { out.op = 'Pick a condition.'; return out }
  const off = optOff(e, o, c.params);
  if (off) out.op = off;
  // a category form needs at least one choice (the worker refuses an empty one: transforms.ts categoryArg)
  if (o.pick && !listOf(c.pick).length) out.pick = o.form === 'state_category' ? 'Choose at least one category.' : 'Choose at least one change (from → to).';
  if (e.flow) {
    // the line the condition reads is drawn at this setup, and its kind still takes the test (a kind may follow a
    // parameter: OPERATORS.md section 4); a cross within the broker sessions held (K1; what the setup leaves of them is
    // the worker's to judge, its refusal shown on the card)
    const sr = seriesOf(e, o.output || '', c.params), key = o.kind === 'event' ? 'cross' : o.between ? 'range' : 'value';
    if (!sr || !sr.drawn) out.op = sr?.why || 'Pick a condition.';
    else if (o.form === 'state_level' || o.form === 'gap') { if (!sr.comparable) out.op = `${sr.label} is not a price level at this setup, so "${o.label}" is not offered; pick another condition or an operator.` }
    else if (!testTakes(e.ops, key, sr.type, key === 'cross')) out.op = `${sr.label} ${e.ops?.types[sr.type!]?.words ?? 'does not take this test'} at this setup, so "${o.label}" is not offered; pick another condition or an operator.`;
    const S0 = flowSessions(e);
    if (o.within && S0 != null && Number.isInteger(num(c.within)) && num(c.within) > S0)
      out.within = `Within: the Screener holds the last ${S0} sessions of ${flowWords(e)}, so no condition on it reads more (right: 5; wrong: ${S0 + 1}).`;
  }
  if (o.value === 'input') {
    if (!Number.isFinite(num(c.value))) out.value = 'Enter a value.';
    if (o.between) {
      if (!Number.isFinite(num(c.value2))) out.value2 = 'Enter the upper value.';
      else if (Number.isFinite(num(c.value)) && num(c.value) > num(c.value2)) out.value2 = 'The upper value must be at least the lower value.';
    }
  }
  if (o.within) {
    const w = num(c.within);
    if (!Number.isInteger(w) || w < 1 || w > withinMax) out.within = `Enter whole sessions from 1 to ${withinMax}.`;
  }
  // a gap card (EXEC-ALERT-LINE-GAP): the amount is how far, never negative (the condition names the side), its unit one of
  // the three, and the Std dev's sessions whole from 5 to 250 (the catalog's range of gap's length)
  if (o.form === 'gap') {
    if (Number.isFinite(num(c.value)) && num(c.value) < 0) out.value = `At least: enter how far from the line, 0 or more; "${o.label}" already says which side (right: 3; wrong: −3).`;
    if (!GAP_UNITS.some(u => u.v === c.gapUnit)) out.gapUnit = `Unit: pick ${GAP_UNITS.map(u => u.t).join(', ')}.`;
    else if (c.gapUnit === 'sd') {
      const n = num(c.gapN);
      if (!Number.isInteger(n) || n < GAP_N.min || n > GAP_N.max) out.gapN = `Std dev over: enter whole sessions from ${GAP_N.min} to ${GAP_N.max} (right: ${GAP_N.default}; wrong: ${GAP_N.min - 1}).`;
    }
  }
  return out;
}

/** The wire condition of a card (toWire). A raw card returns its kept test. */
export function toWire(e: Entry | undefined, c: Card): ConditionDef {
  const base = { id:c.id, enabled:c.on, ...(c.label ? { label:c.label } : {}), ...(c.tf ? { timeframe:c.tf } : {}) };
  if (!e || c.raw) return { ...base, test:c.raw! };
  // the operator's series: an indicator's output, a flow indicator's, or a pattern's 0/1 signal (its reference names no output)
  if (c.op && e.ops) return { ...base, test:opTest(e.ops, c.op, c.params, (p, output) => e.flow ? flowRef(e, p, output) : isSignal(e) ? metricRef(e, p) : ind(e, p, output), e) };
  const o = optOf(e, c)!;
  const scale = displayScale(o.unit), v = num(c.value, scale), v2 = num(c.value2, scale), within = Number(c.within);
  if (e.kind !== 'indicator') {
    const ref = e.flow ? flowRef(e, c.params, o.output!) : metricRef(e, c.params);
    if (o.form === 'gap') return { ...base, test:gapTest(o, c, ref, v) };
    if (e.flow && o.form === 'state_level') return { ...base, test:{ kind:'state', lhs:{ kind:'price', field:(seriesOf(e, o.output!, c.params)?.comparable || 'close') as 'close' }, op:o.op as 'gt' | 'lt', rhs:ref } };
    // a fixed value: EXEC-FL-SD-REF's reference conditions, a 0/1 test read as > 0.5
    if (o.kind === 'value') return { ...base, test:{ kind:'value', metric:ref, op:o.op as ValueTest['op'], value:o.value === 'fixed' ? Number(o.defaults.value ?? 0) : v, ...(o.between ? { value2:v2 } : {}) } };
    if (ref.kind === 'pattern') return { ...base, test:o.kind === 'state' ? { kind:'state', pattern:ref } : { kind:'event', signal:{ pattern:ref }, within } };
    if (o.kind === 'state') return { ...base, test:{ kind:'state', lhs:ref, op:o.op as 'gt' | 'lt', rhs:{ value:v } } };
    return { ...base, test:{ kind:'event', within, signal:{ lhs:ref, op:o.op as 'crosses_above' | 'crosses_below', rhs:{ value:v } } } };
  }
  const out = o.output!, me = ind(e, c.params, out), field = (e.indicator!.outputs.find(x => x.key === out)?.comparable_with || 'close') as 'close' | 'volume';
  // the line as drawn: the core reads it at the session before where its comparison lag says so (ERRORS M950, condition.ts bindValue)
  if (o.form === 'gap') return { ...base, test:gapTest(o, c, me, v) };
  // the category forms (EXEC-PINE-INDICATORS): VALUE in_categories(output) > 0.5; a change within N sessions is a window
  // "ever" over VALUE category_change(output) > 0.5 (the session before to the session itself, OR over the changes)
  if (o.pick && (o.form === 'state_category' || o.form === 'event_category_change')) {
    const metric = { kind:'transform', fn:o.form === 'state_category' ? 'in_categories' : 'category_change', of:me, args:{ [o.pick.key]:c.pick ?? '' } } as MetricRef;
    const vt: ValueTest = { kind:'value', metric, op:'gt', value:0.5 };
    return { ...base, test:o.form === 'state_category' ? vt : { kind:'window', mode:'ever', length:within, test:vt } };
  }
  const d = o.defaults || {};
  const fixed = Number(d.value ?? 0);
  let lhs: Side, rhs: Side;
  switch (o.form) {
    case 'value': return { ...base, test:{ kind:'value', metric:me, op:o.op as ValueTest['op'], value:v, ...(o.between ? { value2:v2 } : {}) } };
    case 'value_pct_distance': case 'value_band_position':
      return { ...base, test:{ kind:'value', metric:{ kind:'transform', fn:o.form === 'value_pct_distance' ? 'pct_distance' : 'band_position', of:me }, op:o.op as ValueTest['op'], value:v, ...(o.between ? { value2:v2 } : {}) } };
    case 'state_level': case 'event_level': lhs = { kind:'price', field }; rhs = me; break;
    case 'state_value': case 'event_value': lhs = me; rhs = { value:o.value === 'fixed' ? fixed : v }; break;
    case 'state_output': case 'event_output': lhs = me; rhs = ind(e, c.params, o.with_output!); break;
    case 'state_instance': case 'event_instance': lhs = me; rhs = ind(e, c.second, out); break;
    case 'state_rising': lhs = me; rhs = { kind:'transform', fn:'lag', of:me, args:{ bars:Number(d.bars ?? 5) } }; break;
    case 'state_vs_ma': case 'event_vs_ma': lhs = me; rhs = { kind:'transform', fn:'ma', of:me, args:{ ma:String(d.ma ?? 'EMA'), length:Number(d.length ?? 20) } }; break;
    default: throw new Error(`forms: unknown form ${o.form}`);
  }
  const op = o.op;
  if (o.kind === 'state') return { ...base, test:{ kind:'state', lhs, op:op as 'gt' | 'lt', rhs } };
  return { ...base, test:{ kind:'event', within, signal:{ lhs, op:op as 'crosses_above' | 'crosses_below', rhs } } };
}

/* ---- fromWire -------------------------------------------------------------------------------------------- */
const isInd = (s: any): s is IndicatorRef => s && s.kind === 'indicator';
const isTr = (s: any, fn: string) => s && s.kind === 'transform' && s.fn === fn;
const sameParams = (e: Entry, a?: ParamMap, b?: ParamMap) => e.params.every(p => String((a || {})[p.key] ?? p.default) === String((b || {})[p.key] ?? p.default));
const full = (e: Entry, p?: ParamMap): ParamMap => ({ ...defaultParams(e), ...(p || {}) });
/** a reference without its own parameters (top-level params, a transform's top-level args): the shape a catalog
    template is matched by */
const canonicalRef = (r: any) => { if (!r || typeof r !== 'object') return ''; const { params, args, ...rest } = r; void params; void args; return JSON.stringify(sortKeys(rest)) };
const sortKeys = (v: any): any => Array.isArray(v) ? v.map(sortKeys) : v && typeof v === 'object' ? Object.fromEntries(Object.keys(v).sort().map(k => [k, sortKeys(v[k])])) : v;
const keyOfRef = (r: any): string | null => r?.kind === 'pattern' ? r.type : r?.kind === 'flow' || r?.kind === 'xsection' ? r.metric
  : r?.kind === 'universe' ? r.attr : r?.kind === 'transform' ? r.fn : r?.kind === 'price' ? r.field : null;

/** A catalog metric reference's parameters as its card keeps them (fromWire): the entry's own (its params, and a
    transform template's top-level args of the same keys); null when the reference carries any other argument that
    differs from the entry's template (another series under the volume ratio's average, a parameter the entry does not
    have), which the card cannot hold: it is then kept raw, never changed (QA5 unit B: the generated catalog's volume
    ratio read its template's own series back as a parameter). */
function metricParams(e: Entry, r: any): ParamMap | null {
  const given = { ...(r?.params || {}), ...(r?.kind === 'transform' ? r.args || {} : {}) };
  const tmpl = (e.metric as any)?.ref, fixed: Record<string, unknown> = { ...(tmpl?.params || {}), ...(tmpl?.kind === 'transform' ? tmpl.args || {} : {}) };
  const own: ParamMap = {};
  for (const [k, v] of Object.entries(given)) {
    if (e.params.some(p => p.key === k)) own[k] = v as ParamValue;
    else if (!(k in fixed) || JSON.stringify(sortKeys(v)) !== JSON.stringify(sortKeys(fixed[k]))) return null;
  }
  return own;
}
/** The catalog entry a metric reference names (fromWire): an entry whose catalog template (`ref`) has this shape, its own
    parameters aside; else the entry named by the id. */
function metricEntryOf(r: any, entries: Map<string, Entry>): Entry | undefined {
  const shape = canonicalRef(r);
  for (const e of entries.values()) if (e.kind !== 'indicator' && (e.metric as any)?.ref && canonicalRef((e.metric as any).ref) === shape) return e;
  const k = keyOfRef(r); const e = k ? entries.get(k) : undefined; return e && e.kind !== 'indicator' && !(e.metric as any)?.ref ? e : undefined;
}
/** The name of what a wire test reads, as the catalog names it (a raw card's header and the place of its refusals): its
    first reference that is not a bar field (close above an SMA is the SMA's card, as condition.ts names it), else the
    bar field; a transform that is a catalog metric's template (Distance from 52W high) by that metric, any other
    transform by what it is computed on; an indicator or metric by its catalog label, a bar field by its word; the id
    only when the catalog has no entry for it (an unknown indicator: the only name there is); null for no reference. */
export function refName(t: any, entries: Map<string, Entry>): string | null {
  if (t?.kind === 'window') return refName(t.test, entries);         // a window counts its inner test's sessions
  const isRef = (r: any) => !!r && typeof r === 'object' && typeof r.kind === 'string';
  const refs = [t?.metric, t?.pattern, t?.lhs, t?.rhs, t?.signal?.pattern, t?.signal?.lhs, t?.signal?.rhs].filter(isRef);
  let r = refs.find(x => x.kind !== 'price') ?? refs[0];
  while (r?.kind === 'transform' && isRef(r.of) && !metricEntryOf(r, entries)) r = r.of;
  if (!r) return null;
  if (r.kind === 'price') return typeof r.field === 'string' ? r.field.charAt(0).toUpperCase() + r.field.slice(1) : null;
  if (r.kind !== 'indicator') { const m = metricEntryOf(r, entries); if (m?.label) return m.label }
  const id = r.kind === 'indicator' ? r.indicator : keyOfRef(r);
  return typeof id === 'string' && id ? entries.get(id)?.label || id : null;
}
/** A wire condition as a card on `entries` (by key); an unmapped one becomes a raw card. Its timeframe, when the wire
    names one, is kept as the card's (EXEC-MULTI-TIMEFRAME F4; nothing adjusted, report 9.5). */
export function fromWire(cd: ConditionDef, entries: Map<string, Entry>): Card {
  const card = fromWireCard(cd, entries);
  return typeof cd.timeframe === 'string' && cd.timeframe ? { ...card, tf:cd.timeframe } : card;
}
function fromWireCard(cd: ConditionDef, entries: Map<string, Entry>): Card {
  const card = fromWireForm(cd, entries);
  if (!card.raw) return card;
  // a test the card's own forms do not hold may be a universal operator's (operators.ts opFromTest); every entry that
  // takes operators carries the same block
  const ops = [...entries.values()].find(e => e.ops)?.ops;
  const r = ops ? opFromTest(ops, cd.test) : null;
  const ie = r ? entries.get(r.indicator) : undefined;
  if (!r || !ie?.ops) return card;
  let params: ParamMap | null = null, op = r.op;
  if (ie.flow) {
    // a flow indicator (P5c): its parameters as the card keeps them, an output left out its default
    params = flowParamsFromWire(ie, r.params);
    const dflt = ie.flow.default_output;
    op = { ...op, output:op.output || dflt, by:op.by === 'out:' ? `out:${dflt}` : op.by };
  } else if (ie.indicator) params = full(ie, r.params);
  // a pattern counted over a window (QA of unit C item 1): read on each session the way its card writes it, with a
  // window test its signal takes, and parameters the card can hold; any other shape stays a kept card
  else if (isSignal(ie) && r.signal === signalInner(ie) && testsFor(ie.ops, ie, op).some(t => t.key === op.test)) {
    const own = metricParams(ie, { kind:'pattern', type:r.indicator, params:r.params });
    params = own && full(ie, own);
  }
  if (!params || !seriesList(ie, params).some(o => o.key === op.output)) return card;
  return { id:cd.id, on:cd.enabled !== false, entry:ie.key, params, opt:ie.def.opt, value:'', value2:'', within:ie.def.within, second:full(ie), op, ...(cd.label ? { label:cd.label } : {}) };
}
function fromWireForm(cd: ConditionDef, entries: Map<string, Entry>): Card {
  const raw = (): Card => {
    const name = refName(cd.test, entries);
    return { id:cd.id, on:cd.enabled !== false, entry:null, params:{}, opt:'', value:'', value2:'', within:'', second:{}, raw:cd.test, ...(name ? { rawName:name } : {}), ...(cd.label ? { label:cd.label } : {}) };
  };
  const t = cd.test as any;
  const kind = t?.kind as 'value' | 'state' | 'event';
  const mk = (e: Entry, form: string, output: string | undefined, op: TestOp, params: ParamMap | undefined, extra: Partial<Card> = {}, withOut?: string): Card | null => {
    const o = e.opts.find(x => x.form === form && x.kind === kind && (output === undefined || x.output === output) && (form === 'metric' && x.value === 'none' || x.op === op) && (withOut === undefined || x.with_output === withOut) && !x.disabled);
    if (!o) return null;
    const scale = displayScale(o.unit);
    const sv = (v: unknown) => typeof v === 'number' ? v / scale : '' as const;
    return { id:cd.id, on:cd.enabled !== false, entry:e.key, params:full(e, params), opt:o.key, value:sv(t.value), value2:sv(t.value2),
      within:typeof t.within === 'number' ? t.within : e.def.within, second:full(e), ...(cd.label ? { label:cd.label } : {}), ...extra };
  };
  const metricEntry = (r: any) => metricEntryOf(r, entries);
  // a category form (toWire above): VALUE in_categories(output) > 0.5, or a window "ever" over VALUE category_change > 0.5
  {
    const inner = t?.kind === 'window' && t.mode === 'ever' ? t.test : t, m = inner?.kind === 'value' ? inner.metric : null;
    if ((isTr(m, 'in_categories') || isTr(m, 'category_change')) && isInd(m.of)) {
      const set = m.fn === 'in_categories', e = entries.get(m.of.indicator);
      const o = e?.opts.find(x => x.form === (set ? 'state_category' : 'event_category_change') && x.output === m.of.output && !x.disabled);
      if (!e || !o?.pick || set !== (t.kind === 'value') || inner.op !== 'gt' || inner.value !== 0.5) return raw();
      return { id:cd.id, on:cd.enabled !== false, entry:e.key, params:full(e, m.of.params), opt:o.key, value:'', value2:'', within:set ? e.def.within : t.length,
        second:full(e), pick:String(m.args?.[o.pick.key] ?? ''), ...(cd.label ? { label:cd.label } : {}) };
    }
  }
  /** the flow indicator a reference names (P5c), when it is one of the catalog's */
  const flowEntryOf = (r: any): Entry | undefined => { const e = r?.kind === 'flow' && typeof r.metric === 'string' ? entries.get(r.metric) : undefined; return e?.flow ? e : undefined };
  /** a gap card (EXEC-ALERT-LINE-GAP; toWire's gapTest): VALUE gap ge X (X >= 0) or le -X of an indicator's or a flow
      indicator's line, of the close, in one of the three units, its sessions given only in Std dev (a length in another
      unit only at its default, which the catalog fills in); any other shape stays a kept card */
  const gapCard = (m: any): Card | null => {
    // the card sends the line as drawn (the core reads it at the session before where its comparison lag says so, ERRORS
    // M950); a written lag(line, 1) on such a side reads the same and opens the same card
    const lagged = isTr(m.of, 'lag') && isInd(m.of.of) && m.of.args?.bars === 1 && Object.keys(m.of.args).length === 1, line = lagged ? m.of.of : m.of;
    const fe = flowEntryOf(line), e = fe ?? (isInd(line) ? entries.get(line.indicator) : undefined);
    const above = t.op === 'ge', a = (m.args ?? {}) as Record<string, unknown>, unit = (a.unit ?? GAP_UNIT_DEFAULT) as GapUnit, n = a.length ?? GAP_N.default;
    if (!e || (!above && t.op !== 'le') || typeof t.value !== 'number' || (above ? t.value < 0 : t.value > 0)) return null;
    if (Object.keys(a).some(k => k !== 'unit' && k !== 'base' && k !== 'length') || !GAP_UNITS.some(u => u.v === unit) || (a.base ?? 'close') !== 'close') return null;
    if (typeof n !== 'number' || (unit !== 'sd' && n !== GAP_N.default)) return null;
    const params = fe ? flowParamsFromWire(fe, line.params) : full(e, line.params), output = fe ? line.output ?? fe.flow!.default_output : line.output;
    if (!params || (fe && seriesOf(fe, output, params)?.comparable !== 'close')) return null;
    const o = e.opts.find(x => x.form === 'gap' && x.output === output && x.op === (above ? 'gt' : 'lt') && !x.disabled);
    return o && (!lagged || gapLagged(e, o)) ? { id:cd.id, on:cd.enabled !== false, entry:e.key, params, opt:o.key, value:above || t.value === 0 ? t.value : -t.value, value2:'', within:e.def.within,
      second:full(e), gapUnit:unit, gapN:n, ...(cd.label ? { label:cd.label } : {}) } : null;
  };
  try {
    if (t?.kind === 'value') {
      const m = t.metric;
      if (isInd(m)) { const e = entries.get(m.indicator); return (e && mk(e, 'value', m.output, t.op, m.params)) || raw() }
      if (isTr(m, 'gap')) return gapCard(m) || raw();
      if ((isTr(m, 'pct_distance') || isTr(m, 'band_position')) && isInd(m.of)) {
        const e = entries.get(m.of.indicator); const form = m.fn === 'pct_distance' ? 'value_pct_distance' : 'value_band_position';
        return (e && mk(e, form, m.of.output, t.op, m.of.params)) || raw();
      }
      const fe = flowEntryOf(m);
      // EXEC-FL-SD-REF: a reference test > 0.5 is the condition whose pin is the Reference line it was read with
      const rt = fe && fe.flow!.outputs.find(x => x.key === m.output)?.ref;
      if (fe && rt) {
        const p = flowParamsFromWire(fe, m.params), o = p && fe.opts.find(x => x.pin && x.output === m.output && Object.entries(x.pin).every(([k, v]) => String(p[k]) === String(v)));
        return p && o && t.op === o.op && t.value === Number(o.defaults.value) ? { id:cd.id, on:cd.enabled !== false, entry:fe.key, params:p, opt:o.key, value:'', value2:'',
          within:fe.def.within, second:full(fe), ...(cd.label ? { label:cd.label } : {}) } : raw();
      }
      if (fe) { const p = flowParamsFromWire(fe, m.params); return (p && mk(fe, 'metric', m.output ?? fe.flow!.default_output, t.op, p)) || raw() }
      const e = metricEntry(m);
      const p = e ? metricParams(e, m) : null;
      if (e && p) return mk(e, 'metric', undefined, t.op, p) || raw();
      return raw();
    }
    if (t?.kind === 'state' && t.pattern) { const e = metricEntry(t.pattern), p = e && metricParams(e, t.pattern); return (e && p && mk(e, 'metric', undefined, 'gt', p, {})) || raw() }
    if (t?.kind === 'event' && t.signal?.pattern) { const e = metricEntry(t.signal.pattern), p = e && metricParams(e, t.signal.pattern); return (e && p && mk(e, 'metric', undefined, 'gt', p)) || raw() }
    const s = t?.kind === 'state' ? t : t?.kind === 'event' ? t.signal : null;
    if (!s) return raw();
    const pre = t.kind === 'state' ? 'state' : 'event', { lhs, rhs, op } = s;
    // a bar field against a flow price level: the entry's "Close above / below" condition, at the field it compares with
    const fl = lhs?.kind === 'price' ? flowEntryOf(rhs) : undefined;
    if (fl) {
      const p = flowParamsFromWire(fl, rhs.params), output = rhs.output ?? fl.flow!.default_output;
      return (p && pre === 'state' && seriesOf(fl, output, p)?.comparable === lhs.field && mk(fl, 'state_level', output, op, p)) || raw();
    }
    // a flow output crossing a value (P5c): the card's own condition, its value in the field's display scale
    const fe = flowEntryOf(lhs);
    if (fe) {
      if (pre !== 'event' || !rhs || typeof rhs.value !== 'number' || rhs.kind) return raw();
      const p = flowParamsFromWire(fe, lhs.params), output = lhs.output ?? fe.flow!.default_output;
      const o = fe.opts.find(x => x.form === 'metric' && x.kind === 'event' && x.output === output && x.op === op);
      return (p && o && mk(fe, 'metric', output, op, p, { value:rhs.value / displayScale(o.unit) })) || raw();
    }
    if (lhs?.kind === 'price' && isInd(rhs)) { const e = entries.get(rhs.indicator); return (e && mk(e, pre + '_level', rhs.output, op, rhs.params)) || raw() }
    if (isInd(lhs)) {
      const e = entries.get(lhs.indicator);
      if (!e) return raw();
      if (rhs && typeof rhs.value === 'number' && !rhs.kind) {
        const c = mk(e, pre + '_value', lhs.output, op, lhs.params, { value:rhs.value });
        if (c) { const o = optOf(e, c)!; if (o.value === 'fixed' && Number(o.defaults.value ?? 0) !== rhs.value) return raw(); return c }
        return raw();
      }
      if (isInd(rhs) && rhs.indicator === lhs.indicator) {
        if (sameParams(e, lhs.params, rhs.params) && rhs.output !== lhs.output) return mk(e, pre + '_output', lhs.output, op, lhs.params, {}, rhs.output) || raw();
        if (rhs.output === lhs.output) return mk(e, pre + '_instance', lhs.output, op, lhs.params, { second:full(e, rhs.params) }) || raw();
      }
      if (isTr(rhs, 'lag') && isInd(rhs.of) && rhs.of.indicator === lhs.indicator && pre === 'state') {
        const c = mk(e, 'state_rising', lhs.output, op, lhs.params);
        return c && Number(optOf(e, c)!.defaults.bars ?? 5) === Number(rhs.args?.bars) ? c : raw();
      }
      if (isTr(rhs, 'ma') && isInd(rhs.of) && rhs.of.indicator === lhs.indicator) {
        const c = mk(e, pre + '_vs_ma', lhs.output, op, lhs.params);
        const d = c && optOf(e, c)!.defaults;
        return c && d && String(d.ma ?? 'EMA') === String(rhs.args?.ma) && Number(d.length ?? 20) === Number(rhs.args?.length) ? c : raw();
      }
      return raw();
    }
    const e = metricEntry(lhs), p = e && metricParams(e, lhs);
    if (e && p && rhs && typeof rhs.value === 'number' && !rhs.kind) return mk(e, 'metric', undefined, op, p, { value:rhs.value }) || raw();
    return raw();
  } catch { return raw() }
}

/* ---- words ---------------------------------------------------------------------------------------------- */
/** the parameters a card's name shows: every one (an indicator's few, as the Terminal names them); a flow indicator's
    numbers by their labels and its other settings only where they differ from the default (it has many: Top 3, Rolling
    days 10, Nego) */
/* a default that leaves some investors out is said too: "Net Flow Streak" counts the foreign ones alone (ERRORS M1107) */
const narrowed = (p: EntryParam, v: unknown) => p.key.endsWith('investors') && listOf(v).length > 0 && listOf(v).length < (p.options?.length ?? 0);
/** a condition on two settings of one indicator (a 50 against a 200 average): the second set in words, '' for any other */
const twoSets = (e: Entry | undefined, c: Card) => !!e && !c.op && /_instance$/.test(optOf(e, c)?.form ?? '');
const pv = (e: Entry, c: Card): string => { const a = pvOf(e, c); return twoSets(e, c) ? `${a}) vs (${pvOf(e, { ...c, params:c.second })}` : a };
const pvOf = (e: Entry, c: Card): string => e.flow
  ? shownParams(e, c.params, cardReads(e, c)).filter(p => p.type === 'integer' || p.type === 'number' || !isDefP(p, c.params[p.key]) || narrowed(p, c.params[p.key])).map(p => p.type === 'integer' || p.type === 'number' ? `${p.label || p.key} ${c.params[p.key]}` : optionText(p, c.params[p.key])).join(', ')
  : e.params.filter(p => !p.of || p.of.some(k => cardReads(e, c).includes(k))).map(p => optionText(p, c.params[p.key])).join(', ');   // UD338 B': a scoped setting only where its line is read
/** the card's name (a My metric's name, else the entry's label) */
export const cardName = (e: Entry | undefined, c: Card) => c.metric?.name || c.label || e?.label || c.rawName || 'Condition';
const vtxt = (v: number | '' | undefined) => v === '' || v == null ? '…' : String(v);
/** The card's rule in words (the prototype's condText). `tf` (EXEC-MULTI-TIMEFRAME F4): the timeframe the card reads
    (timeframes.ts cardTf); on an intraday one the text names it, and every count is of its bars. */
export function condText(e: Entry | undefined, c: Card, tf = 'daily'): string {
  // the catalog's and the operators' words count sessions; on an intraday timeframe its bars (ERRORS M632)
  const t = onTimeframe(condTextDaily(e, c, tf), tf);
  return tf === 'daily' ? t : `${t} · on ${tf} bars`;
}
function condTextDaily(e: Entry | undefined, c: Card, tf: string): string {
  if (!e || c.raw) return `${cardName(e, c)}: ${rawText(c.raw, tf === 'daily' ? 'session' : 'bar')} (kept as saved; not editable here)`;
  if (c.op && e.ops) { const p = pv(e, c); return `${cardName(e, c)}${p ? ` (${p})` : ''}: ${opText(e.ops, e, c.op, c.params)}` }
  const o = optOf(e, c); const p = pv(e, c), base = `${cardName(e, c)}${p ? ` (${p})` : ''}`;
  if (!o) return base;
  // a flow indicator with several lines names the one the condition reads (Buy, Sell); a Reference line condition names
  // it in its own words ("Buy above the Average line", EXEC-FL-SD-REF)
  const line = e.flow && !o.pin && e.flow.outputs.filter(x => !x.ref).length > 1 ? seriesOf(e, o.output || '', c.params)?.label : undefined;
  const name = line ? `${base} · ${line}` : base;
  const u = displayUnit(o.unit), us = u === '%' || u === '×' ? u : u ? ' ' + u : '';
  const w = o.within ? ` · within ${vtxt(c.within)}${tf === 'daily' ? 'd' : ' bars'}` : '';
  if (o.pick) return `${name}: ${o.label} ${listOf(c.pick).length ? optionText(o.pick, c.pick) : '(none chosen)'}${w}`;
  // ALERT_LINE_GAP_MOCKUP box 4: "Close above SMA by at least 2 std dev (20 sessions)", "Close below EMA by at least 3%"
  if (o.form === 'gap') return `${name}: ${o.label} at least ${gapAmountText(c)}`;
  if (o.value !== 'input') return `${name}: ${o.label}${w}`;
  if (o.between) return `${name} ${vtxt(c.value)}–${vtxt(c.value2)}${us}`;
  if (o.kind === 'event' || o.kind === 'state') return `${name} ${o.label.toLowerCase()} ${vtxt(c.value)}${us}${w}`;
  return `${name} ${o.op === 'gt' ? '>' : o.op === 'lt' ? '<' : OPLABEL[o.op]} ${vtxt(c.value)}${us}`;
}
/** a raw card's test in words; `u` is what its lengths count (a session on daily, a bar on an intraday timeframe) */
function rawText(t: any, u = 'session'): string {
  if (!t) return '';
  if (t.kind === 'value') return `${OPLABEL[t.op] || t.op} ${t.value}${t.op === 'between' ? `–${t.value2}` : ''}`;
  if (t.kind === 'event') return `${t.signal?.pattern ? 'detected' : 'event'} within ${t.within} ${u}${t.within === 1 ? '' : 's'}`;
  if (t.kind === 'state' && t.pattern) return 'detected';
  // a window in words (it read "state"): its inner test, counted as the window counts it
  if (t.kind === 'window') return `${rawText(t.test, u)} ${t.mode === 'at_least' ? `on ${t.count} of the last ${t.length} ${u}s` : t.mode === 'streak' ? `for ${t.length} ${u}s in a row` : `at least once in the last ${t.length} ${u}s`}`;
  // one side against another ("state" was the last word for all of them: ERRORS M1107)
  const s = t.kind === 'state' ? t : t.kind === 'event' ? t.signal : null;
  if (s?.op && s.lhs && s.rhs) return `${sideText(s.lhs)}${sideText(s.lhs) ? ' ' : ''}${({ gt:'above', lt:'below' } as Record<string, string>)[s.op] ?? OPLABEL[s.op] ?? s.op} ${sideText(s.rhs, s.lhs, u)}`.trim();
  return 'state';
}
/** a side of a raw comparison: an indicator's settings, the same line some sessions ago or its average, the close, a number */
function sideText(x: any, other?: any, u = 'session'): string {
  if (x == null) return '';
  if (typeof x.value === 'number' && !x.kind) return String(x.value);
  if (x.kind === 'price') return `the ${x.field ?? 'close'}`;
  if (x.kind === 'indicator') { const v = Object.values(x.params ?? {}).filter(v => typeof v === 'number' || typeof v === 'string'); return v.length ? `(${v.join(', ')})` : '' }
  if (isTr(x, 'lag')) return `${other && JSON.stringify(x.of) === JSON.stringify(other) ? 'its value' : sideText(x.of)} ${x.args?.bars} ${u}${x.args?.bars === 1 ? '' : 's'} ago`;
  if (isTr(x, 'ma')) return `${other && JSON.stringify(x.of) === JSON.stringify(other) ? 'its' : sideText(x.of)} ${x.args?.length}-${u} ${x.args?.ma ?? 'EMA'}`;
  if (isTr(x, 'change')) return `the change of ${other && JSON.stringify(x.of) === JSON.stringify(other) ? 'its value' : sideText(x.of) || 'its line'} over ${x.args?.bars} ${u}${x.args?.bars === 1 ? '' : 's'}`;
  return 'another line';
}
/** "Rule only" (the prototype's condRule): the text after the name. */
export function condRule(e: Entry | undefined, c: Card): string {
  const full = condText(e, c), p = e ? pv(e, c) : '', pre = `${cardName(e, c)}${p ? ` (${p})` : ''}`;
  return full.slice(pre.length).replace(/^(\s*·\s*)?:?\s*/, '').trim();
}
/** parameter summary (the prototype's paramSummary) */
export const paramSummary = (e: Entry, p: ParamMap) => shownParams(e, p).map(x => `${x.label || x.key} ${optionText(x, p[x.key])}${String(p[x.key]) !== String(x.default) ? ` (default ${optionText(x, x.default)})` : ''}`).join(' · ');
/** the column header's short name and its parameter pill (the prototype's shortName, shortPv) */
export const shortName = (e: Entry | undefined, c: Card) => {
  const base = c.metric?.name || (e ? e.short : cardName(e, c));
  // an operator card names its measure and test (QA5 D2: four RSI operators under one "RSI 14" header)
  const op = c.op && e?.ops ? opShort(e.ops, c.op, e) : '';
  return op ? `${base} · ${op}` : base;
};
/** the header's two lines (user 2026-11-08, option 2): the name, and the rule (an operator's measure and test) */
export const shortParts = (e: Entry | undefined, c: Card) => ({ base:c.metric?.name || (e ? e.short : cardName(e, c)), rule:c.op && e?.ops ? opShort(e.ops, c.op, e) : '' });
export const shortPv = (e: Entry | undefined, c: Card) => e ? shownParams(e, c.params, cardReads(e, c)).filter(p => p.type === 'integer' || p.type === 'number').map(p => c.params[p.key]).join('/') + (twoSets(e, c) ? ` vs ${shownParams(e, c.second, cardReads(e, c)).filter(p => p.type === 'integer' || p.type === 'number').map(p => c.second[p.key]).join('/')}` : '') : '';
