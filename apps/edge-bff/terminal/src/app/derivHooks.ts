/* EXEC-ASSET-DERIVATIVES: where the indicators of a coin's perpetual contract (app/lab/deriv/, the alias '@edge-lab-deriv' of the lab build only;
   the public build gets src/lab/none.ts) join the indicators, as app/bandHooks.ts does for the band candles. */
import type { Figures } from '../data/derivatives';
export interface DerivApi {
  symbol: string; tf: string; live: boolean;
  /** the coin has a spot pair whose trades are published */
  spot: boolean;
  /** the candles' keys */
  keys: readonly string[];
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
export const derivHooks: { /** their registry rows, in the form of data/indRegistry.json */ rows?: any[]; def?: (row: any, base: any, api: DerivApi) => any | null } = {};
