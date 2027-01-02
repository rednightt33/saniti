/* CRITERIA.md A8: a drag and a zoom of a chart with Absorption in the build of before and in the one to install, and without it, in turn, so that what else the machine does falls on all of them.
     node timing.mjs <folder of a build> <coin|share> <none,flow,part> [rounds] [how many times slower the processor is]
   Prints one line a run: way, view, median, nine in ten, longest (ms); compare.py reads the lines of several calls. Made-up rows, or real ones from LOOK_DATA (never in Git). */
import { readFileSync, unlinkSync, writeFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
const [build, market = 'coin', views = 'none,flow,part', rounds = '2', rate = '4'] = process.argv.slice(2); process.env.EDGE_STATIC = build; process.argv.length = 2;
const AT = fileURLToPath(new URL('../../terminal_api/terminal_look/', import.meta.url)), own = `${AT}zz_timing_${process.pid}.mjs`, check = readFileSync(`${AT}derivatives_check.mjs`, 'utf8');
writeFileSync(own, check.slice(0, check.indexOf('let failed = 0')) + `
const SHARE = ${JSON.stringify(market)} === 'share', DEF = SHARE ? 'FL903' : 'dv_absorption', P = { flow:{}, part:SHARE ? { show:'Absorbed', marks:true } : { show:'Absorbed', plot:'Histogram' } }, part = (v, p) => Math.round(10 * [...v].sort((a, b) => a - b)[Math.min(v.length - 1, Math.floor(v.length * p))]) / 10;
for (let round = 0; round < ${+rounds}; round++) for (const view of ${JSON.stringify(views.split(','))}) { const { page, context } = await open({ ticker:SHARE ? 'BBCA' : 'CRYPTO:BTC', tf:SHARE ? 'D' : '5m', list:view === 'none' ? [] : [{ def:DEF, params:P[view] }] });
  const [x, y] = await page.evaluate(() => { const r = document.querySelector('#chart').getBoundingClientRect(); return [r.x + r.width * .6, r.y + r.height * .4] }); await (await context.newCDPSession(page)).send('Emulation.setCPUThrottlingRate', { rate:${+rate} });
  const ways = { drag:async () => { await page.mouse.move(x, y); await page.mouse.down(); for (let i = 0; i < 60; i++) { await page.mouse.move(x + i * 6, y + i % 9); await page.waitForTimeout(12) } await page.mouse.up() }, zoom:async () => { await page.mouse.move(x, y); for (let i = 0; i < 12; i++) { await page.mouse.wheel(0, i < 6 ? 240 : -240); await page.waitForTimeout(60) } await page.waitForTimeout(300) } };
  for (const n of ['drag', 'zoom', 'zoom']) { await page.evaluate(() => { window.__f = []; window.__go = true; let t = performance.now(); const f = () => { const n = performance.now(); __f.push(n - t); t = n; if (__go) requestAnimationFrame(f) }; requestAnimationFrame(f) }); await ways[n](); const v = await page.evaluate(() => { window.__go = false; return __f.slice(3) }); console.log('RUN', n, view, part(v, .5), part(v, .9), part(v, 1)); await page.waitForTimeout(400) }
  await context.close() }
await browser.close(); s.close(); process.exit(0);`); process.on('exit', () => { try { unlinkSync(own) } catch { /* gone */ } }); await import(own);
