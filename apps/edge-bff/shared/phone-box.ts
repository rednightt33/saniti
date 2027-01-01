/* The phone QA of 2027-01-01 (verification/mobile_qa/REPORT.md; the user: "Ok", "kerjakan semua"): one rule for every box a page opens on a phone, whatever the
   page calls it. A box was placed beside its button, as on a desktop: its Cancel and Apply stood under the screen's edge, its left half beside it, and it closed
   only by a key a phone has not.

   - A box of the class `pf-win` comes from below: as wide as the screen, its name and a × always in sight, its content scrolling under them, a grey behind it. The
     page opens, draws and closes it as before; here it gets the head and the grey, again after each drawing. Its name is its aria-label.
   - The page behind an open box (a `pf-win`, and whatever says aria-modal) stands still.
   - The phone's Back closes the box in front first: EDGE's frame (static/edge-app.js, backCloses) is told that one is open and asks back for its closing.
   A box closes as the page closes it: by the Escape it listens to, else by a press beside it. Nothing here names a page or a box.

   html[data-box] is there while EDGE's bar is the phone's, and on a phone that lies (a touch screen lower than 480 px). The look: phone-box.css. */
import { pullDown, SHEET_ICON } from './phone-sheet.ts';
import { touchHints } from './touch-hints.ts';

const there = typeof document !== 'undefined' && typeof matchMedia === 'function';       // a test of a page's figures has no document
const shell = (): HTMLElement | null => { try { return parent !== window && parent.document ? parent.document.documentElement : null } catch { return null } };
const root = there ? document.documentElement : null as unknown as HTMLElement, bar = there ? shell() : null, low = there ? matchMedia('(pointer:coarse) and (max-height:480px)') : null;
/** whether a box stands as on a phone now */
export const boxPhone = () => !!bar?.hasAttribute('data-phone-bar') || !!low?.matches;

const up = (e: Element) => e.getClientRects().length > 0 && getComputedStyle(e).visibility !== 'hidden';
const boxes = () => [...document.querySelectorAll<HTMLElement>('.pf-win')].filter(up);
/** what covers the page, the last one in front */
const covers = () => [...document.querySelectorAll<HTMLElement>('.pf-win,[aria-modal=true],dialog[open]')].filter(up);

/** closes a box as a person would: Escape where it stands, else a press beside it */
export function shutBox(el: HTMLElement): void {
  const at = el.contains(document.activeElement) ? document.activeElement! : el;
  at.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', code: 'Escape', bubbles: true, cancelable: true }));
  if (!el.isConnected || !up(el)) return;
  if (el instanceof HTMLDialogElement) { el.close(); return }
  document.body.dispatchEvent(new PointerEvent('pointerdown', { bubbles: true, cancelable: true })); document.body.dispatchEvent(new MouseEvent('mousedown', { bubbles: true, cancelable: true })); document.body.dispatchEvent(new MouseEvent('click', { bubbles: true, cancelable: true }));
}

const veils = new Map<HTMLElement, HTMLElement>();
/* the head stands last in the box and is drawn first (order): a page that compares its box with its next drawing finds its own children in their places */
function dress(el: HTMLElement, first: boolean): void {
  if (!el.querySelector(':scope>.pw-h')) {
    const h = document.createElement('div'), name = document.createElement('strong'), x = document.createElement('button'); h.className = 'pw-h'; h.innerHTML = '<i class="pw-grip" aria-hidden="true"></i>';
    name.textContent = el.getAttribute('aria-label') || ''; x.type = 'button'; x.className = 'pw-x'; x.setAttribute('aria-label', 'Close'); x.innerHTML = SHEET_ICON.close; h.append(name, x);
    for (const t of ['pointerdown', 'mousedown', 'click']) h.addEventListener(t, e => e.stopPropagation());
    x.onclick = () => shutBox(el); pullDown(h, el, () => shutBox(el)); el.append(h);
  } else { const n = el.querySelector(':scope>.pw-h>strong')!, t = el.getAttribute('aria-label') || ''; if (n.textContent !== t) n.textContent = t }
  let v = veils.get(el);
  if (!v) {
    v = document.createElement('i'); v.className = 'pw-veil'; v.setAttribute('aria-hidden', 'true'); veils.set(el, v);
    for (const t of ['pointerdown', 'mousedown']) v.addEventListener(t, e => e.stopPropagation()); v.addEventListener('click', e => { e.stopPropagation(); shutBox(el) });
    // a field that takes the focus by itself would bring the keyboard over the box; the place of the list must not jump while one types
    const a = document.activeElement; el.classList.toggle('pw-tall', !!el.querySelector('input:is([type=text],[type=search],:not([type]))'));
    if (first && a instanceof HTMLInputElement && el.contains(a) && !/^(checkbox|radio|button)$/.test(a.type)) { if (!el.hasAttribute('tabindex')) el.tabIndex = -1; el.focus({ preventScroll: true }) }
  }
  if (v.previousElementSibling !== el) el.after(v);
}
function undress(el: HTMLElement): void { veils.get(el)?.remove(); veils.delete(el); el.classList.remove('pw-tall'); el.querySelector(':scope>.pw-h')?.remove() }

/** the parts that scroll under an open box */
const held = new Set<HTMLElement>();
function hold(on: boolean): void {
  if (!on) { held.forEach(e => e.removeAttribute('data-pw-held')); held.clear(); return }
  if (held.size) return;
  for (const e of [root, document.body, ...document.querySelectorAll<HTMLElement>('body>*,body>*>*')]) if (e === root || /auto|scroll/.test(getComputedStyle(e).overflowY) && e.scrollHeight > e.clientHeight + 1 && !e.closest('.pf-win,[aria-modal=true],dialog')) { e.setAttribute('data-pw-held', ''); held.add(e) }
}

let told = 0;
function look(): void {
  const on = boxPhone(), now = on ? boxes() : []; if (root.hasAttribute('data-box') !== on) root.toggleAttribute('data-box', on);
  const had = veils.size > 0; for (const el of [...veils.keys()]) if (!now.includes(el)) undress(el);
  now.forEach(el => dress(el, !had));                        // a box drawn whole again while one types in it keeps its cursor
  const n = on ? covers().length : 0; hold(n > 0);
  if (n !== told) { told = n; if (bar) parent.postMessage({ type: 'edge-box', open: n }, location.origin) }
  seen.takeRecords();
}
/* a page's drawings are many: what stands over it is looked for once after them, before the browser paints */
let asked = false;
const seen = there ? new MutationObserver(() => { if (asked) return; asked = true; queueMicrotask(() => { asked = false; look() }) }) : null as unknown as MutationObserver;
let started = false;
/** once a page; a second call does nothing */
export function phoneBoxes(): void {
  if (started || !there) return; started = true;
  const watch = () => { if (boxPhone()) seen.observe(document.body, { childList: true, subtree: true, attributes: true, attributeFilter: ['hidden', 'open', 'aria-modal', 'class'] }); else seen.disconnect(); look() };
  const start = () => { watch(); low!.addEventListener('change', watch); if (bar) new MutationObserver(watch).observe(bar, { attributes: true, attributeFilter: ['data-phone-bar'] }) };
  if (document.body) start(); else addEventListener('DOMContentLoaded', start);
  addEventListener('message', e => { if (e.origin === location.origin && e.source === parent && e.data?.source === 'edge' && e.data.type === 'box-back') { const el = covers().at(-1); if (el) shutBox(el) } });
  if (bar) addEventListener('hashchange', () => parent.postMessage({ type: 'edge-box', moved: true }, location.origin));       // an address of the page's own stands on the history now
  touchHints(boxPhone);
}
