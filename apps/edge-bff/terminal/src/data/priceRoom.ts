/* EXEC-REFINE-17DEC RF28 (UD465 B, the user 2026-12-18: "B", chosen from pictures of the price pane with the visible candles
   filling 70 %, 50 % and 30 % of its height; before that: "mungkin dimaksud perkecil bukan itu ... jadi setiap 100 gapnya.
   Padahal ideally dia 200 seperti screenshot saya misalkan. ini tentu akan mempengaruhi seberapa panjang candle, which
   gapapa"): the price pane's auto-fit makes the visible candles fill PRICE_FILL of the pane, so a tall pane labels every 200
   where it labelled every 100 (the label spacing itself stays, ui/priceAxis.ts). The room above and below them keeps the old
   split (8 : 22, the 70 % fit's 8 % and 22 %), so the candles sit in the upper half and the axis may reach far below them.
   One home for every price auto-fit of the candle pane: the candles and the main line (app/chart.ts, also in a multi-chart
   cell, which runs the same page) and a compared asset on its own scale (app/assets.ts), drawn over the candles. A double
   click on the axis and the reset give this fit back (the library's autoScale reads the provider). */
export const PRICE_FILL = .3;
/** the room above and below the visible candles, as shares of the pane (top + bottom = 1 − PRICE_FILL) */
export const ROOM = { top:(1 - PRICE_FILL) * 8 / 30, bottom:(1 - PRICE_FILL) * 22 / 30 };

/** The range the auto-fit gives a price series whose visible values run from lo to hi: widened so they fill PRICE_FILL
    of the pane. `floor` (0 for prices) holds the lower end there when every visible value is at or above it: the room below
    the candles is 1.7 times their range, so a stock that doubled in view would otherwise read negative prices on its axis. */
export function roomed(lo: number, hi: number, floor: number | null = null): { minValue: number; maxValue: number } {
  const k = ((hi - lo) || Math.abs(hi) * .02 || 1) / PRICE_FILL;
  const min = lo - k * ROOM.bottom, max = hi + k * ROOM.top;
  return { minValue:floor !== null && lo >= floor && min < floor ? floor : min, maxValue:max };
}

/** an autoscaleInfoProvider that widens the series' own range (`floor` read at each fit: 0 for prices, null for returns) */
export const withRoom = (floor: () => number | null = () => null) => (orig: () => any) => {
  const r = orig(); if (!r || !r.priceRange) return r;
  return { ...r, priceRange:roomed(r.priceRange.minValue, r.priceRange.maxValue, floor()) };
};
