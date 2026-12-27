/* The page's card <-> wire mapping (src/forms.ts) on the generated catalog (src/core/screener-registry.json through
   the fixture catalog): every offered indicator test form builds a wire condition of report 8.5 and maps back onto the
   same card; a wire condition the page cannot map is kept as it is (raw), never changed; invalid input is refused in
   place, never rounded (report 9.2). */
import { describe, expect, it } from 'vitest';
import type { CatalogResponse, ConditionDef } from '../../src/core/contract.ts';
import { UNIVERSE_DEFAULTS } from '../../src/core/contract.ts';
import { defaultParams, entriesOf, paramError, type Entry } from '../../src/entries.ts';
import { cardErrors, cardName, condText, defaultOffered, fromWire, isCustom, newCard, shortPv, toWire, type Card } from '../../src/forms.ts';
import { placeText } from '../../src/texts.ts';
import { fixtureApi } from '../fixture/api.ts';

const api = fixtureApi();
const cat = (await api.catalog(null)) as { status: 200; body: CatalogResponse };
const entries = entriesOf(cat.body), byKey = new Map(entries.map(e => [e.key, e]));
/** a flow indicator of the catalog (by its data, never an id): its card name in the kept-card cases */
const FLOW_KEY = entries.find(e => e.flow && e.available)!.key;
const strip = (c: Card) => ({ entry:c.entry, opt:c.opt, params:c.params, value:c.value, value2:c.value2, within:c.within, ...(c.opt.includes('_instance') ? { second:c.second } : {}) });

describe('catalog entries (entries.ts)', () => {
  it('offers every registry indicator with its tests, and the metrics and fundamentals', () => {
    expect(entries.filter(e => e.kind === 'indicator').length).toBe(cat.body.indicators.length);
    expect(entries.find(e => e.key === 'I01')!.opts.map(o => o.label)).toContain('Close above SMA');
    expect(entries.find(e => e.key === 'I09')!.opts.find(o => o.form === 'state_value')).toMatchObject({ label:'In uptrend', value:'fixed' });
  });
  it('keeps a test form the overlay shows disabled, with its reason (raw cumulative levels)', () => {
    const obv = byKey.get('I40')!;
    const off = obv.opts.filter(o => o.disabled);
    expect(off.length).toBeGreaterThan(0);
    expect(off[0].disabled).toMatch(/history starts/);
  });
  it('marks entries without data unavailable with their reason (P11 a)', () => {
    const roe = byKey.get('roe')!;
    expect(roe.available).toBe(false);
    expect(roe.reason).toBe(cat.body.fundamentals.find(f => f.id === 'roe')!.reason);
    expect(roe.reason).toMatch(/data/);
  });
});

describe('toWire / fromWire (forms.ts)', () => {
  const cases: [string, Entry][] = [];
  for (const e of entries) if (e.available) for (const o of e.opts) if (!o.disabled) cases.push([`${e.key} ${o.key}`, e]);
  it.each(cases)('round-trips %s', (name, e) => {
    const optKey = name.slice(e.key.length + 1);
    const c = newCard(e, [], { opt:optKey, value:12, value2:34, within:7 });
    if (e.params.length && e.params[0].type === 'integer') c.params[e.params[0].key] = Number(e.params[0].default) + 1;   // a custom parameter
    const w = toWire(e, c);
    expect(w.id).toBe(c.id);
    const back = fromWire(w, byKey);
    expect(back.raw).toBeUndefined();
    const o = e.opts.find(x => x.key === optKey)!;
    const want = strip(c), got = strip(back);
    if (o.value !== 'input') { delete (want as any).value; delete (got as any).value }
    if (!o.between) { delete (want as any).value2; delete (got as any).value2 }
    if (!o.within) { delete (want as any).within; delete (got as any).within }
    expect(got).toEqual(want);
  });
  it('builds the forms of report 8.5', () => {
    const sma = byKey.get('I01')!;
    const above = toWire(sma, newCard(sma, [], { opt:'state_level|sma|gt', params:{ length:50, source:'close' } }));
    expect(above.test).toEqual({ kind:'state', lhs:{ kind:'price', field:'close' }, op:'gt', rhs:{ kind:'indicator', indicator:'I01', params:{ length:50 }, output:'sma' } });
    const dist = toWire(sma, newCard(sma, [], { opt:'value_pct_distance|sma|between', value:-3, value2:3 }));
    expect(dist.test).toEqual({ kind:'value', op:'between', value:-3, value2:3, metric:{ kind:'transform', fn:'pct_distance', of:{ kind:'indicator', indicator:'I01', output:'sma' } } });
    const golden = toWire(sma, newCard(sma, [], { opt:'event_instance|sma|crosses_above', params:{ length:50, source:'close' }, second:{ length:200, source:'close' }, within:20 }));
    expect(golden.test).toEqual({ kind:'event', within:20, signal:{ lhs:{ kind:'indicator', indicator:'I01', params:{ length:50 }, output:'sma' }, op:'crosses_above', rhs:{ kind:'indicator', indicator:'I01', params:{ length:200 }, output:'sma' } } });
    const st = byKey.get('I09')!;
    expect(toWire(st, newCard(st, [], { opt:'state_value|direction|gt' })).test).toEqual({ kind:'state', lhs:{ kind:'indicator', indicator:'I09', output:'direction' }, op:'gt', rhs:{ value:0 } });
  });
  it('maps every fixture preset onto cards without loss', () => {
    for (const p of cat.body.presets) for (const cd of p.definition.conditions) {
      const card = fromWire(cd, byKey);
      if (card.raw) continue;                                            // kept as it is: checked below
      expect(toWire(byKey.get(card.entry!)!, card).test).toEqual(normalize(cd));
    }
  });
  it('keeps a wire condition it cannot map as it is, and sends it unchanged', () => {
    const cd: ConditionDef = { id:'z', enabled:true, test:{ kind:'state', lhs:{ kind:'indicator', indicator:'I13', output:'rsi' }, op:'gt', rhs:{ kind:'transform', fn:'change', of:{ kind:'price', field:'close' }, args:{ bars:3 } } } };
    const card = fromWire(cd, byKey);
    expect(card.raw).toEqual(cd.test);
    expect(toWire(undefined, card)).toEqual(cd);
    expect(condText(undefined, card)).toMatch(/not editable/);
  });
  it('says both settings of a condition on two of one indicator, what a kept comparison compares, and no setting the condition does not use (ERRORS M1107)', () => {
    const sma = byKey.get('I01')!, gold = sma.opts.find(o => o.form === 'event_instance' && o.op === 'crosses_above')!;
    const two = { ...newCard(sma, []), opt:gold.key, params:{ ...defaultParams(sma), length:50 }, second:{ ...defaultParams(sma), length:200 } };
    expect(condText(sma, two)).toMatch(/^Simple Moving Average \(50, .*\) vs \(200, .*\): /); expect(shortPv(sma, two)).toBe('50 vs 200');
    const rising = fromWire({ id:'r', enabled:true, test:{ kind:'state', lhs:{ kind:'indicator', indicator:'I01', output:'sma', params:{ length:200 } }, op:'gt', rhs:{ kind:'transform', fn:'lag', of:{ kind:'indicator', indicator:'I01', output:'sma', params:{ length:200 } }, args:{ bars:21 } } } }, byKey);
    expect(condText(rising.raw ? undefined : sma, rising)).toContain(rising.raw ? '(200) above its value 21 sessions ago' : '200');
    const streak = [...byKey.values()].find(e => e.key === 'FL26' || e.key === 'flow:FL26');
    if (streak) { const t = condText(streak, newCard(streak, [])); expect(t).not.toContain('Top N'); expect(t).toContain('Foreign') }
  });
  it('names a kept card by the catalog\'s name of what it reads, in its header and in a refusal\'s place, never by a registry or metric id', () => {
    const named = (test: any) => { const c = fromWire({ id:'z', enabled:true, test }, byKey); expect(c.raw).toEqual(test); return c };
    const label = (k: string) => byKey.get(k)!.label;
    const rsi = named({ kind:'state', lhs:{ kind:'indicator', indicator:'I13', output:'rsi' }, op:'gt', rhs:{ kind:'transform', fn:'change', of:{ kind:'price', field:'close' }, args:{ bars:3 } } });
    expect(cardName(undefined, rsi)).toBe(label('I13'));
    expect(condText(undefined, rsi)).toBe(`${label('I13')}: above the change of the close over 3 sessions (kept as saved; not editable here)`);
    expect(placeText('definition.conditions[0]', { cards:[rsi], filters:[] })).toBe(`condition 1 (${label('I13')})`);
    // the cases besides the observed one: close against an indicator (the indicator's card, not the bar's), a transform
    // over an indicator (what it is computed on), a pattern, a flow and a cross-section metric in a form the page does
    // not offer, two bar fields, and an indicator the catalog does not know (its id is the only name there is)
    expect(cardName(undefined, named({ kind:'event', within:3, signal:{ lhs:{ kind:'price', field:'close' }, op:'crosses_above', rhs:{ kind:'transform', fn:'lag', of:{ kind:'indicator', indicator:'I01', output:'sma' }, args:{ bars:2 } } } }))).toBe(label('I01'));
    expect(cardName(undefined, named({ kind:'value', op:'gt', value:1, metric:{ kind:'transform', fn:'rising_run', of:{ kind:'indicator', indicator:'I06', output:'macd' } } }))).toBe(label('I06'));
    // a measure of the operators block (P3: change of MACD over 3 sessions) is no longer kept: it opens as an operator card
    const op = fromWire({ id:'z', enabled:true, test:{ kind:'value', op:'gt', value:1, metric:{ kind:'transform', fn:'change', of:{ kind:'indicator', indicator:'I06', output:'macd' }, args:{ bars:3 } } } }, byKey);
    expect([op.raw, op.entry, op.op?.measure, op.op?.margs]).toEqual([undefined, 'I06', 'change', { bars:3 }]);
    expect(cardName(undefined, named({ kind:'event', within:3, signal:{ pattern:{ kind:'pattern', type:'volspike', params:{ zz:1 } } } }))).toBe(label('volspike'));
    expect(cardName(undefined, named({ kind:'state', lhs:{ kind:'flow', metric:FLOW_KEY }, op:'gt', rhs:{ value:1 } }))).toBe(label(FLOW_KEY));
    expect(cardName(undefined, named({ kind:'state', lhs:{ kind:'xsection', metric:'return_rank', params:{ window:252 } }, op:'gt', rhs:{ value:50 } }))).toBe(label('return_rank'));
    expect(cardName(undefined, named({ kind:'state', lhs:{ kind:'price', field:'close' }, op:'gt', rhs:{ kind:'price', field:'open' } }))).toBe('Close');
    expect(cardName(undefined, named({ kind:'state', lhs:{ kind:'price', field:'close' }, op:'gt', rhs:{ kind:'indicator', indicator:'I99', output:'x' } }))).toBe('I99');
    // a transform that is a catalog metric's template is that metric, not the bar field it is computed on (review of the
    // last guards: a kept "Distance from 52W high" card was named "High", "Relative strength vs IHSG" "Close"), with its
    // own parameters aside as fromWire matches it; the catalog's templates, never a list here
    const templated = [...byKey.values()].filter(e => e.kind !== 'indicator' && (e.metric as any)?.ref?.kind === 'transform');
    expect(templated.length).toBeGreaterThanOrEqual(3);
    for (const e of templated) {
      const ref = (e.metric as any).ref;
      expect([e.key, cardName(undefined, named({ kind:'event', within:3, signal:{ lhs:ref, op:'crosses_above', rhs:{ kind:'price', field:'close' } } }))]).toEqual([e.key, e.label]);
      expect([e.key, cardName(undefined, named({ kind:'state', lhs:{ ...ref, args:{ ...(ref.args || {}), zz:1 } }, op:'gt', rhs:{ kind:'price', field:'close' } }))]).toEqual([e.key, e.label]);
    }
    for (const k of ['I13', 'I01', 'I06', 'volspike', FLOW_KEY, 'return_rank', ...templated.map(e => e.key)]) expect(label(k)).not.toBe(k);
    // a label the user gave is kept before any of these
    expect(cardName(undefined, fromWire({ id:'z', enabled:true, label:'My RSI', test:rsi.raw! }, byKey))).toBe('My RSI');
  });
  it('scales IDR values to Rp B on the card and back', () => {
    const adv = byKey.get('adv20_idr')!;
    const c = newCard(adv, [], { opt:'metric|value|gt', value:12.5 });
    expect((toWire(adv, c).test as any).value).toBe(12.5e9);
    expect(fromWire(toWire(adv, c), byKey).value).toBe(12.5);
  });
  it('a catalog default test opens in the field\'s unit and goes back to the catalog\'s value (ERRORS M409)', () => {
    // every entry whose catalog default carries a value, read from the catalog (never a list here): the card shows it in
    // the field's display unit (IDR in Rp B) and the wire carries the catalog's own number again
    const withDefault = entries.filter(e => {
      const dt = (e.metric as any)?.default_test ?? (e.indicator as any)?.overlay?.default_test;
      return dt && typeof dt.value === 'number' && e.opts.find(o => o.key === e.def.opt)?.value === 'input';
    });
    const idr = withDefault.filter(e => (e.opts.find(o => o.key === e.def.opt)!.unit || '').toUpperCase() === 'IDR');
    expect(idr.map(e => e.key)).toContain('adv20_idr');
    for (const e of withDefault) {
      const dt = (e.metric as any)?.default_test ?? (e.indicator as any)?.overlay?.default_test;
      const o = e.opts.find(x => x.key === e.def.opt)!, scale = (o.unit || '').toUpperCase() === 'IDR' ? 1e9 : 1;
      expect([e.key, e.def.value]).toEqual([e.key, dt.value / scale]);
      const w = toWire(e, newCard(e, [])).test as any;
      const back = w.rhs?.value ?? w.value ?? w.signal?.rhs?.value;
      if (back !== undefined) expect([e.key, back]).toEqual([e.key, dt.value]);
    }
    const adv = byKey.get('adv20_idr')!;
    expect([adv.def.value, adv.def.value2]).toEqual([10, 100]);       // catalog: Rp 10,000,000,000 to Rp 100,000,000,000
  });
});

describe('a registry default the screener does not offer (P17 a: I43 anchor Session; catalog default_offered)', () => {
  const vwap = byKey.get('I43')!, sma = byKey.get('I01')!;
  it('opens at the catalog start values, as Custom, with no Default chip to go back to', () => {
    expect(defaultOffered(vwap)).toBe(false);
    expect(defaultOffered(sma)).toBe(true);
    const c = newCard(vwap, []);
    expect(c.params.anchor).toBe('Week');
    expect(vwap.params.find(p => p.key === 'anchor')!.options).not.toContain('Session');
    expect(isCustom(vwap, c)).toBe(true);
    expect(isCustom(sma, newCard(sma, []))).toBe(false);
  });
  it('sends every parameter, so the worker never takes the registry default it refuses', () => {
    const t = toWire(vwap, newCard(vwap, [])).test as any;
    const ref = t.metric?.of ?? t.metric ?? t.rhs ?? t.lhs ?? t.signal?.rhs;
    expect(ref.params).toEqual(Object.fromEntries(vwap.params.map(p => [p.key, p.default])));
    expect(ref.params.anchor).toBe('Week');
    expect((toWire(sma, newCard(sma, [])).test as any).rhs.params).toBeUndefined();     // offered defaults stay implicit
  });
  it('is refused when anchor is left out (the fixture refuses parameters with the worker\'s registry.ts)', async () => {
    const def = (rhs: any) => ({ universe:{ ...UNIVERSE_DEFAULTS }, logic:'all' as const,
      conditions:[{ id:'a', enabled:true, test:{ kind:'state' as const, lhs:{ kind:'price' as const, field:'close' as const }, op:'gt' as const, rhs } }] });
    await expect(api.run({ schema_version:1, definition:def({ kind:'indicator', indicator:'I43', output:'vwap' }) }))
      .rejects.toMatchObject({ code:'INVALID_CONDITION', field:'definition.conditions[0].test.rhs.params.anchor' });
    await expect(api.run({ schema_version:1, definition:def((toWire(vwap, newCard(vwap, [])).test as any).rhs) })).resolves.toBeDefined();
  });
  it('maps its wire form back onto the same card', () => {
    const c = newCard(vwap, [], { params:{ anchor:'Month' } as any });
    const back = fromWire(toWire(vwap, c), byKey);
    expect(back.raw).toBeUndefined();
    expect(back.params).toEqual(c.params);
  });
});

describe('refused in place (report 9.2)', () => {
  const rsi = byKey.get('I13')!;
  it('refuses between with value > value2 instead of reordering', () => {
    const c = newCard(rsi, [], { opt:'value|rsi|between', value:50, value2:30 });
    expect(cardErrors(rsi, c).value2).toMatch(/at least/);
    expect((toWire(rsi, newCard(rsi, [], { opt:'value|rsi|between', value:30, value2:30 })).test as any)).toMatchObject({ value:30, value2:30 });
  });
  it('refuses within outside 1..within_max', () => {
    const c = newCard(rsi, [], { opt:'event_value|rsi|crosses_above', within:131 });
    expect(cardErrors(rsi, c, 130).within).toMatch(/1 to 130/);
    expect(cardErrors(rsi, { ...c, within:2.5 }, 130).within).toBeDefined();
    expect(cardErrors(rsi, { ...c, within:130 }, 130).within).toBeUndefined();
  });
  it('never rounds a parameter: a fraction in an integer field and a value outside the range are refused', () => {
    const len = rsi.params.find(p => p.key === 'length')!;
    expect(paramError(len, 14.5)).toMatch(/whole/);
    expect(paramError(len, 0)).toMatch(/at least/);
    expect(paramError(len, 14)).toBeNull();
    const factor = byKey.get('I09')!.params.find(p => p.key === 'factor')!;
    expect(factor.exclusive_min).toBe(true);
    expect(paramError(factor, 0)).toMatch(/above 0/);
  });
});

/** the wire as toWire writes it: parameters only where they differ from the default (missing ones take the default),
    every parameter where the registry default is not offered (P17 a) */
function normalize(cd: ConditionDef): unknown {
  const fix = (r: any): any => {
    if (!r || typeof r !== 'object') return r;
    if (r.kind === 'indicator') {
      const e = byKey.get(r.indicator)!, all = !defaultOffered(e);
      const p = all ? Object.fromEntries(e.params.map(x => [x.key, (r.params || {})[x.key] ?? x.default]))
        : Object.fromEntries(Object.entries(r.params || {}).filter(([k, v]) => String(e.params.find(x => x.key === k)?.default) !== String(v)));
      return Object.keys(p).length ? { kind:'indicator', indicator:r.indicator, params:p, output:r.output } : { kind:'indicator', indicator:r.indicator, output:r.output };
    }
    // a flow indicator (P5c): its output stated, parameters only where they differ from the catalog's defaults
    if (r.kind === 'flow' && byKey.get(r.metric)?.flow) {
      const e = byKey.get(r.metric)!, txt = (v: unknown) => Array.isArray(v) ? v.join(',') : String(v);
      const p = Object.fromEntries(Object.entries(r.params || {}).filter(([k, v]) => txt(e.params.find(x => x.key === k)?.default) !== txt(v)));
      return { kind:'flow', metric:r.metric, output:r.output ?? e.flow!.default_output, ...(Object.keys(p).length ? { params:p } : {}) };
    }
    const id = r.kind === 'pattern' ? r.type : r.kind === 'xsection' ? r.metric : null, e = id ? byKey.get(id) : undefined;
    if (e && r.params) {
      const p = Object.fromEntries(Object.entries(r.params).filter(([k, v]) => String(e.params.find(x => x.key === k)?.default) !== String(v)));
      const { params, ...rest } = r; void params;
      return Object.keys(p).length ? { ...rest, params:p } : rest;
    }
    return Object.fromEntries(Object.entries(r).map(([k, v]) => [k, fix(v)]));
  };
  return fix(cd.test);
}
