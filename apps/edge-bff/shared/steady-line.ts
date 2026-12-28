/* The line of readings over a chart (the date, O H L C and what the candle under the pointer has beside them) keeps the height of its longest reading, so
   the pointer over the candles never moves the chart (ERRORS M1570, KNOWN SLOP KS-09). A chart measures it once per chart and width, before it reads the
   room it draws in: Pattern Scan's (pattern_scan/src/chart.ts) and the Strategy Monitor's (strategy_monitor/src/chart.ts). */

/** the widest of many labels of one kind ("3 May 09:00", "27 Dec 23:45"): digits are of one width there (tabular), so of the labels that differ only in them one is measured */
export function widest(labels: Iterable<string>, el: HTMLElement, weight = 500): string {
  const cx = document.createElement('canvas').getContext('2d')!, g = getComputedStyle(el), kinds = new Map<string, string>(); cx.font = `${weight} ${g.fontSize} ${g.fontFamily}`;
  for (const l of labels) { const k = l.replace(/\d/g, '0'); if (!kinds.has(k)) kinds.set(k, l) }
  let out = '', w = -1; for (const [k, l] of kinds) { const v = cx.measureText(k).width; if (v > w) { w = v; out = l } } return out;
}
/** the height an element has with `html` in it, at its width now; what it showed is put back */
export function heightWith(el: HTMLElement, html: string): number {
  const was = el.innerHTML, least = el.style.minHeight; el.style.minHeight = '0'; el.innerHTML = html; const h = el.offsetHeight; el.innerHTML = was; el.style.minHeight = least; return h;
}
/** what a measure stands for beside the chart's own key: it is taken again once the page's font is there */
export const fontsNow = () => document.fonts?.status ?? '';
