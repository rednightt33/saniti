/* EXEC-INDICATOR-BOARD stage 1: the columns are the registries' own, and none of it leaves the lab */
// @ts-expect-error: the Terminal's tsconfig has no Node types; vitest runs in Node
import { readdirSync, readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { COLUMNS, defaultsOf, figuresOf, isContract, NOT_A_COLUMN, paramsOf, rowOf, TECHNICAL } from '../../../src/app/lab/board/columns';
import { F } from '../../../src/calc/indicators';
import '../../../src/app/lab/board/cell';
import CONTRACT from '../../../src/app/lab/deriv/registry.json';

const contract = CONTRACT as any[], EDGE = new URL('../../../../', import.meta.url);
describe('the board\'s columns', () => {
  it('are every indicator of the contract, or the reason why not, and the technical ones the user named', () => {
    for (const r of contract) expect(COLUMNS.includes(r.key) !== !!NOT_A_COLUMN[r.key], `${r.id} ${r.name}: give it a figure in columns.ts FIGURES, or say in NOT_A_COLUMN why a cell cannot hold it`).toBe(true);
    for (const key of Object.keys(NOT_A_COLUMN)) expect(contract.some(r => r.key === key), key).toBe(true);
    expect(COLUMNS.slice(-TECHNICAL.length).map(k => rowOf(k).name)).toEqual(['EDGE Price Structure V2', 'EDGE Price Structure V2 Break', 'EDGE Volatile', 'EDGE Price Action BUY', 'EDGE Extract', 'EDGE Stochastic', 'Stochastic Oscillator', 'Relative Strength Index', 'Exponential Moving Average']);
  });
  it('hold a figure the formula gives, whatever Show says', () => {
    for (const key of COLUMNS) for (const show of paramsOf(key).find(q => q.k === 'show')?.opts ?? [undefined]) {
      const p = { ...defaultsOf(key), ...(show ? { show } : {}) }, figures = figuresOf(key, p); expect(figures.length, `${key} ${show}`).toBeGreaterThan(0); expect(figures.every(f => f.name && (isContract(key) || !f.one)), key).toBe(true);
      if (isContract(key)) for (const f of figures) expect(Object.keys((F as any)[key]({ C:[1] }, p)), `${key} ${f.k}`).toContain(f.k);
    }
  });
  it('have the Terminal\'s settings, by its names and with its first values; the few of the board\'s own are said here', () => {
    const PCT = { ref:'Percentile', ref_pct:95, ref_len:300 }, SD = { ref:'Standard deviation', ref_sd:2, ref_len:100 }, first: Record<string, any> = { ...Object.fromEntries(['dv_open_interest', 'dv_long_short', 'dv_short_interest', 'dv_ls_top', 'dv_oi_flow', 'dv_strength'].map(k => [k, PCT])), ...Object.fromEntries(['dv_taker_futures', 'dv_taker_spot'].map(k => [k, { show:'Flow share', ref:'Percentile', ref_pct:95, ref_len:100 }])) };
    const own: Record<string, any> = { alpha_price_structure_v2:{ show:'Resistance', ref_avg:20, ref_pct:95, ...SD }, ema:{ ref_avg:20, ref_pct:95, ...SD }, price_action_buy:{ dir:'Up', level:'A or B' }, price_structure_break:{ dir:'Swing High' }, rsi:{ over:70, under:30 }, stochastic:{ over:80, under:20 } };
    for (const key of COLUMNS) {
      const theirs = rowOf(key).params.filter(q => q.type !== 'fixed' && !(q as any).drawn && (isContract(key) || !q.of)); expect(defaultsOf(key), key).toEqual({ ...Object.fromEntries(theirs.map(q => [q.k, q.def])), ...first[key], ...own[key] });
      for (const q of theirs) expect({ ...paramsOf(key).find(x => x.k === q.k), def:null }, `${key} ${q.k}`).toEqual({ ...q, def:null });
    }
  });
  it('are read by nothing outside the lab: the contract\'s indicators and EDGE Volatile\'s formula stay with the admin (UD666)', () => {
    const files = (dir: string): string[] => (readdirSync(new URL(dir, EDGE), { withFileTypes:true }) as { name: string; isDirectory: () => boolean }[]).flatMap(e => /^(node_modules|static|tests|dist.*)$/.test(e.name) || dir + e.name === './terminal/src/app/lab/board' ? [] : e.isDirectory() ? files(`${dir}${e.name}/`) : /\.(ts|js|mjs|html)$/.test(e.name) ? [dir + e.name] : []);
    const src = files('./').map(f => f.replace('./', '')); expect(src.length).toBeGreaterThan(200); expect(src.some(f => f.includes('lab/board'))).toBe(false);
    /* the Strategy Monitor's own part of the tab, which its public build does not hold (strategy_monitor/vite.config.ts '@edge-lab-board') */
    expect(src.filter(f => !f.startsWith('strategy_monitor/src/board/') && /(from|import|URL)\s*\(?\s*['"][^'"]*lab\/board\//.test(readFileSync(new URL(f, EDGE), 'utf8')))).toEqual([]);
  }, 30_000);
});
