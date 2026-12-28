/* The words and marks of a setup's steps (src/steps.ts), on made-up rows: every state of a trigger and of a condition that must be active (UD991; the check of 2026-12-28, E10). */
import { describe, expect, it } from 'vitest';
import { bar, bare, card, heat, list, summary, waiting } from '../src/steps.ts';
import type { CondRow, Row } from '../src/types.ts';

const cond = (n: number, ind: string, o: Partial<CondRow> = {}): CondRow => ({ n, name: ind, rule: `${ind} rule, 5m`, ind, ind_a: ind.slice(0, 3).toUpperCase(), ev: 'under −50', tf: '5m', met: false, turn: false, holds: false, near: .3, now: '36', needs: 'under −50', val: '36 → −50', short: '36', at: null, ...o } as CondRow);
const row = (conditions: CondRow[], o: Partial<Row> = {}): Row => ({ ticker: 'CRYPTO:T', setup: 's', name: 'S', side: 'long', order: 'sequence', stage: conditions.filter(c => c.met && !c.active).length, score: 50, signal: false, left_s: null, conditions, scores: [], plan: null, ...o } as Row);
const text = (h: string) => h.replace(/<[^>]+>/g, ' ').replace(/\s+/g, ' ').trim(), met = (at = 1798329600) => ({ met: true, at, near: 1, val: '3 dots', holds: true });
const A = (n: number, ind: string, o: Partial<CondRow> = {}) => cond(n, ind, { active: true, turn: !o.met, ...o });

describe('what a row waits for', () => {
  it('the trigger in turn first, with what else is missing', () => { const T = [cond(1, 'Volatile', met()), cond(2, 'Stochastic', { turn: true })]; expect(text(waiting(row(T)))).toBe('Stochastic under −50, now 36'); expect(text(waiting(row([...T, A(3, 'Funding')])))).toBe('Stochastic Funding not active'); expect(text(waiting(row([...T, A(3, 'Funding'), A(4, 'EMA 50')])))).toBe('Stochastic 2 not active') });
  it('every trigger met: the active condition that is missing, of several the nearest first', () => { const T = [cond(1, 'Volatile', met())]; expect(text(waiting(row([...T, A(2, 'Funding', { ev: 'under 0%', val: '0.03% away' })])))).toBe('Funding under 0%, 0.03% away'); expect(text(waiting(row([...T, A(2, 'Divergence', { near: .1 }), A(3, 'Price Action', { near: .8 }), A(4, 'Funding', { near: .4 })])))).toBe('3 not active Price Action and 2 more') });
  it('a signal, and conditions that hold together after theirs', () => { expect(text(waiting(row([cond(1, 'X', met())], { signal: true })))).toBe('All met'); expect(text(waiting(row([cond(1, 'X', { met: true, turn: true })], { order: 'together' })))).toBe('All active Signal already given') });
  it('a count of events is said as a count', () => { expect(text(waiting(row([cond(1, 'Stochastic', { turn: true, val: '1 of 2', part: { done: 1, of: 2, next: .5 } })])))).toBe('Stochastic under −50, 1 of 2') });
});
describe('the bar', () => {
  it('colours by nearness, the fill as wide as it', () => { expect([.1, .4, .6, .8, .95].map(near => heat(cond(1, 'X', { near })))).toEqual(['h0', 'h1', 'h2', 'h3', 'h4']); expect(heat(cond(1, 'X', met()))).toBe('h5'); expect(bar(row([cond(1, 'X', { turn: true, near: .38 })]))).toContain('--p:38%') });
  it('the setup\'s own order, boxes around the chain, and the same in words', () => { const h = bar(row([A(3, 'EMA 100', { met: true }), cond(1, 'Volatile', met()), cond(2, 'Stochastic', { turn: true }), A(4, 'Funding')])); expect([...h.matchAll(/class="(one|chain|stg [\w -]+?)"/g)].map(m => m[1].replace(/ h\d/, ''))).toEqual(['one', 'stg s-ok', 'chain', 'stg s-ok', 'stg s-now', 'one', 'stg s-live']); expect(h).toContain('aria-label="EMA 100 active, Volatile met, Stochastic next, Funding not active"') });
  it('two of one indicator are told apart by their timeframe', () => { const h = bar(row([A(2, 'EMA 100', { tf: '1h' }), cond(1, 'Volatile', { turn: true }), A(3, 'EMA 100', { tf: '4h' })])); expect(h).toContain('EMA 100 1h active'.replace(' active', ' not active')); expect(h).toContain('EMA 100 4h not active') });
});
describe('the card', () => {
  const T = [cond(1, 'Volatile', met()), cond(2, 'Structure', { turn: true, near: .42 }), cond(3, 'Stochastic', { holds: true }), cond(4, 'Candles')], R = row([...T, A(5, 'Funding'), A(6, 'EMA 50', { met: true })]), of = (n: number) => text(card(R, R.conditions[n - 1]));
  it('a trigger: kept, waited for, holding early, later', () => { expect(of(1)).toMatch(/Trigger 1 of 4.*Met with 3 dots Met 07:00, and kept$/); expect(of(2)).toMatch(/How near 42% Waiting for it now$/); expect(of(3)).toMatch(/Holds now, counts after trigger 2$/); expect(of(3)).not.toContain('How near'); expect(of(4)).toMatch(/Its turn comes after trigger 3$/) });
  it('an active one: now, not yet, waited for', () => { expect(of(6)).toMatch(/Active now\. It must still be active at the signal$/); expect(of(5)).toMatch(/Not active yet\. Needed at the signal$/); const all = row([cond(1, 'Volatile', met()), A(2, 'Funding')]); expect(text(card(all, all.conditions[1]))).toMatch(/Not active\. The signal waits for it$/) });
});
describe('the list and its line', () => {
  it('two parts, each condition said with its state for a screen reader', () => { const h = list(row([A(2, 'Funding'), cond(1, 'Volatile', met()), A(3, 'EMA 50', { met: true })])); expect(text(h)).toMatch(/^Triggers, in this order .*Trigger 1, met: Volatile rule.*Active at the signal.*Not active: Funding rule.*Active: EMA 50 rule/); expect(h.indexOf('Trigger 1')).toBeLessThan(h.indexOf('Funding rule')) });
  it('counted, and until when it is waited for', () => { const w = row([cond(1, 'Volatile', met()), A(2, 'Funding')]); expect(summary(w, 1798329600)).toBe('1 of 1 trigger met, 0 of 1 active, waits until 07:00'); expect(summary(row([cond(1, 'Volatile', met()), cond(2, 'Stochastic', { turn: true })]), null)).toBe('1 of 2 met, waiting for Stochastic'); expect(summary(row([cond(1, 'Volatile', { turn: true })]), null)).toBe('not on standby yet') });
});
it('stored steps without their timeframe, but where two would read the same', () => { expect(bare(['Volatile 1h', 'Stochastic 5m', 'Stochastic 1h', 'EMA 100 1h'])).toEqual(['Volatile', 'Stochastic 5m', 'Stochastic 1h', 'EMA 100']) });
