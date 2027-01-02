/* EXEC-TRADE-FLOW-IND UD641 (the user 2027-01-02: "bangun jg untuk trade flow"): what the alert window offers of the Trade Flow indicators comes from their entries in the registry, and what an alert reads is what the chart draws, on every setting */
import { describe, expect, it } from 'vitest';
// @ts-expect-error: the Terminal's tsconfig has no Node types; vitest runs in Node
import { readFileSync } from 'node:fs';
import { computeFlow, flowDefaults, flowRows, tradeFlow } from '../../../src/calc/flow';
import '../../../src/calc/edgeIndicators';
import '../../../src/app/lab/deriv/index';
import { derivHooks } from '../../../src/app/derivHooks';
import { hasAlertKind, kindOf, ofTheDay } from '../../../src/app/alertModel';
import { ALERT_OUTPUTS, NET_RATIO, TRADE_IDS, needsTrade } from '../../../src/app/lab/deriv/alertOutputs';
import { tradeFigures } from '../../../src/app/lab/shares/tradeFlow';
import { withViews } from '../../../src/app/tradeViews';
import { tradeSides } from '../../../src/data/flowViews';
import LOOK from '../../../src/data/flowLook.json';

const FLOW = JSON.parse(readFileSync(new URL('../../../src/data/flowRegistry.json', import.meta.url), 'utf8')).indicators as any[], A = derivHooks.alerts!, N = 400, rnd = (() => { let s = 23; return () => (s = s * 16807 % 2147483647) / 2147483647 })();
const days = Array.from({ length:N }, (_, k) => new Date(Date.UTC(2025, 0, 1 + k)).toISOString().slice(0, 10)), close: number[] = []; for (let i = 0, p = 1000; i < N; i++) close.push(p = Math.round(p * (1 + (rnd() - .5) * .05)));
/** two weeks without trade flow at the start, a day without it, a day with one side only */
const trade = tradeFlow(days.flatMap((d, k) => k < 14 || k === 200 ? [] : [{ d, bv:k === 90 ? 0 : 1e9 * rnd() ** 2, sv:1e9 * rnd() ** 2, bl:1e5 * (1 + rnd()), sl:1e5 * (1 + rnd()), bf:50 + 100 * rnd(), sf:50 + 100 * rnd() }]) as any, N, d => days.indexOf(d))!;
const c: any = { rows:flowRows([], N, () => -1), close, high:close, low:close, volume:close.map(() => 1e6), trade, classification:{} }, ctx: any = { ...c, dates:days, insider:[] };
const REFS = [{ ref:'off' }, { ref:'avg', ref_avg:20 }, { ref:'pctl', ref_pct:80, ref_window:40 }, { ref:'sd', ref_sd:1, ref_sd_len:60 }], of = (id: string, p: any) => Object.fromEntries(A.outputs(id, A.params(id, p)).map(o => [o.k, ALERT_OUTPUTS[id].find(x => x.k === o.k)!.from(tradeFigures(id)(c, A.params(id, p)) as any, p)])) as Record<string, any[]>;

describe('the alerts of the Trade Flow indicators', () => {
  it('each of the registry that reads HAKA/HAKI has them, in the Terminal with the lab list alone, read once a day', () => {
    expect(TRADE_IDS).toEqual(FLOW.filter(r => r.needs === 'trade_flow').map(r => r.id)); expect(TRADE_IDS.length).toBeGreaterThanOrEqual(5); expect(Object.entries((LOOK as any).indicators).filter(([, v]: any) => v.views === 'trade').map(x => x[0]), 'the one the Terminal shows in four views').toEqual([NET_RATIO]);
    for (const id of TRADE_IDS) { expect([hasAlertKind(id, true), A.share(id), needsTrade(id)]).toEqual([true, true, true]); for (const ref of REFS) for (const o of A.outputs(id, A.params(id, ref))) { const s: any = { kind:'contract', indicator:id, output:o.k, params:{} }; expect([!!o.label, !!o.unit, kindOf(s), ofTheDay(s)], `${id} ${o.k}`).toEqual([true, true, o.kind, true]) } }
  });
  it('offers the lines as they are named on the chart, the sides of the chosen line, and the two sides beyond a level', () => {
    const say = (id: string, p: any) => A.outputs(id, A.params(id, p)).map(o => `${o.label} (${o.unit})`);
    expect(say('FL59', REFS[0])).toEqual(['Up days (%)', 'Down days (%)']); expect(say('FL59', REFS[1]).slice(2)).toEqual(['Up days above its reference line (flag)', 'Up days below its reference line (flag)']); expect(say('FL60', REFS[3])).toEqual(['Price Gap (%)', 'Above its band (flag)', 'Below its band (flag)', 'Outside its band (flag)']);
    expect(say('FL61', { ref:'off', level:2 })).toEqual(['Unexplained move (sd)', 'Above +2 SD (flag)', 'Below \u22122 SD (flag)']); expect(say('FL62', REFS[0])).toEqual(['Ticket Size Ratio (\u00d7)']);
    const five = ['Imbalance (%)', 'Flow share (%)', 'Net, bought minus sold (Rp)', 'Buy (Rp)', 'Sell (Rp)']; expect(say('FL58', { show:'imb', slow:true, ref:'off' })).toEqual([...five, 'Imbalance, slow line (%)']); expect(say('FL58', { show:'value', ref:'sd' })).toEqual(five);
    expect(say('FL58', { show:'net', slow:true, ref:'sd' }).slice(5)).toEqual(['Net above its normal range (flag)', 'Net below its normal range (flag)', 'Net outside its normal range (flag)']); expect(say('FL58', { show:'share', ref:'avg' }).slice(5)).toEqual(['Flow share above its reference line (flag)', 'Flow share below its reference line (flag)']);
    // how it is drawn is no part of an alert; the level its sides are counted from is
    for (const id of TRADE_IDS) for (const k of ['plot', 'ref_color', 'money_pct', 'legend']) expect(A.params(id, { [k]:1 }), `${id} ${k}`).not.toHaveProperty(k); expect(A.params('FL61', { level:2 })).toHaveProperty('level', 2);
  });
  it('reads of each what the chart computes, its reference line and its level included', () => { let past = 0;
    for (const r of FLOW.filter(x => x.needs === 'trade_flow' && x.id !== NET_RATIO)) for (const ref of REFS) for (const more of [{}, { window:3 }, ...(r.guides_param ? [{ [r.guides_param]:1 }] : [])]) {
      const p = { ...flowDefaults(r.id), ...ref, ...more } as any, got = of(r.id, p), want = computeFlow(r.id, ctx, p) as any;
      for (const k of r.outputs.filter((x: string) => x !== 'zone')) { expect(got[k], `${r.id} ${k} ${JSON.stringify(more)}`).toEqual(want[k]); expect(got[k].filter((x: any) => x !== null).length).toBeGreaterThan(200) }
      for (const t of ['above', 'below', ...(ref.ref === 'sd' ? ['out'] : [])]) if (ref.ref !== 'off') { expect(got[`value_${t}`], `${r.id} ${t}`).toEqual(want[`value_${t}`]); past += got[`value_${t}`].filter((x: any) => x === 1).length }
      if (r.guides_param) { const L = +p[r.guides_param]; expect(got.zone_1).toEqual(want.value.map((v: any) => v === null ? null : +(v >= L))); expect(got.zone_2).toEqual(want.value.map((v: any) => v === null ? null : +(v <= -L))); expect(got.zone_1.filter((x: any) => x === 1).length).toBeGreaterThan(3) }
    }
    expect(past).toBeGreaterThan(1000);
  });
  it('reads of Net Ratio what each of its four views draws: the figures, the dot outside the normal range, the sides of the line', () => {
    const base: any = { reg:{ id:'FL58', outs:[{ k:'value', r:'histogram' }, { k:'slow', r:'line' }], guides:[0] }, inputs:[{ key:'window', def:5 }], outsOf:() => [], compute:(p: any) => computeFlow('FL58', ctx, { window:p.window, slow_window:p.slow_window }), title:() => '', format:String, meaning:() => ({ paras:[] }) };
    const def = withViews({ def:base, look:(LOOK as any).indicators.FL58, sides:(p: any) => tradeSides(trade, p.window), onCandles:o => o, rupiah:String }); let marks = 0;
    for (const show of ['imb', 'share', 'value', 'net']) for (const ref of REFS) for (const window of [1, 5]) { const p = { window, slow:true, slow_window:20, show, ...ref }, g = of('FL58', p), d = def.compute({ ...p, money_pct:80, money_len:100 }), name = `${show} ${ref.ref} ${window}`;
      expect([g.net, g.buy, g.sell], name).toEqual([d.net, d.buy, d.sell]); expect(g.imb, name).toEqual(d.value); g.share.forEach((x, i) => x === null ? expect(d.share[i]).toBeNull() : expect(x).toBeCloseTo(d.share[i], 9)); if (show === 'imb') expect(g.slow).toEqual(d.slow);
      if (ref.ref === 'off' || show === 'value') { expect(g.value_above).toBeUndefined(); continue }
      if (show === 'share') { const line = d.share_ref, low = d.share_lo ?? line; g.share.forEach((x, i) => { if (x === null || line[i] === null) return; if (Math.abs(x - line[i]) > 1e-6) expect(g.value_above[i], `${name} ${i}`).toBe(+(x > line[i])); if (Math.abs(x - low[i]) > 1e-6) expect(g.value_below[i], `${name} ${i}`).toBe(+(x < low[i])) }) }
      else { if (ref.ref === 'sd') expect(g.value_out, name).toEqual(d.dot); g.net.forEach((x, i) => { if (x === null || d.dot[i] === null) return; expect(d.dot[i], `${name} ${i}`).toBe(ref.ref === 'sd' ? +(g.value_above[i] || g.value_below[i]) : x >= 0 ? g.value_above[i] : g.value_below[i]); marks += d.dot[i] }) } }
    expect(marks).toBeGreaterThan(100);
  });
  it('a stock without trade flow has no figure, and nothing breaks', () => { for (const id of TRADE_IDS) { const o = tradeFigures(id)({ ...c, trade:null }, { ...A.params(id, { ref:'sd' }) }) as any; expect((o.value ?? []).every((x: any) => x === null), id).toBe(true); for (const x of A.outputs(id, A.params(id, { ref:'sd' }))) expect(() => ALERT_OUTPUTS[id].find(y => y.k === x.k)!.from(o, {})).not.toThrow() } });
});
