/* ==========================================================================
   One way a pop is placed over the page (ERRORS M760, check round agents_20261215-flupdate-r1: A10-01, A4-01..03,
   A5-01, A5-02, A6-02, A6-06, A9-01, A9-04). The rule came from the settings dialog's broker list (the user 2026-12-07:
   a list opened inside the dialog's scrolling body showed two rows): the pop is fixed over the page, under its anchor
   where it fits whole, else above it where it fits whole, else on the side with more room, cut to it (in the middle of
   the window when neither side has room), its right edge on the
   anchor's (or its left edge: align 'left'), and kept whole inside the window: wider than the window it is clamped,
   taller than the room it is cut to the room and scrolls. It is placed from where a fixed box lands at (0, 0), so a
   transformed container (a dragged dialog) is allowed for. Every pop of the Terminal that can outgrow its place takes
   it here: the Flow filters' lists in a dialog, the Flow Timeline's "By type", box A's "+ Add broker" list.
   ========================================================================== */

export interface FloatOptions { align?: 'left' | 'right'; margin?: number; gap?: number }

export function floatAt(pop: HTMLElement, anchor: HTMLElement, o: FloatOptions = {}) {
  const M = o.margin ?? 8, GAP = o.gap ?? 6;
  pop.style.translate = ''; pop.style.maxHeight = ''; pop.style.left = '0px'; pop.style.top = '0px';
  const z = pop.getBoundingClientRect(), b = anchor.getBoundingClientRect(), want = z.height;
  const below = innerHeight - M - (b.bottom + GAP), above = b.top - GAP - M, need = Math.min(want, 200);
  let h: number, top: number;
  /* the side the whole pop fits first (under, then above); else the side with more room, cut to it */
  if (below >= want) { h = want; top = b.bottom + GAP }
  else if (above >= want) { h = want; top = b.top - GAP - h }
  else if (below >= need || (below >= above && below >= 120)) { h = Math.min(want, below); top = b.bottom + GAP }
  else if (above >= need || above >= 120) { h = Math.min(want, above); top = b.top - GAP - h }
  else { h = Math.min(want, innerHeight - 2 * M); top = (innerHeight - h) / 2 }
  const w = Math.min(z.width, innerWidth - 2 * M);
  const x = o.align === 'left' ? b.left : b.right - w;
  const left = Math.min(Math.max(M, x), innerWidth - M - w);
  if (h < want) pop.style.maxHeight = Math.round(h) + 'px';
  pop.style.left = Math.round(left - z.left) + 'px'; pop.style.top = Math.round(top - z.top) + 'px';
}
