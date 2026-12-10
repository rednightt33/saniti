/* figures.ts against the SQL's rules (tests/market.ts Sql, a re-statement of the migration's functions that never calls
   model.ts) on a synthetic market with the special cases (a session without a close, a listing inside the period, a
   `terms` basis action, odd lots, a warrant outside the universe, Nego rows, rows that net to 0), and against the page's
   own path (model.ts computeStock) on a plain stock. Values are compared after terminal-api's rounding (pyRound for the
   aggregate, pgRound for a Custom range): what the page would read from either source. */
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { computeStock, fresh, prepareStock, rangeOf } from '../../edge-bff/broker_pnl/src/model.ts';
import { STOCK_COLUMNS } from '../src/answers.ts';
import { Scratch, aggregate, customStock } from '../src/figures.ts';
import type { AggregateAsk } from '../src/figures.ts';
import { pgRound, pyRound } from '../src/round.ts';
import { Sql, makeMarket } from './market.ts';
import { snapshotOf } from './helpers.ts';

const M = makeMarket({ stocks: 14, brokers: 9, sessions: 150, seed: 11 });
const SQL = new Sql(M);
const NAMES: Record<string, string> = { corr: 'corr', up_share: 'upShare', net_value: 'netV', traded_value: 'tv', price_change: 'chg', last_close: 'last',
  n_uw: 'nUW', n_pf: 'nPF', uw_loss: 'uwLoss', uw_cost: 'uwCost', pf_gain: 'pfGain', pf_cost: 'pfCost', realized: 'realized', nearest_cost: 'nearest',
  loss_d: 'lossD', loss_f: 'lossF', gain_d: 'gainD', gain_f: 'gainF', held_lots: 'hInv', held_cost: 'hCost', unrealized: 'unr', group_net_lots: 'netL', sides: 'sides' };
const rounded = (row: Record<string, unknown>, get: (name: string) => unknown) =>
  Object.fromEntries(STOCK_COLUMNS.filter(([n]) => !['ticker', 'investor_key', 'show_key'].includes(n)).map(([n, d]) => [n, pyRound(get(n) as number, d as number)]));

test('the five presets: every stock under every filter equals the SQL after terminal-api rounding', async () => {
  const snap = await snapshotOf(M);
  assert.deepEqual([...snap.presets.keys()], ['20D', '1M', '3M', '6M', 'YTD']);
  assert.equal(snap.anomalies.dates, 0);
  const asks: Omit<AggregateAsk, 'period'>[] = [];
  for (const investor of ['all', 'D', 'F'] as const) for (const show of ['all', 'uw', 'pf'] as const) asks.push({ investor, show, brokers: [], behaviour: 'all' });
  for (const behaviour of ['dipadd', 'dipsell', 'rallyadd', 'rallysell']) asks.push({ investor: 'all', show: 'all', brokers: [], behaviour });
  asks.push({ investor: 'F', show: 'uw', brokers: [], behaviour: 'dipadd' });
  asks.push({ investor: 'all', show: 'all', brokers: ['AA', 'CA-F', 'DA-D'], behaviour: 'all' });      // a code and two sides
  asks.push({ investor: 'D', show: 'pf', brokers: ['BA'], behaviour: 'rallyadd' });
  let rows = 0;
  for (const p of M.periods) {
    const pos = SQL.positions(p.from, M.as_of), series = SQL.stockDays(p.from, M.as_of).filter(s => pos.some(x => x.ticker === s.ticker));
    const preset = snap.presets.get(p.key)!;
    assert.equal(preset.sides, pos.length, `${p.key}: broker-sides`);
    for (const ask of asks) {
      const mine = aggregate(snap, preset, { period: p.key, ...ask });
      const sql = SQL.figures(pos, series, p.sessions, ask.investor, ask.show, ask.brokers, ask.behaviour);
      assert.deepEqual(mine.map(f => f.ticker), sql.map(f => f.ticker), `${p.key} ${JSON.stringify(ask)}: the stocks`);
      mine.forEach((f, k) => {
        const a = rounded({}, n => (f as unknown as Record<string, number>)[NAMES[n]]), b = rounded({}, n => sql[k][n]);
        assert.deepEqual(a, b, `${p.key} ${JSON.stringify(ask)} ${f.ticker}`);
        rows++;
      });
    }
  }
  assert.ok(rows > 400, `${rows} rows compared`);
});

test('the special stocks: NEWL has no price change, SUSP walks its sessions without a close, XWAR is left out', async () => {
  const snap = await snapshotOf(M);
  assert.ok(!snap.stocks.includes('XWAR'));
  const ytd = snap.presets.get('6M')!, j = snap.stockAt.get('NEWL') as number;
  const f = aggregate(snap, ytd, { period: '6M', investor: 'all', show: 'all', brokers: [], behaviour: 'all' }).find(x => x.ticker === 'NEWL');
  assert.ok(f && Number.isNaN(f.chg), 'a listing inside the period has no close before it: price change null');
  assert.ok(snap.before[j] === -Infinity);
  const susp = snap.stockAt.get('SUSP') as number;
  assert.ok(snap.own[susp].some(Number.isNaN) && snap.ff[susp].every(Number.isFinite));
});

test('a Custom range equals feature_09_positions and feature_09_stock_days after PostgreSQL rounding', async () => {
  const snap = await snapshotOf(M);
  for (const [from, to] of [[M.sessions[0], M.sessions[40]], [M.sessions[70], M.sessions[110]], [M.sessions[149], M.sessions[149]]]) {
    const a = snap.sIdx.get(from)!, b = snap.sIdx.get(to)!, W = b - a + 1;
    const scr = new Scratch(), sides: unknown[][] = [], stocks: unknown[][] = [];
    for (let j = 0; j < snap.stocks.length; j++) {
      const r = customStock(snap, j, a, b, snap.dayAt, scr);
      for (const p of r.positions) sides.push([snap.stocks[j], p.code, p.side, ...[p.inv, p.avg, p.buyL, p.buyV, p.sellL, p.sellV, p.real, p.bv.dipadd, p.bv.dipsell, p.bv.rallyadd, p.bv.rallysell, p.net].map((v, i) => pgRound(v, [4, 6, 4, 0, 4, 0, 0, 0, 0, 0, 0, 0][i])), p.st, p.beh, pgRound(p.unreal, 0), Array.from(p.gnet as Float64Array, v => pgRound(v, 0))]);
      if (r.stock) stocks.push([r.stock.ticker, pgRound(r.stock.prev, 2), pgRound(r.stock.last, 2), Array.from(r.stock.close, v => pgRound(v, 2)), Array.from(r.stock.tv, v => pgRound(v, 0))]);
    }
    const want = SQL.positions(from, to).map(x => {
      const dense = new Array(W).fill(0);
      for (const [i, v] of x.days) dense[i] = v;
      return [x.ticker, x.broker, x.inv, ...[x.s[0], x.s[1], x.s[2], x.s[3], x.s[4], x.s[5], x.s[6], x.s[7], x.s[8], x.s[9], x.s[10], x.s[11]].map((v, i) => pgRound(v, [4, 6, 4, 0, 4, 0, 0, 0, 0, 0, 0, 0][i])),
        x.status, x.behaviour, pgRound(x.unreal, 0), dense.map(v => pgRound(v, 0))];
    });
    assert.deepEqual(sides, want, `${from}..${to}: the broker-sides`);
    const wantStocks = SQL.stockDays(from, to).map(s => [s.ticker, pgRound(s.prev, 2), pgRound(s.last, 2), s.daily_close.map(v => pgRound(v, 2)), s.daily_tv.map(v => pgRound(v, 0))]);
    assert.deepEqual(stocks, wantStocks, `${from}..${to}: the stocks`);
  }
});

test('one walk: a plain stock walked by the worker equals the page\'s own computeStock (model.ts) on the same rows', async () => {
  const snap = await snapshotOf(M), t = 'S000', j = snap.stockAt.get(t)!, p = M.periods.find(x => x.key === '3M')!;
  // the page's stock answer for t (edge-bff's stock route shape): its prices and its Regular rows
  const rows = M.sessions.flatMap(d => M.broker[d].filter(r => r[0] === t && r[3] === 'Regular').map(r => [d, ...r]));
  const bundle = { ticker: t, site: 'beta' as const, from: '2025-01-02', through: { price: M.as_of, broker: M.as_of },
    price: { columns: ['d', 'o', 'h', 'l', 'c'], d: M.prices[t].map(r => r[0]), o: M.prices[t].map(r => r[1]), h: M.prices[t].map(r => r[2]), l: M.prices[t].map(r => r[3]), c: M.prices[t].map(r => r[4]) },
    broker: { columns: ['d', 'b', 'i', 'bv', 'sv', 'bl', 'sl'], d: rows.map(r => r[0] as string), b: rows.map(r => r[2] as string), i: rows.map(r => (r[3] === 'Foreign' ? 'F' : 'D') as 'D' | 'F'),
      bv: rows.map(r => r[5] as number), sv: rows.map(r => r[6] as number), bl: rows.map(r => r[7] as number), sl: rows.map(r => r[8] as number) }, basis: null };
  const prep = prepareStock(bundle, M.as_of), s0 = prep.dates.indexOf(p.from), page = computeStock(prep, { t, name: t, sector: '', industry: null }, s0, prep.dates.length, fresh());
  const mine = aggregate(snap, snap.presets.get('3M')!, { period: '3M', investor: 'all', show: 'all', brokers: [], behaviour: 'all' }).find(x => x.ticker === t)!;
  for (const k of ['nUW', 'nPF', 'uwLoss', 'uwCost', 'pfGain', 'pfCost', 'realized', 'hInv', 'hCost', 'unr', 'netL', 'netV', 'upShare', 'corr', 'tv', 'last', 'chg'] as const)
    assert.equal((mine as unknown as Record<string, number>)[k], (page.row as unknown as Record<string, number>)[k], k);
  assert.equal(j >= 0, true);
});

/** the page's stock answer of t (edge-bff's stock route shape): its prices, its Regular rows and its broker basis */
function bundleOf(t: string) {
  const rows = M.sessions.flatMap(d => M.broker[d].filter(r => r[0] === t && r[3] === 'Regular').map(r => [d, ...r]));
  const ba = M.basis.filter(b => b[0] === t);
  return { ticker: t, site: 'beta' as const, from: '2025-01-02', through: { price: M.as_of, broker: M.as_of },
    price: { columns: ['d', 'o', 'h', 'l', 'c'], d: M.prices[t].map(r => r[0]), o: M.prices[t].map(r => r[1]), h: M.prices[t].map(r => r[2]), l: M.prices[t].map(r => r[3]), c: M.prices[t].map(r => r[4]) },
    broker: { columns: ['d', 'b', 'i', 'bv', 'sv', 'bl', 'sl'], d: rows.map(r => r[0] as string), b: rows.map(r => r[2] as string), i: rows.map(r => (r[3] === 'Foreign' ? 'F' : 'D') as 'D' | 'F'),
      bv: rows.map(r => r[5] as number), sv: rows.map(r => r[6] as number), bl: rows.map(r => r[7] as number), sl: rows.map(r => r[8] as number) },
    basis: ba.length ? { columns: ['ex', 'type', 'factor', 'status'], ex: ba.map(b => b[1]), type: ba.map(b => b[2]), factor: ba.map(b => b[3]), status: ba.map(b => b[4]) } as never : null };
}
test('check C1207-G02: the page walks a stock on the period\'s sessions, so every stock equals the worker, the special ones too', async () => {
  // SUSP has no close on three sessions and broker rows on them (the page counted its price days as the sessions: fewer
  // sessions, a larger up share, those rows dropped); NEWL lists inside the 6M and YTD periods (its first day is up); BASI
  // carries a terms factor; ODDL odd lots
  const snap = await snapshotOf(M), same = (a: number, b: number) => Object.is(a, b) || a === b;
  for (const t of ['S000', 'SUSP', 'NEWL', 'BASI', 'ODDL']) {
    const prep = prepareStock(bundleOf(t), M.as_of, M.sessions);
    assert.deepEqual(prep.dates, M.sessions, `${t}: the axis is the sessions`);
    // a period from the window's first session has no session before it on the page (the stock answer starts there): the
    // test market's YTD; on the beta the window starts on 2025-01-02, before every period of 2026
    for (const p of M.periods.filter(x => x.from > M.sessions[0])) {
      const rg = rangeOf(prep.dates, p.from, M.as_of)!, page = computeStock(prep, { t, name: t, sector: '', industry: null }, rg.s0, rg.E, fresh());
      assert.equal(rg.E - rg.s0, p.sessions, `${t} ${p.key}: the period's sessions`);
      const mine = aggregate(snap, snap.presets.get(p.key)!, { period: p.key, investor: 'all', show: 'all', brokers: [], behaviour: 'all' }).find(x => x.ticker === t);
      if (!mine) { assert.equal(page.all.length, 0, `${t} ${p.key}: no side on either`); continue }
      for (const k of ['nUW', 'nPF', 'uwLoss', 'uwCost', 'pfGain', 'pfCost', 'realized', 'hInv', 'hCost', 'unr', 'netL', 'netV', 'upShare', 'corr', 'tv', 'last', 'chg'] as const) {
        const a = (mine as unknown as Record<string, number>)[k], b = (page.row as unknown as Record<string, number>)[k];
        assert.ok(same(a, b), `${t} ${p.key} ${k}: worker ${a}, page ${b}`);
      }
    }
  }
  // the class, not the instance: SUSP's own closes miss sessions, and its rows on them are walked
  const susp = prepareStock(bundleOf('SUSP'), M.as_of, M.sessions);
  assert.ok(Array.from(susp.own).some(x => !x) && Array.from(susp.close).every(Number.isFinite));
});
