/* EXEC-REFINE-17DEC RF39 (the user 2026-12-19, beside TradingView's axis: "y-axis-nya itu berbenturan dengan border kalau
   kamu lihat. Bandingkan dengan bagaimana TradingView mendisplay y-axis-nya."; "Ok usual 1 dan 2. Jalankaen"; ERRORS M998):
   every lightweight-charts price axis of EDGE draws whole labels only: a label its pane would cut at the top or the bottom
   edge is left out, as TradingView's axis does (lightweight-charts' entireTextOnly; Broker P&L set it first, lw.ts). Every
   chart takes it from here (the Terminal through ui/priceAxis.ts densePriceAxes, the other pages through wholeLabels at
   their createChart); tests/test_chart_whole_labels.py fails on a createChart that does not. */
export const WHOLE_LABELS = { entireTextOnly: true } as const;

/* ERRORS M1568 (the user 2026-12-28, PUMPUSDT: "indikator yang sama, waktu yang sama, tapi lihat warnanya bisa beda ... trigger adalah hover"): lightweight-charts draws the series under
   the pointer on top of the others unless told not to (hoveredSeriesOnTop, true by default). Where bars stand on each other the order is the picture: the longs, drawn to the end of
   both, came to lie on the shorts and hid them. No chart of EDGE changes its order by a pointer. */
export const STEADY = { hoveredSeriesOnTop: false } as const;

type Opts = Record<string, any>;
/** a chart's options with its left, right and overlay price scales drawing whole labels only, and its series in their own order whatever the pointer is on */
export function wholeLabels<T extends Opts>(o: T): T {
  const s = (k: string) => ({ ...((o as Opts)[k] || {}), ...WHOLE_LABELS });
  return { ...STEADY, ...o, leftPriceScale: s('leftPriceScale'), rightPriceScale: s('rightPriceScale'), overlayPriceScales: s('overlayPriceScales') };
}
