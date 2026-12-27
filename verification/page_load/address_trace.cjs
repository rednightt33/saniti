// The requests of one opening from an address, in order, with when each left and ended: what a page waits for in a row.
// Usage: FAR=250 node address_trace.cjs <readers.json> <reader,...> <path> [first|again]
const { chromium } = require('playwright'); const fs = require('fs');
const [file, who, path, cond = 'again'] = process.argv.slice(2), R = JSON.parse(fs.readFileSync(file, 'utf8')), FAR = Number(process.env.FAR || 250);
(async () => { const b = await chromium.launch();
  for (const w of who.split(',')) { const ctx = await b.newContext({ ...(R[w].state ? { storageState: R[w].state } : {}), viewport: { width: 1440, height: 900 } }), page = await ctx.newPage(), cdp = await ctx.newCDPSession(page); await cdp.send('Network.enable');
    await cdp.send('Network.emulateNetworkConditions', { offline: false, latency: FAR, downloadThroughput: 20e6 / 8, uploadThroughput: 5e6 / 8 });
    let reqs = new Map(), w0 = null; cdp.on('Network.requestWillBeSent', e => { if (w0 === null) w0 = e.timestamp; if (!/^(data|blob):/.test(e.request.url)) reqs.set(e.requestId, { u: e.request.url.replace(R[w].origin, '').replace(/\?.*/, m => m.slice(0, 26)).slice(0, 78), m: e.request.method, a: e.timestamp, by: (e.initiator.url || e.initiator.stack?.callFrames?.[0]?.url || e.initiator.type || '').split('/').pop().slice(0, 28) }) });
    cdp.on('Network.requestServedFromCache', e => { const r = reqs.get(e.requestId); if (r) r.c = 1 }); cdp.on('Network.responseReceived', e => { const r = reqs.get(e.requestId); if (r) { r.s = e.response.status; r.h = e.timestamp; if (e.response.fromDiskCache || e.response.fromPrefetchCache) r.c = 1 } });
    cdp.on('Network.loadingFinished', e => { const r = reqs.get(e.requestId); if (r) { r.b = e.timestamp; r.k = Math.round(e.encodedDataLength / 1024) } });
    await page.goto(`${R[w].origin}/${path}`); await page.waitForTimeout(6000);
    if (cond === 'again') { reqs = new Map(); w0 = null; await page.goto(`${R[w].origin}/${path}`); await page.waitForTimeout(5000) }
    console.log('==', w, path, cond); for (const r of [...reqs.values()].filter(r => !r.c).sort((x, y) => x.a - y.a)) console.log(String(Math.round((r.a - w0) * 1000)).padStart(6), String(r.b ? Math.round((r.b - w0) * 1000) : '-').padStart(6), r.s || '-', String(r.k ?? '-').padStart(5), r.m, r.u, '<-', r.by);
    await ctx.close() } await b.close() })().catch(e => { console.error(String(e).slice(0, 300)); process.exit(1) });
