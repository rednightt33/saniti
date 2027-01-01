/* EXEC-EXHAUSTION, shares (the user 2026-12-31): where an indicator of a share's flow that is on the beta alone joins the Flow indicators (app/lab/shares/, loaded by the lab build only), as
   app/derivHooks.ts does for a coin's. Its entry has the form of data/flowRegistry.json and stands beside it, not in it: the Screener, the Backtest and the alerts read that file, and offer nothing
   of this one. */
export interface FlowLab {
  /** the entries, in the form of data/flowRegistry.json */
  entries?: any[];
  /** an entry's line in the list of indicators */
  line?: (id: string) => string;
  /** its definition, from the one every Flow indicator gets; `word`: what the chart's candles are, "days", "weeks" or "months" (a setting in days counts them) */
  def?: (row: any, base: any, word?: string) => any;
}
export const flowLab: FlowLab = {};
