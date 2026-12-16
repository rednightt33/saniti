/* EXEC-FL-SD-REF (the user 2026-12-15: "Screener dan Backtest ... ya, termasuk diatas percentile dan average line juga";
   "di luar pita SD"; the band's look-back excludes the candle, "tidak"; UD282 "Pakai 1 SD 120 sesi"): the Reference line's
   tests as flow outputs of the Screener and the Backtest. Derived from the registry's `ref` parameter (never a list of ids),
   computed by the Terminal's computeFlow (calc/flow.ts withRefTests, one formula with the Terminal's line), bit for bit on
   the fixture of tests/core/flow-fixture.ts; refused with words where no line is chosen; capped to the loaded window where
   left out (K1), as a built-in baseline is; missing behind FL34's point-in-time guard. */
import { describe, expect, it } from 'vitest';
import { REF_TESTS, computeFlow, refKeysOf } from '../../../terminal/src/calc/flow.ts';
import REG from '../../../terminal/src/data/flowRegistry.json' with { type: 'json' };
import type { Test } from '../../src/core/contract.ts';
import { bindCondition } from '../../src/core/condition.ts';
import { FLOWS, FLOW_BY_ID, catalogParams, indicatorDepth, refDepths, resolveFlow, resolveFlowParams } from '../../src/core/flowmetrics.ts';
import type { FlowBindContext } from '../../src/core/flowmetrics.ts';
import { tickerCalc } from '../../src/core/metrics.ts';
import { OPTS, WITHIN_MAX } from './helpers.ts';
import { FLOW_CTX, LAST, STOCKS, WITH_DATA, code, same, terminal } from './flow-fixture.ts';

const reg = ((REG as any).indicators as any[]).filter(r => !r.terminal_only);
const withRef = reg.filter(r => r.params.some((q: any) => q.key === 'ref'));
/* short look-backs, so the 60 sessions of the fixture hold values of every line */
const CHOICES: Record<string, Record<string, unknown>> = { avg:{ ref:'avg', ref_avg:5 }, pctl:{ ref:'pctl', ref_pct:80, ref_window:8 }, sd:{ ref:'sd', ref_sd:1.5, ref_sd_len:10 } };

describe('the reference tests are derived from the registry\'s Reference line', () => {
  it('every indicator with `ref` gives, per series its line is drawn for, above and below (a band: outside too), 0/1 signals naming their series; no other indicator has any', () => {
    expect(withRef.length).toBeGreaterThanOrEqual(28);
    for (const r of reg) {
      const f = FLOW_BY_ID[r.id], tests = f.outputs.filter(o => o.ref), line = r.params.find((q: any) => q.key === 'ref');
      if (!line) { expect([r.id, tests]).toEqual([r.id, []]); continue }
      const bands = line.bands ?? [], keys = refKeysOf(r.id).filter(k => f.outputs.some(o => o.key === k && !o.ref));
      const want = keys.flatMap(k => REF_TESTS.filter(t => t !== 'out' || bands.length).map(t => ({ key:`${k}_${t}`, kind:'F', ref:{ of:k, test:t } })));
      expect([r.id, tests.map(({ key, kind, ref }) => ({ key, kind, ref }))]).toEqual([r.id, want]);
      // the first output stays the indicator's own (a condition left without an output reads it)
      expect([r.id, f.default_output]).toEqual([r.id, r.outputs[0]]);
    }
  });
  it('the choice and its numbers are condition parameters, each number shown with its choice; the Plot and the contrast colour only draw', () => {
    for (const r of withRef) {
      const f = FLOW_BY_ID[r.id], by = Object.fromEntries(f.params.map(p => [p.key, p]));
      expect([r.id, by.ref.condition, by.ref.lines, by.ref.bands]).toEqual([r.id, true, { avg:'Average line', pctl:'Percentile line', sd:'SD band' }, ['sd']]);
      expect([r.id, ['ref_avg', 'ref_pct', 'ref_window', 'ref_sd', 'ref_sd_len'].map(k => [by[k].condition, by[k].when])]).toEqual([r.id,
        [[true, { ref:['avg'] }], [true, { ref:['pctl'] }], [true, { ref:['pctl'] }], [true, { ref:['sd'] }], [true, { ref:['sd'] }]]]);
      expect([r.id, 'ref_color' in by]).toEqual([r.id, false]);
    }
  });
});

describe('each test equals computeFlow called the Terminal\'s way, bit for bit', () => {
  it('at every choice, on every candle of every stock (FL34 aside: its guard below)', () => {
    let compared = 0;
    for (const f of FLOWS.filter(x => x.outputs.some(o => o.ref) && x.compute === 'terminal' && !x.current_only)) {
      for (const [choice, p] of Object.entries(CHOICES)) for (const o of f.outputs.filter(x => x.ref && (x.ref.test !== 'out' || choice === 'sd'))) {
        // a sided indicator gives both lines with side both, where it offers it
        const side = (f.params.find(q => q.key === 'side')?.options || []).some(x => (Array.isArray(x) ? x[0] : x) === 'both') ? { side:'both' } : {};
        const r = resolveFlow({ kind:'flow', metric:f.id, output:o.key, params:{ ...p, ...side } as never }, 'f', { flow:FLOW_CTX });
        for (const id of WITH_DATA) {
          const s = STOCKS[id], T = terminal(s), want = computeFlow(f.id, T.ctx, (r.ref as any).params)[o.key], got = Array.from(r.full(tickerCalc(s.t)));
          expect([f.id, choice, o.key, id, want !== undefined && same(got.slice(T.lo, T.lo + T.candles.length), want)]).toEqual([f.id, choice, o.key, id, true]);
          compared++;
        }
      }
    }
    expect(compared).toBeGreaterThan(28 * 3 * 2 * 4);
    // and the fixture reads each kind: above, below and (the band) outside on both sides somewhere
    const T = terminal(STOCKS.AAAA), o = computeFlow('FL07', T.ctx, CHOICES.sd);
    for (const k of ['value_above', 'value_below', 'value_out']) expect([k, o[k].some(v => v === 1), o[k].some(v => v === 0)]).toEqual([k, true, true]);
  }, 120_000);
});

describe('refusals and the loaded window', () => {
  const R = (ref: Record<string, unknown>, w: FlowBindContext = FLOW_CTX) => code(() => resolveFlow({ kind:'flow', ...ref } as never, 'definition.conditions[0].test.metric', { flow:w }));
  it('a test without its line is refused naming the field, the choices that give it, a right and a wrong value', () => {
    const off = R({ metric:'FL07', output:'value_above' })!;
    expect(off).toMatchObject({ code:'INVALID_CONDITION', field:'definition.conditions[0].test.metric.params.ref', details:{ allowed:['avg', 'pctl', 'sd'] } });
    expect(off.message).toMatch(/gives no value_above series while its Reference line is "off": set params\.ref to "avg" or "pctl" or "sd" \(right: "avg"; wrong: "off"\)/);
    expect(R({ metric:'FL07', output:'value_out', params:{ ref:'avg' } })).toMatchObject({ code:'INVALID_CONDITION', details:{ allowed:['sd'] } });
    expect(R({ metric:'FL07', output:'value_out', params:{ ref:'sd' } })).toBeNull();
    expect(R({ metric:'FL07', params:{ ref:'band' } })).toMatchObject({ code:'INVALID_CONDITION', details:{ allowed:['off', 'avg', 'pctl', 'sd'] } });
    expect(R({ metric:'FL07', params:{ ref:'sd', ref_sd:6 } })).toMatchObject({ code:'PARAM_OUT_OF_RANGE', details:{ min:0.5, max:5 } });
    // the contrast colour only draws: not a parameter here
    expect(R({ metric:'FL07', params:{ ref_color:true } })).toMatchObject({ code:'INVALID_CONDITION', field:'definition.conditions[0].test.metric.params.ref_color' });
    // a sided indicator's other side: its own refusal first (the side), not the line's
    expect(R({ metric:'FL01', output:'sell_above', params:{ ref:'avg' } })).toMatchObject({ code:'INVALID_CONDITION', field:'definition.conditions[0].test.metric.params.side' });
  });
  it('the line\'s parameters are stated only while a line is chosen, each number with its own choice (a condition without a line normalizes as before)', () => {
    expect(Object.keys(resolveFlowParams(FLOW_BY_ID.FL07, undefined, 'f', 60)).filter(k => k.startsWith('ref'))).toEqual([]);
    expect(Object.keys(resolveFlowParams(FLOW_BY_ID.FL07, { ref:'off', ref_sd_len:30 }, 'f', 60)).filter(k => k.startsWith('ref'))).toEqual([]);
    expect(Object.keys(resolveFlowParams(FLOW_BY_ID.FL07, { ref:'avg', ref_sd_len:30 }, 'f', 60)).filter(k => k.startsWith('ref')).sort()).toEqual(['ref', 'ref_avg']);
    // a number of another choice is still checked where it enters
    expect(R({ metric:'FL07', params:{ ref:'avg', ref_sd_len:1000 } })).toMatchObject({ code:'PARAM_OUT_OF_RANGE' });
  });
  it('K1: a look-back left out is capped to what the window holds, at its own choice (the Standard deviation of a one-session series over 59 of the 60 sessions); stated, it is refused beyond them; read over the whole history (the Backtest) the registry\'s 120 stays', () => {
    const at = (ref: string, sessions = 60) => resolveFlowParams(FLOW_BY_ID.FL07, { ref }, 'f', sessions);
    expect([at('avg').ref_avg, at('pctl').ref_window, at('pctl').ref_pct, at('sd').ref_sd, at('sd').ref_sd_len]).toEqual([20, 40, 90, 1, 59]);
    expect([at('avg', Number.MAX_SAFE_INTEGER).ref_avg, at('pctl', Number.MAX_SAFE_INTEGER).ref_window, at('sd', Number.MAX_SAFE_INTEGER).ref_sd_len]).toEqual([20, 40, 120]);
    // the catalog opens each number at its own choice's
    expect(catalogParams(FLOW_BY_ID.FL07, 60)).toMatchObject({ ref:'off', ref_avg:20, ref_pct:90, ref_window:40, ref_sd:1, ref_sd_len:59 });
    expect(indicatorDepth(FLOW_BY_ID.FL07, 'value_above', at('sd'))).toBe(60);
    expect(indicatorDepth(FLOW_BY_ID.FL07, 'value_above', at('avg'))).toBe(20);          // the candle among its 20
    expect(refDepths(FLOW_BY_ID.FL07, 60)).toEqual({ avg:20, pctl:40, sd:60 });
    expect(refDepths(FLOW_BY_ID.FL23, 60)).toBeNull();
    // a Sell line's test left out is capped on the Sell line (its own window)
    expect(resolveFlowParams(FLOW_BY_ID.FL03, { ref:'sd', side:'sell' }, 'f', 60, 'sell_above').ref_sd_len).toBe(resolveFlowParams(FLOW_BY_ID.FL03, { ref:'sd' }, 'f', 60, 'buy_above').ref_sd_len);
    const bind = (test: Test) => code(() => bindCondition({ id:'a', enabled:true, test }, 'definition.conditions[0]', { ...OPTS, withinMax:WITHIN_MAX, flow:FLOW_CTX }));
    const t = (params: Record<string, unknown>): Test => ({ kind:'value', metric:{ kind:'flow', metric:'FL07', output:'value_out', params } as never, op:'gt', value:0.5 });
    expect(bind(t({ ref:'sd' }))).toBeNull();
    expect(bind(t({ ref:'sd', ref_sd_len:59 }))).toBeNull();
    expect(bind(t({ ref:'sd', ref_sd_len:120 }))!.details).toMatchObject({ limit:'broker_depth', allowed:60, needed:121 });
  });
  it('FL34: behind its point-in-time guard every test is missing in the Screener (it reads the series\' earlier values); over the whole history (the Backtest) it is computed', () => {
    const s = STOCKS.AAAA, T = terminal(s), p = { ref:'avg', ref_avg:5 };
    const scr = resolveFlow({ kind:'flow', metric:'FL34', output:'value_above', params:p as never }, 'f', { flow:FLOW_CTX }).full(tickerCalc(s.t));
    expect(Array.from(scr).every(v => v === null)).toBe(true);
    const own = resolveFlow({ kind:'flow', metric:'FL34', output:'value', params:p as never }, 'f', { flow:FLOW_CTX }).full(tickerCalc(s.t));
    expect(typeof own[T.lo + T.candles.indexOf(LAST)]).toBe('number');                                  // the value itself at the last date
    const bt = resolveFlow({ kind:'flow', metric:'FL34', output:'value_above', params:p as never }, 'f', { flow:{ ...FLOW_CTX, allDates:true } }).full(tickerCalc(s.t));
    expect(same(Array.from(bt).slice(T.lo, T.lo + T.candles.length), computeFlow('FL34', T.ctx, (resolveFlow({ kind:'flow', metric:'FL34', output:'value_above', params:p as never }, 'f', { flow:FLOW_CTX }).ref as any).params).value_above)).toBe(true);
  });
});
