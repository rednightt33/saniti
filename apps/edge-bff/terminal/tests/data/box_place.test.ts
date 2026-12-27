// Check C1207 (2026-12-07): the floating boxes' default places (J01: apart at every width) and heights (J04: a cut ends under
// a whole row). src/app/boxPlace.ts; app/indicators.ts placeBox measures the page and applies it.
import { describe, expect, it } from 'vitest';
import { BOX_M, BOX_MIN_H, NARROW_MIN_H, defaultSpot, wholeRows, type BoxMetrics, type Rect, type SpotIn } from '../../src/app/boxPlace';

/** a box of `rows` rows of 26 px under a 72 px head (the Loaders box: head, choices, table header) */
const box = (rows: number, chrome = 72): BoxMetrics => ({ chrome, natural:chrome + rows * 26 + 4, rows:Array.from({ length:rows }, (_, k) => (k + 1) * 26) });
const apart = (a: Rect, b: Rect) => a.x + a.w <= b.x || b.x + b.w <= a.x || a.y + a.h <= b.y || b.y + b.h <= a.y;
/** the boxes of a list placed one after the other, as placeBoxes does */
function placeAll(base: Omit<SpotIn, 'w' | 'm' | 'others'>, boxes: { w: number; m: BoxMetrics }[]): Rect[] {
  const out: Rect[] = [];
  for (const b of boxes) out.push(defaultSpot({ ...base, ...b, others:out.slice() }));
  return out;
}
const inside = (r: Rect, W: number, H: number) => r.x >= BOX_M - 0.5 && r.y >= BOX_M - 0.5 && r.x + r.w <= W - BOX_M + 0.5 && r.y + r.h <= H - BOX_M + 0.5;

describe('J01: a default place is clear of every box before it', () => {
  it('a phone (390 px): the Broker Inventory box goes over the Loaders box, not on it; both inside the chart', () => {
    const W = 390, H = 559, base = { W, H, axis:0, top:300, paneB:H - 8, userH:null, narrow:true };
    const [a, b] = placeAll(base, [{ w:374, m:box(8) }, { w:374, m:box(7, 60) }]);
    expect(apart(a, b)).toBe(true); expect(inside(a, W, H)).toBe(true); expect(inside(b, W, H)).toBe(true);
    expect(a.y + a.h).toBe(H - BOX_M);                                       // the first at the chart's foot
    expect(b.y + b.h).toBeLessThanOrEqual(a.y - BOX_M);                       // the second over it
  });
  it('a short phone chart (433 px) and three boxes: each apart, shorter, at least a head and a row', () => {
    const W = 390, H = 433, base = { W, H, axis:0, top:300, paneB:H - 8, userH:null, narrow:true };
    const r = placeAll({ ...base, stack:3 }, [{ w:374, m:box(8) }, { w:374, m:box(7, 60) }, { w:374, m:box(6) }]);
    for (let i = 0; i < r.length; i++) for (let j = i + 1; j < r.length; j++) expect(apart(r[i], r[j])).toBe(true);
    for (const x of r) { expect(x.h).toBeGreaterThanOrEqual(NARROW_MIN_H); expect(x.y).toBeGreaterThanOrEqual(BOX_M) }
  });
  it('a wide chart with room (1440 px): the boxes side by side as one group in the middle of the chart, each on the pane\'s middle line (the user 2026-12-07, "5. OK")', () => {
    const W = 1080, H = 578, base = { W, H, axis:60, top:146, paneB:540, userH:null, narrow:false, stack:2, stackW:388 + 420 };
    const [a, b] = placeAll(base, [{ w:388, m:box(8) }, { w:420, m:box(7, 60) }]);
    expect(a.x).toBe(Math.round((W - 60 - (388 + 420 + 12)) / 2)); expect(b.x).toBe(a.x + a.w + 12);
    expect(a.y).toBe(Math.round(146 + Math.max(0, (540 - 146 - a.h) / 2))); expect(b.y).toBe(Math.round(146 + Math.max(0, (540 - 146 - b.h) / 2)));
    expect(apart(a, b)).toBe(true);
    /* a box taller than its room ends under a whole row (J04): its middle is that of the height it is drawn at, not of the height
       before the cut (UD658: Loaders with its tabs stood 5.5 px over Broker Inventory's middle) */
    for (let rows = 14; rows < 40; rows++) { const base = { W:1440, H:560, axis:60, top:60, paneB:552, userH:null, narrow:false, stack:2, stackW:388 + 295 }, [a, b] = placeAll(base, [{ w:388, m:box(rows, 171) }, { w:295, m:box(6) }]);
      expect(Math.abs(a.y + a.h / 2 - (b.y + b.h / 2)), `${rows} rows`).toBeLessThanOrEqual(1) }
    // one box alone: the middle of the chart area (left of the axis)
    const one = defaultSpot({ ...base, stack:1, stackW:388, w:388, m:box(8), others:[] });
    expect(one.x).toBe(Math.round((W - 60 - 388) / 2));
  });
  it('a chart too narrow for both side by side (768 px): stacked by the axis, sharing the pane, not clamped over each other', () => {
    const W = 768, H = 668, base = { W, H, axis:60, top:186, paneB:632, userH:null, narrow:false, stack:2, stackW:388 + 420 };
    const [a, b] = placeAll(base, [{ w:388, m:box(14) }, { w:420, m:box(7, 60) }]);     // the Loaders box with Top 10: 440 px of rows
    expect(apart(a, b)).toBe(true); expect(b.y).toBeGreaterThanOrEqual(a.y + a.h); expect(b.y + b.h).toBeLessThanOrEqual(632);
    expect(a.h).toBeLessThanOrEqual(Math.floor((632 - 186 - 8) / 2));
    // without the share (the second box alone taking what the first left) there was no room: the old clamp put it over the first
    const wide = placeAll({ ...base, W:1080 }, [{ w:388, m:box(14) }, { w:420, m:box(7, 60) }]);
    expect(wide[1].x).toBe(wide[0].x + wide[0].w + 12); expect(apart(wide[0], wide[1])).toBe(true);   // room for both: side by side, no share
  });
  it('a box the user placed is kept clear of too', () => {
    const W = 1080, H = 578, base = { W, H, axis:60, top:146, paneB:540, userH:null, narrow:false };
    const user: Rect = { x:500, y:200, w:300, h:200 };                     // dragged over the default spot
    const b = defaultSpot({ ...base, w:388, m:box(6), others:[user] });
    expect(apart(user, b)).toBe(true);
  });
});

describe('J04: a box cut by its room ends under a whole row', () => {
  const m = box(8);                                                          // natural 72 + 208 + 4 = 284
  it('the height drops to the last whole row; the box still scrolls for the rest', () => {
    const h = wholeRows(262, m, BOX_MIN_H);                                  // 262 - 72 = 190: 7 rows of 26 = 182, 8 px of the 8th
    expect(h).toBe(72 + 182); expect(h).toBeLessThan(m.natural);
    expect(m.rows.includes(h - m.chrome)).toBe(true);
  });
  it('a box that fits, or a cut that would leave less than the least height, is left as it is', () => {
    expect(wholeRows(m.natural, m, BOX_MIN_H)).toBe(m.natural);
    expect(wholeRows(150, m, BOX_MIN_H)).toBe(150);                          // 150 - 72 = 78: three whole rows already
    expect(wholeRows(160, m, 150)).toBe(150);                                // 88: three whole rows and 10 px of the fourth
    expect(wholeRows(160, m, 151)).toBe(160);                                // ... unless that leaves less than the least height
  });
  it('the chart-area cap and the narrow cap end on a whole row too (defaultSpot)', () => {
    // UD171: the room is the chart area's (H), not the price pane's: 450 - 8 - 186 = 256 cuts the 284 px box to whole rows
    const wide = defaultSpot({ W:956, H:450, axis:60, top:186, paneB:400, w:388, m, userH:null, narrow:false, others:[] });
    expect(m.rows.includes(wide.h - m.chrome)).toBe(true);
    const phone = defaultSpot({ W:390, H:433, axis:0, top:300, paneB:425, w:374, m, userH:null, narrow:true, others:[] });
    expect(m.rows.includes(phone.h - m.chrome)).toBe(true);
    expect(phone.y + phone.h).toBe(433 - BOX_M);
  });
  it('UD171: a box taller than the room left in the price pane takes its whole height when the chart area has room', () => {
    const r = defaultSpot({ W:956, H:600, axis:60, top:186, paneB:330, w:388, m, userH:null, narrow:false, others:[] });
    expect(r.h).toBe(m.natural);
  });
  it('a height the user gave is kept (no snap)', () => {
    const r = defaultSpot({ W:956, H:508, axis:60, top:186, paneB:448, w:388, m, userH:203, narrow:false, others:[] });
    expect(r.h).toBe(203);
  });  it('UD452 d (the FA5 mockup): the Broker Inventory box, given the browser window\'s foot, takes its whole height past the chart area\'s foot; the window\'s foot still cuts it, on a whole row', () => {
    // the same chart as the J04 cap above (450 px, 256 px of room): with the window 200 px lower the box is whole
    const r = defaultSpot({ W:956, H:450, axis:60, top:186, paneB:400, w:388, m, userH:null, narrow:false, others:[], foot:650 - BOX_M });
    expect(r.h).toBe(m.natural);
    const short = defaultSpot({ W:956, H:450, axis:60, top:186, paneB:400, w:388, m, userH:null, narrow:false, others:[], foot:470 - BOX_M });
    expect(short.h).toBeLessThan(m.natural); expect(m.rows.includes(short.h - m.chrome)).toBe(true);
  });
});
