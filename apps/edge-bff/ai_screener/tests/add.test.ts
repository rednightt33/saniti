/* The window of the "+" and the brokers chosen by their codes (src/add.ts, EXEC UD1175): what it shows before anything is typed, what a search finds and in which order, and a list of brokers in the picker's words and back. What it does on the page is in tests/test_ai_screener_browser.py; its indicators are the
   service's (apps/screener-table/tests/parts.test.ts). */
import { describe, expect, it } from 'vitest';
import { searchCache } from '../../shared/indicator-search.ts';
import type { Adds } from '../src/api.ts';
import { keysOf, listOf } from '../../shared/broker-picker.ts';
import { listed } from '../src/add.ts';
import type { Name } from '../src/names.ts';
const A: Adds = { often: ['I13', 'gone'], all: [{ i: 'I13', n: 'RSI', s: 'RSI', y: ['Relative Strength Index', 'oversold'], sub: 'Momentum' }, { i: 'I14', n: 'Stochastic RSI', s: 'Stoch RSI', y: [], sub: 'Momentum' }, { i: 'fnet', n: 'Foreign net buying', s: 'Foreign net', y: ['asing'], sub: 'Net buying' }] };
const names: Name[] = [['stock', 'BBCA', 'PT Bank Central Asia Tbk'], ['stock', 'BBRI', 'PT Bank Rakyat Indonesia Tbk'], ['stock', 'RSIX', 'PT Rsix Tbk'], ['sector', 'Energy', 'Sector'], ['sector', 'Financials', 'Sector'], ['index', 'LQ45', 'Index'], ['broker', 'AK', 'UBS'], ['preset', 'RSI below 30', 'Preset']];
const see = (q: string, kind: any = null) => { const x = listed(A, names, q, kind, () => null, searchCache((i: Adds['all'][number]) => ({ name: i.n, short: i.s, id: i.n, outputs: [], synonyms: i.y, groups: [i.sub], text: [] }))); return { ...x, t: x.html.replace(/<i class="lg[^>]*>.*?<\/i>/g, '').replace(/<[^>]+>/g, '|').replace(/\|+/g, '|') } };
describe('the window of the "+"', () => {
  it('before anything is typed: the usual ones there are, and the kinds of lists', () => { expect(see('').t).toBe('|Often used|RSI|Momentum|Market|Stocks|Sector|Index|'); expect(see('').html).toContain('data-i="I13"') });
  it('finds an indicator by any of its words and a stock or a list by its name; no broker and no preset stands there; what is no name says so', () => {
    expect(see('oversold').t).toBe('|RSI|Momentum|'); expect(see('asing').t).toContain('Foreign net buying'); expect(see('energy').found.map(x => x[1])).toEqual(['Energy']); expect(see('rsi').html.indexOf('data-i="I13"')).toBeLessThan(see('rsi').html.indexOf('data-n="0"')); expect(see('ubs').t).toBe('|No indicator, stock or list has that name.|'); expect(see('rsi').found.map(x => x[0])).toEqual(['stock']) });
  it('a name that is exactly what was typed stands first', () => { const x = see('bbca'); expect(x.html.startsWith('<button type="button" data-n="0">')).toBe(true); expect(x.found[0][1]).toBe('BBCA') });
  it('of one kind, its names alone', () => { expect(see('', 'sector').found.map(x => x[1])).toEqual(['Energy', 'Financials']); expect(see('fin', 'sector').found.map(x => x[1])).toEqual(['Financials']); expect(see('rsi', 'index').t).toBe('|Nothing has that name.|') });
});
it('a list of brokers as the picker has it, and back', () => { expect(keysOf('AK:F+BK+@inst')).toEqual(['AK-F', 'BK-D', 'BK-F']); expect(listOf(['BK-F', 'AK-F', 'BK-D'])).toBe('AK:F+BK'); expect(listOf([])).toBe(''); expect(listOf(keysOf('AK:F+BK:D+ZP'))).toBe('AK:F+BK:D+ZP') });
