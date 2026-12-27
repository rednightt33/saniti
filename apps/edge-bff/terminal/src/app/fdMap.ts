/* EXEC-BROKER-INV-PANEL (user 2026-11-06: "tambahkan juga 2x domestic foreign map (terlampir)", "1B" own panel, "2A"
   English labels; design verification/terminal_api/top_broker_clarity/user_design/peta_asing_domestik.html): the Foreign ×
   Domestic map. x = the Top N groups' foreign net ÷ the period's total buy value, y = the same for domestic transactions,
   so x + y = the Bandar verdict's ratio (Top brokers). The verdict's ±6%/±10% lines are not drawn (user 2026-11-06); the
   verdict tag above the map carries them. Values are percent. */
import { FD_DP, FD_QUADRANTS, fdQuadrant, fdShown } from '../data/brokerAgg';
import { dateFormat } from '../data/intlCache';
import { winTicks, type AxLayer } from '../../../shared/chart-zoom';
import type { Ink } from '../../../shared/smooth-scatter';

export interface MapPoint { label: string; x: number; y: number; r: number; cur: boolean; tip: string; empty?: boolean }

/** the axis half-range: the largest |value| (at least `min`) with 15% room, rounded up to 5 (10 above 40) */
export const mapLimit = (vals: number[], min = 12) => {
  const m = Math.max(min, ...vals.filter(Number.isFinite).map(Math.abs)) * 1.15, st = m > 40 ? 10 : 5;
  return Math.ceil(m / st) * st;
};

const esc = (s: string) => s.replace(/[&<>"]/g, c => ({ '&':'&amp;', '<':'&lt;', '>':'&gt;', '"':'&quot;' } as Record<string, string>)[c]);
/** a shown figure (already rounded, fdShown) with its sign: never "−0.00%" */
export const fdPct = (v: number) => { const r = +v.toFixed(FD_DP); return `${r > 0 ? '+' : r < 0 ? '−' : ''}${Math.abs(r).toFixed(FD_DP)}%` };
const pct = fdPct;
/** green, red or neither from the figure as shown (QA F3: "0.00%" is never coloured) */
export const fdCls = (v: number) => { const r = +v.toFixed(FD_DP); return r > 0 ? 'up' : r < 0 ? 'down' : '' };

/** the map as SVG: quadrant shading and names, a light grid at half range, tick labels (−lim, −lim/2, 0, +lim/2, +lim),
    the points (current one larger) and a trail through them; axis titles say what the % is of */
export function mapSvg(pts: MapPoint[], lim: number): string { return mapPlot(pts, lim).html }

/* EXEC-UD188-PANELS (CHART_INTERACTIONS.md, the user 2026-12-10: the map zooms in the panel and in its window): the map drawn
   at its pixel size (S the plot's side) for a window z of the values (the default view is ±lim). At the default view a
   point beyond the range sits on the edge, hollow, as before; zoomed in, the plot clips what lies outside. The tick labels
   carry data-ax for the hover chips (shared/chart-zoom.ts axHover). Returns the svg and the plot's geometry. */
export interface MapWin { x0: number; x1: number; y0: number; y1: number }
/** `ink` (EXEC-SMOOTH-SCATTER, opsi B): the picture for the canvas of the zoomable map (the panel's and the window's), whose
    `html` then holds only the svg's targets (each point's name for a screen reader, the window's points for a click) */
export interface MapGeo { html: string; P: { L: number; R: number; T: number; B: number }; X: (v: number) => number; Y: (v: number) => number; z: MapWin; ink?: (k: Ink) => void; W?: number; H?: number }
const tickOf = (v: number) => `${v > 0 ? '+' : v < 0 ? '−' : ''}${+Math.abs(v).toFixed(2)}%`;
const isHome = (z: MapWin, lim: number) => Math.abs(z.x0 + lim) < 1e-9 && Math.abs(z.x1 - lim) < 1e-9 && Math.abs(z.y0 + lim) < 1e-9 && Math.abs(z.y1 - lim) < 1e-9;

/* EXEC-SMOOTH-SCATTER: the map is drawn once, through a pen: the svg pen writes the markup (mapSvg, trailSvg and their
   tests), the canvas pen draws on the zoomable map's canvas (shared/smooth-scatter.ts: the grid moves with the points, the
   numbers fade, the points grow a little as the view zooms in). The look of each class is the stylesheet's (terminal.css
   .fdm-q, .fdm-tk, .fdm-p, .fdw-l). */
type Al = 'start' | 'middle' | 'end';
interface Dot { fill: string; stroke?: string; sw?: number; op?: number; cls?: string; i?: number; aria?: string; halo?: boolean }
interface Pen {
  r(r: number): number;
  plot(fn: () => void): void;
  rect(x: number, y: number, w: number, h: number, fill: string): void;
  line(x1: number, y1: number, x2: number, y2: number, c: string, dash?: number[]): void;
  /** the grid (dashed, not at 0) and the tick labels of both axes */
  ticks(tx: number[], ty: number[], home: boolean, lim: number): void;
  poly(pts: [number, number][], c: string, op?: number): void;
  dot(x: number, y: number, r: number, d: Dot): void;
  text(t: string, x: number, y: number, cls: string, a?: Al): void;
}
const FONT: Record<string, [string, string]> = {
  'fdm-q': ['9.5px', 'var(--text-3)'], 'fdm-tk': ['10px', 'var(--text-3)'], 'fdm-p': ['500 10.5px', 'var(--text-2)'], 'fdm-p cur': ['700 10.5px', 'var(--text)'],
  'fdw-l': ['500 11px', 'var(--text)'], 'fdw-l now': ['700 11px', 'var(--text)'], 'fdw-l hl': ['600 10.5px', 'var(--text)'],
};
function svgPen(S: number, L: number, T: number, X: (v: number) => number, Y: (v: number) => number, id: string, out: string[]): Pen & { labels(): string } {
  let labels = '';
  return {
    labels: () => labels,
    r: r => r,
    plot(fn) { out.push(`<g clip-path="url(#${id})">`); fn(); out.push('</g>') },
    rect: (x, y, w, h, fill) => { out.push(`<rect x="${x}" y="${y}" width="${w}" height="${h}" fill="${fill}"/>`) },
    line: (x1, y1, x2, y2, c, dash) => { out.push(`<line x1="${x1.toFixed(1)}" y1="${y1.toFixed(1)}" x2="${x2.toFixed(1)}" y2="${y2.toFixed(1)}" stroke="${c}"${dash ? ` stroke-dasharray="${dash.join(' ')}"` : ''}/>`) },
    ticks(tx, ty, home, lim) {
      // the grid sits in the plot (pushed with the plot's group); the labels after it, outside the plot
      for (const v of tx) if (v !== 0) out.push(`<line x1="${X(v).toFixed(1)}" y1="${T}" x2="${X(v).toFixed(1)}" y2="${T + S}" stroke="var(--border)" stroke-dasharray="2 3"/>`);
      for (const v of ty) if (v !== 0) out.push(`<line x1="${L}" y1="${Y(v).toFixed(1)}" x2="${L + S}" y2="${Y(v).toFixed(1)}" stroke="var(--border)" stroke-dasharray="2 3"/>`);
      labels = ty.map(v => `<text x="${L - 4}" y="${(Y(v) + 3).toFixed(1)}" class="fdm-tk" text-anchor="end" data-ax="yl">${tickOf(v)}</text>`).join('')
        + tx.map(v => `<text x="${X(v).toFixed(1)}" y="${T + S + 12}" class="fdm-tk" text-anchor="${home && v === -lim ? 'start' : home && v === lim ? 'end' : 'middle'}" data-ax="x">${tickOf(v)}</text>`).join('');
    },
    poly: (pts, c, op) => { out.push(`<polyline points="${pts.map(p => `${p[0].toFixed(1)},${p[1].toFixed(1)}`).join(' ')}" fill="none" stroke="${c}" stroke-width="1"${op !== undefined ? ` opacity="${op}"` : ''}/>`) },
    dot(x, y, r, d) {
      const c = `<circle${d.cls ? ` class="${d.cls}"` : ''}${d.i !== undefined ? ` data-i="${d.i}"` : ''} cx="${x.toFixed(1)}" cy="${y.toFixed(1)}" r="${r}" fill="${d.fill}" stroke="${d.stroke ?? 'var(--text)'}" stroke-width="${d.sw ?? 0}"${d.op !== undefined && d.op < 1 ? ` opacity="${d.op.toFixed(2)}"` : ''}/>`;
      const halo = d.halo ? `<circle cx="${x.toFixed(1)}" cy="${y.toFixed(1)}" r="11" fill="var(--text)" opacity=".12"/>` : '';
      out.push(d.aria ? `<g class="fdm-pt" role="img" aria-label="${d.aria}">${halo}${c}<circle cx="${x.toFixed(1)}" cy="${y.toFixed(1)}" r="${r + 3}" fill="transparent"/></g>` : halo + c);
    },
    text: (t, x, y, cls, a = 'start') => { out.push(`<text x="${x.toFixed(1)}" y="${y.toFixed(1)}" class="${cls}"${a !== 'start' ? ` text-anchor="${a}"` : ''}>${t}</text>`) },
  };
}
/** the svg of a canvas map: a point named for a screen reader (the panel's). The window's points have no element here
    (ERRORS M1460): a transparent circle of 6 px per point, stacked in the sessions' order, took a click on the middle of
    an older point for the newer one beside it, while the hover named the older; a click is picked by fdNearest, as the hover */
function targetPen(out: string[]): Pen {
  const no = () => {};
  return {
    r: r => r, plot: fn => fn(), rect: no, line: no, ticks: no, poly: no, text: no,
    dot(x, y, r, d) {
      const at = `cx="${x.toFixed(1)}" cy="${y.toFixed(1)}"`;
      if (d.aria) out.push(`<g class="fdm-pt" role="img" aria-label="${d.aria}"><circle class="dot" ${at} r="${r + 3}" fill="transparent"/></g>`);
    },
  };
}
function inkPen(k: Ink, S: number, L: number, T: number): Pen & { labels(): void } {
  let labels = () => {};
  return {
    labels: () => labels(),
    r: r => k.r(r),
    plot(fn) { k.clip(fn, { L, R: L + S, T, B: T + S }, 6) },
    rect: (x, y, w, h, fill) => k.rect(x, y, w, h, { fill }),
    line: (x1, y1, x2, y2, c, dash) => k.line(x1, y1, x2, y2, { c, dash }),
    // the grid in the plot (its clip), the labels after it, outside the plot (draw() calls labels())
    ticks(tx, ty, home, lim) {
      const ox = { ticks: tx, fmt: tickOf, at: T + S + 12, grid: 'var(--border)', dash: [2, 3], noZero: true, font: '10px', align: (v: number) => (home && v === -lim ? 'start' : home && v === lim ? 'end' : 'middle') as Al };
      const oy = { ticks: ty, fmt: tickOf, at: L - 4, grid: 'var(--border)', dash: [2, 3], noZero: true, font: '10px', dy: 3 };
      k.axis('x', { ...ox, part: 'grid' }); k.axis('y', { ...oy, part: 'grid' });
      labels = () => { k.axis('x', { ...ox, part: 'labels' }); k.axis('y', { ...oy, part: 'labels' }) };
    },
    poly: (pts, c, op) => k.poly(pts, { c, op }),
    dot(x, y, r, d) {
      if (d.halo) k.dot(x, y, 11, { fill: 'var(--text)', op: 0.12 });
      k.dot(x, y, r, { fill: d.fill, op: d.op, stroke: d.sw ? d.stroke ?? 'var(--text)' : undefined, sw: d.sw, n: d.i !== undefined ? String(d.i) : undefined, tag: d.cls });
    },
    text: (t, x, y, cls, a = 'start') => { const f = FONT[cls] || FONT['fdm-tk']; k.text(t.replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&quot;/g, '"').replace(/&amp;/g, '&'), x, y, { a, font: f[0], c: f[1], tag: cls }) },
  };
}
/** the frame of both maps: the plot, its quadrant shading and names, the grid and the zero lines; `ticks` for the window */
function frame(pen: Pen, S: number, L: number, T: number, z: MapWin, lim: number, X: (v: number) => number, Y: (v: number) => number) {
  const home = isHome(z, lim), cx = Math.max(L, Math.min(L + S, X(0))), cy = Math.max(T, Math.min(T + S, Y(0)));
  const tx = home ? [-lim, -lim / 2, 0, lim / 2, lim] : winTicks(z.x0, z.x1, 4).out, ty = home ? [-lim, -lim / 2, 0, lim / 2, lim] : winTicks(z.y0, z.y1, 4).out;
  pen.rect(L, T, S, S, 'var(--surface)');
  pen.rect(cx, T, L + S - cx, cy - T, 'rgba(8,153,129,.08)'); pen.rect(L, cy, cx - L, T + S - cy, 'rgba(242,54,69,.07)');
  pen.ticks(tx, ty, home, lim);
  pen.line(X(0), T, X(0), T + S, 'var(--text-3)'); pen.line(L, Y(0), L + S, Y(0), 'var(--text-3)');
  // the corner names fit inside their quadrant (half the map); the full name is the tag above the map
  pen.text('Both accumulate', L + S - 6, T + 12, 'fdm-q', 'end'); pen.text('Domestic absorbs', L + 6, T + 12, 'fdm-q');
  pen.text('Foreign absorbs', L + S - 6, T + S - 6, 'fdm-q', 'end'); pen.text('Both distribute', L + 6, T + S - 6, 'fdm-q');
  return home;
}
/* EXEC-UD188-PANELS (CHART_INTERACTIONS.md, the user 2026-12-10: the map zooms in the panel and in its window): the map drawn
   at its pixel size (S the plot's side) for a window z of the values (the default view is ±lim). At the default view a
   point beyond the range sits on the edge, hollow, as before; zoomed in, the plot clips what lies outside. The tick labels
   carry data-ax for the hover chips (shared/chart-zoom.ts axHover). With `S` the picture is the canvas' (opsi B) and the svg
   keeps the targets; without it the svg is the whole map (mapSvg, trailSvg). */
function draw(S: number, L: number, T: number, z: MapWin, lim: number, id: string, cls: string, label: string, body: (pen: Pen, X: (v: number) => number, Y: (v: number) => number, home: boolean) => string, canvas: boolean): MapGeo {
  const X = (v: number) => L + (v - z.x0) / (z.x1 - z.x0) * S, Y = (v: number) => T + (1 - (v - z.y0) / (z.y1 - z.y0)) * S, W = L + S + 10, H = T + S + 30, P = { L, R: L + S, T, B: T + S };
  const open = `<svg class="${cls}" width="${W}" height="${H}" role="img" aria-label="${label}">`;
  if (canvas) {
    // the svg's targets (each point's name, the window's points), transparent, from the same body
    const tg: string[] = []; body(targetPen(tg), X, Y, isHome(z, lim)); const targets = tg.join('');
    const ink = (k: Ink) => {
      const pen = inkPen(k, S, L, T);
      pen.plot(() => { const home = frame(pen, S, L, T, z, lim, X, Y); body(pen, X, Y, home) });
      k.rect(L + 0.5, T + 0.5, S - 1, S - 1, { stroke: 'var(--border)', rx: 6 });
      pen.labels();
      pen.text('Foreign (% of total buy)', L + S / 2, T + S + 26, 'fdm-tk', 'middle');
    };
    return { html: open + targets + '</svg>', P, X, Y, z, ink, W, H };
  }
  const out: string[] = [], pen = svgPen(S, L, T, X, Y, id, out);
  out.push(open + `<defs><clipPath id="${id}"><rect x="${L}" y="${T}" width="${S}" height="${S}" rx="6"/></clipPath></defs>`);
  let tail = '';
  pen.plot(() => { const home = frame(pen, S, L, T, z, lim, X, Y); tail = body(pen, X, Y, home) });
  out.push(tail, `<rect x="${L}" y="${T}" width="${S}" height="${S}" rx="6" fill="none" stroke="var(--border)"/>`, pen.labels(), `<text x="${L + S / 2}" y="${T + S + 26}" class="fdm-tk" text-anchor="middle">Foreign (% of total buy)</text></svg>`);
  return { html: out.join(''), P, X, Y, z };
}
/** the panel's map: the periods' points (the current one larger) and the line through them */
export function mapPlot(pts: MapPoint[], lim: number, o: { S?: number; z?: MapWin; id?: string } = {}): MapGeo {
  const S = o.S ?? 236, z = o.z ?? { x0:-lim, x1:lim, y0:-lim, y1:lim }, L = 46, T = 20;
  const ok = pts.filter(p => !p.empty && Number.isFinite(p.x) && Number.isFinite(p.y)), out = (v: number) => Math.abs(v) > lim;
  const g = draw(S, L, T, z, lim, o.id || 'fdm-clip', o.S ? 'fdm-px' : 'fdm-svg', 'Foreign against domestic contribution to the verdict', (pen, fX, fY, home) => {
    const cl = (v: number, a: number, b: number) => home ? Math.max(a, Math.min(b, v)) : v, X = (v: number) => fX(cl(v, z.x0, z.x1)), Y = (v: number) => fY(cl(v, z.y0, z.y1));
    if (ok.length > 1) pen.poly(ok.map(p => [X(p.x), Y(p.y)] as [number, number]), 'var(--text-3)', 0.8);
    /* QA M4 (2026-11-06): the current (larger) dot is drawn first so a smaller dot near it stays on top; QA round 4 (L3): points
       at the same place put their labels one under the other; EXEC-RP-LOOK R7 (user 2026-11-07): no tooltip on a point, a
       screen reader still reads its period and figures */
    const placed: [number, number][] = [];
    for (const p of [...ok].sort((a, b) => Number(b.cur) - Number(a.cur))) {
      const cx = X(p.x), cy = Y(p.y), r = pen.r(p.cur ? 6 : 4), hollow = home && (out(p.x) || out(p.y)), right = cx > L + S - 40, e = r - (p.cur ? 6 : 4);
      let ly = cy; while (placed.some(([x, y]) => Math.abs(x - cx) < 18 && Math.abs(y - ly) < 10)) ly += 11;
      placed.push([cx, ly]);
      pen.dot(cx, cy, r, { fill: hollow ? 'var(--surface)' : 'var(--text)', stroke: 'var(--text)', sw: hollow ? 1.2 : 0, cls: 'dot', aria: esc(p.tip.replace('|', ': ')), halo: p.cur });
      pen.text(esc(p.label), cx + (right ? -9 - e : 9 + e), ly + 3.5, `fdm-p${p.cur ? ' cur' : ''}`, right ? 'end' : 'start');
    }
    return '';
  }, !!o.S);
  // QA M3: the axes are the investor types of the trades of the Top N brokers, as a share of the period's total buy value
  return { ...g, html:o.S ? `<span class="fdm-ytl">Domestic (% of total buy) ↑</span>${g.html}` : `<div class="fdm-wrap"><span class="fdm-ax fdm-y">Domestic (% of total buy)</span>${g.html}<span class="fdm-ax fdm-x">Foreign (% of total buy)</span></div>` };
}

/** the quadrant's name and its tag colour */
export const quadrantTag = (x: number, y: number, empty = false, n?: number) => {
  if (empty) return '<span class="tag neu">No buy value in this period</span>';     // reviewer 1: 0 is not "both accumulating"
  const q = fdQuadrant(x, y);
  // QA M3: the reading holds for the Top N brokers' trades, not the whole stock's foreign flow
  return `<span class="tag fdm-t${q}">${FD_QUADRANTS[q]}${n ? ` · Top ${n}` : ''}</span>`;
};

/** the equation under the map and one row per period */
export function mapReadout(cur0: MapPoint, all0: MapPoint[], open = true): string {
  /* EXEC-QA5-FIX (QA F1-F3): the figures as shown, two decimals, Foreign + Domestic = Verdict exactly, colour from them */
  const shown = (p: MapPoint): MapPoint => ({ ...p, ...fdShown(p.x, p.y, p.r) }), cur = shown(cur0), all = all0.map(shown), cls = fdCls;
  const row = (p: MapPoint) => p.empty ? `<div class="fdm-row${p.cur ? ' on' : ''}"><span>${esc(p.label)}</span><span>—</span><span>—</span><span>—</span><span></span></div>`
    : `<div class="fdm-row${p.cur ? ' on' : ''}"><span>${esc(p.label)}</span><span class="${cls(p.x)}">${pct(p.x)}</span><span class="${cls(p.y)}">${pct(p.y)}</span><span class="${cls(p.r)}">${pct(p.r)}</span><span class="fdm-dot fdm-t${fdQuadrant(p.x, p.y)}" title="${FD_QUADRANTS[fdQuadrant(p.x, p.y)]}"></span></div>`;
  /* EXEC-RP-LOOK R1 (user 2026-11-07: "cukup hilangkan "X" & "Y" dan" (Top N)""): plain Foreign and Domestic; R2 ("opsi untuk
     collapse dan expand"): the equation and the table fold under one button, which keeps the verdict when folded */
  return `<div class="fdm-read${open ? '' : ' folded'}"><button type="button" class="fdm-fold" aria-expanded="${open}" aria-controls="fdmDetail"><span class="fdm-ft">Foreign + Domestic = Verdict ${esc(cur.label)}</span><span class="fdm-fv ${cls(cur.r)}">${pct(cur.r)}</span><svg viewBox="0 0 12 12" width="12" height="12" aria-hidden="true"><path d="M3 4.5 6 7.5 9 4.5" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round"/></svg></button>`
    + `<div id="fdmDetail"${open ? '' : ' hidden'}><div class="fdm-eq"><div><span>Foreign</span><b class="${cls(cur.x)}">${pct(cur.x)}</b></div><i>+</i><div><span>Domestic</span><b class="${cls(cur.y)}">${pct(cur.y)}</b></div><i>=</i><div><span>Verdict ${esc(cur.label)}</span><b class="${cls(cur.r)}">${pct(cur.r)}</b></div></div>`
    + `<div class="fdm-tbl"><div class="fdm-row h"><span>Period</span><span>Foreign</span><span>Domestic</span><span>Verdict</span><span></span></div>${all.map(row).join('')}</div></div></div>`;
}

/* ---- EXEC-FD-WINDOW (user 2026-11-07: "Peta + jejak 20 sesi (opsi 2) dan ada toggle untuk switch it ke Tabel penggerak
   per sesi (opsi A)"; "pake seperti HTML terlampir", verification/terminal_api/fd_map_expand/aaaa.html): the window's
   map with one point per session, a line through them, older points fainter, the newest larger and named "now" ---- */
export interface TrailPoint { d: string; x: number; y: number; r: number; empty?: boolean; nf?: number; nd?: number; total?: number }   // nf, nd, total: Rupiah (A1)
const dayOf = (d: string) => dateFormat('en-GB', { day:'2-digit', month:'short', timeZone:'UTC' }).format(new Date(d + 'T00:00:00Z')).replace('Sept', 'Sep');

/** each session's change from the session before, in percentage points, on the figures as shown (fdShown), so
    Δ verdict = Δ foreign + Δ domestic on screen too; the driver is the side that moved more (Foreign on a tie), none when
    the verdict did not move. A session without buy value, or one after it, has no change (EXEC-QA5-FIX F4: a change is
    never taken across a skipped session). Newest first, as the table reads. */
export interface TrailDelta { i: number; d: string; r: number | null; dr: number | null; dx: number | null; dy: number | null; driver: 'fx' | 'dm' | null }
export const trailDeltas = (T: TrailPoint[]): TrailDelta[] => {
  const S = T.map(p => p.empty ? null : fdShown(p.x, p.y, p.r));
  return T.slice(1).map((p, k): TrailDelta => {
    const a = S[k], b = S[k + 1];
    if (!a || !b) return { i:k + 1, d:p.d, r:b ? b.r : null, dr:null, dx:null, dy:null, driver:null };
    const q = (v: number) => +v.toFixed(FD_DP) || 0, dx = q(b.x - a.x), dy = q(b.y - a.y), dr = q(b.r - a.r);
    return { i:k + 1, d:p.d, r:b.r, dr, dx, dy, driver:(dr === 0 ? null : Math.abs(dx) >= Math.abs(dy) ? 'fx' : 'dm') as TrailDelta['driver'] };
  }).reverse();
};

/** the trail map as SVG; `hover` is the index of a point to mark (a table row under the pointer), −1 for none */
export function trailSvg(T: TrailPoint[], lim: number, hover = -1): string { return trailPlot(T, lim, hover).html }
/** the trail map at its pixel size for a window z (EXEC-UD188-PANELS): one point per session, older ones fainter, the
    newest larger and named "now"; `hover` a point to mark (a table row under the pointer or the row clicked) */
export function trailPlot(T: TrailPoint[], lim: number, hover = -1, o: { S?: number; z?: MapWin; id?: string } = {}): MapGeo {
  const S = o.S ?? 270, z = o.z ?? { x0:-lim, x1:lim, y0:-lim, y1:lim }, L = 46, Tp = 20;
  /* EXEC-QA5-FIX (QA F4): a session without buy value has no point and breaks the line; "now" names the last session only
     when it has a point, else the newest point carries its date */
  const ok = T.map((p, i) => ({ p, i })).filter(q => !q.p.empty);
  const g = draw(S, L, Tp, z, lim, o.id || 'fdw-clip', o.S ? 'fdw-px' : 'fdw-svg', 'Foreign against domestic, one point per session', (pen, fX, fY, home) => {
    if (!ok.length) return '';
    const cl = (v: number, a: number, b: number) => home ? Math.max(a, Math.min(b, v)) : v, sx = (v: number) => fX(cl(v, z.x0, z.x1)), sy = (v: number) => fY(cl(v, z.y0, z.y1));
    let run: [number, number][] = [];
    const flush = () => { if (run.length > 1) pen.poly(run, 'var(--text-3)'); run = [] };
    T.forEach(p => { if (p.empty) flush(); else run.push([sx(p.x), sy(p.y)]) }); flush();
    const last = T.length - 1, out = (p: TrailPoint) => home && (Math.abs(p.x) > lim || Math.abs(p.y) > lim), rOf = (i: number) => pen.r(i === last ? 7 : i === hover ? 6 : 3.5);
    T.forEach((p, i) => {
      if (p.empty) return;
      // a point beyond the range sits on the edge, hollow (as the panel's map)
      pen.dot(sx(p.x), sy(p.y), rOf(i), { fill: out(p) ? 'var(--surface)' : 'var(--text)', stroke: 'var(--text)', sw: out(p) ? 1.2 : 0, op: i === hover ? 1 : .25 + .75 * i / Math.max(last, 1), cls: `fdw-pt${i === hover ? ' hl' : ''}`, i, halo: i === hover });
    });
    // UD188: a label goes to the first of eight places by its point that covers no other point and no label placed before
    // it, inside the plot (the newest point's "now" sat on the points around it); none clear: the place covering fewest
    const P = { L, R: L + S, T: Tp, B: Tp + S }, dots = ok.map(q => ({ i: q.i, x: sx(q.p.x), y: sy(q.p.y), r: rOf(q.i) })), qw = (t: string) => t.length * 5.6 + 2;
    // the four quadrant names in the corners (frame) count as labels placed
    const placed: { x: number; y: number; w: number; h: number }[] = [['Both accumulate', 1, 0], ['Domestic absorbs', 0, 0], ['Foreign absorbs', 1, 1], ['Both distribute', 0, 1]]
      .map(([t, r, b]) => ({ x: r ? P.R - 6 - qw(t as string) : P.L + 6, y: b ? P.B - 15 : P.T + 3, w: qw(t as string), h: 11 }));
    const SPOTS: [number, number, Al][] = [[1, 0, 'start'], [-1, 0, 'end'], [0, -1, 'middle'], [0, 1, 'middle'], [1, -1, 'start'], [-1, -1, 'end'], [1, 1, 'start'], [-1, 1, 'end']];
    const fr = ok[0], l = ok[ok.length - 1], lab = (p: TrailPoint, i: number, t: string, c: string) => {
      const px = sx(p.x), py = sy(p.y), pr = rOf(i), w = t.length * 6.3 + 2, h = 11;
      let best: { b: typeof placed[0]; x: number; y: number; a: Al; n: number } | null = null;
      for (const [ux, uy, a] of SPOTS) {
        const gx = ux * (pr + 4), gy = uy * (pr + 6), x = px + gx, base = py + gy + (uy === 0 ? 3.5 : uy < 0 ? 0 : 8);
        const bx = a === 'start' ? x : a === 'end' ? x - w : x - w / 2, b = { x: bx, y: base - 9, w, h };
        if (b.x < P.L + 1 || b.x + b.w > P.R - 1 || b.y < P.T + 1 || b.y + b.h > P.B - 1) continue;
        const n = dots.filter(d => d.i !== i && d.x + d.r > b.x && d.x - d.r < b.x + b.w && d.y + d.r > b.y && d.y - d.r < b.y + b.h).length
          + placed.filter(q => q.x < b.x + b.w && q.x + q.w > b.x && q.y < b.y + b.h && q.y + q.h > b.y).length * 4;
        if (!best || n < best.n) best = { b, x, y: base, a, n };
        if (!n) break;
      }
      if (!best) { const right = px > P.R - 44; best = { b: { x: px, y: py, w, h }, x: px + (right ? -pr - 4 : pr + 4), y: py + 3.5, a: right ? 'end' : 'start', n: 0 } }
      placed.push(best.b);
      pen.text(t, best.x, best.y, c, best.a);
    };
    // the newest point first (it leads), then the first point's date unless it sits on the newest one (QA F4: "now" over
    // "20 Oct" at 0, 0), then the point under the pointer
    const near = Math.hypot(sx(fr.p.x) - sx(l.p.x), sy(fr.p.y) - sy(l.p.y)) < 16;
    const day = trailDays(T);
    lab(l.p, l.i, l.i === last ? 'now' : day(l.p.d), 'fdw-l now');
    if (ok.length > 1 && !near) lab(fr.p, fr.i, day(fr.p.d), 'fdw-l');
    if (hover >= 0 && hover !== l.i && !T[hover]?.empty && (hover !== fr.i || near)) lab(T[hover], hover, day(T[hover].d), 'fdw-l hl');
    return '';
  }, !!o.S);
  return { ...g, html:`<span class="fdm-ytl">Domestic (% of total buy) ↑</span>` + g.html };
}
/** the trail's dates as its map and its table write them: "05 May", with the year when the trail crosses one ("05 May 23", as the
    Broker Inventory's axis: a stock back from a suspension has 2023 beside 2026, ERRORS M1474) */
export const trailDays = (T: readonly { d: string }[]) => T.length && T[0].d.slice(0, 4) !== T[T.length - 1].d.slice(0, 4) ? (d: string) => `${dayOf(d)} ${d.slice(2, 4)}` : dayOf;

/** the point a pointer at (mx, my) of the map's svg is on: the one whose middle is nearest, within `reach` px; where two
    are as near, the later one (it is drawn on top); -1 for none. The one rule of the map for what the pointer is on: the
    hover's chips and cursor (fdCross) and the window's click read it, so a click selects the point the hover names
    (ERRORS M1460: the click took the topmost of the points' transparent 6 px circles instead, the newer of two points
    closer than that, whatever the pointer was nearer to) */
export function fdNearest(g: Pick<MapGeo, 'X' | 'Y'>, pts: { x: number; y: number; empty?: boolean }[], mx: number, my: number, reach = 12): number {
  let best = -1, bd = reach;
  pts.forEach((p, i) => { if (p.empty || !Number.isFinite(p.x) || !Number.isFinite(p.y)) return; const d = Math.hypot(g.X(p.x) - mx, g.Y(p.y) - my); if (d < reach && d <= bd) { bd = d; best = i } });
  return best;
}
/** the map's crosshair (CHART_INTERACTIONS.md): on a point (within 12 px) the lines and the axis chips read that point, else
    the values under the pointer; no tooltip (EXEC-RP-LOOK R7) */
/** the crosshair at a point (hover), or with `sel` the selected point's mark (CHART_INTERACTIONS.md C6a opsi 2, the standard
    since the user 2026-12-13 "1A"): a dashed line from each axis stopping at the point, its values held on both axes */
export function fdCross(g: MapGeo, ax: AxLayer, pts: { x: number; y: number; empty?: boolean }[], mx: number, my: number, sel = false): boolean {
  const k = fdNearest(g, pts, mx, my), best = k >= 0 ? pts[k] : null;
  const z = g.z, P = g.P, x = best ? best.x : z.x0 + (mx - P.L) / (P.R - P.L) * (z.x1 - z.x0), y = best ? best.y : z.y1 - (my - P.T) / (P.B - P.T) * (z.y1 - z.y0);
  const px = best ? g.X(best.x) : mx, py = best ? g.Y(best.y) : my;
  ax.show({ lines:sel ? [[P.L, py, px, py], [px, py, px, P.B]] : [[px, P.T, px, P.B], [P.L, py, P.R, py]], chips:[{ ax:'yl', x:P.L - 4, y:py + 3, a:'end', t:fdPct(y) }, { ax:'x', x:px, y:P.B + 12, a:'middle', t:fdPct(x) }] });
  return !!best;
}
