/* EXEC-BROKER-PNL (the user 2026-12-05: "agar disiapkan slot atau jalur masuk yang memudahkan nanti ketika kita mau
   tambahkan kriteria atau meng-upgrade parameter pada existing filter"): the Accumulation criteria are data
   (catalog/broker_pnl_criteria.json, served by edge-bff); the page derives the buttons, their tooltips and the row test
   from them. These tests keep the page's figures and the file's in step, show the move kept the prototype's words, and
   show that a changed number or a new criterion over the listed figures needs no page code. */
import { describe, expect, it } from 'vitest';
import * as M from '../src/model.ts';
import type { Criterion, Figure } from '../src/types.ts';
import CRIT from '../../catalog/broker_pnl_criteria.json';

const FIG = CRIT.figures as Figure[];
const ALL = CRIT.criteria as Criterion[];
const by = (id: string) => ALL.find(c => c.id === id) as Criterion;
const copy = <T>(x: T): T => JSON.parse(JSON.stringify(x));
const row = (o: Partial<M.Row>) => ({ held: 3, n: 2, nUW: 1, nPF: 1, t: 'AAAA', netF: 0.07, chg: -0.01, upShare: 0.61, corr: NaN, gDist: NaN, depth: NaN, gainPct: NaN, ...o }) as M.Row;

describe('the figures', () => {
  it('the page computes exactly the figures the file lists (a new figure: computed in model.ts FIGURES, then listed)', () => {
    expect(Object.keys(M.FIGURES).sort()).toEqual(FIG.map(f => f.id).sort());
  });
  it('every criterion of the file is one the page can test', () => {
    for (const c of ALL) expect(M.usable(c), c.id).toBe(true);
  });
});

describe('the words follow the numbers', () => {
  it('the labels and tooltips are the prototype\'s, written from the parameters', () => {
    const txt = (id: string) => [M.critText(by(id).label, by(id), FIG), M.critText(by(id).tip, by(id), FIG)];
    expect(txt('net')).toEqual(['Net buy ≥ 6%', 'Group net buy is at least 6% of the value traded in the period']);
    expect(txt('weak')).toEqual(['Bought on weakness', 'Group bought on net (≥ 3% of value) while the price fell over the period']);
    expect(txt('steady')).toEqual(['Steady buying', 'Group was a net buyer on at least 60% of the sessions']);
  });
  it('a changed number changes the label and the test, with no code', () => {
    const c = copy(by('net')); c.params.min_net = 0.05;
    expect(M.critText(c.label, c, FIG)).toBe('Net buy ≥ 5%');
    expect(M.passes(row({ netF: 0.055 }), by('net'))).toBe(false);
    expect(M.passes(row({ netF: 0.055 }), c)).toBe(true);
    c.params.min_net = 0.035;
    expect(M.critText(c.label, c, FIG)).toBe('Net buy ≥ 3.5%');
  });
});

describe('the row test', () => {
  it('a new criterion over the listed figures works with no code: logic any, a param and a value', () => {
    const c: Criterion = { id: 'with_price', label: 'Buying with the price', tip: 'Corr. at least {min_corr}', params: { min_corr: 0.3 }, logic: 'any',
      when: [{ figure: 'corr', op: '>=', param: 'min_corr' }, { figure: 'held_sides', op: '>', value: 10 }], why: 'a test' };
    expect(M.usable(c)).toBe(true);
    expect(M.critText(c.tip, c, FIG)).toBe('Corr. at least 0.3');
    expect(M.passes(row({ corr: 0.4 }), c)).toBe(true);
    expect(M.passes(row({ corr: 0.1, held: 11 }), c)).toBe(true);
    expect(M.passes(row({ corr: 0.1 }), c)).toBe(false);
    expect(M.passes(row({}), c)).toBe(false);                      // corr not known and 3 sides: neither holds
    const all = { ...c, logic: 'all' as const };
    expect(M.passes(row({ corr: 0.4, held: 11 }), all)).toBe(true);
    expect(M.passes(row({ corr: 0.4 }), all)).toBe(false);
  });
  it('a figure not known yet fails its condition (F-11); Any passes every row', () => {
    expect(M.passes(row({ upShare: NaN }), by('steady'))).toBe(false);
    expect(M.passes(row({ netF: NaN }), by('net'))).toBe(false);
    expect(M.passes(row({ netF: NaN }), null)).toBe(true);
  });
  it('a criterion naming a figure the page does not compute, or an unknown op, is left out (not usable)', () => {
    const c = copy(by('net'));
    c.when[0].figure = 'foreign_share';
    expect(M.usable(c)).toBe(false);
    const d = copy(by('net')); (d.when[0] as any).op = '==';
    expect(M.usable(d)).toBe(false);
    const e = copy(by('net')); e.params = {};
    expect(M.usable(e)).toBe(false);
  });
});
