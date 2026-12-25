/* What makes an indicator's chart series: how each output is drawn and, since a choice can change its number format
   (EXEC-TERMINAL-IND-EDIT: count, z-score, points, ratio), the format's name; a change of either rebuilds the series.
   UD185: a palette that a setting turns on (FL34's STD band) rebuilds them too; CHK1210-A4-2: so does a new label (a
   reference line from Average 20 to Average 7 or to a Percentile), else the legend and the Style tab keep the old name. */
export const plotKeyOf = (outs: any[]): string =>
  outs.map(o => `${o.r}:${o.fk || ''}:${o.scale || ''}:${o.hidden ? 'h' : ''}:${typeof o.paletteFrom === 'object' && o.paletteFrom ? JSON.stringify(o.paletteFrom) : o.paletteFrom || ''}:${o.label || ''}`).join();
