/* The words and marks of a setup's steps (src/steps.ts), on made-up rows: every state of a trigger and of a condition that must be active (UD991; the check of 2026-12-28, E10). */
import { describe, expect, it } from 'vitest';
import { bar, bare, card, heat, list, summary, waiting } from '../src/steps.ts';
import type { CondRow, Row } from '../src/types.ts';

const cond = (n: number, ind: string, o: Partial<CondRow> = {}): CondRow => ({ n, name: ind, rule: `${ind} rule, 5m`, ind, ind_a: ind.slice(0, 3).toUpperCase(), ev: 'under −50', tf: '5m', met: false, turn: false, holds: false, near: .3, now: '36', needs: 'under −50', val: '36 → −50', short: '36', at: null, ...o } as CondRow);
const row = (conditions: CondRow[], o: Partial<Row> = {}): Row => ({ ticker: 'CRYPTO:T', setup: 's', name: 'S', side: 'long', order: 'sequence', stage: conditions.filter(c => c.met && !c.active).length, score: 50, signal: false, left_s: null, conditions, scores: [], plan: null, ...o } as Row);
const text = (h: string) => h.replace(/<[^>]+>/g, ' ').replace(/\s+/g, ' ').trim(), met = (at = 1798329600) => ({ met: true, at, near: 1, val: '3 dots', holds: true });
const A = (n: number, ind: string, o: Partial<CondRow> = {}) => cond(n, ind, { active: true, turn: !o.met, ...o });

describe('what a row waits for', () => {
  it('a trigger that has passed has to come anew, whatever else holds (UD1170)', () => {
    const gone = (o: Partial<CondRow> = {}) => ({ holds: true, passed: true as const, near: .5, now: '72.2 ✓', ...o }), R = row([cond(1, 'RSI', met()), cond(2, 'Candle', gone({ turn: true })), A(3, 'UO', { met: true })]);
    expect(text(waiting(R))).toBe('Trigger passed waits for a new one'); expect(text(list(R))).toMatch(/Candle rule.*Passed/); expect(text(card(R, R.conditions[1]))).toMatch(/It came at an earlier candle\. The setup signals when it comes anew$/); expect(text(card(R, R.conditions[2]))).toMatch(/Active now/);
    const all = row([A(1, 'Keltner', gone()), A(2, 'RSI', { met: true })], { order: 'together' }); expect(text(waiting(all))).toBe('Trigger passed waits for a new one'); expect(text(waiting({ ...all, signal: true }))).toBe('All met');
  });
  it('a trigger that has passed after giving its signal says so (ERRORS M2024)', () => {
    const R = row([A(1, 'Keltner', { holds: true, passed: true as const, near: .5 }), A(2, 'RSI', { met: true })], { order: 'together', given: true }); expect(text(waiting(R))).toBe('Signal already given waits for a new trigger');
    expect(text(card(R, R.conditions[0]))).toMatch(/It gave the signal\. The next one comes when it comes anew$/);
  });
  it('all of it on the candle that runs is no signal given (ERRORS M2051)', () => {
    const all = [A(1, 'Keltner', { met: true }), A(2, 'RSI', { met: true })], w = (o: Partial<Row>) => text(waiting(row(all, { order: 'together', tf: '1h', ...o }))); expect([w({ given: false }), w({ given: true }), w({})]).toEqual(['All on this candle if it closes so, 1h', 'All active Signal already given', 'All active Signal already given']);
  });
  it('events that may lie some candles apart are not said to be on one candle (ERRORS M2054)', () => {
    const words = 'On one candle, in the last 6', c = (n: number, ind: string, o = {}) => cond(n, ind, { turn: true, grp: words, step: 1, ...o }); expect(text(waiting(row([c(1, 'SMA'), c(2, 'SMA', { span: 7 }), c(3, 'LIQ', { span: 7 })])))).toBe('2 within 7 candles SMA, LIQ');
    expect(text(waiting(row([c(1, 'SMA'), c(2, 'RSI')])))).toBe('2 on one candle SMA, RSI'); expect(text(waiting(row([c(1, 'SMA'), c(2, 'SMA', { span: 2 })])))).toMatch(/^SMA under −50, now 36/);
  });
  it('what has to begin on the candle of the signal stands under words of its own (ERRORS M2055)', () => {
    const R = row([A(1, 'KC', { begins: true, met: true }), A(2, 'RSI', { begins: true }), A(3, 'STO', { met: true })], { order: 'together' }), l = text(list(R)); expect(l).toMatch(/^Begin together on the candle of the signal .*KC.*RSI.* Active at the signal .*STO/); expect(text(card(R, R.conditions[0]))).toMatch(/Holds now\. The signal is the candle on which these begin to hold together$/); expect(text(card(R, R.conditions[2]))).toMatch(/It must still be active at the signal$/);
  });
  it('two steps with the same words over them are two, in the bar and in the list (ERRORS M2022)', () => {
    const words = 'On one candle, in the last 12', two = [cond(1, 'SMA', { ...met(), grp: words, step: 2 }), cond(2, 'LIQ', { ...met(), grp: words, step: 1 }), cond(3, 'Candle', { turn: true })], one = two.map(c => c.step ? { ...c, step: 1 } : c);
    const groups = (h: string) => (h.match(/class="grp/g) ?? []).length; expect([groups(bar(row(two))), groups(bar(row(one)))]).toEqual([2, 1]); expect([text(list(row(two))).split('n one candle, in the last 12').length - 1, text(list(row(one))).split('n one candle, in the last 12').length - 1]).toEqual([2, 1]);
  });
  it('two conditions of one indicator are named once', () => { expect(text(waiting(row([A(1, 'Volatile'), A(2, 'Volatile')], { order: 'together' })))).toBe('2 not active Volatile') });
  it('the trigger in turn first, with what else is missing', () => { const T = [cond(1, 'Volatile', met()), cond(2, 'Stochastic', { turn: true })]; expect(text(waiting(row(T)))).toBe('Stochastic under −50, now 36'); expect(text(waiting(row([...T, A(3, 'Funding')])))).toBe('Stochastic Funding not active'); expect(text(waiting(row([...T, A(3, 'Funding'), A(4, 'EMA 50')])))).toBe('Stochastic 2 not active') });
  it('every trigger met: the active condition that is missing, of several the nearest first', () => { const T = [cond(1, 'Volatile', met())]; expect(text(waiting(row([...T, A(2, 'Funding', { ev: 'under 0%', val: '0.03% away' })])))).toBe('Funding under 0%, 0.03% away'); expect(text(waiting(row([...T, A(2, 'Divergence', { near: .1 }), A(3, 'Price Action', { near: .8 }), A(4, 'Funding', { near: .4 })])))).toBe('3 not active Price Action and 2 more') });
  it('a signal, and conditions that hold together after theirs', () => { expect(text(waiting(row([cond(1, 'X', met())], { signal: true })))).toBe('All met'); expect(text(waiting(row([cond(1, 'X', { met: true, turn: true })], { order: 'together' })))).toBe('All active Signal already given') });
  it('a count of events is said as a count', () => { expect(text(waiting(row([cond(1, 'Stochastic', { turn: true, val: '1 of 2', part: { done: 1, of: 2, next: .5 } })])))).toBe('Stochastic under −50, 1 of 2') });
});
describe('the bar', () => {
  it('colours by nearness, the fill as wide as it', () => { expect([.1, .4, .6, .8, .95].map(near => heat(cond(1, 'X', { near })))).toEqual(['h0', 'h1', 'h2', 'h3', 'h4']); expect(heat(cond(1, 'X', met()))).toBe('h5'); expect(bar(row([cond(1, 'X', { turn: true, near: .38 })]))).toContain('--p:38%') });
  it('the setup\'s own order, boxes around the chain, and the same in words', () => { const h = bar(row([A(3, 'EMA 100', { met: true }), cond(1, 'Volatile', met()), cond(2, 'Stochastic', { turn: true }), A(4, 'Funding')])); expect([...h.matchAll(/class="(one|chain|stg [\w -]+?)"/g)].map(m => m[1].replace(/ h\d/, ''))).toEqual(['one', 'stg s-ok', 'chain', 'stg s-ok', 'stg s-now', 'one', 'stg s-live']); expect(h).toContain('aria-label="EMA 100 5m active, Volatile 5m met, Stochastic 5m next, Funding 5m not active"') });
  it('each step carries its timeframe, once: its names do not repeat it', () => { const h = bar(row([A(2, 'EMA 100', { tf: '1h' }), cond(1, 'Volatile', { turn: true, tf: '15m' }), A(3, 'EMA 100', { tf: '4h' })])); expect([...h.matchAll(/data-tf="(\w+)" data-names="([^"]+)"/g)].map(m => [m[1], m[2]])).toEqual([['1h', 'EMA 100|EMA 100|EMA'], ['15m', 'Volatile|Volatile|VOL'], ['4h', 'EMA 100|EMA 100|EMA']]); expect(bar(row([cond(1, 'X', { tf: undefined })]))).toContain('data-tf=""') });
  it('two of one indicator are told apart by their timeframe', () => { const h = bar(row([A(2, 'EMA 100', { tf: '1h' }), cond(1, 'Volatile', { turn: true }), A(3, 'EMA 100', { tf: '4h' })])); expect(h).toContain('EMA 100 1h active'.replace(' active', ' not active')); expect(h).toContain('EMA 100 4h not active') });
});
describe('the card', () => {
  const T = [cond(1, 'Volatile', met()), cond(2, 'Structure', { turn: true, near: .42 }), cond(3, 'Stochastic', { holds: true }), cond(4, 'Candles')], R = row([...T, A(5, 'Funding'), A(6, 'EMA 50', { met: true })]), of = (n: number) => text(card(R, R.conditions[n - 1]));
  it('the indicator by its whole name, its timeframe, and the rule without it', () => { const c = cond(2, 'Structure', { ind_f: 'EDGE Bullish Price Structure', tf: '15m', rule: 'A close above the last swing high, 15m' }); expect(text(card(row([c]), c))).toMatch(/^EDGE Bullish Price Structure 15m candles Trigger 2 of 1 A close above the last swing high Now/); const e = A(1, 'EMA 100', { tf: '1h', rule: '1h close over its EMA 100' }); expect(text(card(row([e]), e))).toMatch(/^EMA 100 1h candles Active Close over its EMA 100 Now/) });
  it('a trigger: kept, waited for, holding early, later', () => { expect(of(1)).toMatch(/Trigger 1 of 4.*Met with 3 dots Met 07:00, and kept$/); expect(of(2)).toMatch(/How near 42% Waiting for it now$/); expect(of(3)).toMatch(/Holds now, counts after trigger 2$/); expect(of(3)).not.toContain('How near'); expect(of(4)).toMatch(/Its turn comes after trigger 3$/) });
  it('an active one: now, not yet, waited for', () => { expect(of(6)).toMatch(/Active now\. It must still be active at the signal$/); expect(of(5)).toMatch(/Not active yet\. Needed at the signal$/); const all = row([cond(1, 'Volatile', met()), A(2, 'Funding')]); expect(text(card(all, all.conditions[1]))).toMatch(/Not active\. The signal waits for it$/) });
});
describe('the list and its line', () => {
  it('two parts, each condition said with its state for a screen reader', () => { const h = list(row([A(2, 'Funding'), cond(1, 'Volatile', met()), A(3, 'EMA 50', { met: true })])); expect(text(h)).toMatch(/^Triggers, in this order .*Trigger 1, met: Volatile rule.*Active at the signal.*Not active: Funding rule.*Active: EMA 50 rule/); expect(h.indexOf('Trigger 1')).toBeLessThan(h.indexOf('Funding rule')) });
  it('a column of timeframes; on a phone, and for a screen reader, the rule ends with it', () => { const h = list(row([cond(1, 'Volatile', { tf: '1h', rule: 'Red dots, 1h', turn: true }), A(2, 'EMA', { tf: '4h', rule: '4h close over its EMA 10' })])); expect([...h.matchAll(/<span class="tfc"[^>]*>(\w+)</g)].map(m => m[1])).toEqual(['Timeframe', '1h', '4h']); expect(h).toContain('Red dots<span class="tfp">, 1h</span>'); expect(h).toContain('Close over its EMA 10<span class="tfp">, 4h</span>') });
  it('counted, and until when it is waited for', () => { const w = row([cond(1, 'Volatile', met()), A(2, 'Funding')]); expect(summary(w, 1798329600)).toBe('1 of 1 trigger met, 0 of 1 active, waits until 07:00'); expect(summary(row([cond(1, 'Volatile', met()), cond(2, 'Stochastic', { turn: true })]), null)).toBe('1 of 2 met, waiting for Stochastic'); expect(summary(row([cond(1, 'Volatile', { turn: true })]), null)).toBe('not on standby yet') });
});
it('stored steps without their timeframe, but where two would read the same', () => { expect(bare(['Volatile 1h', 'Stochastic 5m', 'Stochastic 1h', 'EMA 100 1h'])).toEqual(['Volatile', 'Stochastic 5m', 'Stochastic 1h', 'EMA 100']) });
