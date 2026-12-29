/* UD1044 (the user 2026-12-29: "Lagi hover nih kiri kanan, ada harga update, kayak nge-freeze sedikit dan tidak smooth"; ERRORS M1703): a live price changes the newest candle, and every
   indicator gave its series their whole history again: 80 to 130 ms an indicator on 9,000 candles, in which the pointer stands still. A series is given the points that changed, and nothing
   where none did. What is compared is the points as they are drawn (their time, value and colour), so a new setting, colour or candle needs no rule of its own: it differs, and all are given. */

export interface Point { time: any; value?: number; color?: string }
/** the points a series has. Their times are kept apart: the library writes its own form of a day into the points it is given */
interface Given { points: readonly Point[]; times: readonly any[] }
const given = new WeakMap<object, Given>();
/** more changed points than this are given with all the others: each one alone costs a small part of the whole */
export const MOST = 3;
const has = (p: Point) => p.value !== undefined;

/** the points of `next` that must be given again, oldest first; null: all of them, in one piece */
export function changed(was: Given | undefined, next: readonly Point[]): number[] | null {
  if (!was || was.points.length !== next.length || !next.length) return null;
  const out: number[] = [], last = next.length - 1, { points, times } = was;
  for (let i = last; i >= 0; i--) { const a = points[i], b = next[i];
    if (times[i] !== b.time) return null;
    if (a.value === b.value && a.color === b.color) continue;
    /* the library puts an older point in the place of the one it has there: a candle that had no value, or loses it, has no such place */
    if (out.length === MOST || i < last && !(has(a) && has(b))) return null;
    out.push(i);
  }
  return out.reverse();
}
/** gives `series` its points; the ones it has already are not given again */
export function setPoints(series: { setData(p: any): void; update(p: any, historical?: boolean): void }, next: Point[]): void {
  const at = changed(given.get(series), next), last = next.length - 1; given.set(series, { points:next, times:next.map(p => p.time) });
  if (!at) { series.setData(next); return }
  for (const i of at) series.update(next[i], i < last);
}

/** sets options of a series that are not so already. Setting one again is no small thing to the library: the pane is measured anew, and with the pointer in it every line under it is looked for
    again (the same with each point given: 3 ms of the 3.5). A price format of the page's own is the same while its smallest step is: its text comes from the page either way (chart.ts formatMode) */
export function setOptions(series: { options(): any; applyOptions(o: any): void }, want: Record<string, any>): void {
  const now = series.options();
  const alike = (k: string) => now[k] === want[k] || k === 'priceFormat' && now[k]?.type === 'custom' && want[k]?.type === 'custom' && now[k].minMove === want[k].minMove;
  if (!Object.keys(want).every(alike)) series.applyOptions(want);
}
