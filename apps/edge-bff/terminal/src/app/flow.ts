/* FLOW TIMELINE — broksum-shaped data layer (reference lines 2127-2470 and 2585-2604).
   Schema (one entry per broker × investor type × market board):
     { broker, investor:'Foreign'|'Domestic', board:'Regular'|'Nego'|'Cash', net: Float64Array(N) }
   Fixture: the reference's synthetic series. Live: the published broker files (bv − sv per session); sessions before
   the first broker date have no rows and count as 0, as in the reference's setBroksumRows. */
import { floatAt as placeFloat } from '../ui/floatPlace';
import { visitor } from '../../../shared/visitor';
import { GROUPS, TYPE_INVESTORS, entryLabel, listProblem, parseList } from '../../../shared/broker-entries';
import { typedPicker, typedSummary } from './brokerTypePicker';
import { inputsOf } from '../data/inputs';
import { UNIT } from '../data/timeframe';
import { anchorTimeScale } from '../data/chartTime';
import type { Ctx, FilterApi } from './context';
import { $, axisRupiah, cls, keyOf, nfCompact, rupiah, spin, store } from './context';
import { dateFormat } from '../data/intlCache';
import { PIN_KEY, startsFolded } from '../data/flowFold';
import { AXIS_LEAST, onPhone } from './phoneMode';
import { changeText, roomiest, widestPriceText } from '../data/priceFormat';
import { legendSessionSwitch } from './chart';
import { lifeId } from './life';
import { beforeView, drawOnce, nextFrame, restTimers, sayWhenLate } from './firstView';
/** the legend line's candle change (UD249 1A): " +15 (+0.53%)" after its other figures, none on the first candle */
const candleChange = (ohlc: { close: number }[], i: number, decimals: number) => {
  const c = i > 0 && i < ohlc.length ? changeText(ohlc[i - 1]?.close, ohlc[i]?.close, decimals) : null;
  return c ? ` &nbsp; <b class="lg-chg ${c.tone}">${c.text}</b>` : '';
};
import { followerEcho, pointerLead } from './crosshairLead';
import { attachSmoothNav, drawToolArmed } from './smoothNav';

/** EXEC-TERMINAL-CUM: where the Flow's cumulative line starts, live: 'view' = the first visible candle (Stockbit's F
    Flow), 'history' = the first session of the data (the line before 2026-10-27). */
export const FLOW_CUMULATIVE_FROM: 'view' | 'history' = 'view';
/** RF44 (ERRORS M1006, PAGE_PERFORMANCE.md rule 3): how long the view stays still before what follows it is made again (the
    cumulative line's start, the totals): every Flow Timeline, the chart's and the added assets' (assets.ts) */
export const VIEW_REST_MS = 120;

/** the running sum of `net` from session `start` (0 before it, so the first value is that session's net); NaN before
    `start` (EXEC-TERMINAL-CUM). EXEC-INTRADAY-FEATURES C4: with `dayOf` (an intraday chart, every candle of a day showing
    that day's net) a day is added once, on the first candle that shows it. */
export function cumulativeFrom(net: ArrayLike<number>, start: number, dayOf?: Int32Array): Float64Array<ArrayBuffer> {
  const out = new Float64Array(net.length).fill(NaN);
  let run = 0;
  const s0 = Math.max(0, start);
  for(let i = s0; i < net.length; i++){ if(!dayOf || i === s0 || dayOf[i] !== dayOf[i - 1]) run += net[i]; out[i] = run }
  return out;
}

/** the candles of [a, b] that count in a sum over the range: all of them, or (intraday, `dayOf`) the first candle in the
    range of each day */
export function countedCandles(a: number, b: number, dayOf?: Int32Array): number[] {
  const out: number[] = [];
  for(let i = a; i <= b; i++) if(!dayOf || i === a || dayOf[i] !== dayOf[i - 1]) out.push(i);
  return out;
}

/** a rolling (`length` days) or cumulative (`length` null) sum of a broker net on the candles. Intraday (`dayOf`, ERRORS
    M325, audit 2026-11-01): every candle of a day carries that day's net, so the sum runs over the days the candles show,
    each day once (added on the first candle that shows it), and a candle gets the sum as of the day it shows; a candle
    showing no day gets null. D/W/M: one candle is one period, so the sum runs over candles. */
export function sumOverDays(net: ArrayLike<number>, length: number | null, dayOf?: Int32Array): (number | null)[] {
  const out: (number | null)[] = new Array(net.length).fill(null), days: number[] = [];
  let sum = 0;
  for(let i = 0; i < net.length; i++){
    if(dayOf && dayOf[i] < 0) continue;
    if(dayOf && i > 0 && dayOf[i] === dayOf[i - 1]){ if(length === null || days.length >= length) out[i] = sum; continue }
    days.push(net[i]); sum += net[i];
    if(length !== null && days.length > length) sum -= days[days.length - 1 - length];
    if(length === null || days.length >= length) out[i] = sum;
  }
  return out;
}

/* EXEC-REFINE-17DEC RF21 (the user 2026-12-17 on a 14" screen: "Contoh lain adalah FLOW timeline"; UI_TABLES_LAYOUT.md L9,
   KNOWN SLOP KS-36): a Flow Timeline head (the chart's and each added asset's) is one line where its title, figures,
   filters and chevron fit, else two designed lines: the title, the figures and the chevron on the first, the filters as
   one line under the title from the left. It wrapped wherever the browser broke it: the filters alone on a line pushed to
   the right (1152-1376 px), or the chevron alone at the left of a second line (1408-1472 px). Decided by measuring the
   one-line need (fh-one) at every size and whenever its words change (a figure, a filter's value, a note shown or gone):
   one line only with 16 px to spare, so a figure that grows by a digit while the chart is zoomed does not flip it (the need
   is the head's max-content width, ERRORS M946). Where
   the first line of two does not fit either (a phone, a narrow tablet), three: the title and the chevron, the figures,
   the filters, each from the left (before: the chevron alone under the filters pushed to the right) */
export const FH_SPARE = 16;
export function fitFlowHead(head: HTMLElement | null) {
  if (!head || (head as any)._fit) return; (head as any)._fit = true;
  let queued = false;
  const run = () => { queued = false;
    if (!head.isConnected || !head.offsetWidth) return;
    const was = head.classList.contains('fh-two') ? 2 : head.classList.contains('fh-three') ? 3 : 1;
    head.classList.remove('fh-two', 'fh-three');
    // ERRORS M946 (the user's 27" picture 2026-12-18: the folded timeline on three lines with the screen's width to spare):
    // the one-line need is the head's own max-content width (fh-measure: no wrap, no stretch), padding, gaps and every
    // fixed margin in, an auto margin out. The sum of the parts' widths plus their computed margins it replaced read an
    // auto margin as the free space it takes (the folded chevron's margin-left:auto), so a folded head never fit one line.
    head.classList.add('fh-one', 'fh-measure');
    const needAll = head.getBoundingClientRect().width;
    head.classList.add('fh-nofilters');                      // the first line of two: all but the filters
    const need1 = head.getBoundingClientRect().width;
    head.classList.remove('fh-one', 'fh-measure', 'fh-nofilters');
    const room = head.clientWidth, n = needAll + FH_SPARE <= room ? 1 : need1 + FH_SPARE <= room ? 2 : 3;
    if (n > 1) head.classList.add(n === 2 ? 'fh-two' : 'fh-three');
    if (n !== was) head.dispatchEvent(new Event('fh-change'));
  };
  const later = () => { if (!queued) { queued = true; requestAnimationFrame(run) } };
  new ResizeObserver(later).observe(head);
  new MutationObserver(rs => { if (rs.some(r => r.target !== head)) later() }).observe(head, { childList:true, subtree:true, characterData:true, attributes:true, attributeFilter:['hidden', 'class', 'style'] });
  run();
}

/* EXEC-CRYPTO-PAGES T2: the room the left price axis needs for the instrument's widest price: the drawing toolbar that lies over
   its left (TOOLBAR px), the library's own space around a label (AXIS_PAD) and the label, measured in the chart's font */
const TOOLBAR = 41, AXIS_PAD = 18;
function priceAxisRoom(chart: any, bars: { high?: number; low?: number; close?: number }[], decimals: number): number {
  const text = widestPriceText(bars, decimals), o = chart.options().layout, c = document.createElement('canvas').getContext('2d');
  if (!text || !c) return 0;
  c.font = `${o.fontSize}px ${o.fontFamily}`;
  return Math.ceil((onPhone() ? 0 : TOOLBAR) + AXIS_PAD + c.measureText(roomiest(text, d => c.measureText(d).width)).width);
}
export function initFlow(ctx: Ctx) {
  const { L, chart, ohlc, volume, dates, N, idxByTime, closes } = ctx;
  const BOARDS = ctx.BOARDS = [{id:'Regular',label:'Regular'},{id:'Nego',label:'Nego'},{id:'Cash',label:'Cash (Tunai)'}];
  const INVESTORS = ctx.INVESTORS = [{id:'Foreign',label:'Foreign'},{id:'Domestic',label:'Domestic'}];
  const normBoard = (s: string) => /nego/i.test(s) ? 'Nego' : /cash|tunai/i.test(s) ? 'Cash' : 'Regular';
  const normInvestor = (s: string) => /foreign|asing/i.test(s) ? 'Foreign' : 'Domestic';

  ctx.COMBOS = ctx.M.combos;
  /* UD166: the brokers' names and classes for the code lists (a list opened before they arrive shows codes only) */
  let brokerInfo: Record<string, { name: string; cls: string | null }> = {};
  ctx.M.brokerInfo?.then((v: typeof brokerInfo) => { brokerInfo = v || {} }, () => {});
  const CLS_KEY: Record<string, string> = { 'Institutional-heavy':'inst', 'Retail-heavy':'ret', 'Mixed':'mixed', 'Niche':'niche' };
  const escT = (s: string) => s.replace(/[&<>"]/g, c => ({ '&':'&amp;', '<':'&lt;', '>':'&gt;', '"':'&quot;' }[c] as string));
  ctx.flowSource = ctx.M.flowSource;

  /* ---- filter state ---- */
  const allBrokers = ctx.allBrokers = () => [...new Set(ctx.COMBOS.map(c=>c.broker))].sort();
  const flt = { brokers:new Set(allBrokers()), boards:new Set(BOARDS.map(b=>b.id)), investors:new Set(['Foreign']) };
  /* EXEC-FL-UPDATE F4 (the user 2026-12-15: "in addition to existing settings, kita bisa tambahkan another button, yang
     kalau di pop akan keluar box A"; the mockup's "By type"): brokers each with their own investor type, or groups
     (shared/broker-entries.ts entries). While it holds anything it decides the brokers and the investor types, the Board filter
     still applies; empty, the Broker and Investor filters apply as before. Kept with the filters (a layout's part). */
  let byType: string[] = [];
  /* EXEC-TERMINAL-LAYOUTS (user 2026-11-06): the Flow Timeline's filters are kept (they are part of a layout). Boards and
     investors as chosen; brokers as a list only when not every broker is chosen, applied to the ticker's own brokers once
     they arrive (a list with none of them means every broker) */
  const FKEY = 'ml.flow.filters', live = ctx.M.mode === 'live';
  let keptBrokers: string[] | null = null;
  if(live) try {
    const k = JSON.parse(store.get(FKEY) || 'null');
    const pick = (a: any, ids: string[]) => Array.isArray(a) ? ids.filter(id => a.includes(id)) : [];
    const kb = k && pick(k.boards, BOARDS.map(b=>b.id)), ki = k && pick(k.investors, INVESTORS.map(b=>b.id));
    if(kb && kb.length) { flt.boards.clear(); kb.forEach(b => flt.boards.add(b)) }
    if(ki && ki.length) { flt.investors.clear(); ki.forEach(b => flt.investors.add(b)) }
    if(k && Array.isArray(k.brokers) && k.brokers.length) keptBrokers = k.brokers.map(String);
    if(k && Array.isArray(k.by_type) && !listProblem(k.by_type)) byType = k.by_type.map(String);
  } catch(e) { /* a broken entry: the defaults */ }
  /* QA round 3 (agent 4 L3): the kept list is applied on every broker file until the whole history is in (a broker of
     earlier years only is then found too), and only a choice the user makes is written back. A broker the ticker does not
     have stays in the kept list (it is the choice for the tickers that have it); a list the user turns into "all" is
     written as all */
  let brokerTouched = false;
  const keepFilters = () => { if(!live) return;
    const all = flt.brokers.size === allBrokers().length, have = new Set(allBrokers());
    const others = (keptBrokers || []).filter(b => !have.has(b));          // kept for the tickers that have them
    const brokers = all ? (brokerTouched || !keptBrokers ? null : keptBrokers) : [...new Set([...flt.brokers, ...(brokerTouched ? [] : others)])].sort();
    store.set(FKEY, JSON.stringify({ boards:[...flt.boards], investors:[...flt.investors], brokers, ...(byType.length ? { by_type:byType } : {}) })) };
  const isDefault = () => flt.brokers.size===allBrokers().length && flt.boards.size===BOARDS.length
    && flt.investors.size===1 && flt.investors.has('Foreign') && !byType.length;

  /* ---- flow chart ---- */
  const flowChart = ctx.flowChart = L.createChart($('flowChart'), {
    autoSize:true,
    layout:{ background:{type:L.ColorType.Solid,color:'#fff'}, textColor:'#666666', fontFamily:'Inter,"Segoe UI",sans-serif', attributionLogo:false },
    grid:{ vertLines:{color:'#f2f2f2',style:L.LineStyle.Solid}, horzLines:{color:'#f2f2f2',style:L.LineStyle.Solid} },
    crosshair:{ mode:L.CrosshairMode.Normal,
      vertLine:{color:'#a1a1a1',width:1,style:L.LineStyle.Dashed,labelBackgroundColor:'#171717'},
      horzLine:{color:'#a1a1a1',width:1,style:L.LineStyle.Dashed,labelVisible:false} },
    rightPriceScale:{ visible:true, borderColor:'#eaeaea', ticksVisible:false, scaleMargins:{top:.08,bottom:.08} },
    leftPriceScale:{ visible:true, borderColor:'#eaeaea', ticksVisible:false, scaleMargins:{top:.08,bottom:.08} },
    timeScale:{ borderColor:'#eaeaea', rightOffset:3, barSpacing:7, minBarSpacing:.4, timeVisible:false, secondsVisible:false },
    handleScroll:{ mouseWheel:true, pressedMouseMove:true, horzTouchDrag:true, vertTouchDrag:false },
    handleScale:{ axisPressedMouseMove:{time:true,price:true}, axisDoubleClickReset:{time:true,price:true}, mouseWheel:true, pinch:true },
    kineticScroll:{ mouse:true, touch:true },
    localization:{ locale:'en-US' }
  } as any);
  /* the smooth navigation of the main chart (app/smoothNav.ts, the user 2026-12-12); its dates are the chart's */
  attachSmoothNav(flowChart, $('flowChart'), { bars:() => ctx.dates.length, home:() => ctx.navHome?.() ?? null, blocked:drawToolArmed, pickBox:r => ctx.pickDrawings?.(r) });
  // ERRORS M326 (F5): an intraday Flow axis reads the candles' time like the main chart's, not the same day repeated
  if(ctx.M.intraday) flowChart.applyOptions({ timeScale:{ timeVisible:true, secondsVisible:false } });
  // axis text is padded to a fixed length with figure spaces so every axis label / badge box has the same width
  const axisText = axisRupiah;
  // the top BAND px of the plot is reserved for the legend: scale margin keeps data below it, and tick labels that would land inside it are blanked
  /* EXEC-TERMINAL-REFINE R19, R20: the band is the legend's own height and 8 px (44 on one row): on a phone the legend wraps
     to two rows (terminal.css) and the plot starts below them */
  const LEGEND_BAND = 44, flowLegendEl = document.querySelector('#flowBody .flow-legend') as HTMLElement | null, mainColEl = document.querySelector('.main-col') as HTMLElement;
  let band = LEGEND_BAND;
  const badgeVals = new Set<number>();                      // current values of the hover badges — these must always keep their text
  const axisTextFor = (get: () => any, v: number, n=10) => {
    try{ const y = get().priceToCoordinate(v); if(y !== null && y < band - 2 && !badgeVals.has(v)) return onPhone() ? '' : ''.padStart(n, '\u2007') }catch(e){}
    return axisText(v, n);
  };
  const flowBars: any = flowChart.addSeries(L.HistogramSeries, {
    priceScaleId:'right', priceLineVisible:false, lastValueVisible:false,
    priceFormat:{ type:'custom', formatter:(v: number)=>axisTextFor(()=>flowBars, v, 8), minMove:1 }
  });
  (ctx as any).flowSeries = flowBars;                     // the Flow chart's drawing anchor (C4 prototype)
  const flowCum: any = flowChart.addSeries(L.LineSeries, {
    priceScaleId:'left', color:'#171717', lineWidth:2, priceLineVisible:false, lastValueVisible:false,
    crosshairMarkerRadius:3, priceFormat:{ type:'custom', formatter:(v: number)=>axisTextFor(()=>flowCum, v), minMove:1 }
  });
  (ctx as any).flowCumSeries = flowCum;                   // FUTURE_PLAN EDGE-ALGO-FLOW (lab): thin grey while its lines are on
  // ERRORS M326: the same last bar as the main chart; added after the series, so the scales keep their formats
  anchorTimeScale(L, flowChart, ohlc.map(b => b.time));
  let flowNet = new Float64Array(N), flowCumArr = new Float64Array(N);
  const fitTopMargin = () => {
    band = Math.max(LEGEND_BAND, Math.ceil((flowLegendEl?.offsetHeight || 0) + 8));
    const wm = band + 86 + 'px'; if(mainColEl.style.getPropertyValue('--flow-wrap-min') !== wm) mainColEl.style.setProperty('--flow-wrap-min', wm);   // R20: the chart's least height on a phone
    const h = $('flowChart').clientHeight; if(!h) return;
    const top = Math.min(.5, Math.max(.08, band / h));
    ['leftPriceScale','rightPriceScale'].forEach(k => flowChart.applyOptions({ [k]:{ scaleMargins:{ top, bottom:.08 } } }));
  };
  { const ro = new ResizeObserver(fitTopMargin); ro.observe($('flowChart')); if(flowLegendEl) ro.observe(flowLegendEl) } fitTopMargin();
  // left-axis badge follows the hovered bar (falls back to the last bar when the pointer is away)
  const netBadge = flowBars.createPriceLine({ price:0, lineVisible:false, axisLabelVisible:true, axisLabelColor:'#089981', axisLabelTextColor:'#ffffff', title:'' });
  const cumBadge = flowCum.createPriceLine({ price:0, color:'#171717', lineVisible:false, axisLabelVisible:true, axisLabelColor:'#171717', axisLabelTextColor:'#ffffff', title:'' });

  /* EXEC-TERMINAL-UI-1026 U3 (user 2026-10-26: "Period total net dan AVG daily net harusnya menghitung yang di
     terdisplay saja, sama seperti bagian statistics"): the period is the chart's visible range, the daily average
     counts the visible sessions that have broker data (live data before the first broker date has no rows); each
     figure has an info mark that says in one sentence how it is computed */
  let flowFrom = ctx.M.flowFrom, flowTo = N - 1;         // flowTo: the last session with broker rows (C2)
  let flowLoading = !!ctx.M.later;                        // live: the broker files arrive after the first draw
  let flowMore = false;                                   // F5: the recent years are in, the older ones still loading
  const visible = () => {
    const r = chart.timeScale().getVisibleLogicalRange();
    return r ? [Math.max(0, Math.ceil(r.from)), Math.min(N-1, Math.floor(r.to))] : [0, N-1];
  };
  // EXEC-TERMINAL-WM: the labels follow the candles (day / week / month); daily keeps the reference's words.
  // EXEC-INTRADAY-FEATURES C4 (user 2026-11-01, "Opsi 1"): on an intraday chart the Flow stays daily
  const DAY_OF = ctx.M.intraday?.dayOf;
  const U = UNIT[DAY_OF ? 'D' : ctx.M.tf || 'D'], LATEST = `Latest ${U.one} net`, AVG = `Avg ${U.adj} net`;
  const DAILY_NOTE = DAY_OF ? ' On this intraday chart the figures are daily: an earlier day shows its own on all its candles; the latest day shows its own from its last candle (a day’s figure exists after the close).' : '';
  const FLOW_INFO: Record<string, string> = {
    [LATEST]: ctx.M.tf && ctx.M.tf !== 'D' && !DAY_OF
      ? `Net value (buy − sell) of the latest ${U.one} with broker data (its sessions summed), for the selected brokers, boards and investor type.`
      : 'Net value (buy − sell) on the latest session, for the selected brokers, boards and investor type.',
    'Period net total': `Sum of the ${U.adj} net value (buy − sell) over the ${U.many} visible on the chart, for the selected filters.`,
    [AVG]: `Period net total divided by the number of visible ${U.many} that have broker data.`
  };
  if(DAY_OF) for(const k of Object.keys(FLOW_INFO)) FLOW_INFO[k] += DAILY_NOTE;
  // EXEC-REFINE-17DEC RF23 (UD413 "Hapus di keduanya"): no "Daily" badge in the head; the info tips above say it (DAILY_NOTE)
  const info = (l: string) => `<span class="flow-info" tabindex="0" role="img" aria-label="${FLOW_INFO[l]}" data-tip="${l}|${FLOW_INFO[l]}"><svg viewBox="0 0 16 16" aria-hidden="true"><circle cx="8" cy="8" r="6.5"/><path d="M8 4.6v4.2"/><circle cx="8" cy="11.2" r=".5"/></svg></span>`;
  const LIVE = ctx.M.mode === 'live';                      // the fixture keeps the reference's whole-series figures (1:1 check)
  if(LIVE) fitFlowHead($('flowHead'));                      // RF21: one line, or the designed two (the fixture keeps the reference's wrap)
  /* EXEC-REFINE-17DEC RF21 (UI_TABLES_LAYOUT.md L5: no text over another at a laptop width): the legend ends before the
     chart's notes at its top right (the intraday note, the live badge: one stack, context.ts chartNote),
     so its line wraps between its parts (R19) instead of running under them ("No broker data yet ..." and the candle's change
     were drawn over "1H history from ..." at 1184-1366 px). The stack's width is kept in --tfn-w on the chart's box */
  if(LIVE) { const wrap = $('chart').parentElement as HTMLElement;
    let seen: Element | null = null;
    const ro = new ResizeObserver(() => { const st = wrap.querySelector(':scope > .tf-notes') as HTMLElement | null, w = st && st.offsetWidth ? Math.ceil(st.offsetWidth) : 0;
      wrap.classList.toggle('has-tfn', w > 0); wrap.style.setProperty('--tfn-w', w + 'px') });
    const look = () => { const st = wrap.querySelector(':scope > .tf-notes'); if(st && st !== seen) { seen = st; ro.observe(st) } };
    new MutationObserver(look).observe(wrap, { childList:true }); look() }
  const flowSummary = () => {
    if(inFrame) return;
    /* EXEC-TERMINAL-1026C C2 (user 2026-10-26: "kalau negatif ya di show saja huruf merah. Dengan minus"): live, the latest
       day is the last session with broker rows (the newest price session may not have them yet) and carries its date;
       a negative figure is red with its minus, zero is neutral */
    const [a, b0] = LIVE ? visible() : [0, N-1], b = LIVE ? Math.min(b0, flowTo, ctx.brokerEnd) : b0, from = Math.max(a, flowFrom);
    // intraday: a day counts once (its net is on each of its candles)
    const counted = countedCandles(from, b, DAY_OF);
    let total = 0; for(const i of counted) total += flowNet[i];
    const lastI = LIVE ? Math.min(flowTo, ctx.brokerEnd) : N-1, last = lastI >= 0 ? flowNet[lastI] : 0, avg = total/(counted.length || 1);
    const tone = (v: number) => LIVE ? (v > 0 ? 'up' : v < 0 ? 'down' : 'flat') : (v>=0?'up':'down');
    // EXEC-TERMINAL-NODAY (user 2026-10-29: "Hilangkan date di 27 Oct 2026 ya di flow timeline"): no date beside the label
    const stat = (l: string, v: number) => `<div class="flow-stat"><span class="flow-stat-label">${l}${LIVE ? info(l) : ''}</span><span class="flow-stat-val ${tone(v)}">${rupiah(v)}</span></div>`;
    /* QA R2-M3 (2026-11-06): broker files that failed are not a zero: the figures read "—" */
    if(ctx.brokerFailed) { const dash = (l: string) => `<div class="flow-stat"><span class="flow-stat-label">${l}</span><span class="flow-stat-val flat">—</span></div>`;
      putSummary(dash(LATEST) + dash('Period net total') + dash(AVG)); return }
    putSummary(stat(LATEST, last) + stat('Period net total', total) + stat(AVG, avg));
  };
  /* RF44 (PAGE_PERFORMANCE.md rule 3): the totals follow the view, so they are summed once the view rests (with the cumulative
     line, below), written only when they change, and not at all in a chart frame of the grid, which shows no Flow Timeline */
  let summaryHtml = '';
  const putSummary = (html: string) => { if(html !== summaryHtml) { summaryHtml = html; $('flowSummary').innerHTML = html; try { performance.mark('terminal:flow-summary') } catch { /* optional */ } } };
  const inFrame = document.documentElement.classList.contains('ml-cell');
  {
    const host = $('flowSummary'), tip = (t: HTMLElement | null, x: number, y: number) => t ? ctx.showStTip(x, y, ctx.tipHtml(t.dataset.tip!)) : ctx.hideStTip();
    host.addEventListener('pointermove', (e: any) => tip(e.target.closest('.flow-info'), e.clientX, e.clientY));
    host.addEventListener('pointerleave', () => ctx.hideStTip());
    host.addEventListener('focusin', (e: any) => { const t = e.target.closest('.flow-info'); if(t){ const r = t.getBoundingClientRect(); tip(t, r.left, r.bottom) } });
    host.addEventListener('focusout', () => ctx.hideStTip());
  }
  /* ---- EXEC-TERMINAL-FRESH (user 2026-10-27: Opsi A "Batang Flow berhenti dengan arsiran, tooltip “No broker data yet”,
          label kuning di judul"): the sessions after the broker data's last date are hatched on the Flow chart, and the
          Flow title carried "Broker through … · price …" until EXEC-TERMINAL-FULL (user 2026-10-27: "untuk A dihapus
          saja") ---- */
  const weekdayDay = (t: string) => dateFormat('en-GB', { weekday:'short', day:'2-digit', month:'short', timeZone:'UTC' }).format(new Date(t + 'T00:00:00Z')).replace('Sept', 'Sep').replace(',', '');
  const through = ctx.M.through?.broker;                  // the broker data's own last date (the manifest)
  const brokerThroughText = () => through ? weekdayDay(through) : 'unknown';
  const noData = document.createElement('div'); noData.className = 'flow-nodata'; noData.hidden = true;
  noData.innerHTML = '<span>Broker data not yet loaded</span>';
  if(LIVE) ($('flowChart').parentElement as HTMLElement).appendChild(noData);     // the fixture's markup stays the reference's
  const hideNoData = () => { if(!noData.hidden) noData.hidden = true };     // RF44: written only when it changes
  function placeNoData() {
    if(!LIVE || ctx.brokerEnd >= N - 1 || flowLoading){ hideNoData(); return }
    // the right edge of the last session with broker data: its centre plus half a bar (logicalToCoordinate answers 0 for a
    // fractional position in lightweight-charts 5.2, so the centre of the whole session is read)
    const ts = flowChart.timeScale(), c = ts.logicalToCoordinate(ctx.brokerEnd as any), w = ts.width();
    const x = c === null ? null : c + ts.options().barSpacing / 2;
    if(x === null || x >= w){ hideNoData(); return }
    let left = 0; try { left = flowChart.priceScale('left').width() } catch { hideNoData(); return }       // a chart just built has no axes until it is drawn: its next range asks again (live_check.mjs)
    const from = Math.max(0, x);
    noData.hidden = false; noData.style.left = (left + from) + 'px'; noData.style.width = (w - from) + 'px';
    noData.style.height = (($('flowChart') as HTMLElement).clientHeight - ts.height()) + 'px';
    noData.classList.toggle('narrow', w - from < 150);
  }
  // placed after the chart has drawn its new data or range (a coordinate read right after setData is the old one)
  let placeRaf = 0;
  function schedulePlace() { cancelAnimationFrame(placeRaf); placeRaf = requestAnimationFrame(() => { placeRaf = requestAnimationFrame(placeNoData) }) }
  if(LIVE){
    flowChart.timeScale().subscribeVisibleLogicalRangeChange(schedulePlace);
    chart.timeScale().subscribeVisibleLogicalRangeChange(schedulePlace);
    new ResizeObserver(schedulePlace).observe($('flowChart'));
  }

  const recomputeFlow = () => {
    flowNet = new Float64Array(N);
    let used = 0;
    /* EXEC-FL-UPDATE F4: with By type, a broker (or a group's broker, by its class) counts on its own investor types */
    const typed = byType.length ? parseList(byType) : null, codeT = new Map<string, Set<string>>(), clsT = new Map<string, Set<string>>();
    if(typed) for(const e of typed) { const to = e.group ? clsT : codeT, k = e.group ? GROUPS[e.group].cls : e.code!; to.set(k, new Set([...(to.get(k) || []), ...TYPE_INVESTORS[e.type ?? 'FD']])) }
    const takes = (c: any) => typed ? flt.boards.has(c.board) && !!(codeT.get(c.broker)?.has(c.investor) || clsT.get(brokerInfo[c.broker]?.cls || '')?.has(c.investor))
      : flt.brokers.has(c.broker) && flt.boards.has(c.board) && flt.investors.has(c.investor);
    ctx.COMBOS.forEach(c => {
      if(!takes(c)) return;
      used++; for(let i=0;i<N;i++) flowNet[i] += c.net[i];
    });
    // EXEC-TERMINAL-FRESH: a session after the broker data's last date is left empty (no bar, the line stops), not zero
    const E = ctx.brokerEnd;
    flowBars.setData(ohlc.map((b,i)=> i > E ? { time:b.time } : { time:b.time, value:Math.round(flowNet[i]), color: flowNet[i]>=0 ? 'rgba(8,153,129,.9)' : 'rgba(242,54,69,.9)' }));
    computeCum();
    pushRange(chart, flowChart);                           // new data never moves the shared range: the main chart leads
    requestAnimationFrame(() => pushRange(chart, flowChart));   // also after the Flow chart re-anchors on its new data
    schedulePlace();
    flowSummary();
    drawNote(flowUsed = used);
    showTip(ctx.lastTipIdx);
  };
  let flowUsed = 0, earlierLate = false;                   // earlierLate: the earlier years take long enough to say so (sayWhenLate)
  const drawNote = (used: number) => {
    const note = $('flowNote'), earlier = flowMore && earlierLate;
    const everything = !byType.length && flt.brokers.size===allBrokers().length && flt.boards.size===BOARDS.length && flt.investors.size===INVESTORS.length;
    note.hidden = !(flowLoading || earlier || everything || used===0 || ctx.brokerFailed);
    if(ctx.brokerFailed) { note.textContent = 'Broker data could not be loaded. Reload the page to try again.'; note.title = note.textContent; flowBars.setData([]); flowCum.setData([])
      // QA round 4 (L4): with no data there is no scale to show (it read "Rp 8, Rp 4, Rp 0")
      for(const side of ['left', 'right']) try { flowChart.priceScale(side).applyOptions({ visible:false }) } catch(e) { /* no such scale */ } }
    else if(flowLoading || earlier) note.innerHTML = spin(flowLoading ? 'Loading broker data' : 'Loading earlier broker data');
    else note.textContent = used===0 ? 'No flow matches the current filters' : 'All brokers, boards and investor types net to zero by definition';
  };

  /* ---- cumulative line ----
     EXEC-TERMINAL-CUM (user 2026-10-27, ERRORS M244 C1: "goalnya adalah agar data di stock bit dengan data yang kita
     show sama untuk value foreign flow-nya"; "coba kita eksekusi dulu C1. Nanti disiapkan opsi untuk fallback ke versi
     existing"), live: the line starts at 0 on the first candle visible on the chart and is summed again whenever the
     chart moves, like Stockbit's F Flow from the first day of its period (with Board = Regular the figures are
     Stockbit's). Sessions before the first visible candle and after the broker data are not drawn. Fallback: 'history'
     here (or /terminal-app/?cum=history) sums from the first session of the data, as before; the fixture keeps it. */
  const cumFrom = LIVE && FLOW_CUMULATIVE_FROM === 'view' && new URLSearchParams(location.search).get('cum') !== 'history' ? 'view' : 'history';
  /* EXEC-REFINE-17DEC RF44 (ERRORS M1006; the user 2026-12-19: "15M layoutnya lag / tidak smooth ... perhatikan page
     performance"): the line follows the view, so it is summed again once the view rests (PAGE_PERFORMANCE.md rule 3), not on
     every frame of a drag, a wheel or a glide, where summing the sessions and setting every point cost each frame in
     proportion to the candles (15M has four times the daily candles, 5M twelve). Its points are set only while the line can be
     seen (cumShown): a chart frame of the grid has no Flow Timeline, a folded one shows none, and the switch may be off; the
     figures (flowCumArr: the legend's Cumulative, the badge) are always current, the points follow when the line shows. */
  let cumStart = 0, cumPoints = false;                       // cumPoints: the line's points are stale and wait to be set
  const cumShown = () => cumOn && !inFrame && !document.querySelector('.main-col')?.classList.contains('flow-collapsed');
  function computeCum() {
    cumStart = cumFrom === 'view' ? visible()[0] : 0;
    flowCumArr = cumulativeFrom(flowNet, cumStart, DAY_OF);
    cumPoints = true; drawCum();
  }
  function drawCum() {
    if(!cumPoints || !cumShown()) return;
    cumPoints = false;
    try { performance.mark('terminal:flow-cum') } catch { /* marks are optional */ }   // counted by view_work_check.mjs
    const start = cumStart, E = ctx.brokerEnd;
    flowCum.setData(ohlc.map((b,i)=> i > E || i < start ? { time:b.time } : { time:b.time, value:Math.round(flowCumArr[i]) }));
  }
  ctx.drawFlowCum = drawCum;                                 // the Flow Timeline opened (finishFlow setCollapsed)
  if(cumFrom === 'view') document.querySelector('.pill-toggle')?.setAttribute('title', 'Cumulative from the first candle visible on the chart (show or hide)');
  const life = lifeId();
  let cumRest: unknown = 0;
  if(LIVE) chart.timeScale().subscribeVisibleLogicalRangeChange(() => {
    restTimers.clear(cumRest);
    cumRest = restTimers.set(() => { if(life !== lifeId()) return; if(cumFrom === 'view') { computeCum(); showTip(ctx.lastTipIdx) } flowSummary() }, VIEW_REST_MS);
  });

  /* ---- hover read-out ---- */
  ctx.lastTipIdx = N-1;
  let cumOn = store.get('ml.flow.cum') !== '0';
  // EXEC-TERMINAL-LAG: formatted once per session (toLocaleDateString on every crosshair move cost ~0.5 s per drag)
  const dmyCache = new Map<number, string>();
  const fmtDMY = (i: number) => { let s = dmyCache.get(i); if(s === undefined){ s = dateFormat('en-GB',{day:'2-digit',month:'short',year:'numeric',timeZone:'UTC'}).format(new Date(dates[i].slice(0,10)+'T00:00:00Z')).replace('Sept', 'Sep').replace(',', ''); dmyCache.set(i, s) } return i === N - 1 ? s + partial() : s };   // 28 Nov 2025
  /* EXEC-QA5-FIX (QA 2026-11-07, Q10, agent 5 F10): the last weekly or monthly candle while its week or month is still
     running (its last session before Friday, or before the month's last weekday) says how many sessions it holds so far */
  const partial = () => {
    const tf = ctx.M.tf, end = ctx.endDates?.[N - 1];
    if (!end || (tf !== 'W' && tf !== 'M') || ctx.M.intraday) return '';
    /* the days of the market's week from Monday (5: Monday to Friday; EXEC-CRYPTO-PAGES T2: 7 where it never closes, its data's) */
    const DAYS = ctx.M.market?.daysPerWeek ?? 5, dayOf = (x: Date) => (x.getUTCDay() + 6) % 7;
    const d = new Date(end + 'T00:00:00Z');
    let open = tf === 'W' ? dayOf(d) < DAYS - 1 : false;
    if (tf === 'M') { const x = new Date(d); for (x.setUTCDate(x.getUTCDate() + 1); x.getUTCMonth() === d.getUTCMonth(); x.setUTCDate(x.getUTCDate() + 1)) if (dayOf(x) < DAYS) { open = true; break } }
    if (!open) return '';
    const key = ctx.dates[N - 1], bd = ctx.M.broker?.dates || [], n = ctx.M.barOf ? bd.filter((x: string) => ctx.M.barOf!(x) === key).length : 0;
    return ` · ${tf === 'W' ? 'week' : 'month'} so far${n ? ` (${n} session${n > 1 ? 's' : ''})` : ''}`;
  };
  ctx.tipHooks = [];                                       // crosshair listeners (indicator legend values)
  const noFlow = !inputsOf(ctx.M).has('flow');
  const VOL_UNIT = ctx.M.market?.unit ? ` ${ctx.M.market.unit}` : '';
  // EXEC-IDX-REDIS-PILOT tahap 1: a live change of the candle under the legend paints it again (app/liveBar.ts)
  ctx.repaintTip = () => showTip(ctx.lastTipIdx);
  const showTip = (i: number) => {
    ctx.lastTipIdx = i;
    ctx.tipHooks.forEach(fn => fn(i));
    // the volume of an instrument of the asset door says what it counts (the asset itself: 569.9B PEPE); a share's is in shares, as before
    const vb = $('volVal'); if(vb){ vb.textContent = nfCompact.format(volume[i].value) + VOL_UNIT; vb.className = ohlc[i].close >= ohlc[i].open ? 'up' : 'down' }
    /* ERRORS M332: a ticker without broker files has no Flow readout. A bond has no line at all (its change in percent of a
       yield would mislead); an instrument of the asset door (EXEC-CRYPTO-PAGES T2, the mock-up of 2026-12-25) keeps the date and
       the candle's change, the part of the line that is the price's own */
    if(noFlow){ if(!ctx.M.market || i == null || i < 0){ $('flowTip').hidden = true; return } $('flowTip').hidden = false; put(i, `<b>${fmtDMY(i)}</b>`); return }
    if(ctx.brokerFailed && i != null && i >= 0) { $('flowTip').hidden = false;      // QA R2-M3: not "Net Rp 0" when the files failed
      put(i, `<b>${fmtDMY(i)}</b> &nbsp; <span class="flow-nodata-tip">Broker data could not be loaded</span>`); return }
    if(i > ctx.brokerEnd){                                   // EXEC-TERMINAL-FRESH: no broker data yet on this session
      badgeVals.clear(); cumBadge.applyOptions({ axisLabelVisible:false }); netBadge.applyOptions({ axisLabelVisible:false });
      put(i, noDataLine(i));
      return;
    }
    const hasCum = Number.isFinite(flowCumArr[i]);                 // CUM: no value before the first visible candle
    badgeVals.clear(); if(hasCum) badgeVals.add(Math.round(flowCumArr[i])); badgeVals.add(Math.round(flowNet[i]));
    cumBadge.applyOptions(hasCum ? { price: Math.round(flowCumArr[i]), axisLabelVisible: cumOn } : { axisLabelVisible:false });
    netBadge.applyOptions({ price: Math.round(flowNet[i]), axisLabelVisible:true, axisLabelColor: flowNet[i] >= 0 ? '#089981' : '#f23645' });
    /* EXEC-TERMINAL-REFINE R19: each label with its figure one unit (.lg-i), so a narrow chart wraps the line between them */
    put(i, valueLine(i));
  };
  const noDataLine = (i: number) => `<b>${fmtDMY(i)}</b> &nbsp; <span class="flow-nodata-tip">No broker data yet (through ${brokerThroughText()})</span>`;
  /* EXEC-TERMINAL-REFINE R19: each label with its figure one unit (.lg-i), so a narrow chart wraps the line between them */
  const valueLine = (i: number) => `<b>${fmtDMY(i)}</b> &nbsp; <span class="lg-i">Net <b class="${cls(flowNet[i])}">${rupiah(flowNet[i])}</b></span>`
    + (cumOn && Number.isFinite(flowCumArr[i]) ? ` &nbsp; <span class="lg-i">Cumulative <b>${rupiah(flowCumArr[i])}</b></span>` : '');
  /* UD246 / UD249 1A (the user 2026-12-14: "di sebelah kumulatif ditambah plus atau minus berdasarkan perubahan candle"):
     the line ends with the candle's change against the candle before it, signed and coloured, e.g. "+15 (+0.53%)", on
     every chart and timeframe; on 5M, 15M and 1H the chart's own Session lines switch stands right after the date (UD251) */
  /* EXEC-TERMINAL-REFINE R19: a line that wraps on a narrow chart keeps the tallest height it has had at this width, so a
     candle with a shorter reading (a value against "No broker data yet") never moves the rows and buttons under it while
     the crosshair moves; a new width starts again */
  let tipW = -1, tipH = 0;
  /* the height of another reading of the line at this width (a hidden copy in the legend: the same font and box) */
  const sampleH = (tip: HTMLElement, html: string) => { const c = tip.cloneNode(false) as HTMLElement; c.removeAttribute('id'); c.hidden = false;
    c.style.cssText = 'position:absolute;left:0;top:0;visibility:hidden;min-height:0'; c.innerHTML = html; tip.parentElement!.appendChild(c); const h = c.offsetHeight; c.remove(); return h };
  /* RF44 (PAGE_PERFORMANCE.md rule 3: a node is written only when its value changes): the same line on the same width is left as
     it is, so the view resting or moving under the same candle writes nothing and forces no layout. ERRORS M1095: its measures
     are read again only when the width or the line's own height changed (the browser says so), not after each write */
  let tipHtml = '', tipAsk = true;
  new ResizeObserver(() => { tipAsk = true }).observe($('flowTip').parentElement as HTMLElement);
  new ResizeObserver(() => { const tip = $('flowTip'), h = tip.offsetHeight; if (h > tipH && !tipAsk) { tipH = h; tip.style.minHeight = h + 'px' } }).observe($('flowTip'));
  const put = (i: number, html: string) => {
    const tip = $('flowTip'), full = html + candleChange(ohlc, i, ctx.priceDecimals), sw = legendSessionSwitch(ctx);
    if (full === tipHtml && tip.isConnected && (!sw || sw.parentElement === tip) && (!tipAsk || (tip.parentElement as HTMLElement).clientWidth === tipW)) return;
    tipHtml = full; tip.innerHTML = full;
    if (sw) { const day = tip.querySelector(':scope > b'); if (day) day.after(sw); else tip.appendChild(sw) }   // UD251: after the date
    if (!tipAsk) return;
    tipAsk = false; const box = (tip.parentElement as HTMLElement).clientWidth;
    if (box !== tipW) { tipW = box; tipH = 0; tip.style.minHeight = '';
      /* a new width: the taller of this candle's line, the newest broker candle's values and, when the prices run past the
         broker data, the "No broker data yet" line of the newest candle */
      const k = Math.max(0, Math.min(i, ctx.brokerEnd)), sw0 = sw ? sw.offsetWidth + 8 : 0, last = ohlc.length - 1;
      if (ctx.brokerEnd >= 0 && !ctx.brokerFailed) tipH = Math.max(sampleH(tip, valueLine(k) + candleChange(ohlc, k, ctx.priceDecimals) + (sw0 ? `<span style="display:inline-block;width:${sw0}px"></span>` : '')),
        ctx.brokerEnd < last ? sampleH(tip, noDataLine(last) + candleChange(ohlc, last, ctx.priceDecimals)) : 0);
    }
    const h = tip.offsetHeight; if (h > tipH) tipH = h;
    const mh = tipH + 'px'; if (tip.style.minHeight !== mh) tip.style.minHeight = mh;
  };

  /* ---- keep the two charts locked: time range, price-scale widths, crosshair ---- */
  let rangeLock = false;
  const pushRange = ctx.pushRange = (from, to) => {
    if(rangeLock) return;
    const r = from.timeScale().getVisibleLogicalRange(); if(!r) return;
    rangeLock = true; try{ to.timeScale().setVisibleLogicalRange(r) } finally { rangeLock = false }
  };
  chart.timeScale().subscribeVisibleLogicalRangeChange(() => { if(!ctx.chartHold?.turning()) pushRange(chart,flowChart) });
  /* EXEC-INTRADAY-FEATURES (2026-11-01): the Flow chart moves the main chart only while the pointer is on it (a drag, a
     wheel, a touch there), as an asset's Flow pane does (assets.ts). Its own re-anchoring when its data is set (its bars
     end at the broker data's last session, the sessions after it are whitespace) pushed its range back onto the main
     chart and hid the sessions after the broker data: the last two sessions on 5M-1H, the right margin on D. */
  let flowOver = false;
  const flowEl = $('flowChart') as HTMLElement;
  flowEl.addEventListener('pointerenter', () => { flowOver = true });
  flowEl.addEventListener('pointerleave', () => { flowOver = false; pushRange(chart, flowChart) });
  flowChart.timeScale().subscribeVisibleLogicalRangeChange(() => { if(flowOver && !ctx.flowHold?.turning()) pushRange(flowChart,chart) });   // an axis that widened is no move (app/holdAtAxis.ts)

  // Same left/right axis widths in both charts => identical plot area => bars sit exactly under their candles.
  /* EXEC-CRYPTO-PAGES T2: the room is for a price of up to eight characters (7,123.45). A longer one (a coin priced in
     millionths: 0.00000412) ran under the drawing toolbar, its first digits cut. The left axis is as wide as the toolbar
     and the instrument's own widest price need (priceAxisRoom, from its prices and their decimals), never under 112 */
  const axisLeast = () => Math.max(onPhone() ? 0 : AXIS_LEAST, priceAxisRoom(chart, ohlc, ctx.priceDecimals)), axisW = ctx.axisWidths = { left:axisLeast(), right:0 };   // 112 = toolbar (41) + breathing room before the price labels; a phone's tools stand at the foot (app/phone.ts)
  [chart,flowChart].forEach(c => c.applyOptions({ leftPriceScale:{ minimumWidth:axisW.left } }));
  // EXEC-TERMINAL-ASSETS: the asset Flow Timelines under this one share the widths too
  const aligned = () => [chart, flowChart, ...(ctx.extraFlowCharts?.() || [])];
  /* the widest each axis has been, taken at the moment of the change: with labels near the limit the axis went 8 px wider and back inside
     every drawing (app/holdAtAxis.ts), so the read after the drawing always found the narrow one and the two never settled */
  const widest = { left:0, right:0 };
  const syncAxisWidths = ctx.syncAxisWidths = () => {
    (['left','right'] as const).forEach(side => {
      let w = 0;
      try{ w = Math.max(widest[side], ...aligned().map(c => c.priceScale(side).width())) }catch(e){ return }
      if(w > axisW[side]){
        axisW[side] = w;
        const opt = { [side+'PriceScale']:{ minimumWidth:w } };
        aligned().forEach(c => c.applyOptions(opt));
      }
    });
    document.documentElement.style.setProperty('--ax-l', (axisW.left + (onPhone() ? 4 : 8)) + 'px'); document.documentElement.style.setProperty('--ax-r', axisW.right + 'px'); document.documentElement.style.setProperty('--lab-l', Math.max(10, axisW.left - 64) + 'px');   // left edge of the Y-axis labels   // overlays (legend, tooltip) sit just right of the left axis
  };
  /* the phone stood up or laid down: the figures of the Flow axes are written anew, with "Rp" or without (axisRupiah). The library keeps the words it has, also those
     of a badge that is hidden, whose width it still counts: such a badge is shown while the charts are drawn once, and hidden again */
  const wordsAnew = () => {
    const hidden: any[] = []; aligned().forEach(c => c.clearCrosshairPosition());
    aligned().slice(1).forEach(c => c.panes().forEach((pn: any) => pn.getSeries().forEach((s: any) => {
      const o = s.options(); if(o.priceFormat?.type === 'custom') s.applyOptions({ priceFormat:{ ...o.priceFormat } });
      s.priceLines().forEach((l: any) => { if(!l.options().axisLabelVisible) hidden.push(l); l.applyOptions({ axisLabelVisible:true }) });
    })));
    return () => hidden.forEach(l => l.applyOptions({ axisLabelVisible:false }));
  };
  /* measured again once the page has its other form: for about a tenth of a second the charts still hold words of before, and a width of that moment was kept as needed */
  const frames = (n: number, then: () => void): unknown => n ? requestAnimationFrame(() => frames(n - 1, then)) : then();
  ctx.fitLeft = () => {
    const anew = () => { axisW.left = axisLeast(); widest.left = widest.right = 0; aligned().forEach(c => c.applyOptions({ leftPriceScale:{ minimumWidth:axisW.left } })); frames(2, syncAxisWidths) };
    const hide = wordsAnew(); anew(); frames(3, hide); frames(20, anew);
  };
  [chart,flowChart].forEach(c => { c.timeScale().subscribeVisibleLogicalRangeChange(() => requestAnimationFrame(syncAxisWidths)) });
  [chart,flowChart].forEach(c => { c.timeScale().subscribeSizeChange(() => { try{ (['left','right'] as const).forEach(side => { widest[side] = Math.max(widest[side], c.priceScale(side).width()) }) }catch(e){ /* the chart is gone */ } }) });

  new ResizeObserver(() => requestAnimationFrame(syncAxisWidths)).observe($('chart'));

  let xhLock = false;
  const mainRef = (i: number): [any, number] => ctx.displayMode === 'return'
    ? [ctx.mainLine, (closes[i]/closes[0]-1)*100]
    : [ctx.chartStyle === 'line' ? ctx.mainLine : ctx.candle, closes[i]];
  /* EXEC-CROSSHAIR-FLING (ERRORS M604): the chart under the pointer leads; a following chart's event for the crosshair
     put there from code (fired again after each of its scrolls) is not sent back (crosshairLead.ts) */
  const chartLeads = ctx.chartLeads = pointerLead($('chart')), flowLeads = ctx.flowLeads = pointerLead($('flowChart'));
  const crossFns = new Set<(i: number | null) => void>();
  const announce = (i: number | null | undefined) => { const k = i === undefined || i === null || i < 0 || i >= N ? null : i; crossFns.forEach(f => f(k)) };
  ctx.onCross = fn => { crossFns.add(fn) };
  /* a series that gets a point says so under a resting pointer as well, once for each series: every indicator's legend was written for each of them, eight times for one of eight lines.
     Written once in the next frame, with what all of them have by then (UD1044, ERRORS M1703) */
  let below: { i: number; time: any; tip: number } | null = null;
  const underPointer = (i: number, time: any) => { if(!below) requestAnimationFrame(() => { const b = below; below = null; if(!b || life !== lifeId()) return;
      xhLock = true; try { if(ctx.lastTipIdx === b.tip) { flowChart.setCrosshairPosition(flowNet[b.i], b.time, flowBars); showTip(b.i); announce(b.i) } } finally { xhLock = false } }); below = { i, time, tip:ctx.lastTipIdx } };      // the pointer moved since: its own event has written another candle
  chart.subscribeCrosshairMove(p => {
    if(xhLock || followerEcho(p, chartLeads)) return;
    xhLock = true;
    try{
      const k = keyOf(p.time), i = k ? idxByTime.get(k) : undefined;
      if(i === undefined || !p.point || p.point.x < 0){ flowChart.clearCrosshairPosition(); showTip(N-1); announce(null) }
      else if(!p.sourceEvent) underPointer(i, p.time);
      else { flowChart.setCrosshairPosition(flowNet[i], p.time as any, flowBars); showTip(i); announce(i) }
    } finally { xhLock = false }
  });
  /* EXEC-TERMINAL-PANELS-2 C3 (user 2026-10-27: "kalau kita hover di broker inventory, crosshair di main chart kalau bisa
     juga boleh gerak"): put both charts' crosshair on session i (null clears it), as a hover on the Flow chart does */
  ctx.crosshairAt = (i: number | null) => {
    xhLock = true;
    try{
      if(i === null || i < 0 || i >= N){ chart.clearCrosshairPosition(); flowChart.clearCrosshairPosition(); showTip(N-1) }
      else { const [s,v] = mainRef(i); chart.setCrosshairPosition(v, dates[i] as any, s); flowChart.setCrosshairPosition(flowNet[i], dates[i] as any, flowBars); showTip(i) }
      announce(i);
    } finally { xhLock = false }
  };
  /* another chart of the layout leads (Crosshair sync): its line stands on candle i here, and a crosshair set from code tells nobody, so this chart's figures stayed those of the newest candle under a line of days
     before (check round 2026-12-30, A3-3: the line on 19 Dec, the figures of 24 Dec). They are written with the line, once a frame; null: the newest again */
  let led: number | null | undefined;
  ctx.tipAt = (i: number | null) => { if(led === undefined) requestAnimationFrame(() => { const to = led ?? null; led = undefined; if(life !== lifeId()) return; const at = to ?? N-1; if(at === ctx.lastTipIdx) return; showTip(at); announce(to) }); led = i !== null && i >= 0 && i < N ? i : null };
  flowChart.subscribeCrosshairMove(p => {
    if(xhLock || followerEcho(p, flowLeads)) return;
    xhLock = true;
    try{
      const k = keyOf(p.time), i = k ? idxByTime.get(k) : undefined;
      if(i === undefined || !p.point || p.point.x < 0){ chart.clearCrosshairPosition(); showTip(N-1); announce(null) }
      else { const [s,v] = mainRef(i); chart.setCrosshairPosition(v, p.time as any, s); showTip(i); announce(i) }
    } finally { xhLock = false }
  });

  /* ---- filter popovers (multi-select, search, select-all / clear) ---- */
  const openPops = new Set<FilterApi>();
  const closeAll = (except?: FilterApi) => { openPops.forEach(p => { if(p !== except) p.close() }) };
  document.addEventListener('click', e => { if(![...openPops].some(p => p.root.contains(e.target as Node))) closeAll() });
  /* QA round 3 (open Low of round 2): Escape in a list gives the focus back to its button, not to the page */
  document.addEventListener('keydown', e => { if(e.key !== 'Escape') return;
    const owner = [...openPops].find(p => p.root.contains(document.activeElement)); closeAll();
    if(owner) (owner.root.querySelector('.fl-btn') as HTMLElement | null)?.focus() });
  /* a floating list (float: a settings dialog's) follows its button when the window or a box around it scrolls or resizes */
  const placeOpen = (e?: Event) => openPops.forEach(p => { if(!(e?.target instanceof Node && p.root.querySelector('.fl-pop')?.contains(e.target))) (p as any).place?.() });
  addEventListener('resize', () => placeOpen()); addEventListener('scroll', placeOpen, true);

  const makeFilter = ctx.makeFilter = (root: HTMLElement, { title, searchable, placeholder, grid, mono, max, getOptions, state, summary, onChange, float }: any) => {
    root.innerHTML = `<button class="fl-btn" aria-haspopup="true" aria-expanded="false"><span class="fl-k">${title}</span><span class="fl-v"></span><i class="chev"></i></button>
      <div class="fl-pop" hidden>${searchable?`<input class="fl-search" type="search" placeholder="${placeholder||'Search…'}" aria-label="${title} search" autocomplete="off">`:''}
        <div class="fl-actions">${max?'':'<button data-act="all">Select all</button>'}<button data-act="none">Clear</button><span class="fl-count"></span></div>
        <div class="fl-list${grid?' grid':''}" role="group" aria-label="${title}"></div></div>`;
    const btn = root.querySelector('.fl-btn') as HTMLElement, pop = root.querySelector('.fl-pop') as HTMLElement, list = root.querySelector('.fl-list') as HTMLElement;
    const search = root.querySelector('.fl-search') as HTMLInputElement | null, count = root.querySelector('.fl-count') as HTMLElement;
    const api: FilterApi = { root, close(){ pop.hidden = true; btn.setAttribute('aria-expanded','false'); openPops.delete(api) }, refresh(){} };
    /* UD166 (the user 2026-12-09: "Opsi 1 Kode + nama"): a broker code list (mono) shows each code's name and a dot of
       its class, finds a broker by its name too, and lists the brokers chosen when it opened first (the order is kept
       while it is open, so a tick does not move the rows) */
    /* EXEC-VISITOR-LIVE: to a visitor the list reads as the exchange's own, tied to no row (shared/visitor.ts) */
    const known = (id: string) => mono ? visitor()?.hooks.brokers?.[allBrokers().indexOf(id)] : undefined, labelOf = (o: any): string => known(o.id)?.[0] ?? o.label;
    const nameOf = (id: string) => (mono ? known(id)?.[1] ?? (brokerInfo[id]?.name || '') : '');
    let first = new Set<string>();
    const visible = () => {
      const q = search ? search.value.trim().toLowerCase() : '';
      const opts = getOptions().filter((o: any) => !q || labelOf(o).toLowerCase().includes(q) || (!known(o.id) && o.id.toLowerCase().includes(q)) || nameOf(o.id).toLowerCase().includes(q));
      return mono && first.size ? [...opts.filter((o: any) => first.has(o.id)), ...opts.filter((o: any) => !first.has(o.id))] : opts;
    };
    const named = (o: any) => { const n = nameOf(o.id), k = mono ? brokerInfo[o.id]?.cls : null;
      return `${mono && !known(o.id) && Object.values(brokerInfo).some(v => v.cls) ? `<i class="fl-dot k-${CLS_KEY[k as string] || 'none'}" title="${escT(k || 'No class')}"></i>` : ''}<span>${labelOf(o)}</span>${n ? `<em class="fl-nm">${escT(n)}</em>` : ''}` };
    const renderList = () => {
      const opts = visible();
      list.innerHTML = opts.length
        ? opts.map((o: any) => `<label class="fl-opt${mono?' mono':''}${max && !state.has(o.id) && state.size>=max?' off':''}"${nameOf(o.id) ? ` title="${labelOf(o)} · ${escT(nameOf(o.id))}"` : ''}><input type="checkbox" value="${o.id}" ${state.has(o.id)?'checked':''} ${max && !state.has(o.id) && state.size>=max?'disabled':''}>${named(o)}</label>`).join('')
        : `<div class="fl-empty">No matches</div>`;
      count.textContent = max ? `${state.size}/${max} max` : `${state.size}/${getOptions().length}`;
    };
    const refreshButton = () => { (btn.querySelector('.fl-v') as HTMLElement).textContent = summary(state); root.classList.toggle('mod', summary.isModified ? summary.isModified(state) : false) };
    api.refresh = () => { renderList(); refreshButton() };
    btn.onclick = e => {
      e.stopPropagation();
      const open = pop.hidden;
      closeAll(api);
      pop.hidden = !open; btn.setAttribute('aria-expanded', String(open));
      /* reviewer 5 (2026-11-06): a list that would leave the window is moved back inside it (Broker Inventory's buttons sit
         at the left of a pane, the Flow Timeline's at the right; a phone is narrower than the list) */
      if(open && !float){ pop.style.translate = ''; pop.style.maxHeight = ''; const r = pop.getBoundingClientRect(), dx = r.right > innerWidth - 8 ? innerWidth - 8 - r.right : r.left < 8 ? 8 - r.left : 0;
        /* QA R2-M5 (2026-11-06): a list taller than the room under its button opens above it when there is more room there,
           else it is cut to the room left and scrolls */
        let dy = 0; const below = innerHeight - 8 - r.top, bh = btn.getBoundingClientRect(), above = bh.top - 8;
        if(r.bottom > innerHeight - 8) { if(above > below) { const h = Math.min(r.height, above); pop.style.maxHeight = h + 'px'; dy = -(r.top - bh.top) - h - 4 } else pop.style.maxHeight = Math.max(120, below) + 'px' }
        if(dx || dy) pop.style.translate = `${Math.round(dx)}px ${Math.round(dy)}px` }
      if(open){ first = new Set(state); pop.classList.toggle('fl-br', mono && Object.keys(brokerInfo).length > 0); openPops.add(api); renderList(); if(search){ search.value=''; renderList() } if(float) floatAt(); search?.focus() } else openPops.delete(api);
    };
    /* user 2026-12-07 (a settings dialog's broker list opened inside the dialog's scrolling body: two rows seen, the rest cut
       off): with `float` the list is fixed over the page, under its button (above it when there is more room there; in the
       middle of the window when neither has room), its right edge on the button's, and kept whole inside the window. It is
       placed from where a fixed box lands at (0, 0): a dragged dialog (its translate) is the fixed box's container */
    function floatAt() { pop.classList.add('fl-float'); placeFloat(pop, btn) }   // ui/floatPlace.ts (ERRORS M760: one rule for every pop)
    if(float) (api as any).place = () => { if(!pop.hidden) floatAt() };
    if(search) search.oninput = () => { renderList(); if(float) floatAt() };
    list.onchange = (e: any) => {
      const cb = e.target.closest('input'); if(!cb) return;
      cb.checked ? state.add(cb.value) : state.delete(cb.value);
      if(max) renderList(); else count.textContent = `${state.size}/${getOptions().length}`; refreshButton(); onChange();
    };
    (root.querySelector('.fl-actions') as HTMLElement).onclick = (e: any) => {
      const act = e.target.closest('button')?.dataset.act; if(!act) return;
      visible().forEach((o: any) => act==='all' ? state.add(o.id) : state.delete(o.id));
      renderList(); refreshButton(); onChange();
    };
    pop.onclick = e => e.stopPropagation();
    api.refresh();
    return api;
  };

  const brokerSummary: any = (s: Set<string>) => { const total = allBrokers().length;
    if(s.size === total) return `All (${total})`; if(s.size === 0) return 'None';
    return s.size <= 2 ? [...s].sort().join(', ') : `${s.size} selected` };
  brokerSummary.isModified = (s: Set<string>) => s.size !== allBrokers().length;
  const listSummary = (all: number, def?: Set<string>) => { const f: any = (s: Set<string>) => s.size===all ? `All (${all})` : s.size===0 ? 'None' : [...s].map(x=>x==='Cash'?'Cash':x).join(', ');
    f.isModified = (s: Set<string>) => def ? !(s.size===def.size && [...def].every(x=>s.has(x))) : s.size!==all; return f };
  const onFilter = (save = true) => { recomputeFlow(); $('flReset').hidden = isDefault(); if(save) keepFilters() };
  ctx.redrawFlow = () => onFilter(false);                  // QA round 3 (R2-M3): the broker files failed: the Flow shows it now

  const fBroker = makeFilter($('flBroker'), { title:'Broker', searchable:true, placeholder:'Search broker code…', grid:true, mono:true,
    getOptions:()=>allBrokers().map(b=>({id:b,label:b})), state:flt.brokers, summary:brokerSummary, onChange:() => { brokerTouched = true; onFilter() } });
  const fBoard = makeFilter($('flBoard'), { title:'Board', getOptions:()=>BOARDS, state:flt.boards,
    summary:listSummary(BOARDS.length), onChange:onFilter });
  const fInv = makeFilter($('flInvestor'), { title:'Investor', getOptions:()=>INVESTORS, state:flt.investors,
    summary:listSummary(INVESTORS.length, new Set(['Foreign'])), onChange:onFilter });
  /* EXEC-FL-UPDATE F4: "By type", a button beside the filters whose window is box A (app/brokerTypePicker.ts) */
  const byRoot = $('flByType');
  if(byRoot) {
    byRoot.innerHTML = `<button class="fl-btn" type="button" aria-haspopup="dialog" aria-expanded="false"><span class="fl-k">By type</span><span class="fl-v"></span><i class="chev"></i></button>
      <div class="fl-pop fl-bytype-pop" hidden role="dialog" aria-label="Brokers by investor type"><b class="fl-bt-h">Brokers by investor type</b>
        <p class="fl-bt-p">Each broker counts only the trades of its type. A group replaces the chosen brokers. While this list holds anything, the Broker and Investor filters are set by it.</p>
        <div class="fl-bt-host"></div><div class="fl-bt-foot"><button type="button" data-act="clear">Clear</button><button type="button" data-act="done">Done</button></div></div>`;
    const btn = byRoot.querySelector('.fl-btn') as HTMLElement, pop = byRoot.querySelector('.fl-pop') as HTMLElement, host = byRoot.querySelector('.fl-bt-host') as HTMLElement;
    const api: FilterApi = { root:byRoot, close(){ pop.hidden = true; btn.setAttribute('aria-expanded', 'false'); openPops.delete(api) }, refresh(){ paintBy() } };
    /* ERRORS M760 (A10-01, A4-01..03, A5-02, A6-02, A6-06, A9-01): fixed over the page and kept inside the window, above
       an added asset's Flow Timeline, as the dialog's lists are (ui/floatPlace.ts); placed again when its rows change */
    pop.classList.add('fl-float');
    (api as any).place = () => { if(!pop.hidden) placeFloat(pop, btn) };
    const paintBy = () => {
      const on = byType.length > 0;
      $('flowFilters').classList.toggle('by-type', on);
      /* A10-07: the reason stands on the filter's box, which takes the hover a disabled button does not */
      for(const id of ['flBroker', 'flInvestor']) { const r = $(id), b = r?.querySelector('.fl-btn') as HTMLElement | null; if(b) { b.toggleAttribute('disabled', on); b.title = ''; r!.title = on ? 'Set by "By type": clear it to use this filter' : '' } }
      /* A10-06: changed, it looks as a changed filter beside it does (.fl.mod: the value in the accent colour) and says what
         it holds ("AK F, YP D +6"), not an ink fill and a count */
      byRoot.classList.toggle('on', on); byRoot.classList.toggle('mod', on);
      (btn.querySelector('.fl-v') as HTMLElement).textContent = on ? typedSummary(byType, null, 2) : 'Off';
      btn.title = on ? byType.map(entryLabel).join(', ') : 'Brokers by investor type';
    };
    const fill = () => { const own = visitor()?.hooks.brokers, names = own && Object.fromEntries(own); host.innerHTML = '';      // EXEC-VISITOR-LIVE: the exchange's own list, as the Broker filter's
      host.appendChild(typedPicker({ value:byType, brokers:own ? () => own.map(x => x[0]) : allBrokers, nameOf:c => (names ? names[c] : brokerInfo[c]?.name) || '', ...(own ? {} : { classOf:(c: string) => brokerInfo[c]?.cls }), label:'By type',
      onChange:l => { byType = l; paintBy(); onFilter(); requestAnimationFrame(() => (api as any).place()) } })) };
    btn.onclick = e => { e.stopPropagation(); if(!pop.hidden) { api.close(); return } closeAll(); fill(); pop.hidden = false; btn.setAttribute('aria-expanded', 'true'); openPops.add(api); (api as any).place(); (pop.querySelector('.btp-add') as HTMLElement | null)?.focus({ preventScroll:true }) };
    pop.addEventListener('click', e => { e.stopPropagation(); const a = (e.target as HTMLElement).closest('[data-act]') as HTMLElement | null; if(!a) return;
      if(a.dataset.act === 'clear') { byType = []; paintBy(); onFilter(); fill() } else { api.close(); btn.focus({ preventScroll:true }) } });
    pop.addEventListener('keydown', e => { if(e.key === 'Escape' && !pop.querySelector('.btp-pop')) { e.stopPropagation(); api.close(); btn.focus({ preventScroll:true }) } });
    (ctx as any).flowByTypeApi = api;
    paintBy();
  }
  $('flReset').onclick = () => {
    brokerTouched = true;                                   // Reset is the user's choice: every broker, written as such
    byType = []; (ctx as any).flowByTypeApi?.refresh();
    flt.brokers.clear(); allBrokers().forEach(b=>flt.brokers.add(b));
    flt.boards.clear(); BOARDS.forEach(b=>flt.boards.add(b.id));
    flt.investors.clear(); flt.investors.add('Foreign');
    [fBroker,fBoard,fInv].forEach(f=>f.refresh()); onFilter();
  };

  const setBadge = () => {
    (document.querySelector('.flow-title strong') as HTMLElement).title = ctx.flowSource === 'synthetic'
      ? 'Daily flow is synthetic, seeded from the real 2023-12-18 broker profile. Load real rows with MarketLab.setBroksumRows(rows).' : '';
  };
  setBadge();

  /* Public hook for real data. rows: [{date, broker, investor, board, net}] (also accepts the xlsx headers
     'Date','Broker','Investor Type','Market Board','Net Value'). Dates outside the chart's session list are skipped. */
  (window as any).MarketLab = {
    setBroksumRows(rows: any[]){
      const map = new Map<string, any>();
      rows.forEach(r => {
        const i = idxByTime.get(String(r.date ?? r.Date).slice(0,10)); if(i === undefined) return;
        const broker = r.broker ?? r.Broker, investor = normInvestor(r.investor ?? r['Investor Type']), board = normBoard(r.board ?? r['Market Board']);
        const key = `${broker}|${investor}|${board}`;
        if(!map.has(key)) map.set(key, { broker, investor, board, gross:0, tilt:0, net:new Float64Array(N) });
        map.get(key).net[i] += Number(r.net ?? r['Net Value']) || 0;
      });
      ctx.COMBOS = [...map.values()]; ctx.flowSource = 'real'; setBadge();
      flt.brokers.clear(); allBrokers().forEach(b=>flt.brokers.add(b));
      [fBroker,fBoard,fInv].forEach(f=>f.refresh()); onFilter();
    }
  };
  /* live: the broker files read by the worker after the first draw (EXEC-TERMINAL-UI-1026 U5) */
  ctx.setFlowData = (combos, from, more = false, to = N - 1) => {
    const wasAll = flt.brokers.size === allBrokers().length;   // a broker choice the user made survives the full history
    ctx.COMBOS = combos; flowFrom = ctx.flowFirst = from; flowTo = to; flowLoading = false; flowMore = more;
    if(wasAll){ flt.brokers.clear(); allBrokers().forEach(b=>flt.brokers.add(b)) }
    if(keptBrokers && combos.length && !brokerTouched) {     // the kept broker choice, on this ticker's brokers
      const have = new Set(allBrokers()), mine = keptBrokers.filter(b => have.has(b));
      flt.brokers.clear(); (mine.length ? mine : allBrokers()).forEach(b => flt.brokers.add(b));
    }
    earlierLate = false;
    if(more) { const life = lifeId(); sayWhenLate(() => flowMore && life === lifeId(), () => { earlierLate = true; drawNote(flowUsed) }) }
    drawOnce('Flow Timeline', () => { [fBroker,fBoard,fInv].forEach(f=>f.refresh()); onFilter(false) });
    ctx.refreshFlowIndicators?.();
  };


  /* ---- pill toggle (T02): show / hide the cumulative line ---- */
  const setCum = (on: boolean) => {
    cumOn = on; flowCum.applyOptions({ visible:on }); $('tglCum').checked = on; drawCum();
    // keep the axis width (so plot areas stay aligned) but blank its labels when there is no line to read them against
    flowChart.applyOptions({ leftPriceScale:{ textColor: on ? '#666666' : 'rgba(0,0,0,0)' } } as any);
    store.set('ml.flow.cum', on ? '1' : '0'); showTip(ctx.lastTipIdx);
  };
  $('tglCum').onchange = (e: any) => setCum(e.target.checked);
  setCum(cumOn);

  /* ---- resizable split: drag the Flow Timeline header / grip to raise or lower the panel ---- */
  const mainCol = document.querySelector('.main-col') as HTMLElement, flowPanel = $('flowPanel'), grip = $('flowGrip');
  /* EXEC-TERMINAL-UI-1026 U1 (user 2026-10-26: "Ok rasio chart no 1"): the page fills the screen (html.fit) and the split
     is a ratio, chart 70 : Flow 30 of the column below the toolbar, Flow 180–346 px; a height the user drags is kept as
     a ratio, so it carries to another screen. The fixture keeps the reference's fixed 976 px column (1:1 check). */
  const FIT = document.documentElement.classList.contains('fit');
  const flowMin = () => FIT ? (onPhone() ? 104 : 180) : 260, FLOW_MAX = 346, flowRatio = () => onPhone() ? .22 : .3,   // a phone's head is one line (app/phone.ts)
    CHART_MIN = 240 + 46;   // 46 = toolbar row inside the centre column
  /* EXEC-TERMINAL-REFINE R20 (KNOWN SLOP probe, 360 × 740): on a phone the Flow Timeline's head wraps (title, three figures,
     two rows of choices, about 200 px) and its 30 % of the column left the chart 8 px, its legend (Net buy, Net sell,
     Cumulative) under the screen's foot with no way to reach it. On a phone the panel keeps its share (the price chart
     keeps its height) and scrolls inside itself: its chart is at least the legend's band and an 86 px plot
     (`--flow-wrap-min`, set with the band above; terminal.css), the head scrolls away above it. On a desktop nothing changes (the chart fits). */
  const avail = () => Math.max(1, mainCol.clientHeight - 46);
  const maxFlow = () => Math.max(flowMin(), mainCol.clientHeight - CHART_MIN - (ctx.extraFlowHeight?.() || 0));   // EXEC-TERMINAL-ASSETS: below them, the asset Flow Timelines
  const saveFlowH = (h: number) => FIT ? store.set('ml.flow.ratio', (h / avail()).toFixed(4)) : store.set('ml.flow.h', String(h));
  const setFlowH = (h: number, save = true) => {
    h = Math.round(Math.max(flowMin(), Math.min(maxFlow(), h)));
    mainCol.style.setProperty('--flow-h', h + 'px');
    grip.setAttribute('aria-valuemin', flowMin()); grip.setAttribute('aria-valuemax', maxFlow()); grip.setAttribute('aria-valuenow', h);
    if(save) saveFlowH(h);
    return h;
  };
  const fitFlowH = () => setFlowH(Math.min(FLOW_MAX, avail() * (Number(store.get('ml.flow.ratio')) || flowRatio())), false);
  if(FIT){ fitFlowH(); new ResizeObserver(() => { if(!drag) fitFlowH() }).observe(mainCol) }
  else setFlowH(Number(store.get('ml.flow.h')) || FLOW_MAX, false);
  ctx.refitFlow = () => { if(FIT) fitFlowH(); else setFlowH(flowPanel.getBoundingClientRect().height, false) };   // EXEC-TERMINAL-ASSETS
  let drag: { y: number; h: number; el: HTMLElement } | null = null;
  const startDrag = (e: any) => {
    if(e.button !== undefined && e.button !== 0) return;
    if(mainCol.classList.contains('flow-collapsed')) return;
    // 3e (the 3e checker TL-3): a locked Flow Timeline is a head only: it never drags nor stores a height
    if(document.body.classList.contains('locked-broker')) return;
    if(e.target.closest('.flow-filters, button, input, select, a, label')) return;     // never hijack the filters / toggles
    drag = { y:e.clientY, h:flowPanel.getBoundingClientRect().height, el:e.currentTarget };
    drag.el.setPointerCapture(e.pointerId); mainCol.classList.add('dragging'); e.preventDefault();
  };
  const moveDrag = (e: PointerEvent) => { if(drag) setFlowH(drag.h + (drag.y - e.clientY), false) };          // drag up = taller panel
  const endDrag = (e: PointerEvent) => {
    if(!drag) return;
    try{ drag.el.releasePointerCapture(e.pointerId) }catch(_){}
    drag = null; mainCol.classList.remove('dragging');
    saveFlowH(Math.round(flowPanel.getBoundingClientRect().height));
  };
  [grip, $('flowHead')].forEach((el: HTMLElement) => { el.addEventListener('pointerdown', startDrag); el.addEventListener('pointermove', moveDrag);
    el.addEventListener('pointerup', endDrag); el.addEventListener('pointercancel', endDrag);
    el.addEventListener('dblclick', (e: any) => { if(!e.target.closest('.flow-filters, button, input, select, a, label') && !document.body.classList.contains('locked-broker')) setFlowH(FIT ? Math.min(FLOW_MAX, avail() * flowRatio()) : FLOW_MAX) }) });
  grip.addEventListener('keydown', (e: KeyboardEvent) => {
    const cur = flowPanel.getBoundingClientRect().height;
    if(e.key === 'ArrowUp'){ setFlowH(cur + 16); e.preventDefault() }
    else if(e.key === 'ArrowDown'){ setFlowH(cur - 16); e.preventDefault() }
    else if(e.key === 'Home'){ setFlowH(flowMin()); e.preventDefault() }
    else if(e.key === 'End'){ setFlowH(maxFlow()); e.preventDefault() }
  });

  return { recomputeFlow, mainCol, axisW };
}

/* collapse / expand the Flow Timeline (keeps its header: title + totals), then the first draw — the reference runs
   this after the Events block */
export function finishFlow(ctx: Ctx, flow: ReturnType<typeof initFlow>) {
  const { chart, flowChart } = ctx, { recomputeFlow, mainCol, axisW } = flow;
  const pushRange = ctx.pushRange, syncAxisWidths = ctx.syncAxisWidths;
  const collapseBtn = $('flowCollapse');
  function setCollapsed(on: boolean, save = true) {
    mainCol.classList.toggle('flow-collapsed', on);
    collapseBtn.setAttribute('aria-expanded', String(!on));
    const t = on ? 'Expand Flow Timeline' : 'Collapse Flow Timeline';
    collapseBtn.setAttribute('aria-label', t); collapseBtn.title = t;
    if(save) store.set('ml.flow.collapsed', on ? '1' : '0');
    if(!on) ctx.drawFlowCum?.();                            // RF44: the line's points wait while it is folded
    // the main chart grows / shrinks with the panel; re-sync the shared time range and axis widths afterwards
    requestAnimationFrame(() => requestAnimationFrame(() => { try{ pushRange(chart, flowChart); syncAxisWidths() }catch(_){} }));
  }
  collapseBtn.addEventListener('click', () => { autoFolded = false; setCollapsed(!mainCol.classList.contains('flow-collapsed')) });
  /* U1: on a short screen (a frame under FOLD_BELOW, 700 px since UD496 B) the Flow Timeline starts folded until the user opens it
     (remembered); UD496 B: unless the head's pin is on (data/flowFold.ts, per browser) */
  const pinBtn = document.getElementById('flowPin');
  const pinned = () => store.get(PIN_KEY) === '1';
  const showPin = () => { if(!pinBtn) return; const on = pinned();
    pinBtn.setAttribute('aria-pressed', String(on));
    const t = on ? 'Pinned open: the Flow Timeline does not fold by itself on a short screen (click to unpin)' : 'Pin open: keep the Flow Timeline from folding by itself on a short screen';
    pinBtn.title = t; pinBtn.setAttribute('aria-label', t) };
  let autoFolded = startsFolded(store.get('ml.flow.collapsed'), pinned(), document.documentElement.classList.contains('fit'), innerHeight);
  if(autoFolded) setCollapsed(true, false);
  autoFolded = autoFolded && store.get('ml.flow.collapsed') === null;          // folded by the rule, not by the user's stored choice
  showPin();
  /* the pin: on, the rule never folds it (a fold the rule made now opens; the user's own fold stays); off, the rule applies at
     the next start. Neither is a fold choice of the user's, so `ml.flow.collapsed` (a layout setting) is not written */
  if(pinBtn) pinBtn.onclick = () => {
    if(pinned()) store.remove(PIN_KEY); else { store.set(PIN_KEY, '1'); if(autoFolded && mainCol.classList.contains('flow-collapsed')) setCollapsed(false, false) }
    autoFolded = false; showPin();
  };

  recomputeFlow();
  pushRange(chart, flowChart);
  const settle = () => { pushRange(chart, flowChart); syncAxisWidths(); syncAxisWidths() };
  // The shared axis width only ever grew, so a one-off wide label left a big empty gutter on the right.
  // Re-measure the right axis from its real labels once, so the gutter fits the text.
  const built = lifeId(), gone = () => built !== lifeId();       // the page built again meanwhile: these charts are gone
  const refit = async () => {
    if(gone()) return;
    ctx.fitSides?.(); axisW.right = 0; const o = { rightPriceScale:{ minimumWidth:0 } };
    [chart, flowChart, ...(ctx.extraFlowCharts?.() || [])].forEach(c => c.applyOptions(o));
    await nextFrame(); if(!gone()) syncAxisWidths(); await nextFrame(); if(!gone()) syncAxisWidths();
  };
  /* ERRORS M1080: before the page is shown (app/firstView.ts), so the time axis is not a few pixels narrower a moment after;
     a build in place, on the screen already, does both at the times it always did */
  if(!beforeView(() => { settle(); return refit() })) { setTimeout(settle, 60); setTimeout(refit, 200) }
}
