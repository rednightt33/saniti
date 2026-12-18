// EXEC-TERMINAL-REFINE R7 (UD279 A): calc/flow.ts flowFacts names the brokers a value reads (by the rule of the texts' `facts`), for the settings dialog's
// "Arti angka ini". The brokers named must be the brokers counted: each value of a Top-N cohort equals the value of the
// same indicator with those brokers chosen (Selected), on the same window; the N largest net buyers and sellers of FL24
// add up to FL24 through FL11; FL15's cohort through FL07; FL16's count of net buyers through FL22; FL35's top buyer
// through FL12; FL14's two sides through FL13.
import { describe, expect, it } from 'vitest';
import { computeFlow, flowDefaults, flowFacts, flowRows, type FlowContext } from '../../src/calc/flow';
import REG from '../../src/data/flowRegistry.json';
import { FLOW_TEXTS } from '../../src/data/flowMeaning';
/* the rule each indicator's brokers are named by: the texts' `facts` (scripts/build_flow_registry.py READING) */
const facts = (id: string, p: Record<string, unknown>, t: number, side?: 'buy' | 'sell') => flowFacts(id, FLOW_TEXTS[id].facts ?? 'cohort', C, p, t, side);

type Row = { d: string; b: string; i: string; m: string; bv: number; sv: number; bl: number; sl: number; bf: number; sf: number };
const DAYS = Array.from({ length:60 }, (_, k) => new Date(Date.UTC(2026, 0, 5 + k)).toISOString().slice(0, 10));
const BRK = ['AA', 'BB', 'CC', 'DD', 'EE', 'FF', 'GG', 'HH'];
function book(): Row[] {
  let s = 4242; const rnd = () => ((s = (Math.imul(s, 1664525) + 1013904223) >>> 0) / 2 ** 32);
  const out: Row[] = [];
  for (const d of DAYS) for (const b of BRK) for (const i of ['Foreign', 'Domestic']) for (const m of ['Regular', 'Nego']) {
    if (rnd() < (m === 'Regular' ? 0.1 : 0.7)) continue;
    const bl = Math.round(rnd() * 500), sl = Math.round(rnd() * 500), px = 950 + Math.round(rnd() * 100);
    out.push({ d, b, i, m, bl, sl, bv:bl * 100 * px, sv:sl * 100 * (px + 5), bf:1 + Math.round(rnd() * 40), sf:1 + Math.round(rnd() * 40) });
  }
  return out;
}
const at = new Map(DAYS.map((d, k) => [d, k]));
const C: FlowContext = { rows:flowRows(book(), DAYS.length, d => at.get(d) ?? -1), dates:DAYS, close:DAYS.map((_, k) => 1000 + k), volume:DAYS.map(() => 1e6),
  insider:[], classification:{} };
const T = DAYS.length - 1;
const run = (id: string, p: Record<string, unknown>) => computeFlow(id, C, { ...flowDefaults(id), ...p });
const close = (a: number | null | undefined, b: number | null | undefined) => { expect(a).not.toBeNull(); expect(b).not.toBeNull(); expect(Math.abs((a as number) - (b as number))).toBeLessThan(1e-9 * Math.max(1, Math.abs(b as number))) };

/* the indicators whose value at t is a sum over a cohort fixed for its window (a percentile, a streak or a per-day cohort
   reads other windows' cohorts too: their brokers are those of the last window, checked by count below) */
const SAME_WINDOW = ['FL01', 'FL02', 'FL03', 'FL04', 'FL05', 'FL06', 'FL07', 'FL10', 'FL11', 'FL12', 'FL13', 'FL17', 'FL18', 'FL19', 'FL20',
  'FL36', 'FL38', 'FL39', 'FL41', 'FL43', 'FL44', 'FL45'];
const OTHER = ['FL08', 'FL09', 'FL21', 'FL26', 'FL33', 'FL37'];
const topnIds = (REG as any).indicators.filter((r: any) => r.params.some((q: any) => q.key === 'scope' && (q.options || []).some((o: any) => o[0] === 'topn'))).map((r: any) => r.id);

describe('flowFacts: the Top-N cohort a value reads', () => {
  it('every indicator with a Top-N scope is checked here', () => {
    expect([...SAME_WINDOW, ...OTHER, 'FL14'].sort()).toEqual(topnIds.filter((id: string) => id !== 'FL46').sort());
  });
  for (const id of SAME_WINDOW) it(`${id}: the value with the named brokers chosen is the Top-N value`, () => {
    const p: Record<string, unknown> = { scope:'topn', top:3, rank:'net_buy', ...(['FL18', 'FL19', 'FL20', 'FL44', 'FL45'].includes(id) ? { anchor:DAYS[20] } : {}),
      ...(id === 'FL41' ? { window:3 } : {}) };
    const out = run(id, p), k = out.buy ? 'buy' : out.ratio ? 'ratio' : 'value';
    const f = facts(id, p, T);
    expect(f.codes?.length).toBeGreaterThan(0); expect(f.codes!.length).toBeLessThanOrEqual(3);   // brokers with a positive score only
    const sel = run(id, { ...p, scope:'selected', brokers:f.codes });
    close(sel[k][T], out[k][T]);
  });
  it('a Sell line names the largest sellers (its own side), a Buy line the largest buyers', () => {
    const p = { scope:'topn', top:2, side:'both' };
    const b = facts('FL03', p, T, 'buy').codes!, s = facts('FL03', p, T, 'sell').codes!;
    expect(b).not.toEqual(s);
    const out = run('FL03', p);
    close(run('FL03', { scope:'selected', brokers:b, side:'buy' }).buy[T], out.buy[T]);
    close(run('FL03', { scope:'selected', brokers:s, side:'sell' }).sell[T], out.sell[T]);
  });
  for (const id of OTHER) it(`${id}: names at most N brokers of the last window`, () => {
    const n = facts(id, { scope:'topn', top:3 }, T).codes?.length ?? 0;
    expect(n).toBeGreaterThan(0); expect(n).toBeLessThanOrEqual(3);
  });
  it('Selected and All name no cohort; a candle without broker data has no facts', () => {
    expect(facts('FL03', { scope:'selected', brokers:['AA'] }, T)).toEqual({});
    expect(facts('FL13', { scope:'all' }, T)).toEqual({});
    expect(facts('FL03', { scope:'topn' }, DAYS.length + 3)).toEqual({});
  });
});

describe('flowFacts: the other brokers and counts', () => {
  it('FL14: HHI of its top buyers minus HHI of its top sellers (FL13 on each side)', () => {
    const p = { scope:'topn', top:3 }, f = facts('FL14', p, T);
    const b = run('FL13', { scope:'selected', brokers:f.buy, side:'buy' }).buy[T]!, s = run('FL13', { scope:'selected', brokers:f.sell, side:'sell' }).sell[T]!;
    close(b - s, run('FL14', p).asym[T]);
  });
  it('FL24: its N largest net buyers and sellers add up to its value (FL11 of each, same window)', () => {
    const p = { top:3, window:10 }, f = facts('FL24', p, T);
    expect(f.buy?.length).toBe(3); expect(f.sell?.length).toBe(3);
    const v = (codes: string[]) => run('FL11', { scope:'selected', brokers:codes, window:10 }).value[T]!;
    close(v(f.buy!) + v(f.sell!), run('FL24', p).value[T]);
  });
  it('FL15: its cohort\'s share of the lots bought is FL07 of those brokers; k counts the brokers that bought', () => {
    const p = { top:3, unit:'lot', window:5 }, f = facts('FL15', p, T);
    close(run('FL07', { scope:'selected', brokers:f.codes, window:5 }).value[T], run('FL15', p).value[T]);
    const k = f.k!; expect(k).toBeGreaterThan(3);
    // with the even share: the value minus 100 x N / k
    close(run('FL15', { ...p, even:true }).value[T], run('FL15', p).value[T]! - 100 * f.codes!.length / k);
  });
  it('FL16: k is the count of net buyers (FL22 Number of brokers); the even share divides by it', () => {
    const p = { top:3, unit:'value', window:5 }, f = facts('FL16', p, T);
    expect(f.k).toBe(run('FL22', { measure:'count', window:5 }).value[T]);
    close(run('FL16', { ...p, even:true }).value[T], run('FL16', p).value[T]! - 100 * f.codes!.length / f.k!);
  });
  it('FL35: the window\'s top buyer, whose net-buy days FL12 counts the same', () => {
    const f = facts('FL35', { window:20 }, T);
    expect(typeof f.top).toBe('string');
    close(run('FL12', { scope:'selected', brokers:[f.top], window:20 }).value[T], run('FL35', { window:20 }).value[T]);
  });
  it('FL46: the numerator\'s Top-N cohort, chosen, gives the same ratio', () => {
    const p = { num_scope:'topn', num_top:3 }, f = facts('FL46', p, T);
    expect(f.num?.length).toBe(3); expect(f.den).toBeUndefined();
    close(run('FL46', { num_scope:'selected', num_brokers:f.num }).value[T], run('FL46', p).value[T]);
  });
});
