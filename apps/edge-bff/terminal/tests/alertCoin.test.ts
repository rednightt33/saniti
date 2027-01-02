/* EXEC-COIN-ALERTS (the user 2026-12-30: "supaya alert worker juga bisa mendeteksi kripto dan indikator-indikator futures yang ada di kripto"): what the alert window offers of a coin's futures indicators, what it
   sends, and how an alert follows their settings. What the engine reads of them: apps/alert-worker/tests/coins.test.ts; the window in a browser: verification/terminal_api/terminal_look/derivatives_check.mjs */
import { describe, expect, it } from 'vitest';
import '../src/app/lab/deriv/index';
import { derivHooks } from '../src/app/derivHooks';
import { alertTimeframe } from '../src/app/alerts';
import { atTheClose, followed, hasAlertKind, isPriceLevel, kindOf, levelsOf, lineCondition, lineName, lineOps, ofTheDay, openingOn, positive, signalCondition, sourcePaths, valueWords, withSrc } from '../src/app/alertModel';
import type { LiveIndicator, Source } from '../src/app/alertModel';
import { levelWords, readNumber } from '../../shared/alert-words';
import REG from '../src/app/lab/deriv/registry.json';
import KINDS from '../../shared/alert-output-kinds.json';

const own = REG as any[], A = derivHooks.alerts!, defaults = (id: string) => Object.fromEntries(own.find(r => r.id === id).params.map((q: any) => [q.k, q.def])), src = (indicator: string, output: string, params: any = {}): Source => ({ kind:'contract', indicator, output, params:{ ...defaults(indicator), ...params } });
const outs = (id: string, more: any = {}) => A.outputs(id, { ...defaults(id), ...more });

describe('an alert on a futures indicator', () => {
  it('seventeen of them have outputs an alert can read, each with a name, a kind and a unit; the four others say so by offering none', () => {
    expect(own.filter(r => !A.has(r.id)).map(r => r.key)).toEqual(['dv_ls_top', 'dv_entry', 'dv_inventory', 'dv_inventory_price', 'dv_liq_levels']); expect(own.every(r => hasAlertKind(r.id, false) === A.has(r.id))).toBe(true);
    for (const r of own.filter(x => A.has(x.id))) { const o = outs(r.id); expect(o.length, r.id).toBeGreaterThan(0); for (const x of o) { expect(x.label && x.unit && ['value', 'state', 'event'].includes(x.kind), `${r.id} ${x.k}`).toBeTruthy(); expect(kindOf(src(r.id, x.k)), `${r.id} ${x.k}`).toBe(x.kind); expect(isPriceLevel(src(r.id, x.k), x.unit)).toBe(false); expect(openingOn({ source:src(r.id, x.k), unit:x.unit, kind:x.kind })).toBeNull() } }
    expect(Object.keys((KINDS as any).indicators).some(k => /^DV/.test(k))).toBe(false);                      // lab names stand in no file of the public pages
  });
  it('what is offered follows the settings: the reference line, what is shown, the unit', () => {
    const k = (id: string, more: any = {}) => outs(id, more).map(x => x.k); expect(k('DV05')).toEqual(['long', 'short', 'long_beyond', 'short_beyond']); expect(k('DV05', { ref:'Off' })).toEqual(['long', 'short']);
    expect(k('DV01', { show:'Per candle' })).toEqual(['delta', 'buyers', 'above', 'below']); expect(k('DV01', { show:'Cumulative' })).toEqual(['cvd', 'above', 'below']); expect(outs('DV10', { unit:'USDT' }).find(x => x.k === 'xl')!.unit).toBe('USDT'); expect(outs('DV10').find(x => x.k === 'xl')!.unit).toBe('% of OI');
    expect(k('DV10').slice(0, 4)).toEqual(['is_xl', 'is_xs', 'is_yl', 'is_ys']); expect(k('DV11', { days:5 })).toEqual([]);      // the trap of another number of days is counted on the page alone
  });
  it('a breakout: what happens to it, a strong one only where enough supports are switched on, a retest only while it is on (EXEC-BREAKOUT-ALERTS)', () => {
    const k = (id: string, more: any = {}) => A.outputs(id, A.share(id) ? { ...A.params(id, {}), ...more } : { ...defaults(id), ...more }).map(x => x.k), all = ['up', 'dn'].flatMap(s => ['new', 'strong', 'held', 'failed', 'retest'].map(n => `${n}_${s}`));
    for (const id of ['DV21', 'FL902']) { expect(k(id)).toEqual(all); expect(k(id, { retest:false })).toEqual(all.filter(x => !x.startsWith('retest'))); expect(all.every(o => A.output(id, o)!.kind === 'event')).toBe(true) }
    /* of a share: what the prices tell is read at the close, a strong one with the day's files; every one of Exhaustion and Absorption too */
    const of = (id: string, output: string): Source => ({ kind:'contract', indicator:id, output, params:{} }); expect([ofTheDay(of('FL902', 'new_up')), atTheClose(of('FL902', 'new_up')), atTheClose(of('FL902', 'new_up'), true)]).toEqual([false, true, true]); expect([ofTheDay(of('FL902', 'strong_up')), atTheClose(of('FL902', 'strong_up'))]).toEqual([true, false]);
    for (const id of ['FL901', 'FL903']) for (const o of k(id)) expect(ofTheDay({ test:{ signal:{ lhs:of(id, o) } } }), `${id} ${o}`).toBe(true); expect([ofTheDay(src('DV21', 'strong_up')), atTheClose(src('DV21', 'strong_up')), atTheClose(src('DV21', 'new_up'), true)]).toEqual([false, true, false]); expect(ofTheDay({ kind:'flow', metric:'FL24' })).toBe(true); expect(atTheClose({ kind:'price', field:'close' })).toBe(false);
    /* of its settings an alert keeps those that change a figure */
    expect(Object.keys(A.params('FL902', { mark_style:'Boxes', legendShut:true, plot:1 }))).toEqual(expect.arrayContaining(['mark', 'brokers', 'retest'])); for (const x of ['mark_style', 'legend', 'legendShut', 'show', 'marks', 'level', 'next', 'plot']) expect(A.params('FL902', { [x]:1 })).not.toHaveProperty(x);
  });
  it('Absorption against Bollinger Bands is named by the band, and is the same reading: an alert follows the pane into the band and out of it (UD1146)', () => {
    for (const [id, more, off] of [['DV16', { ref:'Bollinger Bands' }, { ref:'Standard deviation' }], ['DV17', { ref:'Bollinger Bands' }, {}], ['FL903', { band:'Bollinger Bands' }, {}]] as const) { const at = (q: any) => A.outputs(id, A.share(id) ? A.params(id, q) : { ...defaults(id), show:'Absorbed', ...q }).filter(x => /^large_/.test(x.k)).map(x => [x.k, x.label]);
      expect(at(more), id).toEqual([['large_l', 'Spike in selling absorbed'], ['large_s', 'Spike in buying absorbed']]); expect(at(off), id).toEqual([['large_l', 'Large selling absorbed'], ['large_s', 'Large buying absorbed']]) }
    expect(A.params('FL903', { band:'Bollinger Bands', band_sd:2.5 })).toMatchObject({ band:'Bollinger Bands', band_len:20, band_sd:2.5 });
  });
  it('a percent move is offered of a size, never of a figure that can be zero or below', () => {
    const off = (id: string, o: string) => lineOps(src(id, o), 'USDT').find(x => x.op === 'moving_up_pct')!.off; expect([off('DV03', 'oi'), off('DV06', 'ls'), off('DV07', 'short')]).toEqual([null, null, null]); for (const [id, o] of [['DV05', 'long'], ['DV01', 'delta'], ['DV04', 'rate'], ['DV08', 'z'], ['DV15', 'fut'], ['DV03', 'change']]) { expect(positive(src(id, o), '%'), id).toBe(false); expect(off(id, o)).toContain('percent move') }
    expect(lineOps(src('DV05', 'long'), 'USDT').find(x => x.op === 'above_by')!.off).toContain('price');
  });
  it('sends the indicator with its settings, and the alert takes the new ones when they change on the chart', () => {
    const long = src('DV05', 'long'), c = lineCondition({ source:long, op:'crosses_above', target:{ value:1e6 } }); expect(c.test).toEqual({ kind:'event', within:1, signal:{ lhs:long, op:'crosses_above', rhs:{ value:1e6 } } });
    expect((signalCondition({ source:src('DV10', 'is_xl'), way:'starts' }).test as any).signal.lhs).toMatchObject({ kind:'contract', indicator:'DV10', output:'is_xl' }); expect(lineName({ source:long, op:'gt', target:{ value:5 } } as any, () => 'Liquidated')).toContain('Liquidated');
    expect(sourcePaths({ test:c.test })).toEqual(['test.signal.lhs']); const iid = '0123456789abcdef', cond = { ...c, src:[{ at:'test.signal.lhs', iid }] } as any, title = (p: any) => `Liquidated (total of ${p.roll})`;
    const live: LiveIndicator = { titleOf:title, base:title({ roll:4 }), outs:new Map([['contract:DV05:long', { ...defaults('DV05'), roll:4 }]]) } as any, got = followed({ conditions:[cond], name:`${title({ roll:1 })} > 5`, message:'' }, new Map([[iid, live]]), null)!;
    expect((got.conditions[0] as any).test.signal.lhs.params.roll).toBe(4); expect(got.name).toBe('Liquidated (total of 4) > 5');
  });
  it('an alert keeps what its number was given in, and takes every other setting (ERRORS M1782)', () => {
    const iid = '0123456789abcdef', alert = (id: string, out: string, params: any, value = 8, op: any = 'gt') => { const c = lineCondition({ source:src(id, out, params), op, target:{ value }, amount:value, bars:3 }); return { conditions:[{ ...c, src:[{ at:sourcePaths(c)[0], iid }] }] as any[], name:'mine', message:'' } };
    const now = (id: string, out: string, params: any) => new Map([[iid, { titleOf:() => 't', base:'t', outs:new Map([[`contract:${id}:${out}`, { ...defaults(id), ...params }]]) } as any as LiveIndicator]]);
    for (const [id, out, was, is] of [['DV04', 'rate', { per:'A year' }, { per:'A payment' }], ['DV05', 'long', { unit:'Coins' }, { unit:'USDT' }], ['DV06', 'ls', { show:'Ratio' }, { show:'Long %' }]] as [string, string, any, any][]) {
      const kept: any[] = [], a = alert(id, out, was); expect(followed(a, now(id, out, is), null, x => kept.push(x)), id).toBeNull(); expect(kept, id).toEqual([a]);
      expect(followed(alert(id, out, was, 8, 'moving_up_pct'), now(id, out, is), null)).not.toBeNull();                          // a percent has no unit
    }
    const roll = followed(alert('DV05', 'long', { roll:1 }), now('DV05', 'long', { roll:4 }), null)!; expect((roll.conditions[0] as any).test.lhs.params.roll).toBe(4);
    const line = { kind:'state', lhs:src('DV05', 'long_beyond', { unit:'Coins' }), op:'gt', rhs:{ value:.5 } }, f = followed({ conditions:[{ kind:'test', test:line, src:[{ at:'test.lhs', iid, says:'Liquidated · Longs' }] }] as any[], name:'', message:'' }, now('DV05', 'long_beyond', { unit:'USDT' }), null)!;
    expect((f.conditions[0] as any).test.lhs.params.unit).toBe('USDT');                                                           // beyond its own line: no number of its own
  });
  it('another view of the same figures changes no number: the alert goes on following, and nothing is said (ERRORS M2071)', () => {
    const iid = '0123456789abcdef', go = (id: string, k: string, was: any, is: any) => { const A0 = (p: any) => A.share(id) ? A.params(id, p) : { ...defaults(id), ...p }, s = { kind:'contract', indicator:id, output:k, params:A0(was) } as Source, c = lineCondition({ source:s, op:'gt', target:{ value:8 } }), kept: any[] = [];
      const f = followed({ conditions:[{ ...c, src:[{ at:'test.lhs', iid }] }] as any[], name:'', message:'' }, new Map([[iid, { titleOf:() => 't', base:'t', outs:new Map([[`contract:${id}:${k}`, A0(is)]]) } as any as LiveIndicator]]), null, x => kept.push(x)); return { kept:kept.length, p:(f?.conditions[0] as any)?.test.lhs.params } };
    for (const [id, k, was, is] of [['DV13', 'net', { show:'Imbalance' }, { show:'Net (USDT)', roll:3 }], ['DV14', 'imb', { show:'Flow share' }, { show:'Value (USDT)', roll:3 }], ['FL58', 'imb', { show:'imb', window:1 }, { show:'net', window:3 }], ['FL58', 'share', { show:'net', window:1 }, { show:'share', window:3 }]] as [string, string, any, any][]) {
      const r = go(id, k, was, is); expect(r.kept, `${id} ${k}`).toBe(0); expect(r.p, `${id} ${k}`).toMatchObject(is) }
    expect(go('DV06', 'ls', { show:'Ratio' }, { show:'Long %' }).kept).toBe(1);          // a figure that is counted another way in the other view
  });
  it('a running total is asked for its moves alone, and a condition says the figure in words for the pages without it', () => {
    const ops = lineOps(src('DV01', 'cvd', { show:'Cumulative' }), 'coins'); expect(ops.filter(o => !o.off).map(o => o.op)).toEqual(['moving_up', 'moving_down']); expect(ops[0].off).toContain('no fixed height');
    const s = src('DV05', 'long'), c = withSrc(lineCondition({ source:s, op:'gt', target:{ value:1 } }), [{ source:s, iid:'0123456789abcdef', says:'Liquidations · Longs liquidated', out:'value' }], null) as any; expect(c.src).toEqual([{ at:'test.lhs', iid:'0123456789abcdef', says:'Liquidations · Longs liquidated', out:'value' }]);
    expect(levelsOf([{ kind:'test', test:{ kind:'state', lhs:src('DV10', 'is_xl'), op:'gt', rhs:{ value:.5 } } }, c, lineCondition({ source:{ kind:'price', field:'close' }, op:'inside', upper:{ value:3 }, lower:{ value:0.0000071 } })])).toEqual([1, 3, 0.0000071]);
  });
  it('30 minutes are a coin\'s alone', () => { expect([alertTimeframe('30m', true), alertTimeframe('30m'), alertTimeframe('W', true), alertTimeframe('D', true)]).toEqual(['30m', '1D', '1W', '1D']) });
});

describe('a number a person writes (ERRORS M1776, M1772)', () => {
  it('is read the pages\' way and the Indonesian way, and never turned into another', () => {
    const read = (t: string, near?: number) => readNumber(t, near).v; expect(['97500', '97,500.5', '97.500,5', '1.234.567', '0,5', '.5', '−3', '7.1e-6', ' 1 000 '].map(t => read(t))).toEqual([97500, 97500.5, 97500.5, 1234567, .5, .5, -3, 7.1e-6, 1000]);
    expect([read('97.500'), read('97,500'), read('97.500', 97000), read('97,500', 97000), read('97,500', 100), read('0.500', 97000)]).toEqual([97.5, 97500, 97500, 97500, 97.5, .5]); expect(readNumber('97.500').odd && readNumber('0,5').odd && !readNumber('97500.5').odd).toBe(true);
    expect(read('')).toBeNull(); for (const bad of ['abc', '1.2.3', '1,2,3', '-', '12,34.5', '5 usd']) expect(read(bad), bad).toBeNaN();
  });
  it('shows every digit that counts', () => {
    expect([0.0000071, 0.0000068, 0.12345678, 1.5, 97512.25, -0.5].map(levelWords)).toEqual(['0.0000071', '0.0000068', '0.12345678', '1.5', '97,512.25', '-0.5']);
    expect([valueWords(0.0000071, 'coins'), valueWords(8.123, '% a year'), valueWords(62, '% long'), valueWords(0.0123, '%')]).toEqual(['0.0000071', '8.12% a year', '62% long', '0.0123%']);
  });
});
