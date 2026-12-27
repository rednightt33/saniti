/* The seeded walk of the chart-pattern tests (made-up prices, never market data), in a file without imports so that
   verification/pattern_scan/find_cp_instance.ts reads the same bars as tests/calc/cp_instances.ts. */
export interface Walk { T: string[]; O: number[]; H: number[]; L: number[]; C: number[]; V: number[] }
/** the seeded walk: business days from 2019-01-02, regimes of 5 to 34 bars (up, down or flat), prices on a 5-rupiah tick */
export function walk(seed: number, nb: number): Walk {
  let a = seed * 7919 + 13; const r = () => { a |= 0; a = a + 0x6D2B79F5 | 0; let t = Math.imul(a ^ a >>> 15, 1 | a); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296 };
  const tick = (x: number) => Math.max(5, Math.round(x / 5) * 5);
  const B: Walk = { T: [], O: [], H: [], L: [], C: [], V: [] };
  let p = 3000, drift = 0, left = 0, vol = .02;
  for(let d = new Date(Date.UTC(2019, 0, 2)); B.C.length < nb; d.setUTCDate(d.getUTCDate() + 1)) {
    if([0, 6].includes(d.getUTCDay())) continue;
    if(left-- <= 0) { const k = r(); drift = k < .3 ? .004 + r() * .008 : k < .55 ? -(.004 + r() * .008) : (r() - .5) * .002; vol = .012 + r() * .02; left = 5 + Math.floor(r() * 30) }
    const o = p; p = Math.max(50, p * (1 + drift + (r() - .5) * vol * 2));
    B.T.push(d.toISOString().slice(0, 10)); B.O.push(tick(o)); B.H.push(tick(Math.max(o, p) * (1 + r() * .01))); B.L.push(tick(Math.min(o, p) * (1 - r() * .01))); B.C.push(tick(p)); B.V.push(Math.round(1e6 * (0.5 + r())));
  }
  return B;
}
