/* The names a question can hold after an @ (UD936), from the table and the catalog, never written by hand: a new stock, sector, indicator or broker is one of
   them by itself. `told` says to the model what each one is. The page's half: apps/edge-bff/ai_screener/src/names.ts. */
import { named, type Kind, type Name } from '../../edge-bff/ai_screener/src/names.ts';
import { tell } from './chat.ts';
import { presetAsk } from './about.ts';
import type { Screener } from './screen.ts';

const kept = new WeakMap<Screener, Name[]>();
/** stocks first, the most traded before; then the lists that narrow the market, the largest first; then what a condition is made of */
export function namesOf(S: Screener, cat: any): Name[] {
  const have = kept.get(S); if (have) return have;
  const M = S.meta(false) as any, called = new Map<string, string>((M.lists ?? []).map((l: any) => [l.code, l.name])), out: Name[] = S.stocks().map(([t, n]) => ['stock', t, n]);
  const list = (k: Kind, f: 'sector' | 'industry' | 'indices' | 'groups') => { for (const [n, c] of S.sizes(f)) { const x = called.get(n); out.push(x && x.toLowerCase() !== n.toLowerCase() ? [k, n, `${x}, ${c} stocks`] : [k, n, `${c} stock${c === 1 ? '' : 's'}`]) } };
  list('sector', 'sector'); list('industry', 'industry'); list('index', 'indices'); list('group', 'groups');
  for (const r of cat.radar) out.push(['radar', r.n, r.why]); for (const p of cat.presets) out.push(['preset', p.n, p.why]);
  for (const i of cat.indicators) out.push([/candle/i.test(i.g) ? 'candle' : /pattern/i.test(i.g) ? 'pattern' : 'indicator', i.n, i.sub, [i.s, ...(i.y ?? [])].filter(Boolean).join(' ')]);
  for (const b of M.brokers) out.push(['broker', b.code, b.name]);
  // one name in two lists would be told as one of them only: the later one says what it is
  const seen = new Set<string>(); for (const x of out) { if (seen.has(x[1].toLowerCase())) x[1] += ` (${x[0]})`; seen.add(x[1].toLowerCase()) }
  kept.set(S, out); return out;
}
const FIELD: Partial<Record<Kind, string>> = { sector: 'sectors', industry: 'industries', index: 'indices', group: 'groups' };
/** the line before a question that says what the names in it are, or ''; a stock's code needs none */
export function told(q: string, S: Screener, cat: any): string {
  const own = (n: string, k: Kind) => n.endsWith(` (${k})`) ? n.slice(0, -k.length - 3) : n, say = (k: Kind, n: string): string => {
    const w = own(n, k); if (FIELD[k]) return `the ${k} "${w}" of stocks.${FIELD[k]}`; if (k === 'radar') return `the Radar list ${cat.radar.find((r: any) => r.n === w).id}`; if (k === 'broker') return `the broker ${w}`;
    if (k === 'preset') { const a = tell(presetAsk(cat.presets.find((p: any) => p.n === w), S, cat), cat), bare = (x: object) => Object.fromEntries(Object.entries(x).filter(([, v]) => v !== null && v !== '' && v !== 0 && !(Array.isArray(v) && !v.length))); return `the Screener's preset "${w}", these conditions together: ${JSON.stringify(a.conditions.map(bare))}` }
    return `the ${k === 'candle' ? 'candle pattern' : k} ${cat.indicators.find((i: any) => i.n === w).id}` };
  const xs = [...new Map(named(q, namesOf(S, cat)).filter(x => x.k !== 'stock').map(x => [x.n, x])).values()].slice(0, 12); return xs.length ? `[Chosen from the lists: ${xs.map(x => `${q.slice(x.at, x.at + 1 + x.n.length)} is ${say(x.k, x.n)}`).join('; ')}]\n` : '';
}
