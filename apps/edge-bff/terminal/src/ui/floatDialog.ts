/* EXEC-REFINE-17DEC RF26 (UD483 A, the user 2026-12-18: "ok" to "dialog setelan dibuat seperti jendela pop-up. Latar abu-abu
   hilang, dialog bisa digeser lewat judulnya, dan chart tetap bisa di-hover dan di-zoom selama dialog terbuka. Tombol Ok,
   Cancel dan Esc tetap seperti sekarang. Berlaku untuk setelan indikator, setelan aset pembanding, dan dialog alert"; first
   asked as "ini harus bisa di hover kiri kanan spt panel kanan sub panel pop up"): the one mechanism of the three settings
   dialogs (app/indicators.ts openSettings, app/assets.ts openSettings, app/alertDialog.ts) as floating windows, like the right
   panel's pop-ups (ui/floatwin.ts):
   - no grey layer: their host (`.idlg-back`, kept for the page's checks of "a dialog is open": the live rebuild waits, the
     page's keys stay the dialog's) lets the pointer through (terminal.css), so the chart behind is hovered, zoomed with the
     wheel and dragged while the dialog is open, and its fields' live changes are seen on it;
   - moved by its title bar, the whole dialog kept inside the window, also after the window or the dialog changed size
     (app/draggable.ts, keep 'all');
   - Ok, Cancel, × and Esc as before (each dialog's own); the focus starts in the dialog and goes back where it was (each
     dialog's own); not aria-modal: the page stays reachable;
   - a plain click outside it (pressed and released in place on the page under it, not a drag, a wheel or a hover) keeps each
     dialog's own rule of a click on its old grey layer: the indicator's applies, as Ok (the user 2026-11-08: "langsung klik di
     luar box setting tersebut, maka itu sudah langsung apply"), the compared asset's discards, the alert's closes it while
     nothing was changed (ERRORS I-11). A press on a layer above the dialog (its lists, its ticker search, a confirmation, the
     calendar: what stands over the host's z-index) is the dialog's, not outside.
   The modal boxes stay modal: a name or a confirmation (ui/dialogs.ts, app/layouts.ts), the ticker search (app/search.ts) and
   the Indicators menu (app/indMenu.ts) ask one thing that the page waits for. */
import { draggable } from '../app/draggable';
import { isAside, markFloating } from './aside';

export interface FloatOpts {
  /** a press outside the dialog: true when it only closed something of the dialog's own (an open colour box), so the
      click it makes is not a click outside */
  press?: (e: PointerEvent) => boolean;
  /** a plain click outside the dialog */
  outside?: (e: PointerEvent) => void;
}
/** a press and its release this far apart (px) are a click; farther, a drag of the chart */
export const CLICK_PX = 4;

/** the element of `doc` a target belongs to: the child of <body> it is in (or the target) */
const topOf = (t: Element | null) => { let n = t; while (n && n.parentElement && n.parentElement !== n.ownerDocument.body) n = n.parentElement; return n };
const zOf = (el: Element | null) => { if (!el) return 0; const z = parseFloat(getComputedStyle(el).zIndex); return Number.isFinite(z) ? z : 0 };

/** True when a press on `t` is on the page under the dialog of `host`: not in the dialog, not in a layer above it */
export function isOutside(host: HTMLElement, t: Element | null): boolean {
  if (!t || host.contains(t)) return false;
  const top = topOf(t);
  if (!top || top === t.ownerDocument?.documentElement || top === t.ownerDocument?.body) return true;
  return zOf(top) <= zOf(host);
}

/** Makes the dialog in `host` (its `.idlg`, moved by its `.idlg-head`) a floating window; the returned function ends it (the
    dialog's close calls it) */
export function floatDialog(host: HTMLElement, o: FloatOpts = {}): () => void {
  host.classList.add('idlg-float');
  markFloating(host, '.idlg');            // RF35 (ui/aside.ts): its dialog over the chart steps aside for a pick on the chart
  const dlg = host.querySelector('.idlg') as HTMLElement | null;
  dlg?.removeAttribute('aria-modal');
  draggable(dlg, host.querySelector('.idlg-head'), 'all');
  let down: { id: number; x: number; y: number; t: Element | null } | null = null, swallow = false;
  const onDown = (e: PointerEvent) => {
    down = null; swallow = false;
    // RF35: stepped aside for a pick on the chart, a press on the chart is the pick's (the dialog neither applies nor closes)
    if (host.hidden || isAside(host) || e.button !== 0 || !isOutside(host, e.target as Element)) return;
    down = { id:e.pointerId, x:e.clientX, y:e.clientY, t:e.target as Element };
    swallow = !!o.press?.(e);
  };
  const onUp = (e: PointerEvent) => {
    const d = down; down = null;
    if (!d || d.id !== e.pointerId || swallow || host.hidden) return;
    if (Math.hypot(e.clientX - d.x, e.clientY - d.y) > CLICK_PX || !isOutside(host, e.target as Element)) return;
    o.outside?.(e);
  };
  const onCancel = () => { down = null };
  document.addEventListener('pointerdown', onDown, true);
  document.addEventListener('pointerup', onUp, true);
  document.addEventListener('pointercancel', onCancel, true);
  return () => {
    document.removeEventListener('pointerdown', onDown, true);
    document.removeEventListener('pointerup', onUp, true);
    document.removeEventListener('pointercancel', onCancel, true);
  };
}
