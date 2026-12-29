/* EXEC-ASSET-DERIVATIVES UD1031 (the user 2026-12-29: "loaders versi yang sama, tapi bentuknya timeline, seperti broker inventory", "ok, buat yang overlay juga"): what built up since a chosen
   candle, as Broker Inventory counts a broker's net. Longs: opened less closed; shorts the same; spot: aggressive buying less aggressive selling; open interest: its own change, which
   longs and shorts add up to on every candle whose buyers and sellers are known. A line goes under zero where more closed than opened, positions from before the start among them.
   The sum is exact, the split between longs and shorts is read from the side in a hurry (data/derivativeRows.ts `positions`): an estimate, and its errors add up with the length. */
type Col = (number | null)[];
export interface InventoryRows { c: Col; oi: Col; xl: Col; xs: Col; yl: Col; ys: Col; s: Col; su: Col }
export interface Inventory { longs: Col; shorts: Col; spot: Col; oi: Col; /** candles counted, and those whose buyers and sellers are not known */ candles: number; gaps: number; /** the first candle with a spot figure */ spotFrom: number | null }

/** over the candles s to e; `usdt`: each candle's coins at its own price, else coins */
export function inventory(D: InventoryRows, s: number, e: number, usdt: boolean): Inventory {
  const n = D.c.length, blank = (): Col => new Array(n).fill(null), out: Inventory = { longs:blank(), shorts:blank(), spot:blank(), oi:blank(), candles:0, gaps:0, spotFrom:null };
  let l = 0, h = 0, o = 0, b = 0, was: number | null = s > 0 ? D.oi[s - 1] ?? null : null, last = -1, lastSpot = -1;
  /* a candle without a figure keeps the one before it, up to the last one known: the newest candle has none until it closes */
  const put = (col: Col, i: number, v: number, before: number) => { for (let k = before + 1; before >= 0 && k < i; k++) col[k] = col[before]; col[i] = v };
  for (let i = Math.max(0, s); i <= Math.min(n - 1, e); i++) {
    const at = usdt ? D.c[i] : 1, parts = [D.xl[i], D.xs[i], D.yl[i], D.ys[i]] as (number | null)[], known = at !== null && parts.every(x => x !== null && x !== undefined), oi = D.oi[i];
    if (at !== null) {
      if (known) { const [xl, xs, yl, ys] = parts as number[]; l += (xl - yl) * at; h += (xs - ys) * at; if (was === null && oi !== null) was = oi - (xl + xs - yl - ys) }
      if (oi !== null) { if (was !== null) o += (oi - was) * at; was = oi }
      if (known || oi !== null) { out.candles++; if (!known) out.gaps++; put(out.longs, i, l, last); put(out.shorts, i, h, last); put(out.oi, i, o, last); last = i }
    }
    const net = usdt ? D.su[i] : D.s[i]; if (net !== null && net !== undefined) { b += net; out.spotFrom ??= i; put(out.spot, i, b, lastSpot); lastSpot = i }
  }
  return out;
}
