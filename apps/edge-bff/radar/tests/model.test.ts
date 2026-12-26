/* EXEC-RADAR R7: the page picks Feature 07's rows; it decides nothing about a stock (src/model.ts). */
import { describe, expect, it } from 'vitest';
import { columns, conditions, counts, countsIn, levelOf, lists, membersOn, metBits, runFacts, runs, stockFacts } from '../src/model.ts';
import type { Board, Days, FilterFile, Meta } from '../src/types.ts';

const F = (id: string, position: number, column: string, extra: object = {}) => ({ id, position, column, column_label: column === 'S6D' ? 'S6Δ' : column,
  variant: null, default_variant: true, name: id, question: 'q', warning: 'w', sort_label: 's', own_levels: false, ...extra });
const meta: Meta = {
  schema: 1, levels: ['loose', 'standard', 'strict'], gates: ['broad', 'liquid'],
  filters: [F('S1', 1, 'S1'), F('S6D_RANK', 6, 'S6D', { variant: 'Rank', default_variant: false }), F('S6D_RATIO', 5, 'S6D', { variant: 'Ratio' }),
            F('S8', 9, 'S8', { own_levels: true })] as any,
  rules: [{ filter: 'S1', cond: 'B', level: 'strict', label: 'b', threshold: 5, threshold2: null, status: 'decided' },
          { filter: 'S1', cond: 'A', level: 'strict', label: 'a', threshold: 0, threshold2: null, status: 'decided' },
          { filter: 'S8', cond: 'A', level: 'standard', label: 's8a', threshold: 3, threshold2: null, status: 'decided' }],
  names: { BBCA: 'Bank Central Asia' }, lists: [{ key: 'INDEX:1', kind: 'INDEX', code: 'LQ45', name: 'LQ45', members: ['BBCA'] }],
};
const board: Board = {
  schema: 1, date: '2026-11-09',
  stocks: { ticker: ['BBCA', 'TLKM'], close: [9000, 3000], chg_1d: [1.5, -2], spark: [[1, 2], [3, 2]] },
  rows: { filter: ['S1', 'S1', 'S1', 'S8', 'S1'], stock: [0, 1, 1, 0, 0], level: ['standard', 'standard', 'standard', 'standard', 'strict'],
          gate: ['broad', 'broad', 'liquid', 'broad', 'broad'], status: ['hit', 'near', 'hit', 'hit', 'left'], met: [15, 7, 15, 3, 1],
          cond_n: [4, 4, 4, 3, 4], run_day: [3, null, 1, 1, null], left_reason: [null, null, null, null, 'B'], strong: [null, null, null, false, null],
          sort_value: [2.5, 1, 4, 3.1, null], flag: ['x', null, null, null, null] },
  measures: { columns: ['foreign_net_5d'], values: [[1e9], null] },
};

describe('the board', () => {
  it('orders columns by position and puts the default variant first', () => {
    const c = columns(meta);
    expect(c.map(x => x.id)).toEqual(['S1', 'S6D', 'S8']);
    expect(c[1].variants.map(v => v.id)).toEqual(['S6D_RATIO', 'S6D_RANK']);
  });
  it('reads the rows of one level and gate, by status, hits by their sort key', () => {
    const l = lists(board, meta.filters[0], 1, 'broad');
    expect(l.hits.map(r => [r.t, r.run, r.flag])).toEqual([['BBCA', 3, 'x']]);
    expect(l.near.map(r => r.t)).toEqual(['TLKM']);
    expect(lists(board, meta.filters[0], 1, 'liquid').hits.map(r => r.t)).toEqual(['TLKM']);
    expect(lists(board, meta.filters[0], 2, 'broad').left.map(r => [r.t, r.why])).toEqual([['BBCA', 'B']]);
    expect(lists(board, meta.filters[0], 1, 'broad', t => t !== 'BBCA').hits).toEqual([]);
  });
  it('reads S8 at its own level whatever the Level switch says', () => {
    expect(levelOf(meta.filters[3], 0)).toBe('standard');
    expect(lists(board, meta.filters[3], 2, 'broad').hits.map(r => [r.t, r.strong])).toEqual([['BBCA', false]]);
    expect(conditions(meta, meta.filters[3], 0).map(r => r.label)).toEqual(['s8a']);
    expect(conditions(meta, meta.filters[0], 2).map(r => r.cond)).toEqual(['A', 'B']);
  });
  it('turns met bits into conditions A-D', () => {
    expect(metBits(5, 4)).toEqual([true, false, true, false]);
    expect(metBits(null, 3)).toEqual([false, false, false]);
  });
  it('gives a stock its facts and measures, nothing for an unknown one', () => {
    const f = stockFacts(meta, board);
    expect([f.name('BBCA'), f.close('BBCA'), f.chg('TLKM'), f.measure('BBCA', 'foreign_net_5d'), f.measure('TLKM', 'foreign_net_5d')])
      .toEqual(['Bank Central Asia', 9000, -2, 1e9, null]);
    expect([f.close('XXXX'), f.spark('XXXX')]).toEqual([null, []]);
  });
});

describe('the detail', () => {
  const days = { dates: ['a', 'b', 'c'], counts: { S1: { 'standard/broad': [1, 2, 3] } } } as unknown as Days;
  const file: FilterFile = {
    schema: 1, filter: 'S1', dates: ['a', 'b', 'c', 'd'], stocks: { ticker: ['BBCA', 'TLKM'], close: [[1, 2, 3, 4], [5, 6, 7, 8]] },
    hits: { date: [0, 1, 3, 1], stock: [0, 0, 0, 1], level: ['standard', 'standard', 'standard', 'loose'], gate: ['broad', 'broad', 'broad', 'broad'], run_day: [1, 2, 1, 1] },
    left: { date: [2], stock: [0], level: ['standard'], gate: ['broad'], left_reason: ['A'] },
  };
  it('takes the daily counts up to a date', () => {
    expect(counts(days, meta.filters[0], 1, 'broad', 1, 20)).toEqual([1, 2]);
    expect(counts(days, meta.filters[0], 1, 'liquid', 2, 2)).toEqual([]);
  });
  it('lists the members of a day and the runs of a stock at one setting', () => {
    expect([...membersOn(file, meta.filters[0], 1, 'broad', 1)]).toEqual([['BBCA', 2]]);
    expect(runs(file, meta.filters[0], 1, 'broad', 'BBCA')).toEqual([[0, 1], [3, 3]]);
    expect(runs(file, meta.filters[0], 1, 'broad', 'TLKM')).toEqual([]);
  });
});

describe('company names (UD71, shared/company-name.ts)', () => {
  it('shows a name the source writes "Pt …" as "PT …", and the code when the meta holds no name', () => {
    const f = stockFacts({ ...meta, names: { AADI: 'Pt Adaro Andalan Indonesia Tbk', BBCA: 'Bank Central Asia' } }, board);
    expect([f.name('AADI'), f.name('BBCA'), f.name('TLKM')]).toEqual(['PT Adaro Andalan Indonesia Tbk', 'Bank Central Asia', 'TLKM']);
  });
});

describe('a filter\'s days within a stock list (ERRORS M1105: the days counted every stock while the list showed one index)', () => {
  const file: FilterFile = { dates: ['2026-11-06', '2026-11-09'], stocks: { ticker: ['BBCA', 'TLKM'] },
    hits: { date: [0, 0, 1, 1, 1], stock: [0, 1, 0, 1, 0], level: ['standard', 'standard', 'standard', 'standard', 'strict'], gate: ['broad', 'broad', 'broad', 'liquid', 'broad'], run_day: [1, 1, 2, 1, 1] } } as any;
  const f = meta.filters[0], days = ['2026-11-05', '2026-11-06', '2026-11-09'];
  it('counts, per day of the page, the members of the list at the setting and the gate', () => {
    expect(countsIn(file, f, 1, 'broad', days, () => true)).toEqual([0, 2, 1]);
    expect(countsIn(file, f, 1, 'broad', days, t => t === 'BBCA')).toEqual([0, 1, 1]);
    expect(countsIn(file, f, 1, 'liquid', days, t => t === 'TLKM')).toEqual([0, 0, 1]);
    expect(countsIn(file, f, 2, 'broad', days, t => t === 'BBCA')).toEqual([0, 0, 1]);
  });
  it('equals the members listed on each day', () => {
    file.dates.forEach((d, i) => expect(countsIn(file, f, 1, 'broad', [d], () => true)[0]).toBe(membersOn(file, f, 1, 'broad', i).size));
  });
});

describe('what "Day N" stands on (UD658 item 1)', () => {
  const dates = ['2026-12-01', '2026-12-02', '2026-12-03', '2026-12-04', '2026-12-07'], ihsg = [100, 110, 120, null, 132], spark = [50, 40, 44, 48, 60];
  it('the first day of the run, and the stock\'s and IHSG\'s change since that day\'s close', () => {
    expect(runFacts(dates, ihsg, spark, 4, 3)).toEqual({ from: '2026-12-03', price: 100 * (60 / 44 - 1), ihsg: 100 * (132 / 120 - 1) });
    expect(runFacts(dates, ihsg, spark, 2, 2).from).toBe('2026-12-02');                      // an earlier result date: counted back from it
  });
  it('New has its day and no change; a day without a close has no figure', () => {
    expect(runFacts(dates, ihsg, spark, 4, 1)).toEqual({ from: '2026-12-07', price: null, ihsg: null });
    expect(runFacts(dates, ihsg, spark, 4, 2).ihsg).toBeNull();
  });
  it('a run longer than what the page holds says nothing about it, never a shorter span\'s change', () => {
    expect(runFacts(dates, ihsg, spark, 4, 6)).toEqual({ from: null, price: null, ihsg: null });
    expect(runFacts([...dates, '2026-12-08'], [...ihsg, 140], spark, 5, 6)).toEqual({ from: '2026-12-01', price: null, ihsg: 100 * (140 / 100 - 1) });
  });
});
