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
// EXEC-ASSET-DERIVATIVES: the indicators of a coin's perpetual contract (they join through app/derivHooks.ts), the lab build only
import '@edge-lab-deriv';
// EXEC UD1034: a further view of the right rail (it joins through app/railHooks.ts), the lab build only
import '@edge-lab-chat';
import '../../shared/table-rove.ts';   // UD245 A: one Tab stop per table, the arrow keys between its rows
/* EXEC-TERMINAL-REFINE R25 (UD292): the kind of the last input on <html> (data-modality), so the grey keyboard ring shows
   for the keyboard only (terminal.css --focus-ring); the page frame has its own <html>, so it does not come from EDGE's
   shell. Loaded before trackLives(): its listeners live as long as the page (app/life.ts PAGE_ATTRS keeps its attribute) */
import '../../shared/focus-modality.ts';
import '../../shared/select-title.ts';   // a select's chosen text whole in its tooltip (KS-01)
import './styles/terminal.css';
import '../../shared/even-gaps.css';
import '../../shared/edge-mark.css';                        // UD665: the EDGE mark in the list of indicators
import '../../shared/telegram-link.css';                    // EXEC-ALERT-TELEGRAM: the link screen of the alert dialog
import '../../shared/phone-head.css';                       // EXEC-MOBILE-LOOK stage 3: the phone's bar, sheets and lines
import '../../shared/phone-sheet.css';
import './styles/phone.css';
import './styles/spin.css';                                  // EXEC-BACKTEST-SPIN: the shared loading ring
import * as L from 'lightweight-charts';
import INDICATORS from './data/indRegistry.json';
import { fixtureData } from './data/fixture';
import { liveData, TerminalError } from './data/live';
import type { Known, Market, MarketData, Point } from './data/types';
import type { Ctx } from './app/context';
import { $, brokerEnd, foldedAtStart, labelOf, logoSlot, setCountries, setLabels, setLogos, spin, store } from './app/context';
import { mark } from './app/perf';
import { initChart } from './app/chart';
import { initStats } from './app/stats';
import { initVolume } from './app/volume';
import { initAxis } from './app/axis';
import { initPicker } from './app/picker';
import { finishFlow, initFlow } from './app/flow';
import { initEvents } from './app/events';
import { initDrawings } from './app/drawings';
import { initAlerts } from './app/alerts';
import { initRail } from './app/rail';
import { railHooks } from './app/railHooks';
import { initIndicators } from './app/indicators';
import { initSearch } from './app/search';
import { initSelect } from './ui/select';
import { initBroker } from './app/broker';
import { initRangeSelect } from './app/rangeSelect';
import { initReorder } from './ui/reorder';
import { initFullscreen } from './ui/fullscreen';
import { initPhone } from './app/phone';
import { initHeadHints } from './app/headHints';
import { initPopout } from './app/popout';
import { initInstRetail } from './app/instRetail';
import { alertLayoutFirst, initLayouts, layoutAgainFirst, openLayoutId } from './app/layouts';
import { alertsApi } from './data/alertsApi';
import { drawingScope, drawingsApi } from './data/drawingsApi';
import { edge } from '../../shared/edge-session';
import { codeText, isAssetCode } from '../../shared/instrument-code';
import { onSeen } from '../../shared/seen';
import { keepAgain, keepReads, noteReads, readAhead, readRefused, whenLetGo } from '../../shared/opening-ask';
import { afterView, holdView, joinView, nextFrame, settleView, showView } from './app/firstView';
import { warmUp } from './app/offCompute';
import { endOpeningReads } from './data/layoutsApi';
import { fitToolbar } from './app/toolbarFit';
import { faceOf, quoteOf, symbolNow, tabSymbol, tellTab } from './app/tab';
import { buildsPicks, pickDone } from './app/pick';
import { initPresets } from './app/presets';
import { initAssets } from './app/assets';
import { initLive } from './app/liveBar';
import { inCell, gridHooks } from './app/gridHooks';
import { algoHooks } from './app/algoHooks';
import { derivHooks } from './app/derivHooks';
import { askLocked, lockMark, lockWord, type LockedItem } from './app/locked';
import { asTimeframe, isIntraday, tfLabel, tfTitle, type Timeframe } from './data/timeframe';
import { keyedCharts, safeCharts } from './data/chartTime';
import { densePriceAxes } from './ui/priceAxis';
import { dateFormat } from './data/intlCache';
import { disposeLife, lifeId, ownChart, pageShipped, restorePage, shipPage, trackLives } from './app/life';

/* the price indicators: the list the Screener, the Backtest and the alerts read too, and in the lab build a coin's perpetual contract's (app/lab/deriv) */
const IND_REG: any[] = [...INDICATORS as any[], ...(derivHooks.rows ?? [])];

/* EXEC-TERMINAL-WM (user 2026-10-27: "time frame ditambah weekly dan monthly"), live: D, W and M. The page's sections
   take the candles once when they start; the same button again brings back the first view of the timeframe.
   EXEC-TERMINAL-SESSION-TOGGLE item 2 (user 2026-11-24, "toggle between timeline masih laggy"; UD50): another
   timeframe no longer reloads the page. Its data loads while the chart in view stays, then the page is built again in
   place (app/life.ts: the old build's listeners, timers and charts go, <body> and <html> are put back as shipped, the
   sections start on the new candles): no page, session, script or ticker list to load again. A failure falls back to the
   reload. ERRORS M1086, UD604 (the user 2026-12-24: "switching tickers di terminal lambat ... cari cara untuk efisiensikan"):
   another ticker (app/pick.ts) and a bond's Yield | Price are built the same way (switchTo). */
let liveCtx: Ctx | null = null;
/* what <html> says about where the page is opened, carried over a switch (life.ts restorePage): a reload learns it again
   at its load, from ?in=edge (boot) or from EDGE's hello sent at the frame's load event (stats.ts); a switch has no load */
const EMBEDDING = ['edge-rail','ml-cell'];   // ml-cell: a chart frame of a multi-chart Terminal (app/gridHooks.ts)
let known = false;                                         // the ticker the person holds is on the page (tickerKnown)
let switching = 0;                                         // the newest switch asked for (an older one's data is dropped)
let pendingTf: string | null = null;                       // the timeframe whose data is loading
let askedTf: Timeframe = 'D';                              // the timeframe this page is on (ml.tf is shared by every tab); a ticker without it shows D and keeps it asked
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
   buttons before the data (tickerKnown) and the built page (finish) */
/* EXEC-CRYPTO-PAGES T2: the timeframes seen are kept per market (ml.tfs: a list for the exchange's own instruments, as
   before, or { "": that list, "<CLASS>": an asset class's }), from the code's class (CLASS:CODE). A coin has 30M; kept in one
   list, 30M stood switched off on every stock afterwards */
const classOf = (code: string | null | undefined) => code && isAssetCode(code) ? code.slice(0, code.indexOf(':')) : '';
function seenTimeframes(): Record<string, string[]> {
  let v: unknown = null;
  try { v = JSON.parse(store.get('ml.tfs') || '[]') } catch (_) {}
  const all = Array.isArray(v) ? { '':v } : v && typeof v === 'object' ? v as Record<string, unknown> : {};
  return Object.fromEntries(Object.entries(all).map(([k, l]) => [k, Array.isArray(l) ? l.filter(t => typeof t === 'string' && isIntraday(t)) as string[] : []]));
}
function offeredWith(have: string[], symbol: string | null): string[] {
  const all = seenTimeframes(), cls = classOf(symbol);
  const offered = [...new Set([...(all[cls] || []), ...have].filter(t => typeof t === 'string' && isIntraday(t)))];
  all[cls] = offered;
  store.set('ml.tfs', JSON.stringify(Object.keys(all).every(k => k === '') ? all[''] : all));     // only the exchange's: the list, as before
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
  const offered = seenTimeframes()[classOf(symbolNow(() => store.get('ml.symbol')))] || [];
  paintTimeframes(tf, isIntraday(tf) && !offered.includes(tf) ? [...offered, tf] : offered);
}
function timeframeButtons(tf: Timeframe = asTimeframe(store.get('ml.tf'))): Timeframe {
  const group = $('timeframeGroup') as HTMLElement;
  askedTf = tf;
  timeframesFirst(tf);
  group.addEventListener('click', (e: any) => {
    const b = e.target.closest('button'); if (!b) return;
    e.stopImmediatePropagation();                           // the reference's handler only zooms
    if (b.disabled) return;
    // the timeframe in view, or the one loading (a click while another loads: the newest wins)
    if (b.dataset.timeframe === (pendingTf ?? tf)) { if (!pendingTf) liveCtx?.resetRange(); return }
    void switchTo(asTimeframe(b.dataset.timeframe));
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
    if (b.dataset.fi !== fi.metric) { store.set('ml.fi.metric', b.dataset.fi); void switchTo(askedTf, null, b.dataset.fi === 'yield' ? 'Yield' : 'Price') }
  }, true);
  const unit = fi.metric === 'yield' ? 'Yield, %' : fi.units.price === 'PCTDY' ? 'Discount quote' : 'Price, % of par';
  $('symText').insertAdjacentHTML('afterend', `<span class="fi-unit" title="${title(fi.metric)} · ${fi.name}${fi.country ? ', ' + fi.country : ''}">${unit}</span>`);
}

/* EXEC-CRYPTO-PAGES T2 (the user's go 2026-12-25, the mock-up of that day): the page of an instrument of the asset door (a coin
   first). What it lacks is not drawn (no Flow Timeline, broker panel or events: `no-broker`, drawRights); what a person must
   know of its prices is in the tooltip of its name: the exchange, the pair and the clock of its candles. The currency they are in
   stands beside the name only where the name does not say it: UNIUSDT does (UD714). Every word here is the instrument's own data
   (MarketData.market) */
function assetPage(m: Market) {
  const esc = (t: string) => t.replace(/[&<>"]/g, c => ({ '&':'&amp;', '<':'&lt;', '>':'&gt;', '"':'&quot;' } as Record<string, string>)[c]);
  const where = [m.venue && m.pair ? `${m.venue} ${m.pair}` : m.venue || m.pair, `times in ${m.timezone}`].filter(Boolean).join(' · ');
  $('symText').title = where;
  if (m.quote && !m.label.endsWith(m.quote)) $('symText').insertAdjacentHTML('afterend', `<span class="fi-unit" title="${esc(where)}">${esc(m.quote)}</span>`);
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
function lockedPage(lockedData: readonly string[]) {
  const locked = new Set(lockedData);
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
  if (locked.has('intraday')) { store.set('ml.tf', 'D'); askedTf = 'D'; if (!own) askLocked(LOCKED_DATA.intraday) }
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
  setLabels(M.instruments);                                // EXEC-CRYPTO-PAGES T2: an asset's own symbol in the place of its code
  setLogos(M.logos);                                       // live only: the fixture has no logos (1:1 check)
  setCountries(M.countries);                               // a bond's flag (user 2026-11-01)
  // ERRORS M333: after the chart, not before it; RF45: a failed list takes the logo's empty frame away (context.ts logoSlot)
  if (M.market) M.logosLater?.then(l => tellTab(M.symbol, null, faceOf(M, l[M.symbol])), () => {});   // the tab's logo, once its list is here
  M.logosLater?.then(setLogos, () => { document.querySelector('#symbolPill .tk-wait')?.remove() });
  if (M.fixedIncome) bondPage(M);
  if (M.market) assetPage(M.market);
  drawRights(M);                                            // ERRORS M821
  initChart(ctx);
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
    ctx.keptView?.axis();                                  // D27: the price axis as it was left, after the parts that give it to the auto-fit
    if (!inCell()) initLayouts(ctx);                       // EXEC-TERMINAL-MULTICHART: a chart frame's layout is the main page's
  }
  // EXEC-IDX-REDIS-PILOT tahap 1 (1.5): the live prices, once every part that draws the candles is there (app/liveBar.ts)
  if (M.mode === 'live' && M.live) initLive(ctx, liveRebuild);
  if (M.mode === 'live' && !inCell()) initPhone(ctx);        // EXEC-MOBILE-LOOK stage 3: once every control it offers is on the toolbar
  gridHooks.life?.(ctx);                                     // EXEC-TERMINAL-MULTICHART: before the bar is fitted (its button is on it)
  fitToolbar(document.querySelector<HTMLElement>('.main-col .tvbar'));   // C1207-J02: every control on the bar's line
  if (M.mode !== 'live') showView();                         // the fixture has everything already (app/firstView.ts)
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
  (window as any).__flowAll = false;                           // this build's own (live checks wait for it, below)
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
  const recent = M.later.broker.then(b => {
    if (gone()) return;
    ctx.flowRows = b.flow;                                 // EXEC-TERMINAL-FLOW-IND: read by the Flow indicators on setFlowData
    step('Flow Timeline', () => ctx.setFlowData(b.combos, b.flowFrom, true, b.flowTo));
    step('Broker activity', () => ctx.setBrokerPanelData(b.broker), () => ctx.brokerPanelFailed?.());
    mark('flow: recent years');
    M.later!.brokerAll.then(all => joinView(() => {
      if (gone()) return;
      ctx.flowRows = all.flow;
      step('Flow Timeline', () => ctx.setFlowData(all.combos, all.flowFrom, false, all.flowTo)); mark('flow: every year');
      (window as any).__flowAll = true;                    // the whole broker history is in (live checks wait for it)
      if (all.broker.dates.length > b.broker.dates.length)   // EXEC-BROKER-FULL: the whole history
        step('Broker activity', () => ctx.setBrokerPanelData(all.broker), () => ctx.brokerPanelFailed?.());
    }), () => { if (!gone()) failed() });
  }, () => { if (gone()) return; step('Flow Timeline', () => ctx.setFlowData([], ctx.N)); failed() });
  if (ctx.Ind.waitsForBroker?.()) holdView(recent);            // ERRORS M1080: the broker average that rescales the prices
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
  prepare();
  /* UD604: another ticker is built in place once there is a chart to keep in view; before that the page loads on it (reload) */
  buildsPicks((ticker, tf) => { if (!liveCtx || !pageShipped()) return false; void switchTo(tf ? asTimeframe(tf) : asTimeframe(pendingTf ?? askedTf), ticker); return true });
  mark('page script');
  /* UD601: the account's reads until the page is shown are what the EDGE shell sends ahead at the next opening, and those it
     sent ahead now are taken instead of asked (shared/opening-ask.ts). Charts 2-4 are not the shell's frame */
  warmUp(store.get('ml.ind.v1'));                          // UD601: a heavy indicator's worker starts with the page
  if (!inCell()) { edge.ahead = { take:readAhead, refused:readRefused }; noteReads(); afterView(openingOver) }
  const open = () => {
    const tf = timeframeButtons();
    liveData(stored, tf, store.get('ml.fi.metric') === 'price' ? 'price' : 'yield', false, false, { asked:askEarly, known:tickerKnown }).then(finish,
      e => failed(e instanceof TerminalError ? e.message : 'The terminal could not load its data. Reload the page to try again.'));
  };
  /* before anything is loaded: the open layout read again when another device changed its chart's settings since (UD538 A),
     or the layout of the alert the page was opened for (EXEC-REFINE-23DEC D17); app/layouts.ts */
  const first = inCell() ? null : layoutAgainFirst() ?? alertLayoutFirst(stored);
  if (first) first.then(open); else open();
}

/* EXEC-TERMINAL-1026B F4 (user 2026-10-26: "Oke, untuk usulan loading mapi"): before any data the page says it is loading.
   ERRORS M1080 (the user 2026-12-24: "sekilas atau sekelibat akan terlihat page membuka seperti screenshot B"; after M821
   and M1007): nothing else of the page shows until it is complete (app/firstView.ts, <html class="view-pending">). The ring
   stands where EDGE's own ring stood and with its words (shared/workspace-tabs.ts drawLoad): an EDGE tab's address names its
   ticker; opened alone, it names no ticker before the page knows the one the person holds (M821). */
function prepare() {
  const loading = document.createElement('div');            // EXEC-TERMINAL-SPIN: a spinning ring, no box
  const own = tabSymbol();
  loading.className = 'ml-boot ml-first'; loading.innerHTML = spin(own ? `Loading ${codeText(own)}` : 'Loading');
  document.body.appendChild(loading);
}
/* ERRORS M1080: the account's parts of the first view (the ticker's drawings, the alerts and their settings), asked beside the
   ticker's data instead of after the chart is built; the parts take the answers when they are made (data/layoutsApi.ts
   prime). A visitor has none. Charts 2-4 learn their layout from the main page, so they ask when they are built */
function askEarly(ticker: string) {
  if (inCell()) return;
  edge.session().then(() => {
    if (edge.guest) return;
    alertsApi.prime();
    if (edge.can('terminal.drawings')) drawingsApi.prime(ticker, edge.can('terminal.layouts') ? openLayoutId() : null);
  }, () => {});
}
/* the page is on the screen: its reads are kept for the next opening, and every read from now on asks again */
const openingOver = () => { keepReads(); endOpeningReads() };
/* the ticker's /bundle answered (data/live.ts, before any file is read): the ticker the person holds and its timeframes. The
   ring names it, and the toolbar has both, so a load that fails afterwards still offers another timeframe (failed) */
function tickerKnown(r: Known) {
  known = true;
  const name = r.label ?? codeText(r.symbol);                // an asset's own symbol, never its CLASS:CODE
  $('symText').textContent = name;
  if (r.bond) document.body.classList.add('fi-mode');        // no intraday buttons
  if (r.asset) noBroker();                                   // EXEC-CRYPTO-PAGES T2: no Flow Timeline, broker panel or events
  paintTimeframes(r.tf, offeredWith(r.timeframes, r.symbol), r.timeframes);
  const ring = document.querySelector<HTMLElement>('.ml-first'), words = spin(`Loading ${name}`);
  if (ring && ring.innerHTML !== words) ring.innerHTML = words;
}
/* the first load failed: its message, and the ticker and the timeframes once they are known (terminal.css .view-failed) */
function failed(message: string) {
  document.querySelector('.ml-first')?.remove();
  if (known) document.documentElement.classList.add('view-failed');
  /* the phone QA of 2027-01-01, finding 7: asked again here; inside EDGE's frame a phone has no reload of this page alone */
  const again = document.createElement('button'); again.type = 'button'; again.className = 'btn notice-again'; again.textContent = 'Try again'; again.onclick = () => location.reload();
  fail(message).append(again);
}

/** a page without broker data has no right side, but where a module of the lab build has a view of its own there (the AI chat, EXEC UD1045): true then */
function noBroker(): boolean {
  const own = railHooks.more.length > 0; document.body.classList.add('no-broker', ...(own ? ['rail-more'] : []));
  const b = own ? document.getElementById('rpDrawerBtn') : null; if (b) { b.title = railHooks.more[0].title; b.querySelector('span')!.textContent = b.title }
  return own;
}
/* ERRORS M821: what the person holds, drawn from the built page's data: the ticker, the locks (lockedPage), a bond's page
   and the side panels' folds (foldedAtStart, the panels' own rule) */
function drawRights(M: MarketData) {
  const ws = $('workspace');
  $('symText').textContent = M.market?.label ?? M.symbol;
  if (M.mode === 'live') logoFirst(M.symbol);
  if (M.fixedIncome) { document.body.classList.add('fi-mode'); ws.classList.remove('has-right') }
  if (M.market && !noBroker()) ws.classList.remove('has-right');   // EXEC-CRYPTO-PAGES T2
  lockedPage(M.lockedData || []);
  ws.classList.toggle('left-collapsed', foldedAtStart('stats', !!M.later));
  ws.classList.toggle('right-collapsed', foldedAtStart('broker', !!M.later));
}
/** RF45: the ticker pill's logo, or its empty frame, until the logo list arrives (context.ts logoSlot) */
function logoFirst(symbol: string) {
  const have = document.querySelector<HTMLElement>('#symbolPill .tk-pill');
  if (have?.dataset.t === symbol) return;
  have?.remove(); $('symText')?.insertAdjacentHTML('beforebegin', logoSlot(symbol));
}

/* the page once its data is there (the first load and a timeframe built in place) */
function finish(M: MarketData) {
    if (M.timeframes) paintTimeframes(M.tf || 'D', offeredWith(M.timeframes, M.symbol), M.timeframes);
    const ctx = start(M, {}); mark('chart drawn');
    tellTab(M.symbol, quoteOf(M), faceOf(M));                            // WORKSPACE-TABS: the EDGE tab's label and price (app/tab.ts)
    if (M.note) { const n = notice(M.note); setTimeout(() => n.remove(), 6000) }
    if (ctx) later(ctx, M);
    settleView();                                             // ERRORS M1080: the page is shown once it is complete
}

/* EXEC-TERMINAL-SESSION-TOGGLE item 2, UD604: another timeframe, another ticker (`ticker`, app/pick.ts) or a bond's other
   value in place. The pressed button shows at once and the chart in view stays whole, under its own ticker, while the new
   candles load (a ring over it names what loads); then the build ends and the page is built again on them. The newest ask
   wins, whichever it is: a timeframe pressed while a ticker loads is that ticker's (its choice is stored already), a ticker
   chosen while a timeframe loads takes that timeframe. A failure (data or build) reloads the page, which opens on the same
   ticker and timeframe. */
async function switchTo(tf: Timeframe, ticker: string | null = null, words = ticker ? labelOf(ticker) : tfTitle(tf)) {
  const ticket = ++switching, stored = ticker ?? symbolNow(() => store.get('ml.symbol')), what = ticker ? 'ticker' : 'timeframe';
  const again = (why: string, e: unknown) => { console.error(`Terminal: ${words} could not be ${why} in place, reloading`, e); store.set('ml.tf', tf); location.reload() };
  pendingTf = tf;
  const group = $('timeframeGroup') as HTMLElement;
  group.querySelectorAll('button').forEach((x: any) => { const on = x.dataset.timeframe === tf; x.classList.toggle('active', on); x.setAttribute('aria-pressed', String(on)) });
  document.querySelector('.ml-switch')?.remove();
  const ring = document.createElement('div');
  ring.className = 'ml-boot ml-switch'; ring.innerHTML = spin(`Loading ${words}`);
  ($('chart')?.parentElement || document.body).appendChild(ring);
  mark(`${what} click`);
  if (!inCell()) noteReads();                                // UD601: the next opening is on this ticker and timeframe (keepAgain)
  let M: MarketData;
  try { M = await liveData(stored, tf, store.get('ml.fi.metric') === 'price' ? 'price' : 'yield', true, false, { asked:t => { void drawingScope.flush().then(() => askEarly(t)) } }) }   // a drawing just made is on the account before it is read
  catch (e) { if (ticket === switching) again('loaded', e); return }
  if (ticket !== switching || !pageShipped()) return;
  pendingTf = null; mark(`${what} data`);
  try {
    store.set('ml.tf', tf);
    disposeLife(); liveCtx = null;
    restorePage(EMBEDDING);                                  // <body> and <html> as a reload leaves them (ERRORS M563 re-check)
    timeframeButtons(tf);
    finish(M);
    pickDone(); keepAgain();
    /* UD719: drawn from what the page kept. A newer publication is built in place, the view as it stands; a ticker this principal
       no longer holds starts the page again, which says so */
    void M.recheck?.then(now => { if (ticket !== switching || liveCtx?.M !== M || now === 'same') return; if (now === 'refused') again('kept', now); else void liveRebuild() });
    void nextFrame().then(nextFrame).then(() => { if (ticket === switching) endOpeningReads() });   // the parts have asked: a later read asks again
    mark(`${what} drawn`);
  } catch (e) { again('built', e) }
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
  const n0 = ctx.N;
  const scrolled = [...document.querySelectorAll<HTMLElement>('[id]')].filter(el => el.scrollTop > 0 || el.scrollLeft > 0)
    .map(el => [el.id, el.scrollTop, el.scrollLeft] as const);
  try {
    mark('live build');
    disposeLife(); liveCtx = null;
    restorePage(EMBEDDING);
    timeframeButtons(askedTf);
    finish(M);
    const next = liveCtx as Ctx | null;
    if (next && range) {
      // at the end the view moves on with the new candles; scrolled back, it keeps the same candles
      const add = next.N - n0, atEnd = range.to >= n0 - 1, ts = next.chart.timeScale();
      ts.applyOptions({ barSpacing:spacing });
      ts.scrollToPosition(atEnd ? pos : pos - add, false);
    }
    for (const [id, top, left] of scrolled) { const el = document.getElementById(id); if (el) { el.scrollTop = top; el.scrollLeft = left } }
    mark('live candles drawn');
    return true;
  } catch (e) {
    console.error('Terminal: the live candles could not be built in place, reloading', e);
    location.reload();
    return false;
  }
}

/* The indicators of chart 1 are one list for every open tab (UD438 A). A tab shown again, in EDGE (its frame is no longer
   `inert`, shared/workspace-tabs.ts) or in the browser, is built again on the list when another tab changed it meanwhile
   (ERRORS M1101); nothing is built while it is hidden, nor when the list is the one it shows. */
const shownAgain = () => { if (liveCtx?.Ind.changedElsewhere?.()) void liveRebuild() };
if (!inCell()) {
  onSeen(on => { if (on) shownAgain() });
}

/* EXEC UD601 step 3: a frame the EDGE shell started before its session read answered waits here, with its script loaded, and
   reads and asks nothing until the shell lets it go (shared/opening-ask.ts); every other page starts at once */
whenLetGo(boot);
