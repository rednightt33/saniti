/* EXEC-LEADERBOARD: the card bodies of the 20 panels (the prototype's drawCard, WHO_RENDER, BLK_RENDER), each drawn from
   panels.ts's figures. New data redraws a card; a selection only marks (app.ts select, PAGE_PERFORMANCE rule 3). */
import { visitor } from '../../shared/visitor.ts';
import { S } from './state.ts';
import * as C from './ctx.ts';
import * as P from './panels.ts';
import { drawScatter, drawSessions, treemap, type ListRow } from './charts.ts';
import { legendHtml, wireLegend } from '../../shared/legend.ts';
import { drawTable, type Col } from './table.ts';
import { sectorShort } from '../../shared/sector-names.ts';
import { cls, dShort, esc, fin, int, pctNz, price, rp, rpAxis, rpCol, snum } from './fmt.ts';
import { fullSum, nrMarket, nrPerSession, nrPrem, nrPx, nrFNet, pctlSeries, sumRange } from './model.ts';
import type { NRRow, Num, Stock } from './types.ts';
import { W } from './words.ts';

export const SEARCH = `<svg class="ic ic-sm" aria-hidden="true"><use href="#i-search"/></svg>`;
const pick = (t: string) => window.dispatchEvent(new CustomEvent('lb-pick', { detail: t }));

/** a card body: the panel's own drawing, or its wait text */
export function drawBody(id: string, el: HTMLElement) {
  const p = P.PANELS[id];
  try {
    if (p.rank) return rankBody(p, el);
    ({ f4: scatterBody, p5: scatterBody, b3: scatterBody, p1: p1Body, b1: b1Body, p2: p2Body, p3: p3Body, p6: p6Body, b4: b4Body, b5: b5Body, b6: b6Body, spnet: spBody, spcons: spBody } as Record<string, (id: string, el: HTMLElement) => void>)[id]?.(id, el);
  } catch (e) { el.innerHTML = P.waitHtml(String((e as Error)?.message ?? e), true) }
}
/** D16: a card whose heads have no room for their ⓘ carries the terms beside its title */
const infAt = (el: HTMLElement) => (shown: boolean) => { const c = el.closest('.lbcard'); c?.classList.toggle('inf-t', !shown); const b = c?.querySelector('h3 .inf') as HTMLElement | null; if (b) b.hidden = shown };
const wait = (el: HTMLElement, t: string) => { el.innerHTML = P.waitHtml(t, /could not|unavailable|failed|try again/i.test(t)) };

/* ---------------- the ranked cards ---------------- */
function rankBody(p: P.Panel, el: HTMLElement) {
  const w = P.wOf(p.id), items = p.rank!.items(w);
  if (typeof items === 'string') return wait(el, items);
  if (p.id === 'f1' && (S.view.f1 ?? 'tm') === 'tm') return mapBody(p, items, el, 10);
  el.innerHTML = P.rankLists(p, items, 10);
}
/** f1's Map: two treemaps, each with the total of the tiles shown (D-30: named as such) */
export function mapBody(p: P.Panel, items: P.Item[], el: HTMLElement, n: number) {
  const [a, b] = P.splitItems(p, items, n), sum = (x: P.Item[]) => x.reduce((s, i) => s + i.v, 0);
  el.innerHTML = `<div class="lbb tmb">${[a, b].map((x, k) => `<div class="lbc"><div class="lbh"><b>${esc(p.rank!.sideHead[k])}</b><span>${esc(W.f1.total(x.length))} ${rp(sum(x), true)}</span></div><div class="tmh" data-k="${k}"></div></div>`).join('')}</div>`;
  el.querySelectorAll<HTMLElement>('.tmh').forEach(h => {
    const k = +(h.dataset.k as string), rows: ListRow[] = (k ? b : a).map(x => P.toListRow(p, x, k, true));
    const r = h.getBoundingClientRect();
    h.innerHTML = rows.length ? treemap(rows, Math.max(80, Math.floor(r.width)), Math.max(120, Math.floor(r.height)), S.sel) : `<div class="lbe">${esc(W.noRows)}</div>`;
  });
}

/* ---------------- the scatters ---------------- */
export function scatterSpec(id: string, sid: string) {
  const d = id === 'f4' ? P.f4Dots() : id === 'p5' ? P.p5Dots() : P.b3Dots();
  if (typeof d === 'string') return d;
  const sc = (P.SC as any)[id], tk = sc.ticks(d.F);
  return { id: sid, key: `${id}|${S.gate}|${JSON.stringify(S.uni)}|${S.w[id]}|${C.groupDesc()}|${d.dots.length}|${S.blk.board}|${S.blk.floor}`, dots: d.dots, F: d.F, xTicks: tk.x, yTicks: tk.y,
    xTitle: id === 'p5' ? W.p5.x(+P.wOf('p5')) : id === 'b3' ? W.b3.x(P.boardWord(), C.wLabel(P.wOf('b3'))) : sc.xTitle, yTitle: sc.yTitle, xChip: sc.xChip, yChip: sc.yChip,
    refX: id === 'f4' ? [0] : [], refY: id === 'f4' || id === 'p5' ? [0] : id === 'b3' ? [0] : [], refYDash: id === 'b3' ? [Math.log10(5)] : [],
    quads: id === 'p5' ? (W.p5.q as [string, string]) : undefined, sel: () => { const m = visitor()?.hooks.mark; return m ? m(id, sid, S.sel) : S.sel }, pick,
    // the selected dot as opsi 2 (UI-ENHANCE-BATCH 2, the user 2026-12-12): f4 on its card and in its window; p5 and b3 in
    // their window only, their card keeps no mark ("buat selected state tanpa response apapun for now")
    mark: id === 'f4' || sid.startsWith('wsc-') };
}
function scatterBody(id: string, el: HTMLElement) {
  const spec = scatterSpec(id, `sc-${id}`);
  if (typeof spec === 'string') return wait(el, spec);
  if (!el.querySelector(':scope > .schost')) el.innerHTML = `<div class="schost" id="sc-${id}"></div>`;
  drawScatter(el.querySelector(':scope > .schost') as HTMLElement, spec);
}

/* ---------------- p1 and b1: the per-session charts ---------------- */
/* EXEC-REFINE-17DEC RF15 (the user 2026-12-17, UD407 "A2 + B1"): the 1D, 5D and 1M tiles of p1 and b1, on the card and in its
   window, are design-system KPI tiles: the period with its words ("1D last session"), the figure at 20 px, a line under it
   where the tile has one (b1's share of value), and the percentile as a line from 0 to 100 with ticks at 10 and 90 and a
   dot at the tile's percentile, named under it ("Percentile 23 of the past year") */
export interface Tile { k: string; sub: string; v: string; c: string; extra: string; pc: number | null }
export function tiles(rows: Tile[]) {
  return `<div class="kpis3 kt3">${rows.map(t => `<div class="kt"><span class="lb"><b>${esc(t.k)}</b><span class="w">${esc(t.sub)}</span></span><span class="v ${t.c}">${esc(t.v)}</span>${t.extra ? `<span class="s">${esc(t.extra)}</span>` : ''}`
    + `<span class="pb" role="img" aria-label="${esc(W.p1.pctlAria(t.pc == null ? '—' : String(t.pc)))}"><i style="left:10%"></i><i style="left:90%"></i>${t.pc == null ? '' : `<u style="left:${Math.max(0, Math.min(100, t.pc))}%"></u>`}</span>`
    + `<span class="pl" title="${esc(W.p1.pctlAria(t.pc == null ? '—' : String(t.pc)))}">${W.p1.pctlLine(t.pc == null ? '—' : String(t.pc))}</span></div>`).join('')}</div>`;
}
/* ERRORS M924 (2026-12-18): the width steps above were measured on one set of figures; a signed figure ("−Rp 385.9B", 114 px
   at 20 px) cut to "−Rp 385…" in a 106 px tile at 1440 px. Each figure is measured after drawing and on every resize of its
   row: one that is wider than its tile takes the font size that fits it whole (at least 12 px), so no figure is cut (L7) */
const FITTED = new WeakSet<Element>();
export function fitTiles(root: ParentNode) {
  const fit = (row: Element) => row.querySelectorAll<HTMLElement>('.v').forEach(v => {
    v.style.fontSize = ''; v.style.lineHeight = '';
    if (v.scrollWidth <= v.clientWidth + 0.5 || !v.clientWidth) return;
    const fs = parseFloat(getComputedStyle(v).fontSize), to = Math.max(12, Math.floor(fs * v.clientWidth / v.scrollWidth * 2) / 2);
    v.style.fontSize = `${to}px`; v.style.lineHeight = `${Math.round(to * 1.2)}px`;
  });
  root.querySelectorAll('.kt3').forEach(row => {
    fit(row);
    if (FITTED.has(row) || typeof ResizeObserver === 'undefined') return;
    FITTED.add(row); let last = -1;
    const ro = new ResizeObserver(() => { if (!row.isConnected) { ro.disconnect(); return } const w = row.getBoundingClientRect().width; if (Math.abs(w - last) < 0.5) return; last = w; fit(row) });
    ro.observe(row);
  });
}
export function p1Data() {
  const ser = P.p1Series(); if (typeof ser === 'string') return ser;
  const E = ser.dates.length - 1, n = +P.wOf('p1');
  const tl = (['1', '5', '20'] as const).map((w): Tile => { const k = +w, v = sumRange(ser.net, E - k + 1, E), pc = pctlSeries(ser.net, E, k); return { k: W.p1.tiles[w], sub: W.p1.tileSub[w], v: rp(v, true), c: cls(v), extra: '', pc: fin(pc) ? +int(pc) : null } });
  const a = Math.max(0, E - n + 1), dates = ser.dates.slice(a), net = ser.net.slice(a);
  let run = 0; const runL = net.map(v => (run += fin(v) ? v : 0));
  const b = C.base(), ih = dates.map(d => { const i = b.ihsg.dates.indexOf(d); return i < 0 ? null : b.ihsg.close[i] });
  return { ser, tl, dates, net, runL, ih, a };
}
function p1Body(_id: string, el: HTMLElement) {
  const d = p1Data(); if (typeof d === 'string') return wait(el, d);
  // the legend above the chart (drawSessions, shared/legend.ts): a click hides or shows a series (EXEC-UI-CONSISTENCY 10)
  el.innerHTML = `${tiles(d.tl)}<div class="sess" id="ss-p1"></div>`; fitTiles(el);
  drawSessions(el.querySelector('#ss-p1') as HTMLElement, { id: 'p1', dates: d.dates, bars: [{ name: 'Net', v: d.net }], sides: [W.p1.legend.buy, W.p1.legend.sell], right: { name: W.p1.legend.run, v: d.runL, color: 'var(--navy)', fmt: v => rpAxis(v) }, extra: { name: 'IHSG', v: d.ih, color: 'var(--c3)', fmt: v => int(v) }, barFmt: v => rp(v, true) });
}
export function b1Data() {
  // the market's value per session: the recent file's series; under a broker filter, the year's rows of that filter
  const f = C.blkBrokers(), r = P.nrRows(f); if (typeof r === 'string') return r;
  const all = f ? nrPerSession(r.rows, r.sessions) : nrMarket(r.nr, S.blk.board), n = +P.wOf('b1'), E = r.E, b = C.base();
  // the share's base is the whole market's value of the board: every broker's non-regular value plus the Regular value
  // traded (C1207-A06: under a broker filter the base was the filtered value plus the market's Regular value, a mix of two
  // populations); a window needs the Regular value of every one of its sessions (never the part it has)
  const mk = f ? nrMarket(r.nr, S.blk.board) : all;
  const reg = r.sessions.map(d => { const i = b.flow.dates.indexOf(d); return i < 0 ? null : b.flow.turnover[i] });
  const tot = r.sessions.map((_, i) => all.nego[i] + all.cash[i]), mtot = r.sessions.map((_, i) => mk.nego[i] + mk.cash[i]);
  const share = (v: Num, m: Num, rv: Num): Num => (fin(v) && fin(m) && fin(rv) && m + rv > 0 ? (v / (m + rv)) * 100 : null);
  const tl = (['1', '5', '20'] as const).map((w): Tile => {
    const k = +w, v = sumRange(tot, E - k + 1, E), sh = share(v, sumRange(mtot, E - k + 1, E), fullSum(reg, E, k)), pc = pctlSeries(tot, E, k);
    return { k: W.p1.tiles[w], sub: W.p1.tileSub[w], v: rp(v), c: '', extra: fin(sh) ? W.b1.tile(pctNz(sh, 1, false)) : '—', pc: fin(pc) ? +int(pc) : null };
  });
  const a = Math.max(0, E - n + 1), dates = r.sessions.slice(a, E + 1);
  const ih = dates.map(d => { const i = b.ihsg.dates.indexOf(d); return i < 0 ? null : b.ihsg.close[i] });
  const sh = dates.map((_, j) => share(tot[a + j], mtot[a + j], reg[a + j]));
  return { r, all, tl, dates, nego: all.nego.slice(a, E + 1), cash: all.cash.slice(a, E + 1), reg: reg.slice(a, E + 1), share: sh, ih };
}
function b1Body(_id: string, el: HTMLElement) {
  const d = b1Data(); if (typeof d === 'string') return wait(el, d);
  el.innerHTML = `${tiles(d.tl)}<div class="sess" id="ss-b1"></div>`; fitTiles(el);
  drawSessions(el.querySelector('#ss-b1') as HTMLElement, { id: 'b1', dates: d.dates, bars: [{ name: W.b1.legend.nego, v: d.nego, color: 'var(--navy)' }, { name: W.b1.legend.cash, v: d.cash, color: 'var(--c3)' }], right: { name: W.b1.legend.ihsg, v: d.ih, color: 'var(--text-2)', fmt: v => int(v) }, barFmt: v => rp(v) });
}

/* ---------------- p2 and p3: the sectors ----------------
   EXEC-UI-CONSISTENCY 3A (the user 2026-12-12): a click on a sector selects it and marks it (--pick and the ribbon), again
   clears it; it no longer opens the window by itself (a chart click never navigates): the card's expand button opens the
   window on the selected sector, where a click on a sector lists its stocks. p2's legend (above the chart) hides or shows
   the previous or the latest window and draws only the chart again. */
/** p2's two series: the window before (grey) and the latest (up/down) */
export const P2_HID = new Set<string>();
export const P2_SIDES = (id: string) => [{ key: 'prev', label: `${W.p2.prev} ${P.prevLabel(P.wOf(id))}`, color: 'var(--lb-dim)' }, { key: 'last', label: `${W.p2.last} ${C.wLabel(P.wOf(id))}`, color: 'var(--up)' }];
export function p2Svg(rows: NonNullable<Exclude<ReturnType<typeof P.sectorSums>, string>>['rows'], w: number, sel: string | null, hid: Set<string> = P2_HID): string {
  const R = rows.filter(r => fin(r.last)).sort((a, b) => (b.last as number) - (a.last as number)), rh = 28, L = 112, Rr = 92, h = R.length * rh + 34;
  const showPrev = !hid.has('prev'), showLast = !hid.has('last');
  const mx = Math.max(1, ...R.flatMap(r => [Math.abs(r.last as number), Math.abs((r.prev ?? 0) as number)])), X = (v: number) => L + ((v + mx) / (2 * mx)) * (w - L - Rr);
  let s = `<svg class="dbl" viewBox="0 0 ${w} ${h}" width="${w}" height="${h}" role="img" aria-label="${esc(rows.map(r => `${r.sec} ${rp(r.last, true)}`).join(', '))}"><line x1="${X(0)}" x2="${X(0)}" y1="4" y2="${h - 30}" stroke="var(--chart-base)"/>`;
  R.forEach((r, i) => {
    const y = 14 + i * rh, l = r.last as number, pv = r.prev;
    s += `<g class="sr${r.sec === sel ? ' on' : ''}${r.picked ? ' pk' : ''}" data-sec="${esc(r.sec)}" tabindex="0" role="button" aria-pressed="${r.sec === sel}" data-tip="${esc(`<b>${esc(r.sec)}</b><br>Last ${rp(l, true)} · previous ${rp(pv, true)}${fin(pv) ? ` · change ${rp(l - pv, true)}` : ''} · ${r.n} stocks`)}"><rect x="0" y="${y - 12}" width="${w}" height="${rh}" fill="transparent"/><rect class="rb" x="0" y="${y - 9}" width="3" height="${rh - 6}" rx="1.5"/><text class="sl" x="6" y="${y + 4}">${esc(r.sec)}</text>${fin(pv) && showPrev && showLast ? `<line x1="${X(pv)}" x2="${X(l)}" y1="${y}" y2="${y}" stroke="var(--lb-dim)" stroke-width="2"/>` : ''}${fin(pv) && showPrev ? `<circle cx="${X(pv)}" cy="${y}" r="4" fill="var(--lb-dim)"/>` : ''}${showLast ? `<circle cx="${X(l)}" cy="${y}" r="5" class="${l >= 0 ? 'cup' : 'cdn'}"/>` : ''}<text class="sv ${cls(l)}" x="${w - 6}" y="${y + 4}" text-anchor="end">${esc(rp(l, true))}</text></g>`;
  });
  s += `<text class="ax" x="${X(-mx)}" y="${h - 14}">${esc(rpAxis(-mx))}</text><text class="ax" x="${X(0)}" y="${h - 14}" text-anchor="middle">0</text><text class="ax" x="${X(mx)}" y="${h - 14}" text-anchor="end">${esc(rpAxis(mx))}</text><text class="ax" x="${L}" y="${h - 2}">${esc(W.p2.netSell)}</text><text class="ax" x="${w - Rr}" y="${h - 2}" text-anchor="end">${esc(W.p2.netBuy)}</text></svg>`;
  return s;
}
/** p2's legend above its chart; a click draws the chart again (`draw`) */
export function p2Legend(host: HTMLElement, id: string, draw: () => void) {
  host.innerHTML = legendHtml(P2_SIDES(id).map(x => ({ ...x, on: !P2_HID.has(x.key) })), 'Windows of the chart');
  wireLegend(host, (k, on) => { if (on) P2_HID.delete(k); else P2_HID.add(k); draw() });
}
/** a sector row or band selected on a card: marked in place (the rows stay the same nodes, PAGE_PERFORMANCE rule 3) */
function secPick(id: string, el: HTMLElement, sec: string) {
  S.secSel[id] = S.secSel[id] === sec ? null : sec;
  el.querySelectorAll<HTMLElement>('[data-sec]').forEach(g => { const on = g.dataset.sec === S.secSel[id]; g.classList.toggle('on', on); g.setAttribute('aria-pressed', String(on)) });
}
function bindSecs(id: string, el: HTMLElement) {
  el.querySelectorAll<HTMLElement>('[data-sec]').forEach(g => { g.onclick = () => secPick(id, el, g.dataset.sec as string); g.onkeydown = e => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); secPick(id, el, g.dataset.sec as string) } } });
}
function p2Body(id: string, el: HTMLElement) {
  const d = P.sectorSums(P.wOf(id)); if (typeof d === 'string') return wait(el, d);
  if (S.secSel[id] && !d.rows.some(r => r.sec === S.secSel[id])) S.secSel[id] = null;
  el.innerHTML = '<div class="p2lg"></div><div class="dblw"></div>';
  const box = el.querySelector('.dblw') as HTMLElement;
  const draw = () => { const w = Math.max(240, Math.floor(box.getBoundingClientRect().width)); box.innerHTML = p2Svg(d.rows, w, S.secSel[id] ?? null); bindSecs(id, box) };
  p2Legend(el.querySelector('.p2lg') as HTMLElement, id, draw);
  draw();
}
export function p3Html(id: string, rows: NonNullable<Exclude<ReturnType<typeof P.sectorSums>, string>>['rows'], sel: string | null): string {
  const R = rows.filter(r => fin(r.last)).sort((a, b) => (b.last as number) - (a.last as number)), mx = Math.max(1, ...R.map(r => Math.abs(r.last as number)));
  return `<div class="p3"><div class="p3h"><span>${esc(W.p3.cols.s)}</span><span></span><span>${esc(W.p3.cols.net)} ${esc(C.wLabel(P.wOf(id)))}</span><span>${esc(W.p3.cols.nv)}</span><span>${esc(W.p3.cols.p)}</span></div>${R.map(r => {
    const l = r.last as number, nv = fin(r.val) && r.val > 0 ? (l / r.val) * 100 : null;
    return `<div class="p3r${r.sec === sel ? ' on' : ''}${r.picked ? ' pk' : ''}" data-sec="${esc(r.sec)}" tabindex="0" role="button" aria-pressed="${r.sec === sel}" data-tip="${esc(`<b>${esc(r.sec)}</b><br>${r.n} stocks · net ${rp(l, true)}${fin(nv) ? ` · ${pctNz(nv)} of the sector's value traded` : ''}${fin(r.pc) ? ` · percentile ${int(r.pc)} of its own year` : ''}<div class="tipb">${esc(W.p3.bar)}</div>`)}"><b><span class="nl">${esc(r.sec)}</span><span class="ns">${esc(sectorShort(r.sec))}</span></b><span class="dv"><i class="${l >= 0 ? 'up' : 'down'}" style="width:${((Math.abs(l) / mx) * 50).toFixed(1)}%;${l >= 0 ? 'left:50%' : `right:50%`}"></i></span><span class="${cls(l)}">${esc(rp(l, true))}</span><span class="mut">${esc(pctNz(nv))}</span><span class="pc">${fin(r.pc) ? `<span class="pt"><i style="left:${(r.pc as number).toFixed(0)}%"></i></span>${int(r.pc)}` : '—'}</span></div>`;
  }).join('')}</div>`;
}
function p3Body(id: string, el: HTMLElement) {
  const d = P.sectorSums(P.wOf(id)); if (typeof d === 'string') return wait(el, d);
  if (S.secSel[id] && !d.rows.some(r => r.sec === S.secSel[id])) S.secSel[id] = null;
  el.innerHTML = p3Html(id, d.rows, S.secSel[id] ?? null);
  bindSecs(id, el);
}

/* ---------------- p6: the buy-day grid ---------------- */
export function p6Html(n: number): string {
  const f = P.dayFigs(); if (typeof f === 'string') return P.waitHtml(f);
  // the cells' dates from the same figures as the cells (C1207-E01: one group's series, one group's dates)
  const buy = P.wOf('p6') === 'buy', E = f[0]?.E ?? -1, dates = (f[0]?.dates ?? []).slice(Math.max(0, E - 19), E + 1);
  const R = f.filter(x => x.b20 !== null && fin(x.n20)).sort((a, b) => (buy ? (b.b20 as number) - (a.b20 as number) || (b.n20 as number) - (a.n20 as number) : (b.s20 as number) - (a.s20 as number) || (a.n20 as number) - (b.n20 as number)) || (a.s.t < b.s.t ? -1 : 1)).slice(0, n);
  return `<div class="wgr"><div class="wgh"><span>${esc(W.p6.cols.t)}</span><span class="wgd">${dates.map((x, i) => `<i>${i % 5 === 0 ? esc(dShort(x)) : ''}</i>`).join('')}</span><span>${esc(W.p6.order[buy ? 'buy' : 'sell'])}</span><span>${esc(W.p6.cols.streak)}</span><span>${esc(W.p6.cols.net)}</span></div>${R.map(x => {
    const a = x.a ?? [], cells = dates.map((dd, i) => { const v = a[E - 19 + i] ?? null; return `<i class="${fin(v) && v > 0 ? 'up' : fin(v) && v < 0 ? 'dn' : ''}" title="${esc(W.p6.cell(dd, v))}"></i>` }).join('');
    return `<div class="wgx${x.s.t === S.sel ? ' on' : ''}" data-t="${esc(x.s.t)}" tabindex="0" role="button" data-tip="${esc(P.tipOf(x.s))}"><b>${esc(x.s.t)}</b><span class="wgd">${cells}</span><span class="n">${esc(W.p6.of(buy ? (x.b20 as number) : (x.s20 as number)))}</span><span class="n ${cls(x.streak)}">${esc(W.p6.streak(x.streak))}</span><span class="n ${cls(x.n20)}">${esc(rp(x.n20, true))}</span></div>`;
  }).join('')}</div>`;
}
function p6Body(_id: string, el: HTMLElement) { el.innerHTML = p6Html(12) }

/* ---------------- sp-net and sp-cons: the side tables ---------------- */
export function spCols(id: string, card: boolean): Col<P.DayFig>[] {
  const t: Col<P.DayFig> = { k: 't', label: W.spnet.cols.t, l: true, text: true, cut: true, w: card ? 128 : 190, get: r => r.s.t, html: r => `<td class="l"><span class="sym">${esc(r.s.t)}</span><span class="sub">${esc(r.s.name)}</span></td>` };
  const s: Col<P.DayFig> = { k: 'ss', label: W.spnet.cols.s, l: true, text: true, cut: true, w: 120, get: r => r.s.sector, html: r => `<td class="l"><span class="secn">${esc(r.s.sector)}</span></td>` };
  const rpC = (k: 'n1' | 'n5' | 'n20', label: string, w = card ? 86 : 96): Col<P.DayFig> => ({ k, label, w, get: r => r[k], html: r => `<td class="${cls(r[k])}">${rp(r[k], true)}</td>` });
  const pcC = (k: 'nv5' | 'nv20', label: string): Col<P.DayFig> => ({ k, label, w: card ? 84 : 108, get: r => r[k], html: r => `<td class="${cls(r[k])}">${pctNz(r[k])}</td>` });
  const days = (k: 'b5' | 'b20' | 'b60', label: string, of: number): Col<P.DayFig> => ({ k, label, w: card ? 74 : 86, get: r => r[k], html: r => `<td>${r[k] === null ? '—' : `${r[k]}/${of}`}</td>` });
  const stk: Col<P.DayFig> = { k: 'streak', label: W.spcons.cols.streak, w: 64, get: r => r.streak, html: r => `<td class="${cls(r.streak)}">${r.streak ? snum(r.streak, 0) : '0'}</td>` };
  // the window's sorted columns leave room for their header's mark ("Buy days 20 ▼1", "Net buy 20D ▼": C1207-E08), taken
  // from the name column, so the table keeps its width
  const tw: Col<P.DayFig> = { ...t, w: card ? 128 : id === 'spnet' ? 178 : 166 };
  if (id === 'spnet') return card ? [t, rpC('n5', W.spnet.cols.d5), rpC('n20', W.spnet.cols.m1), pcC('nv5', W.spnet.cols.nv5)] : [tw, s, rpC('n1', W.spnet.cols.d1), rpC('n5', W.spnet.cols.d5), rpC('n20', W.spnet.cols.m1, 108), pcC('nv5', W.spnet.cols.nv5), days('b20', W.spnet.cols.b20, 20)];
  return card ? [t, days('b20', W.spcons.cols.b20, 20), stk, rpC('n20', W.spcons.cols.d20, 96)] : [tw, { ...s, w: 112 }, { ...days('b20', W.spcons.cols.b20, 20), w: 112 }, days('b5', W.spcons.cols.b5, 5), days('b60', W.spcons.cols.b60, 60), stk, rpC('n20', W.spcons.cols.d20, 120), pcC('nv20', W.spcons.cols.nv20)];
}
/** sp-net: every stock of the universe with a group net; sp-cons: those with a positive group net over 1M */
export function spRows(id: string, f: P.DayFig[]): P.DayFig[] { return id === 'spnet' ? f.filter(x => fin(x.n5) || fin(x.n20)) : f.filter(x => fin(x.n20) && (x.n20 as number) > 0) }
export const spBase = (id: string, k = 'b20') => (id === 'spnet' ? [{ k: 'n20', dir: -1 as const }] : k === 'd20' ? [{ k: 'n20', dir: -1 as const }] : [{ k: 'b20', dir: -1 as const }, { k: 'n20', dir: -1 as const }]);
function spBody(id: string, el: HTMLElement) {
  const f = P.dayFigs();
  const sub = el.parentElement?.querySelector('.ttl-s');
  if (typeof f === 'string') { if (sub) sub.textContent = ''; return wait(el, f) }
  const rows = spRows(id, f);
  if (sub) sub.textContent = `${id === 'spnet' ? W.spnet.short(rows.length, C.groupDesc(), W.bar.gate[S.gate]) : W.spcons.short(rows.length)} · ${W.win.to9(C.base().brokerDate)}`;
  if (!el.querySelector(':scope > .spq')) el.innerHTML = `<label class="q spq">${SEARCH}<input type="search" placeholder="${esc(W.search)}" aria-label="${esc(W.search)}" value="${esc(S.q.get(id) ?? '')}"></label><div class="sptab"></div>`;
  const inp = el.querySelector('.spq input') as HTMLInputElement, host = el.querySelector('.sptab') as HTMLElement;
  const tv = drawTable(host, { id, cols: spCols(id, true), rows, key: r => r.s.t, name: r => r.s.name, rowH: 36, empty: W.noRows, base: spBase(id) }, pick);
  inp.oninput = () => { S.q.set(id, inp.value); tv.update() };
}

/* ---------------- Nego + Cash: b4, b5, b6 ---------------- */
const chip = (x: { b: string; f: 'F' | 'D' | null }) => `<span class="bk">${esc(x.b)}${x.f ? `<i class="fd ${x.f === 'F' ? 'f' : 'd'}" title="${esc(W.b4.chip[x.f])}">${x.f}</i>` : ''}</span>`;
const sideList = (xs: { b: string; f: 'F' | 'D' | null }[], max = 3) => xs.slice(0, max).map(chip).join('') + (xs.length > max ? `<span class="more">+${xs.length - max}</span>` : '');
export const fSide = (r: NRRow) => { const b = r.buyers.some(x => x.f === 'F'), s = r.sellers.some(x => x.f === 'F'); return b && s ? 'both' : b ? 'buy' : s ? 'sell' : '' };
export function b4Cols(card: boolean): Col<NRRow>[] {
  const board = (r: NRRow, short: boolean) => `<span class="tg ${r.board === 'nego' ? 'info' : 'warn'}"${r.single ? ` title="${esc(W.b4.singleTip)}"` : ''}>${short ? (r.board === 'nego' ? 'N' : 'C') : r.board === 'nego' ? 'Nego' : 'Cash'}${r.single && !short ? ' · ' + esc(W.b4.single) : ''}</span>`;
  const all: Col<NRRow>[] = [
    { k: 'd', label: W.b4.cols.d, l: true, text: true, w: card ? 54 : 64, get: r => r.d, html: r => `<td class="l mut">${esc(dShort(r.d))}</td>` },
    { k: 't', label: W.b4.cols.t, info: card ? W.b4.info.t : undefined, l: true, text: true, w: card ? 82 : 70, get: r => r.t, html: r => `<td class="l"><span class="sym inl">${esc(r.t)}</span>${card ? ' ' + board(r, true) : ''}</td>` },
    { k: 'b', label: W.b4.cols.b, info: W.b4.info.b, l: true, text: true, w: 92, get: r => r.board, html: r => `<td class="l">${board(r, false)}</td>` },
    { k: 'v', label: W.b4.cols.v, w: card ? 80 : 92, get: r => r.v, html: r => `<td>${rp(r.v)}</td>` },
    { k: 'px', label: W.b4.cols.px, info: W.b4.info.px, w: 76, get: r => r.px, html: r => `<td>${price(r.px)}</td>` },
    { k: 'prem', label: W.b4.cols.prem, info: W.b4.info.prem, w: card ? 66 : 76, get: r => r.prem, html: r => `<td class="${cls(r.prem)}">${pctNz(r.prem)}</td>` },
    { k: 'buy', label: W.b4.cols.buy, info: W.b4.info.buy, l: true, gp: true, text: true, w: card ? 62 : 150, get: r => r.buyers[0]?.b ?? '', html: r => `<td class="l gpl">${sideList(r.buyers, card ? 1 : 4)}</td>` },
    { k: 'sell', label: W.b4.cols.sell, info: W.b4.info.sell, l: true, text: true, w: card ? 62 : 150, get: r => r.sellers[0]?.b ?? '', html: r => `<td class="l">${sideList(r.sellers, card ? 1 : 4)}</td>` },
    { k: 'f', label: W.b4.cols.f, l: true, text: true, w: 70, get: r => fSide(r), html: r => `<td class="l">${esc(W.b4.fside[fSide(r)] ?? '—')}</td>` },
  ];
  return card ? all.filter(c => !['px', 'f', 'b'].includes(c.k)) : all;
}
/** b4's own order (b4Rows'), marked on its headers (C1207-E08's mechanism): the newest day first, then the largest value */
export const B4_BASE = [{ k: 'd', dir: -1 as const }, { k: 'v', dir: -1 as const }];
export function b4Rows(): NRRow[] | string { const a = P.nrStocks(P.wOf('b4')); return typeof a === 'string' ? a : a.rows.slice().sort((x, y) => (y.d < x.d ? -1 : y.d > x.d ? 1 : y.v - x.v)) }
function b4Body(id: string, el: HTMLElement) {
  const rows = b4Rows(); if (typeof rows === 'string') return wait(el, rows);
  if (!el.querySelector(':scope > .spq')) el.innerHTML = `<div class="tbar"><label class="q spq">${SEARCH}<input type="search" placeholder="${esc(W.searchBroker)}" aria-label="${esc(W.searchBroker)}" value="${esc(S.q.get(id) ?? '')}"></label><span class="cnt"></span></div><div class="sptab"></div>`;
  (el.querySelector('.cnt') as HTMLElement).textContent = W.b4.count(rows.length);
  const inp = el.querySelector('.spq input') as HTMLInputElement;
  const tv = drawTable(el.querySelector('.sptab') as HTMLElement, { id, cols: b4Cols(true), rows, key: r => r.t, name: r => r.buyers.concat(r.sellers).map(x => x.b).join(' '), rowH: 36, empty: W.noRows, base: B4_BASE, onInfo: infAt(el) }, pick);
  inp.oninput = () => { S.q.set(id, inp.value); tv.update() };
}
export interface B5Row { s: Stock; v: number; prem: Num; px: Num; daily: Num; x: Num }
export function b5Rows(): B5Row[] | string {
  const a = P.nrStocks(P.wOf('b5')); if (typeof a === 'string') return a;
  const b = C.base(), out: B5Row[] = [];
  for (const [t, o] of a.m) { const s = b.stocks[b.byT.get(t) ?? -1]; if (!s) continue; out.push({ s, v: o.v, prem: nrPrem(o), px: nrPx(o), daily: s.size, x: fin(s.size) && s.size > 0 ? o.v / s.size : null }) }
  return out;
}
export function b5Cols(card: boolean): Col<B5Row>[] {
  const all: Col<B5Row>[] = [
    { k: 't', label: W.b5.cols.t, l: true, text: true, cut: true, w: card ? 68 : 170, get: r => r.s.t, html: r => `<td class="l"><span class="sym">${esc(r.s.t)}</span>${card ? '' : `<span class="sub">${esc(r.s.name)}</span>`}</td>` },
    { k: 'prem', label: W.b5.cols.prem, info: W.b5.info.prem, w: 120, get: r => r.prem, html: r => `<td class="${cls(r.prem)}">${pctNz(r.prem)}</td>` },
    { k: 'px', label: W.b5.cols.px, info: W.b5.info.px, w: 80, get: r => r.px, html: r => `<td>${price(r.px)}</td>` },
    // C1207-F07: the close of the broker date, named so: over several days the premium is against each day's own close
    { k: 'close', label: W.table.closeAt(C.base().brokerDate), tip: W.table.closeTip(C.base().brokerDate), w: 76, get: r => r.s.close, html: r => `<td>${price(r.s.close)}</td>` },
    { k: 'v', label: W.b5.cols.v, w: 92, get: r => r.v, html: r => `<td>${rp(r.v)}</td>` },
    { k: 'daily', label: W.b5.cols.daily, info: W.b5.info.daily, w: 92, get: r => r.daily, html: r => `<td>${rp(r.daily)}</td>` },
    { k: 'x', label: W.b5.cols.x, info: W.b5.info.x, w: 84, get: r => r.x, html: r => `<td>${fin(r.x) ? r.x.toFixed(r.x >= 10 ? 0 : 1) + '×' : '—'}</td>` },
  ];
  return card ? all.filter(c => ['t', 'prem', 'v', 'x'].includes(c.k)) : all;
}
function b5Body(id: string, el: HTMLElement) {
  const rows = b5Rows(); if (typeof rows === 'string') return wait(el, rows);
  if (!el.querySelector(':scope > .spq')) el.innerHTML = `<div class="tbar"><label class="q spq">${SEARCH}<input type="search" placeholder="${esc(W.search)}" aria-label="${esc(W.search)}" value="${esc(S.q.get(id) ?? '')}"></label><span class="cnt"></span></div><div class="sptab"></div>`;
  (el.querySelector('.cnt') as HTMLElement).textContent = W.b5.count(rows.length);
  const inp = el.querySelector('.spq input') as HTMLInputElement;
  const tv = drawTable(el.querySelector('.sptab') as HTMLElement, { id, cols: b5Cols(true), rows, key: r => r.s.t, name: r => r.s.name, rowH: 36, empty: W.noRows, base: [{ k: 'prem', dir: -1 }], onInfo: infAt(el) }, pick);
  inp.oninput = () => { S.q.set(id, inp.value); tv.update() };
}
/* EXEC-REFINE-23DEC D18 (the user 2026-12-23: "kita buat simple saja ... Cukup simple table ... mirip-mirip dengan expandable
   panel yang lain"): the page's own table, no bars; Total is the two nets together. The table starts in the order of the
   off-board net's size, marked on that column (table.ts baseAt), its ⓘ says so. */
export interface B6Row { s: Stock; nr: number; reg: Num; tot: Num }
export function b6Rows(): B6Row[] | string {
  const w = P.wOf('b6'), a = P.nrStocks(w); if (typeof a === 'string') return a;
  const b = C.base(), out: B6Row[] = [];
  let reg: (s: Stock) => Num = s => (w === '1' ? s.fn1 : w === '5' ? s.fn5 : s.fn20);
  // Custom: the Regular foreign net over the same range on overview-stocks' own dates; a range that starts before them has
  // none (b6Note says why and from when, C1207-F03), never the part the series has
  if (w === 'c') { C.needDaily(); const d = C.okOf(S.daily); if (!d) return C.waitOf(S.daily) as string; const r = C.winOf(d.fnet.dates, 'c'); reg = s => { const x = d.fnet.byT.get(s.t); return x && r ? sumRange(x, r[0], r[1]) : null } }
  for (const [t, o] of a.m) { const s = b.stocks[b.byT.get(t) ?? -1], nr = nrFNet(o); if (!s || !fin(nr) || nr === 0) continue; const g = reg(s); out.push({ s, nr, reg: g, tot: fin(g) ? nr + g : null }) }
  return out;
}
const b6Same = (r: B6Row) => (fin(r.reg) && r.reg !== 0 ? Math.sign(r.reg) === Math.sign(r.nr) : null);
export const B6_BASE = [{ k: 'abs', dir: -1 as const }];
export function b6Cols(card: boolean): Col<B6Row>[] {
  const c = W.b6.cols, n = W.b6.info, net = (k: string, label: string, w: number, f: (r: B6Row) => Num, info: string): Col<B6Row> => ({ k, label, w, info, get: f, html: r => { const t = esc(rpCol(f(r))).replace('Rp ', '<span class="cur">Rp </span>'); return `<td class="${cls(f(r))}">${k === 'tot' ? `<b>${t}</b>` : t}</td>` } });
  return [
    { k: 't', label: card ? c.t : W.table.t, l: true, text: true, cut: !card, w: card ? 64 : 156, get: r => r.s.t, html: r => `<td class="l"><span class="sym">${esc(r.s.t)}</span>${card ? '' : `<span class="sub">${esc(r.s.name)}</span>`}</td>` },
    net('nr', c.nr, card ? 104 : 120, r => r.nr, n.nr(P.boardWord())), net('reg', c.reg, card ? 104 : 120, r => r.reg, n.reg), net('tot', c.tot, 96, r => r.tot, n.tot),
    { k: 'dir', label: c.dir, l: true, text: true, w: 76, info: n.dir, gp: true, get: r => { const x = b6Same(r); return x === null ? null : x ? W.b6.same : W.b6.opp }, html: r => { const x = b6Same(r); return `<td class="l gpl${x === false ? ' opp' : ''}">${x === null ? '—' : esc(x ? W.b6.same : W.b6.opp)}</td>` } },
    { k: 'abs', label: c.abs, w: 0, hid: true, get: r => Math.abs(r.nr), html: () => '<td class="hid"></td>' },
  ];
}
function b6Body(id: string, el: HTMLElement) {
  const rows = b6Rows(); if (typeof rows === 'string') return wait(el, rows);
  if (!el.querySelector(':scope > .tbar')) el.innerHTML = `<div class="tbar"><label class="q spq">${SEARCH}<input type="search" placeholder="${esc(W.search)}" aria-label="${esc(W.search)}" value="${esc(S.q.get(id) ?? '')}"></label><span class="cnt"></span></div><div class="sptab"></div>`;
  (el.querySelector('.cnt') as HTMLElement).textContent = W.b6.count(rows.length);
  const inp = el.querySelector('.spq input') as HTMLInputElement;
  const tv = drawTable(el.querySelector('.sptab') as HTMLElement, { id, cols: b6Cols(true), rows, key: r => r.s.t, name: r => r.s.name, rowH: 36, empty: W.noRows, base: B6_BASE, baseAt: 'nr', onInfo: infAt(el) }, pick);
  inp.oninput = () => { S.q.set(id, inp.value); tv.update() };
}
