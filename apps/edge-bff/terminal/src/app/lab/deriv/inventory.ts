/* EXEC-ASSET-DERIVATIVES UD1040 (the user 2026-12-29: "loaders versi yang sama, tapi bentuknya timeline, seperti broker inventory", "ok, buat yang overlay juga"): what built up since a chosen
   moment, as Broker Inventory counts a broker's net. Open interest: its own change. Longs and shorts split that change by who was in a hurry (data/derivativeRows.ts `positions`), what each
   side opened less what it closed: an estimate. Every contract has a long and a short, so neither line says how many longs or shorts there are. Spot: aggressive buying less aggressive selling.
   A line goes under zero where more was closed than opened, positions from before the start among them.
   Counted from the rows of the contract that open in the period, not from the chart's candles: a week that holds the picked days is not the picked days, and a row between two candles of a
   coin that trades little belongs to the count (audit of 2026-12-29, P1, F5; ERRORS M1692). */
type Col = (number | null)[];
export interface InventoryRow { t: number; c: number | null; oi: number | null; xl: number | null; xs: number | null; yl: number | null; ys: number | null; s: number | null; su: number | null }
export interface Inventory { t: number[]; longs: Col; shorts: Col; spot: Col; oi: Col; /** the first row with a figure of futures, of spot */ futuresFrom: number | null; spotFrom: number | null;
  /** what open interest moved and nobody can be named for (its readings or the buyers and sellers are missing): the lines of longs and shorts leave it out */ unsplit: number;
  /** the furthest a line of futures stood from zero */ most: number; /** the longest time without a futures figure, [from, to) */ hole: [number, number] | null }

/** over the rows of [from, to), oldest first, the ones before the period with them (open interest at its start); `usdt`: each row's coins at its own price, else coins; `step`: a row's length */
export function inventory(rows: readonly InventoryRow[], from: number, to: number, usdt: boolean, step: number): Inventory {
  const out: Inventory = { t:[], longs:[], shorts:[], spot:[], oi:[], futuresFrom:null, spotFrom:null, unsplit:0, most:0, hole:null };
  let was: number | null = null, price: number | null = null, l: number | null = null, h: number | null = null, o: number | null = null, b: number | null = null, seen: number | null = null;
  for (const r of rows) {
    if (r.t >= to) break;
    price = r.c ?? price;
    if (r.t < from) { was = r.oi ?? was; continue }
    const at = usdt ? price : 1, parts = [r.xl, r.xs, r.yl, r.ys], known = parts.every(x => x !== null && x !== undefined), split = known ? r.xl! + r.xs! - r.yl! - r.ys! : 0;
    /* the first row there is: what was open before it is not known, what it added is */
    const moved = r.oi === null ? null : was !== null ? r.oi - was : known ? split : null; was = r.oi ?? was;
    if (at !== null && known) { l = (l ?? 0) + (r.xl! - r.yl!) * at; h = (h ?? 0) + (r.xs! - r.ys!) * at }
    if (at !== null && moved !== null) { o = (o ?? 0) + moved * at; out.unsplit += Math.abs(moved - split) * at }
    if (known || moved !== null) { out.futuresFrom ??= r.t; if (seen !== null && r.t - seen > (out.hole ? out.hole[1] - out.hole[0] : 0) + step) out.hole = [seen + step, r.t]; seen = r.t; out.most = Math.max(out.most, Math.abs(l ?? 0), Math.abs(h ?? 0), Math.abs(o ?? 0)) }
    const net = usdt ? r.su : r.s; if (net !== null && net !== undefined) { b = (b ?? 0) + net; out.spotFrom ??= r.t }
    out.t.push(r.t); out.longs.push(known ? l : null); out.shorts.push(known ? h : null); out.oi.push(moved !== null ? o : null); out.spot.push(net !== null && net !== undefined ? b : null);
  }
  for (const c of [out.longs, out.shorts, out.oi, out.spot]) carry(c);
  return out;
}
/** a place without a figure keeps the one before it, up to the last one known: the newest candle has none until it closes */
export function carry(c: Col): Col { let e = c.length - 1; while (e >= 0 && c[e] === null) e--; for (let i = 1; i < e; i++) c[i] ??= c[i - 1]; return c }
/** the last figure of a line */
export const newest = (c: Col): number | null => { for (let i = c.length - 1; i >= 0; i--) if (c[i] !== null) return c[i]; return null };
