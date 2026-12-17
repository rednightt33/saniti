/* EXEC-SECTOR-ANALYSIS S4, the Breadth tab (final/click_inventory.md section 9; formulas.md section 6). One selection (the
   market or one sector) drives the five cards. Every share is real now: the sectors' breadth history is
   Feature_08_Group_Daily (sector-series breadth, G4), the stocks' distance from their EMAs and days in status are the day
   file's (G6, G7), and their close and volume too (G8). EMA50 and EMA200 only (decision C1). */
import * as M from '../model.ts';
import { allStocks, customSpan, stockReturns, type Card, type Ctx, type Detail } from '../ctx.ts';
import { $, $$, DOT, H3, SEG, esc, escPush, heat, sortLine, sortTh, sortWire, na, onSeg, scrollCues, tipHide, tipShow, viewText, longestOf } from '../ui.ts';
import { axHover, clampWin, dateView, dateZoom, stepDecimals, widen, winTicks, zoomSync, type AxLayer, type Chip, type DWin } from '../../../shared/chart-zoom.ts';
import { putSvg } from '../scat.ts';
import { morph } from '../morph.ts';
import { customRange, periodOpts, rangeNote, SEL_SECTOR } from './ov.ts';
import { secC } from '../sector-colors.ts';
import { W } from '../words.ts';
import { legendHtml, wireLegend } from '../../../shared/legend.ts';
/* a press elsewhere in the card closes its menu: one listener per card, the latest drawing's (SECTOR-QA-20261214: a card keeps
   its element across drawings, so a listener added at every drawing piled up) */
const outside = (el: HTMLElement, fn: (e: PointerEvent) => void) => {
  const h = el as HTMLElement & { __out?: (e: PointerEvent) => void };
  if (!h.__out) el.addEventListener('pointerdown', e => h.__out?.(e));
  h.__out = fn;
};

/** the tab's selection: the market (every stock) or one sector */
export const brSel = (c: Ctx) => (c.D.names.includes(c.S.bhS) ? c.S.bhS : c.D.market);
const isSel = (c: Ctx, n: string) => brSel(c) === n;
/** choose the market or a sector for the tab; the chosen sector again returns to the market; a sector also locks it */
export function brSet(c: Ctx, v: string) {
  const m = c.D.market, cur = brSel(c);
  v = v === cur && v !== m ? m : v;
  c.S.bhS = v;
  if (v !== m) c.S.pin = v;
  c.redraw();
}
const who = (c: Ctx, n: string) => (n === c.D.market ? W.all(c.D.market) : c.D.short(n));
/** RF8 (UD401 "2A"): a breadth line in its sector's own colour (sector-colors.ts), the market's in ink */
const bhc = (D: M.Data, n: string) => (n === D.market ? 'var(--text)' : secC(n));
const line = (c: Ctx, g: string, ms: 50 | 200) => M.breadthLine(c.D.breadth(g), ms);
const rowsOf = (c: Ctx, g: string) => c.D.members(g);
/** advancers, unchanged and decliners of a group over a horizon: 1D as Feature 08 counts it (= the Overview: each stock
    against its own previous close), 1W and 1M from the day file's returns, with `of` = the group's stocks of the day so
    a card can say who was not counted (check 1 D-2, BD-6) */
export function audOf(c: Ctx, g: string, H: 'r1d' | 'r5d' | 'r1m'): M.Counts & { of: number; series: boolean } {
  const ms = rowsOf(c, g), s = H === 'r1d' ? M.aud1d(c.D.breadth(g), c.D.E) : null;
  return s ? { ...s, of: ms.length, series: true } : { ...M.aud(ms.map(x => x[H])), of: ms.length, series: false };
}
const HZL: Record<string, string> = { r1d: '1D', r5d: '1W', r1m: '1M' };
/** advancers, unchanged and decliners of a group over a Custom range (user decisions UD83-UD84, 2026-11-28, V11-V12): each
    of the group's stocks of the day against its own close on the session before the range, from its sector's stock file
    (ctx.ts stockReturns); a stock without both closes, or of no sector file (the market row's "Other" stocks), is not
    counted and `of` says so, as 1W and 1M do */
export function audRange(c: Ctx, g: string, ret: Map<string, M.N>): M.Counts & { of: number; series: false } {
  const ms = rowsOf(c, g);
  return { ...M.aud(ms.map(x => ret.get(x.t) ?? null)), of: ms.length, series: false };
}
/** a stored Custom range on this date: its sessions (base close, last session) and label, or null with the note of why */
export interface CRange { b: number; e: number; label: string; sessions: number }
export function rangeOn(c: Ctx, r: M.Range | null, dflt: string): { sp: CRange | null; note: string | null } {
  const D = c.D; if (!r) return { sp: null, note: null };
  const { s, note } = customSpan(D, r, dflt);
  return { sp: s ? { b: s.base, e: s.last, label: M.rangeLabel(D.dates[s.base], D.dates[s.last], D.ref), sessions: s.n } : null, note };
}
/** the stocks' returns over a range once every sector file is in (ready), or the state that holds the card back */
export function rangeRet(c: Ctx, sp: CRange): { state: 'ready'; ret: Map<string, M.N> } | { state: 'loading' | 'missing' | 'error' } {
  const all = allStocks(c);
  return all.state === 'ready' ? { state: 'ready', ret: stockReturns(c.D, all.files, sp.b, sp.e) } : all;
}
/** the period of Advancers and decliners: 1D, 1W or 1M (the series' counts, the day file's returns), or its Custom range
    (V11), which falls back to 1D with the card's note when this date cannot show it (check 1 RP-1) */
export function adPeriod(c: Ctx): { H: 'r1d' | 'r5d' | 'r1m' | 'C'; label: string; sp: CRange | null; note: string | null } {
  const S = c.S;
  if (S.adH === 'C') {
    const { sp, note } = rangeOn(c, S.adR, '1D');
    return sp ? { H: 'C', label: sp.label, sp, note } : { H: 'r1d', label: HZL.r1d, sp: null, note };
  }
  const H = (S.adH in HZL ? S.adH : 'r1d') as 'r1d' | 'r5d' | 'r1m';
  return { H, label: HZL[H], sp: null, note: null };
}

/* ===================== Breadth vs Price (logic.js L804-878) ===================== */
export const brH: Card = {
  id: 'brH', tab: 'br', cls: 'br-h',
  render(el, c) {
    const D = c.D, S = c.S, E = D.E, MS = S.bhM, SEL = brSel(c), lab = `EMA${MS}`, lo = 30, hi = 70, IH = D.IH;
    const bs = line(c, SEL, MS), FIRST = Math.max(1, bs.findIndex(x => x != null)), MIN = 20;
    const XS = S.bhX.filter(x => x !== SEL && (x === D.market || D.names.includes(x))).slice(0, 4), xs = XS.map(x => line(c, x, MS));
    const HID = new Set(S.bhHid.filter(x => x === '__px' || x === SEL || XS.includes(x)));
    // the visible sessions: a zoom or drag (stored as dates), a Custom range or a preset period. A level has no base: a
    // Custom range is shown from its first session and a preset of n sessions shows n sessions (check 1 BD-7)
    let v0: number, v1: number;
    const cs = S.bhP === 'C' && S.bhR ? customSpan(D, S.bhR, '6M', { level: true, first: FIRST }) : null, custom = cs?.s ?? null;
    if (S.bhV) { v0 = Math.max(FIRST, M.seriesEnd(D.dates, S.bhV[0])); v1 = Math.min(E, M.seriesEnd(D.dates, S.bhV[1])); if (v1 - v0 < MIN) { v0 = Math.max(FIRST, E - D.P('6M') + 1); v1 = E } }
    else if (custom) { v0 = Math.max(FIRST, custom.first); v1 = custom.last }
    else { v0 = Math.max(FIRST, E - D.P(S.bhP === 'C' ? '6M' : S.bhP) + 1); v1 = E }
    const now = bs[E], d5 = M.minus(now, bs[E - 5]);
    const today = M.dateIn(D.dates[E], D.ref);
    // EXEC-UI-CONSISTENCY decision 10: the shared legend above the chart; a click hides or shows a line (the chart alone drawn again)
    const legend = legendHtml([{ key: SEL, label: SEL === D.market ? D.market : D.short(SEL), color: bhc(D, SEL), on: !HID.has(SEL) }, ...XS.map(x => ({ key: x, label: x === D.market ? D.market : D.short(x), color: bhc(D, x), on: !HID.has(x) })),
      { key: '__px', label: W.brH.price(D.market), color: 'var(--text-3)', on: !HID.has('__px'), dash: true }], W.brH.legend);
    el.innerHTML = H3(W.brH.title, W.brH.sub(SEL === D.market ? null : D.short(SEL), lab, D.market),
      `<span class="sgrp"><span class="plab">${esc(W.brH.show)}</span><button class="bms" type="button" data-show aria-haspopup="true" aria-expanded="false" aria-label="${esc(W.brH.showAria([SEL, ...XS].map(x => who(c, x))))}"><span class="bmn">${esc(who(c, SEL))}</span>${XS.length ? `<span class="bmc">+${XS.length}</span>` : ''}<svg class="ic ic-sm"><use href="#i-chev"/></svg></button></span>`
      + SEG('m', W.brH.above, [[50, 'EMA50'], [200, 'EMA200']], MS) + SEG('p', W.brH.period, periodOpts(['3M', '6M', '1Y', 'C']), presetOn()), c.win ? null : 'brH')
      + `<div class="bhk"><b>${now == null ? '—' : Math.round(now) + '%'}</b><span>${esc(W.brH.head(lab, today))}${d5 == null ? '' : ` · <span class="${M.cls(d5, 1)}">${M.ppx(d5, 1)} pp</span> ${esc(W.brH.vs5)}`}</span></div><div class="bhl">${legend}</div>`
      + `<div class="bhc bz" data-chart tabindex="0" aria-label="${esc(W.brH.aria(lab))}"></div>`
      + `<div class="lgd"><span>${esc(W.brH.foot(hi, lo, c.example))}</span>${S.bhV ? '' : rangeNote(cs?.note ?? null)}<span class="vw r"><span class="ph" aria-hidden="true">${esc(longestOf(`${M.rangeLabel(D.dates[FIRST], D.dates[E], D.ref)}${DOT}${W.sessions(E - FIRST + 1)}`))}</span><span data-range>${esc(`${M.rangeLabel(D.dates[v0], D.dates[v1], D.ref)}${DOT}${W.sessions(v1 - v0 + 1)}`)}</span></span></div>`;
    function presetOn() { if (S.bhV) return ''; if (S.bhP === 'C') return custom ? 'C' : '6M'; return S.bhP }
    wireLegend($('.bhl', el), (h, on) => { if (on) HID.delete(h); else HID.add(h); S.bhHid = [...HID]; draw(); if (lastP) hover(...lastP); c.save?.() });
    onSeg(el, 'm', v => { S.bhM = +v as 50 | 200; S.bdS = []; c.redraw() });
    onSeg(el, 'p', (v, btn) => { if (v === 'C') { customRange(c, btn, S.bhR, r => { S.bhP = 'C'; S.bhR = r; S.bhV = null }, { min: MIN, level: true, first: FIRST }); return } S.bhP = v; S.bhV = null; c.redraw() });
    // Show: one list of the lines on the chart (at most 5); the main line (ink) is the tab's selection
    const all = [SEL, ...XS], full = all.length >= 5, ba = $('[data-show]', el);
    const pop = document.createElement('div');
    pop.className = 'bxp pop'; pop.setAttribute('role', 'group'); pop.setAttribute('aria-label', W.brH.showAria(all.map(x => who(c, x)))); pop.hidden = true;
    pop.innerHTML = `<div class="bxh">${esc(W.brH.showHead(all.length))}</div>${[D.market, ...D.names].map(n => {
      const on = all.includes(n), mn = n === SEL, k = XS.indexOf(n), dis = (!on && full) || (mn && all.length === 1);
      return `<label class="${dis && !on ? 'dis' : ''}${mn ? ' mn' : ''}"><input type="checkbox" value="${esc(n)}"${on ? ' checked' : ''}${dis ? ' disabled' : ''}><span class="bxn">${esc(who(c, n))}</span><span class="bmb">${mn ? `<span class="bmt">${esc(W.brH.main)}</span>` : on ? `<button type="button" class="bmm" data-m="${esc(n)}">${esc(W.brH.setMain)}</button>` : ''}</span><i class="bsw" style="background:${on ? bhc(D, n) : 'transparent'}"></i></label>`;
    }).join('')}<div class="bxf">${esc(W.brH.showFoot)}</div>`;
    el.appendChild(pop);
    let offEsc: (() => void) | null = null;
    const place = () => { const r = ba.getBoundingClientRect(), G = 8, w = pop.offsetWidth; pop.style.left = Math.max(G, Math.min(r.left, innerWidth - w - G)) + 'px'; const top = r.bottom + 6; pop.style.top = top + 'px'; pop.style.maxHeight = Math.max(160, innerHeight - top - G) + 'px'; scrollCues(pop) };
    const open = (o: boolean) => {
      pop.hidden = !o; ba.setAttribute('aria-expanded', String(o)); offEsc?.(); offEsc = null;
      if (o) { place(); offEsc = escPush(() => { if (pop.hidden || !pop.isConnected) return false; open(false); ba.focus(); return true }) }
    };
    if ((c as any)._showOpen) { open(true); (c as any)._showOpen = false }
    ba.onclick = e => { e.stopPropagation(); open(pop.hidden) };
    const reopen = () => { (c as any)._showOpen = true };
    $$('input', pop).forEach(i => (i.onchange = () => {
      const n = (i as HTMLInputElement).value;
      reopen();
      if ((i as HTMLInputElement).checked) { S.bhX = [...XS, n]; c.redraw(); return }
      if (n === SEL) { const nx = XS[0] || D.market; S.bhX = XS.slice(1); brSet(c, nx); return }
      S.bhX = XS.filter(x => x !== n); c.redraw();
    }));
    $$('.bmm', pop).forEach(b => (b.onclick = e => { e.preventDefault(); e.stopPropagation(); const n = b.dataset.m as string; S.bhX = [SEL, ...XS.filter(x => x !== n)]; reopen(); brSet(c, n) }));
    pop.onkeydown = e => { if (e.key === 'Escape') { e.stopPropagation(); open(false); ba.focus() } };
    outside(el, e => { if (!pop.hidden && !pop.contains(e.target as Node) && !ba.contains(e.target as Node)) open(false) });
    const box = $('[data-chart]', el), rng = $('[data-range]', el);
    /* W4 (handoff v2 1C, UD113 A): the chart's window. x = the sessions shown (over the whole history, FIRST..E, at least
       MIN of them; kept as dates in S.bhV, the period buttons when it is not set), y = the breadth axis (0-100 % at full),
       r = the price axis (fitted to the sessions shown unless the user stretched it). The wheel zooms the dates at the
       pointer only inside the chart's zones, Shift + wheel moves along them, a drag pans, a drag on an axis stretches it,
       a double-click on an axis resets it, Reset zoom goes back to the period. Inside the plot a free crosshair: the value at
       the pointer on each axis, the date of the nearest session. */
    const F: DWin = { x0: FIRST, x1: E, y0: 0, y1: 100, r0: 0, r1: 1 };
    const z = dateView('brH' + (c.win ? ':w' : ''), `${SEL}|${MS}|${XS.join(',')}`, F);
    z.x0 = v0; z.x1 = v1;
    let g: { L: number; R: number; T: number; B: number; H: number; X(i: number): number; Y(v: number): number; YP(v: number): number; ax: AxLayer } | null = null, rFull = true;
    const yDef = () => Math.abs(z.y0) < 1e-9 && Math.abs(z.y1 - 100) < 1e-9;
    const draw = () => {
      const Wd = box.clientWidth - 32, H = box.clientHeight; if (Wd <= 0 || H <= 0) return;
      const a0 = Math.max(FIRST, Math.floor(z.x0)), a1 = Math.min(E, Math.ceil(z.x1)), L = 40, R = Wd - 52, T = 4, B = H - 18;
      const X = (i: number) => L + ((i - z.x0) / Math.max(1e-9, z.x1 - z.x0)) * (R - L), Y = (y: number) => T + ((z.y1 - y) / (z.y1 - z.y0)) * (B - T);
      let plo = Infinity, phi = -Infinity;
      for (let i = Math.max(FIRST, Math.round(z.x0)); i <= Math.min(E, Math.round(z.x1)); i++) if (IH[i] != null) { plo = Math.min(plo, IH[i] as number); phi = Math.max(phi, IH[i] as number) }
      const ppd = (phi - plo) * 0.06 || 1, ptk = M.ticks(plo - ppd, phi + ppd, 4);
      if (Number.isFinite(plo)) { F.r0 = Math.min(plo - ppd, ptk[0]); F.r1 = Math.max(phi + ppd, ptk[ptk.length - 1]) }
      // UD188 (CHART_INTERACTIONS.md C4): a stretched price axis may go three spans past the prices in view either way
      if (rFull || z.r0 == null || z.r1 == null) { z.r0 = F.r0; z.r1 = F.r1 } else[z.r0, z.r1] = clampWin(z.r0, z.r1, ...widen(F.r0 as number, F.r1 as number));
      const q0 = z.r0 as number, q1 = z.r1 as number, YP = (v: number) => T + ((q1 - v) / (q1 - q0)) * (B - T);
      const yFull = yDef(), yt = yFull ? { out: [0, 25, 50, 75, 100], st: 25 } : winTicks(z.y0, z.y1, 4), ydp = yFull ? 0 : stepDecimals(yt.st);
      const rt = rFull ? { out: ptk.filter(t => t >= q0 && t <= q1), st: 0 } : winTicks(q0, q1, 4);
      const pth = (a: M.N[], y: (v: number) => number) => { let s2 = '', pen = false; for (let i = a0; i <= a1; i++) { const v = a[i]; if (v == null) { pen = false; continue } s2 += (pen ? 'L' : 'M') + X(i).toFixed(1) + ' ' + y(v).toFixed(1); pen = true } return s2 };
      const pa = Math.ceil(z.x0 - 1e-9), pb = Math.floor(z.x1 + 1e-9), picks = [0, 1, 2, 3].map(k => Math.round(pa + (k / 3) * (pb - pa))), labs = M.axisDates(D.dates.slice(pa, pb + 1), picks.map(i => i - pa));
      const cid = `bh${Math.random().toString(36).slice(2, 8)}`;
      let o = `<defs><clipPath id="${cid}"><rect x="${L}" y="${T}" width="${R - L}" height="${B - T}"/></clipPath></defs><g clip-path="url(#${cid})"><rect x="${L}" y="${Y(100)}" width="${R - L}" height="${Y(hi) - Y(100)}" fill="color-mix(in srgb,var(--up) 7%,transparent)"/><rect x="${L}" y="${Y(lo)}" width="${R - L}" height="${Y(0) - Y(lo)}" fill="color-mix(in srgb,var(--down) 7%,transparent)"/></g>`
        + yt.out.filter(y => y >= z.y0 - 1e-9 && y <= z.y1 + 1e-9).map(y => `<line x1="${L}" x2="${R}" y1="${Y(y)}" y2="${Y(y)}" stroke="${Math.abs(y - 50) < 1e-9 ? 'var(--chart-base)' : 'var(--chart-grid)'}"/><text class="ax" data-ax="yl" x="${L - 6}" y="${Y(y) + 3.5}" text-anchor="end">${y.toFixed(ydp)}%</text>`).join('')
        + (Number.isFinite(plo) ? rt.out.map(t => `<text class="ax" data-ax="yr" x="${R + 6}" y="${YP(t) + 3.5}">${M.num(t, rFull ? 0 : stepDecimals(rt.st))}</text>`).join('') : '') + `<line x1="${R}" x2="${R}" y1="${T}" y2="${B}" stroke="var(--border)"/>`
        + `<g clip-path="url(#${cid})">` + (HID.has('__px') || !Number.isFinite(plo) ? '' : `<path d="${pth(IH, YP)}" fill="none" stroke="var(--text-3)" stroke-width="1.2" stroke-dasharray="4 3" stroke-linejoin="round"/>`);
      const mk = S.bhMk ? D.dates.indexOf(S.bhMk) : -1;
      if (mk >= z.x0 - 1e-9 && mk <= z.x1 + 1e-9 && bs[mk] != null) { const x = X(mk), y = Y(bs[mk] as number); o += `<line x1="${x}" x2="${x}" y1="4" y2="${B}" stroke="var(--text)"/><line x1="${L}" x2="${R}" y1="${y}" y2="${y}" stroke="var(--text)" stroke-dasharray="3 3"/><circle cx="${x}" cy="${y}" r="4.5" fill="var(--text)" stroke="var(--surface)" stroke-width="1.5"/><text class="ax" x="${L + 4}" y="${y - 5}" style="fill:var(--text);font-weight:700">${(bs[mk] as number).toFixed(1)}%</text>` }
      o += xs.map((a, k) => (HID.has(XS[k]) ? '' : `<path d="${pth(a, Y)}" fill="none" stroke="${bhc(D, XS[k])}" stroke-width="1.4" stroke-linejoin="round"/>`)).join('')
        + (HID.has(SEL) ? '' : `<path d="${pth(bs, Y)}" fill="none" stroke="${bhc(D, SEL)}" stroke-width="1.9" stroke-linejoin="round"/>`)
        + `<circle class="hd" r="3.5" fill="var(--text)" stroke="var(--surface)" stroke-width="1.5" display="none"/></g>`
        + picks.map((i, k) => `<text class="ax" data-ax="x" x="${X(i)}" y="${H - 4}" text-anchor="${k === 0 ? 'start' : k === 3 ? 'end' : 'middle'}">${esc(labs[k])}</text>`).join('');
      const sv = putSvg(box, `<svg width="${Wd}" height="${H}" aria-hidden="true">${o}</svg>`);
      g = { L, R, T, B, H, X, Y, YP, ax: axHover(sv, [L, R]) };
      const sa = Math.round(z.x0), sb = Math.round(z.x1);
      viewText(rng, `${M.rangeLabel(D.dates[sa], D.dates[sb], D.ref)}${DOT}${W.sessions(sb - sa + 1)}`);
    };
    box.dataset.ownTip = '';
    const keep = (a: number, b: number) => { S.bhV = [D.dates[a], D.dates[b]] };
    const unpress = () => $$('[data-seg=p] button', el).forEach(x => { x.classList.remove('on'); x.setAttribute('aria-pressed', 'false') });
    /** the keyboard's steps (+, −, ← and →) move whole sessions */
    const set = (a: number, b: number) => {
      const span = Math.max(MIN, Math.min(E - FIRST, b - a)); a = Math.round(a); b = a + Math.round(span);
      if (b > E) { b = E; a = E - Math.round(span) }
      if (a < FIRST) { a = FIRST; b = a + Math.round(span) }
      if (a === v0 && b === v1) return;
      v0 = a; v1 = b; z.x0 = a; z.x1 = b; keep(v0, v1); draw(); unpress(); zoomSync(box);
    };
    const zoom = (f: number, cx: number) => { const span = v1 - v0, ns = Math.max(MIN, Math.min(E - FIRST, span * f)), t = (cx - v0) / (span || 1); set(cx - t * ns, cx - t * ns + ns) };
    let lastP: [number, number] | null = null;
    const hide = () => { lastP = null; g?.ax.hide(); $('circle.hd', box)?.setAttribute('display', 'none'); tipHide() };
    const hover = (mx: number, my: number) => {
      if (!g) return; lastP = [mx, my];
      const i = Math.max(Math.ceil(z.x0 - 1e-9), Math.min(Math.floor(z.x1 + 1e-9), Math.round(z.x0 + ((mx - g.L) / (g.R - g.L)) * (z.x1 - z.x0))));
      const fr = (g.B - my) / (g.B - g.T), yv = z.y0 + fr * (z.y1 - z.y0), pv = (z.r0 as number) + fr * ((z.r1 as number) - (z.r0 as number));
      const chips: Chip[] = [{ ax: 'yl', x: g.L - 6, y: my + 3.5, a: 'end', t: yv.toFixed(1) + '%' }, { ax: 'x', x: mx, y: g.H - 4, a: 'middle', t: M.tagDate(D.dates[i]) }];
      if (!HID.has('__px') && Number.isFinite(pv)) chips.push({ ax: 'yr', x: g.R + 6, y: my + 3.5, a: 'start', t: M.price(pv) });
      g.ax.show({ lines: [[mx, g.T, mx, g.B], [g.L, my, g.R, my]], chips });
      const vd = $('circle.hd', box);
      if (!HID.has(SEL) && bs[i] != null) { vd.setAttribute('cx', String(g.X(i))); vd.setAttribute('cy', String(g.Y(bs[i] as number))); vd.removeAttribute('display') }      // the read-out's first line
      else vd.setAttribute('display', 'none');
      const px = SEL === D.market ? IH : D.sec(SEL), chg = M.retAt(px, v0, i), s2 = (box.querySelector(':scope > svg') as SVGSVGElement).getBoundingClientRect(), ev = { clientX: s2.left + mx, clientY: s2.top + my }, gg = g;
      tipShow(`<span class="d">${esc(M.dateLabel(D.dates[i], true, true))}</span><div class="r"><i style="background:${bhc(D, SEL)}"></i><span>${esc(who(c, SEL))}</span><b>${M.pct(bs[i], 1).replace('+', '')}</b></div>${XS.map((x, k) => `<div class="r"><i style="background:${bhc(D, x)}"></i><span>${esc(who(c, x))}</span><b>${M.pct(xs[k][i], 1).replace('+', '')}</b></div>`).join('')}<div class="r"><span>${esc(SEL === D.market ? D.market : W.rsL.index(D.short(SEL)))}</span><b>${M.num(px[i])} <span class="${M.cls(chg, 1)}">${M.pct(chg, 1)}</span></b></div>${SEL !== D.market ? `<div class="r"><span>${esc(D.market)}</span><b>${M.num(IH[i])}</b></div>` : ''}<div class="r"><span class="muted">${esc(W.brH.zone(bs[i], hi, lo))}</span></div>`, ev, { left: s2.left + gg.L, top: s2.top + gg.T, right: s2.left + gg.R, bottom: s2.top + gg.B });
    };
    // the default view is 0-100 % on the left and the prices in view on the right, exactly: an axis stretched wider is not it
    const yrFull = () => yDef();
    dateZoom(box, {
      view: () => ({ z, F }), svg: () => box.querySelector(':scope > svg') as SVGSVGElement | null,
      plot: () => (g ? { L: g.L, R: g.R, T: g.T, B: g.B } : { L: 0, R: 0, T: 0, B: 0 }), min: { x: MIN, r: 4 }, reset: W.zoom.reset, gestures: !c.example,
      paint: () => {
        rFull = z.r0 == null || F.r0 == null || (Math.abs((z.r0 as number) - (F.r0 as number)) < 1e-9 && Math.abs((z.r1 as number) - (F.r1 as number)) < 1e-9);
        draw(); if (lastP) hover(...lastP);
      },
      hover: (mx, my) => { hover(mx, my) }, leave: hide,
      commit: () => { const a = Math.round(z.x0), b = Math.round(z.x1); if (a !== v0 || b !== v1) { v0 = a; v1 = b; keep(a, b); unpress() } },
      atDefault: () => !S.bhV && yrFull() && rFull,
      toDefault: () => { z.y0 = 0; z.y1 = 100; rFull = true; S.bhV = null; c.redraw() },
    });
    if (!c.example) {
      box.onkeydown = e => {
        const cc = (v0 + v1) / 2, sh = Math.max(1, Math.round((v1 - v0) / 10));
        if (e.key === '+' || e.key === '=') zoom(1 / 1.25, cc); else if (e.key === '-' || e.key === '_') zoom(1.25, cc); else if (e.key === 'ArrowLeft') set(v0 - sh, v1 - sh); else if (e.key === 'ArrowRight') set(v0 + sh, v1 + sh); else return;
        e.preventDefault();
      };
    }
    requestAnimationFrame(() => { draw(); zoomSync(box) });
  },
  detail(c): Detail {
    const D = c.D, S = c.S, SEL = brSel(c), MS = S.bhM, px = SEL === D.market ? D.IH : D.sec(SEL), bs = line(c, SEL, MS), rows: any[] = [];
    for (let i = D.E; i > Math.max(0, D.E - 60); i--) rows.push({ i, name: M.dateLabel(D.dates[i], false, true), c: px[i], r: M.retAt(px, i - 1, i), b: bs[i], db: M.minus(bs[i], bs[i - 1]), d5: M.minus(bs[i], bs[i - 5]) });
    return {
      title: W.brH.dTitle(who(c, SEL)), sub: W.brH.dSub(rows.length, MS), ctl: SEL_SECTOR(c, SEL, true), onSel: v => brSet(c, v),
      cols: [{ k: 'i', l: W.col.date, num: true, f: (_v, r) => r.name }, { k: 'c', l: W.col.close, num: true, f: v => M.num(v) }, { k: 'r', l: '1D', num: true, tone: true, f: v => M.pct(v) },
             { k: 'b', l: `> EMA${MS}`, num: true, f: v => v.toFixed(1) + '%' }, { k: 'db', l: W.col.d('1D'), num: true, tone: true, f: v => M.pp(v, 1) }, { k: 'd5', l: W.col.d('5D'), num: true, tone: true, f: v => M.pp(v, 1) }],
      rows, sort: { k: 'i', dir: -1 }, onRow: r => { S.bhMk = S.bhMk === D.dates[r.i] ? null : D.dates[r.i]; c.redraw() }, isSel: r => D.dates[r.i] === S.bhMk,
      read: W.brH.read, ex: r => W.brH.ex(r.name, r.b, MS, r.d5),
    };
  },
};

/* ===================== Breadth Heatmap Table (logic.js L894-925) ===================== */
const EXTRA = ([50, 200] as const).flatMap(ms => ([[3, '3D'], [5, '1W'], [20, '1M']] as [number, string][]).map(([n, hz]) => ({ k: `${ms}_${n}`, ms, n, hz, dup: ms === 50 && n === 5 })));
/** the figures of the Breadth heatmap table: its columns and a row per group (every sector, and the market as `all`).
    The "Up <range>" column (user decision UD84 "2A", 2026-11-28, V12) comes after Up 1M, over the range the viewer picks
    with the Custom popover (`btU`); it is not shown until a range is picked (a column of "Set a range" cells would repeat
    one sentence on twelve rows and take its width on a phone: the control in the header says it instead). Its cells stay
    empty (`uC` null, `wait` the state), never half counted, until the eleven sectors' stock files are in; Δ EMA50 stays 1W */
export function breadthTable(c: Ctx) {
  const D = c.D, S = c.S, E = D.E;
  const UR = rangeOn(c, S.btU, ''), usp = UR.sp, ur = usp ? rangeRet(c, usp) : null, uret = ur && ur.state === 'ready' ? ur.ret : null;
  const COLS: [string, string, keyof M.Row | 'C' | null][] = [['u1', W.col.up('1D'), 'r1d'], ['u5', W.col.up('1W'), 'r5d'], ['u21', W.col.up('1M'), 'r1m'], ...(usp ? [['uC', W.col.up(M.rangeShort(D.dates[usp.b], D.dates[usp.e], D.ref)), 'C'] as [string, string, 'C']] : []), ['e50', '>\u00a0EMA50', null], ['e200', '>\u00a0EMA200', null]];   // ">" never alone on a line (check 3 SB-1)
  const agg = (g: string) => {
    const ms = rowsOf(c, g), o: any = { nm: g, sn: g === D.market ? W.allShort(D.market) : D.short(g), N: ms.length, cnt: {}, den: {}, of: {} };
    for (const [k, , f] of COLS) {
      if (f === 'C') { if (!uret) { o[k] = null; continue } const a = audRange(c, g, uret); o.cnt[k] = a.u; o.den[k] = a.N; o.of[k] = a.of; o[k] = M.share(a.u, a.N) }
      else if (f) { const a = audOf(c, g, f as 'r1d' | 'r5d' | 'r1m'); o.cnt[k] = a.u; o.den[k] = a.N; o.of[k] = a.series ? null : a.of; o[k] = M.share(a.u, a.N) }
      else { const s = M.flagShare(ms.map(x => (k === 'e50' ? x.e50 : x.e200))); o.cnt[k] = s.a; o.den[k] = s.n; o[k] = s.p }
    }
    const bl = line(c, g, 50); o.dl = M.minus(bl[E], bl[E - 5]);
    EXTRA.forEach(x => { const l = line(c, g, x.ms); o['x_' + x.k] = M.minus(l[E], l[E - x.n]) });
    return o;
  };
  return { COLS, rows: D.names.map(agg), all: agg(D.market), usp, wait: usp && !uret ? (ur as { state: 'loading' | 'missing' | 'error' }).state : null, note: S.btU && !usp ? W.brT.upNone : UR.note };
}
export const brT: Card = {
  id: 'brT', tab: 'br', cls: 'br-t',
  render(el, c) {
    const D = c.D, S = c.S, CNT = S.btC, E = D.E, DEF: M.SortKey = { k: 'e50', dir: -1 };
    const { COLS, rows, all, usp, wait, note: unote } = breadthTable(c), ur = wait ? { state: wait } : null, uret = !wait;
    const XS = c.win ? EXTRA.filter(x => S.btX.includes(x.k)) : [];
    const SK = (S.btTS = M.sortKeep(S.btTS, k => ['sn', 'N', 'dl', ...COLS.map(x => x[0]), ...XS.map(x => 'x_' + x.k)].includes(k)));
    M.sortBy(rows, SK, DEF);
    const LAB: Record<string, string> = { sn: W.col.sector, N: W.col.stocks, dl: W.brT.dl, ...Object.fromEntries(COLS.map(x => [x[0], x[1]])), ...Object.fromEntries(XS.map(x => ['x_' + x.k, W.brT.dx(x.ms, x.hz)])) };
    const NA = na(W.brT.na), hzOf: Record<string, string> = { u1: '1D', u5: '1W', u21: '1M', ...(usp ? { uC: usp.label } : {}) };
    const WAIT = !usp || uret ? '' : `<span class="na" data-tip="${esc(esc(ur?.state === 'loading' ? W.brT.upLoading : ur?.state === 'missing' ? W.brT.upMissing(usp.label) : W.brT.upFailed(usp.label)))}" role="img" aria-label="${esc(ur?.state === 'loading' ? W.brT.upLoading : W.brT.na)}">${ur?.state === 'loading' ? '…' : '—'}</span>`;
    const hc = (v: M.N, n: number, N: number, gap: boolean, of: number | null, k: string, why = '') => (k === 'uC' && WAIT ? `<td class="hc">${WAIT}</td>` : v == null ? `<td class="hc${gap ? ' gap' : ''}">${NA}</td>` : `<td class="hc${gap ? ' gap' : ''}" style="${heat(v, 50, 50, 0)}" data-tip="${esc(W.brT.cellTip(n, N, v, of, hzOf[k] ?? null, why))}">${CNT === 'cnt' ? `${n}<small>/${N}</small>` : Math.round(v) + '%'}</td>`);
    const dcell = (v: M.N, gap: boolean) => (v == null ? `<td class="hc${gap ? ' gap' : ''}">${NA}</td>` : `<td class="hc${gap ? ' gap' : ''}" style="${heat(v, 25, 0, 0)}">${M.ppx(v, 0)} pp</td>`);
    // the market row's Custom cell says why its stocks without an IDX-IC sector are not counted (they have no stock file)
    const row = (r: any, isAll: boolean) => `<tr class="${isAll ? 'all' : ''}${!isAll && isSel(c, r.nm) ? ' on' : ''}" data-n="${esc(r.nm)}" role="button" tabindex="0"><td class="l"><b${isAll && D.other ? ` data-tip="${esc(esc(W.brT.other(D.market, D.other)))}"` : ''}>${esc(r.sn)}</b></td><td>${r.N}</td>${COLS.map(([k]) => hc(r[k], r.cnt[k], r.den[k], k === 'e50', r.of[k], k, k === 'uC' && isAll && D.other ? W.brT.otherC(D.other) : '')).join('')}${dcell(r.dl, true)}${XS.map((x, j) => dcell(r['x_' + x.k], j === 0)).join('')}</tr>`;
    const th = (k: string, lab: string, cl = '', tip = '') => sortTh(SK, k, esc(lab), cl, tip, { def: DEF });
    const add = c.win ? `<span class="btx"><button class="btn sm" type="button" data-add aria-haspopup="true" aria-expanded="false">${esc(W.brT.addCol(XS.length))}</button><span class="btxp pop" role="group" aria-label="${esc(W.brT.addAria)}" hidden><span class="btxh">${esc(W.brT.addHead)}</span>${([50, 200] as const).map(ms => `<span class="btxr"><b>EMA${ms}</b>${EXTRA.filter(x => x.ms === ms).map(x => `<label><input type="checkbox" value="${x.k}"${XS.includes(x) ? ' checked' : ''}${x.dup ? ` disabled title="${esc(W.brT.shown)}"` : ''}>${x.hz}</label>`).join('')}</span>`).join('')}</span></span>` : '';
    // "Up over [Custom…]" before a range; "Up over [3 Sep – 26 Nov] [×]" with one (the dates reopen the popover)
    const up = `<span class="sgrp"><span class="plab">${esc(W.brT.upOver)}</span>${usp ? `<button class="btn sm" type="button" data-ur aria-haspopup="dialog" aria-expanded="false" title="${esc(W.brT.upChange(usp.label))}">${esc(usp.label)}</button><button class="iconbtn sm" type="button" data-urx aria-label="${esc(W.brT.upRemove(usp.label))}" title="${esc(W.brT.upRemove(usp.label))}"><svg class="ic ic-sm"><use href="#i-x"/></svg></button>` : `<button class="btn sm" type="button" data-ur aria-haspopup="dialog" aria-expanded="false" title="${esc(W.brT.upPickTip)}">${esc(W.brT.upPick)}</button>`}</span>`;
    const foot = usp && !uret ? (ur?.state === 'loading' ? W.brT.upLoadingFoot(usp.label) : ur?.state === 'missing' ? W.brT.upMissing(usp.label) : W.brT.upFailed(usp.label)) : '';
    el.innerHTML = H3(W.brT.title, W.brT.sub, add + up + SEG('c', W.brT.show, [['pct', '%'], ['cnt', W.brT.count]], CNT), c.win ? null : 'brT')
      + `<div class="tbl-wrap" data-scroll="x" data-sticky="1" data-scroll-key="${COLS.length + XS.length}"><table class="tbl padat${usp ? ' w-up' : ''}"><colgroup><col class="c-nm"><col>${COLS.map(([k, l]) => (k === 'uC' ? `<col class="c-up${/'\d\d/.test(l) ? ' y' : ''}">` : k === 'e200' ? '<col class="c-e2">' : '<col>')).join('')}${'<col>'.repeat(1 + XS.length)}</colgroup><thead><tr>${th('sn', LAB.sn, 'l')}${th('N', LAB.N)}${COLS.map(([k, l]) => th(k, l, k === 'e50' ? 'gap' : '', k === 'uC' ? W.brT.upTip : W.brT.colTip(k))).join('')}${th('dl', LAB.dl, 'gap', W.brT.dlTip)}${XS.map((x, j) => th('x_' + x.k, LAB['x_' + x.k], j ? '' : 'gap', W.brT.dxTip(x.ms, x.hz))).join('')}</tr></thead><tbody>${row(all, true)}${rows.map(r => row(r, false)).join('')}</tbody></table></div>`
      + `<div class="lgd">${sortLine(SK, k => LAB[k] || k)}<span>${esc(W.brT.foot)}</span>${foot ? `<span${ur?.state === 'loading' ? ' role="status"' : ''}>${esc(foot)}</span>` : ''}${rangeNote(unote)}<span class="sp"></span><span>${esc(M.dateIn(D.dates[E], D.ref))}</span></div>`;
    onSeg(el, 'c', v => { S.btC = v; c.redraw() });
    ($('[data-ur]', el) as HTMLElement).onclick = e => customRange(c, e.currentTarget as HTMLElement, S.btU, r => { S.btU = r });
    const rx = $('[data-urx]', el) as HTMLElement | null;
    // the column removed: the focus goes to the "Custom…" button that took its place
    if (rx) rx.onclick = () => { S.btU = null; S.btTS = S.btTS.filter(x => x.k !== 'uC'); c.redraw(); ($('[data-ur]', el) as HTMLElement | null)?.focus({ preventScroll: true }) };
    sortWire(el, SK, k => { S.btTS = k; c.redraw() }, { def: DEF, text: k => k === 'sn', sel: 'th[data-k]' });
    $$('tbody tr[data-n]', el).forEach(r => {
      const go = () => brSet(c, r.dataset.n as string);
      r.onclick = go; r.onkeydown = e => { if ((e.key === 'Enter' || e.key === ' ') && e.target === r) { e.preventDefault(); go() } };
    });
    if (c.win) {
      let offEsc: (() => void) | null = null;
      const pop = $('.btxp', el), b = $('[data-add]', el), open = (o: boolean) => {
        pop.hidden = !o; b.setAttribute('aria-expanded', String(o)); offEsc?.(); offEsc = null;
        if (o) offEsc = escPush(() => { if (pop.hidden || !pop.isConnected) return false; open(false); b.focus(); return true });
      };
      if ((c as any)._addOpen) { open(true); (c as any)._addOpen = false }
      b.onclick = e => { e.stopPropagation(); open(pop.hidden) };
      $$('input', pop).forEach(i => (i.onchange = () => { S.btX = $$<HTMLInputElement>('input:checked', pop).map(x => x.value); (c as any)._addOpen = true; c.redraw() }));
      pop.onkeydown = e => { if (e.key === 'Escape') { e.stopPropagation(); open(false); b.focus() } };
      outside(el, e => { if (!pop.hidden && !(e.target as Element).closest('.btx')) open(false) });
    }
  },
  detail(c): Detail {
    const D = c.D, E = D.E, f = (g: string) => { const a = line(c, g, 50), b = line(c, g, 200); return { a0: a[E], a5: M.minus(a[E], a[E - 5]), a21: M.minus(a[E], a[E - D.P('1M')]), b0: b[E], b5: M.minus(b[E], b[E - 5]), b21: M.minus(b[E], b[E - D.P('1M')]) } };
    const rows = [{ nm: D.market, name: W.all(D.market), ...f(D.market) }, ...D.names.map(nm => ({ nm, name: D.short(nm), ...f(nm) }))];
    const pc = (v: number) => v.toFixed(1) + '%';
    return {
      title: W.brT.dTitle, sub: W.brT.dSub,
      cols: [{ k: 'name', l: W.col.sector }, { k: 'a0', l: '> EMA50', num: true, f: pc }, { k: 'a5', l: W.col.d('1W'), num: true, tone: true, f: v => M.pp(v, 1) }, { k: 'a21', l: W.col.d('1M'), num: true, tone: true, f: v => M.pp(v, 1) },
             { k: 'b0', l: '> EMA200', num: true, f: pc }, { k: 'b5', l: W.col.d('1W'), num: true, tone: true, f: v => M.pp(v, 1) }, { k: 'b21', l: W.col.d('1M'), num: true, tone: true, f: v => M.pp(v, 1) }],
      rows, sort: { k: 'a5', dir: -1 }, onRow: r => brSet(c, r.nm), isSel: r => r.nm !== D.market && r.nm === brSel(c),
      read: W.brT.read, ex: r => W.brT.ex(r.name, r.a0, r.a5),
    };
  },
};

/* ===================== Breadth by sector (logic.js L735-746) ===================== */
export const brA: Card = {
  id: 'brA', tab: 'br', cls: 'br-a',
  render(el, c) {
    const D = c.D, S = c.S, Md = S.brM, ih5 = M.ret(D.IH, D.E, D.P('1W'));
    const rows = D.names.map(nm => {
      const ms = rowsOf(c, nm);
      if (Md === 'ema') { const s = M.flagShare(ms.map(x => x.e50)); return { nm, a: s.a, n: s.n, v: s.p } }
      const k = ms.filter(x => x.r5d != null), a = Md === 'ihsg' ? k.filter(x => ih5 != null && (x.r5d as number) > ih5).length : k.filter(x => (x.r5d as number) > 0).length;
      return { nm, a, n: k.length, v: M.share(a, k.length) };
    }).filter(r => r.v != null).sort((a, b) => (b.v as number) - (a.v as number)) as { nm: string; a: number; n: number; v: number }[];
    el.innerHTML = H3(W.brA.title, W.brA.sub(Md, M.pct(ih5), D.market, M.dateLabel(D.dates[D.E])), SEG('m', W.brA.measure, [['ema', '% > EMA50'], ['ihsg', `% > ${D.market} 5D`], ['pos', '% > 0% 5D']], Md), c.win ? null : 'brA')
      + `<div class="tb"><div class="dots"><div class="r ax"><span></span><div class="tk"><em style="left:0">0%</em><em style="left:50%">50%</em><em style="left:100%">100%</em></div><b></b></div>`
      + rows.map(r => `<div class="r${isSel(c, r.nm) ? ' pk' : ''}" data-n="${esc(r.nm)}" role="button" tabindex="0" aria-pressed="${isSel(c, r.nm)}" data-tip="${esc(`<b>${esc(r.nm)}</b><br>${esc(W.brA.tip(r.a, r.n, r.v.toFixed(1), Md, M.pct(ih5), D.market))}`)}"><span>${esc(D.short(r.nm))}</span><div class="tk"><i class="fill" style="width:${r.v}%"></i><i class="d${r.v >= 50 ? ' p' : ' n'}" style="left:${r.v}%"></i></div><b>${Math.round(r.v)}%</b></div>`).join('')
      + `</div></div><div class="lgd"><span>${esc(W.brA.foot)}</span></div>`;
    onSeg(el, 'm', v => { S.brM = v; c.redraw() });
    $$('.dots .r[data-n]', el).forEach(r => {
      const go = () => brSet(c, r.dataset.n as string);
      r.onclick = go; r.onkeydown = e => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); go() } };
    });
  },
  detail(c): Detail {
    const D = c.D, SEL = brSel(c), tg = (v: 0 | 1 | null) => (v == null ? '—' : `<span class="tag ${v ? 'pos' : 'neg'}">${esc(v ? W.above : W.below)}</span>`);
    const rows = rowsOf(c, SEL).map(x => ({ ...x, name: x.t, a: x.e50, ah: tg(x.e50), b: x.e200, bh: tg(x.e200) }));
    return {
      title: W.brA.dTitle(who(c, SEL)), sub: W.brA.dSub(rows.filter(r => r.a === 1).length, rows.length, rows.filter(r => r.b === 1).length), ctl: SEL_SECTOR(c, SEL, true), onSel: v => brSet(c, v), search: W.search.stock,
      cols: [{ k: 'name', l: W.col.ticker, b: true, term: true }, { k: 'a', l: '> EMA50', html: 'ah' }, { k: 'b', l: '> EMA200', html: 'bh' }, { k: 'd50', l: W.col.vsEma(50), num: true, tone: true, f: v => M.pctSigned(v, 1) }, { k: 'd200', l: W.col.vsEma(200), num: true, tone: true, f: v => M.pctSigned(v, 1) }, { k: 'r1m', l: '1M', num: true, tone: true, f: v => M.pct(v) }],
      rows, sort: { k: 'd50', dir: -1 }, read: W.brA.read, ex: r => W.brA.ex(r.name, r.d50),
    };
  },
};

/* ===================== Advancers, unchanged and decliners (logic.js L881-892) ===================== */
export const brN: Card = {
  id: 'brN', tab: 'br', cls: 'br-n',
  render(el, c) {
    const D = c.D, S = c.S, P = adPeriod(c), H = P.H, HL = P.label;
    // a Custom range counts every stock from the eleven sectors' stock files: nothing is counted until all are in (V11)
    const rr = P.sp ? rangeRet(c, P.sp) : null, wait = rr && rr.state !== 'ready' ? rr.state : null;
    const cnt = (g: string) => (rr ? audRange(c, g, (rr as { ret: Map<string, M.N> }).ret) : audOf(c, g, H as 'r1d' | 'r5d' | 'r1m'));
    const rows = wait ? [] : D.names.map(nm => ({ nm, ...cnt(nm) })).filter(r => r.N > 0).sort((p, q) => q.u / q.N - p.u / p.N), all = wait ? null : { nm: D.market, ...cnt(D.market) };
    const bar = (r: M.Counts) => { const sg = (v: number, bg: string, fg: string) => (v ? `<span class="d${String(v).length}" style="width:${((100 * v) / r.N).toFixed(2)}%;background:${bg};color:${fg}" title="${esc(W.stocks(v))}"><b>${v}</b></span>` : ''); return `<div class="bx"><div class="stk">${sg(r.u, 'var(--up)', 'var(--gray-900)')}${sg(r.f, 'var(--gray-300)', 'var(--gray-700)')}${sg(r.d, 'var(--down)', 'var(--gray-900)')}</div><i></i></div>` };
    // the market row of a Custom range: the stocks without an IDX-IC sector have no stock file, said in its hint
    const other = (isAll: boolean) => (!isAll || !D.other ? '' : `<br>${esc(rr ? W.brN.otherC(D.other) : W.brT.other(D.market, D.other))}`);
    const line2 = (r: any, isAll: boolean) => `<div class="${isAll ? 'all' : ''}${isSel(c, r.nm) ? ' cur' : ''}" data-n="${esc(r.nm)}" role="button" tabindex="0" data-tip="${esc(`<b>${esc(isAll ? W.allShort(D.market) : D.short(r.nm))}</b> · ${esc(HL)}<br>${esc(W.brN.tip(r.u, r.f, r.d, r.N, r.series ? null : r.of, HL))}${other(isAll)}`)}"><span class="nm">${esc(isAll ? W.allShort(D.market) : D.short(r.nm))}</span>${bar(r)}<b class="val">${r.u}/${r.N}</b></div>`;
    const body = wait ? `<div class="cv-empty adw"${wait === 'loading' ? ' role="status"' : ''}>${wait === 'loading' ? `<span class="ml-loading"><span class="ml-spin" aria-hidden="true"></span>${esc(W.brN.loading)}</span>` : esc(wait === 'missing' ? W.brN.missing : W.brN.failed)}</div>`
      : `<div class="adr">${line2(all, true)}${rows.map(r => line2(r, false)).join('')}</div>`;
    el.innerHTML = H3(W.brN.title, W.brN.sub(HL, !all ? '' : all.series ? W.brN.den1d : W.brN.den(HL, all.N, all.of)), SEG('h', W.brN.period, [['r1d', '1D'], ['r5d', '1W'], ['r1m', '1M'], ['C', W.range.custom]], H), c.win ? null : 'brN')
      + body
      + `<div class="lgd"><span class="adl"><span><i style="background:var(--up)"></i>${esc(W.brN.up)}</span><span><i style="background:var(--gray-300)"></i>${esc(W.brN.flat)}</span><span><i style="background:var(--down)"></i>${esc(W.brN.down)}</span></span><span>${esc(W.brN.half)}</span>${rangeNote(P.note)}<span class="sp"></span><span>${esc(P.sp ? M.rangeLabel(D.dates[P.sp.b], D.dates[P.sp.e], D.ref) + DOT + W.sessions(P.sp.sessions) : M.dateIn(D.dates[D.E], D.ref))}</span></div>`;
    onSeg(el, 'h', (v, btn) => {
      if (v === 'C') { customRange(c, btn, S.adR, r => { S.adH = 'C'; S.adR = r }); return }
      S.adH = v; c.redraw();
    });
    $$('.adr>div[data-n]', el).forEach(r => {
      const go = () => brSet(c, r.dataset.n as string);
      r.onclick = go; r.onkeydown = e => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); go() } };
    });
  },
  detail(c): Detail {
    const D = c.D, P = adPeriod(c), H = P.H, HL = P.label, SEL = brSel(c);
    const rr = P.sp ? rangeRet(c, P.sp) : null, ret = rr && rr.state === 'ready' ? rr.ret : null;
    const val = (x: M.Row): M.N => (P.sp ? (ret ? ret.get(x.t) ?? null : null) : x[H as 'r1d' | 'r5d' | 'r1m']);
    const rows = rowsOf(c, SEL).map(x => { const v = val(x), s = v == null ? null : Math.abs(v) < 1e-9 ? 0 : v > 0 ? 1 : -1; return { ...x, name: x.t, st: s, sth: s == null ? '—' : `<span class="tag ${s > 0 ? 'pos' : s < 0 ? 'neg' : 'neu'}">${esc(s > 0 ? W.brN.adv : s < 0 ? W.brN.dec : W.brN.unch)}</span>`, r: v } });
    // the counts are the card's (1D: Feature 08's); a stock the day file cannot place is named in the note. A Custom range
    // counts nothing until every stock file is in (V11)
    const a = P.sp ? (ret ? audRange(c, SEL, ret) : null) : audOf(c, SEL, H as 'r1d' | 'r5d' | 'r1m');
    const listed = rows.filter(r => r.st != null).length, k = a && a.series ? a.N - listed : 0;
    const wait = rr && rr.state !== 'ready' ? (rr.state === 'loading' ? W.brN.loading : rr.state === 'missing' ? W.brN.missing : W.brN.failed) : '';
    const den = a && !a.series ? W.brN.den(HL, a.N, a.of) + (P.sp && SEL === D.market && D.other ? `. ${W.brN.otherC(D.other)}.` : '') : '';
    return {
      title: W.brN.dTitle(who(c, SEL), HL), sub: a ? W.brN.dSub(a.u, a.f, a.d) : '', ctl: SEL_SECTOR(c, SEL, true), onSel: v => brSet(c, v), search: W.search.stock,
      note: wait || (k > 0 ? W.brN.dNote(k) : a?.series ? '' : den),
      cols: [{ k: 'name', l: W.col.ticker, b: true, term: true }, { k: 'st', l: W.col.status, html: 'sth' }, { k: 'close', l: W.col.close, num: true, f: v => M.num(v, 0) }, { k: 'r', l: W.col.change(HL), num: true, tone: true, f: v => M.pct(v) }, { k: 'vol', l: W.col.volume, num: true, f: v => M.shares(v) }],
      rows, sort: { k: 'r', dir: -1 }, read: W.brN.read, ex: r => W.brN.ex(r.name, M.num(r.close, 0), r.r, r.st),
    };
  },
};

/* ===================== Stock detail (logic.js L780-803; the real distances, days and dates, G6) ===================== */
const DAYS_CAP = 300;
export const brD: Card = {
  id: 'brD', tab: 'br', cls: 'br-d',
  render(el, c) {
    const D = c.D, S = c.S, SEL = brSel(c), MS = S.bhM, lab = `EMA${MS}`, F = S.bdF, DEF: M.SortKey = { k: MS === 200 ? 'd200' : 'd50', dir: -1 };
    const SK = (S.bdS = M.sortKeep(S.bdS, k => ['t', 'ab', 'd50', 'd200', 'dy', 'since'].includes(k)));
    let R = rowsOf(c, SEL).map(x => {
      const ab = MS === 200 ? x.e200 : x.e50, since = MS === 200 ? x.since200 : x.since50, st = ab == null ? null : M.statusSessions(D.dates, D.E, since, MS === 200 ? x.days200 : x.days50, DAYS_CAP);
      return { ...x, ab, dy: st ? st.n : null, more: !!st?.more, since };
    });
    const N = R.filter(r => r.ab != null).length, nA = R.filter(r => r.ab === 1).length, Q = c.win ? S.bdQ.trim().toUpperCase() : '';
    if (F !== 'all') R = R.filter(r => (F === 'up' ? r.ab === 1 : r.ab === 0));
    const hit = (r: typeof R[0]) => !Q || r.t.toUpperCase().includes(Q) || String(r.n || '').toUpperCase().includes(Q);
    M.sortBy(R, SK, DEF);
    const LAB = { t: W.col.ticker, ab: W.col.status, d50: 'EMA50', d200: 'EMA200', dy: W.col.days, since: W.col.since };
    const th = (k: string, t: string, cl = '', tip = '') => sortTh(SK, k, esc(t), cl, tip, { def: DEF });
    const dc = (v: M.N, ms: number) => `<td class="${M.cls(v, null)}">${v == null ? na(W.brD.distNa(ms)) : M.pctSigned(v, 1)}</td>`;
    const days = (v: M.N, more: boolean) => (v == null ? '—' : `${v}${more ? '+' : ''}`);
    const srch = c.win ? `<label class="bdq"><svg class="ic ic-sm" aria-hidden="true"><use href="#i-search"/></svg><input type="search" placeholder="${esc(W.search.stock)}" aria-label="${esc(W.search.stock)}" value="${esc(S.bdQ)}"></label>` : '';
    let VR = R.filter(hit);
    const shownN = VR.length;
    // a stock's row; only the rows in view are made (PAGE_PERFORMANCE "long lists windowed"; SECTOR-QA-20261214 J-01, J-02)
    const rowOf = (r: typeof R[0]) => `<tr data-t="${esc(r.t)}" role="button" tabindex="0" data-tip="${esc(`<b>${esc(r.t)}</b> · ${esc(r.n)}<br>${esc(D.short(r.sec))}<br>${esc(W.brD.tip(r.ab, lab, days(r.dy, r.more), r.since ? M.dateLabel(r.since, false, true) : null))}<br>${esc(W.brD.dists(M.pctSigned(r.d50, 1), M.pctSigned(r.d200, 1)))}<br><span class="muted">${esc(W.term.rowTip(r.t))}</span>`)}"><td class="l"><b>${esc(r.t)}</b></td><td class="l">${r.ab == null ? na(W.brD.distNa(MS)) : `<span class="tag ${r.ab ? 'pos' : 'neg'}">${esc(r.ab ? W.above : W.below)}</span>`}</td>${dc(r.d50, 50)}${dc(r.d200, 200)}<td>${r.dy == null ? na(W.brD.distNa(MS)) : r.more ? `<span data-tip="${esc(esc(W.brD.more(r.dy)))}">${days(r.dy, true)}</span>` : days(r.dy, false)}</td><td>${r.since ? esc(M.dateIn(r.since, D.ref)) : r.ab == null ? na(W.brD.distNa(MS)) : na(W.brD.sinceNa)}</td></tr>`;
    /* the rows in view and a margin, spacer rows for the others; the list keeps its box and scroll across drawings (morph.ts),
       so the window is read from it */
    const wrap0 = $('.tbl-wrap', el) as HTMLElement | null, RHt = +(el.dataset.rh || 30), MG = 12;
    const span = (top: number, vh: number): [number, number] => { const a = Math.max(0, Math.floor(top / RHt) - MG); return [a, Math.min(VR.length - 1, Math.ceil((top + vh) / RHt) + MG)] };
    let win = span(wrap0?.scrollTop || 0, wrap0?.clientHeight || 600);
    const body = () => (win[0] > 0 ? `<tr class="bd-sp" data-k="__top" aria-hidden="true"><td colspan="6" style="height:${win[0] * RHt}px;padding:0;border:0"></td></tr>` : '')
      + VR.slice(win[0], win[1] + 1).map(rowOf).join('')
      + (win[1] < VR.length - 1 ? `<tr class="bd-sp" data-k="__end" aria-hidden="true"><td colspan="6" style="height:${(VR.length - 1 - win[1]) * RHt}px;padding:0;border:0"></td></tr>` : '');
    el.innerHTML = H3(W.brD.title, W.brD.sub(who(c, SEL), nA, N, lab), srch + SEG('f', W.brD.status, [['all', W.brD.all], ['up', W.above], ['dn', W.below]], F), c.win ? null : 'brD')
      + `<div class="tbl-wrap" data-scroll="y"><table class="tbl padat"><colgroup><col class="c-t"><col class="c-s"><col class="c-d"><col class="c-d"><col class="c-n"><col class="c-w"></colgroup>`
      + `<thead><tr class="g"><th class="l" colspan="2"></th><th class="grp" colspan="2">${esc(W.brD.dist)}</th><th colspan="2"></th></tr>`
      + `<tr>${th('t', LAB.t, 'l')}${th('ab', LAB.ab, 'l', W.brD.statusTip(lab))}${th('d50', '50', '', W.brD.distTip(50))}${th('d200', '200', '', W.brD.distTip(200))}${th('dy', LAB.dy, '', W.brD.daysTip(lab))}${th('since', LAB.since, '', W.brD.sinceTip(lab))}</tr></thead><tbody>`
      + body()
      + `<tr class="bdn"${shownN ? ' hidden' : ''}><td class="l" colspan="6">${esc(R.length ? W.search.none(S.bdQ) : W.brD.empty)}</td></tr></tbody></table></div>`
      + `<div class="lgd">${sortLine(SK, k => (LAB as Record<string, string>)[k] || k)}<span>${esc(W.brD.foot(lab))}</span><span class="sp"></span><span data-cnt>${esc((Q ? W.search.shown(shownN, R.length) + DOT : '') + M.dateIn(D.dates[D.E], D.ref))}</span></div>`;
    onSeg(el, 'f', v => { S.bdF = v; c.redraw() });
    sortWire(el, SK, k => { S.bdS = k; c.redraw() }, { def: DEF, text: k => k === 't' || k === 'since', sel: 'th[data-k]' });
    const tb = $('tbody', el) as HTMLElement, wrap = $('.tbl-wrap', el) as HTMLElement;
    tb.onclick = e => { const r = (e.target as Element).closest('tr[data-t]') as HTMLElement | null; if (r) c.terminal(r.dataset.t as string) };
    tb.onkeydown = e => { const r = e.target as HTMLElement; if ((e.key === 'Enter' || e.key === ' ') && r.matches('tr[data-t]')) { e.preventDefault(); c.terminal(r.dataset.t as string) } };
    const fill = () => morph(tb, body() + ($('tr.bdn', el) as HTMLElement).outerHTML);
    let raf = 0;
    wrap.onscroll = () => { if (raf) return; raf = requestAnimationFrame(() => { raf = 0; const w = span(wrap.scrollTop, wrap.clientHeight); if (w[0] !== win[0] || w[1] !== win[1]) { win = w; fill() } }) };
    // the rows' height as drawn (30 px by the stylesheet): the spacers follow it
    requestAnimationFrame(() => { const r = $('tbody tr[data-t]', el) as HTMLElement | null; if (r && r.offsetHeight && Math.abs(r.offsetHeight - RHt) > 0.5) { el.dataset.rh = String(r.offsetHeight); c.redraw() } });
    const q = $('.bdq input', el) as HTMLInputElement | null;
    if (q) q.oninput = () => {
      S.bdQ = q.value; const v = q.value.trim().toUpperCase();
      VR = R.filter(r => !v || r.t.toUpperCase().includes(v) || String(r.n || '').toUpperCase().includes(v));
      wrap.scrollTop = 0; win = span(0, wrap.clientHeight); fill();
      const nn = $('tr.bdn', el); nn.hidden = VR.length > 0; nn.firstElementChild!.textContent = W.search.none(q.value);
      $('[data-cnt]', el).textContent = (v ? W.search.shown(VR.length, R.length) + DOT : '') + M.dateIn(D.dates[D.E], D.ref);
    };
  },
};
