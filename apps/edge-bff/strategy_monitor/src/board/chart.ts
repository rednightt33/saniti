/* EXEC-INDICATOR-BOARD stage 3: the chart of the picked cell: the ticker's candles and, under them, the indicator's own pane as the Terminal draws it (its lines, bars, colours and words:
   terminal/src/app/lab/board/words.ts); an indicator that belongs on the price is drawn on the candles. The candles the column was extreme on are tinted. The view moves as on every chart of
   EDGE (CHART_INTERACTIONS C1 to C5, C15: shared/chart-zoom.ts). x is a candle's number, 0 the first one held; r the price, on the right. */
import { atRest, axHover, type AxLayer, type Chip, dateZoom, type DWin, reducedMotion, viewMoving, viewStop, winTicks, zoomReset, zoomShift, zoomSync } from '../../../shared/chart-zoom.ts';
import { num } from '../../../shared/fmt.ts';
import { codeText } from '../../../shared/instrument-code.ts';
import { DISTANCES } from '../../../terminal/src/app/lab/board/columns.ts';
import type { Series } from '../../../terminal/src/app/lab/board/cell.ts';
import { TIMEFRAMES } from '../../../terminal/src/app/lab/board/coin.ts';
import { axisText, figureText, noteOf, type Pane, paneOf, titleOf } from '../../../terminal/src/app/lab/board/words.ts';
import { day, hhmm } from '../model.ts';
import { esc } from '../tables.ts';
import { type Column, figureOf, type Ink, placeOf, signal, HOME } from './model.ts';
import type { Drawn, Part } from './protocol.ts';

export const INKS: Record<Ink, string> = { g: 'var(--up)', r: 'var(--down)', a: 'var(--c3)', v: 'var(--violet)' };
/* the Terminal's pale tones are its full ones on white: mixed with the card they stay the quieter ones in the dark theme too; its black lines take the text's grey */
const PALE: Record<string, string> = { '#a5d8cf': '#089981', '#f8b4ba': '#f23645', '#9cc7fb': '#0070f3' }, ink = (c: string) => /^#0{3,6}$/i.test(c) ? 'var(--text-2)' : PALE[c] ? `color-mix(in srgb,${PALE[c]} 36%,var(--surface))` : c;
/** bars that stand on the lowest in view, not on zero: a level (117,000 and 116,000 coins from zero are the same bar) */
const LEVEL = /^(oi|ls_b|all_b|cvd_b|short_b)$/, FOOT = 20, TOP = 8, LEAST = 10, LEFT = -20, RIGHT = 400, WIB = 7 * 3600, DAY = 86400, STEPS = [300, 900, 1800, 3600, 7200, 14400, 21600, 43200, DAY, 2 * DAY, 7 * DAY, 14 * DAY, 28 * DAY, 56 * DAY, 112 * DAY];
type Values = (number | null)[];
/** a price in its own decimals; without them, in as many as its size asks for */
export const priceText = (v: number, decimals: number | null) => num(v, decimals ?? (v >= 1000 ? 1 : v >= 1 ? 3 : Math.min(8, 3 - Math.floor(Math.log10(v || 1)))));
const f1 = (v: number) => v.toFixed(1);

export function makeChart(host: HTMLElement, legend: HTMLElement) {
  host.innerHTML = '<div class="art"></div>'; const art = host.firstElementChild as HTMLElement, svg = () => art.querySelector('svg');
  let D: Drawn | null = null, parts: (Part & { pane: Pane })[] = [], z: DWin = { x0: 0, x1: 1, y0: 0, y1: 1, r0: 0, r1: 1 }, of = '', first = 0, ago: number | null = 0, auto = true, fy: [number, number] | null = null, fyAt = 0, raf = 0, ax: AxLayer | null = null, stale = false, hov: [number, number] | null = null;
  let G = { L: 0, R: 0, T: TOP, B: 0, pb: 0 }, lo = 0, hi = 1, X = (i: number) => i, Y = (v: number) => v, under: { top: number; y: ((v: number) => number) | null; q: Part & { pane: Pane }; at: (i: number) => number; A: (v: number) => string }[] = [], ph = 0;
  const last = () => D!.C.length - 1, P = (v: number) => priceText(v, D!.decimals), home = () => { const e = last() + .5 - (ago ? Math.max(0, ago - HOME * .35) : 0); return { x0: e - HOME, x1: e } }, newest = () => ({ x0: last() + .5 - HOME, x1: last() + .5 });
  /** a line of an indicator, by its name in the pane */
  const read = (s: Series | null, c: Column, k: string, i: number): number | null => (!s || i < 0 ? null : (DISTANCES.has(c.key) && ['away', 'up', 'lo'].includes(k) ? k === 'away' ? s.v[i] : s[k as 'up' | 'lo']?.[i] : s.raw[k]?.[i]) ?? null);

  /** the prices of the candles in view, and the level a distance is measured to */
  function fit(x0: number, x1: number): [number, number] {
    let a = Infinity, q = -Infinity; const own = parts[0]; for (let i = Math.max(0, Math.floor(x0)); i <= Math.min(last(), Math.ceil(x1)); i++) { a = Math.min(a, D!.L[i]); q = Math.max(q, D!.H[i]); if (DISTANCES.has(own.c.key) || own.c.key === 'price_structure_break') for (const o of own.pane.over) { const v = read(own.s, own.c, o.k, i); if (v !== null) { a = Math.min(a, v); q = Math.max(q, v) } } }
    if (!Number.isFinite(a)) return [lo, hi]; const pad = (q - a) * .07 || Math.abs(q) * .01 || 1; return [a - pad, q + pad];
  }
  const tall = () => (G.B - G.T) / Math.max(1, G.pb - G.T), ext = ([a, q]: [number, number]) => ({ r0: q - (q - a) * tall(), r1: q });       // the price is the top of the plot: the module's value axis runs its whole height
  const path = (from: number, v: Values, y: (v: number) => number, color: string, width = 1.5, more = '', stairs = false) => { let d = '', pen = false; v.forEach((p, k) => { if (p === null) { pen = false; return } d += (!pen ? `M${f1(X(from + k))} ` : stairs ? `H${f1(X(from + k))}V` : `L${f1(X(from + k))} `) + f1(y(p)); pen = true }); return `<path d="${d}" fill="none" stroke="${color}" stroke-width="${width}" ${more}/>` };
  const boxes = () => { const by = new Map<string, string>(); return { add: (c: string, x: number, y: number, w: number, h: number) => { by.set(c, `${by.get(c) ?? ''}M${f1(x)} ${f1(y)}h${f1(w)}v${f1(h)}h${f1(-w)}z`) }, html: (more = '') => [...by].map(([c, d]) => `<path d="${d}" fill="${c}" ${more}/>`).join('') } };

  function paint(): void {
    const W = host.clientWidth, H = host.clientHeight; if (!D || W < 60 || H < 60) return; const t0 = performance.now(), dt = fyAt ? t0 - fyAt : 0; fyAt = t0; const AX = Math.max(56, Math.ceil(P(D.C[last()]).length * 6.6 + 14)), n = parts.filter((q, i) => i > 0 || q.pane.under.length), step = TIMEFRAMES[D.tf];
    ph = n.length ? Math.min(150, (H - FOOT) * (n.length > 1 ? .6 / n.length : .4) | 0) : 0; G = { L: 0, R: W - AX, T: TOP, B: H - FOOT, pb: H - FOOT - ph * n.length - 2 };
    if (auto) { const to = fit(z.x0, z.x1); if (!fy || reducedMotion() || dt <= 0) fy = to; else { const a = 1 - Math.exp(-dt / 50); fy = [fy[0] + (to[0] - fy[0]) * a, fy[1] + (to[1] - fy[1]) * a]; if (Math.abs(fy[0] - to[0]) + Math.abs(fy[1] - to[1]) < (to[1] - to[0]) * 1e-3) fy = to; else if (!raf) raf = requestAnimationFrame(() => { raf = 0; if (!viewMoving(host)) paint() }) } [lo, hi] = fy } else { hi = z.r1!; lo = z.r1! - (z.r1! - z.r0!) / tall() }
    X = i => (i - z.x0) / (z.x1 - z.x0) * G.R; Y = v => G.T + (hi - v) / (hi - lo) * (G.pb - G.T); const iw = G.R / (z.x1 - z.x0), i0 = Math.max(0, Math.floor(z.x0)), i1 = Math.min(last(), Math.ceil(z.x1)), seen = Array.from({ length: Math.max(0, i1 - i0 + 1) }, (_, k) => i0 + k), now = D.C[last()], main = parts[0]; let grid = '', ink_ = '', s = '';
    for (const v of winTicks(lo, hi, Math.max(2, Math.round((G.pb - G.T) / 48))).out) { const y = Y(v); if (y < G.T || y > G.pb) continue; grid += `<line class="gl" x1="0" x2="${G.R}" y1="${f1(y)}" y2="${f1(y)}"/>`; if (Math.abs(y - Y(now)) > 14) ink_ += `<text data-ax="yr" x="${G.R + 6}" y="${f1(y + 4)}">${P(v)}</text>` }
    const st = STEPS.find(q => q >= step && q / step * iw >= 70) ?? 224 * DAY, end = D.t[last()]; for (let t = Math.ceil(((z.x0 < 0 ? D.t[0] : D.t[i0]) + WIB) / st) * st - WIB; ; t += st) { const i = t > end ? last() + (t - end) / step : placeOf(D.t, t); if (i > z.x1 || t > end + RIGHT * step) break; const x = X(i); if (x < 22 || x > G.R - 18) continue; ink_ += `<text data-ax="x" x="${f1(x)}" y="${H - 6}" text-anchor="middle">${st >= DAY || (t + WIB) % DAY === 0 ? day(t) : hhmm(t)}</text>` }
    const tint = boxes(), body = boxes(), w = Math.max(1, iw * .64), wick: Record<string, string> = {}; for (const i of seen) { const o = D.lit[i], up = D.C[i] >= D.O[i], c = up ? 'var(--up)' : 'var(--down)', x = X(i); if (o) tint.add(INKS[o > 0 ? main.c.up : main.c.down], x - iw / 2, 0, iw, G.B); wick[c] = `${wick[c] ?? ''}M${f1(x)} ${f1(Y(D.H[i]))}V${f1(Y(D.L[i]))}`; body.add(c, x - w / 2, Y(Math.max(D.O[i], D.C[i])), w, Math.max(1, Math.abs(Y(D.O[i]) - Y(D.C[i])))) }
    s += tint.html('class="lit" opacity=".13"') + Object.entries(wick).map(([c, d]) => `<path d="${d}" stroke="${c}"/>`).join('') + body.html() + main.pane.over.map(o => path(i0, seen.map(i => read(main.s, main.c, o.k, i)), Y, ink(o.color), 1.5, '', o.step)).join(''); let low = '';
    const two = W < 760, head = two ? 36 : 20;
    under = n.map((q, m) => {
      const top = G.B - ph * (n.length - m), at = (i: number) => parts.indexOf(q) === 0 ? i : q.t && i >= 0 && i <= last() ? placeOf(q.t, D!.t[i] + step - 1) : -1, A = (v: number) => axisText(q.c.key, codeText(D!.ticker), q.c.tf, q.c.p, v), lines = q.pane.under.map(o => ({ o, v: seen.map(i => { const v = read(q.s, q.c, o.k, at(i)); return v !== null && o.mirror ? -v : v }) })), figures = lines.filter(l => !l.o.limit), all = figures.flatMap(l => l.v).filter((v): v is number => v !== null), bars = figures.some(l => l.o.bars), level = figures.every(l => !l.o.bars || LEVEL.test(l.o.k));
      grid += `<line class="gl" x1="0" x2="${W}" y1="${top}" y2="${top}"/>`; if (!all.length) return { top, y: null, q, at, A };
      let a = Math.min(...all), b = Math.max(...all); if (bars && !level) { a = Math.min(0, a); b = Math.max(0, b) } if (!('ref' in q.c.p) && q.pane.guides.length > 1) for (const g of q.pane.guides) { a = Math.min(a, g); b = Math.max(b, g) } const room = (b - a || Math.abs(b) || 1) * .1; if (a !== 0) a -= room; b += room;
      const foot = top + ph - 4, y = (v: number) => foot - (v - a) / (b - a) * (ph - head - 8), inside = (v: number | null): v is number => v !== null && v >= a && v <= b, used: number[] = [], tick = (v: number) => { const at = Math.min(top + ph - 4, Math.max(top + head, y(v) + 4)); if (used.some(u => Math.abs(u - at) < 12)) return; used.push(at); ink_ += `<text data-ax="yr" x="${G.R + 6}" y="${f1(at)}">${esc(A(v))}</text>` };
      for (const l of lines) if (l.o.limit) { const v = l.v[l.v.length - 1]; if (inside(v)) tick(v) } for (const g of q.pane.guides) if (g >= a && g <= b) { grid += `<line x1="0" x2="${G.R}" y1="${f1(y(g))}" y2="${f1(y(g))}" stroke="var(--text-3)" stroke-dasharray="1 3" opacity=".7"/>`; tick(g) }
      const zero = y(bars && !level ? 0 : a), wide = Math.max(1, iw * .74);
      for (const { o, v } of figures) if (o.bars) { const B = boxes(); v.forEach((p, k) => { if (p !== null) B.add(ink(o.palette ? o.palette[q.s!.raw[o.from!]?.[at(i0 + k)] ?? 0] : o.color), X(i0 + k) - wide / 2, Math.min(y(p), zero), wide, Math.max(.6, Math.abs(zero - y(p)))) }); low += B.html() }
        else if (o.dots) { const r = f1(Math.min(3, Math.max(1.4, iw * .3))); v.forEach((p, k) => { if (p !== null) low += `<circle cx="${f1(X(i0 + k))}" cy="${f1(y(p))}" r="${r}" fill="${o.dots![q.s!.side[at(i0 + k)] ? 1 : 0]}"/>` }) } else low += path(i0, v, y, ink(o.color));
      for (const l of lines) if (l.o.limit) low += path(i0, l.v.map(v => inside(v) ? v : null), y, 'var(--text)', 1, 'stroke-dasharray="4 3" opacity=".65"');
      return { top, y, q, at, A };
    });
    const chip = Y(now) >= G.T && Y(now) <= G.pb ? `<g class="cp"><rect x="${G.R + 1}" y="${f1(Y(now) - 9)}" width="${AX - 2}" height="18" rx="4"/><text x="${G.R + 6}" y="${f1(Y(now) + 4)}">${P(now)}</text></g>` : '';
    art.innerHTML = `<svg width="${W}" height="${H}" aria-hidden="true"><defs><clipPath id="indCP"><rect x="0" y="0" width="${G.R}" height="${G.pb + 1}"/></clipPath><clipPath id="indCL"><rect x="0" y="0" width="${G.R}" height="${G.B}"/></clipPath></defs>${grid}<g clip-path="url(#indCP)">${s}</g><g clip-path="url(#indCL)">${low}</g><line class="gl" x1="0" x2="${W}" y1="${G.B}" y2="${G.B}"/>${ink_}${chip}</svg><div class="pl" style="top:3px;right:${AX}px"></div>${under.map(u => `<div class="pl${two ? ' two' : ''}" style="top:${u.top + 3}px;right:${AX}px"></div>`).join('')}`;
    host.dataset.view = [z.x0, z.x1, lo, hi].map(v => +v.toPrecision(7)).join(); host.dataset.ms = f1(performance.now() - t0); words(Math.min(last(), Math.max(0, Math.floor(z.x1)))); if (viewMoving(host)) { stale = true; atRest(host, () => requestAnimationFrame(() => { if (stale) layer() })) } else layer();
  }
  /** what stands in words over each pane, of one candle; over the candles their prices while the pointer reads one, else the name of what is drawn on them */
  function words(i: number, reading = false): void {
    if (!D) return; const L = art.querySelectorAll<HTMLElement>('.pl'), code = codeText(D.ticker), main = parts[0]; if (!L.length) return; L[0].innerHTML = reading ? `<span>O ${P(D.O[i])}&nbsp; H ${P(D.H[i])}&nbsp; L ${P(D.L[i])}&nbsp; C ${P(D.C[i])}</span>` : main.pane.over.length && !main.pane.under.length ? `<span>${esc(titleOf(main.c.key, code, D.tf, main.c.p))}</span>` : '';
    under.forEach(({ q, at }, m) => { const { c, s } = q, k = at(i), v = k >= 0 && s ? s.v[k] : null; L[m + 1].innerHTML = `<span>${esc(titleOf(c.key, code, c.tf, c.p, c.k))}${q === main ? '' : ` ${c.tf}`}</span><p><b>${s && !signal(c) ? esc(figureText(c.key, code, c.tf, c.p, figureOf(c).k, v)) : ''}</b> ${s && k >= 0 ? noteOf(c.key, k, s, c.p) : ''}</p>` });
  }
  function layer(): void { const sv = svg(); if (!sv) return; stale = false; sv.querySelector(':scope > g.axh')?.remove(); ax = axHover(sv, [G.L, G.R]); hover() }
  function hover(): void {
    if (!D || !ax) return; if (!hov) { ax.hide(); words(Math.min(last(), Math.max(0, Math.floor(z.x1)))); return } if (viewMoving(host)) return; if (stale) { layer(); return }
    const [mx, my] = hov, i = Math.max(0, Math.min(last(), Math.round(z.x0 + mx / G.R * (z.x1 - z.x0)))), x = X(i), chips: Chip[] = []; if (my <= G.pb) chips.push({ ax: 'yr', x: G.R + 6, y: my + 4, a: 'start', t: P(hi - (my - G.T) / (G.pb - G.T) * (hi - lo)) });
    for (const u of under) { const k = u.at(i), v = k >= 0 && u.q.s && !signal(u.q.c) ? u.q.s.v[k] : null; if (u.y && v !== null && v !== undefined) chips.push({ ax: 'yr', x: G.R + 6, y: Math.max(u.top + 12, Math.min(u.top + ph - 6, u.y(v) + 4)), a: 'start', t: u.A(v) }) }
    chips.push({ ax: 'x', x, y: G.B + 14, a: 'middle', t: `${day(D.t[i])}${TIMEFRAMES[D.tf] >= DAY ? '' : ` ${hhmm(D.t[i])}`}` }); ax.show({ lines: [[x, 0, x, G.B], [G.L, my, G.R, my]], chips }); words(i, true);
  }
  const F = (): DWin => ({ x0: LEFT, x1: last() + RIGHT, y0: 0, y1: 1, r0: -1e12, r1: 1e12 }), atHome = () => { const h = newest(); return auto && Math.abs(z.x0 - h.x0) < .01 && Math.abs(z.x1 - h.x1) < .01 };
  /* once: bound again with a live price, a drag or a box that is under way would lose its beginning */
  let bound = false; const bind = () => { if (bound) { zoomSync(host); return } bound = true; dateZoom(host as any, { view: () => (D ? { z, F: F() } : null), svg, plot: () => G, min: { x: LEAST }, reset: '', resetControl: false, openRight: { get last() { return last() }, keep: 3 }, autoY: () => auto, home: () => ({ y0: 0, y1: 1, ...newest(), ...ext(fit(z.x0, z.x1)) }), atDefault: atHome, toDefault: () => { auto = true; return { ...z, ...newest() } }, byHand: () => { if (auto) Object.assign(z, ext([lo, hi])); auto = false }, paint, hover: (x, y) => { hov = [x, y]; hover() }, leave: () => { hov = null; hover() } }); zoomSync(host) };

  /** a picture of the worker. The view stays where it was put; one that stood at the newest candle goes with it */
  function draw(d: Drawn | null): void {
    if (!d) { D = null; art.innerHTML = ''; legend.hidden = true; return } const id = `${d.ticker}|${d.tf}`, stays = D !== null && id === of && ago === null, followed = stays && atHome(), moved = stays && first !== d.t[0] ? (first > d.t[0] ? 1 : -1) * Math.abs(placeOf(d.t, first) - placeOf(D!.t, d.t[0])) : 0;
    D = d; of = id; first = d.t[0]; parts = d.parts.map(q => ({ ...q, pane: paneOf(q.c.key, codeText(d.ticker), q.c.tf, q.c.p, q.c.k) })); const keys = parts[0].pane.legend; legend.hidden = !keys.length; legend.innerHTML = keys.map(k => `<span><i style="background:${ink(k.color)}"></i>${esc(k.words)}</span>`).join('');
    if (!stays) { viewStop(host); z = { ...z, ...home() }; auto = true; fy = null; ago = null } else if (moved) { z.x0 += moved; z.x1 += moved; zoomShift(host, moved) } if (followed) Object.assign(z, newest()); if (viewMoving(host)) return; paint(); bind();
  }
  /* the module's gestures begin from the range drawn; a stretch of the price axis, or a box, ends the automatic one */
  let press: { x: number; y: number; axis: boolean } | null = null;
  host.addEventListener('pointerdown', e => { if (!D) return; if (auto) Object.assign(z, ext([lo, hi])); press = e.button || e.pointerType === 'touch' ? null : { x: e.clientX, y: e.clientY, axis: e.clientX - host.getBoundingClientRect().left > G.R || e.ctrlKey || e.metaKey } }, true);
  host.addEventListener('pointermove', e => { if (press?.axis && auto && Math.hypot(e.clientX - press.x, e.clientY - press.y) >= 3) auto = false }, true); host.addEventListener('pointerup', () => { press = null }, true);
  host.addEventListener('dblclick', e => { if (e.clientX - host.getBoundingClientRect().left > G.R) { auto = true; fy = [lo, hi]; requestAnimationFrame(paint) } });
  host.addEventListener('keydown', e => {
    if (!D || e.ctrlKey || e.metaKey || e.altKey) return; const span = z.x1 - z.x0, mid = (z.x0 + z.x1) / 2, f = F(); if (e.key === '0') { e.preventDefault(); zoomReset(host); return } if (!['ArrowLeft', 'ArrowRight', '+', '=', '-'].includes(e.key)) return; e.preventDefault(); viewStop(host);
    if (e.key.startsWith('Arrow')) { z.x0 = Math.max(LEFT, Math.min(last() - 3, z.x0 + (e.key === 'ArrowLeft' ? -span / 10 : span / 10))); z.x1 = z.x0 + span } else { const w = Math.max(LEAST, Math.min(f.x1 - f.x0, e.key === '-' ? span * 1.3 : span / 1.3)); z.x0 = Math.max(f.x0, Math.min(f.x1 - w, mid - w / 2)); z.x1 = z.x0 + w } paint();
  });
  new ResizeObserver(() => { if (D) { paint(); zoomSync(host) } }).observe(host);
  return { draw, reset: () => zoomReset(host), /** the next picture opens at its newest candle, or shows the one `back` candles ago a third from the right */ open: (back = 0) => { ago = back } };
}
