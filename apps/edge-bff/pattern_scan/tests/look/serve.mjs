/* EXEC-CHART-PATTERNS F3, tests only: a local server for the look check. It serves the production build
   (../static/pattern_scan-app, `npm run build`) at /pattern_scan-app/, the fonts, a session answer and edge-bff's Pattern
   Scan routes as verification/pattern_scan/CONTRACT.md section 3 writes them, on the made-up market of
   tests/fixture/make.mjs: POST /api/pattern-scan/v1/scan (202 running with its progress for `polls` reads of its key, then
   200 done; a screen already made answers 200 at once), GET /scan/{key}; the chart's candles as terminal-api gives them
   (CP70 B): POST /api/terminal/v1/bundle (the price pack of a 1D chart, the intraday parts of 15m, 1h and 4h with the
   exchange's offset) and the files it names (/__files/<sha256>, gzip JSON with their sha256 and size). GET /__set?<k>=<v>
   changes the server's behaviour for the next requests: fail=1 (every Pattern Scan route 503), polls=<n>, unavailable=15m
   or 15m,1h (a publication without those timeframes: a screen that asks one is refused 400 TIMEFRAME_UNAVAILABLE with
   edge-bff's details {timeframes, served}, CP76), lost=1 (the next poll 404s once, as after a worker restart),
   barsfail=1 (the bundle 503), barsdelay=<ms> (the bundle answers late), locked=intraday|price (that dataset locked for the
   plan), stored=0 (GET /stored answers none: nothing stored yet; by default it answers the results of the timeframes asked,
   as edge-bff does once the scheduled scans stored them, CP56, PS-R12: the page opens with them and screens on Screen
   only), stale=<tf> (that timeframe's stored scan is not of the newest data: `fresh` false). /__asks counts the requests
   (`stored`: the timeframes each GET /stored asked, PS-R14). */
import { packCandles, packFrom } from '../../../shared/candle-pack.ts';
import { createHash } from 'node:crypto';
import { createServer } from 'node:http';
import { existsSync, readFileSync } from 'node:fs';
import { gzipSync } from 'node:zlib';
import { extname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { build } from '../fixture/make.mjs';

const here = fileURLToPath(new URL('.', import.meta.url)), app = join(here, '..', '..');
const TYPES = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.woff2': 'font/woff2', '.svg': 'image/svg+xml' };
export function serve(o = {}) {
  const dist = join(app, '..', 'static', 'pattern_scan-app'), fonts = join(app, '..', 'static', 'fonts');
  if (!existsSync(join(dist, 'index.html'))) throw new Error('serve: run `npm run build` first');
  const M = build({ stocks: o.stocks ?? 900, held: o.held });
  /** edge-bff's shares of a running scan (CP246): the timeframes finish one after the other, 1D first, 15m last */
  const shares = (tfs, p) => { const o = ['1D', '4h', '1h', '15m'].filter(t => tfs.includes(t)), q = p * o.length; return Object.fromEntries(o.map((t, i) => [t, i < Math.floor(q) ? 1 : +Math.min(0.99, Math.max(0.04, q * 0.7 - i * 0.55)).toFixed(3)])) };
  const cfg = { fail: false, polls: 2, unavailable: '', lost: false, barsfail: false, barsdelay: 0, locked: '', stored: true, stale: '', packs: true, packdelay: 0 };
  const asks = { scan: 0, poll: 0, bars: 0, packs: [], bodies: [], bundles: [], stored: [], storedProf: [] };
  /* the published files: a stock's bars of a timeframe as the publisher writes them (1D: d,o,h,l,c,v; intraday: t the bar's
     open in UTC seconds), gzip JSON, by their sha256 */
  const files = new Map(), OFFSET = 7 * 3600;
  const fileOf = (tk, tf) => {
    const b = M.bars(tk, tf); if (!b) return null;
    const t = b.t.map(k => (tf === '1D' ? k : Date.UTC(+k.slice(0, 4), +k.slice(5, 7) - 1, +k.slice(8, 10), +k.slice(11, 13), +k.slice(14, 16)) / 1000 - OFFSET));
    const doc = { columns: [tf === '1D' ? 'd' : 't', 'o', 'h', 'l', 'c', 'v'], [tf === '1D' ? 'd' : 't']: t, o: b.o, h: b.h, l: b.l, c: b.c, v: b.v };
    const bytes = gzipSync(Buffer.from(JSON.stringify(doc))), sha = createHash('sha256').update(bytes).digest('hex');
    files.set(sha, bytes);
    return { url: `/__files/${sha}.json.gz`, sha256: sha, bytes: bytes.length };
  };
  const scans = new Map();          // key -> { tfs, profile, left }
  const done = new Set();           // the screens already made (the worker's cache)
  const keyOf = (tfs, p) => Buffer.from(`${[...tfs].sort().join(',')}|${p}`).toString('hex');
  return new Promise(ok => {
    const srv = createServer(async (req, res) => {
      const u = new URL(req.url, 'http://x'), p = u.pathname;
      const send = (c, t, b) => { res.writeHead(c, { 'content-type': t }); res.end(b) }, json = (c, b) => send(c, 'application/json', JSON.stringify(b));
      const err = (c, code, message, field) => json(c, { error: { code, field: field ?? null, message } });
      if (p === '/__set') { for (const [k, v] of u.searchParams) cfg[k] = v === '1' ? true : v === '0' ? false : /^\d+$/.test(v) ? +v : v; if (u.searchParams.has('reset')) { done.clear(); scans.clear() } return json(200, { cfg, asks }) }
      if (p === '/__asks') return json(200, asks);
      if (p.startsWith('/__files/')) { const f = files.get(p.slice(9).replace('.json.gz', '')); return f ? send(200, 'application/octet-stream', f) : send(404, 'text/plain', '') }
      if (p.startsWith('/fonts/')) { const f = join(fonts, p.slice(7)); return existsSync(f) ? send(200, TYPES[extname(f)] || 'text/css', readFileSync(f)) : send(404, 'text/plain', '') }
      if (p.startsWith('/favicon')) return send(200, 'image/svg+xml', '<svg xmlns="http://www.w3.org/2000/svg"/>');
      if (p === '/api/v1/auth/session') return json(200, { authenticated: true, login: 'look', owner_key: 'u_look', csrf_token: 'csrf-look', capabilities: {}, username: 'look', access: { capabilities: ['*'] } });
      if (p.startsWith('/api/pattern-scan/') && cfg.fail) return err(503, 'PATTERN_SCAN_UNAVAILABLE', 'The pattern scan service did not answer. Try again in a minute; nothing on this page changed.');
      if (req.method === 'POST' && p === '/api/pattern-scan/v1/scan') {
        let body = ''; for await (const c of req) body += c;
        if (req.headers['x-csrf-token'] !== 'csrf-look') return err(403, 'CSRF_INVALID', 'The page\'s session token is out of date. Reload the page and try again.');
        const d = JSON.parse(body || '{}'), tfs = d.timeframes || [], prof = d.profile || 'strict'; asks.scan++; asks.bodies.push(d);
        if (!Array.isArray(tfs) || !tfs.length || tfs.some(t => !['1D', '4h', '1h', '15m'].includes(t))) return err(400, 'INVALID_INPUT', 'Choose 1 to 4 of the timeframes 1D, 4h, 1h and 15m.', 'timeframes');
        // edge-bff's refusal before the worker (app/pattern_scan.py start_scan): the timeframes not served and the ones that are
        const na = String(cfg.unavailable || '').split(',').filter(Boolean), off = tfs.filter(t => na.includes(t)), served = ['1D', '4h', '1h', '15m'].filter(t => !na.includes(t));
        if (off.length) return json(400, { error: { code: 'TIMEFRAME_UNAVAILABLE', field: 'timeframes', message: `This publication does not serve the ${off.join(', ')} bars; choose among ${served.join(', ')}.`, details: { timeframes: off, served } } });
        const key = keyOf(tfs, prof);
        if (done.has(key)) return json(200, { state: 'done', key, result: M.result(tfs, prof) });
        if (!scans.has(key)) scans.set(key, { tfs, prof, left: cfg.polls });
        return json(202, { state: 'running', key, progress: 0.05, timeframes: shares(tfs, 0.05) });
      }
      const sm = p.match(/^\/api\/pattern-scan\/v1\/scan\/([0-9a-f]+)$/);
      if (sm) {
        asks.poll++;
        if (cfg.lost) { cfg.lost = false; scans.delete(sm[1]); return err(404, 'NOT_FOUND', 'This screen is no longer known. Screen again.') }
        const s = scans.get(sm[1]); if (!s) return err(404, 'NOT_FOUND', 'This screen is no longer known. Screen again.');
        if (s.left > 0) { s.left--; const p = 0.4 + 0.5 * (1 - s.left / Math.max(1, cfg.polls)); return json(202, { state: 'running', key: sm[1], progress: p, timeframes: shares(s.tfs, p) }) }
        done.add(sm[1]); return json(200, { state: 'done', key: sm[1], result: M.result(s.tfs, s.prof) });
      }
      // CP70 B: the chart's candles from the stock's published files (terminal-api's /bundle, relayed by edge-bff)
      if (req.method === 'POST' && p === '/api/terminal/v1/bundle') {
        let body = ''; for await (const c of req) body += c;
        if (req.headers['x-csrf-token'] !== 'csrf-look') return err(403, 'CSRF_INVALID', 'The page\'s session token is out of date. Reload the page and try again.');
        const d = JSON.parse(body || '{}'), tk = d.ticker || '', tf = d.timeframe || '1D'; asks.bars++; asks.bundles.push(d);
        if (cfg.barsdelay) await new Promise(r => setTimeout(r, cfg.barsdelay));
        if (cfg.barsfail) return err(503, 'TERMINAL_UNAVAILABLE', 'The terminal data service did not answer. Try again in a minute.');
        if (!M.stocks.some(s => s.tk === tk)) return err(404, 'NOT_FOUND', `${tk} is not published.`, 'ticker');
        const datasets = {};
        if ((d.datasets || []).includes('price')) datasets.price = cfg.locked === 'price' ? { locked: true, capability: 'terminal.dataset:price' } : { data_through: '2026-12-14', files: [fileOf(tk, '1D')].filter(Boolean).map(f => ({ ...f, year: null, pack: 'price' })) };
        if (d.timeframe) datasets.intraday = cfg.locked === 'intraday' ? { timeframe: tf, locked: true, capability: 'terminal.dataset:intraday' }
          : { timeframe: tf, utc_offset_seconds: OFFSET, timezone: 'Asia/Jakarta', files: [fileOf(tk, tf)].filter(Boolean).map(f => ({ ...f, year: null, part: 'current' })) };
        return json(200, { ticker: tk, kind: 'equity', datasets, timeframes: {} });
      }
      // CP241: the candles kept since the scan, of the stocks asked (packs=0: none kept, a scan before them; packdelay=<ms>)
      if (p === '/api/pattern-scan/v1/candles') {
        const prof = u.searchParams.get('profile'), want = ['15m', '1h', '4h', '1D'].map(tf => [tf, (u.searchParams.get(tf) || '').split(',').filter(Boolean)]).filter(x => x[1].length); asks.packs.push({ prof, tickers: want.flatMap(([tf, t]) => t.map(x => `${tf}:${x}`)) });
        if (cfg.packdelay) await new Promise(r => setTimeout(r, cfg.packdelay));
        if (cfg.packs === 'fail') return err(503, 'PATTERN_SCAN_UNAVAILABLE', 'The pattern scan service did not answer.');
        const candles = {}; if (cfg.packs) for (const [tf, tks] of want) { const by = new Map(), out = candles[tf] = {}; for (const x of M.result([tf], prof).patterns) by.set(x.ticker, [...(by.get(x.ticker) || []), x]);
          for (const t of tks) { const b = by.has(t) && M.bars(t, tf); if (!b) continue; const at = new Map(b.t.map((k, i) => [k, i])), n = b.t.length;
            const spans = by.get(t).map(x => { const xs = [x.t_start, ...x.anchors.map(a => a.t)].map(k => at.get(k)).filter(i => i !== undefined); return xs.length ? [Math.min(...xs), Math.max(...xs)] : [n - 1, n - 1] }), pk = packCandles(b.t, b.o, b.h, b.l, b.c, packFrom(spans, n)); if (pk) out[t] = pk } }
        return json(200, { profile: prof, versions: Object.fromEntries(want.map(([tf]) => [tf, M.result([tf], prof).timeframes[tf].data_version]).filter(x => x[1])), candles });
      }
      // CP56: the stored results of the timeframes asked (each with its `fresh`), or none (stored=0: before any scan is stored)
      if (p === '/api/pattern-scan/v1/stored') {
        const tfs = (u.searchParams.get('timeframes') || '').split(',').filter(Boolean), prof = u.searchParams.get('profile') || 'strict'; asks.stored.push(tfs); asks.storedProf.push(prof);
        if (cfg.stored) return json(200, { state: 'done', key: keyOf(tfs, prof), result: M.result(tfs, prof), stored: Object.fromEntries(tfs.map(t => [t, { fresh: t !== cfg.stale }])) });
        return json(200, { state: 'none', key: null, stored: {}, message: 'No scan of these timeframes is stored yet; press Screen to scan them.' });
      }
      if (p === '/api/terminal/v1/reference/logos') return err(404, 'NOT_FOUND', 'no logos here');
      if (p.startsWith('/pattern_scan-app/')) { let f = join(dist, p.slice(18) || 'index.html'); if (!existsSync(f) || f.endsWith('/')) f = join(dist, 'index.html'); return send(200, TYPES[extname(f)] || 'application/octet-stream', readFileSync(f)) }
      send(404, 'text/plain', '');
    }).listen(o.port ?? 0, () => ok({ srv, base: `http://localhost:${srv.address().port}/pattern_scan-app/`, origin: `http://localhost:${srv.address().port}`, M }));
  });
}
if (process.argv[1] && fileURLToPath(import.meta.url) === process.argv[1]) {
  const s = await serve({ port: +(process.env.PORT || 4318) });
  console.log(`serving ${s.base}`);
}
