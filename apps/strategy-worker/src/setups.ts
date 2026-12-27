/* setups.json read and checked: a setup is data (README.md "A setup"). A file the engine cannot run stops the start with a
   message that names the setup and the field; nothing is guessed. */
import fs from 'node:fs';
import { TF_S } from './bars.ts';
import type { KindSpec } from './kinds.ts';

export type Side = 'long' | 'short';
export interface StepSpec { kind: string; tf: string; same_candle?: boolean; early?: boolean; [k: string]: unknown }
/** a condition: one step, or `any` of several chains of steps, each chain in its order */
export type CondSpec = StepSpec | { any: StepSpec[][] };
export interface StopSpec { from: 'since_first' | 'hours'; hours?: number; min_pct: number; max_pct: number; close_tf: string; emergency_r: number | null; overshoot: number }
export type TargetSpec = { r: number } | { atr: number; tf: string; length: number } | null;
export interface Backtest { trades: number; win_rate: number; avg_win: number; avg_loss: number; expectancy: number; profit_factor: number }
export interface Setup { id: string; name: string; version: number; side: Side; order: 'sequence' | 'together'; standby_hours?: number; hold_hours: number;
  conditions: CondSpec[]; stop: StopSpec; target: TargetSpec; backtest: Backtest | null; paper: { risk_pct: number; max_leverage: number } }
export interface Watch { ticker: string; setups: string[] }
export interface Book { setups: Setup[]; watch: Watch[] }
export const chainsOf = (c: CondSpec): StepSpec[][] => 'any' in c ? (c as { any: StepSpec[][] }).any : [[c as StepSpec]];

const ID = /^[a-z][a-z0-9_]{0,39}$/, TICKER = /^[A-Z][A-Z0-9]{1,11}:[A-Z0-9]{1,12}$/;
/** what any step may say, beside its kind's own fields */
const STEP_FIELDS = new Set(['kind', 'tf', 'same_candle', 'early']);
/** `kinds`: the condition kinds that exist and their fields (kinds.ts KIND_SPECS) */
export function readBook(doc: unknown, kinds: Readonly<Record<string, KindSpec>>): Book {
  const d = doc as Book, ids = new Set<string>();
  const fail = (at: string, why: string): never => { throw new Error(`setups.json, ${at}: ${why}`) };
  const pos = (v: unknown, at: string, what: string) => { if (typeof v !== 'number' || !Number.isFinite(v) || v <= 0) fail(at, `${what} must be a number over 0.`) };
  const tf = (v: unknown, at: string, what: string) => { if (typeof v !== 'string' || !(v in TF_S)) fail(at, `${what} must be one of ${Object.keys(TF_S).join(', ')}.`) };
  if (!Array.isArray(d?.setups) || !Array.isArray(d?.watch)) fail('the file', 'it holds the lists setups and watch.');
  for (const s of d.setups) {
    const at = `setup ${JSON.stringify(s?.id ?? null)}`;
    if (typeof s?.id !== 'string' || !ID.test(s.id)) fail(at, 'id is lower-case letters, digits and _, for example merah_a.');
    if (ids.has(s.id)) fail(at, 'the id is used twice.');
    ids.add(s.id);
    if (typeof s.name !== 'string' || !s.name || s.name.length > 40) fail(at, 'name is 1 to 40 characters.');
    if (!Number.isSafeInteger(s.version) || s.version < 1) fail(at, 'version is a whole number from 1.');
    if (s.side !== 'long' && s.side !== 'short') fail(at, 'side is long or short.');
    if (s.order !== 'sequence' && s.order !== 'together') fail(at, 'order is sequence (one after another) or together (all at once).');
    if (s.order === 'sequence') pos(s.standby_hours, at, 'standby_hours');
    pos(s.hold_hours, at, 'hold_hours');
    if (!Array.isArray(s.conditions) || s.conditions.length < 2 || s.conditions.length > 8) fail(at, 'conditions holds 2 to 8 conditions.');
    s.conditions.forEach((c, k) => {
      const chains = chainsOf(c), here = `${at}, condition ${k + 1}`;
      if (!Array.isArray(chains) || !chains.length || chains.some(x => !Array.isArray(x) || !x.length)) fail(here, 'any holds lists of steps, for example [[{...}], [{...}, {...}]].');
      if (s.order === 'together' && (chains.length > 1 || chains[0].length > 1)) fail(here, 'a setup whose conditions hold together takes one step per condition.');
      if (k === 0 && s.order === 'sequence' && (chains.length > 1 || chains[0].length > 1 || !Number.isSafeInteger(chains[0][0].at_least) || !Number.isSafeInteger(chains[0][0].gap)))
        fail(here, 'the first condition of a sequence opens the standby: one step with at_least and gap (whole numbers).');
      for (const x of chains.flat()) {
        const spec = Object.hasOwn(kinds, x?.kind) ? kinds[x.kind] : fail(here, `kind ${JSON.stringify(x?.kind)} does not exist (${Object.keys(kinds).join(', ')}).`); tf(x.tf, here, 'tf');
        const opener = s.order === 'sequence' && k === 0;
        if (opener && !spec.opens) fail(here, `a ${x.kind} cannot open a standby (${Object.keys(kinds).filter(q => kinds[q].opens).join(', ')}).`);
        const names = Object.keys(spec.fields), known = new Set(names.map(q => q.replace('?', '')));
        for (const q of names) { const key = q.replace('?', ''), v = x[key]; if (v === undefined ? !q.endsWith('?') : !spec.fields[q].ok(v)) fail(here, `${key} of ${x.kind} is ${spec.fields[q].says}${v === undefined ? '; it is missing' : `, not ${JSON.stringify(v)}`}.`) }
        for (const q of Object.keys(x)) if (!known.has(q) && !STEP_FIELDS.has(q)) fail(here, `${x.kind} has no field ${JSON.stringify(q)} (${[...known].join(', ')}).`);
        for (const q of ['same_candle', 'early'] as const) if (x[q] !== undefined && (typeof x[q] !== 'boolean' || s.order !== 'sequence' || k === 0)) fail(here, `${q} is true or false, on a condition after the first one of a sequence.`);
        if (!opener && (x.at_least !== undefined || x.gap !== undefined)) fail(here, 'at_least and gap belong to the first condition of a sequence.');
      }
    });
    const p = s.stop, st = `${at}, stop`;
    if (p?.from !== 'since_first' && p?.from !== 'hours') fail(st, 'from is since_first (the extreme price since the first event) or hours.');
    if (p.from === 'since_first' && s.order !== 'sequence') fail(st, 'since_first needs a sequence; use from hours with hours.');
    if (p.from === 'hours' && s.order === 'sequence') fail(st, 'a sequence takes its stop since its first event: from since_first.');
    if (p.from === 'hours') pos(p.hours, st, 'hours'); else if (p.hours !== undefined) fail(st, 'hours belongs to from hours.');
    pos(p.min_pct, st, 'min_pct'); pos(p.max_pct, st, 'max_pct'); if (p.max_pct < p.min_pct) fail(st, 'max_pct is at least min_pct.'); pos(p.overshoot, st, 'overshoot'); tf(p.close_tf, st, 'close_tf');
    if (p.emergency_r !== null) { pos(p.emergency_r, st, 'emergency_r'); if ((p.emergency_r as number) <= 1) fail(st, 'emergency_r lies beyond the stop: over 1, or null for none.') }
    if (s.target !== null) { if ('r' in s.target) pos(s.target.r, `${at}, target`, 'r'); else { pos(s.target?.atr, `${at}, target`, 'atr'); pos(s.target.length, `${at}, target`, 'length'); tf(s.target.tf, `${at}, target`, 'tf') } }
    pos(s.paper?.risk_pct, `${at}, paper`, 'risk_pct'); pos(s.paper.max_leverage, `${at}, paper`, 'max_leverage');
    s.backtest ??= null;
  }
  const seen = new Set<string>();
  for (const w of d.watch) {
    const at = `watch ${JSON.stringify(w?.ticker ?? null)}`;
    if (typeof w?.ticker !== 'string' || !TICKER.test(w.ticker)) fail(at, 'ticker is an asset code such as CRYPTO:HYPE (an IDX stock closes at night: a standby in hours has no meaning there yet).');
    if (seen.has(w.ticker)) fail(at, 'the ticker is listed twice.');
    seen.add(w.ticker);
    if (!Array.isArray(w.setups) || !w.setups.length) fail(at, 'setups names at least one setup.');
    for (const id of w.setups) if (!ids.has(id)) fail(at, `setup ${JSON.stringify(id)} does not exist.`);
    if (new Set(w.setups).size !== w.setups.length) fail(at, 'a setup is named twice.');
  }
  return { setups: d.setups, watch: d.watch };
}
export const loadBook = (kinds: Readonly<Record<string, KindSpec>>, file: URL | string = new URL('../setups.json', import.meta.url)): Book => readBook(JSON.parse(fs.readFileSync(file, 'utf8')), kinds);
