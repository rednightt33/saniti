/* EXEC-BROKER-PNL walk check (job.py): the page's own model (model.mjs, bundled from apps/edge-bff/broker_pnl/src/model.ts)
   over the rows job.py read from dev, compared with the rows refresh_feature_09 stored. Prints OUT lines and a VERDICT. */
import { readFileSync } from 'node:fs';
import * as M from './model.mjs';

const input = JSON.parse(readFileSync(process.argv[2], 'utf8'));
const out = (name, v) => console.log('OUT ' + name + ' ' + JSON.stringify(v));
const rel = (a, b) => (a === b ? 0 : Math.abs(a - b) / Math.max(1, Math.abs(b)));
let worst = 0, bad = [];
for (const s of input.stocks) {
  const b = {
    ticker: s.ticker, site: 'beta', from: '2025-01-02', through: { price: input.as_of, broker: input.as_of },
    price: { columns: ['d', 'o', 'h', 'l', 'c'], d: s.price.map(r => r[0]), o: s.price.map(r => r[1]), h: s.price.map(r => r[2]), l: s.price.map(r => r[3]), c: s.price.map(r => r[4]) },
    broker: { columns: ['d', 'b', 'i', 'bv', 'sv', 'bl', 'sl'], d: s.broker.map(r => r[0]), b: s.broker.map(r => r[1]), i: s.broker.map(r => (r[2] === 'Foreign' ? 'F' : 'D')),
      bv: s.broker.map(r => r[3]), sv: s.broker.map(r => r[4]), bl: s.broker.map(r => r[5]), sl: s.broker.map(r => r[6]) },
    basis: null,
  };
  const prep = M.prepareStock(b, input.as_of);
  for (const [key, per] of Object.entries(s.periods)) {
    if (!per.positions.length) { out(`empty_${s.ticker}_${key}`, true); continue }
    const start = per.positions[0][0], rg = M.rangeOf(prep.dates, start, input.as_of);
    const mine = new Map();
    for (const side of prep.sides) { const p = M.walk(s.ticker, side, prep.close, rg.s0, rg.E); if (p) mine.set(p.key, p) }
    const sql = new Map(per.positions.map(r => [`${r[1]}-${r[2]}`, r]));
    const onlyPage = [...mine.keys()].filter(k => !sql.has(k)), onlySql = [...sql.keys()].filter(k => !mine.has(k));
    let max = { d: 0 }, words = 0;
    for (const [k, r] of sql) {
      const p = mine.get(k); if (!p) continue;
      const pairs = { inv: [p.inv, r[3]], avg: [p.avg, r[4]], buyL: [p.buyL, r[5]], buyV: [p.buyV, r[6]], sellL: [p.sellL, r[7]], sellV: [p.sellV, r[8]],
        real: [p.real, r[9]], dipBuy: [p.bv.dipadd, r[10]], dipSell: [p.bv.dipsell, r[11]], rallyBuy: [p.bv.rallyadd, r[12]], rallySell: [p.bv.rallysell, r[13]],
        net: [p.net, r[14]], unreal: [p.unreal, r[17]] };
      for (const [f, [a, x]] of Object.entries(pairs)) { const d = rel(a, x); if (d > max.d) max = { d, side: k, field: f, page: a, sql: x } }
      if (p.st !== r[15] || p.beh !== r[16]) { words++; if (bad.length < 20) bad.push({ t: s.ticker, key, side: k, page: [p.st, p.beh], sql: [r[15], r[16]] }) }
    }
    // the stock's row (investor all, show all): the page's computeStock against Feature_09_Broker_Stock
    const info = { t: s.ticker, name: s.ticker, sector: '', industry: null };
    const row = M.computeStock(prep, info, rg.s0, rg.E, M.fresh()).row, st = per.stock;
    const rp = { held: [row.held, st[1] === undefined ? NaN : st[2] + st[3]], nUW: [row.nUW, st[2]], nPF: [row.nPF, st[3]], uwLoss: [row.uwLoss, st[4]], uwCost: [row.uwCost, st[5]],
      pfGain: [row.pfGain, st[6]], pfCost: [row.pfCost, st[7]], realized: [row.realized, st[8]], hInv: [row.hInv, st[10]], hCost: [row.hCost, st[11]], unr: [row.unr, st[12]],
      netL: [row.netL, st[13]], netV: [row.netV, st[14]], tv: [row.tv, st[15]], upShare: [row.upShare, st[16]], corr: [row.corr, st[17]], chg: [row.chg, st[18]], last: [row.last, st[19]] };
    let smax = { d: 0 };
    for (const [f, [a, x]] of Object.entries(rp)) {
      if (x === null || x === undefined) { if (Number.isFinite(a)) smax = { d: Infinity, field: f, page: a, sql: x }; continue }
      const d = rel(a, x); if (d > smax.d) smax = { d, field: f, page: a, sql: x };
    }
    worst = Math.max(worst, max.d, smax.d);
    out(`${s.ticker}_${key}`, { from: start, sessions: rg.E - rg.s0, sides_sql: sql.size, sides_page: mine.size, only_page: onlyPage.slice(0, 5), only_sql: onlySql.slice(0, 5),
      status_or_behaviour_differs: words, worst_side: max, worst_stock: smax });
    if (onlyPage.length || onlySql.length) bad.push({ t: s.ticker, key, onlyPage: onlyPage.length, onlySql: onlySql.length });
  }
}
out('differences', bad);
console.log(`VERDICT ${!bad.length && worst <= 1e-9 ? 'EQUAL' : 'DIFFERS'} worst_relative=${worst}`);
