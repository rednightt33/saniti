/* ERRORS M1405 (C1-F1), M1408 (B2-F1): what a chart keeps of an indicator's settings is what differs from the defaults, and
   an entry saved whole before that rule reads its old defaults as defaults (src/data/savedLook.ts). */
import { describe, expect, it } from 'vitest';
import { lookRead, paramsKept, paramsRead, styleDiff } from '../../src/data/savedLook';
import { isYearDefault, periodsPerYear } from '../../src/data/timeframe';

const base = () => ({ out:{ value:{ on:true, width:2, color:'#7928ca' }, ref:{ on:true, width:1, color:'#171717' } }, guides:{ on:true, levels:'0' }, fill:{ on:false, opacity:10 }, opacity:100, offset:0 });
const merge = (a: any, b: any): any => { if (!b || typeof b !== 'object') return a; const o: any = { ...a }; for (const k in b) o[k] = a && typeof a[k] === 'object' && a[k] !== null && !Array.isArray(a[k]) ? merge(a[k], b[k]) : b[k]; return o };

describe('a style kept as its difference', () => {
  it('an untouched style keeps nothing, a changed one only the change, and opening gives the style back', () => {
    expect(styleDiff(base(), base())).toEqual({});
    const s: any = base(); s.out.value.color = '#e53935'; s.offset = 3; s.boxSort = [['b', 1]];
    expect(styleDiff(s, base())).toEqual({ out:{ value:{ color:'#e53935' } }, offset:3, boxSort:[['b', 1]] });
    expect(merge(base(), styleDiff(s, base()))).toEqual(s);
  });
  it('a default changed later reaches an untouched chart and leaves the user\'s own colour', () => {
    const later: any = base(); later.out.value.color = '#0B2545'; later.fill.on = true;
    expect(merge(later, styleDiff(base(), base()))).toEqual(later);
    const s: any = base(); s.out.value.color = '#e53935';
    const opened = merge(later, styleDiff(s, base())); expect(opened.out.value.color).toBe('#e53935'); expect(opened.fill.on).toBe(true);
  });
  it('a colour given to a broker\'s line is not kept, the user\'s own is', () => {
    const s: any = base(); s.out.value = { ...s.out.value, color:'#111111', auto:'#111111' }; s.out.ref = { ...s.out.ref, color:'#222222', auto:'#333333' };
    expect(styleDiff(s, base())).toEqual({ out:{ ref:{ color:'#222222' } } });
  });
  it('a changed fill keeps its line beside it', () => {
    const s: any = base(); s.fill = { on:true, opacity:30 };
    expect(styleDiff(s, base(), 'value')).toEqual({ fill:{ on:true, opacity:30 }, out:{ value:{ on:true } } });
  });
});

describe('an entry saved whole with the old look', () => {
  const now = () => { const n: any = base(); n.out.value.color = '#0B2545'; n.out.ref.color = '#8D99AE'; n.out.ref.lineStyle = 'Dashed'; n.fill.on = true; return n };
  it('takes the new look where nothing was changed', () => { expect(merge(now(), lookRead(base(), base(), now()))).toEqual(now()) });
  it('keeps a colour the user changed, and the other output still takes the new look', () => {
    const s: any = base(); s.out.value.color = '#e53935';
    const o = merge(now(), lookRead(s, base(), now())); expect(o.out.value.color).toBe('#e53935'); expect(o.out.ref.color).toBe('#8D99AE'); expect(o.fill.on).toBe(true);
  });
  it('an entry saved with the new look keeps all of it, a fill switched off included', () => {
    const s: any = now(); s.fill.on = false;
    expect(merge(now(), lookRead(s, base(), now())).fill.on).toBe(false);
  });
});

describe('a default that follows the timeframe', () => {
  const f = (def: number, intraday: number[] = [1764, 5630]) => [{ key:'length', def:20 }, { key:'per', def, byTf:(v: unknown) => isYearDefault(v, intraday) }];
  it('is not kept, a choice is', () => {
    expect(paramsKept({ length:20, per:252 }, f(252))).toEqual({ length:20 });
    expect(paramsKept({ length:20, per:365 }, f(252))).toEqual({ length:20, per:365 });
    expect(paramsKept({ length:20, per:252 }, f(1764))).toEqual({ length:20, per:252 });      // 252 chosen on 1h
  });
  it('an entry saved whole: the default of any timeframe is the default, another figure the user\'s', () => {
    for (const v of [252, 52, 12, 1764, 1790]) expect(paramsRead({ length:20, per:v }, f(52))).toEqual({ length:20 });
    expect(paramsRead({ length:20, per:365 }, f(52))).toEqual({ length:20, per:365 });
  });
  it('periodsPerYear gives each timeframe its own', () => { expect([periodsPerYear('D'), periodsPerYear('W'), periodsPerYear('M'), periodsPerYear('1h', 1764)]).toEqual([252, 52, 12, 1764]) });
});
