/* The AI Trader tab's own arithmetic (src/ai.ts). Every other figure is the engine's. */
import { noMoney, quiet } from '../src/ai-money.ts';
import { describe, expect, it } from 'vitest';
import { drop, isSession, nice, px, spark, wib } from '../src/ai.ts';
import { ideaText, launchedOn, strategyText, tradeText } from '../src/ai-copy.ts';
import { askedOf, passedOn, statsOf, strategyFits, testFits, tradesOf, wholeOf, type Cell } from '../src/ai-stats.ts';
import { byRule, called, plain } from '../src/ai-words.ts';
import { at, btcOf, curves, drawn, held, stack, versus, type Price } from '../src/ai-curve.ts';
import { dateOf, daysOf, moment, often } from '../src/ai-panel.ts';
import { byTheme, choices, rules, winRate } from '../src/ai-theme.ts';
import type { AiDecision, AiMeasure, AiOne, AiState, AiStrategy, AiTest } from '../src/ai-types.ts';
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
describe('whose lines are drawn', () => {
  const run = ai('claude-2', 72, 10900), rest = (trader: string, open: AiOne['open'] = []): AiOne => ({ ...ai(trader, 96, 9000), paused: true, open }), who = (v: readonly AiOne[], w = 'all') => drawn(v, w).map(t => t.trader).join(), p = { ...T.closed[0], status: 'open' as const, enter_at: null };
  const active = { ...run, paused: false }, other = { ...ai('claude-3', 60, 10000), paused: false };
  it('those that run; nobody paused: everybody, in their order', () => { expect(who([rest('claude-1'), active, rest('claude-9'), other])).toBe('claude-2,claude-3'); expect(who([active, other])).toBe('claude-2,claude-3') });
  it('a paused one while its position runs, not for an order that waits', () => { expect(who([rest('claude-1', [p]), active])).toBe('claude-1,claude-2'); expect(who([rest('claude-1', [{ ...p, status: 'entering', enter_at: 5 }]), active])).toBe('claude-2') });
  it('a paused one that is chosen; all of them paused: all', () => { expect(who([rest('claude-1'), active], 'claude-1')).toBe('claude-1,claude-2'); expect(who([rest('claude-1'), rest('claude-9', [p])])).toBe('claude-1,claude-9'); expect(who([])).toBe('') });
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
    expect(byRule(s.replace('30 Dec 01:00 WIB', '29 Dec 18:00 UTC = 30 Dec 01:00 WIB'))!.at).toBe('30 Dec 01:00 WIB');
    expect(byRule('LIT tutup di atas EMA 20; stop 2 ATR.')).toBeNull();
  });
  it('no result is told in dollars, and what the market did stays (the user 2026-12-31)', () => {
    for (const [was, now] of [['the stop was reached, -$295.65 (-1.00 R)', 'the stop was reached, -1.00 R'], ['kena stop, -1,00R (-$295,65). Arahnya salah', 'kena stop, -1,00R. Arahnya salah'], ['target, +$221.70, +0.75R dalam 9 jam', 'target, +0.75R dalam 9 jam'], ['sekarang 2,2 (+0,96R, +$289), stop 2,4', 'sekarang 2,2 (+0,96R), stop 2,4'],
      ['+1,29R ($32,19 karena risikonya hanya $25)', '+1,29R (karena risikonya hanya •••)'], ['Saldo $9.870,97, dengan posisi', 'Saldo •••, dengan posisi'], ['Paling banyak rugi sekitar $25.', 'Paling banyak rugi sekitar •••.'], ['nilai posisi sekitar $390).', 'nilai posisi sekitar •••).']]) expect(noMoney(was!)).toBe(now);
    for (const market of ['long terjebak ekstrem ($613 juta rugi)', 'long yang rugi hanya $94 ribu', 'posisi 3 hari rugi $3,8 juta', 'BTC $371 di atas low', 'likuidasi short 15:35 hanya $10.739', 'longs lost $4.1M', '1,2R, $52 juta ditampung']) expect(noMoney(market)).toBe(market);
    expect(quiet({ a: [{ b: '+$74.53 (+0.25 R)', n: 1, z: null }] })).toEqual({ a: [{ b: '+0.25 R', n: 1, z: null }] });
  });
  it('a trade is copied with why it was made and the version of the strategy it went in by', () => {
    const x = { ...T.closed[0], entry: 2.3285, entry_at: S.now, exit: 2.1406, ended_at: S.now, status: 'closed' as const, side: 'short' as const, ticker: 'CRYPTO:LIT', stop: 2.4459, target: 2.1406, quantity: 1000, result_usd: 465.7, result_r: 1.5, why: { opened: 'Rentang jebol.', confirmed_by: [], closed: null } }, s = { ...T.strategies[0], name: 'sempit', version: 2, rules: 'Aturan versi 2.' };
    const a = tradeText('Claude 1', x, s, t => t); expect(a).toMatch(/^Short LIT\nBy Claude 1/); expect(a).toMatch(/In at 2\.3285 on .* WIB, stop 2\.4459, target 2\.1406\. Out at 2\.1406 on .* WIB: \+20\.00%, \+1\.50R\./); expect(a).not.toContain('$'); expect(a).toContain('WHY IT WENT IN\nRentang jebol.'); expect(a).toContain('THE STRATEGY IT WENT IN BY: sempit, version 2\nAturan versi 2.');
    expect(tradeText('Claude 1', { ...x, status: 'entering', entry: null, enter_at: 2.5, why: null }, null, t => t)).toContain('Waits for 2.5, stop');
  });
  it('a strategy is copied with its rules, its reason and the tests it stands on; an idea with what came out', () => {
    const e = { experiment_id: 5, hypothesis: 'Short terjebak.', tickers: ['CRYPTO:BTC', 'CRYPTO:ETH'], timeframe: '1h', verdict: 'unclear' as const, trades: 81, win_rate_pct: 44.4, average_net_pct: .381, note: 'Paruh 1 rugi.', at: 0 }, s = { name: 'x', version: 2, status: 'active' as const, launched: true, side: 'long' as const, coins: ['CRYPTO:BTC'], timeframe: '1h', rules: 'Masuk bila A.\nKeluar bila B.', reason: 'Lebih baik dari v1.', experiments: [5], at: S.now };
    const a = strategyText('Claude 1', 'Short terjebak', s, [e, { ...e, experiment_id: 6, hypothesis: 'Lain.' }]); expect(a).toContain('Trading strategy: Short terjebak\nBy Claude 1'); expect(a).toContain('RULES\nMasuk bila A.\nKeluar bila B.'); expect(a).toContain('Lebih baik dari v1.'); expect(a).toContain('81 trades, 44% won, +0.38% a trade after costs'); expect(a).not.toContain('Lain.');
    expect(ideaText('Claude 1', e)).toContain('Tested on: BTC, ETH, 1h candles.\nWhat came out: Paruh 1 rugi.'); expect(ideaText('Claude 1', { ...e, verdict: null, trades: null, note: null })).toContain('the test has not ended yet'); expect(ideaText('Claude 1', { ...e, verdict: 'supported', holds: 3, pairs: 33 })).toContain('Result: it held up on some coin (it passed on 3 of the 33 pairs of a rule and a coin that were tried). 81 trades');
    const own = strategyText('Claude 1', 'Short terjebak', { ...s, own: [{ experiment_id: 5, rule: 'B', trades: 22, win_rate_pct: 50, average_net_pct: 1.284 }] }, [e]); expect(own).toContain('The rule it uses, "B": 22 trades, 50% won, +1.28% a trade after costs.'); expect(own).not.toContain('81 trades');
  });
  it('on which coins a strategy is launched, and on which its signals are only written down', () => {
    const s = { ...T.strategies[0], status: 'active' as const, launched: true, coins: ['CRYPTO:BTC', 'CRYPTO:ETH', 'CRYPTO:RAY'], launched_on: ['CRYPTO:BTC'] }, every = [...s.coins, 'CRYPTO:LIT'];
    expect(launchedOn(s, every)).toEqual({ on: 'BTC', not: 'ETH, RAY', off: 2 }); expect(launchedOn({ ...s, coins: null }, every)!.not).toBe('ETH, RAY, LIT'); expect(launchedOn({ ...s, launched_on: null }, every)).toBeNull(); /* held back on every coin: launched all the same, and it says where not */ expect(launchedOn({ ...s, coins: ['CRYPTO:BTC'], launched_on: [] }, every)).toEqual({ on: 'no coin now', not: 'BTC', off: 1 }); expect(launchedOn({ ...s, launched: false }, every)).toBeNull();
    expect(strategyText('Claude 1', 'x', s, [])).toContain('launched on BTC, written'); expect(strategyText('Claude 1', 'x', { ...s, launched_on: null }, [])).toContain('launched, written'); expect(strategyText('Claude 1', 'x', { ...s, launched_on: [] }, [])).toContain('launched on no coin now, written');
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
  it('a theme on the board is what every AI made under it, now and before, each trade counted once', () => { const [a, b, c] = byTheme(all); expect([a.name, a.trades, a.pct, a.average_r]).toEqual(['Free', 1, .2, 2]); expect([b.name, b.trades, b.won, b.pct, b.average_r]).toEqual(['Momentum', 4, 1, 0, 0]); expect(c.name).toBe('New'); expect(c.average_r).toBe(null) });
  it('who has it now stands beside it, not who had it once', () => { const b = byTheme(all).find(r => r.name === 'Momentum')!; expect([b.alone.length, b.helped.map(t => t.trader)]).toEqual([0, ['claude-6']]) });
  it('a new theme is chosen from every one there was, with who has it', () => { expect(choices([{ name: 'Free', words: '' }, { name: 'Momentum', words: '' }, { name: 'Old', words: '' }], all, all[0], nice).map(c => c.who)).toEqual(['Its theme now', 'Claude 6', 'Nobody has it now']) });
  it('what no theme changes comes from the limits of the account', () => { expect(rules({ ...T.limits, risk_pct: .5, least_leverage: 1, max_leverage: 25, hold_hours: 48 })).toEqual(['At most 0.5% at risk in a trade', 'A stop on every trade', 'Each position at least 1x the balance, where that risk allows it', 'All positions at most 25x the balance', 'Closed after 48 hours at the latest', 'A reason and a handover for every call']); expect(winRate({ trades: 0, won: 0 })).toBe('—') });
});

describe('the statistics of the tests', () => {
  const c = (...v: unknown[]) => v as unknown as Cell, e = { experiment_id: 82, hypothesis: 'Momentum.', tickers: ['CRYPTO:BTC', 'CRYPTO:PEPE', 'CRYPTO:GRAM'], timeframe: '15m', verdict: 'supported', holds: 2, pairs: 6, trades: 140, win_rate_pct: 45, average_net_pct: -.2, note: null, at: 0,
    grid: [['L', [c(68, 43, -.23, 0, -.1, -.6), c(72, 50, .67, 1, -.11, .12), 0]], ['S', [c(77, 42, -.01, 0, null, null), 0, c(73, 52.1, .42, 1, 0, .09)]]] } as unknown as AiTest;
  const s = (own?: object) => ({ name: 'x', own: own ? [own] : [] }) as unknown as AiStrategy, mine = { experiment_id: 82, rule: 'L', trades: 72, win_rate_pct: 50, average_net_pct: .67, without_signal_pct: -.11, ci_low_pct: .12, coins: 1, passed: 1 };
  it('a test counts the trades of all its rules, and says where it passed', () => { expect([tradesOf(e), passedOn(e)]).toEqual([290, ['CRYPTO:PEPE', 'CRYPTO:GRAM']]); expect(tradesOf({ ...e, grid: undefined })).toBe(0); expect(wholeOf(e.grid![0][1]).trades).toBe(140); expect(wholeOf(e.grid![0][1]).won).toBeCloseTo(46.6, 1); expect(wholeOf([0, 0])).toEqual({ trades: 0, won: null, net: null }) });
  it('what is filled in is asked, and nothing else', () => { expect(askedOf({ won: '55', trades: ' ', net: 'x', edge: '-0.5', low: '0' }).map(q => [q.key, q.least])).toEqual([['won', 55], ['edge', -.5], ['low', 0]]); expect(askedOf({})).toEqual([]) });
  it('a strategy fits by its rule on its own coins; one without a test fits only while nothing is asked', () => {
    const fits = (f: Record<string, string>, x = s(mine)) => strategyFits(x, askedOf(f)); expect([fits({}), fits({}, s()), fits({ trades: '1' }, s()), fits({ trades: '1' }, s({ ...mine, trades: 0 }))]).toEqual([true, true, false, false]);
    expect([fits({ trades: '72', won: '50' }), fits({ trades: '73' }), fits({ edge: '0.7' }), fits({ edge: '0.8' }), fits({ low: '0' }), fits({ passed: '1' }), fits({ passed: '2' })]).toEqual([true, false, true, false, true, true, false]);
    expect([fits({ low: '-9' }, s({ ...mine, ci_low_pct: null })), fits({ edge: '-9' }, s({ ...mine, without_signal_pct: null }))], 'what is not known meets nothing').toEqual([false, false]); expect(statsOf(s(mine))!.trades).toBe(72);
  });
  it('an idea fits when one rule meets all of it on one coin, not one coin each', () => {
    const fits = (f: Record<string, string>) => testFits(e, askedOf(f)); expect([fits({ won: '52' }), fits({ net: '0.6' }), fits({ won: '52', net: '0.6' }), fits({ won: '50', net: '0.6' }), fits({ passed: '2' }), fits({ passed: '3' }), fits({ trades: '78' })]).toEqual([true, true, false, true, true, false, false]);
    expect(testFits({ ...e, grid: undefined }, askedOf({ trades: '1' }))).toBe(false); expect(testFits({ ...e, grid: undefined }, [])).toBe(true);
  });
  it('the text for another AI has every rule, not the first one beside a count of all', () => { const t = ideaText('Claude 2', e); expect(t).toContain('it passed on 2 of the 6 pairs'); expect(t).toContain('Rule "L": 140 trades, 47% won, +0.23% a trade after costs; it passed on PEPE.'); expect(t).toContain('Rule "S": 150 trades'); expect(t).not.toContain('140 trades, 45% won') });
});
