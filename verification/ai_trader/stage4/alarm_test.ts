import { rng } from './tests/fakes.ts';
import { alarms, coinOf, kindsOf, report, signs, strict } from './alarm.ts';
const COLS = ['t', 'c', 'f', 'fu', 's', 'su', 'oi', 'ls', 'fr', 'lo', 'sh', 'tp', 'fv', 'sv'];
/** hourly candles and a contract whose flow comes in bursts of its own; `plant`: after a burst the price moves `plant` times as much for 12 hours */
function made(seed: number, n: number, plant: number) {
  const r = rng(seed), g = () => Math.sqrt(-2 * Math.log(1 - r())) * Math.cos(2 * Math.PI * r()), b: any = { t: [], o: [], h: [], l: [], c: [], v: [] }, rows: any[] = []; let p = 100, oi = 1e6, ls = 1.4, fr = 1e-4, left = 0, vol = .006;
  for (let i = 0; i < n; i++) { vol = Math.exp(Math.log(.006) + .97 * (Math.log(vol) - Math.log(.006)) + .12 * g()); const o = p, ret = vol * g() * (left > 0 ? plant : 1); left--; p *= 1 + ret; const burst = r() < .02, fv = 1e6 * (1 + r()), f = fv * (burst ? .8 * Math.sign(g()) : .15 * g()) , sv = 4e5, s = sv * (burst ? .7 : .1 * g()); if (burst) left = 12;
    oi *= 1 + .003 * g(); ls = Math.max(.4, ls + .02 * g()); fr += 1e-6 * g(); const t = 1700000000 - 1700000000 % 3600 + i * 3600; b.t.push(t); b.o.push(o); b.c.push(p); b.h.push(Math.max(o, p)); b.l.push(Math.min(o, p)); b.v.push(1e4); rows.push([t, p, f / p, f, s / p, s, oi, ls, fr, r() < .1 ? 50 * r() : 0, r() < .1 ? 50 * r() : 0, null, fv, sv]) }
  return { bars: b, docs: [{ ...Object.fromEntries(COLS.map((c, k) => [c, rows.map(q => q[k])])), paid: { t: [], rate: [], h: [] } }] };
}
const coins = (plant: number, n = 9000) => [1, 2, 3, 4].map(s => { const m = made(s * 11, n, plant); return coinOf('T' + s, '1h', m.bars, m.docs) });
const pick = (out: string[], w: string) => out.filter(l => l.includes(w)).map(l => l.slice(0, 330));
for (const plant of [1, 2]) { const o2: string[] = []; strict(coins(plant), '1h', x => o2.push(x)); console.log(`\nstrict, planted x${plant}`); console.log(o2.filter(l => /PRICE|3\+|4\+/.test(l)).map(l => l.slice(0, 260)).join('\n')); const out: string[] = []; const t0 = Date.now(); report(coins(plant), '1h', s => out.push(s)); console.log(`\nplanted x${plant}, ${Date.now() - t0} ms`); for (const w of ['price alone', 'pct 95, 2+ kinds, cool 4h', 'pct 95, F+S', 'D 1h F+S, 4h', 'S 1h absorption']) console.log(pick(out, w).join('\n')) }
// no look ahead: what stood at a candle stands there when the later ones are cut off
const m = made(5, 3000, 1), all = coinOf('A', '1h', m.bars, m.docs), cut = 2500, short = coinOf('A', '1h', Object.fromEntries(Object.entries(m.bars).map(([k, v]: any) => [k, v.slice(0, cut)])), [Object.fromEntries(Object.entries(m.docs[0]).map(([k, v]: any) => [k, Array.isArray(v) ? v.slice(0, cut) : v]))]);
const a = signs(all, 95), z = signs(short, 95), diff = Object.keys(a).filter(k => JSON.stringify(a[k].slice(0, cut)) !== JSON.stringify(z[k])); console.log('\nlook ahead in:', diff.join() || 'none');
const two = (v: any[]) => v.length >= 2, x = alarms(3000, kindsOf(a), two, 4, 500), y = alarms(cut, kindsOf(z), two, 4, 500); console.log('alarms before the cut the same:', JSON.stringify(x.filter(i => i < cut)) === JSON.stringify(y), y.length, 'least gap', Math.min(...y.slice(1).map((v, i) => v - y[i])));
