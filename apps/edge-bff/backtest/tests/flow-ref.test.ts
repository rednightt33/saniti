/* EXEC-FL-SD-REF (the user 2026-12-15: Screener and Backtest "ya, termasuk diatas percentile dan average line juga"): the
   Backtest's condition window lists the Screener's Reference line conditions ("Above the Average line", "Outside the SD
   band"); a test card at one sets its line, its wire names the line and states the numbers the card shows (the worker
   reads the whole history, where a number left out would take the registry's, not the catalog's capped one). Chosen from
   the catalog (the conditions' `pin`), never by an indicator id. */
import { beforeAll, describe, expect, it } from 'vitest';
import type { CatalogResponse } from '../../screener/src/core/contract.ts';
import { entriesOf, flowOutputs, optOff, shownParams, type Entry } from '../../screener/src/entries.ts';
import { cardErrors } from '../../screener/src/forms.ts';
import { mkTest, setScreenerCatalog, testName, testWire } from '../src/grammar.ts';
import { screenerCatalog } from './screener-catalog.ts';

let entries: Entry[];
beforeAll(async () => { const cat = await screenerCatalog() as CatalogResponse; setScreenerCatalog(cat); entries = entriesOf(cat) });

describe('a Backtest test card at a Reference line condition', () => {
  it('sets the line, shows only its numbers, and its wire states them', () => {
    const lined = entries.filter(e => e.flow && e.opts.some(o => o.pin && !optOff(e, o)));
    expect(lined.length).toBeGreaterThanOrEqual(25);
    for (const e of lined) for (const o of e.opts.filter(x => x.pin && !optOff(e, x))) {
      const t = mkTest(e, 'r1', o.key), w = testWire(t) as any, m = w.test.metric, line = String(o.pin!.ref);
      // (a Sell line at side Buy says so on the card, as its plain conditions do)
      const drawn = flowOutputs(e, t.sc.params).find(x => x.key === o.output)?.drawn;
      expect([e.key, o.key, t.sc.params.ref, drawn ? cardErrors(e, t.sc) : cardErrors(e, t.sc).op]).toEqual([e.key, o.key, line, drawn ? {} : expect.stringMatching(/is drawn only with/)]);
      // the fields: the line's own numbers only (its choice is the condition's)
      const own = shownParams(e, t.sc.params).filter(p => p.key.startsWith('ref')).map(p => p.key);
      expect([e.key, o.key, own]).toEqual([e.key, o.key, { avg:['ref_avg'], pctl:['ref_pct', 'ref_window'], sd:['ref_sd', 'ref_sd_len'] }[line]]);
      // the wire: a 0/1 test above 0.5 on the condition's output, with the line and every number shown
      expect([e.key, o.key, w.kind, w.test.kind, w.test.op, w.test.value, m.output, m.params.ref]).toEqual([e.key, o.key, 'test', 'value', 'gt', 0.5, o.output, line]);
      for (const k of own) expect([e.key, o.key, k, m.params[k]]).toEqual([e.key, o.key, k, t.sc.params[k]]);
    }
    const one = lined.find(e => e.key === 'FL07') ?? lined[0], sd = one.opts.find(o => o.label === 'Outside the SD band')!;
    expect(testName(mkTest(one, 'r2', sd.key))).toMatch(/: Outside the SD band$/);
  });
});
