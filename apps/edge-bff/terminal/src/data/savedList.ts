/* The saved indicators of chart 1 are one list for every Terminal tab (UD438 A), and each open tab holds a copy of it. A tab
   that wrote its whole copy back took out what another tab had added since (ERRORS M1101: FL34 added in one tab, FL31 in the
   next, FL34 gone). So a tab writes only its own difference: what it added, changed or removed since its last write, on the
   list as it is stored now. Pure: strings in, strings out (an entry's JSON). */

export interface Mine {
  /** the entry as this tab has it now */
  json: string;
  /** its place in the list this tab wrote last (`held`); absent: added since */
  was?: number;
}
const parse = (s: string): any => { try { return JSON.parse(s) || {} } catch { return {} } };

/** for each entry of `held`, its place in `stored` (-1: no longer there): the same text, else the same id (pid, iid), else the
    next one of the same indicator without an id of its own (its settings were changed elsewhere) */
export function pairUp(held: readonly string[], stored: readonly string[]): number[] {
  const out = held.map(() => -1), free = new Set(stored.map((_, i) => i));
  const H = held.map(parse), S = stored.map(parse), id = (o: any) => o.iid || o.pid || null;
  const pass = (same: (h: number, s: number) => boolean) => out.forEach((at, h) => {
    if (at >= 0) return;
    for (const s of free) if (same(h, s)) { out[h] = s; free.delete(s); break }
  });
  pass((h, s) => held[h] === stored[s]);
  pass((h, s) => !!id(H[h]) && id(H[h]) === id(S[s]));
  pass((h, s) => !!H[h].def && H[h].def === S[s].def && !(id(H[h]) && id(S[s])));
  return out;
}

/** the list to store: this tab's entries in its order, an entry it left alone as the store has it now (or gone, when another tab
    removed it), and what other tabs added, each after the entry it stands after */
export function mergeSaved(held: readonly string[], mine: readonly Mine[], stored: readonly string[]): string[] {
  const at = pairUp(held, stored), known = new Set(at);
  const out: { json: string; from: number }[] = [];
  for (const m of mine) {
    if (m.was === undefined) out.push({ json:m.json, from:-1 });
    else if (m.json !== held[m.was]) out.push({ json:m.json, from:at[m.was] });
    else if (at[m.was] >= 0) out.push({ json:stored[at[m.was]], from:at[m.was] });
  }
  stored.forEach((json, i) => {
    if (known.has(i)) return;
    let k = -1;
    for (let p = i - 1; p >= 0 && k < 0; p--) k = out.findIndex(o => o.from === p);
    out.splice(k + 1, 0, { json, from:i });
  });
  return out.map(o => o.json);
}
