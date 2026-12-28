// What a page does after it is open, on two sites in pairs: from the press until nothing is asked, written or on its way for 500 ms. Read-only: the
// account's writes are stopped by address, as in first_open.cjs. Every request carries FAR ms (250: a reader in Indonesia) and a 20 Mbit/s line.
// The two accounts carry their own layouts, and a layout with ten heavy indicators is slower than an empty one on any site: LAYOUT=new gives both the
// answer of an account that set nothing, LAYOUT=<site> gives both that site's account's own (kept in this process, never written out).
// Usage: FAR=250 LAYOUT=new node actions.cjs <out.jsonl> <rounds> <sites.json> [page,...]     sites.json: {"beta": {"origin": "...", "state": "<storage state>"}, "live": {...}}
const { chromium } = require('playwright'); const fs = require('fs');
const [out, rounds, sitesFile, only] = process.argv.slice(2), SITES = JSON.parse(fs.readFileSync(sitesFile, 'utf8')), FAR = Number(process.env.FAR || 250);
const WRITES = /\/api\/v1\/(preferences|terminal\/(layouts|drawings|presets)|alerts|watchlist|screener\/(screens|saved)|backtest|auth\/sign)/;
// [what it is called, the words of the control (its label or text, at the start), which of them]; "type:X" picks a ticker in the Terminal
const ACTIONS = {
  overview: [['Market map 5D', '5D', 0], ['Market map 1M', '1M', 0], ['Foreign buy', 'Foreign buy', 0]],
  sector: [['Relative strength tab', 'Relative strength', 0], ['Rotation tab', 'Rotation', 0], ['Pair matrix tab', 'Pair matrix', 0], ['Breadth tab', 'Breadth', 0]],
  screener2: [['Match any (a new screen)', 'Any', 0], ['Another stock beside the list', 'row:2', 0], ['One condition off', 'Use Gap to buy price', 0], ['Sort by 1 day', '1 day', 0]],
  radar: [['Gate Liquid', 'Liquid', 0], ['Level Strict', 'Strict', 0], ['Open a filter', 'Open Heavy foreign', 0]],
  corp_actions: [['Period 1Y', '1Y', 0], ['Period All', 'All', 0], ['Another event', 'row:4', 0]],
  broker_pnl: [['Period 6M', '6M', 0], ['Investor Domestic', 'Domestic', 0], ['Behaviour Add on dip', 'Add on dip', 0], ['Show Underwater', 'Underwater', 0]],
  leaderboard: [['Investor Domestic', 'Domestic', 0], ['Window 5D', '5D', 0], ['Participants tab', 'Participants', 0], ['Nego + Cash tab', 'Nego + Cash', 0]],
  pattern_scan: [['Another pattern', 'row:3', 0], ['Profile Loose', 'Loose', 0], ['Bullish only', 'Bullish', 0]],
  terminal: [['A stock opened first', 'type:TLKM', 0], ['Another stock', 'type:ASII', 0], ['Timeframe 1H', '1 hour', 0], ['Timeframe 15M', '15 minutes', 0], ['Timeframe D', 'Daily', 0], ['The stock before', 'type:TLKM', 0]],
};
let kept = null;   // {preferences, layouts} both sites answer with
async function answers(browser) {
  const L = process.env.LAYOUT || 'new'; if (L === 'new') return { preferences: {}, layouts: '{"layouts":[]}' };
  const c = await browser.newContext({ storageState: SITES[L].state }), o = SITES[L].origin, s = await (await c.request.get(o + '/api/v1/auth/session')).json(), l = await (await c.request.get(o + '/api/v1/terminal/layouts')).text(); await c.close();
  const p = { ...s.preferences.preferences }; for (const k of Object.keys(p)) if (/workspace/.test(k)) delete p[k]; return { preferences: p, layouts: l };
}
async function open(browser, site, tab) {
  kept ||= await answers(browser);
  const ctx = await browser.newContext({ storageState: SITES[site].state, viewport: { width: 1440, height: 900 } }), page = await ctx.newPage(), cdp = await ctx.newCDPSession(page), o = SITES[site].origin;
  const who = await (await ctx.request.get(o + '/api/v1/auth/session')).json(); who.preferences.preferences = kept.preferences;
  await ctx.addInitScript(() => { if (window.top === window && !sessionStorage.getItem('__bench')) { for (const k of Object.keys(localStorage)) if (!/^edge-workspace/.test(k)) localStorage.removeItem(k); sessionStorage.setItem('__bench', '1') } });
  await cdp.send('Network.enable');
  await cdp.send('Fetch.enable', { patterns: ['preferences', 'terminal/layouts', 'terminal/drawings', 'terminal/presets', 'alerts', 'watchlist', 'screener', 'backtest', 'auth/sign', 'auth/session'].map(x => ({ urlPattern: `*/api/v1/${x}*`, requestStage: 'Request' })) });
  const give = (e, text) => cdp.send('Fetch.fulfillRequest', { requestId: e.requestId, responseCode: 200, responseHeaders: [{ name: 'content-type', value: 'application/json' }, { name: 'cache-control', value: 'no-store' }], body: Buffer.from(text).toString('base64') }).catch(() => {});
  cdp.on('Fetch.requestPaused', e => { if (e.request.method === 'GET' && /\/auth\/session$/.test(e.request.url)) return give(e, JSON.stringify(who)); if (e.request.method === 'GET' && /\/terminal\/layouts$/.test(e.request.url)) return give(e, kept.layouts);
    (['GET', 'HEAD', 'OPTIONS'].includes(e.request.method) || !WRITES.test(e.request.url) ? cdp.send('Fetch.continueRequest', { requestId: e.requestId }) : cdp.send('Fetch.failRequest', { requestId: e.requestId, errorReason: 'Aborted' })).catch(() => {}) });
  await cdp.send('Network.emulateNetworkConditions', { offline: false, latency: FAR, downloadThroughput: 20e6 / 8, uploadThroughput: 5e6 / 8 });
  const net = { live: new Map(), last: 0, n: 0, failed: 0 }, stream = u => /\/stream(\?|$)|\/live\/|preferences|auth\/session/.test(u);
  cdp.on('Network.requestWillBeSent', e => { if (!stream(e.request.url) && !/^(data|blob):/.test(e.request.url)) { net.live.set(e.requestId, Date.now()); net.last = Date.now(); net.n++ } });
  const end = e => { if (net.live.delete(e.requestId)) net.last = Date.now() }; cdp.on('Network.loadingFinished', end); cdp.on('Network.loadingFailed', end);
  cdp.on('Network.responseReceived', e => { if (e.response.status >= 400 && !stream(e.response.url)) net.failed++; if (/event-stream/.test(e.response.mimeType)) net.live.delete(e.requestId) });
  await page.goto(`${o}/${tab}`, { waitUntil: 'domcontentloaded', timeout: 45000 });
  const frame = async () => { for (let i = 0; i < 100; i++) { const f = page.frames().find(f => f.url().includes(`/${tab}-app/`)); if (f) return f; await page.waitForTimeout(100) } throw new Error('no frame') };
  const f = await frame(); await f.waitForLoadState('load').catch(() => {});
  await f.evaluate(() => { window.__m = Date.now(); new MutationObserver(() => { window.__m = Date.now() }).observe(document, { childList: true, subtree: true, characterData: true, attributes: true, attributeFilter: ['class', 'style', 'd', 'aria-pressed'] }); window.__lt = 0; new PerformanceObserver(l => { for (const e of l.getEntries()) window.__lt += e.duration }).observe({ entryTypes: ['longtask'] }) });
  const settle = async (t0, cap) => { while (Date.now() - t0 < cap) { const m = await f.evaluate(() => window.__m), pend = [...net.live.values()].filter(t => Date.now() - t < 12000).length, rest = Math.max(m, net.last); if (!pend && Date.now() - rest > 500) return Math.max(0, rest - t0); await page.waitForTimeout(40) } return null };
  await settle(Date.now(), 14000);
  return { ctx, page, f, net, settle };
}
const press = (f, words, nth) => f.evaluate(([w, n]) => { const t = e => (e.getAttribute('aria-label') || e.innerText || '').trim().replace(/\s+/g, ' ');
  if (w.startsWith('row:')) { const r = [...document.querySelectorAll('tbody tr, [role=row], .row')].filter(e => e.offsetParent && e.querySelector('td, [role=gridcell], [role=cell]'))[+w.slice(4)]; if (!r) return 0; const c = r.querySelector('td:nth-child(3), [role=gridcell]:nth-child(3)') || r; const at = Date.now(); c.click(); return at }
  const all = [...document.querySelectorAll('button,[role=tab],[role=button],[role=switch]')].filter(e => e.offsetParent), hit = all.filter(e => t(e) === w), e = (hit.length ? hit : all.filter(e => t(e).startsWith(w)))[n]; if (!e) return 0; const at = Date.now(); e.click(); return at }, [words, nth]);
(async () => {
  const browser = await chromium.launch(), pages = only ? only.split(',') : Object.keys(ACTIONS);
  for (let round = 1; round <= +rounds; round++) for (const tab of pages) for (const site of (round % 2 ? ['beta', 'live'] : ['live', 'beta'])) {
    let s; try { s = await open(browser, site, tab); if (process.env.SHOT) await s.page.screenshot({ path: `${process.env.SHOT}-${site}-${tab}.png` }) } catch (e) { fs.appendFileSync(out, JSON.stringify({ round, tab, site, error: String(e.message).slice(0, 120) }) + '\n'); continue }
    for (const [name, words, nth] of ACTIONS[tab]) {
      const n0 = s.net.n, x0 = s.net.failed; await s.f.evaluate(() => { window.__lt = 0 }); let t0 = 0;
      try {
        if (words.startsWith('type:')) { await press(s.f, 'Change symbol', 0); await s.page.waitForTimeout(350); await s.page.keyboard.type(words.slice(5), { delay: 25 }); await s.page.waitForTimeout(500); t0 = Date.now(); await s.page.keyboard.press('Enter') }
        else t0 = await press(s.f, words, nth);
        const ms = t0 ? await s.settle(t0, 15000) : null, lt = await s.f.evaluate(() => Math.round(window.__lt));
        fs.appendFileSync(out, JSON.stringify({ round, tab, site, name, ms, req: s.net.n - n0, failed: s.net.failed - x0, long: lt, ...(t0 ? {} : { error: 'no control' }) }) + '\n');
      } catch (e) { fs.appendFileSync(out, JSON.stringify({ round, tab, site, name, error: String(e.message).slice(0, 120) }) + '\n') }
      await s.page.waitForTimeout(250);
    }
    await s.ctx.close();
  }
  await browser.close();
})().catch(e => { console.error(String(e).slice(0, 400)); process.exit(1) });
