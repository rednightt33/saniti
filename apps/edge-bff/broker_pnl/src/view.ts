/* The pure parts of two views of the page (the unit tests' target, tests/view.test.ts): the Stocks table's body by windows
   of rows (app.ts; the user 2026-12-06: "untuk sort table juga rada lama", 849 rows on the beta) and the floating ticker
   picker (controls.ts; the user 2026-12-06: "panel ini dibuat floating aja ... bisa drag kiri kanan atas bawah"). */

/** the rows a view shows, [first, last): `top` and `bot` the view's edges, `base` where row 0 starts (all in the same
    coordinates), `rh` a row's height, `n` the rows */
export function vSpan(top: number, bot: number, base: number, rh: number, n: number): [number, number] {
  const f = Math.min(n, Math.max(0, Math.floor((top - base) / rh)));
  return [f, Math.min(n, Math.max(f, Math.ceil((bot - base) / rh)))];
}
/** the rows drawn for a view of rows [f, l): `over` more each way, at least `least` rows, never past [0, n) */
export function vWindow(f: number, l: number, n: number, over: number, least: number): [number, number] {
  const a = Math.max(0, f - over);
  return [a, Math.min(n, Math.max(l + over, a + least))];
}
/** whether drawn rows [a, b) hold the rows in view [f, l) */
export const vHolds = (a: number, b: number, f: number, l: number) => f >= a && l <= b;

/** the floating picker inside the window, `m` px from its edges: its top left corner (a panel taller than the window keeps
    its head in view) */
export function pkClamp(x: number, y: number, w: number, h: number, vw: number, vh: number, m = 8): { x: number; y: number } {
  return { x: Math.round(Math.max(m, Math.min(vw - w - m, x))), y: Math.round(Math.max(m, Math.min(Math.max(m, vh - h - m), y))) };
}
/** a floating picker's place by its box (the user 2026-12-06: it opened at the bottom left of the page): its right edge on
    the box's right edge, just below the box, else just above it, else centred in the window's height when neither has
    room; a box out of the window: centred. `off` the viewer's drag from that place; kept inside the window (pkClamp) */
export function pkPlace(b: { left: number; top: number; right: number; bottom: number }, w: number, h: number, vw: number, vh: number, off: { x: number; y: number } = { x: 0, y: 0 }, m = 8, gap = 6): { x: number; y: number } {
  const seen = b.bottom > 0 && b.top < vh && b.right > 0 && b.left < vw;
  let x = b.right - w, y: number;
  if (!seen) { x = (vw - w) / 2; y = (vh - h) / 2 }
  else if (b.bottom + gap + h <= vh - m) y = b.bottom + gap;
  else if (b.top - gap - h >= m) y = b.top - gap - h;
  else y = (vh - h) / 2;
  if (seen && x < m) x = b.left;                        // a box near the left edge: the panel starts at its left edge
  return pkClamp(x + off.x, y + off.y, w, h, vw, vh, m);
}
/** what a press on the floating picker may not drag it by: its fields, chips, list rows and buttons (a text selection in
    the search field stays a text selection) */
export const PK_NO_DRAG = 'input,button,label,select,textarea,a,.pk-list,.pk-sec,.pk-r,.pk-o';
export const pkHandle = (t: { closest(s: string): unknown } | null) => !!t && !t.closest(PK_NO_DRAG);
