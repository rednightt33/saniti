/* The mockup's server: the new service's own answers (apps/screener-table/src/screen.ts, the code that will answer the real
   page) over a table of invented figures. A figure is drawn when it is asked for: each stock has a place among the 94 that
   depends on the stock, the indicator and its settings and drifts from day to day, and the filter's spread (sample.ts) turns
   the place into a figure. The same question gives the same answer, and no formula runs in the browser. No market data. */
import { NOBODY, PAST_WHEN, WITHIN, seriesKey, unitOf } from '../../../apps/edge-bff/screener2/src/keys.ts';
import { LINE_DAYS, lineOf } from '../../../apps/edge-bff/screener2/src/line.ts';
import { placeCode } from '../../../apps/screener-table/src/place.ts';
import { Screener } from '../../../apps/screener-table/src/screen.ts';
import { tellCols } from '../../../apps/screener-table/src/words.ts';
import type { Api, Ask, Ind } from '../../../apps/edge-bff/screener2/src/api.ts';

// the seed and the weights are the ones that leave the ready-made screens about as many stocks as the formulas did (sample.ts `presets`)
const SEED = 419707, hash = (s: string) => { let h = 2166136261 ^ SEED; for (let i = 0; i < s.length; i++) h = Math.imul(h ^ s.charCodeAt(i), 16777619); h ^= h >>> 15; h = Math.imul(h, 2246822507); return ((h ^ h >>> 13) >>> 0) / 4294967296 };
const SHARE: Record<string, number> = { Loose: .34, Standard: .2, Strict: .09 }, KNOT = 4;   // the drift turns every KNOT days
/** the parts of a place: the stock's own strength (what makes one stock pass several conditions), the indicator, its settings, the days */
const W = { stock: .25, ind: .5, set: .08, day: .1 };

export function server(d: any, inds: Ind[], radar: { id: string; lv: [string, string][] }[], published: string, timeframes: string[]): Api {
  const R = d.rows as any[], N = R.length, T = R.map(r => r.ticker as string), own = T.map(t => hash(t)), all = Uint16Array.from(R, (_, k) => k), by = new Map(inds.map(i => [i.id, i])), memo = new Map<string, Float32Array>();
  /** each stock's place, 0 to 1, on every day kept (today first) */
  const places = (id: string, key: string): Float32Array => {
    const out = new Float32Array(N * (WITHIN + 1)), a = T.map((t, k) => W.stock * own[k] + W.ind * hash(t + id) + W.set * hash(t + key)), knots = T.map(t => Array.from({ length: 2 + Math.ceil(WITHIN / KNOT) }, (_, j) => hash(t + id + '#' + j)));
    for (let day = 0; day <= WITHIN; day++) { const j = Math.floor(day / KNOT), z = day / KNOT - j, s = a.map((x, k) => x + W.day * (knots[k][j] * (1 - z) + knots[k][j + 1] * z)); [...all].sort((x, y) => s[x] - s[y]).forEach((k, q) => { out[day * N + k] = (q + .15 + .7 * hash(T[k] + id + 'x')) / N }) }
    return out;
  };
  const figure = (q: number[], u: number) => { const x = u * (q.length - 1), k = Math.min(q.length - 2, Math.floor(x)); return q[k] + (q[k + 1] - q[k]) * (x - k) };
  /** a broker trades some of the stocks */
  const traded = (key: string, b: { t: Uint16Array; v: Float32Array; n: number; days: number }) => { const code = key.split('@')[1]; if (!code) return b; const t = b.t.filter(k => hash(T[k] + code) < .45), v = new Float32Array(t.length * b.days); for (let d = 0; d < b.days; d++) t.forEach((k, j) => { v[d * t.length + j] = b.v[d * N + k] }); return { t, v, n: t.length, days: b.days } };
  /** against its own past (past.ts): the stock's place among the others stands for its place among its own days */
  function past(key: string): { t: Uint16Array; v: Float32Array; n: number; days: number } {
    const [base, kind] = key.split('!'), had = memo.get(key), v = had ?? new Float32Array(N * PAST_WHEN); if (!had) { const now = block(base), u = places(base.split('.')[0], key); for (let k = 0; k < N * PAST_WHEN; k++) v[k] = kind === 'sd' ? (u[k] - .5) * 5 : kind === 'pct' ? placeCode(Math.floor(u[k] * 39), Math.floor(u[k] * 39)) : (u[k] - .5) * Math.abs(now.v[k] || 1); memo.set(key, v) } return { t: all, v, n: N, days: PAST_WHEN };
  }
  function block(key: string): { t: Uint16Array; v: Float32Array; n: number; days: number } {
    if (key.includes('!')) return past(key);
    const [name0, broker] = key.split('@'), [series, tf = ''] = name0.split('^'), id = series.slice(0, series.indexOf('.')), i = by.get(id)!, part = series.slice(id.length + 1).split(/[~=]/)[0].split(':'), f = i.f.find(x => x.k === part[0])!; let v = memo.get(key); const days = f.kind === 'number' ? WITHIN + 1 : f.kind === 'line' ? 4 : 2;
    if (v) return { t: all, v, n: N, days }; v = new Float32Array(N * days);
    // a stock's own row (the last price, the day's change, the value traded, the market cap): the figure the table shows beside it
    if (id in R[0]) R.forEach((r, k) => { for (let d = 0; d < days; d++) v![d * N + k] = r[id] ?? NaN });
    else if (broker !== NOBODY) {
      const own = unitOf(i, f, { ...Object.fromEntries(i.p.map(q => [q.k, q.d])), ...Object.fromEntries(i.p.filter(q => !('sum' in q) /* no part of a series' name */).map((q, k) => [q.k, +part[k + 1]])) }), name = `${id}.${f.k}`, q = d.spread[`${name}|${own}`] ?? d.spread[name] ?? [0, 0];
      if (f.kind === 'number') { const scale = own === 'Rp T' ? 1e12 : own === 'Rp B' ? 1e9 : own === 'Rp M' ? 1e6 : 1; places(id + tf, key).forEach((u, k) => { v![k] = figure(q, u) * scale }) }
      else if (f.kind === 'line') { const u = places(id + tf, key), x = (day: number, k: number) => figure(q, u[day * N + k]); for (let k = 0; k < N; k++) { v[k] = x(0, k); v[N + k] = x(0, k) > 0 ? 1 : 2; v[2 * N + k] = v[3 * N + k] = -1; for (let day = 0; day < WITHIN; day++) { const now = x(day, k) > 0, was = x(day + 1, k) > 0; if (now !== was) { const at = (now ? 2 : 3) * N + k; if (v[at] < 0) v[at] = day } } } }
      // the share seen within 1, 5 and 20 days, the stocks taken in the order of their hash
      else { const [a, b, c] = q; for (let k = 0; k < N; k++) { const h = hash(T[k] + series + tf); v[k] = h < a ? 0 : h < b ? 1 + Math.floor((h - a) / (b - a) * 4) : h < c ? 5 + Math.floor((h - b) / (c - b) * 15) : -1; v[N + k] = -1 } }
    }
    memo.set(key, v); return { t: all, v, n: N, days };
  }
  // the Radar's ten newest result days: a stock's place in a list moves a little from day to day, so some stay in it for days; a near miss stands just outside it
  const SEE = 10, DAYS = 40, back = (k: number) => { const d = new Date(d0 + 'T00:00:00Z'); for (; k; k--) do d.setUTCDate(d.getUTCDate() - 1); while (d.getUTCDay() % 6 === 0); return d.toISOString().slice(0, 10) }, d0: string = d.price;
  const seat = (t: string, id: string, k: number) => { const l = id === 'S6D' ? 'S6' : id; return hash(t + l) + (k ? (hash(`${t}${l}~${k}`) - .5) * .05 + (hash(`${t}${l}#${k >> 2}`) - .5) * .06 : 0) }, share = (id: string, level: string) => SHARE[level] * (id === 'S8' ? .5 : id === 'S6D' ? .7 : 1);
  const list = (id: string, level: string, liquid: boolean, k: number) => { const w = share(id, level), out = { hit: [] as number[], run: [] as number[], near: [] as number[] }; R.forEach((r, s) => { if (liquid && (r.adv20_idr ?? 0) < 1e10) return; const x = seat(r.ticker, id, k); if (x < w) { let n = 1; while (k + n < DAYS && seat(r.ticker, id, k + n) < w) n++; out.hit.push(s); out.run.push(n) } else if (x < w * 1.8 && seat(r.ticker, id, k + 1) >= w) out.near.push(s) }); return out };
  const meta = { ...d, published_at: published, same: {}, waiting: {}, empty: [], lists: null, radar: { date: d0, days: Array.from({ length: SEE }, (_, k) => ({ date: back(k), at: Object.fromEntries(radar.map(r => [r.id, Object.fromEntries(r.lv.map(([l]) => [l.toLowerCase(), { broad: list(r.id, l, false, k), liquid: list(r.id, l, true, k) }]))])) })) } };
  // the newest 30 closes, invented backwards from today through the day's and the 5 days' change the table shows
  const i17 = by.get('I17'), five = i17 ? block(`I17.${i17.f[0].k}:${i17.p[0].o.findIndex(o => o.t === '5')}`).v : null;
  R.forEach((r, k) => { const h = (n: number) => hash(r.ticker + '~' + n) - .5, at: [number, number][] = [[0, 1], [1, 1 / (1 + (r.chg_1d_pct ?? 0) / 100)], [5, 1 / (1 + Math.max(-60, five?.[k] ?? 0) / 100)]]; for (const d of [11, 19, 29]) at.push([d, at[at.length - 1][1] * (1 + h(d) * .24)]);
    const xs = Array.from({ length: LINE_DAYS }, (_, d) => { const j = Math.max(1, at.findIndex(a => a[0] >= d)), [a, x] = at[j - 1], [b, y] = at[j]; return (x + (y - x) * (d - a) / (b - a)) * (at.some(z => z[0] === d) ? 1 : 1 + h(100 + d) * .025) }).reverse(); r.line = lineOf(xs); r.d30 = Number(((1 / xs[0] - 1) * 100).toPrecision(5)) });
  const s = new Screener({ file: { id: 'invented', meta }, at: new Map(T.map((t, k) => [t, k])), read: (key: string) => traded(key, block(key)), width: (key: string) => block(key)?.days ?? 0 } as any, { timeframes, indicators: inds, missing: [], radar } as any), ask = (a: Ask) => s.ask(JSON.parse(JSON.stringify(a)));
  return { async meta(liquid, n = 0) { return s.meta(liquid, n) as any }, async screen(a) { const x = ask(a), figs = new Map((x.cols ?? []).map((c: any) => [c.i, block(seriesKey(by.get(c.i)! as any, c))?.v])); return { ...s.screen(x), ...(x.cols ? { cols: tellCols(x as any, by as any, i => { const v = figs.get(i); return v && v.some(y => y < 0) ? -1 : 0 }) } : {}) } as any }, async counts(xs) { await new Promise(r => setTimeout(r)); return xs.map(a => s.count(ask(a))) }, async why(t, a) { return s.why(t, ask(a)) as any }, async find(q) { return s.find(q) } };
}
