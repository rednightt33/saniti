/* EXEC-TERMINAL-PANELS C1 (user 2026-10-26: "kita tinggal draw, maka broker summary dan lain sebagainya langsung
   terupdate di panel sebelah kanan"): drag across the main chart to choose a period. While the mode is on, a layer over
   the chart takes the pointer (the chart neither pans nor zooms), shades the chosen sessions and hands the first and
   last session dates to `done`. Escape cancels.
   EXEC-REFINE-17DEC RF35 (src/ui/aside.ts): for the pick's life every floating surface over the chart steps aside (a pop-out
   window, a floating dialog, the calendar, the drawer, an indicator's box: each marked by its constructor) and comes back as
   it was when the pick ends, the focus on the control that started it; Esc is the pick's alone meanwhile. A caller only asks
   for the period: it never hides or brings back anything itself. */
import type { Ctx } from './context';
import { $ } from './context';
import { longDay } from '../ui/calendar';
import { FLOAT_MARK, focusKey, isAside, stepAside, type SurfaceEl } from '../ui/aside';

/** the sessions between two logical positions, clamped to the chart's dates; null when nothing is covered */
export function sessionsBetween(dates: string[], a: number, b: number): [string, string] | null {
  if (!dates.length || !Number.isFinite(a) || !Number.isFinite(b)) return null;
  const lo = Math.max(0, Math.round(Math.min(a, b))), hi = Math.min(dates.length - 1, Math.round(Math.max(a, b)));
  return lo > hi ? null : [dates[lo], dates[hi]];
}

/** the crosshair while a period is chosen: its usual lines in the band's blue (terminal.css .rs-band) */
export const SEL_LINE = { color:'rgba(0,112,243,.85)', labelBackgroundColor:'#0070f3' };
const pick = (l: any) => ({ color:l.color, labelBackgroundColor:l.labelBackgroundColor });

export function initRangeSelect(ctx: Ctx) {
  const { chart } = ctx;
  const wrap = $('chart').parentElement as HTMLElement;
  let active: (() => void) | null = null;

  ctx.selectRangeOnChart = (done: (from: string, to: string, candles: [string, string]) => void, cancelled?: () => void) => {
    active?.();
    /* RF35: the control that started the pick (the focus now: a window's Custom, the calendar hands it back to its anchor),
       then every marked surface over the chart's box steps aside; one that held the focus lets it go */
    const opener = focusKey(document.activeElement);
    const comeBack = stepAside(wrap.getBoundingClientRect(), document.querySelectorAll(`[${FLOAT_MARK}]`) as unknown as Iterable<SurfaceEl>);
    if (isAside(document.activeElement)) (document.activeElement as HTMLElement).blur();
    /* the focus back on the opener once the pick has ended and its result is drawn, unless that result placed it itself */
    const refocus = () => { const el = opener?.(), at = document.activeElement;
      if (el && (!at || at === document.body || at === document.documentElement) && !isAside(el)) el.focus({ preventScroll:true }) };
    const layer = document.createElement('div'); layer.className = 'rs-layer';
    const band = document.createElement('div'); band.className = 'rs-band'; band.hidden = true;
    /* the hint carries a Cancel button: a touch screen has no Esc (front-end audit 2026-10-30, I4) */
    const hint = document.createElement('div'); hint.className = 'rs-hint';
    const say = document.createElement('span'), cancel = document.createElement('button');
    cancel.type = 'button'; cancel.className = 'rs-cancel'; cancel.textContent = 'Cancel'; cancel.title = 'Cancel (Esc)';
    hint.append(say, cancel);
    layer.append(band, hint); wrap.appendChild(layer); wrap.classList.add('rs-on');
    // a deep copy: applyOptions merges into the chart's own option objects, so a reference would turn off too
    const opts: any = chart.options(), keep = JSON.parse(JSON.stringify({ handleScroll:opts.handleScroll, handleScale:opts.handleScale }));
    /* EXEC-TERMINAL-BS-SIDE (user 2026-10-28: "pas kita select on chart, hover state-nya currently di mana. Boleh nggak
       dibuat hover state-nya sama seperti crosshair? Tapi ya warna biru aja"): the layer takes every pointer move, so the
       chart's own crosshair would stand still; while choosing, the pointer is handed to it (on the session under the
       pointer, at the pointer's price) and it is drawn in the band's blue, then put back as it was. */
    const keepXh = JSON.parse(JSON.stringify({ crosshair:{ vertLine:pick(opts.crosshair.vertLine), horzLine:pick(opts.crosshair.horzLine) } }));
    chart.applyOptions({ handleScroll:false, handleScale:false, crosshair:{ vertLine:{ ...SEL_LINE }, horzLine:{ ...SEL_LINE } } } as any);
    const left = () => chart.priceScale('left').width();
    const xOf = (e: PointerEvent) => e.clientX - $('chart').getBoundingClientRect().left - left();
    const logical = (x: number) => chart.timeScale().coordinateToLogical(x) as number | null;
    /* EXEC-TERMINAL-PANELS-2 (user 2026-10-27: "tinggal click sekali dan click sekali lagi pada tanggal yang sama"): a
       drag picks its sessions at once; a click without a drag sets the first day, the next click the last day (the
       same day gives a one-day period). The band follows the pointer between the two clicks. */
    const HINT = 'Drag, or click the first and the last day (twice the same day for one day)';
    say.textContent = HINT;
    let x0: number | null = null, pressed = false, firstClick = false;
    const sessions = (a: number, b: number) => sessionsBetween(ctx.dates, logical(Math.min(a, b)) ?? NaN, logical(Math.max(a, b)) ?? NaN);
    // EXEC-TERMINAL-WM: a weekly or monthly candle's period runs to its last session
    const endOf = (start: string) => ctx.endDates[ctx.idxByTime.get(start) ?? -1] ?? start;
    const paint = (x1: number) => {
      const s = sessions(x0!, x1);
      // the band spans whole sessions: from the left edge of the first to the right edge of the last
      const ts = chart.timeScale(), w = Math.max(2, ts.options().barSpacing);
      const xa = s ? ts.timeToCoordinate(s[0] as any) : null, xb = s ? ts.timeToCoordinate(s[1] as any) : null;
      const a = xa != null ? xa - w / 2 : Math.min(x0!, x1), b = xb != null ? xb + w / 2 : Math.max(x0!, x1);
      band.hidden = false; band.style.left = left() + a + 'px'; band.style.width = Math.max(1, b - a) + 'px';
      const e = s ? endOf(s[1]) : '';
      const d0 = s ? s[0].slice(0, 10) : '';                  // an intraday candle's session: its key's date
      say.textContent = s ? (d0 === e ? longDay(d0) : `${longDay(d0)} – ${longDay(e)}`) + (firstClick ? ' · click the last day' : '') : HINT;
    };
    const down = (e: PointerEvent) => {
      if (e.button !== 0 || (e.target as HTMLElement).closest('.rs-cancel')) return;
      e.preventDefault(); layer.setPointerCapture(e.pointerId); pressed = true;
      if (!firstClick) { x0 = xOf(e); paint(x0) }
    };
    const main = () => ctx.displayMode === 'return' || ctx.chartStyle === 'line' ? ctx.mainLine : ctx.candle;
    // a position set from code fires no crosshair event, so the legend and the Flow chart are moved the way a hover on
    // Broker inventory moves them (flow.ts crosshairAt), then the line is put at the pointer's price
    const cross = (i: number | null) => ctx.crosshairAt ? ctx.crosshairAt(i) : i === null && chart.clearCrosshairPosition();
    const follow = (e: PointerEvent) => {
      const i = Math.round(logical(xOf(e)) ?? NaN), s = main();
      const price = s.coordinateToPrice(e.clientY - $('chart').getBoundingClientRect().top);
      if (!(i >= 0 && i < ctx.dates.length) || price == null) return cross(null);
      cross(i); chart.setCrosshairPosition(price as number, ctx.dates[i] as any, s as any);
    };
    const move = (e: PointerEvent) => { follow(e); if (x0 !== null && (pressed || firstClick)) paint(xOf(e)) };
    const up = (e: PointerEvent) => {
      if (x0 === null || !pressed) return;
      pressed = false;
      const x1 = xOf(e);
      if (!firstClick && Math.abs(x1 - x0) < 3) { firstClick = true; paint(x1); return }   // the first click: wait for the second
      const s = sessions(x0, x1);
      stop(!!s); if (s) { done(s[0].slice(0, 10), endOf(s[1]), s); refocus() }
    };
    /* RF35: Esc is the pick's alone (window, capture: before a stepped-aside dialog's own Esc, the lock's, the drawer's) */
    const key = (e: KeyboardEvent) => { if (e.key === 'Escape') { e.preventDefault(); e.stopImmediatePropagation(); stop() } };
    /* a pick that ends without a range (Esc, Cancel, a cancelled pointer, another pick) tells its caller, whose own state goes
       back (front-end audit I2: a box's period switch, indicators.ts paintBox); what stepped aside comes back here first (RF35) */
    function stop(picked = false) {
      layer.remove(); wrap.classList.remove('rs-on'); removeEventListener('keydown', key, true);
      cross(null); chart.applyOptions({ ...keep, ...keepXh } as any); active = null;
      comeBack();                                                     // RF35: every surface stepped aside, back as it was
      if (!picked) { cancelled?.(); refocus() }
    }
    cancel.addEventListener('click', () => stop());
    layer.addEventListener('pointerdown', down); layer.addEventListener('pointermove', move);
    layer.addEventListener('pointerleave', () => cross(null));
    layer.addEventListener('pointerup', up); layer.addEventListener('pointercancel', () => stop());
    addEventListener('keydown', key, true);
    active = () => stop();
  };
}
