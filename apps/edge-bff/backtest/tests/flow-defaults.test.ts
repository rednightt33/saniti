/* UD306, UD308 (the user 2026-12-16: "306 307 308 setuju"; ERRORS M796, EXEC-FL-SD-REF): the Backtest reads the whole
   history, the Screener holds the last 60 sessions and its catalog caps a Flow number to them (K1). This page opened its
   Flow conditions at the Screener's numbers: FL08, FL09 and FL21's baseline at 59 and FL37's at 40 were shown while the
   run, which reads a number left out over the whole history, computed 250; a Reference line's SD look-back opened at 59
   for the owner's 120 (UD282). One rule: a number the card shows is the number the run computes, at the Backtest
   catalog's own numbers (flow_indicators[].defaults, grammar.ts withBacktestDefaults). Every Flow condition the window
   offers is walked (derived from the catalogs, never a list of ids). The worker side (the run computes those numbers from
   a request that leaves them out) is apps/backtest-worker/tests/flow-defaults.test.ts. */
import { beforeAll, describe, expect, it } from 'vitest';
import type { CatalogResponse } from '../../screener/src/core/contract.ts';
import { FLOW_BY_ID, resolveFlowParams } from '../../screener/src/core/flowmetrics.ts';
import { shownParams, type Entry } from '../../screener/src/entries.ts';
import { canonicalRequest, lineageKey, variantHash } from '../src/core/hash.ts';
import type { BacktestRequest, Catalog, Condition } from '../src/core/contract.ts';
import { PROVISIONAL, setEnv } from '../src/env.ts';
import { SC, backtestCatalogArrived, mkTest, refusalOf, setScreenerCatalog, testWire, withBacktestDefaults } from '../src/grammar.ts';
import { grammarCatalog, screenerCatalog } from './screener-catalog.ts';

type Obj = Record<string, any>;
let raw: CatalogResponse;
const backtestCatalog: Catalog = { ...PROVISIONAL, ...grammarCatalog(true) };
/** the Backtest catalog of a worker before UD306/UD308 (no `defaults`): the page as it was */
const older: Catalog = { ...backtestCatalog, flow_indicators: backtestCatalog.flow_indicators!.map(({ defaults: _d, ...f }) => f) };
/** the page on a Backtest catalog (the Screener's answered too; a card's wire reads the page's entries, grammar.ts SC) */
const on = (cat: Catalog) => { setEnv({} as never, cat); setScreenerCatalog(raw) };
beforeAll(async () => { raw = await screenerCatalog() as CatalogResponse; on(backtestCatalog) });

/** every card the condition window can make on a Flow entry: each condition it offers, and its operator */
const cardsOf = (e: Entry) => [...e.opts.filter(o => !o.disabled).map(o => o.key), ...(e.ops ? [undefined] : [])];
const flowEntries = (entries: Entry[]) => entries.filter(e => e.flow && !refusalOf(e));
/** the Flow references a wire condition names, with their params */
function flowRefs(x: unknown, out: Obj[] = []): Obj[] {
  if (Array.isArray(x)) x.forEach(v => flowRefs(v, out));
  else if (x && typeof x === 'object') { if ((x as Obj).kind === 'flow') out.push(x as Obj); Object.values(x).forEach(v => flowRefs(v, out)) }
  return out;
}
/** the numbers a card shows and the numbers the run computes from its wire (resolveFlowParams over the whole history, as the
    worker's run resolves a Flow reference: apps/backtest-worker/src/grammar.ts flowBind, sessions without a cap) */
function shownAndRun(e: Entry, opt: string | undefined) {
  const t = mkTest(e, 'd1', opt), w = testWire(t) as unknown as Obj, out: [string, number, number][] = [];
  for (const ref of flowRefs(w.test).filter(r => r.metric === e.key)) {
    const run = resolveFlowParams(FLOW_BY_ID[e.key], ref.params, 'f', Number.MAX_SAFE_INTEGER, ref.output);
    for (const p of shownParams(e, t.sc.params)) {
      const v = t.sc.params[p.key];
      if (typeof v === 'number' && typeof run[p.key] === 'number') out.push([p.key, v, run[p.key] as number]);
    }
  }
  return { card: t, wire: w, numbers: out };
}

describe('a Backtest Flow condition shows the numbers its run computes', () => {
  it('every Flow condition the window offers: each number shown is the number the run reads over the whole history', () => {
    on(backtestCatalog);
    const entries = flowEntries(SC.entries), bad: string[] = [];
    let n = 0;
    for (const e of entries) for (const opt of cardsOf(e)) for (const [k, shown, run] of shownAndRun(e, opt).numbers) {
      n++;
      if (shown !== run) bad.push(`${e.key} ${opt ?? 'operator'} ${k}: shown ${shown}, run ${run}`);
    }
    expect(entries.length).toBeGreaterThan(30);
    expect(n).toBeGreaterThan(100);
    expect(bad).toEqual([]);
  });

  it('the check holds what it claims: on the Screener catalog\'s numbers alone it finds the cards that showed a capped number', () => {
    // (the page before UD306/UD308: a worker without the numbers, so the Screener's)
    on(older);
    const bad: string[] = [];
    for (const e of flowEntries(SC.entries)) for (const opt of cardsOf(e))
      for (const [k, shown, run] of shownAndRun(e, opt).numbers) if (shown !== run) bad.push(`${e.key}.${k}`);
    on(backtestCatalog);
    // the built-in baselines the Screener caps (M796): shown at its window, run over the whole history
    expect(new Set(bad.filter(x => x.endsWith('.baseline'))).size).toBeGreaterThanOrEqual(4);
  });

  it('the Backtest\'s own numbers are where the Screener caps one: the built-in baselines and the Reference line\'s look-backs', () => {
    const at = (cat: CatalogResponse) => new Map(cat.metrics.filter(m => m.flow).map(m => [m.id, Object.fromEntries(m.flow!.params.map(p => [p.key, p.default]))]));
    const was = at(raw), now = at(withBacktestDefaults(raw, backtestCatalog.flow_indicators)), moved: string[] = [];
    for (const [id, d] of now) for (const [k, v] of Object.entries(d)) if (JSON.stringify(v) !== JSON.stringify(was.get(id)![k])) moved.push(`${k}`);
    // only numbers move, and only up (a cap lifted); the baselines and the SD look-backs among them
    expect(moved.length).toBeGreaterThan(20);
    expect([...new Set(moved)].sort()).toEqual(expect.arrayContaining(['baseline', 'ref_sd_len']));
    for (const [id, d] of now) for (const [k, v] of Object.entries(d)) {
      const w = was.get(id)![k];
      if (JSON.stringify(v) !== JSON.stringify(w)) expect([id, k, typeof v, (v as number) > (w as number)]).toEqual([id, k, 'number', true]);
    }
    // an older worker without the numbers: the Screener's, as before
    expect(withBacktestDefaults(raw, older.flow_indicators)).toBe(raw);
  });

  it('a request made before computes and hashes as it did: a condition without a Reference line sends the same wire', async () => {
    // the wires of every card the window offers, on the page as it was and as it is (a Reference line condition: below)
    const wires = (cat: Catalog) => {
      on(cat);
      return new Map(flowEntries(SC.entries).flatMap(e => cardsOf(e).filter(opt => !e.opts.find(x => x.key === opt)?.pin)
        .map(opt => [`${e.key} ${opt ?? 'operator'}`, testWire(mkTest(e, 'c1', opt))] as const)));
    };
    const before = wires(older), now = wires(backtestCatalog), changed: string[] = [];
    let same = 0;
    expect([...now.keys()]).toEqual([...before.keys()]);
    for (const [k, b] of now) {
      const a = before.get(k)!;
      if (JSON.stringify(a) !== JSON.stringify(b)) changed.push(k);
      else same++;
      if (same <= 3 || JSON.stringify(a) !== JSON.stringify(b)) {
        const q = (c: Condition) => canonicalRequest({ schema_version: 1, mode: 'single', single: { ticker: 'BBCA', benchmark: 'buy_and_hold' },
          period: { from: '2024-01-02', to: '2026-10-23', oos_fraction: 0.3 }, entry: { logic: 'all', at_least: 1, window_bars: 1, conditions: [c] },
          exit: { atr_length: 14, stop: { mode: 'pct', pct: 0.07 }, take_profit: { mode: 'pct', pct: 0.15 }, trailing: { mode: 'none' }, max_hold_bars: 20, signals: { logic: 'any', conditions: [] } },
          sizing: { capital_idr: 100e6, allocation_fraction: 1 }, costs: { buy_fee: 0.0015, sell_fee: 0.0025, slippage: 0.0005, skip_ara_open_gap: true, ara_gap_fraction: 0.2 },
          robustness: { monte_carlo_runs: 1000, seed: 7, sensitivity: false } } as unknown as BacktestRequest);
        expect([k, await variantHash(q(b)), await lineageKey(q(b))]).toEqual([k, await variantHash(q(a)), await lineageKey(q(a))]);
      }
    }
    expect(changed).toEqual([]);
    expect(same).toBeGreaterThan(100);
  });

  it('a Reference line condition states its line\'s numbers, now the Backtest\'s (UD306: the SD look-back opens at 120)', () => {
    on(backtestCatalog);
    let n = 0;
    for (const e of flowEntries(SC.entries)) for (const o of e.opts.filter(x => x.pin && !x.disabled)) {
      const { card, wire, numbers } = shownAndRun(e, o.key), m = flowRefs(wire.test)[0];
      for (const [k, shown] of numbers) if (k.startsWith('ref_')) { expect([e.key, o.key, k, m.params[k]]).toEqual([e.key, o.key, k, shown]); n++ }
      if (card.sc.params.ref === 'sd') expect([e.key, card.sc.params.ref_sd_len]).toEqual([e.key, FLOW_BY_ID[e.key].params.find(p => p.key === 'ref_sd_len')!.default]);
    }
    expect(n).toBeGreaterThan(50);
  });

  it('every Reference line condition the Backtest computes is offered here; the Screener\'s window still judges its own page', () => {
    // (the Screener's catalog: FL08, FL21 and FL37's lines read more than its 60 sessions at its capped numbers)
    on(older);
    const was = flowEntries(SC.entries).flatMap(e => e.opts.filter(o => o.pin && o.disabled).map(o => `${e.key} ${o.key}`));
    on(backtestCatalog);
    const now = flowEntries(SC.entries).flatMap(e => e.opts.filter(o => o.pin && o.disabled).map(o => `${e.key} ${o.key}: ${o.disabled}`));
    expect(was.length).toBeGreaterThan(0);
    expect(now).toEqual([]);
    for (const k of was) { const [id, key] = k.split(' '); expect([k, mkTest(SC.by.get(id)!, 'l1', key).sc.opt]).toEqual([k, key]) }
  });

  it('the Backtest catalog answering after the Screener\'s gives the entries its numbers', () => {
    setEnv({} as never, PROVISIONAL);
    setScreenerCatalog(raw);
    const e0 = flowEntries(SC.entries).length;                      // before it: no Flow row can be added (refusalOf)
    setEnv({} as never, backtestCatalog);
    backtestCatalogArrived();
    expect(e0).toBe(0);
    const { numbers } = shownAndRun(SC.entries.find(e => e.flow && e.params.some(p => p.key === 'baseline') && !refusalOf(e))!, undefined);
    expect(numbers.every(([, shown, run]) => shown === run)).toBe(true);
  });
});
