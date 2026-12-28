/* What is kept of a saved screen, and that nothing of it is lost (shared/saved-screens.ts). */
import PAGE from '../src/page.ts?raw';
import { describe, expect, it } from 'vitest';
import type { Cond } from '../src/api.ts';
import PUBLIC from '../src/public.json' with { type: 'json' };
import { slim, whole } from '../../shared/saved-screens.ts';
import { lockOf, FULL } from '../src/rights.ts';

const cond = (x: Partial<Cond> = {}): Cond => ({ id: 'c1', i: 'FL24', f: 'n1', op: 'gt', v: 6, v2: null, n: 5, p: { top: 1, investor: 0, window: 2, board: 0 }, sh: 0, br: 'YP', two: 0, pick: '', tf: 'daily', on: true, ...x }) as Cond;
const uni = (x = {}) => ({ ...structuredClone(PUBLIC.uni), ...x }) as any;
const screens = [
  { logic: 'all', need: 2, cards: [cond()], uni: uni() },
  { logic: 'some', need: 1, cards: [cond({ v2: 9, op: 'bt' }), cond({ id: 'c2', on: false, tf: '1h', sh: 5, two: 3, pick: 'x', br: 'AK', v: null })], uni: uni({ sec: ['Energy'], cap: [1, null], adv: null, price: 0, liquid: true, radar: { S1: { l: 'Loose', near: false, run: '' } }, radar_day: 2 }) },
];
describe('a saved screen', () => {
  it('comes back as it was, kept short or whole', () => { for (const d of screens) { expect(whole(JSON.parse(JSON.stringify(slim(d as any))))).toEqual(d); expect(whole(JSON.parse(JSON.stringify(d)) as any)).toEqual(d) } });
  it('keeps the numbers of the filter bar and every setting', () => { const k = slim(screens[0] as any) as any; expect(k.uni).toEqual({ adv: 1, price: 50 }); expect(k.cards[0].p).toEqual(cond().p); expect(k.cards[0].n).toBe(5) });
  it('leaves room for fifty screens of seven conditions in an account\'s 64 KB', () => {
    const list = Array.from({ length: 50 }, (_, n) => ({ id: `abc${1000 + n}`, name: 'Foreign buying, near its price', when: '27 Dec', d: slim({ logic: 'all', need: 2, cards: Array.from({ length: 7 }, (_, k) => cond({ id: 'c' + (k + 1) })), uni: uni() } as any) }));
    expect(new TextEncoder().encode(JSON.stringify(JSON.stringify(list))).length).toBeLessThan(65_000);
  });
});
describe('a control the account does not hold', () => {
  const none = { ...FULL, presets: false, filters: false, rows: true };
  it('a control that changes the screen (it ends in go()) needs the right, one added later too', () => {
    const act = PAGE.slice(PAGE.indexOf('const ACT:')), body = act.slice(0, act.indexOf('\n};')), at = [...body.matchAll(/(?:^|[ {,])([a-z]\w*): (?:async )?(?:\([^)]*\)|\w+) =>/gm)];
    const changing = at.map((m, k) => [m[1], body.slice(m.index, at[k + 1]?.index)]).filter(([, text]) => /(?<!\.)\bgo\(\)/.test(text)).map(([name]) => name);
    expect(changing.length).toBeGreaterThan(8);
    expect(changing.filter(name => lockOf(none, name, '', 'bavg') !== 'screener2.change_filters')).toEqual([]);
  });
  it('asks for the right it needs; looking stays free', () => {
    for (const [name, arg] of [['add', ''], ['menu', 'sec'], ['menu', 'br:c1'], ['menu', 'hc:c1'], ['on', 'c1'], ['save', ''], ['mine', 'x']]) expect(lockOf(none, name, arg, 'bavg')).toBe('screener2.change_filters');
    expect([lockOf(none, 'preset', 'golden', 'bavg'), lockOf(none, 'preset', 'bavg', 'bavg'), lockOf(none, 'near', '', 'bavg')]).toEqual(['screener2.run_presets', '', 'screener2.rows']);
    for (const [name, arg] of [['menu', 'presets'], ['menu', 'cols'], ['pick', 'BBCA'], ['sort', 'last'], ['now', ''], ['page', '1'], ['delmine', 'x'], ['watch', 'BBCA']]) expect(lockOf(none, name, arg, 'bavg')).toBe('');
    for (const name of ['add', 'preset', 'near', 'save']) expect(lockOf(FULL, name, 'golden', 'bavg')).toBe('');
  });
});
