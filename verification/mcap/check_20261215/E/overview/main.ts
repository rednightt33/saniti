/* Agent E (EXEC-MCAP check 2026-12-15): the Market Overview page on made-up files in the publisher's shapes (apps/edge-bff/overview/src/types.ts),
   size basis 'market_cap' (default) or 'adv20_value' (?basis=adv). No market data: invented tickers, a seeded random walk. Test entry only. */
import '../../../../../apps/edge-bff/shared/focus-modality.ts';
import '../../../../../apps/edge-bff/shared/table-rove.ts';
import '../../../../../apps/edge-bff/shared/legend.css';
import '../../../../../apps/edge-bff/overview/src/styles/overview.css';
import { start } from '../../../../../apps/edge-bff/overview/src/app.ts';
import type { OverviewApi } from '../../../../../apps/edge-bff/overview/src/types.ts';

const p = new URLSearchParams(location.search), basis = p.get('basis') === 'adv' ? 'adv20_value' : 'market_cap';
let s = 11; const r = () => ((s = Math.imul(s, 1664525) + 1013904223 >>> 0) / 4294967296);
const SECT = ['Energy', 'Financials', 'Basic Materials', 'Consumer Non-Cyclicals', 'Consumer Cyclicals', 'Healthcare', 'Industrials', 'Infrastructures', 'Properties & Real Estate', 'Technology', 'Transportation & Logistic'];
const IDX = ['IDXENERGY', 'IDXFINANCE', 'IDXBASIC', 'IDXNONCYC', 'IDXCYCLIC', 'IDXHEALTH', 'IDXINDUST', 'IDXINFRA', 'IDXPROPERT', 'IDXTECHNO', 'IDXTRANS'];
const N = 130, tickers: string[] = [], names: string[] = [], sectors: string[] = [];
for (let i = 0; i < N; i++) { const t = 'Y' + String.fromCharCode(65 + (i % 26)) + String.fromCharCode(65 + Math.floor(i / 26)) + (i % 2 ? 'K' : 'Q'); tickers.push(t); names.push(`PT Contoh ${t} Tbk`); sectors.push(SECT[i % SECT.length]) }
const dates: string[] = []; { const d = new Date('2026-12-14T00:00:00Z'); while (dates.length < 60) { if (d.getUTCDay() % 6) dates.unshift(d.toISOString().slice(0, 10)); d.setUTCDate(d.getUTCDate() - 1) } }
const walk = (n: number, a: number, v: number) => { const o = [a]; for (let i = 1; i < n; i++) o.push(Math.max(1, o[i - 1] * (1 + v * (r() + r() + r() - 1.5)))); return o.map(x => Math.round(x * 100) / 100) };
const ih = walk(60, 7000, .007), lq = walk(60, 900, .007), idx: Record<string, number[]> = { IHSG: ih, LQ45: lq }, sec: Record<string, number[]> = {};
SECT.forEach((n, k) => { sec[n] = walk(60, 1000 + 80 * k, .008) });
const cap = tickers.map(() => 3e11 * (1 + 600 * Math.pow(r(), 3))), adv = tickers.map(() => 2e9 * (1 + 300 * Math.pow(r(), 3)));
const meta = { schema: 1, market: 'IHSG', benchmark: 'LQ45', stocks: { ticker: tickers, name: names, sector: sectors },
  sectors: SECT.map((name, k) => ({ name, index: IDX[k] })), lists: [{ key: 'INDEX:1', kind: 'INDEX', code: 'LQ45', name: 'LQ45', members: tickers.slice(0, 45) }],
  dates: dates.slice(-20), size_basis: basis, prices_through: dates[59], broker_through: dates[58], periods: { flow: ['1D', '5D', '1M', '3M'] } };
const series = { schema: 1, dates, index: { ...idx, ...Object.fromEntries(IDX.map((x, k) => [x, sec[SECT[k]]])) }, sector: sec,
  above_ema50: dates.map(() => Math.round(30 + 40 * r())), above_ema200: dates.map(() => Math.round(30 + 30 * r())), breadth_n: dates.map(() => [N, N] as [number, number]),
  flow: { dates: dates.slice(0, 59), foreign_buy: dates.slice(0, 59).map(() => 3e12 * (0.5 + r())), foreign_sell: dates.slice(0, 59).map(() => 3e12 * (0.5 + r())), turnover: dates.slice(0, 59).map(() => 9e12 * (0.5 + r())) } };
const day = (d: string) => { const i = dates.indexOf(d), pr = (k: number) => (i - k >= 0 ? 1 : 0);
  const rr = () => Math.round((r() - 0.5) * 600) / 100, ii = tickers.map((_, k) => k);
  return { schema: 1, date: d, prior_date: dates[i - 1] ?? null, size_basis: basis,
    index: { IHSG: { open: ih[i - 1], high: ih[i] * 1.004, low: ih[i] * 0.99, close: ih[i], prior_close: ih[i - 1] }, LQ45: { open: lq[i - 1], high: lq[i] * 1.004, low: lq[i] * .99, close: lq[i], prior_close: lq[i - 1] } },
    volatility: { window: 20, value: 12.5, rank_1y: 40 }, breadth: { advancers: 60, decliners: 55, unchanged: 15 },
    market: { date: dates[i - 1], turnover: 9e12, turnover_avg20: 1e13, turnover_ratio: 0.9, foreign_net_1d: 1e11, foreign_net_10d: -2e12,
      periods: { '1D': { buy: 3e12, sell: 2.9e12, net: 1e11, from: dates[i - 1] }, '5D': { buy: 15e12, sell: 14e12, net: 1e12, from: dates[i - 5] }, '1M': { buy: 60e12, sell: 59e12, net: 1e12, from: dates[i - 20] }, '3M': null } },
    stocks: { i: ii, close: ii.map(k => Math.round(200 + 100 * k)), r1d: ii.map(rr), r5d: ii.map(rr), r1m: ii.map(rr), size: ii.map(k => Math.round(basis === 'market_cap' ? cap[k] : adv[k])),
      above_ema50: ii.map(() => (r() > .5 ? 1 : 0)), above_ema200: ii.map(() => (r() > .5 ? 1 : 0)), fnet_1d: ii.map(() => Math.round((r() - .5) * 2e10)), fnet_5d: ii.map(() => Math.round((r() - .5) * 8e10)), fnet_1m: ii.map(() => Math.round((r() - .5) * 2e11)), fnet_3m: ii.map(() => Math.round((r() - .5) * 5e11)) },
    intraday: { '5m': { t: Array.from({ length: 20 }, (_, k) => 1797217200 + 300 * k), c: Array.from({ length: 20 }, () => ih[i] * (1 + (r() - .5) * .006)) }, '1h': { t: Array.from({ length: 6 }, (_, k) => 1797217200 + 3600 * k), c: Array.from({ length: 6 }, () => ih[i] * (1 + (r() - .5) * .006)) } } } };
const docs: Record<string, any> = { 'overview-meta': meta, 'overview-series': series };
for (const d of meta.dates) docs[`overview-day-${d}`] = day(d);
const index = { finished_at: 'fixture', files: Object.fromEntries(Object.keys(docs).map(k => [k, { sha256: 'f'.repeat(64), bytes: 1, rows: 0, as_of: k.startsWith('overview-day-') ? k.slice(13) : null }])) };
const api: OverviewApi = { index: async () => index as any, file: async <T>(name: string) => { const d = docs[name]; if (!d) throw new Error(`no fixture ${name}`); return d as T } };
if (p.get('theme') === 'dark') { document.documentElement.dataset.theme = 'dark'; document.documentElement.classList.add('dark') }
void start(api, document.getElementById('view') as HTMLElement).boot();
