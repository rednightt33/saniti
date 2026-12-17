/* EXEC-CHART-PATTERNS F3: the chart of the chosen pattern (mockup v8; CHART_INTERACTIONS.md C1-C7, C10, C12, C13, C15,
   C16), drawn by hand in SVG on the stock's bars and made to answer the pointer by the shared module only
   (shared/chart-zoom.ts: dateZoom for the wheel, the drag, the axes' stretch and double-click, the Ctrl box, the glide and the
   Reset control; axHover for the crosshair's chips). Its own parts: the default view the user set (the pattern from its first
   point, 0.8 of its length of history before, 0.5 of empty future after; the price axis on the formation), the open right
   edge (chart-zoom openRight, "pure kayak di bagian terminal"), a price axis that fits the candles in view after a
   double-click on it (and glides 50 ms as it follows, C15), the badges placed so they never cover each other or a point's
   label (C10), and the legend's spotlight (C16). A view change redraws the svg only (PAGE_PERFORMANCE rule 3). */
import { axHover, dateZoom, reducedMotion, viewMoving, winTicks, zoomSync, type AxLayer, type DWin } from '../../shared/chart-zoom.ts';
import { legendHtml, wireLegend } from '../../shared/legend.ts';
import { barLab, dateTicks, dayLab, esc, fitY, fPct, fPrice, fTimes, geoOf, homeX, homeY, keyLab, limits, lineAt, overlaps, patOf, placeBox, parseKey, pglyph, pname, slotsOf, stageTag, timeAt, upDown, type Box, type Geo } from './model.ts';
import { logo } from './logos.ts';
import type { Bars, Row } from './types.ts';

const PAD = { l: 56, r: 12, t: 10, b: 26 };
const RESET_BOX = 92;                  // the room the Reset control takes at the plot's top right corner (C5, C10)
const near = (a: number, b: number, span: number) => Math.abs(a - b) <= 6e-4 * Math.max(1e-9, Math.abs(span));
const dcol = (d: number) => (d === 1 ? 'var(--up)' : 'var(--down)');

export interface ChartEls { host: HTMLElement; title: HTMLElement; sub: HTMLElement; open: HTMLButtonElement; openT: HTMLElement; lg: HTMLElement; ohlc: HTMLElement; lv: HTMLElement; mk: HTMLElement; steps: HTMLElement; msg: HTMLElement }
interface St {
  row: Row; bars: Bars; keys: string[]; slots: string[]; lo: number[]; hi: number[]; geo: Geo; last: number;
  F: DWin; H: DWin; z: DWin;
  /** the price axis follows the candles in view (after a double-click on it); `fy` the range drawn, gliding to the fit */
  yAuto: boolean; fy: [number, number] | null; fyAt: number;
  day: number | null; hover: [number, number] | null; hid: Set<string>; spot: string | null;
  P: { L: number; R: number; T: number; B: number }; X: (i: number) => number; Y: (p: number) => number; ylo: number; yhi: number;
  ax: AxLayer | null;
}

export function makeChart(E: ChartEls) {
  let S: St | null = null, raf = 0;
  const host = E.host;
  const svgOf = () => host.querySelector(':scope > svg') as SVGSVGElement | null;

  /* ---------- the drawing ---------- */
  function yWindow(s: St, dt: number): [number, number] {
    if (!s.yAuto) return [s.z.y0, s.z.y1];
    const fit = fitY(s.lo, s.hi, s.z.x0, s.z.x1) || [s.z.y0, s.z.y1];
    // C15: the fitted axis glides to its range (50 ms) while the view moves; reduced motion jumps
    if (!s.fy || reducedMotion() || dt <= 0) s.fy = fit;
    else { const a = 1 - Math.exp(-dt / 50); s.fy = [s.fy[0] + (fit[0] - s.fy[0]) * a, s.fy[1] + (fit[1] - s.fy[1]) * a]; if (near(s.fy[0], fit[0], fit[1] - fit[0]) && near(s.fy[1], fit[1], fit[1] - fit[0])) s.fy = fit }
    if (s.fy !== fit && !raf) raf = requestAnimationFrame(() => { raf = 0; if (S === s && !viewMoving(host)) paint() });
    return s.fy;
  }
  function paint() {
    const s = S; if (!s) return;
    const t0 = performance.now(), dt = s.fyAt ? t0 - s.fyAt : 0; s.fyAt = t0;
    const W = host.clientWidth, H = host.clientHeight; if (!W || !H) return;
    const L = PAD.l, R = W - PAD.r, T = PAD.t, B = H - PAD.b, pw = R - L, ph = B - T, z = s.z, i0 = z.x0, i1 = z.x1;
    const [lo, hi] = yWindow(s, dt), X = (i: number) => L + (i - i0) / (i1 - i0) * pw, Y = (p: number) => T + (hi - p) / (hi - lo) * ph;
    Object.assign(s, { P: { L, R, T, B }, X, Y, ylo: lo, yhi: hi });
    const r = s.row, g = s.geo, dc = dcol(r.dir), ink = 'var(--text)';
    const f = (v: number) => v.toFixed(2);
    let o = '';
    // the price axis: nice steps, light grid lines; the date axis through the empty future
    for (const v of winTicks(lo, hi, 5).out) if (v >= lo && v <= hi) o += `<line class="grid" x1="${L}" x2="${R}" y1="${f(Y(v))}" y2="${f(Y(v))}"/><text class="ax" data-ax="yl" x="${L - 8}" y="${f(Y(v) + 3.5)}" text-anchor="end">${esc(fPrice(v))}</text>`;
    o += `<line class="axl" x1="${L}" x2="${L}" y1="${T}" y2="${B}"/><line class="axl" x1="${L}" x2="${R}" y1="${B}" y2="${B}"/>`;
    for (const k of dateTicks(s.keys, s.slots, i0, i1, X, L, R)) o += `<text class="ax" data-ax="x" x="${f(k.x)}" y="${B + 17}" text-anchor="middle">${esc(k.lab)}</text>`;
    const cid = 'pcl' + Math.random().toString(36).slice(2, 8);
    o += `<defs><clipPath id="${cid}"><rect x="${L}" y="${T}" width="${pw}" height="${ph}"/></clipPath></defs><g clip-path="url(#${cid})">`;
    // C6: the clicked day, a dotted line on a light yellow band
    if (s.day != null) { const x = X(s.day), bw = Math.max(3, pw / (i1 - i0)); o += `<rect x="${f(x - bw / 2)}" y="${T}" width="${f(bw)}" height="${ph}" fill="rgba(250,204,21,.3)"/><line x1="${f(x)}" x2="${f(x)}" y1="${T}" y2="${B}" stroke="var(--text-3)" stroke-dasharray="1 2"/>` }
    // the pattern's area: a neutral blue tint
    const up = g.lines.find(l => l.role === 'upper'), lw = g.lines.find(l => l.role === 'lower'), xf = g.xForm, xe = g.xEnd;
    let poly: [number, number][] = [];
    if (up && lw) poly = [[xf, lineAt(up, xf)], [xe, lineAt(up, xe)], [xe, lineAt(lw, xe)], [xf, lineAt(lw, xf)]];
    else { const pts = g.an.filter(a => a.x >= xf); poly = pts.map(a => [a.x, a.p] as [number, number]); if (g.brk && pts.length) poly.push([pts[pts.length - 1].x, lineAt(g.brk, pts[pts.length - 1].x)], [pts[0].x, lineAt(g.brk, pts[0].x)]) }
    if (poly.length > 2) o += `<g class="ser" data-s="struct"><polygon points="${poly.map(p => f(X(p[0])) + ',' + f(Y(p[1]))).join(' ')}" fill="var(--blue-bg)"/></g>`;
    // the candles in view, one path per colour
    const cw = Math.max(1, Math.min(9, pw / (i1 - i0) * 0.62)), b0 = s.bars;
    let wu = '', wd = '', bu = '', bd = '';
    for (let i = Math.max(0, Math.floor(i0)); i <= Math.min(s.last, Math.ceil(i1)); i++) {
      const op = b0.o[i], cl = b0.c[i], x = X(i), upc = cl >= op, yt = Y(Math.max(op, cl)), bh = Math.max(1, Math.abs(Y(op) - Y(cl)));
      const w = `M${f(x)} ${f(Y(b0.h[i]))}V${f(Y(b0.l[i]))}`, bx = `M${f(x - cw / 2)} ${f(yt)}h${f(cw)}v${f(bh)}h${f(-cw)}z`;
      if (upc) { wu += w; bu += bx } else { wd += w; bd += bx }
    }
    o += `<path d="${wu}" stroke="var(--up)" fill="none"/><path d="${bu}" fill="var(--up)"/><path d="${wd}" stroke="var(--down)" fill="none"/><path d="${bd}" fill="var(--down)"/>`;
    // the structure (points and their path, the pole) and the boundaries (the pattern's lines, dashed on to the breakout)
    const Ln = (x1: number, y1: number, x2: number, y2: number, c: string, w: number, da?: string) => `<line x1="${f(X(x1))}" y1="${f(Y(y1))}" x2="${f(X(x2))}" y2="${f(Y(y2))}" stroke="${c}" stroke-width="${w}"${da ? ` stroke-dasharray="${da}"` : ''}/>`;
    const end = g.xConf ?? s.last;
    let sS = '', sB = '';
    for (const l of g.lines) {
      if (l.role === 'pole') { sS += Ln(l.xa, l.pa, l.xb, l.pb, dc, 1.6, '2 3'); continue }
      sB += Ln(l.xa, l.pa, l.xb, l.pb, ink, l === up || l === lw ? 1.6 : 1.4);
      if (end > l.xb && (l.role === 'upper' || l.role === 'lower' || l.role === 'neckline')) sB += Ln(l.xb, l.pb, end, lineAt(l, end), ink, 1.2, '4 3');
    }
    const pts = g.an.filter(a => !/^(pole_start|leg_start)$/.test(a.role) || g.an.length < 3);
    const firm = pts.filter(a => !a.prov), prov = pts.find(a => a.prov);
    if (firm.length > 1) sS += `<polyline points="${firm.map(a => f(X(a.x)) + ',' + f(Y(a.p))).join(' ')}" fill="none" stroke="${dc}" stroke-width="${up && lw ? 1.2 : 1.8}"${up && lw ? ' opacity=".75"' : ''}/>`;
    if (prov) { const q = pts[pts.indexOf(prov) - 1]; if (q) sS += Ln(q.x, q.p, prov.x, prov.p, dc, 1.6, '4 3') }
    /* C10: what is drawn as a mark or a label takes room; a badge placed later goes where it covers none of it */
    const occ: Box[] = [];
    const plot: Box = [L, T, R, B];
    for (const a of pts) {
      const ax = X(a.x), ay = Y(a.p); occ.push([ax - 4, ay - 4, ax + 4, ay + 4]);
      sS += `<circle cx="${f(ax)}" cy="${f(ay)}" r="3.2" fill="${a.prov ? 'var(--surface)' : dc}" stroke="${dc}" stroke-width="1.4"${a.prov ? ' stroke-dasharray="2 1.5"' : ''}/>`;
      if (a.lab) { const below = a.kind === 'L', ty = ay + (below ? 14 : -8), tx = a.lab + (a.prov ? '?' : ''), tw = tx.length * 6.6 + 2;
        occ.push([ax - tw / 2, ty - 10, ax + tw / 2, ty + 3]); sS += `<text class="ax lbl" x="${f(ax)}" y="${f(ty)}" text-anchor="middle">${esc(tx)}</text>` }
    }
    o += `<g class="ser" data-s="struct">${sS}</g><g class="ser" data-s="bound">${sB}</g>`;
    // the breakout bar's arrow, the outcome's mark
    if (g.xConf != null && g.xConf <= s.last) { const xb = X(g.xConf), u = r.dir === 1, yb = Y(u ? b0.l[g.xConf] : b0.h[g.xConf]) + (u ? 8 : -8);
      occ.push([xb - 5, Math.min(yb, yb + (u ? 7 : -7)) - 1, xb + 5, Math.max(yb, yb + (u ? 7 : -7)) + 1]);
      o += `<path d="M${f(xb)} ${f(yb)} l-4 ${u ? 7 : -7} h8z" fill="${u ? 'var(--up)' : 'var(--down)'}"/>` }
    if (g.xOut != null && r.stage === 'reached' && r.target != null) o += `<circle cx="${f(X(g.xOut))}" cy="${f(Y(r.target))}" r="4" fill="${dc}" stroke="var(--surface)" stroke-width="1.5"/>`;
    if (g.xOut != null && r.stage === 'failed' && r.invalidation != null) o += `<circle cx="${f(X(g.xOut))}" cy="${f(Y(r.invalidation))}" r="4" fill="var(--text-2)" stroke="var(--surface)" stroke-width="1.5"/>`;
    o += '</g>';
    // the Reset control's corner, while it shows (C5: it never covers a label or a figure)
    if (!atDefault()) occ.push([R - RESET_BOX, T, R, T + 28]);
    // the levels: Target and Invalidation, a dashed line from the breakout (or the newest bar) to the right with its badge;
    // a level outside the view waits at the plot's edge with an arrow
    const bw = (tx: string) => Math.round(tx.length * 6.2 + 14);
    const bdg = (x: number, cy: number, w: number, c: string, lab: string, extra = '', cls = 'bdg') => `<g class="${cls}"${extra}><rect x="${f(x)}" y="${f(cy - 9)}" width="${w}" height="18" rx="4"${c ? ` fill="${c}"` : ''}/><text x="${f(x + w / 2)}" y="${f(cy + 3.6)}" text-anchor="middle">${esc(lab)}</text></g>`;
    const lvl: [number, string, string, string][] = [];
    if (r.target != null) lvl.push([r.target, (g.xConf != null ? 'Target ' : 'Target if broken ') + fPrice(r.target), dc, 'target']);
    if (r.invalidation != null) lvl.push([r.invalidation, 'Invalidation ' + fPrice(r.invalidation), 'var(--text-3)', 'inval']);
    const x0 = X(end);
    for (const [p, lab0, c, k] of lvl) {
      const y = Y(p), out = y < T || y > B, above = y < T, lab = out ? lab0 + (above ? ' ↑' : ' ↓') : lab0, w = bw(lab), x = R - 4 - w;
      // just above its line, else just below, else further away (every 20 px of the plot); one that fits nowhere is left out
      // (C10: its line stays and the line under the chart gives its value)
      const steps = Array.from({ length: Math.ceil((B - T) / 20) + 1 }, (_, n) => n);
      const tries = (out ? steps.map(n => (above ? T + 11 + 20 * n : B - 11 - 20 * n)) : [-12, 12, ...steps.slice(1).flatMap(n => [-12 - 20 * n, 12 + 20 * n])].map(d => y + d)).map(cy => [x, cy] as [number, number]);
      const at = placeBox(tries, w, 18, occ, plot);
      if (!at) { if (!out) o += `<g class="ser" data-s="${k}"><line x1="${f(Math.max(L, Math.min(R, x0)))}" x2="${R}" y1="${f(y)}" y2="${f(y)}" stroke="${c}" stroke-width="1.2" stroke-dasharray="5 4"/></g>`; continue }
      occ.push([at[0], at[1] - 9, at[0] + w, at[1] + 9]);
      o += out ? `<g class="ser" data-s="${k}"><title>${esc(lab0)} is ${above ? 'above' : 'below'} the view</title>${bdg(at[0], at[1], w, c, lab, ' opacity=".9"')}</g>`
        : `<g class="ser" data-s="${k}"><line x1="${f(Math.max(L, Math.min(R, x0)))}" x2="${R}" y1="${f(y)}" y2="${f(y)}" stroke="${c}" stroke-width="1.2" stroke-dasharray="5 4"/>${bdg(at[0], at[1], w, c, lab)}</g>`;
    }
    // the pattern's name as a badge by its start: above the formation, else below it, else beside it, never over a point,
    // a label or a level's badge (C10); left out when it fits nowhere
    { const nm = pname(r), w = bw(nm); let top = Infinity, bot = -Infinity;
      for (const a of pts) { top = Math.min(top, Y(a.p)); bot = Math.max(bot, Y(a.p)) }
      if (up && lw) { top = Math.min(top, Y(lineAt(up, xf)), Y(lineAt(lw, xf))); bot = Math.max(bot, Y(lineAt(up, xf)), Y(lineAt(lw, xf)), Y(lineAt(lw, xe))) }
      const xs = X(xf), xm = (X(xf) + X(xe)) / 2 - w / 2, cl = (v: number) => Math.max(L + 4, Math.min(R - w - 4, v));
      if (Number.isFinite(top) && xs > L - 20 && xs < R) {
        const at = placeBox([[xs, top - 24], [xm, top - 24], [xs, top - 44], [xm, top - 44], [xs, bot + 26], [xm, bot + 26], [xs, bot + 46], [xs - w - 10, (top + bot) / 2], [L + 6, T + 12], [L + 6, B - 12]].map(([a, b]) => [cl(a), b] as [number, number]), w, 18, occ, plot);
        if (at) { occ.push([at[0], at[1] - 9, at[0] + w, at[1] + 9]); o += `<g class="ser" data-s="struct" data-badge="name">${bdg(at[0], at[1], w, '', nm, '', 'bdg ink')}</g>` }
      }
    }
    host.querySelector(':scope > svg')?.remove();
    host.insertAdjacentHTML('afterbegin', `<svg width="${W}" height="${H}" viewBox="0 0 ${W} ${H}" role="img" aria-label="${esc(`${r.ticker} ${pname(r)} on ${r.tf}`)}" class="${s.spot ? 'spot' : ''}">${o}</svg>`);
    const svg = svgOf() as SVGSVGElement;
    svg.querySelectorAll<SVGGElement>('.ser').forEach(e => { const k = e.dataset.s || ''; e.classList.toggle('hid', s.hid.has(k)); e.classList.toggle('hot', s.spot === k) });
    s.ax = axHover(svg, [L, R]);
    host.dataset.drawMs = (performance.now() - t0).toFixed(1);
    // the view as drawn, for the look check (written once per drawing)
    host.dataset.view = [i0, i1, lo, hi].map(v => v.toFixed(3)).join(','); host.dataset.last = String(s.last); host.dataset.auto = s.yAuto ? '1' : '0';
    showHover();
  }

  /* ---------- the crosshair (C1), the held day (C6) and the OHLC line ---------- */
  const idxAt = (s: St, mx: number) => Math.round(s.z.x0 + (mx - s.P.L) / (s.P.R - s.P.L) * (s.z.x1 - s.z.x0));
  function ohlc(i: number | null) {
    const s = S; if (!s) { E.ohlc.innerHTML = ''; return }
    const k = Math.max(0, Math.min(s.last, i ?? s.last)), b = s.bars, ch = b.c[k] - b.o[k];
    const html = `<span><b>${esc(keyLab(s.keys[k]))}</b></span><span>O <b>${fPrice(b.o[k])}</b></span><span>H <b>${fPrice(b.h[k])}</b></span><span>L <b>${fPrice(b.l[k])}</b></span><span>C <b class="${upDown(ch)}">${fPrice(b.c[k])}</b></span>`;
    if (E.ohlc.innerHTML !== html) E.ohlc.innerHTML = html;
  }
  function showHover() {
    const s = S; if (!s || !s.ax) return;
    let h = s.hover;
    if (!h && s.day != null) h = [s.X(s.day), s.Y(s.bars.c[s.day])];
    if (!h) { s.ax.hide(); ohlc(null); return }
    const { L, R, T, B } = s.P, i = Math.max(0, idxAt(s, h[0])), x = s.X(i), y = Math.max(T, Math.min(B, h[1])), p = s.yhi - (y - T) / (B - T) * (s.yhi - s.ylo);
    s.ax.show({ lines: [[x, T, x, B], [L, y, R, y]], chips: [{ ax: 'yl', x: L - 8, y: y + 3.5, a: 'end', t: fPrice(p) }, { ax: 'x', x, y: B + 17, a: 'middle', t: barLab(timeAt(s.keys, s.slots, i)) }] });
    ohlc(Math.min(i, s.last));
  }

  /* ---------- the view: default, limits, what Reset gives back ---------- */
  const atDefault = () => { const s = S; if (!s) return true; const sx = s.H.x1 - s.H.x0, sy = s.H.y1 - s.H.y0;
    return !s.yAuto && near(s.z.x0, s.H.x0, sx) && near(s.z.x1, s.H.x1, sx) && near(s.z.y0, s.H.y0, sy) && near(s.z.y1, s.H.y1, sy) };
  /* the price axis follows the candles in view after a double-click on it; a drag on it (or a Ctrl box) takes the range drawn
     as its own and stops following. The module reads the window z for those gestures, so z takes the drawn range first. */
  let press: { x: number; y: number; zone: string } | null = null;
  const zoneAt = (e: MouseEvent) => { const s = S, sv = svgOf(); if (!s || !sv) return ''; const b = sv.getBoundingClientRect(), mx = e.clientX - b.left, my = e.clientY - b.top, { L, R, T, B } = s.P;
    if (mx >= L && mx <= R && my >= T && my <= B) return 'plot'; if (my >= T && my <= B && mx < L && mx >= L - 48) return 'y'; if (mx >= L && mx <= R && my > B && my <= B + 24) return 'x'; return '' };
  const syncY = () => { const s = S; if (s && s.yAuto) { s.z.y0 = s.ylo; s.z.y1 = s.yhi } };
  host.addEventListener('pointerdown', e => { if (e.button !== 0 || e.pointerType === 'touch') { press = null; return } const zn = zoneAt(e); syncY(); press = { x: e.clientX, y: e.clientY, zone: zn === 'plot' && (e.ctrlKey || e.metaKey) ? 'box' : zn } }, true);
  host.addEventListener('pointermove', e => { const s = S; if (!s || !press || !s.yAuto) return; if ((press.zone === 'y' || press.zone === 'box') && Math.hypot(e.clientX - press.x, e.clientY - press.y) >= 3) { syncY(); s.yAuto = false; s.fy = null } }, true);
  host.addEventListener('pointerup', () => { press = null }, true);
  host.addEventListener('dblclick', e => { const s = S; if (!s || zoneAt(e) !== 'y') return; s.yAuto = true; s.fy = [s.ylo, s.yhi]; s.fyAt = performance.now() });
  // C6: a click on a day marks it (again: clears it); a drag never counts as a click (the module stops it)
  host.addEventListener('click', e => { const s = S; if (!s || zoneAt(e) !== 'plot') return; const sv = svgOf() as SVGSVGElement, i = idxAt(s, e.clientX - sv.getBoundingClientRect().left);
    s.day = s.day === i || i < 0 || i > s.last ? null : i; paint() });
  // C12: the keys move and zoom as the gestures (← → a tenth of the view, + − at its middle, 0 the default view, Esc the day)
  host.addEventListener('keydown', e => {
    const s = S; if (!s || e.target !== host || e.ctrlKey || e.metaKey || e.altKey) return;
    if (e.key === 'Escape' && s.day != null) { s.day = null; paint(); return }
    if (e.key === '0') { e.preventDefault(); (host.querySelector(':scope > .zrs') as HTMLButtonElement | null)?.click(); return }
    const sp = s.z.x1 - s.z.x0, m = (s.z.x0 + s.z.x1) / 2; let a: number, b: number;
    if (e.key === 'ArrowLeft') { a = s.z.x0 - sp / 10; b = s.z.x1 - sp / 10 } else if (e.key === 'ArrowRight') { a = s.z.x0 + sp / 10; b = s.z.x1 + sp / 10 }
    else if (e.key === '+' || e.key === '=') { const n = Math.max(8, sp / 1.3); a = m - n / 2; b = m + n / 2 } else if (e.key === '-' || e.key === '_') { const n = Math.min(s.F.x1 - s.F.x0, sp * 1.3); a = m - n / 2; b = m + n / 2 }
    else return;
    e.preventDefault();
    const cap = Math.max(s.F.x0, s.last - 3), w = b - a; a = Math.max(s.F.x0, Math.min(cap, a)); s.z.x0 = a; s.z.x1 = a + w; paint(); zoomSync(host);
  });
  // C13: drawn again at the box's new size
  if (typeof ResizeObserver !== 'undefined') new ResizeObserver(() => { if (S) { paint(); zoomSync(host) } }).observe(host);

  function bind(s: St) {
    dateZoom(host as any, {
      view: () => (S === s ? { z: s.z, F: s.F } : null), svg: svgOf, plot: () => s.P, min: { x: 8 }, reset: 'Reset zoom',
      openRight: { last: s.last, keep: 3 },
      // a double-click on the dates gives the pattern's dates back; on the prices every candle in view (fitY)
      home: () => { const fit = fitY(s.lo, s.hi, s.z.x0, s.z.x1) || [s.H.y0, s.H.y1]; return { x0: s.H.x0, x1: s.H.x1, y0: fit[0], y1: fit[1] } },
      atDefault, toDefault: () => { s.yAuto = false; s.fy = null; return { ...s.H } },
      paint: () => paint(), hover: (mx, my) => { s.hover = [mx, my]; showHover() }, leave: () => { s.hover = null; showHover() },
    });
    zoomSync(host);
  }

  /* ---------- the legend (shared/legend.ts) with its spotlight (C16) ---------- */
  function legend(r: Row) {
    const g = S?.geo, chan = !!(g && g.lines.some(l => l.role === 'upper') && g.lines.some(l => l.role === 'lower'));
    const items = [{ key: 'struct', label: 'Structure', color: dcol(r.dir), on: true }, { key: 'bound', label: chan ? 'Boundaries' : 'Breakout line', color: 'var(--text)', on: true },
      ...(r.target != null ? [{ key: 'target', label: 'Target', color: dcol(r.dir), on: true, dash: true }] : []),
      ...(r.invalidation != null ? [{ key: 'inval', label: 'Invalidation', color: 'var(--text-3)', on: true, dash: true }] : [])];
    const hid = S?.hid || new Set<string>();
    items.forEach(i => (i.on = !hid.has(i.key)));
    E.lg.innerHTML = legendHtml(items, 'Chart series') + (S?.geo.an.some(a => a.prov) ? '<span class="nt">○ = not confirmed yet</span>' : '');
    wireLegend(E.lg, (k, on) => { if (!S) return; if (on) S.hid.delete(k); else S.hid.add(k); S.spot = null; E.lg.classList.remove('spot'); paint() });
  }
  E.lg.addEventListener('mouseover', e => { const s = S, b = (e.target as Element).closest('.xlg-i') as HTMLElement | null; if (!s) return; const k = b && !s.hid.has(b.dataset.k || '') ? b.dataset.k || null : null;
    if (k === s.spot) return; s.spot = k; E.lg.classList.toggle('spot', !!k); E.lg.querySelectorAll<HTMLElement>('.xlg-i').forEach(x => x.classList.toggle('hot', x.dataset.k === k)); paint() });
  E.lg.addEventListener('mouseleave', () => { const s = S; if (!s || !s.spot) return; s.spot = null; E.lg.classList.remove('spot'); E.lg.querySelectorAll('.xlg-i').forEach(x => x.classList.remove('hot')); paint() });

  /* ---------- the lines under the chart ---------- */
  function texts(r: Row, g: Geo) {
    const p = patOf(r.type, r.dir);
    E.title.innerHTML = `${logo(r.ticker, 20)}<span>${esc(r.ticker)}</span><span class="sep">·</span>${pglyph(p)}<span>${esc(pname(r))}</span><span class="sep">·</span><span>${esc(r.tf)}</span>`;
    const n = Math.max(0, g.xEnd - g.xForm);
    E.sub.textContent = `${n} bars, ${dayLab(parseKey(S!.keys[g.xForm]).d)} to ${dayLab(parseKey(S!.keys[g.xEnd]).d)}`;
    E.open.hidden = false; E.openT.textContent = `Open ${r.ticker} in Terminal`;
    const C = r.close, lv: string[] = [`Stage ${stageTag(r)}`, `Breakout <b>${fPrice(r.breakout)}</b>`];
    if (r.target != null) lv.push(`Target <b>${fPrice(r.target)}</b> <span class="${upDown(r.to_target)}">${fPct(r.to_target)}</span>${r.t_confirmed ? '' : ' if broken'}`);
    if (r.invalidation != null) lv.push(`Invalidation <b>${fPrice(r.invalidation)}</b> <span class="${upDown(r.invalidation - C)}">${fPct((r.invalidation - C) / C)}</span>`);
    lv.push(`Height <b>${fPrice(r.height)}</b>`); if (r.rr != null) lv.push(`R/R geom. <b>${fTimes(r.rr)}</b>`);
    E.lv.innerHTML = lv.map(x => `<span>${x}</span>`).join('');
    const mk: string[] = [];
    if (r.textbook) mk.push(`<span><span class="tag tb">Textbook</span> meets the strict published standard of a ${esc(p.n.toLowerCase())}</span>`);
    if (r.lower_tf) mk.push(`<span><span class="tag ltf">Lower TF</span> a box of ${r.box_bars ?? '—'} bars: may read as a sideways channel on a lower timeframe</span>`);
    else if (r.box_bars != null) mk.push(`<span>Box <b>${r.box_bars} bars</b></span>`);
    if (r.vol_ratio != null) mk.push(`<span>Volume in the ${/pennant/.test(r.type) ? 'pennant' : 'flag'} <b>${fTimes(r.vol_ratio, 2)}</b> the pole's</span>`);
    E.mk.innerHTML = mk.join('');
    const st: string[] = [`<span class="s"><b>Seen forming</b> ${esc(keyLab(r.t_seen))}</span>`];
    st.push(r.t_complete ? `<span class="s"><b>Structure complete</b> ${esc(keyLab(r.t_complete))}</span>` : `<span class="s w">Structure complete · waiting for the last ${r.dir === -1 ? 'peak' : 'low'}</span>`);
    if (r.t_confirmed) st.push(`<span class="s"><b>Breakout</b> ${esc(keyLab(r.t_confirmed))}</span>`);
    else if (r.stage === 'expired') st.push('<span class="s"><b>Expired</b> no breakout in time</span>');
    else if (r.stage !== 'failed') st.push(`<span class="s w">Breakout · waiting for a close ${r.dir === 1 ? 'above' : 'below'} ${fPrice(r.breakout)}</span>`);
    if (r.stage === 'failed') st.push(`<span class="s"><b class="dn">Failed</b> ${esc(keyLab(r.t_outcome))}</span>`);
    if (r.stage === 'reached') st.push(`<span class="s"><b class="up">Target reached</b> ${esc(keyLab(r.t_outcome))}</span>`);
    else if (r.stage === 'confirmed' && r.progress != null) st.push(`<span class="s w">Target · ${Math.round(r.progress * 100)}% of the way</span>`);
    E.steps.innerHTML = st.join('');
  }

  /* ---------- public ---------- */
  function message(text: string, row?: Row) {
    if (raf) { cancelAnimationFrame(raf); raf = 0 }
    S = null; host.querySelector(':scope > svg')?.remove(); (host.querySelector(':scope > .zrs') as HTMLElement | null)?.setAttribute('hidden', '');
    E.msg.hidden = false; E.msg.textContent = text; E.ohlc.innerHTML = '';
    if (!row) { E.title.textContent = '—'; E.sub.textContent = ''; E.open.hidden = true; E.lg.innerHTML = ''; E.lv.innerHTML = ''; E.mk.innerHTML = ''; E.steps.innerHTML = '' }
    else { const p = patOf(row.type, row.dir); E.title.innerHTML = `${logo(row.ticker, 20)}<span>${esc(row.ticker)}</span><span class="sep">·</span>${pglyph(p)}<span>${esc(pname(row))}</span><span class="sep">·</span><span>${esc(row.tf)}</span>`; E.open.hidden = false; E.openT.textContent = `Open ${row.ticker} in Terminal` }
  }
  function show(r: Row, bars: Bars) {
    const keys = bars.t, n = keys.length;
    if (!n) { message(`No bars of ${r.ticker} on ${r.tf} to draw.`, r); return }
    const geo = geoOf(r, keys), lo = bars.l, hi = bars.h;
    const hx = homeX(geo), hy = homeY(geo, lo, hi, { breakout: r.breakout, target: r.target, invalidation: r.invalidation });
    const lim = limits(lo, hi), H: DWin = { x0: hx[0], x1: hx[1], y0: hy[0], y1: hy[1] };
    const F: DWin = { x0: lim.x0, x1: Math.max(lim.x1, lim.x0 + (hx[1] - hx[0])), y0: Math.min(lim.y0, hy[0]), y1: Math.max(lim.y1, hy[1]) };
    const keep = S && S.row.ticker === r.ticker && S.row.tf === r.tf && S.row.id === r.id ? S : null;
    E.msg.hidden = true;
    S = { row: r, bars, keys, slots: r.tf === '1D' ? [] : slotsOf(keys), lo, hi, geo, last: n - 1, F, H, z: keep ? keep.z : { ...H },
      yAuto: keep ? keep.yAuto : false, fy: null, fyAt: 0, day: null, hover: null, hid: keep ? keep.hid : new Set(), spot: null,
      P: { L: 0, R: 0, T: 0, B: 0 }, X: i => i, Y: p => p, ylo: hy[0], yhi: hy[1], ax: null };
    legend(r); texts(r, geo); paint(); bind(S);
  }
  return { show, message, redraw: () => { if (S) paint() }, current: () => S?.row ?? null, state: () => S };
}
