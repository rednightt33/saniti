/* EXEC-IDX-REDIS-PILOT tahap 1, 1.5 (the user 2026-12-10: "Setuju, D-1 A, D-2 sesuai saran, lanjut tahap 1"): the chart
   follows the live prices (data/liveFeed.ts, edge-bff's stream of the Redis the idx-redis-worker writes from TradingView,
   10 minutes behind the exchange) while it is open.

   - A candle the chart has: a live change is written in place (data/liveCandles.ts planCandles): its candle, its line
     point (Price or Return) and its volume bar, with lightweight-charts' update() (historical for an earlier candle),
     and the legend when it shows that candle. No rebuild, no download.
   - How it moves (the user 2026-12-11: "Opsi 2 ya"; CHART_INTERACTIONS.md C17, data/liveMotion.ts): the newest candle
     glides to its new values in GLIDE_MS and a new candle grows from its open; the page's own values are the real ones
     at once and the axis label reads the real price (ctx.liveReal). An earlier candle, a page nobody sees and a viewer who
     asked for reduced motion get the jump.
   - A candle the chart does not have (a new bar of an intraday timeframe, a new session): the page is built again in place
     on the files it read (main.ts liveRebuild, data/live.ts `reuse`), with the view kept. It waits while the user is in the
     middle of something a build would lose: a press, a dialog or menu, a field with the focus, an armed drawing tool
     (ctx.busyHooks), any input in the last QUIET_MS.
   - D-2: the price indicators, Statistics (what Relative performance compares with: IHSG, or the market's own) and the added assets follow at most once
     per FOLLOW_MS, in idle time. The Flow Timeline, Broker activity, the Bandar detector, the Flow indicators and Events
     stay on the published broker data.
   - Storage wins: a live bar of the newest stored candle or an older one is never drawn (planCandles).
   - Solution B (ERRORS M667): the live bars are drawn only while they join the stored candles (data/liveFeed.ts
     joinPart); a bar after a hole in the feed is not drawn or built and the badge says "Live off · ..." (nothing joins)
     or "Live stopped at ..." (UD226 a: the bars before the hole stay).
   - The badge: "Delayed 10 min · updated HH:MM WIB" (SY14 A; "Live" only without a delay; paused: "Live data paused ·
     last update ..."), top right of
     the chart (an intraday chart's note keeps its first part, "15M history from ...", before it). */
import type { Ctx } from './context';
import { chartNote } from './context';
import { lifeId, onDispose } from './life';
import { onSeen, seen } from '../../../shared/seen';
import { inCell } from './gridHooks';
import { quoteAt, tellPrice } from './tab';
import { joinPart, liveFeed, liveKey, type LiveBar } from '../data/liveFeed';
import { badgeText, planCandles, volumePoint, WIB, type CandleChange } from '../data/liveCandles';
import { between, closesIn, countdownText, flatAt, GLIDE_MS, GLIDE_REST_MS, offGrid, realOf, tooSlow, type Shape } from '../data/liveMotion';
import type { Timeframe } from '../data/timeframe';

export const FOLLOW_MS = 3000;            // the indicators, Statistics and the added assets: at most once per FOLLOW_MS
export const QUIET_MS = 1500;             // a build for a new candle waits until the page has had no input for this long
export const REBUILD_GAP_MS = 15_000;     // at most one build for new candles per REBUILD_GAP_MS (never a loop of builds)
const BUSY_RETRY_MS = 1000;
/* live bars that do not join the stored candles: the files are asked for again, at most this often */
const REFUSED_MS = 5 * 60_000;
let refusedAt = 0;
let glideRests = 0, slowGlides = 0;       // no glide before this moment of the page's clock, after two slow ones in a row (kept across the builds)
let lastRebuild = 0;                      // the page's clock at the last build for new candles (kept across the builds)
let newestSeen: { id: string; key: string } | null = null;   // the newest candle of the last build (a newer one grows in)
/** what a build in place would close or drop now: a dialog, a menu, a list, the ticker search */
const OPEN_LAYER = '.idlg-back:not([hidden]), .gp-backdrop, .cs-pop:not([hidden]), [role="dialog"]:not([hidden]):not(.fw), [role="menu"]:not([hidden]), [role="listbox"]:not([hidden])';

/** `rebuild` builds the page again with the live candles (main.ts liveRebuild): false when it could not (the page stays) */
export function initLive(ctx: Ctx, rebuild: () => Promise<boolean>) {
  const live = ctx.M.live;
  if (!live || ctx.M.mode !== 'live') return;
  const life = lifeId(), gone = () => life !== lifeId();
  const { SYMBOL, ohlc, volume, lineData, closes, idxByTime } = ctx;
  const tf = (ctx.M.tf || 'D') as Timeframe, zone = ctx.M.market?.timezone, clock = zone ? { zone, word:zone } : WIB;
  const frame = { keys:ctx.dates, at:idxByTime, tf, storedLast:live.storedLast, offset:live.offset, ...(live.daily ? { daily:live.daily } : {}) };

  /* ---- a candle in place ---- */
  const same = (i: number, k: CandleChange) => { const b = ohlc[i], v = volume[i];
    return b.open === k.o && b.high === k.h && b.low === k.l && b.close === k.c && v.value === (k.v ?? 0) && !!v.none === (k.v == null) };
  /* ---- how it moves (C17): the newest candle glides to its real values; `glide` is the one on its way ---- */
  let glide: { i: number; from: Shape; to: Shape; at: number } | null = null, raf = 0;
  let onWay: [number, number][] = [];                                       // [value drawn now, its real value] (ctx.liveReal)
  ctx.liveReal = v => realOf(v, onWay);
  const still = () => !seen() || !!window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;
  const realShape = (i: number): Shape => ({ o:ohlc[i].open, h:ohlc[i].high, l:ohlc[i].low, c:ohlc[i].close, v:volume[i].value });
  const returnOf = (c: number) => (c / (lineData[0].value || 1) - 1) * 100;
  /** the candle `i` on the chart as `s`: the real candle (`s` null), or the newest one on its way */
  function paint(i: number, s: Shape | null) {
    const b = ohlc[i], vol = volume[i], old = i < ctx.N - 1, r = s || realShape(i);
    ctx.candle.update({ time:b.time, open:r.o, high:r.h, low:r.l, close:r.c, ...ctx.candleLook?.(i) }, old);
    ctx.volumeSeries.update({ time:b.time, value:r.v, color:vol.color }, old);
    /* the line under the candles is not seen: it takes the real value at the end, not one at every frame of the way (ERRORS M1698) */
    if (ctx.displayMode !== 'return') { if (!s || ctx.mainLine.options().visible !== false) ctx.mainLine.update({ time:b.time, value:r.c }, old); onWay = s ? [[s.c, b.close]] : []; return }
    if (i === 0) { ctx.updateMainDisplay(); onWay = []; return }             // the Return line's base changed: the whole line
    const real = +returnOf(b.close).toFixed(2), drawn = s ? offGrid(returnOf(s.c), real) : real;
    ctx.mainLine.update({ time:b.time, value:drawn }, old);
    onWay = s ? [[s.c, b.close], [drawn, real]] : [];
  }
  /* every frame of the way draws every pane again. Where this computer cannot draw them at 30 a second (many panes, a slow one) a glide is a row of stops, for the pointer too: the
     candle jumps instead, and a glide is tried again after GLIDE_REST_MS (ERRORS M1698) */
  let gaps: number[] = [], lastFrame = 0;
  function step(now: number) {
    raf = 0;
    if (gone() || !glide) return;
    if (lastFrame) gaps.push(now - lastFrame); lastFrame = now;
    const t0 = performance.now(), k = (now - glide.at) / GLIDE_MS, done = k >= 1 || still();
    paint(glide.i, done ? null : between(glide.from, glide.to, k));
    probe.glide.frames++; probe.glide.maxMs = Math.max(probe.glide.maxMs, performance.now() - t0);
    if (done) { glide = null; probe.glide.ended++; slowGlides = tooSlow(gaps) ? slowGlides + 1 : 0; if (slowGlides > 1) glideRests = performance.now() + GLIDE_REST_MS; gaps = []; lastFrame = 0 } else raf = requestAnimationFrame(step);
  }
  /** whether the way from `from` can be seen: a pixel of the candle or of its volume. Every frame of a glide draws every pane again: fifteen drawings for a move nobody sees (ERRORS M1698) */
  const seenMove = (from: Shape, to: Shape) => { const far = (s: any, a: number, b: number) => { const p = s.priceToCoordinate(a), q = s.priceToCoordinate(b); return p != null && q != null && Math.abs(p - q) >= 1 };
    const on = (s: any) => s.options().visible !== false, price = on(ctx.candle) ? ctx.candle : ctx.mainLine;
    return ctx.displayMode === 'return' || far(price, from.c, to.c) || price === ctx.candle && (far(price, from.h, to.h) || far(price, from.l, to.l)) || on(ctx.volumeSeries) && far(ctx.volumeSeries, from.v, to.v) };
  /** the newest candle sets out from `from` to its real values (the arrays hold them already) */
  function setOut(i: number, from: Shape) {
    glide = { i, from, to:realShape(i), at:performance.now() };
    probe.glide.started++;
    if (!raf) raf = requestAnimationFrame(step);
  }
  onDispose(() => { if (raf) cancelAnimationFrame(raf); raf = 0; glide = null; onWay = [] });
  function setCandle(k: CandleChange): boolean {
    const i = k.i, b = ohlc[i];
    if (!b || same(i, k)) return false;
    // where the candle is drawn now: on its way (a change during a glide sets out from there), else its values
    const from = glide && glide.i === i ? between(glide.from, glide.to, (performance.now() - glide.at) / GLIDE_MS) : realShape(i);
    b.open = k.o; b.high = k.h; b.low = k.l; b.close = k.c;
    closes[i] = k.c; lineData[i].value = k.c;
    const vp = volumePoint({ d:b.time, o:k.o, c:k.c, v:k.v }), vol = volume[i];
    vol.value = vp.value; vol.color = vp.color;
    if (vp.none) vol.none = true; else delete vol.none;
    const glides = i === ctx.N - 1 && !still() && performance.now() >= glideRests && !(ctx.displayMode === 'return' && i === 0);
    if (glides && seenMove(from, realShape(i))) setOut(i, from);
    else { if (glide && glide.i === i) glide = null; paint(i, null) }
    return true;
  }
  /* the live check (verification/terminal_api/terminal_look/live_check.mjs) reads the newest candles, the view and the
     cost of each change in place from here; nothing on the page reads it */
  const probe = (window as any).__terminalLive = { draws:0, ms:0, n:() => ctx.N, range:() => ctx.chart.timeScale().getVisibleLogicalRange(),
    glide:{ started:0, ended:0, frames:0, maxMs:0 }, close:{ ticks:0, maxMs:0, text:() => closeText, y:() => closeLabels.map(l => l.view.visible() ? l.y() : null), py:() => closeLabels.map(l => l.priceView.visible() ? l.price() : null) }, shown:() => ctx.candle.dataByIndex(ctx.N - 1), label:(v: number) => ctx.candle.priceFormatter().format(v),
    candles:(k = 3) => ohlc.slice(-k).map((b, j) => ({ ...b, v:volume[ohlc.length - Math.min(k, ohlc.length) + j].value })) };
  /** the candles of these bars of the chart's ticker, drawn; the first candle drawn again (Infinity: none) */
  const keyOf = (b: LiveBar) => liveKey(b, live.offset);
  let toldPrice = NaN;
  /** solution B: the ticker's live bars that join the stored candles now and why the rest do not (the whole chain) */
  const join = () => joinPart(live.storedLast, liveFeed.store.bars(live.tf, SYMBOL), keyOf);
  function draw(bars: LiveBar[]): number {
    const t0 = performance.now(), j = join();
    if (j.refusal) {                                                       // the files may hold by now what the stream does not (a page asleep for days, ERRORS M1523)
      if (Date.now() - refusedAt > REFUSED_MS) { refusedAt = Date.now(); askRebuild() }                                                       // only the bars up to the hole (UD226 a)
      const ok = new Set(j.joined.map(b => b.b));
      bars = bars.filter(b => keyOf(b) <= live.storedLast || ok.has(b.b));
      if (!bars.length) return Infinity;                                   // the chart stays as it is, no build
    }
    const plan = planCandles(bars, frame);
    let from = Infinity;
    for (const k of plan.changes) if (setCandle(k)) from = Math.min(from, k.i);
    if (Number.isFinite(from) && ctx.lastTipIdx >= from) ctx.repaintTip?.();
    if (plan.rebuild) askRebuild();
    /* UD715: the tab of EDGE takes the price the axis label takes, now (chart 1's: a chart of the multi-chart has no tab) */
    const now = j.joined[j.joined.length - 1];
    if (now && now.c !== toldPrice && !inCell()) { toldPrice = now.c; tellPrice(SYMBOL, quoteAt(ctx.M, keyOf(now).slice(0, 10), now.c, j.joined.map(b => ({ d:keyOf(b).slice(0, 10), c:b.c })))) }
    if (Number.isFinite(from)) { probe.draws++; probe.ms = performance.now() - t0 }
    return from;
  }

  /* ---- the parts that follow (D-2), at most once per FOLLOW_MS, in idle time ---- */
  let pend = { from:Infinity, ihsg:false, assets:new Set<string>() }, timer: ReturnType<typeof setTimeout> | null = null, last = 0;
  const idle = (fn: () => void) => typeof requestIdleCallback === 'function' ? requestIdleCallback(fn, { timeout:1000 }) : setTimeout(fn, 0);
  const follow = () => {
    if (timer || gone()) return;
    timer = setTimeout(() => idle(() => {
      timer = null;
      if (gone()) return;
      last = Date.now();
      const p = pend; pend = { from:Infinity, ihsg:false, assets:new Set() };
      if (Number.isFinite(p.from)) ctx.liveIndicators?.(p.from);
      if (Number.isFinite(p.from) || p.ihsg) ctx.liveStats?.(Number.isFinite(p.from) ? p.from : ctx.N, p.ihsg);
      p.assets.forEach(t => ctx.liveAsset?.(t));
    }), Math.max(0, last + FOLLOW_MS - Date.now()));
  };
  onDispose(() => { if (timer) clearTimeout(timer); timer = null });

  /* ---- a new candle: the page is built again, once the user is not in the middle of something ---- */
  let lastInput = 0, pressed = false, asked = false, retry: ReturnType<typeof setTimeout> | null = null;
  const input = () => { lastInput = Date.now() };
  document.addEventListener('pointerdown', () => { pressed = true; input() }, true);
  document.addEventListener('pointerup', () => { pressed = false; input() }, true);
  document.addEventListener('pointercancel', () => { pressed = false }, true);
  document.addEventListener('keydown', input, true);
  document.addEventListener('wheel', input, { capture:true, passive:true });
  const editing = () => { const a = document.activeElement as HTMLElement | null;
    return !!a && (/^(INPUT|SELECT|TEXTAREA)$/.test(a.tagName) || a.isContentEditable) };
  const busy = () => pressed || Date.now() - lastInput < QUIET_MS || editing() || !!document.querySelector(OPEN_LAYER)
    || !seen() || (ctx.busyHooks || []).some(fn => { try { return fn() } catch { return false } });
  function askRebuild() { if (asked) return; asked = true; tryRebuild() }
  function tryRebuild() {
    retry = null;
    if (gone()) return;
    const wait = busy() ? BUSY_RETRY_MS : lastRebuild + REBUILD_GAP_MS - Date.now();
    if (wait > 0) { retry = setTimeout(tryRebuild, Math.min(wait, REBUILD_GAP_MS)); return }
    lastRebuild = Date.now();
    rebuild().then(done => { if (!done && !gone()) asked = false }, () => { if (!gone()) asked = false });   // the next new bar asks again
  }
  onDispose(() => { if (retry) clearTimeout(retry); retry = null });

  /* ---- the badge ---- */
  const host = ctx.container.parentElement;
  let own: HTMLElement | null = null;
  const note = ctx.tfNote;
  const baseText = note?.el.textContent || '', baseTitle = note?.el.title || '';
  function paintBadge() {
    if (gone()) return;
    const j = join(), lastJoined = j.joined[j.joined.length - 1];
    const text = badgeText(liveFeed.state, SYMBOL, j.refusal, live.storedLast, lastJoined ? keyOf(lastJoined) : '', undefined, clock);
    if (note) {                                                            // an intraday chart: its note's head, then the badge
      /* ERRORS M675: the badge on a line of its own under the head (one line ran left into the chart's legend); the
         text reads "head · badge" as before (the separator is kept, drawn at no width) */
      const t = text ? `${note.head} · ${text}` : baseText;
      if (note.el.textContent !== t) {
        if (!text) note.el.textContent = t;
        else {
          const line = (cls: string, ...parts: (string | Node)[]) => { const s = document.createElement('span'); s.className = cls; s.append(...parts); return s };
          note.el.replaceChildren(line('ln', note.head), line('ln', line('sep', ' · '), text));
        }
      }
      note.el.classList.toggle('live-note', !!text);
      note.el.title = text ? '' : baseTitle;                               // "updated once a day" is not said of a live chart
      placeNote(text ? note.el : null);
      return;
    }
    if (!text) { own?.remove(); own = null; return }
    if (!own) own = chartNote(ctx.container, 'live-note');   // ERRORS M829: a line of the one stack, never over another
    if (own.textContent !== text) own.textContent = text;
    placeNote(own);
  }
  /* ERRORS M675: the note with the badge stays clear of the chart's legend at every width and legend length: when their
     drawn text would meet, it moves under the legend (a phone keeps its place at the bottom of the plot) */
  const legendEl = host?.querySelector('.chart-legend') as HTMLElement | null;
  const textBoxes = (el: Element) => { const r = document.createRange(); r.selectNodeContents(el); return [...r.getClientRects()].filter(b => b.width > 0 && b.height > 0) };
  function placeNote(note: HTMLElement | null) {
    // the stack of the chart's notes moves as one (ERRORS M829): the badge's line with the lines above it
    const el = (note?.closest('.tf-notes') as HTMLElement | null) || note;
    if (!el || !host || !legendEl) return;
    el.style.top = '';
    if (getComputedStyle(el).top === 'auto') return;                   // placed from the bottom (a phone)
    const n = textBoxes(el), l = textBoxes(legendEl);
    if (!n.some(a => l.some(b => a.left < b.right + 8 && b.left < a.right + 8 && a.top < b.bottom && b.top < a.bottom))) return;
    const bottom = Math.max(...l.map(b => b.bottom)) - host.getBoundingClientRect().top;
    el.style.top = `${Math.ceil(bottom + 4)}px`;
  }
  const placeAll = () => placeNote(own || (note && note.el.classList.contains('live-note') ? note.el : null));
  if (host && typeof ResizeObserver !== 'undefined') { const ro = new ResizeObserver(placeAll); ro.observe(host); onDispose(() => ro.disconnect()) }

  /* ---- the countdown to the newest candle's close, a second label under its price on the axis ---- */
  /* the user 2026-12-14 (two pictures, TradingView's and ours: "size wise dan ukuran, bisa samakan seperti trading view
     punya? retain existing colour"): the countdown is the second line of one box with the price label, as on
     TradingView: directly under it at the height lightweight-charts gives an axis label (its font size and 2.5/12 of it
     above and below), and the box as wide as the wider of the two labels, at the plot's side of the axis (it filled the
     whole axis before) */
  const font = () => { const l = ctx.chart.options().layout; return { fs:l.fontSize || 12, family:l.fontFamily || 'sans-serif' } };
  /* ERRORS M751: a primitive's axis label is taller than the library's own: 2.5 px above and below for a 12 px font plus the
     2 px the library adds to a primitive's label (SeriesPrimitivePriceAxisViewWrapper additionalPadding): fs x 21/12 */
  const labelH = (fs: number) => fs * (1 + 9 / 12);
  /** an axis label's width as lightweight-charts draws it: border 1, padding fs/12 x 5 on both sides, the text, the tick */
  const labelW = (c: CanvasRenderingContext2D, text: string, fs: number, tick: boolean) => 1 + 2 * (fs / 12) * 5 + Math.ceil(c.measureText(text).width) + (tick ? 5 : 0);
  class CloseLabel {
    text = ''; req: (() => void) | null = null;
    constructor(private series: any, private last: () => { value: number; color: string } | null, private title: () => string) {}
    price() { const s = this.last(); return s ? this.series.priceToCoordinate(s.value) as number | null : null }
    y() { const y = this.price(); return y == null ? null : y + labelH(font().fs) }
    shown() { return this.series.options().visible !== false && this.price() != null }
    /* ERRORS M681 (UD235-5, the user: "ya"): the price label itself, at the NEWEST candle's price in its colour, wherever
       the chart is dragged (the library's own label read the last visible bar); the countdown under it while live */
    priceView = { coordinate:() => this.price() ?? 0, text:() => { const s = this.last(); return s ? this.series.priceFormatter().format(s.value) : '' },
      textColor:() => '#ffffff', backColor:() => this.last()?.color || '#089981', visible:() => this.shown(), tickVisible:() => true };
    view = { coordinate:() => this.y() ?? 0, text:() => this.text, textColor:() => '#ffffff', backColor:() => this.last()?.color || '#089981',
      visible:() => !!this.text && this.shown(), tickVisible:() => false };
    /* one box: the price label and the countdown are lightweight-charts' two labels of their own widths; behind them the
       box in the label's colour, as wide as the wider one, so they read as one */
    /* ERRORS M762 (check round agents_20261215-flupdate-r1, A8-01, A5-05): the box is drawn in the axis's 'normal' layer,
       over its tick labels and under the labels themselves (lightweight-charts paints bottom views, tick labels, normal
       views, then the labels): in the 'bottom' layer a tick label showed over the box beside the narrower label ("5,")
       and broke a row of its colour */
    back = { zOrder:() => 'normal' as const, renderer:() => ({ draw:(t: any) => { const yp = this.price(), s = this.last(); if (!this.view.visible() || yp == null || !s) return;
      const { fs, family } = font(), h = labelH(fs), top = yp - h / 2, bottom = yp + 1.5 * h;
      const left = (this.series.options().priceScaleId || 'right') === 'left';
      t.useBitmapCoordinateSpace(({ context:c, bitmapSize, verticalPixelRatio:vy, horizontalPixelRatio:hx }: any) => {
        c.save(); c.font = `${fs}px ${family}`;
        /* ERRORS M751 (EXEC-FL-UPDATE F6): a primitive's axis label keeps the tick's room even with no tick drawn (the
           library's moveTextToInvisibleTick is false for primitive views), so the countdown is as wide as a label with a
           tick; counting it without the tick left the box 5 px short of a countdown with hours ("01:29:55") */
        /* ERRORS M762: as wide as the labels as drawn (their evened texts), and a device pixel more above and below than
           their rows, so no row of a label's own edge reads as a second box when the price sits between pixels */
        /* 3 px past the wider label: the box, not a label's own edge, is the one left edge of both rows (a label's width
           as the library draws it can differ from labelW by a pixel or two) */
        const w = (Math.max(labelW(c, this.priceView.text(), fs, true), labelW(c, this.view.text(), fs, true)) + 3) * hx;
        c.restore();
        c.fillStyle = this.view.backColor(); c.beginPath();
        const y0 = Math.floor(top * vy) - 1, y1 = Math.ceil(bottom * vy) + 1;
        c.roundRect(left ? bitmapSize.width - w : 0, y0, Math.min(w, bitmapSize.width), y1 - y0, 2 * hx); c.fill() }) } }) };
    /* the series' title tag beside the label in the plot (the library's tag followed its own label: ERRORS M681) */
    tag = { zOrder:() => 'top' as const, renderer:() => ({ draw:(t: any) => { const yp = this.price(), name = this.title(); if (!name || !this.shown() || yp == null) return;
      const { fs, family } = font(), h = labelH(fs), pad = fs / 12 * 5, left = (this.series.options().priceScaleId || 'right') === 'left';
      /* ERRORS M762: in device pixels, its top a pixel under the box's top (the box reaches a pixel above the labels, and
         the plot's and the axis's canvases can round a pixel apart), so no row of the tag stands above the box beside the
         axis (a row the check read as a second, narrower box) */
      t.useBitmapCoordinateSpace(({ context:c, bitmapSize, horizontalPixelRatio:hx, verticalPixelRatio:vy }: any) => {
        c.save(); c.font = `${fs * vy}px ${family}`;
        const w = Math.ceil(c.measureText(name).width) + Math.round((2 * pad + 1) * hx), x = left ? 0 : bitmapSize.width - w;
        const y0 = Math.floor((yp - h / 2) * vy), y1 = Math.round((yp + h / 2) * vy);
        c.fillStyle = this.priceView.backColor(); c.fillRect(x, y0, w, y1 - y0);
        c.fillStyle = '#ffffff'; c.textBaseline = 'middle'; c.fillText(name, x + Math.round((pad + .5) * hx), Math.round(yp * vy) + .5 * vy);
        c.restore() }) } }) };
    attached(p: any) { this.req = p.requestUpdate }
    detached() { this.req = null }
    updateAllViews() {}
    priceAxisViews() { return [this.priceView, this.view] }
    priceAxisPaneViews() { return [this.back] }
    paneViews() { return [this.tag] }
  }
  const newest = (s: any) => ctx.N ? s.dataByIndex(ctx.N - 1) : null;
  const closeLabels = [
    new CloseLabel(ctx.candle, () => { const d = newest(ctx.candle), o = ctx.candle.options();
      return d ? { value:d.close, color:d.close >= d.open ? o.upColor : o.downColor } : null }, () => ctx.mainTitle?.candle || ''),
    new CloseLabel(ctx.mainLine, () => { const d = newest(ctx.mainLine); return d ? { value:d.value, color:ctx.mainLine.options().color } : null }, () => ctx.mainTitle?.line || ''),
  ];
  ctx.candle.attachPrimitive(closeLabels[0]); ctx.mainLine.attachPrimitive(closeLabels[1]);
  if (!ctx.pageLabels) { ctx.pageLabels = true; ctx.applyMainLabels?.() }   // ERRORS M681: set at the series' creation (chart.ts); else now
  let closeText = '', closeTimer: ReturnType<typeof setTimeout> | null = null;
  /** the countdown's text now: only for the chart's own newest candle while it is live (a weekly or monthly candle ends
      with its last session, which the feed's daily bar does not tell) */
  function countdown() {
    if (gone()) return;
    const j = join().joined, b = j[j.length - 1];
    const on = tf === live.tf && !!b && b.st === 'live' && keyOf(b) === ctx.dates[ctx.N - 1];
    const s = on ? closesIn(b.e, liveFeed.state.delay[SYMBOL] ?? null, Date.now()) : null, text = s == null ? '' : countdownText(s);
    if (text === closeText) return;
    closeText = text;
    for (const l of closeLabels) { l.text = text; l.req?.() }
  }
  const everySecond = () => { closeTimer = null; if (gone()) return; const t0 = performance.now(); countdown();
    probe.close.ticks++; probe.close.maxMs = Math.max(probe.close.maxMs, performance.now() - t0);
    if (seen()) closeTimer = setTimeout(everySecond, 1000 - Date.now() % 1000 + 5) };   // ERRORS M1171: each second draws the axis again; it rests while nobody sees it
  onDispose(onSeen(on => { if (on && !closeTimer) everySecond() }));
  // the labels go with the chart (life.ts removes it); detaching them here would ask the removed chart for one more paint
  onDispose(() => { if (closeTimer) clearTimeout(closeTimer); closeTimer = null; for (const l of closeLabels) l.req = null });

  /* ---- the feed ---- */
  const offBars = liveFeed.onBars(bars => {
    if (gone()) return;
    const mine = bars.filter(b => b.tf === live.tf);
    const chart = mine.filter(b => b.t === SYMBOL);
    if (chart.length) {
      const from = draw(chart);
      if (Number.isFinite(from)) { pend.from = Math.min(pend.from, from); if (SYMBOL === live.bench) pend.ihsg = true; follow() }
    }
    for (const b of mine) if (b.t !== SYMBOL) {
      if (b.t === live.bench) pend.ihsg = true;
      pend.assets.add(b.t);
      follow();
    }
    paintBadge(); countdown();
  });
  const offState = liveFeed.onState(() => { paintBadge(); countdown() });
  onDispose(() => { offBars(); offState(); own?.remove() });

  /* a candle that this build added grows from its open (C17): drawn flat before the chart's first paint */
  const id = `${SYMBOL}|${tf}`, newestKey = ctx.dates[ctx.N - 1] || '', grows = !!newestSeen && newestSeen.id === id && newestKey > newestSeen.key
    && newestKey > live.storedLast && !still() && !(ctx.displayMode === 'return' && ctx.N === 1);
  newestSeen = { id, key:newestKey };
  if (grows) { const i = ctx.N - 1, flat = flatAt(ohlc[i].open); paint(i, flat); setOut(i, flat) }

  /* bars that came between the page's read of the stream and this build (the page waited for its data) */
  const missed = liveFeed.store.bars(live.tf, SYMBOL);
  if (missed.length) { const from = draw(missed); if (Number.isFinite(from)) { pend.from = from; follow() } }
  for (const t of liveFeed.tickers()) if (t !== SYMBOL && liveFeed.store.bars(live.tf, t).length) { pend.assets.add(t); if (t === live.bench) pend.ihsg = true; follow() }
  paintBadge();
  everySecond();
}
