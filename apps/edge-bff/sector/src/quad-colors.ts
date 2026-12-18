/* UD450 B f (the user 2026-12-18: "B: perbaiki di ronde refine sekarang"): the four quadrants' hues, one palette for the
   Rotation tab's cards and their windows (UD288 B tied the Rotation map card and its window to one look). The card drew
   Weakening in --amber-400 (cards/rot.ts) and its window in --amber-500 (xv.ts); both now take this one.
   Weakening keeps --amber-500: on the light card it reads 2.79:1 (2.64 on its quadrant's tint) where --amber-400 read 2.03
   (1.92), the nearest of the two to the 3:1 of a mark (WCAG 1.4.11); on the dark card it reads 6.78 (--amber-400 9.32), both
   well above; and it is no longer Energy's own colour (the value of --amber-400, UD419, kept by UD448 A), which a chosen
   Energy head takes on the map (UD422 B, UD433 B). The sector colours are not touched. Every quadrant hue the tab draws
   comes from here: the maps' heads, tails and tints, the compass's arrows (by the angle of a move), the windows' scatter
   corners and tags; the windows' CSS keeps the same value (sector.css .xv-ql.q2, .xv-qbg .q2; tests/follow3.styles.test.mjs
   compares them). */
import type { Quad } from './model.ts';

export const QUAD_HUE: Readonly<Record<Quad, string>> = { Leading: 'var(--up)', Weakening: 'var(--amber-500)', Lagging: 'var(--down)', Improving: 'var(--blue)' };
/** the corners in the order the windows' scatter draws them: top right, bottom right, bottom left, top left */
export const QUAD_CORNERS: readonly string[] = [QUAD_HUE.Leading, QUAD_HUE.Weakening, QUAD_HUE.Lagging, QUAD_HUE.Improving];
/** the colour of a move on the map by its angle (the compass): toward Leading under 90°, Improving under 180°, Lagging under
    270°, Weakening above */
export const angHue = (deg: number) => (deg < 90 ? QUAD_HUE.Leading : deg < 180 ? QUAD_HUE.Improving : deg < 270 ? QUAD_HUE.Lagging : QUAD_HUE.Weakening);
