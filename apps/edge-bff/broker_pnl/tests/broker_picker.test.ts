/* UD162: the shared broker picker's pure parts (shared/broker-picker.ts) and how the Broker P&L page turns its result into
   filters (model.ts brokerProfile, brkFilters, brkPick, bclOf). The picker's clicks are checked by the look check (F5, BP1). */
import { describe, expect, it } from 'vitest';
import * as M from '../src/model.ts';
import { byCode, classKeys, pickSummary, type PickBroker } from '../../shared/broker-picker.ts';

const PROF: PickBroker[] = [
  { code: 'AK', name: 'UBS Sekuritas', cls: 'inst' }, { code: 'BK', name: 'J.P. Morgan', cls: 'inst' },
  { code: 'XL', name: 'Stockbit', cls: 'ret' }, { code: 'ZZ', name: 'ZZ', cls: null },
];

describe('the meta broker_profile', () => {
  it('is read by position against the meta brokers, in the page\'s order; a missing one is the code without a class', () => {
    const meta = { brokers: ['XL', 'AK', 'ZZ', 'BK'], broker_profile: { name: ['Stockbit', 'UBS Sekuritas', null, 'J.P. Morgan'], cls: ['ret', 'inst', 'weird', 'inst'] } };
    expect(M.brokerProfile(meta, ['AK', 'BK', 'XL', 'ZZ'])).toEqual(PROF);
  });
  it('is absent in an older publication: codes only, no class chips', () => {
    const u = M.brokerProfile({ brokers: ['AK', 'BK'] }, ['AK', 'BK']);
    expect(u).toEqual([{ code: 'AK', name: 'AK', cls: null }, { code: 'BK', name: 'BK', cls: null }]);
  });
});

describe('the picker\'s result as filters', () => {
  it('a class becomes every member\'s sides of the types chosen, the class kept for its words, Investor type All', () => {
    const f = M.brkFilters({ cls: 'inst', sides: ['F'], keys: [] }, PROF);
    expect(f).toEqual({ brk: ['AK-F', 'BK-F'], bcl: 'inst:F', typ: 'all' });
    expect(M.brkPick({ brk: f.brk as string[], bcl: f.bcl as string })).toEqual({ cls: 'inst', sides: ['F'], keys: [] });
    expect(pickSummary(M.brkPick({ brk: f.brk as string[], bcl: f.bcl as string }))).toBe('Institutional-heavy · Foreign');
  });
  it('brokers picked one by one keep their own investor types (BK Foreign + XL Domestic in one selection)', () => {
    const f = M.brkFilters({ cls: null, sides: ['D', 'F'], keys: ['XL-D', 'BK-F', 'BK-F'] }, PROF);
    expect(f).toEqual({ brk: ['BK-F', 'XL-D'], bcl: '', typ: 'all' });
    expect(pickSummary(M.brkPick({ brk: f.brk as string[], bcl: '' }))).toBe('BK, XL');
    expect(pickSummary({ cls: null, sides: [], keys: ['BK-D', 'BK-F'] })).toBe('BK · Domestic + Foreign');
  });
  it('nothing chosen is every broker, and leaves the Investor type as it was', () => {
    expect(M.brkFilters({ cls: null, sides: ['D', 'F'], keys: [] }, PROF)).toEqual({ brk: [], bcl: '' });
  });
  it('a class choice of another shape is not a class', () => {
    for (const v of ['', 'inst', 'inst:', 'inst:X', 'gold:DF', 'inst:FD']) expect(M.bclOf(v)).toBeNull();
    expect(M.bclOf('niche:DF')).toEqual({ cls: 'niche', sides: ['D', 'F'], keys: [] });
  });
  it('a whole class fits the aggregate route (MAX_BROKERS 240, UD162): the largest class of 112 brokers is 45, 90 sides', () => {
    const many: PickBroker[] = Array.from({ length: 112 }, (_, i) => ({ code: `B${i}`, name: '', cls: i < 45 ? 'niche' : 'ret' }));
    expect(classKeys(many, 'niche', ['D', 'F']).length).toBe(90);
  });
});

describe('broker-side keys by broker', () => {
  it('groups the sides of each broker, sorted by code; another shape is left out', () => {
    expect([...byCode(['XL-D', 'BK-F', 'BK-D', 'junk', 'AK-X'])].map(([c, s]) => [c, [...s].sort()])).toEqual([['BK', ['D', 'F']], ['XL', ['D']]]);
  });
});

describe('UD165 b: the period\'s broker-sides from the meta', () => {
  it('reads each period\'s keys as a set and leaves out another shape', () => {
    const m = M.periodSides({ '3M': ['AK-D', 'BK-F', 'junk', 7], YTD: ['AK-F'], bad: 'x' });
    expect([...m.keys()]).toEqual(['3M', 'YTD']);
    expect([...(m.get('3M') as Set<string>)]).toEqual(['AK-D', 'BK-F']);
    expect(M.periodSides(null).size).toBe(0); expect(M.periodSides(['AK-D']).size).toBe(0);
  });
});
