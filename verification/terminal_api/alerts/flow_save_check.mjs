/* ERRORS M1026, UD545: every indicator of the Terminal, one chart each, its alert made in the real dialog and what the page
   sent read by the alert worker's own check (apps/alert-worker/src/conditions.ts checkConditions). A refusal is an alert the
   page offers and nobody can save. Made-up data only. Build the Terminal first (apps/edge-bff/terminal: npm run build).
     node --experimental-strip-types --no-warnings=ExperimentalWarning --import ./apps/backtest-worker/loader/register.mjs \
       verification/terminal_api/alerts/flow_save_check.mjs OUT [ids|all] [flow|ind|ref]
   flow: the Flow indicators at their defaults; ind: the other indicators; ref: the Flow indicators that have a Reference line,
   with each line in turn, where the alert offered first is the value against that line. Exit 1 on a refusal. */
import { createRequire } from 'node:module';
import { execSync } from 'node:child_process';
import { mkdirSync, writeFileSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { serve } from '../terminal_look/serve.mjs';
import { checkConditions } from '../../../apps/alert-worker/src/conditions.ts';
const playwright = createRequire(join(execSync('npm root -g', { encoding: 'utf8' }).trim(), 'noop.js'))('playwright');
const OUT = process.argv[2], DATA = join(OUT, 'data'); mkdirSync(DATA, { recursive: true });
let seed = 11; const rnd = () => (seed = (seed * 1103515245 + 12345) % 2147483648) / 2147483648;
const px = [], ix = [], bk = [], B = ['AK', 'BK', 'CC', 'DX', 'KZ', 'RX', 'YP', 'ZP'];
for (let t = Date.UTC(2025, 0, 2), c = 4200, k = 6800; t <= Date.UTC(2026, 11, 17); t += 86400000) {
  const d = new Date(t); if (d.getUTCDay() === 0 || d.getUTCDay() === 6) continue;
  const day = d.toISOString().slice(0, 10), o = c; c = Math.max(500, Math.round(o * (1 + (rnd() - 0.5) * 0.04) / 10) * 10);
  px.push([day, o, Math.max(o, c) + 10, Math.min(o, c) - 10, c, Math.round(5e7 + rnd() * 2e8)]);
  const ko = k; k = Math.round(ko * (1 + (rnd() - 0.5) * 0.02)); ix.push([day, ko, Math.max(ko, k) + 5, Math.min(ko, k) - 5, k, null]);
}
for (const r of px) for (const b of B) for (const inv of ['Foreign', 'Domestic']) {
  if (rnd() < 0.6) continue; const bl = Math.round(1000 + rnd() * 9e4), sl = Math.round(1000 + rnd() * 9e4);
  bk.push([r[0], b, inv, 'Regular', bl * 100 * r[4], sl * 100 * r[4], bl, sl, false, 50, 50]);
}
writeFileSync(join(DATA, 'px_BBRI.json'), JSON.stringify({ rows: px })); writeFileSync(join(DATA, 'px_IHSG.json'), JSON.stringify({ rows: ix }));
writeFileSync(join(DATA, 'bk_BBRI.json'), JSON.stringify({ rows: bk }));
writeFileSync(join(DATA, 'brokers.json'), JSON.stringify(B.map((b, i) => [b, `${b} Sekuritas`, i % 2 ? 'Retail-heavy' : 'Institutional-heavy'])));
const s = await serve(DATA, 'BBRI'), browser = await playwright.chromium.launch();
const reg = JSON.parse(readFileSync('apps/edge-bff/terminal/src/data/flowRegistry.json', 'utf8')).indicators;
const MODE = process.argv[4] || 'flow';
const all = MODE === 'ind' ? JSON.parse(readFileSync('apps/edge-bff/terminal/src/data/indRegistry.json', 'utf8')) : reg; const ids = (process.argv[3] && process.argv[3] !== 'all' ? process.argv[3].split(',') : all.filter(r => MODE !== 'ref' || r.params.some(q => q.key === 'ref')).map(r => MODE === 'ind' ? r.key : r.id)), out = {};
const jobs = MODE === 'ref' ? ids.flatMap(id => ['avg', 'pctl', 'sd'].map(ref => [id, { ref }])) : ids.map(id => [id, {}]);
async function one(def, params) {
  const id = params.ref ? `${def} ${params.ref}` : def;
  const page = await browser.newPage({ viewport: { width: 1200, height: 800 } }); let body = null; const errs = [];
  page.on('pageerror', e => errs.push(String(e)));
  await page.addInitScript(([id, params]) => { localStorage.setItem('ml.broker.collapsed', '1'); localStorage.setItem('ml.ind.v1', JSON.stringify([{ def: id, params }])) }, [def, params]);
  await page.route('**/api/v1/alerts**', r => { const u = new URL(r.request().url()), m = r.request().method();
    if (u.pathname === '/api/v1/alerts' && m === 'POST') { body = JSON.parse(r.request().postData()); return r.fulfill({ status: 201, json: { ...body, alert_id: 'a_1', revision: 1, status: 'active' } }) }
    if (u.pathname === '/api/v1/alerts') return r.fulfill({ json: { alerts: [], held: 0, unread: 0, limits: { alerts: 25, conditions: 5 } } });
    if (u.pathname === '/api/v1/alerts/settings') return r.fulfill({ json: { settings: {} } });
    return r.fulfill({ json: { events: [], unread: 0 } }) });
  await page.route('**/api/v1/live/quotes**', r => r.fulfill({ json: { live: true, worker: null, quotes: [] } }));
  try {
    await page.goto(s.origin + '/terminal-app/'); await page.waitForFunction(() => !document.querySelector('.ml-boot'), null, { timeout: 30000 }); await page.waitForTimeout(1200);
    const more = page.locator('.ind-more').first(); if (!await more.count()) { out[id] = { note: 'no legend row' }; await page.close(); return }
    await more.evaluate(b => b.click()); await page.waitForTimeout(200);
    const item = page.locator('.ind-menu:not([hidden]) .dr-mi', { hasText: 'alert' }).first();
    if (!await item.count()) { out[id] = { note: 'no alert item' }; await page.close(); return }
    await item.click(); await page.waitForTimeout(300);
    const nums = page.locator('.al-dlg .al-stack input:is(.al-num,[type=number])'); for (let i = 0; i < await nums.count(); i++) await nums.nth(i).fill('1');
    await page.click('.al-dlg [data-act="ok"]'); await page.waitForTimeout(400);
    out[id] = body ? { conditions: body.conditions, name: body.name } : { note: 'nothing sent: ' + await page.locator('.al-err').first().textContent() };
  } catch (e) { out[id] = { note: String(e.message).split('\n')[0] } }
  await page.close();
}
const q = [...jobs]; await Promise.all(Array.from({ length: 6 }, async () => { while (q.length) await one(...q.shift()) }));
writeFileSync(join(OUT, `bodies_${MODE}.json`), JSON.stringify(out)); await browser.close(); s.close();
let sent = 0, refused = 0;
for (const [k, v] of Object.entries(out)) {
  if (v.note) { console.log(k, v.note); if (!/^no (legend row|alert item)/.test(v.note)) refused++; continue }
  sent++;
  try { checkConditions(v.conditions) } catch (e) { refused++; console.log(`REFUSED ${k}: ${e.message}`) }
  if (MODE === 'ref') { const o = v.conditions[0].test?.signal?.lhs?.output; if (!/_above$/.test(String(o))) { refused++; console.log(`${k}: opens on ${o}, not on the value above its line`) } }
}
console.log(`${sent} alerts sent by the page, ${refused} not taken`);
process.exit(refused ? 1 : 0);
