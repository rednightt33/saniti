/* The worker's terminal-api client: the four routes it reads, with its own service key only, never the gateway key
   (UD132; config.ts TERMINAL_PROXY_KEY; terminal-api opens /xsection and the family's files to it by XSECTION_SERVICES
   and PAGE_FILE_SERVICES in apps/terminal-api/app/main.py). The screener-worker's TerminalApi rules
   (apps/screener-worker/src/refresh.ts): the key goes to terminal-api only and is never logged, network errors and 5xx
   are retried with backoff, every body is read under a cap, 404 is DATA_MISSING, another refusal DATA_UNAVAILABLE, a
   malformed answer DATA_INTEGRITY.

   GET  /state            the publication: finished_at and the xsection index (the price file and the broker days
                          `broker-YYYY-MM-DD`, publisher.py publish_broker_days)
   POST /xsection {names} presigned URLs of xsection files (at most XSECTION_MAX_NAMES per call)
   GET  /broker_pnl       the page family's index of the publication: {finished_at, files: {name: {sha256, bytes, rows,
                          as_of}}} (terminal-api page_routes)
   POST /broker_pnl       presigned URLs of the family's files by name (the worker reads broker_pnl-meta)
   GET, POST /leaderboard the same for the Leaderboard family (EXEC-LEADERBOARD: the worker reads leaderboard-day)

   The files themselves: the columnar xsection files go through TerminalClient.file (sha256 and size, inflated under the
   cap, decoded); the meta file is no columnar document, so readJson checks it the same way here. Every URL must be on
   BROKER_PNL_FILE_ORIGIN. */
import zlib from 'node:zlib';
import { DataError, sha256Bytes } from '../../edge-bff/backtest/src/core/datafile.ts';
import { fileOriginOf } from '../../backtest-worker/src/terminal.ts';
import { log } from '../../screener-worker/src/log.ts';

export const API = '/api/terminal/v1';
export const PROXY_HEADER = 'x-terminal-proxy-key';
export const XSECTION_MAX_NAMES = 16;            // terminal-api MAX_XSECTION_NAMES
export const FAMILY = 'broker_pnl';
export type Family = typeof FAMILY | 'leaderboard';
const NAME = /^[a-z0-9][a-z0-9_-]{0,31}$/;       // terminal-api XSECTION_NAME and the page names
const SHA = /^[0-9a-f]{64}$/;

export interface IndexEntry { sha256: string; bytes: number; rows: number; as_of: string | null }
export interface State { finished_at: string; xsection: Record<string, IndexEntry> }
export interface PageIndex { finished_at: string; files: Record<string, IndexEntry> }
export interface Granted { name: string; url: string; sha256: string; bytes: number }
export interface ApiOptions { url: string; proxyKey: string; retries: number; retryBaseMs: number; timeoutMs: number; maxBytes: number; fileOrigin: string; fetch?: typeof fetch }

const sleep = (ms: number) => new Promise<void>(r => setTimeout(r, ms));

function entryOf(e: any): IndexEntry | null {
  if (!e || typeof e !== 'object' || typeof e.sha256 !== 'string' || !SHA.test(e.sha256) || !Number.isSafeInteger(e.bytes) || e.bytes < 1
      || !Number.isSafeInteger(e.rows) || e.rows < 0) return null;
  return { sha256: e.sha256, bytes: e.bytes, rows: e.rows, as_of: typeof e.as_of === 'string' ? e.as_of : null };
}

/** A body read as a stream, dropped once it passes `cap` bytes (the error `tooLarge` then). */
async function readCapped(res: Response, cap: number, tooLarge: () => Error): Promise<Uint8Array> {
  const reader = res.body?.getReader();
  if (!reader) return new Uint8Array(0);
  const parts: Uint8Array[] = []; let n = 0;
  for (;;) {
    const { done, value } = await reader.read();
    if (done) break;
    n += value.byteLength;
    if (n > cap) { await reader.cancel().catch(() => {}); throw tooLarge() }
    parts.push(value);
  }
  const out = new Uint8Array(n); let at = 0;
  for (const p of parts) { out.set(p, at); at += p.byteLength }
  return out;
}

export class TerminalApi {
  private o: ApiOptions; private fetch: typeof fetch; private onBucket: (url: string) => boolean;
  stats = { requests: 0, retries: 0 };
  constructor(o: ApiOptions) {
    const onBucket = fileOriginOf(o.fileOrigin);
    if (!onBucket) throw new Error('TerminalApi: fileOrigin must be an origin pattern (fileOriginOf).');
    this.o = { ...o, url: o.url.replace(/\/+$/, '') }; this.fetch = o.fetch ?? globalThis.fetch; this.onBucket = onBucket;
  }
  get fileOrigin(): (url: string) => boolean { return this.onBucket }

  /** One call with the retry rule (network errors and 5xx retried; any other status answered as it is). */
  private async call(method: 'GET' | 'POST', p: string, body: unknown, what: string, field: string): Promise<any> {
    const headers: Record<string, string> = { [PROXY_HEADER]: this.o.proxyKey, accept: 'application/json' };
    if (body !== undefined) headers['content-type'] = 'application/json';
    for (let attempt = 0; ; attempt++) {
      let status = 0, bytes: Uint8Array | null = null, failure = '';
      try {
        this.stats.requests++;
        const res = await this.fetch(this.o.url + API + p, { method, headers, body: body === undefined ? undefined : JSON.stringify(body), redirect: 'error', signal: AbortSignal.timeout(this.o.timeoutMs) });
        status = res.status;
        bytes = await readCapped(res, this.o.maxBytes, () => new DataError('DATA_UNAVAILABLE', `${what}: terminal-api answered more than ${this.o.maxBytes} bytes.`, field));
      } catch (e) { if (e instanceof DataError) throw e; failure = (e as Error)?.name || 'Error' }
      if (status && status < 500) {
        let j: any = null;
        try { j = bytes && bytes.byteLength ? JSON.parse(new TextDecoder().decode(bytes)) : null } catch { /* below */ }
        if (status === 200) {
          if (!j || typeof j !== 'object') throw new DataError('DATA_INTEGRITY', `${what}: terminal-api answered something that is not JSON.`, field);
          return j;
        }
        const code = j && typeof j.error === 'string' ? j.error : null;
        throw new DataError(status === 404 ? 'DATA_MISSING' : 'DATA_UNAVAILABLE', `${what}: terminal-api answered ${status}${code ? ` (${code})` : ''}.`, field, { status, ...(code ? { upstream: code } : {}) });
      }
      if (attempt >= this.o.retries)
        throw new DataError('DATA_UNAVAILABLE', `${what} ${status ? `answered ${status}` : `could not be reached (${failure})`}${attempt ? ` after ${attempt + 1} tries` : ''}.`, field, status ? { status } : { network: failure });
      this.stats.retries++;
      log('info', 'terminal_retry', { what, attempt: attempt + 1, ...(status ? { status } : { error: failure }) });
      await sleep(this.o.retryBaseMs * 2 ** attempt);
    }
  }

  /** GET /state: the publication and its xsection index (an entry that is not {sha256, bytes, rows} is refused). */
  async state(): Promise<State> {
    const j = await this.call('GET', '/state', undefined, 'The publication state', 'state');
    if (typeof j.finished_at !== 'string' || !j.finished_at) throw new DataError('DATA_INTEGRITY', 'terminal-api /state: no finished_at.', 'state');
    const xsection: Record<string, IndexEntry> = {};
    if (j.xsection !== null && j.xsection !== undefined) {
      if (typeof j.xsection !== 'object' || Array.isArray(j.xsection)) throw new DataError('DATA_INTEGRITY', 'terminal-api /state: xsection is not an index.', 'state');
      for (const [name, e] of Object.entries(j.xsection as Record<string, unknown>)) {
        const entry = entryOf(e);
        if (!NAME.test(name) || !entry) throw new DataError('DATA_INTEGRITY', `terminal-api /state: the xsection entry ${JSON.stringify(name).slice(0, 40)} is not {key, sha256, bytes, rows, as_of}.`, 'state');
        xsection[name] = entry;
      }
    }
    return { finished_at: j.finished_at, xsection };
  }

  /** GET /broker_pnl (or /leaderboard): the family's index of the publication; null when the publication has none
      (terminal-api answers an empty index before the publisher's first run of the family). */
  async pageIndex(family: Family = FAMILY): Promise<PageIndex> {
    const j = await this.call('GET', `/${family}`, undefined, family === FAMILY ? 'The Broker P&L file index' : `The ${family} file index`, family);
    if (typeof j.finished_at !== 'string' || !j.files || typeof j.files !== 'object' || Array.isArray(j.files))
      throw new DataError('DATA_INTEGRITY', `terminal-api /${family}: no finished_at or files.`, family);
    const files: Record<string, IndexEntry> = {};
    for (const [name, e] of Object.entries(j.files as Record<string, unknown>)) {
      const entry = entryOf(e);
      if (!NAME.test(name) || !entry) throw new DataError('DATA_INTEGRITY', `terminal-api /${family}: the entry ${JSON.stringify(name).slice(0, 40)} is not {sha256, bytes, rows, as_of}.`, family);
      files[name] = entry;
    }
    return { finished_at: j.finished_at, files };
  }

  /** Presigned URLs of `names` (POST /xsection in batches of XSECTION_MAX_NAMES, or POST /broker_pnl), each checked
      against the index entry the caller holds (`want`: the same sha256 and size, else the publication moved on:
      DATA_UNAVAILABLE, retried by the next refresh) and the bucket origin. */
  async grant(route: 'xsection' | Family, names: readonly string[], want: (name: string) => IndexEntry | undefined): Promise<Map<string, Granted>> {
    const out = new Map<string, Granted>();
    for (let k = 0; k < names.length; k += XSECTION_MAX_NAMES) {
      const batch = names.slice(k, k + XSECTION_MAX_NAMES);
      const j = await this.call('POST', `/${route}`, { names: batch }, `The ${route} files`, route);
      if (!Array.isArray(j.files)) throw new DataError('DATA_INTEGRITY', `terminal-api /${route}: no files.`, route);
      for (const f of j.files as any[]) {
        if (!f || typeof f.name !== 'string' || typeof f.url !== 'string' || !/^https?:\/\//.test(f.url) || typeof f.sha256 !== 'string' || !Number.isSafeInteger(f.bytes))
          throw new DataError('DATA_INTEGRITY', `terminal-api /${route}: a file has no valid name, url, sha256 or bytes.`, route);
        const w = want(f.name);
        if (!w || w.sha256 !== f.sha256 || w.bytes !== f.bytes)
          throw new DataError('DATA_UNAVAILABLE', `terminal-api /${route} granted ${f.name} of another publication than the index read (a newer run is being served); the next refresh reads it again.`, f.name);
        if (!this.onBucket(f.url)) throw new DataError('DATA_INTEGRITY', `terminal-api /${route} answered a URL for ${f.name} that is not on the bucket origin (BROKER_PNL_FILE_ORIGIN).`, f.name);
        out.set(f.name, { name: f.name, url: f.url, sha256: f.sha256, bytes: f.bytes });
      }
      for (const n of batch) if (!out.has(n)) throw new DataError('DATA_INTEGRITY', `terminal-api /${route} granted no URL for ${n}.`, n);
    }
    return out;
  }

  /** A gzip JSON file that is no columnar document (broker_pnl-meta): downloaded without credentials from its presigned
      URL, checked against its size and sha256, inflated under maxBytes, parsed. */
  async readJson(f: Granted, what: string): Promise<unknown> {
    if (!this.onBucket(f.url)) throw new DataError('DATA_INTEGRITY', `${what}: the URL is not on the bucket origin (BROKER_PNL_FILE_ORIGIN).`, f.name);
    for (let attempt = 0; ; attempt++) {
      let res: Response | null = null, failure = '';
      try { res = await this.fetch(f.url, { method: 'GET', redirect: 'error', signal: AbortSignal.timeout(this.o.timeoutMs) }) }
      catch (e) { failure = (e as Error)?.name || 'Error' }
      if (res && res.status < 500) {
        if (res.status !== 200) throw new DataError(res.status === 404 ? 'DATA_MISSING' : 'DATA_UNAVAILABLE', `${what}: the bucket answered ${res.status}.`, f.name, { status: res.status });
        const raw = await readCapped(res, f.bytes, () => new DataError('DATA_INTEGRITY', `${what} has more than the ${f.bytes} bytes its index says.`, f.name));
        if (raw.byteLength !== f.bytes) throw new DataError('DATA_INTEGRITY', `${what} has ${raw.byteLength} bytes; the index says ${f.bytes}.`, f.name);
        if (await sha256Bytes(raw) !== f.sha256) throw new DataError('DATA_INTEGRITY', `${what} does not match its index sha256.`, f.name);
        let text: string;
        try { text = zlib.gunzipSync(raw, { maxOutputLength: this.o.maxBytes }).toString('utf8') }
        catch { throw new DataError('DATA_INTEGRITY', `${what} is not gzip, or inflates to more than ${this.o.maxBytes} bytes.`, f.name) }
        try { return JSON.parse(text) } catch { throw new DataError('DATA_INTEGRITY', `${what} is not valid JSON.`, f.name) }
      }
      if (attempt >= this.o.retries) throw new DataError('DATA_UNAVAILABLE', `${what} ${res ? `answered ${res.status}` : `could not be reached (${failure})`}.`, f.name);
      this.stats.retries++;
      await sleep(this.o.retryBaseMs * 2 ** attempt);
    }
  }
}
