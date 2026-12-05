/* Shared test helpers: a snapshot built from a synthetic market through the refresh's own decoders, the configuration
   of a local worker, the log collector, HTTP calls to a worker. */
import zlib from 'node:zlib';
import { decodeColumnar } from '../../edge-bff/backtest/src/core/datafile.ts';
import { decodeBrokerDay } from '../../screener-worker/src/broker.ts';
import { setLogSink } from '../../screener-worker/src/log.ts';
import { loadConfig } from '../src/config.ts';
import type { Config } from '../src/config.ts';
import { BrokerRegistry, closesOf, dayRecord, parseMeta } from '../src/data.ts';
import type { DayRecord } from '../src/data.ts';
import { buildPreset } from '../src/figures.ts';
import type { DayAt } from '../src/figures.ts';
import { baseSnapshot, viewOf } from '../src/snapshot.ts';
import type { Snapshot } from '../src/snapshot.ts';
import { brokerDays } from '../src/refresh.ts';
import { publish } from './market.ts';
import type { Market } from './market.ts';

export const KEY = 'w'.repeat(40);
export const PROXY = 'p'.repeat(40);
export const OWNER_A = 'a'.repeat(16), OWNER_B = 'b'.repeat(16);

/** The snapshot the refresh would build from the market's published files; `dayAt` reads every session's day (the
    snapshot's memory holds the presets' window only). */
export async function snapshotOf(m: Market, reg = new BrokerRegistry()): Promise<Snapshot & { dayAt: DayAt }> {
  const { xsection, page } = publish(m);
  const meta = parseMeta(JSON.parse(zlib.gunzipSync(page['broker_pnl-meta'].body).toString()));
  const closes = closesOf(await decodeColumnar(xsection.price.body));
  const days = new Map<string, DayRecord>();
  for (const d of m.sessions) {
    const e = xsection[`broker-${d}`];
    days.set(d, dayRecord(decodeBrokerDay(await decodeColumnar(e.body), `broker-${d}`, e.sha256), reg));
  }
  const entries = brokerDays(Object.fromEntries(Object.entries(xsection).map(([n, e]) => [n, { sha256: e.sha256, bytes: e.bytes, rows: e.rows, as_of: e.as_of }])));
  const snap = baseSnapshot({ sid: 'test', finished_at: 'f1', meta, metaSha: page['broker_pnl-meta'].sha256, priceSha: xsection.price.sha256, closes, days, dayEntries: entries, reg });
  for (const p of meta.periods) snap.presets.set(p.key, buildPreset(snap, p.key, p.from));
  const views = meta.sessions.map(d => viewOf(days.get(d) as DayRecord, snap.stocks));
  return Object.assign(snap, { dayAt: ((k: number) => views[k]) as DayAt });
}

/** Every limit set (no default exists); overrides by variable name. */
export function envFor(url: string, over: Record<string, string> = {}): Record<string, string> {
  return {
    BROKER_PNL_WORKER_KEY: KEY, TERMINAL_URL: url, TERMINAL_PROXY_KEY: PROXY, BROKER_PNL_FILE_ORIGIN: 'https://bucket.test',
    BROKER_PNL_DOWNLOAD_CONCURRENCY: '4', BROKER_PNL_DOWNLOAD_RETRIES: '0', BROKER_PNL_RETRY_BASE_MS: '1', BROKER_PNL_HTTP_TIMEOUT_MS: '5000',
    BROKER_PNL_MAX_FILE_BYTES: String(32 * 1024 * 1024), BROKER_PNL_MAX_INFLATED_BYTES: String(256 * 1024 * 1024), BROKER_PNL_PRICE_HEAP_MB: '256',
    BROKER_PNL_OLD_DAYS: '40', BROKER_PNL_QUEUE: '16', BROKER_PNL_OWNER_QUEUE: '8', BROKER_PNL_OWNER_INFLIGHT: '1', BROKER_PNL_RUNNING: '2',
    BROKER_PNL_CUSTOM_RUNNING: '1', BROKER_PNL_AGGREGATE_DEADLINE_MS: '20000', BROKER_PNL_CUSTOM_DEADLINE_MS: '60000',
    BROKER_PNL_AGGREGATE_CACHE: '64', BROKER_PNL_CUSTOM_CACHE: '2', BROKER_PNL_MAX_REQUEST_BYTES: '16384',
    ...over,
  };
}
export const configFor = (url: string, over: Record<string, string> = {}): Config => loadConfig(envFor(url, over));

/** Log lines (parsed) while a test runs. */
export function captureLogs(): { lines: Record<string, any>[]; events(name: string): Record<string, any>[] } {
  const lines: Record<string, any>[] = [];
  setLogSink(l => { try { lines.push(JSON.parse(l)) } catch { /* not ours */ } });
  return { lines, events: name => lines.filter(l => l.event === name) };
}

export interface Answer { status: number; headers: Headers; body: any; text: string }
export async function call(base: string, method: string, path: string, body?: unknown, headers: Record<string, string> = { 'x-broker-pnl-worker-key': KEY }): Promise<Answer> {
  const res = await fetch(base + path, { method, headers: { 'content-type': 'application/json', ...headers }, body: body === undefined ? undefined : typeof body === 'string' ? body : JSON.stringify(body) });
  const text = await res.text();
  let parsed: any = null;
  try { parsed = JSON.parse(text) } catch { /* not JSON */ }
  return { status: res.status, headers: res.headers, body: parsed, text };
}
