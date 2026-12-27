/* EXEC-REFINE-23DEC D26 (the user 2026-12-23: "ini mungkin fitur hanya untuk admin"; UD530 A: the beta alone for now): where the
   band candles (app/bandCandles/, the alias '@edge-lab-bands' of the lab build only; the public build gets src/lab/none.ts)
   join the indicators, as app/algoHooks.ts does for the EDGE algo. app/indicators.ts calls what `init` returns; the public
   build sets nothing, so it behaves as before. */
import type { Ctx } from './context';

export interface BandApi { ctx: Ctx; list: any[]; save: () => void; drawn: (inst: any) => boolean; partOn: (inst: any, pt: any) => boolean;
  /** a dialog or a window is open: Esc is its own */
  dialogOpen: () => boolean }
export interface BandUi {
  /** one row of the Style tab */
  row: (label: string, control: HTMLElement, bold?: boolean) => void;
  color: (get: () => string, set: (c: string) => void, label: string, after: () => void) => HTMLElement;
  toggle: (on: boolean, set: (on: boolean) => void, label: string) => HTMLElement;
  int: (get: () => number, set: (v: number) => void, label: string, min: number, max: number) => HTMLElement;
}
export interface BandPlug {
  /** after an indicator's lines are drawn again */
  sync: (inst: any) => void;
  /** with an indicator's legend row */
  row: (inst: any) => void;
  /** its rows in the Style tab */
  style: (inst: any, ui: BandUi) => void;
  /** an indicator left the chart */
  removed: (inst: any) => void;
}
export const bandHooks: { init?: (api: BandApi) => BandPlug } = {};
