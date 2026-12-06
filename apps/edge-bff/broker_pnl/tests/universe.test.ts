/* The Universe filter (src/model.ts uniOptions, uniPass, stockLists; the user 2026-12-06: "boleh nggak kamu tambahkan
   filter ... by sektor, by industry, ataupun by index"): its choices come from the meta file only (a new sector,
   industry or index list is a new choice, no code names one), OR within a group and AND across the groups, a stock in no
   list matches no index choice. The control itself (pick, apply, chip, clear, the phone) is checked in the browser
   (tests/look/check.mjs, steps UF). */
import { describe, expect, it } from 'vitest';
import * as M from '../src/model.ts';
import type { Meta } from '../src/types.ts';
import { build, makeLists, LISTS_AS_OF } from './fixture/files.ts';

const meta = (stocks: [string, string, string | null][], lists: unknown): Meta => ({
  schema_version: 1, as_of: '2026-11-09', periods: [], sessions: [], brokers: [], notes: null,
  stocks: stocks.map(([t, sector, industry]) => ({ t, name: `PT ${t} Tbk`, sector, industry })), lists: lists as Meta['lists'],
});
const LISTS = { as_of: '2026-11-28', columns: ['code', 'name', 'as_of', 'tickers'], rows: [
  ['LQ45', 'LQ45', '2026-11-28', ['AAAA', 'BBBB', 'ZZZZ']], ['IDX30', 'IDX30', '2026-11-28', ['AAAA']], ['NEW1', 'A new list', '2026-11-21', ['CCCC']]] };
const U = M.universe(meta([['AAAA', 'Financials', 'Banks'], ['BBBB', 'Financials', 'Insurance'], ['CCCC', 'Energy', 'Coal'], ['DDDD', 'Energy', null], ['EEEE', 'Space Mining', 'Asteroids']], LISTS));
const pass = (picks: string[]) => [...U.info.values()].filter(s => M.uniPass(s, picks, U)).map(s => s.t);

describe('the choices come from the data', () => {
  it('lists every sector and industry of the stocks, and every index list, with how many stocks each holds', () => {
    const o = M.uniOptions(U);
    expect(o.filter(x => x.g === 'sector').map(x => [x.v, x.n])).toEqual([['Energy', 2], ['Financials', 2], ['Space Mining', 1]]);
    expect(o.filter(x => x.g === 'industry').map(x => [x.v, x.n])).toEqual([['Asteroids', 1], ['Banks', 1], ['Coal', 1], ['Insurance', 1]]);
    // the lists in the file's order, named by their name, counted on the page's stocks (ZZZZ is not one of them)
    expect(o.filter(x => x.g === 'index').map(x => [x.v, x.label, x.n])).toEqual([['LQ45', 'LQ45', 2], ['IDX30', 'IDX30', 1], ['NEW1', 'A new list', 1]]);
    expect(U.lists?.as_of).toBe('2026-11-28');
  });
  it('a new sector or list in the meta is a new choice without a code change; a meta without lists offers no index', () => {
    const u2 = M.universe(meta([['AAAA', 'Quantum', 'Qubits']], { columns: ['code', 'name', 'as_of', 'tickers'], rows: [['XYZ9', 'Brand new', null, ['AAAA']]] }));
    expect(M.uniOptions(u2).map(x => `${x.g}:${x.v}`)).toEqual(['sector:Quantum', 'industry:Qubits', 'index:XYZ9']);
    expect(u2.lists?.as_of).toBeNull();
    const u3 = M.universe(meta([['AAAA', 'Financials', 'Banks']], undefined));
    expect(u3.lists).toBeNull();
    expect(M.uniOptions(u3).some(x => x.g === 'index')).toBe(false);
    expect(M.stockLists({ columns: ['code'], rows: 'no' })).toBeNull();
  });
  it('the fixture\'s meta carries its made-up lists, read by their column names', () => {
    const B = build(), u = M.universe(B.meta);
    expect(u.lists?.as_of).toBe(LISTS_AS_OF);
    expect(u.lists?.lists.map(l => l.code)).toEqual(['LQ45', 'IDX30', 'KOMPAS100']);
    expect(makeLists(['AAAA', 'BBBB']).rows[1][3]).toEqual(['AAAA', 'BBBB']);
  });
});

describe('OR within a group, AND across the groups', () => {
  it('no pick lets every stock through', () => expect(pass([])).toEqual(['AAAA', 'BBBB', 'CCCC', 'DDDD', 'EEEE']));
  it('two sectors: either', () => expect(pass(['sector:Energy', 'sector:Space Mining'])).toEqual(['CCCC', 'DDDD', 'EEEE']));
  it('a sector and an industry: both', () => {
    expect(pass(['sector:Financials', 'industry:Banks'])).toEqual(['AAAA']);
    expect(pass(['sector:Financials', 'industry:Banks', 'industry:Insurance'])).toEqual(['AAAA', 'BBBB']);
    expect(pass(['sector:Energy', 'industry:Banks'])).toEqual([]);
  });
  it('an index: its members only; a stock in no list matches no index choice', () => {
    expect(pass(['index:LQ45'])).toEqual(['AAAA', 'BBBB']);
    expect(pass(['index:IDX30', 'index:NEW1'])).toEqual(['AAAA', 'CCCC']);
    expect(pass(['index:LQ45', 'sector:Energy'])).toEqual([]);
    expect(pass(['index:LQ45', 'industry:Insurance'])).toEqual(['BBBB']);
    expect(M.uniPass({ t: 'DDDD', sector: 'Energy', industry: null }, ['index:LQ45'], U)).toBe(false);
  });
  it('a stock without an industry matches no industry choice; an unknown group is ignored', () => {
    expect(pass(['industry:Coal'])).toEqual(['CCCC']);
    expect(pass(['colour:blue'])).toEqual(['AAAA', 'BBBB', 'CCCC', 'DDDD', 'EEEE']);
    expect(M.uniSplit('sector:Real Estate: REITs')).toEqual(['sector', 'Real Estate: REITs']);
  });
  it('is a filter of the page: the default holds no pick and Reset clears it', () => {
    expect(M.fresh().uni).toEqual([]);
    expect(M.DEF.uni).toEqual([]);
  });
});
