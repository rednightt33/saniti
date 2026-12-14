/* EXEC-UI-CONSISTENCY (the user 2026-12-12: "1A 3A 4 OK 5 OK 7 OK 8 OK 10 OK"): the Sector page's part of the shared
   standards that a unit test can hold. 1A: the header sort is the shared rule (shared/table-sort.ts) with the table's
   default order; 3A: a chart's selected stock opens in the Terminal from the panel's title row, no popover; 7: the
   number formats are the shared ones. The browser checks are tests/look/*.mjs. */
import { describe, expect, it } from 'vitest';
import * as M from '../src/model.ts';
import { readHash } from '../src/app.ts';
import { cloneState, DEFAULT_STATE } from '../src/ctx.ts';
import { sortLine, sortTh, termTool } from '../src/ui.ts';
import { sortClick } from '../../shared/table-sort.ts';

const DEF: M.SortKey = { k: 'r', dir: -1 };
describe('1A the header sort (UI_TABLES_LAYOUT.md T9)', () => {
  it('is the shared rule: a column added (figures highest first, text A-Z), turned round, taken out', () => {
    let k: M.SortKey[] = [];
    k = M.sortTap(k, 'x', false, DEF); expect(k).toEqual([{ k: 'x', dir: -1 }]);
    k = M.sortTap(k, 'n', true, DEF); expect(k).toEqual([{ k: 'x', dir: -1 }, { k: 'n', dir: 1 }]);
    k = M.sortTap(k, 'x', false, DEF); expect(k).toEqual([{ k: 'x', dir: 1 }, { k: 'n', dir: 1 }]);
    k = M.sortTap(k, 'x', false, DEF); expect(k).toEqual([{ k: 'n', dir: 1 }]);
    expect(M.sortTap([{ k: 'a', dir: -1 }], 'b', false, DEF)).toEqual(sortClick([{ k: 'a', dir: -1 }], 'b', false));
  });
  it('the first click on the default order\'s column turns it round (it is already shown); the third gives the default back', () => {
    let k = M.sortTap([], 'r', false, DEF); expect(k).toEqual([{ k: 'r', dir: 1 }]);
    k = M.sortTap(k, 'r', false, DEF); expect(k).toEqual([]);
    expect(M.sortKeys(k, DEF)).toEqual([DEF]);
  });
  it('a missing value goes last whichever way a column runs; equal rows keep the default order', () => {
    const rows = [{ n: 'A', x: 1, r: 1 }, { n: 'B', x: null, r: 2 }, { n: 'C', x: 3, r: 3 }, { n: 'D', x: 1, r: 4 }];
    expect(M.sortBy([...rows], [{ k: 'x', dir: -1 }], DEF).map(r => r.n)).toEqual(['C', 'D', 'A', 'B']);
    expect(M.sortBy([...rows], [{ k: 'x', dir: 1 }], DEF).map(r => r.n)).toEqual(['D', 'A', 'C', 'B']);
    expect(M.sortBy([...rows], [], DEF).map(r => r.n)).toEqual(['D', 'C', 'B', 'A']);
    expect(M.sortBy([...rows], [{ k: 'n', dir: -1 }]).map(r => r.n)).toEqual(['D', 'C', 'B', 'A']);
  });
  it('a head shows ▼/▲ and its rank only when it sorts; an unsorted head shows none', () => {
    expect(sortTh([], 'r', 'Ret', '', '', { def: DEF })).toContain('<span class="sk">▼</span>');
    expect(sortTh([], 'x', 'X', '', '', { def: DEF })).not.toContain('class="sk"');
    expect(sortTh([], 'x', 'X', '', '', { def: DEF })).toContain('aria-sort="none"');
    const two: M.SortKey[] = [{ k: 'x', dir: 1 }, { k: 'r', dir: -1 }];
    expect(sortTh(two, 'x', 'X')).toContain('<span class="sk">▲1</span>'); expect(sortTh(two, 'x', 'X')).toContain('aria-sort="ascending"');
    expect(sortTh(two, 'r', 'R')).toContain('<span class="sk">▼2</span>');
  });
  it('"Sorted by … · Clear sort" with two keys or more, "Clear sort" alone with one, else the default order\'s note', () => {
    const lab = (k: string) => ({ x: 'X', r: 'Return' } as Record<string, string>)[k];
    expect(sortLine([{ k: 'x', dir: -1 }], lab)).toBe('<span class="mss"><button class="rsr" type="button">Clear sort</button></span>');
    expect(sortLine([{ k: 'x', dir: 1 }, { k: 'r', dir: -1 }], lab)).toContain('Sorted by X ↑, then Return ↓');
    expect(sortLine([], lab, 'Order: return (default)')).toBe('<span class="mss">Order: return (default)</span>');
    expect(sortLine([], lab)).toBe('');
  });
  it('an address of the older [key, dir] levels drops them; the shared keys are kept', () => {
    const S = cloneState(DEFAULT_STATE);
    readHash(S, '#' + encodeURIComponent(JSON.stringify({ hxS: [['h2', 1]], rsS: [{ k: 'rt', dir: 1 }] })));
    expect(S.hxS).toEqual([]); expect(S.rsS).toEqual([{ k: 'rt', dir: 1 }]);
    expect(M.sortValid([{ k: 'a', dir: -1 }])).toBe(true); expect(M.sortValid([{ k: 'a', dir: 2 }])).toBe(false);
  });
});

describe('3A a chart\'s selected stock', () => {
  it('opens in the Terminal from the panel\'s title row (a tool the window moves to its frame), nothing without a selection', () => {
    const btn = '<button type="button" class="btn sm" data-tool data-term-tool="BBCA" title="Open BBCA in the Terminal">Open BBCA in Terminal</button>';
    // SECTOR-QA-20261214 C-07: the title row keeps the button's slot (a hidden twin for a wide ticker), so a selection moves nothing
    const slot = (inner: string) => `<span class="tslot"><span class="btn sm ph" aria-hidden="true">Open MMMM in Terminal</span>${inner}</span>`;
    expect(termTool('BBCA')).toBe(slot(btn));
    expect(termTool(null)).toBe(slot(''));
    expect(termTool(null)).not.toContain('data-term-tool');
  });
});

describe('7 the shared number formats', () => {
  it('points and unit-less figures are the shared percent with its unit; a colour follows the printed figure', () => {
    expect(M.pp(1.234)).toBe('+1.23 pp'); expect(M.pp(-0.001, 1)).toBe('0.0 pp'); expect(M.pctSigned(-0.001, 1)).toBe('−0.0%'); expect(M.cls(-0.001, 1)).toBe(''); expect(M.pp(0)).toBe('0.00 pp'); expect(M.pp(null)).toBe('—');
    expect(M.ppx(-12.34, 1)).toBe('−12.3'); expect(M.rp(-4.2e6)).toBe('−Rp 4.2M'); expect(M.num(1234.5, 1)).toBe('1,234.5');
  });
});
