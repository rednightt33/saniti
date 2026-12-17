/* EXEC-MULTI-TIMEFRAME UD179 B (the user 2026-12-09: "UD154 C, lanjut F3"; the details UD180 A, the user 2026-12-10:
   "A"): a plan may cap how many different timeframes one Screener screen or one Backtest combines. Each product has
   its own limit (edge-bff's plan catalog: screener.max_timeframes, backtest.max_timeframes), which edge-bff sends the
   worker as context.limits.max_timeframes; a plan without a value sends none, and the admin's '*' never sends one.
   What counts (UD180 A: every different timeframe, daily included):
   - the definition's own timeframe (its base: the screen's bars, the backtest's trading bars), always;
   - every condition's timeframe, a switched-off condition too: it stays in the definition and is held to the plan's
     timeframe items the same way (UD179 A, allow `timeframe`), so switching one off never hides a timeframe the plan
     does not allow. A condition that reads the broker data, or a daily-only reference, reads daily, and so counts as
     daily.
   The universe's filters (price, ADV20, sectors) choose no timeframe and are not counted; a metric filter on an
   indicator that reads timeframes counts them as a condition does (the Screener's validate.ts; ERRORS M730).
   The refusal names the timeframes with the conditions that read each, the one that went over, and the way out, with a
   right and a wrong example built from the definition itself (AGENTS.md "Gates and evidence").
   Pure module, read by both workers' validators (screener core validate.ts, backtest-worker validate.ts). */
import { tfMinutes } from './timekey.ts';

/** One condition's timeframe and where it is in the request (its JSON path, which the refusal names). */
export interface TfPlace { timeframe: string; place: string; id?: string }
/** A timeframe the definition combines: whether it is the definition's own, and the conditions that read it (their ids,
    else their places), in the request's order. */
export interface TimeframeUse { timeframe: string; base: boolean; conditions: string[] }
export interface TimeframesOver {
  field: string;
  message: string;
  details: { limit: 'max_timeframes'; allowed: number; needed: number; timeframes: TimeframeUse[] };
}

/** The different timeframes a definition combines: the base first, then each condition's in the request's order (the
    order the limit counts in; `first` is the place of the condition that brought each one, '' for the base). */
function combined(base: string, conds: readonly TfPlace[]): Map<string, { first: string; places: string[]; ids: string[] }> {
  const by = new Map<string, { first: string; places: string[]; ids: string[] }>([[base, { first: '', places: [], ids: [] }]]);
  for (const c of conds) {
    let u = by.get(c.timeframe);
    if (!u) by.set(c.timeframe, u = { first: c.place, places: [], ids: [] });
    u.places.push(c.place);
    u.ids.push(c.id ?? c.place);
  }
  return by;
}

/** The number of different timeframes a definition combines (UD180 A: daily counts). */
export const timeframeCount = (base: string, conds: readonly TfPlace[]): number => combined(base, conds).size;

/** The refusal of a definition that combines more timeframes than `allowed` (LIMIT_EXCEEDED max_timeframes), or null when
    it is within (or no limit is set: undefined). `what` names the definition ('screen', 'backtest'). The field is the
    place of the condition that brought the first timeframe beyond the limit. */
export function timeframesOver(base: string, conds: readonly TfPlace[], allowed: number | undefined, what: string): TimeframesOver | null {
  if (allowed === undefined) return null;
  const by = combined(base, conds);
  if (by.size <= allowed) return null;
  const order = [...by.keys()];                                   // the counting order: the base, then as they come
  const over = by.get(order[allowed])!;                            // allowed >= 1 (the wire's minimum), so a condition's
  const list: TimeframeUse[] = [...by].sort((a, b) => tfMinutes(a[0]) - tfMinutes(b[0]))
    .map(([timeframe, u]) => ({ timeframe, base: timeframe === base, conditions: u.ids }));
  const said = [...by].sort((a, b) => tfMinutes(a[0]) - tfMinutes(b[0])).map(([tf, u]) => {
    const who = [...(tf === base ? [`the ${what}'s own timeframe`] : []), ...u.places];
    return `${tf} (${who.join(', ')})`;
  });
  const name = (tfs: string[]) => tfs.join(' + ');
  const right = name(order.slice(0, allowed)), wrong = name(order.slice(0, allowed + 1));
  const drop = by.size - allowed;
  const message = `This ${what} combines ${by.size} different timeframes, daily counting as one: ${said.join('; ')}. `
    + `The plan allows at most ${allowed} in one ${what}: give the conditions of ${drop === 1 ? 'one timeframe' : `${drop} timeframes`} `
    + `a timeframe the ${what} keeps, or remove them (counting from the ${what}'s own, the first beyond the limit is `
    + `${order[allowed]}, at ${over.first}); a switched-off condition counts too, as it stays in the ${what} `
    + `(right: ${allowed} timeframe${allowed === 1 ? '' : 's'}, ${right}; wrong: ${allowed + 1}, ${wrong}).`;
  return { field: over.first, message, details: { limit: 'max_timeframes', allowed, needed: by.size, timeframes: list } };
}
