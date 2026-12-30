/* The AI Trader tab's own arithmetic (src/ai.ts). Every other figure is the engine's. */
import { describe, expect, it } from 'vitest';
import { drop, isSession, nice, px, spark, wib } from '../src/ai.ts';
import { ideaText, strategyText, tradeText } from '../src/ai-copy.ts';
import { byRule, called, plain } from '../src/ai-words.ts';
import { at, btcOf, curves, held, stack, versus, type Price } from '../src/ai-curve.ts';
import { dateOf, daysOf, moment, often } from '../src/ai-panel.ts';
import { byTheme, choices, rules, winRate } from '../src/ai-theme.ts';
import type { AiDecision, AiMeasure, AiOne, AiState } from '../src/ai-types.ts';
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
  it('waiting shows the candles alone, and one about no coin shows none', () => { const s = shownDecision(d({ action: 'handoff', ticker: null, side: null }), who, S.now)!; expect([s.trade, aiView(s, bars, 3)!.levels]).toEqual([null, []]); expect(shownDecision(d({ action: 'wait', coin: null }), who, S.now)).toBeNull() });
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
  const m = (name: string, o: Partial<AiMeasure>): AiMeasure => ({ name, kind: 'figure', unit: '', below_zero: false, timeframe: null, compare: 'value', op: 'above', level: 0, value: null, ...o }), said = (is: AiMeasure | null, coin: string | null = null) => { const p = plain({ words: 'the words', now: 'p5', coin, is }); return `${p.what} | ${p.now}` };
  it('a condition as a person reads it, with its unit, and what it reads now', () => expect([
    m('Price', { kind: 'price', op: 'crosses_below', level: 47676, value: 48651.3 }), m('Price', { kind: 'price', op: 'crosses_above', level: 3.712e-6, value: null }), m('EMA 20', { kind: 'line', unit: '%', op: 'crosses_above', value: -.0514583 }), m('EMA 20', { kind: 'line', unit: '%', level: 2, value: .0751 }),
    m('Running funding rate', { unit: '% a year', op: 'below', level: 4, value: 5.50676 }), m('Open interest, change over 12 candles', { unit: '%', level: 1, value: 1.76633 }), m('Net taker flow', { unit: 'USDT', op: 'below', level: -5e6, value: -12_345_678 }), m('Long/short ratio, distance from its 30-day mean', { unit: 'standard deviations', op: 'below', level: -.5, value: -.957 }), m('Average entry of the shorts of 3 days', { kind: 'line', unit: '%', op: 'crosses_above', value: -2.55305 }), m('Williams %R 14', { level: -25, value: -68.006 }),
    m('Open interest', { compare: 'percentile', level: 70, value: 83.4 }), m('Longs liquidated', { compare: 'percentile', op: 'below', level: 3, below_zero: true, value: 37 }), m('Taker buy minus sell', { compare: 'sd', op: 'below', level: -1, value: -.31 }), m('RSI 14', { compare: 'average', op: 'crosses_above', level: null, value: 3.2 }), m('CVD, futures', { kind: 'running', unit: 'coins', level: 100, value: 1234.5 }),
    m('Unusually many longs at a loss', { kind: 'flag', level: .5, value: 1 }), m('Unusually many longs at a loss', { kind: 'flag', op: 'below', level: .5, value: 0 })].map(q => said(q))).toEqual([
    'Price crosses below 47,676 | 48,651', 'Price crosses above 0.00000371 | Not read yet', 'Price crosses above EMA 20 | −0.05%', 'Price above +2% from EMA 20 | +0.08%',
    'Funding below 4% a year | 5.51%', 'Open interest, change over 12 candles above 1% | 1.77%', 'Net taker flow below −5M USDT | −12.35M USDT', 'Long/Short Z-Score below −0.5 SD | −0.957 SD', 'Price crosses above average entry of the shorts of 3 days | −2.55%', 'Williams %R 14 above −25 | −68.01',
    'Open interest above its percentile 70 | p83', 'Longs liquidated among its largest 3% | p37', 'Taker buy minus sell below −1 SD from its average | −0.3 SD', 'RSI 14 crosses above its average | +3.2 from it', 'CVD, futures over 20 candles above 100 coins | 1,235 coins',
    'Unusually many longs at a loss | Yes', 'Unusually many longs at a loss: no | No']));
  it('of another coin and a longer timeframe it says so; what the catalog does not know keeps the engine\'s words', () => expect([said(m('EMA 20', { kind: 'line', timeframe: '4h', op: 'below', value: 1.5 }), 'CRYPTO:BTC'), said(null)]).toEqual(['Price below EMA 20, BTC 4h | +1.5%', 'the words | p5']));
  it('an entry of EDGE is read condition by condition, a step before them as one, and the line its stop stands at; an AI\'s own words are not touched', () => {
    const s = 'EDGE went in by itself: every condition of second_push v2 was true at the 1h close of 30 Dec 01:00 WIB. Price: crosses below Price, low, the lowest of 24 candles, 1 candle before (2.2934 beside 2.4465); Relative Volume: above 2 (11.683)';
    expect(byRule(s + '.')).toEqual({ timeframe: '1h', at: '30 Dec 01:00 WIB', held: ['Price: crosses below Price, low, the lowest of 24 candles, 1 candle before (2.2934 beside 2.4465)', 'Relative Volume: above 2 (11.683)'] });
    expect(byRule(s + '; first, on one of the 6 candles before: RSI: above 50; MACD: below 0; and before that first, on one of the 12 candles before: Liquidations: above 0.5. The stop stands at Swing low on 1h, 2.1.')!.held.slice(2)).toEqual(['First, on one of the 6 candles before: RSI: above 50; MACD: below 0', 'Before that first, on one of the 12 candles before: Liquidations: above 0.5', 'The stop stands at Swing low on 1h, 2.1']);
    expect(byRule('LIT tutup di atas EMA 20; stop 2 ATR.')).toBeNull();
  });
  it('a trade is copied with why it was made and the version of the strategy it went in by', () => {
    const x = { ...T.closed[0], entry: 2.3285, entry_at: S.now, exit: 2.1406, ended_at: S.now, status: 'closed' as const, side: 'short' as const, ticker: 'CRYPTO:LIT', stop: 2.4459, target: 2.1406, result_usd: 450.55, result_r: 1.5, why: { opened: 'Rentang jebol.', confirmed_by: [], closed: null } }, s = { ...T.strategies[0], name: 'sempit', version: 2, rules: 'Aturan versi 2.' };
    const a = tradeText('Claude 1', x, s, t => t); expect(a).toMatch(/^Short LIT\nBy Claude 1/); expect(a).toMatch(/In at 2\.3285 on .* WIB, stop 2\.4459, target 2\.1406\. Out at 2\.1406 on .* WIB: \+\$450\.55, \+1\.50R\./); expect(a).toContain('WHY IT WENT IN\nRentang jebol.'); expect(a).toContain('THE STRATEGY IT WENT IN BY: sempit, version 2\nAturan versi 2.');
    expect(tradeText('Claude 1', { ...x, status: 'entering', entry: null, enter_at: 2.5, why: null }, null, t => t)).toContain('Waits for 2.5, stop');
  });
  it('a strategy is copied with its rules, its reason and the tests it stands on; an idea with what came out', () => {
    const e = { experiment_id: 5, hypothesis: 'Short terjebak.', tickers: ['CRYPTO:BTC', 'CRYPTO:ETH'], timeframe: '1h', verdict: 'unclear' as const, trades: 81, win_rate_pct: 44.4, average_net_pct: .381, note: 'Paruh 1 rugi.', at: 0 }, s = { name: 'x', version: 2, status: 'active' as const, launched: true, side: 'long' as const, coins: ['CRYPTO:BTC'], timeframe: '1h', rules: 'Masuk bila A.\nKeluar bila B.', reason: 'Lebih baik dari v1.', experiments: [5], at: S.now };
    const a = strategyText('Claude 1', 'Short terjebak', s, [e, { ...e, experiment_id: 6, hypothesis: 'Lain.' }]); expect(a).toContain('Trading strategy: Short terjebak\nBy Claude 1'); expect(a).toContain('RULES\nMasuk bila A.\nKeluar bila B.'); expect(a).toContain('Lebih baik dari v1.'); expect(a).toContain('81 trades, 44% won, +0.38% a trade after costs'); expect(a).not.toContain('Lain.');
    expect(ideaText('Claude 1', e)).toContain('Tested on: BTC, ETH, 1h candles.\nWhat came out: Paruh 1 rugi.'); expect(ideaText('Claude 1', { ...e, verdict: null, trades: null, note: null })).toContain('the test has not ended yet'); expect(ideaText('Claude 1', { ...e, verdict: 'supported', holds: 3, pairs: 33 })).toContain('Result: it held up on some coin (it passed on 3 of the 33 pairs of a rule and a coin that were tried). 81 trades');
    const own = strategyText('Claude 1', 'Short terjebak', { ...s, own: [{ experiment_id: 5, rule: 'B', trades: 22, win_rate_pct: 50, average_net_pct: 1.284 }] }, [e]); expect(own).toContain('The rule it uses, "B": 22 trades, 50% won, +1.28% a trade after costs.'); expect(own).not.toContain('81 trades');
  });
  it('an AI\'s names without their underscores, a coin and an indicator in capitals', () => expect(['btc_eth_rebut_ema_1h', 'btc_turun_lewat_sma50_4h', 'long_crush'].map(n => called(n, ['BTC', 'ETH']))).toEqual(['BTC ETH rebut EMA 1h', 'BTC turun lewat SMA 50 4h', 'Long crush']));
  it('the deepest fall from a high', () => { expect(drop([100, 120, 90, 130, 117])).toBeCloseTo(-25, 9); expect(drop([1, 2, 3])).toBe(0) });
  it('a price as its size needs it', () => expect([48512.374, 69.8123, .003243, .00000379, 0, null].map(px)).toEqual(['48,512.37', '69.812', '0.003243', '0.000003790', '0.000', '—']));
  it('the small line fills its box, and a flat or a missing day breaks nothing', () => { expect(spark([1, 3, 2])).toBe('0.0,24.0 32.0,2.0 64.0,13.0'); expect(spark([5, 5])).toBe('0.0,13.0 64.0,13.0'); expect(spark([5])).toBe('') });
  it('a moment of the engine in the page\'s clock', () => expect([wib('rang at the 1h close of 30 Dec 18:00 UTC: x', Date.UTC(2026, 11, 31) / 1000), wib('31 Dec 23:30 UTC', Date.UTC(2027, 0, 1) / 1000), wib('5 minutes', 0)]).toEqual(['rang at the 1h close of 31 Dec 01:00 WIB: x', '1 Jan 06:30 WIB', '5 minutes']));
  it('names, and only the AI\'s own sessions are linked', () => { expect(nice('claude-1')).toBe('Claude 1'); expect([isSession('https://claude.ai/code/session_1'), isSession('http://claude.ai/x'), isSession('https://claude.ai.evil.com/x'), isSession('javascript:alert(1)'), isSession(null)]).toEqual([true, false, false, false, false]) });
});

describe('the themes', () => {
  const rec = (trades: number, won: number, average_r: number | null, usd: number) => ({ trades, won, average_r, usd, profit_factor: null }), who = (trader: string, sub_agents: boolean, ...themes: AiOne['themes']): AiOne => ({ ...T, trader, sub_agents, themes }), th = (name: string, r = rec(0, 0, null, 0), end: number | null = null) => ({ name, words: name + ' in words', at: 1, end, record: r });
  const all = [who('claude-1', false, th('Free', rec(1, 1, 2, 20)), th('Momentum', rec(3, 0, -1, -30), 5)), who('claude-6', true, th('Momentum', rec(1, 1, 3, 30))), who('claude-7', true, th('New'))];
  it('a theme on the board is what every AI made under it, now and before, each trade counted once', () => { const [a, b, c] = byTheme(all); expect([a.name, a.trades, a.usd, a.average_r]).toEqual(['Free', 1, 20, 2]); expect([b.name, b.trades, b.won, b.usd, b.average_r]).toEqual(['Momentum', 4, 1, 0, 0]); expect(c.name).toBe('New'); expect(c.average_r).toBe(null) });
  it('who has it now stands beside it, not who had it once', () => { const b = byTheme(all).find(r => r.name === 'Momentum')!; expect([b.alone.length, b.helped.map(t => t.trader)]).toEqual([0, ['claude-6']]) });
  it('a new theme is chosen from every one there was, with who has it', () => { expect(choices([{ name: 'Free', words: '' }, { name: 'Momentum', words: '' }, { name: 'Old', words: '' }], all, all[0], nice).map(c => c.who)).toEqual(['Its theme now', 'Claude 6', 'Nobody has it now']) });
  it('what no theme changes comes from the limits of the account', () => { expect(rules({ ...T.limits, risk_pct: .5, least_leverage: 1, max_leverage: 25, hold_hours: 48 })).toEqual(['At most 0.5% at risk in a trade', 'A stop on every trade', 'Each position at least 1x the balance, where that risk allows it', 'All positions at most 25x the balance', 'Closed after 48 hours at the latest', 'A reason and a handover for every call']); expect(winRate({ trades: 0, won: 0 })).toBe('—') });
});
