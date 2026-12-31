/* The page's pure parts: the grid the candles lie on, a condition's pane and strip over it, the view of a setup and of a trade, and the
   words of trades and orders. Made-up figures. */
import { describe, expect, it } from 'vitest';
import { ended, health, hhmm, howNear, left, leverageAt, ordersOf, stamp, usd, usdSigned, typed, whyNot } from '../src/model.ts';
import type { BarsAnswer, ChartAnswer, Facts, State, Trade } from '../src/types.ts';
import { grid, setupView, tradeView } from '../src/view.ts';

const T0 = 1798329600, none: Facts = { from: null, to: null, marks: [], segs: [], met: [] };        // 27 Dec 2026 00:00 UTC, a whole hour
const bars = (n: number, skip: [number, number][] = []): BarsAnswer => ({ ticker: 'CRYPTO:T', decimals: 2, t0: T0, step: 300, n, skip, o: Array.from({ length: n }, (_, i) => 100 + i), h: Array.from({ length: n }, (_, i) => 101 + i), l: Array.from({ length: n }, (_, i) => 99 + i), c: Array.from({ length: n }, (_, i) => 100.5 + i) });
const answer = (n: number, over: Partial<ChartAnswer> = {}): ChartAnswer => ({ ticker: 'CRYPTO:T', setup: 'merah_a', side: 'long', candle_t: T0 + (n - 1) * 300, from_t: T0, lines: [], levels: [], facts: none, panes: [
  { n: 1, name: 'EDGE Volatile · 1h', kind: 'dots', tf_s: 3600, now: '', decimals: 2, below: true, ref: null, t: [T0, T0 + 3600], v: [-3, -1], band: [-2, -2], hot: [1, 0], met: [[T0, T0 + 3600]] },
  { n: 3, name: 'EDGE Stochastic · 5m', kind: 'line', tf_s: 300, now: '', decimals: 0, below: true, ref: -50, t: [], v: Array.from({ length: n }, (_, i) => (i ? -i : 0)), band: null, hot: null, met: [[T0 + 51 * 300, T0 + n * 300]] }], ...over });

describe('the grid', () => {
  it('a candle nobody traded in keeps its place in time and is not drawn', () => {
    const g = grid(bars(5, [[2, 3]]), null); expect([...g.at]).toEqual([0, 1, 5, 6, 7]); expect(g.bars.t.length).toBe(8); expect([...g.bars.none]).toEqual([0, 0, 1, 1, 1, 0, 0, 0]); expect(g.bars.c[3]).toBe(101.5); expect(g.bars.t[5]).toBe(T0 + 1500); expect(g.closed).toBe(7);
  });
  it('the running candle comes after the closed ones', () => { const g = grid(bars(4), { t: T0 + 1200, o: 1, h: 3, l: .5, c: 2 }); expect(g.bars.c).toEqual([100.5, 101.5, 102.5, 103.5, 2]); expect(g.closed).toBe(3); expect(grid(bars(4), { t: T0 + 600, o: 1, h: 1, l: 1, c: 1 }).bars.t.length).toBe(4) });
});
describe('a condition\'s pane', () => {
  const g = grid(bars(60), { t: T0 + 60 * 300, o: 1, h: 1, l: 1, c: 1 }), V = setupView({ ticker: 'CRYPTO:T', setup: 'merah_a', name: 'Merah A', side: 'long', order: 'sequence', stage: 0, score: 0, signal: false, left_s: null, conditions: [], scores: [], plan: null }, 'T', 2, g, answer(60));
  it('an hour\'s reading stands over its own twelve candles, only once the hour closed', () => { const p = V.panes[0]; expect([p.at(0), p.at(11), p.at(12), p.at(23), p.at(24)]).toEqual([-3, -3, -1, -1, null]) });
  it('the strip is green where the condition holds by itself', () => { expect([0, 11, 12].map(i => V.panes[0].met!(i))).toEqual([true, true, false]); expect([50, 51, 59, 60].map(i => V.panes[1].met!(i))).toEqual([false, true, true, false]) });
  it('the running candle has no reading yet', () => { expect(V.panes[1].at(59)).toBe(-59); expect(V.panes[1].at(60)).toBeNull() });
  it('the legend names a pane as the table does, with the timeframe only where two would read the same', () => { const a = answer(60), of = (q: typeof a) => setupView({ ticker: 'x', setup: 'y', name: '', side: 'long', order: 'sequence', stage: 0, score: 0, signal: false, left_s: null, conditions: [], scores: [], plan: null }, 'T', 2, g, q).panes.map(p => p.short); a.panes[0].short = 'Volatile'; a.panes[1].short = 'EDGE Stochastic'; expect(of(a)).toEqual(['Volatile', 'EDGE Stochastic']); a.panes[0].short = 'EDGE Stochastic'; expect(of(a)).toEqual(['EDGE Stochastic 1h', 'EDGE Stochastic 5m']); expect(of(answer(60))).toEqual(['EDGE Volatile', 'EDGE Stochastic']) });
  it('a hole in the candles moves the readings with their time', () => { const h = grid(bars(5, [[2, 3]]), null), W = setupView({ ticker: 'x', setup: 'y', name: '', side: 'long', order: 'sequence', stage: 0, score: 0, signal: false, left_s: null, conditions: [], scores: [], plan: null }, 'T', 2, h, answer(5)); expect([0, 1, 2, 4, 5, 7].map(i => W.panes[1].at(i))).toEqual([0, -1, null, null, -2, -4]) });
});
const trade = (o: Partial<Trade> = {}): Trade => ({ id: 7, ticker: 'CRYPTO:T', setup: 'merah_a', version: 1, side: 'long', close: 110, dist_pct: 1, status: 'closed', skipped_for: null, signal_t: T0 + 9 * 300, gone: false, entry_t: T0 + 3000, entry: 110, stop: 108, target: 120, emergency: 106, until: T0 + 90000, size_usd: 1000, risk_usd: 20, leverage: 1, exit: 120, ended_t: T0 + 30 * 300, ended_by: 'target', result_pct: 8.9, result_r: 4.9, result_usd: 89,
  facts: { from: T0, to: T0 + 3000, marks: [{ n: 1, t: T0, pane: 1, v: -3 }, { n: 2, t: T0 + 1500, pane: null, v: 106 }, { n: 4, t: T0 + 2700, pane: null, v: 108, below: true }], segs: [{ n: 2, a: T0 + 300, b: T0 + 1500, v: 105 }], met: [{ name: 'Red dots 1h', t: T0 + 3600 }, { name: 'Engulfing 5m', t: T0 + 3000 }] }, ...o });
describe('the view of a trade', () => {
  const g = grid(bars(60), null);
  it('closed: the zone from the entry to its last candle, the end named, no emergency stop left', () => { const V = tradeView(trade(), 'T', 'Merah A', 2, g, answer(60)); expect(V.zone).toEqual({ e: 10, x: 29, p: 110, sl: 108, tp: 120 }); expect(V.levels.map(l => l.k)).toEqual(['en', 'sl', 'tp']); expect(V.marks[V.marks.length - 1]).toMatchObject({ i: 29, n: '×', text: 'Take profit', c: '--green' }); expect(V.marks[0]).toMatchObject({ i: 6, pane: 0 }); expect(V.marks[2].below).toBe(true) });
  it('open: up to now, the emergency stop drawn', () => { const V = tradeView(trade({ status: 'open', exit: null, ended_t: null, ended_by: null, target: null }), 'T', 'Merah A', 2, g, answer(60)); expect(V.levels.map(l => l.k)).toEqual(['en', 'sl', 'em']); expect(V.end).toBe(59) });
  it('skipped for its stop: where the stop would have been', () => { const V = tradeView(trade({ status: 'skipped', skipped_for: 'stop_too_far', dist_pct: 3, entry: null, entry_t: null, stop: null, target: null }), 'T', 'Merah A', 2, g, answer(60)); expect(V.zone).toBeNull(); expect(V.levels).toHaveLength(1); expect(V.levels[0].v).toBeCloseTo(106.7) });
});
describe('the words', () => {
  it('times are WIB', () => { expect(hhmm(T0)).toBe('07:00'); expect(stamp(T0 + 61200)).toBe('28 Dec 00:00'); expect(left(29400)).toBe('8h 10m'); expect(left(1440)).toBe('24m'); expect(left(null)).toBe('—') });
  it('dollars', () => { expect(usd(-30, 0)).toBe('−$30'); expect(usdSigned(7.04)).toBe('+$7.04'); expect(usdSigned(0)).toBe('$0.00'); expect(usd(-.001)).toBe('$0.00') });
  it('every reason a signal was skipped for has its words', () => { for (const k of ['signals_only', 'stop_too_far', 'already_open', 'max_open', 'day_loss', 'paused', 'late', 'not_watched'] as const) { const t = trade({ status: 'skipped', skipped_for: k }); expect(ended(t)).toMatch(/^(Skipped, |Signal only)/); expect(whyNot(k, t.dist_pct)).toMatch(/^Not bought: /) } });
  it('how near: a condition with a part done says so, and the figure is the next part\'s', () => { expect(howNear({ near: .3 })).toBe('Nearer than on 30% of the last 30 days'); expect(howNear({ near: .985, part: { done: 1, of: 2, next: .97 } })).toBe('1 of 2 so far, the next nearer than on 97% of the last 30 days') });
  it('a stop just over the limit does not read as the limit', () => { expect(whyNot('stop_too_far', 2.0047)).toContain('2.01%'); expect(whyNot('stop_too_far', 3)).toContain('3.00%') });
  it('a number is read as it was meant, or not at all', () => {
    for (const [t, v] of [['1000', 1000], ['10,000', 10000], ['10.000', 10000], ['$25,000', 25000], ['1,000,000', 1e6], ['1.000.000', 1e6], ['10,000.50', 10000.5], ['10.000,50', 10000.5], ['10 000', 10000], ['2500.5', 2500.5], ['2500,5', 2500.5]] as const) expect([t, typed(t, true)]).toEqual([t, v]);
    for (const [t, v] of [['0.5', .5], ['0,5', .5], ['1,125', 1.125], ['3', 3], ['.5', .5]] as const) expect([t, typed(t, false)]).toEqual([t, v]);
    for (const t of ['', 'abc', '1,00,000', '10,00.5', '1.2.3', '1e5', '--3']) expect([t, typed(t, true)]).toEqual([t, NaN]);
  });
  it('the size follows the risk, at most the leverage', () => { expect(leverageAt(2, 3, 1, 1.75)).toBeCloseTo(1.142857); expect(leverageAt(10, 3, 1, 1.75)).toBe(3) });
  it('the orders of a trade: bought, the two that wait, and how they end', () => {
    expect(ordersOf([trade()]).map(o => [o.order, o.status])).toEqual([['Emergency stop', 'Cancelled'], ['Take profit', 'Filled'], ['Buy', 'Filled']]);
    expect(ordersOf([trade({ ended_by: 'stop' })]).map(o => [o.order, o.status])).toEqual([['Close: 1h close under stop', 'Filled'], ['Emergency stop', 'Cancelled'], ['Take profit', 'Cancelled'], ['Buy', 'Filled']]);
    // a price that jumped over the stop filled it further off: the order says what the trade says (ERRORS M1880)
    const gap = ordersOf([trade({ side: 'short', close_tf: 'touch', entry: 100, stop: 103, target: 90, emergency: null, exit: 104.5, ended_by: 'stop' })]); expect(gap.find(o => o.order === 'Stop loss')!.price).toBe(104.5); expect(gap.find(o => o.order === 'Take profit')!.price).toBe(90);
    expect(ordersOf([trade({ status: 'open', ended_by: null })]).map(o => o.status)).toEqual(['Waiting', 'Waiting', 'Filled']); expect(ordersOf([trade({ status: 'entering' }), trade({ status: 'skipped', skipped_for: 'late' })]).map(o => o.status)).toEqual(['Sending']);
  });
  it('says that futures figures do not come, beside candles that do (ERRORS M1883)', () => { const t = { candle_t: 1798700100, stopped: false, live: true, error: null, symbol: 'ETH' }, late = { coins: ['ETH'], since: 1798699200 }, h = (o: object, futures_late: State['futures_late'] = null) => health({ reachable: true, tickers: [{ ...t, ...o }], futures_late } as State); expect(h({}).futures).toBe(false); expect(h({}, late)).toMatchObject({ ok: true, futures: true, late: expect.stringMatching(/^The futures figures of ETH came last \d\d:\d\d WIB\. The strategies/) }); expect(h({ live: false }, late).futures).toBe(false) });
  it('the health is that of the ticker whose candle is the oldest', () => { const t = (candle_t: number | null, stopped: boolean, o = {}) => ({ candle_t, stopped, live: true, error: null, symbol: 'T', ...o }), late = (reachable: boolean, o = {}) => health({ reachable, tickers: [t(300, false, o)] } as State).late; expect(health({ reachable: true, tickers: [t(300, false), t(600, false)] } as State)).toEqual({ ok: true, candle: 300, late: '', futures: false }); expect(late(false)).toContain('does not answer'); expect(late(true, { live: false })).toContain('live candles of T'); expect(late(true, { error: 'x cannot be computed' })).toBe('T: x cannot be computed'); expect(health({ reachable: true, tickers: [t(300, true), t(600, false)] } as State).ok).toBe(false); expect(health({ reachable: true, tickers: [t(null, false)] } as State)).toEqual({ ok: false, candle: null, late: '', futures: false }) });
});
