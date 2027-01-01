/* EXEC-MOBILE-LOOK stage 5: the head of a page that says it as it stands on the page (apps/edge-bff/shared/phone-own-head.ts), in a browser on made-up data, inside
   a frame whose parent says EDGE's bar draws the head (data-phone-bar), as the shell does. The filters of the Radar and Corporate Actions: filters_check.mjs.
     npm run build:fixture in apps/edge-bff/overview, watchlist, radar and corp_actions; npm run build in pattern_scan and strategy_monitor
     node --experimental-strip-types --no-warnings verification/mobile_look/pages_check.mjs [page ...]      SHOTS=<dir> writes pictures; exit 1 on a failure */
import { createServer } from 'node:http';
import { spawn } from 'node:child_process';
import { existsSync, readFileSync, statSync } from 'node:fs';
import { extname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { loadPlaywright } from '../../docs/known-slop/probe/slop_probe.mjs';
const EDGE = fileURLToPath(new URL('../../apps/edge-bff/', import.meta.url)), SHOTS = process.env.SHOTS, want = process.argv.slice(2);
const TYPES = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.woff2': 'font/woff2', '.svg': 'image/svg+xml' };
const files = (app, q = '') => () => new Promise(ok => { const s = createServer((a, r) => { const p = new URL(a.url, 'http://x').pathname; let f = p.startsWith('/fonts/') ? join(EDGE, 'static', p) : join(EDGE, app, 'dist-fixture', p.replace(`/${app}-app/`, '') || 'index.html');
  if (!existsSync(f) || statSync(f).isDirectory()) f = p.startsWith(`/${app}-app/`) ? join(EDGE, app, 'dist-fixture/index.html') : ''; if (!f) { r.writeHead(404); r.end(); return } r.writeHead(200, { 'content-type': TYPES[extname(f)] || 'application/octet-stream' }); r.end(readFileSync(f)) })
  .listen(0, () => ok({ url: t => `http://localhost:${s.address().port}/${app}-app/?theme=${t}${q}`, end: () => s.close() })) });
const pattern = async () => { const x = await (await import(EDGE + 'pattern_scan/tests/look/serve.mjs')).serve({ stocks: 300 }); return { url: () => x.base, end: () => x.srv.close() } };
const strategy = async () => { const port = 8700 + process.pid % 200, c = spawn('node', ['--experimental-strip-types', '--no-warnings', '--import', '../../backtest-worker/loader/register.mjs', 'tests/look/serve.ts', String(port)], { cwd: EDGE + 'strategy_monitor', stdio: ['ignore', 'pipe', 'inherit'] });
  process.on('exit', () => c.kill()); await new Promise((ok, no) => { c.stdout.once('data', ok); c.once('exit', no) }); return { url: () => `http://127.0.0.1:${port}/`, end: () => c.kill() } };
/** `dates`: what the bar shows; `acts`: what stands behind the name; `stays`: what is still on the page; `gone`: what the bar took over */
const PAGES = {
  overview: { serve: files('overview'), dates: ['Prices 27 Nov', 'Broker 27 Nov'], acts: ['date', 'terminal'], stays: ['#kpis'], gone: ['h1', '#pills', '#datebtn', '#termbtn'], day: f => f.locator('.kpis').innerText() },
  watchlist: { serve: files('watchlist'), dates: ['Prices 13 Nov', 'Broker 9 Nov'], acts: [], stays: ['.tabs button', '[data-act=open-ind]', '[data-act=open-add]', '.wr'], gone: ['h1', '.wlh .pills'] },
  radar: { serve: files('radar', '&data=wide'), dates: ['Prices 20 Nov', 'Broker 9 Nov'], acts: ['date'], stays: ['.kb'], gone: ['h1', '[data-act=date]'], day: f => f.locator('.kb').innerText() },
  corp_actions: { serve: files('corp_actions', '&today=2026-12-20'), dates: ['Events 13 Dec', 'Prices 17 Dec'], notes: ['Status as of today, Sun 20 Dec.'], acts: [], stays: ['#grid'], gone: ['h1', '#meta'] },
  pattern_scan: { serve: pattern, dates: ['Prices 14 Dec'], acts: [], stays: ['.chartc', '#bScr', '#bSet', '[data-sc]'], gone: ['h1', '#pPrice'] },
  strategy_monitor: { serve: strategy, dates: ['Live candle 23:45 WIB', 'Paper'], notes: ['Paper: No real money: orders are simulated until an exchange is connected.'], acts: [], stays: ['#pause', '#set', '#tabs'], gone: ['h1', '#pill', '#pmode'] },
};
let bad = 0; const browser = await loadPlaywright().chromium.launch();
await Promise.all(Object.entries(PAGES).filter(([k]) => !want.length || want.includes(k)).map(async ([k, P]) => {
  const s = await P.serve(), ok = (n, c, v) => { if (!c) bad++; console.log(c ? 'ok  ' : 'FAIL', k, n, c || v === undefined ? '' : JSON.stringify(v)) };
  for (const [w, theme] of [[390, 'light'], [360, 'dark']]) try {
    const url = s.url(theme), origin = new URL(url).origin, ctx = await browser.newContext({ viewport: { width: w, height: 716 }, isMobile: true, hasTouch: true, deviceScaleFactor: SHOTS ? 2 : 1 }), page = await ctx.newPage(), errs = []; page.setDefaultTimeout(9000);
    page.on('pageerror', e => errs.push(e.message)); await page.addInitScript(t => { try { localStorage.setItem('edge-auth-monitor-theme', t) } catch { /* off */ } }, theme);
    await page.route(origin + '/host', r => r.fulfill({ contentType: 'text/html', body: `<!doctype html><html data-phone-bar><meta name="viewport" content="width=device-width"><style>body{margin:0}iframe{position:fixed;inset:52px 0 0;width:100%;height:calc(100% - 52px);border:0}</style><script>addEventListener('message',e=>{if(e.data?.type==='edge-head')window.head=e.data.head})</script><iframe src="${url}"></iframe>` }));
    await page.goto(origin + '/host'); await page.waitForFunction(n => window.head?.dates.length === n, P.dates.length, { timeout: 15000 }); await page.waitForTimeout(700); const f = page.frames()[1], head = () => page.evaluate(() => window.head);
    const h = await head(); ok(`${w} its dates, as on the page`, JSON.stringify(h.dates.map(d => d.short)) === JSON.stringify(P.dates) && h.about.length > 30, h);
    ok(`${w} what says something of the data is read behind the name`, JSON.stringify(h.notes) === JSON.stringify(P.notes ?? []), h.notes); ok(`${w} its buttons`, h.acts.map(a => a.id).join() === P.acts.join(), h.acts);
    ok(`${w} the bar's part is not drawn, the rest stands`, await f.evaluate(([g, t]) => g.every(q => [...document.querySelectorAll(q)].every(e => !e.getClientRects().length)) && t.every(q => [...document.querySelectorAll(q)].some(e => e.getClientRects().length)), [P.gone, P.stays]));
    const m = await f.evaluate(q => { const v = document.querySelector('.page,.pg'), r = [...v.querySelectorAll(q)].find(e => e.getClientRects().length).getBoundingClientRect(); return { x: r.left, over: document.documentElement.scrollWidth - innerWidth, top: Math.min(...[...v.children].filter(e => e.getClientRects().length && e.offsetHeight > 4).map(e => e.getBoundingClientRect().top)) } }, P.stays[0]);
    ok(`${w} it starts at its top, 16 px from the side, nothing past the other`, m.top <= 16 && Math.abs(m.x - 16) <= 1 && m.over <= 0, m); if (SHOTS) await page.screenshot({ path: `${SHOTS}/${k}_${w}_head.png` });
    const date = h.acts.find(a => a.id === 'date');
    if (date) { const other = date.options.find(o => !o.on), was = await P.day(f); await page.evaluate(id => document.querySelector('iframe').contentWindow.postMessage({ source: 'edge', type: 'head-act', id: 'date', value: id }, location.origin), other.id);
      await page.waitForFunction(id => window.head.acts.find(a => a.id === 'date').options.find(o => o.on)?.id === id, other.id); await page.waitForTimeout(300); ok(`${w} another day is chosen from the bar`, await P.day(f) !== was) }
    if (k === 'strategy_monitor') { ok(`${w} the marks under the table are told whole`, await f.evaluate(() => { const b = document.querySelector('.ft.hl').getBoundingClientRect(); return [...document.querySelectorAll('.ft.hl span')].filter(e => e.getClientRects().length).every(e => e.getBoundingClientRect().right <= b.right) })); await f.locator('[data-t=ai]').tap(); await page.waitForFunction(() => /prices/.test(window.head.dates[0].short)); const a = await head(); ok(`${w} the AI Trader tab says its own`, /^Live prices/.test(a.dates[0].short) && await f.locator('#aiPill').isHidden(), a.dates) }
    if (k === 'radar') { await f.evaluate(() => { location.hash = '#/filter/S1' }); await f.locator('.ct-head').waitFor(); await page.waitForTimeout(300); ok(`${w} a filter's page keeps its name and Follow, its dates are the bar's`, await f.locator('.head h1').isVisible() && await f.locator('[data-act=follow]').isVisible() && !await f.locator('.head .pill').first().isVisible() && (await head()).dates.length === 2); if (SHOTS) await page.screenshot({ path: `${SHOTS}/${k}_${w}_filter.png` }) }
    await page.evaluate(() => document.documentElement.removeAttribute('data-phone-bar')); await page.waitForTimeout(300); ok(`${w} without EDGE's bar its own head stands`, await f.locator('h1').first().isVisible());
    ok(`${w} no page error`, errs.length === 0, errs); await ctx.close();
  } catch (e) { ok(`${w} ran to its end`, false, String(e).slice(0, 300)) }
  s.end();
}));
await browser.close(); console.log(bad ? `FAILED ${bad}` : 'ALL OK'); process.exit(bad ? 1 : 0);
