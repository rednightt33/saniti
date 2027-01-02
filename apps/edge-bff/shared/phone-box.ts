/* Every box a page opens on a phone comes from below (phone-box-core.ts says how): here with the page's drawings watched as they are made, which is for every page but the
   Screener, whose bundle holds no MutationObserver (EXEC-SCREENER-V21): phone-box-press.ts. */
import { startBoxes, type Watch } from './phone-box-core.ts';
export { boxPhone, shutBox } from './phone-box-core.ts';

/* a page's drawings are many: what stands over it is looked for once after them, before the browser paints */
function drawn(): Watch {
  let asked = false, look = () => {}; const seen = new MutationObserver(() => { if (asked) return; asked = true; queueMicrotask(() => { asked = false; look() }) });
  return { start: l => { look = l; seen.observe(document.body, { childList: true, subtree: true, attributes: true, attributeFilter: ['hidden', 'open', 'aria-modal', 'class'] }) }, stop: () => seen.disconnect(), done: () => { seen.takeRecords() } };
}
/** once a page; a second call does nothing */
export const phoneBoxes = (): void => { if (typeof MutationObserver === 'function') startBoxes(drawn(), (bar, turned) => new MutationObserver(turned).observe(bar, { attributes: true, attributeFilter: ['data-phone-bar'] })) };
