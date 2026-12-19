/* EXEC-CHART-PATTERNS F4 (the user 2026-12-17, mockup v2 and "Gas both."): I68 "Chart Patterns" painted on the price chart
   (the drawing's `patterns`, the lab module's DRAWINGS.chart_patterns), for app/indicators.ts DrawingPrim: a translucent
   area, the pattern's lines and zigzag, its name and its points as labels placed where they cover no other label
   (CHART_INTERACTIONS C10), the target as a dotted measured move; the pointer on a pattern lifts it (the others fade, their
   labels hidden) with a card, a click keeps it marked until a second click or Esc (C6a).
   CP82 (the user 2026-12-18, after two reference pictures: "chart pattern masih kurang yang di terminal, tulisan target
   dll.. bandingkan dengan SS terlampir for every pattern"; mockup v1 verification/pattern_scan/mockup_i68_drawing_v1.html,
   "Pakai rekomendasi"): the lines 2 px, solid where the price drew them and dotted (round dots) where they are the
   breakout line or projected; the labels 26 px tall with 13 px semibold text in the family's colour; the name "Potential
   <Name>" (no arrow) above the pattern's first point, clear of the candles and lines under it and never above the chart's
   top; "Bottom 1", "Head" ... under a low and over a high; the target dotted from the breakout to its level, then 28 px to
   the right, ending in a "Target" label (no price: the card has it) with a tail; no invalidation and no breakout dot. An
   ended pattern stays as before: faded, its labels on hover only, its stage after its name, no target. Moved here from
   app/indicators.ts so that tests/calc/chart_patterns.test.ts can paint on a recording canvas.
   CP84 (1) (the user 2026-12-19: "A. Sumbu dilebarkan sampai target", with the Pattern Scan page's limit, "A — Pakai aturan
   A2"): the price axis takes the targets of the patterns in view, widening the candles' range by at most 1.3 times
   (cpAxis); a target beyond the plot keeps the axis and its label "Target ↑"
   ("Target ↓" for a bearish one) waits at the plot's top (bottom) edge at the target's x, its dotted line running to the edge.
   CP85 (the user 2026-12-19, (1) A "Pola ini saja: hanya gambarnya yang hilang dari chart. Sinyal dan alert tidak berubah"):
   a pattern hidden from the chart (`P.hidden`, the keys of app/cpHide.ts) is neither drawn nor found by the pointer; the
   name label of each pattern drawn is kept (`prim.names`) so its Hide button can sit at the label's end. */
import { cpAreaAlpha, cpMuted, CP_AREA_MUTED, CP_LINE_MUTED, CP_MUTED } from './cpArea';

/** CP82: every label of a pattern (its name, its points, its target) */
export const CP_LABEL = { h: 26, px: 13, padX: 10, r: 4, font: '600 13px Inter, system-ui, sans-serif' } as const;
/** CP82: the lines' width; a dotted line's dash (2 px with round caps: dots about 4 px long, 2 px apart, as the mockup's) */
export const CP_LINE_W = 2, CP_DOT = [2, 4];
/** CP82: the target's run to the right of the breakout bar, px; its label sits this far left of the run's end */
export const CP_TARGET_RUN = 28, CP_TARGET_INSET = 4;
/** CP84 (1): a far target's label at the plot's edge starts this far left of the target's x (the illustration's A2) */
export const CP_EDGE_INSET = 6;
/** CP82: a label's middle this far from its point (a point's label, the name over the highest price under it) */
export const CP_LABEL_GAP = 22;
export function cpRGBA(hex: string, a: number) { const n = parseInt(hex.slice(1), 16); return `rgba(${n >> 16 & 255},${n >> 8 & 255},${n & 255},${a})` }
/** a filled label at (x, y) (its top left corner) in `bg` with white text; `tail`, a point it points at with a small triangle
    from the nearer corner. Returns its box [x0, y0, x1, y1] */
export function cpBadge(c: CanvasRenderingContext2D, x: number, y: number, text: string, bg: string, tail?: [number, number]) {
  const { h, padX, r, font } = CP_LABEL;
  c.font = font; const w = Math.ceil(c.measureText(text).width) + 2 * padX;
  c.fillStyle = bg; c.beginPath(); c.moveTo(x + r, y); c.arcTo(x + w, y, x + w, y + h, r); c.arcTo(x + w, y + h, x, y + h, r); c.arcTo(x, y + h, x, y, r); c.arcTo(x, y, x + w, y, r); c.closePath(); c.fill();
  if(tail) { const [tx, ty] = tail, cx = tx < x + w / 2 ? x + 6 : x + w - 6, cy = ty < y ? y : y + h;
    c.beginPath(); c.moveTo(cx - 5, cy); c.lineTo(tx, ty); c.lineTo(cx + 5, cy); c.closePath(); c.fill() }
  c.fillStyle = '#ffffff'; c.textAlign = 'left'; c.textBaseline = 'middle'; c.fillText(text, x + padX, y + h / 2 + .5);
  return [x, y, x + w, y + h];
}
/** a label's width for `text` (the font set) */
const cpBadgeW = (c: CanvasRenderingContext2D, text: string) => { c.font = CP_LABEL.font; return Math.ceil(c.measureText(text).width) + 2 * CP_LABEL.padX };

/* EXEC-CHART-PATTERNS CP74 A (Show "Every pattern" by default, every pattern of the chart's history: 649 on 6,204 1h bars of
   the synthetic check, verification/terminal_api/terminal_look/i68_settings_check.mjs): a pattern wholly outside the view,
   its labels' room (CP_EDGE px) included, is not drawn nor hit-tested on a frame. Its bars' span is read once per drawing */
export const CP_EDGE = 320;
export const cpSpan = (pt: any): [number, number] => {
  if(pt._span) return pt._span;
  const is = [...pt.fill.map((q: number[]) => q[0]), ...pt.zig.map((q: number[]) => q[0]), ...pt.lines.flatMap((l: any) => [l.i0, l.i1]), ...pt.pts.map((q: any) => q.i),
    ...(pt.nameAt !== undefined ? [pt.nameAt] : []), ...(pt.breakout ? [pt.breakout.i] : []), ...(pt.target ? [pt.target.i, ...(pt.target.i1 !== undefined ? [pt.target.i1] : [])] : [])].filter(Number.isFinite);
  return pt._span = (is.length ? [Math.min(...is), Math.max(...is)] : [0, 0]) as [number, number];
};
/** the drawing's bar index (a fraction too: an apex, where a lead-in crosses the neckline) to x: the chart's
    logicalToCoordinate answers whole bars only (lightweight-charts 5.2 returns 0 for a fraction), so between two bars by
    their two coordinates */
export function cpX(ts: { logicalToCoordinate(i: number): number | null }, off: number) {
  return (i: number): number | null => {
    const f = Math.floor(i), a = ts.logicalToCoordinate(f + off);
    if(a === null || f === i) return a;
    const b = ts.logicalToCoordinate(f + 1 + off); return b === null ? null : a + (i - f) * (b - a);
  };
}
/** CP88 B (the user 2026-12-19: "Pakai opsi B"): the target a pattern draws. An active pattern draws its own; a selected one
    draws its own even when it ended (reached, failed, expired), and one that never broke out the target it would have had,
    worded "Target if broken"; a closed pattern not selected draws none (CP83). */
export function cpShownTarget(pt: any, sel: number | null | undefined): { t: { i: number; v0: number; v1: number; i1?: number }; word: string } | null {
  const chosen = sel !== null && sel !== undefined && sel === pt.g;
  if(pt.target && (!pt.closed || chosen)) return { t: pt.target, word: 'Target' };
  if(chosen && pt.ifTarget) return { t: pt.ifTarget, word: 'Target if broken' };
  return null;
}
export function cpPaint(prim: any, c: CanvasRenderingContext2D, w: number, h: number, layer: 'bg' | 'mid' | 'top') {
  const P = prim.d.patterns, ts = prim.chart.timeScale(), S = prim.series, X = cpX(ts, P.off), Y = (v: number): number | null => S.priceToCoordinate(P.conv(v));
  /* `prim.avoid`: the chart's notes over the plot (its top right, "1H history … · Data through …"), boxes no label takes
     where another place is free (C10's fixed names) */
  const focus = prim.sel ?? prim.hot, used: number[][] = layer === 'top' && Array.isArray(prim.avoid) ? [...prim.avoid] : [], hit = (q: number[]) => used.some(o => Math.min(q[2], o[2]) - Math.max(q[0], o[0]) > -3 && Math.min(q[3], o[3]) - Math.max(q[1], o[1]) > -3);
  const free = (q: number[]) => q[0] > 2 && q[2] < w - 4 && q[1] > 2 && q[3] < h - 2 && !hit(q);
  if(layer === 'top') { prim.hits = []; prim.names = new Map(); prim.edges = []; prim.targets = []; c.save() }
  /* the labels of an active pattern take their places first; a closed one's go where room is left */
  const order = layer === 'top' ? [...P.list].sort((x, y) => (x.closed ? 1 : 0) - (y.closed ? 1 : 0)) : P.list;
  for(const pt of order) {
    if(P.hidden && P.hidden.has(pt.key)) continue;      // CP85: hidden from the chart, its outputs and alerts untouched
    const sp = cpSpan(pt), sx0 = X(sp[0]), sx1 = X(sp[1]);
    if(sx0 !== null && sx1 !== null && (Math.max(sx0, sx1) < -CP_EDGE || Math.min(sx0, sx1) > w + CP_EDGE)) continue;
    /* a pattern selected by a click mutes the others (grey, faint, no labels, no target); a pattern under the pointer
       only fades them (CP80) */
    const muted = cpMuted(prim.sel, pt.g);
    const on = focus === null || focus === pt.g, a = muted ? CP_LINE_MUTED : on ? 1 : .22, quiet = pt.closed && pt.quietAll && focus !== pt.g, past = pt.closed && focus !== pt.g, col = muted ? CP_MUTED : pt.color;
    const xy = (q: number[]) => [X(q[0]), Y(q[1])] as [number, number], shaped = pt.fill.length > 0 || pt.zig.length > 0,
      poly = (pt.fill.length ? pt.fill : pt.zig.length ? pt.zig : pt.lines.flatMap((l: any) => [[l.i0, l.v0], [l.i1, l.v1]])).map(xy);   // a measured move has lines only (CP89)
    if(!poly.length || poly.some(q => q[0] === null || q[1] === null)) continue;
    if(layer === 'bg') { if(!P.on.area || !pt.fill.length) continue; c.fillStyle = cpRGBA(col, muted ? CP_AREA_MUTED : cpAreaAlpha(focus, pt.g, pt.closed, pt.quietAll)); c.beginPath(); poly.forEach((q, k) => k ? c.lineTo(q[0], q[1]) : c.moveTo(q[0], q[1])); c.closePath(); c.fill(); continue }
    if(layer === 'mid') {
      c.globalAlpha = muted ? a : a * (quiet ? .5 : past ? .8 : 1); c.strokeStyle = col; c.lineCap = 'round'; c.lineJoin = 'round';
      if(P.on.lines) {
        if(pt.zig.length > 1) { c.lineWidth = pt.zw ?? CP_LINE_W; c.setLineDash([]); c.beginPath(); pt.zig.forEach((q: number[], k: number) => { const [x, y] = xy(q); if(x === null || y === null) return; k ? c.lineTo(x, y) : c.moveTo(x, y) }); c.stroke() }
        for(const l of pt.lines) { const x0 = X(l.i0), x1 = X(l.i1), y0 = Y(l.v0), y1 = Y(l.v1); if(x0 === null || x1 === null || y0 === null || y1 === null) continue;
          c.setLineDash(l.dash ? CP_DOT : []); c.lineWidth = CP_LINE_W; c.beginPath(); c.moveTo(x0, y0); c.lineTo(x1, y1); c.stroke() }
      }
      const st = muted ? null : cpShownTarget(pt, prim.sel);
      if(P.on.levels && st) {
        const x = X(st.t.i), yb = Y(st.t.v0), yt = Y(st.t.v1);
        if(x !== null && yb !== null && yt !== null) { c.lineWidth = CP_LINE_W; c.setLineDash(CP_DOT); c.beginPath(); c.moveTo(x, yb);
          /* CP84 (1): a target beyond the plot: the dotted line runs to the edge, where its label waits (top layer) */
          const x1 = st.t.i1 !== undefined ? X(st.t.i1) : null;
          if(x1 !== null) {     // a measured move's leg (CP89): from the breakout to the target, to the edge when beyond it
            if(yt < 0 || yt > h) { const ey = yt < 0 ? 0 : h, f = (ey - yb) / (yt - yb); c.lineTo(x + f * (x1 - x), ey) } else c.lineTo(x1, yt);
          } else if(yt < 0 || yt > h) c.lineTo(x, yt < 0 ? 0 : h); else { c.lineTo(x, yt); c.lineTo(x + CP_TARGET_RUN, yt) }
          c.stroke() }
      }
      c.setLineDash([]); c.globalAlpha = 1; continue;
    }
    // top: the labels, placed where they cover no other label (CHART_INTERACTIONS C10)
    c.globalAlpha = a; const xs = poly.map(q => q[0]), ys = poly.map(q => q[1]), box = [Math.min(...xs), Math.min(...ys), Math.max(...xs), Math.max(...ys)];
    const segs: [number, number][][] = [pt.zig.map(xy), ...pt.lines.map((l: any) => [[X(l.i0), Y(l.v0)], [X(l.i1), Y(l.v1)]])].filter(z => z.every(q => q[0] !== null && q[1] !== null)) as [number, number][][];
    prim.hits.push({ g:pt.g, poly: shaped ? poly : [], zig:segs[0] ?? [], segs, box });   // lines only: found near them, not inside their hull
    if(quiet || !on) { c.globalAlpha = 1; continue }   // a faded pattern keeps its shape, not its labels
    const H = CP_LABEL.h, half = H / 2;
    /* CP90 (3): a label whose every place is taken (the legend at the top left, another label) slides right past what it
       would cover, at its first height; null where that place is taken too (then it keeps its first place, CP84 (2)) */
    const slide = (x0: number, y: number, bw: number) => {
      const block = used.filter(o => Math.min(y + H, o[3]) - Math.max(y, o[1]) > -3 && o[2] > x0 - 3 && o[0] < x0 + bw + 3);
      const xr = block.length ? Math.max(...block.map(o => o[2])) + 8 : null;
      return xr !== null && xr + bw < w - 4 && !hit([xr, y, xr + bw, y + H]) ? xr : null };
    /* a point's name first (it belongs to its point), then the pattern's name, which steps up when that place is taken */
    c.globalAlpha = a;
    if(P.on.points) for(const q of pt.pts) { const x = X(q.i), y = Y(q.v); if(x === null || y === null) continue; const bw = cpBadgeW(c, q.label);
      const dy = q.below ? [CP_LABEL_GAP - half, CP_LABEL_GAP - half + 30, CP_LABEL_GAP - half + 60] : [-CP_LABEL_GAP - half, -CP_LABEL_GAP - half - 30, -CP_LABEL_GAP - half - 60], dx = [-bw / 2, 6, -bw - 6];
      const tries = dy.flatMap(v => dx.map(u => [x + u, y + v])), sx = slide(tries[0][0], tries[0][1], bw);
      const at2 = tries.find(t2 => free([t2[0], t2[1], t2[0] + bw, t2[1] + H])) || (sx !== null ? [sx, tries[0][1]] : tries[0]);
      used.push(cpBadge(c, at2[0], at2[1], q.label, col)) }
    if(P.on.names) {
      c.globalAlpha = a * (past ? .85 : 1);
      /* above its first point, kept whole inside the plot: a pattern near an edge (or a long name with how it ended, CP83)
         slides in from the edge rather than being cut by it */
      const t = pt.name + (pt.suffix || ''), bw = cpBadgeW(c, t), xa = X(pt.nameAt), x0 = xa === null ? null : Math.max(2, Math.min(xa, w - 4 - bw));
      if(x0 !== null) {
        /* above the highest of what lies under the label: the candles, the pattern's points and its lines (CP82) */
        let top = Infinity; const x1 = x0 + bw, under = (y: number | null) => { if(y !== null && Number.isFinite(y)) top = Math.min(top, y) };
        const lg = (x: number) => { const t0 = ts.coordinateToLogical ? ts.coordinateToLogical(x) : null; return t0 === null || t0 === undefined ? null : Number(t0) };
        const j0 = lg(x0), j1 = lg(x1);
        if(P.high && j0 !== null && j1 !== null) for(let j = Math.max(0, Math.floor(j0)); j <= Math.min(P.high.length - 1, Math.ceil(j1)); j++) { const v = P.high[j]; if(typeof v === 'number' && Number.isFinite(v)) under(Y(v)) }
        for(const z of segs) for(let k = 0; k < z.length; k++) {
          const [ax, ay] = z[k]; if(ax >= x0 - 1 && ax <= x1 + 1) under(ay);
          if(k) { const [bx, by] = z[k - 1]; for(const xx of [x0, x1]) if(xx > Math.min(ax, bx) && xx < Math.max(ax, bx)) under(by + (ay - by) * (xx - bx) / (ax - bx)) }
        }
        const pref = Math.max(3, (Number.isFinite(top) ? top : Y(pt.info.breakout) ?? h / 2) - CP_LABEL_GAP - half);
        /* its place is above its first point, so only its height moves: up a step where a label is (wherever the point is, in
           view or just outside it) */
        const tries = [pref, pref - 30, pref - 60].filter(y => y >= 3);
        let nx = x0, at = tries.find(y => y + H < h - 2 && !hit([x0, y, x1, y + H]));
        if(at === undefined) { const y = tries[0] ?? pref, sx = slide(x0, y, bw); if(sx !== null) { nx = sx; at = y } else at = pref }   // CP90 (3)
        const nb = cpBadge(c, nx, at, t, col); used.push(nb); prim.names.set(pt.g, nb);
      }
    }
    const sw = cpShownTarget(pt, prim.sel);
    if(P.on.levels && sw) { const x0 = X(sw.t.i), yt = Y(sw.t.v1), yb0 = Y(sw.t.v0), x1 = sw.t.i1 !== undefined ? X(sw.t.i1) : null; if(x0 !== null && yt !== null) {
      const up = sw.t.v1 > sw.t.v0;
      /* a measured move's label at its leg's end, or where the leg leaves the plot (CP89) */
      const x = x1 === null || yb0 === null ? x0 : (yt < 0 || yt > h) ? x0 + ((yt < 0 ? 0 : h) - yb0) / (yt - yb0) * (x1 - x0) : x1;
      if(yt < 0 || yt > h) {
        /* CP84 (1), A2: beyond the plot (farther than the axis widens, or an axis the person set): "Target ↑" at the top
           edge (↓ at the bottom), its left CP_EDGE_INSET px before the target's x, a step in where a label is */
        if(x >= 0 && x <= w) { const t = sw.word + (up ? ' ↑' : ' ↓'), bw = cpBadgeW(c, t), ex = Math.max(2, Math.min(x - CP_EDGE_INSET, w - 4 - bw));
          const ys = up ? [4, 34, 64] : [h - 4 - H, h - 34 - H, h - 64 - H], ey = ys.find(y => !hit([ex, y, ex + bw, y + H])) ?? ys[0];
          const eb = cpBadge(c, ex, ey, t, col); used.push(eb); prim.edges.push([pt.g, eb]) }
      } else {
        const ex = x1 !== null ? x : x + CP_TARGET_RUN, bw = cpBadgeW(c, sw.word), tx = ex - CP_TARGET_INSET - bw;
        /* over its line (under it, bearish), kept whole inside the plot (a target near the edge of a short pane: the room above
           it is 8 % of the pane); on the other side of the line where that place is taken (a widened axis puts a target at
           the top, where the chart's notes are) */
        const fit = (y: number) => Math.max(2, Math.min(h - 2 - CP_LABEL.h, y)), ys = (up ? [yt - CP_LABEL.h - 5, yt + 5] : [yt + 5, yt - CP_LABEL.h - 5]).map(fit);
        const tb = cpBadge(c, tx, ys.find(y => !hit([tx, y, tx + bw, y + CP_LABEL.h])) ?? ys[0], sw.word, col, [ex, yt]); used.push(tb); prim.targets.push([pt.g, tb])
      } } }
    c.globalAlpha = 1;
  }
  if(layer === 'top') c.restore();
}
/* ---- CP84 (1): the price axis and the targets in view ----
   The Pattern Scan page's rule (pattern_scan/src/model.ts homeY, "A — Pakai aturan A2"): a target is taken when the range
   with it spans at most CP_AXIS_MAX times the candles'. Here the candles are those in view (lightweight-charts' auto-fit
   window, `from`..`to`), their lows and highs (their closes on a line or return chart: what the series fits), in the
   chart's unit (`P.conv`: a return chart reads returns); the targets those of the active patterns drawn with their target
   (the Style switch Target on), hidden ones left out, whose breakout bar is in view. Nearer targets first, so the most are
   taken within the limit. The range is the primitive's part of the series' auto-fit (app/indicators.ts DrawingPrim
   autoscaleInfo): lightweight-charts merges it with the candles' range inside the series' own fit, before the series'
   provider gives it its room (app/chart.ts withRoom: the candles keep their place over the volume band) and the shared
   smooth-nav glides it (C15). Only the auto-fitted axis reads it: a price axis the person stretched stays as they set it. */
export const CP_AXIS_MAX = 1.3;
/** `base` the candles' range in view, `range` with the targets taken (null: none taken), `taken` their patterns */
export interface CpAxis { base: [number, number]; range: [number, number] | null; taken: number[] }
export function cpAxis(P: any, from: number, to: number, sel: number | null = null): CpAxis | null {
  if(!P || !P.list) return null;
  const conv = P.conv || ((v: number) => v), lo: ArrayLike<any> | undefined = P.line ? P.close : P.low, hi: ArrayLike<any> | undefined = P.line ? P.close : P.high;
  if(!lo || !hi) return null;
  let a = Infinity, b = -Infinity;
  for(let j = Math.max(0, Math.ceil(from)); j <= Math.min(lo.length - 1, Math.floor(to)); j++) {
    for(const v of [lo[j], hi[j]]) if(typeof v === 'number' && Number.isFinite(v)) { const u = conv(v); if(Number.isFinite(u)) { if(u < a) a = u; if(u > b) b = u } }
  }
  if(!(b > a)) return null;
  const off = P.off | 0, want: { g: number; v: number }[] = [];
  /* the targets drawn: with a pattern selected only its own (the others are muted, CP87; CP88 B: its target even when it
     ended, or the one it would have had) */
  const chosen = sel !== null && sel !== undefined && P.list.some((pt: any) => pt.g === sel && !(P.hidden && P.hidden.has(pt.key)));
  if(P.on?.levels !== false) for(const pt of P.list) {
    if(chosen && pt.g !== sel) continue;
    const st = cpShownTarget(pt, chosen ? sel : null);
    if(!st || (P.hidden && P.hidden.has(pt.key))) continue;
    const ti = st.t.i + off; if(ti < from || ti > to) continue;
    const v = conv(st.t.v1); if(Number.isFinite(v)) want.push({ g: pt.g, v });
  }
  const out = (v: number) => Math.max(0, v - b, a - v), cap = CP_AXIS_MAX * (b - a) * (1 + 1e-9);
  want.sort((x, y) => out(x.v) - out(y.v));
  let a2 = a, b2 = b; const taken: number[] = [];
  for(const t of want) { const na = Math.min(a2, t.v), nb = Math.max(b2, t.v); if(nb - na <= cap) { a2 = na; b2 = nb; taken.push(t.g) } }
  return { base: [a, b], range: a2 < a || b2 > b ? [a2, b2] : null, taken };
}
/** the pattern under (x, y): inside its area, or within 6 px of its zigzag or one of its lines */
export function cpHit(prim: any, x: number, y: number): number | null {
  const inPoly = (poly: number[][], px: number, py: number) => { let o = false; for(let i = 0, j = poly.length - 1; i < poly.length; j = i++) { const [xi, yi] = poly[i], [xj, yj] = poly[j]; if((yi > py) !== (yj > py) && px < (xj - xi) * (py - yi) / (yj - yi) + xi) o = !o } return o };
  const nearSeg = (z: number[][], px: number, py: number) => z.some((q, k) => { if(!k) return false; const [x0, y0] = z[k - 1], [x1, y1] = q; const L2 = (x1 - x0) ** 2 + (y1 - y0) ** 2 || 1, t = Math.max(0, Math.min(1, ((px - x0) * (x1 - x0) + (py - y0) * (y1 - y0)) / L2)); return Math.hypot(px - x0 - t * (x1 - x0), py - y0 - t * (y1 - y0)) < 6 });
  const found = [...(prim.hits || [])].reverse().find(h => inPoly(h.poly, x, y) || (h.segs || [h.zig]).some((z: number[][]) => nearSeg(z, x, y))); return found ? found.g : null;
}
