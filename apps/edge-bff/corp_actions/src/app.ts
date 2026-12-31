/* EXEC-CORP-ACTION F5: the Corporate Actions page. It reads the publisher's corp_actions-events file through edge-bff
   (src/api.ts) and draws the user's prototype with it: the Events card (searches, Status, Period, the type panel, the table
   sorted by one column, UI_TABLES_LAYOUT.md T9 single) and the History panel of the selected stock with Open in Terminal. Everything that depends on the
   day or on the viewer's choices is computed here (src/model.ts): today's date in WIB, each event's status and which of the
   file's figures its Remarks show. Nothing is kept in the browser's storage but the History panel's fold (RF18) and the Terminal's symbol on Open in Terminal
   (ml.symbol, as every page) and the shared issuer logo list (shared/issuer-logos.ts). */
import { CorpError, readEvents } from './api.ts';
import { sortMark, sortNote } from '../../shared/table-sort.ts';   // T9 multiple (UI-ENHANCE-BATCH 8; was single, UD92)
import { colBorders, type ColBorders } from '../../shared/col-borders.ts';   // UD248: the column borders over the table's height
import { evenCols, evenGaps, fillList, refillList, type ListFit, inkOf, listMetrics, setGaps } from '../../shared/table-fit.ts';   // UD426 A: whole rows in the table box (T2); UD540 A: equal gaps (T1)
import * as M from './model.ts';
import type { CorpApi, CorpDoc } from './types.ts';
import { W } from './words.ts';
import { ownHead } from '../../shared/phone-own-head.ts';
import { phoneFilters } from '../../shared/phone-filters.ts';

const $ = <T extends HTMLElement = HTMLElement>(s: string, r: ParentNode = document) => r.querySelector(s) as T;
const $$ = <T extends Element = HTMLElement>(s: string, r: ParentNode = document) => [...r.querySelectorAll(s)] as T[];
export const esc = (s: unknown) => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c] as string));
const ic = (n: string, c = 'ic ic-sm') => `<svg class="${c}" aria-hidden="true"><use href="#i-${n}"/></svg>`;
const tico = (kind: string, c = 'ico') => `<svg class="${c}" viewBox="0 0 24 24" aria-hidden="true"><use href="#t-${M.kindInfo(kind).icon}"/></svg>`;
const DASH = '<span class="mut">—</span>';
const CK = `<span class="cbx" aria-hidden="true">${ic('check', 'ic')}</span>`;
const PAGE_DESKTOP = 200, PAGE_PHONE = 50;
const phone = () => typeof matchMedia === 'function' && matchMedia('(max-width:760px)').matches;
/** the table's columns: the stock, the event, its key date, then what the viewer reads first (Value, Remarks, Status: D13),
    then the other dates */
export const COLS: [M.SortKey, 'l' | 'c' | 'r'][] = [['tk', 'l'], ['ev', 'l'], ['key', 'l'], ['val', 'r'], ['rmk', 'r'], ['stat', 'l'], ['cum', 'c'], ['ex', 'c'], ['rec', 'c'], ['pay', 'c'], ['per', 'l']];
const RAIL_MIN = 140, RAIL_MAX = 360, TABLE_MIN = 360, TABLE_DEFAULT_MIN = 1250;   // #tb's CSS min-width
/** the type panel's width when the page opens (ca-check1 V-1: 208 px left the table too little room on a laptop) */
export const RAIL_DEFAULT = 176;

export interface PageOpts { now?: () => Date }
export function start(api: CorpApi, view: HTMLElement, opts: PageOpts = {}) {
  const now = opts.now ?? (() => new Date());
  let doc: CorpDoc, rows: M.Ev[] = [], groups: [M.Cat, string[]][] = [], today = M.todayWIB(now()), present = new Set<string>();
  let defaults = new Set<string>();
  const S = {
    f: { kinds: new Set<string>(), status: new Set<M.Status>(M.STATUSES), period: '3m', from: '', to: '', q: '', kw: '' } as M.Filters,
    sort: [] as M.Sort[], colw: {} as Record<string, number>, limit: PAGE_DESKTOP, sel: null as string | null, selI: null as number | null, histAll: false, rail: RAIL_DEFAULT,
  };
  let shown: M.Ev[] = [];
  /* ERRORS M653 item 5 (the user 2026-12-11, UD198): the page draws from the recent part of the file and reads the older
     part after its first paint. `heldFrom` is the first date the rows held reach back to (null once every row is held, and
     for a whole file); `rest` reads the older part. A view the rows held cannot answer (a search, a longer period, the
     history) says so until they arrive: no count and no list is shown short. */
  let heldFrom: string | null = null, rest: (() => Promise<CorpDoc>) | null = null, restFailed = false, readAgain = true;
  /* the older rows are built in slices with a pause between them, and only after the first rows were painted: the page
     answers the pointer meanwhile (about 19,000 rows took one 120 ms task when built at once) */
  const SLICE = 2000;
  const pause = () => new Promise<void>(go => window.setTimeout(go, 0));
  const nextPaint = () => new Promise<void>(go => { const late = window.setTimeout(go, 200); requestAnimationFrame(() => window.setTimeout(() => { clearTimeout(late); go() }, 0)) });
  let painted: Promise<void> = Promise.resolve();
  const waiting = () => !M.coveredBy(heldFrom, S.f, today);
  const restHtml = (cls: string) => (restFailed
    ? `<div class="${cls}"><strong>${esc(W.older.failed[0])}</strong>${esc(W.older.failed[1])}<br><button type="button" class="btn sm" data-act="older">${esc(W.err.retry)}</button></div>`
    : `<div class="${cls}"><span class="ml-loading" role="status"><span class="ml-spin" aria-hidden="true"></span>${esc(W.older.loading)}</span></div>`);

  /* ---------- logos: EDGE's issuer logo reference (D7), a monogram where there is none; none asked for a ticker outside
     EDGE's list ---------- */
  let LOGOS: Record<string, string> = {};
  const FAILED = new Set<string>();
  const mono = (t: string, size: number, out = false) => `<span class="slg" style="width:${size}px;height:${size}px" aria-hidden="true" data-t="${esc(t)}"${out ? ' data-o="1"' : ''}>${esc(t.charAt(0))}</span>`;
  const logo = (t: string, size: number, out: boolean) => (!out && LOGOS[t] && api.logoSrc && !FAILED.has(t)
    ? `<img class="slg" src="${esc(api.logoSrc(t, LOGOS[t]))}" alt="" width="${size}" height="${size}" data-t="${esc(t)}">` : mono(t, size, out));
  document.addEventListener('error', e => {
    const img = e.target as HTMLImageElement;
    if (img?.tagName === 'IMG' && img.classList.contains('slg')) { FAILED.add(img.dataset.t || ''); img.outerHTML = mono(img.dataset.t || '?', img.width || 24) }
  }, true);

  let toastT = 0;
  const toast = (m: string) => { const t = $('#toast'); t.textContent = m; t.hidden = false; clearTimeout(toastT); toastT = window.setTimeout(() => (t.hidden = true), 3600) };

  /* ---------- the header, the footnote ---------- */
  function renderMeta() {
    const ev = M.eventsTo(doc), pr = doc.prices_through;
    const pills: string[] = [];
    if (ev.d) pills.push(`<span class="pill warn" title="${esc(W.pills.eventsTip(M.fdl(ev.d), ev.src))}"><span class="dot"></span>${esc(W.pills.events(M.fdw(ev.d)))}</span>`);
    if (pr) pills.push(`<span class="pill pos" title="${esc(W.pills.pricesTip)}"><span class="dot"></span>${esc(W.pills.prices(M.fdw(pr)))}</span>`);
    pills.push(`<span class="pill" title="${esc(W.pills.todayTip)}">${esc(W.pills.today(M.fdw(today)))}</span>`);
    $('#meta').innerHTML = pills.join('');
    const n = M.totals(doc, rows, heldFrom === null);
    $('#foot').textContent = W.foot(M.count(n.events), M.count(n.stocks), M.count(n.outside));
  }

  /* ---------- the controls ---------- */
  function renderFacet() {
    const counts = new Map<string, number>(), m = M.matcher(S.f, today, M.tickersOf(rows)), wait = waiting();
    for (const e of rows) if (m(e, { anyKind: true })) counts.set(e.kind, (counts.get(e.kind) || 0) + 1);
    const box = $('#types');
    box.classList.toggle('paused', !M.scopeOf(S.f).kinds);
    box.innerHTML = `<p class="pz">${esc(W.types.paused)}</p>` + groups.map(([cat, ks], gi) => `<div class="fg"><div class="fh"><span>${esc(W.types.group[cat])}</span>${gi === 0
      ? `<span class="lks"><button type="button" class="lk hit" data-act="types-all">${esc(W.types.all)}</button><span class="mut">·</span><button type="button" class="lk hit" data-act="types-none">${esc(W.types.none)}</button></span>` : ''}</div>`
      + ks.map(k => { const info = M.kindInfo(k); return `<button type="button" class="frow hit" role="checkbox" aria-checked="${S.f.kinds.has(k)}" data-kind="${esc(k)}" title="${esc(KNOWN_TITLE(k))}">${CK}${tico(k)}<span class="nm">${esc(info.short || info.label)}</span><span class="n">${wait ? '' : M.count(counts.get(k) || 0)}</span></button>` }).join('')
      + '</div>').join('');
  }
  const KNOWN_TITLE = (k: string) => (M.KNOWN[k] ? M.kindInfo(k).label : `${M.kindInfo(k).label} (${k})`);
  function renderStatus() {
    const c = M.statusCounts(rows, S.f, today), wait = waiting();
    $('#stseg').innerHTML = M.STATUSES.map(k => `<button type="button" class="hit" role="checkbox" aria-checked="${S.f.status.has(k)}" data-status="${k}" title="${esc(W.status[k][1])}">${CK}${esc(W.status[k][0])}<span class="n">${wait ? '' : M.count(c[k])}</span></button>`).join('');
  }
  function renderPeriod() {
    const sc = M.scopeOf(S.f), w = M.periodWindow(S.f, today);
    $('#range').innerHTML = M.PERIODS.map(([k, l, m]) => `<button type="button" role="radio" data-period="${k}" aria-checked="${S.f.period === k}" tabindex="${S.f.period === k ? 0 : -1}" class="${S.f.period === k ? 'on' : ''}"${k === 'custom' ? ' aria-haspopup="dialog" aria-controls="cpop"' : ''} title="${esc(m ? W.bar.since(M.fdl(M.addMonths(today, -m))) : k === 'all' ? W.bar.allTip : W.bar.customTip)}">${l}</button>`).join('');
    $('#pdG').classList.toggle('paused', !sc.period);
    $('#pdNote').textContent = !sc.period ? '' : S.f.period === 'all' ? W.bar.noteAll : S.f.period === 'custom' ? W.bar.noteRange(w.from ? M.fd(w.from) : '…', w.to ? M.fd(w.to) : '…') : W.bar.noteSince(M.fd(w.from));
  }
  function renderSortControls() {
    const sel = $('#sortSel') as HTMLSelectElement;
    const first = M.shownSort(S.sort)[0];
    sel.innerHTML = COLS.map(([k]) => `<option value="${k}"${first.k === k ? ' selected' : ''}>${esc(W.cols[k])}</option>`).join('');
    const b = $('#sortDir'), asc = first.dir === 1;
    b.setAttribute('aria-label', `${W.bar.reverse} (${asc ? 'ascending' : 'descending'})`); b.title = `${W.bar.reverse}: now ${asc ? 'ascending' : 'descending'}`;
    b.innerHTML = `<span aria-hidden="true">${asc ? '▲' : '▼'}</span>`;
    // T9 as the Leaderboard's tables: "Ranked by Value ↓ + Ex ↓ · Clear sort" with two keys or more, "Clear sort" alone
    // with one (its header mark names it); nothing under the default order
    const n = $('#snote');
    n.hidden = M.isDefaultSort(S.sort);
    const t = sortNote(S.sort, k => W.cols[k as M.SortKey]);
    n.innerHTML = n.hidden ? '' : `${t ? esc(t) + ' · ' : ''}<button type="button" class="lk hit" data-act="clear-sort">${esc(W.sort.clear)}</button>`;
  }
  function renderScope() {
    const sc = M.scopeOf(S.f), el = $('#scope'), q = S.f.q.trim(), kw = S.f.kw.trim();
    if (sc.period) { el.hidden = true; el.innerHTML = ''; return }
    const more = waiting() ? 0 : M.hiddenByKind(rows, S.f, today);
    el.hidden = false;
    el.innerHTML = `${ic('info')}<span>${esc(q && kw ? W.scope.both : kw ? W.scope.kw(kw) : W.scope.q(q))}</span>`
      + (more ? `<span>${esc(W.scope.more(M.count(more)))}</span><button type="button" class="lk hit" data-act="types-all">${esc(W.scope.showAll)}</button>` : '');
  }
  /** `fit`: false when renderTable follows: it writes the widths and places the borders (one layout for the drawing) */
  function renderHead(fit = true) {
    $('#cols').innerHTML = COLS.map(([k]) => `<col class="c-${k}"${S.colw[k] ? ` style="width:${S.colw[k]}px"` : ''}>`).join('');
    $('#thr').innerHTML = COLS.map(([k, a]) => {
      const ks = M.shownSort(S.sort), mk = sortMark(ks, k), dir = mk ? (mk.includes('▲') ? 'ascending' : 'descending') : 'none';
      return `<th scope="col" class="sort ${a}" data-sort="${k}" tabindex="0" aria-sort="${dir}" title="${esc((W.colTip[k] ? W.colTip[k] + ' ' : '') + W.sortTip)}"><span class="hl"><span>${esc(W.cols[k])}</span>${mk ? `<span class="arr" aria-hidden="true">${mk}</span>` : ''}</span></th>`;
    }).join('');
    if (fit) { fitTableWidth(); borders?.place() }
  }
  /* the columns' widths (UI-ENHANCE-BATCH item 9, the user 2026-12-12: "ketika kita klik kiri dan hold, maka lebar kolomnya
     juga bisa disesuaikan"; UD248, the user 2026-12-14: "dengan cara meng-hold seluruh kolom dari atas sampai bawah instead
     of kolom header saja"): a drag on a column's border, anywhere over the table's visible height (shared/col-borders.ts),
     sets that column's width (at least 48 px), a double-click gives its default back; the table grows sideways (it
     scrolls) and never shrinks under its default. Kept for the visit (S.colw). A drag never sorts (it is not a header). */
  let borders: ColBorders | null = null;
  /* ERRORS M972: while a border is dragged, the table's width follows from the widths read once when the drag starts (the
     other columns do not move), so a frame of the drag reads no layout before the handles are placed; the rows are fitted
     to whole rows once the drag ends (their heights change only as text wraps) */
  let dragSum: { k: string; rest: number } | null = null;
  function fitTableWidth() {
    const tb = $('#tb') as HTMLElement;
    let sum: number;
    if (dragSum && S.colw[dragSum.k]) sum = dragSum.rest + S.colw[dragSum.k];
    else sum = ([...tb.querySelectorAll('col')] as HTMLElement[]).reduce((n, c) => n + (parseFloat(c.style.width) || c.getBoundingClientRect().width), 0);
    // the columns' own widths are the table's (nothing left over for the browser to spread); it never shrinks under its default
    tb.style.width = tb.style.minWidth = evenW ? `${Math.max(evenW, sum).toFixed(2)}px` : '';
  }
  /* UD540 A (the user 2026-12-24: "3A", the picture "Jarak rata"; UI_TABLES_LAYOUT T1, KNOWN SLOP KS-40): every gap of a typical
     row is equal (shared/table-fit.ts evenGaps); before, the widths were fixed and the gaps 14 to 100 px. The columns are
     read from the rows the filters leave, not from the ones drawn, so a click on a head never moves them (T9): all of them
     up to EVEN_ROWS, else that many spread over the list with the rows of the longest texts. The table is as wide as equal
     gaps need, at least its box; narrower, it scrolls sideways as before. A name gives way in its column (NAME_W); an event's
     second line and a ratio's word leave out the part that does not fit (detailHtml). */
  const EVEN_ROWS = 160, NAME_W = 92, EVENT_W = 140;
  let texts: ReturnType<typeof evenCols> | null = null;
  // the texts measured for the last results, by their events (a period pressed again measures nothing), for these rows only
  const read = new Map<string, NonNullable<typeof texts>>(); let readOf: typeof rows | null = null;
  function readCols() {
    const all = [...shown].sort((a, b) => a.i - b.i), key = `${all.length}|${all[0]?.i}|${all[all.length - 1]?.i}|${all.reduce((q, e) => (q * 31 + e.i) | 0, 7)}`;
    if (readOf !== rows) { read.clear(); readOf = rows }
    const was = read.get(key); if (was) return texts = was;
    let of = all;
    if (all.length > EVEN_ROWS) {
      const step = all.length / EVEN_ROWS, pickd = new Set<M.Ev>([...Array(EVEN_ROWS).keys()].map(i => all[Math.floor(i * step)]));
      const longest = (f: (e: M.Ev) => string) => { let hi: M.Ev | null = null, n = -1; for (const e of all) { const v = f(e).length; if (v > n) { n = v; hi = e } } if (hi) pickd.add(hi) };
      for (const f of [(e: M.Ev) => e.value[0], (e: M.Ev) => e.value[1], (e: M.Ev) => e.remark?.main ?? '', (e: M.Ev) => e.remark?.sub ?? '', (e: M.Ev) => e.period[0], (e: M.Ev) => e.period[1], (e: M.Ev) => W.roles[e.role || ''] ?? '']) longest(f);
      of = [...pickd];
    }
    const tb = $('#tb') as HTMLTableElement, box = document.createElement('tbody'), iVal = COLS.findIndex(([k]) => k === 'val');
    box.setAttribute('aria-hidden', 'true'); box.style.visibility = 'hidden'; box.innerHTML = of.map(rowHtml).join('');
    const mark = document.createElement('span'); mark.className = 'arr'; mark.textContent = ' ▼2';
    tb.appendChild(box); tb.classList.add('nat'); $('#thr').firstElementChild?.appendChild(mark);
    const heads = [...$('#thr').children].map(h => inkOf(h.querySelector('.hl > span') as Element)), mk = inkOf(mark); mark.remove();
    const ink = [...box.rows].map(r => [...r.cells].map(c => inkOf(c, '.slg,.cir,.tag')));
    // a value's column holds its figures and its words, but not a figure and its words on one line (valueSub)
    const figs = [...box.rows].map(r => Math.max(0, ...[...r.cells[iVal].querySelectorAll('b,small>span:first-child')].map(x => inkOf(x))));
    tb.classList.remove('nat'); box.remove();
    if (!heads.some(x => x > 0)) return null;                         // not laid out (hidden): the widths stay
    const cap: Partial<Record<M.SortKey, number>> = { tk: 32 + NAME_W, ev: EVENT_W, val: Math.max(...figs) };
    texts = evenCols(ink, heads.map(x => x + mk), COLS.map(([, side]) => side), COLS.map(([k]) => cap[k]));
    read.set(key, texts); if (read.size > 8) read.delete(read.keys().next().value!);
    return texts;
  }
  /** `W` the box's width when it is known, and the borders then placed by the caller */
  function even(W?: number) {
    const tb = $('#tb') as HTMLTableElement | null; if (!tb) return;   // the page was left before its next frame
    if (phone()) { tb.style.width = tb.style.minWidth = ''; return }
    const T = shown.length ? readCols() : texts; if (!T) return;
    const box = W ?? ($('#wrap') as HTMLElement).clientWidth, need = evenGaps(T.cols, 0, T).need;
    // a box too narrow for Stock to Status at equal gaps (ca-check1 V-1): the gaps close together until those columns stand in
    // it, clear of its right edge's fade (24 px); the dates and the Period follow sideways
    let w = Math.max(box, need), g = evenGaps(T.cols, w, T);
    const lead = COLS.findIndex(([k]) => k === 'stat') + 1, ends = () => g.w.slice(0, lead).reduce((q, x) => q + x, 0) - g.pr[lead - 1];
    while (w > box && w > g.least && ends() > box - 24) g = evenGaps(T.cols, w -= 4, T);
    evenW = g.w.reduce((q, x) => q + x, 0);
    setGaps(tb, g, COLS.map(([k]) => S.colw[k])); fitTableWidth(); if (W === undefined) borders?.place();
  }
  let evenW = 0;
  function wireColResize() {
    borders = colBorders({ box:$('#wrap') as HTMLElement, table:$('#tb') as HTMLTableElement, head:() => $('#thr') as HTMLTableRowElement,
      keys:() => COLS.map(([k]) => k), colOf:k => $(`#cols col.c-${k}`) as HTMLElement | null, min:48, title:W.colResize,
      onStart:k => { const cols = [...($('#tb') as HTMLElement).querySelectorAll('col')] as HTMLElement[];
        dragSum = { k, rest: cols.filter(c => !c.classList.contains(`c-${k}`)).reduce((n, c) => n + c.getBoundingClientRect().width, 0) } },
      onWidth:(k, w) => { S.colw[k] = w; const col = $(`#cols col.c-${k}`) as HTMLElement | null; if (col) col.style.width = w + 'px'; fitTableWidth(); if (!dragSum) fitSoon() },
      onEnd:() => { dragSum = null; fitTableWidth(); fitSoon() },
      onReset:k => { delete S.colw[k]; renderHead(); even(); fitSoon() } });
  }
  /* UD426 "A" (the user 2026-12-17: the Events table's last row was cut inside its sideways scroller at 1440 and 1152 px;
     UI_TABLES_LAYOUT T2, KNOWN SLOP KS-03): the table box took whatever height the card left it (`.ct-body`, a flex share),
     so its foot fell inside a row. It now shows the header and whole rows: the room as laid out, less the sideways
     scrollbar (a table wider than its box scrolls sideways; that bar is not a row's room), the rows grown on the layout's
     grid to fill it (shared/table-fit.ts fillList: at most 1.5 times their height); a table whose rows all fit keeps them as
     they are. Again after each drawing and each change of the room: the card's size (a resize, the History fold, the
     search note, a bar that wraps), the box's width (the type panel's drag), a column's width, Show more. A phone lists the
     rows as cards in the page's own scroll: nothing to fit. */
  function fitRows() {
    const x = $('#wrap') as HTMLElement | null, trs = () => $$<HTMLElement>('#tbody tr:not(.later)');
    if (!x) return;                                   // the page's frame was emptied (a later callback of the observer)
    x.style.height = ''; x.style.maxHeight = ''; kept = null;
    if (phone() || !x.getClientRects().length) { trs().forEach(r => (r.style.height = '')); return }
    // listMetrics counts the sideways scrollbar in the frame (shared/table-fit.ts, ERRORS M897), so the room is the box's
    const o = { rows:ROWS, total:trs().length + (later?.length ?? 0) }, h = x.getBoundingClientRect().height, m = listMetrics(x, o);
    if (m.head + m.first + m.n * m.row + m.fr <= h + 0.01) return;
    kept = { fit:fillList(x, h, o), w:x.clientWidth, over:evenW > x.clientWidth, body:bodyH() };
  }
  /** the last fit and what it stood on; null when the rows were not measured in a full box */
  let kept: { fit: ListFit; w: number; over: boolean; body: number } | null = null;
  const bodyH = () => ($('#wrap').parentElement as HTMLElement).clientHeight;
  let fitQ = 0;
  const fitSoon = () => { if (!fitQ) fitQ = requestAnimationFrame(() => { fitQ = 0; drawLater(); even(); fitRows() }) };
  /* A long list draws the rows in view first and the others right after that picture (ERRORS M1109: 200 rows laid out and painted
     before the click showed, 14 of them in view); one empty row stands for them meanwhile, so the scrollbar does not move. */
  const ROWS = 'tbody tr[data-tk]', FIRST = 40;
  let later: M.Ev[] | null = null, laterQ = 0;
  function drawLater() {
    clearTimeout(laterQ); laterQ = 0;
    const es = later; later = null; if (!es) return;
    const body = $('#tbody'), one = body.querySelector('tr[data-tk]') as HTMLElement | null;
    body.querySelector('tr.later')?.remove(); if (!one) return;
    const at = body.children.length; body.insertAdjacentHTML('beforeend', es.map(rowHtml).join(''));
    if (one.style.height) for (let i = at; i < body.children.length; i++) (body.children[i] as HTMLElement).style.height = one.style.height;
    roving();
  }

  /* ---------- the rows ---------- */
  const newTip = () => W.newTip(M.fdw(M.dateWIB(doc.round?.started ?? null)) || null);
  const dateCell = (k: string, l: string, x: string | null) => (M.isDate(x)
    ? `<td class="c" data-c="${k}" data-l="${esc(l)}"><span title="${esc(M.fdl(x))}">${esc(M.fd(x, false))}</span></td>`
    : `<td class="c nil" data-c="${k}" data-l="${esc(l)}">${DASH}</td>`);
  function remarkCell(e: M.Ev) {
    const r = e.remark;
    if (!r) return `<td class="r two nil" data-c="rmk" data-l="${esc(W.cols.rmk)}">${DASH}</td>`;
    // the sentence of the tooltip (UD101: the traded price used, or why the figure is hidden) is also written out for a
    // phone card, where a tooltip cannot be reached (ca-check1 V-12); the desktop table hides it
    const tipx = `<small class="tipx">${esc(r.tip)}</small>`;
    if (r.hidden) return `<td class="r two hid" data-c="rmk" data-l="${esc(W.cols.rmk)}" title="${esc(r.tip)}"><b class="mut">—</b><small>${esc(r.sub)}</small>${tipx}</td>`;
    // UD104 B: a tender discount below -80 % says "check the terms" under its figure; the date it used stays in the tooltip
    const sub = r.check ? `<span class="chk">${esc(W.remark.check)}</span>` : esc(r.sub);
    return `<td class="r two" data-c="rmk" data-l="${esc(W.cols.rmk)}" title="${esc(r.tip)}"><b${r.tone ? ` class="${r.tone}"` : ''}>${esc(r.main)}</b><small>${sub}</small>${tipx}</td>`;
  }
  /** the event's second line, part by part: a part that does not fit the row is left out whole (the row's tooltip, the Value
      column and the History have it), never cut in a figure (EXEC-REFINE-23DEC D14, KS-01) */
  const detailHtml = (d: string | null | undefined) => (d ? d.split(' · ').map((x, i) => `<span>${i ? '\u00a0·\u00a0' : ''}${esc(x)}</span>`).join('') : '&nbsp;');
  /** the value's second line: its figure, then its words ("15,200 : 11,517" + "rights", "21.47%" + "of shares"), left out whole
      where the column has no room for them; the figure is never cut and the row's tooltip has both (UD540 A, KS-01) */
  const valueSub = (t: string) => { const m = /^([\d.,:% ]*[\d%])( .+)$/.exec(t); return m ? `<span>${esc(m[1])}</span><span>${esc('\u00a0' + m[2].slice(1))}</span>` : `<span>${esc(t)}</span>` };
  /** the History's lines break between their parts, never inside a date or an amount ("Rp | 250", "13 | Jan 27"); a part longer
      than the line (a venue) breaks inside itself */
  const wholeParts = (t: string) => t.split(' · ').map((x, i, all) => `<span class="pt">${esc(x)}${i < all.length - 1 ? '\u00a0·' : ''}</span>`).join(' ');
  function rowHtml(e: M.Ev) {
    const info = M.kindInfo(e.kind), on = S.selI === e.i, [v1, v2] = e.value, [p1, p2] = e.period, [sl, stip] = W.status[e.status];
    const name = e.outside ? `<small class="out" title="${esc(W.outside)}">${esc(W.outsideShort)}</small>` : `<small title="${esc(e.name || W.noName)}">${e.name ? esc(e.name) : DASH}</small>`;
    const isNew = e.isNew ? ` <span class="newm" title="${esc(newTip())}">${esc(W.isNew)}</span>` : '';
    const role = W.roles[e.role || ''] || (e.role ? M.humanize(e.role) : W.cols.key);
    return `<tr data-tk="${esc(e.t)}" data-i="${e.i}" tabindex="-1" aria-selected="${on}" class="${on ? 'on' : ''}">`
      + `<td class="l" data-c="tk"><div class="stk">${logo(e.t, 24, e.outside)}<div class="tk"><b>${esc(e.t)}${isNew}</b>${name}</div></div></td>`
      + `<td class="l" data-c="ev"><div class="ev5" title="${esc(info.label + (e.detail ? ' · ' + e.detail : ''))}"><span class="cir k-${info.cat}">${tico(e.kind)}</span><span class="evt"><b>${esc(info.label)}</b><small>${detailHtml(e.detail)}</small></span></div></td>`
      + `<td class="l two" data-c="key" data-l="${esc(W.cols.key)}" title="${esc(`${M.fdl(e.d)} · ${role}`)}"><b class="kd">${esc(M.fd(e.d))}</b><small>${esc(role)}</small></td>`
      + (v1 ? `<td class="r two" data-c="val" data-l="${esc(W.cols.val)}" title="${esc([v1, v2, M.ratioCounts(e.ro, e.rn)].filter(Boolean).join(' · '))}"><b>${esc(v1)}</b>${v2 ? `<small class="vp">${valueSub(v2)}</small>` : ''}</td>`
        : `<td class="r two nil" data-c="val" data-l="${esc(W.cols.val)}">${DASH}</td>`)
      + remarkCell(e)
      + `<td class="l" data-c="stat"><span class="tag ${e.status}" title="${esc(stip)}">${esc(sl)}</span></td>`
      + dateCell('cum', W.cols.cum, e.cum) + dateCell('ex', W.cols.ex, e.ex) + dateCell('rec', W.cols.rec, e.rec) + dateCell('pay', W.cols.pay, e.pay)
      + `<td class="l two${p1 || p2 ? '' : ' nil'}" data-c="per" data-l="${esc(W.cols.per)}"${p1 || p2 ? ` title="${esc([p1, p2].filter(Boolean).join(' · '))}"` : ''}>${p1 ? `<b>${esc(p1)}</b>` : DASH}${p2 ? `<small>${esc(p2)}</small>` : ''}</td></tr>`;
  }
  /* ERRORS M1089 (UD607; PAGE_PERFORMANCE: a period change within 250 ms): one drawing laid the whole table out five times, each
     time with its 200 rows: the new head over the old rows, the texts measured with every row in the table, the box's width,
     the borders' places, the rows' heights. The columns are now read and written while the body is empty, so the rows are
     laid out once, at their widths, and once more when they grow to fill the box. `at` is what update() read of the box
     before its first write: its width and its place in the list, which the emptied body would lose. */
  function renderTable(at: { w: number; l: number; t: number }) {
    const body = $('#tbody'), x = $('#wrap');
    later = null; clearTimeout(laterQ); laterQ = 0;
    body.innerHTML = '';
    if (x.getClientRects().length) even(at.w); else even();
    if (waiting()) body.innerHTML = `<tr class="empty-row"><td colspan="${COLS.length}">${restHtml('empty')}</td></tr>`;
    else if (!shown.length) {
      const sc = M.scopeOf(S.f), none = !rows.length;
      const [t, b] = none ? W.empty.noData : !S.f.kinds.size && sc.kinds ? W.empty.noType : !sc.period ? W.empty.noneSearch : W.empty.none;
      body.innerHTML = `<tr class="empty-row"><td colspan="${COLS.length}"><div class="empty"><strong>${esc(t)}</strong>${esc(b)}${none ? '' : `<br><button type="button" class="btn sm" data-act="reset">${esc(W.empty.reset)}</button>`}</div></td></tr>`;
    } else {
      const all = shown.slice(0, S.limit), cut = at.t === 0 && !phone() && all.length > FIRST * 1.5;
      if (cut) later = all.slice(FIRST);
      body.innerHTML = (cut ? all.slice(0, FIRST) : all).map(rowHtml).join('') + (cut ? `<tr class="later" aria-hidden="true"><td colspan="${COLS.length}"></td></tr>` : '');
    }
    /* the same box and the same columns' width: the rows take the heights the last fit found, laid out once (ERRORS M1109: a sort of
       200 rows held the page 119 to 325 ms); the room is read again below, and a room that changed is fitted anew */
    const was = kept && shown.length && !waiting() && !phone() && kept.w === at.w && kept.over === evenW > at.w ? kept : null;
    if (was) refillList(x, was.fit, Math.min(shown.length, S.limit), { rows:ROWS });
    roving();
    renderFooter();
    x.scrollLeft = at.l; x.scrollTop = at.t;
    if (!phone() && x.clientWidth !== at.w) { even(x.clientWidth); fitRows() }        // its scrollbar came or went with the rows
    else if (!was || bodyH() !== was.body) fitRows();
    if (later) {
      const gap = body.querySelector('tr.later') as HTMLElement, one = body.querySelector('tr[data-tk]') as HTMLElement;
      gap.style.height = later.length * (parseFloat(one.style.height) || one.getBoundingClientRect().height) + 'px';
      requestAnimationFrame(() => { if (later) laterQ = window.setTimeout(drawLater, 0) });
    }
    borders?.place(); cue();
  }
  /** one row takes the Tab stop: the first of the selected stock, else the first */
  function roving() {
    const trs = $$<HTMLTableRowElement>('#tbody tr[data-tk]');
    const t = trs.find(r => r.classList.contains('on')) || trs[0];
    trs.forEach(r => (r.tabIndex = r === t ? 0 : -1));
  }
  function renderFooter() {
    if (waiting()) { $('#cnt').textContent = restFailed ? W.older.failed[0] : W.older.loading; $('#more').innerHTML = ''; return }
    const sum = M.summary(shown);
    $('#cnt').textContent = sum;
    $('#more').innerHTML = shown.length > S.limit
      ? `<span>${esc(W.rows.showing(M.count(S.limit), sum))}</span><button type="button" class="btn sm" data-act="more">${esc(W.rows.more(M.count(Math.min(pageSize(), shown.length - S.limit))))}</button>`
      : `<span>${esc(W.rows.showingAll(sum))}</span>`;
  }
  const pageSize = () => (phone() ? PAGE_PHONE : PAGE_DESKTOP);
  /** the table's scroll cues (ca-check1 V-1, V-9, as the Sector page's ui.ts scrollCues): a fade at the right edge while
      columns sit past it, a shadow on the sticky Stock column once the table is scrolled */
  function cue() {
    const x = $('#wrap'); if (!x) return;
    const ph = phone();
    x.classList.toggle('xs-r', !ph && x.scrollLeft + x.clientWidth < x.scrollWidth - 1);
    x.classList.toggle('xs-sl', !ph && x.scrollLeft > 1);
  }

  /* ---------- the History panel ---------- */
  /* EXEC-REFINE-17DEC RF18 (the user 2026-12-17: "opsi to coallpse"): the panel folds to a 40 px rail with its name written
     upright, as the Screener's side panes (screener/src/layout/panes.ts, its .rail); the rail opens it again with one click
     and the Events table takes the room. The fold is kept in this browser (edge.corp_actions.history, shared/edge-session.ts
     STORAGE). At one column (1180 px and less) the panel stands under the table, always open, and neither control shows. */
  const FOLD_KEY = 'edge.corp_actions.history';
  let folded = (() => { try { return localStorage.getItem(FOLD_KEY) === 'folded' } catch { return false } })();
  const foldBtn = () => `<button type="button" class="pane-x hit" data-act="pvfold" title="${esc(W.hist.fold)}" aria-label="${esc(W.hist.fold)}" aria-controls="pv" aria-expanded="true">${ic('chev-r')}</button>`;
  function syncFold() {
    const g = $('#grid'), r = $('#pvRail') as HTMLButtonElement;
    g.classList.toggle('pv-folded', folded); r.hidden = !folded; r.setAttribute('aria-expanded', 'false');
    const tk = S.sel;
    r.innerHTML = `${ic('chev-l')}<span class="rail-t">${esc(W.hist.title)}</span>${tk ? `<span class="rail-l">${esc(tk)}</span>` : ''}`;
    r.title = W.hist.unfoldOf(tk); r.setAttribute('aria-label', W.hist.unfoldOf(tk));
  }
  function setFold(on: boolean) {
    folded = on;
    try { if (on) localStorage.setItem(FOLD_KEY, 'folded'); else localStorage.removeItem(FOLD_KEY) } catch { /* storage off: the fold lasts this visit */ }
    syncFold();
    // the table's width changed: its column borders and scroll cues are placed again (the page's resize path)
    dispatchEvent(new Event('resize'));
    (on ? $('#pvRail') : ($('#pv [data-act="pvfold"]') as HTMLElement | null))?.focus();
  }
  /** the History head's count: the words always shown and those a narrow panel leaves out (`.opt`, hidden from the eye only:
      the count is read whole, and its title holds it) */
  const headCount = ([shown, opt]: [string, string], long = false) => `<span class="ttlx" title="${esc(shown + opt)}">${esc(shown)}<span class="opt${long ? ' l' : ''}">${esc(opt)}</span></span>`;
  function renderPanel() {
    syncFold();
    const pv = $('#pv'), tk = S.sel;
    const part = heldFrom !== null;                 // the history lists every date: short until the older part is held
    if (!tk && waiting()) {
      pv.innerHTML = `<div class="cbar h1"><div class="ttl"><h3>${esc(W.hist.title)}</h3></div>${foldBtn()}</div><div class="cbar h2"><span class="ttlx">${esc(W.older.histCount)}</span></div><div class="tl-list">${restHtml('tl-rest')}</div>`;
      return;
    }
    if (!tk) {
      const [t, b] = W.hist.noneBody;
      pv.innerHTML = `<div class="cbar h1"><div class="ttl"><h3>${esc(W.hist.title)}</h3></div>${foldBtn()}</div><div class="cbar h2"><span class="ttlx">${esc(W.hist.none)}</span></div><div class="tl-list"><div class="empty"><strong>${esc(t)}</strong>${esc(b)}</div></div>`;
      return;
    }
    const mine = rows.filter(e => e.t === tk), first = mine[0], out = !!first?.outside, name = first?.name ?? null;
    // "Selected types": the types ticked in the panel, and those of the stock's rows the table shows (a keyword search
    // pauses the type filter, so a meeting found by its venue is in the history of its stock too)
    const kinds = S.histAll ? null : new Set([...S.f.kinds, ...shown.filter(e => e.t === tk).map(e => e.kind)]);
    const groupsH = M.historyOf(rows, tk, kinds), n = groupsH.reduce((a, g) => a + g.items.length, 0);
    const lc = out ? null : M.lastClose(doc, rows, tk);
    let h = '';
    for (const g of groupsH) {
      h += `<div class="tl-y" role="heading" aria-level="4">${esc(g.label)}</div>`;
      for (const e of g.items) {
        const info = M.kindInfo(e.kind);
        // a meeting's or an expose's time leads its second line (ca-check1 V-6: on the title line it was cut)
        const meet = e.kind === 'RUPS' || e.kind === 'PUBLIC_EXPOSE';
        const what = e.kind === 'DIVIDEND' && e.value[0] ? `${e.value[0]} / share` : info.label + (e.value[0] ? ' · ' + e.value[0] : '');
        const sub = [meet && e.time ? M.timeText(e.time) : '', M.isDate(e.cum) ? `Cum ${M.fd(e.cum, false)}` : '', M.isDate(e.ex) ? `Ex ${M.fd(e.ex, false)}` : '', M.isDate(e.pay) ? `Pay ${M.fd(e.pay, false)}` : '',
          !meet ? M.range(e.st, e.en) : '', e.kind === M.STRUCTURED ? e.ins || '' : '', meet ? (e.venue || '').trim() : ''].filter(Boolean).join(' · ');
        const tip = [`${info.label} · ${M.fdl(e.d)} (${W.roles[e.role || ''] || W.cols.key})`, what, sub, e.remark && !e.remark.hidden ? e.remark.tip : ''].filter(Boolean).join('\n');
        // EXEC-SELECT-HOVER UD108 A: the event chosen in the table is marked on the timeline (where it sits in time)
        const mark = e.i === S.selI;
        h += `<div class="tl-i${e.status === 'up' ? ' fut' : ''}${mark ? ' mark' : ''}" data-i="${e.i}"${mark ? ' aria-current="true"' : ''} title="${esc(tip)}"><span class="d">${esc(M.fd(e.d, false))}</span><span class="rl" aria-hidden="true"><i></i></span>`
          + `<div class="c"><div class="t"><span class="code k-${info.cat}">${tico(e.kind)}${esc(info.code)}</span><span>${wholeParts(what)}</span></div>${sub ? `<div class="s">${wholeParts(sub)}</div>` : ''}</div>`
          + `<div class="r">${e.isNew ? `<span class="newm" title="${esc(newTip())}">${esc(W.isNew)}</span>` : ''}${e.status !== 'past' ? `<span class="tag ${e.status}">${esc(W.status[e.status][0])}</span>` : ''}</div></div>`;
      }
    }
    const [et, eb] = W.hist.empty(S.histAll, tk);
    pv.innerHTML = `<div class="pback"><button type="button" class="btn sm" data-act="back" title="${esc(W.hist.backTip)}">${esc('↑ ' + W.hist.back)}</button></div>`
      + `<div class="cbar h1">${logo(tk, 36, out)}<div class="nm"><b>${esc(tk)}</b><small title="${esc(out ? W.outside : name || W.noName)}">${esc(out ? W.outsideShort : name || W.noName)}</small></div>`
      + (lc ? `<div class="px"><b>${esc(M.price(lc.c))}</b><small>${esc(W.hist.close(M.fd(lc.d)))}</small></div>` : '') + foldBtn() + '</div>'
      + (out ? `<div class="out" role="note">${esc(W.outside)}.</div>` : '')
      // UD436 "B" (the user 2026-12-18): one line at every laptop width: the switch's short labels (their full meaning in their
      // name and title), the switch pushed to the end (no second gap), and a narrow panel leaves out the count's last words
      + `<div class="cbar h2">${part ? headCount(W.older.histCountParts, true) : headCount(W.hist.countParts(n))}`
      + `<div class="seg sm" role="radiogroup" aria-label="${esc(W.hist.aria)}"><button type="button" role="radio" data-hist="sel" class="${S.histAll ? '' : 'on'}" aria-checked="${!S.histAll}" aria-label="${esc(W.hist.selName)}" title="${esc(W.hist.selTip)}">${esc(W.hist.sel)}</button><button type="button" role="radio" data-hist="all" class="${S.histAll ? 'on' : ''}" aria-checked="${S.histAll}" aria-label="${esc(W.hist.allName)}" title="${esc(W.hist.allTip)}">${esc(W.hist.all)}</button></div></div>`
      + `<div class="pscope">${esc(W.hist.scope)}</div>`
      + `<div class="tl-list">${part ? h + restHtml('tl-rest') : h || `<div class="empty"><strong>${esc(et)}</strong>${esc(eb)}</div>`}</div>`
      + (out ? '' : `<div class="acts"><button type="button" class="btn sm primary" data-act="terminal" data-tk="${esc(tk)}">${ic('terminal')}${esc(W.hist.terminal(tk))}</button></div>`);
  }

  /* ---------- state -> rows -> page ---------- */
  function update(o: { scrollTop?: boolean } = {}) {
    const wait = waiting(), box = $('#wrap'), at = { w:box.clientWidth, l:box.scrollLeft, t:o.scrollTop ? 0 : box.scrollTop };
    shown = wait ? [] : M.sortRows(M.filterRows(rows, S.f, today), S.sort);
    // D6: the history follows the selected stock while it is in the results, else the first row's stock; none when empty.
    // EXEC-SELECT-HOVER UD108 A: one event is selected (its row alone takes the selected look); while it is in the results
    // it stays, else the stock's first shown event, else the first row's
    if (wait) { /* the selection stays until the rows that answer the filters are held */ }
    else if (!shown.length) { S.sel = null; S.selI = null }
    else if (!shown.some(e => e.i === S.selI)) {
      const e = shown.find(x => x.t === S.sel) || shown[0];
      S.sel = e.t; S.selI = e.i;
    }
    renderStatus(); renderPeriod(); renderFacet(); renderScope(); renderHead(false); renderSortControls(); renderTable(at); renderPanel();
    markOnTimeline();
    if (o.scrollTop) $('#wrap').scrollTop = 0;
  }
  function filterChanged() { S.limit = pageSize(); update({ scrollTop: true }) }
  let backTo: HTMLElement | null = null;
  /** the timeline scrolls itself (not the page) so the marked event sits in its middle */
  function markOnTimeline() {
    const list = $('#pv .tl-list') as HTMLElement | null, it = list?.querySelector('.tl-i.mark') as HTMLElement | null;
    if (!list || !it) return;
    list.scrollTop = Math.max(0, it.offsetTop - list.offsetTop - (list.clientHeight - it.offsetHeight) / 2);
  }
  function select(tk: string, focus?: HTMLElement | null) {
    if (!tk) return;
    const i = focus?.dataset.i != null ? Number(focus.dataset.i) : null;
    if (i !== S.selI || tk !== S.sel) {
      const other = tk !== S.sel;
      S.sel = tk; S.selI = i;
      $$<HTMLTableRowElement>('#tbody tr[data-tk]').forEach(r => { const on = r.dataset.i === String(i); r.classList.toggle('on', on); r.setAttribute('aria-selected', String(on)) });
      if (other) renderPanel();
      else $$<HTMLElement>('#pv .tl-i').forEach(x => { const on = x.dataset.i === String(i); x.classList.toggle('mark', on); if (on) x.setAttribute('aria-current', 'true'); else x.removeAttribute('aria-current') });
      markOnTimeline();
    }
    if (focus) { $$<HTMLTableRowElement>('#tbody tr[data-tk]').forEach(r => (r.tabIndex = r === focus ? 0 : -1)); focus.focus({ preventScroll: phone() }) }
    // a phone stacks the history under the list: a tap shows it, its back control returns to the card (ca-check1 V-12, I-9)
    if (phone()) { backTo = focus || null; $('#pv').scrollIntoView({ block: 'start' }) }
  }
  function back() {
    const tr = (backTo && backTo.isConnected ? backTo : $('#tbody tr.on')) as HTMLElement | null;
    if (!tr) return;
    tr.scrollIntoView({ block: 'center' });
    tr.focus({ preventScroll: true });
  }
  function terminal(t: string) {
    try { localStorage.setItem('ml.symbol', t) } catch { /* storage off: the Terminal opens on its own symbol */ }
    try { parent.postMessage({ type: 'edge-nav', route: 'terminal' }, location.origin) } catch { /* not framed */ }
    if (parent === window) toast(W.hist.termSet(t));
  }
  function reset() {
    S.f.kinds = new Set(defaults); S.f.status = new Set(M.STATUSES); S.f.period = '3m'; S.f.from = S.f.to = ''; S.f.q = S.f.kw = '';
    ($('#q') as HTMLInputElement).value = ($('#kw') as HTMLInputElement).value = '';
    $$('.srch').forEach(s => s.classList.remove('has'));
    filterChanged();
  }

  /* ---------- on a phone EDGE's bar draws the head and the filters are one row (EXEC-MOBILE-LOOK stage 5) ---------- */
  ownHead({ watch: $('.head'), about: () => $('#ppurpose').textContent!, pills: () => $('#meta').children });
  phoneFilters({ view: $('#view'), bar: '.cbar.h2.tb', row: '#grid', also: [{ at: '#types', label: 'Type', before: '#sortG' }, { at: '#qW' }, { at: '#kwW' }],
    changed: g => (g.querySelector('#stseg') ? S.f.status.size !== M.STATUSES.length : g.querySelector('#range') ? S.f.period !== '3m' : g.querySelector('#sortSel') ? !M.isDefaultSort(S.sort)
      : [...present].some(k => S.f.kinds.has(k) !== defaults.has(k))), reset: () => { S.sort = []; reset() } });

  /* ---------- interactions (delegated, attached once) ---------- */
  let wired = false;
  function wire() {
    if (wired) return; wired = true;
    $('#types').addEventListener('click', e => {
      const b = (e.target as HTMLElement).closest('button') as HTMLElement | null; if (!b) return;
      if (b.dataset.act === 'types-all') S.f.kinds = new Set(present);
      else if (b.dataset.act === 'types-none') S.f.kinds = new Set();
      else if (b.dataset.kind) { const k = b.dataset.kind; S.f.kinds.has(k) ? S.f.kinds.delete(k) : S.f.kinds.add(k) }
      else return;
      filterChanged();
      const again = $(b.dataset.kind ? `#types [data-kind="${CSS.escape(b.dataset.kind)}"]` : `#types [data-act="${b.dataset.act}"]`); again?.focus();
    });
    $('#scope').addEventListener('click', e => { if ((e.target as HTMLElement).closest('[data-act="types-all"]')) { S.f.kinds = new Set(present); filterChanged() } });
    $('#stseg').addEventListener('click', e => {
      const b = (e.target as HTMLElement).closest('button[data-status]') as HTMLElement | null; if (!b) return;
      const v = b.dataset.status as M.Status;
      if (S.f.status.has(v)) { if (S.f.status.size === 1) { toast(W.bar.keepOne); return } S.f.status.delete(v) } else S.f.status.add(v);
      filterChanged(); $(`#stseg [data-status="${v}"]`)?.focus();
    });
    // the Period and its Custom popover
    const cpop = $('#cpop'), dFrom = $('#dFrom') as HTMLInputElement, dTo = $('#dTo') as HTMLInputElement, dErr = $('#dErr');
    const customBtn = () => $('#range [data-period="custom"]');
    const openCustom = (anchor: HTMLElement) => {
      dFrom.value = S.f.from; dTo.value = S.f.to; dErr.textContent = '';
      cpop.hidden = false; const r = anchor.getBoundingClientRect(), w = cpop.offsetWidth;
      cpop.style.top = `${r.bottom + 6}px`; cpop.style.left = `${Math.max(8, Math.min(r.right - w, innerWidth - w - 8))}px`;
      customBtn()?.setAttribute('aria-expanded', 'true');
      dFrom.focus();
    };
    const closeCustom = (refocus = false) => { if (cpop.hidden) return; cpop.hidden = true; customBtn()?.setAttribute('aria-expanded', 'false'); if (refocus) customBtn()?.focus() };
    $('#range').addEventListener('click', e => {
      const b = (e.target as HTMLElement).closest('button[data-period]') as HTMLElement | null; if (!b) return;
      if (b.dataset.period === 'custom') { cpop.hidden ? openCustom(b) : closeCustom(); return }
      closeCustom(); S.f.period = b.dataset.period as M.Period; filterChanged(); $(`#range [data-period="${S.f.period}"]`)?.focus();
    });
    $('#range').addEventListener('keydown', e => {
      const keys: Record<string, number> = { ArrowRight: 1, ArrowDown: 1, ArrowLeft: -1, ArrowUp: -1 };
      const b = (e.target as HTMLElement).closest('button[data-period]') as HTMLElement | null; if (!b || !(e.key in keys)) return;
      e.preventDefault();
      const all = $$<HTMLElement>('#range button[data-period]'), n = all[(all.indexOf(b) + keys[e.key] + all.length) % all.length];
      if (n.dataset.period === 'custom') { all.forEach(x => (x.tabIndex = x === n ? 0 : -1)); n.focus(); return }
      closeCustom(); S.f.period = n.dataset.period as M.Period; filterChanged(); $(`#range [data-period="${S.f.period}"]`)?.focus();
    });
    $('#dApply').addEventListener('click', () => {
      const f = dFrom.value, t = dTo.value;
      // ca-check1 I-10: an empty range is not a period; the previous one stays
      if (!f && !t && !dFrom.validity?.badInput && !dTo.validity?.badInput) { dErr.textContent = W.custom.empty; return }
      if ((f && !M.isDate(f)) || (t && !M.isDate(t)) || dFrom.validity?.badInput || dTo.validity?.badInput) { dErr.textContent = W.custom.full; return }
      if (f && t && f > t) { dErr.textContent = W.custom.order; return }
      S.f.from = f; S.f.to = t; S.f.period = 'custom'; closeCustom(); filterChanged(); customBtn()?.focus();
    });
    $('#dCancel').addEventListener('click', () => closeCustom(true));
    cpop.addEventListener('keydown', e => { if (e.key === 'Enter') { e.preventDefault(); $('#dApply').click() } });
    document.addEventListener('mousedown', e => { const t = e.target as HTMLElement; if (!cpop.hidden && !cpop.contains(t) && !t.closest('[data-period="custom"]')) closeCustom() });
    addEventListener('resize', () => closeCustom());
    document.addEventListener('keydown', e => { if (e.key === 'Escape' && !cpop.hidden) closeCustom(true) });
    // the searches (120 ms after the last key; the clear button gives the focus back)
    // one timer per box (ca-check1 I-6: a shared one dropped the first box's text when both changed within 120 ms)
    for (const id of ['q', 'kw'] as const) {
      const inp = $(`#${id}`) as HTMLInputElement, wrap = inp.closest('.srch') as HTMLElement;
      let qT = 0;
      inp.addEventListener('input', () => { wrap.classList.toggle('has', !!inp.value); clearTimeout(qT); qT = window.setTimeout(() => { S.f[id] = inp.value; filterChanged() }, 120) });
    }
    $$<HTMLButtonElement>('[data-clear]').forEach(b => b.addEventListener('click', e => {
      e.preventDefault(); const id = b.dataset.clear as 'q' | 'kw', inp = $(`#${id}`) as HTMLInputElement;
      inp.value = ''; b.closest('.srch')?.classList.remove('has'); S.f[id] = ''; filterChanged(); inp.focus();
    }));
    // the sort: one column (D5; T9 single, the shared rule: a third click gives the default order back); the phone's select
    // and direction button stand for the hidden heads; Clear sort gives the default order back
    const sortBy = (k: M.SortKey) => { S.sort = M.sortBy(S.sort, k); S.limit = pageSize(); update({ scrollTop: true }); $(`#tb th[data-sort="${k}"]`)?.focus() };
    $('#snote').addEventListener('click', e => { if (!(e.target as HTMLElement).closest('[data-act="clear-sort"]')) return; S.sort = []; S.limit = pageSize(); update({ scrollTop: true }); (($(`#tb th[data-sort="${M.DEFAULT_SORT.k}"]`) as HTMLElement | null)?.offsetParent ? $(`#tb th[data-sort="${M.DEFAULT_SORT.k}"]`) : $('#sortSel'))?.focus() });
    wireColResize();
    $('#thr').addEventListener('click', e => { const th = (e.target as HTMLElement).closest('th[data-sort]') as HTMLElement | null; if (th) sortBy(th.dataset.sort as M.SortKey) });
    $('#thr').addEventListener('keydown', e => { const th = (e.target as HTMLElement).closest('th[data-sort]') as HTMLElement | null; if (th && (e.key === 'Enter' || e.key === ' ')) { e.preventDefault(); sortBy(th.dataset.sort as M.SortKey) } });
    $('#sortSel').addEventListener('change', e => { const k = (e.target as HTMLSelectElement).value as M.SortKey; S.sort = k === M.DEFAULT_SORT.k ? [] : [{ k, dir: M.textFirst(k) ? 1 : -1 }]; S.limit = pageSize(); update({ scrollTop: true }); $('#sortSel').focus() });
    $('#sortDir').addEventListener('click', () => { const f = M.shownSort(S.sort)[0]; S.sort = [{ k: f.k, dir: f.dir === 1 ? -1 : 1 }, ...S.sort.slice(1)]; S.limit = pageSize(); update({ scrollTop: true }); $('#sortDir').focus() });
    // rows: a click, Enter or Space selects the stock; ↑ ↓ move between rows
    const tbody = $('#tbody');
    tbody.addEventListener('click', e => {
      const t = e.target as HTMLElement;
      if (t.closest('[data-act="reset"]')) { reset(); return }
      if (t.closest('[data-act="older"]')) { void readRest(); return }
      const tr = t.closest('tr[data-tk]') as HTMLElement | null; if (tr) select(tr.dataset.tk as string, tr);
    });
    tbody.addEventListener('keydown', e => {
      const tr = (e.target as HTMLElement).closest('tr[data-tk]') as HTMLElement | null; if (!tr) return;
      if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); select(tr.dataset.tk as string, tr) }
      else if (e.key === 'ArrowDown' || e.key === 'ArrowUp') {
        e.preventDefault(); const n = (e.key === 'ArrowDown' ? tr.nextElementSibling : tr.previousElementSibling) as HTMLElement | null;
        if (n?.dataset.tk) { $$<HTMLTableRowElement>('#tbody tr[data-tk]').forEach(r => (r.tabIndex = r === n ? 0 : -1)); n.focus() }
      }
    });
    // Show more: the next rows are appended; the rows shown and the scroll stay
    $('#more').addEventListener('click', e => {
      if (!(e.target as HTMLElement).closest('[data-act="more"]')) return;
      const had = !!(document.activeElement as HTMLElement | null)?.closest?.('[data-act="more"]');
      drawLater();
      const from = S.limit; S.limit += pageSize();
      $('#tbody').insertAdjacentHTML('beforeend', shown.slice(from, S.limit).map(rowHtml).join(''));
      renderFooter(); fitRows(); cue();
      // ca-check1 I-8: the focused button was replaced; the focus goes to the new one, else to the first row added
      if (had) (($('#more [data-act="more"]') as HTMLElement | null) || ($(`#tbody tr[data-i="${shown[from]?.i}"]`) as HTMLElement | null))?.focus();
    });
    // the History panel's scope and Open in Terminal
    $('#pv').addEventListener('click', e => {
      const t = e.target as HTMLElement, h = t.closest('[data-hist]') as HTMLElement | null;
      if (h) { S.histAll = h.dataset.hist === 'all'; renderPanel(); $(`#pv [data-hist="${h.dataset.hist}"]`)?.focus(); return }
      if (t.closest('[data-act="back"]')) { back(); return }
      if (t.closest('[data-act="pvfold"]')) { setFold(true); return }
      if (t.closest('[data-act="older"]')) { void readRest(); return }
      const b = t.closest('[data-act="terminal"]') as HTMLElement | null; if (b) terminal(b.dataset.tk as string);
    });
    $('#pvRail').addEventListener('click', () => setFold(false));
    // the type panel's width: a pointer drag (captured, so a release outside ends it) or the keyboard
    const body = $('#ctBody'), hd = $('#rsz');
    hd.setAttribute('aria-label', W.types.resize); hd.title = W.types.resizeTip;
    // ca-check1 I-12: S.rail keeps the viewer's width (within 140..360); the width shown is also fitted to the room, so a
    // page opened narrow (a phone, a rotated tablet) gives the width back when it widens
    const bound = (w: number) => Math.round(Math.max(RAIL_MIN, Math.min(RAIL_MAX, w)));
    const shownW = () => Math.round(Math.max(RAIL_MIN, Math.min(S.rail, body.getBoundingClientRect().width - TABLE_MIN)));
    const apply = (w: number) => { S.rail = bound(w); const v = shownW(); body.style.setProperty('--rail', `${v}px`); hd.setAttribute('aria-valuenow', String(v)); cue() };
    let x0 = 0, w0 = 0, drag = false;
    hd.addEventListener('pointerdown', e => { drag = true; x0 = e.clientX; w0 = shownW(); try { hd.setPointerCapture(e.pointerId) } catch { /* synthetic */ } body.classList.add('drag'); e.preventDefault() });
    hd.addEventListener('pointermove', e => { if (drag) apply(w0 + e.clientX - x0) });
    const end = (e: PointerEvent) => { if (!drag) return; drag = false; body.classList.remove('drag'); try { hd.releasePointerCapture(e.pointerId) } catch { /* released */ } };
    hd.addEventListener('pointerup', end); hd.addEventListener('pointercancel', end);
    hd.addEventListener('lostpointercapture', () => { drag = false; body.classList.remove('drag') });
    hd.addEventListener('keydown', e => {
      const step = e.shiftKey ? 40 : 10;
      if (e.key === 'ArrowLeft') apply(shownW() - step); else if (e.key === 'ArrowRight') apply(shownW() + step);
      else if (e.key === 'Home') apply(RAIL_MIN); else if (e.key === 'End') apply(RAIL_MAX); else return;
      e.preventDefault();
    });
    addEventListener('resize', () => { if (!phone()) apply(S.rail); cue() });
    $('#wrap').addEventListener('scroll', cue, { passive: true });
    // UD426 A: the table box's room changes with the card's size and with its own width (fitRows); its own height is fitRows'
    if (typeof ResizeObserver === 'function') {
      let wW = -1;
      const ro = new ResizeObserver(es => {
        let go = false;
        for (const e of es) if (e.target === body) go = true; else if (Math.abs(e.contentRect.width - wW) > 0.5) { wW = e.contentRect.width; go = true }
        if (go) fitSoon();
      });
      ro.observe(body); ro.observe($('#wrap'));
    }
    apply(S.rail);
    // a page left open past midnight (WIB) takes the new day's statuses when it is looked at again
    const fresh = () => { const t = M.todayWIB(now()); if (doc && t !== today) { today = t; rows = M.buildRows(doc, today); renderMeta(); update() } };
    document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'visible') fresh() });
    addEventListener('focus', fresh);
    // ca-check1 I-19: a page left in front past midnight moves too (a timer to the next WIB midnight, armed again each time)
    const arm = () => window.setTimeout(() => { fresh(); arm() }, Math.min(M.msToMidnightWIB(now()) + 1000, 2 ** 31 - 1));
    arm();
  }

  /* ---------- boot ---------- */
  function words() {
    $('#ppurpose').textContent = W.page.purpose;
    const q = $('#q') as HTMLInputElement, kw = $('#kw') as HTMLInputElement;
    q.placeholder = W.bar.q; q.setAttribute('aria-label', W.bar.qLabel); q.title = W.bar.qLabel;
    kw.placeholder = W.bar.kw; kw.setAttribute('aria-label', W.bar.kwLabel); kw.title = W.bar.kwTip;
    $('[data-clear="q"]').setAttribute('aria-label', W.bar.clearQ); $('[data-clear="kw"]').setAttribute('aria-label', W.bar.clearKw);
  }
  function renderError(e: unknown) {
    const m = e instanceof CorpError ? e.message : W.err.unavailable;
    const boot = $('#boot'); boot.hidden = false; $('#grid').hidden = true;
    boot.innerHTML = `<span class="err" aria-hidden="true">!</span><span>${esc(m)}</span><button class="btn sm" type="button" data-act="retry">${esc(W.err.retry)}</button>`;
    ($('[data-act=retry]', boot) as HTMLElement).onclick = () => void boot_();
    document.body.dataset.ready = 'error';
  }
  /** the types of the rows held, by group; a type first seen takes its default (ticked unless DEFAULT_OFF) */
  function regroup() {
    groups = M.kindsOf(doc, rows);
    const seen = new Set(groups.flatMap(([, ks]) => ks));
    defaults = M.defaultKinds(groups);
    for (const k of seen) if (!present.has(k) && defaults.has(k)) S.f.kinds.add(k);
    present = seen;
  }
  /** the document read and its rows built, for a first paint or a second read */
  function take(got: { doc: CorpDoc; rest: (() => Promise<CorpDoc>) | null }) {
    if (!M.shapeOk(got.doc)) throw new CorpError('CORP_ACTIONS_BAD_FILE', W.err.bad, 0);
    doc = got.doc; rest = got.rest; restFailed = false;
    heldFrom = rest && doc.part ? doc.part.from : null;
    today = M.todayWIB(now());
    rows = M.buildRows(doc, today);
    document.body.dataset.rows = heldFrom === null ? 'all' : 'recent';
  }
  /** ERRORS M653 item 5: the older part, read after the first paint, joins the rows held. A view the recent rows answered
      keeps its table as it is (only the history and the footnote change); a view that was waiting is drawn. A newer
      publication found between the two parts (409) reads both again, once; any other failure is said where the earlier
      events would show, with Try again. */
  async function readRest() {
    const read = rest, base = doc;
    if (!read) return;
    if (restFailed) { restFailed = false; update() }
    try {
      const older = await read();
      if (doc !== base) return;                               // read again meanwhile
      if (!M.olderOk(older, doc)) throw new CorpError('CORP_ACTIONS_BAD_FILE', W.err.bad, 0);
      await painted;
      const joined = M.withOlder(base, older), built: M.Ev[] = [], day = today;
      for (let i = base.t.length; i < joined.t.length; i += SLICE) {
        for (const e of M.buildRows(joined, day, i, i + SLICE)) built.push(e);
        await pause();
        if (doc !== base) return;
      }
      const was = waiting(), kinds = present.size;
      // the statuses are today's: a day that turned while the slices were built builds every row again
      rows = today === day ? rows.concat(built) : M.buildRows(joined, today);
      doc = joined; rest = null; heldFrom = null;
      regroup();
      renderMeta();
      if (was) update();
      else {
        const list = $('#pv .tl-list') as HTMLElement | null, top = list?.scrollTop ?? 0;
        if (present.size !== kinds) renderFacet();
        renderPanel();
        const now_ = $('#pv .tl-list') as HTMLElement | null; if (now_) now_.scrollTop = top;
      }
      document.body.dataset.rows = 'all';
    } catch (e) {
      if (doc !== base) return;
      if (e instanceof CorpError && e.status === 409 && readAgain) {
        readAgain = false;
        try { take(await readEvents<CorpDoc>(api)); regroup(); renderMeta(); update(); painted = nextPaint(); void readRest(); return } catch { /* said below */ }
      }
      restFailed = true; update();
    }
  }
  async function boot_() {
    words();
    const boot = $('#boot');
    boot.hidden = false; $('#grid').hidden = true;
    boot.innerHTML = `<span class="ml-loading" role="status"><span class="ml-spin" aria-hidden="true"></span>${esc(W.boot)}</span>`;
    try {
      take(await readEvents<CorpDoc>(api));
    } catch (e) { renderError(e); return }
    present = new Set(); S.f.kinds = new Set(); readAgain = true;
    regroup();
    S.limit = pageSize();
    boot.hidden = true; $('#grid').hidden = false;
    wire();
    renderMeta();
    update();
    document.body.dataset.ready = '1';
    painted = nextPaint();
    void readRest();
    // the logo list arrives after the first paint: the monograms take their logos in place (a search being typed or a
    // scrolled table is left as it is)
    if (api.logos) void api.logos().then(m => {
      LOGOS = m || {};
      $$<HTMLElement>('span.slg[data-t]:not([data-o])').forEach(x => { const t = x.dataset.t || ''; if (LOGOS[t] && !FAILED.has(t)) x.outerHTML = logo(t, parseInt(x.style.width, 10) || 24, false) });
    });
  }
  return { boot: boot_, rerender: () => (doc ? update() : undefined), state: S, rows: () => rows, shown: () => shown };
}
