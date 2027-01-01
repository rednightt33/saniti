/* phone-box.ts for a page whose bundle holds no MutationObserver (the Screener's rule, EXEC-SCREENER-V21): what a page opens, closes or draws follows a press, a key, a
   typed letter or a moved focus, and is looked for in the next frame, before it is painted; a box drawn again by an answer says so itself: its first part is new, and the
   page's style gives it an animation of this name (`html[data-box] .pf-win>:first-child{animation:pw-seen 1ms}`). */
import { startBoxes } from './phone-box-core.ts';
const AFTER = ['pointerdown', 'mousedown', 'click', 'keydown', 'input', 'change', 'focusin'];
export function phoneBoxes(): void {
  let asked = false, look = () => {}; const ask = () => { if (!asked) { asked = true; requestAnimationFrame(() => { asked = false; look() }) } }, seen = (e: AnimationEvent) => { if (e.animationName === 'pw-seen') ask() };
  startBoxes({ start: l => { look = l; for (const t of AFTER) addEventListener(t, ask, true); addEventListener('animationstart', seen, true) }, stop: () => { for (const t of AFTER) removeEventListener(t, ask, true); removeEventListener('animationstart', seen, true) } },
    // the bar's flag is written just after the screen has turned
    (_bar, turned) => addEventListener('resize', () => { turned(); setTimeout(turned, 300) }));
}
