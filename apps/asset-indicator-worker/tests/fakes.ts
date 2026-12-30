/* A made-up market, and terminal-api, the bucket and Redis-Assets as the worker sees them. */
import crypto from 'node:crypto';
import http from 'node:http';
import net from 'node:net';
import zlib from 'node:zlib';
import { COLUMNS as EVERY, Rows } from '../../edge-bff/terminal/src/data/derivativeRows.ts';
import { empty, keyOf, slice, STEP, TF_S } from '../src/bars.ts';
import type { Bars } from '../src/bars.ts';

export const KEY = 'k'.repeat(40), START = Date.UTC(2026, 8, 1) / 1000;
export const rng = (s: number) => () => { s |= 0; s = s + 0x6D2B79F5 | 0; let t = Math.imul(s ^ s >>> 15, 1 | s); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296 };
/** `n` 5-minute candles of a price that trends, falls back and jumps; `unit` scales the price, and the coins traded the other way: a coin a million times cheaper is traded a million times more */
export function walk(seed: number, n: number, unit = 1, start = START): Bars {
  const r = rng(seed), b = empty(); let p = 100, drift = 0;
  for (let i = 0; i < n; i++) {
    drift = .98 * drift + (r() - .5) * .0012; const o = p, c = o * Math.exp(drift + (r() - .5) * .006 + (r() < .002 ? (r() - .5) * .06 : 0)), h = Math.max(o, c) * (1 + r() * .002), l = Math.min(o, c) * (1 - r() * .002);
    b.t.push(start + i * STEP); b.o.push(o * unit); b.h.push(h * unit); b.l.push(l * unit); b.c.push(c * unit); b.v.push(Math.round(1000 * (1 + 4 * r() ** 4) * (1 + 60 * Math.abs(c / o - 1))) / unit); p = c;
  }
  return b;
}
export function fold(b: Bars, tf: string): Bars {
  const s = TF_S[tf], out = empty(); if (s === STEP) return b;
  for (let i = 0; i < b.t.length; i++) { const t = b.t[i] - b.t[i] % s, k = out.t.length - 1; if (k < 0 || out.t[k] !== t) { out.t.push(t); out.o.push(b.o[i]); out.h.push(b.h[i]); out.l.push(b.l[i]); out.c.push(b.c[i]); out.v.push(b.v[i]) } else { out.h[k] = Math.max(out.h[k], b.h[i]); out.l[k] = Math.min(out.l[k], b.l[i]); out.c[k] = b.c[i]; out.v[k] += b.v[i] } }
  return out;
}
/** the contract's 5 minutes beside the candles: [t, c, f, fu, s, su, oi, ls, fr, lo, sh, tp, fv, sv] */
export function contractOf(b: Bars, seed: number, unit = 1): [number, ...(number | null)[]][] {
  const r = rng(seed); let oi = 1e6 / unit, ls = 1.4, fr = .0001;
  return b.t.map((t, i) => { const move = b.c[i] / b.o[i] - 1, v = b.v[i] * 3, f = v * Math.max(-.9, Math.min(.9, move * 60 + (r() - .5) * .4)), sv = b.v[i], s = sv * Math.max(-.9, Math.min(.9, move * 40 + (r() - .5) * .5)); oi *= 1 + (r() - .5) * .004; ls = Math.max(.4, ls + (r() - .5) * .02); fr += (r() - .5) * 1e-5;
    return [t, b.c[i], f, f * b.c[i], s, s * b.c[i], oi, ls, fr, r() < .1 ? r() * 500 / unit : 0, r() < .1 ? r() * 500 / unit : 0, null, v * b.c[i], sv * b.c[i]] });
}

/* ---- the sources ---- */
const COLUMNS = ['t', 'c', 'f', 'fu', 's', 'su', 'oi', 'ls', 'fr', 'lo', 'sh', 'tp', 'fv', 'sv'];
export interface Market { ticker: string; five: Bars; contract: [number, ...(number | null)[]][] | null; /** the published files end here, whole UTC days */ published: number; calendar?: string; /** its files hold every timeframe with every column, as the publisher writes them */ whole?: boolean; /** what a chart opens with begins here: the candles before stand in older files, given out for the days a reader names */ opens?: number }
const wholeRows = (m: Market, tf: string) => { const r = new Rows(TF_S[tf]); r.addLive(m.contract!, { t: [], rate: [] }); return [...r.rows].filter(([t]) => t < m.published).sort((a, b) => a[0] - b[0]).map(([t, row]) => [t, ...row]) };
const gz = (doc: unknown) => zlib.gzipSync(JSON.stringify(doc)), until = (b: Bars, end: number) => { const k = b.t.findIndex(t => t >= end); return k < 0 ? b : slice(b, 0, k) };
/** an HTTP server that is terminal-api and the bucket at once; the markets may change between two reads */
export async function upstream(markets: Market[], state: { stamp: string; down?: boolean; spoil?: boolean; past?: unknown } = { stamp: 'g1' }) {
  const asked: string[] = [], files = new Map<string, Buffer>(); let base = '';
  const put = (doc: unknown) => { const f = gz(doc), sha = crypto.createHash('sha256').update(f).digest('hex'); files.set(sha, f); return { url: `${base}/file/${sha}`, sha256: sha, bytes: f.length } };
  const s = http.createServer((req, res) => {
    asked.push(`${req.method} ${req.url}`); const json = (v: unknown, code = 200) => { res.writeHead(code, { 'content-type': 'application/json' }); res.end(JSON.stringify(v)) };
    if (state.down) return json({ error: 'down' }, 503);
    if (req.url!.startsWith('/file/')) { const f = files.get(req.url!.slice(6)); if (!f) return json({}, 404); res.writeHead(200); res.end(state.spoil ? Buffer.concat([f.subarray(0, f.length - 1), Buffer.from([f[f.length - 1] ^ 1])]) : f); return }
    if (req.headers['x-terminal-proxy-key'] !== KEY) return json({ error: 'proxy_key_rejected' }, 401);
    if (req.url === '/api/terminal/v1/reference/assets') return json(put({ schema_version: 1, columns: ['ticker', 'calendar'], ticker: markets.map(m => m.ticker), calendar: markets.map(m => m.calendar ?? '24/7 UTC') }));
    const name = decodeURIComponent(req.url!.split('/').pop()!); if (req.url!.startsWith('/api/terminal/v1/manifest/')) return markets.some(m => m.ticker === name) ? json({ ticker: name, generated_at: state.stamp, ...(state.past ? { past: state.past } : {}) }) : json({}, 404);
    if (req.url === '/api/terminal/v1/bundle') { let body = ''; req.on('data', d => { body += d }); req.on('end', () => {
      const q = JSON.parse(body), m = markets.find(x => x.ticker === q.ticker)!, tf = q.timeframe ?? '1D', at = (d: string) => Date.parse(`${d}T00:00:00Z`) / 1000, lo = tf === '1D' ? 0 : q.since ? at(q.since) : m.opens ?? 0, hi = q.since && q.until ? at(q.until) + 86400 : Infinity, all = until(fold(m.five, tf), Math.min(m.published, hi)), b = slice(all, Math.max(0, all.t.findIndex(t => t >= lo)), all.t.length), cut = Math.floor(b.t.length / 2), half = (a: number, z: number) => { const p = slice(b, a, z); return put(tf === '1D' ? { schema_version: 1, columns: ['d', 'o', 'h', 'l', 'c', 'v'], ...p, d: p.t.map(t => keyOf(t, '1D')) } : { schema_version: 1, columns: ['t', 'o', 'h', 'l', 'c', 'v'], ...p }) };
      // the contract's file holds its 5 minutes alone here: a longer timeframe comes from the live rows of the test
      const columns = m.whole ? ['t', ...EVERY] : COLUMNS, rows = m.whole && m.contract ? wholeRows(m, tf) : m.contract && tf === '5m' ? m.contract.filter(r => r[0] < m.published) : [];
      // as published: a file per period. The first ends before the candles a sheet keeps begin (2026-12-28: such a file stopped every coin in dev while one file per contract passed here)
      const early = START + 2 * 86400, there = rows.filter(r => r[0]! >= lo && r[0]! < hi), parts = [there.filter(r => r[0]! < early), there.filter(r => r[0]! >= early)].filter(p => p.length);
      json({ ticker: q.ticker, generated_at: state.stamp, kind: 'asset', instrument: { symbol: q.ticker.split(':')[1], name: 'Test', pair: 'TESTUSDT', venue: 'Binance', quote: 'USDT', price_decimals: 3, calendar: m.calendar ?? '24/7 UTC' },
        datasets: { ...(tf === '1D' ? { price: { files: [half(0, cut), half(cut, b.t.length)] } } : { intraday: { timeframe: tf, bars_per_year: 365 * 86400 / TF_S[tf], files: [half(0, cut), half(cut, b.t.length)] } }),
          derivatives: { timeframe: q.derivatives, contract: m.contract ? 'TESTUSDT' : null, files: parts.map(part => put({ schema_version: 1, columns, ...Object.fromEntries(columns.map((c, k) => [c, part.map(r => r[k])])), paid: m.whole ? Object.fromEntries([['t', (k: number) => START + k * 28800], ['rate', () => .0001], ['h', () => 8]].map(([k, of]) => [k, Array.from({ length: Math.ceil((m.published - START) / 28800) }, (_, i) => (of as any)(i))])) : { t: [], rate: [], h: [] } })) } } }) }); return }
    json({ error: 'not_found' }, 404);
  });
  await new Promise<void>(ok => s.listen(0, '127.0.0.1', ok)); base = `http://127.0.0.1:${(s.address() as net.AddressInfo).port}`;
  return { url: base, asked, close: () => new Promise<void>(ok => { s.closeAllConnections(); s.close(() => ok()) }) };
}
/** the hashes Redis-Assets holds at `now`: the candles of 3 days per timeframe, the contract's 5 minutes of 6 */
/** contractLate: seconds until a candle of the contract is there; readingsLate: until its open interest and its accounts are, which follow it (apps/asset-derivative-feed WRITE_AT); hole: a live 5-minute candle that is missing */
export function hashes(m: Market, now: number, o: { contractLate?: number; readingsLate?: number; hole?: number } = {}): Record<string, Record<string, string>> {
  const out: Record<string, Record<string, string>> = {}, day = now - now % 86400;
  for (const tf of Object.keys(TF_S)) {
    const b = fold(until(m.five, now), tf), s = TF_S[tf], h: Record<string, string> = {};
    for (let i = 0; i < b.t.length; i++) if (b.t[i] >= day - 2 * 86400) h[b.t[i]] = JSON.stringify([b.o[i], b.h[i], b.l[i], b.c[i], b.v[i], b.t[i] + s <= now ? 1 : 0, 1, i ? b.t[i - 1] : null]);
    if (tf === '5m' && o.hole) delete h[o.hole]; out[`asset:bars:${tf}:${m.ticker}`] = h;
  }
  if (m.contract) {
    const f: Record<string, string> = {}, sp: Record<string, string> = {};
    for (const r of m.contract) { const t = r[0], done = t + STEP + (o.contractLate ?? 0) <= now ? 1 : 0; if (t > now || t < day - 5 * 86400) continue; const known = t + STEP + (o.readingsLate ?? 0) <= now, v = r[12]! / r[1]!, w = r[13]! / r[1]!; f[t] = JSON.stringify([r[1], r[1], r[1], r[1], v, r[12], 9, (r[2]! + v) / 2, (r[3]! + r[12]!) / 2, known ? r[6] : null, null, known ? r[7] : null, r[8], r[9], r[10], null, null, done]); sp[t] = JSON.stringify([w, r[13], 9, (r[4]! + w) / 2, (r[5]! + r[13]!) / 2, done]) }
    out[`asset:derivatives:5m:${m.ticker}`] = f; out[`asset:spot_taker:5m:${m.ticker}`] = sp; out[`asset:funding:${m.ticker}`] = { [day]: '0.0001' };
  }
  out['asset:derivatives:heartbeat'] = { at: String(now) };
  return out;
}
/** a Redis that knows HGETALL, HMGET and HLEN of `state.h`; `mode`: answer, refuse the command, or hang up */
export async function fakeRedis(state: { h: Record<string, Record<string, string>>; mode?: 'ok' | 'refuse' | 'gone' }) {
  const str = (x: string | undefined) => x === undefined ? '$-1\r\n' : `$${Buffer.byteLength(x)}\r\n${x}\r\n`, open = new Set<net.Socket>();
  const s = net.createServer(c => { open.add(c); c.on('close', () => open.delete(c)); c.on('error', () => {}); let buf = '';
    c.on('data', d => { if (state.mode === 'gone') return void c.destroy(); buf += d.toString('utf8'); const parts: string[][] = [];
      for (;;) { const m = /^\*(\d+)\r\n/.exec(buf); if (!m) break; let at = m[0].length; const a: string[] = []; for (let k = 0; k < Number(m[1]); k++) { const e = buf.indexOf('\r\n', at); if (e < 0) break; const n = Number(buf.slice(at + 1, e)); if (buf.length < e + 4 + n) break; a.push(buf.slice(e + 2, e + 2 + n)); at = e + 4 + n } if (a.length < Number(m[1])) break; buf = buf.slice(at); parts.push(a) }
      c.write(parts.map(a => { if (state.mode === 'refuse') return '-NOPERM no\r\n'; const h = state.h[a[1]] ?? {}; if (a[0] === 'HGETALL') { const e = Object.entries(h); return `*${e.length * 2}\r\n${e.map(([k, v]) => str(k) + str(v)).join('')}` } if (a[0] === 'HMGET') return `*${a.length - 2}\r\n${a.slice(2).map(k => str(h[k])).join('')}`; if (a[0] === 'HLEN') return `:${Object.keys(h).length}\r\n`; return '+OK\r\n' }).join('')) }) });
  await new Promise<void>(ok => s.listen(0, '127.0.0.1', ok));
  return { url: `redis://127.0.0.1:${(s.address() as net.AddressInfo).port}`, drop: () => open.forEach(c => c.destroy()), close: () => new Promise<void>(ok => { open.forEach(c => c.destroy()); s.close(() => ok()) }) };
}
