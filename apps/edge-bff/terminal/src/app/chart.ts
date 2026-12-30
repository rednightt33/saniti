/* Main price chart, compare series and the toolbar groups (reference lines 1137-1384). */
import type { Ctx } from './context';
import { $, chartNote, hasLogos, labelOf, logoHtml, store } from './context';
import type { Point } from '../data/types';
import { FEED_DECIMALS, priceText, recentDecimals } from '../data/priceFormat';
import { parkHiddenSeries } from '../data/chartTime';
import { dateFormat } from '../data/intlCache';
import { attachSmoothNav, drawToolArmed } from './smoothNav';
import { withRoom as priceRoom } from '../data/priceRoom';
import { attributionLogo } from './attribution';
import { afterView, viewWaits } from './firstView';
import { keptView } from './keptView';
import { holdAtAxis } from './holdAtAxis';
import { chartClicks } from './chartClick';

export function initChart(ctx: Ctx) {
  const { L, container, SYMBOL, ohlc, lineData, volume, dates, active } = ctx;

  const asReturn = (data: Point[]) => {
    const base = data[0].value || 1;
    return data.map(p => ({ time: p.time, value: +((p.value / base - 1) * 100).toFixed(2) }));
  };
  // Axis / crosshair text of the price pane. Set per series (not chart-wide) so indicator panes keep their own units.
  // EXEC-FI-TERMINAL: a bond's yield or price has three decimals (US yields 4.108; bills' quotes 4.050)
  const fi = !!ctx.M.fixedIncome;
  /* EXEC-TERMINAL-LOOK 2 (1A): thousands separators and the decimals the instrument's prices carry (shares 0, an index 2);
     a bond keeps its three */
  /* reviewer 2 (2026-11-06): the IDX index feed carries three decimals (IHSG 4,904.287) while the user's decision reads
     "IHSG 2 desimal (7,123.45)": a share or an index shows at most two, derived below that from its own prices */
  /* ERRORS M682 (UD236 "2A"): from the instrument's recent prices (data/priceFormat.ts recentDecimals), not its whole
     history: adjusted prices of years ago no longer lift a share to two decimals */
  /* UD714 (the user 2026-12-26: "kalau bisa decimal di samakan dengan yang ada di price feed", UNIUSDT 4.38 here and 4.379 on
     TradingView; ERRORS M1165): an instrument of another market takes the decimals its source writes its price with, from its data
     (Market.priceDecimals). Where the source gives none they are read off its prices, without the share's two */
  const PD = ctx.priceDecimals = fi ? 3 : ctx.M.market ? ctx.M.market.priceDecimals ?? recentDecimals(ohlc as any[], FEED_DECIMALS) : recentDecimals(ohlc as any[], 2);
  ctx.priceText = v => priceText(v, PD);
  ctx.axisLabel = v => ctx.displayMode === 'return' ? (v < -0.05 ? '−' : '') + Math.abs(v).toFixed(1) + '%' : ctx.priceText(v);   // agent 5 F8: the minus as the legend's
  // a live candle on its way reads its real price on the axis (app/liveBar.ts liveReal, CHART_INTERACTIONS.md C17)
  ctx.formatMode = () => ({ type:'custom', formatter:(v: number) => ctx.axisLabel(ctx.liveReal ? ctx.liveReal(v) : v), minMove:ctx.displayMode === 'return' ? .01 : 10 ** -PD });

  const chart = ctx.chart = L.createChart(container, {
    autoSize: true,
    layout: {
      background: { type: L.ColorType.Solid, color: '#fff' },
      textColor: '#666666',
      fontFamily: 'Inter,"Segoe UI",sans-serif',
      attributionLogo: false   // the licence's link to tradingview.com is drawn by attributionLogo() below in the price pane (the library puts its own only in the lowest pane and never moves it; EXEC-REFINE-17DEC RF30); the footer row that held it is gone (the user 2026-12-18)
    },
    grid: {
      vertLines: { color:'#f2f2f2', style:L.LineStyle.Solid },
      horzLines: { color:'#f2f2f2', style:L.LineStyle.Solid }
    },
    crosshair: {
      mode: L.CrosshairMode.Normal,
      vertLine: { color:'#a1a1a1', width:1, style:L.LineStyle.Dashed, labelBackgroundColor:'#171717' },
      horzLine: { color:'#a1a1a1', width:1, style:L.LineStyle.Dashed, labelBackgroundColor:'#171717' }
    },
    rightPriceScale: { visible:true, borderColor:'#eaeaea', scaleMargins:{ top:.08, bottom:.22 } },
    leftPriceScale: { visible:true, borderColor:'#eaeaea', scaleMargins:{ top:0, bottom:0 } },   // headroom comes from withRoom() below, so the axis labels fill the whole pane
    timeScale: { borderColor:'#eaeaea', rightOffset:3, barSpacing:7, minBarSpacing:.4, timeVisible:false, secondsVisible:false },
    handleScroll: { mouseWheel:true, pressedMouseMove:true, horzTouchDrag:true, vertTouchDrag:false },
    handleScale: { axisPressedMouseMove:{ time:true, price:true }, axisDoubleClickReset:{ time:true, price:true }, mouseWheel:true, pinch:true },
    kineticScroll: { mouse:true, touch:true },
    localization: { locale:'en-US' }
  } as any);
  parkHiddenSeries(chart);                                   // ERRORS M423: a hidden indicator leaves no price on an empty axis
  /* EXEC-REFINE-17DEC RF30 (UD486): the library's attribution logo at the price pane's bottom left, in place of the page's
     footer (app/attribution.ts: why the page places it); indicators.ts places it again after every layout of the panes */
  const logo = attributionLogo(chart);
  ctx.placeLogo = k => logo.place(k);
  logo.place(0);

  /* Auto-fit with headroom: widen the series' own range instead of using scale margins, so the price axis draws labels over
     the full pane height, like the right axis. EXEC-REFINE-17DEC RF48 (UD512 A): the visible candles fill 70 % of the pane
     (data/priceRoom.ts, the one home of this fit); in Price the axis stops at 0 */
  const withRoom = priceRoom(() => ctx.displayMode === 'return' ? null : 0);
  const NAME = labelOf(SYMBOL);                             // what a person reads for the chart's instrument (an asset: its own symbol)
  ctx.mainTitle = { candle:NAME, line:NAME };
  ctx.pageLabels = ctx.M.mode === 'live' && !!ctx.M.live;   // ERRORS M681: the page draws the main labels (see below)
  const candle = ctx.candle = chart.addSeries(L.CandlestickSeries, {
    title:ctx.pageLabels ? '' : NAME,
    lastValueVisible:!ctx.pageLabels,
    priceScaleId:'left',
    autoscaleInfoProvider:withRoom,
    priceLineVisible:false,
    upColor:'#089981',
    downColor:'#f23645',
    borderUpColor:'#089981',
    borderDownColor:'#f23645',
    wickUpColor:'#089981',
    wickDownColor:'#f23645',
    priceLineColor:'#089981'
  });
  const mainLine = ctx.mainLine = chart.addSeries(L.LineSeries, {
    title:ctx.pageLabels ? '' : NAME,
    lastValueVisible:!ctx.pageLabels,
    priceScaleId:'left',
    autoscaleInfoProvider:withRoom,
    priceLineVisible:false,
    color:'#089981',
    lineWidth:2,
    visible:false,
    priceLineColor:'#089981'
  });
  const volumeSeries = ctx.volumeSeries = chart.addSeries(L.HistogramSeries, {
    priceScaleId:'volume',
    priceFormat:{ type:'volume' },
    priceLineVisible:false,
    lastValueVisible:false
  });
  /* ERRORS M681: the library's last-value label shows the last VISIBLE bar (lightweight-charts SeriesPriceAxisView reads
     lastValueData(false)), so with the live countdown at the newest candle the two parted when the chart was dragged
     back, and could differ in colour. With the live candles on (M.live, app/liveBar.ts) the page draws the label and the
     title tag itself at the newest candle (decided above, at the series' creation); otherwise the library's stay.
     applyMainLabels: for a later change of who draws them. */
  ctx.applyMainLabels = () => { const own = !!ctx.pageLabels;
    candle.applyOptions({ lastValueVisible:!own, title:own ? '' : ctx.mainTitle!.candle });
    mainLine.applyOptions({ lastValueVisible:!own, title:own ? '' : ctx.mainTitle!.line }) };
  candle.setData(ohlc);
  mainLine.setData(lineData);
  volumeSeries.setData(volume);
  chart.priceScale('volume').applyOptions({ scaleMargins:{ top:.82, bottom:0 }, borderVisible:false });

  ctx.chartStyle = 'candle';
  ctx.displayMode = 'price';

  function dataFor(id: string) {
    return ctx.displayMode === 'return' ? asReturn(ctx.rawSeries[id]) : ctx.rawSeries[id];
  }

  ctx.onDisplayMode = () => {};
  ctx.displayHooks = [];                                   // extra listeners (indicators) for price / return switches
  function updateMainDisplay() {
    const useReturn = ctx.displayMode === 'return';
    const mainReturn = asReturn(lineData);
    if (useReturn) {
      candle.applyOptions({ visible:false });
      ctx.mainTitle!.line = NAME + ' return';
      mainLine.applyOptions({
        visible:true,
        title:ctx.pageLabels ? '' : ctx.mainTitle!.line,
        priceScaleId:'left',
        priceFormat:ctx.formatMode()
      });
      mainLine.setData(mainReturn);
    } else {
      mainLine.setData(lineData);
      ctx.mainTitle!.line = NAME;
      mainLine.applyOptions({
        visible:ctx.chartStyle === 'line',
        title:ctx.pageLabels ? '' : ctx.mainTitle!.line,
        priceScaleId:'left',
        priceFormat:ctx.formatMode()
      });
      candle.applyOptions({ visible:ctx.chartStyle === 'candle' });
    }
    ctx.onDisplayMode();
    ctx.displayHooks.forEach(fn => fn());
  }
  ctx.updateMainDisplay = updateMainDisplay;

  function refreshSeries(id: string) {
    const item = active.get(id);
    if (!item) return;
    item.series.setData(dataFor(id));
    item.series.applyOptions({
      title:item.symbol + (ctx.displayMode === 'return' ? ' return' : ''),
      priceFormat:ctx.formatMode()
    });
  }

  function addSeries(id: string) {
    if (!id || active.has(id)) return;
    const spec = ctx.catalog.find(item => item.id === id);
    if (!spec) return;
    if (!ctx.rawSeries[id]) {                                // live: a compare series is downloaded the first time it is added
      ctx.M.loadCompare(id).then(data => { if (data.length) { ctx.rawSeries[id] = data; addSeries(id) } }).catch(() => {});
      return;
    }
    const series = chart.addSeries(L.LineSeries, {
      title:spec.symbol + (ctx.displayMode === 'return' ? ' return' : ''),
      priceScaleId:'right',
      color:spec.color,
      lineWidth:2,
      priceFormat:ctx.formatMode(),
      priceLineVisible:false,
      lastValueVisible:true
    });
    active.set(id, { ...spec, series, visible:true });
    refreshSeries(id);
    chart.priceScale('right').applyOptions({ visible:true, autoScale:true });
    renderSeriesUi();
  }

  function removeSeries(id: string) {
    const item = active.get(id);
    if (!item || active.size <= 1) return;
    try { chart.removeSeries(item.series); } catch(e) { item.series.applyOptions({ visible:false }); }
    active.delete(id);
    renderSeriesUi();
  }

  function toggleSeries(id: string) {
    const item = active.get(id);
    if (!item) return;
    item.visible = !item.visible;
    item.series.applyOptions({ visible:item.visible });
    renderSeriesUi();
  }

  function remainingCatalog() {
    const query = ($('seriesSearch').value || '').trim().toLowerCase();
    return ctx.catalog.filter(item => {
      if (active.has(item.id) || item.symbol === SYMBOL) return false;
      if (!query) return true;
      return item.symbol.toLowerCase().includes(query) || item.name.toLowerCase().includes(query);
    });
  }

  function renderAddChoices() {
    const remaining = remainingCatalog();
    const select = $('addSeriesSelect');
    select.innerHTML = remaining.map(item => '<option value="' + item.id + '">' + item.symbol + ' · ' + item.name + '</option>').join('');
    select.disabled = remaining.length === 0;
    $('addSeriesButton').disabled = remaining.length === 0;
    $('catalogGrid').innerHTML = remaining.slice(0, 6).map(item =>
      '<button type="button" data-quick-add="' + item.id + '" style="--series-color:' + item.color + '">' +
      '<strong><span class="series-dot"></span>' + (hasLogos() ? logoHtml(item.symbol, 'tk-sm') : '') + item.symbol + '</strong><small>' + item.name + '</small></button>'
    ).join('');
  }

  function renderSeriesUi() {
    const tabs = $('seriesTabs');
    tabs.innerHTML = Array.from(active.values()).map(item =>
      '<button class="series-chip ' + (item.visible ? '' : 'off') + '" data-toggle-series="' + item.id + '" style="--series-color:' + item.color + '">' +
      '<span class="series-dot"></span>' + (hasLogos() ? logoHtml(item.symbol, 'tk-sm') : '') + '<span class="series-symbol">' + item.symbol + '</span>' +
      '<span class="chip-x" data-remove-series="' + item.id + '">×</span></button>'
    ).join('');
    $('seriesCount').textContent = active.size + ' active';
    renderAddChoices();
  }

  function activate(group: HTMLElement, button: HTMLElement) {
    group.querySelectorAll('button').forEach(btn => btn.classList.remove('active'));
    button.classList.add('active');
  }

  $('toggleAddPanel').addEventListener('click', () => {
    $('addPanel').classList.toggle('open');
    $('seriesSearch').focus();
  });
  $('closePanel').addEventListener('click', () => {
    $('addPanel').classList.remove('open');
  });
  $('seriesSearch').addEventListener('input', renderAddChoices);
  $('addSeriesButton').addEventListener('click', () => {
    addSeries($('addSeriesSelect').value);
  });
  $('catalogGrid').addEventListener('click', (event: any) => {
    const button = event.target.closest('[data-quick-add]');
    if (button) addSeries(button.dataset.quickAdd);
  });
  $('seriesTabs').addEventListener('click', (event: any) => {
    const remove = event.target.closest('[data-remove-series]');
    if (remove) {
      event.stopPropagation();
      removeSeries(remove.dataset.removeSeries);
      return;
    }
    const toggle = event.target.closest('[data-toggle-series]');
    if (toggle) toggleSeries(toggle.dataset.toggleSeries);
  });
  $('styleGroup').addEventListener('click', (event: any) => {
    const button = event.target.closest('button');
    if (!button) return;
    activate(event.currentTarget, button);
    event.currentTarget.querySelectorAll('button').forEach((b: HTMLElement) => b.setAttribute('aria-pressed', String(b===button)));
    ctx.chartStyle = button.dataset.style;
    if(ctx.M.mode === 'live') store.set('ml.chart.style', ctx.chartStyle);     // EXEC-TERMINAL-LAYOUTS: kept, and part of a layout
    updateMainDisplay();
  });
  $('modeGroup').addEventListener('click', (event: any) => {
    const button = event.target.closest('button');
    if (!button) return;
    activate(event.currentTarget, button);
    ctx.displayMode = button.dataset.mode;
    if(ctx.M.mode === 'live') store.set('ml.chart.mode', ctx.displayMode);     // EXEC-TERMINAL-LAYOUTS
    updateMainDisplay();
    active.forEach((_, id) => refreshSeries(id));
    chart.priceScale('left').applyOptions({ autoScale:true });
    chart.priceScale('right').applyOptions({ autoScale:true });
    renderSeriesUi();
  });
  $('timeframeGroup').addEventListener('click', (event: any) => {
    const button = event.target.closest('button');
    if (!button) return;
    activate(event.currentTarget, button);
    const map: Record<string, number> = { '5M':170, '15M':252, '1H':430, '4H':560, D:252, W:756, M:1280 };
    const bars = map[button.dataset.timeframe] || 252;
    const r = { from:Math.max(0, dates.length - bars), to:dates.length + 3 };
    if (ctx.nav) ctx.nav.goTo(r); else chart.timeScale().setVisibleLogicalRange(r);
  });


  updateMainDisplay();
  // EXEC-TERMINAL-WM: about a year of daily candles, two years of weekly, ten years of monthly; EXEC-INTRADAY-FEATURES C3:
  // the reference's bar counts of its intraday buttons (5M 170, 15M 252, 1H 430, 4H 560), and its time on the axis
  const firstBars = ({ D:252, W:104, M:120, '5M':170, '15M':252, '1H':430, '4H':560 } as Record<string, number>)[(ctx.M.tf || 'D').toUpperCase()] || 252;
  if (ctx.M.intraday) chart.applyOptions({ timeScale:{ timeVisible:true, secondsVisible:false } });
  if (ctx.M.intraday) intradayMarks(ctx, chart, [candle, mainLine], dates, container);
  const home = () => ({ from:Math.max(0, dates.length - firstBars), to:dates.length + 3 });
  const ts = chart.timeScale();
  /* D27 (UD609 A, ERRORS M1094): the chart opens as it was left, per layout, chart, ticker and timeframe (app/keptView.ts) */
  const keep = ctx.keptView = keptView(ctx, chart, home), start = keep.start;
  ts.setVisibleLogicalRange(start());
  /* ERRORS M1080: what stands beside the chart (the drawing tools, the icon rail, a side panel, the price axis' labels, a
     maximised chart) takes its place after this line, and a chart whose box changes keeps its candles' width and so another
     number of them (252 days asked; 225 shown, or 450 on a chart maximised over open panels). While the page is being built the
     opening range is therefore set again at every new width, as long as it still is the opening range. The library applies a
     range at its next drawing, so what it became (the candles' width, the distance to the right edge) is read when it says so;
     a view something else chose (the alert the page was opened for, a rebuild in place) differs in one of them */
  let opened: { spacing: number; end: number } | null = null;
  const isStart = () => { const r = ts.getVisibleLogicalRange(), h = start(); return !!r && Math.abs(r.from - h.from) < .01 && Math.abs(r.to - h.to) < .01 };
  const startDrawn = () => { if (isStart()) opened = { spacing:ts.options().barSpacing, end:ts.scrollPosition() } };
  const newWidth = () => {
    if (!opened || Math.abs(ts.options().barSpacing - opened.spacing) > 1e-6 || Math.abs(ts.scrollPosition() - opened.end) > 1e-6) return;
    opened = null; ts.setVisibleLogicalRange(start());
  };
  ts.subscribeVisibleLogicalRangeChange(startDrawn); ts.subscribeSizeChange(newWidth);
  const built = () => { try { ts.unsubscribeVisibleLogicalRangeChange(startDrawn); ts.unsubscribeSizeChange(newWidth); keep.opened(opened); ctx.chartHold = holdAtAxis(chart, container);
    if (ctx.flowChart) ctx.flowHold = holdAtAxis(ctx.flowChart, ctx.flowChart.chartElement().parentElement as HTMLElement) } catch (_) { /* the chart is gone: a newer build took its place */ } };
  if (viewWaits()) afterView(built); else setTimeout(built, 600);               // built again in place (another timeframe): its last measures are taken 200 ms after the build (flow.ts settle, refit)
  /* the user 2026-12-12 (smooth navigation guide, app/smoothNav.ts): the mouse moves the view frame by frame: a drag glides
     on after a throw, the wheel zooms at the pointer, Shift + wheel (EXEC-TERMINAL-SHIFTWHEEL) and a sideways scroll move
     the dates, Ctrl + drag zooms to a box, the price axes glide; the Flow charts follow the chart as before */
  ctx.navHome = home;
  ctx.nav = attachSmoothNav(chart, container, { bars:() => dates.length, home, blocked:drawToolArmed, pickBox:r => ctx.pickDrawings?.(r) });
  ctx.onChartClick = chartClicks(ctx);
  ctx.resetRange = () => ctx.nav ? ctx.nav.goTo(home()) : chart.timeScale().setVisibleLogicalRange(home());
}

/* EXEC-UI-AUDIT-FIX F8 (user 2026-11-01; plan EXEC-INTRADAY-FEATURES C3, "garis tipis di awal setiap sesi" and "Catatan di
   chart"): on an intraday chart a thin line at the open of every session (the candle whose key starts a new date: the
   candles are packed without the lunch break and the night, so this is where a day begins), and a note with the
   timeframe's history start and its last bar (the candle keys are the exchange's clock, WIB). */
const SESSION_GAP_PX = 24;
const sessionStarts = (keys: string[]) => keys.map((k, i) => i > 0 && k.slice(0, 10) !== keys[i - 1].slice(0, 10) ? i : -1).filter(i => i >= 0);
export { sessionStarts };
/* EXEC-TERMINAL-SESSION-TOGGLE (user 2026-11-24: "ketika lets say awal timeline Daily --> select ke 15 menit, maka akan
   muncul pills di kotak merah sebelah kanan atas nomor 1 yang fungsinya adalah toggle on dan off garis"; UD48 the lines at
   the start of each session, UD49 on by default and kept with the layout): a pill before Search markets, on an intraday
   chart only; it shows or hides the lines at once (no reload). '0' in ml.session.lines hides them. */
const SESSION_KEY = 'ml.session.lines';
const sessionLinesOn = () => store.get(SESSION_KEY) !== '0';
const SESSION_ICON = '<svg class="pt-ico" viewBox="0 0 16 16" width="14" height="14" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" aria-hidden="true">'
  + '<path d="M8 1.5v13" stroke-dasharray="2 2"/><path d="M3.5 5v6M12.5 4v7"/></svg>';
/* UD249 2B, changed by UD251 (the user 2026-12-14: the toolbar's switch "sudah tidak perlu ada lagi di atas", the legend's
   "dipindah ... di sebelah tanggal 2026 agar tidak geser kiri dan ke kanan akibat perubahan percentage"; "Opsi A — saklar
   tidak ditampilkan di 4H"): the Session lines switch is in each chart's legend line only, right after the date, with one
   chart or several; on 5M, 15M and 1H only (4H draws its lines only zoomed in, so a switch there seemed broken; D, W and M
   have none) */
export function legendSessionSwitch(ctx: Ctx): HTMLElement | null {
  const sl = ctx.sessionLines; if (!sl || String(ctx.M.tf || '').toUpperCase() === '4H') return null;
  let el = ctx.legendSwitch;
  if (!el) {
    el = document.createElement('label'); el.className = 'lg-ses'; el.title = 'Session lines: the line at the start of each trading day';
    el.innerHTML = SESSION_ICON + '<span class="toggle t02"><input type="checkbox" id="tglSession" role="switch" aria-label="Session lines"><span class="track"></span><span class="thumb"></span></span>';
    const box = el.querySelector('input') as HTMLInputElement;
    box.addEventListener('change', () => sl.set(box.checked));
    el.addEventListener('pointerdown', e => e.stopPropagation());
    ctx.legendSwitch = el;
  }
  const box = el.querySelector('input') as HTMLInputElement; if (box.checked !== sl.on()) box.checked = sl.on();
  return el;
}
function intradayMarks(ctx: Ctx, chart: any, series: any[], keys: string[], container: HTMLElement) {
  const starts = sessionStarts(keys);
  let linesOn = sessionLinesOn();
  const lines: SessionLines[] = [];
  class SessionLines {
    chart: any = null; req: any = null;
    view = { zOrder:() => 'bottom', renderer:() => ({ draw:() => {}, drawBackground:(t: any) => this.paint(t) }) };
    attached(p: any) { this.chart = p.chart; this.req = p.requestUpdate }
    detached() { this.chart = null }
    updateAllViews() {}
    paneViews() { return [this.view] }
    paint(target: any) {
      if (!this.chart || !linesOn) return;
      const ts = this.chart.timeScale(), r = ts.getVisibleLogicalRange(); if (!r) return;
      const spacing = ts.options().barSpacing, half = spacing / 2;
      const shown = starts.filter(i => i >= r.from - 1 && i <= r.to + 1);
      // lines closer than SESSION_GAP_PX on screen (1H and 4H zoomed out: a line every 2-5 candles) would hide the candles;
      // they come back when the chart is zoomed in
      if (shown.length > 1 && (shown[shown.length - 1] - shown[0]) / (shown.length - 1) * spacing < SESSION_GAP_PX) return;
      target.useBitmapCoordinateSpace(({ context:c, bitmapSize, horizontalPixelRatio:hx }: any) => {
        c.fillStyle = 'rgba(100,116,139,.22)';
        const w = Math.max(1, Math.round(hx));
        for (const i of shown) {
          const x = ts.logicalToCoordinate(i as any); if (x === null) continue;
          c.fillRect(Math.round((x - half) * hx), 0, w, bitmapSize.height);
        }
      });
    }
  }
  series.forEach(s => { const l = new SessionLines(); lines.push(l); s.attachPrimitive(l) });
  /* the legend's switch (UD251) calls this */
  const set = (on: boolean) => {
    if (on) store.remove(SESSION_KEY); else store.set(SESSION_KEY, '0');
    linesOn = on; lines.forEach(l => l.req?.());
    const lg = ctx.legendSwitch?.querySelector('input') as HTMLInputElement | null | undefined; if (lg && lg.checked !== on) lg.checked = on;
  };
  ctx.sessionLines = { on:() => linesOn, set };
  if (!keys.length) return;
  const day = (k: string) => dateFormat('en-GB', { day:'2-digit', month:'short', year:'numeric', timeZone:'UTC' }).format(new Date(k.slice(0, 10) + 'T00:00:00Z')).replace('Sept', 'Sep');
  const tf = String(ctx.M.tf || '').toUpperCase(), last = keys[keys.length - 1];
  const note = chartNote(container);                          // ERRORS M829: a line of the chart's note stack
  // the clock of the candle keys: the exchange's (WIB), or the instrument's own market's (EXEC-CRYPTO-PAGES T2: UTC for a coin)
  /* a market that never closes: the last minute its newest candle holds, not the minute it opened ("through 20:00" of a 4-hour candle left four hours out, audit-4 F4) */
  const span = ctx.M.market?.daysPerWeek === 7 ? ({ '5M':5, '15M':15, '30M':30, '1H':60, '4H':240 } as Record<string, number>)[tf] ?? 1 : 1;
  const end = new Date(Date.parse(`${last.slice(0, 10)}T${last.slice(11, 16)}:00Z`) + (span - 1) * 6e4).toISOString();
  note.textContent = `${tf} history from ${day(keys[0])} · Data through ${day(end)} ${end.slice(11, 16)} ${ctx.M.market?.timezone ?? 'WIB'}`;
  note.title = ctx.M.market ? 'Intraday bars are updated once a day' : 'Intraday bars are updated once a day, after the market closes';
  ctx.tfNote = { el:note, head:`${tf} history from ${day(keys[0])}` };   // EXEC-IDX-REDIS-PILOT: the live badge follows the head
}
