/* EXEC-MULTI-TIMEFRAME F4 (the user's go 2026-12-07, "A - jalankan"; UD172 B; UD179, UD180 A; the decision of
   2026-12-09 on the wake-up pause): the Screener page's timeframes (src/timeframes.ts), over the fixture's catalog with
   intraday timeframes added as edge-bff lists them for the admin on the beta (F4a: a lab one carries `release`).
   - the definition: the base timeframe and a card's own go to the wire only when not daily / above the base, and come
     back from it (a daily screen's definition does not move);
   - a card reads its own, else daily for a daily-only test (core dailyonly.ts), else the base; a new base keeps a card's
     own only above it;
   - the plan's cap (session access.limits screener.max_timeframes, Daily counting as one): choices beyond it are
     disabled with the reason, an Add beyond it is refused before any request;
   - with no intraday timeframe served and none in the screen, the page keeps its static daily look;
   - the Add a condition window: the same test on another timeframe is another condition (its "Added" mark, Remove);
   - a run refused 503 SCREENER_NOT_READY is a neutral "being prepared" state, not an error, and is sent again by itself;
   - the preview's bar keys as chart times (shared/bar-time.ts). */
import { afterEach, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';
import type { CatalogResponse, CatalogTimeframe, Definition } from '../../src/core/contract.ts';
import { entriesOf, type Entry } from '../../src/entries.ts';
import { fromWire, newCard, toWire } from '../../src/forms.ts';
import { ctx, definitionOf, freshUniverse, S, stateOfDefinition } from '../../src/state.ts';
import { ALL, addItem, cardOfRule, itemSig, listItems, resetRules, ruleOf, screenSigs } from '../../src/add-condition.ts';
import { baseTfHtml, capAllowsAdd, cardTf, cardTfHtml, onTimeframeField, rowTfHtml, setBase, setCardTf, tfLive } from '../../src/timeframes.ts';
import { cancelRun, screenNow } from '../../src/run.ts';
import { ApiFailure } from '../../src/api/types.ts';
import { chartTime, chartTimeOrder } from '../../../shared/bar-time.ts';
import { fixtureApi } from '../fixture/api.ts';

let catalog: CatalogResponse;
const TFS: CatalogTimeframe[] = [
  { timeframe:'1h', through:'2026-12-04', bars_per_year:1764, window_bars:1500 },
  { timeframe:'5m', through:'2026-12-04', bars_per_year:16128, window_bars:1500, release:'lab' },
  { timeframe:'15m', through:'2026-12-04', bars_per_year:5376, window_bars:1500, release:'lab' },
];
beforeAll(async () => {
  const c = await fixtureApi().catalog(null); if (c.status !== 200) throw new Error('fixture catalog');
  catalog = c.body;
});
const serve = (timeframes: CatalogTimeframe[] | undefined) => {
  ctx.catalog = { ...catalog, timeframes };
  ctx.entries = entriesOf(ctx.catalog); ctx.byKey = new Map(ctx.entries.map(e => [e.key, e]));
};
beforeEach(() => {
  serve(TFS);
  ctx.limits = {}; ctx.metrics = [];
  S.universe = freshUniverse(); S.cards = []; S.errors = {}; S.timeframe = 'daily'; S.logic = 'all';
  resetRules();
});
const rsi = () => ctx.byKey.get('I13')!;
const flowEntry = (): Entry => {
  const e = ctx.entries.find(x => x.flow && x.available); if (!e) throw new Error('the fixture has no flow entry');
  return e;
};
const opts = (html: string) => [...html.matchAll(/<option value="([^"]+)"([^>]*)>([^<]*)<\/option>/g)].map(m => ({ tf:m[1], selected:/selected/.test(m[2]), disabled:/disabled/.test(m[2]), text:m[3] }));

describe('the definition', () => {
  it('a daily screen keeps its definition: no timeframe on it or on its conditions', () => {
    S.cards = [newCard(rsi(), [])];
    const d = definitionOf();
    expect('timeframe' in d).toBe(false);
    expect(d.conditions.every(c => !('timeframe' in c))).toBe(true);
  });
  it('an intraday base and a card above it go to the wire and come back', () => {
    S.timeframe = '15m';
    const a = newCard(rsi(), []), b = newCard(rsi(), [a.id], { tf:'1h' });
    S.cards = [a, b];
    const d = definitionOf();
    expect(d.timeframe).toBe('15m');
    expect(d.conditions.map(c => c.timeframe)).toEqual([undefined, '1h']);
    const st = stateOfDefinition(d);
    expect(st.timeframe).toBe('15m');
    expect(st.cards.map(c => c.tf)).toEqual([undefined, '1h']);
    // a wire condition with a timeframe keeps it on its card (nothing adjusted), a raw card too
    const raw = fromWire({ id:'r', enabled:true, timeframe:'4h', test:{ kind:'value', op:'gt', value:1, metric:{ kind:'no-such' } } as never }, ctx.byKey);
    expect(raw.tf).toBe('4h');
    expect(toWire(undefined, raw).timeframe).toBe('4h');
  });
});

describe('the timeframe a card reads', () => {
  it('its own, else daily for a daily-only test (a Flow indicator), else the base', () => {
    S.timeframe = '15m';
    const a = newCard(rsi(), []), f = { ...cardOfRule(flowEntry()), id:'f' }, b = newCard(rsi(), [a.id, f.id], { tf:'1h' });
    expect([cardTf(a), cardTf(f), cardTf(b)]).toEqual(['15m', 'daily', '1h']);
    // the Flow card shows Daily, fixed, with why; the others a choice from the base up
    S.cards = [a, f, b];
    expect(cardTfHtml(f)).toMatch(/ctf-fixed.*Daily/);
    expect(cardTfHtml(f)).toMatch(/broker data/);
    expect(opts(cardTfHtml(a)).map(o => o.tf)).toEqual(['15m', '1h', 'daily']);
    expect(opts(cardTfHtml(a)).find(o => o.selected)?.tf).toBe('15m');
  });
  it('a new base keeps a card\'s own only above it; the base clears it', () => {
    S.timeframe = '5m';
    const a = newCard(rsi(), [], { tf:'15m' }), b = newCard(rsi(), ['x'], { tf:'daily' });
    S.cards = [a, b];
    setBase('1h');
    expect([S.timeframe, a.tf, b.tf]).toEqual(['1h', undefined, 'daily']);
    setCardTf(a, '1h');                       // the base: follows it
    expect(a.tf).toBeUndefined();
    setCardTf(a, 'daily');
    expect(a.tf).toBe('daily');
    // the change handler: the base select and a card's select
    onTimeframeField({ dataset:{ tfbase:'' }, value:'daily' } as never);
    expect([S.timeframe, a.tf, b.tf]).toEqual(['daily', undefined, undefined]);
    expect(onTimeframeField({ dataset:{}, value:'1h' } as never)).toBe(false);
  });
});

describe('what the page offers', () => {
  it('no intraday timeframe served and none in the screen: the static daily look, no card choice', () => {
    serve(undefined);
    S.cards = [newCard(rsi(), [])];
    expect(tfLive()).toBe(false);
    expect(baseTfHtml()).toMatch(/qf-static.*Screener data is daily/);
    expect(cardTfHtml(S.cards[0])).toBe('');
    expect(rowTfHtml({ kind:'value' }, undefined, 'data-ai="0"')).toBeNull();
    // a loaded intraday screen on such a catalog shows its timeframe, marked not available
    S.timeframe = '1h';
    expect(tfLive()).toBe(true);
    const o = opts(baseTfHtml());
    expect(o.map(x => x.tf)).toEqual(['1h', 'daily']);
    expect(o[0]).toMatchObject({ selected:true, disabled:true });
    expect(o[0].text).toMatch(/not available/);
  });
  it('the served timeframes shortest first and Daily last, a lab one named so', () => {
    const o = opts(baseTfHtml());
    expect(o.map(x => x.tf)).toEqual(['5m', '15m', '1h', 'daily']);
    expect(o.map(x => x.text)).toEqual(['5m (lab)', '15m (lab)', '1h', 'Daily']);
    expect(o.every(x => !x.disabled)).toBe(true);
  });
  it('the plan\'s cap: Daily counts as one; a choice beyond it is disabled, an Add beyond it refused', () => {
    ctx.limits = { 'screener.max_timeframes':2 };
    S.timeframe = '15m';
    const a = newCard(rsi(), [], { tf:'1h' });                    // 15m (base) + 1h: two
    S.cards = [a];
    // a new base never adds a timeframe (it replaces the old base; a card's own stays only above it): 5m + 1h, 1h,
    // daily: every base is offered
    expect(opts(baseTfHtml()).every(x => !x.disabled)).toBe(true);
    // a second card: 15m and 1h are on the screen, daily would be a third
    const b = newCard(rsi(), [a.id]);
    S.cards = [a, b];
    const o = opts(cardTfHtml(b));
    expect(o.filter(x => x.disabled).map(x => x.tf)).toEqual(['daily']);
    expect(o.find(x => x.tf === 'daily')!.text).toMatch(/over your plan(&#39;|')s 2 timeframes/);
    expect(capAllowsAdd('daily')).toBe(false);
    expect(capAllowsAdd('1h')).toBe(true);
    // a Flow condition reads daily: adding it would make three
    const fl = listItems('', ALL, 'group').find(it => it.kind === 'ind' && it.entry === flowEntry())!;
    const n = S.cards.length, r = addItem(fl);
    expect(r.ok).toBe(false);
    expect(r.message).toMatch(/at most 2 timeframes in one screen \(Daily counts as one\)/);
    expect(S.cards.length).toBe(n);
    // without a cap (the admin, a plan without a value) every choice is offered
    ctx.limits = {};
    expect(opts(cardTfHtml(b)).every(x => !x.disabled)).toBe(true);
  });
});

describe('Add a condition', () => {
  it('a row adds on the base or its own timeframe; the same test on another timeframe is another condition', () => {
    S.timeframe = '15m';
    const it0 = listItems('', ALL, 'group').find(it => it.key === 'I13')!;
    expect(addItem(it0).ok).toBe(true);
    expect(S.cards[0].tf).toBeUndefined();
    expect(screenSigs().has(itemSig(it0))).toBe(true);
    // the row's timeframe: 1h makes it another condition (not "Added"); added, both are on the screen
    ruleOf(rsi()).tf = '1h';
    expect(cardOfRule(rsi()).tf).toBe('1h');
    expect(screenSigs().has(itemSig(it0))).toBe(false);
    expect(addItem(it0).ok).toBe(true);
    expect(S.cards.map(c => c.tf)).toEqual([undefined, '1h']);
    // a row's timeframe at or below the base reads the base
    ruleOf(rsi()).tf = '5m';
    expect(cardOfRule(rsi()).tf).toBeUndefined();
    // the row's choice: the base and above, its own selected
    ruleOf(rsi()).tf = '1h';
    const html = rowTfHtml(toWire(rsi(), cardOfRule(rsi())).test, '1h', 'data-ai="0" data-af="tf"')!;
    expect(opts(html).map(o => o.tf)).toEqual(['15m', '1h', 'daily']);
    expect(opts(html).find(o => o.selected)?.tf).toBe('1h');
  });
});

describe('a run while the Screener is being prepared (503 SCREENER_NOT_READY)', () => {
  afterEach(() => { cancelRun(); vi.useRealTimers() });
  it('is a neutral state, not an error, and is sent again by itself', async () => {
    vi.useFakeTimers();
    let calls = 0;
    ctx.api = {
      run: async () => {
        calls++;
        if (calls === 1) throw new ApiFailure('The Screener is being prepared (it is starting or loading data); try again in 5 s.', 'SCREENER_NOT_READY', 503, undefined, 5);
        throw new ApiFailure('stop', 'INVALID_INPUT', 422);
      },
    } as never;
    S.cards = [newCard(rsi(), [])];
    screenNow();
    await vi.advanceTimersByTimeAsync(0);
    expect([ctx.preparing, ctx.runError, ctx.running]).toEqual([true, null, true]);
    await vi.advanceTimersByTimeAsync(5000);
    expect(calls).toBe(2);
    // another answer ends the preparing state (here a refusal, shown as one)
    expect([ctx.preparing, ctx.runError, ctx.running]).toEqual([false, 'stop', false]);
  });
});

describe('bar keys as chart times', () => {
  it('a daily key stays its date; an intraday key is its exchange clock read as UTC', () => {
    expect(chartTime('2026-12-04')).toBe('2026-12-04');
    expect(chartTime('2026-12-04T09:15')).toBe(Date.UTC(2026, 11, 4, 9, 15) / 1000);
    expect(chartTime('not a key at all')).toBe('not a key at all');
    const keys = ['2026-12-04T13:30', '2026-12-04T09:00', '2026-12-03T15:45'].map(chartTime);
    expect([...keys].sort(chartTimeOrder)).toEqual(['2026-12-03T15:45', '2026-12-04T09:00', '2026-12-04T13:30'].map(chartTime));
  });
});

// a definition of the page as a preset or a saved screen holds it (type check of the fields above)
export type _D = Definition;
