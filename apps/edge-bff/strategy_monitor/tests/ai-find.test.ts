/* The search over the decisions of the AI Trader tab (src/ai-find.ts). */
import { describe, expect, it } from 'vitest';
import { ask, holds, lit, near, rank } from '../src/ai-find.ts';
import { esc } from '../src/tables.ts';
const T = ['claude-1', 'claude-10', 'claude-6', 'gpt-long-name'], long = 'BTC turun 0,9% sejam; long likuidasi (67,16) lalu short dipaksa';
describe('what was typed', () => {
  it('nothing is no search', () => { expect(ask('', T)).toBeNull(); expect(ask('  \n ', T)).toBeNull() });
  it('an AI by its whole name, however it is written: Claude 1 is not Claude 10', () => {
    for (const q of ['Claude 1', 'claude-1', 'CLAUDE1']) expect(ask(q, T)).toEqual({ who: ['claude-1'], words: [] });
    expect(ask('claude 10 hype', T)).toEqual({ who: ['claude-10'], words: ['hype'] }); expect(ask('gpt long name', T)).toEqual({ who: ['gpt-long-name'], words: [] });
    expect(ask('claude 12', T)).toEqual({ who: [], words: ['claude', '12'] });
  });
  it('signs of a pattern are read as they are', () => { expect(rank(ask('(67,16) 0,9%', T)!, 'claude-1', ['HYPE', 'long'], long)).toBe(1); expect(rank(ask('.*', T)!, 'claude-1', ['HYPE'], long)).toBe(0) });
});
describe('where it was found', () => {
  const r = (q: string, trader = 'claude-1', heads: (string | null)[] = ['HYPE', 'long', 'open']) => rank(ask(q, T)!, trader, heads, long);
  it('its own coin, side or AI ranks above a word of its text', () => { expect(r('hype')).toBe(2); expect(r('HYPE long claude 1')).toBe(2); expect(r('btc')).toBe(1); expect(r('hype likuidasi')).toBe(1) });
  it('also while the word is still being typed', () => { expect(r('hyp')).toBe(2); expect(r('sho')).toBe(1) });
  it('every word is needed, and the AI is', () => { expect(r('hype xmr')).toBe(0); expect(r('claude 6 hype')).toBe(0); expect(r('claude 6 claude 1 hype')).toBe(2) });
  it('one about no coin is found by its text', () => { expect(r('btc', 'claude-6', [null, null, 'handoff'])).toBe(1); expect(r('handoff', 'claude-6', [null, null, 'handoff'])).toBe(2) });
});
describe('what is shown of it', () => {
  it('the words are marked, the rest is made safe', () => { expect(lit('a <b> BTC & btc', ['btc'], esc)).toBe('a &lt;b&gt; <mark>BTC</mark> &amp; <mark>btc</mark>'); expect(lit('<x>', ['<x'], esc)).toBe('<mark>&lt;x</mark>&gt;'); expect(lit('a<b', [], esc)).toBe('a&lt;b') });
  it('a text begins a little before a word that would stand below what is shown, and else at its start', () => {
    const t = 'satu dua tiga '.repeat(40) + 'funding negatif', n = near(t, ['funding'], 80, 3); expect(n.startsWith('… ')).toBe(true); expect(n.length).toBeLessThan(80); expect(holds(n, ['funding'])).toBe(true); expect(t.endsWith(n.slice(2))).toBe(true);
    expect(near(t, ['dua'], 80, 3)).toBe(t); expect(near(t, [], 80, 3)).toBe(t); expect(near('a\nb\nc\nfunding', ['funding'], 80, 3)).toMatch(/^… .*funding$/s);
  });
});
