/* EXEC-BROKER-INV-PANEL (user 2026-11-06: "tambahkan juga 2x domestic foreign map (terlampir)", "1B" own panel, "2A"
   English labels; design verification/terminal_api/top_broker_clarity/user_design/peta_asing_domestik.html): the Foreign ×
   Domestic map. x = the Top N groups' foreign net ÷ the period's total buy value, y = the same for domestic transactions,
   so x + y = the Bandar verdict's ratio (Top brokers). The verdict's ±6%/±10% lines are not drawn (user 2026-11-06); the
   verdict tag above the map carries them. Values are percent. */
import { FD_DP, FD_QUADRANTS, fdQuadrant, fdShown } from '../data/brokerAgg';
import { dateFormat } from '../data/intlCache';
import { winTicks, type AxLayer } from '../../../shared/chart-zoom';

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
export interface MapGeo { html: string; P: { L: number; R: number; T: number; B: number }; X: (v: number) => number; Y: (v: number) => number; z: MapWin }
const tickOf = (v: number) => `${v > 0 ? '+' : v < 0 ? '−' : ''}${+Math.abs(v).toFixed(2)}%`;
const isHome = (z: MapWin, lim: number) => Math.abs(z.x0 + lim) < 1e-9 && Math.abs(z.x1 - lim) < 1e-9 && Math.abs(z.y0 + lim) < 1e-9 && Math.abs(z.y1 - lim) < 1e-9;
function frame(S: number, L: number, T: number, z: MapWin, lim: number, id: string, cls: string, label: string) {
  const home = isHome(z, lim), X = (v: number) => L + (v - z.x0) / (z.x1 - z.x0) * S, Y = (v: number) => T + (1 - (v - z.y0) / (z.y1 - z.y0)) * S;
  const tx = home ? [-lim, -lim / 2, 0, lim / 2, lim] : winTicks(z.x0, z.x1, 4).out, ty = home ? [-lim, -lim / 2, 0, lim / 2, lim] : winTicks(z.y0, z.y1, 4).out;
  const W = L + S + 10, H = T + S + 30, cx = Math.max(L, Math.min(L + S, X(0))), cy = Math.max(T, Math.min(T + S, Y(0)));
  let g = `<svg class="${cls}" width="${W}" height="${H}" role="img" aria-label="${label}"><defs><clipPath id="${id}"><rect x="${L}" y="${T}" width="${S}" height="${S}" rx="6"/></clipPath></defs>`;
  g += `<g clip-path="url(#${id})"><rect x="${L}" y="${T}" width="${S}" height="${S}" fill="var(--surface)"/>`
    + `<rect x="${cx}" y="${T}" width="${L + S - cx}" height="${cy - T}" fill="rgba(8,153,129,.08)"/><rect x="${L}" y="${cy}" width="${cx - L}" height="${T + S - cy}" fill="rgba(242,54,69,.07)"/>`;
  for (const v of tx) if (v !== 0) g += `<line x1="${X(v).toFixed(1)}" y1="${T}" x2="${X(v).toFixed(1)}" y2="${T + S}" stroke="var(--border)" stroke-dasharray="2 3"/>`;
  for (const v of ty) if (v !== 0) g += `<line x1="${L}" y1="${Y(v).toFixed(1)}" x2="${L + S}" y2="${Y(v).toFixed(1)}" stroke="var(--border)" stroke-dasharray="2 3"/>`;
  g += `<line x1="${X(0).toFixed(1)}" y1="${T}" x2="${X(0).toFixed(1)}" y2="${T + S}" stroke="var(--text-3)"/><line x1="${L}" y1="${Y(0).toFixed(1)}" x2="${L + S}" y2="${Y(0).toFixed(1)}" stroke="var(--text-3)"/>`;
  // the corner names fit inside their quadrant (half the map); the full name is the tag above the map
  g += `<text x="${L + S - 6}" y="${T + 12}" class="fdm-q" text-anchor="end">Both accumulate</text><text x="${L + 6}" y="${T + 12}" class="fdm-q">Domestic absorbs</text>`
    + `<text x="${L + S - 6}" y="${T + S - 6}" class="fdm-q" text-anchor="end">Foreign absorbs</text><text x="${L + 6}" y="${T + S - 6}" class="fdm-q">Both distribute</text>`;
  const tail = () => {
    let t = `</g><rect x="${L}" y="${T}" width="${S}" height="${S}" rx="6" fill="none" stroke="var(--border)"/>`;
    for (const v of ty) t += `<text x="${L - 4}" y="${(Y(v) + 3).toFixed(1)}" class="fdm-tk" text-anchor="end" data-ax="yl">${tickOf(v)}</text>`;
    for (const v of tx) t += `<text x="${X(v).toFixed(1)}" y="${T + S + 12}" class="fdm-tk" text-anchor="${home && v === -lim ? 'start' : home && v === lim ? 'end' : 'middle'}" data-ax="x">${tickOf(v)}</text>`;
    return t + `<text x="${L + S / 2}" y="${T + S + 26}" class="fdm-tk" text-anchor="middle">Foreign (% of total buy)</text></svg>`;
  };
  return { g, tail, X, Y, home, P:{ L, R:L + S, T, B:T + S } };
}
/** the panel's map: the periods' points (the current one larger) and the line through them */
export function mapPlot(pts: MapPoint[], lim: number, o: { S?: number; z?: MapWin; id?: string } = {}): MapGeo {
  const S = o.S ?? 236, z = o.z ?? { x0:-lim, x1:lim, y0:-lim, y1:lim }, L = 46, T = 20;
  const f = frame(S, L, T, z, lim, o.id || 'fdm-clip', o.S ? 'fdm-px' : 'fdm-svg', 'Foreign against domestic contribution to the verdict');
  const cl = (v: number, a: number, b: number) => f.home ? Math.max(a, Math.min(b, v)) : v, X = (v: number) => f.X(cl(v, z.x0, z.x1)), Y = (v: number) => f.Y(cl(v, z.y0, z.y1));
  const out = (v: number) => Math.abs(v) > lim;
  let g = f.g;
  const ok = pts.filter(p => !p.empty && Number.isFinite(p.x) && Number.isFinite(p.y));
  if (ok.length > 1) g += `<polyline points="${ok.map(p => `${X(p.x).toFixed(1)},${Y(p.y).toFixed(1)}`).join(' ')}" fill="none" stroke="var(--text-3)" stroke-width="1" opacity=".8"/>`;
  /* QA M4 (2026-11-06): the current (larger) dot is drawn first so a smaller dot near it stays on top; QA round 4 (L3): points
     at the same place put their labels one under the other; EXEC-RP-LOOK R7 (user 2026-11-07): no tooltip on a point, a
     screen reader still reads its period and figures */
  const placed: [number, number][] = [];
  for (const p of [...ok].sort((a, b) => Number(b.cur) - Number(a.cur))) {
    const cx = X(p.x), cy = Y(p.y), r = p.cur ? 6 : 4, hollow = f.home && (out(p.x) || out(p.y)), right = cx > L + S - 40;
    let ly = cy; while (placed.some(([x, y]) => Math.abs(x - cx) < 18 && Math.abs(y - ly) < 10)) ly += 11;
    placed.push([cx, ly]);
    g += `<g class="fdm-pt" role="img" aria-label="${esc(p.tip.replace('|', ': '))}">${p.cur ? `<circle cx="${cx.toFixed(1)}" cy="${cy.toFixed(1)}" r="11" fill="var(--text)" opacity=".12"/>` : ''}`
      + `<circle class="dot" cx="${cx.toFixed(1)}" cy="${cy.toFixed(1)}" r="${r}" fill="${hollow ? 'var(--surface)' : 'var(--text)'}" stroke="var(--text)" stroke-width="${hollow ? 1.2 : 0}"/>`
      + `<circle cx="${cx.toFixed(1)}" cy="${cy.toFixed(1)}" r="${r + 3}" fill="transparent"/></g>`
      + `<text x="${(cx + (right ? -9 : 9)).toFixed(1)}" y="${(ly + 3.5).toFixed(1)}" class="fdm-p${p.cur ? ' cur' : ''}" text-anchor="${right ? 'end' : 'start'}">${esc(p.label)}</text>`;
  }
  const html = g + f.tail();
  // QA M3: the axes are the investor types of the trades of the Top N brokers, as a share of the period's total buy value
  return { html:o.S ? `<span class="fdm-ytl">Domestic (% of total buy) ↑</span>${html}` : `<div class="fdm-wrap"><span class="fdm-ax fdm-y">Domestic (% of total buy)</span>${html}<span class="fdm-ax fdm-x">Foreign (% of total buy)</span></div>`, P:f.P, X, Y, z };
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
  const f = frame(S, L, Tp, z, lim, o.id || 'fdw-clip', o.S ? 'fdw-px' : 'fdw-svg', 'Foreign against domestic, one point per session');
  const cl = (v: number, a: number, b: number) => f.home ? Math.max(a, Math.min(b, v)) : v, sx = (v: number) => f.X(cl(v, z.x0, z.x1)), sy = (v: number) => f.Y(cl(v, z.y0, z.y1));
  let g = f.g;
  /* EXEC-QA5-FIX (QA F4): a session without buy value has no point and breaks the line; "now" names the last session only
     when it has a point, else the newest point carries its date */
  const ok = T.map((p, i) => ({ p, i })).filter(q => !q.p.empty);
  if (!ok.length) return { html:`<span class="fdm-ytl">Domestic (% of total buy) ↑</span>` + g + f.tail(), P:f.P, X:sx, Y:sy, z };
  let run: string[] = [];
  const flush = () => { if (run.length > 1) g += `<polyline fill="none" stroke="var(--text-3)" stroke-width="1" points="${run.join(' ')}"/>`; run = [] };
  T.forEach(p => { if (p.empty) flush(); else run.push(sx(p.x).toFixed(1) + ',' + sy(p.y).toFixed(1)) }); flush();
  const last = T.length - 1, out = (p: TrailPoint) => f.home && (Math.abs(p.x) > lim || Math.abs(p.y) > lim);
  T.forEach((p, i) => {
    if (p.empty) return;
    const op = i === hover ? 1 : .25 + .75 * i / Math.max(last, 1), r = i === last ? 7 : i === hover ? 6 : 3.5;
    // a point beyond the range sits on the edge, hollow (as the panel's map)
    g += `${i === hover ? `<circle cx="${sx(p.x).toFixed(1)}" cy="${sy(p.y).toFixed(1)}" r="11" fill="var(--text)" opacity=".12"/>` : ''}<circle class="fdw-pt${i === hover ? ' hl' : ''}" data-i="${i}" cx="${sx(p.x).toFixed(1)}" cy="${sy(p.y).toFixed(1)}" r="${r}" fill="${out(p) ? 'var(--surface)' : 'var(--text)'}" stroke="var(--text)" stroke-width="${out(p) ? 1.2 : 0}" opacity="${op.toFixed(2)}"/>`;
  });
  // UD188: a label goes to the first of eight places by its point that covers no other point and no label placed before
  // it, inside the plot (the newest point's "now" sat on the points around it); none clear: the place covering fewest
  const P = f.P, dots = ok.map(q => ({ i: q.i, x: sx(q.p.x), y: sy(q.p.y), r: q.i === last ? 7 : 3.5 })), qw = (t: string) => t.length * 5.6 + 2;
  // the four quadrant names in the corners (frame) count as labels placed
  const placed: { x: number; y: number; w: number; h: number }[] = [['Both accumulate', 1, 0], ['Domestic absorbs', 0, 0], ['Foreign absorbs', 1, 1], ['Both distribute', 0, 1]]
    .map(([t, r, b]) => ({ x: r ? P.R - 6 - qw(t as string) : P.L + 6, y: b ? P.B - 15 : P.T + 3, w: qw(t as string), h: 11 }));
  const SPOTS: [number, number, 'start' | 'end' | 'middle'][] = [[1, 0, 'start'], [-1, 0, 'end'], [0, -1, 'middle'], [0, 1, 'middle'], [1, -1, 'start'], [-1, -1, 'end'], [1, 1, 'start'], [-1, 1, 'end']];
  const fr = ok[0], l = ok[ok.length - 1], lab = (p: TrailPoint, i: number, t: string, c: string) => {
    const px = sx(p.x), py = sy(p.y), pr = i === last ? 7 : i === hover ? 6 : 3.5, w = t.length * 6.3 + 2, h = 11;
    let best: { b: typeof placed[0]; x: number; y: number; a: string; n: number } | null = null;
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
    return `<text x="${best.x.toFixed(1)}" y="${best.y.toFixed(1)}" class="${c}" text-anchor="${best.a}">${t}</text>`;
  };
  // the newest point first (it leads), then the first point's date unless it sits on the newest one (QA F4: "now" over
  // "20 Oct" at 0, 0), then the point under the pointer
  const near = Math.hypot(sx(fr.p.x) - sx(l.p.x), sy(fr.p.y) - sy(l.p.y)) < 16;
  g += lab(l.p, l.i, l.i === last ? 'now' : dayOf(l.p.d), 'fdw-l now');
  if (ok.length > 1 && !near) g += lab(fr.p, fr.i, dayOf(fr.p.d), 'fdw-l');
  if (hover >= 0 && hover !== l.i && !T[hover]?.empty && (hover !== fr.i || near)) g += lab(T[hover], hover, dayOf(T[hover].d), 'fdw-l hl');
  return { html:`<span class="fdm-ytl">Domestic (% of total buy) ↑</span>` + g + f.tail(), P:f.P, X:sx, Y:sy, z };
}
export { dayOf as trailDay };

/** the map's crosshair (CHART_INTERACTIONS.md): on a point (within 12 px) the lines and the axis chips read that point, else
    the values under the pointer; no tooltip (EXEC-RP-LOOK R7) */
/** the crosshair at a point (hover), or with `sel` the selected point's mark (CHART_INTERACTIONS.md C6a opsi 2, the standard
    since the user 2026-12-13 "1A"): a dashed line from each axis stopping at the point, its values held on both axes */
export function fdCross(g: MapGeo, ax: AxLayer, pts: { x: number; y: number; empty?: boolean }[], mx: number, my: number, sel = false): boolean {
  let best: { x: number; y: number } | null = null, bd = 12;
  for (const p of pts) { if (p.empty || !Number.isFinite(p.x) || !Number.isFinite(p.y)) continue; const d = Math.hypot(g.X(p.x) - mx, g.Y(p.y) - my); if (d < bd) { bd = d; best = p } }
  const z = g.z, P = g.P, x = best ? best.x : z.x0 + (mx - P.L) / (P.R - P.L) * (z.x1 - z.x0), y = best ? best.y : z.y1 - (my - P.T) / (P.B - P.T) * (z.y1 - z.y0);
  const px = best ? g.X(best.x) : mx, py = best ? g.Y(best.y) : my;
  ax.show({ lines:sel ? [[P.L, py, px, py], [px, py, px, P.B]] : [[px, P.T, px, P.B], [P.L, py, P.R, py]], chips:[{ ax:'yl', x:P.L - 4, y:py + 3, a:'end', t:fdPct(y) }, { ax:'x', x:px, y:P.B + 12, a:'middle', t:fdPct(x) }] });
  return !!best;
}
