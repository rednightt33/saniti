/* The stand-in for EDGE, terminal-api and the bucket that serves the built Terminal page with exported rows (shared by
   look_check2.mjs; look_check.mjs keeps its own copy). serve(DATA, TICKER) -> { origin, close } */
import { createServer } from 'node:http';
import { createHash } from 'node:crypto';
import { gzipSync } from 'node:zlib';
import { readFile } from 'node:fs/promises';
import { existsSync, readFileSync, readdirSync } from 'node:fs';
import { extname, join, normalize } from 'node:path';
import { fileURLToPath } from 'node:url';
import { assetShelf } from './asset_shelf.mjs';

/* ERRORS M1001: a folder without the rows a check reads left the page without a price, and the check waited 30 s for a menu
   that could not open. A check that needs more than TICKER's prices names its files here before it starts. */
export function needFiles(DATA, files) {
  const none = files.filter(f => !existsSync(join(DATA, f)));
  if (none.length) throw new Error(`no ${none.join(', ')} in ${DATA}: give the folder of the exported rows (the DATA argument or $LOOK_DATA; real rows stay out of Git)`);
}
export async function serve(DATA, TICKER) {
  needFiles(DATA, [`px_${TICKER}.json`]);
  const brokerCodes = [...new Set((JSON.parse(existsSync(join(DATA, `bk_${TICKER}.json`)) ? readFileSync(join(DATA, `bk_${TICKER}.json`), 'utf8') : '{"rows":[]}').rows).map(r => r[1]))].sort();
  /* TERMINAL_BUILD (EXEC-PINE-INDICATORS checkers): another built Terminal folder laid out as static/terminal-app, e.g. a
     copy of static/ whose terminal-app holds the lab build's index.html with its lab/ assets (the lab items offline) */
  const BUILD = process.env.TERMINAL_BUILD ? join(process.env.TERMINAL_BUILD, '/') : fileURLToPath(new URL('../../../apps/edge-bff/static/terminal-app/', import.meta.url));
  const TYPES = { '.html':'text/html', '.js':'text/javascript', '.css':'text/css', '.svg':'image/svg+xml' };
  const sha = b => createHash('sha256').update(b).digest('hex');
  const gz = doc => gzipSync(Buffer.from(JSON.stringify(doc)));
  const load = n => existsSync(join(DATA, n)) ? JSON.parse(readFileSync(join(DATA, n), 'utf8')).rows : null;
  const columnar = (rows, cols) => Object.fromEntries(cols.map((c, k) => [c, rows.map(r => r[k])]));

  function pricePack(t) {
    const rows = load(`px_${t}.json`); if (!rows) return null;
    const doc = { schema_version:1, dataset:'price-pack', ticker:t, columns:['d', 'o', 'h', 'l', 'c', 'v'], ...columnar(rows, ['d', 'o', 'h', 'l', 'c', 'v']) };
    return { body:gz(doc), through:rows.at(-1)[0], rows:rows.length };
  }
  function brokerYears(t) {
    const rows = load(`bk_${t}.json`); if (!rows) return [];
    const years = [...new Set(rows.map(r => r[0].slice(0, 4)))];
    return years.map(y => { const yr = rows.filter(r => r[0].startsWith(y));
      const data = yr.map(r => [r[0], r[1], r[2], r[3], r[4], r[5], r[6], r[7], r[9] == null ? null : +r[9], r[10] == null ? null : +r[10]]);
      const doc = { schema_version:1, dataset:'broker', ticker:t, year:+y, columns:['d', 'b', 'i', 'm', 'bv', 'sv', 'bl', 'sl', 'bf', 'sf'],
        ...columnar(data, ['d', 'b', 'i', 'm', 'bv', 'sv', 'bl', 'sl', 'bf', 'sf']), gap:[...new Set(yr.filter(r => r[8]).map(r => `${r[0]}|${r[3]}`))].map(s => s.split('|')) };
      return { year:+y, body:gz(doc), rows:yr.length, through:yr.at(-1)[0] } });
  }
  const NAMES = { BBRI:'Bank Rakyat Indonesia', BBCA:'Bank Central Asia' };   // the served ticker is listed whichever it is
  /* LOOK_LIST = n: n made-up rows more in the ticker list (ZA00, ZA01 ...: names and sectors only, no file), so a check of the
     search measures a list of the real size (PAGE_PERFORMANCE.md: measured at the real data size) */
  const MORE = Array.from({ length:+process.env.LOOK_LIST || 0 }, (_, k) => [`Z${String.fromCharCode(65 + Math.floor(k / 100) % 26)}${String(k % 100).padStart(2, '0')}`, `PT Made Up ${k + 1} Tbk`, ['Energy', 'Financials', 'Technology', 'Industrials'][k % 4]]);
  /* the other stocks the folder holds prices of (px_<TICKER>.json): a check of one stock after another needs two */
  const OTHERS = existsSync(DATA) ? readdirSync(DATA).map(f => /^px_([A-Z0-9]{1,12})\.json$/.exec(f)?.[1]).filter(t => t && t !== TICKER && t !== 'IHSG').sort() : [];
  const TICKERS = gz({ columns:['ticker', 'name', 'type', 'sector'], ticker:[TICKER, 'IHSG', ...OTHERS, ...MORE.map(m => m[0])], name:[NAMES[TICKER] || TICKER, 'Composite Index', ...OTHERS.map(t => NAMES[t] || t), ...MORE.map(m => m[1])],
    type:['stock', 'index', ...OTHERS.map(() => 'stock'), ...MORE.map(() => 'stock')], sector:['Finance', null, ...OTHERS.map(() => 'Finance'), ...MORE.map(m => m[2])] });

  /* UD185: the brokers' class when DATA holds brokers.json ([code, name, class] rows of IDX_Broker_Profile, read-only), so
     the Institutional vs Retail section and FL34 have their lists offline; without it every broker is unclassified */
  const PROFILE = existsSync(join(DATA, 'brokers.json')) ? new Map(JSON.parse(readFileSync(join(DATA, 'brokers.json'), 'utf8')).map(r => [r[0], r])) : new Map();
  const REFS = { tickers:TICKERS, brokers:gz({ columns:['code', 'name', 'type', 'classification'], code:brokerCodes, name:brokerCodes.map(c => PROFILE.get(c)?.[1] || `${c} Sekuritas`),  // UD166: a name per code (the code lists show it)
    type:brokerCodes.map(() => 'Domestic'), classification:brokerCodes.map(c => PROFILE.get(c)?.[2] ?? null) }),
    logos:gz({ columns:['ticker', 'sha256'], ticker:[], sha256:[] }),
    /* LOOK_BONDS=1: two government bonds in the lists (names only, no file), so the search has the market "Fixed income" beside
       the others (its longest name); without it the route answers 404, as before, and a page lists no bond */
    ...(process.env.LOOK_BONDS ? { fixed_income:gz({ columns:['ticker', 'name', 'country'], ticker:['ID10Y', 'US10Y'], name:['Indonesia 10 Year Government Bonds', 'United States 10 Year Government Bonds'], country:['Indonesia', 'United States'] }) } : {}) };

  const files = new Map(); let origin = '';
  const LAYOUTS = { rows:new Map(), calls:[], tick:0 }, PRESETS = { rows:new Map(), calls:[], tick:0 }, DRAWINGS = { rows:new Map(), calls:[], down:false };
  /* 3e (the Terminal's lock prompts): LOCK.on answers the session with a principal that holds only the served ticker
     (terminal.tickers), and /bundle with broker and events locked, as the guest plan's are on the live site */
  const LOCK = { on:false };
  const FAIL = { path:null };                               // ERRORS M1406: the bucket files that answer 500 while it is a RegExp (/trade_flow/)
  const ALGO = { as:null, locked:false, none:false };       // FUTURE_PLAN EDGE-ALGO-FLOW (the /bundle algo answer)
  /* EXEC-SYNC-15DES step 3 (multi-chart by right): WHO.access answers the session as an account that holds exactly that
     access ({ capabilities, limits }); WHO.guest answers it 401 and GET /api/v1/auth/guest with that access, as a visitor
     without an account is answered on the live site (apps/edge-bff/app/main.py get_guest). Both null: the answers below.
     WHO.locked names data sets /bundle answers as locked for that principal, as terminal-api does for a plan without
     them (`intraday`: an asked timeframe is {locked, capability terminal.dataset:intraday} and carries no files) */
  const WHO = { access:null, guest:null, locked:[] };
  /* EXEC-CRYPTO-PAGES T2: the asset shelf (asset_shelf.mjs: made-up assets of two classes, or real rows of DATA). SHELF.on
     answers the session as the beta's owner (`*`: the data set `assets` is a lab item) and serves the lists `assets` and
     `asset_logos` and an asset's /bundle; off, they are refused as terminal-api refuses a caller without the data set (403,
     capability terminal.dataset:assets), which is what every account gets on the live site */
  const SHELF = { on:false, ...assetShelf(DATA, { sha, gz, columnar }), asked:[] };
  const NO_ASSETS = { error:{ code:'FORBIDDEN', message:'This plan does not hold the data set assets.', details:{ capability:'terminal.dataset:assets' } } };
  const ASSET_CODE = /^[A-Z][A-Z0-9]{1,11}:[A-Z0-9]{1,12}$/;
  /* EXEC-IDX-REDIS-PILOT tahap 1 (1.5, live_check.mjs): LIVE.on answers the session as the beta's owner (`*`: the live
     prices are a lab item, UD215) and serves a stand-in of edge-bff's live stream GET /api/v1/live/bars
     (apps/edge-bff/app/live_prices.py): a snapshot of LIVE.bars of the asked timeframe and tickers from `since`, then what
     LIVE.push sends. LIVE.drop() ends every stream (the page connects again and takes a new snapshot); LIVE.worker false
     says the worker is not writing. Off, the stream answers 404 as the live site does. */
  const LIVE = { on:false, bars:[], delay:600, worker:true, streams:new Set(), requests:[],
    keep(b) { const k = LIVE.bars.findIndex(x => x.tf === b.tf && x.t === b.t && x.b === b.b); if (k >= 0) LIVE.bars[k] = b; else LIVE.bars.push(b) },
    push(list) {
      list.forEach(LIVE.keep);
      for (const st of LIVE.streams) { const mine = list.filter(b => b.tf === st.tf && st.tickers.includes(b.t));
        if (mine.length) st.res.write(`event: bars\nid: ${Math.max(...mine.map(b => b.seq))}\ndata: ${JSON.stringify(mine)}\n\n`) }
    },
    drop() { for (const st of LIVE.streams) st.res.end(); LIVE.streams.clear() } };
  const server = createServer(async (req, res) => {
    const url = new URL(req.url, 'http://x'), path = decodeURIComponent(url.pathname);
    const json = (o, status = 200) => { res.writeHead(status, { 'Content-Type':'application/json' }); res.end(JSON.stringify(o)) };
    if (path === '/api/v1/auth/session' && WHO.guest) return json({ error:{ code:'UNAUTHENTICATED', message:'Sign in to continue.' } }, 401);
    if (path === '/api/v1/auth/guest') return WHO.guest ? json({ authenticated:false, visitor:true, login:'', owner_key:null, csrf_token:'', username:null,
      access:{ version:'look-guest', owner_key:null, ...WHO.guest } }) : json({ error:{ code:'NOT_FOUND', message:'Not found' } }, 404);
    if (path === '/api/v1/auth/session' && WHO.access) return json({ csrf_token:'t', login:'look', access:{ version:'look-who', ...WHO.access } });
    if (path === '/api/v1/auth/session' && (LIVE.on || SHELF.on)) return json({ csrf_token:'t', login:'look', access:{ capabilities:['*'], version:LIVE.on ? 'look-live' : 'look-assets' } });
    if (path === '/api/v1/live/bars') {
      if (!LIVE.on) return json({ error:{ code:'NOT_FOUND', message:'Not found' } }, 404);
      const tf = url.searchParams.get('tf'), tickers = (url.searchParams.get('tickers') || '').split(',').filter(Boolean);
      const since = +url.searchParams.get('since') || 0;
      LIVE.requests.push({ tf, tickers, since });
      res.writeHead(200, { 'Content-Type':'text/event-stream', 'Cache-Control':'no-store' });
      const st = { res, tf, tickers }; LIVE.streams.add(st); req.on('close', () => LIVE.streams.delete(st));
      const bars = LIVE.bars.filter(b => b.tf === tf && tickers.includes(b.t) && b.b >= since);
      const delay = Object.fromEntries(tickers.map(t => [t, bars.some(b => b.t === t) ? (ASSET_CODE.test(t) ? 0 : LIVE.delay) : null]));   // an asset's feed is real time
      res.write(`retry: 2000\n\nevent: snapshot\ndata: ${JSON.stringify({ tf, since, bars, delay_s:delay, worker:LIVE.worker, live:LIVE.worker, generation:1 })}\n\n`);
      return;
    }
    if (path === '/api/v1/auth/session') return json(LOCK.on ? { csrf_token:'t', login:'look', access:{ capabilities:['terminal.view', 'terminal.tickers', 'terminal.dataset'],
      limits:{ 'terminal.tickers':[TICKER] }, version:'look-locked' } } : { csrf_token:'t', login:'look' });
    /* EXEC-TERMINAL-LAYOUTS: an in-memory stand-in of edge-bff's /api/v1/terminal/layouts (apps/edge-bff/app/layouts.py):
       revision, conflicts, names unique, opened order; writes need the CSRF header. EXEC-TERMINAL-MULTICHART step 1.5: a
       layout's grid as the beta keeps it (a save without `grid` leaves it, null clears it; the list carries none) */
    /* EXEC-DRAW-PANES: an in-memory stand-in of /api/v1/terminal/drawings (apps/edge-bff/app/drawings.py): sets per
       ticker and place, revisions, the ticker and set rules; DRAWINGS.down = true answers 503 DRAWINGS_NOT_READY */
    const drw = path.match(/^\/api\/v1\/terminal\/drawings(?:\/([^/]+)\/([^/]+))?$/);
    if (drw) {
      const [, t, sid] = drw, err = (code, status, extra = {}) => json({ error:{ code, message:code, ...extra } }, status);
      if (DRAWINGS.down) return err('DRAWINGS_NOT_READY', 503);
      if (req.method !== 'GET' && req.headers['x-csrf-token'] !== 't') return err('CSRF', 403);
      let body = {}; if (req.method === 'PUT') { let x = ''; for await (const c of req) x += c; body = JSON.parse(x || '{}') }
      DRAWINGS.calls.push(`${req.method} ${t || url.searchParams.get('ticker')}/${sid || ''}`);
      const code = x => /^[A-Z0-9]{1,12}$/.test(x) || ASSET_CODE.test(x);          // catalog/instrument_codes.json: an IDX code or an asset's
      if (!t) { const tk = url.searchParams.get('ticker') || ''; if (!code(tk)) return err('INVALID_INPUT', 422, { field:'ticker' });
        return json({ sets:[...DRAWINGS.rows.values()].filter(r => r.ticker === tk).sort((a, b) => a.set_id < b.set_id ? -1 : 1), limits:{ set_bytes:100000, sets:5000 } }) }
      if (!code(t)) return err('INVALID_INPUT', 422, { field:'ticker' });
      if (!/^(chart|flow|pane_[0-9a-f]{16})$/.test(sid)) return err('INVALID_INPUT', 422, { field:'set_id' });
      const key = `${t}/${sid}`, row = DRAWINGS.rows.get(key), now = new Date().toISOString();
      if (req.method === 'DELETE') { if (!row) return err('NOT_FOUND', 404); DRAWINGS.rows.delete(key); res.writeHead(204); return res.end() }
      if (!Array.isArray(body.drawings)) return err('INVALID_INPUT', 422, { field:'drawings' });
      if (JSON.stringify(body.drawings).length > 100000) return err('LIMIT_EXCEEDED', 422, { field:'drawings', message:'The drawings of one place are at most 100,000 bytes.' });
      if (body.revision == null) { if (row) return err('REVISION_CONFLICT', 409, { details:{ revision:row.revision } });
        const r = { ticker:t, set_id:sid, drawings:body.drawings, schema_version:1, revision:1, created_at:now, updated_at:now }; DRAWINGS.rows.set(key, r); return json(r, 201) }
      if (!row) return err('NOT_FOUND', 404);
      if (row.revision !== body.revision) return err('REVISION_CONFLICT', 409, { details:{ revision:row.revision } });
      Object.assign(row, { drawings:body.drawings, revision:row.revision + 1, updated_at:now }); return json(row);
    }
    /* EXEC-IND-PRESETS: an in-memory stand-in of /api/v1/terminal/presets (apps/edge-bff/app/presets.py) */
    const pre = path.match(/^\/api\/v1\/terminal\/presets(?:\/(ipr_[0-9a-f]{32}))?$/);
    if (pre) {
      const id = pre[1], err = (code, status, extra = {}) => json({ error:{ code, message:code, ...extra } }, status);
      if (req.method !== 'GET' && req.headers['x-csrf-token'] !== 't') return err('CSRF', 403);
      let body = {}; if (req.method === 'PUT' || req.method === 'PATCH') { let t = ''; for await (const c of req) t += c; body = JSON.parse(t || '{}') }
      const now = new Date(Date.now() + PRESETS.tick++).toISOString(), row = id && PRESETS.rows.get(id);
      PRESETS.calls.push(`${req.method} ${id || ''}`.trim());
      if (!id) return json({ presets:[...PRESETS.rows.values()].sort((a, b) => Number(b.favorite) - Number(a.favorite) || (a.used_at < b.used_at ? 1 : -1)), limit:100 });
      if (req.method === 'DELETE') { if (!row) return err('NOT_FOUND', 404); PRESETS.rows.delete(id); res.writeHead(204); return res.end() }
      if (req.method === 'PATCH') { if (!row) return err('NOT_FOUND', 404); if (body.favorite !== undefined) row.favorite = body.favorite; if (body.used) row.used_at = now; return json(row) }
      const name = String(body.name || '').trim();
      if (body.revision != null && row && row.revision !== body.revision) return err('REVISION_CONFLICT', 409, { details:{ revision:row.revision } });
      if ([...PRESETS.rows.values()].some(r => r.name === name && r.preset_id !== id)) return err('NAME_TAKEN', 409, { field:'name', message:'Another preset has this name: choose another name.' });
      if (body.revision == null) { if (row) return err('REVISION_CONFLICT', 409);
        const r = { preset_id:id, name, def_id:body.def_id, config:body.config, summary:body.summary || '', schema_version:1, favorite:false, revision:1, created_at:now, updated_at:now, used_at:now };
        PRESETS.rows.set(id, r); return json(r, 201) }
      if (!row) return err('NOT_FOUND', 404);
      Object.assign(row, { name, def_id:body.def_id, config:body.config, summary:body.summary || '', revision:row.revision + 1, updated_at:now, used_at:now }); return json(row);
    }
    const lay = path.match(/^\/api\/v1\/terminal\/layouts(?:\/(lay_[0-9a-f]{32}))?$/);
    if (lay) {
      const id = lay[1], meta = r => { const { state, grid, ...m } = r; return m }, err = (code, status, extra = {}) => json({ error:{ code, message:code, ...extra } }, status);
      if (req.method !== 'GET' && req.headers['x-csrf-token'] !== 't') return err('CSRF', 403);
      let body = {}; if (req.method === 'PUT' || req.method === 'PATCH') { let t = ''; for await (const c of req) t += c; body = JSON.parse(t || '{}') }
      const now = new Date(Date.now() + LAYOUTS.tick++).toISOString(), row = id && LAYOUTS.rows.get(id);
      LAYOUTS.calls.push(`${req.method} ${id || ''}`.trim());
      if (!id) return json({ layouts:[...LAYOUTS.rows.values()].sort((a, b) => a.opened_at < b.opened_at ? 1 : -1).map(meta), limit:50 });
      if (req.method === 'GET') return row ? json(row) : err('NOT_FOUND', 404);
      if (req.method === 'DELETE') { if (!row) return err('NOT_FOUND', 404); LAYOUTS.rows.delete(id); res.writeHead(204); return res.end() }
      if (req.method === 'PATCH') { if (!row) return err('NOT_FOUND', 404); if (body.favorite !== undefined) row.favorite = body.favorite; if (body.opened) row.opened_at = now; return json(meta(row)) }
      const name = String(body.name || '').trim();
      if ([...LAYOUTS.rows.values()].some(r => r.name === name && r.layout_id !== id)) return err('NAME_TAKEN', 409, { field:'name', message:'Another layout has this name: choose another name.' });
      if (body.revision == null) { if (row) return err('REVISION_CONFLICT', 409, { details:{ revision:row.revision } });
        const r = { layout_id:id, name, summary:body.summary || '', schema_version:1, favorite:false, revision:1, created_at:now, updated_at:now, opened_at:now, state:body.state, grid:body.grid ?? null };
        LAYOUTS.rows.set(id, r); return json(r, 201) }
      if (!row) return err('NOT_FOUND', 404);
      if (row.revision !== body.revision) return err('REVISION_CONFLICT', 409, { details:{ revision:row.revision } });
      Object.assign(row, { name, state:body.state, summary:body.summary || '', revision:row.revision + 1, updated_at:now, opened_at:now, ...('grid' in body ? { grid:body.grid } : {}) }); return json(row);
    }
    /* a reference list's announcement: its own route's answer, and the same inside a /bundle that asks for it (UD601) */
    /* a list of the asset shelf beside a ticker's files: announced to a holder, {unavailable} to anyone else (terminal-api
       bundled_references), whose own route then refuses it */
    const refOf = name => { const shelf = SHELF.refs[name], body = shelf ? (SHELF.on ? shelf : null) : REFS[name]; if (!body) return null;
      const key = `/bucket/${shelf ? 'assets/' : ''}ref/${name}`; files.set(key, body); return { url:origin + key, sha256:sha(body), bytes:body.length, rows:1 } };
    const ref = path.match(/^\/api\/terminal\/v1\/reference\/(\w+)$/);
    if (ref && SHELF.refs[ref[1]]) { SHELF.asked.push(`reference ${ref[1]}`); if (!SHELF.on) return json(NO_ASSETS, 403) }
    if (ref && refOf(ref[1])) return json(refOf(ref[1]));
    if (path === '/api/terminal/v1/bundle' && req.method === 'POST') {
      let body = ''; for await (const c of req) body += c;
      const { ticker, datasets, timeframe, algo, references } = JSON.parse(body), out = {};
      if (ASSET_CODE.test(ticker)) { SHELF.asked.push(`bundle ${ticker}${timeframe ? ' ' + timeframe : ''}`); if (!SHELF.on) return json(NO_ASSETS, 403);
        const answer = SHELF.bundle(ticker, datasets, timeframe, files, origin);
        return answer ? json({ ...answer, ...(references?.length ? { references:Object.fromEntries(references.map(n => [n, refOf(n) || { unavailable:true }])) } : {}) })
          : json({ error:{ code:'NOT_FOUND', message:`${ticker} is not published.` } }, 404) }
      /* FUTURE_PLAN EDGE-ALGO-FLOW: with "algo": true, the ticker's EDGE algo parts from algo_<TICKER>_recent.json and
         _older.json in DATA (the publisher's documents: edge_algo.py parts), as terminal-api answers them (datasets.algo).
         ALGO.as serves another ticker's parts (a stock whose pick is not ok), ALGO.locked the lab lock, ALGO.none no file */
      if (algo) {
        const t = ALGO.as || ticker, doc = n => existsSync(join(DATA, `algo_${t}_${n}.json`)) ? JSON.parse(readFileSync(join(DATA, `algo_${t}_${n}.json`), 'utf8')) : null;
        const recent = ALGO.none ? null : doc('recent'), older = recent && doc('older');
        if (ALGO.locked) out.algo = { locked:true, capability:'terminal.edge_algo', reason:"EDGE algo is a lab feature: the administrator's beta only, until it is released" };
        else if (!recent) out.algo = { rule:null, through:null, from:null, status:null, files:[] };
        else out.algo = { rule:recent.rule, through:recent.through, from:recent.part.from, status:recent.status, files:[['recent', recent], ['older', older]].filter(([, d]) => d)
          .map(([part, d]) => { const b = gz(d), key = `/bucket/algo/${t}/${part}`; files.set(key, b); return { part, url:origin + key, sha256:sha(b), bytes:b.length, rows:d.days.d.length } }) };
      }
      /* EXEC-TERMINAL-SESSION-TOGGLE: intraday bars from ix_<TICKER>_<tf>.json (rows [t UTC seconds, o, h, l, c, v]),
         as terminal-api answers them (datasets.intraday and the ticker's timeframes), so the look check and the
         timeframe timing run on an intraday chart */
      const tfs = {};
      for (const tf of ['5m', '15m', '1h', '4h']) { const rows = load(`ix_${ticker}_${tf}.json`);
        if (rows?.length) tfs[tf] = { first:new Date(rows[0][0] * 1000).toISOString().slice(0, 10), last:new Date(rows.at(-1)[0] * 1000).toISOString().slice(0, 10), rows:rows.length, bars_per_year:{ '5m':16017, '15m':5652, '1h':1766, '4h':504 }[tf] } }
      if (timeframe && WHO.locked.includes('intraday')) out.intraday = { timeframe, locked:true, capability:'terminal.dataset:intraday' };
      else if (timeframe && tfs[timeframe]) {
        const rows = load(`ix_${ticker}_${timeframe}.json`), doc = { schema_version:1, dataset:'intraday', ticker, timeframe, columns:['t', 'o', 'h', 'l', 'c', 'v'], ...columnar(rows, ['t', 'o', 'h', 'l', 'c', 'v']) };
        const b = gz(doc), key = `/bucket/intraday/${ticker}/${timeframe}`; files.set(key, b);
        out.intraday = { utc_offset_seconds:25200, bars_per_year:tfs[timeframe].bars_per_year, first:tfs[timeframe].first, last:tfs[timeframe].last,
          files:[{ part:'all', url:origin + key, sha256:sha(b), bytes:b.length, rows:rows.length }] };
      }
      for (const d of datasets) {
        if ((LOCK.on && (d === 'broker' || d === 'events')) || WHO.locked.includes(d)) { out[d] = { locked:true, capability:`terminal.dataset:${d}` }; continue }
        if (d === 'price') { const p = pricePack(ticker); if (!p) { out[d] = { files:[], data_through:null }; continue }
          const key = `/bucket/price/${ticker}`; files.set(key, p.body);
          out[d] = { data_through:p.through, first_year:2025, files:[{ pack:'price', url:origin + key, sha256:sha(p.body), bytes:p.body.length, rows:p.rows }] }; continue }
        if (d === 'broker') { const ys = brokerYears(ticker); if (!ys.length) { out[d] = { files:[], data_through:null }; continue }
          out[d] = { data_through:ys.at(-1).through, first_year:ys[0].year, files:ys.map(y => { const key = `/bucket/broker/${ticker}/${y.year}`; files.set(key, y.body);
            return { year:y.year, url:origin + key, sha256:sha(y.body), bytes:y.body.length, rows:y.rows } }) }; continue }
        /* EXEC-TRADE-FLOW-IND: the ticker's trade flow from tfd_<TICKER>.json (rows [d, bv, sv, bl, sl, bf, sf]), as yearly
           files of the dataset trade_flow (the publisher's trade_flow.py doc); none without the file */
        if (d === 'trade_flow') { const rows = load(`tfd_${ticker}.json`); if (!rows?.length) { out[d] = { files:[], data_through:null }; continue }
          const years = [...new Set(rows.map(r => r[0].slice(0, 4)))];
          out[d] = { data_through:rows.at(-1)[0], first_year:+years[0], files:years.map(y => { const yr = rows.filter(r => r[0].startsWith(y)), cols = ['d', 'bv', 'sv', 'bl', 'sl', 'bf', 'sf'];
            const b = gz({ schema_version:1, dataset:'trade_flow', ticker, year:+y, columns:cols, ...columnar(yr, cols) }), key = `/bucket/trade_flow/${ticker}/${y}`; files.set(key, b);
            return { year:+y, url:origin + key, sha256:sha(b), bytes:b.length, rows:yr.length } }) }; continue }
        /* ERRORS M1402: the ticker's events document as it is published (evdoc_<TICKER>.json, its `basis` block with it) */
        if (d === 'events' && existsSync(join(DATA, `evdoc_${ticker}.json`))) { const doc = JSON.parse(readFileSync(join(DATA, `evdoc_${ticker}.json`), 'utf8')), b = gz(doc), key = `/bucket/events/${ticker}`; files.set(key, b);
          out[d] = { data_through:doc.d?.at(-1) ?? null, files:[{ url:origin + key, sha256:sha(b), bytes:b.length, rows:doc.d?.length ?? 0 }] }; continue }
        out[d] = { files:[], data_through:null };
      }
      return json({ ticker, datasets:out, ...(Object.keys(tfs).length ? { timeframes:tfs } : {}), expires_in_seconds:120,
        ...(references?.length ? { references:Object.fromEntries(references.map(n => [n, refOf(n) || { unavailable:true }])) } : {}) });
    }
    if (path.startsWith('/api/terminal/v1/logo/')) { const svg = SHELF.on ? SHELF.logo(path.slice('/api/terminal/v1/logo/'.length)) : null;
      if (svg) { res.writeHead(200, { 'Content-Type':'image/svg+xml', 'Cache-Control':'private, max-age=604800' }); return res.end(svg) }
      return json({ error:'no_logo' }, 404) }
    if (files.has(path) && FAIL.path?.test(path)) { res.writeHead(500); return res.end() }
    if (files.has(path)) { res.writeHead(200, { 'Content-Type':'application/gzip', 'Access-Control-Allow-Origin':'*' }); return res.end(files.get(path)) }
    /* EXEC-NAV-LEFT: the EDGE page preview (apps/edge-bff/preview/edge_preview.py build) on the same origin, so the real
       Terminal runs in its frame (EDGE_PREVIEW = the built file) */
    /* EXEC-NAV-LEFT: with EDGE_PAGE set, the EDGE page itself (apps/edge-bff/static: index.html and its scripts) on the
       same origin, so the real Terminal runs in its frame and the two talk as on dev */
    if (process.env.EDGE_PAGE && (path === '/' || path === '/terminal' || /^\/edge-[a-z-]+\.js$/.test(path))) {
      const f = path.endsWith('.js') ? path.slice(1) : 'index.html';
      res.writeHead(200, { 'Content-Type':f.endsWith('.js') ? 'text/javascript' : 'text/html' }); return res.end(await readFile(join(BUILD, '..', f)));
    }
    /* EXEC-MU-ACCOUNTS re-check R2-28 ("5a pakai inter"): EDGE serves its own Inter from /fonts/ (apps/edge-bff/static/fonts,
       app/main.py font), so the page is measured with the font it has on dev */
    if (/^\/fonts\/[A-Za-z0-9-]+\.(?:css|woff2|txt)$/.test(path)) {
      try { const b = await readFile(join(BUILD, '..', 'fonts', path.slice('/fonts/'.length)));
        res.writeHead(200, { 'Content-Type':path.endsWith('.css') ? 'text/css' : path.endsWith('.woff2') ? 'font/woff2' : 'text/plain' }); return res.end(b) } catch {}
    }
    if (path.startsWith('/terminal-app/')) {
      const rel = normalize(path.slice('/terminal-app/'.length) || 'index.html');
      if (!rel.startsWith('..')) try { const b = await readFile(join(BUILD, rel)); res.writeHead(200, { 'Content-Type':TYPES[extname(rel)] || 'application/octet-stream' }); return res.end(b) } catch {}
    }
    res.writeHead(404); res.end('not found');
  });
  await new Promise(ok => server.listen(0, '127.0.0.1', ok));
  origin = `http://127.0.0.1:${server.address().port}`;

  return { origin, close:() => { LIVE.drop(); server.close() }, layouts:LAYOUTS, presets:PRESETS, drawings:DRAWINGS, lock:LOCK, live:LIVE, algo:ALGO, who:WHO, shelf:SHELF, fail:FAIL };
}
