/* EXEC-TERMINAL-REFINE R18 (the user 2026-12-15: "saat ini search indicator tidak bisa menggunakan search by keyword atau
   berdasarkan singkatan. Misalkan average directional index. Ini kan singkatannya ADX. Kalau saya klik ADX, maka
   indikatornya tidak appear ... Ini berlaku di screener, terminal, dan backtest indicator search ya"): the one indicator
   search (shared/indicator-search.ts), its rules on their own, then through the Screener's "Add a condition" over the
   fixture's catalog (the worker's view of the generated registry). The Terminal's menu is tested over its registries
   (terminal/tests/data/ind_menu.test.ts), the Backtest's window over the same catalog (backtest/tests/cwsearch.test.ts). */
import { beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { RANK, compact, oneSlip, rankSearch, searchIndex, searchRank, wordsOf } from '../../../shared/indicator-search.ts';
import type { CatalogResponse } from '../../src/core/contract.ts';
import { entriesOf, entrySearch, matches } from '../../src/entries.ts';
import { ctx, freshUniverse, S } from '../../src/state.ts';
import { ALL, listItems, resetRules } from '../../src/add-condition.ts';
import { fixtureApi } from '../fixture/api.ts';

const ADX = searchIndex({ name:'Average Directional Index', short:'DMI', id:'I07', key:'adx', outputs:['ADX', '+DI', '−DI'], synonyms:['DMI', 'trend'], groups:['Trend'], text:['Trend strength with the directional lines.'] });
const RSI = searchIndex({ name:'Relative Strength Index', short:'RSI', id:'I13', key:'rsi', outputs:['RSI'], groups:['Momentum'] });
const PERS = searchIndex({ name:'Net Buy Persistence · Cohort', id:'FL12', groups:['Net Flow', 'Flow'] });
const ROC = searchIndex({ name:'Rate of Change', short:'ROC', id:'I17', key:'roc', groups:['Momentum'] });
const BB = searchIndex({ name:'Bollinger Bands', short:'BB', id:'I27', key:'bollinger', outputs:['Upper', 'Basis', 'Lower'], groups:['Volatility'] });
const STOCH = searchIndex({ name:'Stochastic Oscillator', short:'Stoch', id:'I15', key:'stochastic', outputs:['%K', '%D'], groups:['Momentum'] });

describe('the words', () => {
  it('folds case, accents and signs; a sign alone is no word', () => {
    expect(wordsOf('Elder’s Force Index')).toEqual(['elder', 's', 'force', 'index']);
    expect(compact('+DI')).toBe('di');
    expect(compact('−DI')).toBe('di');
    expect(compact('Stoch RSI')).toBe('stochrsi');
    expect(wordsOf('  %  ')).toEqual([]);
  });
  it('one typing slip: a letter wrong, missing or added, or two neighbours swapped; never two slips', () => {
    expect(oneSlip('stochastik', 'stochastic')).toBe(true);    // wrong
    expect(oneSlip('bolinger', 'bollinger')).toBe(true);        // missing
    expect(oneSlip('momenntum', 'momentum')).toBe(true);        // added
    expect(oneSlip('stohcastic', 'stochastic')).toBe(true);     // swapped
    expect(oneSlip('stohcastik', 'stochastic')).toBe(false);    // two slips
    expect(oneSlip('volume', 'volatility')).toBe(false);
  });
});

describe('the ranks (exact, initials, prefix, group, similar, text)', () => {
  it('ADX finds Average Directional Index exactly: by the name of its line and its key, as DMI by its short name', () => {
    expect(searchRank(ADX, 'ADX')).toBe(RANK.exact);
    expect(searchRank(ADX, 'adx')).toBe(RANK.exact);
    expect(searchRank(ADX, 'dmi')).toBe(RANK.exact);
    expect(searchRank(ADX, '+DI')).toBe(RANK.exact);
    expect(searchRank(ADX, 'I07')).toBe(RANK.exact);
    expect(searchRank(ADX, 'average directional index')).toBe(RANK.exact);
  });
  it('the initials of the name: ADI, RSI, ROC (with or without "of"), BB', () => {
    expect(searchRank(ADX, 'adi')).toBe(RANK.initials);
    expect(searchRank(ROC, 'rc')).toBe(RANK.initials);
    expect(searchRank(BB, 'bb')).toBe(RANK.exact);              // its short name is BB as well
    expect(searchRank(searchIndex({ name:'On-Balance Volume' }), 'obv')).toBe(RANK.initials);
    expect(searchRank(searchIndex({ name:'Moving Average Convergence Divergence' }), 'ma')).toBe(RANK.prefix);   // the start of the initials
  });
  it('the start of a word, for every word of the query, in any order', () => {
    expect(searchRank(ADX, 'direc')).toBe(RANK.prefix);
    expect(searchRank(ADX, 'average dir')).toBe(RANK.prefix);
    expect(searchRank(ADX, 'index aver')).toBe(RANK.prefix);
    expect(searchRank(STOCH, 'osc')).toBe(RANK.prefix);
  });
  it('a word of the group comes after the name\'s words; then a typing slip; then the text', () => {
    expect(searchRank(ADX, 'trend')).toBe(RANK.exact);          // a synonym
    expect(searchRank(RSI, 'momentum')).toBe(RANK.group);
    expect(searchRank(STOCH, 'stochastik')).toBe(RANK.similar);
    expect(searchRank(STOCH, 'stohc')).toBe(RANK.similar);      // a slip in a word still being typed
    expect(searchRank(BB, 'bolinger')).toBe(RANK.similar);
    expect(searchRank(ADX, 'averge directional')).toBe(RANK.similar);
    expect(searchRank(ADX, 'strength')).toBe(RANK.text);
  });
  it('what must not match: a word inside a word, a short code one letter away, a word two slips away, nothing typed', () => {
    expect(searchRank(PERS, 'rsi')).toBe(0);                    // QA round 3: "rsi" does not find "Persistence"
    expect(searchRank(PERS, 'pers')).toBe(RANK.prefix);
    expect(searchRank(ADX, 'dmx')).toBe(0);                     // a slip only on a word of five letters or more
    expect(searchRank(RSI, 'rsx')).toBe(0);
    expect(searchRank(STOCH, 'stohcastik')).toBe(0);
    expect(searchRank(ADX, 'xyzzy')).toBe(0);
    expect(searchRank(ADX, 'average volume')).toBe(0);          // every word of the query must match
    expect(searchRank(ADX, '')).toBe(0);
  });
  it('orders the rows best first and keeps the page\'s order inside a rank; an empty query keeps every row', () => {
    const rows = [PERS, RSI, STOCH, ADX];
    expect(rankSearch(rows, 'rsi', x => x)).toEqual([RSI]);
    expect(rankSearch(rows, 'momentum', x => x)).toEqual([RSI, STOCH]);
    expect(rankSearch([RSI, ADX], 'trend', x => x)).toEqual([ADX]);
    expect(rankSearch(rows, '  ', x => x)).toEqual(rows);
  });
});

describe('the Screener\'s Add a condition (the fixture catalog)', () => {
  let catalog: CatalogResponse;
  beforeAll(async () => { const c = await fixtureApi().catalog(null); if (c.status !== 200) throw new Error('fixture catalog'); catalog = c.body });
  beforeEach(() => {
    ctx.catalog = catalog; ctx.entries = entriesOf(catalog); ctx.byKey = new Map(ctx.entries.map(e => [e.key, e]));
    ctx.metrics = []; S.universe = freshUniverse(); S.cards = []; S.errors = {}; resetRules();
  });
  const keys = (q: string, sort: 'group' | 'az' = 'group') => listItems(q, ALL, sort).map(it => it.key);
  it('ADX, adx and ADI put Average Directional Index first, whatever the sort', () => {
    for (const q of ['ADX', 'adx', 'adi', 'DMI', 'average directional']) expect(keys(q)[0], q).toBe('I07');
    expect(keys('adx', 'az')[0]).toBe('I07');
  });
  it('other short names and initials: RSI, MACD, OBV, VWAP, CCI, MFI', () => {
    expect(keys('rsi')[0]).toBe('I13');
    expect(keys('macd')[0]).toBe('I06');
    expect(keys('obv')[0]).toBe('I40');
    expect(keys('vwap')[0]).toBe('I43');
    expect(keys('cci')[0]).toBe('I19');
    expect(keys('mfi')).toContain('I47');
  });
  it('a typing slip finds the indicator after the exact and prefix matches', () => {
    expect(keys('stochastik')).toEqual(expect.arrayContaining(['I15']));
    expect(keys('bolinger')).toEqual(expect.arrayContaining(['I27', 'I28', 'I29']));
    expect(keys('momentun')).toContain('I18');
  });
  it('what must not match: "rsi" never lists Net Buy Persistence, gibberish lists nothing', () => {
    expect(listItems('rsi', ALL, 'group').some(it => /Persistence/.test(it.label))).toBe(false);
    expect(keys('xyzzy')).toEqual([]);
    expect(keys('qqqq zzzz')).toEqual([]);
  });
  it('the group heading still finds its indicators ("candlestick", "momentum"), and matches() follows the same rule', () => {
    expect(listItems('candlestick', ALL, 'group').length).toBeGreaterThan(5);
    expect(listItems('momentum', ALL, 'group').some(it => it.key === 'I13')).toBe(true);
    const adx = ctx.byKey.get('I07')!;
    expect(matches(adx, 'adx')).toBe(true);
    expect(matches(adx, 'dmx')).toBe(false);
    expect(searchRank(entrySearch(adx), 'adx')).toBe(RANK.exact);
  });
});
