/* EXEC-CHART-PATTERNS F3: the chart of the chosen pattern (mockup v8; CHART_INTERACTIONS.md C1-C7, C10, C12, C13, C15,
   C16), drawn by hand in SVG on the stock's bars and made to answer the pointer by the shared module only
   (shared/chart-zoom.ts: dateZoom for the wheel, the drag, the axes' stretch and double-click, the Ctrl box and the glide;
   axHover for the crosshair's chips). Its own parts: the first view the user set (model.ts homeX, homeY: three times the
   pattern's length of history before it and at least 60 candles, so the pattern takes about a quarter of the width, and
   0.5 of empty future after, D5 of EXEC-REFINE-23DEC, 2026-12-23; PS-R1/PS-R7: the price axis on every candle of those
   dates and every point of the pattern, 10 % of room), the open right edge (chart-zoom openRight, "pure kayak di bagian
   terminal"), a
   price axis that fits the candles in view after a double-click on it (and glides 50 ms as it follows, C15), the badges
   placed so they never cover each other or a point's label (C10), and the legend's spotlight (C16).
   Mockup v9 (the user 2026-12-18: "Mockup sudah OK"; "Go bangun semuanya"):
   - PS-R2 (CP62 1A 2B 3B, CP69 B): on a flag, pennant or tight flag the pole's start is a handle: dragged (or [ and ] on the
     focused chart) it snaps to a candle's low (bullish) or high (bearish) before the pole's top; the target moves by the
     pole factor of the change of the pole's height and only the target line and its badge change ("Your target"); kept
     for the account (src/poles.ts).
   - PS-R4 (CP64 "Pattern Scan saja"): no Reset zoom button; a right-click, a press held 550 ms on a touch screen, or the
     ContextMenu key / Shift+F10 opens the chart's menu, drawn as the Terminal's (terminal.css .dr-menu.ctx): "Reset chart
     view" (Alt+R; 0 on the chart) and, on a pole pattern, "Reset to EDGE target".
   - PS-R5 (CP65): the candles of another timeframe under the chosen pattern (the Candles switch): each point on the candle
     of that timeframe inside its own candle's period that holds its low or high (model.ts tfPlace), the levels unchanged.
   Everything the row itself describes (its title, dates, legend, figures, marks and steps) is written the moment the row is
   chosen; only the drawing waits for the bars (the coordinator 2026-12-18: while a row's bars loaded or were refused the
   card showed the former pattern's texts under the new title). A view change redraws the svg only (PAGE_PERFORMANCE
   rule 3).
   PS-B2 (the user 2026-12-18: "kamu belum apply smooth dari page interaction MD di chart pattern scan"): the glides were
   there (C15), but each of their frames made a new svg and a new hover layer and measured the layer's chips and tick labels
   again (getBBox: four forced layouts a frame, half the page's script); at a 4x slower processor 15 of 18 frames of a wheel's
   glide took over 25 ms and two over 50 ms. Now a frame while the view moves writes the picture only: the svg and its hover
   layer stay, the crosshair stays at the pointer, its chips and the OHLC line are drawn once the view rests (rule 3, atRest);
   the host's marks are written when they change; a badge keeps the place it took while that place stays free (it hopped
   above and below its line 9 times in a throw's glide). */
import { headRow, watchHeadRow } from './headrow.ts';
import { atRest, axHover, dateZoom, reducedMotion, viewMoving, winTicks, zoomReset, zoomSync, type AxLayer, type DWin } from '../../shared/chart-zoom.ts';
import { legendHtml, wireLegend } from '../../shared/legend.ts';
import { fontsNow, heightAt, laid, widest, type Laid } from '../../shared/steady-line.ts';
import {
  barLab, dateTicks, dayLab, esc, fitY, fPct, fPrice, fTimes, geoOf, homeX, homeY, joined, joinStep, keyLab, limits, lineAt, lowerTfNote, overlaps, ownTarget, parseKey, patOf, pglyph, placeBox,
  clearOf, endOf, farPoint, pauseEnd, pname, poleNear, poleOf, polePrice, poleStep, rowKey, shapeAnchors, slotsOf, stageTag, tfPlace, TFS, timeAt, upDown, type Box, type Geo, type Place, type Pole,
} from './model.ts';
import { logo } from './logos.ts';
import type { PoleStore } from './poles.ts';
import type { Bars, Row, Tf } from './types.ts';

const PAD = { l: 56, r: 12, t: 10, b: 26 };
const HOLD_MS = 550;                   // PS-R4: a press held this long on a touch screen opens the menu
const near = (a: number, b: number, span: number) => Math.abs(a - b) <= 6e-4 * Math.max(1e-9, Math.abs(span));
const dcol = (d: number) => (d === 1 ? 'var(--up)' : 'var(--down)');
/* the Terminal's menu icons (terminal/src/app/drawings.ts iconReset) and a target's */
const ICON = {
  reset: '<svg viewBox="0 0 28 28" aria-hidden="true"><path d="M8.5 14a5.5 5.5 0 1 0 1.8-4.1"/><path d="M8.5 7.5v3.4h3.4"/></svg>',
  target: '<svg viewBox="0 0 28 28" aria-hidden="true"><circle cx="14" cy="14" r="6"/><circle cx="14" cy="14" r="1.6"/><path d="M14 5.5v2.6M14 19.9v2.6M5.5 14h2.6M19.9 14h2.6"/></svg>',
};

export interface ChartEls { host: HTMLElement; title: HTMLElement; sub: HTMLElement; open: HTMLButtonElement; openT: HTMLElement; lg: HTMLElement; ctf: HTMLElement; note: HTMLElement; ohlc: HTMLElement; lv: HTMLElement; mk: HTMLElement; steps: HTMLElement; msg: HTMLElement; menu: HTMLElement }
export interface ChartHooks { toast(m: string): void }
interface St {
  row: Row; bars: Bars; tf: Tf; keys: string[]; slots: string[]; lo: (number | null)[]; hi: (number | null)[]; geo: Geo; last: number; place: Place;
  /** a pole pattern: its pole and the bar of its top on these bars (the start goes on a candle before it) */
  pole: (Pole & { xTop: number }) | null;
  F: DWin; H: DWin; z: DWin;
  /** the price axis follows the candles in view (after a double-click on it); `fy` the range drawn, gliding to the fit */
  yAuto: boolean; fy: [number, number] | null; fyAt: number;
  day: number | null; hover: [number, number] | null; hid: Set<string>; spot: string | null;
  P: { L: number; R: number; T: number; B: number }; X: (i: number) => number; Y: (p: number) => number; ylo: number; yhi: number;
  ax: AxLayer | null;
  /** PS-B2: the hover layer was kept through drawings made while the view moved (its tick labels are not the drawn ones):
      it is made again once the view rests; the try each badge took (its place kept while free), the badges
      whose place covers candles */
  axStale: boolean; slot: Map<string, number>; over: Set<string>;
  /** PS-R2: the pole's start while dragged, the pointer over the handle, the handle's place in the svg */
  draft: { x: number; p: number } | null; hoverH: boolean; handle: [number, number] | null;
}

export function makeChart(E: ChartEls, hooks: ChartHooks, kept: PoleStore) {
  let S: St | null = null, raf = 0, chosen: Row | null = null;
  const host = E.host;
  /** where a mouse is over the chart */
  let over: [number, number] | null = null;
  host.addEventListener('mousemove', e => { over = [e.clientX, e.clientY] }); host.addEventListener('mouseleave', () => { over = null });
  const svgOf = () => host.querySelector(':scope > svg') as SVGSVGElement | null;
  /* PS-B2: the view moves (a glide of the module, or a drag on the plot or an axis): only the picture is drawn */
  const moving = () => viewMoving(host) || !!press?.moved;
  /** a mark of the host for the look check, written when it changes */
  const mark = (k: string, v: string) => { if (host.dataset[k] !== v) host.dataset[k] = v };
  const cid = 'pcl' + Math.random().toString(36).slice(2, 8), pic = typeof document !== 'undefined' ? document.createRange() : null;
  /** the hover layer made for the svg as drawn (its tick labels), the former one taken off */
  function layer(s: St, sv: SVGSVGElement) { sv.querySelector(':scope > g.axh')?.remove(); s.ax = axHover(sv, [s.P.L, s.P.R]); s.axStale = false }
  /** C10 with PS-B2: the place this badge took last while it stays free; else the first free place of `pref` that covers no
      candle (`candles`, as drawn) either, then of `tries`, however far (ERRORS M1426: a free place farther than `pref` looks was
      passed over and the badge laid on the candles); else the first free place of `tries`. D5: the longer first view leaves less empty
      room beside the pattern, and a badge over its candles hid the structure the view is there to show. A place kept while
      the view moves may come to cover candles (`over`): it is chosen again once the view rests, never in a glide; at rest a
      place is kept only while it is clear (a chart drawn again in another size held one that had come over the candles) */
  function placeKept(s: St, k: string, pref: [number, number][], tries: [number, number][], w: number, h: number, occ: Box[], plot: Box, candles: Box[]) {
    const all = [...pref, ...tries], i = s.slot.get(k), free = (t: [number, number][]) => placeBox(t, w, h, occ, plot);
    const clear = ([x, cy]: [number, number]) => !overlaps([x, cy - h / 2, x + w, cy + h / 2], candles);
    /* and, before it is laid on candles, any clear place of the plot, the nearest first: on a narrow chart none of the places named
       is, while a corner stands empty (check round 2026-12-26, E4-4: 21 of 108 charts at 1096 and 390 px) */
    const [L, T, R, B] = plot, nx = Math.max(1, Math.floor((R - L - w - 10) / 24) + 1), ny = Math.max(1, Math.floor((B - T - h - 4) / 12) + 1), cell = (n: number): [number, number] => [L + 6 + 24 * (n % nx), T + 2 + h / 2 + 12 * Math.floor(n / nx)];
    const had: [number, number] | null = i == null ? null : i < all.length ? all[i] : i - all.length < nx * ny ? cell(i - all.length) : null;
    const anywhere = () => { const [x0, y0] = pref[0] ?? tries[0] ?? [L, T]; return free(Array.from({ length: nx * ny }, (_, n) => cell(n)).filter(clear).sort((a, b) => Math.hypot(a[0] - x0, a[1] - y0) - Math.hypot(b[0] - x0, b[1] - y0))) };
    const at = (had && (moving() || clear(had)) ? free([had]) : null) || free(pref.filter(clear)) || free(tries.filter(clear)) || (moving() ? null : anywhere()) || free(tries);
    if (at) { const n = all.findIndex(t => t[0] === at[0] && t[1] === at[1]); s.slot.set(k, n >= 0 ? n : all.length + Math.round((at[0] - L - 6) / 24) + nx * Math.round((at[1] - T - 2 - h / 2) / 12)) } else s.slot.delete(k);
    if (at && !clear(at)) s.over.add(k);
    return at;
  }
  /** the view rests after a glide or a drag: a badge left over candles takes a clear place where there is one, and the
      crosshair, its chips and the OHLC line come back */
  function rested(s: St) {
    if (S !== s || moving()) return;
    if (s.over.size) paint(); else showHover();
  }

  /* ---------- PS-R2: the pole's start the person set, on the bars drawn ---------- */
  const kindOf = (s: St) => (s.row.dir === 1 ? 'L' : 'H') as 'L' | 'H';
  function own(s: St): { x: number; p: number } | null {
    if (!s.pole) return null;
    const v = kept.get(rowKey(s.row)); if (!v) return null;
    const x = s.place(v.t, v.p, kindOf(s), v.tf);
    return x == null ? null : { x, p: v.p };
  }
  /** the target drawn: the person's (while dragged, or kept) else EDGE's; `mine` when it is the person's */
  function target(s: St): { v: number | null; mine: boolean } {
    if (s.pole) { const p = s.draft ? s.draft.p : kept.get(rowKey(s.row))?.p; if (p != null) return { v: ownTarget(s.row, s.pole, p), mine: true } }
    return { v: s.row.target, mine: false };
  }
  /** the default view (PS-R1, PS-R7) and the limits, the pole's start the person set included */
  function homes(s: St) {
    const o = own(s), r = s.row, hx = homeX(s.geo, o ? o.x : null);
    const hy = homeY(s.geo, s.lo, s.hi, { breakout: r.breakout, target: target(s).v, invalidation: r.invalidation }, hx, o ? [o.p] : []);
    const lim = limits(s.lo, s.hi);
    s.H = { x0: hx[0], x1: hx[1], y0: hy[0], y1: hy[1] };
    s.F = { x0: lim.x0, x1: Math.max(lim.x1, lim.x0 + (hx[1] - hx[0])), y0: Math.min(lim.y0, hy[0]), y1: Math.max(lim.y1, hy[1]) };
  }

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
    if (host.clientWidth) steady(s); const W = host.clientWidth, H = host.clientHeight; if (!W || !H) return;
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
    o += `<defs><clipPath id="${cid}"><rect x="${L}" y="${T}" width="${pw}" height="${ph}"/></clipPath></defs><g clip-path="url(#${cid})">`;
    // C6: the clicked day, a dotted line on a light yellow band
    if (s.day != null) { const x = X(s.day), bw = Math.max(3, pw / (i1 - i0)); o += `<rect x="${f(x - bw / 2)}" y="${T}" width="${f(bw)}" height="${ph}" fill="rgba(250,204,21,.3)"/><line x1="${f(x)}" x2="${f(x)}" y1="${T}" y2="${B}" stroke="var(--text-3)" stroke-dasharray="1 2"/>` }
    // the pattern's area: a neutral blue tint
    const up = g.lines.find(l => l.role === 'upper'), lw = g.lines.find(l => l.role === 'lower'), xf = g.xForm, xe = g.xEnd;
    let poly: [number, number][] = [];
    // an open pause (a continuation): the whole of it, from the breakout line to its far point (CP209 (1))
    if (g.pause != null && g.brk) poly = [[xf, lineAt(g.brk, xf)], [g.xArea, lineAt(g.brk, g.xArea)], [g.xArea, g.pause], [xf, g.pause]];
    else if (up && lw) poly = [[xf, lineAt(up, xf)], [xe, lineAt(up, xe)], [xe, lineAt(lw, xe)], [xf, lineAt(lw, xf)]];
    else { const pts = g.an.filter(a => a.x >= xf); poly = pts.map(a => [a.x, a.p] as [number, number]); if (g.brk && pts.length) poly.push([pts[pts.length - 1].x, lineAt(g.brk, pts[pts.length - 1].x)], [pts[0].x, lineAt(g.brk, pts[0].x)]) }
    if (poly.length > 2) o += `<g class="ser" data-s="struct"><polygon points="${poly.map(p => f(X(p[0])) + ',' + f(Y(p[1]))).join(' ')}" fill="var(--blue-bg)"/></g>`;
    // the candles in view, one path per colour (a bar without its four prices is left out); joined where a bar has under 1 px
    const st = joinStep(i1 - i0, pw), cw = Math.max(1, Math.min(9, pw / (i1 - i0) * st * 0.62)), b0 = s.bars;
    let wu = '', wd = '', bu = '', bd = ''; const drawn: Box[] = [];
    for (let i = Math.floor(Math.max(0, Math.floor(i0)) / st) * st, n = Math.min(s.last, Math.ceil(i1)); i <= n; i += st) {
      // joined bars: the ones in view only, so a price outside the view's dates never shows (R1: the axis is on the dates in view)
      const e = Math.min(s.last, i + st - 1), k = st > 1 ? joined(b0, Math.max(i, Math.ceil(i0)), Math.min(e, Math.floor(i1))) : joined(b0, i, e); if (!k) continue;
      const [op, hh, ll, cl] = k, x = X((i + e) / 2); if (x + cw / 2 <= X(i0) || x - cw / 2 >= X(i1)) continue;   // wholly outside the view (clipped away)
      const upc = cl >= op, yt = Y(Math.max(op, cl)), bh = Math.max(1, Math.abs(Y(op) - Y(cl)));
      const yh = Y(hh), yl = Y(ll), w = `M${f(x)} ${f(yh)}V${f(yl)}`, bx = `M${f(x - cw / 2)} ${f(yt)}h${f(cw)}v${f(bh)}h${f(-cw)}z`;
      if (upc) { wu += w; bu += bx } else { wd += w; bd += bx }
      drawn.push([x - cw / 2, yh, x + cw / 2, yl]);
    }
    o += `<path d="${wu}" stroke="var(--up)" fill="none"/><path d="${bu}" fill="var(--up)"/><path d="${wd}" stroke="var(--down)" fill="none"/><path d="${bd}" fill="var(--down)"/>`;
    // the structure (points and their path, the pole) and the boundaries (the pattern's lines, dashed on to the breakout)
    const Ln = (x1: number, y1: number, x2: number, y2: number, c: string, w: number, da?: string) => `<line x1="${f(X(x1))}" y1="${f(Y(y1))}" x2="${f(X(x2))}" y2="${f(Y(y2))}" stroke="${c}" stroke-width="${w}"${da ? ` stroke-dasharray="${da}"` : ''}/>`;
    const end = g.xConf ?? s.last;
    // PS-R2: the pole runs from the start being dragged, else the start kept, else EDGE's
    const ownP = own(s), p0 = s.pole ? s.draft || ownP : null;
    let sS = '', sB = '';
    /* the boundary lines on the screen: a point's label stands clear of them (its text was struck by a breakout line close
       beyond its point; ERRORS M1336) */
    const bounds: Box[] = [];
    for (const l of g.lines) {
      if (l.role === 'pole') { sS += p0 ? Ln(p0.x, p0.p, l.xb, l.pb, dc, 1.6, '2 3') : Ln(l.xa, l.pa, l.xb, l.pb, dc, 1.6, '2 3'); continue }
      const dash = end > l.xb && (l.role === 'upper' || l.role === 'lower' || l.role === 'neckline'), xz = dash ? end : l.xb;
      sB += Ln(l.xa, l.pa, l.xb, l.pb, ink, l === up || l === lw ? 1.6 : 1.4); bounds.push([X(l.xa), Y(l.pa), X(xz), Y(lineAt(l, xz))]);
      if (dash) sB += Ln(l.xb, l.pb, end, lineAt(l, end), ink, 1.2, '4 3');
    }
    // a pole pattern's start is its handle (drawn last), never a point
    const pts = g.an.filter(a => (a.role !== 'pole_start' || (!s.pole && g.an.length < 3)));
    const firm = pts.filter(a => !a.prov), prov = pts.find(a => a.prov);
    if (firm.length > 1) sS += `<polyline points="${firm.map(a => f(X(a.x)) + ',' + f(Y(a.p))).join(' ')}" fill="none" stroke="${dc}" stroke-width="${up && lw ? 1.2 : 1.8}"${up && lw ? ' opacity=".75"' : ''}/>`;
    if (prov) { const q = pts[pts.indexOf(prov) - 1]; if (q) sS += Ln(q.x, q.p, prov.x, prov.p, dc, 1.6, '4 3') }
    /* C10: what is drawn as a mark or a label takes room; a badge placed later goes where it covers none of it */
    const occ: Box[] = []; s.over.clear();
    const plot: Box = [L, T, R, B];
    for (const a of pts) {
      const ax = X(a.x), ay = Y(a.p); occ.push([ax - 4, ay - 4, ax + 4, ay + 4]);
      sS += `<circle cx="${f(ax)}" cy="${f(ay)}" r="3.2" fill="${a.prov ? 'var(--surface)' : dc}" stroke="${dc}" stroke-width="1.4"${a.prov ? ' stroke-dasharray="2 1.5"' : ''}/>`;
      if (a.lab) { const below = a.kind === 'L', tx = a.lab + (a.prov ? '?' : ''), tw = tx.length * 6.6 + 2, ty = clearOf(bounds, ax - tw / 2, ax + tw / 2, ay + (below ? 14 : -8), below);
        occ.push([ax - tw / 2, ty - 10, ax + tw / 2, ty + 3]); sS += `<text class="ax lbl" x="${f(ax)}" y="${f(ty)}" text-anchor="middle">${esc(tx)}</text>` }
    }
    o += `<g class="ser" data-s="struct">${sS}</g><g class="ser" data-s="bound">${sB}</g>`;
    // the breakout bar's arrow, the outcome's mark
    const xc = g.xConf;
    if (xc != null && xc >= 0 && xc <= s.last && b0.l[xc] != null && b0.h[xc] != null) { const xb = X(xc), u = r.dir === 1, yb = Y((u ? b0.l[xc] : b0.h[xc]) as number) + (u ? 8 : -8);
      occ.push([xb - 5, Math.min(yb, yb + (u ? 7 : -7)) - 1, xb + 5, Math.max(yb, yb + (u ? 7 : -7)) + 1]);
      o += `<path d="M${f(xb)} ${f(yb)} l-4 ${u ? 7 : -7} h8z" fill="${u ? 'var(--up)' : 'var(--down)'}"/>` }
    if (g.xOut != null && r.stage === 'reached' && r.target != null) o += `<circle cx="${f(X(g.xOut))}" cy="${f(Y(r.target))}" r="4" fill="${dc}" stroke="var(--surface)" stroke-width="1.5"/>`;
    if (g.xOut != null && r.stage === 'failed' && r.invalidation != null) o += `<circle cx="${f(X(g.xOut))}" cy="${f(Y(r.invalidation))}" r="4" fill="var(--text-2)" stroke="var(--surface)" stroke-width="1.5"/>`;
    o += '</g>';
    // PS-R2: the handle's place, inside the plot (C10: no badge covers it)
    s.handle = null;
    const pole = s.pole, edgeX = pole ? s.place(pole.start.t, pole.start.price, kindOf(s)) : null;
    const hp = pole ? p0 || (edgeX == null ? null : { x: edgeX, p: pole.start.price }) : null;
    if (hp) { const hx = X(hp.x), hy = Y(hp.p); if (hx >= L - 2 && hx <= R + 2 && hy >= T - 2 && hy <= B + 2) { s.handle = [hx, hy]; occ.push([hx - 6, hy - 6, hx + 6, hy + 6]) } }
    // the levels: Target and Invalidation, a dashed line from the breakout (or the newest bar) to the right with its badge;
    // a level outside the view waits at the plot's edge with an arrow. PS-R2: the target of the person's pole, "Your target"
    const bw = (tx: string) => Math.round(tx.length * 6.2 + 14);
    const bdg = (x: number, cy: number, w: number, c: string, lab: string, extra = '', cls = 'bdg') => `<g class="${cls}"${extra}><rect x="${f(x)}" y="${f(cy - 9)}" width="${w}" height="18" rx="4"${c ? ` fill="${c}"` : ''}/><text x="${f(x + w / 2)}" y="${f(cy + 3.6)}" text-anchor="middle">${esc(lab)}</text></g>`;
    const lvl: [number, string, string, string][] = [], tg = target(s);
    if (tg.v != null) lvl.push([tg.v, (tg.mine ? 'Your target ' : g.xConf != null ? 'Target ' : 'Target if broken ') + fPrice(tg.v), dc, 'target']);
    if (r.invalidation != null) lvl.push([r.invalidation, 'Invalidation ' + fPrice(r.invalidation), 'var(--text-3)', 'inval']);
    const x0 = X(end);
    for (const [p, lab0, c, k] of lvl) {
      const y = Y(p), out = y < T || y > B, above = y < T, lab = out ? lab0 + (above ? ' ↑' : ' ↓') : lab0, w = bw(lab), x = R - 4 - w;
      // just above its line, else just below, else further away (every 20 px of the plot); one that fits nowhere is left out
      // (C10: its line stays and the line under the chart gives its value)
      const steps = Array.from({ length: Math.ceil((B - T) / 20) + 1 }, (_, n) => n);
      const tries = (out ? steps.map(n => (above ? T + 11 + 20 * n : B - 11 - 20 * n)) : [-12, 12, ...steps.slice(1).flatMap(n => [-12 - 20 * n, 12 + 20 * n])].map(d => y + d)).map(cy => [x, cy] as [number, number]);
      // clear of the candles first: by its line up to 72 px off, then at the level beside the pattern; one that waits at an
      // edge on that edge's first rows, at the right, then left of the pattern, then at the plot's left
      const lf = X(g.xStart) - w - 10, on = (xs: number[], n: number) => xs.flatMap(a => tries.slice(0, n).map(t => [a, t[1]] as [number, number]));
      const pref = out ? on([x, lf, L + 6], 3) : [...tries.slice(0, 8), ...on([lf], 2)];
      const at = placeKept(s, `${k}|${out ? (above ? 'up' : 'dn') : 'in'}`, pref, tries, w, 18, occ, plot, drawn);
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
        const tries = [[xs, top - 24], [xm, top - 24], [xs, top - 44], [xm, top - 44], [xs, bot + 26], [xm, bot + 26], [xs, bot + 46], [xs - w - 10, (top + bot) / 2], [L + 6, T + 12], [L + 6, B - 12]].map(([a, b]) => [cl(a), b] as [number, number]);
        const at = placeKept(s, 'name', tries, tries, w, 18, occ, plot, drawn);
        if (at) { occ.push([at[0], at[1] - 9, at[0] + w, at[1] + 9]); o += `<g class="ser" data-s="struct" data-badge="name">${bdg(at[0], at[1], w, '', nm, '', 'bdg ink')}</g>` }
      }
    }
    // PS-R2: the handle (a hollow dot, filled once the start is the person's; a ring under the pointer and while dragged) and,
    // while dragged, the chip "Pole start X · target A → B" under it (over it on a bearish pattern), inside the plot
    if (s.handle) {
      const [hx, hy] = s.handle, mine = !!(s.draft || ownP);
      o += `<g class="ph0${s.hoverH || s.draft ? ' on' : ''}"><title>Pole's start${mine ? ' (yours)' : ''}: drag it to set your target</title><circle class="ring" cx="${f(hx)}" cy="${f(hy)}" r="9" fill="none" stroke="${dc}" stroke-width="1" stroke-opacity=".45"/><circle cx="${f(hx)}" cy="${f(hy)}" r="5" fill="${mine ? dc : 'var(--surface)'}" stroke="${dc}" stroke-width="1.6"/><circle cx="${f(hx)}" cy="${f(hy)}" r="12" fill="transparent"/></g>`;
      if (s.draft) {
        const tx = `Pole start ${fPrice(s.draft.p)} · target ${fPrice(r.target)} → ${fPrice(tg.v)}`, tw = tx.length * 6.2 + 14, cx = Math.max(L + 4, Math.min(R - tw - 4, hx - tw / 2));
        let cy = r.dir === 1 ? hy + 24 : hy - 24; if (cy + 10 > B || cy - 10 < T) cy = r.dir === 1 ? hy - 24 : hy + 24;
        o += `<g class="chip" data-chip="pole"><rect x="${f(cx)}" y="${f(cy - 9)}" width="${f(tw)}" height="18" rx="4"/><text x="${f(cx + tw / 2)}" y="${f(cy + 3.6)}" text-anchor="middle">${esc(tx)}</text></g>`;
      }
    }
    /* PS-B2: the svg stays while its size does; a drawing writes its picture again in front of the hover layer (the svg's
       last child), which stays through the drawings made while the view moves and is made again once it rests */
    const label = `${r.ticker} ${pname(r)} on ${r.tf}${s.tf !== r.tf ? `, drawn on ${s.tf} candles` : ''}`;
    let svg = svgOf(), fresh = false;
    if (svg && pic && svg.getAttribute('width') === String(W) && svg.getAttribute('height') === String(H)) {
      const lay = svg.querySelector(':scope > g.axh');
      if (lay) { if (svg.firstChild && svg.firstChild !== lay) { pic.setStartBefore(svg.firstChild); pic.setEndBefore(lay); pic.deleteContents() } } else svg.textContent = '';
      svg.insertAdjacentHTML('afterbegin', o);
      if (svg.getAttribute('aria-label') !== label) svg.setAttribute('aria-label', label);
      svg.classList.toggle('spot', !!s.spot);
    } else {
      svg?.remove(); fresh = true;
      host.insertAdjacentHTML('afterbegin', `<svg width="${W}" height="${H}" viewBox="0 0 ${W} ${H}" role="img" aria-label="${esc(label)}" class="${s.spot ? 'spot' : ''}">${o}</svg>`);
      svg = svgOf() as SVGSVGElement;
    }
    svg.querySelectorAll<SVGGElement>('.ser').forEach(e => { const k = e.dataset.s || ''; e.classList.toggle('hid', s.hid.has(k)); e.classList.toggle('hot', s.spot === k) });
    if (fresh || !s.ax || !moving()) layer(s, svg); else s.axStale = true;
    mark('drawMs', (performance.now() - t0).toFixed(1));
    // the view as drawn, for the look check (each mark written when it changes)
    mark('view', [i0, i1, lo, hi].map(v => v.toFixed(3)).join(',')); mark('last', String(s.last)); mark('auto', s.yAuto ? '1' : '0');
    mark('tf', s.tf); mark('target', tg.v == null ? '' : String(tg.v)); mark('handle', s.handle ? s.handle.map(v => v.toFixed(1)).join(',') : '');
    /* the crosshair, its chips and the OHLC line: now, or once the view rests, in a frame of their own (the glide's last
       frame stays as light as the others; PS-B2) */
    if (s.axStale) atRest(host, () => requestAnimationFrame(() => rested(s))); else showHover();
  }

  /* ---------- the crosshair (C1), the held day (C6) and the OHLC line ---------- */
  const idxAt = (s: St, mx: number) => Math.round(s.z.x0 + (mx - s.P.L) / (s.P.R - s.P.L) * (s.z.x1 - s.z.x0));
  /** the bars drawn as the one candle at bar i (joinStep: bars under 1 px are drawn joined), those in view only, and where the candle
      stands, as paint draws it */
  const drawnAt = (s: St, i: number): [number, number, number] => {
    const st = i > s.last ? 1 : joinStep(s.z.x1 - s.z.x0, s.P.R - s.P.L); if (st < 2) return [i, i, i];
    const a = Math.floor(i / st) * st, e = Math.min(s.last, a + st - 1);
    return [Math.min(i, Math.max(a, Math.ceil(s.z.x0))), Math.max(i, Math.min(e, Math.floor(s.z.x1))), (a + e) / 2];
  };
  /** the readings: the date (and how many bars the candle joins), then O H L C; one line, or these two where the longest does not fit one (`two`) */
  const readings = (when: string, n: number, p: string[], c: string) => `<span class="ln"><span><b>${esc(when)}</b></span>${n > 1 ? `<span class="as1" title="At this zoom one drawn candle holds ${n} candles. Zoom in to see each one.">${n}<span class="unit"> candles</span> as one</span>` : ''}</span><span class="ln"><span>O <b>${p[0]}</b></span><span>H <b>${p[1]}</b></span><span>L <b>${p[2]}</b></span><span>C <b class="${c}">${p[3]}</b></span></span>`;
  /** the readings' height is that of the longest there can be, two dates and a count with them, so neither the pointer nor the zoom moves the chart (ERRORS M1570, shared/steady-line.ts) */
  // measured again where a phone's shorter count begins (pattern_scan.css `.unit`)
  let steadyFor: St | null = null, steadyFont = '', one: Laid | null = null, two: Laid | null = null, side = 0, steadyRoom = -1;
  function steady(s: St) {
    const row = E.ohlc.parentElement!, font = fontsNow() + (row.clientWidth <= 430), fresh = s !== steadyFor || font !== steadyFont;
    if (fresh) {
      steadyFor = s; steadyFont = font; let a = Infinity, z = -Infinity; for (let i = 0; i <= s.last; i++) { const h = s.bars.h[i], l = s.bars.l[i]; if (h != null && h > z) z = h; if (l != null && l < a) a = l }
      const day = widest(s.keys.slice(0, s.last + 1).map(keyLab), E.ohlc), p = [fPrice(a), fPrice(z)].sort((x, y) => y.length - x.length)[0], long = readings(`${day} – ${day}`, joinStep(2 * (s.last + 1), 200), [p, p, p, p], '');
      E.ohlc.classList.remove('two'); one = laid(E.ohlc, long); E.ohlc.classList.add('two'); two = laid(E.ohlc, long); side = parseFloat(getComputedStyle(row).paddingRight) || 0;
    }
    const room = row.clientWidth - side; if (!fresh && room === steadyRoom) return; steadyRoom = room;
    const fits = one!.w <= room + .5; E.ohlc.classList.toggle('two', !fits); const h = `${fits ? one!.h : heightAt(E.ohlc, two!, room)}px`; if (row.style.height !== h) row.style.height = h;
  }
  function ohlc(i: number | null) {
    const s = S; if (!s) { E.ohlc.innerHTML = ''; return }
    /* the candle under the pointer as it is drawn (C1): where it joins several bars, their first open, highest high, lowest low and
       last close, with both dates and their number (the check of 2026-12-23: one bar was read, unlike the candle on the chart) */
    const k = Math.max(0, Math.min(s.last, i ?? s.last)), [a, z] = i == null ? [k, k] : drawnAt(s, k), many = z > a, v = joined(s.bars, a, z);
    const [o, h, l, c] = v || [s.bars.o[k], s.bars.h[k], s.bars.l[k], s.bars.c[k]], ch = (c ?? 0) - (o ?? 0);
    const html = readings(keyLab(s.keys[a]) + (many ? ` – ${keyLab(s.keys[z])}` : ''), z - a + 1, [o, h, l, c].map(v => fPrice(v)), upDown(ch));
    if (E.ohlc.innerHTML !== html) E.ohlc.innerHTML = html;
  }
  function showHover() {
    const s = S; if (!s || !s.ax) return;
    let h = s.hover;
    if (!h && s.day != null && s.bars.c[s.day] != null) h = [s.X(s.day), s.Y(s.bars.c[s.day] as number)];
    if (!h || s.draft) { s.ax.hide(); ohlc(null); return }
    /* PS-B2: while the view moves the crosshair at the pointer stays as it is (its chips are read again once it rests); a held
       day's moves with its candle, so it waits hidden */
    if (moving()) { if (!s.hover) s.ax.hide(); return }   // from the gesture's first event on, before its first frame is drawn too
    if (s.axStale) { const sv = svgOf(); if (!sv) return; layer(s, sv) }
    const { L, R, T, B } = s.P, i = Math.max(0, idxAt(s, h[0])), [first, , at] = drawnAt(s, i), x = s.X(at), y = Math.max(T, Math.min(B, h[1])), p = s.yhi - (y - T) / (B - T) * (s.yhi - s.ylo);
    s.ax.show({ lines: [[x, T, x, B], [L, y, R, y]], chips: [{ ax: 'yl', x: L - 8, y: y + 3.5, a: 'end', t: fPrice(p) }, { ax: 'x', x, y: B + 17, a: 'middle', t: barLab(timeAt(s.keys, s.slots, first)) }] });
    ohlc(Math.min(i, s.last));
  }

  /* ---------- the view: default, limits, what the menu's reset gives back ---------- */
  const atDefault = () => { const s = S; if (!s) return true; const sx = s.H.x1 - s.H.x0, sy = s.H.y1 - s.H.y0;
    return !s.yAuto && near(s.z.x0, s.H.x0, sx) && near(s.z.x1, s.H.x1, sx) && near(s.z.y0, s.H.y0, sy) && near(s.z.y1, s.H.y1, sy) };
  /** PS-R4: the view back to its default (the menu's "Reset chart view", Alt+R, 0): the module's reset, gliding (C15) */
  function resetView() { closeMenu(); if (S) zoomReset(host) }

  /* the price axis follows the candles in view after a double-click on it; a drag on it (or a Ctrl box) takes the range drawn
     as its own and stops following. The module reads the window z for those gestures, so z takes the drawn range first. */
  let press: { x: number; y: number; zone: string; moved?: boolean } | null = null;
  const zoneAt = (e: MouseEvent) => { const s = S, sv = svgOf(); if (!s || !sv) return ''; const b = sv.getBoundingClientRect(), mx = e.clientX - b.left, my = e.clientY - b.top, { L, R, T, B } = s.P;
    if (mx >= L && mx <= R && my >= T && my <= B) return 'plot'; if (my >= T && my <= B && mx < L && mx >= L - 48) return 'y'; if (mx >= L && mx <= R && my > B && my <= B + 24) return 'x'; return '' };
  const syncY = () => { const s = S; if (s && s.yAuto) { s.z.y0 = s.ylo; s.z.y1 = s.yhi } };

  /* ---------- PS-R2: the handle's drag and PS-R4: the held press. These listeners come first (capture, registered before
     the module's): a press on the handle drags it and the plot does not move; a press held on a touch screen opens the
     menu; neither ends as a click (no day marked). ---------- */
  let pdrag: { id: number; x: number; y: number; moved: boolean } | null = null, swallow = false;
  let hold = 0, holdAt: { x: number; y: number } | null = null, held = false;
  const nearH = (e: MouseEvent) => { const s = S, sv = svgOf(); if (!s || !s.handle || !sv) return false; const b = sv.getBoundingClientRect(); return Math.hypot(e.clientX - b.left - s.handle[0], e.clientY - b.top - s.handle[1]) <= 12 };
  const holdOff = () => { clearTimeout(hold); holdAt = null };
  host.addEventListener('pointerdown', e => {
    swallow = false;
    if (!E.menu.hidden && !E.menu.contains(e.target as Node)) closeMenu();
    const s = S; if (!s) return;
    if (e.pointerType === 'touch' && zoneAt(e) === 'plot') {
      holdOff(); holdAt = { x: e.clientX, y: e.clientY }; const cx = e.clientX, cy = e.clientY;
      hold = window.setTimeout(() => { holdAt = null; held = true; endDrag(false); openMenu(cx, cy, false) }, HOLD_MS);
    }
    if (e.button === 0 && s.pole && nearH(e)) {
      e.stopImmediatePropagation(); e.preventDefault();
      pdrag = { id: e.pointerId, x: e.clientX, y: e.clientY, moved: false };
      try { host.setPointerCapture(e.pointerId) } catch { /* gone */ }
      host.classList.add('dragp'); s.hover = null; showHover();
    }
  }, true);
  host.addEventListener('pointermove', e => {
    if (holdAt && Math.hypot(e.clientX - holdAt.x, e.clientY - holdAt.y) > 8) holdOff();
    const s = S; if (!s) return;
    if (pdrag && s.pole) {
      e.stopImmediatePropagation();
      if (Math.abs(e.clientX - pdrag.x) + Math.abs(e.clientY - pdrag.y) > 2) pdrag.moved = true;
      const sv = svgOf(); if (!sv) return;
      const fx = s.z.x0 + (e.clientX - sv.getBoundingClientRect().left - s.P.L) / (s.P.R - s.P.L) * (s.z.x1 - s.z.x0);
      const j = poleNear(s.lo, s.hi, fx, s.pole.xTop, s.pole.top.price, s.row.dir);
      if (j != null && (!s.draft || s.draft.x !== j)) { s.draft = { x: j, p: polePrice(s.lo, s.hi, j, s.row.dir) }; paint() }
      return;
    }
    if (e.pointerType !== 'touch') { const h = !!s.pole && nearH(e); if (h !== s.hoverH) { s.hoverH = h; paint() } }
  }, true);
  // the module's crosshair follows mousemove: none while the handle is dragged
  host.addEventListener('mousemove', e => { if (pdrag) e.stopImmediatePropagation() }, true);
  function endDrag(commit: boolean) {
    const d = pdrag; if (!d) return; pdrag = null;
    try { host.releasePointerCapture(d.id) } catch { /* released */ }
    host.classList.remove('dragp'); swallow = true;
    const s = S; if (!s) return;
    const dr = s.draft; s.draft = null;
    if (commit && d.moved && dr) setOwn(s, dr.x);
    else if (commit && !d.moved) hooks.toast('Drag the pole\'s start along the candles to set your own target');
    paint();
  }
  host.addEventListener('pointerup', e => {
    holdOff();
    if (held) { held = false; swallow = true; e.stopImmediatePropagation(); return }
    if (pdrag) { e.stopImmediatePropagation(); endDrag(true) }
  }, true);
  host.addEventListener('pointercancel', () => { holdOff(); endDrag(false) }, true);
  host.addEventListener('click', e => { if (swallow) { swallow = false; e.stopImmediatePropagation(); e.preventDefault() } }, true);

  /** PS-R2: the pole's start set on candle i of the bars drawn; back on EDGE's own start, the person's is dropped */
  function setOwn(s: St, i: number) {
    const pole = s.pole; if (!pole) return;
    const r = s.row, p = polePrice(s.lo, s.hi, i, r.dir), edge = s.place(pole.start.t, pole.start.price, kindOf(s));
    const same = edge === i && Math.abs(p - pole.start.price) < 1e-9;
    kept.set(rowKey(r), same ? null : { t: s.keys[i], tf: s.tf, p, at: Math.round(Date.now() / 1000) });
    homes(s);
    hooks.toast(same ? `Back to EDGE's target ${fPrice(r.target)}` : `Your target ${fPrice(ownTarget(r, pole, p))} is kept for your account. Right-click the chart: Reset to EDGE target`);
  }
  /** "Reset to EDGE target": the person's start dropped, the view back to its default */
  function edgeTarget() {
    const s = S; if (!s || !s.pole) return;
    kept.set(rowKey(s.row), null); homes(s); paint();
    hooks.toast(`Back to EDGE's target ${fPrice(s.row.target)}`);
    zoomReset(host);
  }
  // the account's copy changed elsewhere (another device; a version conflict the shell settled with the account's value)
  kept.onChange(() => { const s = S; if (!s) return; homes(s); paint() });

  host.addEventListener('pointerdown', e => { if (e.button !== 0 || e.pointerType === 'touch') { press = null; return } const zn = zoneAt(e); syncY(); press = { x: e.clientX, y: e.clientY, zone: zn === 'plot' && (e.ctrlKey || e.metaKey) ? 'box' : zn } }, true);
  host.addEventListener('pointermove', e => { if (press && !press.moved && Math.hypot(e.clientX - press.x, e.clientY - press.y) >= 3) press.moved = true;
    const s = S; if (!s || !press || !s.yAuto) return; if ((press.zone === 'y' || press.zone === 'box') && Math.hypot(e.clientX - press.x, e.clientY - press.y) >= 3) { syncY(); s.yAuto = false; s.fy = null } }, true);
  /* PS-B2: a drag let go without a throw rests at once: the crosshair (a held day's) and its chips come back on the next
     frame; a throw's glide shows them when it ends (atRest) */
  host.addEventListener('pointerup', () => { const was = press?.moved; press = null; if (was) requestAnimationFrame(() => { if (S?.axStale) rested(S) }) }, true);
  host.addEventListener('dblclick', e => { const s = S; if (!s || zoneAt(e) !== 'y') return; s.yAuto = true; s.fy = [s.ylo, s.yhi]; s.fyAt = performance.now() });
  // C6: a click on a day marks it (again: clears it); a drag never counts as a click (the module stops it)
  host.addEventListener('click', e => { const s = S; if (!s || zoneAt(e) !== 'plot') return; const sv = svgOf() as SVGSVGElement, i = idxAt(s, e.clientX - sv.getBoundingClientRect().left);
    s.day = s.day === i || i < 0 || i > s.last ? null : i; paint() });
  // PS-R4: a right-click opens the chart's menu where it was pressed
  host.addEventListener('contextmenu', e => { if (!S) return; e.preventDefault(); holdOff(); openMenu(e.clientX, e.clientY, false) });
  // C12: the keys move and zoom as the gestures (← → a tenth of the view, + − at its middle, 0 the default view, Esc the day);
  // PS-R4: the ContextMenu key or Shift+F10 the menu; PS-R2: [ and ] the pole's start one candle
  host.addEventListener('keydown', e => {
    const s = S; if (!s || e.target !== host) return;
    if (e.key === 'ContextMenu' || (e.shiftKey && e.key === 'F10')) { e.preventDefault(); const b = host.getBoundingClientRect(); openMenu(b.left + b.width / 2 - 128, b.top + b.height / 3, true); return }
    if (e.ctrlKey || e.metaKey || e.altKey) return;
    if (e.key === 'Escape' && s.day != null) { s.day = null; paint(); return }
    if (e.key === '0') { e.preventDefault(); resetView(); return }
    if ((e.key === '[' || e.key === ']') && s.pole) {
      e.preventDefault();
      const cur = own(s)?.x ?? s.place(s.pole.start.t, s.pole.start.price, kindOf(s));
      const j = cur == null ? null : poleStep(s.lo, s.hi, cur, e.key === ']' ? 1 : -1, s.pole.xTop, s.pole.top.price, s.row.dir);
      if (j != null) { setOwn(s, j); paint() }
      return;
    }
    const sp = s.z.x1 - s.z.x0, m = (s.z.x0 + s.z.x1) / 2; let a: number, b: number;
    if (e.key === 'ArrowLeft') { a = s.z.x0 - sp / 10; b = s.z.x1 - sp / 10 } else if (e.key === 'ArrowRight') { a = s.z.x0 + sp / 10; b = s.z.x1 + sp / 10 }
    else if (e.key === '+' || e.key === '=') { const n = Math.max(8, sp / 1.3); a = m - n / 2; b = m + n / 2 } else if (e.key === '-' || e.key === '_') { const n = Math.min(s.F.x1 - s.F.x0, sp * 1.3); a = m - n / 2; b = m + n / 2 }
    else return;
    e.preventDefault();
    const cap = Math.max(s.F.x0, s.last - 3), w = b - a; a = Math.max(s.F.x0, Math.min(cap, a)); s.z.x0 = a; s.z.x1 = a + w; paint(); zoomSync(host);
  });
  // C13: drawn again at the box's new size
  if (typeof ResizeObserver !== 'undefined') new ResizeObserver(() => { if (S) { paint(); zoomSync(host) } }).observe(host);

  /* ---------- PS-R4: the chart's menu (the Terminal's, terminal/src/app/drawings.ts openCtx; fixed on the page, so the
     chart's own gestures never see its clicks) ---------- */
  const menu = E.menu;
  function openMenu(cx: number, cy: number, kb: boolean) {
    const s = S; if (!s) return;
    const has = !!(s.pole && kept.get(rowKey(s.row)));
    const item = (k: string, icon: string, lab: string, tail: string, off = false, title = '') => `<button class="dr-mi" type="button" role="menuitem" data-mi="${k}"${off ? ' disabled' : ''}${title ? ` title="${esc(title)}"` : ''}>${icon}<span>${esc(lab)}</span>${tail}</button>`;
    menu.innerHTML = item('view', ICON.reset, 'Reset chart view', '<kbd>Alt + R</kbd>')
      + (s.pole ? item('target', ICON.target, 'Reset to EDGE target', `<span class="v">${esc(fPrice(s.row.target))}</span>`, !has, has ? 'Back to the pole EDGE found' : 'Drag the pole\'s start to set your own target first') : '');
    menu.hidden = false;
    const b = host.getBoundingClientRect(), w = menu.offsetWidth, h = menu.offsetHeight;
    menu.style.left = (b.left + Math.max(4, Math.min(cx - b.left, b.width - w - 4))).toFixed(1) + 'px';
    menu.style.top = (b.top + Math.max(4, Math.min(cy - b.top, b.height - h - 4))).toFixed(1) + 'px';
    ((kb ? menu.querySelector('.dr-mi:not([disabled])') : menu) as HTMLElement | null)?.focus({ preventScroll: true });
  }
  function closeMenu() { if (!menu.hidden) menu.hidden = true }
  menu.addEventListener('click', e => {
    const it = (e.target as Element).closest('.dr-mi') as HTMLButtonElement | null; if (!it || it.disabled) return;
    closeMenu(); host.focus({ preventScroll: true });
    if (it.dataset.mi === 'view') resetView(); else if (it.dataset.mi === 'target') edgeTarget();
  });
  menu.addEventListener('keydown', e => {
    const its = [...menu.querySelectorAll<HTMLElement>('.dr-mi:not([disabled])')], i = its.indexOf(document.activeElement as HTMLElement);
    if (e.key === 'ArrowDown' || e.key === 'ArrowUp') { e.preventDefault(); const d = e.key === 'ArrowDown' ? 1 : -1; its[i < 0 ? (d > 0 ? 0 : its.length - 1) : (i + d + its.length) % its.length]?.focus() }
    else if (e.key === 'Home' || e.key === 'End') { e.preventDefault(); its[e.key === 'Home' ? 0 : its.length - 1]?.focus() }
    else if (e.key === 'Escape' || e.key === 'Tab') { e.preventDefault(); e.stopPropagation(); closeMenu(); host.focus({ preventScroll: true }) }
  });
  document.addEventListener('pointerdown', e => { if (!menu.hidden && !menu.contains(e.target as Node) && !host.contains(e.target as Node)) closeMenu() }, true);
  addEventListener('scroll', closeMenu, { passive: true }); addEventListener('resize', closeMenu); addEventListener('blur', closeMenu);

  function bind(s: St) {
    dateZoom(host as any, {
      view: () => (S === s ? { z: s.z, F: s.F } : null), svg: svgOf, plot: () => s.P, min: { x: 8 }, reset: '', resetControl: false,
      openRight: { last: s.last, keep: 3 },
      // a double-click on the dates gives the pattern's dates back; on the prices every candle in view (fitY)
      home: () => { const fit = fitY(s.lo, s.hi, s.z.x0, s.z.x1) || [s.H.y0, s.H.y1]; return { x0: s.H.x0, x1: s.H.x1, y0: fit[0], y1: fit[1] } },
      atDefault, toDefault: () => { s.yAuto = false; s.fy = null; return { ...s.H } }, byHand: () => { syncY(); s.yAuto = false; s.fy = null },
      paint: () => paint(), hover: (mx, my) => { s.hover = [mx, my]; showHover() }, leave: () => { s.hover = null; showHover() },
    });
    zoomSync(host);
  }

  /* ---------- the legend (shared/legend.ts) with its spotlight (C16), from the row ---------- */
  function legend(r: Row) {
    const chan = r.lines.some(l => l.role === 'upper') && r.lines.some(l => l.role === 'lower');
    const items = [{ key: 'struct', label: 'Structure', color: dcol(r.dir), on: true }, { key: 'bound', label: chan ? 'Boundaries' : 'Breakout line', color: 'var(--text)', on: true },
      ...(r.target != null ? [{ key: 'target', label: 'Target', color: dcol(r.dir), on: true, dash: true }] : []),
      ...(r.invalidation != null ? [{ key: 'inval', label: 'Invalidation', color: 'var(--text-3)', on: true, dash: true }] : [])];
    const hid = S && rowKey(S.row) === rowKey(r) ? S.hid : new Set<string>();
    items.forEach(i => (i.on = !hid.has(i.key)));
    E.lg.innerHTML = legendHtml(items, 'Chart series') + (r.anchors.some(a => a.provisional) ? '<span class="nt">○ = not confirmed yet</span>' : '');
    wireLegend(E.lg, (k, on) => { if (!S) return; if (on) S.hid.delete(k); else S.hid.add(k); S.spot = null; E.lg.classList.remove('spot'); paint() });
  }
  E.lg.addEventListener('mouseover', e => { const s = S, b = (e.target as Element).closest('.xlg-i') as HTMLElement | null; if (!s) return; const k = b && !s.hid.has(b.dataset.k || '') ? b.dataset.k || null : null;
    if (k === s.spot) return; s.spot = k; E.lg.classList.toggle('spot', !!k); E.lg.querySelectorAll<HTMLElement>('.xlg-i').forEach(x => x.classList.toggle('hot', x.dataset.k === k)); paint() });
  E.lg.addEventListener('mouseleave', () => { const s = S; if (!s || !s.spot) return; s.spot = null; E.lg.classList.remove('spot'); E.lg.querySelectorAll('.xlg-i').forEach(x => x.classList.remove('hot')); paint() });

  /* ---------- PS-R5: the Candles switch (the pattern's own timeframe marked with a dot) ---------- */
  function candles(r: Row, tf: Tf) {
    E.ctf.innerHTML = TFS.map(t => `<button type="button" data-ctf="${t.k}" class="${tf === t.k ? 'on' : ''}" aria-pressed="${tf === t.k}" title="${t.k === r.tf ? 'The pattern\'s own timeframe' : `Draw this ${r.tf} pattern on ${t.n} candles`}">${t.k === r.tf ? '<i class="own" aria-hidden="true"></i>' : ''}${t.n}</button>`).join('');
  }

  /* ---------- the lines the row describes: written when it is chosen, before its bars ---------- */
  /** the formation's dates (its first point after the pole or leg to its last; an open pause to its breakout, or to the
      newest bar `to` while it waits, CP209 (1)) and, once its own bars are read, its length */
  function dates(r: Row, n: number | null, to: string | null = null) {
    const own = shapeAnchors(r), pts = own.filter((a, i) => !(i === 0 && own.length > 1 && a.role === 'pole_start'));
    const a = pts[0]?.t ?? r.t_start, b = farPoint(r) ? pauseEnd(r) ?? to : pts[pts.length - 1]?.t ?? null;
    E.sub.textContent = !b && farPoint(r) && a ? `${n != null ? `${n} bars, ` : ''}since ${dayLab(parseKey(a).d)}` : a && b ? `${n != null ? `${n} bars, ` : ''}${dayLab(parseKey(a).d)} to ${dayLab(parseKey(b).d)}` : n != null ? `${n} bars` : '';
    headRowNow();
  }
  function texts(r: Row, tf: Tf) {
    const p = patOf(r.type, r.dir);
    E.title.innerHTML = `${logo(r.ticker, 20)}<span>${esc(r.ticker)}</span><span class="sep">·</span>${pglyph(p)}<span>${esc(pname(r))}</span><span class="sep">·</span><span>${esc(r.tf)}</span>`;
    dates(r, null);
    E.open.hidden = false; E.openT.innerHTML = `<span class="lo">Open ${esc(r.ticker)} in&nbsp;</span>Terminal`; E.open.title = `Open ${r.ticker} in Terminal`;
    headRowNow();
    legend(r); candles(r, tf); E.note.hidden = true; E.note.textContent = '';
    const C = r.close, lv: string[] = [`Stage ${stageTag(r)}`, `Breakout <b>${fPrice(r.breakout)}</b>`];
    if (r.target != null) lv.push(`Target <b>${fPrice(r.target)}</b> <span class="${upDown(r.to_target)}">${fPct(r.to_target)}</span>${r.t_confirmed ? '' : ' if broken'}`);
    if (r.invalidation != null) lv.push(`Invalidation <b>${fPrice(r.invalidation)}</b> <span class="${upDown(r.invalidation - C)}">${fPct((r.invalidation - C) / C)}</span>`);
    lv.push(`Height <b>${fPrice(r.height)}</b>`); if (r.rr != null) lv.push(`R/R geom. <b>${fTimes(r.rr)}</b>`);
    E.lv.innerHTML = lv.map(x => `<span>${x}</span>`).join('');
    const mk: string[] = [];
    if (r.textbook) mk.push(`<span><span class="tag tb">Textbook</span> meets the strict published standard of a ${esc(p.n.toLowerCase())}</span>`);
    if (r.lower_tf) mk.push(`<span><span class="tag ltf">Lower TF</span> ${lowerTfNote(r)}</span>`);
    else if (r.box_bars != null) mk.push(`<span>Box <b>${r.box_bars} bars</b></span>`);
    if (r.vol_ratio != null) mk.push(`<span>Volume in the ${/pennant/.test(r.type) ? 'pennant' : 'flag'} <b>${fTimes(r.vol_ratio, 2)}</b> the pole's</span>`);
    E.mk.innerHTML = mk.join('');
    // a box is known only once it breaks (chartpatterns sideways.ts): it was never seen forming (ERRORS M1104)
    const st: string[] = r.t_seen && (!r.t_confirmed || r.t_seen < r.t_confirmed) ? [`<span class="s seen"><b>Seen forming</b> ${esc(keyLab(r.t_seen))}</span>`] : [];
    st.push(r.t_complete ? `<span class="s"><b>Structure complete</b> ${esc(keyLab(r.t_complete))}</span>` : `<span class="s w">Structure complete · waiting for the last ${r.dir === -1 ? 'peak' : 'low'}</span>`);
    /* CP83: a closed pattern's last step says how it ended, when, and why in plain words (the worker's `end_reason`) */
    const e = endOf(r), why = r.end_reason ? ` · ${esc(r.end_reason)}` : '', when = esc(keyLab(r.t_outcome));
    if (r.t_confirmed) st.push(`<span class="s"><b>Breakout</b> ${esc(keyLab(r.t_confirmed))}</span>`);
    else if (e === null) st.push(`<span class="s w">Breakout · waiting for a close ${r.dir === 1 ? 'above' : 'below'} ${fPrice(r.breakout)}</span>`);
    if (e === 'no_breakout') st.push(`<span class="s"><b>Not broken out</b> ${when}${why}</span>`);
    else if (e === 'failed') st.push(`<span class="s"><b class="dn">Failed</b> ${when}${why}</span>`);
    else if (e === 'expired') st.push(`<span class="s"><b>Expired</b> ${when}${why}</span>`);
    else if (e === 'reached') st.push(`<span class="s"><b class="up">Target reached</b> ${when}</span>`);
    else if (r.stage === 'confirmed' && r.progress != null) st.push(`<span class="s w">Target · ${Math.round(r.progress * 100)}% of the way</span>`);
    E.steps.innerHTML = st.join('');
  }
  /** CP77: the title row breaks only between whole groups (headrow.ts) */
  function headRowNow() { headRow(E.title.parentElement as HTMLElement) }
  watchHeadRow(E.title.parentElement as HTMLElement);
  function clearTexts() {
    E.title.textContent = '—'; E.sub.textContent = ''; E.open.hidden = true; E.lg.innerHTML = ''; E.ctf.innerHTML = ''; E.note.hidden = true; E.note.textContent = '';
    E.lv.innerHTML = ''; E.mk.innerHTML = ''; E.steps.innerHTML = '';
  }
  /** the row's own lines, written once per row chosen (a row of a new screen is a new object: written again) */
  function choose(r: Row, tf: Tf) { if (chosen !== r) { chosen = r; texts(r, tf) } else candles(r, tf) }

  /* ---------- public ---------- */
  /** a message in the plot area (the bars loading or refused; no pattern). With `row`, that row's own lines are written
      (never a former row's); without, the card is emptied. */
  function message(text: string, row?: Row, tf?: Tf, again = false) {
    if (raf) { cancelAnimationFrame(raf); raf = 0 }
    endDrag(false); S = null; closeMenu(); host.querySelector(':scope > svg')?.remove();
    E.msg.hidden = false; E.msg.textContent = text; if (again) E.msg.insertAdjacentHTML('beforeend', '<button class="btn sm" type="button" data-again>Try again</button>'); E.ohlc.innerHTML = '';
    host.dataset.view = ''; host.dataset.tf = ''; host.dataset.handle = ''; host.dataset.target = '';
    if (!row) { chosen = null; clearTexts(); return }
    choose(row, tf ?? row.tf); E.note.hidden = true;
  }
  /** the row drawn on `bars` of timeframe `tf` (its own, or another's under the Candles switch, PS-R5); `ownBars` its own
      timeframe's (the formation's length in bars) */
  function show(r: Row, bars: Bars, tf: Tf = r.tf, ownBars: Bars = bars) {
    const keys = bars.t, n = keys.length;
    choose(r, tf);
    if (!n) { message(`No ${tf} bars of ${r.ticker} to draw.`, r, tf); return }
    const lo = bars.l, hi = bars.h, place = tfPlace(keys, lo, hi, r.tf, tf), geo = geoOf(r, keys, place);
    { const og = tf === r.tf ? geo : geoOf(r, ownBars.t, tfPlace(ownBars.t, ownBars.l, ownBars.h, r.tf, r.tf)); dates(r, ownBars.t.length ? Math.max(0, og.xArea - og.xForm) : null, ownBars.t[ownBars.t.length - 1] ?? null) }
    const pole0 = poleOf(r), xTop = pole0 ? place(pole0.top.t, pole0.top.price, pole0.top.kind) : null;
    const keep = S && rowKey(S.row) === rowKey(r) && S.tf === tf ? S : null;
    // CP241: a row drawn straight from held candles, without the loading message that used to clear the card before it
    if (!keep) { if (raf) { cancelAnimationFrame(raf); raf = 0 } endDrag(false); closeMenu() }
    // the same row on more candles before the ones drawn: the view and the marked day stay on their dates
    const by = keep ? keys.indexOf(keep.keys[0]) : -1, moved = (z: DWin): DWin => ({ ...z, x0: z.x0 + by, x1: z.x1 + by });
    E.msg.hidden = true;
    const s: St = { row: r, bars, tf, keys, slots: tf === '1D' ? [] : slotsOf(keys), lo, hi, geo, last: n - 1, place,
      pole: pole0 && xTop != null && xTop > 0 ? { ...pole0, xTop } : null,
      F: { x0: 0, x1: 1, y0: 0, y1: 1 }, H: { x0: 0, x1: 1, y0: 0, y1: 1 }, z: { x0: 0, x1: 1, y0: 0, y1: 1 },
      yAuto: keep ? keep.yAuto : false, fy: null, fyAt: 0, day: keep && by >= 0 && keep.day !== null ? keep.day + by : null, hover: null, hid: keep ? keep.hid : new Set(), spot: null,
      P: { L: 0, R: 0, T: 0, B: 0 }, X: i => i, Y: p => p, ylo: 0, yhi: 1, ax: null, axStale: false, slot: new Map(), over: new Set(), draft: null, hoverH: false, handle: null };
    homes(s); s.z = keep && by >= 0 ? moved(keep.z) : { ...s.H }; s.ylo = s.H.y0; s.yhi = s.H.y1;
    // PS-R5: candles of another timeframe say so, and where its bars stop short of the pattern's first point
    if (tf !== r.tf) {
      const off = geo.an.length > 0 && geo.an[0].x < 0, held = bars.held ?? n;
      E.note.textContent = `Drawn on ${tf} candles; the pattern was found on ${r.tf}.` + (off ? ` ${tf} bars reach back to ${keyLab(keys[0])} (the newest ${n.toLocaleString('en-US')}${held > n ? ` of the ${held.toLocaleString('en-US')}` : ''} the data holds): the points before that are off the chart.` : '');
      E.note.hidden = false;
    } else { E.note.hidden = true; E.note.textContent = '' }
    S = s; paint(); bind(s);
    // the pointer rests over the chart as more candles come: the new drawing is told where, or its crosshair and the handle's ring
    // would wait for the next move, and a crosshair would stay when the pointer leaves
    if (by >= 0 && over) { const at = { clientX: over[0], clientY: over[1] }; host.dispatchEvent(new PointerEvent('pointermove', { ...at, pointerType: 'mouse' })); host.dispatchEvent(new MouseEvent('mousemove', at)) }
  }
  /** CP241: more candles for the row drawn (its whole history after the ones kept since the scan), once no gesture is under way;
      nothing when another row or timeframe is drawn by then */
  function more(r: Row, bars: Bars, tf: Tf) {
    const same = () => !!S && rowKey(S.row) === rowKey(r) && S.tf === tf;
    if (same() && bars.t.length) atRest(host, () => { if (!same()) return; if (press) { setTimeout(() => more(r, bars, tf), 120); return } show(r, bars, tf) });
  }
  return { show, more, message, resetView, redraw: () => { if (S) paint() }, current: () => S?.row ?? null, state: () => S };
}
