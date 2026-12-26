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

/** `page`: the left half beside the table (--wkc); `left`: the chart over the heatmap (--lcr); `moved` after each change of a size */
export function makeSplit(page: HTMLElement, left: HTMLElement, beside: HTMLElement, under: HTMLElement, moved: (which: 'v' | 'h') => void) {
  let size: Sizes = { v: null, h: null };
  try { size = readSizes(localStorage.getItem(KEY)) } catch { /* storage off: the defaults */ }
  const keep = () => { try { if (size.v == null && size.h == null) localStorage.removeItem(KEY); else localStorage.setItem(KEY, JSON.stringify(size)) } catch { /* storage off */ } };
  function put() {
    const l = sizeOf(size.v, page.clientWidth - GAP, LEAST.chart, LEAST.table), h = sizeOf(size.h, left.clientHeight - GAP, LEAST.heat, LEAST.chartH);
    if (l == null) page.style.removeProperty('--wkc'); else page.style.setProperty('--wkc', `${l.toFixed(1)}px ${GAP}px minmax(0,1fr)`);
    if (h == null) left.style.removeProperty('--lcr'); else left.style.setProperty('--lcr', `minmax(0,1fr) ${GAP}px ${h.toFixed(1)}px`);
  }
  function border(el: HTMLElement, k: 'v' | 'h') {
    let raf = 0, last = 0;
    const at = (p: number) => {
      if (k === 'v') { const b = page.getBoundingClientRect(); size.v = Math.min(0.99, Math.max(0.01, (p - b.left - GAP / 2) / (b.width - GAP))) }
      else { const b = left.getBoundingClientRect(); size.h = Math.min(0.99, Math.max(0.01, (b.bottom - p - GAP / 2) / (b.height - GAP))) }
      put(); moved(k);
    };
    const go = () => { raf = 0; at(last) }, H = document.documentElement.classList;
    el.addEventListener('pointerdown', e => { if (e.button) return; e.preventDefault(); el.focus({ preventScroll: true }); el.setPointerCapture(e.pointerId); el.classList.add('on'); H.add('spl-drag', `spl-${k}d`) });
    el.addEventListener('pointermove', e => { if (!el.classList.contains('on')) return; last = k === 'v' ? e.clientX : e.clientY; raf ||= requestAnimationFrame(go) });
    const end = () => { if (!el.classList.contains('on')) return; if (raf) { cancelAnimationFrame(raf); go() } el.classList.remove('on'); H.remove('spl-drag', `spl-${k}d`); keep(); moved(k) };
    el.addEventListener('pointerup', end); el.addEventListener('pointercancel', end); el.addEventListener('lostpointercapture', end);
    el.addEventListener('dblclick', () => { size[k] = null; put(); moved(k); keep() });
    el.addEventListener('keydown', e => {
      const d = k === 'v' ? (e.key === 'ArrowLeft' ? -STEP : e.key === 'ArrowRight' ? STEP : 0) : e.key === 'ArrowUp' ? -STEP : e.key === 'ArrowDown' ? STEP : 0; if (!d) return;
      e.preventDefault(); const b = el.getBoundingClientRect(); at((k === 'v' ? b.left + b.width / 2 : b.top + b.height / 2) + d); keep();
    });
  }
  border(beside, 'v'); border(under, 'h'); put(); addEventListener('resize', put);
}
