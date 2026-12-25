/* The stock preview (the prototype's renderDetails, drawChart, perfCard, renderMethod), on POST preview (report 9.3):
   a row click or a lookup asks the worker for the ticker's last 260 bars, IHSG aligned, overlays and event markers per
   active condition, its cells and status and the "Stock vs IHSG" figures, pinned to the table's data version (a 409
   DATA_VERSION_CHANGED re-runs the screen, so chart and table never mix publications). The chart is drawn in the
   browser with lightweight-charts 5.2.1 from npm (the pattern of backtest/src/signals.ts initPriceChart): candles of
   the last 130 sessions, one line per overlay output (dashed for band lines), arrowUp markers per event bar in the
   condition's colour. The previews of the rows a click may ask next are read before it (preview-ahead.ts, UD605): such a
   stock is drawn at the click. Any other: the panel in view stays whole, its own name over its own candles, for HOLD_MS at
   most, then the chart is emptied and shows the shared ring (EXEC-BACKTEST-SPIN); the previous ticker's candles never stand
   under another ticker's name. */
import { CandlestickSeries, ColorType, createChart, createSeriesMarkers, LineSeries, type IChartApi, type ISeriesApi, type ISeriesMarkersPluginApi, type SeriesMarker, type Time } from 'lightweight-charts';
import { legendHtml, wireLegend } from '../../shared/legend.ts';
import { wholeLabels } from '../../shared/lw-axis.ts';
import type { PerfPeriod, PreviewResponse } from './core/contract.ts';
import { FLOW_DATA_WORDS, PERF_PERIODS } from './core/contract.ts';
import { flowDataOfEntry } from './entries.ts';
import { capText, compact, esc, fmtValue, pts, sectorTag, timeText } from './format.ts';
import { cls, int, pct, price } from '../../shared/fmt.ts';
import { headLogo, logo } from './logos.ts';   // the issuer logo of the head and the lookup (the user 2026-12-06)
import { IC, ico } from './icons.ts';
import { activeCards, ctx, definitionOf, entryOf, evalDate, presetOf, S, savedOf, ui } from './state.ts';
import { dataChanged, screenedCards, screenedDefinition } from './run.ts';
import { condText, formatOfCard, optOf, shortName, shortPv } from './forms.ts';
import { brokerDataText, cellTitle, dayWord, eventText, flowDateTitle, methodText, remarkText, remarkTitle, T } from './texts.ts';
import { colorOf } from './builder.ts';
import { toast } from './dialogs.ts';
import { spin } from '../../terminal/src/ui/spin.ts';
import { ApiFailure, isAbort } from './api/types.ts';
import { companyName } from '../../shared/company-name.ts';   // UD71: a name "Pt …" shows as "PT …"
import { savePanel, TERMINAL_SYMBOL } from './storage.ts';
import { searchMatches } from '../../backtest/src/picked.ts';
import { perfPlot } from './layout/perf.ts';
import { layoutHooks } from './layout/prefs.ts';
import { afterPress } from './press.ts';
import { keepField } from './keep-field.ts';
import { cellNote, cellText, readsFlow } from './cell-text.ts';
import { sameVersions } from './api/boot-cache.ts';
import { DWELL_MS, previewAhead } from './preview-ahead.ts';
import { tap } from '../../shared/touch-words.ts';   // UD81: touch words on a touch screen
import { cardTf, screenedTf, screenWords } from './timeframes.ts';
import { chartTime, chartTimeOrder } from '../../shared/bar-time.ts';
import { CAP_ENTRY, capOn } from './cap-filter.ts';

/** what has no data yet, as the catalog says it now (EXEC-MCAP M5-4: market cap and index membership only while the
    catalog does not offer them; the user 2026-12-14: free float is not offered yet) */
const noDataNote = () => {
  const a = ['Fundamentals', ...(capOn() ? [] : ['market cap']), ...(ctx.catalog?.stock_lists?.availability === 'AVAILABLE' ? [] : ['index membership']), 'free float', 'listing board', 'special notation'];
  return `${a.slice(0, -1).join(', ')} and ${a[a.length - 1]} are not available yet; they are shown disabled with their reason.`;
};

const $ = (id: string) => document.getElementById(id)!;
let chart: IChartApi | null = null;
/** what renderDetails last wrote: the panel is written again (and its chart re-created) only when its markup, the theme
    or the answer changed. A page draw (an edit, a preset: the preview still describes the screened rows) rebuilt the
    chart each time, which made a full draw cross 50 ms (S4 D2, ERRORS M364), and it also lost what was typed in the
    ticker lookup. */
let drawn: { html: string; theme: string; a: PreviewResponse | null } | null = null;
function dropChart() { heldEnds(); if (chart) { chart.remove(); chart = null } drawn = null; lines.clear(); marks = []; markApi = null }
/* EXEC-UI-CONSISTENCY decision 10: the chart's legend sits above it; a click on a condition hides or shows its overlay lines
   and its arrows (only the chart changes, shared/legend.ts); the choice is kept while the page is open */
const pvHidden = new Set<string>();
const lines = new Map<string, ISeriesApi<'Line'>[]>();
let marks: { id: string; m: SeriesMarker<Time> }[] = [], markApi: ISeriesMarkersPluginApi<Time> | null = null;
function legendToggle(id: string, on: boolean) {
  if (on) pvHidden.delete(id); else pvHidden.add(id);
  lines.get(id)?.forEach(l => l.applyOptions({ visible:on }));
  markApi?.setMarkers(marks.filter(x => !pvHidden.has(x.id)).map(x => x.m));
}

/** the preview of the picked ticker: its answer, or the error of its last ask; ticker and definition it answers */
const PV: { ticker: string | null; key: string; answer: PreviewResponse | null; error: string | null; ctl: AbortController | null; timer: ReturnType<typeof setTimeout> | undefined } =
  { ticker:null, key:'', answer:null, error:null, ctl:null, timer:undefined };
/** the definition the preview describes: the one the table's rows answer (run.ts screenedDefinition), never the
    page's pending edits, so the preview's status and cells agree with the table row (EXEC-SCREENER-V21) */
const pvDefinition = () => screenedDefinition() ?? definitionOf();
const pvKey = (tk: string) => `${tk}|${JSON.stringify(pvDefinition())}|${dataVersion()}`;
const dataVersion = () => ctx.R?.run?.versions.price_data || ctx.catalog?.versions.price_data || '';

/** the versions of the rows the preview describes: the table's run, else the catalog's (a local table) */
const tableVersions = () => ctx.R?.run?.versions ?? ctx.catalog?.versions ?? null;
/** The worker is at another publication than the table's rows: the screen runs again and the preview asks after it,
    once per publication pair (run.ts dataChanged); returns true then. Otherwise the preview says so and waits for
    Retry (QA M3). */
function behind(): boolean {
  if (dataChanged()) { PV.key = ''; return true }
  PV.answer = null; PV.error = T.dataBehind; return false;
}

const request = (ticker: string, signal: AbortSignal) => ctx.api.preview({ schema_version:1, definition:pvDefinition(), ticker, data_version:dataVersion() }, { signal });
/* the answers read before the click (preview-ahead.ts), none before the page's first preview was answered: a page whose
   previews are refused (a plan without them, the example) asks nothing by itself */
let answered = false;
const ahead = previewAhead({ key:pvKey, ask:request, good:a => sameVersions(a.versions, tableVersions()), free:() => !PV.ctl && answered && S.preview && S.dtab === 'stock' });
let over: string | undefined;                               // the row the pointer or the keyboard's focus is on
/** the row the pointer is on, then the two rows below the shown stock and the one above, in the table's order */
function readAround() {
  const tr = [...document.querySelectorAll<HTMLElement>('#resPane tr[data-tk]')].map(x => x.dataset.tk!), i = tr.indexOf(S.pick!);
  ahead.next([over, ...(i < 0 ? [] : [tr[i + 1], tr[i + 2], tr[i - 1]])].filter((t): t is string => !!t && t !== S.pick));
}
function readRow(e: Event) {
  over = ((e.target as HTMLElement).closest?.('#resPane tr[data-tk]') as HTMLElement | null)?.dataset.tk;
  if (over && over !== S.pick) ahead.next([over], DWELL_MS);
}
const EDIT_WAIT_MS = 120;                                    // a definition typed at a stock already shown: asked once it rests

/** ask the preview of the picked ticker (latest wins); `force` asks again even for the same key */
export function askPreview(force = false) {
  const tk = S.pick;
  if (!tk || !S.preview || S.dtab !== 'stock' || !ctx.catalog) return;
  const key = pvKey(tk);
  if (!force && key === PV.key && (PV.answer || PV.ctl || PV.error)) return;
  PV.ctl?.abort(); PV.ctl = null; clearTimeout(PV.timer);
  const other = PV.ticker !== tk; if (other) PV.answer = null;
  PV.ticker = tk; PV.key = key; PV.error = null;
  if (force) ahead.forget(key);
  const had = force ? null : ahead.take(key);
  if (had) { PV.answer = had; readAround(); return }
  const go = async () => {
    const ctl = new AbortController(), joined = force ? null : ahead.join(key); PV.ctl = ctl;
    if (!joined) ahead.stop();
    try {
      const early = await joined; if (PV.ctl !== ctl) return;
      const a = early ?? await request(tk, ctl.signal);
      if (PV.ctl !== ctl) return;
      PV.ctl = null;
      ui.versionSeen(a.versions);   // 6c.5 item 3: an answer newer than the catalog makes the app ask the catalog again
      // the preview describes a table row: an answer of another publication than the table's (any version field, not
      // only price_data) is never shown beside it (S4 D4; the extra columns check the same, extra-columns.ts)
      if (!sameVersions(a.versions, tableVersions())) { if (behind()) return }
      else { PV.answer = a; answered = true; ahead.keep(key, a) }
    } catch (e) {
      if (isAbort(e) || PV.ctl !== ctl) return;
      PV.ctl = null;
      if (e instanceof ApiFailure && e.code === 'PREVIEW_REPLACED') return;
      if (e instanceof ApiFailure && e.code === 'DATA_VERSION_CHANGED') { if (behind()) return }
      else PV.error = e instanceof ApiFailure ? e.message : String(e);
    }
    if (S.pick === tk) renderDetails();
    readAround();
  };
  // a pick is asked now, and marked as being asked before this returns; an edit once the typing rests
  if (other || force) void go(); else PV.timer = setTimeout(go, EDIT_WAIT_MS);
}
/** the Retry of a preview that failed: asks it again (askPreview(true)) */
const pvRetry = `<button type="button" class="link" data-pvretry>${T.retry}</button>`;
export const previewAnswer = () => PV.answer && PV.ticker === S.pick && PV.key === pvKey(S.pick!) ? PV.answer : null;

export function togglePreview(on: boolean) {
  S.preview = on; savePanel({ preview:on }); ui.renderResults();
  if (on) { renderDetails(); return }
  dropChart();
  $('dtb').innerHTML = ''; $('dacts').hidden = true;
}
export function pickStock(tk: string) {
  S.pick = tk; S.dtab = 'stock';
  if (!S.preview) { S.preview = true; savePanel({ preview:true }); ui.renderResults() }
  document.querySelectorAll<HTMLElement>('#resPane tr[data-tk]').forEach(tr => { const on = tr.dataset.tk === tk; tr.classList.toggle('on', on); tr.setAttribute('aria-selected', String(on)) });
  // a pick empties the lookup and closes its suggestions itself: the redraw below is skipped when the stock is already
  // shown (the `drawn` memo), so emptying it as a side effect of the redraw left the typed text there (ERRORS M374)
  const q = document.getElementById('pvq') as HTMLInputElement | null;
  if (q) { q.value = ''; lookIdx = 0; drawLookup('') }
  renderDetails();
}

/** The stock's indices and stock groups (EXEC-SCREENER-STOCK-LISTS, user 2026-11-09 "2. A"): each list by its catalog
    name, its English definition as the tooltip; "none" when it is in no list of that kind. Drawn only while the
    catalog's stock lists are AVAILABLE (otherwise the line above says "indexes: no data" with the reason). */
export function listsLine(row: { indices?: string[]; groups?: string[] } | null | undefined): string {
  const block = ctx.catalog?.stock_lists;
  if (!block || block.availability !== 'AVAILABLE' || !row) return '';
  const byCode = new Map(block.lists.map(l => [`${l.kind}:${l.code}`, l]));
  const part = (label: string, kind: 'INDEX' | 'KONGLO', codes: string[] | undefined) => {
    const items = (codes || []).map(c => byCode.get(`${kind}:${c}`)).filter((l): l is NonNullable<typeof l> => !!l);
    return `<span class="pv-lists-k">${esc(label)}</span> ${items.length
      ? items.map(l => `<span class="pv-list" title="${esc(l.definition)}">${esc(l.name)}</span>`).join(', ')
      : `<span class="muted">${esc(T.listsNone)}</span>`}`;
  };
  return `<div class="note pv-lists">${part(T.listsIndices, 'INDEX', row.indices)} · ${part(T.listsGroups, 'KONGLO', row.groups)}</div>`;
}
const pvSeg = () => `<span class="seg sm pvseg" role="tablist" aria-label="Panel view"><button class="${S.pvView !== 'perf' ? 'on' : ''}" data-pvv="chart" role="tab" aria-selected="${S.pvView !== 'perf'}" tabindex="${S.pvView !== 'perf' ? 0 : -1}">${ico(IC.chart, 's')}Chart</button><button class="${S.pvView === 'perf' ? 'on' : ''}" data-pvv="perf" role="tab" aria-selected="${S.pvView === 'perf'}" tabindex="${S.pvView === 'perf' ? 0 : -1}">${ico(IC.trend, 's')}Stock vs IHSG</button></span>`;
/** "Stock vs IHSG" (P14 a: the relabelled performance view): both rebased to 100 over the catalog's session counts
    (P23 a: 21/63/126/252); the totals are the worker's (perf), the lines the answer's closes */
function perfCard(tk: string, a: PreviewResponse): string {
  const per = (S.perf || '6M') as PerfPeriod, n = ctx.catalog?.periods[per] ?? 126, c = a.bars.c, b = a.ihsg_close, N = c.length, from = N - 1 - n;
  const f = a.perf[per] || { stock_pct:null, ihsg_pct:null };
  const ra = f.stock_pct, rb = f.ihsg_pct, line = getComputedStyle(document.documentElement).getPropertyValue('--navy').trim() || '#17348c';
  const seg = `<span class="seg sm">${PERF_PERIODS.map(l => `<button class="${per === l ? 'on' : ''}" data-perf="${l}">${l}</button>`).join('')}</span>`;
  let lines = '';
  // EXEC-MULTI-TIMEFRAME F4: an intraday preview's bars are not sessions; the totals stay the worker's daily ones (perf)
  // and no line is drawn from the intraday closes
  if (a.timeframe && a.timeframe !== 'daily') lines = `<p class="note">The lines are drawn for a daily screen; this screen reads ${esc(a.timeframe)} bars. The totals below are daily.</p>`;
  else if (from >= 0 && c[from] != null && b[from] != null) {
    const sa: number[] = [], sb: number[] = [];
    for (let i = 0; i <= n; i++) { const x = c[from + i], y = b[from + i]; sa.push(x == null ? sa[sa.length - 1] ?? 100 : x / c[from]! * 100); sb.push(y == null ? sb[sb.length - 1] ?? 100 : y / b[from]! * 100) }
    // EXEC-SCREENER-V21: the same two lines with axes (% change, months) and a hover crosshair (layout/perf.ts)
    lines = perfPlot([{ key:'stock', label:tk, color:line, wd:1.8, v:sa, close:c.slice(from, from + n + 1), fmt:'price', total:ra },
      { key:'ihsg', label:'IHSG', color:'#a1a1a1', dash:'3 3', wd:1.2, v:sb, close:b.slice(from, from + n + 1), fmt:'index', total:rb }], a.bars.d.slice(from, from + n + 1));
  } else lines = `<p class="note">Not enough history for ${per} (${n} sessions).</p>`;
  // no lines drawn: the worker's totals in one line (the chart's legend carries them when it is drawn)
  if (!lines.includes('pplot')) lines += `<div class="legend2"><span><i style="background:${line}"></i>${esc(tk)} <b class="${cls(ra)}">${pct(ra, 1)}</b></span><span><i style="background:#a1a1a1"></i>IHSG <b class="${cls(rb)}">${pct(rb, 1)}</b></span></div>`;
  const diff = ra != null && rb != null ? ra - rb : null;
  return `<div class="pcard"><div class="pcard-h"><strong>${esc(tk)} vs IHSG</strong>${seg}</div>${lines}
    <div class="note">${diff == null ? 'No comparison for this period.' : `${diff >= 0 ? 'Outperformed' : 'Underperformed'} IHSG by <b class="${cls(diff)}">${pts(diff)}</b> over ${per} (${n} of the stock's sessions to ${esc(a.bars.d[N - 1] || a.data.evaluation_date)}). Not a screen backtest: the stock is chosen by today's screen.`}</div></div>`;
}
const closeBtn = (label = 'Close preview') => `<button class="iconbtn sm" data-pv="close" title="${label}" aria-label="${label}">${ico(IC.x, 's')}</button>`;
const lookup = () => `<label class="searchbox pvlook">${ico(IC.search, 's')}<input id="pvq" placeholder="Look up a ticker" aria-label="Look up a ticker" autocomplete="off" role="combobox" aria-expanded="false" aria-controls="pvsug"></label><div class="suggest" id="pvsug" role="listbox" hidden></div>`;

/* UD605: another stock's preview is on its way: the panel in view stays whole (its own head and chart) instead of being
   emptied for a moment, HOLD_MS from the first pick it does not answer, then the ring */
const HOLD_MS = 300;
let heldFrom = 0, heldTimer: ReturnType<typeof setTimeout> | undefined;
function holding(): boolean {
  if (!heldFrom) { heldFrom = performance.now(); heldTimer = setTimeout(renderDetails, HOLD_MS) }
  return performance.now() - heldFrom < HOLD_MS - 5;
}
const heldEnds = () => { heldFrom = 0; clearTimeout(heldTimer) };

export function renderDetails() {
  if (afterPress('details', renderDetails)) return;   // never under a pressed pointer (press.ts, ERRORS M357)
  if (!S.preview) { dropChart(); return }
  const tk = S.pick, row = tk ? ctx.R?.rows.find(r => r.ticker === tk) || null : null, urow = tk ? ctx.universe?.rows.find(r => r.ticker === tk) || null : null;
  if (S.dtab === 'method') {
    dropChart();
    $('dtb').innerHTML = `<div class="preview-head"><div><strong>Method & sources</strong><small>How the screen is computed</small></div>${closeBtn('Close panel')}</div>${tk ? `<button class="link" data-dt="stock" style="justify-self:start">← Back to ${esc(tk)}</button>` : ''}` + renderMethod();
    $('dacts').hidden = true; return;
  }
  if (!tk) {
    dropChart();
    keepField($('dtb'), () => {   // keep-field.ts, ERRORS M373
      $('dtb').innerHTML = `<div class="pvtop">${lookup()}</div><div class="preview-head"><div><strong>Preview</strong><small>Stock detail and method</small></div>${closeBtn()}</div><div class="dempty">${ico(IC.chart)}<b style="color:var(--text)">Pick a stock</b>${tap('Click', 'Tap')} a result row — or look up any ticker above — to see its chart, why it passed or failed, and its remarks.</div>`;
    });
    $('dacts').hidden = true; return;
  }
  askPreview();
  const a = previewAnswer();
  if (!a && !PV.error && drawn?.a && drawn.a.ticker !== tk && holding()) return;
  heldEnds();
  const name = companyName(row?.name ?? urow?.name), sector = row?.sector ?? urow?.sector, industry = row?.industry ?? urow?.industry;
  const A = screenedCards(), last = a ? a.bars.c[a.bars.c.length - 1] : row?.last ?? urow?.last ?? null, d1 = row?.chg_1d_pct ?? urow?.chg_1d_pct ?? null;
  const lastBar = row?.last_bar_date ?? urow?.last_bar ?? null;
  const remarks = a?.remarks ?? row?.remarks ?? urow?.remarks ?? [];
  const status = !a ? '' : a.status === 'outside_universe' ? '<span class="pill t-neutral">Outside universe</span>'
    : !A.length ? '<span class="pill t-info">In universe</span>'
    : a.status === 'match' ? `<span class="pill t-positive"><i></i>Match ${a.met}/${A.length}</span>`
    : a.status === 'near' ? `<span class="pill t-neutral nearp"><i></i>Near ${a.met}/${A.length}</span>` : `<span class="pill t-negative"><i></i>${a.met}/${A.length}</span>`;
  const head = `<div class="pvtop">${lookup()}</div><div class="preview-head">${headLogo(tk)}<div><strong>${esc(tk)}${sectorTag(sector)}</strong><small>${esc(name || '')}</small></div>${closeBtn()}</div>`;
  const rmk = remarks.length ? `<div class="chips">${remarks.map(r => `<span class="pill t-warning rbadge" title="${esc(remarkTitle(r))}">${ico(IC.warn, 's')}${esc(remarkText(r))}</span>`).join('')}</div>` : '';
  const why = A.length && a ? `<div class="sec-title">Why it ${a.status === 'match' ? 'passed' : 'did not pass'}</div><div class="chk-list">${A.map(c => {
      // the table's own cell text (cell-text.ts): an operator card in its unit, never by the card's default condition
      const x = a.cells.find(y => y.id === c.id), e = entryOf(c), tf = screenedTf(c), txt = cellText(e, c, x, tf), flow = readsFlow(c, e);
      const tip = x ? [cellNote(e, c, x, tf), cellTitle(x, remarks, flow ? (lastBar ?? evalDate()) : evalDate(), flow ? flowDataOfEntry(e) : null, tf)].filter(Boolean).join('\n') : '';
      const mark = x?.status === 'pass' ? '<span class="up">✓</span>' : x?.status === 'na' ? '<span class="muted">–</span>' : '<span class="down">✕</span>';
      // a flow condition names the date of the broker data it read (P10 a), under its rule
      const fd = flow && x?.eval_date ? `<small class="fdate">${esc(flowDateTitle(x.eval_date, lastBar ?? evalDate(), flowDataOfEntry(e)))}</small>` : '';
      return `<div title="${esc(tip)}"><i class="cdot" style="background:${colorOf(c)}"></i><span>${esc(condText(e, c, screenedTf(c)))}${fd}</span><b>${esc(txt)}${x?.remark ? ` ${ico(IC.warn, 's')}` : ''}</b>${mark}</div>`;
    }).join('')}</div>` : '';
  // Fundamentals: drawn from the catalog, only the fundamentals it offers as AVAILABLE (user 2026-11-07, "bagian fundamental
  // hapus saja"; EXEC-SCREENER-TIDY): the section comes back by itself, with the catalog's labels, once a fundamental has
  // data. A fundamental that names its universe row field (EXEC-MCAP M5-4: market cap, `cap`) shows the stock's value from
  // its /universe row (the run's row for market cap too); one without a value at this publication, or another
  // fundamental the preview answer does not carry: "—".
  const fundamentals = (ctx.catalog?.fundamentals || []).filter(f => f.availability === 'AVAILABLE');
  // (the one fundamental with a value today is market cap, the rows' cap: cap-filter.ts owns it; a fundamental that gets a
  // source of its own joins here with its row field)
  const factOf = (f: typeof fundamentals[number]) => {
    const e = ctx.byKey.get(f.id), mine = f.id === CAP_ENTRY, v = mine ? row?.market_cap ?? urow?.cap ?? null : null;
    if (v != null && Number.isFinite(v)) return `<div title="${esc(e?.desc || '')}"><span>${esc(e?.label || f.id)}</span><b>${esc(capText(v))}</b></div>`;
    return `<div title="${esc(mine ? T.noFundamentalHere : T.noFundamentalValue)}"><span>${esc(e?.label || f.id)}</span><b>—</b></div>`;
  };
  const facts = fundamentals.length ? `<div class="sec-title">Fundamentals</div><div class="facts">${fundamentals.map(factOf).join('')}</div>` : '';
  const view = S.pvView === 'perf'
    ? (a ? perfCard(tk, a) : `<div class="pcard">${PV.error ? `<p class="note down" role="alert">${esc(PV.error)} ${pvRetry}</p>` : spin(`Loading ${esc(tk)}`)}</div>`)
    : `<div><div class="legend" id="dLegend">${a ? legend(a) : ''}</div><div id="dChart" style="position:relative">${a ? '' : PV.error ? `<div class="pv-err note down" role="alert">${esc(PV.error)} ${pvRetry}</div>` : `<span class="ml-boot">${spin(`Loading ${esc(tk)}`)}</span>`}</div></div>`;
  const html = head + `<div class="pquote"><strong>${price(last)}</strong><span class="${cls(d1)}" style="font-weight:600">${d1 == null ? '' : pct(d1) + ' ' + dayWord(lastBar, evalDate())}</span>${status}</div>
    <div class="note" style="margin-top:-6px">${esc(industry || 'Unclassified')} · <span title="${esc(T.noBoard)}">board: no data</span>${ctx.catalog?.stock_lists?.availability === 'AVAILABLE' ? '' : ` · <span title="${esc(ctx.catalog?.stock_lists?.reason || T.noIndex)}">indexes: no data</span>`}</div>${listsLine(urow)}
    ${rmk}${pvSeg()}${view}${why}${facts}`;
  const theme = document.documentElement.dataset.theme || '';
  if (drawn && drawn.html === html && drawn.theme === theme && drawn.a === a && $('dtb').querySelector('.preview-head')) { $('dacts').hidden = false; layoutHooks.afterDetails(); return }
  dropChart();
  keepField($('dtb'), () => { $('dtb').innerHTML = html });   // the lookup keeps what is typed (keep-field.ts, ERRORS M373)
  drawn = { html, theme, a };
  $('dacts').hidden = false;
  ($('dSend') as HTMLButtonElement).disabled = true; $('dSend').title = T.sendPhase;
  if (S.pvView !== 'perf' && a) drawChart(a);
  layoutHooks.afterDetails();
}
const legend = (a: PreviewResponse) => {
  const A = screenedCards(), over = new Set(candleOverlays(a.overlays).map(o => o.condition_id));
  const drawnBy = A.filter(c => over.has(c.id) || a.markers.some(m => m.condition_id === c.id && m.bars.length));
  return drawnBy.length ? legendHtml(drawnBy.map(c => ({ key:c.id, label:[shortName(entryOf(c), c), shortPv(entryOf(c), c)].filter(Boolean).join(' '), color:colorOf(c), on:!pvHidden.has(c.id) })), 'Conditions on the chart')
    : `<span class="muted">Arrows mark event conditions (crosses, breakouts, divergences) over ${esc(chartSpan(a))}.</span>`;
};
/** What the chart's window covers, said from what it draws (ERRORS M632): the last CHART_BARS daily bars are about
    6 months; an intraday preview's are bars of its timeframe (130 1h bars are about a month, 130 5m bars two days). */
export const chartSpan = (a: Pick<PreviewResponse, 'timeframe' | 'bars'>): string =>
  a.timeframe && a.timeframe !== 'daily' ? `the last ${Math.min(CHART_BARS, a.bars.d.length)} ${a.timeframe} bars` : '6 months';

export const CHART_BARS = 130;
/** The overlays drawn on the candles' axis: the price series only (the answer's `unit`, the registry's scaling class).
    A percent, an oscillator, a rank or a volume there stretched the price axis and flattened the candles (ERRORS M368);
    their values are in "Why it passed". A series without a unit (an older worker) is not drawn. */
export const candleOverlays = (ov: PreviewResponse['overlays']) => ov.filter(o => o.unit === 'price');
function drawChart(a: PreviewResponse) {
  const el = document.getElementById('dChart'); if (!el) return;
  const css = (v: string) => getComputedStyle(document.documentElement).getPropertyValue(v).trim();
  chart = createChart(el, wholeLabels({ autoSize:true, localization:{ locale:'en-US' }, layout:{ background:{ type:ColorType.Solid, color:css('--surface') }, textColor:css('--text-3'), fontFamily:'Inter, sans-serif', fontSize:11, attributionLogo:false },
    grid:{ vertLines:{ visible:false }, horzLines:{ visible:false } }, rightPriceScale:{ borderColor:css('--border') }, timeScale:{ borderColor:css('--border') }, handleScroll:false, handleScale:false }));
  const N = a.bars.d.length, from = Math.max(0, N - CHART_BARS), days = a.bars.d.slice(from);
  // an intraday preview's axis shows the exchange's hours (shared/bar-time.ts chartTime)
  if (a.timeframe && a.timeframe !== 'daily') chart.applyOptions({ timeScale:{ timeVisible:true, secondsVisible:false } });
  const cs = chart.addSeries(CandlestickSeries, { upColor:'#089981', downColor:'#f23645', borderVisible:false, wickUpColor:'#089981', wickDownColor:'#f23645', priceLineVisible:false, priceFormat:{ type:'price', precision:0, minMove:1 } });
  cs.setData(days.map((d, k) => {
    const i = from + k, o = a.bars.o[i], h = a.bars.h[i], l = a.bars.l[i], c = a.bars.c[i];
    const time = chartTime(d) as Time;
    return o == null || h == null || l == null || c == null ? { time } : { time, open:o, high:h, low:l, close:c };
  }));
  const A = screenedCards(), seen = new Map<string, number>();
  for (const ov of candleOverlays(a.overlays)) {
    const c = A.find(x => x.id === ov.condition_id); if (!c) continue;
    const j = seen.get(c.id) ?? 0; seen.set(c.id, j + 1);
    const s = chart.addSeries(LineSeries, { color:colorOf(c), lineWidth:1, lineStyle:j ? 2 : 0, priceLineVisible:false, lastValueVisible:false, crosshairMarkerVisible:false, visible:!pvHidden.has(c.id) });
    lines.set(c.id, [...(lines.get(c.id) || []), s]);
    s.setData(days.map((d, k) => { const v = ov.values[from + k], time = chartTime(d) as Time; return v != null && Number.isFinite(v) ? { time, value:v } : { time } }));
  }
  const first = days[0] || '', mk: SeriesMarker<Time>[] = [];
  marks = [];
  for (const m of a.markers) {
    const c = A.find(x => x.id === m.condition_id); if (!c) continue;
    for (const b of m.bars) if (b.date >= first) marks.push({ id:c.id, m:{ time:chartTime(b.date) as Time, position:'belowBar', color:colorOf(c), shape:'arrowUp', size:.8 } });
  }
  marks.sort((x, y) => chartTimeOrder(x.m.time as string | number, y.m.time as string | number));
  mk.push(...marks.map(x => x.m));
  markApi = createSeriesMarkers(cs, marks.filter(x => !pvHidden.has(x.id)).map(x => x.m));
  const lg = document.getElementById('dLegend'); if (lg) wireLegend(lg, legendToggle);
  chart.timeScale().fitContent();
  el.setAttribute('role', 'img');
  // EXEC-MULTI-TIMEFRAME F4: an intraday preview (a.timeframe, the screen's base) names its bars
  const tfw = a.timeframe && a.timeframe !== 'daily' ? { c:`${a.timeframe} candles`, n:`${a.timeframe} bars` } : { c:'daily candles', n:'sessions' };
  el.setAttribute('aria-label', `${a.ticker}: ${tfw.c} of the last ${days.length} ${tfw.n} to ${days[days.length - 1] || ''}${mk.length ? `, ${mk.length} event marker${mk.length > 1 ? 's' : ''}` : ''}`);
}

/** Method & sources (report 9.2): "How conditions work" in the real semantics, the data status, the limits with their
    rule and examples (published before the user meets them, AGENTS.md "Gates and evidence"), the preset sources */
function renderMethod(): string {
  const p = S.source?.kind === 'preset' ? presetOf(S.source.id) : null, s = S.source?.kind === 'saved' ? savedOf(S.source.item_id) : null;
  const A = activeCards(), cat = ctx.catalog, d = cat?.data;
  // a preset's words in the screen's timeframe's (timeframes.ts screenWords, ERRORS M632)
  const ctxBox = p ? `<div class="side-ctx"><b>${esc(p.name)}</b> · ${esc(p.category)}<br>${esc(screenWords(p.why))}</div>`
    : `<div class="side-ctx"><b>${esc(s?.name || S.name)}</b><br>${A.length ? A.map(c => esc(condText(entryOf(c), c, cardTf(c)))).join(' · ') : 'No conditions yet.'}</div>`;
  const limits = (cat?.limits || []).map(l => `<div class="src"><b>${esc(l.rule)}</b><small>✓ ${esc(l.example_ok)}</small><small>✕ ${esc(l.example_refused)}</small></div>`).join('');
  const refresh = d?.refresh === 'failed_keeping_previous' ? 'The latest publication failed its checks; the previous one is kept.' : '';   // 'refreshing' is reported on /health only (report 8.3, 6d.4 rule 4)
  // the prototype's global bandar thresholds are each bandar condition's own values now (the flow indicators' setup and
  // the condition's threshold, P5): said in one sentence where the disabled fields were
  const bandar = `<div class="sec"><h6>Bandar thresholds</h6><p class="note" style="margin:0">${esc(T.bandarOwn)}</p></div>`;
  return `${ctxBox}${bandar}
    <div class="sec"><h6>How conditions work</h6><p class="note" style="margin:0">${esc(methodText(d?.evaluation_date || '—'))}</p></div>
    <div class="sec"><h6>Data</h6><div class="facts"><div><span>Evaluation date</span><b>${esc(d?.evaluation_date || '—')}</b></div><div><span>Prices through</span><b>${esc(d?.price_through || '—')}</b></div><div><span>Broker data through</span><b>${esc(brokerDataText(d))}</b></div>${d?.trade_flow_through ? `<div><span>Trade flow data through</span><b>${esc(d.trade_flow_through)}</b></div>` : ''}<div><span>Published</span><b>${esc(timeText(d?.published_at))}</b></div><div><span>Listings</span><b>${int(ctx.universe?.rows.length)}</b></div></div>${refresh ? `<p class="note">${esc(refresh)}</p>` : ''}
      <p class="note" style="margin:0">${esc(noDataNote())}</p></div>
    ${limits ? `<div class="sec"><h6>Limits</h6>${limits}</div>` : ''}
    <div class="sec"><h6>Preset sources</h6>${[['Stockbit & Ajaib screeners', 'Bandarmology, valuation and technical categories'], ['Mark Minervini', 'Trend template'], ['Joel Greenblatt', 'Magic Formula: earnings yield + return on capital'], ['Benjamin Graham', 'Defensive investor: P/E × P/B < 22.5'], ['Joseph Piotroski', 'F-score, 9 binary tests'], ['William O’Neil', 'CANSLIM (loosened for IDX)']].map(([x, y]) => `<div class="src"><b>${x}</b><small>${y}</small></div>`).join('')}</div>`;
}

/* ---- lookup (the prototype's global search, moved into the panel; backtest picked.ts searchMatches) -------- */
let lookIdx = 0;
function drawLookup(q: string) {
  const box = document.getElementById('pvsug'), inp = document.getElementById('pvq'); if (!box) return;
  const rows = (ctx.universe?.rows || []).map(r => ({ ticker:r.ticker, name:companyName(r.name) || '' }));
  const { shown } = searchMatches(rows as any, q, 8);
  if (!q.trim()) { box.hidden = true; inp?.setAttribute('aria-expanded', 'false'); return }
  const matchSet = new Set((ctx.R?.rows || []).filter(r => r.status === 'match').map(r => r.ticker));
  lookIdx = Math.min(lookIdx, Math.max(0, shown.length - 1));
  box.innerHTML = shown.length ? shown.map((s, i) => `<button class="${i === lookIdx ? 'act' : ''}" data-g="${esc(s.ticker)}" role="option" aria-selected="${i === lookIdx}"><span class="tag ${matchSet.has(s.ticker) ? 'Flow' : 'Technical'}">${matchSet.has(s.ticker) ? 'Match' : 'Stock'}</span><span class="sgtk">${logo(s.ticker, 16)}${esc(s.ticker)}</span><small>${esc(s.name || '')}</small></button>`).join('')
    : `<div class="note" style="padding:10px">No ticker “${esc(q.trim().toUpperCase())}”.</div>`;
  box.hidden = false; inp?.setAttribute('aria-expanded', 'true');
}

export function bindPreview() {
  const dtb = $('dtb');
  for (const n of ['pointerover', 'focusin']) document.addEventListener(n, readRow);
  dtb.addEventListener('click', e => {
    const t = e.target as HTMLElement, g = t.closest('[data-g]') as HTMLElement | null;
    if (g) { pickStock(g.dataset.g!); return }
    if (t.closest('[data-pvretry]')) { askPreview(true); renderDetails(); return }
    const b = t.closest('[data-dt],[data-pv],[data-pvv],[data-perf]') as HTMLElement | null; if (!b) return;
    if (b.dataset.perf) { S.perf = b.dataset.perf as typeof S.perf; savePanel({ perf:S.perf }); renderDetails(); return }
    if (b.dataset.pvv) { S.pvView = b.dataset.pvv as typeof S.pvView; savePanel({ pvView:S.pvView }); renderDetails(); (dtb.querySelector(`[data-pvv="${S.pvView}"]`) as HTMLElement | null)?.focus(); return }
    if (b.dataset.pv) { togglePreview(false); return }
    S.dtab = b.dataset.dt as typeof S.dtab; renderDetails();
  });
  dtb.addEventListener('input', e => { const t = e.target as HTMLInputElement; if (t.id === 'pvq') { lookIdx = 0; drawLookup(t.value) } });
  dtb.addEventListener('keydown', e => {
    const t = e.target as HTMLElement;
    if (t.getAttribute('role') === 'tab' && (e.key === 'ArrowRight' || e.key === 'ArrowLeft')) {
      e.preventDefault(); S.pvView = S.pvView === 'perf' ? 'chart' : 'perf'; renderDetails(); (dtb.querySelector(`[data-pvv="${S.pvView}"]`) as HTMLElement | null)?.focus(); return;
    }
    if (t.id !== 'pvq') return;
    const inp = t as HTMLInputElement, list = [...(document.getElementById('pvsug')?.querySelectorAll<HTMLElement>('[data-g]') || [])];
    if ((e.key === 'ArrowDown' || e.key === 'ArrowUp') && list.length) { e.preventDefault(); lookIdx = (lookIdx + (e.key === 'ArrowDown' ? 1 : -1) + list.length) % list.length; drawLookup(inp.value) }
    else if (e.key === 'Enter' && list[lookIdx]) { e.preventDefault(); pickStock(list[lookIdx].dataset.g!) }
    else if (e.key === 'Escape') { inp.value = ''; drawLookup('') }
  });
  $('dCopy').onclick = async () => {
    const tk = S.pick; if (!tk) return;
    const a = previewAnswer(), A = screenedCards(), row = ctx.R?.rows.find(r => r.ticker === tk), last = a ? a.bars.c[a.bars.c.length - 1] : row?.last;
    const lines = A.map(c => { const x = a?.cells.find(y => y.id === c.id), e = entryOf(c), o = e && optOf(e, c), kind = o?.kind || (c.raw as any)?.kind;
      const v = !x ? '—' : x.status === 'na' ? 'n/a' : kind === 'event' ? eventText(x, screenedTf(c)) : kind === 'state' ? (x.status === 'pass' ? 'yes' : 'no') : fmtValue(x.value, formatOfCard(e, c));
      const fd = readsFlow(c, e) && x?.eval_date ? ` (${FLOW_DATA_WORDS[flowDataOfEntry(e)]} of ${x.eval_date})` : '';
      return `${x?.status === 'pass' ? '✓' : x?.status === 'na' ? '–' : '✕'} ${condText(e, c, screenedTf(c))} → ${v}${fd}` });
    const text = `${tk} ${row?.name || ''} · ${price(last)} · evaluated ${a?.data.evaluation_date || ctx.catalog?.data.evaluation_date || ''}\n${lines.join('\n')}`;
    try { await navigator.clipboard.writeText(text); toast('Summary copied') } catch { toast('Copy blocked by the browser') }
  };
  $('dTerm').onclick = () => {
    const tk = S.pick; if (!tk) return;
    try { localStorage.setItem(TERMINAL_SYMBOL, tk) } catch { /* storage off: the Terminal opens on its own symbol */ }
    // the shell accepts edge-nav only from its own frame and origin, for routes backtest and terminal (report 9.4)
    try { parent.postMessage({ type:'edge-nav', route:'terminal' }, location.origin) } catch { /* not framed */ }
    toast(`${tk} opens in the Terminal`);
  };
  document.addEventListener('pointerdown', e => { if (!(e.target as HTMLElement).closest('.pvtop')) { const b = document.getElementById('pvsug'); if (b) b.hidden = true } });
}
export const resetPreview = () => { ahead.clear(); PV.key = ''; PV.answer = null; PV.error = null; PV.ctl?.abort(); PV.ctl = null };
