/* What the tab's chart draws for a decision or a trade of an AI (the user 2026-12-28: "chart berubah jadi PUMP dengan detail SL, TP, ENTRY PRICE, kalau wait maka hanya display chartnya saja"): the candles of the Strategy
   Monitor's own chart (chart.ts) with the entry, the stop and the target, or the candles alone. */
import type { AiDecision, AiOne, AiTrade } from './ai-types.ts';
import { INK, STEP, type Level, type View } from './chart.ts';
import type { BarsAnswer, Forming, Nn, Side } from './types.ts';
import { grid } from './view.ts';

/** opened: no trade came of it ('no'), or its candle is not there yet ('soon') */
export interface Shown { id: string; ticker: string; at: number; trade: { side: Side; /** null: not known before its candle opens */ entry: Nn; /** the price it was decided at, where it was never entered */ then?: true; /** an order: the entry is the price it waits for */ waits?: true; stop: number; target: Nn; from: number; out: { t: number; price: number; words: string; won: boolean } | null; opened: 'yes' | 'soon' | 'waits' | 'no' } | null }
const WHY = { stop: 'Stop loss', target: 'Take profit', ai: 'Closed by the AI', gap: 'Opened past the stop', time: 'Its time was over' }, SOON_S = 600;
/** an order that waits for its price: no position yet */
export const waits = (x: AiTrade) => x.status === 'entering' && (x.enter_at ?? null) !== null;
export function shownTrade(x: AiTrade): Shown {
  // the stop of a closed trade is the one that held when it ended, moved or not
  const closed = x.status === 'closed';
  return { id: 'trade' + x.trade_id, ticker: x.ticker, at: x.created_at, trade: { side: x.side, entry: waits(x) ? x.enter_at : x.entry, ...(waits(x) ? { waits: true as const } : {}), stop: x.stop, target: x.target, from: x.entry_at ?? next(x.created_at), out: closed ? { t: x.ended_at!, price: x.exit!, words: WHY[x.ended_by!], won: (x.result_usd ?? 0) > 0 } : null, opened: waits(x) ? 'waits' : x.status === 'entering' ? 'soon' : 'yes' } };
}
const next = (t: number) => (Math.floor(t / STEP) + 1) * STEP;
/** null: a decision about no coin in particular */
export function shownDecision(d: AiDecision, who: AiOne, now: number): Shown | null {
  const all = [...who.open, ...who.closed], id = 'decision' + d.decision_id; if (!d.coin) return null; const plain: Shown = { id, ticker: d.coin, at: d.at, trade: null };
  if (d.action === 'open') { const x = all.find(q => q.decision_id === d.decision_id); if (x) { const s = shownTrade(x); return { ...s, id, at: d.at, trade: waits(x) ? s.trade : { ...s.trade!, entry: x.entry ?? d.price, ...(x.entry === null ? { then: true as const } : {}) } } } return { ...plain, trade: { side: d.side!, entry: d.price!, then: true, stop: d.stop!, target: d.target, from: next(d.at), out: null, opened: d.trade === 'open' || d.trade === 'closed' ? 'yes' : d.done !== false && d.trade !== 'not_entered' && now - d.at < SOON_S ? 'soon' : 'no' } } }
  // closing or moving a stop: the trade it was done to
  const x = d.action === 'wait' || d.action === 'handoff' ? undefined : all.find(q => q.ticker === d.coin && q.created_at <= d.at && (q.ended_at === null || q.ended_at >= d.at)); return x ? { ...shownTrade(x), id, at: d.at } : plain;
}
/** the candles with one newer than theirs at the end: the one that runs, or that closed a moment ago */
export function add(a: BarsAnswer, f: Forming): BarsAnswer {
  const gap = (f.t - a.t0) / a.step - a.n - a.skip.reduce((n, q) => n + q[1], 0); return gap < 0 ? a : { ...a, n: a.n + 1, skip: gap ? [...a.skip, [a.n, gap]] : a.skip, o: [...a.o, f.o], h: [...a.h, f.h], l: [...a.l, f.l], c: [...a.c, f.c] };
}
/** a longer candle needs more of them in view: the periods begin wider */
const WIDER: Record<number, number> = { 1: 1, 3: 2.4, 12: 7 };
/** null: its candles are not held any more */
export function aiView(s: Shown, a: BarsAnswer, tf: number): View | null {
  const g = grid(a, null), n = g.bars.t.length - 1, ix = (t: number) => (t - a.t0) / STEP, k = WIDER[tf] ?? 1, t = s.trade; if (n < 1 || ix(t ? t.from : s.at) < 0) return null;
  const base: View = { id: `${s.id}|${tf}`, label: `${s.ticker.split(':').pop()}, ${tf * 5}-minute candles`, bars: g.bars, now: n, dec: a.decimals, home: [Math.max(0, n - 150 * k), n + 6 * k], from: null, to: null, lines: [], seg: [], marks: [], panes: [], levels: [], zone: null }; if (!t) return base;
  const e = ix(t.from), out = t.out ? Math.max(e, ix(t.out.t) - 1) : null, end = Math.min(n, out ?? n), at = (key: string, v: number, lab: string, c: string): Level => ({ k: key, v, lab, c, from: e });
  base.home = [Math.max(0, Math.min(e, n) - 70 * k), end + (out === null ? 8 : 40) * k]; if (out !== null) base.end = end;
  base.levels = [...(t.entry === null ? [] : [at('en', t.entry, t.then ? 'Price then' : t.waits ? 'Waits for' : 'Entry', INK)]), at('sl', t.stop, 'SL', 'var(--red-600, var(--red))'), ...(t.target === null ? [] : [at('tp', t.target, 'TP', 'var(--green-600, var(--green))')])];
  if (t.entry !== null && !t.waits) base.zone = { e, x: (out ?? n + 8 * k) + .5, p: t.entry, sl: t.stop, tp: t.target }; if (t.out) base.marks = [{ i: out!, n: '×', pane: -1, v: g.bars.h[Math.round(end)], text: t.out.words, c: t.out.won ? '--green' : '--red' }];
  return base;
}
