/* EXEC-ASSET-DERIVATIVES (the user 2026-12-27: "Coba pakai 6 yang disarankan", the mockup's "Ok boleh", "Ok" to building them): the
   indicators of a coin's perpetual contract, DV01-DV07. They read `B.D`, the contract's figures on the chart's candles (data/derivatives.ts:
   fetched, never computed from the candles), so without them every output is empty. A value at a candle reads that candle and the
   ones before it only.

   "Unusual" (the user: "apakah outside standard deviation band, percentile"): each value against the last n values up to it, a band of k
   standard deviations around their mean, or their percentiles. */
import { DEFAULTS, F, type Params } from '../../../calc/indicators';

type Col = (number | null)[];
/** the contract on the candles: c its price, f/fu and s/su taker buy minus taker sell on futures and spot (coins, USDT), oi open interest
    (coins), ls long accounts per short account, fr the running funding rate, paid the last settled one, lo/sh liquidated longs and shorts (coins) */
export interface ContractBars { c: Col; f: Col; fu: Col; s: Col; su: Col; oi: Col; ls: Col; fr: Col; lo: Col; sh: Col; paid: Col }

const empty = (n: number): Col => new Array(n).fill(null);
/** up, lo: the band's edges; st: 1 above it, -1 below, 0 inside; score: how far (standard deviations from the mean, or the percentile) */
export function measure(v: Col, p: Params): { up: Col; lo: Col; st: Col; score: Col } {
  const N = v.length, n = Math.max(5, Math.floor(+p.ref_len || 100)), up = empty(N), lo = empty(N), st = empty(N), score = empty(N);
  if (p.ref === 'Off') return { up, lo, st, score };
  if (p.ref === 'Average') {                                 // one line, the mean of the last n values up to this one, as the Flow indicators' Reference line (calc/flow.ts refRead)
    const m = Math.max(2, Math.floor(+p.ref_avg || 20)), w: number[] = [];
    v.forEach((x, i) => { if (x === null) return; w.push(x); if (w.length > m) w.shift(); if (w.length < m) return;
      const a = w.reduce((s, y) => s + y, 0) / m, eps = 1e-9 * Math.max(1, Math.abs(a)); up[i] = a; st[i] = x > a + eps ? 1 : x < a - eps ? -1 : 0 });
    return { up, lo, st, score };
  }
  const k = +p.ref_sd || 2, q = Math.min(99.9, Math.max(50, +p.ref_pct || 95)), pct = p.ref === 'Percentile';
  const win: number[] = [], sorted: number[] = [];
  let gone = 0, fresh = 0, anchor = 0, sum = 0, sq = 0;
  const find = (x: number) => { let a = 0, b = sorted.length; while (a < b) { const m = (a + b) >> 1; if (sorted[m] < x) a = m + 1; else b = m } return a };
  const at = (z: number) => { const f = (n - 1) * z / 100, g = Math.floor(f); return sorted[g] + (sorted[Math.min(n - 1, g + 1)] - sorted[g]) * (f - g) };
  for (let i = 0; i < N; i++) {
    const x = v[i]; if (x === null) continue;
    win.push(x); if (pct) sorted.splice(find(x), 0, x);
    if (win.length > n) { gone = win.shift()!; if (pct) sorted.splice(find(gone), 1) }
    if (win.length < n) continue;
    if (pct) {
      up[i] = at(q); lo[i] = at(100 - q);
      let c = find(x); while (c < n && sorted[c] === x) c++;
      score[i] = 100 * c / n;
    } else {
      /* running sums of the distance from an anchor, taken anew every n values: sums of the figures themselves (billions) would lose the spread */
      if (fresh-- <= 0) { fresh = n; anchor = x; sum = sq = 0; for (const y of win) { sum += y - anchor; sq += (y - anchor) * (y - anchor) } }
      else { const a = x - anchor, b = gone - anchor; sum += a - b; sq += a * a - b * b }
      const d = sum / n, m = anchor + d, sd = Math.sqrt(Math.max(0, sq / n - d * d)); up[i] = m + k * sd; lo[i] = m - k * sd; score[i] = sd > 0 ? (x - m) / sd : 0;
    }
    st[i] = x > up[i]! ? 1 : x < lo[i]! ? -1 : 0;
  }
  return { up, lo, st, score };
}
/** the palette's index: a line 0 inside the band, 1 above, 2 below; a bar 0 up, 1 up and unusual, 2 down, 3 down and unusual (without a measure every bar is full) */
const lineTone = (st: Col): Col => st.map(x => x === null ? 0 : x > 0 ? 1 : x < 0 ? 2 : 0);
const barTone = (v: Col, st: Col, off: boolean): Col => v.map((x, i) => x === null ? null : (x >= 0 ? 0 : 2) + (off || st[i] ? 1 : 0));

/** green above the line, grey at or below it: the Flow indicators' contrast (data/refLine.ts `<k>_hit`) */
const hitOf = (v: Col, st: Col): Col => v.map((x, i) => x === null ? null : st[i] === 1 ? 1 : 0);

const SD = { ref:'Standard deviation', ref_avg:20, ref_sd:2, ref_pct:95, ref_len:100 }, PCT = { ...SD, ref:'Percentile', ref_len:300 }, AVG = { ...PCT, ref:'Average' };
const each = (n: number, f: (i: number) => number | null): Col => Array.from({ length:n }, (_, i) => f(i));
const times = (a: number | null, b: number | null) => a === null || b === null ? null : a * b;

/** each figure is drawn as bars or as a line, whatever it is (the user 2026-12-27: "Untuk semua indikator dibikin 2 opsi deh, bisa di-display as line atau sebagai bar
    chart"): the second form is an output of its own, so each keeps its colours -> the figure it draws */
export const FORMS: Record<string, string> = { cvd_b:'cvd', delta_l:'delta', oi_l:'oi', change_l:'change', rate_l:'rate', paid_l:'paid', short_l:'short', long_l:'long', ls_b:'ls', short_b:'short' };
const bothForms = (o: Record<string, Col>) => { for (const [k, of] of Object.entries(FORMS)) if (of in o) o[k] = o[of]; return o };

function add(key: string, defaults: Params, outs: string[], calc: (D: ContractBars, p: Params, n: number) => Record<string, Col>) {
  DEFAULTS[key] = defaults;
  F[key] = ((B: any, given: Params = {}) => {
    const n = B.C.length, D = B.D as ContractBars | undefined;
    return bothForms(D ? calc(D, { ...defaults, ...given }, n) : Object.fromEntries(outs.map(o => [o, empty(n)])));
  }) as any;
}

for (const [key, coins, usdt] of [['dv_cvd_futures', 'f', 'fu'], ['dv_cvd_spot', 's', 'su']] as const)
  add(key, { show:'Per candle', plot:'Histogram', unit:'Coins', ...SD }, ['cvd', 'delta', 'up', 'lo', 'tone', 'bar', 'hit'], (D, p) => {
    const delta = D[p.unit === 'USDT' ? usdt : coins], one = p.show === 'Per candle';
    let sum = 0; const cvd = delta.map(d => d === null ? null : sum += d), v = one ? delta : cvd, m = measure(v, p);
    return { cvd, delta, ...m, tone:lineTone(m.st), bar:barTone(delta, m.st, p.ref === 'Off'), hit:hitOf(v, m.st) };
  });

/* bars, green above the chosen line and grey at or below it (the user 2026-12-27: "Untuk open interest pakai bar saja ... Kalau dia warna hijau, berarti
   simply current open interest itu di atas ya standard deviation dan lain sebagainya. Coba kamu cek deh indikator institutional versus retailnya": FL34's contrast) */
add('dv_open_interest', { show:'Level', plot:'Histogram', unit:'Coins', change_len:12, ...AVG, ref_len:100 }, ['oi', 'change', 'up', 'lo', 'tone', 'bar', 'hit'], (D, p, n) => {
  const oi = p.unit === 'USDT' ? each(n, i => times(D.oi[i], D.c[i])) : D.oi, back = Math.max(1, Math.floor(+p.change_len || 12));
  const change = each(n, i => { const a = D.oi[i], b = i >= back ? D.oi[i - back] : null; return a === null || !b ? null : (a / b - 1) * 100 });
  const v = p.show === 'Change %' ? change : oi, m = measure(v, p);
  return { oi, change, ...m, tone:lineTone(m.st), bar:barTone(change, m.st, p.ref === 'Off'), hit:hitOf(v, m.st) };
});

add('dv_funding', { show:'Running rate', plot:'Histogram', ...PCT }, ['rate', 'paid', 'up', 'lo', 'tone', 'bar', 'hit'], (D, p) => {
  const rate = D.fr.map(x => times(x, 100)), paid = D.paid.map(x => times(x, 100)), v = p.show === 'Paid rate' ? paid : rate, m = measure(v, p);
  return { rate, paid, ...m, tone:lineTone(m.st), bar:barTone(v, m.st, p.ref === 'Off'), hit:hitOf(v, m.st) };
});

add('dv_liquidations', { plot:'Histogram', unit:'Coins', ...PCT, ref_sd:3, ref_pct:97 }, ['short', 'long', 'bar_s', 'bar_l'], (D, p, n) => {
  const side = (v: Col) => p.unit === 'USDT' ? each(n, i => times(v[i], D.c[i])) : v, short = side(D.sh), long = side(D.lo);
  const large = (v: Col) => { const { st } = measure(v, p); return v.map((x, i) => x === null ? null : p.ref === 'Off' || (st[i] === 1 && x > 0) ? 1 : 0) };
  return { short, long:long.map(x => x === null ? null : -x || 0), bar_s:large(short), bar_l:large(long) };
});

/* the short side alone (the user 2026-12-27: "short interest-nya belum ada ya"): of 100 accounts with a position, how many are short */
add('dv_short_interest', { plot:'Histogram', ...AVG }, ['short', 'up', 'lo', 'tone', 'bar', 'hit'], (D, p) => {
  const short = D.ls.map(x => x === null ? null : 100 / (1 + x)), m = measure(short, p);
  return { short, ...m, tone:lineTone(m.st), bar:barTone(short, m.st, true), hit:hitOf(short, m.st) };
});

add('dv_long_short', { show:'Ratio', plot:'Histogram', ...AVG }, ['ls', 'up', 'lo', 'tone', 'bar', 'hit'], (D, p) => {
  const ls = D.ls.map(x => x === null ? null : p.show === 'Long %' ? 100 * x / (1 + x) : p.show === 'Short %' ? 100 / (1 + x) : x), m = measure(ls, p);
  return { ls, ...m, tone:lineTone(m.st), bar:barTone(ls, m.st, true), hit:hitOf(ls, m.st) };
});
