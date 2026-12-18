// UI_TABLES_LAYOUT.md T9 (EXEC-IR-TIDY, the user 2026-12-11): the shared header sort, multiple (the default) and single
// (the same rule as the Leaderboard tables' sortClick: leaderboard/tests/table_sort_shared.test.ts).
import { describe, expect, it } from 'vitest';
import { orderRows, sortClick, sortMark, sortNote, sortRows, type SortKey } from '../../../shared/table-sort';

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
    // net ↓ ranks XL and AK 1, ZP 3; b ↑ ranks AK 1, XL 2, ZP 3: sums AK 2, XL 3, ZP 6
    expect(sortRows(rows, [{ k:'net', dir:-1 }, { k:'b', dir:1 }]).map(r => r.b)).toEqual(['AK', 'XL', 'ZP']);
    expect(sortMark([{ k:'net', dir:-1 }], 'net')).toBe(' ▼');
    expect(sortMark([{ k:'net', dir:-1 }, { k:'b', dir:1 }], 'b')).toBe(' ▲2');
    expect(sortMark([{ k:'net', dir:-1 }], 'b')).toBe('');
    expect(sortNote([{ k:'net', dir:-1 }, { k:'sh', dir:-1 }], k => ({ net:'Net', sh:'Share' } as any)[k])).toBe('Ranked by Net ↓ + Share ↓');
    expect(sortNote([{ k:'net', dir:-1 }], k => k)).toBe('');
  });
  /* UD250 (the user 2026-12-14: "ketika kita klik sort yang kedua, tidak ada reaksi di tablenya, while seharusnya dia juga
     take into account kolom kedua"; "Coba opsi A dulu"): with figures that never tie, a second key under the old rule only
     broke ties and the table stood still; the ranks of both columns now count */
  it('two keys: every column counts by its rank, the second moves a table whose first column never ties', () => {
    const rows = [{ t:'A', net:900, chg:-3 }, { t:'B', net:800, chg:5 }, { t:'C', net:700, chg:4 }, { t:'D', net:100, chg:6 }];
    expect(sortRows(rows, [{ k:'net', dir:-1 }]).map(r => r.t)).toEqual(['A', 'B', 'C', 'D']);
    // net ↓: A1 B2 C3 D4; chg ↓: D1 B2 C3 A4; sums A5 B4 C6 D5: B, then A and D (5, A first by net), then C
    expect(sortRows(rows, [{ k:'net', dir:-1 }, { k:'chg', dir:-1 }]).map(r => r.t)).toEqual(['B', 'A', 'D', 'C']);
    // three keys add three ranks; a key turned round changes its ranks
    expect(sortRows(rows, [{ k:'net', dir:-1 }, { k:'chg', dir:1 }]).map(r => r.t)).toEqual(['A', 'B', 'C', 'D']);
  });
  it('equal values share a rank; a row the page puts last (a missing value) ranks last in that column', () => {
    const rows = [{ t:'A', v:null as number | null, w:1 }, { t:'B', v:2, w:3 }, { t:'C', v:2, w:2 }, { t:'D', v:1, w:4 }];
    const cmpKey = (a: typeof rows[number], b: typeof rows[number], { k, dir }: SortKey) => {
      const x = (a as any)[k], y = (b as any)[k]; if (x == null || y == null) return x == null && y == null ? 0 : x == null ? 1 : -1; return (x - y) * dir };
    // v ↓: B1 C1 D3 A4; w ↑: A1 C2 B3 D4; sums C3 B4 A5 D7
    expect(orderRows(rows, [{ k:'v', dir:-1 }, { k:'w', dir:1 }], cmpKey).map(r => r.t)).toEqual(['C', 'B', 'A', 'D']);
    expect(orderRows(rows, [], cmpKey)).toEqual(rows);
  });
});
