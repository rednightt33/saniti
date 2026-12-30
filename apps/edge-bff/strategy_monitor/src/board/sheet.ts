/* EXEC-INDICATOR-BOARD stage 3: what the table, the lists and the chart read of a ticker: the figure of a column on every candle, where it is extreme, and when it last was. Computed when it is
   asked for and kept until the coin has something new. */
import { type Series, seen, seriesOf, signalWord, standOf, timesOut } from '../../../terminal/src/app/lab/board/cell.ts';
import { type Coin, type Timed, TIMEFRAMES } from '../../../terminal/src/app/lab/board/coin.ts';
import { figureText } from '../../../terminal/src/app/lab/board/words.ts';
import { type Also, alsoColumn, type Column, figureOf, formOf, needsContract, placeOf, ruleOf, signal, spanOf, yesNo } from './model.ts';
import type { About, Cell, Detail, Drawn, Extreme, Far, Found, HourRow } from './protocol.ts';

const HOUR = 3600, STEP = 300;
/** at how many times its limit a figure has the strongest colour (the user 2026-12-30: "magnet[ude]nya juga harus represent seberapa jauh dia keluarnya"), in how many steps from 1 */
const FULL = 3, STEPS = 5;
export const timesText = (t: number): string => `${t >= 9.95 ? Math.round(t) : t.toFixed(1)}×`;
/** the size of a one-sided figure, whichever way the Terminal draws its bar: longs liquidated stand below zero there, and the largest of them came last in the order (the audit of 2026-12-30, A2) */
const sized = (c: Column, v: number | null | undefined): number | null => v === null || v === undefined ? null : figureOf(c).one ? Math.abs(v) : v;

export class Sheet {
  private kept = new Map<string, { version: number; s: Series; turn: number }>();
  private others = new WeakMap<Also, Column>();
  /** whether a condition held at a moment that is past: it is judged once, as it stood then */
  private stood = new Map<string, { of: string; is: boolean; turn: number }>();
  private turn = 0;
  constructor(readonly coins: ReadonlyMap<string, Coin>, private codeOf: (ticker: string) => string) {}
  /** a picture is drawn: what the last two of them did not use is let go. A setting tried and changed again left its figures of every candle behind (M-2) */
  begin(): void { this.turn++; for (const m of [this.kept, this.stood] as Map<string, { turn: number }>[]) for (const [id, q] of m) if (q.turn < this.turn - 2) m.delete(id) }
  bars(ticker: string, tf: string): Timed | null { return this.coins.get(ticker)?.at(tf) ?? null }
  /** a column is not shown for a ticker it was not chosen for, nor a contract's figure for a coin without one. A coin whose files are not here yet may have one */
  shown(c: Column, ticker: string): boolean { const x = this.coins.get(ticker); return (!c.only || c.only.includes(ticker)) && !(needsContract(c) && x && x.from > 0 && !x.contract) }
  /** the figure with a ticker's own settings (`c`: ruleOf); null: nothing to compute it from yet */
  series(c: Column, ticker: string): Series | null {
    const coin = this.coins.get(ticker), b = coin?.at(c.tf); if (!b || needsContract(c) && !b.D) return null;
    const id = `${ticker}|${c.tf}|${c.key}|${c.k}|${JSON.stringify(c.p)}`, had = this.kept.get(id); if (had?.version === coin!.version) { had.turn = this.turn; return had.s }
    const s = seriesOf(c.key, c.p, figureOf(c).k, b); this.kept.set(id, { version: coin!.version, s, turn: this.turn }); return s;
  }
  private other(w: Also): Column { let c = this.others.get(w); if (!c) this.others.set(w, c = alsoColumn(w)); return c }
  /** whether another indicator was extreme on the side asked when candle `i` of `tf` closed (the running one: now), on its own candles. One of those that was still open at that moment is
      taken as it stood then, never with what came after: a figure of an hour, read on its first 5 minutes, knew the other 55 (the audit of 2026-12-30, A4) */
  also(w: Also, ticker: string, tf: string, i: number): boolean {
    const c = this.other(w), s = this.series(c, ticker), coin = this.coins.get(ticker), t = coin?.at(tf)?.t, b = coin?.at(w.tf); if (!s || !b || !coin || t?.[i] === undefined) return false;
    const end = t[i] + TIMEFRAMES[tf], j = placeOf(b.t, end - 1), is = (q: Series, k: number) => k >= 0 && (w.side === 'low' ? q.side[k] < 0 : q.side[k] > 0);
    if (j < 0 || i === t.length - 1 || b.t[j] + TIMEFRAMES[w.tf] <= end) return is(s, j);
    /* what came late of the last quarter of an hour may still change it; of an older moment only new files do */
    const id = `${ticker}|${w.tf}|${w.key}|${w.k}|${w.n}|${w.side}|${end}`, of = coin.priced() - end < STEP * 3 ? `v${coin.version}` : `f${coin.filed}`, had = this.stood.get(id); if (had?.of === of) { had.turn = this.turn; return had.is }
    const then = coin.stood(w.tf, end), q = then && seriesOf(c.key, c.p, figureOf(c).k, then), yes = q ? is(q, q.v.length - 1) : is(s, j - 1); this.stood.set(id, { of, is: yes, turn: this.turn }); return yes;
  }
  /** whether the column's rule holds on candle `i`, and on which side */
  hit(c: Column, ticker: string, s: Series, i: number): 0 | 1 | -1 { const x = s.side[i]; return !x || c.side === 'high' && x < 0 || c.side === 'low' && x > 0 || !c.also.every(w => this.also(w, ticker, c.tf, i)) ? 0 : x > 0 ? 1 : -1 }
  /** when the column was last extreme, as far back as it still counts */
  extreme(column: Column, ticker: string): Extreme {
    const c = ruleOf(column, ticker), s = this.shown(c, ticker) ? this.series(c, ticker) : null; if (!s) return null; if (!c.also.length) return seen(s, c.side, c.keep);
    for (let ago = 0; ago <= c.keep && ago < s.v.length; ago++) { const x = this.hit(c, ticker, s, s.v.length - 1 - ago); if (x) return { ago, side: x } } return null;
  }
  /** of the candles that still count, the one the figure was farthest out on; the newest where that cannot be said */
  far(c: Column, ticker: string, s: Series): (NonNullable<Far> & { times: number | null }) | null {
    const last = s.v.length - 1, one = !!figureOf(c).one; let best: (NonNullable<Far> & { times: number | null }) | null = null;
    for (let ago = 0; ago <= c.keep && ago <= last; ago++) { const side = this.hit(c, ticker, s, last - ago); if (!side) continue; const times = signal(c) ? null : timesOut(s, last - ago, one); if (!best || (times ?? 0) > (best.times ?? 0)) best = { ago, side, times, deep: times === null ? null : Math.round(STEPS * Math.min(1, Math.max(0, (times - 1) / (FULL - 1)))) } }
    return best;
  }
  /** a figure `ago` candles back in the column's form, and the number it is in order by. A figure with no limit to hold it against yet (too few candles) says itself, and stands last in the order: it is of another kind */
  as(c: Column, ticker: string, s: Series, ago: number): { text: string; n: number | null } {
    const i = s.v.length - 1 - ago, form = formOf(c), v = s.v[i], own = { text: this.text(c, ticker, s, ago), n: sized(c, v) }; if (form === 'value' || v === null || v === undefined) return own;
    if (form === 'ratio') { const t = timesOut(s, i, !!figureOf(c).one); return t === null ? { text: own.text, n: null } : { text: timesText(t), n: t } }
    const at = standOf(s.v, i, spanOf(c), figureOf(c).one ? Math.abs : undefined), none = { text: '–', n: null }; if (!at) return none;
    if (form === 'pct') { const p = 100 * at.above; return { text: `P${p >= 99.95 ? 100 : p > 99 ? p.toFixed(1) : Math.round(p)}`, n: p } }
    if (at.sd === null) return none; const z = +at.sd.toFixed(1) || 0; return { text: `${z > 0 ? '+' : z < 0 ? '−' : ''}${Math.abs(z).toFixed(1)} SD`, n: at.sd };
  }
  /** the words of a cell `ago` candles back; a signal says Y while it counts, `found` */
  text(c: Column, ticker: string, s: Series, ago = 0, found: Extreme = null): string { return signal(c) ? signalWord(c.key, s, found, ago) : figureText(c.key, this.codeOf(ticker), c.tf, c.p, figureOf(c).k, s.v[s.v.length - 1 - ago]) }
  /** the parts of its last 300 candles a figure (`ago` candles back) is above and below, 0 to 1: a sum of nothing is neither beside the many candles of nothing */
  place(column: Column, ticker: string, ago = 0): { above: number; below: number } | null {
    const c = ruleOf(column, ticker), s = this.series(c, ticker), n = (s?.v.length ?? 0) - ago, v = sized(c, s?.v[n - 1]); if (v === null) return null; let lo = 0, hi = 0, m = 0;
    for (let i = n - 2; i >= Math.max(0, n - 301); i--) { const x = sized(c, s!.v[i]); if (x === null) continue; m++; if (x < v) lo++; else if (x > v) hi++ } return m ? { above: lo / m, below: hi / m } : null;
  }
  /** what a column is sorted by: the figure its cells write, in the column's form also where a ticker has another, so that all are of one kind; of Y and N the newest first */
  value(column: Column, ticker: string, ago = 0): number | null {
    const c = ruleOf(column, ticker), s = this.shown(c, ticker) ? this.series(c, ticker) : null; if (!s) return null; if (!yesNo(c)) return this.as({ ...c, as: formOf(column) }, ticker, s, ago).n; const x = this.extreme(column, ticker); return x ? 1e3 - x.ago + (x.side > 0 ? .5 : 0) : 0;
  }
  /** the price now, and what it moved in 24 hours in %: from the shortest candles there are */
  price(ticker: string): { now: number; change: number | null } | null {
    for (const tf of Object.keys(TIMEFRAMES)) { const b = this.bars(ticker, tf); if (!b?.C.length) continue; const n = b.C.length - 1, i = placeOf(b.t, b.t[n] - 86400); return { now: b.C[n], change: i >= 0 && b.C[i] ? 100 * (b.C[n] / b.C[i] - 1) : null } } return null;
  }
  /** a cell of the table. `state`: of the coin's files, while there is nothing to compute it from; `now`: it writes the running figure, whatever was farther out */
  cell(column: Column, ticker: string, state: () => 'loading' | 'ready' | 'failed', now = false): Cell {
    const c = ruleOf(column, ticker), none = { text: '', last: '', x: null, far: null, v: null, r: null, old: false }; if (!this.shown(c, ticker)) return { s: 'no', ...none };
    const s = this.series(c, ticker); if (!s) { const is = state(); return { s: is === 'failed' ? 'lost' : is === 'loading' ? 'wait' : 'ok', ...none, text: '–', last: '–' } }
    /* before the live figures are here the newest is that of the end of the files: it is shown, as such, and says nothing of now */
    const old = !this.coins.get(ticker)!.current(needsContract(c)), x = old ? null : this.extreme(column, ticker), f = x && this.far(c, ticker, s), ago = now || signal(c) ? 0 : f?.ago ?? 0, at = this.place(column, ticker, ago);
    return { s: 'ok', text: signal(c) ? old ? '–' : this.text(c, ticker, s, 0, x) : this.as(c, ticker, s, ago).text, last: signal(c) ? '' : this.as(c, ticker, s, 1).text, x, far: f && { ago: f.ago, side: f.side, deep: f.deep }, v: this.value(column, ticker, ago), r: at && Math.abs(at.above - at.below), old };
  }
  about(ticker: string, now: number): About {
    const c = this.coins.get(ticker), p = this.price(ticker); return { name: c?.name ?? '', decimals: c?.decimals ?? null, contract: c?.from ? c.contract : null, price: p?.now ?? null, change: p?.change ?? null, live: !!c?.current(c.contract), at: c?.last() ?? 0, rows: c?.contract ? c.newest() : 0, hole: !!c?.hole(now) };
  }
  /** the candles a column became extreme on since `from`, the newest first, and what the price has done since */
  events(column: Column, ticker: string, from: number): Found[] {
    const c = ruleOf(column, ticker), s = this.shown(c, ticker) ? this.series(c, ticker) : null, b = this.bars(ticker, c.tf); if (!s || !b) return []; const old = !this.coins.get(ticker)!.current(needsContract(c)), n = s.v.length, out: Found[] = [], now = this.price(ticker)?.now ?? b.C[n - 1];
    let i = Math.max(0, placeOf(b.t, from - 1)), was = this.hit(c, ticker, s, i);
    for (i++; i < n; i++) { const x = this.hit(c, ticker, s, i), ago = n - 1 - i; if (x && x !== was) out.push({ ticker, u: c.u, ago, side: x, at: b.t[i], since: ago || old ? 100 * (now / b.C[i] - 1) : null, text: this.text(c, ticker, s, ago, { ago: 0, side: x }) }); was = x } return out.reverse();
  }
  /** the 24 hours from `from` on: where the column was extreme. A candle longer than an hour stands in each of its hours up to `now` */
  hours(column: Column, ticker: string, from: number, now: number, state: () => 'loading' | 'ready' | 'failed'): HourRow | null {
    const c = ruleOf(column, ticker); if (!this.shown(c, ticker)) return null; const s = this.series(c, ticker), b = this.bars(ticker, c.tf), side = Array(24).fill(0) as HourRow['side'], n = Array(24).fill(0) as number[], step = TIMEFRAMES[c.tf]; if (!s || !b) return { ticker, side, n, state: state() };
    for (let i = s.v.length - 1; i >= 0 && b.t[i] + step > from; i--) { const x = this.hit(c, ticker, s, i); if (x) for (let at = b.t[i]; at < b.t[i] + step && at <= now; at += HOUR) { const k = Math.floor((at - from) / HOUR); if (k >= 0 && k < 24) { side[k] ||= x; n[k]++ } } } return { ticker, side, n, state: 'ready' };
  }
  detail(column: Column, ticker: string): Detail | null {
    const c = ruleOf(column, ticker), s = this.shown(c, ticker) ? this.series(c, ticker) : null; if (!s) return null; const old = !this.coins.get(ticker)!.current(needsContract(c)), x = old ? null : this.extreme(column, ticker), i = s.v.length - 1 - (x?.ago ?? 0), own = s.side[i], f = x && !signal(c) ? this.far(c, ticker, s) : null;
    return { old, far: f && { ago: f.ago, text: this.text(c, ticker, s, f.ago), times: f.times === null ? '' : timesText(f.times) }, now: this.text(c, ticker, s, 0, x), last: signal(c) ? '' : this.text(c, ticker, s, 1), place: signal(c) ? null : this.place(column, ticker), x, met: [!!own && (c.side === 'both' || own > 0 === (c.side === 'high')), ...c.also.map(w => this.also(w, ticker, c.tf, i))] };
  }
  /** what the chart draws: the ticker's candles of `tf`, the column on them and the conditions beside it on their own */
  drawn(column: Column, ticker: string, tf: string): Drawn | null {
    const rule = ruleOf(column, ticker), c = { ...rule, tf }, b = this.bars(ticker, tf); if (!b || !this.shown(c, ticker)) return null; const s = this.series(c, ticker);
    return { ticker, u: c.u, tf, decimals: this.coins.get(ticker)?.decimals ?? null, t: b.t, O: b.O, H: b.H, L: b.L, C: b.C, lit: Int8Array.from(b.t, (_, i) => s && tf === rule.tf ? this.hit(c, ticker, s, i) : 0),
      parts: [{ c, s, t: null }, ...c.also.map(w => { const o = this.other(w); return { c: o, s: this.series(o, ticker), t: this.bars(ticker, o.tf)?.t ?? null } })] };
  }
}
