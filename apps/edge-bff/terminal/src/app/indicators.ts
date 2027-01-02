/* INDICATOR ENGINE — one schema per indicator, everything else is generic (reference lines 2965-3555).
   Two kinds of definitions share the legend row, settings dialog, persistence and remove menu:
     1. Registry indicators (53): built from the registry JSON (= the "Technical Indicators 53" workbook).
        Calculations live in the calculation module (src/calc/indicators.ts, spec INDICATOR_SPEC.md).
     2. Flow indicators (Net Buy Flow, Net Buy Flow (Line)): hand-written schema (inputs[], style[], compute, title).
   Backend: window.marketLabIndicators.export() / import() carry the saved list as JSON.
   Ported line for line; closure values the reference reassigns are read from ctx. */
import { DATE_LABEL } from '../data/axisPills';
import { floatAt } from '../ui/floatPlace';
import { closeBrokerAdd, openBrokerAdd, refreshBrokerAdd } from '../ui/brokerAdd';
import { confirmBox } from '../ui/dialogs';
import { hasAlertKind, undrawn } from './alertModel';
/* ERRORS E2-03 (the re-check of 2026-12-18): "Add alert on …" only on an indicator with an output an alert can read (its kinds
   in shared/alert-output-kinds.json): Loaders (FL51, FL52) and the lab Chart Patterns (I68) have none */
const alertable = (inst: any) => !inst.def.noAlert && !!(inst.def.reg || inst.def.flow) && hasAlertKind(inst.def.reg?.id ?? inst.def.flowId ?? inst.def.id, !!inst.def.flow) && !inst.def.served?.(inst.params);   // UD664: a served display has no output an alert reads
import { A_MARK } from './autoMark';
import { DEFAULTS, DRAWINGS, F, SAYS, isN } from '../calc/indicators';
import '../calc/edgeIndicators';      // I61-I68 in the same tables
import { eyeSvg, initFlowIndicators } from './flowIndicators';
import type { Ctx } from './context';
import { floatDialog } from '../ui/floatDialog';
import { isAside, markFloating } from '../ui/aside';
import * as spec from '../data/specFormat';
import { $, chartNote, labelOf, nfCompact, rupiah, store, visibleBars } from './context';
import { besideView, betweenFrames, drawOnce, holdView, viewWaits, whenShown, nextFrameOnce } from './firstView';
import { setOptions, setPoints } from './seriesPoints';
import { keyedMarkers } from '../data/chartTime';
import { bandHooks } from './bandHooks';
import { derivHooks } from './derivHooks';
import { putMarks } from './signMarks';
import { StructurePrim } from './structureMarks';
import { BarDots, DOT_INK, DOT_KEY } from './barDots';
import { BarWords } from './barWords';
import { priceText } from '../data/priceText';
import { DashLine } from './dashLine';
import { ColorBoxHost, lineOptions, mix, LINE_STYLE_KEYS, type LineStyleKey } from './colorPicker';
import { dayWords, isIntraday, isYearDefault, onCandles, periodsPerYear, tfLabel, UNIT, type Timeframe } from '../data/timeframe';
import { lookRead, paramsKept, paramsRead, styleDiff } from '../data/savedLook';
import { readParams } from '../data/unreadParams';
import { titleParts } from '../data/titleParts';
import { stackLabels } from '../data/labelStack';
import { LoadersPaint, lvCard } from './loadersPaint';
import { openBoxMenu } from '../ui/boxMenu';
import { GROUPS_MAX, GROUP_COLORS, groupName, groupsOf, holdColors, releaseColors, withGroup } from '../data/loadersView';
import { closeKey, sessionEnds, type FrameBars, type MtfInput } from '../calc/mtf';
import { frameRows } from '../data/live';
import { SETTLE, cutOf, settled, unsettledAt } from '../calc/settle';
import { sumOverDays } from './flow';
import { SPLIT_INK, badgeInk, withPicked } from '../data/brokerAgg';
import { addBroker, autoOff, convertFrozen, dropBroker, dropSide, growList, growOf, growParams, keepBroker, unkeepBroker, repick, sameList, setBrokers, drawnList, type GrowList } from '../data/invPick';
import { sortClick } from '../../../shared/table-sort';
import { LOWER_TF, lowerTfWords } from '../../../shared/lower-tf';
import { abbreviationsOf, optionWords, paramLabel, valueWords } from '../../../shared/param-words';
import { boundPairs, maxOf, NO_MAX, readField } from '../data/fieldNote';
import { candlesNeeded, firstAt } from '../data/historyNeed';
import { equalGaps } from '../../../shared/table-fit';
import { longDay } from '../ui/calendar';
import { fits, inputsOf, lacking, needsOf, restoreList, withParked, type Input } from '../data/inputs';
import { mergeSaved } from '../data/savedList';
import { newPaneId } from '../data/drawingsApi';
import { AxisNames, LANE_NAMES, RowNames, StripSeries, STRIP_PANE_PX } from './stripSeries';
import * as Heat from './heat';
import { refusedAs, volatileMarket, volatileStock, type Refused, type VolatileMarket, type VolatileStock } from '../data/volatile';
import { followPointer, viewFollower } from './viewFollow';
import { BOX_GAP_X, BOX_M, BOX_MIN_H, BOX_MIN_W, NARROW_MIN_H, NARROW_SHARE, defaultSpot, sideOf, wholeRows, type BoxMetrics, type Rect } from './boxPlace';
import { numberFormat } from '../data/intlCache';
import { readNumText } from '../data/numText';
import { plotKeyOf } from '../data/plotKey';
import { snapBox, snapTo } from '../data/pixelSnap';
import { drawnColors } from '../data/drawnColors';
import { paleOf, paletteSource } from '../data/palette';
import { migrateSaved } from '../data/migrateSaved';
import { groupState, hiddenSet, migrateParams, quickChoices, quickOf, quickValue, setTypes, shownCount, titleValue, typesOf } from '../data/typeChoice';
import { lifeId, onEnding } from './life';
import { LINE_NEAR, lineDistance, type Pt } from '../data/lineHit';
import { measured, offThread, refuse, runOff } from './offCompute';
import { hold, letGo, mineFrom, mineOf, mineText, type PanelName } from '../ui/panelHold';
import { BROKER_COLORS, brokerColor } from '../data/brokerColors';
import { typedPicker, typedSummary } from './brokerTypePicker';
import { cpAxis, cpHit, cpPaint, cpTargetWord } from './cpDraw';
import { CP_CHIP_ICON, CpHideUi, CpHover, closeHiddenList, cpDates, cpEntry, cpHiddenOf, cpHide, cpLock, cpLockedOf, cpNextSels, cpScope, cpShow, hiddenListOpen, openHiddenList } from './cpHide';
import { entryLabel, isTyped, parseEntry, typeOfInvestors } from '../../../shared/broker-entries';
import { giveRoom, PANE_TOP, paneTop } from './paneRoom';
import { refTestWords } from '../../../shared/alert-words';
import { REF_TESTS } from '../calc/flow';
import { phoneHooks } from './phoneMode';
/** an open dialog (a window, the indicator dialog's shown backdrop, any shown dialog): Escape is the dialog's then */
const OPEN_DIALOG = '.fw, .idlg-back:not([hidden]), [role="dialog"]:not([hidden])';
/** the brokers highlighted as the last build ended, and its ticker and timeframe (the page built again for a live candle takes them) */
let hlAt: { of: string; codes: string[] } = { of:'', codes:[] };

export function initIndicators(ctx: Ctx) {
  const { L, chart, ohlc, volume, N, closes, BOARDS, INVESTORS, allBrokers, makeFilter, IND_REG, Ind, volCtl, Hist, displayHooks, tipHooks } = ctx;
  /* EXEC-FL-UPDATE: the brokers' names for box A (they arrive with the broker data; codes alone before) */
  let brokerNames: Record<string, { name: string; cls?: string | null }> = {};
  ctx.M.brokerInfo?.then((v: any) => { brokerNames = v || {} }, () => {});
  const NF = numberFormat('en-US', { minimumFractionDigits:2, maximumFractionDigits:2 });
  const PALETTE = ['#171717', '#f5a623', '#7928ca', '#12a594', '#d6409f', '#0070f3', '#f23645', '#8f8f8f', '#089981'];
  const LINE_STYLES = { Solid:L.LineStyle.Solid, Dashed:L.LineStyle.Dashed, Dotted:L.LineStyle.Dotted };
  /* the indicators' colours on the chart, for every colour box (the compare lines' box reads them too: checker S-6): only
     those drawn now (its re-check: data/drawnColors.ts), read when a box opens */
  ctx.indicatorColors = () => list.flatMap(i => drawnColors(i, { inst:drawn(i), part:pt => partShown(i, pt) }, STATE_COLORS));
  /* an output's stored opacity (0-100) and line style, a value the box does not offer read as the default (checker S-8) */
  /* the area between two lines: its own colour once the user picks one (D25), else its first line's */
  const fillColor = (inst: any): string => inst.style.fill.color || inst.style.out[inst.def.fill[0]].color;
  const opacityOf = (s: any) => { const v = Number(s?.opacity ?? 100); return Number.isFinite(v) ? Math.max(0, Math.min(100, v)) : 100 };
  const lineStyleOf = (s: any): LineStyleKey => (LINE_STYLE_KEYS as readonly string[]).includes(s?.lineStyle) ? s.lineStyle : 'Solid';
  const UP = '#089981', DOWN = '#f23645', axisInk = () => (chart.options() as any).layout?.textColor || '#191919';
  /* UD665 ("hijau dan merahnya di smooth", the tone "Lembut" of the mockup): a block's ink, the pair's own soft tones; a colour
     the user chose, lighter by the same share */
  const softInk = (hex: string): string => { const own: Record<string, string> = { [UP]:'#63c2ab', [DOWN]:'#f2909a' }; if(own[hex] || !/^#[0-9a-f]{6}$/i.test(hex)) return own[hex] || hex;
    return '#' + [1, 3, 5].map(k => { const c = parseInt(hex.slice(k, k + 2), 16); return Math.round(c + (255 - c) * .4).toString(16).padStart(2, '0') }).join('') };
  const alpha = (hex, a) => { if(a >= 1 || !/^#[0-9a-f]{6}$/i.test(hex)) return hex; const n = parseInt(hex.slice(1), 16); return `rgba(${n >> 16},${n >> 8 & 255},${n & 255},${a})` };

  /* ---- registry indicators ---- */
  const BARS = { O:ohlc.map(b => b.open), H:ohlc.map(b => b.high), L:ohlc.map(b => b.low), C:ohlc.map(b => b.close), V:volume.map(v => v.value), T:ohlc.map(b => b.time) };
  /* EXEC-INTRADAY-FEATURES C4 (user 2026-11-01, "3A"): an indicator the registry defines on daily bars only (its
     `timeframe` input offers just 1D, e.g. Average Daily Range) is computed on the daily sessions on an intraday chart and
     drawn like the Flow: an earlier day's value on its candles, the latest day's from its last candle */
  const DAY = ctx.M.intraday;
  const DAILY_BARS = DAY && { O:DAY.daily.map(r => r.o), H:DAY.daily.map(r => r.h), L:DAY.daily.map(r => r.l), C:DAY.daily.map(r => r.c),
    V:DAY.daily.map(r => r.v ?? 0), T:DAY.days };
  const dailyOnly = r => (r.params || []).some(q => q.k === 'timeframe' && Array.isArray(q.opts) && q.opts.length === 1 && q.opts[0] === '1D');
  const onTheCandles = o => { const out = {}; for(const k of Object.keys(o)) out[k] = Array.isArray(o[k]) ? onCandles(o[k], DAY.dayOf) : o[k]; return out };
  const smart = v => { const a = Math.abs(v); return a === 0 ? '0' : a < .01 ? v.toExponential(2) : a < 1e4 ? v.toFixed(2) : nfCompact.format(v) };
  /* number format follows the workbook's Y-axis unit, so a new unit only needs a rule here */
  /* EDGE Design Spec v1.2 section 6 (user 2026-11-01): indicator 1 decimal, en-US, minus U+2212 (data/specFormat.ts) */
  const unitFormat = unit =>
    /* ERRORS M1413 (B2-F4): a percent first, whatever else its unit says (Historical Volatility: "formula defined percent or fraction") */
    /^percent|percent_or|or_percent/.test(unit) ? { fmt:spec.pctLevel, minMove:.01 } :
    /formula_defined|per_volume/.test(unit) ? { fmt:v => spec.smart(v, 2), minMove:1e-8 } :
    /volume/.test(unit) ? { fmt:spec.compact, minMove:1 } :
    /^ratio/.test(unit) ? { fmt:v => spec.smart(v, 2), minMove:.001 } :
    { fmt:spec.indicator, minMove:.01 };
  /* An anchored average needs several bars per period. Bars per anchor period are derived from the bar spacing,
     so on daily bars "Session" (= one bar) is replaced as default by the first period that holds >= 10 bars (Month). */
  const BAR_DAYS = (() => { const g = []; for(let i = 1; i < Math.min(60, ohlc.length); i++) g.push((Date.parse(ohlc[i].time) - Date.parse(ohlc[i - 1].time)) / 864e5); g.sort((a, b) => a - b); return g[g.length >> 1] || 1 })();
  const PERIOD_DAYS = { Session:1, Week:7, Month:30.4, Quarter:91.3, Year:365.25, Decade:3652.5, Century:36525 };
  const barsIn = o => PERIOD_DAYS[o] / BAR_DAYS * (5 / 7);            // trading bars, 5 per calendar week
  const fitAnchor = q => {
    if(!q.opts || !q.opts.every(o => o in PERIOD_DAYS) || barsIn(q.def) >= 10) return q.def;
    return q.opts.find(o => barsIn(o) >= 10) || q.def;
  };
  /* ERRORS M1408: a parameter whose default follows the candles (the periods of a year behind an annualised figure): the
     default of this chart's timeframe, worked out here at every build and never written into the registry, which every
     build shares. `byTf`: whether a value is one of these defaults (data/savedLook.ts: such a value is not saved, and in a list
     saved before that it is read as the default, not as the user's choice) */
  const tfDefault = (q): { def: number; byTf: (v: unknown) => boolean } | null => q.k !== 'annualization_periods' ? null
    : { def:periodsPerYear((ctx.M.tf || 'D') as Timeframe, ctx.M.intraday?.barsPerYear, ctx.M.market?.daysPerYear), byTf:v => isYearDefault(v, ctx.M.yearBars, ctx.M.market?.daysPerYear) };
  const ORDER_KEYS = [['fast_length', 'middle_length', 'slow_length'], ['short_length', 'long_length']];
  const LABEL = k => k.replace(/_/g, ' ').replace(/^./, c => c.toUpperCase());
  /* ERRORS M1413 (B2-F12): the registry's parameter labels and choices in words (shared/param-words.ts) */
  const ABBR = abbreviationsOf(IND_REG as any[]);
  /* ERRORS M1413 (B2-F8): a rupiah range per share traded is a number like 2.78e-7; it is read per million shares, the
     value itself and the indicator's own scale parameter untouched: only while that scale is 1, else the user's own scale stands */
  const PER_SHARES = 1e6;
  const perMillion = (r, p) => r.unit === 'range_per_volume' && (r.params || []).every(q => !/scale/.test(q.k) || Number(p?.[q.k] ?? q.def) === 1);
  /* EXEC-PINE-INDICATORS UD33 option B (user 2026-11-24: "UD33: Alpha KAMA --> ok pakai opsi B"): an indicator with a
     settle rule (calc/settle.ts SETTLE, registered with its formula) is drawn only from the bar where the start of its
     data no longer matters, measured on this chart's bars and the indicator's parameters at every recompute: the outputs
     the rule names are empty before it (no line, no mark, no legend value) and the legend says why, in the words of the
     Flow indicators' notes ("Needs N days of history"). The formula's values, the Screener and the Backtest are not
     touched. The second computation leaves out the rule's bars for this timeframe (its `cut`). */
  const TF = String(ctx.M.tf || 'D');
  const settleNote = (runs, i: number, one: string) => {
    const run = unsettledAt(runs, i); if(!run) return '';
    const seen = i - run.from + 1;
    return run.at >= run.to ? `Needs more ${one}s of history to settle (${seen} so far)` : `Needs ${run.at - run.from + 1} ${one}s of history to settle (${seen} so far)`;
  };
  /* EXEC-ALPHA-SMI-MTF F1 (UD252; the user 2026-12-14: "249 A / 250 A"): an indicator whose registry parameters name
     timeframes it reads (`reads_timeframe`, EDGE SMI Multitimeframe's tf1-tf3) gets them beside the chart's bars
     (`bars.mtf`, calc/mtf.ts): the chart's timeframe, when each candle's close is known (a daily candle at its session's
     end, an intraday one at its close held to the session's end, a weekly or monthly one at its last session's end) and
     the bars of each other timeframe, loaded on first ask (data/live.ts frameRows; the daily sessions an intraday chart
     already holds are used as they are). Until a timeframe's bars arrive its line is empty, then the indicator is computed
     again; a timeframe the ticker or the plan does not have stays empty and the legend says so. */
  const MTF_BASE = TF === 'D' ? 'daily' : TF;                // 'W' and 'M' equal no timeframe an indicator reads
  /* an intraday chart's session ends are the latest close of each session over the market's bars of the chart's
     timeframe (IHSG's) and the stock's own, the Backtest's and the Screener's rule (timekey.ts sessionEnds): the
     stock's own until IHSG's bars arrive, asked with the first indicator that reads other timeframes (ERRORS M731,
     rc1215 A4-01: a stock without its last bars of a session made a higher bar known before the market's session end) */
  let MTF_ENDS = isIntraday(TF) ? sessionEnds(TF, BARS.T) : undefined;
  const mtfClose = () => TF === 'D' ? BARS.T.map(d => d + '~') : MTF_ENDS ? BARS.T.map(k => closeKey(k, TF, MTF_ENDS.get(k.slice(0, 10))))
    : BARS.T.map((k, i) => ((ctx.M.endDates || [])[i] || k) + '~');
  let MTF_CLOSE = mtfClose(), mtfMarketAsked = false;
  const mtfMarket = () => {
    if(!MTF_ENDS || mtfMarketAsked || ctx.M.mode !== 'live' || ctx.SYMBOL === 'IHSG') return;
    mtfMarketAsked = true;
    const life = lifeId();
    // a failed ask is asked again with the next indicator computation that reads other timeframes (checker rc1215b B4:
    // it was asked once per page life, so a failure kept the stock's own calendar); nothing to recompute then
    holdView(frameRows('IHSG', TF).then(rows => { if(rows && rows.T.length){ MTF_ENDS = sessionEnds(TF, rows.T, BARS.T); MTF_CLOSE = mtfClose() } return true }, () => { mtfMarketAsked = false; return false })
      .then(ok => { if(ok && life === lifeId()) list.forEach(inst => { if(inst.def.mtf) recompute(inst) }) }));
  };
  const mtfFrames: Record<string, FrameBars | null> = {}, mtfAsked = new Set<string>();
  /* ERRORS M1406 (B2-F16): a read that failed is not "no bars": it is asked again after each of these waits (as the trade flow,
     app/flowIndicators.ts TRADE_AGAIN_MS), then only a reload asks */
  const MTF_AGAIN_MS = [4_000, 15_000, 60_000], mtfFailed = new Map<string, number>();
  if(DAY) mtfFrames.daily = { T:DAY.days, O:DAY.daily.map(r => r.o), H:DAY.daily.map(r => r.h), L:DAY.daily.map(r => r.l), C:DAY.daily.map(r => r.c) };
  const mtfTfs = (r, p) => [...new Set((r.params || []).filter(q => q.reads_timeframe).map(q => String(p[q.k])))] as string[];
  const mtfInput = (tfs: string[]): MtfInput => {
    const frames: Record<string, FrameBars> = {};
    if(tfs.some(tf => tf !== MTF_BASE)) mtfMarket();
    for(const tf of tfs){
      if(tf === MTF_BASE) continue;
      const f = mtfFrames[tf];
      if(f) frames[tf] = f;
      else if(f === undefined && !mtfAsked.has(tf) && ctx.M.mode === 'live'){
        mtfAsked.add(tf);
        const life = lifeId(), again = () => { if(life === lifeId()) list.forEach(inst => { if(inst.def.mtf) recompute(inst) }) };
        const ask = (): Promise<void> => frameRows(ctx.SYMBOL, tf).then(rows => { mtfFrames[tf] = rows; mtfFailed.delete(tf) }, () => {
          const n = (mtfFailed.get(tf) || 0) + 1; mtfFailed.set(tf, n);
          if(MTF_AGAIN_MS[n - 1]) setTimeout(() => { if(life === lifeId()) ask() }, MTF_AGAIN_MS[n - 1]);
        }).then(again);
        holdView(ask());
      }
    }
    return { base:MTF_BASE, close:MTF_CLOSE, ends:MTF_ENDS, frames };
  };
  /** the legend's word for a timeframe the indicator reads and has no bars of (not published or not in the plan; or loading) */
  const mtfNote = (r, p) => {
    const tfs = mtfTfs(r, p).filter(tf => tf !== MTF_BASE), failed = tfs.filter(tf => mtfFailed.has(tf));
    const lost = failed.length ? `${failed.join(' and ')} bars could not be loaded: ${failed.some(tf => MTF_AGAIN_MS[mtfFailed.get(tf)! - 1]) ? 'trying again' : 'reload the page'}` : '';
    return [lost, ...tfs.filter(tf => !mtfFailed.has(tf)).map(tf => mtfFrames[tf] === null || (!(tf in mtfFrames) && ctx.M.mode !== 'live') ? `No ${tf} bars for ${labelOf(ctx.SYMBOL)}` : !(tf in mtfFrames) ? `Loading ${tf} bars` : '')].filter(Boolean).join(' · ');
  };
  function regDef(r) {
    const u = unitFormat(r.unit);
    const settle = SETTLE[r.key], onDays = !!DAY && dailyOnly(r), unitOne = onDays ? 'day' : UNIT[TF].one;
    const mtf = (r.params || []).some(q => q.reads_timeframe);
    const calc = (bars, p) => {
      if(!settle) return onDays ? onTheCandles(F[r.key](bars, p)) : F[r.key](bars, p);
      const { out, runs } = settled(F[r.key], bars, p, settle, r.req || 'OHLC', cutOf(settle, onDays ? 'D' : TF));
      return Object.assign(onDays ? onTheCandles(out) : out, { _settle:runs });     // after onTheCandles: the runs are bars of `bars`
    };
    const params: any[] = readParams(r.key, r.params);            // ERRORS M1412: a parameter the formula does not read is not offered nor named
    const inputs = params.map(q => {
      const base = { key:q.k, label:paramLabel(q.label, ABBR), hint:q.hint, evidence:q.ev, ...(Array.isArray(q.of) ? { of:q.of } : {}), ...(q.group ? { group:q.group } : {}) };
      if(q.type === 'fixed') return { ...base, kind:'fixed', text:q.def === 'none' ? 'No adjustable inputs' : `Uses ${q.def} (fixed)` };
      const tfd = tfDefault(q);
      if(tfd) return { ...base, kind:q.type === 'integer' ? 'int' : 'num', min:q.min ?? 1, max:q.max ?? 1e12, step:q.step || 'any', ...tfd };
      if(q.type === 'integer') return { ...base, kind:'int', min:q.min ?? 1, max:q.max ?? 5000, def:q.def };
      if(q.type === 'number') return { ...base, kind:'num', min:q.min ?? -NO_MAX, max:maxOf(q) ?? NO_MAX, step:q.step || 'any', def:q.def };
      if(q.type === 'boolean') return { ...base, kind:'bool', def:!!q.def };
      /* EXEC-CHART-PATTERNS T-R1: a grouped list of ticks (data/typeChoice.ts), its value the unticked types */
      if(q.type === 'types') return { ...base, kind:'types', def:Array.isArray(q.def) ? q.def : [], reg:q };
      /* T-R2: a choice the registry draws as the dialog's segmented pill (`control` "segment") */
      return { ...base, kind:'select', options:q.opts, labels:Object.fromEntries((q.opts || []).map(o => [o, optionWords(String(o), ABBR)])), def:fitAnchor(q), ...(q.control === 'segment' ? { segment:true } : {}) };
    });
    const fill = r.fill ? (r.fill.match(/(\w+)\s*↔\s*(\w+)/) || []).slice(1) : null;
    return {
      id:r.key, name:r.name, reg:r, multi:true, inputs, style:[], fill:fill && fill.length === 2 ? fill : null,
      /* EXEC-PINE-INDICATORS: areas between two outputs as the source draws them (registry `fills`: {a, b, color, color2?,
         opacity}), each in its own colour, two colours where `color2` is given (a >= b in color, else color2: Alpha
         Extract's cloud between BDO and Signal); they follow the indicator's fill switch. `level` (a parameter's key) in
         place of `b`: the area between `a` and that parameter's level (EXEC-ALPHA-SMI-MTF) */
      fills:Array.isArray(r.fills) && r.fills.length ? r.fills : null,
      /* EXEC-PINE-INDICATORS: a drawing on the price chart beside the outputs (calc/indicators.ts DRAWINGS: labels on
         earlier candles, segments, a level ray, background ranges), in the layers the registry names (`layers`) */
      drawing:DRAWINGS[r.key] ? (p => DRAWINGS[r.key](BARS, p)) : null, layers:Array.isArray(r.layers) && r.layers.length ? r.layers : null,
      pane:r.zone === 'panel' ? 'sub' : r.zone,              // 'overlay' (candle pane, price axis) | 'volume' (volume axis) | 'sub' (own pane)
      format:u.fmt, minMove:u.minMove,
      /* the figure as the legend writes it, and the axis' one, where they are not `format` (perMillion) */
      ...(r.unit === 'range_per_volume' ? { words:(p, v) => perMillion(r, p) ? `${spec.smart(v * PER_SHARES, 2)} per 1M shares` : u.fmt(v), axisFmt:(p, v) => u.fmt(perMillion(r, p) ? v * PER_SHARES : v) } : {}),
      compute:p => mtf ? F[r.key]({ ...BARS, mtf:mtfInput(mtfTfs(r, p)) } as any, p) : calc(onDays ? DAILY_BARS : BARS, p),
      /* EXEC-REFINE-17DEC RF49 (UD513 A, ERRORS M1012): the same computation as a job for the Web Worker (calc/computeJob.ts),
         and what the page does with its answer (a daily-only indicator's values put on the candles, a settle rule's runs kept),
         for a computation that is expected to hold a frame (app/offCompute.ts) */
      job:p => {
        const daily = onDays && !mtf;
        return { key:r.key, params:p, bars:daily ? DAILY_BARS : BARS, ...(daily ? { drawBars:BARS } : {}), ...(mtf ? { mtf:mtfInput(mtfTfs(r, p)) } : {}),
          ...(settle && !mtf ? { settle:{ need:r.req || 'OHLC', cut:cutOf(settle, onDays ? 'D' : TF) } } : {}), drawing:!!DRAWINGS[r.key] };
      },
      answer:a => { const out = onDays && !mtf ? onTheCandles(a.out) : a.out; return settle && !mtf ? Object.assign(out, { _settle:a.runs }) : out },
      ...(mtf ? { mtf:true, note:(_i: number, _raw, p) => mtfNote(r, p), noteOuts:r.outs.map(o => o.k) } : {}),
      /* UD33 option B: why the outputs the rule names are empty on bar i (the display bar, its Offset taken back); shown
         beside the other outputs' values too (EMA X), only while one of those outputs is switched on (noteOuts) */
      ...(settle ? { note:(i: number, raw, _p, off = 0) => settleNote(raw?._settle, onDays ? DAY.dayOf[i - off] : i - off, unitOne), noteOuts:settle.hides } : {}),
      /* ERRORS M1407 (B1-F8, B2-F9): any other indicator on a candle before its first value says how much history it needs, as
         the Flow indicators do; where no candle has a value yet, the need is asked of the formula (data/historyNeed.ts) */
      ...(!mtf && !settle ? { note:(i: number, raw, p, off = 0) => {
        const keys = r.outs.filter(o => o.r !== 'state' && o.r !== 'marker').map(o => o.k), day = (k: number) => onDays ? DAY.dayOf[k] : k, at = i - off;
        if(!raw || !keys.length || at < 0) return '';
        const f = firstAt(raw, keys), seen = day(at) + 1, need = f >= 0 ? day(f) + 1 : candlesNeeded(r.key, p, keys, bars => F[r.key](bars as any, p));
        return need > seen ? `Needs ${spec.num(need, 0)} ${unitOne}s of history (${spec.num(seen, 0)} so far)` : '';
      } } : {}),
      validate:p => {                                          // "fast < (middle <) slow", "short < long" — derived from the parameter names
        for(const keys of ORDER_KEYS){
          const have = keys.filter(k => k in p);
          for(let a = 0; a < have.length - 1; a++) if(!(p[have[a]] < p[have[a + 1]])) return `${LABEL(have[a])} must be smaller than ${LABEL(have[a + 1]).toLowerCase()}.`;
        }
        // ERRORS M1412 (B2-F18): the lower of two bounds below the upper one (data/fieldNote.ts boundPairs)
        const name = (k: string) => inputs.find(x => x.key === k)?.label || LABEL(k);
        for(const [lo, hi] of boundPairs(Object.keys(p))) if(!(p[lo] < p[hi])) return `${name(lo)} must be smaller than ${name(hi)}.`;
        return '';
      },
      // "RSI (14, close)" (Design Spec v1.2); the smoothing settings only while a smoothing line is shown (titleParams); a
      // list of ticks as "N of M", a choice the registry leaves out at one value (`title_omit`) not named then (typeChoice.ts)
      title:(p, shown?: (k: string) => boolean) => spec.titled(r.short, spec.titleParams(params, shown).map(q => valueWords(titleValue(q, p[q.k]), ABBR))),
      /* an indicator with a sentence of its own (calc/indicators.ts SAYS): its name alone, then what it says, and none of its settings' numbers */
      ...(SAYS[r.key] ? { title:() => r.short, noteOnly:true, noteAlways:true, noteClass:'dv-note', note:(i: number, raw) => SAYS[r.key](raw, i, priceText).slice(0, document.documentElement.classList.contains('ind-narrow') ? 1 : undefined) /* a phone has room for what it is; the prices stand on their chips */.map((x, k) => { const tag = k ? 'span' : 'b'; return x.ink ? `<${tag} style="color:var(--${x.ink === 'up' ? 'green' : x.ink === 'down' ? 'red' : 'text'})">${x.t}</${tag}>` : x.t }).join(' · ') } : {})
    };
  }
  /* UD664: an entry with a served display (app/heat.ts). In the public build the entry is that display; in the lab build it is
     the original with the display beside it, chosen by the setting Display (the original first: the admin's charts stay as they are) */
  const HEAT_ENDS: string[] = isIntraday(TF) ? [] : BARS.T.map((d, i) => String((ctx.M.endDates || [])[i] || d).slice(0, 10));
  const heat: { market: VolatileMarket | null; stock: VolatileStock | null; state: Record<'market' | 'stock', 'idle' | 'loading' | 'ready' | Refused> } =
    { market:null, stock:null, state:{ market:'idle', stock:'idle' } };
  const HEAT_AGAIN_MS = [4_000, 15_000, 60_000];             // as the trade flow (ERRORS M1406): a failed read is asked again, then only a reload asks
  const wantHeat = (what: 'market' | 'stock', tries = 0) => {
    if(!(heat.state[what] === 'idle' || (heat.state[what] === 'failed' && tries)) || ctx.M.mode !== 'live' || !HEAT_ENDS.length) return;
    heat.state[what] = 'loading';
    const life = lifeId(), then = () => { if(life === lifeId()) list.forEach(inst => { if(inst.def.served?.(inst.params)) recompute(inst) }) };
    holdView((what === 'market' ? volatileMarket().then(m => { heat.market = m }) : volatileStock(ctx.SYMBOL).then(s => { heat.stock = s })).then(() => { heat.state[what] = 'ready'; then() },
      e => { heat.state[what] = refusedAs(e); then(); const wait = heat.state[what] === 'failed' ? HEAT_AGAIN_MS[tries] : undefined; if(wait) setTimeout(() => { if(life === lifeId()) wantHeat(what, tries + 1) }, wait) }));
  };
  const heatNote = (p, i: number): string => {
    const what = Heat.isStockView(p) ? 'stock' : 'market', st = heat.state[what], through = heat[what]?.through;
    return !HEAT_ENDS.length ? 'On daily, weekly and monthly charts only' : ctx.M.mode !== 'live' ? 'Needs live data' : st === 'missing' ? `Not measured for ${labelOf(ctx.SYMBOL)}` : st === 'locked' ? 'Not in your plan'
      : st === 'failed' ? 'Could not be loaded: trying again' : st !== 'ready' ? 'Loading' : through && HEAT_ENDS[i] > through ? `Updated after the close (through ${dayWords(through)})` : 'Not measured yet';
  };
  function servedDef(r) {
    const face = r.served === true ? r : { ...r, ...r.served }, own = r.served === true ? null : regDef(r), base = regDef({ ...face, outs:Heat.ALL_OUTS });
    const temp = (p: any) => !own || p?.display === Heat.TEMPERATURE, one: any = { kind:'select', options:[Heat.ORIGINAL, Heat.TEMPERATURE], labels:{}, key:'display', label:'Display', def:Heat.ORIGINAL };
    const def = { ...base, reg:own ? { ...r, info:`${r.info} ${Heat.TEMPERATURE}: ${face.info}`, outs:[...r.outs, ...Heat.ALL_OUTS] } : { ...face, outs:Heat.ALL_OUTS }, job:undefined, noteOuts:undefined, served:temp,
      outsOf:p => temp(p) ? Heat.outsOf(p) : r.outs, rangeOf:(p, lo, hi) => temp(p) ? Heat.rangeOf(p, lo, hi) : null, guideStyleOf:p => temp(p) ? face.guideStyle : r.guideStyle,
      title:(p, shown) => temp(p) ? `${r.short} · ${Heat.isStockView(p) ? labelOf(ctx.SYMBOL) : 'Market'}` : own!.title(p, shown), format:v => own ? own.format(v) : Heat.shareWords(v), validate:p => temp(p) ? '' : own!.validate(p),
      note:(i, raw, p, off = 0) => temp(p) ? heatNote(p, i - off) : own!.note?.(i, raw, p, off) ?? '',
      compute:p => { if(!temp(p)) return own!.compute(p); const stock = Heat.isStockView(p); wantHeat(stock ? 'stock' : 'market');
        const ends = HEAT_ENDS.length ? HEAT_ENDS : BARS.T.map(() => ''); return stock ? Heat.stockValues(heat.stock, ends) : Heat.marketValues(heat.market, ends) } };
    if(own) def.inputs = [one, ...base.inputs.map(q => ({ ...q, when:temp })), ...own.inputs.map(q => ({ ...q, when:p => !temp(p) }))];
    return def;
  }
  /* EXEC-DQ-COLORS: a quadrant code's colour, the user's own (style) first, else the definition's (a flat part grey) */
  const quadColor = (s: any, o: any, v: number) => (v >= 0 && v < 4 && s?.quad?.[v]) || o.quad[v] || '#8f8f8f';
  /* a bar's colour at index k of its registry palette: the user's (the first two are the style's colours, a longer palette's
     own list is `pal`), else the palette's. The chart, the legend and the Style tab read this one rule (ERRORS M1405, M1413) */
  /* `twoTone` (UD1121): a bar of one colour, full beyond its line and pale within it; the user's own colour is the full one, its pale is made of it */
  const palInk = (s: any, o: any, k: number): string => o.twoTone ? (own => k ? own || o.palette[1] : own ? paleOf(own) : o.palette[0])(s.color && s.color !== o.colors?.[0] ? s.color : null) : (o.paletteFixed ? null : s.pal?.[k] ?? (k === 0 ? s.color : k === 1 ? s.color2 : null)) || o.palette[k];
  /* default look per output, from its renderer / visual role / colour rule */
  function regStyle(def, base) {
    const r = def.reg, out = {}; let n = 0;
    r.outs.forEach(o => {
      if(o.r === 'state') return;
      const s: any = { on:o.vis || /bands_mode/.test(o.cond), width:o.w || 2 };
      if(o.color) s.color = o.color;                                    // fixed by the definition (FL23: the inventory colours)
      if(o.lineStyle) s.lineStyle = o.lineStyle;                        // UD185: a line the definition dashes (FL34's band)
      if(o.opacity) s.opacity = o.opacity;                              // D25: the deviation bands, lighter than their line
      if(o.quad) s.quad = o.quad.slice(0, 4);                           // EXEC-DQ-COLORS: FL49's four quadrant colours, editable
      else if((o.r === 'histogram' && !o.lineInk) || o.r === 'strip' || o.r === 'cells' || o.r === 'blocks') { s.color = UP; s.color2 = DOWN; if(/optional_state/.test(o.rule)) s.states = true }
      else if(o.r === 'segmented_line' || o.r === 'dots') { s.color = UP; s.color2 = DOWN }
      else if(o.role === 'signal_line') s.color = base === '#f5a623' ? '#d6409f' : '#f5a623';
      else if(o.role === 'center_line') s.color = base === '#f5a623' ? '#d6409f' : '#f5a623';
      else if(o.r === 'marker') s.color = UP;
      else if(/(^|_)(plus|up|buy)(_|$)/.test(o.k)) s.color = UP;
      else if(/(^|_)(minus|down|sell)(_|$)/.test(o.k)) s.color = DOWN;
      else if(o.role === 'boundary_line') s.color = base;
      /* EXEC-TERMINAL-INV-UI: a broker line (FL23, FL51, FL52: b1..b10) keeps its definition's colour, the colour its code
         carries in the box and the panel; the six-colour cycle gave FL23's 1st and 6th line the same ink once it drew 7 */
      else if(o.color && /^b\d+$/.test(o.k)) s.color = o.color;
      else s.color = n++ === 0 ? base : PALETTE[(PALETTE.indexOf(base) + n) % 6];
      /* EXEC-PINE-INDICATORS: colours an indicator brings from its source (Pine), registry `colors` [main, second], set
         last so they win over the renderer's defaults (EDGE Volatile: blue dots, red outside the band) */
      if(Array.isArray(o.colors) && o.colors[0]) { s.color = o.colors[0]; if(o.colors[1]) s.color2 = o.colors[1] }
      /* UD186: a bar in its line's colour has the contrast colour second (orange, or red beside an orange bar); a reference
         line takes a colour its series does not use ("yang penting bisa membedakan antara warna bar dan warna line") */
      if(o.lineInk) s.color2 = s.color === '#f5a623' ? '#e53935' : '#ffa500';
      /* CHK1210-A4-7: nor any other line of the indicator (FL11's Change line is ink too) */
      /* data/flowLook.json: a reference line whose definition gives its colour keeps it */
      if(o.refOf && !(Array.isArray(o.colors) && o.colors[0])) { const used = new Set(Object.values(out).flatMap((m: any) => [m.color, m.color2])); s.color = ['#171717', '#e53935', '#0070f3', '#7928ca', '#00a86b'].find(c => !used.has(c)) || '#171717'; s.width = 1 }
      /* EXEC-FL-SD-REF: a Standard deviation band's lower line takes its upper line's colour (one band, two lines) */
      if(o.bandOf && out[o.bandOf]) s.color = out[o.bandOf].color;
      out[o.k] = s;
    });
    return { out, guides:{ on:r.guides.length > 0 || !!(r.guideParams && r.guideParams.length), levels:r.guides.join(', ') }, fill:{ on:!r.fillOff && (!!r.fill || !!(r.fills && r.fills.length)), opacity:r.fillOpacity ?? 10 }, opacity:100, offset:0,
      ...(Array.isArray(r.layers) && r.layers.length ? { layers:Object.fromEntries(r.layers.map(l => [l.k, l.on !== false])) } : {}) };
  }
  /* EXEC-PINE-INDICATORS (the user 2026-11-23, "A": the labels as TradingView draws them): a label as Pine's
     label.style_label_up / style_label_down, a filled box with its text and a pointer whose tip sits on the bar's price;
     `up` puts the box below the point, `down` above it; `size` as Pine's size.tiny/small/normal/large. Drawn by LabelPrim
     (a registry mark with marker.style 'label') and by DrawingPrim (a drawing's mark with style 'label').
     Checker round 1 (2026-11-23): V1-1/V1-2 the boxes were cut at a pane's edge, the scale made no room for them: every
     label primitive now gives the price scale its labels' prices and the box height as a margin (autoscaleInfo, below)
     and a box is kept inside its pane; V1-9/P-2 only the labels of the visible bars are drawn; P-3 the font and each
     text's width are read once; V1-6 box and pointer are one path (no darker seam when see-through); V1-7 the box sits on
     whole device pixels. */
  const LABEL_SIZES = { tiny:[9, 15], small:[11, 18], normal:[12, 20], large:[14, 24] }, LABEL_P = 5;
  const labelSize = (l: any) => LABEL_SIZES[l.size] || LABEL_SIZES.small;
  let labelFamily = '';
  const labelFont = (px: number) => `600 ${px}px ${labelFamily || (labelFamily = getComputedStyle(document.documentElement).getPropertyValue('--mono').trim() || 'Inter, sans-serif')}`;
  const labelText = new Map<string, { w: number; asc: number; desc: number }>();
  const measureLabel = (c, font: string, text: string) => {
    const k = font + '\u0000' + text; let m = labelText.get(k);
    /* user 2026-12-07 ("Font tidak centered atas bawah"): the ink metrics are measured on the baseline the text is drawn
       on (alphabetic); read on another baseline left in the canvas (an end tag set 'middle'), they put the text 3 px off */
    if(!m) { c.font = font; c.textBaseline = 'alphabetic'; const t = c.measureText(text); m = { w:t.width, asc:t.actualBoundingBoxAscent || 8, desc:t.actualBoundingBoxDescent || 0 }; if(labelText.size > 500) labelText.clear(); labelText.set(k, m) }
    return m;
  };
  /** the chart canvas's own pixel ratio (bitmap over media size) */
  const labelRatio = (t: any) => { let r = { h:1, v:1 }; t.useBitmapCoordinateSpace(({ horizontalPixelRatio, verticalPixelRatio }) => { r = { h:horizontalPixelRatio || 1, v:verticalPixelRatio || 1 } }); return r };
  /** the first label at or after bar `from` (labels sorted by bar) */
  const labelFrom = (labels: any[], from: number) => { let lo = 0, hi = labels.length; while(lo < hi) { const mid = (lo + hi) >> 1; if(labels[mid].i < from) lo = mid + 1; else hi = mid } return lo };
  const sortLabels = (labels: any[]) => (labels || []).slice().sort((x, y) => x.i - y.i);
  function paintLabels(c, labels, ts, series, paneH: number, ratio = { h:1, v:1 }) {
    if(!labels || !labels.length) return;
    const vr = ts.getVisibleLogicalRange(), from = vr ? Math.floor(vr.from) - 2 : -Infinity, to = vr ? Math.ceil(vr.to) + 2 : Infinity;
    /* re-check V1-7: whole pixels of the chart's own canvas (its bitmap ratio), not the window's devicePixelRatio; x and y
       each on their own ratio (re-check 2 NEW-1), and every edge, the right and the bottom too (re-check 3 NEW-1:
       data/pixelSnap.ts) */
    const P = LABEL_P;
    for(let k = labelFrom(labels, from); k < labels.length && labels[k].i <= to; k++) {
      const l = labels[k], x = ts.logicalToCoordinate(l.i), y0 = series.priceToCoordinate(l.price);
      if(x === null || y0 === null) continue;
      const y = y0 + (l.gap ? (l.dir === 'down' ? -l.gap : l.gap) : 0);     // a label on a candle stands clear of its wick
      const [fs, size] = labelSize(l), font = labelFont(fs), m = measureLabel(c, font, l.text), up = l.dir !== 'down';
      const H = snapTo(size, ratio.v), want = up ? y + P : y - P - H;
      const { x:left, y:top, w } = snapBox(x - (m.w + 12) / 2, Math.max(0, Math.min(paneH - H, want)), m.w + 12, size, ratio), joined = top === snapTo(want, ratio.v);
      c.fillStyle = l.bg; c.beginPath();
      (c as any).roundRect ? (c as any).roundRect(left, top, w, H, 3) : c.rect(left, top, w, H);
      // the pointer in the box's own winding, so the two overlap as one shape (nonzero fill: one coat of a see-through colour)
      if(joined) { const b = up ? top + .5 : top + H - .5; c.moveTo(x, y); if(up) { c.lineTo(x + P, b); c.lineTo(x - P, b) } else { c.lineTo(x - P, b); c.lineTo(x + P, b) } c.closePath() }
      c.fill('nonzero');
      c.font = font; c.textBaseline = 'alphabetic'; c.fillStyle = l.fg; c.fillText(l.text, snapTo(x - m.w / 2, ratio.h), top + H / 2 + (m.asc - m.desc) / 2);
    }
  }
  /** a label primitive's part of its price scale: the visible labels' prices, and room for their boxes above (a box over
      its point) and below (a box under it), at most a quarter of the pane (a short panel keeps its line readable) */
  function labelScale(labels, from, to, paneH: number) {
    if(!labels || !labels.length) return null;
    let lo = Infinity, hi = -Infinity, above = 0, below = 0;
    for(let k = labelFrom(labels, Math.floor(from)); k < labels.length && labels[k].i <= to; k++) {
      const l = labels[k], room = labelSize(l)[1] + LABEL_P + 2;
      if(l.price < lo) lo = l.price; if(l.price > hi) hi = l.price;
      if(l.dir === 'down') above = Math.max(above, room); else below = Math.max(below, room);
    }
    if(lo === Infinity) return null;
    const cap = paneH > 0 ? paneH / 4 : 24;
    return { priceRange:{ minValue:lo, maxValue:hi }, margins:{ above:Math.min(above, cap), below:Math.min(below, cap) } };
  }
  class LabelPrim {
    d: any; view: any; chart: any; series: any; req: any; h = 0;
    constructor() { this.d = null; const self = this; this.view = { zOrder:() => 'top', renderer:() => ({ draw:t => self.paint(t) }) } }
    attached(p) { this.chart = p.chart; this.series = p.series; this.req = p.requestUpdate }
    detached() { this.chart = null }
    set(d) { this.d = sortLabels(d); if(this.req) this.req() }
    updateAllViews() {}
    paneViews() { return [this.view] }
    autoscaleInfo(from, to) { return labelScale(this.d, from, to, this.h) }
    paint(target) { if(!this.d || !this.chart) return; const ts = this.chart.timeScale(), ratio = labelRatio(target);
      target.useMediaCoordinateSpace(({ context:c, mediaSize }) => { this.h = mediaSize.height; paintLabels(c, this.d, ts, this.series, mediaSize.height, ratio) }) }
  }
  /* EXEC-PINE-INDICATORS: an indicator's drawing on the price chart (DRAWINGS): segments between two candles (a ray runs
     to the right edge; dashed where the source dashes it) and background ranges over whole candles */
  /* EXEC-CHART-PATTERNS F4 (the user 2026-12-17, mockup v2 and "Gas both."): a drawing's whole chart patterns (Drawing
     `patterns`, the lab module's I68) are painted and hit-tested by app/cpDraw.ts (cpPaint, cpHit; CP82's labels, lines
     and colours there); the card on hover is here. A drawing without `patterns` draws as before. */
  /* a price of a pattern's card: whole rupiah with thousands commas, through the cached formatter (intlCache) */
  const cpNum = (v: number) => numberFormat('en-US', { maximumFractionDigits:0 }).format(Math.round(v));
  const cpEsc = (t: string) => t.replace(/[&<>"]/g, c => ({ '&':'&amp;', '<':'&lt;', '>':'&gt;', '"':'&quot;' } as Record<string, string>)[c]);
  /* `x`, `y` the pointer in the chart element's coordinates; `avoid` the Hide button's box there (CP85, mockup v1: the card
     follows the pointer above and right of it, and goes under the pointer where it would cover the button) */
  function cpTip(prim, g, x: number, y: number, avoid: number[] | null = null) {
    let el = prim.tip; const host = prim.chart.chartElement();
    if(!el) { el = prim.tip = document.createElement('div'); el.className = 'cp-tip'; el.style.cssText = 'position:absolute;z-index:20;pointer-events:none;background:var(--surface,#fff);border:1px solid var(--border,#eaeaea);border-radius:8px;box-shadow:0 4px 16px rgba(0,0,0,.12);padding:8px 10px;font:12px/1.5 Inter,system-ui,sans-serif;color:var(--text,#171717);min-width:190px'; host.style.position = host.style.position || 'relative'; host.appendChild(el) }
    if(g === null) { el.style.display = 'none'; return }
    const p = prim.d.patterns.list.find(q => q.g === g), f = cpNum, pc = (v: number) => (v >= p.info.close ? '+' : '−') + Math.abs((v / p.info.close - 1) * 100).toFixed(1) + '%';
    el.innerHTML = `<div style="display:flex;align-items:center;gap:6px;font-weight:600"><i style="width:8px;height:8px;border-radius:2px;background:${p.color}"></i>${p.name} <span style="color:${p.dir === 1 ? '#089981' : '#e5484d'}">${p.dir === 1 ? '▲' : '▼'}</span></div>`
      + `<div style="color:var(--text-2,#666);margin-bottom:4px">${p.stage}${p.why ? `<br><span class="cp-why">${cpEsc(p.why.charAt(0).toUpperCase() + p.why.slice(1))}</span>` : ''}</div>`
      + (p.lowerTf ? `<div class="cp-ltf"><b>${LOWER_TF}</b> ${cpEsc(lowerTfWords(p.name.replace(/^Potential /, ''), p.boxBars))}</div>` : '')
      + `<div style="display:grid;grid-template-columns:auto auto;gap:0 14px;font-variant-numeric:tabular-nums"><span style="color:var(--text-2,#666)">Breakout</span><b style="text-align:right;font-weight:500">${f(p.info.breakout)}</b>`
      + (p.info.target !== null ? `<span style="color:var(--text-2,#666)">${cpTargetWord(p)}</span><b style="text-align:right;font-weight:500">${f(p.info.target)} <span style="color:${p.dir === 1 ? '#089981' : '#e5484d'}">${pc(p.info.target)}</span></b>` : '')
      + (p.info.inval !== null ? `<span style="color:var(--text-2,#666)">Invalidation</span><b style="text-align:right;font-weight:500">${f(p.info.inval)} <span style="color:var(--text-2,#666)">${pc(p.info.inval)}</span></b>` : '') + '</div>';
    el.style.display = 'block'; const W = host.clientWidth, bw = el.offsetWidth, bh = el.offsetHeight, left = Math.min(W - bw - 70, x + 16);
    let top = Math.max(8, y - bh - 12);
    if(avoid && left < avoid[2] + 6 && left + bw > avoid[0] - 6 && top < avoid[3] + 6 && top + bh > avoid[1] - 6) top = Math.max(8, Math.min(host.clientHeight - bh - 8, y + 22));
    el.style.left = left + 'px'; el.style.top = top + 'px';
  }
  /** what lies over this chart's plot: the legend's rows and its button, and the notes at its top right, in the page's coordinates */
  const overlaid = (): [number, number, number, number][] => [...stage.querySelectorAll('.chart-legend > *, .tf-notes > *')].map(e => e.getBoundingClientRect()).filter(r => r.width > 0).map(r => [r.left, r.top, r.right, r.bottom]);
  class DrawingPrim {
    d: any; views: any[]; chart: any; series: any; req: any; h = 0; w = 0;
    hot = null; sel = null; hits: any[] = []; names = new Map<number, number[]>(); tip = null; esc = null; el = null; onMove = null; onLeave = null; onClick = null; onDown = null;
    /* CP85: the hover's intent, the Hide button and its note, the pointer (the chart element's coordinates), the press, the
       left price axis' width; `cp` what the indicator does with a hidden pattern (refresh sets it) */
    hover: CpHover | null = null; ui: CpHideUi | null = null; ptr: number[] | null = null; down: number[] | null = null; lw = 0;
    cp: { hide(pt: any, focus: boolean): void; lock?(pt: any, on: boolean): void } | null = null; sizeRO: ResizeObserver | null = null; avoid: number[][] = [];
    /* CP92: the patterns selected by clicks (Ctrl+click adds), `sel` the last one (its Hide and Lock buttons); the locked ones
       (their keys kept with the chart, P.locked) are selected whatever the clicks: `sels` is both, read by the painter */
    picked = new Set<number>();
    get lockedG(): Set<number> { const P = this.d?.patterns; return new Set(P?.locked ? P.list.filter((q: any) => P.locked.has(q.key) && !P.hidden?.has(q.key)).map((q: any) => q.g) : []) }
    get sels(): Set<number> { return new Set([...this.picked, ...this.lockedG]) }
    constructor() {
      this.d = null; const self = this;
      // the ranges under the candles (as BandFill), the segments over them
      this.views = [{ zOrder:() => 'bottom', renderer:() => ({ draw:() => {}, drawBackground:t => self.paint(t, true) }) }, { zOrder:() => 'normal', renderer:() => ({ draw:t => self.paint(t, false) }) },
        { zOrder:() => 'top', renderer:() => ({ draw:t => { if(self.d && self.chart) { const ts = self.chart.timeScale(), ratio = labelRatio(t); t.useMediaCoordinateSpace(({ context:c, mediaSize }) => { self.h = mediaSize.height; self.w = mediaSize.width; paintLabels(c, self.d.labels, ts, self.series, mediaSize.height, ratio); if(self.d.patterns) { cpPaint(self, c, mediaSize.width, mediaSize.height, 'top'); self.placeHide() } }) } } }) }];
    }
    attached(p) { this.chart = p.chart; this.series = p.series; this.req = p.requestUpdate;
      /* the pointer over the chart itself (its plot: the left price scale's width taken off), not the crosshair's event:
         the crosshair belongs to the session (ctx.onCross) and fires again for a chart that follows another */
      const el = this.el = p.chart.chartElement(), at = (ev: MouseEvent) => { const r = el.getBoundingClientRect(); this.lw = this.leftW(); return [ev.clientX - r.left - this.lw, ev.clientY - r.top] };
      /* CP85: the pointer on a pattern lifts it with its card; another pattern takes it only once the pointer rests on it, and
         off a pattern it stays a moment (app/cpHide.ts CpHover), so the pointer can reach the Hide button */
      this.hover = new CpHover(g => { this.hot = g; this.req && this.req(); const q = this.ptr; if(q) cpTip(this, g, q[0], q[1], this.ui?.rect() ?? null) });
      this.onMove = ev => { if(!this.d?.patterns || !this.chart || this.ui?.owns(ev.target)) return;
        const [x, y] = at(ev), g = cpHit(this, x, y); this.ptr = [x + this.lw, y];
        this.hover!.over(g);
        cpTip(this, g !== null && g === this.hot ? g : null, x + this.lw, y, this.ui?.rect() ?? null); el.style.cursor = g !== null ? 'pointer' : '' };
      this.onLeave = () => { if(!this.d?.patterns) return; this.ptr = null; this.hover!.away(); cpTip(this, null, 0, 0); el.style.cursor = '' };
      /* a click marks a pattern (C6a: marked in place, no popover). CP92 (the user 2026-12-20, changing CP85): a click on the
         marked pattern or outside every pattern clears it, Esc too; a click on another marks that one; Ctrl (⌘) + click adds
         or removes one; a locked pattern stays marked (app/cpHide.ts cpNextSels). A press dragged more than 5 px is a pan, not
         a click (C3). Read from the DOM: the Terminal's own gestures take the library's click */
      this.onDown = ev => { this.down = [ev.clientX, ev.clientY] };
      this.onClick = ev => { if(!this.d?.patterns || !this.chart || this.ui?.owns(ev.target)) return;
        if(this.down && Math.hypot(ev.clientX - this.down[0], ev.clientY - this.down[1]) > 5) return;
        const [x, y] = at(ev), hit = cpHit(this, x, y), locked = this.lockedG;
        this.picked = cpNextSels(this.picked, locked, hit, ev.ctrlKey || ev.metaKey);
        const all = this.sels; this.sel = hit !== null && all.has(hit) ? hit : this.sel !== null && all.has(this.sel) ? this.sel : [...all].at(-1) ?? null;
        this.req && this.req() };
      el.addEventListener('pointermove', this.onMove); el.addEventListener('pointerleave', this.onLeave); el.addEventListener('pointerdown', this.onDown); el.addEventListener('click', this.onClick);
      this.esc = e => { if(e.key === 'Escape' && this.picked.size) { this.picked = new Set(); const L = this.lockedG; this.sel = this.sel !== null && L.has(this.sel) ? this.sel : [...L].at(-1) ?? null; this.req && this.req() } };
      document.addEventListener('keydown', this.esc) }
    detached() {
      if(this.el) { this.el.removeEventListener('pointermove', this.onMove); this.el.removeEventListener('pointerleave', this.onLeave); this.el.removeEventListener('pointerdown', this.onDown); this.el.removeEventListener('click', this.onClick); this.el.style.cursor = ''; this.el = null }
      this.hover?.drop(); this.ui?.destroy(); this.ui = null; this.sizeRO?.disconnect(); this.sizeRO = null;
      this.chart = null; if(this.esc) document.removeEventListener('keydown', this.esc); if(this.tip) { this.tip.remove(); this.tip = null } }
    leftW() { try { return this.chart.priceScale('left').width() } catch { return 0 } }
    /** the chart's notes over the plot (app/context.ts chartNote: its top right), in the plot's coordinates, for the labels to
        keep clear of (cpPaint `avoid`); read when a drawing is set and when the chart's size changes, never while it moves */
    measureAvoid() {
      const el = this.el; if(!el) return;
      let up: HTMLElement | null = el, stack: Element | null = null;
      for(let k = 0; k < 4 && up && !stack; k++) { stack = up.querySelector(':scope > .tf-notes'); up = up.parentElement }
      const r = el.getBoundingClientRect(), lw = this.leftW();
      this.avoid = stack ? [...stack.children].map(n => n.getBoundingClientRect()).filter(b => b.width > 0).map(b => [b.left - r.left - lw, b.top - r.top, b.right - r.left - lw, b.bottom - r.top]) : [];
    }
    /* a new drawing (new bars, a setting) numbers its patterns again: the hovered and the marked one are found again by their key */
    set(d) {
      const old = this.d?.patterns?.list, keyOf = (g: number | null) => g === null || !old ? null : old.find(q => q.g === g)?.key ?? null;
      const hk = keyOf(this.hot), sk = keyOf(this.sel), pk = [...this.picked].map(keyOf);
      this.d = d ? { ...d, labels:sortLabels(d.labels) } : null;
      const now = this.d?.patterns, find = (k: string | null) => k === null || !now ? null : now.list.find(q => q.key === k && !now.hidden?.has(k))?.g ?? null;
      if(old) { this.sel = find(sk); this.picked = new Set(pk.map(find).filter((g): g is number => g !== null)); const h = find(hk); if(h === null) this.hover?.drop(); else if(this.hover) this.hover.hot = this.hot = h }
      if(this.sel === null && now) this.sel = [...this.lockedG].at(-1) ?? null;   // a locked pattern is selected on opening (CP92)
      /* the I68 check (verification/terminal_api/terminal_look/i68_hide_check.mjs) reads the patterns in view, their name
         labels, the hit test and the axis rule from here; nothing on the page reads it */
      if(now) (window as any).__i68 = { prim:this, hit:(x: number, y: number) => cpHit(this, x, y), axis:(f: number, t: number) => cpAxis(this.d?.patterns, f, t, this.sels) };
      if(now && !this.ui && this.el) { this.ui = new CpHideUi(this.el, { hide:() => this.hidePick(), lock:() => this.lockPick(), enter:() => { this.hover?.onButton(); cpTip(this, null, 0, 0) }, leave:() => this.hover?.away() });
        this.sizeRO = new ResizeObserver(() => { this.measureAvoid(); this.req && this.req() }); this.sizeRO.observe(this.el) }
      if(now) this.measureAvoid();
      if(!now) { this.hover?.drop(); this.sel = null; this.picked = new Set(); this.ui?.place(null, 0, 0) }
      if(this.req) this.req();
    }
    /** CP85: the Hide button at the end of the name of the marked pattern, else of the one under the pointer (none while the
        pattern is out of view); a pattern drawn without its name (the Style switch Names off) has it over its first point */
    placeHide() {
      if(!this.ui) return;
      const g = this.sel; let box = g === null ? null : this.names.get(g) ?? null;   // CP93 B: the buttons come with a click, not the hover
      if(g !== null && !box) { const hb = this.hits.find(q => q.g === g)?.box; if(hb && hb[2] > 0 && hb[0] < this.w) { const y = Math.max(3, hb[1] - 30); box = [Math.max(2, hb[0]), y, Math.max(2, hb[0]), y + 26] } }
      if(box && (box[2] <= 0 || box[0] >= this.w)) box = null;   // ERRORS M1013: a name outside the plot takes no button with it
      if(box && !this.lw) this.lw = this.leftW();
      if(g !== null) this.ui.locked(this.lockedG.has(g));
      this.ui.place(box, this.lw, this.w);
    }
    /** CP92: the Lock button pressed: the pattern (the selected one, else the one under the pointer) locked selected, kept with
        the chart; Unlock lets it go (it stays selected until the next click elsewhere) */
    lockPick() {
      const g = this.sel, pt = g === null ? null : this.d?.patterns?.list.find(q => q.g === g);
      if(!pt || !this.cp?.lock) return;
      const on = !this.lockedG.has(g);
      this.cp.lock(pt, on); this.picked.add(g); this.sel = g; this.req && this.req();
    }
    /** the Hide button pressed: the pattern leaves the chart (its outputs and alerts stay), the marking with it */
    hidePick() {
      const g = this.sel, pt = g === null ? null : this.d?.patterns?.list.find(q => q.g === g);
      if(!pt || !this.cp) return;
      const focus = document.activeElement === this.ui?.btn;
      if(this.sel === g) this.sel = null;
      this.picked.delete(g); if(this.lockedG.has(g)) this.cp.lock?.(pt, false);   // a hidden pattern is no longer selected nor locked
      this.hover?.drop(); cpTip(this, null, 0, 0); this.ui?.place(null, 0, 0);
      this.cp.hide(pt, focus);
    }
    updateAllViews() {}
    paneViews() { return this.views }
    /* CP84 (1): the targets in view widen the auto-fitted price axis by at most 1.3 times (app/cpDraw.ts cpAxis); the library
       merges this range with the candles' inside the series' own fit, which then takes its room and glides (C15) */
    autoscaleInfo(from, to) {
      const lab = this.d ? labelScale(this.d.labels, from, to, this.h) : null, ax = this.d?.patterns ? cpAxis(this.d.patterns, from, to, this.sels) : null;
      if(!ax?.range) return lab;
      return { priceRange:{ minValue:Math.min(ax.range[0], lab?.priceRange.minValue ?? Infinity), maxValue:Math.max(ax.range[1], lab?.priceRange.maxValue ?? -Infinity) }, ...(lab?.margins ? { margins:lab.margins } : {}) };
    }
    paint(target, bg) {
      const d = this.d; if(!d || !this.chart) return;
      const ts = this.chart.timeScale(), vr = ts.getVisibleLogicalRange(), from = vr ? vr.from - 2 : -Infinity, to = vr ? vr.to + 2 : Infinity;
      const off = (a: number, b: number) => Math.max(a, b) < from || Math.min(a, b) > to;        // P-4: wholly outside the view
      target.useBitmapCoordinateSpace(({ context:ctx, horizontalPixelRatio:hx, verticalPixelRatio:vy, bitmapSize }) => {
        if(d.patterns) { ctx.save(); ctx.scale(hx, vy); cpPaint(this, ctx, bitmapSize.width / hx, bitmapSize.height / vy, bg ? 'bg' : 'mid'); ctx.restore() }
        if(bg) {
          // whole candles: half a bar's spacing beyond each end (logicalToCoordinate takes whole bars only)
          const half = (ts.options().barSpacing || 6) / 2;
          for(const sh of d.shades) { if(off(sh.i0, sh.i1)) continue; const x0 = ts.logicalToCoordinate(sh.i0), x1 = ts.logicalToCoordinate(sh.i1); if(x0 === null || x1 === null) continue;
            // each edge on a whole bitmap pixel by its own position (re-check 3 NEW-1: the label boxes' mechanism), so two ranges side by side still meet
            const e0 = Math.round((Math.min(x0, x1) - half) * hx), e1 = Math.round((Math.max(x0, x1) + half) * hx);
            ctx.fillStyle = sh.color; ctx.fillRect(e0, 0, e1 - e0, bitmapSize.height) }
          return;
        }
        for(const sg of d.segments) {
          if(!sg.ray && off(sg.i0, sg.i1)) continue;
          const x0 = ts.logicalToCoordinate(sg.i0), x1 = sg.ray ? bitmapSize.width / hx : ts.logicalToCoordinate(sg.i1), y0 = this.series.priceToCoordinate(sg.v0), y1 = this.series.priceToCoordinate(sg.v1);
          if(x0 === null || x1 === null || y0 === null || y1 === null) continue;
          ctx.strokeStyle = sg.color; ctx.lineWidth = Math.max(1, (sg.width || 1) * hx); ctx.setLineDash(sg.dash ? [4 * hx, 3 * hx] : []);
          ctx.beginPath(); ctx.moveTo(x0 * hx, y0 * vy); ctx.lineTo(x1 * hx, y1 * vy); ctx.stroke();
        }
        ctx.setLineDash([]);
      });
    }
  }
  const merge = (a, b) => { if(!b || typeof b !== 'object') return a; const o = Array.isArray(a) ? [...a] : { ...a }; for(const k in b) o[k] = a && typeof a[k] === 'object' && a[k] !== null && !Array.isArray(a[k]) ? merge(a[k], b[k]) : b[k]; return o };

  /* a style saved before the definition drew the fill's lines says nothing about the fill (it was stored off with the rest): the
     definition's own is taken (the check of 2026-12-23: a saved Flow line's Deviation bands came without their fill, D25) */
  const styleKnown = (def, s) => { if(!s || !s.fill || !def.fill || !s.out || s.out[def.fill[0]]) return s; const { fill, ...rest } = s; return rest };

  /* translucent area between two output series (band_lines_fill); drawn under the lines */
  class BandFill {
    d: any; view: any; chart: any; series: any; req: any;
    constructor() {
      this.d = null; const self = this;
      this.view = { zOrder:() => 'bottom', renderer:() => ({ draw:() => {}, drawBackground:t => self.paint(t) }) };
    }
    attached(p) { this.chart = p.chart; this.series = p.series; this.req = p.requestUpdate }
    detached() { this.chart = null }
    set(d) { this.d = d; if(this.req) this.req() }
    updateAllViews() {}
    paneViews() { return [this.view] }
    paint(target) {
      const d = this.d; if(!d || !this.chart) return;
      const ts = this.chart.timeScale(), r = ts.getVisibleLogicalRange(); if(!r) return;
      const from = Math.max(0, Math.floor(r.from) - 1), to = Math.min(d.a.length - 1, Math.ceil(r.to) + 1);
      target.useBitmapCoordinateSpace(({ context:ctx, horizontalPixelRatio:hx, verticalPixelRatio:vy }) => {
        ctx.fillStyle = d.color; let seg = [], cur = d.color;
        const flush = () => {
          if(seg.length > 1){ ctx.fillStyle = cur; ctx.beginPath(); seg.forEach((p, k) => k ? ctx.lineTo(p[0] * hx, p[1] * vy) : ctx.moveTo(p[0] * hx, p[1] * vy)); for(let k = seg.length - 1; k >= 0; k--) ctx.lineTo(seg[k][0] * hx, seg[k][2] * vy); ctx.closePath(); ctx.fill() }
          seg = [];
        };
        for(let i = from; i <= to; i++){
          const a = d.a[i], b = d.b[i];
          if(d.breaks && d.breaks.has(i)) flush();
          if(a === null || b === null){ flush(); continue }
          const x = ts.logicalToCoordinate(i), ya = this.series.priceToCoordinate(a), yb = this.series.priceToCoordinate(b);
          if(x === null || ya === null || yb === null){ flush(); continue }
          /* EXEC-PINE-INDICATORS: a colour per bar (`colors`): the stretch from the bar before to this bar takes this
             bar's colour, as TradingView's fill between two plots does */
          const c = d.colors ? d.colors[i] || d.color : d.color;
          if(c !== cur && seg.length) { const last = seg[seg.length - 1]; flush(); seg.push(last) }
          cur = c; seg.push([x, ya, yb]);
        }
        flush();
      });
    }
  }

  /* ---- flow indicators (hand-written schema) ---- */
  const ALL_BOARDS = () => BOARDS.map(b => b.id), ALL_INVESTORS = () => INVESTORS.map(i => i.id);
  function netBuyFlow(p) {
    const br = p.brokers ? new Set(p.brokers) : null, bd = new Set(p.boards), iv = new Set(p.investors), net = new Float64Array(N);
    ctx.COMBOS.forEach(c => { if((br && !br.has(c.broker)) || !bd.has(c.board) || !iv.has(c.investor)) return; for(let i = 0; i < N; i++) net[i] += c.net[i] });
    const out = sumOverDays(net, p.length, DAY?.dayOf);             // ERRORS M325: intraday, each day once
    for(let i = ctx.brokerEnd + 1; i < N; i++) out[i] = null;      // EXEC-TERMINAL-FRESH: no broker data yet, not zero
    return out;
  }
  const flowDef = {
    id:'netflow', name:'Net Buy Flow', pane:'sub', needs:['flow'] as Input[],
    tip:'Total nilai beli bersih (beli − jual) broker yang dipilih, dijumlah bergulir beberapa hari.',
    inputs: [
      { key:'brokers',   label:'Brokers',       kind:'multi', def:null, options:() => allBrokers().map(b => ({ id:b, label:b })), all:() => allBrokers(), title:'Broker', searchable:true, grid:true, mono:true },
      { key:'length',    label:'Rolling days',  kind:'int', min:1, max:250, def:5 },
      { key:'boards',    label:'Market board',  kind:'multi', def:['Regular', 'Nego', 'Cash'], options:() => BOARDS, all:ALL_BOARDS, title:'Board' },
      { key:'investors', label:'Investor type', kind:'multi', def:['Foreign'], options:() => INVESTORS, all:ALL_INVESTORS, title:'Investor' }
    ],
    style: [
      { key:'type',     label:'Plot',           kind:'select', options:['Histogram', 'Line'], def:'Histogram' },
      { key:'color',    label:'Buy / line',     kind:'color', def:'#089981' },
      { key:'colorNeg', label:'Sell (bars)',    kind:'color', def:'#f23645' }
    ],
    compute: netBuyFlow,
    series: st => st.type === 'Line' ? 'line' : 'hist',
    format: v => rupiah(v),
    title: p => {
      const few = (set, all, label, names) => !set || set.length === all.length ? `All ${label}` : set.length <= 2 ? set.join(', ') : `${set.length} ${names}`;
      return `Net buy ${p.length}D · ${few(p.brokers, allBrokers(), 'brokers', 'brokers')} · ${few(p.investors, ALL_INVESTORS(), 'investors', 'investors')}`
        + (p.boards.length === ALL_BOARDS().length ? '' : ` · ${p.boards.join(', ')}`);
    }
  };
  const sumFrom = () => { const d = ctx.flowFirst === undefined ? '' : String(ctx.dates[Math.max(0, ctx.flowFirst)] ?? '').slice(0, 10); return d ? longDay(d) : '' };
  function brokerLines(p) {
    const bd = new Set(p.boards), iv = new Set(p.investors);
    return p.brokers.map(code => {
      const net = new Float64Array(N);
      ctx.COMBOS.forEach(c => { if(c.broker !== code || !bd.has(c.board) || !iv.has(c.investor)) return; for(let i = 0; i < N; i++) net[i] += c.net[i] });
      const vals = sumOverDays(net, p.mode === 'Rolling' ? p.length : null, DAY?.dayOf);   // ERRORS M325
      for(let i = ctx.brokerEnd + 1; i < N; i++) vals[i] = null;   // EXEC-TERMINAL-FRESH
      return { id:code, vals };
    });
  }
  const flowLineDef = {
    id:'netbuyline', name:'Net Buy Flow (Line)', lines:true, needs:['flow'] as Input[],
    tip:'Garis beli bersih per broker di chart harga (sumbu kanan), kumulatif atau bergulir.',
    inputs: [
      { key:'brokers',   label:'Brokers (max 5)', kind:'multi', def:['DX', 'AK', 'YU'], max:5, options:() => allBrokers().map(b => ({ id:b, label:b })), all:() => allBrokers(), title:'Broker', searchable:true, grid:true, mono:true },
      { key:'mode',      label:'Calculation',     kind:'select', options:['Cumulative', 'Rolling'], def:'Cumulative' },
      { key:'length',    label:'Rolling days',    kind:'int', min:1, max:250, def:20 },
      { key:'boards',    label:'Market board',    kind:'multi', def:['Regular', 'Nego', 'Cash'], options:() => BOARDS, all:ALL_BOARDS, title:'Board' },
      { key:'investors', label:'Investor type',   kind:'multi', def:['Foreign', 'Domestic'], options:() => INVESTORS, all:ALL_INVESTORS, title:'Investor' }
    ],
    style: [
      { key:'width',     label:'Thickness',  kind:'select', options:[1, 2, 3, 4], def:2 },
      { key:'lineStyle', label:'Line style', kind:'select', options:Object.keys(LINE_STYLES), def:'Solid' }
    ],
    compute: brokerLines,
    format: v => rupiah(v),
    lineTag: p => p.mode === 'Rolling' ? `Net buy ${p.length}D` : 'Net buy',
    // the sum starts at the chart's first day with broker data, which another timeframe has elsewhere (ERRORS M1102)
    title: p => `${p.mode === 'Rolling' ? `Net buy ${p.length}D` : `Net buy (cumulative${sumFrom() ? ` from ${sumFrom()}` : ''})`} · ${p.brokers.length ? p.brokers.join(', ') : 'no broker'}`
  };
  /* EXEC-TERMINAL-FLOW-IND, live: the 39 Flow indicators of flowRegistry.json (the fixture keeps the reference's list) */
  /* EXEC-ASSET-DERIVATIVES (lab build): the indicators of a coin's perpetual contract, which read its figures beside the candles */
  const derivApi = { view:() => visibleBars(chart.timeScale().getVisibleLogicalRange(), N), hl:() => ctx.invHL, price:(v: number) => ctx.priceText ? ctx.priceText(v) : spec.indicator(v), symbol:ctx.SYMBOL, tf:TF, live:ctx.M.mode === 'live' && !!ctx.M.perpetual, spot:!!ctx.M.perpetual?.spot, keys:BARS.T, bars:() => BARS, run:(key: string, p: any, figures: any) => F[key]({ ...BARS, D:figures } as any, p), hold:holdView,
    /* the coin's new futures figures (every 10 s, all of them at once): one indicator between two frames, so the pointer is answered in between (UD1044, ERRORS M1703). Asked again
       meanwhile, one that waits is computed once, with the newest figures; before the page is shown all of them, for its first picture */
    again:((life: unknown) => { const due = new Set<any>(), filled = new WeakSet<any>(); let walking = false;
      /* one that has no figures yet is waited for: those are filled for 60 ms between two frames, fifteen panes in a moment; one that has them is refreshed for 8 */
      const walk = () => { const t0 = performance.now(); let first = false;
        do { const inst = due.values().next().value; if(!inst || life !== lifeId()) { walking = false; due.clear(); return }
          due.delete(inst); first = !filled.has(inst); if(!list.includes(inst)) continue;
          try { recompute(inst) } catch(e) { console.error('Terminal: a futures indicator could not be computed', e) } filled.add(inst);
        } while(performance.now() - t0 < (first ? 60 : 8));
        betweenFrames(walk) };
      return () => { const mine = life === lifeId() ? list.filter(inst => inst.def.reg?.needs) : [];
        if(viewWaits()) mine.forEach(inst => { recompute(inst); filled.add(inst) }); else { mine.forEach(inst => due.add(inst)); if(!walking && mine.length) { walking = true; betweenFrames(walk) } }
        return mine.length > 0 } })(lifeId()) };
  const DEFS: any[] = [...IND_REG.map(r => r.needs && derivHooks.def?.(r, regDef(r), derivApi) || (r.served ? servedDef(r) : regDef(r))), flowDef, flowLineDef, ...(ctx.M.mode === 'live' ? initFlowIndicators(ctx) : [])];
  const defOf = id => DEFS.find(d => d.id === id);
  if(ctx.M.mode !== 'live') DEFS.forEach(d => { Ind.byName[d.name] = d.id; Ind.tips[d.name] = d.reg ? d.reg.tip : d.tip });   // the fixture's old list only (ERRORS M1858)

  /* ---- instances ---- */
  const KEY = 'ml.ind.v1', list = [];
  const MAX_KEY = 'ml.chart.max';                            // ERRORS M754: the maximised pane (EXEC-CHART-MAX), kept
  let uid = 0;
  /* ERRORS M332 (user 2026-11-01, US10Y): an indicator is drawn only on a ticker with every input it reads (data/inputs.ts);
     the saved entries this ticker cannot feed stay in the saved list at their places (`parked`) for the next ticker */
  const HAVE = inputsOf(ctx.M);
  /* 3c check C3-8: an indicator the principal does not hold (live.ts lockRules, what the menu locks: its catalog item is
     the registry entry's id, kind indicator or flow_indicator) is parked like one the ticker cannot feed: kept in the
     saved list, not drawn, and drawn again once the plan holds it. A definition with no registry entry is no item. */
  const lockedDef = (d: any) => !!d?.reg?.id && !!ctx.M.locks?.item(d.flow ? 'flow_indicator' : 'indicator', d.reg.id);
  const usable = (id: string) => { const d = defOf(id); return !!d && fits(needsOf(d), HAVE) && !lockedDef(d) };
  let parked: { at: number; o: any }[] = [];
  const legend = $('indRow').parentElement;
  const EYE = $('volEye').innerHTML, XICON = $('volX').innerHTML;
  const PRESETS = ctx.M.mode === 'live';
  const LIVE = ctx.M.mode === 'live';
  const ARROW_UP = '<svg viewBox="0 0 20 20" width="16" height="16" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M10 15.5V4.5M5.5 9 10 4.5 14.5 9"/></svg>';
  const ARROW_DOWN = '<svg viewBox="0 0 20 20" width="16" height="16" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M10 4.5v11M5.5 11 10 15.5 14.5 11"/></svg>';                 // EXEC-IND-PRESETS: presets live on the EDGE account (the fixture keeps the reference's rows)
  /* EXEC-INV-AUTO: a box (a frame, its head line, its body filled while the box shows) */
  const BOXICON = '<svg viewBox="0 0 20 20" width="16" height="16" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linejoin="round" aria-hidden="true"><rect x="3.5" y="4.5" width="13" height="11" rx="1.5"/><path d="M3.5 8h13"/><rect class="bx-fill" x="5" y="9.5" width="10" height="4.5" rx=".5" fill="currentColor" stroke="none"/></svg>';
  /* EXEC-FEATURE-ADD-17DEC FA1: pick a period on the chart: the span's two edges and its band between them (the range
     tool's band, app/rangeSelect.ts), the line icons' style */
  const ADDBICON = '<svg viewBox="0 0 20 20" width="16" height="16" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><circle cx="10" cy="10" r="7.2"/><path d="M10 6.9v6.2M6.9 10h6.2"/></svg>';
  const PICKICON = '<svg viewBox="0 0 20 20" width="16" height="16" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M5.5 4H4v12h1.5M14.5 4H16v12h-1.5"/><rect x="7.2" y="7" width="5.6" height="6" rx=".6" fill="currentColor" stroke="none" opacity=".4"/><path d="M7.2 10h5.6"/></svg>';
  /* EXEC-TERMINAL-INV-UI: Auto of a growing broker list (FL23): two arrows round, choose again */
  const REPICK = '<svg viewBox="0 0 20 20" width="16" height="16" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M15.5 8.5A5.5 5.5 0 0 0 5.6 6.2L4.5 7.5"/><path d="M4.5 4.5v3h3"/><path d="M4.5 11.5a5.5 5.5 0 0 0 9.9 2.3l1.1-1.3"/><path d="M15.5 15.5v-3h-3"/></svg>';
  const BOOKMARK = '<svg viewBox="0 0 20 20" width="16" height="16" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linejoin="round" aria-hidden="true"><path d="M6 3.5h8v13l-4-3-4 3z"/></svg>';
  const CHEV = '<svg viewBox="0 0 20 20" width="16" height="16" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M6 8l4 4 4-4"/></svg>';
  // EXEC-TERMINAL-ALERTS A6: an alarm clock, the Terminal's thin line icons' style (the user 2026-12-17: not cartoonish)
  // ALERTS_MOCKUP box 1 (ERRORS M911): the mockup's alarm with a plus (i-alarm-plus), "add an alert"
  const ALARM = '<svg viewBox="0 0 16 16" width="16" height="16" fill="none" stroke="currentColor" stroke-width="1.3" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><circle cx="7.5" cy="9" r="4.8"/><path d="M7.5 6.8V9l1.4 1M2.3 3.8l1.8-1.6M12.7 3.8l-1.8-1.6"/><path d="M13 11.2v3.6M11.2 13h3.6"/></svg>';
  /* UD343 (ALERTS_MOCKUP box 1, the user 2026-12-17: "ikuti mockup untuk semua item"): the row's "…" opens its menu, whose first
     item is the alert on this indicator, then Settings and Remove */
  const DOTS = '<svg viewBox="0 0 20 20" width="16" height="16" fill="currentColor" aria-hidden="true"><circle cx="5" cy="10" r="1.5"/><circle cx="10" cy="10" r="1.5"/><circle cx="15" cy="10" r="1.5"/></svg>';
  const TRASH = '<svg viewBox="0 0 20 20" width="16" height="16" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M4.5 6h11M8 6V4.5h4V6M6 6l.7 9.5h6.6L14 6"/></svg>';
  let rowMenu: HTMLElement | null = null;
  const closeRowMenu = () => { if(!rowMenu || rowMenu.hidden) return; rowMenu.hidden = true; (rowMenu as any).opener?.setAttribute('aria-expanded', 'false') };
  function openRowMenu(inst, btn: HTMLElement) {
    if(!rowMenu) {
      const m = rowMenu = document.createElement('div'); m.className = 'dr-menu ctx ind-menu'; m.setAttribute('role', 'menu'); m.tabIndex = -1; m.hidden = true;
      document.body.appendChild(m);
      document.addEventListener('pointerdown', e => { if(m.hidden || m.contains(e.target as Node) || (m as any).opener?.contains(e.target as Node)) return; closeRowMenu() }, true);
      m.addEventListener('keydown', e => {
        const items = [...m.querySelectorAll<HTMLElement>('.dr-mi')], k = items.indexOf(document.activeElement as HTMLElement);
        if(e.key === 'Escape') { e.preventDefault(); e.stopPropagation(); closeRowMenu(); ((m as any).opener as HTMLElement | null)?.focus() }
        else if(e.key === 'ArrowDown') { e.preventDefault(); items[(k + 1) % items.length]?.focus() }
        else if(e.key === 'ArrowUp') { e.preventDefault(); items[(k + items.length - 1) % items.length]?.focus() }
      });
      addEventListener('resize', closeRowMenu); addEventListener('scroll', closeRowMenu, true);
    }
    const m = rowMenu; m.innerHTML = '';
    const item = (icon: string, label: string, run: () => void) => { const b = document.createElement('button'); b.type = 'button'; b.className = 'dr-mi'; b.setAttribute('role', 'menuitem');
      b.innerHTML = icon + '<span></span>'; (b.lastChild as HTMLElement).textContent = label; b.onclick = () => { closeRowMenu(); run() }; m.appendChild(b) };
    if(Ind.addAlert && alertable(inst)) {
      item(ALARM, `Add alert on ${inst.def.title(inst.params)}…`, () => Ind.addAlert?.(`${list.indexOf(inst)}:`));
      m.appendChild(Object.assign(document.createElement('i'), { className:'dr-msep' }));
    }
    item(GEAR, 'Settings…', () => openSettings(inst));
    // a phone's row shows this menu alone (terminal.css, M1103): what its other buttons do is here
    const press = (cls: string, icon: string, label: string) => { const b = inst.row?.querySelector(cls) as HTMLButtonElement | null; if(b && !b.disabled && !b.getClientRects().length) item(icon, label, () => b.click()) };
    press('[data-act="eye"]', EYE, inst.on ? 'Hide' : 'Show'); press('[data-act="box"]', BOXICON, inst.params.box !== false ? 'Hide the box' : 'Show the box'); press('[data-act="preset"]', BOOKMARK, 'Save as preset');
    item(TRASH, 'Remove', () => userRemove(inst));
    (m as any).opener = btn; btn.setAttribute('aria-expanded', 'true');
    m.hidden = false; floatAt(m, btn, { align:'left' });
    (m.querySelector('.dr-mi') as HTMLElement | null)?.focus({ preventScroll:true });
  }
  const GEAR = '<svg viewBox="0 0 20 20" width="16" height="16" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M10 2.6l6.4 3.7v7.4L10 17.4l-6.4-3.7V6.3z"/><circle cx="10" cy="10" r="2.3"/></svg>';

  /* ERRORS M845: after every saved change of the chart's indicators, whoever follows them (the alerts on a pane's line read
     the pane as it is set now: app/alerts.ts) */
  /* one list for every open tab (UD438 A): `held` is the list as this page wrote it last, `at` each entry's place in it; a save
     writes this page's difference on what is stored now (data/savedList.ts, ERRORS M1101). The first write of a build, and a
     list imported whole, is the page's own */
  /* data/savedLook.ts (ERRORS M1405, M1408): an entry holds what differs from the defaults (`d`), so a default changed later, or the
     default of another timeframe, reaches a chart saved before it */
  const entryOf = (i: any) => ({ def:i.def.id, params:paramsKept(i.params, i.def.inputs || []), ...(i.def.multi ? { style:styleDiff(i.style, regStyle(i.def, i.base), i.def.fill?.[0]), d:1 } : { style:i.style }), on:i.on, base:i.base, ...(i.fold ? { fold:true } : {}), ...(i.pid ? { pid:i.pid } : {}), ...(i.iid && i.iid !== i.pid ? { iid:i.iid } : {}) });
  let held: string[] | null = null;
  const at = new WeakMap<object, number>();
  const storedList = (): string[] => { try { const a = JSON.parse(store.get(KEY) || '[]'); return Array.isArray(a) ? a.map(x => JSON.stringify(x)) : [] } catch { return [] } };
  const save = () => {
    const who = withParked<any>(list, parked), json = who.map(x => JSON.stringify(x.def?.id ? entryOf(x) : x));
    const out = held ? mergeSaved(held, who.map((x, k) => ({ json:json[k], was:at.get(x) })), storedList()) : json;
    held = json; who.forEach((x, k) => at.set(x, k));
    store.set(KEY, `[${out.join(',')}]`); (Ind.saved || []).forEach(f => f());
  };
  /* another tab changed the list since: its entries as they would open here (a broker list picked for a ticker counts as its
     Auto word, which each tab resolves for its own ticker) */
  const asOpened = (json: string) => {
    const o = JSON.parse(json), d = defOf(o.def), p = { ...o.params };
    for (const f of d?.inputs || []) if(f.freezeToken && (Array.isArray(p[f.key]) && p[f.key + '_ticker'] || p[f.key] === f.freezeToken)) { p[f.key] = f.freezeToken; delete p[f.key + '_ticker'] }
    // what a tab picks for its own ticker is no change of the list: a growing list's picks (`<key>_auto`) and the colours it gave them
    for (const k of Object.keys(p)) if(k.endsWith('_auto') && p[k] && typeof p[k] === 'object') delete p[k];
    const out = o.style?.out && Object.fromEntries(Object.entries<any>(o.style.out).map(([k, x]) => { if(!x || x.auto === undefined || x.auto !== x.color) return [k, x]; const { auto, color, ...rest } = x; return [k, rest] }));
    return JSON.stringify({ ...o, params:p, ...(out ? { style:{ ...o.style, out } } : {}) });
  };
  Ind.changedElsewhere = () => !!held && storedList().map(asOpened).join() !== held.map(asOpened).join();
  const defaults = (fields, over?) => Object.fromEntries(fields.filter(f => f.kind !== 'fixed' && f.kind !== 'button' && (f.kind !== 'color' || f.def !== undefined)).map(f => [f.key, over && over[f.key] !== undefined ? over[f.key] : f.def]));

  /* ---- EXEC-CHART-PATTERNS CP85: a pattern of I68 hidden from the chart (app/cpHide.ts). The list is the I68 entry's style
     (`cpHidden`, per ticker and timeframe), saved with the chart's indicators (`ml.ind.v1`, kept on the account and in a saved
     layout), never its parameters: the outputs, the Backtest, the Screener and the alerts read those, and hiding changes none
     of them ("Sinyal dan alert tidak berubah"). The chart is rebuilt for another ticker or timeframe, so the scope is fixed
     for this closure. ---- */
  const CP_TF = (ctx.M as any).tf || 'D', CP_SCOPE = cpScope(ctx.SYMBOL, CP_TF), CP_SCOPE_TEXT = `${labelOf(ctx.SYMBOL)} · ${tfLabel(CP_TF)}`;
  function cpSetHidden(inst, style) {
    const inList = !!document.activeElement?.closest?.('.cp-hidlist');
    inst.style = style; save();
    const prim = inst.drawPrim, P = prim?.d?.patterns;
    if(P) { P.hidden = new Set(cpHiddenOf(style, CP_SCOPE).map(e => e.k)); prim.req?.() }
    paintCpChip(inst);
    if(hiddenListOpen(inst.cpChip)) openCpList(inst, inList);
    else if(inList && inst.row) inst.row.focus({ preventScroll:true });   // the list closed with its last pattern shown
  }
  /* CP92 (the user 2026-12-20: "Simpan bersama chart"): a locked pattern, kept as the hidden list is */
  function cpLockPattern(inst, pt, on: boolean) {
    inst.style = cpLock(inst.style, CP_SCOPE, pt.key, on); save();
    const prim = inst.drawPrim, P = prim?.d?.patterns;
    if(P) { P.locked = new Set(cpLockedOf(inst.style, CP_SCOPE)); prim.req?.() }
  }
  function cpHidePattern(inst, pt, focus: boolean) {
    cpSetHidden(inst, cpHide(inst.style, CP_SCOPE, cpEntry(pt)));
    const prim = inst.drawPrim;
    prim?.ui?.toast(`${pt.name} hidden`, () => cpSetHidden(inst, cpShow(inst.style, CP_SCOPE, pt.key)), prim.lw || prim.leftW(), prim.w, prim.h, focus);
  }
  /* the legend row's "N hidden" (mockup v1: after the title and its value, before the row's buttons), made for an indicator
     whose drawing holds patterns (I68), the first time it does; hidden while none is hidden */
  function cpChipOf(inst) {
    if(inst.cpChip || !inst.row) return;
    const b = inst.cpChip = document.createElement('button');
    b.type = 'button'; b.className = 'ind-cphid'; b.dataset.act = 'cphid'; b.hidden = true; b.title = 'Patterns hidden on this chart: click to show them again';
    b.setAttribute('aria-haspopup', 'dialog'); b.setAttribute('aria-expanded', 'false'); b.innerHTML = CP_CHIP_ICON + '<span></span>';
    inst.row.querySelector(':scope > b')?.after(b);
  }
  function paintCpChip(inst) {
    const b = inst.cpChip; if(!b) return;
    const n = cpHiddenOf(inst.style, CP_SCOPE).length, t = `${n} hidden`, s = b.lastElementChild as HTMLElement;
    if(b.hidden !== (n === 0)) b.hidden = n === 0;
    if(s.textContent !== t) s.textContent = t;
    if(!n && hiddenListOpen(b)) closeHiddenList();
  }
  /** the list of the hidden patterns: each as drawn now (its name, colour, dates and stage), else as it was hidden */
  function openCpList(inst, keepFocus = false, focusAt = -1) {
    const P = inst.drawPrim?.d?.patterns, at = keepFocus ? [...document.querySelectorAll('.cp-hidlist button[data-show]')].indexOf(document.activeElement as Element) : focusAt;
    const items = cpHiddenOf(inst.style, CP_SCOPE).map(e => { const pt = P?.list.find(q => q.key === e.k);
      return { k:e.k, n:pt?.name ?? e.n, c:pt?.color ?? e.c, dates:cpDates(pt?.t0 ?? e.t0, pt?.t1 ?? e.t1), stage:pt ? pt.stage : 'Not drawn with these settings' } });
    if(!items.length) { closeHiddenList(); return }
    openHiddenList(inst.cpChip, CP_SCOPE_TEXT, items, k => cpSetHidden(inst, cpShow(inst.style, CP_SCOPE, k)), at, inst.row || inst.cpChip);
  }

  /* EXEC-TERMINAL-LAYOUTS (user 2026-11-06: "kalau misalkan user menambahkan indikator di bawah, saya mau untuk ditambahkan
     opsi untuk collapse. Sama seperti fungsi collapse flow timeline"): a pane indicator can be folded to its title row; its
     lines are not drawn then (its row keeps the name, value and filters) and the price chart takes the room */
  const drawn = inst => inst.on && !inst.fold;
  /* an output drawn now: its indicator drawn, the output on, not hidden by its registry entry nor turned off by a
     parameter (EXEC-FLOW-NEW-3: an output a parameter turns off, FL50 verdict, FL51 cost lines, a reference line; bands_mode
     None). refreshMulti draws by it, and the colour boxes offer what it draws (checker S-6) */
  const partOn = (inst, pt) => !!inst.style.out[pt.o.k]?.on && !pt.o.hidden
    && !('bands_mode' in inst.params && inst.params.bands_mode === 'None' && /bands_mode/.test(pt.o.cond));
  const partShown = (inst, pt) => drawn(inst) && partOn(inst, pt);
  const BC = bandHooks.init?.({ ctx, list, save, drawn, partOn, dialogOpen:() => !!document.querySelector(OPEN_DIALOG) });     // D26: the band candles, the lab build alone
  const FOLD_PX = 30;
  /** a line's key among its indicator's data-named lines (FL23, FL52): its entry, else its label */
  const partKey = (pt: any) => pt.o.entry ?? pt.o.label;
  const paneOfInst = inst => (inst.series || inst.parts?.find(pt => pt.series)?.series || inst.lines?.find(l => l.series)?.series)?.getPane() || null;
  /* ERRORS M1411 (B2-F11): a pane's height the user dragged is kept by its owner (the price pane, or the indicator drawn in it)
     as its share of the height the layout gives it, and every later layout (a pane moved, added, removed, folded) applies it.
     It is read when a drag of a border ends, never guessed from a height that differs: a layout is drawn a frame later */
  let paneShare = new Map<any, number>(), laid: Map<any, number> = new Map();
  const paneOwners = () => { const subs = list.filter(i => i.def.pane === 'sub'), at = new Map<number, any>([[0, 'price']]); subs.forEach(i => { const k = paneOfInst(i)?.paneIndex(); if(k !== undefined && k > 0 && !at.has(k)) at.set(k, i) }); return at };
  chart.chartElement().addEventListener('pointerdown', (e: any) => {
    if(e.button !== 0 || e.target?.style?.cursor !== 'row-resize') return;
    const h0 = chart.panes().map(p => p.getHeight());
    const done = () => { removeEventListener('pointerup', done, true); removeEventListener('pointercancel', done, true);
      requestAnimationFrame(() => { const h1 = chart.panes().map(p => p.getHeight()); if(h1.length !== h0.length || h1.every((h, k) => Math.abs(h - h0[k]) < 1)) return;
        const H1 = h1.reduce((a, b) => a + b, 0); paneOwners().forEach((o, k) => { const base = (laid.get(o) || 0) * H1; if(base && Math.abs(h1[k] - h0[k]) >= 1) paneShare.set(o, h1[k] / base) }) }) };
    addEventListener('pointerup', done, true); addEventListener('pointercancel', done, true);
  }, true);
  /* an indicator that is not a price overlay lives in its own pane under the candles */
  /* an open pane that holds only rows of cells or blocks: a height of its own in px, as a folded one's */
  const rowsOnly = (i: any): boolean => !i.fold && i.def.pane === 'sub' && !!i.parts?.length && i.parts.every(pt => pt.kind === 'strip');
  const layoutPanes = () => {
    const panes = chart.panes(), subs = Math.max(0, panes.length - 1);
    /* ERRORS M758 (A7-03, A7-04): the maximised pane follows its owner; an owner gone ends it (the classes and the key too) */
    if(maxBy !== null) { const k = maxPaneNow(); if(k === null || k >= panes.length) { setMax(null); return } if(k !== maxPane) { setMax(k, maxBy); return } layoutMax(panes); ctx.placeLogo?.(k); return }
    ctx.placeLogo?.(0);                                     // EXEC-REFINE-17DEC RF30: the logo in the price pane (app/attribution.ts)
    /* QA round 3 (H1): a folded pane is as high as its own title row (a row that wraps, a long note, a touch-sized button)
       plus its margins, never a fixed height the row may overflow */
    const folded = new Map<number, number>();
    /* EXEC-RP-LOOK-2 C: a pane that holds only a strip is as high as its title row plus one row of cells (it is laid out
       as a folded pane, without axis labels: the value is in the legend) */
    const stripPx = new Map<number, number>();
    list.forEach(i => { if(!rowsOnly(i)) return; const k = paneOfInst(i)?.paneIndex(); if(k === undefined || k < 1) return;
      if(list.some(o => o !== i && !o.fold && paneOfInst(o)?.paneIndex() === k)) return;
      stripPx.set(k, STRIP_PANE_PX(i.row?.offsetHeight || 0, i.parts[0].o.r)) });
    list.forEach(i => { if(!i.fold || i.def.pane !== 'sub') return; const k = paneOfInst(i)?.paneIndex(); if(k === undefined || k < 1) return;
      folded.set(k, Math.max(folded.get(k) || 0, FOLD_PX, (i.restH && i.row.matches(':hover,:focus-within') ? i.restH : (i.restH = Math.ceil(i.row.offsetHeight))) + 12)) });   // the row's height at rest
    /* the price pane keeps at least ~45 % of the height however many panes are open (front-end audit 2026-10-30: 10 panes
       left it 113 px); up to two panes the factor stays the reference's 2.4. QA round 4 (M1): the panes are laid out as if
       every one were open, then the height a folded pane gives up goes to the price pane; an open pane keeps its height */
    const f0 = subs ? Math.max(2.4, 0.82 * subs) : 1, H = panes.reduce((t, pn) => t + pn.getHeight(), 0);
    const one = H / (f0 + subs);
    stripPx.forEach((h, k) => { if(!folded.has(k)) folded.set(k, h) });
    const open = subs - folded.size;                       // UD665: after the rows-only panes joined the folded ones: counted as open too, each took its px from the price pane twice and stood 1.4 times as high
    folded.forEach((h, k) => folded.set(k, Math.min(h, Math.max(FOLD_PX, one))));   // folding never makes a pane taller
    const Hf = [...folded.values()].reduce((t, h) => t + h, 0), price = H - open * one - Hf;
    let factors = panes.map((_, k) => !folded.size || price < 60 ? (k === 0 ? f0 : folded.has(k) ? 0.12 : 1) : k === 0 ? price : folded.has(k) ? folded.get(k)! : one);
    /* a pane of named rows (def.minPane) is as high as they need, unless the user drew its height */
    { const need = new Map<number, number>(); if(H > 0) list.forEach(i => { const h = i.fold || i.def.pane !== 'sub' || i.on === false || paneShare.has(i) ? 0 : i.def.minPane?.(i.params) || 0, k = h ? paneOfInst(i)?.paneIndex() : 0; if(k && !folded.has(k)) need.set(k, Math.max(need.get(k) || 0, h)) });
      if(need.size) { const unit = H / factors.reduce((a, b) => a + b, 0); factors = giveRoom(factors.map(f => f * unit), need) } }
    { const own = paneOwners(), sum = factors.reduce((a, b) => a + b, 0), open = (k: number) => !folded.has(k);
      laid = new Map([...own].map(([k, o]) => [o, factors[k] / sum]));     // each pane's part of the chart, before the user's own heights
      paneShare = new Map([...paneShare].filter(([o]) => o === 'price' || list.includes(o)));
      /* the open panes share the same room as before, each by its share: a folded pane keeps its row's height */
      if(paneShare.size) { const room = factors.reduce((a, f, k) => a + (open(k) ? f : 0), 0), want = factors.map((f, k) => open(k) ? f * (paneShare.get(own.get(k)) ?? 1) : f), got = want.reduce((a, f, k) => a + (open(k) ? f : 0), 0);
        want.forEach((f, k) => { if(open(k)) factors[k] = f * room / got }) } }
    panes.forEach((pn, k) => pn.setStretchFactor(factors[k]));
    /* QA round 3 (M1): a folded pane draws nothing, its axis labels included */
    const text = (chart.options() as any).layout?.textColor || '#191919';
    panes.forEach((pn, k) => { if(!k) return; const c = folded.has(k) ? 'rgba(0,0,0,0)' : text;
      for(const side of ['right', 'left']) try { chart.priceScale(side, k).applyOptions({ textColor:c }) } catch(e) { /* no such scale */ } });
    requestAnimationFrame(() => { volCtl.relabel && volCtl.relabel(); list.forEach(placeRow); fltPlace() });
  };
  /* EXEC-CHART-MAX (user 2026-11-08, option A, TradingView): a double click on a pane gives it the whole chart: the other
     panes, the Flow Timeline and the side panels are put away; another double click or Escape brings everything back.
     Not while a drawing tool is armed (a double click finishes a drawing then).
     ERRORS M754 (the user 2026-12-15, after a 1H click: "kondisi langsung berubah jadi tidak full screen"): the pane given
     the whole chart is kept (MAX_KEY: the price pane, or the indicator that owns the pane by its place in the list), so
     the next life of the page (a timeframe switch, a live candle's rebuild) and a reload start with it again, as full
     screen does (ERRORS M679). */
  /* ERRORS M758 (check round agents_20261215-flupdate-r1, A7-03 and A7-04): the maximised pane is held by its owner, the
     price pane or the indicator that draws in it, never by its index: removing that indicator ends it (it stuck half on),
     removing another one does not hand it to the next pane (the panes move up) */
  let maxPane: number | null = null, maxBy: any = null;
  const ownerOf = (k: number) => k === 0 ? 'price' : list.find(i => i.def.pane === 'sub' && paneOfInst(i)?.paneIndex() === k) ?? null;
  const maxPaneNow = (): number | null => maxBy === null ? null : maxBy === 'price' ? 0 : (k => typeof k === 'number' && k > 0 ? k : null)(paneOfInst(maxBy)?.paneIndex());
  /* EXEC-REFINE-17DEC RF27 (UD484 B): the maximised pane keeps the right rail; the panel is folded to it and opened from it
     through ui/panelHold.ts, as Full screen does; the key ends with "|" and the letters of the panels the user opened in it
     ("price|r"), so the next life opens them again */
  const keyOfMax = () => { const base = maxBy === 'price' ? 'price' : maxBy && list.includes(maxBy) ? 'ind:' + list.indexOf(maxBy) : null, mine = mineText(mineOf('max'));
    return base && mine ? base + '|' + mine : base };
  const ownerOfKey = (v: string | null) => { const b = (v || '').split('|')[0]; return b === 'price' ? 'price' : /^ind:\d+$/.test(b) ? list[+b.slice(4)] ?? null : null };
  let maxMine: PanelName[] = [], holdingMax = false;        // the panels opened in the maximised pane before this life (its key)
  const layoutMax = (panes) => {
    /* the library draws every pane at least 2 px high and does not take that from the others: a share under it, the panes together stood lower than
       their box and the dates were cut under the events' rail (six panes: 12 px of 28). So the others are given a little more than those 2 px */
    const least = 2.5 / Math.max(120, document.getElementById('chart')?.clientHeight || 0);
    panes.forEach((pn, k) => pn.setStretchFactor(k === maxPane ? 1 : least));
    const text = (chart.options() as any).layout?.textColor || '#191919';
    panes.forEach((pn, k) => { if(!k) return; const c = k === maxPane ? text : 'rgba(0,0,0,0)';
      for(const side of ['right', 'left']) try { chart.priceScale(side, k).applyOptions({ textColor:c }) } catch(e) { /* no such scale */ } });
    requestAnimationFrame(() => { volCtl.relabel && volCtl.relabel(); list.forEach(placeRow); fltPlace() });
  };
  const setMax = (k: number | null, by: any = k === null ? null : ownerOf(k)) => {
    if(k !== null && by === null) return;                   // no owner found: nothing to give the chart to
    const was = maxPane;
    maxBy = by; maxPane = k;
    /* after the page's start (a kept pane is given the chart before the right panel's buttons are wired, main.ts) */
    if(was === null && k !== null) queueMicrotask(() => { if(maxPane === null || holdingMax) return; holdingMax = true;
      hold('max', ['right'], maxMine, () => { const key = keyOfMax(); if(key) store.set(MAX_KEY, key) }); maxMine = [] });
    else if(was !== null && k === null && holdingMax) { holdingMax = false; letGo('max') }
    const key = keyOfMax();
    if(key) store.set(MAX_KEY, key); else store.remove(MAX_KEY);
    const ws = document.getElementById('workspace');
    ws?.classList.toggle('chart-max', k !== null);
    stage.classList.toggle('pane-max', k !== null);
    stage.dataset.maxPane = k === null ? '' : String(k);
    list.forEach(i => { if(i.def.pane !== 'sub') return; const off = k !== null && paneOfInst(i)?.paneIndex() !== k; [i.row, i.foldBtn, i.moveBox].forEach(el => el?.classList.toggle('max-off', off)) });
    layoutPanes(); dispatchEvent(new Event('resize'));
  };
  const chartEl = document.getElementById('chart');
  chartEl?.addEventListener('dblclick', (e: MouseEvent) => {
    if(document.querySelector('.dr-btn.active[data-tool]:not([data-tool=""])')) return;     // a drawing tool is armed
    if((e.target as HTMLElement).closest('.ind-row, .ind-box, button, input, select, a, label')) return;
    if(maxPane !== null) { setMax(null); return }
    const k = chart.panes().findIndex(pn => { const r = pn.getHTMLElement()?.getBoundingClientRect(); return r && e.clientY >= r.top && e.clientY <= r.bottom });
    if(k >= 0) setMax(k);
  });
  document.addEventListener('keydown', (e: KeyboardEvent) => { if(e.key === 'Escape' && maxPane !== null && !document.querySelector(OPEN_DIALOG)) setMax(null) });
  let relayoutAt = 0;
  const relayout = () => { if(relayoutAt) return; relayoutAt = requestAnimationFrame(() => { relayoutAt = 0; layoutPanes() }) };
  const setFold = (inst, on: boolean, keep = true) => {
    inst.fold = on; inst.row.classList.toggle('folded', on);
    const b = inst.foldBtn; if(b) { b.classList.toggle('folded', on); b.setAttribute('aria-expanded', String(!on)); b.setAttribute('aria-label', `${on ? 'Expand' : 'Collapse'} the ${inst.def.name} pane`); b.dataset.label = on ? 'Expand' : 'Collapse' }
    const a = inst.row.querySelector('.ind-actbtn[data-act="fold"]'); if(a) a.textContent = on ? 'Expand' : 'Collapse';
    refresh(inst); layoutPanes(); if(keep) save();
  };
  const stage = legend.parentElement;
  /* EXEC-LEGEND-HIDE (user 2026-11-08, TradingView screenshot A: "tambahkanopsi seperti yang saya SS nomor A kalau di klik
     maka akan hide indicator name"): a button under the price chart's legend hides every indicator's name row, on the
     price chart and in the panes (the lines stay, the date and Flow readout stay); folded it reads "⌄ N" with the number
     of rows it hides. The choice is kept across reloads. */
  const LH_KEY = 'ml.legend.hidden', lgBtn = document.createElement('button');
  lgBtn.type = 'button'; lgBtn.className = 'legend-fold';
  const LG_UP = '<svg viewBox="0 0 16 16" width="14" height="14" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M4 10l4-4 4 4"/></svg>';
  const LG_DOWN = '<svg viewBox="0 0 16 16" width="14" height="14" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M4 6l4 4 4-4"/></svg>';
  const lgHidden = () => stage.classList.contains('legend-hidden');
  const paintLg = () => {
    const n = [...legend.querySelectorAll(':scope > .ind-row'), ...stage.querySelectorAll(':scope > .ind-row.in-pane')].filter((r: any) => !r.hidden && r.style.display !== 'none').length, hid = lgHidden();
    lgBtn.innerHTML = hid ? `${LG_DOWN}<span>${n}</span>` : LG_UP;
    const t = hid ? `Show indicator names (${n})` : 'Hide indicator names';
    lgBtn.setAttribute('aria-label', t); lgBtn.dataset.label = t; lgBtn.setAttribute('aria-expanded', String(!hid));
    lgBtn.hidden = !n; legend.appendChild(lgBtn);                // always the legend's last line
    legendRoom();
  };
  /* a phone: the names on the price chart end with it (terminal.css, M1103); where they are more, they scroll, and only then does
     the legend take the finger */
  const legendRoom = nextFrameOnce(() => {
    const h = chart.panes()[0]?.getHeight() ?? 0; if(!h) return;
    stage.style.setProperty('--p0-h', h + 'px');
    legend.classList.toggle('lg-scroll', legend.scrollHeight > legend.clientHeight + 1);
  });
  const setLg = (hid: boolean, keep = true) => { stage.classList.toggle('legend-hidden', hid); if(keep) store.set(LH_KEY, hid ? '1' : '0'); paintLg(); relayout() };
  lgBtn.onclick = () => setLg(!lgHidden());
  /* EXEC-PANE-ORDER: the pane under the pointer shows its Move up / Move down (a whole pane is an easy target) */
  if(LIVE) {
    let shown: HTMLElement | null = null;
    const show = (el: HTMLElement | null) => { if(shown === el) return; shown?.classList.remove('on'); shown = el; el?.classList.add('on') };
    stage.addEventListener('pointermove', (e: PointerEvent) => {
      const inst = list.find(i => i.moveBox && (() => { const r = paneOfInst(i)?.getHTMLElement()?.getBoundingClientRect(); return r && e.clientY >= r.top && e.clientY <= r.bottom })());
      show(inst ? inst.moveBox : null);
    });
    stage.addEventListener('pointerleave', () => show(null));
  }
  /* QA round 4 (M2): the rows' narrow form (one line, a Filters button) follows the chart's own width, not the window's:
     with both side panels open a 1280 px window leaves the chart about as wide as a tablet */
  const NARROW_PX = 1000;
  const narrowCheck = () => { const on = stage.clientWidth > 0 && stage.clientWidth < NARROW_PX; if(document.documentElement.classList.contains('ind-narrow') !== on) { document.documentElement.classList.toggle('ind-narrow', on); requestAnimationFrame(() => list.forEach(placeRow)) } };
  narrowCheck();
  /* the panes' height changes with the window: a folded pane is sized again */
  /* UD665: and a pane of rows only; asked again two frames later, once the chart has taken the stage's new size */
  { let h = 0; const sized = () => { const nh = chart.panes().reduce((t, pn) => t + pn.getHeight(), 0);
      if(Math.abs(nh - h) > 2 && list.some(i => i.fold || rowsOnly(i) || i.def.minPane?.(i.params))) { h = nh; layoutPanes() } else h = nh };
    new ResizeObserver(() => { narrowCheck(); legendRoom(); sized(); requestAnimationFrame(() => requestAnimationFrame(sized)) }).observe(stage) }
  /* EXEC-FLOW-PANE-FILTERS (user go 2026-11-06; proposal verification/terminal_api/flow_pane_filters): every Flow
     indicator's broker scope, Top N, Rank by, brokers, boards and investors as controls on its own legend row (def.paneFilters,
     derived from its inputs). Top N and Rank by show only for a Top-N scope, the broker list only for Selected (the inputs'
     own `when`); a change is the same as in the settings dialog and one undo step. Clear really empties a list: the
     indicator then draws nothing and its row asks for a choice (EXEC-TERMINAL-LOOK-2, 3). */
  /* QA H1: an open Filters panel closes on a click outside it or on Escape (one document listener for every row) */
  const fltClose = (keep?: Element | null) => document.querySelectorAll('.ind-row.flt-open').forEach(r => { if(keep && r.contains(keep)) return;
    r.classList.remove('flt-open'); r.querySelector('.ind-fltbtn')?.setAttribute('aria-expanded', 'false') });
  document.addEventListener('pointerdown', (e: any) => { if(!e.target.closest?.('.fl-pop')) fltClose(e.target) }, true);
  /* QA R2-M6 (2026-11-06): Escape closes an open panel wherever the focus is (also after a list closed and left it on the
     page); Tab out of the row closes it; the panel follows its row when the window is resized or scrolled */
  document.addEventListener('keydown', (e: any) => { if(e.key !== 'Escape') return; const r = document.activeElement?.closest?.('.ind-row.flt-open') || document.querySelector('.ind-row.flt-open');
    if(r && !document.querySelector('.ind-row.flt-open .fl-pop:not([hidden])')) { fltClose(); (r.querySelector('.ind-fltbtn') as HTMLElement | null)?.focus() } });
  document.addEventListener('focusout', (e: any) => { const r = e.target.closest?.('.ind-row.flt-open'); if(!r) return;
    setTimeout(() => { const a = document.activeElement; if(a && a !== document.body && !r.contains(a)) fltClose() }, 0) });
  const fltPlace = () => document.querySelectorAll<HTMLElement>('.ind-row.flt-open').forEach(r => { const box = r.querySelector('.ind-flt') as HTMLElement, rr = r.getBoundingClientRect();
    box.style.top = Math.max(8, Math.min(rr.bottom + 4, innerHeight - box.offsetHeight - 8)) + 'px' });
  /* QA round 3 (L1): after a resize the rows move once the panes are laid out again, so the panel follows a frame later */
  addEventListener('resize', () => requestAnimationFrame(() => requestAnimationFrame(fltPlace))); addEventListener('scroll', fltPlace, true);
  /* the boxes are over the page (placeBox): they follow the chart when it moves or changes size (a side panel folded, the
     Flow Timeline resized, a pane maximised, the page scrolled) */
  const placeBoxes = () => list.forEach(i => { if(i.box && !i.box.hidden) placeBox(i) });
  new ResizeObserver(() => placeBoxes()).observe(stage); addEventListener('scroll', placeBoxes, true);
  function buildPaneFilters(inst) {
    const keys = inst.def.paneFilters as string[] | undefined;
    if(!keys || !keys.length || !ctx.makeFilter) return;
    const box = document.createElement('span'); box.className = 'ind-flt';
    /* QA round 3 (Q3-H1, R2-M4): on a narrow screen a pane row keeps one line (its value or note shortened); the panel
       repeats them in full */
    const full = document.createElement('span'); full.className = 'ind-fltnote'; box.appendChild(full);
    /* QA H1/H2 (2026-11-06, user "go with your advice"): on a narrow screen the controls fold behind one "Filters" button
       and open as a panel under the row, inside the window, instead of wrapping over the panes */
    const fbtn = document.createElement('button'); fbtn.type = 'button'; fbtn.className = 'ind-fltbtn'; fbtn.textContent = 'Filters';
    fbtn.setAttribute('aria-expanded', 'false'); fbtn.setAttribute('aria-label', `Filters of ${inst.def.name}`);
    inst.row.appendChild(fbtn); inst.row.appendChild(box);
    const place = () => { const r = inst.row.getBoundingClientRect(); box.style.top = Math.max(8, Math.min(r.bottom + 4, innerHeight - box.offsetHeight - 8)) + 'px' };
    const openBox = (o: boolean) => { inst.row.classList.toggle('flt-open', o); fbtn.setAttribute('aria-expanded', String(o)); if(o) place() };
    fbtn.onclick = e => { e.stopPropagation(); openBox(!inst.row.classList.contains('flt-open')) };
    // closing on a click elsewhere and on Escape: one listener for every row (fltClose, below)
    const escH = (t: unknown) => String(t ?? '').replace(/[&<>"]/g, c => ({ '&':'&amp;', '<':'&lt;', '>':'&gt;', '"':'&quot;' } as Record<string, string>)[c]);
    const inp = k => inst.def.inputs.find(f => f.key === k);
    const shown = f => !f.when || f.when(inst.params);
    const codes = () => { const f = inp('brokers'), v = inst.params.brokers; return Array.isArray(v) ? v : f?.resolve ? f.resolve(v, inst.params) : [] };
    const allCodes = () => [...(ctx.flowRows?.brokers || [])].sort();
    /* reviewer 4 (2026-11-06): a change here is one step of the chart's undo timeline, as the same change in the dialog */
    const apply = (k, v) => {
      const before = JSON.stringify(inst.params), hid = inst.hid;
      inst.params = { ...inst.params, [k]:v }; recompute(inst); save(); Ind.onChange && Ind.onChange();
      const after = JSON.stringify(inst.params);
      const set = (json: string) => { const cur = byHid(hid); if(!cur) return; cur.params = JSON.parse(json); recompute(cur); save() };
      if(after !== before) Hist.push({ undo:() => set(before), redo:() => set(after) });
    };
    const summaryOf = (all: () => number, def: string[]) => { const f: any = (s: Set<string>) => s.size === all() ? `All (${all()})` : s.size === 0 ? 'None' : [...s].join(', ');
      f.isModified = (s: Set<string>) => !(s.size === def.length && def.every(x => s.has(x))); return f };
    inst.flt = [];
    const ctl = (k, el: HTMLElement, sync: () => void) => { el.dataset.k = k; box.appendChild(el); inst.flt.push({ root:el, close(){}, refresh(){}, sync:() => { el.hidden = !shown(inp(k)); sync() } }) };
    for(const k of keys) {
      const f = inp(k); if(!f) continue;
      if(f.kind === 'select') {                       // scope and Rank by: a small menu with the input's own options
        const wrap = document.createElement('label'); wrap.className = 'ind-sel';
        wrap.innerHTML = `<span>${k === 'scope' ? 'Broker' : k === 'rank' ? 'Rank by' : escH(f.label)}</span><select aria-label="${escH(f.label)}">${f.options.map(o => `<option value="${escH(o)}">${escH(f.labels?.[o] ?? o)}</option>`).join('')}</select>`;
        const sel = wrap.querySelector('select') as HTMLSelectElement;
        sel.onchange = () => { apply(k, sel.value); sel.blur() };      // QA: the chart's keys (Ctrl+Z, Alt+B) work again at once
        ctl(k, wrap, () => { sel.value = String(inst.params[k] ?? f.def) });
        continue;
      }
      if(f.kind === 'int') {                          // Top N: a number box, kept inside the input's range
        const wrap = document.createElement('label'); wrap.className = 'ind-num';
        wrap.innerHTML = `<span>${k === 'top' ? 'N' : escH(f.label)}</span><input type="number" inputmode="numeric" min="${f.min}" max="${f.max}" step="1" aria-label="${escH(f.label)}">`;
        const box2 = wrap.querySelector('input') as HTMLInputElement;
        /* QA (2026-11-06): an empty or non-numeric box goes back to the current N (not Top 1); the value is applied on Enter
           or when the box is left, so arrow steps are one undo step */
        const commit = () => { const raw = box2.value.trim(), v = Math.round(Number(raw)); if(!raw || !Number.isFinite(v)) { box2.value = String(inst.params[k] ?? f.def); return }
          const c = Math.max(f.min, Math.min(f.max, v)); box2.value = String(c); if(c !== inst.params[k]) apply(k, c) };
        box2.onblur = commit; box2.onkeydown = e => { if(e.key === 'Enter') { e.preventDefault(); commit(); box2.blur() } else if(e.key === 'Escape') { box2.value = String(inst.params[k] ?? f.def); box2.blur() } };
        ctl(k, wrap, () => { if(document.activeElement !== box2) box2.value = String(inst.params[k] ?? f.def) });
        continue;
      }
      const root = document.createElement('div'); root.className = 'fl'; root.dataset.k = k; box.appendChild(root);
      if(k === 'brokers' && f.typed) {
        /* EXEC-FL-UPDATE: a typed list's words ("AK F, BK D"); a click opens the settings, where box A is */
        const b = document.createElement('button'); b.type = 'button'; b.className = 'fl-btn ind-btp'; b.setAttribute('aria-label', `Brokers of ${inst.def.name}: open the settings`);
        b.onclick = e => { e.stopPropagation(); fltClose(); (inst.row.querySelector(':scope > [data-act="cfg"]') as HTMLElement | null)?.click() };
        root.appendChild(b);
        inst.flt.push({ root, close(){}, refresh(){}, sync:() => { root.hidden = !shown(f); /* ERRORS M1413 (B4-F1): a growing list's button names what is drawn, its saved and its automatic brokers, not the stored word ("auto_c" read "None") */
          b.textContent = typedSummary(inst.def.grow ? drawnList(growOf(inst.params, SYMBOL), inst.def.grow.cap) : inst.params.brokers, inst.params.investors) } });
      } else if(k === 'brokers') {
        const state = new Set<string>(codes());
        const summary: any = (s: Set<string>) => s.size === 0 ? 'None' : s.size <= 3 ? [...s].join(', ') : `${s.size} selected`;
        summary.isModified = () => false;
        const api = ctx.makeFilter(root, { title:'Brokers', searchable:true, placeholder:'Search broker code…', grid:true, mono:true, max:f.max,
          getOptions:() => allCodes().map(b => ({ id:b, label:b })), state, summary, onChange:() => apply('brokers', [...state]) });
        api.sync = () => { root.hidden = !shown(f); state.clear(); codes().forEach(b => state.add(b)); api.refresh() };
        inst.flt.push(api);
      } else {
        const opts = k === 'boards' ? BOARDS : INVESTORS, all = () => opts.length;
        const cur = () => Array.isArray(inst.params[k]) ? inst.params[k] : opts.map(o => o.id);
        const state = new Set<string>(cur());
        const api = ctx.makeFilter(root, { title:k === 'boards' ? 'Board' : 'Investor', getOptions:() => opts, state,
          summary:summaryOf(all, Array.isArray(f.def) ? f.def : opts.map(o => o.id)),
          onChange:() => apply(k, opts.map(o => o.id).filter(id => state.has(id))) });
        api.sync = () => { root.hidden = !shown(f); state.clear(); cur().forEach(x => state.add(x)); api.refresh() };   // EXEC-FL-UPDATE: the investor row hides beside a typed list
        inst.flt.push(api);
      }
    }
    inst.flt.forEach(f => f.sync && f.sync());
    /* QA H1 (phone check 2026-11-06): on a narrow screen the row's Hide, Settings and Remove move into the Filters panel, so
       the name keeps its room; they press the row's own buttons */
    const acts = document.createElement('span'); acts.className = 'ind-act';
    /* EXEC-TERMINAL-LAYOUTS: a pane indicator's Collapse joins them there too (on a phone the row keeps one line) */
    for(const [act, label] of [['eye', 'Hide or show'], ...(Ind.addAlert && alertable(inst) ? [['alert', 'Add alert']] : []), ['cfg', 'Settings'], ...(PRESETS ? [['preset', 'Save as preset']] : []), ...(inst.def.box ? [['box', 'Show or hide the box']] : []), ...(inst.def.pickPeriod ? [['pick', inst.def.pickLabel]] : []), ...(inst.def.addBroker ? [['addb', 'Add broker']] : []), ...(inst.def.grow && !inst.def.box ? [['repick', 'Auto: choose the brokers again']] : []), ['del', 'Remove']] as [string, string][]) {
      const b = document.createElement('button'); b.type = 'button'; b.className = 'ind-actbtn'; b.textContent = label; b.dataset.act = act;
      b.onclick = e => { e.stopPropagation(); if(act === 'alert') Ind.addAlert?.(`${list.indexOf(inst)}:`); else (inst.row.querySelector(`:scope > [data-act="${act}"]`) as HTMLElement | null)?.click(); if(act !== 'eye') fltClose() };
      acts.appendChild(b);
    }
    box.appendChild(acts);
    /* a line on the price chart keeps its legend clean: the controls show while the row is pointed at or tapped */
    /* QA M5: the row takes keyboard focus, so Tab reveals its controls (:focus-within) as the pointer does */
    if(inst.def.pane !== 'sub') { box.classList.add('on-hover'); inst.row.tabIndex = 0 }   // QA round 2: no aria-label, so the row's own name and value are read
  }
  /* the colours of a pane in words, at its bottom left (the user 2026-12-27, for the futures indicators of a coin: "label atau legend seperti ini, biar gampang saya bacanya"; "Untuk legend
     kasih opsi untuk hide ya"). `def.keys(params)` -> [output, its palette index (null: its one colour), words], `dot` for the dots past the bars, `word` for words without a colour; the setting `legend` or the × puts it away -> the room it takes, px */
  const keyInk = (inst: any, k: string, i: number | null) => { if(k === 'word') return 'none;width:0;margin-right:-4px'; if(k === 'dot') return inst.parts.some(pt => pt.o.dotFrom) ? DOT_KEY : null; const s = inst.style.out[k], o = inst.parts.find(pt => pt.o.k === k)?.o; if(!s || !o) return null;
    return o.contrast ? alpha(i ? s.cAbove || o.palette[1] : s.cBelow || o.palette[0], o.alpha ?? 1) : i !== null && o.palette ? palInk(s, o, i) : s.color };
  function placeKeys(inst: any, er: DOMRect, sr: DOMRect, axis: number): number {
    const keys = inst.def.keys && inst.params.legend !== 'Hide' && !inst.fold && inst.on !== false ? inst.def.keys(inst.params, inst.raw).map(([k, i, text]) => [keyInk(inst, k, i), text]).filter(x => x[0]) : [];
    /* a low pane keeps its legend, laid over the bars and a little transparent, and the bars keep their height (the user 2026-12-28: "Kotak legendnya dibuat menutupi chart saja") */
    const slim = er.height < 90, shut = !!inst.params.legendShut;
    if(!keys.length) { if(inst.keysEl) inst.keysEl.hidden = true; return 0 }
    if(!inst.keysEl) { const el = inst.keysEl = document.createElement('div'); el.className = 'ind-keys-box'; stage.appendChild(el);
      /* the eye shuts it and opens it where it stands (the user 2026-12-28: "Di sebelah X kayak mata"); the × puts it away until Settings brings it back */
      el.onclick = (e: any) => { const b = e.target.closest('button'); if(!b) return; const eye = b.classList.contains('ldb-eye');
        inst.params = { ...inst.params, ...(eye ? { legendShut:!inst.params.legendShut } : { legend:'Hide' }) }; if(!eye) recompute(inst); placeRow(inst); save(); Ind.onChange && Ind.onChange(); if(eye) (el.querySelector('.ldb-eye') as HTMLElement | null)?.focus({ preventScroll:true }) } }
    const el = inst.keysEl, said = JSON.stringify([shut, keys]), eye = `${shut ? 'Show' : 'Hide'} the colour legend`;
    if(el.dataset.said !== said) { el.dataset.said = said; const words = shut ? [] : keys.map(([c, t]) => `<span><i style="background:${c}"></i>${t}</span>`), tail = words.pop() ?? '';   // the buttons stay with the last words: alone on a line they belonged to nothing
      el.innerHTML = words.join('') + `<div class="ind-keys-end">${tail}<button type="button" class="ldb-eye${shut ? ' off' : ''}" aria-pressed="${!shut}" aria-label="${eye}" title="${eye}">${eyeSvg(!shut)}</button>`
      + (shut ? '' : '<button type="button" class="ind-keys-x" aria-label="Remove this legend" title="Remove this legend (Settings brings it back)">×</button>') + '</div>' }
    /* as large as the indicator's name, whatever size that has here (the user 2026-12-28: "Kotak hitam samakan dengan kotak biru, font size"): 10 px under a mouse, larger on a touch screen */
    const name = inst.row.querySelector(':scope > .ind-k'); if(name) el.style.fontSize = getComputedStyle(name).fontSize;
    el.hidden = false; el.classList.toggle('over', slim); el.style.right = (sr.right - er.right + axis + 6) + 'px'; el.style.bottom = (sr.bottom - er.bottom + (slim ? 0 : 4)) + 'px';
    if(slim && el.getBoundingClientRect().top < inst.row.getBoundingClientRect().top + inst.titleH) { el.hidden = true; return 0 }                                          // lower still: the name comes first, one never lies on the other
    if((el.lastElementChild as HTMLElement).getBoundingClientRect().bottom > el.getBoundingClientRect().bottom + 1) { el.hidden = true; return 0 }                    // a phone's pane has no room for all of them: none, never half
    return slim || shut ? 0 : el.offsetHeight + 6;
  }
  function placeRow(inst) {
    if(inst.def.pane !== 'sub' || !inst.series) return;
    const el = inst.series.getPane().getHTMLElement(); if(!el) return;
    const er = el.getBoundingClientRect(), sr = stage.getBoundingClientRect(), top = er.top - sr.top + 6;
    inst.row.style.top = top + 'px'; { const k = inst.row.querySelector(':scope > .ind-k'); if(k) inst.titlePx = parseFloat(getComputedStyle(k).fontSize) || 10 }
    /* EXEC-TERMINAL-LOOK-3: the row reaches the y-axis, so its filters sit on the right (as the Flow Timeline's); the
       chevron is centred over the axis */
    let axis = 60; try { axis = chart.priceScale('right', inst.series.getPane().paneIndex()).width() || 60 } catch(e) { /* default */ }
    const right = sr.right - er.right;
    /* ERRORS M767 (A9-09): an axis too narrow for its top label and the chevron (a multi-chart cell's) takes the chevron
       at the plot's right edge, the row ending before it; a wider axis keeps it over the axis, clear of its labels */
    /* and so does one whose newest figure stands under it: the chevron hid the unit of it (check round 2026-12-30, A3-1: −56.52K read "−56.5", 5.32M "5.32") */
    if(inst.foldBtn) inst.foldH = inst.foldBtn.offsetHeight || inst.foldH;
    const narrow = inst.foldOff = axis < 62 || badgeUnder(inst, axis); inst.foldAxis = axis;
    inst.row.style.right = (right + axis + 6 + (narrow ? 28 : 0)) + 'px';
    if(inst.foldBtn) { inst.foldBtn.style.top = (top - 2) + 'px'; inst.foldBtn.style.right = (narrow ? right + axis + 2 : right + 3) + 'px' }
    if(inst.moveBox) {                                       // EXEC-PANE-ORDER: centred on the row's first line, left of it
      const line = (inst.row.querySelector('.ind-k') as HTMLElement | null)?.getBoundingClientRect();
      const mid = line && line.height ? line.top - sr.top + line.height / 2 : top + 11;
      /* right against the title (the room between the drawing toolbar and the row), as the user marked it. EXEC-REFINE-17DEC
         RF10: with the Remove button the group is 70 px; it keeps 14 px before the title's text where the room allows and is
         otherwise centred between the drawing toolbar's edge and the text (79 px at the narrowest axis: 4.5 px each side) */
      const tx = (line && line.width ? line.left : inst.row.getBoundingClientRect().left + 4) - sr.left;
      const bar = stage.querySelector(':scope > .dr-bar') as HTMLElement | null, br = bar && bar.offsetWidth ? bar.getBoundingClientRect().right - sr.left : 0;
      const mw = inst.moveBox.offsetWidth, gap = Math.min(14, Math.max(0, (tx - br - mw) / 2));
      /* EXEC-REFINE-23DEC D1 (the user 2026-12-23: "keluar garis/ sentuh garis"): the group stands whole on the left axis,
         6 px before its line, or midway between the drawing toolbar and the line where they stand closer (its × ended 3.5 px
         over the line) */
      let lw = 0; try { lw = chart.priceScale('left', inst.series.getPane().paneIndex()).width() } catch(e) { /* none */ }
      const line0 = er.left - sr.left + lw, x0 = tx - gap - mw, xl = lw ? Math.max(br, Math.min(x0, line0 - mw - Math.min(6, (line0 - br - mw) / 2))) : x0;
      inst.moveBox.style.left = xl + 'px'; inst.moveBox.style.top = (mid - inst.moveBox.offsetHeight / 2) + 'px';
      const subs = list.filter(i => i.def.pane === 'sub'), k = subs.indexOf(inst);
      (inst.moveBox.children[0] as HTMLButtonElement).disabled = k <= 0; (inst.moveBox.children[1] as HTMLButtonElement).disabled = k < 0 || k >= subs.length - 1;
    }
    /* the room over the drawing (paneRoom.ts, UD657), from the row at rest: a row that grows under the pointer (its buttons send
       the filters to a second line) must not move the drawing */
    const at = inst.row.matches(':hover,:focus-within') || inst.row.classList.contains('hov');
    if(!at || !inst.titleH) inst.titleH = inst.row.offsetHeight;
    const room = placeKeys(inst, er, sr, axis), low = room ? Math.min(.45, Math.max(.06, room / er.height)) : .06;
    const want = inst.fold ? 0.2 : paneTop(er.height, { height:inst.titleH, narrow:document.documentElement.classList.contains('ind-narrow') || !!inst.parts?.some((pt: any) => pt.dots || pt.words) /* what stands past a bar's end is never behind the words (EXEC UD1172) */,
      boxes:[...inst.row.querySelectorAll(':scope > .ind-flt, :scope > .ind-fltbtn')].some((b: any) => b.offsetWidth > 0),
      strip:!!inst.parts?.length && inst.parts.every((pt: any) => pt.kind === 'strip') });
    if(Math.abs((inst.topMargin ?? PANE_TOP) - want) > 0.01 || Math.abs((inst.lowMargin ?? .06) - low) > .01) { inst.topMargin = want; inst.lowMargin = low; const k = inst.series.getPane().paneIndex();
      for(const side of ['right', 'left']) try { chart.priceScale(side, k).applyOptions({ scaleMargins:{ top:want, bottom:low } }) } catch(e) { /* no such scale */ } }
    if(inst.row.classList.contains('flt-open')) fltPlace();
    // the row is watched as the pane is: its values, which come after it, may need a second line (ERRORS M1080)
    if(inst.watch !== el) { if(inst.ro) inst.ro.disconnect(); inst.ro = new ResizeObserver(() => placeRow(inst)); inst.ro.observe(el); inst.ro.observe(inst.row); inst.watch = el }
  }

  /* ERRORS M1411 (B4-F7, B5-F9): an axis label of an indicator's pane that a last-value badge or the fold chevron would cover in
     part is left out (CHART_INTERACTIONS.md C1: no tick label under a chip), as the Flow Timeline's under its legend. Only the
     axis' own labels go through here (tickmarksFormatter); the badges and the crosshair's chip keep their text */
  const TICK_CLEAR = 14;                                   // half a badge (8.5 px) and half a label's figures (5 px)
  const lastBadges = (inst, left: boolean): number[] => { const own = !left && inst.badgePrim ? inst.badgePrim.axis.map(a => a.coordinate()) : [];
    return own.length ? own : (inst.parts || []).flatMap(pt => { if(!pt.series || (pt.o.scale === 'left') !== left || !partShown(inst, pt) || !pt.series.options().lastValueVisible) return [];
      const d = pt.series.dataByIndex(N - 1, -1), y = d && isN(d.value) ? pt.series.priceToCoordinate(d.value) : null; return y === null ? [] : [y] }) };
  /** the figures the last-value badges say, and where */
  const badgesSaid = (inst): [number, string][] => { const own = inst.badgePrim ? inst.badgePrim.axis.map(a => [a.coordinate(), a.text()] as [number, string]) : [];
    return own.length ? own : (inst.parts || []).flatMap(pt => { if(!pt.series || pt.o.scale === 'left' || !partShown(inst, pt) || !pt.series.options().lastValueVisible) return [];
      const d = pt.series.dataByIndex(N - 1, -1), y = d && isN(d.value) ? pt.series.priceToCoordinate(d.value) : null; return y === null ? [] : [[y, pt.series.priceFormatter().format(d.value)]] }) };
  /** whether a badge would reach under the chevron over the axis (it stands 4 px under the pane's top, 3 px from its right): a badge gives way upwards to one right below it; near its edge the chevron stays where it is */
  const badgeUnder = (inst, axis: number): boolean => { const h = inst.foldH; if(!h) return false; try { const all = badgesSaid(inst).sort((a, b) => a[0] - b[0]);
    return all.some(([y, t], k) => y - (all[k + 1] ? Math.max(0, 18 - (all[k + 1][0] - y)) : 0) < 4 + h + (inst.foldOff ? 14 : 9) && tickWidth(t) + 9 > axis - 3 - h) } catch(e) { return false } };
  /** the axis was drawn again: a figure that moved under the chevron, or an axis that grew, places the row again */
  const foldAgain = (inst) => { if(inst.foldAsk || !inst.foldBtn) return; inst.foldAsk = requestAnimationFrame(() => { inst.foldAsk = 0; if(!inst.series || !list.includes(inst)) return;
    let axis = 0; try { axis = chart.priceScale('right', inst.series.getPane().paneIndex()).width() } catch(e) { /* a pane being removed */ } if(axis && (axis !== inst.foldAxis || (axis < 62 || badgeUnder(inst, axis)) !== inst.foldOff)) placeRow(inst) }) };
  /** the fold chevron over the pane's axis: the lowest line it covers, and the room left of it for a label (null: not over the axis) */
  const chevronOn = (inst): { foot: number; room: number } | null => { const b = inst.foldBtn as HTMLElement | null, el = inst.series?.getPane?.()?.getHTMLElement?.(); if(!b || !el || !b.offsetHeight) return null;
    let w = 0; try { w = chart.priceScale('right', inst.series.getPane().paneIndex()).width() } catch(e) { /* no such scale */ }
    const r = b.getBoundingClientRect(), p = el.getBoundingClientRect(); return w < 62 || inst.foldOff ? null : { foot:r.bottom - p.top + 4, room:r.left - (p.right - w) } };     // a narrow axis has it over the plot (placeRow)
  /** the same for the arrow itself, without the button round it: a name of a row may stand beside it */
  const chevronInk = (inst): { foot: number; room: number } | null => { const c = chevronOn(inst), s = c && inst.foldBtn.querySelector('svg')?.getBoundingClientRect(), b = s && inst.foldBtn.getBoundingClientRect(); return s && b ? { foot:c!.foot - 2 - (b.bottom - s.bottom), room:c!.room + s.left - b.left - 3 } : c };
  const tickCtx = document.createElement('canvas').getContext('2d');
  const tickWidth = (text: string): number => { const f = (chart.options() as any).layout; tickCtx!.font = `${f?.fontSize || 12}px ${f?.fontFamily || 'Inter, sans-serif'}`; return tickCtx!.measureText(text).width + 12 };   // with the axis' padding before it
  const clearTicks = (inst, fmt: (v: number) => string, series: () => any, left = false) => (vs: readonly number[]) => {
    let ys: number[] = [], chev: ReturnType<typeof chevronOn> = null; try { ys = lastBadges(inst, left); chev = left ? null : chevronOn(inst); if(!left) foldAgain(inst) } catch(e) { /* a pane being built or removed */ }
    return vs.map(v => { let y: number | null = null; try { y = series()?.priceToCoordinate(v) ?? null } catch(e) { /* as above */ }
      return y !== null && (chev && y < chev.foot && tickWidth(fmt(v)) > chev.room || ys.some(b => Math.abs(b - y!) < TICK_CLEAR)) ? '' : fmt(v) });
  };
  /* what makes the series (data/plotKey.ts): a change rebuilds them */
  /* registry indicators: one chart series per plotted output (state outputs only drive colours) */
  /** the names of the rows bars stand in (`base`), each at its row's middle: the first row of an output on top */
  const rowNames = (inst) => (): [string, number | null][] => inst.parts.flatMap(pt => (pt.o.axisNames || []).map((name: string, k: number): [string, number | null] => [name, pt.series?.priceToCoordinate(pt.o.base + .4 - k) ?? null]));
  /** the letters of an indicator's title, never larger than the axis' own, for what is written beside its rows (read where the title is placed, never while drawing) */
  const titleFont = (inst) => ({ px:Math.min(12, inst.titlePx || 10), family:(chart.options() as any).layout?.fontFamily || 'Inter, sans-serif' });
  function buildParts(inst, intoPane?: number) {
    const r = inst.def.reg, panel = r.zone === 'panel';
    const scale = r.zone === 'overlay' ? 'left' : r.zone === 'volume' ? 'volume' : 'right';
    let paneIdx = panel ? (intoPane ?? chart.panes().length) : 0;
    // EXEC-TERMINAL-FLOW-IND: a Flow indicator's outputs depend on its plot choice (histogram or line)
    const outs = inst.outs = inst.def.outsOf ? inst.def.outsOf(inst.params) : r.outs;
    inst.plotKey = plotKeyOf(outs);
    const opts: any = { priceScaleId:scale, lastValueVisible:panel, priceLineVisible:false, crosshairMarkerVisible:false };
    if(r.zone !== 'overlay') opts.priceFormat = { type:'custom', formatter:inst.def.axisFmt ? v => inst.def.axisFmt(inst.params, v) : inst.def.format, minMove:inst.def.minMove };
    let left = false;
    const mk0 = (type, extra) => { let s: any = null; const o = { ...opts, ...extra }, f = o.priceFormat;
      if(panel && f?.formatter) o.priceFormat = { ...f, tickmarksFormatter:clearTicks(inst, f.formatter, () => s, o.priceScaleId === 'left') };
      s = chart.addSeries(type, o, paneIdx); paneIdx = s.getPane().paneIndex(); return s };
    inst.parts = [];
    outs.forEach(o => {
      if(o.r === 'state') return;
      /* EXEC-TERMINAL-IND-EDIT (user 2026-11-05, FL34 "sumbu kedua"): an output may have its own number format and, in a
         pane, its own scale on the left (a change in points beside a level in %) */
      const own = { ...(o.noBadge ? { lastValueVisible:false } : {}), ...(o.fmt ? { priceFormat:{ type:'custom', formatter:o.axis || o.fmt, minMove:o.minMove ?? inst.def.minMove } } : {}),
        ...(panel && o.scale === 'left' ? { priceScaleId:'left' } : {}),
        /* EXEC-RP-LOOK-2 (X, user 2026-11-08: "menambah sumbu Y axis disebelah kanan dalam satuan XXX lot"): a line on the
           price chart in another unit has the price pane's right axis, its value and name beside the line's end */
        ...(!panel && o.scale === 'right' ? { priceScaleId:'right', lastValueVisible:true } : {}) };
      if(panel && o.scale === 'left') left = true;
      const mk = (type, extra) => mk0(type, { ...own, ...extra });
      if(o.r === 'marker') inst.parts.push({ o, kind:'marker', series:null, plugin:null });      // marks under the candles
      /* UD185 (FL57): a bubble under the candle (net buy) or over it (net sell), sized by the value, on the days its `shown`
         output marks; or, with the Style "column", that candle's column tinted (a full-height bar on a scale of its own) */
      else if(o.r === 'bubble') inst.parts.push({ o, kind:'bubble', series:mk0(L.HistogramSeries, { priceScaleId:'bubble-col', lastValueVisible:false, priceLineVisible:false,
        priceFormat:{ type:'custom', formatter:() => '', minMove:1 } }), plugin:null });
      else if(o.r === 'histogram') inst.parts.push({ o, kind:'hist', series:mk(L.HistogramSeries, { base:o.base ?? 0 }) }), o.axisNames && inst.parts.filter(pt => pt.o.axisNames).length === 1 && inst.parts.at(-1).series.attachPrimitive(new RowNames(rowNames(inst), axisInk, () => drawn(inst), () => titleFont(inst), () => chevronInk(inst)));      // `base`: bars that stand in a row of their own, one over the other, each row named on the axis
      /* EXEC-RP-LOOK-2 C (user 2026-11-08: "Strip panas satu baris hanya untuk FL26"): one cell per candle at a fixed height,
         its colour the direction and its strength the value's size; the value itself is read in the legend */
      /* UD665: or a block per run in two lanes, the lanes named on the axis (Buy, Sell); the figure is read in the legend too */
      else if(o.r === 'strip' || o.r === 'blocks') {            // a custom series: small rounded cells, not full-height bars
        const s = chart.addCustomSeries(new StripSeries((L as any).customSeriesDefaultOptions, o.r), { ...opts, ...own, lastValueVisible:false, priceLineVisible:false,
          priceFormat:{ type:'custom', formatter:() => '', minMove:1 } }, paneIdx);       // the cell's height is no value: no number on the axis
        paneIdx = s.getPane().paneIndex(); inst.parts.push({ o, kind:'strip', series:s });
        if(o.r === 'blocks') s.attachPrimitive(new AxisNames(LANE_NAMES, axisInk, () => drawn(inst)));
      }
      /* EXEC-RP-LOOK-2 C (user 2026-11-08 "Kolom kotak tanpa ruang kosong"): one square per unit of the value, stacked from 0,
         under the title row as measured (ERRORS M1503: a fixed 30 px left the tallest column behind the row's boxes) */
      else if(o.r === 'cells') {
        const s = chart.addCustomSeries(new StripSeries((L as any).customSeriesDefaultOptions, 'cells', () => inst.topMargin ?? PANE_TOP), { ...opts, ...own, lastValueVisible:false, priceLineVisible:false,
          priceFormat:{ type:'custom', formatter:() => '', minMove:1 } }, paneIdx);
        paneIdx = s.getPane().paneIndex(); inst.parts.push({ o, kind:'cells', series:s });
      }
      else if(o.r === 'segmented_line') inst.parts.push({ o, kind:'seg', series:mk(L.LineSeries, {}), series2:mk(L.LineSeries, { lastValueVisible:false }) });
      else if(o.r === 'dots') inst.parts.push({ o, kind:'dots', series:mk(L.LineSeries, { lineVisible:false, pointMarkersVisible:true }) });
      /* EXEC-PINE-INDICATORS: a stepped line (registry `step`, Pine plot.style_stepline: EDGE Price Action's levels) */
      else inst.parts.push({ o, kind:'line', series:mk(L.LineSeries, o.step ? { lineType:L.LineType.WithSteps } : {}) });
    });
    inst.series = inst.parts.find(pt => pt.series)?.series || null;
    /* a pane's guides need a painted series to hang on; when no line of the indicator is shown with values (every line
       hidden, or empty on a timeframe without bars) they hang on this one: no line, no value, no marker, only data at a
       guide level while it hosts them (checker rc1215b B4-01, ERRORS M747: RSI with its line hidden lost 30 and 70) */
    inst.guideHost = panel && (r.guides.length || r.levelsParam || (r.guideParams && r.guideParams.length))
      ? mk0(L.LineSeries, { lineVisible:false, lastValueVisible:false, priceLineVisible:false, crosshairMarkerVisible:false, color:'rgba(0,0,0,0)',
          // its one value would give the pane no range: the scale spans the guide levels while it hosts them
          autoscaleInfoProvider:() => { const lv = inst.guideHostData !== false ? guideLevels(inst) : [];
            if(!lv.length) return null; const lo = Math.min(...lv), hi = Math.max(...lv), pad = hi > lo ? 0 : 1;
            return { priceRange:{ minValue:lo - pad, maxValue:hi + pad } } } }) : null;
    inst.guideHostData = false;
    /* keep visible reference levels inside the pane (e.g. RSI 30 / 70), on every series of the pane: the first one can be
       hidden or empty (I67's SMI +1 on a timeframe the stock has no bars of; ERRORS M732, rc1215 A1-01) */
    if(panel && (r.guides.length || r.levelsParam || (r.guideParams && r.guideParams.length))) inst.parts.forEach(pt => pt.series && pt.series.applyOptions({ autoscaleInfoProvider:orig => {
      const res = orig(), lv = drawn(inst) && inst.style.guides.on ? guideLevels(inst) : [];
      if(!res || !res.priceRange || !lv.length) return res;
      return { ...res, priceRange:{ minValue:Math.min(res.priceRange.minValue, ...lv), maxValue:Math.max(res.priceRange.maxValue, ...lv) } };
    } }));
    /* EXEC-ASSET-DERIVATIVES: a definition with a rule of its own for what its parts ask of the pane (null: nothing) */
    if(panel && inst.def.scaleOf) inst.parts.forEach(pt => pt.series && pt.series.applyOptions({ autoscaleInfoProvider:orig => { const res = orig();
      /* the values in view themselves: the library's own range of a bar always holds its base, 0 */
      const seen = () => { const at = chart.timeScale().getVisibleLogicalRange(), a = inst.disp?.[pt.o.k]; let lo = Infinity, hi = -Infinity; if(at && a) for(let i = Math.max(0, Math.ceil(at.from)), e = Math.min(a.length - 1, Math.floor(at.to)); i <= e; i++) if(isN(a[i])) { lo = Math.min(lo, a[i]); hi = Math.max(hi, a[i]) } return lo <= hi ? { minValue:lo, maxValue:hi } : null };
      const priceRange = res?.priceRange && inst.def.scaleOf(pt, res.priceRange, seen); return priceRange ? { ...res, priceRange } : null } }));
    /* UD664: a display with a range of its own: the zero in the middle, both sides as high (after the guides' provider, whose level it holds) */
    if(panel && inst.def.rangeOf?.(inst.params, 0, 0)) inst.parts.forEach(pt => pt.series && pt.series.applyOptions({ autoscaleInfoProvider:orig => { const res = orig(), at = res?.priceRange;
      return { ...res, priceRange:inst.def.rangeOf(inst.params, at?.minValue ?? 0, at?.maxValue ?? 0) } } }));
    if(panel && inst.def.served?.(inst.params) && Heat.isStockView(inst.params)) inst.parts.find(pt => pt.series)?.series.attachPrimitive(new AxisNames([['Oversold', h => Math.max(14, h * .1)], ['Overbought', h => h - 10]], axisInk, () => drawn(inst)));
    if(inst.def.fill) { const host = inst.parts.find(p => p.o.k === inst.def.fill[0]); if(host){ inst.fillPrim = new BandFill(); host.series.attachPrimitive(inst.fillPrim) } }
    if(inst.def.fills) inst.fillPrims = inst.def.fills.map(f => { const host = inst.parts.find(p => p.o.k === f.a && p.series); if(!host) return null;
      const prim = new BandFill(); host.series.attachPrimitive(prim); return { f, prim } }).filter(Boolean);
    if(panel && left) chart.priceScale('left', paneIdx).applyOptions({ visible:true, scaleMargins:{ top:PANE_TOP, bottom:.06 } });
    /* a strip's cells sit under the legend row of its short pane (EXEC-RP-LOOK-2 C) */
    const strip = inst.parts.length && inst.parts.every(pt => pt.kind === 'strip');
    if(panel) { inst.topMargin = inst.lowMargin = undefined; chart.priceScale('right', paneIdx).applyOptions({ scaleMargins:strip ? { top:.5, bottom:.1 } : { top:PANE_TOP, bottom:.06 } }); layoutPanes() }   // placeRow measures the room its title needs
  }
  /* EXEC-ALPHA-SMI-MTF: a registry row's `guideParams` names parameters whose values are guide levels too (Pine's
     `hline(input)`: Overbought and Oversold), so a level follows its parameter and is never a data series of the
     Screener and the Backtest; they are drawn and scaled with the row's own guides and its guide switch */
  const paramLevels = inst => (inst.def.reg?.guideParams || []).map(k => Number(inst.params[k])).filter(Number.isFinite);
  const guideLevels = inst => { const lv = String(inst.style.guides.levels).split(/[,;|\s]+/).filter(Boolean).map(Number).filter(Number.isFinite); return [...(inst.def.guidesFor ? inst.def.guidesFor(inst.params, lv) : lv), ...paramLevels(inst)] };
  const STATE_COLORS = ['#089981', '#8b5a2b', '#0070f3', '#d6409f'];   // Market Facilitation: green, fade, fake, squat
  /* ERRORS M1405 (B2-F13): what the four bar colours say, in the settings window (a colour with a meaning has its key) */
  const STATE_WORDS = ['Index up, volume up', 'Index down, volume down', 'Index up, volume down', 'Index down, volume up'];
  const stateKey = `<ul class="idlg-key" aria-label="Bar colours">${STATE_WORDS.map((w, k) => `<li><i style="background:${STATE_COLORS[k]}"></i>${w}</li>`).join('')}</ul>`;
  /* EXEC-QA5-FIX (re-test 2026-11-07, agent 5 N1): Lightweight Charts 5.2 joins the points on either side of a whitespace
     item, so a gap is made by colouring the segment into it transparent: a point's colour is the colour of the segment
     that starts there. Every point followed by an empty one (before a later value) is made transparent. */
  const GAP = 'rgba(0,0,0,0)';
  const gapped = (pts: any[]) => { let later = false;
    for(let i = pts.length - 1; i >= 0; i--){ const has = pts[i].value !== undefined;
      if(has && later && i + 1 < pts.length && pts[i + 1].value === undefined) pts[i] = { ...pts[i], color:GAP };
      if(has) later = true }
    return pts };
  /* U3 (EXEC-TERMINAL-LAG-2, measured before it entered): a line's data runs from its first to its last value; the bars
     before its start (an anchor or start on the first candle in view) and after its end carry no point. setData of the
     whole history was the cost of a recompute; whitespace inside the run stays (a gap is never bridged). A line with no
     value at all keeps every bar as whitespace, as before. */
  const inRange = (a: any[], f: (v: any, i: number) => any) => {
    let lo = 0, hi = a.length - 1;
    while(lo <= hi && (a[lo] === null || a[lo] === undefined)) lo++;
    while(hi >= lo && (a[hi] === null || a[hi] === undefined)) hi--;
    if(lo > hi) { lo = 0; hi = a.length - 1 }
    const out: any[] = [];
    for(let i = lo; i <= hi; i++) { const r = f(a[i], i); if(Array.isArray(r)) { for(const x of r) out.push(x) } else out.push(r) }
    return out;
  };
  function refreshMulti(inst) {
    const r = inst.def.reg, st = inst.style, p = inst.params, N2 = N, off = st.offset | 0, op = (st.opacity ?? 100) / 100;
    const ret = r.zone === 'overlay' && ctx.displayMode === 'return', base = closes[0], conv = v => ret ? (v / base - 1) * 100 : v;
    const shift = a => { const o = new Array(N2).fill(null); if(a) a.forEach((v, i) => { const j = i + off; if(v !== null && j >= 0 && j < N2) o[j] = v }); return o };
    inst.disp = {}; (inst.outs || r.outs).forEach(o => { inst.disp[o.k] = shift(inst.raw[o.k]) });
    /* FL23, FL52: the brokers' codes; A3-02 (check round agents_20261215-flupdate-r1): an entry of a typed list ("AK:F",
       "@inst:D") is shown as its words ("AK F", "Institutional-heavy D"), the entry kept as the line's key (pt.o.entry) */
    /* EXEC-FEATURE-ADD-17DEC FA5 (C20): a split line's words are its broker and side ("AK·F", raw._names) and a Domestic one
       (raw._side 'D') is dashed in its broker's lighter shade, its tag's text dark (`dom`) */
    if(inst.raw._labels) inst.parts.forEach((pt, j) => { if(pt.o.k !== 'total') { const e = inst.raw._labels[j];
      pt.o = { ...pt.o, entry:e, label:e ? inst.raw._names?.[j] ?? entryLabel(e) : `Broker ${j + 1}`, slot:j, dom:!!e && inst.raw._side?.[j] === 'D' } } });
    /* EXEC-TERMINAL-REFINE R4: Broker Inventory's lines (FL23, FL52) in their brokers' colours, the right panel's
       (data/brokerColors.ts: a broker keeps its colour when another leaves the list). A slot's colour the user did not change
       (its default, or the broker colour written here last: `auto`) follows the broker drawn in it; one the user chose stays */
    if(inst.def.invColors && inst.raw._labels) {
      /* FA4, FA5: the list's own brokers hold their colours (raw._hold: the lines a Net accum or Net dist box hides too, and a
         split broker's two lines one colour), the line's colour from its definition (a Domestic line's lighter shade) */
      const codes = ((inst.raw._hold || inst.raw._labels) as string[]).filter(Boolean); BROKER_COLORS.hold('ind' + inst.uid, codes);
      inst.parts.forEach(pt => { const e = pt.o.entry, s = st.out[pt.o.k]; if(!e || !s || pt.o.k === 'total') return;
        if(s.color === s.auto || (s.auto === undefined && s.color === pt.o.color)) { const c = inst.def.lineColor ? inst.def.lineColor(inst.raw, pt.o.slot) : brokerColor(e); s.color = c; s.auto = c } });
    }
    /* EXEC-INV-SYNC (user 2026-11-01: "Ditambahin juga ... nama brokernya di sebelah kanannya ... KZ - 234.1K"): a line whose
       name comes from the data (Broker Inventory's brokers) names itself beside its value on the axis */
    if(inst.raw._labels && !inst.def.endLabels) inst.parts.forEach(pt => { if(pt.series && pt.kind !== 'marker') setOptions(pt.series, { title:pt.o.k === 'total' ? 'Total' : pt.o.label || '' }) });
    paintLoaders(inst);
    if(inst.def.endLabels) { const host = inst.parts.find(pt => pt.series)?.series;
      if(inst.endPrim && inst.endHost !== host) { try { inst.endHost.detachPrimitive(inst.endPrim) } catch(e) {} inst.endPrim = null }
      if(!inst.endPrim && host) { inst.endPrim = new EndLabels(inst); host.attachPrimitive(inst.endPrim); inst.endHost = host } }
    const own2 = badged(inst), stack = own2.length > 1;      // AxisBadges below
    { const host = stack ? own2[0].series : null;
      if(inst.badgePrim && inst.badgeHost !== host) { try { inst.badgeHost.detachPrimitive(inst.badgePrim) } catch(e) { /* a series taken away */ } inst.badgePrim = null; inst.badgeHost = null }
      if(host && !inst.badgePrim) { inst.badgePrim = new AxisBadges(inst); host.attachPrimitive(inst.badgePrim); inst.badgeHost = host } }
    const breaks = new Set((inst.raw._breaks || []).map(i => i + off));         // calculation restarts here: never draw a line into this bar
    const dir = inst.disp.direction, T = i => ohlc[i].time;
    // EXEC-FLOW-NEW-3: an output a parameter turns off (FL50 verdict, FL51 cost lines, a reference line) is not drawn (partShown)
    const shown = pt => partShown(inst, pt);
    const own = pt => pt.o.scale === 'right' && r.zone === 'overlay';          // a line on the price pane's right axis
    inst.parts.forEach(pt => {
      /* EXEC-PINE-INDICATORS: an output drawn see-through as its source draws it (registry `alpha`, 0..1: EDGE Extract's
         levels at TradingView's transparency) */
      /* UD31: an output's own opacity (the colour box, indicators drawn on the price chart) */
      /* checker S-8: a stored opacity or line style that is not one of the box's values reads as its default */
      /* the highlighted brokers (ctx.invHL): theirs drawn a pixel wider, every other broker line of a growing list faded */
      /* EXEC-FEATURE-ADD-17DEC FA3: Loaders' cost lines (FL51) too, every definition whose box rows highlight (def.hl) */
      const hb = !!inst.def.hl && pt.o.k !== 'total' && !!ctx.invHL?.size, hon = hb && ctx.invHL!.has(partKey(pt)), hw = hon ? 1 : 0;
      const s = st.out[pt.o.k], a = inst.disp[pt.o.k], vis = shown(pt), ao = op * (pt.o.alpha ?? 1) * (opacityOf(s) / 100) * (hb && !hon ? 0.22 : 1), c1 = alpha(s.color, ao), c2 = alpha(s.color2 || s.color, ao);
      const ls = LINE_STYLES[pt.o.dom ? 'Dashed' : lineStyleOf(s)];          // FA5 (C20): a split Domestic line is dashed
      /* re-test Q2: the axis shows the last value only when the last candle has one (an empty end showed 1.68× of 30 Oct) */
      const cv = own(pt) ? (v => v) : conv;                   // the right axis is not the price: no return conversion
      /* a growing broker list (FL23, FL52) labels its lines on the axis itself (EndLabels: each broker's last value, in its
         colour, white text, also when the prices run past the broker data): the series' own label stays off */
      /* ERRORS M1411 (B1-F6): a line on the volume's own scale (Vol SMA, Vol EMA) has no axis of its own: its label stood among the prices and
         again in the right margin; the legend has the figure */
      if(pt.series && r.zone !== 'volume' && (r.zone !== 'overlay' || own(pt)) && pt.kind !== 'marker' && pt.kind !== 'strip' && pt.kind !== 'cells' && !pt.o.noBadge) setOptions(pt.series, { lastValueVisible:inst.def.grow || (stack && own2.includes(pt)) ? false : a ? a[a.length - 1] !== null && a[a.length - 1] !== undefined : false });
      if(pt.kind === 'bubble') {
        /* CHK1210-A3-5: on an intraday chart the session's figure is on every candle of the session: its mark goes on the
           session's last candle only */
        const lastOfDay = (i: number) => !DAY || i === N - 1 || DAY.dayOf[i] !== DAY.dayOf[i + 1];
        const on0 = inst.disp[pt.o.on || 'shown'] || [], on = DAY && !pt.o.every ? on0.map((x, i) => lastOfDay(i) ? x : null) : on0, column = p.style === 'column', host = ctx.chartStyle === 'line' || ctx.displayMode === 'return' ? ctx.mainLine : ctx.candle;
        const big = Math.max(1, ...(a || []).map((v, i) => on[i] === 1 && isN(v) ? Math.abs(v) : 0)), share = (v: number) => Math.sqrt(Math.abs(v) / big);
        if(pt.plugin && pt.host !== host) { pt.plugin.detach(); pt.plugin = null }
        if(!pt.plugin) { pt.plugin = pt.o.count ? putMarks(host) : L.createSeriesMarkers(host, []); pt.host = host }
        /* `count`: what is marked is a number of signs, drawn as the setting `mark_style` says (app/signMarks.ts) */
        if(pt.o.count) { pt.plugin.set(vis ? inRange(a, (v, i) => on[i] === 1 && isN(v) && v !== 0 ? [{ i, v, color:alpha(v >= 0 ? s.color : (s.color2 || s.color), ao), ...(pt.o.paleFrom ? { pale:inst.disp[pt.o.paleFrom]?.[i] === 1 } : {}), ...(pt.o.warnFrom ? { warn:inst.disp[pt.o.warnFrom]?.[i] === 1 } : {}), ...(inst.def.markText ? { text:inst.def.markText(i, inst.raw, p) } : {}) }] : []) : [], { style:p.mark_style === 'Boxes' ? 'Boxes' : 'Badge', of:inst.def.markOf?.(p) ?? 5 },
          vis && inst.def.levelsOf ? inst.def.levelsOf(inst.raw, p).map(l => ({ ...l, color:l.up ? s.color : (s.color2 || s.color) })) : []); return }
        pt.series.priceScale().applyOptions({ scaleMargins:{ top:0, bottom:0 }, visible:false });
        setPoints(pt.series, vis && column ? inRange(a, (v, i) => on[i] === 1 && isN(v) ? [{ time:T(i), value:1, color:alpha(v >= 0 ? s.color : (s.color2 || s.color), ao * (.1 + .22 * share(v))) }] : [{ time:T(i) }]) : []);
        setOptions(pt.series, { visible:vis && column });
        pt.plugin.setMarkers(keyedMarkers(vis ? inRange(a, (v, i) => on[i] === 1 && isN(v) && v !== 0 ? [{ time:T(i), position:v >= 0 ? 'belowBar' : 'aboveBar',
          color:alpha(v >= 0 ? s.color : (s.color2 || s.color), column ? ao : ao * .7), shape:column ? (v >= 0 ? 'arrowUp' : 'arrowDown') : 'circle', size:column ? .6 : .6 + 2.6 * share(v) }] : []) : []));
        return;
      }
      if(pt.kind === 'marker') {
        /* EXEC-TERMINAL-FLOW-IND: a mark under each candle where the indicator holds (FL09, FL27), on the series drawn */
        /* EXEC-PINE-INDICATORS: a mark as its source draws it (registry `marker` {shape, position, text, size, on}): on the
           price series (aboveBar, belowBar) or, with `on`, at another output's value on that output's own series (a label
           at an oscillator's value: atPriceTop, atPriceBottom, atPriceMiddle). Without `marker`, an arrow under the candle. */
        const m = pt.o.marker || {}, onPart = m.on ? inst.parts.find(q => q.o.k === m.on && q.series) : null, at = m.on ? inst.disp[m.on] : null;
        const host = onPart ? onPart.series : ctx.chartStyle === 'line' || ctx.displayMode === 'return' ? ctx.mainLine : ctx.candle;
        /* a mark as a Pine label (marker.style 'label', marker.size as Pine's size): a box at the output's value (`on`),
           below it (atPriceBottom) or above it (atPriceTop); without `on`, over the candle (aboveBar, Pine's
           yloc.abovebar) or under it (belowBar); its text in marker.textColor (checker V2-3: Inside Bar's labels) */
        const onBar = !at && (m.position === 'aboveBar' || m.position === 'belowBar');
        if(m.style === 'label' && (at || onBar)) {
          if(pt.labelPrim && pt.labelHost !== host) { try { pt.labelHost.detachPrimitive(pt.labelPrim) } catch(e) {} pt.labelPrim = null }
          if(!pt.labelPrim) { pt.labelPrim = new LabelPrim(); host.attachPrimitive(pt.labelPrim); pt.labelHost = host }
          const above = at ? m.position === 'atPriceTop' : m.position === 'aboveBar', src = at || (above ? BARS.H : BARS.L);
          pt.labelPrim.set(vis ? inRange(a, (v, i) => { const j = i; return v === 1 && isN(src[j]) ? [{ i, price:at ? cv(src[j]) : conv(src[j]), text:m.text || '', bg:c1,
            fg:m.textColor || '#ffffff', dir:above ? 'down' : 'up', size:m.size, ...(at ? {} : { gap:3 }) }] : [] }) : []);
          return;
        }
        if(pt.plugin && pt.host !== host) { pt.plugin.detach(); pt.plugin = null }
        if(!pt.plugin) { pt.plugin = L.createSeriesMarkers(host, []); pt.host = host }
        const mark = (i: number) => at ? (isN(at[i]) ? { position:m.position || 'atPriceMiddle', price:cv(at[i]) } : null) : { position:m.position || 'belowBar' };
        pt.plugin.setMarkers(keyedMarkers(vis ? inRange(a, (v, i) => { const w = v === 1 && mark(i); return w ? [{ time:T(i), ...w, color:c1, shape:m.shape || 'arrowUp', size:m.size ?? 1, ...(m.text ? { text:m.text } : {}) }] : [] }) : []));
        return;
      }
      /* U2 (EXEC-TERMINAL-LAG-2, user 2026-11-22): a line not drawn (the indicator hidden or folded, the output off) gets no
         data. Sending the data (setData of every bar) is the cost of a recompute; the numbers themselves (inst.disp, above,
         which the legend reads) are cheap and stay current, so the legend never shows an old value. Every path that shows
         it again (eye, unfold, the output's switch, a setting) runs refresh, which sends the data then. */
      if(!vis) { [pt.series, pt.series2].filter(Boolean).forEach(se => setOptions(se, { visible:false })); pt.words?.set(null); return }
      if(pt.kind === 'hist' && pt.o.quad) {
        /* EXEC-DQ-SIZE (FL49): the quadrant's colour, the bar as tall as |Foreign| + |Domestic| */
        const size = (inst.raw && inst.raw[pt.o.size]) || [];
        setPoints(pt.series, inRange(a, (v, i) => v === null || v === undefined || size[i - off] == null ? [{ time:T(i) }]
          : [{ time:T(i), value:size[i - off], color:alpha(quadColor(s, pt.o, v), op) }]));
        setOptions(pt.series, { visible:vis });
      } else if(pt.kind === 'hist') {
        const rising = /rising/.test(pt.o.rule), states = s.states && /optional_state/.test(pt.o.rule), V = BARS.V;
        /* EXEC-ALPHA-INDICATORS: a bar coloured from a palette by another output's index (registry `palette` and
           `paletteFrom`, as a line's: an orange bar on a spike, grey otherwise; FL53: the line the user picks), the user's
           colours where set */
        const pal = paletteSource(pt.o, inst.params, inst.disp);
        /* UD186: a fixed palette (a bar left as is, Bar N: orange above its reference line) keeps its own colours */
        /* CHK1210-A2-1: a bar inside FL34's STD band is the user's own colour faded, not a fixed pale one */
        /* UD188: a contrast as Block Money's: grey below its line, orange above, both the Style tab's colours */
        const palColor = (i: number) => { const k = pal ? pal[i] : null; if(pt.o.contrast && (k === 0 || k === 1)) return alpha(k ? (s.cAbove || pt.o.palette[1]) : (s.cBelow || pt.o.palette[0]), op * (pt.o.alpha ?? 1)); if(pt.o.bandFade && isN(k) && k >= 0 && k <= 3) return alpha(k % 2 ? (s.color2 || s.color) : s.color, op * (k >= 2 ? .4 : 1));
          return isN(k) && pt.o.palette[k] ? alpha(palInk(s, pt.o, k), op) : null };
        /* EXEC-QA5-FIX (QA 2026-11-07, agent 5 F1): a day without a value is a gap (whitespace), never bridged */
        setPoints(pt.series, inRange(a, (v, i) => v === null ? [{ time:T(i) }] : [{ time:T(i), value:pt.o.mirror ? -v : v,   // UD186: a Sell bar down
          color: palColor(i) || (pt.o.lineInk ? c1 : states ? (i && a[i - 1] !== null ? alpha(STATE_COLORS[v >= a[i - 1] ? (V[i] >= V[i - 1] ? 0 : 2) : (V[i] >= V[i - 1] ? 3 : 1)], op) : c1)
               : rising ? (i && a[i - 1] !== null && v < a[i - 1] ? c2 : c1) : (v >= 0 ? c1 : c2)) }]));
        setOptions(pt.series, { visible:vis });
        if(pt.o.dotFrom) { if(!pt.dots) pt.series.attachPrimitive(pt.dots = new BarDots()); pt.dots.set({ v:a, on:inst.disp[pt.o.dotFrom] || [], color:alpha(DOT_INK, op), visible:vis }) }
        if(pt.o.words) { if(!pt.words) pt.series.attachPrimitive(pt.words = new BarWords()); pt.words.set({ v:pt.o.mirror ? a.map(v => v === null ? null : -v) : a, of:(i: number) => inst.def.wordOf(inst.disp, i, p), run:inst.disp.day }) }
      } else if(pt.kind === 'strip') {
        /* the strength: the value's size against the largest size in the data (a fixed scale, so panning does not
           change a cell's shade); at least a faint cell for a value of 1 */
        const m = Math.max(1, ...a.filter(v => v !== null && v !== undefined).map(v => Math.abs(v)));
        /* EXEC-FLOW-NEW-3 (FL49): a code's own colour (the quadrant), at full strength */
        const q = pt.o.quad;
        if(pt.o.r === 'blocks') setPoints(pt.series, inRange(a, (v, i) => v === null || v === undefined ? { time:T(i) } : { time:T(i), value:v, color:alpha(softInk(v >= 0 ? s.color : (s.color2 || s.color)), op) }));
        else setPoints(pt.series, inRange(a, (v, i) => v === null || v === undefined ? { time:T(i) } : { time:T(i), value:1,
          color:q ? alpha(quadColor(s, pt.o, v), op) : alpha(v >= 0 ? s.color : (s.color2 || s.color), op * (.18 + .82 * Math.abs(v) / m)) }));
        setOptions(pt.series, { visible:vis });
      } else if(pt.kind === 'cells') {
        setPoints(pt.series, inRange(a, (v, i) => v === null || v === undefined ? { time:T(i) } : { time:T(i), value:v, color:alpha(v >= 0 ? s.color : (s.color2 || s.color), op) }));
        setOptions(pt.series, { visible:vis });
      } else if(pt.kind === 'seg') {
        const data = want => gapped(inRange(a, (v, i) => v === null || dir[i] !== want ? { time:T(i) } : { time:T(i), value:conv(v) }));   // a transparent segment at every trend flip (whitespace alone is joined)
        setPoints(pt.series, data(1)); setPoints(pt.series2, data(-1));
        setOptions(pt.series, { visible:vis, color:c1, lineWidth:s.width, lineStyle:ls }); setOptions(pt.series2, { visible:vis, color:c2, lineWidth:s.width, lineStyle:ls });
      } else if(pt.kind === 'dots') {
        setPoints(pt.series, inRange(a, (v, i) => v === null ? [] : [{ time:T(i), value:conv(v), color:dir && dir[i] === -1 ? c2 : c1 }]));
        setOptions(pt.series, { visible:vis, color:c1, pointMarkersRadius:Math.max(1, s.width) });
      } else {
        /* EXEC-PINE-INDICATORS: a line coloured per bar from a palette by another output's index (registry `palette` and
           `paletteFrom`: EDGE KAMA's 20 colours) */
        const pal = paletteSource(pt.o, inst.params, inst.disp);
        const tint = (i: number) => { const k = pal ? pal[i] : null;
          if(pt.o.contrast && (k === 0 || k === 1)) return { color:alpha(k ? (s.cAbove || pt.o.palette[1]) : (s.cBelow || pt.o.palette[0]), ao) };   // UD188
          if(pt.o.bandFade && isN(k) && k >= 0 && k <= 3) return { color:alpha(k % 2 ? (s.color2 || s.color) : s.color, ao * (k >= 2 ? .4 : 1)) };   // CHK1210-A2-1, A2-8: the line too
          return isN(k) && pt.o.palette[k] ? { color:alpha(pt.o.palette[k], ao) } : {} };   // checker S-2: the output's own opacity too
        /* EXEC-PINE-INDICATORS: an output its source draws with Pine's plot.style_line / style_stepline (registry `join`)
           runs on over a bar without a value, as TradingView draws it (EDGE Price Action's levels while no Candle A or
           B is found, EDGE KAMA's first bars); every other line keeps the gap */
        const gap = (i: number) => pt.o.join ? [] : [{ time:T(i) }];
        const mv = (v: number) => cv(pt.o.mirror ? -v : v);   // UD186: a Sell reference line beside its bars, down
        setPoints(pt.series, gapped(inRange(a, (v, i) => v === null ? gap(i) : [breaks.has(i + 1) ? { time:T(i), value:mv(v), color:GAP } : { time:T(i), value:mv(v), ...tint(i) }])))   // a gap, not a bridge (agent 5 F1);
        /* D25: an output with dashes of its own (`dash`, the deviation bands) is painted by DashLine while its style is Dashed */
        const own1 = !!pt.o.dash && lineStyleOf(s) === 'Dashed';
        if(own1 && !pt.dashPrim) { pt.dashPrim = new DashLine(); pt.series.attachPrimitive(pt.dashPrim) }
        pt.dashPrim?.set(own1 ? { v:a.map(v => v === null ? null : mv(v)), color:c1, width:s.width + hw + .2, dash:pt.o.dash.map(d => d * s.width), breaks } : null);
        setOptions(pt.series, { visible:vis, color:c1, lineWidth:s.width + hw, lineStyle:ls, ...(pt.o.dash ? { lineVisible:!own1 } : {}) });
      }
      if(r.zone === 'overlay' && !own(pt)) [pt.series, pt.series2].filter(Boolean).forEach(se => setOptions(se, { priceFormat:ctx.formatMode() }));
    });
    /* reference levels (optional guides from the workbook), drawn on the pane's first series */
    (inst.guideLines || []).forEach(([se, pl]) => { try{ se.removePriceLine(pl) }catch(e){} }); inst.guideLines = [];
    if(inst.def.zeroLabel && drawn(inst)) { const host = inst.parts.find(pt => pt.series && pt.kind !== 'marker')?.series;
      if(host) inst.guideLines.push([host, host.createPriceLine({ price:0, color:'#c8c8c8', lineWidth:1, lineStyle:L.LineStyle.Dotted, axisLabelVisible:false, title:'' })]) }
    /* EXEC-QA5-FIX (QA Q5, F2-10): a line on the pane's second (left) scale gets its own zero line when its values cross 0,
       so its 0 is not read against the right scale's 0 (FL11 change, FL29 balance) */
    if(drawn(inst)) inst.parts.forEach(pt => {
      if(pt.o.scale !== 'left' || !pt.series || !shown(pt)) return;
      const a = (inst.disp[pt.o.k] || []).filter(v => v !== null && v !== undefined);
      if(a.length && Math.min(...a) < 0 && Math.max(...a) > 0)
        inst.guideLines.push([pt.series, pt.series.createPriceLine({ price:0, color:alpha(st.out[pt.o.k].color, .55), lineWidth:1, lineStyle:L.LineStyle.Dotted, axisLabelVisible:false, title:'' })]);   // ERRORS M1411 (B4-F6): in the series' colour its "0.0%" read as a second last value
    });
    let hostUsed = false;
    if(st.guides && st.guides.on && drawn(inst)) {
      /* the guides hang on a series that is drawn: the first part shown with a value (a price line of a hidden or empty
         series is not painted; ERRORS M732, rc1215 A1-01), else the pane's guide host (M747), else the first */
      const has = pt => (inst.disp[pt.o.k] || []).some(v => v !== null && v !== undefined);
      const lv0 = guideLevels(inst)[0];
      let host = inst.parts.find(pt => pt.series && shown(pt) && has(pt))?.series;
      if(!host && inst.guideHost && lv0 !== undefined) {
        host = inst.guideHost; hostUsed = true;
        if(inst.guideHostData !== lv0) { inst.guideHost.setData(Array.from({ length:N }, (_, i) => ({ time:T(i), value:lv0 }))); inst.guideHostData = lv0 }
      }
      host = host || inst.parts[0].series;
      /* EXEC-PINE-INDICATORS: a reference line drawn as its source draws it (registry `guideStyle` {color, width, style};
         EDGE Volatile's thick black 0), else the light dashed default */
      const gs = (inst.def.guideStyleOf ? inst.def.guideStyleOf(inst.params) : r.guideStyle) || {}, gStyle = gs.style === 'solid' ? L.LineStyle.Solid : gs.style === 'dotted' ? L.LineStyle.Dotted : L.LineStyle.Dashed;
      guideLevels(inst).forEach(lv =>
        inst.guideLines.push([host, host.createPriceLine({ price:lv, color:gs.color || '#a3a3a3', lineWidth:gs.width || 1, lineStyle:gStyle, axisLabelVisible:false, title:'' })]));
    }
    if(!hostUsed && inst.guideHost && inst.guideHostData !== false) { inst.guideHost.setData([]); inst.guideHostData = false }
    if(inst.def.drawing) {
      const host = ctx.chartStyle === 'line' || ctx.displayMode === 'return' ? ctx.mainLine : ctx.candle;
      if(inst.drawHost !== host) {
        if(inst.drawPrim) { try { inst.drawHost.detachPrimitive(inst.drawPrim) } catch(e) {} }
        if(inst.drawMarks) inst.drawMarks.detach();
        inst.drawPrim = new DrawingPrim(); host.attachPrimitive(inst.drawPrim); inst.drawMarks = L.createSeriesMarkers(host, []); inst.drawHost = host;
      }
      const D = drawn(inst) ? inst.drawingData : null, on = (k: string) => !!D && (st.layers?.[k] ?? true);
      /* checker C-5: the drawing moves with the indicator's Offset (bars), as its outputs do */
      const inView = (i: number) => i >= 0 && i < ohlc.length;
      const marks = D ? (D.marks || []).map(m => ({ ...m, i:m.i + off })).filter(m => on(m.layer) && inView(m.i)) : [];
      inst.drawMarks.setMarkers(keyedMarkers(marks.filter(m => m.style !== 'label').sort((x, y) => x.i - y.i)
        .map(m => ({ time:ohlc[m.i].time, position:m.position, shape:m.shape, color:alpha(m.color, op), size:1, ...(m.text ? { text:m.text } : {}) }))));
      inst.drawPrim.set(D ? { segments:(D.segments || []).filter(g => on(g.layer)).map(g => ({ ...g, i0:g.i0 + off, i1:g.i1 + off, v0:conv(g.v0), v1:conv(g.v1), color:alpha(g.color, op) })),
        shades:(D.shades || []).filter(h => on(h.layer)).map(h => ({ ...h, i0:h.i0 + off, i1:h.i1 + off, color:alpha(h.color, .12 * op) })),
        labels:marks.filter(m => m.style === 'label' && isN(m.price)).map(m => ({ i:m.i, price:conv(m.price), text:m.text || '', bg:alpha(m.color, op), fg:m.textColor || '#ffffff', dir:m.position === 'aboveBar' ? 'down' : 'up', size:m.size })),
        /* CP84 (1): `low`, `close` and `line` (the series the drawing sits on fits closes) for the axis; CP85: the patterns hidden
           on this chart (its ticker and timeframe) */
        patterns:D.patterns ? { list:D.patterns, high:D.high, low:D.low, close:D.close, line:host === ctx.mainLine, off, conv, op, hidden:new Set(cpHiddenOf(st, CP_SCOPE).map(e => e.k)), locked:new Set(cpLockedOf(st, CP_SCOPE)),
          on:{ area:on('area'), lines:on('lines'), names:on('names'), points:on('points'), levels:on('levels') } } : null } : null);
      if(D?.patterns) { inst.drawPrim.cp = { hide:(pt: any, focus: boolean) => cpHidePattern(inst, pt, focus), lock:(pt: any, on: boolean) => cpLockPattern(inst, pt, on) }; cpChipOf(inst) }
      /* the swings and levels of a price structure (app/structureMarks.ts), on the series the drawing sits on */
      if(D?.structure || inst.structPrim) {
        if(!inst.structPrim || inst.structHost !== host) { if(inst.structPrim) { try { inst.structHost.detachPrimitive(inst.structPrim) } catch(e) { /* a series taken away */ } } inst.structPrim = new StructurePrim(overlaid, () => ({ text:(host === ctx.candle ? ctx.mainTitle?.candle : ctx.mainTitle?.line) || '', at:ctx.pageLabels ? ctx.N - 1 : null })); host.attachPrimitive(inst.structPrim); inst.structHost = host }
        inst.structPrim.set(D?.structure ?? null, { off, conv, op });
      }
      paintCpChip(inst);
    }
    (inst.fillPrims || []).forEach(({ f, prim }) => {
      /* `level` instead of `b`: the area between an output and a parameter's level (EXEC-ALPHA-SMI-MTF, `guideParams`);
         `value`: between an output and a fixed number (data/flowLook.json: Ticket Size Ratio around 1) */
      const fixed = typeof f.value === 'number', toLevel = !!f.level || fixed;
      const lvl = fixed ? f.value : f.level ? Number(inst.params[f.level]) : NaN, pa = inst.parts.find(x => x.o.k === f.a), A = inst.disp[f.a];
      const pb = toLevel ? Number.isFinite(lvl) : inst.parts.find(x => x.o.k === f.b), Bv = toLevel ? A && A.map(() => lvl) : inst.disp[f.b];
      /* `with`: only while that figure is the one drawn, as bars or as a line (EXEC UD1172: the normal range of Net, not the lines of the other views) */
      const on = st.fill.on && pa && pb && A && Bv && shown(pa) && (toLevel || shown(pb)) && (!f.with || inst.parts.some(x => x.o.k === f.with || x.o.k === `${f.with}_l`)), o = (f.opacity ?? .12) * op;
      prim.set(on ? { breaks, a:A.map(v => v === null ? null : conv(v)), b:Bv.map(v => v === null ? null : conv(v)), color:alpha(f.color, o),
        ...(f.color2 ? { colors:A.map((v, i) => v === null || Bv[i] === null ? null : alpha(v >= Bv[i] ? f.color : f.color2, o)) } : {}) } : null);
    });
    if(inst.fillPrim) {
      const [ka, kb] = inst.def.fill, pa = inst.parts.find(x => x.o.k === ka), pb = inst.parts.find(x => x.o.k === kb);
      const on = st.fill.on && pa && pb && shown(pa) && shown(pb);
      inst.fillPrim.set(on ? { breaks, a:inst.disp[ka].map(v => v === null ? null : conv(v)), b:inst.disp[kb].map(v => v === null ? null : conv(v)), color:alpha(fillColor(inst), opacityOf(st.fill) / 100 * op) } : null);
    }
    BC?.sync(inst);
    paintRow(inst);
    paintBox(inst);
    inst.endPrim?.update();
  }

  /* EXEC-FLOW-NEW-3 (user 2026-11-08: "ketika indikator ini ditambahkan maka ada floating box di dalam chart"; "letak kotak
     bisa di geser"): an indicator's box over the price chart, its content from the definition (def.box: HTML). It is
     moved by its head inside the chart and keeps its place (style.box, saved with the indicator); a broker button adds
     the broker to Broker Inventory; "In view" puts the period back on the candles in view, "Select on chart" picks it
     with the range tool (as Alt+B). Hidden with the indicator. */
  /* C1207-J04: a box's own height is read from its content, never by taking its height off: the box's table scrolls (its
     .ldb-scroll), and a box without a height for one layout lost its scroll range, so the browser set the table back to
     its top on every scroll event (placeBoxes runs on each): the rows a capped box cut could not be reached */
  function boxMetrics(el: HTMLElement): BoxMetrics {
    const sc = el.querySelector('.ldb-scroll') as HTMLElement | null, br = el.getBoundingClientRect(), bw = parseFloat(getComputedStyle(el).borderBottomWidth) || 0;
    if(!sc) { const c = el.querySelector('.ind-box-c')?.lastElementChild as HTMLElement | null;
      return { chrome:el.offsetHeight, natural:c ? Math.ceil(c.getBoundingClientRect().bottom - br.top + bw) : el.offsetHeight, rows:[] } }
    const sr = sc.getBoundingClientRect(), y = (r: DOMRect) => r.bottom - sr.top + sc.scrollTop;
    const last = sc.lastElementChild as HTMLElement | null, mb = last ? parseFloat(getComputedStyle(last).marginBottom) || 0 : 0;
    const content = last ? Math.ceil(y(last.getBoundingClientRect()) + mb) : 0, chrome = br.height - sr.height;   // the box's lines and the table's, to the fraction
    return { chrome, natural:Math.ceil(chrome + content), rows:[...sc.querySelectorAll('tr, .ldb-foot, .ldb-hint, .ldb-empty')].map(r => y(r.getBoundingClientRect())) };
  }
  /** C1207-J01: the boxes shown before `inst` in the list (they keep their places), as rectangles in the chart's coordinates */
  const boxesBefore = inst => { const out: Rect[] = [];
    for(const o of list) { if(o === inst) break; const b = o.box; if(b && !b.hidden && b.dataset.x !== undefined) out.push({ x:+b.dataset.x, y:+b.dataset.y, w:b.offsetWidth, h:b.offsetHeight }) }
    return out };
  /* UI_TABLES_LAYOUT T1 (EXEC-REFINE-23DEC D21): the box's columns with one gap between them, its × column as it is; again when the
     box is drawn or its width changes */
  function fitBox(el: HTMLElement) {
    const t = el.querySelector('table.ldb-t') as HTMLTableElement | null, W = t?.parentElement?.clientWidth || 0; if(!t || !W || t.dataset.fit === String(W)) return;
    const own = (th: Element) => { const n = th.firstChild; if(!n) return 0; const g = document.createRange(); g.selectNode(n); return g.getBoundingClientRect().width };   // without the sort mark (T9)
    equalGaps(t, { head:own, keep:t.classList.contains('ldb-inv') ? 1 : 0 });
    /* the box is as wide as its content: a fixed table of 100 % asks for all the width there is (1424 px), one in pixels does not */
    t.style.width = [...t.querySelectorAll('col')].reduce((q, c) => q + (parseFloat((c as HTMLElement).style.width) || 0), 0) + 'px'; t.dataset.fit = String(t.parentElement!.clientWidth);
  }
  /** the side of a box that keeps clear of its picked period: chosen when the period is picked and again once the chart stands still (followView), never while it moves */
  const boxSideOf = (inst, w: number, W: number, axis: number) => { const picked = inst.def.pickSpan?.(inst.params), key = `${(picked ?? []).join()}|${W}`, was = inst.boxSide; if(was?.key === key) return was.at;
    const L = chart.priceScale('left').width() || 0, x = picked ? inst.def.spanOn(inst.params).map(k => chart.timeScale().logicalToCoordinate(k)) : [];
    const at = sideOf(x.length === 2 && x.every(v => v !== null) ? [L + x[0], L + x[1]] : null, w, W, L, axis, was?.at); inst.boxSide = { key, at }; return at };
  function placeBox(inst) {
    const el = inst.box; if(!el || el.hidden || !stage.clientWidth) return;
    /* the chart's own part of the stage: all of it alone, its cell beside other charts (KS-08: in a two-chart layout the box was
       placed against the whole stage and stood over chart 2) */
    const sr = stage.getBoundingClientRect(), cr = chart.chartElement().getBoundingClientRect(), part = cr.width > 0 && cr.right - sr.left > 0 && cr.bottom - sr.top > 0;
    const W = part ? Math.min(stage.clientWidth, Math.round(cr.right - sr.left)) : stage.clientWidth, H = part ? Math.min(stage.clientHeight, Math.round(cr.bottom - sr.top)) : stage.clientHeight;
    const at = inst.style.box || {}, axis = chart.priceScale('right').width() || 0;
    /* EXEC-FLOW-NEW-3 (user 2026-11-08: "membesarkan dan mengecilkan ... border, terus kemudian di drag kiri kanan"): a size
       the user dragged (w, h) inside the chart, else the content's own size */
    /* user 2026-11-08 ("Bebas di seluruh area Terminal ... tetapi tidak keluar dari jendela browser"): the box lives over
       the page (position fixed), its place kept in the chart's coordinates; a dragged size or place may reach anywhere in
       the window, the default place stays in the price pane */
    const st = stage.getBoundingClientRect(), VW = innerWidth, VH = innerHeight;
    /* audit U4: by default under the price chart's legend rows (their buttons stay reachable), by the right axis; on a
       phone (narrow chart) across the chart's foot, at most 42 % of its height (the box scrolls); app/boxPlace.ts */
    const narrow = W < 640 && !at.w;
    const width = at.w ? `${Math.round(Math.min(Math.max(BOX_MIN_W, at.w), VW - 2 * BOX_M))}px` : narrow ? `${W - 2 * BOX_M}px` : '';
    if(el.style.width !== width) el.style.width = width;
    fitBox(el);
    const m = boxMetrics(el), w = el.offsetWidth, free = at.x !== undefined || at.y !== undefined;
    const lg = legend.getBoundingClientRect(), under = Math.round(lg.bottom - st.top) + 8;
    /* EXEC-REFINE-23DEC D7 (the user 2026-12-23: the box "tidak menyesuaikan saat satu broker di-× atau baris bertambah"): a height
       the user dragged is the most the box takes, never blank room under its rows; a drag that ends at the rows' own height
       or below it keeps no height, so the box goes on following them (`up`, below); a double-click on a border gives the
       box's own size back */
    const userH = at.h ? Math.min(Math.max(BOX_MIN_H, m.natural), Math.round(Math.min(Math.max(BOX_MIN_H, at.h), VH - 2 * BOX_M))) : null;
    let x: number, y: number, h: number;
    /* ERRORS M1411 (B5-F13): a box that had its default place when another one was dragged stays there (`boxPin`), while the chart
       keeps its size: laid out again among the boxes left, it moved by itself, under the dragged one */
    if(inst.boxPin && (free || inst.boxPin.W !== W || inst.boxPin.H !== H)) inst.boxPin = null;
    if(inst.boxPin) { ({ x, y } = inst.boxPin); h = userH ?? wholeRows(Math.min(m.natural, H - y - BOX_M), m, Math.min(BOX_MIN_H, m.natural)) }
    else if(free) {
      h = userH ?? (narrow ? wholeRows(Math.min(m.natural, Math.round(H * NARROW_SHARE)), m, NARROW_MIN_H) : wholeRows(Math.min(m.natural, VH - 2 * BOX_M), m, BOX_MIN_H));
      x = at.x ?? (narrow ? BOX_M : W - axis - w - BOX_GAP_X); y = at.y ?? (narrow ? H - h - BOX_M : Math.max(44, under));
    } else {
      const placedByUser = b => b && (b.x !== undefined || b.y !== undefined || b.w);
      const own = list.filter(o => o.box && !o.box.hidden && !placedByUser(o.style.box)), stackW = own.reduce((t, o) => t + o.box.offsetWidth, 0);
      ({ x, y, h } = defaultSpot({ W, H, axis, top:Math.max(44, under), paneB:(chart.panes()[0]?.getHeight?.() ?? H) - 8, w, m, userH, narrow, others:boxesBefore(inst), stack:own.length, stackW, ...(inst.def.boxSide ? { side:boxSideOf(inst, w, W, axis), axisL:chart.priceScale('left').width() || 0 } : {}),
        ...(inst.def.boxGrow ? { foot:Math.max(H, VH - st.top) - BOX_M } : {}) }));
    }
    const hs = `${Math.round(h)}px`;
    if(el.style.height !== hs) el.style.height = hs;
    // a default place stays in the chart; a place the user gave stays in the window
    const footY = !free && inst.def.boxGrow ? Math.max(H, VH - st.top) : H;   // UD452 d: the Broker Inventory box may reach the window's foot
    const [x0, x1, y0, y1] = free ? [BOX_M - st.left, VW - st.left - w - BOX_M, BOX_M - st.top, VH - st.top - h - BOX_M] : [BOX_M, W - w - BOX_M, BOX_M, footY - h - BOX_M];
    const bx = Math.round(Math.min(Math.max(x0, x), Math.max(x0, x1))), by = Math.round(Math.min(Math.max(y0, y), Math.max(y0, y1)));
    el.dataset.x = String(bx); el.dataset.y = String(by);
    el.style.left = `${Math.round(st.left + bx)}px`; el.style.top = `${Math.round(st.top + by)}px`;
  }
  /* a parameter changed from the box is one step of the chart's undo timeline, as in the settings dialog */
  function setFromBox(inst, v: Record<string, any>) {
    const hid = inst.hid, before = JSON.stringify(inst.params), after = JSON.stringify({ ...inst.params, ...v });
    if(before === after) return;
    const set = (json: string) => { const cur = byHid(hid); if(!cur) return; cur.params = JSON.parse(json); recompute(cur); save(); Ind.onChange && Ind.onChange() };
    set(after); Hist.push({ undo:() => set(before), redo:() => set(after) });
  }
  /* EXEC-REFINE-23DEC D21: a click (or Enter, Space) on a head of the box sorts its rows (shared/table-sort.ts), kept with the chart */
  const sortBox = (inst, th: HTMLElement) => { inst.style.boxSort = sortClick(Array.isArray(inst.style.boxSort) ? inst.style.boxSort : [], th.dataset.sk!, !!th.dataset.text); save(); paintBox(inst) };
  /* UD658: the groups the user makes of Loaders' brokers (the parameter `groups`), each change one step of the undo timeline */
  const editGroups = (inst, f: (gs: ReturnType<typeof groupsOf>) => ReturnType<typeof groupsOf>) => setFromBox(inst, { groups:f(groupsOf(inst.params)) });
  const foldGroup = (inst, c: number) => { const o: number[] = Array.isArray(inst.style.grpOpen) ? inst.style.grpOpen : []; inst.style.grpOpen = o.includes(c) ? o.filter(x => x !== c) : [...o, c]; save(); paintBox(inst) };
  const MI = (d: string) => `<svg viewBox="0 0 16 16" width="16" height="16" fill="none" stroke="currentColor" stroke-width="1.4" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${d}</svg>`;
  const MI_GROUP = MI('<circle cx="6" cy="8" r="3.6"/><circle cx="10" cy="8" r="3.6"/>'), MI_X = MI('<path d="M4.5 4.5l7 7M11.5 4.5l-7 7"/>'), MI_EYE = MI('<path d="M1.5 8S4 3.7 8 3.7 14.5 8 14.5 8 12 12.3 8 12.3 1.5 8 1.5 8z"/><circle cx="8" cy="8" r="1.9"/>');
  /** a right-click on the box: the brokers picked (Ctrl+click) become a group, or join one; on a group's row, its own actions */
  const groupMenu = (inst, e: MouseEvent) => {
    e.preventDefault(); if(e.button === 0 && e.ctrlKey) return;             // a Mac's Ctrl+click asks for a menu too: there Cmd+click picks
    if((e as PointerEvent).pointerType === 'touch') return;                 // a finger held on a row: holdRow
    const r = (e.target as HTMLElement).getBoundingClientRect(), key = !e.clientX && !e.clientY;   // the keyboard's menu key has no place: under its control
    openGroupMenu(inst, e.target as HTMLElement, key ? r.left : e.clientX, key ? r.bottom + 2 : e.clientY, false) };
  /** a finger has no Ctrl key: held half a second on a broker, it picks that broker beside those picked before and opens the menu */
  const holdRow = (inst, e: PointerEvent) => {
    const row = e.pointerType === 'touch' ? (e.target as HTMLElement).closest<HTMLElement>('tr[data-hl],tr[data-g]') : null; if(!row || (e.target as HTMLElement).closest('button')) return;
    const at = [e.clientX, e.clientY], sel = row.dataset.hl ? `tr[data-hl="${CSS.escape(row.dataset.hl)}"]` : `tr[data-g="${row.dataset.g}"]`;
    const end = () => { clearTimeout(t); removeEventListener('pointermove', moved, true); removeEventListener('pointerup', end, true); removeEventListener('pointercancel', end, true) };
    const moved = (m: PointerEvent) => { if(Math.hypot(m.clientX - at[0], m.clientY - at[1]) > 10) end() };
    const t = setTimeout(() => { end(); const now = inst.box?.querySelector(sel) as HTMLElement | null; if(!now) return;
      /* the click of the finger's own lift is not a click on the row; one after it is */
      const eat = (c: Event) => { c.stopPropagation(); c.preventDefault() }, lift = () => { removeEventListener('pointerup', lift, true); removeEventListener('pointercancel', lift, true); setTimeout(() => removeEventListener('click', eat, true), 80) };
      addEventListener('click', eat, true); addEventListener('pointerup', lift, true); addEventListener('pointercancel', lift, true);
      openGroupMenu(inst, now, at[0], at[1], true) }, 500);
    addEventListener('pointermove', moved, true); addEventListener('pointerup', end, true); addEventListener('pointercancel', end, true) };
  const openGroupMenu = (inst, t: HTMLElement, x: number, y: number, add: boolean) => {
    const gr = t.closest<HTMLElement>('tr[data-g]'), tr = t.closest<HTMLElement>('tr[data-hl]'), H = ctx.invHL!;
    if(gr) { const c = +gr.dataset.g!, g = groupsOf(inst.params).find(x => x.c === c); if(!g) return;
      openBoxMenu(x, y, [{ icon:MI_EYE, text:g.on ? 'Hide on the chart' : 'Show on the chart', run:() => editGroups(inst, gs => gs.map(x => x.c === c ? { ...x, on:!x.on } : x)) }, null,
        { icon:MI_X, text:'Remove group', run:() => editGroups(inst, gs => gs.filter(x => x.c !== c)) }]); return }
    if(tr && !H.has(tr.dataset.hl!)) setHL(tr.dataset.hl!, add);
    if(!H.size) return;
    const gs = groupsOf(inst.params), m = [...new Set([...H].map(x => parseEntry(x)?.code).filter((x): x is string => !!x))], full = gs.length >= GROUPS_MAX;   // a line split by client ("AK:F") is its broker
    openBoxMenu(x, y, [{ icon:MI_GROUP, text:m.length > 1 ? `Group ${m.length} brokers` : 'Group', keys:full ? `Up to ${GROUPS_MAX} groups` : m.length > 1 ? '' : add ? 'Hold more brokers' : 'Ctrl+click more', on:m.length > 1 && !full, run:() => { setHL(null); editGroups(inst, q => withGroup(q, m) ?? q) } },
      ...gs.filter(g => m.some(b => !g.m.includes(b))).map(g => ({ icon:`<svg viewBox="0 0 16 16" width="16" height="16" aria-hidden="true"><rect x="3" y="7" width="10" height="2.5" rx="1" fill="${GROUP_COLORS[g.c]}"/></svg>`, text:`Add to ${groupName(g.m)}`, run:() => { setHL(null); editGroups(inst, l => l.map(q => q.c === g.c ? { ...q, m:[...new Set([...q.m, ...m])], on:true } : q)) } })),
      null, { icon:MI_X, text:'Clear selection', keys:add ? '' : 'Esc', run:() => setHL(null) }]);
  };
  /** a pick made with the + of a Loaders row: it adds the broker to Broker Inventory, and changes nothing in Loaders */
  let fromBox = false;
  /* what stands under the pointer in Loaders' views: a bar, a zone, a day */
  let lvTip = document.querySelector<HTMLElement>('body > .lv-tip');        // one for the page, kept when the chart is built again
  const lvHover = (e: PointerEvent) => { const host = chart.chartElement(), r = host.getBoundingClientRect(), left = chart.priceScale('left').width(), x = e.clientX - r.left - left, y = e.clientY - r.top;
    const p = e.buttons ? null : list.map(i => i.lvPrim).find(q => q?.lv), t = p && y >= 0 && y < (chart.panes()[0]?.getHeight() ?? 0) && host.contains(e.target as Node) ? p.tipAt(x, y) : null;
    if(!t) { if(lvTip) lvTip.hidden = true; return }
    if(!lvTip) { lvTip = document.createElement('div'); lvTip.className = 'lv-tip'; document.body.appendChild(lvTip) }
    lvTip.replaceChildren(...lvCard(t));
    lvTip.hidden = false; lvTip.style.left = Math.min(innerWidth - lvTip.offsetWidth - 8, e.clientX + 14) + 'px'; lvTip.style.top = Math.min(innerHeight - lvTip.offsetHeight - 8, e.clientY + 14) + 'px' };
  chart.chartElement().addEventListener('pointermove', lvHover); chart.chartElement().addEventListener('pointerleave', () => { if(lvTip) lvTip.hidden = true });
  /** the volume gives its place to Loaders' daily bars while they are drawn */
  const coverVolume = () => { const on = list.some(i => i.lvPrim?.overVolume); if(!!ctx.volCovered === on) return; ctx.volCovered = on; ctx.volCtl?.apply?.() };
  const paintLoaders = inst => { if(!inst.def.view) return;
    if(inst.raw?._lv) holdColors('ind' + inst.uid, inst.raw._lv.ents);           // UD660: a broker keeps its colour while it is listed
    if(!inst.lvPrim) { const fmt = { lots:(v: number) => nfCompact.format(v), price:(v: number) => ctx.priceText ? ctx.priceText(v) : spec.indicator(v), pct:(v: number) => spec.pctChange(v) };
      inst.lvPrim = new (inst.def.paint ?? LoadersPaint)(inst, ctx, drawn, fmt); chart.panes()[0].attachPrimitive(inst.lvPrim) }
    inst.lvPrim.update(); queueMicrotask(coverVolume) };
  function paintBox(inst) {
    if(!inst.def.box) return;
    let el = inst.box;
    if(!el) {
      el = inst.box = document.createElement('div'); el.className = 'ind-box'; el.dataset.def = inst.def.id; document.body.appendChild(el);   // over the page (placeBox)
      markFloating(el);                                   // RF35 (ui/aside.ts): over the chart, a pick on the chart steps it aside
      inst.boxBody = document.createElement('div'); inst.boxBody.className = 'ind-box-c'; el.appendChild(inst.boxBody);
      for(const k of ['l', 'r', 'b', 'c']) { const h = document.createElement('span'); h.className = `ind-box-rz rz-${k}`; h.dataset.rz = k; h.setAttribute('aria-hidden', 'true'); el.appendChild(h) }
      el.addEventListener('click', (e: any) => {
        const b = e.target.closest('button');
        /* the user 2026-12-07: a click on a broker's row highlights its line on the chart, Ctrl+click adds it */
        if(!b) { const th = e.target.closest('th[data-sk]'); if(th) { sortBox(inst, th); return }
          const gr = e.target.closest('tr[data-g]'); if(gr) { foldGroup(inst, +gr.dataset.g); return }
          const tr = e.target.closest('tr[data-hl]'); if(tr) setHL(tr.dataset.hl, e.ctrlKey || e.metaKey); return }
        if(b.dataset.gopen) { foldGroup(inst, +b.dataset.gopen); return }
        if(b.dataset.geye) { editGroups(inst, gs => gs.map(g => g.c === +b.dataset.geye ? { ...g, on:!g.on } : g)); return }
        if(b.dataset.gdel) { editGroups(inst, gs => gs.filter(g => g.c !== +b.dataset.gdel)); return }
        if(b.dataset.gout) { const [c, code] = b.dataset.gout.split('|'); editGroups(inst, gs => gs.map(g => g.c === +c ? { ...g, m:g.m.filter(x => x !== code) } : g).filter(g => g.m.length)); return }
        if(b.dataset.act === 'addg') { addBrokerOf(inst, 'box', +b.dataset.gadd); return }
        if(b.dataset.broker) { fromBox = true; try { ctx.brokerShared?.pick(b.dataset.broker) } finally { fromBox = false } return }
        /* a list still on its token (FL52 on Auto) is the one drawn (raw._labels): taking a broker off makes it the user's */
        /* EXEC-TERMINAL-INV-UI: × takes the broker off (not added again by the rule); the "auto" mark keeps an added one;
           Auto takes the added ones off and adds the rule's brokers of the period again */
        /* EXEC-REFINE-23DEC D9 (the user 2026-12-23: "remove KZ-D maka menghilangkan KZ-F juga"): a split line's × takes that line off
           alone; its broker stays with its other clients (data/invPick.ts dropSide) */
        if(b.dataset.rmb) { if(inst.def.grow) setGrow(inst, l => b.dataset.side ? dropSide(l, b.dataset.rmb, b.dataset.side, inst.params.investors) : dropBroker(l, b.dataset.rmb));
          else { const now = Array.isArray(inst.params.brokers) ? inst.params.brokers : inst.raw?._labels || []; setFromBox(inst, { brokers:now.filter(x => x !== b.dataset.rmb) }) } return }
        if(b.dataset.act === 'addb') { addBrokerOf(inst, 'box'); return }
        if(b.dataset.rmx) { const A = inst.def.addBroker; if(A) setFromBox(inst, A.set(inst.params, b.dataset.rmx, false)); return }
        if(b.dataset.keep) { setGrow(inst, l => keepBroker(l, b.dataset.keep)); return }
        if(b.dataset.unkeep) { setGrow(inst, l => unkeepBroker(l, b.dataset.unkeep)); return }
        if(b.dataset.act === 'repick') { repickInst(inst); return }
        if(b.dataset.act === 'autooff') { setGrow(inst, autoOff); return }
        if(b.dataset.act === 'clearsort') { inst.style.boxSort = []; save(); paintBox(inst); return }
        if(b.dataset.param) { const f = inst.def.inputs.find(x => x.key === b.dataset.param); if(f) setFromBox(inst, { [f.key]:f.kind === 'bool' ? b.dataset.v === 'true' : f.kind === 'multi' ? b.dataset.v.split(',').filter(Boolean) : b.dataset.v }); return }
        const ds = inst.def.inputs.filter(f => f.kind === 'date');
        /* EXEC-INV-AUTO: the period switch shows its new state at once; a pick cancelled (Esc) puts it back */
        if(b.getAttribute('role') === 'switch') b.setAttribute('aria-checked', String(b.getAttribute('aria-checked') !== 'true'));
        if(b.dataset.act === 'view') setFromBox(inst, Object.fromEntries(ds.map(f => [f.key, 'view'])));
        if(b.dataset.act === 'pick') ctx.selectRangeOnChart((f, t, k) => setFromBox(inst, inst.def.spanOn ? inst.def.pickPeriod(f, t, k) : { [ds[0].key]:f, ...(ds[1] ? { [ds[1].key]:t } : {}) }), () => paintBox(inst));
      });
      if(inst.def.view && !inst.def.paint) { el.addEventListener('contextmenu', (e: any) => groupMenu(inst, e)); el.addEventListener('pointerdown', (e: any) => holdRow(inst, e)) }
      el.addEventListener('keydown', (e: any) => { const th = e.target.closest?.('th[data-sk]'); if(th && (e.key === 'Enter' || e.key === ' ')) { e.preventDefault(); sortBox(inst, th) } });
      /* the press on a border captures the pointer to the box, so the border is read from the place, not from the event */
      el.addEventListener('dblclick', (e: any) => { const rz = (document.elementFromPoint(e.clientX, e.clientY)?.closest('[data-rz]') as HTMLElement | null)?.dataset.rz; if(!rz) return;   // D7: the box's own size again
        const { w, h, ...at } = inst.style.box || {}; inst.style.box = { ...at, ...(rz === 'b' && w ? { w } : {}), ...((rz === 'l' || rz === 'r') && h ? { h } : {}) }; placeBoxes(); save() });
      /* EXEC-INV-AUTO: a checkbox of the box (Loaders' Cost lines) sets its parameter */
      el.addEventListener('change', (e: any) => { const c = e.target; if(c?.matches?.('input[type="checkbox"][data-param]')) setFromBox(inst, { [c.dataset.param]:c.dataset.not ? !c.checked : !!c.checked });
        /* the Loaders box's dropdowns (user 2026-12-07, option 4): a select sets its parameter as a button did */
        if(c?.matches?.('select[data-param]')) { const f = inst.def.inputs.find(x => x.key === c.dataset.param); if(f) setFromBox(inst, { [f.key]:f.kind === 'multi' ? String(c.value).split(',').filter(Boolean) : c.value }) } });
      el.addEventListener('pointerdown', (e: any) => {
        if(e.button !== 0) return;
        const rz = e.target.closest('[data-rz]')?.dataset.rz;
        if(!rz && (!e.target.closest('[data-drag]') || e.target.closest('button'))) return;
        e.preventDefault(); el.setPointerCapture(e.pointerId);
        { const cr = chart.chartElement().getBoundingClientRect(), sr = stage.getBoundingClientRect(), W = Math.min(stage.clientWidth, Math.round(cr.right - sr.left)), H = Math.min(stage.clientHeight, Math.round(cr.bottom - sr.top));
          list.forEach(o => { const b = o.style?.box; if(o !== inst && o.box && !o.box.hidden && !(b && (b.x !== undefined || b.y !== undefined || b.w))) o.boxPin = { x:Number(o.box.dataset.x || 0), y:Number(o.box.dataset.y || 0), W, H } }) }
        const x0 = e.clientX, y0 = e.clientY, L0 = Number(el.dataset.x || 0), T0 = Number(el.dataset.y || 0), W0 = el.offsetWidth, H0 = el.offsetHeight;
        const move = ev => {
          const dx = ev.clientX - x0, dy = ev.clientY - y0, at = inst.style.box || {};
          if(!rz) inst.style.box = { ...at, x:L0 + dx, y:T0 + dy };
          else if(rz === 'l') { const w = Math.max(BOX_MIN_W, W0 - dx); inst.style.box = { ...at, x:L0 + W0 - w, y:T0, w } }
          else inst.style.box = { ...at, x:L0, y:T0, ...(rz !== 'b' ? { w:Math.max(BOX_MIN_W, W0 + dx) } : {}), ...(rz !== 'r' ? { h:Math.max(BOX_MIN_H, H0 + dy) } : {}) };
          placeBox(inst);
        };
        const up = () => { el.removeEventListener('pointermove', move); el.removeEventListener('pointerup', up); el.removeEventListener('pointercancel', up);
          const at = inst.style.box; if(at?.h && at.h >= boxMetrics(el).natural - 2) { const { h, ...rest } = at; inst.style.box = rest }   // D7: as tall as its rows: it follows them
          placeBoxes(); save() };
        el.addEventListener('pointermove', move); el.addEventListener('pointerup', up); el.addEventListener('pointercancel', up);
      });
      addEventListener('resize', () => placeBox(inst));
    }
    /* the box's × hides the box only (user 2026-11-08: "sembunyikan kotak"); Settings "Show box" brings it back */
    el.hidden = !drawn(inst) || inst.params.box === false;
    if(!el.hidden) {
      /* audit U18: the content is drawn again on every change; the focused control and the table's scroll are kept */
      const fa = document.activeElement as HTMLElement | null, keyOf = (b: HTMLElement) => [b.tagName, ...['param', 'v', 'act', 'broker', 'sk', 'geye', 'gopen', 'gadd', 'gdel', 'gout', 'rmx'].map(k => b.dataset[k] ?? '')].join('|'), same = (b: HTMLElement) => [b.tagName, b.dataset.param ?? ''].join('|');
      const fk = fa && el.contains(fa) ? keyOf(fa) : null, sc = inst.boxBody.querySelector('.ldb-scroll')?.scrollTop || 0;
      inst.boxBody.innerHTML = inst.def.box(inst.raw, inst.params, inst.style.boxSort, inst.style);
      const s2 = inst.boxBody.querySelector('.ldb-scroll'); if(s2) s2.scrollTop = sc;
      /* the same control again; one whose value the change turned (an eye) by its parameter */
      if(fk) { const all = [...inst.boxBody.querySelectorAll('button, input, select, th[data-sk]')] as HTMLElement[]; (all.find(b => keyOf(b) === fk) ?? (fa!.dataset.param ? all.find(b => same(b) === same(fa!)) : undefined))?.focus() }
      placeBoxes(); if(!list.includes(inst)) placeBox(inst);   // C1207-J01: a box's new size moves the boxes after it, clear of it
    }
    refreshBrokerAdd();                                     // EXEC-ADD-BROKER: an open Add broker list follows its button, or closes with it
  }

  /* EXEC-FLOW-NEW-3 (user 2026-11-08: "nama broker bisa taruh saja di ujung line-nya ... sekarang ada di sebelah kiri, di
     Y-axis"): a line named by its broker (FL51 cost lines, FL52 positions) carries the broker's code in a tag of its colour
     at its last point, inside the pane; tags of one indicator are stacked so they never overlap */
  const DAY_LABEL = DATE_LABEL;                             // a day pill of a picked period ("29 Jul '26") with its room
  /* data/labelStack.ts for this pane: the labels left, each at its place (`y`), 18 px from middle to middle (a badge is 17 tall) */
  const LABEL_GAP = 18;
  const placed = (inst: any, tags: any[]): any[] => { let h = 0; try { h = inst.parts.find(pt => pt.series)?.series.getPane().getHeight() ?? 0 } catch(e) { /* a pane being removed */ }
    if(!h) return tags; const at = stackLabels(tags, h, LABEL_GAP); return tags.flatMap((g, k) => at[k] === null ? [] : [{ ...g, y:at[k] }]) };
  /* ERRORS M1411 (B4-F11): a pane with more than one last value on its axis (an indicator with its reference line, FL34's band)
     labels them itself, in one stack: the library stacks the upper and the lower half of a pane each on their own, and the
     indicator's own value lay under its reference's. The indicator's outputs rank above reference lines, in their order */
  class AxisBadges {
    inst: any; chart: any; req: any; axis: any[] = [];
    constructor(inst) { this.inst = inst }
    attached(p) { this.chart = p.chart; this.req = p.requestUpdate }
    detached() { this.chart = null }
    updateAllViews() {
      const inst = this.inst; this.axis = []; if(!this.chart || !drawn(inst)) return;
      const tags = badged(inst).flatMap((pt, k) => { const d = pt.series.dataByIndex(N - 1, -1), y = d && isN(d.value) ? pt.series.priceToCoordinate(d.value) : null; if(y === null) return [];
        const c = String(d.color ?? pt.series.options().color), n = c.match(/[\d.]+/g), hex = /^#[0-9a-f]{6}$/i.test(c), [r, g, b] = hex ? [1, 3, 5].map(q => parseInt(c.slice(q, q + 2), 16)) : (n || [0, 0, 0]).map(Number);
        return [{ y, rank:-k - (pt.o.refOf ? 1000 : 0), text:pt.series.priceFormatter().format(d.value), back:`rgb(${r},${g},${b})`, ink:.199 * r + .687 * g + .114 * b > 160 ? '#000000' : '#ffffff' }] });   // the library's own rule of the ink
      this.axis = placed(inst, tags).map(g => ({ coordinate:() => g.y, text:() => g.text, textColor:() => g.ink, backColor:() => g.back, visible:() => true, tickVisible:() => true }));
    }
    priceAxisViews() { return this.axis }
  }
  /* the outputs of a pane whose last value stands on its right axis */
  const badged = (inst: any): any[] => inst.def.grow || inst.raw?._labels || inst.def.reg?.zone === 'overlay' ? [] : inst.parts.filter(pt => pt.series && (pt.kind === 'line' || pt.kind === 'hist') && !pt.o.noBadge && !pt.series2 && pt.o.scale !== 'left' && !pt.o.hidden && partShown(inst, pt)
    && (() => { const a = inst.disp?.[pt.o.k]; return a && a[a.length - 1] !== null && a[a.length - 1] !== undefined })());
  class EndLabels {
    inst: any; chart: any; req: any; view: any; axis: any[] = []; days: any[] = []; boxes: { code: string; x: number; y: number; w: number; h: number }[] = []; band: any; span: [number, number] | null = null; spanAt: any = null;
    constructor(inst) { this.inst = inst; const self = this; this.band = { zOrder:() => 'bottom', renderer:() => ({ draw:t => self.shade(t) }) }; this.view = { zOrder:() => 'top', renderer:() => ({ draw:t => self.draw(t) }) } }
    attached(p) { this.chart = p.chart; this.req = p.requestUpdate }
    detached() { this.chart = null }
    /* the user 2026-12-07 ("value of broker inventory juga mesti di taruh di Y axis", "badge kuning fill putih dilokasi Harga
       Y axis"): a growing broker list's lines (FL23, FL52) each carry a badge on their axis at the line's last value, in
       the line's colour with white text, also when the prices run past the broker data (the value as of the newest broker
       session); badges closer than 16 px are stacked so none hides another; with brokers highlighted only theirs show.
       UD427 A (the user 2026-12-17): the text is white on a dark colour and the ink on a light one (#f5a623 among them),
       whichever reads the higher contrast (data/brokerAgg.ts badgeInk) */
    updateAllViews() {
      const inst = this.inst; this.axis = []; this.pickSpan();
      if(!this.chart || !inst.def.grow || !drawn(inst) || !inst.disp) return;
      let tags: any[] = []; const H = ctx.invHL;
      inst.parts.forEach(pt => {
        if(!pt.series || pt.o.hidden || !inst.style.out[pt.o.k]?.on || !pt.o.label || /^Broker \d+$/.test(pt.o.label)) return;
        if(H?.size && pt.o.k !== 'total' && !H.has(partKey(pt))) return;
        const a = inst.disp[pt.o.k] || []; let i = a.length - 1; while(i >= 0 && (a[i] === null || a[i] === undefined)) i--;
        if(i < 0) return;
        const y = pt.series.priceToCoordinate(a[i]); if(y === null) return;
        const c = inst.style.out[pt.o.k].color, fmt = pt.o.fmt || inst.def.format;
        tags.push({ y, rank:pt.o.k === 'total' ? Infinity : Math.abs(a[i]), text:fmt ? fmt(a[i]) : String(a[i]), back:c === '#171717' ? '#171717' : c, ink:badgeInk(c) });   // UD427 A (C20): white or the ink, by contrast
      });
      tags = placed(inst, tags);                             // ERRORS M1411: whole, inside the pane, clear of each other
      this.axis = tags.map(g => ({ coordinate:() => g.y, text:() => g.text, textColor:() => g.ink, backColor:() => g.back, visible:() => true, tickVisible:() => true }));
    }
    priceAxisViews() { return this.axis }
    paneViews() { return this.inst.lvPrim ? [this.band, this.view, this.inst.lvPrim.names] : [this.band, this.view] }
    timeAxisViews() { return this.days }
    /* EXEC-REFINE-23DEC D19 (mockup g23/m4/d19): the picked period behind the candles, light blue between two dashed lines, its first
       and last day on the time axis; the colours of the pick itself (terminal.css .rs-band). D30 (UD611 A, the user 2026-12-24:
       "tambah pill"): each day a pill as the crosshair's own, blue with white text, with the year */
    pickSpan() {
      const inst = this.inst, s = this.chart && drawn(inst) ? inst.def.pickSpan?.(inst.params) : null; this.span = null; this.days = [];
      if(!s) return;
      const key = s.join('|'), D = ctx.dates;                 // the candles of the period, found once per period and candle set
      if(this.spanAt?.key !== key || this.spanAt.D !== D || this.spanAt.n !== D.length) { let [a, b] = inst.def.spanOn?.(inst.params) ?? [-1, -1];
        if(!inst.def.spanOn) for(let i = 0; i < D.length; i++) { const d = D[i].slice(0, 10); if(a < 0 && (ctx.endDates?.[i] || d).slice(0, 10) >= s[0]) a = i; if(d <= s[1]) b = i }   // the candles that hold its first and last day (a week holds days before its pick)
        this.spanAt = { key, D, n:D.length, a, b } }
      const { a, b } = this.spanAt; if(a < 0 || b < a) return;
      this.span = [a, b]; const ts = this.chart.timeScale(), W = ts.width(), day = (d: string) => longDay(d.slice(0, 10)).replace(/^[A-Za-z]+,? /, '').replace(/ \d\d(\d\d)$/, " '$1") + (d.length > 10 ? ` ${d.slice(11, 16)}` : '');   // a period picked by the hour says it
      const wide = DAY_LABEL * (s[0].length > 10 ? 1.4 : 1);
      /* the check of 2026-12-23: a day out of view has no label (the axis put it at its edge, under another date), and two days closer than
         their labels stand side by side around their middle (the last covered the first) */
      const at = (s[0] === s[1] ? [[a, s[0]]] : [[a, s[0]], [b, s[1]]]).map(([i, d]) => ({ x:ts.logicalToCoordinate(i as number) as number | null, t:day(d as string) }));
      const inView = (x: number | null) => x !== null && x >= 0 && x <= W, near = at.length === 2 && at.every(q => inView(q.x)) && at[1].x! - at[0].x! < wide;
      const mid = near ? Math.min(Math.max((at[0].x! + at[1].x!) / 2, wide), W - wide) : 0;
      this.days = at.map(({ x, t }, k) => { const c = near ? mid + (k ? .5 : -.5) * wide : x, on = inView(x);
        return { coordinate:() => c ?? -100, text:() => t, textColor:() => '#ffffff', backColor:() => inst.def.spanColor ?? '#0070f3', visible:() => on, tickVisible:() => false } });
    }
    shade(target) {
      if(!this.span || !this.chart) return; const ts = this.chart.timeScale(), a = ts.logicalToCoordinate(this.span[0]), b = ts.logicalToCoordinate(this.span[1]); if(a === null || b === null) return;
      target.useMediaCoordinateSpace(({ context:c, mediaSize }) => { const x0 = Math.max(-2, a), x1 = Math.min(mediaSize.width + 2, Math.max(b, a + 1)); if(x1 <= x0) return;
        const col = this.inst.def.spanColor; c.fillStyle = col ? alpha(col, this.inst.params.band === false ? 0 : .035) : 'rgba(0,112,243,.06)'; c.fillRect(x0, 0, x1 - x0, mediaSize.height);
        if(col) return;                                     // Loaders draws its edges over the grid (app/loadersPaint.ts)
        c.strokeStyle = 'rgba(0,112,243,.55)'; c.lineWidth = 1; c.setLineDash([3, 3]); c.beginPath();
        for(const x of [a, b]) if(x > -2 && x < mediaSize.width + 2) { c.moveTo(Math.round(x) + .5, 0); c.lineTo(Math.round(x) + .5, mediaSize.height) } c.stroke(); c.setLineDash([]) });
    }
    update() { if(this.req) this.req() }
    draw(target) {
      this.boxes = [];                                      // where each code stands, for a click on it (D29)
      const inst = this.inst; if(!this.chart || !drawn(inst) || !inst.disp) return;
      const ts = this.chart.timeScale(); let tags: any[] = [];
      inst.parts.forEach(pt => {
        if(!pt.series || pt.o.hidden || !inst.style.out[pt.o.k]?.on || !pt.o.label || /^Broker \d+$/.test(pt.o.label)) return;
        const a = inst.disp[pt.o.k] || []; let i = a.length - 1; while(i >= 0 && (a[i] === null || a[i] === undefined)) i--;
        if(i < 0) return;
        const x = ts.logicalToCoordinate(i), y = pt.series.priceToCoordinate(a[i]);
        if(x === null || y === null || x < 0) return;
        if(this.span && (ts.logicalToCoordinate(this.span[0]) ?? 0) > ts.width()) return;   // a picked period after the view: no line here, so no tag
        const H = ctx.invHL, dim = !!H?.size && pt.o.k !== 'total' && !H.has(partKey(pt));   // highlighted brokers: the others' tags faded
        /* UD427 A (C20): the code's colour by contrast with the tag's own colour (white or the ink, data/brokerAgg.ts badgeInk);
           a faded tag fades a dark code too, a white one stays */
        const col = inst.style.out[pt.o.k].color, ink = badgeInk(col);
        tags.push({ code:partKey(pt), x, y, rank:pt.o.k === 'total' ? Infinity : Math.abs(a[i]), t:pt.o.label, c:dim ? alpha(col, .3) : col, ink:dim && ink === SPLIT_INK ? alpha(SPLIT_INK, .45) : ink });
      });
      if(!tags.length) return;
      tags = placed(inst, tags);                             // the same places as their values on the axis
      const ratio = labelRatio(target);                     // re-check 3 NEW-1: the tag's every edge on the canvas's pixels
      target.useMediaCoordinateSpace(({ context:c, mediaSize }) => {
        /* the Terminal's font token (ERRORS M411). The code sits in the middle of its box from the font's own ink (textBaseline
           'middle' sat low in Inter), its metrics read on the alphabetic baseline it is drawn on (measureLabel). User
           2026-12-07 ("Font tidak centered atas bawah"): each tag after the first was measured while the canvas still held
           the 'middle' baseline the tag before it left, so every tag but the top one had its code 3 px high (ink 1 px from
           the top, 7 px from the bottom of 16) */
        const font = labelFont(11);
        c.font = font; c.textBaseline = 'alphabetic';
        for(const g of tags) {
          const m = measureLabel(c, font, g.t), tw = m.w + 10, y = Math.min(Math.max(g.y, 9), mediaSize.height - 9);
          const { x, y:top, w, h } = snapBox(Math.min(g.x + 6, mediaSize.width - tw - 2), y - 8, tw, 16, ratio);
          this.boxes.push({ code:g.code, x, y:top, w, h });
          c.fillStyle = g.c; c.beginPath(); (c as any).roundRect ? (c as any).roundRect(x, top, w, h, 3) : c.rect(x, top, w, h); c.fill();
          c.fillStyle = g.ink; c.fillText(g.t, x + 5, top + h / 2 + (m.asc - m.desc) / 2);
        }
      });
    }
  }
  /* flow indicators: one series (histogram or line) */
  function ensureSeries(inst) {
    const want = inst.def.series ? inst.def.series(inst.style) : 'line';
    if(inst.sType === want) return;
    const type = want === 'hist' ? L.HistogramSeries : L.LineSeries, sub = inst.def.pane === 'sub';
    const opts: any = { priceScaleId:sub ? 'right' : 'left', lastValueVisible:false, priceLineVisible:false, crosshairMarkerVisible:false };
    if(sub) opts.priceFormat = { type:'custom', formatter:inst.def.format, minMove:1 };
    const paneIdx = !sub ? 0 : inst.series ? inst.series.getPane().paneIndex() : chart.panes().length;
    const fresh = chart.addSeries(type, opts, paneIdx);       // add first, then drop the old one, so the pane is never emptied
    if(inst.series) chart.removeSeries(inst.series);
    inst.series = fresh; inst.sType = want;
    /* the margin placeRow measured is gone with this one, so what it remembers goes too: a plot changed in the settings (Histogram,
       Line) kept the first one for good (ERRORS M1149) */
    if(sub) { inst.topMargin = inst.lowMargin = undefined; chart.priceScale('right', inst.series.getPane().paneIndex()).applyOptions({ scaleMargins:{ top:PANE_TOP, bottom:.06 } }); layoutPanes() }
  }
  const LINE_COLORS = ['#171717', '#f5a623', '#7928ca', '#12a594', '#d6409f'];
  function refreshLines(inst) {                              // one series per line (e.g. per broker); rebuilt on every change, there are only a few
    (inst.lines || []).forEach(l => l.series && chart.removeSeries(l.series));
    inst.lines = inst.raw.map((ln, k) => {
      const color = LINE_COLORS[k % LINE_COLORS.length];
      if(!drawn(inst)) return { id:ln.id, color, series:null, vals:ln.vals };     // hidden: no series at all, so the right axis and its crosshair label stay empty
      const series = chart.addSeries(L.LineSeries, {
        priceScaleId:'right', color, lineWidth:inst.style.width, lineStyle:LINE_STYLES[inst.style.lineStyle], visible:true,
        lastValueVisible:true, priceLineVisible:false, crosshairMarkerVisible:false, title:`${ln.id} · ${inst.def.lineTag(inst.params)}`,
        priceFormat:{ type:'custom', formatter:inst.def.format, minMove:1 }
      });
      series.setData(gapped(ln.vals.flatMap((v, i) => v === null ? [{ time:ohlc[i].time }] : [{ time:ohlc[i].time, value:Math.round(v) }])));
      return { id:ln.id, color, series, vals:ln.vals };
    });
    paintRow(inst);
  }
  function refresh(inst) {                                   // redraw one indicator from its cached values
    refreshPlot(inst); if(inst.def.keys) placeRow(inst);
    if(inst.pid && ctx.paneDraw) { ctx.paneDraw.attach(inst); ctx.paneDraw.rebind(inst); ctx.paneDraw.show(inst) }   // EXEC-DRAW-PANES: series that came late, new series, folded or hidden
  }
  /* the price chart's right axis carries one unit: that of the first indicator on it (or an added asset's price). Lines in
     another unit keep a scale of their own, so neither flattens the other (ERRORS M1102: Broker Inventory's lots beside Net
     buy's rupiah spanned 0 px); it goes to the axis when the first one leaves */
  const rightLines = (i: any): { unit: string; series: any[] } | null => {
    if(!drawn(i)) return null;
    if(i.def.lines) return { unit:'idr', series:(i.lines || []).map(l => l.series).filter(Boolean) };
    if(i.def.reg?.zone !== 'overlay') return null;
    const own = (i.parts || []).filter(pt => pt.o.scale === 'right' && pt.series);
    return own.length ? { unit:own[0].o.fk || 'value', series:own.map(pt => pt.series) } : null;
  };
  const settleRight = () => {
    let first = ctx.rightTaken?.() ? 'asset' : null;
    for(const i of list) {
      const r = rightLines(i); if(!r?.series.length) continue;
      first ??= r.unit;
      const id = r.unit === first ? 'right' : `right-${r.unit}`;
      // off the axis: no value label there, it would read as the axis's own unit (as an asset's own scale, app/assets.ts)
      r.series.forEach(s => { if(s.options().priceScaleId !== id) s.applyOptions({ priceScaleId:id, lastValueVisible:id === 'right' }) });
      if(id !== 'right') chart.priceScale(id).applyOptions({ scaleMargins:chart.priceScale('right').options().scaleMargins });
    }
  };
  Ind.settleRight = settleRight;
  Ind.rightUsed = () => list.some(i => !!rightLines(i)?.series.length);
  function refreshPlot(inst) {
    if(inst.def.multi) { refreshMulti(inst); settleRight(); return }
    if(inst.def.lines) { refreshLines(inst); settleRight(); return }
    ensureSeries(inst);
    const sub = inst.def.pane === 'sub';
    inst.vals = inst.raw.slice();
    const point = (v, i) => {
      const value = sub ? Math.round(v) : +v.toFixed(4);
      return inst.sType === 'hist' ? { time:ohlc[i].time, value, color:v >= 0 ? inst.style.color : inst.style.colorNeg } : { time:ohlc[i].time, value };
    };
    /* U2: a hidden or folded indicator gets its data when it is shown again (eye and unfold run refresh) */
    if(drawn(inst)) { const pts = inst.vals.flatMap((v, i) => v === null ? [{ time:ohlc[i].time }] : [point(v, i)]);
      setPoints(inst.series, inst.sType === 'line' ? gapped(pts) : pts) }   // a gap, not a bridge
    const o = { visible:drawn(inst) };
    if(inst.sType === 'line') Object.assign(o, { color:inst.style.color, lineWidth:inst.style.width || 2, lineStyle:LINE_STYLES[inst.style.lineStyle || 'Solid'] });
    setOptions(inst.series, o);
    paintRow(inst);
  }
  /* a Flow indicator whose plot changed (histogram or line) gets new series in its own pane, then the old ones go */
  function rebuildParts(inst) {
    const old = inst.parts, oldHost = inst.guideHost, pane = inst.series ? inst.series.getPane().paneIndex() : undefined;
    (inst.guideLines || []).forEach(([se, pl]) => { try{ se.removePriceLine(pl) }catch(e){} }); inst.guideLines = [];
    buildParts(inst, pane);
    if(oldHost) chart.removeSeries(oldHost);
    old.forEach(pt => { if(pt.labelPrim) { try { pt.labelHost.detachPrimitive(pt.labelPrim) } catch(e) {} } if(pt.series) chart.removeSeries(pt.series); if(pt.series2) chart.removeSeries(pt.series2); if(pt.plugin) pt.plugin.detach() });
    if(inst.def.pane === 'sub') layoutPanes();
  }
  /* EXEC-BROKER-INV-PANEL (user 2026-11-06, "3B"): a broker list whose default is picked from the screen (FL23 "auto_c",
     FL52 "panel") is resolved once, the first time the data can answer it, then kept as codes until the user changes it.
     EXEC-INV-PER-TICKER (user 2026-11-09, option A, ERRORS M421): such a list, resolved or picked by the user, belongs to
     the ticker it was made on (`<key>_ticker`); on another ticker it goes back to its token and is resolved there. */
  const SYMBOL = ctx.SYMBOL;
  const freezeTokens = inst => {
    let changed = false;
    for(const f of inst.def.inputs || []) if(f.freezeToken) {
      const tk = f.key + '_ticker', v = inst.params[f.key];
      if(Array.isArray(v) && inst.params[tk] && inst.params[tk] !== SYMBOL) {         // a list of another ticker (a preset, an import)
        inst.params = { ...inst.params, [f.key]:f.freezeToken }; delete inst.params[tk]; changed = true;
      } else if(Array.isArray(v) && inst.params[tk] !== SYMBOL) {                     // the user's own list on this ticker
        inst.params = { ...inst.params, [tk]:SYMBOL }; changed = true;
      }
      if(inst.params[f.key] === f.freezeToken && f.resolve && !f.liveToken) {        // EXEC-INV-AUTO: FL52's Auto stays a token
        const codes = f.resolve(f.freezeToken, inst.params);
        if(Array.isArray(codes) && codes.length) { inst.params = { ...inst.params, [f.key]:codes, [tk]:SYMBOL }; changed = true }
      }
    }
    if(changed && list.includes(inst)) save();
  };
  /* EXEC-TERMINAL-INV-UI (user 2026-12-07, B and "A, ketiganya"): a growing broker list (FL23, FL52: def.grow) takes the
     rule's brokers of each new period it reads (def.autoKey: the view as it last settled, or the date picked): the ones
     not on it and not taken off are added, marked auto, until the cap (data/invPick.ts growList). Not a step of the undo
     timeline: the chart's view moved, the user did nothing. `inst.autoAt` the period last read (set once the broker
     data could answer) */
  const growStep = inst => {
    const g = inst.def.grow; if(!g || !inst.def.autoKey) return;
    const k = inst.def.autoKey(inst.params);
    /* ERRORS M1409: "already read for this period" counts only while the parameters hold what was read (`brokers_auto` of this
       ticker). Reset, or any other replacement of the parameters, takes it out, so the rule is asked again */
    if(k === null || (k === inst.autoAt && inst.params.brokers_auto?.t === SYMBOL)) return;
    const picks = inst.def.autoPicks(inst.params); if(!picks) return;
    inst.autoAt = k;
    const l = growOf(inst.params, SYMBOL), next = growList(l, picks, g.cap);
    if(sameList(next.auto.add, l.auto.add) && inst.params.brokers_auto?.t === SYMBOL) return;
    inst.params = { ...inst.params, ...growParams(next, g.token, SYMBOL) };
    if(list.includes(inst)) save();
  };
  /* the user 2026-12-07 ("klik brokernya, maka akan highlight broker yang di overlay. CTRL klik kiri juga menambah broker
     yang di highlight"; "3. OK": the others faded, a click on the same one or Esc clears, every place the broker is drawn,
     not saved): ctx.invHL, read by refreshMulti (the line's width and opacity), EndLabels (its tag and axis badge) and
     the boxes (the row) */
  ctx.invHL = new Set<string>(hlAt.of === `${SYMBOL}|${ctx.M.tf}` ? hlAt.codes : []);   // the page built again for a new live candle keeps it
  onEnding(() => { hlAt = { of:`${SYMBOL}|${ctx.M.tf}`, codes:[...ctx.invHL!] } });
  const setHL = (code: string | null, add = false) => {
    const H = ctx.invHL!;
    if(code === null) { if(!H.size) return; H.clear() }
    else if(add) { if(H.has(code)) H.delete(code); else H.add(code) }
    else if(H.size === 1 && H.has(code)) H.clear();
    else { H.clear(); H.add(code) }
    list.forEach(i => { if(i.def.grow || i.def.endLabels || i.def.hl) { if(i.disp) refreshMulti(i); i.endPrim?.update?.(); i.lvPrim?.update(); if(i.box && !i.box.hidden) paintBox(i) } });
  };
  ctx.setInvHL = setHL;
  /* EXEC-REFINE-23DEC D29 (the user 2026-12-24: "klik line maka meng highlight juga"): a click on a broker's line, or on its code at
     the line's end, does what a click on its row does (Ctrl adds, the same one again clears), for every indicator whose rows
     highlight (def.hl). Among lines that cross, the nearest to the pointer */
  ctx.onChartClick?.(c => {
    if(c.pane === 0) for(const i of list) { const code = i.lvPrim?.codeAt(c.x, c.y); if(code) { const was = [...ctx.invHL!]; setHL(code, c.add); return () => { setHL(null); was.forEach(b => setHL(b, true)) } } }
    let best = LINE_NEAR, hit: string | null = null;
    const ts = chart.timeScale(), mid = ts.coordinateToLogical(c.x), reach = Math.ceil((LINE_NEAR + 2) / ts.options().barSpacing) + 1; if(mid === null) return null;
    for(const inst of list) {
      if(!inst.def.hl || !inst.disp || !drawn(inst)) continue;
      for(const pt of inst.parts) {
        if(!pt.series || pt.kind !== 'line' || pt.o.hidden || pt.o.k === 'total' || !inst.style.out[pt.o.k]?.on || !pt.o.label || pt.series.getPane().paneIndex() !== c.pane) continue;
        const code = partKey(pt), box = inst.endPrim?.boxes?.find(b => b.code === code);
        if(box && c.x >= box.x && c.x <= box.x + box.w && c.y >= box.y && c.y <= box.y + box.h) { best = -1; hit = code; continue }
        const a = inst.disp[pt.o.k] || [], pts: (Pt | null)[] = [];
        for(let i = Math.max(0, mid - reach); i <= Math.min(a.length - 1, mid + reach); i++) {
          const x = ts.logicalToCoordinate(i as any), y = a[i] === null || a[i] === undefined ? null : pt.series.priceToCoordinate(a[i]); pts.push(x === null || y === null ? null : { x, y }) }
        const d = lineDistance(c, pts, pt.series.options().lineType === L.LineType.WithSteps);
        if(d < best) { best = d; hit = code }
      }
    }
    if(hit === null) return null;
    const was = [...ctx.invHL!]; setHL(hit, c.add);
    return () => { setHL(null); was.forEach(b => setHL(b, true)) };
  }, true);
  /* Esc clears the highlight unless a dialog is open; the dialog's backdrop is always in the page, hidden when closed, so
     only a shown one counts (the guard of the pane's Escape above; the look check's FL52 steps found Esc did nothing) */
  addEventListener('keydown', (e: KeyboardEvent) => { if(e.key === 'Escape' && ctx.invHL?.size && !document.querySelector(OPEN_DIALOG)) setHL(null) });
  /** a change the user made to a growing list (Keep, ×, Auto, a pick, the Settings list): one step of the undo timeline */
  const setGrow = (inst, f: (l: GrowList) => GrowList) => {
    const g = inst.def.grow; if(!g) return;
    setFromBox(inst, growParams(f(growOf(inst.params, SYMBOL)), g.token, SYMBOL));
  };
  /* EXEC-ADD-BROKER (UD651): the Add broker list of an indicator (ui/brokerAdd.ts), from its legend row or its box. What a tick
     does is the indicator's own (def.addBroker: Broker Inventory adds one of the user's brokers to its list, Loaders a row and
     cost line beside its Top N), one step of the undo timeline each */
  const addBrokerOf = (inst, where: 'row' | 'box', group?: number) => { const g0 = group === undefined ? null : { hint:'Tick to put it in the group', max:undefined,
      has:(p: any, code: string) => !!groupsOf(p).find(g => g.c === group)?.m.includes(code),
      set:(p: any, code: string, on: boolean) => ({ groups:groupsOf(p).map(g => g.c === group ? { ...g, m:on ? [...g.m, code] : g.m.filter(b => b !== code) } : g).filter(g => g.m.length) }) };
    const A = g0 ?? inst.def.addBroker; if(!A) return;
    const hid = inst.hid, now = () => byHid(hid);
    openBrokerAdd({ key:`${hid}:${where}${group ?? ''}`, hint:A.hint, max:A.max,
      anchor:() => { const i = now(); return (where === 'row' ? i?.row?.querySelector(':scope > [data-act="addb"]') : i?.box && !i.box.hidden ? i.box.querySelector(group === undefined ? '[data-act="addb"]' : `[data-gadd="${group}"]`) : null) as HTMLElement | null },
      codes:() => { const i = now(), own = A.listed?.(i?.raw); return (ctx.allBrokers?.() || []).filter(c => !own?.includes(c) || (!!i && A.has(i.params, c))) }, names:() => brokerNames,
      has:code => { const i = now(); return !!i && A.has(i.params, code) },
      toggle:(code, on) => { const i = now(); if(i) setFromBox(i, A.set(i.params, code, on)) } });
  };
  const repickInst = inst => { const g = inst.def.grow; if(!g) return; const picks = inst.def.autoPicks(inst.params) || [];
    setGrow(inst, l => repick(l, picks, g.cap)) };
  /* EXEC-FEATURE-ADD-17DEC FA1 (UD408 "FA1 permanen"): the legend's pick icon picks a period on the chart (the range tool,
     as Alt+B and the box's Select on chart) and sets the parameters its definition gives for it (Loaders: the period,
     Buyers, Top 5, every investor type, cost lines on; Broker Inventory: from the first day), one step of the undo timeline */
  const pickInst = inst => { if(!inst.def.pickPeriod) return;
    ctx.selectRangeOnChart((f, t, k) => { const cur = byHid(inst.hid); if(cur) setFromBox(cur, cur.def.pickPeriod(f, t, k)) }) };
  /* EXEC-REFINE-23DEC D19 (UD542): Alt+B's period is also the period of every indicator on the chart that shades its picked
     period (def.pickSpan: Broker Inventory). Loaders takes the two dates alone (def.spanParams): its own button also
     sets its side and its lines. One undo step */
  Ind.periodPicked = (f, t, k) => { for(const inst of list.filter(i => i.def.pickSpan && i.def.pickPeriod)) setFromBox(inst, (inst.def.spanParams ?? inst.def.pickPeriod)(f, t, k)) };
  /* EXEC-ASSET-DERIVATIVES (the user 2026-12-27: "ini adalah ALTB ... kita bisa menghitung range-nya"): a coin has no broker summary for Alt+B to open, so there it
     picks the period of the coin's own Loaders and Inventory (lab build, DV12, DV18, DV19): of those on the chart, or of Loaders put there with it when none is */
  { const mine = derivApi.live ? DEFS.find(d => d.spanOn) : null;
    if(mine) addEventListener('keydown', (e: KeyboardEvent) => {
      if(!e.altKey || e.ctrlKey || e.metaKey || e.code !== 'KeyB' || e.repeat || /^(INPUT|SELECT|TEXTAREA)$/.test((e.target as HTMLElement)?.tagName) || (e.target as HTMLElement)?.isContentEditable) return;
      e.preventDefault();
      ctx.selectRangeOnChart((f, t, k) => { if(list.some(i => i.def.spanOn)) Ind.periodPicked!(f, t, k); else Ind.addPreset!(mine.id, { params:mine.pickPeriod(f, t, k) }) });
    }) }
  /* EXEC-REFINE-17DEC RF49 (UD513 A, ERRORS M1012; the user 2026-12-19: "jalankan 70% dan perbaikan 15 dan 5 menit ... ini efek juga
     ya ke 1 jam"): a computation is timed every time it runs (app/offCompute.ts measured, per definition and candle); a registry
     indicator expected to hold a frame or more on this chart's candles is computed in the Web Worker and drawn when its answer
     comes, so a timeframe switch, a page built again and a live change no longer hold the chart (I68: 0.3 s on 1D, 0.55 s on
     15M, in one block). `then`: what the caller does once the values are in (at once here; at the answer there). */
  const drawValues = inst => { refresh(inst); (inst.flt || []).forEach(f => f.sync && f.sync()) };
  const recompute = (inst, then?: () => void) => {
    inst.owed = false;
    freezeTokens(inst);
    growStep(inst);
    if(inst.def.outsOf && inst.parts && plotKeyOf(inst.def.outsOf(inst.params)) !== inst.plotKey) rebuildParts(inst);
    if(inst.def.job && offThread(inst.def.id, N)) { computeOff(inst, then); return }
    const t0 = performance.now();
    inst.raw = inst.def.compute(inst.params); inst.drawingData = inst.def.drawing ? inst.def.drawing(inst.params) : null;
    measured(inst.def.id, N, performance.now() - t0);
    if(inst.def.job) { try { performance.mark('terminal:calc-main') } catch { /* marks are optional */ } }   // counted by view_work_check.mjs W6
    drawValues(inst);
    then?.();
  };
  /** an indicator's values until its first answer: every output empty (drawn as nothing, the legend without a value) */
  const emptyValues = inst => Object.fromEntries((inst.outs || inst.def.reg.outs).map(o => [o.k, new Array(N).fill(null)]));
  const computeOff = (inst, then?: () => void) => {
    if(then) (inst.offThen ||= []).push(then);
    if(inst.raw === undefined) { inst.raw = emptyValues(inst); inst.drawingData = null; drawValues(inst) }
    else paintRow(inst);                                   // the legend's title follows a choice at once, its values with the answer
    if(inst.offBusy) { inst.offAgain = true; return }      // asked again while it runs: the newest is asked once this one answers
    const def = inst.def, life = lifeId();
    let job; try { job = def.job(inst.params) } catch(e) { refuse(def.id); recompute(inst); return }
    inst.offBusy = true; inst.offAgain = false;
    const done = () => { const t = inst.offThen || []; inst.offThen = null; t.forEach(f => f()) };
    besideView(runOff(job, life).then(a => {                 // the first view waits for its first answer (ERRORS M1080)
      inst.offBusy = false;
      if(life !== lifeId() || !list.includes(inst)) return;  // the chart was built again, or the indicator removed
      if(typeof a.ms === 'number') measured(def.id, N, a.ms);
      inst.raw = def.answer(a); inst.drawingData = a.drawing ?? null;
      try { performance.mark('terminal:calc-off') } catch { /* marks are optional */ }                       // counted by view_work_check.mjs W6
      drawValues(inst);
      if(inst.offAgain) { inst.offAgain = false; recompute(inst) } else done();
    }, err => {
      inst.offBusy = false;
      if(err?.dropped || life !== lifeId() || !list.includes(inst)) return;
      console.warn('Terminal: an indicator is computed on the page again, the worker could not', def.id, err);
      refuse(def.id); recompute(inst); done();             // the main thread, as before RF49
    }), inst.on);
  };
  /* EXEC-IDX-REDIS-PILOT tahap 1 (D-2, the user 2026-12-10: "sesuai saran"): a live change of the candles from `from` on
     (app/liveBar.ts, ohlc and volume changed in place) reaches the price indicators: their bars take the new values and
     each registry indicator on the chart's candles is computed again, one per task (a recompute is the whole series and
     its setData), so a frame is never held by all of them. The Flow indicators read the published broker data and stay;
     an indicator of the daily sessions on an intraday chart (DAILY_BARS) stays on the stored sessions (the intraday
     stream carries no daily bar). */
  let liveRun = 0;
  ctx.liveIndicators = (from: number) => {
    for(let i = Math.max(0, from); i < ohlc.length; i++){
      BARS.O[i] = ohlc[i].open; BARS.H[i] = ohlc[i].high; BARS.L[i] = ohlc[i].low; BARS.C[i] = ohlc[i].close; BARS.V[i] = volume[i].value;
    }
    /* an indicator of a coin's futures reads the contract's figures alone, not the candles: it follows those (derivApi.again). One that reads the candles too, a coin's or a share's (`followsPrice`: a breakout is a close), follows both; as a function it says from the figures it has whether the newest candle's price changes any */
    const run = ++liveRun, todo = list.filter(inst => inst.def.followsPrice ? !(DAY && inst.def.flow) && (typeof inst.def.followsPrice !== 'function' || inst.def.followsPrice(inst.raw)) : inst.def.reg && !inst.def.reg.needs && !(DAY && dailyOnly(inst.def.reg)));
    if(todo.some(inst => inst.def.followsPrice && inst.def.flow)) (ctx as any).flowPricesMoved?.();
    const life = lifeId();
    const next = () => {
      if(run !== liveRun || life !== lifeId()) return;           // a newer change, or the page was built again
      const inst = todo.shift(); if(!inst) return;
      if(list.includes(inst)) { try { recompute(inst) } catch(e) { console.error('Terminal: a live indicator could not be computed', e) } }
      if(todo.length) betweenFrames(next);
    };
    next();
  };
  // live: the broker files arrive after the first draw; the flow indicators are computed again then (EXEC-TERMINAL-UI-1026 U5)
  const readsFlow = inst => inst.def === flowDef || inst.def === flowLineDef || !!inst.def.flow;
  /* UD601 step 4: the first picture computes only what it shows. An indicator whose row has no box (its pane beside a maximised
     chart, a folded legend) or that is switched off and names no value there (FL51, FL52: the title alone) follows once the
     page is on the screen, unless something computed it by then */
  const unseen = inst => !inst.row?.getClientRects().length ? inst.def.pane === 'sub' || !inst.on : !inst.on && !!inst.def.box;
  ctx.refreshFlowIndicators =() => drawOnce('the indicators over broker data', () => {
    const wait = viewWaits() ? list.filter(inst => readsFlow(inst) && unseen(inst)) : [];
    list.forEach(inst => { if(readsFlow(inst) && !wait.includes(inst)) recompute(inst) });
    wait.forEach(inst => { inst.owed = true; whenShown(() => { if(inst.owed && list.includes(inst)) recompute(inst) }) });
  });
  /* whether the chart shows an indicator over broker data: its line moves the price scale or fills a pane (main.ts later) */
  Ind.waitsForBroker = () => list.some(inst => inst.on && readsFlow(inst));
  /* EXEC-INV-AUTO (Q2 = B): a broker list that follows the view as it last settled (FL52 on Auto), computed again when the
     period it was chosen for changed */
  ctx.refreshAutoBrokers = () => list.forEach(inst => { if(!inst.def.autoKey) return; const k = inst.def.autoKey(inst.params);
    if(k !== null && (k !== inst.autoAt || inst.params.brokers_auto?.t !== SYMBOL)) recompute(inst) });
  /* EXEC-TERMINAL-FLOW-IND: an anchor on the first visible candle (FL18-FL20) and Broker Inventory (FL23) follow the view */
  /* recomputed once the view has stopped moving for 150 ms, and only when the candle it follows changed (2026-11-22, user:
     "sangat laggy kalau di klik kiri kemudian drag"): a recompute (the whole series, setData, the legend) costs 100-200 ms,
     so the earlier "one per 120 ms while the view moves" (front-end audit I12) left no idle frame during a drag (live NTBK:
     80-step pan 19 s, 70 long tasks; after: 2 s, none) */
  /* U1 (EXEC-TERMINAL-LAG-2): and never while a held pointer still moves the view; a held pointer that stopped for 1 s
     counts as settled (src/app/viewFollow.ts) */
  /* re-test R2-01: the same "in view" rule as the anchor itself (visibleBars), so a pan that moves the anchor recomputes */
  const firstVisibleIdx = () => visibleBars(chart.timeScale().getVisibleLogicalRange(), N)[0];
  const followView = () => {
    const fv = firstVisibleIdx();
    /* EXEC-FLOW-NEW-3: what each indicator follows (its first or last candle in view), from its definition */
    list.forEach(inst => { if(!inst.def.viewBound) return; const k = inst.def.viewKey ? inst.def.viewKey(inst.params) : inst.params.anchor === 'view' ? String(fv) : null;
      if(k !== null && inst.viewAt !== k) { inst.viewAt = k; recompute(inst) } });
    /* a colour legend whose words hang on the candles in view (a candle with no reference line yet is not "usual") is written again where they changed */
    list.forEach(inst => { if(!inst.def.keys || inst.params.legend === 'Hide' || inst.fold || inst.on === false) return; const now = inst.def.keys(inst.params, inst.raw).map(x => x[2]).join('|'); if(inst.keysSaid !== now) { inst.keysSaid = now; placeRow(inst) } });
    { const sided = list.filter(i => i.boxSide && i.box && !i.box.hidden); if(sided.length) { sided.forEach(i => { i.boxSide.key = null }); placeBoxes() } }
  };
  const follow = viewFollower(followView);
  followPointer(follow);
  chart.timeScale().subscribeVisibleLogicalRangeChange(() => { if(list.some(inst => inst.def.viewBound || inst.def.keys)) follow.moved() });

  function paintRow(inst, i = ctx.lastTipIdx) {
    if(!inst.row || (inst.def.multi && !inst.disp)) return;          // still being built
    const r = inst.row, ret = ctx.displayMode === 'return';
    /* U4 (EXEC-TERMINAL-LAG-2, user 2026-11-22): every row is painted on each crosshair move and pan frame; a text is
       written only when it changed (an unchanged write still costs the browser a style and layout pass) */
    const put = (el, prop: string, v) => { if(el[prop] !== v) el[prop] = v };
    const t = inst.def.title(inst.params, (k: string) => !!inst.style.out[k]?.on);
    /* re-test R2-06: the full title on a narrow screen. ERRORS M1410: the title in its parts (data/titleParts.ts), so a row with no
       room for all of it gives up the settings first, then the family, and keeps what tells it from its neighbours */
    { const k = r.querySelector('.ind-k'); if(k._t !== t) { k._t = t; k.title = t; const [fam, own, set] = titleParts(t);
        k.replaceChildren(...([['ind-fam', fam], ['ind-own', own], ['ind-set', set]] as const).filter(([, x]) => x).map(([c, x]) => { const e = document.createElement('span'); e.className = c; e.textContent = x; return e })) } }
    const b = r.querySelector('b');
    const html = (h: string) => { if(b._html !== h) { b.innerHTML = h; b._html = h; return true } return false };
    if(inst.def.multi) {                                     // one coloured value per visible output
      // QA F2-11: an output names itself only beside another visible output ("Silent Accumulation Silent Accumulation No")
      /* re-test R2-02: an output names itself beside another visible output, or when it is the only one shown but not the
         first (the one the title names: FL27's Net trigger, FL29's Balance %) */
      const onParts = inst.parts.filter(pt => inst.style.out[pt.o.k]?.on && !pt.o.hidden && !pt.o.mute), many = onParts.length > 1 || (onParts.length === 1 && (onParts[0] !== inst.parts[0] || !!inst.def.named));
      const reg = inst.def.reg, dir = inst.disp.direction, overlay = reg.zone === 'overlay';
      /* C1207-I03: a growing list (FL23, FL52) on a candle after the broker data (the last candles, the legend's default,
         while the prices run ahead of the brokers) still names its brokers as they read on the newest candle with broker
         data, each one the rule added with its auto mark (Keep), without a value (that candle has none); the note says why */
      const late = !!inst.def.grow && ctx.brokerEnd >= 0 && i > ctx.brokerEnd, at = late ? Math.min(i, ctx.brokerEnd + (inst.style.offset | 0)) : i;
      let h = inst.parts.map(pt => {
        const s = inst.style.out[pt.o.k], v = inst.disp[pt.o.k][at];
        if(!s.on || pt.o.hidden || pt.o.mute || v === null || v === undefined) return '';     // mute: a line that names no value (a band's edge)
        /* EXEC-TERMINAL-INV-UI: a broker the rule added carries its "auto" mark; a click keeps it (FL23, FL52) */
        const am = many && inst.raw?._auto?.includes(partKey(pt)) ? `<button type="button" class="ind-am" data-act="keep" data-b="${partKey(pt)}" aria-label="${pt.o.label} was added automatically: keep it" title="Added automatically. Click to keep ${pt.o.label}">${A_MARK}</button>`
          : many && inst.raw?._kept?.includes(partKey(pt)) ? `<button type="button" class="ind-am is-kept" data-act="unkeep" data-b="${partKey(pt)}" aria-label="${pt.o.label} was kept: give it back to Auto-pick" title="Kept from Auto-pick (faded A). Click to give it back to Auto-pick">${A_MARK}</button>` : '';
        /* the user 2026-12-07 ("hilangkan yang saya kotakin, tidak perlu ada value indicatornya karna akan terlalu panjang"):
           a growing broker list names no broker values in its legend. FL52 lists its brokers in its box, so its legend is
           the title alone; FL23 (no box) names its brokers with their A mark (Keep), without values; its Total keeps its value */
        if(inst.def.grow && pt.o.k !== 'total') return inst.def.box || !many ? '' : `<span style="color:${s.color === '#171717' ? 'var(--text)' : s.color}"><i class="ind-ok">${pt.o.label}</i>${am}</span>`;
        /* EXEC-FEATURE-ADD-17DEC FA2: Loaders (FL51) lists its brokers in its box too, sellers now as well (up to 15 lines),
           so its legend is its title alone, as FL52's (the user 2026-12-07: "tidak perlu ada value indicatornya karna akan
           terlalu panjang"): six values of Top 3 Both ran the hovered row 147 px past a 1152 px window (KS-04) */
        if(inst.def.box && inst.raw?._labels && pt.o.k !== 'total') return '';
        if(inst.def.noteOnly) return '';                       // its sentence names every value
        if(late) return many && inst.raw?._labels?.includes(partKey(pt)) ? `<span style="color:${s.color === '#171717' ? 'var(--text)' : s.color}"><i class="ind-ok">${pt.o.label}</i>${am}</span>` : '';
        const prev = inst.disp[pt.o.k][i - 1];
        const c = pt.kind === 'marker' ? (v === 1 ? s.color : 'var(--text-3)') : pt.o.quad ? quadColor(s, pt.o, v) : pt.kind === 'strip' || pt.kind === 'cells' || pt.kind === 'bubble' ? (v >= 0 ? s.color : s.color2) : pt.kind === 'seg' || pt.kind === 'dots' ? (dir && dir[i] === -1 ? s.color2 : s.color)
                : pt.kind === 'hist' ? (pt.o.lineInk ? s.color : /rising/.test(pt.o.rule) ? (prev !== null && prev !== undefined && v < prev ? s.color2 : s.color) : /optional_state/.test(pt.o.rule) ? 'var(--text)' : (v >= 0 ? s.color : s.color2)) : s.color;
        /* checker V2-2: a line coloured per bar by its palette (EDGE KAMA, EDGE Extract's BDO) reads in that bar's colour */
        const pk = paletteSource(pt.o, inst.params, inst.disp)?.[i] ?? null, cc = pt.o.contrast && isN(pk) && pk <= 1 ? (pk ? (s.cAbove || pt.o.palette[1]) : (s.cBelow || pt.o.palette[0])) : pt.o.bandFade ? (isN(pk) && pk > 3 ? pt.o.palette[pk] : isN(pk) && pk % 2 ? (s.color2 || s.color) : s.color) : isN(pk) && pt.o.palette[pk] ? (pt.kind === 'hist' ? palInk(s, pt.o, pk) : pt.o.palette[pk]) : c;   // CHK1210-A2-8: never the faded colour
        /* EXEC-QA5-FIX (agent 5 F8): a line on the price reads in the price's own decimals, as the price axis (2,903 · 3,316) */
        /* EXEC-DQ-SIZE (FL49): the quadrant's name and the bar's size */
        const sz = pt.o.quad ? inst.raw?.[pt.o.size]?.[i - (inst.style.offset | 0)] : null;
        if(inst.def.omit?.(pt, at - (inst.style.offset | 0), inst.raw, inst.params)) return '';
        const own = inst.def.figure?.(pt, at - (inst.style.offset | 0), inst.raw) ?? v;   // a stacked bar ends at the sum of its parts: its own part is what the legend says
        const txt = pt.o.quad ? `<i class="ind-w">${pt.o.qname(v)}</i>${sz != null ? ` · ${pt.o.fmt(sz)}` : ''}`
          : overlay && pt.kind !== 'marker' && pt.kind !== 'bubble' && pt.o.scale !== 'right' ? (ret ? spec.change((v / closes[0] - 1) * 100) : ctx.priceText ? ctx.priceText(v) : spec.indicator(v)) : pt.kind === 'marker' && !pt.o.fmt && !inst.def.flow ? (v === 1 ? 'Yes' : 'No')   // ERRORS M1413 (B1-F9, B2-F5): a mark reads Yes/No
          : pt.o.fmt ? pt.o.fmt(v) : inst.def.words ? inst.def.words(inst.params, own) : inst.def.format(own);
        const ownInk = inst.def.inkOf?.(pt, at, v, inst.disp);
        if(ownInk) return `<span style="color:${ownInk}">${many ? `<i class="ind-ok">${pt.o.label}</i> ` : ''}${txt}</span>`;
        return `<span style="color:${cc === '#171717' ? 'var(--text)' : cc}">${(many || pt.kind === 'marker' && !inst.def.flow) && !pt.o.bare && pt.kind !== 'seg' ? `<i class="ind-ok">${pt.o.label}</i>${am} ` : ''}${txt}</span>`;
      }).filter(Boolean).join(' &nbsp;');
      /* Flow: why it is empty. UD33 option B: a note about some outputs (noteOuts: those a settle rule empties) shows while
         one of them is switched on, beside the other outputs' values too; the note reads the bar without the Offset */
      const about = inst.def.noteOuts as string[] | undefined;
      /* ERRORS M1407 (B5-F4): with every output switched off in the Style tab there is nothing to explain, the user hid it */
      if((!h || about || late) && inst.def.note && inst.on && (inst.def.noteAlways || inst.parts.some(pt => !pt.o.hidden)) && (inst.def.box || inst.def.noteAlways || inst.parts.some(pt => !pt.o.hidden && inst.style.out[pt.o.k]?.on))
        && (!about || inst.parts.some(pt => about.includes(pt.o.k) && inst.style.out[pt.o.k]?.on && !pt.o.hidden))) {
        const n = inst.def.note(i, inst.raw, inst.params, inst.style.offset | 0); if(n) h = `${h ? `${h} &nbsp;` : ''}<span class="flow-nodata-tip${inst.def.noteClass ? ` ${inst.def.noteClass}` : ''}">${n}</span>` }
      if(h && inst.def.quiet && inst.on) { const n = inst.def.quiet(i - (inst.style.offset | 0), inst.raw, inst.params); if(n) h = `${h} &nbsp;<span class="flow-nodata-tip${inst.def.noteClass ? ` ${inst.def.noteClass}` : ''}">${n}</span>` }
      if(inst.def.key && inst.on) { const qp = inst.parts.find(pt => pt.o.quad);
        h = `<span class="ind-keys">${inst.def.key(qp ? (v: number) => quadColor(inst.style.out[qp.o.k], qp.o, v) : null)}</span>` + h }   // EXEC-DQ-SIZE: the colour key (FL49) before the reading
      if(html(h)) b.title = b.textContent || '';          // QA R2-M4: the full value or note when the row is narrow
      /* QA round 4 (L2): the panel repeats the full title (shortened on the row) with the value or note */
      const full = r.querySelector('.ind-fltnote'), ft = t + '\u0000' + b.textContent;
      if(full && full._ft !== ft) { full._ft = ft; full.textContent = ''; const tb = document.createElement('b'); tb.textContent = t; full.append(tb, document.createTextNode(b.textContent ? ` · ${b.textContent}` : '')) }
      put(b.style, 'color', '');
    } else if(inst.def.lines) {
      html((inst.lines || []).map(l => { const x = l.vals[i]; return `<span style="color:${l.color}">${l.id} ${x === null || x === undefined ? '' : inst.def.format(x)}</span>` }).join(' &nbsp;'));
      put(b.style, 'color', '');
    } else {
      const v = inst.vals ? inst.vals[i] : null, none = v === null || v === undefined;
      put(b, 'textContent', none ? '' : inst.def.format(v));
      put(b.style, 'color', v >= 0 ? inst.style.color : inst.style.colorNeg);
    }
    BC?.row(inst);                                          // D26 (the lab build alone)
    r.classList.toggle('off', !inst.on);
    const eye = r.querySelector('[data-act="eye"]');
    put(eye.dataset, 'label', inst.on ? 'Hide' : 'Show'); if(eye.getAttribute('aria-pressed') !== String(inst.on)) eye.setAttribute('aria-pressed', String(inst.on));
    const bx = r.querySelector(':scope > [data-act="box"]');
    if(bx) { const shown = inst.params.box !== false, t = shown ? 'Hide the box' : 'Show the box';
      put(bx.dataset, 'label', t); if(bx.getAttribute('aria-pressed') !== String(shown)) { bx.setAttribute('aria-pressed', String(shown)); bx.setAttribute('aria-label', t) } }
  }

  const HOVER_GRACE_MS = 500;
  let hovRow: HTMLElement | null = null;
  function build(inst) {
    const r = inst.row = document.createElement('div');
    r.className = 'ind-row'; r.dataset.uid = inst.uid; r.dataset.def = inst.def.id;
    r.tabIndex = 0;                                         // QA round 3 (round-1 M5): Tab reaches every row, which then shows its buttons
    r.innerHTML = '<span class="ind-k"></span><b></b>'
      + `<button class="ind-eye" type="button" data-act="eye" aria-pressed="true" data-label="Hide" aria-label="Show or hide">${EYE}</button>`
      + `<button class="ind-eye ind-more${Ind.addAlert && alertable(inst) ? '' : ' ph-only'}" type="button" data-act="more" data-label="More" aria-haspopup="menu" aria-expanded="false" aria-label="More for ${inst.def.name}: ${Ind.addAlert && alertable(inst) ? 'add an alert, ' : ''}settings, remove">${DOTS}</button>`
      + `<button class="ind-eye ind-cfg" type="button" data-act="cfg" data-label="Settings" aria-label="Settings">${GEAR}</button>`
      + (PRESETS ? `<button class="ind-eye ind-save" type="button" data-act="preset" data-label="Save as preset" aria-label="Save as preset">${BOOKMARK}</button>` : '')
      /* EXEC-INV-AUTO (user 2026-12-07: "display box harus di sebelah indikator name agar mudah mau display box atau tidak"):
         an indicator with a box (FL51, FL52) shows or hides it from its row; the same `box` parameter as the box's × */
      + (inst.def.box ? `<button class="ind-eye ind-boxbtn" type="button" data-act="box" aria-pressed="true" data-label="Hide the box" aria-label="Hide the box">${BOXICON}</button>` : '')
      /* EXEC-FEATURE-ADD-17DEC FA1 (UD408): after the box button, an indicator that sets itself from a period picked on the
         chart (FL51, FL52: def.pickPeriod) starts that pick */
      + (inst.def.pickPeriod ? `<button class="ind-eye ind-pick" type="button" data-act="pick" data-label="${inst.def.pickLabel}" aria-label="${inst.def.pickLabel}">${PICKICON}</button>` : '')
      /* EXEC-TERMINAL-INV-UI: a growing list without a box (FL23) has its Auto on the row: the brokers marked auto taken off,
         the rule's brokers of the view added again (the box of FL52 has its own) */
      + (inst.def.grow && !inst.def.box ? `<button class="ind-eye ind-repick" type="button" data-act="repick" data-label="Auto: choose the brokers again" aria-label="Auto: take off the brokers marked auto and add the rule's brokers of the view again">${REPICK}</button>` : '')
      /* EXEC-ADD-BROKER (UD651; mockup mk25): an indicator that holds a list of brokers the user can add to (def.addBroker: Broker
         Inventory on the price chart, Loaders) opens the Add broker list from its row, the last of its own buttons */
      + (inst.def.addBroker ? `<button class="ind-eye ind-addb" type="button" data-act="addb" data-label="Add broker" aria-label="Add broker" aria-haspopup="dialog" aria-expanded="false">${ADDBICON}</button>` : '')
      + `<button class="ind-eye ind-x" type="button" data-act="del" data-label="Remove" aria-label="Remove">${XICON}</button>`;
    /* EXEC-TERMINAL-LOOK-3 (user 2026-11-06: "collapse panel di bawah, bisa disamakan juga dengan B ... taruh saja di atas
       y-axis"): the pane's chevron sits on its right, above the y-axis, as the Flow Timeline's does */
    if(inst.def.pane === 'sub') {
      const f = inst.foldBtn = document.createElement('button');
      f.type = 'button'; f.className = 'ind-fold'; f.dataset.def = inst.def.id; f.setAttribute('aria-expanded', 'true'); f.dataset.label = 'Collapse';
      f.setAttribute('aria-label', `Collapse the ${inst.def.name} pane`); f.innerHTML = CHEV; f.onclick = () => setFold(inst, !inst.fold);
      stage.appendChild(f);
      /* EXEC-PANE-ORDER (user 2026-11-07: "panah naik dan turun mirip trading view ... untuk mengatur secara lokasi"; "bisa di
         taruh di screenshot yang saya kotakin merah"): Move up / Move down at the pane's top left, over the left axis; shown
         while the pointer is anywhere in the pane (or a button has the focus), live only */
      if(LIVE) {
        const mv = inst.moveBox = document.createElement('div');
        mv.className = 'ind-move'; mv.setAttribute('role', 'group'); mv.setAttribute('aria-label', `Move the ${inst.def.name} pane`);
        mv.innerHTML = `<button type="button" data-dir="-1" data-label="Move up" aria-label="Move the ${inst.def.name} pane up">${ARROW_UP}</button>`
          + `<button type="button" data-dir="1" data-label="Move down" aria-label="Move the ${inst.def.name} pane down">${ARROW_DOWN}</button>`
          /* EXEC-REFINE-17DEC RF10 (the user 2026-12-17: "tambah X here to remove indicator. Ensure alignment baik"): a third
             button removes the indicator by the legend row's X path (userRemove: Undo brings it back), seen while the pane
             is pointed at, where the row's own X may be folded behind Filters on a narrow chart */
          + `<button type="button" data-act="del" data-label="Remove" aria-label="Remove ${inst.def.name}">${XICON}</button>`;
        mv.addEventListener('click', (e: any) => {
          if(e.target.closest('button[data-act="del"]')) { userRemove(inst); return }
          const b = e.target.closest('button[data-dir]'); if(b && !b.disabled) userMove(inst, +b.dataset.dir) });
        stage.appendChild(mv);
      }
    }
    /* EXEC-IND-HOVER (user 2026-11-06: "Kalau mouse kita geser sedikit ... langsung keempat indikator tersebut hilang";
       "Opsi 2"): a row that was pointed at stays active (.hov: its buttons and on-hover filters show) for HOVER_GRACE_MS
       after the pointer leaves it, and a pane row's active area reaches 8px around it (terminal.css .ind-row.hov::before).
       One row is active at a time. While the pointer is away from it (the grace) its value keeps the width it had when the
       pointer left (the crosshair's longer value, such as "No broker data on this day", ends in "…"), so the buttons do not
       move under a pointer coming back; on the row the value takes its own width (ERRORS M386: a width held from the
       chart's value left a white gap after a shorter value). */
    const calm = (row: HTMLElement) => { clearTimeout((row as any).hovT); row.classList.remove('hov'); (row.querySelector(':scope > b') as HTMLElement).style.width = '' };
    r.addEventListener('pointerenter', () => {
      if(hovRow && hovRow !== r) calm(hovRow);
      clearTimeout((r as any).hovT);
      (r.querySelector(':scope > b') as HTMLElement).style.width = ''; r.classList.add('hov');
      hovRow = r;
    });
    r.addEventListener('pointerleave', () => {
      clearTimeout((r as any).hovT);
      const val = r.querySelector(':scope > b') as HTMLElement;
      val.style.width = Math.ceil(val.getBoundingClientRect().width) + 'px';
      (r as any).hovT = setTimeout(() => { calm(r); if(hovRow === r) hovRow = null }, HOVER_GRACE_MS);
    });
    r.addEventListener('click', (e: any) => {
      const a = e.target.closest('[data-act]'); if(!a) return;
      if(a.dataset.act === 'fold') { setFold(inst, !inst.fold); return }
      /* the list opens with the focus on its first Show (it sits at the page's end: Tab would not reach it); Esc gives it back */
      if(a.dataset.act === 'cphid') { if(hiddenListOpen(a)) closeHiddenList(); else openCpList(inst, false, 0); return }
      if(a.dataset.act === 'eye') { inst.on = !inst.on; refresh(inst); save() }
      else if(a.dataset.act === 'cfg') openSettings(inst)
      else if(a.dataset.act === 'more') { if(rowMenu && !rowMenu.hidden && (rowMenu as any).opener === a) closeRowMenu(); else openRowMenu(inst, a) }
      else if(a.dataset.act === 'preset') askPreset(inst)
      else if(a.dataset.act === 'box') setFromBox(inst, { box:inst.params.box === false })
      else if(a.dataset.act === 'pick') pickInst(inst)
      else if(a.dataset.act === 'addb') addBrokerOf(inst, 'row')
      else if(a.dataset.act === 'repick') repickInst(inst)
      else if(a.dataset.act === 'keep') { if(a.dataset.b) setGrow(inst, l => keepBroker(l, a.dataset.b)) }
      else if(a.dataset.act === 'unkeep') { if(a.dataset.b) setGrow(inst, l => unkeepBroker(l, a.dataset.b)) }
      else userRemove(inst);
    });
    if(inst.def.pane === 'sub') { r.classList.add('in-pane'); stage.appendChild(r) } else legend.appendChild(r);
    paintLg();                                              // EXEC-LEGEND-HIDE: the button stays last and counts the rows
    buildPaneFilters(inst);
    if(inst.def.multi) buildParts(inst);
    if(inst.fold) r.classList.add('folded');
    /* a folded pane follows its row's height; QA round 4 (L1): not the growth while the row is pointed at or focused (its
       buttons show then), which would move the chart on every hover */
    if(inst.def.pane === 'sub') { inst.rowRO = new ResizeObserver(() => { if(inst.fold && !r.matches(':hover,.hov,:focus-within')) relayout() }); inst.rowRO.observe(r) }
    recompute(inst);
    placeRow(inst);
    if(inst.fold) setFold(inst, true, false);
    if(inst.pid) ctx.paneDraw?.attach(inst);                 // EXEC-DRAW-PANES: its drawings, once its series exist
  }
  const nextBase = () => PALETTE[list.length % 6];
  const byHid = hid => list.find(i => i.hid === hid);
  function add(defId, saved?) {
    const def = defOf(defId); if(!def || !usable(defId)) return null;
    const inst: any = { uid:++uid, def, params:defaults(def.inputs, saved && saved.params), on:saved ? saved.on !== false : true, fold:def.pane === 'sub' && !!(saved && saved.fold) };
    inst.hid = inst.uid;
    /* EXEC-DRAW-PANES (2A: a pane's drawings belong to that pane): a pane indicator keeps one id for its life, saved with it */
    if(def.pane === 'sub') inst.pid = saved && typeof saved.pid === 'string' && /^[0-9a-f]{16}$/.test(saved.pid) ? saved.pid : newPaneId();
    /* EXEC-ALERT-LAYOUTS L1 (UD464 nomor 5, the user 2026-12-19: "alert should stick to value"): every indicator keeps one id for
       its life (`iid`, saved with it), so an alert names the indicator it reads and follows its settings (app/alerts.ts). A
       pane indicator's is its pane's id; another's is made the first time an alert can read it (alertSources), so a chart
       nobody makes an indicator alert on keeps its saved list as it was */
    inst.iid = saved && typeof saved.iid === 'string' && /^[0-9a-f]{16}$/.test(saved.iid) ? saved.iid : inst.pid || null;
    if(def.multi) { inst.base = (saved && saved.base) || nextBase(); inst.style = merge(regStyle(def, inst.base), styleKnown(def, saved && saved.style)) }
    else inst.style = { ...defaults(def.style, saved && saved.style), ...(def.style.some(f => f.key === 'color' && f.def !== undefined) ? {} : { color:(saved && saved.style && saved.style.color) || PALETTE[list.length % PALETTE.length] }) };
    if(def.validate && def.validate(inst.params)) inst.params = defaults(def.inputs);     // a saved set that breaks a rule falls back to defaults
    list.push(inst); build(inst);
    if(!saved) { save(); Ind.onChange && Ind.onChange() }
    return inst;
  }
  function remove(inst) {
    if(inst.pid) ctx.paneDraw?.detach(inst);
    if(inst.def.view) releaseColors('ind' + inst.uid);
    if(inst.def.invColors) BROKER_COLORS.release('ind' + inst.uid);   // R4: its brokers' colours are free again
    const sub = inst.def.pane === 'sub', pane = sub ? inst.series.getPane() : null;
    if(inst.ro) inst.ro.disconnect();
    if(inst.rowRO) inst.rowRO.disconnect();
    if(inst.foldBtn) inst.foldBtn.remove();
    if(inst.moveBox) inst.moveBox.remove();
    if(inst.keysEl) inst.keysEl.remove();
    if(inst.box) inst.box.remove();
    if(inst.lvPrim) { try { chart.panes()[0].detachPrimitive(inst.lvPrim) } catch(e) { /* a pane being removed */ } inst.lvPrim = null; queueMicrotask(coverVolume) }
    closeBrokerAdd();
    if(inst.structPrim) { try { inst.structHost.detachPrimitive(inst.structPrim) } catch(e) { /* a series taken away */ } }
    if(inst.drawPrim) { try { inst.drawHost.detachPrimitive(inst.drawPrim) } catch(e) {} }       // a drawing sits on the price series, which stays
    if(inst.drawMarks) inst.drawMarks.detach();
    if(inst.guideHost) { chart.removeSeries(inst.guideHost); inst.guideHost = null }
    if(inst.def.multi) inst.parts.forEach(pt => { if(pt.labelPrim) { try { pt.labelHost.detachPrimitive(pt.labelPrim) } catch(e) {} } if(pt.series) chart.removeSeries(pt.series); if(pt.series2) chart.removeSeries(pt.series2); if(pt.plugin) pt.plugin.detach() });
    else if(inst.def.lines) (inst.lines || []).forEach(l => l.series && chart.removeSeries(l.series)); else chart.removeSeries(inst.series);
    inst.row.remove(); paintLg(); queueMicrotask(settleRight);
    if(sub && pane && pane.getSeries().length === 0 && chart.panes().length > 1) { try { chart.removePane(pane.paneIndex()) } catch(e) {} }
    list.splice(list.indexOf(inst), 1); BC?.removed(inst);
    if(maxBy === inst) setMax(null); else if(maxBy !== null) { const key = keyOfMax(); if(key) store.set(MAX_KEY, key) }   // ERRORS M758
    if(sub) layoutPanes();
    save(); Ind.onChange && Ind.onChange();
  }

  /* ---- settings dialog (generic: the fields come from the definition) ---- */
  const back: any = document.createElement('div');
  back.className = 'idlg-back'; back.hidden = true; document.body.appendChild(back);
  let openFor = null, closeOpen: ((keep: boolean) => void) | null = null;
  const esc = t => String(t).replace(/[&<>"]/g, c => ({ '&':'&amp;', '<':'&lt;', '>':'&gt;', '"':'&quot;' }[c]));
  function openSettings(inst) {
    /* EXEC-REFINE-17DEC RF26: with the page usable behind the floating dialog, another indicator's gear can be pressed while
       one is open: that press is a click outside (Ok, below), so the open one is applied first; one whose inputs are not
       valid stays open and the other does not open */
    if(openFor) { closeOpen?.(true); if(openFor) return }
    const def = inst.def, snap = JSON.stringify({ p:inst.params, s:inst.style }), restore = () => { const o = JSON.parse(snap); inst.params = o.p; inst.style = o.s };
    /* ERRORS M763 (check round agents_20261215-flupdate-r1, A3-01): the dialog's fields read and write the indicator's
       settings as they are NOW: a computation may replace inst.params with a new object (freezeTokens and a growing list's
       step after FL23's or FL52's first pick), and a field bound to the object of the dialog's opening wrote every later
       change into one the chart no longer read */
    const liveRef = (get: () => any) => new Proxy({}, { get:(_, k) => get()[k], set:(_, k, v) => { get()[k] = v; return true }, has:(_, k) => k in get(),
      deleteProperty:(_, k) => delete get()[k], ownKeys:() => Reflect.ownKeys(get()), getOwnPropertyDescriptor:(_, k) => { const d = Reflect.getOwnPropertyDescriptor(get(), k); return d && { ...d, configurable:true } } });
    const LIVE_P: any = liveRef(() => inst.params), LIVE_S: any = liveRef(() => inst.style);
    let tab = 'Inputs';
    /* EXEC-REFINE-17DEC RF5 (the user 2026-12-17: "menu penjelasan harus collapse by default"): "Arti angka ini" starts
       closed at every width each time the dialog opens; its row (title and the small grey summary) stays, a click opens it.
       This replaces UD279's "open when the dialog opens" (R7) and widens UD297 (closed on a phone, 2026-12-16) to all
       widths; the fold itself (UD279 A) stays */
    const meanShut = !!def.meaning;
    back.innerHTML = `<div class="idlg" role="dialog" aria-label="${esc(def.name)} settings">
        <div class="idlg-head"><h2></h2><button class="idlg-x" type="button" aria-label="Close">${XICON}</button></div>
        ${def.reg ? `<p class="idlg-info">${esc(def.reg.info)}</p>${def.reg.note ? `<p class="idlg-note">${esc(def.reg.note)}</p>` : ''}` : ''}
        ${def.reg?.outs?.some(o => /optional_state/.test(o.rule || '')) ? stateKey : ''}
        ${def.meaning ? `<div class="idlg-mean"><button type="button" class="idlg-mean-tog" aria-expanded="${!meanShut}" aria-controls="idlg-mean-box"><span>Arti angka ini</span><small></small><i class="chev" aria-hidden="true"></i></button><div class="idlg-mean-box" id="idlg-mean-box" role="region" aria-label="Arti angka ini" aria-live="polite"${meanShut ? ' hidden' : ''}></div></div>` : ''}
        <div class="idlg-tabs" role="tablist">${['Inputs', 'Style'].map(t => `<button type="button" role="tab" data-tab="${t}">${t}</button>`).join('')}</div>
        <div class="idlg-body"></div>
        <div class="idlg-err" role="alert" hidden></div>
        <div class="idlg-foot"><button class="idlg-btn" type="button" data-act="reset">Reset</button>${PRESETS ? '<button class="idlg-btn" type="button" data-act="preset">Save as preset…</button>' : ''}<span class="sp"></span><button class="idlg-btn" type="button" data-act="cancel">Cancel</button><button class="idlg-btn pri" type="button" data-act="ok">Ok</button></div></div>`;
    /* EXEC-REFINE-17DEC RF26 (UD483 A): a floating window (ui/floatDialog.ts): moved by its title, the chart behind usable; a
       plain click outside applies, as Ok (the user 2026-11-08); a press outside while a colour box is open closes the box only
       (checker S-7) */
    const unfloat = floatDialog(back, { press:() => cbox.pressOutside(), outside:() => close(true) });
    back.querySelector('h2').textContent = def.name;
    const body = back.querySelector('.idlg-body'), errBox = back.querySelector('.idlg-err'), dlg = back.querySelector('.idlg');
    dlg.classList.toggle('idlg-flow', !!def.flow);
    const check = () => { const m = def.validate ? def.validate(inst.params) : ''; errBox.textContent = m; errBox.hidden = !m; return !m };
    /* EXEC-TERMINAL-REFINE R7 (UD279 A): "Arti angka ini" follows the choices as they change (after each computation); its
       row folds the box, closed each time the dialog opens (RF5 above) */
    const meanBox = back.querySelector('.idlg-mean-box') as HTMLElement | null, meanTog = back.querySelector('.idlg-mean-tog') as HTMLElement | null;
    const paintMeaning = () => {
      if(!meanBox || !def.meaning) return;
      let m: { head: string; paras: string[]; empty: string };
      try { m = def.meaning(inst.params, inst.raw, (k: string) => inst.style?.out?.[k]?.on !== false && !(inst.parts || []).some(pt => pt.o.k === k && pt.o.hidden)) }
      catch(e) { console.error('Terminal: the meaning of the settings could not be written', e); m = { head:'', paras:[], empty:'' } }
      const h = m.paras.length ? m.paras.map(x => `<p>${x}</p>`).join('') : `<p>${esc(m.empty)}</p>`;
      if((meanBox as any)._h !== h) { meanBox.innerHTML = h; (meanBox as any)._h = h }
      const sm = meanTog?.querySelector('small'); if(sm && sm.textContent !== m.head) sm.textContent = m.head;
    };
    if(meanTog && meanBox) meanTog.onclick = () => { const open = meanTog.getAttribute('aria-expanded') !== 'true'; meanTog.setAttribute('aria-expanded', String(open)); meanBox.hidden = !open };
    /* a switch of the Style tab (a change line shown or hidden) redraws without live(): the sentences follow it too */
    back.onchange = () => { if(meanBox) queueMicrotask(paintMeaning) };
    const live = needsRecompute => { if(!needsRecompute) { refresh(inst); paintMeaning(); return } if(check()) recompute(inst, paintMeaning) };   // RF49: the sentences once the values are in
    const row = (label, ctl, hint?, cls = '') => { const l = document.createElement('label'); l.className = 'idlg-row' + cls; const s = document.createElement('span'); s.textContent = label; if(hint) s.title = hint; l.append(s, ctl); return l };
    const numInput = (f, store_, recomputes, isInt) => {
      /* UD185 (the user 2026-12-10, FL57's "Minimum net lots": "harusnya ada 100.000 decimals right?"): a Flow indicator's
         number reads with its thousands grouped (100,000, the Terminal's en-US numbers), so a text field that drops the
         commas when it reads; the fixture's dialogs keep the number field (1:1 check) */
      const txt = !!def.flow, grouped = (v: any) => Number.isFinite(+v) ? numberFormat('en-US', { maximumFractionDigits:6 }).format(+v) : String(v ?? '');
      /* CHK1210-A2-3, A2-4: one reading per typed form (data/numText.ts): grouping, a decimal comma, spaces; not a number keeps the value */
      const read = (): number => { if(!txt) return inp.valueAsNumber; const r = readNumText(inp.value); return r.value === null ? NaN : r.value };
      const inp: any = document.createElement('input'); inp.type = txt ? 'text' : 'number'; inp.className = 'idlg-in'; inp.value = txt ? grouped(store_[f.key]) : store_[f.key];
      /* a field that takes a minus keeps the full keyboard (a phone's number pad has no minus key) */
      if(txt) { inp.inputMode = f.min < 0 ? 'text' : isInt ? 'numeric' : 'decimal'; inp.autocomplete = 'off'
        /* CHK1210-A2-2: the arrow keys step it, as a number field's did */
        inp.addEventListener('keydown', (e: KeyboardEvent) => { if(e.key !== 'ArrowUp' && e.key !== 'ArrowDown') return; e.preventDefault(); const cur = read();
          const v = Math.min(f.max, Math.max(f.min, (Number.isFinite(cur) ? cur : Number(store_[f.key]) || 0) + (e.key === 'ArrowUp' ? 1 : -1) * (isInt ? 1 : +f.step || 1)));
          if(okv(v)) { inp.value = grouped(v); store_[f.key] = v; live(recomputes) } }) }
      else { inp.min = f.min; inp.max = f.max; inp.step = isInt ? 1 : f.step }
      if(def.flow) inp.title = `${f.minExclusive ? 'Above' : 'From'} ${f.min}${f.max < 1e12 ? ` to ${f.max}` : ''}`;              // the range (audit I16), Flow only: the fixture's dialogs stay 1:1
      const okv = v => Number.isFinite(v) && (!isInt || Number.isInteger(v)) && (f.minExclusive ? v > f.min : v >= f.min) && v <= f.max;
      inp.oninput = () => { const v = read(); inp.classList.toggle('bad', !okv(v)); if(okv(v)) { store_[f.key] = v; live(recomputes) } };
      /* audit U25: a value kept inside the allowed range says so under the field (the rule shown where it acts) */
      const note = (t: string) => { const r = inp.closest('.idlg-row'); if(!r) return; let n = r.querySelector('.idlg-clamp'); if(!t) { n?.remove(); return }
        if(!n) { n = document.createElement('small'); n.className = 'idlg-clamp'; n.setAttribute('role', 'status'); r.appendChild(n) } n.textContent = t };
      inp.addEventListener('input', () => note(''));
      /* ERRORS M1412: what the field says when it does not take the number as typed (data/fieldNote.ts); an empty field keeps
         the value it had, on every indicator (a price indicator's went back to the default without a word) */
      inp.onchange = () => {
        const r = txt ? readNumText(inp.value) : null, t0 = read(), show = (x: number) => txt ? grouped(x) : String(x);
        const why = inp.value.trim() === '' && !inp.validity?.badInput ? 'the field was empty' : txt ? r!.note.replace(/: the value is kept\.$/, '') : 'that is not a number';
        const got = readField(Number.isFinite(t0) ? t0 : null, Number(store_[f.key]), { min:f.min, max:f.max, minExclusive:f.minExclusive, whole:isInt }, show, why);
        inp.value = txt ? grouped(got.value) : got.value; inp.classList.remove('bad');
        if(got.value !== store_[f.key]) { store_[f.key] = got.value; live(recomputes) }
        note(got.note || r?.note || '');
      };
      return inp;
    };
    /* the colour box (app/colorPicker.ts ColorBoxHost): one open at a time, placed inside the window, focus back on its
       button when it closes */
    const cbox = new ColorBoxHost(dlg), closeCpop = () => cbox.close();
    /* every colour on the chart, the indicators' and the compare lines' (checker S-6 and its re-checks: one list for both boxes) */
    const usedColors = () => [...(ctx.indicatorColors?.() || []), ...(ctx.assetColors?.() || [])];
    const palSwatch = (pal: string[]) => `linear-gradient(90deg, ${pal.join(', ')})`;
    function colorBtn(get, set, label, lines?: { s: any; style: boolean; width?: boolean; shown?: (c: string) => string }, after: () => void = () => refresh(inst), palette?: string[]) {
      const b = document.createElement('button'), tint = () => b.style.setProperty('--c', lines?.shown ? lines.shown(get()) : get()); b.type = 'button'; b.className = 'idlg-cbtn'; b.title = label; b.setAttribute('aria-label', label + (palette ? ' line' : ' colour'));
      if(palette) b.style.setProperty('--c', palSwatch(palette)); else tint();
      b.onclick = (e: any) => {
        e.preventDefault(); e.stopPropagation();
        const used = usedColors();
        const s = lines?.s;
        /* checker S-2/C-2: an output coloured by its indicator (a palette: EDGE KAMA's line) offers no colour of its own,
           only its line options; the opacity applies to the palette (refreshMulti, tint) */
        cbox.toggle(b, { label, used, ...(palette ? {} : { color:get, setColor:c => { set(c); tint() } }),
          ...(s ? { opacity:{ get:() => opacityOf(s), set:v => { s.opacity = v; if(lines!.shown) tint() } }, ...(lines!.width === false ? {} : { width:{ get:() => s.width || 2, set:v => { s.width = v } } }) } : {}),
          ...(s && lines!.style ? { lineStyle:{ get:() => lineStyleOf(s), set:v => { s.lineStyle = v } } } : {}),
          onChange:() => after() });
      };
      return b;
    }
    const sel = (options, value, onChange, fmt: (v: any) => string = String) => { const s = document.createElement('select'); s.className = 'idlg-in sm'; options.forEach(o => s.add(new Option(fmt(o), String(o), false, String(value) === String(o)))); s.onchange = () => onChange(s.value); return s };
    const checkbox = (on, onChange, label) => { const c = document.createElement('input'); c.type = 'checkbox'; c.className = 'idlg-cb'; c.checked = on; c.setAttribute('aria-label', label); c.onchange = () => onChange(c.checked); return c };
    /* UD185 (the user 2026-12-10: "Back to default classification taruh saja di sebelah tulisan Institutional brokers, ada
       pills bisa di toggle?"; "B"; "Opsi 2 bangun di branch"): a broker list whose default is a classification (FL34's
       institutional and retail lists, FL56's, FL57's) has a Default switch beside its name, the switch of Auto-pick. On:
       the list is the classification (its token). Off: the user's own list, kept in `<key>_own` while the switch is on, so
       switching back gives it again; with no own list yet, switching off opens the list to tick one. Ticking a broker while
       on makes the ticked list the user's own (the switch turns off). */
    const classDefault = (f: any) => f.kind === 'brokers' && typeof f.def === 'string' && f.def.startsWith('class:');
    const ownKey = (f: any) => f.key + '_own';
    function classListRow(f, store_, recomputes) {
      const w = document.createElement('div'); w.className = 'idlg-row idlg-clsrow'; w.dataset.key = f.key;
      const lab = document.createElement('span'); lab.className = 'idlg-clslab'; lab.textContent = f.label; if(f.hint) lab.title = f.hint;
      const sw = document.createElement('button'); sw.type = 'button'; sw.className = 'ldb-sw idlg-clssw'; sw.setAttribute('role', 'switch');
      sw.innerHTML = '<span class="ldb-sw-t" aria-hidden="true"><i></i></span>Default';
      const isDefault = () => typeof store_[f.key] === 'string' && store_[f.key].startsWith('class:');
      const own = () => Array.isArray(store_[ownKey(f)]) && store_[ownKey(f)].length ? store_[ownKey(f)] : null;
      const paintSw = () => { const on = isDefault();
        sw.setAttribute('aria-checked', String(on)); sw.setAttribute('aria-label', `${f.label}: default classification`);
        sw.title = on ? (own() ? 'On: the default classification. Switch off for your own list' : 'On: the default classification. Switch off to choose your own brokers')
          : 'Off: your own list. Switch on for the default classification (your list is kept)' };
      sw.onclick = e => {
        /* no own list yet: switching off opens the list to tick one (the classification ticked as a start) */
        if(isDefault() && !own()) { e.stopPropagation(); (w.querySelector('.fl-btn') as HTMLElement | null)?.click(); return }
        if(isDefault()) store_[f.key] = own()!.slice(); else { store_[ownKey(f)] = [...store_[f.key]]; store_[f.key] = f.def }
        live(recomputes); paint();
        (body.querySelector(`.idlg-clsrow[data-key="${f.key}"] .idlg-clssw`) as HTMLElement | null)?.focus();   // CHK1210-A2-6: the keyboard stays on it
      };
      lab.appendChild(sw); paintSw();
      w.append(lab, brokersPicker(f, store_, recomputes, () => { if(Array.isArray(store_[f.key])) store_[ownKey(f)] = store_[f.key].slice(); paintSw() }));
      return w;
    }
    /* the broker codes' button and its list (floating over the dialog: float) */
    function brokersPicker(f, store_, recomputes, picked?: () => void) {
      const host = document.createElement('div'); host.className = 'fl idlg-fl';
      const state = new Set<string>(f.resolve(store_[f.key], store_));
      makeFilter(host, { title:'Broker', searchable:true, placeholder:'Search broker code…', grid:true, mono:true, max:f.max, float:true,
        getOptions:() => allBrokers().map(b => ({ id:b, label:b })), state,
        summary:s => {
          /* a default given as a rule (a classification, the largest net buyers) is named as such (audit I8) */
          const tok = typeof store_[f.key] === 'string' && f.tokenLabel ? f.tokenLabel(store_[f.key]) : '';
          /* UD185: beside a Default switch the classification is said by the switch: the count is enough (it fits the row) */
          if(tok && picked) return s.size ? `${s.size} brokers` : 'Not loaded';
          if(picked) return s.size === 0 ? 'None' : s.size <= 3 ? [...s].sort().join(', ') : `${s.size} brokers`;
          if(tok) return s.size ? `${tok} (${s.size})` : `${tok} (not loaded)`;
          /* option B7 (user 2026-12-07): the codes picked, the first three and how many more ("YU, HP, NI +2") */
          const c = [...s].sort();
          return c.length === 0 ? 'None' : c.length <= 3 ? c.join(', ') : `${c.slice(0, 3).join(', ')} +${c.length - 3}`;
        },
        /* EXEC-TERMINAL-INV-UI: a growing list (FL23, FL52) keeps its kinds: a broker taken off is dismissed, a new one is
           the user's, the others stay saved or added (data/invPick.ts setBrokers) */
        onChange:() => { if(f.grow) Object.assign(store_, growParams(setBrokers(growOf(store_, SYMBOL), [...state], f.grow.cap), f.grow.token, SYMBOL));
          else store_[f.key] = [...state].sort(); picked?.(); live(recomputes) } });
      return host;
    }
    /* EXEC-FL-UPDATE F3 (box A, UD267 = A): a typed list (the registry's `typed`: a Selected scope's list, FL23's and FL52's
       lines, FL57's chosen brokers) gives each broker its own investor type, or names a group. A growing list (FL23, FL52)
       keeps its kinds (saved, added, dismissed: data/invPick.ts setBrokers): a broker the rule added and left at the type
       its Investor type row means stays the rule's (its code), one the user changed or picked is the user's (typed). */
    function typedHost(f, store_, recomputes) {
      const inv = () => store_[f.invKey], drawn = f.grow ? f.resolve(store_[f.key], store_) : store_[f.key];
      const legacy = new Set<string>(Array.isArray(drawn) ? drawn.filter((x: string) => !isTyped([x])) : []);
      return typedPicker({ value:drawn, investors:inv(), brokers:allBrokers, nameOf:c => brokerNames[c]?.name || '', classOf:c => brokerNames[c]?.cls, max:f.max, label:f.label,
        onChange:list => {
          if(f.grow) {
            const t = typeOfInvestors(inv()), back = list.map(x => { const e = parseEntry(x); return e?.code !== undefined && legacy.has(e.code) && e.type === t ? e.code : x });
            Object.assign(store_, growParams(setBrokers(growOf(store_, SYMBOL), back, f.grow.cap), f.grow.token, SYMBOL));
          } else store_[f.key] = list;
          live(recomputes);
        } });
    }
    /* Option B7 (user 2026-12-07: "All / Selected lalu daftar"): a broker scope and its broker list are one row, named as the
       list ("Brokers"), the scope a segmented choice of its own values (All, Top N, Selected: the registry's options, so
       what the indicator computes and the saved inputs stay as they were); with Selected, the button of the codes under it.
       A scope is the select `<prefix>scope` whose options hold 'selected' beside a list `<prefix>brokers` (FL46's numerator
       and denominator each have theirs). Top N and Rank by stay rows of their own (shown for Top N). */
    const SCOPE_WORD: Record<string, string> = { all:'All', topn:'Top N', selected:'Selected' };
    const SCOPE_ORDER = ['all', 'topn', 'selected'];
    function brokersOfScope(f) {
      if(!def.flow || f.kind !== 'select' || !/(^|_)scope$/.test(f.key) || !f.options.includes('selected')) return null;
      return def.inputs.find(x => x.kind === 'brokers' && x.key === f.key.replace(/scope$/, 'brokers')) || null;
    }
    const scoped = new Set(def.inputs.filter(x => x.kind === 'select' && brokersOfScope(x)).map(x => brokersOfScope(x).key));
    /* the dialog's segmented choice (option A7, .seg-pill.idlg-seg): a click or the arrow keys pick; the arrows step from
       the button that holds the focus (else the one pressed), and the focus goes with the pick */
    function segPill(key: string, opts: { v: string; text: string; title?: string }[], cur: string, pick: (v: string) => void) {
      const seg = document.createElement('div'); seg.className = 'seg-pill idlg-seg'; seg.setAttribute('role', 'group'); seg.dataset.key = key;
      seg.innerHTML = opts.map(o => { const on = o.v === cur;
        return `<button type="button" data-v="${esc(o.v)}" data-text="${esc(o.text)}"${o.title ? ` title="${esc(o.title)}"` : ''} aria-pressed="${on}"${on ? ' class="active"' : ''}>${esc(o.text)}</button>` }).join('');
      seg.onclick = (e: any) => { const b = e.target.closest('button'); if(b) pick(b.dataset.v) };
      seg.onkeydown = (e: any) => { if(e.key !== 'ArrowLeft' && e.key !== 'ArrowRight') return; e.preventDefault();
        const bs = [...seg.querySelectorAll('button')] as HTMLElement[], at = bs.indexOf(document.activeElement as HTMLElement);
        const i = at >= 0 ? at : bs.findIndex(b => b.getAttribute('aria-pressed') === 'true'), j = Math.min(bs.length - 1, Math.max(0, i + (e.key === 'ArrowRight' ? 1 : -1)));
        if(j !== i || at < 0) pick(bs[j].dataset.v!) };
      return seg;
    }
    /* the pressed button of a segmented choice set in place (nothing redrawn, the focus where it was); none for '' */
    const pressSeg = (seg: Element, v: string) => seg.querySelectorAll('button').forEach((b: any) => { const on = b.dataset.v === v; b.classList.toggle('active', on); b.setAttribute('aria-pressed', String(on)) });
    function scopeField(f, bf, store_, recomputes) {
      const wrap = document.createElement('div'); wrap.className = 'idlg-row idlg-brk';
      const lab = document.createElement('span'); lab.id = `idlg-lab-${f.key}`; lab.textContent = bf.label; if(f.hint || bf.hint) lab.title = [f.hint, bf.hint].filter(Boolean).join(' ');
      const opts = [...SCOPE_ORDER.filter(o => f.options.includes(o)), ...f.options.filter(o => !SCOPE_ORDER.includes(o))], cur = String(store_[f.key]);
      const pick = (v: string) => { if(v === String(store_[f.key])) return; store_[f.key] = v; live(recomputes); paint();
        (body.querySelector(`.idlg-seg[data-key="${f.key}"] button[data-v="${v}"]`) as HTMLElement | null)?.focus() };
      const seg = segPill(f.key, opts.map(o => ({ v:String(o), text:SCOPE_WORD[o] ?? f.labels?.[o] ?? String(o), title:f.labels?.[o] ?? String(o) })), cur, pick);
      seg.setAttribute('aria-labelledby', lab.id);
      wrap.append(lab, seg);
      if(cur === 'selected' && (!bf.when || bf.when(store_))) { const host = bf.typed ? typedHost(bf, store_, recomputes) : brokersPicker(bf, store_, recomputes); host.classList.add('idlg-brk-list'); wrap.appendChild(host) }
      return wrap;
    }
    /* EXEC-CHART-PATTERNS T-R2 (mockup v2): a choice of a few words as the segmented pill in its row (registry `control`
       "segment": I68's Status); a pick changes the pill in place, the focus stays on it */
    function segField(f, store_, recomputes) {
      const wrap = document.createElement('div'); wrap.className = 'idlg-row idlg-segrow';
      const lab = document.createElement('span'); lab.id = `idlg-lab-${f.key}`; lab.textContent = f.label; if(f.hint) lab.title = f.hint;
      const seg = segPill(f.key, f.options.map(o => ({ v:String(o), text:f.labels?.[o] ?? String(o) })), String(store_[f.key]), v => {
        const b = seg.querySelector(`button[data-v="${CSS.escape(v)}"]`) as HTMLElement | null;
        if(v !== String(store_[f.key])) { const at = shownFields(); store_[f.key] = typeof f.options[0] === 'number' ? +v : v; pressSeg(seg, v); live(recomputes);
          if(recomputes && shownFields() !== at) { paint(); (body.querySelector(`.idlg-seg[data-key="${f.key}"] button[data-v="${CSS.escape(v)}"]`) as HTMLElement | null)?.focus(); return } }      // the fields this choice shows, as a switch does (D25)
        b?.focus() });
      seg.setAttribute('aria-labelledby', lab.id);
      wrap.append(lab, seg);
      return wrap;
    }
    /* EXEC-CHART-PATTERNS T-R1 (CP73 A; mockup v2 verification/pattern_scan/mockup_i68_settings_v2.html): a grouped list of
       ticks (registry type "types", data/typeChoice.ts): its head with the count ticked and the quick choice (All, one per
       column, None) on the dialog's pill, the columns' words, then each group with its own box (mixed while some of it is
       ticked) and its count, its types in the columns. A tick changes the value (the unticked types) and redraws the counts,
       the group boxes and the pressed quick choice in place: the list keeps its scroll and the focus its box. Drawn after the
       dialog's rows (paint), as the mockup places it. */
    function typesField(f, store_, recomputes) {
      const q = f.reg, total = typesOf(q).length, id = `idlg-lab-${f.key}`;
      const wrap = document.createElement('div'); wrap.className = 'idlg-types'; wrap.dataset.key = f.key;
      const head = document.createElement('div'); head.className = 'idlg-types-head';
      const lab = document.createElement('span'); lab.id = id; lab.className = 'idlg-types-lab'; lab.textContent = f.label;
      const n = document.createElement('b'); n.className = 'idlg-types-n'; lab.append(' ', n);
      const quick = segPill(f.key + '-quick', quickChoices(q).map(c => ({ v:c.id, text:c.label })), quickOf(q, store_[f.key]), v => {
        if(quickOf(q, store_[f.key]) !== v) set(quickValue(q, v)); (quick.querySelector(`button[data-v="${v}"]`) as HTMLElement | null)?.focus() });
      quick.classList.add('idlg-types-quick'); quick.setAttribute('aria-label', `${f.label}: quick choice`);
      head.append(lab, quick);
      const cols = document.createElement('div'); cols.className = 'idlg-types-cols'; cols.setAttribute('aria-hidden', 'true');
      cols.innerHTML = (q.cols || []).map(c => `<span><i class="idlg-types-ar ${c.dir === 'down' ? 'down' : 'up'}">${c.dir === 'down' ? '▼' : '▲'}</i> ${esc(c.label)}</span>`).join('');
      wrap.append(head, cols);
      const groups = (q.groups || []).map((g, k) => {
        const box = document.createElement('div'); box.className = 'idlg-types-fam'; box.setAttribute('role', 'group'); box.setAttribute('aria-labelledby', `${id}-g${k}`);
        const hd = document.createElement('label'); hd.className = 'idlg-types-famhd';
        const cb = document.createElement('input'); cb.type = 'checkbox'; cb.className = 'idlg-cb'; cb.dataset.group = String(k);
        const name = document.createElement('span'); name.id = `${id}-g${k}`; name.textContent = g.label;
        const cnt = document.createElement('small');
        hd.append(cb, name, cnt);
        const grid = document.createElement('div'); grid.className = 'idlg-types-grid';
        const types = g.rows.flat().filter((t): t is string => typeof t === 'string');
        /* a box is named with its column too (the columns' words are drawn once, hidden from a screen reader): "Ascending
           Triangle, Bearish" */
        for(const row of g.rows) (q.cols || []).forEach((col, c) => {
          const t = row[c], it = document.createElement('label'); it.className = 'idlg-types-it';
          if(typeof t === 'string') { const x = document.createElement('input'); x.type = 'checkbox'; x.className = 'idlg-cb'; x.dataset.t = t; const w = document.createElement('span'); w.textContent = q.names?.[t] ?? t;
            x.setAttribute('aria-label', `${w.textContent}, ${col.label}`); it.append(x, w) }
          grid.appendChild(it);
        });
        cb.onchange = () => set(setTypes(q, store_[f.key], types, cb.checked));
        box.append(hd, grid); wrap.appendChild(box);
        return { g, cb, cnt, types };
      });
      wrap.addEventListener('change', (e: any) => { const t = e.target?.dataset?.t; if(t) set(setTypes(q, store_[f.key], [t], e.target.checked)) });
      const sync = () => {
        const hidden = hiddenSet(q, store_[f.key]);
        n.textContent = `${shownCount(q, store_[f.key])} of ${total}`;
        wrap.querySelectorAll('input[data-t]').forEach((x: any) => { x.checked = !hidden.has(x.dataset.t) });
        for(const x of groups) { const st = groupState(x.g, hidden); x.cb.checked = st === 'all'; x.cb.indeterminate = st === 'some';
          x.cnt.textContent = `${x.types.filter(t => !hidden.has(t)).length} of ${x.types.length}` }
        pressSeg(quick, quickOf(q, store_[f.key]));
      };
      function set(v: string[]) { store_[f.key] = v; sync(); live(recomputes) }
      sync();
      return wrap;
    }
    function field(f, store_, recomputes) {
      if(f.kind === 'types') return typesField(f, store_, recomputes);
      if(f.kind === 'fixed') { const s = document.createElement('span'); s.className = 'idlg-fixed'; s.textContent = f.text; return row(f.label, s, f.hint) }
      if(f.kind === 'bool') {
        const t = document.createElement('span'); t.className = 'toggle t02';
        t.innerHTML = `<input type="checkbox" role="switch" ${store_[f.key] ? 'checked' : ''}><span class="track"></span><span class="thumb"></span>`;
        t.querySelector('input').onchange = (e: any) => { const at = shownFields(); store_[f.key] = e.target.checked; live(recomputes);
          if(recomputes && shownFields() !== at) { paint(); (body.querySelector(`input[data-key="${f.key}"]`) as any)?.focus({ focusVisible:false }) } };   // D25: the fields this switch shows
        t.querySelector('input').dataset.key = f.key;
        return row(f.labelOf ? f.labelOf(store_) : f.label, t, f.hint);   // EXEC-FL-SD-REF: a label that follows another field's choice
      }
      if(f.kind === 'select' && brokersOfScope(f)) return scopeField(f, brokersOfScope(f), store_, recomputes);
      if(f.kind === 'select' && f.segment) return segField(f, store_, recomputes);
      if(f.kind === 'select') {
        const s = document.createElement('select'); s.className = 'idlg-in';
        f.options.forEach(o => s.add(new Option(f.labels ? f.labels[o] ?? String(o) : String(o), String(o), false, String(store_[f.key]) === String(o))));
        s.onchange = () => {
          store_[f.key] = typeof f.options[0] === 'number' ? +s.value : s.value; live(recomputes);
          if(recomputes && def.inputs.some(x => x.when)) { paint(); (body.querySelector(`select[data-key="${f.key}"]`) as any)?.focus() }   // fields shown by this choice
        };
        if(def.flow) s.dataset.key = f.key;
        return row(f.label, s, f.hint);
      }
      if(f.kind === 'multi') {
        const host = document.createElement('div'); host.className = 'fl idlg-fl';
        const all = f.all(), state = new Set(store_[f.key] === null ? all : store_[f.key]);
        makeFilter(host, { title:f.title, searchable:f.searchable, placeholder:'Search…', grid:f.grid, mono:f.mono, max:f.max, getOptions:f.options, state, float:true,
          summary:s => s.size === all.length ? `All (${all.length})` : s.size === 0 ? 'None' : s.size <= 2 ? [...s].sort().join(', ') : `${s.size} selected`,
          onChange:() => { store_[f.key] = state.size === all.length && f.def === null ? null : [...state]; live(recomputes) } });
        return row(f.label, host);
      }
      /* EXEC-TERMINAL-FLOW-IND: broker codes (a default may be a token: a classification, the three largest net buyers) */
      if(f.kind === 'brokers' && def.flow && classDefault(f)) return classListRow(f, store_, recomputes);
      if(f.kind === 'brokers' && f.typed) { const w = document.createElement('div'); w.className = 'idlg-row idlg-brk'; const lab = document.createElement('span'); lab.textContent = f.label; if(f.hint) lab.title = f.hint;
        const host = typedHost(f, store_, recomputes); host.classList.add('idlg-brk-list'); w.append(lab, host); return w }
      if(f.kind === 'brokers') return row(f.label, brokersPicker(f, store_, recomputes), f.hint);
      /* a date: empty = the first visible candle; "On chart" picks it with the range tool. RF35: the dialog steps aside and
         comes back by the picker's own rule (ui/aside.ts), as every surface over the chart does; the focus goes to the date
         field after a pick, back to "On chart" after Esc or Cancel (the picker's) */
      if(f.kind === 'date') {
        const box = document.createElement('span'); box.className = 'idlg-ctl';
        const inp: any = document.createElement('input'); inp.type = 'date'; inp.className = 'idlg-in'; inp.value = store_[f.key] === 'view' ? '' : String(store_[f.key]).slice(0, 10);
        inp.title = 'Empty: the first visible candle'; inp.setAttribute('aria-label', f.label);
        inp.onchange = () => { store_[f.key] = inp.value || 'view'; live(recomputes) };
        const pick = document.createElement('button'); pick.type = 'button'; pick.className = 'idlg-btn'; pick.textContent = 'On chart';
        pick.onclick = () => ctx.selectRangeOnChart(from => { store_[f.key] = from; live(recomputes); paint(); (body.querySelector(`input[aria-label="${f.label}"]`) as any)?.focus() });
        box.append(inp, pick);
        return row(f.label, box, f.hint);
      }
      /* UD185 (the user 2026-12-10, "Opsi 2"): every list a reset button served has its own Default switch, so no button */
      if(f.kind === 'button' && def.flow && f.reset?.length && f.reset.every(k => def.inputs.some(x => x.key === k && classDefault(x)))) return null;
      if(f.kind === 'button') {
        const b = document.createElement('button'); b.type = 'button'; b.className = 'idlg-btn'; b.textContent = f.label;
        b.onclick = () => { const d = defaults(def.inputs); f.reset.forEach(k => { store_[k] = d[k] }); live(recomputes); paint() };
        const w = document.createElement('div'); w.className = 'idlg-row compact'; w.appendChild(b); return w;
      }
      if(f.kind === 'int' || f.kind === 'num') return row(f.label, numInput(f, store_, recomputes, f.kind === 'int'), f.hint);
      // UD32: the same colour box as the registry indicators (their width and line style stay fields of their own)
      return row(f.label, colorBtn(() => store_[f.key], c => { store_[f.key] = c }, f.label, undefined, () => live(false)));
    }
    /* the fields shown with the values now (a field's `when`) */
    const shownFields = () => def.inputs.filter(x => !x.when || x.when(inst.params)).map(x => x.key).join();
    /* Style tab of a registry indicator: one row per plotted output, then fill / guides / opacity / offset */
    function styleMulti() {
      const st = inst.style, r = def.reg;
      inst.parts.forEach(pt => {
        if(pt.o.hidden || pt.o.role === 'internal_state_not_plot') return;   // CHK1210-A2-5: an output the settings do not draw now has no row
        const s = st.out[pt.o.k], line = document.createElement('div'); line.className = 'idlg-row compact';
        /* UD31: opacity, thickness and line style in the colour box for an indicator drawn on the price chart (a line, a
           two-colour line, dots; line style where it is a line) */
        const lo = lineOptions(r.zone, pt.kind), lines = lo ? { s, style:lo.style } : undefined;
        const left = document.createElement('span'); left.className = 'idlg-lab';
        left.append(checkbox(s.on, v => { s.on = v; refresh(inst) }, 'Show ' + pt.o.label), document.createTextNode(pt.o.label));
        const right = document.createElement('span'); right.className = 'idlg-ctl';
        /* EXEC-ALPHA-INDICATORS: a bar coloured by a two-colour palette names its colours from the registry (`paletteLabels`) */
        /* CHK1210-A4-3: a bar in its line's colour without the contrast has one colour (its second one would change nothing) */
        /* UD664: a bar of one sign has one colour, a fixed palette none of its own (a second box would change nothing) */
        const pair = pt.o.oneInk || pt.o.twoTone || pt.o.paletteFixed && !pt.o.paletteLabels ? null : pt.kind === 'hist' ? (Array.isArray(pt.o.paletteLabels) && pt.o.paletteLabels.length === 2 ? pt.o.paletteLabels : pt.o.lineInk ? null : /rising/.test(pt.o.rule) ? ['Rising', 'Falling'] : /optional_state/.test(pt.o.rule) ? null : ['Positive', 'Negative']) : pt.kind === 'seg' || pt.kind === 'dots' ? ['Up trend', 'Down trend'] : pt.kind === 'bubble' ? pt.o.paletteLabels ?? ['Net buy', 'Net sell'] : pt.o.bandFade ? ['Positive', 'Negative'] : null;   // CHK1210-A3-6: a bubble's two colours; A2-8: a band-faded line's
        /* EXEC-DQ-COLORS (user 2026-11-12: "opsi di setting untuk ganti tiap warnanya"): one colour per quadrant (FL49) */
        if(pt.o.quad) { if(!s.quad) s.quad = pt.o.quad.slice(0, 4);
          ([[0, 'Both accumulate'], [2, 'Foreign absorbs'], [1, 'Domestic absorbs'], [3, 'Both leave']] as [number, string][])
            .forEach(([k, t]) => right.append(colorBtn(() => s.quad[k], c => { s.quad = s.quad.map((x: string, j: number) => j === k ? c : x) }, t))) }
        /* UD188: the contrast's two colours (grey below the line, orange above), whatever the series' own colours */
        /* EXEC-FL-SD-REF: a Standard deviation band names them "Inside the band" and "Outside the band" (data/refLine.ts) */
        else if(pt.o.contrast) { const [lo, hi] = Array.isArray(pt.o.paletteLabels) && pt.o.paletteLabels.length === 2 ? pt.o.paletteLabels : ['Below the line', 'Above the line'];
          right.append(colorBtn(() => s.cBelow || pt.o.palette[0], c => { s.cBelow = c }, lo, lines), colorBtn(() => s.cAbove || pt.o.palette[1], c => { s.cAbove = c }, hi, lines)) }
        /* ERRORS M1405 (C1-F5): a palette of three or more named colours (Unexplained Move: Inside, Above, Below) has one button
           each; "Positive" and "Negative" changed the first two and the third could not be changed */
        else if(pt.kind === 'hist' && Array.isArray(pt.o.paletteLabels) && pt.o.paletteLabels.length > 2 && !pt.o.paletteFixed)
          pt.o.paletteLabels.forEach((t: string, k: number) => right.append(colorBtn(() => palInk(s, pt.o, k), c => { s.pal = pt.o.palette.map((_: string, j: number) => j === k ? c : palInk(s, pt.o, j)) }, t, lines)));
        else if(pair) right.append(colorBtn(() => s.color, c => { s.color = c }, pair[0], lines), colorBtn(() => s.color2, c => { s.color2 = c }, pair[1], lines));
        else if(/optional_state/.test(pt.o.rule)) {
          const lab = document.createElement('label'); lab.className = 'idlg-mini';
          lab.append(checkbox(!!s.states, v => { s.states = v; refresh(inst) }, 'State colours'), document.createTextNode('State colours'));
          right.append(lab, colorBtn(() => s.color, c => { s.color = c }, 'Bars'));
        } else if(pt.o.twoTone) right.append(colorBtn(() => palInk(s, pt.o, 1), c => { s.color = c }, pt.o.label, lines));
        else if(Array.isArray(pt.o.palette) && pt.o.paletteFrom) {
          /* checker S-2/C-2: a line coloured per bar by its indicator (registry palette: EDGE KAMA, EDGE Extract's BDO)
             has no colour of its own: on the price chart its box holds the line options, on a panel only the palette shows */
          if(lines) right.append(colorBtn(() => s.color, () => {}, pt.o.label, lines, undefined, pt.o.palette));
          else { const sw = document.createElement('span'); sw.className = 'idlg-cbtn is-pal'; sw.setAttribute('role', 'img'); sw.style.setProperty('--c', palSwatch(pt.o.palette));
            sw.title = sw.ariaLabel = `${pt.o.label}: coloured by the indicator`; right.append(sw) }
        } else right.append(colorBtn(() => s.color, c => { s.color = c }, pt.o.label, lines));
        if(pt.kind !== 'hist' && pt.kind !== 'bubble' && pt.kind !== 'marker' && !lines) right.append(sel([1, 2, 3, 4], s.width, v => { s.width = +v; refresh(inst) }, v => v + ' px'));   // in the colour box otherwise
        line.append(left, right); body.appendChild(line);
      });
      const extra = (label, ctl) => { const l = document.createElement('div'); l.className = 'idlg-row compact'; const a = document.createElement('span'); a.className = 'idlg-lab'; a.append(...label); l.append(a, ctl); body.appendChild(l) };
      if(def.fill) extra([checkbox(st.fill.on, v => { st.fill.on = v; refresh(inst) }, 'Background fill'), document.createTextNode('Background fill')],
        /* EXEC-REFINE-23DEC D25 (the user 2026-12-23: "fill warnanya bisa kita ganti-ganti juga, seberapa tebal"): the fill has the
           colour box too, colour and opacity, on every indicator with a fill (the list of five opacities went) */
        colorBtn(() => fillColor(inst), c => { st.fill.color = c }, 'Background fill', { s:st.fill, style:false, width:false,
          /* its swatch shows the light area it is, not the full colour */ shown:c => mix('#ffffff', c, Math.max(.18, opacityOf(st.fill) / 100)) }));
      /* the source's own areas (registry `fills`) keep their colours: a switch only */
      else if(def.fills) extra([checkbox(st.fill.on, v => { st.fill.on = v; refresh(inst) }, 'Fills'), document.createTextNode('Fills')], document.createElement('span'));
      /* D26 (the lab build alone): the band candles of a band indicator */
      BC?.style(inst, {
        row:(label, ctl, bold) => { const s = document.createElement(bold ? 'b' : 'span'); s.className = 'idlg-bandc'; s.textContent = label; extra([s], ctl) },
        color:(get, set, label, after) => colorBtn(get, set, label, undefined, after),
        toggle:(on, set, label) => { const t = document.createElement('label'); t.className = 'toggle t02'; t.innerHTML = '<input type="checkbox" role="switch"><span class="track"></span><span class="thumb"></span>';
          const c = t.querySelector('input')!; c.checked = on; c.setAttribute('aria-label', label); c.onchange = () => set(c.checked); return t },
        int:(get, set, label, min, max) => { const o = { v:get() }; return numInput({ key:'v', label, min, max, def:get() }, new Proxy(o, { set:(t, k, v) => { (t as any)[k] = v; if(k === 'v') set(v); return true } }), false, true) },
      });
      /* a drawing's layers (registry `layers`): one switch each */
      (def.layers || []).forEach(l => extra([checkbox(st.layers?.[l.k] !== false, v => { st.layers = { ...(st.layers || {}), [l.k]:v }; refresh(inst) }, l.label), document.createTextNode(l.label)], document.createElement('span')));
      if(r.guides.length || r.levelsParam) {                            // levelsParam: offered with no default (Flow FL08, FL21, FL37)
        const t = document.createElement('input'); t.type = 'text'; t.className = 'idlg-in'; t.value = st.guides.levels; t.setAttribute('aria-label', 'Reference levels');
        t.oninput = () => { st.guides.levels = t.value; refresh(inst) };
        extra([checkbox(st.guides.on, v => { st.guides.on = v; refresh(inst) }, 'Reference lines'), document.createTextNode('Reference lines')], t);
      }
      extra([document.createTextNode('Opacity')], sel([100, 75, 50, 25], st.opacity, v => { st.opacity = +v; refresh(inst) }, v => v + '%'));
      if(!inst.def.noOffset) extra([document.createTextNode('Offset (bars)')], numInput({ key:'offset', min:-100, max:100, def:0 }, st, false, true));
    }
    function paint() {
      closeCpop();
      back.querySelectorAll('[data-tab]').forEach(b => b.setAttribute('aria-selected', String(b.dataset.tab === tab)));
      body.innerHTML = '';
      /* a list of ticks (T-R1) comes after the rows, as its own section */
      if(tab === 'Inputs') { const later: HTMLElement[] = [];
        /* ERRORS M1412 (B1-F13): settings of outputs that are all off now (the registry's `of`: the smoothing's) say what they act
           on, once, above the first of them */
        const idle = (f: any) => Array.isArray(f.of) && !f.of.some((k: string) => inst.style.out?.[k]?.on); let said = false;
        let group = '';
        def.inputs.forEach(f => { if(!scoped.has(f.key) && (!f.when || f.when(inst.params))) {
          if(f.group && f.group !== group) { group = f.group; const h = document.createElement('h3'); h.className = 'idlg-group'; h.textContent = group; body.appendChild(h) }
          if(!said && idle(f)) { said = true; const ks = new Set(def.inputs.filter(idle).flatMap((x: any) => x.of)), names = def.reg.outs.filter(o => ks.has(o.k)).map(o => o.label), p = document.createElement('p');
            p.className = 'idlg-ofnote'; p.textContent = `The next settings act on ${names.length > 1 ? `${names.slice(0, -1).join(', ')} and ${names.at(-1)}` : names[0]}, off now: switch one on in Style.`; body.appendChild(p) }
          const el = field(f, LIVE_P, true); if(el) (f.kind === 'types' ? later.push(el) : body.appendChild(el)) } });
        later.forEach(el => body.appendChild(el)) }
      else if(def.multi) styleMulti();
      else def.style.forEach(f => body.appendChild(field(f, LIVE_S, false)));
      check();
    }
    const close = keep => {
      if(keep && !check()) { tab = 'Inputs'; paint(); return }   // keep the dialog open until the inputs are valid
      closeCpop();
      if(!keep) { restore(); recompute(inst) }
      else {
        save();
        /* EXEC-TERMINAL-UNDO (user 2026-10-29: "saya tweak parameternya ... fungsi control set adalah meng-undo parameter yang
           saya tweak"): Ok with changed inputs or style is one step of the chart's undo timeline (Ctrl/Cmd+Z, redo Ctrl+Y) */
        const after = JSON.stringify({ p:inst.params, s:inst.style });
        if(after !== snap) {
          const hid = inst.hid;
          const set = (json: string) => { const cur = byHid(hid); if(!cur) return; const o = JSON.parse(json); cur.params = o.p; cur.style = o.s; recompute(cur); save() };
          Hist.push({ undo:() => set(snap), redo:() => set(after) });
        }
      }
      back.hidden = true; document.removeEventListener('keydown', onKey, true); openFor = null; closeOpen = null; unfloat();
      /* audit U18: the focus goes back to the gear after Ok too (after the click that closed the dialog has ended) */
      /* the row's buttons are hidden unless the row is hovered or holds the focus: shown for the moment the focus moves in */
      const gear = inst.row.querySelector('[data-act="cfg"]'), had = inst.row.classList.contains('hov');
      inst.row.classList.add('hov'); gear?.focus({ focusVisible:false } as any); if(!had) inst.row.classList.remove('hov');
    };
    const onKey = (e: any) => {
      if(back.hidden || isAside(back)) return;                           // closed, or stepped aside for a pick on the chart (RF35): its keys are the chart's
      if(e.key === 'Escape' && cbox.open) { e.stopPropagation(); e.preventDefault(); cbox.escape(); return }
      if(document.querySelector('.cs-pop:not([hidden]), .idlg .fl-pop:not([hidden]), .idlg .btp-pop')) return;      // a dropdown list is open (box A's too, EXEC-FL-UPDATE): it handles Esc itself
      if(e.key === 'Escape') { e.stopPropagation(); e.preventDefault(); close(false) }
      else if(e.key === 'Enter' && e.target.tagName === 'INPUT' && (e.target.type === 'number' || (e.target.type === 'text' && e.target.classList.contains('idlg-in')))) { e.preventDefault(); e.target.blur(); close(true) }   // CHK1210-A2-2: a Flow field is a text field
      else if(e.key === 'Tab') {
        const f = [...back.querySelectorAll('button,input,select')].filter(x => !x.disabled && x.offsetParent), a = document.activeElement;
        if(e.shiftKey && a === f[0]) { e.preventDefault(); f.at(-1).focus() } else if(!e.shiftKey && a === f.at(-1)) { e.preventDefault(); f[0].focus() }
      }
    };
    back.onclick = (e: any) => {
      const t = e.target.closest('[data-tab]'), a = e.target.closest('[data-act]');
      /* user 2026-11-08 (TradingView: "langsung klik di luar box setting tersebut, maka itu sudah langsung apply"; "(4) OK"):
         a click outside the dialog applies, as Ok (floatDialog's `outside` above, RF26); Cancel, × and Esc discard; invalid
         inputs keep it open with their message */
      if(t) { tab = t.dataset.tab; paint() }
      else if(e.target.closest('.idlg-x')) close(false);
      else if(a && a.dataset.act === 'ok') close(true);
      else if(a && a.dataset.act === 'cancel') close(false);
      else if(a && a.dataset.act === 'preset') { const m = askPreset(inst); errBox.textContent = m; errBox.hidden = !m }
      else if(a && a.dataset.act === 'reset') {
        inst.params = defaults(def.inputs);
        /* CP85: the patterns hidden on the chart are no field of this window: Reset keeps them (the list's Show all brings
           them back) */
        const kept = inst.style.cpHidden;
        inst.style = def.multi ? regStyle(def, inst.base) : { ...defaults(def.style), ...(def.style.some(f => f.key === 'color' && f.def !== undefined) ? {} : { color:PALETTE[0] }) };
        if(kept) inst.style.cpHidden = kept;
        recompute(inst, paintMeaning); paint();
      }
    };
    document.addEventListener('keydown', onKey, true);
    openFor = inst; closeOpen = close; back.hidden = false; paint(); paintMeaning();
    /* EXEC-FL-UPDATE: box A's first broker choice is a first field too (the scope's pill above it stays in view) */
    ([...body.querySelectorAll('input:not([type=checkbox]),select,.fl-btn,.btp-seg button.on,.btp-add')].find((x: any) => x.offsetParent) as any || back.querySelector('.idlg-btn.pri')).focus();
    phoneHooks.settings?.({ host:back, row:inst.row, moves:inst.moveBox, alert:Ind.addAlert && alertable(inst) ? () => Ind.addAlert?.(`${list.indexOf(inst)}:`) : null });
  }

  /* ---- wiring ---- */
  displayHooks.push(() => list.forEach(refresh));
  tipHooks.push(i => list.forEach(inst => paintRow(inst, i)));
  Ind.countOf = id => list.filter(i => i.def.id === id).length;
  Ind.count = () => list.length;
  /* undo / redo: an indicator comes back with the same inputs, style and visibility */
  /* every step names its indicator by a history id that a revived indicator keeps (front-end audit I3: a step holding the
     object lost it after remove + undo, and a redo then added a second copy) */
  const snapOf = inst => JSON.parse(JSON.stringify({ def:inst.def.id, params:inst.params, style:inst.style, on:inst.on, base:inst.base, hid:inst.hid, at:list.indexOf(inst), ...(inst.fold ? { fold:true } : {}), ...(inst.pid ? { pid:inst.pid } : {}), ...(inst.iid ? { iid:inst.iid } : {}) }));
  /* QA round 3 (agent 4 L4): an indicator brought back by Undo returns to its place: in the list, its legend row, its pane */
  const placeAt = (inst, at) => {
    const i = list.indexOf(inst); if(typeof at !== 'number' || at < 0 || at >= i) return;
    list.splice(i, 1); list.splice(at, 0, inst);
    const next = list.slice(at + 1).find(o => o.row && o.row.parentElement === inst.row.parentElement); if(next) next.row.before(inst.row);
    if(inst.def.pane === 'sub') {
      const pn = paneOfInst(inst), after = list.slice(at + 1).map(o => o.def.pane === 'sub' ? paneOfInst(o) : null).find(Boolean);
      if(pn && after) { try { pn.moveTo(after.paneIndex()) } catch(e) { /* the pane stays last */ } layoutPanes() }
    }
  };
  const revive = snap => {
    if(byHid(snap.hid)) return byHid(snap.hid);                       // already there: never a second copy
    const inst = add(snap.def, JSON.parse(JSON.stringify(snap))); if(inst) { inst.hid = snap.hid; placeAt(inst, snap.at) }
    save(); Ind.onChange && Ind.onChange(); return inst;
  };
  const drop = hid => { const inst = byHid(hid); if(inst) remove(inst) };
  /* EXEC-PANE-ORDER: a pane changes place with its neighbour above or below (the price pane stays first); the saved list
     (and so a layout) keeps the new order, the pane's drawings go with it (they belong to its series), Undo puts it back */
  const movePane = (hid, dir: number) => {
    const inst = byHid(hid); if(!inst) return false;
    const subs = list.filter(i => i.def.pane === 'sub'), k = subs.indexOf(inst), other = subs[k + dir];
    if(k < 0 || !other) return false;
    const a = paneOfInst(inst), b = paneOfInst(other); if(!a || !b) return false;
    try { a.moveTo(b.paneIndex()) } catch(e) { return false }
    const i = list.indexOf(inst), j = list.indexOf(other); list[i] = other; list[j] = inst;
    const after = dir > 0 ? inst : other, before = dir > 0 ? other : inst;
    if(after.row.parentElement === before.row.parentElement) after.row.after(before.row);   // the rows keep the panes' order for Tab
    save(); layoutPanes(); Ind.onChange && Ind.onChange();
    return true;
  };
  function userMove(inst, dir: number) {
    const hid = inst.hid;
    if(movePane(hid, dir)) Hist.push({ undo:() => movePane(hid, -dir), redo:() => movePane(hid, dir) });
    (inst.moveBox?.querySelector(`[data-dir="${dir}"]:not([disabled])`) as HTMLElement | null)?.focus({ preventScroll:true });
  }
  const dropForget = hid => { const inst = byHid(hid); if(inst?.pid) ctx.paneDraw?.forget(inst); drop(hid) };   // a Redo of the user's removal
  function userAdd(id, saved?) {
    const inst = add(id, saved); if(!inst) return null;
    const snap = snapOf(inst);
    Hist.push({ undo:() => drop(snap.hid), redo:() => revive(snap) });
    return inst;
  }
  /* ERRORS I-03, I2-01 (the checks of 2026-12-17 and 2026-12-18): one question for every way an indicator goes (its
     legend's Remove, its pane's ×, the chart menu's "Remove N indicators"): when its pane holds lines with alerts, as
     removing such a drawing asks (ALERTS_MOCKUP box 9): its drawings go with it and the server deletes their alerts (Undo
     brings the lines back, not the alerts). The answer: whether to go on. */
  /* EXEC-ALERT-LAYOUTS L1: an alert that reads the indicator itself (a condition naming its iid, every ticker's) is asked about
     with those on its pane's lines and deleted with it, as a drawing's alert goes with the drawing */
  async function okToRemove(insts: any[]): Promise<boolean> {
    const n = insts.reduce((a, i) => a + (i.pid ? Ind.alertsOnPane?.(i.pid) ?? 0 : 0), 0);
    const own = await (Ind.alertsOfIndicators?.(insts.map(i => i.iid).filter(Boolean)) ?? Promise.resolve([] as { id: string; ticker: string }[]));
    if(!n && !own.length) return true;
    const one = insts.length === 1, what = one ? insts[0].def.title(insts[0].params) : `these ${insts.length} indicators`;
    const tickers = [...new Set(own.map(a => a.ticker))], m = n + own.length;
    const where = tickers.length ? ` (${tickers.slice(0, 4).join(', ')}${tickers.length > 4 ? ` and ${tickers.length - 4} more` : ''})` : '';
    const head = n && !own.length ? `The lines on ${what} are used in ${n === 1 ? 'an alert' : `${n} alerts`}.`
      : `${one ? 'This indicator' : 'These indicators'}${n ? ' and the lines on ' + (one ? 'its pane' : 'their panes') : ''} ${one && !n ? 'is' : 'are'} used in ${m === 1 ? 'an alert' : `${m} alerts`}${where}.`;
    const ok = await confirmBox(`${head} Remove ${one ? 'it' : 'them'} anyway?`, 'Remove', true,
      `Removing ${one ? 'the indicator' : 'them'} deletes ${m === 1 ? 'that alert' : `those ${m} alerts`} too${n ? `, with the lines drawn on ${one ? 'its pane' : 'their panes'}` : ''}.`);
    if(ok && own.length) pendingAlertDrops.push(...own.map(a => a.id));
    return ok;
  }
  /* the alerts of the indicators the person agreed to remove, deleted once they are gone (Undo brings the indicator back, not
     its alerts, as for a drawing) */
  const pendingAlertDrops: string[] = [];
  const dropAlerts = () => { if(!pendingAlertDrops.length) return false; Ind.deleteAlerts?.(pendingAlertDrops.splice(0)); return true };
  Ind.okToRemoveAll = () => okToRemove(list);
  async function userRemove(inst) {
    const n = inst.pid ? Ind.alertsOnPane?.(inst.pid) ?? 0 : 0;
    if(!await okToRemove([inst])) return;
    const snap = snapOf(inst);
    if(inst.pid) ctx.paneDraw?.forget(inst);                 // EXEC-DRAW-PANES 2A: its drawings go with it; Undo brings them back
    remove(inst);
    Hist.push({ undo:() => revive(snap), redo:() => dropForget(snap.hid) });
    if(!dropAlerts() && n) Ind.alertsChanged?.();
  }
  Ind.add = id => userAdd(id);
  /* EXEC-IND-PRESETS (user 2026-11-06: "men-save indikator beserta dengan filternya"): an indicator from a preset comes with
     its parameters, filters and style; a parameter the indicator no longer has goes back to its default (dropStale, the
     rule of a saved chart) */
  /* CP85: a preset is the indicator's settings, not one chart's: the patterns hidden on this chart stay out of it */
  const configOf = inst => { const { cpHidden:_h, ...style } = inst.style || {}; return JSON.parse(JSON.stringify({ params:inst.params, style, on:inst.on, ...(inst.fold ? { fold:true } : {}) })) };
  Ind.addPreset = (defId, config, presetId) => {
    const o = dropStale({ def:defId, params:config?.params || {}, style:config?.style, on:config?.on !== false, ...(config?.fold ? { fold:true } : {}) });
    const inst: any = userAdd(defId, o); if(!inst) return null;
    if(presetId) inst.presetId = presetId;
    save(); Ind.onChange && Ind.onChange(); return inst;
  };
  Ind.onChartOf = defId => list.filter(i => i.def.id === defId).map(i => ({ title:i.def.title(i.params), config:configOf(i), presetId:i.presetId }));
  Ind.defName = defId => defOf(defId)?.name ?? null;
  /* EXEC-TERMINAL-ALERTS A6: what an alert can read on this chart, each output of each indicator with the parameters it
     has now (an alert keeps them, 7A); its title names the settings of that output only (the smoothing's on a smoothing
     line, titleParams) */
  Ind.alertSources = () => list.filter(i => !i.def.noAlert && ((i.def.reg && !i.def.flow) || i.def.flow) && !i.def.served?.(i.params)).flatMap(i => {
    /* EXEC-COIN-ALERTS: of a futures indicator what the alert worker reads with these settings, each with its unit */
    const id = i.def.flow ? i.def.id : i.def.reg?.id, futures = derivHooks.alerts?.has(id) ? derivHooks.alerts.outputs(id, i.params) : null, share = !!futures && derivHooks.alerts!.share(id);
    /* a Flow indicator of one side has no series of the other: it was offered, first even, and the engine refused it (ERRORS M2073) */
    const made = (k: string) => Array.isArray(i.raw?.[k]), every = (i.outs || i.def.reg?.outs || []) as any[], sided = !!i.def.flow && !futures && every.some(o => made(o.k));
    const outs = ((futures ?? every) as any[]).filter(o => o && o.k && !o.hidden && (!sided || o.refOf || made(o.k)));
    /* ERRORS M844: the indicator (uid, its title without an output's extras) and the pane it is drawn in (pid, a sub pane's
       drawings are its set pane_<pid>, ERRORS M845), so the dialog chooses the indicator, then its output */
    /* EXEC-ALERT-LAYOUTS L1: the indicator's id (made now when it has none; saved with the next save, at the latest when an
       alert names it: Ind.keepIds) and its title under other settings (an alert's default name follows the new title) */
    i.iid ||= newPaneId();
    /* UD545 (the user 2026-12-23): while the indicator's Reference line is drawn, where each of its values is against that
       line, as the alert engine reads it (calc/flow.ts withRefTests: `<k>_above`, `<k>_below`, a band's `<k>_out`), after the
       value itself and in the line's own words (shared/alert-words.ts) */
    const lines = i.def.flow && !futures ? outs.filter(o => o.refOf && !o.bandOf) : [];
    const named = (k: string) => lines.length > 1 ? String(outs.find(o => o.k === k)?.label || k) : '';
    const tests = lines.flatMap(l => REF_TESTS.filter(t => t !== 'out' || i.params.ref === 'sd').map(t => ({ k:`${l.refOf}_${t}`, label:refTestWords(`${l.refOf}_${t}`, i.params, named(l.refOf)) })));
    /* EXEC UD1173 (the user 2027-01-02: "insti dan indi band alert dibangun juga"): the STD band a value is drawn with, in the same tests and words; once where the Reference line is that very band */
    const band = !futures && i.def.ownBand?.(i.params) || null, same = band && i.params.ref === 'sd' && Number(i.params.ref_sd) === band.ref_sd && Number(i.params.ref_sd_len) === band.ref_sd_len;
    const bandTests = band && !same ? REF_TESTS.map(t => ({ k:`value_${t}`, id:`band_${t}`, label:refTestWords(`value_${t}`, band), band })) : [];
    /* ERRORS M1026: the settings an alert keeps (a start date the chart takes from the view: the date in use) */
    const kept = futures ? { params:derivHooks.alerts!.params(id, i.params), moves:[] } : i.def.alertParams ? i.def.alertParams(i.params) : { params:undrawn(i.def.reg, i.params), moves:[] };
    return [...outs, ...tests, ...bandTests].map((o: any) => ({ key:`${list.indexOf(i)}:${o.id ?? o.k}`, output:o.k, label:o.label || o.k, title:i.def.title(i.params, (k: string) => k === o.k),
      base:i.def.title(i.params), uid:i.uid, pid:i.pid || null, iid:i.iid as string,
      titleOf:(p: Record<string, unknown>) => { try { return i.def.title({ ...i.params, ...p }) } catch { return '' } },
      reg:share ? { ...i.def.reg, id } : i.def.flow ? null : i.def.reg, flowId:i.def.flow && !share ? i.def.id : null, params:o.band ? { ...kept.params, ...o.band } : kept.params, moves:kept.moves, ...(o.band ? { ownBand:true } : {}),
      /* ERRORS M2073: where it stands in its pane: a Sell bar drawn downward, a line on the left scale beside a right one */
      height:futures ? o.height : o.scale === 'left' && outs.some((x: any) => x.scale !== 'left' && x.r !== 'state') ? null : o.mirror ? [-1, 0] : [1, 0],
      ...(futures ? { unit:(o as any).unit as string } : {}), bands:o.k === 'value' && i.def.bandsOf ? i.def.bandsOf(i.params) : null }));
  });
  /** L1: the ids made for alerts kept with the chart's indicators (an alert names one) */
  Ind.keepIds = () => save();
  /* EXEC-ALERT-LAYOUTS L4: an indicator alert clicked in the Alerts panel: its indicator's legend row shown (the legend opened
     when its names are hidden, the row scrolled into view) and marked for a moment */
  Ind.revealIndicator = (iid: string) => {
    const inst = list.find(i => i.iid === iid);
    if(!inst?.row) return false;
    const row = inst.row as HTMLElement;
    if(lgHidden()) setLg(false, false);                      // the names shown for this look (the kept choice unchanged)
    try { row.scrollIntoView({ block:'nearest', inline:'nearest' }) } catch(e) { /* no layout */ }
    row.classList.add('ind-flash'); clearTimeout(inst.flashT); inst.flashT = setTimeout(() => row.classList.remove('ind-flash'), 2400);
    return true;
  };
  const askPreset = inst => {
    const m = inst.def.validate ? inst.def.validate(inst.params) : '';
    if(m) return m;
    Ind.savePreset?.({ defId:inst.def.id, title:inst.def.title(inst.params), config:configOf(inst) }); return '';
  };
  /* EXEC-INV-SYNC (user 2026-11-01): a broker picked in the right panel joins every Broker Inventory (FL23) on the chart, by
     the panel's own rule (withPicked: already there, nothing; else added, the oldest leaving past the maximum) */
  /* EXEC-INV-SYNC (user 2026-11-01): a broker picked in the right panel joins every list that follows the picks (FL23, FL52:
     a broker list with no broker scope), by the panel's own rule (withPicked: already there, nothing; else added, the
     oldest leaving past the list's maximum). User 2026-11-08 ("Ctrl Z seharusnya mengundo, KZ seharusnya tidak appear ...
     Ctrl Y akan menambah juga si KZ"): the pick is one step of the chart's undo timeline, the panel's list and every
     indicator's list together */
  Ind.brokerPicked = (code: string, panel?: { before: string[]; after: string[]; restore: (codes: string[]) => void }, line = false) => {
    /* EXEC-REFINE-23DEC D3 (UD514 A): with `line` the broker is drawn on the price chart whatever it holds: with no Broker
       Inventory (FL52) one is added with the broker on its list (the rule's brokers join it, as on a new one); one hidden by its
       eye is shown again. The same undo step as the pick */
    let added: any = null; const shown: number[] = [], onChart: any[] = [];
    if(line) { const inv = list.filter(i => i.def.id === 'FL52');
      if(!inv.length) { const def = DEFS.find(d => d.id === 'FL52'), g = def?.grow;
        const inst = g ? add('FL52', { params:growParams(addBroker(growOf({}, SYMBOL), code, g.cap), g.token, SYMBOL) }) : null; if(inst) added = snapOf(inst) }
      else inv.filter(i => !i.on).forEach(i => { i.on = true; refresh(i); shown.push(i.hid) }) }
    const steps: { hid: number; before: string; after: string }[] = [];
    list.filter(inst => inst.def.joinsPicks).forEach(inst => {
      const inp = inst.def.inputs.find(f => f.key === 'brokers'); if(!inp) return;
      /* EXEC-TERMINAL-INV-UI: on a growing list (FL23, FL52) the pick is one of the user's (data/invPick.ts addBroker) */
      if(inst.def.grow) { const l = growOf(inst.params, SYMBOL); if(drawnList(l, inst.def.grow.cap).includes(code)) { if(inst.def.box && inst.on) onChart.push(inst); return }
        const before = JSON.stringify(inst.params);
        inst.params = { ...inst.params, ...growParams(addBroker(l, code, inst.def.grow.cap), inst.def.grow.token, SYMBOL) }; recompute(inst);
        steps.push({ hid:inst.hid, before, after:JSON.stringify(inst.params) }); return }
      const now = inp.resolve ? inp.resolve(inst.params.brokers, inst.params) : inst.params.brokers;
      const next = withPicked(Array.isArray(now) ? now : [], code, inp.max ?? 5);
      if(next === now) return;
      const before = JSON.stringify(inst.params);
      inst.params = { ...inst.params, brokers:next }; recompute(inst);
      steps.push({ hid:inst.hid, before, after:JSON.stringify(inst.params) });
    });
    /* UD658 (the user 2026-12-26: "mengklik label atau broker di top brokers akan menambah broker di loaders ya apabila broker
       tersebut belum ditambahkan. Kalau sudah ditambahkan maka akan meng-highlight"): Loaders follows the picks too */
    const inLoaders = !fromBox && list.filter(i => i.def.view && i.on && i.raw?._box).filter(inst => {
      if(inst.raw._box.rows.some(x => x.b === code)) return true;
      const before = JSON.stringify(inst.params); inst.params = { ...inst.params, ...inst.def.addBroker.set(inst.params, code, true) }; recompute(inst);
      steps.push({ hid:inst.hid, before, after:JSON.stringify(inst.params) }); return false }).length > 0;
    /* EXEC-ADD-BROKER (UD651 1B, the user 2026-12-25: "klik top broker kalau: broker sudah ada di overlay: highlight; broker blm
       ada: menambah"): a broker picked that the price chart's Broker Inventory already draws is highlighted there (its lines,
       both when it is split by client); one not on it is added, as before. A pick of the highlighted broker keeps it */
    if(!line && (onChart.length || inLoaders)) { const keys = [...new Set([...(inLoaders ? [code] : []), ...onChart.flatMap(i => ((i.raw?._labels || []) as string[]).filter((e, j) => (i.raw?._from?.[j] ?? e) === code))])], H = ctx.invHL!;
      if(keys.length && !(H.size === keys.length && keys.every(k => H.has(k)))) { setHL(null); keys.forEach((k, n) => setHL(k, n > 0)) } }
    if(steps.length || added || shown.length) { save(); Ind.onChange && Ind.onChange() }
    const panelMoved = !!panel && panel.before.join() !== panel.after.join();
    if(!steps.length && !panelMoved && !added && !shown.length) return;
    const apply = (k: 'before' | 'after') => {
      if(panelMoved) panel!.restore(panel![k]);
      if(added) { if(k === 'before') drop(added.hid); else revive(added) }
      shown.forEach(h => { const cur = byHid(h); if(cur) { cur.on = k === 'after'; refresh(cur) } });
      steps.forEach(st => { const cur = byHid(st.hid); if(cur) { cur.params = JSON.parse(st[k]); recompute(cur) } });
      save(); Ind.onChange && Ind.onChange();
    };
    Hist.push({ undo:() => apply('before'), redo:() => apply('after') });
  };
  Ind.removeAll = () => {
    if(!list.length) return;
    const snaps = list.map(snapOf), alerted = list.some(i => i.pid && (Ind.alertsOnPane?.(i.pid) ?? 0));
    list.forEach(i => { if(i.pid) ctx.paneDraw?.forget(i) });
    [...list].forEach(remove);
    Hist.push({ undo:() => snaps.forEach(revive), redo:() => snaps.forEach(s => dropForget(s.hid)) });
    if(!dropAlerts() && alerted) Ind.alertsChanged?.();      // ERRORS I2-01: the rail and the marks read the list again
  };

  /* saved lists from before the registry used 'ma' / 'ema' (one MA indicator with a type switch): migrated by their shape,
     so today's EMA keeps its saved style (ERRORS M564, data/migrateSaved.ts) */
  const migrate = migrateSaved;
  /* EXEC-TERMINAL-IND-EDIT (user 2026-11-05, R1): a saved choice the settings no longer offer (Rank "Net sell" on an
     indicator with a Side) goes back to the default, rather than staying as a value the dialog cannot show */
  const dropStale = o => {
    const d = defOf(o.def); if(!d) return o;
    /* EXEC-CHART-PATTERNS T-R1, T-R2: a choice an older version of the registry offered reads as what it means now (the
       registry's `was`: I68's Direction Bullish as the bearish types unticked, its Show "Active only" as Status Active) */
    let params: any = d.reg ? migrateParams(o.params, d.reg.params) : { ...(o.params || {}) };
    /* an entry saved whole (before `d`): what stands on a default of its time is the default (data/savedLook.ts) */
    if(!o.d) { params = paramsRead(params, d.inputs || []);
      if(d.reg?.was && o.base && o.style) o = { ...o, style:lookRead(o.style, regStyle({ reg:{ ...d.reg, ...d.reg.was } }, o.base), regStyle(d, o.base)) } }
    for (const f of d.inputs || []) { const all = f.allOptions || f.options; if(f.kind === 'select' && Array.isArray(all) && params[f.key] !== undefined && !all.includes(params[f.key])) delete params[f.key] }
    /* CHK1210-A4-5: a setting that took the place of an old on/off line (registry `replaces`, FL14's 10-day average): a
       layout saved with that line on opens with the new setting on its choice, and the old line's colour goes to the line
       that replaced it */
    for (const f of d.inputs || []) { const rp = f.replaces; if(!rp || !(rp.from in params)) continue;
      if(params[f.key] === undefined && params[rp.from] === true) params[f.key] = rp.value; delete params[rp.from];
      const st = o.style && o.style.out, to = (d.reg && d.reg.outs || []).find(x => x.refOf)?.k;
      if(st && to && st[rp.from] && !st[to]) { const { [rp.from]:moved, ...rest } = st; o = { ...o, style:{ ...o.style, out:{ ...rest, [to]:moved } } } } }
    /* EXEC-TERMINAL-INV-UI (user 2026-12-07, "Opsi B: saat dibuka, ubah sekali menjadi otomatis"): an FL23 list the old
       rule froze (saved before the lists kept the user's brokers: no brokers_auto) becomes the rule's list, once */
    for (const f of d.inputs || []) if(f.grow) { const c = convertFrozen(params, f.grow.token, ctx.SYMBOL); if(c !== params) { delete params.brokers_ticker; Object.assign(params, c) } }
    /* EXEC-INV-PER-TICKER (ERRORS M421): a saved broker list made on another ticker, or saved before lists carried their
       ticker, goes back to its token on opening (resolved for this ticker once the broker data is there) */
    for (const f of d.inputs || []) if(f.freezeToken && Array.isArray(params[f.key]) && params[f.key + '_ticker'] !== ctx.SYMBOL) {
      params[f.key] = f.freezeToken; delete params[f.key + '_ticker'];
    }
    /* an output renamed (FL32 "value" -> "buy"/"sell", Q4 "A"): a saved style of one line no longer drawn goes to the
       indicator's first line when that one has none, so the user's colour and width stay */
    const outs = (d.reg && d.reg.outs || []).map(x => x.k), st = o.style && o.style.out;
    if(st && outs.length) {
      const stale = Object.keys(st).filter(k => !outs.includes(k));
      if(stale.length === 1 && !st[outs[0]]) { const { [stale[0]]:moved, ...rest } = st; o = { ...o, style:{ ...o.style, out:{ ...rest, [outs[0]]:moved } } } }
    }
    return { ...o, params };
  };
  /* a saved list's entries: those this ticker can draw, the others parked; an entry whose definition this build lacks,
     or whose drawing throws, is parked too, never dropped (3f round 2 CRIT-1 and its test-out, data/inputs.ts
     restoreList). An add that threw after taking the entry holds it (the list grew). */
  const restore = (saved: any[]) => {
    parked = restoreList(saved, migrate, (id: string) => !!defOf(id), dropStale, (o: any) => usable(o.def), (o: any) => {
      const before = list.length;
      try { return add(o.def, o) != null } catch(e) { return list.length > before }
    });
  };
  try { restore(JSON.parse(store.get(KEY) || '[]')) } catch(e) {}
  save();
  /* ERRORS M1407 (B2-F19): the saved indicators this ticker has no volume for are said, once, among the chart's notes (IHSG: sixteen
     of them were gone without a word); they come back on the next ticker that has it. The Flow indicators a bond lacks stay
     unsaid: a bond's chart is the price alone (the user 2026-11-01) */
  if(ctx.M.mode === 'live') { const names = [...new Set(parked.map(p => defOf(p.o.def)).filter(d => d && !d.flow && !lockedDef(d) && lacking(needsOf(d), HAVE).includes('V')).map(d => d.reg?.short || d.name))] as string[];
    if(names.length) { const n = chartNote(ctx.container, 'novol-note'), rest = names.length - 3;
      n.textContent = `${names.slice(0, 3).join(', ')}${rest > 0 ? ` and ${rest} more` : ''} ${names.length === 1 ? 'needs' : 'need'} volume: ${labelOf(ctx.SYMBOL)} has none`; n.title = `Kept for the next ticker with volume: ${names.join(', ')}` } }
  /* ERRORS M754: the pane kept maximised gets the whole chart again; one this life no longer has is forgotten */
  { const by = ownerOfKey(store.get(MAX_KEY)), k = by === null ? null : by === 'price' ? 0 : paneOfInst(by)?.paneIndex() ?? null;
    maxMine = mineFrom((store.get(MAX_KEY) || '').split('|')[1] || '');
    if(k !== null && (k === 0 || by !== 'price')) setMax(k, by); else store.remove(MAX_KEY) }
  const Indicators = {
    defs: DEFS,
    /* `guides`: the levels of the guide lines drawn now (the browser checks read them: smi_mtf_check.mjs, `guideParams`) */
    list: () => list.map(i => ({ uid:i.uid, def:i.def.id, params:{ ...i.params }, values:i.disp || i.vals,
      guides:(i.guideLines || []).map(([, pl]) => pl.options().price) })),
    /* every indicator of the chart as a reader of its figures needs it: whether it is seen (the eye open, its pane not folded), and the lines and columns drawn of it, candle by candle */
    figures: () => list.map(i => ({ id:i.def.reg?.id ?? i.def.id, params:{ ...(i.def.seen?.(i.params) ?? i.params) } /* without those its view does not read */, title:i.def.title(i.params) as string, seen:drawn(i), zone:(i.def.reg?.zone ?? '') as string, unit:(i.def.reg?.unit ?? '') as string, say:(v: number) => String(i.def.words ? i.def.words(i.params, v) : i.def.format ? i.def.format(v) : v), own:!!i.def.words /* its words are of what is drawn: a share drawn from its middle, a size drawn below zero */, pane:i.def.pane === 'sub' ? paneOfInst(i) : null,
      lines:(i.parts || []).filter((pt: any) => partShown(i, pt) && i.disp?.[pt.o.k] && !/^(marker|state|cells|blocks|strip)$/.test(pt.o.r)).map((pt: any) => ({ k:pt.o.k as string, label:(pt.o.label ?? '') as string, role:(pt.o.role ?? '') as string, color:(i.style.out[pt.o.k]?.color ?? '') as string, v:i.disp[pt.o.k] as (number | null)[] })) })),
    export: () => JSON.stringify(list.map(i => ({ def:i.def.id, params:i.params, style:i.style, on:i.on }))),
    import: json => { [...list].forEach(remove); restore(JSON.parse(json)); held = null; save() },
    add, count: () => list.length,
    /* M332: the saved entries kept for another ticker, and whether this ticker can draw an indicator */
    parked: () => parked.map(p => p.o.def), usable,
    /* EXEC-TERMINAL-FLOW-IND: for the live check and the reviewers (verification/terminal_api/flow_indicators) */
    removeAll: () => [...list].forEach(remove),
    flowIds: () => DEFS.filter(d => d.flow).map(d => d.id),
    values: (from = '2025-01-01') => list.filter(i => i.def.flow).map(i => ({ id:i.def.id, params:{ ...i.params }, title:i.def.title(i.params),
      outputs:Object.fromEntries(Object.entries(i.raw || {}).filter(([k]) => !k.startsWith('_')).map(([k, a]: [string, any]) =>
        [i.raw._labels && /^b\d+$/.test(k) ? i.raw._labels[+k.slice(1) - 1] : k, a.flatMap((v, t) => ohlc[t].time >= from ? [[ohlc[t].time, v]] : [])])) }))
  };
  /* EXEC-LEGEND-HIDE: the saved choice, and a recount when Volume's row is removed or brought back (watched on the row) */
  new MutationObserver(() => paintLg()).observe($('indRow'), { attributes:true, attributeFilter:['style', 'hidden'] });   // the picker and menu also set volCtl.onChange
  setLg(store.get(LH_KEY) === '1', false);
  (window as any).marketLabIndicators = Indicators;
  return Indicators;
}
