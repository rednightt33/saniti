/* EXEC-ASSET-DERIVATIVES (the user 2026-12-27: "Coba pakai 6 yang disarankan", the mockup's "Ok boleh", "Ok" to building them): the
   indicators of a coin's perpetual contract, DV01-DV17. They read `B.D`, the contract's figures on the chart's candles (data/derivatives.ts:
   fetched, never computed from the candles), so without them every output is empty. A value at a candle reads that candle and the
   ones before it only.

   "Unusual" (the user: "apakah outside standard deviation band, percentile"): each value against the last n values up to it, a band of k
   standard deviations around their mean, or their percentiles. */
import { BREAKOUT, BREAK_ON, BREAK_OUTS, breakout } from './breakout';
import { DEFAULTS, F, type Params } from '../../../calc/indicators';
import { MONEY, moneySize, moneyTone, netTone, viewOf } from '../../../data/flowViews';
import { entries } from './entries';
import { exhaustion, EXHAUSTION, EXHAUSTION_OUTS } from './exhaustion';
import { heldOn, type Held } from './held';
import { inventory } from './inventory';

export type Col = (number | null)[];
/** the contract on the candles: c its price, f/fu and s/su taker buy minus taker sell on futures and spot (coins, USDT), oi open interest
    (coins), ls long accounts per short account, fr the running funding rate, paid the last settled one, lo/sh liquidated longs and shorts (coins),
    tp the top traders' long positions per short one, xl/xs longs and shorts opened, yl/ys closed (coins), fv/sv the volume on futures and spot (USDT),
    tl/ts recent longs and shorts at a loss (USDT), el/es the mean price the recent ones came in at, gap the hours the last settled rate is for, due those of the settlement to come, with the rows without a price candle counted with this one; step a candle's seconds, lsBefore the account ratio before the first candle;
    quiet a market that does not trade in every short candle, so that one missing had no trade; held the recent ones of another number of days, from finer rows (index.ts) */
export interface ContractBars { c: Col; f: Col; fu: Col; s: Col; su: Col; oi: Col; ls: Col; fr: Col; lo: Col; sh: Col; paid: Col; tp?: Col; xl?: Col; xs?: Col; yl?: Col; ys?: Col; fv?: Col; sv?: Col; tl?: Col; ts?: Col; el?: Col; es?: Col; gap?: Col; due?: Col; with?: Col; step?: number; lsBefore?: Col;
  quiet?: { futures: boolean; spot: boolean }; held?: (days: number) => Record<keyof Held, Col> | null }

/** the highest percentile a line can stand on: of 300 candles nothing is above the 100th */
export const PCT_MOST = 99.9;

const empty = (n: number): Col => new Array(n).fill(null);
/** a reference line of Absorption (EXEC UD1146, the user 2026-12-31: "ketika spike, either dia naik menembus Bollinger Band ataupun turun"): the bars' own moving average and `ref_sd` standard deviations over and under it, this candle
    counted in, as on a price. The other two lines stand on the bars' size alone, the same on either side of zero */
export const BANDS = 'Bollinger Bands';
/** how many figures a line needs before it stands, this candle's among them */
export const lineOver = (p: Params): number => p.ref === 'Average' || p.ref === BANDS ? Math.max(2, Math.floor(+(p.ref_avg as number) || 20)) : Math.max(5, Math.floor(+(p.ref_len as number) || 100));
/** up, lo: the band's edges; st: 1 above it, -1 below, 0 inside; score: how far (standard deviations from the mean, or the percentile) */
export function measure(v: Col, p: Params): { up: Col; lo: Col; st: Col; score: Col } {
  const N = v.length, n = lineOver(p), up = empty(N), lo = empty(N), st = empty(N), score = empty(N);
  if (p.ref === 'Off') return { up, lo, st, score };
  if (p.ref === 'Average') {                                 // one line, the mean of the last n values up to this one, as the Flow indicators' Reference line (calc/flow.ts refRead)
    const w: number[] = [];
    v.forEach((x, i) => { if (x === null) return; w.push(x); if (w.length > n) w.shift(); if (w.length < n) return;
      const a = w.reduce((s, y) => s + y, 0) / n, eps = 1e-9 * Math.max(1, Math.abs(a)); up[i] = a; st[i] = x > a + eps ? 1 : x < a - eps ? -1 : 0 });
    return { up, lo, st, score };
  }
  const k = +p.ref_sd || 2, q = Math.min(PCT_MOST, Math.max(50, +p.ref_pct || 95));
  if (p.ref === 'Percentile') {
    /* the last n values in order, on one typed array: a value that comes and the one that goes move only what lies between them, and how many are not above a value is found by halving (one
       value can fill the window: a funding rate at rest, hours without a liquidation). A list cut and joined for every candle took twice as long (2026-12-31) */
    const sorted = new Float64Array(n), ring = new Float64Array(n); let m = 0, head = 0;
    const find = (x: number) => { let a = 0, b = m; while (a < b) { const c = (a + b) >> 1; if (sorted[c] < x) a = c + 1; else b = c } return a }, upTo = (x: number) => { let a = 0, b = m; while (a < b) { const c = (a + b) >> 1; if (sorted[c] <= x) a = c + 1; else b = c } return a };
    const at = (z: number) => { const f = (n - 1) * z / 100, g = Math.floor(f); return sorted[g] + (sorted[Math.min(n - 1, g + 1)] - sorted[g]) * (f - g) };
    for (let i = 0; i < N; i++) {
      const x = v[i]; if (x === null) continue;
      if (m < n) { const b = find(x); sorted.copyWithin(b + 1, b, m); sorted[b] = x; ring[m++] = x; if (m < n) continue }
      else { const gone = ring[head]; ring[head] = x; head = head + 1 === n ? 0 : head + 1; const a = find(gone); let b = find(x); if (b > a) { b--; sorted.copyWithin(a, a + 1, b + 1) } else sorted.copyWithin(b + 1, b, a); sorted[b] = x }
      const top = at(q), foot = at(100 - q); up[i] = top; lo[i] = foot; score[i] = 100 * upTo(x) / n; st[i] = x > top ? 1 : x < foot ? -1 : 0;
    }
    return { up, lo, st, score };
  }
  const win: number[] = [];                                  // every value so far, its last n are the window (a shift per candle moved 8,640 values each time)
  let head = 0, gone = 0, fresh = 0, anchor = 0, sum = 0, sq = 0;
  for (let i = 0; i < N; i++) {
    const x = v[i]; if (x === null) continue;
    win.push(x); if (win.length - head > n) gone = win[head++]; if (win.length - head < n) continue;
    /* running sums of the distance from an anchor, taken anew every n values: sums of the figures themselves (billions) would lose the spread */
    if (fresh-- <= 0) { fresh = n; anchor = x; sum = sq = 0; for (let j = head; j < win.length; j++) { const y = win[j] - anchor; sum += y; sq += y * y } }
    else { const a = x - anchor, b = gone - anchor; sum += a - b; sq += a * a - b * b }
    const d = sum / n, m = anchor + d, sd = Math.sqrt(Math.max(0, sq / n - d * d)); up[i] = m + k * sd; lo[i] = m - k * sd; score[i] = sd > 0 ? (x - m) / sd : 0;
    st[i] = x > up[i]! ? 1 : x < lo[i]! ? -1 : 0;
  }
  return { up, lo, st, score };
}
/** a bar's palette index: 0 up, 1 up and unusually so, 2 down, 3 down and unusually so (without a measure every bar is full). A small sale outside the band because selling is
    unusually weak is not an unusual sale (check round audit-5, F4) */
const barTone = (v: Col, st: Col, off: boolean): Col => v.map((x, i) => x === null ? null : (x >= 0 ? 0 : 2) + (off || st[i] === (x >= 0 ? 1 : -1) ? 1 : 0));

/** green above the line, grey at or below it: the Flow indicators' contrast (data/refLine.ts `<k>_hit`) */
const hitOf = (v: Col, st: Col): Col => v.map((x, i) => x === null ? null : st[i] === 1 ? 1 : 0);

const SD = { ref:'Standard deviation', ref_avg:20, ref_sd:2, ref_pct:95, ref_len:100 }, PCT = { ...SD, ref:'Percentile', ref_len:300 }, AVG = { ...PCT, ref:'Average' };
const each = (n: number, f: (i: number) => number | null): Col => Array.from({ length:n }, (_, i) => f(i));
const times = (a: number | null, b: number | null) => a === null || b === null ? null : a * b;

/** each figure is drawn as bars or as a line, whatever it is (the user 2026-12-27: "Untuk semua indikator dibikin 2 opsi deh, bisa di-display as line atau sebagai bar
    chart"): the second form is an output of its own, so each keeps its colours -> the figure it draws */
export const FORMS: Record<string, string> = { cvd_b:'cvd', delta_l:'delta', oi_l:'oi', change_l:'change', rate_l:'rate', paid_l:'paid', short_l:'short', long_l:'long', ls_b:'ls', short_b:'short', z_l:'z', all_b:'all',
  trap_l_l:'trap_l', trap_s_l:'trap_s', ratio_l:'ratio', share_l:'share', imb_l:'imb', net_l:'net', buy_l:'buy', sell_l:'sell', took_l_l:'took_l', took_s_l:'took_s' };
/** UD1121 (the user 2026-12-31: "Kalau dia di luar band, warnanya jangan orange, tapi warnanya seperti liquidated USDT nih, which is lebih pekat"): what is beyond the line that is drawn is full, the rest
    pale. `lit`: 1 beyond the line of a figure with one measure (above an average; outside a band or two percentiles, on either side), 0 within and before there is a line. `paint`: the same with the
    side of zero, as `barTone`: 0 up, 1 up and beyond, 2 down, 3 down and beyond. A small purchase below the band is beyond it too, and is said to be unusually weak. The sizes on two sides have a mark each */
const withMarks = (o: Record<string, Col>, p: Params) => { if ((p.ref ?? 'Off') === 'Off' || !o.st) return o;
  o.lit = o.st.map(x => p.ref === 'Average' ? +(x === 1) : +!!x); const tone = o.tone ?? o.bar;
  if (tone) o.paint = p.ref === 'Average' ? tone : tone.map((x, i) => x === null ? null : (x >= 2 ? 2 : 0) + o.lit[i]!);
  return o };
const bothForms = (o: Record<string, Col>) => { for (const [k, of] of Object.entries(FORMS)) if (of in o) o[k] = o[of]; return o };

/* "Rolling candles (1 = per candle)" (the user 2026-12-28: "identify indikator yang sifatnya futures, tapi tidak ada rolling"), as the stocks' "Rolling days (1 = daily)": the total of the
   last n candles up to this one. A candle in it that is not known leaves the total unknown, never a smaller one (ERRORS M1521); one without a trade adds nothing */
export const rolling = (p: Params) => Math.max(1, Math.floor(+p.roll || 1));
export const rolled = (v: Col, n: number, none?: (i: number) => boolean): Col => {
  if (n === 1) return v; const from = v.findIndex(x => x !== null);
  return v.map((x, i) => { if (x === null || i - n + 1 < from) return null; let sum = 0; for (let j = i - n + 1; j <= i; j++) { const y = v[j]; if (y !== null) sum += y; else if (!none?.(j)) return null } return sum });
};
/** the futures' and the spot's candles that are missing because nobody traded */
const noTrade = (D: ContractBars, spot: boolean) => spot ? D.quiet?.spot ? () => true : undefined : D.quiet?.futures ? (i: number) => D.c[i] === null : undefined;
/* The Reference line (the user 2026-12-29: "Semuanya harus ada sih kotak kayak gini", "kalau applicable"): Off, an average, a percentile or a band of standard deviations, as on every
   other indicator. Two sizes that stand on either side of zero (longs and shorts, opened and closed) are each read against their own last ones: the line of the upper one above
   zero, of the lower one below it. `far`: 1 where a bar is beyond its line, and everywhere without a line */
const beyond = (v: Col, st: Col, p: Params): Col => v.map((x, i) => x === null ? null : p.ref === 'Off' || st[i] === 1 && x > 0 ? 1 : 0);
/** a percentile of zero is no line: hardly a candle had any of it, and the smallest amount would lie beyond it (liquidations of a few cents on a quiet coin read "unusual", ERRORS M1825) */
const aLine = (m: { up: Col; st: Col }, p: Params) => p.ref !== 'Percentile' ? m : { up:m.up.map(x => x === 0 ? null : x), st:m.st.map((x, i) => m.up[i] === 0 ? 0 : x) };
function sided(above: Col, below: Col, p: Params) { const a = aLine(measure(above, p), p), b = aLine(measure(below, p), p); return { up:a.up, lo:under(b.up), far_a:beyond(above, a.st, p), far_b:beyond(below, b.st, p) } }
const under = (v: Col): Col => v.map(x => x === null ? null : -x || 0);
const LARGE = { big_pct:95, big_len:300 }, byPct = (p: Params): Params => ({ ref:'Percentile', ref_pct:p.big_pct, ref_len:p.big_len });

/** the ones that read the candles beside the contract's figures: they follow the running price as well (app/indicators.ts liveIndicators, ERRORS M1848) */
export const READS_CANDLES = new Set<string>();
function add(key: string, defaults: Params, outs: string[], calc: (D: ContractBars, p: Params, n: number, B: { C: number[]; H?: number[]; L?: number[] }) => Record<string, Col>) {
  DEFAULTS[key] = defaults; if (calc.length > 3) READS_CANDLES.add(key);
  F[key] = ((B: any, given: Params = {}) => {
    const n = B.C.length, D = B.D as ContractBars | undefined;
    const p = { ...defaults, ...given }; return bothForms(D ? withMarks(calc(D, p, n, B), p) : Object.fromEntries(outs.map(o => [o, empty(n)])));
  }) as any;
}

for (const [key, coins, usdt] of [['dv_cvd_futures', 'f', 'fu'], ['dv_cvd_spot', 's', 'su']] as const)
  add(key, { show:'Per candle', plot:'Histogram', unit:'Coins', roll:1, ...SD }, ['cvd', 'delta', 'up', 'lo', 'bar', 'hit'], (D, p) => {
    const spot = key === 'dv_cvd_spot', own = D[p.unit === 'USDT' ? usdt : coins], one = p.show === 'Per candle', R = one ? rolling(p) : 1, total = (v: Col) => rolled(v, R, noTrade(D, spot)), delta = total(own);
    let sum = 0; const cvd = own.map(d => d === null ? null : sum += d), v = one ? delta : cvd, m = measure(v, p);
    return { cvd, delta, buyers:buyers(total(D[spot ? 'sv' : 'fv'] ?? empty(own.length)), total(D[usdt]), own.length), ...m, bar:barTone(delta, m.st, p.ref === 'Off'), hit:hitOf(v, m.st) };
  });

/* bars, green above the chosen line and grey at or below it (the user 2026-12-27: "Untuk open interest pakai bar saja ... Kalau dia warna hijau, berarti
   simply current open interest itu di atas ya standard deviation dan lain sebagainya. Coba kamu cek deh indikator institutional versus retailnya": FL34's contrast) */
add('dv_open_interest', { show:'Level', plot:'Histogram', unit:'Coins', change_len:12, ...AVG, ref_len:100 }, ['oi', 'change', 'up', 'lo', 'bar', 'hit'], (D, p, n) => {
  const oi = p.unit === 'USDT' ? each(n, i => times(D.oi[i], D.c[i])) : D.oi, back = Math.max(1, Math.floor(+p.change_len || 12));
  const change = each(n, i => { const a = oi[i], b = i >= back ? oi[i - back] : null; return a === null || !b ? null : (a / b - 1) * 100 });
  const v = p.show === 'Change %' ? change : oi, m = measure(v, p);
  return { oi, change, ...m, bar:barTone(change, m.st, p.ref === 'Off'), hit:hitOf(v, m.st) };
});

/* a year of the rate, for a coin is settled every 1, 4 or 8 hours and the same normal rate then reads 0.005 % or 0.01 % (the user 2026-12-27: "jadi meaningnya straightforward") */
add('dv_funding', { show:'Running rate', per:'A year', plot:'Histogram', ...PCT }, ['rate', 'paid', 'up', 'lo', 'bar', 'hit'], (D, p) => {
  const by = (v: Col, hours?: Col): Col => v.map((x, i) => times(x, p.per === 'A payment' ? 100 : 100 * 365 * 24 / (hours?.[i] ?? 8))), rate = by(D.fr, D.due ?? D.gap), paid = by(D.paid, D.gap), v = p.show === 'Paid rate' ? paid : rate, m = measure(v, p);
  return { rate, paid, ...m, bar:barTone(v, m.st, p.ref === 'Off'), hit:hitOf(v, m.st) };
});

add('dv_liquidations', { plot:'Histogram', unit:'USDT', roll:1, ...PCT, ref_sd:3, ref_pct:97 }, ['short', 'long', 'bar_s', 'bar_l', 'up', 'lo'], (D, p, n) => {
  const side = (v: Col) => rolled(p.unit === 'USDT' ? each(n, i => times(v[i], D.c[i])) : v, rolling(p), noTrade(D, false)), short = side(D.sh), long = side(D.lo);
  const { up, lo, far_a, far_b } = sided(short, long, p); return { short, long:under(long), bar_s:far_a, bar_l:far_b, up, lo };
});

/* the short side alone (the user 2026-12-27: "short interest-nya belum ada ya"): of 100 accounts with a position, how many are short */
add('dv_short_interest', { plot:'Line', ...PCT, ref:'Off' }, ['short', 'up', 'lo', 'bar', 'hit'], (D, p) => {
  const short = D.ls.map(x => x === null ? null : 100 / (1 + x)), m = measure(short, p);
  return { short, usual:measure(short, PCT).st, ...m, bar:barTone(short, m.st, true), hit:hitOf(short, m.st) };
});

add('dv_long_short', { show:'Long %', plot:'Line', ...PCT, ref:'Off' }, ['ls', 'up', 'lo', 'bar', 'hit'], (D, p) => {
  const ls = D.ls.map(x => x === null ? null : p.show === 'Long %' ? 100 * x / (1 + x) : p.show === 'Short %' ? 100 / (1 + x) : x), m = measure(ls, p);
  return { ls, usual:measure(ls, PCT).st, ...m, bar:barTone(ls, m.st, true), hit:hitOf(ls, m.st) };
});

/* the user 2026-12-27 ("tambahin aja usul A dan usul B jadi separate indicators"), after "BTC malah value-nya di atas 1 terus":
   A: how far the ratio is from the coin's own usual, in standard deviations from its mean of the last days, whatever the timeframe */
const DAY = 86400, HOURS = 3600, FEWEST = 20;
add('dv_ls_zscore', { plot:'Histogram', days:30, sd:2 }, ['z', 'up', 'lo', 'bar', 'ls', 'mean'], (D, p, n) => {
  const before = D.lsBefore ?? [], k = Math.max(.1, +p.sd || 2), len = Math.max(FEWEST, Math.round(Math.max(1, +p.days || 30) * DAY / (D.step ?? DAY)));
  const m = measure([...before, ...D.ls], { ref:'Standard deviation', ref_sd:1, ref_len:len }), cut = (v: Col) => v.slice(before.length), z = cut(m.score), up = cut(m.up), lo = cut(m.lo);
  return { z, up:each(n, i => z[i] === null ? null : k), lo:each(n, i => z[i] === null ? null : -k), bar:z.map(x => x === null ? null : (x >= 0 ? 0 : 2) + (Math.abs(x) > k ? 1 : 0)), ls:D.ls, mean:each(n, i => up[i] === null ? null : (up[i]! + lo[i]!) / 2) };
});
/* B: all accounts against the top traders (the fifth of the accounts with the largest margin), both as the share that is long: accounts for all, the size of the positions for the top */
const long = (v: Col): Col => v.map(x => x === null || x === undefined ? null : 100 * x / (1 + x));
add('dv_ls_top', { plot:'Line', ...SD, ref:'Off', ref_of:'Top traders' }, ['all', 'top', 'up', 'lo'], (D, p, n) => { const all = long(D.ls), top = D.tp ? long(D.tp) : empty(n), { up, lo, st } = measure(p.ref_of === 'All accounts' ? all : top, p); return { all, top, up, lo, st, other:top.map(x => x === null ? null : 0) } });

/* who opened and who closed (the user 2026-12-27: "Long open hijau pekat, Long close hijau muda, Short merah pekat, short close merah muda"; "Yang saya maksud cara 2 adalah
   cara 2 di sini"): opened above zero, closed below it. In percent of the open interest the candle, or the first of the rolling ones, began with (what is open at its end less what
   was added), or in USDT at each candle's price ("in value"). The bars of one side stand on each other: `open_l` and `close_l` are drawn to the end of both, with the shorts in front */
/** the usual names, by the way of the price over the candle (UD1051, the user 2026-12-30: "maybe diganti namanya dengan istilah umum"): open interest up with the price a long buildup, against it
    a short buildup; open interest down with the price a long unwinding, against it a short covering. One of the four for each candle; none where the price stands still. The Terminal opens with it (registry.json); a reader that names no reading gets the one by who was aggressive, as before:
    the AI traders and the AI chat, whose words say so */
export const byPrice = (p: Params) => p.by === 'Price direction';
function buildups(D: ContractBars, n: number): Col[] {
  const out = [empty(n), empty(n), empty(n), empty(n)];
  for (let i = 1; i < n; i++) { const a = D.oi[i - 1], b = D.oi[i], c = D.c[i - 1], d = D.c[i]; if (a === null || b === null || c === null || d === null) continue;
    const move = b - a, up = d > c; for (const o of out) o[i] = 0; if (move && d !== c) out[move > 0 ? up ? 0 : 1 : up ? 3 : 2][i] = Math.abs(move) }
  return out;
}
add('dv_oi_flow', { plot:'Histogram', unit:'% of OI', roll:1, ...SD, ref:'Off' }, ['open_l', 'open_s', 'close_l', 'close_s', 'xl', 'xs', 'yl', 'ys', 'up', 'lo'], (D, p, n) => {
  const value = p.unit === 'USDT', parts = (byPrice(p) ? buildups(D, n) : [D.xl, D.xs, D.yl, D.ys]).map(v => rolled(!v ? empty(n) : value ? v.map((x, i) => times(x, D.c[i])) : v, rolling(p))), net = (i: number) => parts[0][i]! + parts[1][i]! - parts[2][i]! - parts[3][i]!;
  const by = each(n, i => { if (parts.some(v => v[i] === null)) return null; if (value) return 1; const began = D.oi[i] === null ? 0 : D.oi[i - rolling(p)] ?? (byPrice(p) ? 0 : D.oi[i]! - net(i));      // what was open before is read, and only where it is not known counted back from the parts, which leave out what nobody knows (check round 2026-12-30, A3-1-F8)
    return began > 0 ? 100 / began : null });
  const [xl, xs, yl, ys] = parts.map(v => v.map((x, i) => times(x, by[i]))), both = (a: Col, b: Col) => each(n, i => a[i] === null || b[i] === null ? null : a[i]! + b[i]!);
  const opened = both(xl, xs), closed = both(yl, ys), { up, lo, far_a, far_b } = sided(opened, closed, p);
  return { up, lo, far_a, far_b, open_l:opened, open_s:xs, close_l:under(closed), close_s:under(ys), xl, xs, yl:under(yl), ys:under(ys) };
});

/* what is left of the longs and shorts opened in the last days and is at a loss now (the user 2026-12-27: "Long trap, short trap, seberapa besar"), longs below zero, shorts above it;
   and the mean price the recent ones came in at, on the price. The published figures are of 3 days, counted from the 5 minutes; any other number is counted here (held.ts) */
const of = (v: Col | undefined, n: number) => v ?? empty(n);
export const PUBLISHED_DAYS = 3, trapDays = (p: Params) => Math.max(1, Math.floor(+(p.days ?? PUBLISHED_DAYS)) || 1);
/** from the chart's own candles, where no finer rows are given */
const heldHere = (D: ContractBars, days: number, n: number) => { const step = D.step ?? HOURS, at = (v: Col | undefined, i: number) => v?.[i] ?? null, t = Array.from({ length:n }, (_, i) => i * step), ends = t.map(x => x + step);
  return heldOn(t.map((x, i) => ({ t:x, end:ends[i], c:D.c[i], oi:D.oi[i], xl:at(D.xl, i), xs:at(D.xs, i), yl:at(D.yl, i), ys:at(D.ys, i) })), days, t, ends) };
/* longs against shorts (the user 2026-12-28: "long dibagi short", "A dan B jadikan 1, bisa di opsikan"): the longs' part of both around 50 %, and how many times one side is the other,
   on a logarithmic axis around 1× so that 4× more longs stands as high as 4× more shorts lies low. One side is often nearly nothing: the bars stop at RATIO_TOP */
export const RATIO_TOP = 10;
add('dv_trap', { show:'USDT', plot:'Histogram', days:PUBLISHED_DAYS, ...PCT }, ['trap_l', 'trap_s', 'big_l', 'big_s', 'in_l', 'in_s', 'px', 'share', 'ratio', 'tone', 'up', 'lo'], (D, p, n) => {
  const days = trapDays(p), H: Partial<Record<keyof Held, Col>> = days === PUBLISHED_DAYS ? D : (D.held ? D.held(days) : heldHere(D, days, n)) ?? {}, l = of(H.tl, n), s = of(H.ts, n), sizes = sided(s, l, p);
  const share = each(n, i => l[i] === null || s[i] === null || l[i]! + s[i]! <= 0 ? null : 100 * l[i]! / (l[i]! + s[i]!) - 50), top = Math.log10(RATIO_TOP), fold = (v: number) => Math.max(-top, Math.min(top, v));
  /* the line of a comparison is measured on the longs' part, in both views, so that they mark the same candles. Farther out than the bars go it is not drawn: at their end it looked passed by none and touched by all (A3-1-F6) */
  const m = measure(share, p), line = (v: Col): Col => v.map(x => { if (x === null) return null; const y = Math.max(-50, Math.min(50, x)), r = Math.log10((50 + y) / (50 - y)); return p.show !== 'Long ÷ short' ? y : Math.abs(r) < top ? r : null }), one = p.show === 'Long %' || p.show === 'Long ÷ short';
  return { share, ratio:share.map((x, i) => x === null ? null : fold(Math.log10(l[i]! / s[i]!))), tone:barTone(share, m.st, p.ref === 'Off'), ...(one ? { st:m.st } : {}), up:one ? line(m.up) : sizes.up, lo:one ? line(m.lo) : sizes.lo, trap_l:under(l), trap_s:s, big_l:sizes.far_b, big_s:sizes.far_a, in_l:of(H.el, n), in_s:of(H.es, n), px:D.c };
});
/* over the chart's own candles, each candle's average of what came in since the first one; the chart itself counts a chosen period from the contract's rows (entryDef.ts) */
add('dv_entry', {}, ['in_l', 'in_s', 'in_b'], (D, _p, n) => {
  const at = (v: Col | undefined, i: number) => v?.[i] ?? null, E = entries(Array.from({ length:n }, (_, i) => ({ t:i * HOURS, c:D.c[i], su:D.su[i], oi:D.oi[i], xl:at(D.xl, i), xs:at(D.xs, i), yl:at(D.yl, i), ys:at(D.ys, i) })), 0, n * HOURS);
  return { in_l:E.long.line, in_s:E.short.line, in_b:E.spot.line };
});

/* levels of price, not a figure per candle: counted from the contract's rows and the candles by liqLevelsDef.ts */
add('dv_liq_levels', {}, [], () => ({}));
/* the same over the chart's own candles from the first one; the chart counts from a chosen candle (inventoryDef.ts) */
for (const key of ['dv_inventory', 'dv_inventory_price']) add(key, {}, ['inv_oi', 'inv_l', 'inv_s', 'inv_b'], (D, _p, n) => {
  const [xl, xs, yl, ys] = [D.xl, D.xs, D.yl, D.ys].map(v => of(v, n)), I = inventory(Array.from({ length:n }, (_, t) => ({ t, c:D.c[t], oi:D.oi[t], xl:xl[t], xs:xs[t], yl:yl[t], ys:ys[t], s:D.s[t], su:D.su[t] })), 0, n, true, 1); return { inv_oi:I.oi, inv_l:I.longs, inv_s:I.shorts, inv_b:I.spot };
});

/* who hits the offer (HAKA) and who the bid (HAKI) ("siapa yang makan kanan, which is HAKA, how aggressive they are"): in the four views of data/flowViews.ts (EXEC UD1172). Imbalance and Net are read against the normal range of the net, the other two
   as before. A reader that names no view gets the buyers' part against its 95th percentile, as before (the AI traders and the coin's chat, whose words say so); the Terminal opens with what registry.json says */
const buyers = (V: Col | undefined, U: Col, n: number): Col => each(n, i => { const v = V?.[i] ?? null, u = U[i]; return v === null || v <= 0 || u === null ? null : 50 + 50 * u / v });
for (const [key, v, u] of [['dv_taker_futures', 'fv', 'fu'], ['dv_taker_spot', 'sv', 'su']] as const)
  add(key, { show:'Flow share', plot:'Histogram', roll:1, ...PCT, ref_len:100, ...MONEY }, ['imb', 'share', 'buy', 'sell', 'net', 'net_v', 'tone', 'big_b', 'big_s', 'pct', 'st', 'up', 'lo', 'money', 'size', 'mtone', 'ntone', 'dot', 'score'], (D, p, n) => {
    const total = (x: Col | undefined) => rolled(x ?? empty(n), rolling(p), noTrade(D, key === 'dv_taker_spot')), V = total(D[v]), U = total(D[u]), pct = buyers(V, U, n), view = viewOf(p.show), known = (c: Col): Col => each(n, i => pct[i] === null ? null : c[i]!);
    const net = known(U), money = known(V), ofNet = view === 'imb' || view === 'net', m = measure(ofNet ? net : pct, p), { st } = m, side = (sign: number): Col => each(n, i => pct[i] === null ? null : (V[i]! + sign * U[i]!) / 2), off = p.ref === 'Off';
    /* the buyers' part has one line on either side; bought and sold in USDT are two sizes, each with its own; the net has its normal range */
    const from50 = (v: Col): Col => v.map(x => x === null ? null : x - 50), share = from50(pct), imb = share.map(x => x === null ? null : 2 * x), buy = side(1), sell = side(-1), far = (s: number): Col => pct.map((x, i) => x === null ? null : off || st[i] === s ? 1 : 0);
    const size = moneySize(money, +(p.money_pct as number), +(p.money_len as number)), out = { imb, share, buy, sell:under(sell), net, net_v:net, money, size, mtone:moneyTone(imb, size), tone:barTone(share, st, off), pct, st, dot:empty(n), ntone:empty(n), score:empty(n) };
    if (view === 'value') { const { up, lo, far_a, far_b } = sided(buy, sell, p); return { ...out, big_b:far_a, big_s:far_b, up, lo } }
    if (!ofNet) return { ...out, big_b:far(1), big_s:far(-1), up:from50(m.up), lo:from50(m.lo) };
    /* outside: beyond a band or a percentile on either side; past an average on the bar's own side of zero, as the buyers' part */
    const dot = net.map((x, i) => x === null || off || m.up[i] === null ? null : p.ref === 'Average' ? +(st[i] === (x >= 0 ? 1 : -1)) : +(st[i] !== 0));
    return { ...out, big_b:far(1), big_s:far(-1), up:m.up, lo:m.lo, score:m.score, dot, ntone:netTone(net, dot, off) };
  });
/* futures and spot in one pane, each named ("mesti di-specify nih. Pasarnya itu apa?"): how lopsided each is against its own usual (the mean distance from 50 % of the candles
   before, 100 at first), futures nearest to zero, spot on top of it, or on the other side of zero when it disagrees */
const strength = (pct: Col, N: number): Col => { const w: number[] = []; let sum = 0, old = 0; return pct.map(x => { if (x === null) return null; const d = Math.abs(x - 50), out = w.length - old < N ? null : sum > 0 ? (x - 50) / (sum / N) : 0; w.push(d); sum += d; if (w.length - old > N) sum -= w[old++]; return out }) };
add('dv_strength', { plot:'Histogram', roll:1, big_len:100, ...SD, ref:'Off' }, ['up_s', 'up_f', 'dn_s', 'dn_f', 'fut', 'spot', 'pf', 'ps', 'up', 'lo'], (D, p, n) => {
  const N = Math.max(5, Math.floor(+p.big_len || 100)), total = (x: Col | undefined, spot: boolean) => rolled(x ?? empty(n), rolling(p), noTrade(D, spot)), pf = buyers(total(D.fv, false), total(D.fu, false), n), ps = buyers(total(D.sv, true), total(D.su, true), n), fut = strength(pf, N), spot = strength(ps, N), on = (g: (f: number, s: number) => number): Col => each(n, i => fut[i] === null ? null : g(fut[i]!, spot[i] ?? 0));
  const up_s = on((f, s) => Math.max(0, f) + Math.max(0, s)), dn_s = on((f, s) => Math.min(0, f) + Math.min(0, s)), { up, lo, far_a, far_b } = sided(up_s, under(dn_s), p);
  return { up, lo, far_a, far_b, up_f:on(f => Math.max(0, f)), up_s, dn_f:on(f => Math.min(0, f)), dn_s, fut, spot, pf, ps };
});

/* absorption (the user 2026-12-27): a net flow on futures and how little of it reached the price. What the price usually does for such a flow is the line through zero of the
   candles before, 300 at first; the part the price did not follow is what somebody took in. Large: the flow above the 95th percentile of those and less than a quarter of the usual
   move, both settings. Rolling: the flow of the last candles and the price since the one before them, against totals of as many candles that end before these begin */
export function absorbed(D: ContractBars, p: Params, n: number) {
  const N = Math.max(5, Math.floor(+p.big_len || 300)), R = rolling(p), most = Math.max(0, +(p.moved ?? 25)) / 100, net = rolled(D.fu, R, noTrade(D, false)), ret = each(n, i => { const a = D.c[i], b = i >= R ? D.c[i - R] : null; return a === null || !b ? null : 100 * (a / b - 1) }), { up:size, score } = measure(net.map((x, i) => x === null || ret[i] === null ? null : Math.abs(x)), byPct({ ...p, big_len:N }));
  const usual = empty(n), took = empty(n), big = empty(n), w: [number, number][] = [], wait: [number, number, number][] = []; let xy = 0, xx = 0, old = 0, next = 0, edge: number | null = null;
  for (let i = 0; i < n; i++) {
    const x = net[i], y = ret[i]; if (x === null || y === null) continue;
    while (next < wait.length && wait[next][0] <= i - R) { const [j, a, b] = wait[next++]; w.push([a, b]); xy += a; xx += b; if (w.length - old > N) { const o = w[old++]; xy -= o[0]; xx -= o[1] } edge = size[j] }
    if (w.length - old === N && xx > 0 && xy > 0 && edge !== null) { const e = xy / xx * x, done = e ? y / e : 1; usual[i] = e; took[i] = -x * Math.min(1, Math.max(0, 1 - done)) || 0; big[i] = Math.abs(x) > edge && done < most ? 1 : 0 }
    wait.push([i, x * y, x * x]);
  }
  return { net, ret, usual, took, big, score };
}
/** the two views of Absorption (EXEC UD1184, the user 2027-01-02: "V3 sudah OK", "Bangun versi 3"): all of the flow with the part that was held in colour and that part in %, or the part alone. Who names none gets the part alone,
    which is what a chart saved before shows (registry.json `was`). No figure is another one for it: it is how it is drawn, a flow bought standing above zero in both */
export const FLOW_VIEW = 'Flow and %', flowView = (p: Params): boolean => p.show === FLOW_VIEW;
/** the settings `of` that the view drawn with `p` reads: all of the flow has no reference line, and one chosen for the other view is not taken unseen into an alert or told to the chat. Left out, not put to Off: an alert that stands keeps
    the one it has when its chart is turned to that view */
export const seenParams = (p: Params, of: Params = p): Params => flowView(p) ? Object.fromEntries(Object.entries(of).filter(([k]) => !/^(?:ref|band)(?:_|$)/.test(k))) : of;
/** what that view draws and says beside the part itself. flow: the net flow where a usual move is known to hold it against; part: how much of it the price did not follow, in %, not cut to 0 to 100 (below 0 the price went further than
    usual, above 100 the other way); effort: how many % of the last candles, itself among them, had a flow no larger */
export function inFlow(a: { net: Col; ret: Col; usual: Col; score: Col }): { flow: Col; part: Col; effort: Col } {
  const known = (f: (i: number) => number): Col => a.usual.map((e, i) => e === null ? null : f(i)); return { flow:known(i => a.net[i]!), part:known(i => a.usual[i] ? 100 * (1 - a.ret[i]! / a.usual[i]!) : 0), effort:known(i => a.score[i] ?? 0) };
}
/** the bars of an absorption against Bollinger Bands: marked is one beyond the band on its own side of zero. A small one under a band that stands high is a weak candle, no spike the other way */
export function bands(v: Col, p: Params): { up: Col; lo: Col; mid: Col; big: Col } {
  const m = measure(v, { ...p, ref:BANDS }); return { up:m.up, lo:m.lo, mid:m.up.map((u, i) => u === null ? null : (u + m.lo[i]!) / 2), big:v.map((x, i) => x === null ? null : m.st[i] && m.st[i] === Math.sign(x) ? 1 : 0) };
}
const ABSORB = { roll:1, moved:25, ...LARGE, ...PCT, ref:'Off' };
/** with a reference line what is marked is what lies beyond it, and not the two limits. A candle holds back selling or buying, never both, and one of them can be rare: both directions
    are one size, with its line on either side of zero (a line of their own would stand on zero, and the smallest bar beyond it) */
function marked(D: ContractBars, p: Params, n: number) {
  const a = absorbed(D, p, n); if (p.ref === 'Off') return { ...a, up:empty(n), lo:empty(n), mid:empty(n) }; if (p.ref === BANDS) return { ...a, ...bands(a.took, p) };
  const size = a.took.map(x => x === null ? null : Math.abs(x)), m = measure(size, p); return { ...a, big:beyond(size, m.st, p), up:m.up, lo:under(m.up), mid:empty(n) };
}
add('dv_absorption', { plot:'Histogram', ...ABSORB }, ['took_l', 'took_s', 'big', 'net', 'ret', 'usual', 'up', 'lo', 'mid', 'flow', 'part', 'effort'], (D, p, n) => { const a = marked(D, p, n); return { ...a, ...inFlow(a), took_l:a.took.map(x => x === null ? null : Math.max(0, x)), took_s:a.took.map(x => x === null ? null : Math.min(0, x)) } });
add('dv_bubbles', { ...ABSORB }, ['held', 'shown', 'net', 'ret', 'usual'], (D, p, n) => { const a = marked(D, p, n); return { ...a, held:a.took.map((x, i) => a.big[i] === 1 ? x : null), shown:a.big } });

/* DV20 (EXEC-EXHAUSTION): the signs that the side which moved the price is running out; the rule stands in exhaustion.ts */
/* DV21: how well a breakout is supported; the rule stands in breakout.ts */
/** what is usual, by the contract's figures: a new price counts the breakouts again, not these */
const USUAL = new WeakMap<object, Map<string, Col>>();
add('dv_breakout', BREAKOUT, BREAK_OUTS, (D, p, n, B) => {
  const N = Math.max(5, Math.floor(+p.usual_len || 300)), /** a support that is off is not counted, nor its figures read: an alert waits for what it reads alone (open interest comes after the candle) */ usual = (on: string, v: () => Col, pct: unknown): Col => { if (p[on] === false) return []; const k = `${on}|${pct}|${N}`; let kept = USUAL.get(D); if (!kept) USUAL.set(D, kept = new Map()); let st = kept.get(k); if (!st) kept.set(k, st = measure(v(), { ref:'Percentile', ref_pct:pct, ref_len:N }).st); return st }, C = B.C, H = B.H ?? C, L = B.L ?? C, clear = +p.clear_atr || 0;
  const flow = usual('on_flow', () => D.fu, p.flow_pct), vol = usual('on_vol', () => D.fv, p.vol_pct), spot = usual('on_spot', () => D.su, p.spot_pct), oi = usual('on_oi', () => D.oi.map((x, i) => { const a = i ? D.oi[i - 1] : null; return x === null || !a ? null : x / a - 1 }), p.oi_pct), fr = usual('fund', () => D.fr, p.fund_pct);
  const of = (v: Col, is: (x: number, s: number) => boolean) => (i: number, s: 1 | -1) => v[i] === null || v[i] === undefined ? -1 : +is(v[i]!, s);
  /** what funding stands at while nobody pays more: the rate seen most often in the candles before, where it stands on a tenth of them or more; zero without one */
  const resting = (i: number) => { const seen = new Map<number, number>(); let rest = 0, most = 0; for (let j = Math.max(0, i - N + 1); j <= i; j++) { const y = D.fr[j]; if (y === null || y === undefined) continue; const k = (seen.get(y) ?? 0) + 1; seen.set(y, k); if (k > most) { most = k; rest = y } } return most * 10 >= N ? Math.max(rest, 0) : 0 };
  /** crowded to the side of the breakout: far by funding's own habit, and truly so: longs pay more than at rest, or shorts pay at all */
  const crowded = (i: number, s: 1 | -1) => { const x = D.fr[i]; return x === null || x === undefined || fr[i] === null ? -1 : +(fr[i] === s && (s > 0 ? x > resting(i) : x < 0)) };
  return breakout(C, H, L, p, [of(flow, (x, s) => x === s), of(vol, x => x === 1), (_i, _s, far) => Number.isNaN(far) ? -1 : +(far >= clear - 1e-9), of(oi, x => x === 1), of(spot, (x, s) => x === s)], BREAK_ON, crowded);
});
add('dv_exhaustion', EXHAUSTION, EXHAUSTION_OUTS, (D, p, n, B) => exhaustion(D, p, n, B, { absorbed, measure, rolled }, noTrade(D, false)));
