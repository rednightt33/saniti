/* A point-in-time Flow line (Buy VWAP · Anchored, Implied Cost · Anchored, Broker Inventory's total: backtest-worker/src/pit) as a series of the shared grammar, for alerts alone.

   Its condition was accepted and then could not be read (ERRORS M2069): the check went through the Backtest's own rules (pit/evaluate.ts), the reading through the Screener's binding, which knows the same ids under other
   parameters ("anchor: not a parameter of FL18") and has no FL51, so such an alert was stored, shown as active and never rang; and a transform of such a line (Above By, Moving Up) was refused when it was saved.
   Here it is a kind of series the worker gives the grammar itself (metrics.ts installSeriesKind, as contract.ts does): what is checked and what is read go through the one binding, every condition of the window included.
   The stored condition keeps its form ({"kind": "flow", "metric": "FL18", ...}): `asLines` names them this way for the binding, `asFlows` names them back.

   A line is computed once per published broker data and settings: an alert on the price is read at every new price, and the line does not move with it (35-45 ms a reading before, on a stock with every day since 2019). */
import { canonicalJson } from '../../edge-bff/backtest/src/core/hash.ts';
import type { Calc } from '../../edge-bff/backtest/src/core/conditions.ts';
import { FLOW_BY_ID, outputKind } from '../../edge-bff/screener/src/core/flowmetrics.ts';
import { installSeriesKind } from '../../edge-bff/screener/src/core/metrics.ts';
import type { ResolvedSeries } from '../../edge-bff/screener/src/core/metrics.ts';
import { dSeries } from '../../backtest-worker/src/pit/series.ts';
import { D_SPECS, checkDRef, isD } from '../../backtest-worker/src/pit/spec.ts';
import type { DRef } from '../../backtest-worker/src/pit/spec.ts';

const KIND = 'flow_line';
const isObj = (x: unknown): x is Record<string, unknown> => !!x && typeof x === 'object' && !Array.isArray(x);
const named = (x: unknown, from: string, to: string): unknown => Array.isArray(x) ? x.map(y => named(y, from, to)) : !isObj(x) ? x
  : { ...Object.fromEntries(Object.entries(x).map(([k, v]) => [k, named(v, from, to)])), ...(x.kind === from && isD(x.metric) ? { kind: to } : {}) };
/** a condition with its point-in-time lines as the series of this file, and back */
export const asLines = (x: unknown): unknown => named(x, 'flow', KIND);
export const asFlows = <T>(x: T): T => named(x, KIND, 'flow') as T;

type Num = number | null;
const num = (v: unknown): Num => typeof v === 'number' && Number.isFinite(v) ? v : null;
/** the lines of a stock's broker data (CalcMeta.flowShare: the published columns), by settings and by the prices they were computed on: let go with that data */
const LINES = new WeakMap<object, Map<string, Num[]>>();
/** the line on the candles up to the last day with broker data; the candles after it have none */
function lineOf(c: Calc, ref: DRef, key: string, field: string): Num[] {
  // counted from a day before the stock's broker data begins, it counts from that data's first day, as the chart draws it (a backtest leaves such a stock out: ANCHOR_BEFORE_DATA)
  const dates = c.meta.dates ?? [], cols = c.meta.broker?.columns, share = c.meta.flowShare, from = D_SPECS[ref.metric].date, first = cols?.rows ? cols.dates[0] : '';
  const own = String(ref.params[from]) < first ? { ...ref, params: { ...ref.params, [from]: first } } : ref, make = (): Num[] => Array.from(dSeries(c, own, field), num);
  if (!share || !cols?.rows) return make();
  const last = cols.dates[cols.dates.length - 1], C = c.bars.C; let n = dates.length; while (n > 0 && dates[n - 1] > last) n--;
  let h = n; for (let i = 0; i < n; i++) h = (Math.imul(h, 31) + Math.round((num(C[i]) ?? -1) * 1e4)) | 0;         // a price file written again moves the lines that are measured against the close
  let kept = LINES.get(share); if (!kept) LINES.set(share, kept = new Map());
  const k = `${key}|${n}|${h}`; let s = kept.get(k); if (!s) kept.set(k, s = make().slice(0, n));
  return [...s, ...new Array<Num>(dates.length - n).fill(null)];
}

/** the units the grammar compares series by: a price level with a price level, a percentage with a percentage, lots with lots */
function unitOf(r: DRef): { unit: string | null; comparableWith: 'close' | null } {
  if (r.unit === 'price') return { unit: 'price', comparableWith: 'close' };
  const e = FLOW_BY_ID[r.metric], given = e?.outputs.some(o => o.key === r.output && o.kind) ? outputKind(e, r.output, r.params as never).unit : null;
  return { unit: r.unit === 'pct' ? 'percent' : r.unit === 'flag' ? null : given ?? 'lots', comparableWith: null };
}
installSeriesKind(KIND, (given: Record<string, unknown>, field: string): ResolvedSeries => {
  const ref = checkDRef({ ...given, kind: 'flow' }, field), norm = { kind: KIND, metric: ref.metric, output: ref.output, params: ref.params }, key = canonicalJson(norm);
  return { kind: KIND as never, key, ref: norm as never, label: `${ref.metric}.${ref.output}`, ...unitOf(ref), historyClass: null, inputs: [], compareLag: { gt: 0, lt: 0 },
    full: t => {
      const s = lineOf(t.calc, ref, key, field);
      // on a candle after the newest broker data (the day that trades) the line is the last one known, as every Flow line an alert reads (CalcMeta.carryFlow, ERRORS T-07)
      if (t.calc.meta.carryFlow) for (let i = 1; i < s.length; i++) s[i] ??= s[i - 1];
      return s;
    } };
});
