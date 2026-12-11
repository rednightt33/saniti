// UI_TABLES_LAYOUT.md T9 (EXEC-IR-TIDY, the user 2026-12-11): the shared header sort (shared/table-sort.ts, the Terminal's
// Institutional vs Retail window) in its default mode, multiple, is the Leaderboard's own rule click for click.
import { describe, expect, it } from 'vitest';
import { sortClick } from '../src/model.ts';
import { sortClick as shared, type SortKey } from '../../shared/table-sort.ts';

describe('shared header sort = the Leaderboard rule', () => {
  it('click for click, figures and text', () => {
    const seq: [string, boolean][] = [['a', false], ['b', true], ['a', false], ['c', false], ['d', false], ['b', true], ['b', true], ['a', false], ['c', false]];
    let s: SortKey[] = [], l: SortKey[] = [];
    for (const [c, t] of seq) { s = shared(s, c, t); l = sortClick(l, c, t); expect(s).toEqual(l) }
  });
});
