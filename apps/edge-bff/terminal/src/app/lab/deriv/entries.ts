/* EXEC-ASSET-DERIVATIVES (the user 2026-12-27: "kita instead dihitung fix 3 hari, ini adalah ALTB ... kita bisa menghitung range-nya"): who came in during a
   chosen period, at which prices and when. Pure functions; the drawing is paint.ts, the box index.ts.

   Futures, from open interest (data/derivatives.ts `positions`): what was opened in a row stands at the row's middle price (its last price and the one before it), and
   every closing of a side takes the same part off all of that side that is still open, so what is counted is what is still open at the end of the period. A row's own
   closings meet its own openings half way. Spot has no open interest: what is counted is what aggressive buying took above aggressive selling, hour by hour whatever the
   rows, so that the figure is the same on every timeframe.

   Read from the hourly rows on every timeframe above an hour: against the 5 minutes themselves the mean price then differs by 0.15 % on HYPE and 0.07 % on BTC (the median of
   periods of 1 to 90 days), the amount by 0.2 % and 0.07 %; from daily rows by 0.4 % and up to 3.6 %. */
export interface EntryRow { t: number; c: number | null; su: number | null; oi: number | null; xl: number | null; xs: number | null; yl: number | null; ys: number | null }
/** coins that came in at `t` at `price` and count at the end of the period */
export interface Lot { t: number; coins: number; price: number }
export interface Side { coins: number; usdt: number; avg: number | null; lots: Lot[]; /** the mean price after each row, in the order of `times` */ line: (number | null)[] }
export interface Entries { long: Side; short: Side; spot: Side; times: number[]; /** the last price known in the period, and its row */ close: number | null; at: number | null; /** rows without open interest */ gaps: number }

const HOUR = 3600;
/** `rows`: oldest first, with the row before the period (its price is where the first one starts); the period is [from, to) */
export function entries(rows: readonly EntryRow[], from: number, to: number): Entries {
  const held: [Lot, number][][] = [[], []], kept = [0, 0], sums = [[0, 0], [0, 0]], lines: (number | null)[][] = [[], [], []], times: number[] = [], spot: Lot[] = [];
  let last: number | null = null, close: number | null = null, at: number | null = null, gaps = 0;
  let hour = -1, opened: number | null = null, net = 0, done = [0, 0];                       // the hour being added up: the price it began at, its net USDT; the hours before it
  const bought = (price: number): [number, number] => net > 0 ? [done[0] + net / price, done[1] + net] : [done[0], done[1]];
  const shut = () => { if (net > 0 && last !== null) { const price = ((opened ?? last) + last) / 2; spot.push({ t:hour, coins:net / price, price }); done = bought(price) } net = 0 };
  for (const r of rows) {
    if (r.t >= to) break;
    if (r.t < from) { last = r.c ?? last; continue }
    const h = r.t - r.t % HOUR; if (h !== hour) { shut(); hour = h; opened = last }
    const now = r.c ?? last, price = now === null ? null : ((last ?? now) + now) / 2;
    if (r.oi === null || r.xl === null || r.xs === null || r.yl === null || r.ys === null) gaps++;
    else if (price !== null) {
      const began = r.oi - (r.xl + r.xs - r.yl - r.ys);
      [[r.xl, r.yl], [r.xs, r.ys]].forEach(([came, went], k) => {
        const part = went > 0 && began > 0 ? Math.log1p(-Math.min(went / began, .999)) : 0;      // the logarithm of what is left of a side after the row
        if (came > 0) held[k].push([{ t:r.t, coins:came, price }, kept[k] + part / 2]);
        kept[k] += part; const S = sums[k], all = Math.exp(part), own = came * Math.exp(part / 2); S[0] = S[0] * all + own; S[1] = S[1] * all + own * price;
      });
    }
    net += r.su ?? 0; last = now; if (r.c !== null) { close = r.c; at = r.t }
    times.push(r.t); sums.forEach(([n, v], k) => lines[k].push(n > 0 ? v / n : null));
    { const [n, v] = last === null ? done : bought(((opened ?? last) + last) / 2); lines[2].push(n > 0 ? v / n : null) }
  }
  shut();
  const side = (lots: Lot[], line: (number | null)[]): Side => { const coins = lots.reduce((s, x) => s + x.coins, 0), usdt = lots.reduce((s, x) => s + x.coins * x.price, 0); return { coins, usdt, avg:coins > 0 ? usdt / coins : null, lots, line } };
  const [long, short] = held.map((l, k) => side(l.map(([x, was]) => ({ ...x, coins:x.coins * Math.exp(kept[k] - was) })), lines[k]));
  return { long, short, spot:side(spot, lines[2]), times, close, at, gaps };
}
