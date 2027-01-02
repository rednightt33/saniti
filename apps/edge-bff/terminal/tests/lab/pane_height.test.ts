/* ERRORS M2073 (the user 2027-01-02, of a line drawn in the Trade Flow pane: "crossing alert = alert akan trigger?"): a line drawn in a pane is compared with the figure the pane draws, at the height it draws it. For every figure of the alert
   list, in every view: what it says of its height is a series the pane has there; a figure the view does not draw says so */
import { describe, expect, it } from 'vitest';
import '../../src/app/lab/deriv/index';
import { F } from '../../src/calc/indicators';
import { derivHooks } from '../../src/app/derivHooks';
import { asFigure, drawingCondition } from '../../src/app/alertModel';
import { ALERT_OUTPUTS } from '../../src/app/lab/deriv/alertOutputs';
import { LINES } from '../../src/app/lab/deriv/look';
import ROWS from '../../src/app/lab/deriv/registry.json';

const N = 900, rnd = (() => { let s = 17; return () => (s = s * 16807 % 2147483647) / 2147483647 })(), col = (f: (i: number) => number) => Array.from({ length:N }, (_, i) => f(i)), V = col(() => 1000 * (1 + 4 * rnd())), W = col(() => 800 * (1 + 4 * rnd())), part = (v: number[]) => v.map(x => x * (rnd() * 1.4 - .7));
const c = col(i => 100 + 8 * Math.sin(i / 17) + rnd()), D: any = { c, fv:V, fu:part(V), sv:W, su:part(W), oi:col(i => 5e4 + 900 * Math.sin(i / 23) + 200 * rnd()), ls:col(() => .5 + 2 * rnd()), fr:col(() => .0001 * (rnd() - .4)), paid:col(() => .0001 * (rnd() - .4)), sh:col(() => 30 * rnd()), lo:col(() => 30 * rnd()), xl:col(() => 50 * rnd()), xs:col(() => 50 * rnd()), yl:col(() => 50 * rnd()), ys:col(() => 50 * rnd()), tl:col(() => 900 * rnd()), ts:col(() => 900 * rnd()), el:c, es:c, step:3600, quiet:{ futures:false, spot:false }, lsBefore:[] }; D.f = D.fu; D.s = D.su;
const bars = { O:c, H:c.map(x => x + 1), L:c.map(x => x - 1), C:c, V, D, T:c.map((_, i) => i * 3600) }, same = (a: any[], b: any[]) => a.length === b?.length && a.every((x, i) => x === null ? b[i] === null : b[i] !== null && Math.abs(x - b[i]) <= 1e-9 * (1 + Math.abs(x)));

describe('the height of a figure in its pane', () => {
  it('is one the pane draws in that view, and every line the pane draws of a figure has it', () => {
    let said = 0; for (const r of ROWS as any[]) { const outs = ALERT_OUTPUTS[r.key]; if (!outs || r.zone !== 'panel') continue; const defaults = Object.fromEntries(r.params.map((q: any) => [q.k, q.def])), of = (k: string) => r.params.find((q: any) => q.k === k)?.opts ?? [undefined];
      for (const show of of('show')) for (const plot of of('plot')) { const p = { ...defaults, ...(show ? { show } : {}), ...(plot ? { plot } : {}) }, raw: any = F[r.key](bars as any, p), turned = new Set(r.outs.filter((o: any) => o.mirror).map((o: any) => o.k.replace(/_l$/, (m: string) => plot === 'Line' ? '' : m))) /* drawn the other way round (EXEC UD1184) */, drawn = (LINES[r.key][show] ?? LINES[r.key]['']).filter(k => r.key !== 'dv_oi_flow' || (plot === 'Line') === /^[xy]/.test(k)); if (!Object.values(raw).some((v: any) => Array.isArray(v) && v.some(x => x !== null))) throw new Error(`${r.key}: no figure`);
        for (const o of outs) { if (o.kind !== 'value' || o.when && !o.when(p)) continue; const h = o.pane ? o.pane(p) : [1, 0] as const, name = `${r.key} ${show ?? ''} ${plot ?? ''}: ${o.k}`; if (!h) continue; const at = o.from(raw, p).map(x => x === null ? null : h[0] * x + h[1]); expect(at.some(x => x !== null), name).toBe(true); expect(drawn.some(k => same(at, turned.has(k) ? raw[k].map((x: any) => x === null ? null : -x) : raw[k])), name).toBe(true); said++ } } }
    expect(said).toBeGreaterThan(40);
  });
  it('goes with the line to the engine where it is not the figure itself, and the window writes the line as the figure', () => {
    const of = (id: string, p: any) => Object.fromEntries(derivHooks.alerts!.outputs(id, derivHooks.alerts!.share(id) ? { ...derivHooks.alerts!.params(id, p), ...p } : p).filter(o => o.kind === 'value').map(o => [o.k, o.height]));
    expect(of('FL58', { show:'net' })).toEqual({ imb:null, share:null, net:[1, 0], buy:null, sell:null }); expect(of('FL58', { show:'value' })).toEqual({ imb:null, share:null, net:[1, 0], buy:[1, 0], sell:[-1, 0] }); expect(of('FL58', { show:'value', plot:'line' }).sell).toEqual([1, 0]); expect(of('FL58', { show:'imb' })).toMatchObject({ imb:[1, 0], slow:[1, 0], net:null });
    expect(of('FL904', { show:'split' })).toEqual({ lost_pct:null, lost_f:[1, -50], lost_d:[1, -50] }); expect([asFigure(-7.7, [1, -50]), asFigure(-2e6, [-1, 0]), asFigure(5, null), asFigure(5)]).toEqual([42.3, 2e6, 5, 5]);
    const s: any = { kind:'contract', indicator:'FL58', output:'sell', params:{} }; expect(drawingCondition(s, 'crosses', 'pane_x', 'd', undefined, [-1, 0]).drawing).toEqual({ set_id:'pane_x', drawing_id:'d', height:[-1, 0] }); expect(drawingCondition(s, 'crosses', 'pane_x', 'd', undefined, [1, 0]).drawing).toEqual({ set_id:'pane_x', drawing_id:'d' });
  });
});
