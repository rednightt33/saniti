/* Why a chart pattern carries the mark "Lower TF", one sentence for every place that shows it: Pattern Scan's table and the line under
   its chart, and the card of a pattern in the Terminal (EXEC-CHART-PATTERNS CP253 (3), the user 2026-12-26, "Pakai saran Anda": the
   mark stood on Pattern Scan alone). A box says its bars (a short sideways channel, CP36); any other pattern is a small one of its
   own kind, named by its own name (a triple top or bottom small after a large move, CP170; a short continuation, CP129). Plain text:
   the caller escapes it. */
export const LOWER_TF = 'Lower TF';
export const lowerTfWords = (name: string, boxBars: number | null | undefined, capital = false): string => {
  const a = capital ? 'A' : 'a', may = capital ? 'it may' : 'may', n = name.toLowerCase();
  return boxBars != null ? `${a} box of ${boxBars} bars: ${may} read as a sideways channel on a lower timeframe`
    : `${a} small ${n}: ${may} read as a ${n} on a lower timeframe`;
};
