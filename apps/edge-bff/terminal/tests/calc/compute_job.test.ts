/* EXEC-REFINE-17DEC RF49 (UD513 A, ERRORS M1012): a registry indicator computed in the Web Worker (calc/computeJob.ts) gives what
   the page computed before (app/indicators.ts regDef: F[key], settled() for a settle rule, DRAWINGS[key] on the candles), and its
   answer survives the copy the worker's postMessage makes (structuredClone). Every formula the registry and the lab module hold
   is run, not a chosen few: a new one enters by registering. The decision which computation leaves the page
   (app/offCompute.ts) is its measured time against one frame, never the indicator's name. */
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import '../../src/lab/index.ts';
import IND from '../../src/data/indRegistry.json';
import { DRAWINGS, F } from '../../src/calc/indicators';
import { SETTLE, cutOf, settled } from '../../src/calc/settle';
import { computeJob } from '../../src/calc/computeJob';
import { COST_KEY, FRAME_MS, expected, measured, offThread, refuse, resetForTests, warmUp } from '../../src/app/offCompute';
// @ts-expect-error: the Terminal's tsconfig has no Node types; vitest runs in Node
import { readFileSync } from 'node:fs';

const N = 420;
function bars() {
  const T: string[] = [], O: number[] = [], H: number[] = [], L: number[] = [], C: number[] = [], V: number[] = [];
  let p = 1000;
  for (let i = 0; i < N; i++) {
    const d = new Date(Date.UTC(2024, 0, 1 + i));
    p = Math.max(50, p * (1 + Math.sin(i / 9) * 0.012 + ((i * 37) % 11 - 5) / 900));
    const o = p * (1 + ((i * 13) % 7 - 3) / 400);
    T.push(d.toISOString().slice(0, 10)); O.push(o); H.push(Math.max(o, p) * 1.008); L.push(Math.min(o, p) * 0.992); C.push(p); V.push(1e5 + (i * 7919) % 5e4);
  }
  return { T, O, H, L, C, V };
}
/** the registry entries whose formula this module holds, with the lab ones (the lab build's worker holds them too) */
const REG = JSON.parse(readFileSync(new URL('../../src/data/indRegistry.json', import.meta.url), 'utf8')) as any[];
const entries = [...new Map([...REG, ...(IND as any[])].map(r => [r.key, r])).values()].filter(r => typeof F[r.key] === 'function');
const params = (r: any) => Object.fromEntries((r.params || []).filter((q: any) => q.type !== 'fixed').map((q: any) => [q.k, q.def]));
const clean = (x: unknown) => JSON.parse(JSON.stringify(x, (_k, v) => v instanceof Map ? [...v] : ArrayBuffer.isView(v) ? Array.from(v as any) : v));

describe('RF49: the worker computes what the page computed', () => {
  it('the registry holds formulas for the test to run, the lab one (I68) with them', () => {
    expect(entries.length).toBeGreaterThan(40);
    expect(entries.some(r => r.key === 'chart_patterns')).toBe(true);
  });
  it.each(entries.filter(r => !(r.params || []).some((q: any) => q.reads_timeframe)).map(r => [r.id, r]))('%s', (_, r: any) => {
    const B = bars(), p = params(r), rule = SETTLE[r.key];
    const page = rule ? settled(F[r.key], B as any, p, rule, r.req || 'OHLC', cutOf(rule, 'D')) : { out:F[r.key](B as any, p), runs:undefined };
    const draw = DRAWINGS[r.key] ? DRAWINGS[r.key](bars() as any, p) : null;
    const a = computeJob({ id:1, key:r.key, params:p, bars:bars() as any, drawing:true, ...(rule ? { settle:{ need:r.req || 'OHLC', cut:cutOf(rule, 'D') } } : {}) });
    expect(a.error).toBeUndefined();
    const sent = structuredClone(a);                        // what postMessage hands the page
    expect(clean(sent.out)).toEqual(clean(page.out));
    expect(clean(sent.runs ?? null)).toEqual(clean(page.runs ?? null));
    expect(clean(sent.drawing ?? null)).toEqual(clean(draw));
    expect(typeof a.ms).toBe('number');
  });
  it.each(entries.filter(r => (r.params || []).some((q: any) => q.reads_timeframe)).map(r => [r.id, r]))('%s, with the other timeframes it reads', (_, r: any) => {
    const p = params(r), T = bars().T, mtf = { base:'daily', close:T.map(d => d + '~'), ends:new Map([[T[0], T[0] + 'T16:00']]), frames:{} } as any;
    const page = F[r.key]({ ...bars(), mtf } as any, p);
    const a = structuredClone(computeJob({ id:2, key:r.key, params:p, bars:bars() as any, mtf, drawing:false }));
    expect(a.error).toBeUndefined();
    expect(clean(a.out)).toEqual(clean(page));
  });
  it('an unknown formula answers an error, not a throw (the page computes it itself then)', () => {
    expect(computeJob({ id:7, key:'no_such_formula', params:{}, bars:bars() as any, drawing:false })).toEqual({ id:7, error:'no formula for no_such_formula' });
  });
});

describe('RF49: what leaves the main thread is measured, not named (app/offCompute.ts)', () => {
  /* Node has no browser storage: a page's localStorage, kept in memory */
  beforeEach(() => { const m = new Map<string, string>();
    (globalThis as any).localStorage = { getItem:(k: string) => m.get(k) ?? null, setItem:(k: string, v: string) => { m.set(k, String(v)) }, removeItem:(k: string) => { m.delete(k) }, clear:() => m.clear() };
    resetForTests() });
  afterEach(() => { delete (globalThis as any).localStorage; resetForTests() });
  it('a definition never measured stays on the main thread (its first run measures it)', () => {
    expect(expected('chart_patterns', 6065)).toBeNull();
    expect(offThread('chart_patterns', 6065)).toBe(false);
  });
  it('one frame or more expected on this chart\'s candles goes to the worker; under a frame stays', () => {
    measured('chart_patterns', 2165, 304);                  // the beta's 1D scan, 2026-12-19
    expect(expected('chart_patterns', 6065)).toBeCloseTo(304 / 2165 * 6065, 6);
    const can = typeof Worker !== 'undefined';
    expect(offThread('chart_patterns', 6065)).toBe(can);    // no Worker in this test runner: the page computes itself
    measured('sma', 7376, 2);
    expect(offThread('sma', 7376)).toBe(false);
    expect(expected('sma', 7376)! < FRAME_MS).toBe(true);
  });
  it('one quick answer (a formula\'s own cache) does not make a heavy one look cheap at once; several do', () => {
    measured('k', 1000, 300);
    measured('k', 1000, 1);
    expect(expected('k', 1000)).toBeCloseTo(240, 6);
    for (let i = 0; i < 30; i++) measured('k', 1000, 1);
    expect(expected('k', 1000)! < FRAME_MS).toBe(true);
  });
  it('UD559: the worker starts with the page when a kept indicator is measured heavy, never for a light, an unknown or an unreadable list', () => {
    let made = 0; const had = (globalThis as any).Worker;
    (globalThis as any).Worker = class { constructor() { made++ } postMessage() {} terminate() {} };
    try {
      measured('chart_patterns', 2165, 304); measured('sma', 7376, 2);
      for (const kept of [null, 'not json', '{}', '[null]', JSON.stringify([{ def:'sma' }, { def:'never measured' }])]) warmUp(kept);
      expect(made).toBe(0);
      warmUp(JSON.stringify([{ def:'sma' }, { def:'chart_patterns' }])); expect(made).toBe(1);
      warmUp(JSON.stringify([{ def:'chart_patterns' }])); expect(made).toBe(1);
    } finally { if (had) (globalThis as any).Worker = had; else delete (globalThis as any).Worker }
  });
  it('the costs are kept in this browser\'s storage, read again by a new page', () => {
    measured('chart_patterns', 6065, 550);
    expect(JSON.parse(localStorage.getItem(COST_KEY) || '{}').chart_patterns).toBeCloseTo(550 / 6065, 9);
    resetForTests();                                       // a new page: the stored costs are read
    localStorage.setItem(COST_KEY, JSON.stringify({ chart_patterns:550 / 6065 }));
    expect(expected('chart_patterns', 6065)).toBeCloseTo(550, 6);
  });
  it('stored values that are not costs are ignored, and a refused formula stays on the main thread', () => {
    localStorage.setItem(COST_KEY, '[1,2]'); resetForTests();
    expect(expected('x', 10)).toBeNull();
    localStorage.setItem(COST_KEY, JSON.stringify({ x:'a lot' })); resetForTests();
    expect(expected('x', 10)).toBeNull();
    measured('y', 100, 1000); refuse('y');
    expect(offThread('y', 100)).toBe(false);
  });
});
