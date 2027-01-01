/* EXEC-MOBILE-LOOK stage 3: a window that comes from below on a phone, for a page's own lists and menus. One at a time. It closes by its ×, the grey
   beside it, Escape or a pull down on its head, and gives the focus back. The look: shared/phone-sheet.css, the same as the filters' (phone-filters.css). */
export interface PhoneSheet { el: HTMLElement; body: HTMLElement; close: () => void }
export interface PhoneSheetOpts {
  title: string;
  /** draws the content; called once */
  body: (at: HTMLElement, close: () => void) => void;
  /** the buttons at the foot */
  foot?: (at: HTMLElement, close: () => void) => void;
  closed?: () => void;
  /** over an expand window (expand-window.css), which stands over the page's sheets */
  top?: boolean;
}
export const PULL_PX = 70;                                   // a pull down this far closes, as EDGE's own sheets (static/edge-app.js dragClose)
const svg = (d: string) => `<svg viewBox="0 0 16 16" width="16" height="16" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="${d}"/></svg>`;
export const SHEET_ICON = { close: svg('M4 4l8 8M12 4l-8 8'), back: svg('M10 3L5 8l5 5'), down: svg('M4 6l4 4 4-4') };

/** a pull down on `head` moves `sheet` with the finger and, far enough, closes it */
export function pullDown(head: HTMLElement, sheet: HTMLElement, close: () => void): void {
  let y0: number | null = null, id = -1;
  const by = (e: PointerEvent) => Math.max(0, e.clientY - (y0 ?? e.clientY));
  head.addEventListener('pointerdown', e => { if ((e.target as HTMLElement).closest('button,input,a')) return; y0 = e.clientY; id = e.pointerId });
  head.addEventListener('pointermove', e => {
    if (y0 === null || e.pointerId !== id) return;
    const m = by(e); if (m < 8) return;
    if (!head.hasPointerCapture(id)) head.setPointerCapture(id);
    sheet.style.transition = 'none'; sheet.style.translate = `0 ${m}px`;
  });
  const end = (e: PointerEvent) => { if (y0 === null || e.pointerId !== id) return; const m = by(e); y0 = null; sheet.style.transition = sheet.style.translate = ''; if (e.type === 'pointerup' && m > PULL_PX) close() };
  head.addEventListener('pointerup', end); head.addEventListener('pointercancel', end);
}

let open: PhoneSheet | null = null;
export const closeSheet = (): void => open?.close();
export function phoneSheet(o: PhoneSheetOpts): PhoneSheet {
  open?.close();
  const back = document.activeElement as HTMLElement | null, veil = document.createElement('div'), el = document.createElement('div');
  veil.className = `ps-veil${o.top ? ' ps-top' : ''}`;
  el.className = `ps${o.top ? ' ps-top' : ''}`; el.tabIndex = -1; el.setAttribute('role', 'dialog'); el.setAttribute('aria-modal', 'true'); el.setAttribute('aria-label', o.title);
  el.innerHTML = `<div class="ps-h"><i class="ps-grip" aria-hidden="true"></i><strong></strong><button type="button" class="ps-x" aria-label="Close ${o.title.replace(/["&<>]/g, '')}">${SHEET_ICON.close}</button></div><div class="ps-b"></div>`;
  const head = el.firstElementChild as HTMLElement, body = el.lastElementChild as HTMLElement;
  head.querySelector('strong')!.textContent = o.title;
  let gone = false;
  const key = (e: KeyboardEvent) => {
    if (e.key === 'Escape') { e.preventDefault(); e.stopPropagation(); close(); return }
    if (e.key !== 'Tab' || !el.contains(document.activeElement)) return;
    const f = [...el.querySelectorAll<HTMLElement>('button:not(:disabled),input:not(:disabled),select,[tabindex="0"]')].filter(x => x.getClientRects().length), a = document.activeElement;
    if (e.shiftKey ? a === f[0] || a === el : a === f.at(-1)) { e.preventDefault(); (e.shiftKey ? f.at(-1) : f[0])?.focus() }
  };
  const close = () => {
    if (gone) return; gone = true; if (open === me) open = null;
    window.removeEventListener('keydown', key, true); veil.remove(); el.remove(); o.closed?.();
    if (back?.isConnected && (document.activeElement === document.body || !document.activeElement)) back.focus({ preventScroll: true });
  };
  const me: PhoneSheet = { el, body, close };
  open = me;
  o.body(body, close);
  if (o.foot) { const f = document.createElement('div'); f.className = 'ps-f'; o.foot(f, close); el.append(f) }
  head.querySelector('button')!.onclick = close; veil.onclick = close;
  pullDown(head, el, close);
  window.addEventListener('keydown', key, true);              // before the page's own keys: an Escape is the sheet's, not the window's under it
  document.body.append(veil, el); el.focus({ preventScroll: true });
  return me;
}
