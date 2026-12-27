/* Chart patterns in the mockup (UD929; the user 2026-12-27: "result dari pattern scan diturunkan dalam bentuk table. Nah, table itu dibuat visible ke AI"): each of Pattern Scan's
   types as one more entry of the Screener's dictionary, with its stage as the choice, over an invented table of patterns (a row: stock, timeframe, type, stage, breakout, target).
   Names, stages and glyphs come from the page itself (apps/edge-bff/pattern_scan/src/model.ts). ../build.mjs runs this with --with. No market data. */
import { PATTERNS, STAGES, glyph, type Pat } from '../../../../apps/edge-bff/pattern_scan/src/model.ts';
const hash = (s: string) => { let h = 2166136261; for (let i = 0; i < s.length; i++) h = Math.imul(h ^ s.charCodeAt(i), 16777619); h ^= h >>> 15; h = Math.imul(h, 2246822507); return ((h ^ h >>> 13) >>> 0) / 4294967296 };
const twice = new Set(PATTERNS.map(p => p.n).filter((n, k, a) => a.indexOf(n) !== k)), name = (p: Pat) => twice.has(p.n) ? `${p.n}, ${p.d === 1 ? 'up' : 'down'}` : p.n;
const PICK = [...(['forming', 'awaiting', 'confirmed', 'reached'] as const).map(v => ({ v, t: STAGES[v].n })), { v: 'active', t: 'Any active stage' }], FRAMES: [string, number][] = [['daily', 92], ['4h', 92], ['1h', 104], ['15m', 116]];
const ALL = [...PATTERNS.map(p => ({ id: 'cp_' + p.k, n: name(p), d: p.d, g: glyph(p.s, p.d), in: [p.k] })), ...([[1, 'bullish', 'up'], [-1, 'bearish', 'down']] as const).map(([d, w]) => ({ id: 'cp_any_' + w, n: `Any ${w} pattern`, d, g: '', in: PATTERNS.filter(p => p.d === d).map(p => p.k) }))];
export const types = Object.fromEntries(ALL.map(x => [x.id, { n: x.n, d: x.d, g: x.g, one: x.in.length === 1 }]));
export function catalog(cat: any) { for (const x of ALL) cat.indicators.push({ id: x.id, h: x.n, n: x.n, s: x.n, y: ['pattern', 'pola', x.d === 1 ? 'bullish' : 'bearish'], g: 'Chart patterns', sub: 'Chart patterns', desc: `A ${x.d === 1 ? 'bullish' : 'bearish'} shape on the chart, found by Pattern Scan.`, how: 'Forming: still taking shape. Awaiting: complete, waiting for a close beyond the breakout price. In play: broken out, on its way to the target.', d: 's1', p: [], f: [{ k: 's1', kind: 'signal', l: 'Stage is', o: {}, pick: PICK, st: 1 }] }) }
/** the invented table, and for each type, stage and timeframe the stocks it holds (the server's own key of the question) */
export function data(d: any) {
  const W: Record<string, number> = { bullish_flag: 9, double_bottom: 6, falling_wedge: 3, ascending_triangle_up: 3, cup_and_handle: 2 }, sum = PATTERNS.reduce((a, p) => a + (W[p.k] ?? 1), 0), step = (x: number) => x < 200 ? 1 : x < 500 ? 2 : x < 2000 ? 5 : x < 5000 ? 10 : 25, tick = (x: number) => Math.round(x / step(x)) * step(x), rows: any[] = [], seen: Record<string, number[]> = {};
  for (const [tf, n] of FRAMES) for (let j = 0; j < n; j++) {
    const h = (s: string) => hash(`${tf}/${j}/${s}`), k = Math.floor(h('stock') * d.rows.length), last = d.rows[k].last; let w = h('type') * sum; const p = PATTERNS.find(q => (w -= W[q.k] ?? 1) < 0)!; if (!last || rows.some(r => r.s === k && r.tf === tf && (r.k === p.k || r.d !== p.d))) continue;
    const u = h('stage'), st = u < .32 ? 'forming' : u < .6 ? 'awaiting' : u < .86 ? 'confirmed' : 'reached', wide = { daily: .16, '4h': .09, '1h': .05, '15m': .025 }[tf]! * (.6 + h('size')), gone = st === 'reached' ? 1.02 : st === 'confirmed' ? .1 + .75 * h('way') : -(st === 'awaiting' ? .06 : .2) * (.3 + h('way')), close = gone < 0; let b = tick(last * (1 - p.d * gone * wide)); if (close ? p.d * (b - last) <= 0 : p.d * (last - b) <= 0) b = last + p.d * (close ? 1 : -1) * step(last); let t = tick(b * (1 + p.d * wide)); if (t === b) t = tick(b * (1 + p.d * .06));
    rows.push({ s: k, t: d.rows[k].ticker, tf, k: p.k, id: 'cp_' + p.k, d: p.d, st, b, tg: t, to: close ? (b / last - 1) * 100 : null });
  }
  for (const x of ALL) for (const [tf] of FRAMES) for (const { v } of PICK) seen[`${x.id}.s1=${v}${tf === 'daily' ? '' : '^' + tf}`] = [...new Set(rows.filter(r => r.tf === tf && x.in.includes(r.k) && (v === 'active' ? r.st !== 'reached' : r.st === v)).map(r => r.s))];
  Object.assign(d, { seen, patterns: rows });
}
