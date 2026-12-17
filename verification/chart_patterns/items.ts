/* EXEC-CHART-PATTERNS: the two kinds of made items a review round mixes into the engine's candidates, shared by the
   sampler (sample.ts) and the user's gallery (gallery.ts) so that both draw the same thing.
   - a TRAP: a real candidate's lines moved along its own stock by `shift` bars and rescaled to the closes there (lines
     that fit no swing: a reviewer who calls it eligible is too lenient);
   - a CONTROL: a clean synthetic flag (not market data, never counted as accuracy). */
import type { Pattern } from '../../apps/edge-bff/chartpatterns/src/index.ts';
import type { Stock } from './replay.ts';

export function rng(seed: number) { let a = seed >>> 0; return () => { a = a + 0x6D2B79F5 | 0; let t = Math.imul(a ^ a >>> 15, 1 | a); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296 } }

export function transplant(p: Pattern, s: Stock, shift: number): Pattern {
  const x1 = p.anchors[1].index, k = s.C[x1 + shift] / s.C[x1], mv = (i: number) => i + shift;
  return { ...p, anchors: p.anchors.map(a => ({ ...a, index: mv(a.index), price: a.price * k })),
    lines: p.lines.map(l => ({ ...l, slope: l.slope * k, a: { index: mv(l.a.index), price: l.a.price * k }, b: { index: mv(l.b.index), price: l.b.price * k } })),
    levels: { ...p.levels, breakout: p.levels.breakout * k, target: p.levels.target === null ? null : p.levels.target * k, invalidation: p.levels.invalidation * k },
    times: { ...p.times, start: mv(p.times.start), confirmed: (p.times.confirmed as number) + shift } };
}

export function synthetic(seed: number, dir: 1 | -1): Stock {
  const r = rng(seed), c: number[] = []; let p = 1000;
  for(let i = 0; i < 70; i++) { p += (r() - 0.5) * 8; c.push(p) }
  for(let i = 0; i < 3; i++) { p -= 4 + r() * 3; c.push(p) }
  const pole = 6 + Math.floor(r() * 5); for(let i = 0; i < pole; i++) { p += 22 + r() * 10; c.push(p) }
  const legs = [[-1, 3 + Math.floor(r() * 2)], [1, 3], [-1, 3 + Math.floor(r() * 2)]];
  for(const [sg, n] of legs) for(let i = 0; i < n; i++) { p += sg * (sg < 0 ? 9 + r() * 4 : 6 + r() * 3); c.push(p) }
  for(let i = 0; i < 4; i++) { p += 16 + r() * 8; c.push(p) }
  const closes = dir === 1 ? c : c.map(v => 2600 - v);
  const s: Stock = { ticker: 'SYNTHETIC', T: [], O: [], H: [], L: [], C: [], V: [], dropped: 0 };
  closes.forEach((v, i) => { const o = i ? closes[i - 1] : v, w = 2 + r() * 3; s.T.push('s' + String(i).padStart(4, '0')); s.O.push(o); s.C.push(v); s.H.push(Math.max(o, v) + w); s.L.push(Math.min(o, v) - w); s.V.push(1000) });
  return s;
}
