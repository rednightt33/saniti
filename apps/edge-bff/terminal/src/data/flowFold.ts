/* The Flow Timeline's first fold (app/flow.ts finishFlow). U1: on a short screen it starts folded for a user who never chose,
   so the price chart keeps its room; the user's own choice (`ml.flow.collapsed`, a layout setting) always wins.
   EXEC-REFINE-17DEC UD496 B (the user 2026-12-19: "B naikkan ke 700 - tapi harus ada tombol auto pin supaya gak auto
   terlipat"): the line is 700 px of the Terminal's frame (650 before: a 14" laptop's frame is 657 px once the shell hides its
   tabs, RF30), and a pin on the Flow Timeline's head keeps it from folding by itself (`ml.flow.pin`, per browser: it is
   about this screen's height, so it is not a layout setting, app/layouts.ts NOT_LAYOUT). Pinned, the user's own fold still
   works and is kept as before. Pure: the page reads the values. */

/** below this height of the Terminal's frame (px) the Flow Timeline starts folded for a user who never chose */
export const FOLD_BELOW = 700;
/** the browser's pin: '1' pinned (never folds by itself), absent not */
export const PIN_KEY = 'ml.flow.pin';

/** whether the Flow Timeline starts folded: the user's stored choice ('1' folded, '0' open), else folded by itself on a frame
    shorter than FOLD_BELOW (the page fitted to its frame, `fit`) unless pinned */
export function startsFolded(stored: string | null, pinned: boolean, fit: boolean, height: number): boolean {
  if (stored === '1') return true;
  if (stored !== null) return false;
  return fit && !pinned && height < FOLD_BELOW;
}
