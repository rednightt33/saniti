/* Where a share's money flow stands (app/lab/shares/state.ts, EXEC UD1184): held against the rule worked out another way, day by day and looking back from each, on made-up broker rows; the flow and its band are FL34's own; no day reads a later one. */
import { describe, expect, it } from 'vitest';
import { FLOW, flowRows } from '../../../src/calc/flow';
import { moneyState } from '../../../src/app/lab/shares/state';
import { shareNet } from '../../../src/app/lab/shares/net';

const BROKERS = { AK:'Institutional-heavy', BK:'Institutional-heavy', YP:'Retail-heavy', PD:'Retail-heavy', CC:'Mixed' } as Record<string, string>, N = 420, day = (k: number) => new Date(Date.UTC(2025, 0, 1) + k * 864e5).toISOString().slice(0, 10);
function made(seed: number, gap = -1) {
  let s = seed; const rnd = () => (s = s * 48271 % 2147483647) / 2147483647, rows: any[] = []; for (let t = 0; t < N; t++) { if (t === gap) continue; for (const [j, b] of Object.keys(BROKERS).entries()) { const lean = 1e9 * Math.sin(t / (17 + 5 * seed % 11) + j * 2) * (rnd() < .5 ? 1 : .4), base = 2e9 * (1 + rnd()); rows.push({ d:day(t), b, i:j % 2 ? 'Domestic' : 'Foreign', m:'Regular', bv:Math.round(base + lean), sv:Math.round(base - lean), bl:1, sl:1, bf:1, sf:1 }); if (rnd() < .2) rows.push({ d:day(t), b, i:'Foreign', m:'Nego', bv:Math.round(rnd() * 9e9), sv:Math.round(rnd() * 9e9), bl:1, sl:1, bf:1, sf:1 }) } }
  return { rows:flowRows(rows as never, N, d => Math.round((Date.parse(d) - Date.UTC(2025, 0, 1)) / 864e5)), close:new Array(N).fill(100), volume:new Array(N).fill(1), classification:BROKERS } as any;
}
/** the same by looking back from each day, over sums made by hand */
function byHand(c: any, W: number, L: number) {
  const inst = new Float64Array(N), all = new Float64Array(N), R = c.rows; for (let k = 0; k < R.n; k++) { if (R.brd[k] !== 0) continue; const cls = BROKERS[R.brokers[R.b[k]]], t = R.t[k]; all[t] += R.bv[k]; inst[t] += (cls[0] === 'I' ? 1 : cls[0] === 'R' ? -1 : 0) * (R.bv[k] - R.sv[k]) }
  const first = R.has.indexOf(1), f = Array.from({ length:N }, (_, t) => { if (!R.has[t] || t - W + 1 < first) return null; let a = 0, b = 0; for (let k = t - W + 1; k <= t; k++) { a += inst[k]; b += all[k] } return b ? 100 * a / b : null }), band = (t: number) => { const x = f.slice(t - L, t); if (t < L || x.some(v => v === null)) return null; const m = x.reduce((p, v) => p! + v!, 0)! / L, sd = Math.sqrt(x.reduce((p, v) => p! + (v! - m) ** 2, 0)! / L); return [m + sd, m - sd] }, B = f.map((_, t) => band(t));
  const known = (t: number) => t >= 0 && f[t] !== null && B[t] !== null, out = (t: number) => f[t]! >= 0 ? f[t]! > B[t]![0] : f[t]! < B[t]![1];
  const name = (t: number): string | null => { if (!known(t)) return null; const up = f[t]! >= 0; if (out(t)) return up ? 'strong_buying' : 'strong_selling'; for (let k = t - 1; known(k) && f[k]! >= 0 === up; k--) if (out(k)) return up ? 'buying_fades' : 'selling_eases'; return up ? 'normal_buying' : 'normal_selling' };
  return Array.from({ length:N }, (_, t) => name(t));
}
const CODE: Record<string, number> = { strong_buying:3, buying_fades:2, normal_buying:1, strong_selling:-3, selling_eases:-2, normal_selling:-1 };

describe('where the money flow of a share stands', () => {
  it('is the rule looked back from every day, in six states, each of them found', () => {
    const seen = new Set<string>(); for (const seed of [3, 7, 12]) for (const [W, L] of [[20, 120], [5, 120], [10, 60]]) { const c = made(seed, seed === 7 ? 200 : -1), want = byHand(c, W, L), got = moneyState(c, { window:W, usual_len:L }); want.forEach(w => w && seen.add(w)); expect(got.state).toEqual(want.map(w => w === null ? null : CODE[w])) } expect([...seen].sort()).toEqual(Object.keys(CODE).sort());
  });
  it('has the flow and the band of Institutional vs Retail Net, and a day it went into a state only where the day before is known', () => {
    const c = made(3), x = moneyState(c, {}), f = FLOW.FL34(c, { boards:['Regular'], window:20, sd_len:120 } as never) as any; expect([x.flow, x.up, x.lo]).toEqual([f.value, f.upper, f.lower]); const first = x.state.findIndex(v => v !== null); expect(first).toBe(139); expect(x.days[first]).toBe(null);
    for (let t = first + 1; t < N; t++) { const moved = x.state[t] !== x.state[t - 1]; expect(x.was[t]).toBe(moved ? x.state[t - 1] : null); if (moved) expect(x.days[t]).toBe(1); else expect(x.days[t]).toBe(x.days[t - 1] === null ? null : x.days[t - 1]! + 1) }
  });
  it('reads no later day, and a day without broker data begins the count again', () => {
    const c = made(12), all = moneyState(c, {}); for (const end of [180, 300]) { const R = c.rows, keep = Array.from({ length:R.n }, (_, k) => k).filter(k => R.t[k] < end), cut = { ...R, n:keep.length, N:end, has:R.has.slice(0, end), ...Object.fromEntries(['t', 'b', 'inv', 'brd', 'bv', 'sv', 'bl', 'sl', 'bf', 'sf'].map(k => [k, keep.map(i => R[k][i])])) }; expect(moneyState({ ...c, rows:cut, close:c.close.slice(0, end), volume:c.volume.slice(0, end) }, {}).state).toEqual(all.state.slice(0, end)) }
    const gone = moneyState(made(12, 250), {}); expect(gone.state[249]).not.toBe(null); expect(gone.state.slice(250, 250 + 121).every(v => v === null)).toBe(true);
  });
});
describe('how large the money of the trade flow is', () => {
  it('is the strength of the bar\'s colour: among the last 100 days, both sides together', () => {
    const n = 140, bv = Float64Array.from({ length:n }, (_, i) => 1e9 + (i * 37 % 101) * 1e7), sv = Float64Array.from({ length:n }, (_, i) => 1e9 + (i * 53 % 89) * 1e7), x = shareNet({ close:new Array(n).fill(1), trade:{ has:new Uint8Array(n).fill(1), bv, sv } } as any, { window:5 });
    for (const t of [3, 12, 110, 139]) { const all = (k: number) => { let a = 0; for (let j = k - 4; j <= k; j++) a += bv[j] + sv[j]; return a }, w = Array.from({ length:100 }, (_, k) => t - k).filter(k => k >= 4).map(all), at = t < 4 ? 0 : 100 * (w.filter(v => v < w[0]).length + w.filter(v => v === w[0]).length / 2) / w.length; expect(x.money[t]).toBe(t < 4 || w.length < 10 ? null : at >= 80 ? 2 : at >= 50 ? 1 : 0) }
  });
});
