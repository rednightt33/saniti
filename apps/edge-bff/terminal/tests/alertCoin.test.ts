/* EXEC-COIN-ALERTS (the user 2026-12-30: "supaya alert worker juga bisa mendeteksi kripto dan indikator-indikator futures yang ada di kripto"): what the alert window offers of a coin's futures indicators, what it
   sends, and how an alert follows their settings. What the engine reads of them: apps/alert-worker/tests/coins.test.ts; the window in a browser: verification/terminal_api/terminal_look/derivatives_check.mjs */
import { describe, expect, it } from 'vitest';
import '../src/app/lab/deriv/index';
import { derivHooks } from '../src/app/derivHooks';
import { alertTimeframe } from '../src/app/alerts';
import { followed, hasAlertKind, isPriceLevel, kindOf, lineCondition, lineName, lineOps, openingOn, positive, signalCondition, sourcePaths } from '../src/app/alertModel';
import type { LiveIndicator, Source } from '../src/app/alertModel';
import REG from '../src/app/lab/deriv/registry.json';
import KINDS from '../../shared/alert-output-kinds.json';

const own = REG as any[], A = derivHooks.alerts!, defaults = (id: string) => Object.fromEntries(own.find(r => r.id === id).params.map((q: any) => [q.k, q.def])), src = (indicator: string, output: string, params: any = {}): Source => ({ kind:'contract', indicator, output, params:{ ...defaults(indicator), ...params } });
const outs = (id: string, more: any = {}) => A.outputs(id, { ...defaults(id), ...more });

describe('an alert on a futures indicator', () => {
  it('fifteen of them have outputs an alert can read, each with a name, a kind and a unit; the four others say so by offering none', () => {
    expect(own.filter(r => !A.has(r.id)).map(r => r.key)).toEqual(['dv_ls_top', 'dv_entry', 'dv_inventory', 'dv_inventory_price']); expect(own.every(r => hasAlertKind(r.id, false) === A.has(r.id))).toBe(true);
    for (const r of own.filter(x => A.has(x.id))) { const o = outs(r.id); expect(o.length, r.id).toBeGreaterThan(0); for (const x of o) { expect(x.label && x.unit && ['value', 'state', 'event'].includes(x.kind), `${r.id} ${x.k}`).toBeTruthy(); expect(kindOf(src(r.id, x.k)), `${r.id} ${x.k}`).toBe(x.kind); expect(isPriceLevel(src(r.id, x.k), x.unit)).toBe(false); expect(openingOn({ source:src(r.id, x.k), unit:x.unit, kind:x.kind })).toBeNull() } }
    expect(Object.keys((KINDS as any).indicators).some(k => /^DV/.test(k))).toBe(false);                      // lab names stand in no file of the public pages
  });
  it('what is offered follows the settings: the reference line, what is shown, the unit', () => {
    const k = (id: string, more: any = {}) => outs(id, more).map(x => x.k); expect(k('DV05')).toEqual(['long', 'short', 'long_beyond', 'short_beyond']); expect(k('DV05', { ref:'Off' })).toEqual(['long', 'short']);
    expect(k('DV01', { show:'Per candle' })).toEqual(['delta', 'buyers', 'above', 'below']); expect(k('DV01', { show:'Cumulative' })).toEqual(['cvd', 'above', 'below']); expect(outs('DV10', { unit:'USDT' }).find(x => x.k === 'xl')!.unit).toBe('USDT'); expect(outs('DV10').find(x => x.k === 'xl')!.unit).toBe('%');
    expect(k('DV10').slice(0, 4)).toEqual(['is_xl', 'is_xs', 'is_yl', 'is_ys']); expect(k('DV11', { days:5 })).toEqual([]);      // the trap of another number of days is counted on the page alone
  });
  it('a percent move is offered of a size, never of a figure that can be zero or below', () => {
    const off = (id: string, o: string) => lineOps(src(id, o), 'USDT').find(x => x.op === 'moving_up_pct')!.off; expect([off('DV05', 'long'), off('DV03', 'oi'), off('DV06', 'ls')]).toEqual([null, null, null]); for (const [id, o] of [['DV01', 'delta'], ['DV04', 'rate'], ['DV08', 'z'], ['DV15', 'fut'], ['DV03', 'change']]) { expect(positive(src(id, o), '%'), id).toBe(false); expect(off(id, o)).toContain('percent move') }
    expect(lineOps(src('DV05', 'long'), 'USDT').find(x => x.op === 'above_by')!.off).toContain('price');
  });
  it('sends the indicator with its settings, and the alert takes the new ones when they change on the chart', () => {
    const long = src('DV05', 'long'), c = lineCondition({ source:long, op:'crosses_above', target:{ value:1e6 } }); expect(c.test).toEqual({ kind:'event', within:1, signal:{ lhs:long, op:'crosses_above', rhs:{ value:1e6 } } });
    expect((signalCondition({ source:src('DV10', 'is_xl'), way:'starts' }).test as any).signal.lhs).toMatchObject({ kind:'contract', indicator:'DV10', output:'is_xl' }); expect(lineName({ source:long, op:'gt', target:{ value:5 } } as any, () => 'Liquidated')).toContain('Liquidated');
    expect(sourcePaths({ test:c.test })).toEqual(['test.signal.lhs']); const iid = '0123456789abcdef', cond = { ...c, src:[{ at:'test.signal.lhs', iid }] } as any, title = (p: any) => `Liquidated (total of ${p.roll})`;
    const live: LiveIndicator = { titleOf:title, base:title({ roll:4 }), outs:new Map([['contract:DV05:long', { ...defaults('DV05'), roll:4 }]]) } as any, got = followed({ conditions:[cond], name:`${title({ roll:1 })} > 5`, message:'' }, new Map([[iid, live]]), null)!;
    expect((got.conditions[0] as any).test.signal.lhs.params.roll).toBe(4); expect(got.name).toBe('Liquidated (total of 4) > 5');
  });
  it('30 minutes are a coin\'s alone', () => { expect([alertTimeframe('30m', true), alertTimeframe('30m'), alertTimeframe('W', true), alertTimeframe('D', true)]).toEqual(['30m', '1D', '1W', '1D']) });
});
