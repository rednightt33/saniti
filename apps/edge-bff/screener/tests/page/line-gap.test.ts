/* EXEC-ALERT-LINE-GAP step 6 (ALERT_LINE_GAP_MOCKUP box 4, approved 2026-12-18 "aight G thats good"; decisions 3 and 8):
   every line whose values are a price level offers "Close above <line> by" and "Close below <line> by" on the Screener's
   card, derived from the catalog (an indicator output that compares with the close, a flow output whose kind is a price
   level), never listed; the amount ("At least", never negative), its unit (Price, %, Std dev) and, in Std dev only, "Std
   dev over" N sessions (5 to 250) leave the card as the shared grammar's VALUE test of gap and come back from a saved
   screen or a shared link (forms.ts toWire / fromWire); the card's sentence names them. */
import { beforeAll, beforeEach, describe, expect, it } from 'vitest';
import type { CatalogIndicator, CatalogResponse, ConditionDef } from '../../src/core/contract.ts';
import { UNIVERSE_DEFAULTS } from '../../src/core/contract.ts';
import { entriesOf, type Entry } from '../../src/entries.ts';
import { cardErrors, condRule, condText, formatOfCard, fromWire, gapFields, newCard, toWire, type Card } from '../../src/forms.ts';
import { ctx, freshUniverse, S } from '../../src/state.ts';
import { cardOfRule, resetRule, resetRules, ruleErrors, ruleOf, setOpt } from '../../src/add-condition.ts';
import { fixtureApi } from '../fixture/api.ts';

let cat: CatalogResponse, entries: Entry[], byKey: Map<string, Entry>;
beforeAll(async () => {
  const c = await fixtureApi().catalog(null); if (c.status !== 200) throw new Error('fixture catalog');
  cat = c.body as CatalogResponse; entries = entriesOf(cat); byKey = new Map(entries.map(e => [e.key, e]));
});
const gapKeys = (e: Entry) => e.opts.filter(o => o.form === 'gap').map(o => o.key);
const card = (e: Entry, opt: string, over: Partial<Card> = {}) => newCard(e, [], { opt, ...over });
const wireOf = (e: Entry, c: Card) => toWire(e, c).test as { kind: string; metric: { kind: string; fn: string; of: unknown; args: Record<string, unknown> }; op: string; value: number };

describe('the options, derived from the catalog', () => {
  it('SMA offers "Close above SMA by" and "Close below SMA by", after its % distance and before "Close above SMA"', () => {
    const sma = byKey.get('I01')!, labels = sma.opts.map(o => o.label);
    expect(sma.opts.filter(o => o.output === 'sma' && o.form === 'gap').map(o => [o.key, o.label, o.kind, o.value])).toEqual([
      ['gap|sma|gt', 'Close above SMA by', 'value', 'input'], ['gap|sma|lt', 'Close below SMA by', 'value', 'input']]);
    const at = labels.indexOf('Close above SMA by');
    expect(sma.opts[at - 1].form).toBe('value_pct_distance');
    expect(labels.slice(at, at + 3)).toEqual(['Close above SMA by', 'Close below SMA by', 'Close above SMA']);
    // a line of several: the words the card's own "Close above" condition names it by
    expect(byKey.get('I27')!.opts.filter(o => o.form === 'gap').map(o => o.label)).toEqual(expect.arrayContaining(['Close above upper band by', 'Close below lower band by', 'Close above middle line by']));
  });
  it('an output that is not a price level offers none: RSI, MACD, the volume', () => {
    for (const k of ['I13', 'I06', 'I40']) expect([k, gapKeys(byKey.get(k)!)]).toEqual([k, []]);
  });
  it('exactly the outputs the catalog says compare with the close, two each (the count the page offers)', () => {
    const want = cat.indicators.flatMap(i => i.outputs.filter(o => o.comparable_with === 'close' && o.history_class !== 'cumulative' && !o.drawing_only).map(o => `${i.id}.${o.key}`)).sort();
    const got = entries.filter(e => e.kind === 'indicator').flatMap(e => e.opts.filter(o => o.form === 'gap' && o.op === 'gt').map(o => `${e.key}.${o.output}`)).sort();
    expect(got).toEqual(want);
    expect(got.length).toBeGreaterThan(30);
    expect(entries.flatMap(e => e.opts.filter(o => o.form === 'gap')).length).toBe(2 * (got.length + entries.filter(e => e.flow).flatMap(e => e.opts.filter(o => o.form === 'gap' && o.op === 'gt')).length));
  });
  it('a new indicator with a price-level output gets them with no change in code; one without, none', () => {
    const c = structuredClone(cat), base = c.indicators.find(i => i.id === 'I13')!;
    const fresh: CatalogIndicator = { ...structuredClone(base), id: 'I99', key: 'mid_line', name: 'Made-up Mid Line', short: 'MML', synonyms: [],
      outputs: [{ ...structuredClone(base.outputs[0]), key: 'mid', label: 'Mid', unit: 'price', comparable_with: 'close', level_comparable: true, tests: [], disabled_tests: [] },
        { ...structuredClone(base.outputs[0]), key: 'osc', label: 'Osc', comparable_with: null, tests: [], disabled_tests: [] }] };
    c.indicators.push(fresh);
    const e = entriesOf(c).find(x => x.key === 'I99')!;
    expect(e.opts.map(o => [o.key, o.label])).toEqual([['gap|mid|gt', 'Close above Mid by'], ['gap|mid|lt', 'Close below Mid by']]);
    expect(e.available).toBe(true);
  });
  it('a flow indicator\'s price-level line offers them too (FL43, the kind of its output), read at the broker data date', () => {
    const fl = byKey.get('FL43')!;
    expect(fl.opts.filter(o => o.form === 'gap').map(o => o.label)).toEqual(['Close above Sell VWAP · Rolling by', 'Close below Sell VWAP · Rolling by']);
    // a flow line that is not a price level (FL01's lots per transaction) offers none
    expect(gapKeys(byKey.get('FL01')!)).toEqual([]);
  });
});

describe('the card: fields, wire, read back, words', () => {
  it('opens at % with 20 sessions kept for Std dev; "Std dev over" shows only in Std dev', () => {
    const sma = byKey.get('I01')!, c = card(sma, 'gap|sma|gt', { value: 2 });
    expect([c.gapUnit, c.gapN]).toEqual(['pct', 20]);
    expect(gapFields(sma, c).map(f => [f.k, f.label])).toEqual([['value', 'At least'], ['gapUnit', 'Unit']]);
    expect(gapFields(sma, c)[1].options).toEqual([{ v: 'price', t: 'Price' }, { v: 'pct', t: '%' }, { v: 'sd', t: 'Std dev' }]);
    const sd = { ...c, gapUnit: 'sd' as const };
    expect(gapFields(sma, sd).map(f => [f.k, f.label, f.unit, f.min, f.max])).toEqual([['value', 'At least', '', 0, undefined], ['gapUnit', 'Unit', '', undefined, undefined], ['gapN', 'Std dev over', 'sessions', 5, 250]]);
    // any other condition holds no unit
    expect(card(sma, 'state_level|sma|gt').gapUnit).toBeUndefined();
  });
  it('builds VALUE gap >= X above and <= -X below, the sessions only in Std dev, and reads each unit back', () => {
    const cases: [string, string, Partial<Card>, Record<string, unknown>, string, number][] = [
      ['I01', 'gap|sma|gt', { value: 2, gapUnit: 'sd', gapN: 30, params: { length: 50 } as never }, { unit: 'sd', base: 'close', length: 30 }, 'ge', 2],
      ['I02', 'gap|ema|lt', { value: 3, gapUnit: 'pct' }, { unit: 'pct', base: 'close' }, 'le', -3],
      ['I43', 'gap|vwap|gt', { value: 150, gapUnit: 'price' }, { unit: 'price', base: 'close' }, 'ge', 150],
      ['I27', 'gap|lower|lt', { value: 0, gapUnit: 'sd', gapN: 5 }, { unit: 'sd', base: 'close', length: 5 }, 'le', 0],
    ];
    for (const [k, opt, over, args, op, value] of cases) {
      const e = byKey.get(k)!, c = card(e, opt, over), w = wireOf(e, c);
      expect([k, w.kind, w.metric.fn, w.metric.args, w.op, w.value]).toEqual([k, 'value', 'gap', args, op, value]);
      expect(Object.is(w.value, -0)).toBe(false);
      expect(w.metric.of).toMatchObject({ kind: 'indicator', indicator: k, output: opt.split('|')[1] });
      const back = fromWire(toWire(e, c), byKey);
      expect(back.raw).toBeUndefined();
      expect([back.opt, back.value, back.gapUnit, back.gapN, back.params]).toEqual([c.opt, c.value, c.gapUnit, c.gapN, c.params]);
    }
  });
  it('a line its "Close above" condition reads at the session before (Donchian\'s upper band, price_compare_lag) is read there, and says so', () => {
    const dc = byKey.get('I10')!;
    expect(dc.opts.filter(o => o.form === 'gap' && o.output === 'upper').map(o => o.label)).toEqual(['Close above upper (prior session) by', 'Close below upper by']);
    const above = card(dc, 'gap|upper|gt', { value: 1 }), below = card(dc, 'gap|upper|lt', { value: 1 });
    // the card sends the band as drawn; the core reads it at the session before (ERRORS M950, condition.ts bindValue)
    expect(wireOf(dc, above).metric.of).toEqual({ kind: 'indicator', indicator: 'I10', output: 'upper' });
    expect(wireOf(dc, below).metric.of).toEqual({ kind: 'indicator', indicator: 'I10', output: 'upper' });
    for (const c of [above, below]) expect(fromWire(toWire(dc, c), byKey)).toMatchObject({ opt: c.opt, value: 1, gapUnit: 'pct' });
    // the other reading of the line on a side is not the card's: kept as saved
    const swapped = toWire(dc, below); (swapped.test as any).metric.of = { kind: 'transform', fn: 'lag', of: wireOf(dc, above).metric.of, args: { bars: 1 } };
    expect(fromWire(swapped, byKey).raw).toBeDefined();
  });
  it('a flow line round-trips the same way', () => {
    const fl = byKey.get('FL43')!, c = card(fl, 'gap|value|lt', { value: 2, gapUnit: 'sd', gapN: 10 }), w = wireOf(fl, c);
    expect([w.metric.fn, w.metric.args, w.op, w.value]).toEqual(['gap', { unit: 'sd', base: 'close', length: 10 }, 'le', -2]);
    expect(w.metric.of).toMatchObject({ kind: 'flow', metric: 'FL43', output: 'value' });
    const back = fromWire(toWire(fl, c), byKey);
    expect([back.raw, back.opt, back.value, back.gapUnit, back.gapN]).toEqual([undefined, c.opt, 2, 'sd', 10]);
  });
  it('a saved screen\'s other shapes: a length left out or at its default reads the default, anything the card cannot hold stays kept', () => {
    const sma = { kind: 'indicator', indicator: 'I01', output: 'sma' };
    const cd = (args: unknown, op = 'ge', value = 2): ConditionDef => ({ id: 'g1', enabled: true, test: { kind: 'value', metric: { kind: 'transform', fn: 'gap', of: sma, args }, op, value } } as never);
    expect(fromWire(cd({ unit: 'sd' }), byKey)).toMatchObject({ opt: 'gap|sma|gt', gapUnit: 'sd', gapN: 20, value: 2 });
    expect(fromWire(cd(undefined), byKey)).toMatchObject({ opt: 'gap|sma|gt', gapUnit: 'pct', gapN: 20 });
    expect(fromWire(cd({ unit: 'pct', length: 20 }), byKey)).toMatchObject({ opt: 'gap|sma|gt', gapUnit: 'pct' });     // the catalog's own default
    for (const [why, x] of [['a length outside Std dev that is not the default', cd({ unit: 'pct', length: 30 })], ['the low as the price', cd({ unit: 'pct', base: 'low' })],
      ['above by a negative amount', cd({ unit: 'pct' }, 'ge', -1)], ['below by a positive one', cd({ unit: 'pct' }, 'le', 1)], ['another operator', cd({ unit: 'pct' }, 'gt', 1)],
      ['an unknown unit', cd({ unit: 'atr' })]] as const)
      expect([why, !!fromWire(x, byKey).raw]).toEqual([why, true]);
  });
  it('refuses a negative amount and sessions outside 5 to 250, each under its field with a right and a wrong example', () => {
    const sma = byKey.get('I01')!;
    expect(cardErrors(sma, card(sma, 'gap|sma|lt', { value: -3 })).value).toMatch(/0 or more.*right: 3; wrong: −3/);
    expect(cardErrors(sma, card(sma, 'gap|sma|gt', { value: 2, gapUnit: 'sd', gapN: 4 })).gapN).toMatch(/whole sessions from 5 to 250 \(right: 20; wrong: 4\)/);
    expect(cardErrors(sma, card(sma, 'gap|sma|gt', { value: 2, gapUnit: 'sd', gapN: 251 })).gapN).toBeDefined();
    expect(cardErrors(sma, card(sma, 'gap|sma|gt', { value: 2, gapUnit: 'pct', gapN: 4 }))).toEqual({});   // the sessions are read in Std dev only
    expect(cardErrors(sma, card(sma, 'gap|sma|gt', { value: 0 }))).toEqual({});
  });
  it('says the rule: "Close above SMA by at least 2 std dev (20 sessions)", "Close below EMA by at least 3%", "Close above VWAP by at least 150"', () => {
    const t = (k: string, opt: string, over: Partial<Card>, tf?: string) => { const e = byKey.get(k)!, c = card(e, opt, over); return tf ? condText(e, c, tf) : condRule(e, c) };
    expect(t('I01', 'gap|sma|gt', { value: 2, gapUnit: 'sd' })).toBe('Close above SMA by at least 2 std dev (20 sessions)');
    expect(t('I02', 'gap|ema|lt', { value: 3, gapUnit: 'pct', params: { length: 50 } as never })).toBe('Close below EMA by at least 3%');
    expect(t('I43', 'gap|vwap|gt', { value: 150, gapUnit: 'price' })).toBe('Close above VWAP by at least 150');
    expect(condText(byKey.get('I01')!, card(byKey.get('I01')!, 'gap|sma|gt', { value: 2, gapUnit: 'sd' }))).toMatch(/^Simple Moving Average \(20, close\): Close above SMA by at least 2 std dev \(20 sessions\)$/);
    // on an intraday timeframe the sessions are bars (ERRORS M632)
    expect(t('I01', 'gap|sma|gt', { value: 2, gapUnit: 'sd', gapN: 30 }, '1h')).toMatch(/at least 2 std dev \(30 bars\) · on 1h bars$/);
  });
  it('every gap card the catalog offers on an indicator screens through the core (the worker\'s validation and run), in each unit', async () => {
    const api = fixtureApi(), conds: ConditionDef[] = [];
    let k = 0;
    for (const e of entries) if (e.kind === 'indicator' && e.available) for (const o of e.opts) if (o.form === 'gap')
      conds.push(toWire(e, card(e, o.key, { value: 0, gapUnit: (['price', 'pct', 'sd'] as const)[k % 3], gapN: 5 + (k++ % 3) })));
    expect(conds.length).toBeGreaterThan(60);
    for (let i = 0; i < conds.length; i += 8) {
      const run = await api.run({ schema_version: 1, definition: { universe: { ...UNIVERSE_DEFAULTS, include_unclassified: true, price_min: null, adv20_min_idr: null }, logic: 'any',
        conditions: conds.slice(i, i + 8).map((c, j) => ({ ...c, id: `g${j}` })) } } as never);
      expect(run.body.conditions.length).toBe(Math.min(8, conds.length - i));
    }
  });
  it('writes a cell in the card\'s unit: a price difference, a signed percent, standard deviations', () => {
    const sma = byKey.get('I01')!;
    expect((['price', 'pct', 'sd'] as const).map(u => formatOfCard(sma, card(sma, 'gap|sma|gt', { gapUnit: u })))).toEqual(['price_change', 'pct_signed', 'fraction']);
  });
});

describe('the Add a condition window holds the unit and the sessions of a gap condition', () => {
  beforeEach(() => {
    ctx.catalog = cat; ctx.entries = entries; ctx.byKey = byKey;
    ctx.api = { run: () => { throw new Error('no run') } } as never; ctx.metrics = [];
    S.universe = freshUniverse(); S.cards = []; S.errors = {}; resetRules();
  });
  it('a gap condition opens at %, keeps its unit between above and below, loses it on another condition, and adds the card it shows', () => {
    const e = byKey.get('I01')!;
    setOpt(e, 'gap|sma|gt');
    expect([ruleOf(e).gapUnit, ruleOf(e).gapN]).toEqual(['pct', 20]);
    ruleOf(e).gapUnit = 'sd'; ruleOf(e).gapN = 40; ruleOf(e).value = 2;
    setOpt(e, 'gap|sma|lt');
    expect([ruleOf(e).gapUnit, ruleOf(e).gapN]).toEqual(['sd', 40]);
    const c = cardOfRule(e);
    expect([c.opt, c.value, c.gapUnit, c.gapN]).toEqual(['gap|sma|lt', 2, 'sd', 40]);
    expect(toWire(e, c).test).toMatchObject({ kind: 'value', op: 'le', value: -2, metric: { fn: 'gap', args: { unit: 'sd', base: 'close', length: 40 } } });
    expect(ruleErrors(e)).toEqual({});
    ruleOf(e).gapN = 300;
    expect(ruleErrors(e).gapN).toMatch(/from 5 to 250/);
    setOpt(e, 'state_level|sma|gt');
    expect([ruleOf(e).gapUnit, ruleOf(e).gapN, cardOfRule(e).gapUnit]).toEqual([undefined, undefined, undefined]);
  });
  it('Reset to default gives a gap condition its default unit and sessions back', () => {
    const e = byKey.get('I43')!;
    setOpt(e, 'gap|vwap|gt'); ruleOf(e).gapUnit = 'price'; ruleOf(e).gapN = 9;
    resetRule(e);
    expect([ruleOf(e).opt, ruleOf(e).gapUnit, ruleOf(e).gapN]).toEqual(['gap|vwap|gt', 'pct', 20]);
  });
});
