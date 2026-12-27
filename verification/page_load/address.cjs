// A page opened from its address by each kind of reader: the first time in a browser (nothing kept) and again. From the navigation until the first words
// stand, and until nothing is asked or drawn for 700 ms (the live site asks who is signed in once more after the page stands: not waited for). Read-only: the account's writes are stopped by address.
// Usage: FAR=250 node address.cjs <out.jsonl> <rounds> <readers.json> <path,...>    readers.json: {"beta": {"origin", "state"}, "visitor": {"origin"}, ...}
const { chromium } = require('playwright'); const fs = require('fs');
const [out, rounds, file, paths] = process.argv.slice(2), R = JSON.parse(fs.readFileSync(file, 'utf8')), FAR = Number(process.env.FAR || 250);
const WRITES = /\/api\/v1\/(preferences|terminal\/(layouts|drawings|presets)|alerts|watchlist|screener\/(screens|saved)|auth\/sign)/;
async function visit(page, cdp, url, net) {
  net.live.clear(); net.last = Date.now(); net.n = 0; net.kb = 0; net.bad = 0; const t0 = Date.now(); page.goto(url, { waitUntil: 'commit' }).catch(() => {});
  let words = null; while (Date.now() - t0 < 25000) {
    const l = await page.evaluate(() => { const seen = e => !!e && e.getBoundingClientRect().width > 0 && getComputedStyle(e).visibility !== 'hidden', f = document.querySelector('.ws-frame.on') || [...document.querySelectorAll('iframe')].find(seen); let d = null; try { d = f && f.contentDocument } catch {}
      if (d && d.documentElement && !d.__seen) { d.__seen = 1; new MutationObserver(() => { window.__mut = Date.now() }).observe(d.documentElement, { childList: true, subtree: true, characterData: true }) }
      const c = document.querySelector('.ws-load'), card = [...document.querySelectorAll('.locked-tab')].find(seen); return { text: card ? 999 : d && d.body ? d.body.innerText.length : 0, cover: !!c && !c.hidden, mut: window.__mut || 0 } }).catch(() => null);
    const now = Date.now(); if (l && l.text > 200 && !l.cover && words === null) words = now - t0;
    const pend = [...net.live.values()].filter(t => now - t < 12000).length, rest = Math.max(l ? l.mut : 0, net.last); if (words !== null && !pend && now - rest > 700) return { words, done: rest - t0 };
    await page.waitForTimeout(30) } return { words, done: null } }
(async () => {
  const b = await chromium.launch();
  for (let r = 1; r <= +rounds; r++) for (const p of paths.split(',')) for (const who of r % 2 ? Object.keys(R) : Object.keys(R).reverse()) {
    const ctx = await b.newContext({ ...(R[who].state ? { storageState: R[who].state } : {}), viewport: { width: 1440, height: 900 } }), page = await ctx.newPage(), cdp = await ctx.newCDPSession(page);
    await ctx.addInitScript(() => { window.__mut = Date.now(); const go = () => new MutationObserver(() => { window.__mut = Date.now() }).observe(document.documentElement, { childList: true, subtree: true, characterData: true }); document.documentElement ? go() : document.addEventListener('readystatechange', go, { once: true }) });
    await cdp.send('Network.enable'); await cdp.send('Fetch.enable', { patterns: ['preferences', 'terminal/layouts', 'terminal/drawings', 'alerts', 'watchlist', 'screener', 'auth/sign'].map(x => ({ urlPattern: `*/api/v1/${x}*` })) });
    cdp.on('Fetch.requestPaused', e => { (['GET', 'HEAD', 'OPTIONS'].includes(e.request.method) || !WRITES.test(e.request.url) ? cdp.send('Fetch.continueRequest', { requestId: e.requestId }) : cdp.send('Fetch.failRequest', { requestId: e.requestId, errorReason: 'Aborted' })).catch(() => {}) });
    await cdp.send('Network.emulateNetworkConditions', { offline: false, latency: FAR, downloadThroughput: 20e6 / 8, uploadThroughput: 5e6 / 8 });
    const net = { live: new Map(), last: 0, n: 0, kb: 0, bad: 0 }, skip = u => /\/stream(\?|$)|\/live\/|preferences|auth\/session/.test(u) || /^(data|blob):/.test(u);
    cdp.on('Network.requestWillBeSent', e => { if (!skip(e.request.url)) { net.live.set(e.requestId, Date.now()); net.last = Date.now(); net.n++ } });
    cdp.on('Network.loadingFinished', e => { net.kb += (e.encodedDataLength || 0) / 1024; if (net.live.delete(e.requestId)) net.last = Date.now() }); cdp.on('Network.loadingFailed', e => { if (net.live.delete(e.requestId)) net.last = Date.now() });
    cdp.on('Network.responseReceived', e => { if (/event-stream/.test(e.response.mimeType)) net.live.delete(e.requestId); if (e.response.status >= 400) net.bad++ });
    for (const cond of ['first', 'again']) { const v = await visit(page, cdp, `${R[who].origin}/${p}`, net).catch(e => ({ error: String(e.message).slice(0, 100) })); fs.appendFileSync(out, JSON.stringify({ round: r, path: p, who, cond, ...v, req: net.n, kb: Math.round(net.kb), bad: net.bad }) + '\n'); await page.waitForTimeout(400) }
    await ctx.close();
  } await b.close();
  const G = {}; for (const l of fs.readFileSync(out, 'utf8').trim().split('\n').map(JSON.parse)) (G[[l.path, l.cond, l.who].join(' ')] ||= []).push(l); const med = v => { v = v.filter(x => x != null).sort((a, b) => a - b); return v.length ? v[Math.floor(v.length / 2)] : null };
  for (const [k, g] of Object.entries(G).sort()) console.log(k.padEnd(32), 'words', med(g.map(x => x.words)), 'complete', med(g.map(x => x.done)), 'most', Math.max(...g.map(x => x.done || 99999)), 'requests', med(g.map(x => x.req)), 'KB', med(g.map(x => x.kb)), 'refused', med(g.map(x => x.bad)), 'n', g.length);
})().catch(e => { console.error(String(e).slice(0, 300)); process.exit(1) });
