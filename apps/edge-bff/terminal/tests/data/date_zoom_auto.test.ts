/* shared/chart-zoom.ts `dateZoom` with an automatic value axis (`autoY`) and a value range told from the dates in view (`boxed`):
   EXEC-REFINE-23DEC, the checkers' findings a3 F6 and F7 (ERRORS M1021): a wheel and a move change the dates alone while the
   axis is automatic; a Ctrl box hands its window to the chart before the view goes there. */
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { dateZoom, zoomShift, type DWin } from '../../../shared/chart-zoom.ts';

const P = { L:0, R:100, T:0, B:100 };
function chart(o: { auto?: () => boolean; boxed?: (w: DWin) => void }) {
  const z: DWin = { x0:0, x1:100, y0:-10, y1:10 }, F: DWin = { x0:-1000, x1:1000, y0:-1000, y1:1000 };
  const svg = { getBoundingClientRect:() => ({ left:0, top:0, right:100, bottom:120, width:100, height:120 }) };
  const box = { className:'', style:{}, setAttribute() {}, remove() {} };
  const host: any = { style:{ setProperty() {} }, dataset:{}, isConnected:true, addEventListener() {}, removeEventListener() {}, dispatchEvent() {}, appendChild() {}, querySelector:() => null,
    getBoundingClientRect:svg.getBoundingClientRect, setPointerCapture() {}, releasePointerCapture() {}, classList:{ add() {}, remove() {}, toggle() {} } };
  vi.stubGlobal('document', { createElement:() => ({ ...box }), addEventListener() {}, removeEventListener() {} });
  dateZoom(host, { view:() => ({ z, F }), svg:() => svg as any, plot:() => P, reset:'', resetControl:false, home:() => ({ x0:0, x1:100, y0:-10, y1:10 }), paint() {}, hover() {}, leave() {},
    ...(o.auto ? { autoY:o.auto } : {}), ...(o.boxed ? { boxed:o.boxed } : {}) });
  const at = (x: number, y: number, more: object = {}) => ({ clientX:x, clientY:y, button:0, pointerId:1, pointerType:'mouse', type:'pointermove', preventDefault() {}, stopPropagation() {}, ...more });
  return { z, host, at, drag:(x0: number, y0: number, x1: number, y1: number, more: object = {}) => { host.onpointerdown(at(x0, y0, { ...more, type:'pointerdown' })); host.onpointermove(at((x0 + x1) / 2, (y0 + y1) / 2, more)); host.onpointermove(at(x1, y1, more)); host.onpointerup(at(x1, y1, { ...more, type:'pointerup' })) },
    wheel:(d: number) => host.onwheel(at(50, 50, { deltaY:d, deltaX:0 })) };
}
beforeEach(() => { vi.stubGlobal('matchMedia', () => ({ matches:true })) });      // reduced motion: a gesture is there at once
afterEach(() => { vi.unstubAllGlobals() });

describe('a date chart whose value axis is automatic', () => {
  it('a move changes the dates alone; a chart with an axis of its own moves both ways', () => {
    const a = chart({ auto:() => true }); a.drag(50, 50, 70, 90); expect(a.z.x0).toBeCloseTo(-20); expect([a.z.y0, a.z.y1]).toEqual([-10, 10]);
    const b = chart({}); b.drag(50, 50, 70, 90); expect(b.z.x0).toBeCloseTo(-20); expect(b.z.y0).toBeCloseTo(-2);
  });
  it('a wheel leaves the axis the chart has fitted since', () => {
    const a = chart({ auto:() => true }); a.wheel(-300); expect(a.z.x1 - a.z.x0).toBeLessThan(100); a.z.y0 = -40; a.z.y1 = 40; a.wheel(300); expect([a.z.y0, a.z.y1]).toEqual([-40, 40]);
  });
  it('a stretched axis is no longer automatic: the move carries it again', () => {
    const a = chart({ auto:() => false }); a.drag(50, 50, 50, 90); expect(a.z.y0).toBeCloseTo(-2);
  });
  it('a Ctrl box hands its window over before the view goes there', () => {
    let seen: DWin | null = null; const a = chart({ boxed:w => { seen = { ...w }; w.y0 = -1; w.y1 = 1 } });
    a.drag(20, 20, 60, 70, { ctrlKey:true });
    expect(seen!.x0).toBeCloseTo(20); expect(seen!.x1).toBeCloseTo(60); expect(seen!.y1).toBeCloseTo(6); expect(seen!.y0).toBeCloseTo(-4);
    expect([a.z.x0, a.z.x1, a.z.y0, a.z.y1].map(v => +v!.toFixed(6))).toEqual([20, 60, -1, 1]);
  });
  it('data that begins at another place moves a drag under way with it (ERRORS M1940)', () => {
    const a = chart({ auto:() => true }), h = a.host; h.onpointerdown(a.at(50, 50, { type:'pointerdown' })); h.onpointermove(a.at(60, 50)); expect(a.z.x0).toBeCloseTo(-10);
    a.z.x0 -= 1; a.z.x1 -= 1; zoomShift(h, -1); h.onpointermove(a.at(70, 50)); expect([a.z.x0, a.z.x1].map(v => +v.toFixed(6))).toEqual([-21, 79]); h.onpointerup(a.at(70, 50, { type:'pointercancel' }));
    zoomShift({} as any, 5);
  });
});
