/* ERRORS M1108 (the check of 2026-12-24, A2-F1, A2-F5): the ticker typed whole is the first row; a line out of view has no date label. */
import { describe, expect, it } from 'vitest';
import { rankInstruments, type Row } from '../../src/data/searchRank';
import { DATE_LABEL, labelsInView } from '../../src/data/axisPills';

const rows: Row[] = [['ABDA', 'Asuransi Bina Dana Arta', 'Financials', 0], ['BBSS', 'Bumi Benowo Sukses Sejahtera', 'Properties', 0], ['BUMI', 'Bumi Resources', 'Energy', 0], ['BUMIW', 'Bumi Warrant', 'Energy', 0],
  ['DKFT', 'Central Omega Megah', 'Basic Materials', 0], ['MEGA', 'Bank Mega', 'Financials', 0], ['IHSG', 'Composite', 'Index', 0, { market:'IDX · Index' }]];
const t = (q: string) => rankInstruments(rows, q).map(r => r[0]);
describe('the ticker search', () => {
  it('puts the ticker typed whole first, then the tickers it starts, then names, then the rest', () => {
    expect(t('BUMI')).toEqual(['BUMI', 'BUMIW', 'BBSS']); expect(t(' mega ')).toEqual(['MEGA', 'DKFT']); expect(t('bu')).toEqual(['BUMI', 'BUMIW', 'BBSS']);
  });
  it('still finds a company, a sector and a market, and lists all for an empty box', () => {
    expect(t('dana arta')).toEqual(['ABDA']); expect(t('financials')).toEqual(['ABDA', 'MEGA']); expect(t('idx · index')).toEqual(['IHSG']);
    expect(t('')).toEqual(rows.map(r => r[0])); expect(t('zzz')).toEqual([]);
  });
});
describe('date labels', () => {
  it('only for a line in view', () => { const at = (x: number) => ({ coordinate:() => x }); expect(labelsInView([at(-40), at(0), at(300), at(501)], 500).map(l => l.coordinate())).toEqual([0, 300]) });
  it('side by side where two dates are closer than their labels, each whole, in their order', () => {
    const at = (x: number, t: string) => ({ coordinate:() => x, text:() => t }), L = DATE_LABEL, of = (ls: { coordinate(): number; text(): string }[]) => ls.map(l => [l.text(), l.coordinate()]);
    expect(of(labelsInView([at(320, 'b'), at(300, 'a')], 800))).toEqual([['a', 310 - L / 2], ['b', 310 + L / 2]]);
    expect(of(labelsInView([at(2, 'a'), at(8, 'b')], 800))).toEqual([['a', L / 2], ['b', L * 1.5]]);              // at the edge
    const three = of(labelsInView([at(300, 'a'), at(310, 'b'), at(300 + L, 'c'), at(700, 'd')], 800)); expect(three.map(x => x[0]).join('')).toBe('abcd');
    three.slice(1).forEach((x, i) => expect((x[1] as number) - (three[i][1] as number)).toBeGreaterThanOrEqual(L - 1e-9)); expect(three[3][1]).toBe(700);
  });
});
