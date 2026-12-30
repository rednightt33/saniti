/* The real server on made-up candles, for edge-bff's test (tests/test_strategy.py test_the_real_worker_and_edge_bff_agree): beside its own
   routes, POST /step moves the market on by one candle and reads it. Never in the image (Dockerfile copies src only).
     node ... tests/stand.ts <port> <key> */
import http from 'node:http';
import { Room } from '../src/engine-room.ts';
import type { LiveRow } from '../src/live.ts';
import { rowOf } from '../src/live.ts';
import { makeServer } from '../src/server.ts';
import { liveRows } from './fakes.ts';
import { slice, walk } from './made-up.ts';

const [port, key] = process.argv.slice(2), from = 8000, end = 8076, b = walk(1891, 40 * 288);       // a signal of Merah D that ends 42 candles later, then one of A and C
let now = from;
const room = new Room({ files: async () => ({ bars: slice(b, 0, from - 288), instrument: { symbol: 'HYPE', name: 'Hyperliquid', pair: 'HYPEUSDT', venue: 'Binance', quote: 'USDT', decimals: 3 }, generated_at: 'g' }),
  live: async () => Object.entries(liveRows(b, from - 600, now, true)).map(([k, v]) => rowOf(k, v)) as LiveRow[] }, 3600_000);
await room.tick();
const inner = makeServer(key, room), closed = () => b.t[now - 1] + 300;
http.createServer((req, res) => {
  if (req.url !== '/step') return void inner.emit('request', req, res);
  now++; void room.tick().then(() => { const n = (room.exchange(b.t[from], []).signals as unknown[]).length; res.end(JSON.stringify({ now: closed(), end: now >= end, signals: n })) });
}).listen(Number(port), '127.0.0.1', () => console.log(JSON.stringify({ now: closed() })));
process.on('SIGTERM', () => process.exit(0));
