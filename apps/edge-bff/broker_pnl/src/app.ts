/* EXEC-BROKER-PNL P5: the page (the prototype's renderMain 2397, toolbar 1427, mainTable 1686, the ribbons 2395, the
   router 2433-2460), on the publisher's files (state.ts). No rail of its own (the shell draws it, D-07: the prototype's
   page buttons and its theme button go; the theme follows the shell's key, D-08); the Client filter is dropped (UD118);
   Custom and Alt+B on the main page only with broker_pnl_lab.custom (the beta, UD126). Fixes: D-11 the table's headers
   and rows are reached and used with the keyboard; D-12 one kind of empty state; D-15 the chevron selects its stock;
   D-16 the charts of a drawing are removed before it is replaced; D-17 the layout holds at 1000 px and on a phone. */
import * as M from './model.ts';
import { S, UI, boot, detail, filtTxt, hooks, isDef, perLabel, pricesThrough, result, retry, retryReturns, resetViews, type Res } from './state.ts';
import { bgClose, menuOpen } from './groups.ts';
import { lwDrop, LWZ } from './lw.ts';
import { drawScatter, fwx, renderInv, renderTrap, topSeg, wireTop } from './cards.ts';
import { closePicker, cusClose, cusPop, openPicker, pickBtn, rsEnd, rsHost, rsOpen, rsStart, rsTrack } from './controls.ts';
import { FW, fit, fwClose, fwDraw, fwOpen, route, winCustom } from './windows.ts';
import type { PnlApi } from './types.ts';
import { BEH, W } from './words.ts';

const $ = <T extends Element = HTMLElement>(s: string, r: ParentNode = document) => r.querySelector(s) as T | null;
const $$ = <T extends Element = HTMLElement>(s: string, r: ParentNode = document) => [...r.querySelectorAll(s)] as T[];
const esc = M.esc;
const NEXT = '<svg class="ic ic-sm" aria-hidden="true"><use href="#i-next"/></svg>';
const CHEV = (d: 'l' | 'r') => `<svg width="16" height="16" viewBox="0 0 16 16" aria-hidden="true"><path d="${d === 'l' ? 'M10 3L5 8l5 5' : 'M6 3l5 5-5 5'}" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round"/></svg>`;

/* ---------- the header and the filter bar ---------- */
function pills() {
  const m = S.meta; if (!m) return '';
  const res = result(), per = res.per, short = per && per.preset && per.sessions < (({ '20D': 20, '1M': 21, '3M': 63, '6M': 126 } as Record<string, number>)[per.key] ?? 0);
  // the price date and its note come with the price returns (UD129: the meta's stamp ignores the later prices)
  const notes = [...(short && per ? [W.notes.short(per.sessions)] : []), ...(Array.isArray(m.notes) ? m.notes : m.notes ? [m.notes] : []), ...S.retNotes].map(String);
  const px = pricesThrough();
  return `${px ? `<span class="pill pos" title="${esc(W.pills.pricesTip)}"><span class="dot"></span>${esc(W.pills.prices(M.fDW(px)))}</span>` : ''}<span class="pill warn" title="${esc(W.pills.brokerTip)}"><span class="dot"></span>${esc(W.pills.broker(M.fDW(m.as_of)))}</span>${notes.length ? `<span class="pill dnote" tabindex="0" title="${esc(notes.slice(0, 12).join('\n'))}"><span class="dot"></span>${esc(W.pills.notes(notes.length))}</span>` : ''}`;
}
/** the Accumulation buttons: one per criterion edge-bff serves (catalog/broker_pnl_criteria.json), its label and tooltip
    with the parameters written in (the page names no criterion) */
function accOpts(): [string, string, string][] {
  return S.criteria.map(c => {
    const tip = M.critText(c.tip, c, S.figures), held = c.release ? W.bar.accRelease[c.release] : '';
    return [c.id, M.critText(c.label, c, S.figures), held ? `${tip}. ${held}` : tip] as [string, string, string];
  });
}
function seg(name: string, opts: [string, string, string?][], val: string, label: string) {
  return `<div class="seg sm${val !== (M.DEF as any)[name] ? ' chg' : ''}" role="radiogroup" aria-label="${esc(label)}" data-f="${name}">${opts.map(([v, l, tt]) => `<button type="button" role="radio" aria-checked="${v === val}" class="${v === val ? 'on' : ''}" data-v="${v}"${tt ? ` title="${esc(tt)}"` : ''}>${esc(l)}</button>`).join('')}</div>`;
}
function toolbar() {
  const F = S.F, changed = (Object.keys(M.DEF) as (keyof M.Filters)[]).some(k => k !== 'per' && k !== 'cus' && !isDef(F, k));
  const per: [string, string, string?][] = M.PRESETS.map(p => [p, p]);
  if (S.canCustom) per.push(['CUS', W.bar.custom, F.cus ? W.bar.customSet(M.fDY(F.cus.from), M.fDY(F.cus.to)) : W.bar.customTip]);
  const res = result(), note = res.daily === 'wait' ? W.bar.waitDaily : res.daily === 'failed' ? W.bar.dailyFailed : '';
  return `<div class="card tb" role="toolbar" aria-label="${W.bar.filters}">
    <div class="g"><span class="plab">${W.bar.period}</span>${seg('per', per, F.per, W.bar.period)}</div>
    <div class="g"><span class="plab">${W.bar.show}</span>${seg('st', [['all', W.bar.all], ['uw', W.bar.uw], ['pf', W.bar.pf]], F.st, W.bar.show)}</div>
    <div class="g"><span class="plab">${W.bar.behaviour}</span>${seg('beh', [['all', W.bar.all], ...(M.BKEYS.map(k => [k, BEH[k]]) as [string, string][])], F.beh, W.bar.behaviour)}</div>
    <div class="g"><span class="plab">${W.bar.investor}</span>${seg('typ', [['all', W.bar.all], ['D', W.bar.domestic], ['F', W.bar.foreign]], F.typ, W.bar.investor)}</div>
    <div class="g"><span class="plab">${W.bar.broker}</span>${pickBtn('brk', F.brk)}</div>
    <div class="g"><span class="plab">${W.bar.accumulation}</span>${seg('acc', [['all', W.bar.any], ...accOpts()], F.acc, W.bar.accumulation)}</div>
    <span class="sp"></span>${changed ? `<button type="button" class="rst" id="rst">${W.bar.reset}</button>` : ''}
    ${note ? `<div class="nt" role="status">${esc(note)}</div>` : ''}
  </div>`;
}
function setF(k: keyof M.Filters, v: unknown) { (S.F as any)[k] = v; if (k === 'per') { for (const z in LWZ) delete LWZ[z]; resetViews() } render() }
function bindToolbar(root: HTMLElement) {
  $$('.seg[data-f] button', root).forEach(b => b.addEventListener('click', e => {
    const f = (b.parentNode as HTMLElement).dataset.f as keyof M.Filters, v = b.dataset.v as string;
    if (v === 'CUS') { e.stopPropagation(); const per = result().per; cusPop(b, S.meta?.sessions ?? [], per ? { from: per.from, to: per.to } : null, r => setCustom(r), M.mainCustomMax(S.meta?.periods)); return }
    setF(f, v);
  }));
  $$('.pkb[data-pk]', root).forEach(b => b.addEventListener('click', e => { e.stopPropagation(); openPicker(b, (k, v) => setF(k, v)) }));
  const r = $('#rst', root); if (r) r.addEventListener('click', () => { const keep = { per: S.F.per, cus: S.F.cus }; S.F = { ...M.fresh(), ...keep }; render() });
}
/** the page's Custom period (beta: broker_pnl_lab.custom) */
function setCustom(r: { from: string; to: string }) { S.F.per = 'CUS'; S.F.cus = r; for (const z in LWZ) delete LWZ[z]; resetViews(); render(true) }

/* ---------- the stock table (prototype 1686-1710; D-11) ---------- */
type Col = { k: string; l: string; c?: string; tip?: string; g?: true; v(r: M.Row): number | string; h(r: M.Row): string };
/** the columns sorted with their smallest value first on the first click: the names, the loss of the underwater view and
    the depth (the deepest first) */
const ASC_FIRST = (k: string, uw: boolean) => k === 't' || k === 'ss' || (k === 'unr' && uw) || k === 'depth';
/** a date kept on one line when its head wraps (9 Nov, not 9 / Nov) */
const nb = (s: string) => s.replace(/ /g, '\u00a0');
function mainTable(res: Res) {
  const uw = res.mode === 'uw', F = S.F, per = res.per, ret = S.ret;
  const tdn = (v: number, f: (x: number) => string) => (M.fin(v) ? `<td class="${M.cls(v)}">${f(v)}</td>` : '<td class="zero">—</td>');
  const cols: Col[] = [
    { k: 't', l: W.table.cols.t, c: 'l', v: r => r.t, h: r => `<td class="l sk"><span class="sym">${esc(r.t)}</span><span class="nmx" title="${esc(r.name)}">${esc(r.name)}</span></td>` },
    { k: 'ss', l: W.table.cols.ss, c: 'l', v: r => r.sector, h: r => `<td class="l"><span class="secp2" title="${esc(r.sector)}">${esc(r.sector)}</span></td>` },
    { k: 'last', l: W.table.cols.last(nb(M.fD(per?.to))), v: r => r.last, h: r => `<td>${M.fPx(r.last)}</td>` },
    { k: 'chg', l: W.table.cols.chg(perLabel(F)), v: r => (M.fin(r.chg) ? r.chg : -9), h: r => tdn(r.chg, v => M.fPct(v, 1)) },
    { k: 'netL', l: W.table.cols.netL, v: r => r.netL, h: r => `<td class="${M.cls(r.netL)}">${M.fK(r.netL)}</td>` },
    { k: 'netF', l: W.table.cols.netF, tip: W.table.netFTip, v: r => (M.fin(r.netF) ? r.netF : 0), h: r => tdn(r.netF, v => M.fPct(v, 1)) },
    { k: 'corr', l: W.table.cols.corr, tip: W.table.corrTip, v: r => (M.fin(r.corr) ? r.corr : -9), h: r => (M.fin(r.corr) ? `<td>${M.sg(r.corr)}${Math.abs(r.corr).toFixed(2)}</td>` : '<td class="zero">—</td>') },
    { k: 'gCost', l: W.table.cols.gCost, v: r => (M.fin(r.gCost) ? r.gCost : 0), h: r => (M.fin(r.gCost) ? `<td>${M.fPx(r.gCost)}</td>` : '<td class="zero">—</td>') },
    { k: 'gDist', l: W.table.cols.gDist, v: r => (M.fin(r.gDist) ? r.gDist : 9), h: r => (M.fin(r.gDist) ? `<td class="${M.cls(r.gDist)}" style="background:color-mix(in srgb, var(${r.gDist < 0 ? '--red' : '--up'}) ${Math.round(Math.min(1, Math.abs(r.gDist) / 0.3) * 14)}%, transparent)">${M.fPct(r.gDist, 1)}</td>` : '<td class="zero">—</td>') },
    { k: 'unr', l: W.table.cols.unr, v: r => r.unr, h: r => (r.hInv ? `<td class="${M.cls(r.unr)} mt-k">${M.fRp(r.unr)}</td>` : '<td class="zero">—</td>') },
    { k: 'uw', l: W.table.cols.uw, v: r => (r.held ? r.nUW / r.held : 0), h: r => `<td class="${r.nUW ? 'down2' : 'zero'}"><span class="uwc">${esc(W.table.of(r.nUW, r.held))}<i style="background:linear-gradient(90deg,var(--red) ${(r.held ? (r.nUW / r.held) * 100 : 0).toFixed(0)}%,var(--sel) 0)"></i></span></td>` },
    // UD129: the side panel's two figures of the stock, as columns (the panel went 2026-12-05)
    { k: 'depth', l: W.table.cols.depth, tip: W.table.depthTip, v: r => (M.fin(r.depth) ? r.depth : 9), h: r => tdn(r.depth, v => M.fPct(v, 1)) },
    { k: 'nearest', l: W.table.cols.nearest, tip: W.table.nearestTip, v: r => (M.fin(r.nearest) ? r.nearest : -1),
      h: r => (M.fin(r.nearest) ? `<td class="nrc" title="${esc(W.table.nearestCell(M.fPx(r.nearest), M.fPct(r.near, 1), M.fD(per?.to)))}">${M.fPx(r.nearest)}<span class="nd">${M.fPct(r.near, 1)}</span></td>` : '<td class="zero">—</td>') },
    // UD129: the price returns to the newest price date (not the broker date); their horizons, labels and count are the
    // returns file's (the publisher's RETURNS), none is named here
    ...(ret?.horizons ?? []).map((hz, i): Col => ({ k: `ret:${hz.key}`, l: hz.key, g: true,
      tip: W.table.retTip(hz.key, hz.sessions, M.fDW(ret?.through), M.fDY(hz.from), M.fDW(ret?.broker ?? S.meta?.as_of)),
      v: r => { const x = M.retOf(ret, r.t, i); return M.fin(x) ? x : -9 }, h: r => tdn(M.retOf(ret, r.t, i), v => M.fPct(v, 1)) })),
  ];
  // the sort column by its key (a column the files no longer give falls back to Unrealized P&L)
  const col = cols.find(c => c.k === (UI.SORT.k || 'unr')) ?? (cols.find(c => c.k === 'unr') as Col), sk = col.k;
  const dir = UI.SORT.k && UI.SORT.k === sk ? UI.SORT.dir : uw ? 1 : -1;
  const rows = [...res.rows].sort((a, b) => { const x = col.v(a), y = col.v(b); return (x < y ? -1 : x > y ? 1 : 0) * dir });
  if (!S.SEL || !rows.find(r => r.t === S.SEL)) S.SEL = rows[0]?.t ?? null;
  // two header rows when the price returns are there: their group names the date they end on
  const grp = cols.filter(c => c.g), two = grp.length > 0;
  const thOf = (c: Col, span: boolean) => `<th${span && two ? ' rowspan="2"' : ''} class="sort ${c.c || ''}${c.k === sk ? ' on' : ''}" data-k="${esc(c.k)}" tabindex="0" aria-sort="${c.k === sk ? (dir > 0 ? 'ascending' : 'descending') : 'none'}"${c.tip ? ` title="${esc(c.tip)}"` : ''}>${esc(c.l)}${c.k === sk ? `<span class="ar">${dir > 0 ? '▲' : '▼'}</span>` : ''}</th>`;
  const chv = `<th class="chv"${two ? ' rowspan="2"' : ''}><span class="sr">${esc(W.table.open(''))}</span></th>`;
  const th = !two ? `<tr>${cols.map(c => thOf(c, false)).join('')}${chv}</tr>`
    : `<tr>${cols.filter(c => !c.g).map(c => thOf(c, true)).join('')}<th class="grp" colspan="${grp.length}" scope="colgroup" title="${esc(W.table.retGroupTip(M.fDW(ret?.through), M.fDW(ret?.broker ?? S.meta?.as_of)))}">${esc(W.table.retGroup(nb(M.fD(ret?.through))))}</th>${chv}</tr><tr class="r2">${grp.map(c => thOf(c, false)).join('')}</tr>`;
  const wait = res.waiting ? `<tr><td colspan="${cols.length + 1}" class="l es-row" role="status">${esc(res.waiting)}</td></tr>` : null;
  const fail = res.failed ? `<tr><td colspan="${cols.length + 1}" class="l es-row">${esc(res.failed.message)} <button type="button" class="btn sm" id="retryRes">${W.status.retry}</button></td></tr>` : null;
  const body = fail ?? wait ?? (rows.length ? rows.map(r => `<tr data-t="${esc(r.t)}" tabindex="${r.t === S.SEL ? 0 : -1}" aria-selected="${r.t === S.SEL}" class="${r.t === S.SEL ? 'on' : ''}">${cols.map(c => c.h(r)).join('')}<td class="chv"><button type="button" class="chvb" title="${esc(W.table.open(r.t))}" aria-label="${esc(W.table.open(r.t))}">${NEXT}</button></td></tr>`).join('')
    : `<tr><td colspan="${cols.length + 1}" class="l es-row">${W.table.empty} <button type="button" class="lnk" id="rst2">${W.table.resetAll}</button></td></tr>`);
  return `<div class="card" id="stk"><div class="card-h"><div class="ttl"><h3>${W.table.title}</h3><span class="ttl-s">${esc(W.table.sub(rows.length, perLabel(F)))}</span></div><span class="grow"></span><span class="plab">${W.bar.ticker}</span>${pickBtn('tk', F.tk)}</div>
   <div class="tbl-wrap"><table class="tbl padat" id="mt" aria-label="${W.table.title}"><thead${two ? ' class="two"' : ''}>${th}</thead><tbody>${body}</tbody></table></div>
   <div class="tbl-foot"><span>${W.table.foot}</span>${S.retErr ? `<span class="rtf" role="status">${esc(W.table.retFailed)} <button type="button" class="lnk" id="retryRet">${W.status.retry}</button></span>` : ''}</div></div>`;
}
/* ---------- the collapsible rows (the Screener's rail ribbon) ---------- */
function crow(k: string, label: string, n: number, unit: string, body: () => string) {
  const shut = UI.COLL[k];
  return `<div class="crow${shut ? ' shut' : ''}"><button type="button" class="crl" data-c="${k}" aria-expanded="${!shut}" title="${esc(shut ? W.ribbon.show(label.toLowerCase()) : W.ribbon.hide(label.toLowerCase()))}">${CHEV(shut ? 'r' : 'l')}<span class="rl">${esc(label)}</span><span class="rc">${n}</span>${shut ? `<span class="rh">${esc(W.ribbon.hidden(n, unit))}</span>` : ''}</button>${shut ? '' : body()}</div>`;
}
let view: HTMLElement;
function statusHtml() {
  if (S.status === 'loading') return `<div class="es-wrap"><div class="card es-card" role="status" aria-live="polite"><div class="es-skel"><i></i><i></i><i></i></div><h2>${W.status.loading}</h2></div></div>`;
  if (S.status === 'empty') return `<div class="es-wrap"><div class="card es-card" role="status"><h2>${W.status.empty}</h2><p>${W.status.emptySub}</p><button class="btn sm es-retry" type="button">${W.status.retry}</button></div></div>`;
  return `<div class="es-wrap"><div class="card es-card es-error" role="alert"><h2>${W.status.failed}</h2><p>${esc(S.error?.message || W.err.unavailable)}</p><button class="btn sm es-retry" type="button">${W.status.retry}</button></div></div>`;
}
/* ---------- the page ---------- */
function renderMain(keepScroll = false) {
  const res = result(), uw = res.mode === 'uw', sel = () => res.rows.find(r => r.t === S.SEL) ?? null;
  // the table's order decides the first selection (prototype 1704)
  const tableHtml = mainTable(res);
  if (UI.INVT !== S.SEL) { UI.INVSEL = null; UI.INVHIDE.clear(); UI.INVT = S.SEL }
  const r = sel(), d = r ? detail(r.t) : null;
  // the table box's own scroll (sideways at a narrow width, down a long list) is kept across a drawing
  const tw0 = $('#stk .tbl-wrap', view), keep = keepScroll && tw0 ? [tw0.scrollLeft, tw0.scrollTop] : null;
  lwDrop(view);
  view.innerHTML = `
  <div class="frz"><div class="head"><div><h1>${W.page.title}</h1><p class="muted">${W.page.purpose}</p></div><div class="rt">${pills()}</div></div>
  ${toolbar()}</div>
  ${crow('charts', W.ribbon.charts, 3, W.ribbon.cards, () => `<div class="rowA">
    <section class="card tc" id="trap" aria-label="${W.trap.title}"></section>
    <section class="card brp inv" id="invc" aria-label="${W.inv.titleNone}"></section>
    <section class="card brp" id="depth" aria-label="${uw ? W.scatter.uw : W.scatter.pf}"><div class="card-h"><div class="ttl"><h3>${uw ? W.scatter.uw : W.scatter.pf}${fwx('depth', W.scatter.expand)}</h3><span class="ttl-s">${uw ? W.scatter.uwSub : W.scatter.pfSub}</span></div><span class="pctl">${topSeg(uw)}</span></div>
      <div class="cbody"><div class="cv" id="sc"></div><div class="cnote" id="scn"></div></div></section>
  </div>`)}
  ${crow('stocks', W.ribbon.stocks, res.rows.length, W.ribbon.stocksUnit, () => `<div class="dg1">${tableHtml}</div>`)}`;
  bindToolbar(view);
  wireTop(view);
  $$('.crl', view).forEach(b => b.addEventListener('click', () => { const k = b.dataset.c as string; UI.COLL[k] = !UI.COLL[k]; render(true) }));
  if (!UI.COLL.charts) {
    if (res.waiting || res.failed) { ($('#scn', view) as HTMLElement).textContent = res.waiting ?? '' }
    else drawScatter($('#sc', view) as HTMLElement, res.rows, res.mode, $('#scn', view) as HTMLElement);
    // the period's figures still coming (or not readable): the cards say so, never "no stock" (D-12)
    const note = res.waiting ?? res.failed?.message ?? null;
    if (note) for (const [id, h] of [['#trap', W.trap.title], ['#invc', W.inv.titleNone]]) ($(id, view) as HTMLElement).innerHTML = `<div class="card-h"><h3>${esc(h)}</h3></div><div class="tc-empty" role="status">${esc(note)}</div>`;
    else { renderTrap($('#trap', view) as HTMLElement, r, d); renderInv($('#invc', view) as HTMLElement, r, d) }
  }
  $$('[data-retry-stock]', view).forEach(b => (b.onclick = () => retry('stocks', S.SEL as string)));
  const rr = $('#retryRes', view); if (rr) rr.onclick = () => { for (const k of [...S.files.keys()]) if (S.files.get(k)?.err) S.files.delete(k); for (const k of [...S.custom.keys()]) if (S.custom.get(k)?.err) S.custom.delete(k); S.version++; render() };
  if (UI.COLL.stocks) return;
  const tw = $('#stk .tbl-wrap', view) as HTMLElement;
  if (tw) {
    if (keep) { tw.scrollLeft = keep[0]; tw.scrollTop = keep[1] }
    // the ticker column stays at the left while the table scrolls sideways; a line marks its edge then
    const edge = () => tw.classList.toggle('sx', tw.scrollLeft > 0); edge(); tw.addEventListener('scroll', edge, { passive: true });
  }
  const rt = $('#retryRet', view); if (rt) rt.addEventListener('click', () => void retryReturns());
  const curDir = () => (UI.SORT.k ? UI.SORT.dir : uw ? 1 : -1);
  $$('#mt th.sort', view).forEach(th => { const go = () => { const k = th.dataset.k as string; if ((UI.SORT.k || 'unr') === k) UI.SORT = { k, dir: -curDir() }; else UI.SORT = { k, dir: ASC_FIRST(k, uw) ? 1 : -1 }; render(true); ($(`#mt th[data-k="${CSS.escape(k)}"]`, view) as HTMLElement)?.focus() }; th.addEventListener('click', go); th.addEventListener('keydown', e => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); go() } }) });
  const pickRow = (t: string, focus: boolean) => { S.SEL = t; render(true); if (focus) ($(`#mt tr[data-t="${CSS.escape(t)}"]`, view) as HTMLElement)?.focus() };
  $$('#mt tbody tr[data-t]', view).forEach(tr => {
    const t = tr.dataset.t as string;
    tr.addEventListener('click', e => { if ((e.target as HTMLElement).closest('.chvb')) { S.SEL = t; render(true); fwOpen('stock', t); return } pickRow(t, false) });
    tr.addEventListener('keydown', e => {
      if (e.target !== tr) return;
      if (e.key === 'Enter') { e.preventDefault(); S.SEL = t; render(true); fwOpen('stock', t); return }
      if (e.key === ' ') { e.preventDefault(); pickRow(t, true); return }
      if (e.key === 'ArrowDown' || e.key === 'ArrowUp') { e.preventDefault(); const n = (e.key === 'ArrowDown' ? tr.nextElementSibling : tr.previousElementSibling) as HTMLElement | null; if (n?.dataset.t) pickRow(n.dataset.t, true) }
    });
  });
  const r2 = $('#rst2', view); if (r2) r2.addEventListener('click', e => { e.preventDefault(); S.F = M.fresh(); render() });
  // the selected stock's Terminal (D-07): its button sits in the cost card's head since the side panel went (2026-12-05)
  const ot = $('#openT', view); if (ot) ot.addEventListener('click', () => S.api.nav('terminal', S.SEL as string));
  // the stocks row fills the window under the frozen header on a wide screen (the table alone since 2026-12-05)
  const dg = $('.dg1', view), fz = $('.frz', view);
  if (dg && fz) dg.style.height = innerWidth > 1000 ? Math.max(480, innerHeight - fz.offsetHeight - 16 - parseFloat(getComputedStyle(view).paddingBottom)) + 'px' : '';
}
/** the element that had the focus, as a selector that finds its twin in the next drawing (a data arrival redraws the page:
    the keyboard's place is kept, D-11) */
function focusKey(): string | null {
  const a = document.activeElement as HTMLElement | null;
  if (!a || a === document.body || !(view.contains(a) || FW?.el.contains(a))) return null;
  if (a.id) return '#' + CSS.escape(a.id);
  const attrs = ['data-t', 'data-k', 'data-v', 'data-pk', 'data-c', 'data-fw', 'data-s', 'data-lk', 'data-id', 'data-gid'].filter(n => a.hasAttribute(n)).map(n => `[${n}="${CSS.escape(a.getAttribute(n) as string)}"]`).join('');
  if (!attrs) return null;
  const host = a.closest('[data-f],[data-tb],#trap,#invc,#depth,#mt,.fw') as HTMLElement | null;
  const scope = host?.dataset.f ? `[data-f="${host.dataset.f}"] ` : host?.dataset.tb ? `[data-tb="${host.dataset.tb}"] ` : host?.id ? `#${host.id} ` : host?.classList.contains('fw') ? '.fw ' : '';
  return `${scope}${a.tagName.toLowerCase()}${attrs}`;
}
export function render(keepScroll = false) {
  if (!view) return;
  const y = view.scrollTop, fk = focusKey();
  if (S.status !== 'ready') { lwDrop(view); view.innerHTML = statusHtml(); const b = $('.es-retry', view); if (b) b.onclick = () => void boot(S.api); if (FW) fwClose(false); return }
  renderMain(keepScroll);
  if (FW) fwDraw();
  if (keepScroll) view.scrollTop = y;
  if (fk && (document.activeElement === document.body || !document.activeElement)) (document.querySelector(fk) as HTMLElement | null)?.focus({ preventScroll: true });
  document.body.dataset.ready = '1';
}

/* ---------- the page's global keys and clicks ---------- */
function wire() {
  addEventListener('pointermove', rsTrack as EventListener, { passive: true });
  document.addEventListener('keydown', e => {
    if (e.key === 'Escape') {
      if (rsEnd() || cusClose()) { e.preventDefault(); e.stopPropagation(); return }
      if (menuOpen()) { bgClose(); e.preventDefault(); return }
      if (document.querySelector('.pk')) { const b = $('.pkb[aria-expanded="true"]'); closePicker(); b?.focus(); e.preventDefault(); return }
      if (FW) { e.preventDefault(); fwClose() }
      return;
    }
    if (!(e.altKey && e.code === 'KeyB') || e.ctrlKey || e.metaKey) return;
    if ((e.target as HTMLElement)?.closest?.('input,textarea,select')) return;
    const host = rsHost(FW?.el ?? null); if (!host) return;
    e.preventDefault();
    const inWin = !!FW && FW.el.contains(host);
    // the chart's own dates: a stock window's its stock's; a card's (and the cost window's) the selected stock's
    const d = detail(inWin ? (FW?.id === 'stock' ? FW.arg : S.SEL) : S.SEL), dates = d?.prep?.dates ?? [];
    if (!dates.length) return;
    rsStart(host, dates, (a, b) => {
      if (inWin && FW?.id === 'stock') { winCustom(a, b); return }
      const s = M.snapCustom(S.meta?.sessions ?? [], a, b), max = M.mainCustomMax(S.meta?.periods);
      if (!s || !S.canCustom) return;
      if (M.customLen(S.meta?.sessions ?? [], s) <= max) { setCustom(s); return }
      // too long for the main page (UD127): the Custom popover opens on the picked dates and says why
      const cb = document.querySelector('.seg[data-f="per"] button[data-v="CUS"]') as HTMLElement | null;
      if (cb) cusPop(cb, S.meta?.sessions ?? [], s, r => setCustom(r), max, W.cus.tooLong(max));
    });
  }, true);
  document.addEventListener('click', e => {
    const tgt = e.target as HTMLElement;
    if (rsOpen() && !tgt.closest('.rs-ov,.rs-t')) rsEnd();
    if (!tgt.closest('.bgm')) bgClose();
    if (!tgt.closest('.pk')) closePicker();
    if (!tgt.closest('.cusp')) cusClose();
    const b = tgt.closest('.fwx[data-fw]') as HTMLElement | null; if (b) { e.stopPropagation(); fwOpen(b.dataset.fw as string) }
  });
  let rt = 0;
  addEventListener('resize', () => { fit(); clearTimeout(rt); rt = window.setTimeout(() => render(true), 120) });
  addEventListener('hashchange', route);
  if (document.fonts) document.fonts.ready.then(() => { if (S.status === 'ready') render(true) });
}
export function start(api: PnlApi, el: HTMLElement) {
  view = el; S.api = api;
  hooks.render = (keep?: boolean) => render(!!keep);
  wire();
  return {
    boot: async () => { await boot(api); route() },
    rerender: () => render(true),
  };
}
