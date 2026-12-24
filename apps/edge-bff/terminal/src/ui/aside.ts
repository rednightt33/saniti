/* EXEC-REFINE-17DEC RF35 (the user 2026-12-19: "Terminal > top broker > expandable table, ketika klik periode custom, maka pop
   up box tidak auto hide untuk bisa select period ... Terutama point 1 takutnya ini masalah struktural"): a pick of a period on
   the main chart (app/rangeSelect.ts) needs the chart free, and what covers it was left to each caller: a pop-out window's
   Custom stayed over the chart, a settings dialog's "On chart" hid itself, Alt+B closed the calendar, the other picks did
   nothing. Now the picker steps aside, for the pick's life, every floating surface that overlaps the chart, and brings each
   back as it was when the pick ends (done, Esc, Cancel, another pick).

   Which surfaces is said by the surfaces themselves, never by the picker or its callers: a floating surface's constructor
   marks it with `markFloating` (`data-float`: a pop-out window ui/floatwin.ts and the page's dim under it, a floating dialog
   ui/floatDialog.ts, the range calendar ui/calendar.ts, the right panel while it is the drawer over the chart app/broker.ts,
   an indicator's box app/indicators.ts). The mark may name the child that is the surface's box (a floating dialog's host
   covers the page, its `.idlg` is what covers the chart). While stepped aside a surface carries `data-aside` (terminal.css:
   not drawn, no pointer); its own rule of a press outside it does not close it meanwhile (the press is the pick's), and it
   takes no key (Esc is the pick's, rangeSelect.ts). */

/** set by a floating surface's constructor; its value, when not empty, is the selector of the child that is its box */
export const FLOAT_MARK = 'data-float';
/** set by the picker on a surface while it is stepped aside */
export const ASIDE_MARK = 'data-aside';

export interface Box { left: number; top: number; right: number; bottom: number }
/** the part of the DOM element the step-aside reads and writes (a stand-in in the tests) */
export interface SurfaceEl {
  getAttribute(n: string): string | null; hasAttribute(n: string): boolean; setAttribute(n: string, v: string): void; removeAttribute(n: string): void;
  getBoundingClientRect(): Box & { width: number; height: number };
  querySelector(sel: string): SurfaceEl | null;
}

/** marks `el` as a floating surface: a pick on the chart steps it aside while it overlaps the chart. `box`: the selector of
    its child that is drawn over the page (a host that covers the page, its dialog inside); none: `el` itself */
export function markFloating(el: Element | null | undefined, box = '') { el?.setAttribute(FLOAT_MARK, box) }

/** two boxes overlap by more than `min` px on both axes (a box beside another, edge to edge, does not) */
export const overlaps = (a: Box, b: Box, min = 1) =>
  Math.min(a.right, b.right) - Math.max(a.left, b.left) > min && Math.min(a.bottom, b.bottom) - Math.max(a.top, b.top) > min;

/** the box a surface covers: the child its mark names, or itself */
const boxOf = (el: SurfaceEl) => { const sel = el.getAttribute(FLOAT_MARK) || ''; return sel ? el.querySelector(sel) : el };

/** every marked surface of `surfaces` that is drawn and overlaps `area` is stepped aside; the returned function brings back
    exactly those (a surface removed meanwhile is left alone) */
export function stepAside(area: Box, surfaces: Iterable<SurfaceEl>): () => void {
  const moved: SurfaceEl[] = [];
  for (const el of surfaces) {
    if (el.hasAttribute(ASIDE_MARK)) continue;                          // stepped aside already (by a pick not ended)
    const b = boxOf(el), r = b?.getBoundingClientRect();
    if (!r || r.width <= 0 || r.height <= 0 || !overlaps(r, area)) continue;   // hidden (0 x 0), or beside the chart
    el.setAttribute(ASIDE_MARK, ''); moved.push(el);
  }
  return () => { for (const el of moved) el.removeAttribute(ASIDE_MARK) };
}

/** true while `el`, a surface it is in, or a surface inside it is stepped aside: its outside rule and its keys wait */
export const isAside = (el: Element | null | undefined) => !!el && (!!el.closest(`[${ASIDE_MARK}]`) || !!el.querySelector(`[${ASIDE_MARK}]`));

/** the way back to a control: itself while it is on the page, else the control that took its place in the same surface (a
    window's controls drawn again by the pick's result: the same tag, data attributes and name), else none */
export function focusKey(el: Element | null): (() => HTMLElement | null) | null {
  if (!el || !(el as HTMLElement).focus || el === el.ownerDocument?.body || el === el.ownerDocument?.documentElement) return null;
  const root = el.closest(`[${FLOAT_MARK}]`);
  const attrs = [...el.attributes].filter(a => a.name.startsWith('data-') || a.name === 'aria-label').map(a => `[${a.name}="${CSS.escape(a.value)}"]`).join('');
  const sel = el.tagName.toLowerCase() + attrs;
  return () => el.isConnected ? el as HTMLElement : (root?.isConnected && attrs ? root.querySelector(sel) as HTMLElement | null : null);
}
