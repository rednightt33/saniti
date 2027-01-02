/* EXEC-ASSET-DERIVATIVES: where the indicators of a coin's perpetual contract (app/lab/deriv/, the alias '@edge-lab-deriv' of the lab build only;
   the public build gets src/lab/none.ts) join the indicators, as app/bandHooks.ts does for the band candles. */
import type { Figures } from '../data/derivatives';
export interface DerivApi {
  symbol: string; tf: string; live: boolean;
  /** the coin has a spot pair whose trades are published */
  spot: boolean;
  /** the candles' keys */
  keys: readonly string[];
  /** the candles' highs, lows and closes, the running one's as they stand */
  bars: () => { H: ArrayLike<number>; L: ArrayLike<number>; C: ArrayLike<number> };
  /** an indicator's own computation, with the contract's figures beside the candles (`B.D`) */
  run: (key: string, params: any, figures: Figures) => any;
  /** computes every such indicator on the chart again; false: none is left, or the chart was built again */
  again: () => boolean;
  /** the first picture waits for it, as for every read that belongs to it */
  hold: (p: Promise<unknown>) => void;
  /** the first and the last candle in view */
  view: () => [number, number];
  /** what is highlighted now (a click on a row of a box) */
  hl: () => Set<string> | undefined;
  /** a price in the chart's own decimals */
  price: (v: number) => string;
}
/** EXEC-COIN-ALERTS: what an alert can read of these indicators (lab/deriv/alertOutputs.ts, the list the alert worker reads too); absent in the public build */
export interface DerivAlerts {
  /** the outputs an alert can read with these settings; [] where the settings leave none (`why`) */
  outputs: (id: string, params: Record<string, unknown>) => { k: string; label: string; kind: 'value' | 'state' | 'event'; unit: string; positive: boolean; running?: boolean; /** where it stands in its pane (alertOutputs.ts `pane`) */ height?: readonly [number, number] | null }[];
  has: (id: string) => boolean;
  /** an indicator of a share (lab/shares), read at the close of a day, a week or a month, or (`day`) when the day's broker files are published; `params`: of an indicator's settings those its alerts read */
  share: (id: string) => boolean; day: (id: string, output: string) => boolean; params: (id: string, params: Record<string, unknown>) => Record<string, unknown>;
  /** an output's name and what it is, whatever the settings */
  output: (id: string, k: string) => { label: string; kind: 'value' | 'state' | 'event'; positive: boolean; running?: boolean } | null;
  name: (id: string) => string | null;
}
export const derivHooks: { alerts?: DerivAlerts; /** their registry rows, in the form of data/indRegistry.json */ rows?: any[]; def?: (row: any, base: any, api: DerivApi) => any | null } = {};
