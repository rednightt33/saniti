/* EXEC-REFINE-23DEC D27 (UD609 A; ERRORS M1094): the chart opens as it was left. data/viewKeep.ts holds the rule; this file reads
   the view when the chart is built (every build: a page opened, a tab opened again, a ticker, a timeframe, a live rebuild) and
   writes it once the chart rests, or at once when the page or the build ends.

   A view is the candles' width and the distance of the right edge from the last candle: a change of the chart's width (a panel
   opened, a window resized) leaves both as they are, so it never counts as a zoom and a ticker never zoomed stays on the default
   view. What moved the view does not matter (a drag, the wheel, a box, another chart of the grid, an alert's line shown): the
   chart opens as it was left. */
import { store, type Ctx } from './context';
import { onReset } from '../../../shared/edge-session';
import { drawingScope } from '../data/drawingsApi';
import { axisOf, keptOf, readViews, spanOf, viewKey, withView, type Span } from '../data/viewKeep';
import { CELL } from './grid/cell';
import { learnScope } from './layoutScope';
import { onDispose, onEnding } from './life';

/** the kept views (the account's, shared/edge-session.ts STORAGE); one text for every chart of the page (context.ts SHARED_KEYS) */
const VIEW_KEY = 'ml.view';
/** the view is written once it has rested this long */
const REST_MS = 600;
interface Look { width: number; edge: number; axis: string; plot: number }

export interface KeptView {
  /** the dates the chart opens on: as it was left, else the default */
  start(): Span;
  /** the price axis as it was left, once the parts of the chart are built (they give the axis to the auto-fit) */
  axis(): void;
  /** the opening view is on the chart (`look`: as it was drawn; read now without it): from here a move is kept */
  opened(look?: { spacing: number; end: number } | null): void;
}
export function keptView(ctx: Ctx, chart: any, home: () => Span): KeptView {
  const { dates } = ctx, ts = chart.timeScale(), live = ctx.M.mode === 'live';
  learnScope(ctx);
  const key = () => viewKey(drawingScope.layout(), CELL, ctx.SYMBOL, ctx.M.tf || 'D');
  /* a bond's axis is in yield or in price, a stock's in price or in return */
  const unit = () => `${ctx.displayMode === 'return' ? 'r' : ''}${ctx.M.fixedIncome?.metric ?? ''}`;
  const kept = live ? readViews(store.get(VIEW_KEY))[key()] : null, held = spanOf(kept, dates);
  const scale = chart.priceScale('left');
  const byHand = (): Span | null => { if (scale.options().autoScale !== false) return null; try { const v = scale.getVisibleRange(); return v ? { from:v.from, to:v.to } : null } catch { return null } };
  const look = (): Look => { const a = byHand(); return { width:ts.options().barSpacing, edge:ts.scrollPosition(), axis:a ? `${a.from.toPrecision(7)} ${a.to.toPrecision(7)}` : '', plot:ts.width() } };
  const same = (a: Look, b: Look) => Math.abs(a.width - b.width) < 1e-6 && Math.abs(a.edge - b.edge) < 1e-4 && a.axis === b.axis;

  let last: Look | null = null, plain = !held, timer = 0, due = 0;    // plain: the chart is on its default view
  const write = () => {
    const r = ts.getVisibleLogicalRange(); if (!r) return;
    const text = store.get(VIEW_KEY), next = withView(text, key(), plain ? null : keptOf(r, dates, byHand(), unit()));
    if (next !== (text ?? '{}')) store.set(VIEW_KEY, next);
  };
  const check = () => {
    if (!last) return;
    const now = look();
    if (same(now, last)) {
      // the chart alone grew or shrank (a panel opened): the kept view holds as many candles as show now, so that it opens at the
      // candles' present width (ERRORS M1108: 52 candles shown, 68 after a reload, each narrower)
      if (!plain && Math.abs(now.plot - last.plot) > 1) { last = now; write() }
      return;
    }
    const r = ts.getVisibleLogicalRange(); if (!r) return;
    last = now; const h = home(); plain = !now.axis && Math.abs(r.from - h.from) < .05 && Math.abs(r.to - h.to) < .05;
    write();
  };
  /* at rest: every event of a gesture only moves the time on, so a frame of a drag costs one comparison */
  const rest = () => { const wait = due - performance.now(); if (wait > 1 || ctx.nav?.moving()) { timer = window.setTimeout(rest, Math.max(60, wait)); return } timer = 0; check() };
  const moved = () => { due = performance.now() + REST_MS; if (!timer) timer = window.setTimeout(rest, REST_MS) };
  if (live) {
    ts.subscribeVisibleLogicalRangeChange(moved);
    /* the library says nothing when a price axis changes: it does at the end of a gesture or a key */
    for (const t of ['pointerup', 'wheel', 'dblclick', 'keyup']) document.addEventListener(t, moved, { capture:true, passive:true });
    const now = () => { try { check() } catch { /* the chart is gone */ } };
    window.addEventListener('pagehide', now); document.addEventListener('visibilitychange', () => { if (document.hidden) now() });
    onEnding(now); onDispose(() => clearTimeout(timer));
    // another account in this browser: the views of the one before are gone, and this page writes none of its own back as it leaves (M473)
    onDispose(onReset(() => { last = null; clearTimeout(timer); timer = 0 }));
    /* Save layout or Make a copy: the chart stays as it is, so the new layout has its view too */
    onDispose(drawingScope.onChange(() => { if (last && !plain) write() }));
  }
  return {
    start:() => spanOf(kept, dates) ?? home(),
    axis:() => {
      // on Return the axis is in %, so the candles it must meet are read in % too (ERRORS M1108: it never came back)
      const base = ctx.closes[0], pc = (v: number) => (v / base - 1) * 100;
      const bars = ctx.displayMode === 'return' ? ctx.ohlc.map(b => ({ low:pc(b.low), high:pc(b.high) })) : ctx.ohlc;
      const a = axisOf(kept, held ?? home(), bars, unit()); if (a) scale.setVisibleRange(a) },
    opened:at => { last = look(); if (at) { last.width = at.spacing; last.edge = at.end } check() },
  };
}
