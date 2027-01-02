/* Shared state of the terminal page. The reference page (03-terminal-right-panel.html) keeps it in one closure; here it
   is one object every section module receives, with the same names. Values that the reference reassigns
   (displayMode, chartStyle, axisLabel, onDisplayMode, COMBOS, lastTipIdx …) live on it so every module sees the change. */
import { onPhone } from './phoneMode';
import { flagOf } from './flags';
import { codeText } from '../../../shared/instrument-code';
import type { FlowRows } from '../calc/flow';
import type * as LWC from 'lightweight-charts';
import type { Bar, Combo, CompareSpec, Instrument, MarketData, Point, VolumePoint } from '../data/types';
import { fromChart } from '../data/chartTime';
import { numberFormat } from '../data/intlCache';
import { idr } from '../data/specFormat';
import { onEveryDispose } from './life';
import type { Nav, Range } from './smoothNav';

export const $ = (id: string): any => document.getElementById(id);

/* EXEC-TERMINAL-LAYOUTS: a saved setting that changes is announced (the layout menu's autosave and unsaved mark) */
export const storeWatch = new Set<(k: string) => void>();
const told = (k: string) => storeWatch.forEach(fn => { try { fn(k) } catch(e) {} });
/* EXEC-TERMINAL-MULTICHART: chart 2, 3 or 4 of a multi-chart Terminal keeps its own settings (indicators, timeframe,
   chart type ...) under its own prefix (`mc.<k>.`, set by the lab code at boot), so the charts never overwrite each other;
   a few settings stay shared (the indicator window's favourites and size, the timeframes the data offers). UD424 B: in a
   workspace tab the prefix is the tab's own, `mc.<tab>.<k>.` (app/grid/cell.ts cellBoot, grid/syncState.ts cellSpace) */
let SPACE = '';
const SHARED_KEYS = new Set(['ml.ind.favs', 'ml.ind.box', 'ml.ind.navw', 'ml.tfs', 'ml.view']);   // ml.view: the entries name their chart (app/keptView.ts)
export function setStoreSpace(prefix: string) { SPACE = prefix }
const at = (k: string) => SPACE && k.startsWith('ml.') && !SHARED_KEYS.has(k) ? SPACE + k : k;
export const store = {
  get(k: string): string | null { try{ return localStorage.getItem(at(k)) }catch(e){ return null } },
  set(k: string, v: string) { let was: string | null = null; try{ was = localStorage.getItem(at(k)); localStorage.setItem(at(k),v) }catch(e){ return } if(was !== v) told(k) },
  remove(k: string) { let was: string | null = null; try{ was = localStorage.getItem(at(k)); localStorage.removeItem(at(k)) }catch(e){ return } if(was !== null) told(k) }
};
/** ERRORS M821: a side panel's fold when a page starts: the person's own choice (kept), else folded while broker data
    comes later (a stock whose broker data the principal holds) and open otherwise (broker data locked, a bond, the
    fixture). One rule for main.ts drawRights and the panels (stats.ts, broker.ts). */
/** ERRORS M829 (seen on the live site 2026-12-17 after the hourly candle's release: "Last 730 days of history" and
    "Hourly · prices as of 15:00:00 WIB" drawn over each other): the chart's notes at its top right (the intraday note,
    the live badge; the history window's line is gone since the user's word of 2026-12-27) are lines of one stack (`.tf-notes`), so two of them never draw over each other,
    whichever appear together. A new note of the chart is made here, never placed on its own. */
export function chartNote(container: HTMLElement, cls = ''): HTMLElement {
  const host = container.parentElement || document.body;
  let stack = host.querySelector<HTMLElement>(':scope > .tf-notes');
  if (!stack) { stack = document.createElement('div'); stack.className = 'tf-notes'; host.appendChild(stack) }
  const note = document.createElement('div');
  note.className = `tf-note${cls ? ' ' + cls : ''}`;
  stack.appendChild(note);
  return note;
}
/** whether the right side is folded: a page without broker data (a coin, whose right side is the chat alone, EXEC UD1045) keeps a choice of its own, folded until it is opened there */
const alone = () => document.body.classList.contains('no-broker');
export const rightFold = { get:() => alone() ? store.get('ml.broker.coin') ?? '1' : store.get('ml.broker.collapsed'), put:(v: string | null) => alone() ? v === null ? store.remove('ml.broker.coin') : store.set('ml.broker.coin', v) : v === null ? store.remove('ml.broker.collapsed') : store.set('ml.broker.collapsed', v) };
export const foldedAtStart = (side: 'stats' | 'broker', brokerLater: boolean) =>
  ((side === 'stats' ? store.get('ml.stats.collapsed') : rightFold.get()) ?? (brokerLater ? '1' : '0')) === '1';

export const nfCompact = new Intl.NumberFormat('en-US',{notation:'compact',maximumFractionDigits:1});
/** EXEC-QA5-FIX (QA 2026-11-07, S-08): an axis tick keeps two decimals, so 1,250 reads 1.25K, not "1.3K" beside 1.3K */
export const tickCompact = (v: number) => (v < 0 ? '−' : v > 0 ? '+' : '') + numberFormat('en-US', { notation:'compact', maximumFractionDigits:2 }).format(Math.abs(v));
/** EXEC-QA5-FIX (S-09): the candles with any part on screen (a monthly candle half in view counts, as the eye reads it);
    the broker windows, the inventory panel and the Flow anchor share this one rule */
export const visibleBars = (r: { from: number; to: number } | null, N: number): [number, number] =>
  [r ? Math.max(0, Math.ceil(r.from - 0.5)) : 0, r ? Math.min(N - 1, Math.floor(r.to + 0.5)) : N - 1];
/** QA round 3 (one minus sign): a negative figure on the page takes the minus sign "−", never the hyphen "-"; text that
    already holds a hyphen-minus before a figure is turned the same way */
export const minus = (s: string) => s.replace(/(^|[\s(>:=~≤≥|])-(?=\d|Rp|\.\d)/g, '$1−');
/** EXEC-TERMINAL-REFINE R10 (UD280): the one rupiah short form of the Terminal (data/specFormat.ts idr), "Rp 774.3M" */
export const rupiah = (n: number) => idr(n);
/** an amount on the axis of a Flow Timeline, `n` characters wide. On a phone without "Rp", which its title says, and as narrow as it is: the charts share one
    price column, and "−Rp 491.5B" made it 98 px where the prices need 56 (ERRORS M1891) */
export const axisRupiah = (v: number, n = 10, pad = '\u2007') => onPhone() ? rupiah(v).replace(/Rp\s*/, '').replace(/(\d{3})\.\d(?=\D*$)/, '$1').replace(/\.0(?=\D*$)/, '') : rupiah(v).padStart(n, pad);
export const keyOf = (t: any): string | null => typeof t === 'string' ? t
  : typeof t === 'number' ? fromChart(t)                    // an intraday candle (data/chartTime.ts)
  : (t && typeof t === 'object' ? `${t.year}-${String(t.month).padStart(2,'0')}-${String(t.day).padStart(2,'0')}` : null);

/** EXEC-TERMINAL-FRESH (user 2026-10-27): the last session on or before the broker data's last date; every session
    when that date is unknown (the fixture) */
export function brokerEnd(dates: string[], through?: string) {
  if(!through) return dates.length - 1;
  let i = dates.length - 1;
  while(i >= 0 && dates[i] > through) i--;
  return i;
}

/* tiny maths / formatting */
export const median = (a: number[]) => { const s=[...a].sort((x,y)=>x-y), m=s.length>>1; return s.length%2 ? s[m] : (s[m-1]+s[m])/2 };
export const avgOf = (a: number[]) => a.reduce((s,x)=>s+x,0)/a.length;
export const pct = (v: number, d=2) => { const r = +v.toFixed(d); return (r>0?'+':r<0?'−':'')+Math.abs(r).toFixed(d)+'%' };   // never "−0.00%"
export const cls = (v: number) => v>=0 ? 'up' : 'down';
export const row = (l: string, v: string | number, c='', tip='') => `<div class="st-row"${tip?` data-tip="${l}|${minus(tip)}"`:''}><span>${l}</span><b class="${c}">${minus(String(v))}</b></div>`;
export const empty = (msg: string) => `<div class="st-row"><span>${msg}</span></div>`;
/* EXEC-TERMINAL-SPIN: the loading ring, ui/spin.ts (one for every rack page since EXEC-BACKTEST-SPIN) */
export { spin } from '../ui/spin';
/* EXEC-TERMINAL-LOGO: a ticker's logo, or its monogram (first two letters) when it has none or the image fails.
   ERRORS M333: the logo list arrives after the chart (the chart does not wait for it); what shows a logo when the page
   starts redraws it through onLogos. A government bond shows its country's flag (app/flags.ts, setCountries). */
let LOGOS: Record<string, string> | null = null, COUNTRY: Record<string, string> = {}, errorHook = false;
const logoWaiters: (() => void)[] = [];
// EXEC-TERMINAL-SESSION-TOGGLE: a page built again in place starts with no waiters and hooks the image errors again
onEveryDispose(() => { logoWaiters.length = 0; errorHook = false; storeWatch.clear() });
/** run `fn` now and again when the logo list arrives (a part drawn before the list) */
export const onLogos = (fn: () => void) => { logoWaiters.push(fn); fn() };
/** ticker → country of the government bonds (ref/fixed_income) */
export const setCountries = (c: Record<string, string> | undefined) => { COUNTRY = c || {} };
export const setLogos = (logos: Record<string, string> | undefined) => {
  LOGOS = logos || null;
  if (LOGOS) logoWaiters.forEach(fn => fn());
  if (!LOGOS || errorHook) return;
  errorHook = true;
  document.addEventListener('error', (e: Event) => {
    const img = e.target as HTMLElement;
    if (img instanceof HTMLImageElement && img.classList.contains('tk-logo')) img.replaceWith(Object.assign(document.createElement('span'),
      { className:'tk-mono ' + [...img.classList].filter(c => c !== 'tk-logo').join(' '), textContent:labelOf(img.dataset.t!).slice(0, 2) }));
  }, true);
};
export const logoVersion = (ticker: string): string | undefined => LOGOS?.[ticker], allLogos = () => LOGOS ?? {};
export const hasLogos = () => !!LOGOS || Object.keys(COUNTRY).length > 0;
/* EXEC-CRYPTO-PAGES T2: what a person reads for an instrument's code. An asset's code is CLASS:CODE (CRYPTO:BTC), which no
   label, title or tooltip shows: its own symbol from the instrument list (BTC), or the code without its class where the
   list does not say. An IDX code reads as itself */
let LABELS = new Map<string, string>();
export const setLabels = (rows: readonly Instrument[]) => { LABELS = new Map(rows.flatMap(r => r[4]?.label ? [[r[0], r[4].label] as [string, string]] : [])) };
export const labelOf = (code: string) => LABELS.get(code) ?? codeText(code);
/** a text inside a CSS string ("…"): its quotes and backslashes escaped, a line break a space */
export const cssText = (s: string) => s.replace(/[\\"]/g, '\\$&').replace(/[\r\n]+/g, ' ');
const logoImg = (ticker: string, v: string, cls: string) => `<img class="tk-logo ${cls}" src="/api/terminal/v1/logo/${ticker}?v=${v}" alt="" data-t="${ticker}" loading="lazy" decoding="async">`;
export const logoHtml = (ticker: string, cls = '') => LOGOS && LOGOS[ticker]
  ? logoImg(ticker, LOGOS[ticker], cls)
  : flagOf(COUNTRY[ticker]) ? `<span class="tk-flag ${cls}" title="${COUNTRY[ticker]}">${flagOf(COUNTRY[ticker])}</span>`
  : `<span class="tk-mono ${cls}">${labelOf(ticker).slice(0, 2)}</span>`;

/* EXEC-REFINE-17DEC RF45 (ERRORS M1007, KNOWN SLOP KS-33): the ticker pill's logo before the logo list arrives (it comes after
   the chart, ERRORS M333). The version of each logo this browser has drawn is kept (LOGO_SEEN, the newest 200), so the pill is
   drawn with its logo at the first paint, the image the browser keeps for that version, and the list then draws the same; a
   ticker never drawn here gets the logo's empty frame of the same size, so the ticker's text does not move when it arrives.
   Kept outside a chart frame's space (the logos are the same in every chart). */
const LOGO_SEEN = 'ml.logo.seen', LOGO_SEEN_MAX = 200;
const seenLogos = (): Record<string, string> => { try { const m = JSON.parse(localStorage.getItem(LOGO_SEEN) || '{}'); return m && typeof m === 'object' ? m : {} } catch { return {} } };
/** the ticker's logo as drawn now is its last: the logo list is there, or the ticker is a bond (its flag) */
export const logoFinal = (ticker: string) => !!LOGOS || !!flagOf(COUNTRY[ticker]);
export const logoSlot = (ticker: string, cls = 'tk-pill') => {
  if (logoFinal(ticker)) return logoHtml(ticker, cls);
  const v = seenLogos()[ticker];
  return typeof v === 'string' && /^[\w.-]{1,128}$/.test(v) ? logoImg(ticker, v, cls) : `<span class="tk-logo tk-wait ${cls}" data-t="${ticker}" aria-hidden="true"></span>`;
};
export const rememberLogo = (ticker: string) => {
  const v = LOGOS?.[ticker]; if (!v) return;
  const m = seenLogos(); if (m[ticker] === v) return;
  delete m[ticker]; m[ticker] = v;
  const keys = Object.keys(m); for (const k of keys.slice(0, Math.max(0, keys.length - LOGO_SEEN_MAX))) delete m[k];
  try { localStorage.setItem(LOGO_SEEN, JSON.stringify(m)) } catch { /* storage off: drawn when the list arrives */ }
};

export interface ActiveSeries extends CompareSpec { series: LWC.ISeriesApi<'Line'>; visible: boolean }

export interface VolCtl {
  removed: boolean; on: boolean;
  /** ERRORS M332: the ticker has no volume, so the histogram and its row are not drawn (not the user's removal) */
  absent?: boolean;
  apply: () => void; setRemoved: (r: boolean) => void; onChange: (() => void) | null; relabel?: () => void;
}

export interface IndSurface {
  /** by name, for the fixture's old list alone (picker.ts), whose names all differ: two of the live page's indicators may share one (ERRORS M1858), so it is asked by id */
  byName: Record<string, string>; tips: Record<string, string>;
  countOf: (id: string) => number; count: () => number; add: (id: string) => unknown; removeAll: () => void;
  onChange: (() => void) | null;
  /** EXEC-IND-CARDS: an indicator as the chart has it, for its card */
  /** EXEC-INV-SYNC: a broker picked in the right panel (Broker Inventory indicators take it) */
  brokerPicked?: (code: string, panel?: { before: string[]; after: string[]; restore: (codes: string[]) => void }, line?: boolean) => void;
  /** whether the chart shows an indicator over broker data, which arrive after the candles (main.ts later) */
  waitsForBroker?: () => boolean;
  /** EXEC-REFINE-23DEC D19: a period picked with Alt+B (Broker Inventory's lines on the chart take it, one undo step) */
  periodPicked?: (from: string, to: string, candles?: [string, string]) => void;
  /** EXEC-IND-PRESETS: add an indicator from a preset (one undo step); the chart's indicators of an id, as presets read them;
      the presets module's "save this one" (set by presets.ts) */
  addPreset?: (defId: string, config: any, presetId?: string) => unknown;
  onChartOf?: (defId: string) => { title: string; config: any; presetId?: string }[];
  savePreset?: (p: { defId: string; title: string; config: any }) => void;
  defName?: (defId: string) => string | null;
  /** EXEC-TERMINAL-ALERTS A6: every output of every indicator on the chart, for the alert dialog (indicators.ts), and the
      dialog opened on an indicator's first output (alerts.ts; the legend row's alarm button) */
  alertSources?: () => { key: string; output: string; label: string; title: string; base: string; uid: number; pid: string | null; reg: any | null; flowId: string | null; params: Record<string, unknown>;
    /** a coin's futures indicator: its output's unit with these settings (derivHooks.alerts) */ unit?: string;
    /** EXEC-ALERT-LAYOUTS L1: the indicator's id on the chart (kept with its settings) and its title under other settings */
    iid: string; titleOf: (params: Record<string, unknown>) => string;
    /** where it stands in its pane, [k, b]: at k x itself + b; null: not drawn there with these settings (ERRORS M2073) */ height?: readonly [number, number] | null;
    /** a test against the STD band the value is drawn with (`params` holds the band as a Reference line), not against the chosen Reference line */ ownBand?: boolean;
    /** ERRORS M1026: the settings that move with the chart's view alone (a start date on "view"): an alert keeps its own */
    moves?: string[];
    /** UD548: a Flow price line's Deviation bands (their settings; `on` while drawn), null for any other output */
    bands?: { on: boolean; sd: number; bars: number } | null }[];
  /** L1: the ids made for alerts saved with the chart's indicators (an alert was made that names one) */
  keepIds?: () => void;
  /** L1: the alerts (every ticker's) whose conditions read one of these indicators (their iid) on this page's layout */
  alertsOfIndicators?: (iids: string[]) => Promise<{ id: string; ticker: string }[]>;
  /** L1: those alerts deleted with their indicators (the person said yes) */
  deleteAlerts?: (ids: string[]) => void;
  /** L4: the indicator's legend row shown and marked for a moment (false when the chart has no indicator with this id) */
  revealIndicator?: (iid: string) => boolean;
  addAlert?: (instKey?: string) => void;
  alertsOnPane?: (pid: string) => number;          // ERRORS I-03: the alerts reading the lines drawn on a pane
  alertsChanged?: () => void;                       // the alerts list read again (after their drawings went)
  okToRemoveAll?: () => Promise<boolean>;           // ERRORS I2-01: asks before every indicator goes when pane lines have alerts
  saved?: (() => void)[];                 // called after every saved change of the indicators (ERRORS M845)
  settleRight?(): void; rightUsed?(): boolean;   // one unit on the price chart's right axis (ERRORS M1102)
  changedElsewhere?(): boolean;           // another tab changed the shared list since this page wrote it (ERRORS M1101)
}

export interface HistEntry { undo(): void; redo(): void }

export interface FilterOption { id: string; label: string }
export interface FilterApi { root: HTMLElement; close(): void; refresh(): void; sync?: () => void }

export interface Ctx {
  M: MarketData;
  L: typeof LWC;
  SYMBOL: string;
  INSTRUMENTS: Instrument[];
  container: HTMLElement;
  dates: string[];
  ohlc: Bar[];
  volume: VolumePoint[];
  lineData: Point[];
  closes: number[];
  N: number;
  idxByTime: Map<string, number>;
  /* main chart (chart.ts) */
  chart: LWC.IChartApi;
  candle: LWC.ISeriesApi<'Candlestick'>;
  mainLine: LWC.ISeriesApi<'Line'>;
  volumeSeries: LWC.ISeriesApi<'Histogram'>;
  chartStyle: string;
  displayMode: string;
  active: Map<string, ActiveSeries>;
  catalog: CompareSpec[];
  rawSeries: Record<string, Point[]>;
  axisLabel: (v: number) => string;
  /** EXEC-TERMINAL-LOOK 2: the price as the axis writes it (thousands, the instrument's decimals) */
  priceText: (v: number) => string;
  /** EXEC-REFINE-23DEC D13: selects the drawings in a box given in client px (app/drawings.ts) */
  pickDrawings?: (r: { left: number; top: number; right: number; bottom: number }) => void;
  /** EXEC-REFINE-23DEC D26: the colours of candle `i` while a band colours them (app/bandCandles/, the lab build alone) */
  candleLook?: (i: number) => { color: string; borderColor: string; wickColor: string };
  priceDecimals: number;
  formatMode: () => LWC.PriceFormatCustom;
  updateMainDisplay: () => void;
  /** ERRORS M681: the page draws the main series' last-value labels itself (app/liveBar.ts CloseLabel) at the newest
      candle, so the library's own label (the last VISIBLE bar's) and its title tag are off; the titles the tags show */
  pageLabels?: boolean;
  mainTitle?: { candle: string; line: string };
  applyMainLabels?: () => void;
  onDisplayMode: () => void;
  displayHooks: (() => void)[];
  /* panels */
  ws: HTMLElement;
  scheduleStats: () => void;
  showStTip: (x: number, y: number, html: string) => void;
  hideStTip: () => void;
  tipHtml: (s: string) => string;
  volCtl: VolCtl;
  Ind: IndSurface;
  rightTaken?(): boolean;                 // an added asset's price is on the price chart's right axis (app/assets.ts)
  IND_REG: any[];
  /** the compare lines' colours (app/assets.ts), offered beside the indicators' in a colour box */
  assetColors?: () => string[];
  /** the indicators' colours on the chart (app/indicators.ts), offered beside the compare lines' in a colour box */
  indicatorColors?: () => string[];
  Hist: { push(e: HistEntry): void };
  /* flow timeline (flow.ts) */
  flowChart: LWC.IChartApi;
  /** whether the price chart, or the Flow chart, is drawing an axis' new width: its range then is no one's move (app/holdAtAxis.ts) */
  chartHold?: { turning(): boolean }; flowHold?: { turning(): boolean };
  COMBOS: Combo[];
  flowSource: string;
  BOARDS: FilterOption[];
  INVESTORS: FilterOption[];
  allBrokers: () => string[];
  makeFilter: (root: HTMLElement, o: any) => FilterApi;
  lastTipIdx: number;
  tipHooks: ((i: number) => void)[];
  pushRange: (from: LWC.IChartApi, to: LWC.IChartApi) => void;
  syncAxisWidths: () => void;
  /* data that arrives after the first draw (live, EXEC-TERMINAL-UI-1026 U5) */
  flowFirst?: number;                     // the first candle with broker rows, once they are read
  setFlowData: (combos: Combo[], flowFrom: number, more?: boolean, flowTo?: number) => void;
  setBrokerPanelData: (broker: MarketData['broker']) => void;
  refreshFlowIndicators: () => void;
  /** EXEC-INV-AUTO: the view settled (500 ms): the indicators whose broker list follows it (FL52 on Auto) are computed
      again when their `autoKey` changed (indicators.ts) */
  refreshAutoBrokers?: () => void;
  /* EXEC-TERMINAL-FLOW-IND, live: the raw broker rows on the candles (worker.ts flowRowsOf), for the Flow indicators */
  flowRows?: FlowRows;
  /** QA M6: the broker files could not be loaded */
  brokerFailed?: boolean;
  /** QA R2-M3: the right panel says the broker files failed instead of loading for ever */
  redrawFlow?: () => void;
  brokerPanelFailed?: () => void;
  /* EXEC-TERMINAL-PANELS: drag a period on the main chart (rangeSelect.ts) */
  /** the days picked, and the first and the last candle themselves (their keys: an intraday period begins at an hour) */
  selectRangeOnChart: (done: (from: string, to: string, candles: [string, string]) => void, cancelled?: () => void) => void;
  tipAt: (i: number | null) => void;                 // flow.ts: the figures of candle i, under a line another chart of the layout has put there
  crosshairAt: (i: number | null) => void;           // flow.ts: both charts' crosshair on session i
  /* flow.ts: the session under the crosshair, whichever chart or panel leads it (null: none). A crosshair put on a chart
     from code fires no crosshair event (lightweight-charts 5.2.1), so a panel that follows the crosshair listens here, not
     to the chart's own event: it then follows a hover on the chart, the Flow chart, an asset pane and every panel alike */
  onCross: (fn: (i: number | null) => void) => void;
  chartLeads: () => boolean;                         // flow.ts: the pointer is over the price chart (it leads the crosshair, ERRORS M604)
  flowLeads: () => boolean;                          // flow.ts: the pointer is over the Flow chart
  /* EXEC-TERMINAL-FRESH: the last session with broker data (N - 1 when none is missing); later sessions are no data */
  brokerEnd: number;
  /* EXEC-TERMINAL-WM: each candle's last session date (= dates for daily candles); the first view of the timeframe */
  endDates: string[];
  resetRange: () => void;
  /* the main chart's smooth navigation and its first view (app/smoothNav.ts, the user 2026-12-12) */
  nav?: Nav;
  navHome?: () => Range;
  /** EXEC-REFINE-17DEC RF30: the library's attribution logo in pane k's plot (the price pane, or a maximised pane; app/attribution.ts) */
  placeLogo?: (k?: number) => void;
  /* EXEC-TERMINAL-ASSETS, live: the ticker search used to add an asset (search.ts), the drawings of an asset's Flow
     Timeline (drawings.ts), the charts and heights the asset Flow Timelines add below the chart's own (assets.ts) */
  openTickerSearch?: (from: HTMLElement | null, use: { pick?: (r: Instrument) => void; tag?: (ticker: string) => string; label?: string }) => void;
  attachFlowDrawings?: (chart: LWC.IChartApi, series: LWC.ISeriesApi<any>, el: HTMLElement, ticker: string) => { manager: any; detach(): void };
  /** EXEC-DRAW-PANES (live): the drawings of each indicator pane, called by indicators.ts for a pane indicator (`pid` kept
      with it): attach once its series exist, rebind when its series are replaced, show with its pane, forget when the user
      removes it (2A), detach when it goes */
  paneDraw?: { attach(inst: any): void; rebind(inst: any): void; show(inst: any): void; forget(inst: any): void; detach(inst: any): void };
  extraFlowCharts?: () => LWC.IChartApi[];
  extraFlowHeight?: () => number;
  axisWidths?: { left: number; right: number };
  /** the right axis shown or not, as the screen has room (app/axis.ts) */
  fitSides?: () => void;
  /** the left axis at its least room again, for this screen (app/flow.ts) */
  fitLeft?: () => void;
  refitFlow?: () => void;
  /** RF44: the Flow Timeline's cumulative line sets its waiting points once it can be seen (flow.ts drawCum) */
  drawFlowCum?: () => void;
  /* EXEC-TERMINAL-POPOUT (broker.ts): what Broker activity shares with its windows (popout.ts), live */
  brokerShared?: BrokerShared;
  /** EXEC-REFINE-23DEC D3: a Ctrl+clicked broker joins the Broker inventory window's lines, open or closed (app/popout.ts) */
  invWindowAdd?: (b: string) => void;
  /** the brokers highlighted on the chart (the user 2026-12-07: a click on a Broker Inventory row, Ctrl+click adds; Esc
      clears): their lines drawn bold, every other broker line faded, their axis badges alone shown */
  invHL?: Set<string>;
  /** Loaders' daily bars stand where the volume does (UD658): the volume is not drawn while they are */
  volCovered?: boolean;
  /** D28, D29: a part that answers a click on the chart's panes (app/chartClick.ts) */
  onChartClick?: (part: import('./chartClick').ClickPart, first?: boolean) => void;
  setInvHL?: (code: string | null, add?: boolean) => void;
  /** EXEC-IND-PRESETS: the owner's indicator presets (live only; presets.ts) */
  presets?: import('./presets').PresetsSurface | null;
  /* EXEC-IDX-REDIS-PILOT tahap 1 (1.5, app/liveBar.ts): the live prices change candles in place, and the parts that read
     them follow. `repaintTip`: the legend again on its candle (flow.ts). `liveStats`: Statistics' series again from candle
     `from`, and IHSG when `ihsg` (stats.ts). `liveIndicators`: the price indicators again from candle `from`
     (indicators.ts). `liveAsset`: an added asset's line again with its live bars (assets.ts). `tfNote`: the intraday
     chart's note and its first part (chart.ts), beside which the live badge is written. `busyHooks`: what a build in place
     would lose now (an armed drawing tool, drawings.ts): the page waits for it to end before it is built again for a new
     candle. */
  repaintTip?: () => void;
  /** UD249 2B: the session lines of an intraday chart (app/chart.ts): shown or not, and the one way to switch them */
  sessionLines?: { on(): boolean; set(on: boolean): void };
  /** the legend line's own Session lines switch while several charts are shown (app/chart.ts legendSessionSwitch) */
  legendSwitch?: HTMLElement;
  /** the real value behind a live value on its way to it (liveBar.ts, C17); the value itself otherwise */
  liveReal?: (v: number) => number;
  liveStats?: (from: number, ihsg: boolean) => void;
  liveIndicators?: (from: number) => void;
  liveAsset?: (ticker: string) => void;
  tfNote?: { el: HTMLElement; head: string };
  busyHooks?: (() => boolean)[];
  /** D27: the view this chart was left with (app/keptView.ts) */
  keptView?: import('./keptView').KeptView;
  /** EXEC-TERMINAL-ALERTS A6 (live): the alert dialog's ways in and the account's alerts of the ticker (app/alerts.ts) */
  alerts?: import('./alerts').AlertsSurface;
  alertTarget?: () => import('./alertDialog').AlertDrawingTarget | null;   // UD349 A: the one drawing chosen an alert can read
  /** EXEC-ALERT-LAYOUTS L4: the name of a saved layout (null when gone) and opening one (app/layouts.ts; the main page only) */
  layoutNameOf?: (id: string) => Promise<string | null>;
  openLayout?: (id: string) => Promise<void>;
  /** L4: the drawing of a set shown, chosen and marked for a moment, the chart moved to it (app/drawings.ts); false when this
      page does not hold it */
  revealDrawing?: (setId: string, drawingId: string) => boolean;
}

export interface BrokerShared {
  invSel: Set<string>; max: number; colors: string[];   // the brokers drawn in Broker inventory (panel and window)
  /** EXEC-TERMINAL-REFINE R4: a broker's colour, its own whatever its place in the list (data/brokerColors.ts) */
  color(b: string): string;
  /** `line` (EXEC-REFINE-23DEC D3: Ctrl/Cmd + click): also on the price chart's Broker Inventory lines, added when the chart has none */
  pick(b: string, line?: boolean): void;                // highlight a broker and add it to Broker inventory
  changed(): void;                                      // after invSel changed: the panel and the windows redraw
  listen(fn: () => void): void;                         // a window's redraw (also on new broker data)
  ready(): boolean;                                     // the broker data has arrived
  brokers(): string[];                                  // every broker code of the data
  selected(): string | null;
  ensureDefaults(): void;                               // no broker chosen: live, the default list of the view (EXEC-INV-AUTO)
  /** EXEC-INV-AUTO (Q1 = B): the default brokers of the sessions from..to, 4 movers + 3 sellers, on an investor and board
      choice (null: every one), from the broker data and the daily closes (data/invPick.ts) */
  autoPick(from: string, to: string, investors: string[] | null, boards: string[] | null): string[];
  /** EXEC-TERMINAL-INV-UI: whether broker b is on the panel's list because the rule added it (its auto mark) */
  isAuto(b: string): boolean;
  /** UD170: a broker kept from Auto-pick (its A faded), and giving it back */
  isKept?(b: string): boolean;
  unkeep?(b: string): void;
  /** EXEC-TERMINAL-INV-UI: Keep, an added broker becomes one of the user's (one undo step) */
  keep(b: string): void;
}
