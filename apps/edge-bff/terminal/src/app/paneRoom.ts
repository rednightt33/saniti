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
/** the tallest row of one line: 24 px, 30 where its buttons are a finger's */
const ONE_LINE = 30;
