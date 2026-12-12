/* Crosshair after a throw (EXEC-CROSSHAIR-FLING, ERRORS M604; the user 2026-12-06: "saya lempar/ geser mouse ke kanan
   dengan cepat ... crosshair-nya kayak stuck"). Zooms in on a chart, presses, throws it right and lets go; the chart
   glides on while the pointer stays still. Reads, from the charts' canvases, the column where the dashed crosshair line
   (#a1a1a1) is drawn, eight times during the glide. Fails (exit 1) when the thrown chart's line is more than TOL px from
   the pointer once the first frame has passed (before the fix it rode along with the candles: 603, 382, 256, 184 for a
   pointer at 877), or when the chart did not glide (the check would prove nothing).
   Usage (build the Terminal first: cd apps/edge-bff/terminal && npm run build):
     node verification/terminal_api/terminal_look/fling_check.mjs [DATA]
   DATA  BBRI's exported rows (px_BBRI.json, bk_BBRI.json; look_check.mjs): the argument, else $LOOK_DATA.
   Playwright is taken from beside this file, else from the global npm folder ($PLAYWRIGHT_MODULE_DIR to name another). */
import { createRequire } from 'node:module';
import { execSync } from 'node:child_process';
import { join } from 'node:path';
import { serve } from './serve.mjs';
const playwright = (() => {
  const from = [process.env.PLAYWRIGHT_MODULE_DIR, import.meta.url].filter(Boolean);
  try { from.push(join(execSync('npm root -g', { encoding:'utf8' }).trim(), 'noop.js')) } catch { /* no npm */ }
  for (const f of from) { try { return createRequire(f.startsWith('file:') || f.endsWith('.js') ? f : join(f, 'noop.js'))('playwright') } catch { /* next */ } }
  throw new Error('fling_check: playwright not found (npm i -g playwright, or set PLAYWRIGHT_MODULE_DIR)');
})();
const DATA = process.argv[2] || process.env.LOOK_DATA;
if (!DATA) { console.error('fling_check: give the folder of px_BBRI.json and bk_BBRI.json (argument or $LOOK_DATA)'); process.exit(2) }
const TOL = 12;   // the line snaps to the nearest candle's middle: at most half a candle's width after the zoom
const { origin, close } = await serve(DATA, 'BBRI');
const b = await playwright.chromium.launch(); const errs = [], bad = [], report = {};

/* the page x of the column where the crosshair colour runs down a chart's canvases, or null */
const lineX = (p, sel) => p.evaluate((sel) => {
  let best = null, n = 0;
  for (const cv of document.querySelectorAll(sel + ' canvas')) {
    const r = cv.getBoundingClientRect(); if (!r.width || !r.height) continue;
    let d; try { d = cv.getContext('2d').getImageData(0, 0, cv.width, cv.height).data } catch { continue }
    const k = cv.width / r.width, cols = new Map();
    for (let y = 0; y < cv.height; y += 2) for (let x = 0; x < cv.width; x++) {
      const o = (y * cv.width + x) * 4;
      if (d[o + 3] > 200 && Math.abs(d[o] - 161) < 5 && Math.abs(d[o + 1] - 161) < 5 && Math.abs(d[o + 2] - 161) < 5) cols.set(x, (cols.get(x) || 0) + 1);
    }
    for (const [x, c] of cols) if (c > n && c > cv.height / 2 * 0.25) { n = c; best = Math.round(r.left + x / k) }
  }
  return best;
}, sel);
const tip = p => p.locator('#flowTip b').first().textContent().catch(() => '');

for (const [name, sel, other] of [['price', '#chart', '#flowChart']]) {
  const p = await (await b.newContext({ viewport:{ width:1440, height:1000 }, deviceScaleFactor:1 })).newPage();
  p.on('pageerror', e => errs.push(`${name}: ${e.message}`));
  await p.goto(origin + '/terminal-app/');
  await p.waitForFunction(() => !document.querySelector('.ml-boot'), null, { timeout:60000 }); await p.waitForTimeout(4000);
  const box = await p.locator(sel).boundingBox();
  const y = box.y + box.height * 0.45, x0 = box.x + box.width * 0.35, xm = Math.round(x0 + 360);
  await p.mouse.move(x0 - 40, y); await p.mouse.move(x0, y);
  for (let k = 0; k < 6; k++) { await p.mouse.wheel(0, -300); await p.waitForTimeout(60) }   // room to glide into
  await p.waitForTimeout(600);
  /* the line snaps to the nearest candle's middle, so it may stand up to half a candle from the pointer: the tolerance is
     half the bar spacing after the zoom (the smooth navigation's wheel step, app/smoothNav.ts, zooms further than the
     library's did), and never under TOL */
  const half = await p.evaluate(sel => { try { return document.querySelector(sel).__smoothNav.chart.timeScale().options().barSpacing / 2 } catch { return 0 } }, sel);
  const tol = Math.max(TOL, Math.ceil(half) + 1);
  await p.mouse.down();
  for (let k = 1; k <= 4; k++) { await p.mouse.move(x0 + k * 90, y); await p.waitForTimeout(8) }
  const atRelease = await tip(p);
  await p.mouse.up();
  const samples = [];
  for (let s = 0; s < 8; s++) { await p.waitForTimeout(120); samples.push({ ms:(s + 1) * 120, lead:await lineX(p, sel), follow:await lineX(p, other), tip:await tip(p) }) }
  report[name] = { pointer:xm, tol, atRelease, samples };
  if (samples.at(-1).tip === atRelease) bad.push(`${name}: the chart did not glide after the throw (${atRelease})`);
  samples.slice(1).forEach(s => { if (s.lead === null || Math.abs(s.lead - xm) > tol) bad.push(`${name} at ${s.ms} ms: the crosshair at ${s.lead}, the pointer at ${xm}`) });
  const last = samples.at(-1); if (last.follow === null || Math.abs(last.follow - xm) > tol) bad.push(`${name}: the other chart's crosshair at ${last.follow} once the glide settles, the pointer at ${xm}`);
  await p.close();
}
await b.close(); close();
console.log(JSON.stringify(report));
if (errs.length) bad.push(...errs);
if (bad.length) { console.log('FAIL\n' + bad.join('\n')); process.exit(1) }
console.log('fling_check: PASS');
