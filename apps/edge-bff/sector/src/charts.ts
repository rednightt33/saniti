/* EXEC-SECTOR-ANALYSIS S4: the cumulative-return line chart the prototype draws twice (Cumulative Return, logic.js
   L1059-1080, and a sector's stock lines, L313-356): grey lines, the chosen lines coloured with their end labels, the
   benchmark dashed. The hovered line is found from the pointer's position, never from the element under it, so the
   read-out stays while the chart is drawn again for a new highlighted line (defect D06). */
import * as M from './model.ts';
import { esc, textW, tipHide, tipShow } from './ui.ts';
import { atAxis, axHover, dateView, dateZoom, winTicks, stepDecimals, zoomSync, type AxLayer, type DWin } from '../../shared/chart-zoom.ts';
import { W } from './words.ts';

export interface Line { n: string; label: string; a: M.N[]; c?: string; on: boolean; dash?: boolean; strong?: boolean; mute?: boolean; dot?: boolean }
/** the text colour of a line's end label: the line's colour mixed with the text colour, so a dark navy or a light amber
    label stays readable on its theme (check 1 MX-5: "Financials −11.3%" in navy on the dark surface read 2.67:1) */
export const labelInk = (c: string | undefined) => (c && c !== 'var(--text)' ? `color-mix(in srgb,${c} 55%,var(--text))` : 'var(--text)');
export interface Geo { L: number; R: number; T: number; B: number; H: number; n: number; X(i: number): number; Y(v: number): number; z: DWin; F: DWin; ax: AxLayer | null }
/** a percent tick label with the decimals its step needs (a zoomed window can have a step of 0.5 or 0.25) */
export const axPctD = (v: number, dp: number) => (Math.abs(v) < 1e-9 ? '0%' : M.sign(v) + Math.abs(v).toFixed(dp) + '%');
/** draws the chart into `box` (its size); `dates` are the dates of the points. With `id` (EXEC-SELECT-HOVER W4, handoff v2
    1C) the chart keeps a zoom window per id (dateView), reset when its dates or its value range change: the dates and the
    values are drawn inside it, clipped to the plot; at full view the chart looks as before. */
export function cumChart(box: HTMLElement, lines: Line[], dates: string[], id?: string): Geo | null {
  const Wd = box.clientWidth, H = box.clientHeight;
  if (!Wd || !H || dates.length < 2) { box.querySelector(':scope > svg')?.remove(); return null }
  const on = lines.filter(x => x.on), vals = lines.flatMap(x => x.a).filter((v): v is number => v != null && Number.isFinite(v));
  if (!vals.length) { box.querySelector(':scope > svg')?.remove(); return null }
  const n = dates.length, lo = Math.min(0, ...vals), hi = Math.max(0, ...vals), pd = (hi - lo) * 0.06 || 1, tk = M.ticks(lo - pd, hi + pd, 5);
  const F: DWin = { x0: 0, x1: n - 1, y0: Math.min(lo - pd, tk[0]), y1: Math.max(hi + pd, tk[tk.length - 1]) };
  const z = id ? dateView(id, `${dates[0]}|${dates[n - 1]}|${n}|${F.y0}|${F.y1}`, F) : F, full = atAxis(z as never, F as never, 'y');     // the value axis at full keeps its step
  const iL = Math.min(n - 1, Math.floor(z.x1 + 1e-9));
  const last = (x: Line) => { for (let i = iL; i >= 0; i--) if (x.a[i] != null) return x.a[i] as number; return null };
  const lab = on.filter(x => last(x) != null).map(x => ({ x, t: `${x.label} ${M.pct(last(x), 1)}`, y: 0 }));
  const narrow = Wd < 300;
  /* SECTOR-QA-20261214 (F-04; C11: a view change moves nothing but the drawing): the room for the end labels is the widest label
     any line can show at any session of its dates (a hover shows any line, a zoom any session), so the plot keeps its box */
  const widest = (x: Line) => { let mn = Infinity, mx = -Infinity; for (const v of x.a) if (v != null && Number.isFinite(v)) { if (v < mn) mn = v; if (v > mx) mx = v }
    return isFinite(mn) ? Math.max(textW(`${x.label} ${M.pct(mn, 1)}`), textW(`${x.label} ${M.pct(mx, 1)}`)) : 0 };
  const RW = narrow ? 8 : Math.max(40, ...lines.map(widest)) + 14, L = 44, T = 8, B = 24, R = Wd - RW;
  const X = (i: number) => L + ((i - z.x0) / (z.x1 - z.x0)) * (R - L), Y = (v: number) => T + (1 - (v - z.y0) / (z.y1 - z.y0)) * (H - T - B);
  const yt = full ? { out: tk, st: 0 } : winTicks(z.y0, z.y1, 4), ylab = (t: number) => (full ? M.axPct(t) : axPctD(t, stepDecimals(yt.st)));
  let o = yt.out.filter(t => t >= z.y0 - 1e-9 && t <= z.y1 + 1e-9).map(t => `<line x1="${L}" x2="${R}" y1="${Y(t)}" y2="${Y(t)}" stroke="${Math.abs(t) < 1e-9 ? 'var(--chart-base)' : 'var(--chart-grid)'}"/><text x="${L - 6}" y="${Y(t) + 3.5}" text-anchor="end" class="ax" data-ax="yl">${ylab(t)}</text>`).join('');
  const a0 = Math.ceil(z.x0 - 1e-9), b0 = Math.floor(z.x1 + 1e-9);
  const picks = (R - L < 170 ? [0, 1] : R - L < 260 ? [0, 0.5, 1] : R - L < 520 ? [0, 1 / 3, 2 / 3, 1] : [0, 0.25, 0.5, 0.75, 1]).map(f => Math.round(a0 + f * (b0 - a0))).filter((x, k, a) => a.indexOf(x) === k);
  M.axisDates(dates, picks).forEach((t, k) => (o += `<text x="${X(picks[k])}" y="${H - 6}" text-anchor="${k === 0 ? 'start' : k === picks.length - 1 ? 'end' : 'middle'}" class="ax" data-ax="x">${esc(t)}</text>`));
  const i0 = Math.max(0, Math.floor(z.x0) - 1), i1 = Math.min(n - 1, Math.ceil(z.x1) + 1);
  const P = (a: M.N[]) => { let s = '', pen = false; for (let i = i0; i <= i1; i++) { const v = a[i]; if (v == null) { pen = false; continue } s += (pen ? 'L' : 'M') + X(i).toFixed(1) + ' ' + Y(v).toFixed(1); pen = true } return s };
  const cid = `cz${Math.random().toString(36).slice(2, 8)}`;
  o += `<defs><clipPath id="${cid}"><rect x="${L}" y="${T}" width="${R - L}" height="${H - T - B}"/></clipPath></defs><g clip-path="url(#${cid})">`;
  lines.filter(x => !x.on).forEach(x => (o += `<path d="${P(x.a)}" fill="none" stroke="var(--sx-dim)" stroke-width="1"${x.mute ? ' stroke-opacity=".5"' : ''}/>`));
  on.forEach(x => (o += `<path d="${P(x.a)}" fill="none" stroke="${x.c || 'var(--text)'}" stroke-width="${x.dash ? 1.4 : x.strong ? 2.6 : 1.9}"${x.mute ? ' stroke-opacity=".22"' : ''}${x.dash ? ' stroke-dasharray="4 3"' : x.dot ? ' stroke-dasharray="7 3"' : ''} stroke-linejoin="round"/>`));
  o += '</g>';
  if (!narrow) {
    const inPlot = lab.filter(l => { const y = Y(last(l.x) as number); return y >= T - 0.5 && y <= H - B + 0.5 });      // a zoomed window may leave an end out
    inPlot.forEach(l => (l.y = Y(last(l.x) as number))); inPlot.sort((p, q) => p.y - q.y);
    for (let i = 1; i < inPlot.length; i++) if (inPlot[i].y - inPlot[i - 1].y < 13) inPlot[i].y = inPlot[i - 1].y + 13;
    const over = inPlot.length ? inPlot[inPlot.length - 1].y - (H - B) : 0;
    if (over > 0) inPlot.forEach(l => (l.y -= over));
    inPlot.forEach(l => (o += `<circle cx="${R}" cy="${Y(last(l.x) as number)}" r="2.5" fill="${l.x.c || 'var(--text)'}"${l.x.mute ? ' opacity=".3"' : ''}/><text x="${R + 6}" y="${l.y + 3.5}" class="dl" style="fill:${labelInk(l.x.c)}${l.x.mute ? ';opacity:.35' : ''}">${esc(l.t)}</text>`));
  }
  o += `<circle class="hd" r="4" stroke="var(--surface)" stroke-width="1.5" display="none"/>`;
  box.querySelector(':scope > svg')?.remove();
  box.insertAdjacentHTML('afterbegin', `<svg width="${Wd}" height="${H}" aria-hidden="true">${o}</svg>`);
  const sv = box.querySelector(':scope > svg') as SVGSVGElement;
  return { L, R, T, B, H, n, X, Y, z, F, ax: axHover(sv, [L, R]) };
}
/** the hover and the zoom of a cumulative chart (EXEC-SELECT-HOVER W4, UD113 A): inside the plot a free crosshair, the
    date of the nearest session in a chip on the dates' row and the value at the pointer in a chip on the y labels; the
    line nearest the pointer (within 14 px) is reported to `pick`, which may draw the chart again, and its dot and read-out
    show (UD110 A's tooltip stays). The wheel zooms the dates, Shift + wheel moves along them, a drag pans (handoff 1C). */
export function cumHover(box: HTMLElement, o: { geo(): Geo | null; lines(): Line[]; dates(): string[]; pick(n: string | null): void; tip(n: string, i: number, v: number): string; candidates?(): Line[]; draw(): void; example?: boolean }) {
  box.dataset.ownTip = '';
  let last: { mx: number; my: number } | null = null;
  const leave = () => { last = null; o.pick(null); tipHide(); o.geo()?.ax?.hide(); box.querySelector('circle.hd')?.setAttribute('display', 'none') };
  const hover = (mx: number, my: number) => {
    const g = o.geo(); if (!g) return;
    last = { mx, my };
    const z = g.z, i = Math.max(Math.ceil(z.x0 - 1e-9), Math.min(Math.floor(z.x1 + 1e-9), Math.round(z.x0 + ((mx - g.L) / (g.R - g.L)) * (z.x1 - z.x0))));
    let best: Line | null = null, bd = 1e9;
    for (const x of (o.candidates ? o.candidates() : o.lines())) { const v = x.a[i]; if (v == null) continue; const d = Math.abs(g.Y(v) - my); if (d < bd) { bd = d; best = x } }
    const hit = best && bd < 14 ? best : null;
    o.pick(hit ? hit.n : null);
    const g2 = o.geo() as Geo, vd = box.querySelector('circle.hd') as SVGCircleElement | null;
    const yv = g2.z.y0 + ((g2.H - g2.B - my) / (g2.H - g2.B - g2.T)) * (g2.z.y1 - g2.z.y0);
    g2.ax?.show({ lines: [[mx, g2.T, mx, g2.H - g2.B], [g2.L, my, g2.R, my]], chips: [{ ax: 'yl', x: g2.L - 6, y: my + 3.5, a: 'end', t: M.pct(yv, 1) }, { ax: 'x', x: mx, y: g2.H - 6, a: 'middle', t: M.tagDate(o.dates()[i]) }] });
    if (!hit || !vd) { tipHide(); vd?.setAttribute('display', 'none'); return }
    const v = hit.a[i] as number;
    vd.setAttribute('cx', String(g2.X(i))); vd.setAttribute('cy', String(g2.Y(v))); vd.setAttribute('fill', hit.c || 'var(--text)'); vd.removeAttribute('display');
    const s = (box.querySelector(':scope > svg') as SVGSVGElement).getBoundingClientRect();
    tipShow(o.tip(hit.n, i, v), { clientX: s.left + mx, clientY: s.top + my }, { left: s.left + g2.L, top: s.top + g2.T, right: s.left + g2.R, bottom: s.top + g2.H - g2.B });
  };
  dateZoom(box, {
    view: () => { const g = o.geo(); return g ? { z: g.z, F: g.F } : null },
    svg: () => box.querySelector(':scope > svg') as SVGSVGElement | null,
    plot: () => { const g = o.geo(); return g ? { L: g.L, R: g.R, T: g.T, B: g.H - g.B } : { L: 0, R: 0, T: 0, B: 0 } },
    min: { x: 4 }, reset: W.zoom.reset, gestures: !o.example,
    paint: () => { o.draw(); if (last) hover(last.mx, last.my) },
    hover: (mx, my) => { hover(mx, my) },
    leave,
  });
}
/** after the card's own first drawing: the Reset button follows the stored window (a zoom kept across a redrawing) */
export const cumSync = (box: HTMLElement) => zoomSync(box);
