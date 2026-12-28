/* EXEC-CHART-PATTERNS CP239 (the user 2026-12-26: "memperlebar table, kiri kananin, chart atas bawahin, dengan cara klik kiri hold di
   border panelnya"): the borders between the page's panels are dragged, by the standard of the Terminal's borders between charts and
   of a table's resizable columns (CHART_INTERACTIONS C19, UI_TABLES_LAYOUT T12): the whole gap takes the pointer, a 1 px ink line
   without a shadow under the pointer and while dragged, a double-click gives the default back, the arrow keys move it. A size is
   kept as a share of the room, so it holds on another screen, and in the browser (`edge.pattern_split`, shared/edge-session.ts).
   While a border is dragged <html> carries `spl-drag`: the table measures its columns when the pointer rests, not on every frame. */
const KEY = 'edge.pattern_split', GAP = 12, STEP = 24;
/** the least a panel keeps (px): the chart's width, the table's (its six columns), the chart's height, the heatmap's */
export const LEAST = { chart: 440, table: 540, chartH: 360, heat: 152 };
export interface Sizes { v: number | null; h: number | null }
/** the px of the panel measured (`share` of `room`) between its least size and what leaves the other its own; null: the default */
export const sizeOf = (share: number | null, room: number, least: number, other: number): number | null =>
  (share == null || !(room >= least + other) ? null : Math.max(least, Math.min(room - other, share * room)));
const ok = (v: unknown): number | null => (typeof v === 'number' && v > 0 && v < 1 ? v : null);
export const readSizes = (text: string | null): Sizes => { try { const o = JSON.parse(text || '{}'); return { v: ok(o?.v), h: ok(o?.h) } } catch { return { v: null, h: null } } };
export const dragging = () => document.documentElement.classList.contains('spl-drag');

/** `page`: the grid of the left half and the table; `left`: the grid of the chart over the heatmap; `moved` as a drag starts and once a border rests: while one is
    dragged the panels follow and the chart is drawn, what is fitted to a size (whole rows, columns, open families) waits (PAGE_PERFORMANCE rule 3).
    `key`: where the browser keeps the sizes (the Strategy Monitor lays its panels out the same way and keeps its own); `least`: the least its panels keep */
export function makeSplit(page: HTMLElement, left: HTMLElement, beside: HTMLElement, under: HTMLElement, moved: (which: 'v' | 'h', rests: boolean) => void, key = KEY, least: typeof LEAST = LEAST) {
  let size: Sizes = { v: null, h: null };
  try { size = readSizes(localStorage.getItem(key)) } catch { /* storage off: the defaults */ }
  const keep = () => { try { if (size.v == null && size.h == null) localStorage.removeItem(key); else localStorage.setItem(key, JSON.stringify(size)) } catch { /* storage off */ } };
  /* the sizes are written on the two grids themselves, never as a custom property: that is inherited, so a change of it made the browser
     style everything in the page again on every move (47 ms of a move at a 4x slower processor) */
  function put() {
    const one = !beside.offsetParent;                               // one column (a narrow page): nothing beside anything
    const l = one ? null : sizeOf(size.v, page.clientWidth - GAP, least.chart, least.table), h = one ? null : sizeOf(size.h, left.clientHeight - GAP, least.heat, least.chartH);
    page.style.gridTemplateColumns = l == null ? '' : `${l.toFixed(1)}px ${GAP}px minmax(0,1fr)`;
    left.style.gridTemplateRows = h == null ? '' : `minmax(0,1fr) ${GAP}px ${h.toFixed(1)}px`;
  }
  function border(el: HTMLElement, k: 'v' | 'h') {
    let raf = 0, last = 0, b = page.getBoundingClientRect();        // the room, measured once when a drag starts: it does not move
    const room = () => { b = (k === 'v' ? page : left).getBoundingClientRect() };
    const at = (p: number) => {
      if (k === 'v') size.v = Math.min(0.99, Math.max(0.01, (p - b.left - GAP / 2) / (b.width - GAP)));
      else size.h = Math.min(0.99, Math.max(0.01, (b.bottom - p - GAP / 2) / (b.height - GAP)));
      put();
    };
    const go = () => { raf = 0; at(last) }, H = document.documentElement.classList;
    el.addEventListener('pointerdown', e => { if (e.button) return; e.preventDefault(); room(); el.focus({ preventScroll: true }); el.setPointerCapture(e.pointerId); el.classList.add('on'); H.add('spl-drag', `spl-${k}d`); moved(k, false) });
    el.addEventListener('pointermove', e => { if (!el.classList.contains('on')) return; last = k === 'v' ? e.clientX : e.clientY; raf ||= requestAnimationFrame(go) });
    const end = () => { if (!el.classList.contains('on')) return; if (raf) { cancelAnimationFrame(raf); go() } el.classList.remove('on'); H.remove('spl-drag', `spl-${k}d`); keep(); moved(k, true) };
    el.addEventListener('pointerup', end); el.addEventListener('pointercancel', end); el.addEventListener('lostpointercapture', end);
    el.addEventListener('dblclick', () => { size[k] = null; put(); moved(k, true); keep() });
    el.addEventListener('keydown', e => {
      const d = k === 'v' ? (e.key === 'ArrowLeft' ? -STEP : e.key === 'ArrowRight' ? STEP : 0) : e.key === 'ArrowUp' ? -STEP : e.key === 'ArrowDown' ? STEP : 0; if (!d) return;
      e.preventDefault(); room(); const q = el.getBoundingClientRect(); at((k === 'v' ? q.left + q.width / 2 : q.top + q.height / 2) + d); moved(k, true); keep();
    });
  }
  border(beside, 'v'); border(under, 'h'); put();
  // the room changes with the window (and once the page's layout stands): a share holds on any of them
  if (typeof ResizeObserver !== 'undefined') { const ro = new ResizeObserver(put); ro.observe(page); ro.observe(left) }
}
