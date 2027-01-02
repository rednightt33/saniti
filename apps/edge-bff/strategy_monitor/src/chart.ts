/* The chart of a setup or a trade: candles over one pane per condition that has a scale of its own, one date axis (CHART_INTERACTIONS C7). Every gesture is
   shared/chart-zoom.ts's (wheel, drag, throw, axis stretch, Ctrl box, glide: C1-C5, C15); the reset is Pattern Scan's (right-click, Alt+R, 0).
   Taken from the agreed mockup (verification/strategy_monitor/mockup/v4/chart.ts); the candles lie on a grid of 5 minutes, so an index is a time. */
import { atRest, axHover, dateZoom, reducedMotion, viewMoving, viewStop, winTicks, zoomReset, zoomShift, zoomSync, type AxLayer, type DWin } from '../../shared/chart-zoom.ts';
import { fontsNow, heightAt, laid, widest, type Laid } from '../../shared/steady-line.ts';
import { day, hhmm, stamp } from './model.ts';
import type { Nn } from './types.ts';
export const STEP = 300, WIB = 7 * 3600;
/** candles on the grid; `none[i]`: nobody traded there (drawn as nothing, its prices the last close) */
export interface Bars { t: number[]; o: number[]; h: number[]; l: number[]; c: number[]; none: Uint8Array }
export interface Level { k: string; v: number; lab: string; c: string; dash?: string; from?: number; /** its badge is a handle: dragged up and down, or pressed (UD1179) */ grip?: 'stop' | 'target'; /** what stands behind its price */ note?: string }
/** what a badge that is a handle tells: the price it was dragged to, that it was let go, and that it was pressed */
export interface Grip { move(k: 'stop' | 'target', v: number): void; end(): void; press(k: 'stop' | 'target'): void }
export interface Mark { i: number; n: string; pane: number; v: number; below?: boolean; text?: string; c?: string }
export interface Pane { k: string; n: string; /** its name in the legend and over the chart */ short: string; /** no number but the list's dot: does it hold now? */ dot?: boolean; name: string; at: (i: number) => Nn; /** dots: one per `every` grid steps, in the middle of its candle */ series: { t: 'line' | 'dots'; v: (i: number) => Nn; c: (i: number) => string; every?: number; w?: number }[]; ref?: { v: number; c: string; below: boolean }; fmt: (v: number) => string; now: string; /** the condition holds at this candle, by itself: the green of the strip at the pane's foot */ met?: (i: number) => boolean }
export interface View { id: string; /** the data moved on (a new candle): the view stays where the person left it */ step?: number; label: string; bars: Bars; now: number; dec: number; home: [number, number]; end?: number; from: number | null; to: number | null; levels: Level[]; lines: { k: string; c: string; v: (i: number) => Nn; dash?: string }[]; seg: { k: string; a: number; b: number; v: number; n: string }[]; marks: Mark[]; panes: Pane[]; zone: { e: number; x: number; p: number; sl: number; tp: number | null } | null }
/** a level in the page's ink, black or white with the theme */
export const INK = 'var(--text)';
const L0 = 56, R0 = 12, T0 = 8, B0 = 26, LEFT = -20, RIGHT = 400, LEAST = 10;   // how far the view may go: candles before the first, after the newest, and at least in view
const esc = (s: string) => s.replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c] as string);
export function makeChart(host: HTMLElement, ohlc: HTMLElement, menu: HTMLElement, price: (v: number, d: number) => string, grip: Grip | null = null) {
  /* a badge under the pointer, before the gestures of the chart: registered first, it takes the press for itself */
  let gr: { k: 'stop' | 'target'; y: number; dy: number; on: boolean; lock: [number, number] } | null = null, gripped = false; const gOf = (e: Event) => (e.target as Element).closest?.('g[data-grip]') as SVGGElement | null;
  const vAt = (y: number) => hi - (Math.max(G.T, Math.min(G.pb, y)) - G.T) / (G.pb - G.T) * (hi - lo);
  host.addEventListener('pointerdown', e => { gripped = false; const g = gOf(e); if (!g || !grip || !V || e.button) return; e.stopImmediatePropagation(); e.preventDefault(); const k = g.dataset.grip as 'stop' | 'target', l = V.levels.find(x => x.grip === k)!, y = e.clientY - host.getBoundingClientRect().top; gr = { k, y, dy: Math.max(G.T, Math.min(G.pb, Y(l.v))) - y, on: false, lock: [lo, hi] }; gripped = true; hov = null; ax?.hide(); host.setPointerCapture(e.pointerId) }, true);
  host.addEventListener('pointermove', e => { if (!gr) { const g = gOf(e), k = g?.dataset.grip ?? ''; if ((host.dataset.over ?? '') !== k) { if (k) host.dataset.over = k; else delete host.dataset.over } if (g) { hov = null; ax?.hide(); e.stopImmediatePropagation() } return } e.stopImmediatePropagation(); const y = e.clientY - host.getBoundingClientRect().top; if (!gr.on && Math.abs(y - gr.y) < 3) return; if (!gr.on) { gr.on = true; host.classList.add('gripping') } grip!.move(gr.k, vAt(y + gr.dy)) }, true);
  for (const n of ['pointerup', 'pointercancel'] as const) host.addEventListener(n, e => { if (!gr) return; e.stopImmediatePropagation(); const g = gr; gr = null; host.classList.remove('gripping'); if (host.hasPointerCapture(e.pointerId)) host.releasePointerCapture(e.pointerId); if (g.on) grip!.end(); else if (n === 'pointerup') grip!.press(g.k); paint() }, true);
  host.addEventListener('touchstart', e => { if (gOf(e) && grip) e.preventDefault() }, { capture: true, passive: false });       // the page does not scroll under a finger that drags a badge: `touch-action` says nothing to a part of an svg
  for (const n of ['click', 'dblclick'] as const) host.addEventListener(n, e => { if (gripped) { gripped = false; e.stopImmediatePropagation() } }, true);
  host.addEventListener('keydown', e => { const g = gOf(e), k = g?.dataset.grip as 'stop' | 'target' | undefined; if (!k || !grip || !V) return; if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); e.stopImmediatePropagation(); grip.press(k) } else if (e.key === 'ArrowUp' || e.key === 'ArrowDown') { e.preventDefault(); e.stopImmediatePropagation(); const l = V.levels.find(x => x.grip === k)!; grip.move(k, l.v * (1 + (e.key === 'ArrowUp' ? 1 : -1) * (e.shiftKey ? .005 : .0005))); grip.end(); host.querySelector<SVGGElement>(`[data-grip=${k}]`)?.focus() } }, true);
  let V: View | null = null, z: DWin = { x0: 0, x1: 1, y0: 0, y1: 1 }, tf = 1, hid = new Set<string>(), yAuto = true, fy: [number, number] | null = null, fyAt = 0, raf = 0, ax: AxLayer | null = null, stale = false, hov: [number, number] | null = null, held: number | null = null;
  let Lw = L0, G = { L: L0, R: 0, T: T0, B: 0, pb: 0 }, X = (i: number) => i, Y = (v: number) => v, lo = 0, hi = 1, pan: { p: Pane; t: number; b: number; lo: number; hi: number }[] = [];
  const svg = () => host.querySelector(':scope > svg') as SVGSVGElement | null, f = (v: number) => v.toFixed(1);
  /** where the handles stand in the card, for what opens beside them */ const spots: { stop?: { x: number; y: number }; target?: { x: number; y: number } } = {};
  const panes = () => V!.panes.filter(p => !hid.has(p.k));
  const SH = 9, strip = () => hid.has('met') ? 0 : SH + 7;                 // the strip's height, and its room at a pane's foot
  /** the prices of the candles in view; the levels too while they do not press the candles flat */
  function fit(x0: number, x1: number): [number, number] {
    if (gr) return gr.lock;                       // while a badge is dragged the prices stand still
    const b = V!.bars; let a = Infinity, q = -Infinity; for (let i = Math.max(0, Math.floor(x0)); i <= Math.min(V!.now, Math.ceil(x1)); i++) { a = Math.min(a, b.l[i]); q = Math.max(q, b.h[i]) }
    if (!Number.isFinite(a)) return [lo, hi]; const sp = q - a; let a2 = a, q2 = q; if (!hid.has('levels')) for (const l of V!.levels) { if (l.v < a && a - l.v < sp * 1.1) a2 = Math.min(a2, l.v); if (l.v > q && l.v - q < sp * 1.1) q2 = Math.max(q2, l.v) }
    const pad = (q2 - a2) * .09; return [a2 - pad, q2 + pad];
  }
  const full = () => (G.B - G.T) / Math.max(1, G.pb - G.T), ext = ([a, q]: [number, number]) => ({ y0: q - (q - a) * full(), y1: q });   // the price pane is the top of the plot: the module's value axis runs the whole height
  /** the candles keep their part however many conditions have a pane */
  function geometry() { const W = host.clientWidth, H = host.clientHeight, n = panes().length, room = H - T0 - B0, ph = Math.min(Math.max(58, Math.min(104, room * .19)) + strip(), n ? room * .62 / n : Infinity); G = { L: Lw, R: W - R0, T: T0, B: H - B0, pb: H - B0 - n * ph }; return { W, H, ph } }
  function paint() {
    if (!V || !host.clientWidth) return; reserve(); const { W, H, ph } = geometry(), { L, R, T, B, pb } = G, b = V.bars, now = V.now, t0 = performance.now(), dt = fyAt ? t0 - fyAt : 0; fyAt = t0;
    if (yAuto) { const to = fit(z.x0, z.x1); if (!fy || reducedMotion() || dt <= 0) fy = to; else { const a = 1 - Math.exp(-dt / 50); fy = [fy[0] + (to[0] - fy[0]) * a, fy[1] + (to[1] - fy[1]) * a]; if (Math.abs(fy[0] - to[0]) + Math.abs(fy[1] - to[1]) < (to[1] - to[0]) * 1e-3) fy = to; else if (!raf) raf = requestAnimationFrame(() => { raf = 0; if (!viewMoving(host)) paint() }) }
      [lo, hi] = fy } else { hi = z.y1; lo = z.y1 - (z.y1 - z.y0) / full() }
    X = i => L + (i - z.x0) / (z.x1 - z.x0) * (R - L); Y = v => T + (hi - v) / (hi - lo) * (pb - T);
    const per = (R - L) / (z.x1 - z.x0), i0 = Math.max(0, Math.floor(z.x0)), i1 = Math.min(now, Math.ceil(z.x1)); let o = '', p = '', stand = '';
    for (const v of winTicks(lo, hi, 5).out) if (v >= lo && v <= hi) { const y = Y(v); o += `<line class="grid" x1="${L}" x2="${R}" y1="${f(y)}" y2="${f(y)}"/>`; if (y > T + 6 && y < pb - 5 && Math.abs(y - Y(b.c[now])) > 14) o += `<text class="ax" data-ax="yl" x="${L - 8}" y="${f(y + 3.5)}" text-anchor="end">${price(v, V.dec)}</text>` }
    const steps = [900, 1800, 3600, 7200, 14400, 21600, 43200, 86400, 172800, 604800], st = steps.find(q => q / STEP * per >= 62) ?? 1209600, tAt = (i: number) => b.t[0] + i * STEP;
    for (let t = Math.ceil((tAt(z.x0) + WIB) / st) * st - WIB; t <= tAt(z.x1); t += st) { const x = X((t - b.t[0]) / STEP); if (x < L + 16 || x > R - 16) continue; const mid = (t + WIB) % 86400 === 0; o += `<text class="ax${mid ? ' axd' : ''}" data-ax="x" x="${f(x)}" y="${B + 17}" text-anchor="middle">${mid ? day(t) : hhmm(t)}</text>` }
    // the standby: a yellow ground through every pane (UD990, the user 2026-12-28: "fill kuning saja di background")
    if (V.from !== null && !hid.has('standby')) { const xa = Math.max(L, X(V.from)), xb = Math.min(R, X(V.to ?? z.x1)); if (xb > xa) { p += `<rect class="stb" x="${f(xa)}" y="${T}" width="${f(xb - xa)}" height="${f(B - T)}"/>`; const to = V.to, w = to !== null && to > now + 1 ? `Standby until ${hhmm(b.t[0] + to * STEP)}` : 'Standby'; if (to !== null && X(to) > L && X(to) < R) p += `<line class="ste" x1="${f(X(to))}" x2="${f(X(to))}" y1="${T}" y2="${B}"/>`; if (xb - xa > w.length * 6 + 12) stand = `<text class="stt" x="${f(xa + 6)}" y="${T + 14}">${w}</text>` } }
    if (held !== null) { const x = X(held), bw = Math.max(3, per); p += `<rect x="${f(x - bw / 2)}" y="${T}" width="${f(bw)}" height="${B - T}" fill="rgba(250,204,21,.3)"/>` }
    let c = '';
    if (V.zone && !hid.has('levels')) { const q = V.zone, xa = X(q.e - .5), xb = X(q.x), r = (a: number, d: number, k: string) => `<rect x="${f(xa)}" y="${f(Y(Math.max(a, d)))}" width="${f(Math.max(0, xb - xa))}" height="${f(Math.abs(Y(a) - Y(d)))}" fill="var(${k})" opacity=".1"/>`; c += r(q.p, q.sl, '--down') + (q.tp !== null ? r(q.p, q.tp, '--up') : '') }
    // candles: joined into the timeframe chosen, and further where one has under 1.6 px
    let k = tf; while (per * k < 1.6) k *= 2; const cw = Math.max(1, Math.min(11, per * k * .64)); let wu = '', wd = '', bu = '', bd = '';
    for (let i = i0; i <= i1;) { const id = Math.floor(b.t[i] / (STEP * k)); let e = i, h = b.h[i], l = b.l[i]; while (e + 1 <= now && Math.floor(b.t[e + 1] / (STEP * k)) === id) { e++; h = Math.max(h, b.h[e]); l = Math.min(l, b.l[e]) }
      let s = i; while (s > 0 && Math.floor(b.t[s - 1] / (STEP * k)) === id) { s--; h = Math.max(h, b.h[s]); l = Math.min(l, b.l[s]) }
      i = e + 1; if (b.none[s] && s === e) continue; const x = X((s + e) / 2), op = b.o[s], cl = b.c[e], w = `M${f(x)} ${f(Y(h))}V${f(Y(l))}`, q = `M${f(x - cw / 2)} ${f(Y(Math.max(op, cl)))}h${f(cw)}v${f(Math.max(1, Math.abs(Y(op) - Y(cl))))}h${f(-cw)}z`; if (cl >= op) { wu += w; bu += q } else { wd += w; bd += q } }
    c += `<path d="${wu}" stroke="var(--up)" fill="none"/><path d="${bu}" fill="var(--up)"/><path d="${wd}" stroke="var(--down)" fill="none"/><path d="${bd}" fill="var(--down)"/>`;
    const sk = Math.max(1, Math.floor(1.2 / per)), poly = (v: (i: number) => Nn, y: (v: number) => number, every = 1) => { let d = '', pen = false; for (let i = i0; i <= i1; i += every > 1 ? 1 : sk) { const q = v(i); if (q === null) { pen = false; continue } d += (pen ? 'L' : 'M') + f(X(i)) + ' ' + f(y(q)); pen = true } return d };
    for (const l of V.lines) if (!hid.has(l.k)) c += `<path d="${poly(l.v, Y)}" fill="none" stroke="${l.c}" stroke-width="1.4"${l.dash ? ` stroke-dasharray="${l.dash}"` : ''}/>`;
    const num = (x: number, y: number, n: string, cl = '--text') => `<g class="nb"><circle cx="${f(x)}" cy="${f(y)}" r="8" fill="var(${cl})"/><text x="${f(x)}" y="${f(y + 3.5)}" text-anchor="middle">${n}</text></g>`; let over = '';
    for (const s of V.seg) if (!hid.has(s.k)) { const y = Y(s.v); c += `<line x1="${f(X(s.a))}" x2="${f(X(s.b))}" y1="${f(y)}" y2="${f(y)}" stroke="var(--text)" stroke-width="1.3" stroke-dasharray="4 3"/>` }
    for (const m of V.marks.filter(q => q.pane < 0)) { const x = X(m.i), y = Y(m.v) + (m.below ? 18 : -18); if (x > L && x < R) { over += num(x, y, m.n, m.c); if (m.text) over += `<text class="mkt" x="${f(x + 12)}" y="${f(y + 3.5)}">${esc(m.text)}</text>` } }
    // the levels: a dashed line and a badge at the right; out of view it waits at the edge
    const bd2: { y: number; l: Level; out: number }[] = []; if (!hid.has('levels')) for (const l of V.levels) { const y = Y(l.v), out = y < T ? -1 : y > pb ? 1 : 0; if (!out) c += `<line x1="${f(l.from !== undefined ? Math.max(L, X(l.from)) : L)}" x2="${R}" y1="${f(y)}" y2="${f(y)}"${l.grip ? ` data-lv="${l.grip}"` : ''} stroke="${l.c}" stroke-width="1.2" stroke-dasharray="${l.dash ?? '5 4'}"/>`; bd2.push({ y: out < 0 ? T + 11 : out > 0 ? pb - 11 : y, l, out }) }
    bd2.sort((a, q) => a.out - q.out || a.y - q.y || q.l.v - a.l.v); /* one past the edge stands beyond every one in sight, however low the pane is */ for (let i = 1; i < bd2.length; i++) if (bd2[i].y - bd2[i - 1].y < 20) bd2[i].y = bd2[i - 1].y + 20; for (let i = bd2.length - 1; i >= 0; i--) { const m = i === bd2.length - 1 ? pb - 10 : bd2[i + 1].y - 20; if (bd2[i].y > m) bd2[i].y = m }
    { const y = Y(b.c[now]); if (y > T && y < pb) over += `<line x1="${L}" x2="${R}" y1="${f(y)}" y2="${f(y)}" stroke="var(--text-3)" stroke-dasharray="1 3"/><g class="bdg ink"><rect x="8" y="${f(y - 8)}" width="${L - 11}" height="16" rx="3"/><text x="${8 + (L - 11) / 2}" y="${f(y + 3.6)}" text-anchor="middle">${price(b.c[now], V.dec)}</text></g>` }
    for (const q of bd2) { const tx = `${q.l.lab} ${price(q.l.v, V.dec)}${q.l.note ? `, ${q.l.note}` : ''}${q.out < 0 ? ' ↑' : q.out > 0 ? ' ↓' : ''}`, g = q.l.grip, w = Math.round(tx.length * 6.1 + 14) + (g ? 13 : 0); if (g) spots[g] = { x: R - 2 - w, y: q.y }; over += `<g class="bdg${q.l.c === INK ? ' ink' : ''}${g ? ' grip' : ''}"${g ? ` data-grip="${g}" tabindex="0" role="button" aria-label="${esc(tx)}. Drag it, or press it to write a price"` : ''}>${g ? `<rect class="hit" x="${R - 8 - w}" y="${f(q.y - 14)}" width="${w + 14}" height="28"/>` : ''}<rect x="${R - 2 - w}" y="${f(q.y - 9)}" width="${w}" height="18" rx="4" ${q.l.c === INK ? '' : `fill="${q.l.c}"`}/>${g ? `<path class="gp" d="M${R + 7 - w} ${f(q.y - 1.5)}l3-3 3 3M${R + 7 - w} ${f(q.y + 1.5)}l3 3 3-3"/>` : ''}<text x="${R - 2 - w / 2 + (g ? 6.5 : 0)}" y="${f(q.y + 3.6)}" text-anchor="middle">${esc(tx)}</text></g>` }
    // the panes
    pan = []; let q = ''; panes().forEach((pn, n) => { const t = pb + n * ph, ft = t + ph, bt = ft - strip(); let a = Infinity, d = -Infinity; for (let i = i0; i <= i1; i += sk) for (const s of pn.series) { const v = s.v(i); if (v !== null) { a = Math.min(a, v); d = Math.max(d, v) } } if (pn.ref) { a = Math.min(a, pn.ref.v); d = Math.max(d, pn.ref.v) } if (!Number.isFinite(a)) { a = 0; d = 1 } const pad = (d - a) * .1 || 1, top = t + 20; a -= pad; d += pad; pan.push({ p: pn, t: top, b: bt, lo: a, hi: d }); const y = (v: number) => top + (d - v) / (d - a) * (bt - 4 - top);
      o += `<line class="axl" x1="${L}" x2="${R}" y1="${f(t)}" y2="${f(t)}"/>`; for (const v of winTicks(a, d, bt - top < 40 ? 1 : 2).out) if (y(v) > top + 2 && y(v) < bt - 8) o += `<line class="grid" x1="${L}" x2="${R}" y1="${f(y(v))}" y2="${f(y(v))}"/><text class="ax" data-ax="yl" x="${L - 8}" y="${f(y(v) + 3.5)}" text-anchor="end">${pn.fmt(v)}</text>`;
      if (pn.ref) q += `<rect x="${L}" y="${f(pn.ref.below ? y(pn.ref.v) : top)}" width="${R - L}" height="${f(Math.max(0, pn.ref.below ? bt - y(pn.ref.v) : y(pn.ref.v) - top))}" fill="var(--up)" opacity=".07"/><line x1="${L}" x2="${R}" y1="${f(y(pn.ref.v))}" y2="${f(y(pn.ref.v))}" stroke="${pn.ref.c}" stroke-width="1.2" stroke-dasharray="5 4"/>`;
      for (const s of pn.series) if (s.t === 'line') q += `<path d="${poly(s.v, y)}" fill="none" stroke="${s.c(0)}" stroke-width="${s.w ?? 1.5}"/>`; else { let last = -99; for (let i = i0; i <= i1; i++) { const e = s.every ?? 1; if ((b.t[i] / STEP) % e !== Math.floor(e / 2)) continue; const v = s.v(i), x = X(i); if (v === null || x - last < 2.2) continue; last = x; q += `<circle cx="${f(x)}" cy="${f(y(v))}" r="${Math.max(1.5, Math.min(3.2, per * 3))}" fill="${s.c(i)}"/>` } }
      for (const m of V!.marks.filter(e => e.pane === V!.panes.indexOf(pn))) { const x = X(m.i); if (x > L && x < R) q += num(x, Math.max(top + 6, y(m.v) - 14), m.n, m.c) }
      /* the user's choice of ten (2026-12-27, "Strip di bawah tiap indikator"): green where the condition holds, by itself */
      if (pn.met && strip()) { const y0 = ft - SH - 2, xe = Math.min(R, X(now + .5)); q += `<rect class="mtr" x="${L}" y="${f(y0)}" width="${f(Math.max(0, xe - L))}" height="${SH}" rx="2.5"/>`; let s = -1; for (let i = i0; i <= i1 + 1; i++) { const on = i <= i1 && pn.met(i); if (on && s < 0) s = i; if (!on && s >= 0) { const xa = Math.max(L, X(s - .5)), w = Math.max(2.5, Math.min(R, X(i - .5)) - xa); q += `<rect class="met" x="${f(xa)}" y="${f(y0)}" width="${f(w)}" height="${SH}" rx="${Math.min(2.5, w / 2)}"/>`; s = -1 } } }
      over += (pn.dot === undefined ? `<g class="nb"><circle cx="${L + 12}" cy="${f(t + 12)}" r="8" fill="var(--text)"/><text x="${L + 12}" y="${f(t + 15.5)}" text-anchor="middle">${pn.n}</text></g>` : `<circle class="pdt${pn.dot ? ' on' : ''}" cx="${L + 12}" cy="${f(t + 12)}" r="4.5"/>`) + `<text class="ptt" x="${L + 25}" y="${f(t + 16)}">${esc(pn.name)}<tspan dx="8" class="pv">${esc(pn.now)}</tspan></text>` });
    o += `<line class="axl" x1="${L}" x2="${L}" y1="${T}" y2="${B}"/><line class="axl" x1="${L}" x2="${R}" y1="${B}" y2="${B}"/>`;
    const html = `<defs><clipPath id="cp"><rect x="${L}" y="${T}" width="${R - L}" height="${B - T}"/></clipPath><clipPath id="cq"><rect x="${L}" y="${T}" width="${R - L}" height="${pb - T}"/></clipPath></defs>${o}<g clip-path="url(#cp)">${p}<g clip-path="url(#cq)">${c}</g>${q}</g>${stand}${over}`;
    let sv = svg(); const same = sv && sv.getAttribute('width') === String(W) && sv.getAttribute('height') === String(H);
    if (same && sv) { const lay = sv.querySelector(':scope > g.axh'); if (lay) { const rg = document.createRange(); if (sv.firstChild !== lay) { rg.setStartBefore(sv.firstChild!); rg.setEndBefore(lay); rg.deleteContents() } } else sv.textContent = ''; sv.insertAdjacentHTML('afterbegin', html); sv.setAttribute('aria-label', V.label) }
    else { sv?.remove(); host.insertAdjacentHTML('afterbegin', `<svg width="${W}" height="${H}" viewBox="0 0 ${W} ${H}" role="img" aria-label="${esc(V.label)}">${html}</svg>`); sv = svg()! }
    host.dataset.view = [z.x0, z.x1, lo, hi].map(v => v.toFixed(3)).join(','); host.dataset.ms = (performance.now() - t0).toFixed(1);
    if (viewMoving(host) && ax && same) { stale = true; atRest(host, () => requestAnimationFrame(() => { if (stale) layer() })) } else layer();
  }
  function layer() { const sv = svg(); if (!sv) return; stale = false; sv.querySelector(':scope > g.axh')?.remove(); ax = axHover(sv, [G.L, G.R]); hover() }
  const idx = (mx: number) => Math.round(z.x0 + (mx - G.L) / (G.R - G.L) * (z.x1 - z.x0));
  function line(i: number) { const b = V!.bars, k = Math.max(0, Math.min(V!.now, i)), id = Math.floor(b.t[k] / (STEP * tf)); let s = k, e = k; while (s > 0 && Math.floor(b.t[s - 1] / (STEP * tf)) === id) s--; while (e < V!.now && Math.floor(b.t[e + 1] / (STEP * tf)) === id) e++; const h = Math.max(...b.h.slice(s, e + 1)), l = Math.min(...b.l.slice(s, e + 1)), u = b.c[e] - b.o[s], p = (v: number) => price(v, V!.dec);
    ohlc.innerHTML = readings(stamp(b.t[s]), [b.o[s], h, l, b.c[e]].map(p), u >= 0 ? 'up' : 'dn', panes().map(q => { const v = q.at(k); return v === null ? '—' : q.fmt(v) })) }
  const readings = (at: string, p: string[], c: string, v: string[]) => `<span><b>${at}</b></span><span>O <b>${p[0]}</b></span><span>H <b>${p[1]}</b></span><span>L <b>${p[2]}</b></span><span>C <b class="${c}">${p[3]}</b></span>` + panes().map((q, i) => `<span>${esc(q.short)} <b>${v[i]}</b></span>`).join('');
  /** the readings keep the height of their longest line, so the pointer over the candles never moves the chart (ERRORS M1570, shared/steady-line.ts): of a pane the longer of its lowest and its highest value */
  let kept = '', long: Laid | null = null, side = 0, roomAt = -1; function reserve() {
    const b = V!.bars, row = ohlc.parentElement!, k = [V!.id, b.t[0], b.t.length, fontsNow(), ...panes().map(q => q.k)].join('|'), fresh = k !== kept;
    if (fresh) {
      kept = k; let top = 0; for (const h of b.h) if (h > top) top = h; side = parseFloat(getComputedStyle(row).paddingRight) || 0;
      const wide = panes().map(q => { let a = Infinity, z = -Infinity; for (let i = 0; i <= V!.now; i++) { const v = q.at(i); if (v !== null) { if (v < a) a = v; if (v > z) z = v } } return a > z ? '—' : [q.fmt(a), q.fmt(z)].sort((x, y) => y.length - x.length)[0] });
      long = laid(ohlc, readings(widest(b.t.filter((_, i) => i % 144 === 0).map(stamp), ohlc), Array(4).fill(price(top, V!.dec)), '', wide));      // a label of every half day: every day's name is among them
    }
    const room = row.clientWidth - side; if (!fresh && room === roomAt) return; roomAt = room; const h = `${heightAt(ohlc, long!, room)}px`; if (ohlc.style.minHeight !== h) ohlc.style.minHeight = h;
  }
  function hover() {
    if (!V || !ax) return; if (gr || host.dataset.over) hov = null; if (!hov) { ax.hide(); line(held ?? V.now); return } if (viewMoving(host)) return; if (stale) { layer(); return }
    const [mx, my] = hov, i = idx(mx), x = X(i), pn = pan.find(q => my >= q.t - 20 && my <= q.b), yv = pn ? pn.p.fmt(pn.hi - (my - pn.t) / (pn.b - 4 - pn.t) * (pn.hi - pn.lo)) : price(hi - (my - G.T) / (G.pb - G.T) * (hi - lo), V.dec);
    ax.show({ lines: [[x, G.T, x, G.B], [G.L, my, G.R, my]], chips: [{ ax: 'yl', x: G.L - 8, y: my + 3.5, a: 'end', t: yv }, { ax: 'x', x, y: G.B + 17, a: 'middle', t: stamp(V.bars.t[0] + i * STEP) }] }); line(i);
  }
  const atHome = () => Math.abs(z.x0 - V!.home[0]) < .01 && Math.abs(z.x1 - V!.home[1]) < .01;
  const F = (): DWin => ({ x0: LEFT, x1: V!.now + RIGHT, y0: -1e6, y1: 1e6 }), homeX = () => ({ x0: V!.home[0], x1: V!.home[1] });
  /** once: bound again with every state that comes, a drag, a stretch or a box under way lost its beginning (ERRORS M1940; board/chart.ts does the same) */
  let bound = false; function bind() {
    if (bound) { zoomSync(host); return } bound = true;
    dateZoom(host as any, { view: () => (V ? { z, F: F() } : null), svg, plot: () => G, min: { x: LEAST }, reset: '', resetControl: false, openRight: { get last() { return V!.now }, keep: 3 }, autoY: () => yAuto,
      home: () => ({ ...homeX(), ...ext(fit(z.x0, z.x1)) }), atDefault: () => yAuto && atHome(), toDefault: () => { yAuto = true; return { ...z, ...homeX() } }, byHand: () => { if (yAuto) Object.assign(z, ext([lo, hi])); yAuto = false },
      paint, hover: (x, y) => { hov = [x, y]; hover() }, leave: () => { hov = null; hover() } }); zoomSync(host);
  }
  let press: { x: number; y: number; ax: boolean } | null = null;
  host.addEventListener('pointerdown', e => { menu.hidden = true; const b = host.getBoundingClientRect(), x = e.clientX - b.left; if (yAuto) Object.assign(z, ext([lo, hi])); /* the module's gestures start from the range drawn; else the automatic axis stays out of the window, so a glide can end */ press = e.button === 0 && e.pointerType !== 'touch' ? { x: e.clientX, y: e.clientY, ax: x < G.L || e.ctrlKey || e.metaKey } : null }, true);
  host.addEventListener('pointermove', e => { if (press?.ax && yAuto && Math.hypot(e.clientX - press.x, e.clientY - press.y) >= 3) yAuto = false }, true);
  host.addEventListener('pointerup', () => { press = null; requestAnimationFrame(() => { if (stale) layer() }) }, true);
  host.addEventListener('dblclick', e => { if (e.clientX - host.getBoundingClientRect().left < G.L) { yAuto = true; fy = [lo, hi]; requestAnimationFrame(paint) } });
  host.addEventListener('click', e => { const b = host.getBoundingClientRect(), x = e.clientX - b.left, y = e.clientY - b.top; if (!V || x < G.L || x > G.R || y > G.B) return; const i = Math.min(V.now, idx(x)); held = held === i ? null : i; paint() });
  host.addEventListener('contextmenu', e => { e.preventDefault(); const b = host.getBoundingClientRect(); menu.hidden = false; menu.style.left = Math.min(e.clientX, b.right - 264) + 'px'; menu.style.top = Math.min(e.clientY, b.bottom - 60) + 'px'; menu.focus() });
  menu.addEventListener('click', () => { menu.hidden = true; zoomReset(host) }); menu.addEventListener('keydown', e => { if (e.key === 'Escape') { menu.hidden = true; host.focus() } });
  document.addEventListener('pointerdown', e => { if (!menu.contains(e.target as Node) && !host.contains(e.target as Node)) menu.hidden = true });
  document.addEventListener('keydown', e => { if (e.altKey && e.code === 'KeyR' && V) { e.preventDefault(); zoomReset(host) } });
  host.addEventListener('keydown', e => { if (!V || e.ctrlKey || e.metaKey || e.altKey) return; const sp = z.x1 - z.x0, m = (z.x0 + z.x1) / 2; if (e.key === '0') { zoomReset(host); return } if (e.key === 'Escape') { held = null; paint(); return }
    if (['ArrowLeft', 'ArrowRight', '+', '=', '-'].includes(e.key)) viewStop(host); if (e.key === 'ArrowLeft' || e.key === 'ArrowRight') { const d = e.key === 'ArrowLeft' ? -sp / 10 : sp / 10; z.x0 = Math.max(LEFT, Math.min(V.now - 3, z.x0 + d)); z.x1 = z.x0 + sp } else if (e.key === '+' || e.key === '=' || e.key === '-') { const f0 = F(), w = Math.max(LEAST, Math.min(f0.x1 - f0.x0, e.key === '-' ? sp * 1.3 : sp / 1.3)); z.x0 = Math.max(f0.x0, Math.min(f0.x1 - w, m - w / 2)); z.x1 = z.x0 + w } else return; e.preventDefault(); paint() });
  new ResizeObserver(() => { if (V) { paint(); zoomSync(host) } }).observe(host);
  return { show(v: View) { const was = V, keep = !!was && was.id === v.id, moved = keep && was!.bars.t[0] !== v.bars.t[0] ? (was!.bars.t[0] - v.bars.t[0]) / STEP : 0, home = keep && yAuto && atHome(); if (!keep) viewStop(host); V = v;
    // the prices' own width on the left: 0.00001380 needs more than 61.25
    let top = 0; for (const h of v.bars.h) if (h > top) top = h; Lw = Math.max(L0, Math.ceil(price(top, v.dec).length * 6.6 + 18));
    const wd = host.clientWidth - Lw - R0, end = v.end ?? v.now, rm = Math.min(152, wd * .46); v.home[1] = Math.max(v.home[1], end + (end - v.home[0]) * rm / (wd - rm));   // the newest candle stands clear of the level badges
    held = keep && held !== null ? held + moved : null; if (keep && moved) { z.x0 += moved; z.x1 += moved; zoomShift(host, moved) } if (!keep || home) { yAuto = true; fy = null; z = { x0: v.home[0], x1: v.home[1], y0: 0, y1: 1 }; geometry() } paint(); bind() },
    /** the running candle's price: the last candle drawn again, nothing else */
    tick(c: { o: number; h: number; l: number; c: number }) { if (!V) return; const b = V.bars, i = V.now; if (b.c[i] === c.c && b.h[i] === c.h && b.l[i] === c.l) return; b.o[i] = c.o; b.h[i] = c.h; b.l[i] = c.l; b.c[i] = c.c; b.none[i] = 0; if (!viewMoving(host)) paint() },
    /** other levels on the same candles */ levels(L: Level[], zone: View['zone']) { if (!V) return; V.levels = L; V.zone = zone; paint() }, spots, gripping: () => !!gr,
    clear() { V = null; svg()?.remove(); ohlc.innerHTML = ''; kept = '' }, tf(k: number) { tf = k; paint() }, toggle(k: string, on: boolean) { if (on) hid.delete(k); else hid.add(k); fy = null; paint() }, hidden: () => hid };
}
