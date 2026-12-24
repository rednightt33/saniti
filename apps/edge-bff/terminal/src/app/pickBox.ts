/* EXEC-REFINE-23DEC D13 (the user 2026-12-23, UD519 A, UD537 "ok"): Ctrl or Cmd + drag on a Terminal chart draws a box and
   selects the drawings in it, as TradingView does; Shift + drag is the box zoom there (shared/smooth-nav.ts `pickBox`). The
   drawing library moves, removes (Delete) and lets go (Esc) a selection by itself. Pure: which drawing a box holds. */
export interface Box { x0: number; y0: number; x1: number; y1: number }
export interface Pt { x: number; y: number }
/** px between two tests along the box's edge: under twice the library's hit distance, so no line slips through */
export const STEP = 4;

/** A drawing is in the box when a point of it is, or when any part of it crosses the box's edge (`hit`: the library's own hit
    test, so a level, an extended line and a filled area count as they do under the pointer). */
export function inBox(pts: (Pt | null)[], b: Box, hit: (p: Pt) => boolean): boolean {
  if (pts.some(p => p && p.x >= b.x0 && p.x <= b.x1 && p.y >= b.y0 && p.y <= b.y1)) return true;
  for (let x = b.x0; ; x = Math.min(x + STEP, b.x1)) { if (hit({ x, y:b.y0 }) || hit({ x, y:b.y1 })) return true; if (x >= b.x1) break }
  for (let y = b.y0; ; y = Math.min(y + STEP, b.y1)) { if (hit({ x:b.x0, y }) || hit({ x:b.x1, y })) return true; if (y >= b.y1) break }
  return false;
}

/** the box, in client px, on a pane whose plot starts at (`left`, `top`) and is `w` × `h`: null when it is not on it */
export function onPane(r: { left: number; top: number; right: number; bottom: number }, p: { left: number; top: number; w: number; h: number }): Box | null {
  const b = { x0:Math.max(0, r.left - p.left), y0:Math.max(0, r.top - p.top), x1:Math.min(p.w, r.right - p.left), y1:Math.min(p.h, r.bottom - p.top) };
  return b.x1 > b.x0 && b.y1 > b.y0 ? b : null;
}
