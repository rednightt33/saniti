/* The phone QA of 2027-01-01, finding 14: a hint a page writes as `title` is read with a mouse only. On a phone a finger that rests half a second on what has one
   reads it, and so does a tap where the tap does nothing else (a mark, a head that does not sort). Derived from the titles that are there: a page adds nothing.
   Where a page has a long press of its own (OWN_HOLD: Sector's compare, the Terminal's broker rows) the finger that rests is the page's. */
const OWN_HOLD = '[data-cmp],tr[data-hl],tr[data-g]', HOLD_MS = 500, STILL_PX = 10, STAY_MS = 6000, CONTROL = 'a,button,input,select,textarea,label,summary,[role=button],[role=tab],[role=checkbox],[role=option],[role=menuitem],[tabindex],[data-act],[contenteditable=true]';
export function touchHints(on: () => boolean): void {
  let tip: HTMLElement | null = null, timer = 0, gone = 0, from: { x: number; y: number; t: number; e: Element } | null = null, quiet = 0;
  const wordsOf = (t: EventTarget | null) => { const e = (t as Element | null)?.closest?.('[title]'), w = e?.getAttribute('title')?.trim() ?? ''; return e && w && w !== e.textContent?.trim() ? { e, w } : null };
  const hide = () => { clearTimeout(gone); tip?.remove(); tip = null };
  const show = (e: Element, w: string, x: number) => {
    hide(); tip = document.createElement('div'); tip.className = 'th-tip'; tip.setAttribute('role', 'tooltip'); tip.textContent = w; document.body.append(tip);
    const r = e.getBoundingClientRect(), b = tip.getBoundingClientRect(), above = r.top - b.height - 8;
    tip.style.left = `${Math.max(8, Math.min(x - b.width / 2, innerWidth - b.width - 8))}px`; tip.style.top = `${above >= 8 ? above : Math.min(r.bottom + 8, innerHeight - b.height - 8)}px`; gone = window.setTimeout(hide, STAY_MS);
  };
  const stop = () => { clearTimeout(timer); from = null };
  addEventListener('pointerdown', e => {
    hide(); stop(); if (e.pointerType !== 'touch' || !e.isPrimary || !on()) return;
    const h = wordsOf(e.target); if (!h) return; from = { x: e.clientX, y: e.clientY, t: e.timeStamp, e: h.e }; if ((e.target as Element).closest(OWN_HOLD)) return;
    timer = window.setTimeout(() => { if (!from) return; show(h.e, h.w, from.x); from = null; quiet = performance.now() + 700 }, HOLD_MS);
  }, true);
  addEventListener('pointermove', e => { if (from && Math.hypot(e.clientX - from.x, e.clientY - from.y) > STILL_PX) stop() }, true);
  addEventListener('pointercancel', stop, true); addEventListener('scroll', () => { stop(); hide() }, true);
  addEventListener('pointerup', e => { const f = from; stop(); if (!f) { if (tip) quiet = performance.now() + 400; return } const h = wordsOf(e.target); if (h && h.e === f.e && !(e.target as Element).closest(CONTROL)) show(h.e, h.w, e.clientX) }, true);
  // the click a browser sends after the finger rested: the hint was the answer
  addEventListener('click', e => { if (e.isTrusted && performance.now() < quiet) { quiet = 0; e.preventDefault(); e.stopPropagation() } }, true);
  addEventListener('contextmenu', e => { if (tip || performance.now() < quiet) e.preventDefault() }, true);
}
