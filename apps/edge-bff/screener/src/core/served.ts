/* UD666 (the user 2026-12-26: "yes pls"): an indicator whose original is the admin's on the beta is offered to everyone else by
   its public face, served.json: conditions only, no setting and no other output. edge-bff cuts the catalog the pages read
   (app/served.py) and names in a request's context the indicators its principal has the face of (`served`); the Screener and
   the Backtest worker refuse here what the face does not offer, before a definition is read any further, and never tell the
   settings such a condition runs with. One rule for the two workers; pure. */
import DOC from './served.json' with { type: 'json' };

const FACES = (DOC as unknown as { indicators: Record<string, { tests: Record<string, string> }> }).indicators;
/** The indicators that have a public face. */
export const SERVED_IDS: readonly string[] = Object.freeze(Object.keys(FACES));
const has = (id: unknown): id is string => typeof id === 'string' && Object.prototype.hasOwnProperty.call(FACES, id);
/** Whether an indicator's settings are told in no answer. */
export const isServed = has;
/** The outputs the conditions of its face read. */
export const servedOutputs = (id: string): string[] => [...new Set(Object.keys(FACES[id].tests).map(k => k.split('|')[1]))].sort();

/** context.served of a request: the ids, or what is wrong with it (null: absent or right). */
export function servedProblem(v: unknown): string | null {
  if (v === undefined) return null;
  return Array.isArray(v) && v.every(has) && new Set(v).size === v.length ? null
    : `must be a list of distinct indicators that have a public face (${SERVED_IDS.join(', ')}), or left out for none`;
}

const isObj = (x: unknown): x is Record<string, unknown> => !!x && typeof x === 'object' && !Array.isArray(x);
/** The first place of `root` that asks an indicator of `served` for more than its face: a reference of the shared grammar
    ({kind: "indicator", indicator, output, params}) or the Backtest's own card (its outputs in lhs and rhs). The walk keeps
    its own list, as the workers' other walks of a definition as sent do (ERRORS M524). */
export function beyondFace(root: unknown, field: string, served: readonly string[]): { field: string; message: string } | null {
  if (!served.length) return null;
  const todo: { x: unknown; at: string }[] = [{ x: root, at: field }];
  while (todo.length) {
    const { x, at } = todo.pop()!;
    if (Array.isArray(x)) { for (let k = x.length - 1; k >= 0; k--) todo.push({ x: x[k], at: `${at}[${k}]` }); continue }
    if (!isObj(x)) continue;
    if (x.kind === 'indicator' && has(x.indicator) && served.includes(x.indicator)) {
      if (x.params !== undefined && !(isObj(x.params) && !Object.keys(x.params).length))
        return { field: `${at}.params`, message: `${at}.params: this indicator has no settings here. Remove the condition and add it again from the list (right: no "params"; wrong: any setting).` };
      const known = servedOutputs(x.indicator), sides = 'output' in x ? [['output', x.output]] : ['lhs', 'rhs'].flatMap(s => isObj(x[s]) && x[s].type === 'output' ? [[`${s}.output`, x[s].output]] : []);
      for (const [where, o] of sides) if (!known.includes(o as string))
        return { field: `${at}.${where}`, message: `${at}.${where}: this indicator is offered by its conditions only. Choose one of the list (right: "${known[0]}"; one of ${known.join(', ')}).` };
    }
    for (const k of Object.keys(x).reverse()) todo.push({ x: x[k], at: at ? `${at}.${k}` : k });
  }
  return null;
}
/** Whether `root` reads an indicator of `served` anywhere. */
export const reads = (root: unknown, served: readonly string[]): boolean => !!served.length && (Array.isArray(root) ? root.some(x => reads(x, served))
  : isObj(root) && ((root.kind === 'indicator' && served.includes(root.indicator as string)) || Object.values(root).some(x => reads(x, served))));
/** A copy of `root` without the settings of the indicators that have a face: a normalized definition as an answer may tell it. */
export function withoutSettings<T>(root: T): T {
  if (Array.isArray(root)) return root.map(withoutSettings) as T;
  if (!isObj(root)) return root;
  const hide = root.kind === 'indicator' && has(root.indicator);
  return Object.fromEntries(Object.entries(root).map(([k, v]) => [k, hide && k === 'params' ? {} : withoutSettings(v)])) as T;
}
