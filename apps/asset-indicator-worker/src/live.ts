/* What Redis-Assets holds of a coin today and the days before, read only: its candles per timeframe (apps/asset-redis-worker: asset:bars:{tf}:{ticker},
   open -> [open, high, low, close, volume, closed, seq, the open before it]) and its contract's 5 minutes (apps/asset-derivative-feed:
   asset:derivatives:5m, asset:spot_taker:5m, asset:funding). A candle is joined to the published ones by the Terminal's rule: the published win, and
   a live one is taken only when the links lead from it back to the newest published one. */
import { hashOf, RedisReplyError } from '../../alert-worker/src/redis.ts';
import type { Redis, Reply } from '../../alert-worker/src/redis.ts';
import type { Row } from '../../edge-bff/terminal/src/data/derivativeRows.ts';
import { COLS, slice, STEP, TIMEFRAMES } from './bars.ts';
import type { Bars } from './bars.ts';

export interface LiveRow { b: number; row: number[]; closed: boolean; p: number | null }
export interface Contract5m { rows: [number, ...Row][]; paid: { t: number[]; rate: number[] }; /** every 5 minutes before this moment are closed, futures and spot */ through: number }
export interface Live { bars: Record<string, LiveRow[]>; contract: Contract5m }

const parsed = (s: unknown): any[] | null => { try { const v = JSON.parse(String(s)); return Array.isArray(v) ? v : null } catch { return null } };
export function candle(open: string, text: string): LiveRow | null {
  const v = parsed(text), b = Number(open); if (!v || v.length < 6 || !Number.isSafeInteger(b) || !v.slice(0, 4).every(Number.isFinite)) return null;
  return { b, row: [v[0], v[1], v[2], v[3], Number.isFinite(v[4]) ? v[4] : 0], closed: !!v[5], p: Number.isSafeInteger(v[7]) ? v[7] : null };
}
const net = (bought: unknown, traded: unknown) => typeof bought === 'number' && typeof traded === 'number' ? 2 * bought - traded : null, num = (v: unknown) => typeof v === 'number' && Number.isFinite(v) ? v : null;
/** the contract's 5 minutes in the columns of the published files (derivativeRows.ts COLUMNS), as edge-bff app/live_prices.py derivatives_row gives them to the page; a
    candle still running is left out, for a sheet reads closed candles. `quiet`: a coin whose spot had no trade in the 5 minutes has no spot row; after this many
    seconds it is taken as none */
export function contractRows(futures: Record<string, string>, spot: Record<string, string>, paid: Record<string, string>, now: number, quiet = 30): Contract5m {
  const out: Contract5m = { rows: [], paid: { t: [], rate: [] }, through: 0 }, hasSpot = Object.keys(spot).length > 0;
  for (const t of Object.keys(futures).map(Number).filter(Number.isSafeInteger).sort((a, b) => a - b)) {
    const f = parsed(futures[t]), got = spot[t] === undefined ? null : parsed(spot[t]), s = got?.[5] ? got : null; if (!f || !f[17]) continue;      // one that still runs is none: its first trades once stood for the whole of it
    if (hasSpot && !s && now < t + STEP + quiet) break;
    out.rows.push([t, num(f[3]), net(f[7], f[4]), net(f[8], f[5]), net(s?.[3], s?.[0]), net(s?.[4], s?.[1]), num(f[9]), num(f[11]), num(f[12]), num(f[13]), num(f[14]), null, num(f[5]), num(s?.[1])]);
    out.through = t + STEP;
  }
  for (const [t, r] of Object.entries(paid).map(([t, r]) => [Number(t), Number(r)]).filter(x => x.every(Number.isFinite)).sort((a, b) => a[0] - b[0])) { out.paid.t.push(t); out.paid.rate.push(r) }
  return out;
}
const hash = (r: Reply) => { if (r instanceof RedisReplyError) throw r; return hashOf(r) };      // a refusal is a failure of the source, not "nothing there"

export async function readLive(redis: Redis, ticker: string, now = Date.now() / 1000): Promise<Live> {
  const got = await redis.pipeline([...TIMEFRAMES.map(tf => ['HGETALL', `asset:bars:${tf}:${ticker}`]), ['HGETALL', `asset:derivatives:5m:${ticker}`], ['HGETALL', `asset:spot_taker:5m:${ticker}`], ['HGETALL', `asset:funding:${ticker}`]]), h = got.map(hash), n = TIMEFRAMES.length;
  return { bars: Object.fromEntries(TIMEFRAMES.map((tf, k) => [tf, Object.entries(h[k]).map(([b, x]) => candle(b, x)).filter((x): x is LiveRow => !!x).sort((a, z) => a.b - z.b)])), contract: contractRows(h[n], h[n + 1], h[n + 2], now) };
}
/** of every coin, in one round trip: `mark`, its newest two closed 5 minutes: whether anything has to be read again. `run`: the 5 minutes that run: they move the price, let a paper trade in and touch its stop, and nothing is computed on them */
export interface Glance { mark: string; run: LiveRow | null }
export async function glance(redis: Redis, tickers: readonly string[], now = Date.now() / 1000): Promise<Glance[]> {
  const open = Math.floor(now / STEP) * STEP, opens = [open - STEP, open - 2 * STEP].map(String), n = 4;
  const got = await redis.pipeline(tickers.flatMap(t => [...[`asset:bars:5m:${t}`, `asset:derivatives:5m:${t}`, `asset:spot_taker:5m:${t}`].map(k => ['HMGET', k, ...opens]), ['HMGET', `asset:bars:5m:${t}`, String(open)]]));
  for (const r of got) if (r instanceof RedisReplyError) throw r;
  return tickers.map((_, i) => { const mine = got.slice(n * i, n * i + n), row = (mine[3] as unknown[] | null)?.[0]; return { mark: mine.slice(0, 3).map(r => JSON.stringify(r)).join('|'), run: row ? candle(String(open), String(row)) : null } });
}
/** which of `tickers` have a perpetual contract whose 5 minutes are recorded */
export async function withContract(redis: Redis, tickers: readonly string[]): Promise<string[]> {
  const got = await redis.pipeline(tickers.map(t => ['HLEN', `asset:derivatives:5m:${t}`]));
  return tickers.filter((_, i) => { const r = got[i]; if (r instanceof RedisReplyError) throw r; return Number(r) > 0 });
}

export interface Joined { bars: Bars; live: number; /** live candles are there and do not lead back to the published ones */ gap: boolean; forming: number | null; /** the candle that runs, as far as it has come */ next: Running | null; /** closed live candles the published ones lack, before their last: no indicator reads them, a trade is ended by them (ERRORS M2057) */ lost: Running[] }
export interface Running { t: number; o: number; h: number; l: number; c: number }
export const running = (x: LiveRow): Running => ({ t: x.b, o: x.row[0], h: x.row[1], l: x.row[2], c: x.row[3] });
export function join(stored: Bars, rows: readonly LiveRow[], keep: number): Joined {
  const bars = slice(stored, Math.max(0, stored.t.length - keep)); let last = bars.t.at(-1) ?? null, live = 0, gap = false, forming: number | null = null, next: Joined['next'] = null;
  for (const x of rows) {
    if (last !== null && x.b <= last) continue;
    if (last === null || x.p !== last) { gap = true; break }
    if (!x.closed) { forming = x.row[3]; next = running(x); break }
    bars.t.push(x.b); COLS.slice(1).forEach((k, i) => bars[k].push(x.row[i])); last = x.b; live++;
  }
  const has = (t: number) => { let a = 0, z = bars.t.length; while (a < z) { const m = (a + z) >> 1; if (bars.t[m] < t) a = m + 1; else z = m } return bars.t[a] === t }, first = bars.t[0], until = stored.t.at(-1) ?? -Infinity, lost = rows.filter(x => x.closed && x.b > first && x.b < until && !has(x.b)).map(running);
  if (live) for (const k of COLS) bars[k] = Array.from(Float64Array.from(bars[k]));       // the room a push leaves is given back
  return { bars, live, gap, forming, next, lost };
}
