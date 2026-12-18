/* User 2026-11-01: "pop up box indicator harus bisa di hover kiri kanan atas bawah dengan ngeklik header". A dialog box
   moves with its header: press on the header (not on a button or a field in it) and drag left, right, up or down. The
   box keeps at least 80 px of its header on screen, so it can always be dragged back. A box that stays in the page keeps
   its place while the page is open; a box built anew on each opening starts centred.
   EXEC-REFINE-17DEC RF26 (UD483 A): `keep: 'all'` (the floating settings and alert dialogs, ui/floatDialog.ts) keeps the
   whole box inside the window instead, its Ok and Cancel included, also after the window or the box changed size (a box
   larger than the window keeps its top left corner, its title, in view). */
export type Keep = 'head' | 'all';

/** the shift that keeps a box (its place `left`, `top` without the shift, its size `w`, `h`) inside a window of `vw` × `vh`:
    'head' keeps 80 px of the header across and 40 px down in view; 'all' the whole box where it fits, else its top left */
export function clampShift(x: number, y: number, left: number, top: number, w: number, h: number, vw: number, vh: number, keep: Keep = 'head'): [number, number] {
  if (keep === 'all') {
    const cx = Math.max(-left, Math.min(x, vw - left - w)), cy = Math.max(-top, Math.min(y, vh - top - h));
    return [w > vw ? -left : cx, h > vh ? -top : cy];
  }
  return [Math.min(Math.max(x, 80 - left - w), vw - 80 - left), Math.min(Math.max(y, -top), vh - 40 - top)];
}

export function draggable(box: HTMLElement | null, handle: HTMLElement | null, keep: Keep = 'head'): void {
  if (!box || !handle || (handle as any)._drag) return;
  (handle as any)._drag = true;
  let x = 0, y = 0;
  /* the place kept from an earlier drag, pulled back on screen (the window was narrowed, a phone turned): the same limits */
  const fit = () => {
    [x, y] = shiftOf(box);
    if (!x && !y) return;
    const r = box.getBoundingClientRect(); if (!r.width) return;            // hidden: fitted when shown
    const left = r.left - x, top = r.top - y;
    if (keep === 'all') [x, y] = clampShift(x, y, left, top, r.width, r.height, innerWidth, innerHeight, 'all');
    else {
      x = Math.min(Math.max(x, 80 - left - r.width, -left), Math.max(innerWidth - left - r.width, 80 - left - r.width));
      y = Math.min(Math.max(y, -top), innerHeight - 40 - top);
    }
    box.style.translate = x || y ? `${x}px ${y}px` : '';
  };
  (box as any).fitInView = fit;
  addEventListener('resize', fit);
  /* 'all': a box that grows (another tab of the dialog, a line added) stays whole too; gone with the box */
  if (keep === 'all' && typeof ResizeObserver !== 'undefined') {
    const ro = new ResizeObserver(() => { if (!box.isConnected) { ro.disconnect(); removeEventListener('resize', fit); return } fit() });
    ro.observe(box);
  }
  handle.style.cursor = 'move';
  handle.style.touchAction = 'none';
  handle.style.userSelect = 'none';
  handle.addEventListener('pointerdown', (e: PointerEvent) => {
    if (e.button !== 0 || (e.target as HTMLElement).closest('button, input, select, textarea, a, [role="tab"]')) return;
    e.preventDefault();
    [x, y] = shiftOf(box);                                   // a resize may have moved it
    const r = box.getBoundingClientRect(), left = r.left - x, top = r.top - y, sx = e.clientX - x, sy = e.clientY - y;
    handle.setPointerCapture(e.pointerId);
    const move = (ev: PointerEvent) => {
      [x, y] = clampShift(ev.clientX - sx, ev.clientY - sy, left, top, r.width, r.height, innerWidth, innerHeight, keep);
      box.style.translate = `${x}px ${y}px`;
    };
    const up = () => {
      handle.removeEventListener('pointermove', move); handle.removeEventListener('pointerup', up); handle.removeEventListener('pointercancel', up);
    };
    handle.addEventListener('pointermove', move); handle.addEventListener('pointerup', up); handle.addEventListener('pointercancel', up);
  });
}

/** a box made draggable: bring it back on screen when it is shown again (call after unhiding it) */
export const fitInView = (box: HTMLElement | null) => { (box as any)?.fitInView?.() };

/** the box's shift (its `translate`): the browser writes "75px 0px" back as "75px", so a missing y is 0 */
export function shiftOf(box: HTMLElement): [number, number] {
  const [a, b] = (box.style.translate || '').split(/\s+/).map(v => parseFloat(v));
  return [Number.isFinite(a) ? a : 0, Number.isFinite(b) ? b : 0];
}
