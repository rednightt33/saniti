/* The user 2026-12-18 (a 27" screen, beside TradingView's axis: "jarak harga di y-axis ... masih terlalu lebar"): every price axis
   of the Terminal labels a price at least PRICE_TICK_DENSITY x its font size apart (lightweight-charts' tickMarkDensity) and
   was set to 1.8 (22 px at 12 px). EXEC-REFINE-17DEC RF46 (UD509, the user 2026-12-19, two pictures of MAPA beside TradingView:
   "saya mau kondisi A seperti tradingview ... yang B sudah benar leave as is"; "Mungkin kita perlu cek keliatan harga setiap Y
   axis di tradingview"): read from TradingView in those pictures, it keeps a 10 step 31 px apart and merges it to 20 at 29.9 px,
   so its least gap is 30 px: 2.5 x the 12 px font, lightweight-charts' own default. The Terminal takes it, so a price axis
   joins its labels where TradingView's does. One value for every chart (the price, its indicator panes, the Flow Timeline and
   the added assets' timelines, their overlay scales), set where the module creates a chart (main.ts), so a new chart or pane
   takes it without a line of its own. */
import { STEADY, WHOLE_LABELS } from '../../../shared/lw-axis';
import { dayTick } from '../data/chartTime';

export const PRICE_TICK_DENSITY = 2.5;

/* RF39 (ERRORS M998): and whole labels only (shared/lw-axis.ts), for the same charts and panes */
const DENSE = { tickMarkDensity: PRICE_TICK_DENSITY, ...WHOLE_LABELS };

/** the lightweight-charts module whose every chart labels its price axes PRICE_TICK_DENSITY apart (main.ts) */
export function densePriceAxes<T extends { createChart: (...a: any[]) => any }>(L: T): T {
  return { ...L, createChart: (...a: any[]) => {
    const chart = L.createChart(...a);
    chart.applyOptions({ ...STEADY, rightPriceScale: DENSE, leftPriceScale: DENSE, overlayPriceScales: DENSE, timeScale: { tickMarkFormatter: dayTick } });   // a day's label names its month (M1411)
    return chart;
  } };
}
