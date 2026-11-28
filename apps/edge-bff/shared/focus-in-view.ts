/* A sideways (or downward) scroller that fades at an edge with more content (the scroll cue of the Radar board's rows
   and the Sector page's tables) hides a control under that fade. When the keyboard moves into such a control, the
   scroller is moved so the control stands clear of the fade and its focus ring shows (check 3 RB-2, 2026-11-28). A
   sticky first column counts as the fade on the left. One helper for every page: a new scroller calls it once. */
export const FADE_CLEAR = 44;

export function keepFocusClear(x: HTMLElement, pad = FADE_CLEAR) {
  if (x.dataset.focusClear) return;
  x.dataset.focusClear = '1';
  x.addEventListener('focusin', e => {
    const el = e.target as HTMLElement | null;
    if (!el || el === x || !x.contains(el)) return;
    const xr = x.getBoundingClientRect(), r = el.getBoundingClientRect();
    if (x.scrollWidth > x.clientWidth + 1) {
      const stick = x.dataset.sticky ? (x.querySelector('tr > :first-child') as HTMLElement | null) : null;
      const padL = stick && !stick.contains(el) ? Math.max(pad, stick.getBoundingClientRect().width + 8) : pad;
      const left = xr.left + padL, right = xr.left + x.clientWidth - pad;
      if (stick && stick.contains(el)) { /* the sticky column never scrolls */ }
      else if (r.width > right - left || r.left < left) x.scrollLeft -= left - r.left;
      else if (r.right > right) x.scrollLeft += r.right - right;
    }
    if (x.scrollHeight > x.clientHeight + 1) {
      const top = xr.top, bottom = xr.top + x.clientHeight - pad / 2;
      if (r.bottom > bottom && r.height < bottom - top) x.scrollTop += r.bottom - bottom;
      else if (r.top < top) x.scrollTop -= top - r.top;
    }
  });
}
