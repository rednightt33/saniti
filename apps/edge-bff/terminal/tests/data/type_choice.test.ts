// EXEC-CHART-PATTERNS T-R1, T-R2 (the user 2026-12-18; mockup v2 verification/pattern_scan/mockup_i68_settings_v2.html): the
// registry's list of ticks (type "types"), its quick choice, the legend's words and the reading of an older registry's
// choices (data/typeChoice.ts), on I68's own registry entry as it is on disk.
// @ts-expect-error: the Terminal's tsconfig has no Node types; vitest runs in Node
import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { columnOf, groupState, hiddenSet, migrateParams, quickChoices, quickOf, quickValue, setTypes, shownCount, titleValue, typesOf } from '../../src/data/typeChoice';
import { titleParams, titled } from '../../src/data/specFormat';
import { PATTERN_TYPES } from '../../../chartpatterns/src/types';
import { FAMS, PATTERNS } from '../../../pattern_scan/src/model';

/* the registry as it is on disk: the test build's import keeps only the released items (shared/release-filter.mjs) */
const REG = JSON.parse(readFileSync(new URL('../../src/data/indRegistry.json', import.meta.url), 'utf8')) as any[];
const I68 = REG.find(r => r.id === 'I68'), P = I68.params as any[], TYPES = P.find(q => q.type === 'types');
const BULL = columnOf(TYPES, 0), BEAR = columnOf(TYPES, 1);
const defaults = Object.fromEntries(P.map(q => [q.k, q.def]));
/** the legend as the Terminal writes it (app/indicators.ts regDef `title`) */
const legend = (p: Record<string, unknown>) => titled(I68.short, titleParams(P).map(q => titleValue(q, p[q.k])));

describe('I68 Patterns: the list is the engine\'s 36 types in the Pattern Scan page\'s 7 families (CP73 A)', () => {
  it('every type of the engine once, none other, each with its name', () => {
    expect([...typesOf(TYPES)].sort()).toEqual([...PATTERN_TYPES].sort());
    expect(new Set(typesOf(TYPES)).size).toBe(36);
    for(const t of PATTERN_TYPES) expect(TYPES.names[t]).toBeTruthy();
  });
  it('the families and their order are the heatmap\'s; Bullish in the first column, Bearish in the second', () => {
    expect(TYPES.groups.map((g: any) => g.label)).toEqual([...FAMS]);
    for(const g of TYPES.groups) for(const t of g.rows.flat()) expect(PATTERNS.find(x => x.k === t)!.g).toBe(g.label);
    expect(BULL.every(t => PATTERNS.find(x => x.k === t)!.d === 1)).toBe(true);
    expect(BEAR.every(t => PATTERNS.find(x => x.k === t)!.d === -1)).toBe(true);
    expect(TYPES.cols.map((c: any) => c.label)).toEqual(['Bullish', 'Bearish']);
  });
  it('everything ticked by default', () => {
    expect(TYPES.def).toEqual([]);
    expect(shownCount(TYPES, TYPES.def)).toBe(36);
  });
});

describe('the quick choice All · Bullish · Bearish · None (replaces Direction)', () => {
  it('its four choices, in the mockup\'s order', () => {
    expect(quickChoices(TYPES).map(c => c.label)).toEqual(['All', 'Bullish', 'Bearish', 'None']);
  });
  it('each choice gives its ticks, and the ticks read back as that choice', () => {
    expect(quickValue(TYPES, 'all')).toEqual([]);
    expect(new Set(quickValue(TYPES, 'col0'))).toEqual(new Set(BEAR));
    expect(new Set(quickValue(TYPES, 'col1'))).toEqual(new Set(BULL));
    expect(quickValue(TYPES, 'none').length).toBe(36);
    for(const c of quickChoices(TYPES)) expect(quickOf(TYPES, quickValue(TYPES, c.id))).toBe(c.id);
  });
  it('a choice of its own is none of them', () => {
    expect(quickOf(TYPES, ['double_top'])).toBe('');
    expect(quickOf(TYPES, [...BEAR, 'double_bottom'])).toBe('');
  });
});

describe('ticking a type or a family', () => {
  const rev = TYPES.groups.find((g: any) => g.label === 'Reversal');
  it('a family box ticks or unticks its six types; it is mixed while some are ticked', () => {
    const off = setTypes(TYPES, [], rev.rows.flat(), false);
    expect(new Set(off)).toEqual(new Set(rev.rows.flat()));
    expect(groupState(rev, hiddenSet(TYPES, off))).toBe('none');
    const one = setTypes(TYPES, off, ['double_bottom'], true);
    expect(groupState(rev, hiddenSet(TYPES, one))).toBe('some');
    expect(shownCount(TYPES, one)).toBe(31);
    expect(groupState(rev, hiddenSet(TYPES, setTypes(TYPES, one, rev.rows.flat(), true)))).toBe('all');
  });
  it('a new array each time, in the list\'s order; a type the list does not hold is ignored', () => {
    const v: string[] = [];
    const w = setTypes(TYPES, v, ['double_top', 'bullish_flag'], false);
    expect(v).toEqual([]);
    expect(w).toEqual(['bullish_flag', 'double_top']);
    expect(shownCount(TYPES, ['not_a_type', 'double_top'])).toBe(35);
  });
});

describe('the legend: "Chart Patterns (<Show>[, <Status>], <N> of 36, <profile>)"', () => {
  it('the defaults: Every pattern, all 36, Strict, no Status word', () => {
    expect(defaults.show).toBe('Every pattern');
    expect(defaults.status).toBe('All');
    expect(legend(defaults)).toBe('Chart Patterns (Every pattern, 36 of 36, Strict)');
  });
  it('a Status other than All and the count of the ticked types', () => {
    expect(legend({ ...defaults, status: 'Reached', hidden_types: ['double_top', 'triple_top', 'head_and_shoulders', 'rising_wedge', 'rectangle_down'] }))
      .toBe('Chart Patterns (Every pattern, Reached, 31 of 36, Strict)');
    expect(legend({ ...defaults, show: 'Recent, one per move', status: 'Failed', hidden_types: BEAR, profile: 'Loose' }))
      .toBe('Chart Patterns (Recent, one per move, Failed, 18 of 36, Loose)');
  });
});

describe('an entry saved before T-R1 and T-R2 (Direction, Show "Active only") reads as what it meant (the registry\'s `was`)', () => {
  const OLD = { show: 'Recent, one per move', direction: 'All', textbook_only: false, profile: 'Strict' };
  it('Direction Bullish: the bearish types unticked, Direction gone', () => {
    const p = migrateParams({ ...OLD, direction: 'Bullish' }, P);
    expect(new Set(p.hidden_types as string[])).toEqual(new Set(BEAR));
    expect('direction' in p).toBe(false);
    expect(quickOf(TYPES, p.hidden_types)).toBe('col0');
  });
  it('Direction Bearish: the bullish types unticked; Direction All: everything ticked', () => {
    expect(new Set(migrateParams({ ...OLD, direction: 'Bearish' }, P).hidden_types as string[])).toEqual(new Set(BULL));
    const all = migrateParams(OLD, P);
    expect('direction' in all).toBe(false);
    expect(all.hidden_types).toBeUndefined();
  });
  it('Show "Active only": Recent, one per move with Status Active', () => {
    const p = migrateParams({ ...OLD, show: 'Active only', direction: 'Bearish' }, P);
    expect(p.show).toBe('Recent, one per move');
    expect(p.status).toBe('Active');
    expect(legend({ ...defaults, ...p })).toBe('Chart Patterns (Recent, one per move, Active, 18 of 36, Strict)');
  });
  it('an entry of today\'s form is unchanged (a saved choice is never overwritten)', () => {
    const now = { show: 'Every pattern', status: 'Failed', textbook_only: true, hidden_types: ['double_top'], profile: 'Loose' };
    expect(migrateParams(now, P)).toEqual(now);
    expect(migrateParams({ ...now, direction: 'Bullish' }, P).hidden_types).toEqual(['double_top']);
  });
  it('the old values are no choice of today\'s registry', () => {
    expect(P.find(q => q.k === 'show').opts).not.toContain('Active only');
    expect(P.some(q => q.k === 'direction')).toBe(false);
  });
  it('a registry without `was` changes nothing; a saved entry is not changed in place', () => {
    const o = { a: 1 };
    expect(migrateParams(o, [{ k: 'a', type: 'integer' }])).toEqual(o);
    expect(migrateParams(o, undefined)).toEqual(o);
    const old = { ...OLD, direction: 'Bullish' };
    migrateParams(old, P);
    expect(old.direction).toBe('Bullish');
  });
});
