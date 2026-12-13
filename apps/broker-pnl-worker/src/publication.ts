/* The refresh: one publication -> the next snapshot (the screener-worker's rules, apps/screener-worker/src/refresh.ts,
   for this worker's files).

   1. GET /state every POLL_MS; act only when finished_at changes, never while a refresh runs; after a failed refresh of
      a publication the next try waits a backoff (60 s doubling to 16 min) unless a newer publication arrives.
   2. The publication must index broker_pnl-meta (GET /broker_pnl; before the publisher's first Broker P&L run there is
      none: the routes answer 404 broker_pnl_not_refreshed, as terminal-api does), the price xsection file and the broker
      day file of every session from the earliest preset start to as_of (the presets' window, held in memory). Every file
      is checked against BROKER_PNL_MAX_FILE_BYTES on the index before any grant.
   3. What is unchanged is not read again: the meta and the price file by sha256, a broker day the held snapshot (or the
      old-day cache) has with the same sha256. When nothing the snapshot reads changed, only its publication advances.
   4. Grants: POST /broker_pnl for the meta, POST /xsection for the price file and the broker days (batches of 16), each
      URL checked against the index's sha256 and size and the bucket origin. The files are read by TerminalClient (its
      disk cache by sha256 when BROKER_PNL_CACHE_DIR is set) in threads of their own, the price file (price-thread.ts)
      and the broker days (day-thread.ts): their JSON is parsed in those threads' heaps, released when they end, so the
      service keeps only the compact closes and days (README "Measured").
   5. Build: the session axis, the closes and factors (book.ts), the five presets walked (figures.ts buildPreset),
      then the swap, all-or-nothing: any failure keeps the previous snapshot serving and logs refresh_failed.
   Old days (a Custom range before the presets' window) are read on demand by OldDays from the same publication's index
   and kept in a least-recently-used cache of BROKER_PNL_OLD_DAYS days (a day leaving the presets' window, as YTD
   restarts in January, moves there).
   UD203 (demand.ts): with BROKER_PNL_IDLE_POLL_S above 0 the first load waits for the first request that names the
   Broker P&L (touch), rule 1's poll runs only while requests come, and the snapshot is let go after
   BROKER_PNL_IDLE_DROP_S without one (phase idle; logs broker_pnl_poll_paused, broker_pnl_poll_resumed,
   broker_pnl_released). */
import crypto from 'node:crypto';
import { Worker } from 'node:worker_threads';
import { DataError } from '../../edge-bff/backtest/src/core/datafile.ts';
import type { TerminalClient } from '../../backtest-worker/src/terminal.ts';
import { decodeBrokerDay, brokerDayDate } from '../../screener-worker/src/broker.ts';
import { errorFields, log } from '../../screener-worker/src/log.ts';
import type { Granted, IndexEntry, State, TerminalApi } from './api.ts';
import { CLOSES_FROM, dayFromRaw, parseMeta, rawDay } from './data.ts';
import type { BrokerRegistry, Closes, DayRecord, Meta, RawDay } from './data.ts';
import { Scratch, buildPreset } from './figures.ts';
import { baseSnapshot, snapshotBytes } from './book.ts';
import type { Snapshot } from './book.ts';
import { Demand } from './demand.ts';

export const POLL_MS = 60_000;
export const BACKOFF_MAX_STEPS = 4;              // 60 s, 120 s, 240 s, 480 s, 960 s at most
export const META = 'broker_pnl-meta';
export const PRICE = 'price';
const yieldTurn = () => new Promise<void>(r => setImmediate(r));

/** The broker day files of a publication's index: date -> {name, entry}. */
export function brokerDays(xsection: Record<string, IndexEntry>): Map<string, IndexEntry & { name: string }> {
  const out = new Map<string, IndexEntry & { name: string }>();
  for (const [name, e] of Object.entries(xsection)) { const d = brokerDayDate(name); if (d) out.set(d, { ...e, name }) }
  return out;
}

/** How broker day files become RawDays: in production a thread (day-thread.ts, whose heap is released when it ends);
    the tests read them inline through their fake fetch. */
export type RawReader = (files: (Granted & { name: string })[]) => Promise<RawDay[]>;
export const inlineDays = (client: TerminalClient): RawReader => files => Promise.all(files.map(async f => {
  const { doc } = await client.file({ url: f.url, sha256: f.sha256, bytes: f.bytes }, `The ${f.name} broker file`, f.name);
  return rawDay(decodeBrokerDay(doc, f.name, f.sha256));
}));
/** Reads broker days (grant, download, check, keep as DayRecords on the process's broker table). */
export class DayReader {
  private api: TerminalApi; private raw: RawReader; private reg: BrokerRegistry; private has?: (sha256: string) => Promise<boolean>;
  /** UD207: the days the last read() took from the disk cache without a grant (the refresh log's days_from_disk). */
  fromDisk = 0;
  /** `has` (UD207, EXEC-WAKE-FIXES): whether a file is in the disk cache by sha256 (BROKER_PNL_CACHE_DIR); such a day is
      read without a grant (the reading client takes it from the disk by its sha256, checked again). */
  constructor(api: TerminalApi, raw: RawReader, reg: BrokerRegistry, has?: (sha256: string) => Promise<boolean>) { this.api = api; this.raw = raw; this.reg = reg; this.has = has }
  async read(files: (IndexEntry & { name: string })[], stop?: () => void): Promise<DayRecord[]> {
    this.fromDisk = 0;
    if (!files.length) return [];
    const onDisk = new Set<string>();
    if (this.has) for (const f of files) if (await this.has(f.sha256)) onDisk.add(f.name);
    const want = new Map(files.map(f => [f.name, f]));
    const readWith = async (skip: Set<string>) => {
      const ask = files.filter(f => !skip.has(f.name)).map(f => f.name);
      const urls = ask.length ? await this.api.grant('xsection', ask, n => want.get(n)) : new Map<string, Granted>();
      stop?.();
      return this.raw(files.map(f => skip.has(f.name) ? { name: f.name, url: '', sha256: f.sha256, bytes: f.bytes } : { ...(urls.get(f.name) as Granted), name: f.name }));
    };
    let raw: RawDay[];
    try { raw = await readWith(onDisk); this.fromDisk = onDisk.size }
    // a disk copy that fails its check again is dropped by the client: read every day once more, each granted
    catch (e) { if (!onDisk.size) throw e; raw = await readWith(new Set()) }
    const got = new Map(raw.map(r => [r.name, r]));
    stop?.();
    return files.map(f => dayFromRaw(got.get(f.name) as RawDay, this.reg));
  }
}

/** Broker day files read in a thread of its own (day-thread.ts) under `heapMb`, each day transferred as it is read. */
export function daysInThread(options: Record<string, unknown>, heapMb: number): RawReader {
  return files => new Promise((resolve, reject) => {
    const w = new Worker(new URL('./day-thread.ts', import.meta.url), { workerData: { files: files.map(f => ({ name: f.name, url: f.url, sha256: f.sha256, bytes: f.bytes })), options },
      resourceLimits: { maxOldGenerationSizeMb: heapMb } });
    const out: RawDay[] = [];
    let settled = false;
    const fail = (e: Error) => { if (!settled) { settled = true; reject(e) } void w.terminate() };
    w.on('message', (m: { type: string; raw?: RawDay; error?: { code: string | null; message: string; field: string | null; details: unknown } }) => {
      if (m.type === 'day') out.push(m.raw as RawDay);
      else if (m.type === 'done') { settled = true; resolve(out); void w.terminate() }
      else if (m.type === 'error') {
        const er = m.error as NonNullable<typeof m.error>;
        fail(er.code && /^DATA_/.test(er.code) ? new DataError(er.code as 'DATA_INTEGRITY', er.message, er.field ?? undefined, (er.details ?? undefined) as Record<string, unknown> | undefined) : new Error(er.message));
      }
    });
    w.once('error', e => fail(new DataError('DATA_UNAVAILABLE', `The broker day files could not be read (the reading thread stopped: ${(e as { code?: string }).code ?? (e as Error).name}); BROKER_PNL_PRICE_HEAP_MB may be too low.`, 'broker_days')));
    w.once('exit', code => fail(new DataError('DATA_UNAVAILABLE', `The broker day files' reading thread ended (${code}) before it answered.`, 'broker_days')));
  });
}

/** The old days a Custom range reads, kept least recently used first out (key: name and sha256, so a rewritten day is
    another key). */
export class OldDays {
  private lru = new Map<string, DayRecord>(); private inflight = new Map<string, Promise<DayRecord>>(); private used = new Map<string, number>();
  /** UD159: the old days not read for `idle` ms leave (server.ts sweeps them with the answer caches) */
  sweep(idle: number, now = Date.now()): number { let n = 0; for (const [k, t] of this.used) if (now - t >= idle) { this.lru.delete(k); this.used.delete(k); n++ } return n }
  private reader: DayReader; private max: number;
  stats = { read: 0, hits: 0 };
  constructor(reader: DayReader, max: number) { this.reader = reader; this.max = max }
  private static key = (name: string, sha: string) => `${name}:${sha}`;
  get size(): { days: number; bytes: number } { let bytes = 0; for (const r of this.lru.values()) bytes += r.bytes; return { days: this.lru.size, bytes } }
  peek(name: string, sha: string): DayRecord | undefined { return this.lru.get(OldDays.key(name, sha)) }
  put(rec: DayRecord): void {
    if (this.max <= 0) return;
    const k = OldDays.key(rec.name, rec.sha256);
    this.lru.delete(k); this.lru.set(k, rec); this.used.set(k, Date.now());
    while (this.lru.size > this.max) { const o = this.lru.keys().next().value as string; this.lru.delete(o); this.used.delete(o) }
  }
  /** The days of `files`: cached ones at once, the others read (one read per file even when asked twice at once). */
  async get(files: (IndexEntry & { name: string })[], stop?: () => void): Promise<DayRecord[]> {
    const out: (DayRecord | Promise<DayRecord>)[] = [], missing: (IndexEntry & { name: string })[] = [];
    for (const f of files) {
      const k = OldDays.key(f.name, f.sha256), hit = this.lru.get(k);
      if (hit) { this.lru.delete(k); this.lru.set(k, hit); this.used.set(k, Date.now()); this.stats.hits++; out.push(hit); continue }
      const p = this.inflight.get(k);
      if (p) { out.push(p); continue }
      missing.push(f);
      out.push(f as unknown as DayRecord);          // placeholder, replaced below
    }
    if (missing.length) {
      const batch = this.reader.read(missing, stop);
      missing.forEach((f, i) => {
        const k = OldDays.key(f.name, f.sha256);
        const p = batch.then(recs => { this.put(recs[i]); this.stats.read++; return recs[i] }).finally(() => this.inflight.delete(k));
        this.inflight.set(k, p);
        out[out.indexOf(f as unknown as DayRecord)] = p;
      });
    }
    return Promise.all(out);
  }
}

export interface Held { snap: Snapshot; closes: Closes }
export interface RefreshOptions {
  api: TerminalApi; reader: DayReader; oldDays: OldDays; reg: BrokerRegistry; maxFileBytes: number;
  /** the price file's closes (production: closesInThread) */
  closes(file: Granted): Promise<Closes>;
  onSnapshot(s: Snapshot, held: Snapshot | null): void;
  /** UD203: when the Broker P&L is asked for (absent: loaded at start, polled all day, never let go) */
  demand?: Demand;
}
/** idle (UD203): nothing held, no request asked for it lately; the next request loads it */
export type Phase = 'idle' | 'loading' | 'refreshing' | 'ready' | 'failed_keeping_previous' | 'failed' | 'not_published';

export class Refresher {
  private o: RefreshOptions; private running = false; private timer: NodeJS.Timeout | null = null;
  private failedFor: string | null = null; private failures = 0; private retryAt = 0; private paused = false;
  held: Held | null = null; phase: Phase; lastError: { code: string | null; message: string } | null = null;
  readonly demand: Demand;
  constructor(o: RefreshOptions) { this.o = o; this.demand = o.demand ?? new Demand(0, 0); this.phase = this.demand.lazy ? 'idle' : 'loading' }

  /** Polls every POLL_MS (UD203: only while the Broker P&L is asked for; a lazy part loads on its first request). */
  start(): void { if (!this.demand.lazy) void this.tick(); this.timer = setInterval(() => this.poll(), POLL_MS); this.timer.unref?.() }
  stop(): void { if (this.timer) clearInterval(this.timer); this.timer = null }
  /** UD203: a request names the Broker P&L: a part idle or never loaded polls (and so loads) at once */
  touch(): void {
    const was = this.demand.touch();
    if (was && this.paused) { this.paused = false; log('info', 'broker_pnl_poll_resumed', {}) }
    if (was || !this.held) void this.tick();
  }
  /** The timer's turn: let the snapshot go when it expired (UD203), poll while asked for, else pause (logged once). */
  poll(): void {
    if (this.demand.expired() && this.held && !this.running) { this.release(); return }
    if (this.demand.active()) { void this.tick(); return }
    if (!this.paused && this.demand.lastUsed) { this.paused = true; log('info', 'broker_pnl_poll_paused', { idle_s: this.demand.idleFor() }) }
  }
  /** UD203: the snapshot let go (its days, closes and presets); the next request loads the publication again. */
  release(): void {
    const h = this.held;
    if (!h || this.running) return;
    this.held = null; this.phase = 'idle';
    const memoryBytes = h.snap.memory.reduce((n, v) => n + (v?.rec.bytes ?? 0), 0);
    log('info', 'broker_pnl_released', { sid: h.snap.sid, idle_s: this.demand.idleFor(), memory_bytes: memoryBytes, snapshot_bytes: snapshotBytes(h.snap), rss: process.memoryUsage().rss });
  }
  /** One poll (never two at once). */
  async tick(): Promise<void> {
    if (this.running) return;
    this.running = true;
    if (!this.held && this.phase === 'idle') this.phase = 'loading';
    try { await this.refresh() } catch (e) { log('error', 'refresh_crashed', errorFields(e, true)) } finally { this.running = false }
  }

  private async refresh(): Promise<void> {
    let st: State;
    try { st = await this.o.api.state() }
    catch (e) { log('warn', 'refresh_state_unavailable', errorFields(e)); if (!this.held) this.fail(null, e); return }
    const held = this.held?.snap ?? null;
    if (held && st.finished_at === held.finished_at) return;
    if (this.failedFor === st.finished_at && Date.now() < this.retryAt) return;
    const t0 = performance.now(), fields: Record<string, unknown> = { published_at: st.finished_at };
    if (held) this.phase = 'refreshing';
    try {
      const page = await this.o.api.pageIndex();
      const metaEntry = page.files[META];
      if (!metaEntry) {
        if (!held) this.phase = 'not_published';
        log('info', 'refresh_not_published', { published_at: st.finished_at, reason: 'the publication indexes no broker_pnl-meta (the publisher has not run the Broker P&L yet)' });
        this.lastError = null;
        return;
      }
      const priceEntry = st.xsection[PRICE];
      if (!priceEntry) throw new DataError('DATA_UNAVAILABLE', `The publication of ${st.finished_at} indexes no price cross-sectional file.`, PRICE);
      this.cap(META, metaEntry); this.cap(PRICE, priceEntry);
      // the meta
      let meta: Meta;
      if (held && held.metaSha === metaEntry.sha256) meta = held.meta;
      else {
        const g = await this.o.api.grant('broker_pnl', [META], n => (n === META ? metaEntry : undefined));
        meta = parseMeta(await this.o.api.readJson(g.get(META) as Granted, 'The broker_pnl-meta file'));
      }
      // the broker days of the presets' window, each indexed
      const days = brokerDays(st.xsection);
      const sIdx = new Map(meta.sessions.map((d, k) => [d, k]));
      const memFrom = Math.min(...meta.periods.map(p => sIdx.get(p.from) as number));
      const need = meta.sessions.slice(memFrom);
      const absent = need.filter(d => !days.has(d));
      if (absent.length)
        throw new DataError('DATA_UNAVAILABLE', `The publication of ${st.finished_at} indexes no broker day file for ${absent.length} session(s) of the presets' window (${absent.slice(0, 3).join(', ')}${absent.length > 3 ? ', ...' : ''}); the publisher writes them (verification/screener/P4_BROKER_DAYS.md; its broker-days mode fills a window at once).`, 'broker_days', { missing: absent.length });
      for (const d of need) this.cap(`broker-${d}`, days.get(d) as IndexEntry);
      const sid = crypto.createHash('sha256').update([metaEntry.sha256, priceEntry.sha256, ...[...days].sort().map(([d, e]) => `${d}:${e.sha256}`)].join('\n')).digest('hex').slice(0, 16);
      if (held && held.sid === sid) {               // nothing the snapshot reads changed: the publication advances
        held.finished_at = st.finished_at;
        this.succeeded();
        log('info', 'refresh_skipped', { published_at: st.finished_at, sid, reason: 'same files', ms: Math.round(performance.now() - t0) });
        return;
      }
      // the days: carried from the held snapshot or the old-day cache when their sha256 is the same, else read
      const loaded = new Map<string, DayRecord>(), toRead: (IndexEntry & { name: string })[] = [];
      for (const d of need) {
        const e = days.get(d) as IndexEntry & { name: string }, k = held?.sIdx.get(d);
        const mine = k !== undefined ? held?.memory[k]?.rec : undefined;
        const rec = mine && mine.sha256 === e.sha256 ? mine : this.o.oldDays.peek(e.name, e.sha256);
        if (rec) loaded.set(d, rec); else toRead.push(e);
      }
      // UD207 (EXEC-WAKE-FIXES, the user 2026-12-13): the days and the closes are read at the same time (each its own
      // thread; before, one after the other: days 16.8 s then price 15.3 s on 2026-12-12)
      const readDays = async () => {
        const tr = performance.now();
        for (const rec of await this.o.reader.read(toRead.sort((x, y) => (x.name < y.name ? 1 : -1)))) loaded.set(rec.date, rec);
        Object.assign(fields, { days: need.length, days_carried: need.length - toRead.length, days_read: toRead.length, days_from_disk: this.o.reader.fromDisk,
          days_bytes: toRead.reduce((s, e) => s + e.bytes, 0), days_ms: Math.round(performance.now() - tr) });
      };
      const readCloses = async (): Promise<Closes> => {
        if (this.held && held && held.priceSha === priceEntry.sha256) return this.held.closes;
        const tp = performance.now();
        const g = await this.o.api.grant('xsection', [PRICE], n => (n === PRICE ? priceEntry : undefined));
        const c = await this.o.closes(g.get(PRICE) as Granted);
        Object.assign(fields, { price_rows: c.rows, price_ms: Math.round(performance.now() - tp) });
        return c;
      };
      const tl = performance.now();
      const [, closes] = await Promise.all([readDays(), readCloses()]);
      fields.load_ms = Math.round(performance.now() - tl);
      // build: the axis, then the presets, one event-loop turn apart (the held snapshot keeps answering meanwhile)
      const tb = performance.now();
      const snap = baseSnapshot({ sid, finished_at: st.finished_at, meta, metaSha: metaEntry.sha256, priceSha: priceEntry.sha256, closes, days: loaded,
        dayEntries: days, reg: this.o.reg });
      const scr = new Scratch(), presets: Record<string, unknown> = {};
      for (const p of meta.periods) {
        await yieldTurn();
        const pre = buildPreset(snap, p.key, p.from, scr);
        snap.presets.set(p.key, pre);
        presets[p.key] = { from: p.from, sessions: pre.W, sides: pre.sides, holding: pre.holding, stocks: pre.stocks, ms: pre.ms };
      }
      // days leaving the presets' window stay readable as old days
      if (held) for (let k = held.memFrom; k < held.S.length; k++) { const r = held.memory[k]?.rec; if (r && !loaded.has(r.date)) this.o.oldDays.put(r) }
      const previous = held;
      this.held = { snap, closes };
      this.o.onSnapshot(snap, previous);
      this.succeeded();
      const memoryBytes = [...loaded.values()].reduce((s, r) => s + r.bytes, 0);
      log('info', 'refresh', { ...fields, sid, as_of: meta.as_of, calculated_at: meta.calculated_at, sessions: meta.sessions.length, memory_from: meta.sessions[memFrom],
        presets, build_ms: Math.round(performance.now() - tb), memory_bytes: memoryBytes, snapshot_bytes: snapshotBytes(snap), anomalies: snap.anomalies,
        ms: Math.round(performance.now() - t0), rss: process.memoryUsage().rss });
    } catch (e) {
      this.fail(st.finished_at, e, fields, t0);
    }
  }
  private cap(name: string, e: IndexEntry): void {
    if (e.bytes > this.o.maxFileBytes)
      throw new DataError('DATA_INTEGRITY', `The ${name} file has ${e.bytes} bytes; BROKER_PNL_MAX_FILE_BYTES allows ${this.o.maxFileBytes}.`, name, { limit: 'file_bytes', allowed: this.o.maxFileBytes, needed: e.bytes });
  }
  private succeeded(): void { this.phase = 'ready'; this.failedFor = null; this.failures = 0; this.lastError = null }
  private fail(finished: string | null, e: unknown, fields: Record<string, unknown> = {}, t0 = performance.now()): void {
    if (finished && this.failedFor === finished) this.failures++; else { this.failedFor = finished; this.failures = 1 }
    const wait = POLL_MS * 2 ** Math.min(this.failures - 1, BACKOFF_MAX_STEPS);
    this.retryAt = Date.now() + wait;
    this.phase = this.held ? 'failed_keeping_previous' : 'failed';
    const x = e as { code?: string; message?: string };
    this.lastError = { code: typeof x?.code === 'string' ? x.code : null, message: typeof x?.message === 'string' ? x.message : String(e) };
    log('error', 'refresh_failed', { ...fields, ...errorFields(e, !(e instanceof DataError)), keeping_previous: !!this.held, retry_in_ms: wait, ms: Math.round(performance.now() - t0) });
  }
}

/** The price file's closes, read in a thread of its own (price-thread.ts) under `heapMb`. */
export function closesInThread(file: Granted, options: Record<string, unknown>, heapMb: number): Promise<Closes> {
  return new Promise((resolve, reject) => {
    const w = new Worker(new URL('./price-thread.ts', import.meta.url), { workerData: { file: { url: file.url, sha256: file.sha256, bytes: file.bytes }, options, from: CLOSES_FROM },
      resourceLimits: { maxOldGenerationSizeMb: heapMb } });
    let settled = false;
    w.once('message', (m: { ok: boolean; closes?: Closes; error?: { code: string | null; message: string; field: string | null; details: unknown } }) => {
      settled = true;
      if (m.ok) resolve(m.closes as Closes);
      else {
        const er = m.error as NonNullable<typeof m.error>;
        reject(er.code && /^DATA_/.test(er.code) ? new DataError(er.code as 'DATA_INTEGRITY', er.message, er.field ?? undefined, (er.details ?? undefined) as Record<string, unknown> | undefined) : new Error(er.message));
      }
      void w.terminate();
    });
    w.once('error', e => { if (!settled) { settled = true; reject(new DataError('DATA_UNAVAILABLE', `The price file could not be read (the reading thread stopped: ${(e as { code?: string }).code ?? (e as Error).name}); BROKER_PNL_PRICE_HEAP_MB may be too low.`, PRICE)) } });
    w.once('exit', code => { if (!settled) { settled = true; reject(new DataError('DATA_UNAVAILABLE', `The price file's reading thread ended (${code}) before it answered.`, PRICE)) } });
  });
}
