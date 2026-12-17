/* EXEC-TERMINAL-LAG hover check (ERRORS_AND_SOLUTIONS.md, "Hover inventory: garis dan tanggal tampil, chart ikut"): a pointer
   over the right panel's Broker inventory chart shows its crosshair and its date and moves the main chart's readout; leaving
   hides it; a pointer over the Broker inventory window's lines does the same in the window.
   Usage (build the Terminal first: cd apps/edge-bff/terminal && npm run build):
     node verification/terminal_api/assets_check/inv_hover.mjs OUT DATA
   DATA as the look checks (px_BBRI.json, bk_BBRI.json, brokers.json; terminal_look/serve.mjs). Exit 1 on a failed item.
   Updated 2026-12-17 (FOLLOW-T, after EXEC-FEATURE-ADD-17DEC FA6): the old panel's crosshair line (.inv-xh) and date chip
   (.rp-invdate) and the old window (.pw-chart, its investor select) are gone. The panel's chart is now .inv-plot, its
   crosshair the shared hover layer of apps/edge-bff/shared/chart-zoom.ts (g.axh: its lines while shown, its x chip the
   date); the window is app/invWindow.ts (.iw-*), opened from the panel's pop-out button, its lines in the lower pane. It
   ran on assets_check/mock_server.py, which no longer starts a session (Python 3.12+ refuses its float randint, and its
   answers predate the current terminal-api); it now runs on terminal_look/serve.mjs, the stand-in the look checks keep. */
import { createRequire } from 'node:module';
import { execSync } from 'node:child_process';
import { mkdirSync, mkdtempSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { serve } from '../terminal_look/serve.mjs';
const playwright = (() => {
  const from = [process.env.PLAYWRIGHT_MODULE_DIR, import.meta.url].filter(Boolean);
  try { from.push(join(execSync('npm root -g', { encoding:'utf8' }).trim(), 'noop.js')) } catch { /* no npm */ }
  for (const f of from) { try { return createRequire(f.startsWith('file:') || f.endsWith('.js') ? f : join(f, 'noop.js'))('playwright') } catch { /* next */ } }
  throw new Error('inv_hover: playwright not found (set PLAYWRIGHT_MODULE_DIR)');
})();
const OUT = process.argv[2] || mkdtempSync(join(tmpdir(), 'invhover-')), DATA = process.argv[3] || join(OUT, 'look');
mkdirSync(OUT, { recursive:true });
const { origin, close } = await serve(DATA, 'BBRI');
const b = await playwright.chromium.launch(); const p = await b.newPage({ viewport:{ width:1600, height:960 } });
const errs = []; p.on('pageerror', e => errs.push(e.message));
await p.addInitScript(() => { if (sessionStorage.getItem('init')) return; sessionStorage.setItem('init', '1'); localStorage.setItem('ml.broker.collapsed', '0') });
await p.goto(origin + '/terminal-app/'); await p.waitForFunction(() => !document.querySelector('.ml-boot'), null, { timeout:30000 });
const PANEL = '#invBody .inv-plot svg';
await p.waitForSelector(PANEL + ' path.inv-ln', { timeout:60000 }); await p.waitForTimeout(1500);
/* the hover layer of an svg: whether its lines show, and its chips' words (the x chip is the date) */
const layer = sel => p.$eval(sel, s => { const g = s.querySelector('g.axh'); return { shown:!!g && g.querySelectorAll('line').length > 0, chips:g ? [...g.querySelectorAll('text')].map(t => t.textContent) : [] } });
const tip = () => p.$eval('#flowTip', e => e.innerText.replace(/\s+/g, ' ').slice(0, 40));
await p.$eval(PANEL, e => e.scrollIntoView({ block:'center' })); await p.waitForTimeout(300);
const r = await (await p.$(PANEL)).boundingBox();
const R = { tip0:await tip() };
await p.mouse.move(r.x + r.width * .6, r.y + r.height * .5); await p.waitForTimeout(250);
R.panel = await layer(PANEL); R.chartTip = await tip();
await p.mouse.move(2, 2); await p.waitForTimeout(200);                    // off every chart (over the main chart its crosshair would lead the panel's)
R.afterLeave = await layer(PANEL);
/* the window (FA6): opened from the panel's pop-out button; the pointer over its lines pane */
await p.evaluate(() => document.querySelector('.st[data-sec="inv"] .st-pop')?.click());
const WIN = '.fw[data-win="inv"] .iw-pane[data-p="2"] > svg';
if (await p.waitForSelector(WIN, { timeout:15000 }).then(() => true, () => false)) {
  const q = await (await p.$(WIN)).boundingBox(); await p.mouse.move(q.x + q.width * .5, q.y + q.height * .5); await p.waitForTimeout(250);
  R.window = await layer(WIN);
  R.windowTip = await p.evaluate(() => document.querySelector('.fw[data-win="inv"] .iw-tip:not([hidden]) .iw-tip-h b')?.textContent ?? null);
  R.chartTipFromWindow = await tip();
} else R.window = null;
await p.screenshot({ path:join(OUT, 'invhover.png') });
await b.close(); close();
const bad = [];
if (!R.panel.shown || !R.panel.chips.length) bad.push('the panel shows no crosshair or date under the pointer');
if (R.chartTip === R.tip0) bad.push('the main chart\'s readout did not move with the panel');
if (R.afterLeave.shown) bad.push('the panel keeps its crosshair after the pointer left');
if (!R.window?.shown || !R.windowTip) bad.push('the window shows no crosshair or tooltip date under the pointer');
if (R.chartTipFromWindow === R.chartTip) bad.push('the main chart\'s readout did not move with the window');
if (errs.length) bad.push('page errors: ' + JSON.stringify(errs.slice(0, 4)));
console.log(JSON.stringify(R));
console.log(bad.length ? 'FAIL\n' + bad.join('\n') : 'PASS');
process.exit(bad.length ? 1 : 0);
