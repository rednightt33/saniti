/* EXEC-BROKER-PNL P5: the page (the prototype's renderMain 2397, toolbar 1427, mainTable 1686, the ribbons 2395, the
   router 2433-2460), on the publisher's files (state.ts). No rail of its own (the shell draws it, D-07: the prototype's
   page buttons and its theme button go; the theme follows the shell's key, D-08); the Client filter is dropped (UD118);
   Custom and Alt+B on the main page only with broker_pnl_lab.custom (the beta, UD126). Fixes: D-11 the table's headers
   and rows are reached and used with the keyboard; D-12 one kind of empty state; D-15 the chevron selects its stock;
   D-16 the charts of a drawing are removed before it is replaced; D-17 the layout holds at 1000 px and on a phone. */
import { visitor } from '../../shared/visitor.ts';
import { htmlText } from '../../shared/html-text.ts';
import { pickList, pickSummary } from '../../shared/broker-picker.ts';
import * as M from './model.ts';
import { S, UI, boot, detail, filtTxt, hooks, isDef, loadStock, perLabel, pricesThrough, result, resultShown, retry, retryReturns, resetViews, type Res, type Shown } from './state.ts';
import { bgClose, menuOpen, pinClear, pinSync, pinsFor } from './groups.ts';
import { lwCarry, lwDrop, LWZ } from './lw.ts';
import { basisTag, drawScatter, fwx, invPick, markTop, renderInv, renderTrap, scattersRedraw, scattersSelect, topSeg, wireTop } from './cards.ts';
import { logo } from './logos.ts';
import { openSearch, opensOn, searchClose, searchOpen } from './search.ts';
import { closePicker, cusClose, cusPop, PK_OWNERS, rsEnd, rsHost, rsOpen, rsStart, rsTrack, tkBox, wireTkBox } from './controls.ts';
import { afterPaint, filterHtml, PAGE_FILTERS, wireFilters } from './filters.ts';
import { FW, fwClose, fwDraw, fwEscape, fwGroup, fwOpen, route, winCustom, winStock } from './windows.ts';
import type { PnlApi } from './types.ts';
import { vHolds, vSpan, vWindow } from './view.ts';
import { fitList } from '../../shared/table-fit.ts';
import { phoneFilters } from '../../shared/phone-filters.ts';
import { phoneHead, type PageHead } from '../../shared/phone-head.ts';
import { BEH, W } from './words.ts';
import { ariaSort, clickSort, keysOf, labelHtml, noteHtml, orderBy, roomAttr, type SortKey } from './sort.ts';

const $ = <T extends Element = HTMLElement>(s: string, r: ParentNode = document) => r.querySelector(s) as T | null;
const $$ = <T extends Element = HTMLElement>(s: string, r: ParentNode = document) => [...r.querySelectorAll(s)] as T[];
const esc = M.esc;
const NEXT = '<svg class="ic ic-sm" aria-hidden="true"><use href="#i-next"/></svg>';
const CHEV = (d: 'l' | 'r') => `<svg width="16" height="16" viewBox="0 0 16 16" aria-hidden="true"><path d="${d === 'l' ? 'M10 3L5 8l5 5' : 'M6 3l5 5-5 5'}" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round"/></svg>`;

/* ---------- the header and the filter bar ---------- */
/** what the page says of its data: a short period, the publisher's notes, the stocks whose broker basis is open */
function dataNotes(): string[] {
  const m = S.meta; if (!m) return [];
  const res = result(), per = res.per, short = per && per.preset && per.sessions < (({ '20D': 20, '1M': 21, '3M': 63, '6M': 126 } as Record<string, number>)[per.key] ?? 0);
  // the price date and its note come with the price returns (UD129: the meta's stamp ignores the later prices)
  // check C1207-G04: the stocks whose broker basis is open, named (the publisher's note counts them only)
  const ob = [...(S.u?.open.values() ?? [])].flat(), obNote = ob.length ? [W.basis.note(ob.map(b => `${b.t} ${W.basis.action(b.type, M.fDY(b.ex), b.status)}`).join(', '))] : [];
  const notes = [...(short && per ? [W.notes.short(per.sessions)] : []), ...(Array.isArray(m.notes) ? m.notes : m.notes ? [m.notes] : []), ...obNote, ...S.retNotes].map(String);
  return notes;
}
function pills() {
  const m = S.meta; if (!m) return '';
  const notes = dataNotes();
  const px = pricesThrough();
  return `${px ? `<span class="pill pos" title="${esc(W.pills.pricesTip)}"><span class="dot"></span>${esc(W.pills.prices(M.fDW(px)))}</span>` : ''}<span class="pill warn" title="${esc(W.pills.brokerTip)}"><span class="dot"></span>${esc(W.pills.broker(M.fDW(m.as_of)))}</span>${notes.length ? `<span class="pill dnote" tabindex="0" title="${esc(notes.slice(0, 12).join('\n'))}"><span class="dot"></span>${esc(W.pills.notes(notes.length))}</span>` : ''}`;
}
function toolbar() {
  const F = S.F, changed = (Object.keys(M.DEF) as (keyof M.Filters)[]).some(k => k !== 'per' && k !== 'cus' && !isDef(F, k));
  const res = shown(), note = res.stale ? W.table.stale(res.rows.length, res.label ?? '', perLabel(F)) : res.daily === 'wait' ? W.bar.waitDaily : res.daily === 'failed' ? W.bar.dailyFailed : '';
  // UD188: the brokers chosen that neither traded nor held lots in the period, said once their figures are read
  const gone = !res.stale && res.absent.length ? W.bar.noTrade(F.bcl && res.absent.length === F.brk.length ? pickSummary(M.brkPick(F)) : pickList({ cls: null, sides: [], keys: res.absent })) : '';
  return `<div class="card tb" role="toolbar" aria-label="${W.bar.filters}">
    ${filterHtml(PAGE_FILTERS, F)}
    <span class="sp"></span>${changed ? `<button type="button" class="rst" id="rst">${W.bar.reset}</button>` : ''}
    ${note || gone ? `<div class="nt" role="status">${[note, gone].filter(Boolean).map(x => esc(x)).join(' ')}</div>` : ''}
  </div>`;
}
/** on a phone EDGE's bar draws the head (shared/phone-head.ts) and the filter bar is one row (shared/phone-filters.ts): EXEC-MOBILE-LOOK stage 2 */
let say: (h: PageHead) => void = () => { /* until start */ };
function sayHead() {
  const m = S.meta; if (!m) return;
  const px = pricesThrough(), d = (name: string, iso: string, tone: 'pos' | 'warn') => ({ name, at: W.pills.to(M.fDW(iso)), short: `${name} ${M.fD(iso)}`, tone });
  say({ about: W.page.purpose, dates: [...(px ? [d(W.pills.pricesName, px, 'pos')] : []), d(W.pills.brokerName, m.as_of, 'warn')], notes: dataNotes(), acts: [] });
}
const filterOf = (g: HTMLElement) => (g.querySelector<HTMLElement>('.seg[data-f]')?.dataset.f ?? 'uni') as keyof M.Filters;
const resetFilters = () => { const keep = { per: S.F.per, cus: S.F.cus }; S.F = { ...M.fresh(), ...keep }; render() };
function setF(k: keyof M.Filters, v: unknown) { (S.F as any)[k] = v; if (k === 'per') { for (const z in LWZ) delete LWZ[z]; resetViews() } render() }
function setFs(p: Partial<M.Filters>) { Object.assign(S.F, p); render() }
/** the filter bar's (and the Stocks card head's) controls: the page's filters (filters.ts), Reset, the ticker box */
function bindToolbar(root: HTMLElement) {
  wireFilters(root);
  const r = $('#rst', root); if (r) r.addEventListener('click', resetFilters);
  const tq = $('.tkq[data-pk="tk"]', root); if (tq) wireTkBox(tq, v => setF('tk', v));
}
/** the page's Custom period (beta: broker_pnl_lab.custom). EXEC-REFINE-17DEC RF3 (UD400 "1B"): a period picked with Alt+B
    (`keep`) leaves the page's charts of the whole history where the reader had them (lw.ts lwCarry); the Close and avg cost
    card, which draws only its period, frames the new period (UD423 "B", the user 2026-12-17), as the Custom button does */
function setCustom(r: { from: string; to: string }, keep = false) {
  if (keep) lwCarry(h => !FW || !FW.el.contains(h));
  S.F.per = 'CUS'; S.F.cus = r; for (const z in LWZ) delete LWZ[z]; resetViews(); render(true);
}

/** the result the page shows (state.ts resultShown: the last figures, marked pending, while new ones are read) */
const shown = (): Shown => resultShown('page');

/* ---------- the stock table (prototype 1686-1710; D-11) ---------- */
type Col = { k: string; l: string; c?: string; tip?: string; g?: true; v(r: M.Row): number | string; h(r: M.Row): string };
/** a date kept on one line when its head wraps (9 Nov, not 9 / Nov) */
const nb = (s: string) => s.replace(/ /g, '\u00a0');
/** check C1207-H12: the sizer rows (collapsed, never seen) hold a blank of the logo's size, not its image: their images
    were requested with the rows in view (up to two rows per column) and swapped in again when the logo list arrived */
let SIZING = false;
const SIZER_LOGO = '<span class="slg" style="width:20px;height:20px" aria-hidden="true"></span>';
function mainTable(res: Shown) {
  // check C1207-H03, H04: while new figures are read, the old ones (res.stale), marked pending, under their own period
  const uw = res.mode === 'uw', F = S.F, per = res.per, ret = S.ret, stale = res.stale ?? null, label = stale ? res.label ?? perLabel(F) : perLabel(F);
  const tdn = (v: number, f: (x: number) => string) => (M.fin(v) ? `<td class="${M.cls(v)}">${f(v)}</td>` : '<td class="zero">—</td>');
  const cols: Col[] = [
    { k: 't', l: W.table.cols.t, c: 'l', v: r => r.t, h: r => `<td class="l sk"><div class="stk">${SIZING ? SIZER_LOGO : logo(r.t, 20)}<div class="stn"><span class="sym">${esc(r.t)}</span>${basisTag(r.t, per)}<span class="nmx" title="${esc(r.name)}">${esc(r.name)}</span></div></div></td>` },
    { k: 'ss', l: W.table.cols.ss, c: 'l', v: r => r.sector, h: r => `<td class="l"><span class="secp2" title="${esc(r.sector)}">${esc(r.sector)}</span></td>` },
    { k: 'last', l: W.table.cols.last(nb(M.fD(per?.to))), v: r => r.last, h: r => `<td>${M.fPx(r.last)}</td>` },
    { k: 'chg', l: W.table.cols.chg(label), v: r => (M.fin(r.chg) ? r.chg : -9), h: r => tdn(r.chg, v => M.fPct(v, 1)) },
    { k: 'netL', l: W.table.cols.netL, v: r => r.netL, h: r => `<td class="${M.cls(r.netL)}">${M.fK(r.netL)}</td>` },
    { k: 'netF', l: W.table.cols.netF, tip: W.table.netFTip, v: r => (M.fin(r.netF) ? r.netF : 0), h: r => tdn(r.netF, v => M.fPct(v, 1)) },
    { k: 'corr', l: W.table.cols.corr, tip: W.table.corrTip, v: r => (M.fin(r.corr) ? r.corr : -9), h: r => (M.fin(r.corr) ? `<td>${M.sg(r.corr)}${Math.abs(r.corr).toFixed(2)}</td>` : '<td class="zero">—</td>') },
    { k: 'gCost', l: W.table.cols.gCost, v: r => (M.fin(r.gCost) ? r.gCost : 0), h: r => (M.fin(r.gCost) ? `<td>${M.fPx(r.gCost)}</td>` : '<td class="zero">—</td>') },
    { k: 'gDist', l: W.table.cols.gDist, v: r => (M.fin(r.gDist) ? r.gDist : 9), h: r => (M.fin(r.gDist) ? `<td class="${M.cls(r.gDist)}" style="background:color-mix(in srgb, var(${r.gDist < 0 ? '--red' : '--up'}) ${Math.round(Math.min(1, Math.abs(r.gDist) / 0.3) * 14)}%, transparent)">${M.fPct(r.gDist, 1)}</td>` : '<td class="zero">—</td>') },
    { k: 'unr', l: W.table.cols.unr, v: r => r.unr, h: r => (r.hInv ? `<td class="${M.cls(r.unr)} mt-k">${M.fRp(r.unr)}</td>` : '<td class="zero">—</td>') },
    { k: 'uw', l: W.table.cols.uw, v: r => (r.held ? r.nUW / r.held : 0), h: r => `<td class="${r.nUW ? 'down' : 'zero'}"><span class="uwc">${esc(W.table.of(r.nUW, r.held))}<i style="background:linear-gradient(90deg,var(--red) ${(r.held ? (r.nUW / r.held) * 100 : 0).toFixed(0)}%,var(--sel) 0)"></i></span></td>` },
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
  // T9 (EXEC-UI-CONSISTENCY 1A): the viewer's keys (a column the files no longer give is dropped), else the default order,
  // Unrealized P&L, the largest loss first in the underwater view
  const byK = new Map(cols.map(c => [c.k, c])), base: SortKey[] = [{ k: 'unr', dir: uw ? 1 : -1 }];
  const ks = keysOf(UI.SORT.filter(x => byK.has(x.k)), base);
  const rows = orderBy(res.rows, ks, (r, k) => (byK.get(k) as Col).v(r));
  Object.assign(TB, { base, text: new Set(cols.filter(c => c.c === 'l').map(c => c.k)), cols: new Set(byK.keys()), note: noteHtml(UI.SORT.filter(x => byK.has(x.k)), k => (byK.get(k) as Col).l) });
  // check C1207-H02: the selection moves to the first row only when the new rows are there and leave it out; while the
  // figures are read (pending), when they fail, and when a filter leaves no row, it stays on its stock (it comes back
  // with the rows that hold it)
  if (!stale && !res.waiting && !res.failed && rows.length && (!S.SEL || !rows.some(r => r.t === S.SEL))) S.SEL = rows[0].t;
  // two header rows when the price returns are there: their group names the date they end on
  const grp = cols.filter(c => c.g), two = grp.length > 0;
  const thOf = (c: Col, span: boolean) => `<th${span && two ? ' rowspan="2"' : ''} class="sort ${c.c || ''}${ks.some(x => x.k === c.k) ? ' on' : ''}" data-k="${esc(c.k)}" tabindex="0" aria-sort="${ariaSort(ks, c.k)}" title="${esc(c.tip ? `${c.tip}\n${W.table.sortTip}` : W.table.sortTip)}"${roomAttr(c.l)}>${labelHtml(esc(c.l), ks, c.k)}</th>`;
  const chv = `<th class="chv"${two ? ' rowspan="2"' : ''}><span class="sr">${esc(W.table.open(''))}</span></th>`;
  const th = !two ? `<tr>${cols.map(c => thOf(c, false)).join('')}${chv}</tr>`
    : `<tr>${cols.filter(c => !c.g).map(c => thOf(c, true)).join('')}<th class="grp" colspan="${grp.length}" scope="colgroup" title="${esc(W.table.retGroupTip(M.fDW(ret?.through), M.fDW(ret?.broker ?? S.meta?.as_of)))}">${esc(W.table.retGroup(nb(M.fD(ret?.through))))}</th>${chv}</tr><tr class="r2">${grp.map(c => thOf(c, false)).join('')}</tr>`;
  const wait = res.waiting ? `<tr><td colspan="${cols.length + 1}" class="l es-row" role="status">${esc(res.waiting)}</td></tr>` : null;
  const fail = res.failed ? `<tr><td colspan="${cols.length + 1}" class="l es-row">${esc(res.failed.message)} <button type="button" class="btn sm" id="retryRes">${W.status.retry}</button></td></tr>` : null;
  const hr = two ? 2 : 1, cells = (r: M.Row) => cols.map(c => c.h(r)).join('');
  const rowHtml = (r: M.Row, i: number) => `<tr data-t="${esc(r.t)}" aria-rowindex="${hr + i + 1}" tabindex="${r.t === S.SEL ? 0 : -1}" aria-selected="${r.t === S.SEL}" class="${r.t === S.SEL ? 'on' : ''}"${TB.fit ? ` style="height:${TB.fit}px"` : ''}>${cells(r)}<td class="chv"><button type="button" class="chvb" title="${esc(W.table.open(r.t))}" aria-label="${esc(W.table.open(r.t))}">${NEXT}</button></td></tr>`;
  // the sizer rows (a long table only), collapsed (no height, no paint), so the columns are as wide as the whole table's
  // while its body holds a window of rows; kept while the rows are the same. Two rows: the first holds each column's
  // longest cell, the second its next longest (check C1207-H05: a row per stock with a long cell, up to 34 rows of 18
  // cells, made every filter parse and lay out about 600 cells more, the largest part of its drawing)
  const virt = !fail && !wait && rows.length > VMIN, szKey = cols.map(c => c.k).join(',');
  if (virt && (TB.szRes?.rows !== res.rows || TB.szKey !== szKey)) {
    const txt = (h: string) => htmlText(h).length;          // the text as shown (shared/html-text.ts, ERRORS M625)
    SIZING = true;
    const top2 = cols.map(c => {
      let a = '<td></td>', al = -1, b = '<td></td>', bl = -1;
      for (const r of res.rows) { const h = c.h(r), n = txt(h); if (n > al) { b = a; bl = al; a = h; al = n } else if (n > bl) { b = h; bl = n } }
      return [a, b];
    });
    SIZING = false;
    TB.sz = [0, 1].map(k => `<tr class="vsz" aria-hidden="true">${top2.map(x => x[k]).join('')}<td class="chv"></td></tr>`).join(''); TB.szRes = res; TB.szKey = szKey;
  }
  Object.assign(TB, { rows, html: rowHtml, n: cols.length + 1, virt });
  if (!virt) { TB.a = 0; TB.b = rows.length }
  else { TB.a = Math.max(0, Math.min(TB.a, rows.length - 1)); TB.b = Math.min(rows.length, Math.max(TB.a + VFIRST, TB.b)) }
  const body = fail ?? wait ?? (rows.length ? bodyRows()
    : `<tr><td colspan="${cols.length + 1}" class="l es-row">${W.table.empty} <button type="button" class="lnk" id="rst2">${W.table.resetAll}</button></td></tr>`);
  return `<div class="card" id="stk">${stkHead(rows.length, stale, label)}
   <div class="tbl-wrap"><table class="tbl padat${stale ? ' pend' : ''}" id="mt" aria-label="${W.table.title}" aria-rowcount="${rows.length + hr}"${stale ? ' aria-busy="true"' : ''}><thead${two ? ' class="two"' : ''}>${th}</thead><tbody>${body}</tbody></table></div>
   ${stkFoot()}</div>`;
}
const stkHead = (n: number, stale: string | null = null, label = perLabel(S.F)) => `<div class="card-h"><div class="ttl"><h3>${W.table.title}</h3><span class="ttl-s${stale ? ' pend-s' : ''}">${esc(stale ? W.table.stale(n, label, perLabel(S.F)) : W.table.sub(n, label))}</span><span class="snw">${TB.note}</span></div><span class="grow"></span>${tkBox(S.F.tk)}</div>`;
const stkFoot = () => `<div class="tbl-foot"><span>${W.table.foot}</span>${S.retErr ? `<span class="rtf" role="status">${esc(W.table.retFailed)} <button type="button" class="lnk" id="retryRet">${W.status.retry}</button></span>` : ''}</div>`;

/* ---------- the Stocks table's body by windows of rows (the user 2026-12-06: "untuk sort table juga rada lama, kayak ada
   delay") ---------- */
/* The beta lists 849 stocks: a body of every row took about 300 ms to lay out after each sort and each filter. A table of
   more than VMIN rows holds the rows in view and VOVER more each way, between two spacer rows of the height of the rows
   left out, and the sizer rows that keep the columns as wide as the whole table's (mainTable). Scrolling draws the next
   window when the view nears its edge; a row asked for (the search, the arrow keys) is drawn first. */
const VMIN = 160, VOVER = 30, VFIRST = 60;
const TB = { rows: [] as M.Row[], html: (_r: M.Row, _i: number) => '', n: 1, virt: false, a: 0, b: 0, rh: 41, sz: '', szRes: null as Res | null, szKey: '',
  base: [] as SortKey[], text: new Set<string>(), cols: new Set<string>(), note: '', fit: null as number | null };
/** a row's height as drawn: the height the fit gave the rows (UD441 A, fitTable), else their natural height as measured */
const rowH = () => TB.fit ?? TB.rh;
const spacer = (k: number, at: 'a' | 'b') => (k > 0 ? `<tr class="vsp" data-sp="${at}" aria-hidden="true"><td colspan="${TB.n}" style="height:${k * rowH()}px"></td></tr>` : '');
function bodyRows() {
  const out: string[] = [];
  for (let i = TB.a; i < TB.b; i++) out.push(TB.html(TB.rows[i], i));
  return TB.virt ? TB.sz + spacer(TB.a, 'a') + out.join('') + spacer(TB.rows.length - TB.b, 'b') : out.join('');
}
/** the rows the table box and the window show now: [first, last) */
function vRange(): [number, number] | null {
  const tw = $('#stk .tbl-wrap', view), first = $('#mt tbody tr[data-t]', view) as HTMLElement | null;
  if (!tw || !first || !TB.virt) return null;
  if (TB.fit === null) TB.rh = first.offsetHeight || TB.rh;
  const r = tw.getBoundingClientRect(), rh = rowH();
  return vSpan(Math.max(r.top, 0), Math.min(r.bottom, innerHeight), first.getBoundingClientRect().top - TB.a * rh, rh, TB.rows.length);
}
/** the body drawn again when the rows in view are not all drawn (`force`: always; `at`: a row that must be drawn) */
function vPaint(force = false, at = -1) {
  if (!TB.virt) return;
  const rh0 = rowH(), rg = vRange(); if (!rg) return;
  if (rowH() !== rh0) force = true;
  let [f, l] = rg;
  if (at >= 0 && (at < f || at >= l)) { f = Math.max(0, at - 10); l = Math.min(TB.rows.length, at + 10) }
  if (!force && vHolds(TB.a, TB.b, f, l)) return;
  [TB.a, TB.b] = vWindow(f, l, TB.rows.length, VOVER, VFIRST);
  const tb = $('#mt tbody', view); if (!tb) return;
  const ft = ((document.activeElement as HTMLElement | null)?.closest?.('#mt tbody tr[data-t]') as HTMLElement | null)?.dataset.t;
  tb.innerHTML = bodyRows();
  if (ft) ($(`#mt tbody tr[data-t="${CSS.escape(ft)}"]`, view) as HTMLElement | null)?.focus({ preventScroll: true });
}
let vRaf = 0;
const vScroll = () => { if (!vRaf) vRaf = requestAnimationFrame(() => { vRaf = 0; vPaint() }) };
/* UD441 "A" (the user 2026-12-18; ERRORS M898, found by FOLLOW-P's KNOWN SLOP probe: KS-03, UI_TABLES_LAYOUT T2): the table
   box took the height its card left it (.dg1 .tbl-wrap a flex share, broker_pnl.css; the card as tall as the window, sizeTable),
   so its foot fell inside a row (10 px at 1152 x 720, 21 px at 800 px high, 25 px with the sideways scrollbar shown) whenever
   the rows did not all fit: at every size with the beta's 849 stocks. It now shows the header and whole rows: the room as laid
   out, less a sideways scrollbar, the rows grown (at most 1.5 times, on the layout's grid) to fill it, by the shared helper's
   windowed form (shared/table-fit.ts fitList: `total` the table's rows, `setRow` the drawn rows' height, the spacers following
   it). A table whose rows all fit keeps them as they are. Again after each drawing (a filter, new figures, a resize), each sort
   and the Stocks row opened. */
/** the rows' height the fit asks for (null: their natural height): the drawn rows and the two spacers take it, the box keeps
    its first row in view */
function setRowH(v: number | null) {
  if (v === TB.fit) return;
  const tw = $('#stk .tbl-wrap', view) as HTMLElement | null, old = rowH(), at = tw && old ? tw.scrollTop / old : 0;
  TB.fit = v;
  const trs = $$('#mt tbody tr[data-t]', view);
  trs.forEach(r => (r.style.height = v ? v + 'px' : ''));
  if (v === null && trs[0]) TB.rh = trs[0].offsetHeight || TB.rh;
  const rh = rowH();
  $$('#mt tbody tr.vsp', view).forEach(s => { (s.firstElementChild as HTMLElement).style.height = (s.dataset.sp === 'a' ? TB.a : TB.rows.length - TB.b) * rh + 'px' });
  if (tw && at > 0) tw.scrollTop = at * rh;
}
function fitTable() {
  const tw = $('#stk .tbl-wrap', view) as HTMLElement | null;
  if (!tw) return;
  // a waiting, failed or empty table (one line of its own): its natural height, the box as the layout gives it
  if (!$('#mt tbody tr[data-t]', view)) { TB.fit = null; tw.style.height = tw.style.maxHeight = tw.style.flex = ''; return }
  fitList(tw, { rows: 'tbody tr[data-t]', setRow: setRowH, total: TB.rows.length });
  vPaint();
}
/** a row of the table by ticker, drawn first when the window left it out */
function rowEl(t: string): HTMLElement | null {
  const q = () => $(`#mt tbody tr[data-t="${CSS.escape(t)}"]`, view) as HTMLElement | null;
  const row = q(); if (row || !TB.virt) return row;
  const i = TB.rows.findIndex(r => r.t === t); if (i < 0) return null;
  vPaint(true, i); return q();
}
/* ---------- the collapsible rows (the Screener's rail ribbon) ---------- */
const ROWS: Record<string, () => [string, number, string]> = {
  charts: () => [W.ribbon.charts, 3, W.ribbon.cards],
  stocks: () => [W.ribbon.stocks, shown().rows.length, W.ribbon.stocksUnit],
};
/** a rail's button (its chevron, label, count and, shut, what it hides) */
function crlInner(k: string) {
  const shut = UI.COLL[k], [label, n, unit] = ROWS[k]();
  return `${CHEV(shut ? 'r' : 'l')}<span class="rl">${esc(label)}</span><span class="rc">${n}</span>${shut ? `<span class="rh">${esc(W.ribbon.hidden(n, unit))}</span>` : ''}`;
}
/** a row and its rail; its body is always there, a shut row hides it (a collapse is a class, not a drawing) */
function crow(k: string, body: string) {
  const shut = UI.COLL[k], label = ROWS[k]()[0];
  return `<div class="crow${shut ? ' shut' : ''}" data-row="${k}"><button type="button" class="crl" data-c="${k}" aria-expanded="${!shut}" title="${esc(shut ? W.ribbon.show(label.toLowerCase()) : W.ribbon.hide(label.toLowerCase()))}">${crlInner(k)}</button>${body}</div>`;
}
let view: HTMLElement;
function statusHtml() {
  if (S.status === 'loading') return `<div class="es-wrap"><div class="card es-card" role="status" aria-live="polite"><div class="es-skel"><i></i><i></i><i></i></div><h2>${W.status.loading}</h2></div></div>`;
  if (S.status === 'empty') return `<div class="es-wrap"><div class="card es-card" role="status"><h2>${W.status.empty}</h2><p>${W.status.emptySub}</p><button class="btn sm es-retry" type="button">${W.status.retry}</button></div></div>`;
  return `<div class="es-wrap"><div class="card es-card es-error" role="alert"><h2>${W.status.failed}</h2><p>${esc(S.error?.message || W.err.unavailable)}</p><button class="btn sm es-retry" type="button">${W.status.retry}</button></div></div>`;
}
/* ---------- the page: a full drawing for new data or new filters ---------- */
/** the charts row was shut when it had something new to draw: it is drawn when it opens */
let chartsStale = false;
function renderMain(keepScroll = false) {
  const res = shown(), uw = res.mode === 'uw';
  // a new filter or period shows the table from its top (patchMain scrolls it there): its body is drawn from the first row
  if (!keepScroll) { TB.a = 0; TB.b = 0 }
  // the table's order decides the first selection (prototype 1704)
  const tableHtml = mainTable(res);
  if (UI.INVT !== S.SEL) { UI.INVSEL = null; UI.INVHIDE.clear(); UI.INVT = S.SEL }
  if ($('#stk', view) && $('#sc', view)) { patchMain(res, tableHtml, keepScroll); return }
  // the table box's own scroll (sideways at a narrow width, down a long list) is kept across a drawing
  const tw0 = $('#stk .tbl-wrap', view), keep = keepScroll && tw0 ? [tw0.scrollLeft, tw0.scrollTop] : null;
  lwDrop(view);
  view.innerHTML = `
  <div class="frz"><div class="head" data-page-head><div><h1>${W.page.title}</h1><p class="muted">${W.page.purpose}</p></div><div class="rt">${pills()}</div></div>
  ${toolbar()}</div>
  ${crow('charts', `<div class="rowA">
    <section class="card tc" id="trap" aria-label="${W.trap.title}"></section>
    <section class="card brp inv" id="invc" aria-label="${W.inv.titleNone}"></section>
    <section class="card brp" id="depth" aria-label="${uw ? W.scatter.uw : W.scatter.pf}"><div class="card-h"><div class="ttl"><h3>${uw ? W.scatter.uw : W.scatter.pf}</h3><span class="ttl-s">${uw ? W.scatter.uwSub : W.scatter.pfSub}</span></div><span class="pctl">${topSeg(uw)}</span>${fwx('depth', W.scatter.expand)}</div>
      <div class="cbody"><div class="cv" id="sc"></div><div class="cnote" id="scn"></div></div></section>
  </div>`)}
  ${crow('stocks', `<div class="dg1">${tableHtml}</div>`)}`;
  bindToolbar(view);
  wireTop(view);
  $$('.crl', view).forEach(b => b.addEventListener('click', () => toggleRow(b.dataset.c as string)));
  drawCharts(res);
  const tw = $('#stk .tbl-wrap', view) as HTMLElement;
  if (tw) {
    if (keep) { tw.scrollLeft = keep[0]; tw.scrollTop = keep[1] }
    // the ticker column stays at the left while the table scrolls sideways; a line marks its edge then
    const edge = () => tw.classList.toggle('sx', tw.scrollLeft > 0); edge(); tw.addEventListener('scroll', edge, { passive: true });
    tw.addEventListener('scroll', vScroll, { passive: true });
    wireTable(tw);
  }
  wireStk();
  sizeTable(); vPaint(); fitTable();
}
/** the Stocks card's own buttons (Try again of the figures and of the returns, Reset filters of an empty table) */
function wireStk() {
  const rr = $('#retryRes', view); if (rr) rr.onclick = () => { for (const k of [...S.files.keys()]) if (S.files.get(k)?.err) S.files.delete(k); for (const k of [...S.custom.keys()]) if (S.custom.get(k)?.err) S.custom.delete(k); S.version++; render() };
  const rt = $('#retryRet', view); if (rt) rt.addEventListener('click', () => void retryReturns());
  const r2 = $('#rst2', view); if (r2) r2.addEventListener('click', e => { e.preventDefault(); S.F = M.fresh(); render() });
}
/** new figures on the page already drawn (a filter, a data arrival): its parts replaced in place, the table in its box
    (its body a window of rows), the charts drawn only when what they show changed (drawCharts' `light`); the toolbar,
    the cards' frames and the scroll stay (the user 2026-12-06: the filters felt slow, 849 rows) */
function patchMain(res: Res, tableHtml: string, keepScroll: boolean) {
  const uw = res.mode === 'uw', tpl = document.createElement('template');
  ($('.frz .rt', view) as HTMLElement).innerHTML = pills();
  const tb = $('.frz .tb', view) as HTMLElement; tpl.innerHTML = toolbar(); const ntb = tpl.content.firstElementChild as HTMLElement; tb.replaceWith(ntb); bindToolbar(ntb);
  const dp = $('#depth', view) as HTMLElement, dh = $(':scope > .card-h', dp) as HTMLElement;
  if (dp.getAttribute('aria-label') !== (uw ? W.scatter.uw : W.scatter.pf)) {
    dp.setAttribute('aria-label', uw ? W.scatter.uw : W.scatter.pf);
    tpl.innerHTML = `<div class="card-h"><div class="ttl"><h3>${uw ? W.scatter.uw : W.scatter.pf}</h3><span class="ttl-s">${uw ? W.scatter.uwSub : W.scatter.pfSub}</span></div><span class="pctl">${topSeg(uw)}</span>${fwx('depth', W.scatter.expand)}</div>`;
    const nh = tpl.content.firstElementChild as HTMLElement; dh.replaceWith(nh); wireTop(nh);
  }
  // the Stocks card: its head (the count, the ticker picker), the table in its box, its foot
  const stk = $('#stk', view) as HTMLElement, tw = $('.tbl-wrap', stk) as HTMLElement;
  tpl.innerHTML = tableHtml; const ns = tpl.content.firstElementChild as HTMLElement;
  ($(':scope > .card-h', stk) as HTMLElement).replaceWith($(':scope > .card-h', ns) as HTMLElement);
  ($('#mt', tw) as HTMLElement).replaceWith($('#mt', ns) as HTMLElement);
  ($(':scope > .tbl-foot', stk) as HTMLElement).replaceWith($(':scope > .tbl-foot', ns) as HTMLElement);
  bindToolbar($(':scope > .card-h', stk) as HTMLElement); wireStk();
  if (!keepScroll) tw.scrollTop = 0;
  $$('.crl', view).forEach(b => { b.innerHTML = crlInner(b.dataset.c as string) });
  drawCharts(res, true);
  // check C1207-H05: the body mainTable drew already holds the rows in view (a new filter starts at the top, renderMain):
  // drawn again only when it does not (a second parse of the whole window was a fifth of the drawing)
  sizeTable(); vPaint(); fitTable();
}
/** the stocks row fills the window under the frozen header on a wide screen (the table alone since 2026-12-05) */
function sizeTable() {
  const dg = $('.dg1', view), fz = $('.frz', view);
  if (dg && fz) dg.style.height = innerWidth > 1000 ? Math.max(480, innerHeight - fz.offsetHeight - 16 - parseFloat(getComputedStyle(view).paddingBottom)) + 'px' : '';
}
/** the Charts row: the scatter and the selected stock's cards (none while the row is shut: drawn when it opens) */
/** what the scatter and the cards showed when last drawn: a light drawing (new figures) skips a chart whose own data
    did not change (an Accumulation filter keeps the selected stock's cards; a Show filter that keeps the same stocks and
    figures keeps the scatter) */
const SIG = { sc: '', cd: '' };
/** the theme a chart was drawn in: the cards' lightweight charts take their colours when created (lw.ts cssv), so a chart
    kept by a light drawing after a theme change would keep the old theme's colours (the user 2026-12-06: light, dark,
    light again left the cost card dark); the theme is part of every kept chart's signature */
const themeSig = () => document.documentElement.dataset.theme ?? '';
function drawCharts(res: Shown = shown(), light = false) {
  if (UI.COLL.charts) { chartsStale = true; return }
  chartsStale = false;
  // check C1207-H03, H04: the scatter and the cards keep the figures shown, marked pending, while new ones are read
  $('.rowA', view)?.classList.toggle('pend', !!res.stale);
  const sc = $('#sc', view), scn = $('#scn', view); if (!sc || !scn) return;
  const sig = res.waiting ?? res.failed?.message ?? `${themeSig()}|${res.mode}|${UI.TOP}|${res.rows.map(r => `${r.t}:${r.val}:${r.dpt}:${r.n}`).join(',')}`;
  if (!light || sig !== SIG.sc || !$(':scope > svg', sc)) {
    SIG.sc = sig;
    if (res.waiting || res.failed) { $(':scope > svg', sc)?.remove(); scn.textContent = res.waiting ?? '' }
    // the chosen stock's guides and its figures on both axes, as in the window (C6a; the user 2027-01-02: "selected state untuk 1 ... berlaku live dan beta")
    else drawScatter(sc, res.rows, res.mode, scn, { cross: true });
  } else scattersSelect();
  // a light drawing shows the table and the scatter first; the cards (two charts) a frame later
  if (light) afterPaint(() => drawCards(shown(), true)); else drawCards(res);
}
/** the selected stock's two cards (the cost card and the inventory card) */
function drawCards(res: Res = shown(), light = false) {
  if (UI.COLL.charts) { chartsStale = true; return }
  const trap = $('#trap', view), inv = $('#invc', view); if (!trap || !inv) return;
  // the period's figures still coming (or not readable): the cards say so, never "no stock" (D-12)
  const note = res.waiting ?? res.failed?.message ?? null;
  const F = S.F, per = res.per, d0 = S.SEL ? S.stocks.get(S.SEL) : null;
  const sig = note ?? `${themeSig()}|${S.version}|${S.SEL}|${per?.from}|${per?.to}|${F.typ}|${F.st}|${F.beh}|${F.brk.join(',')}|${d0?.v ? 'v' : d0?.err ? 'e' : ''}`;
  if (light && sig === SIG.cd && trap.firstElementChild) return;
  SIG.cd = sig;
  if (note) { for (const [el, h] of [[trap, W.trap.title], [inv, W.inv.titleNone]] as [HTMLElement, string][]) { (el as HTMLElement & { _lwc?: { remove(): void } | null })._lwc?.remove(); el.innerHTML = `<div class="card-h"><h3>${esc(h)}</h3></div><div class="tc-empty" role="status">${esc(note)}</div>` } return }
  const r = res.rows.find(x => x.t === S.SEL) ?? null, d = r ? detail(r.t) : null;
  renderTrap(trap, r, d); renderInv(inv, r, d);
  wireCards();
}
/** the buttons inside the cards: Try again for a stock that could not be read, the selected stock's Terminal (D-07: its
    button sits in the cost card's head since the side panel went, 2026-12-05) */
function wireCards() {
  $$('[data-retry-stock]', view).forEach(b => (b.onclick = () => retry('stocks', S.SEL as string)));
  const ot = $('#openT', view); if (ot) ot.onclick = () => S.api.nav('terminal', S.SEL as string);
}
/** the table's clicks and keys, on its box (the table inside may be drawn again: a sort) */
function wireTable(tw: HTMLElement) {
  const sortBy = (k: string) => { UI.SORT = clickSort(UI.SORT.filter(x => TB.cols.has(x.k)), TB.base, k, TB.text.has(k)); redrawTable(); ($(`#mt th[data-k="${CSS.escape(k)}"]`, view) as HTMLElement)?.focus() };
  // a row pressed: its stock's data is asked for at once, a click's worth before the click (the user 2026-12-06: "klik
  // ticker ... lama munculnya chart"); the click asks for the same stock (only a press dragged away reads one not opened)
  tw.addEventListener('pointerdown', e => { const tr = (e.target as HTMLElement).closest('#mt tbody tr[data-t]') as HTMLElement | null; if (tr && e.button === 0) loadStock(tr.dataset.t as string) });
  tw.addEventListener('click', e => {
    const tg = e.target as HTMLElement, th = tg.closest('#mt th.sort') as HTMLElement | null;
    if (th) { sortBy(th.dataset.k as string); return }
    const tr = tg.closest('#mt tbody tr[data-t]') as HTMLElement | null; if (!tr) return;
    const t = tr.dataset.t as string;
    if (tg.closest('.chvb')) { setSel(t); fwOpen('stock', t); return }
    setSel(t);
  });
  tw.addEventListener('keydown', e => {
    const tg = e.target as HTMLElement;
    if (tg.matches('#mt th.sort') && (e.key === 'Enter' || e.key === ' ')) { e.preventDefault(); sortBy(tg.dataset.k as string); return }
    if (!tg.matches('#mt tbody tr[data-t]')) return;
    const t = tg.dataset.t as string;
    if (e.key === 'Enter') { e.preventDefault(); setSel(t); fwOpen('stock', t); return }
    if (e.key === ' ') { e.preventDefault(); setSel(t, true); return }
    // by the table's order, not the next element: a long table's body holds a window of its rows
    if (e.key === 'ArrowDown' || e.key === 'ArrowUp') { e.preventDefault(); const i = TB.rows.findIndex(r => r.t === t), n = TB.rows[i + (e.key === 'ArrowDown' ? 1 : -1)]; if (i >= 0 && n) setSel(n.t, true) }
  });
}

/* ---------- the light updates: a view-state change draws only what shows it (the user 2026-12-06) ---------- */
/** the table drawn again in its box (a sort): its scroll and the page around it stay */
function redrawTable() {
  const old = $('#mt', view); if (!old) return;
  const tpl = document.createElement('template'); tpl.innerHTML = mainTable(shown());
  const nt = tpl.content.querySelector('#mt'); if (nt) old.replaceWith(nt);
  const sn = $('#stk .snw', view); if (sn) sn.innerHTML = TB.note;
  vPaint(); fitTable();                // the sort's note in the card's head can take a line: the room is measured again
}
/** a stock selected (a row, a dot, a window's row, the search): its row's mark, the scatters' marker, its cards, and a
    window that shows the selected stock; the table and the scatter are not drawn again. `focus`: the row takes the focus
    (the keyboard's place); `reveal`: the table scrolls to the row (the search) */
export function setSel(t: string, focus = false, reveal = focus) {
  if (!t) return;
  const prev = S.SEL; S.SEL = t;
  if (UI.INVT !== S.SEL) { UI.INVSEL = null; UI.INVHIDE.clear(); UI.INVT = S.SEL }
  $$('#mt tbody tr.on', view).forEach(tr => { if (tr.dataset.t !== t) { tr.classList.remove('on'); tr.setAttribute('aria-selected', 'false'); tr.tabIndex = -1 } });
  const row = reveal ? rowEl(t) : $(`#mt tbody tr[data-t="${CSS.escape(t)}"]`, view);
  if (row) { row.classList.add('on'); row.setAttribute('aria-selected', 'true'); row.tabIndex = 0; if (reveal) row.scrollIntoView({ block: 'nearest' }); if (focus) row.focus({ preventScroll: !reveal }) }
  scattersSelect();
  if (prev !== t) drawCards();
}
/** EXEC-UI-CONSISTENCY 3A (UI_TABLES_LAYOUT.md T5, T6): a stock picked on a chart (a dot of Depth vs size) selects its row
    and brings it into the table's view, two rows under the header; the table's box scrolls, never the page */
function pickFromChart(t: string) {
  setSel(t);
  const row = rowEl(t), tw = $('#stk .tbl-wrap', view) as HTMLElement | null; if (!row || !tw) return;
  const head = ($('#mt thead', tw) as HTMLElement | null)?.offsetHeight ?? 0, rr = row.getBoundingClientRect(), br = tw.getBoundingClientRect();
  if (rr.top >= br.top + head - 0.5 && rr.bottom <= br.top + tw.clientHeight + 0.5) return;
  const dy = rr.top - br.top - head - 2 * rr.height;
  tw.scrollBy({ top: dy, behavior: Math.abs(dy) > 2 * tw.clientHeight ? 'auto' : 'smooth' });
}
/** a rail clicked: its row shut or opened (a class); the charts drawn when they open with something new */
function toggleRow(k: string) {
  UI.COLL[k] = !UI.COLL[k];
  const row = $(`.crow[data-row="${k}"]`, view), b = row && ($('.crl', row) as HTMLElement); if (!row || !b) return;
  const shut = UI.COLL[k], label = ROWS[k]()[0];
  row.classList.toggle('shut', shut); b.innerHTML = crlInner(k); b.setAttribute('aria-expanded', String(!shut));
  b.title = shut ? W.ribbon.show(label.toLowerCase()) : W.ribbon.hide(label.toLowerCase());
  if (!shut && k === 'charts' && chartsStale) drawCharts();
  if (!shut && k === 'stocks') { sizeTable(); vPaint(); fitTable() }
}
/** a stock's data arrived (or Try again): the cards of the selected stock and a window that shows it */
function stockArrived(t: string) {
  if (S.status !== 'ready') return;
  if (t === S.SEL) drawCards();
  if (FW && FW.id !== 'depth' && FW.t === t) fwDraw();
}
/** a group opened or closed: the window tables that list it in place, the cost card when it shows the group as a row */
function groupToggled(key: string) {
  const [scope, id] = [key.slice(0, key.indexOf(':')), key.slice(key.indexOf(':') + 1)];
  fwGroup(scope, id);
  if (scope === 'trap' && !UI.COLL.charts && $(`#trap .lgh[data-gid="${CSS.escape(id)}"]`, view)) {
    const res = shown(), r = res.rows.find(x => x.t === S.SEL) ?? null;
    renderTrap($('#trap', view) as HTMLElement, r, r ? detail(r.t) : null); wireCards();
  }
}
/** a group made, renamed or removed: the lists that show groups (the cost card, an open window) */
function groupsChanged() { drawCards(); if (FW) fwDraw() }
/** the inventory chart's pick or hidden layers: its card and its window */
function invChanged() {
  const res = shown(), r = res.rows.find(x => x.t === S.SEL) ?? null, inv = $('#invc', view);
  if (inv && !UI.COLL.charts && !res.waiting && !res.failed) { renderInv(inv, r, r ? detail(r.t) : null); wireCards() }
  if (FW?.id === 'inv') fwDraw();
}
/** the scatter's Top N: the scatters alone (the card's and the depth window's) */
function topChanged() { markTop(); scattersRedraw() }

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
  if (S.status !== 'ready') { lwDrop(view); view.innerHTML = statusHtml(); const b = $('.es-retry', view); if (b) b.onclick = () => void boot(S.api); if (FW) fwClose(); return }
  renderMain(keepScroll);
  sayHead();
  if (FW) fwDraw();
  if (keepScroll) view.scrollTop = y;
  if (fk && (document.activeElement === document.body || !document.activeElement)) (document.querySelector(fk) as HTMLElement | null)?.focus({ preventScroll: true });
  document.body.dataset.ready = '1';
}

/* ---------- the ticker search (search.ts; the user 2026-12-06) ---------- */
/** a popover, a menu, Alt+B's picker or a window holds the keyboard: typing does not open the search */
/** a popover, a menu or Alt+B's picker holds the keyboard: typing does not open the search. An open window does not (the
    user 2026-12-06: "kalau kita buka detail stocks, maka kita tidak bisa menggunakan fitur type keyboard untuk search by
    ticker. Saya minta untuk di-enable juga di expandable panel ini") */
const busy = () => searchOpen() || menuOpen() || rsOpen() || !!document.querySelector('.pk,.cusp,.bgm');
/** the search over the page's universe; a pick selects the stock as a row click does (its row in view and focused), or,
    when the filters leave it out of the table, opens its stock window (which shows it whatever the filters). With the
    stock window open, a pick switches the window to that stock and selects it on the page */
function openPalette(seed: string) {
  const u = S.u; if (!u) return;
  const listed = new Set(shown().rows.map(r => r.t));
  openSearch(seed, {
    stocks: [...u.info.values()].map(i => ({ t: i.t, name: i.name, sector: i.sector })), listed: t => listed.has(t), logo,
    pick: t => {
      // an open window takes the pick as its own stock (decision A, the user 2026-12-06: the page is not changed by a
      // window); the page's search (no window open) selects on the page, which the next window follows
      if (FW) { winStock(t); return }
      if (!listed.has(t)) { fwOpen('stock', t); return }
      if (UI.COLL.stocks) toggleRow('stocks');
      setSel(t, true, true);
    },
  });
}
/* ---------- the page's global keys and clicks ---------- */
function wire() {
  addEventListener('pointermove', rsTrack as EventListener, { passive: true });
  document.addEventListener('keydown', e => {
    if (e.key === 'Escape') {
      // one Escape closes one thing: the listener of an open window (shared/expand-window.ts) is not reached by it
      const done = () => { e.preventDefault(); e.stopImmediatePropagation() };
      if (searchClose()) { done(); return }
      if (rsEnd() || cusClose()) { done(); return }
      if (menuOpen()) { bgClose(); done(); return }
      if (document.querySelector('.pk')) { const b = $(PK_OWNERS); closePicker(); b?.focus(); done(); return }
      if (FW) { done(); if (!fwEscape()) fwClose(); return }
      // EXEC-UI-CONSISTENCY 3A (C6): on the page, Escape clears the inventory chart's picked layer, then the cost card's pins
      if (UI.INVSEL) { invPick(null); done(); return }
      if (S.SEL && pinsFor(S.SEL).size) { pinClear(S.SEL); pinSync(); done() }
      return;
    }
    // the ticker search: a letter or a digit typed outside a field, or Ctrl K / ⌘ K (search.ts opensOn)
    const seed = S.status === 'ready' ? opensOn(e, busy()) : null;
    if (seed !== null) { e.preventDefault(); e.stopPropagation(); openPalette(seed); return }
    if (!(e.altKey && e.code === 'KeyB') || e.ctrlKey || e.metaKey) return;
    if ((e.target as HTMLElement)?.closest?.('input,textarea,select')) return;
    const host = rsHost(FW?.el ?? null); if (!host) return;
    e.preventDefault();
    const inWin = !!FW && FW.el.contains(host);
    // the chart's own dates: a stock window's its stock's; a card's (and the cost window's) the selected stock's
    const d = inWin && FW ? detail(FW.t, FW.F) : detail(S.SEL), dates = d?.prep?.dates ?? [];
    if (!dates.length) return;
    rsStart(host, dates, (a, b) => {
      if (inWin) { winCustom(a, b); return }
      const s = M.snapCustom(S.meta?.sessions ?? [], a, b), max = M.mainCustomMax(S.meta?.periods);
      if (!s || !S.canCustom) return;
      if (M.customLen(S.meta?.sessions ?? [], s) <= max) { setCustom(s, true); return }
      // too long for the main page (UD127): the Custom popover opens on the picked dates and says why (still the Alt+B pick)
      const cb = document.querySelector('.seg[data-f="per"] button[data-v="CUS"]') as HTMLElement | null;
      if (cb) cusPop(cb, S.meta?.sessions ?? [], s, r => setCustom(r, true), max, W.cus.tooLong(max));
    });
  }, true);
  document.addEventListener('click', e => {
    const tgt = e.target as HTMLElement;
    if (rsOpen() && !tgt.closest('.rs-ov,.rs-t')) rsEnd();
    if (!tgt.closest('.bgm')) bgClose();
    if (!tgt.closest('.pk')) closePicker();
    if (!tgt.closest('.cusp')) cusClose();
    const b = tgt.closest('.fwx[data-fw]') as HTMLElement | null; if (b) { e.stopPropagation(); fwOpen(b.dataset.fw as string) }
    if (tgt.closest('#stk [data-sclr]')) { UI.SORT = []; redrawTable(); ($('#mt th.sort', view) as HTMLElement | null)?.focus({ preventScroll: true }) }
  });
  let rt = 0;
  addEventListener('resize', () => { clearTimeout(rt); rt = window.setTimeout(() => render(true), 120) });
  addEventListener('hashchange', route);
  view.addEventListener('scroll', vScroll, { passive: true });
  if (document.fonts) document.fonts.ready.then(() => { if (S.status === 'ready') render(true) });
}
export function start(api: PnlApi, el: HTMLElement) {
  view = el; S.api = api;
  say = phoneHead(() => { /* the head has no button of its own */ });
  phoneFilters({ view, bar: '.frz .tb', changed: g => { const k = filterOf(g); return k !== 'per' && !isDef(S.F, k) }, reset: resetFilters });
  hooks.render = (keep?: boolean) => render(!!keep);
  hooks.select = (t: string) => pickFromChart(t); hooks.stock = stockArrived; hooks.group = groupToggled; hooks.groups = groupsChanged;
  hooks.inv = invChanged; hooks.top = topChanged; hooks.setF = setF; hooks.setFs = setFs; hooks.setCustom = setCustom;
  wire();
  return {
    boot: async () => { await boot(api); route() },
    rerender: () => render(true),
  };
}
