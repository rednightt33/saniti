/* EXEC-LEADERBOARD: the page (the prototype's head, tabs, filter bar and card grids, AUDIT.md 1.1-1.3) on the published
   files. No rail and no theme button of its own (the shell's); no date picker (decision 12: the date is the newest data,
   the header names both dates, decision 1); "Open in Terminal" opens the Terminal on the selected stock (decision 2).
   Drawing (PAGE_PERFORMANCE rule 3): new data or a filter redraws the cards of the tab; a selection only marks the rows,
   tiles, cells and dots that show the stock (select); a resize redraws the charts once it settles (D-12). A redraw keeps
   the keyboard focus on the control that had it: the filter bar, a card's controls and its body (check C1207-D05). */
import { INFO_BTN, infoHtml } from './info.ts';
import { S, SCOPE0, W0, baseGroup, hooks, type Scope, type Tab } from './state.ts';
import * as C from './ctx.ts';
import * as P from './panels.ts';
import { drawBody } from './cards.ts';
import { closeWin, ctlSeg, custHtml, drawWin, openWin, WS } from './windows.ts';
import { brokersPicker, chooseBrokers, chosenLabel, chosenTitle, closePicker, uniLabel, universePicker } from './dialogs.ts';
import { clearDays, distsSelect, raiseTile, scattersSelect } from './charts.ts';
import { tablesSelect } from './table.ts';
import { keepFocus } from './focus.ts';
import { source, type Source } from './data.ts';
import { esc, dDay, dShort } from './fmt.ts';
import { clearViews } from '../../shared/chart-zoom.ts';
import { snapRange } from './model.ts';
import { phoneFilters } from '../../shared/phone-filters.ts';
import { phoneHead } from '../../shared/phone-head.ts';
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
    view.innerHTML = `<header class="head" data-page-head><div><h1>${esc(W.title)}</h1><p>${esc(W.purpose)}</p></div><div class="actions"><span class="pills" role="status" aria-live="polite">${pills()}</span><button type="button" class="btn primary" id="openT"><svg class="ic ic-sm" aria-hidden="true"><use href="#i-terminal"/></svg>${esc(W.openTerminal)}</button></div></header>
      <div class="lbhead"><div class="tabs" role="tablist" aria-label="${esc(W.title)}">${(['flow', 'who', 'blk'] as Tab[]).map(t => `<button type="button" role="tab" id="tab-${t}" aria-controls="tp" aria-selected="${t === S.tab}" tabindex="${t === S.tab ? 0 : -1}"${t === S.tab ? ' class="on"' : ''} data-tab="${t}"><svg class="ic ic-sm" aria-hidden="true"><use href="#${ICON[t]}"/></svg>${W.tabsPhone[t] ? `<span class="wide">${esc(W.tabs[t])}</span><span class="narrow" aria-label="${esc(W.tabs[t])}">${esc(W.tabsPhone[t])}</span>` : esc(W.tabs[t])}</button>`).join('')}</div>
      <div class="card tb" role="toolbar" aria-label="${esc(W.bar.filters)}"></div></div>
      <div id="tp" role="tabpanel" aria-labelledby="tab-${S.tab}"></div>`;
    markOpen();
  }
  function markOpen() { const b = $('#openT', view) as HTMLButtonElement | null; if (!b) return; b.disabled = !S.sel; b.title = W.openTerminalTip(S.sel); sayHead() }
  /* on a phone EDGE's bar draws the head (shared/phone-head.ts) and the filter bar is one row (shared/phone-filters.ts): EXEC-MOBILE-LOOK stage 2 */
  const say = phoneHead(id => { if (id === 'terminal' && S.sel) nav('terminal', S.sel) });
  function sayHead() {
    const b = C.okOf(S.base); if (!b) return;
    const lag = b.ihsg.dates.filter(d => d > b.brokerDate && d <= b.pricesThrough).length, d = (name: string, iso: string, tone: 'pos' | 'warn', more = '') => ({ name, at: W.pills.to(iso) + more, short: `${name} ${dShort(iso)}`, tone });
    say({ about: W.purpose, dates: [d(W.pills.pricesName, b.pricesThrough, 'pos'), d(W.pills.brokerName, b.brokerDate, 'warn', lag ? ` · ${W.pills.lagShort(lag)}` : '')],
      acts: [{ id: 'terminal', label: W.openTerminal, icon: 'terminal', value: S.sel ?? W.pickFirst, off: !S.sel }] });
  }
  /* ---------------- the filter bar ---------------- */
  const seg = (key: string, label: string, opts: [string, string, string?][], on: string, dis: (v: string) => string = () => '') =>
    `<span class="g"><span class="plab">${esc(label)}</span><div class="seg sm" role="group" aria-label="${esc(label)}" data-f="${key}">${opts.map(([v, t, tt]) => { const d = dis(v); return `<button type="button" data-v="${v}" class="${v === on ? 'on' : ''}" aria-pressed="${v === on}"${d ? ` disabled title="${esc(d)}"` : tt ? ` title="${esc(tt)}"` : ''}>${esc(t)}</button>` }).join('')}</div></span>`;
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
      // UD162: Investor type Foreign | Domestic (no All), greyed while Broker is Chosen (each chosen broker has its own types);
      // Broker All | Chosen, Chosen naming what it holds and opening the shared picker; Broker class as it was
      tb.innerHTML = seg('inv', W.bar.investor, [['F', W.bar.foreign], ['D', W.bar.domestic]], w.brk === 'sel' ? '' : w.inv, () => (w.brk === 'sel' ? W.bar.typPerBroker : ''))
        + seg('brk', W.bar.brokers, [['all', W.bar.all], ['sel', chosenLabel(w), chosenTitle(w)]], w.brk, () => noCls) + seg('cls', W.bar.cls, clsOpts, w.cls, v => (v !== 'all' ? noCls : '')) + gate + uni;
    }
  }
  /* ---------------- the cards ---------------- */
  const cardHtml = (id: string) => `<section class="card lbcard" id="card-${id}" data-p="${id}" aria-labelledby="h-${id}"><div class="card-h"><div class="ttl"><h3><span class="tt" id="h-${id}"></span> <button type="button" class="inf" aria-label="${esc(W.infoLabel)}" hidden>${INFO_BTN}</button></h3><span class="ttl-s"></span><span class="fnf"></span></div><button type="button" class="iconbtn sm fwx" data-x="${id}" aria-label="${esc(W.expand)}" title="${esc(W.expand)}">${EXPAND}</button><div class="ctls"></div></div><div class="card-b" data-body></div><div class="card-f"></div></section>`;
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
    const ft = $('.card-f', el) as HTMLElement; ft.textContent = p.foot(); ft.hidden = !ft.textContent;
    // D16: the panel's terms behind the ⓘ beside its title
    const inf = $('.inf', el) as HTMLElement | null, terms = p.info?.() ?? []; if (inf) { inf.hidden = !terms.length || ['b4', 'b5', 'b6'].includes(id) && !el.classList.contains('inf-t'); if (terms.length) { inf.dataset.tip = infoHtml(terms); inf.setAttribute('aria-description', terms.map(([t, x]) => `${t}: ${x}`).join(' ')) } }
    const body = $('[data-body]', el) as HTMLElement;
    keepFocus(body, () => drawBody(id, body), fx);
  }
  function fill() {
    const b = C.okOf(S.base);
    const pl = $('.pills', view); if (pl) pl.innerHTML = pills();
    sayHead();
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
  /* UD607 (the user 2026-12-24: "Bangun keempatnya"): the pointer resting on a tab, the focus on it or a finger down on it
     starts what the tab reads (data.ts `ahead`); a pointer that only crosses the tabs reads nothing */
  const AHEAD_MS = 40;
  let aheadT = 0;
  const readTab = (e: Event, wait: number) => {
    clearTimeout(aheadT);
    const t = (e.target as Element).closest?.('.tabs [data-tab]') as HTMLElement | null; if (!t || t.dataset.tab === S.tab || !C.okOf(S.base)) return;
    aheadT = window.setTimeout(() => S.src.ahead(t.dataset.tab as Tab, baseGroup() ? undefined : C.askOf(S.who)), wait);
  };
  view.addEventListener('pointerover', e => readTab(e, AHEAD_MS));
  view.addEventListener('pointerleave', () => clearTimeout(aheadT));
  view.addEventListener('pointerdown', e => readTab(e, 0));
  view.addEventListener('focusin', e => readTab(e, 0));
  /* ---------------- the selection: marks only (rule 3) ---------------- */
  /* EXEC-UI-CONSISTENCY 3A (C6, T5, T6): a pick on a chart or a list marks the stock everywhere it shows, and every table
     that lists it brings its row into view in its own box; the selected treemap tile is drawn last (its shadow on top) */
  function select(t: string | null) {
    S.sel = t && S.sel === t ? null : t;
    $$('.lbr[data-t], .tl[data-t], .wgx[data-t]').forEach(e => { const on = e.dataset.t === S.sel; e.classList.toggle('on', on); if (e.hasAttribute('aria-pressed')) e.setAttribute('aria-pressed', String(on)); if (on && e.classList.contains('tl')) raiseTile(e) });
    tablesSelect(true); scattersSelect(); distsSelect(); markOpen();
  }
  /** Esc on the page (no window, no picker open) clears what is selected: the stock, the cards' sectors and days */
  function clearAll() {
    if (S.sel) select(S.sel);
    for (const id of Object.keys(S.secSel)) if (S.secSel[id]) { S.secSel[id] = null; $$(`#card-${id} [data-sec]`).forEach(g => { g.classList.remove('on'); g.setAttribute('aria-pressed', 'false') }) }
    clearDays();
  }
  /* ---------------- the events (the page and its windows) ---------------- */
  function setFilter(key: string, v: string, owner: HTMLElement) {
    const w = S.who, k = S.blk;
    switch (key) {
      case 'inv': if (v !== 'F' && v !== 'D') return; w.inv = v; break;
      case 'brk':
        if (v === 'sel') { chooseBrokers(w, owner, changed); return }
        w.brk = 'all'; w.bcl = ''; if (w.inv === 'all') w.inv = 'F'; break;
      case 'cls': w.cls = v as Cls; if (v !== 'all') { w.brk = 'all'; w.bcl = '' } if (w.inv === 'all') w.inv = 'F'; break;   // R-25: a class or every broker takes F or D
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
  /** whose trades a panel counts: every investor and broker, or the toolbar's group (the card and its window together) */
  function setScope(id: string, v: Scope) { if (!S.scope[id] || S.scope[id] === v) return; S.scope[id] = v; clearViews(); fillCard(id); if (S.win === id) drawWin() }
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
    const sb = t.closest('.seg[data-f] button') as HTMLButtonElement | null; if (sb && !sb.disabled) { setFilter((sb.parentElement as HTMLElement).dataset.f as string, sb.dataset.v as string, sb); return }
    const sc = t.closest('.seg[data-scope] button') as HTMLElement | null; if (sc) { setScope((sc.parentElement as HTMLElement).dataset.scope as string, sc.dataset.v as Scope); return }
    const wb = t.closest('.seg[data-w] button') as HTMLElement | null; if (wb) { setWindow((wb.parentElement as HTMLElement).dataset.w as string, wb.dataset.v as string); return }
    const vb = t.closest('.seg[data-view] button') as HTMLElement | null; if (vb) { S.view[(vb.parentElement as HTMLElement).dataset.view as string] = vb.dataset.v as string; fillCard('f1'); if (S.win === 'f1') drawWin(); return }
    const ws = t.closest('.seg[data-ws] button') as HTMLButtonElement | null;
    if (ws && !ws.disabled) {
      const k = (ws.parentElement as HTMLElement).dataset.ws, v = ws.dataset.v as string, w = WS.who;
      if (k === 'inv' && (v === 'F' || v === 'D')) w.inv = v;
      if (k === 'brk') { if (v === 'sel') { chooseBrokers(w, ws, drawWin); return } w.brk = 'all'; w.bcl = ''; if (w.inv === 'all') w.inv = 'F' }
      if (k === 'cls') { w.cls = v as Cls; if (v !== 'all') { w.brk = 'all'; w.bcl = '' } if (w.inv === 'all') w.inv = 'F' }   // the page's rule (R-25)
      if (k === 'sort') WS.sortK = v;
      drawWin(); return;
    }
    const x = t.closest('[data-x]') as HTMLElement | null; if (x) { const id = x.dataset.x as string; openWin(id, x, S.secSel[id] ?? undefined); return }
    const row = t.closest('.lbr[data-t], .tl[data-t], .wgx[data-t]') as HTMLElement | null; if (row) { select(row.dataset.t as string); return }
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
    if ((e.key === 'Enter' || e.key === ' ') && t.matches('.lbr[data-t], .wgx[data-t]')) { e.preventDefault(); select(t.dataset.t as string) }
    if (e.key === 'Escape' && document.querySelector('.pk')) { closePicker(); return }
    // the window's own Escape (shared/expand-window.ts), which leaves a focused select alone: a closed select's Escape
    // closes the window too (an open one keeps its Escape inside the browser's list)
    if (e.key === 'Escape' && S.win) { if (t.tagName === 'SELECT') closeWin(); return }
    if (e.key === 'Escape' && !document.querySelector('.bpk') && !(t as HTMLInputElement).value) clearAll();
  });
  window.addEventListener('lb-pick', e => select((e as CustomEvent).detail as string));
  window.addEventListener('lb-open', e => { const d = (e as CustomEvent).detail as { id: string; sec?: string }; openWin(d.id, $(`#card-${d.id} .fwx`, view), d.sec) });
  /* ---------------- the tooltip of a row, a tile, a sector (D-31: the figures too) ---------------- */
  const tip = document.createElement('div'); tip.className = 'ttip lbtip'; tip.hidden = true; tip.setAttribute('role', 'tooltip'); document.body.appendChild(tip); let tipAt: Element | null = null, tapAt = 0;
  // a tap reads the tooltip until the next tap or a scroll: the row it selects may move the page under the finger, which is no leaving
  document.addEventListener('pointerdown', e => { if (e.pointerType === 'touch') { tip.hidden = true; tapAt = e.timeStamp } }, true);
  document.addEventListener('mouseover', e => {
    const el = (e.target as HTMLElement).closest('[data-tip]') as HTMLElement | null;
    if (!el) { if (!tapAt || e.timeStamp - tapAt > 1200) tip.hidden = true; return }
    tipAt = el; tip.innerHTML = el.dataset.tip as string; tip.hidden = false;
  });
  /* D16: an ⓘ reads with the keyboard too: focused itself (beside a title), or its header focused; Escape and a blur close it */
  const infOf = (t: Element | null) => (t?.matches?.('.inf[data-tip], th.sort[data-tip]') ? t : null) as HTMLElement | null;
  document.addEventListener('focusin', e => {
    const t = e.target as Element, el = infOf(t); if (!el || !t.matches(':focus-visible')) return;
    tipAt = el; tip.innerHTML = el.dataset.tip as string; tip.hidden = false;
    const b = el.getBoundingClientRect(), w = tip.offsetWidth, h = tip.offsetHeight; tip.style.left = Math.max(8, Math.min(innerWidth - w - 8, b.left)) + 'px'; tip.style.top = (b.bottom + 6 + h > innerHeight ? b.top - h - 6 : b.bottom + 6) + 'px';
  });
  document.addEventListener('focusout', e => { if (infOf(e.target as Element)) tip.hidden = true });
  document.addEventListener('mousemove', e => { if (tip.hidden) return; const w = tip.offsetWidth, h = tip.offsetHeight; tip.style.left = Math.min(innerWidth - w - 8, e.clientX + 14) + 'px'; tip.style.top = (e.clientY + 16 + h > innerHeight ? e.clientY - h - 10 : e.clientY + 16) + 'px' });
  // what scrolled holds what the tooltip speaks of: a tap that moves other tables to its stock keeps the sentence readable (D15 on a phone)
  document.addEventListener('scroll', e => { if (!tipAt || (e.target as Node).contains(tipAt)) tip.hidden = true }, true);
  /* ---------------- a resize redraws the charts once it settles (D-12) ---------------- */
  let rz = 0, lastW = innerWidth;
  addEventListener('resize', () => { clearTimeout(rz); rz = window.setTimeout(() => { if (Math.abs(innerWidth - lastW) < 2) return; lastW = innerWidth; fill(); if (S.win) drawWin() }, 180) });
  async function boot() {
    render();
    const v = await S.src.base().then(x => ('wait' in (x as object) ? (x as { wait: string }) : { ok: x as never }), e => ({ err: e?.message ?? W.err.unavailable }));
    S.base = v as never;
    render();
  }
  /* what the filters open with, for the phone's "Reset filters" and its marks */
  const D0 = { gate: S.gate, who: { ...S.who }, blk: { ...S.blk } }, isSet: Record<string, () => boolean> = {
    inv: () => S.who.brk !== 'sel' && S.who.inv !== D0.who.inv, brk: () => S.who.brk !== D0.who.brk, cls: () => S.who.cls !== D0.who.cls, gate: () => S.gate !== D0.gate,
    board: () => S.blk.board !== D0.blk.board, floor: () => S.blk.floor !== D0.blk.floor, bbrk: () => S.blk.brk !== D0.blk.brk, bcls: () => S.blk.cls !== D0.blk.cls };
  phoneFilters({ view, bar: '.lbhead .tb', changed: g => { const k = $('.seg[data-f]', g)?.dataset.f; return k ? !!isSet[k]?.() : [S.uni.sec, S.uni.ind, S.uni.idx].some(x => x.length > 0) },
    reset: () => { S.gate = D0.gate; S.who = { ...D0.who, sel: [] }; S.blk = { ...D0.blk, sel: [] }; S.uni = { sec: [], ind: [], idx: [] }; changed(); markOpen() } });
  return { boot, rerender: () => { clearViews(); fill(); if (S.win) drawWin() }, reset: () => { Object.assign(S.w, W0); Object.assign(S.scope, SCOPE0) }, baseGroup };
}
export { dDay };
