/* EDGE financial terminal (EXEC-TERMINAL-API T5): the reference page 03-terminal-right-panel.html as modular
   TypeScript. The sections start in the reference's own order, so listeners and first draws happen in the same
   sequence. /terminal-app/?fixture=reference runs on the reference's synthetic data for the 1:1 check; otherwise the
   page reads the published files of the rack through EDGE. ERRORS M469: the fixture (it seeds from a real broker summary)
   exists only in a fixture build (`npx vite build --mode fixture`); the production build
   (`npm run build`, the one edge-bff serves at /terminal-app/ without a session) drops it as dead code
   (tests/data/fixture_bundle.test.mjs). */
// 3f (CONTRACT.md 8 "Lab code"): the lab formulas, registered before anything reads the formula maps; nothing in the
// public build (src/lab/none.ts), src/lab/index.ts in the lab build edge-bff serves only to the admin on the beta
import '@edge-lab';
// EXEC-TERMINAL-MULTICHART: the multi-chart Terminal (it joins through app/gridHooks.ts; who sees several charts is the
// plan's right, app/grid/rights.ts). Here, as it was imported before: its style sheet stands before the Terminal's
import './app/grid/index';
// FUTURE_PLAN EDGE-ALGO-FLOW: the EDGE algo of the Flow Timeline (it joins through app/algoHooks.ts), the lab build only;
// none in the public one
import '@edge-lab-algo';
// EXEC-REFINE-23DEC D26: the band candles (they join through app/bandHooks.ts), the lab build only
import '@edge-lab-bands';
import '../../shared/table-rove.ts';   // UD245 A: one Tab stop per table, the arrow keys between its rows
/* EXEC-TERMINAL-REFINE R25 (UD292): the kind of the last input on <html> (data-modality), so the grey keyboard ring shows
   for the keyboard only (terminal.css --focus-ring); the page frame has its own <html>, so it does not come from EDGE's
   shell. Loaded before trackLives(): its listeners live as long as the page (app/life.ts PAGE_ATTRS keeps its attribute) */
import '../../shared/focus-modality.ts';
import '../../shared/select-title.ts';   // a select's chosen text whole in its tooltip (KS-01)
import './styles/terminal.css';
import '../../shared/even-gaps.css';
import '../../shared/telegram-link.css';                    // EXEC-ALERT-TELEGRAM: the link screen of the alert dialog
import './styles/spin.css';                                  // EXEC-BACKTEST-SPIN: the shared loading ring
import * as L from 'lightweight-charts';
import IND_REG from './data/indRegistry.json';
import { fixtureData } from './data/fixture';
import { liveData, TerminalError } from './data/live';
import type { MarketData, Point, Rights } from './data/types';
import type { Ctx } from './app/context';
import { $, brokerEnd, chartNote, foldedAtStart, logoSlot, setCountries, setLogos, spin, store } from './app/context';
import { mark } from './app/perf';
import { initChart } from './app/chart';
import { initStats } from './app/stats';
import { initVolume } from './app/volume';
import { initAxis } from './app/axis';
import { initPicker } from './app/picker';
import { finishFlow, initFlow } from './app/flow';
import { initEvents } from './app/events';
import { drawBarFirst, initDrawings } from './app/drawings';
import { alertButtonFirst, initAlerts } from './app/alerts';
import { initRail, railFirst } from './app/rail';
import { initIndicators } from './app/indicators';
import { initSearch } from './app/search';
import { initSelect } from './ui/select';
import { initBroker } from './app/broker';
import { initRangeSelect } from './app/rangeSelect';
import { initReorder } from './ui/reorder';
import { fullButtonFirst, initFullscreen } from './ui/fullscreen';
import { initHeadHints } from './app/headHints';
import { initPopout } from './app/popout';
import { initInstRetail } from './app/instRetail';
import { alertLayoutFirst, initLayouts, layoutAgainFirst, layoutButtonFirst } from './app/layouts';
import { fitToolbar } from './app/toolbarFit';
import { quoteOf, symbolNow, tellTab } from './app/tab';
import { initPresets } from './app/presets';
import { initAssets } from './app/assets';
import { initLive } from './app/liveBar';
import { inCell, gridHooks } from './app/gridHooks';
import { algoHooks } from './app/algoHooks';
import { askLocked, lockMark, lockWord, type LockedItem } from './app/locked';
import { PIN_KEY, startsFolded } from './data/flowFold';
import { asTimeframe, isIntraday, periodsPerYear, tfLabel, tfTitle, type Timeframe } from './data/timeframe';
import { keyedCharts, safeCharts } from './data/chartTime';
import { densePriceAxes } from './ui/priceAxis';
import { dateFormat } from './data/intlCache';
import { disposeLife, lifeId, ownChart, pageShipped, restorePage, shipPage, trackLives } from './app/life';

/* EXEC-TERMINAL-WM (user 2026-10-27: "time frame ditambah weekly dan monthly"), live: D, W and M. The page's sections
   take the candles once when they start; the same button again brings back the first view of the timeframe.
   EXEC-TERMINAL-SESSION-TOGGLE item 2 (user 2026-11-24, "toggle between timeline masih laggy"; UD50): another
   timeframe no longer reloads the page. Its data loads while the chart in view stays, then the page is built again in
   place (app/life.ts: the old build's listeners, timers and charts go, <body> and <html> are put back as shipped, the
   sections start on the new candles): no page, session, script or ticker list to load again. A failure falls back to the
   reload. */
let liveCtx: Ctx | null = null;
/* what <html> says about where the page is opened, carried over a switch (life.ts restorePage): a reload learns it again
   at its load, from ?in=edge (boot) or from EDGE's hello sent at the frame's load event (stats.ts); a switch has no load */
const EMBEDDING = ['edge-rail','ml-cell'];   // ml-cell: a chart frame of a multi-chart Terminal (app/gridHooks.ts)
let switching = 0;                                         // the newest timeframe click (an older one's data is dropped)
let pendingTf: string | null = null;                       // the timeframe whose data is loading
/* EXEC-INTRADAY-FEATURES C3 (user 2026-11-01): the intraday timeframes before D, W and M, those the ticker's /bundle
   answer lists (remembered for the next load, so the buttons are there before the data); one the ticker lacks is off */
const intradayOrder = (tfs: string[]) => tfs.filter(isIntraday).sort((a, b) => (parseInt(a) * (a.endsWith('h') ? 60 : 1)) - (parseInt(b) * (b.endsWith('h') ? 60 : 1)));
function paintTimeframes(tf: Timeframe, offered: string[], have?: string[]) {
  const group = $('timeframeGroup') as HTMLElement;
  group.innerHTML = [...intradayOrder(offered), 'D', 'W', 'M'].map(t => {
    const off = !!have && isIntraday(t) && !have.includes(t);
    const title = off ? `${tfTitle(t as Timeframe)}: not published for this ticker` : tfTitle(t as Timeframe);
    return `<button type="button" data-timeframe="${t}" title="${title}" aria-label="${title}" aria-pressed="${t === tf}" class="${t === tf ? 'active' : ''}"${off ? ' disabled' : ''}>${tfLabel(t as Timeframe)}</button>`;
  }).join('');
}
/* the buttons: every intraday timeframe seen so far (remembered for the next load), the ticker's own enabled and the
   others off with their tooltip (ERRORS M326 F4: the same list was passed twice, so none was ever off); one rule for the
   first paint (paintRights) and the built page (finish) */
function offeredWith(have: string[]): string[] {
  let seen: string[] = [];
  try { seen = JSON.parse(store.get('ml.tfs') || '[]') } catch (_) {}
  const offered = [...new Set([...(Array.isArray(seen) ? seen : []), ...have].filter(t => typeof t === 'string' && isIntraday(t)))];
  store.set('ml.tfs', JSON.stringify(offered));
  return offered;
}
/* ERRORS P-08 (the 21-item check of 2026-12-17): EDGE asks an open Terminal for an alert's interval (the Alerts page's Open
   chart, a toast's): the button of that timeframe is pressed, as a click would (its rights and its loading included) */
if (window.parent !== window) addEventListener('message', (e: MessageEvent) => {
  if (e.origin !== location.origin || e.source !== window.parent || e.data?.source !== 'edge' || e.data.type !== 'tf' || typeof e.data.tf !== 'string') return;
  const b = document.querySelector(`#timeframeGroup button[data-timeframe="${CSS.escape(e.data.tf)}"]`) as HTMLButtonElement | null;
  if (b && !b.classList.contains('active') && !b.disabled) b.click();
});

/* the buttons before the ticker's own timeframes are known: `tf` pressed, those seen before */
function timeframesFirst(tf: Timeframe) {
  let offered: string[] = [];
  try { offered = JSON.parse(store.get('ml.tfs') || '[]') } catch {}
  paintTimeframes(tf, isIntraday(tf) && !offered.includes(tf) ? [...offered, tf] : offered);
}
function timeframeButtons(): Timeframe {
  const tf = asTimeframe(store.get('ml.tf')), group = $('timeframeGroup') as HTMLElement;
  timeframesFirst(tf);
  group.addEventListener('click', (e: any) => {
    const b = e.target.closest('button'); if (!b) return;
    e.stopImmediatePropagation();                           // the reference's handler only zooms
    if (b.disabled) return;
    // the timeframe in view, or the one loading (a click while another loads: the newest wins)
    if (b.dataset.timeframe === (pendingTf ?? tf)) { if (!pendingTf) liveCtx?.resetRange(); return }
    switchTimeframe(b.dataset.timeframe);
  }, true);
  return tf;
}

/* EXEC-FI-TERMINAL (user go 2026-11-01, Opsi A; "nomor 2 pakai your advice"): a government bond's page. Its yield by
   default with a Price button (the Price | Return pair becomes Yield | Price: a bond's "return" in % of a yield would
   mislead), the unit beside the symbol (a US bill's price is a discount quote, value_unit PCTDY), and no Flow Timeline,
   broker panel or events (a bond has none). The intraday buttons stay off: no intraday file is published for a bond. */
function bondPage(M: MarketData) {
  const fi = M.fixedIncome!;
  document.body.classList.add('fi-mode');
  $('workspace').classList.remove('has-right');
  const group = $('modeGroup');
  const title = (m: string) => m === 'yield' ? 'Yield to maturity, % (Statistics in basis points)'
    : fi.units.price === 'PCTDY' ? 'Price as quoted: a discount quote (US bill)' : 'Price, % of par';
  group.setAttribute('aria-label', 'Bond value');
  group.innerHTML = (['yield', 'price'] as const).map(m => `<button type="button" data-fi="${m}" class="${m === fi.metric ? 'active' : ''}" `
    + `aria-pressed="${m === fi.metric}" title="${title(m)}" data-text="${m === 'yield' ? 'Yield' : 'Price'}">${m === 'yield' ? 'Yield' : 'Price'}</button>`).join('');
  group.addEventListener('click', (e: any) => {
    const b = e.target.closest('button'); if (!b) return;
    e.stopImmediatePropagation();                           // the chart's Price | Return handler is not for a bond
    if (b.dataset.fi !== fi.metric) { store.set('ml.fi.metric', b.dataset.fi); location.reload() }
  }, true);
  const unit = fi.metric === 'yield' ? 'Yield, %' : fi.units.price === 'PCTDY' ? 'Discount quote' : 'Price, % of par';
  $('symText').insertAdjacentHTML('afterend', `<span class="fi-unit" title="${title(fi.metric)} · ${fi.name}${fi.country ? ', ' + fi.country : ''}">${unit}</span>`);
}

/* 3e (CONTRACT 8b, the Terminal's lock prompts; it replaces the F1 stopgap of the live checker after the switch-on): a
   dataset the server answered as locked for this principal (MarketData.lockedData, from /bundle) is never drawn as
   "Rp 0", "No broker data" or an event count; the part that shows it says Locked instead, and its lock opens the box
   (askLocked: sign in for a visitor, upgrade for an account). Broker data: the Flow Timeline keeps its head with the
   lock (its body and filters go) and Broker activity, the right column, stays out. Events: the Events button keeps its
   place with the lock mark. Intraday: a locked timeframe opens the box, and the next load is daily. */
export const LOCKED_DATA: Record<string, LockedItem> = {
  broker:{ kind:'feature', id:'terminal.dataset:broker', name:'Broker data' },
  events:{ kind:'feature', id:'terminal.dataset:events', name:'Corporate actions' },
  intraday:{ kind:'feature', id:'terminal.dataset:intraday', name:'Intraday charts' }
};
/* ERRORS M821: drawn once a life (paintRights may draw it before the chart, start draws it again): what is drawn is noted
   on <body> (data-locks-drawn), which a rebuild in place puts back as shipped (life.ts restorePage), so a new life draws
   it again on its new nodes */
function lockedPage(lockedData: readonly string[]) {
  const drawn = new Set((document.body.dataset.locksDrawn || '').split(' ').filter(Boolean));
  const locked = new Set(lockedData.filter(n => !drawn.has(n)));
  document.body.dataset.locksDrawn = [...drawn, ...locked].join(' ');
  if (locked.has('broker')) {
    document.body.classList.add('locked-broker'); $('workspace').classList.remove('has-right');
    const title = $('flowHead')?.querySelector('.flow-title');
    title?.insertAdjacentHTML('afterend', `<button class="flow-lock" id="flowLock" type="button">${lockMark('st-lock')}<span>Broker data</span><span class="flow-lock-word">${lockWord()}</span></button>`);
    $('flowLock')?.addEventListener('click', e => { e.stopPropagation(); askLocked(LOCKED_DATA.broker) });
    // the toolbar's Broker activity button (narrow screens) keeps its place with the lock and opens the box (TL-2)
    const drawer = $('rpDrawerBtn');
    drawer?.insertAdjacentHTML('beforeend', lockMark('ev-lock'));
    drawer?.addEventListener('click', e => { e.preventDefault(); e.stopImmediatePropagation(); askLocked(LOCKED_DATA.broker) }, true);
  }
  if (locked.has('events')) {
    document.body.classList.add('locked-events');
    const ev = $('evBtn');
    ev?.insertAdjacentHTML('beforeend', lockMark('ev-lock'));
    // the capture phase: the Events popover's own handler never opens it
    ev?.addEventListener('click', e => { e.preventDefault(); e.stopImmediatePropagation(); askLocked(LOCKED_DATA.events) }, true);
  }
  /* a timeframe the grid gave a new chart (nobody chose it) falls to the daily chart without the box */
  const own = !!gridHooks.ownDefault?.('ml.tf');
  if (locked.has('intraday')) { store.set('ml.tf', 'D'); if (!own) askLocked(LOCKED_DATA.intraday) }
}
/* the history window the server cut the price to (MarketData.history): said on the chart, so the first candle is not
   read as the ticker's first day */
function historyNote(M: MarketData) {
  const c = $('chart'); if (!c || !M.history) return;
  const after = dateFormat('en-GB', { day:'2-digit', month:'short', year:'numeric', timeZone:'UTC' }).format(new Date(M.history.after + 'T00:00:00Z')).replace('Sept', 'Sep');
  const n = chartNote(c, 'history-note');                    // ERRORS M829: a line of the chart's note stack
  n.textContent = `Last ${M.history.days} days of history (after ${after})`;
  n.title = 'The history this access shows';
}

/** the charts a build makes are its own (app/life.ts removes them when the page is built again) */
const ownCharts = <T extends { createChart: (...a: any[]) => any }>(lib: T): T => ({ ...lib, createChart:(...a: any[]) => ownChart(lib.createChart(...a)) });

function start(M: MarketData, rawSeries: Record<string, Point[]>) {
  const container = $('chart');
  if (!container) return null;
  const ohlc = M.ohlc;
  const ctx = {
    M, L:ownCharts(safeCharts(densePriceAxes(M.intraday ? keyedCharts(L) : L))), SYMBOL:M.symbol, INSTRUMENTS:M.instruments, container,
    dates:ohlc.map(b => b.time), ohlc, volume:M.volume, lineData:M.lineData,
    closes:ohlc.map(b => b.close), N:ohlc.length, idxByTime:new Map(ohlc.map((b, i) => [b.time, i])),
    active:new Map(), catalog:M.catalog, rawSeries, IND_REG
  } as unknown as Ctx;
  ctx.endDates = M.endDates || ctx.dates;
  // an intraday candle has broker data when its session has (its key is later than the date)
  ctx.brokerEnd = brokerEnd(M.intraday ? ctx.endDates : ctx.dates, M.through?.broker);
  // EXEC-TERMINAL-WM: an annualising input's default follows the candles (registry: "252 only proposed for daily");
  // an intraday timeframe's bars per year come from its manifest (EXEC-INTRADAY-FEATURES C3)
  if (M.tf && M.tf !== 'D') for (const ind of IND_REG as any[]) for (const inp of ind.params || [])
    if (inp.k === 'annualization_periods') inp.def = periodsPerYear(M.tf, M.intraday?.barsPerYear);

  setLogos(M.logos);                                       // live only: the fixture has no logos (1:1 check)
  setCountries(M.countries);                               // a bond's flag (user 2026-11-01)
  // ERRORS M333: after the chart, not before it; RF45: a failed list takes the logo's empty frame away (context.ts logoSlot)
  M.logosLater?.then(setLogos, () => { document.querySelector('#symbolPill .tk-wait')?.remove() });
  if (M.fixedIncome) bondPage(M);
  paintRights(rightsOf(M));                                 // ERRORS M821: what the first paint drew, again (idempotent)
  initChart(ctx);
  historyNote(M);
  initStats(ctx);
  initVolume(ctx);
  initAxis(ctx);
  initPicker(ctx);
  const flow = initFlow(ctx);
  initEvents(ctx);
  finishFlow(ctx, flow);
  if (M.mode === 'live') algoHooks.algo?.(ctx);              // FUTURE_PLAN EDGE-ALGO-FLOW (lab build): its button beside the filters
  // EXEC-TERMINAL-ALERTS A6: live only, before the drawings and the indicators build their menus and legend rows
  if (M.mode === 'live') ctx.alerts = initAlerts(ctx, M.tf);
  initDrawings(ctx);
  initIndicators(ctx);
  ctx.presets = initPresets(ctx);                          // EXEC-IND-PRESETS: live only (null in the fixture)
  initSearch(ctx);
  initSelect();
  initBroker(ctx);
  if (M.mode === 'live') initRail(ctx);                    // EXEC-TERMINAL-ALERTS A6: Broker activity, Watchlist, Alerts at the right edge
  initRangeSelect(ctx);
  if (M.mode === 'live') initReorder();                    // EXEC-TERMINAL-PANELS A1; the fixture keeps the reference order
  if (M.mode === 'live') initFullscreen();                 // EXEC-TERMINAL-FULL; the fixture's top bar stays the reference's
  if (M.mode === 'live') initPopout(ctx);                  // EXEC-TERMINAL-POPOUT: the right panel's windows
  if (M.mode === 'live') initInstRetail(ctx);              // UD185: the panel's Institutional vs Retail and its window
  if (M.mode === 'live') initAssets(ctx);                  // EXEC-TERMINAL-ASSETS: added assets and their Flow Timelines
  if (M.mode === 'live') initHeadHints();                  // R26 (UD293): a side section's hint under its title where it does not fit beside it
  if (M.mode === 'live') document.querySelector('#symbolPill .exchange')?.remove();   // EXEC-TERMINAL-FULL-2: no "IDX" label
  if (M.mode === 'live') liveCtx = ctx;                     // the timeframe buttons reset the view through it
  /* EXEC-TERMINAL-LAYOUTS (user 2026-11-06): the chart type and Price/Return are kept (they are part of a layout); applied
     once every part that draws on the chart is there */
  if (M.mode === 'live') {
    if (store.get('ml.chart.style') === 'line') (document.querySelector('#styleGroup [data-style="line"]') as HTMLElement | null)?.click();
    if (store.get('ml.chart.mode') === 'return') (document.querySelector('#modeGroup [data-mode="return"]') as HTMLElement | null)?.click();
    if (!inCell()) initLayouts(ctx);                       // EXEC-TERMINAL-MULTICHART: a chart frame's layout is the main page's
  }
  // EXEC-IDX-REDIS-PILOT tahap 1 (1.5): the live prices, once every part that draws the candles is there (app/liveBar.ts)
  if (M.mode === 'live' && M.live) initLive(ctx, liveRebuild);
  gridHooks.life?.(ctx);                                     // EXEC-TERMINAL-MULTICHART: before the bar is fitted (its button is on it)
  fitToolbar(document.querySelector<HTMLElement>('.main-col .tvbar'));   // C1207-J02: every control on the bar's line
  /* EXEC-INTRADAY-FEATURES C4 put a "Daily" badge after the panel's title on an intraday chart; EXEC-REFINE-17DEC RF23 (the
     user 2026-12-17: "hilangkan tulisan tersebut. Tapi tetap ensure alignment") removed it: it fell to a line of its own
     and pushed the head off the toolbar's band. The panel's figures still say they are daily in their own notes. */
  return ctx;
}

/* live (EXEC-TERMINAL-UI-1026 U5): the chart is drawn; the broker files follow into the Flow Timeline, and into Broker
   activity when that panel is open */
function later(ctx: Ctx, M: MarketData) {
  if (!M.later) return;
  const life = lifeId(), gone = () => life !== lifeId();       // the page was built again meanwhile: not this build's
  /* QA M6 (2026-11-06): the Flow rows say the files failed instead of "Loading broker data" for ever */
  const failed = () => { ctx.brokerFailed = true; ctx.redrawFlow?.();      // QA round 3 (R2-M3): "—" and no zero line at once
    const note = $('flowNote'); note.textContent = 'Broker data could not be loaded. Reload the page to try again.'; note.hidden = false;
    ctx.refreshFlowIndicators?.(); ctx.brokerPanelFailed?.() };
  /* ERRORS M419: each part that takes the broker rows runs on its own; a part that throws says so in its place and the
     others (and the whole history after them) still load, instead of one throw leaving everything on "Loading" */
  const step = (name: string, run: () => void, onFail?: () => void) => {
    try { run() } catch (e) { console.error(`Broker data: ${name} could not be drawn`, e); onFail?.() }
  };
  /* F5: the recent years first (Flow and Broker activity), then the whole history replaces them in the Flow Timeline */
  M.later.broker.then(b => {
    if (gone()) return;
    ctx.flowRows = b.flow;                                 // EXEC-TERMINAL-FLOW-IND: read by the Flow indicators on setFlowData
    step('Flow Timeline', () => ctx.setFlowData(b.combos, b.flowFrom, true, b.flowTo));
    step('Broker activity', () => ctx.setBrokerPanelData(b.broker), () => ctx.brokerPanelFailed?.());
    mark('flow: recent years');
    M.later!.brokerAll.then(all => {
      if (gone()) return;
      ctx.flowRows = all.flow;
      step('Flow Timeline', () => ctx.setFlowData(all.combos, all.flowFrom, false, all.flowTo)); mark('flow: every year');
      (window as any).__flowAll = true;                    // the whole broker history is in (live checks wait for it)
      if (all.broker.dates.length > b.broker.dates.length)   // EXEC-BROKER-FULL: the whole history
        step('Broker activity', () => ctx.setBrokerPanelData(all.broker), () => ctx.brokerPanelFailed?.());
    }, () => { if (!gone()) failed() });
  }, () => { if (gone()) return; step('Flow Timeline', () => ctx.setFlowData([], ctx.N)); failed() });
}

/* a message on the chart, in the reference's own panel style: the loading notice, or a load failure (role alert) */
function notice(message: string, role = 'status') {
  const host = $('chart');
  const box = document.createElement('div');
  box.className = 'st-tip';
  box.setAttribute('role', role);
  box.style.cssText = 'position:absolute;left:50%;top:40%;transform:translate(-50%,-50%);max-width:420px;pointer-events:auto';
  box.textContent = message;
  (host?.parentElement || document.body).appendChild(box);
  return box;
}
const fail = (message: string) => notice(message, 'alert');
/* ERRORS M469: fixture mode only in a `--mode fixture` build (or `vite --mode fixture`), where the 1:1 check runs. MODE,
   not DEV: DEV follows NODE_ENV, so a production build made with NODE_ENV=development or test would keep the fixture */
const FIXTURE_BUILD = import.meta.env.MODE === 'fixture';

function boot() {
  gridHooks.boot?.();                                        // EXEC-TERMINAL-MULTICHART: before any stored setting is read
  const stored = symbolNow(() => store.get('ml.symbol'));   // WORKSPACE-TABS: an EDGE tab's own ticker first (app/tab.ts)
  const params = new URLSearchParams(location.search);
  trackLives();
  shipPage();                                               // <body> and <html> as shipped, before the page changes them
  /* EXEC-NAV-LEFT (ERRORS M412): opened by EDGE (?in=edge) the Statistics button is EDGE's; known from the first paint, so
     the Terminal's own folded rail is never drawn while the data loads (the message hand-shake only starts with the chart) */
  if (params.get('in') === 'edge') document.documentElement.classList.add('edge-rail');
  /* FIXTURE_BUILD is a compile-time constant (Vite replaces import.meta.env), so in production this branch and the
     whole fixture module (fixture.ts, fixtureConstants.ts) are removed from the bundle */
  if (FIXTURE_BUILD && params.get('fixture') === 'reference') {
    /* the 1:1 check keeps the reference's fixed heights; &fit=1 shows the fixture in the screen-filling layout */
    if (params.get('fit') !== '1') document.documentElement.classList.remove('fit');
    /* synchronous, like the reference: it builds every compare series up front, so adding one is immediate */
    const M = fixtureData(stored);
    start(M, M.rawSeries);
    return;
  }
  const loading = prepare(stored);
  chromeFirst();
  mark('page script');
  const open = () => {
    const tf = timeframeButtons();
    liveData(stored, tf, store.get('ml.fi.metric') === 'price' ? 'price' : 'yield', false, false, paintRights).then(M => { loading.remove(); finish(M) },
      e => { loading.remove();
        fail(e instanceof TerminalError ? e.message : 'The terminal could not load its data. Reload the page to try again.') });
  };
  // UD538 A: the open layout read again when another device changed its chart's settings since (app/layouts.ts)
  const again = inCell() ? null : layoutAgainFirst();
  // EXEC-REFINE-23DEC D17: opened for an alert in another layout, the page starts on that layout (app/layouts.ts)
  const first = again || inCell() ? null : alertLayoutFirst(stored);
  if (again) again.then(open);
  else if (first) { if (first.tf) timeframesFirst(asTimeframe(first.tf)); first.ready.then(open) } else open();
}

/* EXEC-TERMINAL-1026B F4 (user 2026-10-26: "Oke, untuk usulan loading mapi"): before any data the chart says it is
   loading, instead of the reference's empty page with its sample texts. ERRORS M821 (the user 2026-12-17, two
   screenshots: "MAPI" with the Flow Timeline and Broker activity, then BBCA with broker data locked): nothing that
   depends on who is looking is drawn before the page knows it. <body class="rights-pending"> (index.html) hides the
   side panels, the Flow Timeline, the ticker and the controls a plan decides (terminal.css), the ring names no ticker,
   and paintRights draws them once the ticker's /bundle answered (the rights, the ticker and its timeframes). */
function prepare(_stored: string | null): HTMLElement {
  $('rpSub').textContent = '';
  const loading = document.createElement('div');            // EXEC-TERMINAL-SPIN: a spinning ring, no box
  loading.className = 'ml-boot ml-first'; loading.innerHTML = spin('Loading');
  ($('chart')?.parentElement || document.body).appendChild(loading);
  return loading;
}

/* ERRORS M821: what the person holds, drawn as soon as it is known and before the data (liveData calls it when the
   ticker's /bundle answered: the ticker the rights chose, the data sets the server answered as locked, a bond, the
   ticker's timeframes), and again by start from the built page's own data, so the two draw the same (idempotent):
   the ticker, the locks (lockedPage), the side panels' folds (foldedAtStart, the panels' own rule) and the timeframe
   buttons; then the page shows them (rights-pending off). */
function rightsOf(M: MarketData): Rights {
  return { symbol:M.symbol, bond:!!M.fixedIncome, locked:M.lockedData || [], brokerLater:!!M.later };
}
function paintRights(r: Rights) {
  const ws = $('workspace');
  $('symText').textContent = r.symbol;
  if (liveChrome) { logoFirst(r.symbol); flowFoldFirst() }   // RF45
  const ring = document.querySelector<HTMLElement>('.ml-first');
  if (ring) ring.innerHTML = spin(`Loading ${r.symbol}`);
  if (r.bond) { document.body.classList.add('fi-mode'); ws.classList.remove('has-right') }
  lockedPage(r.locked);
  ws.classList.toggle('left-collapsed', foldedAtStart('stats', r.brokerLater));
  ws.classList.toggle('right-collapsed', foldedAtStart('broker', r.brokerLater));
  if (r.timeframes) paintTimeframes(r.tf || 'D', offeredWith(r.timeframes), r.timeframes);
  if (document.body.classList.contains('rights-pending')) {
    // an open side panel shows the ring until its data is drawn (EXEC-TERMINAL-SPIN 1A)
    if (!ws.classList.contains('left-collapsed')) $('distStats').innerHTML = `<div class="st-row">${spin('Loading')}</div>`;
    if (!ws.classList.contains('right-collapsed') && ws.classList.contains('has-right')) $('bsBody').innerHTML = `<div class="rp-empty">${spin('Loading')}</div>`;
    document.body.classList.remove('rights-pending');
  }
}

/* EXEC-REFINE-17DEC RF45 (ERRORS M1007, KNOWN SLOP KS-33; the user 2026-12-19, two screenshots: "A adalah pertama kali
   terminal dibuka / abis refresh, B setelahnya after x miliseconds"): the parts of the live page that depend on this browser's
   settings and not on the ticker's data are drawn with the first paint, as the built page draws them, instead of the shipped
   markup's defaults until the chart is drawn (on a 15M or 5M ticker, seconds): the exchange label goes, the right edge is the
   icon rail, the drawing tools' column is there, the toolbar holds the Alert, arrangement, Layout and Full screen buttons
   and is fitted with them. paintRights adds the Flow Timeline's fold and the
   ticker's logo once the ticker is known. Each part's own module draws it (one markup), and its init takes it over. */
let liveChrome = false;
function chromeFirst() {
  liveChrome = true;
  document.querySelector('#symbolPill .exchange')?.remove();
  railFirst();
  drawBarFirst();
  alertButtonFirst();
  fullButtonFirst();
  if (!inCell()) { layoutButtonFirst(); gridHooks.chrome?.() }
  fitToolbar(document.querySelector<HTMLElement>('.main-col .tvbar'));   // the labels the bar can hold with every button on it
}
/** RF45: the Flow Timeline's fold at the first paint, by the panel's own rule (data/flowFold.ts, as flow.ts finishFlow) */
function flowFoldFirst() {
  const col = document.querySelector('.main-col');
  if (col && startsFolded(store.get('ml.flow.collapsed'), store.get(PIN_KEY) === '1', document.documentElement.classList.contains('fit'), innerHeight)) col.classList.add('flow-collapsed');
}
/** RF45: the ticker pill's logo, or its empty frame, at the first paint (context.ts logoSlot) */
function logoFirst(symbol: string) {
  const have = document.querySelector<HTMLElement>('#symbolPill .tk-pill');
  if (have?.dataset.t === symbol) return;
  have?.remove(); $('symText')?.insertAdjacentHTML('beforebegin', logoSlot(symbol));
}

/* the page once its data is there (the first load and a timeframe built in place) */
function finish(M: MarketData) {
    if (M.timeframes) paintTimeframes(M.tf || 'D', offeredWith(M.timeframes), M.timeframes);
    const ctx = start(M, {}); mark('chart drawn');
    tellTab(M.symbol, quoteOf(M));                            // WORKSPACE-TABS: the EDGE tab's label and price (app/tab.ts)
    if (M.note) { const n = notice(M.note); setTimeout(() => n.remove(), 6000) }
    if (ctx) later(ctx, M);
}

/* EXEC-TERMINAL-SESSION-TOGGLE item 2: another timeframe in place. The pressed button shows at once and the chart in view
   stays while the new candles load (a ring over it); then the build ends and the page is built again on them. A newer
   click wins; a failure (data or build) reloads the page as before. */
async function switchTimeframe(tf: string) {
  const ticket = ++switching, stored = symbolNow(() => store.get('ml.symbol'));
  pendingTf = tf;
  const group = $('timeframeGroup') as HTMLElement;
  group.querySelectorAll('button').forEach((x: any) => { const on = x.dataset.timeframe === tf; x.classList.toggle('active', on); x.setAttribute('aria-pressed', String(on)) });
  document.querySelector('.ml-switch')?.remove();
  const ring = document.createElement('div');
  ring.className = 'ml-boot ml-switch'; ring.innerHTML = spin(`Loading ${tfTitle(asTimeframe(tf))}`);
  ($('chart')?.parentElement || document.body).appendChild(ring);
  mark('timeframe click');
  let M: MarketData;
  try { M = await liveData(stored, asTimeframe(tf), store.get('ml.fi.metric') === 'price' ? 'price' : 'yield', true) }
  catch (e) { if (ticket === switching) { console.error('Terminal: the timeframe could not be loaded in place, reloading', e); store.set('ml.tf', tf); location.reload() } return }
  if (ticket !== switching || !pageShipped()) return;
  pendingTf = null;
  try {
    store.set('ml.tf', tf);
    disposeLife(); liveCtx = null;
    restorePage(EMBEDDING);                                  // <body> and <html> as a reload leaves them (ERRORS M563 re-check)
    prepare(stored).remove();                                // the panels' state; the data is here already
    timeframeButtons();
    finish(M);
    mark('timeframe drawn');
  } catch (e) {
    console.error('Terminal: the timeframe could not be built in place, reloading', e);
    location.reload();
  }
}

/* EXEC-IDX-REDIS-PILOT tahap 1 (1.5, the user 2026-12-10: "Setuju, D-1 A, D-2 sesuai saran, lanjut tahap 1"): a live bar
   opened a candle the chart does not have (app/liveBar.ts asks once the user is not in the middle of something). The
   page is built again in place as a timeframe switch builds it, on the files and worker answers of its last load
   (liveData `reuse`: no download, no parsing again) with the live candles. The view is kept (at the newest candles it
   moves on by the new ones, elsewhere it stays), and so is where the panels were scrolled. A timeframe click meanwhile
   wins. False when it could not be built: the page stays as it is and the next new bar asks again. */
async function liveRebuild(): Promise<boolean> {
  const ctx = liveCtx;
  if (!ctx || pendingTf) return false;
  /* the ticker and the timeframe the page shows (ml.symbol and ml.tf are shared by every tab: WORKSPACE-TABS) */
  const ticket = ++switching, shown = ctx.M.symbol, tf = ctx.M.tf || 'D';
  let M: MarketData;
  try { M = await liveData(shown, tf, store.get('ml.fi.metric') === 'price' ? 'price' : 'yield', true, true) }
  catch (e) { console.error('Terminal: the live candles could not be loaded', e); return false }
  if (ticket !== switching || !pageShipped() || pendingTf || liveCtx !== ctx) return false;
  /* the view goes to the new chart as its zoom (bar spacing) and the distance of its right edge from the last candle: the
     chart keeps both when its box settles after the build, where a range set now would be squeezed (live_check) */
  const ts0 = ctx.chart.timeScale(), range = ts0.getVisibleLogicalRange(), spacing = ts0.options().barSpacing, pos = ts0.scrollPosition();
  const n0 = ctx.N, home = ctx.homeView;
  const scrolled = [...document.querySelectorAll<HTMLElement>('[id]')].filter(el => el.scrollTop > 0 || el.scrollLeft > 0)
    .map(el => [el.id, el.scrollTop, el.scrollLeft] as const);
  try {
    mark('live build');
    disposeLife(); liveCtx = null;
    restorePage(EMBEDDING);
    prepare(shown).remove();
    timeframeButtons();
    finish(M);
    const next = liveCtx as Ctx | null;
    if (next && range) {
      // at the end the view moves on with the new candles; scrolled back, it keeps the same candles
      const add = next.N - n0, atEnd = range.to >= n0 - 1, ts = next.chart.timeScale();
      ts.applyOptions({ barSpacing:spacing });
      ts.scrollToPosition(atEnd ? pos : pos - add, false);
    }
    if (next && home) next.homeView = home;
    for (const [id, top, left] of scrolled) { const el = document.getElementById(id); if (el) { el.scrollTop = top; el.scrollLeft = left } }
    mark('live candles drawn');
    return true;
  } catch (e) {
    console.error('Terminal: the live candles could not be built in place, reloading', e);
    location.reload();
    return false;
  }
}

boot();
