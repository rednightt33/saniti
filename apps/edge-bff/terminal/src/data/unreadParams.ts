/* Parameters the indicator registry (indRegistry.json, made from the workbook) carries but the calculation does not read, so
   the Terminal neither offers them nor names them in a title (ERRORS M328, M1412: a setting that changes no figure, whose
   default said the opposite of what is computed). RVOL divides by the average of the last bars with the current one in it
   (the user 2026-10-25: "RVOL termasuk volume hari ini"). The registry keeps them: the Backtest's and the Screener's
   registries are built from it. tests/calc/params_read.test.ts asks every parameter of every indicator whether it changes
   the answer, and fails when this list and the calculation differ. */
export const UNREAD_PARAMS: Readonly<Record<string, readonly string[]>> = { rvol:['reference_method', 'include_current_bar'] };
export const readParams = <T extends { k: string }>(key: string, params: readonly T[]): T[] => params.filter(q => !UNREAD_PARAMS[key]?.includes(q.k));
