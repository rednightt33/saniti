/* A finger on the axes of a lightweight-charts chart outside the Terminal (axis_finger.mjs, ERRORS M1888): Broker P&L's stock window and the chart of its card, on the page's made-up data.
     cd apps/edge-bff/broker_pnl && npm run build:fixture, then: node verification/charts/axis_check.mjs */
import { createServer } from 'node:http';
import { existsSync, readFileSync, statSync } from 'node:fs';
import { extname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { loadPlaywright } from '../../docs/known-slop/probe/slop_probe.mjs';
import { axisFinger } from './axis_finger.mjs';
const EDGE = fileURLToPath(new URL('../../apps/edge-bff/', import.meta.url)), DIST = join(EDGE, 'broker_pnl/dist-fixture'), T = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.woff2': 'font/woff2', '.svg': 'image/svg+xml' };
const s = createServer((q, r) => { const p = new URL(q.url, 'http://x').pathname; let f = p.startsWith('/fonts/') ? join(EDGE, 'static', p) : join(DIST, p.replace('/broker_pnl-app/', '')); if (!existsSync(f) || statSync(f).isDirectory()) f = join(DIST, 'index.html'); r.writeHead(200, { 'content-type': T[extname(f)] || 'application/octet-stream' }); r.end(readFileSync(f)) }).listen(0);
const b = await loadPlaywright().chromium.launch(), p = await (await b.newContext({ viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true })).newPage(); let bad = 0; const say = (n, w) => { if (w.length) bad++; console.log(w.length ? 'FAIL' : 'ok  ', n, w.join('; ')) };
p.setDefaultTimeout(9000); p.on('pageerror', e => say('no script error', [e.message])); await p.goto(`http://localhost:${s.address().port}/broker_pnl-app/`); await p.waitForTimeout(2500);
const mark = () => p.evaluate(() => { const e = [...document.querySelectorAll('.lw-c')].filter(x => x.__smoothNav && x.offsetHeight > 120).at(-1); document.querySelectorAll('[data-af]').forEach(x => delete x.dataset.af); if (!e) return null; e.dataset.af = '1'; e.scrollIntoView({ block: 'center' }); return e.closest('.fw') ? 'the stock window' : 'the card' });
const tried = []; for (const open of [null, '#trap .fwx']) { if (open) { await p.evaluate(q => document.querySelector(q)?.click(), open); await p.waitForTimeout(1500) } const n = await mark(); await p.waitForTimeout(400); if (!n || tried.includes(n)) continue; tried.push(n); say(`Broker P&L, ${n}: a finger stretches the axes`, await axisFinger(p, p.mainFrame(), '[data-af]', { free: false })) }
if (!tried.length) say('a chart was found', ['none']); await b.close(); s.close(); console.log(bad ? `FAILED: ${bad}` : 'ALL OK'); process.exit(bad ? 1 : 0);
