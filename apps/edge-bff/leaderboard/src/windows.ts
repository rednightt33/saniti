/* EXEC-LEADERBOARD: the expand windows (the prototype's .fw windows, AUDIT 1.4; the approved windows of sp-net and sp-cons,
   verification/leaderboard/input/participants_expand_windows_approved.html; decision 13: sp-net, sp-cons, b4 and b5 get
   theirs too, D-15). The frame is EDGE's one expand window (shared/expand-window.ts, EXEC-UI-CONSISTENCY decision 4, the
   user 2026-12-12: "4 OK"): one at a time, a modal moved by its title band and resized from its corner, closed by ×, Escape
   or the dimmed page, Tab kept inside it, the focus back on the button that opened it; this file draws what it shows and
   draws it again at each new size (UI_TABLES_LAYOUT.md L3). The card's own control drives the card and its window
   together (LB-I73); the windows of sp-net and sp-cons keep their own filters (Investor, Brokers, Sector, search) and
   their own pick, so the page does not change (as the Broker P&L windows, the user's A and A). Check C1207: a redraw of the
   window keeps the focus on the control that had it (D05's mechanism), and the focus never rests outside the open window
   (D04, E03, F05: the Tab cycle took its first and last control only while the focus was inside). */
import { phoneStrip } from '../../shared/phone-strip.ts';
import { visitor } from '../../shared/visitor.ts';
import { INFO_BTN, infoHtml } from './info.ts';
import { S, type Who } from './state.ts';
import { chosenLabel, chosenTitle } from './dialogs.ts';
import * as C from './ctx.ts';
import * as P from './panels.ts';
import { drawBody, mapBody, p1Data, b1Data, tiles, fitTiles, p2Legend, p2Svg, p3Html, p6Html, scatterSpec, spCols, spRows, spBase, b4Cols, b4Rows, B4_BASE, b5Cols, b5Rows, b6Rows, b6Cols, B6_BASE, SEARCH } from './cards.ts';
import { distRange, drawDist, drawScatter, drawSessions, scatterPeek, sessMark } from './charts.ts';
import { drawTable, type Col } from './table.ts';
import { keepFocus } from './focus.ts';
import { cls, dDay, dShort, esc, fin, int, pctNz, price, rp, rpAxis, snum, times } from './fmt.ts';
import { endIdx, matches, nrPerSession, nrPerStock, nrPrem, nrFNet, sumRange } from './model.ts';
import type { Cls, NRRow, Num, Stock } from './types.ts';
import { W } from './words.ts';
import { openExpandWindow, type ExpandWindow } from '../../shared/expand-window.ts';

const $ = <T extends Element = HTMLElement>(s: string, r: ParentNode = document) => r.querySelector(s) as T | null;
/** the open window's own state (sp-net, sp-cons, b4, b5: their own pick and filters; p1, b1: the day picked on the chart or
    in the table) */
export const WS = { id: '', sec: 'all', who: { ...S.who } as Who, sortK: 'b20', sortSet: '', sel: null as string | null, range: null as { at: [number, number]; of: string } | null, wsec: null as string | null, day: null as string | null, big: false };
let win: ExpandWindow | null = null;

const readOf = (p: P.Panel) => p.readNow?.() ?? p.read;

export function isOpen() { return !!S.win }
/** the window's controls in Tab order */
const tabbables = (fw: HTMLElement) => [...fw.querySelectorAll<HTMLElement>('button,input,select,[tabindex="0"],th[tabindex]')].filter(x => !x.hidden && !(x as HTMLButtonElement).disabled && x.offsetParent !== null);
/* the focus never rests outside the open window: a focus that lands on the page behind it comes back to the window's
   first control, and Tab from the page body (where a removed control leaves the focus) enters the window; a picker opened
   from the window is its own dialog (the shared window keeps Tab inside itself once the focus is in it) */
let guarded = false;
const INSIDE = '.xw, .pk, .bpk, .ps';
function guard() {
  if (guarded) return; guarded = true;
  const inside = (t: EventTarget | null) => !!(t as HTMLElement | null)?.closest?.(INSIDE);
  document.addEventListener('focusin', e => {
    if (!S.win || !win || inside(e.target)) return;
    (tabbables(win.el)[0] ?? win.el).focus({ preventScroll: true });
  }, true);
  document.addEventListener('keydown', e => {
    if (!S.win || !win || e.key !== 'Tab' || inside(document.activeElement)) return;
    const f = tabbables(win.el); if (!f.length) return;
    e.preventDefault(); (e.shiftKey ? f[f.length - 1] : f[0]).focus();
  }, true);
}
/** the window's state when it has closed (by ×, Escape, the dimmed page or closeWin) */
function closed() { S.win = null; WS.range = null; WS.day = null; win = null; document.body.classList.remove('fw-on') }
export function closeWin() { if (win) win.close(); else closed() }
/** opens a panel's window (`sec`: a sector to list, from the card's selected sector) */
export function openWin(id: string, from?: HTMLElement | null, sec?: string) {
  if (win) win.close();
  const p = P.PANELS[id];
  // Escape stays with a picker opened from the window and with a search that holds a query (it clears it)
  const w = openExpandWindow({ controls: phoneStrip, title: p.title(), cls: `fw fw-${id}`, width: 1400, height: 860, from: from ?? (document.activeElement as HTMLElement | null),
    keepEsc: '.pk, .bpk, input[type="search"]:not(:placeholder-shown)', closeLabel: W.close, onClose: () => { if (win === w) closed() }, onResize: () => drawWin(true) });
  win = w;
  S.win = id; Object.assign(WS, { id, sec: 'all', who: { ...S.who, sel: [...S.who.sel] }, sortK: 'b20', sortSet: '', sel: visitor() && ['spnet', 'spcons', 'b4', 'b5', 'b6'].includes(id) ? null : S.sel, range: null, wsec: sec ?? null, day: null, big: false });
  w.el.dataset.p = id;
  w.body.innerHTML = '<div class="fw-k"></div><div class="fw-c"><div class="fw-l"></div><div class="fw-r"></div></div><div class="fw-f"></div>';
  document.body.classList.add('fw-on');
  guard();
  drawWin();
}
/** draws the open window again (new data, a control changed, a new size); the focus stays on the control that had it
    (C1207-D05), and at a new size (`keep`) each table keeps its scroll */
export function drawWin(keep = false) {
  const id = S.win; if (!id || !win) return;
  const fw = win.el, tops = keep ? [...fw.querySelectorAll<HTMLElement>('.tw')].map(t => t.scrollTop) : [];
  keepFocus(fw, () => drawWinBody(id, fw), () => $('.xw-x', fw));
  if (keep) fw.querySelectorAll<HTMLElement>('.tw').forEach((t, i) => { if (tops[i]) t.scrollTop = tops[i] });
}
function drawWinBody(id: string, fw: HTMLElement) {
  const p = P.PANELS[id];
  const to = W.win.to9(C.base().brokerDate);                         // C1207-D12: the date the window's figures end on
  win?.setTitle(p.title(), id === 'spnet' ? `${W.spnet.winSub(C.groupDesc(WS.who), W.bar.gate[S.gate])} · ${to}` : id === 'spcons' ? `${W.spcons.winSub(C.groupDesc(WS.who))} · ${to}` : p.sub());
  ($('.fw-f', fw) as HTMLElement).innerHTML = `<b>${esc(W.howToRead)}</b> · ${esc(readOf(p))}${p.info ? ` <button type="button" class="inf" aria-label="${esc(W.infoLabel)}" data-tip="${esc(infoHtml(p.info()))}">${INFO_BTN}</button>` : p.foot() ? ` <b>${esc(W.basis)}</b> · ${esc(p.foot())}` : ''}`;
  fw.className = `xw fw ${p.rank ? 'fw-rank' : ''} fw-${id}${fw.classList.contains('xw-full') ? ' xw-full' : ''}`;
  const k = $('.fw-k', fw) as HTMLElement, l = $('.fw-l', fw) as HTMLElement, r = $('.fw-r', fw) as HTMLElement;
  k.innerHTML = ctlHtml(id); l.innerHTML = ''; r.innerHTML = '';
  try {
    if (p.rank) rankWin(p, l, r);
    else if (id === 'f4' || id === 'p5' || id === 'b3') scatterWin(id, l, r);
    else if (id === 'p1') p1Win(l, r);
    else if (id === 'b1') b1Win(l, r);
    else if (id === 'p2' || id === 'p3') sectorWin(id, l, r);
    else if (id === 'p6') p6Win(l, r);
    else if (id === 'spnet' || id === 'spcons') spWin(id, l, r);
    else if (id === 'b4' || id === 'b5' || id === 'b6') nrWin(id, l, r);
  } catch (e) { l.innerHTML = P.waitHtml(String((e as Error)?.message ?? e), true) }
  // a range the panel answers only in part says so above its figures, as on its card (C1207-F02 page side, F03)
  const rn = P.rangeNotes(id); if (rn.length) l.insertAdjacentHTML('afterbegin', `<div class="tnote">${esc(rn.join(' '))}</div>`);
}
/** the window's control row: the card's control and Custom dates (the card's own state), or a window's own filters */
function ctlHtml(id: string): string {
  const p = P.PANELS[id];
  if (id === 'spnet' || id === 'spcons') {
    const sectors = C.base().sectors.slice().sort();
    const seg = (key: string, opts: [string, string, string?][], on: string, dis: (v: string) => string = () => '') => `<div class="seg sm" role="group" data-ws="${key}">${opts.map(([v, t, tt]) => { const d = dis(v); return `<button type="button" data-v="${v}"${v === on ? ' class="on" aria-pressed="true"' : ' aria-pressed="false"'}${d ? ` disabled title="${esc(d)}"` : tt ? ` title="${esc(tt)}"` : ''}>${esc(t)}</button>` }).join('')}</div>`;
    // the window's group in full: Investor, Brokers and Broker class (C1207-E08: a window opened on a class showed Brokers
    // "All" with no way to see or leave the class)
    const noCls = C.base().brokers ? '' : W.bar.clsWait, clsOpts: [string, string][] = (['all', 'inst', 'ret', 'mixed', 'niche'] as Cls[]).map(c => [c, W.bar.clsNames[c]]);
    return `<span class="g"><span class="plab">${esc(W.bar.investor)}</span>${seg('inv', [['F', W.bar.foreign], ['D', W.bar.domestic]], WS.who.brk === 'sel' ? '' : WS.who.inv, () => (WS.who.brk === 'sel' ? W.bar.typPerBroker : ''))}</span>
      <span class="g"><span class="plab">${esc(W.bar.brokers)}</span>${seg('brk', [['all', W.bar.all], ['sel', chosenLabel(WS.who), chosenTitle(WS.who)]], WS.who.brk)}</span>
      <span class="g"><span class="plab">${esc(W.bar.cls)}</span>${seg('cls', clsOpts, WS.who.cls, v => (v !== 'all' ? noCls : ''))}</span>
      <label class="g dd"><span class="plab">Sector</span><select class="inp" data-ws="sec"><option value="all">All sectors</option>${sectors.map(s => `<option${s === WS.sec ? ' selected' : ''}>${esc(s)}</option>`).join('')}</select></label>
      ${id === 'spcons' ? `<span class="g"><span class="plab">${esc(W.spcons.sort)}</span>${seg('sort', [['b20', W.spcons.sorts.b20], ['d20', W.spcons.sorts.d20]], WS.sortK)}</span>` : ''}
      <label class="q">${SEARCH}<input type="search" data-ws="q" placeholder="${esc(W.search)}" aria-label="${esc(W.search)}" value="${esc(S.q.get('w:' + id) ?? '')}"></label>`;
  }
  return p.ctl ? ctlSeg(id) : '';
}
/** the switch of a panel that can count the toolbar's group (S.scope), beside its window control on the card and in the window */
const scopeSeg = (id: string) => (S.scope[id] ? `<div class="seg sm" role="group" aria-label="${esc(P.PANELS[id].title())}: ${esc(W.scope.label)}" data-scope="${id}">${(['all', 'bar'] as const).map(v => `<button type="button" data-v="${v}"${v === S.scope[id] ? ' class="on" aria-pressed="true"' : ' aria-pressed="false"'} title="${esc(W.scope.tips[v])}">${esc(W.scope.opts[v])}</button>`).join('')}</div>` : '');
export function ctlSeg(id: string): string {
  const p = P.PANELS[id]; if (!p.ctl) return '';
  const w = S.w[id], c = C.custDates();
  return `${scopeSeg(id)}<span class="g"><span class="plab">${esc(p.ctl.label)}</span><div class="seg sm" role="group" aria-label="${esc(p.title())} ${esc(p.ctl.label)}" data-w="${id}">${p.ctl.opts.map(([v, t]) => `<button type="button" data-v="${v}"${v === w ? ' class="on" aria-pressed="true"' : ' aria-pressed="false"'}>${esc(t)}</button>`).join('')}</div></span>${w === 'c' ? custHtml(c) : ''}`;
}
export function custHtml(c = C.custDates()) {
  const ds = C.brokerDates();
  return `<span class="cust"><label><span class="plab">${esc(W.win.from)}</span><input type="date" class="inp" data-cust="from" min="${ds[0] ?? ''}" max="${ds[ds.length - 1] ?? ''}" value="${c.from}" aria-label="Custom start date"></label><label><span class="plab">${esc(W.win.to)}</span><input type="date" class="inp" data-cust="to" min="${ds[0] ?? ''}" max="${ds[ds.length - 1] ?? ''}" value="${c.to}" aria-label="Custom end date"></label><span class="cn">${esc(W.win.customN(c.n, C.base().brokerDate))}${S.cust.fixed ? ' · ' + esc(W.win.customFixed) : ''}</span></span>`;
}
const pick = (t: string) => window.dispatchEvent(new CustomEvent('lb-pick', { detail: t }));
const search = (id: string, ph = W.search) => `<label class="q">${SEARCH}<input type="search" data-q="${id}" placeholder="${esc(ph)}" aria-label="${esc(ph)}" value="${esc(S.q.get(id) ?? '')}"></label>`;
function bindSearch(host: HTMLElement, id: string, on: () => void) { const i = host.querySelector(`input[data-q="${id}"]`) as HTMLInputElement | null; if (i) i.oninput = () => { S.q.set(id, i.value); on() } }

/* ---------------- the ranked windows ---------------- */
function rankWin(p: P.Panel, l: HTMLElement, r: HTMLElement) {
  const w = S.w[p.id], items = p.rank!.items(w);
  if (typeof items === 'string') { l.innerHTML = P.waitHtml(items); return }
  if (p.id === 'f1' && (S.view.f1 ?? 'tm') === 'tm') { l.innerHTML = '<div class="fwm"></div>'; mapBody(p, items, $('.fwm', l) as HTMLElement, 20) }
  else l.innerHTML = P.rankLists(p, items, 20);
  const [a, b] = P.splitItems(p, items, 20), listed = new Set([...a, ...b].map(x => x.s.t));
  const all = items.map(x => ({ t: x.s.t, v: p.rank!.dist(x) })).filter(x => !Number.isNaN(x.v)).sort((x, y) => y.v - x.v);
  const pos = all.filter(x => x.v > (p.rank!.split === 'ratio' ? 0 : 0)).length, neg = all.filter(x => x.v < 0).length;
  /* EXEC-TERMINAL-REFINE R17 (the user 2026-12-15: "tambahkan fitur enlarge table seperti yang ada di sector analysis"): the
     table takes the whole right panel and the button reads "Show chart" (the Sector windows' "Enlarge table", sector/src/xv.ts);
     the left panel stays; kept while the window is open (its redraws), not after it closes. The chart is drawn when shown */
  r.classList.toggle('tfull', WS.big);
  r.innerHTML = `${WS.big ? '' : `<div class="fw-dist"><div class="fw-dt"><b>${esc(W.dist.title)}</b><span>${esc(W.dist.sub(all.length, W.bar.gate[S.gate]))}${p.rank!.counts[0] ? ' · ' + esc(W.dist.counts(pos, all.length - pos - neg, neg, p.rank!.counts[0], p.rank!.counts[1])) : ''}</span></div><div class="dist" title="${esc(W.dist.drag)}"></div></div>`}<div class="fw-tt"><div><b class="fw-tn"></b><span class="fw-ts"></span></div><div class="fw-tools">${search('w:' + p.id)}<button type="button" class="btn sm fw-big" id="fw-big" data-big aria-pressed="${WS.big}">${esc(WS.big ? W.win.showChart : W.win.enlarge)}</button></div></div><div class="fw-tab"></div>`;
  ($('[data-big]', r) as HTMLButtonElement).onclick = () => { WS.big = !WS.big; drawWin() };
  const byT = new Map(items.map(x => [x.s.t, x]));
  // a search reads every stock of the chart above, not only the 20 + 20 listed (C1207-D11: a plotted stock was not found)
  const q = () => (S.q.get('w:' + p.id) ?? '').trim();
  /* a picked range holds the stocks it was drawn over: another window, filter or publication ranks others there (or fewer
     stocks than the range names), so the range is let go instead of naming stocks nobody picked */
  const names = ([x, y]: [number, number]) => all.slice(x, y + 1).map(v => v.t).join();
  if (WS.range && names(WS.range.at) !== WS.range.of) WS.range = null;
  // a visitor's window opens on its red range (the user 2027-01-02, "cara 1"): from the first listed stock to what is sold most
  const seen = visitor(); if (seen) { seen.hooks.range = () => WS.range?.of ?? null; seen.hooks.red = null; const low = new Set(b.map(x => x.s.t)), i = all.findIndex(x => low.has(x.t)); if (['f1', 'f2', 'f3', 'f6', 'p4'].includes(p.id) && i >= 0) { const red: [number, number] = [i, all.length - 1]; seen.hooks.red = names(red); WS.range ||= { at: red, of: names(red) } } }
  const at = () => WS.range?.at ?? null;
  const rowsFor = () => (WS.range ? all.slice(WS.range.at[0], WS.range.at[1] + 1).map(x => byT.get(x.t) as P.Item) : q() ? items : [...a, ...b]);
  const head = () => { ($('.fw-tn', r) as HTMLElement).textContent = WS.range ? W.dist.range(WS.range.at[1] - WS.range.at[0] + 1, all[WS.range.at[0]].t, all[WS.range.at[1]].t) : q() ? W.dist.found(q()) : P.sideWords(p, 20).head.map((x, k) => (k ? x.toLowerCase() : x)).join(' and '); ($('.fw-ts', r) as HTMLElement).innerHTML = WS.range ? `<button type="button" class="lnk" data-clrr>${esc(W.dist.clear)}</button>` : esc(q() ? W.dist.foundSub : `20 per side · ${C.wLabel(w)}`) };
  const tv = drawTable($('.fw-tab', r) as HTMLElement, { id: 'w:' + p.id, cols: p.rank!.cols(w), rows: rowsFor(), key: x => x.s.t, name: x => x.s.name, rowH: 36, empty: W.noRows, base: [{ k: 'v', dir: p.rank!.split === 'sign' ? -1 : -1 }] }, pick);
  head();
  // while a drag moves, the title and the table's rows follow once a frame; its columns are fitted when it ends
  let raf = 0;
  const later = () => { raf ||= requestAnimationFrame(() => { raf = 0; if (r.isConnected) { tv.update(rowsFor(), false); head() } }) };
  if (!WS.big) drawDist($('.dist', r) as HTMLElement, { rows: all, listed, fmt: p.rank!.distFmt, log: p.rank!.distLog, sel: () => S.sel, pick, picked: at, range: (v, done) => { WS.range = v && { at: v, of: names(v) }; if (done) { cancelAnimationFrame(raf); raf = 0; tv.update(rowsFor()); head() } else later() } });
  // on the title's own line, drawn anew with the panel (a listener on the panel itself gathered one more per redraw)
  ($('.fw-ts', r) as HTMLElement).addEventListener('click', e => { if ((e.target as HTMLElement).closest('[data-clrr]')) { WS.range = null; tv.update(rowsFor()); head(); distRange($('.dist', r)) } });
  bindSearch(r, 'w:' + p.id, () => { tv.update(rowsFor()); head() });
  const ex = items[0] && p.ex ? p.ex(items.slice().sort((x, y) => Math.abs(y.v) - Math.abs(x.v))[0]) : '';
  if (ex) ($('.fw-f') as HTMLElement).innerHTML = `<b>${esc(W.howToRead)}</b> · ${esc(readOf(p))} <b>${esc(W.example)}</b> · ${esc(ex)}.`;
}

/* ---------------- the scatter windows ---------------- */
function scatterWin(id: string, l: HTMLElement, r: HTMLElement) {
  const spec = scatterSpec(id, `wsc-${id}`);
  if (typeof spec === 'string') { l.innerHTML = P.waitHtml(spec); return }
  l.innerHTML = `<div class="fw-sbar">${search('ws:' + id)}</div><div class="schost big" id="wsc-${id}"></div>`;
  const host = $('.schost', l) as HTMLElement;
  // zoomed, the table lists the stocks in the chart's view (UI-ENHANCE-BATCH item 4, the user 2026-12-12: as Broker P&L's
  // Depth vs size); the full view lists them all again; the page's card never changes with it
  let onView: (v: Set<string> | null) => void = () => {};
  requestAnimationFrame(() => drawScatter(host, { ...spec, onView: v => onView(v) }));
  const inp = l.querySelector('input') as HTMLInputElement;
  inp.onkeydown = e => { if (e.key === 'Escape' && inp.value) { e.stopPropagation(); inp.value = ''; scatterPeek(host, null); inp.classList.remove('bad') } if (e.key !== 'Enter') return; const q = inp.value.trim().toUpperCase(); const d = spec.dots.find(x => x.t === q) ?? spec.dots.find(x => matches(q, x.t)); const ok = !!d && scatterPeek(host, d.t); inp.classList.toggle('bad', !ok); inp.title = ok ? '' : W.noMatch(inp.value) };
  const b = C.base(), dotsT = new Set(spec.dots.map(d => d.t)), g = C.group();
  const rows: P.Item[] = b.stocks.filter(s => dotsT.has(s.t)).map(s => ({ s, v: 0, txt: '', x: {} }));
  let cols: Col<P.Item>[];
  if (id === 'f4') { for (const x of rows) { const z = g.z(x.s); x.v = g.net(x.s, '5') as number; x.txt = rp(x.v, true); Object.assign(x.x, { nv: g.nv(x.s, '5'), r5: x.s.r5, size: x.s.size, z: z.z, p: z.p }) }
    cols = [P.colT, P.colS, P.colClose(76), { k: 'v', label: 'Net 5D', w: 100, get: x => x.v, html: x => `<td class="${cls(x.v)}">${esc(x.txt)}</td>` },
      num2('nv', 'Net ÷ value', v => pctNz(v)), num2('r5', 'Return 5D', v => pctNz(v), true), num2('size', W.table.size, v => rp(v)), num2('z', 'z 5D', v => snum(v, 2)), num2('p', 'Pctl 5D', v => int(v))] }
  else if (id === 'p5') { const n = +S.w.p5, d = g.daily(); for (const x of rows) { const a = typeof d === 'string' ? undefined : d.get(x.s.t), E = typeof d === 'string' ? -1 : endIdx(d.dates, b.brokerDate); x.v = g.nv(x.s, String(n)) as number; x.txt = pctNz(x.v); Object.assign(x.x, { k: a ? a.slice(E - n + 1, E + 1).filter(v => fin(v) && v > 0).length : null, net: g.net(x.s, String(n)) }) }
    const wl = C.wLabel(String(n));
    cols = [P.colT, P.colS, num2('k', `Buy days of ${n}`, v => int(v)), num2('net', `Net ${wl}`, v => rp(v, true), true), { k: 'v', label: `Net ÷ value ${wl}`, w: 108, get: x => x.v, html: x => `<td class="${cls(x.v)}">${esc(x.txt)}</td>` }] }
  else { for (const x of rows) { const d = spec.dots.find(y => y.t === x.s.t)!; x.v = Math.pow(10, d.y); x.txt = times(x.v); Object.assign(x.x, { sh: d.x }) }
    cols = [P.colT, P.colS, num2('sh', 'Share of value', v => pctNz(v, 1, false)), { k: 'v', label: '× own 1Y avg', w: 100, get: x => x.v, html: x => `<td>${esc(x.txt)}</td>` }] }
  r.innerHTML = `<div class="fw-tt"><div><b class="fw-tn">${esc(W.table.t.split(' ·')[0])}s on the chart</b><span class="fw-ts">${rows.length}</span></div>${search('w:' + id)}</div><div class="fw-tab"></div>`;
  const tv = drawTable($('.fw-tab', r) as HTMLElement, { id: 'w:' + id, cols, rows, key: x => x.s.t, name: x => x.s.name, rowH: 36, empty: W.noRows, base: [{ k: 'v', dir: id === 'f4' && visitor() ? 1 : -1 }] }, pick);
  let inView: Set<string> | null = null;
  const shown = () => (inView ? rows.filter(x => inView!.has(x.s.t)) : rows);
  onView = v => {
    inView = v; tv.update(shown());
    ($('.fw-ts', r) as HTMLElement).textContent = v ? W.win.inView(shown().length, rows.length) : String(rows.length);
  };
  bindSearch(r, 'w:' + id, () => tv.update(shown()));
}
const num2 = (k: string, label: string, f: (v: any) => string, colour = false): Col<P.Item> => ({ k, label, w: 92, get: r => r.x[k] as any, html: r => `<td class="${colour ? cls(r.x[k] as Num) : ''}">${esc(f(r.x[k]))}</td>` });

/* ---------------- p1 and b1 ---------------- */
/* a day clicked on the chart selects its row in the table (scrolled into view) and a row clicked marks its day on the chart
   (CHART_INTERACTIONS.md C6, UI_TABLES_LAYOUT.md T6; EXEC-UI-CONSISTENCY 3A); again clears it */
const dayLink = (sid: string, tv: () => { select(reveal?: boolean): void } | null) => ({
  chart: { sel: () => WS.day, pick: (d: string | null) => { WS.day = d; tv()?.select(true) } },
  table: { sel: () => WS.day, pick: (d: string) => { WS.day = WS.day === d ? null : d; tv()?.select(); sessMark(sid) } },
});
function p1Win(l: HTMLElement, r: HTMLElement) {
  const d = p1Data(); if (typeof d === 'string') { l.innerHTML = P.waitHtml(d); return }
  l.innerHTML = `${tiles(d.tl)}<div class="sess big" id="wss-p1"></div>`; fitTiles(l);   // RF15: the card's tiles (cards.ts tiles)
  let tv: ReturnType<typeof drawTable> | null = null; const link = dayLink('wp1', () => tv);
  requestAnimationFrame(() => drawSessions($('#wss-p1', l) as HTMLElement, { id: 'wp1', dates: d.dates, bars: [{ name: 'Net', v: d.net }], sides: [W.p1.legend.buy, W.p1.legend.sell], right: { name: W.p1.legend.run, v: d.runL, color: 'var(--navy)', fmt: v => rpAxis(v) }, extra: { name: 'IHSG', v: d.ih, color: 'var(--c3)', fmt: v => int(v) }, barFmt: v => rp(v, true), day: link.chart }));
  const rows = d.dates.map((dt, i) => ({ d: dt, net: d.net[i], share: d.ser.share[d.a + i], buy: d.ser.buy[d.a + i], run: d.runL[i] }));
  r.innerHTML = '<div class="fw-tab"></div>';
  tv = drawTable($('.fw-tab', r) as HTMLElement, { id: 'w:p1', rows, key: x => x.d, rowH: 36, empty: W.noRows, base: [{ k: 'd', dir: -1 }], ...link.table, cols: [
    { k: 'd', label: W.p1.cols.d, l: true, text: true, w: 110, get: x => x.d, html: x => `<td class="l">${esc(dDay(x.d))}</td>` },
    { k: 'net', label: W.p1.cols.net, w: 104, get: x => x.net, html: x => `<td class="${cls(x.net)}">${rp(x.net, true)}</td>` },
    { k: 'share', label: W.p1.cols.share, w: 96, get: x => x.share, html: x => `<td>${pctNz(x.share, 1, false)}</td>` },
    { k: 'buy', label: W.p1.cols.buy, w: 104, get: x => x.buy, html: x => `<td>${rp(x.buy)}</td>` },
    { k: 'run', label: W.p1.cols.run, w: 110, get: x => x.run, html: x => `<td class="${cls(x.run)}">${rp(x.run, true)}</td>` }] }, () => {});
}
function b1Win(l: HTMLElement, r: HTMLElement) {
  const d = b1Data(); if (typeof d === 'string') { l.innerHTML = P.waitHtml(d); return }
  l.innerHTML = `${tiles(d.tl)}<div class="sess big" id="wss-b1"></div>`; fitTiles(l);
  let tv: ReturnType<typeof drawTable> | null = null; const link = dayLink('wb1', () => tv);
  requestAnimationFrame(() => drawSessions($('#wss-b1', l) as HTMLElement, { id: 'wb1', dates: d.dates, bars: [{ name: W.b1.legend.nego, v: d.nego, color: 'var(--navy)' }, { name: W.b1.legend.cash, v: d.cash, color: 'var(--c3)' }], right: { name: W.b1.legend.ihsg, v: d.ih, color: 'var(--text-2)', fmt: v => int(v) }, barFmt: v => rp(v), day: link.chart }));
  const rows = d.dates.map((dt, i) => ({ d: dt, nego: d.nego[i], cash: d.cash[i], reg: d.reg[i], sh: d.share[i] }));
  r.innerHTML = '<div class="fw-tab"></div>';
  tv = drawTable($('.fw-tab', r) as HTMLElement, { id: 'w:b1', rows, key: x => x.d, rowH: 36, empty: W.noRows, base: [{ k: 'd', dir: -1 }], ...link.table, cols: [
    { k: 'd', label: W.b1.cols.d, l: true, text: true, w: 110, get: x => x.d, html: x => `<td class="l">${esc(dDay(x.d))}</td>` },
    { k: 'nego', label: W.b1.cols.nego, w: 100, get: x => x.nego, html: x => `<td>${rp(x.nego)}</td>` },
    { k: 'cash', label: W.b1.cols.cash, w: 100, get: x => x.cash, html: x => `<td>${rp(x.cash)}</td>` },
    { k: 'reg', label: W.b1.cols.reg, w: 110, get: x => x.reg, html: x => `<td>${rp(x.reg)}</td>` },
    { k: 'sh', label: W.b1.cols.share, w: 100, get: x => x.sh, html: x => `<td>${pctNz(x.sh, 1, false)}</td>` }] }, () => {});
}

/* ---------------- p2 and p3: a sector's stocks (D-23: the card and the window both list it; the Universe is the filter bar's) ---------------- */
function sectorWin(id: string, l: HTMLElement, r: HTMLElement) {
  const w = S.w[id], d = P.sectorSums(w); if (typeof d === 'string') { l.innerHTML = P.waitHtml(d); return }
  const lw = Math.max(320, Math.floor(l.getBoundingClientRect().width) - 32);
  if (visitor()) WS.wsec ??= [...d.rows].sort((x, y) => ((y as any).last ?? (y as any).net) - ((x as any).last ?? (x as any).net))[0]?.sec ?? null;
  l.innerHTML = id === 'p2' ? `<div class="p2lg"></div><div class="dblw">${p2Svg(d.rows, lw, WS.wsec)}</div>` : p3Html(id, d.rows, WS.wsec);
  const bind = () => l.querySelectorAll<HTMLElement>('[data-sec]').forEach(g => { const go = () => { WS.wsec = g.dataset.sec as string; drawWin() }; g.onclick = go; g.onkeydown = e => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); go() } } });
  // the legend draws the chart again, nothing else (PAGE_PERFORMANCE rule 3)
  if (id === 'p2') p2Legend($('.p2lg', l) as HTMLElement, id, () => { ($('.dblw', l) as HTMLElement).innerHTML = p2Svg(d.rows, lw, WS.wsec); bind() });
  bind();
  if (!WS.wsec) { r.innerHTML = `<div class="lbe">${esc(W.p2.pick)}</div>`; return }
  const g = C.group(), dd = g.daily(), r0 = typeof dd === 'string' ? null : C.winOf(dd.dates, w), E = r0 ? r0[1] : -1, n = r0 ? r0[1] - r0[0] + 1 : 0;
  const rows: P.Item[] = C.liqStocks().filter(s => s.sector === WS.wsec).map(s => {
    const a = typeof dd === 'string' ? undefined : dd.get(s.t), last = sumRange(a, E - n + 1, E), prev = sumRange(a, E - 2 * n + 1, E - n), val = P.regValue(s, w);
    return { s, v: last ?? 0, txt: rp(last, true), x: { prev, ch: fin(last) && fin(prev) ? last - prev : null, nv: fin(last) && fin(val) && val > 0 ? (last / val) * 100 : null } };
  });
  r.innerHTML = `<div class="fw-tt"><div><b class="fw-tn">${esc(W.p2.stocksOf(WS.wsec, C.wLabel(w), rows.length))}</b></div>${search('w:' + id)}</div><div class="fw-tab"></div>`;
  const cols: Col<P.Item>[] = [P.colT, P.colClose(76), { k: 'r1', label: '1D', w: 60, get: x => x.s.r1, html: x => `<td class="${cls(x.s.r1)}">${pctNz(x.s.r1)}</td>` },
    { k: 'v', label: `Net ${C.wLabel(w)}`, w: 100, get: x => x.v, html: x => `<td class="${cls(x.v)}">${esc(x.txt)}</td>` }, ...(id === 'p2' ? [num2('prev', `Net prev. ${C.wLabel(w)}`, v => rp(v, true), true), num2('ch', 'Change', v => rp(v, true), true)] : []), num2('nv', 'Net ÷ value', v => pctNz(v), true)];
  const tv = drawTable($('.fw-tab', r) as HTMLElement, { id: 'w:' + id, cols, rows, key: x => x.s.t, name: x => x.s.name, rowH: 36, empty: W.noRows, base: [{ k: 'v', dir: -1 }] }, pick);
  bindSearch(r, 'w:' + id, () => tv.update());
}

/* ---------------- p6 ---------------- */
function p6Win(l: HTMLElement, r: HTMLElement) {
  l.innerHTML = p6Html(24);
  const f = P.dayFigs(); if (typeof f === 'string') return;
  // RF16 (the user 2026-12-17: "kotak biru bisa di pindah ke kotak merah to ensure good alignment"): the sort note stands in
  // the empty left slot of the search row, centred on the search box; no note line above the table
  r.innerHTML = `<div class="fw-tt mid"><div class="fw-ns"><div class="tnote" hidden></div></div>${search('w:p6')}</div><div class="fw-tab"></div>`;
  const tv = drawTable($('.fw-tab', r) as HTMLElement, { noteIn: $('.fw-ns .tnote', r) as HTMLElement, id: 'w:p6', rows: f.filter(x => x.b20 !== null && fin(x.n20)), key: x => x.s.t, name: x => x.s.name, rowH: 36, empty: W.noRows, base: S.w.p6 === 'buy' ? [{ k: 'b20', dir: -1 }, { k: 'n20', dir: -1 }] : [{ k: 's20', dir: -1 }, { k: 'n20', dir: 1 }], cols: [
    ...spCols('spcons', false).filter(c => ['t', 'ss', 'b20'].includes(c.k)), { k: 's20', label: 'Sell days 20', w: 84, get: x => x.s20, html: x => `<td>${x.s20 === null ? '—' : `${x.s20}/20`}</td>` },
    ...spCols('spcons', false).filter(c => ['streak', 'n20', 'nv20'].includes(c.k))] }, pick);
  bindSearch(r, 'w:p6', () => tv.update());
}

/* ---------------- sp-net and sp-cons: the approved windows ---------------- */
function spWin(id: string, l: HTMLElement, r: HTMLElement) {
  const f = P.dayFigs(WS.who); if (typeof f === 'string') { l.innerHTML = P.waitHtml(f); return }
  let rows = spRows(id, f); if (WS.sec !== 'all') rows = rows.filter(x => x.s.sector === WS.sec);
  const cons = id === 'spcons';
  const ranked = cons ? spRows(id, f).slice().sort((a, b) => (b.n20 as number) - (a.n20 as number)) : [];
  if (!WS.sel || !rows.some(x => x.s.t === WS.sel)) { const top = rows.slice().sort((a, b) => (cons ? (WS.sortK === 'd20' ? (b.n20 as number) - (a.n20 as number) : (b.b20 ?? 0) - (a.b20 ?? 0) || (b.n20 as number) - (a.n20 as number)) : (b.n20 ?? -1e18) - (a.n20 ?? -1e18)))[0]; WS.sel = top?.s.t ?? null }
  r.innerHTML = `<div class="fw-tt"><div><b class="fw-tn">${esc(cons ? W.spcons.tableTitle : W.spnet.tableTitle)}</b><span class="fw-ts">${esc(cons ? W.spcons.sortSub(WS.sortK) : W.spnet.tableSub)}</span></div></div><div class="fw-tab"></div>`;
  const tid = 'w:' + id;
  // the order the window shows is marked on its headers (C1207-E08: the Sort toggle marked none): set when the window
  // opens and when its Sort changes; a header click of the person's own then holds until the next change
  // the toggle's order is the table's base (table.ts marks it on the headers, C1207-E08); a change of the toggle drops a
  // header sort chosen before, so the new base orders the rows (not a second key behind an old choice)
  if (WS.sortSet !== `${id}|${WS.sortK}`) { S.sorts.delete(tid); WS.sortSet = `${id}|${WS.sortK}` }
  const tv = drawTable($('.fw-tab', r) as HTMLElement, { id: tid, cols: spCols(id, false), rows, key: x => x.s.t, name: x => x.s.name, rowH: 36, empty: W.noRows, base: spBase(id, WS.sortK), sel: () => WS.sel, pick: t => { WS.sel = t; tv.select(); stock() } }, () => {});
  const q = document.querySelector('.fw-k input[data-ws="q"]') as HTMLInputElement | null;
  if (q) { S.q.set(tid, q.value); tv.update(); q.oninput = () => { S.q.set('w:' + id, q.value); S.q.set(tid, q.value); tv.update() } }
  const stock = () => {
    const x = f.find(y => y.s.t === WS.sel);
    if (!x) { l.innerHTML = `<div class="lbe">${esc(W.stockChart.none)}</div>`; return }
    const st = cons ? [['Buy days 20', x.b20 === null ? '—' : `${x.b20}/20`], ['Streak', x.streak ? snum(x.streak, 0) : '0'], ['Net buy 20D', rp(x.n20, true)], [W.spcons.rank, W.spcons.rankOf(ranked.findIndex(y => y.s.t === x.s.t) + 1, ranked.length)]]
      : [['Net 1D', rp(x.n1, true)], ['Net 5D', rp(x.n5, true)], ['Net 1M', rp(x.n20, true)], ['Net ÷ value 5D', pctNz(x.nv5)]];
    l.innerHTML = `<div class="cht"><b>${esc(x.s.t)}</b><span>${esc(x.s.name)} · ${esc(x.s.sector)}</span></div><div class="kpis4">${st.map(([a, b]) => `<div class="kpi"><span>${esc(a)}</span><b>${esc(b)}</b></div>`).join('')}</div><div class="sess big" id="wsp"></div>`;
    // the bars, their dates and the closes all come from the window's group (x: P.dayFigs(WS.who)), never the page's
    // group's dates (C1207-E01: 60 nets of a worker group drawn on 41 dates of the page's group)
    const E = x.E, a = Math.max(0, E - 59), dates = x.dates.slice(a, E + 1), net = (x.a ?? []).slice(a, E + 1);
    let run = 0; const runL = net.map(v => (run += fin(v) ? v : 0)), close = C.closesOn(x.s.t, dates) ?? dates.map(() => null);
    requestAnimationFrame(() => drawSessions($('#wsp', l) as HTMLElement, { id: 'wsp', dates, bars: [{ name: 'Net', v: net }], sides: [W.p1.legend.buy, W.p1.legend.sell], right: { name: 'Running total', v: runL, color: 'var(--navy)', fmt: v => rpAxis(v) }, extra: { name: 'Close', v: close, color: 'var(--c3)', fmt: v => price(v) }, barFmt: v => rp(v, true), band: cons ? { n: 20, label: W.stockChart.last20 } : undefined }));
  };
  stock();
}

/* ---------------- b4, b5 and b6: the full tables and the picked stock's non-regular sessions ---------------- */
function nrWin(id: string, l: HTMLElement, r: HTMLElement) {
  const rows = id === 'b4' ? b4Rows() : id === 'b6' ? b6Rows() : b5Rows(); if (typeof rows === 'string') { l.innerHTML = P.waitHtml(rows); return }
  r.innerHTML = `<div class="fw-tt"><div><b class="fw-tn">${esc((id === 'b4' ? W.b4 : id === 'b6' ? W.b6 : W.b5).count(rows.length))}</b></div>${search('w:' + id, id === 'b4' ? W.searchBroker : W.search)}</div><div class="fw-tab"></div>`;
  const keyOf = (x: any) => (id === 'b4' ? (x as NRRow).t : (x as { s: Stock }).s.t);
  const first = id === 'b6' ? (rows as { nr: number }[]).slice().sort((x, y) => Math.abs(y.nr) - Math.abs(x.nr))[0] : rows[0];      // the table's first row
  if (!WS.sel || !(rows as any[]).some(x => keyOf(x) === WS.sel)) WS.sel = first ? keyOf(first) : null;
  const tv = drawTable($('.fw-tab', r) as HTMLElement, { id: 'w:' + id, cols: (id === 'b4' ? b4Cols(false) : id === 'b6' ? b6Cols(false) : b5Cols(false)) as Col<any>[], rows: rows as any[], key: keyOf, name: x => (id === 'b4' ? (x as NRRow).buyers.concat((x as NRRow).sellers).map(y => y.b).join(' ') : (x as { s: Stock }).s.name), rowH: 36, empty: W.noRows, base: id === 'b5' ? [{ k: 'prem', dir: -1 }] : id === 'b6' ? B6_BASE : B4_BASE, baseAt: id === 'b6' ? 'nr' : undefined, sel: () => WS.sel, pick: t => { WS.sel = t; tv.select(); stock() } }, () => {});
  bindSearch(r, 'w:' + id, () => tv.update());
  const stock = () => {
    const t = WS.sel, nr = P.nrRows(); if (!t || typeof nr === 'string') { l.innerHTML = `<div class="lbe">${esc(W.stockChart.none)}</div>`; return }
    const b = C.base(), s = b.stocks[b.byT.get(t) ?? -1], mine = nr.rows.filter(x => x.t === t), E = nr.E, a = Math.max(0, E - 59), dates = nr.sessions.slice(a, E + 1);
    const per = nrPerSession(mine, dates), win = P.nrStocks(S.w[id]), o = typeof win === 'string' ? null : win.m.get(t);
    // the Regular close of the sessions with a row, from the rows themselves: the Nego + Cash tab does not read the 1 MB
    // overview-stocks for a line (C1207-F06, CONTRACT.md 1); the line joins those sessions
    const close = dates.map(d => { const x = mine.find(y => y.d === d); return x?.close ?? null });
    const st = [[`Value ${C.wLabel(S.w[id])}`, rp(o?.v ?? null)], ['Rows', int(o?.rows ?? null)], ['Premium', pctNz(o ? nrPrem(o) : null)], ['Foreign net', rp(o ? nrFNet(o) : null, true)]];
    l.innerHTML = `<div class="cht"><b>${esc(t)}</b><span>${esc(s?.name ?? '')}${s ? ' · ' + esc(s.sector) : ''}</span></div><div class="kpis4">${st.map(([x, y]) => `<div class="kpi"><span>${esc(x)}</span><b>${esc(y)}</b></div>`).join('')}</div><div class="sess big" id="wnr"></div>`;
    requestAnimationFrame(() => drawSessions($('#wnr', l) as HTMLElement, { id: 'wnr', dates, bars: [{ name: 'Nego', v: per.nego, color: 'var(--navy)' }, { name: 'Cash', v: per.cash, color: 'var(--c3)' }], right: { name: W.stockChart.nrClose, v: close, color: 'var(--text-2)', fmt: v => price(v), join: true }, barFmt: v => rp(v) }));
  };
  stock();
}

export { drawBody, dShort };
