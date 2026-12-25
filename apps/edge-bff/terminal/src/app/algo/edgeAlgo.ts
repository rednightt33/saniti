/* FUTURE_PLAN EDGE-ALGO-FLOW (the user 2026-12-15: "ada toggle mau tambah edge algo atau tidak, jika toggle on maka ada
   opsi ke 4 tersebut"; "EDGE algo boxnya taro di sebelah kiri Board All"; UD276; the user 2026-12-16, UD309: "possible kalau
   kita build langsung ketujunya, jadi saya bisa liat visually which yang works?"): the EDGE algo button of the Flow
   Timeline, its pop (one switch and the seven choices A1 Followers, A2 Absorbers, A3 Price-explained, A4 Correlation
   break, A5 Style switch, A6 Below cost, A7 Valley divergence; A4-A7 marks, described as unproven, UD305), the
   lines on their own scale (the Default bars stay; the Default cumulative line turns thin grey), each line's value in the
   legend at the pointer, A6's members' cost on the price chart, and the Members window (framed as the Broker inventory
   window: tabs Followers, Absorbers and one per mark that is on; a list of choices when the tabs do not fit; no x or +
   button, the rule chooses the members). Nothing is computed here but sums from the first candle in
   view (model.ts); the members and values come from the database through the stock's EDGE algo file. Not blue anywhere
   (design system rules 8, 11, 13; the user 2026-12-15): the button keeps the grey border, "On" is ink and bold, the open
   button takes the soft shadow (terminal.css .fl-btn[aria-expanded="true"]).
   Lab: the lab build only (app/algo/index.ts through algoHooks.algo); its state lives for the page's life (not stored). */
import type { Ctx } from '../context';
import { $, rupiah, store } from '../context';
import { lifeId } from '../life';
import { dateFormat } from '../../data/intlCache';
import { floatAt as placeFloat } from '../../ui/floatPlace';
import { getWin, isWinOpen, openWin } from '../../ui/floatwin';
import { download } from '../../data/worker';
import { equalGaps, fillList } from '../../../../shared/table-fit';
import type { AlgoRef } from '../../data/types';
import { cumulative, episodes, fitOf, joinParts, memberSince, onCandles, pickAt, sessionAt,
         type AlgoData, type AlgoPart, type OnCandles, type Pick } from './model';

type Opt = 'fol' | 'abs' | 'exp' | 'brk' | 'sw' | 'und' | 'val';
type Tab = 'F' | 'A' | 'B' | 'S' | 'U' | 'V';
/* the lines' colours: the approved mockup's (2026-12-15); a series colour, not a selected state. A4-A7's marks (UD309): the
   design system's series colours --c6, --c3, --c1 (spec-v1.2.css), each mark its own shape (A4 and A6 squares of two far
   colours, A5 the mockup's triangle, A7 a circle) */
const C = { fol:'#0070f3', abs:'#7928ca', exp:'#0070f3', brk:'#17348c', sw:'#12a594', und:'#f5a623', val:'#0070f3', band:'rgba(245,166,35,.18)' };
export const OPTS: [Opt, string, string, string][] = [
  ['fol', 'Followers', 'A1', 'Buying that moves most with the price'],
  ['abs', 'Absorbers', 'A2', 'The other side: they buy the falls'],
  ['exp', 'Price-explained', 'A3', 'Dashed: what the price alone explains. Amber: bought more than the fall explains'],
  ['brk', 'Correlation break', 'A4', 'Followers turning against the price in a fall (unproven)'],
  ['sw', 'Style switch', 'A5', 'A follower that kept buying through a fall (rare, unproven)'],
  ['und', 'Below cost', 'A6', 'Buying below their own average price in a fall; their cost on the price chart (unproven)'],
  ['val', 'Valley divergence', 'A7', 'A lower low with the followers buying between the two lows (unproven)']];
/* the marks: their tab in the Members window, their day key and their shape on the chart */
const MARKS: [Opt, Tab, string, 'square' | 'arrowUp' | 'circle'][] = [['brk', 'B', 'Corr. break', 'square'], ['sw', 'S', 'Style switch', 'arrowUp'],
  ['und', 'U', 'Below cost', 'square'], ['val', 'V', 'Valley', 'circle']];
/* the page's life: the switch and the seven choices survive a timeframe switch (the module stays loaded), not a reload */
export const S = { shut:true, on:false, opt:{ fol:true, abs:false, exp:true, brk:false, sw:true, und:false, val:false } as Record<Opt, boolean>, tab:'F' as Tab, pick:'view' };

const esc = (s: string) => s.replace(/[&<>"]/g, c => ({ '&':'&amp;', '<':'&lt;', '>':'&gt;', '"':'&quot;' }[c] as string));
const dmy = (d: string) => dateFormat('en-GB', { day:'2-digit', month:'short', year:'numeric', timeZone:'UTC' }).format(new Date(d + 'T00:00:00Z')).replace('Sept', 'Sep');   // the cached formatter (data/intlCache.ts)
const signed = (v: number, d = 2) => (v > 0 ? '+' : v < 0 ? '−' : '') + Math.abs(v).toFixed(d);
const tone = (v: number) => v > 0 ? 'up' : v < 0 ? 'down' : '';
const sw = (k: Opt) => k === 'sw' ? `<i class="ea-tri" style="--c:${C.sw}"></i>`
  : k === 'brk' || k === 'und' ? `<i class="ea-sq" style="--c:${C[k]}"></i>` : k === 'val' ? `<i class="ea-dot" style="--c:${C.val}"></i>`
  : k === 'exp' ? `<i class="ea-sw ea-dash" style="--c:${C.exp}"></i>` : `<i class="ea-sw" style="--c:${C[k]}"></i>`;

/** what the button says when the stock has no lines: the file's own reason, or why there is no file */
export function unavailable(ref: AlgoRef | undefined, data: AlgoData | null): string | null {
  if (!ref || ref.locked) return ref?.reason || 'EDGE algo is not published for this ticker.';
  if (!ref.files?.length) return 'EDGE algo is not computed for this ticker (common stocks with broker data only).';
  const st = data?.status || ref.status;
  if (st && st.state !== 'ok') return st.reason || 'Not available for this ticker.';
  return null;
}

export function initEdgeAlgo(ctx: Ctx) {
  const M = ctx.M, ref = M.algo;
  const filters = $('flowFilters') as HTMLElement | null, board = $('flBoard') as HTMLElement | null;
  if (!filters || !board || !ctx.flowChart || M.fixedIncome) return;
  const { L, flowChart, N } = ctx;
  let data: AlgoData | null = null, on: OnCandles | null = null, loading = !!ref?.files?.length, failed = false;
  let start = -1, cums: Record<'fol' | 'abs' | 'exp', Float64Array> | null = null, eps: ReturnType<typeof episodes> = [];
  let epsB: ReturnType<typeof episodes> = [], epsU: ReturnType<typeof episodes> = [];
  /* each mark's candle (A4, A5, A6: an episode's first session; A7: a valley), found once per file (PAGE_PERFORMANCE.md:
     the pointer's legend and the markers read them, they never look a date up again) */
  let markAt: Record<'brk' | 'sw' | 'und' | 'val', number[]> = { brk:[], sw:[], und:[], val:[] };
  const dayOf = M.intraday?.dayOf;

  /* ---- the button, left of Board (the user 2026-12-15) ---- */
  const host = document.createElement('div');
  host.className = 'fl fl-edge'; host.id = 'flEdge';
  host.innerHTML = `<button class="fl-btn" type="button" aria-haspopup="dialog" aria-expanded="false"><span class="fl-k">EDGE algo</span><span class="fl-v">Off</span><i class="chev"></i></button>`;
  board.before(host);
  const btn = host.querySelector('.fl-btn') as HTMLButtonElement, val = host.querySelector('.fl-v') as HTMLElement;
  const pop = document.createElement('div');
  pop.className = 'fl-pop fl-float ea-pop'; pop.hidden = true; pop.setAttribute('role', 'dialog'); pop.setAttribute('aria-label', 'EDGE algo');
  pop.innerHTML = `<div class="ea-head"><span class="ea-ht"><b>EDGE algo</b><small>Adds lines on their own scale; the bars stay</small></span>
      <label class="toggle t02 ea-tg"><input type="checkbox" id="eaOn" role="switch" aria-label="EDGE algo lines"><span class="track"></span><span class="thumb"></span></label></div>
    <p class="ea-why" hidden></p>
    <div class="ea-list" role="group" aria-label="EDGE algo lines">${OPTS.map(([k, n, id, d]) =>
      `<label class="fl-opt ea-opt"><input type="checkbox" data-o="${k}">${sw(k)}<span class="ea-name">${n} <small class="ea-id">${id}</small></span><em class="ea-desc">${d}</em></label>`).join('')}</div>
    <div class="ea-act"><button type="button" data-act="members">Members…</button><span class="ea-when"></span></div>`;
  document.body.appendChild(pop);
  const sw0 = pop.querySelector('#eaOn') as HTMLInputElement, why = pop.querySelector('.ea-why') as HTMLElement;
  const place = () => { if (!pop.hidden) placeFloat(pop, btn) };
  const close = () => { pop.hidden = true; btn.setAttribute('aria-expanded', 'false') };
  btn.addEventListener('click', e => {
    e.stopPropagation();
    if (!pop.hidden) { close(); return }
    document.body.click();                                   // the Flow Timeline's other lists close (flow.ts closeAll)
    paintPop(); pop.hidden = false; btn.setAttribute('aria-expanded', 'true'); place();
    (sw0.disabled ? pop.querySelector('[data-act="members"]') as HTMLElement : sw0).focus({ preventScroll:true });
  });
  pop.addEventListener('click', e => e.stopPropagation());
  /* the capture phase: the Flow filters' buttons stop their click from bubbling (flow.ts), so a list they open would
     otherwise leave this pop open beside it (check round agents_20261217-edgealgo-r1 C-02) */
  document.addEventListener('click', e => { const t = e.target as Node; if (!pop.hidden && !host.contains(t) && !pop.contains(t)) close() }, true);
  pop.addEventListener('keydown', e => { if (e.key === 'Escape') { e.stopPropagation(); close(); btn.focus({ preventScroll:true }) } });
  addEventListener('resize', place); addEventListener('scroll', place, true);
  sw0.addEventListener('change', () => { S.on = sw0.checked; paint() });
  pop.querySelectorAll<HTMLInputElement>('input[data-o]').forEach(c => c.addEventListener('change', () => { S.opt[c.dataset.o as Opt] = c.checked; paint() }));
  (pop.querySelector('[data-act="members"]') as HTMLElement).addEventListener('click', () => { close(); openMembers('F') });

  /* ---- the lines, on their own scale (`edge`, no axis): the Default bars and line keep theirs ---- */
  const fmt = { type:'custom' as const, formatter:(v: number) => rupiah(v), minMove:1 };
  const line = (color: string, style: number) => flowChart.addSeries(L.LineSeries, { priceScaleId:'edge', color, lineWidth:2, lineStyle:style,
    priceLineVisible:false, lastValueVisible:false, crosshairMarkerRadius:3, priceFormat:fmt, visible:false } as any);
  const band = flowChart.addSeries(L.HistogramSeries, { priceScaleId:'edgeband', color:C.band, priceLineVisible:false, lastValueVisible:false,
    visible:false, autoscaleInfoProvider:() => ({ priceRange:{ minValue:0, maxValue:1 } }) } as any);
  const anchor = flowChart.addSeries(L.LineSeries, { priceScaleId:'edgeband', lineVisible:false, pointMarkersVisible:false, crosshairMarkerVisible:false,
    priceLineVisible:false, lastValueVisible:false, visible:false, autoscaleInfoProvider:() => ({ priceRange:{ minValue:0, maxValue:1 } }) } as any);
  const expS = line(C.exp, L.LineStyle.Dashed), absS = line(C.abs, L.LineStyle.Solid), folS = line(C.fol, L.LineStyle.Solid);
  (expS as any).applyOptions({ lineWidth:1 });
  const marks = L.createSeriesMarkers(anchor, []);
  /* A6: the members' combined cost on its marked sessions, a dot on each, on the price chart's own scale (no line between
     two episodes; a return chart: as a return from the first close, as the indicators' overlays, app/indicators.ts
     refreshMulti) */
  const costS = ctx.chart.addSeries(L.LineSeries, { priceScaleId:'left', color:C.und, lineVisible:false, pointMarkersVisible:true,
    pointMarkersRadius:2.5, priceLineVisible:false, lastValueVisible:false, crosshairMarkerVisible:false, visible:false, title:'',
    priceFormat:ctx.formatMode() } as any);
  const drawCost = () => { if (!on) return; const ret = ctx.displayMode === 'return', base = ctx.closes[0];
    costS.applyOptions({ priceFormat:ctx.formatMode() } as any);
    costS.setData(times.map((time, i) => Number.isFinite(on!.uc[i]) && i <= ctx.brokerEnd ? { time, value:ret ? (on!.uc[i] / base - 1) * 100 : on!.uc[i] } : { time }) as any) };
  ctx.displayHooks.push(() => { if (active() && S.opt.und) drawCost() });
  flowChart.priceScale('edgeband').applyOptions({ visible:false, scaleMargins:{ top:0, bottom:0 } } as any);
  /* the lines' own scale starts below the legend, measured on the plot (the chart less its time axis), not copied from the
     bars' scale: the legend grows to two or three rows with the choices and a copied margin let it cover the lines (check
     round agents_20261217-edgealgo-r1 C-01, KNOWN SLOP KS-08) */
  const legendEl = document.querySelector('#flowBody .flow-legend') as HTMLElement | null;
  const fitScale = () => { try {
    const m = (flowChart.priceScale('left').options() as any).scaleMargins, el = $('flowChart');
    const plot = el.clientHeight - flowChart.timeScale().height();
    const below = legendEl && plot > 0 ? (legendEl.getBoundingClientRect().bottom - el.getBoundingClientRect().top + 8) / plot : 0;
    flowChart.priceScale('edge').applyOptions({ visible:false, scaleMargins:{ top:Math.min(.85, Math.max(m.top, below)), bottom:m.bottom } } as any) } catch { /* not yet */ } };
  { const ro = new ResizeObserver(() => requestAnimationFrame(fitScale)); ro.observe($('flowChart')); if (legendEl) ro.observe(legendEl) }
  const cumLine = (ctx as any).flowCumSeries as any;

  const active = () => S.on && !!on && unavailable(ref, data) === null;
  const firstVisible = () => { const r = ctx.chart.timeScale().getVisibleLogicalRange(); return r ? Math.max(0, Math.min(N - 1, Math.ceil(r.from))) : 0 };
  const lastVisible = () => { const r = ctx.chart.timeScale().getVisibleLogicalRange(); return Math.min(ctx.brokerEnd, r ? Math.min(N - 1, Math.floor(r.to)) : N - 1) };
  const times = ctx.ohlc.map(b => b.time);
  const lineData = (arr: Float64Array) => times.map((time, i) => Number.isFinite(arr[i]) && i <= ctx.brokerEnd ? { time, value:Math.round(arr[i]) } : { time });

  /* the cumulative lines from the first candle in view (EXEC-TERMINAL-CUM): summed again only when that candle changed
     (PAGE_PERFORMANCE.md rule 3: a view change moves the picture; only what changed is drawn again) */
  function drawLines(force = false) {
    if (!active()) return;
    const s = firstVisible();
    if (!force && s === start && cums) { legend(hover); return }   /* the first candle kept: the last one moved (C-03) */
    start = s;
    cums = { fol:cumulative(on!.fol, on!.has, s, dayOf), abs:cumulative(on!.abs, on!.hasAbs, s, dayOf), exp:cumulative(on!.exp, on!.hasExp, s, dayOf) };
    if (S.opt.fol) folS.setData(lineData(cums.fol));
    if (S.opt.abs) absS.setData(lineData(cums.abs));
    if (S.opt.exp) expS.setData(lineData(cums.exp));
    legend(hover);
  }
  let raf = 0;
  /* a view change: the lines from the new first candle, the legend at the new last one, the pop's pick and the Members window
     when it follows the chart (C-03, C-04) */
  ctx.chart.timeScale().subscribeVisibleLogicalRangeChange(() => { if (!data) return; cancelAnimationFrame(raf); raf = requestAnimationFrame(() => {
    drawLines(); if (!pop.hidden) paintPop(); if (S.pick === 'view' && isWinOpen('edgeAlgo')) paintMembers() }) });

  function paint() {
    const live = active();
    folS.applyOptions({ visible:live && S.opt.fol }); absS.applyOptions({ visible:live && S.opt.abs }); expS.applyOptions({ visible:live && S.opt.exp });
    const anyMark = MARKS.some(([k]) => S.opt[k]);
    band.applyOptions({ visible:live && S.opt.exp }); anchor.applyOptions({ visible:live && anyMark }); costS.applyOptions({ visible:live && S.opt.und });
    if (live) {
      fitScale();
      band.setData(times.map((time, i) => on!.gm[i] ? { time, value:1 } : { time }));
      anchor.setData(times.map(time => ({ time, value:0 })));
      /* one mark per episode (A4, A5, A6: its first session) or per valley (A7), each kind once on a candle, in time order */
      const list: { i: number; k: number; color: string; shape: string }[] = [], at = new Set<string>();
      MARKS.forEach(([k, , , shape], n) => { if (!S.opt[k]) return;
        for (const i of markAt[k as keyof typeof markAt]) { if (i < 0 || i > ctx.brokerEnd || at.has(k + i)) continue; at.add(k + i); list.push({ i, k:n, color:C[k], shape }) } });
      list.sort((a, b) => a.i - b.i || a.k - b.k);
      marks.setMarkers(list.map(m => ({ time:times[m.i], position:'aboveBar', color:m.color, shape:m.shape, text:'' })) as any);
      if (S.opt.und) drawCost();
      drawLines(true);
    } else marks.setMarkers([]);
    const drawn = live && OPTS.some(([k]) => S.opt[k]);   /* no choice ticked: nothing drawn, the Default line as it is (C-08) */
    cumLine?.applyOptions(drawn ? { color:'#a3a3a3', lineWidth:1 } : { color:'#171717', lineWidth:2 });
    paintButton(); paintPop(); paintLegend();
    if (isWinOpen('edgeAlgo')) paintMembers();
    requestAnimationFrame(fitScale);
  }

  /* ---- the button and its pop ---- */
  function paintButton() {
    const no = unavailable(ref, data);
    host.classList.toggle('on', active()); host.classList.toggle('na', !!no && !loading);
    val.textContent = loading && !data && !failed ? 'Loading' : failed ? 'Not available' : no ? 'Not available'
      : S.on ? `On · ${Object.values(S.opt).filter(Boolean).length}` : 'Off';
    btn.title = failed ? 'The EDGE algo file could not be read. Reload the page to try again.' : no || 'EDGE algo: lines of members chosen to follow the price';
  }
  function paintPop() {
    const no = failed ? 'The EDGE algo file could not be read. Reload the page to try again.' : loading && !data ? null : unavailable(ref, data);
    sw0.checked = S.on && !no; sw0.disabled = !!no || (loading && !data);
    why.hidden = !no; why.textContent = no || '';
    pop.classList.toggle('is-off', !S.on || !!no);
    pop.querySelectorAll<HTMLInputElement>('input[data-o]').forEach(c => { c.checked = S.opt[c.dataset.o as Opt]; c.disabled = !S.on || !!no });
    const p = data ? pickAt(data.picks, ctx.dates[Math.max(0, lastVisible())] ?? data.through) : null;
    (pop.querySelector('.ea-when') as HTMLElement).textContent = !p ? '' : p.status === 'ok' ? `chosen ${dmy(p.from)} · ${p.sessions} sessions`
      : `no members chosen on ${dmy(p.from)}`;   /* a pick under a gate chose nobody (C-09) */
    (pop.querySelector('[data-act="members"]') as HTMLButtonElement).disabled = !data || !data.picks.some(k => k.status === 'ok');
  }

  /* ---- the legend: each line with its value at the pointer, then Members ---- */
  const legendRow = document.createElement('span');
  legendRow.className = 'ea-legrow'; legendRow.hidden = true;
  document.querySelector('#flowBody .flow-legend')?.appendChild(legendRow);
  function paintLegend() {
    const live = active();
    legendRow.hidden = !live; document.querySelector('#flowBody .flow-legend')?.classList.toggle('ea-on', live);
    /* ERRORS M1411 (B5-F14; the user 2026-12-25: "Legenda bisa dilipat"): on a phone (algo.css) the list is folded into one row, its
       lines' marks and how many, so the chart keeps its height; a press opens it, for the page's life */
    const lit = OPTS.filter(([k]) => S.opt[k]); legendRow.classList.toggle('is-shut', S.shut);
    legendRow.innerHTML = !live ? '' : (lit.length ? `<button type="button" class="ea-fold" aria-expanded="${!S.shut}" aria-label="EDGE algo: ${S.shut ? 'show' : 'hide'} the values of its ${lit.length} ${lit.length === 1 ? 'line' : 'lines'}"><span class="ea-marks" aria-hidden="true">${lit.map(([k]) => sw(k)).join('')}</span>${lit.length} ${lit.length === 1 ? 'line' : 'lines'}<i class="chev" aria-hidden="true"></i></button>` : '') + OPTS.filter(([k]) => S.opt[k]).map(([k, n]) => `<span class="ea-leg" data-o="${k}"><span class="ea-u">${sw(k)}<span class="ea-ln">${n}</span><b class="ea-v"></b></span>${k === 'exp' ? '<b class="ea-x"></b>' : ''}</span>`).join('')
      + `<button type="button" class="ea-mem" title="Who the members are, and why">Members</button>`;
    legendRow.querySelector('.ea-mem')?.addEventListener('click', () => openMembers('F'));
    legendRow.querySelector('.ea-fold')?.addEventListener('click', () => { S.shut = !S.shut; paintLegend(); (legendRow.querySelector('.ea-fold') as HTMLElement | null)?.focus({ preventScroll:true }) });
    legend(hover);
  }
  function legend(i: number | null) {
    if (!active() || !cums) return;
    const k = i === null || i === undefined || i < 0 ? lastVisible() : Math.min(i, ctx.brokerEnd);
    const put = (o: Opt, text: string, cls = '') => { const b = legendRow.querySelector(`.ea-leg[data-o="${o}"] .ea-v`) as HTMLElement | null; if (b) { b.textContent = text; b.className = 'ea-v ' + cls } };
    const v = (a: Float64Array) => Number.isFinite(a[k]) ? a[k] : NaN;
    const money = (x: number) => Number.isFinite(x) ? rupiah(x) : '—';
    put('fol', money(v(cums.fol)), tone(v(cums.fol))); put('abs', money(v(cums.abs)), tone(v(cums.abs)));
    const gz = on!.gz[k];
    put('exp', money(v(cums.exp)), tone(v(cums.exp)));
    const x = legendRow.querySelector('.ea-leg[data-o="exp"] .ea-x') as HTMLElement | null;
    if (x) x.textContent = Number.isFinite(gz) ? `gap ${signed(gz, 1)} sd` : '';
    const s = on!.session[k], d = s >= 0 ? data!.days.d[s] : null, who = d && data!.days.sm[s] ? data!.switchers[d] : null;
    const a = firstVisible(), b = lastVisible(), inView = (at: number[]) => at.filter(c => c >= a && c <= b).length;
    put('sw', who ? who.map(w => `${w.code} ${w.side}`).join(', ') : `${inView(markAt.sw)} in view`);
    /* A4: the break's z at the pointer; A6: on a marked session the members' cost and how many, else the marks in view;
       A7: on a marked session the move from low to low, else the valleys in view */
    const bz = on!.bz[k];
    put('brk', Number.isFinite(bz) ? `z ${signed(bz, 1)}` : '—', Number.isFinite(bz) ? tone(bz) : '');
    const u = d && data!.days.um[s] ? data!.under[d] : null;
    put('und', u ? `${ctx.priceText(u.cost)} · ${u.count}` : `${inView(markAt.und)} in view`);
    const vl = d && data!.days.vm[s] ? data!.valleys[d] : null;
    put('val', vl ? `${signed(vl.move * 100, 1)}%` : `${inView(markAt.val)} in view`, vl ? tone(vl.move) : '');
  }
  /* the pointer's candle, or null when it is away: then the legend reads the last candle in view (C-03; ctx.lastTipIdx
     keeps the last candle hovered, so it is not the pointer's state) */
  let hover: number | null = null;
  ctx.onCross(i => { hover = i; legend(i) });

  /* ---- the Members window (the Broker inventory window's frame) ---- */
  /* the first open fits the window to its rows (no blank space under the table, UI_TABLES_LAYOUT.md); a place or size the
     user gives it is kept (ui/floatwin.ts, ml.win.edgeAlgo) */
  function openMembers(tab: Tab) {
    if (!data) return;
    S.tab = tab;
    const o = { id:'edgeAlgo', title:'EDGE algo · members', w:Math.min(780, innerWidth - 24), h:Math.min(560, innerHeight - 24),
      x:Math.max(12, Math.round((innerWidth - Math.min(780, innerWidth - 24)) / 2)), y:Math.max(12, Math.round(innerHeight * .1)), minW:300, minH:220,
      onResize:() => { if (document.body.classList.contains('fw-dragging')) userSized = true;   /* the user's size wins over the fit */
        lastW !== getWin('edgeAlgo')?.body.clientWidth ? paintMembers() : fitRows() } };
    if (!isWinOpen('edgeAlgo')) { winOpt = o; fitMax = 0; userSized = false }
    const w = openWin(o);
    w.body.classList.add('ea-win');
    paintMembers();
  }
  /* the window's height follows its tab's rows: a shorter list shrinks it (no blank space under it), a longer one scrolls
     inside the first open's height (the window never grows over what was beside it); once the user sizes or moves it
     (ml.win.edgeAlgo), it keeps that size (check round agents_20261217-edgealgo-r1 C-07, UI_TABLES_LAYOUT.md T3) */
  let winOpt: Parameters<typeof openWin>[0] | null = null, refitting = false, fitMax = 0, userSized = false;
  function fitHeight() {
    const w = getWin('edgeAlgo');
    if (!w || !winOpt || refitting || userSized || store.get('ml.win.edgeAlgo')) return;   /* saved only when the user moves or sizes it */
    const sc = w.body.querySelector('.pw-scroll') as HTMLElement | null, t = sc?.firstElementChild as HTMLElement | null;
    if (!sc || !t) return;
    sc.style.flex = ''; sc.style.height = ''; sc.querySelectorAll('tbody tr').forEach(r => ((r as HTMLElement).style.height = ''));
    /* fractional heights (a table's rows are not whole pixels): the window rounded up, never a part of a row under its foot */
    const spare = sc.clientHeight - t.getBoundingClientRect().height, h = Math.max(winOpt.minH ?? 220, Math.min(fitMax || winOpt.h, Math.ceil(w.el.getBoundingClientRect().height - spare)));
    if (!fitMax) fitMax = h;
    if (Math.abs(h - w.el.offsetHeight) <= 4) { fitRows(); return }
    const r = w.el.getBoundingClientRect();
    refitting = true; w.close();
    const v = openWin({ ...winOpt, h, x:Math.round(r.left), y:Math.round(r.top) }); v.body.classList.add('ea-win');
    paintMembers(); refitting = false;
  }
  let lastW = 0;
  /* the table's columns at equal gaps and its list in whole rows, each row stretched (at most 1.5x) to fill the window */
  function fitRows() {
    const w = getWin('edgeAlgo'), sc = w?.body.querySelector('.pw-scroll') as HTMLElement | null, t = sc?.querySelector('table') as HTMLTableElement | null;
    if (!sc || !t) return;
    sc.style.flex = ''; sc.style.height = '';
    sc.querySelectorAll('tbody tr').forEach(r => ((r as HTMLElement).style.height = ''));
    equalGaps(t);
    /* whole rows (shared/table-fit.ts fillList: the first row's half border of a collapsed table counted, the rows on the
       layout's grid and the list ending on its last whole row; EXEC-TERMINAL-REFINE R28 moved this window's own fix there) */
    const avail = sc.getBoundingClientRect().height;
    sc.style.flex = 'none';
    /* a mark's list (A4-A7): rows of different heights (the members named under each session); the rows that fit whole,
       each given the same extra (at most half its own height) so the list ends on a whole row (UI_TABLES_LAYOUT.md T2) */
    if (S.tab !== 'F' && S.tab !== 'A') {
      const trs = [...t.tBodies[0].rows], hs = trs.map(r => r.getBoundingClientRect().height), head = t.tHead?.getBoundingClientRect().height || 0;
      const fr = sc.offsetHeight - sc.clientHeight;
      let k = 0, used = head;
      while (k < hs.length && used + hs[k] <= avail + 0.25) used += hs[k++];
      if (k === hs.length || k === 0) { sc.style.height = (k ? used : avail) + fr + 'px'; return }
      const e = Math.min((avail - used) / k, ...hs.slice(0, k).map(h => h / 2));
      trs.forEach((r, i) => (r.style.height = (hs[i] + e).toFixed(2) + 'px'));
      const top = sc.getBoundingClientRect().top + sc.clientTop, end = trs[k - 1].getBoundingClientRect().bottom;
      sc.style.height = (end - top + fr) + 'px';
      return;
    }
    fillList(sc, avail);
  }
  function paintMembers() {
    const w = getWin('edgeAlgo'); if (!w || !data) return;
    const d = data, end = ctx.dates[Math.max(0, lastVisible())] ?? d.through, inView = pickAt(d.picks, end);
    const p = (S.pick === 'view' ? inView : d.picks.find(k => k.from === S.pick)) || inView;
    if (!p) { w.body.innerHTML = `<p class="ea-empty">No pick in the chart's range.</p>`; return }
    /* a narrow window says the stock and the window's length (the pick's date is in the select, its window in the foot): no
       figure cut with "…" (KNOWN SLOP KS-01) */
    /* measured, not guessed from the body's width (C-05): the longest of these that the header shows whole */
    { const subEl = w.el.querySelector('.fw-sub') as HTMLElement | null;
      for (const t of [`${ctx.SYMBOL} · chosen ${dmy(p.from)} from ${p.sessions} sessions${p.window ? ` (${dmy(p.window[0])} – ${dmy(p.window[1])})` : ''} · Regular`,
                       `${ctx.SYMBOL} · chosen ${dmy(p.from)} · ${p.sessions} sessions`, `${ctx.SYMBOL} · ${p.sessions} sessions`, ctx.SYMBOL]) {
        w.setSub(esc(t)); if (!subEl || subEl.scrollWidth <= subEl.clientWidth + 0.5) break } }
    const eps0 = eps;
    /* Followers and Absorbers, then one tab per mark that is on (UD309); a tab of a mark switched off falls back to Followers */
    const counts: Record<Tab, number> = { F:p.F.length, A:p.A.length, B:epsB.length, S:eps0.length, U:epsU.length, V:Object.keys(d.valleys).length };
    const tabList: [Tab, string][] = [['F', 'Followers'], ['A', 'Absorbers'], ...MARKS.filter(([k]) => S.opt[k]).map(([, t, name]) => [t, name] as [Tab, string])];
    if (!tabList.some(([k]) => k === S.tab)) S.tab = 'F';
    const tabs = tabList.map(([k, t]) => `<button type="button" data-tab="${k}" class="${S.tab === k ? 'active' : ''}" aria-pressed="${S.tab === k}">${t} ${counts[k]}</button>`).join('');
    const okPicks = d.picks.filter(k => k.status === 'ok').slice().reverse();
    const sel = `<select class="side-select ea-pick" aria-label="Chosen on"><option value="view"${S.pick === 'view' ? ' selected' : ''}>Follows chart (${dmy(inView?.from || p.from)})</option>${okPicks.map(k => `<option value="${k.from}"${S.pick === k.from ? ' selected' : ''}>Chosen ${dmy(k.from)}</option>`).join('')}</select>`;
    const endK = sessionAt(d.days, end), foreign = foreignPerSession(), fit = fitOf(d.days, endK, foreign);
    const fitText = Number.isFinite(fit.followers) ? `Fit, last ${fit.sessions} sessions: followers <b>${signed(fit.followers)}</b>${Number.isFinite(fit.foreign) ? ` · Foreign <b>${signed(fit.foreign)}</b>` : ''}` : '';
    const a = firstVisible(), b = lastVisible(), bw = lastW = w.body.clientWidth, narrow = bw < 600, tiny = bw < 420;
    let body = '', foot = '';
    if (S.tab === 'F' || S.tab === 'A') {
      const rows = S.tab === 'F' ? p.F : p.A, col = S.tab === 'F' ? C.fol : C.abs;
      const nets = netInView(a, b);
      body = rows.length ? `<div class="pw-scroll"><table class="pw-t ea-t"><thead><tr><th>Member</th><th title="Broker P&amp;L's Corr. over the ${p.sessions} sessions it was chosen on">Corr.</th><th title="Its buy and sell value over those sessions, as a share of every member's">${tiny ? 'Share' : 'Share of activity'}</th><th title="Its net value (buy − sell) on the Regular board from the first to the last candle in view">Net in view</th>${tiny ? '' : '<th>In the group since</th>'}</tr></thead><tbody>${rows.map(m => {
        const n = nets.get(`${m.code}|${m.side === 'F' ? 'Foreign' : 'Domestic'}`) ?? NaN, since = memberSince(d.picks, p, S.tab as 'F' | 'A', m.code, m.side);
        /* the broker's name inside the member's cell (one left-aligned column: equal gaps, UI_TABLES_LAYOUT.md T1); a narrow
           window keeps it in the row's title */
        return `<tr title="${esc(`${m.code} ${m.side === 'F' ? 'foreign' : 'domestic'} clients${nameOf(m.code) ? ' · ' + nameOf(m.code) : ''}`)}"><td><span class="rp-dot" style="background:${col}"></span><b class="pw-code">${esc(m.code)}</b> <span class="ea-ty ea-${m.side}">${m.side}</span>${narrow || !nameOf(m.code) ? '' : ` <span class="ea-nm">${esc(nameOf(m.code))}</span>`}</td><td class="${tone(m.corr)}">${signed(m.corr)}</td><td>${(m.share * 100).toFixed(1)}%</td><td class="${tone(n)}">${Number.isFinite(n) ? rupiah(n) : '—'}</td>${tiny ? '' : `<td>${since === d.picks[0].from && !d.whole ? `${dmy(since)} or earlier` : dmy(since)}</td>`}</tr>` }).join('')}</tbody></table></div>`
        : `<p class="ea-empty">${p.status === 'short_history' ? `No members were chosen on ${dmy(p.from)}: it had ${p.sessions} sessions of broker data before it, and a pick needs 120.`
          : p.status === 'few_members' ? `No members were chosen on ${dmy(p.from)}: fewer than 3 members followed the price over the ${p.sessions} sessions before it.`
          : `${S.tab === 'F' ? 'No follower' : 'No absorber'} in this pick.`}</p>`;
      foot = S.tab === 'F'
        ? `Followers: of the 40 most active members (a broker on one investor side: F foreign clients, D domestic clients), up to 15 whose daily net buying moved most with the daily price over the ${p.sessions} sessions before ${dmy(p.from)} (Corr. 0.10 or more to enter; a member stays while it ranks in the top 22 with 0.05 or more). Chosen again on the first session of each month from earlier sessions only, so a past line never changes. The line adds up their net value from the first candle in view.`
        : `Absorbers: of the same 40, up to 15 whose daily net buying moved most against the price (Corr. −0.10 or less to enter): they buy the falls and sell the rises. Every session the net of all members adds up to zero, so the absorbers and the followers are mostly each other's other side.`;
    } else if (S.tab === 'B') {
      /* A4: each episode's last session, the followers it read (the pick 80 sessions earlier), their Corr. now and before */
      const ev = epsB.slice().reverse();
      body = ev.length ? `<div class="pw-scroll"><table class="pw-t ea-t ea-swt"><thead><tr><th>Session and members</th><th title="Corr. of those followers' daily net buying with the daily price over the last 20 sessions">${narrow ? 'Last 20' : 'Corr., last 20'}</th><th title="The same Corr. over the 60 sessions before those 20">${narrow ? 'Before' : '60 before'}</th><th title="Fisher z of the change: −2 or less is a break">z</th></tr></thead><tbody>${ev.map(e => {
        const k = d.days.d.indexOf(e.last), bk = d.breaks[e.last], pk = bk?.pick, pick = pk ? d.picks.find(x => x.from === pk) : null, r20 = bk?.r20, r60 = bk?.r60, z = d.days.bz[k];
        const who = pick ? narrow ? ` (${pick.F.length})` : `: ${pick.F.map(m => `${esc(m.code)} ${m.side}`).join(', ')}` : '';
        return `<tr><td class="ea-sws"><span class="rp-dot" style="background:${C.brk}"></span><b>${dmy(e.last)}</b>${e.days.length > 1 ? ` <small class="ea-n">${e.days.length} sessions from ${dmy(e.start)}</small>` : ''}${pk ? `<br><small class="ea-who">followers chosen ${dmy(pk)}${who}</small>` : ''}</td><td class="${tone(r20 ?? 0)}">${r20 === null || r20 === undefined ? '—' : signed(r20)}</td><td class="${tone(r60 ?? 0)}">${r60 === null || r60 === undefined ? '—' : signed(r60)}</td><td class="${tone(z ?? 0)}">${z === null || z === undefined ? '—' : signed(z, 1)}</td></tr>` }).join('')}</tbody></table></div>`
        : `<p class="ea-empty">No correlation break on ${esc(ctx.SYMBOL)} in the published history. It is rare: the followers chosen before both windows move against the price over 20 sessions (a Fisher z of −2 or less against the 60 sessions before), keep buying and the price falls one standard deviation over 10 sessions.</p>`;
      foot = 'Correlation break: the followers chosen before both windows (the pick in force 80 sessions earlier) turn against the price over the last 20 sessions compared with the 60 before them, are net buyers over the last 10 sessions, and the price fell one standard deviation over 10 sessions. Tested on 20 stocks from 2022 to 2026: rare and not significant. A description, not a signal (unproven).';
    } else if (S.tab === 'U') {
      /* A6: each episode's last session, the members below their own cost (the six that bought most, the rest counted) */
      const ev = epsU.slice().reverse();
      body = ev.length ? `<div class="pw-scroll"><table class="pw-t ea-t ea-swt"><thead><tr><th title="Each marked episode's last session, and the members that bought most below their own average buy price (their price)">Session and members</th>${tiny ? '' : `<th title="The price over the 10 sessions to the session, in standard deviations of its own daily moves">${narrow ? 'Price' : 'Price, 10 sessions'}</th>`}<th title="Their net value over the last 10 sessions, as a share of the stock's traded value">Their net</th><th title="Their combined average buy price over the 60 sessions, less the cash dividends that went ex after a buy">${narrow ? 'Cost' : 'Their cost'}</th></tr></thead><tbody>${ev.map(e => {
        /* a narrow window names the two largest buyers (rows of about the same height, so the list ends on whole rows with
           little growth, UI_TABLES_LAYOUT.md T2); a wide one six */
        const k = d.days.d.indexOf(e.last), u = d.under[e.last], pz = d.days.pz10[k], top = u ? u.members.slice(0, narrow ? 2 : 6) : [];
        return `<tr><td class="ea-sws"><span class="rp-dot" style="background:${C.und}"></span><b>${dmy(e.last)}</b>${e.days.length > 1 ? ` <small class="ea-n">${e.days.length} sessions from ${dmy(e.start)}</small>` : ''}${top.length ? `<br><span class="ea-who">${top.map(m => `<span class="ea-w"><b class="pw-code">${esc(m.code)}</b> <span class="ea-ty ea-${m.side}">${m.side}</span> <small>${ctx.priceText(m.cost)}</small></span>`).join(' ')}${u && u.count > top.length ? ` <small class="ea-n">and ${u.count - top.length} more</small>` : ''}</span>` : ''}</td>${tiny ? '' : `<td class="${tone(pz ?? 0)}">${pz === null || pz === undefined ? '—' : `${signed(pz, 1)} sd`}</td>`}<td class="up">${u ? `+${(u.share * 100).toFixed(1)}%` : '—'}</td><td>${u ? ctx.priceText(u.cost) : '—'}</td></tr>` }).join('')}</tbody></table></div>`
        : `<p class="ea-empty">No session on ${esc(ctx.SYMBOL)} in the published history where members kept buying below their own cost in a fall, together 22% or more of the traded value.</p>`;
      foot = 'Below cost: of the 40 most active members over 60 sessions, those that built a net position, kept buying over the last 10 sessions and now see the price under their own average buy price (less dividends), in a fall of one standard deviation over 10 sessions; marked when they bought 22% or more of the traded value. Their cost is the row of amber dots on the price chart. Tested on 20 stocks from 2022 to 2026: weak, in the expected direction. A description, not a signal (unproven).';
    } else if (S.tab === 'V') {
      /* A7: each valley, newest first: its two lows, the price move between them, the followers' net between them */
      const ev = Object.keys(d.valleys).sort().reverse();
      body = ev.length ? `<div class="pw-scroll"><table class="pw-t ea-t ea-swt"><thead><tr><th>Session and lows</th><th title="The adjusted price from the first low to the second">${narrow ? 'Low to low' : 'Price, low to low'}</th><th title="The followers' net value from the session after the first low to the second low">${narrow ? 'Followers' : "Followers' net"}</th></tr></thead><tbody>${ev.map(x => {
        const v = d.valleys[x];
        return `<tr><td class="ea-sws"><span class="rp-dot" style="background:${C.val}"></span><b>${dmy(x)}</b><br><small>lows ${dmy(v.low1)} and ${dmy(v.low2)}</small></td><td class="${tone(v.move)}">${signed(v.move * 100, 1)}%</td><td class="${tone(v.net)}">${rupiah(v.net)}</td></tr>` }).join('')}</tbody></table></div>`
        : `<p class="ea-empty">No valley divergence on ${esc(ctx.SYMBOL)} in the published history: a low 3% or more under the low 10 to 60 sessions before it, with the followers net buyers between the two.</p>`;
      foot = 'Valley divergence: the price makes a low at least 3% under the previous low 10 to 60 sessions before it, while the followers were net buyers between the two lows; it is known 3 sessions after the second low. Tested on 20 stocks from 2022 to 2026: +1.2% over 20 sessions, not significant. A description, not a signal (unproven).';
    } else {
      const ev = eps0.slice().reverse();
      /* one left-aligned column (the session, its episode and the members that switched under it), the figures right-aligned */
      body = ev.length ? `<div class="pw-scroll"><table class="pw-t ea-t ea-swt"><thead><tr><th>Session and members</th><th title="The price over the 20 sessions to the session, in standard deviations of its own daily moves">${tiny ? 'Price' : 'Price, 20 sessions'}</th><th title="The switched members' net value over the 20 sessions, as a share of the stock's traded value">Their net</th></tr></thead><tbody>${ev.map(e => {
        const k = d.days.d.indexOf(e.last), who = d.switchers[e.last] || [], pz = d.days.pz[k], ss = d.days.ss[k];
        return `<tr><td class="ea-sws"><span class="rp-dot" style="background:${C.sw}"></span><b>${dmy(e.last)}</b>${e.days.length > 1 ? ` <small class="ea-n">${e.days.length} sessions from ${dmy(e.start)}</small>` : ''}${who.map(w => `<br><b class="pw-code">${esc(w.code)}</b> <span class="ea-ty ea-${w.side}">${w.side}</span> <small>usually ${signed(w.long)}, last 20 ${signed(w.short)}</small>`).join('')}</td><td class="${tone(pz ?? 0)}">${pz === null || pz === undefined ? '—' : `${signed(pz, 1)} sd`}</td><td class="up">${ss === null || ss === undefined ? '—' : `+${(ss * 100).toFixed(1)}%`}</td></tr>` }).join('')}</tbody></table></div>`
        : `<p class="ea-empty">No style switch on ${esc(ctx.SYMBOL)} in the published history. It is rare: a member whose buying usually moves with the price (Corr. 0.15 or more over 120 sessions) buys steadily through a fall of one standard deviation over 20 sessions (its Corr. −0.10 or less, net buying, one-sided), together 2% or more of the traded value.</p>`;
      foot = 'Style switch: a member that usually pushes the price up when it buys starts buying into a fall instead (its 20-session Corr. turns negative while it keeps buying). Tested on 20 stocks from 2022 to 2026 on only 23 events: a description, not a signal (unproven).';
    }
    /* the pick's list belongs to the members' tabs; a mark's tab lists its own sessions (the list would change nothing) */
    w.body.innerHTML = `<div class="pw-ctl ea-ctl"><div class="seg" role="group" aria-label="Group">${tabs}</div>${S.tab === 'F' || S.tab === 'A' ? sel : ''}<span class="ea-fit">${fitText}</span></div>${body}<p class="pw-foot ea-foot">${foot}</p>`;
    /* the tabs on one line, or a list of choices when they do not fit the window (no tab cut or pushed out, KNOWN SLOP KS-01,
       KS-04) */
    const ctl = w.body.querySelector('.ea-ctl') as HTMLElement, seg = ctl.querySelector('.seg') as HTMLElement;
    if (seg.offsetWidth > ctl.clientWidth + 0.5)
      seg.outerHTML = `<select class="side-select ea-grp" aria-label="Group">${tabList.map(([k, t]) => `<option value="${k}"${S.tab === k ? ' selected' : ''}>${t} ${counts[k]}</option>`).join('')}</select>`;
    fitRows(); fitHeight();
    w.body.querySelectorAll<HTMLElement>('[data-tab]').forEach(x => x.addEventListener('click', () => { S.tab = x.dataset.tab as Tab; paintMembers(); (getWin('edgeAlgo')?.body.querySelector(`[data-tab="${S.tab}"]`) as HTMLElement | null)?.focus({ preventScroll:true }) }));
    w.body.querySelector('.ea-grp')?.addEventListener('change', e => { S.tab = (e.target as HTMLSelectElement).value as Tab; paintMembers(); (getWin('edgeAlgo')?.body.querySelector('.ea-grp') as HTMLElement | null)?.focus({ preventScroll:true }) });
    w.body.querySelector('.ea-pick')?.addEventListener('change', e => { S.pick = (e.target as HTMLSelectElement).value; paintMembers(); (getWin('edgeAlgo')?.body.querySelector('.ea-pick') as HTMLElement | null)?.focus({ preventScroll:true }) });
  }
  /* each member's Regular net value over the candles in view, from the Flow Timeline's combos (the broker files loaded) */
  function netInView(a: number, b: number) {
    const out = new Map<string, number>();
    for (const c of ctx.COMBOS || []) {
      if (c.board !== 'Regular') continue;
      let s = 0; for (let i = a; i <= b; i++) s += c.net[i] || 0;
      const k = `${c.broker}|${c.investor}`; out.set(k, (out.get(k) || 0) + s);
    }
    return out;
  }
  /* the Foreign Regular net per session (a daily chart only: one candle is one session), for the window's fit */
  function foreignPerSession(): (number | null)[] | undefined {
    if (!data || (M.tf && M.tf !== 'D') || dayOf || !(ctx.COMBOS || []).length) return undefined;
    return data.days.d.map(d => { const i = ctx.idxByTime.get(d); if (i === undefined || i > ctx.brokerEnd) return null;
      let s = 0; for (const c of ctx.COMBOS) if (c.board === 'Regular' && c.investor === 'Foreign') s += c.net[i] || 0; return s });
  }
  let names: Record<string, { name: string }> = {};
  M.brokerInfo?.then((v: any) => { names = v || {} }, () => {});
  const nameOf = (code: string) => (names[code]?.name || '').replace(/\s+(Sekuritas|Securities)\b.*$/i, '');

  /* ---- the sessions on the candles ---- */
  function candleOfDate(d: string): number {
    if (dayOf && M.intraday) { const j = M.intraday.days.indexOf(d); if (j < 0) return -1; for (let i = 0; i < N; i++) if (dayOf[i] === j) return i; return -1 }
    const key = M.tf && M.tf !== 'D' && M.barOf ? M.barOf(d) : d;
    const i = key ? ctx.idxByTime.get(key) : undefined;
    return i === undefined ? -1 : i;
  }
  const life = lifeId();                                     // a file that arrives after the page was built again is dropped
  function take(d: AlgoData) {
    if (life !== lifeId()) return;
    data = d; loading = false;
    on = onCandles(d.days, N, candleOfDate, dayOf, M.intraday?.days, d.under);
    eps = episodes(d.days); epsB = episodes(d.days, 'bm'); epsU = episodes(d.days, 'um'); start = -1; cums = null;
    markAt = { brk:epsB.map(e => candleOfDate(e.start)), sw:eps.map(e => candleOfDate(e.start)), und:epsU.map(e => candleOfDate(e.start)),
               val:Object.keys(d.valleys).sort().map(candleOfDate) };
    paint();
  }
  paint();
  /* the recent part first (the chart's last two years), then the older one; a part that fails says so on the button */
  if (ref?.files?.length) {
    const recentRef = ref.files.find(f => f.part === 'recent'), olderRef = ref.files.find(f => f.part === 'older');
    (async () => {
      const recent = await download({ url:recentRef!.url, sha:recentRef!.sha256, bytes:recentRef!.bytes, name:'algo/recent' }) as unknown as AlgoPart;
      take(joinParts(recent));
      if (olderRef && olderRef.rows) {
        const older = await download({ url:olderRef.url, sha:olderRef.sha256, bytes:olderRef.bytes, name:'algo/older' }) as unknown as AlgoPart;
        take(joinParts(recent, older));
      }
    })().catch(() => { if (life !== lifeId()) return; failed = true; loading = false; paint() });
  }
  const api = { paint, state:() => ({ on:S.on, opt:{ ...S.opt }, data, active:active(), start }), series:{ fol:folS, abs:absS, exp:expS, band, cost:costS },
                markers:() => marks.markers(), cumLine, timeOf:(i: number) => times[i] };
  ($('flowChart') as any).__edgeAlgo = api;                 // the look check's handle (as #chart.__smoothNav)
  return api;
}
