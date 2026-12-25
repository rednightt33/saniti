/* What "5D", "1M" and "3M" count in a stock's stored return (Feature 01 return_5d_pct, return_20d_pct, return_60d_pct): the days the
   stock itself traded, not the market's sessions. The user kept it so and asked for the words (UD615 B, 2026-12-24; ERRORS M1110:
   TRUK +333 % "1M" after months of suspension headed the Top Movers). Sector Analysis and a Custom range count the market's sessions. */
export const OWN_DAYS: Readonly<Record<string, number>> = { '5D': 5, '1M': 20, '3M': 60 };

/** the short words beside a figure: "own last 20 trading days"; empty for a period that counts the market's days */
export const ownDays = (period: string): string => (OWN_DAYS[period] ? `own last ${OWN_DAYS[period]} trading days` : '');
/** the whole sentence, for a tooltip */
export const ownDaysTip = (period: string): string => (OWN_DAYS[period]
  ? `${period} counts the last ${OWN_DAYS[period]} days the stock itself traded: for a stock that was suspended it reaches further back than the market's ${OWN_DAYS[period]} sessions` : '');
