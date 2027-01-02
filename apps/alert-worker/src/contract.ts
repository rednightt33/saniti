/* EXEC-COIN-ALERTS (the user 2026-12-30: "supaya alert worker juga bisa mendeteksi kripto dan indikator-indikator futures yang ada di kripto"): a reference to a futures indicator of a coin,
   {kind: 'contract', indicator: 'DV05', output: 'long', params}, as a series of the shared grammar. The formulas are the Terminal's own (terminal/src/app/lab/deriv/formulas.ts) with the settings of the
   chart, the figures the ones coins.ts lays on the frame's candles, and what may be read stands in the list the alert window is built from (alertOutputs.ts). */
import { canonicalJson } from '../../edge-bff/backtest/src/core/hash.ts';
import type { Calc } from '../../edge-bff/backtest/src/core/conditions.ts';
import { ScreenerError } from '../../edge-bff/screener/src/core/errors.ts';
import { installSeriesKind } from '../../edge-bff/screener/src/core/metrics.ts';
import type { ResolvedSeries } from '../../edge-bff/screener/src/core/metrics.ts';
import { DEFAULTS, F } from '../../edge-bff/terminal/src/calc/indicators.ts';
import '../../edge-bff/terminal/src/app/lab/deriv/formulas.ts';
import { ALERT_OUTPUTS, alertRefusal, alertUnit, needsTrade, SHARE_ROWS, TRADE_IDS } from '../../edge-bff/terminal/src/app/lab/deriv/alertOutputs.ts';
import { shareBreakout, shareBreaks } from '../../edge-bff/terminal/src/app/lab/shares/breakout.ts';
import { shareAbsorption } from '../../edge-bff/terminal/src/app/lab/shares/absorption.ts';
import { shareNet } from '../../edge-bff/terminal/src/app/lab/shares/net.ts';
import { moneyState } from '../../edge-bff/terminal/src/app/lab/shares/state.ts';
import { trappedBuyers } from '../../edge-bff/terminal/src/app/lab/shares/trapped.ts';
import { shareExhaustion } from '../../edge-bff/terminal/src/app/lab/shares/exhaustion.ts';
import { tradeFigures } from '../../edge-bff/terminal/src/app/lab/shares/tradeFlow.ts';
import type { Days } from '../../edge-bff/terminal/src/app/lab/shares/exhaustion.ts';
import { brokerFlowRows, tradeOnCandles } from '../../edge-bff/screener/src/core/flowmetrics.ts';
import { listProblem } from '../../edge-bff/shared/broker-entries.ts';
import REG from '../../edge-bff/terminal/src/app/lab/deriv/registry.json' with { type: 'json' };
import type { Figures } from '../../edge-bff/terminal/src/data/derivativeRows.ts';
import { migrateParams } from '../../edge-bff/terminal/src/data/typeChoice.ts';

export interface ContractRef { kind: 'contract'; indicator: string; output: string; params: Record<string, unknown> }
interface Param { k: string; label: string; type: string; def: unknown; opts?: string[]; min?: number; max?: number; /** how it is drawn alone */ drawn?: boolean }
interface Row { id: string; key: string; name: string; short?: string; params: Param[] }
const BY_ID = new Map<string, Row>([...REG as unknown as Row[], ...SHARE_ROWS as Row[]].map(r => [r.id, r]));
/* the ones of a share (lab/shares, on the beta alone; EXEC-BREAKOUT-ALERTS). What the prices alone tell is read when the candle has closed (loop.ts evaluate); what reads the brokers and HAKA/HAKI (`day`) once
   both are published for a day, for that day: as a Flow alert (engine.ts), on the days that have both (conditions.ts dataDaysOf) */
const SHARE = new Set(SHARE_ROWS.map(r => r.id));
type Outs = Record<string, (number | null)[]>;
const OF_DAY: Record<string, (c: Days, p: never) => Outs> = { FL901: shareExhaustion, FL902: shareBreakout, FL903: shareAbsorption, FL904: trappedBuyers, FL905: shareNet, FL906: moneyState, ...Object.fromEntries(TRADE_IDS.map(id => [id, tradeFigures(id)])) } as never;
/** a share's day as the page gives it to these formulas: the candles, the broker rows and the trade flow laid on them; null without the brokers' file */
const DAYS = new WeakMap<Calc, Days | null>();
function daysOf(c: Calc): Days | null {
  let d = DAYS.get(c); if (d !== undefined) return d; const b = c.meta.broker, dates = c.meta.dates ?? [], num = (x: ArrayLike<unknown>) => Array.from(x, v => typeof v === 'number' && Number.isFinite(v) ? v : null);
  d = !b ? null : { rows: brokerFlowRows(b.columns as never, dates), close: num(c.bars.C), high: num(c.bars.H), low: num(c.bars.L), volume: num(c.bars.V), trade: b.trade ? tradeOnCandles(b.trade, dates) : null, classification: { ...b.classification } };
  DAYS.set(c, d); return d;
}
/** whether a condition reads an indicator of a share */
export const readsShare = (x: unknown): boolean => refsIn(x).some(r => SHARE.has(r.indicator));
/** whether one of them reads the day's broker files */
export const readsDay = (x: unknown): boolean => refsIn(x).some(r => SHARE.has(r.indicator) && !!outOf(r)?.day);
/** whether one of them reads HAKA/HAKI beside them: a day counts once both files are there */
export const readsBoth = (x: unknown): boolean => refsIn(x).some(r => SHARE.has(r.indicator) && !!outOf(r)?.day && needsTrade(r.indicator));
/** the timeframes the ones on the prices are read on: their candles are days, or weeks and months made of them */
export const SHARE_FRAMES: readonly string[] = ['1D', '1W', '1M'];
/** the indicators an alert can read */
export const CONTRACT_IDS: readonly string[] = [...BY_ID.values()].filter(r => ALERT_OUTPUTS[r.key]).map(r => r.id);
/** how it is drawn, which no value reads: these on every indicator, and what the registry marks (`drawn`) */
const DRAWN = new Set(['plot', 'legend', 'legendShut', 'ref_color']), drawn = (row: Row, k: string): boolean => DRAWN.has(k) || !!row.params.find(q => q.k === k)?.drawn;
/** a number of candles or days no alert needs, and which would hold the engine */
const MOST = 5000;

const isObj = (x: unknown): x is Record<string, unknown> => !!x && typeof x === 'object' && !Array.isArray(x);
const refuse = (message: string, field: string, allowed?: readonly unknown[]): never => { throw new ScreenerError('INVALID_CONDITION', message, field, allowed ? { allowed: [...allowed] } : undefined) };

/** the output a reference names, and the settings it is read with (alertOutputs.ts `light`) */
const outOf = (r: ContractRef) => ALERT_OUTPUTS[BY_ID.get(r.indicator)?.key ?? '']?.find(o => o.k === r.output), readWith = (r: ContractRef): Record<string, unknown> => ({ ...r.params, ...outOf(r)?.light });
/** the reference checked and complete: every setting the figure reads named, those that only draw it left out */
export function checkContract(ref: unknown, field: string): { row: Row; ref: ContractRef } {
  const x = isObj(ref) ? ref : refuse(`${field} is a futures indicator of a coin (right: {"kind": "contract", "indicator": "DV05", "output": "long", "params": {}}).`, field) as never;
  const row = BY_ID.get(String(x.indicator)) ?? refuse(`${field}.indicator: ${String(x.indicator)} is not a futures indicator (right: "DV05").`, `${field}.indicator`, CONTRACT_IDS) as never;
  if (x.params !== undefined && !isObj(x.params)) refuse(`${field}.params is the settings of ${row.id} (right: {"roll": 4}).`, `${field}.params`);
  const given = migrateParams((x.params ?? {}) as Record<string, unknown>, row.params as never) /* an alert saved under a choice's name before (Taker Buy/Sell "Buyers %", now Flow share; EXEC UD1172) goes on */, params: Record<string, unknown> = { ...(DEFAULTS as Record<string, object>)[row.key] };
  for (const k of Object.keys(params)) if (drawn(row, k)) delete params[k];
  for (const q of row.params) if (!drawn(row, q.k)) params[q.k] = q.def;
  for (const [k, v] of Object.entries(given)) {
    if (drawn(row, k)) continue; const q = row.params.find(y => y.k === k), at = `${field}.params.${k}`; if (!q) { refuse(`${at}: ${row.id} has no setting "${k}".`, at, row.params.map(y => y.k)); continue }
    if (q.type === 'enum') { if (!q.opts?.includes(String(v))) refuse(`${at} is one of ${q.opts?.join(', ')}.`, at, q.opts) }
    else if (q.type === 'multi') { if (!Array.isArray(v) || !v.length || v.some(y => !q.opts?.includes(y))) refuse(`${at} is a list of one or more of ${q.opts?.join(', ')}.`, at, q.opts) }
    else if (q.type === 'brokers') { const wrong = Array.isArray(v) && !v.length ? null : listProblem(v); if (wrong) refuse(`${at} ${wrong}.`, at) }
    else if (q.type === 'boolean') { if (typeof v !== 'boolean') refuse(`${at} is true or false.`, at, [true, false]) }
    else if (typeof v !== 'number' || !Number.isFinite(v) || q.type === 'integer' && !Number.isInteger(v) || v < (q.min ?? 0) || v > (q.max ?? MOST)) refuse(`${at} is a ${q.type === 'integer' ? 'whole ' : ''}number from ${q.min ?? 0} to ${q.max ?? MOST}.`, at);
    params[k] = v;
  }
  const why = alertRefusal(row.key, params); if (why) refuse(`${field}: ${row.name} ${why}.`, field);
  const outs = ALERT_OUTPUTS[row.key].filter(o => !o.when || o.when(params)), out = outs.find(o => o.k === x.output) ?? refuse(`${field}.output: ${row.name} with these settings has no "${String(x.output)}" to read; one of ${outs.map(o => o.k).join(', ')}.`, `${field}.output`, outs.map(o => o.k)) as never;
  const never = alertRefusal(row.key, params, out.k); if (never) refuse(`${field}: ${row.name} ${never}.`, field);
  return { row, ref: { kind: 'contract', indicator: row.id, output: out.k, params } };
}

/** the contract's figures on the candles of a Calc (coins.ts); a Calc without them (a share, a coin with no contract) gives no value */
const FIGURES = new WeakMap<Calc, Figures>(), MADE = new WeakMap<Calc, Map<string, Outs>>();
export const holdContract = (c: Calc, f: Figures): void => { FIGURES.set(c, f) };
function valuesOf(c: Calc, row: Row, ref: ContractRef): (number | null)[] {
  const own = SHARE.has(row.id), day = own && !!outOf(ref)?.day, D = FIGURES.get(c), its = day ? daysOf(c) : null, of = its && (its.trade || !needsTrade(row.id)) ? its : null, none = () => new Array<number | null>(c.n).fill(null); if (own ? day && !of : !D) return none(); const p = readWith(ref);
  let made = MADE.get(c); if (!made) MADE.set(c, made = new Map()); const k = canonicalJson([row.key, day, p]); let o = made.get(k);
  if (!o) made.set(k, o = own ? day ? OF_DAY[row.id](of!, p as never) : shareBreaks({ close: c.bars.C as number[], high: c.bars.H as number[], low: c.bars.L as number[] }, p as never) : F[row.key]({ T: c.meta.dates, O: c.bars.O, H: c.bars.H, L: c.bars.L, C: c.bars.C, V: c.bars.V, D } as never, p as never) as unknown as Outs);
  return outOf(ref)!.from(o, ref.params);
}
export function resolveContract(given: unknown, field: string): ResolvedSeries {
  const { row, ref } = checkContract(given, field), out = ALERT_OUTPUTS[row.key].find(x => x.k === ref.output)!;
  return { kind: 'contract' as never, key: canonicalJson(ref), ref: ref as never, label: `${row.id}.${ref.output}`, unit: alertUnit(row.key, out, ref.params), historyClass: null, inputs: out.day ? [] : ['C'], comparableWith: null, compareLag: { gt: 0, lt: 0 },
    full: t => valuesOf(t.calc, row, ref) };
}
installSeriesKind('contract', resolveContract);

/** the futures indicators in a condition, anywhere in it */
const refsIn = (x: unknown): ContractRef[] => Array.isArray(x) ? x.flatMap(refsIn) : !isObj(x) ? [] : x.kind === 'contract' ? [x as unknown as ContractRef] : Object.values(x).flatMap(refsIn);
/** what alerts wait for before a candle is read (coins.ts WAITS): `reading` open interest or the accounts, which come after the candle; `flow` the candle's own figures */
export type ContractNeed = 'reading' | 'flow';
/** the columns made from a reading, by the name the formulas give them (derivativeRows.ts) */
const READINGS = new Set(['oi', 'ls', 'xl', 'xs', 'yl', 'ys', 'tl', 'ts', 'el', 'es']), NEEDS = new Map<string, ContractNeed>(), UP = [1, 2, 4, 3];
/** seen from the formula itself: it is run once on a few made-up candles, and what it asks for is noted, so a new indicator needs no line here */
function needOf(ref: ContractRef): ContractNeed {
  if (SHARE.has(ref.indicator)) return 'flow'; const row = BY_ID.get(ref.indicator)!, p = readWith(ref), k = canonicalJson([row.key, p]); let need = NEEDS.get(k); if (need) return need;
  const asked = new Set<string>(), D = new Proxy({}, { get: (_t, name) => { if (typeof name === 'string') asked.add(name); return name === 'step' ? 300 : name === 'quiet' ? { futures: false, spot: false } : name === 'lsBefore' ? [] : name === 'held' ? undefined : UP } });
  F[row.key]({ T: UP.map((_, i) => `2026-01-0${i + 1}`), O: UP, H: UP, L: UP, C: UP, V: UP, D } as never, p as never);
  NEEDS.set(k, need = [...asked].some(x => READINGS.has(x)) ? 'reading' : 'flow'); return need;
}
/** what an alert's conditions need of the contract; null: they read no futures indicator */
export function contractNeed(conditions: unknown): ContractNeed | null { const refs = refsIn(conditions); return !refs.length ? null : refs.some(r => needOf(r) === 'reading') ? 'reading' : 'flow' }
/** whether a condition reads a futures indicator anywhere in it */
export const readsContract = (x: unknown): boolean => refsIn(x).length > 0;
/** what a firing's value is, in the words of a short message: "Liquidated · Longs liquidated"; null for a state or an event (0 and 1) */
export function contractLabel(x: unknown): string | null {
  if (!isObj(x) || x.kind !== 'contract') return null; const row = BY_ID.get(String(x.indicator)), out = row && ALERT_OUTPUTS[row.key]?.find(o => o.k === x.output);
  return out?.kind === 'value' ? `${row!.name}: ${out.label}` : null;
}
/** an output that is a sum since the first candle loaded */
export const contractRunning = (x: unknown): boolean => isObj(x) && x.kind === 'contract' && !!ALERT_OUTPUTS[BY_ID.get(String(x.indicator))?.key ?? '']?.find(o => o.k === x.output)?.running;
/** what an output is; null: no reference to one */
export const contractFlag = (x: unknown): string | null => isObj(x) && x.kind === 'contract' ? ALERT_OUTPUTS[BY_ID.get(String(x.indicator))?.key ?? '']?.find(o => o.k === x.output)?.kind ?? null : null;
/** an output that is 1 on the candle it happens */
export const contractEvent = (x: unknown): boolean => { if (!isObj(x) || x.kind !== 'contract') return false; const row = BY_ID.get(String(x.indicator)); return !!row && ALERT_OUTPUTS[row.key]?.find(o => o.k === x.output)?.kind === 'event' };
