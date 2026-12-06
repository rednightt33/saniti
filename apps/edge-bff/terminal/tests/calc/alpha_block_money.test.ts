// EXEC-ALPHA-INDICATORS (2026-12-06): the lab formula Alpha Block Money Anomaly (I62; the user's Pine v6 "Nic - AHP
// Frequency Analyzer V2", ported as it is: the price source as the frequency proxy, three spike methods, Volume Z-Score
// by default) against values computed by hand on six bars, and causality.
import { describe, expect, it } from 'vitest';
import '../../src/lab/index.ts';                       // registers the lab formula (the page tests never load it)
import { F } from '../../src/calc/indicators';

const C = [10, 10, 20, 10, 5, 10], V = [1000, 2000, 8000, 1000, 1000, 5000];
const B = { O: C, H: C.map(c => c + 1), L: C.map(c => c - 1), C, V, T: C.map((_, i) => String(i)) };
const P = { display_multiplier: 1, average_length: 2, accumulation_multiplier: 1.5, z_length: 3, z_threshold: 1 };
/* by hand: FA = V / C^3 = 1, 2, 1, 1, 8, 5; its 2-bar SMA; the 3-bar population z-score of the volume */
const FA = [1, 2, 1, 1, 8, 5], AVG = [null, 1.5, 1.5, 1, 4.5, 6.5];
const z = (w: number[], v: number) => { const m = w.reduce((a, b) => a + b, 0) / w.length, sd = Math.sqrt(w.reduce((a, b) => a + (b - m) ** 2, 0) / w.length); return (v - m) / sd };
const Z = [null, null, z([1000, 2000, 8000], 8000), z([2000, 8000, 1000], 1000), z([8000, 1000, 1000], 1000), z([1000, 1000, 5000], 5000)];

describe('I62 Alpha Block Money Anomaly', () => {
  it('FA, its average and ratio, the volume z-score, by hand', () => {
    const o = F.alpha_block_money(B, P);
    expect(o.fa).toEqual(FA);
    expect(o.fa_average).toEqual(AVG);
    o.fa_ratio.forEach((v, i) => AVG[i] === null ? expect(v).toBeNull() : expect(v).toBeCloseTo(FA[i] / (AVG[i] as number), 12));
    o.vol_z.forEach((v, i) => Z[i] === null ? expect(v).toBeNull() : expect(v).toBeCloseTo(Z[i] as number, 12));
    expect(Z[2]).toBeCloseTo(1.4018, 4); expect(Z[5]).toBeCloseTo(1.4142, 4);
  });
  it('the spikes: FA above its average x 1.5 (only bar 4), z above 1 (bars 2 and 5), the method picks the orange bar', () => {
    const o = F.alpha_block_money(B, P);
    expect(o.fa_spike).toEqual([null, 0, 0, 0, 1, 0]);
    expect(o.z_spike).toEqual([null, null, 1, 0, 0, 1]);
    expect(o.spike).toEqual(o.z_spike);                                   // Volume Z-Score, the default
    expect(F.alpha_block_money(B, { ...P, spike_method: 'FA Multiplier' }).spike).toEqual(o.fa_spike);
    expect(F.alpha_block_money(B, { ...P, spike_method: 'Combined (AND)' }).spike).toEqual([null, null, 0, 0, 0, 0]);
    expect(F.alpha_block_money(B, { ...P, spike_method: 'Combined (AND)', z_threshold: 0.5, accumulation_multiplier: 1.2 }).spike).toEqual([null, null, 0, 0, 0, 0]);
  });
  it('the defaults: close as the proxy, divisor 1, multiplier 10^8; a proxy of 0 or less has no FA', () => {
    const o = F.alpha_block_money(B, {});
    o.fa.forEach((v, i) => expect(v).toBeCloseTo(FA[i] * 1e8, 4));
    expect(o.fa_average.every(v => v === null)).toBe(true);              // 55 bars not reached
    expect(F.alpha_block_money(B, { ...P, freq_divisor: 2 }).fa).toEqual(FA.map(f => f * 8));
    expect(F.alpha_block_money(B, { ...P, freq_source: 'high' }).fa[0]).toBeCloseTo(1000 / 11 ** 3, 12);
    const Z0 = { ...B, C: [10, 0, 20, 10, 5, 10], L: [9, 0, 19, 9, 4, 9], O: [10, 0, 20, 10, 5, 10], H: [11, 1, 21, 11, 6, 11] };
    expect(F.alpha_block_money(Z0, P).fa[1]).toBeNull();
  });
  it('a flat volume has no z-score and no z spike (the Pine divides by a 0 deviation: false)', () => {
    const o = F.alpha_block_money({ ...B, V: V.map(() => 500) }, P);
    expect(o.vol_z).toEqual([null, null, null, null, null, null]);
    expect(o.z_spike).toEqual([null, null, 0, 0, 0, 0]);
  });
  it('is causal: every output at t from the bars up to t equals the whole history at t', () => {
    const n = 300, Cl = Array.from({ length: n }, (_, i) => 1000 + 200 * Math.sin(i / 7) + (i % 13) * 9), Vl = Array.from({ length: n }, (_, i) => 1e6 * (1 + (i % 17 === 0 ? 6 : 0) + Math.abs(Math.sin(i))));
    const L = { O: Cl, H: Cl.map(c => c + 5), L: Cl.map(c => c - 5), C: Cl, V: Vl, T: Cl.map((_, i) => String(i)) };
    const all = F.alpha_block_money(L, { spike_method: 'Combined (AND)' });
    expect(all.spike.filter(v => v === 1).length).toBeGreaterThan(0);
    for (const t of [70, 150, 299]) {
      const cut = { O: Cl.slice(0, t + 1), H: L.H.slice(0, t + 1), L: L.L.slice(0, t + 1), C: Cl.slice(0, t + 1), V: Vl.slice(0, t + 1), T: L.T.slice(0, t + 1) };
      const c = F.alpha_block_money(cut, { spike_method: 'Combined (AND)' });
      for (const k of Object.keys(all)) expect(c[k][t]).toEqual(all[k][t]);
    }
  });
});
