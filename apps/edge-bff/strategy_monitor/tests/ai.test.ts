/* The AI Trader tab's own arithmetic (src/ai.ts). Every other figure is the engine's. */
import { describe, expect, it } from 'vitest';
import { away, drop, isSession, nearStep, nice, px, spark, wib } from '../src/ai.ts';
import { at, btcOf, curves, held, stack, versus, type Price } from '../src/ai-curve.ts';
import { dateOf, daysOf, moment, often } from '../src/ai-panel.ts';
import type { AiDecision, AiOne, AiState } from '../src/ai-types.ts';
import { add, aiView, shownDecision, shownTrade } from '../src/ai-view.ts';
import SAID from './look/ai_state.json';
const S = SAID as unknown as AiState, T = S.traders[0];

const H = 3600, DAY = 86400, btc = (n: number, f: (i: number) => number): Price[] => Array.from({ length: n }, (_, i) => [S.now - (n - 1 - i) * H, f(i)]), ai = (trader: string, hours: number, value: number): AiOne => ({ ...T, trader, value, began: [S.now - hours * H, null], points: Array.from({ length: hours }, (_, i) => [S.now - (hours - i) * H, i ? value : 10000, null]) });
describe('the curves', () => {
  const P = btc(400, i => 50000 + 100 * i), one = ai('claude-1', 72, 10500), two = ai('claude-2', 30, 10100);
  it('BTC runs through the whole week, and an AI leaves its line where it began', () => {
    const [b, a] = curves([one], one, P, S.now, 7 * DAY); expect([b.who, a.who!.trader]).toEqual([null, 'claude-1']); expect(b.t[0]).toBe(S.now - 7 * DAY); expect(b.t.at(-1)).toBe(S.now); expect(a.from).toEqual({ t: S.now - 72 * H, y: 10000 });
    expect(b.y[b.t.indexOf(a.from!.t)]).toBeCloseTo(10000, 6); expect(a.y.at(-1)).toBe(10500); expect(b.y.at(-1)).toBeCloseTo(held(one, P, S.now)!, 6);
  });
  it('one that began later leaves it later, and stands above it when it did better than BTC since then', () => {
    const [b, , c] = curves([one, two], one, P, S.now, 7 * DAY); expect(b.y[b.t.indexOf(c.from!.t)]).toBeCloseTo(c.from!.y, 6); expect(c.from!.y).toBeGreaterThan(10000); expect(c.y.at(-1)! > b.y.at(-1)!).toBe(versus(two, P, S.now)! > 0);
    expect(versus(two, P, S.now)).toBeCloseTo(100 * (c.y.at(-1)! / b.y.at(-1)! - 1), 6); const own = curves([one, two], two, P, S.now, 7 * DAY)[2]; expect([own.from!.y, own.y.at(-1)]).toEqual([10000, 10100]);
  });
  it('a day of an account older than a day begins at the edge with what it had then', () => { const [b, a] = curves([one], one, P, S.now, DAY); expect([b.t[0], a.t[0], a.from]).toEqual([S.now - DAY, S.now - DAY, null]) });
  it('an account older than its points and than BTC\'s candles is measured from the day it began', () => {
    const old: AiOne = { ...one, value: 18000, began: [S.now - 100 * DAY, 50000], points: [[S.now - 72 * H, 15000, 80000]] }, Q = btc(200, i => 80000 + i * 100.5); expect(held(old, Q, S.now)).toBeCloseTo(10000 * Q.at(-1)![1] / 50000, 6); expect(versus(old, Q, S.now)).toBeCloseTo(100 * (18000 / (Q.at(-1)![1] / 5) - 1), 6);
    const [b, a] = curves([old], old, Q, S.now, DAY); expect(b.y.at(-1)).toBeCloseTo(held(old, Q, S.now)!, 6); expect(a.y.at(-1)).toBe(18000); expect(a.from).toBeNull(); expect(curves([old], old, Q, S.now, 0)[1].from).toBeNull();
  });
  it('an AI is measured from BTC at the moment it began, not at the full hour before it', () => { const n: AiOne = { ...one, value: 10000, began: [S.now - 30 * 60, 60000] }, Q = btc(50, () => 59400); Q.push([S.now, 60030]); expect(versus(n, Q, S.now)).toBeCloseTo(-.05, 2) });
  it('all of it begins a week before the first AI', () => expect(curves([two, one], two, P, S.now, 0)[0].t[0]).toBe(S.now - 72 * H - 7 * DAY));
  it('without BTC the accounts stand alone', () => { const c = curves([one, two], one, [], S.now, 7 * DAY); expect(c.map(x => x.who?.trader)).toEqual(['claude-1', 'claude-2']); expect(c[1].y.at(-1)).toBe(10100); expect([held(one, [], S.now), versus(one, [], S.now)]).toEqual([null, null]) });
  it('BTC from its candles, with the ones nobody traded in left out, or from the accounts\' own notes', () => {
    const bars = { ticker: 'x', decimals: 2, t0: S.now - 5 * H, step: H, n: 3, skip: [[2, 1]] as [number, number][], o: [1, 2, 3], h: [1, 2, 3], l: [1, 2, 3], c: [1, 2, 3] };
    expect(btcOf(bars, [], 4, S.now)).toEqual([[S.now - 4 * H, 1], [S.now - 3 * H, 2], [S.now - H, 3], [S.now, 4]]); expect(btcOf(null, [T], null, S.now).length).toBeGreaterThan(20); expect(at([[5, 1], [9, 2]], 8)).toBe(1); expect(at([[5, 1], [9, 2]], 2)).toBe(1);
  });
  it('labels stand beside their lines, none over another and none outside', () => {
    expect(stack([0, 100, 200], [18, 36, 18], 0, 400)).toEqual([0, 100, 200]); const h = [18, 36, 54, 18], t = stack([90, 91, 92, 93], h, 0, 160); t.forEach((y, i) => { expect(y).toBeGreaterThanOrEqual(i ? t[i - 1] + h[i - 1] + 8 : -1e-9); expect(y + h[i]).toBeLessThanOrEqual(160) });
  });
});
describe('the chart of a decision', () => {
  const n = 600, bars = { ticker: 'CRYPTO:X', decimals: 2, t0: S.now - S.now % 300 - n * 300, step: 300, n, skip: [], o: Array(n).fill(10), h: Array(n).fill(11), l: Array(n).fill(9), c: Array(n).fill(10) };
  const x = { ...T.closed[0], trade_id: 1, decision_id: 7, ticker: 'CRYPTO:X', side: 'short' as const, status: 'closed' as const, entry: 10, first_stop: 11, stop: 10.5, target: 8, exit: 8, ended_by: 'target' as const, result_usd: 50, created_at: S.now - 40_000, entry_at: bars.t0 + 450 * 300, ended_at: bars.t0 + 500 * 300 };
  const d = (o: Partial<AiDecision>): AiDecision => ({ ...T.decisions[0], decision_id: 7, action: 'open', ticker: 'CRYPTO:X', coin: 'CRYPTO:X', side: 'short', price: 10, stop: 11, target: 8, at: S.now - 40_000, done: true, trade: null, ...o }), who = { ...T, open: [], closed: [x] };
  it('a trade: entry, stop and target from its first candle on, and where it ended', () => {
    const v = aiView(shownDecision(d({}), who, S.now)!, bars, 1)!; expect(v.levels.map(l => [l.lab, l.v, l.from])).toEqual([['Entry', 10, 450], ['SL', 10.5, 450], ['TP', 8, 450]]); expect(v.marks[0]).toMatchObject({ i: 499, text: 'Take profit' }); expect(v.home[0]).toBe(380); expect(v.zone!.e).toBe(450);
  });
  it('a newer candle goes to the end, one that is there already does not, and a hole before it stays a hole', () => { const f = (t: number) => ({ t, o: 1, h: 2, l: .5, c: 1.5 }), end = bars.t0 + n * 300; expect(add(bars, f(end - 300))).toBe(bars); const one = add(bars, f(end)); expect([one.n, one.c.at(-1), one.skip]).toEqual([n + 1, 1.5, []]); const two = add(one, f(end + 900)); expect([two.n, two.skip]).toEqual([n + 2, [[n + 1, 2]]]); expect(add(two, f(end + 900))).toBe(two) });
  it('waiting shows the candles alone, and one about no coin shows none', () => { const s = shownDecision(d({ action: 'wait', ticker: null, side: null }), who, S.now)!; expect([s.trade, aiView(s, bars, 3)!.levels]).toEqual([null, []]); expect(shownDecision(d({ action: 'wait', coin: null }), who, S.now)).toBeNull() });
  it('a decision no trade came of says so, a fresh one that it is not in yet', () => { const o = (y: Partial<AiDecision>) => shownDecision(d({ decision_id: 9, ...y }), who, S.now)!.trade!.opened; expect([o({}), o({ done: false }), o({ at: S.now - 60 }), o({ at: S.now - 60, done: false }), o({ at: S.now - 60, trade: 'not_entered' }), o({ trade: 'closed' })]).toEqual(['no', 'no', 'soon', 'no', 'no', 'yes']) });
  it('closing shows the trade that was closed', () => expect(shownDecision(d({ decision_id: 8, action: 'close', at: x.ended_at! - 100 }), who, S.now)!.trade!.entry).toBe(10));
  it('a trade that goes in at the next candle stands at the price of its decision, never at its stop', () => {
    const soon = { ...x, status: 'entering' as const, entry: null, entry_at: null, ended_at: null, exit: null, ended_by: null, price: null, created_at: S.now - 60 }, at_ = (s: ReturnType<typeof shownTrade>) => aiView(s, bars, 1)!.levels.map(l => [l.lab, l.v]);
    expect(at_(shownDecision(d({ at: S.now - 60 }), { ...who, open: [soon], closed: [] }, S.now)!)).toEqual([['Price then', 10], ['SL', 10.5], ['TP', 8]]); expect(at_(shownTrade(soon))).toEqual([['SL', 10.5], ['TP', 8]]);
  });
  it('candles that are not held any more', () => expect(aiView(shownTrade({ ...x, entry_at: bars.t0 - 300 }), bars, 1)).toBeNull());
});
describe('a planned call', () => {
  it('the clock in Jakarta', () => { expect(moment('07:00', '2026-12-29')).toBe(Date.UTC(2026, 11, 29) / 1000); expect([moment('', '2026-12-29'), moment('07:00', '')]).toEqual([null, null]); expect(dateOf(Date.UTC(2026, 11, 28, 18) / 1000)).toBe('2026-12-29') });
  it('how often, in words', () => { const due = Date.UTC(2026, 11, 29) / 1000; expect([null, [1, 2, 3, 4, 5, 6, 7], daysOf('weekdays')!, [1, 3]].map(days => often({ days, due }))).toEqual(['Once, 29 Dec', 'Every day', 'Weekdays', 'Mon, Wed']) });
});
describe('words and figures', () => {
  it('the deepest fall from a high', () => { expect(drop([100, 120, 90, 130, 117])).toBeCloseTo(-25, 9); expect(drop([1, 2, 3])).toBe(0) });
  it('a price as its size needs it', () => expect([48512.374, 69.8123, .003243, .00000379, 0, null].map(px)).toEqual(['48,512.37', '69.812', '0.003243', '0.000003790', '0.000', '—']));
  it('how far a condition is', () => { expect(away(98, 100)).toBeCloseTo(2, 9); expect(away(null, 100)).toBeNull(); expect(away(5, 0)).toBeNull() });
  it('the small line fills its box, and a flat or a missing day breaks nothing', () => { expect(spark([1, 3, 2])).toBe('0.0,24.0 32.0,2.0 64.0,13.0'); expect(spark([5, 5])).toBe('0.0,13.0 64.0,13.0'); expect(spark([5])).toBe('') });
  it('nearness in the steps of the Setups', () => expect([[true, null], [false, .5], [false, 1.5], [false, 4], [false, 8], [false, 30], [false, null]].map(([met, far]) => nearStep({ met: met as boolean }, far as number | null))).toEqual(['h5', 'h4', 'h3', 'h2', 'h1', 'h0', 'h0']));
  it('a moment of the engine in the page\'s clock', () => expect([wib('rang at the 1h close of 30 Dec 18:00 UTC: x', Date.UTC(2026, 11, 31) / 1000), wib('31 Dec 23:30 UTC', Date.UTC(2027, 0, 1) / 1000), wib('5 minutes', 0)]).toEqual(['rang at the 1h close of 31 Dec 01:00 WIB: x', '1 Jan 06:30 WIB', '5 minutes']));
  it('names, and only the AI\'s own sessions are linked', () => { expect(nice('claude-1')).toBe('Claude 1'); expect([isSession('https://claude.ai/code/session_1'), isSession('http://claude.ai/x'), isSession('https://claude.ai.evil.com/x'), isSession('javascript:alert(1)'), isSession(null)]).toEqual([true, false, false, false, false]) });
});
