/* EXEC-BROKER-PNL P5: the floating windows (the prototype's fwOpen 1986 and FWDRAW 2311: "Close and avg cost", "Who holds
   the inventory", "Depth vs size" centred and draggable, and the full-page stock window) and their sortable tables.
   The stock window reads its stock's own data (/api/v1/broker_pnl/stock/<ticker>, the live site one year back) and has a
   period of its own on every site (UD126: Custom in the stock window on both sites): with the beta's
   broker_pnl_lab.custom its period is the page's (the prototype: "Broker and period are the page filters"), otherwise
   the window keeps its own and the page its presets.
   Fixes: D-09 the address #/stock/<TICKER> opens the window at boot and on a change of the address, any case, a ticker
   with digits; it stays while the window is open and goes when it closes; D-10 the cost window's subtitle counts what its
   table lists; D-15 the chevron selects its stock as the switcher does, a matrix row click pins as a Broker P&L row does,
   the inventory window applies the card's hidden layers and its legend toggles them. */
import * as M from './model.ts';
import { S, UI, GCOL, PINS, detail, filtTxt, hooks, period, perLabel, result, retry, type Detail } from './state.ts';
import { bgList, bgPill, bgWire, gk, pinClear, pinSync, pinToggle, pinsFor } from './groups.ts';
import { LWZ, lwChart, type Lw } from './lw.ts';
import { bkTag, corrCell, corrOf, drawScatter, INV_CARD_N, invChart, invPick, invSplit, pending, scatterPeek, serOf, toggleHide, topSeg, wireTop, type InvChart } from './cards.ts';
import { closePicker, cusPop, stockBox, wireStockBox } from './controls.ts';
import { filterHtml, wireFilters, type FKey } from './filters.ts';
import { rankStocks } from './search.ts';
import { BEH, W } from './words.ts';
import { logo } from './logos.ts';

const $ = <T extends Element = HTMLElement>(s: string, r: ParentNode = document) => r.querySelector(s) as T | null;
const $$ = <T extends Element = HTMLElement>(s: string, r: ParentNode = document) => [...r.querySelectorAll(s)] as T[];
const esc = M.esc;
type WinEl = HTMLElement & { _lwc?: Lw | null; _box?: [number, number] | null; _pinSync?: () => void; _stock?: any };
export interface Win { id: string; arg: string; el: WinEl; bd: HTMLElement; own: { per: string; cus: { from: string; to: string } | null } | null; back: HTMLElement | null }
export let FW: Win | null = null;
const FWS: Record<string, { k: string; dir: number; q: string }> = {};
let FWBAR: { t: string | null; d: string[] } = { t: null, d: [] }, FWSPLIT = 0.5, FWCOL = 695;
const FWSEC: Record<string, boolean> = { L: false, M: false }, LWMK: Record<string, boolean> = { runs: false, cum: true, cost: false };
/** the filters a window reads: the page's, its period replaced by the window's own (a stock window without the lab) */
export const winF = (): M.Filters => (FW?.own ? { ...S.F, per: FW.own.per, cus: FW.own.cus } : S.F);
/** a window's working set of broker-sides (the user 2026-12-06: "opsi untuk remove all broker ... sehingga user bisa start
    from scratch untuk menambahkan broker yang mereka mau"): null every broker-side the page's filters leave (All
    brokers), [] none (Remove all), else the sides added one by one. A selection of the open window, not the page's Broker
    filter: the page's table is a list of stocks, and no broker at all would leave it empty; the window keeps its working
    set while it is open (a new window starts from All brokers). The depth window has none (the user: "Untuk scatter plot
    tidak usah ditambahkan") */
export const WS = { keys: null as string[] | null };
/** the depth window's ticker search: the stock marked on its scatter (the page's selection unchanged until Enter) */
let PEEKT: string | null = null;

export function fwClose(back = true) {
  if (!FW) return false;
  WS.keys = null; UI.INVADD = []; PEEKT = null;
  FW.el._lwc?.remove(); FW.el.remove(); FW.bd.remove();
  const b = FW.back, wasStock = FW.id === 'stock'; FW = null;
  if (wasStock && /^#\/stock\//i.test(location.hash)) history.replaceState(null, '', location.pathname + location.search);
  if (back && b?.isConnected) b.focus();
  return true;
}
export function fwOpen(id: string, arg = '') {
  for (const k in LWZ) if (!k.endsWith(':s')) delete LWZ[k];         // a window opens on its default view (2B)
  const back = document.activeElement as HTMLElement | null;
  fwClose(false); WS.keys = null; UI.INVADD = []; PEEKT = null;
  const bd = document.createElement('div'); bd.className = 'fw-bd'; bd.onclick = () => fwClose(); document.body.appendChild(bd);
  const el = document.createElement('div') as WinEl; el.className = 'fw'; el.setAttribute('role', 'dialog'); el.setAttribute('aria-modal', 'true'); el.tabIndex = -1;
  el.innerHTML = `<div class="fw-h"><div class="fw-ti"><b class="fw-tt"></b><span class="fw-st"></span></div><button class="fw-b fw-x" type="button" aria-label="${W.win.close}" title="${W.win.close}"><svg width="14" height="14" viewBox="0 0 16 16" aria-hidden="true"><path d="M4 4l8 8M12 4l-8 8" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round"/></svg></button></div><div class="fw-k"></div><div class="fw-c"><div class="fw-l"></div><div class="fw-r"></div></div><div class="fw-f"></div>`;
  document.body.appendChild(el);
  // the stock window and the depth window fill the page (the user 2026-12-06 on the depth window: "full in saja agar
  // scatterplot bs luas"); every window does on a phone
  const big = id === 'stock' || id === 'depth' || innerWidth < 760;
  FW = { id, arg, el, bd, own: id === 'stock' && !S.canCustom ? { per: S.F.per === 'CUS' ? M.DEF.per : S.F.per, cus: null } : null, back };
  el.classList.toggle('fw-full', big);
  fit();
  ($('.fw-x', el) as HTMLElement).onclick = () => fwClose();
  // a modal window keeps the keyboard inside it (Tab and Shift + Tab cycle), as the design system's dialog
  el.addEventListener('keydown', e => {
    if (e.key !== 'Tab') return;
    const f = $$('button,input,[tabindex="0"],th[tabindex],tr[tabindex]', el).filter(x => x.getClientRects().length && !(x as HTMLButtonElement).disabled && !x.closest('[hidden]'));
    if (!f.length) return;
    const i = f.indexOf(document.activeElement as HTMLElement);
    if (e.shiftKey && (i <= 0)) { e.preventDefault(); f[f.length - 1].focus() }
    else if (!e.shiftKey && (i === f.length - 1 || i < 0)) { e.preventDefault(); f[0].focus() }
  });
  const h = $('.fw-h', el) as HTMLElement;
  h.addEventListener('pointerdown', e => {
    if ((e.target as HTMLElement).closest('button') || el.classList.contains('fw-full')) return;
    const r = el.getBoundingClientRect(), dx = e.clientX - r.left, dy = e.clientY - r.top; el.classList.add('mv'); h.setPointerCapture(e.pointerId);
    const mv = (ev: PointerEvent) => { el.style.left = Math.max(8 - r.width + 80, Math.min(innerWidth - 80, ev.clientX - dx)) + 'px'; el.style.top = Math.max(8, Math.min(innerHeight - 48, ev.clientY - dy)) + 'px' };
    const up = () => { el.classList.remove('mv'); h.removeEventListener('pointermove', mv); h.removeEventListener('pointerup', up) };
    h.addEventListener('pointermove', mv); h.addEventListener('pointerup', up);
  });
  if (id === 'stock' && arg) history.replaceState(null, '', `#/stock/${arg}`);
  fwDraw(); el.focus();
}
/** the window's size: the stock window (and every window on a phone) fills the page, the others are centred */
export function fit() {
  if (!FW) return; const el = FW.el, big = el.classList.contains('fw-full');
  const Wd = big ? innerWidth : Math.min(innerWidth - 48, 1240), Hd = big ? innerHeight : Math.min(innerHeight - 48, 780);
  Object.assign(el.style, { width: Wd + 'px', height: Hd + 'px', left: (innerWidth - Wd) / 2 + 'px', top: (innerHeight - Hd) / 2 + 'px' });
}
/** charts are sized from the left column; a header, key strip or footer filled while drawing changes that room, so a
    second pass draws again when the first no longer fits */
export function fwDraw() {
  if (!FW) return; const { id, el } = FW; el._box = null; DRAW[id](el, FW.arg); const l = $('.fw-l', el) as HTMLElement, b = el._box;
  const moved = b && (() => { const cs = getComputedStyle(l); return Math.abs(l.clientHeight - parseFloat(cs.paddingTop) - parseFloat(cs.paddingBottom) - b[1]) > 1 || Math.abs(l.clientWidth - parseFloat(cs.paddingLeft) - parseFloat(cs.paddingRight) - b[0]) > 1 })();
  if (FW && (l.scrollHeight > l.clientHeight + 1 || moved)) DRAW[id](el, FW.arg);
}
const SRCH = '<svg viewBox="0 0 16 16" width="14" height="14" aria-hidden="true"><circle cx="7" cy="7" r="4.5" fill="none" stroke="currentColor" stroke-width="1.4"/><path d="M10.5 10.5l3 3" stroke="currentColor" stroke-width="1.4" stroke-linecap="round"/></svg>';
interface Col<T> { k: string; l: string; txt?: boolean; cls?: string; hc?: string; v(r: T): number | string; h(r: T): string; agg?(ps: M.Pos[], a: ReturnType<typeof M.groupAgg>): string; st?(r: T): string }
/** a sortable window table (rows need an _id); `group`: broker rows under group rows (groups.ts bgList) */
function fwTable<T extends { _id: string; _q?: string }>(id: string, cols: Col<T>[], rows: T[], o: { def?: { k: string; dir: number }; selId?: string; title?: string; sub?: string; search?: string | true; noun?: string; group?: boolean; last?: number } = {}) {
  const st = FWS[id] || (FWS[id] = { k: cols[1].k, dir: -1, q: '', ...(o.def || {}) }), noun = o.noun ?? 'stock';
  const qv = (st.q || '').trim().toUpperCase(), hit = (r: T) => !qv || (r._q || '').toUpperCase().includes(qv);
  const c = cols.find(x => x.k === st.k) || cols[0], rs = rows.slice().sort((a, b) => { const x = c.v(a), y = c.v(b); return (x < y ? -1 : x > y ? 1 : 0) * st.dir });
  const ph = o.search === true ? W.win.searchStock : o.search;
  const head = o.title ? `<div class="fw-dh"><div class="fw-dt"><b>${esc(o.title)}</b><span>${esc(o.sub || '')}</span></div>${o.search ? `<label class="fw-q">${SRCH}<input type="search" placeholder="${esc(ph)}" aria-label="${esc(ph)}" value="${esc(st.q || '')}" data-noun="${noun}"></label>` : ''}</div>` : '';
  const row = (r: T, gid?: string) => `<tr data-id="${esc(r._id)}"${gid ? ` data-gid="${gid}"` : ''} data-q="${esc((r._q || '').toUpperCase())}" tabindex="0" class="${o.selId === r._id ? 'on' : ''}${hit(r) ? '' : ' hid'}${gid ? ' fw-gm' : ''}"${gid && GCOL.has(gk(id, gid)) ? ' hidden' : ''}>${cols.map(x => `<td class="${x.cls || (x.txt ? 'l' : '')}"${x.st ? ` style="${x.st(r)}"` : ''}>${x.h(r)}</td>`).join('')}</tr>`;
  const body = !o.group ? rs.map(r => row(r)).join('') : bgList(rs as unknown as M.Pos[]).map(g => {
    const a = M.groupAgg(g.ps, o.last ?? NaN), op = !GCOL.has(gk(id, g.id)), vis = (g.ps as unknown as T[]).some(hit);
    return `<tr class="fw-gr${op ? ' op' : ''}" data-gid="${g.id}" data-gs="${id}" tabindex="0" title="${esc(W.trap.groupTip(op))}"${vis ? '' : ' hidden'}>${cols.map((x, i) => `<td class="${x.cls || (x.txt ? 'l' : '')}">${i === 0 ? `<i class="tw">▸</i>${bgPill(g)}<span class="gnum">${g.ps.length}</span>` : x.agg ? x.agg(g.ps, a) : ''}</td>`).join('')}</tr>` + (g.ps as unknown as T[]).map(r => row(r, g.id)).join('');
  }).join('');
  return head + `<div class="fw-tw"><table class="fw-tb" data-tb="${id}"><thead><tr>${cols.map(x => `<th class="${x.txt ? 'l' : ''}${st.k === x.k ? ' on' : ''}${x.hc ? ' ' + x.hc : ''}" data-k="${x.k}" tabindex="0" aria-sort="${st.k === x.k ? (st.dir > 0 ? 'ascending' : 'descending') : 'none'}">${x.l}<span class="ar"${st.k === x.k ? '' : ' style="visibility:hidden"'}>${st.k === x.k && st.dir > 0 ? '▲' : '▼'}</span></th>`).join('')}</tr></thead><tbody>${body}${o.search ? `<tr class="fw-qn"${rs.some(hit) ? ' hidden' : ''}><td class="l" colspan="${cols.length}">${esc(W.win.noMatch(noun, st.q || ''))}</td></tr>` : ''}</tbody></table></div>`;
}
function fwWireTable(el: HTMLElement, id: string, o: { onRow?: (k: string) => void; onHover?: (k: string | null) => void } = {}) {
  const t = $(`table[data-tb="${id}"]`, el); if (!t) return;
  const qi = ((t.closest('.fw-tw') as HTMLElement).parentElement as HTMLElement).querySelector(':scope>.fw-dh .fw-q input') as HTMLInputElement | null;
  if (qi) qi.oninput = () => { FWS[id].q = qi.value; fwFilterRows(t, qi.value, qi.dataset.noun || 'stock') };
  $$('th', t).forEach(th => { const go = () => { const s = FWS[id], k = th.dataset.k as string; if (s.k === k) s.dir = -s.dir; else { s.k = k; s.dir = th.classList.contains('l') ? 1 : -1 } fwDraw() }; th.onclick = go; th.onkeydown = e => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); go() } } });
  if ($('tr.fw-gr', t)) bgWire(t, 'tbody tr[data-id]', 'tbody tr.fw-gr', o.onRow);
  $$('tbody tr.fw-gr', t).forEach(tr => { if (o.onHover) { tr.onmouseenter = () => o.onHover?.('g:' + tr.dataset.gid); tr.onmouseleave = () => o.onHover?.(null) } tr.onkeydown = e => { if (e.key === 'Enter') { e.preventDefault(); tr.click() } } });
  $$('tbody tr[data-id]', t).forEach(tr => {
    if (o.onRow) tr.onclick = e => { if (e.ctrlKey || e.metaKey) return; o.onRow?.(tr.dataset.id as string) };
    tr.onkeydown = e => { if ((e.key === 'Enter' || e.key === ' ') && o.onRow) { e.preventDefault(); o.onRow(tr.dataset.id as string) } };
    if (o.onHover) { tr.onmouseenter = () => o.onHover?.(tr.dataset.id as string); tr.onmouseleave = () => o.onHover?.(null); tr.onfocus = () => o.onHover?.(tr.dataset.id as string); tr.onblur = () => o.onHover?.(null) }
  });
}
/** the window's title and subtitle; `lead`: markup before the title (a stock's logo) */
const fwHead = (el: HTMLElement, t: string, s: string, lead = '') => { const tt = $('.fw-tt', el) as HTMLElement; tt.textContent = t; if (lead) tt.insertAdjacentHTML('afterbegin', lead); ($('.fw-st', el) as HTMLElement).textContent = s; el.setAttribute('aria-label', t) };
/** Escape in the stock window with pinned rows: the pins go (the lots pane is the group's again, the user 2026-12-06), the
    window stays; false when nothing was pinned (Escape closes the window) */
export function fwUnpin(): boolean {
  if (!FW || FW.id !== 'stock' || !pinsFor(FW.arg).size) return false;
  pinClear(FW.arg); pinSync(); return true;
}
/** Escape in a window, before it closes: an open add list closes, the depth window's mark goes, the stock window's pins
    go (fwUnpin); false when there is nothing of these (the window closes) */
export function fwEscape(): boolean {
  if (!FW) return false;
  const open = $$('.fw-bal:not([hidden])', FW.el); if (open.length) { open.forEach(x => (x.hidden = true)); return true }
  if (FW.id === 'depth' && PEEKT) { PEEKT = null; scatterPeek($('#scW', FW.el), null); const i = $('.fw-ts input', FW.el) as HTMLInputElement | null; if (i) i.value = ''; return true }
  return fwUnpin();
}
/* ---- the windows' strip (UD142, the user 2026-12-06: the expanded windows get the page's filters, "tidak bolak-balik ke
   halaman utama"): one component, the page's filters by key (filters.ts) around each window's own controls ---- */
/** the strip of a window: `lead` (its stock), the page's filters `keys` in that order, `tail` (its own controls), and the
    note that those filters are the page's */
function fwStrip(el: WinEl, keys: readonly FKey[], lead = '', tail = ''): HTMLElement {
  const k = $('.fw-k', el) as HTMLElement; k.classList.add('fw-tbar');
  k.innerHTML = `${lead}${filterHtml(keys)}${tail}<span class="fw-tbn">${esc(W.win.pageFilters)}</span>`;
  wireFilters(k); return k;
}
const stockLead = (t: string) => `<div class="g"><span class="plab">${W.stock.stockL}</span>${stockBox(t, S.u?.info.get(t)?.name ?? '')}</div>`;
/** a window's own radio group (its data-w, not a page filter): pressed at once, drawn again after the next frame */
const wseg = (w: string, label: string, opts: [string, string, string?][], val: string) => `<div class="g"><span class="plab">${esc(label)}</span><div class="seg sm" role="radiogroup" aria-label="${esc(label)}" data-w="${w}">${opts.map(([v, l, tt]) => `<button type="button" role="radio" aria-checked="${v === val}" class="${v === val ? 'on' : ''}" data-v="${esc(v)}"${tt ? ` title="${esc(tt)}"` : ''}>${esc(l)}</button>`).join('')}</div></div>`;
function wireWseg(k: HTMLElement, w: string, set: (v: string) => void) {
  $$(`.seg[data-w="${w}"] button`, k).forEach(b => b.addEventListener('click', e => {
    e.stopPropagation(); $$('button', b.parentNode as HTMLElement).forEach(x => { const on = x === b; x.classList.toggle('on', on); x.setAttribute('aria-checked', String(on)) });
    requestAnimationFrame(() => setTimeout(() => { set(b.dataset.v as string); fwDraw() }, 0));
  }));
}
/** a search that lists broker-sides to add (the working set, the inventory window's layers): `id` names it */
const addBox = (id: string, ph: string) => `<div class="fw-ba" data-add="${id}"><label class="fw-q">${SRCH}<input type="text" placeholder="${esc(ph)}" aria-label="${esc(ph)}" aria-haspopup="listbox" aria-expanded="false" autocomplete="off" spellcheck="false"></label><div class="fw-bal" role="listbox" hidden></div></div>`;
function wireAdd(k: HTMLElement, id: string, cands: () => M.Pos[], pick: (key: string) => void) {
  const box = $(`.fw-ba[data-add="${id}"]`, k); if (!box) return;
  const inp = $('input', box) as HTMLInputElement, list = $('.fw-bal', box) as HTMLElement;
  const paint = () => {
    const q = inp.value.trim().toUpperCase(), xs = cands().filter(p => !q || p.key.includes(q)).slice(0, 12);
    list.innerHTML = xs.map(p => `<button type="button" role="option" class="fw-bo" data-k="${esc(p.key)}">${bkTag(p)}<span>${p.inv ? M.fKu(p.inv) + ' ' + W.win.lotsHeld : W.win.soldOut}</span></button>`).join('') || `<div class="pk-e">${W.picker.noMatch}</div>`;
    list.hidden = false; inp.setAttribute('aria-expanded', 'true');
    $$('.fw-bo', list).forEach(o => (o.onclick = e => { e.stopPropagation(); pick(o.dataset.k as string) }));
  };
  inp.addEventListener('focus', paint); inp.addEventListener('input', paint);
  inp.addEventListener('keydown', e => { if (e.key === 'Enter') { const o = $('.fw-bo', list) as HTMLElement | null; if (o) { e.preventDefault(); o.click() } } });
  inp.addEventListener('blur', () => setTimeout(() => { if (!box.contains(document.activeElement)) { list.hidden = true; inp.setAttribute('aria-expanded', 'false') } }, 150));
}
/** the working-set control: Remove all brokers; with a working set, its count and chips, a search to add a broker-side and
    All brokers (back to the page's filter) */
function wsHtml(): string {
  if (WS.keys === null) return `<div class="g fw-ws"><button type="button" class="btn sm fw-wsx" title="${esc(W.ws.removeTip)}">${W.ws.remove}</button></div>`;
  const n = WS.keys.length;
  return `<div class="g fw-ws"><span class="plab">${W.ws.label}</span><span class="fw-wsn${n ? '' : ' zero'}">${esc(W.ws.count(n))}</span>${WS.keys.map(x => `<span class="tkq-c fw-wsc">${esc(x)}<button type="button" class="tkq-x" data-rm="${esc(x)}" aria-label="${esc(W.ws.out(x))}" title="${esc(W.ws.out(x))}">×</button></span>`).join('')}${addBox('ws', W.ws.add)}<button type="button" class="btn sm fw-wsa" title="${esc(W.ws.allTip)}">${W.ws.all}</button></div>`;
}
function wireWs(k: HTMLElement, cands: () => M.Pos[]) {
  const x = $('.fw-wsx', k); if (x) x.addEventListener('click', e => { e.stopPropagation(); WS.keys = []; fwDraw(); ($('.fw-ba[data-add="ws"] input', FW?.el) as HTMLElement | null)?.focus() });
  const a = $('.fw-wsa', k); if (a) a.addEventListener('click', e => { e.stopPropagation(); WS.keys = null; fwDraw() });
  $$('.fw-wsc [data-rm]', k).forEach(b => b.addEventListener('click', e => { e.stopPropagation(); WS.keys = (WS.keys ?? []).filter(y => y !== b.dataset.rm); fwDraw() }));
  wireAdd(k, 'ws', () => cands().filter(p => !(WS.keys ?? []).includes(p.key)), key => { WS.keys = [...(WS.keys ?? []), key]; fwDraw(); ($('.fw-ba[data-add="ws"] input', FW?.el) as HTMLElement | null)?.focus() });
}
/** the broker-sides a window shows: its working set's (M.workingSet) */
const wsOf = (ps: M.Pos[]) => M.workingSet(ps, WS.keys);
const wsEmpty = (el: WinEl) => { ($('.fw-l', el) as HTMLElement).innerHTML = `<div class="tc-empty fw-wse" role="status">${esc(W.ws.empty)}</div>`; ($('.fw-r', el) as HTMLElement).innerHTML = '' };
/** a window table's rows filtered by a search's text (the table's own search and a strip's broker search) */
function fwFilterRows(t: HTMLElement, q: string, noun: string) {
  const v = q.trim().toUpperCase(); let n = 0;
  $$('tbody tr[data-id]', t).forEach(tr => { const on = !v || (tr.dataset.q || '').includes(v); tr.classList.toggle('hid', !on); if (on) n++ });
  $$('tbody tr.fw-gr', t).forEach(g => (g.hidden = !$$(`tr[data-id][data-gid="${g.dataset.gid}"]:not(.hid)`, t).length));
  const nm = $('.fw-qn', t); if (nm) { nm.hidden = n > 0; (nm.firstElementChild as HTMLElement).textContent = W.win.noMatch(noun, q.trim()) }
}
/** the light updates of an open window (state.ts hooks): the selected stock's row of a table marked (the depth list) */
export function fwMark(id: string, t: string) {
  if (!FW) return;
  $$(`table[data-tb="${id}"] tbody tr[data-id]`, FW.el).forEach(tr => tr.classList.toggle('on', tr.dataset.id === t));
}
/** a group of a window table opened or closed in place (GCOL holds it): its rows shown or hidden, its head's mark */
export function fwGroup(scope: string, id: string) {
  if (!FW) return;
  const shut = GCOL.has(gk(scope, id));
  $$(`table[data-tb="${scope}"]`, FW.el).forEach(t => {
    $$(`tbody tr[data-id][data-gid="${CSS.escape(id)}"]`, t).forEach(tr => (tr.hidden = shut));
    $$(`tbody tr.fw-gr[data-gid="${CSS.escape(id)}"]`, t).forEach(g => { g.classList.toggle('op', !shut); g.title = W.trap.groupTip(!shut) });
  });
}
const fwFit = <R>(el: HTMLElement, h: number, draw: (h: number) => R) => { let r = draw(h); const l = $('.fw-l', el) as HTMLElement, over = l.scrollHeight - l.clientHeight; if (over > 0) r = draw(h - over - 1); return r };
const fwBox = (el: WinEl): [number, number] => { const l = $('.fw-l', el) as HTMLElement, cs = getComputedStyle(l); return (el._box = [l.clientWidth - parseFloat(cs.paddingLeft) - parseFloat(cs.paddingRight), l.clientHeight - parseFloat(cs.paddingTop) - parseFloat(cs.paddingBottom)]) };
const heat = (v: number, mx: number) => `background:color-mix(in srgb,var(${v >= 0 ? '--up' : '--down'}) ${Math.round(Math.min(1, Math.abs(v) / (mx || 1)) * 22)}%,transparent)`;
type PosRow = M.Pos & { _id: string; _q?: string };
const posCols: Col<PosRow>[] = [
  { k: 'key', l: W.pos.key, txt: true, v: p => p.key, h: p => bkTag(p) },
  { k: 'beh', l: W.pos.beh, txt: true, v: p => p.beh, h: p => BEH[p.beh] },
  { k: 'inv', l: W.pos.inv, agg: (_ps, a) => `<b>${a.inv ? M.fKu(a.inv) : '0'}</b>`, v: p => p.inv, h: p => (p.inv ? M.fKu(p.inv) : '<span class="zero">0</span>') },
  { k: 'avg', l: W.pos.avg, agg: (_ps, a) => (M.fin(a.avg) ? `<b>${M.fPx(a.avg)}</b>` : ''), v: p => (p.inv ? p.avg : 0), h: p => (p.inv ? M.fPx(p.avg) : '<span class="zero">—</span>') },
  { k: 'pct', l: W.pos.pct, agg: (_ps, a) => (M.fin(a.pct) ? `<b class="${M.cls(a.pct)}">${M.fPct(a.pct, 1)}</b>` : ''), v: p => (M.fin(p.pct) ? p.pct : 0), h: p => (M.fin(p.pct) ? `<span class="${M.cls(p.pct)}">${M.fPct(p.pct, 1)}</span>` : '<span class="zero">—</span>') },
  { k: 'unreal', l: W.pos.unreal, agg: (_ps, a) => (a.inv ? `<b class="${M.cls(a.unreal)}">${M.fRp(a.unreal)}</b>` : ''), v: p => p.unreal, h: p => (p.inv ? `<span class="${M.cls(p.unreal)}">${M.fRp(p.unreal)}</span>` : '<span class="zero">—</span>') },
  { k: 'real', l: W.pos.real, agg: (_ps, a) => (a.real ? `<b class="${M.cls(a.real)}">${M.fRp(a.real)}</b>` : ''), v: p => p.real, h: p => (p.real ? `<span class="${M.cls(p.real)}">${M.fRp(p.real)}</span>` : '<span class="zero">—</span>') },
];
/** two-way broker selection in a window: a row (any of its tables) or a cost line on the chart; again to clear */
function fwBrokerSel(el: WinEl, t: string, ch: Lw, tables: string[]) {
  const show = (scroll: boolean, k?: string) => {
    const P = pinsFor(t); ch.sel(P);
    tables.forEach(tb => $$(`table[data-tb="${tb}"] tbody tr[data-id],table[data-tb="${tb}"] tbody tr.fw-gr`, el).forEach(tr => { const key = tr.dataset.id || 'g:' + tr.dataset.gid, on = P.has(key); tr.classList.toggle('on', on); if (on && scroll && key === k) tr.scrollIntoView({ block: 'nearest' }) }));
  };
  el.dataset.pin = ''; el._pinSync = () => show(false);
  show(false);
  return (k: string, scroll: boolean) => { if (!k) return; pinToggle(t, k); pinSync(); show(scroll, k) };
}
const waitBody = (el: HTMLElement, d: Detail | null) => {
  ($('.fw-l', el) as HTMLElement).innerHTML = pending(d) ?? `<div class="tc-empty">${W.stock.noPos}</div>`; ($('.fw-r', el) as HTMLElement).innerHTML = '';
  const b = $('[data-retry-stock]', el); if (b) b.onclick = () => retry('stocks', FW?.arg || (S.SEL as string));
};
const readText = (alt: boolean, text: string) => `<b>${esc(text.split('.')[0])}.</b>${esc(text.slice(text.indexOf('.') + 1))}${alt ? esc(W.win.altbRead) : ''}`;

const DRAW: Record<string, (el: WinEl, arg: string) => void> = {
  // 1 · the cost window: every holder's cost line on the price, the broker-sides table
  trap(el) {
    const F = winF(), per = period(F), res = result(F), r = res.all.get(S.SEL as string) ?? null, d = detail(S.SEL, F, per);
    // UD142: stock search · Period · Investor · Show · Behaviour · Broker · a broker search · the groups · the working set
    const allPs = () => (d?.r?.positions ?? []);
    const k = fwStrip(el, ['per', 'typ', 'st', 'beh', 'brk'], S.SEL ? stockLead(S.SEL) : '',
      `<div class="g"><span class="plab">${W.win.brokerList}</span><label class="fw-q fw-bq">${SRCH}<input type="search" placeholder="${esc(W.win.searchBroker)}" aria-label="${esc(W.win.searchBroker)}" value="${esc(FWS.trap?.q ?? '')}"></label></div><div class="g fw-grp"></div>${wsHtml()}`);
    const sq = $('.fw-sq', k); if (sq && S.SEL) wireStockBox(sq, S.SEL, x => hooks.select(x));
    wireWs(k, allPs);
    if (!r || d?.state !== 'ready') { fwHead(el, W.trap.title, ''); waitBody(el, d); return }
    const R = d.r as M.StockResult, ps = wsOf(R.positions), held = ps.filter(p => p.inv > 0), exited = ps.length - held.length;
    fwHead(el, W.win.trapT(r.t), W.win.trapS(r.name, perLabel(F), filtTxt(F)));
    if (WS.keys && !ps.length) { wsEmpty(el); return }
    const c = $('.fw-c', el) as HTMLElement; c.style.gridTemplateColumns = 'minmax(0,1fr) max-content';
    ($('.fw-r', el) as HTMLElement).innerHTML = fwTable('trap', posCols, ps.map(p => Object.assign({ _id: p.key, _q: `${p.key} ${BEH[p.beh]}` }, p)) as PosRow[], { def: { k: 'unreal', dir: 1 }, group: true, last: r.last, title: W.win.trapTable(r.t), sub: W.win.trapTableS(held.length, held.filter(p => p.st === 'uw').length, exited, perLabel(F)) });
    { const fr = $('.fw-r', el) as HTMLElement, tw = $('.fw-tw', fr) as HTMLElement, tb = $('table', tw) as HTMLElement, cs = getComputedStyle(fr); if (tb && innerWidth >= 760) c.style.gridTemplateColumns = `minmax(0,1fr) ${Math.ceil(tb.scrollWidth + (tw.offsetWidth - tw.clientWidth) + parseFloat(cs.paddingLeft) + parseFloat(cs.paddingRight) + 1)}px` }
    const l = $('.fw-l', el) as HTMLElement; l.innerHTML = '<div></div>'; const [w, h] = fwBox(el);
    let pick: (k: string, s: boolean) => void = () => {}; el._lwc?.remove(); el._lwc = null;
    const host = l.firstChild as HTMLElement; if (!S.canCustom) host.dataset.rsOff = '1';
    const ch = lwChart(host, { t: r.t, prep: d.prep as M.StockPrep, s0: R.s0, W: R.W, positions: ps }, w, Math.max(200, h), { lots: false, onPick: kk => pick(kk, true) });
    el._lwc = ch;
    fwWireTable(el, 'trap', { onHover: kk => ch.hi(kk), onRow: kk => pick(kk, false) }); pick = fwBrokerSel(el, r.t, ch, ['trap']);
    // the strip's broker search filters the list beside the chart (the table's own search, kept while the window is open)
    const tb = $('table[data-tb="trap"]', el) as HTMLElement, bq = $('.fw-bq input', k) as HTMLInputElement;
    if (FWS.trap?.q) fwFilterRows(tb, FWS.trap.q, 'broker');
    bq.oninput = () => { FWS.trap.q = bq.value; fwFilterRows(tb, bq.value, 'broker') };
    // the groups the list shows (the viewer's groups, Underwater, In profit): a press pins its line, as its row does
    const gs = bgList(ps), gh = $('.fw-grp', k) as HTMLElement, gsync = () => { const P = pinsFor(r.t); $$('button', gh).forEach(b => { const on = P.has('g:' + b.dataset.g); b.classList.toggle('on', on); b.setAttribute('aria-pressed', String(on)) }) };
    gh.innerHTML = gs.length ? `<span class="plab">${W.win.groups}</span>${gs.map(g => `<button type="button" class="fw-gp" data-g="${esc(g.id)}" aria-pressed="false" title="${esc(W.win.groupTip(g.name ?? ''))}">${bgPill(g)}<span class="gnum">${g.ps.length}</span></button>`).join('')}` : '';
    $$('button', gh).forEach(b => b.addEventListener('click', e => { e.stopPropagation(); pick('g:' + b.dataset.g, true); gsync() }));
    gsync();
    ($('.fw-f', el) as HTMLElement).hidden = false; ($('.fw-f', el) as HTMLElement).innerHTML = readText(S.canCustom, W.win.trapRead);
  },
  // 2 · the inventory window (D-15: the card's hidden layers apply, the legend toggles them)
  inv(el) {
    const F = winF(), per = period(F), res = result(F), r = res.all.get(S.SEL as string) ?? null, d = detail(S.SEL, F, per);
    // UD142: stock search · Period · Investor · Show · add a broker to the layers · layers 4 / 10 / All · ranking · least
    // share · the working set
    const allPs = () => (d?.r?.positions ?? []);
    const R0 = d?.state === 'ready' ? d.r as M.StockResult : null, prep0 = d?.prep as M.StockPrep | undefined, corr = R0 && prep0 ? corrOf(R0, prep0) : () => NaN;
    const k = fwStrip(el, ['per', 'typ', 'st'], S.SEL ? stockLead(S.SEL) : '',
      (WS.keys === null ? `<div class="g"><span class="plab">${W.win.layerAdd}</span>${addBox('inv', W.win.addBroker)}${UI.INVADD.map(x => `<span class="tkq-c fw-wsc">${esc(x)}<button type="button" class="tkq-x" data-rmi="${esc(x)}" aria-label="${esc(W.ws.out(x))}">×</button></span>`).join('')}</div>`
        + wseg('n', W.win.layers, [['4', '4'], ['10', '10'], ['all', W.bar.all]], UI.INVN)
        + wseg('min', W.win.minShare, [['0', W.bar.all, W.win.minTip(0)], ['0.01', '≥ 1%', W.win.minTip(1)], ['0.02', '≥ 2%', W.win.minTip(2)], ['0.05', '≥ 5%', W.win.minTip(5)]], String(UI.INVMIN)) : '')
      + wseg('rank', W.win.rankBy, M.INV_RANKS.map(x => [x, W.win.ranks[x]] as [string, string]), UI.INVRANK) + wsHtml());
    const sq = $('.fw-sq', k); if (sq && S.SEL) wireStockBox(sq, S.SEL, x => hooks.select(x));
    wireWseg(k, 'n', v => { UI.INVN = v as typeof UI.INVN }); wireWseg(k, 'min', v => { UI.INVMIN = +v }); wireWseg(k, 'rank', v => { UI.INVRANK = v as M.InvRank; FWS.invH = { k: v === 'share' ? 'inv' : v, dir: v === 'dist' ? 1 : -1, q: '' } });
    wireAdd(k, 'inv', () => allPs().filter(p => p.inv > 0 && !UI.INVADD.includes(p.key)), key => { UI.INVADD = [...UI.INVADD, key]; fwDraw() });
    $$('[data-rmi]', k).forEach(b => b.addEventListener('click', e => { e.stopPropagation(); UI.INVADD = UI.INVADD.filter(x => x !== b.dataset.rmi); fwDraw() }));
    wireWs(k, allPs);
    if (!r || d?.state !== 'ready') { fwHead(el, W.inv.titleNone, ''); waitBody(el, d); return }
    const R = d.r as M.StockResult, ps = wsOf(R.positions);
    fwHead(el, W.win.invT(r.t), W.win.invS(perLabel(F), filtTxt(F)));
    if (WS.keys && !ps.length) { wsEmpty(el); return }
    // the layers: the window's count, least share and ranking; a working set: each of its sides
    const split = invSplit(ps, WS.keys ? { n: Infinity, rank: UI.INVRANK, corr } : { n: UI.INVN === 'all' ? Infinity : +UI.INVN, minShare: UI.INVMIN, rank: UI.INVRANK, add: UI.INVADD, corr });
    const c = $('.fw-c', el) as HTMLElement; c.classList.add('fw-wide');
    c.style.gridTemplateColumns = innerWidth < 760 ? '' : `minmax(0,1fr) ${Math.min(FWCOL, c.clientWidth - 420)}px`;
    const [w, h] = fwBox(el), l = $('.fw-l', el) as HTMLElement;
    const sc = fwFit(el, h, hh => { l.innerHTML = `<div class="cv icv" style="width:${w}px"></div>`; return invChart(l.firstChild as HTMLElement, { r: R, prep: d.prep as M.StockPrep, w, h: hh - 44, id: 'fwinv', hide: UI.INVHIDE, legend: true, onLegend: toggleHide, split }) }) as InvChart;
    if (!sc.top.length) { ($('.fw-r', el) as HTMLElement).innerHTML = ''; return }
    type IR = { _id: string; i: number; tot: number; close: number; oth: number; more?: number } & Record<string, number | string>;
    const rows: IR[] = Array.from({ length: R.W }, (_, i) => { const o: IR = { _id: String(i), i, tot: sc.tot[i], close: sc.PS[i], oth: sc.layers[sc.layers.length - 1][i] }; sc.top.forEach((_p, k) => (o['b' + k] = sc.layers[k][i])); return o }).reverse();
    const pill = (c: string, txt: string, col: string) => `<span class="fw-bp" style="color:${col}"><i style="background:${c}"></i>${esc(txt)}</span>`;
    const prep = d.prep as M.StockPrep;
    // the sessions table: a column per layer for the first INV_CARD_N layers, the layers after them summed (All)
    const shownL = sc.top.slice(0, INV_CARD_N), moreN = sc.top.length - shownL.length;
    rows.forEach(o => { o.more = sc.top.slice(INV_CARD_N).reduce((s, _p, q) => s + sc.layers[INV_CARD_N + q][o.i as number], 0) });
    const cols: Col<IR>[] = [{ k: 'i', l: W.win.session, txt: true, v: o => o.i, h: o => M.fD(prep.dates[R.s0 + o.i]) }, { k: 'tot', l: W.win.total, v: o => o.tot, h: o => M.fKu(o.tot) },
      ...shownL.map((p, k) => ({ k: 'b' + k, l: pill(serOf(k), p.key, `var(--side-${p.side === 'D' ? 'd' : 'f'})`), v: (o: IR) => o['b' + k] as number, h: (o: IR) => M.fKu(o['b' + k] as number), cls: 'fw-pick' + (p.key === UI.INVSEL ? ' fw-selc' : ''), hc: p.key === UI.INVSEL ? 'fw-selc' : '' })),
      ...(moreN ? [{ k: 'more', l: pill('var(--text-3)', W.win.moreLayers(moreN), 'var(--text-2)'), v: (o: IR) => o.more as number, h: (o: IR) => M.fKu(o.more as number) }] : []),
      ...(sc.rest.length ? [{ k: 'oth', l: pill('var(--bp-dim)', W.inv.other(sc.rest.length), 'var(--text-2)'), v: (o: IR) => o.oth, h: (o: IR) => M.fKu(o.oth) }] : []),
      { k: 'close', l: W.win.closeCol, v: o => o.close, h: o => M.fPx(o.close) }];
    // the holders with their Corr. (UD142 definition A), above the sessions; a row selects its layer
    type HR = M.Pos & { _id: string; _q: string };
    const tot = split.tot || 1, li = new Map(sc.top.map((p, q) => [p.key, q]));
    const hcols: Col<HR>[] = [
      { k: 'key', l: W.inv.heads.key, txt: true, v: p => p.key, h: p => `<span class="fw-hk"><i class="sq2" style="background:${li.has(p.key) ? serOf(li.get(p.key) as number) : 'var(--bp-dim)'}"></i>${bkTag(p)}</span>` },
      { k: 'corr', l: `<span title="${esc(W.inv.corrTip)}">${W.inv.heads.corr}</span>`, cls: 'fw-crc', v: p => { const v = corr(p); return M.fin(v) ? v : -9 }, h: p => corrCell(corr(p)) },
      { k: 'inv', l: W.inv.heads.invS, v: p => p.inv, h: p => M.fKu(p.inv) },
      { k: 'share', l: W.inv.heads.share, v: p => p.inv, h: p => M.fPct(p.inv / tot, 1, false) },
      { k: 'avg', l: W.inv.heads.avgS, v: p => p.avg, h: p => M.fPx(p.avg) },
      { k: 'dist', l: W.inv.heads.distS, v: p => (M.fin(p.pct) ? p.pct : 0), h: p => `<span class="${M.cls(p.pct)}">${M.fPct(p.pct, 1)}</span>` }];
    if (!FWS.invH) FWS.invH = { k: UI.INVRANK === 'share' ? 'inv' : UI.INVRANK, dir: UI.INVRANK === 'dist' ? 1 : -1, q: '' };
    ($('.fw-r', el) as HTMLElement).innerHTML = `<div class="fw-rs">${fwTable('invH', hcols, split.hold.map(p => Object.assign({ _id: p.key, _q: p.key }, p)) as HR[], { title: W.win.holders, sub: W.inv.foot(split.hold.length, M.fKu(split.tot)), selId: UI.INVSEL ?? undefined, noun: 'broker' })}</div>
      <div class="fw-split" role="separator" aria-orientation="horizontal" aria-label="${W.stock.split}" tabindex="0" title="${W.stock.splitTip}"></div><div class="fw-rs fw-mx">${fwTable('inv', cols, rows, { def: { k: 'i', dir: -1 }, title: W.win.invTable, sub: W.win.invTableS(rows.length, sc.top.length, UI.INVSEL) })}</div>`;
    fwWireTable(el, 'invH', { onRow: kk => invPick(kk) });
    fwWireTable(el, 'inv', { onHover: id => sc.mark(id == null ? null : +id) });
    splitters(el, c);
    ($('table[data-tb="inv"] tbody', el) as HTMLElement).addEventListener('click', e => { const td = (e.target as HTMLElement).closest('td.fw-pick') as HTMLTableCellElement | null; if (!td) return; const k = ($$('table[data-tb="inv"] thead th', el)[td.cellIndex] as HTMLElement).dataset.k as string; invPick(sc.top[+k.slice(1)].key) });
    ($('.fw-f', el) as HTMLElement).hidden = false; ($('.fw-f', el) as HTMLElement).innerHTML = readText(false, W.win.invRead);
  },
  // 3 · depth (or gain) vs size: the scatter with its quadrant plates, the stocks table with a search
  depth(el) {
    const F = winF(), res = result(F), uw = res.mode === 'uw';
    fwHead(el, W.win.depthT(uw), `${uw ? W.scatter.uwSub : W.scatter.pfSub} · ${perLabel(F)} · ${filtTxt(F)}`);
    // UD130: the card's Top 30 / Top 100 / All, one choice for both
    // UD142: Period · Investor · Show · Behaviour · Broker · Universe · Accumulation · Top 30/100/All · a ticker search
    // that marks and centres a stock on the scatter (the page's selection only on Enter)
    const k = fwStrip(el, ['per', 'typ', 'st', 'beh', 'brk', 'uni', 'acc'], '',
      `<div class="g">${topSeg(uw)}</div><div class="g fw-ts"><span class="plab">${W.win.findT}</span><div class="fw-ba"><label class="fw-q">${SRCH}<input type="text" placeholder="${esc(W.win.findTPh)}" aria-label="${esc(W.win.findTPh)}" role="combobox" aria-expanded="false" aria-controls="fw-tsl" autocomplete="off" spellcheck="false" value="${esc(PEEKT ?? '')}"></label><div class="fw-bal" id="fw-tsl" role="listbox" hidden></div></div></div>`);
    wireTop(k);
    // the list first, as wide as its columns (at most about half the window); the scatter takes every pixel left (the
    // user 2026-12-06: "full in saja agar scatterplot bs luas")
    type DR = M.Row & { _id: string; _q: string };
    const rows: DR[] = res.rows.filter(x => x.n > 0).map(x => Object.assign({ _id: x.t, _q: `${x.t} ${x.name} ${x.sector}` }, x)), rk = new Map(rows.slice().sort((a, b) => (uw ? a.val - b.val : b.val - a.val)).map((x, i) => [x.t, i + 1]));
    const cols: Col<DR>[] = [{ k: 'rk', l: W.win.cols.rank, v: x => rk.get(x.t) as number, h: x => String(rk.get(x.t)) }, { k: 't', l: W.win.cols.t, txt: true, cls: 'l tn', v: x => x.t, h: x => `<div class="stk">${logo(x.t, 20)}<div><b>${esc(x.t)}</b><span title="${esc(x.name)}">${esc(x.name)}</span></div></div>` },
      { k: 'sector', l: W.win.cols.sector, txt: true, v: x => x.sector, h: x => esc(x.sector) }, { k: 'dpt', l: uw ? W.win.cols.depth : W.win.cols.gain, v: x => x.dpt, h: x => `<span class="${M.cls(x.dpt)}">${M.fPct(x.dpt, 1)}</span>` },
      { k: 'val', l: uw ? W.win.cols.loss : W.win.cols.gain, v: x => x.val, h: x => `<span class="${M.cls(x.val)}">${M.fRp(x.val)}</span>` }, { k: 'n', l: uw ? W.win.cols.uw : W.win.cols.pf, v: x => x.n / (x.held || 1), h: x => esc(W.table.of(x.n, x.held)) }];
    const fr = $('.fw-r', el) as HTMLElement, c = $('.fw-c', el) as HTMLElement;
    fr.innerHTML = fwTable('depth', cols, rows, { def: { k: 'val', dir: uw ? 1 : -1 }, selId: S.SEL ?? undefined, title: W.win.depthTable(uw), sub: W.win.depthTableS(rows.length, uw, perLabel(F)), search: true });
    fwWireTable(el, 'depth', { onRow: t => hooks.select(t) });
    c.style.gridTemplateColumns = '';
    if (innerWidth >= 760) {
      const tw = $('.fw-tw', fr) as HTMLElement, tb = $('table', tw) as HTMLElement, cs = getComputedStyle(fr);
      const want = Math.ceil(tb.scrollWidth + (tw.offsetWidth - tw.clientWidth) + parseFloat(cs.paddingLeft) + parseFloat(cs.paddingRight) + 1);
      c.style.gridTemplateColumns = `minmax(0,1fr) ${Math.min(want, Math.round(c.clientWidth * 0.5))}px`;
    }
    const [w, h] = fwBox(el), l = $('.fw-l', el) as HTMLElement;
    l.innerHTML = `<div class="cv" id="scW" style="position:relative;width:${w}px;height:${Math.max(240, h - 30)}px"></div><div class="cnote" id="scWn"></div>`;
    // the list follows the chart's view (the user 2026-12-06, "B: hanya grafik dan daftar di jendela"): zoomed (the wheel,
    // a drag, a Ctrl/⌘ box), it lists the stocks in view; the page's Stocks table never changes with it
    const sub = $('.fw-dt span', fr) as HTMLElement | null, tbl = $('table[data-tb="depth"]', fr) as HTMLElement | null;
    const onView = (inView: Set<string> | null) => {
      if (!tbl) return;
      $$('tbody tr[data-id]', tbl).forEach(tr => tr.classList.toggle('zo', !!inView && !inView.has(tr.dataset.id as string)));
      if (sub) sub.textContent = inView ? W.win.depthTableIn(inView.size, rows.length, uw, perLabel(F)) : W.win.depthTableS(rows.length, uw, perLabel(F));
    };
    drawScatter($('#scW', el) as HTMLElement, res.rows, res.mode, $('#scWn', el) as HTMLElement, { quads: 'out', onView });
    if (PEEKT) scatterPeek($('#scW', el), PEEKT);
    // the ticker search: the best match marked and centred as it is typed; arrows walk the matches; Enter selects it on
    // the page (as a click on its dot); Escape clears the mark (fwEscape)
    const ti = $('.fw-ts input', k) as HTMLInputElement, tl = $('.fw-ts .fw-bal', k) as HTMLElement;
    const listed = rows.map(x => ({ t: x.t, name: x.name, sector: x.sector }));
    let hits: string[] = [], at = 0;
    const mark = (i: number) => {
      at = i; PEEKT = hits[i] ?? null; scatterPeek($('#scW', el), PEEKT);
      $$('.fw-bo', tl).forEach((o, j) => { o.classList.toggle('on', j === i); o.setAttribute('aria-selected', String(j === i)) });
    };
    const findPaint = () => {
      const q = ti.value.trim(); hits = q ? rankStocks(listed, q).slice(0, 8).map(x => x.t) : [];
      tl.innerHTML = hits.map(t => `<button type="button" role="option" class="fw-bo" data-t="${esc(t)}"><b>${esc(t)}</b><span>${esc(S.u?.info.get(t)?.name ?? '')}</span></button>`).join('') || (q ? `<div class="pk-e">${W.picker.noMatch}</div>` : '');
      tl.hidden = !q; ti.setAttribute('aria-expanded', String(!!q));
      $$('.fw-bo', tl).forEach((o, j) => (o.onmousedown = e => { e.preventDefault(); mark(j) }));
      mark(0);
    };
    ti.addEventListener('input', findPaint);
    ti.addEventListener('keydown', e => {
      if (e.key === 'ArrowDown' || e.key === 'ArrowUp') { e.preventDefault(); if (hits.length) mark((at + (e.key === 'ArrowDown' ? 1 : hits.length - 1)) % hits.length) }
      else if (e.key === 'Enter' && PEEKT) { e.preventDefault(); const t = PEEKT; tl.hidden = true; hooks.select(t) }
    });
    ($('.fw-f', el) as HTMLElement).hidden = false; ($('.fw-f', el) as HTMLElement).innerHTML = readText(false, W.win.depthRead);
  },

  // 4 · one stock: big buy and sell days on the price, Broker P&L and brokers x the last 10 sessions
  stock(el, t) {
    const f = $('.fw-f', el) as HTMLElement; f.hidden = true; el._lwc?.remove(); el._lwc = null;
    const F = winF(), per = period(F), d = detail(t, F, per), info = S.u?.info.get(t), k = $('.fw-k', el) as HTMLElement;
    fwHead(el, `${t} · ${info?.name ?? t}`, `${info?.sector ?? '—'} · ${info?.industry ?? '—'} · ${perLabel(F)}`, logo(t, 22));
    const rg = d?.r, dates = d?.prep?.dates ?? [];
    const curP = per ? { from: per.from, to: per.to } : null;
    const segs = [...M.PRESETS.map(p => [p, p]), ['CUS', W.bar.custom]].map(([v, l]) => `<button type="button" data-v="${v}" class="${F.per === v ? 'on' : ''}" aria-pressed="${F.per === v}"${v === 'CUS' ? ` title="${esc(F.cus ? W.bar.customSet(M.fDY(F.cus.from), M.fDY(F.cus.to)) : W.bar.customTip)}"` : ''}>${l}</button>`).join('');
    k.classList.add('fw-tbar');
    // the user 2026-12-06 ("boleh nggak kamu tambahkan filtering? Beserta fitur untuk search ticker ... investor type-nya"):
    // the stock is a search box; Show, Behaviour, Investor, the Broker and the Universe filter are the page's filters, as
    // the Broker and the period already were (the strip says so). Accumulation is a test of a stock list: the page's only
    k.innerHTML = `<div class="g"><span class="plab">${W.stock.stockL}</span>${stockBox(t, info?.name ?? '')}</div><div class="g" title="${esc(W.stock.periodTip)}"><span class="plab">${W.stock.periodL}</span><div class="seg sm wper" role="group" aria-label="${W.stock.periodL}">${segs}</div>${rg && d?.prep ? `<span class="fw-pv">${M.fDY(dates[rg.s0])} – ${M.fDY(dates[rg.E - 1])}<i>${esc(W.stock.sessions(rg.W))}</i></span>` : ''}</div><span class="fw-tbn">${S.canCustom ? W.stock.pageNote : W.stock.ownNote}${d?.bundle?.site === 'live' ? ' ' + W.stock.liveCut : ''}</span>`
      + `<div class="fw-tf">${filterHtml(['st', 'beh', 'typ', 'brk', 'uni'])}${wsHtml()}</div>`;
    const go = (x: string) => { if (!FW) return; FW.arg = x; history.replaceState(null, '', `#/stock/${x}`); hooks.select(x); fwDraw() };
    wireStockBox($('.fw-sq', k) as HTMLElement, t, go);
    wireFilters($('.fw-tf', k) as HTMLElement);
    wireWs(k, () => (d?.r?.positions ?? []));
    $$('.wper button', k).forEach(b => (b.onclick = e => {
      e.stopPropagation(); const v = b.dataset.v as string;
      if (v === 'CUS') { cusPop(b, dates.length ? dates : (S.meta?.sessions ?? []), curP, rr => setWinPeriod('CUS', rr)); return }
      setWinPeriod(v, null);
    }));
    const c = $('.fw-c', el) as HTMLElement; c.classList.add('fw-wide');
    if (!d || d.state !== 'ready' || !rg) { c.style.gridTemplateColumns = ''; waitBody(el, d); return }
    const narrow = innerWidth < 760;
    c.style.gridTemplateColumns = narrow ? '' : `minmax(0,1fr) ${Math.min(FWCOL, c.clientWidth - 420)}px`;
    const R = rg, prep = d.prep as M.StockPrep, r = R.row, Wn = R.W, ps = wsOf(R.positions);
    if (WS.keys && !ps.length) { wsEmpty(el); return }
    if (!ps.length) { ($('.fw-l', el) as HTMLElement).innerHTML = `<div class="tc-empty">${W.stock.noPos}</div>`; ($('.fw-r', el) as HTMLElement).innerHTML = ''; return }
    const hold = ps.filter(p => p.invS && Math.max(...p.invS) > 0).sort((a, b) => b.inv - a.inv), m = Math.min(10, Wn - 1), last10 = Array.from({ length: m }, (_, j) => Wn - m + j);
    const dl = (p: M.Pos, i: number) => (p.invS as Float64Array)[i] - (p.invS as Float64Array)[i - 1], mx = Math.max(1, ...hold.flatMap(p => last10.map(i => Math.abs(dl(p, i)))));
    const mcols: Col<PosRow>[] = [{ k: 'key', l: W.pos.key, txt: true, v: p => p.key, h: p => bkTag(p) }, { k: 'inv', l: W.pos.inv, agg: (_ps, a) => `<b>${M.fKu(a.inv)}</b>`, v: p => p.inv, h: p => (p.inv ? M.fKu(p.inv) : '<span class="zero">0</span>') },
      ...last10.map((i, j) => ({ k: 'm' + j, l: String(new Date(prep.dates[R.s0 + i] + 'T00:00:00Z').getUTCDate()), agg: (ps: M.Pos[]) => { const x = ps.reduce((s, p) => s + (p.invS ? dl(p, i) : 0), 0); return x ? `<b class="${M.cls(x)}">${M.fKu(x)}</b>` : '<span class="zero">·</span>' }, v: (p: PosRow) => dl(p, i), h: (p: PosRow) => { const x = dl(p, i); return x ? M.fKu(x) : '<span class="zero">·</span>' }, st: (p: PosRow) => heat(dl(p, i), mx), cls: 'fw-dc', hc: 'fw-dc' }))];
    const uwN = ps.filter(p => p.st === 'uw').length, heldN = ps.filter(p => p.inv > 0).length;
    ($('.fw-r', el) as HTMLElement).innerHTML = `<div class="fw-rs">${fwTable('stockL', posCols, ps.map(p => Object.assign({ _id: p.key, _q: `${p.key} ${BEH[p.beh]}` }, p)) as PosRow[], { def: { k: 'avg', dir: -1 }, title: W.stock.pnl(t), sub: W.stock.pnlS(heldN, uwN, perLabel(F)), search: W.win.searchBroker, noun: 'broker', group: true, last: r.last })}</div>
      <div class="fw-split" role="separator" aria-orientation="horizontal" aria-label="${W.stock.split}" tabindex="0" title="${W.stock.splitTip}"></div><div class="fw-rs fw-mx">${fwTable('stockM', mcols, hold.map(p => Object.assign({ _id: p.key, _q: `${p.key} ${BEH[p.beh]}` }, p)) as PosRow[], { def: { k: 'inv', dir: -1 }, search: W.win.searchBroker, noun: 'broker', group: true, last: r.last, title: W.stock.mx, sub: W.stock.mxS(M.fD(prep.dates[R.s0 + last10[0]]), M.fD(prep.dates[R.s0 + last10[m - 1]]), hold.filter(p => p.inv > 0).length) })}</div>`;
    const l = $('.fw-l', el) as HTMLElement;
    const tg = (kk: string, lab: string, tip?: string) => `<button type="button" class="lwt${LWMK[kk] ? ' on' : ''}" data-k="${kk}" role="checkbox" aria-checked="${LWMK[kk]}" title="${esc(tip ?? (LWMK[kk] ? W.stock.hideT(lab) : W.stock.showT(lab)))}"><i class="cb">${LWMK[kk] ? '✓' : ''}</i>${lab}</button>`;
    l.innerHTML = `<div class="fw-sec fw-sec2"><span>${W.stock.bigDays}</span><span class="lwts" role="group" aria-label="${W.stock.show}">${tg('runs', W.stock.runs, W.stock.runsTip)}${tg('cum', W.stock.cum)}${tg('cost', W.stock.cost)}</span></div><div class="fw-c1"></div>`;
    $$('.lwt', l).forEach(b => (b.onclick = e => { e.stopPropagation(); LWMK[b.dataset.k as string] = !LWMK[b.dataset.k as string]; fwDraw() }));
    const barRel = () => (FWBAR.t === t ? FWBAR.d.map(x => prep.dates.indexOf(x)).filter(x => x >= R.s0 && x < R.E).map(x => x - R.s0) : []);
    const markCol = (D: number[]) => {
      FWBAR = { t, d: D.map(i => prep.dates[R.s0 + i]) };
      $$('.fw-mx .fw-selc', el).forEach(x => x.classList.remove('fw-selc'));
      D.forEach(i => { const j = last10.indexOf(i); if (j < 0) return; const th = $(`.fw-mx th[data-k="m${j}"]`, el) as HTMLTableCellElement | null; if (!th) return; th.classList.add('fw-selc'); $$('.fw-mx tbody tr', el).forEach(tr => { const td = tr.children[th.cellIndex]; if (td) td.classList.add('fw-selc') }) });
    };
    let pick: (kk: string, s: boolean) => void = () => {};
    const [w, h] = fwBox(el), sh = ($('.fw-c1', l) as HTMLElement).offsetTop - parseFloat(getComputedStyle(l).paddingTop);
    // a working set: the lots pane is its net (its brokers named)
    const ch = lwChart($('.fw-c1', l) as HTMLElement, { t, prep, s0: R.s0, W: Wn, positions: ps }, w, Math.max(240, h - sh), { runs: LWMK.runs, cum: LWMK.cum, cost: LWMK.cost, onPick: kk => pick(kk, true), bar: barRel(), onBar: markCol, paneName: WS.keys ? W.ws.paneName(ps.map(p => p.key)) : undefined });
    el._lwc = ch; markCol(barRel());
    el._stock = { ch, R: { ...R, positions: ps }, prep, last10 };
    // D-15: a row of either table highlights the broker's line and the row in both; a row click pins it in both
    const hov = (kk: string | null) => { ch.hi(kk); $$('table[data-tb="stockL"] tbody tr,table[data-tb="stockM"] tbody tr', el).forEach(tr => tr.classList.toggle('fw-hv', !!kk && tr.dataset.id === kk)) };
    fwWireTable(el, 'stockL', { onHover: hov, onRow: kk => pick(kk, false) }); fwWireTable(el, 'stockM', { onHover: hov, onRow: kk => pick(kk, false) });
    pick = fwBrokerSel(el, t, ch, ['stockL', 'stockM']);
    stockMxWire(el);
    splitters(el, c);
  },
};
/** the stock window's period: the page's with the lab (beta), else the window's own */
function setWinPeriod(per: string, cus: { from: string; to: string } | null) {
  for (const k in LWZ) delete LWZ[k];
  if (FW?.own) { FW.own = { per, cus }; fwDraw(); return }
  if (per === 'CUS' && cus) { S.F.per = 'CUS'; S.F.cus = cus } else { S.F.per = per }
  hooks.render(true);
}
/** the page's Custom period from a stock window's Alt+B (the beta with the lab sets the page's; else the window's own) */
export function winCustom(a: string, b: string) {
  if (!FW) return; const d = detail(FW.arg, winF(), period(winF())), dates = d?.prep?.dates ?? S.meta?.sessions ?? [];
  const s = M.snapCustom(dates, a, b); if (s) setWinPeriod('CUS', s);
}
/** brokers x the last 10 sessions <-> the chart (2G): a date header or a cell marks that session; a cell's card says what
    the broker did that day; a cell click picks that day as its bar does */
function stockMxWire(el: WinEl) {
  const S0 = el._stock; if (!S0) return; const { ch, R, prep, last10 } = S0 as { ch: Lw; R: M.StockResult; prep: M.StockPrep; last10: number[] };
  const PK = new Map(prep.sides.map(q => [q.key, q])), t = $('table[data-tb="stockM"]', el) as HTMLTableElement | null; if (!t) return;
  let tip = $('.mx-tip', el); if (!tip) { tip = document.createElement('div'); tip.className = 'mx-tip'; tip.hidden = true; el.appendChild(tip) }
  const tp = tip as HTMLElement, pos = (k: string) => R.positions.find(p => p.key === k);
  const colOf = (td: HTMLTableCellElement) => { const th = $$('thead th', t)[td.cellIndex] as HTMLElement | undefined; return th && /^m\d+$/.test(th.dataset.k as string) ? +(th.dataset.k as string).slice(1) : -1 };
  const colMark = (j: number) => { $$('.mx-col', t).forEach(x => x.classList.remove('mx-col')); if (j < 0) return; const th = $(`thead th[data-k="m${j}"]`, t) as HTMLTableCellElement | null; if (!th) return; th.classList.add('mx-col'); $$('tbody tr', t).forEach(tr => { const td = tr.children[th.cellIndex]; if (td) td.classList.add('mx-col') }) };
  const card = (td: HTMLElement, k: string, i: number) => {
    const p = pos(k), q = PK.get(k); if (!p) return; const d = R.s0 + i, dlt = (p.invS as Float64Array)[i] - (p.invS as Float64Array)[i - 1], nt = q ? q.net[d] : 0, px = q ? q.px[d] : 0, b = td.getBoundingClientRect(), eb = el.getBoundingClientRect();
    tp.innerHTML = `<b>${bkTag(p)} · ${M.fD(prep.dates[d])}</b><div class="r"><span>${W.mx.held}</span><b class="${M.cls(dlt)}">${dlt ? M.fK(dlt) : '0'}</b></div><div class="r"><span>${W.mx.traded}</span><b class="${M.cls(nt)}">${nt ? M.fK(nt) + ' @ ' + M.fPx(px) : W.mx.none}</b></div><div class="r"><span>${W.mx.close}</span><b>${M.fPx(prep.close[d])}</b></div>`;
    tp.hidden = false; const tw = tp.offsetWidth, th = tp.offsetHeight; tp.style.left = Math.max(8, Math.min(eb.width - tw - 12, b.left - eb.left - tw - 8)) + 'px'; tp.style.top = Math.max(8, b.top - eb.top - th - 6) + 'px';
  };
  const off = () => { tp.hidden = true; ch.mark(null); colMark(-1) };
  t.addEventListener('mouseleave', off);
  $$('thead th', t).forEach(th => { if (!/^m\d+$/.test(th.dataset.k as string)) return; const j = +(th.dataset.k as string).slice(1); th.addEventListener('mouseenter', () => { ch.mark(last10[j]); colMark(j) }); th.addEventListener('mouseleave', off) });
  $$('tbody tr[data-id]', t).forEach(tr => $$<HTMLTableCellElement>('td.fw-dc', tr).forEach(td => {
    const j = colOf(td); if (j < 0) return; const i = last10[j]; td.classList.add('fw-pick');
    td.addEventListener('mouseenter', () => { card(td, tr.dataset.id as string, i); ch.mark(i); colMark(j) }); td.addEventListener('mouseleave', off);
    td.addEventListener('click', e => { e.stopPropagation(); ch.pickBar(i, e.ctrlKey || e.metaKey ? 'add' : e.shiftKey ? 'range' : null) });
  }));
}
/** the dividers of the stock window: between the two tables (drag, arrows, double-click 50/50) and before the tables
    column (drag, arrows, double-click 695 px); each table collapses to its title */
function splitters(el: WinEl, c: HTMLElement) {
  const drag = (hd: HTMLElement, mv: (ev: PointerEvent) => void, end?: () => void) => hd.addEventListener('pointerdown', e => {
    if (e.button !== 0) return; e.preventDefault(); e.stopPropagation(); hd.classList.add('drag'); document.body.classList.add('fw-drag');
    const m = (ev: PointerEvent) => mv(ev), u = () => { removeEventListener('pointermove', m); removeEventListener('pointerup', u); hd.classList.remove('drag'); document.body.classList.remove('fw-drag'); end?.() };
    addEventListener('pointermove', m); addEventListener('pointerup', u);
  });
  const rr = $('.fw-r', el) as HTMLElement, sp = $('.fw-split', el) as HTMLElement, [a, b] = $$('.fw-rs', rr);
  if (!sp || !a || !b) return;
  const set = (f: number) => { FWSPLIT = Math.max(0.15, Math.min(0.85, f)); a.style.flex = `${FWSPLIT} 1 0`; b.style.flex = `${1 - FWSPLIT} 1 0`; sp.setAttribute('aria-valuenow', String(Math.round(FWSPLIT * 100))) };
  set(FWSPLIT);
  let ra: DOMRect, tot = 0; sp.addEventListener('pointerdown', () => { ra = a.getBoundingClientRect(); tot = ra.height + b.getBoundingClientRect().height }, true);
  drag(sp, ev => set((ev.clientY - ra.top) / tot));
  sp.ondblclick = () => set(0.5); sp.onkeydown = e => { if (e.key === 'ArrowUp') { e.preventDefault(); set(FWSPLIT - 0.05) } if (e.key === 'ArrowDown') { e.preventDefault(); set(FWSPLIT + 0.05) } };
  const secs = [a, b], ks = ['L', 'M'];
  const apply = () => { const any = FWSEC.L || FWSEC.M; secs.forEach((x, i) => { const cc = FWSEC[ks[i]], bt = $('.fw-cx', x) as HTMLElement; x.classList.toggle('cx', cc); bt.setAttribute('aria-expanded', String(!cc)); bt.title = cc ? W.stock.expandT : W.stock.collapse; bt.setAttribute('aria-label', bt.title) }); sp.hidden = any; if (any) secs.forEach((x, i) => (x.style.flex = FWSEC[ks[i]] ? '0 0 auto' : '1 1 0')); else set(FWSPLIT) };
  secs.forEach((x, i) => { const tt = $('.fw-dt b', x); if (!tt) return; const bt = document.createElement('button'); bt.type = 'button'; bt.className = 'fw-cx'; bt.innerHTML = '<i>▾</i>'; tt.prepend(bt); bt.onclick = e => { e.stopPropagation(); FWSEC[ks[i]] = !FWSEC[ks[i]]; apply() } });
  apply();
  if (innerWidth < 760) return;
  const vs = document.createElement('div'); vs.className = 'fw-vsplit'; vs.setAttribute('role', 'separator'); vs.setAttribute('aria-orientation', 'vertical'); vs.setAttribute('aria-label', W.stock.vsplit); vs.tabIndex = 0; vs.title = W.stock.splitTip; rr.style.position = 'relative'; rr.appendChild(vs);
  const cw = c.clientWidth, clamp = (v: number) => Math.max(420, Math.min(cw - 420, v)), setW = (v: number) => { FWCOL = clamp(v); c.style.gridTemplateColumns = `minmax(0,1fr) ${FWCOL}px` };
  let x0 = 0, w0 = 0, mvd = false;
  vs.addEventListener('pointerdown', e => { x0 = e.clientX; w0 = rr.getBoundingClientRect().width; mvd = false }, true);
  drag(vs, ev => { if (Math.abs(ev.clientX - x0) > 2) mvd = true; if (mvd) setW(w0 - (ev.clientX - x0)) }, () => { if (mvd) fwDraw() });
  vs.ondblclick = () => { FWCOL = 695; fwDraw() };
  vs.onkeydown = e => { if (e.key === 'ArrowLeft') { e.preventDefault(); setW(FWCOL + 40); fwDraw() } if (e.key === 'ArrowRight') { e.preventDefault(); setW(FWCOL - 40); fwDraw() } };
}
/** D-09: the address #/stock/<TICKER> (any case; digits, dots and hyphens as a ticker may hold) opens that stock */
export const ROUTE = /^#\/stock\/([A-Za-z0-9][A-Za-z0-9.\-]{0,11})$/;
export function route() {
  const m = location.hash.match(ROUTE); if (!m || !S.u) return;
  const t = m[1].toUpperCase(); if (!S.u.info.has(t)) return;
  if (FW?.id === 'stock' && FW.arg === t) return;
  hooks.select(t); fwOpen('stock', t);
}
export { closePicker, PINS };
