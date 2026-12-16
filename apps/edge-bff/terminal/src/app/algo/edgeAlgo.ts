/* FUTURE_PLAN EDGE-ALGO-FLOW (the user 2026-12-15: "ada toggle mau tambah edge algo atau tidak, jika toggle on maka ada
   opsi ke 4 tersebut"; "EDGE algo boxnya taro di sebelah kiri Board All"; UD276): the EDGE algo button of the Flow
   Timeline, its pop (one switch and the four lines A1 Followers, A2 Absorbers, A3 Price-explained, A5 Style switch), the
   lines on their own scale (the Default bars stay; the Default cumulative line turns thin grey), each line's value in the
   legend at the pointer, and the Members window (framed as the Broker inventory window: tabs Followers, Absorbers, Style
   switch; no x or + button, the rule chooses the members). Nothing is computed here but sums from the first candle in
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

type Opt = 'fol' | 'abs' | 'exp' | 'sw';
/* the lines' colours: the approved mockup's (2026-12-15); a series colour, not a selected state */
const C = { fol:'#0070f3', abs:'#7928ca', exp:'#0070f3', sw:'#12a594', band:'rgba(245,166,35,.18)' };
export const OPTS: [Opt, string, string, string][] = [
  ['fol', 'Followers', 'A1', 'Buying that moves most with the price'],
  ['abs', 'Absorbers', 'A2', 'The other side: they buy the falls'],
  ['exp', 'Price-explained', 'A3', 'Dashed: what the price alone explains. Amber: bought more than the fall explains'],
  ['sw', 'Style switch', 'A5', 'A follower that kept buying through a fall (rare)']];
/* the page's life: the switch and the four choices survive a timeframe switch (the module stays loaded), not a reload */
export const S = { on:false, opt:{ fol:true, abs:false, exp:true, sw:true } as Record<Opt, boolean>, tab:'F' as 'F' | 'A' | 'S', pick:'view' };

const esc = (s: string) => s.replace(/[&<>"]/g, c => ({ '&':'&amp;', '<':'&lt;', '>':'&gt;', '"':'&quot;' }[c] as string));
const dmy = (d: string) => dateFormat('en-GB', { day:'2-digit', month:'short', year:'numeric', timeZone:'UTC' }).format(new Date(d + 'T00:00:00Z')).replace('Sept', 'Sep');   // the cached formatter (data/intlCache.ts)
const signed = (v: number, d = 2) => (v > 0 ? '+' : v < 0 ? '−' : '') + Math.abs(v).toFixed(d);
const tone = (v: number) => v > 0 ? 'up' : v < 0 ? 'down' : '';
const sw = (k: Opt) => k === 'sw' ? `<i class="ea-tri" style="--c:${C.sw}"></i>`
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
  document.addEventListener('click', e => { if (!pop.hidden && !host.contains(e.target as Node)) close() });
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
  flowChart.priceScale('edgeband').applyOptions({ visible:false, scaleMargins:{ top:0, bottom:0 } } as any);
  const fitScale = () => { try { const m = (flowChart.priceScale('left').options() as any).scaleMargins; flowChart.priceScale('edge').applyOptions({ visible:false, scaleMargins:m } as any) } catch { /* not yet */ } };
  new ResizeObserver(() => requestAnimationFrame(fitScale)).observe($('flowChart'));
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
    if (!force && s === start && cums) return;
    start = s;
    cums = { fol:cumulative(on!.fol, on!.has, s, dayOf), abs:cumulative(on!.abs, on!.hasAbs, s, dayOf), exp:cumulative(on!.exp, on!.hasExp, s, dayOf) };
    if (S.opt.fol) folS.setData(lineData(cums.fol));
    if (S.opt.abs) absS.setData(lineData(cums.abs));
    if (S.opt.exp) expS.setData(lineData(cums.exp));
    legend(ctx.lastTipIdx);
  }
  let raf = 0;
  ctx.chart.timeScale().subscribeVisibleLogicalRangeChange(() => { if (!active()) return; cancelAnimationFrame(raf); raf = requestAnimationFrame(() => drawLines()) });

  function paint() {
    const live = active();
    folS.applyOptions({ visible:live && S.opt.fol }); absS.applyOptions({ visible:live && S.opt.abs }); expS.applyOptions({ visible:live && S.opt.exp });
    band.applyOptions({ visible:live && S.opt.exp }); anchor.applyOptions({ visible:live && S.opt.sw });
    if (live) {
      fitScale();
      band.setData(times.map((time, i) => on!.gm[i] ? { time, value:1 } : { time }));
      anchor.setData(times.map(time => ({ time, value:0 })));
      const at = new Set<number>();
      marks.setMarkers(S.opt.sw ? eps.flatMap(e => { const i = candleOfDate(e.start); if (i < 0 || at.has(i)) return []; at.add(i);
        return [{ time:times[i], position:'aboveBar', color:C.sw, shape:'arrowUp', text:'' }] }) as any : []);
      drawLines(true);
    } else marks.setMarkers([]);
    cumLine?.applyOptions(live ? { color:'#a3a3a3', lineWidth:1 } : { color:'#171717', lineWidth:2 });
    paintButton(); paintPop(); paintLegend();
    if (isWinOpen('edgeAlgo')) paintMembers();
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
    (pop.querySelector('.ea-when') as HTMLElement).textContent = p ? `chosen ${dmy(p.from)} · ${p.sessions} sessions` : '';
    (pop.querySelector('[data-act="members"]') as HTMLButtonElement).disabled = !data || !data.picks.some(k => k.status === 'ok');
  }

  /* ---- the legend: each line with its value at the pointer, then Members ---- */
  const legendRow = document.createElement('span');
  legendRow.className = 'ea-legrow'; legendRow.hidden = true;
  document.querySelector('#flowBody .flow-legend')?.appendChild(legendRow);
  function paintLegend() {
    const live = active();
    legendRow.hidden = !live; document.querySelector('#flowBody .flow-legend')?.classList.toggle('ea-on', live);
    legendRow.innerHTML = !live ? '' : OPTS.filter(([k]) => S.opt[k]).map(([k, n]) => `<span class="ea-leg" data-o="${k}">${sw(k)}<span class="ea-ln">${n}</span><b class="ea-v"></b>${k === 'exp' ? '<b class="ea-x"></b>' : ''}</span>`).join('')
      + `<button type="button" class="ea-mem" title="Who the members are, and why">Members</button>`;
    legendRow.querySelector('.ea-mem')?.addEventListener('click', () => openMembers('F'));
    legend(ctx.lastTipIdx);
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
    const inView = eps.filter(e => { const c = candleOfDate(e.start); return c >= firstVisible() && c <= lastVisible() }).length;
    put('sw', who ? who.map(w => `${w.code} ${w.side}`).join(', ') : `${inView} in view`);
  }
  ctx.onCross(i => legend(i));

  /* ---- the Members window (the Broker inventory window's frame) ---- */
  /* the first open fits the window to its rows (no blank space under the table, UI_TABLES_LAYOUT.md); a place or size the
     user gives it is kept (ui/floatwin.ts, ml.win.edgeAlgo) */
  function openMembers(tab: 'F' | 'A' | 'S') {
    if (!data) return;
    S.tab = tab;
    const kept = isWinOpen('edgeAlgo') || !!store.get('ml.win.edgeAlgo');
    const o = { id:'edgeAlgo', title:'EDGE algo · members', w:Math.min(780, innerWidth - 24), h:Math.min(560, innerHeight - 24),
      x:Math.max(12, Math.round((innerWidth - Math.min(780, innerWidth - 24)) / 2)), y:Math.max(12, Math.round(innerHeight * .1)), minW:300, minH:220,
      onResize:() => { lastW !== getWin('edgeAlgo')?.body.clientWidth ? paintMembers() : fitRows() } };
    let w = openWin(o);
    w.body.classList.add('ea-win');
    paintMembers();
    if (kept) return;
    const sc = w.body.querySelector('.pw-scroll') as HTMLElement | null, t = sc?.firstElementChild as HTMLElement | null;
    if (sc) { sc.style.flex = ''; sc.style.height = ''; sc.querySelectorAll('tbody tr').forEach(r => ((r as HTMLElement).style.height = '')) }
    const spare = sc && t ? sc.clientHeight - t.offsetHeight : 0, h = Math.max(o.minH, Math.round(w.el.offsetHeight - spare));
    if (spare > 4) { w.close(); w = openWin({ ...o, h }); w.body.classList.add('ea-win'); paintMembers() } else fitRows();
  }
  let lastW = 0;
  /* the table's columns at equal gaps and its list in whole rows, each row stretched (at most 1.5x) to fill the window */
  function fitRows() {
    const w = getWin('edgeAlgo'), sc = w?.body.querySelector('.pw-scroll') as HTMLElement | null, t = sc?.querySelector('table') as HTMLTableElement | null;
    if (!sc || !t) return;
    sc.style.flex = ''; sc.style.height = '';
    sc.querySelectorAll('tbody tr').forEach(r => ((r as HTMLElement).style.height = ''));
    equalGaps(t);
    const avail = sc.clientHeight, natural = t.offsetHeight;
    sc.style.flex = 'none';
    /* every row fits (the first open fits the window to them): the list is the table's own height; a collapsed border gives
       the first row half a pixel more than the others, which fillList's one row height would count as a row too many */
    if (natural <= avail + 1 && avail - natural <= 2) { sc.style.height = natural + 'px'; return }
    fillList(sc, avail);
    /* the browser lays rows out on its own 1/64 px grid: the list ends on the bottom of its last whole row, so no sliver of
       the next row shows under it (KNOWN SLOP KS-03: a row cut at the list's foot) */
    const top = sc.getBoundingClientRect().top + sc.clientTop, bottom = top + sc.clientHeight;
    const rows = [...t.tBodies[0].rows].map(r => r.getBoundingClientRect());
    const k = rows.findIndex(r => r.bottom > bottom + 0.25);
    if (k > 0 && rows[k].top < bottom - 0.25) sc.style.height = (rows[k - 1].bottom - top + sc.offsetHeight - sc.clientHeight) + 'px';
  }
  function paintMembers() {
    const w = getWin('edgeAlgo'); if (!w || !data) return;
    const d = data, end = ctx.dates[Math.max(0, lastVisible())] ?? d.through, inView = pickAt(d.picks, end);
    const p = (S.pick === 'view' ? inView : d.picks.find(k => k.from === S.pick)) || inView;
    if (!p) { w.body.innerHTML = `<p class="ea-empty">No pick in the chart's range.</p>`; return }
    /* a narrow window says the stock and the window's length (the pick's date is in the select, its window in the foot): no
       figure cut with "…" (KNOWN SLOP KS-01) */
    w.setSub(esc(w.body.clientWidth < 520 ? `${ctx.SYMBOL} · ${p.sessions} sessions`
      : `${ctx.SYMBOL} · chosen ${dmy(p.from)} from ${p.sessions} sessions${p.window ? ` (${dmy(p.window[0])} – ${dmy(p.window[1])})` : ''} · Regular`));
    const eps0 = episodes(d.days);
    const tabs = ([['F', `Followers ${p.F.length}`], ['A', `Absorbers ${p.A.length}`], ['S', `Style switch ${eps0.length}`]] as const)
      .map(([k, t]) => `<button type="button" data-tab="${k}" class="${S.tab === k ? 'active' : ''}" aria-pressed="${S.tab === k}">${t}</button>`).join('');
    const okPicks = d.picks.filter(k => k.status === 'ok').slice().reverse();
    const sel = `<select class="side-select ea-pick" aria-label="Chosen on"><option value="view"${S.pick === 'view' ? ' selected' : ''}>Follows chart (${dmy(inView?.from || p.from)})</option>${okPicks.map(k => `<option value="${k.from}"${S.pick === k.from ? ' selected' : ''}>Chosen ${dmy(k.from)}</option>`).join('')}</select>`;
    const endK = sessionAt(d.days, end), foreign = foreignPerSession(), fit = fitOf(d.days, endK, foreign);
    const fitText = Number.isFinite(fit.followers) ? `Fit, last ${fit.sessions} sessions: followers <b>${signed(fit.followers)}</b>${Number.isFinite(fit.foreign) ? ` · Foreign <b>${signed(fit.foreign)}</b>` : ''}` : '';
    const a = firstVisible(), b = lastVisible(), bw = lastW = w.body.clientWidth, narrow = bw < 600, tiny = bw < 420;
    let body = '', foot = '';
    if (S.tab !== 'S') {
      const rows = S.tab === 'F' ? p.F : p.A, col = S.tab === 'F' ? C.fol : C.abs;
      const nets = netInView(a, b);
      body = rows.length ? `<div class="pw-scroll"><table class="pw-t ea-t"><thead><tr><th>Member</th><th title="Broker P&amp;L's Corr. over the ${p.sessions} sessions it was chosen on">Corr.</th><th title="Its buy and sell value over those sessions, as a share of every member's">${tiny ? 'Share' : 'Share of activity'}</th><th title="Its net value (buy − sell) on the Regular board from the first to the last candle in view">Net in view</th>${tiny ? '' : '<th>In the group since</th>'}</tr></thead><tbody>${rows.map(m => {
        const n = nets.get(`${m.code}|${m.side === 'F' ? 'Foreign' : 'Domestic'}`) ?? NaN, since = memberSince(d.picks, p, S.tab as 'F' | 'A', m.code, m.side);
        /* the broker's name inside the member's cell (one left-aligned column: equal gaps, UI_TABLES_LAYOUT.md T1); a narrow
           window keeps it in the row's title */
        return `<tr title="${esc(`${m.code} ${m.side === 'F' ? 'foreign' : 'domestic'} clients${nameOf(m.code) ? ' · ' + nameOf(m.code) : ''}`)}"><td><span class="rp-dot" style="background:${col}"></span><b class="pw-code">${esc(m.code)}</b> <span class="ea-ty ea-${m.side}">${m.side}</span>${narrow || !nameOf(m.code) ? '' : ` <span class="ea-nm">${esc(nameOf(m.code))}</span>`}</td><td class="${tone(m.corr)}">${signed(m.corr)}</td><td>${(m.share * 100).toFixed(1)}%</td><td class="${tone(n)}">${Number.isFinite(n) ? rupiah(n) : '—'}</td>${tiny ? '' : `<td>${since === d.picks[0].from && !d.whole ? `${dmy(since)} or earlier` : dmy(since)}</td>`}</tr>` }).join('')}</tbody></table></div>`
        : `<p class="ea-empty">${S.tab === 'F' ? 'No follower' : 'No absorber'} in this pick.</p>`;
      foot = S.tab === 'F'
        ? `Followers: of the 40 most active members (a broker on one investor side: F foreign clients, D domestic clients), up to 15 whose daily net buying moved most with the daily price over the ${p.sessions} sessions before ${dmy(p.from)} (Corr. 0.10 or more to enter; a member stays while it ranks in the top 22 with 0.05 or more). Chosen again on the first session of each month from earlier sessions only, so a past line never changes. The line adds up their net value from the first candle in view.`
        : `Absorbers: of the same 40, up to 15 whose daily net buying moved most against the price (Corr. −0.10 or less to enter): they buy the falls and sell the rises. Every session the net of all members adds up to zero, so the absorbers and the followers are mostly each other's other side.`;
    } else {
      const ev = eps0.slice().reverse();
      /* one left-aligned column (the session, its episode and the members that switched under it), the figures right-aligned */
      body = ev.length ? `<div class="pw-scroll"><table class="pw-t ea-t ea-swt"><thead><tr><th>Session and members</th><th title="The price over the 20 sessions to the session, in standard deviations of its own daily moves">${tiny ? 'Price' : 'Price, 20 sessions'}</th><th title="The switched members' net value over the 20 sessions, as a share of the stock's traded value">Their net</th></tr></thead><tbody>${ev.map(e => {
        const k = d.days.d.indexOf(e.last), who = d.switchers[e.last] || [], pz = d.days.pz[k], ss = d.days.ss[k];
        return `<tr><td class="ea-sws"><span class="rp-dot" style="background:${C.sw}"></span><b>${dmy(e.last)}</b>${e.days.length > 1 ? ` <small class="ea-n">${e.days.length} sessions from ${dmy(e.start)}</small>` : ''}${who.map(w => `<br><b class="pw-code">${esc(w.code)}</b> <span class="ea-ty ea-${w.side}">${w.side}</span> <small>usually ${signed(w.long)}, last 20 ${signed(w.short)}</small>`).join('')}</td><td class="${tone(pz ?? 0)}">${pz === null || pz === undefined ? '—' : `${signed(pz, 1)} sd`}</td><td class="up">${ss === null || ss === undefined ? '—' : `+${(ss * 100).toFixed(1)}%`}</td></tr>` }).join('')}</tbody></table></div>`
        : `<p class="ea-empty">No style switch on ${esc(ctx.SYMBOL)} in the published history. It is rare: a member whose buying usually moves with the price (Corr. 0.15 or more over 120 sessions) buys steadily through a fall of one standard deviation over 20 sessions (its Corr. −0.10 or less, net buying, one-sided), together 2% or more of the traded value.</p>`;
      foot = 'Style switch: a member that usually pushes the price up when it buys starts buying into a fall instead (its 20-session Corr. turns negative while it keeps buying). Tested on 20 stocks from 2022 to 2026 on only 23 events: a description, not a signal.';
    }
    w.body.innerHTML = `<div class="pw-ctl ea-ctl"><div class="seg" role="group" aria-label="Group">${tabs}</div>${sel}<span class="ea-fit">${fitText}</span></div>${body}<p class="pw-foot ea-foot">${foot}</p>`;
    fitRows();
    w.body.querySelectorAll<HTMLElement>('[data-tab]').forEach(x => x.addEventListener('click', () => { S.tab = x.dataset.tab as 'F' | 'A' | 'S'; paintMembers(); (getWin('edgeAlgo')?.body.querySelector(`[data-tab="${S.tab}"]`) as HTMLElement | null)?.focus({ preventScroll:true }) }));
    (w.body.querySelector('.ea-pick') as HTMLSelectElement).addEventListener('change', e => { S.pick = (e.target as HTMLSelectElement).value; paintMembers(); (getWin('edgeAlgo')?.body.querySelector('.ea-pick') as HTMLElement | null)?.focus({ preventScroll:true }) });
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
    on = onCandles(d.days, N, candleOfDate, dayOf, M.intraday?.days);
    eps = episodes(d.days); start = -1; cums = null;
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
  const api = { paint, state:() => ({ on:S.on, opt:{ ...S.opt }, data, active:active(), start }), series:{ fol:folS, abs:absS, exp:expS, band }, cumLine,
                timeOf:(i: number) => times[i] };
  ($('flowChart') as any).__edgeAlgo = api;                 // the look check's handle (as #chart.__smoothNav)
  return api;
}
