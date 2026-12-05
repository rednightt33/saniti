// EXEC-BROKER-PNL P1 rehearsal: the prototype's own compute() as the oracle of the SQL walk and figures.
// node oracle.js <snapshot.json> <combos.json> <out.json>
// Opens verification/broker_pnl/prototype/edge-broker-pnl-final.html in Chromium (?data=external: the fixture generator is
// never called), loads the synthetic snapshot through EdgeBrokerPnl.load, and for every combo (period, filters) sets the
// context and writes compute()'s per-stock rows and per-side records. Needs Playwright (NODE_PATH or /opt/node-tools).
const fs = require('fs');
const path = require('path');
let chromium;
try { ({ chromium } = require('playwright')); } catch (_) { ({ chromium } = require('/opt/node-tools/node_modules/playwright')); }

const [snapFile, combosFile, outFile] = process.argv.slice(2);
const PAGE = 'file://' + path.resolve(__dirname, '../../prototype/edge-broker-pnl-final.html') + '?data=external';

(async () => {
  const browser = await chromium.launch({ executablePath: process.env.CHROMIUM || '/opt/pw-browsers/chromium', args: ['--no-sandbox'] });
  const page = await (await browser.newContext({ viewport: { width: 1440, height: 900 } })).newPage();
  await page.route(/fonts\.(googleapis|gstatic)\.com/, r => r.abort());
  const errors = [];
  page.on('pageerror', e => errors.push(e.message));
  await page.goto(PAGE);
  await page.waitForFunction(() => window.EdgeBrokerPnl && window.EdgeBrokerPnl.status().status === 'waiting');
  const snap = JSON.parse(fs.readFileSync(snapFile, 'utf8'));
  const loaded = await page.evaluate(p => window.EdgeBrokerPnl.load(p), snap);
  if (!loaded.ok) throw new Error('snapshot refused: ' + JSON.stringify(loaded.errors));
  const combos = JSON.parse(fs.readFileSync(combosFile, 'utf8'));
  const out = { warnings: loaded.warnings, results: [] };
  for (const c of combos) {
    const r = await page.evaluate(c => {
      const api = window.EdgeBrokerPnl;
      const set = api.setContext({ period: c.period, filters: { show: c.show, behaviour: c.behaviour, investor: c.investor, brokers: c.brokers || [] } });
      if (set.rejected.length) return { rejected: set.rejected };
      const res = api._test.compute(null);
      const num = v => (typeof v === 'number' && isFinite(v)) ? v : null;
      return {
        s0: res.s0, e: res.e, W: res.W, skipped: res.skipped,
        rows: res.rows.map(a => ({ t: a.t, last: a.last, chg: num(a.chg), nUW: a.nUW, nPF: a.nPF, uwLoss: a.uwLoss, uwCost: a.uwCost,
          pfGain: a.pfGain, pfCost: a.pfCost, realized: a.realized, nearest: num(a.nearest), lossD: a.lossD, lossF: a.lossF,
          gainD: a.gainD, gainF: a.gainF, netL: a.netL, netV: a.netV, hInv: a.hInv, hCost: a.hCost, unr: a.unr,
          upShare: num(a.upShare), netF: num(a.netF), corr: num(a.corr), held: a.held, n: a.n })),
        all: res.all.map(o => ({ t: o.t, key: o.key, inv: o.inv, avg: o.avg, real: o.real, buyL: o.buyL, sellL: o.sellL,
          buyAvg: o.buyAvg, sellAvg: o.sellAvg, unreal: o.unreal, st: o.st, beh: o.beh, bv: o.bv })),
      };
    }, c);
    out.results.push({ combo: c, ...r });
  }
  out.errors = errors;
  fs.writeFileSync(outFile, JSON.stringify(out));
  await browser.close();
})().catch(e => { console.error(e); process.exit(1); });
