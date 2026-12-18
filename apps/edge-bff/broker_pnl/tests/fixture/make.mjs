/* EXEC-BROKER-PNL P6, tests only: SMALL MADE-UP data in the shapes the page reads (no market data: invented tickers
   AAAA..LLLL, invented names, broker codes XA..XJ, a seeded random walk). makeBundles() gives each stock's answer of
   edge-bff's /api/v1/broker_pnl/stock/<TICKER> (price, Regular-board broker rows, a broker basis block for two stocks);
   tests/fixture/files.ts builds the publisher's files from them with the page's own walk, and tests/proto.mjs repeats the
   prototype's compute() on them for the unit tests. Used by the unit tests and the fixture build (tests/fixture/main.ts). */

/** a seeded generator (mulberry32) */
export function rng(seed) { return function () { seed |= 0; seed = (seed + 0x6D2B79F5) | 0; let t = Math.imul(seed ^ (seed >>> 15), 1 | seed); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296 } }
export const AS_OF = '2026-11-09';            // the newest broker date (UD121)
export const PRICES_THROUGH = '2026-11-20';  // prices run past the broker date
export const FROM = '2025-01-02';
/** weekdays from FROM to `to` */
export function weekdays(from = FROM, to = PRICES_THROUGH) {
  const out = []; for (let d = new Date(from + 'T00:00:00Z'); d.toISOString().slice(0, 10) <= to; d.setUTCDate(d.getUTCDate() + 1)) { const w = d.getUTCDay(); if (w && w < 6) out.push(d.toISOString().slice(0, 10)) }
  return out;
}
export const STOCKS = [
  ['AAAA', 'PT Contoh Alfa Tbk', 'Financials', 'Banks', 4200, 1.6], ['BBBB', 'Pt Contoh Beta Tbk', 'Financials', 'Banks', 2100, 1.2],
  ['CCCC', 'PT Contoh Gamma Tbk', 'Energy', 'Coal', 2600, 1.0], ['DDDD', 'PT Contoh Delta Tbk', 'Energy', 'Oil & Gas', 1300, 0.9],
  ['EEEE', 'PT Contoh Epsilon Tbk', 'Basic Materials', 'Nickel', 800, 1.1], ['FFFF', 'PT Contoh Zeta Tbk', 'Basic Materials', 'Gold', 1900, 0.8],
  ['GGGG', 'PT Contoh Eta Persada Nusantara Internasional Tbk', 'Infrastructures', 'Telecom', 3400, 1.3], ['HHHH', 'PT Contoh Theta Tbk', 'Technology', 'Internet', 120, 0.7],
  ['IIII', 'PT Contoh Iota Tbk', 'Consumer Non-Cyclicals', 'Food', 6500, 0.9], ['JJJJ', 'PT Contoh Kappa Tbk', 'Healthcare', 'Pharma', 1500, 0.6],
  ['KKKK', 'PT Contoh Lambda Tbk', 'Properties & Real Estate', 'Real Estate', 950, 0.6], ['LLLL', 'PT Contoh Mu Tbk', 'Industrials', 'Heavy Equipment', 21000, 0.7],
];
export const BROKERS = ['XA', 'XB', 'XC', 'XD', 'XE', 'XF', 'XG', 'XH', 'XI', 'XJ'];
/** UD130's look check: n more invented stocks Z000.. after the twelve (the first of them listed 30 sessions before the
    newest price: its 3M and YTD returns have no start close), so the Depth vs size chart has more than its Top 30 */
const MORE_SECTORS = ['Industrials', 'Technology', 'Healthcare', 'Infrastructures', 'Properties & Real Estate', 'Consumer Non-Cyclicals'];
export const stocksOf = (extra = 0) => [...STOCKS, ...Array.from({ length: extra }, (_, i) =>
  [`Z${String(i).padStart(3, '0')}`, `PT Contoh Tambahan ${i + 1} Tbk`, MORE_SECTORS[i % MORE_SECTORS.length], 'Other', 150 + (i * 137) % 4800, 0.3 + (i % 9) * 0.2])];
const tick = p => { const t = p < 200 ? 1 : p < 500 ? 2 : p < 2000 ? 5 : p < 5000 ? 10 : 25; return Math.max(t, Math.round(p / t) * t) };
/** the stock answers: {ticker: StockBundle}; `from` cuts the rows (the live site's year); `extra` adds stocksOf's */
export function makeBundles(opts = {}) {
  const days = weekdays(), n = days.length, R = rng(20261205), gauss = () => { let u = 0, v = 0; while (!u) u = R(); while (!v) v = R(); return Math.sqrt(-2 * Math.log(u)) * Math.cos(2 * Math.PI * v) };
  const out = {};
  stocksOf(opts.extra ?? 0).forEach(([t, , , , p0, liq], si) => {
    const listed = si === STOCKS.length ? n - 30 : 0;           // the first extra stock is a new listing
    const P = new Array(n); P[0] = p0; const drift = -0.0015 + R() * 0.003, vol = 0.012 + R() * 0.014;
    for (let d = 1; d < n; d++) P[d] = tick(P[d - 1] * Math.exp(drift + vol * gauss()));
    const O = [], H = [], L = [];
    for (let d = 0; d < n; d++) { const c = P[d], pc = d ? P[d - 1] : c, o = tick(pc * (1 + (R() - 0.5) * 0.01)); O.push(o); H.push(tick(Math.max(o, c) * (1 + R() * 0.012))); L.push(tick(Math.min(o, c) * (1 - R() * 0.012))) }
    const rows = { d: [], b: [], i: [], bv: [], sv: [], bl: [], sl: [] };
    const scale = (3e8 * liq) / (p0 * 100);
    for (const b of BROKERS) for (const side of ['D', 'F']) {
      if (R() < 0.3) continue;
      const kind = R(), bias = kind < 0.35 ? 0.2 : kind < 0.6 ? -0.25 : kind < 0.8 ? 0.05 : 0.35, k = kind < 0.35 ? -40 : kind < 0.6 ? 30 : 0;
      const size = scale * (side === 'F' ? 1.4 : 1) * (0.2 + R() * R() * 1.8);
      for (let d = 1; d < n; d++) {
        if (days[d] > AS_OF || R() < 0.4) continue;
        const ret = P[d] / P[d - 1] - 1, net = Math.round(size * (bias + k * ret + 0.9 * gauss())), gross = Math.round(size * R() * 0.6);
        const bl = Math.max(0, net) + gross, sl = Math.max(0, -net) + gross;
        if (!bl && !sl) continue;
        const pb = tick(P[d] * (1 + 0.004 * gauss())), ps = tick(P[d] * (1 + 0.004 * gauss()));
        rows.d.push(days[d]); rows.b.push(b); rows.i.push(side); rows.bl.push(bl); rows.sl.push(sl); rows.bv.push(bl * 100 * pb); rows.sv.push(sl * 100 * ps);
      }
    }
    // a broker basis for two stocks: a rights issue (terms, factor 1.25) and a split a stock's prices already carry (same)
    const basis = si === 0 ? { columns: ['ex', 'type', 'factor', 'status', 'price', 'terms', 'observed', 'pre', 'post', 'decided'], ex: [days[n - 120], days[n - 260]], type: ['RIGHT_ISSUE', 'STOCK_SPLIT'], factor: [1.25, 1], status: ['terms', 'same'], price: ['adjusted', 'adjusted'], terms: [1.25, 5], observed: [1.24, 1.01], pre: [15, 15], post: [15, 15], decided: [days[n - 105], days[n - 245]] }
      : si === 2 ? { columns: ['ex', 'type', 'factor', 'status', 'price', 'terms', 'observed', 'pre', 'post', 'decided'], ex: [days[n - 40]], type: ['BONUS_SHARE'], factor: [1.1], status: ['terms'], price: ['adjusted'], terms: [1.1], observed: [1.1], pre: [15], post: [15], decided: [days[n - 25]] } : null;
    const from = opts.from ?? FROM, keepP = days.map((d, k) => k).filter(k => days[k] >= from && k >= listed), keepB = rows.d.map((d, k) => k).filter(k => rows.d[k] >= from && rows.d[k] >= days[listed]);
    out[t] = {
      ticker: t, site: opts.site ?? 'beta', from, through: { price: PRICES_THROUGH, broker: AS_OF },
      price: { columns: ['d', 'o', 'h', 'l', 'c'], d: keepP.map(k => days[k]), o: keepP.map(k => O[k]), h: keepP.map(k => H[k]), l: keepP.map(k => L[k]), c: keepP.map(k => P[k]) },
      broker: { columns: ['d', 'b', 'i', 'bv', 'sv', 'bl', 'sl'], ...Object.fromEntries(Object.entries(rows).map(([c, a]) => [c, keepB.map(k => a[k])])) },
      basis: basis && { ...basis, ...Object.fromEntries(basis.columns.map(c => [c, basis[c].filter((_, k) => basis.ex[k] > from)])) },
    };
  });
  return out;
}
/** a stable 64-hex stand-in for a file's sha256 (the page only passes it back) */
export function fakeSha(text) {
  let h = 0x811c9dc5, out = '';
  for (let k = 0; k < 8; k++) { for (let i = 0; i < text.length; i += 1 + k) h = Math.imul(h ^ text.charCodeAt(i) ^ k, 16777619) >>> 0; out += h.toString(16).padStart(8, '0') }
  return out;
}

/* round4-u (the user 2026-12-18, the Universe picker: "terlalu dempet"): the published files hold about 12 sectors, 58
   industries and 33 index lists, many of them with long names. uniBig(meta) gives the made-up meta that many (made-up names
   of those lengths, made-up members): each stock takes the k-th sector and industry by its place, so 58 stocks or more
   (?many=60) put a stock in every industry; the lists hold LQ45, IDX30 and 31 more. The default fixture is unchanged. */
const SECTORS12 = ['Financials', 'Energy', 'Basic Materials', 'Industrials', 'Consumer Non-Cyclicals', 'Consumer Cyclicals', 'Healthcare', 'Properties & Real Estate', 'Technology', 'Infrastructures', 'Transportation & Logistic', 'Other'];
const IND_A = ['Agricultural', 'Real Estate', 'Specialty', 'Industrial', 'Consumer', 'Diversified', 'Heavy', 'Integrated', 'Regional', 'Digital', 'Marine', 'Renewable', 'Household', 'Medical', 'Construction', 'Packaged', 'Leisure', 'Electronic', 'Logistics', 'Commercial'];
const IND_B = ['Food Products & Processing', 'Management & Development', 'Retail & Distribution', 'Machinery & Equipment', 'Services', 'Holding Companies', 'Materials & Supplies', 'Transport Infrastructure', 'Goods'];
export const BIG_INDUSTRIES = Array.from({ length: 58 }, (_, i) => `${IND_A[i % 20]} ${IND_B[(i + Math.floor(i / 20)) % 9]}`);
const LIST_A = ['High Dividend', 'Growth', 'Value', 'Quality', 'Low Volatility', 'ESG Sector Leaders', 'Sharia', 'Small-Mid Cap', 'Momentum', 'Infrastructure', 'Consumer'];
const LIST_B = ['20', 'Leaders', 'Select Liquid 45'];
export function uniBig(meta) {
  const ts = meta.stocks.map(s => s.t);
  meta.stocks.forEach((s, k) => { s.sector = SECTORS12[k % 12]; s.industry = BIG_INDUSTRIES[k % 58] });
  const asOf = meta.lists?.as_of ?? '2026-11-28', row = (code, name, tickers) => [code, name, asOf, tickers];
  meta.lists = { as_of: asOf, columns: ['code', 'name', 'as_of', 'tickers'], rows: [row('LQ45', 'LQ45', ts.slice(0, 45)), row('IDX30', 'IDX30', ts.slice(0, 30)),
    ...Array.from({ length: 31 }, (_, i) => row(`EX${String(i + 1).padStart(2, '0')}`, `${LIST_A[i % 11]} ${LIST_B[(i + Math.floor(i / 11)) % 3]}`, ts.filter((_, k) => (k * (i + 3)) % (7 + (i % 5)) === 0)))] };
  return meta;
}
