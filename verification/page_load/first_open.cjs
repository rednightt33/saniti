// First opening of a page in a new EDGE tab, on the beta, read-only: from the press on the page's button of the new tab page until the page is
// shown (the shell's cover gone) and complete (no request on its way, nothing changing for 700 ms). A browser started anew for every run:
// "warm" keeps its disk cache from an earlier visit (a person who opened EDGE before), "cold" has none (first visit, or after a deploy).
const { chromium } = require('playwright'); const fs = require('fs'), os = require('os'), path = require('path');
// EDGE_STATE: a Playwright storage state of a signed-in session (kept outside Git); EDGE_OUT: a folder for the browser profiles
const B = process.env.EDGE_SITE || 'https://edge-bff-dev.up.railway.app', OUT = process.env.EDGE_OUT || os.tmpdir() + '/';
const state = JSON.parse(fs.readFileSync(process.env.EDGE_STATE, 'utf8')), store = state.origins[0].localStorage;
const WRITES = /\/api\/v1\/(preferences|terminal\/(layouts|drawings|presets)|alerts|watchlist|screener\/(screens|saved)|backtest|auth\/sign)/;
const INIT = `(() => { window.__mut = Date.now(); window.__long = 0; const start = () => { try { new MutationObserver(() => { window.__mut = Date.now() }).observe(document.documentElement, { childList:true, subtree:true, characterData:true, attributes:true }) } catch {} };
  if (document.documentElement) start(); else document.addEventListener('readystatechange', start, { once:true });
  try { new PerformanceObserver(l => { for (const e of l.getEntries()) window.__long += e.duration }).observe({ entryTypes:['longtask'] }) } catch {} })()`;
async function run(key, cond, dir, far = 0) {
  const ctx = await chromium.launchPersistentContext(dir, { viewport: { width: 1440, height: 900 }, args: ['--disable-background-networking'] });
  try {
    await ctx.addCookies(state.cookies); await ctx.addInitScript(INIT);
    const page = ctx.pages()[0] || await ctx.newPage();
    await page.goto(B + '/version'); // KEEP: a browser used before keeps what the pages wrote in it (what an indicator costs, the open layout as read); only the tabs go back to the start
    await page.evaluate(([kv, keep]) => { sessionStorage.clear(); if (!keep) localStorage.clear(); for (const { name, value } of kv) if (!keep || /^edge-workspace/.test(name)) localStorage.setItem(name, value) }, [store, !!process.env.KEEP && cond === 'warm']);
    const cdp = await ctx.newCDPSession(page); await cdp.send('Network.enable');
    // the account's writes are stopped here, by address only, so the browser's cache stays in use (a Playwright route turns it off)
    await cdp.send('Fetch.enable', { patterns: ['preferences', 'terminal/layouts', 'terminal/drawings', 'terminal/presets', 'alerts', 'watchlist', 'screener', 'backtest', 'auth/sign'].map(x => ({ urlPattern: `*/api/v1/${x}*`, requestStage: 'Request' })) });
    cdp.on('Fetch.requestPaused', e => { (['GET', 'HEAD', 'OPTIONS'].includes(e.request.method) || !WRITES.test(e.request.url) ? cdp.send('Fetch.continueRequest', { requestId: e.requestId }) : cdp.send('Fetch.failRequest', { requestId: e.requestId, errorReason: 'Aborted' })).catch(() => {}) });
    // `far`: ms added to every request, the way to a server in San Francisco from Indonesia (about 180 ms a round trip, here about 100 are there already), on a 20 Mbit/s line
    if (far) await cdp.send('Network.emulateNetworkConditions', { offline: false, latency: far, downloadThroughput: 20e6 / 8, uploadThroughput: 5e6 / 8 });
    const reqs = new Map(); let off = null, last = Date.now();
    const SHELL = /\/api\/v1\/(preferences|auth\/session)/, note = u => { if (!SHELL.test(u)) last = Date.now() };
    const wall = ts => Math.round((ts + off) * 1000);
    cdp.on('Network.requestWillBeSent', e => { if (off === null) off = e.wallTime - e.timestamp; reqs.set(e.requestId, { url: e.request.url, m: e.request.method, type: e.type, t0: wall(e.timestamp) }); note(e.request.url) });
    cdp.on('Network.responseReceived', e => { const r = reqs.get(e.requestId); if (r) { r.status = e.response.status; r.cache = !!e.response.fromDiskCache || !!e.response.fromPrefetchCache; r.mime = e.response.mimeType; r.cc = (e.response.headers['cache-control'] || e.response.headers['Cache-Control'] || '').slice(0, 40); r.ttfb = wall(e.timestamp) } });
    cdp.on('Network.requestServedFromCache', e => { const r = reqs.get(e.requestId); if (r) r.cache = true });
    cdp.on('Network.loadingFinished', e => { const r = reqs.get(e.requestId); if (r) { r.t1 = wall(e.timestamp); r.bytes = e.encodedDataLength; note(r.url) } });
    cdp.on('Network.loadingFailed', e => { const r = reqs.get(e.requestId); if (r) { r.t1 = wall(e.timestamp); r.failed = true; note(r.url) } });
    const stream = r => r.type === 'EventSource' || r.type === 'WebSocket' || /text\/event-stream/.test(r.mime || '') || /\/stream(\?|$)|\/live\b/.test(r.url);
    const pending = () => [...reqs.values()].filter(r => r.t1 === undefined && !stream(r) && !SHELL.test(r.url) && !/worker/i.test(r.url) && Date.now() - r.t0 < 15000).length;
    const quiet = async (ms, cap) => { const t = Date.now(); while (Date.now() - t < cap) { if (!pending() && Date.now() - last > ms) return true; await page.waitForTimeout(50) } return false };
    await page.goto(B + (process.env.START || '/')); await page.waitForSelector('.edge-ws[data-ws="on"] .ws-tab', { timeout: 30000 }); await quiet(1000, 25000);
    await page.click('.ws-add'); await page.waitForSelector('.ws-ntp .ws-pgc'); await quiet(800, 8000);
    if (key === '?') return { keys: await page.evaluate(() => [...document.querySelectorAll('.ws-ntp .ws-pgc')].map(b => [b.dataset.pick, b.textContent.trim()])) };
    // NOAHEAD: the same browser without the page's kept reads (UD647), so the page asks them itself as before: the other half of a pair
    if (process.env.NOAHEAD) await page.evaluate(() => localStorage.removeItem('ml.open.ask'));
    const before = new Set(reqs.keys());
    const t0 = await page.evaluate(k => { const b = document.querySelector('.ws-ntp .ws-pgc[data-pick="' + k + '"]'); if (!b) return 0; const t = Date.now(); b.click(); return t }, key);
    if (!t0) return { key, cond, error: 'no button' };
    const look = () => page.evaluate(() => { const seen = e => !!e && e.getBoundingClientRect().width > 0 && getComputedStyle(e).visibility !== 'hidden', card = [...document.querySelectorAll('.locked-tab')].find(seen); if (card) return { frame: true, cover: false, ready: 'complete', text: card.innerText.length + 200, mut: window.__mut, long: 0, nodes: 0 }; const f = document.querySelector('.ws-frame.on') || [...document.querySelectorAll('iframe.terminal-frame')].find(seen), cover = document.querySelector('.ws-load'); let d = null; try { d = f && f.contentDocument } catch {}
      const w = f && f.contentWindow; if (d && d.documentElement && !d.__seen) { d.__seen = true; w.__mut = Date.now(); new MutationObserver(() => { w.__mut = Date.now() }).observe(d.documentElement, { childList:true, subtree:true, characterData:true, attributes:true }) }
      return { frame: !!f, cover: !!cover && !cover.hidden, ready: d ? d.readyState : '', text: d && d.body ? d.body.innerText.length : 0, mut: (w && w.__mut) || 0, long: Math.round((w && w.__long) || 0), nodes: d ? d.getElementsByTagName('*').length : 0 } }).catch(() => null);
    let shown = null, text = null, done = null, l = null; const cap = Date.now() + 14000;
    while (Date.now() < cap) { l = await look(); const now = Date.now();
      if (l && l.frame && !l.cover && l.ready !== 'loading' && l.text > 40 && shown === null) shown = now - t0;
      if (l && l.frame && l.text > 200 && text === null) text = now - t0;
      const lastWork = Math.max(last, l ? l.mut : 0);
      if (shown !== null && l.ready === 'complete' && !pending() && now - lastWork > 700) { done = lastWork - t0; break }
      await page.waitForTimeout(40) }
    const mine = [...reqs.entries()].filter(([id]) => !before.has(id)).map(([, r]) => r).filter(r => !/^data:|^blob:/.test(r.url) && !SHELL.test(r.url));
    const short = u => u.replace(B, '').replace(/\?.*$/, '').replace(/[0-9a-f]{16,}/g, '#').slice(0, 70);
    const net = mine.filter(r => !r.cache && !r.failed && r.t1), kind = r => /\.js$/.test(r.url.split('?')[0]) ? 'js' : /\.css$/.test(r.url.split('?')[0]) ? 'css' : /\/api\//.test(r.url) ? 'api' : /\.(woff2?|png|svg|jpg|webp)$/.test(r.url.split('?')[0]) || /logo/.test(r.url) ? 'asset' : 'html';
    const by = {}; for (const r of net) { const k = kind(r); by[k] = by[k] || { n: 0, kb: 0 }; by[k].n++; by[k].kb += (r.bytes || 0) / 1024 } for (const k in by) by[k].kb = Math.round(by[k].kb);
    return { key, cond, shown, text, done, long: l && l.long, nodes: l && l.nodes, req: mine.length, cached: mine.filter(r => r.cache).length, by,
      slow: mine.filter(r => r.t1 && !stream(r)).sort((a, b) => (b.t1 - b.t0) - (a.t1 - a.t0)).slice(0, 6).map(r => [short(r.url), r.t0 - t0, r.t1 - r.t0, Math.round((r.bytes || 0) / 1024), r.cache ? 'cache' : kind(r), r.cc || '']),
      all: mine.filter(r => r.t1 && !stream(r)).sort((a, b) => a.t0 - b.t0).map(r => [short(r.url), r.t0 - t0, r.t1 - t0, Math.round((r.bytes || 0) / 1024), r.cache ? 'cache' : kind(r)]), lastMut: l ? l.mut - t0 : null, stuck: [...reqs.values()].filter(r => r.t1 === undefined && !stream(r) && !SHELL.test(r.url)).map(r => [short(r.url), r.type, r.t0 - t0]).slice(0, 5),
      lastReq: mine.filter(r => r.t1 && !stream(r)).sort((a, b) => b.t1 - a.t1).slice(0, 3).map(r => [short(r.url), r.t1 - t0]) };
  } catch (e) { return { key, cond, error: String(e.message).slice(0, 200) } } finally { await ctx.close().catch(() => {}) }
}
(async () => {
  const [, , out, reps, ...keys] = process.argv; const warm = OUT + 'profile';
  if (out === 'keys') { const got = await run('?', 'cold', fs.mkdtempSync(path.join(os.tmpdir(), 'edge-'))); console.log(JSON.stringify(got)); return }
  const far = Number(process.env.FAR || 0), tag = far ? 'far' : 'near';
  for (let rep = 0; rep < Number(reps); rep++) for (const key of keys) for (const cond of (process.env.KEEP ? ['warm'] : ['warm', 'cold'])) {
    const kept = warm + '-' + key;
    if (cond === 'warm' && !fs.existsSync(kept)) { fs.mkdirSync(kept, { recursive: true }); await run(key, 'prime', kept) }   // an earlier visit of this page
    const dir = cond === 'warm' ? kept : fs.mkdtempSync(path.join(os.tmpdir(), 'edge-'));
    const r = await run(key, cond, dir, far); fs.appendFileSync(out, JSON.stringify({ rep, net: tag, ahead: process.env.NOAHEAD ? 0 : 1, ...r }) + '\n'); console.log(rep, tag, key, cond, r.shown, r.done, r.cached + '/' + r.req, r.error || '');
    if (cond === 'cold') fs.rmSync(dir, { recursive: true, force: true }) }
})();
