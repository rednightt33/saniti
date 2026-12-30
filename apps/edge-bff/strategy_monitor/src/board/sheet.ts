/* EXEC-INDICATOR-BOARD stage 3: what the table, the lists and the chart read of a ticker: the figure of a column on every candle, where it is extreme, and when it last was. Computed when it is
   asked for and kept until the coin has something new. */
import { type Series, seen, seriesOf, signalWord } from '../../../terminal/src/app/lab/board/cell.ts';
import { type Coin, type Timed, TIMEFRAMES } from '../../../terminal/src/app/lab/board/coin.ts';
import { figureText } from '../../../terminal/src/app/lab/board/words.ts';
import { type Also, alsoColumn, type Column, figureOf, needsContract, placeOf, ruleOf, signal, yesNo } from './model.ts';
import type { About, Cell, Detail, Drawn, Extreme, Found, HourRow } from './protocol.ts';

const HOUR = 3600;

export class Sheet {
  private kept = new Map<string, { version: number; s: Series }>();
  private others = new WeakMap<Also, Column>();
  constructor(readonly coins: ReadonlyMap<string, Coin>, private codeOf: (ticker: string) => string) {}
  bars(ticker: string, tf: string): Timed | null { return this.coins.get(ticker)?.at(tf) ?? null }
  /** a column is not shown for a ticker it was not chosen for, nor a contract's figure for a coin without one. A coin whose files are not here yet may have one */
  shown(c: Column, ticker: string): boolean { const x = this.coins.get(ticker); return (!c.only || c.only.includes(ticker)) && !(needsContract(c) && x && x.from > 0 && !x.contract) }
  /** the figure with a ticker's own settings (`c`: ruleOf); null: nothing to compute it from yet */
  series(c: Column, ticker: string): Series | null {
    const coin = this.coins.get(ticker), b = coin?.at(c.tf); if (!b || needsContract(c) && !b.D) return null;
    const id = `${ticker}|${c.tf}|${c.key}|${c.k}|${JSON.stringify(c.p)}`, had = this.kept.get(id); if (had?.version === coin!.version) return had.s;
    if (this.kept.size > 3000) this.kept.clear(); const s = seriesOf(c.key, c.p, figureOf(c).k, b); this.kept.set(id, { version: coin!.version, s }); return s;
  }
  private other(w: Also): Column { let c = this.others.get(w); if (!c) this.others.set(w, c = alsoColumn(w)); return c }
  /** whether another indicator was extreme on the side asked when candle `i` of `tf` stood: on its own candles, the one of that moment */
  also(w: Also, ticker: string, tf: string, i: number): boolean {
    const c = this.other(w), s = this.series(c, ticker), t = this.bars(ticker, tf)?.t[i], b = this.bars(ticker, w.tf); if (!s || !b || t === undefined) return false;
    const j = placeOf(b.t, t + TIMEFRAMES[tf] - 1); return j >= 0 && (w.side === 'low' ? s.side[j] < 0 : s.side[j] > 0);
  }
  /** whether the column's rule holds on candle `i`, and on which side */
  hit(c: Column, ticker: string, s: Series, i: number): 0 | 1 | -1 { const x = s.side[i]; return !x || c.side === 'high' && x < 0 || c.side === 'low' && x > 0 || !c.also.every(w => this.also(w, ticker, c.tf, i)) ? 0 : x > 0 ? 1 : -1 }
  /** when the column was last extreme, as far back as it still counts */
  extreme(column: Column, ticker: string): Extreme {
    const c = ruleOf(column, ticker), s = this.shown(c, ticker) ? this.series(c, ticker) : null; if (!s) return null; if (!c.also.length) return seen(s, c.side, c.keep);
    for (let ago = 0; ago <= c.keep && ago < s.v.length; ago++) { const x = this.hit(c, ticker, s, s.v.length - 1 - ago); if (x) return { ago, side: x } } return null;
  }
  /** the words of a cell `ago` candles back; a signal says Y while it counts, `found` */
  text(c: Column, ticker: string, s: Series, ago = 0, found: Extreme = null): string { return signal(c) ? signalWord(c.key, s, found, ago) : figureText(c.key, this.codeOf(ticker), c.tf, c.p, figureOf(c).k, s.v[s.v.length - 1 - ago]) }
  /** the parts of its last 300 candles a figure is above and below, 0 to 1: a sum of nothing is neither beside the many candles of nothing */
  place(column: Column, ticker: string): { above: number; below: number } | null {
    const s = this.series(ruleOf(column, ticker), ticker), n = s?.v.length ?? 0, v = s?.v[n - 1]; if (v === null || v === undefined) return null; let lo = 0, hi = 0, m = 0;
    for (let i = n - 2; i >= Math.max(0, n - 301); i--) { const x = s!.v[i]; if (x === null || x === undefined) continue; m++; if (x < v) lo++; else if (x > v) hi++ } return m ? { above: lo / m, below: hi / m } : null;
  }
  /** what a column is sorted by: its figure; of Y and N the newest first */
  value(column: Column, ticker: string): number | null {
    const c = ruleOf(column, ticker), s = this.shown(c, ticker) ? this.series(c, ticker) : null; if (!s) return null; if (!yesNo(c)) return s.v[s.v.length - 1] ?? null; const x = this.extreme(column, ticker); return x ? 1e3 - x.ago + (x.side > 0 ? .5 : 0) : 0;
  }
  /** the price now, and what it moved in 24 hours in %: from the shortest candles there are */
  price(ticker: string): { now: number; change: number | null } | null {
    for (const tf of Object.keys(TIMEFRAMES)) { const b = this.bars(ticker, tf); if (!b?.C.length) continue; const n = b.C.length - 1, i = placeOf(b.t, b.t[n] - 86400); return { now: b.C[n], change: i >= 0 && b.C[i] ? 100 * (b.C[n] / b.C[i] - 1) : null } } return null;
  }
  /** a cell of the table. `state`: of the coin's files, while there is nothing to compute it from */
  cell(column: Column, ticker: string, state: () => 'loading' | 'ready' | 'failed'): Cell {
    const c = ruleOf(column, ticker), none = { text: '', last: '', x: null, v: null, r: null }; if (!this.shown(c, ticker)) return { s: 'no', ...none };
    const s = this.series(c, ticker); if (!s) { const now = state(); return { s: now === 'failed' ? 'lost' : now === 'loading' ? 'wait' : 'ok', ...none, text: '–', last: '–' } }
    const x = this.extreme(column, ticker), far = this.place(column, ticker); return { s: 'ok', text: this.text(c, ticker, s, 0, x), last: signal(c) ? '' : this.text(c, ticker, s, 1), x, v: this.value(column, ticker), r: far && Math.abs(far.above - far.below) };
  }
  about(ticker: string, now: number): About {
    const c = this.coins.get(ticker), p = this.price(ticker); return { name: c?.name ?? '', decimals: c?.decimals ?? null, contract: c?.from ? c.contract : null, price: p?.now ?? null, change: p?.change ?? null, live: !!c && c.priced() > 0 && (!c.contract || c.newest() >= c.from), hole: !!c?.hole(now) };
  }
  /** the candles a column became extreme on since `from`, the newest first, and what the price has done since */
  events(column: Column, ticker: string, from: number): Found[] {
    const c = ruleOf(column, ticker), s = this.shown(c, ticker) ? this.series(c, ticker) : null, b = this.bars(ticker, c.tf); if (!s || !b) return []; const n = s.v.length, out: Found[] = [], now = this.price(ticker)?.now ?? b.C[n - 1];
    let i = Math.max(0, placeOf(b.t, from - 1)), was = this.hit(c, ticker, s, i);
    for (i++; i < n; i++) { const x = this.hit(c, ticker, s, i), ago = n - 1 - i; if (x && x !== was) out.push({ ticker, u: c.u, ago, side: x, at: b.t[i], since: ago ? 100 * (now / b.C[i] - 1) : null, text: this.text(c, ticker, s, ago, { ago: 0, side: x }) }); was = x } return out.reverse();
  }
  /** the 24 hours from `from` on: where the column was extreme. A candle longer than an hour stands in each of its hours up to `now` */
  hours(column: Column, ticker: string, from: number, now: number): HourRow | null {
    const c = ruleOf(column, ticker); if (!this.shown(c, ticker)) return null; const s = this.series(c, ticker), b = this.bars(ticker, c.tf), side = Array(24).fill(0) as HourRow['side'], n = Array(24).fill(0) as number[], step = TIMEFRAMES[c.tf]; if (!s || !b) return { ticker, side, n };
    for (let i = s.v.length - 1; i >= 0 && b.t[i] + step > from; i--) { const x = this.hit(c, ticker, s, i); if (x) for (let at = b.t[i]; at < b.t[i] + step && at <= now; at += HOUR) { const k = Math.floor((at - from) / HOUR); if (k >= 0 && k < 24) { side[k] ||= x; n[k]++ } } } return { ticker, side, n };
  }
  detail(column: Column, ticker: string): Detail | null {
    const c = ruleOf(column, ticker), s = this.shown(c, ticker) ? this.series(c, ticker) : null; if (!s) return null; const x = this.extreme(column, ticker), i = s.v.length - 1 - (x?.ago ?? 0), own = s.side[i];
    return { now: this.text(c, ticker, s, 0, x), last: signal(c) ? '' : this.text(c, ticker, s, 1), place: signal(c) ? null : this.place(column, ticker), x, met: [!!own && (c.side === 'both' || own > 0 === (c.side === 'high')), ...c.also.map(w => this.also(w, ticker, c.tf, i))] };
  }
  /** what the chart draws: the ticker's candles of `tf`, the column on them and the conditions beside it on their own */
  drawn(column: Column, ticker: string, tf: string): Drawn | null {
    const rule = ruleOf(column, ticker), c = { ...rule, tf }, b = this.bars(ticker, tf); if (!b || !this.shown(c, ticker)) return null; const s = this.series(c, ticker);
    return { ticker, u: c.u, tf, decimals: this.coins.get(ticker)?.decimals ?? null, t: b.t, O: b.O, H: b.H, L: b.L, C: b.C, lit: Int8Array.from(b.t, (_, i) => s && tf === rule.tf ? this.hit(c, ticker, s, i) : 0),
      parts: [{ c, s, t: null }, ...c.also.map(w => { const o = this.other(w); return { c: o, s: this.series(o, ticker), t: this.bars(ticker, o.tf)?.t ?? null } })] };
  }
}
