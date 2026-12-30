/* EXEC-INDICATOR-BOARD stage 4 (the user 2026-12-29: "boleh", to "menyimpan kolom dan setting di akunmu"): the table a person made, kept for their account. The page keeps it in one localStorage
   key of the storage registry (shared/edge-session.ts STORAGE: `user`, `sync`, `merge`); the shell copies it to the account (/api/v1/preferences) and back on every device, and what it writes
   here reaches the page as a `storage` event. Written with the first change, so a table nobody changed follows the first one of the page (model.ts FIRST).

   The value is a list of items with an id: the table's own (`table`), a ticker (`t:…`) and a column each, in their order. Two devices open at once each change their own copy; the shell puts the
   two together item by item (mergeById), so a column changed on one is not lost to a ticker added on the other. */
import { isInstrumentCode } from '../../../shared/instrument-code.ts';
import type { SortKey } from '../../../shared/table-sort.ts';
import { COLUMNS, figuresOf, type Params } from '../../../terminal/src/app/lab/board/columns.ts';
import { type Field, fieldsOf } from '../../../terminal/src/app/lab/board/words.ts';
import { type Also, alsoColumn, column, type Column, type Ink, type Rule, TFS, VIEW } from './model.ts';

export const BOARD_KEY = 'edge.board';
/** app/preferences.py VALUE_BYTES: a larger value is not taken by the account */
export const MOST_BYTES = 65536;
/** `aside`: columns this version of the page cannot read (an indicator it does not have): kept as they are and written back, never dropped in silence */
export interface Kept { tickers: string[]; columns: Column[]; keys: SortKey[]; last: boolean; aside: unknown[] }
type Item = Record<string, any> & { id: string };

const same = (a: unknown, b: unknown) => JSON.stringify(a) === JSON.stringify(b), RULE = ['side', 'up', 'down', 'also', 'keep'] as const, ID = /^[a-z][a-z0-9]{0,15}$/;
/** a ticker's own settings: what is not as in the column, which stands beside it */
const own = (c: Column, r: Rule): Item[string] => { const p = Object.fromEntries(Object.entries(r.p).filter(([k, v]) => !same(v, c.p[k]))); return { ...(Object.keys(p).length ? { p } : {}), ...Object.fromEntries(RULE.filter(k => !same(r[k], c[k])).map(k => [k, r[k]])) } };
export const pack = (s: Kept): Item[] => [{ id: 'table', last: s.last, keys: s.keys }, ...s.tickers.map(t => ({ id: `t:${t}` })),
  ...s.columns.map(c => ({ id: c.u, key: c.key, k: c.k, tf: c.tf, p: c.p, side: c.side, up: c.up, down: c.down, keep: c.keep, ...(c.also.length ? { also: c.also } : {}), ...(c.only ? { only: c.only } : {}), ...(Object.keys(c.own).length ? { own: Object.fromEntries(Object.entries(c.own).map(([t, r]) => [t, own(c, r)])) } : {}) })), ...s.aside as Item[]];

const fits = (f: Field, v: unknown): boolean => f.kind === 'switch' ? typeof v === 'boolean' : f.kind === 'choice' ? f.opts.some(([o]) => o === v) : typeof v === 'number' && v >= f.min && v <= f.max && (f.kind !== 'whole' || Number.isInteger(v));
/** the settings that are the indicator's and stand in their bounds; one that is missing or is not takes `rest`'s */
const params = (key: string, raw: any, rest: Params): Params => Object.fromEntries(fieldsOf(key).map(f => [f.k, raw && fits(f, raw[f.k]) ? raw[f.k] : rest[f.k]]));
const isAlso = (w: any): w is Also => !!w && COLUMNS.includes(w.key) && TFS.includes(w.tf) && ['high', 'low'].includes(w.side) && typeof w.n === 'number' && w.n >= 50 && w.n < 100 && figuresOf(w.key, alsoColumn(w).p).some(f => f.k === w.k);
const side = (v: any, or: Rule['side']): Rule['side'] => ['high', 'low', 'both'].includes(v) ? v : or, ink = (v: any, or: Ink): Ink => ['g', 'r', 'a', 'v'].includes(v) ? v : or, keep = (v: any, or: number) => Number.isInteger(v) && v >= 0 ? v : or, also = (v: any, or: Also[]): Also[] => structuredClone(Array.isArray(v) ? v : or);
/** a column as it was kept; null: this version of the page cannot say what it showed (its indicator, its candles or a condition of it) */
function columnOf(o: Item): Column | null {
  if (!COLUMNS.includes(o.key) || !TFS.includes(o.tf) || [o, ...Object.values(o.own ?? {})].some((r: any) => r?.also !== undefined && !(Array.isArray(r.also) && r.also.every(isAlso)))) return null;
  const first = column(o.key, o.k, o.tf), p = params(o.key, o.p, first.p), c: Column = { ...column(o.key, o.k, o.tf, p, Array.isArray(o.only) ? o.only.filter(isInstrumentCode) : null), u: o.id }; Object.assign(c, { side: side(o.side, c.side), up: ink(o.up, c.up), down: ink(o.down, c.down), also: also(o.also, []), keep: keep(o.keep, c.keep) });
  for (const [t, r] of Object.entries(o.own ?? {}) as [string, any][]) if (isInstrumentCode(t) && r) c.own[t] = { p: Object.fromEntries(Object.entries(params(o.key, r.p, c.p)).filter(([k]) => !VIEW.has(k))), side: side(r.side, c.side), up: ink(r.up, c.up), down: ink(r.down, c.down), also: also(r.also, c.also), keep: keep(r.keep, c.keep) };
  return c;
}
/** null: nothing is kept, or not in this form */
export function unpack(text: string | null): Kept | null {
  let L: unknown; try { L = JSON.parse(text ?? 'null') } catch { return null } if (!Array.isArray(L)) return null; const out: Kept = { tickers: [], columns: [], keys: [], last: false, aside: [] }, ids = new Set<string>();
  for (const o of L as Item[]) {
    if (!o || typeof o !== 'object' || typeof o.id !== 'string' || ids.has(o.id)) continue; ids.add(o.id);
    if (o.id === 'table') { out.last = o.last === true; out.keys = (Array.isArray(o.keys) ? o.keys : []).filter((q: any) => typeof q?.k === 'string' && Math.abs(q.dir) === 1).map((q: any) => ({ k: q.k, dir: q.dir })) } else if (o.id.startsWith('t:')) { if (isInstrumentCode(o.id.slice(2))) out.tickers.push(o.id.slice(2)) }
    else { const c = ID.test(o.id) ? columnOf(o) : null; if (c) out.columns.push(c); else out.aside.push(o) }
  }
  return out;
}

/** `changed`: another tab or device wrote it, or it was cleared with a sign-out */
export function boardStore(changed: () => void) {
  const read = () => { try { return localStorage.getItem(BOARD_KEY) } catch { return null /* storage off: none kept */ } }; let text = read();
  addEventListener('storage', e => { if (e.key !== BOARD_KEY && e.key !== null) return; const now = read(); if (now !== text) { text = now; changed() } });
  return { get: () => unpack(text),
    /** answers what a person has to know when it is not kept for the account, else '' */
    put(s: Kept): string {
      const now = JSON.stringify(pack(s)); if (now !== text) { try { localStorage.setItem(BOARD_KEY, now); text = now } catch { return 'This browser keeps no settings, so the table goes back to how it was when the page is loaded again.' } }
      return new TextEncoder().encode(JSON.stringify(now)).length > MOST_BYTES ? 'This table is larger than your account keeps (64 KB), so its changes stay in this browser. Fewer columns or own settings make it fit.' : '';
    } };
}
