/* EXEC-LEADERBOARD: the page (the prototype's head, tabs, filter bar and card grids, AUDIT.md 1.1-1.3) on the published
   files. No rail and no theme button of its own (the shell's); no date picker (decision 12: the date is the newest data,
   the header names both dates, decision 1); "Open in Terminal" opens the Terminal on the selected stock (decision 2).
   Drawing (PAGE_PERFORMANCE rule 3): new data or a filter redraws the cards of the tab; a selection only marks the rows,
   tiles, cells and dots that show the stock (select); a resize redraws the charts once it settles (D-12). A redraw keeps
   the keyboard focus on the control that had it: the filter bar, a card's controls and its body (check C1207-D05). */
import { S, W0, baseGroup, hooks, type Tab } from './state.ts';
import * as C from './ctx.ts';
import * as P from './panels.ts';
import { drawBody } from './cards.ts';
import { closeWin, ctlSeg, custHtml, drawWin, openWin, WS } from './windows.ts';
import { brokersPicker, closePicker, uniLabel, universePicker } from './dialogs.ts';
import { scattersSelect } from './charts.ts';
import { tablesSelect } from './table.ts';
import { keepFocus } from './focus.ts';
import { source, type Source } from './data.ts';
import { esc, dDay } from './fmt.ts';
import { clearViews } from '../../shared/chart-zoom.ts';
import { snapRange } from './model.ts';
import { W } from './words.ts';
import type { Cls, Inv } from './types.ts';

const $ = <T extends Element = HTMLElement>(s: string, r: ParentNode = document) => r.querySelector(s) as T | null;
const $$ = <T extends Element = HTMLElement>(s: string, r: ParentNode = document) => [...r.querySelectorAll(s)] as T[];
const ICON: Record<Tab, string> = { flow: 'i-flow', who: 'i-people', blk: 'i-grid' };
const EXPAND = '<svg class="ic ic-sm" aria-hidden="true"><use href="#i-expand"/></svg>';
export interface Nav { (route: string, ticker?: string): void }
export const navLive: Nav = (route, ticker) => {
  if (ticker) try { localStorage.setItem('ml.symbol', ticker) } catch { /* storage off: the Terminal opens on its own symbol */ }
  try { parent.postMessage({ type: 'edge-nav', route }, location.origin) } catch { /* not framed */ }
};

export function start(view: HTMLElement, src: Source = source(), nav: Nav = navLive) {
  S.src = src;
  let raf = 0;
  hooks.redraw = () => { if (raf) return; raf = requestAnimationFrame(() => { raf = 0; fill(); if (S.win) drawWin() }) };
  hooks.select = select;

  /* ---------------- the frame ---------------- */
  function pills() {
    const b = C.okOf(S.base); if (!b) return '';
    const lag = b.ihsg.dates.filter(d => d > b.brokerDate && d <= b.pricesThrough).length;
    return `<span class="pill pos" title="${esc(W.pills.pricesTip)}"><span class="dot"></span>${esc(W.pills.prices(b.pricesThrough))}</span><span class="pill warn" title="${esc(W.pills.brokerTip)}"><span class="dot"></span>${esc(W.pills.broker(b.brokerDate))}</span>${lag ? `<span class="pill" title="${esc(W.pills.lagTip)}">${esc(W.pills.lag(lag))}</span>` : ''}`;
  }
  function frame() {
    view.innerHTML = `<header class="head"><div><h1>${esc(W.title)}</h1><p>${esc(W.purpose)}</p></div><div class="actions"><span class="pills" role="status" aria-live="polite">${pills()}</span><button type="button" class="btn primary" id="openT"><svg class="ic ic-sm" aria-hidden="true"><use href="#i-terminal"/></svg>${esc(W.openTerminal)}</button></div></header>
      <div class="tabs" role="tablist" aria-label="${esc(W.title)}">${(['flow', 'who', 'blk'] as Tab[]).map(t => `<button type="button" role="tab" id="tab-${t}" aria-controls="tp" aria-selected="${t === S.tab}" tabindex="${t === S.tab ? 0 : -1}"${t === S.tab ? ' class="on"' : ''} data-tab="${t}"><svg class="ic ic-sm" aria-hidden="true"><use href="#${ICON[t]}"/></svg>${esc(W.tabs[t])}</button>`).join('')}</div>
      <div class="card tb" role="toolbar" aria-label="${esc(W.bar.filters)}"></div>
      <div id="tp" role="tabpanel" aria-labelledby="tab-${S.tab}"></div>`;
    markOpen();
  }
  function markOpen() { const b = $('#openT', view) as HTMLButtonElement | null; if (!b) return; b.disabled = !S.sel; b.title = W.openTerminalTip(S.sel) }
  /* ---------------- the filter bar ---------------- */
  const seg = (key: string, label: string, opts: [string, string][], on: string, dis: (v: string) => string = () => '') =>
    `<span class="g"><span class="plab">${esc(label)}</span><div class="seg sm" role="group" aria-label="${esc(label)}" data-f="${key}">${opts.map(([v, t]) => { const d = dis(v); return `<button type="button" data-v="${v}" class="${v === on ? 'on' : ''}" aria-pressed="${v === on}"${d ? ` disabled title="${esc(d)}"` : ''}>${esc(t)}</button>` }).join('')}</div></span>`;
  function bar() {
    const tb = $('.tb', view) as HTMLElement;
    // C1207-D05: a press redraws the bar; the focus stays on the pressed button (or its group's pressed one)
    keepFocus(tb, () => barBody(tb), () => (tb.querySelector('.seg button[aria-pressed="true"]:not([disabled])') as HTMLElement | null));
  }
  function barBody(tb: HTMLElement) {
    const b = C.okOf(S.base);
    if (!b) { tb.innerHTML = ''; return }
    const n5 = b.stocks.filter(s => (s.size ?? 0) > 5e8).length, n50 = b.stocks.filter(s => (s.size ?? 0) > 5e9).length;
    const gate = `<span class="g"><span class="plab">${esc(W.bar.liquidity)}</span><div class="seg sm" role="group" aria-label="${esc(W.bar.liquidity)}" data-f="gate">${[[5e8, n5], [5e9, n50]].map(([v, n]) => `<button type="button" data-v="${v}" class="${v === S.gate ? 'on' : ''}" aria-pressed="${v === S.gate}" title="${esc(W.bar.gateTip(n, b.stocks.length))}">${esc(W.bar.gate[v])}</button>`).join('')}</div></span>`;
    const uni = `<span class="g"><span class="plab">${esc(W.bar.universe)}</span><button type="button" class="btn sm dd" id="unib" aria-haspopup="dialog">${esc(uniLabel())}<svg class="ic ic-sm" aria-hidden="true"><use href="#i-down"/></svg></button></span>`;
    const clsOpts: [string, string][] = (['all', 'inst', 'ret', 'mixed', 'niche'] as Cls[]).map(c => [c, W.bar.clsNames[c]]);
    const noCls = !b.brokers ? W.bar.clsWait : '';
    if (S.tab === 'blk') {
      const k = S.blk;
      tb.innerHTML = seg('board', W.bar.board, [['all', W.bar.boards.all], ['nego', W.bar.boards.nego], ['cash', W.bar.boards.cash]], k.board) + seg('floor', W.bar.floor, [['0', W.bar.floors[0]], ['1000000000', W.bar.floors[1e9]], ['10000000000', W.bar.floors[1e10]]], String(k.floor))
        + seg('bbrk', W.bar.brokers, [['all', W.bar.all], ['sel', k.brk === 'sel' ? W.bar.chosenN(k.sel.length) : W.bar.chosen]], k.brk, () => noCls) + seg('bcls', W.bar.cls, clsOpts, k.cls, v => (v !== 'all' ? noCls : '')) + gate + uni;
    } else {
      const w = S.who;
      tb.innerHTML = seg('inv', W.bar.investor, [['all', W.bar.all], ['F', W.bar.foreign], ['D', W.bar.domestic]], w.inv, v => (v === 'all' && w.brk === 'all' && w.cls === 'all' ? W.bar.allOffTip : ''))
        + seg('brk', W.bar.brokers, [['all', W.bar.all], ['sel', w.brk === 'sel' ? W.bar.chosenN(w.sel.length) : W.bar.chosen]], w.brk, () => noCls) + seg('cls', W.bar.cls, clsOpts, w.cls, v => (v !== 'all' ? noCls : '')) + gate + uni;
    }
  }
  /* ---------------- the cards ---------------- */
  const cardHtml = (id: string) => `<section class="card lbcard" id="card-${id}" data-p="${id}" aria-labelledby="h-${id}"><div class="card-h"><div class="ttl"><h3 id="h-${id}"><span class="tt"></span><button type="button" class="iconbtn sm fwx" data-x="${id}" aria-label="${esc(W.expand)}" title="${esc(W.expand)}">${EXPAND}</button></h3><span class="ttl-s"></span><span class="fnf"></span></div><div class="ctls"></div></div><div class="card-b" data-body></div><div class="card-f"></div></section>`;
  function grid() {
    const tp = $('#tp', view) as HTMLElement;
    tp.setAttribute('aria-labelledby', `tab-${S.tab}`);
    const ids = P.ORDER[S.tab];
    tp.innerHTML = S.tab === 'who' ? `<div class="g-who"><div class="lb-g g2">${ids.map(cardHtml).join('')}</div><div class="whoR">${P.SIDE_TABLES.map(cardHtml).join('')}</div></div>` : `<div class="lb-g g3">${ids.map(cardHtml).join('')}</div>`;
  }
  function fillCard(id: string) {
    const el = $(`#card-${id}`, view); if (!el) return;
    const p = P.PANELS[id];
    ($('.tt', el) as HTMLElement).textContent = p.title();
    if (!P.SIDE_TABLES.includes(id)) ($('.ttl-s', el) as HTMLElement).textContent = p.sub();
    ($('.fnf', el) as HTMLElement).textContent = (p.notes?.() ?? []).join(' · ');
    const ctl = $('.ctls', el) as HTMLElement, fx = () => $('.fwx', el);
    // the focus stays on the control that had it: a window button, a view button, a Custom date (C1207-D05's mechanism)
    keepFocus(ctl, () => { ctl.innerHTML = `${p.views ? `<div class="seg sm" role="group" aria-label="View" data-view="${id}">${p.views.map(([v, t]) => `<button type="button" data-v="${v}" class="${(S.view[id] ?? 'tm') === v ? 'on' : ''}" aria-pressed="${(S.view[id] ?? 'tm') === v}">${esc(t)}</button>`).join('')}</div>` : ''}${p.ctl ? ctlSeg(id) : ''}` }, fx);
    ($('.card-f', el) as HTMLElement).textContent = p.foot();
    const body = $('[data-body]', el) as HTMLElement;
    keepFocus(body, () => drawBody(id, body), fx);
  }
  function fill() {
    const b = C.okOf(S.base);
    const pl = $('.pills', view); if (pl) pl.innerHTML = pills();
    if (!b) return;
    bar();
    for (const id of [...P.ORDER[S.tab], ...(S.tab === 'who' ? P.SIDE_TABLES : [])]) fillCard(id);
    document.body.dataset.ready = '1';
  }
  function render() {
    const b = S.base;
    if (!b || !('ok' in b)) {
      frame();
      const tp = $('#tp', view) as HTMLElement;
      tp.innerHTML = b === null ? `<div class="lbe">${esc(W.loading)}</div>` : `<div class="empty card"><strong>${esc(W.err.page)}</strong>${P.waitHtml(C.waitOf(b) ?? '', true)}</div>`;
      if (b !== null) document.body.dataset.ready = '1';
      return;
    }
    frame(); grid(); fill();
  }
  function setTab(t: Tab, focus = false) {
    if (t === S.tab) return;
    closeWin(); S.tab = t; clearViews();
    $$('[role=tab]', view).forEach(b => { const on = b.dataset.tab === t; b.classList.toggle('on', on); b.setAttribute('aria-selected', String(on)); b.tabIndex = on ? 0 : -1 });
    grid(); fill();
    if (focus) ($(`#tab-${t}`, view) as HTMLElement)?.focus();
  }
  /* ---------------- the selection: marks only (rule 3) ---------------- */
  function select(t: string | null) {
    S.sel = t && S.sel === t ? null : t;
    $$('.lbr[data-t], .tl[data-t], .wgx[data-t], .b6r[data-t]').forEach(e => { const on = e.dataset.t === S.sel; e.classList.toggle('on', on); if (e.hasAttribute('aria-pressed')) e.setAttribute('aria-pressed', String(on)) });
    tablesSelect(); scattersSelect(); markOpen();
  }
  /* ---------------- the events (the page and its windows) ---------------- */
  function setFilter(key: string, v: string) {
    const w = S.who, k = S.blk;
    switch (key) {
      case 'inv': if (v === 'all' && w.brk === 'all' && w.cls === 'all') return; w.inv = v as Inv; break;
      case 'brk':
        if (v === 'sel') { brokersPicker(w.sel, codes => { if (codes.length) { w.brk = 'sel'; w.sel = codes; w.cls = 'all' } else { w.brk = 'all'; if (w.inv === 'all' && w.cls === 'all') w.inv = 'F' } changed() }); return }
        w.brk = 'all'; if (w.inv === 'all' && w.cls === 'all') w.inv = 'F'; break;
      case 'cls': w.cls = v as Cls; if (v !== 'all') w.brk = 'all'; if (v === 'all' && w.brk === 'all' && w.inv === 'all') w.inv = 'F'; break;   // R-25
      case 'gate': S.gate = +v; break;
      case 'board': k.board = v as typeof k.board; break;
      case 'floor': k.floor = +v; break;
      case 'bbrk':
        if (v === 'sel') { brokersPicker(k.sel, codes => { if (codes.length) { k.brk = 'sel'; k.sel = codes; k.cls = 'all' } else k.brk = 'all'; changed() }); return }
        k.brk = 'all'; break;
      case 'bcls': k.cls = v as Cls; if (v !== 'all') k.brk = 'all'; break;
    }
    changed();
  }
  function changed() { clearViews(); fill(); if (S.win) drawWin() }
  function setWindow(id: string, v: string) { S.w[id] = v; clearViews(); fillCard(id); if (S.win === id) drawWin() }
  function setCust(which: 'from' | 'to', v: string) {
    if (!v) { S.cust.fixed = false; changed(); return }                                    // D-19: an empty date keeps the range
    const ds = C.brokerDates(); S.cust[which] = v;
    const r = snapRange(ds, S.cust.from, S.cust.to); S.cust.fixed = r.fixed; S.cust.from = ds[r.a]; S.cust.to = ds[r.b];
    clearViews(); for (const id of P.ORDER[S.tab]) if (S.w[id] === 'c') fillCard(id); if (S.win) drawWin();
  }
  const onClick = (e: MouseEvent) => {
    const t = e.target as HTMLElement, inWin = !!t.closest('.fw');
    if (t.closest('[data-retry]')) { C.retryAll(); if (!C.okOf(S.base)) { S.base = null; render(); boot() } else changed(); return }
    const tab = t.closest('[role=tab]') as HTMLElement | null; if (tab && !inWin) { setTab(tab.dataset.tab as Tab); return }
    if (t.closest('#openT')) { if (S.sel) nav('terminal', S.sel); return }
    if (t.closest('#unib')) { universePicker(u => { S.uni = u; S.sel = null; changed(); markOpen() }); return }
    const sb = t.closest('.seg[data-f] button') as HTMLButtonElement | null; if (sb && !sb.disabled) { setFilter((sb.parentElement as HTMLElement).dataset.f as string, sb.dataset.v as string); return }
    const wb = t.closest('.seg[data-w] button') as HTMLElement | null; if (wb) { setWindow((wb.parentElement as HTMLElement).dataset.w as string, wb.dataset.v as string); return }
    const vb = t.closest('.seg[data-view] button') as HTMLElement | null; if (vb) { S.view[(vb.parentElement as HTMLElement).dataset.view as string] = vb.dataset.v as string; fillCard('f1'); if (S.win === 'f1') drawWin(); return }
    const ws = t.closest('.seg[data-ws] button') as HTMLButtonElement | null;
    if (ws && !ws.disabled) {
      const k = (ws.parentElement as HTMLElement).dataset.ws, v = ws.dataset.v as string, w = WS.who;
      if (k === 'inv') w.inv = v as Inv;
      if (k === 'brk') { if (v === 'sel') { brokersPicker(w.sel, codes => { if (codes.length) { w.brk = 'sel'; w.sel = codes; w.cls = 'all' } else { w.brk = 'all'; if (w.inv === 'all') w.inv = 'F' } drawWin() }); return } w.brk = 'all'; if (w.inv === 'all' && w.cls === 'all') w.inv = 'F' }
      if (k === 'cls') { w.cls = v as Cls; if (v !== 'all') w.brk = 'all'; if (v === 'all' && w.brk === 'all' && w.inv === 'all') w.inv = 'F' }   // the page's rule (R-25)
      if (k === 'sort') WS.sortK = v;
      drawWin(); return;
    }
    const x = t.closest('[data-x]') as HTMLElement | null; if (x) { openWin(x.dataset.x as string, x); return }
    const row = t.closest('.lbr[data-t], .tl[data-t], .wgx[data-t], .b6r[data-t]') as HTMLElement | null; if (row) { select(row.dataset.t as string); return }
  };
  document.addEventListener('click', onClick);
  document.addEventListener('change', e => {
    const t = e.target as HTMLInputElement;
    if (t.dataset.cust) { setCust(t.dataset.cust as 'from' | 'to', t.value); return }
    if (t.dataset.ws === 'sec') { WS.sec = t.value; drawWin() }
  });
  document.addEventListener('keydown', e => {
    const t = e.target as HTMLElement;
    // D-21: the tabs move with the arrow keys
    if (t.getAttribute('role') === 'tab' && (e.key === 'ArrowRight' || e.key === 'ArrowLeft')) {
      const tabs: Tab[] = ['flow', 'who', 'blk'], i = tabs.indexOf(S.tab), n = tabs[(i + (e.key === 'ArrowRight' ? 1 : 2)) % 3];
      e.preventDefault(); setTab(n, true); return;
    }
    // D-21: Enter or Space selects a row and the focus stays on it (the row is marked, not drawn again)
    if ((e.key === 'Enter' || e.key === ' ') && t.matches('.lbr[data-t], .wgx[data-t], .b6r[data-t]')) { e.preventDefault(); select(t.dataset.t as string) }
    if (e.key === 'Escape' && document.querySelector('.pk')) { closePicker(); return }
    if (e.key === 'Escape' && S.win) closeWin();                     // a window closes with Escape wherever the focus is
  });
  window.addEventListener('lb-pick', e => select((e as CustomEvent).detail as string));
  window.addEventListener('lb-open', e => { const d = (e as CustomEvent).detail as { id: string; sec?: string }; openWin(d.id, $(`#card-${d.id} .fwx`, view), d.sec) });
  /* ---------------- the tooltip of a row, a tile, a sector (D-31: the figures too) ---------------- */
  const tip = document.createElement('div'); tip.className = 'ttip lbtip'; tip.hidden = true; tip.setAttribute('role', 'tooltip'); document.body.appendChild(tip);
  document.addEventListener('mouseover', e => {
    const el = (e.target as HTMLElement).closest('[data-tip]') as HTMLElement | null;
    if (!el) { tip.hidden = true; return }
    tip.innerHTML = el.dataset.tip as string; tip.hidden = false;
  });
  document.addEventListener('mousemove', e => { if (tip.hidden) return; const w = tip.offsetWidth, h = tip.offsetHeight; tip.style.left = Math.min(innerWidth - w - 8, e.clientX + 14) + 'px'; tip.style.top = (e.clientY + 16 + h > innerHeight ? e.clientY - h - 10 : e.clientY + 16) + 'px' });
  document.addEventListener('scroll', () => { tip.hidden = true }, true);
  /* ---------------- a resize redraws the charts once it settles (D-12) ---------------- */
  let rz = 0, lastW = innerWidth;
  addEventListener('resize', () => { clearTimeout(rz); rz = window.setTimeout(() => { if (Math.abs(innerWidth - lastW) < 2) return; lastW = innerWidth; fill(); if (S.win) drawWin() }, 180) });
  async function boot() {
    render();
    const v = await S.src.base().then(x => ('wait' in (x as object) ? (x as { wait: string }) : { ok: x as never }), e => ({ err: e?.message ?? W.err.unavailable }));
    S.base = v as never;
    render();
  }
  return { boot, rerender: () => { clearViews(); fill(); if (S.win) drawWin() }, reset: () => { Object.assign(S.w, W0) }, baseGroup };
}
export { dDay };
