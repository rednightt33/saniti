/* EXEC-INTRADAY-FEATURES C3 (user 2026-11-01): an intraday candle's key is its open time on the exchange's clock
   ('YYYY-MM-DDTHH:MM', timeframe.ts barKey); the page compares and stores keys, and only lightweight-charts sees numbers.
   It is given the key's wall-clock time read as UTC seconds, so its axis and crosshair show the exchange's clock (WIB)
   with no zone of the browser involved, and a time it answers (crosshair, coordinate) comes back as the same key through
   keyOf. A daily, weekly or monthly key ('YYYY-MM-DD') passes unchanged, so the wrapper is a no-op on those charts. */
/* ERRORS M1411 (B2-F17): a time axis names a month where the month before it left room; after a short month (March 2026: Nyepi and
   Lebaran) the library drops "Apr" and labels the next free day alone, "2", which reads as nothing. A day's label carries
   its month ("2 Apr") on every chart of the Terminal; years, months and hours keep the library's own words (null). */
const DAY_MARK = 2;                                        // lightweight-charts TickMarkType.DayOfMonth
const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
export function dayTick(time: any, type: number): string | null {
  if (type !== DAY_MARK) return null;
  const d = typeof time === 'number' ? new Date(time * 1000).toISOString() : typeof time === 'string' ? time : time && typeof time === 'object' ? `${time.year}-${String(time.month).padStart(2, '0')}-${String(time.day).padStart(2, '0')}` : '';
  const m = /^\d{4}-(\d\d)-(\d\d)/.exec(d); return m ? `${Number(m[2])} ${MONTHS[Number(m[1]) - 1]}` : null;
}
/* a candle's time is asked for once for every line of every indicator: 9,000 candles, read as a date each time, were a tenth of a drawing (ERRORS M1698) */
const seconds = new Map<string, number>(), KEYS_KEPT = 60_000;
export const toChart = (t: any) => { if (typeof t !== 'string' || t.length <= 10) return t; let s = seconds.get(t);
  if (s === undefined) { if (seconds.size >= KEYS_KEPT) seconds.clear(); seconds.set(t, s = Date.parse(t + ':00Z') / 1000) } return s };
export const fromChart = (t: number) => new Date(t * 1000).toISOString().slice(0, 16);

const point = (p: any) => p && typeof p.time === 'string' && p.time.length > 10 ? { ...p, time:toChart(p.time) } : p;

function series<S>(s: S): S {
  const x: any = s, set = x.setData.bind(x), update = x.update.bind(x);
  x.setData = (data: any[]) => set(data.map(point));
  x.update = (bar: any, ...rest: any[]) => update(point(bar), ...rest);
  return s;
}

/** a chart whose series, custom ones included, crosshair and time scale take candle keys */
export function keyedChart<C>(chart: C): C {
  const c: any = chart;
  if (c.__keyed) return chart;
  c.__keyed = true;
  const add = c.addSeries.bind(c), cross = c.setCrosshairPosition.bind(c), ts = c.timeScale(), t2c = ts.timeToCoordinate.bind(ts);
  c.addSeries = (...a: any[]) => series(add(...a));
  /* ERRORS M1500 (the user 2026-12-27: Net Flow Streak as Strip): a custom series (stripSeries.ts) takes candle keys too. Its keys went
     to the library as they were, which read each as a day: a slot of its own per session, the candles pushed apart, no cell drawn */
  if (c.addCustomSeries) { const custom = c.addCustomSeries.bind(c); c.addCustomSeries = (...a: any[]) => series(custom(...a)) }
  c.setCrosshairPosition = (price: number, time: any, s: any) => cross(price, toChart(time), s);
  ts.timeToCoordinate = (t: any) => t2c(toChart(t));
  return chart;
}

/** the lightweight-charts module with createChart giving keyed charts (ctx.L on an intraday page) */
export function keyedCharts<T extends { createChart: (...a: any[]) => any }>(L: T): T {
  return { ...L, createChart:(...a: any[]) => keyedChart(L.createChart(...a)) };
}

/** ERRORS M326 (UI audit 2026-11-01): a chart that follows the main chart's time range (the Flow Timeline, an asset's
    Flow pane) ends its time scale where the main chart ends. lightweight-charts limits how far right a chart scrolls from
    its last bar that has a value (whitespace after it does not count), so a follower whose data stops earlier (broker
    data behind the prices: three sessions are about 195 candles on 5M) cannot take the main chart's range: it sits off
    the candles, and with the pointer on it pushes its clipped range back onto the main chart. An invisible series with a
    value on every candle gives the follower the same last bar. It sits on the follower's main price scale (`scale`, the
    one lightweight-charts positions a crosshair set from code against: with no value in the visible range it throws
    "Value is null") and adds nothing to that scale's range (autoscaleInfoProvider null); it draws nothing. Add it after
    the chart's own series: a price scale takes its number format from its first series. */
export function anchorTimeScale(L: any, chart: any, times: any[], scale = 'right') {
  const s = chart.addSeries(L.LineSeries, { priceScaleId:scale, lineVisible:false, pointMarkersVisible:false,
    crosshairMarkerVisible:false, priceLineVisible:false, lastValueVisible:false, autoscaleInfoProvider:() => null });
  s.setData(times.map(time => ({ time, value:0 })));
  return s;
}

/** series markers with candle keys */
export const keyedMarkers = (markers: any[]) => markers.map(point);

/** ERRORS M419 (2026-11-09): a crosshair copied to a chart that has no bar at that time (the Flow Timeline before its
    broker rows arrive, or with fewer sessions than the candles) makes lightweight-charts throw "Value is null". The copy
    runs inside the chart's own event, so the throw also broke whatever redrew the chart under a resting pointer: the
    broker load stopped and the right panel stayed on "Loading". Every chart's setCrosshairPosition clears the crosshair
    instead of throwing. */
export function safeCrosshair<C>(chart: C): C {
  const c: any = chart;
  if (c.__safeCross) return chart;
  c.__safeCross = true;
  const cross = c.setCrosshairPosition.bind(c);
  c.setCrosshairPosition = (price: number, time: any, s: any) => {
    try { cross(price, time, s) } catch { try { c.clearCrosshairPosition() } catch { /* a removed chart */ } }
  };
  return chart;
}

/** the lightweight-charts module whose every chart has the safe crosshair (main.ts, around keyedCharts) */
export function safeCharts<T extends { createChart: (...a: any[]) => any }>(L: T): T {
  return { ...L, createChart:(...a: any[]) => safeCrosshair(L.createChart(...a)) };
}

/** ERRORS M423 (2026-11-11): a hidden series still sits on its price scale, so an indicator turned off (the eye) kept the
    main chart's right axis showing a crosshair price ("0", "-0.4") with nothing drawn on it. Every series of this chart
    that is hidden is parked on an overlay scale of its own (no axis), and goes back to its scale when shown again.
    ERRORS M1032 (2026-12-24): the parked scale fits the hidden series alone, so a price read through one stood at another
    height than the axis the eye reads (a drawing on the Line chart, tied to the hidden candles; the grid's shared crosshair;
    a drawing in a pane whose first line is off). A parked series therefore converts, and answers for its price scale, through
    the first series shown on its home scale in its pane (the candles' is the main line); with none shown, through its own.
    ERRORS M1190 (2026-12-26): an overlay scale ("volume") has no axis and lives only while a series stands on it, so parking its
    last series ended it, and the scale made when the series came back had the library's margins, not the ones it had been
    given: the volume rose from 18 % of the pane to 80 %. What an overlay scale is told, by the chart or by a series, is kept
    here and told again to the scale a series comes back to. `left` and `right` are the chart's own and stay. */
export function parkHiddenSeries<C>(chart: C): C {
  const c: any = chart;
  if (c.__parked) return chart;
  c.__parked = true;
  let n = 0;
  interface Entry { s: any; home: string; parked: boolean; own: { priceToCoordinate: any; coordinateToPrice: any; priceScale: any } }
  const all = new Map<any, Entry>();                         // in the order they were added
  const paneOf = (s: any) => { try { return s.getPane?.()?.paneIndex?.() ?? 0 } catch { return -1 } };   // -1: a removed series
  const reader = (e: Entry): Entry => {
    if (!e.parked) return e;
    const pane = paneOf(e.s);
    for (const o of all.values()) if (!o.parked && o.home === e.home && paneOf(o.s) === pane) return o;
    return e;
  };
  const told = new Map<string, any>(), overlay = (id: unknown) => typeof id === 'string' && id !== 'left' && id !== 'right', keyOf = (pane: number, id: string) => `${pane}|${id}`;
  /** a scale whose options are also kept (each call of the library gives a new object for the scale) */
  const heard = (ps: any, pane: number, id: string) => {
    if (!overlay(id) || typeof ps?.applyOptions !== 'function') return ps;
    const set = ps.applyOptions.bind(ps); ps.applyOptions = (o: any) => { told.set(keyOf(pane, id), { ...told.get(keyOf(pane, id)), ...o }); set(o) };
    return ps;
  };
  if (c.priceScale) { const scale = c.priceScale.bind(c); c.priceScale = (id: string, pane?: number) => heard(scale(id, pane), pane ?? 0, id) }
  const add = c.addSeries.bind(c), remove = c.removeSeries?.bind(c);
  c.addSeries = (type: any, options: any = {}, ...rest: any[]) => {
    const park = `__hidden${++n}`, hidden = options.visible === false;
    const s = add(type, hidden ? { ...options, priceScaleId:park } : options, ...rest);
    const apply = s.applyOptions.bind(s);
    const e: Entry = { s, home:options.priceScaleId ?? 'right', parked:hidden,
      own:{ priceToCoordinate:s.priceToCoordinate?.bind(s), coordinateToPrice:s.coordinateToPrice?.bind(s), priceScale:s.priceScale?.bind(s) } };
    all.set(s, e);
    s.priceToCoordinate = (price: number) => reader(e).own.priceToCoordinate(price);
    s.coordinateToPrice = (y: number) => reader(e).own.coordinateToPrice(y);
    s.priceScale = () => heard(reader(e).own.priceScale(), paneOf(s), e.home);
    s.applyOptions = (o: any) => {
      if (o && o.priceScaleId !== undefined) e.home = o.priceScaleId;
      const vis = o && o.visible !== undefined ? o.visible : !e.parked;
      const next = vis === false ? park : e.home;
      apply(o && (vis === false) !== e.parked || (o && o.priceScaleId !== undefined) ? { ...o, priceScaleId:next } : o);
      const back = e.parked && vis !== false; e.parked = vis === false;
      const was = back && overlay(e.home) ? told.get(keyOf(paneOf(s), e.home)) : null; if (was) e.own.priceScale?.()?.applyOptions?.(was);
    };
    return s;
  };
  if (remove) c.removeSeries = (s: any) => { remove(s); all.delete(s) };
  return chart;
}
