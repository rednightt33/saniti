/* UD715 b (the user 2026-12-26: "Kerjakan pencarian koin"): the search of a new tab and the Terminal's search list the same instruments and find them by one
   rule (shared/instruments.ts), so what one of them has the other has too: the coins stood in the Terminal's alone for a day */
import { describe, expect, it } from 'vitest';
import { findInstruments, instrumentsOf, logoVersions, tickerText } from '../../../shared/instruments';
import { search } from '../../../shared/workspace-tabs';
import { rankInstruments } from '../../src/data/searchRank';
// @ts-expect-error node builtins have no types in this project (the test runs in node)
import { readFileSync } from 'node:fs';

const tickers = [{ ticker:'BTPS', name:'Bank BTPN Syariah', type:'stock', sector:'Financials', instrument:'common' }, { ticker:'LINK', name:'Link Net', type:'stock', sector:'Undefined' },
  { ticker:'XIIT', name:'Premier ETF', type:'stock', sector:null, instrument:'etf' }, { ticker:'IHSG', name:'Composite', type:'index', sector:null }, { name:'no code' }];
const bonds = [{ ticker:'US10Y', name:'United States 10 years', country:'United States' }, { ticker:'ID10Y' }];
const assets = [{ ticker:'CRYPTO:BTC', name:'Bitcoin', market:'Crypto', symbol:'BTC', venue:'Binance', pair:'BINANCE:BTCUSDT', price_decimals:2 },
  { ticker:'CRYPTO:LINK', name:'Chainlink', market:'Crypto', symbol:'LINK', venue:'Bybit', pair:'LINKUSDT', price_decimals:3 }, { ticker:'CRYPTO:SANC', name:'Sanctum', market:'Crypto', symbol:'SANC', pair:'CLOUDUSDT' },
  { ticker:'METAL:XAU', name:'Gold', market:'Metals', symbol:'XAU', venue:'OANDA', pair:'XAUUSD', price_decimals:99 }, { ticker:'BTC', name:'not a code of the door' }];
const pages = [{ key:'terminal', name:'Terminal' }, { key:'radar', name:'Radar' }, { key:'broker_pnl', name:'Broker P&L' }];
const all = instrumentsOf(tickers, bonds, assets);
const inTab = (q: string, limit?: number) => search(q, pages, all, 'terminal', limit).map(h => h.kind === 'page' ? `page ${h.page}` : h.inst.ticker);

describe('the instruments a search lists', () => {
  it('come from the published lists, each with its own market; a security without a sector says Other, never Undefined', () => {
    expect(all.slice(0, 6)).toEqual([
      { ticker:'BTPS', name:'Bank BTPN Syariah', sector:'Financials', market:'IDX · Equity', group:'IDX' }, { ticker:'LINK', name:'Link Net', sector:'Other', market:'IDX · Equity', group:'IDX' },
      { ticker:'XIIT', name:'Premier ETF', sector:'ETF', market:'IDX · ETF', group:'IDX' }, { ticker:'IHSG', name:'Composite', sector:'Index', market:'IDX · Index', group:'IDX' },
      { ticker:'US10Y', name:'United States 10 years', sector:'Fixed income', market:'Fixed income', group:'Fixed income', place:'United States' },
      { ticker:'ID10Y', name:'ID10Y', sector:'Fixed income', market:'Fixed income', group:'Fixed income' }]);
    expect(all[6]).toEqual({ ticker:'CRYPTO:BTC', name:'Bitcoin', sector:'Crypto', market:'Crypto', group:'Crypto', place:'Binance', label:'BTCUSDT', symbol:'BTC', decimals:2 });
    expect(all.map(tickerText)).toEqual(['BTPS', 'LINK', 'XIIT', 'IHSG', 'US10Y', 'ID10Y', 'BTCUSDT', 'LINKUSDT', 'CLOUDUSDT', 'XAUUSD']);
  });
  it('take another class of assets from the list alone, and decimals no price can have are none', () => {
    expect(all[9]).toEqual({ ticker:'METAL:XAU', name:'Gold', sector:'Metals', market:'Metals', group:'Metals', place:'OANDA', label:'XAUUSD', symbol:'XAU' });
    expect(inTab('gold')).toEqual(['METAL:XAU']); expect(inTab('metals')).toEqual(['METAL:XAU']);
  });
  it('are the stocks and bonds alone for an account without the asset door', () => { expect(instrumentsOf(tickers, bonds).some(i => i.label)).toBe(false) });
  it('a logo list gives the versions the image address carries', () => { expect(logoVersions([{ ticker:'CRYPTO:BTC', sha256:'0123456789abcdef' }, { ticker:'X', sha256:null }])).toEqual({ 'CRYPTO:BTC':'0123456789ab' }) });
});

describe('the search of a new tab', () => {
  it('finds a coin by its symbol, its pair and its name; a stock and a coin typed whole alike keep the list\'s order', () => {
    expect(inTab('btc')).toEqual(['CRYPTO:BTC']); expect(inTab('BTCUSDT')).toEqual(['CRYPTO:BTC']); expect(inTab('bitcoin')).toEqual(['CRYPTO:BTC']);
    expect(inTab('link')).toEqual(['LINK', 'CRYPTO:LINK']); expect(inTab('bt')).toEqual(['BTPS', 'CRYPTO:BTC']); expect(inTab('cloud')).toEqual(['CRYPTO:SANC']);
    expect(inTab('crypto:btc'), 'nobody reads a code').toEqual([]);
  });
  it('keeps its pages: a page the text names stands first, the Terminal itself only when no instrument is found', () => {
    expect(inTab('radar')).toEqual(['page radar']); expect(inTab('terminal')).toEqual(['page terminal']); expect(inTab('')).toEqual([]);
    expect(search('radar', pages, instrumentsOf([{ ticker:'RADA', name:'Radar Utama', type:'stock' }], []), 'terminal').map(h => h.kind)).toEqual(['page', 'ticker']);
  });
  it('shows a few rows, the best ones', () => {
    const many = instrumentsOf(Array.from({ length:30 }, (_, k) => ({ ticker:`AB${k}`, name:'x', type:'stock' })), [], [{ ticker:'CRYPTO:AB', symbol:'AB', pair:'ABUSDT', market:'Crypto' }]);
    const hits = search('ab', pages, many, 'terminal'); expect(hits).toHaveLength(8); expect(hits[0]).toMatchObject({ inst:{ ticker:'CRYPTO:AB' } });
  });
  it('puts what it finds in the Terminal\'s own order, whatever is typed', () => {
    const rows = all.map(({ ticker, name, sector, ...more }) => [ticker, name, sector, 0, more] as const);
    for (const q of ['b', 'link', 'usdt', 'bank', 'ind', 'crypto', 'united', 'i', 'fixed income', 'binance', 'etf']) {
      const terminal = rankInstruments(rows, q).map(r => r[0]);
      expect(terminal.length, q).toBeGreaterThan(0); expect(findInstruments(all, q, i => i).map(i => i.ticker), q).toEqual(terminal);
      expect(inTab(q, 99).filter(x => !x.startsWith('page ')), q).toEqual(terminal);
    }
  });
  it('one rule: both searches read it, neither keeps a copy', () => {
    for (const file of ['../../src/data/live.ts', '../../src/data/searchRank.ts', '../../../shared/workspace-tabs.ts'])
      expect(readFileSync(new URL(file, import.meta.url), 'utf8'), file).toMatch(/import \{[^}]*(?:instrumentsOf|findInstruments)[^}]*\} from '[./]+(?:shared\/)?instruments(?:\.ts)?'/);
  });
});
