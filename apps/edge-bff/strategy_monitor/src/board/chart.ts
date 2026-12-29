/* EXEC-INDICATOR-BOARD stage 3: the chart of the picked cell: the ticker's candles and, under them, the indicator's own pane as the Terminal draws it (its lines, bars, colours and words:
   terminal/src/app/lab/board/words.ts); an indicator that belongs on the price is drawn on the candles. The candles the column was extreme on are tinted. */
import { num } from '../../../shared/fmt.ts';
import { codeText } from '../../../shared/instrument-code.ts';
import { DISTANCES, isContract } from '../../../terminal/src/app/lab/board/columns.ts';
import type { Series } from '../../../terminal/src/app/lab/board/cell.ts';
import { TIMEFRAMES } from '../../../terminal/src/app/lab/board/coin.ts';
import { axisText, figureText, noteOf, paneOf, titleOf } from '../../../terminal/src/app/lab/board/words.ts';
import { day, hhmm } from '../model.ts';
import { esc } from '../tables.ts';
import { type Column, figureOf, type Ink, placeOf, signal } from './model.ts';
import type { Drawn } from './protocol.ts';

export const INKS: Record<Ink, string> = { g: 'var(--up)', r: 'var(--down)', a: 'var(--c3)', v: 'var(--violet)' };
/* the Terminal's pale tones are its full ones on white: mixed with the card they stay the quieter ones in the dark theme too; its black lines take the text's grey */
const PALE: Record<string, string> = { '#a5d8cf': '#089981', '#f8b4ba': '#f23645', '#9cc7fb': '#0070f3' }, ink = (c: string) => /^#0{3,6}$/i.test(c) ? 'var(--text-2)' : PALE[c] ? `color-mix(in srgb,${PALE[c]} 36%,var(--surface))` : c;
/** bars that stand on the lowest in view, not on zero: a level (117,000 and 116,000 coins from zero are the same bar) */
const LEVEL = /^(oi|ls_b|all_b|cvd_b|short_b)$/, FOOT = 20, WHOLE = { n: 80, back: 0 }, LEAST = 24, MOST = 240;
const ticks = (lo: number, hi: number, n: number) => { const s = (hi - lo) / n, p = 10 ** Math.floor(Math.log10(s || 1)), st = [1, 2, 2.5, 5, 10].map(x => x * p).find(x => x >= s) ?? p, o: number[] = []; for (let v = Math.ceil(lo / st) * st; v <= hi + 1e-12; v += st) o.push(v); return o };
/** a price in its own decimals; without them, in as many as its size asks for */
export const priceText = (v: number, decimals: number | null) => num(v, decimals ?? (v >= 1000 ? 1 : v >= 1 ? 3 : Math.min(8, 3 - Math.floor(Math.log10(v || 1)))));

export function makeChart(host: HTMLElement, legend: HTMLElement) {
  let view = { ...WHOLE }, hover: { x: number; y: number } | null = null, now: Drawn | null = null, had = 0;
  const step = () => host.clientWidth ? (host.clientWidth - axis()) / view.n : 1, axis = () => { const n = now ? priceText(now.C[now.C.length - 1], now.decimals).length : 6; return Math.max(56, Math.ceil(n * 6.6 + 14)) };
  const move = (back: number) => { view.back = Math.max(0, Math.min(Math.max(0, had - view.n), Math.round(back))); draw(now) }, zoom = (f: number) => { view.n = Math.max(LEAST, Math.min(Math.min(MOST, Math.max(LEAST, had)), Math.round(view.n * f))); move(view.back) }, reset = () => { view = { ...WHOLE }; draw(now) };

  function draw(b: Drawn | null): void {
    now = b; const W = host.clientWidth, H = host.clientHeight; if (!b || W < 60 || H < 60) { host.innerHTML = ''; legend.hidden = true; return }
    const { tf } = b, own = b.parts[0].c, code = codeText(b.ticker), P = (v: number) => priceText(v, b.decimals), parts = b.parts.map(q => ({ ...q, pane: paneOf(q.c.key, code, q.c.tf, q.c.p) })), main = parts[0], onPrice = main.pane.over, under = parts.filter((q, i) => i > 0 || q.pane.under.length);
    const keys = main.pane.legend; legend.hidden = !keys.length; legend.innerHTML = keys.map(k => `<span><i style="background:${ink(k.color)}"></i>${esc(k.words)}</span>`).join('');
    had = b.C.length; const n = Math.min(view.n, had), from = Math.max(0, had - n - view.back), AX = axis(), iw = (W - AX) / n, at = Array.from({ length: n }, (_, i) => from + i), X = (i: number) => (i + .5) * iw, ph = under.length ? Math.min(150, (H - FOOT) * (under.length > 1 ? .6 / under.length : .4) | 0) : 0, PH = H - FOOT - ph * under.length;
    /* another indicator's candles are its own: the one that stood when the chart's candle closed */
    const places = parts.map((q, m) => !m ? at : at.map(i => q.t ? placeOf(q.t, b.t[i] + TIMEFRAMES[tf] - 1) : -1)), values = (s: Series | null, c: Column, k: string, i: number) => { if (!s || i < 0) return null; const v = DISTANCES.has(c.key) && k === 'away' ? s.v[i] : DISTANCES.has(c.key) && (k === 'up' || k === 'lo') ? s[k]?.[i] : s.raw[k]?.[i]; return v ?? null };
    const path = (v: (number | null)[], y: (v: number) => number, color: string, width = 1.5, more = '', stairs = false) => { let d = '', pen = false; v.forEach((p, i) => { if (p === null) { pen = false; return } d += (!pen ? `M${X(i).toFixed(1)} ` : stairs ? `H${X(i).toFixed(1)}V` : `L${X(i).toFixed(1)} `) + y(p).toFixed(1); pen = true }); return `<path d="${d}" fill="none" stroke="${color}" stroke-width="${width}" ${more}/>` };
    const over = onPrice.map(o => ({ o, v: at.map(i => values(main.s, own, o.k, i)) })); let lo = Math.min(...at.map(i => b.L[i])), hi = Math.max(...at.map(i => b.H[i])); if (DISTANCES.has(own.key)) for (const v of over.flatMap(q => q.v)) if (v !== null) { lo = Math.min(lo, v); hi = Math.max(hi, v) }
    const pad = (hi - lo) * .07 || Math.abs(hi) * .01 || 1; lo -= pad; hi += pad; const y = (v: number) => PH - (v - lo) / (hi - lo) * (PH - 10) - 2, last = b.C[had - 1]; let s = '', html = '';
    for (const v of ticks(lo, hi, Math.max(2, Math.round(PH / 48)))) s += `<line class="gl" x1="0" x2="${W - AX}" y1="${y(v)}" y2="${y(v)}"/>${Math.abs(y(v) - y(last)) > 14 && y(v) > 8 ? `<text x="${W - AX + 6}" y="${y(v) + 4}">${P(v)}</text>` : ''}`;
    at.forEach((i, k) => { const o = b.lit[i]; if (o) s += `<rect class="lit" x="${(k * iw).toFixed(1)}" y="0" width="${iw.toFixed(1)}" height="${H - FOOT}" fill="${INKS[o > 0 ? own.up : own.down]}" opacity=".13"/>` });
    at.forEach((i, k) => { const up = b.C[i] >= b.O[i], f = up ? 'var(--up)' : 'var(--down)', w = Math.max(1, iw * .64); s += `<line x1="${X(k).toFixed(1)}" x2="${X(k).toFixed(1)}" y1="${y(b.H[i]).toFixed(1)}" y2="${y(b.L[i]).toFixed(1)}" stroke="${f}"/><rect x="${(X(k) - w / 2).toFixed(1)}" y="${y(Math.max(b.O[i], b.C[i])).toFixed(1)}" width="${w.toFixed(1)}" height="${Math.max(1, Math.abs(y(b.O[i]) - y(b.C[i]))).toFixed(1)}" fill="${f}"/>` });
    s += over.map(q => path(q.v.map(v => v === null || v < lo || v > hi ? null : v), y, ink(q.o.color), 1.5, '', q.o.step)).join('');
    const chip = (yy: number, t: string) => `<g class="cp"><rect x="${W - AX + 1}" y="${yy - 9}" width="${AX - 2}" height="18" rx="4"/><text x="${W - AX + 6}" y="${yy + 4}">${esc(t)}</text></g>`, seen = hover && hover.x <= W - AX, hi_ = seen ? Math.max(0, Math.min(n - 1, Math.floor(hover!.x / iw))) : n - 1, two = W < 760, TT = two ? 36 : 20;
    const panes = under.map((q, m) => {
      const top = PH + m * ph, place = places[parts.indexOf(q)], lines = q.pane.under.map(o => ({ o, v: place.map(i => values(q.s, q.c, o.k, i)) })), figures = lines.filter(l => !l.o.limit), all = figures.flatMap(l => l.v).filter((v): v is number => v !== null), bars = figures.some(l => l.o.bars), level = figures.every(l => !l.o.bars || LEVEL.test(l.o.k)), A = (v: number) => axisText(q.c.key, code, q.c.tf, q.c.p, v);
      s += `<line class="gl" x1="0" x2="${W}" y1="${top}" y2="${top}"/>`; const k0 = figureOf(q.c).k, i0 = place[hi_], v0 = i0 >= 0 && q.s ? q.s.v[i0] : null, word = !q.s ? '' : signal(q.c) ? '' : figureText(q.c.key, code, q.c.tf, q.c.p, k0, v0);
      html += `<div class="pl${two ? ' two' : ''}" style="top:${top + 3}px;right:${AX}px"><span>${esc(titleOf(q.c.key, code, q.c.tf, q.c.p))}${q.c === own ? '' : ` ${q.c.tf}`}</span><p><b>${esc(word)}</b> ${q.s && i0 >= 0 ? noteOf(q.c.key, i0, q.s, q.c.p) : ''}</p></div>`; if (!all.length) return { top, y: null as null | ((v: number) => number), v: [] as (number | null)[], A };
      let a = Math.min(...all), z = Math.max(...all); if (bars && !level) { a = Math.min(0, a); z = Math.max(0, z) } if (!('ref' in q.c.p) && q.pane.guides.length > 1) for (const g of q.pane.guides) { a = Math.min(a, g); z = Math.max(z, g) } const room = (z - a || Math.abs(z) || 1) * .1; if (a !== 0) a -= room; z += room;
      const foot = top + ph - 4, yy = (v: number) => foot - (v - a) / (z - a) * (ph - TT - 8), inside = (v: number | null) => v !== null && v >= a && v <= z, used: number[] = [], tick = (v: number) => { const Y = Math.min(top + ph - 4, Math.max(top + TT, yy(v) + 4)); if (used.some(u => Math.abs(u - Y) < 12)) return; used.push(Y); s += `<text x="${W - AX + 6}" y="${Y}">${esc(A(v))}</text>` };
      for (const l of lines) if (l.o.limit) { const v = l.v[l.v.length - 1]; if (inside(v)) tick(v!) } for (const g of q.pane.guides) if (g >= a && g <= z) { s += `<line x1="0" x2="${W - AX}" y1="${yy(g)}" y2="${yy(g)}" stroke="var(--text-3)" stroke-dasharray="1 3" opacity=".7"/>`; tick(g) }
      const zero = bars && !level ? 0 : a; for (const l of figures) { const { o, v } = l;
        if (o.bars) v.forEach((p, i) => { if (p === null) return; const w = Math.max(1, iw * .74), tone = o.palette ? q.s!.raw[o.from!]?.[place[i]] ?? 0 : null; s += `<rect x="${(X(i) - w / 2).toFixed(1)}" y="${Math.min(yy(p), yy(zero)).toFixed(1)}" width="${w.toFixed(1)}" height="${Math.max(.6, Math.abs(yy(zero) - yy(p))).toFixed(1)}" fill="${ink(tone === null ? o.color : o.palette![tone])}"/>` });
        else if (o.dots) v.forEach((p, i) => { if (p !== null) s += `<circle cx="${X(i).toFixed(1)}" cy="${yy(p).toFixed(1)}" r="${Math.min(3, Math.max(1.4, iw * .3)).toFixed(1)}" fill="${o.dots![q.s!.side[place[i]] ? 1 : 0]}"/>` }); else s += path(v, yy, ink(o.color)) }
      for (const l of lines) if (l.o.limit) s += path(l.v.map(v => inside(v) ? v : null), yy, 'var(--text)', 1, 'stroke-dasharray="4 3" opacity=".65"');
      return { top, y: yy, v: signal(q.c) ? [] : place.map(i => i >= 0 && q.s ? q.s.v[i] : null), A };
    });
    const every = Math.ceil(76 / iw), long = TIMEFRAMES[tf] >= 14400; for (let k = every >> 1; k < n; k += every) s += `<text x="${X(k)}" y="${H - 6}" text-anchor="middle">${long ? day(b.t[from + k]) : hhmm(b.t[from + k])}</text>`; s += `<line class="gl" x1="0" x2="${W}" y1="${H - FOOT}" y2="${H - FOOT}"/>`;
    if (!seen) { if (!view.back) s += chip(Math.max(10, y(last)), P(last)) }
    else { const i = from + hi_, cx = X(hi_), w = 100, tx = Math.max(0, Math.min(W - AX - w, cx - w / 2)); s += `<line class="xh" x1="${cx}" x2="${cx}" y1="0" y2="${H - FOOT}"/>`; if (hover!.y < PH) s += `<line class="xh" x1="0" x2="${W - AX}" y1="${hover!.y}" y2="${hover!.y}"/>${chip(Math.max(10, hover!.y), P(lo + (PH - 2 - hover!.y) / (PH - 10) * (hi - lo)))}`;
      for (const p of panes) { const v = p.v[hi_]; if (p.y && v !== null && v !== undefined) s += chip(Math.max(p.top + 10, Math.min(p.top + ph - 10, p.y(v))), p.A(v)) }
      s += `<g class="cp"><rect x="${tx}" y="${H - FOOT + 1}" width="${w}" height="18" rx="4"/><text x="${tx + w / 2}" y="${H - 6}" text-anchor="middle">${day(b.t[i])}${TIMEFRAMES[tf] >= 86400 ? '' : ` ${hhmm(b.t[i])}`}</text></g><text class="pt" x="8" y="15">O ${P(b.O[i])}  H ${P(b.H[i])}  L ${P(b.L[i])}  C ${P(b.C[i])}</text>` }
    if (onPrice.length && !main.pane.under.length && !seen) html += `<div class="pl" style="top:3px;right:${AX}px"><span>${esc(titleOf(own.key, code, tf, own.p))}</span></div>`;
    host.innerHTML = `<svg width="${W}" height="${H}" aria-hidden="true">${s}</svg>${html}`;
  }
  let drag: { x: number; back: number } | null = null, frame = 0; const soon = () => { if (!frame) frame = requestAnimationFrame(() => { frame = 0; draw(now) }) };
  host.addEventListener('pointermove', e => { const r = host.getBoundingClientRect(); if (drag) { hover = null; view.back = Math.max(0, Math.min(Math.max(0, had - view.n), Math.round(drag.back + (e.clientX - drag.x) / step()))) } else hover = { x: e.clientX - r.left, y: e.clientY - r.top }; soon() });
  host.addEventListener('pointerleave', () => { hover = null; soon() }); host.addEventListener('pointerdown', e => { if (e.button) return; drag = { x: e.clientX, back: view.back }; host.setPointerCapture(e.pointerId) }); for (const k of ['pointerup', 'pointercancel'] as const) host.addEventListener(k, () => { drag = null });
  host.addEventListener('wheel', e => { e.preventDefault(); if (Math.abs(e.deltaX) > Math.abs(e.deltaY)) move(view.back - e.deltaX / step()); else zoom(e.deltaY > 0 ? 1.12 : .89) }, { passive: false }); host.addEventListener('dblclick', reset);
  host.addEventListener('keydown', e => { if (e.altKey || e.ctrlKey || e.metaKey) return; const f = ({ ArrowLeft: () => move(view.back + Math.max(1, view.n / 10)), ArrowRight: () => move(view.back - Math.max(1, view.n / 10)), '+': () => zoom(.8), '=': () => zoom(.8), '-': () => zoom(1.25), 0: reset } as Record<string, () => void>)[e.key]; if (f) { e.preventDefault(); f() } });
  new ResizeObserver(soon).observe(host);
  /** shows the candle `ago` candles back, a third from the right */
  const show = (ago: number) => { view.back = Math.max(0, ago - Math.round(view.n * .35)) };
  return { draw, reset, show, whole: () => { view.back = 0 } };
}
