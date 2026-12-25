// When the shell's ring over a starting page goes, against when the page has drawn (ERRORS M1146), read inside the page by
// observers, not by polling from outside: a poll waits while the page draws and reads the ring late. One page opened again in a
// kept browser profile on the deployed site, the account's writes stopped; a full timeline, or one line with SHORT=1.
//   EDGE_STATE=<signed-in storage state, outside Git> [FAR=250] [SHORT=1] [OLD=<an edge-workspace.js>] node ring_trace.cjs corp_actions <profile folder>
// OLD: another build of the shell's tabs code answered in place of the site's (the before, or a candidate, on the real page);
// alternate the versions in one run and take several openings: whether the answers come before the page's script varies.
const { chromium } = require('playwright'); const fs = require('fs');
const B = process.env.EDGE_SITE || 'https://edge-bff-dev.up.railway.app', state = JSON.parse(fs.readFileSync(process.env.EDGE_STATE, 'utf8')), store = state.origins[0].localStorage;
const WRITES = /\/api\/v1\/(preferences|terminal\/(layouts|drawings|presets)|alerts|watchlist|screener\/(screens|saved)|backtest|auth\/sign)/;
(async () => { const key = process.argv[2], dir = process.argv[3], far = Number(process.env.FAR ?? 250);
  const ctx = await chromium.launchPersistentContext(dir, { viewport:{ width:1440, height:900 }, args:['--disable-background-networking'] });
  await ctx.addCookies(state.cookies); const page = ctx.pages()[0] || await ctx.newPage();
  await page.goto(B + '/version'); await page.evaluate(kv => { sessionStorage.clear(); for (const { name, value } of kv) if (/^edge-workspace/.test(name)) localStorage.setItem(name, value) }, store);
  let old = 0; const cdp = await ctx.newCDPSession(page);
  await cdp.send('Fetch.enable', { patterns:['preferences', 'terminal/layouts', 'terminal/drawings', 'terminal/presets', 'alerts', 'watchlist', 'screener', 'backtest', 'auth/sign'].map(x => ({ urlPattern:`*/api/v1/${x}*`, requestStage:'Request' })).concat(process.env.OLD ? [{ urlPattern:'*edge-workspace.js*', requestStage:'Request' }] : []) });
  cdp.on('Fetch.requestPaused', e => { if (/edge-workspace\.js/.test(e.request.url)) { old++; return cdp.send('Fetch.fulfillRequest', { requestId:e.requestId, responseCode:200, responseHeaders:[{ name:'Content-Type', value:'text/javascript' }], body:fs.readFileSync(process.env.OLD).toString('base64') }).catch(() => {}) } (['GET', 'HEAD', 'OPTIONS'].includes(e.request.method) || !WRITES.test(e.request.url) ? cdp.send('Fetch.continueRequest', { requestId:e.requestId }) : cdp.send('Fetch.failRequest', { requestId:e.requestId, errorReason:'Aborted' })).catch(() => {}) });
    await page.goto(B + '/'); await page.waitForSelector('.edge-ws[data-ws="on"] .ws-tab', { timeout:30000 }); await page.waitForTimeout(2500);
  await cdp.send('Network.enable'); if (far) await cdp.send('Network.emulateNetworkConditions', { offline:false, latency:far, downloadThroughput:20e6 / 8, uploadThroughput:5e6 / 8 });
  await page.click('.ws-add'); await page.waitForSelector('.ws-ntp .ws-pgc'); await page.waitForTimeout(800);
  const out = await page.evaluate(k => new Promise(done => {
    const t0 = performance.now(), at = () => Math.round(performance.now() - t0), log = [], ring = document.querySelector('.ws-load'); let was = {}, raf = 0, gap = 0, last = performance.now();
    new MutationObserver(() => log.push([at(), 'ring ' + (ring.hidden ? 'gone' : 'on')])).observe(ring, { attributes:true, attributeFilter:['hidden'] });
    try { new PerformanceObserver(l => { for (const e of l.getEntries()) log.push([Math.round(e.startTime - t0), 'long task ' + Math.round(e.duration) + ' ms ' + (e.attribution?.[0]?.containerType || '')]) }).observe({ entryTypes:['longtask'] }) } catch {}
    const tick = () => { raf++; const now = performance.now(); if (now - last > 60) log.push([at(), 'top frame gap ' + Math.round(now - last) + ' ms']); last = now;
      const f = document.querySelector('.ws-frame.on'), d = f && f.contentDocument, w = f && f.contentWindow;
      if (d && w && w.location.href !== 'about:blank') {
        if (!w.__r) { w.__r = 1; log.push([at(), 'page document seen, ' + d.readyState]); d.addEventListener('DOMContentLoaded', () => log.push([at(), 'DOMContentLoaded'])); w.addEventListener('load', () => log.push([at(), 'load']));
          const wr = () => { if ((w.__n = (w.__n || 0) + 1) < 60) { log.push([at(), 'frame rAF ' + w.__n]); w.requestAnimationFrame(wr) } }; w.requestAnimationFrame(wr) }
        const n = d.body ? d.body.innerText.length : 0; if (was.rs !== d.readyState) { was.rs = d.readyState; log.push([at(), 'readyState ' + d.readyState]) } if (n > 200 && !was.t) { was.t = 1; log.push([at(), 'text ' + n]) } }
      if (at() < 2600) requestAnimationFrame(tick); else done(log.sort((a, b) => a[0] - b[0])) };
    document.querySelector('.ws-ntp .ws-pgc[data-pick="' + k + '"]').click(); requestAnimationFrame(tick) }), key);
  if (process.env.SHORT) { const g = w => out.find(x => x[1].startsWith(w))?.[0]; console.log(key, (process.env.OLD ? require('path').basename(process.env.OLD) + ' x' + old : 'as deployed'), 'ring gone', out.filter(x => x[1] === 'ring gone').at(-1)?.[0], '| parsed', g('DOMContentLoaded'), '| load', g('load'), '| text', g('text')); await ctx.close(); return }
  console.log(key, 'ahead', await page.evaluate(() => document.querySelector('.ws-frame.on').src.includes('ahead'))); for (const [t, w] of out) console.log(String(t).padStart(6), w);
  await ctx.close() })();
