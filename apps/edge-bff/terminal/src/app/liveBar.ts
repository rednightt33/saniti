/* EXEC-IDX-REDIS-PILOT tahap 1, 1.5 (the user 2026-12-10: "Setuju, D-1 A, D-2 sesuai saran, lanjut tahap 1"): the chart
   follows the live prices (data/liveFeed.ts, edge-bff's stream of the Redis the idx-redis-worker writes from TradingView,
   10 minutes behind the exchange) while it is open.

   - A candle the chart has: a live change is written in place (data/liveCandles.ts planCandles): its candle, its line
     point (Price or Return) and its volume bar, with lightweight-charts' update() (historical for an earlier candle),
     and the legend when it shows that candle. No rebuild, no download.
   - A candle the chart does not have (a new bar of an intraday timeframe, a new session): the page is built again in place
     on the files it read (main.ts liveRebuild, data/live.ts `reuse`), with the view kept. It waits while the user is in the
     middle of something a build would lose: a press, a dialog or menu, a field with the focus, an armed drawing tool
     (ctx.busyHooks), any input in the last QUIET_MS.
   - D-2: the price indicators, Statistics (IHSG of Relative performance with it) and the added assets follow at most once
     per FOLLOW_MS, in idle time. The Flow Timeline, Broker activity, the Bandar detector, the Flow indicators and Events
     stay on the published broker data.
   - Storage wins: a live bar of the newest stored candle or an older one is never drawn (planCandles).
   - Solution B (ERRORS M652): the live bars are drawn only while they join the stored candles (data/liveFeed.ts
     joinPart); a bar after a hole in the feed is not drawn or built and the badge says "Live off · ..." (nothing joins)
     or "Live stopped at ..." (UD208 a: the bars before the hole stay).
   - The badge: "Live · 10 min delay · updated HH:MM:SS WIB" (paused: "Live data paused · last update ..."), top right of
     the chart (an intraday chart's note keeps its first part, "15M history from ...", before it). */
import type { Ctx } from './context';
import { lifeId, onDispose } from './life';
import { joinPart, liveFeed, liveKey, type LiveBar } from '../data/liveFeed';
import { badgeText, planCandles, volumePoint, type CandleChange } from '../data/liveCandles';
import type { Timeframe } from '../data/timeframe';

export const FOLLOW_MS = 3000;            // the indicators, Statistics and the added assets: at most once per FOLLOW_MS
export const QUIET_MS = 1500;             // a build for a new candle waits until the page has had no input for this long
export const REBUILD_GAP_MS = 15_000;     // at most one build for new candles per REBUILD_GAP_MS (never a loop of builds)
const BUSY_RETRY_MS = 1000;
let lastRebuild = 0;                      // the page's clock at the last build for new candles (kept across the builds)
/** what a build in place would close or drop now: a dialog, a menu, a list, the ticker search */
const OPEN_LAYER = '.idlg-back:not([hidden]), .gp-backdrop, .cs-pop:not([hidden]), [role="dialog"]:not([hidden]):not(.fw), [role="menu"]:not([hidden]), [role="listbox"]:not([hidden])';

/** `rebuild` builds the page again with the live candles (main.ts liveRebuild): false when it could not (the page stays) */
export function initLive(ctx: Ctx, rebuild: () => Promise<boolean>) {
  const live = ctx.M.live;
  if (!live || ctx.M.mode !== 'live') return;
  const life = lifeId(), gone = () => life !== lifeId();
  const { SYMBOL, ohlc, volume, lineData, closes, idxByTime } = ctx;
  const tf = (ctx.M.tf || 'D') as Timeframe;
  const frame = { keys:ctx.dates, at:idxByTime, tf, storedLast:live.storedLast, offset:live.offset, ...(live.daily ? { daily:live.daily } : {}) };

  /* ---- a candle in place ---- */
  const same = (i: number, k: CandleChange) => { const b = ohlc[i], v = volume[i];
    return b.open === k.o && b.high === k.h && b.low === k.l && b.close === k.c && v.value === (k.v ?? 0) && !!v.none === (k.v == null) };
  function setCandle(k: CandleChange): boolean {
    const i = k.i, b = ohlc[i];
    if (!b || same(i, k)) return false;
    b.open = k.o; b.high = k.h; b.low = k.l; b.close = k.c;
    closes[i] = k.c; lineData[i].value = k.c;
    const vp = volumePoint({ d:b.time, o:k.o, c:k.c, v:k.v }), vol = volume[i];
    vol.value = vp.value; vol.color = vp.color;
    if (vp.none) vol.none = true; else delete vol.none;
    const old = i < ctx.N - 1;
    ctx.candle.update({ time:b.time, open:k.o, high:k.h, low:k.l, close:k.c }, old);
    ctx.volumeSeries.update({ time:b.time, value:vol.value, color:vol.color }, old);
    if (ctx.displayMode !== 'return') ctx.mainLine.update({ time:b.time, value:k.c }, old);
    else if (i === 0) ctx.updateMainDisplay();                              // the Return line's base changed: the whole line
    else { const base = lineData[0].value || 1; ctx.mainLine.update({ time:b.time, value:+((k.c / base - 1) * 100).toFixed(2) }, old) }
    return true;
  }
  /* the live check (verification/terminal_api/terminal_look/live_check.mjs) reads the newest candles, the view and the
     cost of each change in place from here; nothing on the page reads it */
  const probe = (window as any).__terminalLive = { draws:0, ms:0, n:() => ctx.N, range:() => ctx.chart.timeScale().getVisibleLogicalRange(),
    candles:(k = 3) => ohlc.slice(-k).map((b, j) => ({ ...b, v:volume[ohlc.length - Math.min(k, ohlc.length) + j].value })) };
  /** the candles of these bars of the chart's ticker, drawn; the first candle drawn again (Infinity: none) */
  const keyOf = (b: LiveBar) => liveKey(b, live.offset);
  /** solution B: the ticker's live bars that join the stored candles now and why the rest do not (the whole chain) */
  const join = () => joinPart(live.storedLast, liveFeed.store.bars(live.tf, SYMBOL), keyOf);
  function draw(bars: LiveBar[]): number {
    const t0 = performance.now(), j = join();
    if (j.refusal) {                                                       // only the bars up to the hole (UD208 a)
      const ok = new Set(j.joined.map(b => b.b));
      bars = bars.filter(b => keyOf(b) <= live.storedLast || ok.has(b.b));
      if (!bars.length) return Infinity;                                   // the chart stays as it is, no build
    }
    const plan = planCandles(bars, frame);
    let from = Infinity;
    for (const k of plan.changes) if (setCandle(k)) from = Math.min(from, k.i);
    if (Number.isFinite(from) && ctx.lastTipIdx >= from) ctx.repaintTip?.();
    if (plan.rebuild) askRebuild();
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
    || document.visibilityState === 'hidden' || (ctx.busyHooks || []).some(fn => { try { return fn() } catch { return false } });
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
  const baseText = note?.el.textContent || '';
  function paintBadge() {
    if (gone()) return;
    const j = join(), lastJoined = j.joined[j.joined.length - 1];
    const text = badgeText(liveFeed.state, SYMBOL, j.refusal, live.storedLast, lastJoined ? keyOf(lastJoined) : '');
    if (note) {                                                            // an intraday chart: its note's head, then the badge
      const t = text ? `${note.head} · ${text}` : baseText;
      if (note.el.textContent !== t) note.el.textContent = t;
      note.el.classList.toggle('live-note', !!text);
      return;
    }
    if (!text) { own?.remove(); own = null; return }
    if (!own) { own = document.createElement('div'); own.className = 'tf-note live-note'; host?.appendChild(own) }
    if (own.textContent !== text) own.textContent = text;
  }

  /* ---- the feed ---- */
  const offBars = liveFeed.onBars(bars => {
    if (gone()) return;
    const mine = bars.filter(b => b.tf === live.tf);
    const chart = mine.filter(b => b.t === SYMBOL);
    if (chart.length) {
      const from = draw(chart);
      if (Number.isFinite(from)) { pend.from = Math.min(pend.from, from); if (SYMBOL === 'IHSG') pend.ihsg = true; follow() }
    }
    for (const b of mine) if (b.t !== SYMBOL) {
      if (b.t === 'IHSG') pend.ihsg = true;
      pend.assets.add(b.t);
      follow();
    }
    paintBadge();
  });
  const offState = liveFeed.onState(() => paintBadge());
  onDispose(() => { offBars(); offState(); own?.remove() });

  /* bars that came between the page's read of the stream and this build (the page waited for its data) */
  const missed = liveFeed.store.bars(live.tf, SYMBOL);
  if (missed.length) { const from = draw(missed); if (Number.isFinite(from)) { pend.from = from; follow() } }
  for (const t of liveFeed.tickers()) if (t !== SYMBOL && liveFeed.store.bars(live.tf, t).length) { pend.assets.add(t); if (t === 'IHSG') pend.ihsg = true; follow() }
  paintBadge();
}
