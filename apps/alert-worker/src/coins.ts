/* EXEC-COIN-ALERTS: the candles an alert of a coin reads, per (ticker, timeframe). A coin is an instrument of the asset door, "CLASS:SYMBOL", whose market never closes and whose clock is UTC (terminal-api
   says so of each: calendar "24/7 UTC"; another calendar is refused by asset-indicator-worker's reader, which is the one used here), so nothing of the exchange's hours, week or index is read:
   - 5m to 1D: the published candles (apps/asset-publisher) and the ones Redis-Assets holds after them (apps/asset-redis-worker), joined by their links, the running one last;
   - 1W, 1M: made of the days by the Terminal's own rule, a week from Monday to Sunday;
   - with a futures indicator: closed candles alone, up to the last whose contract is whole. Open interest and accounts follow the price by up to 70 seconds (apps/asset-derivative-feed), so the newest 5
     minutes count when they are there, or after 120 seconds as they are; nothing is judged on half a candle. */
import { Calc } from '../../edge-bff/backtest/src/core/conditions.ts';
import { aggregateRows, bucketKey } from '../../edge-bff/terminal/src/data/timeframe.ts';
import { Rows } from '../../edge-bff/terminal/src/data/derivativeRows.ts';
import type { Figures } from '../../edge-bff/terminal/src/data/derivativeRows.ts';
import { barKey } from '../../edge-bff/shared/price-rows.ts';
import { pairText } from '../../edge-bff/shared/instruments.ts';
import type { AssetFiles, Published } from '../../asset-indicator-worker/src/files.ts';
import { candle, contractRows } from '../../asset-indicator-worker/src/live.ts';
import type { Contract5m, LiveRow } from '../../asset-indicator-worker/src/live.ts';
import { pack, unpack } from '../../asset-indicator-worker/src/packed.ts';
import type { Packed } from '../../asset-indicator-worker/src/packed.ts';
import { SourceGate } from './gate.ts';
import { holdContract } from './contract.ts';
import type { Frame } from './market.ts';
import { hashOf, RedisReplyError } from './redis.ts';
import type { Reply } from './redis.ts';

export const ASSET = /^[A-Z][A-Z0-9]{1,11}:[A-Z0-9]{1,12}$/, isAsset = (ticker: string): boolean => ASSET.test(ticker);
/** the candles of a coin's chart: 30 minutes are among them */
export const ASSET_TIMEFRAMES = ['5m', '15m', '30m', '1h', '4h', '1D', '1W', '1M'] as const;
const STEP = 300, DAY = 86400, SECONDS: Readonly<Record<string, number>> = { '5m': 300, '15m': 900, '30m': 1800, '1h': 3600, '4h': 14400, '1D': DAY };
/** a row of the contract (live.ts contractRows): its open interest, its accounts; and how long they are waited for */
const OI = 6, ACCOUNTS = 7, WAIT_S = 120;
const baseOf = (tf: string) => tf === '1W' || tf === '1M' ? '1D' : tf, keyOf = (t: number, base: string) => base === '1D' ? new Date(t * 1000).toISOString().slice(0, 10) : barKey(t, 0);

export interface CoinRedis { pipeline(commands: (string | number)[][]): Promise<Reply[]> }
type Nums = Float64Array;
interface Candles { t: Nums; O: Nums; H: Nums; L: Nums; C: Nums; V: Nums }
interface Kept { at: number; stamp: string; pair: string; bars: Candles; /** the keys of the published candles, made with the first reading and shared by the later ones */ keys: string[] | null; /** the contract's published rows, packed: laid out as rows for a reading and let go (as rows they held 100 MB for 20 alerts) */ docs: Packed[] | null; /** the end of the contract's published candles */ whole: number }

/** the end of the week (Monday to Sunday) or the month a day is in, UTC seconds */
export function periodEndUtc(day: string, tf: '1W' | '1M'): number {
  const k = bucketKey(day, tf === '1W' ? 'W' : 'M'); if (tf === '1W') return Date.parse(`${k}T00:00:00Z`) / 1000 + 7 * DAY;
  const [y, m] = k.split('-').map(Number); return Date.UTC(m === 12 ? y + 1 : y, m === 12 ? 0 : m, 1) / 1000;
}

export class CoinSource {
  private readonly kept = new Map<string, Kept>(); private readonly files: Pick<AssetFiles, 'read'>; private readonly redis: CoinRedis | null; private readonly refreshMs: number;
  /** the state of the published files and of the live candles, each down for a backoff after a failure (gate.ts; /health) */
  readonly filesGate = new SourceGate('coin_files'); readonly liveGate = new SourceGate('coin_live');
  /** the coins whose live candles do not lead back to the published ones: their alerts read the published ones alone (/health) */
  readonly gaps = new Set<string>();
  constructor(files: Pick<AssetFiles, 'read'>, redis: CoinRedis | null, refreshMs: number) { this.files = files; this.redis = redis; this.refreshMs = refreshMs }

  /** what is published of (ticker, base), asked again every `refreshMs`; `contract`: with the rows of its perpetual contract */
  private async published(ticker: string, base: string, contract: boolean, now: number): Promise<Kept | null> {
    const k = `${ticker}|${base}|${contract}`, was = this.kept.get(k); if (was && now - was.at < this.refreshMs) return was;
    if (!this.filesGate.open(now)) { if (was) return was; throw new Error('The published files of the coins are not readable now; asked again shortly.') }
    let p: Published | null; try { p = await this.files.read(ticker, was?.stamp ?? '', [base]); this.filesGate.ok(now) } catch (e) { if ((e as Error).name !== 'NotSupported') this.filesGate.fail(e, now); if (was) return was; throw e }
    if (!p) { was!.at = now; return was! }
    const b = p.bars[base], docs = p.contract?.docs[base] ?? [], n = (x: number[]) => Float64Array.from(x);
    const got: Kept = { at: now, stamp: p.stamp, pair: pairText(p.instrument?.pair), bars: { t: n(b.t), O: n(b.o), H: n(b.h), L: n(b.l), C: n(b.c), V: n(b.v) }, keys: null, docs: contract && p.contract ? docs.map(pack) : null, whole: Math.max(0, ...docs.map((d: any) => (d.t.at(-1) ?? -Infinity) + SECONDS[base])) };
    this.kept.set(k, got); return got;
  }
  /** hashes of Redis-Assets, read once a cycle however many alerts ask for them; null: it is down, and the published candles are read alone */
  private hashes(names: readonly string[], now: number, once: Map<string, Promise<unknown>>): Promise<Record<string, string>[] | null> {
    const k = `coin|${names[0]}`; let q = once.get(k) as Promise<Record<string, string>[] | null> | undefined; if (q) return q;
    q = (async () => {
      if (!this.redis || !this.liveGate.open(now)) return null;
      try { const got = (await this.redis.pipeline(names.map(n => ['HGETALL', n]))).map(r => { if (r instanceof RedisReplyError) throw r; return hashOf(r) }); this.liveGate.ok(now); return got } catch (e) { this.liveGate.fail(e, now); return null }
    })();
    once.set(k, q); return q;
  }
  /** the live candles of a coin and, for a futures indicator, the 5 minutes of its contract */
  private async live(ticker: string, base: string, contract: boolean, now: number, once: Map<string, Promise<unknown>>): Promise<{ bars: LiveRow[]; contract: Contract5m | null } | null> {
    const [bars, own] = await Promise.all([this.hashes([`asset:bars:${base}:${ticker}`], now, once), contract ? this.hashes([`asset:derivatives:5m:${ticker}`, `asset:spot_taker:5m:${ticker}`, `asset:funding:${ticker}`], now, once) : null]);
    return bars && { bars: Object.entries(bars[0]).map(([b, x]) => candle(b, x)).filter((x): x is LiveRow => !!x).sort((a, z) => a.b - z.b), contract: own && contractRows(own[0], own[1], own[2], now / 1000) };
  }

  /** with a contract nothing is new until the next 5 minutes have closed: what Redis held is kept until then (read whole every 15 seconds it was most of the engine's work) */
  private readonly lasting = new Map<string, { until: number; got: { bars: LiveRow[]; contract: Contract5m | null } }>();
  private async settled(ticker: string, base: string, now: number, once: Map<string, Promise<unknown>>) {
    const k = `${ticker}|${base}`, was = this.lasting.get(k); if (was && now / 1000 < was.until) return was.got;
    const got = await this.live(ticker, base, true, now, once); if (!got) return got;
    const n = got.contract?.rows.at(-1), end = Math.floor(now / 1000 / STEP) * STEP, whole = !!n && n[0] + STEP >= end && ((n[OI] !== null && n[ACCOUNTS] !== null) || now / 1000 >= n[0] + STEP + WAIT_S), closed = got.bars.some(x => x.b + SECONDS[base] >= Math.floor(now / 1000 / SECONDS[base]) * SECONDS[base] && x.closed);
    if (whole && closed) this.lasting.set(k, { until: end + STEP, got }); else this.lasting.delete(k);
    return got;
  }

  /** the frame of (ticker, timeframe), or null when nothing is published of it. `contract`: an alert of it reads a futures indicator */
  async frame(ticker: string, tf: string, contract: boolean, now: number, once: Map<string, Promise<unknown>>): Promise<Frame | null> {
    const base = baseOf(tf), s = SECONDS[base], p = await this.published(ticker, base, contract, now); if (!p?.bars.t.length) return null;
    if (contract && !p.docs) return null;                       // a coin without a contract: nothing of it can be read
    const live = contract ? await this.settled(ticker, base, now, once) : await this.live(ticker, base, false, now, once), more: LiveRow[] = []; let last = p.bars.t[p.bars.t.length - 1], gap = false;
    for (const x of live?.bars ?? []) { if (x.b <= last) continue; if (x.p !== last) { gap = true; break } more.push(x); last = x.b }
    const g = `${ticker}|${base}`; if (gap) this.gaps.add(g); else this.gaps.delete(g);
    /* the contract: how far its 5 minutes are whole */
    let through = p.whole, rows: Contract5m | null = null;
    if (contract && live?.contract) { rows = live.contract; const n = rows.rows.at(-1), late = !!n && (n[OI] === null || n[ACCOUNTS] === null) && now / 1000 < n[0] + STEP + WAIT_S; if (late) rows = { ...rows, rows: rows.rows.slice(0, -1), through: n![0] }; through = Math.max(through, rows.through) }
    const whole = (t: number, closed: boolean) => closed && (!contract || t + s <= through);
    while (contract && more.length && !whole(more[more.length - 1].b, more[more.length - 1].closed)) more.pop();
    const tail = more.at(-1), stamp = `${tf}:${p.stamp}:${p.bars.t.length}:${more.length}:${tail ? `${tail.b}:${tail.closed}:${tail.row.join()}` : ''}${contract ? `:${through}:${rows?.rows.at(-1)?.join() ?? ''}:${rows?.paid.t.at(-1) ?? ''}` : ''}${tf === '1W' || tf === '1M' ? `:${now / 1000 >= periodEndUtc(keyOf(tail?.b ?? last, '1D'), tf)}` : ''}`;
    const make = () => {
      const b = p.bars, col = (k: 'O' | 'H' | 'L' | 'C' | 'V', i: number) => [...b[k], ...more.map(x => x.row[i])], t = [...b.t, ...more.map(x => x.b)];
      let r = { t, dates: (p.keys ??= Array.from(b.t, x => keyOf(x, base))).concat(more.map(x => keyOf(x.b, base))), O: col('O', 0), H: col('H', 1), L: col('L', 2), C: col('C', 3), V: col('V', 4), closeMs: t.map((x, i) => i >= b.t.length && !more[i - b.t.length].closed ? null : (x + s) * 1000) as (number | null)[] };
      if (contract && !more.length) { let n = r.t.length; while (n && !whole(r.t[n - 1], true)) n--; if (n < r.t.length) r = Object.fromEntries(Object.entries(r).map(([k, v]) => [k, (v as unknown[]).slice(0, n)])) as unknown as typeof r }
      if (tf === '1W' || tf === '1M') {
        const days = r, agg = aggregateRows(days.dates.map((d, i) => ({ d, o: days.O[i], h: days.H[i], l: days.L[i], c: days.C[i], v: days.V[i] })), tf === '1W' ? 'W' : 'M'), lastDay = days.t.length - 1, end = days.t.length ? days.closeMs[lastDay] === null ? days.t[lastDay] : days.t[lastDay] + DAY : 0;
        r = { t: agg.map(x => Date.parse(`${x.d}T00:00:00Z`) / 1000), dates: agg.map(x => x.d), O: agg.map(x => x.o), H: agg.map(x => x.h), L: agg.map(x => x.l), C: agg.map(x => x.c), V: agg.map(x => x.v) as number[], closeMs: agg.map(x => { const e = periodEndUtc(x.d, tf); return e <= end ? e * 1000 : null }) };
        if (contract && r.closeMs.at(-1) === null) r = Object.fromEntries(Object.entries(r).map(([k, v]) => [k, (v as unknown[]).slice(0, -1)])) as unknown as typeof r;
      }
      const calc = new Calc({ O: r.O, H: r.H, L: r.L, C: r.C, V: r.V }, undefined, { ticker, dates: r.dates });
      if (contract) { const R = new Rows(s); for (const d of p.docs!) R.addFile(unpack(d)); if (rows) R.addLive(rows.rows, rows.paid); const fold = tf === '1W' || tf === '1M';
        holdContract(calc, { ...R.on(r.t, fold), step: tf === '1W' ? 7 * DAY : tf === '1M' ? 30 * DAY : s, lsBefore: fold || !r.t.length ? [] : R.ratiosBefore(r.t[0]), quiet: R.quiet() } as Figures) }
      return { r, calc };
    };
    let made: ReturnType<typeof make> | undefined; const get = () => made ??= make();
    return { get keys() { return get().r.dates }, get closeMs() { return get().r.closeMs }, get calc() { return get().calc }, stamp, live: !!live, built: () => made?.calc ?? null, ...(p.pair ? { pair: p.pair } : {}) };
  }
}
