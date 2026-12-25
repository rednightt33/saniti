/* EXEC-BACKTEST-REVAMP P6 (user decision 3, 2026-11-15: the look-ahead test is a mandatory CI gate; ERRORS M448): a value
   on day t may use only data up to t. For every series the backtest can read, the value computed on the full data and the
   value computed on the data cut at t must be equal on every day up to t. The series are derived from the registries
   (the 53 indicators with short, long and extreme parameters and every option; the transform functions the shared
   grammar implements with every combination of their choices, and its pattern types; the 20 candles; the Flow
   indicators with every option), so a new entry is covered
   without a list here, and a coverage check fails when one has no case. The engine is checked as a whole too: the same
   request on the full data and on the data cut at t gives the same ledger. EXEC-MULTI-TIMEFRAME F2: an intraday run on
   the data known by the close of its bar t (the 1h bars up to t, the 4h and daily bars completed by then, the broker
   rows of the sessions ended by then) reads on every bar up to t what it reads on the full data, each condition of its
   own timeframe, a higher one and the daily one, and a broker value from the first bar of the next session (2A). A deliberately leaking series (a centred
   moving average) must be caught (self-test). Synthetic data only (tests/lookahead/fixture.ts); the real-data run is
   verification/backtest/lookahead/real_data.ts. */
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { F } from '../../edge-bff/terminal/src/calc/indicators.ts';
import { probeMtf } from '../../edge-bff/terminal/src/calc/mtf.ts';
import * as TF from '../../edge-bff/terminal/src/calc/flow.ts';
import FLOW_REG from '../../edge-bff/terminal/src/data/flowRegistry.json' with { type: 'json' };
import { REGISTRY, ValidationError, resolveParams } from '../../edge-bff/backtest/src/core/registry.ts';
import { Calc, FLOW, PRICE_ACTION, conditionSeries, flowCondition, priceActionCondition } from '../../edge-bff/backtest/src/core/conditions.ts';
import { CANDLE_IDS, candlePattern, candleSignal } from '../../edge-bff/backtest/src/core/candles.ts';
import { flowData } from '../../edge-bff/backtest/src/core/flow.ts';
import { prepare, run, tickerCalc as engineCalc } from '../../edge-bff/backtest/src/core/engine.ts';
import type { MarketData } from '../../edge-bff/backtest/src/core/engine.ts';
import { alignIndex, projectSignal } from '../../edge-bff/backtest/src/core/frames.ts';
import { IMPLEMENTED_PATTERNS, IMPLEMENTED_TRANSFORMS, resolveSignal } from '../../edge-bff/screener/src/core/transforms.ts';
import { resolveSeries, tickerCalc } from '../../edge-bff/screener/src/core/metrics.ts';
import { METRICS_CATALOG } from '../../edge-bff/screener/src/core/catalog.ts';
import { SCREENER_REGISTRY } from '../../edge-bff/screener/src/core/registry.ts';
import { brokerColumns, head, intradayMarket, knownBy, market, tradeRows, type IntradayTicker, type Row, type Ticker } from './lookahead/fixture.ts';
import { changeBars, cutsFor } from '../../edge-bff/screener/tests/core/cuts.ts';
import { installBacktestGrammar, seriesOfRef } from '../src/grammar.ts';
import { onPriceBasis, tradeFlowDays } from '../../edge-bff/backtest/src/core/datafile.ts';
import type { BasisAction } from '../../edge-bff/backtest/src/core/datafile.ts';

installBacktestGrammar();
const M = market(), A = M.stocks[0], N = A.dates.length, CUTS = [150, 260, 390, 520];
const tradeDoc = (t: string, rows: ReturnType<typeof tradeRows>) => { const C = ['d', 'bv', 'sv', 'bl', 'sl', 'bf', 'sf'] as const; return { schema_version: 1, dataset: 'trade_flow', ticker: t, columns: [...C], ...Object.fromEntries(C.map(c => [c, rows.map(r => r[c])])) } };
const TRADE = tradeRows(A, 41);     // EXEC-TRADE-FLOW-IND: the gate's trade flow of stock A
const TERMINAL_HINDSIGHT = ['FL18', 'FL19', 'FL20', 'FL23', 'FL44', 'FL45', 'FL51', 'FL52'];   // ERRORS M448; the backtest uses point-in-time versions

type Out = Record<string, unknown> | null;
const num = (v: unknown) => typeof v === 'number' && Number.isFinite(v) ? v : null;
/** Which outputs of a check changed after its first cut in one of its cases (re-check of 2026-11-25, recheck2/NEW-1:
    a read of a later bar can show only where a series changes, cuts.ts): a series that changes in none of
    the cases the gate checks it in is one the gate cannot see a look-ahead in, so each check asserts it has none. */
class Coverage {
  seen = new Set<string>(); moved = new Set<string>();
  note(name: string, full: Out, total: number, cuts: readonly number[]): void {
    const lo = Math.min(...cuts);
    for (const [k, s] of Object.entries(full ?? {})) {
      if (k.startsWith('_') || !s || typeof (s as ArrayLike<unknown>).length !== 'number') continue;
      this.seen.add(`${name}.${k}`);
      if (changeBars(s as ArrayLike<unknown>, total).some(j => j >= lo && j <= total - 2)) this.moved.add(`${name}.${k}`);
    }
  }
  /** the outputs seen that never changed after the first cut */
  missing(): string[] { return [...this.seen].filter(k => !this.moved.has(k)).sort() }
}
/** The first difference on days up to each cut between `run(N)` and `run(cut + 1)`; null when none. The cuts are the
    fixed ones and, per output, bars where the full run's value changes (cuts.ts cutsFor: a read of the next
    bar shows only there; re-check of 2026-11-25, recheck2/NEW-1). `cover`: the coverage to note the outputs in, and the
    name to note them under. */
function leak(runAt: (n: number) => Out, cuts = CUTS, total = N, cover?: [Coverage, string]): string | null {
  const full = runAt(total);
  if (!full) return null;
  cover?.[0].note(cover[1], full, total, cuts);
  for (const c of cutsFor(full, total, cuts)) {
    const part = runAt(c + 1) ?? {};
    for (const k of new Set([...Object.keys(full), ...Object.keys(part)])) {
      if (k.startsWith('_')) continue;
      const a = full[k] as ArrayLike<unknown> | undefined, b = part[k] as ArrayLike<unknown> | undefined;
      if (!a || !b || typeof a.length !== 'number' || typeof b.length !== 'number') { if (!a !== !b) return `cut ${c}: output ${k} only with ${a ? 'the full' : 'the cut'} data`; continue }
      for (let i = 0; i <= c; i++) {
        const x = num(a[i]), y = num(b[i]);
        if ((x === null) !== (y === null) || (x !== null && y !== null && Math.abs(x - y) > 1e-9 * Math.max(1, Math.abs(x)))) return `cut ${c}: ${k}[${i}] full ${a[i]} vs cut ${b[i]}`;
      }
    }
  }
  return null;
}
const bars = (t: Ticker, n: number) => head(t, n).bars;
const safely = (f: () => Out): Out => { try { return f() } catch { return null } };   // a refused setting is not a series

test('self-test: a centred moving average (it reads the next bars) is caught', () => {
  const centred = (n: number) => { const c = bars(A, n).C as number[]; return { v: c.map((_, i) => i < 2 || i + 2 >= c.length ? null : (c[i - 2] + c[i - 1] + c[i] + c[i + 1] + c[i + 2]) / 5) } };
  assert.match(leak(centred) ?? '', /cut/);
});

/* EXEC-ALPHA-SMI-MTF: a formula whose parameters name timeframes it reads runs with the stand-in frames derived from the
   bars it is given (calc/mtf.ts probeMtf): cut at t, its frames are cut at t too, so a value that reads a later day's
   intraday bar shows as a leak */
const MTF = new Set(REGISTRY.indicators.filter(r => r.params.some(p => p.reads_timeframe)).map(r => r.key));
/* The intraday history is shorter than the daily one (EXEC.md UD176: about 105 sessions of 5m bars per stock against the
   daily bars since 2018), so the stand-in intraday frames start at day INTRADAY_FROM, after the first cut: a series that
   starts with them (an intraday SMI and its flags) changes there and the gate cuts there (ERRORS M712). The day is
   fixed, not a share of the bars, so a cut run and the full run hold the same frames up to the cut. */
const INTRADAY_FROM = 200;
const gateMtf = (b: ReturnType<typeof bars>) => {
  const m = probeMtf(b), frames: typeof m.frames = {};
  for (const [tf, f] of Object.entries(m.frames)) {
    const skip = Math.min(b.C.length, INTRADAY_FROM) * f.T.length / Math.max(1, b.C.length);   // PROBE_SPLIT bars a day
    const cut = (a: ArrayLike<number>) => Array.from(a).slice(skip);
    frames[tf] = { T: f.T.slice(skip), O: cut(f.O), H: cut(f.H), L: cut(f.L), C: cut(f.C) };
  }
  return { ...m, frames };
};
const formula = (key: string) => MTF.has(key) ? (b: ReturnType<typeof bars>, p: Record<string, unknown>) => F[key]({ ...b, mtf: gateMtf(b) } as never, p) : F[key];
test('every registry indicator (53 released and any at the lab stage): defaults, short, long and extreme numbers, every option', () => {
  const leaks: string[] = [], cover = new Coverage(); let runs = 0;
  // every registry indicator has its formula in this process (a lab one through loader/register.mjs): `safely` below
  // reads a refused setting as no series, so a missing formula would pass the gate unseen (lab dry run, 2026-11-23)
  assert.deepEqual(REGISTRY.indicators.filter(r => typeof F[r.key] !== 'function').map(r => r.id), []);
  // ... and computes: its defaults run outside `safely` and give at least one finite value, so a formula that throws on
  // every call (a missing DEFAULTS entry, a wrong need) fails here naming it (test-out of 2026-11-23, LLA-F1)
  const dead: string[] = [];
  for (const r of REGISTRY.indicators) {
    try {
      const out = formula(r.key)(bars(A, N), resolveParams(r, {})) as Record<string, unknown> | null;
      const finite = Object.values(out ?? {}).some(a => a != null && typeof (a as ArrayLike<unknown>).length === 'number'
        && Array.from(a as ArrayLike<unknown>).some(x => num(x) !== null));
      if (!finite) dead.push(`${r.id}: no finite value at its defaults`);
    } catch (e) { dead.push(`${r.id}: ${(e as Error).message}`) }
  }
  assert.deepEqual(dead, []);
  for (const r of REGISTRY.indicators) {
    const variants: Record<string, unknown>[] = [{}];
    for (const p of r.params) {
      if (p.type === 'integer' || p.type === 'number') {
        const d = Number(p.default), lo = p.min ?? (p.type === 'integer' ? 1 : d / 4), hi = p.max ?? d * 10;
        for (const v of [lo, Math.min(hi, d * 3), hi, p.type === 'integer' ? Math.min(hi, 400) : hi]) variants.push({ [p.key]: p.type === 'integer' ? Math.round(v) : v });
      } else if (p.type === 'enum') for (const o of p.options ?? []) variants.push({ [p.key]: o });
      else if (p.type === 'boolean') variants.push({ [p.key]: true }, { [p.key]: false });
    }
    for (const v of variants) {
      let params: Record<string, unknown>;
      try { params = resolveParams(r, v) } catch { continue }
      runs++;
      const l = leak(n => safely(() => formula(r.key)(bars(A, n), params)), CUTS, N, [cover, r.id]);
      if (l) leaks.push(`${r.id} ${JSON.stringify(v)}: ${l}`);
    }
  }
  assert.ok(runs > 200, `${runs} parameter sets`);
  assert.deepEqual(leaks, []);
  // every output changes in one of its cases, so a read of a later bar in it can show (cuts.ts)
  assert.deepEqual(cover.missing(), []);
});

test('the price-action conditions, every operator, and the core flow conditions', () => {
  const leaks: string[] = [], cover = new Coverage();
  for (const [type, spec] of Object.entries(PRICE_ACTION)) for (const op of spec.ops) for (const t of M.stocks) {
    const cond = { id: 'x', kind: 'price_action', type, op, ...(spec.value ? { value: type === 'dip' ? -0.02 : 1.5 } : {}) } as Parameters<typeof priceActionCondition>[1];
    const total = t.dates.length, cuts = CUTS.filter(c => c < total - 1);
    const l = leak(n => ({ s: priceActionCondition(new Calc(bars(t, n)), cond) }), cuts, total, [cover, `${type}:${op}`]);
    if (l) leaks.push(`${t.ticker} ${type}:${op}: ${l}`);
  }
  for (const t of M.stocks) for (const type of Object.keys(FLOW)) for (const length of [1, 5, 20]) {
    const cond = { id: 'f', kind: 'flow', type, op: 'gt', params: { length, ...(type === 'broker' ? { broker: 'SQ' } : {}) }, value: 0 } as Parameters<typeof flowCondition>[1];
    const total = t.dates.length, cuts = CUTS.filter(c => c < total - 1);
    const l = leak(n => { const d = t.dates.slice(0, n), rows = M.rows[t.ticker].filter(r => r.d <= d[d.length - 1]);
      return safely(() => ({ s: flowCondition(new Calc(head(t, n).bars, flowData(rows, d)), cond) })) }, cuts, total, [cover, type]);
    if (l) leaks.push(`${t.ticker} ${type}(${length}): ${l}`);
  }
  assert.deepEqual(leaks, []);
  assert.deepEqual(cover.missing(), []);
});

/** A candle pattern's parameter sets: its defaults, each number at its minimum and maximum, each option. */
function candleVariants(id: string): Record<string, unknown>[] {
  const out: Record<string, unknown>[] = [{}];
  for (const q of candlePattern(id).params as { key: string; type: string; min?: number; max?: number; options?: string[] }[]) {
    if (q.type === 'enum') for (const o of q.options ?? []) out.push({ [q.key]: o });
    else for (const v of [q.min, q.max]) if (typeof v === 'number') out.push({ [q.key]: v });
  }
  return out;
}

test('the 20 candlestick patterns: their defaults, each setting at its limits and options, on every stock', () => {
  // re-check of 2026-11-25 (recheck2/NEW-1): at their defaults on one stock three patterns never fired, so the gate could
  // not see a later bar read in them; each pattern now fires in one of its cases (Coverage)
  const leaks: string[] = [], cover = new Coverage();
  for (const id of CANDLE_IDS) for (const v of candleVariants(id)) for (const t of M.stocks) {
    const total = t.dates.length, cuts = CUTS.filter(c => c < total - 1);
    const l = leak(n => safely(() => ({ s: candleSignal(bars(t, n), id, v) })), cuts, total, [cover, id]);
    if (l) leaks.push(`${id} ${t.ticker} ${JSON.stringify(v)}: ${l}`);
  }
  assert.equal(CANDLE_IDS.length, 20);
  assert.deepEqual(leaks, []);
  assert.deepEqual(cover.missing(), []);
  assert.equal(cover.seen.size, 20);
});

test('self-test: a read of the next bar in a sparse series is caught on the cuts derived from it (a category, a category change, every candlestick pattern)', () => {
  // re-check of 2026-11-25 (wf_c2fe2424-bf4/screener:recheck2/NEW-1): on the four fixed cuts a read of bar i+1 inside
  // in_categories or category_change passed the gate, and shifting every pattern one bar ahead turned it red for 2 of
  // 20. Each causal series below is read one bar ahead in the two ways of cuts.ts: clamped to the data (the
  // last bar reads itself) and shifted (the last bar 0)
  const clamped = (s: ArrayLike<unknown>) => Array.from(s, (_, i) => s[Math.min(i + 1, s.length - 1)]);
  const shifted = (s: ArrayLike<unknown>) => Array.from(s, (_, i) => i + 1 < s.length ? s[i + 1] : 0);
  const cases: [string, Ticker, number[], (n: number) => ArrayLike<unknown>][] = [];
  // the category transforms on the registry's coded output (one category of several; every change between two)
  const coded = (() => { for (const ind of SCREENER_REGISTRY.indicators) for (const o of ind.outputs) if ((o as { categories?: unknown[] }).categories?.length) return { ref: { kind: 'indicator', indicator: ind.id, output: o.key }, keys: ((o as { categories: { key: string }[] }).categories).map(c => c.key) }; return null })();
  assert.ok(coded, 'an output coded in categories');
  for (const [fn, args] of [['in_categories', { categories: coded!.keys[0] }], ['category_change', { changes: coded!.keys.flatMap(a => coded!.keys.filter(b => b !== a).map(b => `${a}>${b}`)).join(',') }]] as const)
    cases.push([fn, A, CUTS, n => resolveSeries({ kind: 'transform', fn, of: coded!.ref, args } as never, 'gate', { capBudgetMs: 2000 } as never).full(tickerCalc({ ticker: A.ticker, dates: A.dates.slice(0, n), bars: bars(A, n) })) as ArrayLike<unknown>]);
  // every pattern on the first case where it fires (its defaults when it does on a stock)
  for (const id of CANDLE_IDS) {
    let found = false;
    for (const v of candleVariants(id)) for (const t of M.stocks) {
      if (found) break;
      const s = safely(() => ({ s: candleSignal(bars(t, t.dates.length), id, v) }))?.s as Uint8Array | undefined;
      if (s && changeBars(s).some(j => j >= CUTS[0] && j <= t.dates.length - 2)) { found = true; cases.push([`${id} ${JSON.stringify(v)} ${t.ticker}`, t, CUTS.filter(c => c < t.dates.length - 1), n => candleSignal(bars(t, n), id, v)]) }
    }
    assert.ok(found, `${id} fires in one of its cases`);
  }
  const missed: string[] = [];
  for (const [name, t, cuts, s] of cases) {
    assert.equal(leak(n => ({ s: s(n) }), cuts, t.dates.length), null, `${name} itself is causal`);
    for (const [how, plant] of [['clamped', clamped], ['shifted', shifted]] as const)
      if (!/cut/.test(leak(n => ({ s: plant(s(n)) }), cuts, t.dates.length) ?? '')) missed.push(`${name} read one bar ahead (${how})`);
  }
  assert.equal(cases.length, 22);
  assert.deepEqual(missed, []);
});

test('the shared grammar: every transform function and every pattern type it implements', () => {
  const ihsgAt = (n: number) => ({ ticker: 'IHSG', dates: M.ihsg.dates.slice(0, n), bars: head(M.ihsg, n).bars });
  const opts = (n: number) => ({ capBudgetMs: 2000, index: ihsgAt(n) });
  // an operand of the right kind for each function, found in the screener registry by the test forms it offers
  const outputWith = (form: string) => { for (const ind of SCREENER_REGISTRY.indicators) for (const o of ind.outputs) if (o.tests.some(t => t.form === form)) return { kind: 'indicator', indicator: ind.id, output: o.key }; return null };
  const close = { kind: 'price', field: 'close' }, volume = { kind: 'price', field: 'volume' }, open = { kind: 'price', field: 'open' };
  // gap (EXEC-ALERT-LINE-GAP) takes a price level, as pct_distance does
  const ofFor: Record<string, unknown> = { pct_distance: outputWith('value_pct_distance'), band_position: outputWith('value_band_position'),
    in_categories: outputWith('state_category'), category_change: outputWith('event_category_change'), gap: outputWith('value_pct_distance') };
  // the category transforms (EXEC-PINE-INDICATORS): one category of several (every category chosen is 1 wherever the
  // input has a value and would hide a read of a later bar: the re-check of 2026-11-23, recheck2/NEW-1), every change
  // between two, of the output's own categories in the registry
  const catsOf = (r: unknown) => { const x = r as { indicator: string; output: string } | null;
    const o = x && SCREENER_REGISTRY.indicators.find(i => i.id === x.indicator)?.outputs.find(q => q.key === x.output) as { categories?: { key: string }[] } | undefined;
    return (o?.categories ?? []).map(c => c.key) };
  const catArgs = (fn: string): Record<string, unknown> => { const k = catsOf(ofFor[fn]);
    return fn === 'in_categories' ? { categories: k[0] } : { changes: k.flatMap(a => k.filter(b => b !== a).map(b => `${a}>${b}`)).join(',') } };
  // every combination of a transform's choices (its catalog arguments of type enum, screener-metrics.json), the defaults
  // of its numbers: a read of a later bar may sit in one form only (gap's three units and four prices, EXEC-ALERT-LINE-GAP;
  // vs_average's averages and forms; distance_to_extreme's extremes and forms)
  const choices = (fn: string): Record<string, unknown>[] => (METRICS_CATALOG.transforms.find(t => t.fn === fn)?.args ?? []).filter(a => a.type === 'enum')
    .reduce<Record<string, unknown>[]>((vs, a) => vs.flatMap(v => (a.options ?? []).map(o => ({ ...v, [a.key]: o }))), [{}]);
  const leaks: string[] = [], ran = new Set<string>(), cover = new Coverage();
  for (const fn of IMPLEMENTED_TRANSFORMS) for (const choice of choices(fn)) {
    const name = Object.keys(choice).length ? `${fn} ${JSON.stringify(choice)}` : fn;
    const ref: Record<string, unknown> = { kind: 'transform', fn, of: ofFor[fn] ?? close,
      args: { ...choice, ...(fn === 'ratio' ? { by: volume } : fn === 'relative' ? { by: open } : fn === 'in_categories' || fn === 'category_change' ? catArgs(fn) : {}) } };
    const l = leak(n => { const t = tickerCalc({ ticker: A.ticker, dates: A.dates.slice(0, n), bars: bars(A, n) });
      const r = resolveSeries(ref as never, 'gate', opts(n)); ran.add(fn); return { s: r.full(t) as ArrayLike<unknown> } }, CUTS, N, [cover, name]);
    if (l) leaks.push(`${name}: ${l}`);
  }
  // the gap cases: three units by four prices
  assert.equal(choices('gap').length, 12);
  // each pattern on every stock at its defaults; a candlestick pattern that changes on none (it seldom fires at its
  // defaults) also at its settings' limits and options until one changes it (Coverage: else the gate cannot see a later
  // bar read in it, re-check of 2026-11-25)
  for (const type of IMPLEMENTED_PATTERNS) {
    const sets = [{}, ...(CANDLE_IDS.includes(type) ? candleVariants(type).slice(1) : [])];
    for (const params of sets) {
      if (params !== sets[0] && !cover.missing().includes(`pattern:${type}.s`)) break;
      for (const tk of M.stocks) {
        let ok = true;
        const total = tk.dates.length, cuts = CUTS.filter(c => c < total - 1), ihsg = (n: number) => opts(M.ihsg.dates.indexOf(tk.dates[n - 1]) + 1);
        const l = leak(n => { const t = tickerCalc({ ticker: tk.ticker, dates: tk.dates.slice(0, n), bars: bars(tk, n) });
          try { return { s: resolveSignal({ kind: 'pattern', type, params } as never, 'gate', ihsg(n)).full(t) as ArrayLike<unknown> } } catch { ok = false; return null } }, cuts, total, [cover, `pattern:${type}`]);
        if (ok) ran.add(`pattern:${type}`);
        if (l) leaks.push(`pattern ${type} ${tk.ticker} ${JSON.stringify(params)}: ${l}`);
      }
    }
  }
  assert.deepEqual(IMPLEMENTED_TRANSFORMS.filter(fn => !ran.has(fn)), [], 'a transform function without a gate case');
  assert.ok(IMPLEMENTED_PATTERNS.filter(t => ran.has(`pattern:${t}`)).length >= 20);
  assert.deepEqual(leaks, []);
  assert.deepEqual(cover.missing(), []);
});

/** A Flow parameter's numbers to try beside its default: its minimum, three times its default and its maximum, capped at
    400 sessions (the fixture has about 600), integers for an int parameter. */
function numericVariants(q: { kind: string; default?: unknown; min?: number; max?: number }): number[] {
  const d = Number(q.default), lo = q.min ?? (q.kind === 'int' ? 1 : d / 4), hi = Math.min(q.max ?? (Number.isFinite(d) ? d * 10 : 400), 400);
  const vs = [lo, Number.isFinite(d) ? Math.min(hi, d * 3) : hi, hi].filter(v => Number.isFinite(v));
  return [...new Set(vs.map(v => q.kind === 'int' ? Math.round(v) : v))].filter(v => v !== d);
}

test('Flow FL01-FL52 with every option: only the Terminal hindsight group reads future data (ERRORS M448)', () => {
  // insider rows on sessions after the first cut too (FL31 reads them; without any it never changes and the gate could not
  // see a later read in it: re-check of 2026-11-25, Coverage), each in the data cut at t only when made on or before t
  const INSIDER = [{ t: 120, value: 5e8 }, { t: 300, value: -2e8 }, { t: 450, value: 1e8 }, { t: 505, value: 3e8 }];
  const ctxAt = (t: Ticker, rows: Row[], n: number): TF.FlowContext => {
    const d = t.dates.slice(0, n), at = new Map(d.map((x, k) => [x, k])), b = head(t, n).bars;
    return { rows: TF.flowRows(rows.filter(r => r.d <= d[d.length - 1]), n, x => at.get(x) ?? -1), dates: d, close: b.C as number[], volume: b.V as number[],
      insider: INSIDER.filter(x => x.t < n), classification: { AA: 'Institutional-heavy', BK: 'Retail-heavy', SQ: 'Institutional-heavy', YP: 'Retail-heavy', XL: 'Mixed' },
      // EXEC-TRADE-FLOW-IND: the trade flow cut at n as every other input (a session after the cut is not in the data)
      trade: TF.tradeFlow(TRADE.filter(r => r.d <= d[d.length - 1]), n, x => at.get(x) ?? -1) };
  };
  const leaking = new Set<string>(), cover = new Coverage(); let runs = 0;
  for (const r of (FLOW_REG as { indicators: { id: string; params: { key: string; kind: string; options?: unknown[] }[] }[] }).indicators) {
    const variants: Record<string, unknown>[] = [{}];
    for (const q of r.params as { key: string; kind: string; options?: unknown[]; default?: unknown; min?: number; max?: number; when?: Record<string, unknown[]> }[]) {
      const opts = q.kind === 'select' ? (q.options ?? []).map(o => Array.isArray(o) ? o[0] : o) : q.kind === 'bool' ? [true, false] : q.kind === 'multi' ? (q.options ?? []).map(o => [Array.isArray(o) ? o[0] : o])
        // check of steps 2-3 (2026-11-23, F3): a window, a baseline or a Top N at other values than its default, as the
        // technical part varies its numbers (a leak may show only at a longer window); capped by the fixture's length
        : q.kind === 'int' || q.kind === 'num' ? numericVariants(q) : [];
      /* EXEC-FL-SD-REF: a number shown only with another parameter's choice (`when`: the Reference line's look-backs) is
         varied with that choice made (its first), else it changes nothing and the gate sees none of its values (the
         Standard deviation over 120 sessions has none on this fixture, whose broker days have gaps; over 5 it has) */
      const shown = q.when ? Object.fromEntries(Object.entries(q.when).map(([k, vs]) => [k, vs[0]])) : {};
      for (const v of opts) variants.push({ ...shown, [q.key]: v });
    }
    for (const v of variants) {
      runs++;
      if (leak(n => safely(() => TF.computeFlow(r.id, ctxAt(A, M.rows[A.ticker], n), v) as Out), CUTS, N, [cover, r.id])) leaking.add(r.id);
    }
  }
  assert.ok(runs > 400, `${runs} variants`);
  assert.deepEqual([...leaking].sort(), TERMINAL_HINDSIGHT);
  assert.deepEqual(cover.missing(), []);
});

test('every Flow indicator of the registry has a formula and computes at its defaults (the gate above never passes a missing one)', () => {
  // step 3 of 2026-11-23 (the lab Flow dry run), the mechanism of ERRORS M549 LLA-F1 for the Flow indicators: computeFlow
  // answers {} for an id without a formula and `safely` reads a throw as a refused setting, so a lab Flow indicator
  // whose formula was not registered (calc/flow.ts registerFlow, from src/lab/index.ts) passed the gate untested
  const n = A.dates.length, d = A.dates, at = new Map(d.map((x, k) => [x, k]));
  // insider rows too, so every indicator has the data it reads (FL31); the check of steps 2-3 (2026-11-23, F2): a formula
  // that answers only nulls at its defaults is as dead as a missing one
  const ctx: TF.FlowContext = { rows: TF.flowRows(M.rows[A.ticker], n, x => at.get(x) ?? -1), dates: d, close: A.bars.C as number[],
    volume: A.bars.V as number[], insider: [{ t: 120, value: 5e8 }, { t: 300, value: -2e8 }, { t: 450, value: 1e8 }],
    classification: { AA: 'Institutional-heavy', BK: 'Retail-heavy', YP: 'Retail-heavy' }, trade: TF.tradeFlow(TRADE, n, x => at.get(x) ?? -1) };
  const dead: string[] = [];
  for (const r of (FLOW_REG as { indicators: { id: string }[] }).indicators) {
    if (typeof TF.FLOW[r.id] !== 'function') { dead.push(`${r.id}: no formula (calc/flow.ts FLOW, or registerFlow from src/lab/index.ts)`); continue }
    try {
      const out = TF.computeFlow(r.id, ctx, {});
      if (!Object.keys(out).length) dead.push(`${r.id}: no output at its defaults`);
      else if (!Object.values(out).some(a => Array.isArray(a) && a.some(v => typeof v === 'number' && Number.isFinite(v))))
        dead.push(`${r.id}: no finite value at its defaults`);
    } catch (e) { dead.push(`${r.id}: ${(e as Error).message}`) }
  }
  assert.deepEqual(dead, []);
});

test('the engine as a whole: the same request on the full data and on the data cut at t gives the same ledger', () => {
  // P9 ('action'): AAAA as published after a rights issue at session 260 with factor 1.4: the fixture's prices
  // (adjusted), its broker lots before the ex date on the traded scale, and the publisher's basis {terms, 1.4}, kept whole
  // at every cut (it is part of the published price history)
  const EX = A.dates[260], FX = 1.4, BASIS: BasisAction[] = [{ ex: EX, type: 'RIGHT_ISSUE', factor: FX, status: 'terms', price: 'adjusted' }];
  const tickerData = (t: Ticker, n: number | null, flow: boolean | 'action') => {
    const k = n ?? t.dates.length, h = head(t, k), d = h.dates, act = flow === 'action' && t.ticker === 'AAAA';
    const rows = M.rows[t.ticker].filter(r => r.d <= d[d.length - 1]).map(r => act && r.d < EX ? { ...r, bl: r.bl / FX, sl: r.sl / FX } : r);
    return { prices: { ticker: t.ticker, dates: d, bars: h.bars, dropped: 0 }, corporate_actions: act ? [{ date: EX, type: 'RIGHT_ISSUE' }] : [],
      // EXEC-TRADE-FLOW-IND, ERRORS M1418 (A2-F4): the stock's trade flow, cut at t as every other input
      ...(flow && t.ticker === 'AAAA' ? { trade: tradeFlowDays(t.ticker, [tradeDoc(t.ticker, TRADE.filter(r => r.d <= d[d.length - 1]))] as never) } : {}),
      ...(flow ? { flow: flowData(rows, d), broker: onPriceBasis(brokerColumns(rows), act ? BASIS : []), ...(act ? { basis: BASIS } : {}) } : {}) };
  };
  const cutDate = (k: number) => A.dates[k];
  const marketAt = (to: string | null, flow: boolean | 'action') => {
    const n = (t: Ticker) => to === null ? null : t.dates.filter(d => d <= to).length;
    return { ihsg: { ticker: 'IHSG', dates: head(M.ihsg, n(M.ihsg) ?? N).dates, bars: head(M.ihsg, n(M.ihsg) ?? N).bars, dropped: 0 },
      tickers: Object.fromEntries(M.stocks.map(t => [t.ticker, tickerData(t, n(t), flow)])), classification: { AA: 'Institutional-heavy', BK: 'Retail-heavy', YP: 'Retail-heavy' } };
  };
  const base = (over: Record<string, unknown>) => ({
    schema_version: 1, period: { from: A.dates[60], to: A.dates[N - 1], oos_fraction: 0 },
    entry: { logic: 'any', at_least: 1, window_bars: 3, conditions: [] as unknown[] },
    exit: { atr_length: 14, stop: { mode: 'atr', pct: 0.07, atr_mult: 2, reward_risk_x: 2, line: { indicator: 'I09', output: 'supertrend' } },
      take_profit: { mode: 'r', pct: 0.15, r_multiple: 2, atr_mult: 3 },
      trailing: { mode: 'chandelier', pct: 0.05, chandelier_length: 22, chandelier_mult: 3, line: { indicator: 'I01', output: 'sma' } },
      max_hold_bars: 30, signals: { logic: 'any', conditions: [] as unknown[] } },
    sizing: { capital_idr: 100_000_000, allocation_fraction: 1 },
    costs: { buy_fee: 0.0015, sell_fee: 0.0025, slippage: 0.001, skip_ara_open_gap: true, ara_gap_fraction: 0.2 },
    robustness: { monte_carlo_runs: 0, seed: 7, sensitivity: false }, ...over });
  const RSI = { id: 'rsi', kind: 'indicator', indicator: 'I13', params: { length: 14 }, lhs: { type: 'output', output: 'rsi' }, op: 'crosses_above', rhs: { type: 'value', value: 40 } };
  const BRK = { id: 'brk', kind: 'price_action', type: 'breakout', params: { length: 20 }, op: 'close_above_high' };
  const FNET = { id: 'fn', kind: 'flow', type: 'fnet', op: 'gt', params: { length: 5 }, value: 0 };
  // Stage C F1 (ERRORS M458): the grammar, its Flow indicators and the point-in-time indicators through the engine too
  // (a leak in the point-in-time comparison or in the empty-series decision left every other case green)
  const test_ = (id: string, t: unknown) => ({ id, kind: 'test', test: t });
  const rsi = { kind: 'indicator', indicator: 'I13', output: 'rsi', params: {} }, close = { kind: 'price', field: 'close' };
  const G_EVENT = test_('ge', { kind: 'event', within: 2, signal: { lhs: { kind: 'flow', metric: 'FL11', params: {} }, op: 'crosses_above', rhs: { value: 0 } } });
  const G_Z = test_('gz', { kind: 'window', mode: 'at_least', length: 10, count: 3, test: { kind: 'value', metric: { kind: 'transform', fn: 'zscore', of: close, args: { length: 40 } }, op: 'gt', value: 0.5 } });
  const G_SEL = test_('gs', { kind: 'state', lhs: { kind: 'flow', metric: 'FL11', params: { scope: 'selected', brokers: ['AA', 'BK'] } }, op: 'gt', rhs: { value: 0 } });
  const D_STATE = test_('ds', { kind: 'state', lhs: close, op: 'gt', rhs: { kind: 'flow', metric: 'FL18', params: { anchor: A.dates[120] } } });
  const D_EVENT = test_('de', { kind: 'event', within: 3, signal: { lhs: { kind: 'flow', metric: 'FL45', params: { anchor: A.dates[100] } }, op: 'crosses_above', rhs: { value: 2 } } });
  const D_VALUE = test_('dv', { kind: 'value', metric: { kind: 'flow', metric: 'FL51', output: 'distance', params: { start: A.dates[90] } }, op: 'lt', value: 0 });
  const T_STATE = test_('ts', { kind: 'value', metric: { kind: 'flow', metric: 'FL61', params: {} }, op: 'gt', value: 0.4 });
  const T_EVENT = test_('te', { kind: 'event', within: 3, signal: { lhs: { kind: 'flow', metric: 'FL58', params: {} }, op: 'crosses_above', rhs: { value: 0 } } });
  const cases: [string, Record<string, unknown>, boolean | 'action'][] = [
    ['single trade flow', base({ mode: 'single', single: { ticker: 'AAAA', benchmark: 'buy_and_hold' }, entry: { logic: 'any', at_least: 1, window_bars: 2, conditions: [T_STATE, T_EVENT] } }), true],
    ['single', base({ mode: 'single', single: { ticker: 'AAAA', benchmark: 'buy_and_hold' }, entry: { logic: 'any', at_least: 1, window_bars: 3, conditions: [RSI, BRK] } }), false],
    ['portfolio fnet', base({ mode: 'portfolio', portfolio: { tickers: ['AAAA', 'BBBB', 'SUSP'], max_positions: 2, rank_by: 'fnet', min_avg_value_20d_idr: 0 },
      entry: { logic: 'any', at_least: 1, window_bars: 2, conditions: [RSI, FNET] } }), true],
    ['single grammar and Flow', base({ mode: 'single', single: { ticker: 'AAAA', benchmark: 'buy_and_hold' }, entry: { logic: 'any', at_least: 1, window_bars: 3, conditions: [G_EVENT, G_Z, G_SEL] } }), true],
    ['single point in time', base({ mode: 'single', single: { ticker: 'AAAA', benchmark: 'buy_and_hold' }, entry: { logic: 'any', at_least: 1, window_bars: 1, conditions: [D_STATE, D_EVENT, D_VALUE] },
      exit: { ...(base({}).exit as object), signals: { logic: 'any', conditions: [test_('xe', { kind: 'state', lhs: close, op: 'lt', rhs: { kind: 'flow', metric: 'FL19', params: { anchor: A.dates[120] } } })] } } }), true],
    ['portfolio grammar and point in time', base({ mode: 'portfolio', portfolio: { tickers: ['AAAA', 'BBBB', 'SUSP'], max_positions: 2, rank_by: 'fnet', min_avg_value_20d_idr: 0 },
      entry: { logic: 'at_least', at_least: 1, window_bars: 2, conditions: [{ ...test_('pg', { kind: 'event', within: 3, signal: { lhs: rsi, op: 'crosses_above', rhs: { value: 45 } } }) },
        test_('pd', { kind: 'value', metric: { kind: 'flow', metric: 'FL51', output: 'share', params: { start: A.dates[90] } }, op: 'gt', value: 20 })] } }), true],
    ['single published world with a corporate action', base({ mode: 'single', single: { ticker: 'AAAA', benchmark: 'buy_and_hold' }, entry: { logic: 'any', at_least: 1, window_bars: 1,
      conditions: [test_('ca', { kind: 'state', lhs: close, op: 'gt', rhs: { kind: 'flow', metric: 'FL17', params: { window: 10 } } }), D_STATE] } }), 'action'],
    ['portfolio published world with a corporate action', base({ mode: 'portfolio', portfolio: { tickers: ['AAAA', 'BBBB', 'SUSP'], max_positions: 2, rank_by: 'fnet', min_avg_value_20d_idr: 0 },
      entry: { logic: 'any', at_least: 1, window_bars: 2, conditions: [test_('cb', { kind: 'event', within: 3, signal: { lhs: close, op: 'crosses_above', rhs: { kind: 'flow', metric: 'FL17', params: { window: 10 } } } })] } }), 'action'],
    // a series whose first value comes after the first cuts (SMA 200): refused or left out on the bars up to the period's
    // end only, never decided by later bars
    ...(['single', 'portfolio'] as const).map(mode => [`${mode} late series`, base({ mode, ...(mode === 'single' ? { single: { ticker: 'AAAA', benchmark: 'buy_and_hold' } }
      : { portfolio: { tickers: ['AAAA', 'BBBB', 'SUSP'], max_positions: 2, rank_by: 'fnet', min_avg_value_20d_idr: 0 } }),
      entry: { logic: 'all', at_least: 1, window_bars: 1, conditions: [test_('ls', { kind: 'state', lhs: close, op: 'gt', rhs: { kind: 'indicator', indicator: 'I01', output: 'sma', params: { length: 200 } } })] } }), true] as [string, Record<string, unknown>, boolean]),
  ];
  const strip = (x: unknown) => JSON.parse(JSON.stringify(x, (k, v) => k === 'duration_ms' ? undefined : v));
  /** The run's events on the whole period as 0/1 series on AAAA's sessions (the calendar's days): the trades' signal,
      entry and exit days. A read of a later bar by the engine shows on a cut where an event of the run sits (re-check of
      2026-11-25, recheck2/NEW-1: the cuts are derived from what the run gives, cuts.ts), so the cuts take
      those days beside the fixed ones. */
  const at = new Map(A.dates.map((d, i) => [d, i]));
  const eventDays = (q: Record<string, unknown>, flow: boolean | 'action'): Record<string, Uint8Array> | null => {
    let L: ReturnType<typeof run>;
    try { L = run(prepare(marketAt(null, flow) as never), q as never) } catch (e) { if (e instanceof ValidationError) return null; throw e }
    const out: Record<string, Uint8Array> = { signal: new Uint8Array(N), entry: new Uint8Array(N), exit: new Uint8Array(N) };
    for (const t of L.trades) for (const [kind, bar] of [['signal', t.signal_bar], ['entry', t.entry_bar], ['exit', t.exit_bar]] as const) {
      const i = at.get(L.dates[bar]);
      if (i !== undefined) out[kind][i] = 1;
    }
    return out;
  };
  let cutsRun = 0;
  for (const [name, q, flow] of cases) for (const k of cutsFor(eventDays(q, flow), N, CUTS)) {
    const req = { ...q, period: { ...(q.period as object), to: cutDate(k) } } as never;
    // a refusal is part of the outcome: the same on both, with the same code
    const go = (to: string | null) => { try { return strip(run(prepare(marketAt(to, flow) as never), req)) } catch (e) { if (e instanceof ValidationError) return { refused: e.code }; throw e } };
    const a = go(null), b = go(cutDate(k));
    assert.deepEqual(b, a, `${name} cut ${cutDate(k)}`);
    if (k === CUTS[CUTS.length - 1]) assert.ok(a.trades?.length > 0, `${name}: the case trades (${a.trades?.length})`);
    cutsRun++;
  }
  assert.ok(cutsRun > cases.length * CUTS.length, `${cutsRun} cuts`);
});

test('P9: a corporate action: the published world (prices adjusted, lots scaled back by the factor) gives the traded world\'s signals, and no value on day t reads a later day', () => {
  // the fixture is on one basis (broker VWAP near the close); a rights issue at session EX with factor F:
  // traded: the closes before EX are F times the fixture's, the broker lots before EX F times fewer (VWAP F x the close);
  // published: the fixture's closes (adjusted), the same broker rows, the publisher's basis {terms, F}
  const EX = 260, F = 1.4, ex = A.dates[EX], rows = M.rows[A.ticker];
  const traded = rows.map(r => r.d < ex ? { ...r, bl: r.bl / F, sl: r.sl / F } : r);
  const scale = (k: number) => (a: ArrayLike<number | null>) => Array.from(a, (v, i) => i < k && typeof v === 'number' ? v * F : v);
  const tradedBars = (n: number) => { const b = bars(A, n); return { ...b, O: scale(EX)(b.O), H: scale(EX)(b.H), L: scale(EX)(b.L), C: scale(EX)(b.C) } };
  const world = (n: number, published: boolean) => {
    const h = head(A, n), last = h.dates[h.dates.length - 1], r = traded.filter(x => x.d <= last);
    const basis: BasisAction[] = published ? [{ ex, type: 'RIGHT_ISSUE', factor: F, status: 'terms', price: 'adjusted' }] : [{ ex, type: 'RIGHT_ISSUE', factor: 1, status: 'same', price: 'raw' }];
    return new Calc((published ? h.bars : tradedBars(n)) as never, undefined, { ticker: A.ticker, dates: h.dates,
      broker: { columns: onPriceBasis(brokerColumns(r), basis), classification: {}, basis } });
  };
  const fl17 = { kind: 'flow', metric: 'FL17', params: { window: 10 } }, close = { kind: 'price', field: 'close' };
  const cond = { id: 'b', kind: 'test', test: { kind: 'state', lhs: close, op: 'gt', rhs: fl17 } } as never;
  const sig = (c: Calc) => conditionSeries(c, cond, 'b');
  const pub = sig(world(N, true)), trd = sig(world(N, false));
  let same = 0, differs = 0;
  for (let i = 1; i < N; i++) {
    const crosses = i - 9 < EX && i >= EX;                     // the window [i-9, i] reads both sides of the action
    if (crosses) continue;
    if (pub[i] === trd[i]) same++; else differs++;
  }
  assert.equal(differs, 0, `the published world's signal differs from the traded world's on ${differs} bars`);
  assert.ok(same > N - 20, `${same} bars compared`);
  const on = Array.from(pub).filter(Boolean).length;
  assert.ok(on > 30 && on < N - 30, `the condition is on for ${on} bars, off for the others`);
  // without the factor (the lots left on the traded scale) the bars before the action differ, or are emptied by the
  // per-day guard: the factor is what makes the two worlds one
  const raw = sig((() => { const h = head(A, N); return new Calc(h.bars as never, undefined, { ticker: A.ticker, dates: h.dates, broker: { columns: brokerColumns(traded), classification: {}, basis: [] } }) })());
  assert.ok(Array.from({ length: EX - 10 }, (_, k) => k + 10).some(i => raw[i] !== trd[i]), 'the unscaled lots change the signals before the action');
  // the published world on the data cut at t (the basis is part of the published price history, so it is kept)
  const out = (n: number) => ({ fl17: seriesOfRef(world(n, true), fl17, 'f') as unknown as ArrayLike<unknown>, sig: sig(world(n, true)) as unknown as ArrayLike<unknown> });
  assert.equal(leak(out as never), null);
});

test('Stage C2 (user 2026-11-16 "A", ERRORS M459 items 1, 9) and EXEC-PRICE-DISTORTION R3: on the production path no Flow value on day t reads the decision made after t; a planted leak is caught', () => {
  // a rights issue at session EX decided at DEC (ex + 21 days). As the worker does (terminal.ts: onPriceBasis of the
  // traded rows by the published basis), each world scales its own columns by its own status: the data cut at t < DEC
  // published "pending" (the lots unscaled), the full data "terms" (the lots before EX scaled by 1.4) or, after a drift,
  // "unresolved" (unscaled). Re-check 2026-11-25 (agents_20261125-backtest D1): with the values kept (UD41 A) a bar in
  // [EX, DEC) whose window crosses EX must give the traded lots' value (grammar.ts pointInTime), else it reads the later
  // decision. Bars before EX are on the prices' basis, as the prices are adjusted (K4 a): they are restated, not compared.
  const EX = 260, ex = A.dates[EX], dec = new Date(Date.parse(ex + 'T00:00:00Z') + 21 * 86_400_000).toISOString().slice(0, 10);
  const DEC = A.dates.findIndex(d => d >= dec), traded = M.rows[A.ticker].map(r => r.d < ex ? { ...r, bl: r.bl / 1.4, sl: r.sl / 1.4 } : r);
  const action = (status: BasisAction['status']): BasisAction[] => [{ ex, type: 'RIGHT_ISSUE', factor: status === 'terms' ? 1.4 : 1, status, price: 'adjusted', decided: dec }];
  const world = (n: number, basis: BasisAction[], leak = false) => { const h = head(A, n), last = h.dates[h.dates.length - 1];
    const cols = onPriceBasis(brokerColumns(traded.filter(r => r.d <= last)), basis);
    // the planted leak: the published columns without the traded ones (the value always reads the later factor)
    return new Calc(h.bars as never, undefined, { ticker: A.ticker, dates: h.dates, broker: { columns: leak ? { ...cols, traded: undefined } : cols, classification: {}, basis } }) };
  const refs = [{ kind: 'flow', metric: 'FL17', params: { window: 10 } }, { kind: 'flow', metric: 'FL11', params: {} }, { kind: 'flow', metric: 'FL01', output: 'buy', params: {} },
    { kind: 'transform', fn: 'zscore', of: { kind: 'flow', metric: 'FL17', params: { window: 10 } }, params: { length: 40 } }];
  const differs = (a: unknown, b: unknown) => (a ?? null) === null ? (b ?? null) !== null : (b ?? null) === null || Math.abs((a as number) - (b as number)) > 1e-9 * Math.max(1, Math.abs(a as number));
  let caught = 0;
  for (const full of ['terms', 'unresolved'] as const) for (const ref of refs) {
    const s = seriesOfRef(world(N, action(full)), ref, 'f'), leaky = seriesOfRef(world(N, action(full), true), ref, 'f');
    for (const k of [EX - 5, EX + 3, EX + 9, DEC - 1, DEC + 4]) {
      const p = seriesOfRef(world(k + 1, action(k < DEC ? 'pending' : full)), ref, 'f');
      for (let i = EX; i <= k; i++) assert.ok(!differs(s[i], p[i]), `${JSON.stringify(ref)} published ${full}, cut at ${k} (decided at ${DEC}): bar ${i} full ${s[i]} cut ${p[i]}`);
      for (let i = EX; i <= k; i++) if (differs(leaky[i], p[i])) caught++;
    }
  }
  assert.ok(caught > 0, 'the planted leak (the later factor read on a bar before it is decided) is caught');
  // a window across the action (FL17's 10 sessions on bar EX + 3) keeps its value and is noted as distorted
  const c = world(N, action('terms')), v = seriesOfRef(c, refs[0], 'f');
  assert.ok(typeof v[EX + 3] === 'number' && c.flowNotes!.distorted.has(EX + 3), `FL17: bar ${EX + 3} kept and noted`);
});

test('Check C1207 (B01): a broker step row before the ex date puts the lots before the step on the price basis, and every bar from the step reads only the data up to it', () => {
  // PBSA: its broker rows before 2026-09-01 are on the split's old basis (lots not restated, VWAP twice the published
  // close), the rows from 2026-09-01 on the new one, 30 sessions before the ex date (a range downloaded again after the
  // split). The publisher (publisher.py broker_step) writes a terms row keyed on the step's session with the action's
  // factor and decided date, and the action's own row `same`; before the action is decided it publishes `pending` and
  // no step row. The readers are unchanged: a terms row scales the dates before its `ex`, so the step row is read as an
  // action dated on the step (onPriceBasis, grammar.ts pointInTime, basis.ts) and the bars from it are compared as the
  // bars from an ex date are above (the bars before it are restated, K4 a).
  const STEP = 220, EX = 250, step = A.dates[STEP], ex = A.dates[EX];
  const dec = new Date(Date.parse(ex + 'T00:00:00Z') + 21 * 86_400_000).toISOString().slice(0, 10), DEC = A.dates.findIndex(d => d >= dec);
  const traded = M.rows[A.ticker].map(r => r.d < step ? { ...r, bl: r.bl / 2, sl: r.sl / 2 } : r);
  const full: BasisAction[] = [{ ex: step, type: 'STOCK_SPLIT', factor: 2, status: 'terms', price: null, decided: dec },
    { ex, type: 'STOCK_SPLIT', factor: 1, status: 'same', price: 'adjusted', decided: dec }];
  const pending: BasisAction[] = [{ ex, type: 'STOCK_SPLIT', factor: 1, status: 'pending', price: null, decided: dec }];
  const before: BasisAction[] = [{ ex, type: 'STOCK_SPLIT', factor: 1, status: 'same', price: 'adjusted', decided: dec }];   // the decision without the step
  const world = (n: number, basis: BasisAction[]) => { const h = head(A, n), last = h.dates[h.dates.length - 1];
    return new Calc(h.bars as never, undefined, { ticker: A.ticker, dates: h.dates, broker: { columns: onPriceBasis(brokerColumns(traded.filter(r => r.d <= last)), basis), classification: {}, basis } }) };
  // the published columns are the fixture's own (one basis): the lots before the step doubled, those from it as traded
  const cols = onPriceBasis(brokerColumns(traded), full), one = brokerColumns(M.rows[A.ticker]);
  assert.equal(cols.rows, one.rows);
  for (let k = 0; k < cols.rows; k++) assert.ok(Math.abs(cols.BL[k] - one.BL[k]) <= 1e-9 * Math.max(1, one.BL[k]) && Math.abs(cols.SL[k] - one.SL[k]) <= 1e-9 * Math.max(1, one.SL[k]), `row ${k}`);
  const refs = [{ kind: 'flow', metric: 'FL17', params: { window: 10 } }, { kind: 'flow', metric: 'FL11', params: {} }, { kind: 'flow', metric: 'FL01', output: 'buy', params: {} }];
  const differs = (a: unknown, b: unknown) => (a ?? null) === null ? (b ?? null) !== null : (b ?? null) === null || Math.abs((a as number) - (b as number)) > 1e-9 * Math.max(1, Math.abs(a as number));
  for (const ref of refs) {
    const s = seriesOfRef(world(N, full), ref, 'f');
    for (const k of [STEP + 2, STEP + 9, EX + 3, DEC - 1, DEC + 4]) {
      const p = seriesOfRef(world(k + 1, k < DEC ? pending : full), ref, 'f');
      for (let i = STEP; i <= k; i++) assert.ok(!differs(s[i], p[i]), `${JSON.stringify(ref)} cut at ${k} (decided at ${DEC}): bar ${i} full ${s[i]} cut ${p[i]}`);
    }
  }
  // the per-day guard (a session's broker VWAP outside its own range) marked every session before the step while the
  // lots stayed on the old basis; with the step row it marks none of them, and a window across the step before the
  // decision is noted as distorted
  const fixed = world(N, full), old = world(N, before);
  seriesOfRef(fixed, refs[0], 'f'); seriesOfRef(old, refs[0], 'f');
  const early = Array.from({ length: STEP - 30 }, (_, k) => k + 20);
  assert.ok(early.filter(i => old.flowNotes!.distorted.has(i)).length > early.length / 2, 'without the step row the sessions before it are off the price basis');
  assert.ok(early.every(i => !fixed.flowNotes!.distorted.has(i)), 'with it they are on the price basis');
  assert.ok(fixed.flowNotes!.distorted.has(STEP + 3) && !fixed.flowNotes!.distorted.has(DEC + 12), 'a window across the step is noted until the decision');
});

/* ---- EXEC-MULTI-TIMEFRAME F2: intraday runs (user go 2026-12-07) ----------------------------------------------------- */
const IM = intradayMarket(), IA = IM.stocks[0], NB = IA.h1.dates.length;
/** The 1h bar each bar of a timeframe ends with: a 1h bar itself, a 4h bar its fourth, a session its last. */
const L1 = (k: string) => k, L4 = (k: string) => `${k.slice(0, 11)}${k.slice(11) < '13:00' ? '12:00' : '16:00'}`, LD = (d: string) => `${d}T16:00`;
const CLASSES = { AA: 'Institutional-heavy', BK: 'Retail-heavy', YP: 'Retail-heavy' };
/** The market known by the close of the 1h bar `at` (null: everything): a forming 4h or daily bar is not published; a
    session's broker rows are published after it (decision 2A), so by a bar's close only those of earlier sessions. */
function intradayAt(at: string | null): MarketData {
  const cut = (t: Ticker, last: (k: string) => string) => at === null ? t : knownBy(t, at, last);
  const series = (t: Ticker) => ({ ticker: t.ticker, dates: t.dates, bars: t.bars, dropped: 0 });
  const tick = (x: IntradayTicker) => {
    const daily = cut(x.daily, LD), rows = IM.rows[x.ticker].filter(r => at === null || r.d < at.slice(0, 10));
    return { prices: series(cut(x.h1, L1)), daily: series(daily), frames: { '4h': series(cut(x.h4, L4)) }, corporate_actions: [],
      flow: flowData(rows, daily.dates), broker: onPriceBasis(brokerColumns(rows), []) };
  };
  return { ihsg: series(cut(IM.ihsg.h1, L1)), timeframe: '1h', bars_per_year: 8 * 245, classification: CLASSES,
    ihsg_frames: { daily: series(cut(IM.ihsg.daily, LD)), '4h': series(cut(IM.ihsg.h4, L4)) },
    tickers: Object.fromEntries(IM.stocks.map(x => [x.ticker, tick(x)])) } as MarketData;
}
const I_RSI = { id: 'r1', kind: 'indicator', indicator: 'I13', params: { length: 14 }, lhs: { type: 'output', output: 'rsi' }, op: 'crosses_above', rhs: { type: 'value', value: 45 } };
const I_RSI4 = { ...I_RSI, id: 'r4', timeframe: '4h', op: 'gt', rhs: { type: 'value', value: 50 } };
const I_SMA_D = { id: 'sd', kind: 'test', timeframe: 'daily', test: { kind: 'state', lhs: { kind: 'price', field: 'close' }, op: 'gt', rhs: { kind: 'indicator', indicator: 'I01', output: 'sma', params: { length: 10 } } } };
const I_BRK = { id: 'bk', kind: 'price_action', type: 'breakout', params: { length: 20 }, op: 'close_above_high' };
const I_FNET = { id: 'fn', kind: 'flow', type: 'fnet', op: 'gt', params: { length: 3 }, value: 0 };
// a Flow reference in the grammar reads the broker data: the daily bars, its value from the next session (no timeframe given)
const I_FLOW = { id: 'fl', kind: 'test', test: { kind: 'event', within: 2, signal: { lhs: { kind: 'transform', fn: 'zscore', of: { kind: 'flow', metric: 'FL11', params: {} }, args: { length: 10 } }, op: 'crosses_above', rhs: { value: 0 } } } };
const I_WIN4 = { id: 'w4', kind: 'test', timeframe: '4h', test: { kind: 'window', mode: 'at_least', length: 6, count: 2, test: { kind: 'value', metric: { kind: 'transform', fn: 'zscore', of: { kind: 'price', field: 'close' }, args: { length: 20 } }, op: 'gt', value: 0.3 } } };
// a point-in-time Flow indicator (FL45 against its anchored cohort, admins only) reads the broker data too: the daily frame
const I_PIT = { id: 'pt', kind: 'test', test: { kind: 'state', lhs: { kind: 'flow', metric: 'FL45', params: { anchor: IA.daily.dates[30] } }, op: 'gt', rhs: { value: 0 } } };
const I_CONDS = [I_RSI, I_RSI4, I_SMA_D, I_BRK, I_FNET, I_FLOW, I_WIN4, I_PIT];
// cuts inside sessions (the 13:00, 14:00, 12:00 and 16:00 bars) and on a session's last bar
const I_CUTS = [300, 437, 555, 700, 851, 495];

test('EXEC-MULTI-TIMEFRAME: on an intraday run, every condition (its own timeframe, a higher one, the daily bars, broker data) reads on bar t only what is known by its close', () => {
  for (const ticker of ['AAAA', 'SUSP']) {
    const keys = intradayAt(null).tickers[ticker].prices.dates, total = keys.length;
    const runAt = (n: number): Out => {
      const md = intradayAt(n >= total ? null : keys[n - 1]), d = md.tickers[ticker], { calc } = engineCalc(md, ticker, d, 'x');
      return Object.fromEntries(I_CONDS.map(c => [c.id, conditionSeries(calc, c as never, c.id)]));
    };
    assert.equal(leak(runAt, I_CUTS.filter(c => c < total - 2), total), null, ticker);
    const pit = runAt(total).pt as Uint8Array, on = pit.reduce((a, x) => a + x, 0);
    assert.ok(on > 0 && on < pit.length, `${ticker}: the point-in-time case switches (${on} of ${pit.length} bars)`);
  }
  // self-test: a daily value read from its session's first bar (before the session has ended) is caught
  const early = (n: number): Out => {
    const md = intradayAt(n >= NB ? null : IA.h1.dates[n - 1]), d = md.tickers.AAAA, { calc } = engineCalc(md, 'AAAA', d, 'x');
    const daily = calc.meta.frames!.calc('daily')!, { timeframe: _t, ...bare } = I_SMA_D;
    return { s: projectSignal(conditionSeries(daily, bare as never, 'x'), alignIndex(d.daily!.dates.map(x => `${x}T09:00`), d.prices.dates)) };
  };
  assert.match(leak(early, I_CUTS, NB) ?? '', /^cut \d+: s\[/);
  // self-test (2A): a broker value read at its session's end, as a price is, instead of from the next session is caught
  const atEnd = (n: number): Out => {
    const md = intradayAt(n >= NB ? null : IA.h1.dates[n - 1]), d = md.tickers.AAAA, { calc } = engineCalc(md, 'AAAA', d, 'x'), f = calc.meta.frames!;
    return { s: projectSignal(conditionSeries(f.calc('daily')!, I_FNET as never, 'x'), f.index('daily', false)) };
  };
  assert.match(leak(atEnd, I_CUTS, NB) ?? '', /^cut \d+: s\[/);
  // the timing itself: a daily value of session D on D's last 1h bar (its close is the session's end), a broker value of
  // D from the first bar of D+1, a 4h bar from the 1h bar that closes it
  const md = intradayAt(null), d = md.tickers.AAAA, { calc } = engineCalc(md, 'AAAA', d, 'x'), f = calc.meta.frames!;
  calc.meta.frames!.calc('daily'); calc.meta.frames!.calc('4h');
  const keys = d.prices.dates, day = IA.daily.dates[50], k16 = keys.indexOf(`${day}T16:00`), k15 = keys.indexOf(`${day}T15:00`);
  assert.equal(IA.daily.dates[f.index('daily', false)[k16]], day);
  assert.equal(IA.daily.dates[f.index('daily', false)[k15]], IA.daily.dates[49]);
  assert.equal(IA.daily.dates[f.index('daily', true)[k16]], IA.daily.dates[49]);
  assert.equal(IA.daily.dates[f.index('daily', true)[k16 + 1]], day);
  const k12 = keys.indexOf(`${day}T12:00`), k11 = keys.indexOf(`${day}T11:00`);
  assert.equal(IA.h4.dates[f.index('4h', false)[k12]], `${day}T09:00`);
  assert.equal(IA.h4.dates[f.index('4h', false)[k11]], `${IA.daily.dates[49]}T13:00`);
});

test('EXEC-MULTI-TIMEFRAME: an intraday run as a whole: the same request on the full data and on the data cut at a session\'s end gives the same ledger', () => {
  const base = (over: Record<string, unknown>) => ({
    schema_version: 1, timeframe: '1h', period: { from: IA.daily.dates[15], to: IA.daily.dates[119], oos_fraction: 0 },
    entry: { logic: 'any', at_least: 1, window_bars: 3, conditions: [] as unknown[] },
    exit: { atr_length: 14, stop: { mode: 'atr', pct: 0.07, atr_mult: 2, reward_risk_x: 2, line: { indicator: 'I09', output: 'supertrend' } },
      take_profit: { mode: 'r', pct: 0.15, r_multiple: 2, atr_mult: 3 },
      trailing: { mode: 'chandelier', pct: 0.05, chandelier_length: 22, chandelier_mult: 3, line: { indicator: 'I01', output: 'sma' } },
      max_hold_bars: 40, signals: { logic: 'any', conditions: [] as unknown[] } },
    sizing: { capital_idr: 100_000_000, allocation_fraction: 1 },
    costs: { buy_fee: 0.0015, sell_fee: 0.0025, slippage: 0.001, skip_ara_open_gap: true, ara_gap_fraction: 0.2 },
    robustness: { monte_carlo_runs: 0, seed: 7, sensitivity: false }, ...over });
  const PF = { tickers: ['AAAA', 'BBBB', 'SUSP'], max_positions: 2, rank_by: 'fnet', min_avg_value_20d_idr: 0 };
  const cases: [string, Record<string, unknown>][] = [
    ['single, own and higher timeframes', base({ mode: 'single', single: { ticker: 'AAAA', benchmark: 'buy_and_hold' }, entry: { logic: 'any', at_least: 1, window_bars: 3, conditions: [I_RSI, I_BRK, I_RSI4] } })],
    ['single, daily and broker', base({ mode: 'single', single: { ticker: 'AAAA', benchmark: 'ihsg' }, entry: { logic: 'all', at_least: 1, window_bars: 8, conditions: [I_SMA_D, I_FLOW] },
      exit: { ...(base({}).exit as object), signals: { logic: 'any', conditions: [{ ...I_RSI4, id: 'x4', op: 'lt', rhs: { type: 'value', value: 40 } }] } } })],
    ['portfolio ranked by foreign net flow', base({ mode: 'portfolio', portfolio: PF, entry: { logic: 'at_least', at_least: 2, window_bars: 4, conditions: [I_RSI, I_FNET, I_WIN4] } })],
    ['portfolio ranked by RSI', base({ mode: 'portfolio', portfolio: { ...PF, rank_by: 'rsi' }, entry: { logic: 'any', at_least: 1, window_bars: 2, conditions: [I_BRK, I_SMA_D] } })],
  ];
  const strip = (x: unknown) => JSON.parse(JSON.stringify(x, (k, v) => k === 'duration_ms' ? undefined : v));
  const go = (q: Record<string, unknown>, day: string, at: string | null) => {
    const req = { ...q, period: { ...(q.period as object), to: day } } as never;
    try { return strip(run(prepare(intradayAt(at)), req)) } catch (e) { if (e instanceof ValidationError) return { refused: e.code }; throw e }
  };
  let traded = 0;
  for (const [name, q] of cases) {
    const full = run(prepare(intradayAt(null)), q as never);
    assert.equal(full.bars_per_year, 8 * 245, name);
    // the sessions of the fixed cuts and those where the full run signals, enters or exits (cuts.ts: a read of a later
    // bar shows where an event sits)
    const days = new Set([30, 47, 66, 90].map(k => IA.daily.dates[k]));
    for (const t of full.trades.slice(0, 6)) for (const b of [t.signal_bar, t.entry_bar, t.exit_bar]) days.add(full.dates[b].slice(0, 10));
    for (const day of days) {
      if (day >= IA.daily.dates[118] || day < IA.daily.dates[16]) continue;
      assert.deepEqual(go(q, day, LD(day)), go(q, day, null), `${name}, cut at the end of ${day}`);
    }
    traded += full.trades.length;
    assert.ok(full.trades.length > 0, `${name}: the case trades`);
  }
  assert.ok(traded > 8, `${traded} trades`);
});
