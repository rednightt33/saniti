/* EXEC-TERMINAL-MULTICHART (go 2026-12-14): the grid over the Terminal. Chart 1 is this page's own chart, the one the
   toolbar's panels, Statistics, Broker activity and the Flow Timeline follow (UD235-2, UD240); charts 2-4 are this page
   again in frames (`?cell=<k>`, cell.ts), each covering the page, see-through, its chart placed in its cell and its
   toolbar invisible where this page's toolbar is, so the pop-ups it opens (Indicators, search, settings) open under the
   button pressed. The pointer goes to a frame while it is over its chart and comes back over its empty area.
   Decided with the user on the mock-ups of 2026-12-14: the picker by number of charts (UD237) with 1 px icons (UD238); the
   selected chart framed in 2 px black and the toolbar acting on it; Sync across charts (Symbol, Interval, Crosshair,
   Time, Date range) working; Maximise (Alt+Enter); "Change interval" by typing (interval.ts); full screen kept (M679).
   Everything registered here outlives a build of the page (its own AbortSignal; app/life.ts ties only listeners
   without one to a life); timers are timeouts and animation frames, which a life does not clear.
   Step 1.5: the grid is part of a saved layout (layoutGrid.ts; app/layouts.ts through gridHooks.layoutGrid).
   The user's go of 2026-12-14 evening: the borders between charts are dragged (UD247, kept per arrangement), every chart
   starts loading at once (ERRORS M703: charts 2-4 waited for chart 1's draw), "Main" is a badge (UD246); each chart's Session
   lines switch is in its own legend line (UD251, app/chart.ts legendSessionSwitch; the toolbar has none).
   EXEC-SYNC-15DES SY6 (the user 2026-12-16: "boleh", "A"): in every build; what the principal sees is the plan's right
   (rights.ts). Before the session is read the page opens as it was left and keeps nothing; without terminal.multichart
   there is one chart, nothing of the grid stays in the browser and the button asks for EDGE's box; an arrangement above
   the plan's number of charts asks for it too. A chart frame's own asks (app/locked.ts) are passed on to EDGE. */
import { store } from '../context';
import { pickTicker } from '../pick';
import { pageLong } from '../life';
import { followTab, symbolNow } from '../tab';
import { applyState, snapshotOf } from '../layouts';
import type { Ctx } from '../context';
import type { LayoutGrid } from '../../data/layoutsApi';
import { gridHooks, type LayoutGridHook } from '../gridHooks';
import { gridOf, openGrid } from './layoutGrid';
import { ARRANGEMENTS, MAX_CHARTS, arrangement, bordersOf, cellsOf, count, dragShares, icon, type Arrangement, type Cell, type Sizes } from './arrange';
import { CELL_SPACE, dropTabSpaces, handOver, openNow, seedCell, takeCopies, takeOffered } from './cell';
import { COPY_EVENT } from '../../../../shared/workspace-open';
import { edge } from '../../../../shared/edge-session';
import { onSeen, seen as pageSeen } from '../../../../shared/seen';
import { intervalBox, opensInterval } from './interval';
import { isTimeframe, tfSeconds, tfText } from '../../data/timeframe';
import { cssText, labelOf } from '../context';
import { PENDING, lockOf, lockedArrangement, rightsOf, shownArrangement, type GridRights } from './rights';
import { askLocked, lockMark, lockWord } from '../locked';
import { onPhone } from '../phoneMode';
import { asksFor, cellSpace, droppedTabs, fromOf, hasTab, readGrid, startOf, tabOf, writeGrid, type Lead, type Want } from './syncState';

const STATE_KEY = 'ml.grid';
const NEW_TF = ['', '1h', '15m', 'W'];                       // a new chart: the main chart's ticker on another timeframe
const GESTURE_MS = 1500;                                     // a change this soon after the user's pointer or key is the user's (app/layouts.ts)
type Sync = { symbol: boolean; interval: boolean; crosshair: boolean; time: boolean; range: boolean };
interface GridState { a: string; active: number; max: boolean; sync: Sync; cells: Record<number, { s: string }>; sizes?: Record<string, Sizes> }
interface Frame { f: HTMLIFrameElement; k: number; size: null | { x: number; y: number; w: number; h: number; dw: number; tb: number[] } }

const $ = (s: string) => document.querySelector(s) as HTMLElement | null;
const ctl = new AbortController();
/** a listener that outlives the page's builds: a signal of its own (app/life.ts leaves such a listener alone) */
const on = (t: EventTarget, type: string, fn: (e: any) => void, capture = false) => t.addEventListener(type, fn, { capture, signal:ctl.signal });

export function startGrid() {
  (window as any).__mcEdge = edge;                           // ERRORS M703 (item B): charts 2-4 take this page's session (cell.ts)
  /* EXEC-REFINE-17DEC RF19 (syncState.ts): the grid's state is this workspace tab's own (its frame's data-tab), not one value
     every Terminal tab wrote over */
  const TAB = (() => { try { return tabOf(window.frameElement) } catch { return null } })();
  /* UD439 B (the user 2026-12-18): a duplicated workspace tab's first page takes its source tab's charts 2-4 and arrangement
     as its own before anything is read (cell.ts handOver); the shell names the source on the frame until this page has
     loaded (shared/workspace-tabs.ts `data-from`) */
  const FROM = (() => { try { return fromOf(window.frameElement, TAB) } catch { return null } })();
  handOver(TAB, FROM, STATE_KEY);
  /* UD446 B (the user 2026-12-18): the other duplicated tabs still waiting for their sources' settings, offered to this
     page as it starts (the frame's `data-copies`, shared/workspace-tabs.ts), take them now, before this page reads or
     changes anything; the offer is removed to say they were taken. Later copies come as COPY_EVENT (below). */
  try { takeOffered(window.frameElement, STATE_KEY) } catch { /* no frame */ }
  const saved = readGrid(store.get(STATE_KEY), TAB) as GridState | null;
  const S = {
    a:(arrangement(saved?.a) || ARRANGEMENTS[0]) as Arrangement, active:saved?.active || 0, max:!!saved?.max,
    sync:{ symbol:false, interval:false, crosshair:false, time:false, range:false, ...(saved?.sync || {}) } as Sync,
    cells:(saved?.cells || {}) as Record<number, { s: string }>,
    sizes:(saved?.sizes && typeof saved.sizes === 'object' ? saved.sizes : {}) as Record<string, Sizes>,
    frames:[] as Frame[], cellRects:{} as Record<number, Cell>, G:null as null | { x: number; y: number; w: number; h: number; dw: number }, key:'', driver:0,
    main:null as Ctx | null };
  /* what the plan holds of the grid (rights.ts): PENDING until the session answer is there */
  let R: GridRights = PENDING;
  /** the grid's state is kept only for a principal known to hold it: a page whose session is not read yet, or whose
      principal holds no grid, writes nothing (the stored state may be another identity's, about to be cleared) */
  const keep = (top = true) => { if (!(R.known && R.on)) return;
    /* UD444 C: the entries of the tabs open in the browser's windows stay, the closed tabs' go first (syncState.ts keptTabs) */
    const was = store.get(STATE_KEY), now = writeGrid(was, TAB, { a:S.a.id, active:S.active, max:S.max, sync:S.sync, cells:S.cells, sizes:S.sizes }, Date.now(), top, openNow());
    store.set(STATE_KEY, now);
    dropTabSpaces(droppedTabs(was, now));                    // UD424 B: the charts' settings of a tab ml.grid let go, with it
  };
  /* UD424 B (the user 2026-12-17): the settings of charts 2-4 are this workspace tab's own (`mc.<tab>.<k>.`, syncState.ts
     cellSpace); the first read of a chart's space in this page starts it from the shared `mc.<k>.` (cell.ts seedCell) so
     nobody loses what they had, or a copy's from its source's (UD439 B, done at once above: a no-op here). The Terminal
     alone (TAB null) reads and writes the shared space, as before. */
  const seeded = new Set<number>();
  const space = (k: number) => { if (!seeded.has(k)) { seeded.add(k); seedCell(TAB, k, FROM) } return cellSpace(k, TAB) };
  /* RF19: the lead, the ticker and the timeframe every chart takes while Sync Symbol and Sync Interval are on: chart 1's
     when the page opens (its page reloads on every ticker it takes: its own choice, a saved layout, the workspace tab's
     address, or the grid passing on another chart's), then the user's last change in any chart, or the selected chart's
     when a switch is turned on. The charts the page opens start on it (frameSrc), and watch() holds every chart to it */
  const lead: Lead = { t:symbolNow(() => store.get('ml.symbol')) || '', tf:store.get('ml.tf') || 'D' };
  if (S.sync.symbol && lead.t) for (const k of Object.keys(S.cells)) S.cells[+k] = { s:lead.t };
  let dragging: null | { axis: 'c' | 'r'; i: number; el: HTMLElement } = null;   // a border being dragged (UD247)
  let gestureAt = 0;                                         // the user's last pointer or key in any chart (the layout's "changed by the user")
  const phone = () => matchMedia('(max-width: 720px)').matches;
  const arr = () => phone() ? ARRANGEMENTS[0] : shownArrangement(S.a, R);

  /* ---- the layers outside <body> (a build of the page replaces <body>, not these) ---- */
  const mainSize = document.createElement('style'); document.head.appendChild(mainSize);
  const mainLabel = document.createElement('style'); document.head.appendChild(mainLabel);
  const layer = document.createElement('div'); layer.className = 'mc-frames'; document.documentElement.appendChild(layer);
  const ov = document.createElement('div'); ov.className = 'mc-ov'; document.documentElement.appendChild(ov);

  /* ---- the charts' state: their window's bridge (index.ts sets window.__mcChart at every build) ---- */
  const win = (k: number): any => k === 0 ? window : S.frames[k]?.f.contentWindow || null;
  const ctxOf = (k: number): Ctx | null => { try { const c = win(k)?.__mcChart?.ctx; return c && c.chart ? c : null } catch { return null } };
  const tfOf = (k: number) => { const c = ctxOf(k); return (c?.M as any)?.tf || (k ? localStorage.getItem(space(k) + 'ml.tf') : store.get('ml.tf')) || 'D' };
  const symOf = (k: number) => ctxOf(k)?.SYMBOL || (k ? S.cells[k]?.s : S.main?.SYMBOL) || '';
  const shown = () => { const n = count(arr()); return S.max && n > 1 ? [S.active] : [...Array(n).keys()] };
  /** every chart of the arrangement, those hidden behind a maximised one too (RF19: they are held to the lead as well) */
  const charts = () => [...Array(count(arr())).keys()];

  /* ---- the chart frames ---- */
  const modal: Record<number, boolean> = {};
  const dropFrame = (k: number) => { const fr = S.frames[k]; if (!fr) return; fr.f.remove(); delete S.frames[k]; delete modal[k]; hooked.delete(k); delete last[k]; delete want[k]; delete failed[k]; fresh.delete(k) };
  /** the session answer is there (or changed): the charts the plan does not hold go, with their pages */
  function setRights(next: GridRights) {
    if (next.known === R.known && next.on === R.on && next.max === R.max) return;
    R = next; S.key = '';
    for (const k of [1, 2, 3]) if (k >= R.max) dropFrame(k);
    if (R.known && !R.on) {                                  // not this principal's: nothing of the grid stays here
      S.a = ARRANGEMENTS[0]; S.active = 0; S.max = false; S.cells = {}; S.sizes = {};
      for (const k of Object.keys(S.sync) as (keyof Sync)[]) S.sync[k] = false;
      store.remove(STATE_KEY); close();
      /* the settings of charts 2-4 too (a chart frame started before the answer may have written them again) */
      try { for (const cellKey of Object.keys(localStorage)) if (cellKey.startsWith(CELL_SPACE)) localStorage.removeItem(cellKey) } catch { /* storage off */ }
    }
    /* UD439 B: a workspace tab's arrangement is its own from the moment its page knows the principal holds the grid, not
       only from its first change (RF19 wrote a tab's entry on a change, so a tab that never changed its arrangement read
       the state any other tab wrote last: after its reload, and in a copy of it, which shows what its source showed only
       when the source's entry is there). Its entry alone: the top stays the state written last. */
    else if (R.known && TAB && !hasTab(store.get(STATE_KEY), TAB)) keep(false);
    paintBtn(); if (!menu.hidden) renderMenu();
  }
  let answer: unknown = null;
  /** read from the session answer the page holds; none yet (or one being read again) changes nothing */
  const readRights = () => { const cur = edge.current; if (!cur || cur === answer) return; answer = cur; setRights(rightsOf(edge.access())) };
  /* a session that cannot be read at all: one chart, and nothing is forgotten (it may be a network failure) */
  edge.session().then(readRights, () => { if (!answer) setRights({ known:false, on:false, max:1 }) });
  /* UD446 B: tabs duplicated while this page is open: their settings taken at once (cell.ts takeCopies), and the event
     cancelled to tell the shell so; refused for a principal known not to hold the grid (nothing of it is kept for them) */
  on(window, COPY_EVENT, (e: CustomEvent) => { if (R.known && !R.on) return; if (takeCopies(e.detail, STATE_KEY)) e.preventDefault() });
  /* a chart frame's parent is this page, not EDGE's shell: the box it asks for (a ticker, an indicator or a feature its
     plan does not hold, app/locked.ts) is asked for by this page */
  on(window, 'message', (e: MessageEvent) => {
    const d = e.data; if (e.origin !== location.origin || !d || d.source !== 'terminal' || d.type !== 'locked') return;
    if (!S.frames.some(fr => fr && fr.f.contentWindow === e.source)) return;
    if (typeof d.id === 'string' && ['ticker', 'indicator', 'flow_indicator', 'feature'].includes(d.kind)) askLocked({ kind:d.kind, id:d.id, name:typeof d.name === 'string' ? d.name : undefined });
  });
  const setPE = (k: number, onOff: boolean) => { const f = S.frames[k]?.f; if (f && f.style.pointerEvents !== (onOff ? 'auto' : 'none')) f.style.pointerEvents = onOff ? 'auto' : 'none' };
  /** one frame holds the pointer at a time: a frame left holding it would cover the page (and the other charts) */
  const only = (k: number) => { for (const fr of S.frames) if (fr && fr.k !== k && !modal[fr.k]) setPE(fr.k, false); if (k) setPE(k, true) };
  const release = (k: number) => { modal[k] = false; setPE(k, false) };
  /** a pop-up of a frame is open: a fixed or absolute element outside its chart and toolbar that can be seen.
      EXEC-REFINE-17DEC RF44 (ERRORS M1006): the answer is kept until something outside the frame's chart and toolbar changes
      (a pop-up opens or closes there), so the 250 ms tick no longer reads the computed style of every element of the chart the
      pointer is on (it cost the frame its smoothness while that chart was dragged, zoomed or hovered: its legend changes inside
      the chart, which no pop-up depends on) */
  const scans = new WeakMap<Document, { v: number; seen: number; up: boolean }>();
  function popupOpen(d: Document) {
    let s = scans.get(d);
    if (!s) {
      const st = { v:1, seen:0, up:false }; s = st; scans.set(d, st);
      /* ERRORS M1090: chart 1 built again in place (a timeframe, a ticker) ends the observers of its life; this one watches a
         frame, so it is the page's */
      pageLong(new MutationObserver(recs => { if (st.seen !== st.v) return;
        const wrap = d.querySelector('.chart-wrap'), bar = d.querySelector('header.tvbar');
        // once more after a pop-up's opening or closing transition (its opacity read mid-way)
        for (const r of recs) if (!(wrap?.contains(r.target) || bar?.contains(r.target))) { st.v++; setTimeout(() => { st.v++ }, 400); return } }))
        .observe(d, { subtree:true, childList:true, attributes:true, attributeFilter:['hidden', 'class', 'style', 'open', 'aria-hidden'] });
    }
    if (s.seen === s.v) return s.up;
    s.seen = s.v; s.up = popupScan(d); return s.up;
  }
  function popupScan(d: Document) {
    try { performance.mark('terminal:grid-popup-scan') } catch { /* marks are optional */ }   // counted by view_work_check.mjs
    const wrap = d.querySelector('.chart-wrap'), bar = d.querySelector('header.tvbar');
    for (const el of Array.from(d.body.querySelectorAll('*')) as HTMLElement[]) {
      if (wrap?.contains(el) || bar?.contains(el) || el.tagName === 'SCRIPT' || el.tagName === 'STYLE') continue;
      const cs = d.defaultView!.getComputedStyle(el); if (cs.position !== 'fixed' && cs.position !== 'absolute') continue;
      if (cs.display === 'none' || cs.visibility !== 'visible' || +cs.opacity === 0 || el.hidden) continue;
      const r = el.getBoundingClientRect(); if (r.width > 4 && r.height > 4) return true;
    }
    return false;
  }
  /* RF19: a chart (re)loaded starts on the lead's ticker and timeframe where their switches are on (`ts`: the address's
     timeframe is the synced one, cell.ts takes it over its stored one), else on its own, else a new chart's default */
  function frameSrc(k: number) {
    const st = startOf(S.sync, lead, { t:S.cells[k]?.s, tf:localStorage.getItem(space(k) + 'ml.tf') }, { t:S.main?.SYMBOL || lead.t, tf:NEW_TF[k] });
    const u = new URL(location.pathname, location.origin); u.searchParams.set('cell', String(k)); if (st.t) u.searchParams.set('s', st.t); u.searchParams.set('tf', st.tf);
    if (S.sync.interval && lead.tf) u.searchParams.set('ts', '1');
    return u.pathname + u.search;
  }
  function frame(k: number): Frame {
    if (S.frames[k]) return S.frames[k];
    if (!S.cells[k] || (S.sync.symbol && lead.t && S.cells[k].s !== lead.t)) { S.cells[k] = { s:(S.sync.symbol && lead.t) || S.main?.SYMBOL || '' }; keep() }
    const f = document.createElement('iframe'); f.className = 'mc-frame'; f.title = `Chart ${k + 1}`; f.src = frameSrc(k); layer.appendChild(f);
    const fr: Frame = { f, k, size:null };
    on(f, 'load', () => {
      const w = f.contentWindow as any, d = f.contentDocument!;
      const empty = (t: any) => { const wrap = d.querySelector('.chart-wrap'); return !t || t === d.documentElement || t === d.body || !!(wrap && t !== wrap && t.contains?.(wrap)) };
      release(k);
      const s = new URLSearchParams(w.location.search).get('s');      // a ticker chosen in the chart is in its address (app/tab.ts followTab)
      /* RF19: loaded again on a ticker the grid did not ask for (built in place: watch() below): the user's change of chart k,
         the lead */
      if (s && s !== S.cells[k]?.s) { S.cells[k] = { s }; keep(); setLead(k, { t:s }) }
      on(d, 'pointermove', e => { if (empty(e.target)) { if (!modal[k]) release(k) } else only(k) }, true);
      on(d, 'pointerdown', e => { gestureAt = Date.now(); if (empty(e.target)) { setTimeout(() => { if (!popupOpen(d)) release(k) }, 0); return } select(k); S.driver = k }, true);
      on(d, 'click', () => setTimeout(() => { if (modal[k] && !popupOpen(d)) release(k); mirror() }, 60), true);
      on(w, 'wheel', () => { S.driver = k }, true);
      on(w, 'keydown', e => { key(e); toPage(e); if (e.key === 'Escape') setTimeout(() => { if (!popupOpen(d)) release(k) }, 0) }, true);
      S.key = ''; size();
    });
    return S.frames[k] = fr;
  }

  /* ---- where everything stands, every frame (panels folded or resized move the chart area) ---- */
  function place() {
    const wrap = $('.chart-wrap'); if (!wrap) return;
    const r = wrap.getBoundingClientRect(), dr = $('.dr-bar'), dw = onPhone() ? 0 : dr ? dr.getBoundingClientRect().width : 41, tb = $('header.tvbar')?.getBoundingClientRect();
    const G = { x:Math.round(r.left + dw), y:Math.round(r.top), w:Math.round(r.width - dw), h:Math.round(r.height), dw:Math.round(dw) };
    const a = arr(), n = count(a), grid = n > 1;
    const sz = S.sizes[a.id], key = JSON.stringify([G, a.id, S.max, S.active, tb && [tb.left, tb.top, tb.width], sz, !!S.main]);
    if (key === S.key) return; S.key = key; S.G = G;
    if (S.active >= n) S.active = 0;
    const list: Cell[] = S.max && grid ? [{ k:S.active, x:0, y:0, w:G.w, h:G.h }] : cellsOf(a, G.w, G.h, sz);
    const c0 = list.find(c => c.k === 0);
    /* ERRORS M767 (A9-08): chart 1's cell width as the frames have theirs (--mc-w), for what follows a chart's width */
    document.documentElement.style.setProperty('--mc-w', grid && c0 ? `${c0.w}px` : '');
    /* ERRORS M1008: chart 1 starts the chart's gap under its cell's top (RF39 --chart-top, terminal.css), so it is that much shorter: it
       ended 8 px inside the cell below in a vertical arrangement */
    mainSize.textContent = grid ? (c0 ? `.chart-wrap #chart{right:auto!important;bottom:auto!important;width:${c0.w + G.dw}px!important;height:calc(${c0.h}px - var(--chart-top, 0px))!important}`
      : '.chart-wrap #chart{visibility:hidden}') + '.chart-wrap>.tf-notes,.chart-wrap>.tf-note,.chart-wrap .ev-layer{display:none!important}' : '';
    ov.innerHTML = ''; ov.style.cssText = `left:${G.x}px;top:${G.y}px;width:${G.w}px;height:${G.h}px`;
    S.frames.forEach(fr => { if (fr) { fr.f.style.display = 'none'; fr.size = null } }); S.cellRects = {};
    for (const c of list) {
      S.cellRects[c.k] = c;
      /* ERRORS M703: a chart whose ticker is known (kept in ml.grid, or a saved layout's) starts loading with the page,
         beside chart 1; only a chart new to the grid waits for chart 1's ticker, which it starts with */
      if (c.k > 0 && (S.main || S.cells[c.k]?.s)) { const fr = frame(c.k); fr.f.style.display = 'block';
        fr.size = { x:G.x + c.x - G.dw, y:G.y + c.y, w:c.w + G.dw, h:c.h, dw:G.dw, tb:tb ? [tb.left, tb.top, tb.width, tb.height] : [0, 0, 0, 0] } }
    }
    /* UD247: each border between charts is a handle: drag it to make the charts beside it larger or smaller, a
       double-click makes that row or column of charts equal again; a 1 px black line under the pointer (RF17, UD404) */
    if (grid && !S.max) for (const d of bordersOf(a, G.w, G.h, sz)) {
      const l = document.createElement('div'); l.className = `mc-line mc-split ${d.axis === 'c' ? 'v' : 'h'}${dragging && dragging.axis === d.axis && dragging.i === d.i ? ' on' : ''}`;
      l.dataset.axis = d.axis; l.dataset.i = String(d.i); l.title = 'Drag to resize the charts; double-click to make them equal';
      l.style.cssText = `left:${d.x}px;top:${d.y}px;width:${d.w}px;height:${d.h}px`; ov.appendChild(l);
    }
    const sel = list.find(c => c.k === S.active);
    if (grid && sel) { const o = document.createElement('div'); o.className = 'mc-on'; o.style.cssText = `left:${sel.x}px;top:${sel.y}px;width:${sel.w}px;height:${sel.h}px`; ov.appendChild(o) }
    size(); labels();
  }
  function size() {
    S.frames.forEach(fr => { const d = fr?.f.contentDocument, st = d?.getElementById('mc-size'), z = fr?.size; if (!st || !z) return;
      const css = `:root{--mc-x:${z.x}px;--mc-y:${z.y}px;--mc-w:${z.w}px;--mc-h:${z.h}px;--mc-dw:${z.dw}px;--tb-x:${z.tb[0]}px;--tb-y:${z.tb[1]}px;--tb-w:${z.tb[2]}px;--tb-h:${z.tb[3]}px}`;
      if (st.textContent !== css) st.textContent = css });
  }
  function labels() {
    /* UD246: "Main" is a badge, white on black, before the date (the legend line's first <b>, flow.ts); no halo (UD251: the
       legend's white halo, terminal.css .flow-tip, made the white letters glow) */
    const t = S.main?.SYMBOL || '', css = count(arr()) > 1 && t ? `#flowTip::before{content:"${cssText(labelOf(t))}  ${tfText(tfOf(0))}";font-weight:600;color:var(--text);margin-right:8px;white-space:pre}`
      + '#flowTip>b:first-child::before{content:"Main";display:inline-block;margin-right:8px;padding:0 5px;border-radius:3px;background:var(--text);color:var(--surface,#fff);font-size:10.5px;font-weight:600;line-height:16px;vertical-align:1px;text-shadow:none}' : '';
    if (mainLabel.textContent !== css) mainLabel.textContent = css;
  }
  /* ERRORS M1171: every frame and every quarter second, while the page is seen; a tab put away has no cell to place. The look at
     the settings runs once more after it was put away, for what was changed just before */
  let looping = false;
  const loop = () => { looping = false; if (ctl.signal.aborted) return; try { place() } catch (e) { console.error('Terminal grid: place', e) } go() };
  const go = () => { if (!looping && pageSeen()) { looping = true; requestAnimationFrame(loop) } };
  const offSeen = onSeen(go); ctl.signal.addEventListener('abort', offSeen, { once:true });
  go();

  /* a pop-up of a chart frame stands above the whole page, the grid's lines under it */
  let rested = false, front: Ctx | null = null, built: Ctx[] = [];
  const tick = () => { let up = false;
    if (!pageSeen() && rested) { setTimeout(tick, 250); return }
    rested = !pageSeen();
    for (const fr of S.frames) { if (!fr || fr.f.style.display === 'none' || (fr.f.style.pointerEvents !== 'auto' && !modal[fr.k])) continue;
      try { if (popupOpen(fr.f.contentDocument!)) { up = true; break } } catch { /* loading */ } }
    layer.classList.toggle('up', up); ov.classList.toggle('under', up);
    readRights(); if (S.active) mirror(); labels(); watch(); hook(); align(); layoutTick();
    const f = ctxOf(S.active); if (f !== front) { front = f; gridHooks.onFront?.() }
    const cs = charts().flatMap(k => ctxOf(k) ?? []); if (cs.length !== built.length || cs.some((c, k) => c !== built[k])) { built = cs; gridHooks.onCharts?.() }
    setTimeout(tick, 250) };
  setTimeout(tick, 250);
  /* EXEC-REFINE-17DEC RF26: a chart's floating dialog (ui/floatDialog.ts: a settings or alert dialog with no grey layer, so its
     frame no longer covers the page under the pointer) and the lists it opens may stand over another chart's cell: the pointer
     over them goes to their frame. RF35: not while it is stepped aside for a pick on that frame's chart (ui/aside.ts) */
  const FLOATING = '.idlg-back.idlg-float:not([hidden]):not([data-aside]) > .idlg, .cs-pop:not([hidden]), .al-pop, .rc-pop:not([data-aside])';
  const floatingAt = (x: number, y: number) => { for (const k of shown()) { if (!k) continue;
    try { for (const el of S.frames[k]?.f.contentDocument?.querySelectorAll(FLOATING) || []) { const q = el.getBoundingClientRect(); if (x >= q.left && x < q.right && y >= q.top && y < q.bottom) return k } } catch { /* loading */ } }
    return 0 };
  /* the pointer over another chart's cell: its frame takes it (and gives it back over its empty area) */
  on(document, 'pointermove', e => { if (!S.G || dragging) return; let at = floatingAt(e.clientX, e.clientY);
    if (at) { only(at); return }
    for (const k of shown()) { const c = S.cellRects[k]; if (!k || !c) continue;
      const x = e.clientX - S.G.x, y = e.clientY - S.G.y; if (x >= c.x && x < c.x + c.w && y >= c.y && y < c.y + c.h) { at = k; break } }
    only(at) }, true);

  /* ---- UD247: a border between charts dragged; the frames give the pointer back meanwhile ---- */
  const splitOf = (e: Event) => (e.target as HTMLElement)?.closest?.('.mc-split') as HTMLElement | null;
  on(ov, 'pointerdown', (e: PointerEvent) => {
    const el = splitOf(e); if (!el || e.button !== 0 || !S.G) return;
    e.preventDefault(); gestureAt = Date.now();
    dragging = { axis:el.dataset.axis === 'r' ? 'r' : 'c', i:+(el.dataset.i || 0), el }; el.classList.add('on');
    for (const fr of S.frames) if (fr) setPE(fr.k, false);
    document.documentElement.classList.add(dragging.axis === 'c' ? 'mc-drag-v' : 'mc-drag-h');
  });
  on(window, 'pointermove', (e: PointerEvent) => {
    if (!dragging || !S.G) return;
    const a = arr(), ax = dragging.axis, n = ax === 'c' ? a.m[0].length : a.m.length;
    const total = ax === 'c' ? S.G.w : S.G.h, at = ax === 'c' ? e.clientX - S.G.x : e.clientY - S.G.y, cur = S.sizes[a.id] || {};
    const next = dragShares(cur[ax], n, total, dragging.i, at);
    if (JSON.stringify(next) !== JSON.stringify(cur[ax])) { S.sizes[a.id] = { ...cur, [ax]:next }; S.key = '' }
    gestureAt = Date.now();
  }, true);
  const drop = () => { if (!dragging) return; dragging = null; document.documentElement.classList.remove('mc-drag-v', 'mc-drag-h'); S.key = ''; keep(); gestureAt = Date.now() };
  on(window, 'pointerup', drop, true); on(window, 'pointercancel', drop, true); on(window, 'blur', drop);
  on(ov, 'dblclick', e => {
    const el = splitOf(e); if (!el) return;
    const a = arr(), cur: Sizes = { ...(S.sizes[a.id] || {}) }; delete cur[el.dataset.axis === 'r' ? 'r' : 'c'];
    if (cur.c || cur.r) S.sizes[a.id] = cur; else delete S.sizes[a.id];
    S.key = ''; keep(); gestureAt = Date.now();
  });

  /* ---- the selected chart: the toolbar shows it and acts on it ---- */
  function mirror() {
    if (!S.active) return;
    const t = labelOf(symOf(S.active) || ''), tf = tfOf(S.active), d = win(S.active)?.document as Document | undefined;
    const st = $('#symText'), pill = $('#symbolPill .tk-pill');
    if (t && st && st.textContent !== t) st.textContent = t; if (t && pill && pill.textContent !== t.slice(0, 2)) pill.textContent = t.slice(0, 2);
    document.querySelectorAll<HTMLElement>('#timeframeGroup button').forEach(b => { const onIt = b.dataset.timeframe === tf; if (b.classList.contains('active') !== onIt) { b.classList.toggle('active', onIt); b.setAttribute('aria-pressed', String(onIt)) } });
    for (const g of ['styleGroup', 'modeGroup']) { const mine = document.querySelectorAll(`#${g} button`), theirs = d?.querySelectorAll(`#${g} button`) || [] as any;
      mine.forEach((b, i) => { const onIt = theirs[i] ? theirs[i].classList.contains('active') : b.classList.contains('active'); if (b.classList.contains('active') !== onIt) b.classList.toggle('active', onIt) }) }
  }
  /** the main chart's toolbar as its own build drew it (a new build of the page draws it again) */
  const unmirror = () => { const t = labelOf(S.main?.SYMBOL || ''); if (!t) return; const st = $('#symText'), pill = $('#symbolPill .tk-pill');
    if (st) st.textContent = t; if (pill) pill.textContent = t.slice(0, 2);
    const tf = tfOf(0); document.querySelectorAll<HTMLElement>('#timeframeGroup button').forEach(b => { const onIt = b.dataset.timeframe === tf; b.classList.toggle('active', onIt); b.setAttribute('aria-pressed', String(onIt)) });
    for (const g of ['styleGroup', 'modeGroup']) document.querySelectorAll<HTMLElement>(`#${g} button`).forEach(b => b.classList.toggle('active', g === 'styleGroup' ? b.dataset.style === (store.get('ml.chart.style') || 'candle') : b.dataset.mode === (store.get('ml.chart.mode') || 'price'))) };
  function select(k: number) { if (S.active === k) return; const was = S.active; S.active = k; S.key = ''; keep(); if (k) mirror(); else if (was) unmirror() }
  on(document, 'pointerdown', e => { gestureAt = Date.now(); if ((e.target as HTMLElement).closest?.('.chart-wrap')) { select(0); S.driver = 0 } }, true);
  on(document, 'wheel', e => { if ((e.target as HTMLElement).closest?.('.chart-wrap')) S.driver = 0 }, true);
  let passMain = false;                                    // a click the grid itself sends to the main chart's buttons
  const FWD = '#timeframeGroup button, #styleGroup button, #modeGroup button, #indBtn, #evBtn, #alertBtn, #toggleAddPanel, #symbolPill, #symSearch';
  on(document, 'click', e => {
    if (passMain || !S.active) return;
    const b = (e.target as HTMLElement).closest?.(FWD) as HTMLElement | null; if (!b || !$('header.tvbar')?.contains(b)) return;
    e.preventDefault(); e.stopImmediatePropagation();
    const d = win(S.active)?.document as Document | undefined; if (!d) return;
    if (b.dataset.timeframe) { setTf(S.active, b.dataset.timeframe); return }
    let t: HTMLElement | null = null;
    if (b.id) t = d.getElementById(b.id);
    else { const g = b.closest('[id]') as HTMLElement, i = Array.from(g.querySelectorAll('button')).indexOf(b as HTMLButtonElement); t = (d.getElementById(g.id)?.querySelectorAll('button')[i] as HTMLElement) || null }
    if (!t) return;
    modal[S.active] = true; setPE(S.active, true);           // its pop-up opens in the frame, over the page
    t.click(); setTimeout(mirror, 80);
  }, true);

  /* Alt+A is the chosen chart's too: with the focus on this page it opened chart 1's window (ERRORS M1778) */
  on(document, 'keydown', e => {
    if (!S.active || !e.altKey || e.ctrlKey || e.metaKey || e.code !== 'KeyA' || (e.target as HTMLElement)?.closest?.('input, textarea, select, [contenteditable="true"], .idlg-back, .lay-back')) return;
    const w = win(S.active), d = w?.document as Document | undefined; if (!d) return;
    e.preventDefault(); e.stopImmediatePropagation(); modal[S.active] = true; setPE(S.active, true);
    d.dispatchEvent(new w.KeyboardEvent('keydown', { key:e.key, code:e.code, altKey:true, bubbles:true, cancelable:true }));
  }, true);

  /* ---- changing one chart: its timeframe in place; its ticker as well (app/pick.ts, UD604) ---- */
  function setTf(k: number, tf: string) {
    if (!isTimeframe(tf)) return;
    const doc = k === 0 ? document : win(k)?.document as Document | undefined;
    const b = doc?.querySelector(`#timeframeGroup button[data-timeframe="${tf}"]`) as HTMLElement | null;
    if (k === 0) { passMain = true; try { b?.click() } finally { passMain = false } } else b?.click();
  }
  function setSymbol(k: number, t: string) {
    if (k === 0) { for (const j of [1, 2, 3]) if (want[j]?.t) { S.cells[j] = { s:want[j].t! } } keep(); pickTicker(t, symOf(0)); return }
    S.cells[k] = { s:t }; keep();
    if (ctxOf(k)) { win(k).__mcChart.pick(t); return }       // built already: in place, as its own search does
    const fr = S.frames[k]; if (fr) fr.f.src = frameSrc(k);   // RF19: a chart not built yet starts on it (frameSrc)
  }

  /* ---- Sync across charts: Symbol and Interval follow a change of any chart; Crosshair, Time and Date range follow the
     chart the user moves (Time keeps each chart's own zoom and lines up the time, Date range takes the whole span) ---- */
  const last: Record<number, { t: string; tf: string }> = {}, want: Record<number, { t?: string; tf?: string; tries: number; at: number }> = {};
  const failed: Record<number, Want> = {};                 // RF19: what a chart did not take for this lead (the user was told)
  const ask = (k: number, w: { t?: string; tf?: string }) => { want[k] = { ...(want[k] || {}), ...w, tries:0, at:0 } };
  /** RF19: the user changed chart k (or a switch was turned on with chart k selected): its value is the lead, and what
      the charts failed to take for the old lead is asked again for the new one */
  function setLead(k: number, v: Want) {
    if (v.t && v.t !== lead.t) { lead.t = v.t; for (const j of Object.keys(failed)) delete failed[+j]?.t }
    if (v.tf && v.tf !== lead.tf) { lead.tf = v.tf; for (const j of Object.keys(failed)) delete failed[+j]?.tf }
    void k;
  }
  /* RF19 (path 6): a request a chart did not take in five tries is told, not dropped: the toast names the chart and what it
     did not take; it stays until it is closed (the Layout menu's toast, outside <body>, which a build replaces) */
  const note = document.createElement('div'); note.className = 'lay-toast err mc-note'; note.setAttribute('role', 'status'); note.setAttribute('aria-live', 'polite');
  document.documentElement.appendChild(note);
  on(note, 'click', e => { if ((e.target as HTMLElement).closest('.lay-tx')) note.classList.remove('show') });
  function tell(k: number, w: Want) {
    const what = [w.t && labelOf(w.t), w.tf && (tfText(w.tf) || w.tf)].filter(Boolean).join(' ');
    note.innerHTML = `<span>Chart ${k + 1} could not switch to ${what} for Sync across charts. Choose it in that chart, or turn the switch off.</span><button type="button" class="lay-tx" aria-label="Close message">×</button>`;
    note.classList.add('show');
  }
  function watch() {
    const now = performance.now();
    for (const k of charts()) { const s = { t:symOf(k), tf:tfOf(k) }; if (!s.t || !ctxOf(k)) continue;
      const w = want[k];
      if (w) {                                             // a change the grid asked for is not a change to pass on
        if ((!w.tf || w.tf === s.tf) && (!w.t || w.t === s.t)) delete want[k];
        else if (w.tries >= 5) { delete want[k]; failed[k] = { ...(failed[k] || {}), ...(w.t && w.t !== s.t ? { t:w.t } : {}), ...(w.tf && w.tf !== s.tf ? { tf:w.tf } : {}) }; tell(k, failed[k]) }
        else if (now - w.at > 1500) { w.tries++; w.at = now; if (w.t && w.t !== s.t) setSymbol(k, w.t); else if (w.tf) setTf(k, w.tf) }
        last[k] = s; continue }
      const was = last[k]; last[k] = s;
      if (!was) continue;
      if (was.tf !== s.tf) setLead(k, { tf:s.tf });         // the user's change of chart k
      /* a ticker chosen in chart k is built in place (UD604): the grid keeps it as the chart's */
      if (was.t !== s.t) { if (k && S.cells[k]?.s !== s.t) { S.cells[k] = { s:s.t }; keep() } setLead(k, { t:s.t }) }
    }
    /* RF19: the switches are a state: every chart of the arrangement (those behind a maximised one too) is asked for the
       lead's ticker and timeframe it does not show */
    for (const { k, w } of asksFor(S.sync, lead, charts().map(k => ({ k, t:symOf(k), tf:tfOf(k) })), want, failed)) ask(k, w);
  }
  const toSec = (t: any) => typeof t === 'number' ? t : typeof t === 'string' ? Date.parse(t.slice(0, 10) + 'T00:00:00Z') / 1000 : t && t.year ? Date.UTC(t.year, t.month - 1, t.day) / 1000 : NaN;
  const timesOf = (c: Ctx) => (c.candle as any).data().map((b: any) => toSec(b.time)) as number[];
  const indexAt = (ts: number[], s: number) => { let lo = 0, hi = ts.length - 1, a = -1; while (lo <= hi) { const m = (lo + hi) >> 1; if (ts[m] <= s) { a = m; lo = m + 1 } else hi = m - 1 } return a };
  let applying = 0, leader = -1;
  const hooked = new Map<number, any>();
  /* RF19: Time and Date range are a state too: a chart built (the page opened, a layout, a new chart, a timeframe built in
     place) or shown again (Maximise ended) takes the other charts' time when it has its bars */
  const fresh = new Map<number, number>();
  let seen: number[] = [];
  function hook() {
    const vis = shown(); for (const k of vis) if (!seen.includes(k)) fresh.set(k, performance.now()); seen = vis;
    for (const k of [0, 1, 2, 3]) { const c = ctxOf(k); if (!c || hooked.get(k) === c.chart) continue; hooked.set(k, c.chart); fresh.set(k, performance.now());
      /* ERRORS M759 (A7-01): the pointer leaving the chart it led (an event of the library's own, no source event, no point)
         clears the others too; a crosshair set from code fires none, and only the chart that led may end the lead */
      (c.chart as any).subscribeCrosshairMove((p: any) => { if (applying) return;
        if (!p.sourceEvent) { if (p.point === undefined && leader === k) { leader = -1; if (S.sync.crosshair) crosshair(k, { time:undefined }) } return }
        leader = k; if (S.sync.crosshair) crosshair(k, p) });
      (c.chart as any).timeScale().subscribeVisibleLogicalRangeChange((r: any) => { if (applying || S.driver !== k || !r) return; if (S.sync.range) span(k, r, true); else if (S.sync.time) span(k, r, false) });
    }
  }
  /* ERRORS M755 (the user 2026-12-15: "B = actual hover mouse, tapi A = dimana cross hair berada, seperti stick tertempel
     pada candle instead of free"): the other charts' horizontal line marks the value under the pointer, as TradingView's
     synced crosshair, not the close of the bar at that time. The value is read in the unit the chart shows (a price, or a
     return in Return mode: the main line series then); a chart that shows the other unit, or a pointer over an indicator
     pane (no price there), gives the others the vertical line only. */
  const valueSeries = (c: any) => c.displayMode === 'return' ? c.mainLine : c.candle;
  /* "the vertical line only" (ERRORS M759, A7-02): the horizontal line is put far above the pane, where neither it nor
     its axis label is drawn; the chart's options are not touched, so the cursor it chose (drawings.ts applyCursor:
     cross, dot, arrow) stands */
  const offPane = (c: any) => valueSeries(c).coordinateToPrice(-100000);
  function crosshair(k: number, p: any) {
    const from = ctxOf(k) as any;
    const y = from && p.point && (p.paneIndex ?? 0) === 0 ? valueSeries(from).coordinateToPrice(p.point.y) : null;
    applying++;
    try { for (const j of shown()) { if (j === k) continue; const c = ctxOf(j) as any; if (!c) continue;
        if (p.time === undefined) { c.chart.clearCrosshairPosition(); c.tipAt?.(null); continue }
        const s = toSec(p.time) + tfSeconds(tfOf(k)) - 1, d = c.candle.data(), i = indexAt(timesOf(c), s);
        if (i < 0) { c.chart.clearCrosshairPosition(); c.tipAt?.(null); continue }
        const at = y != null && Number.isFinite(y) && c.displayMode === from.displayMode ? y : null, off = at === null ? offPane(c) : null;
        c.chart.setCrosshairPosition(at ?? (Number.isFinite(off) ? off : d[i].close ?? d[i].value), d[i].time, valueSeries(c)); c.tipAt?.(i) } }      // the line and the figures are of one candle
    finally { applying-- }
  }
  function span(k: number, r: any, whole: boolean, to: number[] = shown()) {
    const c = ctxOf(k) as any; if (!c) return; const d = c.candle.data(), n = d.length; if (!n) return;
    const at = (x: number) => toSec(d[Math.max(0, Math.min(n - 1, Math.round(x)))].time);
    const right = at(r.to) + tfSeconds(tfOf(k)) - 1, left = at(r.from), over = Math.max(0, r.to - (n - 1)), width = r.to - r.from;
    applying++;
    try { for (const j of to) { if (j === k) continue; const t = ctxOf(j) as any; if (!t) continue;
        const ts = timesOf(t), to = indexAt(ts, right), sc = t.chart.timeScale(), cur = sc.getVisibleLogicalRange(); if (to < 0 || !cur) continue;
        if (whole) { const from = Math.max(0, indexAt(ts, left)), extra = over / Math.max(1, width) * Math.max(1, to - from); sc.setVisibleLogicalRange({ from, to:to + extra }) }
        else { const w = cur.to - cur.from, extra = over > 0 ? over / Math.max(1, width) * w : 0; sc.setVisibleLogicalRange({ from:to + extra - w, to:to + extra }) } } }
    finally { applying-- }
  }
  function syncNow(what: keyof Sync) {                      // a switch turned on: the selected chart leads (RF19: the lead)
    const k = S.active;
    if (what === 'interval') setLead(k, { tf:tfOf(k) });
    if (what === 'symbol') setLead(k, { t:symOf(k) });
    if (what === 'range' || what === 'time') { const r = (ctxOf(k) as any)?.chart.timeScale().getVisibleLogicalRange(); if (r) span(k, r, what === 'range') }
  }
  /** RF19: the charts built or shown again since the last look take the time of a chart that was already there (the one
      the user moved last, else chart 1), once they have their bars */
  function align() {
    if (!(S.sync.time || S.sync.range) || !fresh.size) return;
    const now = performance.now(), vis = shown(), has = (k: number) => !!(ctxOf(k) as any)?.candle?.data?.().length;
    const due = [...fresh].filter(([k, t]) => vis.includes(k) && now - t > 800 && has(k)).map(([k]) => k);
    if (!due.length) return;
    const old = vis.filter(k => !fresh.has(k) && has(k));
    const L = old.includes(S.driver) ? S.driver : old.includes(0) ? 0 : old.length ? old[0] : due.includes(0) ? 0 : due[0];
    for (const k of due) fresh.delete(k);
    const r = (ctxOf(L) as any)?.chart.timeScale().getVisibleLogicalRange();
    if (r) span(L, r, S.sync.range, due.filter(k => k !== L));
  }

  /* ---- keys: Alt+Enter maximises the selected chart, a digit opens "Change interval" ---- */
  /* a typed interval is one of the chosen chart's own timeframes: the buttons it has, enabled (an instrument's 30M; EXEC-CRYPTO-PAGES T2) */
  const hasTf = (tf: string) => { const doc = S.active === 0 ? document : win(S.active)?.document as Document | undefined;
    const b = doc?.querySelector(`#timeframeGroup button[data-timeframe="${CSS.escape(tf)}"]`) as HTMLButtonElement | null; return !!b && !b.disabled };
  const ivl = intervalBox({ signal:ctl.signal, has:hasTf, apply:tf => { if (tfOf(S.active) !== tf) setTf(S.active, tf) },
    where:() => { const c = S.cellRects[S.active] || { x:0, y:0, w:S.G?.w || 600, h:S.G?.h || 400 }; return { x:(S.G?.x || 0) + c.x, y:(S.G?.y || 0) + c.y, w:c.w, h:c.h } } });
  function key(e: KeyboardEvent) {
    gestureAt = Date.now();
    if (opensInterval(e) && !ivl.isOpen()) { e.preventDefault(); e.stopPropagation(); ivl.open(e.key); return }
    if (e.altKey && e.key === 'Enter' && count(arr()) > 1) { e.preventDefault(); S.max = !S.max; S.key = ''; keep(); if (!menu.hidden) renderMenu() }
    if (e.key === 'Escape') close();
  }
  on(window, 'keydown', key, true);

  /* ---- the arrangement button and its menu (the Layout menu's classes; UD237 option 1, UD238 option 1) ---- */
  const menu = document.createElement('div'); menu.className = 'lay-menu mc-menu'; menu.hidden = true; menu.setAttribute('role', 'menu'); menu.setAttribute('aria-label', 'Chart arrangement');
  document.documentElement.appendChild(menu);
  let btn: HTMLButtonElement | null = null;
  const CHEV = '<svg viewBox="0 0 20 20" width="14" height="14" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M6 8l4 4 4-4"></path></svg>';
  function ensureButton() {
    if (phone()) return;
    if (btn && document.contains(btn)) { paintBtn(); return }
    const lay = $('#layoutBtn'); if (!lay) return;
    btn = document.createElement('button'); btn.type = 'button'; btn.className = 'lay-btn mc-btn'; btn.id = 'mcGridBtn';
    btn.setAttribute('aria-haspopup', 'menu'); btn.setAttribute('aria-expanded', 'false'); btn.title = 'Chart arrangement'; btn.setAttribute('aria-label', 'Chart arrangement');
    lay.parentNode!.insertBefore(btn, lay); const dv = document.createElement('div'); dv.className = 'divider mc-div'; lay.parentNode!.insertBefore(dv, lay);
    btn.addEventListener('click', e => { e.stopPropagation(); if (noGrid()) { askLocked({ kind:'feature', ...lockOf(R) }); return } menu.hidden ? open() : close() });   // its own life: the button goes with <body>
    paintBtn();
  }
  /** the principal is known not to hold the grid: the button is shown locked and asks for EDGE's box (SY6 "A") */
  const noGrid = () => R.known && !R.on;
  function paintBtn() {
    if (!btn) return;
    const lock = noGrid(), name = lock ? `Chart arrangement \u00b7 ${lockWord()}` : 'Chart arrangement';
    btn.innerHTML = `<span class="mc-ic">${icon(arr())}</span>` + (lock ? lockMark('ev-lock') : `<span class="mc-chev">${CHEV}</span>`);
    if (lock) { btn.dataset.lock = lockWord(); btn.removeAttribute('aria-expanded') } else { delete btn.dataset.lock; btn.setAttribute('aria-expanded', String(!menu.hidden)) }
    btn.setAttribute('aria-haspopup', lock ? 'dialog' : 'menu'); btn.title = name; btn.setAttribute('aria-label', name);
  }
  const SYNC: [keyof Sync, string][] = [['symbol', 'Symbol'], ['interval', 'Interval'], ['crosshair', 'Crosshair'], ['time', 'Time'], ['range', 'Date range']];
  function renderMenu() {
    const rows = [1, 2, 3, 4].filter(n => n <= MAX_CHARTS).map(n => { const ls = ARRANGEMENTS.filter(a => count(a) === n);
      return `<span class="mc-n">${n}</span>` + ls.map(a => { const lock = lockedArrangement(a, R), onIt = a === arr(), t = `${n} chart${n > 1 ? 's' : ''}`;
        return `<button type="button" class="mc-lay${onIt ? ' on' : ''}" role="menuitemradio" aria-checked="${onIt}" data-a="${a.id}"${lock ? ` data-lock="${lockWord()}" aria-haspopup="dialog"` : ''} title="${t}${lock ? ` \u00b7 ${lockWord()}` : ''}" aria-label="${t}${lock ? `, ${lockWord()}` : ''}">${icon(a)}${lock ? lockMark() : ''}</button>` }).join('') + '<span></span>'.repeat(6 - ls.length) }).join('');
    menu.innerHTML = `<div class="lay-head" role="presentation">Charts</div><div class="mc-pick">${rows}</div>
      <div class="lay-sep" role="separator"></div><div class="lay-head" role="presentation">Sync across charts</div>
      ${SYNC.map(([k, label]) => `<label class="lay-mi lay-switch"><span>${label}</span><input type="checkbox" role="menuitemcheckbox" data-sync="${k}" ${S.sync[k] ? 'checked aria-checked="true"' : 'aria-checked="false"'} aria-label="Sync ${label}"><i></i></label>`).join('')}
      <div class="lay-sep" role="separator"></div>
      <button type="button" class="lay-mi" role="menuitem" data-act="max"${count(arr()) < 2 ? ' aria-disabled="true"' : ''}><span>${S.max ? 'Restore the grid' : 'Maximise selected chart'}</span><kbd>Alt + Enter</kbd></button>
      <div class="lay-msg">The side panels and the Flow Timeline follow the main chart (${S.main?.SYMBOL || 'chart 1'}). Up to ${R.max} chart${R.max > 1 ? 's' : ''}${R.max < MAX_CHARTS ? ' on your plan' : ''}.</div>`;
  }
  function open() { if (!btn || noGrid()) return; renderMenu(); menu.hidden = false; btn.setAttribute('aria-expanded', 'true');
    const r = btn.getBoundingClientRect(); menu.style.left = `${Math.min(r.left, innerWidth - menu.offsetWidth - 8)}px`; menu.style.top = `${r.bottom + 6}px` }
  function close() { menu.hidden = true; if (btn && !noGrid()) btn.setAttribute('aria-expanded', 'false') }
  on(menu, 'change', e => { const k = (e.target as HTMLElement).dataset?.sync as keyof Sync | undefined; if (!k) return; const v = (e.target as HTMLInputElement).checked;
    S.sync[k] = v; if (v && k === 'time') S.sync.range = false; if (v && k === 'range') S.sync.time = false; keep(); if (v) syncNow(k); renderMenu() });
  on(menu, 'click', e => { e.stopPropagation(); const t = e.target as HTMLElement, l = t.closest('[data-a]') as HTMLElement | null, m = t.closest('[data-act="max"]');
    if (l && l.dataset.lock) { askLocked({ kind:'feature', ...lockOf(R) }); return }
    if (l) { S.a = arrangement(l.dataset.a) || S.a; S.max = false; if (S.active >= count(S.a)) select(0); S.key = ''; keep(); paintBtn(); renderMenu() }
    if (m && count(arr()) > 1) { S.max = !S.max; S.key = ''; keep(); renderMenu() } });
  on(document, 'click', e => { if (!menu.hidden && !menu.contains(e.target as Node) && !btn?.contains(e.target as Node)) close() });

  /* the Layout menu's keys are the main page's (a chart frame has no Layout menu): Ctrl/Cmd+S saves the layout, "." opens
     the list, also with the focus in chart 2-4 (there Ctrl+S would open the browser's own Save dialog) */
  function toPage(e: KeyboardEvent) {
    const save = (e.ctrlKey || e.metaKey) && !e.altKey && e.key.toLowerCase() === 's', t = e.target as HTMLElement | null;
    const list = e.key === '.' && !e.ctrlKey && !e.metaKey && !e.altKey && !(t && (/^(INPUT|SELECT|TEXTAREA)$/.test(t.tagName) || t.isContentEditable || t.closest?.('[role=dialog]')));
    if (!save && !list) return;
    e.preventDefault(); e.stopPropagation();
    document.body?.dispatchEvent(new KeyboardEvent('keydown', { key:e.key, ctrlKey:e.ctrlKey, metaKey:e.metaKey, bubbles:true, cancelable:true }));
  }

  /* ---- the grid in a saved layout (step 1.5; layoutGrid.ts). A chart's ticker is the one asked for (S.cells, the main
     chart's own), so a chart still loading its new ticker already counts; its settings are what it stored (`mc.<k>.`, in a
     workspace tab `mc.<tab>.<k>.`: a layout saved in a tab holds that tab's charts, and opened in a tab gives them to it).
     Whatever changes it (the picker, a switch, Maximise, a ticker, a setting written by a chart frame) is noticed by
     comparing, every tick, what a layout would hold with what it held: no list of causes to keep complete. ---- */
  const cellGet = (k: number) => (key: string) => { try { return localStorage.getItem(space(k) + key) } catch { return null } };
  const layoutGet = (): LayoutGrid | null => gridOf({ a:S.a, max:S.max, sync:S.sync, sizes:S.sizes[S.a.id],
    ticker:k => k ? S.cells[k]?.s || symOf(k) || S.main?.SYMBOL || '' : S.main?.SYMBOL || symbolNow(() => store.get('ml.symbol')) || '',
    state:k => snapshotOf(cellGet(k)) });
  let heard: ((byUser: boolean) => void) | null = null, held: string | null = null;
  function layoutTick() {
    if (!heard) return;
    const now = JSON.stringify(layoutGet()); if (now === held) return;
    const first = held === null; held = now;                 // the first look after a build of the page is no change by the user
    try { heard(!first && Date.now() - gestureAt < GESTURE_MS) } catch (e) { console.error('Terminal grid: layout', e) }
  }
  /** a layout is being opened (the page reloads next): its grid, its tickers and the settings of charts 2-4 become the page's */
  function layoutOpen(g: LayoutGrid | null) {
    if (noGrid()) return;                                    // no grid is this principal's to open (the server sends it none)
    const o = openGrid(g, S.sync);
    S.a = o.a; S.max = o.max; S.active = 0; S.sync = o.sync as Sync;
    if (o.sizes) S.sizes[o.a.id] = o.sizes; else delete S.sizes[o.a.id];
    for (let k = 1; k < count(o.a); k++) {
      if (o.tickers[k]) S.cells[k] = { s:o.tickers[k] };
      if (o.states[k]) applyState(o.states[k], (key, v) => { try { localStorage.setItem(space(k) + key, v) } catch { /* storage off: the chart keeps its own */ } },
        key => { try { localStorage.removeItem(space(k) + key) } catch { /* storage off */ } });
    }
    if (o.tickers[0]) { store.set('ml.symbol', o.tickers[0]); followTab(o.tickers[0]) }
    keep(); held = null;
  }
  const layout: LayoutGridHook = {
    get:layoutGet, apply:layoutOpen,
    start:(k, tf) => { S.active = k; if (tf) try { k ? localStorage.setItem(space(k) + 'ml.tf', tf) : store.set('ml.tf', tf) } catch { /* storage off: the chart keeps its own */ } keep(); held = null },
    show:(k, tf) => {
      select(k);
      if (!tf || tfOf(k) === tf) { ctxOf(k)?.alerts?.refresh(); return }
      if (ctxOf(k)) { setTf(k, tf); return }
      /* a chart still being built has no button to press: it starts on the timeframe (a frame that has begun, once more) */
      try { localStorage.setItem(space(k) + 'ml.tf', tf) } catch { /* storage off: it keeps its own */ }
      if (S.sync.interval) setTf(0, tf);
      const fr = S.frames[k]; if (fr) fr.f.src = frameSrc(k);
    },
    held:() => R.known && R.on && count(S.a) <= R.max,
    ready:() => !!S.main && shown().every(k => !!ctxOf(k)),
    watch:fn => { heard = fn; held = null },
  };

  gridHooks.front = () => ctxOf(S.active);                    // the chart a view of the right rail is about (app/railHooks.ts)
  gridHooks.all = () => charts().flatMap(k => ctxOf(k) ?? []);  // and the others beside it (app/lab/chat: their settings of an indicator the one in front has not)
  return {
    /** after every build of the main page: its chart, its toolbar button, its label */
    life(ctx: Ctx) { S.main = ctx; readRights(); ensureButton(); S.key = ''; labels(); if (S.active) mirror(); hook();
      /* RF19: chart 1 as built is the lead (a ticker or timeframe it was asked for and has not taken yet stays the lead) */
      if (!want[0]?.t && ctx.SYMBOL) lead.t = ctx.SYMBOL; if (!want[0]?.tf) lead.tf = tfOf(0) },
    state:S, ctxOf, tfOf, symOf, select, setTf, open, close, layout,
    /** how many charts are shown now (one on a phone, with one arrangement or with a chart maximised) */
  };
}
