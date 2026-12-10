/* EXEC-MULTI-TIMEFRAME F4c (the user's go 2026-12-07, "A - jalankan"; UD172 B; UD179 B, UD180 A): the Backtest page's
   timeframes (src/timeframes.ts) and what they change on the wire (api/request.ts) and in the words (format.ts fmtD,
   lanes.ts dayName). A daily strategy sends the request it always sent; an intraday one names its timeframe and each
   card's own (only above the run's, never on a card that reads the broker data); the plan's cap counts Daily as one and a
   switched-off card too; the controls stay away while no intraday timeframe is served. */
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import type { Catalog } from '../src/core/contract.ts';
import { legacyCard, type LegacyCard, type LegacyType } from '../src/core/catalog.ts';
import type { BacktestApi, Card } from '../src/api/types.ts';
import { setEnv } from '../src/env.ts';
import { buildRequest, previewRequest, publishedThrough } from '../src/api/request.ts';
import { S, type State } from '../src/state.ts';
import { baseTfHtml, cardTf, cardTfHtml, dailyOnlyOf, intradayStrategy, maxTimeframes, ownTf, setBase, setCardTf, tfLive, timeframesOver } from '../src/timeframes.ts';
import { fmtD } from '../src/format.ts';
import { CATALOG } from './smoke/stub.ts';

const TFS = [{ timeframe:'5m', first:'2026-07-01T02:00:00Z', last:'2026-12-08T09:00:00Z', bars_per_year:16000 },
  { timeframe:'1h', first:'2026-07-01T02:00:00Z', last:'2026-12-08T08:00:00Z', bars_per_year:1600 },
  { timeframe:'4h', first:'2026-07-01T02:00:00Z', last:'2026-12-08T06:00:00Z', bars_per_year:500 }];
const card = (type: LegacyType, id: string, on = true): LegacyCard => ({ ...legacyCard(type, id), on });
const ready = (c: Card) => c.type !== 'test';
let limits: Record<string, number> = {};
const boot = (timeframes?: Catalog['timeframes'] & { release?: string }[]) => {
  const cat: Catalog = { ...CATALOG, ...(timeframes ? { timeframes } : {}), data_through:'2026-12-09' };
  setEnv({ ready, limit:(k: string) => limits[k] } as unknown as BacktestApi, cat);
};
let saved: State;
beforeEach(() => {
  saved = JSON.parse(JSON.stringify(S));
  limits = {};
  S.conds = [card('rsi', 'r1'), card('fnet', 'f1'), card('breakout', 'b1')];
  S.exitConds = [];
  S.timeframe = 'daily'; S.tfs = {};
  S.mode = 'single'; S.ticker = 'MAPI'; S.sigTicker = 'MAPI';
});
afterEach(() => { Object.assign(S, saved) });

describe('the request (api/request.ts)', () => {
  it('a daily strategy sends no timeframe anywhere: the request it always was', () => {
    boot(TFS);
    const q = buildRequest(S, { ready, monteCarloRuns:0 });
    expect(JSON.stringify(q)).not.toContain('timeframe');
    expect(Object.keys(q)[1]).toBe('mode');
  });
  it('an intraday strategy names its timeframe and each card\'s own above it, never on a flow card or below the run\'s', () => {
    boot(TFS);
    S.timeframe = '1h'; S.tfs = { r1:'4h', f1:'4h', b1:'15m' };
    const q = buildRequest(S, { ready, monteCarloRuns:0 });
    expect(q.timeframe).toBe('1h');
    const by = Object.fromEntries(q.entry.conditions.map(c => [c.id, (c as { timeframe?: string }).timeframe]));
    expect(by).toEqual({ r1:'4h', f1:undefined, b1:undefined });
    expect(q.exit.max_hold_bars).toBe(S.exit.hold);
  });
  it('the preview of an intraday strategy names its timeframe and asks the chart\'s tracks of every card', () => {
    boot(TFS);
    S.timeframe = '1h';
    const p = previewRequest();
    expect(p.timeframe).toBe('1h');
    expect(p.detail?.ticker).toBe('MAPI');
    S.timeframe = 'daily';
    expect(previewRequest().timeframe).toBeUndefined();
    expect(previewRequest().detail).toBeUndefined();        // no test card: the page computes the daily cards itself
  });
  it('an intraday request ends by the last session of its timeframe', () => {
    boot(TFS);
    S.timeframe = '4h';
    const cat = { ...CATALOG, timeframes:TFS, data_through:'2026-12-09' } as Catalog;
    expect(publishedThrough(buildRequest(S, { ready, monteCarloRuns:0 }), cat)).toBe('2026-12-08');
    S.timeframe = 'daily';
    expect(publishedThrough(buildRequest(S, { ready, monteCarloRuns:0 }), cat)).toBe('2026-12-09');
  });
});

describe('the timeframes of the cards (timeframes.ts)', () => {
  it('a flow card reads daily, any other the run\'s or its own above it', () => {
    boot(TFS);
    S.timeframe = '1h';
    const [r, f, b] = S.conds;
    expect(dailyOnlyOf(f)).toMatch(/broker data/);
    expect(dailyOnlyOf(r)).toBeNull();
    expect([cardTf(r), cardTf(f), cardTf(b)]).toEqual(['1h', 'daily', '1h']);
    expect(setCardTf(r, '4h')).toBe(true); expect(cardTf(r)).toBe('4h');
    expect(setCardTf(f, '4h')).toBe(false); expect(ownTf(f)).toBeUndefined();
    expect(setCardTf(r, '1h')).toBe(true); expect(S.tfs).toEqual({});    // the run's clears the card's own
  });
  it('a new run timeframe keeps a card\'s own only above it', () => {
    boot(TFS);
    S.timeframe = '5m'; S.tfs = { r1:'1h', b1:'4h' };
    expect(setBase('1h')).toBe(true);
    expect(S.tfs).toEqual({ b1:'4h' });
    expect(setBase('1h')).toBe(false);
    expect(setBase('daily')).toBe(true);
    expect(S.tfs).toEqual({});
    expect(setBase('1w')).toBe(false);
  });
});

describe('the plan\'s cap (UD179 B, UD180 A)', () => {
  it('counts Daily as one and a switched-off card too', () => {
    boot(TFS);
    limits = { 'backtest.max_timeframes':2 };
    expect(maxTimeframes()).toBe(2);
    S.timeframe = '1h';                                         // 1h (the run's) + daily (the flow card) = 2
    const extra = card('rsi', 'r2', false);
    S.tfs.r2 = '4h';                                            // a third timeframe, on a card switched off
    expect(timeframesOver(S.conds, [...S.conds, extra])).toMatch(/at most 2 timeframes in one backtest \(Daily counts as one\)/);
    delete S.tfs.r2;
    expect(timeframesOver(S.conds, [...S.conds, extra])).toBeNull();
    limits = {};
    S.tfs.r2 = '4h';
    expect(timeframesOver(S.conds, [...S.conds, extra])).toBeNull();   // no limit: the admin, a plan without a value
  });
  it('offers a choice beyond it disabled, with the reason', () => {
    boot(TFS);
    limits = { 'backtest.max_timeframes':2 };
    S.timeframe = '1h';
    const html = cardTfHtml(S.conds[0]);
    expect(html).toMatch(/<option value="1h" selected>1h<\/option>/);
    expect(html).toMatch(/<option value="4h" disabled>4h · over your plan's 2 timeframes<\/option>/);
    expect(html).toMatch(/<option value="daily">Daily<\/option>/);    // daily is already in the backtest (the flow card)
    expect(html).not.toContain('5m');                                  // below the run's: not offered
    expect(cardTfHtml(S.conds[1])).toMatch(/class="pill ctf ctf-fixed"[^>]*>Daily</);
  });
});

describe('the daily look while no intraday timeframe is served', () => {
  it('has no Timeframe field and no choice on a card', () => {
    boot();
    expect(tfLive()).toBe(false);
    expect(baseTfHtml()).toBe('');
    expect(cardTfHtml(S.conds[0])).toBe('');
  });
  it('shows the controls once one is served, a held-back one with its stage, and the published span', () => {
    boot([{ ...TFS[1], release:'lab' }] as unknown as Catalog['timeframes']);
    expect(tfLive()).toBe(true);
    expect(baseTfHtml()).toMatch(/<option value="1h">1h \(lab\)<\/option><option value="daily" selected>Daily<\/option>/);
    S.timeframe = '1h';
    expect(intradayStrategy()).toBe(true);
    expect(baseTfHtml()).toContain('1h bars are published from 01 July 2026 to 08 December 2026');
  });
});

describe('dates with their time', () => {
  it('fmtD shows an intraday bar\'s open time and leaves a date as it was', () => {
    expect(fmtD('2026-12-09')).toBe('09 December 2026');
    expect(fmtD('2026-12')).toBe('December 2026');
    expect(fmtD('2026-12-09T09:15')).toBe('09 December 2026 09:15');
  });
});
