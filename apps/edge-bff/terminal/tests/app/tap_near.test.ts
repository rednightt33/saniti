/* The user 2027-01-01 ("Klik horizontal line should appear option untuk remove. Ini berlaku untuk semua drawing"): a finger's tap beside a drawing
   (app/drawChoice.ts nearest, tapNear). */
import { describe, expect, it } from 'vitest';
import { nearest, TAP_RINGS, tapNear } from '../../src/app/drawChoice';

type P = { x: number; y: number };
/** a surface with lines at these heights, taken within the library's 6 px */
function surface(lines: Record<string, number>) {
  let sel: string[] = []; const m = { tool: () => null as string | null, selection: () => sel, select: (s: string[]) => { sel = s }, panePoint: (e: P & { clientX: number; clientY: number }) => ({ x: e.clientX, y: e.clientY }),
    hitTopmost: (p: P) => { const id = Object.keys(lines).find(k => Math.abs(lines[k] - p.y) <= 6); return id ? { drawing: { id }, mode: { hit: 'body' } } : null } };
  return m as typeof m & any;
}
const fire = (el: HTMLElement, type: string, x: number, y: number, t: number, more = {}) => { const e = new Event(type, { bubbles: true }); Object.defineProperty(e, 'timeStamp', { value: t }); el.dispatchEvent(Object.assign(e, { clientX: x, clientY: y, pointerId: 1, isPrimary: true, pointerType: 'touch', ...more })) };
const setup = (m: any, on = true) => { const el = new EventTarget() as HTMLElement; tapNear(el, () => [m], () => [m], () => on); return el };

describe('nearest', () => {
  it('takes the line at the point before one farther off', () => { expect(nearest(surface({ far: 88, at: 100 }), { x: 50, y: 100 })?.drawing.id).toBe('at') });
  it('reaches to the last ring and the library\'s own 6 px, no farther', () => { const r = Math.max(...TAP_RINGS) + 6; expect(nearest(surface({ a: 100 + r }), { x: 50, y: 100 })?.drawing.id).toBe('a'); expect(nearest(surface({ a: 101 + r }), { x: 50, y: 100 })).toBeNull() });
});
describe('a tap beside a line', () => {
  it('chooses it', () => { const m = surface({ a: 115 }), el = setup(m); fire(el, 'pointerdown', 50, 100, 0); fire(el, 'pointerup', 52, 101, 90); expect(m.selection()).toEqual(['a']) });
  it.each([['a finger that moves the chart', 50, 140, 90, {}], ['a finger that rests', 50, 100, 900, {}], ['a mouse', 50, 100, 90, { pointerType: 'mouse' }]])('not by %s', (_, x, y, t, more) => { const m = surface({ a: 115 }), el = setup(m); fire(el, 'pointerdown', 50, 100, 0, more); fire(el, 'pointerup', x, y, t, more); expect(m.selection()).toEqual([]) });
  it('not while a tool is armed, nor off a phone, nor over what is chosen', () => {
    const armed = surface({ a: 115 }); armed.tool = () => 'ray'; const off = surface({ a: 115 }), had = surface({ a: 115 }); had.select(['b']);
    for (const [m, on] of [[armed, true], [off, false], [had, true]] as const) { const el = setup(m, on); fire(el, 'pointerdown', 50, 100, 0); fire(el, 'pointerup', 50, 100, 90) }
    expect([armed.selection(), off.selection(), had.selection()]).toEqual([[], [], ['b']]);
  });
});
