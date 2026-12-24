/* A fake terminal-api and bucket for the screener-worker's tests (plain JS, no dependency), modelled on
   apps/backtest-worker/tests/fake-terminal.mjs, whose publisher-format encoders it imports (the documents are byte for
   byte Python's json.dumps; gzip level 9, mtime 0): node:http answers the routes the worker uses with the shapes of
   apps/terminal-api/app/main.py and serves the files as presigned bucket URLs.

   startFakeTerminal({ key, publication, ttl, processes }) -> { url, requests, fault(match, statuses), publish(p),
   state(n), close() }:
     publication  { finished_at, price_through?, broker_through?, prices: {TICKER: rows[]}, ref: [[ticker, name, type,
                  sector, industry], ...] (refColumns?: the rows' columns when they are others), actions?: rows[],
                  files?: {name: {body?, sha256?, bytes?}} }: the price and
                  actions xsection files (publisher.py xsection_price_doc / xsection_actions_doc), the per-ticker yearly
                  files /manifest names (their rows and last dates), the reference file. files overrides what the index
                  claims for a file (a corrupt sha256, a size) or its bytes (a truncated body)
     processes    terminal-api runs two processes that re-read state.json each on its own (rack-api log): stateFor(req)
                  picks which publication answers; the default serves the latest to every route
   Routes: GET /api/terminal/v1/state; POST /api/terminal/v1/xsection {names} (proxy key only); GET
   /api/terminal/v1/manifest/{ticker}; GET /api/terminal/v1/reference/tickers; GET /bucket/v1/<key> (presigned).
   requests: every request seen ({ method, path, headers, body }); fault(match, statuses): the next requests whose path
   starts with `match` (or for which match(req) is true) answer these statuses ('reset' drops the connection; a
   promise holds the request until it settles, then it is answered as usual);
   publish(p): a new publication (new index, objects kept as the publisher keeps the previous index's).
   EXEC-SCREENER-FLOW-CANDLES P4 (verification/screener/P4_BROKER_DAYS.md section 1): publication.broker = {date: rows}
   adds one broker day file per date (index name broker-YYYY-MM-DD, as_of the date) in the publisher's format
   (xsectionBrokerDoc, encodeBrokerDay); files[name].doc replaces a file's document (a broken one). /xsection refuses
   more than 16 names, as terminal-api's MAX_XSECTION_NAMES does.
   EXEC-SCREENER-FLOW-CANDLES P5a: publication.brokers = [[code, name, type, classification], ...] serves the reference
   file `brokers` (publisher.py brokers_doc: code, name, type, classification) at GET /api/terminal/v1/reference/brokers
   with its sha256, bytes and rows, as terminal-api answers for a file its refs index names; without it the route is a
   404 (a publication without the file).
   EXEC-MCAP M5-4: publication.mcap = [[t, market_cap, free_float_pct], ...] adds the optional `mcap` xsection file
   (publisher.py xsection_mcap_doc; snapshot.ts OPTIONAL_FILES); without it the index does not name the file.
   EXEC-SCREENER-STOCK-LISTS: publication.stockLists = [[list_key, kind, code, name, definition, as_of, members], ...]
   serves the reference file `stock_lists` (publisher.py stock_lists_doc) at GET /api/terminal/v1/reference/stock_lists
   the same way; publication.stockListsRef overrides what the answer claims ({sha256: null} as a publication whose refs
   index does not name it, a wrong sha256 or size, a url off the bucket) and publication.stockListsDoc replaces the
   document (a broken one); without stockLists the route is a 404. */
import crypto from 'node:crypto';
import http from 'node:http';
import zlib from 'node:zlib';
import { encode, priceYears, pricePack, tickersRef } from '../../backtest-worker/tests/fake-terminal.mjs';

export const PRICE_XSECTION_COLUMNS = ['t', 'd', 'o', 'h', 'l', 'c', 'v'];
export const ACTION_COLUMNS = ['t', 'd', 'type', 'ratio_old', 'ratio_new', 'amount_per_share', 'currency'];
const sha = b => crypto.createHash('sha256').update(b).digest('hex');

/** The `price` xsection document (publisher.py xsection_price_doc): prices = {TICKER: [[d, o, h, l, c, v], ...]}. */
export function xsectionPriceDoc(prices) {
  const columns = Object.fromEntries(PRICE_XSECTION_COLUMNS.map(c => [c, []])), tickers = [];
  for (const t of Object.keys(prices).sort()) {
    const rows = prices[t];
    columns.t.push(...rows.map(() => t));
    PRICE_XSECTION_COLUMNS.slice(1).forEach((c, i) => columns[c].push(...rows.map(r => r[i])));
    tickers.push({ t, pack_sha256: encode(pricePack(t, rows)).sha256, first: rows[0][0], last: rows[rows.length - 1][0], rows: rows.length });
  }
  return { schema_version: 1, dataset: 'xsection', name: 'price', units: { o: 'IDR per share (index points for an index)', v: 'shares' },
    means: { t: 'ticker; rows ordered by ticker (code point order), then date' }, columns: PRICE_XSECTION_COLUMNS, ...columns, tickers };
}
/** The `mcap` xsection document (publisher.py xsection_mcap_doc, EXEC-MCAP M5-4): rows = [[t, market_cap, free_float_pct], ...]. */
export function xsectionMcapDoc(rows, asOf = null) {
  const columns = ['t', 'market_cap', 'free_float_pct'];
  return { schema_version: 1, dataset: 'xsection', name: 'mcap', as_of: asOf, units: { market_cap: 'IDR', free_float_pct: 'percent' },
    columns, ...Object.fromEntries(columns.map((c, i) => [c, rows.map(r => r[i] ?? null)])) };
}
/** EXEC-TRADE-FLOW-IND: the `tradeflow` xsection document (apps/terminal-publisher/trade_flow.py xsection_doc):
    rows = [[t, d, bv, sv, bl, sl, bf, sf], ...], the stocks' trade flow of the newest sessions. */
export function xsectionTradeflowDoc(rows, asOf = null) {
  const columns = ['t', 'd', 'bv', 'sv', 'bl', 'sl', 'bf', 'sf'];
  return { schema_version: 1, dataset: 'xsection', name: 'tradeflow', as_of: asOf, columns, ...Object.fromEntries(columns.map((c, i) => [c, rows.map(r => r[i] ?? null)])) };
}
/** The `actions` xsection document (publisher.py xsection_actions_doc): rows = [[t, d, type, ratio_old, ratio_new, amount, currency], ...]. */
export function xsectionActionsDoc(rows) {
  // EXEC-PRICE-DISTORTION D-5 (publisher.py action_basis_column): rows of eight values carry the additive column basis;
  // rows of seven are an older file without it (R2); rows of nine also carry basis_step (check C1207 B01)
  const columns = rows.some(r => r.length > ACTION_COLUMNS.length + 1) ? [...ACTION_COLUMNS, 'basis', 'basis_step']
    : rows.some(r => r.length > ACTION_COLUMNS.length) ? [...ACTION_COLUMNS, 'basis'] : ACTION_COLUMNS;
  return { schema_version: 1, dataset: 'xsection', name: 'actions', units: { ratio_old: 'shares', ratio_new: 'shares', amount_per_share: 'currency per share' },
    columns, ...Object.fromEntries(columns.map((c, i) => [c, rows.map(r => r[i] ?? null)])) };
}

/* ---- P4: broker day files ----------------------------------------------------------------------------------- */
export const BROKER_DAY_COLUMNS = ['b', 'i', 'm', 'bv', 'sv', 'bl', 'sl', 'bf', 'sf'];
export const BROKER_INVESTOR_TYPES = ['Domestic', 'Foreign'];
export const BROKER_BOARDS = ['Regular', 'Nego', 'Tunai'];
const cp = (a, b) => a < b ? -1 : a > b ? 1 : 0;
/** One broker day file (P4 section 1, publisher.py): rows = [[t, broker, investor_type, board, bv, sv, bl, sl, bf, sf,
    gap?], ...] in any order; the file orders them by ticker, broker, investor_type, market_board (the primary key's
    text order), indexes broker, investor type and board into its tables and adds tickers, gap and check. */
export function xsectionBrokerDoc(date, rows) {
  const sorted = [...rows].sort((x, y) => cp(x[0], y[0]) || cp(x[1], y[1]) || cp(x[2], y[2]) || cp(x[3], y[3]));
  const brokers = [...new Set(sorted.map(r => r[1]))].sort(cp);
  const tickers = [];
  for (const r of sorted) { const last = tickers[tickers.length - 1]; if (last && last.t === r[0]) last.rows++; else tickers.push({ t: r[0], rows: 1 }) }
  const col = k => sorted.map(r => r[k]);
  const gap = [...new Set(sorted.filter(r => r[10]).map(r => JSON.stringify([r[0], r[3]])))].sort(cp).map(g => JSON.parse(g));
  return {
    schema_version: 1, dataset: 'xsection', name: `broker-${date}`, date, source: 'Feature_05_Foreign_Domestic_Broker_Detail',
    units: { bv: 'IDR', sv: 'IDR', bl: 'lots (100 shares; odd lots as fractions)', sl: 'lots', bf: 'buy transactions', sf: 'sell transactions' },
    means: { b: 'index into brokers', i: 'index into investor_types (the source investor identity, not broker domicile)', m: 'index into boards' },
    brokers, investor_types: BROKER_INVESTOR_TYPES, boards: BROKER_BOARDS, tickers, columns: BROKER_DAY_COLUMNS,
    b: sorted.map(r => brokers.indexOf(r[1])), i: sorted.map(r => BROKER_INVESTOR_TYPES.indexOf(r[2])), m: sorted.map(r => BROKER_BOARDS.indexOf(r[3])),
    bv: col(4), sv: col(5), bl: col(6), sl: col(7), bf: col(8), sf: col(9), gap,
    check: { rows: sorted.length, bv: col(4).reduce((a, x) => a + x, 0), sv: col(5).reduce((a, x) => a + x, 0) },
  };
}
/** The publisher's encode of a broker day (P4 section 1): compact JSON, a whole number as an integer (1234, not 1234.0),
    the check sums as floats; gzip level 9, mtime 0, OS byte 255 (as the backtest fake's encode). */
export function encodeBrokerDay(doc) {
  const num = x => x === null ? 'null' : String(x);                    // JS writes 1234 for 1234.0, as the publisher does
  const flt = x => Number.isInteger(x) ? `${x}.0` : String(x);
  const json = v => JSON.stringify(v);
  const parts = Object.entries(doc).map(([k, v]) => {
    if (BROKER_DAY_COLUMNS.includes(k)) return `${json(k)}:[${v.map(num).join(',')}]`;
    if (k === 'check') return `${json(k)}:{"rows":${v.rows},"bv":${flt(v.bv)},"sv":${flt(v.sv)}}`;
    return `${json(k)}:${json(v)}`;
  });
  const body = zlib.gzipSync(Buffer.from(`{${parts.join(',')}}`), { level: 9 });
  body[9] = 255;
  return { body, sha256: sha(body) };
}
/** Deterministic broker rows of one date for `tickers`: a few brokers per ticker on both investor types and the
    Regular board (Nego now and then), whole and fractional lots, a null frequency now and then, a gap on one row. */
export function brokerRowsOf(seed, date, tickers, { brokers = ['AK', 'BK', 'CC', 'DX', 'YP', 'ZP'] } = {}) {
  let s = (seed * 7919 + Number(date.replace(/-/g, '')) % 104729) >>> 0 || 1;
  const rnd = () => { s ^= s << 13; s >>>= 0; s ^= s >>> 17; s ^= s << 5; s >>>= 0; return s / 4294967296 };
  const rows = [];
  for (const t of tickers) {
    const n = 2 + Math.floor(rnd() * 3);
    const picked = [...brokers].sort(() => rnd() - 0.5).slice(0, n).sort();
    for (const b of picked) for (const i of BROKER_INVESTOR_TYPES) {
      const boards = rnd() < 0.2 ? ['Nego', 'Regular'] : ['Regular'];
      for (const m of boards) {
        const bl = rnd() < 0.3 ? Math.round(rnd() * 1e4) / 100 : Math.round(rnd() * 1e4), sl = Math.round(rnd() * 1e4);
        rows.push([t, b, i, m, Math.round(bl * 100 * (500 + rnd() * 100)), Math.round(sl * 100 * (500 + rnd() * 100)), bl, sl,
          rnd() < 0.05 ? null : Math.round(rnd() * 300), rnd() < 0.05 ? null : Math.round(rnd() * 300), rnd() < 0.02]);
      }
    }
  }
  return rows;
}

/** A deterministic random walk of n sessions ending on `last` (weekdays only), [[d, o, h, l, c, v], ...]. index: no volume. */
export function walk(seed, n, { last = '2026-10-27', start = 1000, index = false } = {}) {
  let s = seed >>> 0 || 1;
  const rnd = () => { s ^= s << 13; s >>>= 0; s ^= s >>> 17; s ^= s << 5; s >>>= 0; return s / 4294967296 };
  const days = [];
  const d = new Date(`${last}T00:00:00Z`);
  while (days.length < n) { const w = d.getUTCDay(); if (w !== 0 && w !== 6) days.push(d.toISOString().slice(0, 10)); d.setUTCDate(d.getUTCDate() - 1) }
  days.reverse();
  let c = start;
  return days.map(day => {
    const o = c, ch = (rnd() - 0.48) * 0.04;
    c = Math.max(1, Math.round(o * (1 + ch)));
    const h = Math.max(o, c) + Math.round(rnd() * 5), l = Math.max(1, Math.min(o, c) - Math.round(rnd() * 5));
    return [day, o, h, l, c, index ? null : Math.round(1e5 + rnd() * 1e6)];
  });
}

const send = (res, status, body, type = 'application/json') => {
  const b = Buffer.isBuffer(body) ? body : Buffer.from(typeof body === 'string' ? body : JSON.stringify(body));
  res.writeHead(status, { 'content-type': type, 'content-length': b.length }); res.end(b);
};
const readBody = req => new Promise((ok, no) => { const parts = []; req.on('data', c => parts.push(c)); req.on('end', () => ok(Buffer.concat(parts))); req.on('error', no) });

export async function startFakeTerminal({ key, publication, ttl = 120, delayMs = 0 }) {
  const objects = new Map();                     // bucket key -> { body, status? }
  const pubs = [];                               // every publication, oldest first: { state, manifests, refKey }
  let base = '';
  const presign = k => `${base}/bucket/${k}?X-Amz-Date=${Date.now()}&X-Amz-Expires=${ttl}&X-Amz-Signature=${sha(k)}`;

  function build(p) {
    const files = {};
    const put = (name, doc) => {
      const real = encode(doc), o = p.files?.[name] ?? {};
      const body = o.body ? Buffer.from(o.body) : real.body;
      const k = `v1/xsection/${name}.${real.sha256.slice(0, 16)}.json.gz`;
      objects.set(k, { body, status: o.status });
      files[name] = { key: k, sha256: o.sha256 ?? real.sha256, bytes: o.bytes ?? real.body.length, rows: (doc.t || []).length, as_of: null };
    };
    put('price', xsectionPriceDoc(p.prices));
    put('actions', xsectionActionsDoc(p.actions ?? []));
    if (p.mcap) put('mcap', p.files?.mcap?.doc ?? xsectionMcapDoc(p.mcap));     // EXEC-MCAP M5-4: optional
    if (p.tradeflow) put('tradeflow', p.files?.tradeflow?.doc ?? xsectionTradeflowDoc(p.tradeflow));     // EXEC-TRADE-FLOW-IND: optional
    // P4: one broker day file per date, under content keys as the publisher writes them
    for (const [date, rows] of Object.entries(p.broker ?? {})) {
      const name = `broker-${date}`, o = p.files?.[name] ?? {}, doc = o.doc ?? xsectionBrokerDoc(date, rows), real = encodeBrokerDay(doc);
      const body = o.body ? Buffer.from(o.body) : real.body;
      const k = `v1/xsection/${name}.${real.sha256.slice(0, 16)}.json.gz`;
      objects.set(k, { body, status: o.status });
      files[name] = { key: k, sha256: o.sha256 ?? real.sha256, bytes: o.bytes ?? real.body.length, rows: doc.check?.rows ?? 0, as_of: date };
    }
    // EXEC-MULTI-TIMEFRAME F3: one `intraday-{tf}` file per timeframe (publisher.py intraday_xsection_doc), its index
    // entry's as_of the session of its newest bar, and state.json `intraday` (publisher.py: through, bars_per_year,
    // window_bars); p.intradayMeta replaces that block (a pre-F3 state: null)
    const intraday = {};
    for (const [tf, doc] of Object.entries(p.intraday ?? {})) {
      const name = `intraday-${tf}`, o = p.files?.[name] ?? {}, real = encode(o.doc ?? doc);
      const body = o.body ? Buffer.from(o.body) : real.body;
      const k = `v1/xsection/${name}.${real.sha256.slice(0, 16)}.json.gz`;
      objects.set(k, { body, status: o.status });
      const last = doc.ts.length ? Math.max(...doc.ts) : null;
      const through = last === null ? null : new Date((last + doc.utc_offset_seconds) * 1000).toISOString().slice(0, 10);
      files[name] = { key: k, sha256: o.sha256 ?? real.sha256, bytes: o.bytes ?? real.body.length, rows: doc.t.length, as_of: through };
      intraday[tf] = { through, bars_per_year: doc.bars_per_year, window_bars: doc.window_bars };
    }
    for (const [name, o] of Object.entries(p.files ?? {})) if (!files[name] && o.index) files[name] = o.index;
    const manifests = {};
    for (const [t, rows] of Object.entries(p.prices)) {
      const years = {};
      for (const y of priceYears(t, rows)) {
        const e = encode(y.doc), d = y.doc.d;
        years[String(y.year)] = { bytes: e.body.length, rows: d.length, first: d[0], last: d[d.length - 1], sha256: e.sha256 };
      }
      manifests[t] = { ticker: t, window: null, generated_at: p.finished_at, datasets: { price: { data_through: rows[rows.length - 1][0], years: p.manifests?.[t] ?? years } } };
    }
    const refKey = `ref/tickers.${pubs.length}.json.gz`;
    objects.set(refKey, { body: encode(tickersRef(p.ref, p.refColumns)).body });    // refColumns: the file's own columns (3e example capture)
    let brokersRef = null;
    if (p.brokers) {
      const cols = ['code', 'name', 'type', 'classification'], e = encode({ schema_version: 1, columns: cols, ...Object.fromEntries(cols.map((c, i) => [c, p.brokers.map(r => r[i])])) });
      const key = `v1/ref/brokers.${e.sha256.slice(0, 16)}.json.gz`;
      objects.set(key, { body: e.body });
      brokersRef = { key, sha256: e.sha256, bytes: e.body.length, rows: p.brokers.length };
    }
    let stockListsRef = null;
    if (p.stockLists) {
      const cols = ['list_key', 'kind', 'code', 'name', 'definition', 'as_of', 'members'];
      const doc = p.stockListsDoc ?? { schema_version: 1, columns: cols, kind_means: { INDEX: 'a Stockbit Indeks list', KONGLO: 'a Stockbit stock group (konglomerasi)' },
        members_means: 'current members (the last complete stockbit-updater round, as_of); history not included', ...Object.fromEntries(cols.map((c, i) => [c, p.stockLists.map(r => r[i])])) };
      const e = encode(doc), key = `v1/ref/stock_lists.${e.sha256.slice(0, 16)}.json.gz`;
      objects.set(key, { body: e.body });
      stockListsRef = { key, sha256: e.sha256, bytes: e.body.length, rows: p.stockLists.length, ...(p.stockListsRef ?? {}) };
    }
    const state = { finished_at: p.finished_at, price_through: p.price_through ?? Object.values(p.prices).reduce((m, r) => r[r.length - 1][0] > m ? r[r.length - 1][0] : m, ''),
      broker_through: p.broker_through ?? null, broker_behind_sessions: p.broker_behind_sessions ?? 0, xsection: p.noIndex ? null : files,
      ...(p.intradayMeta !== undefined ? { intraday: p.intradayMeta } : Object.keys(intraday).length ? { intraday } : {}) };
    return { state, manifests, refKey, brokersRef, stockListsRef };
  }
  pubs.push(build(publication));
  const latest = () => pubs[pubs.length - 1];
  const fake = {
    requests: [], faults: [],
    /** which publication a route answers from (skew tests replace it) */
    stateFor: (_req) => latest(),
  };

  const server = http.createServer(async (req, res) => {
    const u = new URL(req.url, 'http://fake'), entry = { method: req.method, path: u.pathname, headers: { ...req.headers }, body: '' };
    fake.requests.push(entry);
    try {
      const body = await readBody(req);
      entry.body = body.toString();
      const fault = fake.faults.find(f => f.queue.length && (typeof f.match === 'function' ? f.match(entry) : u.pathname.startsWith(f.match)));
      if (fault) {
        const status = fault.queue.shift();
        if (status === 'reset') { req.socket.destroy(); return }
        // a promise holds the request until it settles, then answers as usual (a slow download, EXEC-MULTI-TIMEFRAME F3)
        if (status && typeof status.then === 'function') await status;
        else return send(res, status, { error: status === 429 ? 'quota_exceeded' : 'fault', message: `fake fault ${status}` });
      }
      if (delayMs) await new Promise(r => setTimeout(r, delayMs));
      if (u.pathname.startsWith('/bucket/')) {
        if (req.headers['x-terminal-proxy-key']) return send(res, 400, '<Error><Code>InvalidArgument</Code></Error>', 'application/xml');
        const o = objects.get(u.pathname.slice('/bucket/'.length));
        if (!o) return send(res, 404, '<Error><Code>NoSuchKey</Code></Error>', 'application/xml');
        if (o.status) return send(res, o.status, '<Error><Code>Fault</Code></Error>', 'application/xml');
        return send(res, 200, o.body, 'application/gzip');
      }
      if (!u.pathname.startsWith('/api/terminal/v1/')) return send(res, 404, { detail: 'Not Found' });
      const given = req.headers['x-terminal-proxy-key'];
      if (given !== key) return send(res, 401, { error: 'proxy_key_rejected', message: 'The gateway key is not valid.' });
      const pub = fake.stateFor(entry);
      if (req.method === 'GET' && u.pathname === '/api/terminal/v1/state') return send(res, 200, pub.state);
      if (req.method === 'POST' && u.pathname === '/api/terminal/v1/xsection') {
        let names;
        try { names = JSON.parse(entry.body || '{}').names } catch { return send(res, 400, { error: 'invalid_request' }) }
        if (!Array.isArray(names) || !names.length || names.length > 16) return send(res, 422, { error: 'invalid_request', message: `names: 1 to 16 names (MAX_XSECTION_NAMES), not ${names?.length}` });
        const index = pub.state.xsection || {};
        const missing = (names || []).filter(n => !index[n]);
        if (missing.length) return send(res, 404, { error: 'xsection_not_published', message: `No cross-sectional file ${missing}` });
        return send(res, 200, { finished_at: pub.state.finished_at, expires_in_seconds: ttl, encoding: 'gzip json',
          files: [...new Set(names)].map(n => ({ name: n, url: presign(index[n].key), sha256: index[n].sha256, bytes: index[n].bytes, rows: index[n].rows, as_of: index[n].as_of })) });
      }
      const man = /^\/api\/terminal\/v1\/manifest\/([^/]+)$/.exec(u.pathname);
      if (req.method === 'GET' && man) {
        // ERRORS M661: published_at, the publication the answering process holds (stateFor picks it per request)
        const m = pub.manifests[decodeURIComponent(man[1])];
        return m ? send(res, 200, { ...m, published_at: pub.state.finished_at }) : send(res, 404, { error: 'unknown_ticker', message: 'No published data.' });
      }
      if (req.method === 'GET' && u.pathname === '/api/terminal/v1/reference/tickers') return send(res, 200, { url: presign(pub.refKey), expires_in_seconds: ttl, encoding: 'gzip json' });
      if (req.method === 'GET' && u.pathname === '/api/terminal/v1/reference/brokers') return pub.brokersRef
        ? send(res, 200, { url: presign(pub.brokersRef.key), expires_in_seconds: ttl, encoding: 'gzip json', sha256: pub.brokersRef.sha256, bytes: pub.brokersRef.bytes, rows: pub.brokersRef.rows })
        : send(res, 404, { error: 'unknown_reference', message: 'Reference files: tickers.' });
      if (req.method === 'GET' && u.pathname === '/api/terminal/v1/reference/stock_lists') { const r = pub.stockListsRef; return r
        ? send(res, 200, { url: r.url ?? presign(r.key), expires_in_seconds: ttl, encoding: 'gzip json', sha256: r.sha256, bytes: r.bytes, rows: r.rows })
        : send(res, 404, { error: 'unknown_reference', message: 'Reference files: tickers.' }) }
      return send(res, 404, { detail: 'Not Found' });
    } catch (e) { send(res, 500, { error: 'fake_error', message: String(e) }) }
  });
  await new Promise(ok => server.listen(0, '127.0.0.1', ok));
  base = `http://127.0.0.1:${server.address().port}`;
  return Object.assign(fake, {
    url: base, objects,
    fault(match, statuses) { fake.faults.push({ match, queue: [...statuses] }) },
    publish(p) { pubs.push(build(p)); return latest() },
    publication: n => pubs[n],
    latest,
    close: () => new Promise(ok => { server.closeAllConnections?.(); server.close(() => ok()) }),
  });
}

/** EXEC-MULTI-TIMEFRAME F3: an `intraday-{tf}` document (publisher.py intraday_xsection_doc) of the daily `prices`' newest
    `sessions` sessions: `per` bars of `minutes` from 09:00 WIB each, walking from each session's open to its close, so a
    stock's bars agree with its daily row. Columns t, ts (bar open, seconds UTC), o, h, l, c, v; tickers {t, first, last,
    rows} in code point order. */
export function intradayDoc(prices, tf, { sessions = 40, per = 5, minutes = 60, windowBars = 1500, barsPerYear = 1215 } = {}) {
  const OFFSET = 7 * 3600, cols = { t: [], ts: [], o: [], h: [], l: [], c: [], v: [] }, tickers = [];
  for (const t of Object.keys(prices).sort()) {
    const rows = prices[t].slice(-sessions), from = cols.t.length;
    for (const [d, o, , , c, v] of rows) {
      const [y, m, day] = d.split('-').map(Number);
      for (let i = 0; i < per; i++) {
        const a = o + (c - o) * i / per, b = o + (c - o) * (i + 1) / per;
        cols.t.push(t); cols.ts.push(Date.UTC(y, m - 1, day, 9, i * minutes) / 1000 - OFFSET);
        cols.o.push(a); cols.h.push(Math.max(a, b) * 1.002); cols.l.push(Math.min(a, b) * 0.998); cols.c.push(b);
        cols.v.push(v === null ? null : Math.round(v / per));
      }
    }
    if (cols.t.length > from) tickers.push({ t, first: cols.ts[from], last: cols.ts[cols.ts.length - 1], rows: cols.t.length - from });
  }
  return { schema_version: 1, dataset: 'intraday', name: `intraday-${tf}`, timeframe: tf, timezone: 'Asia/Jakarta', utc_offset_seconds: OFFSET,
    bars_per_year: barsPerYear, window_bars: windowBars, columns: ['t', 'ts', 'o', 'h', 'l', 'c', 'v'], ...cols, tickers,
    sessions: { incomplete: [], before_depth: [] } };
}

/** A small universe: `n` stocks plus IHSG, `bars` sessions each, sector and industry, deterministic. */
export function universe(n, bars, { last = '2026-10-27' } = {}) {
  const prices = { IHSG: walk(7, bars, { last, start: 7000, index: true }) }, ref = [['IHSG', 'Composite', 'index', 'Undefined', 'Undefined']];
  const sectors = ['Financials', 'Energy', 'Industrials'];
  for (let k = 0; k < n; k++) {
    const t = `T${String(k).padStart(3, '0')}`;
    prices[t] = walk(100 + k, bars, { last, start: 200 + 50 * k });
    ref.push([t, `Ticker ${k}`, 'stock', sectors[k % 3], `${sectors[k % 3]} industry`]);
  }
  return { prices, ref };
}
