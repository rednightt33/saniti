/* terminal-api, the bucket and Redis-Assets as the worker sees them, with made-up candles. */
import crypto from 'node:crypto';
import http from 'node:http';
import net from 'node:net';
import zlib from 'node:zlib';
import type { Bars } from '../src/bars.ts';

export const KEY = 'k'.repeat(40);
const gz = (b: Bars) => zlib.gzipSync(JSON.stringify({ schema_version: 1, columns: ['t', 'o', 'h', 'l', 'c', 'v'], ...b, v: b.t.map(() => 1) }));
/** an HTTP server that is terminal-api and the bucket at once; `parts` and `state` may change between two reads */
export async function upstream(ticker: string, parts: Bars[], state: { generated_at?: string; calendar?: string; spoil?: boolean; decimals?: number } = {}) {
  const asked: string[] = []; let base = '';
  const s = http.createServer((req, res) => {
    asked.push(`${req.method} ${req.url}`); const json = (v: unknown, code = 200) => { res.writeHead(code, { 'content-type': 'application/json' }); res.end(JSON.stringify(v)) }, files = parts.map(gz), rows = parts.reduce((n, p) => n + p.t.length, 0), end = parts[parts.length - 1];
    if (req.url!.startsWith('/file/')) { const f = files[Number(req.url!.split('/')[2])]; res.writeHead(200); res.end(state.spoil ? Buffer.concat([f.subarray(0, f.length - 1), Buffer.from([f[f.length - 1] ^ 1])]) : f); return }
    if (req.headers['x-terminal-proxy-key'] !== KEY) return json({ error: 'proxy_key_rejected' }, 401);
    if (req.url === `/api/terminal/v1/manifest/${ticker}`) return json({ ticker, generated_at: state.generated_at ?? 'g1', intraday: { '5m': { last: new Date(end.t[end.t.length - 1] * 1000).toISOString(), rows } } });
    if (req.url === '/api/terminal/v1/bundle') return json({ ticker, generated_at: state.generated_at ?? 'g1', kind: 'asset', instrument: { symbol: ticker.split(':')[1], name: 'Test', pair: 'TESTUSDT', venue: 'Binance', quote: 'USDT', price_decimals: state.decimals ?? 3, calendar: state.calendar ?? '24/7 UTC' },
      datasets: { intraday: { timeframe: '5m', files: files.map((f, k) => ({ url: `${base}/file/${k}`, sha256: crypto.createHash('sha256').update(f).digest('hex'), bytes: f.length, rows: parts[k].t.length, part: k ? 'current' : 'archive' })) } } });
    json({ error: 'not_found' }, 404);
  });
  await new Promise<void>(ok => s.listen(0, '127.0.0.1', ok)); base = `http://127.0.0.1:${(s.address() as net.AddressInfo).port}`;
  return { url: base, asked, close: () => new Promise<void>(ok => { s.closeAllConnections(); s.close(() => ok()) }) };
}
/** Redis-Assets' rows of candles `a` to `z`; the last one still running when `running` */
export const liveRows = (b: Bars, a: number, z: number, running = false): Record<string, string> => Object.fromEntries(Array.from({ length: z - a + 1 }, (_, k) => a + k).map(i => [String(b.t[i]), JSON.stringify([b.o[i], b.h[i], b.l[i], b.c[i], 1, running && i === z ? 0 : 1, 1, i ? b.t[i - 1] : null])]));
/** a Redis that knows HGETALL of `hashes`; `mode`: answer, refuse the command, or stay silent */
export async function fakeRedis(hashes: Record<string, Record<string, string>>, mode: { v: 'ok' | 'refuse' | 'silent' } = { v: 'ok' }) {
  const seen: string[][] = [], str = (x: string) => `$${Buffer.byteLength(x)}\r\n${x}\r\n`;
  const s = net.createServer(c => { c.on('error', () => {}); c.on('data', d => { const t = d.toString('utf8').split('\r\n'); for (let i = 0; i < t.length; i++) if (t[i][0] === '*') { const n = Number(t[i].slice(1)), a = Array.from({ length: n }, (_, k) => t[i + 2 + k * 2]); seen.push(a); if (mode.v === 'silent') return; if (mode.v === 'refuse') { c.write('-NOPERM no\r\n'); continue } const h = Object.entries(hashes[a[1]] ?? {}); c.write(`*${h.length * 2}\r\n${h.map(([k, v]) => str(k) + str(v)).join('')}`) } }) });
  await new Promise<void>(ok => s.listen(0, '127.0.0.1', ok)); return { url: `redis://127.0.0.1:${(s.address() as net.AddressInfo).port}`, seen, close: () => new Promise<void>(ok => s.close(() => ok())) };
}
