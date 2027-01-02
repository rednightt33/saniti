/* UD604, ERRORS M1086 (the user 2026-12-24: "switching tickers di terminal lambat, lebih lambat dari sebelumnya"): another ticker
   is built in place (src/main.ts switchTo, src/app/pick.ts), and what stands then must equal a page loaded on that ticker. On
   serve.mjs's stand-in with made-up bars (BBRI and IHSG; no market data) and stand-in answers for the watchlist and the
   alerts. Fails (exit 1) when:
     1. a pick (search, the Watchlist panel's row) loads the page again, or the tab's address or ml.symbol does not name it;
     2. while the new ticker loads the chart in view is not whole under its own ticker, or a moment shows the new ticker's name
        over the old candles, or no chart; or the Watchlist panel is empty or loses its place in the list at any moment;
     3. after six picks the page's listeners, canvases, charts, rows or the attributes of <html> and <body> differ from a fresh load,
        or a control answers twice; or a pick in full screen differs from a reload of the same stored state;
     4. the newest choice does not win: two tickers in a row, a timeframe while a ticker loads (that ticker on it), a ticker
        while a timeframe loads, the ticker in view again while another loads;
     5. a ticker whose data fails does not end on that ticker's page (the reload), or ends in a loop;
     6. a drawing made just before a pick is not on the account before the new page reads;
     7. chart 1 built in place ends the grid's watch on a chart frame's pop-ups (ERRORS M1090).
     8. the page keeps an ended build in memory: after tickers and timeframes in turns, with everything unreachable collected, it
        holds more elements, listeners or memory than after the first of them (ERRORS M1091, M1174).
     9. a ticker that was open in the page comes back only after the data service answered (UD719, ERRORS M1173), does not ask it, is
        not built again on a newer publication, stays when the right to it is gone, or a kept load is one of an unbounded number.
   Usage (build the Terminal first: cd apps/edge-bff/terminal && npm run build): node ticker_switch_check.mjs [OUT] */
import { createRequire } from 'node:module';
import { execSync } from 'node:child_process';
import { mkdirSync, mkdtempSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { serve } from './serve.mjs';
const playwright = (() => {
  const from = [process.env.PLAYWRIGHT_MODULE_DIR, import.meta.url].filter(Boolean);
  try { from.push(join(execSync('npm root -g', { encoding:'utf8' }).trim(), 'noop.js')) } catch { /* no npm */ }
  for (const f of from) { try { return createRequire(f.startsWith('file:') || f.endsWith('.js') ? f : join(f, 'noop.js'))('playwright') } catch { /* next */ } }
  throw new Error('ticker_switch_check: playwright not found');
})();
const OUT = process.argv[2] || mkdtempSync(join(tmpdir(), 'tks-')), DATA = join(OUT, 'data');
mkdirSync(DATA, { recursive:true });

// made-up bars: a fixed-seed walk on weekdays, broker rows on the last 200 sessions
let seed = 11; const rnd = () => (seed = (seed * 1103515245 + 12345) % 2147483648) / 2147483648;
const px = [], ix = [], bk = [];
for (let t = Date.UTC(2024, 0, 2), c = 4200, k = 6800; t <= Date.UTC(2026, 11, 16); t += 86400000) {
  const d = new Date(t); if (d.getUTCDay() === 0 || d.getUTCDay() === 6) continue;
  const day = d.toISOString().slice(0, 10), o = c; c = Math.max(500, Math.round(o * (1 + (rnd() - 0.5) * 0.04) / 10) * 10);
  px.push([day, o, Math.max(o, c) + 10, Math.min(o, c) - 10, c, Math.round(5e7 + rnd() * 2e8)]);
  const ko = k; k = Math.round(ko * (1 + (rnd() - 0.5) * 0.02)); ix.push([day, ko, Math.max(ko, k) + 5, Math.min(ko, k) - 5, k, null]);
}
for (const r of px.slice(-200)) for (const b of ['AK', 'BK', 'CC', 'YP']) { const bl = Math.round(1000 + rnd() * 9e4), sl = Math.round(1000 + rnd() * 9e4);
  bk.push([r[0], b, 'Domestic', 'Regular', bl * 100 * r[4], sl * 100 * r[4], bl, sl, false, 50, 50]) }
for (const [n, rows] of [['px_BBRI', px], ['px_IHSG', ix], ['bk_BBRI', bk]]) writeFileSync(join(DATA, `${n}.json`), JSON.stringify({ rows }));

const { origin, close, drawings:DRAWINGS } = await serve(DATA, 'BBRI');
const b = await playwright.chromium.launch(), bad = [], R = {}, errs = [];
const check = (what, ok, seen) => { R[what] = ok ? 'pass' : { fail:seen }; if (!ok) bad.push(what) };
const LIST = [...Array(60)].map((_, i) => i === 50 ? 'IHSG' : i === 52 ? 'BBRI' : `AA${String.fromCharCode(65 + i % 26)}${String.fromCharCode(65 + Math.floor(i / 26))}`);
const slow = { ms:0, fail:0, answer:null, asked:[] };
async function open(store = {}, path = '/terminal-app/?s=BBRI') {
  const p = await b.newPage({ viewport:{ width:1440, height:900 } });
  p.setDefaultTimeout(12000); p.on('pageerror', e => errs.push(String(e)));
  await p.route('**/api/v1/alerts**', r => r.fulfill({ json:r.request().url().includes('/settings') ? { settings:{ panel:'watchlist' } } : { alerts:[], unread:0, limit:20 } }));
  await p.route('**/api/v1/live/quotes**', r => r.fulfill({ json:{ live:false, worker:null, quotes:[] } }));
  await p.route('**/api/v1/watchlist/**', async r => { const u = new URL(r.request().url()); await new Promise(d => setTimeout(d, 120));
    if (u.pathname.endsWith('/index')) return r.fulfill({ json:{ finished_at:null, files:{ 'watchlist-stocks':{ sha256:'a'.repeat(64) } } } });
    if (u.pathname.includes('/file')) return r.fulfill({ json:{ prices_through:'2026-12-16', ticker:LIST, name:LIST, last:LIST.map(() => 100), r1d:LIST.map((_, i) => 60 - i), events:{} } });
    return r.fulfill({ json:{ lists:[{ id:'wl_1', name:'One', tickers:LIST.map(ticker => ({ ticker })) }], limits:[] } }) });
  await p.route('**/api/terminal/v1/bundle', async r => { if (slow.fail) { slow.fail--; return r.fulfill({ status:500, json:{ error:'x' } }) } if (slow.ms) await new Promise(d => setTimeout(d, slow.ms));
    const t = r.request().postDataJSON().ticker; slow.asked.push(t);
    if (slow.answer && await slow.answer(r, t)) return;
    return r.continue() });
  await p.addInitScript(s => { if (!sessionStorage.getItem('seeded')) { sessionStorage.setItem('seeded', '1'); for (const [k, v] of Object.entries(s)) localStorage.setItem(k, v) } window.__born = Math.random() },
    { 'ml.symbol':'BBRI', 'ml.tf':'D', 'ml.broker.collapsed':'0', ...store });
  await p.goto(origin + path); await settled(p, 'BBRI');
  return p;
}
/* the page stands on `t` (and `tf`): its chart, its name, every broker year */
const settled = async (p, t, tf = null) => { await p.waitForFunction(([t, tf]) => window.__mcChart?.ctx?.SYMBOL === t && (!tf || window.__mcChart.ctx.M.tf === tf) && window.__flowAll === true && !document.querySelector('.ml-switch,.ml-first'),
  [t, tf], { timeout:12000 }); await p.waitForTimeout(500) };
const search = async (p, t) => { await p.keyboard.press('Control+k'); await p.keyboard.type(t); await p.keyboard.press('Enter') };
const row = (p, t) => p.click(`#wlView tr[data-t="${t}"]`);
const born = p => p.evaluate(() => window.__born);
/* data-modality: the kind of the last input, the page's own over a build (app/life.ts PAGE_ATTRS) */
const attrs = p => p.evaluate(() => ({ html:[...document.documentElement.attributes].filter(a => a.name !== 'data-modality').map(a => `${a.name}=${a.value}`).sort(), body:[...document.body.attributes].map(a => `${a.name}=${a.value}`).sort(),
  full:document.getElementById('fullBtn')?.getAttribute('aria-pressed') ?? null, ws:document.getElementById('workspace')?.className }));
async function census(p) {
  const cdp = await p.context().newCDPSession(p);
  const count = async expr => { const { result } = await cdp.send('Runtime.evaluate', { expression:expr }); const by = {}; for (const l of (await cdp.send('DOMDebugger.getEventListeners', { objectId:result.objectId })).listeners) by[l.type] = (by[l.type] || 0) + 1;
    if (by.__playwright_global_listeners_check__) for (const t of ['__playwright_global_listeners_check__', 'mousedown', 'mouseup', 'mousemove', 'click', 'dblclick', 'auxclick', 'contextmenu', 'pointerdown', 'pointerup', 'touchstart', 'touchend', 'touchcancel']) if (!--by[t]) delete by[t];   // Playwright's own while it clicks
    return Object.fromEntries(Object.entries(by).sort()) };
  return { win:await count('window'), doc:await count('document'), body:await count('document.body'), ...await p.evaluate(() => ({ canvases:document.querySelectorAll('canvas').length,
    charts:document.querySelectorAll('.tv-lightweight-charts').length, rows:document.querySelectorAll('.ind-row').length, dialogs:[...document.querySelectorAll('[role=dialog]')].filter(d => d.offsetWidth).length })), ...await attrs(p) };
}
/* what every frame shows from now on: the ticker's name, the ticker of the candles, whether a chart is drawn, the panel's rows and place */
const film = p => p.evaluate(() => { const f = window.__film = []; const go = () => { const c = window.__mcChart?.ctx, wl = document.querySelector('#wlView .wl-body');
  f.push({ name:document.getElementById('symText')?.textContent, candles:c?.SYMBOL, chart:!!document.querySelector('#chart canvas')?.clientWidth, rows:wl?.querySelectorAll('tr[data-t]').length ?? -1, top:Math.round(wl?.scrollTop ?? -1), ring:document.querySelector('.ml-switch')?.textContent?.trim() || '' });
  if (window.__film === f) requestAnimationFrame(() => { const m = new MessageChannel(); m.port1.onmessage = go; m.port2.postMessage(0) }) }; go() });   // after the frame's own drawing: what is painted
const filmed = p => p.evaluate(() => { const f = window.__film; window.__film = null; return f });

try {
  /* 1, 2: the Watchlist panel's rows, one after another, the /bundle slow */
  const p = await open(); await p.waitForSelector('#wlView tr[data-t="IHSG"]', { state:'attached' });
  const id = await born(p); slow.ms = 350;
  await p.evaluate(() => { document.querySelector('#wlView .wl-body').scrollTop = 900 }); const top0 = await p.evaluate(() => Math.round(document.querySelector('#wlView .wl-body').scrollTop));
  await film(p); await row(p, 'IHSG'); await p.waitForTimeout(150);
  if (process.argv[2]) await p.screenshot({ path:join(OUT, 'loading.png') });
  await settled(p, 'IHSG'); const f = await filmed(p);
  check('1 a row of the Watchlist panel opens its ticker in place, named in the address and stored', await born(p) === id && new URL(p.url()).searchParams.get('s') === 'IHSG' && await p.evaluate(() => localStorage.getItem('ml.symbol')) === 'IHSG', p.url());
  check('2 the chart in view stays under its own ticker until the new one stands', f.every(x => x.chart && x.name === x.candles) && f.some(x => x.ring === 'Loading IHSG' && x.candles === 'BBRI'), f.filter(x => !(x.chart && x.name === x.candles)).slice(0, 3));
  check('2 the Watchlist panel keeps its rows and its place', top0 > 100 && f.every(x => x.rows === 60 && x.top === top0), { top0, odd:f.filter(x => x.rows !== 60 || x.top !== top0).slice(0, 3) });
  check('2 the chosen row is marked', await p.evaluate(() => document.querySelector('#wlView tr.on')?.dataset.t) === 'IHSG', null);
  slow.ms = 0;
  /* 3: five more picks, then the same as a page loaded on that ticker */
  for (const t of ['BBRI', 'IHSG', 'BBRI', 'IHSG', 'BBRI']) { await search(p, t); await settled(p, t) }
  const again = await born(p), fresh = await open(), A = await census(fresh), B = await census(p);
  check('3 six picks leave the page as a fresh load does', again === id && JSON.stringify(A) === JSON.stringify(B), { fresh:A, switched:B });
  const ctl = async q => { const r = {}; await q.keyboard.press('Control+k'); await q.waitForTimeout(150); r.search = await q.evaluate(() => document.querySelectorAll('.gp-dialog').length); await q.keyboard.press('Escape'); await q.waitForTimeout(100);
    r.closed = await q.evaluate(() => document.querySelectorAll('.gp-dialog').length); await q.click('#evBtn'); await q.waitForTimeout(150); r.events = await q.evaluate(() => !document.getElementById('evPop')?.hidden); await q.keyboard.press('Escape'); return r };
  const ca = await ctl(fresh), cb = await ctl(p); check('3 every control answers once', JSON.stringify(ca) === JSON.stringify(cb) && cb.search === 1 && cb.closed === 0, { fresh:ca, switched:cb });
  await fresh.close();
  await p.click('#fullBtn'); await p.waitForTimeout(200); await search(p, 'IHSG'); await settled(p, 'IHSG'); const sw = await attrs(p); await p.reload(); await settled(p, 'IHSG'); const re = await attrs(p);
  check('3 full screen stays over a pick, as over a reload', sw.full === 'true' && JSON.stringify(sw) === JSON.stringify(re), { switched:sw, reloaded:re });
  await p.close();
  /* 4: the newest choice wins */
  const q = await open(), qid = await born(q); slow.ms = 300;
  await search(q, 'IHSG'); await q.waitForTimeout(60); await q.click('#timeframeGroup button[data-timeframe="W"]'); await settled(q, 'IHSG', 'W');
  check('4 a timeframe pressed while a ticker loads: that ticker on that timeframe', await born(q) === qid && await q.evaluate(() => localStorage.getItem('ml.tf')) === 'W', null);
  await q.click('#timeframeGroup button[data-timeframe="M"]'); await q.waitForTimeout(60); await search(q, 'BBRI'); await settled(q, 'BBRI', 'M');
  check('4 a ticker chosen while a timeframe loads takes that timeframe', await born(q) === qid, null);
  await search(q, 'IHSG'); await q.waitForTimeout(80); await search(q, 'BBRI'); await settled(q, 'BBRI', 'M'); await q.waitForTimeout(500);
  check('4 the ticker in view chosen again while another loads: it stays', await born(q) === qid && await q.evaluate(() => window.__mcChart.ctx.SYMBOL) === 'BBRI' && new URL(q.url()).searchParams.get('s') === 'BBRI', q.url());
  /* 5: a failure ends on that ticker's page, by one reload */
  slow.ms = 0; await q.reload(); await settled(q, 'BBRI', 'M'); const rid = await born(q);   // a page that keeps no load of IHSG
  slow.fail = 1; let loads = 0; q.on('load', () => loads++);
  await search(q, 'IHSG'); await settled(q, 'IHSG', 'M'); await q.waitForTimeout(300);
  check('5 a ticker that could not be read in place opens by one reload', await born(q) !== rid && loads === 1, { loads });
  await q.close();
  /* 6: a drawing made just before the pick */
  const d = await open(), box = await d.locator('#chart').boundingBox(); DRAWINGS.calls.length = 0;
  await d.click('.dr-btn[data-tool="brush"]'); await d.locator('.dr-mi', { hasText:'Brush' }).first().click();
  await d.mouse.move(box.x + 300, box.y + 200); await d.mouse.down(); await d.mouse.move(box.x + 420, box.y + 260, { steps:6 }); await d.mouse.move(box.x + 500, box.y + 240, { steps:6 }); await d.mouse.up(); await d.waitForTimeout(60);
  await d.evaluate(() => window.__mcChart.pick('IHSG')); await settled(d, 'IHSG'); const calls = [...DRAWINGS.calls];
  check('6 a drawing made just before the pick is on the account, written before the new ticker\'s are read', calls.some(c => c.startsWith('PUT BBRI/')) && calls.findIndex(c => c.startsWith('PUT BBRI/')) < calls.findIndex(c => c.startsWith('GET IHSG/')), calls);
  await d.close();
  /* 7: a pop-up of chart 2 is seen after chart 1 was built in place */
  const g = await open({ 'ml.grid':JSON.stringify({ a:'2v', active:0, cells:{ 1:{ s:'IHSG' } }, sync:{} }) });
  const frame = () => g.frames().find(x => x.url().includes('cell=1'));
  const two = await g.waitForFunction(() => document.querySelectorAll('.mc-frame').length, null, { timeout:5000 }).then(() => true, () => false);
  if (two) {
    await frame().waitForFunction(() => window.__mcChart?.ctx?.chart, null, { timeout:15000 }); await g.waitForTimeout(500);
    const popup = async () => { await frame().evaluate(() => document.querySelector('#chart').dispatchEvent(new PointerEvent('pointermove', { bubbles:true }))); await frame().evaluate(() => document.querySelector('#evBtn').click()); await g.waitForTimeout(900);
      const up = await g.evaluate(() => document.querySelector('.mc-frames').classList.contains('up')); await frame().evaluate(() => document.querySelector('#evBtn').click()); await g.waitForTimeout(900);
      return [up, await g.evaluate(() => document.querySelector('.mc-frames').classList.contains('up'))] };
    const before = await popup(); await search(g, 'IHSG'); await settled(g, 'IHSG'); const after = await popup();
    check('7 a pop-up of chart 2 is seen, and seen to close, before and after chart 1 was built in place', JSON.stringify(before) === '[true,false]' && JSON.stringify(after) === '[true,false]', { before, after });
    // a ticker chosen in chart 2 itself is in place too, and the grid keeps it
    const cid = await frame().evaluate(() => window.__born = 5); await frame().evaluate(() => window.__mcChart.pick('BBRI')); await frame().waitForFunction(() => window.__mcChart?.ctx?.SYMBOL === 'BBRI', null, { timeout:15000 }); await g.waitForTimeout(600);
    check('7 a ticker chosen in chart 2 is built in place and kept as the chart\'s own', await frame().evaluate(() => window.__born) === cid && JSON.parse(await g.evaluate(() => localStorage.getItem('ml.grid'))).cells[1].s === 'BBRI', await g.evaluate(() => localStorage.getItem('ml.grid')));
  } else check('7 chart 2 opens', false, await g.evaluate(() => localStorage.getItem('ml.grid')));
  await g.close();
  /* 8: what a build made goes with it. Counted after a garbage collection, on a page with panes, drawings' tools and panels */
  const h = await open({ 'ml.stats.collapsed':'0' }); const hc = await h.context().newCDPSession(h); await hc.send('Performance.enable'); await hc.send('HeapProfiler.enable');
  const held = async () => { for (let i = 0; i < 3; i++) await hc.send('HeapProfiler.collectGarbage'); const x = Object.fromEntries((await hc.send('Performance.getMetrics')).metrics.map(v => [v.name, v.value])); return { nodes:x.Nodes, listeners:x.JSEventListeners, mb:+(x.JSHeapUsedSize / 1e6).toFixed(1) } };
  const round = async () => { for (const [t, tf] of [['IHSG', null], ['BBRI', null], ['BBRI', 'W'], ['BBRI', 'D']]) { if (tf) await h.click(`#timeframeGroup button[data-timeframe="${tf}"]`); else await h.evaluate(t => window.__mcChart.pick(t), t); await settled(h, t, tf) } };
  await round(); const h1 = await held(); await round(); await round(); const h3 = await held();
  check('8 eight more builds leave no element, listener or megabyte behind', h3.nodes <= h1.nodes * 1.05 && h3.listeners <= h1.listeners * 1.05 && h3.mb <= h1.mb + 4, { after4:h1, after12:h3 });
  await h.close();
  /* 9: a ticker that was open in this page */
  const v = await open(), vid = await born(v); await search(v, 'IHSG'); await settled(v, 'IHSG');
  const back = async t => { slow.asked.length = 0; await v.evaluate(() => performance.clearMarks()); await search(v, t);
    await v.waitForFunction(t => window.__mcChart?.ctx?.SYMBOL === t && performance.getEntriesByName('terminal:ticker drawn').length, t, { timeout:12000 });
    return v.evaluate(() => { const at = n => performance.getEntriesByName('terminal:' + n)[0].startTime; return Math.round(at('ticker drawn') - at('ticker click')) }) };
  const rebuilt = () => v.evaluate(() => performance.getEntriesByName('terminal:live candles drawn').length);
  slow.ms = 1500; const took = await back('BBRI'), early = slow.asked.length; await settled(v, 'BBRI'); await v.waitForTimeout(1500);
  check('9 a ticker open before is drawn before the data service answers, and the opening is asked of it once', took < 1200 && early === 0 && slow.asked.filter(t => t === 'BBRI').length === 1 && await rebuilt() === 0 && await born(v) === vid, { took, early, asked:slow.asked });
  slow.ms = 300; slow.answer = async (r, t) => { if (t !== 'IHSG') return null; const res = await r.fetch(), json = await res.json(); json.datasets.price.data_through = '2026-12-17'; await r.fulfill({ response:res, json }); return true };
  await back('IHSG'); await v.waitForFunction(() => performance.getEntriesByName('terminal:live candles drawn').length, null, { timeout:8000 }).catch(() => {}); await v.waitForTimeout(700);
  check('9 a newer publication is built in its place, from that same answer', await rebuilt() === 1 && slow.asked.filter(t => t === 'IHSG').length === 1 && await v.evaluate(() => window.__mcChart.ctx.M.through.price) === '2026-12-17' && await born(v) === vid, { rebuilt:await rebuilt(), asked:slow.asked });
  let no = 1; slow.ms = 0; slow.answer = async (r, t) => { if (t !== 'BBRI' || no-- <= 0) return null; await r.fulfill({ status:403, json:{ error:{ code:'FORBIDDEN', message:'x' } } }); return true };
  await back('BBRI').catch(() => {}); await v.waitForFunction(id => window.__born !== id, vid, { timeout:8000 }).catch(() => {}); await settled(v, 'BBRI');
  check('9 a ticker this account may no longer open starts the page again', await born(v) !== vid, null);
  slow.answer = null; await v.close();
} catch (e) { const last = b.contexts().flatMap(c => c.pages()).at(-1); await last?.screenshot({ path:join(OUT, 'stopped.png') }).catch(() => {}); bad.push(String(e).split('\n').slice(0, 3).join(' ')) }
if (errs.length) bad.push(`page errors: ${errs.slice(0, 3).join(' | ')}`);
console.log(JSON.stringify(R, null, 1)); await b.close(); close();
if (bad.length) { console.error('ticker_switch_check: ' + bad.join('; ')); process.exit(1) }
console.log('ticker_switch_check: pass');
