/* The one expand window of every EDGE page but the Terminal (EXEC-UI-CONSISTENCY decision 4, the user 2026-12-12: "4 OK"):
   a modal over a dimmed page; moved by its title bar; resized from its corner (CSS resize) with the content laid out
   again on each size (UI_TABLES_LAYOUT.md L3); closed by ×, by Esc or by a click on the dimmed page; focus held inside
   while open and given back to the opener when it closes; inside the screen, and filling it on a phone.
   A page owns what the window shows (`body`); the frame is this file's (apps/edge-bff/tests/test_shared_window.py refuses
   a page that builds its own backdrop + dialog frame). Its look is `expand-window.css` (imported by the page's styles). */

export interface ExpandWindowOptions {
  /** the window's title and its grey line under it */
  title: string;
  sub?: string;
  /** extra classes on the window (the page's own layout of `body`) */
  cls?: string;
  /** the first size (px); kept inside the screen less a 24 px margin */
  width?: number;
  height?: number;
  /** the element that opened the window: it takes the focus back on close */
  from?: HTMLElement | null;
  /** the window's new body size, after a resize or a move to another screen size (debounced 100 ms) */
  onResize?: (w: number, h: number) => void;
  /** after the window closed (by ×, Esc, the dimmed page or `close()`) */
  onClose?: () => void;
  /** Esc in an element matching this selector stays with it (a popover or a search with a query inside the window) */
  keepEsc?: string;
  /** Esc asks the window first (a picked row to clear): true keeps the window open */
  onEsc?: () => boolean;
  /** what the controls over the window's content become on a phone (shared/phone-strip.ts `phoneStrip`); given by the page, for a window without controls needs none of it */
  controls?: (body: HTMLElement) => () => void;
  /** the close button's name (English UI) */
  closeLabel?: string;
}
export interface ExpandWindow {
  el: HTMLElement;
  head: HTMLElement;
  /** the slot right of the title for the window's own controls */
  tools: HTMLElement;
  body: HTMLElement;
  setTitle(title: string, sub?: string): void;
  close(): void;
  readonly alive: boolean;
}

let current: ExpandWindow | null = null;
export const closeExpandWindow = () => current?.close();
export const expandWindowOpen = () => !!current;

const X_ICON = '<svg viewBox="0 0 16 16" width="16" height="16" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" aria-hidden="true"><path d="M4 4l8 8M12 4l-8 8"/></svg>';
const esc = (s: string) => s.replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c] as string);

export function openExpandWindow(o: ExpandWindowOptions): ExpandWindow {
  current?.close();
  const bd = document.createElement('div'), el = document.createElement('div');
  bd.className = 'xw-bd'; bd.setAttribute('aria-hidden', 'true');
  el.className = 'xw' + (o.cls ? ' ' + o.cls : '');
  el.setAttribute('role', 'dialog'); el.setAttribute('aria-modal', 'true'); el.tabIndex = -1;
  el.innerHTML = `<div class="xw-h"><div class="xw-ti"><b class="xw-t"></b><span class="xw-s"></span></div><div class="xw-tools"></div>`
    + `<button class="iconbtn sm xw-x" type="button" aria-label="${esc(o.closeLabel || 'Close')}" title="${esc(o.closeLabel || 'Close')} (Esc)">${X_ICON}</button></div><div class="xw-b"></div>`;
  document.body.append(bd, el);
  const head = el.querySelector('.xw-h') as HTMLElement, body = el.querySelector('.xw-b') as HTMLElement, tools = el.querySelector('.xw-tools') as HTMLElement;
  const phone = () => innerWidth < 640 || matchMedia('(pointer:coarse) and (max-height:480px)').matches;      // upright, or lying
  const place = (w: number, h: number) => {
    if (phone()) { el.classList.add('xw-full'); el.style.cssText = ''; return }
    el.classList.remove('xw-full');
    const W = Math.min(innerWidth - 24, w), H = Math.min(innerHeight - 24, h);
    el.style.width = W + 'px'; el.style.height = H + 'px';
    el.style.left = Math.max(12, (innerWidth - W) / 2) + 'px'; el.style.top = Math.max(12, (innerHeight - H) / 2) + 'px';
  };
  place(o.width ?? 1240, o.height ?? 800);
  let alive = true;
  const setTitle = (t: string, s?: string) => {
    (el.querySelector('.xw-t') as HTMLElement).textContent = t;
    (el.querySelector('.xw-s') as HTMLElement).textContent = s || '';
    el.setAttribute('aria-label', t);
  };
  setTitle(o.title, o.sub);
  const key = (e: KeyboardEvent) => {
    if ((e.target as Element).closest?.('dialog[open]')) return;     // a dialog over the window keeps its own keys
    if (document.querySelector('.ps.ps-top')) return;                // and a sheet of its controls on a phone (phone-strip.ts)
    if (e.key === 'Escape') {
      const t = e.target as Element;
      if (o.keepEsc && t.closest?.(o.keepEsc)) return;             // an open native select keeps its Esc (it never reaches the page)
      e.preventDefault(); e.stopPropagation();
      if (o.onEsc?.()) return;                                     // the window used it (a pick cleared)
      close();
    } else if (e.key === 'Tab') {                                   // the focus stays inside the window
      const f = [...el.querySelectorAll<HTMLElement>('button:not([disabled]),select,input,textarea,a[href],[tabindex="0"]')].filter(x => x.offsetParent !== null);
      if (!f.length) return;
      /* SECTOR-QA-20261214 (G-01): the focus on the window itself (just opened, or a click on its blank space) or anywhere
         not in the list: Tab goes to the first control, Shift+Tab to the last, never out to the page */
      if (!f.includes(document.activeElement as HTMLElement)) { e.preventDefault(); (e.shiftKey ? f[f.length - 1] : f[0]).focus(); return }
      if (e.shiftKey && document.activeElement === f[0]) { e.preventDefault(); f[f.length - 1].focus() }
      else if (!e.shiftKey && document.activeElement === f[f.length - 1]) { e.preventDefault(); f[0].focus() }
    }
  };
  let last = '', t = 0;
  const ro = new ResizeObserver(() => {
    // SECTOR-QA-20261214 (G-05): a window resized by its corner stays inside the screen (its × and its corner reachable)
    if (!phone()) { const r = el.getBoundingClientRect(); if (r.right > innerWidth + 0.5) el.style.width = Math.max(320, innerWidth - r.left - 8) + 'px'; if (r.bottom > innerHeight + 0.5) el.style.height = Math.max(240, innerHeight - r.top - 8) + 'px' }
    const k = `${body.clientWidth}x${body.clientHeight}`;
    if (k === last) return;
    const first = !last; last = k;
    if (!first && o.onResize) { clearTimeout(t); t = window.setTimeout(() => alive && o.onResize!(body.clientWidth, body.clientHeight), 100) }
  });
  /* SECTOR-QA-20261214 (G-04): leaving a phone's width gives the window its first size again, centred (it kept filling the
     screen); a window past the screen's edge is brought back inside */
  const onWin = () => { if (!alive) return; if (phone()) place(0, 0); else if (el.classList.contains('xw-full')) place(o.width ?? 1240, o.height ?? 800); else { const r = el.getBoundingClientRect(); if (r.right > innerWidth || r.bottom > innerHeight) place(r.width, r.height) } };
  function close() {
    if (!alive) return;
    alive = false; ro.disconnect(); clearTimeout(t); strip?.();
    document.removeEventListener('keydown', key, true); removeEventListener('resize', onWin);
    el.remove(); bd.remove();
    if (current === win) current = null;
    o.from?.focus({ preventScroll: true });
    o.onClose?.();
  }
  document.addEventListener('keydown', key, true);
  addEventListener('resize', onWin);
  bd.addEventListener('click', close);
  (el.querySelector('.xw-x') as HTMLElement).addEventListener('click', close);
  // moved by the title bar, kept inside the screen (not on a phone, where the window fills it)
  head.addEventListener('pointerdown', e => {
    if (phone() || e.button !== 0 || (e.target as Element).closest('button,select,input,a,[role=button]')) return;
    e.preventDefault(); head.setPointerCapture(e.pointerId);
    const r0 = el.getBoundingClientRect(), x0 = e.clientX, y0 = e.clientY;
    const mv = (ev: PointerEvent) => {
      el.style.left = Math.max(0, Math.min(innerWidth - r0.width, r0.left + ev.clientX - x0)) + 'px';
      el.style.top = Math.max(0, Math.min(innerHeight - 44, r0.top + ev.clientY - y0)) + 'px';
    };
    const up = () => { head.removeEventListener('pointermove', mv); head.removeEventListener('pointerup', up); head.classList.remove('drag') };
    head.classList.add('drag'); head.addEventListener('pointermove', mv); head.addEventListener('pointerup', up);
  });
  ro.observe(body);
  const strip = o.controls?.(body);                                  // on a phone its controls are one row
  const win: ExpandWindow = { el, head, tools, body, setTitle, close, get alive() { return alive } };
  current = win;
  requestAnimationFrame(() => alive && el.focus({ preventScroll: true }));
  return win;
}
