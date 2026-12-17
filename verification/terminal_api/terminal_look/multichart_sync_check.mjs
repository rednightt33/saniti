/* EXEC-REFINE-17DEC RF19 (the user 2026-12-17: "terminal blm sync across symbol, cek lagi fungsi sync across chart"; the
   screenshot: Symbol on, chart 1 BBRI D, chart 2 ANTM 15M): Sync across charts held as a state, on every path EXEC.md RF19
   lists, on serve.mjs's stand-in (no beta, no login; the data's two tickers BBRI and IHSG). Checked in the browser:
     1. Symbol on, a ticker chosen on chart 1 (its search; the page reloads): chart 2 takes it; and a reload on a ticker
        stored by any other path (Watchlist panel, Alerts panel, a workspace tab's address) does the same;
     2. a page opened with Symbol and Interval on while the charts were apart: every chart on chart 1's ticker and timeframe;
        Date range on: chart 2 opens on chart 1's time;
     3. a saved layout with Symbol on whose chart 2 was saved on another ticker opens with chart 2 on chart 1's;
     4. a new chart (2 charts to 3) remembered on another ticker starts on the lead's ticker and timeframe;
     5. two workspace tabs (frames with the shell's data-tab) keep their own arrangement;
     6. a ticker chosen in chart 2 while it is maximised reaches chart 1 (the page reloads on it); a chart hidden behind the
        maximised one is held too; Date range: a chart shown again takes the time; a timeframe a chart does not take in
        five tries is told in a toast that stays until closed.
   Usage (build the Terminal first: cd apps/edge-bff/terminal && npm run build):
     node verification/terminal_api/terminal_look/multichart_sync_check.mjs OUT DATA
   DATA as multichart_check.mjs (px_/ix_ files of BBRI and IHSG). Exit 1 on a failed item. */
import { createRequire } from 'node:module';
import { execSync } from 'node:child_process';
import { existsSync, mkdirSync, mkdtempSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
const playwright = (() => {
  const from = [process.env.PLAYWRIGHT_MODULE_DIR, import.meta.url].filter(Boolean);
  try { from.push(join(execSync('npm root -g', { encoding:'utf8' }).trim(), 'noop.js')) } catch { /* no npm */ }
  for (const f of from) { try { return createRequire(f.startsWith('file:') || f.endsWith('.js') ? f : join(f, 'noop.js'))('playwright') } catch { /* next */ } }
  throw new Error('multichart_sync_check: playwright not found');
})();
const HERE = dirname(fileURLToPath(import.meta.url)), STATIC = join(HERE, '../../../apps/edge-bff/static');
const OUT = process.argv[2] || mkdtempSync(join(tmpdir(), 'mcs-')), DATA = process.argv[3] || join(OUT, 'look');
mkdirSync(OUT, { recursive:true });
if (!existsSync(join(STATIC, 'terminal-app', 'index.html'))) throw new Error('multichart_sync_check: no build (npm run build in apps/edge-bff/terminal)');
for (const f of ['px_BBRI.json', 'px_IHSG.json', 'ix_BBRI_1h.json', 'ix_IHSG_1h.json'])
  if (!existsSync(join(DATA, f))) throw new Error(`multichart_sync_check: ${f} is not in ${DATA}`);
const { serve } = await import('./serve.mjs');
const { origin, close, layouts:LAYOUTS } = await serve(DATA, 'BBRI');
const b = await playwright.chromium.launch(), errs = [], R = {}, bad = [];
const check = (name, ok, got) => { R[name] = got; console.log(`${ok ? 'ok  ' : 'FAIL'} ${name}`); if (!ok) bad.push(`${name}: ${JSON.stringify(got)}`) };
const OFF = { symbol:false, interval:false, crosshair:false, time:false, range:false };
const grid = (o = {}) => JSON.stringify({ a:'2h', active:0, max:false, cells:{ 1:{ s:'BBRI' } }, sizes:{}, ...o, sync:{ ...OFF, ...(o.sync || {}) } });

async function open(stored = {}, url = '/terminal-app/') {
  const ctx = await b.newContext({ viewport:{ width:1440, height:900 } });
  await ctx.addInitScript(stored => { if (window.parent !== window || sessionStorage.getItem('s')) return; sessionStorage.setItem('s', '1');
    localStorage.setItem('ml.symbol', 'BBRI'); localStorage.setItem('ml.tf', 'D'); localStorage.setItem('ml.stats.collapsed', '1'); localStorage.setItem('ml.broker.collapsed', '1');
    for (const [k, v] of Object.entries(stored)) localStorage.setItem(k, v) }, stored);
  const p = await ctx.newPage(); p.on('pageerror', e => errs.push('page ' + e.message));
  await p.goto(origin + url); await settled(p); return { ctx, p };
}
/* every chart of the grid built and on what the grid holds (a few ticks of the coordinator, 250 ms each) */
async function settled(p, ms = 3500) {
  await p.waitForFunction(() => window.__mcChart?.ctx?.chart && document.querySelector('#mcGridBtn'), null, { timeout:60000 });
  await p.waitForFunction(() => [...document.querySelectorAll('.mc-frame')].filter(f => f.style.display !== 'none').every(f => f.contentWindow?.__mcChart?.ctx?.chart), null, { timeout:60000 });
  await p.waitForTimeout(ms);
}
/* the first and last candle in view of chart 1 and chart 2, as seconds: the candle at each edge of the visible logical range
   (getVisibleRange reads the time scale, whose points include other series of chart 1, so it is not compared) */
const view = p => p.evaluate(() => { const n = t => typeof t === 'number' ? t : Date.parse(typeof t === 'string' ? t : `${t.year}-${String(t.month).padStart(2, '0')}-${String(t.day).padStart(2, '0')}`) / 1000;
  const one = c => { const d = c.candle.data(), r = c.chart.timeScale().getVisibleLogicalRange(), at = x => n(d[Math.max(0, Math.min(d.length - 1, Math.round(x)))].time); return [at(r.from), at(r.to)] };
  return { main:one(window.__mcChart.ctx), chart2:one(document.querySelector('.mc-frame').contentWindow.__mcChart.ctx) } });
const S = p => p.evaluate(() => { const one = w => { try { const c = w?.__mcChart?.ctx; return c ? `${c.SYMBOL} ${c.M.tf || 'D'}` : null } catch { return null } };
  return { main:one(window), frames:[...document.querySelectorAll('.mc-frame')].map(f => (f.style.display === 'none' ? 'hidden ' : '') + one(f.contentWindow)) } });
/* the pointer goes to the toolbar first, as a hand does: a chart frame under the pointer gives it back over its empty area */
const toBar = async p => { const r = await p.locator('#mcGridBtn').boundingBox(); await p.mouse.move(r.x - 30, r.y + r.height / 2); await p.mouse.move(r.x - 20, r.y + r.height / 2) };
const bar = async (p, sel) => { await toBar(p); await p.click(sel) };
/* the page reloads on a new ticker of chart 1: wait for the new page's chart 1 on it, then for its grid */
async function reloadedOn(p, t) { await p.waitForFunction(t => window.__mcChart?.ctx?.SYMBOL === t, t, { timeout:60000 }); await settled(p) }

/* ---- 1. a ticker chosen on chart 1 (its search, the page reloads), then one stored by another path ---- */
{ const { ctx, p } = await open({ 'ml.grid':grid({ sync:{ symbol:true } }) });
  const before = await S(p);
  await bar(p, '#symSearch'); await p.waitForSelector('.gp-dialog input'); await p.keyboard.type('IHSG'); await p.waitForTimeout(200); await p.keyboard.press('Enter');
  await reloadedOn(p, 'IHSG'); const after = await S(p);
  check('path 1: Symbol on, IHSG chosen on chart 1 (search, reload): chart 2 shows IHSG', before.frames[0]?.startsWith('BBRI') && after.main?.startsWith('IHSG') && after.frames[0]?.startsWith('IHSG'), { before, after });
  /* the Watchlist and Alerts panels and a workspace tab write ml.symbol (or the address) and reload the same way */
  await p.evaluate(() => { localStorage.setItem('ml.symbol', 'BBRI'); location.reload() }); await reloadedOn(p, 'BBRI');
  const other = await S(p);
  check('path 1: a reload on a ticker stored by another path (Watchlist, Alerts, a layout, a tab): chart 2 follows', other.main?.startsWith('BBRI') && other.frames[0]?.startsWith('BBRI'), other);
  await ctx.close() }

/* ---- 2. a page opened with the switches on while the charts were apart; Date range ---- */
{ const { ctx, p } = await open({ 'ml.grid':grid({ sync:{ symbol:true, interval:true, range:true }, cells:{ 1:{ s:'IHSG' } } }), 'mc.1.ml.tf':'1h' });
  const s = await S(p);
  const span = await view(p);
  check('path 2: opened with Symbol and Interval on and the charts apart (chart 2 IHSG 1H): every chart on BBRI D', s.main === 'BBRI D' && s.frames.every(f => f === 'BBRI D'), s);
  check('path 2: Date range on: chart 2 opens on chart 1\'s time (its first and last candle in view within a day of chart 1\'s)', Math.abs(span.chart2[1] - span.main[1]) <= 86400 && Math.abs(span.chart2[0] - span.main[0]) <= 86400, span);
  await ctx.close() }

/* ---- 3. a saved layout with Symbol on whose chart 2 was saved on another ticker ---- */
{ const { ctx, p } = await open({ 'ml.grid':grid({ sync:{ symbol:true } }) });
  await bar(p, '#layoutBtn'); await p.waitForTimeout(350); await p.click('.lay-menu [data-act="save"]');
  await p.fill('.lay-dlg .lay-in', 'Synced'); await p.keyboard.press('Enter'); await p.waitForTimeout(1200);
  const row = [...LAYOUTS.rows.values()].find(r => r.name === 'Synced');
  row.grid.cells[1].s = 'IHSG';                                             // as another device saved it
  await bar(p, '#layoutBtn'); await p.waitForTimeout(350); await p.click('.lay-menu [data-act="new"]'); await p.fill('.lay-dlg .lay-in', 'Other'); await p.keyboard.press('Enter');
  await p.waitForFunction(() => window.marketLabLayouts?.active()?.name === 'Other', null, { timeout:60000 }); await p.waitForTimeout(2500);
  await bar(p, '#layoutBtn'); await p.waitForTimeout(350); await p.click(`.lay-menu [data-open="${row.layout_id}"]`);
  await p.waitForFunction(() => window.marketLabLayouts?.active()?.name === 'Synced', null, { timeout:60000 }); await settled(p);
  const s = await S(p);
  check('path 3: a layout with Symbol on and chart 2 saved on IHSG opens with chart 2 on chart 1\'s BBRI', s.main?.startsWith('BBRI') && s.frames.filter(f => !f.startsWith('hidden')).every(f => f.startsWith('BBRI')) && s.frames.length >= 1, s);
  await ctx.close() }

/* ---- 4. a new chart remembered on another ticker ---- */
{ const { ctx, p } = await open({ 'ml.grid':grid({ sync:{ symbol:true, interval:true }, cells:{ 1:{ s:'BBRI' }, 2:{ s:'IHSG' } } }), 'mc.2.ml.tf':'1h' });
  await bar(p, '#mcGridBtn'); await p.waitForTimeout(150); await p.click('.mc-lay[data-a="3h"]'); await p.keyboard.press('Escape'); await settled(p);
  const s = await S(p);
  check('path 4: 2 charts to 3, chart 3 remembered on IHSG 1H: it starts on BBRI D', s.frames.length === 2 && s.frames.every(f => f === 'BBRI D'), s);
  await ctx.close() }

/* ---- 5. two workspace tabs keep their own grid ---- */
{ const ctx = await b.newContext({ viewport:{ width:1440, height:900 } });
  await ctx.route(origin + '/ws.html', r => r.fulfill({ contentType:'text/html', body:'<!doctype html><body style="margin:0">'
    + '<iframe data-tab="t1" src="/terminal-app/?in=edge&s=BBRI" style="position:absolute;left:0;top:0;width:1400px;height:860px;border:0"></iframe>'
    + '<iframe data-tab="t2" src="/terminal-app/?in=edge&s=IHSG" style="position:absolute;left:0;top:0;width:1400px;height:860px;border:0;visibility:hidden"></iframe></body>' }));
  await ctx.addInitScript(() => { if (window.top !== window.parent || sessionStorage.getItem('s')) return; sessionStorage.setItem('s', '1'); localStorage.setItem('ml.stats.collapsed', '1'); localStorage.setItem('ml.broker.collapsed', '1') });
  const p = await ctx.newPage(); p.on('pageerror', e => errs.push('ws ' + e.message)); await p.goto(origin + '/ws.html');
  const tabs = () => p.frames().filter(f => f.parentFrame() === p.mainFrame());
  for (const f of tabs()) await f.waitForFunction(() => window.__mcChart?.ctx?.chart && document.querySelector('#mcGridBtn'), null, { timeout:60000 });
  const pick = (f, id) => f.evaluate(id => { document.querySelector('#mcGridBtn').click(); document.querySelector(`.mc-lay[data-a="${id}"]`).click(); document.dispatchEvent(new KeyboardEvent('keydown', { key:'Escape' })) }, id);
  await pick(tabs()[0], '2h'); await p.waitForTimeout(400); await pick(tabs()[1], '3h'); await p.waitForTimeout(400);
  for (const f of tabs()) await f.evaluate(() => location.reload());
  await p.waitForTimeout(1500);
  for (const f of tabs()) await f.waitForFunction(() => window.__mcChart?.ctx?.chart && document.querySelector('#mcGridBtn'), null, { timeout:60000 });
  await p.waitForTimeout(1500);
  const n = await Promise.all(tabs().map(f => f.evaluate(() => [...document.querySelectorAll('.mc-frame')].filter(x => x.style.display !== 'none').length)));
  const stored = await p.evaluate(() => Object.keys(JSON.parse(localStorage.getItem('ml.grid')).tabs || {}).sort());
  check('path 5: two workspace tabs keep their own arrangement (2 charts and 3 charts) after both reload', n[0] === 1 && n[1] === 2 && stored.join() === 't1,t2', { n, stored });
  await ctx.close() }

/* ---- 6. maximised: a ticker chosen in chart 2; Date range on a chart shown again; a timeframe not taken is told ---- */
{ const { ctx, p } = await open({ 'ml.grid':grid({ sync:{ symbol:true }, active:1, max:true }) });
  const f = p.frames().find(x => /cell=1/.test(x.url()));
  /* the toolbar acts on the selected chart (chart 2): its search opens in chart 2's frame */
  await bar(p, '#symSearch'); await f.waitForSelector('.gp-dialog input'); await f.type('.gp-dialog input', 'IHSG'); await f.waitForTimeout(200); await f.press('.gp-dialog input', 'Enter');
  await reloadedOn(p, 'IHSG'); const s = await S(p);
  check('path 6: chart 2 maximised, IHSG chosen in it: chart 1 (hidden) takes IHSG (the page reloads on it), chart 2 stays on IHSG', s.main?.startsWith('IHSG') && s.frames[0]?.includes('IHSG'), s);
  await ctx.close() }
{ const { ctx, p } = await open({ 'ml.grid':grid({ sync:{ range:true } }), 'mc.1.ml.tf':'D' });        // both on D: one span of days to compare
  const v0 = await view(p);
  await p.keyboard.press('Alt+Enter'); await p.waitForTimeout(600);
  const m = await p.evaluate(() => { const r = document.querySelector('#chart').getBoundingClientRect(); return { x:r.left + r.width * .5, y:r.top + r.height * .4 } });
  await p.mouse.move(m.x, m.y); await p.mouse.wheel(0, -600); await p.waitForTimeout(600);
  await p.keyboard.press('Alt+Enter'); await p.waitForTimeout(2500);
  const v = await view(p);
  check('path 6: Date range on, chart 1 zoomed while maximised: chart 2 shown again takes its time (first and last candle within a day; it had moved)',
    v.chart2.join() !== v0.chart2.join() && Math.abs(v.chart2[0] - v.main[0]) <= 86400 && Math.abs(v.chart2[1] - v.main[1]) <= 86400, { v, v0 });
  await ctx.close() }
{ const { ctx, p } = await open({ 'ml.grid':grid({}) });
  /* chart 2 cannot take W (its button does nothing): Interval turned on with chart 1 on W */
  await p.evaluate(() => { const d = document.querySelector('.mc-frame').contentDocument; d.querySelector('#timeframeGroup button[data-timeframe="W"]').click = () => {} });
  await bar(p, '#timeframeGroup button[data-timeframe="W"]'); await p.waitForFunction(() => window.__mcChart?.ctx?.M?.tf === 'W', null, { timeout:60000 }); await p.waitForTimeout(800);
  await bar(p, '#mcGridBtn'); await p.waitForTimeout(150); await p.check('[data-sync="interval"]'); await p.keyboard.press('Escape');
  await p.waitForTimeout(10500);
  const t = await p.evaluate(() => { const n = document.querySelector('.mc-note'); return { shown:!!n && n.classList.contains('show'), text:n?.textContent || '', inside:n ? (() => { const r = n.getBoundingClientRect(); return r.left >= 0 && r.right <= innerWidth && r.bottom <= innerHeight })() : false } });
  await p.waitForTimeout(3000);
  const kept = await p.evaluate(() => document.querySelector('.mc-note')?.classList.contains('show'));
  await p.click('.mc-note .lay-tx'); await p.waitForTimeout(200);
  const closed = await p.evaluate(() => !document.querySelector('.mc-note').classList.contains('show'));
  check('path 6: a timeframe chart 2 does not take in five tries is told ("Chart 2 could not switch to W"), stays, and closes with its ×',
    t.shown && /^Chart 2 could not switch to W for Sync across charts\./.test(t.text) && t.inside && kept && closed, { t, kept, closed });
  await p.screenshot({ path:join(OUT, 'sync_note.png'), clip:{ x:300, y:760, width:840, height:140 } }).catch(() => {});
  await ctx.close() }

await b.close(); close();
if (errs.length) bad.push(`page errors: ${JSON.stringify(errs.slice(0, 8))}`);
console.log(bad.length ? `FAIL\n${bad.join('\n')}` : `PASS (${Object.keys(R).length} items)`);
process.exit(bad.length ? 1 : 0);
