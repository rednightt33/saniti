/* DRAWING TOOLS — host layer around `lightweight-charts-drawing` (reference lines 2607-2962).
   The library owns: tool geometry, hit tests, placement rules, selection, magnet, JSON model.
   This block owns what the library leaves to the host:
     repo      load/save adapter (Promise-based; swap the bodies for REST calls)
     history   undo / redo (Ctrl/Cmd+Z, Ctrl+Shift+Z, Ctrl+Y)
     toolbar   buttons generated from TOOLBAR + magnet + remove
     text      inline editor for the Text tool
     drag      press-drag-release also finishes a 2-point tool (TradingView behaviour) */
import * as Lib from 'lightweight-charts-drawing';
import type { Ctx } from './context';
import { store } from './context';
import { onDispose, ownTool } from './life';
import { labelsInView } from '../data/axisPills';
import { barsOnce } from '../data/barsOnce';
import { holdView, restTimers } from './firstView';
import { fromChart, toChart } from '../data/chartTime';
import { accountDrawings, drawingScope, SCOPE_MESSAGE } from '../data/drawingsApi';
import { learnScope } from './layoutScope';
import { CELL } from './grid/cell';
import { confirmBox, say } from '../ui/dialogs';
import { DRAWING_NAMES, drawingOps } from './alertModel';
import { keptNote } from './alerts';
import { drawingSeries, keyOfTime } from '../../../shared/alert-geometry';
import { askLocked, lockWord } from './locked';
import { inBox, onPane } from './pickBox';
import { typingIn } from '../ui/typing';
import { onPhone, phoneHooks } from './phoneMode';
import { choiceOnPress, chosenOf, oneStep, removeChosen, type DrawManager, tapNear } from './drawChoice';

/** EXEC-TERMINAL-WM G1 (user 2026-10-27): one set of drawings for every timeframe; on weekly or monthly candles each point
    sits on the candle that holds its date. Points after the last session (drawn into the future) keep their time. */
export function onCandles(json: string, barOf: (d: string) => string | null, lastSession: string): string {
  let doc: unknown;
  try { doc = JSON.parse(json) } catch { return json }
  const day = (t: any): string | null => typeof t === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(t) ? t
    : t && typeof t === 'object' && 'year' in t ? `${t.year}-${String(t.month).padStart(2, '0')}-${String(t.day).padStart(2, '0')}`
    : typeof t === 'number' ? new Date(t * 1000).toISOString().slice(0, 10) : null;
  const walk = (v: any): void => {
    if (Array.isArray(v)) { v.forEach(walk); return }
    if (!v || typeof v !== 'object') return;
    if ('time' in v && 'price' in v) {
      const d = day(v.time), bar = d && d <= lastSession ? barOf(d) : null;
      if (bar) v.time = bar;
    }
    Object.values(v).forEach(walk);
  };
  walk(doc);
  return JSON.stringify(doc);
}

/** EXEC-DRAW-ALL-TF (user 2026-11-01, "Ok C": one set of drawings for every timeframe, as TradingView): the set on a
    daily, weekly or monthly chart. A point drawn on an intraday chart (its time a number, data/chartTime.ts) sits on the
    candle of its session; on weekly or monthly candles every point sits on the candle that holds its date (onCandles).
    A point after the last session keeps its date. */
export function onDailyCandles(json: string, barOf: ((d: string) => string | null) | undefined, lastSession: string, coarse: boolean): string {
  let doc: unknown;
  try { doc = JSON.parse(json) } catch { return json }
  const walk = (v: any): void => {
    if (Array.isArray(v)) { v.forEach(walk); return }
    if (!v || typeof v !== 'object') return;
    if ('time' in v && 'price' in v && typeof v.time === 'number') {
      const d = fromChart(v.time).slice(0, 10);
      v.time = (d <= lastSession && barOf && barOf(d)) || d;
    }
    Object.values(v).forEach(walk);
  };
  walk(doc);
  const out = JSON.stringify(doc);
  return coarse && barOf ? onCandles(out, barOf, lastSession) : out;
}

/** EXEC-DRAW-ALL-TF: the drawings of the two sets kept before (daily, and intraday `.intraday`), one set: every drawing
    once by its id (the first set's when both have it) */
export function mergeSets(first: string, second: string): string {
  let a: any[] = [], b: any[] = [];
  try { a = JSON.parse(first || '[]') } catch { /* keep the other */ }
  try { b = JSON.parse(second || '[]') } catch { /* keep the first */ }
  if (!Array.isArray(a)) a = [];
  if (!Array.isArray(b)) b = [];
  const ids = new Set(a.map(d => d && d.id).filter(Boolean));
  return JSON.stringify([...a, ...b.filter(d => !(d && d.id && ids.has(d.id)))]);
}

/** EXEC-INTRADAY-FEATURES C7.2 A: the intraday set on this timeframe's candles: a point (its time as the chart gives it,
    data/chartTime.ts) sits on the candle that holds its time, the last one opened at or before it; a point after the
    last candle (drawn into the future) or before the first keeps its time. */
/** `dayOpen`: where a day without a candle starts (the exchange's session opens 09:00; EXEC-CRYPTO-PAGES T2: a market of the
    asset door gives its own, the earliest time of day its candles open, 00:00 where it never closes) */
export function onIntradayCandles(json: string, keys: string[], dayOpen = '09:00'): string {
  let doc: unknown;
  try { doc = JSON.parse(json) } catch { return json }
  const walk = (v: any): void => {
    if (Array.isArray(v)) { v.forEach(walk); return }
    if (!v || typeof v !== 'object') return;
    /* EXEC-DRAW-ALL-TF: a point drawn on a daily, weekly or monthly chart (a date) sits on the first candle of its day,
       or at the session's open (09:00 WIB) when the intraday history has no candle that day */
    const date = typeof v?.time === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(v.time) ? v.time
      : v?.time && typeof v.time === 'object' && 'year' in v.time ? `${v.time.year}-${String(v.time.month).padStart(2, '0')}-${String(v.time.day).padStart(2, '0')}` : null;
    if (date && 'price' in v) {
      let lo = 0, hi = keys.length;                                // the first key on or after the day
      while (lo < hi) { const m = (lo + hi) >> 1; if (keys[m] < date) lo = m + 1; else hi = m }
      v.time = toChart(lo < keys.length && keys[lo].startsWith(date) ? keys[lo] : `${date}T${dayOpen}`);
    }
    else if ('time' in v && 'price' in v && typeof v.time === 'number' && keys.length) {
      const k = fromChart(v.time);
      if (k >= keys[0] && k <= keys[keys.length - 1]) {
        let lo = 0, hi = keys.length - 1;                          // the last key at or before k
        while (lo < hi) { const m = (lo + hi + 1) >> 1; if (keys[m] <= k) lo = m; else hi = m - 1 }
        v.time = toChart(keys[lo]);
      }
    }
    Object.values(v).forEach(walk);
  };
  walk(doc);
  return JSON.stringify(doc);
}

/** EXEC-UI-AUDIT-FIX F7 (user 2026-11-01: "Ok with you advice nomor 1"; ERRORS M326): a set shown on coarser candles
    (onCandles, onIntradayCandles) has its points moved onto them; saving it as shown wrote those moved times back, so
    editing one drawing on 1H moved every 5M drawing to the 1H candle's open. `shownTimes` remembers each moved point by
    its drawing's id and its place in the drawing, with the time shown and the stored one; `storedTimes` puts the stored
    time back on every point still at its shown time, so only what the user moved changes. */
type TimeMemo = Map<string, { shown: string; stored: any }>;
function eachPoint(doc: unknown, fn: (point: any, key: string) => void) {
  if (!Array.isArray(doc)) return;
  const walk = (v: any, id: string, path: string): void => {
    if (Array.isArray(v)) { v.forEach((x, i) => walk(x, id, `${path}/${i}`)); return }
    if (!v || typeof v !== 'object') return;
    if ('time' in v && 'price' in v) fn(v, `${id}${path}`);
    for (const [k, x] of Object.entries(v)) if (k !== 'time') walk(x, id, `${path}/${k}`);
  };
  doc.forEach((d: any, i) => walk(d, d && typeof d === 'object' && 'id' in d ? String(d.id) : `#${i}`, ''));
}
export function shownTimes(stored: string, shown: string): TimeMemo {
  const memo: TimeMemo = new Map(), before = new Map<string, any>();
  try { eachPoint(JSON.parse(stored), (p, k) => before.set(k, p.time)) } catch { return memo }
  try { eachPoint(JSON.parse(shown), (p, k) => { const t = JSON.stringify(p.time); if (before.has(k) && JSON.stringify(before.get(k)) !== t) memo.set(k, { shown:t, stored:before.get(k) }) }) } catch { /* nothing moved */ }
  return memo;
}
export function storedTimes(json: string, memo: TimeMemo): string {
  if (!memo.size) return json;
  let doc: unknown;
  try { doc = JSON.parse(json) } catch { return json }
  eachPoint(doc, (p, k) => { const m = memo.get(k); if (m && JSON.stringify(p.time) === m.shown) p.time = m.stored });
  return JSON.stringify(doc);
}

/** RF36: this browser's key for a set (the guest's page memory, the fixture, a copy kept while the account is away): the
    open layout's own (`ml.drawings.<layout>.<symbol>`), or the one kept without a layout (`ml.drawings.<symbol>`) */
export const localKey = (layout: string | null, symbol: string) => `ml.drawings.${layout ? `${layout}.` : ''}${symbol}`;

/** RF36: an undo step runs only in the layout it was taken in (`scope()` the same as when it was pushed): after Make a copy,
    or the open layout deleted, an older step does nothing instead of bringing one layout's drawings into another */
export function layoutHistory(hist: { push(e: { undo(): void; redo(): void }): void }, scope: () => number) {
  return (undo: () => void, redo: () => void) => {
    const at = scope();
    hist.push({ undo:() => { if(scope() === at) undo() }, redo:() => { if(scope() === at) redo() } });
  };
}

export function initDrawings(ctx: Ctx) {
  const { chart, candle, container, SYMBOL, dates, Hist, volCtl, Ind } = ctx;
  const LibAny = Lib as any;
/** a chart's drawing layer: the candles copied once per change of the series (data/barsOnce.ts), its date labels only for lines in
    view (data/axisPills.ts) */
function manager(chart: any, series: any, opts: any): any {
  const m = ownTool(new LibAny.DrawingManager(chart, series, { ...opts, bars:barsOnce(series) })), views = m.axisViews.bind(m);
  m.axisViews = () => { const v = views(); return { ...v, time:labelsInView(v.time, chart.timeScale().width()) } };
  return m;
}
  const wrap = container.parentElement as HTMLElement;

  /* ---- persistence adapter (backend: replace the bodies with fetch calls) ---- */
  const tf = ctx.M.tf || 'D', barOf = ctx.M.barOf, lastSession = (ctx.endDates || dates)[dates.length - 1];
  /* EXEC-DRAW-ALL-TF (user 2026-11-01, "Ok C", replacing C7.2 A): one set of drawings per ticker (and per Flow Timeline)
     for every timeframe; each point keeps its own time and is shown on this timeframe's candle that holds it. The
     intraday set kept apart before (`.intraday`) is merged into it once. */
  const intraday = !!ctx.M.intraday;
  const memos = new Map<string, TimeMemo>();                // F7: per saved set, the points this timeframe moved
  /* EXEC-DRAW-PANES (user 2026-11-07: "semua gambar harus di simpan di akun EDGE, sama seperti trading view"): live, every
     set is kept on the EDGE account (data/drawingsApi.ts): the price chart's (key = the ticker), each Flow Timeline's
     (`flow.TICKER`) and each indicator pane's (`pane.TICKER.<pane id>`); this browser keeps a set only while the account
     cannot be reached. The fixture keeps the browser's storage (the reference's behaviour). */
  /* track guest: a visitor without an account has no account to keep drawings in, and its browser keeps nothing either
     (as for a plan whose drawings the account refuses, re-check R1-19): its drawings last as long as the page */
  const guest = ctx.M.mode === 'live' && !!ctx.M.locks?.guest;
  /* EXEC-REFINE-17DEC RF36 (ERRORS M990; the user 2026-12-19, UD500: "A Gambar per layout"): every set is the open layout's
     (data/drawingsApi.ts drawingScope). The page learns it once: the open layout's mark (app/layouts.ts), while the plan
     holds layouts; a chart frame of a multi-chart Terminal takes its main page's, so the charts of one layout share a
     ticker's drawings. Save layout, Make a copy or the open layout deleted change it in place (onChange below); opening a
     layout reloads the page. The guest's page memory and the fixture's browser keys are keyed by the layout as well
     (repo.key), and the undo history takes no drawing from one layout into another (push). */
  learnScope(ctx);
  if (!CELL) (window as any).__mlDrawingLayout = () => drawingScope.layout();
  /* UD502 B: a layout's first save or removal of a set it showed from those kept without a layout makes it the layout's own;
     the alerts made before RF36 on it stay on the kept set: said once (keptNote), and the marks read again (they leave) */
  const acct = ctx.M.mode === 'live' && !guest ? accountDrawings(say, 400, (t, s) => {
    const n = t === SYMBOL ? ctx.alerts?.keptOutside(s) ?? 0 : 0;
    if(n) say(keptNote(n));
    ctx.alerts?.refresh();
  }) : null;
  if (acct && !CELL) drawingScope.flushWith(acct.flush);
  /* where a day without a candle starts on an intraday chart: 09:00, the exchange's open; a market of the asset door: the
     earliest time of day its own candles open (00:00 where it never closes) */
  const dayOpen = ctx.M.market && ctx.M.intraday ? dates.reduce((m: string, k: string) => k.slice(11, 16) < m ? k.slice(11, 16) : m, '23:59') : '09:00';
  const page = new Map<string, string>();
  const keep = guest ? { get:(k: string) => page.get(k) ?? null, set:(k: string, v: string) => { page.set(k, v) }, remove:(k: string) => { page.delete(k) } } : store;
  const where = (key: string): [string, string] => key.startsWith('flow.') ? [key.slice(5), 'flow']
    : key.startsWith('pane.') ? [key.split('.')[1], 'pane_' + key.split('.')[2]] : [key, 'chart'];
  const repo = {
    key: (symbol: string) => localKey(drawingScope.layout(), symbol),
    /** a set as the chart shows it; the first view waits for the sets it opens with (ERRORS M1080) */
    load: (symbol: string) => { const p = repo.read(symbol); holdView(p); return p },
    read: async (symbol: string) => {
      const legacy = keep.get(`${repo.key(symbol)}.intraday`);
      if (legacy !== null) { keep.set(repo.key(symbol), mergeSets(keep.get(repo.key(symbol)) || '[]', legacy)); keep.remove(`${repo.key(symbol)}.intraday`) }
      const json = acct ? await acct.load(...where(symbol), repo.key(symbol)) : keep.get(repo.key(symbol)) || '[]';
      const shown = intraday ? onIntradayCandles(json, dates, dayOpen) : onDailyCandles(json, barOf, lastSession, tf !== 'D');
      memos.set(symbol, shownTimes(json, shown));
      return shown;
    },
    save: (symbol: string, json: string) => {
      const stored = storedTimes(json, memos.get(symbol) || new Map());
      if (acct) acct.save(...where(symbol), stored, repo.key(symbol)); else keep.set(repo.key(symbol), stored);
      return Promise.resolve();
    },
    /** a pane's set when the user removes the pane (2A: its drawings go with it; Undo brings them back through save) */
    forget: (symbol: string) => { if (acct) acct.remove(...where(symbol)); keep.remove(repo.key(symbol)) }
  };

  /* EXEC-XABCD-PREVIEW (user 2026-11-11: "X A B C D yang biru adalah tradingview ... masukan exec untuk di benarkan", go
     "Ini"): while a pattern's points are being placed, TradingView already draws the pattern so far (labels, fill, the
     ratios of the legs placed). The library previews the patterns (XABCD, ABCD, Cypher, Head and shoulders, Triangle
     pattern, Three drives, Elliott waves) as a bare polyline, although its own scene of a pattern draws any number of
     points. The preview of such a tool is that scene of the points placed plus the aim point; any other tool, or a point
     off screen, keeps the library's preview. */
  const PATTERN_KINDS = new Set(['abcd-pattern', 'xabcd-pattern', 'cypher-pattern', 'head-and-shoulders', 'triangle-pattern',
    'three-drives-pattern', 'elliott-impulse', 'elliott-correction', 'elliott-triangle', 'elliott-double-combo', 'elliott-triple-combo']);
  function patternPreview(mgr: any) {
    const own = mgr.previewScene.bind(mgr);
    mgr.previewScene = (w: number, h: number) => {
      const spec = mgr.spec, pending = mgr.pending, cursor = mgr.cursor;
      if (!spec || !PATTERN_KINDS.has(spec.kind) || !pending?.length || !cursor) return own(w, h);
      try {
        const coords = mgr.coords, at = mgr.dataAt(mgr.aimAt(cursor));
        if (!at) return own(w, h);
        const points = [...pending, at].slice(0, spec.pointCount);
        const pts = points.map((q: any) => { const x = coords.timeToX(q.time), y = coords.priceToY(q.price); return x == null || y == null ? null : { x, y } });
        if (pts.some((q: any) => !q)) return own(w, h);
        const d = { id:'__preview__', kind:spec.kind, points, style:LibAny.defaultStyleFor(spec.kind) };
        /* the placed points carry TradingView's open anchor rings; the aim point does not */
        return [...LibAny.sceneOf(d, pts, { w, h, coords, selected:false }), { t:'anchors', pts:pts.slice(0, pending.length) }];
      } catch { return own(w, h) }
    };
  }
  const prefs = { magnet: store.get('ml.draw.magnet') === '1' };
  /* every new drawing starts black; fib levels follow, semantic colours (long/short position) are kept */
  const INK = '#171717';
  LibAny.setDefaultStyleOverride((kind: string) => {
    const base = LibAny.factoryStyleFor(kind), o: any = { color:INK, textColor:INK };
    if(Array.isArray(base.levels)){ o.levels = base.levels.map((l: any) => ({ ...l, color:INK })); o.fillBackground = false }   // black bands would stack into a grey slab
    /* EXEC-DRAW-DRAG-TOOLS (2026-11-10): a filled tool (Rectangle, the measurers) fills with the ink, light (a black fill
       at the library's 50% would hide the candles), and a label drawn on the ink (the measurers' white text) stays white:
       black text on its black label could not be read */
    if(base.backgroundColor){ o.backgroundColor = INK; o.transparency = Math.max(base.transparency ?? 0, 85); if(base.textColor === '#ffffff') o.textColor = '#ffffff' }
    return o;
  });
  const dm = manager(chart, candle, { magnet: prefs.magnet ? 'weak' : 'off', stayInDrawingMode: false });
  patternPreview(dm);
  /* EXEC-SYNC-15DES SY5 (user 2026-12-15: "Tombol alat gambar membuka kotak sign in atau upgrade."): a principal that
     holds no terminal.drawings (read from the server's access, never from a plan's name) draws nothing: arming a tool
     opens EDGE's box (sign in for a visitor, upgrade for an account). The gate is this manager's own setTool, the one
     place every path arms a tool through (a toolbar button, a menu's item, a shortcut); the Flow's and a pane's managers
     take a tool only from an armed one, so a new path needs no line here. Leaving a tool (null) stays free. */
  const drawLocked = ctx.M.mode === 'live' && !!ctx.M.locks?.feature('terminal.drawings');
  if(drawLocked){
    const leave = dm.setTool.bind(dm);
    dm.setTool = (kind: string | null) => { if(kind) askLocked({ kind:'feature', id:'terminal.drawings', name:'Chart drawings' }); else leave(null) };
  }
  const listeners: ((json: string) => void)[] = [];
  /* live: the drawings of each Flow Timeline (EXEC-TERMINAL-FRESH: the chart's own; EXEC-TERMINAL-ASSETS: one more per added
     asset), each with its chart, plot element and .flow-wrap */
  interface FlowHost { m: any; chart: any; el: HTMLElement; wrap: HTMLElement; input: HTMLInputElement; kind?: 'flow' | 'pane'; reload?: () => void }
  const hosts = new Set<FlowHost>();
  const flowArmed = () => [...hosts].find(h => h.m.tool()) || null;
  // EXEC-IDX-REDIS-PILOT tahap 1: an armed drawing tool holds back the page's build for a new live candle (app/liveBar.ts)
  (ctx.busyHooks ||= []).push(() => !!dm.tool() || !!flowArmed());

  /* ---- history: one snapshot per finished gesture / command ---- */
  /* RF36: a step is the layout's it was taken in; after Make a copy, or the open layout deleted, it does nothing */
  let scopeGen = 0;
  const push = layoutHistory(oneStep(Hist), () => scopeGen);   // the surfaces of one gesture are one step (ERRORS M1021)
  let base = dm.exportJSON(), pressed = false, timer: any = 0;
  const setDrawings = (json: string) => { dm.importJSON(json); base = dm.exportJSON(); repo.save(SYMBOL, base); listeners.forEach(fn => fn(base)); syncRemove() };
  const settle = () => {
    const now = dm.exportJSON();
    if(now === base) return;
    const before = base; base = now;
    push(() => setDrawings(before), () => setDrawings(now));
    repo.save(SYMBOL, now); listeners.forEach(fn => fn(now)); syncRemove();
  };
  const queueSettle = () => { clearTimeout(timer); timer = setTimeout(settle, 0) };
  dm.on('change', () => { if(!pressed) queueSettle() });

  /* ---- EXEC-TERMINAL-ALERTS A6 (decision 5, the user 2026-12-17): a drawing an alert reads ----
     Removing it asks first, on every way a drawing is removed (the toolbar's trash, the right-click menus, Delete or
     Backspace), with the mockup's words; the server then removes the alerts of every drawing its set no longer holds
     (app/drawings.py), and the marks are read again. A drawing with an alert carries an alarm mark at its first point. */
  /* UD502 B: the question counts the alerts the removal deletes (removedBy): in a layout an alert made before RF36 is not one,
     it stays on the drawing kept outside layouts (keptNote says so after the save); its mark shows while the layout
     inherits the set (byDrawing) */
  const alertedBy = (ids: readonly string[]) => {
    const m = ctx.alerts?.removedBy(); if(!m || !ids.length) return 0;
    const want = new Set(ids), seen = new Set<string>();
    for(const [k, list] of m) if(want.has(k.slice(k.indexOf('/') + 1))) list.forEach(a => seen.add(a.alert_id));
    return seen.size;
  };
  const okToRemove = async (ids: readonly string[]) => {
    const n = alertedBy(ids); if(!n) return true;
    const many = ids.length > 1, used = n === 1 ? 'an alert' : `${n} alerts`;
    // UD343 (ALERTS_MOCKUP box 9): the question, then what removing does
    const sub = many ? `Removing ${ids.length} drawings deletes the ${n === 1 ? 'alert that uses' : `${n} alerts that use`} them.`
      : `Removing the drawing from the chart deletes its ${n === 1 ? 'alert' : `${n} alerts`} too.`;
    const yes = await confirmBox(many ? `These drawings are used in ${used}. Remove them anyway?` : `This drawing is used in ${used}. Remove it anyway?`, 'Remove', true, sub);
    if(yes) setTimeout(() => ctx.alerts?.refresh(), 1500);              // after the set is saved (accountDrawings' pause)
    return yes;
  };
  const managers = (): DrawManager[] => [dm, ...[...hosts].map(h => h.m)];
  const allIds = () => managers().flatMap(m => m.drawings().map((d: any) => d.id));
  document.addEventListener('keydown', (e: KeyboardEvent) => {
    if((e.key !== 'Delete' && e.key !== 'Backspace') || /^(INPUT|SELECT|TEXTAREA)$/.test((e.target as HTMLElement)?.tagName) || (e.target as HTMLElement)?.isContentEditable) return;
    const owners = managers().filter(m => m.selection().length);
    const ids = owners.flatMap(m => m.selection().filter((id: string) => !m.get(id)?.locked));
    if(!alertedBy(ids)) return;                                       // the library removes them as before
    e.preventDefault(); e.stopImmediatePropagation();
    okToRemove(ids).then(yes => { if(yes) owners.forEach(m => m.selection().filter((id: string) => !m.get(id)?.locked).forEach((id: string) => m.remove(id))) });
  }, true);
  /* the alarm marks: at each drawing's first point, its alerts' count and conditions on hover, a click opens the list */
  const marks = document.createElement('div'); marks.className = 'dr-alarms'; container.appendChild(marks);
  const ALARM_MARK = '<svg viewBox="0 0 20 20" width="12" height="12" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><circle cx="10" cy="11" r="5.5"/><path d="M10 8.2V11l1.8 1.4M3.6 5.2l2.2-1.8M16.4 5.2l-2.2-1.8"/></svg>';
  const TRIG: Record<string, string> = { once:'Once only', bar:'Once per bar', bar_close:'Once per bar close', minute:'Once per minute' };
  const markTip = document.createElement('div'); markTip.className = 'dr-alarm-tip'; markTip.hidden = true; markTip.setAttribute('role', 'tooltip');
  document.body.appendChild(markTip);
  function showMarkTip(b: HTMLElement, text: string) {
    markTip.innerHTML = '<b></b><span>Click to edit the alert</span>'; (markTip.firstChild as HTMLElement).textContent = text;
    markTip.hidden = false;
    const r = b.getBoundingClientRect(), w = markTip.offsetWidth, h = markTip.offsetHeight;
    markTip.style.left = `${Math.max(8, Math.min(r.right + 6, innerWidth - w - 8))}px`;
    markTip.style.top = `${Math.max(8, Math.min(r.top + r.height / 2 - h / 2, innerHeight - h - 8))}px`;
  }
  function hideMarkTip() { markTip.hidden = true }
  let marksFrame = 0, flash: { key: string; until: number } | null = null;
  function paintMarks() {
    marksFrame = 0;
    const m = ctx.alerts?.byDrawing(); marks.innerHTML = '';
    if(!m || !m.size) return;
    let lw = 0; try { lw = chart.priceScale('left').width() || 0 } catch(e) { /* no left scale */ }   // the plot starts after the left axis
    /* the price chart's drawings, and (ERRORS M845) each indicator pane's, on its own series below the pane's top */
    const top = container.getBoundingClientRect().top;
    const places: { set: string; m: any; series: any; dy: number }[] = ctx.displayMode === 'return' ? [] : [{ set:'chart', m:dm, series:candle, dy:0 }];   // on Return its drawings are hidden (M1032)
    for(const h of paneHosts.values() as Iterable<any>) {
      const r = h.series?.getPane?.().getHTMLElement?.()?.getBoundingClientRect?.();
      if(r && h.inst?.on !== false && !h.inst?.fold) places.push({ set:`pane_${h.inst.pid}`, m:h.m, series:h.series, dy:r.top - top });
    }
    for(const pl of places) for(const d of pl.m.drawings() as any[]) {
      const list = m.get(`${pl.set}/${d.id}`); if(!list?.length || !d.points?.length) continue;
      const p = d.points[0], x = chart.timeScale().timeToCoordinate(p.time), y0 = pl.series.priceToCoordinate(p.price);
      if(x === null || y0 === null) continue;
      const y = y0 + pl.dy;
      const b = document.createElement('button'); b.type = 'button'; b.className = 'dr-alarm'; b.innerHTML = ALARM_MARK;
      if(flash && flash.key === `${pl.set}/${d.id}` && Date.now() < flash.until) b.classList.add('dr-flash');   // L4: just shown from the Alerts panel
      b.style.left = `${Math.round(x + lw) - 20}px`; b.style.top = `${Math.round(y) - 9}px`;
      /* ALERTS_MOCKUP box 1 (ERRORS M911): "1 alert · Crossing · Once per bar": what each alert does with this line (its
         condition's operator), not its name (the name can be long and is in the dialog) */
      const opOf = (a: any) => { const c = (a.conditions ?? []).find((x: any) => x.kind === 'drawing' && x.drawing?.drawing_id === d.id);
        return c ? drawingOps(d.kind).find(o => o.op === c.op)?.label ?? String(c.op) : a.name };
      const tip = `${list.length} alert${list.length > 1 ? 's' : ''} · ${list.map(a => `${opOf(a)} · ${TRIG[a.trigger] ?? a.trigger}`).join('; ')}`;
      b.setAttribute('aria-label', `${tip} (${list.map(a => a.name).join('; ')}). Click to edit the alert`);   // a reader hears which alert
      // UD343 (ALERTS_MOCKUP box 1): the summary in a dark card over the mark, not the browser's tooltip
      b.onpointerenter = () => showMarkTip(b, tip); b.onpointerleave = hideMarkTip; b.onfocus = () => showMarkTip(b, tip); b.onblur = hideMarkTip;
      b.onclick = () => ctx.alerts?.edit(list[0]);                      // ALERTS_MOCKUP box 1: a click opens the edit dialog
      marks.appendChild(b);
    }
  }
  const queueMarks = () => { if(!marksFrame) marksFrame = requestAnimationFrame(paintMarks) };
  /* EXEC-ALERT-LAYOUTS L4: the price scale settles after the view moved (its autoscale, a glide of smoothNav), and no event says
     so: the marks are placed once more after the moves end, so a mark stays on its line */
  let settleT: unknown;
  const marksOnRange = () => { queueMarks(); restTimers.clear(settleT); settleT = restTimers.set(queueMarks, 350) };
  if(ctx.alerts) {
    ctx.alerts.onChange(queueMarks); dm.on('change', queueMarks);
    chart.timeScale().subscribeVisibleLogicalRangeChange(marksOnRange);
    onDispose(() => { cancelAnimationFrame(marksFrame); restTimers.clear(settleT); try { chart.timeScale().unsubscribeVisibleLogicalRangeChange(marksOnRange) } catch(e) { /* the chart is gone */ } });
  }
  /** the drawing's value at the newest candle, for the dialog's "now 9,860" (shared/alert-geometry.ts) */
  const valueNow = (d: any, level?: number): number | null => {
    const keys = ctx.dates.map((t: any) => keyOfTime(t) ?? '');
    const g = drawingSeries({ type:d.kind, points:d.points, style:d.style }, keys, level);
    const s = g?.value ?? g?.upper; if(!s || !s.length) return null;
    const v = s[s.length - 1]; return Number.isFinite(v) ? v : null;
  };
  container.addEventListener('pointerdown', () => { pressed = true }, true);
  window.addEventListener('pointerup', () => { pressed = false; queueSettle() });

  /* ---- drag-release finishes a 2-point tool (the library places a point on press only); used by the price chart and,
          live, by the Flow chart (EXEC-TERMINAL-FRESH) ---- */
  const isTwoPoint = (kind: string | null) => { const s = kind && LibAny.OVERLAY_SPECS[kind]; return !!s && s.pointCount === 2 && !s.variableLength && !s.freehand };
  function dragFinish(mgr: any, el: HTMLElement) {
    const live = typeof mgr === 'function', m = { tool:() => (live ? mgr() : mgr).tool(), drawings:() => (live ? mgr() : mgr).drawings() };   // a pane's manager can be replaced (EXEC-DRAW-PANES rebind)
    let press: { x: number; y: number; count: number; synthetic: boolean } | null = null;
    el.addEventListener('pointerdown', (e: any) => {
      const kind = m.tool();
      press = (e.button === 0 && isTwoPoint(kind)) ? { x:e.clientX, y:e.clientY, count:m.drawings().length, synthetic:!!e.__synthetic } : null;
    }, true);
    window.addEventListener('pointerup', (e: any) => {
      const p = press; press = null;
      if(!p || e.__synthetic || !isTwoPoint(m.tool()) || m.drawings().length !== p.count) return;   // first point not pending any more
      if(Math.hypot(e.clientX - p.x, e.clientY - p.y) < 6) return;                                     // a plain click: wait for the 2nd click
      const target = document.elementFromPoint(e.clientX, e.clientY) || el;
      const fire = (type: string) => { const ev: any = new PointerEvent(type, { bubbles:true, cancelable:true, composed:true, clientX:e.clientX, clientY:e.clientY, button:0, buttons:type === 'pointerdown' ? 1 : 0, pointerId:1, isPrimary:true, pointerType:e.pointerType }); ev.__synthetic = true; target.dispatchEvent(ev) };
      fire('pointerdown'); fire('pointerup');
    });
  }
  dragFinish(dm, container);
  /* ERRORS M422: TradingView moves a drawing pressed and dragged at once; the drawing library drags a body only when its
     drawing is already selected (a first press only selected it, and the drag went to the chart). A press on an
     unselected drawing (the one under the pointer, without Ctrl/Cmd for multi-select) selects it before the library
     reads the press, so the same press drags it. */
  function grabOnPress(mgr: () => any, el: HTMLElement) {
    el.addEventListener('pointerdown', (e: PointerEvent) => {
      const m = mgr();
      if(e.button !== 0 || e.ctrlKey || e.metaKey || !m || m.tool()) return;
      const id = m.hoveredId?.();
      if(id && !m.selection().includes(id) && !m.get(id)?.locked) m.select([id]);
    }, true);
  }
  // what is chosen on several surfaces is one choice (drawChoice.ts); before grabOnPress, which chooses the drawing pressed
  choiceOnPress(container, managers, () => [dm, ...[...paneHosts.values()].map(h => h.m)]);
  grabOnPress(() => dm, container);
  tapNear(container, managers, () => [dm, ...[...paneHosts.values()].map(h => h.m)], onPhone);
  /* EXEC-REFINE-23DEC D13: a box drawn with Ctrl or Cmd held (shared/smooth-nav.ts) selects the drawings in it, on every pane
     and Flow chart it covers; a box without any clears the selection. Hidden drawings and those of another timeframe's list
     are the library's `shown`, the same rule its own pointer follows */
  ctx.pickDrawings = r => [{ m:dm, el:container }, ...hosts].forEach(({ m, el }: any) => {
    const pane = (() => { try { return m.series.getPane().getHTMLElement() } catch { return null } })(); if(!pane) return;
    const { w, h } = m.paneSize(), at = { left:el.getBoundingClientRect().left + m.chart.priceScale('left').width(), top:pane.getBoundingClientRect().top, w, h };
    const b = onPane(r, at), seen: string[] = [];
    if(b) for(const d of m.drawings()) { if(!m.shown(d)) continue;
      const pts = (d.points || []).map((q: any) => { const x = m.coords.timeToX(q.time), y = m.coords.priceToY(q.price); return x == null || y == null ? null : { x, y } });
      const whole = pts.length > 0 && pts.every((q: any) => q);         // the library draws and hits a drawing only with all its points
      if(whole && inBox(pts, b, p => !!LibAny.hitTestKind(d, pts, p, w, h, m.coords, false))) seen.push(d.id) }
    if(seen.length || m.selection().length) m.select(seen);
  });

  /* ---- text editor ---- */
  const input = document.createElement('input');
  input.className = 'dr-text'; input.hidden = true; input.placeholder = 'Text'; input.setAttribute('aria-label', 'Drawing text');
  wrap.appendChild(input);
  let editing: { id: string } | null = null;
  const closeText = (save: boolean) => {
    if(!editing) return;
    const { id } = editing, v = input.value.trim(); editing = null; input.hidden = true;
    const cur = dm.get(id); if(!cur) return;
    if(save && v) dm.update({ ...cur, text:v }); else if(!cur.text) dm.remove(id);
  };
  dm.on('textEdit', (d: any, at: any) => {
    editing = { id:d.id };
    input.style.left = (chart.priceScale('left').width() + at.x) + 'px'; input.style.top = at.y + 'px';
    input.value = d.text || ''; input.hidden = false; setTimeout(() => { input.focus(); input.select() }, 0);
  });
  input.addEventListener('keydown', e => { if(e.key === 'Enter'){ e.preventDefault(); closeText(true) } else if(e.key === 'Escape'){ e.stopPropagation(); closeText(false) } });
  input.addEventListener('blur', () => closeText(true));

  /* ---- toolbar (generated) ---- */
  const svg = (body: string) => `<svg viewBox="0 0 28 28" width="28" height="28" fill="none" stroke="currentColor" stroke-width="1.3" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${body}</svg>`;
  const TOOLBAR = [
    { kind:null,              label:'Crosshair',       icon:svg('<path d="M14 5v6.5M14 16.5V23M5 14h6.5M16.5 14H23"/>') },
    { kind:'trend-line',      label:'Trend line',      icon:svg('<path d="M8.5 19.5L19.5 8.5"/><circle cx="7" cy="21" r="2"/><circle cx="21" cy="7" r="2"/>') },
    { kind:'fib-retracement', label:'Fib retracement', icon:svg('<path d="M9.5 9h13M9.5 14h13M9.5 19h13"/><circle cx="7" cy="9" r="1.8"/><circle cx="7" cy="19" r="1.8"/>') },
    { kind:'xabcd-pattern',   label:'XABCD pattern',   icon:svg('<path d="M6.5 19.5l3.5-11 6 9 3-8 3.5 9.5"/><circle cx="6.5" cy="19.5" r="1.7"/><circle cx="10" cy="8.5" r="1.7"/><circle cx="16" cy="17.5" r="1.7"/><circle cx="19" cy="9.5" r="1.7"/><circle cx="22.5" cy="19" r="1.7"/>') },
    { kind:'long-position',   label:'Long position',   icon:svg('<path d="M10 8h12M10 14h12M10 21h12"/><circle cx="7" cy="8" r="1.8"/><circle cx="7" cy="21" r="1.8"/><path d="M15.5 15.5v4h3"/>') },
    { kind:'brush',           label:'Brush',           icon:svg('<path d="M6 21c4-2 5-10 9-10 3 0 2.5 5-.5 8"/><path d="M19 8l2 2 3.5-3.5"/>') },
    { kind:'text',            label:'Text',            icon:svg('<path d="M8 8h12M14 8v13"/>') }
  ];
  const bar = document.createElement('div');
  bar.className = 'dr-bar'; bar.setAttribute('role', 'toolbar'); bar.setAttribute('aria-label', 'Drawing tools'); bar.setAttribute('aria-orientation', 'vertical');
  const button = (label: string, icon: string, onclick: () => void) => {
    const b = document.createElement('button');
    b.type = 'button'; b.className = 'dr-btn'; b.dataset.label = label; b.setAttribute('aria-label', label); b.innerHTML = icon; b.onclick = onclick; bar.appendChild(b); return b;
  };
  const separator = () => { const i = document.createElement('i'); i.className = 'dr-sep'; bar.appendChild(i) };
  TOOLBAR.forEach(t => { const b = button(t.label, t.icon, () => dm.setTool(t.kind && dm.tool() !== t.kind ? t.kind : null)); b.dataset.tool = t.kind || '' });
  separator();
  const magnet = button('Magnet', svg('<path d="M9 7v7a5 5 0 0 0 10 0V7"/><path d="M9 7h3.5v7a1.5 1.5 0 0 0 3 0V7H19"/>'), () => { prefs.magnet = !prefs.magnet; store.set('ml.draw.magnet', prefs.magnet ? '1' : '0'); syncMagnet() });
  separator();
  const removeAsked = async () => {
    const c = chosenOf(managers());
    if(!await okToRemove(c.length ? c.map(x => x.id) : allIds())) return;   // EXEC-TERMINAL-ALERTS A6: a drawing an alert reads
    removeChosen(managers());
  };
  const rm = button('Remove drawings', svg('<path d="M8.5 10h11M12 10V8h4v2M10 10l.8 10h6.4l.8-10"/>'), removeAsked);
  /* on a phone the tools stand hidden: app/phone.ts offers the removal of what is chosen, on every surface, by its tool's own name */
  phoneHooks.drawings = {
    chosen: () => chosenOf(managers()).map(c => [...LINES, ...groups.flatMap(g => g.items), ...TOOLBAR.map(t => ({ id:t.kind, label:t.label }))].find(t => t.id === c.d.kind)?.label ?? 'Drawing'),
    remove: () => { if(chosenOf(managers()).length) void removeAsked() },
    on: () => { const m = chosenOf(managers())[0]?.m; return m && [...hosts].find(h => h.m === m)?.el || container }
  };
  /* EXEC-TERMINAL-LOOK-3 (user 2026-11-06: "toggle ... taruh di bawah trash ... pop-up yang kita tambahkan tadi bisa di-hide",
     "Q1 - A"): hides or shows the filters on every indicator row (names and values stay); kept, and part of a layout */
  if(ctx.M.mode === 'live') {
    const FKEY = 'ml.ind.filters';
    const ft = button('Hide indicator filters', svg('<path d="M7 9h8M19 9h2M7 14h3M14 14h7M7 19h10M21 19h0"/><circle cx="17" cy="9" r="2"/><circle cx="12" cy="14" r="2"/><circle cx="19" cy="19" r="2"/>'), () => setFilters(document.documentElement.classList.contains('ind-filters-off')));
    const setFilters = (on: boolean, keep = true) => {
      document.documentElement.classList.toggle('ind-filters-off', !on);
      ft.classList.toggle('active', !on); ft.setAttribute('aria-pressed', String(!on));
      ft.dataset.label = on ? 'Hide indicator filters' : 'Show indicator filters'; ft.setAttribute('aria-label', ft.dataset.label);
      if(keep) store.set(FKEY, on ? '1' : '0');
    };
    setFilters(store.get(FKEY) !== '0', false);
  }
  wrap.appendChild(bar);

  function syncTool(kind: string | null) {
    if(LINES.some(l => l.id === kind)){ lineType = kind as string; store.set('ml.draw.line', kind as string); syncLineButton() }
    groups.forEach(g => { if(kind && g.items.some(i => i.id === kind)){ g.type = kind; store.set(g.key, kind); syncGroup(g) } });
    const inGroup = (id: string | undefined) => (id === 'trend-line' && LINES.some(l => l.id === kind))
      || groups.some(g => g.tool === id && g.items.some(i => i.id === kind));
    bar.querySelectorAll<HTMLElement>('.dr-btn[data-tool]').forEach(b => { const on = b.dataset.tool === (kind || '') || inGroup(b.dataset.tool); b.classList.toggle('active', on); b.setAttribute('aria-pressed', String(on)) });
    wrap.classList.toggle('dr-tool', !!kind);
    hosts.forEach(h => { if(h.kind !== 'pane') h.wrap.classList.toggle('dr-tool', !!kind && FLOW_TOOLS.has(kind)) });   // the Flow takes FLOW_TOOLS only
    applyCursor();
  }
  function syncMagnet() {
    dm.setMagnet(prefs.magnet ? 'weak' : 'off');
    magnet.classList.toggle('active', prefs.magnet); magnet.setAttribute('aria-pressed', String(prefs.magnet));
    magnet.dataset.label = prefs.magnet ? 'Magnet on (snaps to candles)' : 'Magnet off';
  }
  function syncRemove() {
    const n = chosenOf(managers()).length, sel = n > 0, any = managers().some(m => m.drawings().length > 0);
    rm.disabled = !sel && !any;
    rm.dataset.label = sel ? n > 1 ? `Remove ${n} selected drawings` : 'Remove selected drawing' : 'Remove all drawings'; rm.setAttribute('aria-label', rm.dataset.label);
    phoneHooks.chose?.();
  }
  const fitBar = () => { bar.style.bottom = chart.timeScale().height() + 'px' };
  new ResizeObserver(fitBar).observe(container); fitBar();

  /* ---- cursor type (Cross / Dot / Arrow / Demonstration) ----
     One setting, applied in one place (applyCursor): crosshair lines + axis labels on both charts,
     the native mouse cursor (CSS classes) and a small overlay canvas for Dot and Demonstration.
     While a drawing tool is armed the cursor falls back to Cross, so placing points stays precise. */
  const CURSORS = [
    { id:'cross', label:'Cross',         icon:svg('<path d="M14 5v6.5M14 16.5V23M5 14h6.5M16.5 14H23"/>') },
    { id:'dot',   label:'Dot',           icon:svg('<circle cx="14" cy="14" r="2.8" fill="currentColor" stroke="none"/>') },
    { id:'arrow', label:'Arrow',         icon:svg('<path d="M9.5 6.5v15l3.8-3.6 2.9 5.8 2.5-1.2-2.9-5.6h5.2z"/>') },
    { id:'demo',  label:'Demonstration', icon:svg('<circle cx="14" cy="14" r="10"/><path d="M11.2 9.8v8.6l2.3-2.1 1.8 3.4 1.5-.8-1.8-3.2h3.1z"/>') }
  ];
  let cursorType = store.get('ml.draw.cursor') as string; if(!CURSORS.some(c => c.id === cursorType)) cursorType = 'cross';
  const effCursor = () => dm.tool() ? 'cross' : cursorType;

  const fx = document.createElement('canvas'); fx.className = 'dr-fx'; wrap.insertBefore(fx, bar);
  const fxc = fx.getContext('2d') as CanvasRenderingContext2D;
  let mouse: { x: number; y: number } | null = null, trail: { x: number; y: number; t: number }[] = [], raf = 0;
  const sizeFx = () => { const r = wrap.getBoundingClientRect(), k = window.devicePixelRatio || 1; fx.width = r.width * k; fx.height = r.height * k; fxc.setTransform(k, 0, 0, k, 0, 0) };
  new ResizeObserver(sizeFx).observe(wrap); sizeFx();
  const plotBox = () => {                                   // chart-plot rectangle in wrap coordinates
    const w = wrap.clientWidth, h = wrap.clientHeight;
    const l = chart.priceScale('left').width(), r = chart.priceScale('right').width(), b = chart.timeScale().height();
    return { x0:l, x1:w - r, y0:0, y1:h - b };
  };
  function paintFx(now: number) {
    fxc.clearRect(0, 0, fx.width, fx.height);
    const t = effCursor();
    if(!mouse || (t !== 'dot' && t !== 'demo')) { trail = []; return }
    if(t === 'dot') {
      fxc.beginPath(); fxc.arc(mouse.x, mouse.y, 2.5, 0, 7); fxc.fillStyle = '#171717'; fxc.fill();
      fxc.lineWidth = 1.5; fxc.strokeStyle = '#fff'; fxc.stroke(); return;
    }
    trail = trail.filter(p => now - p.t < 650);
    for(let i = 1; i < trail.length; i++) {
      const a = trail[i - 1], b = trail[i], age = (now - b.t) / 650;
      fxc.beginPath(); fxc.moveTo(a.x, a.y); fxc.lineTo(b.x, b.y);
      fxc.strokeStyle = `rgba(238,64,64,${(1 - age) * .55})`; fxc.lineWidth = 6 * (1 - age) + 1; fxc.lineCap = 'round'; fxc.stroke();
    }
    fxc.beginPath(); fxc.arc(mouse.x, mouse.y, 13, 0, 7); fxc.fillStyle = 'rgba(238,64,64,.28)'; fxc.fill();
    fxc.lineWidth = 1.5; fxc.strokeStyle = 'rgba(238,64,64,.9)'; fxc.stroke();
    fxc.beginPath(); fxc.arc(mouse.x, mouse.y, 3, 0, 7); fxc.fillStyle = '#ee4040'; fxc.fill();
    if(trail.length) raf = requestAnimationFrame(paintFx);
  }
  const repaint = () => { cancelAnimationFrame(raf); raf = requestAnimationFrame(paintFx) };
  wrap.addEventListener('pointermove', (e: any) => {
    const r = wrap.getBoundingClientRect(), x = e.clientX - r.left, y = e.clientY - r.top, b = plotBox();
    const live = x > Math.max(b.x0, onPhone() ? 0 : 41) && x < b.x1 && y > b.y0 && y < b.y1 && !e.target.closest('.dr-bar,.dr-menu');
    wrap.classList.toggle('cur-live', live);
    mouse = live ? { x, y } : null;
    if(mouse && effCursor() === 'demo') trail.push({ x, y, t:performance.now() });
    repaint();
  });
  wrap.addEventListener('pointerleave', () => { mouse = null; wrap.classList.remove('cur-live'); trail = []; repaint() });

  function applyCursor() {
    const t = effCursor(), lines = t === 'cross', labels = t === 'cross' || t === 'dot';
    chart.applyOptions({ crosshair:{ vertLine:{ visible:lines, labelVisible:labels }, horzLine:{ visible:lines, labelVisible:labels } } });
    const fx = { crosshair:{ vertLine:{ visible:lines, labelVisible:labels }, horzLine:{ visible:lines } } };
    ctx.flowChart.applyOptions(fx); hosts.forEach(h => { if(h.kind !== 'pane' && h.chart !== ctx.flowChart) h.chart.applyOptions(fx) });
    CURSORS.forEach(c => wrap.classList.toggle('cur-' + c.id, c.id === t));
    const cur = CURSORS.find(c => c.id === cursorType)!;
    cb.innerHTML = cur.icon; cb.dataset.label = 'Cursor: ' + cur.label; cb.setAttribute('aria-label', cb.dataset.label);
    cursorMenu.check(cursorType);
    repaint();
  }

  /* ---- toolbar pop-up menus (cursor type, line tools) share one small factory ---- */
  interface MenuItem { id: string; label: string; icon: string; keys?: string }
  interface Menu { el: HTMLElement; items: MenuItem[]; check(id: string): void; close(refocus: boolean): void; open(): void }
  const menus: Menu[] = [];
  function popMenu(btn: HTMLElement, items: MenuItem[], opt: { label: string; wide?: boolean; beforeOpen?: () => void; pick: (it: any) => void }) {
    const el = document.createElement('div');
    el.className = 'dr-menu' + (opt.wide ? ' wide' : ''); el.hidden = true; el.setAttribute('role', 'menu'); el.setAttribute('aria-label', opt.label);
    btn.classList.add('has-menu'); btn.setAttribute('aria-haspopup', 'menu'); btn.setAttribute('aria-expanded', 'false');
    items.forEach(it => {
      const m = document.createElement('button');
      m.type = 'button'; m.className = 'dr-mi'; m.dataset.id = it.id; m.setAttribute('role', 'menuitemradio');
      m.innerHTML = it.icon + '<span>' + it.label + '</span>' + (it.keys ? '<kbd>' + it.keys + '</kbd>' : '');
      m.onclick = () => { close(true); opt.pick(it) };
      el.appendChild(m);
    });
    wrap.appendChild(el);
    const api: Menu = { el, items,
      check: id => el.querySelectorAll<HTMLElement>('.dr-mi').forEach(m => m.setAttribute('aria-checked', String(m.dataset.id === id))),
      close, open };
    function close(refocus: boolean) { el.hidden = true; btn.setAttribute('aria-expanded', 'false'); if(refocus) btn.focus() }
    function open() {
      menus.forEach(x => x !== api && x.close(false));
      el.style.top = (bar.offsetTop + btn.offsetTop) + 'px'; el.hidden = false; btn.setAttribute('aria-expanded', 'true');
      ((el.querySelector('[aria-checked="true"]') || el.firstChild) as HTMLElement).focus();
    }
    btn.onclick = () => { if(el.hidden){ if(opt.beforeOpen) opt.beforeOpen(); open() } else close(false) };
    document.addEventListener('pointerdown', e => { if(!el.hidden && !el.contains(e.target as Node) && !btn.contains(e.target as Node)) close(false) });
    el.addEventListener('keydown', e => {
      const list = [...el.children] as HTMLElement[], k = list.indexOf(document.activeElement as HTMLElement);
      if(e.key === 'Escape') { e.stopPropagation(); close(true) }
      else if(e.key === 'ArrowDown') { e.preventDefault(); list[(k + 1) % list.length].focus() }
      else if(e.key === 'ArrowUp') { e.preventDefault(); list[(k + list.length - 1) % list.length].focus() }
    });
    menus.push(api); return api;
  }

  /* cursor menu: the first toolbar button */
  const cb = bar.querySelector('.dr-btn[data-tool=""]') as HTMLElement;
  const cursorMenu = popMenu(cb, CURSORS, {
    label:'Cursor type',
    beforeOpen: () => dm.setTool(null),                       // opening the cursor menu leaves any armed drawing tool
    pick: c => { cursorType = c.id; store.set('ml.draw.cursor', c.id); dm.setTool(null); applyCursor() }
  });

  /* line menu: the Trend line button groups the line-type tools */
  const LINES: MenuItem[] = [
    { id:'trend-line',      label:'Trend line',      keys:'Alt + T', icon:TOOLBAR.find(t => t.kind === 'trend-line')!.icon },
    { id:'horizontal-line', label:'Horizontal line', keys:'Alt + H', icon:svg('<path d="M5 14h6.8M16.2 14H23"/><circle cx="14" cy="14" r="2.2"/>') },
    { id:'horizontal-ray',  label:'Horizontal ray',  keys:'Alt + J', icon:svg('<circle cx="7" cy="14" r="2.2"/><path d="M9.2 14H23"/>') },
    /* EXEC-TERMINAL-1026B F2 (user 2026-10-26: "boleh tambahkan sejajar dengan horizontal ray"): a line from two points that
       runs on past the second; live layout only, the fixture's menu stays the reference's (1:1 check) */
    ...(document.documentElement.classList.contains('fit')
      ? [{ id:'ray', label:'Ray', keys:'', icon:svg('<circle cx="7" cy="21" r="2.2"/><circle cx="14" cy="14" r="2.2"/><path d="M8.6 19.4l3.8-3.8M15.6 12.4L23 5"/>') }] : []),
    { id:'vertical-line',   label:'Vertical line',   keys:'Alt + V', icon:svg('<path d="M14 5v6.8M14 16.2V23"/><circle cx="14" cy="14" r="2.2"/>') },
    /* EXEC-DRAW-DRAG-TOOLS (user 2026-11-10, "A", "hanya d chart"): TradingView's Channels group sits with the lines; the
       price chart only (not in FLOW_TOOLS) */
    ...(document.documentElement.classList.contains('fit')
      ? [{ id:'parallel-channel', label:'Parallel channel', keys:'', icon:svg('<path d="M6 17.5L17.5 6M10.5 22L22 10.5"/><circle cx="6" cy="17.5" r="1.8"/><circle cx="17.5" cy="6" r="1.8"/><circle cx="22" cy="10.5" r="1.8"/>') }] : [])
  ];
  let lineType = store.get('ml.draw.line') as string; if(!LINES.some(l => l.id === lineType)) lineType = 'trend-line';
  const lb = bar.querySelector('.dr-btn[data-tool="trend-line"]') as HTMLElement;
  const lineMenu = popMenu(lb, LINES, { label:'Lines', wide:true, pick: l => dm.setTool(l.id) });
  function syncLineButton() {
    const l = LINES.find(x => x.id === lineType)!;
    lb.innerHTML = l.icon; lb.dataset.label = l.label; lb.setAttribute('aria-label', l.label); lineMenu.check(lineType);
  }
  /* EXEC-DRAW-DRAG-TOOLS (user 2026-11-10: "Tambahkan fitur terlampir", option "A", "hanya d chart"): TradingView's
     groups on the buttons that hold them, live layout only (the fixture keeps the reference's toolbar): the Brush button
     holds Shapes (Rectangle, Alt + Shift + R), the Long position button the Measurers (Price range, Date range, Date and
     price range). A group's button shows its last tool, like the line button; none of them is offered on the Flow. */
  interface Group { tool: string; items: MenuItem[]; key: string; type: string; btn: HTMLElement; menu: Menu }
  const groups: Group[] = [];
  const syncGroup = (g: Group) => {
    const it = g.items.find(x => x.id === g.type)!;
    g.btn.innerHTML = it.icon; g.btn.dataset.label = it.label; g.btn.setAttribute('aria-label', it.label); g.menu.check(g.type);
  };
  function toolGroup(tool: string, items: MenuItem[], key: string, label: string) {
    const btn = bar.querySelector(`.dr-btn[data-tool="${tool}"]`) as HTMLElement | null;
    if(!btn) return;
    const saved = store.get(key) as string;
    const g: Group = { tool, items, key, type:items.some(i => i.id === saved) ? saved : tool, btn,
      menu:popMenu(btn, items, { label, wide:true, pick: it => dm.setTool(it.id) }) };
    groups.push(g); syncGroup(g);
  }
  if(document.documentElement.classList.contains('fit')){
    const icon = (kind: string) => TOOLBAR.find(t => t.kind === kind)!.icon;
    toolGroup('brush', [
      { id:'brush', label:'Brush', icon:icon('brush') },
      { id:'rectangle', label:'Rectangle', keys:'Alt + Shift + R', icon:svg('<rect x="7" y="8" width="14" height="12" rx=".5"/><circle cx="7" cy="8" r="1.8"/><circle cx="21" cy="20" r="1.8"/>') }
    ], 'ml.draw.shape', 'Shapes');
    toolGroup('long-position', [
      { id:'long-position', label:'Long position', icon:icon('long-position') },
      { id:'price-range', label:'Price range', icon:svg('<path d="M7 7h14M7 21h14M14 10.5v7M11.5 13L14 10.5l2.5 2.5"/>') },
      { id:'date-range', label:'Date range', icon:svg('<path d="M7 7v14M21 7v14M10.5 14h7M15 11.5l2.5 2.5-2.5 2.5"/>') },
      { id:'date-and-price-range', label:'Date and price range', icon:svg('<rect x="7" y="7" width="14" height="14" rx=".5"/><path d="M14 10.5v7M10.5 14h7"/>') }
    ], 'ml.draw.measure', 'Forecasting and measurement');
  }
  /* SY5: without terminal.drawings every tool button (the cursor's stays) asks at once, also the ones that hold a menu
     (its items could only ask too); it is dimmed and its tooltip says why (styles: .dr-btn[data-lock]) */
  if(drawLocked) bar.querySelectorAll<HTMLElement>('.dr-btn[data-tool]:not([data-tool=""])').forEach(b => {
    b.dataset.lock = lockWord(); b.classList.remove('has-menu'); b.removeAttribute('aria-expanded'); b.setAttribute('aria-haspopup', 'dialog');
    b.onclick = () => dm.setTool(b.dataset.tool as string);
  });
  /* the reference subscribes these after its menus exist; events before then cannot happen (no tool is armed yet) */
  dm.on('tool', syncTool); dm.on('selection', syncRemove); dm.on('change', syncRemove);

  /* EXEC-TERMINAL-FRESH 3 (user 2026-10-27, "GO": "di Flow hanya kelompok Lines yang tersedia (Trend line, Horizontal line,
     Horizontal ray, Ray, Vertical line), gambar disimpan per ticker, bisa di-undo, dan garis bisa ditarik"), live: the Flow
     Timeline has its own drawing manager. A press on the Flow chart while a Flow tool is armed moves that tool to it (other
     tools stay on the price chart); its drawings are kept per ticker under their own key, share the undo history and
     finish a 2-point line on drag-release like the price chart. Replaces the C4 prototype for the Flow chart.
     EXEC-TERMINAL-ASSETS (user 2026-10-28: "untuk draw dan lain-lain, brush function-nya tidak tersedia di panel yang bawah";
     Brush and Text approved, Fib / XABCD / Long position stay on the price chart): Brush and Text join the line tools, and
     every added asset's Flow Timeline gets a manager too (attachFlowDrawings), its drawings kept under that asset's ticker
     (the same key as when it is the chart's own ticker). */
  const FLOW_TOOLS = new Set([...LINES.map(l => l.id).filter(id => id !== 'parallel-channel'), 'brush', 'text']);
  function attachFlow(fchart: any, fseries: any, fEl: HTMLElement, fkey: string) {
    const fwrap = fEl.parentElement as HTMLElement;
    const fdm = manager(fchart, fseries, { magnet:'off', stayInDrawingMode:false });
    const finput = document.createElement('input');
    finput.className = 'dr-text'; finput.hidden = true; finput.placeholder = 'Text'; finput.setAttribute('aria-label', 'Drawing text');
    fwrap.appendChild(finput);
    const host: FlowHost = { m:fdm, chart:fchart, el:fEl, wrap:fwrap, input:finput };
    hosts.add(host);
    let fbase = fdm.exportJSON(), fpressed = false, ftimer: any = 0, alive = true;
    const fset = (json: string) => { if(!alive) return; fdm.importJSON(json); fbase = fdm.exportJSON(); repo.save(fkey, fbase); syncRemove() };
    const fsettle = () => {
      if(!alive) return;
      const now = fdm.exportJSON();
      if(now === fbase) return;
      const before = fbase; fbase = now;
      push(() => fset(before), () => fset(now));
      repo.save(fkey, now); syncRemove();
    };
    const fqueue = () => { clearTimeout(ftimer); ftimer = setTimeout(fsettle, 0) };
    fdm.on('change', () => { if(!fpressed) fqueue() });
    fEl.addEventListener('pointerdown', () => { fpressed = true }, true);
    const onUp = () => { if(fpressed){ fpressed = false; fqueue() } };
    window.addEventListener('pointerup', onUp);
    dragFinish(fdm, fEl);
    choiceOnPress(fEl, managers, () => [fdm]); grabOnPress(() => fdm, fEl); tapNear(fEl, managers, () => [fdm], onPhone);
    fdm.on('tool', (k: any) => { if(!k && !dm.tool() && !flowArmed()) syncTool(null) });
    fdm.on('selection', syncRemove);
    /* the Text tool's editor, as on the price chart */
    let fediting: { id: string } | null = null;
    const fclose = (save: boolean) => {
      if(!fediting) return;
      const { id } = fediting, v = finput.value.trim(); fediting = null; finput.hidden = true;
      const cur = fdm.get(id); if(!cur) return;
      if(save && v) fdm.update({ ...cur, text:v }); else if(!cur.text) fdm.remove(id);
    };
    fdm.on('textEdit', (d: any, at: any) => {
      fediting = { id:d.id };
      finput.style.left = (fchart.priceScale('left').width() + at.x) + 'px'; finput.style.top = at.y + 'px';
      finput.value = d.text || ''; finput.hidden = false; setTimeout(() => { finput.focus(); finput.select() }, 0);
    });
    finput.addEventListener('keydown', e => { if(e.key === 'Enter'){ e.preventDefault(); fclose(true) } else if(e.key === 'Escape'){ e.stopPropagation(); fclose(false) } });
    finput.addEventListener('blur', () => fclose(true));
    /* an armed Flow tool moves to the Flow chart that is pressed (from the price chart or another Flow) */
    fwrap.addEventListener('pointerdown', (e: PointerEvent) => {
      if(e.button !== 0 || (e.target as HTMLElement).closest('.dr-menu,.dr-text')) return;
      const other = flowArmed(), kind = dm.tool() || (other && other !== host ? other.m.tool() : null);
      if(!kind || !FLOW_TOOLS.has(kind)) return;
      dm.setTool(null); if(other && other !== host) other.m.setTool(null);
      fdm.setTool(kind); syncTool(kind);
    }, true);
    flowMenu(host);
    host.reload = () => { const g = scopeGen; repo.load(fkey).then(json => { if(!alive || g !== scopeGen) return; fdm.importJSON(json); fbase = fdm.exportJSON(); syncRemove() }) };
    host.reload();
    return { manager:fdm, detach(){
      alive = false; clearTimeout(ftimer); window.removeEventListener('pointerup', onUp);
      if(fdm.tool()){ fdm.setTool(null); if(!dm.tool() && !flowArmed()) syncTool(null) }
      hosts.delete(host); try{ fdm.destroy?.() }catch(_){}
      finput.remove(); syncRemove();
    } };
  }
  container.addEventListener('pointerdown', (e: PointerEvent) => {        // and back to the price chart
    if(e.button !== 0) return;
    const h = flowArmed(), kind = dm.tool() || (h ? h.m.tool() : null); if(!kind) return;
    /* EXEC-DRAW-PANES: a press in an indicator pane takes a line tool (FLOW_TOOLS) to that pane's manager; any other tool
       stays where it is (the price chart's manager ignores a press outside its pane) */
    const pane = paneHostAt(e.clientY);
    if(pane){ if(!FLOW_TOOLS.has(kind) || pane.m.tool() === kind) return; dm.setTool(null); if(h && h !== pane) h.m.setTool(null); pane.m.setTool(kind); syncTool(kind); return }
    if(h){ h.m.setTool(null); dm.setTool(kind); syncTool(kind) }
  }, true);
  let lastPtr: { x: number; y: number; t: number } | null = null;
  document.addEventListener('keydown', (e: any) => {
    if(!e.altKey || e.ctrlKey || e.metaKey || typingIn(e.target)) return;
    const hit = e.shiftKey ? (e.code === 'KeyR' && groups.length ? 'rectangle' : undefined)
      : ({ KeyT:'trend-line', KeyH:'horizontal-line', KeyJ:'horizontal-ray', KeyV:'vertical-line' } as Record<string, string>)[e.code];
    if(!hit) return;
    e.preventDefault(); dm.setTool(hit);
    if(dm.tool() !== hit) return;                               // not armed (SY5: the plan holds no drawings): nothing to place
    /* one-click lines are placed straight away at the pointer, like TradingView; Alt+T and Alt+Shift+R just arm the tool */
    if(hit !== 'trend-line' && hit !== 'rectangle' && lastPtr && Date.now() - lastPtr.t < 60000){
      const el = document.elementFromPoint(lastPtr.x, lastPtr.y);
      if(el && container.contains(el)){
        const o: any = { bubbles:true, cancelable:true, composed:true, view:window, clientX:lastPtr.x, clientY:lastPtr.y, button:0, buttons:1, pointerId:1, pointerType:'mouse', isPrimary:true };
        el.dispatchEvent(new PointerEvent('pointerdown', o)); el.dispatchEvent(new MouseEvent('mousedown', o));
        o.buttons = 0;
        el.dispatchEvent(new PointerEvent('pointerup', o)); el.dispatchEvent(new MouseEvent('mouseup', o)); el.dispatchEvent(new MouseEvent('click', o));
      }
    }
  });
  container.addEventListener('pointermove', e => { lastPtr = { x:e.clientX, y:e.clientY, t:Date.now() } });
  container.addEventListener('pointerleave', () => { lastPtr = null });

  /* the vertical pan of a price axis set by hand (ERRORS M422) is app/smoothNav.ts's now (the user 2026-12-12): a drag in a
     pane moves every axis of that pane set by hand, and a press on a drawing still never moves the chart */

  /* ---- right-click menu: Reset chart view / Remove drawings / Remove indicators ---- */
  /* the default view (chart.ts home), never the one the chart was left with (D27): it glides back (app/smoothNav.ts), the
     price axes to the auto-fit */
  const resetView = () => ctx.nav!.reset();
  const iconReset = svg('<path d="M8.5 14a5.5 5.5 0 1 0 1.8-4.1"/><path d="M8.5 7.5v3.4h3.4"/>');
  const iconTrash = svg('<path d="M8.5 10h11M12 10V8h4v2M10 10l.8 10h6.4l.8-10"/>');
  const iconInd   = svg('<path d="M5.5 18l4.5-5 3 3 5-7 4 4.5"/>');
  // ALERTS_MOCKUP box 1 (ERRORS M911): the mockup's alarm with a plus (i-alarm-plus), "add an alert"
  const iconAlarm = svg('<circle cx="13" cy="14.5" r="4.8"/><path d="M13 12.3v2.2l1.4 1M7.8 9.3l1.8-1.6M18.2 9.3l-1.8-1.6"/><path d="M18.5 16.7v3.6M16.7 18.5h3.6"/>');
  const menuEl = document.createElement('div');
  menuEl.className = 'dr-menu ctx'; menuEl.tabIndex = -1; menuEl.hidden = true; menuEl.setAttribute('role', 'menu'); menuEl.setAttribute('aria-label', 'Chart actions');
  wrap.appendChild(menuEl);
  const closeCtx = () => { menuEl.hidden = true };
  /* ERRORS M846 (ALERTS_MOCKUP box 1: "Klik kanan gambar"): a right-click on a drawing makes it the one chosen before the menu
     opens, as TradingView does, so the menu is that drawing's (its alert, its removal); the pointer's drawing is the
     library's hovered one. A right-click away from any drawing keeps the choice as it is. */
  function pickHovered(mgrs: any[]) {
    for(const m of mgrs) {
      const id = m.hoveredId?.(); if(!id || !m.get(id)) continue;
      managers().forEach(o => { if(o !== m && o.selection().length) o.select([]) });
      if(!(m.selection().length === 1 && m.selection()[0] === id)) m.select([id]);
      return m;
    }
    return null;
  }
  function ctxItem(icon: string, label: string, keys: string, enabled: boolean, run: () => void, into: HTMLElement = menuEl) {
    const m = document.createElement('button');
    m.type = 'button'; m.className = 'dr-mi'; m.setAttribute('role', 'menuitem'); m.disabled = !enabled;
    m.innerHTML = icon + '<span>' + label + '</span>' + (keys ? '<kbd>' + keys + '</kbd>' : '');
    m.onclick = () => { into.hidden = true; run() }; into.appendChild(m);
  }
  /* the alert of a chosen drawing (one, that an alert can read): the target the dialog opens on; UD348 C: a position's
     right edge in words, where its alert stops */
  const MON = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'], WD = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];
  const timeWords = (t: unknown) => {
    const iso = typeof t === 'number' ? fromChart(t) : typeof t === 'string' ? t : typeof t === 'object' && t && 'year' in (t as any) ? `${(t as any).year}-${String((t as any).month).padStart(2, '0')}-${String((t as any).day).padStart(2, '0')}` : '';
    const d = new Date(iso.slice(0, 10) + 'T00:00:00Z'); if (Number.isNaN(d.getTime())) return '';
    const hm = iso.length > 10 ? iso.slice(11, 16) : ''; return `${WD[d.getUTCDay()]} ${d.getUTCDate()} ${MON[d.getUTCMonth()]}${hm && hm !== '00:00' ? ` ${hm}` : ''}`;
  };
  function targetOf(c: { o: { set: string }; d: any }) {
    const d = c.d;
    if(!ctx.alerts || drawLocked || !drawingOps(d.kind).length) return null;
    const ends = (d.kind === 'long-position' || d.kind === 'short-position') && d.points?.[1] ? timeWords(d.points[1].time) : '';
    const layoutId = drawingScope.layout();               // RF36: the alert keeps the layout the drawing is in
    return { setId:c.o.set, drawingId:d.id, ...(layoutId ? { layoutId } : {}), kind:d.kind, name:DRAWING_NAMES[d.kind] ?? 'drawing',
      now:valueNow(d, d.kind === 'fib-retracement' ? 0.618 : undefined), ...(d.kind === 'fib-retracement' ? { level:0.618 } : {}), ...(ends ? { ends } : {}) };
  }
  /* EXEC-ALERT-LAYOUTS L4 (the user 2026-12-19: "ketika di klik maka akan auto hover/ mengarahkan langsung ke respective alert
     linenya"): a click on an alert in the Alerts panel shows its line: the chart moves to it when it is outside the view (its
     time, and its price on a plain price scale), the line is chosen and its alarm mark marked for a moment. */
  const REACHES = new Set(['ray', 'extended-line', 'horizontal-line', 'horizontal-ray']);
  ctx.revealDrawing = (setId: string, drawingId: string) => {
    const host: any = setId === 'chart' ? { m:dm, series:candle } : setId.startsWith('pane_') ? [...paneHosts.values()].find((h: any) => `pane_${h.inst?.pid}` === setId) : null;
    const d = host?.m.get(drawingId);
    if(!host || !d) return false;
    const keys = ctx.dates.map((t: any) => keyOfTime(t) ?? '');
    const at = (t: unknown) => { const k = keyOfTime(t as any) ?? ''; if(!k) return -1; const i = keys.findIndex(x => x >= k); return i < 0 ? keys.length - 1 : i };
    const idx = ((d.points ?? []) as any[]).map(p => at(p.time)).filter(i => i >= 0);
    const ts = chart.timeScale(), r = ts.getVisibleLogicalRange();
    if(idx.length && r) {
      /* in view: a line that reaches right from its first point (where its mark is), with the newest bars at the right edge as
         the chart's own view keeps them when both fit in four times the view; any other drawing whole. The view never ends
         past the newest bars' place (no blank chart beside them, UI_TABLES_LAYOUT). */
      const lo = Math.min(...idx), hi = Math.max(...idx), span = r.to - r.from, pad = Math.max(3, span * 0.08);
      const end = keys.length - 1 + Math.max(1, ctx.navHome!().to - dates.length);
      const show = (from: number, to: number) => { if(to > end) { from -= to - end; to = end } ts.setVisibleLogicalRange({ from, to }) };
      if(REACHES.has(d.kind)) {
        if(lo < r.from || lo > r.to) { const from = Math.min(lo - pad, end - span); if(end - from <= span * 4) show(from, end); else show(lo - span * 0.3, lo + span * 0.7) }
      } else if(lo < r.from || hi > r.to) { const w = Math.max(span, (hi - lo) * 1.4 + 10), mid = (lo + hi) / 2; show(mid - w / 2, mid + w / 2) }
    }
    /* its price in the pane's view, read once the moved view is drawn (its own scale first: the candles of the new view);
       still outside, the scale takes the line in (a plain price scale only: a log or percent scale keeps its own) */
    const priceIn = () => { try {
      const ps = host.series.priceScale(), prices = ((d.points ?? []) as any[]).map(p => p.price).filter((v: unknown) => typeof v === 'number' && Number.isFinite(v)) as number[];
      const pane = host.series.getPane?.().getHTMLElement?.(), h = pane?.clientHeight || 0, vr = ps.getVisibleRange?.();
      const out = prices.some(v => { const y = host.series.priceToCoordinate(v); return y === null || y < 0 || y > h });
      if(out && vr && ps.options().mode === 0) { const lo = Math.min(vr.from, ...prices), hi = Math.max(vr.to, ...prices), pad = (hi - lo) * 0.08; ps.setVisibleRange({ from:lo - pad, to:hi + pad }) }
    } catch(e) { /* the scale keeps its view */ } marksOnRange() };       // the marks placed on the scale as drawn now
    if(setId !== 'chart' || ctx.displayMode !== 'return') requestAnimationFrame(() => requestAnimationFrame(priceIn));   // a percent scale never takes a price in (M1032)
    [dm, ...[...paneHosts.values()].map((x: any) => x.m), ...[...hosts].map(x => x.m)].forEach((m: any) => { if(m !== host.m && m.selection().length) m.select([]) });
    host.m.select([drawingId]);
    flash = { key:`${setId}/${drawingId}`, until:Date.now() + 2400 }; queueMarks(); setTimeout(queueMarks, 2500);
    return true;
  };
  ctx.alertTarget = () => {
    const owners = [{ m:dm, set:'chart' }, ...[...paneHosts.values()].map((h: any) => ({ m:h.m, set:`pane_${h.inst.pid}` }))];
    const chosen = owners.flatMap(o => o.m.selection().map((id: string) => ({ o, d:o.m.get(id) }))).filter(c => c.d);
    return chosen.length === 1 ? targetOf(chosen[0]) : null;
  };
  function openCtx(x: number, y: number) {
    /* the drawings chosen on the price chart and (ERRORS M845) on the indicators' panes, each with the set it is kept in */
    const owners = [{ m:dm, set:'chart' }, ...[...paneHosts.values()].map((h: any) => ({ m:h.m, set:`pane_${h.inst.pid}` }))];
    const chosen = owners.flatMap(o => o.m.selection().map((id: string) => ({ o, d:o.m.get(id) }))).filter(c => c.d);
    const every = chosenOf(managers());                                  // what the box chose on the Flow Timelines too
    const sel = every.length, all = dm.drawings().length, n = sel || all, ind = (volCtl.removed || volCtl.absent ? 0 : 1) + Ind.count();
    menuEl.innerHTML = '';
    // EXEC-TERMINAL-ALERTS A6 (ALERTS_MOCKUP box 1): one drawing chosen that an alert can read: its alert first; a line on an
    // indicator's pane reads that pane (ERRORS M845, ALERTS_MOCKUP box 5)
    const one = sel === 1 && chosen.length === 1 ? chosen[0] : null, target = one ? targetOf(one) : null;
    if(target) {
      // UD349 A: Alt+A opens this alert while the drawing is chosen (alerts.ts), so the item shows the key (ALERTS_MOCKUP box 1)
      // ERRORS M995: a drawing that already has an alert offers that alert to edit, not a second one
      const has = ctx.alerts!.alertOf(target);
      ctxItem(iconAlarm, `${has ? 'Edit' : 'Add'} alert on ${target.name}…`, 'Alt + A', true, () => ctx.alerts!.openFor(target));
      menuEl.appendChild(Object.assign(document.createElement('i'), { className:'dr-msep' }));
    }
    ctxItem(iconReset, 'Reset chart view', 'Alt + R', true, resetView);
    menuEl.appendChild(Object.assign(document.createElement('i'), { className:'dr-msep' }));
    ctxItem(iconTrash, n ? `Remove ${n} drawing${n > 1 ? 's' : ''}` : 'Remove drawings', '', n > 0, async () => {
      const ids = sel ? every.map(c => c.id) : dm.drawings().map((d: any) => d.id);
      if(!await okToRemove(ids)) return;
      if(sel) every.forEach(c => c.m.remove(c.id)); else dm.clear();
    });
    // ERRORS I2-01: the same question as the legend's Remove when a pane's lines have alerts
    ctxItem(iconInd, ind ? `Remove ${ind} indicator${ind > 1 ? 's' : ''}` : 'Remove indicators', '', ind > 0, async () => { if(!await (Ind.okToRemoveAll?.() ?? true)) return; volCtl.setRemoved(true); Ind.removeAll() });
    menuEl.hidden = false;
    const w = wrap.clientWidth, h = wrap.clientHeight;
    menuEl.style.left = Math.max(4, Math.min(x, w - menuEl.offsetWidth - 4)) + 'px';
    menuEl.style.top  = Math.max(4, Math.min(y, h - menuEl.offsetHeight - 4)) + 'px';
    menuEl.focus({ preventScroll:true });                     // keyboard users press ↓ to enter the list; no focus ring after a mouse click
  }
  wrap.addEventListener('contextmenu', (e: any) => {
    if(e.target.closest('.dr-bar,.dr-menu,.dr-text')) return;
    e.preventDefault(); menus.forEach(m => m.close(false));
    /* EXEC-TERMINAL-1026C C5 (user 2026-10-26: "ketika saya sedang menarik trendline, ketika saya klik kanan, maka otomatis
       trendline sedang saya tarik menjadi hilang"): a right-click while a tool is armed drops the drawing in progress and
       disarms the tool (the toolbar follows through the 'tool' event); the menu opens on the next right-click */
    if(dm.tool()){ dm.setTool(null); return }
    pickHovered([dm, ...[...paneHosts.values()].map((h: any) => h.m)]);
    const r = wrap.getBoundingClientRect(); openCtx(e.clientX - r.left, e.clientY - r.top);
  });
  document.addEventListener('pointerdown', e => { if(!menuEl.hidden && !menuEl.contains(e.target as Node)) closeCtx() });
  window.addEventListener('blur', closeCtx); window.addEventListener('resize', closeCtx);
  const menuKeys = (el: HTMLElement) => el.addEventListener('keydown', e => {
    const list = [...el.querySelectorAll<HTMLElement>('.dr-mi:not([disabled])')], k = list.indexOf(document.activeElement as HTMLElement);
    if(!list.length) return;
    if(e.key === 'Escape'){ e.stopPropagation(); el.hidden = true }
    else if(e.key === 'ArrowDown'){ e.preventDefault(); list[(k + 1) % list.length].focus() }
    else if(e.key === 'ArrowUp'){ e.preventDefault(); list[(k + list.length - 1) % list.length].focus() }
  });
  menuKeys(menuEl);

  /* EXEC-TERMINAL-UI-1026 U2 (user 2026-10-26: "klik kanan reset chart view di panel flow timeline maka akan reset chart
     dibawah agar rapih"; option A): the Flow Timeline's own menu resets its value scales only; the price chart and the
     shared time range stay as they are. Live, every Flow Timeline (the chart's own and each asset's) has it with its
     drawings (flowMenu); the fixture keeps the reset alone. */
  function flowMenu(host: { chart: any; wrap: HTMLElement; m?: any }) {
    const fwrap = host.wrap;                                  // .flow-wrap
    let fmenu: HTMLElement | null = null;                     // built on the first right-click (the page's markup stays the reference's)
    const menu = () => {
      if(fmenu) return fmenu;
      const el = fmenu = document.createElement('div');
      el.className = 'dr-menu ctx'; el.tabIndex = -1; el.hidden = true; el.setAttribute('role', 'menu'); el.setAttribute('aria-label', 'Flow Timeline actions');
      fwrap.appendChild(el); menuKeys(el);
      document.addEventListener('pointerdown', e => { if(!el.hidden && !el.contains(e.target as Node)) el.hidden = true });
      window.addEventListener('blur', () => { el.hidden = true }); window.addEventListener('resize', () => { el.hidden = true });
      return el;
    };
    const resetFlow = () => ['left', 'right'].forEach(id => host.chart.priceScale(id).applyOptions({ autoScale:true }));
    fwrap.addEventListener('contextmenu', (e: any) => {
      if(e.target.closest('.dr-menu')) return;
      e.preventDefault(); closeCtx(); menus.forEach(m => m.close(false));
      const fdm = host.m;
      if(fdm && fdm.tool()){ fdm.setTool(null); syncTool(null); return }      // C5 on the Flow chart too
      if(fdm) pickHovered([fdm]);                                               // ERRORS M846, as on the price chart
      const el = menu();
      el.innerHTML = ''; ctxItem(iconReset, 'Reset chart view', '', true, resetFlow, el);
      if(fdm){                                                // EXEC-TERMINAL-FRESH: the Flow chart's own drawings
        const every = chosenOf(managers()), sel = every.length, n = sel || fdm.drawings().length;
        el.appendChild(Object.assign(document.createElement('i'), { className:'dr-msep' }));
        ctxItem(iconTrash, n ? `Remove ${n} drawing${n > 1 ? 's' : ''}` : 'Remove drawings', '', n > 0,
          async () => {
            const ids = sel ? every.map(c => c.id) : fdm.drawings().map((d: any) => d.id);
            if(!await okToRemove(ids)) return;                         // EXEC-TERMINAL-ALERTS A6
            if(sel) every.forEach(c => c.m.remove(c.id)); else fdm.clear();
          }, el);
      }
      el.hidden = false;
      const r = fwrap.getBoundingClientRect();
      el.style.left = Math.max(4, Math.min(e.clientX - r.left, fwrap.clientWidth - el.offsetWidth - 4)) + 'px';
      el.style.top  = Math.max(4, Math.min(e.clientY - r.top, fwrap.clientHeight - el.offsetHeight - 4)) + 'px';
      el.focus({ preventScroll:true });
    });
  }
  if(ctx.M.mode === 'live'){
    attachFlow(ctx.flowChart, (ctx as any).flowSeries, document.getElementById('flowChart') as HTMLElement, `flow.${SYMBOL}`);
    ctx.attachFlowDrawings = (c, series, el, ticker) => attachFlow(c, series, el, `flow.${ticker}`);
  } else flowMenu({ chart:ctx.flowChart, wrap:document.getElementById('flowChart')!.parentElement as HTMLElement });
  document.addEventListener('keydown', (e: any) => { if(e.altKey && e.code === 'KeyR' && !e.ctrlKey && !e.metaKey && !typingIn(e.target)){ e.preventDefault(); resetView() } });

  /* EXEC-DRAW-PANES (user 2026-11-07: "find out bagaimana caranya kita bisa menambahkan line ... di indikator di panel
     terpisah"; "1A", "2A"), live, replacing the C4 prototype (?drawpanes=1): every indicator pane has its own drawing
     manager on its first series (the library keeps a manager to its series' pane), with the Flow Timeline's tools
     (FLOW_TOOLS, 1A), its drawings kept per ticker and pane id (`pane.TICKER.<pid>`, on the EDGE account), the shared undo
     history, drag-release and the Text editor. A press in a pane while one of those tools is armed moves the tool to that
     pane's manager. The pane's drawings go with the pane when the user removes it, and come back with Undo (2A). */
  interface PaneHost extends FlowHost { key: string; series: any; inst: any }
  const paneHosts = new Map<string, PaneHost>();
  const forgotten = new Map<string, string>();              // removed panes' drawings, for an Undo of the removal
  const paneKey = (inst: any) => `pane.${SYMBOL}.${inst.pid}`;
  /** the series a pane's drawings stand on: the first that has data. A series without any turns no click into a price, so a pane whose first line is off (Share · Volume of the sellers alone) took no drawing (ERRORS M2074) */
  const seriesIn = (inst: any): any[] => [inst.series, ...(inst.parts ?? []).map((pt: any) => pt.series), ...(inst.lines ?? []).map((l: any) => l.series)].filter(Boolean);
  const stands = (s: any): boolean => { try { return s.coordinateToPrice(0) !== null } catch { return false } };
  const seriesOf = (inst: any) => { const all = seriesIn(inst); return all.find(stands) ?? all[0] ?? null };
  const paneHostAt = (y: number) => [...paneHosts.values()].find(h => { const r = h.series?.getPane?.().getHTMLElement?.()?.getBoundingClientRect(); return r && y >= r.top && y <= r.bottom }) || null;
  /* one step of the undo history names the pane by its key: a step taken before a rebind (new series) or a removal still
     finds the pane's current manager, or saves to the account when the pane is gone */
  const setPane = (key: string, json: string) => {
    const h = paneHosts.get(key);
    if(h){ h.m.importJSON(json); (h as any).base = h.m.exportJSON() }
    repo.save(key, json); syncRemove();
  };
  /* the library asks the chart for its series' pane size on every repaint; a pane the chart has just created has no size in
     that frame yet (lightweight-charts asserts "Value is undefined"): that frame draws nothing in it */
  const paneChart = new Proxy(chart, { get(t: any, k) {
    if(k === 'paneSize') return (i: number) => { try { return t.paneSize(i) } catch { return { width:0, height:0 } } };
    const v = t[k]; return typeof v === 'function' ? v.bind(t) : v;
  } });
  function paneManager(host: PaneHost, series: any) {
    const m = manager(paneChart, series, { magnet:'off', stayInDrawingMode:false });
    m.on('change', () => { if(!(host as any).pressed) (host as any).queue() });
    m.on('change', queueMarks);                                         // ERRORS M845: its lines' alarm marks
    m.on('tool', (k: any) => { if(!k && !dm.tool() && !flowArmed()) syncTool(null) });
    m.on('selection', syncRemove);
    m.on('textEdit', (d: any, at: any) => {
      (host as any).editing = { id:d.id };
      const pr = series.getPane().getHTMLElement().getBoundingClientRect(), wr = wrap.getBoundingClientRect();
      host.input.style.left = (chart.priceScale('left').width() + at.x) + 'px'; host.input.style.top = (pr.top - wr.top + at.y) + 'px';
      host.input.value = d.text || ''; host.input.hidden = false; setTimeout(() => { host.input.focus(); host.input.select() }, 0);
    });
    return m;
  }
  const paneDraw = {
    attach(inst: any) {
      if(!inst?.pid || paneHosts.has(paneKey(inst))) return;
      const series = seriesOf(inst); if(!series) return;
      const key = paneKey(inst), input = document.createElement('input');
      input.className = 'dr-text'; input.hidden = true; input.placeholder = 'Text'; input.setAttribute('aria-label', 'Drawing text');
      wrap.appendChild(input);
      const host: any = { kind:'pane', key, series, inst, chart, el:container, wrap, input, pressed:false, timer:0, editing:null, base:'[]' };
      host.queue = () => { clearTimeout(host.timer); host.timer = setTimeout(() => {
        if(!paneHosts.has(key)) return;
        const now = host.m.exportJSON(); if(now === host.base) return;
        const before = host.base; host.base = now;
        push(() => setPane(key, before), () => setPane(key, now));
        repo.save(key, now); syncRemove();
      }, 0) };
      host.m = paneManager(host, series);
      host.onDown = () => { host.pressed = true };
      host.onUp = () => { if(host.pressed){ host.pressed = false; host.queue() } };
      container.addEventListener('pointerdown', host.onDown, true);
      window.addEventListener('pointerup', host.onUp);
      dragFinish(() => host.m, container);
      const close = (keep: boolean) => {
        if(!host.editing) return;
        const { id } = host.editing, v = input.value.trim(); host.editing = null; input.hidden = true;
        const cur = host.m.get(id); if(!cur) return;
        if(keep && v) host.m.update({ ...cur, text:v }); else if(!cur.text) host.m.remove(id);
      };
      input.addEventListener('keydown', e => { if(e.key === 'Enter'){ e.preventDefault(); close(true) } else if(e.key === 'Escape'){ e.stopPropagation(); close(false) } });
      input.addEventListener('blur', () => close(true));
      hosts.add(host); paneHosts.set(key, host);
      const back = forgotten.get(key);
      host.reload = () => { const g = scopeGen; repo.load(key).then(json => { if(paneHosts.get(key) !== host || g !== scopeGen) return; host.m.importJSON(json); host.base = host.m.exportJSON(); paneDraw.show(inst); syncRemove() }) };
      if(back !== undefined){ forgotten.delete(key); host.m.importJSON(back); host.base = host.m.exportJSON(); repo.save(key, host.base); syncRemove() }
      else host.reload();
      paneDraw.show(inst);
    },
    /* the indicator drew itself again on new series (a plot type or a line set changed): the manager moves with its drawings */
    rebind(inst: any) {
      const host: any = inst?.pid && paneHosts.get(paneKey(inst)); if(!host) return;
      const all = seriesIn(inst), other = all.find(stands); if(all.includes(host.series) && (stands(host.series) || !other)) return;
      const series = other ?? all[0]; if(!series || host.series === series) return;
      const json = host.m.exportJSON(), armed = host.m.tool();
      try { host.m.destroy() } catch(_) { /* its series is already gone */ }
      host.series = series; host.m = paneManager(host, series); host.m.importJSON(json);
      if(armed) host.m.setTool(armed);
      paneDraw.show(inst);
    },
    show(inst: any) { const host: any = inst?.pid && paneHosts.get(paneKey(inst)); if(host) host.m.setDrawingsVisible(!!inst.on && !inst.fold) },
    forget(inst: any) {
      const host: any = inst?.pid && paneHosts.get(paneKey(inst)); if(!host) return;
      const json = host.m.exportJSON();
      if(json !== '[]') { forgotten.set(host.key, json); repo.forget(host.key) }
    },
    detach(inst: any) {
      const host: any = inst?.pid && paneHosts.get(paneKey(inst)); if(!host) return;
      clearTimeout(host.timer); paneHosts.delete(host.key); hosts.delete(host);
      container.removeEventListener('pointerdown', host.onDown, true); window.removeEventListener('pointerup', host.onUp);
      if(host.m.tool()){ host.m.setTool(null); if(!dm.tool() && !flowArmed()) syncTool(null) }
      try { host.m.destroy() } catch(_) { /* its series is already gone */ }
      host.input.remove(); syncRemove();
    }
  };
  if(ctx.M.mode === 'live') ctx.paneDraw = paneDraw;

  syncTool(null); syncMagnet(); syncRemove(); syncLineButton(); applyCursor();

  /* drawings are price-based: hide them while the chart shows % returns */
  ctx.onDisplayMode = () => { dm.setDrawingsVisible(ctx.displayMode !== 'return'); if(ctx.alerts) queueMarks() };

  const loadChart = () => { const g = scopeGen; repo.load(SYMBOL).then(json => { if(g !== scopeGen) return; dm.importJSON(json); base = dm.exportJSON(); syncRemove(); queueMarks() }) };
  loadChart();

  /* RF36: another layout holds the drawings shown (Save layout, Make a copy: a copy of them) or none does (the open layout
     deleted: the drawings kept without a layout show). Changes still waiting reach the layout they were made in first;
     then every set is read again from the new one, the price chart's, each Flow Timeline's and each pane's. */
  const offScope = drawingScope.onChange(async (next, gone) => {
    scopeGen++; const g = scopeGen;
    if(acct) await acct.setLayout(next, gone);
    if(g !== scopeGen) return;
    memos.clear(); forgotten.clear();
    loadChart(); hosts.forEach(h => h.reload?.());
    ctx.alerts?.refresh();
  });
  onDispose(offScope);
  if(CELL) {
    const fromMain = (e: MessageEvent) => { if(e.source === window.parent && e.data?.type === SCOPE_MESSAGE) drawingScope.set(e.data.layout ?? null, !!e.data.gone) };
    addEventListener('message', fromMain); onDispose(() => removeEventListener('message', fromMain));
  }

  /* public surface for the backend integration (the reference's importJSON also cleared an undefined history list,
     which threw; the undo timeline is shared with the indicators and is left as is) */
  const Drawings = {
    exportJSON: () => dm.exportJSON(),
    importJSON: (json: string) => { dm.importJSON(json); base = dm.exportJSON(); syncRemove() },
    onChange: (fn: (json: string) => void) => listeners.push(fn),
    manager: dm,
    /** taken away as a person takes them: where an alert reads one it is asked first (the AI chat's list of what was kept, app/lab/chat) */
    drop: (ids: string[]) => okToRemove(ids).then(yes => { if(yes) ids.forEach(id => dm.remove(id)) })
  };
  (window as any).marketLabDrawings = Drawings;
  return Drawings;
}
