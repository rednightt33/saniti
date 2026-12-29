/* The names a question can hold after an @ (UD936), from the table and the catalog, never written by hand: a new stock, sector, indicator or broker is one of
   them by itself. `told` says to the model what each one is. The page's half: apps/edge-bff/ai_screener/src/names.ts. */
import { named, type Kind, type Name } from '../../edge-bff/ai_screener/src/names.ts';
import { tell } from './chat.ts';
import { presetAsk } from './about.ts';
import { Refused, type Screener } from './screen.ts';

/** the names, and by each name in small letters what the program calls it: a list's own word, an id, a code */
const kept = new WeakMap<Screener, { names: Name[]; own: Map<string, string> }>();
const SMALL = new Set(['a', 'an', 'and', 'by', 'from', 'in', 'of', 'or', 'per', 'than', 'the', 'to', 'vs', 'with']), title = (n: string) => n.replace(/[a-z][\w']*/gi, (w, at: number) => at && SMALL.has(w) ? w : w[0].toUpperCase() + w.slice(1));
const firsts = (n: string) => (n.match(/\b[a-z]/gi) ?? []).join('').toUpperCase();
/** an indicator's name in words, without brackets: "RSI (Relative Strength Index)" is "Relative Strength Index", "PPO (MACD in percent)" the name its letters stand for */
export function proper(i: { n: string; y?: string[] }): string { const m = /^(.+?) \((.+)\)$/.exec(i.n); if (!m) return i.n; return /^[A-Z]{2,5}$/.test(m[1]) ? (i.y ?? []).find(y => y.includes(' ') && firsts(y) === m[1]) ?? m[2] : m[1] }
/** stocks first, the most traded before; then the lists that narrow the market, the largest first; then what a condition is made of. A code is in capitals (WIIM, LQ45, YP); all else is a name in words (Banks,
    Lo Kheng Hong, Relative Strength Index, Hammer): the user, 27 December 2026 */
function made(S: Screener, cat: any): { names: Name[]; own: Map<string, string> } {
  const have = kept.get(S); if (have) return have;
  const M = S.meta(false) as any, called = new Map<string, string>((M.lists ?? []).map((l: any) => [l.code, l.name])), names: Name[] = [], own = new Map<string, string>();
  // one name in two lists would be told as one of them only: the later one says what it is
  const add = (k: Kind, n: string, id: string, more: string, also?: string) => { if (own.has(n.toLowerCase())) n = `${n} ${k[0].toUpperCase()}${k.slice(1)}`; own.set(n.toLowerCase(), id); names.push(also ? [k, n, more, also] : [k, n, more]) };
  for (const [t, n] of S.stocks()) add('stock', t, t, n);
  const list = (k: Kind, f: 'sector' | 'industry' | 'indices' | 'groups') => { for (const [n, c] of S.sizes(f)) { const x = called.get(n), some = `${c} stock${c === 1 ? '' : 's'}`; if (k === 'group') add(k, x ?? n, n, some, n); else add(k, n, n, x && x.toLowerCase() !== n.toLowerCase() ? `${x}, ${some}` : some) } };
  list('sector', 'sector'); list('industry', 'industry'); list('index', 'indices'); list('group', 'groups');
  for (const r of cat.radar) add('radar', title(r.n), r.id, r.why); for (const p of cat.presets) add('preset', title(p.n), p.id, p.why);
  const twice = new Set<string>(), one = new Set<string>(); for (const i of cat.indicators) { const n = proper(i); if (one.has(n)) twice.add(n); one.add(n) }
  for (const i of cat.indicators) { const n = proper(i); add(/candle/i.test(i.g) ? 'candle' : /pattern/i.test(i.g) ? 'pattern' : 'indicator', title(twice.has(n) && i.s ? i.s : n), i.id, i.sub, `${i.s ?? ''}|${[i.n, ...(i.y ?? [])].join(' ')}`) }
  for (const b of M.brokers) add('broker', b.code, b.code, b.name);
  const x = { names, own }; kept.set(S, x); return x;
}
export const namesOf = (S: Screener, cat: any): Name[] => made(S, cat).names, /** by a name in small letters: its id */ ownNames = (S: Screener, cat: any): Map<string, string> => made(S, cat).own;
const FIELD: Partial<Record<Kind, string>> = { sector: 'sectors', industry: 'industries', index: 'indices', group: 'groups' };
/** the line before a question that says what the names in it are, or ''; a stock's code needs none */
export function told(q: string, S: Screener, cat: any): string {
  const { names, own } = made(S, cat), say = (k: Kind, n: string): string => {
    const id = own.get(n.toLowerCase())!; if (FIELD[k]) return `the ${k} "${id}" of stocks.${FIELD[k]}`; if (k === 'radar') return `the Radar list ${id}`; if (k === 'broker') return `the broker ${id}`;
    if (k === 'preset') { const p = cat.presets.find((x: any) => x.id === id), a = tell(presetAsk(p, S, cat), cat), bare = (x: object) => Object.fromEntries(Object.entries(x).filter(([, v]) => v !== null && v !== '' && v !== 0 && !(Array.isArray(v) && !v.length))); return `the Screener's preset "${p.n}", these conditions together: ${JSON.stringify(a.conditions.map(bare))}` }
    return `the ${k === 'candle' ? 'candle pattern' : k} ${id}` };
  const xs = [...new Map(named(q, names).filter(x => x.k !== 'stock').map(x => [x.n, x])).values()].slice(0, 12); return xs.length ? `[Chosen from the lists: ${xs.map(x => `${q.slice(x.at, x.at + 1 + x.n.length)} is ${say(x.k, x.n)}`).join('; ')}]\n` : '';
}

/* A name EDGE shows for an indicator, on the Terminal's chart or among the Screener's other words for it, that the text the model reads does not hold: 339 of the catalog's 814 on 2026-12-29. "Net ratio" is what the Terminal calls FL58; the
   dictionary says "Aggressive buys − sells", so the model took it for the net buying of foreigners (ERRORS M1700). The dictionary is paid for with every question and stays as it is: such a name is said beside the question that holds it. */
export interface Shown { /** as it stands in the question */ n: string; /** the indicators that are called so */ ids: string[]; /** what the dictionary calls it, where it is one */ is: string }
const plain = (x: string) => ` ${x.toLowerCase().replace(/[^\p{L}\p{N}%]+/gu, ' ').trim()} `, MOST = 5;
const hid = new WeakMap<object, { text: string; names: Map<string, string[]> }>();
/** written as a name in the catalog, with a capital: what is there in small letters is a word to search by ("net sell", which the rules read as rupiah or percent). Two words or more, or letters in capitals (HAKA): one everyday word is no name. One that stands inside the names of other indicators too ("net flow") is a name of all of them, and of more than five tells nothing */
function unseen(cat: any, text: string): Map<string, string[]> {
  const have = hid.get(cat); if (have?.text === text) return have.names; const all = plain(text), here = cat.indicators.filter((i: any) => text.includes(`\n${i.id} | `)), of: [string, string][] = here.flatMap((i: any) => [...new Set([i.n, i.h, i.s, ...(i.y ?? [])].filter(Boolean) as string[])].map(y => [y, i.id])), names = new Map<string, string[]>();
  for (const [y] of of) { const k = plain(y); if (names.has(k) || !/^[A-Z0-9]/.test(y) || !(k.trim().includes(' ') || /^[A-Z][A-Z0-9]{2,}$/.test(y)) || all.includes(k)) continue; names.set(k, [...new Set(of.filter(([x]) => plain(x).includes(k)).map(([, id]) => id))]) }
  for (const [k, ids] of names) if (ids.length > MOST) names.delete(k); hid.set(cat, { text, names }); return names;
}
/** those a question holds, the longest first; what was chosen after an @ is told by `told` */
export function shownIn(q: string, S: Screener, cat: any, text: string): Shown[] {
  let w = plain(named(q, made(S, cat).names).reduce((s, x) => s.replace(q.slice(x.at, x.at + 1 + x.n.length), ' ; '), q)); const out: Shown[] = [];
  for (const [k, ids] of [...unseen(cat, text)].sort((a, b) => b[0].length - a[0].length)) if (w.includes(k)) { w = w.replaceAll(k, ' ; '); out.push({ n: k.trim(), ids, is: ids.length === 1 ? cat.indicators.find((i: any) => i.id === ids[0]).n : '' }) }
  return out;
}
export const toldShown = (xs: readonly Shown[]): string => xs.length ? `[Names EDGE shows: ${xs.map(x => `"${x.n}" is ${x.is ? `${x.ids[0]} (${x.is})` : `one of ${x.ids.join(', ')}`}`).join('; ')}. Where the question means that figure, use it.]\n` : '';
/** The model says itself that it took such a name for something else, or that it is not in the data. Asked for once: a second answer that says so stands, for the words may mean something else */
export function misnamed(xs: readonly Shown[], said: { note?: unknown; missing?: unknown }): Refused | null {
  const own = plain([said.note, ...(Array.isArray(said.missing) ? said.missing : [])].map(x => String(x ?? '')).join(' ; ')), all = JSON.stringify(said), x = xs.find(x => x.is && own.includes(` ${x.n} `) && !all.includes(`"${x.ids[0]}"`));
  return x ? new Refused('conditions', `"${x.n}" is the name EDGE shows for ${x.ids[0]} (${x.is}), and this answer takes it for something else. Right: "i":"${x.ids[0]}" where the question says "${x.n}"; wrong: another indicator with a note that says so. Where the words mean something else, write the same answer again.`) : null;
}
