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
import { phoneStrip } from '../../shared/phone-strip.ts';
import * as M from './model.ts';
import { S, UI, GCOL, PINS, detail, filtTxt, forgetShown, hooks, period, perLabel, resultShown, retry, viewCopy, viewRestore, type Detail, type View } from './state.ts';
import { bgList, bgPill, bgWire, gk, pinClear, pinSync, pinToggle, pinsFor } from './groups.ts';
import { LWZ, lwCarry, lwChart, type Lw } from './lw.ts';
import { basisTag, basisText, bkTag, corrCell, corrOf, drawScatter, INV_CARD_N, INV_L, invChart, invLegend, invPick, invSplit, pending, scattersSelect, serOf, topSeg, wireInvLegend, wireTop } from './cards.ts';
import { brokerItem, closePicker, cusPop, listBtn, openPicker, stockBox, wireStockBox, type PickList } from './controls.ts';
import { filterHtml, wireFilters, type FilterSink, type FKey } from './filters.ts';
import { BEH, W } from './words.ts';
import { logo } from './logos.ts';
import { openExpandWindow, type ExpandWindow } from '../../shared/expand-window.ts';
import { htmlText } from '../../shared/html-text.ts';
import { fitList } from '../../shared/table-fit.ts';
import { ariaSort, clickSort, keysOf, markHtml, noteHtml, orderBy, roomAttr, type SortKey } from './sort.ts';

const $ = <T extends Element = HTMLElement>(s: string, r: ParentNode = document) => r.querySelector(s) as T | null;
const $$ = <T extends Element = HTMLElement>(s: string, r: ParentNode = document) => [...r.querySelectorAll(s)] as T[];
const esc = M.esc;
type WinEl = HTMLElement & { _lwc?: Lw | null; _box?: [number, number] | null; _pinSync?: () => void; _stock?: any };
/** an open window: `F` its own filters and `t` its own stock (the user 2026-12-06, decision A and A: what is changed in a
    window stays in it, the page is not computed or drawn again; it starts from the page's at every open and goes when it
    closes; the page's own selection and search bring the next window back in line) */
export interface Win { id: string; arg: string; el: WinEl; win: ExpandWindow; F: M.Filters; t: string | null; ui0: View }
export let FW: Win | null = null;
/** a window table's sort (T9, multiple: the viewer's keys, empty for the table's default `base`) and its search text */
const FWS: Record<string, { keys: SortKey[]; base: SortKey[]; q: string }> = {};
let FWBAR: { t: string | null; d: string[] } = { t: null, d: [] }, FWSPLIT = 0.5, FWCOL = 695;
const FWSEC: Record<string, boolean> = { L: false, M: false }, LWMK: Record<string, boolean> = { runs: false, cum: true, cost: false };
/** the filters a window reads: its own */
export const winF = (): M.Filters => (FW ? FW.F : S.F);
/** a filter set in a window: the window alone drawn again (a new period clears its views) */
function winSet(k: keyof M.Filters, v: unknown) {
  if (!FW) return;
  FW.F = { ...FW.F, [k]: v } as M.Filters;
  if (k === 'per') { FW.F.cus = null; for (const z in LWZ) if (!z.endsWith(':s')) delete LWZ[z]; UI.INVSEL = null }
  fwDraw();
}
const SINK: FilterSink = { F: winF, set: winSet, patch: p => { if (!FW) return; FW.F = { ...FW.F, ...p } as M.Filters; fwDraw() }, setCustom: r => { if (!FW) return; for (const z in LWZ) if (!z.endsWith(':s')) delete LWZ[z]; FW.F = { ...FW.F, per: 'CUS', cus: r }; UI.INVSEL = null; fwDraw() } };
/** a window's stock changed (its search box, the type-to-search, a row or a dot of the depth window): the window alone */
export function winStock(t: string) {
  if (!FW) return;
  FW.t = t;
  if (FW.id === 'stock') { FW.arg = t; history.replaceState(null, '', `#/stock/${t}`) }
  if (FW.id === 'depth') { fwMark('depth', t); scattersSelect(); return }
  fwDraw();
  // check C1207-H07: a stock picked from the window's stock list (its list is gone) leaves the focus on the window's stock
  // box, not on the page's body
  if (FW && !FW.el.contains(document.activeElement)) ($('.fw-sq .tkq-i', FW.el) as HTMLElement | null)?.focus({ preventScroll: true });
}
/** a window's working set of broker-sides (the user 2026-12-06: "opsi untuk remove all broker ... sehingga user bisa start
    from scratch untuk menambahkan broker yang mereka mau"): null every broker-side the page's filters leave (All
    brokers), [] none (Remove all), else the sides added one by one. A selection of the open window, not the page's Broker
    filter: the page's table is a list of stocks, and no broker at all would leave it empty; the window keeps its working
    set while it is open (a new window starts from the page's Broker filter: All brokers when it is empty). Since the
    user's decision A of 2026-12-06 it is the cost and stock windows' only broker choice ("Brokers", beside the table's
    search). The depth window has none (the user: "Untuk scatter plot tidak usah ditambahkan") */
export const WS = { keys: null as string[] | null };

/** a window closed (by ×, Escape, the dimmed page or fwClose): its chart, its working set and its view choices go; the
    page's come back (UD154); the stock window's address goes */
function closed(w: Win) {
  w.el._lwc?.remove(); w.el._lwc = null;
  if (FW !== w) return;
  WS.keys = null; UI.INVADD = []; FW = null;
  const changed = viewRestore(w.ui0);
  if (changed) { hooks.top(); hooks.inv() }
  if (w.id === 'stock' && /^#\/stock\//i.test(location.hash)) history.replaceState(null, '', location.pathname + location.search);
}
/** the open window closed; the focus goes back to what opened it (shared/expand-window.ts) */
export function fwClose() {
  if (!FW) return false;
  FW.win.close();
  return true;
}
/** EXEC-UI-CONSISTENCY decision 4 (the user 2026-12-12: "4 OK"): every window is the shared one (shared/expand-window.ts:
    the dimmed page, the title band that moves it, the resize corner, ×, Escape and a click outside, the focus held inside
    and given back); the page lays out its body (the strip, the chart and the tables) and again at every new size (L3).
    The stock window and the depth window open as large as the screen allows (the user 2026-12-06 on the depth window:
    "full in saja agar scatterplot bs luas"); every window fills a phone */
export function fwOpen(id: string, arg = '') {
  for (const k in LWZ) if (!k.endsWith(':s')) delete LWZ[k];         // a window opens on its default view (2B)
  const back = document.activeElement as HTMLElement | null;
  fwClose(); WS.keys = null; UI.INVADD = []; forgetShown('fw:depth');
  const big = id === 'stock' || id === 'depth';
  // the window's own filters, a copy of the page's: the page's Broker filter becomes the working set of the windows that
  // list broker-sides (one broker choice, decision A); Custom on the main page needs the lab, the stock window has its own
  const F0 = JSON.parse(JSON.stringify(S.F)) as M.Filters;
  if (id !== 'depth') { WS.keys = F0.brk.length ? [...F0.brk] : null; F0.brk = []; F0.bcl = '' }
  if (id === 'stock' && !S.canCustom && F0.per === 'CUS') { F0.per = M.DEF.per; F0.cus = null }
  let w: Win | null = null;
  const win = openExpandWindow({ controls: phoneStrip,
    title: '', cls: big ? 'fw fw-full' : 'fw', width: big ? innerWidth : 1240, height: big ? innerHeight : 780, from: back,
    closeLabel: W.win.close, keepEsc: '.pk,.cusp,.bgm,.sp-back,.rs-t',
    onResize: () => { if (w && FW === w) fwDraw() }, onClose: () => { if (w) closed(w) },
  });
  win.body.innerHTML = '<div class="fw-k"></div><div class="fw-c"><div class="fw-l"></div><div class="fw-r"></div></div><div class="fw-f"></div>';
  w = { id, arg, el: win.el as WinEl, win, F: F0, t: id === 'stock' ? arg : S.SEL, ui0: viewCopy() };
  FW = w;
  if (id === 'stock' && arg) history.replaceState(null, '', `#/stock/${arg}`);
  fwDraw();
}
/** charts are sized from the left column; a header, key strip or footer filled while drawing changes that room, so a
    second pass draws again when the first no longer fits */
export function fwDraw() {
  if (!FW) return; const { id, el } = FW, fk = winFocusKey(el); el._box = null; DRAW[id](el, FW.arg); const l = $('.fw-l', el) as HTMLElement, b = el._box;
  const moved = b && (() => { const cs = getComputedStyle(l); return Math.abs(l.clientHeight - parseFloat(cs.paddingTop) - parseFloat(cs.paddingBottom) - b[1]) > 1 || Math.abs(l.clientWidth - parseFloat(cs.paddingLeft) - parseFloat(cs.paddingRight) - b[0]) > 1 })();
  if (FW && (l.scrollHeight > l.clientHeight + 1 || moved)) DRAW[id](el, FW.arg);
  fwFitRows(el);
  if (fk && FW?.el === el && !el.contains(document.activeElement)) (el.querySelector(fk) as HTMLElement | null)?.focus({ preventScroll: true });
}
/* EXEC-TERMINAL-REFINE R24 (UI_TABLES_LAYOUT T2, the user 2026-12-10: whole rows): each table of a window shows whole rows
   only (shared/table-fit.ts fitList: its rows grow at most 1.5x, on the layout's grid, the box ending on its last whole row;
   the boxes took a flex share and cut their last row by 5-34 px). Again when a table's room changes (the split between the
   stock window's two tables, Enlarge table, a fold, the window resized) and when its rows do (a search, a group opened) */
const FIT = new WeakMap<HTMLElement, ResizeObserver>();
function fwFitRows(el: HTMLElement) {
  const boxes = $$('.fw-tw', el);
  boxes.forEach(sc => fitList(sc));
  if (typeof ResizeObserver === 'undefined') return;
  let ro = FIT.get(el);
  if (!ro) {
    let raf = 0; const seen = new WeakMap<Element, number>();
    ro = new ResizeObserver(es => {
      let moved = false;
      for (const e of es) { const h = e.contentRect.height; if (Math.abs((seen.get(e.target) ?? -1) - h) > 0.01) { seen.set(e.target, h); moved = true } }
      if (!moved) return;
      cancelAnimationFrame(raf); raf = requestAnimationFrame(() => { if (el.isConnected) $$('.fw-tw', el).forEach(sc => fitList(sc)) });
    });
    FIT.set(el, ro);
  }
  const obs = ro;
  obs.disconnect();
  boxes.forEach(sc => { const p = sc.parentElement; if (p) obs.observe(p) });
}
/** check C1207-H07: the control of the window that has the focus, as a selector that finds its twin in the window's next
    drawing (fwDraw rebuilds the window: after a period, an Investor or a stock picked there the focus fell to the page's
    body, so the keyboard lost its place), searched in the window only (the page has twins of its filter buttons) */
function winFocusKey(el: HTMLElement): string | null {
  const a = document.activeElement as HTMLElement | null;
  if (!a || a === el || !el.contains(a)) return null;
  if (a.id) return '#' + CSS.escape(a.id);
  const attrs = ['data-t', 'data-k', 'data-v', 'data-pk', 'data-pl', 'data-c', 'data-id', 'data-gid', 'data-lk', 'data-s'].filter(n => a.hasAttribute(n)).map(n => `[${n}="${CSS.escape(a.getAttribute(n) as string)}"]`).join('');
  const SCOPES = ['wper', 'fw-sq', 'fw-q', 'fw-k', 'fw-dtools', 'fw-r', 'fw-l', 'fw-f'];
  const host = a.closest(`[data-f],[data-tb],${SCOPES.map(c => '.' + c).join(',')}`) as HTMLElement | null;
  const scope = !host ? '' : host.dataset.f ? `[data-f="${CSS.escape(host.dataset.f)}"] ` : host.dataset.tb ? `[data-tb="${CSS.escape(host.dataset.tb)}"] ` : `.${SCOPES.find(c => host.classList.contains(c))} `;
  const cls = a.classList[0] ? '.' + CSS.escape(a.classList[0]) : '';
  return attrs || cls || scope ? `${scope}${a.tagName.toLowerCase()}${attrs || cls}` : null;
}
/** the search glyph: EDGE's line icon (the page's sprite, as the rail's and the pickers'; the user 2026-12-06: an icon of
    the rail's kind, not an emoji) */
const SRCH = '<svg class="ic ic-sm" aria-hidden="true"><use href="#i-search"/></svg>';
interface Col<T> { k: string; l: string; txt?: boolean; cls?: string; hc?: string; v(r: T): number | string; h(r: T): string; agg?(ps: M.Pos[], a: ReturnType<typeof M.groupAgg>): string; st?(r: T): string }
/** a sortable window table (rows need an _id); `group`: broker rows under group rows (groups.ts bgList) */
function fwTable<T extends { _id: string; _q?: string }>(id: string, cols: Col<T>[], rows: T[], o: { def?: { k: string; dir: number }; selId?: string; title?: string; sub?: string; search?: string | true; noun?: string; group?: boolean; last?: number; tools?: string; empty?: string } = {}) {
  const st = FWS[id] || (FWS[id] = { keys: [], base: [], q: '' }), noun = o.noun ?? 'stock';
  st.base = [o.def ? { k: o.def.k, dir: (o.def.dir < 0 ? -1 : 1) as 1 | -1 } : { k: cols[1].k, dir: -1 }];
  const byK = new Map(cols.map(x => [x.k, x])); st.keys = st.keys.filter(x => byK.has(x.k));
  const ks = keysOf(st.keys, st.base);
  const qv = (st.q || '').trim().toUpperCase(), hit = (r: T) => !qv || (r._q || '').toUpperCase().includes(qv);
  const rs = orderBy(rows, ks, (r, k) => (byK.get(k) as Col<T>).v(r));
  const note = noteHtml(st.keys, k => htmlText((byK.get(k) as Col<T>).l));
  const ph = o.search === true ? W.win.searchStock : o.search;
  const head = o.title ? `<div class="fw-dh"><div class="fw-dt"><b>${esc(o.title)}</b><span>${esc(o.sub || '')}</span>${note}</div>${o.search || o.tools ? `<div class="fw-dtools">${o.search ? `<label class="fw-q">${SRCH}<input type="search" placeholder="${esc(ph)}" aria-label="${esc(ph)}" value="${esc(st.q || '')}" data-noun="${noun}"></label>` : ''}${o.tools ?? ''}</div>` : ''}</div>` : '';
  const row = (r: T, gid?: string) => `<tr data-id="${esc(r._id)}"${gid ? ` data-gid="${gid}"` : ''} data-q="${esc((r._q || '').toUpperCase())}" tabindex="0" class="${o.selId === r._id ? 'on' : ''}${hit(r) ? '' : ' hid'}${gid ? ' fw-gm' : ''}"${gid && GCOL.has(gk(id, gid)) ? ' hidden' : ''}>${cols.map(x => `<td class="${x.cls || (x.txt ? 'l' : '')}"${x.st ? ` style="${x.st(r)}"` : ''}>${x.h(r)}</td>`).join('')}</tr>`;
  const body = !o.group ? rs.map(r => row(r)).join('') : bgList(rs as unknown as M.Pos[]).map(g => {
    const a = M.groupAgg(g.ps, o.last ?? NaN), op = !GCOL.has(gk(id, g.id)), vis = (g.ps as unknown as T[]).some(hit);
    return `<tr class="fw-gr${op ? ' op' : ''}" data-gid="${g.id}" data-gs="${id}" tabindex="0" title="${esc(W.trap.groupTip(op))}"${vis ? '' : ' hidden'}>${cols.map((x, i) => `<td class="${x.cls || (x.txt ? 'l' : '')}">${i === 0 ? `<i class="tw">▸</i>${bgPill(g)}<span class="gnum">${g.ps.length}</span>` : x.agg ? x.agg(g.ps, a) : ''}</td>`).join('')}</tr>` + (g.ps as unknown as T[]).map(r => row(r, g.id)).join('');
  }).join('');
  return head + `<div class="fw-tw"><table class="fw-tb" data-tb="${id}"><thead><tr>${cols.map(x => `<th class="${x.txt ? 'l' : ''}${ks.some(y => y.k === x.k) ? ' on' : ''}${x.hc ? ' ' + x.hc : ''}" data-k="${x.k}" tabindex="0" aria-sort="${ariaSort(ks, x.k)}" title="${esc(W.table.sortTip)}"${roomAttr(htmlText(x.l))}>${x.l}${markHtml(ks, x.k)}</th>`).join('')}</tr></thead><tbody>${body}${!rows.length && o.empty ? `<tr class="fw-em"><td class="l" colspan="${cols.length}">${esc(o.empty)}</td></tr>` : ''}${o.search ? `<tr class="fw-qn"${rs.some(hit) ? ' hidden' : ''}><td class="l" colspan="${cols.length}">${esc(W.win.noMatch(noun, st.q || ''))}</td></tr>` : ''}</tbody></table></div>`;
}
function fwWireTable(el: HTMLElement, id: string, o: { onRow?: (k: string) => void; onHover?: (k: string | null) => void } = {}) {
  const t = $(`table[data-tb="${id}"]`, el); if (!t) return;
  const qi = ((t.closest('.fw-tw') as HTMLElement).parentElement as HTMLElement).querySelector(':scope>.fw-dh .fw-q input') as HTMLInputElement | null;
  const box = t.closest('.fw-tw') as HTMLElement;
  // a table a little wider than its box (long amounts: DSSA's losses) closes its columns' gaps before it scrolls (ERRORS M1100)
  t.classList.remove('tight'); if (box.scrollWidth > box.clientWidth) t.classList.add('tight');
  if (qi) qi.oninput = () => { FWS[id].q = qi.value; fwFilterRows(t, qi.value, qi.dataset.noun || 'stock'); fitList(box) };
  // a group opened or closed shows or hides its rows: whole rows again (R24)
  t.addEventListener('click', e => { if ((e.target as Element).closest('tr.fw-gr')) requestAnimationFrame(() => { if (box.isConnected) fitList(box) }) });
  $$('th', t).forEach(th => { const go = () => { const s = FWS[id], k = th.dataset.k as string; s.keys = clickSort(s.keys, s.base, k, th.classList.contains('l')); fwDraw() }; th.onclick = go; th.onkeydown = e => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); go() } } });
  const clr = ((t.closest('.fw-tw') as HTMLElement).parentElement as HTMLElement).querySelector(':scope>.fw-dh [data-sclr]') as HTMLElement | null;
  if (clr) clr.onclick = e => { e.stopPropagation(); FWS[id].keys = []; fwDraw() };
  if ($('tr.fw-gr', t)) bgWire(t, 'tbody tr[data-id]', 'tbody tr.fw-gr', o.onRow);
  $$('tbody tr.fw-gr', t).forEach(tr => { if (o.onHover) { tr.onmouseenter = () => o.onHover?.('g:' + tr.dataset.gid); tr.onmouseleave = () => o.onHover?.(null) } tr.onkeydown = e => { if (e.key === 'Enter') { e.preventDefault(); tr.click() } } });
  $$('tbody tr[data-id]', t).forEach(tr => {
    if (o.onRow) tr.onclick = e => { if (e.ctrlKey || e.metaKey) return; o.onRow?.(tr.dataset.id as string) };
    tr.onkeydown = e => { if ((e.key === 'Enter' || e.key === ' ') && o.onRow) { e.preventDefault(); o.onRow(tr.dataset.id as string) } };
    if (o.onHover) { tr.onmouseenter = () => o.onHover?.(tr.dataset.id as string); tr.onmouseleave = () => o.onHover?.(null); tr.onfocus = () => o.onHover?.(tr.dataset.id as string); tr.onblur = () => o.onHover?.(null) }
  });
}
/** the window's title and subtitle; `lead`: markup before the title (a stock's logo) */
const fwHead = (_el: HTMLElement, t: string, s: string, lead = '') => { if (!FW) return; FW.win.setTitle(t, s); if (lead) ($('.xw-t', FW.el) as HTMLElement).insertAdjacentHTML('afterbegin', lead) };
/** Escape in the stock window with pinned rows: the pins go (the lots pane is the group's again, the user 2026-12-06), the
    window stays; false when nothing was pinned (Escape closes the window) */
export function fwUnpin(): boolean {
  const t = FW?.t ?? '';
  if (!FW || (FW.id !== 'stock' && FW.id !== 'trap') || !t || !pinsFor(t).size) return false;
  pinClear(t); pinSync(); return true;
}
/** Escape in a window, before it closes: the stock window's pins go (fwUnpin); false when there is nothing of these (the
    window closes) */
export function fwEscape(): boolean {
  if (!FW) return false;
  // EXEC-UI-CONSISTENCY 3A (C6): Escape clears a selection before it closes the window: the pinned rows, the picked layer
  if (FW.id === 'inv' && UI.INVSEL) { invPick(null); return true }
  return fwUnpin();
}
/* ---- the windows' strip (UD142, the user 2026-12-06: the expanded windows get the page's filters, "tidak bolak-balik ke
   halaman utama"): one component, the filters by key (filters.ts) around each window's own controls. Since decision A of
   2026-12-06 they are the window's own (SINK), and the note that they were the page's is gone ---- */
/** the strip of a window: `lead` (its stock), the filters `keys` in that order, `tail` (its own controls) */
function fwStrip(el: WinEl, keys: readonly FKey[], lead = '', tail = ''): HTMLElement {
  const k = $('.fw-k', el) as HTMLElement; k.classList.add('fw-tbar');
  k.innerHTML = `${lead}${filterHtml(keys, winF())}${tail}`;
  wireFilters(k, SINK); return k;
}
const stockLead = (t: string) => `<div class="g"><span class="plab">${W.stock.stockL}</span>${stockBox(t, S.u?.info.get(t)?.name ?? '')}</div>`;
/** a window's own list of broker-sides (the inventory's layers added, the working set): one button that opens the
    page's broker picker, centred (the user 2026-12-06: a chip per broker added "kalau nambahin 20 broker, maka panel akan
    messy", image 118; "disesuaikan dengan" the Broker filter's button, image 119) */
const lotsSub = (p: M.Pos) => `${p.side === 'D' ? W.bar.domestic : W.bar.foreign} · ${p.inv ? M.fKu(p.inv) + ' ' + W.win.lotsHeld : W.win.soldOut}`;
function wireList(k: HTMLElement, id: string, list: () => PickList, set: (v: string[]) => void) {
  const b = $(`.pkb[data-pl="${id}"]`, k); if (!b) return;
  b.addEventListener('click', e => { e.stopPropagation(); openPicker(b, (_k, v) => { set(v); fwDraw() }, { float: true, list: list() }) });
}
/** the cost and stock windows' one broker choice (decision A, the user 2026-12-06: "jadi satu spot aja, jadi user bisa
    menambah broker, search broker, dan remove all broker di satu spot"): a button beside the table's search, "All", a
    broker or two, "N brokers" or "None", opening the picker (Select all, Clear, Apply) */
function brokersHtml(): string {
  const k = WS.keys;
  return `<span class="fw-dtl">${W.ws.brokers}</span>${listBtn('ws', k ?? [], k === null ? W.ws.allShort : W.ws.none)}`;
}
function wireBrokers(root: HTMLElement, cands: () => M.Pos[]) {
  wireList(root, 'ws', () => { const c = cands(); return { items: c.map(p => brokerItem(p.key, lotsSub(p))), sel: WS.keys ?? c.map(p => p.key), title: W.ws.pickT, none: W.ws.pickNone, apply: n => (n === c.length ? W.ws.applyAll : W.ws.apply(n)) } },
    v => { WS.keys = v.length === cands().length ? null : v });
}
/** the inventory window's working-set control: Remove all brokers; with a working set, its brokers' button (the picker)
    and All brokers (back to every broker-side) */
function wsHtml(): string {
  if (WS.keys === null) return `<div class="g fw-ws"><button type="button" class="btn sm fw-wsx" title="${esc(W.ws.removeTip)}">${W.ws.remove}</button></div>`;
  return `<div class="g fw-ws"><span class="plab">${W.ws.label}</span>${listBtn('ws', WS.keys, W.ws.none)}<button type="button" class="btn sm fw-wsa" title="${esc(W.ws.allTip)}">${W.ws.all}</button></div>`;
}
function wireWs(k: HTMLElement, cands: () => M.Pos[]) {
  const wsBtn = () => $('.pkb[data-pl="ws"]', FW?.el) as HTMLElement | null;
  const x = $('.fw-wsx', k); if (x) x.addEventListener('click', e => { e.stopPropagation(); WS.keys = []; fwDraw(); wsBtn()?.focus() });
  const a = $('.fw-wsa', k); if (a) a.addEventListener('click', e => { e.stopPropagation(); WS.keys = null; fwDraw() });
  wireList(k, 'ws', () => ({ items: cands().map(p => brokerItem(p.key, lotsSub(p))), sel: WS.keys ?? [], title: W.ws.pickT, none: W.ws.pickNone, apply: W.ws.apply }), v => { WS.keys = v });
}
/** the broker-sides a window shows: its working set's (M.workingSet) */
const wsOf = (ps: M.Pos[]) => M.workingSet(ps, WS.keys);
/** none chosen: the chart's place says so (the table beside it keeps its head, where the broker choice is) */
const wsEmpty = (el: WinEl) => { el._lwc?.remove(); el._lwc = null; ($('.fw-l', el) as HTMLElement).innerHTML = `<div class="tc-empty fw-wse" role="status">${esc(W.ws.empty)}</div>` };
/** the window's subtitle words: the investor, and the brokers it shows */
const wsTxt = (F: M.Filters) => (WS.keys && !WS.keys.length ? filtTxt(F).split(' · ')[0] + ' · ' + W.ws.noneTxt : filtTxt({ ...F, brk: WS.keys ?? [] }));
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
/** UD188 (the user 2026-12-10: "kita klik plot di scatter plot ... di table dia akan langsung meng-highlight atau
    men-scroll langsung"): the row of `t` brought into its list's view, two rows under the header, when it is outside it */
function fwReveal(id: string, t: string) {
  if (!FW) return;
  const tr = $(t.startsWith('g:') ? `table[data-tb="${id}"] tbody tr.fw-gr[data-gid="${CSS.escape(t.slice(2))}"]` : `table[data-tb="${id}"] tbody tr[data-id="${CSS.escape(t)}"]`, FW.el) as HTMLElement | null; if (!tr || tr.hidden) return;
  const sc = tr.closest('.fw-tw') as HTMLElement | null; if (!sc) return;
  const head = ($('thead', sc) as HTMLElement | null)?.offsetHeight ?? 0, rr = tr.getBoundingClientRect(), sr = sc.getBoundingClientRect();
  if (rr.top >= sr.top + head - 0.5 && rr.bottom <= sr.top + sc.clientHeight + 0.5) return;
  // a long way jumps (a smooth scroll over thousands of pixels outlasts the glance at the chart), a short one glides
  const dy = rr.top - sr.top - head - 2 * rr.height;
  sc.scrollBy({ top: dy, behavior: Math.abs(dy) > 2 * sc.clientHeight ? 'auto' : 'smooth' });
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
    tables.forEach(tb => $$(`table[data-tb="${tb}"] tbody tr[data-id],table[data-tb="${tb}"] tbody tr.fw-gr`, el).forEach(tr => { const key = tr.dataset.id || 'g:' + tr.dataset.gid, on = P.has(key); tr.classList.toggle('on', on); if (on && scroll && key === k) fwReveal(tb, k) }));
  };
  el.dataset.pin = ''; el._pinSync = () => show(false);
  show(false);
  return (k: string, scroll: boolean) => { if (!k) return; pinToggle(t, k); pinSync(); show(scroll, k) };
}
const waitBody = (el: HTMLElement, d: Detail | null) => {
  ($('.fw-l', el) as HTMLElement).innerHTML = pending(d) ?? `<div class="tc-empty">${W.stock.noPos}</div>`; ($('.fw-r', el) as HTMLElement).innerHTML = '';
  const b = $('[data-retry-stock]', el); if (b) b.onclick = () => retry('stocks', FW?.t || (S.SEL as string));
};
/** a window's "How to read" note. Check C1207-H11: on a phone it took 110-140 px of the screen under every window (over
    the depth window's search, the inventory's buttons), so there it is one line that opens on a tap (closed at first; the
    choice kept while the page is open); wider, the note as before */
let READ_OPEN = false;
const readText = (alt: boolean, text: string) => {
  const head = esc(text.split('.')[0]), body = `${esc(text.slice(text.indexOf('.') + 1))}${alt ? esc(W.win.altbRead) : ''}`;
  return innerWidth < 760 ? `<details class="fw-rd"${READ_OPEN ? ' open' : ''}><summary>${head}</summary>${body}</details>` : `<b>${head}.</b>${body}`;
};
/** the footer of a window filled with its note (the phone's fold wired) */
function readFoot(el: HTMLElement, alt: boolean, text: string) {
  const f = $('.fw-f', el) as HTMLElement; f.hidden = false; f.innerHTML = readText(alt, text);
  const d = $('details', f) as HTMLDetailsElement | null; if (d) d.addEventListener('toggle', () => { READ_OPEN = d.open });
}

const DRAW: Record<string, (el: WinEl, arg: string) => void> = {
  // 1 · the cost window: every holder's cost line on the price, the broker-sides table
  trap(el) {
    // the window's own stock and filters (decision A); its row from the stock's own answer, not from the whole result
    const F = winF(), per = period(F), t = FW?.t ?? null, d = detail(t, F, per);
    // the user 2026-12-06: Stock · Period · Investor on the strip; the broker search and the one broker choice beside the
    // table's title (decision A: "jadi satu spot aja")
    const allPs = () => (d?.r?.positions ?? []);
    const k = fwStrip(el, ['per', 'typ'], t ? stockLead(t) : '');
    const sq = $('.fw-sq', k); if (sq && t) wireStockBox(sq, t, x => winStock(x));
    if (!t || d?.state !== 'ready' || !d.r) { fwHead(el, W.trap.title, ''); waitBody(el, d); return }
    const R = d.r as M.StockResult, r = R.row, ps = wsOf(R.positions), held = ps.filter(p => p.inv > 0), exited = ps.length - held.length;
    fwHead(el, W.win.trapT(r.t), W.win.trapS(r.name, perLabel(F), wsTxt(F)));
    const c = $('.fw-c', el) as HTMLElement; c.style.gridTemplateColumns = 'minmax(0,1fr) max-content';
    ($('.fw-r', el) as HTMLElement).innerHTML = fwTable('trap', posCols, ps.map(p => Object.assign({ _id: p.key, _q: `${p.key} ${BEH[p.beh]}` }, p)) as PosRow[], { def: { k: 'unreal', dir: 1 }, group: true, last: r.last, title: W.win.trapTable(r.t), sub: W.win.trapTableS(held.length, held.filter(p => p.st === 'uw').length, exited, perLabel(F)), search: W.win.searchBroker, noun: 'broker', tools: brokersHtml(), empty: W.ws.empty });
    wireBrokers($('.fw-r', el) as HTMLElement, allPs);
    { const fr = $('.fw-r', el) as HTMLElement, tw = $('.fw-tw', fr) as HTMLElement, tb = $('table', tw) as HTMLElement, dh = $('.fw-dh', fr) as HTMLElement | null, cs = getComputedStyle(fr); if (tb && innerWidth >= 760) c.style.gridTemplateColumns = `minmax(0,1fr) ${Math.ceil(Math.max(tb.scrollWidth + (tw.offsetWidth - tw.clientWidth), dh ? dh.scrollWidth : 0) + parseFloat(cs.paddingLeft) + parseFloat(cs.paddingRight) + 1)}px` }
    if (WS.keys && !ps.length) { wsEmpty(el); fwWireTable(el, 'trap'); return }
    const l = $('.fw-l', el) as HTMLElement; l.innerHTML = '<div></div>'; const [w, h] = fwBox(el);
    let pick: (k: string, s: boolean) => void = () => {}; el._lwc?.remove(); el._lwc = null;
    const host = l.firstChild as HTMLElement; if (!S.canCustom) host.dataset.rsOff = '1';
    const ch = lwChart(host, { t: r.t, prep: d.prep as M.StockPrep, s0: R.s0, W: R.W, positions: ps }, w, Math.max(200, h), { lots: false, onPick: kk => pick(kk, true) });
    el._lwc = ch;
    fwWireTable(el, 'trap', { onHover: kk => ch.hi(kk), onRow: kk => pick(kk, false) }); pick = fwBrokerSel(el, r.t, ch, ['trap']);
    readFoot(el, S.canCustom, W.win.trapRead);
  },
  // 2 · the inventory window (D-15: the card's hidden layers apply, the legend toggles them)
  inv(el) {
    const F = winF(), per = period(F), t = FW?.t ?? null, d = detail(t, F, per);
    // the user 2026-12-06: Stock · Period · Investor on the strip; Add to the layers and Remove all brokers beside the
    // holders' title; the ten largest holders are the layers
    const allPs = () => (d?.r?.positions ?? []);
    const R0 = d?.state === 'ready' ? d.r as M.StockResult : null, prep0 = d?.prep as M.StockPrep | undefined, corr = R0 && prep0 ? corrOf(R0, prep0) : () => NaN;
    const k = fwStrip(el, ['per', 'typ'], t ? stockLead(t) : '');
    const sq = $('.fw-sq', k); if (sq && t) wireStockBox(sq, t, x => winStock(x));
    if (!t || d?.state !== 'ready' || !d.r) { fwHead(el, W.inv.titleNone, ''); waitBody(el, d); return }
    const R = d.r as M.StockResult, r = R.row, ps = wsOf(R.positions);
    fwHead(el, W.win.invT(r.t), W.win.invS(perLabel(F), wsTxt(F)));
    // the layers: the ten largest holders and the brokers added; a working set: each of its sides
    const split = { ...invSplit(ps, WS.keys ? { n: Infinity, corr } : { n: INV_CARD_N, add: UI.INVADD, corr }), gone: M.invGone(ps) };
    // the holders, with their Corr. (UD142 definition A, its number only); a row selects its layer
    type HR = M.Pos & { _id: string; _q: string };
    const tot = split.tot || 1, li = new Map(split.top.map((p, q) => [p.key, q]));
    const hcols: Col<HR>[] = [
      { k: 'key', l: W.inv.heads.key, txt: true, v: p => p.key, h: p => `<span class="fw-hk"><i class="sq2" style="background:${li.has(p.key) ? serOf(li.get(p.key) as number) : 'var(--bp-dim)'}"></i>${bkTag(p)}</span>` },
      { k: 'corr', l: `<span title="${esc(W.inv.corrTip)}">${W.inv.heads.corr}</span>`, v: p => { const v = corr(p); return M.fin(v) ? v : -9 }, h: p => corrCell(corr(p)) },
      { k: 'inv', l: W.inv.heads.invS, v: p => p.inv, h: p => M.fKu(p.inv) },
      { k: 'share', l: W.inv.heads.share, v: p => p.inv, h: p => M.fPct(p.inv / tot, 1, false) },
      { k: 'avg', l: W.inv.heads.avgS, v: p => p.avg, h: p => M.fPx(p.avg) },
      { k: 'dist', l: W.inv.heads.distS, v: p => (M.fin(p.pct) ? p.pct : 0), h: p => `<span class="${M.cls(p.pct)}">${M.fPct(p.pct, 1)}</span>` }];
    // one line beside or under the title: the button says what it does until a broker is added ("Layers + XJ-D")
    const tools = (WS.keys === null ? listBtn('inv', UI.INVADD, W.win.layerAdd, W.win.layerPre) : '') + wsHtml();
    // the list as wide as its columns (at most half the window, no room left blank in it); the chart takes the rest
    const c = $('.fw-c', el) as HTMLElement, fr = $('.fw-r', el) as HTMLElement;
    c.classList.remove('fw-wide'); c.style.gridTemplateColumns = '';
    fr.innerHTML = fwTable('invH', hcols, split.hold.map(p => Object.assign({ _id: p.key, _q: p.key }, p)) as HR[], { def: { k: 'inv', dir: -1 }, title: W.win.holders, sub: W.inv.foot(split.hold.length, M.fKu(split.tot)), selId: UI.INVSEL ?? undefined, noun: 'broker', tools, empty: W.ws.empty });
    wireList(fr, 'inv', () => ({ items: allPs().filter(p => p.inv > 0).sort((a, b) => b.inv - a.inv).map(p => brokerItem(p.key, lotsSub(p))), sel: UI.INVADD, title: W.win.layerPickT, none: W.win.layerPickNone, apply: W.win.layerApply }), v => { UI.INVADD = v });
    wireWs(fr, allPs);
    if (innerWidth >= 760) {
      // the list as wide as its columns only (the user 2026-12-06: the head's buttons widened it and left a gap in the
      // Broker column); the head's buttons go under the title when they do not fit beside it
      // measured at its own width (max-content), not stretched to a column the head has widened
      const tw = $('.fw-tw', fr) as HTMLElement, tb = $('table', tw) as HTMLElement, cs = getComputedStyle(fr);
      tb.style.width = 'max-content'; const own = tb.offsetWidth, nat = $$('thead th', tb).map(th => th.offsetWidth); tb.style.width = '';
      // and wide enough for its title and its buttons on one row (the user 2026-12-06: "dibuat saja 1 row jadi filternya di
      // sebelah Title/Subtitle ... tablenya harus dilebarin")
      const dh = $('.fw-dh', fr) as HTMLElement, dt = $('.fw-dt', dh) as HTMLElement, tl = $('.fw-dtools', dh) as HTMLElement | null;
      dt.style.flex = 'none'; const head = dt.offsetWidth + (tl ? tl.scrollWidth + 12 : 0) + 2; dt.style.flex = '';
      const want = Math.ceil(Math.max(own + (tw.offsetWidth - tw.clientWidth), head) + parseFloat(cs.paddingLeft) + parseFloat(cs.paddingRight) + 1);
      c.style.gridTemplateColumns = `minmax(0,1fr) ${Math.min(want, Math.round(c.clientWidth * 0.5))}px`;
      // the room the head added is shared between the columns, so no column holds a gap of its own (the user 2026-12-06:
      // "jarak antar kolomnya kan bisa dibuat sejajar satu sama lainnya")
      const extra = Math.max(0, tw.clientWidth - own) / nat.length;
      if (extra > 0) { tb.style.tableLayout = 'fixed'; tb.insertAdjacentHTML('afterbegin', `<colgroup>${nat.map(w => `<col style="width:${(w + extra).toFixed(1)}px">`).join('')}</colgroup>`) }
    }
    if (WS.keys && !ps.length) { wsEmpty(el); return }
    const [w, h] = fwBox(el), l = $('.fw-l', el) as HTMLElement;
    // the legend above the chart (decision 10); a toggle draws the chart alone
    let ch = 0;
    const chart = () => invChart($('.icv', l) as HTMLElement, { r: R, prep: d.prep as M.StockPrep, w, h: ch, id: 'fwinv', hide: UI.INVHIDE, split });
    fwFit(el, h, hh => { l.innerHTML = `<div class="ilg" style="padding-left:${INV_L}px">${invLegend(split.top, [...split.rest, ...split.gone], UI.INVHIDE)}</div><div class="cv icv" style="width:${w}px"></div>`; ch = hh - Math.ceil(($('.ilg', l) as HTMLElement).getBoundingClientRect().height) - 6; return chart() });
    wireInvLegend(l, chart);
    fwWireTable(el, 'invH', { onRow: kk => invPick(kk) });
    if (UI.INVSEL) fwReveal('invH', UI.INVSEL);
    readFoot(el, false, W.win.invRead);
  },
  // 3 · depth (or gain) vs size: the scatter with its quadrant plates, the stocks table with a search
  depth(el) {
    // check C1207-H04: while a new period is read the list and the scatter keep the figures shown, marked pending
    const F = winF(), res = resultShown('fw:depth', F), uw = res.mode === 'uw', pl = res.stale ? res.label ?? perLabel(F) : perLabel(F);
    fwHead(el, W.win.depthT(uw), `${uw ? W.scatter.uwSub : W.scatter.pfSub} · ${pl} · ${filtTxt(F)}`);
    ($('.fw-c', el) as HTMLElement).classList.toggle('pend', !!res.stale);
    // the user 2026-12-06 (revision): the window as before the strip (Top 30/100/All, UD130), with Period · Investor ·
    // Broker · Universe (Show, Behaviour, Accumulation and the ticker search dropped)
    const k = fwStrip(el, ['per', 'typ'], '', `<div class="g">${topSeg(uw)}</div>`);
    wireTop(k);
    // the list first, as wide as its columns (at most about half the window); the scatter takes every pixel left (the
    // user 2026-12-06: "full in saja agar scatterplot bs luas")
    type DR = M.Row & { _id: string; _q: string };
    const rows: DR[] = res.rows.filter(x => x.n > 0).map(x => Object.assign({ _id: x.t, _q: `${x.t} ${x.name} ${x.sector}` }, x)), rk = new Map(rows.slice().sort((a, b) => (uw ? a.val - b.val : b.val - a.val)).map((x, i) => [x.t, i + 1]));
    const cols: Col<DR>[] = [{ k: 'rk', l: W.win.cols.rank, v: x => rk.get(x.t) as number, h: x => String(rk.get(x.t)) }, { k: 't', l: W.win.cols.t, txt: true, cls: 'l tn', v: x => x.t, h: x => `<div class="stk">${logo(x.t, 20)}<div><b>${esc(x.t)}</b>${basisTag(x.t, res.per)}<span title="${esc(x.name)}">${esc(x.name)}</span></div></div>` },
      { k: 'sector', l: W.win.cols.sector, txt: true, v: x => x.sector, h: x => esc(x.sector) }, { k: 'dpt', l: uw ? W.win.cols.depth : W.win.cols.gain, v: x => x.dpt, h: x => `<span class="${M.cls(x.dpt)}">${M.fPct(x.dpt, 1)}</span>` },
      { k: 'val', l: uw ? W.win.cols.loss : W.win.cols.gain, v: x => x.val, h: x => `<span class="${M.cls(x.val)}">${M.fRp(x.val)}</span>` }, { k: 'n', l: uw ? W.win.cols.uw : W.win.cols.pf, v: x => x.n / (x.held || 1), h: x => esc(W.table.of(x.n, x.held)) }];
    const fr = $('.fw-r', el) as HTMLElement, c = $('.fw-c', el) as HTMLElement;
    fr.innerHTML = fwTable('depth', cols, rows, { def: { k: 'val', dir: uw ? 1 : -1 }, selId: FW?.t ?? undefined, title: W.win.depthTable(uw), sub: res.stale ? W.table.stale(rows.length, pl, perLabel(F)) : W.win.depthTableS(rows.length, uw, pl), search: true, tools: filterHtml(['brk', 'uni'], F) });
    wireFilters(fr, SINK);
    fwWireTable(el, 'depth', { onRow: t => winStock(t) });
    c.style.gridTemplateColumns = '';
    if (innerWidth >= 760) {
      // as wide as its columns, or its title with Broker, Universe and the search on one row (at most half the window)
      const tw = $('.fw-tw', fr) as HTMLElement, tb = $('table', tw) as HTMLElement, cs = getComputedStyle(fr);
      const dh = $('.fw-dh', fr) as HTMLElement, dt = $('.fw-dt', dh) as HTMLElement, tl = $('.fw-dtools', dh) as HTMLElement | null;
      dt.style.flex = 'none'; const head = dt.offsetWidth + (tl ? tl.scrollWidth + 12 : 0) + 2; dt.style.flex = '';
      const want = Math.ceil(Math.max(tb.scrollWidth + (tw.offsetWidth - tw.clientWidth), head) + parseFloat(cs.paddingLeft) + parseFloat(cs.paddingRight) + 1);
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
      if (sub) sub.textContent = inView ? W.win.depthTableIn(inView.size, rows.length, uw, pl) : res.stale ? W.table.stale(rows.length, pl, perLabel(F)) : W.win.depthTableS(rows.length, uw, pl);
    };
    drawScatter($('#scW', el) as HTMLElement, res.rows, res.mode, $('#scWn', el) as HTMLElement, { quads: 'out', onView, sel: () => FW?.t ?? null, pick: t => { winStock(t); fwReveal('depth', t) }, faint: true, cross: true });
    readFoot(el, false, W.win.depthRead);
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
    // the user 2026-12-06 (revision, then decision A and A): Stock, its period, Investor and Universe on the strip, the
    // window's own (the page unchanged); the broker search and the one broker choice beside the Broker P&L table's title
    k.innerHTML = `<div class="g"><span class="plab">${W.stock.stockL}</span>${stockBox(t, info?.name ?? '')}</div><div class="g" title="${esc(W.stock.periodTip)}"><span class="plab">${W.stock.periodL}</span><div class="seg sm wper" role="group" aria-label="${W.stock.periodL}">${segs}</div>${rg && d?.prep ? `<span class="fw-pv">${M.fDY(dates[rg.s0])} – ${M.fDY(dates[rg.E - 1])}<i>${esc(W.stock.sessions(rg.W))}</i></span>` : ''}</div>${d?.bundle?.site === 'live' ? `<span class="fw-tbn">${W.stock.liveCut}</span>` : ''}${basisText(t, per) ? `<span class="fw-tbn bsn" role="note">${esc(W.basis.win(basisText(t, per)))}</span>` : ''}`
      + `<div class="fw-tf">${filterHtml(['typ', 'uni'], F)}</div>`;
    wireStockBox($('.fw-sq', k) as HTMLElement, t, x => winStock(x));
    wireFilters(k, SINK);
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
    if (WS.keys && !ps.length) {
      ($('.fw-r', el) as HTMLElement).innerHTML = `<div class="fw-rs">${fwTable('stockL', posCols, [] as PosRow[], { title: W.stock.pnl(t), search: W.win.searchBroker, noun: 'broker', tools: brokersHtml(), empty: W.ws.empty })}</div>`;
      wireBrokers($('.fw-r', el) as HTMLElement, () => R.positions); fwWireTable(el, 'stockL'); wsEmpty(el); return
    }
    if (!ps.length) { ($('.fw-l', el) as HTMLElement).innerHTML = `<div class="tc-empty">${W.stock.noPos}</div>`; ($('.fw-r', el) as HTMLElement).innerHTML = ''; return }
    /* UD164 (the user 2026-12-08: "Brokers × last 10 sessions --> lebih baik ini menampilakn jumlah lot yang di transaksikan";
       ERRORS M623): a cell is the broker-side's net lots traded that session (its daily series, the card's "Net traded"),
       not the change in lots held, which stays silent on a sale of lots bought before the period start (BB-F, 30 Oct:
       -461K traded, 0 held). The rows: every broker-side that held lots in the period or traded in these sessions */
    const SS = new Map(prep.sides.map(q => [q.key, q])), m = Math.min(10, Wn - 1), last10 = Array.from({ length: m }, (_, j) => Wn - m + j);
    const dl = (p: M.Pos, i: number) => SS.get(p.key)?.net[R.s0 + i] ?? 0;
    const hold = ps.filter(p => (p.invS && Math.max(...p.invS) > 0) || last10.some(i => dl(p, i) !== 0)).sort((a, b) => b.inv - a.inv), mx = Math.max(1, ...hold.flatMap(p => last10.map(i => Math.abs(dl(p, i)))));
    const mcols: Col<PosRow>[] = [{ k: 'key', l: W.pos.key, txt: true, v: p => p.key, h: p => bkTag(p) }, { k: 'inv', l: W.pos.inv, agg: (_ps, a) => `<b>${M.fKu(a.inv)}</b>`, v: p => p.inv, h: p => (p.inv ? M.fKu(p.inv) : '<span class="zero">0</span>') },
      ...last10.map((i, j) => ({ k: 'm' + j, l: String(new Date(prep.dates[R.s0 + i] + 'T00:00:00Z').getUTCDate()), agg: (ps: M.Pos[]) => { const x = ps.reduce((s, p) => s + dl(p, i), 0); return x ? `<b class="${M.cls(x)}">${M.fKu(x)}</b>` : '<span class="zero">·</span>' }, v: (p: PosRow) => dl(p, i), h: (p: PosRow) => { const x = dl(p, i); return x ? M.fKu(x) : '<span class="zero">·</span>' }, st: (p: PosRow) => heat(dl(p, i), mx), cls: 'fw-dc', hc: 'fw-dc' }))];
    ($('.fw-r', el) as HTMLElement).innerHTML = `<div class="fw-rs">${fwTable('stockL', posCols, ps.map(p => Object.assign({ _id: p.key, _q: `${p.key} ${BEH[p.beh]}` }, p)) as PosRow[], { def: { k: 'avg', dir: -1 }, title: W.stock.pnl(t), search: W.win.searchBroker, noun: 'broker', group: true, last: r.last, tools: brokersHtml() })}</div>
      <div class="fw-split" role="separator" aria-orientation="horizontal" aria-label="${W.stock.split}" tabindex="0" title="${W.stock.splitTip}"></div><div class="fw-rs fw-mx">${fwTable('stockM', mcols, hold.map(p => Object.assign({ _id: p.key, _q: `${p.key} ${BEH[p.beh]}` }, p)) as PosRow[], { def: { k: 'inv', dir: -1 }, search: W.win.searchBroker, noun: 'broker', group: true, last: r.last, title: W.stock.mx, sub: W.stock.mxS(M.fD(prep.dates[R.s0 + last10[0]]), M.fD(prep.dates[R.s0 + last10[last10.length - 1]]), hold.length) })}</div>`;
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
    wireBrokers($('.fw-r', el) as HTMLElement, () => R.positions);
    stockMxWire(el);
    splitters(el, c);
  },
};
/** a window's period: its own (decision A, the user 2026-12-06: the page is not changed by a window). EXEC-REFINE-17DEC RF3
    (UD400 "1B"): a period picked with Alt+B (`keep`) leaves the window's charts where the reader had them (lw.ts lwCarry) */
function setWinPeriod(per: string, cus: { from: string; to: string } | null, keep = false) {
  if (!FW) return;
  if (keep) { const el = FW.el; lwCarry(h => el.contains(h)) }
  for (const k in LWZ) if (!k.endsWith(':s')) delete LWZ[k];
  FW.F = { ...FW.F, per, cus: per === 'CUS' ? cus : null }; UI.INVSEL = null; fwDraw();
}
/** a window's Custom period from Alt+B over its chart (the window's own) */
export function winCustom(a: string, b: string) {
  if (!FW) return; const d = detail(FW.t, winF(), period(winF())), dates = d?.prep?.dates ?? S.meta?.sessions ?? [];
  const s = M.snapCustom(dates, a, b); if (s) setWinPeriod('CUS', s, true);
}
/** brokers x the last 10 sessions <-> the chart (2G): a date header or a cell marks that session; a cell's card says what
    the broker did that day; a cell click picks that day as its bar does */
function stockMxWire(el: WinEl) {
  const S0 = el._stock; if (!S0) return; const { ch, R, prep, last10 } = S0 as { ch: Lw; R: M.StockResult; prep: M.StockPrep; last10: number[] };
  const PK = new Map(prep.sides.map(q => [q.key, q])), t = $('table[data-tb="stockM"]', el) as HTMLTableElement | null; if (!t) return;
  let tip = $('.mxc', el); if (!tip) { tip = document.createElement('div'); tip.className = 'ctip mxc'; tip.hidden = true; el.appendChild(tip) }
  const tp = tip as HTMLElement, pos = (k: string) => R.positions.find(p => p.key === k);
  const colOf = (td: HTMLTableCellElement) => { const th = $$('thead th', t)[td.cellIndex] as HTMLElement | undefined; return th && /^m\d+$/.test(th.dataset.k as string) ? +(th.dataset.k as string).slice(1) : -1 };
  const colMark = (j: number) => { $$('.mx-col', t).forEach(x => x.classList.remove('mx-col')); if (j < 0) return; const th = $(`thead th[data-k="m${j}"]`, t) as HTMLTableCellElement | null; if (!th) return; th.classList.add('mx-col'); $$('tbody tr', t).forEach(tr => { const td = tr.children[th.cellIndex]; if (td) td.classList.add('mx-col') }) };
  const card = (td: HTMLElement, k: string, i: number) => {
    const p = pos(k), q = PK.get(k); if (!p) return; const d = R.s0 + i, dlt = (p.invS as Float64Array)[i] - (p.invS as Float64Array)[i - 1], nt = q ? q.net[d] : 0, px = q ? q.px[d] : 0, b = td.getBoundingClientRect(), eb = el.getBoundingClientRect();
    tp.innerHTML = `<span class="d">${bkTag(p)} · ${M.fD(prep.dates[d])}</span><div class="r"><span>${W.mx.change}</span><b class="${M.cls(dlt)}">${dlt ? M.fK(dlt) : '0'}</b></div><div class="r"><span>${W.mx.held}</span><b>${M.fKu((p.invS as Float64Array)[i])}</b></div><div class="r"><span>${W.mx.traded}</span><b class="${M.cls(nt)}">${nt ? M.fK(nt) + ' @ ' + M.fPx(px) : W.mx.none}</b></div><div class="r"><span>${W.mx.close}</span><b>${M.fPx(prep.close[d])}</b></div>`;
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
    column (drag, arrows, double-click 695 px); each table collapses to its title, and its "Enlarge table" gives it the whole
    right panel (EXEC-TERMINAL-REFINE R16, the user 2026-12-15: "tambahkan fitur untuk enlarge table on both of these table",
    "refer saja ke sub panel di sector analysis"): the other table folds to its title, the chart at the left stays; the button
    then reads "Show both" and gives both their places back. It is the folds' state (kept as they are kept) */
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
  const secs = [a, b], ks = ['L', 'M'], solo = (i: number) => !FWSEC[ks[i]] && FWSEC[ks[1 - i]];
  const apply = () => { const any = FWSEC.L || FWSEC.M; secs.forEach((x, i) => { const cc = FWSEC[ks[i]], bt = $('.fw-cx', x) as HTMLElement | null, bg = $('.fw-big', x) as HTMLElement | null;
    if (bt) { x.classList.toggle('cx', cc); bt.setAttribute('aria-expanded', String(!cc)); bt.title = cc ? W.stock.expandT : W.stock.collapse; bt.setAttribute('aria-label', bt.title) }
    if (bg) { bg.classList.toggle('on2', solo(i)); bg.setAttribute('aria-pressed', String(solo(i))) } }); sp.hidden = any; if (any) secs.forEach((x, i) => (x.style.flex = FWSEC[ks[i]] ? '0 0 auto' : '1 1 0')); else set(FWSPLIT) };
  secs.forEach((x, i) => { const tt = $('.fw-dt b', x); if (!tt) return; const bt = document.createElement('button'); bt.type = 'button'; bt.className = 'fw-cx'; bt.innerHTML = '<i>▾</i>'; tt.prepend(bt); bt.onclick = e => { e.stopPropagation(); FWSEC[ks[i]] = !FWSEC[ks[i]]; apply() } });
  secs.forEach((x, i) => { const tl = $('.fw-dtools', x); if (!tl) return; const bg = document.createElement('button'); bg.type = 'button'; bg.className = 'btn sm fw-big'; bg.id = 'fw-big-' + ks[i];
    // both words in the button, one shown: it keeps the width of the longer, so a press moves nothing beside it
    bg.innerHTML = `<span class="w1">${W.stock.enlarge}</span><span class="w2">${W.stock.both}</span>`; tl.appendChild(bg);
    bg.onclick = e => { e.stopPropagation(); if (solo(i)) FWSEC.L = FWSEC.M = false; else { FWSEC[ks[i]] = false; FWSEC[ks[1 - i]] = true } apply() } });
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
