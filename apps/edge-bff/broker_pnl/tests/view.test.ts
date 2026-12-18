/* The pure parts of two views (src/view.ts): the Stocks table's body by windows of rows (849 rows on the beta; the user
   2026-12-06 "untuk sort table juga rada lama") and the floating ticker picker (the user 2026-12-06 "panel ini dibuat
   floating aja"). The views themselves (scroll, arrow keys, drag, Escape, the phone) are checked in the browser
   (tests/look/check.mjs, steps V and TQ). */
import { describe, expect, it } from 'vitest';
import { PK_NO_DRAG, pkCentre, pkClamp, pkHandle, vHolds, vSpan, vWindow } from '../src/view.ts';

describe('the table body by windows of rows', () => {
  it('reads the rows a view shows from its edges and the first row\'s place', () => {
    expect(vSpan(100, 500, 100, 40, 849)).toEqual([0, 10]);           // the view starts at row 0: 400 px of 40 px rows
    expect(vSpan(100, 500, -1900, 40, 849)).toEqual([50, 60]);        // scrolled 2000 px down
    expect(vSpan(100, 500, 90, 40, 849)).toEqual([0, 11]);            // a row cut at either edge is in view
    expect(vSpan(100, 500, -40000, 40, 849)).toEqual([849, 849]);     // past the end: nothing, never past n
    expect(vSpan(100, 500, 700, 40, 849)).toEqual([0, 0]);            // the table below the view
  });
  it('draws the view and more each way, at least a screenful, inside the table', () => {
    expect(vWindow(50, 60, 849, 30, 60)).toEqual([20, 90]);
    expect(vWindow(0, 10, 849, 30, 60)).toEqual([0, 60]);
    expect(vWindow(840, 849, 849, 30, 60)).toEqual([810, 849]);
    expect(vWindow(0, 0, 12, 30, 60)).toEqual([0, 12]);
  });
  it('draws again only when the view leaves the drawn rows', () => {
    const [a, b] = vWindow(50, 60, 849, 30, 60);
    expect(vHolds(a, b, 50, 60)).toBe(true);
    expect(vHolds(a, b, 75, 89)).toBe(true);
    expect(vHolds(a, b, 85, 95)).toBe(false);
    expect(vHolds(a, b, 15, 25)).toBe(false);
  });
});

describe('the floating ticker picker', () => {
  it('stays inside the window, 8 px from its edges, wherever it is dragged', () => {
    expect(pkClamp(500, 300, 520, 528, 1384, 900)).toEqual({ x: 500, y: 300 });
    expect(pkClamp(-200, -50, 520, 528, 1384, 900)).toEqual({ x: 8, y: 8 });
    expect(pkClamp(2000, 2000, 520, 528, 1384, 900)).toEqual({ x: 856, y: 364 });
    // a panel taller than a phone's window keeps its head in view
    expect(pkClamp(0, 400, 366, 900, 390, 844)).toEqual({ x: 8, y: 8 });
    expect(pkClamp(10.6, 20.4, 100, 100, 1000, 800)).toEqual({ x: 11, y: 20 });
  });
  it('opens in the centre of the window at every open, sized to fit (the user 2026-12-06: "selalu appear di tengah layar")', () => {
    expect(pkCentre(520, 528, 1384, 900)).toEqual({ x: 432, y: 186 });
    expect(pkCentre(760, 470, 1000, 844)).toEqual({ x: 120, y: 187 });
    // a phone: as wide as the window less its margins, centred in its height
    expect(pkCentre(374, 600, 390, 844)).toEqual({ x: 8, y: 122 });
    // taller than the window: its head in view
    expect(pkCentre(520, 1000, 1384, 600)).toEqual({ x: 432, y: 8 });
    // nothing of a box, a scroll or an earlier drag enters it: the same window, the same place
    expect(pkCentre(520, 528, 1384, 900)).toEqual(pkCentre(520, 528, 1384, 900));
  });
  it('is dragged by its head and free areas, never by a field, a chip, a list row or a button', () => {
    // an element that is inside the given kinds (a stand-in for Element.closest)
    const el = (...inside: string[]) => ({ closest: (s: string) => (s.split(',').some(k => inside.includes(k)) ? {} : null) });
    expect(pkHandle(el('.pk-hd'))).toBe(true);
    expect(pkHandle(el('.pk-f'))).toBe(true);
    for (const k of ['input', 'button', 'label', '.pk-list', '.pk-sec', '.pk-r', '.pk-o', '.ugp-list']) expect(pkHandle(el(k)), k).toBe(false);
    expect(pkHandle(null)).toBe(false);
    expect(PK_NO_DRAG.split(',')).toContain('input');
  });
});
