/* The line of readings over a chart (the date, O H L C and what the candle under the pointer has beside them) keeps the height of its longest reading, so
   the pointer over the candles never moves the chart (ERRORS M1570, KNOWN SLOP KS-09). A chart asks for it before it reads the room it draws in: Pattern Scan's (pattern_scan/src/chart.ts) and the Strategy Monitor's (strategy_monitor/src/chart.ts). */

/** the widest of many labels of one kind ("3 May 09:00", "27 Dec 23:45"): digits are of one width there (tabular), so of the labels that differ only in them one is measured */
export function widest(labels: Iterable<string>, el: HTMLElement, weight = 500): string {
  const cx = document.createElement('canvas').getContext('2d')!, g = getComputedStyle(el), kinds = new Map<string, string>(); cx.font = `${weight} ${g.fontSize} ${g.fontFamily}`;
  for (const l of labels) { const k = l.replace(/\d/g, '0'); if (!kinds.has(k)) kinds.set(k, l) }
  let out = '', w = -1; for (const [k, l] of kinds) { const v = cx.measureText(k).width; if (v > w) { w = v; out = l } } return out;
}
/** a reading laid out without a limit: how wide it is, and how high */
export interface Laid { html: string; w: number; h: number }
/** measured once per chart, never per width: a border dragged asks for a height at every move (PAGE_PERFORMANCE rule 3) */
export function laid(el: HTMLElement, html: string): Laid {
  const was = el.innerHTML, css = el.style.cssText; el.style.cssText = `${css};min-height:0;max-width:none;width:max-content`; el.innerHTML = html; const r = el.getBoundingClientRect(); el.innerHTML = was; el.style.cssText = css; return { html, w: r.width, h: r.height };
}
/** its height in a room: what was measured where it fits, else asked of the page */
export function heightAt(el: HTMLElement, l: Laid, room: number): number {
  if (l.w <= room + .5) return l.h; const was = el.innerHTML, css = el.style.cssText; el.style.cssText = `${css};min-height:0`; el.innerHTML = l.html; const h = el.offsetHeight; el.innerHTML = was; el.style.cssText = css; return h;
}
/** what a measure stands for beside the chart's own key: it is taken again once the page's font is there */
export const fontsNow = () => document.fonts?.status ?? '';
