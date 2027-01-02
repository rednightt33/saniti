/* EXEC-TERMINAL-ALERTS A6 (go user 2026-12-17: "Go 1A 2A"; apps/edge-bff/alerts/CONTRACT.md 2.1): what the alert dialog
   chooses, as conditions of the shared grammar. Pure: no DOM. The conditions of a line (decision 1: "semua
   alert"), the three ways of a signal output (an event "Appears", a state "Starts" or "Holds for N bars", a category
   "From ... To ..."), each from the output's kind (shared/alert-output-kinds.json, decision 2A), the percent moves only
   on a series that never goes below zero (6A, the unit's class in the same file), and a drawing's own conditions
   (CONTRACT.md 2.1 `drawing`). The worker checks and normalizes what is sent; the dialog never decides a rule the server
   holds. */
import KINDS from '../../../shared/alert-output-kinds.json' with { type: 'json' };
import { numberFormat } from '../data/intlCache';
import { derivHooks } from './derivHooks';
import { LINE_GROUPS, MEANING, OP_LABEL, DRAWING_NAMES, GAP_OPS, GAP_UNITS, GAP_N, bandWords, levelWords, outputKind, refLineWords, refTestOf, refTestWords, sdWords, type BandSide, type GapUnit, type LineOp } from '../../../shared/alert-words';

export type PriceField = 'close' | 'high' | 'low' | 'open' | 'volume';
export type Source =
  | { kind: 'price'; field: PriceField }
  | { kind: 'indicator'; indicator: string; output: string; params: Record<string, unknown> }
  | { kind: 'flow'; metric: string; output: string; params: Record<string, unknown> }
  /** a futures indicator of a coin (EXEC-COIN-ALERTS; the lab build alone has them) */
  | { kind: 'contract'; indicator: string; output: string; params: Record<string, unknown> };
/** UD548: a band of a Flow line (its Deviation bands): the line plus or minus `sd` of its spreads over `bars` sessions */
export type BandTarget = { band: BandSide; line: Source; sd: number; bars: number };
export type Target = { value: number } | Source | BandTarget;
export type OutputKind = 'value' | 'event' | 'state' | 'category' | 'none';

/* The words of a line's conditions and a drawing's name live in shared/alert-words.ts (ERRORS M919: the Alerts page reads them too). */
export { LINE_GROUPS, OP_LABEL, DRAWING_NAMES, GAP_OPS, GAP_UNITS, GAP_N, refTestOf, refTestWords };
export type { BandSide, GapUnit, LineOp };
export const CHANNEL_OPS: readonly LineOp[] = ['enters', 'exits', 'inside', 'outside'];
export const MOVE_OPS: readonly LineOp[] = ['moving_up', 'moving_down', 'moving_up_pct', 'moving_down_pct'];

type Kinds = { indicators: Record<string, Record<string, OutputKind>>; flows: Record<string, Record<string, OutputKind>>;
  units: { indicators: Record<string, string>; flows: Record<string, string> } };
const K = KINDS as unknown as Kinds;

/** ERRORS M844 (ALERTS_MOCKUP box 4): an indicator's outputs as the dialog lists them, by kind (signals first: an EDGE indicator's
    alert is its signal unless the user picks a line). */
export const OUTPUT_GROUPS: readonly [Exclude<OutputKind, 'none'>, string][] = [['event', 'Signals'], ['state', 'States'], ['category', 'Categories'], ['value', 'Lines']];
const KIND_ORDER = new Map<string, number>(OUTPUT_GROUPS.map(([k], i) => [k, i]));
/** The output the dialog opens on, of one indicator's outputs (in their order): the first of the first kind. */
export function preferred<T extends { kind: OutputKind }>(outs: readonly T[]): T | undefined {
  return [...outs].sort((a, b) => (KIND_ORDER.get(a.kind) ?? 9) - (KIND_ORDER.get(b.kind) ?? 9))[0];
}
/** An output's name beside its indicator's: the output itself ("ENTER LONG"), with what its own title adds to the
    indicator's (a smoothing line's "(SMA, 14, 2)"), so the part that tells two outputs apart comes first and is never the
    part a narrow field cuts (ERRORS M844). */
export function outputLabel(label: string, title: string, base: string): string {
  if (title === base || title.endsWith(label) && title.slice(0, -label.length).trim().replace(/[·\s]+$/, '') === base) return label;
  const open = base.endsWith(')') ? base.slice(0, -1) : null;
  if (open && title.startsWith(open) && title.endsWith(')')) {
    const extra = title.slice(open.length, -1).replace(/^[,\s]+/, '');
    if (extra) return `${label} (${extra})`;
  }
  /* ERRORS M977 (M845's check failing since UD457): the indicator's title may name a setting of another of its outputs (FL34's
     "change vs 1D ago" while its Change line is drawn), so an output's own title holds fewer settings than the indicator's:
     what it adds is its settings the indicator's title lacks (none: its name alone, "Level") */
  const t = settingsOf(title), b = settingsOf(base);
  if (t && b && t.name === b.name) {
    const left = [...b.args], extra = t.args.filter(a => { const k = left.indexOf(a); if (k < 0) return true; left.splice(k, 1); return false });
    return extra.length ? `${label} (${extra.join(', ')})` : label;
  }
  return `${label} · ${title}`;
}
/** a title "Name (a, b, c)": its name and its settings in order; null for a title without them */
function settingsOf(s: string): { name: string; args: string[] } | null {
  const i = s.indexOf(' (');
  return i > 0 && s.endsWith(')') ? { name:s.slice(0, i), args:s.slice(i + 2, -1).split(',').map(x => x.trim()).filter(Boolean) } : null;
}
/** A value in its series' unit, as the dialog shows a drawing's level now (ERRORS M843): a price rounded with thousands
    commas, a percent with at most two decimals and its % sign, any other at most two decimals (four below 1). */
export function valueWords(v: number, unit: string | null | undefined): string {
  if (!Number.isFinite(v)) return '';
  const u = String(unit ?? '');
  if (u === 'price' || u.startsWith('price_difference')) return numberFormat('en-US', { maximumFractionDigits: 0 }).format(Math.round(v));
  const a = Math.abs(v), d = a >= 1 || !a ? 2 : Math.max(4, 3 - Math.floor(Math.log10(a)));
  const t = numberFormat('en-US', { maximumFractionDigits: d }).format(Math.abs(v));
  return `${v < 0 ? '\u2212' : ''}${t}${u.startsWith('%') ? u : u.startsWith('percent') ? '%' : ''}`;
}

/** An output's alert kind (decision 2A); a price field is a value; a Flow value's test against its own Reference line
    ("asym_above", shared/alert-words.ts) a state (UD545). */
export function kindOf(s: Source): OutputKind {
  if (s.kind === 'price') return 'value';
  if (s.kind === 'contract') return derivHooks.alerts?.output(s.indicator, s.output)?.kind ?? 'none';
  const table = s.kind === 'indicator' ? K.indicators[s.indicator] : K.flows[s.metric];
  return (outputKind(table, s.output) as OutputKind | undefined) ?? 'none';
}
/** Whether a series, or any in a stored alert's conditions, comes once a day with the broker data: a Flow indicator, or an output of a share's lab indicator that reads the day's files (EXEC-BREAKOUT-ALERTS) */
export function ofTheDay(x: unknown): boolean {
  if (Array.isArray(x)) return x.some(ofTheDay); if (!x || typeof x !== 'object') return false; const o = x as Record<string, unknown>;
  return o.kind === 'flow' || o.kind === 'contract' && !!derivHooks.alerts?.day(String(o.indicator), String(o.output)) || Object.values(o).some(ofTheDay);
}
/** Whether one of them is a figure that is whole when its candle has closed: a coin's futures indicator, or what a share's lab indicator tells by the prices alone (`share`: only these) */
export function atTheClose(x: unknown, share = false): boolean {
  if (Array.isArray(x)) return x.some(y => atTheClose(y, share)); if (!x || typeof x !== 'object') return false; const o = x as Record<string, unknown>;
  return o.kind === 'contract' && !ofTheDay({ ...o }) && (!share || !!derivHooks.alerts?.share(String(o.indicator))) || Object.values(o).some(y => atTheClose(y, share));
}
/** A sum since the first candle that is loaded (a coin's cumulative CVD): an alert reads its line and its moves, never a height (ERRORS M1769) */
export const running = (s: Source | undefined): boolean => s?.kind === 'contract' && !!derivHooks.alerts?.output(s.indicator, s.output)?.running;
/** Whether a series never goes below zero, from its unit's class (6A); `unit` is the registry's. */
export function positive(s: Source, unit: string | null | undefined): boolean {
  if (s.kind === 'price') return true;
  if (s.kind === 'contract') return !!derivHooks.alerts?.output(s.indicator, s.output)?.positive;
  if (!unit) return false;
  return (s.kind === 'indicator' ? K.units.indicators[unit] : K.units.flows[unit]) === 'positive';
}
/** EXEC-ALERT-LINE-GAP (ALERT_LINE_GAP_MOCKUP box 1): Above By, Below By and Above or Below By read a price (not the volume) against a line drawn
    on the price chart; the reason they are off on any other series, or on a chart with no such line. */
export const GAP_OFF = 'Above By, Below By and Above or Below By read a price against a line drawn on the price chart.';
export const GAP_NO_LINE = 'Add a line on the price chart (an SMA, a VWAP, a Flow price line) to measure the price from.';
/** why a running sum is asked for its moves alone (ERRORS M1769) */
export const RUNNING_OFF = 'A running total has no fixed height: it is counted from the first candle loaded. Ask how far it moves, or turn on its reference line.';
/** a Flow output that counts days in a row (Net Buy Streak): the engine measures no move of it (ERRORS M2069) */
const counts = (s: Source, unit: string | null | undefined): boolean => s.kind === 'flow' && unit === 'days';
export const COUNT_OFF = 'A count of days goes up by one or starts again: use Crossing or Greater Than with the number of days.';
export const isPriceField = (s: Source) => s.kind === 'price' && s.field !== 'volume';
/** The conditions of a line, each with whether it is offered on this series and why not (6A: the reason is shown in the
    tooltip); `lines` whether the price chart has a line Above By and Below By can measure from. */
export function lineOps(s: Source, unit: string | null | undefined, lines: boolean | string = true): { op: LineOp; label: string; off: string | null }[] {
  const pos = positive(s, unit);
  return LINE_GROUPS.flatMap(g => g.ops).map(o => ({ ...o,
    off: running(s) && o.op !== 'moving_up' && o.op !== 'moving_down' ? RUNNING_OFF : counts(s, unit) && MOVE_OPS.includes(o.op) ? COUNT_OFF : (o.op === 'moving_up_pct' || o.op === 'moving_down_pct') && !pos ? 'A percent move has no meaning for a value that can be zero or below.'
      : GAP_OPS.includes(o.op) ? (!isPriceField(s) ? GAP_OFF : typeof lines === 'string' ? lines : !lines ? GAP_NO_LINE : null) : null }));
}

/* ---- an alert opened from an indicator (UD548, the user 2026-12-24: "ideally kondisi awalnya adalah price", "Seharusnya hanya
   VWAP rolling saja, karena kita add alertnya dari indikator VWAP rolling", "Go, bangun sesuai gambar") -------------------
   An indicator whose line is a price level on the price chart opens as Price (Close) Crossing that line; a volume average as
   Volume Crossing it; any other (a pane's own scale, a signal) as before, on its own output. Derived from the registries
   (`price_levels`, `one_way` of shared/alert-output-kinds.json, a Flow line's unit), so a new indicator needs nothing here. */
const PRICE_LEVELS = (KINDS as any).price_levels as Record<string, string[]>, ONE_WAY = (KINDS as any).one_way as Record<string, Record<string, LineOp>>;
/** whether a series is a price level, so a price is compared with it (a direction code or a percent of an indicator in price
    units is not one) */
export const isPriceLevel = (s: Source, unit: string | null | undefined): boolean => s.kind === 'price' ? s.field !== 'volume'
  : s.kind === 'indicator' ? !!PRICE_LEVELS[s.indicator]?.includes(s.output) : s.kind === 'flow' && unit === 'price';
/** the one way a price crosses a line that holds the bar's own high or low (Donchian's Upper: up, Lower: down); null for any other */
export const crossesOneWay = (s: Source | undefined): LineOp | null => s?.kind === 'indicator' ? ONE_WAY[s.indicator]?.[s.output] ?? null : null;
/** why Crossing (either way) is off between two series, null when it is offered (the worker refuses it: condition.ts `crosses`) */
export function crossOff(a: Source, b: Target | undefined): string | null {
  const s = b && 'kind' in b ? b : undefined, line = a.kind === 'price' ? s : s?.kind === 'price' ? a : undefined;
  return crossesOneWay(line) ? "This line moves with the bar's own high and low: choose Crossing Up or Crossing Down." : null;
}
/** what an alert opened from this output reads first: the price field and the condition against the output; null: the output itself */
export function openingOn(o: { source: Source; unit: string | null | undefined; kind: OutputKind; pid?: string | null }): { field: PriceField; op: LineOp } | null {
  if (o.kind !== 'value' || o.source.kind === 'price' || o.pid) return null;
  if (isPriceLevel(o.source, o.unit)) return { field: 'close', op: crossesOneWay(o.source) ?? 'crosses' };
  return o.unit === 'raw_volume' ? { field: 'volume', op: 'crosses' } : null;
}
/** the upper and lower line of one indicator (Bollinger, Keltner, Donchian, VWAP's bands), by their names: `upper`, `upper1`. Not a
    smoothing's (`smooth_upper`), which is drawn only when the person chose it */
export function channelPair<T extends { source: Source }>(outs: readonly T[]): { upper: T; lower: T } | null {
  const out = (x: T) => x.source.kind === 'price' ? '' : x.source.output;
  for (const u of outs) if (/^upper\d*$/.test(out(u))) { const l = outs.find(x => out(x) === out(u).replace('upper', 'lower')); if (l) return { upper: u, lower: l } }
  return null;
}
/** an indicator's title as its name and its settings ("Buy VWAP · Rolling", "Top 3 net buyers, Regular, 20D"), so a long one takes
    two lines instead of being cut */
export function splitTitle(t: string): { name: string; settings: string } {
  const i = t.indexOf(' (');
  return i > 0 && t.endsWith(')') ? { name: t.slice(0, i), settings: t.slice(i + 2, -1) } : { name: t, settings: '' };
}
/** whether an output's name only repeats its indicator's ("RSI" of "RSI (14, close)", "Rolling" of "Buy VWAP · Rolling (...)") */
export const repeats = (out: string, title: string) => { const { name } = splitTitle(title); return name === out || name.endsWith(`· ${out}`) };
/** a Flow line's Deviation bands as the chart holds them; `on` while they are drawn */
export interface Bands { on: boolean; sd: number; bars: number }
/** whether an alert can hold these bands: it measures a spread over whole sessions, GAP_N.min to GAP_N.max */
export const bandsFit = (b: { sd: number; bars: number }) => b.sd > 0 && Number.isInteger(b.bars) && b.bars >= GAP_N.min && b.bars <= GAP_N.max;
export const bandsOff = (b: { bars: number }) => `An alert measures the spread over ${GAP_N.min} to ${GAP_N.max} sessions; these bands use ${b.bars}.`;

export interface LineChoice { source: Source; op: LineOp; target?: Target; upper?: Target; lower?: Target; amount?: number; bars?: number;
  /** Above By / Below By: the unit of the amount and the bars of the Std dev unit */
  gapUnit?: GapUnit; gapN?: number }
export type SignalChoice =
  | { source: Source; way: 'appears' }
  | { source: Source; way: 'starts' }
  | { source: Source; way: 'holds'; bars: number }
  | { source: Source; way: 'changes'; from: string | null; to: string; keys: readonly string[] };
export type TestCondition = { kind: 'test'; test: Record<string, unknown>; src?: SrcRef[] };

const isValue = (t: Target): t is { value: number } => 'value' in t;
export const isBand = (t: Target | undefined): t is BandTarget => !!t && 'band' in t;
const side = (t: Target) => (isValue(t) ? { value: t.value } : t);
/** a price's distance from a band's line in its spreads, and the band on it (UD548: shared/alert-words.ts bandTestOf reads it back) */
const bandLhs = (s: Source, t: BandTarget) => ({ kind: 'transform', fn: 'gap', of: t.line, args: { unit: 'sd', base: s.kind === 'price' ? s.field : 'close', length: gapBars(t.bars) } });
const bandAt = (t: BandTarget) => ({ value: t.band === 'upper' ? t.sd : -t.sd });

/** the settings of an indicator an alert takes: every one of a registry indicator; of a Flow indicator those a condition reads
    (`flow_params` of shared/alert-output-kinds.json, written from the alert-worker's own rule by its test
    tests/flow-params.test.ts). A setting that only draws (Plot, a reference line's colour, Deviation bands) stays on the
    chart: sent along, the worker refused the whole alert (the check of 2026-12-23) */
export function alertParams(flowId: string | null | undefined, params: Record<string, unknown>): Record<string, unknown> {
  const keys = flowId ? (KINDS as any).flow_params?.[flowId] as string[] | undefined : undefined;
  return Object.fromEntries(Object.entries(params).filter(([k, v]) => v !== undefined && (!keys || keys.includes(k))));
}
/** an indicator's settings without those its registry marks as drawing alone (`drawn`): how a thing looks is no part of an alert. The alert engine is installed apart from this page and refuses a
    setting it does not know, so a new way to draw would stop every new alert of that indicator until the engine is installed again */
export const undrawn = (reg: { params?: { k: string; drawn?: boolean }[] } | null | undefined, params: Record<string, unknown>): Record<string, unknown> =>
  Object.fromEntries(Object.entries(params).filter(([k]) => !reg?.params?.some(q => q.k === k && q.drawn)));

/** ERRORS E2-03 (the re-check of 2026-12-18): whether an indicator or a Flow indicator has an output an alert can read (a kind
    other than none in shared/alert-output-kinds.json); the Terminal offers "Add alert on …" only then */
export function hasAlertKind(id: string, flow: boolean): boolean {
  if (derivHooks.alerts?.has(id)) return true;
  const k = (flow ? (KINDS as any).flows : (KINDS as any).indicators)?.[id] as Record<string, string> | undefined;
  return !!k && Object.values(k).some(x => x !== 'none');
}

/** The bars of a Std dev unit as sent: whole, 5 to 250, 20 when not given (EXEC-ALERT-LINE-GAP decision 2). */
export const gapBars = (n: unknown) => Number.isFinite(Number(n)) && Number(n) > 0 ? Math.min(GAP_N.max, Math.max(GAP_N.min, Math.round(Number(n)))) : GAP_N.default;
/** check round r2 I-02 (ALERT_LINE_GAP_MOCKUP box 2): the words of a gap's line in an alert's name, as its list shows it: the
    indicator with its parameters ("SMA (20, close)"), with the line only where the indicator has more than one line on
    the price scale ("BB (20, 2) Upper"); undefined for a source that is not one of `lines`. */
export function gapLineLabel(lines: readonly { id: string; source: Source; label: string; group?: string; groupLabel?: string; outLabel?: string }[], s: Source): string | undefined {
  const key = JSON.stringify(s), l = lines.find(x => JSON.stringify(x.source) === key);
  if (!l) return undefined;
  const head = l.groupLabel ?? l.label, own = l.group ?? l.id;
  return lines.filter(x => (x.group ?? x.id) === own).length > 1 && l.outLabel ? `${head} ${l.outLabel}` : head;
}
/** The number next below a positive one. The grammar's `outside` is past its bounds, never on them, while "by 100" is met at
    100 on either side, as Above By and Below By are: the bounds sent are the last numbers inside. A page that writes the
    amount rounds it back (6 decimals: 99.99999999999999 reads 100). */
export function justBelow(x: number): number {
  if (!(x > 0) || !Number.isFinite(x)) return 0;
  const b = new DataView(new ArrayBuffer(8)); b.setFloat64(0, x); b.setBigUint64(0, b.getBigUint64(0) - 1n);
  return b.getFloat64(0);
}
/** A line choice as a grammar condition. */
export function lineCondition(c: LineChoice): TestCondition {
  const s = c.source;
  /* Above By / Below By (EXEC-ALERT-LINE-GAP; the shared grammar's transform gap: the price minus the line, in rupiah, in
     percent of the line, or in its spread over N bars, the root mean square of price minus line, decision 1A): Above By X
     is the gap at least X, Below By X at most minus X, Above or Below By X either of them (UD545). The line is the
     transform's series; the price field its base. */
  if (GAP_OPS.includes(c.op)) {
    const above = c.op === 'above_by', amount = Math.abs(Number(c.amount)), unit = c.gapUnit ?? 'pct';
    const args: Record<string, unknown> = { unit, base: s.kind === 'price' ? s.field : 'close', ...(unit === 'sd' ? { length: gapBars(c.gapN) } : {}) };
    const metric = { kind: 'transform', fn: 'gap', of: side(c.target!), args };
    if (c.op === 'either_by') { const b = justBelow(amount); return { kind: 'test', test: { kind: 'value', metric, op: 'outside', value: -b, value2: b } } }
    return { kind: 'test', test: { kind: 'value', metric, op: above ? 'ge' : 'le', value: above ? amount : -amount } };
  }
  if (isBand(c.target) && !CHANNEL_OPS.includes(c.op) && !MOVE_OPS.includes(c.op)) {
    const g = { lhs: bandLhs(s, c.target), op: c.op, rhs: bandAt(c.target) };
    return { kind: 'test', test: c.op === 'gt' || c.op === 'lt' ? { kind: 'state', ...g } : { kind: 'event', within: 1, signal: g } };
  }
  if (CHANNEL_OPS.includes(c.op) && isBand(c.upper) && isBand(c.lower))
    return { kind: 'test', test: { kind: 'channel', of: bandLhs(s, c.upper), op: c.op, upper: bandAt(c.upper), lower: bandAt(c.lower) } };
  if (c.op === 'gt' || c.op === 'lt') return { kind: 'test', test: { kind: 'state', lhs: s, op: c.op, rhs: side(c.target!) } };
  if (c.op === 'crosses' || c.op === 'crosses_above' || c.op === 'crosses_below')
    return { kind: 'test', test: { kind: 'event', within: 1, signal: { lhs: s, op: c.op, rhs: side(c.target!) } } };
  if (CHANNEL_OPS.includes(c.op)) return { kind: 'test', test: { kind: 'channel', of: s, op: c.op, upper: side(c.upper!), lower: side(c.lower!) } };
  // Moving Up / Down (%): the change over `bars` bars at least the amount (TradingView's "moving up X in N bars")
  const pct = c.op === 'moving_up_pct' || c.op === 'moving_down_pct', up = c.op === 'moving_up' || c.op === 'moving_up_pct';
  const amount = Math.abs(Number(c.amount)), bars = Math.max(1, Math.round(Number(c.bars) || 1));
  return { kind: 'test', test: { kind: 'value', metric: { kind: 'transform', fn: pct ? 'change_pct' : 'change', of: s, args: { bars } }, op: up ? 'ge' : 'le', value: up ? amount : -amount } };
}

/** A signal output's choice (an event, a state, a category) as a grammar condition (CONTRACT.md 2.1 table). */
export function signalCondition(c: SignalChoice): TestCondition {
  const s = c.source;
  // ERRORS T-01: an event output is 1 on each bar it happens, so "appears" is the output on this bar (two events on two
  // bars in a row are two firings; one after a bar without data is read); a state "starts" on the bar it turns on
  if (c.way === 'appears') return { kind: 'test', test: { kind: 'state', lhs: s, op: 'gt', rhs: { value: 0.5 } } };
  if (c.way === 'starts')
    return { kind: 'test', test: { kind: 'event', within: 1, signal: { lhs: s, op: 'crosses_above', rhs: { value: 0.5 } } } };
  if (c.way === 'holds')
    return { kind: 'test', test: { kind: 'window', mode: 'streak', length: Math.max(1, Math.round(c.bars)), test: { kind: 'state', lhs: s, op: 'gt', rhs: { value: 0.5 } } } };
  // From any (every other category) or from one, to one: the bar the category changes so
  const from = c.from === null ? c.keys.filter(k => k !== c.to) : [c.from];
  return { kind: 'test', test: { kind: 'value', metric: { kind: 'transform', fn: 'category_change', of: s, args: { changes: from.map(f => `${f}>${c.to}`).join(',') } }, op: 'gt', value: 0.5 } };
}

/* ---- the indicator each source was read from (EXEC-ALERT-LAYOUTS L1, UD464 nomor 5) ---------------------------------
   The user 2026-12-19: "alert itu ikut value indikator yang dikasih alertnya. Kalau value indikator berubah karena
   settingsnya berubah, otomatis ya alert ngikut valuenya. Jadi alert should stick to value." A condition names, beside its
   sources, the chart's indicator each one was read from (`src`, edge-bff's alone: the worker never reads it): `at` the
   source's place in the condition, `iid` the indicator's id on the chart (kept with its settings, ml.ind.v1) and `layout_id`
   the layout it is in (absent: the chart without a layout). When that indicator's settings change, the Terminal gives the
   alert the new ones (alerts.ts followIndicators). */
/** `bands` (UD548): the condition's Std dev amount and its bars are the indicator's Deviation bands (its source the line of a
    `gap` in Std dev), so they follow the bands' settings as well; absent: the person's own numbers */
export interface SrcRef { at: string; iid: string; layout_id?: string; bands?: true; /** a futures figure in words and its kind: the Alerts page's build does not hold the indicator (M1775) */ says?: string; out?: string }
export const IID = /^[0-9a-f]{16}$/;
const isRec = (x: unknown): x is Record<string, unknown> => !!x && typeof x === 'object' && !Array.isArray(x);
/** the places of the indicator and Flow sources in a condition ("test.signal.lhs", "subject"), in their order; `src` not read */
export function sourcePaths(x: unknown, at = ''): string[] {
  if (!isRec(x)) return [];
  if (at && (x.kind === 'indicator' || x.kind === 'flow' || x.kind === 'contract') && isRec(x.params)) return [at];
  return Object.entries(x).flatMap(([k, v]) => k === 'src' && !at ? [] : sourcePaths(v, at ? `${at}.${k}` : k));
}
/** what stands at a place of a condition */
export function valueAt(x: unknown, at: string): unknown {
  return at.split('.').reduce<unknown>((o, k) => isRec(o) ? o[k] : undefined, x);
}
/** a condition with what stands at one place replaced (a copy; the rest shared) */
export function replacedAt<T>(x: T, at: string, v: unknown): T {
  const [k, ...rest] = at.split('.');
  if (!isRec(x)) return x;
  return { ...x, [k]: rest.length ? replacedAt(x[k], rest.join('.'), v) : v } as T;
}
/** a condition with the indicator of each of its sources named (`used`: the sources the dialog chose, each with the id of
    the chart's indicator it was read from; a price field or an option without an id names none) */
export function withSrc<C extends object>(cond: C, used: readonly { source: Source; iid?: string | null; bands?: boolean; says?: string; out?: string }[], layoutId?: string | null): C {
  const refs: SrcRef[] = [];
  for (const at of sourcePaths(cond)) {
    const v = JSON.stringify(valueAt(cond, at)), u = used.find(x => x.iid && IID.test(x.iid) && JSON.stringify(x.source) === v);
    if (u) refs.push({ at, iid: u.iid!, ...(layoutId ? { layout_id: layoutId } : {}), ...(u.bands && (sdGapAt(cond, at) || u.source.kind === 'flow' && refTestOf(u.source.output)) ? { bands: true as const } : {}), ...(u.source.kind === 'contract' && u.says ? { says: u.says.slice(0, 200), out: u.out } : {}) });
  }
  const { src: _old, ...rest } = cond as C & { src?: unknown };
  return (refs.length ? { ...rest, src: refs } : rest) as C;
}
/** the transform a place is the line of, when it is a distance in Std dev (UD548) */
function sdGapAt(cond: unknown, at: string): { place: string; args: Record<string, unknown> } | null {
  if (!at.endsWith('.of')) return null;
  const place = at.slice(0, -3), m = valueAt(cond, place);
  return isRec(m) && m.fn === 'gap' && isRec(m.args) && m.args.unit === 'sd' ? { place, args: m.args } : null;
}
/** a condition with its Std dev amount and bars set to the bands' (UD548): every number of the test that is on either side of
    the line keeps its side; Above or Below By keeps the last number inside (justBelow) */
function rebanded<T>(cond: T, at: string, b: { sd: number; bars: number }): { cond: T; was: string; now: string } | null {
  const g = sdGapAt(cond, at), test = isRec(cond) ? cond.test : null;
  if (!g || !isRec(test)) return null;
  const signed = (v: unknown, k: number) => Number(v) < 0 ? -k : k, k = b.sd;
  let next: Record<string, unknown>, sd: number;
  if (test.kind === 'value' && g.place === 'test.metric') {
    if (test.op === 'outside') { sd = Math.round(Number(test.value2) * 1e6) / 1e6; next = { ...test, value: -justBelow(k), value2: justBelow(k) } }
    else { sd = Math.abs(Number(test.value)); next = { ...test, value: signed(test.value, k) } }
  } else if (test.kind === 'state' && isRec(test.rhs)) { sd = Math.abs(Number(test.rhs.value)); next = { ...test, rhs: { ...test.rhs, value: signed(test.rhs.value, k) } } }
  else if (test.kind === 'event' && isRec(test.signal) && isRec(test.signal.rhs)) { const v = test.signal.rhs.value; sd = Math.abs(Number(v)); next = { ...test, signal: { ...test.signal, rhs: { ...test.signal.rhs, value: signed(v, k) } } } }
  else if (test.kind === 'channel' && isRec(test.upper) && isRec(test.lower)) { sd = Math.abs(Number(test.upper.value)); next = { ...test, upper: { ...test.upper, value: k }, lower: { ...test.lower, value: -k } } }
  else return null;
  if (!Number.isFinite(sd) || (sd === k && Number(g.args.length) === b.bars)) return null;
  const out = replacedAt({ ...cond, test: next } as T, `${g.place}.args`, { ...g.args, length: b.bars });
  return { cond: out, was: sdWords(sd, g.args.length), now: sdWords(k, b.bars) };
}
/** the references of a condition (none for one made before L1) */
export const srcOf = (cond: unknown): SrcRef[] => isRec(cond) && Array.isArray(cond.src)
  ? (cond.src as unknown[]).filter((r): r is SrcRef => isRec(r) && typeof r.at === 'string' && typeof r.iid === 'string') : [];
/** whether a reference names an indicator of this page (the layout rule of the drawings, drawingScope.removes: one naming the
    open layout; one naming none while no layout is open) */
export const srcInScope = (r: SrcRef, layout: string | null) => r.layout_id ? r.layout_id === layout : layout === null;
/** An indicator's new settings as an alert's source takes them: only the settings the source holds (the worker completed
    them when it was saved), each the indicator's now; null when none changed. */
export function followedParams(was: Record<string, unknown>, now: Record<string, unknown>): Record<string, unknown> | null {
  let changed = false;
  const out = { ...was };
  for (const k of Object.keys(was)) if (k in now && now[k] !== undefined && JSON.stringify(now[k]) !== JSON.stringify(was[k])) { out[k] = now[k]; changed = true }
  return changed ? out : null;
}
/** The settings of a line that an alert follows: not the ones that move with the chart's view alone (`moves`, ERRORS M1026),
    a start on the first candle in view above all. The alert keeps the date it was made with. */
export const staying = (params: Record<string, unknown>, moves: readonly string[] = []) =>
  (moves.length ? Object.fromEntries(Object.entries(params).filter(([k]) => !moves.includes(k))) : params);
/** EXEC-REFINE-23DEC UD541 A (the user 2026-12-24: "4A", the picture "Kunci tanggal awalnya"): the date an alert keeps for a
    line that starts at the first candle in view, said in the dialog; null for a date the person chose, or no date */
export function keptStart(params: Record<string, unknown>, moves: readonly string[] = []): string | null {
  const v = moves.map(k => params[k]).find(x => typeof x === 'string' && /^\d{4}-\d\d-\d\d$/.test(x));
  return (v as string | undefined) ?? null;
}
/** UD545: a test against the indicator's Reference line follows the line as well: another choice (Percentile, then a Standard
    deviation band) comes with its own numbers, which the alert did not hold (the worker keeps only the chosen line's). A
    line switched off, or changed to one without a band for an alert that reads "outside the band", leaves the alert on
    the line it was made with; its other settings follow. */
const REF_KEYS = /^ref(_|$)/;
export function followedRef(output: unknown, was: Record<string, unknown>, now: Record<string, unknown>): Record<string, unknown> | null {
  const drop = (p: Record<string, unknown>) => Object.fromEntries(Object.entries(p).filter(([k]) => !REF_KEYS.test(k)));
  const t = refTestOf(output);
  if (!t || !refLineWords(now) || (t.test === 'out' && now.ref !== 'sd')) return followedParams(was, drop(now));
  if (now.ref === was.ref) return followedParams(was, now);
  const refs = Object.fromEntries(Object.entries(now).filter(([k]) => REF_KEYS.test(k) && k !== 'ref_color'));
  return { ...drop(followedParams(was, now) ?? was), ...refs };
}
/** An alert's name or message after its indicator's title changed (the default name holds the title with its settings:
    "RSI (14, close) Crossing 70"); a name the person wrote without the title stays as it is. */
export const retitled = (text: string, was: string, now: string) => !was || was === now || !text.includes(was) ? text : text.split(was).join(now);
/** An indicator of the chart as it is now: its settings per output ("indicator:I13:rsi", "flow:FL34:value"), its title and its
    title under other settings. */
export interface LiveIndicator { outs: Map<string, Record<string, unknown>>; base: string; titleOf: (p: Record<string, unknown>) => string; bands?: Bands | null }
/** the mark, in `outs`, of a test against the STD band the value is drawn with: its alert names it with `bands` and follows that band, whatever Reference line is chosen beside it */
export const OWN_BAND = '#band';
/** whether a condition holds a number in its source's own unit (a level, a move in points); a percent has none, and a drawn line stands where the chart shows it */
const holdsLevel = (c: unknown): boolean => { const see = (x: unknown): boolean => isRec(x) && !(isRec(x.metric) && x.metric.fn === 'change_pct') && Object.entries(x).some(([k, v]) => (k === 'value' || k === 'value2') && typeof v === 'number' || k !== 'args' && k !== 'params' && see(v));
  return isRec(c) && c.kind === 'test' && see(c.test) };
/** Whether a number given to this source counts something else under other settings: of the alert list's own indicators (lab/deriv/alertOutputs.ts) when the output's unit or name is another, which says it exactly; of any other when one of the
    settings that say what is counted changed (MEANING). By the settings' names alone, a change of view (Imbalance, Net ...) of the same figures ended the following (ERRORS M2071) */
function otherNumber(was: Source & { params: Record<string, unknown> }, now: Record<string, unknown>): boolean {
  if (was.kind === 'contract' && derivHooks.alerts) { const of = (p: Record<string, unknown>) => derivHooks.alerts!.outputs(was.indicator, p).find(o => o.k === was.output), a = of(was.params), b = of(now); if (a && b) return a.unit !== b.unit || a.label !== b.label }
  return Object.keys(now).some(q => MEANING.test(q) && JSON.stringify(now[q]) !== JSON.stringify(was.params[q]));
}
/** the numbers the conditions compare with, in their order (a signal's 0.5 is none) */
export function levelsOf(conditions: readonly unknown[]): number[] {
  const out: number[] = [], signal = (s: unknown) => isRec(s) && (s.kind === 'event' || ['event', 'state', 'category'].includes(kindOf(s as Source)));
  const see = (x: unknown): void => { if (!isRec(x)) return; if (typeof x.value === 'number' && Object.keys(x).length === 1) { out.push(x.value); return }
    if (isRec(x.lhs) && signal(x.lhs) || isRec(x.metric) && x.metric.fn === 'category_change') return;
    for (const [k, v] of Object.entries(x)) if (k !== 'params' && k !== 'args') { if ((k === 'value' || k === 'value2') && typeof v === 'number') out.push(Math.abs(v)); else see(v) } };
  for (const c of conditions) if (isRec(c) && c.kind === 'test') see(c.test);
  return out;
}
/** EXEC-ALERT-LAYOUTS L1: an alert after the indicators of `changed` (by iid) took new settings on this page (layout `layout`):
    each source naming one of them in scope takes the settings it holds from the indicator now, and the name and message
    the new title; null when nothing of the alert changes (no reference, another layout, an output no longer drawn, the
    same settings). */
export function followed<A extends { conditions: readonly unknown[]; name: string; message: string }>(a: A, changed: ReadonlyMap<string, LiveIndicator>, layout: string | null, kept?: (a: A) => void):
    { conditions: A['conditions']; name: string; message: string } | null {
  let conditions = [...a.conditions], name = a.name, message = a.message, moved = false;
  a.conditions.forEach((c, k) => {
    for (const r of srcOf(c)) {
      const live = changed.get(r.iid);
      if (!live || !srcInScope(r, layout)) continue;
      /* UD548: an alert on the indicator's Deviation bands follows the bands' own settings too. Bands switched off, or past what
         an alert can measure, leave it on the bands it has */
      const b = r.bands && live.bands?.on && bandsFit(live.bands) ? rebanded(conditions[k], r.at, live.bands) : null;
      if (b) {
        conditions = conditions.map((x, j) => j === k ? b.cond : x);
        for (const p of ['By ', '(']) { name = retitled(name, p + b.was, p + b.now).slice(0, 120); message = retitled(message, p + b.was, p + b.now).slice(0, 2000) }
        moved = true;
      }
      const was = valueAt(conditions[k], r.at) as { kind?: string; indicator?: string; metric?: string; output?: string; params?: Record<string, unknown> } | undefined;
      if (!isRec(was) || !isRec(was.params) || (was.kind !== 'indicator' && was.kind !== 'flow' && was.kind !== 'contract')) continue;
      const id = `${was.kind}:${was.kind === 'flow' ? was.metric : was.indicator}:`, test = was.kind === 'flow' ? refTestOf(was.output) : null;
      // a test against a Reference line that is off now: the series it reads (UD545, followedRef)
      const own = !!test && !!r.bands, off = (p?: Record<string, unknown>) => own && p ? { ...p, ref: 'off' } : p;
      const now = live.outs.get(id + was.output + (own ? OWN_BAND : '')) ?? (test ? off(live.outs.get(id + test.of)) : undefined);
      if (!now) continue;
      const params = test ? followedRef(was.output, was.params, now) : followedParams(was.params, now);
      if (!params) continue;
      // what its number counts would change under it: the alert stays as it was made, and the person is told (ERRORS M1782)
      if (holdsLevel(conditions[k]) && kindOf(was as Source) === 'value' && !test && otherNumber(was as Source & { params: Record<string, unknown> }, params)) { kept?.(a); continue }
      conditions = conditions.map((x, j) => { if (j !== k) return x; const y = replacedAt(x, r.at, { ...was, params }) as Record<string, unknown>, t0 = live.titleOf(was.params!), t1 = live.titleOf(params);
        return y.src ? { ...y, src: (y.src as SrcRef[]).map(q => q.at === r.at && q.says ? { ...q, says: retitled(q.says, t0, t1).slice(0, 200) } : q) } : y });
      // the title before and after, each under the settings the alert holds (a start date it keeps while the chart's follows the view)
      const pairs: [string, string][] = [[live.titleOf(was.params), live.titleOf(params)]];
      if (test) pairs.push([refTestWords(was.output, was.params), refTestWords(was.output, params)], [refTestWords(was.output, was.params, '|').slice(1), refTestWords(was.output, params, '|').slice(1)]);
      for (const [a0, b0] of pairs) { name = retitled(name, a0, b0).slice(0, 120); message = retitled(message, a0, b0).slice(0, 2000) }
      moved = true;
    }
  });
  return moved ? { conditions: conditions as unknown as A['conditions'], name, message } : null;
}

/* ---- drawings ---------------------------------------------------------------------------------------------------- */

export const DRAWING_LINE_KINDS = ['trend-line', 'ray', 'extended-line', 'horizontal-line', 'horizontal-ray'];
export const DRAWING_ZONE_KINDS = ['parallel-channel', 'rectangle', 'price-range'];
/** The ops a drawing offers (shared/alert-geometry.ts opsOf: the worker reads the same list) with their labels. */
export function drawingOps(kind: string): { op: string; label: string }[] {
  // Above By and Below By read an indicator's line, not a drawing (the worker's opsOf has no such op on a drawing)
  if (DRAWING_LINE_KINDS.includes(kind) || kind === 'fib-retracement') return LINE_GROUPS[0].ops.filter(o => !GAP_OPS.includes(o.op));
  if (DRAWING_ZONE_KINDS.includes(kind)) return LINE_GROUPS[1].ops;
  if (kind === 'long-position' || kind === 'short-position') return [{ op: 'target_hit', label: 'Target Hit' }, { op: 'stop_hit', label: 'Stop Hit' }];
  return [];
}
export function drawingCondition(subject: Source, op: string, setId: string, drawingId: string, level?: number, height?: readonly [number, number] | null) {
  return { kind: 'drawing' as const, subject, op, drawing: { set_id: setId, drawing_id: drawingId, ...(level === undefined ? {} : { level }), ...(height && (height[0] !== 1 || height[1] !== 0) ? { height: [...height] } : {}) } };
}
/** a height in a pane as the figure that stands there (ERRORS M2073: sold is drawn below zero, a part of a hundred around its middle) */
export const asFigure = (v: number, height?: readonly [number, number] | null): number => height ? (v - height[1]) / height[0] || 0 : v;

/* ---- names and messages ------------------------------------------------------------------------------------------ */

const fmtNum = levelWords;
/** A source's words: "Close", "RSI (14, close) RSI", "FL34 value"; `label` names an indicator with its parameters (7A). */
export function sourceWords(s: Source, label?: (s: Source) => string): string {
  if (s.kind === 'price') return s.field[0].toUpperCase() + s.field.slice(1);
  return label ? label(s) : s.kind === 'flow' ? `${s.metric} ${s.output}` : `${s.indicator} ${s.output}`;
}
const targetWords = (t: Target | undefined, label?: (s: Source) => string) => !t ? '' : isValue(t) ? fmtNum(t.value)
  : isBand(t) ? `${sourceWords(t.line, label)} ${bandWords(t.band, t.sd, gapBars(t.bars))}` : sourceWords(t, label);
/** The default name of an alert of one line choice (7A: with the parameters of what it reads). */
export function lineName(c: LineChoice, label?: (s: Source) => string): string {
  const a = sourceWords(c.source, label), op = OP_LABEL[c.op];
  if (CHANNEL_OPS.includes(c.op) && isBand(c.upper) && isBand(c.lower)) return `${a} ${op} ${sourceWords(c.upper.line, label)} ${bandWords('both', c.upper.sd, gapBars(c.upper.bars))}`;
  if (CHANNEL_OPS.includes(c.op)) return `${a} ${op} ${targetWords(c.upper, label)} – ${targetWords(c.lower, label)}`;
  if (MOVE_OPS.includes(c.op)) return `${a} ${op} ${fmtNum(Math.abs(Number(c.amount)))}${c.op.endsWith('pct') ? '%' : ''} in ${c.bars} bars`;
  // ALERT_LINE_GAP_MOCKUP box 2: "Low Below By 3% SMA (20, close)", "Close Above By 2 std dev VWAP Rolling (20)"; the bars of a
  // Std dev unit only when not the default 20
  if (GAP_OPS.includes(c.op)) {
    const n = fmtNum(Math.abs(Number(c.amount))), u = c.gapUnit ?? 'pct';
    const by = u === 'pct' ? `${n}%` : u === 'sd' ? sdWords(Number(c.amount), gapBars(c.gapN)) : n;
    return `${a} ${op} ${by} ${targetWords(c.target, label)}`;
  }
  return `${a} ${op} ${targetWords(c.target, label)}`;
}
/** The message a new alert opens with (placeholders: CONTRACT.md 2.5). */
export const defaultMessage = (name: string) => `{{ticker}}, {{interval}} ${name}`;
export const PLACEHOLDERS = ['ticker', 'interval', 'close', 'value', 'target', 'time', 'name'] as const;
export type Placeholder = typeof PLACEHOLDERS[number];
/** ERRORS M850 (the user 2026-12-17: "di alert box masih ada tulisan {{}}?"; ALERTS_MOCKUP box 7): each placeholder as the
    person reads it; the template keeps the server's {{name}} (app/alerts.py message_of fills it when the alert fires) */
export const PLACEHOLDER_WORDS: Record<Placeholder, string> = { ticker: 'Ticker', interval: 'Interval', close: 'Close', value: 'Source value',
  target: 'Target value', time: 'Bar time', name: 'Alert name' };
export type MessagePart = { text: string } | { p: Placeholder };
const PH = new RegExp(`\\{\\{\\s*(${PLACEHOLDERS.join('|')})\\s*\\}\\}`, 'g');
/** a message template as its parts: the text between the placeholders, and the placeholders (as the server reads them) */
export function messageParts(t: string): MessagePart[] {
  const out: MessagePart[] = []; let at = 0;
  for (const m of t.matchAll(PH)) {
    if (m.index! > at) out.push({ text: t.slice(at, m.index) });
    out.push({ p: m[1] as Placeholder }); at = m.index! + m[0].length;
  }
  if (at < t.length) out.push({ text: t.slice(at) });
  return out;
}
/** the template of a message's parts (what is stored and sent) */
export const messageOf = (parts: readonly MessagePart[]): string => parts.map(x => 'p' in x ? `{{${x.p}}}` : x.text).join('');
/** the message in words: each placeholder its example value, or its word where the dialog has no value for it */
export const messageWords = (t: string, examples: Partial<Record<Placeholder, string>>): string =>
  messageParts(t).map(x => 'p' in x ? (examples[x.p] || PLACEHOLDER_WORDS[x.p]) : x.text).join('');
