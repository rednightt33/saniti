/* EXEC-SCREENER-V21 layout: "Stock vs IHSG" as a chart like the main one (reference layout.js 283-299, 645-662):
   % change on the right axis (graduations of the drawn scale, not a stock's figure), months below. The lines are the
   preview answer's closes rebased to 100 at the period start (preview.ts perfCard). The hover shows the answer's own
   closes of that date (integration of the data audit: a return at an intermediate date is not a number the worker gave,
   so it is not shown); the period totals stay the worker's perf figures in the legend.
   EXEC-UI-CONSISTENCY (the user 2026-12-12): the legend sits above the chart and a click on an item hides or shows its
   line (decision 10, shared/legend.ts: only the chart is drawn again); the hover is C1 (decision 5, CHART_INTERACTIONS.md):
   two dashed 1 px lines cross at the pointer, the % change and the date sit as dark chips on the axes, and the read-out is
   the canonical `.ctip` card, one row per line shown. */
import { esc, fmtValue } from '../format.ts';
import { cls, pct } from '../../../shared/fmt.ts';
import { wireLegend } from '../../../shared/legend.ts';
import '../../../shared/legend.css';

/** one line of the chart: its closes rebased to 100 (v), the closes themselves (close) and the worker's period total */
export interface PerfLine { key: string; label: string; color: string; dash?: string; wd?: number; v: number[]; close: (number | null)[]; fmt: 'price' | 'index'; total: number | null }
interface Plot { lines: PerfLine[]; dates: string[]; lo: number; r: number }
let cur: Plot | null = null;
/** the lines the viewer hid (kept while the page is open, across stocks and periods) */
const hidden = new Set<string>();
const H = 120, W = 292, SNAP = 12;
const shown = (lines: PerfLine[]) => { const on = lines.filter(l => !hidden.has(l.key)); return on.length ? on : lines.slice(0, 1) };

function niceStep(range: number) { const raw = range / 4, p = Math.pow(10, Math.floor(Math.log10(raw || 1))); for (const m of [1, 2, 2.5, 5, 10]) if (m * p >= raw) return m * p; return 10 * p }
const monthOf = (d: string) => { const t = new Date(d + 'T00:00:00Z'); return isNaN(+t) ? null : t };
const yOf = (v: number, lo: number, r: number) => H - 3 - (v - lo) / r * (H - 6);

/** the legend above the chart: one button per line (swatch, name, its period total), shared/legend.ts's look and wiring */
function legend(lines: PerfLine[]): string {
  return `<div class="xlg perf-lg" role="group" aria-label="Lines">${lines.map(l => { const on = !hidden.has(l.key);
    return `<button type="button" class="xlg-i${on ? '' : ' off'}" data-k="${esc(l.key)}" aria-pressed="${on}" title="${on ? 'Hide' : 'Show'} ${esc(l.label)}">`
      + `<i class="xlg-sw${l.dash ? ' dash' : ''}" style="--c:${l.color}"></i>${esc(l.label)} <b class="${cls(l.total)}">${pct(l.total, 1)}</b></button>` }).join('')}</div>`;
}
/** the plot and its axes for the lines shown */
function plot(lines: PerfLine[], dates: string[]): string {
  const on = shown(lines), all = on.flatMap(l => l.v).filter(v => Number.isFinite(v));
  if (!all.length) { cur = null; return '' }
  const lo = Math.min(...all), hi = Math.max(...all), r = (hi - lo) || 1, st = niceStep(hi - lo || 1);
  cur = { lines, dates, lo, r };
  const svg = `<svg viewBox="0 0 ${W} ${H}" width="100%" preserveAspectRatio="none" style="height:${H}px;display:block" aria-hidden="true">${on.map(s => `<path d="${s.v.map((x, i) => (i ? 'L' : 'M') + (i / (s.v.length - 1) * W).toFixed(1) + ' ' + yOf(x, lo, r).toFixed(1)).join('')}" fill="none" stroke="${s.color}" stroke-width="${s.wd || 1.6}" ${s.dash ? `stroke-dasharray="${s.dash}"` : ''} vector-effect="non-scaling-stroke"/>`).join('')}</svg>`;
  let ya = '';
  for (let v = Math.ceil((lo - 100) / st) * st; v <= hi - 100 + 1e-9; v += st) {
    const y = yOf(v + 100, lo, r);
    ya += `<span style="top:${y.toFixed(1)}px">${v > 0 ? '+' : ''}${+v.toFixed(1)}%</span><i style="top:${y.toFixed(1)}px"></i>`;
  }
  const n = on[0].v.length, marks: [number, Date][] = []; let last = '';
  for (let k = 0; k < n; k++) { const t = dates[k] ? monthOf(dates[k]) : null; if (!t) continue; const key = t.getUTCFullYear() + '-' + t.getUTCMonth(); if (key !== last) { last = key; if (k > n * 0.04 && k < n * 0.96) marks.push([k, t]) } }
  const keep = marks.filter((_, k) => marks.length <= 6 || k % Math.ceil(marks.length / 6) === 0);
  const xa = keep.map(([k, t]) => `<span style="left:${(k / Math.max(1, n - 1) * 100).toFixed(2)}%">${t.toLocaleDateString('en-GB', { month:'short', timeZone:'UTC' })}${t.getUTCMonth() === 0 ? ' ' + String(t.getUTCFullYear()).slice(2) : ''}</span>`).join('');
  return `<div class="pplot">${svg}<div class="pax-y" aria-hidden="true">${ya}</div><i class="perf-x" hidden></i><i class="perf-y" hidden></i><b class="axchip axchip-y" hidden></b></div>`
    + `<div class="pax-x" aria-hidden="true">${xa}<b class="axchip axchip-x" hidden></b></div>`;
}
/** the legend, the plot and its axes (preview.ts perfCard puts them in the card) */
export function perfPlot(lines: PerfLine[], dates: string[]): string {
  return legend(lines) + `<div class="perf-ch">${plot(lines, dates)}</div><div class="ctip perf-tip" role="tooltip" hidden></div>`;
}

/* ---- C1 hover: crosshair, axis chips and the .ctip card ---------------------------------------------------- */
const overlap = (a: DOMRect, b: DOMRect) => a.left < b.right && a.right > b.left && a.top < b.bottom && a.bottom > b.top;
function move(e: PointerEvent) {
  const svg = (e.target as Element).closest?.('.pcard .pplot svg') as SVGElement | null;
  if (!cur || !svg) { out(); return }
  const card = svg.closest('.pcard') as HTMLElement, pl = svg.parentElement as HTMLElement, r = svg.getBoundingClientRect(), on = shown(cur.lines), n = on[0].v.length;
  if (n < 2) return;
  const k = Math.round(Math.min(1, Math.max(0, (e.clientX - r.left) / r.width)) * (n - 1)), x = k / (n - 1) * r.width;
  // the pointer's height, or the height of the line point under it (within 12 px): the lines and chips read that point
  let y = Math.min(H, Math.max(0, e.clientY - r.top));
  const near = on.map(l => yOf(l.v[k], cur!.lo, cur!.r)).filter(Number.isFinite).sort((a, b) => Math.abs(a - y) - Math.abs(b - y))[0];
  if (near != null && Math.abs(near - y) <= SNAP) y = near;
  const vx = pl.querySelector('.perf-x') as HTMLElement, vy = pl.querySelector('.perf-y') as HTMLElement;
  vx.style.left = x + 'px'; vx.hidden = false; vy.style.top = y + 'px'; vy.style.width = r.width + 'px'; vy.hidden = false;
  const value = cur.lo + (H - 3 - y) / (H - 6) * cur.r - 100;
  const cy = pl.querySelector('.axchip-y') as HTMLElement, cx = card.querySelector('.axchip-x') as HTMLElement;
  cy.textContent = pct(value, 1); cy.style.top = y + 'px'; cy.hidden = false;
  const d = cur.dates[k], t = d ? monthOf(d) : null, day = t ? t.toLocaleDateString('en-GB', { day:'numeric', month:'short', year:'numeric', timeZone:'UTC' }) : '';
  cx.textContent = day; cx.hidden = !day;
  const xw = cx.offsetWidth, axW = (cx.parentElement as HTMLElement).clientWidth;
  cx.style.left = Math.max(0, Math.min(axW - xw, x - xw / 2)) + 'px';
  // a tick label under a chip hides while the chip is there
  const cyR = cy.getBoundingClientRect(), cxR = cx.getBoundingClientRect();
  pl.querySelectorAll<HTMLElement>('.pax-y span').forEach(s => { s.style.visibility = overlap(s.getBoundingClientRect(), cyR) ? 'hidden' : '' });
  (cx.parentElement as HTMLElement).querySelectorAll<HTMLElement>(':scope > span').forEach(s => { s.style.visibility = !cx.hidden && overlap(s.getBoundingClientRect(), cxR) ? 'hidden' : '' });
  // the read-out: the date and each shown line's close of that date
  const tip = card.querySelector('.perf-tip') as HTMLElement;
  const close = (l: PerfLine) => { const c = l.close[k]; return c == null || !Number.isFinite(c) ? 'no close' : fmtValue(c, l.fmt === 'price' ? 'price' : 'fraction') };
  tip.innerHTML = `<span class="d">${esc(day)}</span>` + on.map(l => `<div class="r"><i style="background:${l.color}"></i><span>${esc(l.label)} close</span><b>${esc(close(l))}</b></div>`).join('');
  tip.hidden = false;
  const cr = card.getBoundingClientRect(), tw = tip.offsetWidth, px = r.left - cr.left + x;
  tip.style.left = Math.max(4, Math.min(cr.width - tw - 4, px + 14 + tw > cr.width - 4 ? px - 14 - tw : px + 14)) + 'px';
  tip.style.top = Math.max(4, r.top - cr.top - tip.offsetHeight - 6) + 'px';
}
function out() {
  document.querySelectorAll<HTMLElement>('#dtb .perf-x,#dtb .perf-y,#dtb .axchip,#dtb .perf-tip').forEach(l => { l.hidden = true });
  document.querySelectorAll<HTMLElement>('#dtb .pax-y span,#dtb .pax-x span').forEach(s => { s.style.visibility = '' });
}
export function bindPerf() {
  const dtb = document.getElementById('dtb')!;
  dtb.addEventListener('pointermove', move, { passive:true });
  dtb.addEventListener('pointerleave', out);
  addEventListener('scroll', out, { capture:true, passive:true });
  // a legend item hides or shows its line: only the chart is drawn again (PAGE_PERFORMANCE.md rule 3)
  dtb.addEventListener('click', e => {
    const b = (e.target as Element).closest?.('.perf-lg .xlg-i') as HTMLButtonElement | null; if (!b || !cur) return;
    const lg = b.closest('.perf-lg') as HTMLElement;
    if (!lg.dataset.wired) { lg.dataset.wired = '1'; wireLegend(lg, (k, on) => { if (on) hidden.delete(k); else hidden.add(k); redraw(lg) }); b.click() }
  });
}
function redraw(lg: HTMLElement) {
  const card = lg.closest('.pcard'), ch = card?.querySelector('.perf-ch') as HTMLElement | null;
  if (!cur || !ch) return;
  ch.innerHTML = plot(cur.lines, cur.dates); out();
}
/** test hook: the lines hidden by the legend */
export const perfHidden = () => new Set(hidden);
