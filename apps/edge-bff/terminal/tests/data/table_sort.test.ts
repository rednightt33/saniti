// UI_TABLES_LAYOUT.md T9 (EXEC-IR-TIDY, the user 2026-12-11): the shared header sort, multiple (the default) and single
// (the same rule as the Leaderboard tables' sortClick: leaderboard/tests/table_sort_shared.test.ts).
import { describe, expect, it } from 'vitest';
import { sortClick, sortMark, sortNote, sortRows, type SortKey } from '../../../shared/table-sort';

describe('header sort (T9)', () => {
  it('multiple: add, turn round, take out; at most three keys; figures highest first, text A-Z', () => {
    let k: SortKey[] = [];
    k = sortClick(k, 'net', false); expect(k).toEqual([{ k:'net', dir:-1 }]);
    k = sortClick(k, 'b', true); expect(k).toEqual([{ k:'net', dir:-1 }, { k:'b', dir:1 }]);
    k = sortClick(k, 'net', false); expect(k).toEqual([{ k:'net', dir:1 }, { k:'b', dir:1 }]);
    k = sortClick(k, 'net', false); expect(k).toEqual([{ k:'b', dir:1 }]);
    k = sortClick(sortClick(sortClick(k, 'x', false), 'y', false), 'z', false); expect(k.map(x => x.k)).toEqual(['x', 'y', 'z']);
  });
  it('single: a new column replaces the order; second click turns it; third gives the default back', () => {
    let k: SortKey[] = [{ k:'sh', dir:-1 }, { k:'net', dir:-1 }];
    k = sortClick(k, 'net', false, 'single'); expect(k).toEqual([{ k:'net', dir:-1 }]);
    k = sortClick(k, 'net', false, 'single'); expect(k).toEqual([{ k:'net', dir:1 }]);
    k = sortClick(k, 'net', false, 'single'); expect(k).toEqual([]);
    expect(sortClick([{ k:'net', dir:-1 }], 'b', true, 'single')).toEqual([{ k:'b', dir:1 }]);
  });
  it('rows, marks and the note', () => {
    const rows = [{ b:'XL', net:5 }, { b:'AK', net:5 }, { b:'ZP', net:-2 }];
    expect(sortRows(rows, [{ k:'net', dir:-1 }, { k:'b', dir:1 }]).map(r => r.b)).toEqual(['AK', 'XL', 'ZP']);
    expect(sortMark([{ k:'net', dir:-1 }], 'net')).toBe(' ▼');
    expect(sortMark([{ k:'net', dir:-1 }, { k:'b', dir:1 }], 'b')).toBe(' ▲2');
    expect(sortMark([{ k:'net', dir:-1 }], 'b')).toBe('');
    expect(sortNote([{ k:'net', dir:-1 }, { k:'sh', dir:-1 }], k => ({ net:'Net', sh:'Share' } as any)[k])).toBe('Sorted by Net ↓, then Share ↓');
    expect(sortNote([{ k:'net', dir:-1 }], k => k)).toBe('');
  });
});
