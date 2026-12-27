/* UD248 (the user 2026-12-14: "Harusnya kalau bordernya dibesar atau dikecilkan dengan cara meng-hold seluruh kolom dari
   atas sampai bawah instead of kolom header saja"; "3A --> masukan ke page interaction, tapi hanya table yang kolomnya bisa
   di resize dan harus berdasarkan persetujuan user"): a table whose columns can be resized is resized by dragging a
   column's border anywhere over the table's visible height, the header included, not by a handle in the header alone.
   Under the pointer and while dragged the border is a plain 1 px ink line without a shadow (UD404, EXEC-REFINE-17DEC RF17),
   as the multi-chart Terminal's borders between charts. A double-click gives the column its default width back. UI_TABLES_LAYOUT.md rule T12; which
   tables have resizable columns is the user's decision, table by table (its compliance table lists them).

   One layer of handles in the table's scroll box, sticky at the box's top (so the handles stay over the visible rows when
   the box scrolls down) and scrolling sideways with the table; each handle sits on its column's right edge as the header
   cell is drawn (a sticky first column included). The page keeps the widths (`onWidth`, `onReset`); this module only
   reads where the borders are and turns the pointer into widths. */
import './col-borders.css';

export interface ColBorders { place(): void; destroy(): void }

export function colBorders(o: {
  /** the table's scroll box (the element that scrolls), the table, and its header row */
  box: HTMLElement; table: HTMLTableElement; head: () => HTMLTableRowElement | null;
  /** the resizable columns' keys, in the header's order, and the <col> of each */
  keys: () => string[]; colOf: (k: string) => HTMLElement | null;
  /** the narrowest a column becomes, in px */
  min?: number; title: string;
  onWidth: (k: string, w: number) => void; onReset: (k: string) => void;
  /** a drag starts on column k (the page may read its layout once here) and ends (the page fits what it held back) */
  onStart?: (k: string) => void; onEnd?: (k: string) => void;
}): ColBorders {
  const min = o.min ?? 48, ctl = new AbortController(), sig = { signal:ctl.signal };
  const layer = document.createElement('div'); layer.className = 'colb'; layer.setAttribute('aria-hidden', 'true');
  o.box.insertBefore(layer, o.box.firstChild);
  let drag: null | { k: string; x0: number; w0: number; el: HTMLElement } = null;
  /* ERRORS M972 (the user 2026-12-18: "geser besarin/ kecilin kolom bit laggy"): a pointer sends more moves than the screen
     draws frames, and each move set a width, read the table's layout and placed every handle (a forced layout of the whole
     table per move). The moves are gathered: the last one is applied once per animation frame. */
  let pending: number | null = null, frame = 0;
  const apply = () => { frame = 0; if (!drag || pending === null) return; const w = pending; pending = null; o.onWidth(drag.k, w); place() };

  function place() {
    const head = o.head(); if (!head || !layer.isConnected) return;
    const box = o.box.getBoundingClientRect(), cells = [...head.cells] as HTMLElement[], keys = o.keys();
    const scrolls = o.box.scrollHeight > o.box.clientHeight + 1 || getComputedStyle(o.box).overflowY !== 'visible';
    const h = Math.round(Math.min(scrolls ? o.box.clientHeight : Infinity, o.table.getBoundingClientRect().height));
    // every reading before the first write (ERRORS M1089): a handle placed between two readings laid the table out again
    const wide = o.table.offsetWidth, off = box.left - o.box.scrollLeft + o.box.clientLeft, right = cells.map(c => c.getBoundingClientRect().right);
    layer.style.width = `${wide}px`;
    const want = keys.length; while (layer.children.length < want) { const d = document.createElement('div'); d.className = 'colb-h'; d.title = o.title; layer.appendChild(d) }
    while (layer.children.length > want) layer.lastElementChild!.remove();
    keys.forEach((k, i) => {
      const el = layer.children[i] as HTMLElement; if (!cells[i]) { el.hidden = true; return }
      const x = Math.round(right[i] - off);
      el.hidden = false; el.dataset.k = k; el.style.cssText = `left:${x - 4}px;height:${h}px`;
      el.classList.toggle('on', !!drag && drag.k === k);
    });
  }
  layer.addEventListener('pointerdown', e => {
    const el = (e.target as HTMLElement).closest('.colb-h') as HTMLElement | null; if (!el || e.button !== 0) return;
    const k = el.dataset.k!, col = o.colOf(k); if (!col) return;
    e.preventDefault(); e.stopPropagation();
    drag = { k, x0:e.clientX, w0:col.getBoundingClientRect().width, el }; el.classList.add('on'); o.onStart?.(k);
    try { el.setPointerCapture(e.pointerId) } catch { /* a synthetic pointer */ }
    document.documentElement.classList.add('colb-drag');
  }, sig);
  layer.addEventListener('pointermove', e => {
    if (!drag) return;
    pending = Math.max(min, Math.round(drag.w0 + e.clientX - drag.x0));
    if (!frame) frame = requestAnimationFrame(apply);
  }, sig);
  const end = () => {
    if (!drag) return;
    if (frame) { cancelAnimationFrame(frame); frame = 0 }
    if (pending !== null) { o.onWidth(drag.k, pending); pending = null }       // the last move is never lost
    const k = drag.k; drag.el.classList.remove('on'); drag = null; document.documentElement.classList.remove('colb-drag'); place(); o.onEnd?.(k);
  };
  layer.addEventListener('pointerup', end, sig); layer.addEventListener('pointercancel', end, sig);
  layer.addEventListener('lostpointercapture', end, sig);
  layer.addEventListener('dblclick', e => {
    const el = (e.target as HTMLElement).closest('.colb-h') as HTMLElement | null; if (!el) return;
    e.preventDefault(); e.stopPropagation(); o.onReset(el.dataset.k!); place();
  }, sig);
  o.box.addEventListener('scroll', place, { passive:true, signal:ctl.signal });
  // during a drag the frame's own update places the handles; the observer would place them a second time
  const ro = typeof ResizeObserver === 'undefined' ? null : new ResizeObserver(() => { if (!drag) place() });
  ro?.observe(o.box); ro?.observe(o.table);
  place();
  return { place, destroy() { if (frame) cancelAnimationFrame(frame); ctl.abort(); ro?.disconnect(); layer.remove() } };
}
