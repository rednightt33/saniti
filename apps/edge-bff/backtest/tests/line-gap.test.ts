/* EXEC-ALERT-LINE-GAP step 6 (ALERT_LINE_GAP_MOCKUP box 4; decision 8, "back test as is"): the Backtest's condition window
   lists the Screener's entries with their conditions (grammar.ts, condwin.ts rows), so every price-level line offers
   "Close above <line> by" and "Close below <line> by" here too. Such a choice is never one of the page's own cards (cwMap:
   the page computes only a value, a level or an output crossing), so it is a test card in the shared grammar, computed by
   the worker (apps/backtest-worker/tests/grammar.test.ts runs it against the Screener on the data cut at each day); its
   fields are the Screener card's (forms.ts gapFields: the condition window draws them), its wire the gap test, its name
   the Screener's sentence. */
import { beforeAll, describe, expect, it } from 'vitest';
import type { CatalogResponse } from '../../screener/src/core/contract.ts';
import { entriesOf, type Entry } from '../../screener/src/entries.ts';
import { cardErrors, gapFields } from '../../screener/src/forms.ts';
import { cwMap } from '../src/cwmap.ts';
import { SC, mkTest, refusalOf, setScreenerCatalog, testName, testWire } from '../src/grammar.ts';
import { screenerCatalog } from './screener-catalog.ts';

let entries: Entry[];
beforeAll(async () => { const cat = await screenerCatalog() as CatalogResponse; setScreenerCatalog(cat); entries = entriesOf(cat) });

describe('the Backtest offers the gap tests on every price-level line', () => {
  it('the window\'s entries carry them: on SMA, Bollinger and VWAP, never on RSI', () => {
    const keys = (k: string) => SC.by.get(k)!.opts.filter(o => o.form === 'gap').map(o => o.label);
    expect(keys('I01')).toEqual(expect.arrayContaining(['Close above SMA by', 'Close below SMA by']));
    expect(keys('I27')).toEqual(expect.arrayContaining(['Close above upper band by', 'Close below lower band by']));
    expect(keys('I43')).toEqual(expect.arrayContaining(['Close above VWAP by', 'Close below VWAP by']));
    expect(keys('I13')).toEqual([]);
    // the same list as the Screener's (the window reads the Screener's catalog)
    expect(SC.entries.flatMap(e => e.opts.filter(o => o.form === 'gap').map(o => `${e.key} ${o.key}`))).toEqual(entries.flatMap(e => e.opts.filter(o => o.form === 'gap').map(o => `${e.key} ${o.key}`)));
  });
  it('a gap choice is a test card computed by the worker, never one of the page\'s own cards', () => {
    for (const e of SC.entries.filter(x => x.kind === 'indicator')) for (const o of e.opts.filter(x => x.form === 'gap')) expect([e.key, o.key, cwMap(e.key, o)]).toEqual([e.key, o.key, null]);
    expect(refusalOf(SC.by.get('I01')!)).toBeNull();
  });
  it('the test card holds the unit and the sessions, is ready, and its wire and name are the Screener\'s', () => {
    const sma = SC.by.get('I01')!, t = mkTest(sma, 'g1', 'gap|sma|lt');
    expect([t.sc.opt, t.sc.gapUnit, t.sc.gapN]).toEqual(['gap|sma|lt', 'pct', 20]);
    t.sc.value = 2; t.sc.gapUnit = 'sd'; t.sc.gapN = 30;
    expect(cardErrors(sma, t.sc)).toEqual({});
    expect(gapFields(sma, t.sc).map(f => f.k)).toEqual(['value', 'gapUnit', 'gapN']);
    expect(testWire(t)).toMatchObject({ id: 'g1', kind: 'test', enabled: true,
      test: { kind: 'value', op: 'le', value: -2, metric: { kind: 'transform', fn: 'gap', of: { kind: 'indicator', indicator: 'I01', output: 'sma' }, args: { unit: 'sd', base: 'close', length: 30 } } } });
    expect(testName(t)).toBe('Simple Moving Average (20, close): Close below SMA by at least 2 std dev (30 sessions)');
    expect(testName(t, '1h')).toMatch(/\(30 bars\) · on 1h bars$/);
    // a card the window keeps in this browser (My metrics: its JSON) comes back with its unit and sessions
    const kept = JSON.parse(JSON.stringify(t));
    expect([kept.sc.gapUnit, kept.sc.gapN, (testWire(kept) as any).test.metric.args]).toEqual(['sd', 30, { unit: 'sd', base: 'close', length: 30 }]);
  });
});
