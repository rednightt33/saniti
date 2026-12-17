/* EXEC-TERMINAL-REFINE R18 (the user 2026-12-15: "Misalkan average directional index. Ini kan singkatannya ADX. Kalau saya
   klik ADX, maka indikatornya tidak appear ... Ini berlaku di screener, terminal, dan backtest indicator search ya"): the
   condition window's search (src/cwsearch.ts) is the one shared with the Terminal and the Screener
   (shared/indicator-search.ts), over the rows the window lists: the Backtest presets and the Screener catalog (the fixture's,
   the worker's view of the generated registry), each catalog row by the Screener's own words of its entry. */
import { beforeAll, describe, expect, it } from 'vitest';
import type { CatalogResponse } from '../../screener/src/core/contract.ts';
import { entriesOf } from '../../screener/src/entries.ts';
import { rowSearch, searchIds, type SearchRow } from '../src/cwsearch.ts';
import { LEGACY as CATALOG } from '../src/core/catalog.ts';
import { screenerCatalog } from './screener-catalog.ts';

const ORD = ['Backtest', 'Trend', 'Momentum', 'Volatility', 'Volume', 'PriceVolume', 'Technical', 'Candlestick', 'Flow', 'Fundamental'];
const NAME: Record<string, string> = { Backtest: 'Backtest presets', Flow: 'Flow & bandarmology', Candlestick: 'Candlestick patterns', PriceVolume: 'Price & volume' };
let R: SearchRow[];
beforeAll(async () => {
  const es = entriesOf(await screenerCatalog() as CatalogResponse);
  // the window's rows as condwin.ts rows() makes them: the presets, then every catalog entry with its condition names
  R = [...Object.values(CATALOG).map(e => ({ n: e.label, c: '', ds: e.desc, g: 'Backtest', opts: e.ops.map(o => [o, o, true] as const) })),
    ...es.map(e => ({ n: e.label, c: e.key, ds: e.desc, g: ORD.includes(e.group) ? e.group : 'Technical', e, opts: e.opts.map(o => [o.key, o.label, true] as const) }))];
});
const byGroup = (a: number, b: number) => ORD.indexOf(R[a].g) - ORD.indexOf(R[b].g) || a - b;
const find = (q: string, order = byGroup) => { const ix = rowSearch(g => NAME[g] ?? g); return searchIds(R, R.map((_, i) => i), q, ix, order).map(i => R[i].c || R[i].n) };

describe('the condition window\'s search', () => {
  it('ADX, its short name and its initials put Average Directional Index first, whatever the sort', () => {
    // the Backtest's own preset named ADX is an exact match too, and the window lists its presets first
    expect(find('ADX').slice(0, 2)).toEqual(['ADX', 'I07']);
    expect(find('adx', (a, b) => R[a].n.localeCompare(R[b].n)).slice(0, 2)).toEqual(['ADX', 'I07']);
    for (const q of ['DMI', 'adi', 'average directional']) expect(find(q)[0], q).toBe('I07');
  });
  it('other abbreviations: RSI, MACD, OBV, VWAP, ATR; a Backtest preset by its words', () => {
    expect(find('rsi').slice(0, 2)).toEqual(['RSI', 'I13']);
    expect(find('macd').slice(0, 2)).toEqual(['MACD', 'I06']);
    expect(find('obv')[0]).toBe('I40');
    expect(find('vwap')[0]).toBe('I43');
    expect(find('atr')[0]).toBe('I30');
    expect(find('broker net')).toContain('Broker net buy');
  });
  it('a typing slip on a longer word, after the exact and prefix matches', () => {
    expect(find('stochastik')).toContain('I15');
    expect(find('bolinger')).toEqual(expect.arrayContaining(['I27', 'I28', 'I29']));
  });
  it('what must not match: "rsi" never lists Net Buy Persistence, a short code one letter away and gibberish list nothing', () => {
    expect(find('rsi').some(k => R.find(r => (r.c || r.n) === k)!.n.includes('Persistence'))).toBe(false);
    expect(find('dmx')).toEqual([]);
    expect(find('xyzzy')).toEqual([]);
  });
  it('with no query the rows keep the order chosen', () => {
    expect(find('').length).toBe(R.length);
    expect(find('')[0]).toBe(R[0].n);
  });
});
