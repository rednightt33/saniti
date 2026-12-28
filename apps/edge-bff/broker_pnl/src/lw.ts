/* EXEC-BROKER-PNL P5: the price charts on lightweight-charts 5.2.1 (the Terminal's version), Track 2 of the chart handoff
   (chart-hover-crosshair-zoom-handoff.md 2A-2H; the prototype's lwChart, lines 2042-2166): candles (a close line when the
   data has no open/high/low, never invented), each holder's dashed average-cost line from where the close last crossed it,
   hover and pinned states with the broker's tag, an optional pane of the group's net lots per session (big days solid)
   with the cumulative net on its own scale, the day detail of picked bars, and Alt+B's period picker.
   Fixes of the prototype's audit (verification/broker_pnl/AUDIT.md 4): D-01 Alt+B reads the date under the pointer (the
   time coordinates start after the left price axis); D-02 the day detail sits beside its bar (the same offset); D-03 a
   second click within the library's double-click time is a click too (subscribeDblClick); D-16 a chart is removed with
   the drawing it belongs to (lwDrop). The library's own crosshair is the hover state (no SVG crosshair is added, 2A). */
import { attachSmoothNav } from '../../shared/smooth-nav';
import { STEADY } from '../../shared/lw-axis';
import { CandlestickSeries, CrosshairMode, HistogramSeries, LineSeries, LineStyle, createChart, createSeriesMarkers, type IChartApi, type ISeriesApi, type MouseEventParams, type Time } from 'lightweight-charts';
import * as M from './model.ts';
import { bgName, GCOLV, grpLine, grpSet } from './groups.ts';
const esc = M.esc;
import { W } from './words.ts';
import { carriedRange, viewDates, type Carried } from './carry.ts';

const $ = <T extends Element = HTMLElement>(s: string, r: ParentNode = document) => r.querySelector(s) as T | null;
const $$ = <T extends Element = HTMLElement>(s: string, r: ParentNode = document) => [...r.querySelectorAll(s)] as T[];
export const cssv = (n: string) => getComputedStyle(document.documentElement).getPropertyValue(n).trim();
const colv = (v: string) => (v && v.startsWith('var(') ? cssv(v.slice(4, -1)) : v);
/** a token's colour with an alpha, for the library (it reads hex and rgba) */
export function hexA(h: string, a: number): string {
  const m = /^#([0-9a-f]{3}|[0-9a-f]{6})$/i.exec((h || '').trim());
  if (!m) { const r = /rgba?\(([^)]+)\)/.exec(h || ''); if (r) { const [x, y, z] = r[1].split(',').map(s => s.trim()); return `rgba(${x},${y},${z},${a})` } return h }
  let s = m[1]; if (s.length === 3) s = s.split('').map(x => x + x).join('');
  const n = parseInt(s, 16); return `rgba(${(n >> 16) & 255},${(n >> 8) & 255},${n & 255},${a})`;
}
/* ---- the registry: every chart drawn, so a redrawing removes the ones it replaces (D-16) ---- */
interface Reg { host: HTMLElement; remove(): void; view?(): { zid: string; at: Carried } | null }
export const LWREG = new Set<Reg>();
/** RF34 (the user 2026-12-19 on the Terminal's Broker inventory window, UD487 C: "mulai dari 2018 saja agar tidak ada blank
    space merah"; round 5 U3): where a chart of a period's broker figures beside the stock's close opens: the first of its `n`
    sessions with a close (`has`), read from the data, never a date in code; 0 when the close is there from the start or there
    is none; never so late that fewer than `min` sessions follow. The sessions before stay reachable by a zoom out or a move
    left. One rule for the Close and avg cost chart (below) and the inventory chart (cards.ts invHome) */
export function closeStart(has: (i: number) => boolean, n: number, min = 4): number {
  let c = -1; for (let i = 0; i < n; i++) if (has(i)) { c = i; break }
  return c <= 0 ? 0 : Math.max(0, Math.min(c, n - 1 - min));
}
/** remove every chart drawn inside `root` (before its DOM is replaced) and every chart no longer in the page */
export function lwDrop(root?: Element | null) { LWREG.forEach(c => { if (!document.body.contains(c.host) || (root && root.contains(c.host))) c.remove() }) }
/** the stored views of the charts (per ticker and period; ':s' a card's), only while the viewer changed them (2B) */
export const LWZ: Record<string, { k: string; r: { from: number; to: number } }> = {};
/* EXEC-REFINE-17DEC RF3 (the user 2026-12-17: "Ketika saya alt B series lain, maka auto zoom ke series tersebut, yang saya
   butuhkan tidak auto zoom"; UD400 "1B"): a period picked with Alt+B leaves every chart it redraws where the reader had it.
   Before the redraw each chart's view is taken by its dates (the session at each edge and how far past it), and the chart
   of the same id drawn next opens on those dates in its new period: the candles of the period coloured, the others grey as
   before, "Reset zoom" shown and framing the period now in force (its default view, the period's last 63 sessions). The
   period buttons and Custom still open the new period's default view (UD400 B). One mechanism for the page's card and
   both windows' charts (KNOWN SLOP KS-10).
   UD423 "B" (the user 2026-12-17): a chart that draws only its period's candles (`hist: false`, the page's Close and avg cost
   card) frames the new period after an Alt+B pick instead: kept, its view showed the sessions before the new period blank
   until Reset zoom. It gives no view to carry, so it opens on its default view (the new period, its last 63 sessions; the
   page's Custom period is at most the 3M period's length, so the whole of it); the charts of the whole history keep theirs */
const CARRY: Record<string, Carried> = {};
/** take the view of every chart drawn whose host `inside` accepts, for the charts drawn next (lwChart reads it once) */
export function lwCarry(inside: (host: HTMLElement) => boolean) {
  LWREG.forEach(c => { if (!document.body.contains(c.host) || !inside(c.host)) return; const v = c.view?.(); if (v) CARRY[v.zid] = v.at });
}


export interface LwPos { key: string; avg: number; st: string; side: string; fixed?: boolean; name?: string; col?: string }
export interface LwOpts {
  sel?: Set<string> | null; bar?: number[] | null; onPick?: ((k: string) => void) | null; onBar?: ((d: number[]) => void) | null;
  runs?: boolean; cum?: boolean; cost?: boolean; lots?: boolean; only?: Set<string> | null;
  extra?: { k: string; avg: number; uw: boolean; name: string; col: string }[]; hist?: boolean; legend?: boolean; small?: boolean;
  /** the lots pane's group named (a window's working set of brokers), its title "Net lots per session · <paneName>" */
  paneName?: string;
}
export interface LwCtx { t: string; prep: M.StockPrep; s0: number; W: number; positions: M.Pos[] }
export interface Lw {
  hi(k: string | null): void; sel(k: Set<string>): void; mark(i: number | null): void; pickBar(i: number | null, mod?: 'add' | 'range' | null): void;
  remove(): void; yOf(v: number): number | null; onView(f: () => void): void; alive(): boolean;
}
const NONE: Lw = { hi() {}, sel() {}, mark() {}, pickBar() {}, remove() {}, yOf: () => null, onView() {}, alive: () => false };
const LBL = { buy: W.lw.day.buy, sell: W.lw.day.sell };
type RS = { rect(): { left: number; top: number; width: number; height: number }; dAt(cx: number): number | null; xOf(d: number): number };
export type RsHost = HTMLElement & { _rs?: RS; _view?: () => Carried | null; _frame?: () => { from: number; to: number; n: number } | null };

export function lwChart(host: RsHost, c: LwCtx, w: number, h: number, o: LwOpts = {}): Lw {
  const { prep, s0, W: n } = c, lots = o.lots !== false, hist = o.hist !== false, showLg = o.legend !== false, small = !!o.small, cost = o.cost !== false;
  const P = prep.close, PS = Array.from(P.subarray(s0, s0 + n)), last = P[s0 + n - 1];
  const held = c.positions.filter(p => p.inv > 0 && (!o.only || o.only.has(p.key)));
  const day = (d: number) => prep.dates[d] as Time;
  const times = Array.from({ length: n }, (_, i) => day(s0 + i)), idx = new Map(times.map((t, i) => [t, i]));
  // the lots pane: the group's net lots (every listed broker-side), or, the user 2026-12-06 ("kalau kita klik ... under
  // group, underwater, atau ... specific broker, seharusnya ini juga mendisplay net lots berdasarkan yang diklik"), the
  // net lots of the pinned rows (paneTo); the big-day arrows on the price follow the same series (UD188, ERRORS M641: they
  // stayed the group's, which nets to 0 on a board that clears, so a broker clicked never got its arrows)
  const base = M.groupNetLots(prep, new Set(c.positions.map(p => p.key)), s0, n), flat0 = lots && M.netsOut(base, c.positions);
  let gnl = base, flat = flat0, gmx = Math.max(...Array.from(gnl, Math.abs)) || 1;
  const C = { up: cssv('--up'), down: cssv('--down'), text: cssv('--text'), t3: cssv('--text-3'), grid: cssv('--border'), surf: cssv('--surface'), navy: cssv('--navy'),
    uw: cssv('--gray-500'), pf: cssv('--up'), d: cssv('--side-d'), f: cssv('--side-f'), hl: hexA(cssv('--amber-300'), 0.6) };
  const G = 20, XB = 20, ph = lots ? Math.max(70, Math.round((h - XB) * 0.24)) : 0, SD = new Set<number>(o.bar ?? []);
  // RF3: the zoom's id and key (the period: its first session and length), and a view carried over an Alt+B pick (a chart of
  // the whole history only: UD423 B)
  const zid = c.t + (hist ? '' : ':p') + (small ? ':s' : ''), zk = prep.dates[s0] + ':' + n, L00 = hist ? s0 : 0;
  { const cv = CARRY[zid]; delete CARRY[zid]; const r = hist && cv && carriedRange(prep.dates, cv, s0 - L00); if (r) LWZ[zid] = { k: zk, r } }
  host.classList.add('lwh'); host.classList.toggle('sm', small); host.style.width = w + 'px'; host.style.height = h + 'px';
  host.innerHTML = `<div class="lw-c" style="left:${G}px;width:${w - G}px;height:${h - XB}px"></div><div class="lw-lg"${showLg ? '' : ' hidden'}></div>${lots ? `<div class="lw-pt" style="top:${h - XB - ph + 4}px"></div><div class="lw-flat" role="note"${flat ? '' : ' hidden'}><span>${W.lw.netsOut}</span></div>` : ''}
    <span class="lw-yt" style="top:${(h - XB - ph) / 2}px">${W.lw.price}</span>${lots ? `<span class="lw-yt" style="top:${h - XB - ph / 2}px">${W.lw.netLots}</span>` : ''}<span class="lw-xt">${W.lw.date}</span>
    <button class="btn sm tz-rs lw-rs" type="button" hidden>${W.zoom.reset}</button><div class="bdet" hidden></div>`;
  const box = $('.lw-c', host) as HTMLElement, lg = $('.lw-lg', host) as HTMLElement, det = $('.bdet', host) as HTMLElement, rs = $('.lw-rs', host) as HTMLButtonElement;
  if (!n || !box) return NONE;
  let ch: IChartApi;
  try {
    ch = createChart(box, {
      ...STEADY, width: w - G, height: h - XB,
      layout: { background: { color: C.surf }, textColor: C.t3, fontFamily: getComputedStyle(document.body).fontFamily, fontSize: small ? 10.5 : 11, attributionLogo: true,
        panes: { separatorColor: C.grid, separatorHoverColor: 'transparent', enableResize: false } },
      grid: { vertLines: { visible: false }, horzLines: { color: hexA(C.grid, 0.9) } },
      // check C1207-H08: a label at the top or bottom edge of a price scale is drawn only when it fits whole (the top "10,000" of
      // the cost card and "10,400" of the windows were cut in half)
      leftPriceScale: { visible: true, borderVisible: false, entireTextOnly: true }, rightPriceScale: { visible: false },
      timeScale: { borderVisible: false, rightOffset: small ? 5 : 3, fixLeftEdge: true, fixRightEdge: false },
      crosshair: { mode: CrosshairMode.Normal }, localization: { locale: 'en-US' },
    });
  } catch { host.innerHTML = `<div class="tc-empty">${W.lw.noLib}</div>`; return NONE }
  const dates = () => { const v = ch.timeScale().getVisibleLogicalRange(); return v ? viewDates(prep.dates, v, s0 - L00) : null };
  const inst: Reg & { alive: boolean } = { host, alive: true, remove() { if (!inst.alive) return; inst.alive = false; LWREG.delete(inst); try { ch.remove() } catch { /* gone */ } },
    // UD423 B: a chart of its period alone gives no view to carry (it frames the new period)
    view() { const at = hist ? dates() : null; return at ? { zid, at } : null } };
  const live = <A extends unknown[]>(f: (...a: A) => void) => (...a: A) => { if (inst.alive) f(...a) };
  LWREG.add(inst);
  host._view = dates;                                               // RF3: the view by its dates (tests/look/check.mjs W5, F8)
  // UD423 B: the view as the chart's logical range and the period's number of sessions (the period's first candle is 0 on a
  // chart of its period alone; tests/look/check.mjs F8)
  host._frame = () => { const v = ch.timeScale().getVisibleLogicalRange(); return v ? { from: v.from - L00, to: v.to - L00, n } : null };
  const pf = { type: 'custom' as const, formatter: (v: number) => M.fPx(v), minMove: 1 };
  const hasO = !!prep.ohlc, N = prep.dates.length;
  const cs = (hasO ? ch.addSeries(CandlestickSeries, { priceScaleId: 'left', upColor: C.up, downColor: C.down, wickUpColor: C.up, wickDownColor: C.down, borderVisible: false, priceFormat: pf, priceLineVisible: false, lastValueVisible: true })
    : ch.addSeries(LineSeries, { priceScaleId: 'left', color: C.text, lineWidth: 2, priceFormat: pf, priceLineVisible: false, lastValueVisible: true, crosshairMarkerVisible: false })) as ISeriesApi<any>;
  const dim = hexA(C.t3, 0.45);
  // a session without the stock's own close (a suspension, before its listing: check C1207-G02) is a gap, not a candle
  const hasClose = (d: number) => !!prep.own?.[d] && M.fin(P[d]);
  const OHA: any[] = Array.from({ length: N }, (_, d) => (!hasClose(d) ? { time: day(d) } : hasO ? { time: day(d), open: prep.ohlc!.o[d], high: prep.ohlc!.h[d], low: prep.ohlc!.l[d], close: P[d] } : { time: day(d), value: P[d] }));
  const OH = OHA.slice(s0, s0 + n);
  cs.setData(hist ? OHA.map((x, d) => (d >= s0 && d < s0 + n || !hasClose(d) ? x : hasO ? { ...x, color: dim, borderColor: dim, wickColor: dim } : { ...x, color: dim })) : OH);
  if (!hasO) host.classList.add('lw-closeonly');
  const L0 = L00;                                                      // the logical index of the period's first bar
  cs.priceScale().applyOptions({ scaleMargins: { top: showLg ? 0.12 : 0.06, bottom: 0.06 }, entireTextOnly: true });
  // the average-cost lines: from where the close last crossed the cost to the last day (never in the autoscale, 2E)
  const LS = new Map<ISeriesApi<'Line'>, LwPos>();
  const lineOpts = (x: Record<string, unknown>) => ({ priceScaleId: 'left', priceLineVisible: false, lastValueVisible: false, crosshairMarkerVisible: false, priceFormat: pf, autoscaleInfoProvider: () => null, ...x });
  held.forEach(p => {
    const a = Math.max(0, Math.min(n - 2, Math.ceil(M.costCross(PS, p.avg))));
    const sr = ch.addSeries(LineSeries, lineOpts({ visible: cost, color: hexA(p.st === 'uw' ? C.uw : C.pf, 0.75), lineWidth: 1, lineStyle: LineStyle.Dashed }) as any);
    sr.setData(times.slice(a).map(t => ({ time: t, value: p.avg }))); LS.set(sr, p);
  });
  (o.extra ?? []).forEach(x => {          // a collapsed group: one thicker line at its lots-weighted average cost
    const a = Math.max(0, Math.min(n - 2, Math.ceil(M.costCross(PS, x.avg))));
    const sr = ch.addSeries(LineSeries, lineOpts({ visible: true, color: hexA(x.uw ? C.uw : C.pf, 0.85), lineWidth: 2, lineStyle: LineStyle.Dashed }) as any);
    sr.setData(times.slice(a).map(t => ({ time: t, value: x.avg }))); LS.set(sr, { key: x.k, avg: x.avg, st: x.uw ? 'uw' : 'pf', side: 'D', fixed: true, name: x.name, col: x.col });
  });
  // big days of the pane's series as arrows on the price, one per run of same-sign big days on its biggest day (2F's
  // markers, option D); drawn again by paneTo
  const mkr = o.runs ? createSeriesMarkers(cs, []) : null;
  const runsTo = (v: ArrayLike<number>, mx: number, none: boolean) => {
    if (!mkr) return;
    const MK = none ? [] : M.bigRuns(v, mx).map(r => ({ time: times[r.at], position: r.sum > 0 ? 'belowBar' : 'aboveBar', color: r.sum > 0 ? C.up : C.down, shape: r.sum > 0 ? 'arrowUp' : 'arrowDown', text: M.fK(r.sum) + (r.days > 1 ? ` · ${r.days} days` : '') })) as any[];
    mkr.setMarkers(MK); host.dataset.runs = String(MK.length);
  };
  // the group's net lots, own pane: big days solid, the rest light
  const hsr = lots ? ch.addSeries(HistogramSeries, { priceFormat: { type: 'custom', formatter: (v: number) => M.fK(v) }, priceLineVisible: false, lastValueVisible: false, priceScaleId: 'left' }, 1) : null;
  const barCol = (i: number) => hexA(gnl[i] >= 0 ? C.up : C.down, Math.abs(gnl[i]) >= gmx * 0.25 ? 0.85 : 0.35);
  let HD: { time: Time; value: number; color: string }[] = [], CUM: number[] = [];
  if (hsr) hsr.priceScale().applyOptions({ scaleMargins: { top: 0.22, bottom: 0.04 }, entireTextOnly: true });
  const cl = lots && o.cum ? ch.addSeries(LineSeries, { priceScaleId: 'cum', color: C.navy, lineWidth: 2, priceLineVisible: false, lastValueVisible: false, crosshairMarkerVisible: false, priceFormat: { type: 'custom', formatter: (v: number) => M.fK(v) } }, 1) : null;
  cl?.priceScale().applyOptions({ scaleMargins: { top: 0.22, bottom: 0.04 } });
  const pt = $('.lw-pt', host), fl = $('.lw-flat', host);
  /** check C1207-H01: the note of a group that nets out fits its pane (its height set by placeTitles): the long text, else
      the short one, else the short one cut to the lines that fit (at 390 px the long one ran over the pane's title and the
      date axis) */
  const fitNote = () => {
    const sp = fl?.firstElementChild as HTMLElement | null, room = fl ? parseFloat(fl.style.height) : NaN;
    if (!fl || !sp || fl.hidden || !(room >= 0)) return;
    fl.style.removeProperty('--lines'); sp.textContent = W.lw.netsOut;
    if (sp.offsetHeight <= room + 0.5) return;
    sp.textContent = W.lw.netsOutShort;
    if (sp.offsetHeight <= room + 0.5) return;
    fl.style.setProperty('--lines', String(Math.max(1, Math.floor(room / (parseFloat(getComputedStyle(sp).lineHeight) || 17)))));
  };
  /** the pane drawn for the pinned rows `P` (a broker-side 'BK-F', a group 'g:uw'): their net lots and its cumulative line,
      the pane's title naming them; none pinned: the group's (its note when it nets out) */
  const paneTo = (P: ReadonlySet<string>) => {
    if (!lots) { runsTo(base, gmx, false); return }
    const ks = new Set<string>(), names: string[] = [];
    P.forEach(k => { const m = grpSet(k, c.positions); if (!m.size) return; m.forEach(x => ks.add(x)); names.push(k.startsWith('g:') ? `${bgName(k.slice(2))} (${m.size})` : k) });
    gnl = ks.size ? M.groupNetLots(prep, ks, s0, n) : base; flat = !ks.size && flat0;
    gmx = Math.max(...Array.from(gnl, Math.abs)) || 1;
    HD = times.map((t, i) => ({ time: t, value: gnl[i], color: barCol(i) }));
    CUM = []; { let s = 0; for (let i = 0; i < n; i++) CUM.push((s += gnl[i])) }
    hsr?.setData(flat ? [] : SD.size ? HD.map((x, j) => (SD.has(j) ? { ...x, color: C.text } : x)) : HD);
    runsTo(gnl, gmx, flat);
    cl?.setData(flat ? [] : times.map((t, i) => ({ time: t, value: CUM[i] })));
    if (pt) { pt.innerHTML = `${names.length ? esc(W.lw.paneSel(names.join(', '))) : o.paneName ? esc(W.lw.paneSel(o.paneName)) : W.lw.pane}${o.cum && !flat ? ` <span class="lw-cum">${W.lw.cumPane}</span>` : ''}`; pt.classList.toggle('lw-pts', !!names.length) }
    if (fl) { fl.hidden = !flat; fitNote() }
    host.dataset.pane = names.length ? [...P].sort().join(',') : o.paneName ? 'set' : '';
  };
  const panes = ch.panes(); if (panes[1]) panes[1].setHeight(ph);
  // the axis titles and the pane title from the library's real pane rows (2D)
  const placeTitles = () => {
    const t = $('table', box) as HTMLTableElement | null; if (!t) return;
    const hb = host.getBoundingClientRect(), pr = [...t.rows].slice(0, -1).filter(x => x.cells.length > 1).map(x => x.getBoundingClientRect()); if (!pr.length) return;
    const yt = $$('.lw-yt', host), axw = G + ch.priceScale('left').width() + 8;
    yt[0].style.top = pr[0].top - hb.top + pr[0].height / 2 + 'px'; lg.style.left = axw + 'px';
    if (pr.length < 2 || !yt[1]) return;
    yt[1].style.top = pr[1].top - hb.top + pr[1].height / 2 + 'px';
    const pt = $('.lw-pt', host); if (pt) { pt.style.top = pr[1].top - hb.top + 4 + 'px'; pt.style.left = axw + 'px' }
    if (fl) { fl.style.top = pr[1].top - hb.top + 22 + 'px'; fl.style.left = axw + 'px'; fl.style.height = Math.max(0, pr[1].height - 26) + 'px'; fitNote() }
  };
  requestAnimationFrame(live(placeTitles)); setTimeout(live(placeTitles), 60);
  // the default view: the last 63 sessions of the period (2B), from the stock's first close when the period starts before it
  // (RF34, closeStart); a view the viewer changed is kept per ticker and period
  const ts = ch.timeScale(), zr = LWZ[zid];
  const pr = { from: L0 + Math.max(0, n - 63, closeStart(i => hasClose(s0 + i), n)) - 0.5, to: L0 + n - 1 + (small ? 5 : 3) };
  const view0 = () => { if (zr && zr.k === zk) ts.setVisibleLogicalRange(zr.r); else ts.setVisibleLogicalRange(pr) };
  view0(); requestAnimationFrame(live(view0));
  let settled = false;
  setTimeout(live(() => { view0(); settled = true; rs.hidden = full() }), 250);
  const full = () => { const v = ts.getVisibleLogicalRange(); return !v || (Math.abs(v.from - pr.from) < 1.5 && Math.abs(v.to - pr.to) < 1.5) };
  /* C15 (smooth, the user 2026-12-13 "module broker P&L --> semua chart"): the Terminal's smooth navigation takes the mouse:
     a drag glides on after a throw, the wheel zooms at the pointer in a glide, Shift + wheel moves along time (2C), Ctrl +
     drag zooms to a box, the price axis zooms by hand and glides back on a double-click; touch stays with the library */
  const nav = attachSmoothNav(ch, box, { bars: () => N, home: () => pr });
  const remove0 = inst.remove; inst.remove = () => { nav.destroy(); remove0() };
  ts.subscribeVisibleLogicalRangeChange(v => { if (!settled || !inst.alive) return; if (v) { if (full()) delete LWZ[zid]; else LWZ[zid] = { k: zk, r: { from: v.from, to: v.to } } } rs.hidden = full() });
  rs.hidden = true;
  rs.onclick = e => { e.stopPropagation(); nav.reset(); delete LWZ[zid] };            // glides back, the price axis to the auto-fit
  // the legend: the day's group net and the cumulative net (2D), the last day when no crosshair
  const legend = (i: number | null) => {
    const k = i ?? n - 1, v = gnl[k];
    lg.innerHTML = `<b>${M.fD(prep.dates[s0 + k])}</b> <span>·</span> <span>${host.dataset.pane ? W.lw.selNet : W.lw.groupNet}</span> <b class="${M.cls(v)}">${M.fK(v)}</b>${o.cum && !flat ? ` <span>·</span> <span>${W.lw.cumulative}</span> <b class="${M.cls(CUM[k])}">${M.fK(CUM[k])}</b>` : ''}${hasO ? '' : `<span>${W.lw.closeOnly}</span>`}`;
  };
  legend(null);
  const gidx = new Map(prep.dates.map((d, k) => [d, k]));
  ch.subscribeCrosshairMove(live((p: MouseEventParams) => {
    if (!p.time) { legend(null); return }
    const i = idx.get(p.time); if (i != null) { legend(i); return }
    const d = gidx.get(p.time as string); if (d == null) return;
    lg.innerHTML = `<b>${M.fD(prep.dates[d])}</b> <span>· ${W.lw.outside}</span>`;
  }));
  // Alt+B on this chart (2H; D-01: the time coordinates start after the left price axis, so the pointer is read there)
  const axisW = () => { try { return ch.priceScale('left').width() } catch { return 0 } };
  host.dataset.rs = '1';
  host._rs = {
    rect: () => { const b = box.getBoundingClientRect(), pw = axisW(); return { left: b.left + pw, top: b.top, width: b.width - pw, height: b.height - 26 } },
    dAt: cx => { const b = box.getBoundingClientRect(), l = ts.coordinateToLogical(cx - b.left - axisW()); if (l == null) return null; const d = Math.round(l) + (s0 - L0); return hist ? Math.max(0, Math.min(N - 1, d)) : d < s0 || d > s0 + n - 1 ? null : d },
    xOf: d => box.getBoundingClientRect().left + axisW() + (ts.logicalToCoordinate((d - (s0 - L0)) as any) ?? 0),
  };
  // hover and pinned states of the cost lines (2E): navy 2 px, its price on the axis, a tag at its right end
  let curK: string | null = null, PN = new Set<string>(o.sel ?? []), PL: { s: ISeriesApi<any>; l: any }[] = [], GL = new Map<ISeriesApi<any>, { key: string }>(), TG: { el: HTMLElement; sr: ISeriesApi<any>; avg: number }[] = [];
  const bk = document.createElement('div'); bk.className = 'lw-bks'; host.appendChild(bk);
  const placeTags = () => {
    const xe0 = ts.timeToCoordinate(times[n - 1]), xe = xe0 == null ? null : xe0 + axisW(); let prev = -1e9;
    const vis = TG.map(x => ({ ...x, y: x.sr.priceToCoordinate(x.avg) as number | null, t: 0 })).sort((a, b) => (a.y ?? 0) - (b.y ?? 0))
      .filter(x => { const ok = !(x.y == null || xe == null || x.y < 0 || x.y > h - XB - ph); x.el.hidden = !ok; return ok });
    vis.forEach(x => { x.t = Math.max((x.y as number) - 9, prev + 20); prev = x.t });
    const over = vis.length ? vis[vis.length - 1].t + 18 - (h - XB - ph - 26) : 0;
    vis.forEach(x => { x.el.style.top = Math.max(0, x.t - Math.max(0, over)) + 'px'; x.el.style.left = Math.min(w - x.el.offsetWidth - 6, G + (xe as number) + 8) + 'px' });
  };
  const gData = (g: { start: number; avg: number }) => times.slice(Math.ceil(g.start)).map(t => ({ time: t, value: g.avg }));
  let GSM = new Map<ISeriesApi<any>, string>();
  const tag = (txt: string, bg: string, sr: ISeriesApi<any>, avg: number) => { const el = document.createElement('span'); el.className = 'lw-bk'; el.textContent = txt; el.style.background = bg; bk.appendChild(el); TG.push({ el, sr, avg }) };
  const own = (k: string | null) => !!k && [...LS.values()].some(p => p.key === k);
  const show = (k: string | null) => {
    PL.forEach(x => { try { x.s.removePriceLine(x.l) } catch { /* gone */ } }); PL = [];
    GSM.forEach((_, s) => ch.removeSeries(s)); GSM = new Map(); bk.innerHTML = ''; TG = [];
    const gks = [...PN].filter(x => !own(x)); if (k && !own(k) && !gks.includes(k)) gks.push(k);
    const Mm = new Set(gks.flatMap(x => [...grpSet(x, held)])), dimmed = !!k || PN.size > 0;
    LS.forEach((p, sr) => {
      const pin = PN.has(p.key), lab = pin || (!!k && own(k) && p.key === k), mem = Mm.has(p.key);
      sr.applyOptions({ autoscaleInfoProvider: pin ? () => ({ priceRange: { minValue: p.avg, maxValue: p.avg } }) : () => null, visible: cost || lab || mem,
        color: lab ? C.navy : mem ? hexA(C.navy, 0.45) : hexA(p.st === 'uw' ? C.uw : C.pf, dimmed ? 0.2 : 0.75), lineWidth: lab ? 2 : 1 } as any);
      if (lab) {
        const tc = p.fixed ? colv(p.col as string) : p.side === 'D' ? C.d : C.f;
        PL.push({ s: sr, l: sr.createPriceLine({ price: p.avg, color: C.navy, lineVisible: false, axisLabelVisible: true, title: '', axisLabelColor: tc, axisLabelTextColor: '#fff' }) });
        tag(p.fixed ? (p.name as string) : p.key, tc, sr, p.avg);
      }
    });
    gks.forEach(g_ => {
      const g = grpLine(g_, held, PS, last); if (!g) return;
      const col = colv(g.col), pin = PN.has(g_);
      const s_ = ch.addSeries(LineSeries, lineOpts({ color: col, lineWidth: 2, lineStyle: LineStyle.Dashed, autoscaleInfoProvider: pin ? () => ({ priceRange: { minValue: g.avg, maxValue: g.avg } }) : () => null }) as any);
      s_.setData(gData(g)); GSM.set(s_, g_);
      PL.push({ s: s_, l: s_.createPriceLine({ price: g.avg, color: col, lineVisible: false, axisLabelVisible: true, title: '', axisLabelColor: col, axisLabelTextColor: '#fff' }) });
      tag(g.name, col, s_, g.avg);
    });
    placeTags();
  };
  // the highlighter under every pinned line (2E): a broker's own line, or a group's average line
  const glow = () => {
    GL.forEach((_, g) => ch.removeSeries(g)); GL = new Map();
    PN.forEach(pk => {
      if (!own(pk)) { const g = grpLine(pk, held, PS, last); if (!g) return; const s_ = ch.addSeries(LineSeries, lineOpts({ color: C.hl, lineWidth: 4, lineStyle: LineStyle.Solid }) as any); s_.setData(gData(g)); GL.set(s_, { key: pk }); return }
      LS.forEach((p, sr) => { if (p.key !== pk) return; const s_ = ch.addSeries(LineSeries, lineOpts({ color: C.hl, lineWidth: 4, lineStyle: LineStyle.Solid }) as any); s_.setData(sr.data() as any); try { s_.setSeriesOrder(sr.seriesOrder()) } catch { /* order kept */ } GL.set(s_, { key: p.key }) });
    });
  };
  // picked bars: who bought and sold; click = one day, Ctrl/⌘-click = add or remove a day, Shift-click = a range (2F)
  let anchor: number | null = SD.size ? Math.max(...SD) : null;
  const PK = new Map(prep.sides.map(q => [q.key, q]));
  const showDet = () => {
    if (!SD.size) { det.hidden = true; hsr?.setData(HD); return }
    const D = [...SD].sort((a, b) => a - b);
    hsr?.setData(HD.map((x, j) => (SD.has(j) ? { ...x, color: C.text } : x)));
    const v = D.reduce((t, i) => t + gnl[i], 0), agg = new Map<string, { p: M.Pos; n: number; x: number }>();
    c.positions.forEach(p => { const q = PK.get(p.key); if (!q) return; let m = 0, ww = 0, x = 0; D.forEach(i => { const d = s0 + i, z = q.net[d]; if (!z) return; m += z; ww += Math.abs(z); x += Math.abs(z) * q.px[d] }); if (m) agg.set(p.key, { p, n: m, x: ww ? x / ww : 0 }) });
    const rows = [...agg.values()], buy = rows.filter(r => r.n > 0).sort((a, b) => b.n - a.n).slice(0, 5), sell = rows.filter(r => r.n < 0).sort((a, b) => a.n - b.n).slice(0, 5);
    const li = (r: { p: M.Pos; n: number; x: number }) => `<div class="bd-r"><span class="bk ${r.p.side === 'D' ? 'd' : 'f'}">${r.p.key}</span><b class="${M.cls(r.n)}">${M.fK(r.n)}</b><span>@ ${M.fPx(r.x)}</span></div>`;
    const ttl = D.length === 1 ? M.fD(prep.dates[s0 + D[0]]) : `${W.lw.day.days(D.length)} · ${D.length <= 4 ? D.map(i => M.fD(prep.dates[s0 + i])).join(', ') : `${M.fD(prep.dates[s0 + D[0]])} … ${M.fD(prep.dates[s0 + D[D.length - 1]])}`}`;
    det.innerHTML = `<div class="bd-h"><div><b>${ttl}</b><span>${W.lw.groupNet} ${v >= 0 ? LBL.buy : LBL.sell} <b class="${M.cls(v)}">${M.fK(v)} ${W.lw.day.lots}</b> · ${W.lw.day.close} ${D.length === 1 ? M.fPx(PS[D[0]]) : `${M.fPx(PS[D[0]])} → ${M.fPx(PS[D[D.length - 1]])}`}</span></div><button class="bd-x" type="button" aria-label="${W.lw.day.closeTip}">×</button></div><div class="bd-c"><div><span class="bd-t">${W.lw.day.buyers}</span>${buy.map(li).join('') || `<div class="bd-r zero">${W.lw.day.none}</div>`}</div><div><span class="bd-t">${W.lw.day.sellers}</span>${sell.map(li).join('') || `<div class="bd-r zero">${W.lw.day.none}</div>`}</div></div><div class="bd-f">${D.length > 1 ? W.lw.day.many : W.lw.day.one}</div>`;
    det.hidden = false;
    // D-02: beside its bar, the time coordinate read after the price axis; left of it past the middle
    const lastI = D[D.length - 1], x0 = ts.timeToCoordinate(times[lastI]), dw = det.offsetWidth, dh = det.offsetHeight, bx = x0 == null ? (w - G) / 2 : G + axisW() + x0;
    det.style.left = Math.max(G, Math.min(w - dw - 8, bx > w / 2 ? bx - dw - 12 : bx + 12)) + 'px';
    det.style.top = Math.max(8, h - XB - ph - dh - 8) + 'px';
    ($('.bd-x', det) as HTMLElement).onclick = e => { e.stopPropagation(); pickBar(null) };
  };
  const pickBar = (i: number | null, mod: 'add' | 'range' | null = null) => {
    if (i == null) { SD.clear(); anchor = null }
    else if (mod === 'add') { if (SD.has(i)) SD.delete(i); else SD.add(i); anchor = i }
    else if (mod === 'range' && anchor != null) { const a = Math.min(anchor, i), b = Math.max(anchor, i); for (let j = a; j <= b; j++) SD.add(j) }
    else { const only = SD.size === 1 && SD.has(i); SD.clear(); if (!only) SD.add(i); anchor = only ? null : i }
    showDet(); o.onBar?.([...SD]);
  };
  det.addEventListener('click', e => e.stopPropagation()); det.addEventListener('pointerdown', e => e.stopPropagation());
  const modOf = (ev?: { ctrlKey: boolean; metaKey: boolean; shiftKey: boolean }) => (ev && (ev.ctrlKey || ev.metaKey) ? 'add' : ev && ev.shiftKey ? 'range' : null);
  const clicked = live((p: MouseEventParams) => {
    if (!p.time || p.paneIndex === 1) return;          // the lots pane reads its clicks itself (below)
    if (idx.get(p.time) == null || !o.onPick) return;
    const hs = p.hoveredSeries as ISeriesApi<any> | undefined;
    const sp = hs && ((LS.get(hs) as LwPos | undefined) ?? GL.get(hs) ?? (GSM.has(hs) ? { key: GSM.get(hs) as string } : null));
    if (sp) o.onPick(sp.key);
  });
  ch.subscribeClick(clicked);
  ch.subscribeDblClick(clicked);           // D-03: the second of two quick clicks on a line is a click too
  // D-03: the lots pane reads every click from the page itself. The library takes a second click within its double-click
  // time as a double-click when it lands within 5 px of the first and drops it otherwise, so quick Ctrl-clicks on two
  // bars lost a day; a press that moved (a pan) is no click
  if (lots) {
    let down: { x: number; y: number } | null = null;
    box.addEventListener('pointerdown', e => { down = e.button === 0 ? { x: e.clientX, y: e.clientY } : null });
    box.addEventListener('click', e => {
      const d0 = down; down = null; if (!inst.alive || !d0 || Math.hypot(e.clientX - d0.x, e.clientY - d0.y) >= 3) return;
      const b = box.getBoundingClientRect(), y = e.clientY - b.top, top = panes[0].getHeight() + 1, h1 = panes[1]?.getHeight() ?? 0;
      if (y < top || y > top + h1) return;
      const l = ts.coordinateToLogical(e.clientX - b.left - axisW()); if (l == null) return;
      const i = Math.round(l) - L0; if (i < 0 || i >= n) return;
      pickBar(i, modOf(e));
    });
  }
  paneTo(PN); legend(null); glow(); show(null); if (SD.size) showDet();
  const VW: (() => void)[] = [];
  ts.subscribeVisibleLogicalRangeChange(() => requestAnimationFrame(live(() => { placeTags(); VW.forEach(f => f()) })));
  const api: Lw = {
    yOf: v => cs.priceToCoordinate(v) as number | null, onView: f => { VW.push(f); requestAnimationFrame(live(f)) },
    hi: k => { curK = k; if (inst.alive) show(k) },
    sel: k => { PN = new Set(k); if (inst.alive) { paneTo(PN); legend(null); if (SD.size) showDet(); glow(); show(curK) } },
    mark: i => { if (!inst.alive) return; if (i == null || !M.fin(PS[i])) { ch.clearCrosshairPosition(); legend(i); return } ch.setCrosshairPosition(PS[i], times[i], cs); legend(i) },
    pickBar: (i, mod) => { if (inst.alive) pickBar(i, mod ?? null) }, remove: () => inst.remove(), alive: () => inst.alive,
  };
  return api;
}
/** a stock's group-net per period session (the stock window's matrix and markers read the same sums) */
export { bgName, GCOLV };
