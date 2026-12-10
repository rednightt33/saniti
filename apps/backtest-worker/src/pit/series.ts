/* EXEC-BACKTEST-REVAMP P4: a point-in-time reference's series on a ticker's bars, from its broker rows (the same FlowRows
   the Terminal's formulas read: flowmetrics.ts brokerFlowRows on the bars from its first to its last broker day). One
   computation per family and parameters serves every output (FL18, FL19, FL20, FL44, FL45 and cohort_changed of one
   cohort rule in one pass), kept per ticker. Checked per ticker: the anchor not before its first broker day
   (ANCHOR_BEFORE_DATA; a portfolio leaves such a stock out, signals.ts EXCLUDED_CODES). A named broker without rows
   is checked up to the period's end by the caller (namedWithoutRows): rows after it never decide a run. A value whose
   span from the anchor reads a bar whose basis the data up to that bar leaves unsettled (K3 a, P9, Stage C2: basis.ts
   basisDistorted; the lots are on the price basis, datafile.ts onPriceBasis) is used as computed and noted
   (EXEC-PRICE-DISTORTION, user 2026-11-24, UD41 A; FLOW_BASIS_CHANGE, a trade's flags.distortions); FLOW_PRE_2021 reads
   the anchor's date. */
import type { Calc } from '../../../edge-bff/backtest/src/core/conditions.ts';
import { basisDistorted } from '../basis.ts';
import { canonicalJson } from '../../../edge-bff/backtest/src/core/hash.ts';
import { ValidationError } from '../../../edge-bff/backtest/src/core/registry.ts';
import { brokerFlowRows } from '../../../edge-bff/screener/src/core/flowmetrics.ts';
import { anchored, candleAt, inventory, loaders } from './compute.ts';
import type { AnchoredParams, InventoryParams, LoadersParams, Num } from './compute.ts';
import { D_SPECS } from './spec.ts';
import type { DRef } from './spec.ts';

const MEMO = new WeakMap<Calc, Map<string, Record<string, Num[]>>>();

/** The first named broker of a reference without a row on or before `until` (a date), with its place in the list, or
    null: UNKNOWN_BROKER ("ZZ has no broker rows for BBCA") decided on the rows up to the period's end only. */
export function namedWithoutRows(c: Calc, ref: DRef, until: string): [code: string, k: number] | null {
  const named = Array.isArray(ref.params.brokers) ? ref.params.brokers as string[] : [], cols = c.meta.broker?.columns;
  if (!named.length || !cols) return null;
  const seen = new Set<string>();
  for (let k = 0; k < cols.rows && cols.dates[cols.D[k]] <= until; k++) seen.add(cols.brokers[cols.B[k]]);
  const k = named.findIndex(code => !seen.has(code));
  return k < 0 ? null : [named[k], k];
}

/** The series of a checked point-in-time reference on every bar of the ticker (null where it has no value). */
export function dSeries(c: Calc, ref: DRef, field: string): Num[] {
  const b = c.meta.broker, dates = c.meta.dates ?? [], ticker = c.meta.ticker ?? 'this stock';
  if (!b) throw new ValidationError('FLOW_UNAVAILABLE', field, `${field}: this condition reads the broker data, which is not loaded for ${ticker}.`);
  const cols = b.columns, spec = D_SPECS[ref.metric], p = ref.params, dateKey = spec.date, pf = `${field}.params`;
  if (!cols.rows) throw new ValidationError('FLOW_OUTPUT_EMPTY', field, `${field}: ${ticker} has no broker rows, so ${ref.metric} has no value.`);
  const first = cols.dates[0], last = cols.dates[cols.dates.length - 1], anchor = p[dateKey] as string;
  if (anchor < first) throw new ValidationError('ANCHOR_BEFORE_DATA', `${pf}.${dateKey}`, `${ticker} has broker data from ${first}; set params.${dateKey} on or after it.`);

  let memo = MEMO.get(c);
  if (!memo) MEMO.set(c, memo = new Map());
  const key = canonicalJson([spec.family, p]);
  let out = memo.get(key);
  // the bars from the first to the last broker day (the Terminal's FlowRows are on those candles), on these columns
  const compute = (columns: typeof cols): Record<string, Num[]> => {
    let lo = 0; while (lo < dates.length && dates[lo] < first) lo++;
    let hi = dates.length - 1; while (hi >= 0 && dates[hi] > last) hi--;
    const w = dates.slice(lo, hi + 1), R = brokerFlowRows(columns as never, w), C = c.bars.C as ArrayLike<number | null>;
    const close: Num[] = w.map((_, k) => { const v = C[lo + k]; return typeof v === 'number' && Number.isFinite(v) ? v : null });
    const part: Record<string, Num[]> = spec.family === 'anchored' ? anchored(R, w, close, p as unknown as AnchoredParams)
      // FL23's auto_c reads the closes for its Corr. (calc/invPick.ts), the first session's with the bar before it
      : spec.family === 'inventory' ? inventory(R, w, close, lo > 0 && typeof C[lo - 1] === 'number' && Number.isFinite(C[lo - 1]) ? C[lo - 1] as number : null, p as unknown as InventoryParams)
      : loaders(R, w, close, p as unknown as LoadersParams);
    const res: Record<string, Num[]> = {};
    for (const [k, s] of Object.entries(part)) { const full: Num[] = new Array(dates.length).fill(null); for (let j = 0; j < s.length; j++) full[lo + j] = s[j]; res[k] = full }
    return res;
  };
  if (!out) {
    out = compute(cols);
    // EXEC-PRICE-DISTORTION R3 (re-check 2026-11-25): on a bar before an action's `decided` date whose span from the
    // anchor crosses its ex date, the value is the one the traded lots give, as the data of that day had them (the
    // publisher published `pending`, the lots unscaled); grammar.ts pointInTime has the rule
    const acts = (b.basis ?? []).filter(x => x.status === 'terms' && x.factor !== 1), a0 = candleAt(dates, anchor);
    const bars = acts.length && cols.traded ? Array.from({ length: dates.length }, (_, i) => i).filter(i => i >= a0 && acts.some(x => dates[a0] < x.ex && x.ex <= dates[i] && dates[i] < (x.decided ?? x.ex))) : [];
    if (bars.length) {
      const traded = compute(cols.traded!);
      for (const [k, s] of Object.entries(out)) for (const i of bars) s[i] = traded[k]?.[i] ?? null;
    }
    memo.set(key, out);
  }
  const name = spec.family === 'anchored' ? (ref.output === 'cohort_changed' ? 'cohort_changed' : ref.metric) : ref.output;
  const s = [...out[name]], unit = spec.outputs[ref.output];
  // K3 a, P9, Stage C2 (user 2026-11-16 "A", M459 items 1, 9), EXEC-PRICE-DISTORTION (UD41 A): every output from the
  // anchor over an action whose basis is not settled, or not decided on that bar, is noted as distorted and used as
  // computed (basis.ts; before EXEC-PRICE-DISTORTION it was left empty); the per-day guard reads a price or percentage
  // only (FL51's share is a ratio of lots)
  const notes = c.flowNotes ??= { depth: 0, distorted: new Set<number>() };
  if (!notes.first || anchor < notes.first) notes.first = anchor;
  if ((p.boards as string[]).some(x => x !== 'Regular')) notes.crossing = true;
  const a = candleAt(dates, anchor), offDays = (unit === 'price' || unit === 'pct') && !(ref.metric === 'FL51' && ref.output === 'share');
  for (let i = a; i < s.length; i++) if (s[i] !== null && !notes.distorted.has(i) && basisDistorted(c, a, i, offDays)) notes.distorted.add(i);
  return s;
}
/** The bars of a point-in-time reference's series that are distorted by the rule dSeries notes them with (its span
    from the anchor; the per-day guard for a price or a percentage): the entry conditions' FlowNotes.entry. */
export function dDistorted(c: Calc, ref: DRef, s: ArrayLike<Num | undefined>): number[] {
  const spec = D_SPECS[ref.metric], unit = spec.outputs[ref.output], a = candleAt(c.meta.dates ?? [], ref.params[spec.date] as string);
  const offDays = (unit === 'price' || unit === 'pct') && !(ref.metric === 'FL51' && ref.output === 'share'), out: number[] = [];
  for (let i = Math.max(0, a); i < s.length; i++) if (s[i] !== null && s[i] !== undefined && basisDistorted(c, a, i, offDays)) out.push(i);
  return out;
}
