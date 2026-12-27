/* The names a question can hold after an @ (UD936), from the table and the catalog, never written by hand: a new stock, sector, indicator or broker is one of
   them by itself. `told` says to the model what each one is. The page's half: apps/edge-bff/ai_screener/src/names.ts. */
import { named, type Kind, type Name } from '../../edge-bff/ai_screener/src/names.ts';
import { tell } from './chat.ts';
import { presetAsk } from './about.ts';
import type { Screener } from './screen.ts';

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
