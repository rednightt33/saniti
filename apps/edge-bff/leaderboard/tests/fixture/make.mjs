/* EXEC-LEADERBOARD, tests only: made-up files in the published shapes (verification/leaderboard/CONTRACT.md sections 2, 3
   and 5; the Overview's overview-meta, overview-series and overview-stocks), from a seeded generator: no market data, no
   real ticker. The look check serves them to the production build (tests/look/serve.mjs). With `real` (a folder holding
   leaderboard-day.json and leaderboard-nonreg.json, the data agent's samples kept outside Git), the two leaderboard files
   are those and the Overview files are made up around their tickers (the production size: PAGE_PERFORMANCE rule 5). */
import { existsSync, readFileSync } from 'node:fs';
import { join } from 'node:path';

export function rng(seed) { let s = seed >>> 0 || 1; return () => ((s = (s * 1664525 + 1013904223) >>> 0) / 4294967296) }
const SECTORS = ['Financials', 'Energy', 'Basic Materials', 'Industrials', 'Consumer Non-Cyclicals', 'Consumer Cyclicals', 'Healthcare', 'Property & Real Estate', 'Technology', 'Infrastructures', 'Transportation & Logistic', 'Other'];
const INDUSTRIES = ['Banks', 'Coal', 'Telecommunication Service', 'Retailing', 'Property Development', 'Software & IT Services'];
/* round4-u (the user 2026-12-18, the Universe picker: "terlalu dempet"): the published files hold about 12 sectors, 58
   industries and 33 index lists, many of them with long names; `uni: 'big'` gives the made-up files that many (made-up
   names of those lengths, made-up members), so the look check sees the picker at its real size. The unit tests keep the
   six industries and two lists. */
const IND_A = ['Agricultural', 'Real Estate', 'Specialty', 'Industrial', 'Consumer', 'Diversified', 'Heavy', 'Integrated', 'Regional', 'Digital', 'Marine', 'Renewable', 'Household', 'Medical', 'Construction', 'Packaged', 'Leisure', 'Electronic', 'Logistics', 'Commercial'];
const IND_B = ['Food Products & Processing', 'Management & Development', 'Retail & Distribution', 'Machinery & Equipment', 'Services', 'Holding Companies', 'Materials & Supplies', 'Transport Infrastructure', 'Goods'];
export const BIG_INDUSTRIES = Array.from({ length: 58 }, (_, i) => `${IND_A[i % 20]} ${IND_B[(i + Math.floor(i / 20)) % 9]}`);
const LIST_A = ['High Dividend', 'Growth', 'Value', 'Quality', 'Low Volatility', 'ESG Sector Leaders', 'Sharia', 'Small-Mid Cap', 'Momentum', 'Infrastructure', 'Consumer'];
const LIST_B = ['20', 'Leaders', 'Select Liquid 45'];
/** 33 made-up index lists (LQ45 and IDX30 first): code, name, members (every list holds some of the first 300 tickers) */
export const bigLists = tickers => [{ code: 'LQ45', name: 'LQ45', tickers: tickers.slice(0, 45) }, { code: 'IDX30', name: 'IDX30', tickers: tickers.slice(0, 30) },
  ...Array.from({ length: 31 }, (_, i) => ({ code: `EX${String(i + 1).padStart(2, '0')}`, name: `${LIST_A[i % 11]} ${LIST_B[(i + Math.floor(i / 11)) % 3]}`,
    tickers: tickers.slice(0, 300).filter((_, k) => (k * (i + 3)) % (7 + (i % 5)) === 0) }))];
const BROKERS = ['AK', 'BK', 'CC', 'DH', 'KZ', 'NI', 'PD', 'RX', 'XL', 'YP', 'YU', 'ZP', 'MG', 'DX', 'HP', 'CS', 'AI', 'TP', 'GR', 'LG'];
/** weekdays ending at `end` (count of them) */
export function weekdays(end, count) {
  const out = []; const d = new Date(end + 'T00:00:00Z');
  while (out.length < count) { const w = d.getUTCDay(); if (w && w < 6) out.unshift(d.toISOString().slice(0, 10)); d.setUTCDate(d.getUTCDate() - 1) }
  return out;
}
const tickerOf = i => String.fromCharCode(65 + (Math.floor(i / 676) % 26), 65 + (Math.floor(i / 26) % 26), 65 + (i % 26), 65 + ((i * 7) % 26));
const sum = (a, i, j) => { let s = 0; for (let k = Math.max(0, i); k <= j; k++) s += a[k] ?? 0; return s };

export function build(o = {}) {
  const r = rng(o.seed ?? 7), N = o.stocks ?? 240, BD = '2026-11-09', PD = '2026-12-04';
  const big = o.uni === 'big', IND = big ? BIG_INDUSTRIES : INDUSTRIES;
  const realDir = o.real && existsSync(join(o.real, 'leaderboard-day.json')) ? o.real : null;
  const realDay = realDir ? JSON.parse(readFileSync(join(realDir, 'leaderboard-day.json'), 'utf8')) : null;
  const realNr = realDir ? JSON.parse(readFileSync(join(realDir, 'leaderboard-nonreg.json'), 'utf8')) : null;
  const realRecent = realDir && existsSync(join(realDir, 'leaderboard-nonreg-recent.json')) ? JSON.parse(readFileSync(join(realDir, 'leaderboard-nonreg-recent.json'), 'utf8')) : null;
  const tickers = realDay ? realDay.stocks.t : Array.from({ length: N }, (_, i) => tickerOf(i));
  const n = tickers.length;
  const bdates = weekdays(BD, 281), pdates = [...bdates.slice(-281), ...weekdays(PD, 19)].slice(-300);
  const allP = [...new Set([...weekdays(BD, 300).slice(0, 300 - 281 - 19 > 0 ? 300 - 281 - 19 : 0), ...pdates])].sort().slice(-300);
  const sector = tickers.map((_, i) => SECTORS[i % SECTORS.length]);
  const size = tickers.map((_, i) => (realDay ? realDay.stocks.size[i] : Math.exp(r() * 9 + 18)) ?? 1e8);
  // the daily foreign net per broker date, the closes per price date
  const fnet = tickers.map((_, i) => bdates.map(() => (r() < 0.06 ? null : (r() - 0.48 + (i % 5 === 0 ? 0.15 : 0)) * (size[i] ?? 1e9) * 0.3)));
  const close = tickers.map(() => { let p = 200 + r() * 9000; return allP.map(() => (p = Math.max(50, p * (1 + (r() - 0.5) * 0.04)))) });
  const ihsg = (() => { let p = 7000; return allP.map(() => (p *= 1 + (r() - 0.5) * 0.02)) })();
  const E = bdates.length - 1;
  const meta = { schema: 1, market: 'IDX', benchmark: 'IHSG', stocks: { ticker: tickers, name: tickers.map((t, i) => (i === 2 ? `Pt ${t} Example Tbk` : `PT ${t} Example Tbk`)), sector },
    sectors: SECTORS.map(name => ({ name, index: null })), lists: [], dates: allP.slice(-20), size_basis: null, prices_through: PD, broker_through: BD, periods: { flow: ['1D', '5D', '1M', '3M'] } };
  const turnover = bdates.map(() => 8e12 + r() * 6e12);
  const series = { schema: 1, dates: allP, index: { IHSG: ihsg, LQ45: ihsg.map(v => v / 7) }, sector: {}, above_ema50: [], above_ema200: [], breadth_n: [],
    flow: { dates: bdates, foreign_buy: turnover.map(t => t * (0.2 + r() * 0.1)), foreign_sell: turnover.map(t => t * (0.2 + r() * 0.1)), turnover } };
  const stocksFile = { schema: 1, ticker: tickers, dates: allP, fnet_dates: bdates, close, fnet };
  const pick3 = () => [0, 1, 2].map(() => BROKERS[Math.floor(r() * BROKERS.length)]);
  const day = realDay ?? (() => {
    const col = f => tickers.map((_, i) => f(i));
    const fs = (i, k) => sum(fnet[i], E - k + 1, E), val = (i, k) => size[i] * k * (0.8 + r() * 0.4);
    const st = { t: tickers, close: col(i => close[i][allP.indexOf(BD)]), r1d: col(() => (r() - 0.5) * 6), r5d: col(() => (r() - 0.5) * 14), r1m: col(() => (r() - 0.5) * 30), size: col(i => size[i]),
      value_1d: col(i => val(i, 1)), value_5d: col(i => val(i, 5)), value_10d: col(i => val(i, 10)), value_1m: col(i => val(i, 20)),
      industry: col(i => (i % 9 === 8 ? null : IND[i % IND.length])), fnet_1d: col(i => fs(i, 1)), fnet_5d: col(i => fs(i, 5)), fnet_1m: col(i => fs(i, 20)) };
    st.fnv_5d = col(i => (st.fnet_5d[i] / st.value_5d[i]) * 100); st.fnv_1m = col(i => (st.fnet_1m[i] / st.value_1m[i]) * 100);
    for (const k of ['fbuy_1d', 'fsell_1d', 'fbuy_5d', 'fsell_5d', 'dbuy_1d', 'dsell_1d', 'dbuy_5d', 'dsell_5d']) st[k] = col(i => size[i] * (k.endsWith('5d') ? 5 : 1) * (0.1 + r() * 0.4));
    for (const w of ['1d', '5d', '10d']) { st[`top3_score_${w}`] = col(() => (r() - 0.5) * 30); st[`top3_buyers_${w}`] = col(pick3); st[`top3_sellers_${w}`] = col(pick3) }
    st.foreign_z5 = col(() => (r() - 0.5) * 4); st.foreign_pctl5 = col(() => r() * 100); st.domestic_pctl5 = col(() => r() * 100); st.z5_n = col(() => 252);
    st.buyers_1d = col(() => Math.floor(5 + r() * 30)); st.cr3_1d = col(() => 0.3 + r() * 0.7);
    st.inst_retail_5d = col(() => (r() - 0.5) * 60); st.inst_retail_20d = col(() => (r() - 0.5) * 60);
    st.inst_top_broker_5d = col(() => BROKERS[Math.floor(r() * 5)]); st.inst_top_broker_20d = col(() => BROKERS[Math.floor(r() * 5)]);
    st.inst_top_share_5d = col(() => r() * 100); st.inst_top_share_20d = col(() => r() * 100);
    const conc = Object.fromEntries(['1', '5', '20'].map(w => [w, { k: col(() => Math.floor(5 + r() * 40 * (+w > 1 ? 1.5 : 1))), cr3: col(() => 0.3 + r() * 0.7) }]));
    conc['1'] = { k: st.buyers_1d, cr3: st.cr3_1d };
    return { schema: 1, broker_date: BD, price_date: PD, round: '2026-11-09 13:32:28+00', sessions: bdates.slice(-20),
      windows: Object.fromEntries([1, 5, 10, 20].map(k => [String(k), { from: bdates[E - k + 1], to: BD, sessions: k }])), stocks: st, concentration: conc,
      brokers: { code: BROKERS, name: BROKERS.map(b => `${b} Sekuritas`), type: BROKERS.map((_, i) => (i % 3 ? 'domestic' : 'foreign')), cls: BROKERS.map((_, i) => ['inst', 'ret', 'mixed', 'niche'][i % 4]) },
      index: { as_of: BD, lists: big ? bigLists(tickers) : [{ code: 'LQ45', name: 'LQ45', tickers: tickers.slice(0, 45) }, { code: 'IDX30', name: 'IDX30', tickers: tickers.slice(0, 30) }] },
      z: { rule: 'made up', window: 5, base: 252, comparators_min: 60, source: 'overview-stocks fnet', through: BD }, notes: [], means: {} };
  })();
  const nrSessions = realNr ? realNr.sessions : weekdays(BD, 312);
  const nonreg = realNr ?? (() => {
    const rows = [];
    nrSessions.forEach(d => {
      for (let k = 0; k < 6; k++) {
        const i = Math.floor(r() * Math.min(n, 120)), v = Math.exp(r() * 8 + 18), cl = 1000 + r() * 5000, prem = (r() - 0.5) * 20, b = BROKERS[Math.floor(r() * 20)], s = BROKERS[Math.floor(r() * 20)];
        const fb = r() < 0.3 ? v : 0, fsl = r() < 0.3 ? v : 0;
        rows.push([d, tickers[i], r() < 0.08 ? 'cash' : 'nego', v, v / (cl * 100), cl * (1 + prem / 100), cl, prem, fb, fsl, 1, 1, true, [[b, fb ? 'F' : 'D', v]], [[s, fsl ? 'F' : 'D', v]]]);
      }
    });
    rows.sort((a, b) => (a[0] < b[0] ? 1 : -1));
    return { schema: 1, broker_date: BD, sessions: nrSessions, columns: ['d', 't', 'board', 'value', 'lots', 'price', 'close', 'prem_pct', 'fbuy', 'fsell', 'tx_buy', 'tx_sell', 'single', 'buyers', 'sellers'], rows, notes: [], means: {} };
  })();
  /* f3, f5 and f6 of one client investor type (leaderboard-investor) or of a group ("Follow toolbar"), from a random stream of
     their own, so the figures above stay what they were */
  const figs = (seed, group) => {
    const g = rng([...seed].reduce((s, c) => s * 33 + c.charCodeAt(0), 11) % 2147483647 || 5), col = f => tickers.map(() => f()), p3 = () => [0, 1, 2].map(() => BROKERS[Math.floor(g() * BROKERS.length)]), out = {};
    for (const w of ['1d', '5d', '10d']) { out[`top3_score_${w}`] = col(() => (g() - 0.5) * 24); out[`top3_buyers_${w}`] = col(p3); out[`top3_sellers_${w}`] = col(p3) }
    for (const w of ['1d', '5d', '1m']) { out[`k_${w}`] = col(() => Math.floor(g() * 14)); out[`cr3_${w}`] = col(() => 0.4 + g() * 0.6) }
    if (!group) for (const w of ['5d', '20d']) { out[`inst_retail_${w}`] = col(() => (g() - 0.5) * 40); out[`inst_top_broker_${w}`] = col(() => BROKERS[Math.floor(g() * 5)]); out[`inst_top_share_${w}`] = col(() => g() * 100) }
    return out;
  };
  const investor = { schema: 1, broker_date: BD, t: day.stocks.t, F: figs('F'), D: figs('D'), means: {} };
  /* the worker's answers: a group is a share of the foreign net with its own sign mix, per group key (made up), on the
     worker's own 300 broker dates (apps/broker-pnl-worker/src/leaderboard.ts WINDOW), which start 19 sessions before the
     281 of overview-stocks, as in production (C1207-E01: a window must never mix the two lists) */
  const wdates = weekdays(BD, 300), early = wdates.length - bdates.length, GE = wdates.length - 1;
  function group(key) {
    const g = rng([...key].reduce((s, c) => s * 31 + c.charCodeAt(0), 7)), f = 0.2 + g() * 0.6;
    const daily = Object.fromEntries(tickers.map((t, i) => [t, [...Array.from({ length: early }, () => (g() - 0.5) * (size[i] ?? 1e9) * 0.1), ...fnet[i].map(v => (v === null ? null : v * f * (g() < 0.3 ? -1 : 1)))]]));
    const d = tickers.map(t => daily[t]);
    const st = { t: tickers, n1: d.map(a => sum(a, GE, GE)), n5: d.map(a => sum(a, GE - 4, GE)), n20: d.map(a => sum(a, GE - 19, GE)), b1: size.map(x => x * 0.2), s1: size.map(x => x * 0.18), b5: size.map(x => x), s5: size.map(x => x * 0.9) };
    st.nv5 = st.n5.map((v, i) => (v / (size[i] * 5)) * 100); st.nv20 = st.n20.map((v, i) => (v / (size[i] * 20)) * 100); st.z5 = st.n5.map(() => (g() - 0.5) * 4); st.pctl5 = st.n5.map(() => g() * 100); st.z5_n = st.n5.map(() => 252); Object.assign(st, figs(key, true));
    const net = wdates.map((_, j) => d.reduce((s, a) => s + (a[j] ?? 0), 0)), tv = [...Array.from({ length: early }, () => 9e12), ...turnover];
    return { as_of: BD, group: key, dates: wdates, brokers: [], market: { net, buy: net.map(v => Math.abs(v) * 3), sell: net.map(v => Math.abs(v) * 2.8), turnover: tv, share: net.map(() => 10 + g() * 20) }, stocks: st, daily: { fnet: daily }, cached: false };
  }
  function custom(from, to, key) {
    const a = Math.max(0, bdates.findIndex(d => d >= from)), b = bdates.indexOf(to), k = Math.max(1, b - a + 1), c = rng(a * 1000 + b), kg = rng(a * 1000 + b + (key ?? '').length + 3), gp3 = () => [0, 1, 2].map(() => BROKERS[Math.floor(kg() * BROKERS.length)]);
    const rows = tickers.map((t, i) => { const fn = sum(fnet[i], a, b); return [t, size[i] * k, size[i] * k * 0.3, size[i] * k * 0.28, size[i] * k * 0.2, size[i] * k * 0.22, fn, (c() - 0.5) * 30, pick3(), pick3(), Math.floor(8 + c() * 40), 0.3 + c() * 0.6, (c() - 0.5) * 50, BROKERS[0], c() * 100, ...(key ? [size[i] * k * 0.1, size[i] * k * 0.09, fn * 0.3, (kg() - 0.5) * 20, gp3(), gp3(), Math.floor(kg() * 14), 0.4 + kg() * 0.6, (kg() - 0.5) * 30, BROKERS[1], kg() * 100] : [])] });
    return { as_of: BD, from, to, sessions: k, columns: ['t', 'value', 'fbuy', 'fsell', 'dbuy', 'dsell', 'fnet', 'top3_score', 'top3_buyers', 'top3_sellers', 'k', 'cr3', 'inst_retail', 'inst_top_broker', 'inst_top_share', ...(key ? ['gbuy', 'gsell', 'gnet', 'gtop3_score', 'gtop3_buyers', 'gtop3_sellers', 'gk', 'gcr3', 'ginst_retail', 'ginst_top_broker', 'ginst_top_share'] : [])], rows, cached: false };
  }
  return { files: { 'overview-meta': meta, 'overview-series': series, 'overview-stocks': stocksFile, 'leaderboard-day': day, 'leaderboard-investor': investor, 'leaderboard-nonreg': nonreg,
    'leaderboard-nonreg-recent': realRecent ?? recentOf(nonreg) }, group, custom, tickers, bdates, wdates };
}
/** leaderboard-nonreg-recent from leaderboard-nonreg, by the publisher's rule (leaderboard.py recent_doc, CONTRACT.md 3.1):
    the rows of the newest `n` sessions, and over every session the market's value per board and each stock's (sparse) */
export function recentOf(nonreg, n = 60) {
  const S = nonreg.sessions, first = S[Math.max(0, S.length - n)], at = new Map(S.map((d, i) => [d, i])), c = nonreg.columns;
  const I = { d: c.indexOf('d'), t: c.indexOf('t'), b: c.indexOf('board'), v: c.indexOf('value') };
  const market = { nego: S.map(() => 0), cash: S.map(() => 0) }, daily = { nego: {}, cash: {} };
  for (const r of nonreg.rows) {
    const i = at.get(r[I.d]), v = r[I.v]; if (i === undefined || !v) continue;
    market[r[I.b]][i] += v;
    const p = (daily[r[I.b]][r[I.t]] ??= {}); p[i] = (p[i] ?? 0) + v;
  }
  const sparse = m => Object.fromEntries(Object.keys(m).sort().map(t => [t, Object.keys(m[t]).map(Number).sort((a, b) => a - b).map(i => [i, m[t][i]])]));
  return { ...nonreg, from: first, rows: nonreg.rows.filter(r => r[I.d] >= first), market, daily: { nego: sparse(daily.nego), cash: sparse(daily.cash) } };
}
export const fakeSha = name => [...name].reduce((s, c) => s + c.charCodeAt(0).toString(16), '').padEnd(64, '0').slice(0, 64);
