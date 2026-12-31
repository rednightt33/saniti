/* UD450 B c (the user 2026-12-18: "B: perbaiki di ronde refine sekarang"; UI_TABLES_LAYOUT L9, KNOWN SLOP KS-36): a filter
   strip's segmented controls are never broken inside. The filter bar and the windows' strips (filters.ts) lay each filter out
   as a group, its label then its control; on a phone the Behaviour (364 px) and Accumulation (375 px) controls are wider than
   the bar's room (302-372 px at 360-430 px), so their buttons wrapped onto a second line inside the control, and a label
   stood alone above it wherever the browser broke the group. Each group is now laid out by measure, after every drawing of a
   strip (wireFilters) and so after a resize:
   - a group whose label and control fit side by side on a line keeps them so;
   - otherwise its label stands above its control, a column by design (`.g.stk`), the control whole on its own line;
   - a control wider than that line narrows its buttons' padding (9 down to 4 px, then the gaps between them to 1 px), its
     words whole and as written;
   - still too wide, a control whose choices have the page's short words (`data-sw`: Behaviour's "Dip buy", "Rally sell", as the
     cost card's list writes them) shows those, each choice's full name kept as its accessible name and title, its padding
     narrowed again where needed;
   - a control that still does not fit scrolls sideways in its line (`.seg.scr`), the side with more choices faded as the cue,
     the chosen one in view: it never breaks inside. */
const STRIPS = '.tb,.fw-tbar,.fw-dtools';
const P0 = 9, PMIN = 4, G0 = 2, GMIN = 1;         // 4 px: the least padding of a phone's segmented control (the Alerts page's, 2026-12-18)

/** the content width of a box (its width less its paddings) */
function inner(el: HTMLElement) { const s = getComputedStyle(el); return el.clientWidth - (parseFloat(s.paddingLeft) || 0) - (parseFloat(s.paddingRight) || 0) }
/** a segmented control's width on one line with its buttons' padding `p` and gaps `g`, its choices' short words when `short`
    (a hidden copy, as it would be drawn) */
function natural(seg: HTMLElement, p = P0, g = G0, short = false) {
  const k = seg.cloneNode(true) as HTMLElement;
  k.classList.remove('scr'); k.style.cssText = `position:absolute;visibility:hidden;left:-9999px;top:0;width:max-content;max-width:none;flex-wrap:nowrap;--sp:${p}px;--sg:${g}px`;
  if (short) k.querySelectorAll<HTMLElement>('button[data-sw]').forEach(b => (b.textContent = b.dataset.sw as string));
  seg.parentElement?.appendChild(k); const w = k.getBoundingClientRect().width; k.remove(); return w;
}
/** the padding (and gap) that fits `room`, from 9 px down to 4 px, the gaps then to 1 px; null when none does */
function padFor(seg: HTMLElement, room: number, short: boolean): [number, number] | null {
  const n = seg.querySelectorAll('button').length, w0 = natural(seg, P0, G0, short);
  if (w0 <= room + 0.5) return [P0, G0];
  if (!n) return null;
  // the control's width less its buttons' padding, shared out again
  let p = Math.floor((room - (w0 - 2 * P0 * n)) / (2 * n)), g = G0;
  if (p < PMIN) { g = GMIN; p = Math.floor((room - (w0 - 2 * P0 * n - (G0 - GMIN) * (n - 1))) / (2 * n)) }
  p = Math.min(P0, p);
  return p >= PMIN && natural(seg, p, g, short) <= room + 0.5 ? [p, g] : null;
}
/** a choice's words: its page's short words (its full name kept as its accessible name and, without one, its title), or back */
function words(seg: HTMLElement, short: boolean) {
  for (const b of seg.querySelectorAll<HTMLElement>('button[data-sw]')) {
    if (short && b.dataset.l == null) { b.dataset.l = b.textContent || ''; b.textContent = b.dataset.sw as string; b.setAttribute('aria-label', b.dataset.l); if (!b.title) { b.title = b.dataset.l; b.dataset.st = '1' } }
    else if (!short && b.dataset.l != null) { b.textContent = b.dataset.l; delete b.dataset.l; b.removeAttribute('aria-label'); if (b.dataset.st) { b.removeAttribute('title'); delete b.dataset.st } }
  }
}
/** the scroll cue of a control that scrolls: the side with more choices fades */
function cue(seg: HTMLElement) {
  seg.classList.toggle('cr', seg.scrollLeft + seg.clientWidth < seg.scrollWidth - 1);
  seg.classList.toggle('cl', seg.scrollLeft > 1);
}

/** lays out the groups of every filter strip in `root` (the strip itself, or a part of the page that holds strips) */
export function fitSegs(root: HTMLElement) {
  const strips = [...(root.matches(STRIPS) ? [root] : []), ...root.querySelectorAll<HTMLElement>(STRIPS)];
  // on a phone the page's bar is laid out by shared/phone-filters.ts, one filter a line
  const phone = document.documentElement.dataset.head === 'bar';
  for (const strip of strips) for (const g of phone && strip.matches('.tb') ? [] : strip.querySelectorAll<HTMLElement>('.g')) {
    const segs = [...g.querySelectorAll<HTMLElement>(':scope > .seg')];
    if (!segs.length) continue;
    // the natural state first: beside, every control at its own padding and words
    g.classList.remove('stk');
    for (const s of segs) { s.classList.remove('scr', 'cl', 'cr'); s.style.removeProperty('--sp'); s.style.removeProperty('--sg'); words(s, false) }
    const box = g.parentElement as HTMLElement, room = inner(box);
    if (!(room > 0)) continue;
    const kids = [...g.children].filter(k => getComputedStyle(k).display !== 'none') as HTMLElement[];
    const gap = parseFloat(getComputedStyle(g).columnGap) || 0;
    const beside = kids.reduce((a, k) => a + (k.classList.contains('seg') ? natural(k) : k.getBoundingClientRect().width), 0) + gap * Math.max(0, kids.length - 1);
    if (beside > room + 0.5) g.classList.add('stk');
    for (const s of segs) {
      const hasShort = !!s.querySelector('button[data-sw]');
      let fit = padFor(s, room, false), short = false;
      if (!fit && hasShort) { fit = padFor(s, room, true); short = !!fit }
      if (fit) { words(s, short); if (fit[0] !== P0) s.style.setProperty('--sp', fit[0] + 'px'); if (fit[1] !== G0) s.style.setProperty('--sg', fit[1] + 'px'); continue }
      // the last resort: one line that scrolls, at the least padding (short words where it has them), its chosen button in
      // view, the hidden side faded
      words(s, hasShort);
      s.classList.add('scr'); s.style.setProperty('--sp', PMIN + 'px'); s.style.setProperty('--sg', GMIN + 'px');
      const on = s.querySelector<HTMLElement>('button.on,button[aria-checked="true"],button[aria-pressed="true"]');
      if (on) s.scrollLeft = Math.max(0, on.offsetLeft - (s.clientWidth - on.offsetWidth) / 2);
      cue(s);
      if (!s.dataset.cueOn) { s.dataset.cueOn = '1'; s.addEventListener('scroll', () => cue(s), { passive: true }) }
    }
  }
}
