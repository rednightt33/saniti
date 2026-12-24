/* EXEC-REFINE-23DEC D29 (the user 2026-12-24: "klik line maka meng highlight juga"): the line under a click. A line's points in
   the pane's px, joined as the chart joins them (`step`: along, then up or down); null is a gap. */
export type Pt = { x: number; y: number };
/** how far from a line, in px, a click still means that line */
export const LINE_NEAR = 6;
const toSegment = (p: Pt, a: Pt, b: Pt) => {
  const dx = b.x - a.x, dy = b.y - a.y, len = dx * dx + dy * dy, t = len ? Math.max(0, Math.min(1, ((p.x - a.x) * dx + (p.y - a.y) * dy) / len)) : 0;
  return Math.hypot(p.x - a.x - t * dx, p.y - a.y - t * dy);
};
export function lineDistance(p: Pt, points: readonly (Pt | null)[], step = false): number {
  let best = Infinity, was: Pt | null = null;
  for (const q of points) {
    if (q) {
      if (!was) best = Math.min(best, Math.hypot(p.x - q.x, p.y - q.y));
      else if (step) { const corner = { x:q.x, y:was.y }; best = Math.min(best, toSegment(p, was, corner), toSegment(p, corner, q)) }
      else best = Math.min(best, toSegment(p, was, q));
    }
    was = q;
  }
  return best;
}
