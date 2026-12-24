/* EXEC-REFINE-17DEC RF48 (UD512 A, the user 2026-12-19: "Go with 70%", chosen from pictures of FORE 1H after a reset with the
   visible candles filling 30 %, 50 % and 70 % of the pane; the question: "chartnya jadi gepeng semua. Well, ideally harusnya
   kelihatan lah secara struktur"): the price pane's auto-fit makes the visible candles fill PRICE_FILL of the pane, 70 % as
   before 2026-12-18, the room above and below 8 % and 22 %. RF28 (UD485 B, 2026-12-18) had made it 30 % so a tall pane
   labelled every 200 where it labelled every 100; since RF46 (UD509) the label spacing has its own rule (ui/priceAxis.ts, at
   least 30 px between labels), so the fit no longer does that job. One home for every price auto-fit of the candle pane: the
   candles and the main line (app/chart.ts, also in a multi-chart cell, which runs the same page) and a compared asset on its
   own scale (app/assets.ts), drawn over the candles. A double click on the axis and the reset give this fit back (the
   library's autoScale reads the provider). */
export const PRICE_FILL = .7;
/** the room above and below the visible candles, as shares of the pane (top + bottom = 1 − PRICE_FILL) */
export const ROOM = { top:(1 - PRICE_FILL) * 8 / 30, bottom:(1 - PRICE_FILL) * 22 / 30 };

/** The range the auto-fit gives a price series whose visible values run from lo to hi: widened so they fill PRICE_FILL
    of the pane. `floor` (0 for prices) holds the lower end there when every visible value is at or above it: a price axis
    never reads negative prices (the room below the candles is 0.31 times their range at 70 %, so it seldom reaches 0). */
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
