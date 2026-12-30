/* EXEC-CHART-PATTERNS T-R1 and T-R2 (the user 2026-12-18: CP73 A "yes", then "yes" to "an unticked type leaves the drawing
   AND the outputs" and to "Direction replaced by the quick choice All · Bullish · Bearish · None"; T-R2 "bisa tambahkan
   yang achieve dan yang fail filter dan all di settingsnya nanti?", mockup v2 verification/pattern_scan/
   mockup_i68_settings_v2.html "Ok"). Two kinds of registry parameter the settings dialog draws from the registry alone
   (data/indRegistry.json), so the Terminal's code names no indicator:

   - type "types": a list of ticks, grouped (`groups`: each a `label` and its `rows`, a row one type per column of `cols`,
     null where a column has none), each type named by `names`. Its value is the list of the types left UNticked (the
     default `[]`: everything ticked), so a type a newer engine adds is ticked for everyone. Its title in the legend is
     "N of M" (the ticked ones of the list). The quick choice ticks every type, the types of one column, or none.
   - `title_omit` on any parameter: the value its title leaves out of the legend (the Status "All").

   `was` on a parameter: what a choice of an older version of the registry means now ({k, v, set}: an entry saved with
   parameter k at value v takes the values of `set`, those it does not hold yet; k itself is then dropped unless it is
   still a parameter, whose value `set` gives). migrateParams applies them where a saved entry is read (app/indicators.ts
   dropStale: a saved chart, an import, a preset). */

export interface TypeCol { label: string; dir?: string }
export interface TypeGroup { label: string; rows: (string | null)[][] }
export interface WasRule { k: string; v: unknown; set: Record<string, unknown> }
export interface RegParam { k: string; type: string; def?: unknown; cols?: TypeCol[]; groups?: TypeGroup[]; names?: Record<string, string>; title_omit?: unknown; was?: WasRule[]; /** its key before: a layout saved then keeps its number */ renamed?: string }

/** every type of a "types" parameter, in the dialog's order (group by group, row by row, column by column) */
export const typesOf = (q: Pick<RegParam, 'groups'>): string[] => (q.groups || []).flatMap(g => g.rows.flat().filter((t): t is string => typeof t === 'string'));
/** the types of column c */
export const columnOf = (q: Pick<RegParam, 'groups'>, c: number): string[] => (q.groups || []).flatMap(g => g.rows.map(r => r[c]).filter((t): t is string => typeof t === 'string'));
/** the value as a set of the unticked types this list knows (a type the list no longer holds is ignored) */
export function hiddenSet(q: Pick<RegParam, 'groups'>, v: unknown): Set<string> {
  const all = new Set(typesOf(q));
  return new Set(Array.isArray(v) ? v.filter((t): t is string => typeof t === 'string' && all.has(t)) : []);
}
/** how many of the list's types are ticked */
export const shownCount = (q: Pick<RegParam, 'groups'>, v: unknown) => typesOf(q).length - hiddenSet(q, v).size;

/** the quick choices of a "types" parameter: All, one per column (its label), None */
export const quickChoices = (q: Pick<RegParam, 'cols'>): { id: string; label: string }[] =>
  [{ id: 'all', label: 'All' }, ...(q.cols || []).map((c, i) => ({ id: 'col' + i, label: c.label })), { id: 'none', label: 'None' }];
/** the value a quick choice gives (the unticked types) */
export function quickValue(q: Pick<RegParam, 'groups' | 'cols'>, id: string): string[] {
  if (id === 'all') return [];
  const all = typesOf(q);
  if (id === 'none') return all;
  const c = Number(id.replace(/^col/, '')), keep = new Set(columnOf(q, c));
  return all.filter(t => !keep.has(t));
}
/** the quick choice the value is (the one pressed in the dialog), or '' when it is none of them */
export function quickOf(q: Pick<RegParam, 'groups' | 'cols'>, v: unknown): string {
  const h = hiddenSet(q, v), same = (x: string[]) => x.length === h.size && x.every(t => h.has(t));
  return quickChoices(q).find(c => same(quickValue(q, c.id)))?.id ?? '';
}
/** a group's tick: every type ticked, none, or some (the dialog's mixed box) */
export function groupState(g: TypeGroup, hidden: Set<string>): 'all' | 'none' | 'some' {
  const ts = g.rows.flat().filter((t): t is string => typeof t === 'string'), off = ts.filter(t => hidden.has(t)).length;
  return off === 0 ? 'all' : off === ts.length ? 'none' : 'some';
}
/** the value after a type or a group is ticked (on) or unticked; a new array, the list's order */
export function setTypes(q: Pick<RegParam, 'groups'>, v: unknown, types: string[], on: boolean): string[] {
  const h = hiddenSet(q, v);
  for (const t of types) { if (on) h.delete(t); else h.add(t) }
  return typesOf(q).filter(t => h.has(t));
}

/** a parameter's word in the indicator's title: "N of M" for a "types" list, nothing for its `title_omit` value */
export function titleValue(q: RegParam, v: unknown): string | number | null | undefined {
  if (q.type === 'types') return `${shownCount(q, v)} of ${typesOf(q).length}`;
  if (q.title_omit !== undefined && v === q.title_omit) return '';
  return v as string | number | null | undefined;
}

/** a saved entry's parameters with the registry's `was` rules applied (see above); the object is not changed */
export function migrateParams(params: Record<string, unknown> | null | undefined, reg: readonly RegParam[] | null | undefined): Record<string, unknown> {
  const p: Record<string, unknown> = { ...(params || {}) }, list = Array.isArray(reg) ? reg : [];
  for (const q of list) if (q.renamed && q.renamed in p && !list.some(x => x.k === q.renamed)) { if (!(q.k in p)) p[q.k] = p[q.renamed]; delete p[q.renamed] }      // the number saved under the setting's old name
  const rules = list.flatMap(q => q.was || []);
  if (!rules.length) return p;
  const saved = { ...p }, own = new Set(list.map(q => q.k));
  for (const w of rules) {
    if (!(w.k in saved) || saved[w.k] !== w.v) continue;
    for (const [k, v] of Object.entries(w.set)) if (k === w.k || !(k in saved)) p[k] = Array.isArray(v) ? [...v] : v;
    if (!own.has(w.k)) delete p[w.k];
  }
  return p;
}
