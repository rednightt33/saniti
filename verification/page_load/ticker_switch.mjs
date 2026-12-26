/* How fast the Terminal shows another ticker, one that comes back and a first one, and what it keeps in memory (PAGE_PERFORMANCE.md
   section 7.6; ERRORS M1173, M1174). The built Terminal on the look checks' stand-in (terminal_look/serve.mjs), made-up prices of the
   real sizes: three stocks of three years with 95 brokers a day, their intraday bars, two coins. A delay is added to every request:
   without it the ways to the server and back, which are most of what a person waits for, do not show.
     node ticker_switch.mjs time [D|1h|5m] [delay ms, 200] [processor times slower, 1]
     node ticker_switch.mjs memory [D|1h|5m] [changes, 9]
   Build first: cd apps/edge-bff/terminal && npm run build. Two builds are compared on one machine, one after the other: this script with
   another checkout's Terminal is run from that checkout. Prints milliseconds from the click; never fails: the guards are
   terminal_look/ticker_switch_check.mjs paths 8 and 9. */
import { createRequire } from 'node:module';
import { execSync } from 'node:child_process';
import { mkdtempSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
process.env.LOOK_BONDS = '1';                                   // the bond list is there, as on the beta: a list that fails is asked for at every change
const { serve } = await import('../terminal_api/terminal_look/serve.mjs');
const { chromium } = createRequire(join(execSync('npm root -g', { encoding:'utf8' }).trim(), 'noop.js'))('playwright');
const [what = 'time', TF = 'D', a = '', b = ''] = process.argv.slice(2);

let seed = 11; const rnd = () => (seed = (seed * 1103515245 + 12345) % 2147483648) / 2147483648;
const DATA = mkdtempSync(join(tmpdir(), 'switch-')), days = [];
for (let t = Date.UTC(2024, 0, 2); t <= Date.UTC(2026, 11, 23); t += 86400000) if (new Date(t).getUTCDay() % 6) days.push(new Date(t).toISOString().slice(0, 10));
const write = (name, rows) => writeFileSync(join(DATA, `${name}.json`), JSON.stringify({ rows }));
const walk = (keys, from) => { let c = from; return keys.map(k => { const o = c; c = Math.max(200, Math.round(o * (1 + (rnd() - .5) * .03) / 5) * 5); return [k, o, Math.max(o, c) + 5, Math.min(o, c) - 5, c, Math.round(5e6 + rnd() * 5e7)] }) };
const TFS = { '5m':[300, 60, 95], '15m':[900, 20, 250], '1h':[3600, 6, 700], '4h':[14400, 2, 700] };       // seconds, bars a session, sessions
const bars = tf => { const [s, n, k] = TFS[tf]; return days.slice(-k).flatMap(d => Array.from({ length:n }, (_, i) => Date.parse(`${d}T02:00:00Z`) / 1000 + i * s)) };
const codes = Array.from({ length:95 }, (_, i) => String.fromCharCode(65 + i % 26) + String.fromCharCode(65 + Math.floor(i / 26) * 5 + i % 5));
const STOCKS = what === 'memory' ? ['BBRI', 'BBCA', 'ANTM', 'AAAA', 'BBBB', 'CCCC', 'DDDD', 'EEEE', 'FFFF', 'GGGG'] : ['BBRI', 'BBCA', 'ANTM'];
for (const [i, t] of STOCKS.entries()) {
  const px = walk(days, 2000 + 700 * i); write(`px_${t}`, px);
  write(`bk_${t}`, px.flatMap(r => codes.map(c => { const bl = Math.round(100 + rnd() * 9e4), sl = Math.round(100 + rnd() * 9e4); return [r[0], c, rnd() < .5 ? 'Domestic' : 'Foreign', 'Regular', bl * 100 * r[4], sl * 100 * r[4], bl, sl, false, 50, 50] })));
  if (TFS[TF]) write(`ix_${t}_${TF}`, walk(bars(TF), px.at(-1)[4]));
}
write('px_IHSG', walk(days, 7000)); if (TFS[TF]) write(`ix_IHSG_${TF}`, walk(bars(TF), 7000));

const s = await serve(DATA, 'BBRI'); s.shelf.on = true;
const br = await chromium.launch(), page = await (await br.newContext({ viewport:{ width:1440, height:900 } })).newPage(), cdp = await page.context().newCDPSession(page);
const IND = ['sma', 'ema', 'bollinger', 'rsi', 'macd'].map(def => ({ def, params:{} }));
await page.addInitScript(([tf, ind, first]) => { if (!localStorage.getItem('ml.symbol')) { localStorage.setItem('ml.symbol', first); localStorage.setItem('ml.tf', tf); localStorage.setItem('ml.stats.collapsed', '0'); localStorage.setItem('ml.ind.v1', ind) } },
  [TF, JSON.stringify(what === 'time' ? IND : []), 'BBRI']);
await page.goto(`${s.origin}/terminal-app/`); await page.waitForFunction(() => window.__flowAll === true, null, { timeout:40000 }); await page.waitForTimeout(2500);
/* `locator`, never `waitForSelector`: an element handed to this script is held by the browser's tools, with the whole ended page behind it */
const pick = async label => {
  await page.click('#symbolPill'); await page.locator('.gp-dialog').waitFor(); await page.locator('.gp-mk[data-m="All"]').click().catch(() => {});
  await page.keyboard.type(label.replace('USDT', '')); await page.waitForTimeout(200); await page.evaluate(() => performance.clearMarks());
  await page.click(`.gp-row >> text=${label}`);
  await page.waitForFunction(l => document.getElementById('symText').textContent === l && !document.querySelector('.ml-switch') && performance.getEntriesByName('terminal:ticker drawn').length, label, { timeout:20000 });
  return page.evaluate(() => { const at = n => performance.getEntriesByName('terminal:' + n)[0]?.startTime, z = at('ticker click'); return { data:Math.round(at('ticker data') - z), drawn:Math.round(at('ticker drawn') - z) } });
};
if (what === 'time') {
  const delay = +(a || 200), slower = +(b || 1);
  await cdp.send('Network.enable'); await cdp.send('Network.emulateNetworkConditions', { offline:false, latency:delay, downloadThroughput:4e6, uploadThroughput:2e6 });
  if (slower > 1) await cdp.send('Emulation.setCPUThrottlingRate', { rate:slower });
  console.log(`${TF}, ${delay} ms added to every request, processor ${slower}x slower: ms from the click`);
  const seen = new Set(['BBRI']);
  for (const t of ['BBCA', 'ANTM', 'BBCA', 'ETHUSDT', 'BTCUSDT', 'ETHUSDT', 'BBCA', 'BTCUSDT']) { const m = await pick(t); console.log(t.padEnd(9), seen.has(t) ? 'comes back' : 'first time', 'data', String(m.data).padStart(5), ' drawn', String(m.drawn).padStart(5)); seen.add(t); await page.waitForTimeout(2200) }
} else {
  const heap = async () => { for (let i = 0; i < 2; i++) await cdp.send('HeapProfiler.collectGarbage'); const h = await cdp.send('Runtime.getHeapUsage'); return Math.round((h.usedSize + (h.backingStorageSize || 0)) / 1e6) };
  console.log(`${TF}: MB held after a garbage collection`); console.log('BBRI      opened', await heap());
  for (const t of STOCKS.slice(1).slice(0, +(a || 9))) { await pick(t); await page.waitForTimeout(1500); console.log(t.padEnd(9), 'opened', await heap()) }
}
await br.close(); s.close(); process.exit(0);
