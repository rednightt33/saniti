/* EXEC-INDICATOR-BOARD stage 4 (the user 2026-12-29: "boleh", to "menyimpan kolom dan setting di akunmu"): the table a person made, kept for their account. The page keeps it in one localStorage
   key of the storage registry (shared/edge-session.ts STORAGE: `user`, `sync`, `merge`); the shell copies it to the account (/api/v1/preferences) and back on every device, and what it writes
   here reaches the page as a `storage` event. Written with the first change, so a table nobody changed follows the first one of the page (model.ts FIRST).

   The value is a list of items with an id: the table's own (`table`), a ticker (`t:…`) and a column each, in their order. Two devices open at once each change their own copy; the shell puts the
   two together item by item (mergeById), so a column changed on one is not lost to a ticker added on the other.

   Layouts (the user 2026-12-30: "minta opsi untuk save layout. Layout isinya table-table saja"): the first table keeps its key and is the layout Main, so nothing a person made moves, and a page
   of before still reads it. The others stand together under a second key, in the same items: a layout's own (`l…`, its name), then its table's, each id with the layout's before it (`l…/t:…`), so
   that the same joining holds for them. An item `main` holds Main's other name, or that it was deleted. Which one is open is this browser's: two screens may show two. */
import { isInstrumentCode } from '../../../shared/instrument-code.ts';
import type { SortKey } from '../../../shared/table-sort.ts';
import { COLUMNS, figuresOf, type Params } from '../../../terminal/src/app/lab/board/columns.ts';
import { type Field, fieldsOf } from '../../../terminal/src/app/lab/board/words.ts';
import { type Also, alsoColumn, column, type Column, type Form, FORMS, type Ink, type Rule, TFS, VIEW } from './model.ts';

export const BOARD_KEY = 'edge.board', LAYOUTS_KEY = 'edge.board_layouts', OPEN_KEY = 'edge.board_open', MAIN = 'main';
/** app/preferences.py VALUE_BYTES: a larger value is not taken by the account */
export const MOST_BYTES = 65536;
/** `aside`: columns this version of the page cannot read (an indicator it does not have): kept as they are and written back, never dropped in silence */
export interface Kept { tickers: string[]; columns: Column[]; keys: SortKey[]; last: boolean; aside: unknown[] }
type Item = Record<string, any> & { id: string };

const same = (a: unknown, b: unknown) => JSON.stringify(a) === JSON.stringify(b), RULE = ['side', 'up', 'down', 'also', 'keep', 'as'] as const, ID = /^[a-z][a-z0-9]{0,15}$/;
/** a ticker's own settings: what is not as in the column, which stands beside it */
const own = (c: Column, r: Rule): Item[string] => { const p = Object.fromEntries(Object.entries(r.p).filter(([k, v]) => !same(v, c.p[k]))); return { ...(Object.keys(p).length ? { p } : {}), ...Object.fromEntries(RULE.filter(k => !same(r[k], c[k])).map(k => [k, r[k]])) } };
export const pack = (s: Kept): Item[] => [{ id: 'table', last: s.last, keys: s.keys }, ...s.tickers.map(t => ({ id: `t:${t}` })),
  ...s.columns.map(c => ({ id: c.u, key: c.key, k: c.k, tf: c.tf, p: c.p, side: c.side, up: c.up, down: c.down, keep: c.keep, ...(c.as ? { as: c.as } : {}), ...(c.also.length ? { also: c.also } : {}), ...(c.only ? { only: c.only } : {}), ...(Object.keys(c.own).length ? { own: Object.fromEntries(Object.entries(c.own).map(([t, r]) => [t, own(c, r)])) } : {}) })), ...s.aside as Item[]];

const fits = (f: Field, v: unknown): boolean => f.kind === 'switch' ? typeof v === 'boolean' : f.kind === 'choice' ? f.opts.some(([o]) => o === v) : typeof v === 'number' && v >= f.min && v <= f.max && (f.kind !== 'whole' || Number.isInteger(v));
/** the settings that are the indicator's and stand in their bounds; one that is missing or is not takes `rest`'s */
const params = (key: string, raw: any, rest: Params): Params => Object.fromEntries(fieldsOf(key).map(f => [f.k, raw && fits(f, raw[f.k]) ? raw[f.k] : rest[f.k]]));
const isAlso = (w: any): w is Also => !!w && COLUMNS.includes(w.key) && TFS.includes(w.tf) && ['high', 'low'].includes(w.side) && typeof w.n === 'number' && w.n >= 50 && w.n < 100 && figuresOf(w.key, alsoColumn(w).p).some(f => f.k === w.k);
const side = (v: any, or: Rule['side']): Rule['side'] => ['high', 'low', 'both'].includes(v) ? v : or, ink = (v: any, or: Ink): Ink => ['g', 'r', 'a', 'v'].includes(v) ? v : or, keep = (v: any, or: number) => Number.isInteger(v) && v >= 0 ? v : or, also = (v: any, or: Also[]): Also[] => structuredClone(Array.isArray(v) ? v : or), form = (v: any, or: Rule['as']): Rule['as'] => v === '' || Object.hasOwn(FORMS, String(v)) ? v as Form : or;
/** a column as it was kept; null: this version of the page cannot say what it showed (its indicator, its candles or a condition of it) */
function columnOf(o: Item): Column | null {
  if (!COLUMNS.includes(o.key) || !TFS.includes(o.tf) || [o, ...Object.values(o.own ?? {})].some((r: any) => r?.also !== undefined && !(Array.isArray(r.also) && r.also.every(isAlso)))) return null;
  const first = column(o.key, o.k, o.tf), p = params(o.key, o.p, first.p), c: Column = { ...column(o.key, o.k, o.tf, p, Array.isArray(o.only) ? o.only.filter(isInstrumentCode) : null), u: o.id }; Object.assign(c, { side: side(o.side, c.side), up: ink(o.up, c.up), down: ink(o.down, c.down), also: also(o.also, []), keep: keep(o.keep, c.keep), as: form(o.as, '') });
  for (const [t, r] of Object.entries(o.own ?? {}) as [string, any][]) if (isInstrumentCode(t) && r) c.own[t] = { p: Object.fromEntries(Object.entries(params(o.key, r.p, c.p)).filter(([k]) => !VIEW.has(k))), side: side(r.side, c.side), up: ink(r.up, c.up), down: ink(r.down, c.down), also: also(r.also, c.also), keep: keep(r.keep, c.keep), as: form(r.as, c.as) };
  return c;
}
/** null: nothing is kept, or not in this form */
export function unpack(text: string | null): Kept | null { const L = listOf(text); return L && tableOf(L) }
const listOf = (text: string | null): unknown[] | null => { try { const L = JSON.parse(text ?? 'null'); return Array.isArray(L) ? L : null } catch { return null } };
function tableOf(L: unknown[]): Kept {
  const out: Kept = { tickers: [], columns: [], keys: [], last: false, aside: [] }, ids = new Set<string>();
  for (const o of L as Item[]) {
    if (!o || typeof o !== 'object' || typeof o.id !== 'string' || ids.has(o.id)) continue; ids.add(o.id);
    if (o.id === 'table') { out.last = o.last === true; out.keys = (Array.isArray(o.keys) ? o.keys : []).filter((q: any) => typeof q?.k === 'string' && Math.abs(q.dir) === 1).map((q: any) => ({ k: q.k, dir: q.dir })) } else if (o.id.startsWith('t:')) { if (isInstrumentCode(o.id.slice(2))) out.tickers.push(o.id.slice(2)) }
    else { const c = ID.test(o.id) ? columnOf(o) : null; if (c) out.columns.push(c); else out.aside.push(o) }
  }
  return out;
}

export interface Layout { id: string; name: string; columns: number; tickers: number }
const LAYOUT = /^l[a-z0-9]{1,15}$/, fresh = () => `l${Math.random().toString(36).slice(2, 10)}`, ofLayout = (id: string) => (i: Item) => i.id === id || i.id.startsWith(`${id}/`);
/** the items of the second key; what has no id is none */
const itemsOf = (text: string | null): Item[] => (listOf(text) ?? []).filter((i): i is Item => !!i && typeof i === 'object' && typeof (i as Item).id === 'string');
/** a layout is its name and its table together: deleted on one device while it was given another name, or a column changed, on a second one, what is left of it is none */
const heads = (I: Item[]) => I.filter(i => LAYOUT.test(i.id) && typeof i.name === 'string' && I.some(q => q.id === `${i.id}/table`)), inside = (I: Item[], id: string) => I.filter(i => i.id.startsWith(`${id}/`)).map(i => ({ ...i, id: i.id.slice(id.length + 1) }));
const within = (id: string, s: Kept): Item[] => pack(s).map(i => ({ ...i, id: `${id}/${i.id}` }));

/** `first`: the table of a person who changed nothing yet. `changed`: another tab or device wrote the open table, or it was cleared with a sign-out; `gone`: the name of the open layout, where it
    was deleted there: the first one of the list is open now */
export function boardStore(first: () => Kept, changed: (gone: string) => void) {
  const read = (key: string) => { try { return localStorage.getItem(key) } catch { return null /* storage off: none kept */ } };
  /** false: this browser keeps nothing */
  const write = (key: string, text: string): boolean => { try { localStorage.setItem(key, text); return true } catch { return false } };
  const NONE = 'This browser keeps no settings, so the table goes back to how it was when the page is loaded again.', large = (text: string) => new TextEncoder().encode(JSON.stringify(text)).length > MOST_BYTES;
  /** always the newest: another tab may have written since */
  const items = () => itemsOf(read(LAYOUTS_KEY));
  /* what is left of a deleted one goes with the next writing */
  const save = (I: Item[]) => { const there = new Set(heads(I).map(i => i.id)); return write(LAYOUTS_KEY, JSON.stringify(I.filter(i => { const id = i.id.split('/')[0]; return !LAYOUT.test(id) || there.has(id) }))) };
  const names = (I: Item[]): [string, string][] => { const main = I.find(i => i.id === MAIN), L = heads(I).map((i): [string, string] => [i.id, i.name]); return main?.gone === true && L.length ? L : [[MAIN, typeof main?.name === 'string' ? main.name : 'Main'], ...L] };
  const table = (I: Item[], id: string): Kept | null => id === MAIN ? unpack(read(BOARD_KEY)) : tableOf(inside(I, id)), nameOf = (id: string) => names(items()).find(([i]) => i === id)?.[1];
  const known = (id: string | null) => { const L = names(items()); return (L.find(([i]) => i === id) ?? L[0])[0] };
  let open = known(read(OPEN_KEY)), name = nameOf(open)!; const sign = () => open === MAIN ? read(BOARD_KEY) : JSON.stringify(inside(items(), open)); let text = sign();
  const turn = (id: string) => { open = id; name = nameOf(id)!; write(OPEN_KEY, id); text = sign() };
  addEventListener('storage', e => {
    if (e.key !== BOARD_KEY && e.key !== LAYOUTS_KEY && e.key !== null) return; const was = name; if (known(open) !== open) { turn(known(null)); changed(e.key === null ? '' : was); return } name = nameOf(open)!; const now = sign(); if (now !== text || name !== was) { text = now; changed('') }
  });
  return {
    get: (): Kept => table(items(), open) ?? first(),
    /** answers what a person has to know when it is not kept for the account, else '' */
    put(s: Kept): string {
      if (open === MAIN) { const now = JSON.stringify(pack(s)); if (now !== text) { if (!write(BOARD_KEY, now)) return NONE; text = now } return large(now) ? 'This table is larger than your account keeps (64 KB), so its changes stay in this browser. Fewer columns or own settings make it fit.' : '' }
      const I = items(), L = pack(s), at = I.findIndex(i => i.id === open); if (at < 0) return ''; if (JSON.stringify(L) !== text) { const rest = I.filter(i => !i.id.startsWith(`${open}/`)); rest.splice(rest.findIndex(i => i.id === open) + 1, 0, ...within(open, s)); if (!save(rest)) return NONE; text = sign() }
      return large(read(LAYOUTS_KEY) ?? '') ? 'Your layouts are larger together than your account keeps (64 KB), so changes to them stay in this browser. A layout less, or fewer columns, makes them fit.' : '';
    },
    get open() { return open }, get name() { return name },
    list(): Layout[] { const I = items(); return names(I).map(([id, name]) => { const t = table(I, id) ?? first(); return { id, name, columns: t.columns.length + t.aside.length, tickers: t.tickers.length } }) },
    go(id: string): void { turn(known(id)) },
    /** false: it could not be kept, and the open one stays open */
    add(name: string, s: Kept): boolean { const id = fresh(); if (!save([...items(), { id, name }, ...within(id, s)])) return false; turn(id); return true },
    rename(to: string): boolean { const I = items(), at = I.find(i => i.id === open); const done = save(at ? I.map(i => i === at ? { ...i, name: to } : i) : [...I, { id: open, name: to }]); name = nameOf(open)!; return done },
    /** deletes the open layout and opens the first of the others; answers how it comes back */
    remove(): () => void {
      const id = open, I = items(), mine = I.filter(ofLayout(id)); save(id === MAIN ? [{ ...(mine[0] ?? {}), id: MAIN, name, gone: true }, ...I.filter(i => i.id !== MAIN)] : I.filter(i => !ofLayout(id)(i))); const next = I.indexOf(mine[0]); turn(known(null));
      return () => { const now = items(); if (id === MAIN) save(now.map(i => { if (i.id !== MAIN) return i; const { gone, ...rest } = i; return rest })); else { now.splice(next, 0, ...mine); save(now) } turn(id) };
    },
  };
}
