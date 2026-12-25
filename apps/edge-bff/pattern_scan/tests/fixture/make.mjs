/* EXEC-CHART-PATTERNS F3, tests only: made-up data in the shapes of verification/pattern_scan/CONTRACT.md section 2 (a scan
   result and each stock's bars), for the look check (tests/look/serve.mjs). Invented tickers (four letters ending in Q, K, X
   or A, none a listed stock), invented companies and prices: a stock's bars are drawn around one pattern of the engine's 36
   types (the geometry of mockup v8's example generator), so the chart has a pattern to show. Never part of the production
   build (tests/bundle.test.mjs). No market data.
   Mockup v9 (PS-R3, PS-R5): 15m rows too (no tight flag under 1 hour, CP68), and the bars of a stock on a timeframe where it
   has no pattern of its own made from its daily bars (or its coarsest series): a daily bar split into its sessions' slots
   (its low and its high each on one of them, the mockup's fineOf), or finer bars gathered into a coarser one; an intraday
   series made so keeps its newest 1,500 bars (the intraday files' window), so a daily pattern's start can be before it.
   D5 (EXEC-REFINE-23DEC, the user 2026-12-23: the first view shows three times the pattern's length of history): a stock's own
   series holds OLDER more bars before the ones its pattern was drawn on, as the published files hold years; `held` (an
   option of build) lets a derived intraday series keep more, for the glides on a daily pattern's 15m candles. */

/* ---------- deterministic random ---------- */
export function rng(seed) { let a = seed >>> 0; return () => { a |= 0; a = a + 0x6D2B79F5 | 0; let t = Math.imul(a ^ a >>> 15, 1 | a); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296 } }
const ri = (r, a, b) => a + Math.floor(r() * (b - a + 1));
const pick = (r, arr) => arr[Math.floor(r() * arr.length)];

/* ---------- the catalogue (the page's model.ts SHAPES; a template per shape) ---------- */
const SHAPES = [
  ['flag', 'bullish_flag', 'bearish_flag', 'bf'], ['pen', 'bullish_pennant', 'bearish_pennant', 'bp'], ['tfl', 'bullish_tight_flag', 'bearish_tight_flag', 'tfl'],
  ['cw', 'continuation_up', 'continuation_down', 'cw'], ['bc', 'rally_base_rally', 'drop_base_drop', 'bc'], ['brv', 'drop_base_rally', 'rally_base_drop', 'brv'],
  ['sw', 'resistance_breakout', 'support_breakdown', 'sw'], ['asc', 'ascending_triangle_up', 'ascending_triangle_down', 'asc', 'desc'], ['desc', 'descending_triangle_up', 'descending_triangle_down', 'desc', 'asc'],
  ['sym', 'symmetrical_triangle_up', 'symmetrical_triangle_down', 'tri'], ['rect', 'rectangle_up', 'rectangle_down', 'rect'], ['wedge', 'falling_wedge', 'rising_wedge', 'fw'],
  ['dbl', 'double_bottom', 'double_top', 'db'], ['tpl', 'triple_bottom', 'triple_top', 'tb'], ['hs', 'inverse_head_and_shoulders', 'head_and_shoulders', 'ihs'],
  ['ch', 'cup_and_handle', 'inverted_cup_and_handle', 'ch'], ['cb', 'cup_breakout', 'inverted_cup_breakout', 'cb'], ['csh', 'cup_short_handle', 'inverted_cup_short_handle', 'csh'],
];
/* the templates (x from 0 to 1 over the formation, y around 1), the points' roles as the engine names them, the breakout line
   (up: through two points), the lower line (dn), the invalidation point, the pole */
const TPL = {
  db: { pts: [[0, 1.22], [.33, .90], [.60, 1.04], [.88, .905]], roles: ['', 'extreme_1', 'neckline_1', 'extreme_2'], up: [2, 2], inv: 3, kind: 'rev' },
  tb: { pts: [[0, 1.20], [.22, .90], [.40, 1.03], [.58, .893], [.75, 1.035], [.92, .905]], roles: ['', 'extreme_1', 'neckline_1', 'extreme_2', 'neckline_2', 'extreme_3'], up: [4, 4], inv: 5, kind: 'rev' },
  ihs: { pts: [[0, 1.18], [.20, .95], [.34, 1.05], [.52, .86], [.70, 1.065], [.88, .95]], roles: ['', 'shoulder_left', 'neckline_1', 'head', 'neckline_2', 'shoulder_right'], up: [2, 4], inv: 5, kind: 'rev' },
  bf: { pts: [[0, .78], [.38, 1.10], [.52, 1.02], [.66, 1.075], [.82, .995]], roles: ['pole_start', 'pole_end', 'channel_low_1', 'channel_high_2', 'channel_low_2'], up: [1, 3], dn: [2, 4], inv: 4, pole: [0, 1], kind: 'chan' },
  bp: { pts: [[0, .78], [.38, 1.10], [.52, .99], [.66, 1.07], [.84, 1.015]], roles: ['pole_start', 'pole_end', 'channel_low_1', 'channel_high_2', 'channel_low_2'], up: [1, 3], dn: [2, 4], inv: 4, pole: [0, 1], kind: 'chan' },
  tfl: { pts: [[0, .80], [.55, 1.10], [.86, 1.035]], roles: ['pole_start', 'pole_end', 'pullback_low'], up: [1, 1], inv: 2, pole: [0, 1], kind: 'rev' },
  cw: { pts: [[0, .76], [.36, 1.10], [.50, 1.00], [.62, 1.065], [.80, .975]], roles: ['pole_start', 'pole_end', null, null, 'correction_low'], up: [1, 1], inv: 4, pole: [0, 1], kind: 'rev' },
  bc: { pts: [[0, .80], [.34, 1.06], [.44, 1.015], [.55, 1.05], [.66, 1.02], [.78, 1.048], [.9, 1.025]], roles: ['leg_start', 'leg_end', 'base_1', 'base_2', 'base_3', 'base_4', 'base_5'], up: [1, 1], inv: 4, pole: [0, 1], kind: 'rev' },
  brv: { pts: [[0, 1.26], [.34, .95], [.44, .99], [.55, .962], [.66, .996], [.78, .968], [.9, .985]], roles: ['leg_start', 'leg_end', 'base_1', 'base_2', 'base_3', 'base_4', 'base_5'], up: [4, 4], inv: 1, pole: [0, 1], kind: 'rev' },
  sw: { pts: [[0, .86], [.06, 1.04], [.2, .962], [.35, 1.042], [.5, .958], [.65, 1.038], [.8, .964], [.92, 1.0]], roles: ['', 'box_high_1', 'box_low_1', 'box_high_2', 'box_low_2', 'box_high_3', 'box_low_3', ''], up: [1, 3], dn: [2, 4], inv: 4, kind: 'chan', box: 1 },
  asc: { pts: [[0, .92], [.08, 1.10], [.25, .93], [.45, 1.10], [.65, .99], [.85, 1.098]], roles: ['', 'touch_1', 'touch_2', 'touch_3', 'touch_4', 'touch_5'], up: [1, 3], dn: [2, 4], inv: 4, kind: 'chan' },
  desc: { pts: [[0, 1.22], [.08, 1.17], [.25, .94], [.45, 1.08], [.65, .94], [.85, 1.01]], roles: ['', 'touch_1', 'touch_2', 'touch_3', 'touch_4', 'touch_5'], up: [1, 3], dn: [2, 4], inv: 4, kind: 'chan' },
  fw: { pts: [[0, 1.25], [.08, 1.20], [.25, 1.00], [.45, 1.1075], [.62, .945], [.80, 1.02], [.92, .90]], roles: ['', 'touch_1', 'touch_2', 'touch_3', 'touch_4', 'touch_5', 'touch_6'], up: [1, 5], dn: [2, 6], inv: 6, kind: 'chan' },
  tri: { pts: [[0, .95], [.05, 1.12], [.22, .88], [.45, 1.08], [.65, .94], [.85, 1.04]], roles: ['', 'touch_1', 'touch_2', 'touch_3', 'touch_4', 'touch_5'], up: [1, 5], dn: [2, 4], inv: 4, kind: 'chan' },
  rect: { pts: [[0, .92], [.08, 1.08], [.25, .93], [.45, 1.08], [.65, .93], [.85, 1.075]], roles: ['', 'touch_1', 'touch_2', 'touch_3', 'touch_4', 'touch_5'], up: [1, 3], dn: [2, 4], inv: 4, kind: 'chan' },
  ch: { pts: [[0, .95], [.05, 1.10], [.45, .82], [.78, 1.095], [.87, 1.025], [.95, 1.08]], roles: ['', 'lip_left', 'bottom', 'lip_right', 'handle_low', ''], up: [3, 5], inv: 4, cup: [1, 2, 3], kind: 'cup' },
  cb: { pts: [[0, .95], [.05, 1.10], [.45, .82], [.86, 1.095], [.89, 1.075], [.93, 1.09]], roles: ['', 'lip_left', 'bottom', 'lip_right', 'handle_low', ''], up: [3, 5], inv: 4, cup: [1, 2, 3], kind: 'cup' },
  csh: { pts: [[0, .95], [.05, 1.10], [.45, .82], [.82, 1.095], [.86, 1.05], [.92, 1.085]], roles: ['', 'lip_left', 'bottom', 'lip_right', 'handle_low', ''], up: [3, 5], inv: 4, cup: [1, 2, 3], kind: 'cup' },
};
const SECTORS = ['Financials', 'Basic Materials', 'Energy', 'Infrastructures', 'Consumer Cyclicals', 'Consumer Non-Cyclicals', 'Industrials', 'Properties', 'Technology', 'Healthcare', 'Transportation'];
const KIND = { Financials: 'Bank', 'Basic Materials': 'Mineral', Energy: 'Energi', Infrastructures: 'Infrastruktur', 'Consumer Cyclicals': 'Ritel', 'Consumer Non-Cyclicals': 'Pangan', Industrials: 'Industri', Properties: 'Properti', Technology: 'Digital', Healthcare: 'Medika', Transportation: 'Logistik' };
const WORDS = ['Beta', 'Nusa', 'Arta', 'Cipta', 'Graha', 'Jaya', 'Karya', 'Mitra', 'Prima', 'Sarana', 'Tirta', 'Bumi', 'Daya', 'Lintas', 'Mega', 'Surya', 'Tunas', 'Wahana', 'Indah', 'Sentosa'];

/* ---------- the bars' keys (the exchange's clock, WIB): weekdays to the newest session ---------- */
export const LAST_DAY = '2026-12-14';
const slotRange = (a, b, step) => { const o = []; for (let m = a; m <= b; m += step) o.push(`${String(Math.floor(m / 60)).padStart(2, '0')}:${String(m % 60).padStart(2, '0')}`); return o };
/* 15m: 22 bars a session (09:00-11:45, 13:30-15:45), as the mockup's draw */
const SLOTS = { '1D': [null], '4h': ['09:00', '13:00'], '1h': ['09:00', '10:00', '11:00', '13:00', '14:00', '15:00'], '15m': [...slotRange(540, 705, 15), ...slotRange(810, 945, 15)] };
export const TF_MIN = { '15m': 15, '1h': 60, '4h': 240, '1D': 1440 };
const BPY = { '1D': 250, '4h': 500, '1h': 1500, '15m': 1500 };
/** the newest bars an intraday file holds */
export const INTRADAY_HELD = 1500;
/** the bars a stock's own file holds before the ones its pattern was drawn on */
const OLDER = { '1D': 1000, '4h': 1000, '1h': 1000, '15m': 1000 };
const KEYS = {};
function keysFor(tf, n) {
  const k = `${tf}:${n}`; if (KEYS[k]) return KEYS[k];
  const s = SLOTS[tf], out = []; const d = new Date(LAST_DAY + 'T00:00:00Z'); let si = s.length - 1;
  while (out.length < n) { const day = d.toISOString().slice(0, 10); out.push(s[si] ? `${day} ${s[si]}` : day); si--; if (si < 0) { si = s.length - 1; do d.setUTCDate(d.getUTCDate() - 1); while (d.getUTCDay() === 0 || d.getUTCDay() === 6) } }
  return (KEYS[k] = out.reverse());
}

/* ---------- one stock's bars around one pattern, and the pattern's row ---------- */
const lineY = (A, B, x) => (A[0] === B[0] ? A[1] : A[1] + (B[1] - A[1]) * (x - A[0]) / (B[0] - A[0]));
function series(st, tf, type, tpl, stage, seed, len = 0) {
  const r = rng(seed), T = TPL[tpl], dir = SHAPES.find(s => s[1] === type) ? 1 : -1, mirror = dir === -1;
  const Nf = len || ri(r, tf === '1D' ? 70 : 60, tf === '1D' ? 130 : 120), N = BPY[tf], pre = Math.max(Math.round(Nf * 1.4), N - Nf - ri(r, 10, 40));
  const ax = T.pts.map(p => pre + Math.round(p[0] * Nf)); let ys = T.pts.map(p => p[1]); const L = T.pts.length - 1;
  const sk = [[0, ys[0]]];
  if (T.kind === 'cup') { const [a, , c] = T.cup; for (let i = 0; i <= L; i++) { if (i > a && i <= c) { const x0 = ax[a], x1 = ax[c], R0 = (ys[a] + ys[c]) / 2, Mc = R0 - ys[T.cup[1]], st2 = Math.max(2, Math.round((x1 - x0) / 8)); for (let x = x0 + st2; x < x1; x += st2) { const u = (x - x0) / (x1 - x0); sk.push([x, lineY([x0, ys[a]], [x1, ys[c]], x) - Mc * (1 - Math.pow(2 * u - 1, 2))]) } } if (i >= c || i <= a) sk.push([ax[i], ys[i]]) } }
  else for (let i = 0; i <= L; i++) sk.push([ax[i], ys[i]]);
  sk.shift();
  { let y = ys[0], x = ax[0]; const hist = [], sc = Math.sqrt(N / 250); while (x > 14) { x -= Math.round(ri(r, 8, 20) * sc); y = Math.max(.68, Math.min(1.4, y + (r() - .5) * .16)); hist.push([Math.max(0, x), y]) } hist.push([0, y + (r() - .5) * .05]); hist.reverse().forEach(p => sk.unshift(p)); sk.sort((a, b) => a[0] - b[0]) }
  const U = T.up, neck = x => (U[0] === U[1] ? ys[U[0]] : lineY([ax[U[0]], ys[U[0]]], [ax[U[1]], ys[U[1]]], x));
  const lower = T.dn ? (x => lineY([ax[T.dn[0]], ys[T.dn[0]]], [ax[T.dn[1]], ys[T.dn[1]]], x)) : null;
  let M = T.pole ? Math.abs(ys[T.pole[1]] - ys[T.pole[0]]) * (tpl === 'brv' ? .5 : 1) : T.kind === 'cup' ? (ys[1] + ys[3]) / 2 - ys[2] : T.kind === 'chan' ? neck(ax[T.up[0]]) - lower(ax[T.up[0]]) : tpl === 'ihs' ? neck(ax[3]) - ys[3] : neck(ax[1]) - Math.min(...ys.slice(1));
  M *= .92 + r() * .16;
  const invY = T.kind === 'chan' && !T.pole ? Math.min(ys[T.dn[0]], ys[T.dn[1]]) : ys[T.inv];
  let bBar = null, hitBar = null, failBar = null, provisional = false;
  if (stage === 'forming') { const f = .55 + r() * .25, e = ax[L - 1] + Math.max(3, Math.round(f * (ax[L] - ax[L - 1]))); while (sk.length && sk[sk.length - 1][0] >= e) sk.pop(); const yEnd = ys[L - 1] + (ys[L] - ys[L - 1]) * (.85 + r() * .1); sk.push([e, yEnd]); ys = ys.slice(); ys[L] = yEnd; ax[L] = e; provisional = true }
  else if (stage === 'awaiting') { const e = ax[L] + ri(r, 6, 16); sk.push([e, neck(e) - (.005 + r() * .03)]) }
  else if (stage === 'confirmed') { const post = ri(r, 10, 28); bBar = ax[L] + Math.round(post * (.35 + r() * .3)); sk.push([bBar - 1, neck(bBar - 1) - .012], [bBar, neck(bBar) + .012], [ax[L] + post, neck(bBar) + M * (.2 + r() * .55)]) }
  else if (stage === 'reached') { const post = ri(r, 16, 34); bBar = ax[L] + Math.round(post * .3); hitBar = ax[L] + Math.round(post * .78); sk.push([bBar - 1, neck(bBar - 1) - .01], [bBar, neck(bBar) + .014], [hitBar, neck(bBar) + M * 1.04], [ax[L] + post, neck(bBar) + M * (.92 + r() * .12)]) }
  else if (stage === 'failed') { const post = ri(r, 8, 18); failBar = ax[L] + post - ri(r, 1, 3); sk.push([failBar, invY - .02], [ax[L] + post, invY - .03 - r() * .02]) }
  else { const post = ri(r, 32, 46); sk.push([ax[L] + Math.round(post * .5), neck(ax[L] + post * .5) - .04], [ax[L] + post, neck(ax[L] + post) - .03]) }
  sk.sort((a, b) => a[0] - b[0]);
  const n = sk[sk.length - 1][0] + 1, close = new Array(n); let k = 0;
  for (let x = 0; x < n; x++) { while (k < sk.length - 2 && sk[k + 1][0] < x) k++; let a = sk[k], b = sk[Math.min(k + 1, sk.length - 1)]; if (x < a[0]) b = a; const fr = b[0] === a[0] ? 0 : (x - a[0]) / (b[0] - a[0]); const base = a[1] + (b[1] - a[1]) * fr, amp = (Math.abs(b[1] - a[1]) * .18 + .008) * Math.sin(Math.PI * fr); close[x] = base + (r() - .5) * 2 * amp }
  const to = bBar !== null ? bBar : n;
  for (let x = ax[1]; x < to; x++) { const nk = neck(x); if (close[x] > nk - .003) close[x] = nk - .003 - r() * .006; if (lower && x <= ax[L] && close[x] < lower(x) + .002) close[x] = lower(x) + .002 + r() * .006 }
  const bars = []; let prev = close[0];
  for (let x = 0; x < n; x++) { const o = prev + (r() - .5) * .006, c = close[x], w = .003 + r() * .009; bars.push({ o, c, h: Math.max(o, c) + w * r(), l: Math.min(o, c) - w * r() }); prev = c }
  ax.forEach((x, i) => { if (i === 0 || x >= n) return; const isLow = i === L ? ys[L] < ys[L - 1] : ys[i] < ys[i - 1] && ys[i] < ys[Math.min(i + 1, L)]; const b = bars[x]; if (isLow) { b.l = ys[i]; b.c = Math.max(b.c, ys[i] + .004); b.o = Math.max(b.o, ys[i] + .006); b.h = Math.max(b.h, b.o, b.c) } else { b.h = ys[i]; b.c = Math.min(b.c, ys[i] - .004); b.o = Math.min(b.o, ys[i] - .006); b.l = Math.min(b.l, b.o, b.c) } });
  const tick = p => (p < 200 ? 1 : p < 500 ? 2 : p < 2000 ? 5 : p < 5000 ? 10 : 25), toP = y => st.base * (mirror ? 2 - y : y), rp = p => { const t = tick(p); return Math.max(t, Math.round(p / t) * t) };
  const pb = bars.map(b => { const o = rp(toP(b.o)), c = rp(toP(b.c)), h = rp(toP(mirror ? b.l : b.h)), l = rp(toP(mirror ? b.h : b.l)); return { o, c, h: Math.max(h, o, c), l: Math.min(l, o, c) } });
  const keys = keysFor(tf, n), last = n - 1, C = pb[last].c, d = dir;
  // a continuation box breaks at its highest high after the pole's end (the engine's line, ERRORS M1328), a little beyond the pole's end
  const boxTop = () => { const e = bBar !== null ? bBar : n; let v = toP(ys[1]); for (let x = ax[1] + 1; x < e; x++) v = mirror ? Math.min(v, pb[x].l) : Math.max(v, pb[x].h); return v };
  const neckP = x => toP(neck(x)), Mp = st.base * M, xb = bBar !== null ? bBar : last, B = tpl === 'cw' ? boxTop() : neckP(xb), Tg = B + d * Mp, I = toP(invY);
  const anchors = ax.map((x, i) => ({ role: T.roles[i], t: keys[x], price: rp(toP(ys[i])), kind: ((ys[i] < (ys[i - 1] ?? 9)) !== mirror) ? 'L' : 'H', provisional: provisional && i === L }))
    .filter((a, i) => a.role && ax[i] < n);
  const lines = [];
  if (T.pole) lines.push({ role: 'pole', a: { t: keys[ax[T.pole[0]]], price: rp(toP(ys[T.pole[0]])) }, b: { t: keys[ax[T.pole[1]]], price: rp(toP(ys[T.pole[1]])) } });
  if (T.kind === 'chan') {
    const endX = Math.min(ax[L], last), up = { role: mirror ? 'lower' : 'upper', a: { t: keys[ax[U[0]]], price: rp(neckP(ax[U[0]])) }, b: { t: keys[endX], price: rp(neckP(endX)) } };
    const lw = { role: mirror ? 'upper' : 'lower', a: { t: keys[ax[T.dn[0]]], price: rp(toP(lower(ax[T.dn[0]]))) }, b: { t: keys[endX], price: rp(toP(lower(endX))) } };
    lines.push(up, lw);
  } else lines.push({ role: 'neckline', a: { t: keys[ax[U[0]]], price: rp(tpl === 'cw' ? B : neckP(ax[U[0]])) }, b: { t: keys[Math.min(ax[L], last)], price: rp(tpl === 'cw' ? B : neckP(Math.min(ax[L], last))) } });
  // a continuation box as the engine sends it: its low too, at the invalidation's price; this page does not draw it (CP204 (3))
  if (tpl === 'cw') lines.push({ role: 'box_low', a: { t: keys[ax[1]], price: rp(I) }, b: { t: keys[Math.min(ax[L], last)], price: rp(I) } });
  const detBar = Math.min(last, ax[L - 1] + 5), valBar = stage === 'forming' ? null : Math.min(last, ax[L] + 5);
  const act = ['forming', 'awaiting', 'confirmed'].includes(stage), pre2 = stage === 'forming' || stage === 'awaiting';
  const outBar = hitBar ?? failBar ?? (stage === 'expired' ? last : null);
  const noBreak = bBar === null && (stage === 'failed' || stage === 'expired');
  const progress = bBar !== null && (stage === 'confirmed' || stage === 'reached') && d * (Tg - B) > 0 ? d * (C - B) / (d * (Tg - B)) : null;
  let rr = null; if (pre2 || stage === 'confirmed') { const rw = d * (Tg - C), rk = d * (C - I); if (rw > 0 && rk > 0) rr = rw / rk }
  const row = {
    ticker: st.tk, name: st.name, sector: st.sec, tf, id: `${type}:${ax[1]}:${ax[L]}`, type, dir: d, stage,
    textbook: false, lower_tf: false, box_bars: null, vol_ratio: null,
    t_start: keys[Math.max(0, ax[0])], t_seen: keys[detBar], t_complete: valBar == null ? null : keys[valBar], t_confirmed: bBar == null ? null : keys[bBar], t_outcome: outBar == null ? null : keys[outBar],
    /* CP83 (CONTRACT.md `end_kind`, `end_reason`): this fixture's failed and expired patterns end before a breakout, so they
       are "not broken out", with no target and no invalidation and the engine's words for why */
    close: C, breakout: rp(B), target: noBreak ? null : rp(Tg) > 0 ? rp(Tg) : null, invalidation: noBreak ? null : rp(I), height: rp(Mp),
    end_kind: stage === 'reached' ? 'reached' : noBreak ? 'no_breakout' : null,
    end_reason: stage === 'reached' ? 'reached its target' : stage === 'failed' ? (d === 1 ? 'broke the other way: closed below the lower line' : 'broke the other way: closed above the upper line')
      : stage === 'expired' ? 'ran out of time: the pattern took too long to break out' : null,
    to_breakout: bBar == null ? (B - C) / C : null, to_target: noBreak ? null : (Tg - C) / C, progress, rr, age_bars: bBar != null ? last - bBar : last - detBar,
    anchors, lines, value20: null, rvol: null,
  };
  const vol = pb.map(() => Math.round(1e5 + r() * 4e6));
  return { row, bars: { ticker: st.tk, tf, t: keys, o: pb.map(b => b.o), h: pb.map(b => b.h), l: pb.map(b => b.l), c: pb.map(b => b.c), v: vol }, act };
}

/** the made-up market: `stocks` invented stocks, each with at most one pattern per timeframe (most on the shapes the
    engine finds most: tight flags, waves, bases, sideways breaks) */
export function build(o = {}) {
  const R = rng(o.seed ?? 20261217), n = o.stocks ?? 900, used = new Set(), stocks = [];
  const C = 'BCDGJKLMNPRSTVXZ', V = 'AEIOU';
  while (stocks.length < n) {
    const tk = pick(R, C.split('')) + pick(R, V.split('')) + pick(R, C.split('')) + pick(R, 'QKXA'.split('')); if (used.has(tk)) continue; used.add(tk);
    const sec = pick(R, SECTORS), name = (stocks.length === 3 ? 'Pt ' : '') + `${KIND[sec]} ${pick(R, WORDS)} ${pick(R, WORDS)} Tbk`;
    stocks.push({ tk, sec, name, base: pick(R, [80, 140, 260, 420, 690, 1150, 1840, 2750, 4300, 6900, 9400]) * (0.8 + R() * 0.4), val: Math.exp(Math.log(2e8) + R() * Math.log(1500)) });
  }
  const W = { tfl: 6, cw: 6, bc: 4, brv: 3, sw: 5, flag: 2, pen: 2, asc: 1, desc: 1, sym: 1.5, rect: 1, wedge: 1.5, dbl: 1, tpl: .6, hs: .8, ch: 1, cb: .8, csh: .6 }, wt = Object.values(W).reduce((a, b) => a + b, 0);
  const shapeAt = r => { let v = r() * wt; for (const k in W) { if ((v -= W[k]) < 0) return k } return 'tfl' };
  const stW = [['forming', 22], ['awaiting', 28], ['confirmed', 24], ['reached', 11], ['failed', 10], ['expired', 5]], tot = stW.reduce((s, a) => s + a[1], 0);
  const stageAt = r => { let v = r() * tot; for (const [s, w] of stW) if ((v -= w) < 0) return s; return 'awaiting' };
  const rows = [], bars = new Map();
  const T3 = rng(99);
  const add = (st, tf, rr) => {
    const want = shapeAt(rr), sh = SHAPES.find(s => s[0] === want), dn = rr() < 0.45, type = dn ? sh[2] : sh[1], tpl = dn && sh[4] ? sh[4] : sh[3];
    const s = sh[0];
    if (tf === '15m' && s === 'tfl') { rr(); rr(); return }                  // CP68: no tight flag under 1 hour
    const { row, bars: b } = series(st, tf, type, tpl, stageAt(rr), Math.floor(rr() * 1e9));
    row.textbook = (s === 'flag' || s === 'pen' || s === 'tfl' || type === 'rally_base_drop') && T3() < 0.3;
    row.box_bars = s === 'sw' ? Math.max(tf === '15m' ? 30 : 0, Math.round(15 + T3() * 45)) : null;  // CP214: no Lower TF under 1 hour
    row.lower_tf = s === 'sw' && row.box_bars < 30;
    row.vol_ratio = s === 'flag' || s === 'pen' ? +(0.35 + T3() * 1.1).toFixed(2) : null;
    row.value20 = st.val; row.rvol = +(0.4 + Math.pow(T3(), 1.6) * 2.8).toFixed(2);
    rows.push(row); bars.set(`${st.tk}|${tf}`, b);
  };
  for (const st of stocks) for (const tf of ['1h', '4h', '1D']) { if (R() >= 0.62) continue; add(st, tf, R) }
  // PS-R3: 15m rows from a stream of their own (the rows above stay as they were)
  const R15 = rng((o.seed ?? 20261217) + 15);
  for (const st of stocks) { if (R15() >= 0.62) continue; add(st, '15m', R15) }
  /* D5: a short pattern (4 bars), as the one the user opened (a 1D bearish tight flag), on the first stock without a 1D row */
  const shortOn = stocks.find(st => !bars.has(`${st.tk}|1D`));
  if (shortOn) { const { row, bars: b } = series(shortOn, '1D', 'bearish_tight_flag', 'tfl', 'awaiting', 4242, 5); row.value20 = shortOn.val; row.rvol = 1; rows.push(row); bars.set(`${shortOn.tk}|1D`, b) }
  const made = new Map();
  /** a stock's bars of a timeframe it has no pattern on: from its daily bars, else its coarsest series (none: null) */
  const barsOf = (tk, tf) => {
    const k = `${tk}|${tf}`; if (made.has(k)) return made.get(k);
    const own = bars.get(k); if (own) { const b = longer(own, tf, hashOf(k)); made.set(k, b); return b }
    const from = ['1D', '4h', '1h', '15m'].find(t => bars.has(`${tk}|${t}`)); if (!from) return null;
    const b = derive(barsOf(tk, from), from, tf, hashOf(k), o.held ?? INTRADAY_HELD);
    made.set(k, b); return b;
  };
  const facts = tf => ({ as_of: keysFor(tf, BPY[tf]).slice(-1)[0], stocks: n, scanned: n - 7, skipped: [{ reason: 'insufficient_history', count: 7 }] });
  return {
    stocks,
    /** the result of a screen of `tfs` (the rows of those timeframes only) */
    result: (tfs, profile = 'strict') => ({ profile, engine: 'cp-0.1.0', published_at: `${LAST_DAY}T09:00:00Z`, timeframes: Object.fromEntries(tfs.map(t => [t, facts(t)])),
      patterns: rows.filter(r => tfs.includes(r.tf) && (profile === 'loose' || r.textbook || hashOf(r.id) % 5 !== 0)) }),
    bars: barsOf,
    rows,
  };
}

/* ---------- D5: the years before (a walk back from the first bar, in the ticks and the size of moves of the series) ---------- */
function longer(b, tf, seed) {
  const R = rng(seed ^ 0x5bd1), k = OLDER[tf], t = keysFor(tf, b.t.length + k).slice(0, k), out = { ticker: b.ticker, tf, t: [...t, ...b.t] };
  const step = b.c.slice(1).reduce((a, c, i) => a + Math.abs(c / b.c[i] - 1), 0) / Math.max(1, b.c.length - 1), base = b.o[0];
  const tick = p => (p < 200 ? 1 : p < 500 ? 2 : p < 2000 ? 5 : p < 5000 ? 10 : 25), rp = p => Math.max(1, Math.round(p / tick(p)) * tick(p));
  const O = [], H = [], L = [], C = [], V = []; let next = base;
  for (let i = 0; i < k; i++) {
    const c = next, o = rp(Math.max(base * 0.7, Math.min(base * 1.35, c * (1 + (R() - 0.5) * 3 * step))));
    O.push(o); C.push(c); H.push(rp(Math.max(o, c) * (1 + R() * step))); L.push(rp(Math.min(o, c) * (1 - R() * step))); V.push(Math.round(1e5 + R() * 4e6)); next = o;
  }
  for (const [n, a] of [['o', O], ['h', H], ['l', L], ['c', C], ['v', V]]) out[n] = [...a.reverse(), ...b[n]];
  for (let i = 0; i < k; i++) { out.h[i] = Math.max(out.h[i], out.o[i], out.c[i]); out.l[i] = Math.min(out.l[i], out.o[i], out.c[i]) }
  return out;
}

/* ---------- PS-R5: a stock's bars on another timeframe (made from the bars it has) ---------- */
const minOf = h => +h.slice(0, 2) * 60 + +h.slice(3);
/** the bars of `src` (on `from`) as bars of `to`: a bar split into the slots of `to` inside its period (finer), or the bars of
    `from` gathered by the period of `to` that holds them (coarser); an intraday result keeps its newest `held` bars */
function derive(src, from, to, seed, held) {
  const R = rng(seed), out = { ticker: src.ticker, tf: to, t: [], o: [], h: [], l: [], c: [], v: [] };
  const push = (k, o, h, l, c, v) => { out.t.push(k); out.o.push(o); out.h.push(h); out.l.push(l); out.c.push(c); out.v.push(v) };
  if (TF_MIN[to] < TF_MIN[from]) {
    for (let i = 0; i < src.t.length; i++) {
      const day = src.t[i].slice(0, 10), s0 = from === '1D' ? 0 : minOf(src.t[i].slice(11)), s1 = from === '1D' ? 1440 : s0 + TF_MIN[from];
      const kids = SLOTS[to].filter(h => minOf(h) >= s0 && minOf(h) < s1), n = kids.length; if (!n) continue;
      const O = src.o[i], H = src.h[i], L = src.l[i], C = src.c[i], V = src.v[i], span = Math.max(1e-9, H - L), tick = O < 200 ? 1 : O < 500 ? 2 : O < 2000 ? 5 : O < 5000 ? 10 : 25;
      let il = Math.floor(R() * n), ih = Math.floor(R() * n); if (n > 1 && il === ih) ih = (il + 1 + Math.floor(R() * (n - 1))) % n;
      if ((C >= O) !== (il < ih) && n > 1) [il, ih] = [ih, il];          // an up candle makes its low first
      const keys = [[0, O], [il, L], [ih, H], [n, C]].sort((a, b) => a[0] - b[0]);
      const path = x => { for (let q = 0; q < keys.length - 1; q++) { const [x0, y0] = keys[q], [x1, y1] = keys[q + 1]; if (x <= x1) return x1 === x0 ? y1 : y0 + (y1 - y0) * (x - x0) / (x1 - x0) } return C };
      const rp = p => Math.max(L, Math.min(H, Math.round(p / tick) * tick));
      let prev = O;
      for (let j = 0; j < n; j++) {
        const c = j === n - 1 ? C : rp(path(j + 1) + (R() - 0.5) * span * 0.1), o = prev;
        let h = Math.min(H, rp(Math.max(o, c) + R() * span * 0.05)), l = Math.max(L, rp(Math.min(o, c) - R() * span * 0.05));
        if (j === il) l = L; if (j === ih) h = H;
        push(`${day} ${kids[j]}`, o, Math.max(h, o, c), Math.min(l, o, c), c, Math.round(V / n)); prev = c;
      }
    }
  } else {
    let last = '';
    for (let i = 0; i < src.t.length; i++) {
      const day = src.t[i].slice(0, 10), m = from === '1D' ? 0 : minOf(src.t[i].slice(11));
      const slot = to === '1D' ? null : [...SLOTS[to]].reverse().find(h => minOf(h) <= m) ?? SLOTS[to][0];
      const k = slot ? `${day} ${slot}` : day;
      if (k !== last) { push(k, src.o[i], src.h[i], src.l[i], src.c[i], src.v[i]); last = k; continue }
      const j = out.t.length - 1; out.h[j] = Math.max(out.h[j], src.h[i]); out.l[j] = Math.min(out.l[j], src.l[i]); out.c[j] = src.c[i]; out.v[j] += src.v[i];
    }
  }
  if (to !== '1D' && out.t.length > held) for (const c of ['t', 'o', 'h', 'l', 'c', 'v']) out[c] = out[c].slice(-held);
  return out;
}
const hashOf = s => { let h = 0; for (const c of s) h = (h * 31 + c.charCodeAt(0)) >>> 0; return h };
