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
}): ColBorders {
  const min = o.min ?? 48, ctl = new AbortController(), sig = { signal:ctl.signal };
  const layer = document.createElement('div'); layer.className = 'colb'; layer.setAttribute('aria-hidden', 'true');
  o.box.insertBefore(layer, o.box.firstChild);
  let drag: null | { k: string; x0: number; w0: number; el: HTMLElement } = null;

  function place() {
    const head = o.head(); if (!head || !layer.isConnected) return;
    const box = o.box.getBoundingClientRect(), cells = [...head.cells] as HTMLElement[], keys = o.keys();
    const scrolls = o.box.scrollHeight > o.box.clientHeight + 1 || getComputedStyle(o.box).overflowY !== 'visible';
    const h = Math.round(Math.min(scrolls ? o.box.clientHeight : Infinity, o.table.getBoundingClientRect().height));
    layer.style.width = `${o.table.offsetWidth}px`;
    const want = keys.length; while (layer.children.length < want) { const d = document.createElement('div'); d.className = 'colb-h'; d.title = o.title; layer.appendChild(d) }
    while (layer.children.length > want) layer.lastElementChild!.remove();
    keys.forEach((k, i) => {
      const el = layer.children[i] as HTMLElement, cell = cells[i]; if (!cell) { el.hidden = true; return }
      const x = Math.round(cell.getBoundingClientRect().right - box.left + o.box.scrollLeft - o.box.clientLeft);
      el.hidden = false; el.dataset.k = k; el.style.cssText = `left:${x - 4}px;height:${h}px`;
      el.classList.toggle('on', !!drag && drag.k === k);
    });
  }
  layer.addEventListener('pointerdown', e => {
    const el = (e.target as HTMLElement).closest('.colb-h') as HTMLElement | null; if (!el || e.button !== 0) return;
    const k = el.dataset.k!, col = o.colOf(k); if (!col) return;
    e.preventDefault(); e.stopPropagation();
    drag = { k, x0:e.clientX, w0:col.getBoundingClientRect().width, el }; el.classList.add('on');
    try { el.setPointerCapture(e.pointerId) } catch { /* a synthetic pointer */ }
    document.documentElement.classList.add('colb-drag');
  }, sig);
  layer.addEventListener('pointermove', e => {
    if (!drag) return;
    o.onWidth(drag.k, Math.max(min, Math.round(drag.w0 + e.clientX - drag.x0))); place();
  }, sig);
  const end = () => { if (!drag) return; drag.el.classList.remove('on'); drag = null; document.documentElement.classList.remove('colb-drag'); place() };
  layer.addEventListener('pointerup', end, sig); layer.addEventListener('pointercancel', end, sig);
  layer.addEventListener('lostpointercapture', end, sig);
  layer.addEventListener('dblclick', e => {
    const el = (e.target as HTMLElement).closest('.colb-h') as HTMLElement | null; if (!el) return;
    e.preventDefault(); e.stopPropagation(); o.onReset(el.dataset.k!); place();
  }, sig);
  o.box.addEventListener('scroll', place, { passive:true, signal:ctl.signal });
  const ro = typeof ResizeObserver === 'undefined' ? null : new ResizeObserver(() => place());
  ro?.observe(o.box); ro?.observe(o.table);
  place();
  return { place, destroy() { ctl.abort(); ro?.disconnect(); layer.remove() } };
}
