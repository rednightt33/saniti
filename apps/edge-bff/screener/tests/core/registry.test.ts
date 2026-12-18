/* The Screener's indicator contract (report TARGET ARCHITECTURE 6.8; TEST PLAN 10b.10 "Contract drift"): the
   generated screener-registry.json is current (the generator's --check re-derives every probe field), covers the 60
   indicators (53 base and the seven Pine indicators I54-I60, released 2026-11-26) and their 137 outputs (122, and the
   smoothing outputs of SMA, EMA, RSI, CCI and OBV, EXEC-TERMINAL-ALERTS A2, 2026-12-17), the overlay keeps its rules, the probes give the documented answers on the
   synthetic series (cases where a rule applies, and one where it must not), and registry.ts refuses and accepts what
   the narrowing says (each refusal naming the field and the fix). */
import { describe, expect, it } from 'vitest';
import overlayDoc from '../../src/core/screener-overlay.json';
import baseDoc from '../../../backtest/src/core/backtest-registry.json';
import engineSource from '../../../../../features/feature04/engine.py?raw';
import schemaDoc from '../../../../../DATABASE_SCHEMA.md?raw';
import { F, DEFAULTS } from '../../../terminal/src/calc/indicators.ts';
import { BY_ID, REGISTRY_VERSION } from '../../../backtest/src/core/registry.ts';
import * as G from '../../scripts/build-screener-registry.mjs';      // plain JavaScript: typed any
import {
  INDICATORS, SBY_ID, SCREENER_REGISTRY, SCREENER_REGISTRY_VERSION, capOf, capProblems, catalogIndicators, defaultParams,
  isDefaultParams, maxOf, registryProblems, resolveScreenerParams, screenerIndicator, screenerOutput, startParams,
} from '../../src/core/registry.ts';
import { ScreenerError } from '../../src/core/errors.ts';

const OPTS = { capBudgetMs: 2000 };
const refusal = (fn: () => unknown): ScreenerError => {
  try { fn() } catch (e) { if (e instanceof ScreenerError) return e; throw e }
  throw new Error('expected a ScreenerError');
};

describe('generated file', () => {
  // the generator's --check itself runs in registry-check.test.mjs (it needs node:child_process)
  it('holds every one of the 60 indicators and 137 outputs, from the running base registry', () => {
    expect(INDICATORS.length).toBe(60);
    expect(Object.keys(SBY_ID).sort()).toEqual(Object.keys(BY_ID).sort());
    expect(INDICATORS.reduce((n, r) => n + r.outputs.length, 0)).toBe(137);
    for (const r of INDICATORS) expect(r.outputs.map(o => o.key)).toEqual(BY_ID[r.id].outputs);
    expect(SCREENER_REGISTRY.registry_version).toBe(REGISTRY_VERSION);
    expect(registryProblems()).toEqual([]);
    expect(SCREENER_REGISTRY_VERSION).toMatch(/^[0-9a-f]{16}$/);
    for (const r of INDICATORS) expect(r.formula_version).toBe(REGISTRY_VERSION);
  });

  it('records the hash of every source it was built from', () => {
    const roles = SCREENER_REGISTRY.sources.map(s => s.role).sort();
    expect(roles).toEqual(['base', 'calc', 'candle_registry', 'candles', 'effective', 'flow_calc', 'flow_kinds', 'flow_probe', 'flow_registry', 'flow_screener', 'generator', 'oracle', 'overlay', 'terminal']);
    for (const s of SCREENER_REGISTRY.sources) expect(s.sha256).toMatch(/^[0-9a-f]{64}$/);
  });

  it('only narrows the base: same keys, types, defaults, min and max; base integers stay integers; options a subset', () => {
    for (const r of INDICATORS) for (const p of r.params) {
      const b = BY_ID[r.id].params.find(x => x.key === p.key)!;
      expect([p.type, p.default, p.min, p.max]).toEqual([b.type, b.default, b.min, b.max]);
      if (b.type === 'integer') expect(p.integer).toBe(true);
      if (p.exclusive_min || (p.integer && b.type !== 'integer')) expect(p.narrowing.length).toBeGreaterThan(0);
      if (b.options) for (const o of p.options!) expect(b.options).toContain(o);
      if (b.options && p.options!.length < b.options.length) expect(p.narrowing.map(n => n.rule)).toContain('options');
    }
  });
  it('offers only the Week to Year VWAP anchors and starts I43 at Week (P17 a, decided 2026-10-28); the other 52 start at their defaults', () => {
    const anchor = SBY_ID.I43.params.find(p => p.key === 'anchor')!;
    expect([anchor.options, anchor.default, anchor.start]).toEqual([['Week', 'Month', 'Quarter', 'Year'], 'Session', 'Week']);
    expect(anchor.narrowing).toEqual([expect.objectContaining({ rule: 'options', source: 'decision', evidence: expect.stringMatching(/^P17 \(a\)/) })]);
    expect([SBY_ID.I43.default_offered, SBY_ID.I43.start_params.anchor]).toEqual([false, 'Week']);
    for (const r of INDICATORS) if (r.id !== 'I43') {
      expect(r.default_offered).toBe(true);
      expect(r.start_params).toEqual(defaultParams(r));
    }
  });
});

describe('overlay', () => {
  const overlay = structuredClone(overlayDoc) as any, base = baseDoc as any;
  // this suite runs through the page's release filter (vite.config.ts), which filters the registry and the overlay alike
  // (shared/release-filter.mjs REGISTRIES, since the lab Flow dry run of 2026-11-23): both hold the same items, a lab one
  // in neither; the generator reads both whole and checks them with its --check (INDICATOR_BETA_TO_LIVE.md)
  it('has one entry per base id and vice versa, and every entry keeps its rules', () => {
    expect(Object.keys(overlay.indicators).sort()).toEqual(base.indicators.map((r: { id: string }) => r.id).sort());
    expect(G.overlayProblems(overlay, base)).toEqual([]);
  });
  it('refuses an unknown form, an operator outside the form, a label for another operator and a missing entry', () => {
    const broken = structuredClone(overlay);
    broken.indicators.I13.outputs.rsi.tests[0] = { form: 'value_magic', ops: ['gt'] };
    broken.indicators.I01.outputs.sma.tests[1].ops = ['crosses_above'];
    broken.indicators.I06.outputs.macd.tests[2].labels = { lt: 'below' };
    delete broken.indicators.I53;
    const problems: string[] = G.overlayProblems(broken, base);
    expect(problems.some(p => p.includes('I13.rsi value_magic: not a test form'))).toBe(true);
    expect(problems.some(p => p.includes('I01.sma state_level: ops must be'))).toBe(true);
    expect(problems.some(p => p.includes('I06.macd state_output: label for lt'))).toBe(true);
    expect(problems.some(p => p.includes('I53 has no entry'))).toBe(true);
  });
  it('refuses an indicator without a one-line description (overlay, page O1)', () => {
    const broken = structuredClone(overlay);
    delete broken.indicators.I13.description;
    broken.indicators.I01.description = 'two\nlines of description text';
    const problems: string[] = G.overlayProblems(broken, base);
    expect(problems).toContain('overlay I13: description must be one line of 20-160 characters');
    expect(problems).toContain('overlay I01: description must be one line of 20-160 characters');
  });
  it('narrows an enum only to a subset of the base with the decision, and names a start exactly when the default is left out', () => {
    const broken = structuredClone(overlay);
    broken.indicators.I43.params.anchor.options = ['Week', 'Fortnight'];                                   // not a base option
    broken.indicators.I27 = { ...broken.indicators.I27, params: { basis_ma_type: { options: ['SMA', 'EMA'], start: 'EMA', decision: 'x' } } };   // default SMA offered
    broken.indicators.I02 = { ...broken.indicators.I02, params: { length: { options: [10], decision: 'x' } } };   // not an enum
    broken.indicators.I32 = { ...broken.indicators.I32, params: { stdev_method: { options: ['population'] } } };   // no decision
    const problems: string[] = G.overlayProblems(broken, base);
    expect(problems.some(p => p.includes('I43.params.anchor: options must be a non-empty subset'))).toBe(true);
    expect(problems.some(p => p.includes('I27.params.basis_ma_type: start is required, and one of the options, exactly when'))).toBe(true);
    expect(problems.some(p => p.includes('I02.params.length: only an enum parameter'))).toBe(true);
    expect(problems.some(p => p.includes('I32.params.stdev_method: decision'))).toBe(true);
    const noStart = structuredClone(overlay);
    delete noStart.indicators.I43.params.anchor.start;
    expect(G.overlayProblems(noStart, base).some((p: string) => p.includes('I43.params.anchor: start is required'))).toBe(true);
  });
  it('keeps the shapes of report 6.9.1', () => {
    const count: Record<string, number> = {};
    for (const r of INDICATORS) count[r.overlay.shape] = (count[r.overlay.shape] || 0) + 1;
    expect(count).toEqual({ line: 10, band: 4, dir: 3, osc: 27, pair: 8, adx: 1, vol: 2, cum: 5 });   // with I54-I60 (released 2026-11-26): osc I54 I59, dir I55, line I56-I58 I60
  });
  it('offers no raw level test on a cumulative line, and says why', () => {
    for (const id of ['I40', 'I41', 'I44', 'I50', 'I51']) {
      const o = SBY_ID[id].outputs[0];
      expect(o.tests.map(t => t.form)).not.toContain('value');
      expect(o.disabled_tests[0].form).toBe('value');
      expect(o.disabled_tests[0].reason).toMatch(/depends on where its history starts/);
    }
  });
});

describe('probes on the synthetic series (report 6.8)', () => {
  const B = G.fixture();
  const run = (key: string, over: Record<string, unknown> = {}) => (b = B, more: Record<string, unknown> = {}) => F[key](b, { ...DEFAULTS[key], ...over, ...more });

  it('lag: Donchian upper and lower read the previous bar; Bollinger and Keltner upper do not', () => {
    const d = F.donchian(B, {}), bb = F.bollinger(B, {}), kc = F.keltner(B, {});
    expect(G.compareLag(B.C, d.upper)).toEqual({ gt: 1, lt: 0 });
    expect(G.compareLag(B.C, d.lower)).toEqual({ gt: 0, lt: 1 });
    expect(G.compareLag(B.C, d.basis)).toEqual({ gt: 0, lt: 0 });
    expect(G.compareLag(B.C, bb.upper)).toEqual({ gt: 0, lt: 0 });
    expect(G.compareLag(B.C, kc.upper)).toEqual({ gt: 0, lt: 0 });
    expect(SBY_ID.I10.outputs.find(o => o.key === 'upper')!.price_compare_lag).toEqual({ gt: 1, lt: 0 });
    expect(SBY_ID.I27.outputs.find(o => o.key === 'upper')!.price_compare_lag).toEqual({ gt: 0, lt: 0 });
  });

  it('cut: SMA and Donchian are window, EMA, RSI and ATR recursive, OBV, A/D and NVI cumulative, VWAP calendar', () => {
    const cut = (b: typeof B) => ({ O: b.O.slice(1000), H: b.H.slice(1000), L: b.L.slice(1000), C: b.C.slice(1000), V: b.V.slice(1000), T: b.T.slice(1000) });
    const cls = (key: string, out: string) => G.historyClass(F[key](B, {})[out], F[key](cut(B), {})[out], 1000, false);
    expect(cls('sma', 'sma')).toBe('window');
    expect(cls('donchian', 'upper')).toBe('window');
    expect(cls('ema', 'ema')).toBe('recursive');
    expect(cls('rsi', 'rsi')).toBe('recursive');
    expect(cls('atr', 'atr')).toBe('recursive');
    expect(cls('obv', 'obv')).toBe('cumulative');
    expect(cls('adl', 'adl')).toBe('cumulative');
    expect(cls('nvi', 'nvi')).toBe('cumulative');
    expect(SBY_ID.I43.outputs.every(o => o.history_class === 'calendar')).toBe(true);
  });

  it('scaling: price levels, price changes, volume levels and quantities, products and dimensionless outputs', () => {
    const u = (key: string) => G.unitProbe(run(key), B);
    expect(u('sma').sma).toEqual({ unit: 'price', comparable_with: 'close' });
    expect(u('bollinger').upper).toEqual({ unit: 'price', comparable_with: 'close' });
    expect(u('atr').atr).toEqual({ unit: 'price_change', comparable_with: null });
    expect(u('macd').macd).toEqual({ unit: 'price_change', comparable_with: null });
    expect(u('rsi').rsi).toEqual({ unit: 'dimensionless', comparable_with: null });
    expect(u('supertrend').direction).toEqual({ unit: 'dimensionless', comparable_with: null });
    expect(u('volume_sma').volume_sma).toEqual({ unit: 'volume', comparable_with: 'volume' });
    expect(u('obv').obv).toEqual({ unit: 'volume', comparable_with: null });
    expect(u('force_index').force_index).toEqual({ unit: 'price_x_volume', comparable_with: null });
    expect(u('eom').eom.unit).toBe('other');
    // UD254 A (ERRORS M709): a level that is a price level times a constant moves with a shift by that constant: a level
    expect(u('alpha_sma_band').upper).toEqual({ unit: 'price', comparable_with: 'close' });
    expect(u('alpha_sma_band').lower).toEqual({ unit: 'price', comparable_with: 'close' });
  });
  it('the shift factor of a price level: inside PROBE.level_shift and the same on every bar', () => {
    const base = Array.from({ length: 2400 }, (_, i) => 1000 + 100 * Math.sin(i / 9)), s = 50;
    expect(G.levelShift(base, base.map(v => v + 1.01 * s), s)).toBe(true);       // a band 1 % above a level
    expect(G.levelShift(base, base.map(v => v + 0.9 * s), s)).toBe(true);        // a stop 10 % under it
    expect(G.levelShift(base, base, s)).toBe(false);                             // a price change ignores the shift
    expect(G.levelShift(base, base.map(v => v + 3 * s), s)).toBe(false);         // outside the range
    expect(G.levelShift(base, base.map((v, i) => v + (i % 2 ? 1 : 1.2) * s), s)).toBe(false);   // not one factor
  });

  it('poison: inputs follow the chosen source; a source-free indicator keeps its own fields', () => {
    const at = (key: string, over: Record<string, unknown>, outs: string[]) => G.inputsProbe(run(key, over), B, outs);
    for (const key of ['bollinger_pctb', 'bollinger_width', 'stddev', 'hist_vol']) {
      const out = F[key](B, {}), o = Object.keys(out).find(k => !k.startsWith('_'))!;
      expect(at(key, { source: 'hl2' }, [o])[o]).toEqual(['H', 'L']);
      expect(at(key, {}, [o])[o]).toEqual(['C']);
    }
    expect(at('obv', {}, ['obv']).obv).toEqual(['C', 'V']);
    expect(at('bollinger', { basis_ma_type: 'VWMA' }, ['basis']).basis).toEqual(['C', 'V']);
    expect(SBY_ID.I27.outputs[0].inputs_by_source.basis_ma_type.VWMA).toEqual(['C', 'V']);
    expect(SBY_ID.I27.outputs[0].inputs_by_source.basis_ma_type.SMA).toEqual(['C']);
    // an empty list means "no value at this option" and nothing else (registry.ts inputsOf, validate.ts)
    expect(at('vwap', { anchor: 'Week', bands_mode: 'None' }, ['vwap', 'upper1'])).toEqual({ vwap: ['H', 'L', 'C', 'V'], upper1: [] });
    expect(() => G.inputsProbe(() => ({ x: B.C.map(() => 1) }), B, ['x'])).toThrow(/inputs cannot be derived/);
  });

  it('degeneracy: I19 constant 0, I50 initial_value 0 and I11 multiplier 0 are degenerate; I23 weight 0 and I09 factor 0 are not', () => {
    const outs = (key: string) => Object.keys(F[key](B, {})).filter(k => !k.startsWith('_'));
    const deg = (key: string, over: Record<string, unknown>, band = false) => G.degenerate(run(key, over)(), outs(key), band ? outs(key) : []);
    expect(deg('cci', { constant: 0 })).not.toBeNull();
    expect(deg('nvi', { initial_value: 0 })).not.toBeNull();
    expect(deg('keltner', { multiplier: 0 }, true)).toMatch(/equals/);
    expect(deg('ultimate_osc', { weight_fast: 0 })).toBeNull();
    expect(deg('supertrend', { factor: 0 })).toBeNull();                  // hence the overlay override (ERRORS M257)
    expect(deg('sma', { length: 20 })).toBeNull();
  });

  it('floor: annualization_periods is floored by F, Supertrend factor is not', () => {
    expect(G.floored(run('hist_vol'), B, 'annualization_periods', 252)).toBe(true);
    expect(G.floored(run('supertrend'), B, 'factor', 3)).toBe(false);
    expect(G.floored(run('sma'), B, 'length', 20)).toBe(true);         // def() floors every LENGTH_KEYS key
  });

  it('the generated fields carry those answers', () => {
    const p = (id: string, key: string) => SBY_ID[id].params.find(x => x.key === key)!;
    expect(p('I19', 'constant').exclusive_min).toBe(true);
    expect(p('I50', 'initial_value').exclusive_min).toBe(true);
    expect(p('I11', 'multiplier').exclusive_min).toBe(true);
    expect(p('I23', 'weight_fast').exclusive_min).toBe(false);
    expect(p('I09', 'factor').narrowing).toEqual([expect.objectContaining({ rule: 'exclusive_min', source: 'override' })]);
    expect(p('I33', 'annualization_periods').integer).toBe(true);
    expect(p('I33', 'annualization_periods').narrowing[0].source).toBe('floor_probe');
    expect(SBY_ID.I37.hidden_params.map(h => h.key)).toEqual(['reference_method', 'include_current_bar']);
    expect(SBY_ID.I34.hidden_params.map(h => h.key)).toEqual(['timeframe']);
    expect(SBY_ID.I37.params.map(x => x.key)).toEqual(['length']);
    expect(SBY_ID.I19.cost_class).toBe('O(N·n)');
    expect(SBY_ID.I01.cost_class).toBe('O(N)');
    expect(p('I32', 'length').cost_class).toBe('O(N·n)');            // the 'sample' method loops over its window
  });

  it('maps the parity oracle onto Feature 04 and Feature 01 columns that exist', () => {
    const engine = engineSource, schema = schemaDoc;
    const rows = INDICATORS.flatMap(r => r.oracle.map(o => ({ id: r.id, ...o })));
    expect(rows.length).toBe(25);
    for (const o of rows) for (const c of o.column ? [o.column] : o.columns!) {
      if (o.table === 'Feature_04_Technical_Indicator') expect(engine.includes(`'${c}'`), `${o.id} ${c}`).toBe(true);
      else expect(schema.includes(`\`${c}\``), `${o.id} ${c}`).toBe(true);
    }
    expect(SBY_ID.I01.oracle).toContainEqual(expect.objectContaining({ column: 'sma_50', params: { length: 50, source: 'close', ma_type: 'SMA', ma_length: 14, bb_mult: 2 } }));
    expect(SBY_ID.I33.oracle).toEqual([]);
    expect(SBY_ID.I33.oracle_note).toMatch(/No oracle/);
  });
});

describe('registry.ts parameters (report 6.8 narrowing, I7)', () => {
  const ind = (id: string) => screenerIndicator(id);
  it('refuses the narrowed minimums, a floored fraction and an unknown indicator, naming the field', () => {
    for (const [id, params, field] of [['I19', { constant: 0 }, 'p.constant'], ['I50', { initial_value: 0 }, 'p.initial_value'],
      ['I11', { multiplier: 0 }, 'p.multiplier'], ['I09', { factor: 0 }, 'p.factor']] as const) {
      const e = refusal(() => resolveScreenerParams(ind(id), params, 'p', OPTS));
      expect([e.code, e.field, e.status]).toEqual(['PARAM_OUT_OF_RANGE', field, 422]);
      expect(e.details).toMatchObject({ field, exclusive_min: true });
      expect(e.message).toMatch(/must be .*above 0/);
    }
    const f = refusal(() => resolveScreenerParams(ind('I33'), { annualization_periods: 252.5 }, 'p', OPTS));
    expect([f.code, f.details?.integer]).toEqual(['PARAM_OUT_OF_RANGE', true]);
    const u = refusal(() => screenerIndicator('I99', 'x.indicator'));
    expect([u.code, u.field, (u.details?.allowed as string[]).length]).toEqual(['UNKNOWN_INDICATOR', 'x.indicator', INDICATORS.length]);
  });
  it('accepts a valid minimum, the defaults and whole numbers', () => {
    expect(resolveScreenerParams(ind('I23'), { weight_fast: 0 }, 'p', OPTS).weight_fast).toBe(0);
    expect(resolveScreenerParams(ind('I01'), { length: 20 }, 'p', OPTS)).toEqual({ length: 20, source: 'close', ma_type: 'SMA', ma_length: 14, bb_mult: 2 });
    expect(resolveScreenerParams(ind('I33'), { annualization_periods: 252 }, 'p', OPTS).annualization_periods).toBe(252);
    for (const r of INDICATORS) {
      expect(startParams(r, OPTS)).toEqual(r.start_params);                       // the snapshot's pre-warm configuration
      if (r.default_offered) expect(() => resolveScreenerParams(r, {}, 'p', OPTS)).not.toThrow();
    }
    expect(resolveScreenerParams(ind('I43'), { anchor: 'Month' }, 'p', OPTS).anchor).toBe('Month');
  });
  it('refuses a base option the screener does not offer, also a registry default left out of the request (P17 a)', () => {
    for (const [given, sent] of [[{ anchor: 'Session' }, true], [{ anchor: 'Decade' }, true], [{}, false]] as const) {
      const e = refusal(() => resolveScreenerParams(ind('I43'), given, 'p', OPTS));
      expect([e.code, e.field, e.details?.allowed]).toEqual(['INVALID_CONDITION', 'p.anchor', ['Week', 'Month', 'Quarter', 'Year']]);
      expect(e.message).toMatch(sent ? /is not offered for I43 .*; use one of Week, Month, Quarter, Year\.$/ : /registry default, taken because anchor was left out/);
    }
    const o = refusal(() => resolveScreenerParams(ind('I43'), { anchor: 'Hour' }, 'p', OPTS));   // not a base option at all
    expect([o.code, o.details?.allowed]).toEqual(['INVALID_CONDITION', ['Week', 'Month', 'Quarter', 'Year']]);
  });
  it('maps the backtest core refusals: a hidden parameter, an option, a type, a range', () => {
    const h = refusal(() => resolveScreenerParams(ind('I37'), { include_current_bar: false }, 'p', OPTS));
    expect([h.code, h.field]).toEqual(['INVALID_CONDITION', 'p.include_current_bar']);
    expect(h.message).toMatch(/not read by the calculation module/);
    const o = refusal(() => resolveScreenerParams(ind('I27'), { basis_ma_type: 'HULL' }, 'p', OPTS));
    expect([o.code, o.details?.allowed]).toEqual(['INVALID_CONDITION', ['SMA', 'EMA', 'WMA', 'RMA', 'VWMA']]);
    const t = refusal(() => resolveScreenerParams(ind('I01'), { length: '20' }, 'p', OPTS));
    expect(t.code).toBe('INVALID_CONDITION');
    const w = refusal(() => resolveScreenerParams(ind('I01'), { length: 20.5 }, 'p', OPTS));
    expect([w.code, w.details?.integer]).toEqual(['PARAM_OUT_OF_RANGE', true]);
    const m = refusal(() => resolveScreenerParams(ind('I27'), { std_dev: 51 }, 'p', OPTS));
    expect([m.code, m.details?.max]).toEqual(['PARAM_OUT_OF_RANGE', 50]);
    const out = refusal(() => screenerOutput(ind('I06'), 'line', 'x.output'));
    expect([out.code, out.details?.allowed]).toEqual(['INVALID_CONDITION', ['macd', 'signal', 'histogram']]);
  });
  it('caps an O(N·n) length by the budget (provisional cost model, P5), and never an O(N) one', () => {
    const cci = ind('I19').params.find(p => p.key === 'length')!, sma = ind('I01').params.find(p => p.key === 'length')!;
    const cap = capOf(cci, OPTS.capBudgetMs)!;
    expect(cap).toBe(Math.floor(2000 * 1e6 / (SCREENER_REGISTRY.cost_model.ns_per_bar_length * SCREENER_REGISTRY.cost_model.reference_bars)));
    expect(capOf(sma, OPTS.capBudgetMs)).toBeUndefined();
    expect(maxOf(cci, OPTS.capBudgetMs)).toBe(cap);
    expect(() => resolveScreenerParams(ind('I19'), { length: cap }, 'p', OPTS)).not.toThrow();
    const e = refusal(() => resolveScreenerParams(ind('I19'), { length: cap + 1 }, 'p', OPTS));
    expect([e.code, e.details?.max]).toEqual(['PARAM_OUT_OF_RANGE', cap]);
    expect(capProblems(OPTS.capBudgetMs)).toEqual([]);
    expect(capProblems(1).length).toBeGreaterThan(0);                // a budget that would refuse the defaults
  });
  it('knows the defaults and serves the catalog view (report 8.4)', () => {
    expect(isDefaultParams(ind('I13'), defaultParams(ind('I13')))).toBe(true);
    expect(isDefaultParams(ind('I13'), resolveScreenerParams(ind('I13'), { length: 7 }, 'p', OPTS))).toBe(false);
    const cat = catalogIndicators(OPTS);
    expect(cat.length).toBe(60);
    const cci = cat.find(c => c.id === 'I19')!;
    expect(cci.params.find(p => p.key === 'length')).toMatchObject({ max: capOf(ind('I19').params[0], OPTS.capBudgetMs), integer: true });
    expect(cci.params.find(p => p.key === 'constant')).toMatchObject({ min: 0, exclusive_min: true });
    expect(cat.find(c => c.id === 'I37')!.params.map(p => p.key)).toEqual(['length']);
    const vwap = cat.find(c => c.id === 'I43')!;
    expect([vwap.default_offered, vwap.params[0]]).toEqual([false, expect.objectContaining({ key: 'anchor', default: 'Week', options: ['Week', 'Month', 'Quarter', 'Year'] })]);
    expect(cat.filter(c => !c.default_offered).map(c => c.id)).toEqual(['I43']);
    expect(isDefaultParams(ind('I43'), startParams(ind('I43'), OPTS))).toBe(false);   // opens as Custom (P17 consequence)
    // page O5 / O1: the registry's short name and the overlay's one-line description, for every indicator
    expect(cat.find(c => c.id === 'I15')!.short).toBe('Stoch');
    expect(cat.find(c => c.id === 'I01')!.short).toBe('SMA');
    for (const c of cat) {
      expect([c.id, c.short]).toEqual([c.id, SBY_ID[c.id].short]);
      expect([c.id, typeof c.description, c.description.length >= 20 && c.description.length <= 160]).toEqual([c.id, 'string', true]);
    }
    expect(new Set(cat.map(c => c.description)).size).toBe(60);
  });
});
