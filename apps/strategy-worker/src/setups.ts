/* setups.json read and checked: a setup is data (README.md "A setup"). A file the engine cannot run stops the start with a
   message that names the setup and the field; nothing is guessed. */
import fs from 'node:fs';
import { TF_S } from './bars.ts';
import type { KindSpec } from './kinds.ts';

export type Side = 'long' | 'short';
export interface StepSpec { kind: string; tf: string; same_candle?: boolean; early?: boolean; active?: boolean; [k: string]: unknown }
/** a condition: one step, or `any` of several chains of steps, each chain in its order */
export type CondSpec = StepSpec | { any: StepSpec[][] };
export interface StopSpec { from: 'since_first' | 'hours'; hours?: number; min_pct: number; max_pct: number; close_tf: string; emergency_r: number | null; overshoot: number }
export type TargetSpec = { r: number } | { atr: number; tf: string; length: number } | null;
export interface Backtest { trades: number; win_rate: number; avg_win: number; avg_loss: number; expectancy: number; profit_factor: number }
export interface Setup { id: string; name: string; version: number; side: Side; order: 'sequence' | 'together'; standby_hours?: number; wait_hours?: number; hold_hours: number;
  conditions: CondSpec[]; stop: StopSpec; target: TargetSpec; backtest: Backtest | null; paper: { risk_pct: number; max_leverage: number } }
export interface Watch { ticker: string; setups: string[] }
export interface Book { setups: Setup[]; watch: Watch[] }
/** a condition that must hold on the signal's own candle, beside the triggers that come in order (UD991, the user 2026-12-28: "ada yg kondisinya yg penting aktif ada kondisi harus trigger berurutan") */
export const isActive = (c: CondSpec): boolean => !('any' in c) && (c as StepSpec).active === true;
export const chainsOf = (c: CondSpec): StepSpec[][] => 'any' in c ? (c as { any: StepSpec[][] }).any : [[c as StepSpec]];

const ID = /^[a-z][a-z0-9_]{0,39}$/, TICKER = /^[A-Z][A-Z0-9]{1,11}:[A-Z0-9]{1,12}$/;
/** what any step may say, beside its kind's own fields */
const SETUP_FIELDS = ['id', 'name', 'version', 'side', 'order', 'standby_hours', 'wait_hours', 'hold_hours', 'conditions', 'stop', 'target', 'paper', 'backtest'], STOP_FIELDS = ['from', 'hours', 'min_pct', 'max_pct', 'close_tf', 'emergency_r', 'overshoot'], BACKTEST = ['trades', 'win_rate', 'avg_win', 'avg_loss', 'expectancy', 'profit_factor'];
/** the first settings of a setup's paper trades lie inside what the page takes (app/strategy.py LIMITS; tests/setups.test.ts reads them there) */
export const PAPER: Readonly<Record<string, readonly [number, number]>> = { risk_pct: [.1, 10], max_leverage: [1, 20] };
/** the published candles are this month's and the last one's: at least this many days (asset-publisher) */
export const HELD_DAYS = 28;
const STEP_FIELDS = new Set(['kind', 'tf', 'same_candle', 'early', 'active']), OPENER_FIELDS = new Set(['at_least', 'gap']);
/** `kinds`: the condition kinds that exist and their fields (kinds.ts KIND_SPECS) */
export function readBook(doc: unknown, kinds: Readonly<Record<string, KindSpec>>): Book {
  const d = doc as Book, ids = new Set<string>();
  const fail = (at: string, why: string): never => { throw new Error(`setups.json, ${at}: ${why}`) };
  const pos = (v: unknown, at: string, what: string) => { if (typeof v !== 'number' || !Number.isFinite(v) || v <= 0) fail(at, `${what} must be a number over 0.`) };
  const tf = (v: unknown, at: string, what: string) => { if (typeof v !== 'string' || !Object.hasOwn(TF_S, v)) fail(at, `${what} must be one of ${Object.keys(TF_S).join(', ')}.`) };
  const only = (v: object, at: string, names: readonly string[]) => { for (const q of Object.keys(v)) if (!names.includes(q)) fail(at, `it has no field ${JSON.stringify(q)} (${names.join(', ')}).`) }, thing = (v: unknown): v is Record<string, unknown> => !!v && typeof v === 'object' && !Array.isArray(v);
  if (!Array.isArray(d?.setups) || !Array.isArray(d?.watch)) fail('the file', 'it holds the lists setups and watch.');
  for (const s of d.setups) {
    const at = `setup ${JSON.stringify(s?.id ?? null)}`;
    if (typeof s?.id !== 'string' || !ID.test(s.id)) fail(at, 'id is lower-case letters, digits and _, for example merah_a.');
    if (ids.has(s.id)) fail(at, 'the id is used twice.');
    ids.add(s.id); only(s, at, SETUP_FIELDS);
    if (typeof s.name !== 'string' || !s.name || s.name.length > 40) fail(at, 'name is 1 to 40 characters.');
    if (!Number.isSafeInteger(s.version) || s.version < 1) fail(at, 'version is a whole number from 1.');
    if (s.side !== 'long' && s.side !== 'short') fail(at, 'side is long or short.');
    if (s.order !== 'sequence' && s.order !== 'together') fail(at, 'order is sequence (one after another) or together (all at once).');
    if (s.order === 'sequence') pos(s.standby_hours, at, 'standby_hours');
    pos(s.hold_hours, at, 'hold_hours');
    if (!Array.isArray(s.conditions) || s.conditions.length < 2 || s.conditions.length > 10) fail(at, 'conditions holds 2 to 10 conditions.');
    // read before what depends on it: a wrong word here is named as such
    s.conditions.forEach((c, k) => { const here = `${at}, condition ${k + 1}`; if (!thing(c)) fail(here, 'a condition is {kind, tf, ...} or {any: [...]}.'); const v = (c as StepSpec).active; if ('any' in c && Object.keys(c).length > 1) fail(here, `a condition with any takes nothing beside it, not ${Object.keys(c).filter(q => q !== 'any').join(', ')}.`); if (v !== undefined && (v !== true || s.order !== 'sequence')) fail(here, 'active is true, on a condition of a sequence (conditions that hold together are all active already).') });
    const first = s.order === 'sequence' ? s.conditions.findIndex(c => !isActive(c)) : -1, waits = s.conditions.some(isActive), second = s.conditions.findIndex((c, k) => k > first && !isActive(c));
    if (s.order === 'sequence' && first < 0) fail(at, 'a sequence has at least one trigger; a setup whose conditions must all be active is order together.');
    if (waits) pos(s.wait_hours, at, 'wait_hours (how long the active conditions are waited for after the last trigger)'); else if (s.wait_hours !== undefined) fail(at, 'wait_hours belongs to a sequence with an active condition.');
    let hours = 0, longest = '';       // the candles the slowest condition needs
    s.conditions.forEach((c, k) => {
      const chains = chainsOf(c), here = `${at}, condition ${k + 1}`;
      if (!Array.isArray(chains) || !chains.length || chains.some(x => !Array.isArray(x) || !x.length)) fail(here, 'any holds lists of steps, for example [[{...}], [{...}, {...}]].');
      if (s.order === 'together' && (chains.length > 1 || chains[0].length > 1)) fail(here, 'a setup whose conditions hold together takes one step per condition.');
      const count = (v: unknown, a: number) => Number.isSafeInteger(v) && (v as number) >= a && (v as number) <= 100;
      if (k === first && (chains.length > 1 || chains[0].length > 1 || !count(chains[0][0].at_least, 1) || !count(chains[0][0].gap, 0)))
        fail(here, 'the first trigger of a sequence opens the standby: one step with at_least (1 to 100) and gap (0 to 100).');
      for (const x of chains.flat()) {
        const spec = Object.hasOwn(kinds, x?.kind) ? kinds[x.kind] : fail(here, `kind ${JSON.stringify(x?.kind)} does not exist (${Object.keys(kinds).join(', ')}).`); tf(x.tf, here, 'tf');
        const opener = k === first;
        if (opener && (!spec.opens || x.within_hours !== undefined)) fail(here, `a ${x.kind}${spec.opens ? ' with within_hours' : ''} cannot open a standby (${Object.keys(kinds).filter(q => kinds[q].opens).join(', ')}).`);
        const names = Object.keys(spec.fields), known = new Set(names.map(q => q.replace('?', '')));
        for (const q of names) { const key = q.replace('?', ''), v = x[key]; if (v === undefined ? !q.endsWith('?') : !spec.fields[q].ok(v)) fail(here, `${key} of ${x.kind} is ${spec.fields[q].says}${v === undefined ? '; it is missing' : `, not ${JSON.stringify(v)}`}.`) }
        for (const q of Object.keys(x)) if (!known.has(q) && !STEP_FIELDS.has(q) && !(opener && OPENER_FIELDS.has(q))) fail(here, `${x.kind} has no field ${JSON.stringify(q)} (${[...known].join(', ')}).`);
        const back = ((spec.history?.(x) ?? 2) * TF_S[x.tf]) / 3600 + ((x.within_hours as number | undefined) ?? 0); if (back > hours) { hours = back; longest = `condition ${k + 1}, ${x.kind} ${x.tf}` }
        for (const q of ['same_candle', 'early'] as const) if (x[q] !== undefined && (typeof x[q] !== 'boolean' || s.order !== 'sequence' || opener || isActive(c))) fail(here, `${q} is true or false, on a trigger after the first one of a sequence.`);
        if (x.early !== undefined && k !== second) fail(here, 'early belongs to the second trigger: it may begin while the first one still gathers its events.');
        if (x.active !== undefined && 'any' in c) fail(here, 'active belongs to a condition of one step.');
      }
    });
    const need = (hours + (s.standby_hours ?? 0) + (s.wait_hours ?? 0)) / 24; if (need > HELD_DAYS) fail(at, `it needs ${Math.ceil(need)} days of candles (${longest}${s.standby_hours ? ', and its hours of waiting' : ''}); the engine holds ${HELD_DAYS} days at the start of a month.`);
    const p = s.stop, st = `${at}, stop`; if (!thing(p)) fail(st, 'it is missing.'); only(p, st, STOP_FIELDS);
    if (p?.from !== 'since_first' && p?.from !== 'hours') fail(st, 'from is since_first (the extreme price since the first event) or hours.');
    if (p.from === 'since_first' && s.order !== 'sequence') fail(st, 'since_first needs a sequence; use from hours with hours.');
    if (p.from === 'hours' && s.order === 'sequence') fail(st, 'a sequence takes its stop since its first event: from since_first.');
    if (p.from === 'hours') pos(p.hours, st, 'hours'); else if (p.hours !== undefined) fail(st, 'hours belongs to from hours.');
    pos(p.min_pct, st, 'min_pct'); pos(p.max_pct, st, 'max_pct'); if (p.max_pct < p.min_pct) fail(st, 'max_pct is at least min_pct.'); pos(p.overshoot, st, 'overshoot'); tf(p.close_tf, st, 'close_tf');
    if (p.emergency_r !== null) { pos(p.emergency_r, st, 'emergency_r'); if ((p.emergency_r as number) <= 1) fail(st, 'emergency_r lies beyond the stop: over 1, or null for none.') }
    if (s.target !== null) { if (!thing(s.target)) fail(`${at}, target`, 'it is {r}, {atr, tf, length}, or null for none.'); only(s.target, `${at}, target`, 'r' in s.target ? ['r'] : ['atr', 'tf', 'length']); if ('r' in s.target) pos(s.target.r, `${at}, target`, 'r'); else { pos(s.target?.atr, `${at}, target`, 'atr'); pos(s.target.length, `${at}, target`, 'length'); tf(s.target.tf, `${at}, target`, 'tf') } }
    const pa = `${at}, paper`, between = (v: unknown, a: number, z: number, what: string) => { if (typeof v !== 'number' || !(v >= a && v <= z)) fail(pa, `${what} is a number from ${a} to ${z}.`) };
    if (!thing(s.paper)) fail(pa, 'it is {risk_pct, max_leverage}.'); only(s.paper, pa, Object.keys(PAPER)); for (const [q, [a, z]] of Object.entries(PAPER)) between(s.paper[q as keyof typeof s.paper], a, z, q);
    s.backtest ??= null; if (s.backtest !== null) { const bt = `${at}, backtest`; if (!thing(s.backtest)) fail(bt, `it is {${BACKTEST.join(', ')}} or null.`); only(s.backtest, bt, BACKTEST); for (const q of BACKTEST) if (!Number.isFinite((s.backtest as unknown as Record<string, unknown>)[q])) fail(bt, `${q} is a number.`) }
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
