/* EXEC-REFINE-23DEC D13: which drawings a Ctrl box holds (app/pickBox.ts). */
import { describe, expect, it } from 'vitest';
import { inBox, onPane, STEP, type Pt } from '../../src/app/pickBox';

const box = { x0:100, y0:100, x1:200, y1:180 };
/** a line's hit test as the library's: within 4 px of the segment, or of the whole line when it is extended */
const seg = (a: Pt, b: Pt, extended = false) => (p: Pt) => {
  const dx = b.x - a.x, dy = b.y - a.y, l2 = dx * dx + dy * dy; let t = ((p.x - a.x) * dx + (p.y - a.y) * dy) / l2;
  if (!extended) t = Math.max(0, Math.min(1, t)); return Math.hypot(p.x - a.x - t * dx, p.y - a.y - t * dy) <= 4;
};
const no = () => false;
describe('a drawing in the box', () => {
  it('a point inside is enough', () => { expect(inBox([{ x:150, y:120 }, { x:900, y:900 }], box, no)).toBe(true) });
  it('a line that only crosses it, both ends outside', () => { const a = { x:50, y:150 }, b = { x:400, y:140 }; expect(inBox([a, b], box, seg(a, b))).toBe(true) });
  it('an extended line whose points are far away', () => { const a = { x:400, y:140 }, b = { x:500, y:140 }; expect(inBox([a, b], box, seg(a, b))).toBe(false); expect(inBox([a, b], box, seg(a, b, true))).toBe(true) });
  it('a steep thin line cannot slip between two tests', () => { for (let x = 100; x <= 200; x += .5) { const a = { x, y:0 }, b = { x, y:400 }; expect(inBox([a, b], box, p => Math.abs(p.x - x) <= STEP / 2)).toBe(true) } });
  it('one beside it is not selected', () => { const a = { x:210, y:100 }, b = { x:300, y:180 }; expect(inBox([a, b], box, seg(a, b))).toBe(false); expect(inBox([], box, no)).toBe(false) });
});
describe('the box on a pane', () => {
  it('is moved to the pane and cut to it', () => { expect(onPane({ left:90, top:40, right:300, bottom:500 }, { left:100, top:50, w:150, h:200 })).toEqual({ x0:0, y0:0, x1:150, y1:200 }) });
  it('is none on a pane it does not reach', () => { expect(onPane({ left:90, top:40, right:300, bottom:100 }, { left:100, top:200, w:150, h:200 })).toBeNull() });
});
