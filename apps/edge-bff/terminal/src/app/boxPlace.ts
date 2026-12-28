/* The default place and height of an indicator's floating box (FL51 Loaders, FL52 Broker Inventory; app/indicators.ts
   placeBox measures the page and applies the result). Check C1207 (2026-12-07):
   - J01: every box got one default place, by the right axis under the legend rows (a wide chart) or across the chart's
     foot (a narrow one, under 640 px), and only a wide chart moved a box left of the boxes before it, without looking up
     or down or at the chart's left edge. At 390 px the Broker Inventory box lay exactly on the Loaders box (none of its
     controls could be reached), and at 768 px the second box was clamped back over the first. A default place is now
     clear of every box shown before it in the list (a box the user placed included): on a wide chart left of the boxes
     in its way, else on the row under them inside the price pane; on a narrow chart over the box before it.
   - J04: a box taller than its room was cut through a row ("Top 3 hold ..." in half at 1280 x 800); a cut now ends under a
     whole row (`wholeRows`), the box scrolling for the rest (indicators.ts boxMetrics: the scroll kept, see there). */
export interface Rect { x: number; y: number; w: number; h: number }
/** a box's measure: `chrome` its height without the scrolling part, `natural` the height that shows all of it, `rows` the
    bottoms of its rows in the scrolling part's own coordinates */
export interface BoxMetrics { chrome: number; natural: number; rows: number[] }
export const BOX_M = 8, BOX_MIN_W = 344, BOX_MIN_H = 140, BOX_GAP_X = 12, NARROW_MIN_H = 96, NARROW_SHARE = 0.42;

/** a height that cuts the box (it scrolls) ends under its last whole row, when that leaves at least `min` (rounded to a
    whole pixel: the last row and the next one each cross the table's edge by half a pixel at most) */
export function wholeRows(h: number, m: BoxMetrics, min: number): number {
  if (h >= m.natural || !m.rows.length) return h;
  const view = h - m.chrome, fit = m.rows.filter(b => b <= view + 0.5);
  if (!fit.length) return h;
  const cut = view - Math.max(...fit);
  return cut > 0.5 && h - cut >= min ? Math.round(h - cut) : h;
}

export interface SpotIn {
  /** the chart's size, its right axis' width, the first row under the legend rows, the price pane's last usable line */
  W: number; H: number; axis: number; top: number; paneB: number;
  /** the box's width, its measure, a height the user gave it (null: its own) */
  w: number; m: BoxMetrics; userH: number | null;
  narrow: boolean;
  /** the boxes shown before it, in the chart's coordinates */
  others: readonly Rect[];
  /** how many boxes take a default place (this one included; 1 when omitted), and their widths added up: on a narrow
      chart they share its foot; on a wide chart too narrow for them side by side, they share the pane's height */
  stack?: number; stackW?: number;
  /** the lowest line the box may reach, in the chart's coordinates (default: the chart area's foot, H - BOX_M). UD452 d (the
      user 2026-12-18, "Fix all a-d mockup"): the Broker Inventory box is drawn at its full length as the FA5 mockup, down to
      the browser window's foot where the chart area is shorter than its rows; it scrolls only when the window has no room */
  foot?: number;
  /** opens at a side under the legend rows, not in the middle, so that the picked period it draws on stays in sight (DV12, the mock-up the user approved 2026-12-27; `sideOf`) */
  side?: 'left' | 'right'; axisL?: number;
}
/** the side a box stands at, of the two the one that hides less of a picked period (its two ends in the chart's coordinates, null: no period) and of the names after it.
    The profile stands at the period's left end, so that end counts twice. It stays where it is (`now`) unless the other hides clearly less (SIDE_MORE px) */
const SIDE_MORE = 40;
export function sideOf(span: readonly [number, number] | null, w: number, W: number, axisL: number, axis: number, now: 'left' | 'right' = 'right', tags = 170): 'left' | 'right' {
  if (!span) return now;
  const hides = { right:Math.max(0, span[1] + tags - (W - axis - w - BOX_GAP_X)), left:2 * Math.max(0, axisL + BOX_GAP_X + w - Math.max(axisL, span[0])) }, other = now === 'left' ? 'right' : 'left';
  return hides[now] > 0 && hides[other] < hides[now] - SIDE_MORE ? other : now;
}
/** the default place and height of a box, in the chart's coordinates */
export function defaultSpot(s: SpotIn): Rect {
  const { W, H, axis, top, paneB, w, m, userH, narrow, others } = s, n = Math.max(1, s.stack ?? 1);
  const hit = (x: number, y: number, h: number) => others.find(o => o.x < x + w && x < o.x + o.w && o.y < y + h && y < o.y + o.h);
  if (narrow) {
    /* across the chart's foot, each box over the one before it, at most 42 % of the chart's height and at most its share of
       the chart among the boxes there (three boxes on a 433 px chart: 133 px each); where a box the user placed is in the
       way, as tall as the room left (at least a head and a row) */
    let h = userH ?? Math.min(m.natural, Math.round(H * NARROW_SHARE), Math.floor((H - (n + 1) * BOX_M) / n)), y = H - BOX_M - h, o: Rect | undefined;
    while ((o = hit(BOX_M, y, h))) y = o.y - BOX_M - h;
    if (y < BOX_M && userH === null) { const bottom = y + h; h = Math.max(NARROW_MIN_H, bottom - BOX_M); y = bottom - h }
    if (userH === null) { const h2 = wholeRows(h, m, NARROW_MIN_H); y += h - h2; h = h2 }
    return { x:BOX_M, y, w, h };
  }
  /* audit U4: inside the price pane (the lower panes' rows and buttons stay free), the box scrolling. The first row is
     under the legend rows; a box with no room there goes left of the boxes in its way, else on the row under them (as tall
     as the pane leaves it, at least BOX_MIN_H). A chart too narrow for the boxes side by side (768 px: 388 + 420 px of
     boxes) stacks them by the axis, each at most its share of the pane under the legend rows */
  const sideBySide = n <= 1 || (s.stackW ?? 0) + (n - 1) * BOX_GAP_X <= W - axis - BOX_GAP_X - BOX_M;
  const share = sideBySide ? Infinity : Math.max(NARROW_MIN_H, Math.floor((paneB - top - (n - 1) * BOX_M) / n));
  /* UD171 (the user 2026-12-09: "loaders belum auto fit, ketika buka liat masih ada row paling bawah yang tertutup"): a box
     is as tall as its rows down to the chart area's foot, over the lower panes when the price pane is shorter than its
     rows (the box floats); it scrolls only when the chart area has no room left */
  const foot = s.foot ?? H - BOX_M;
  const capAt = (y: number) => userH ?? Math.min(m.natural, Math.max(BOX_MIN_H, foot - y), share);
  const right = W - axis - w - BOX_GAP_X;
  /* the user 2026-12-07 ("ketika di klik tidak exactly appear di tengah layar"; "5. OK": the middle of the chart area,
     the second beside the first, as tall as its rows up to the pane): a box opens in the middle of the price pane, as
     tall as its rows (at most the pane's height under the legend rows, then it scrolls); a box after it goes beside the
     boxes before it (right of them, else left), on the same middle line, else the rows below as before */
  if (s.side === 'left') { const x = (s.axisL ?? 0) + BOX_GAP_X, h = capAt(top); if (!hit(x, top, h)) return { x, y:top, w, h:userH === null ? wholeRows(h, m, BOX_MIN_H) : h } }
  if (!s.side) {
    /* the boxes that open side by side are centred as one group (their widths and gaps); each box on the pane's middle line
       for its own height; a box that finds no room beside the others takes the rows below (as before) */
    /* the middle of the height it is drawn at: a box taller than its room ends under a whole row, and centred on the height before
       that cut it stood half a row above the box beside it (UD658: Loaders with its tabs, 5.5 px) */
    const h = capAt(top), hh = userH === null ? wholeRows(h, m, BOX_MIN_H) : h, mid = Math.round(top + Math.max(0, (paneB - top - hh) / 2));
    const groupW = sideBySide && n > 1 ? (s.stackW ?? w) + (n - 1) * BOX_GAP_X : w, gx = Math.round((W - axis - groupW) / 2);
    const tries = [...(others.length ? others.map(o => o.x + o.w + BOX_GAP_X) : []), gx, ...others.map(o => o.x - w - BOX_GAP_X)];
    for (const x of tries) if (x >= BOX_M && x + w <= W - axis - BOX_M && !hit(x, mid, hh)) return { x, y:mid, w, h:hh };
  }
  const rows = [...new Set([top, ...others.map(o => o.y + o.h + BOX_M)])].filter(v => v >= top).sort((a, b) => a - b);
  for (const y of rows) {
    const h = capAt(y); if (y !== top && y + h > paneB + 0.5) continue;
    let x = right, o: Rect | undefined;
    while ((o = hit(x, y, h)) && x >= BOX_M) x = o.x - w - BOX_GAP_X;
    if (x >= BOX_M && !hit(x, y, h)) return { x, y, w, h:userH === null ? wholeRows(h, m, BOX_MIN_H) : h };
  }
  /* no row holds it: under the lowest box, as tall as the pane leaves (at least a head and a row) */
  const y = Math.max(top, ...others.map(o => o.y + o.h + BOX_M));
  const h = userH ?? Math.max(NARROW_MIN_H, Math.min(m.natural, paneB - y));
  const h2 = userH === null ? wholeRows(h, m, NARROW_MIN_H) : h;
  return { x:right, y:Math.min(y, H - BOX_M - h2), w, h:h2 };
}
