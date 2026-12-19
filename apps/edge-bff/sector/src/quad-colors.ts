/* UD450 B f (the user 2026-12-18: "B: perbaiki di ronde refine sekarang"): the four quadrants' hues, one palette for the
   Rotation tab's cards and their windows (UD288 B tied the Rotation map card and its window to one look). The card drew
   Weakening in --amber-400 (cards/rot.ts) and its window in --amber-500 (xv.ts); both now take this one.
   Weakening keeps --amber-500: on the light card it reads 2.79:1 (2.64 on its quadrant's tint) where --amber-400 read 2.03
   (1.92), the nearest of the two to the 3:1 of a mark (WCAG 1.4.11); on the dark card it reads 6.78 (--amber-400 9.32), both
   well above; and it is no longer Energy's own colour (the value of --amber-400, UD419, kept by UD448 A), which a chosen
   Energy head takes on the map (UD422 B, UD433 B). The sector colours are not touched. Every quadrant hue the tab draws
   comes from here: the maps' heads, tails and tints, the compass's arrows (by the angle of a move), the windows' scatter
   corners and the dots of their tags (tests/follow3.test.ts).

   UD462 B (the user 2026-12-19: "B samakan dengan kartu"): the quadrants' corner names and tints, one look for the Rotation
   map card (cards/rot.ts rotA) and every window's quadrant scatter (xv.ts scatterChart: the Rotation map window, and the
   Momentum, stock momentum quadrant and pair windows that draw the same corners). They were two: the card wrote its names in
   the tag inks and tinted 7/8/6/6 %; the window wrote them in the hue itself (WEAKENING --amber-500, 2.6:1 on the light
   window) and tinted 6/6/5/5 %. Both now draw through quadTints and quadName below, with the card's values:
   - a quadrant's name, or any word of a quadrant (the windows' Quadrant tags, the compass's angles), in its tag ink
     (QUAD_TEXT: --green-tag, --amber-tag, --red-tag, --blue-tag; design system rule 12, text 4.5:1 or more: on their tints
     light 5.07, 4.97, 5.09 and 5.10, dark (the theme's --green, --amber, --red, --blue) 8.82, 9.12, 6.25 and 7.01, measured
     by the look step), never the hue (a mark's colour: the window's WEAKENING read 2.6:1, its Weakening tag 2.79:1);
   - its tint the hue mixed into the surface at QUAD_TINT_PCT (Leading 7 %, Weakening 8 %, Lagging 6 %, Improving 6 %);
   - the name in QUAD_NAME's type (700 10.5 px, 0.63 px letter spacing, upper case).
   No surface keeps a value of its own (tests/follow3.test.ts, tests/look/refine17.mjs "UD462"). */
import type { Quad } from './model.ts';
import type { Ink } from '../../shared/smooth-scatter.ts';

export const QUAD_HUE: Readonly<Record<Quad, string>> = { Leading: 'var(--up)', Weakening: 'var(--amber-500)', Lagging: 'var(--down)', Improving: 'var(--blue)' };
/** the corners in the order the windows' scatter draws them: top right, bottom right, bottom left, top left */
export const QUAD_ORDER: readonly Quad[] = ['Leading', 'Weakening', 'Lagging', 'Improving'];
export const QUAD_CORNERS: readonly string[] = QUAD_ORDER.map(q => QUAD_HUE[q]);
/** the colour of a move on the map by its angle (the compass): toward Leading under 90°, Improving under 180°, Lagging under
    270°, Weakening above */
export const angHue = (deg: number) => (deg < 90 ? QUAD_HUE.Leading : deg < 180 ? QUAD_HUE.Improving : deg < 270 ? QUAD_HUE.Lagging : QUAD_HUE.Weakening);

/** UD462 B: a quadrant's words (its corner name, its tag, an angle toward it) in its tag ink */
export const QUAD_TEXT: Readonly<Record<Quad, string>> = { Leading: 'var(--green-tag)', Weakening: 'var(--amber-tag)', Lagging: 'var(--red-tag)', Improving: 'var(--blue-tag)' };
/** UD462 B: how much of its hue a quadrant's tint holds, in % (the Rotation card's values) */
export const QUAD_TINT_PCT: Readonly<Record<Quad, number>> = { Leading: 7, Weakening: 8, Lagging: 6, Improving: 6 };
/** a quadrant's tint (CSS): its hue mixed into the surface */
export const quadTint = (q: Quad) => `color-mix(in srgb,${QUAD_HUE[q]} ${QUAD_TINT_PCT[q]}%,transparent)`;
/** UD462 B: a corner name's type, its letter spacing in px */
export const QUAD_NAME = { font: '700 10.5px', ls: 0.63 } as const;

/** the four tints of a plot `P` split at the pixel (cx, cy), the split kept inside the plot: Leading top right, Weakening
    bottom right, Lagging bottom left, Improving top left */
export function quadTints(k: Ink, P: { L: number; T: number; R: number; B: number }, cx: number, cy: number): void {
  const x = Math.max(P.L, Math.min(P.R, cx)), y = Math.max(P.T, Math.min(P.B, cy));
  k.rect(x, P.T, P.R - x, y - P.T, { fill: quadTint('Leading') });
  k.rect(x, y, P.R - x, P.B - y, { fill: quadTint('Weakening') });
  k.rect(P.L, y, x - P.L, P.B - y, { fill: quadTint('Lagging') });
  k.rect(P.L, P.T, x - P.L, y - P.T, { fill: quadTint('Improving') });
}
/** the width of a corner name `t` as quadName draws it (its letter spacing included) */
export const quadNameW = (k: Ink, t: string) => k.textW(t.toUpperCase(), QUAD_NAME.font) + t.length * QUAD_NAME.ls;
/** a quadrant's name `t` in the corner of quadrant `q`, at (x, y) anchored `a`; `tag` names it for the browser checks */
export const quadName = (k: Ink, q: Quad, t: string, x: number, y: number, a: 'start' | 'end', tag: string) =>
  k.text(t.toUpperCase(), x, y, { a, font: QUAD_NAME.font, ls: QUAD_NAME.ls, c: QUAD_TEXT[q], tag });
