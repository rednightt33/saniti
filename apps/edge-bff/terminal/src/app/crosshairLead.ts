/* EXEC-CROSSHAIR-FLING (ERRORS M604, the user 2026-12-06: a chart thrown with the mouse glides on, and its crosshair
   "stuck"): which chart leads the shared crosshair.

   lightweight-charts 5.2.1 keeps a crosshair put from code (setCrosshairPosition) at its screen point and puts it back
   there after every scroll or redraw of that chart (model updateCrosshair), firing the chart's crosshair event with a
   point a frame later. A chart that only follows the crosshair must not send that event back: it carries the old screen
   point, so the leading chart's crosshair left the pointer and rode along with the candles while the chart glided after
   a throw, and its legend showed that candle's date. The chart under the pointer leads; the others follow. An event
   without a point (the pointer left a chart, or a crosshair was cleared) always passes, so leaving a chart still clears
   the others. The asset panes held the same rule already (assets.ts, EXEC-TERMINAL-LAG). */

export type CrosshairEvent = { point?: { x: number; y: number } | null };

/** true while the pointer is over `el` (it leads the crosshair); a move sets it too, for a pointer already over the chart
    when the page loads */
export function pointerLead(el: EventTarget): () => boolean {
  let over = false;
  el.addEventListener('pointerenter', () => { over = true });
  el.addEventListener('pointermove', () => { over = true }, { passive:true } as AddEventListenerOptions);
  el.addEventListener('pointerleave', () => { over = false });
  return () => over;
}

/** a crosshair event a following chart fires for a crosshair put there from code: it has a point while the pointer is
    not over that chart. Such an event is not sent on to the other charts. */
export const followerEcho = (p: CrosshairEvent | null | undefined, leads: (() => boolean) | undefined): boolean => !!p?.point && !!leads && !leads();
