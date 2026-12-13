/* What the worker reads, checked and kept compact (verification/broker_pnl/CONTRACT.md sections 3 and 4):

   - the meta file `broker_pnl-meta` (apps/terminal-publisher/broker_pnl.py build): the broker date (as_of), the refresh
     stamp (calculated_at), the preset periods {key, from, sessions}, the sessions (every broker date from 2025-01-02 to
     as_of), the common stocks (feature_09_universe) and the broker basis decisions the walk applies (UD122);
   - the price xsection file (publisher.py xsection_price: every final daily row): kept as each ticker's closes from
     CLOSES_FROM on, with the last close before it;
   - one broker day file per session (`broker-YYYY-MM-DD`, publisher.py broker_day_doc, checked by the screener-worker's
     decodeBrokerDay): kept as a DayRecord, the Regular board rows only (UD117): per ticker its traded value (the sum of
     every Regular row's buy value, the SQL's tv) and the rows whose lots do not net to 0, each with its broker-side, its
     net lots n0 and the price of its net side p0 (CONTRACT section 4: buy value / (buy lots x 100) on a net-buy day,
     sell value / (sell lots x 100) on a net-sell day), before any basis factor (the snapshot applies the factors, so a
     day read once serves every snapshot whatever its basis decisions).

   n0 is the numeric difference PostgreSQL takes ((buy_lots - sell_lots)::double precision): whole lots subtract
   exactly as doubles; odd lots (fractions) are subtracted as the decimals the file wrote, then rounded once
   (exactDiff), so n0 is the SQL's double to the bit. The traded value is summed the same way. */
import { DataError } from '../../edge-bff/backtest/src/core/datafile.ts';
import type { BrokerDay } from '../../screener-worker/src/broker.ts';
import type { Basis } from '../../edge-bff/broker_pnl/src/model.ts';

export const SCHEMA_VERSION = 1;
export const PERIODS = ['20D', '1M', '3M', '6M', 'YTD'] as const;
export const FIRST_DATE = '2025-01-02';           // CONTRACT 1B: the beta reads from 2025-01-02 (terminal-api FIRST_DATE)
export const CLOSES_FROM = FIRST_DATE;            // closes kept from here, with each ticker's last close before it
export const BASIS_COLUMNS = ['t', 'ex', 'type', 'factor', 'status', 'decided'];
const BASIS_STATUSES = ['terms', 'same', 'pending', 'unresolved'];
export const TICKER = /^[A-Z0-9]{1,12}$/;
const ISO = /^\d{4}-\d{2}-\d{2}$/;
export const isIso = (s: unknown): s is string => typeof s === 'string' && ISO.test(s) && new Date(`${s}T00:00:00Z`).toISOString().slice(0, 10) === s;
/** days since 1970-01-01 of an ISO date */
export const dayNumber = (s: string): number => Math.round(Date.parse(`${s}T00:00:00Z`) / 86_400_000);

/* ---- the meta file -------------------------------------------------------------------------------------------- */
export interface Period { key: string; from: string; sessions: number }
export interface Meta {
  as_of: string; calculated_at: string | null; periods: Period[]; sessions: string[]; stocks: string[];
  /** per ticker: its `terms` actions whose factor is not 1, in (ex, type) order (the SQL's bf CTE; model.ts factorAt) */
  basis: Map<string, Basis[]>;
  basis_rows: number;
}

/** The meta document checked; DATA_INTEGRITY naming what is wrong. */
export function parseMeta(doc: unknown, name = 'broker_pnl-meta'): Meta {
  const fail = (why: string) => new DataError('DATA_INTEGRITY', `The ${name} file ${why}.`, name);
  const d = doc as Record<string, any>;
  if (!d || typeof d !== 'object' || Array.isArray(d)) throw fail('is not a JSON object');
  if (d.schema_version !== SCHEMA_VERSION) throw fail(`has schema_version ${JSON.stringify(d.schema_version)}, not ${SCHEMA_VERSION}`);
  if (!isIso(d.as_of)) throw fail('has no as_of date');
  if (d.calculated_at !== null && d.calculated_at !== undefined && typeof d.calculated_at !== 'string') throw fail('has a calculated_at that is not text');
  const sessions = d.sessions;
  if (!Array.isArray(sessions) || !sessions.length || !sessions.every((s, k) => isIso(s) && (k === 0 || s > sessions[k - 1])))
    throw fail('has no ascending list of session dates');
  if (sessions[sessions.length - 1] !== d.as_of) throw fail(`ends its sessions on ${sessions[sessions.length - 1]}, not on as_of ${d.as_of}`);
  // the closes are kept from FIRST_DATE (CLOSES_FROM): a session before it would have no close before it
  if (sessions[0] < FIRST_DATE) throw fail(`starts its sessions on ${sessions[0]}, before ${FIRST_DATE} (broker_pnl.py SESSIONS_FROM)`);
  const at = new Map<string, number>(sessions.map((s: string, k: number) => [s, k]));
  if (!Array.isArray(d.periods) || !d.periods.length) throw fail('has no periods');
  const periods: Period[] = [];
  for (const p of d.periods) {
    if (!p || !PERIODS.includes(p.key) || periods.some(x => x.key === p.key)) throw fail(`has a period ${JSON.stringify(p?.key)} that is not one of ${PERIODS.join(', ')} once`);
    const k = at.get(p.from);
    if (k === undefined) throw fail(`starts its ${p.key} period on ${JSON.stringify(p.from)}, which is not one of its sessions`);
    if (p.sessions !== sessions.length - k) throw fail(`counts ${JSON.stringify(p.sessions)} sessions in ${p.key}; from ${p.from} to ${d.as_of} there are ${sessions.length - k}`);
    periods.push({ key: p.key, from: p.from, sessions: p.sessions });
  }
  if (!Array.isArray(d.stocks)) throw fail('has no stocks list');
  const stocks: string[] = [];
  for (const s of d.stocks) {
    if (!s || typeof s.t !== 'string' || !TICKER.test(s.t)) throw fail(`has a stock ${JSON.stringify(s)?.slice(0, 60)} without a ticker`);
    stocks.push(s.t);
  }
  if (new Set(stocks).size !== stocks.length) throw fail('lists a stock twice');
  const b = d.basis;
  if (!b || !Array.isArray(b.columns) || b.columns.join() !== BASIS_COLUMNS.join() || !Array.isArray(b.rows))
    throw fail(`has no basis block with the columns ${BASIS_COLUMNS.join(', ')}`);
  const basis = new Map<string, Basis[]>();
  b.rows.forEach((r: unknown, k: number) => {
    const [t, ex, , f, status] = Array.isArray(r) ? r : [];
    if (typeof t !== 'string' || !TICKER.test(t) || !isIso(ex) || typeof r[2] !== 'string' || typeof f !== 'number' || !(f > 0) || !Number.isFinite(f) || !BASIS_STATUSES.includes(status))
      throw fail(`has basis row ${k + 1} that is not [ticker, ex, type, factor > 0, ${BASIS_STATUSES.join('|')}, decided]`);
    // the SQL's bf: status terms and a factor other than 1, multiplied in (ex_date, event_type) order, the order the
    // publisher writes the rows in (APPLIED_SQL ORDER BY ticker, ex_date, event_type)
    if (status === 'terms' && f !== 1) (basis.get(t) ?? basis.set(t, []).get(t) as Basis[]).push({ ex, f });
  });
  return { as_of: d.as_of, calculated_at: d.calculated_at ?? null, periods, sessions: [...sessions], stocks: [...stocks].sort(), basis, basis_rows: b.rows.length };
}

/* ---- exact decimals ----------------------------------------------------------------------------------------- */
/** x as an exact decimal n * 10^-s, from its shortest text: the numeric value PostgreSQL cast to this double, when that
    numeric had at most 15 significant digits (every lot and rupiah value of Feature 05). */
function decimalOf(x: number): { n: bigint; s: number } {
  const m = /^(-?)(\d+)(?:\.(\d+))?(?:e([+-]\d+))?$/.exec(String(x));
  if (!m) throw new RangeError(`not a finite number: ${x}`);
  const frac = m[3] ?? '', exp = Number(m[4] ?? 0);
  let n = BigInt(m[2] + frac), s = frac.length - exp;
  if (s < 0) { n *= 10n ** BigInt(-s); s = 0 }
  return { n: m[1] ? -n : n, s };
}
/** The double nearest to sum(xs) taken as exact decimals (PostgreSQL's numeric sum, cast once). */
export function exactSum(xs: readonly number[]): number {
  if (xs.every(Number.isInteger)) return xs.reduce((a, v) => a + v, 0);   // whole numbers: the doubles add exactly
  const parts = xs.map(decimalOf), s = Math.max(...parts.map(p => p.s));
  let n = 0n;
  for (const p of parts) n += p.n * 10n ** BigInt(s - p.s);
  const neg = n < 0n, t = (neg ? -n : n).toString().padStart(s + 1, '0');
  return Number(`${neg ? '-' : ''}${s ? `${t.slice(0, -s)}.${t.slice(-s)}` : t}`);
}
/** (a - b) as PostgreSQL takes it on numerics, cast to double once. */
export const exactDiff = (a: number, b: number): number =>
  Number.isInteger(a) && Number.isInteger(b) && Math.abs(a) <= 2 ** 53 && Math.abs(b) <= 2 ** 53 ? a - b : exactSum([a, -b]);

/* ---- the brokers --------------------------------------------------------------------------------------------- */
/** One broker table for the process (append-only, so a day read once keeps its ids): side id = broker id x 2 + (1 for
    a foreign client, 0 for a domestic one). */
export class BrokerRegistry {
  codes: string[] = []; private ids = new Map<string, number>();
  id(code: string): number {
    let k = this.ids.get(code);
    if (k === undefined) {
      if (this.codes.length >= 32767) throw new DataError('DATA_INTEGRITY', 'More than 32,767 broker codes across the broker days.', 'brokers');
      k = this.codes.length; this.codes.push(code); this.ids.set(code, k);
    }
    return k;
  }
  code(side: number): string { return this.codes[side >> 1] }
  investor(side: number): 'D' | 'F' { return side & 1 ? 'F' : 'D' }
  key(side: number): string { return `${this.codes[side >> 1]}-${side & 1 ? 'F' : 'D'}` }
}

/* ---- the tickers ------------------------------------------------------------------------------------------------ */
/** UD203 (cara 2, the user 2026-12-11; ERRORS M656): one ticker table for the process (append-only, so a day read once
    keeps its ids), shared by every broker day of both parts (the Broker P&L, the Leaderboard). A day keeps its tickers as
    ids (2 bytes each) instead of its own list of strings and its own Map (measured on a synthetic 516 days: 18.7 MB of
    heap). */
export class TickerTable {
  codes: string[] = []; private ids = new Map<string, number>();
  id(t: string): number {
    let k = this.ids.get(t);
    if (k === undefined) {
      if (this.codes.length >= 65535) throw new DataError('DATA_INTEGRITY', 'More than 65,535 tickers across the broker days.', 'tickers');
      k = this.codes.length; this.codes.push(t); this.ids.set(t, k);
    }
    return k;
  }
  idOf(t: string): number | undefined { return this.ids.get(t) }
  get size(): number { return this.codes.length }
}
export const TICKERS = new TickerTable();
/** A day file's tickers as ids of TICKERS. */
export const tickIds = (tickers: readonly string[]): Uint16Array => Uint16Array.from(tickers, t => TICKERS.id(t));
/** Per ticker of `list`: its index in the day whose ticker ids are `tick`, -1 when the day has none. */
export function positionsOf(tick: Uint16Array, list: readonly string[]): Int32Array {
  const pos = new Int32Array(TICKERS.size).fill(-1);
  for (let k = 0; k < tick.length; k++) pos[tick[k]] = k;
  return Int32Array.from(list, t => { const id = TICKERS.idOf(t); return id === undefined ? -1 : pos[id] });
}

/* ---- one broker day ------------------------------------------------------------------------------------------- */
export interface DayRecord {
  name: string; date: string; sha256: string;
  tick: Uint16Array;                               // the file's tickers as ids of TICKERS (every one: the universe is applied per snapshot)
  off: Int32Array;                                 // ticker k's net rows are [off[k], off[k + 1])
  side: Uint16Array; n0: Float64Array; p0: Float64Array;
  tv: Float64Array;                                // per ticker: the sum of its Regular rows' buy value
  regular: Uint8Array;                             // per ticker: 1 when it has a Regular row (the SQL's st)
  rows: number; bytes: number;
}
const REGULAR = 0;                                 // broker.ts BOARDS[0]
const FOREIGN = 1;                                 // broker.ts INVESTOR_TYPES[1]

/** A broker day as its file gives it, before the process's broker table (a thread makes it, the main thread keeps it as
    a DayRecord, dayFromRaw): b is the row's index into the file's own `brokers`, inv 1 for a foreign client. */
export interface RawDay {
  name: string; date: string; sha256: string; tickers: string[]; brokers: string[];
  off: Int32Array; b: Uint16Array; inv: Uint8Array; n0: Float64Array; p0: Float64Array; tv: Float64Array; regular: Uint8Array;
}
/** The Regular rows of a decoded broker day (decodeBrokerDay): per ticker its traded value and its rows whose lots do not
    net to 0 with n0 and p0 (the module header). No broker table: a thread can make it. */
export function rawDay(day: BrokerDay): RawDay {
  const T = day.tickers.length, off = new Int32Array(T + 1), tv = new Float64Array(T), regular = new Uint8Array(T);
  let n = 0;
  for (let r = 0; r < day.rows; r++) if (day.m[r] === REGULAR && day.bl[r] !== day.sl[r]) n++;
  const b = new Uint16Array(n), inv = new Uint8Array(n), n0 = new Float64Array(n), p0 = new Float64Array(n);
  let w = 0;
  for (let k = 0; k < T; k++) {
    off[k] = w;
    const values: number[] = [];
    for (let r = day.starts[k]; r < day.starts[k + 1]; r++) {
      if (day.m[r] !== REGULAR) continue;
      regular[k] = 1; values.push(day.bv[r]);
      const bl = day.bl[r], sl = day.sl[r];
      if (bl === sl) continue;                     // the walk skips a row whose lots net to 0 (its buy value is traded value)
      b[w] = day.b[r]; inv[w] = day.i[r] === FOREIGN ? 1 : 0;
      n0[w] = exactDiff(bl, sl);
      p0[w] = bl > sl ? day.bv[r] / (bl * 100) : day.sv[r] / (sl * 100);
      w++;
    }
    tv[k] = values.length ? exactSum(values) : 0;
  }
  off[T] = w;
  return { name: day.name, date: day.date, sha256: day.sha256, tickers: day.tickers, brokers: day.brokers, off, b, inv, n0, p0, tv, regular };
}
/** The buffers a RawDay can hand to another thread without a copy. */
export const rawBuffers = (r: RawDay): ArrayBuffer[] => [r.off, r.b, r.inv, r.n0, r.p0, r.tv, r.regular].map(a => a.buffer as ArrayBuffer);
/** A RawDay on the process's broker table (side id = broker id x 2 + investor). */
export function dayFromRaw(r: RawDay, reg: BrokerRegistry): DayRecord {
  const ids = r.brokers.map(c => reg.id(c)), side = new Uint16Array(r.b.length);
  for (let w = 0; w < side.length; w++) side[w] = ids[r.b[w]] * 2 + r.inv[w];
  const tick = tickIds(r.tickers);
  const bytes = tick.byteLength + r.off.byteLength + side.byteLength + r.n0.byteLength + r.p0.byteLength + r.tv.byteLength + r.regular.byteLength;
  return { name: r.name, date: r.date, sha256: r.sha256, tick, off: r.off, side,
    n0: r.n0, p0: r.p0, tv: r.tv, regular: r.regular, rows: side.length, bytes };
}
/** A decoded broker day (decodeBrokerDay) as the worker keeps it. */
export const dayRecord = (day: BrokerDay, reg: BrokerRegistry): DayRecord => dayFromRaw(rawDay(day), reg);

/* ---- the closes --------------------------------------------------------------------------------------------- */
/** Each ticker's final daily closes from CLOSES_FROM, with its last close before it: ticker k's are
    [offsets[k], offsets[k + 1]) of days (days since 1970-01-01, ascending) and values. Transferable. */
export interface Closes { tickers: string[]; offsets: Int32Array; days: Int32Array; values: Float64Array; rows: number; skipped: number }

/** The closes of a `price` xsection document (columns t, d, ..., c; rows ordered by ticker then date). A row without a
    finite close is left out (counted). */
export function closesOf(doc: { columns: string[]; [c: string]: unknown }, from = CLOSES_FROM): Closes {
  const t = doc.t as unknown[], d = doc.d as unknown[], c = doc.c as unknown[];
  if (!Array.isArray(t) || !Array.isArray(d) || !Array.isArray(c) || t.length !== d.length || d.length !== c.length)
    throw new DataError('DATA_INTEGRITY', 'The price file has no columns t, d and c of one length.', 'price');
  const tickers: string[] = [], offs: number[] = [], days: number[] = [], values: number[] = [];
  let skipped = 0, k = 0;
  while (k < t.length) {
    const ticker = t[k];
    let e = k;
    while (e < t.length && t[e] === ticker) e++;
    if (typeof ticker !== 'string' || !TICKER.test(ticker)) { k = e; continue }
    const usable = (r: number) => typeof c[r] === 'number' && Number.isFinite(c[r]) && isIsoFast(d[r]);
    const start = days.length;
    let r = k, before = -1;
    for (; r < e && typeof d[r] === 'string' && (d[r] as string) < from; r++) if (usable(r)) before = r;   // rows by date
    if (before >= 0) { days.push(dayNumber(d[before] as string)); values.push(c[before] as number) }
    for (; r < e; r++) {
      if (!usable(r)) { skipped++; continue }
      const day = dayNumber(d[r] as string);
      if (days.length > start && day <= days[days.length - 1]) throw new DataError('DATA_INTEGRITY', `The price file's rows of ${ticker} are not in date order.`, 'price');
      days.push(day); values.push(c[r] as number);
    }
    if (days.length > start) { tickers.push(ticker); offs.push(start) }
    k = e;
  }
  offs.push(days.length);
  return { tickers, offsets: Int32Array.from(offs), days: Int32Array.from(days), values: Float64Array.from(values), rows: t.length, skipped };
}
const isIsoFast = (s: unknown): s is string => typeof s === 'string' && s.length === 10 && ISO.test(s);
