/* EXEC-TERMINAL-LAYOUTS (user 2026-11-06): what a chart layout holds, and that every stored setting of the page is placed
   on one side (part of a layout, or listed as not part of one) */
import { describe, expect, it } from 'vitest';
import { LAYOUT_KEYS, NOT_LAYOUT, applyState, canonical, chartsOf, fingerprint, gridCanonical, snapshotOf, summaryOf } from '../../src/app/layouts';

const SOURCES = import.meta.glob('../../src/**/*.ts', { query:'?raw', import:'default', eager:true }) as Record<string, string>;

describe('layout settings', () => {
  it('every stored setting in the source is a layout setting or listed as not one', () => {
    const found = new Set<string>();
    for (const [f, text] of Object.entries(SOURCES)) {
      if (f.endsWith('/app/layouts.ts')) continue;
      for (const m of text.matchAll(/[`'"](ml\.[A-Za-z0-9_.]*)/g)) found.add(m[1]);
    }
    expect(found.size).toBeGreaterThan(20);
    const placed = (k: string) => (LAYOUT_KEYS as readonly string[]).includes(k) || NOT_LAYOUT.some(p => k.startsWith(p) || p.startsWith(k));
    expect([...found].filter(k => !placed(k))).toEqual([]);
  });
  it('no setting is on both sides', () => {
    expect(LAYOUT_KEYS.filter(k => NOT_LAYOUT.some(p => k.startsWith(p)))).toEqual([]);
  });
  it('a snapshot holds only the layout settings that are set', () => {
    const ls: Record<string, string> = { 'ml.ind.v1':'[]', 'ml.tf':'W', 'ml.symbol':'BBRI', 'ml.flow.h':'', 'ml.draw.line':'ray' };
    expect(snapshotOf(k => ls[k] ?? null)).toEqual({ 'ml.ind.v1':'[]', 'ml.tf':'W' });
  });
  it('opening a layout writes its settings and resets the ones it does not hold, never the ticker', () => {
    const ls: Record<string, string> = { 'ml.symbol':'BBRI', 'ml.tf':'W', 'ml.chart.style':'line', 'ml.drawings.BBRI':'[1]' };
    applyState({ 'ml.ind.v1':'[{"def":"FL12"}]', 'ml.symbol':'TLKM', 'other':'x' }, (k, v) => { ls[k] = v }, k => { delete ls[k] });
    expect(ls).toEqual({ 'ml.symbol':'BBRI', 'ml.ind.v1':'[{"def":"FL12"}]', 'ml.drawings.BBRI':'[1]' });
  });
  it('the unsaved-changes check ignores key order and non-layout keys', () => {
    expect(canonical({ 'ml.tf':'D', 'ml.ind.v1':'[]' })).toBe(canonical({ 'ml.ind.v1':'[]', 'ml.tf':'D', 'ml.symbol':'X' }));
    expect(canonical({ 'ml.tf':'D' })).not.toBe(canonical({ 'ml.tf':'W' }));
  });
  /* EXEC-REFINE-23DEC UD538 A, ERRORS M1029: the settings a layout's mark was left with, against those stored now */
  it('the fingerprint changes with a setting that follows the account, and not with the timeframe or what only this browser keeps', () => {
    const s = { 'ml.ind.v1':'[{"def":"FL12"}]', 'ml.tf':'D', 'ml.chart.style':'line', 'ml.flow.h':'200' }, f = fingerprint(s);
    expect(fingerprint({ 'ml.chart.style':'line', 'ml.ind.v1':'[{"def":"FL12"}]' })).toBe(f);
    expect(fingerprint({ ...s, 'ml.tf':'W', 'ml.flow.h':'90', 'ml.flow.collapsed':'1', 'ml.symbol':'BBCA' })).toBe(f);
    for (const other of [{ ...s, 'ml.ind.v1':'[{"def":"FL13"}]' }, { ...s, 'ml.vol.on':'0' }, { 'ml.ind.v1':s['ml.ind.v1'] }]) expect(fingerprint(other)).not.toBe(f);
  });
  it('the summary names the timeframe and the number of indicators', () => {
    expect(summaryOf({})).toBe('D · 0 indicators');
    expect(summaryOf({ 'ml.tf':'1h', 'ml.ind.v1':'[{"def":"a"}]' })).toBe('1H · 1 indicator');
    expect(summaryOf({ 'ml.tf':'W', 'ml.ind.v1':'not json' })).toBe('W · 0 indicators');
  });
  /* EXEC-TERMINAL-MULTICHART step 1.5: a layout's grid */
  it('the summary of a multi-chart layout starts with its number of charts', () => {
    const grid = { v:1 as const, a:'4q', cells:{} };
    expect(summaryOf({ 'ml.tf':'D', 'ml.ind.v1':'[{"def":"a"},{"def":"b"}]' }, grid)).toBe('4 charts · D · 2 indicators');
    expect(summaryOf({}, null)).toBe('D · 0 indicators');
    expect([chartsOf(grid), chartsOf({ ...grid, a:'2v' }), chartsOf(null), chartsOf(undefined), chartsOf({ ...grid, a:'x' })]).toEqual([4, 2, 1, 1, 1]);
  });
  it('the unsaved-changes check of the grid ignores key order at every depth; one chart is the empty text', () => {
    const a = { v:1 as const, a:'2h', max:false, sync:{ symbol:false, interval:true }, cells:{ '0':{ s:'BBRI' }, '1':{ s:'BBCA', state:{ 'ml.tf':'1h', 'ml.ind.v1':'[]' } } } };
    const b = { cells:{ '1':{ state:{ 'ml.ind.v1':'[]', 'ml.tf':'1h' }, s:'BBCA' }, '0':{ s:'BBRI' } }, sync:{ interval:true, symbol:false }, max:false, a:'2h', v:1 as const };
    expect(gridCanonical(a)).toBe(gridCanonical(b));
    expect(gridCanonical({ ...a, cells:{ ...a.cells, '1':{ s:'TLKM', state:a.cells['1'].state } } })).not.toBe(gridCanonical(a));
    expect(gridCanonical({ ...a, max:true })).not.toBe(gridCanonical(a));
    expect([gridCanonical(null), gridCanonical(undefined)]).toEqual(['', '']);
  });
});
