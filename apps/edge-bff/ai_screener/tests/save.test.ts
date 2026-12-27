/* An answer kept as one of the person's own screens (src/save.ts, UD969): its name, what is said of a ranking, what is kept, and that the Screener reads it as it was asked. */
import { beforeEach, describe, expect, it, vi } from 'vitest';
import type { Ask, Screen, Words } from '../src/api.ts';
import { defOf, fixed, nameFor } from '../src/save.ts';
import { table } from '../src/view.ts';
import { keepScreen, nameSays, savedScreens, whole } from '../../shared/saved-screens.ts';

const W = (id: string, text: string, x: Partial<Words> = {}): Words => ({ id, text, head: text, kind: 'number', unit: '%', tf: 'daily', ...x }), C = (id: string, x: object = {}): any => ({ id, i: 'I13', f: 'n1', op: 'lt', v: 40, v2: null, n: 1, p: { period: 2 }, sh: 0, br: '', two: 0, pick: '', tf: 'daily', ...x });
const uni = { only: [], idx: ['LQ45'], sec: [], ind: [], grp: [], cap: [null, null], adv: null, price: null, stale: false, brk: false, radar: {}, radar_min: null, radar_day: 0, liquid: false, not: {} };
const of = (words: Partial<Screen['words']>, ask: Partial<Ask> = {}, answer: object = {}): Screen => ({ ask: { logic: 'all', need: 1, conds: [C('c1')], uni, ...ask }, words: { conds: [W('c1', 'RSI 14 below 40')], rank: null, stocks: [], ...words }, answer: { rows: [], match: 0, eligible: 9, total: 9, ...answer }, dates: { price: '2026-12-23', broker: null, patterns: {} } }) as Screen;
const RANK = { rank: { c: C('rank', { i: 'FL11' }), dir: 'high' as const, n: 10 } }, TOP = { rank: W('rank', 'Highest Net buying, first 10') }, o = { last: true, wide: true, logo: () => null, id: true };
beforeEach(() => { const m = new Map<string, string>(); vi.stubGlobal('localStorage', { getItem: (k: string) => m.get(k) ?? null, setItem: (k: string, v: string) => void m.set(k, v) }) });

describe('the name it is given', () => {
  it('is what the screen asks, in the words of its chips', () => { expect(nameFor(of({ stocks: [{ k: 'idx', v: 'LQ45', text: 'LQ45' }] }))).toBe('LQ45, RSI 14 below 40') });
  it('joins as the screen does', () => { const two = { conds: [W('a', 'A'), W('b', 'B'), W('c', 'C')] }, cs = [C('a', { g: 'g1' }), C('b', { g: 'g1' }), C('c')]; expect(nameFor(of(two, { conds: cs }))).toBe('A or B, C'); expect(nameFor(of(two, { conds: cs, logic: 'any' }))).toBe('A, B or C') });
  it('fits its field: what has no room is counted', () => { const long = nameFor(of({ conds: [W('a', 'Net buying, % of value (Foreign, 5 days) above 0%'), W('b', 'Volume vs 20 days above 1×'), W('c', 'RSI')] }, { conds: [C('a'), C('b'), C('c')] })); expect(long).toBe('Net buying, % of value (Foreign, 5 days) above 0% +2'); const one = nameFor(of({ conds: [W('a', 'x'.repeat(90))] }, { conds: [C('a')] })); expect([one.length, one.endsWith('…')]).toEqual([60, true]) });
});
describe('what is kept in another way than the answer', () => {
  it('a ranking is today\'s number, and is told so', () => { const s = of(TOP, RANK, { rank: { v: 5.2, of: 9, bound: 5.1 } }); expect(fixed(s)).toEqual(['“Highest Net buying, first 10” is saved as its number today, above 5.10%. Tomorrow that may be more or fewer stocks.']); expect(defOf(s).cards.map(c => [c.id, c.i, c.op, c.v])).toEqual([['c1', 'I13', 'lt', 40], ['c2', 'FL11', 'gt', 5.1]]) });
  it('a ranking that cannot be kept is told as well', () => { expect(fixed(of(TOP, RANK, { rank: { v: null, of: 0, bound: null } }))[0]).toMatch(/is not saved: no stock was found/); expect(fixed(of({ ...TOP, conds: [W('c1', 'A'), W('c2', 'B')] }, { ...RANK, logic: 'any', conds: [C('c1'), C('c2')] }, { rank: { v: 5, of: 9, bound: 5 } }))[0]).toMatch(/is not saved: the Screener has no ranking among/) });
  it('another stock\'s figure is its number today', () => { const s = of({}, { conds: [C('c1', { v: null, ref: { t: 'BBCA', d: 0 } })] }, { ref: { c1: { t: 'BBCA', v: 55, day: null, above: 1, bound: 54 } } }); expect(fixed(s)).toEqual(['“RSI 14 below 40” is saved as BBCA’s number today, 54.0%.']); expect([defOf(s).cards[0].v, 'ref' in defOf(s).cards[0]]).toEqual([54, false]) });
  it('nothing else is said', () => expect(fixed(of({}))).toEqual([]));
});
describe('the button', () => {
  const has = (s: Screen) => table(s, o).includes('data-a="save"');
  it('stands under every answer the Screener can hold, one that found nothing too', () => { expect([has(of({})), has(of({}, {}, { rows: [{ t: 'AAAA', name: 'A', sector: null, last: 1, chg: 0, d5: 0, adv: 1, note: '', cells: {} }], match: 1 })), has(of({ conds: [], stocks: [{ k: 'idx', v: 'LQ45', text: 'LQ45' }] }, { conds: [] }))]).toEqual([true, true, true]) });
  it('not under stocks like another, nor a ranking alone that found none: that would be a screen of every stock', () => { expect([has(of({ conds: [], like: { text: 'Like BBCA', t: 'BBCA', figures: [] } }, { conds: [], like: {} as any })), has(of({ conds: [], ...TOP }, { conds: [], ...RANK }, { rank: { v: null, of: 0, bound: null } }))]).toEqual([false, false]) });
  it('says the name once it was saved; in one word where there is little room', () => { const at = (wide: boolean) => table(of({}), { ...o, wide, kept: 'Mine <b>' }); expect(at(true)).toContain('Saved as <b>Mine &lt;b&gt;</b>'); expect(at(false)).toContain('<span>Saved</span>'); expect(at(false)).not.toContain('data-a="save"') });
});
describe('the one rule of both pages', () => {
  const d = () => defOf(of({}, { conds: [C('x', { g: 'g1' }), C('y', { g: 'g1', past: 'sd' })] })) as any;
  it('keeps a screen whole: its groups, its comparisons, its filters', () => { const x = keepScreen(' Mine ', d(), 5); expect(typeof x).toBe('object'); expect(savedScreens().map(s => s.name)).toEqual(['Mine']); expect(whole(savedScreens()[0].d)).toEqual(d()) });
  it('a name used again is said, and replaces that screen under its id', () => { const a: any = keepScreen('A', d(), 5); keepScreen('B', d(), 5); expect([nameSays('A'), nameSays('A', a.id), nameSays('C')]).toEqual(['A screen with this name exists. Saving replaces it.', '', '']); const b: any = keepScreen('A', d(), 2); expect(b.id).toBe(a.id); expect(savedScreens().map(s => s.name)).toEqual(['A', 'B']) });
  it('holds the plan\'s number, the room of an account and a name', () => { keepScreen('A', d(), 1); expect(keepScreen('B', d(), 1)).toBe('Your plan keeps 1 saved screen. Delete one you no longer use, or save over one by its name.'); expect(keepScreen('  ', d(), 9)).toBe('Give the screen a name.'); const big = { ...d(), cards: Array.from({ length: 900 }, () => d().cards[0]) }; expect(keepScreen('C', big, 9)).toMatch(/^Your saved screens are full/); expect(savedScreens().map(s => s.name)).toEqual(['A']) });
});
