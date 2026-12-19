/* The user 2026-12-18 (a 27" screen, beside TradingView's axis: "jarak harga di y-axis ... masih terlalu lebar. Bisa nggak
   diperkecil lagi? Misalkan 2400 ke 2200"; "ok dengan saranmu"): every price axis of the Terminal labels a price at least
   PRICE_TICK_DENSITY x its font size apart (lightweight-charts' tickMarkDensity, 2.5 by default: 30 px at 12 px, so a 200
   step stood 52 px apart where 100 would have been 26 px). 1.8 is 22 px: the steps halve where they fit, and zoomed in they
   reach 50 and 25 as TradingView's do. One value for every chart (the price, its indicator panes, the Flow Timeline and
   the added assets' timelines, their overlay scales), set where the module creates a chart (main.ts), so a new chart or
   pane takes it without a line of its own. */
import { WHOLE_LABELS } from '../../../shared/lw-axis';

export const PRICE_TICK_DENSITY = 1.8;

/* RF39 (ERRORS M994): and whole labels only (shared/lw-axis.ts), for the same charts and panes */
const DENSE = { tickMarkDensity: PRICE_TICK_DENSITY, ...WHOLE_LABELS };

/** the lightweight-charts module whose every chart labels its price axes PRICE_TICK_DENSITY apart (main.ts) */
export function densePriceAxes<T extends { createChart: (...a: any[]) => any }>(L: T): T {
  return { ...L, createChart: (...a: any[]) => {
    const chart = L.createChart(...a);
    chart.applyOptions({ rightPriceScale: DENSE, leftPriceScale: DENSE, overlayPriceScales: DENSE });
    return chart;
  } };
}
