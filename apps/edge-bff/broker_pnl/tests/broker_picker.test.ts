/* UD162: the shared broker picker's pure parts (shared/broker-picker.ts) and how the Broker P&L page turns its result into
   filters (model.ts brokerProfile, brkFilters, brkPick, bclOf). The picker's clicks are checked by the look check (F5, BP1). */
import { describe, expect, it } from 'vitest';
import * as M from '../src/model.ts';
import { byCode, classKeys, pickList, pickSummary, type PickBroker } from '../../shared/broker-picker.ts';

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
    // UD188 (the user 2026-12-10: "chosen +1 ... kalau kita semakin banyak pilih, maka pil akan semakin lebar"): the
    // first code and how many more; the whole list on the hover
    expect(pickSummary(M.brkPick({ brk: f.brk as string[], bcl: '' }))).toBe('BK +1');
    expect(pickList(M.brkPick({ brk: f.brk as string[], bcl: '' }))).toBe('BK · Foreign, XL · Domestic');
    expect(pickSummary({ cls: null, sides: [], keys: ['BK-D', 'BK-F'] })).toBe('BK · Domestic + Foreign');
  });
  it('keeps the pill as short with many brokers as with two (UD188), the hover naming each', () => {
    const keys = ['XA-D', 'XL-F', 'AK-D', 'AK-F', 'BK-F', 'CC-D'];
    expect(pickSummary({ cls: null, sides: [], keys })).toBe('AK +4');
    expect(pickSummary({ cls: null, sides: [], keys: ['XA-D', 'XL-D'] }).length).toBe(pickSummary({ cls: null, sides: [], keys }).length);
    expect(pickList({ cls: null, sides: [], keys })).toBe('AK · Domestic + Foreign, BK · Foreign, CC · Domestic, XA · Domestic, XL · Foreign');
    expect(pickList({ cls: 'inst', sides: ['F'], keys: [] })).toBe('Institutional-heavy · Foreign');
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

describe('UD188: the brokers chosen without a trade or a position in the period (UD165 b\'s greyed switches undone)', () => {
  const cols = ['ticker', 'broker', 'investor_type', 'buy_lots', 'sell_lots', 'inv_lots'];
  const ans = { columns: cols, rows: [['AAAA', 'AK', 'D', 5, 0, 0], ['BBBB', 'AK', 'F', 0, 0, 12], ['AAAA', 'BK', 'F', 0, 0, 0], ['BBBB', 'XL', 'D', 0, 3, 0]] };
  it('reads the sides that bought, sold or held lots from the rows the page shows (a row of zeros is none)', () => {
    expect([...M.activeSides(ans as never)].sort()).toEqual(['AK-D', 'AK-F', 'XL-D']);
    expect(M.activeSides(ans as never)).toBe(M.activeSides(ans as never));   // once per answer
    expect(M.activeSides(null).size).toBe(0);
  });
  it('names each one chosen by hand; a class only when none of its members has one', () => {
    const act = M.activeSides(ans as never);
    expect(M.absentSides({ brk: ['AK-D', 'BK-F', 'ZZ-D'], bcl: '' }, act)).toEqual(['BK-F', 'ZZ-D']);
    expect(M.absentSides({ brk: ['AK-D', 'XL-D'], bcl: '' }, act)).toEqual([]);
    expect(M.absentSides({ brk: ['AK-F', 'BK-F'], bcl: 'inst:F' }, act)).toEqual([]);             // a quiet member of a class
    expect(M.absentSides({ brk: ['BK-F', 'ZZ-F'], bcl: 'inst:F' }, act)).toEqual(['BK-F', 'ZZ-F']); // the whole class quiet
  });
});
