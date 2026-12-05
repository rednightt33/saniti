/* EXEC-BROKER-PNL P5: the three cards of the Charts row and the side panel (the prototype's drawScatter 1511, renderTrap
   1805, invChart 1870, renderInv 1914, sidePanel 1955). The scatter and the inventory chart are hand-drawn SVG with the
   shared zoom module (apps/edge-bff/shared/chart-zoom.ts, handoff v2 1A/1B/1C, as the Sector Analysis page's W4 charts);
   the price chart of the cost card is lightweight-charts (lw.ts). The table's figures come from the published files; a
   card's broker list and charts come from the selected stock's own walk (state.ts detail). */
import * as M from './model.ts';
import { axHover, dateView, dateZoom, isFullWin, scatterView, scatterZoom, stepDecimals, winTicks, zoomSync, type AxLayer, type DWin, type Win } from '../../shared/chart-zoom.ts';
import { S, UI, GCOL, filtTxt, hooks, perLabel, type Detail } from './state.ts';
import { bgList, bgPill, bgWire, bgName, GCOLV, gk, pinSync, pinToggle, pinsFor, type Grp } from './groups.ts';
import { lwChart, type RsHost } from './lw.ts';
import { BEH, BSH, W } from './words.ts';

const $ = <T extends Element = HTMLElement>(s: string, r: ParentNode = document) => r.querySelector(s) as T | null;
const $$ = <T extends Element = HTMLElement>(s: string, r: ParentNode = document) => [...r.querySelectorAll(s)] as T[];
const esc = M.esc;
export const XICON = '<svg width="14" height="14" viewBox="0 0 16 16" aria-hidden="true"><path d="M9.5 2.5h4v4M6.5 13.5h-4v-4M13.5 2.5L9 7M2.5 13.5L7 9" fill="none" stroke="currentColor" stroke-width="1.4" stroke-linecap="round" stroke-linejoin="round"/></svg>';
export const fwx = (id: string, label: string) => `<button class="fwx" type="button" data-fw="${id}" aria-label="${esc(W.win.expand(label))}" title="${W.win.expandTip}">${XICON}</button>`;
export const bkTag = (p: { side: string; key: string }) => `<span class="bk ${p.side === 'D' ? 'd' : 'f'}">${esc(p.key)}</span>`;
export function sizeOf(el: Element): [number, number] { const r = el.getBoundingClientRect(); return [Math.max(10, Math.floor(r.width)), Math.max(10, Math.floor(r.height))] }
/** sort headers of a card list: click, Enter or Space sorts; again reverses */
export const sortHead = (st: { k: string; dir: number }, k: string, l: string, c = '') =>
  `<span data-s="${k}" class="${c}${st.k === k ? ' on' : ''}" role="button" tabindex="0" title="${W.table.sortTip}">${l}<span class="ar"${st.k === k ? '' : ' style="visibility:hidden"'}>${st.k === k && st.dir > 0 ? '▲' : '▼'}</span></span>`;
export function wireSort(el: ParentNode, st: { k: string; dir: number }, redraw: () => void, textKeys: string[]) {
  $$('[data-s]', el).forEach(h => {
    const go = () => { const k = h.dataset.s as string; if (st.k === k) st.dir = -st.dir; else { st.k = k; st.dir = textKeys.includes(k) ? 1 : -1 } redraw() };
    h.addEventListener('click', go); h.addEventListener('keydown', e => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); go() } });
  });
}
/** column widths from the content: every cell measured at max-content, then fixed (prototype measureCols) */
export function measureCols(host: HTMLElement, html: string, sel: string): number[] {
  const m = document.createElement('div'); m.style.cssText = 'position:absolute;left:-9999px;top:0;visibility:hidden'; m.innerHTML = html; host.appendChild(m);
  const rows = $$(sel, m), n = rows[0] ? rows[0].children.length : 0, w = new Array(n).fill(0);
  rows.forEach(r => [...r.children].forEach((c, i) => { w[i] = Math.max(w[i], Math.ceil(c.getBoundingClientRect().width)) }));
  m.remove(); return w;
}
/** the body of a card while its stock is read, or when it cannot be (D-12: every card says what happened) */
export function pending(d: Detail | null): string | null {
  if (!d || d.state === 'ready') return null;
  if (d.state === 'loading') return `<div class="tc-empty" role="status">${W.side.loading}</div>`;
  if (d.state === 'short') return `<div class="tc-empty">${W.stock.short}</div>`;
  return `<div class="tc-empty">${esc(d.err?.message || W.stock.failed)} <button type="button" class="btn sm" data-retry-stock>${W.stock.retry}</button></div>`;
}

/* ================= the scatter: depth (or gain) vs size (1B; prototype 1511-1632) ================= */
export interface ScatterOpt { quads?: 'out'; onSel?: () => void }
export function drawScatter(cv: HTMLElement, rows: M.Row[], mode: 'uw' | 'pf', noteEl: HTMLElement, opt: ScatterOpt = {}) {
  const pts = rows.filter(r => r.n > 0 && M.fin(r.dpt) && r.val !== 0);
  cv.querySelector(':scope > svg')?.remove();
  if (!pts.length) { noteEl.textContent = W.scatter.empty; cv.classList.add('nodata'); const z = cv.querySelector(':scope > .zrs') as HTMLElement | null; if (z) z.hidden = true; return }
  cv.classList.remove('nodata');
  const [w, h] = sizeOf(cv), qOut = opt.quads === 'out', L = 62, Rr = 10, T = qOut ? 32 : 8, B = 42, iw = w - L - Rr, ih = h - T - B;
  const xs = pts.map(p => p.dpt * 100), ys = pts.map(p => Math.log10(Math.abs(p.val)));
  const F: Win = mode === 'uw' ? { x0: Math.min(...xs) * 1.08, x1: 0, y0: 0, y1: 0 } : { x0: 0, x1: Math.max(...xs) * 1.08, y0: 0, y1: 0 };
  F.y1 = Math.ceil(Math.max(...ys)); F.y0 = Math.max(Math.floor(Math.min(...ys)), F.y1 - 4); if (F.y1 - F.y0 < 2) F.y0 = F.y1 - 2;
  if (F.x1 - F.x0 < 1e-9) { F.x0 -= 1; F.x1 += mode === 'uw' ? 0 : 1 }
  const key = mode + '|' + pts.map(p => p.t).join(',') + '|' + [F.x0, F.x1, F.y0, F.y1].join(',');
  const z = scatterView(cv.id, key, F);
  const sx = xs.slice().sort((a, b) => a - b), sy = ys.slice().sort((a, b) => a - b), medX = sx[Math.floor(sx.length / 2)], medY = sy[Math.floor(sy.length / 2)];
  const qa = mode === 'uw' ? W.scatter.quadUw : W.scatter.quadPf, dmin = Math.min(...pts.map(p => p.dpt));
  const fAb = (v: number) => 'Rp ' + M.fyv(Math.abs(v));
  let P2: { p: M.Row; x: number; y: number }[] = [], ax: AxLayer | null = null;
  let tip = cv.querySelector(':scope > .tip') as HTMLElement | null;
  if (!tip) { tip = document.createElement('div'); tip.className = 'tip'; tip.style.display = 'none'; cv.appendChild(tip) }
  const plot = { L, R: w - Rr, T, B: T + ih };
  function paint() {
    const V = z, full = isFullWin(z, F);
    const X = (v: number) => L + ((v - V.x0) / (V.x1 - V.x0)) * iw, Y = (v: number) => T + ih - ((full ? Math.max(v, V.y0) : v) - V.y0) / (V.y1 - V.y0) * ih;
    const cid = `scClip-${cv.id}-${Math.random().toString(36).slice(2, 7)}`;
    let s = `<svg class="scv" viewBox="0 0 ${w} ${h}" width="${w}" height="${h}" aria-hidden="true"><defs><clipPath id="${cid}"><rect x="${L}" y="${T}" width="${iw}" height="${ih}"/></clipPath></defs>`;
    let yt: number[] = []; for (let e = Math.ceil(V.y0 - 1e-9); e <= V.y1 + 1e-9; e++) yt.push(e);
    if (yt.length < 2) { yt = []; for (let e = Math.floor(V.y0); e <= Math.ceil(V.y1); e++) [1, 2, 5].forEach(m => { const v = e + Math.log10(m); if (v >= V.y0 - 1e-9 && v <= V.y1 + 1e-9) yt.push(v) }) }
    if (yt.length < 2) { const st = (V.y1 - V.y0) / 3; yt = [0, 1, 2, 3].map(k => V.y0 + k * st) }
    yt.forEach(e => { const y = Y(e); s += `<line x1="${L}" x2="${w - Rr}" y1="${y}" y2="${y}" stroke="var(--chart-grid)"/><text class="ax" data-ax="yl" x="${L - 6}" y="${y + 3.5}" text-anchor="end">Rp ${M.fyv(Math.pow(10, e))}</text>` });
    const wt = winTicks(V.x0, V.x1, 4), dp = stepDecimals(wt.st);
    for (const v of wt.out) { const x = X(v); s += `<line x1="${x}" x2="${x}" y1="${T}" y2="${T + ih}" stroke="${Math.abs(v) < 1e-9 ? 'var(--chart-base)' : 'var(--chart-grid)'}"/><text class="ax" data-ax="x" x="${x}" y="${T + ih + 15}" text-anchor="middle">${Math.abs(v) < 1e-9 ? '0%' : (v < 0 ? M.MINUS : '+') + Math.abs(v).toFixed(dp) + '%'}</text>` }
    s += `<g clip-path="url(#${cid})"><line x1="${X(medX)}" x2="${X(medX)}" y1="${T}" y2="${T + ih}" stroke="var(--chart-base)" stroke-dasharray="3 3"/><line x1="${L}" x2="${w - Rr}" y1="${Y(medY)}" y2="${Y(medY)}" stroke="var(--chart-base)" stroke-dasharray="3 3"/>`;
    P2 = pts.map(p => ({ p, vx: p.dpt * 100, vy: Math.log10(Math.abs(p.val)) })).filter(o => full || (o.vx >= V.x0 && o.vx <= V.x1 && o.vy >= V.y0 && o.vy <= V.y1)).map(o => ({ p: o.p, x: X(o.vx), y: Y(o.vy) }));
    if (mode === 'uw') s += `<rect x="${L}" y="${T}" width="${Math.max(0, X(medX) - L)}" height="${Math.max(0, Y(medY) - T)}" fill="var(--red)" opacity=".05"/>`;
    P2.forEach(o => { const on = o.p.t === S.SEL, tt = Math.max(0, Math.min(1, o.p.dpt / dmin)); s += `<circle cx="${o.x.toFixed(1)}" cy="${o.y.toFixed(1)}" r="${on ? 5 : 3.6}" fill="${on ? 'var(--text)' : mode === 'uw' ? `color-mix(in srgb, var(--red) ${Math.round(25 + 70 * tt)}%, var(--gray-300))` : 'var(--gray-400)'}" ${on ? 'stroke="var(--surface)" stroke-width="1.5"' : ''}/>` });
    s += '</g>';
    s += `<text class="axt" x="${L + iw / 2}" y="${h - 2}" text-anchor="middle">${mode === 'uw' ? W.scatter.xUw : W.scatter.xPf}</text><text class="axt" transform="rotate(-90 11 ${T + ih / 2})" x="11" y="${T + ih / 2}" text-anchor="middle">${mode === 'uw' ? W.scatter.yUw : W.scatter.yPf}</text>`;
    const qw = qa.map(q => q.length * 7.3 + 16);
    const plate = (x: number, y: number, i: number, red: boolean) => `<rect x="${x}" y="${y}" width="${qw[i]}" height="18" rx="4" fill="var(--surface)" stroke="${red ? 'color-mix(in srgb,var(--red) 35%,transparent)' : 'var(--border)'}"/><text x="${x + 7}" y="${y + 12.5}" font-size="10.5" font-weight="600" letter-spacing=".04em" fill="${red ? 'var(--red)' : 'var(--text-2)'}">${esc(qa[i].toUpperCase())}</text>`;
    if (qOut) s += plate(L, T - 24, 0, mode === 'uw') + plate(w - Rr - qw[1], T - 24, 1, false);
    // labels: the 8 largest in view and the selected; 8 places tried; never over another label or dot
    const boxes: { x: number; y: number; w: number; h: number }[] = [], dots = P2.map(o => ({ x: o.x - 4, y: o.y - 4, w: 8, h: 8 }));
    const hit = (a: typeof boxes[0], b: typeof boxes[0]) => a.x < b.x + b.w && a.x + a.w > b.x && a.y < b.y + b.h && a.y + a.h > b.y;
    const want = [...P2].sort((a, b) => Math.abs(b.p.val) - Math.abs(a.p.val)).slice(0, 8);
    const sel = P2.find(o => o.p.t === S.SEL); if (sel && !want.includes(sel)) want.unshift(sel);
    let hidden = 0;
    for (const o of want) {
      const tw = o.p.t.length * 6.6 + 2, th = 11; let placed: { b: typeof boxes[0]; x: number; y: number; a: string } | null = null;
      for (const [dx, dy, a] of [[7, -3, 'start'], [-7, -3, 'end'], [0, -8, 'middle'], [0, 14, 'middle'], [7, 9, 'start'], [-7, 9, 'end'], [7, -10, 'start'], [-7, -10, 'end']] as [number, number, string][]) {
        const bx = a === 'start' ? o.x + dx : a === 'end' ? o.x + dx - tw : o.x - tw / 2, by = o.y + dy - 9, b = { x: bx, y: by, w: tw, h: th };
        if (bx < L || bx + tw > w - Rr || by < T || by + th > T + ih) continue;
        if (boxes.some(q => hit(b, q)) || dots.some((q, i) => P2[i] !== o && hit(b, q))) continue;
        placed = { b, x: o.x + dx, y: o.y + dy, a }; break;
      }
      if (placed) { boxes.push(placed.b); s += `<text x="${placed.x.toFixed(1)}" y="${placed.y.toFixed(1)}" text-anchor="${placed.a}" font-size="10.5" font-weight="600" fill="var(--text)">${esc(o.p.t)}</text>` }
      else { hidden++; s += `<circle cx="${o.x}" cy="${o.y}" r="5.5" fill="none" stroke="var(--text)" stroke-width="1.2"/>` }
    }
    cv.insertAdjacentHTML('afterbegin', s + '</svg>');
    cv.querySelectorAll(':scope > svg').forEach((x, i) => { if (i) x.remove() });
    const inView = full ? pts.length : P2.length;
    noteEl.innerHTML = !full || hidden ? `<span>${full ? '' : esc(W.scatter.inView(inView, pts.length))}</span><span>${hidden ? esc(W.scatter.hidden(hidden)) : ''}</span>` : '';
    const sv = cv.querySelector(':scope > svg') as SVGSVGElement; ax = axHover(sv, [L, w - Rr]);
  }
  const near = (mx: number, my: number) => { let b: typeof P2[0] | null = null, bd = 196; for (const o of P2) { const d = (o.x - mx) ** 2 + (o.y - my) ** 2; if (d < bd) { bd = d; b = o } } return b };
  const hideTip = () => { if (tip) tip.style.display = 'none' };
  const paintAgain = () => { cv.querySelector(':scope > svg')?.remove(); paint() };
  paint();
  scatterZoom(cv, {
    z, F, svg: () => cv.querySelector(':scope > svg') as SVGSVGElement | null, plot: () => plot, paint: () => { paintAgain(); hideTip() }, reset: W.zoom.reset,
    hover: (mx, my) => {
      const vx = z.x0 + ((mx - L) / iw) * (z.x1 - z.x0), vy = z.y0 + ((T + ih - my) / ih) * (z.y1 - z.y0);
      ax?.show({ lines: [[mx, T, mx, T + ih], [L, my, w - Rr, my]], chips: [{ ax: 'yl', x: L - 6, y: my + 3.5, a: 'end', t: fAb(Math.pow(10, vy)) }, { ax: 'x', x: mx, y: T + ih + 15, a: 'middle', t: Math.abs(vx) < 0.05 ? '0.0%' : (vx < 0 ? M.MINUS : '+') + Math.abs(vx).toFixed(1) + '%' }] });
      const o = near(mx, my); if (!o || !tip) { hideTip(); return false }
      tip.innerHTML = `<span class="d">${esc(o.p.name)}</span><div class="r"><span><b style="margin:0">${esc(o.p.t)}</b></span></div><div class="r"><span>${mode === 'uw' ? W.scatter.loss : W.scatter.gain}</span><b>${M.fRp(o.p.val)}</b></div><div class="r"><span>${mode === 'uw' ? W.scatter.depth : W.scatter.gainPct}</span><b>${M.fPct(o.p.dpt, 1)}</b></div><div class="r"><span>${W.scatter.sides}</span><b>${o.p.n}</b></div>`;
      tip.style.left = '0px'; tip.style.top = '0px'; tip.style.display = 'block';
      const tw = tip.offsetWidth, th = tip.offsetHeight;
      tip.style.left = Math.max(L, Math.min(w - Rr - tw, o.x > w / 2 ? o.x - tw - 12 : o.x + 12)) + 'px'; tip.style.top = Math.max(T, Math.min(T + ih - th, o.y - 30)) + 'px';
      return true;
    },
    leave: () => { ax?.hide(); hideTip() },
  });
  cv.onclick = e => { const sv = cv.querySelector(':scope > svg') as SVGSVGElement | null; if (!sv) return; const b = sv.getBoundingClientRect(), o = near(e.clientX - b.left, e.clientY - b.top); if (o) { S.SEL = o.p.t; hooks.render(true); opt.onSel?.() } };
}

/* ================= the cost card: close and every listed holder's average cost (prototype 1805-1854) ================= */
const TK: Record<string, (p: M.Pos) => number | string> = { key: p => p.key, beh: p => p.beh, inv: p => p.inv, pct: p => (M.fin(p.pct) ? p.pct : 0), avg: p => p.avg };
export function cardHead(r: M.Row, sub: string) {
  return `<div class="card-h"><div class="ttl"><h3 class="tk2">${esc(r.t)}<span class="nm">${esc(r.name)}</span>${fwx('trap', W.trap.expand)}</h3><span class="ttl-s">${esc(sub)}</span></div><div class="px2"><b>${M.fPx(r.last)}</b><span class="${M.cls(r.chg)}">${M.fPct(r.chg)}</span></div></div>`;
}
export function renderTrap(el: HTMLElement & { _lwc?: any; _pinSync?: () => void }, r: M.Row | null, d: Detail | null) {
  if (el._lwc) { el._lwc.remove(); el._lwc = null }
  if (!r) { el.innerHTML = `<div class="card-h"><h3>${W.side.none}</h3></div><div class="tc-empty">${W.side.noRows}</div>`; return }
  const sub = W.trap.sub(r.sector, r.industry || '—', perLabel(S.F), filtTxt());
  const wait = pending(d); if (wait) { el.innerHTML = cardHead(r, sub) + wait; return }
  const R = (d as Detail).r as M.StockResult, prep = (d as Detail).prep as M.StockPrep, held = R.positions.filter(p => p.inv > 0);
  const ROWS = held.slice().sort((a, b) => Math.abs(b.unreal) - Math.abs(a.unreal)).slice(0, 8);
  if (!ROWS.length) { el.innerHTML = cardHead(r, sub) + `<div class="tc-empty">${W.trap.empty}</div>`; return }
  const Wd = el.clientWidth, leadW = 28, rowH = 36, HH = 24, budget = 8 * rowH;
  const itH = (list: M.Pos[]) => bgList(list, { flat: true }).reduce((s, g) => s + (g.flat ? 0 : 28) + (GCOL.has(gk('trap', g.id)) ? 0 : g.ps.length * rowH), 0);
  while (ROWS.length > 1 && itH(ROWS) > budget) ROWS.pop();
  const st = UI.TSORT, rowsS = ROWS.slice().sort((a, b) => { const x = TK[st.k](a), y = TK[st.k](b); return (x < y ? -1 : x > y ? 1 : 0) * st.dir });
  const head = sortHead(st, 'key', W.trap.heads.key) + sortHead(st, 'beh', W.trap.heads.beh) + sortHead(st, 'inv', W.trap.heads.inv, 'r') + sortHead(st, 'pct', W.trap.heads.pct, 'r') + sortHead(st, 'avg', W.trap.heads.avg, 'r');
  const GR = bgList(rowsS, { flat: true }), IT: { p?: M.Pos; g?: Grp; op?: boolean; gid?: string; h: number }[] = [];
  GR.forEach(g => { if (g.flat) { g.ps.forEach(p => IT.push({ p, h: rowH })); return } const op = !GCOL.has(gk('trap', g.id)); IT.push({ g, op, h: 28 }); if (op) g.ps.forEach(p => IT.push({ p, gid: g.id, h: rowH })) });
  const gRow = (it: typeof IT[0]) => { const g = it.g as Grp, a = M.groupAgg(g.ps, r.last); return `<div class="lgh${it.op ? ' op' : ''}" data-gid="${g.id}" data-gs="trap"${it.op ? '' : ` data-k="g:${g.id}"`} title="${esc(W.trap.groupTip(!!it.op))}" style="grid-template-columns:__G__;height:${it.h}px"><span class="lgn"><i class="tw">▸</i>${bgPill(g)}<span class="gnum">${g.ps.length}</span></span><b>${M.fKu(a.inv)}</b><b class="${M.cls(a.pct)}">${M.fPct(a.pct, 1)}</b><b>${M.fPx(a.avg)}</b></div>` };
  const mRow = (p: M.Pos, gid?: string) => `<div class="lr" data-k="${p.key}"${gid ? ` data-gid="${gid}"` : ''} tabindex="0" title="${esc(`${p.key} · ${BEH[p.beh]} · ${M.fLots(p.inv)} lots · avg ${M.fPx(p.avg)} · ${M.fRp(p.unreal)} · ${W.trap.rowTip}`)}" style="grid-template-columns:__G__;height:${rowH}px">${bkTag(p)}<span>${BSH[p.beh]}</span><b>${M.fKu(p.inv)}</b><b class="${M.cls(p.pct)}">${M.fPct(p.pct, 1)}</b><b>${M.fPx(p.avg)}</b></div>`;
  const inner = `<div class="lh" style="grid-template-columns:__G__">${head}</div>${IT.map(it => (it.g ? gRow(it) : mRow(it.p as M.Pos, it.gid))).join('')}`;
  const cw = measureCols(el, `<div class="ls">${(`<div class="lh" style="grid-template-columns:__G__">${head}</div>` + rowsS.map(p => mRow(p)).join('')).split('__G__').join('repeat(5,max-content)')}</div>`, '.lh,.lr');
  if (IT.some(it => it.gid)) cw[0] += 12;
  // D-17: a card narrower than its list and a chart side by side draws the chart over the list (no connector lines)
  const g = cw.map(x => x + 'px').join(' '), listW = cw.reduce((a, b) => a + b, 0) + 4 * 16 + 12, narrow = Wd - 32 - leadW - listW < 240;
  const chartW = narrow ? Wd - 32 : Wd - 32 - leadW - listW, H = narrow ? HH + 240 : Math.max(HH + budget, 180);
  const LN: { k: string; avg: number; uw: boolean; ry: number }[] = [];
  { let y = HH; IT.forEach(it => { const c = y + it.h / 2; if (it.p) LN.push({ k: it.p.key, avg: it.p.avg, uw: it.p.st === 'uw', ry: c }); else if (!it.op) { const a = M.groupAgg((it.g as Grp).ps, r.last); LN.push({ k: 'g:' + (it.g as Grp).id, avg: a.avg, uw: a.pct < 0, ry: c }) } y += it.h }) }
  let curK: string | null = null;
  const nUW = held.filter(p => p.st === 'uw').length;
  el.innerHTML = cardHead(r, sub) + `<div class="bd${narrow ? ' nar' : ''}" style="height:${H}px"><div class="tr-t" style="height:${HH}px">${W.trap.title}</div><div class="tr-c" style="top:${HH}px"></div>${narrow ? '' : `<svg class="tr-ln" width="${leadW}" height="${H}" style="left:${chartW}px" aria-hidden="true"></svg>`}<div class="ls" style="width:${narrow ? Wd - 32 : listW}px">${inner.split('__G__').join(g)}</div></div>
    <div class="ft"><span><span class="sw2" style="color:var(--gray-500)"></span>${W.trap.keyUw} <span class="sw2" style="color:var(--up);margin-left:8px"></span>${W.trap.keyPf} · ${W.trap.keyLink}</span><span>${esc(W.trap.foot(ROWS.length, held.length, nUW))}</span></div>`;
  const bd = $('.bd', el) as HTMLElement, rows = $$('.lr', el), host = $('.tr-c', bd) as RsHost, lnk = $('.tr-ln', bd) as unknown as SVGSVGElement, CH = H - HH, plotB = CH - 20 - 28;
  if (S.canCustom) host.dataset.rsPage = '1'; else host.dataset.rsOff = '1';
  const onlyK = new Set(LN.filter(o => !o.k.startsWith('g:')).map(o => o.k)), extra = LN.filter(o => o.k.startsWith('g:')).map(o => { const id = o.k.slice(2); return { k: o.k, avg: o.avg, uw: o.uw, name: bgName(id), col: GCOLV(id) } });
  const ch = lwChart(host, { t: r.t, prep, s0: R.s0, W: R.W, positions: R.positions }, chartW, CH, { lots: false, only: onlyK, extra, hist: false, legend: false, small: true, sel: pinsFor(r.t) });
  el._lwc = ch;
  const links = () => { if (!lnk) return; lnk.innerHTML = LN.map(o => { const y = ch.yOf(o.avg); if (y == null || y < 0 || y > plotB) return ''; const yy = (HH + y).toFixed(1), on = o.k === curK; return `<path d="M0 ${yy}H6L${leadW - 6} ${o.ry}H${leadW}" fill="none" stroke="${on ? 'var(--text-2)' : 'var(--border-2)'}" stroke-width="1" opacity="${curK && !on ? 0.4 : 1}"/>` }).join('') };
  ch.onView(links); setTimeout(() => { if (ch.alive()) links() }, 80);
  const hi = (k: string | null) => { curK = k; rows.forEach(x => x.classList.toggle('on', x.dataset.k === k)); ch.hi(k); links() };
  wireSort(el, UI.TSORT, () => renderTrap(el, r, d), ['key', 'beh']);
  $$('.lr,.lgh[data-k]', el).forEach(x => { x.addEventListener('mouseenter', () => hi(x.dataset.k as string)); x.addEventListener('mouseleave', () => hi(null)); x.addEventListener('focus', () => hi(x.dataset.k as string)); x.addEventListener('blur', () => hi(null)) });
  const pinRows = () => { const P = pinsFor(r.t); $$('.lr,.lgh', el).forEach(x => x.classList.toggle('pin', P.has((x.dataset.k || 'g:' + x.dataset.gid) as string))) };
  el.dataset.pin = ''; el._pinSync = () => { ch.sel(pinsFor(r.t)); pinRows() }; pinRows();
  const pin = (k: string) => { pinToggle(r.t, k); pinSync() };
  rows.forEach(x => { x.addEventListener('click', e => { if (e.ctrlKey || e.metaKey || e.shiftKey) return; pin(x.dataset.k as string) }); x.addEventListener('keydown', e => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); pin(x.dataset.k as string) } }) });
  bgWire($('.ls', el) as HTMLElement, '.lr', '.lgh', pin);
}

/* ================= who holds the inventory (1C; prototype 1856-1942) ================= */
export const SER = ['var(--navy)', 'var(--amber-400)', 'var(--violet)', 'var(--text)'];
const IK: Record<string, (p: M.Pos) => number | string> = { key: p => p.key, inv: p => p.inv, avg: p => p.avg, dist: p => (M.fin(p.pct) ? p.pct : 0) };
/** the holders, the four layers drawn (the selected broker always one of them) and the rest */
export function invSplit(positions: M.Pos[]) {
  const hold = positions.filter(p => p.inv > 0 && p.invS).sort((a, b) => b.inv - a.inv);
  if (UI.INVSEL && !hold.find(p => p.key === UI.INVSEL)) UI.INVSEL = null;
  let top = hold.slice(0, 4); if (UI.INVSEL && !top.find(p => p.key === UI.INVSEL)) top = [...hold.slice(0, 3), hold.find(p => p.key === UI.INVSEL) as M.Pos];
  return { hold, top, rest: hold.filter(p => !top.includes(p)) };
}
export function invPick(k: string | null) { UI.INVSEL = k && UI.INVSEL !== k ? k : null; hooks.render(true) }
const niceR = M.niceR;
const fullAx = (z: DWin, F: DWin, a: 'y' | 'r') => (z as any)[a + '1'] - (z as any)[a + '0'] >= (F as any)[a + '1'] - (F as any)[a + '0'] - 1e-9;
const tzDates = (z: DWin) => { const a = Math.ceil(z.x0 - 1e-9), b = Math.floor(z.x1 + 1e-9); return [a, Math.round((a + b) / 2), b] };
export interface InvChart { top: M.Pos[]; rest: M.Pos[]; layers: number[][]; tot: number[]; PS: number[]; mark(i: number | null): void }
export function invChart(host: HTMLElement, o: { r: M.StockResult; prep: M.StockPrep; w: number; h: number; id: string; hide: Set<string>; legend?: boolean; onLegend?: (k: string) => void }): InvChart {
  const { r, prep, w, h, id, hide } = o, n = r.W, PS = Array.from(prep.close.subarray(r.s0, r.s0 + n)), { top, rest } = invSplit(r.positions);
  const lkeys = [...top.map(p => p.key), 'OTHER'], off = (k: number) => hide.has(lkeys[k]), showClose = !hide.has('CLOSE');
  const layers = [...top.map(p => Array.from(p.invS as Float64Array, v => Math.max(0, v))), Array.from({ length: n }, (_, i) => rest.reduce((s, p) => s + Math.max(0, (p.invS as Float64Array)[i]), 0))].map((l, k) => (off(k) ? l.map(() => 0) : l));
  const L = 60, R = w - 60, T = 8, Bt = h - 38, ih = Bt - T, tot = Array.from({ length: n }, (_, i) => layers.reduce((s, l) => s + l[i], 0));
  const lt = niceR(0, Math.max(1, ...tot), 4), pt = niceR(Math.min(...PS), Math.max(...PS), 4);
  const FF: DWin = { x0: 0, x1: n - 1, y0: 0, y1: lt.hi, r0: pt.lo, r1: pt.hi };
  const z = dateView(id, [r.row.t, prep.dates[r.s0], n, lt.hi, pt.lo, pt.hi, [...hide].join()].join('|'), FF);
  let X = (i: number) => 0, Y = (v: number) => 0, Yp = (v: number) => 0, ax: AxLayer | null = null, sv: SVGSVGElement | null = null;
  host.innerHTML = `<div class="tip" style="display:none"></div>` + (o.legend ? `<div class="lgd2 in">${top.map((p, k) => `<button type="button" class="lgt${hide.has(p.key) ? ' off' : ''}" data-lk="${p.key}" aria-pressed="${!hide.has(p.key)}"><i class="sq" style="background:${SER[k]};opacity:.7"></i>${esc(p.key)}</button>`).join('')}${rest.length ? `<button type="button" class="lgt${hide.has('OTHER') ? ' off' : ''}" data-lk="OTHER" aria-pressed="${!hide.has('OTHER')}"><i class="sq" style="background:var(--bp-dim)"></i>${W.inv.other(rest.length)}</button>` : ''}<button type="button" class="lgt${hide.has('CLOSE') ? ' off' : ''}" data-lk="CLOSE" aria-pressed="${!hide.has('CLOSE')}"><i class="ln"></i>${W.inv.close}</button></div>` : '');
  const tip = $('.tip', host) as HTMLElement;
  if (o.legend && o.onLegend) $$('.lgt', host).forEach(b => (b.onclick = e => { e.stopPropagation(); o.onLegend?.(b.dataset.lk as string) }));
  function paint() {
    X = i => L + ((i - z.x0) / (z.x1 - z.x0)) * (R - L); Y = v => Bt - ((v - z.y0) / (z.y1 - z.y0)) * ih; Yp = v => Bt - ((v - (z.r0 as number)) / ((z.r1 as number) - (z.r0 as number))) * ih;
    const fy = fullAx(z, FF, 'y'), fr = fullAx(z, FF, 'r'), cid = `tzc-${id}-${Math.random().toString(36).slice(2, 7)}`;
    let s = `<svg width="${w}" height="${h}" aria-hidden="true"><defs><clipPath id="${cid}"><rect x="${L}" y="${T}" width="${R - L}" height="${ih}"/></clipPath></defs>`;
    winTicks(z.y0, z.y1, 4, fy ? lt.st : undefined).out.forEach(v => (s += `<line x1="${L}" x2="${R}" y1="${Y(v)}" y2="${Y(v)}" stroke="${v ? 'var(--chart-grid)' : 'var(--chart-base)'}"/><text data-ax="yl" x="${L - 6}" y="${Y(v) + 3.5}" font-size="10.5" fill="var(--text-3)" text-anchor="end">${M.fKu(v)}</text>`));
    if (showClose) winTicks(z.r0 as number, z.r1 as number, 4, fr ? pt.st : undefined).out.forEach(v => (s += `<text data-ax="yr" x="${R + 6}" y="${Yp(v) + 3.5}" font-size="10.5" fill="var(--text-3)">${M.fPx(v)}</text>`));
    s += `<g clip-path="url(#${cid})">`;
    const acc = new Array(n).fill(0);
    layers.forEach((l, k) => {
      if (off(k)) return; const lo = acc.slice(); l.forEach((v, i) => (acc[i] += v));
      const d = acc.map((v, i) => (i ? 'L' : 'M') + X(i).toFixed(1) + ',' + Y(v).toFixed(1)).join('') + lo.map((v, i) => 'L' + X(i).toFixed(1) + ',' + Y(v).toFixed(1)).reverse().join('') + 'Z';
      const isTop = k < top.length, key = isTop ? top[k].key : '', on = UI.INVSEL && key === UI.INVSEL, dim = UI.INVSEL && !on;
      s += isTop ? `<path d="${d}" fill="${SER[k]}" fill-opacity="${on ? 0.9 : dim ? 0.12 : 0.55}"/>` : `<path d="${d}" fill="var(--bp-dim)" fill-opacity="${UI.INVSEL ? 0.4 : 1}"/>`;
    });
    if (showClose) s += `<path d="${PS.map((v, i) => (i ? 'L' : 'M') + X(i).toFixed(1) + ',' + Yp(v).toFixed(1)).join('')}" fill="none" stroke="var(--text)" stroke-width="1.6"/>`;
    s += `</g><line class="mk" x1="0" x2="0" y1="${T}" y2="${Bt}" stroke="var(--text)" stroke-width="1" visibility="hidden"/>`;
    const st = 'font-size="11" font-weight="500" fill="var(--text-2)" font-family="var(--sans)"', cy = (T + Bt) / 2;
    s += `<text ${st} x="${(L + R) / 2}" y="${h - 2}" text-anchor="middle">${W.inv.axX}</text><text ${st} transform="rotate(-90 11 ${cy})" x="11" y="${cy}" text-anchor="middle">${W.inv.axY}</text>${showClose ? `<text ${st} transform="rotate(90 ${w - 11} ${cy})" x="${w - 11}" y="${cy}" text-anchor="middle">${W.inv.axR}</text>` : ''}`;
    tzDates(z).forEach((i, q) => (s += `<text data-ax="x" x="${q === 0 ? L : q === 2 ? R : X(i)}" y="${Bt + 15}" font-size="10.5" fill="var(--text-3)" text-anchor="${['start', 'middle', 'end'][q]}">${M.fD(prep.dates[r.s0 + i])}</text>`));
    host.querySelector(':scope > svg')?.remove();
    host.insertAdjacentHTML('afterbegin', s + '</svg>');
    sv = host.querySelector(':scope > svg'); ax = axHover(sv as SVGSVGElement, [L, R]);
  }
  paint(); host.classList.toggle('tz-picked', !!UI.INVSEL);
  const at = (mx: number) => Math.max(0, Math.min(n - 1, Math.round(z.x0 + ((mx - L) / (R - L)) * (z.x1 - z.x0))));
  const layerAt = (mx: number, my: number) => { const i = at(mx), v = z.y0 + ((Bt - my) / ih) * (z.y1 - z.y0); let a = 0; for (let k = 0; k < layers.length; k++) { if (off(k)) continue; const b = a + layers[k][i]; if (v >= a && v < b && layers[k][i] > 0) return k; a = b } return -1 };
  const rsVisible = () => !(host.querySelector(':scope > .zrs') as HTMLElement | null)?.hidden;
  dateZoom(host, {
    view: () => ({ z, F: FF }), svg: () => sv, plot: () => ({ L, R, T, B: Bt }), min: { x: 4, r: 4 }, paint, reset: W.zoom.reset,
    leave: () => { ax?.hide(); tip.style.display = 'none' },
    hover: (mx, my) => {
      const i = at(mx), fr = (Bt - my) / ih;
      ax?.show({ lines: [[mx, T, mx, Bt], [L, my, R, my]], chips: [{ ax: 'yl', x: L - 6, y: my + 3.5, a: 'end', t: M.fKu(Math.max(0, z.y0 + fr * (z.y1 - z.y0))) }, ...(showClose ? [{ ax: 'yr' as const, x: R + 6, y: my + 3.5, a: 'start' as const, t: M.fPx((z.r0 as number) + fr * ((z.r1 as number) - (z.r0 as number))) }] : []), { ax: 'x', x: mx, y: Bt + 15, a: 'middle', t: M.fD(prep.dates[r.s0 + i]) }] });
      const k = layerAt(mx, my), pick = k >= 0 && k < top.length;
      if (UI.INVSEL || lkeys.every((_, q) => off(q))) { tip.style.display = 'none'; return pick ? 'pointer' : '' }
      tip.innerHTML = top.map((p, q) => (off(q) ? '' : `<div class="r"><i style="background:${SER[q]}"></i><span>${esc(p.key)}</span><b>${M.fKu(layers[q][i])}</b></div>`)).join('') + (rest.length && !off(layers.length - 1) ? `<div class="r"><i style="background:var(--bp-dim)"></i><span>${W.inv.other(rest.length)}</span><b>${M.fKu(layers[layers.length - 1][i])}</b></div>` : '');
      tip.style.left = '0px'; tip.style.display = 'block';
      const tw = tip.offsetWidth, tl = mx > (L + R) / 2 ? mx - tw - 8 : mx + 8;
      tip.style.left = Math.max(L, Math.min(R - tw, tl)) + 'px'; tip.style.top = T + (rsVisible() ? 30 : 0) + 'px';
      return pick ? 'pointer' : '';
    },
  });
  host.onclick = e => { if (!sv) return; const b = sv.getBoundingClientRect(), mx = e.clientX - b.left, my = e.clientY - b.top; if (mx < L || mx > R || my < T || my > Bt) return; const k = layerAt(mx, my); invPick(k >= 0 && k < top.length ? top[k].key : null) };
  zoomSync(host);
  return { top, rest, layers, tot, PS, mark: i => { const mk = sv?.querySelector('.mk'); if (!mk) return; if (i == null || i < z.x0 || i > z.x1) { mk.setAttribute('visibility', 'hidden'); ax?.hide(); return } const x = X(i); mk.setAttribute('x1', String(x)); mk.setAttribute('x2', String(x)); mk.setAttribute('visibility', 'visible'); ax?.show({ chips: [{ ax: 'x', x, y: Bt + 15, a: 'middle', t: M.fD(prep.dates[r.s0 + i]) }] }) } };
}
export function toggleHide(k: string) { if (UI.INVHIDE.has(k)) UI.INVHIDE.delete(k); else UI.INVHIDE.add(k); hooks.render(true) }
export function renderInv(el: HTMLElement, r: M.Row | null, d: Detail | null) {
  if (!r) { el.innerHTML = `<div class="card-h"><h3>${W.inv.titleNone}</h3></div><div class="tc-empty">${W.side.noRows}</div>`; return }
  const narrow = el.clientWidth < 700, p0 = perLabel(S.F);
  const head = `<div class="card-h"><div class="ttl"><h3>${esc(W.inv.title(r.t))}${fwx('inv', W.inv.expand)}</h3><span class="ttl-s">${esc(narrow ? W.inv.subShort(p0) : W.inv.subLong(p0, filtTxt()))}</span></div></div>`;
  const wait = pending(d); if (wait) { el.innerHTML = head + wait; return }
  const R = (d as Detail).r as M.StockResult, prep = (d as Detail).prep as M.StockPrep, { hold, top, rest } = invSplit(R.positions);
  if (!hold.length) { el.innerHTML = head + `<div class="tc-empty">${W.trap.empty}</div>`; return }
  const tot = hold.reduce((s, p) => s + p.inv, 0), Wd = el.clientWidth, cw = Math.max(120, narrow ? Wd - 32 : Math.round((Wd - 32) * 0.58)), chH = narrow ? 160 : 264, listW = narrow ? cw : Wd - 32 - cw - 24;
  const tg = (k: string, inner: string) => `<button type="button" class="lgt${UI.INVHIDE.has(k) ? ' off' : ''}" data-lk="${k}" aria-pressed="${!UI.INVHIDE.has(k)}" title="${UI.INVHIDE.has(k) ? W.inv.show : W.inv.hide}">${inner}</button>`;
  const lgd = `<div class="lgd2">${top.map((p, k) => tg(p.key, `<i class="sq" style="background:${SER[k]};opacity:.7"></i>${esc(p.key)}`)).join('')}${rest.length ? tg('OTHER', `<i class="sq" style="background:var(--bp-dim)"></i>${W.inv.other(rest.length)}`) : ''}${tg('CLOSE', `<i class="ln"></i>${W.inv.close}`)}</div>`;
  const st = UI.ISORT, rowsS = hold.slice().sort((a, b) => { const x = IK[st.k](a), y = IK[st.k](b); return (x < y ? -1 : x > y ? 1 : 0) * st.dir });
  const colOf = (p: M.Pos) => { const k = top.indexOf(p); return k < 0 ? 'var(--bp-dim)' : SER[k] };
  // D-18: Share is the lots' share, so it is not a sort of its own (Lots held sorts both)
  const ihead = `<div class="ilh" style="grid-template-columns:__G__">${sortHead(st, 'key', W.inv.heads.key)}${sortHead(st, 'inv', narrow ? W.inv.heads.invS : W.inv.heads.inv, 'r')}<span class="r">${W.inv.heads.share}</span>${sortHead(st, 'avg', narrow ? W.inv.heads.avgS : W.inv.heads.avg, 'r')}${sortHead(st, 'dist', narrow ? W.inv.heads.distS : W.inv.heads.dist, 'r')}</div>`;
  const irows = rowsS.map(p => `<div class="ilr${p.key === UI.INVSEL ? ' on' : ''}" data-k="${p.key}" role="button" tabindex="0" aria-pressed="${p.key === UI.INVSEL}" style="grid-template-columns:__G__"><span style="display:flex;align-items:center;white-space:nowrap"><i class="sq2" style="background:${colOf(p)}"></i>${bkTag(p)}</span><b>${M.fKu(p.inv)}</b><b>${M.fPct(p.inv / tot, 0, false)}</b><b>${M.fPx(p.avg)}</b><b class="${M.cls(p.pct)}">${M.fPct(p.pct, 1)}</b></div>`).join('');
  const icw = measureCols(el, `<div class="il">${(ihead + irows).split('__G__').join('repeat(5,max-content)')}</div>`, '.ilh,.ilr');
  const g = icw.map((x, i) => (i ? x + 'px' : `minmax(${x}px,1fr)`)).join(' ');
  const list = `<div class="il" style="width:${listW}px">${ihead.split('__G__').join(g)}<div class="ilb">${irows.split('__G__').join(g)}</div><div class="ilf">${esc(W.inv.foot(hold.length, M.fKu(tot)))}</div></div>`;
  const cvh = `<div class="cv icv" style="width:${cw}px;height:${chH}px"></div>`;
  el.innerHTML = head + (narrow ? `<div class="ibd vst">${cvh}${lgd.replace('lgd2', 'lgd2 in')}${list}</div>` : `<div class="ibd">${cvh}${list}</div>${lgd}`);
  invChart($('.icv', el) as HTMLElement, { r: R, prep, w: cw, h: chH, id: 'inv', hide: UI.INVHIDE });
  const ilb = $('.ilb', el) as HTMLElement; ($('.ilh', el) as HTMLElement).style.paddingRight = 4 + ilb.offsetWidth - ilb.clientWidth + 'px';
  { const over = ilb.scrollWidth - ilb.clientWidth; if (over > 0) { const gp = Math.max(2, 8 - Math.ceil(over / 4)); $$('.ilh,.ilr', el).forEach(x => (x.style.columnGap = gp + 'px')) } }
  $$('.ilr', el).forEach(x => { const go = () => invPick(x.dataset.k as string); x.addEventListener('click', go); x.addEventListener('keydown', e => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); go() } }) });
  wireSort($('.ilh', el) as HTMLElement, UI.ISORT, () => renderInv(el, r, d), ['key']);
  $$('.lgt', el).forEach(b => b.addEventListener('click', () => toggleHide(b.dataset.lk as string)));
}

/* ================= the side panel (prototype 1944-1976; D-05: the profit view shows the paper gain) ================= */
function topTile(l: string, ps: M.Pos[], sgn: number) {
  const x = ps.map(p => ({ p, net: p.buyL - p.sellL })).filter(x => x.net * sgn > 0).sort((a, b) => (b.net - a.net) * sgn)[0];
  if (!x) return `<div><span>${l}</span><b style="color:var(--text-3)">—</b>${W.side.none2}</div>`;
  return `<div><span>${l}<span class="bkp" style="color:var(--side-${x.p.side === 'D' ? 'd' : 'f'})">${esc(x.p.key)}</span></span><b class="${M.cls(x.net)}">${M.fK(x.net)}<small>${W.side.lots}</small></b>${esc(W.side.avg(M.fPx(sgn > 0 ? x.p.buyAvg : x.p.sellAvg)))}</div>`;
}
/** the loss (or the paper gain) per session of the stock's listed broker-sides, as a small line (F-31) */
function spark(R: M.StockResult, prep: M.StockPrep, mode: 'uw' | 'pf', w: number) {
  const keys = new Set(R.positions.map(p => p.key)), v = new Float64Array(R.W), P = prep.close;
  for (const s of prep.sides) {
    if (!keys.has(s.key)) continue; let inv = 0, avg = 0;
    for (let d = R.s0; d < R.E; d++) {
      const n = s.net[d], x = s.px[d];
      if (n > 0) { avg = (avg * inv + x * n) / (inv + n); inv += n } else if (n < 0) { inv -= Math.min(-n, inv); if (!inv) avg = 0 }
      if (inv > 0 && (mode === 'uw' ? P[d] < avg : P[d] >= avg)) v[d - R.s0] += inv * 100 * (P[d] - avg);
    }
  }
  const a = Array.from(v), hh = 20, mn = Math.min(...a), mx = Math.max(...a), sp = mx - mn || 1, y = (x: number) => (1 + ((mx - x) / sp) * (hh - 2)).toFixed(1);
  const lab = mode === 'uw' ? W.side.lossOver(perLabel(S.F)) : W.side.gainOver(perLabel(S.F));
  return `<svg class="sk" width="${w}" height="${hh}" role="img" aria-label="${esc(lab)}"><path d="${a.map((x, i) => (i ? 'L' : 'M') + ((i / Math.max(1, a.length - 1)) * w).toFixed(1) + ' ' + y(x)).join('')}" fill="none" stroke="var(--text-2)" stroke-width="1.3"/><circle cx="${w}" cy="${y(a[a.length - 1])}" r="2" fill="var(--text)"/></svg>`;
}
export function sidePanel(r: M.Row | null, d: Detail | null, mode: 'uw' | 'pf', hasRows: boolean, note: string | null = null) {
  const PW = UI.PW;
  if (!r) return `<div class="card pv" id="pv"><div class="card-h"><h3>${W.side.none}</h3></div><div class="sec" style="color:var(--text-3);font-size:12px"${note ? ' role="status"' : ''}>${esc(note ?? (hasRows ? W.side.pick : W.side.noRows))}</div></div>`;
  const uw = mode === 'uw', R = d?.state === 'ready' ? (d.r as M.StockResult) : null, held = R ? R.positions.filter(p => p.inv > 0) : [];
  const bg = (k: M.Beh) => { const ps = held.filter(p => p.beh === k); return { n: ps.length, u: ps.filter(p => p.st === 'uw').length } };
  const hero = uw ? r.uwLoss : r.pfGain, sw = PW < 256 ? 40 : PW < 300 ? 48 : 110;
  const detailHtml = R ? `<div class="sec"><span class="eyebrow2">${W.side.how}</span><div class="plbl"><span>${W.side.howSub}</span></div>
     <div class="pbq beh">${(['dipadd', 'rallyadd', 'dipsell', 'rallysell'] as M.Beh[]).map(k => { const x = bg(k); return `<div><span>${BSH[k]}</span><b>${x.n}</b>${esc(W.side.uwOf(x.u))}</div>` }).join('')}</div></div>
     <div class="sec"><span class="eyebrow2">${W.side.top}</span><div class="pbq">${topTile(W.side.buyer, R.positions, 1)}${topTile(W.side.seller, R.positions, -1)}</div></div>`
    : `<div class="sec">${pending(d) ?? ''}</div>`;
  return `<div class="card pv${PW < 256 ? ' nar' : ''}" id="pv" aria-live="polite">
   <div class="card-h"><h3>${esc(r.t)}</h3><span class="hint">${esc(r.name)}</span><span class="grow"></span><b style="font-weight:600">${M.fPx(r.last)}</b><span class="${M.cls(r.chg)}" style="font-size:12px">${M.fPct(r.chg)}</span></div>
   <div class="scr">
   <div class="sec key">
     <div class="hero${PW < 256 ? ' sm' : ''}"><span class="hl">${uw ? W.side.loss : W.side.gain}</span><b class="${M.cls(hero)}">${M.fRp(hero)}</b>${R && d?.prep ? spark(R, d.prep, mode, sw) : ''}</div>
     <div class="kv2"><span>${uw ? W.side.underwater : W.side.inProfit}</span><b>${esc(W.table.of(uw ? r.nUW : r.nPF, r.held))}</b></div>
     <div class="kv2"><span>${uw ? W.side.depth : W.side.gainPct}</span><b>${M.fPct(uw ? r.depth : r.gainPct, 1)}</b></div>
     <div class="kv2"><span>${W.side.nearest}</span><b>${M.fin(r.near) ? M.fPx(r.nearest) + ' (' + M.fPct(r.near, 1) + ')' : '—'}</b></div>
   </div>
   ${detailHtml}
   </div>
   <div class="acts"><button class="btn sm primary" type="button" id="openD"><svg class="ic ic-sm"><use href="#i-open"/></svg>${esc(W.side.open(r.t))}</button><button class="btn sm" type="button" id="openT"><svg class="ic ic-sm"><use href="#i-terminal"/></svg>${W.side.terminal}</button></div>
  </div>`;
}
export { GCOL };
