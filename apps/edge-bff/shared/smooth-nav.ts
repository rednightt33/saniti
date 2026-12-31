/* Smooth chart navigation (the user 2026-12-12, "Panduan: Chart Statik dengan Zoom Scroll dan Geser Time Series yang
   Halus": "kita akan aplikasikan ini pertama-tama di terminal terlebih dahulu. Yang di-copy dari sini adalah interaksinya
   saja. Smoothness"). Lightweight Charts' own mouse gestures jump straight to their end; this module takes the mouse
   from the library and moves the view itself, one frame at a time:
   - a held left button drags the dates and glides on after a release made while moving (inertia);
   - the wheel zooms at the pointer (the bar under it stays put); Shift + wheel or a sideways scroll moves the dates;
     Ctrl + wheel (a trackpad pinch) zooms at a capped speed;
   - Ctrl (Cmd) + drag draws a box: the dates and the prices inside it fill the view;
   - a drag or a wheel on a price axis zooms that axis (by hand), a double-click gives it back to the auto-fit;
   - a drag on the date axis zooms the dates, a double-click gives the chart's first view back;
   - the auto-fitted price axes follow a moving view smoothly instead of snapping (each series' range glides, 50 ms both
     ways since the user's "B" of 2026-12-13).
   Touch in the plot stays with the library (a sideways drag, a pinch); a finger on an axis is this module's: it stretches the axis as
   the mouse does, two taps give it back (the user 2026-12-31: "y axis tidak bisa ke kecilin/ besari", ERRORS M1888). The view is a logical range (bar numbers): `tgt` is where it
   goes, `cur` what is drawn; `cur` chases `tgt` with exp(-dt/tau), the same at 60 Hz and 144 Hz, and the frame loop
   runs only while something moves. A range set by other code (a timeframe button, a synced chart) is taken as is.
   The constants are the guide's (taken from Coinglass' chart): FRICTION, ZOOM_TAU, ZOOM_STEP, AXIS_SPEED, Y_TAU_*.
   CHART_INTERACTIONS.md C15 (the Terminal's main chart, Flow Timeline and asset Flow Timelines; Broker P&L's stock window). */

export const NAV = {
  FRICTION: 4.5,          // per second: how fast a glide after a throw stops
  ZOOM_TAU: 70,           // ms: how slowly the view chases a zoom
  ZOOM_STEP: 0.18,        // one wheel notch (100 px) zooms by 18 %
  AXIS_SPEED: 0.005,      // per px: an axis drag
  Y_TAU_EXPAND: 50,       // ms: an auto-fitted price axis widening
  Y_TAU_SHRINK: 50,       // ms: an auto-fitted price axis narrowing: as fast as widening (the user 2026-12-13 "B": the guide's
                          // 160 ms left the bars of a pane short for about a second after a zoom in, e.g. FL53 EDGE Frequency Analyzer)
  MIN_SPAN: 8,            // the fewest bars a zoom shows
  KEEP_BARS: 5,           // bars that always stay on screen when the view is moved past the data
  BOX_MIN: 8,             // px: a smaller Ctrl box is a click
  THROW_MS: 80,           // a release later than this after the last move does not glide
  TAPS_MS: 320,           // two taps on an axis within this long give it back
};

export interface Range { from: number; to: number }
type Area = { kind: 'plot' | 'axis' | 'time'; pane: number; side?: 'left' | 'right' };

/** the next value of a chase toward `to` after dt ms with the time constant tau (frame-rate independent) */
export const chase = (cur: number, to: number, dt: number, tau: number) => cur + (to - cur) * (1 - Math.exp(-dt / tau));

/** zoom a range by `factor` around the fraction `frac` (0 left .. 1 right) of its width: the bar there stays put */
export function zoomRange(r: Range, frac: number, factor: number): Range {
  const span = r.to - r.from, anchor = r.from + frac * span, s = span * factor;
  return { from: anchor - frac * s, to: anchor - frac * s + s };
}

/** the zoom step a view can take: at its widest or its narrowest a further wheel does nothing (ERRORS M1021: the range past the
    limit was cut back around its middle, not around the pointer, so each more step slid the view to the first bars) */
export function zoomFactor(span: number, factor: number, maxSpan: number, minSpan = NAV.MIN_SPAN): number {
  const lo = Math.min(minSpan, Math.max(2, maxSpan));
  return Math.max(lo, Math.min(Math.max(lo, maxSpan), span * factor)) / span;
}

/** keep a range within the zoom limits and with at least `keep` bars of the data on screen */
export function clampRange(r: Range, bars: number, maxSpan: number, minSpan = NAV.MIN_SPAN, keep = NAV.KEEP_BARS): Range {
  let span = r.to - r.from;
  const lo = Math.min(minSpan, Math.max(2, maxSpan));
  span = Math.max(lo, Math.min(maxSpan, span));
  const mid = (r.from + r.to) / 2;
  let from = mid - span / 2;
  const k = Math.min(keep, Math.max(1, bars));
  from = Math.min(from, bars - k);              // the last bars stay on screen when the view moves right
  from = Math.max(from, k - span);              // the first bars stay on screen when it moves left
  return { from, to: from + span };
}

/** the range an auto-fit provider must return so that the pane's margins give back the visible range v */
export function unMargin(v: { min: number; max: number }, top: number, bottom: number) {
  const h = v.max - v.min; return { min: v.min + h * bottom, max: v.max - h * top };
}

interface Smoother { series: any; inner: any; tgt: { min: number; max: number } | null; sm: { min: number; max: number } | null }

export interface NavOptions {
  /** the number of bars the chart's dates hold (its logical range is 0 .. bars - 1) */
  bars: () => number;
  /** the first view (a double-click on the date axis, `reset`) */
  home?: () => Range | null;
  /** true while a drawing tool is armed: the press is the tool's */
  blocked?: () => boolean;
  /** a chart with drawings (EXEC-REFINE-23DEC D13, UD537): Ctrl or Cmd + drag hands its box (client px) to the page, which
      selects the drawings in it, and Shift + drag is the box zoom. Without it Ctrl or Cmd + drag is the box zoom */
  pickBox?: (r: { left: number; top: number; right: number; bottom: number }) => void;
  /** true while nobody sees the chart (a page still loading, ERRORS M1080): an auto-fitted price axis takes its new range at
      once, so a fit made just before the page is shown does not glide on the screen */
  still?: () => boolean;
}

export interface Nav { goTo(r: Range): void; reset(): void; fitPrices(): void; /** the view or an axis still glides */ moving(): boolean; destroy(): void }

/* the cursor while the mouse moves a chart, an axis or draws the Ctrl box: one sheet for every page that uses the module */
function cursorSheet() {
  if (typeof document === 'undefined' || document.getElementById('smooth-nav-cursor')) return;
  const st = document.createElement('style'); st.id = 'smooth-nav-cursor';
  st.textContent = 'html.nav-grab,html.nav-grab *{cursor:grabbing!important}html.nav-ns,html.nav-ns *{cursor:ns-resize!important}'
    + 'html.nav-ew,html.nav-ew *{cursor:ew-resize!important}html.nav-box-on,html.nav-box-on *{cursor:crosshair!important}';
  document.head.appendChild(st);
}

export function attachSmoothNav(chart: any, el: HTMLElement, opt: NavOptions): Nav {
  cursorSheet();
  const ts = chart.timeScale();
  /* the library keeps touch in the plot (a sideways drag, a pinch) and draws the crosshair; the mouse and the axes are ours */
  chart.applyOptions({
    handleScroll: { mouseWheel: false, pressedMouseMove: false, horzTouchDrag: true, vertTouchDrag: false },
    handleScale: { mouseWheel: false, pinch: true, axisPressedMouseMove: false, axisDoubleClickReset: false },
    kineticScroll: { mouse: false, touch: true },
  });

  const now = () => performance.now();
  const r0 = ts.getVisibleLogicalRange();
  const cur: Range = r0 ? { from: r0.from, to: r0.to } : { from: 0, to: 100 };
  const tgt: Range = { ...cur };
  const recent: Range[] = [];                       // ranges this module set (the change event comes later)
  let raf = 0, last = 0, vel = 0, gliding = false;
  const yAnim = new Map<any, { cur: Range; tgt: Range }>();   // price scales zoomed by a box: their range glides too
  const smoothers = new Set<Smoother>();

  const leftW = () => { try { return chart.priceScale('left').width() } catch { return 0 } };
  const rightW = () => { try { return chart.priceScale('right').width() } catch { return 0 } };
  const plotW = () => Math.max(1, ts.width());
  const maxSpan = () => plotW() / Math.max(.1, (ts.options().minBarSpacing as number) || .5);
  const clampT = () => { const c = clampRange(tgt, opt.bars(), maxSpan()); tgt.from = c.from; tgt.to = c.to };

  /* a range set by other code (a timeframe button, a synced chart, a reset) is taken as the view at once: the glide and the
     throw stop, nothing glides toward an older target. The time scale's own setter is wrapped to tell those sets apart:
     a change the library makes itself (an axis label widens and the plot narrows by a few pixels, so the left end moves)
     is no one's order and must not stop a glide. */
  const orderSet = ts.setVisibleLogicalRange.bind(ts);
  let own = false, lastOwn: Range | null = null;
  const adopt = (r: Range) => { cur.from = tgt.from = r.from; cur.to = tgt.to = r.to; vel = 0; gliding = false; recent.length = 0; lastOwn = null };
  /* a gesture starts from the view on screen: the library can move it without an event (the first layout, an axis that
     widened), so a view kept here while nothing moves may be stale */
  const sync = () => { if (raf || drag) return; const r = ts.getVisibleLogicalRange(); if (r && (Math.abs(r.from - cur.from) > 1e-6 || Math.abs(r.to - cur.to) > 1e-6)) adopt({ from: r.from, to: r.to }) };
  /* a range this view itself just had is the echo of a chart it leads (the Flow Timeline moves the price chart, which hands its
     range back a frame later), not an order: taken as one it stopped every wheel and pinch on the Flow after its first frame
     (ERRORS M1021) */
  let setAt = 0;
  const mine = (r: any) => recent.some(m => Math.abs(m.from - r.from) < 1e-3 && Math.abs(m.to - r.to) < 1e-3);
  ts.setVisibleLogicalRange = (r: any) => { if (!own && r) { if (now() - setAt < 120 && mine(r)) return; adopt({ from: +r.from, to: +r.to }) } return orderSet(r) };
  const setRange = (r: Range) => {
    recent.push({ from: r.from, to: r.to }); if (recent.length > 6) recent.shift();
    lastOwn = { from: r.from, to: r.to }; setAt = now();
    own = true; try { orderSet({ from: r.from, to: r.to }) } finally { own = false }
  };
  /* a change nobody ordered while nothing moves: when only the left end moved (the plot narrowed or widened because a
     price axis' labels changed width: the library keeps the right end and the bar spacing), the view this module set is
     put back, so the bar under the pointer stays where the zoom left it; any other (a touch drag of the library, a
     resize) becomes the view */
  const onRange = (r: any) => {
    if (!r) return;
    if (mine(r)) return;
    if (lastOwn && Math.abs(r.to - lastOwn.to) < 1e-6 && Math.abs(r.from - lastOwn.from) > 1e-3 && Math.abs(r.from - lastOwn.from) < (lastOwn.to - lastOwn.from) * .1) { setRange(lastOwn); return }
    if (raf || drag) return;                        // a frame or the drag sets the view again right after
    adopt({ from: r.from, to: r.to });
  };
  ts.subscribeVisibleLogicalRangeChange(onRange);

  /* ---- the frame loop: runs only while the view, a glide, a box zoom or an auto-fitted axis still moves ---- */
  const kick = () => { if (!raf) { last = now(); raf = requestAnimationFrame(frame) } };
  function frame() {
    raf = 0;
    const t = now(), dt = Math.min(64, Math.max(1, t - last)); last = t;
    let busy = false;
    if (gliding) {
      const span = tgt.to - tgt.from, d = vel * dt / 1000 * (span / plotW());
      tgt.from -= d; tgt.to -= d; clampT();
      cur.from = tgt.from; cur.to = tgt.to;
      vel *= Math.exp(-NAV.FRICTION * dt / 1000);
      if (Math.abs(vel) < 8) { gliding = false; vel = 0 } else busy = true;
      setRange(cur);
    } else if (Math.abs(cur.from - tgt.from) > 1e-3 || Math.abs(cur.to - tgt.to) > 1e-3) {
      cur.from = chase(cur.from, tgt.from, dt, NAV.ZOOM_TAU); cur.to = chase(cur.to, tgt.to, dt, NAV.ZOOM_TAU);
      if (Math.abs(cur.from - tgt.from) < 2e-3 && Math.abs(cur.to - tgt.to) < 2e-3) { cur.from = tgt.from; cur.to = tgt.to } else busy = true;
      setRange(cur);
    }
    for (const [ps, a] of yAnim) {
      a.cur.from = chase(a.cur.from, a.tgt.from, dt, NAV.ZOOM_TAU); a.cur.to = chase(a.cur.to, a.tgt.to, dt, NAV.ZOOM_TAU);
      const h = Math.abs(a.tgt.to - a.tgt.from) || 1;
      if (Math.abs(a.cur.from - a.tgt.from) < h * 1e-4 && Math.abs(a.cur.to - a.tgt.to) < h * 1e-4) { a.cur = { ...a.tgt }; yAnim.delete(ps) } else busy = true;
      ps.setVisibleRange({ from: a.cur.from, to: a.cur.to });
    }
    if (stepY(dt)) busy = true;
    if (busy) raf = requestAnimationFrame(frame);
  }

  /* ---- auto-fitted price axes that glide (guide 3.8): every series' auto-fit range is smoothed on its own; the axis is
     their union, so it glides as well. A series added later and a provider set later are wrapped too. ---- */
  let refit = false;
  function stepY(dt: number) {
    let moving = false;
    for (const s of smoothers) {
      if (!s.tgt || !s.sm) continue;
      const h = Math.max(1e-9, s.tgt.max - s.tgt.min), tol = h * 5e-4;
      const up = s.tgt.max > s.sm.max, down = s.tgt.min < s.sm.min;
      s.sm.max = chase(s.sm.max, s.tgt.max, dt, up ? NAV.Y_TAU_EXPAND : NAV.Y_TAU_SHRINK);
      s.sm.min = chase(s.sm.min, s.tgt.min, dt, down ? NAV.Y_TAU_EXPAND : NAV.Y_TAU_SHRINK);
      if (Math.abs(s.sm.max - s.tgt.max) < tol && Math.abs(s.sm.min - s.tgt.min) < tol) s.sm = { ...s.tgt };
      else moving = true;
    }
    if (moving || refit) { refit = moving; invalidate() }
    return moving;
  }
  /* the library asks the auto-fit providers again when a price scale's options are applied: each frame of a glide applies
     its auto-fit flag again to the scales whose series still glide (no range change event: the indicators that follow the
     view, the Flow charts and the axis widths are not woken by a glide of the prices) */
  function invalidate() {
    const done = new Set<any>();
    for (const s of smoothers) {
      try {
        const ps = s.series.priceScale(), key = (s.series.options().priceScaleId || 'right') + ':' + s.series.getPane().paneIndex();
        if (done.has(key)) continue; done.add(key);
        if (ps.options().autoScale !== false) ps.applyOptions({ autoScale: true });
      } catch { /* a removed series */ }
    }
  }
  function wrapProvider(series: any, inner: any) {
    if (inner && inner.__smooth) return inner;
    /* one smoother per series: a provider set again (an indicator's new levels) keeps its glide and adds no state */
    let s: Smoother = series.__smoother;
    if (!s) { s = { series, inner, tgt: null, sm: null }; series.__smoother = s; smoothers.add(s) }
    s.inner = inner;
    const p: any = (orig: () => any) => {
      const r = s.inner ? s.inner(orig) : orig();
      if (!r || !r.priceRange) { s.tgt = null; s.sm = null; return r }
      const t = { min: r.priceRange.minValue, max: r.priceRange.maxValue };
      s.tgt = t;
      if (!s.sm || !Number.isFinite(s.sm.min) || !Number.isFinite(s.sm.max) || opt.still?.()) s.sm = { ...t };
      if (s.sm.min !== t.min || s.sm.max !== t.max) kick();
      return { ...r, priceRange: { minValue: s.sm.min, maxValue: s.sm.max } };
    };
    p.__smooth = true; p.__inner = inner;
    return p;
  }
  function wrapSeries(series: any) {
    if (!series || series.__smoothNav) return;
    series.__smoothNav = true;
    const apply = series.applyOptions.bind(series);
    series.applyOptions = (o: any) => {
      if (o && 'autoscaleInfoProvider' in o) o = { ...o, autoscaleInfoProvider: wrapProvider(series, o.autoscaleInfoProvider) };
      return apply(o);
    };
    const o = series.options?.() || {};
    apply({ autoscaleInfoProvider: wrapProvider(series, o.autoscaleInfoProvider) });
  }
  try { chart.panes().forEach((pn: any) => pn.getSeries().forEach(wrapSeries)) } catch { /* no panes API */ }
  const addSeries = chart.addSeries.bind(chart), removeSeries = chart.removeSeries.bind(chart);
  chart.addSeries = (...a: any[]) => { const s = addSeries(...a); wrapSeries(s); return s };
  chart.removeSeries = (s: any) => { for (const m of smoothers) if (m.series === s) smoothers.delete(m); return removeSeries(s) };

  /* ---- where the pointer is: a pane's plot, one of its price axes, or the date axis ---- */
  const paneRects = () => { try { return chart.panes().map((pn: any) => pn.getHTMLElement()?.getBoundingClientRect()) } catch { return [] } };
  function areaAt(x: number, y: number): Area | null {
    const box = el.getBoundingClientRect(); if (x < box.left || x > box.right || y < box.top || y > box.bottom) return null;
    const rects = paneRects();
    const k = rects.findIndex((r: DOMRect | undefined) => r && y >= r.top && y <= r.bottom);
    if (k < 0) { const lastR = rects[rects.length - 1]; return lastR && y > lastR.bottom ? { kind: 'time', pane: rects.length - 1 } : null }
    const lx = x - box.left;
    if (lx < leftW()) return { kind: 'axis', pane: k, side: 'left' };
    if (box.right - x < rightW()) return { kind: 'axis', pane: k, side: 'right' };
    return { kind: 'plot', pane: k };
  }
  const plotX = (clientX: number) => clientX - el.getBoundingClientRect().left - leftW();
  /* one object per axis: the library makes a new one on every call, so an axis' box glide was never found again to be stopped,
     and Alt+R within its 0.8 s left the axis at the box (ERRORS M1021) */
  const scales = new Map<string, any>();
  const scale = (pane: number, side: 'left' | 'right') => { const k = `${side}${pane}`; let s = scales.get(k); if (!s) try { scales.set(k, s = chart.priceScale(side, pane)) } catch { return null } return s };
  /* the visible range of a price scale; null for a scale that draws nothing (the library throws "Value is null" there) */
  const vis = (ps: any): Range | null => { try { const v = ps?.getVisibleRange(); return v ? { from: v.from, to: v.to } : null } catch { return null } };
  /* the price scales of a pane that draw a series (an empty side has nothing to zoom) */
  function scalesOf(pane: number): any[] {
    const out: any[] = [];
    try {
      const ids = new Set<string>();
      chart.panes()[pane].getSeries().forEach((s: any) => { const o = s.options(); if (o.visible !== false) ids.add(o.priceScaleId || 'right') });
      for (const id of ids) { if (id !== 'left' && id !== 'right') continue; const ps = scale(pane, id as any); if (ps && vis(ps)) out.push(ps) }
    } catch { /* none */ }
    return out;
  }
  const paneH = (pane: number) => { try { return chart.panes()[pane].getHeight() } catch { return 0 } };
  const isNormal = (ps: any) => { const o = ps.options(); return !o.mode };
  /* the price at a y (px from the pane's top) on a normal price scale: its visible range spans the pane inside its margins */
  function priceAt(ps: any, pane: number, y: number) {
    const v = vis(ps)!, m = ps.options().scaleMargins || { top: 0, bottom: 0 }, h = paneH(pane);
    const inner = h * (1 - m.top - m.bottom) || 1, top = h * m.top;
    return v.to - (y - top) / inner * (v.to - v.from);
  }
  const manual = (ps: any) => ps.options().autoScale === false;
  const setManual = (ps: any, r: Range) => { yAnim.delete(ps); ps.setVisibleRange(r) };

  /* back to the auto-fit from where the axis stands now (guide 3.9): every series on it starts its glide from the visible
     range (without the pane's margins), so the axis returns without a jump */
  function leaveManual(ps: any, pane: number, side: string) {
    yAnim.delete(ps);
    const v = vis(ps);
    if (v) {
      const m = ps.options().scaleMargins || { top: 0, bottom: 0 }, start = unMargin({ min: v.from, max: v.to }, m.top, m.bottom);
      for (const s of smoothers) {
        try {
          const o = s.series.options(), id = o.priceScaleId || 'right';
          if (id === side && s.series.getPane().paneIndex() === pane) s.sm = { ...start };
        } catch { /* a removed series */ }
      }
    }
    ps.setAutoScale(true); refit = true; kick();
  }
  function fitPrices() {
    try { chart.panes().forEach((_: any, k: number) => (['left', 'right'] as const).forEach(side => { const ps = scale(k, side); if (ps && manual(ps)) leaveManual(ps, k, side) })) } catch { /* none */ }
  }

  /* ---- zoom at the pointer ---- */
  function zoomAt(x: number, factor: number) {
    sync();
    const frac = Math.max(0, Math.min(1, x / plotW()));
    const z = zoomRange(tgt, frac, zoomFactor(tgt.to - tgt.from, factor, maxSpan())); tgt.from = z.from; tgt.to = z.to; clampT();
    gliding = false; vel = 0; kick();
  }
  const panBy = (px: number) => { sync(); const d = px * (tgt.to - tgt.from) / plotW(); tgt.from += d; tgt.to += d; clampT(); gliding = false; kick() };

  function onWheel(e: WheelEvent) {
    const a = areaAt(e.clientX, e.clientY); if (!a) return;
    e.preventDefault(); e.stopPropagation();
    const unit = e.deltaMode === 1 ? 16 : e.deltaMode === 2 ? 400 : 1;
    const dx = e.deltaX * unit, dy = e.deltaY * unit;
    if (a.kind === 'axis') {
      const ps = scale(a.pane, a.side!); const v = vis(ps); if (!ps || !v || !isNormal(ps)) return;
      const y = e.clientY - (paneRects()[a.pane]?.top ?? 0), at = priceAt(ps, a.pane, y), f = Math.pow(1 + NAV.ZOOM_STEP, dy / 100);
      setManual(ps, { from: at - (at - v.from) * f, to: at + (v.to - at) * f });
      return;
    }
    if (e.shiftKey || Math.abs(dx) > Math.abs(dy)) { const d = e.shiftKey && !dx ? dy : dx; if (d) panBy(d); return }
    if (!dy) return;
    const f = e.ctrlKey ? Math.exp(Math.max(-25, Math.min(25, dy)) * .01) : Math.pow(1 + NAV.ZOOM_STEP, dy / 100);
    zoomAt(plotX(e.clientX), f);
  }

  /* ---- the held left button ---- */
  type Drag = { mode: 'pan' | 'axis' | 'time' | 'box' | 'pick'; area: Area; x: number; y: number; t: number; start: Range; moved: boolean;
    scales: { ps: any; from: number; to: number; h: number }[]; ps?: any; v?: Range };
  let drag: Drag | null = null;
  const box = document.createElement('div'); box.className = 'nav-box'; box.hidden = true;
  Object.assign(box.style, { position: 'absolute', zIndex: '6', pointerEvents: 'none', background: 'rgba(0,112,243,.1)', border: '1px solid rgba(0,112,243,.6)' });
  if (getComputedStyle(el).position === 'static') el.style.position = 'relative';
  el.appendChild(box);

  /* armed in the capture phase, started when the press comes back up to the chart's box: a press the drawing layer takes
     (a drawing or its anchor stops the event) never comes back, so a dragged drawing never moves the chart (ERRORS M422) */
  let armed: Drag | null = null;
  /** a press at (x, y): of an axis, which it will stretch, or of the plot; null for an axis with nothing on it */
  function pressed(a: Area, x: number, y: number): Drag | null {
    sync();
    const d: Drag = { mode: 'pan', area: a, x, y, t: now(), start: { ...tgt }, moved: false, scales: [] };
    if (a.kind === 'axis') { const ps = scale(a.pane, a.side!), v = vis(ps); if (!ps || !v || !isNormal(ps)) return null; d.mode = 'axis'; d.ps = ps; d.v = { from: v.from, to: v.to } }
    else if (a.kind === 'time') d.mode = 'time';
    return d;
  }
  function onDownCapture(e: PointerEvent) {
    armed = null;
    if (e.button !== 0 || e.pointerType === 'touch' || opt.blocked?.()) return;
    const a = areaAt(e.clientX, e.clientY); if (!a) return;
    const d = pressed(a, e.clientX, e.clientY); if (!d) return;
    if (d.mode !== 'pan') { /* an axis */ }
    else if (e.ctrlKey || e.metaKey) d.mode = opt.pickBox ? 'pick' : 'box';
    else if (e.shiftKey && opt.pickBox) d.mode = 'box';
    else d.scales = scalesOf(a.pane).filter(ps => manual(ps) && isNormal(ps)).map(ps => {
      const v = vis(ps)!, m = ps.options().scaleMargins || { top: 0, bottom: 0 };
      return { ps, from: v.from, to: v.to, h: paneH(a.pane) * (1 - m.top - m.bottom) || 1 };
    });
    armed = d;
  }
  const take = (d: Drag) => { drag = d; gliding = false; vel = 0; cur.from = tgt.from; cur.to = tgt.to };
  function onDown(e: PointerEvent) {
    if (!armed) return;
    take(armed); armed = null; if (!drag) return;
    if (drag.mode !== 'pan') e.preventDefault();
    document.documentElement.classList.add(drag.mode === 'axis' ? 'nav-ns' : drag.mode === 'time' ? 'nav-ew' : drag.mode === 'box' || drag.mode === 'pick' ? 'nav-box-on' : 'nav-grab');
  }
  function onMove(e: PointerEvent) {
    if (!drag || e.pointerType === 'touch') return;
    if (!(e.buttons & 1)) { onUp(e); return }
    moveTo(e);
  }
  function moveTo(e: { clientX: number; clientY: number }) {
    const d = drag; if (!d) return;
    const dx = e.clientX - d.x, dy = e.clientY - d.y;
    if (!d.moved && Math.hypot(dx, dy) < 2) return;
    d.moved = true;
    if (d.mode === 'pan') {
      const t = now(), span = d.start.to - d.start.from, shift = -dx * span / plotW();
      const prevFrom = tgt.from;
      tgt.from = d.start.from + shift; tgt.to = d.start.to + shift; clampT();
      const dtm = Math.max(1, t - d.t), movedPx = -(tgt.from - prevFrom) * plotW() / span;
      vel = vel * .6 + (movedPx / dtm * 1000) * .4; d.t = t;
      cur.from = tgt.from; cur.to = tgt.to; setRange(cur);
      for (const s of d.scales) { const k = dy / s.h * (s.to - s.from); setManual(s.ps, { from: s.from + k, to: s.to + k }) }
    } else if (d.mode === 'axis') {
      const f = Math.exp(dy * NAV.AXIS_SPEED), c = (d.v!.from + d.v!.to) / 2, h = (d.v!.to - d.v!.from) / 2 * f;
      setManual(d.ps, { from: c - h, to: c + h });
    } else if (d.mode === 'time') {
      const span = (d.start.to - d.start.from) * Math.exp(-dx * NAV.AXIS_SPEED);
      tgt.to = d.start.to; tgt.from = d.start.to - span; clampT();
      cur.from = tgt.from; cur.to = tgt.to; setRange(cur);
    } else if (d.mode === 'box' || d.mode === 'pick') {
      const r = el.getBoundingClientRect();
      const x0 = Math.min(d.x, e.clientX) - r.left, x1 = Math.max(d.x, e.clientX) - r.left;
      const y0 = Math.min(d.y, e.clientY) - r.top, y1 = Math.max(d.y, e.clientY) - r.top;
      const zoom = d.mode === 'box';                                  // blue: the view goes there; ink, dashed: what is in it is selected
      Object.assign(box.style, { left: x0 + 'px', top: y0 + 'px', width: (x1 - x0) + 'px', height: (y1 - y0) + 'px',
        background: zoom ? 'rgba(0,112,243,.1)' : 'rgba(23,23,23,.06)', border: zoom ? '1px solid rgba(0,112,243,.6)' : '1px dashed rgba(23,23,23,.7)' }); box.hidden = false;
    }
  }
  function onUp(e: PointerEvent) {
    const d = drag; if (!d || e.pointerType === 'touch') return;
    drag = null;
    document.documentElement.classList.remove('nav-grab', 'nav-ns', 'nav-ew', 'nav-box-on');
    if (d.mode === 'pan' && d.moved && now() - d.t < NAV.THROW_MS && Math.abs(vel) > 60) { gliding = true; kick() }
    else vel = 0;
    if (d.mode === 'box' || d.mode === 'pick') {
      box.hidden = true;
      const w = Math.abs(e.clientX - d.x), h = Math.abs(e.clientY - d.y);
      if (e.type !== 'pointercancel' && d.mode === 'pick' && Math.max(w, h) >= NAV.BOX_MIN)
        opt.pickBox!({ left: Math.min(d.x, e.clientX), top: Math.min(d.y, e.clientY), right: Math.max(d.x, e.clientX), bottom: Math.max(d.y, e.clientY) });
      if (d.mode === 'pick' || w < NAV.BOX_MIN || h < NAV.BOX_MIN) return;
      const xa = plotX(Math.min(d.x, e.clientX)), xb = plotX(Math.max(d.x, e.clientX));
      const la = ts.coordinateToLogical(xa), lb = ts.coordinateToLogical(xb);
      if (la != null && lb != null && lb > la) { tgt.from = la; tgt.to = lb; clampT() }
      const top = paneRects()[d.area.pane]?.top ?? 0, ya = Math.min(d.y, e.clientY) - top, yb = Math.max(d.y, e.clientY) - top;
      for (const ps of scalesOf(d.area.pane).filter(isNormal)) {
        const v = vis(ps)!, hi = priceAt(ps, d.area.pane, ya), lo = priceAt(ps, d.area.pane, yb);
        const m = ps.options().scaleMargins || { top: 0, bottom: 0 }, k = (hi - lo) / Math.max(.05, 1 - m.top - m.bottom);
        /* the range whose inside (between the margins) is the box */
        const want = { from: lo - k * m.bottom, to: hi + k * m.top };
        ps.setVisibleRange({ from: v.from, to: v.to });               // by hand from here, starting where it stands
        yAnim.set(ps, { cur: { from: v.from, to: v.to }, tgt: want });
      }
      kick();
    }
  }
  function onDbl(e: MouseEvent) {
    const a = areaAt(e.clientX, e.clientY); if (!a || a.kind === 'plot') return;    // a double-click in the plot is the page's (a pane's maximise)
    e.preventDefault(); e.stopPropagation(); giveBack(a);
  }
  /** an axis back to its default: a price axis to the auto-fit, the dates to the first view (C5) */
  function giveBack(a: Area) {
    if (a.kind === 'axis') { const ps = scale(a.pane, a.side!); if (ps && manual(ps)) leaveManual(ps, a.pane, a.side!) }
    else { const h = opt.home?.(); if (h) nav.goTo(h) }
  }

  /* ---- a finger on an axis (C4, C5, C12; ERRORS M1888). The library's own axis drag is off for the mouse and with it for a finger, and it calls a finger's
     drag along a price axis the page's scroll. A price axis takes a finger that goes up or down, the dates' one that goes sideways; the first move says
     which, and only what is taken is kept from the page. What lies over the chart (a button, a drawing's anchor) keeps its touch: an axis is the chart's own
     canvas. A second finger ends it: a pinch is the library's. ---- */
  let finger: Drag | null = null, tap = { t: -Infinity, on: '' };
  const letGo = () => { if (finger && drag === finger) drag = null; finger = null };
  /** a price axis set by hand no longer follows the bars: a finger in the plot then moves the prices as well, as the mouse does; where the page or a window
      around the chart scrolls, up and down stays its scroll */
  let freeY = false;
  const scrolls = () => { for (let p: HTMLElement | null = el; p; p = p.parentElement) { const o = getComputedStyle(p).overflowY; if (p.scrollHeight > p.clientHeight + 1 && (o === 'auto' || o === 'scroll' || p === document.documentElement && o !== 'hidden')) return true } return false };
  function onTouchStart(e: TouchEvent) {
    letGo(); if (e.touches.length !== 1 || !(e.target instanceof HTMLCanvasElement) || opt.blocked?.()) return;
    const f = e.touches[0], a = areaAt(f.clientX, f.clientY); if (!a) return;
    if (a.kind !== 'plot') { finger = pressed(a, f.clientX, f.clientY); return }
    const free = scalesOf(a.pane).some(manual) && !scrolls(); if (free !== freeY) { freeY = free; chart.applyOptions({ handleScroll: { vertTouchDrag: free } }) }
  }
  function onTouchMove(e: TouchEvent) {
    const d = finger, f = e.touches[0]; if (!d || !f) return;
    if (drag !== d) { const dx = Math.abs(f.clientX - d.x), dy = Math.abs(f.clientY - d.y); if (d.mode === 'axis' ? dx > dy : dy > dx) { finger = null; return } take(d) }
    if (e.cancelable) e.preventDefault(); moveTo(f);
  }
  function onTouchEnd(e: TouchEvent) {
    const d = finger; letGo(); if (!d || e.type === 'touchcancel') return;
    const on = d.area.kind + d.area.pane + (d.area.side ?? ''), t = now(), twice = !d.moved && tap.on === on && t - tap.t < NAV.TAPS_MS;
    tap = d.moved || twice ? { t: -Infinity, on: '' } : { t, on }; if (twice) { e.preventDefault(); giveBack(d.area) }
  }

  el.addEventListener('wheel', onWheel, { passive: false });
  el.addEventListener('pointerdown', onDownCapture, true);
  el.addEventListener('pointerdown', onDown);
  window.addEventListener('pointermove', onMove);
  window.addEventListener('pointerup', onUp);
  window.addEventListener('pointercancel', onUp);
  el.addEventListener('dblclick', onDbl, true);
  el.addEventListener('touchstart', onTouchStart, { capture: true, passive: true }); el.addEventListener('touchmove', onTouchMove, { passive: false });
  el.addEventListener('touchend', onTouchEnd); el.addEventListener('touchcancel', onTouchEnd);

  const nav: Nav = {
    /** glide to a range (a reset, a timeframe) */
    goTo(r: Range) { sync(); gliding = false; vel = 0; tgt.from = r.from; tgt.to = r.to; kick() },
    /** the first view and every price axis back to the auto-fit */
    reset() { const h = opt.home?.(); if (h) nav.goTo(h); fitPrices() },
    fitPrices,
    moving:() => !!raf || !!drag,
    destroy() {
      cancelAnimationFrame(raf); raf = 0;
      ts.unsubscribeVisibleLogicalRangeChange(onRange);
      el.removeEventListener('wheel', onWheel); el.removeEventListener('pointerdown', onDownCapture, true);
      el.removeEventListener('pointerdown', onDown); el.removeEventListener('dblclick', onDbl, true);
      window.removeEventListener('pointermove', onMove); window.removeEventListener('pointerup', onUp); window.removeEventListener('pointercancel', onUp);
      el.removeEventListener('touchstart', onTouchStart, true); el.removeEventListener('touchmove', onTouchMove); el.removeEventListener('touchend', onTouchEnd); el.removeEventListener('touchcancel', onTouchEnd);
      box.remove(); chart.addSeries = addSeries; chart.removeSeries = removeSeries; ts.setVisibleLogicalRange = orderSet;
    },
  };
  /* for the browser checks (verification/terminal_api/terminal_look/smooth_nav.mjs): the chart and the view's state */
  (el as any).__smoothNav = { chart, nav, view: () => ({ cur: { ...cur }, tgt: { ...tgt }, gliding, busy: !!raf }) };
  return nav;
}

/** a drawing tool is armed on the toolbar (its press places a point, it never moves the chart) */
export const drawToolArmed = () => !!document.querySelector('.dr-btn.active[data-tool]:not([data-tool=""])');
