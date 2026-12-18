/* EXEC-REFINE-17DEC (RF8, RF25), tests only: made-up Overview files in the shapes the publisher writes
   (apps/terminal-publisher/overview.py, src/types.ts), for the fixture build when no saved rehearsal files exist
   (tests/fixture/save.py, never committed). Every ticker, name and figure is invented: eleven IDX-IC sectors with their
   official index codes, about 300 stocks, two lists (the benchmark LQ45 and a group), 260 sessions, a deterministic
   random walk. Never part of the production bundle (tests/bundle.test.mjs). */
const SECTORS = [['Financials', 'IDXFINANCE'], ['Infrastructures', 'IDXINFRA'], ['Properties & Real Estate', 'IDXPROPERT'], ['Energy', 'IDXENERGY'],
  ['Consumer Cyclicals', 'IDXCYCLIC'], ['Basic Materials', 'IDXBASIC'], ['Consumer Non-Cyclicals', 'IDXNONCYC'], ['Healthcare', 'IDXHEALTH'],
  ['Industrials', 'IDXINDUST'], ['Technology', 'IDXTECHNO'], ['Transportation & Logistic', 'IDXTRANS']];
export function makeFiles(o = {}) {
  let seed = o.seed || 7; const rnd = () => ((seed = (seed * 16807) % 2147483647) / 2147483647);
  const N = 260, dates = [];
  for (let d = new Date(Date.UTC(2025, 11, 1)); dates.length < N; d.setUTCDate(d.getUTCDate() + 1)) if (d.getUTCDay() % 6) dates.push(d.toISOString().slice(0, 10));
  const walk = (s0, vol, drift = 0) => { const a = [s0]; for (let i = 1; i < N; i++) a.push(+(a[i - 1] * (1 + drift + (rnd() - 0.5) * vol)).toFixed(2)); return a };
  const per = o.perSector || 27, ticker = [], name = [], sector = [];
  SECTORS.forEach(([s], k) => { for (let j = 0; j < per - (k % 4) * 3; j++) { const t = 'X' + String.fromCharCode(65 + k) + String.fromCharCode(65 + Math.floor(j / 26)) + String.fromCharCode(65 + (j % 26)); ticker.push(t); name.push(`PT Contoh ${s.split(' ')[0]} ${j + 1} Tbk`); sector.push(s) } });
  const closes = ticker.map((_, i) => walk(200 + rnd() * 4000, 0.05, (rnd() - 0.5) * 0.002));
  const size = ticker.map(() => Math.round(1e9 * (1 + rnd() * 400) ** 1.6));
  const lq45 = ticker.filter((_, i) => size[i] > 1e12).slice(0, 45), grp = ticker.filter((_, i) => i % 9 === 0);
  const meta = { schema: 1, market: 'IHSG', benchmark: 'LQ45', stocks: { ticker, name, sector }, sectors: SECTORS.map(([n, ix]) => ({ name: n, index: ix })),
    lists: [{ key: 'idx:LQ45', kind: 'INDEX', code: 'LQ45', name: 'LQ45', members: lq45 }, { key: 'grp:CONTOH', kind: 'GROUP', code: 'CONTOH', name: 'Contoh Group', members: grp }],
    dates: dates.slice(-5), size_basis: 'market_cap', prices_through: dates[N - 1], broker_through: dates[N - 1], periods: { flow: ['1D', '5D', '1M', '3M'] } };
  const pct = (a, i, k) => (i - k >= 0 && a[i - k] ? +(((a[i] / a[i - k]) - 1) * 100).toFixed(4) : null);
  const series = { schema: 1, dates, index: { IHSG: walk(7000, 0.012), LQ45: walk(900, 0.014) }, sector: Object.fromEntries(SECTORS.map(([n], k) => [n, walk(1000, 0.016, (k - 5) * 0.0004)])),
    above_ema50: dates.map(() => +(30 + rnd() * 40).toFixed(1)), above_ema200: dates.map(() => +(25 + rnd() * 40).toFixed(1)), breadth_n: dates.map(() => [400, 800]),
    flow: { dates, foreign_buy: dates.map(() => Math.round(rnd() * 2e12)), foreign_sell: dates.map(() => Math.round(rnd() * 2e12)), turnover: dates.map(() => Math.round(8e12 + rnd() * 6e12)) } };
  const files = { 'overview-meta': meta, 'overview-series': series };
  for (const d of meta.dates) {
    const e = dates.indexOf(d), ih = series.index.IHSG, t0 = Date.parse(d + 'T02:00:00Z') / 1000;
    const fl = { buy: 1e12, sell: 9e11, net: 1e11, from: dates[e - 4] };
    files[`overview-day-${d}`] = { schema: 1, date: d, prior_date: dates[e - 1], size_basis: 'market_cap',
      index: { IHSG: { open: ih[e - 1], high: ih[e] * 1.004, low: ih[e] * 0.996, close: ih[e], prior_close: ih[e - 1] }, LQ45: { close: series.index.LQ45[e], prior_close: series.index.LQ45[e - 1] } },
      volatility: { window: 20, value: 14.2, rank_1y: 41 }, breadth: { advancers: 310, decliners: 270, unchanged: 120 },
      market: { date: d, turnover: 1.1e13, turnover_avg20: 1e13, turnover_ratio: 1.1, foreign_net_1d: 1.2e11, foreign_net_10d: -3e11, periods: { '1D': fl, '5D': fl, '1M': fl, '3M': fl } },
      stocks: { i: ticker.map((_, i) => i), close: closes.map(a => a[e]), r1d: closes.map(a => pct(a, e, 1)), r5d: closes.map(a => pct(a, e, 5)), r1m: closes.map(a => pct(a, e, 21)), size,
        above_ema50: ticker.map((_, i) => (i % 3 ? 1 : 0)), above_ema200: ticker.map((_, i) => (i % 4 ? 1 : 0)),
        fnet_1d: ticker.map(() => Math.round((rnd() - 0.5) * 4e10)), fnet_5d: ticker.map(() => Math.round((rnd() - 0.5) * 1e11)), fnet_1m: ticker.map(() => Math.round((rnd() - 0.5) * 3e11)), fnet_3m: ticker.map(() => Math.round((rnd() - 0.5) * 6e11)) },
      intraday: { '5m': { t: Array.from({ length: 60 }, (_, k) => t0 + k * 300), c: Array.from({ length: 60 }, (_, k) => +(ih[e - 1] + (ih[e] - ih[e - 1]) * (k / 59)).toFixed(2)) },
        '1h': { t: Array.from({ length: 30 }, (_, k) => Date.parse(dates[e - 4 + Math.floor(k / 6)] + 'T02:00:00Z') / 1000 + (k % 6) * 3600), c: Array.from({ length: 30 }, (_, k) => ih[e - 4 + Math.floor(k / 6)]) } } };
  }
  files['overview-stocks'] = { schema: 1, ticker, dates, fnet_dates: dates, close: closes, fnet: ticker.map(() => dates.map(() => Math.round((rnd() - 0.5) * 2e10))) };
  const index = { finished_at: 'fixture', files: Object.fromEntries(Object.keys(files).map(k => [k, { sha256: k, bytes: 1, rows: 1, as_of: dates[N - 1] }])) };
  return { index, files };
}
