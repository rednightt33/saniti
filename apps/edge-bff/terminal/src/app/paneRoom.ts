/* The room an indicator's own pane keeps above its drawing, as a share of the pane (the price scale's top margin). The user,
   2026-12-25, on EDGE Extract, Net Flow / Average Turnover and Concentration HHI as a chart opens: "banyak space kosong yang
   sebenarnya bisa digunakan untuk membuat indikator terlihat lebih jelas"; "Bangun pilihan B" (UD657). Until then every pane kept
   its title row's height and 22 px more, up to half of it, because the row had a veil as wide as the pane; since ERRORS M1149
   the veil lies behind the words only, so what is drawn may rise beside them. */
export const PANE_TOP = 0.08;
export interface TitleRow {
  /** the row's height at rest, px: what shows only under the pointer never moves the drawing */
  height: number;
  /** filter boxes (or their button) stand on it: they are opaque */
  boxes: boolean;
  /** a chart too narrow for words and drawing side by side */
  narrow: boolean;
  /** the pane is one row of cells across its whole width */
  strip: boolean;
}
/** `pane`: the pane's height, px */
export function paneTop(pane: number, row: TitleRow): number {
  if (!(pane > 0)) return PANE_TOP;
  const h = row.height, keep = (px: number, most: number) => Math.min(most, Math.max(PANE_TOP, px / pane));
  // cells stand under the title, never behind it (EXEC-RP-LOOK-2 C)
  if (row.strip) return Math.max(0.2, Math.min(0.5, (h + 22) / pane), Math.min(0.65, (h + 9) / pane));
  // boxes, or words on more than one line (ERRORS M1411): under the row, whatever it takes up to 65 %
  if (row.boxes || h > ONE_LINE) return keep(h + 9, 0.65);
  // the words reach across the pane: under them, and no more air than that
  if (row.narrow) return keep(h + 4, 0.5);
  return PANE_TOP;
}
/** the heights of the panes (px, the price's first) with room for those that need more than their share (`need`: a pane that holds rows, each named on the axis, is of no use with the names off their
    rows or cut). What they need comes from the price, which keeps `PRICE_KEEPS` of the chart; where that is not enough each gets the same part of what it asked */
export const PRICE_KEEPS = 0.4;
export function giveRoom(px: readonly number[], need: ReadonlyMap<number, number>): number[] {
  const out = [...px], H = px.reduce((a, b) => a + b, 0), short = [...need].map(([k, h]) => [k, Math.max(0, h - px[k])] as const), all = short.reduce((a, [, h]) => a + h, 0), free = Math.max(0, px[0] - PRICE_KEEPS * H); if (!all || !free) return out;
  const part = Math.min(1, free / all); for (const [k, h] of short) { out[k] += h * part; out[0] -= h * part } return out;
}
/** the tallest row of one line: 24 px, 30 where its buttons are a finger's */
const ONE_LINE = 30;
