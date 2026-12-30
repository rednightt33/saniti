/* The bar of what the chat drew on the chart (src/beside-drawings.ts, EXEC UD1057): what each line is called and how much it is, and how a conversation was left. */
import { beforeEach, describe, expect, it } from 'vitest';
import type { Shape } from '../../shared/chart-chat.ts';
import { askedAt, barHtml, lastSaid, leave, leftOf, markOf, muchOf, namesIn, titleOf } from '../src/beside-drawings.ts';

const S = (kind: string, tone = 'ink', x: object = {}) => ({ id: `${kind}${Math.random()}`, kind, tone, label: '', note: '', ...x }) as unknown as Shape, L = S('level', 'down'), T = S('trend', 'up'), R = (x: object) => ({ kind: 'days', ask: { conds: [], logic: 'all' }, words: { conds: [] }, ...x }) as never;
const cond = (st: string | undefined, head = 'RSI 14') => ({ ask: { logic: 'all', conds: [{ id: 'c1', ...(st ? { st } : {}) }] }, words: { conds: [{ id: 'c1', head, text: `${head} below 30` }] } });
describe('the lines of the bar', () => {
  it('names an answer by what it drew', () => {
    const lv = { kind: 'stock', part: 'levels' } as never; expect([titleOf(lv, [L, L]), titleOf(lv, [L, T]), titleOf(lv, [T]), titleOf({ kind: 'screen' } as never, [S('trend', 'down')])]).toEqual(['Support and resistance', 'Support and resistance, trend line', 'Uptrend line', 'Downtrend line']);
    expect([titleOf(R(cond('extreme')), []), titleOf(R(cond('back_to_normal')), []), titleOf(R(cond(undefined)), []), titleOf(R({ alike: {} }), []), titleOf(R({ seek: { big: 3 } }), []), titleOf(R({ seek: { who: 'YP' } }), []), titleOf(R({ seek: { who: 'Foreign' } }), []), titleOf(R({ ...cond(undefined), seek: { test: {} } }), []), titleOf(R({ seek: { levels: 1 } }), [L])])
      .toEqual(['RSI 14, extreme', 'RSI 14, back to normal', 'RSI 14 below 30', 'Similar periods', 'Big moves', 'Broker YP, buying and selling', 'Foreign investors, buying and selling', 'Test: RSI 14 below 30', 'Support and resistance']);
    expect(titleOf(R({ ask: { logic: 'any', conds: [] }, words: { conds: [{ id: 'a', text: 'A' }, { id: 'b', text: 'B' }] } }), [])).toBe('A or B');
  });
  it('counts it in its own words', () => {
    expect([muchOf([L, L, T], false), muchOf([L], false), muchOf([S('day'), S('day')], false), muchOf([S('day')], true), muchOf([S('day', 'up', { to: 'x' }), S('day')], false), muchOf([S('band'), L], false), muchOf([S('box'), S('box')], false), muchOf([S('note')], false), muchOf([S('span')], false)]).toEqual(['3 lines', '1 line', '2 days', '1 candle', '2 periods', '1 period', '2 trades', '1 day', '1 period']);
    expect([markOf([L, T]), markOf([T]), markOf([S('day', 'up'), S('day', 'down')]), markOf([S('day', 'up')]), markOf([S('span')])]).toEqual(['lines', 'own', 'both', 'up', 'ink']);
  });
  it('says when it was asked, in Jakarta', () => { const now = new Date('2026-12-30T08:00:00Z'); expect([askedAt('2026-12-30T07:42:00Z', now), askedAt('2026-12-29T18:00:00Z', now), askedAt('2026-12-28T07:42:00Z', now)]).toEqual(['14:42', '01:00', '28 Dec 14:42']); expect(lastSaid('INDY<', '2026-12-30T07:42:00Z')).toMatch(/^Your last chat on INDY&lt;, 30 Dec 14:42 · <button/) });
  it('is no bar where nothing is drawn, and lets the kept ones out of "Clear all"', () => { expect(barHtml([], true)).toBe(''); const row = { k: 'gx', name: '<b>', sub: 's', on: false, mark: 'own' }, h = barHtml([row], true); expect(h).toContain('0 of 1 shown'); expect(h).toContain('Show all'); expect(h).toMatch(/data-c="dw-clear" disabled/); expect(h).not.toContain('<b><b>'); expect(barHtml([row], false)).not.toContain('dw-l') });
});
describe('how a conversation was left', () => {
  const kept = new Map<string, string>(); beforeEach(() => { kept.clear(); (globalThis as any).localStorage = { getItem: (k: string) => kept.get(k) ?? null, setItem: (k: string, v: string) => void kept.set(k, v) } });
  it('knows an answer by its question and how often it was asked again after, so that the last six of many find theirs', () => { const all = ['a', 'b', 'a', ' a ', 'c']; expect(namesIn(all)).toEqual(['a#2', 'b#0', 'a#1', 'a#0', 'c#0']); expect(namesIn(all.slice(2))).toEqual(['a#1', 'a#0', 'c#0']) });
  it('keeps the last forty', () => { for (let k = 0; k < 45; k++) leave(`ais_${k}`, { 'q#0': 'o' }); expect([leftOf('ais_4'), leftOf('ais_5'), leftOf('ais_44')]).toEqual([null, { 'q#0': 'o' }, { 'q#0': 'o' }]); leave('ais_5', { 'q#0': 'c' }); expect(leftOf('ais_5')).toEqual({ 'q#0': 'c' }); expect(JSON.parse(kept.get('aiscrn.drawn')!)).toHaveLength(40); kept.set('aiscrn.drawn', '{broken'); expect(leftOf('ais_5')).toBeNull() });
});
