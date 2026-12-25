/* EXEC-FL-SD-REF (the user 2026-12-15: "Screener dan Backtest ... ya, termasuk diatas percentile dan average line juga";
   "di luar pita SD"): the Reference line conditions on the page, over the fixture catalog (the core's own flow entries as
   the worker publishes them). Each is read from the catalog (the outputs' `ref`, the choice's `lines` and `bands`), never
   by an indicator id; each sets the Reference line itself and shows only its own numbers; the wire states the numbers of
   the chosen line, so the Backtest computes what the card shows; what the page offers the core accepts, what does not fit
   the broker sessions held is shown not offered, and the core refuses it too. */
import { beforeAll, beforeEach, describe, expect, it } from 'vitest';
import type { CatalogResponse, Test } from '../../src/core/contract.ts';
import { byGroup, entriesOf, flowOutputs, optOff, shownParams, withPins, type Entry } from '../../src/entries.ts';
import { cardErrors, condText, fromWire, isCustom, newCard, optOf, toWire, type Card } from '../../src/forms.ts';
import { canonical, ctx, freshUniverse, S } from '../../src/state.ts';
import { resetRules } from '../../src/add-condition.ts';
import { cellText } from '../../src/cell-text.ts';
import { validateTest, availabilityMap } from '../../src/core/validate.ts';
import { METRICS_CATALOG } from '../../src/core/catalog.ts';
import { vctx } from '../core/helpers.ts';
import { fixtureApi } from '../fixture/api.ts';
import { FLOW_CTX } from '../fixture/broker.ts';

let catalog: CatalogResponse;
beforeAll(async () => {
  const c = await fixtureApi().catalog(null); if (c.status !== 200) throw new Error('fixture catalog');
  catalog = c.body;
});
beforeEach(() => {
  ctx.catalog = catalog; ctx.entries = entriesOf(catalog); ctx.byKey = new Map(ctx.entries.map(e => [e.key, e]));
  ctx.metrics = []; S.universe = freshUniverse(); S.cards = []; S.errors = {};
  resetRules();
});
const CTX = { ...vctx(['BBCA']), flow: FLOW_CTX, availability: availabilityMap({}, METRICS_CATALOG, undefined, FLOW_CTX) };
const refusal = (t: Test): { code: string; details?: any } | null => { try { validateTest(t, 'f', CTX); return null } catch (e) { return e as { code: string } } };
/** the flow entries with a Reference line (the catalog's choice with its lines' words), available on the fixture */
const lined = () => ctx.entries.filter(e => e.flow && e.available && e.params.some(p => p.key === 'ref' && p.lines));
const refOpts = (e: Entry) => e.opts.filter(o => o.pin);
const card = (e: Entry, label: string) => newCard(e, [], { opt:e.opts.find(o => o.label === label)!.key });

describe('the conditions of a Reference line', () => {
  it('each indicator with the line offers, per series, above and below the Average and the Percentile lines and above, below and outside the SD band, each setting the line', () => {
    expect(lined().length).toBeGreaterThanOrEqual(25);
    const one = lined().find(e => e.flow!.outputs.filter(o => !o.ref).length === 1 && refOpts(e).every(o => !o.disabled))!;
    expect(refOpts(one).map(o => [o.label, o.pin])).toEqual([
      ['Above the Average line', { ref:'avg' }], ['Below the Average line', { ref:'avg' }], ['Above the Percentile line', { ref:'pctl' }], ['Below the Percentile line', { ref:'pctl' }],
      ['Above the SD band', { ref:'sd' }], ['Below the SD band', { ref:'sd' }], ['Outside the SD band', { ref:'sd' }]]);
    // a sided indicator names the series ("Buy above the Average line")
    const two = lined().find(e => e.flow!.outputs.filter(o => !o.ref).length === 2)!;
    expect(refOpts(two).length).toBe(14);
    expect(refOpts(two).filter(o => /^Buy /.test(o.label)).length).toBe(7);
    // the line's own choice is never a field of the card, and the indicator's own conditions open first
    for (const e of lined()) {
      expect([e.key, e.params.find(p => p.key === 'ref')!.pinned]).toEqual([e.key, true]);
      expect([e.key, optOf(e, newCard(e, []))?.pin]).toEqual([e.key, undefined]);
    }
  });
  it('a condition shows only its own line\'s numbers; another condition turns the line off again; Default keeps the line', () => {
    const e = lined().find(x => x.key === 'FL07') ?? lined()[0];
    const fields = (c: Card) => shownParams(e, c.params).map(p => p.key).filter(k => k.startsWith('ref'));
    const avg = card(e, 'Above the Average line'), pctl = card(e, 'Below the Percentile line'), sd = card(e, 'Outside the SD band');
    expect([avg.params.ref, fields(avg)]).toEqual(['avg', ['ref_avg']]);
    expect([pctl.params.ref, fields(pctl)]).toEqual(['pctl', ['ref_pct', 'ref_window']]);
    expect([sd.params.ref, fields(sd)]).toEqual(['sd', ['ref_sd', 'ref_sd_len']]);
    // the line a condition sets is the condition's, not a custom setting
    expect(isCustom(e, avg)).toBe(false);
    const plain = e.opts.find(o => !o.pin)!.key;
    const back = withPins(e, avg.params, plain);
    expect([back.ref, shownParams(e, back).some(p => p.key.startsWith('ref'))]).toEqual(['off', false]);
    expect(withPins(e, { ...sd.params, ref_sd_len:30 }, sd.opt)).toMatchObject({ ref:'sd', ref_sd_len:30 });
  });
  it('the wire: a 0/1 test above 0.5, the line and the numbers of the chosen line stated (the Backtest computes what the card shows); it reads back to the same card', () => {
    const e = lined().find(x => x.key === 'FL07') ?? lined()[0], c = card(e, 'Above the SD band'), w = toWire(e, c);
    const m = (w.test as any).metric;
    expect([w.test.kind, (w.test as any).op, (w.test as any).value, m.kind, m.output]).toEqual(['value', 'gt', 0.5, 'flow', `${e.flow!.default_output}_above`]);
    expect(m.params).toMatchObject({ ref:'sd', ref_sd:1, ref_sd_len:e.params.find(p => p.key === 'ref_sd_len')!.default });
    expect(m.params).not.toHaveProperty('ref_avg');
    const back = fromWire(w, ctx.byKey);
    expect([back.raw, back.opt, back.params.ref]).toEqual([undefined, c.opt, 'sd']);
    expect(canonical(toWire(e, back).test)).toBe(canonical(w.test));
    // the same test with the Percentile line is the Percentile's condition; another threshold is kept as it is
    const pw = { ...w, test:{ ...w.test, metric:{ ...m, params:{ ref:'pctl', ref_pct:75, ref_window:20 } } } } as typeof w;
    expect(optOf(e, fromWire(pw, ctx.byKey))!.label).toBe('Above the Percentile line');
    expect(fromWire({ ...w, test:{ ...w.test, value:0.4 } as Test }, ctx.byKey).raw).toBeDefined();
  });
  it('every condition the page offers the core accepts and reads back; one shown not offered (it reads more sessions than held) the core refuses for that reason', () => {
    let offered = 0, shown = 0;
    for (const e of lined()) for (const o of refOpts(e)) {
      const c = newCard(e, [], { opt:o.key }), w = toWire(e, c), r = refusal(w.test);
      if (optOff(e, o)) { expect([e.key, o.key, r?.code, r?.details?.limit]).toEqual([e.key, o.key, 'LIMIT_EXCEEDED', 'broker_depth']); shown++; continue }
      // a series its setup does not draw (a Sell line at side Buy) says so on the card, as the plain conditions do
      if (!flowOutputs(e, c.params).find(x => x.key === o.output)?.drawn) { expect([e.key, o.key, cardErrors(e, c).op]).toEqual([e.key, o.key, expect.stringMatching(/is drawn only with/)]); continue }
      expect([e.key, o.key, cardErrors(e, c)]).toEqual([e.key, o.key, {}]);
      expect([e.key, o.key, r && `${r.code}: ${(r as unknown as Error).message}`]).toEqual([e.key, o.key, null]);
      expect([e.key, o.key, canonical(toWire(e, fromWire(w, ctx.byKey)).test)]).toEqual([e.key, o.key, canonical(w.test)]);
      offered++;
    }
    // most are offered; the few that are not are the indicators whose own window already fills the 60 sessions
    expect(offered).toBeGreaterThan(25 * 5);
    expect(shown).toBeLessThan(offered);
  }, 60_000);
  it('whether a condition fits is read at the card\'s own numbers, not once at the defaults (ERRORS M1404): lowered, it is offered and the core accepts it; the words name the numbers to lower', () => {
    let opened = 0;
    for (const e of byGroup(entriesOf(catalog)).filter(x => x.flow && x.available)) for (const o of e.opts) {
      const why = optOff(e, o);
      if (!why) continue;
      expect([e.key, o.key, why]).toEqual([e.key, o.key, expect.stringMatching(/The Screener holds the last \d+ sessions of (broker|trade flow) data .* reads \d+ at these settings/)]);
      // every number of sessions the card shows, halved until it fits
      const c = newCard(e, [], { opt:o.key }), start = { ...c.params };
      for (let k = 0; k < 6 && optOff(e, o, c.params); k++) for (const p of e.params) if (p.sessions && typeof c.params[p.key] === 'number')
        c.params[p.key] = Math.max(p.min ?? 1, Math.floor((c.params[p.key] as number) / 2));
      expect([e.key, o.key, optOff(e, o, c.params), refusal(toWire(e, c).test)]).toEqual([e.key, o.key, undefined, null]);
      const lowered = e.params.filter(p => c.params[p.key] !== start[p.key]).map(p => p.label || p.key);
      expect(lowered.some(l => why.includes(l))).toBe(true);
      opened++;
    }
    expect(opened).toBeGreaterThan(0);
  }, 60_000);
  it('in words: the card names its line and its numbers, its cell reads Yes or No', () => {
    const e = lined().find(x => x.key === 'FL07') ?? lined()[0], c = card(e, 'Above the Average line');
    const t = condText(e, c);
    expect(t).toMatch(/: Above the Average line$/);
    expect(t).toMatch(/Average of the last \(sessions\) 20/);
    expect(t).not.toMatch(/Percentile|SD over/);
    expect([cellText(e, c, { status:'pass', value:1 } as never), cellText(e, c, { status:'fail', value:0 } as never), cellText(e, c, { status:'na' } as never)]).toEqual(['Yes', 'No', 'n/a']);
  });
});
