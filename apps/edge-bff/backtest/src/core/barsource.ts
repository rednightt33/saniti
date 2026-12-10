/* EXEC-MULTI-TIMEFRAME F0, the real-time door (the user 2026-12-07: "kamu menyiapkan pintu masuk ketika nanti data
   intraday ready"): where the bars of one ticker and timeframe come from, behind one interface, so a real-time feed is
   a new source and not a change of the engines.
   - Today the bars are the published files (end of day, loaded 17:30 WIB): `history` alone.
   - A real-time feed adds `tail`: the bars after the history's last one, from the feed.
   Two rules hold for every source, here and not in a source:
   1. Only completed bars enter (completedBars): a bar whose close (timekey.ts closeKey) is after `now` is still forming;
      reading it would read prices of the future of its own bar (look-ahead). The end-of-day files hold completed bars
      only, so today the rule cuts nothing.
   2. The history wins up to its last bar; the tail adds only bars after it (mergeTail). A feed that repeats a bar the
      publisher has already written never replaces it, so a run reads one value per bar whichever source answered last.
   Pure module. */
import type { PriceSeries } from './datafile.ts';
import { closeKey, dayOf, sessionEnds } from './timekey.ts';
import type { Timeframe } from './timekey.ts';

export interface BarSource {
  timeframe: Timeframe;
  /** the published bars of a ticker (its archive and current period) */
  history(ticker: string): Promise<PriceSeries>;
  /** the bars after `after` (a key) from a real-time feed; absent or null: none */
  tail?(ticker: string, after: string): Promise<PriceSeries | null>;
}

const cut = (s: PriceSeries, n: number, dropped = s.dropped): PriceSeries => {
  if (n === s.dates.length && dropped === s.dropped) return s;
  const dates = s.dates.slice(0, n), b = s.bars;
  return { ticker: s.ticker, dates, dropped, bars: { O: b.O.slice(0, n), H: b.H.slice(0, n), L: b.L.slice(0, n), C: b.C.slice(0, n), V: b.V.slice(0, n), T: dates } };
};

/** The bars whose close is known by `now` (a key on the exchange's clock, timekey.ts barKey of the current time). The
    last bar of a session closes at the session's end (the latest close of its bars, sessionEnds). */
export function completedBars(s: PriceSeries, tf: Timeframe, now: string): PriceSeries {
  const ends = sessionEnds(tf, s.dates);
  let n = s.dates.length;
  while (n > 0 && closeKey(s.dates[n - 1], tf, ends.get(dayOf(s.dates[n - 1]))) > now) n--;
  return cut(s, n);
}

/** The history with the tail's bars after its last one appended (rule 2); the tail's own bars must be increasing. */
export function mergeTail(history: PriceSeries, tail: PriceSeries | null): PriceSeries {
  if (!tail || !tail.dates.length) return history;
  const last = history.dates[history.dates.length - 1] ?? '';
  let k = 0;
  while (k < tail.dates.length && tail.dates[k] <= last) k++;
  if (k === tail.dates.length) return history;
  for (let i = k + 1; i < tail.dates.length; i++) {
    if (!(tail.dates[i] > tail.dates[i - 1])) throw new RangeError(`barsource: the tail of ${tail.ticker} is not in time order at ${tail.dates[i]}.`);
  }
  const dates = history.dates.concat(tail.dates.slice(k)), h = history.bars, t = tail.bars;
  return {
    ticker: history.ticker, dates, dropped: history.dropped + tail.dropped,
    bars: { O: h.O.concat(t.O.slice(k)), H: h.H.concat(t.H.slice(k)), L: h.L.concat(t.L.slice(k)), C: h.C.concat(t.C.slice(k)), V: h.V.concat(t.V.slice(k)), T: dates },
  };
}

/** A ticker's bars for a run: the history, the tail after it when the source has one, then only the completed bars
    (rules 1 and 2). `now`: the current key on the exchange's clock. */
export async function barsFor(source: BarSource, ticker: string, now: string): Promise<PriceSeries> {
  const history = await source.history(ticker);
  const tail = source.tail ? await source.tail(ticker, history.dates[history.dates.length - 1] ?? '') : null;
  return completedBars(mergeTail(history, tail), source.timeframe, now);
}
