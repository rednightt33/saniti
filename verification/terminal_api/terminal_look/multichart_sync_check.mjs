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
     7. UD424 B (the user 2026-12-17, the table of UD421-UD432): the settings of charts 2-4 are each workspace tab's own.
        Two tabs open on what a user had before (chart 2's settings in the shared mc.1.): both start from them (moved over,
        not lost); chart 2 changed in each tab (another timeframe in each) keeps its own after both reload, the shared
        settings unchanged; the Terminal opened alone still reads the shared ones; a layout saved in one tab (its grid, with
        its chart 2's settings) loads in the other tab, which takes them, and the first tab and the shared space keep theirs.
     8. UD439 B and UD440 B (the user 2026-12-18, "B" to both), in the EDGE shell's own tabs (static/edge-workspace.js, the
        build of shared/workspace-tabs.ts, mounted on a stand-in page with the shell's words): tab A's chart 2 set to 1H,
        then another tab set to 3 charts (the state written last); back on A (2 charts, never changed), the menu's Duplicate:
        the copy shows A's 2 charts with chart 2 on 1H (not the shared W, not the other tab's 3), A's arrangement its own;
        the copy changed to D: A keeps 1H; the whole page reloaded (the tabs restored, each tab opened): each keeps its own.
        Then a second EDGE window on the same browser: each window opens a new Terminal tab: their ids differ, and chart 2
        set to 4H in one and 15M in the other keeps its own after both reload.
     9. UD444 C and UD446 B (the user 2026-12-18: "Usul saya: C."; "Usul saya: B, karena itulah arti duplikat yang biasa"),
        in the shell's own tabs as path 8. UD444 C: tab X (the first, set to 2 charts with chart 2 on 1H), then 11 more
        Terminal tabs over two EDGE windows (window 2 closes the tabs it restored, the same tabs as window 1's, and opens
        its own six): all 12 keep their entry in ml.grid, and X reloaded shows its 2 charts and 1H (before, the 8 tabs
        written last were kept: X lost its settings while open); window 2 closes two tabs: the next write lets their
        entries go and keeps every open tab's; window 2 leaves (its list goes): its four tabs are closed tabs, and the
        next write keeps window 1's six and the two of them written last. UD446 B: tabs A (2 charts, chart 2 1H), B
        (chart 2 4H) and C (chart 2 15M) duplicated together; A then set to 3 charts and chart 2 D, B's chart 2 to W; the
        page reloaded: A's copy opens on 2 charts and 1H, B's on 4H, C's (opened at once) on 15M; then A and B duplicated
        while no loaded page takes the copies (their event stopped in this check): B's copy, opened at once, takes A's
        copy as it starts (data-copies), so A changed afterwards does not reach A's copy either.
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

/* ---- 7. UD424 B: two workspace tabs hold different chart 2 settings ---- */
{ const ctx = await b.newContext({ viewport:{ width:1440, height:900 } });
  /* the shell as it shows a tab: its frame visible, the others kept loaded but hidden (shared/workspace-tabs.ts) */
  await ctx.route(origin + '/ws.html', r => r.fulfill({ contentType:'text/html', body:'<!doctype html><body style="margin:0">'
    + '<iframe data-tab="t1" src="/terminal-app/?in=edge&s=BBRI" style="position:absolute;left:0;top:0;width:1400px;height:860px;border:0"></iframe>'
    + '<iframe data-tab="t2" src="/terminal-app/?in=edge&s=IHSG" style="position:absolute;left:0;top:0;width:1400px;height:860px;border:0;visibility:hidden"></iframe></body>' }));
  /* what a user had before: two charts, chart 2 on W as a line chart, in the shared space */
  await ctx.addInitScript(g => { if (window.top !== window || sessionStorage.getItem('s')) return; sessionStorage.setItem('s', '1');
    for (const [k, v] of Object.entries({ 'ml.stats.collapsed':'1', 'ml.broker.collapsed':'1', 'ml.symbol':'BBRI', 'ml.tf':'D', 'ml.grid':g, 'mc.1.ml.tf':'W', 'mc.1.ml.chart.style':'line' })) localStorage.setItem(k, v) }, grid({}));
  const p = await ctx.newPage(); p.on('pageerror', e => errs.push('tabs ' + e.message)); await p.goto(origin + '/ws.html');
  /* each tab's frame by its data-tab (a Playwright frame stays the same across its reloads; its address follows its ticker) */
  const T = {}; for (const f of p.frames().filter(f => f.parentFrame() === p.mainFrame())) T[await (await f.frameElement()).getAttribute('data-tab')] = f;
  const tab = id => T[id];
  const show = id => p.evaluate(id => document.querySelectorAll('iframe[data-tab]').forEach(f => { f.style.visibility = f.dataset.tab === id ? 'visible' : 'hidden' }), id);
  const ready = async f => { await f.waitForFunction(() => window.__mcChart?.ctx?.chart && document.querySelector('#mcGridBtn'), null, { timeout:60000 });
    await f.waitForFunction(() => [...document.querySelectorAll('.mc-frame')].filter(x => x.style.display !== 'none').every(x => x.contentWindow?.__mcChart?.ctx?.chart), null, { timeout:60000 }) };
  /* chart 2 of a tab: its timeframe as drawn and as stored in the tab's space */
  const chart2 = f => f.evaluate(() => { const c = document.querySelector('.mc-frame')?.contentWindow?.__mcChart?.ctx; return c ? `${c.SYMBOL} ${c.M.tf || 'D'}` : null });
  const stored = () => p.evaluate(() => Object.fromEntries(Object.keys(localStorage).filter(k => k.startsWith('mc.')).sort().map(k => [k, localStorage.getItem(k)])));
  const settle = async () => { for (const id of ['t1', 't2']) await ready(tab(id)); await p.waitForTimeout(2500) };
  await settle();
  const A = { start:{ t1:await chart2(tab('t1')), t2:await chart2(tab('t2')) }, keys0:await stored() };
  check('path 7 (UD424 B): two tabs open on chart 2\'s settings a user had before (shared mc.1.: W, line): each tab\'s chart 2 starts on them, moved into the tab\'s own space, the shared kept',
    A.start.t1?.endsWith(' W') && A.start.t2?.endsWith(' W') && A.keys0['mc.t1.1.ml.tf'] === 'W' && A.keys0['mc.t2.1.ml.tf'] === 'W' && A.keys0['mc.t1.1.ml.chart.style'] === 'line'
      && A.keys0['mc.t2.1.ml.chart.style'] === 'line' && A.keys0['mc.t1.1.started'] === '1' && A.keys0['mc.1.ml.tf'] === 'W' && A.keys0['mc.1.ml.chart.style'] === 'line', A);
  /* chart 2 changed in each tab: its own timeframe buttons (Sync Interval off), D in t1 and 1H in t2 */
  const pickTf = (f, tf) => f.evaluate(tf => document.querySelector('.mc-frame').contentDocument.querySelector(`#timeframeGroup button[data-timeframe="${tf}"]`).click(), tf);
  await pickTf(tab('t1'), 'D'); await show('t2'); await pickTf(tab('t2'), '1h'); await p.waitForTimeout(2500);
  for (const id of ['t1', 't2']) await tab(id).evaluate(() => location.reload());
  await p.waitForTimeout(1500); await settle();
  A.after = { t1:await chart2(tab('t1')), t2:await chart2(tab('t2')) }; A.keys1 = await stored();
  check('path 7 (UD424 B): chart 2 set to D in tab 1 and to 1H in tab 2: after both reload each keeps its own; the shared settings unchanged (W)',
    A.after.t1?.endsWith(' D') && A.after.t2?.endsWith(' 1h') && A.keys1['mc.t1.1.ml.tf'] === 'D' && A.keys1['mc.t2.1.ml.tf'] === '1h' && A.keys1['mc.1.ml.tf'] === 'W', { after:A.after, keys:A.keys1 });
  /* the Terminal opened alone (no workspace tab) reads the shared space, as before */
  { const q = await ctx.newPage(); q.on('pageerror', e => errs.push('alone ' + e.message)); await q.goto(origin + '/terminal-app/'); await settled(q, 2000);
    A.alone = await q.evaluate(() => { const c = document.querySelector('.mc-frame')?.contentWindow?.__mcChart?.ctx; return c ? `${c.SYMBOL} ${c.M.tf || 'D'}` : null });
    check('path 7 (UD424 B): the Terminal opened alone shows chart 2 on the shared settings (W), not a tab\'s', A.alone?.endsWith(' W'), A.alone); await q.close() }
  /* a layout saved in tab 1 (its grid holds its chart 2's settings) opened in tab 2 */
  await show('t1'); const f1 = tab('t1');
  const barIn = async (f, sel) => { const r = await f.locator('#mcGridBtn').boundingBox(); await p.mouse.move(r.x - 30, r.y + r.height / 2); await p.mouse.move(r.x - 20, r.y + r.height / 2); await f.click(sel) };
  await barIn(f1, '#layoutBtn'); await p.waitForTimeout(350); await f1.click('.lay-menu [data-act="save"]');
  await f1.fill('.lay-dlg .lay-in', 'Tabs'); await f1.press('.lay-dlg .lay-in', 'Enter'); await p.waitForTimeout(1200);
  const row = [...LAYOUTS.rows.values()].find(r => r.name === 'Tabs');
  A.saved = row?.grid?.cells?.[1]?.state || null;
  await show('t2'); const f2 = tab('t2');
  await barIn(f2, '#layoutBtn'); await p.waitForTimeout(350); await f2.click(`.lay-menu [data-open="${row?.layout_id}"]`);
  /* tab 2's chart is not a saved layout: the Terminal asks before it is replaced ("Discard chart") */
  A.asked = await f2.waitForSelector('.lay-dlg [data-ok]', { timeout:5000 }).then(async el => { const t = await el.textContent(); await el.click(); return t }, () => null);
  await f2.waitForFunction(() => window.marketLabLayouts?.active()?.name === 'Tabs', null, { timeout:60000 }).catch(() => {}); await p.waitForTimeout(1000); await settle();
  A.layout = { t1:await chart2(tab('t1')), t2:await chart2(tab('t2')) }; A.keys2 = await stored();
  check('path 7 (UD424 B): a layout saved in tab 1 (its chart 2 on D) loads in tab 2: tab 2\'s chart 2 on D; tab 1 and the shared settings keep theirs',
    !!row && A.saved?.['ml.tf'] === 'D' && A.layout.t2?.endsWith(' D') && A.keys2['mc.t2.1.ml.tf'] === 'D' && A.layout.t1?.endsWith(' D') && A.keys2['mc.1.ml.tf'] === 'W' && A.keys2['mc.1.ml.chart.style'] === 'line',
    { saved:A.saved, asked:A.asked, layout:A.layout, keys:A.keys2 });
  await p.screenshot({ path:join(OUT, 'tabs_chart2.png') }).catch(() => {});
  await ctx.close() }

/* ---- the EDGE shell's own tabs (paths 8, 9): static/edge-workspace.js, the build of shared/workspace-tabs.ts, mounted as
   edge-app.js mounts it (its link reduced to the Terminal page), with the shell's words, on a stand-in page ---- */
const { readFileSync } = await import('node:fs');
const SHELL = `<!doctype html><html><head><style>html,body{margin:0;height:100%;font:12px sans-serif}
    .edge-ws{position:fixed;inset:0;display:flex;flex-direction:column}.ws-strip{flex:0 0 36px;display:flex;align-items:center;gap:6px}
    .ws-tabs{display:flex;gap:4px}.ws-tab{padding:4px 8px;border:1px solid #ccc;cursor:default;white-space:nowrap}.ws-tab.on{background:#eee}
    .ws-stage{flex:1;min-height:0;position:relative}.ws-frame{position:absolute;inset:0;width:100%;height:100%;border:0;visibility:hidden}.ws-frame.on{visibility:visible}
    .ws-menu{position:fixed;z-index:9;background:#fff;border:1px solid #ccc;display:flex;flex-direction:column}.ws-load{display:none}</style></head><body>
    <script src="/edge-labels.js"></script><script src="/edge-workspace.js"></script><script>
    window.__ws = EdgeWorkspace.mount({ pages:() => [{ key:'terminal', name:'Terminal', icon:'' }], words:EdgeLabels.workspace,
      frameSrc:(page, sym) => '/terminal-app/?in=edge' + (sym ? '&s=' + sym : ''), frameTitle:() => 'Terminal', framed:() => true,
      tickerPage:'terminal', defaultSymbol:() => 'BBRI', tickersAllowed:() => false, route() {}, changed() {} });
    __ws.follow('terminal', 'BBRI', 'load'); __ws.show(true);</script></body></html>`;
/** a browser (its storage shared by every page opened in it, each page an EDGE window) holding `seed` before the first page */
async function shellContext(seed) {
  const ctx = await b.newContext({ viewport:{ width:1440, height:900 } });
  await ctx.route(origin + '/ws-shell.html', r => r.fulfill({ contentType:'text/html', body:SHELL }));
  for (const f of ['edge-labels.js', 'edge-workspace.js']) await ctx.route(origin + '/' + f, r => r.fulfill({ contentType:'text/javascript', body:readFileSync(join(STATIC, f), 'utf8') }));
  /* (a page left for about:blank has no storage: nothing to seed there) */
  await ctx.addInitScript(seed => { try { if (window.top !== window || localStorage.getItem('seeded')) return; localStorage.setItem('seeded', '1');
    for (const [k, v] of Object.entries(seed)) localStorage.setItem(k, v) } catch { /* no storage */ } }, { 'ml.stats.collapsed':'1', 'ml.broker.collapsed':'1', 'ml.symbol':'BBRI', 'ml.tf':'D', ...seed });
  return ctx;
}
/* a tab's Terminal (by the tab id, from the shell page): built, its charts built (`frames` false: a tab on one chart) */
const ready = (p, id, frames = true) => p.waitForFunction(([id, frames]) => { const w = document.querySelector(`.ws-frame[data-tab="${id}"]`)?.contentWindow;
  if (!w?.__mcChart?.ctx?.chart || !w.document.querySelector('#mcGridBtn')) return false;
  const fr = [...w.document.querySelectorAll('.mc-frame')].filter(x => x.style.display !== 'none'); return (fr.length > 0 || !frames) && fr.every(x => x.contentWindow?.__mcChart?.ctx?.chart) }, [id, frames], { timeout:60000 });
const chart2 = (p, id) => p.evaluate(id => { const c = document.querySelector(`.ws-frame[data-tab="${id}"]`)?.contentDocument?.querySelector('.mc-frame')?.contentWindow?.__mcChart?.ctx; return c ? `${c.SYMBOL} ${c.M.tf || 'D'}` : null }, id);
const setTf = (p, id, tf) => p.evaluate(([id, tf]) => document.querySelector(`.ws-frame[data-tab="${id}"]`).contentDocument.querySelector('.mc-frame').contentDocument.querySelector(`#timeframeGroup button[data-timeframe="${tf}"]`).click(), [id, tf]);
const active = p => p.evaluate(() => document.querySelector('.ws-tab.on')?.dataset.id || null);
const charts = (p, id) => p.evaluate(id => 1 + [...document.querySelector(`.ws-frame[data-tab="${id}"]`).contentDocument.querySelectorAll('.mc-frame')].filter(x => x.style.display !== 'none').length, id);
/** a tab's arrangement chosen in its grid menu */
const arrange = (p, id, a) => p.evaluate(([id, a]) => { const d = document.querySelector(`.ws-frame[data-tab="${id}"]`).contentDocument; d.querySelector('#mcGridBtn').click(); d.querySelector(`.mc-lay[data-a="${a}"]`).click();
  d.dispatchEvent(new KeyboardEvent('keydown', { key:'Escape' })) }, [id, a]);
const keys = p => p.evaluate(() => { const g = JSON.parse(localStorage.getItem('ml.grid') || '{}'), ws = JSON.parse(localStorage.getItem('edge-workspace-tabs') || '{}');
  return { mc:Object.fromEntries(Object.keys(localStorage).filter(k => /^mc\.[^.]+\.1\.ml\.tf$|^mc\.1\.ml\.tf$/.test(k)).sort().map(k => [k, localStorage.getItem(k)])),
    grid:Object.fromEntries(Object.entries(g.tabs || {}).map(([k, v]) => [k, v.a])), at:Object.fromEntries(Object.entries(g.tabs || {}).map(([k, v]) => [k, v.at])),
    tabs:(ws.tabs || []).map(t => ({ id:t.id, from:t.from ?? null })), open:Object.values(ws.open || {}).map(w => w.t.slice().sort()) } });
const stripIds = p => p.evaluate(() => [...document.querySelectorAll('.ws-tab')].map(t => t.dataset.id));

/* ---- 8. UD439 B and UD440 B: the shell's Duplicate, and two EDGE windows ---- */
{ /* what a user had before: two charts, chart 2 on W in the shared space */
  const ctx = await shellContext({ 'ml.grid':grid({}), 'mc.1.ml.tf':'W' });
  const C = {};
  const p = await ctx.newPage(); p.on('pageerror', e => errs.push('shell ' + e.message)); await p.goto(origin + '/ws-shell.html');
  await p.waitForSelector('.ws-frame.on'); const A = await active(p); await ready(p, A); await p.waitForTimeout(1500);
  C.a0 = await chart2(p, A);
  await setTf(p, A, '1h'); await p.waitForTimeout(2500); C.a1 = await chart2(p, A);
  /* another tab B changes the arrangement (3 charts; ml.grid's top is now B's), then back to A, which never changed its own */
  await p.evaluate(() => __ws.rail('terminal', true)); const B = await active(p); await ready(p, B);
  await p.evaluate(id => { const d = document.querySelector(`.ws-frame[data-tab="${id}"]`).contentDocument; d.querySelector('#mcGridBtn').click(); d.querySelector('.mc-lay[data-a="3h"]').click();
    d.dispatchEvent(new KeyboardEvent('keydown', { key:'Escape' })) }, B); await p.waitForTimeout(1500);
  await p.click(`.ws-tab[data-id="${A}"]`); await p.waitForTimeout(500);
  C.aCharts = await charts(p, A); C.k0 = await keys(p);
  /* the menu's Duplicate on tab A (a right click, as a hand does) */
  await p.click(`.ws-tab[data-id="${A}"]`, { button:'right' }); await p.waitForSelector('.ws-menu');
  await p.click('.ws-menu [role="menuitem"]:first-child');
  await p.waitForFunction(A => document.querySelector('.ws-tab.on')?.dataset.id !== A, A);
  const Cp = await active(p); C.from = await p.evaluate(id => document.querySelector(`.ws-frame[data-tab="${id}"]`)?.dataset.from || null, Cp);
  await ready(p, Cp); await p.waitForTimeout(2500);
  C.copy = await chart2(p, Cp); C.copyCharts = await charts(p, Cp); C.k1 = await keys(p);
  /* UD446 B (2026-12-18): A's page is loaded, so it gives the copy A's settings at the Duplicate: the copy's frame names no
     source (path 9 checks the copy's own first page taking them, data-from, where no loaded page did) */
  check('path 8 (UD439 B): tab A\'s chart 2 set to 1H, another tab then on 3 charts; Duplicate of A: the copy shows A\'s 2 charts and chart 2 on 1H (not the shared W, not the other tab\'s arrangement), A\'s arrangement as its own; taken at the Duplicate (UD446 B), the copy names no source',
    C.a0?.endsWith(' W') && C.a1?.endsWith(' 1h') && C.aCharts === 2 && C.k0.grid[A] === '2h' && C.k0.grid[B] === '3h' && C.from === null && C.copy?.endsWith(' 1h') && C.copyCharts === 2
      && C.k1.mc[`mc.${Cp}.1.ml.tf`] === '1h' && C.k1.grid[Cp] === '2h' && C.k1.mc['mc.1.ml.tf'] === 'W' && C.k1.tabs.find(t => t.id === Cp)?.from === null, { A, B, Cp, ...C });
  /* the copy changed: A keeps its own */
  await setTf(p, Cp, 'D'); await p.waitForTimeout(2500);
  C.k2 = await keys(p); C.aNow = await chart2(p, A);
  check('path 8 (UD439 B): the copy\'s chart 2 set to D: tab A keeps 1H (shown and stored)', C.k2.mc[`mc.${Cp}.1.ml.tf`] === 'D' && C.k2.mc[`mc.${A}.1.ml.tf`] === '1h' && C.aNow?.endsWith(' 1h'), C.k2);
  /* the whole page reloaded: the tabs restored, the copy (active) loads, then A when opened */
  await p.reload(); await p.waitForSelector('.ws-frame.on'); C.act = await active(p); await ready(p, Cp);
  C.fromAfter = await p.evaluate(id => document.querySelector(`.ws-frame[data-tab="${id}"]`)?.dataset.from ?? null, Cp);
  await p.click(`.ws-tab[data-id="${A}"]`); await ready(p, A); await p.waitForTimeout(2500);
  C.r = { a:await chart2(p, A), c:await chart2(p, Cp) };
  check('path 8 (UD439 B): after a reload each tab keeps its own (A on 1H, the copy on D); the copy\'s new frame names no source',
    C.act === Cp && C.r.a?.endsWith(' 1h') && C.r.c?.endsWith(' D') && C.fromAfter === null, { act:C.act, fromAfter:C.fromAfter, r:C.r });
  /* UD440 B: a second EDGE window on the same browser; each window opens a new Terminal tab */
  const q = await ctx.newPage(); q.on('pageerror', e => errs.push('shell2 ' + e.message)); await q.goto(origin + '/ws-shell.html'); await q.waitForSelector('.ws-frame.on');
  await p.evaluate(() => __ws.rail('terminal', true)); await q.evaluate(() => __ws.rail('terminal', true));
  const N1 = await active(p), N2 = await active(q); await ready(p, N1); await ready(q, N2); await p.waitForTimeout(1500);
  await setTf(p, N1, '4h'); await setTf(q, N2, '15m'); await p.waitForTimeout(2500);
  for (const [pg, id] of [[p, N1], [q, N2]]) await pg.evaluate(id => document.querySelector(`.ws-frame[data-tab="${id}"]`).contentWindow.location.reload(), id);
  await p.waitForTimeout(1500); await ready(p, N1); await ready(q, N2); await p.waitForTimeout(2500);
  C.two = { ids:[N1, N2], w1:await chart2(p, N1), w2:await chart2(q, N2), stored:(await keys(p)).mc };
  check('path 8 (UD440 B): two EDGE windows each open a new Terminal tab: two ids (t + 8 letters or digits); chart 2 on 4H in one and 15M in the other: each keeps its own after both reload',
    N1 !== N2 && [N1, N2].every(id => /^t[0-9a-z]{8}$/.test(id)) && C.two.w1?.endsWith(' 4h') && C.two.w2?.endsWith(' 15m')
      && C.two.stored[`mc.${N1}.1.ml.tf`] === '4h' && C.two.stored[`mc.${N2}.1.ml.tf`] === '15m', C.two);
  await p.screenshot({ path:join(OUT, 'tabs_duplicate.png') }).catch(() => {});
  await ctx.close() }

/* ---- 9. UD444 C: every tab still open keeps its settings; UD446 B: a copy holds its source's of the moment of Duplicate ---- */
{ /* a browser where new tabs open on one chart (lighter: twelve Terminals at once) */
  const ctx = await shellContext({ 'ml.grid':grid({ a:'1' }) });
  const E = {};
  const newTab = async (pg, frames = false) => { await pg.evaluate(() => __ws.rail('terminal', true)); const id = await active(pg); await ready(pg, id, frames); return id };
  const p = await ctx.newPage(); p.on('pageerror', e => errs.push('shell9 ' + e.message)); await p.goto(origin + '/ws-shell.html');
  await p.waitForSelector('.ws-frame.on'); const X = await active(p); await ready(p, X, false); await p.waitForTimeout(1500);
  /* tab X (the first, so its entry is the one written longest ago): 2 charts, chart 2 on 1H */
  await arrange(p, X, '2h'); await ready(p, X); await p.waitForTimeout(1000); await setTf(p, X, '1h'); await p.waitForTimeout(2000);
  /* tab Y back on one chart (the state written last, which the next tabs open on), then four more: six in window 1 */
  const Y = await newTab(p, true); await arrange(p, Y, '1'); await p.waitForTimeout(800);
  for (let i = 0; i < 4; i++) await newTab(p);
  const W1 = await stripIds(p);
  /* window 2 restores window 1's tabs (UD443 A: the same tabs), closes them there and opens six of its own */
  const q = await ctx.newPage(); q.on('pageerror', e => errs.push('shell9b ' + e.message)); await q.goto(origin + '/ws-shell.html');
  await q.waitForSelector('.ws-frame.on'); await q.waitForTimeout(1500);
  const rest = await stripIds(q); await q.click(`.ws-tab[data-id="${rest[0]}"]`); await q.click(`.ws-tab[data-id="${rest.at(-1)}"]`, { modifiers:['Shift'] });
  await q.click(`.ws-tab[data-id="${rest.at(-1)}"]`, { button:'right' }); await q.waitForSelector('.ws-menu'); await q.click('.ws-menu [role="menuitem"]:last-child');
  await q.waitForTimeout(300);
  await q.evaluate(() => __ws.rail('terminal', false)); await ready(q, await active(q), false);
  for (let i = 0; i < 5; i++) await newTab(q);
  const W2 = await stripIds(q); await p.waitForTimeout(1500);
  E.k0 = await keys(p);
  const all = [...W1, ...W2];
  check('path 9 (UD444 C): 12 Terminal tabs open over two EDGE windows: all 12 keep their entry in ml.grid (before: the 8 written last); tab X, written longest ago, keeps 2 charts and its chart 2 on 1H; each window lists its six tabs',
    W1.length === 6 && W2.length === 6 && !W2.some(t => W1.includes(t)) && all.every(t => t in E.k0.grid) && Object.keys(E.k0.grid).length === 12
      && E.k0.grid[X] === '2h' && E.k0.mc[`mc.${X}.1.ml.tf`] === '1h' && E.k0.open.length === 2 && E.k0.open.some(l => l.join() === W1.slice().sort().join()) && E.k0.open.some(l => l.join() === W2.slice().sort().join()),
    { W1, W2, grid:E.k0.grid, mcX:E.k0.mc[`mc.${X}.1.ml.tf`], open:E.k0.open });
  /* tab X reloaded in window 1: its own arrangement and chart 2 */
  await p.click(`.ws-tab[data-id="${X}"]`); await p.evaluate(id => document.querySelector(`.ws-frame[data-tab="${id}"]`).contentWindow.location.reload(), X);
  await p.waitForTimeout(1000); await ready(p, X, false); await p.waitForTimeout(2500);
  E.x = { charts:await charts(p, X), c2:await chart2(p, X) };
  check('path 9 (UD444 C): tab X reloaded while 11 other tabs are open: its 2 charts and chart 2 on 1H (before: one chart, the state written last)', E.x.charts === 2 && E.x.c2?.endsWith(' 1h'), E.x);
  /* window 2 closes two tabs: their entries stay until the store must shrink; the next write (window 1's tab Y) lets them go */
  const shut = W2.slice(1, 3);
  for (const t of shut) { await q.click(`.ws-tab[data-id="${t}"] [data-x]`); await q.waitForTimeout(200) }
  E.k1 = await keys(p);
  await p.click(`.ws-tab[data-id="${Y}"]`); await p.waitForTimeout(300); await arrange(p, Y, '1'); await p.waitForTimeout(800);
  E.k2 = await keys(p);
  const open10 = all.filter(t => !shut.includes(t));
  check('path 9 (UD444 C): window 2 closes two tabs; at the next write (12 entries, more than 8) theirs go and the ten open tabs\' stay',
    shut.every(t => t in E.k1.grid) && shut.every(t => !(t in E.k2.grid)) && open10.every(t => t in E.k2.grid) && Object.keys(E.k2.grid).length === 10 && E.k2.mc[`mc.${X}.1.ml.tf`] === '1h',
    { shut, before:Object.keys(E.k1.grid).length, after:Object.keys(E.k2.grid), open:E.k2.open });
  /* window 2 leaves EDGE (its list goes): its four tabs are closed tabs; the next write keeps window 1's six and the two of
     them written last */
  const left = W2.filter(t => !shut.includes(t)), newest = left.slice().sort((a, b) => E.k2.at[b] - E.k2.at[a]).slice(0, 2);
  await q.goto('about:blank'); await p.waitForTimeout(300); E.k3 = await keys(p);
  await arrange(p, Y, '1'); await p.waitForTimeout(800); E.k4 = await keys(p);
  check('path 9 (UD444 C): window 2 leaves: its list goes; at the next write window 1\'s six stay and the two of window 2\'s tabs written last (8 entries)',
    E.k3.open.length === 1 && E.k3.open[0].join() === W1.slice().sort().join() && W1.every(t => t in E.k4.grid) && newest.every(t => t in E.k4.grid) && Object.keys(E.k4.grid).length === 8,
    { open:E.k3.open, grid:Object.keys(E.k4.grid), newest });
  await p.screenshot({ path:join(OUT, 'tabs_twelve.png') }).catch(() => {});
  await ctx.close() }

{ const ctx = await shellContext({ 'ml.grid':grid({ a:'1' }) });
  const E = {};
  const p = await ctx.newPage(); p.on('pageerror', e => errs.push('shell9c ' + e.message)); await p.goto(origin + '/ws-shell.html');
  await p.waitForSelector('.ws-frame.on'); const A = await active(p); await ready(p, A, false); await p.waitForTimeout(1500);
  await arrange(p, A, '2h'); await ready(p, A); await p.waitForTimeout(1000); await setTf(p, A, '1h'); await p.waitForTimeout(1500);
  const next = async () => { await p.evaluate(() => __ws.rail('terminal', true)); const id = await active(p); await ready(p, id); await p.waitForTimeout(1000); return id };
  const B = await next(); await setTf(p, B, '4h'); const C = await next(); await setTf(p, C, '15m'); await p.waitForTimeout(1500);
  /* A, B and C selected and duplicated together (C's menu): only C's copy opens */
  await p.click(`.ws-tab[data-id="${A}"]`); await p.click(`.ws-tab[data-id="${B}"]`, { modifiers:['Control'] }); await p.click(`.ws-tab[data-id="${C}"]`, { modifiers:['Control'] });
  await p.click(`.ws-tab[data-id="${C}"]`, { button:'right' }); await p.waitForSelector('.ws-menu'); await p.click('.ws-menu [role="menuitem"]:first-child');
  await p.waitForFunction(C => document.querySelector('.ws-tab.on')?.dataset.id !== C, C);
  const ids = await stripIds(p), Ac = ids[ids.indexOf(A) + 1], Bc = ids[ids.indexOf(B) + 1], Cc = await active(p);
  await ready(p, Cc); await p.waitForTimeout(1500); E.d = await keys(p);
  /* then the sources change: A to 3 charts and its chart 2 on D, B's chart 2 on W */
  await p.click(`.ws-tab[data-id="${A}"]`); await p.waitForTimeout(300); await arrange(p, A, '3h'); await ready(p, A); await p.waitForTimeout(1000); await setTf(p, A, 'D');
  await p.click(`.ws-tab[data-id="${B}"]`); await p.waitForTimeout(300); await setTf(p, B, 'W'); await p.waitForTimeout(1500);
  /* the page reloaded, then the copies of A and B opened for the first time */
  await p.reload(); await p.waitForSelector('.ws-frame.on'); await p.waitForTimeout(1500);
  await p.click(`.ws-tab[data-id="${Ac}"]`); await ready(p, Ac); await p.waitForTimeout(2000);
  await p.click(`.ws-tab[data-id="${Bc}"]`); await ready(p, Bc); await p.waitForTimeout(2000);
  await p.click(`.ws-tab[data-id="${Cc}"]`); await ready(p, Cc); await p.waitForTimeout(1500);
  E.o = { ac:await chart2(p, Ac), acCharts:await charts(p, Ac), bc:await chart2(p, Bc), cc:await chart2(p, Cc) }; E.k = await keys(p);
  check('path 9 (UD446 B): A (2 charts, 1H), B (4H) and C (15M) duplicated together; A then set to 3 charts and D, B to W; after a reload A\'s copy opens on 2 charts and 1H, B\'s on 4H, C\'s on 15M (the moment of Duplicate); the copies were taken at the Duplicate (none waits)',
    [Ac, Bc, Cc].every(t => E.d.tabs.find(x => x.id === t)?.from === null) && E.o.acCharts === 2 && E.o.ac?.endsWith(' 1h') && E.o.bc?.endsWith(' 4h') && E.o.cc?.endsWith(' 15m')
      && E.k.grid[Ac] === '2h' && E.k.grid[A] === '3h' && E.k.mc[`mc.${A}.1.ml.tf`] === 'D' && E.k.mc[`mc.${B}.1.ml.tf`] === 'W',
    { A, B, C, Ac, Bc, Cc, waiting:E.d.tabs.filter(t => t.from), opened:E.o, grid:E.k.grid });
  /* no loaded page takes the copies at the Duplicate (their event stopped here, as when no Terminal of the window is loaded):
     A and B duplicated together; B's copy, opened at once, takes A's copy as it starts (data-copies) */
  await p.click(`.ws-tab[data-id="${A}"]`); await ready(p, A); await p.click(`.ws-tab[data-id="${B}"]`, { modifiers:['Control'] }); await ready(p, B); await p.waitForTimeout(1500);
  /* the loaded pages' windows answer the shell's event as a page that keeps nothing per tab would (not taken) */
  await p.evaluate(() => { document.querySelectorAll('.ws-frame').forEach(f => { f.contentWindow.dispatchEvent = () => true });
    /* the offer a new frame carries as it is added (its page removes it once it took the copies) */
    window.__offers = []; new MutationObserver(ms => ms.forEach(m => m.addedNodes.forEach(n => { if (n.tagName === 'IFRAME') __offers.push([n.dataset.tab, n.dataset.copies ?? null]) })))
      .observe(document.querySelector('.ws-stage'), { childList:true }) });
  await p.click(`.ws-tab[data-id="${B}"]`, { button:'right' }); await p.waitForSelector('.ws-menu'); await p.click('.ws-menu [role="menuitem"]:first-child');
  await p.waitForFunction(B => document.querySelector('.ws-tab.on')?.dataset.id !== B, B);
  const ids2 = await stripIds(p), A2 = ids2[ids2.indexOf(A) + 1], B2 = await active(p);
  await ready(p, B2); await p.waitForTimeout(1500); E.k5 = await keys(p);
  E.offer = await p.evaluate(id => __offers.find(o => o[0] === id)?.[1] ?? null, B2);
  E.left = await p.evaluate(id => document.querySelector(`.ws-frame[data-tab="${id}"]`)?.hasAttribute('data-copies'), B2);
  await p.click(`.ws-tab[data-id="${A}"]`); await p.waitForTimeout(300); await setTf(p, A, '4h'); await p.waitForTimeout(1500);
  await p.click(`.ws-tab[data-id="${A2}"]`); await ready(p, A2); await p.waitForTimeout(2000);
  E.a2 = { c2:await chart2(p, A2), charts:await charts(p, A2) }; E.b2 = await chart2(p, B2);
  check('path 9 (UD446 B): no loaded page takes the copies at once: B\'s copy (opened at once, data-from: its own first page takes B\'s W) starts with A\'s copy offered (data-copies), takes it, and A set to 4H afterwards does not reach A\'s copy (3 charts, D)',
    E.offer === `${A2}:${A}` && E.left === false && E.k5.tabs.find(t => t.id === A2)?.from === null && E.k5.grid[A2] === '3h' && E.k5.mc[`mc.${A2}.1.ml.tf`] === 'D' && E.a2.charts === 3 && E.a2.c2?.endsWith(' D')
      && E.k5.mc[`mc.${B2}.1.ml.tf`] === 'W' && E.b2?.endsWith(' W'),
    { A2, B2, offer:E.offer, left:E.left, waiting:E.k5.tabs.filter(t => t.from), a2:E.a2, b2:E.b2, b2mc:E.k5.mc[`mc.${B2}.1.ml.tf`] });
  await p.screenshot({ path:join(OUT, 'tabs_copies.png') }).catch(() => {});
  await ctx.close() }

await b.close(); close();
if (errs.length) bad.push(`page errors: ${JSON.stringify(errs.slice(0, 8))}`);
console.log(bad.length ? `FAIL\n${bad.join('\n')}` : `PASS (${Object.keys(R).length} items)`);
process.exit(bad.length ? 1 : 0);
