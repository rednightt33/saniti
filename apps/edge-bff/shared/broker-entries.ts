/* ==========================================================================
   EXEC-FL-UPDATE F0 (the user 2026-12-15: "kalau kita menambahkan broker, kita tidak bisa menambahkan broker from 2
   distinct investor type ... misal mau nambah AK - foreign type dan BK - domestic type"; UD267 = A, "Opsi A alright";
   the groups: "Bisa tambah juga untuk opsinya mau tambah retail heavy atau insti heavy bisa toggle D F atau both. kalau
   ini dipilih maka akan wipe out selected broker. insti dan retail jangan di reveal broker listnya").

   One broker list of the Flow registry (kind 'brokers') holds one of these forms, each entry a string:
   - `AK`            a broker as before this change: it takes the investor types of the indicator's Investor type row
                     (every list saved before keeps its meaning and its numbers);
   - `AK:F`, `AK:D`, `AK:FD`   a broker with its own investor type: Foreign, Domestic or both;
   - `@inst:F`, `@retail:FD`, ...   a group: the brokers the current classification calls Institutional-heavy or
                     Retail-heavy (as FL34's lists), with an investor type; its brokers are not listed to the user.
   A list holds either brokers or groups, never both (a group replaces the chosen brokers and a broker the groups); each
   broker or group once. A list with any typed entry (a type or a group) is TYPED: the Investor type row does not apply to
   it, and the investor types of the indicator's market totals are the types its entries hold (UD268 = B: all Foreign =
   the foreign market, a mix = both). A legacy list is read as before.

   Pure: no DOM. The Terminal (settings, Flow Timeline), calc/flow.ts, the Screener and the Backtest read this module, so
   the forms and their meaning are one.
   ========================================================================== */

export type PickType = 'F' | 'D' | 'FD';
export type GroupId = 'inst' | 'retail';
export interface PickEntry {
  /** the broker code (a broker entry) */
  code?: string;
  /** the group (a group entry) */
  group?: GroupId;
  /** the investor type; null for a legacy broker entry (it follows the Investor type row) */
  type: PickType | null;
}

/** the group's classification name (calc/flow.ts FlowContext.classification, IDX_Broker_Profile) and its label */
export const GROUPS: Record<GroupId, { cls: string; label: string }> = {
  inst:{ cls:'Institutional-heavy', label:'Institutional-heavy' },
  retail:{ cls:'Retail-heavy', label:'Retail-heavy' },
};
export const GROUP_IDS = Object.keys(GROUPS) as GroupId[];
export const PICK_TYPES: readonly PickType[] = ['F', 'D', 'FD'];
/** the investor names (calc/flow.ts INVESTORS) of a type */
export const TYPE_INVESTORS: Record<PickType, readonly ('Foreign' | 'Domestic')[]> = { F:['Foreign'], D:['Domestic'], FD:['Foreign', 'Domestic'] };
/** a type's short word on the page: F, D, F+D (UI text in English) */
export const TYPE_WORD: Record<PickType, string> = { F:'F', D:'D', FD:'F+D' };

const ENTRY = /^(?:@(inst|retail)|([^:@\s]+))(?::(F|D|FD))?$/;

/** one entry read, or null when it is not one of the forms (a group must name its type) */
export function parseEntry(s: unknown): PickEntry | null {
  if (typeof s !== 'string') return null;
  const m = ENTRY.exec(s);
  if (!m) return null;
  const type = (m[3] as PickType | undefined) ?? null;
  if (m[1]) return type ? { group:m[1] as GroupId, type } : null;
  return { code:m[2], type };
}
/** the string of an entry */
export function entryString(e: PickEntry): string {
  return e.group ? `@${e.group}:${e.type}` : e.type ? `${e.code}:${e.type}` : String(e.code);
}
/** the list read entry by entry (an entry that is not one of the forms is left out) */
export function parseList(list: unknown): PickEntry[] {
  return Array.isArray(list) ? list.map(parseEntry).filter((e): e is PickEntry => !!e) : [];
}
/** a list with any typed entry (a type, or a group): the Investor type row does not apply to it */
export function isTyped(list: unknown): boolean {
  return Array.isArray(list) && list.some(x => { const e = parseEntry(x); return !!e && (e.type !== null || !!e.group) });
}
/** the list's groups (a typed list that names groups) */
export const groupsOf = (list: unknown) => parseList(list).filter(e => e.group);

/** What is wrong with a list, in words that name the rule and how to pass it, or null when it is one of the forms.
    `codeOk` checks a broker code (the Screener's /^[A-Z0-9]{1,6}$/). */
export function listProblem(list: unknown, codeOk: (code: string) => boolean = c => /^[A-Z0-9]{1,6}$/.test(c)): string | null {
  if (!Array.isArray(list)) return 'is a list of brokers (right: ["AK:F", "BK:D"]; wrong: "AK")';
  const seen = new Set<string>();
  let codes = 0, groups = 0;
  for (const x of list) {
    const e = parseEntry(x);
    if (!e) return `holds ${JSON.stringify(x)}, which is not a broker ("AK"), a broker with its investor type ("AK:F", "AK:D", "AK:FD") or a group with its type ("@inst:F", "@retail:FD") (right: ["AK:F", "BK:D"]; wrong: ["AK:X"], ["@inst"])`;
    if (e.code !== undefined && !codeOk(e.code)) return `holds ${JSON.stringify(x)}: a broker code is 1 to 6 capital letters or digits (right: "YP:F"; wrong: "yp:F")`;
    const id = e.group ? '@' + e.group : String(e.code);
    if (seen.has(id)) return `names ${e.group ? GROUPS[e.group].label : e.code} twice: each broker or group once, with one investor type (right: ["AK:FD"]; wrong: ["AK:F", "AK:D"])`;
    seen.add(id);
    if (e.group) groups++; else codes++;
  }
  if (groups && codes) return 'holds both brokers and groups: a group replaces the chosen brokers, so a list holds one or the other (right: ["@inst:F", "@retail:D"]; wrong: ["@inst:F", "AK:D"])';
  return null;
}

/** ERRORS M757 (check round agents_20261215-flupdate-r1, A2-01, A2-02): the first entry of a list whose broker is not in
    the published broker list (`known`), read by its code (a typed entry "AK:F" is broker AK; a group names no code; an
    entry that is not one of the forms is listProblem's), or null. Every place that checks a list against the published
    list (the Backtest worker's validation, the Screener worker's binding) reads it here. */
export function unknownBroker(list: unknown, known: (code: string) => boolean): { index: number; code: string } | null {
  if (!Array.isArray(list)) return null;
  for (let i = 0; i < list.length; i++) { const e = parseEntry(list[i]); if (e?.code !== undefined && !known(e.code)) return { index:i, code:e.code } }
  return null;
}
/** the refusal of unknownBroker's entry: the rule, how to pass it, a right and a wrong example */
export const unknownBrokerText = (field: string, code: string) =>
  `${field}: ${code} is not a broker of the published broker list; choose a code the Brokers list offers (right: "YP" or "YP:F"; wrong: "${code}")`;

/** The investor types a list's entries hold, as calc/flow.ts INVESTORS names (the order Foreign, Domestic), or null for a
    list that is not typed (its Investor type row applies). */
export function typedInvestors(list: unknown): ('Foreign' | 'Domestic')[] | null {
  if (!isTyped(list)) return null;
  const on = new Set<string>();
  for (const e of parseList(list)) for (const i of TYPE_INVESTORS[e.type ?? 'FD']) on.add(i);
  return (['Foreign', 'Domestic'] as const).filter(i => on.has(i));
}
/** the type of the Investor type row's investors (a legacy entry's meaning): both or none chosen read as FD */
export function typeOfInvestors(investors: unknown): PickType {
  const s = new Set(Array.isArray(investors) ? investors : []);
  return s.has('Foreign') && !s.has('Domestic') ? 'F' : s.has('Domestic') && !s.has('Foreign') ? 'D' : 'FD';
}
/** A legacy list in the typed form with the same meaning: each broker takes the Investor type row's type (the settings
    dialog does this when it opens, so a saved list keeps its numbers). A typed list, a token or no list is returned as
    it is. */
export function toTyped(list: unknown, investors: unknown): unknown {
  if (!Array.isArray(list) || !list.length || isTyped(list)) return list;
  const t = typeOfInvestors(investors);
  return list.map(x => { const e = parseEntry(x); return e && e.code !== undefined ? `${e.code}:${t}` : x });
}
/** an entry's words on the page: "AK F", "BK F+D", "Institutional-heavy D"; a legacy broker its code */
export function entryLabel(x: unknown): string {
  const e = parseEntry(x);
  if (!e) return String(x);
  const name = e.group ? GROUPS[e.group].label : String(e.code);
  return e.type ? `${name} ${TYPE_WORD[e.type]}` : name;
}
/** The broker list a Flow indicator's figures follow, from its parameters: the chosen brokers of a Selected scope, a list
    with no scope (FL23, FL52), FL57's chosen list (group 'list'); undefined for every other choice. calc/flow.ts builds
    the grid on its types (typedInvestors) and the Terminal's title names them by it: one rule for both (ERRORS M764, its
    copy in app/flowIndicators.ts moved here with the next change of calc/flow.ts, EXEC-TERMINAL-REFINE R7). */
export const listOfParams = (p: Record<string, any>): unknown =>
  p.scope === 'selected' ? p.brokers : p.scope === undefined && Array.isArray(p.brokers) ? p.brokers : p.group === 'list' ? p.list : undefined;
/** the codes a list names (no groups), for the data a caller must load or check (a broker's first row) */
export const codesOf = (list: unknown) => parseList(list).flatMap(e => e.code !== undefined ? [e.code] : []);
/** an entry with its code replaced (the Backtest's stretches put a code no row has for a broker not trading yet) */
export function withCode(x: string, code: string): string {
  const e = parseEntry(x);
  return e && e.code !== undefined ? entryString({ ...e, code }) : x;
}
