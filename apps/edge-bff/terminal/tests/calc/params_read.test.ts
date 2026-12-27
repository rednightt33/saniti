/* ERRORS M1412 (B2-F14, M328): a setting the settings window offers changes the figure. Every offered parameter of every price
   indicator is given another value on made-up candles and the answer has to change; a parameter the formula does not read is
   listed in data/unreadParams.ts, and the list holds nothing else. */
// @ts-expect-error: the Terminal's tsconfig has no Node types; vitest runs in Node
import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { F } from '../../src/calc/indicators';
import { readParams, UNREAD_PARAMS } from '../../src/data/unreadParams';
import '../../src/lab/index';

const REG = JSON.parse(readFileSync(new URL('../../src/data/indRegistry.json', import.meta.url), 'utf8')) as any[];
let x = 11; const rnd = () => (x = (x * 16807) % 2147483647) / 2147483647;
const N = 700, B = (() => { const O: number[] = [], H: number[] = [], L: number[] = [], C: number[] = [], V: number[] = [], T: string[] = []; let c = 1000;
  for (let i = 0; i < N; i++) { const o = c * (1 + (rnd() - .5) / 50), k = Math.max(50, o * (1 + (rnd() - .5) / 12)); O.push(o); C.push(k); H.push(Math.max(o, k) * (1 + rnd() / 40)); L.push(Math.min(o, k) * (1 - rnd() / 40)); V.push(1e6 * (1 + rnd() * 9)); c = k;
    T.push(new Date(Date.UTC(2020, 0, 1 + i)).toISOString().slice(0, 10)) }
  /* a coin's perpetual contract on the same candles, for the indicators that read one (registry `needs`) */
  const D = Object.fromEntries(['f', 'fu', 's', 'su', 'fr', 'paid'].map(k => [k, C.map(() => rnd() - .5)]).concat(['c', 'oi', 'ls', 'lo', 'sh'].map(k => [k, C.map(() => 1 + rnd())])));
  return { O, H, L, C, V, T, D } })();
/* what the calculation is not asked for: a parameter the drawing or the page applies (a level, a list of ticks, the timeframes
   whose bars the page fetches), and a smoothing's companions while the smoothing itself decides */
const ELSEWHERE: Record<string, RegExp> = { chart_patterns:/./, alpha_smi_mtf:/^tf\d$|_level$/, alpha_stochastic:/_level$|^show_pullback$/ /* kept by the user though its Pine script reads it nowhere: src/lab/index.ts */, alpha_atr_score:/_band$/, alpha_price_structure:/threshold/, alpha_price_structure_v2:/./, alpha_divergence:/swing_mode/, adr:/timeframe/ };
const others = (q: any): any[] => q.type === 'enum' ? q.opts.filter((o: any) => o !== q.def) : q.type === 'boolean' ? [!q.def] : [q.def + (q.step || 1), q.def * 2, q.def / 2].filter(v => (q.min === undefined || v >= q.min) && (q.max === undefined || v <= q.max)).map(v => q.type === 'integer' ? Math.round(v) : v);
const changes = (r: any, q: any): boolean => {
  const base = Object.fromEntries(r.params.map((p: any) => [p.k, p.def]));
  /* a companion of the MA choice is read by the choice that uses it */
  const starts = [base, ...(q.k === 'ref_sd' ? [{ ...base, ref:'Standard deviation' }] : q.k === 'ref_pct' ? [{ ...base, ref:'Percentile' }] : []), ...(q.k === 'bb_mult' ? [{ ...base, ma_type:'SMA + Bollinger Bands' }] : [])];
  return starts.some(b => { const a = JSON.stringify(F[r.key](B as any, b)); return others(q).some(v => JSON.stringify(F[r.key](B as any, { ...b, [q.k]:v })) !== a) });
};
describe('every offered parameter of a price indicator changes the answer', () => {
  for (const r of REG) { if (!F[r.key]) continue;
    const asked = readParams<any>(r.key, r.params).filter(q => !['fixed', 'types'].includes(q.type) && !ELSEWHERE[r.key]?.test(q.k));
    if (asked.length) it(`${r.id} ${r.name}`, () => { for (const q of asked) expect(changes(r, q), `${r.id} ${q.k}`).toBe(true) }) }
  it('the parameters left out are read by no formula, and each is in the registry', () => {
    for (const [key, ks] of Object.entries(UNREAD_PARAMS)) { const r = REG.find(x => x.key === key); expect(r).toBeTruthy();
      for (const k of ks) { const q = r.params.find((p: any) => p.k === k); expect(q, k).toBeTruthy(); expect(changes(r, q), `${key} ${k}`).toBe(false) } }
  });
});
