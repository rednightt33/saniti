// UI_TABLES_LAYOUT.md T9 (EXEC-IR-TIDY, the user 2026-12-11) and EXEC-UI-CONSISTENCY decision 1A (the user 2026-12-12:
// "1A"): every Leaderboard table sorts its headers with EDGE's one rule, shared/table-sort.ts, in its default mode,
// multiple; the page keeps no copy of the rule, the mark or the note (src/table.ts takes all three from there).
import { describe, expect, it } from 'vitest';
import { sortClick, sortMark, sortNote, type SortKey } from '../../shared/table-sort.ts';

import table from '../src/table.ts?raw';
import model from '../src/model.ts?raw';
import cards from '../src/cards.ts?raw';
import windows from '../src/windows.ts?raw';
import panels from '../src/panels.ts?raw';
import app from '../src/app.ts?raw';

describe('the Leaderboard tables sort with the shared rule', () => {
  it('click by click (LB-I56): a figure highest first, a name A-Z, again turns it round, a third click removes it; at most three keys', () => {
    const seq: [string, boolean, SortKey[]][] = [
      ['net', false, [{ k: 'net', dir: -1 }]],
      ['t', true, [{ k: 'net', dir: -1 }, { k: 't', dir: 1 }]],
      ['net', false, [{ k: 'net', dir: 1 }, { k: 't', dir: 1 }]],
      ['v', false, [{ k: 'net', dir: 1 }, { k: 't', dir: 1 }, { k: 'v', dir: -1 }]],
      ['p', false, [{ k: 't', dir: 1 }, { k: 'v', dir: -1 }, { k: 'p', dir: -1 }]],
      ['t', true, [{ k: 't', dir: -1 }, { k: 'v', dir: -1 }, { k: 'p', dir: -1 }]],
      ['t', true, [{ k: 'v', dir: -1 }, { k: 'p', dir: -1 }]],
    ];
    let s: SortKey[] = [];
    for (const [k, text, want] of seq) { s = sortClick(s, k, text); expect(s).toEqual(want) }
  });
  it('the mark and the note: ▼/▲ after the label, the rank with two keys or more; none on an unsorted header', () => {
    expect(sortMark([{ k: 'net', dir: -1 }], 'net')).toBe(' ▼');
    expect(sortMark([{ k: 'net', dir: -1 }, { k: 't', dir: 1 }], 't')).toBe(' ▲2');
    expect(sortMark([{ k: 'net', dir: -1 }], 'v')).toBe('');
    expect(sortNote([{ k: 'net', dir: -1 }, { k: 't', dir: 1 }], k => ({ net: 'Net 5D', t: 'Ticker' } as Record<string, string>)[k])).toBe('Sorted by Net 5D ↓, then Ticker ↑');
  });
  it('the page keeps no copy of the rule, the mark or the note', () => {
    expect(table).toMatch(/import \{ sortClick, sortMark, sortNote, type SortKey \} from '\.\.\/\.\.\/shared\/table-sort\.ts'/);
    expect(table).not.toMatch(/' ▼'|' ▲'/);
    expect(model).not.toMatch(/function sortClick|interface SortKey/);
    for (const f of [cards, windows, panels, app]) expect(f).not.toMatch(/function sortClick|' ▼'|' ▲'/);
  });
});
