/* CHART_INTERACTIONS C12, the finger on every chart of the shared module that a page can draw from made-up data: Sector, Broker P&L, Overview (their fixture builds), Leaderboard, Pattern Scan and the
   Strategy Monitor (their builds, on their own made-up servers). Every tab and every expand window is opened on a phone, each chart in it found by the module's own mark and tried with finger.mjs.
     in apps/edge-bff: npm run build:fixture in sector, broker_pnl and overview; npm run build in leaderboard, pattern_scan and strategy_monitor; then
     node verification/charts/finger_check.mjs [page ...]      (the pages side by side; exit 1 on a failure). The Terminal's: terminal_look/finger_check.mjs */
import http from 'node:http';
import fs from 'node:fs';
import path from 'node:path';
import { loadPlaywright } from '../../docs/known-slop/probe/slop_probe.mjs';
import { fingerCheck } from './finger.mjs';

const { chromium } = loadPlaywright(), EDGE = path.join(import.meta.dirname, '../../apps/edge-bff'), TYPES = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.woff2': 'font/woff2', '.svg': 'image/svg+xml' };
const still = name => new Promise(done => { const dist = path.join(EDGE, name, 'dist-fixture'), srv = http.createServer((q, r) => { const p = new URL(q.url, 'http://x').pathname, at = p.startsWith('/fonts/') ? path.join(EDGE, 'static', p) : path.join(dist, p.replace(/^\/[a-z_]+-app\//, '') || 'index.html'); const f = fs.existsSync(at) && fs.statSync(at).isFile() ? at : p.endsWith('/') ? path.join(dist, 'index.html') : null; if (!f) { r.writeHead(404); return r.end() } r.writeHead(200, { 'content-type': TYPES[path.extname(f)] ?? 'application/octet-stream' }); r.end(fs.readFileSync(f)) }).listen(0, '127.0.0.1', () => done({ srv, base: `http://127.0.0.1:${srv.address().port}/${name}-app/` })) });
const PAGES = {
  sector: { open: () => still('sector'), ready: 'body[data-ready="1"]' }, broker_pnl: { open: () => still('broker_pnl') }, overview: { open: () => still('overview') },
  leaderboard: { open: async () => (await import('../../apps/edge-bff/leaderboard/tests/look/serve.mjs')).serve({}) }, pattern_scan: { open: async () => (await import('../../apps/edge-bff/pattern_scan/tests/look/serve.mjs')).serve({ stocks: 200 }) },
  strategy_monitor: { open: async () => { const port = 9400 + process.pid % 300, srv = (await import('../../apps/edge-bff/strategy_monitor/tests/look/board-serve.mjs')).serve(port); return { srv, base: `http://127.0.0.1:${port}/strategy_monitor-app/` } }, tabs: ['ind'] },
};
const want = process.argv.slice(2), b = await chromium.launch(); let bad = 0;
/** the charts a finger moves, in view of the page as it stands, each given a name of its own */
const hosts = p => p.evaluate(() => [...document.querySelectorAll('*')].filter(e => e.__fingersOn && e.offsetParent && e.clientWidth > 100 && e.clientHeight > 80 && e.querySelector('svg')).map((e, i) => { const id = `fg${i}`; e.dataset.fg = id; const card = e.closest('[data-card],section,.card,.xvw,[role=dialog]'); return { id, name: (card?.getAttribute('aria-label') || card?.dataset.card || card?.querySelector('h2,h3,b,.ttl')?.textContent || e.id || e.className).trim().slice(0, 50) } }));
async function run(name) {
  const page = PAGES[name], { srv, base } = await page.open(), out = [], p = await (await b.newContext({ viewport: { width: 390, height: 844 }, hasTouch: true, isMobile: true })).newPage(); p.setDefaultTimeout(9000); p.on('pageerror', e => { bad++; out.push(`FAIL ${name}: ${e.message}`) }); let n = 0;
  /* what stands under an open window is not in reach */
  const seen = q => p.evaluate(x => { const e = document.querySelector(x); if (!e) return false; e.scrollIntoView({ block: 'center' }); const r = e.getBoundingClientRect(), at = document.elementFromPoint(r.left + r.width / 2, r.top + r.height * .35); return !!at && e.contains(at) }, q);
  const all = async where => { for (const { id, name: chart } of await hosts(p)) { const q = `[data-fg="${id}"]`; if (!await seen(q)) continue; let wrong; try { wrong = await fingerCheck(p, q) } catch (e) { wrong = [String(e).split('\n')[0]] } n++; if (wrong.length) bad++; out.push(`${wrong.length ? 'FAIL' : 'ok  '} ${name}, ${where}, ${chart}${wrong.length ? `: ${wrong.join('; ')}` : ''}`) } };
  await p.goto(base); await p.waitForTimeout(1500); const tabs = page.tabs ?? await p.$$eval('#tabs [data-t]', L => L.map(e => e.dataset.t));
  for (const t of tabs.length ? tabs : ['']) {
    if (t) { await p.evaluate(x => document.querySelector(`#tabs [data-t="${x}"]`).click(), t); await p.waitForFunction(() => [...document.querySelectorAll('*')].some(e => e.__fingersOn && e.offsetParent), null, { timeout: 8000 }).catch(() => {}); await p.waitForTimeout(1200) } await all(t || 'page'); const more = await p.$$eval('.fwx', L => L.filter(e => e.offsetParent).length);
    for (let i = 0; i < more; i++) { await p.evaluate(k => [...document.querySelectorAll('.fwx')].filter(e => e.offsetParent)[k]?.click(), i); await p.waitForTimeout(900); await all(`${t} window ${i + 1}`); await p.keyboard.press('Escape'); await p.waitForTimeout(350) }
  }
  if (!n) { bad++; out.push(`FAIL ${name}: no chart found`) } console.log(out.join('\n')); srv?.closeAllConnections?.(); srv?.close?.(); await p.context().close();
}
await Promise.all(Object.keys(PAGES).filter(n => !want.length || want.includes(n)).map(n => run(n).catch(e => { bad++; console.log(`FAIL ${n}: ${String(e).slice(0, 300)}`) }))); await b.close(); console.log(bad ? `FAILED: ${bad}` : 'ALL OK'); process.exit(bad ? 1 : 0);
