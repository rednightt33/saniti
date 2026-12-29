/* Columns beside the stocks (src/cols.ts, src/view.ts; UD1030, UD1031, the user 2026-12-29: "Bangun dengan menu A"): what a tick does to the columns asked for, what is ticked, and how a table, its chips and its sentence show them. */
import { describe, expect, it } from 'vitest';
import type { Col, Screen } from '../src/api.ts';
import { MOST, ticked, turned } from '../src/cols.ts';
import { chips, changed, columns, forScreener, table, usual } from '../src/view.ts';
import service from '../../../screener-table/src/screen.ts?raw';

const RSI = { i: 'I13', f: 'n1', p: { period: 2 } }, NET = { i: 'fnet', f: 'n1', p: { window: 1 } }, by = new Set(['last', 'd1', 'd5']);
const uni = { only: [], idx: ['LQ45'], sec: [], ind: [], grp: [], cap: [null, null], adv: null, price: null, stale: false, brk: false, radar: {}, radar_min: null, radar_day: 0, liquid: false, not: {} };
const told = [{ id: 'k1', text: 'RSI 14', head: 'RSI 14', sub: '', unit: '' }, { id: 'k2', text: 'Foreign net buying, 5 days', head: 'Foreign net', sub: '5 days', unit: 'Rp B', signed: 1 }], cols = [{ id: 'k1', ...RSI }, { id: 'k2', ...NET }] as unknown as Col[];
const of = (cs: Col[] = [], words: object[] = []): Screen => ({ ask: { logic: 'all', need: 1, conds: [], uni, ...(cs.length ? { cols: cs } : {}) }, words: { conds: [], rank: null, stocks: [{ k: 'idx', v: 'LQ45', text: 'LQ45' }], ...(words.length ? { cols: words } : {}) }, dates: { price: '2026-12-23', broker: '2026-12-23', patterns: {} },
  answer: { rows: [{ t: 'BBCA', name: 'PT Bank Central Asia Tbk', sector: 'Financials', last: 5950, chg: 0, d5: 4.39, adv: 9e11, note: '', cells: { k1: { ok: true, v: 54.7, ago: null }, k2: { ok: true, v: -68.2, ago: null } } }], match: 1, eligible: 9, total: 9 } }) as unknown as Screen;
const heads = (s: Screen, wide = true) => columns(s, wide, () => null).map(c => c.k), o = { last: true, wide: true, logo: () => null, id: true };

describe('a tick in the menu', () => {
  it('adds a figure once, and takes it away again', () => { const a = turned([], RSI, true, by); expect(a).toEqual([RSI]); expect(turned(a, RSI, true, by)).toHaveLength(1); expect(turned(a, RSI, false, by)).toEqual([]); expect(turned(a, { ...RSI, p: { period: 3 } }, true, by)).toHaveLength(2) });
  it('takes away a column the table shows by itself by saying so, and gives it back by saying nothing', () => { const off = turned([], { own: 'd1' }, false, by); expect(off).toEqual([{ own: 'd1', off: 1 }]); expect(turned(off, { own: 'd1' }, true, by)).toEqual([]); expect(turned([], { own: 'cap' }, true, by)).toEqual([{ own: 'cap' }]) });
  it('is shown for what the table holds: its own that were not taken away, and those added', () => { expect([...ticked([{ own: 'd1', off: 1 }, { own: 'cap' }] as Col[], by)]).toEqual(['last', 'd5', 'cap']); expect(ticked(cols, by).size).toBe(5) });
  it('has as many places as the service takes', () => { expect(service).toContain(`MAX_FIGURES = ${MOST};`) });
});

describe('the table, its chips and its sentence', () => {
  it('shows each column asked for, with its unit, and the stock with its logo', () => { const h = table(of(cols, told), { ...o, logo: t => `/logo/${t}` }); expect(h).toContain('54.7'); expect(h).toContain('−Rp 68.2B'); expect(h).toContain('/logo/BBCA'); expect(heads(of(cols, told))).toEqual(expect.arrayContaining(['k:k1', 'k:k2'])) });
  it('keeps what stood there, but for what was taken away', () => { const before = heads(of()), after = heads(of([{ own: 'd1', off: 1 }] as Col[], [{ id: 'k1', own: 'd1', off: 1, text: 'Change over 1 day', head: '1 day', sub: '', unit: '%' }])); expect(before).toContain('d1'); expect(after).toEqual(before.filter(k => k !== 'd1')); expect(usual(of(cols, told), true, () => null)).toEqual(usual(of(), true, () => null)) });
  it('stands first on a phone, where not every column has room', () => { const hs = heads(of(cols, told), false); expect(hs.slice(1, 3)).toEqual(['k:k1', 'k:k2']) });
  it('names them under the conditions, each with a cross, and none where none was asked for', () => { const h = chips(of(cols, told), false); expect(h).toContain('Columns'); expect(h).toContain('Foreign net buying, 5 days'); expect(h.match(/data-x="col"/g)).toHaveLength(2); expect(chips(of(), false)).not.toContain('data-x="col"') });
  it('says which came and went, and that the stocks are the same', () => {
    expect(changed({ added: ['RSI 14', 'Net <x>'], removed: [] }, 'Ini <b>10 saham</b>.', true)).toBe('Kolom <b>RSI 14</b> dan <b>Net &lt;x&gt;</b> ditambahkan. Sahamnya tetap sama: <b>10 saham</b>.');
    expect(changed({ added: [], removed: ['Sector'] }, 'These <b>10 stocks</b>.', false)).toBe('Column <b>Sector</b> removed. The stocks are the same: <b>10 stocks</b>.'); expect(changed({ added: [], removed: [] }, 'Ada 3.', true)).toContain('Kolom itu sudah ada.') });
  it('goes to the Screener with the screen', () => { expect(forScreener(of(cols, told)).cols).toEqual(cols); expect(forScreener(of()).cols).toBeUndefined() });
});
