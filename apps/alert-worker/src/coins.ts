/* EXEC-COIN-ALERTS: the candles an alert of a coin reads, per (ticker, timeframe). A coin is an instrument of the asset door, "CLASS:SYMBOL", whose market never closes and whose clock is UTC (terminal-api
   says so of each: calendar "24/7 UTC"; another calendar is refused by asset-indicator-worker's reader, which is the one used here), so nothing of the exchange's hours, week or index is read:
   - 5m to 1D: the published candles (apps/asset-publisher) and the ones Redis-Assets holds after them (apps/asset-redis-worker), joined by their links, the running one last;
   - 1W, 1M: made of the days by the Terminal's own rule, a week from Monday to Sunday;
   - with a futures indicator: closed candles alone, up to the last whose contract is whole for what the alert reads. Open interest and accounts follow the price by up to 70 seconds (apps/asset-derivative-feed), now
     and then by the 5 minutes to the next reading: an alert that reads them waits for them, up to 15 minutes; one that does not waits for its own figures alone, up to 150 seconds. Nothing is judged on half a
     candle (ERRORS M1765: one in a hundred candles of 15 minutes was read with the open interest of the 5 minutes before).
   What keeps alerts from being read as they should is said with the frame (`why`) or thrown (BlindError); an old price is never handed on as the price now (feed.ts). */
import { Calc } from '../../edge-bff/backtest/src/core/conditions.ts';
import { aggregateRows, bucketKey } from '../../edge-bff/terminal/src/data/timeframe.ts';
import { Rows } from '../../edge-bff/terminal/src/data/derivativeRows.ts';
import type { Figures } from '../../edge-bff/terminal/src/data/derivativeRows.ts';
import { barKey } from '../../edge-bff/shared/price-rows.ts';
import { pairText } from '../../edge-bff/shared/instruments.ts';
import { Unreachable } from '../../asset-indicator-worker/src/files.ts';
import type { AssetFiles, Published } from '../../asset-indicator-worker/src/files.ts';
import { candle, contractRows } from '../../asset-indicator-worker/src/live.ts';
import type { Contract5m, LiveRow } from '../../asset-indicator-worker/src/live.ts';
import { pack, unpack } from '../../asset-indicator-worker/src/packed.ts';
import type { Packed } from '../../asset-indicator-worker/src/packed.ts';
import { SourceGate } from './gate.ts';
import { holdContract } from './contract.ts';
import type { ContractNeed } from './contract.ts';
import { FEED_STALE_MS, heardOf } from './feed.ts';
import { whats } from './market.ts';
import type { Blind, Frame } from './market.ts';
import { hashOf, RedisReplyError } from './redis.ts';
import type { Reply } from './redis.ts';

export const ASSET = /^[A-Z][A-Z0-9]{1,11}:[A-Z0-9]{1,12}$/, isAsset = (ticker: string): boolean => ASSET.test(ticker);
/** the candles of a coin's chart: 30 minutes are among them */
export const ASSET_TIMEFRAMES = ['5m', '15m', '30m', '1h', '4h', '1D', '1W', '1M'] as const;
const STEP = 300, DAY = 86400, SECONDS: Readonly<Record<string, number>> = { '5m': 300, '15m': 900, '30m': 1800, '1h': 3600, '4h': 14400, '1D': DAY };
/** a row of the contract (live.ts contractRows): the figures an alert waits for, by what it reads (contract.ts needOf), and how long, seconds after the 5 minutes have closed. One that reads open
    interest or the accounts can read the candle's own figures too (Exhaustion does), so it waits for both */
const FLOW = { columns: [2, 8, 9, 10], s: 150 }, WAITS: Readonly<Record<ContractNeed, readonly { columns: readonly number[]; s: number }[]>> = { reading: [{ columns: [6, 7], s: 900 }, FLOW], flow: [FLOW] };
/** how many rows back a figure may still be waited for */
const BACK = 900 / STEP + 1;
/** a candle still marked as forming this long after its end, or a contract without a new row this long: its feed has stopped */
const STOPPED_S = 180, CONTRACT_STOPPED_S = 1500;
/** what no alert has asked for in this time is let go (it was held until the next start, ERRORS M1764) */
const LET_GO_MS = 600_000;
export class BlindError extends Error { override name = 'BlindError'; readonly why: Blind; constructor(why: Blind, message: string) { super(message); this.why = why } }
/** the rows an alert can be read on now: up to the first one whose figures may still come */
export function settledRows(c: Contract5m, need: ContractNeed, now: number): Contract5m {
  const waits = WAITS[need]; for (let i = Math.max(0, c.rows.length - BACK); i < c.rows.length; i++) { const r = c.rows[i]; if (waits.some(w => now / 1000 < r[0] + STEP + w.s && w.columns.some(k => r[k] === null))) return { ...c, rows: c.rows.slice(0, i), through: r[0] } }
  return c;
}
/** whether the first candle that is read moves on as months and years go by: only the days are published whole */
export const rolls = (ticker: string, tf: string): boolean => isAsset(ticker) && baseOf(tf) !== '1D';
const baseOf = (tf: string) => tf === '1W' || tf === '1M' ? '1D' : tf, keyOf = (t: number, base: string): string => {
  let m = KEYS.get(base === '1D' ? 0 : 1); if (!m) KEYS.set(base === '1D' ? 0 : 1, m = new Map()); let k = m.get(t);
  if (!k) { if (m.size > KEYS_MAX) m.clear(); m.set(t, k = Buffer.from(base === '1D' ? new Date(t * 1000).toISOString().slice(0, 10) : barKey(t, 0), 'latin1').toString('latin1')) } return k;      // a string of its own: a slice keeps the text it was cut from
};
/** the keys of candles, one for every coin: all of them open at the same moments (each kept a list of its own, which was most of what 300 of them held, ERRORS M1764) */
const KEYS = new Map<0 | 1, Map<number, string>>(), KEYS_MAX = 200_000;

export interface CoinRedis { pipeline(commands: (string | number)[][]): Promise<Reply[]> }
type Nums = Float64Array;
interface Candles { t: Nums; O: Nums; H: Nums; L: Nums; C: Nums; V: Nums }
interface Kept { at: number; used: number; stamp: string; pair: string; bars: Candles; /** the contract's published rows, packed: laid out as rows for a reading and let go (as rows they held 100 MB for 20 alerts) */ docs: Packed[] | null; /** the end of the contract's published candles */ whole: number }

/** the end of the week (Monday to Sunday) or the month a day is in, UTC seconds */
export function periodEndUtc(day: string, tf: '1W' | '1M'): number {
  const k = bucketKey(day, tf === '1W' ? 'W' : 'M'); if (tf === '1W') return Date.parse(`${k}T00:00:00Z`) / 1000 + 7 * DAY;
  const [y, m] = k.split('-').map(Number); return Date.UTC(m === 12 ? y + 1 : y, m === 12 ? 0 : m, 1) / 1000;
}

export class CoinSource {
  private readonly kept = new Map<string, Kept>(); private readonly files: Pick<AssetFiles, 'read'>; private readonly redis: CoinRedis | null; private readonly refreshMs: number;
  /** a coin that is not to be read, for a reason of its own: asked again every `refreshMs`, not at every reading */
  private readonly refused = new Map<string, { at: number; e: BlindError }>();
  private readonly heard: (() => Promise<number | null>) | null;
  /** the state of the published files and of the live candles, each down for a backoff after a failure (gate.ts; /health) */
  readonly filesGate = new SourceGate('coin_files'); readonly liveGate = new SourceGate('coin_live');
  /** the coins whose live candles do not lead back to the published ones: their alerts read the published ones alone (/health) */
  readonly gaps = new Set<string>();
  constructor(files: Pick<AssetFiles, 'read'>, redis: CoinRedis | null, refreshMs: number, now: () => number = Date.now) { this.files = files; this.redis = redis; this.refreshMs = refreshMs; this.heard = redis && heardOf(redis, 'asset:worker:heartbeat', 'last_write_ms', now) }
  /** how many (coin, timeframe) are held, for /health and the load test */
  get size(): number { return this.kept.size }
  /** after a reading: what no alert reads any more is let go */
  sweep(now: number): void { for (const [k, x] of this.kept) if (now - x.used > LET_GO_MS) { this.kept.delete(k); for (const m of [this.lasting, this.gaps]) m.delete(k.split('|').slice(0, 2).join('|')) } for (const [k, x] of this.refused) if (now - x.at > LET_GO_MS) this.refused.delete(k) }

  /** what is published of (ticker, base), asked again every `refreshMs`; `contract`: with the rows of its perpetual contract */
  private async published(ticker: string, base: string, contract: boolean, now: number): Promise<Kept | null> {
    const k = `${ticker}|${base}|${contract}`, was = this.kept.get(k), no = this.refused.get(k); if (was) was.used = now; if (was && now - was.at < this.refreshMs) return was;
    if (no && now - no.at < this.refreshMs) { if (was) return was; throw no.e }
    if (!this.filesGate.open(now)) { if (was) return was; throw new BlindError('files_down', 'The published files of the coins are not readable now; asked again shortly.') }
    let p: Published | null; try { p = await this.files.read(ticker, was?.stamp ?? '', [base]); this.filesGate.ok(now); this.refused.delete(k) }
    catch (e) {
      const down = e instanceof Unreachable, own = new BlindError(down ? 'files_down' : 'no_data', (e as Error).message);
      if (down) this.filesGate.fail(e, now); else { this.filesGate.ok(now); this.refused.set(k, { at: now, e: own }) }
      if (was) return was; throw own;
    }
    if (!p) { was!.at = now; return was! }
    const b = p.bars[base], docs = p.contract?.docs[base] ?? [], n = (x: number[]) => Float64Array.from(x);
    const got: Kept = { at: now, used: now, stamp: p.stamp, pair: pairText(p.instrument?.pair), bars: { t: n(b.t), O: n(b.o), H: n(b.h), L: n(b.l), C: n(b.c), V: n(b.v) }, docs: contract && p.contract ? docs.map(pack) : null, whole: Math.max(0, ...docs.map((d: any) => (d.t.at(-1) ?? -Infinity) + SECONDS[base])) };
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
    const c = got.contract, n = c?.rows.at(-1), end = Math.floor(now / 1000 / STEP) * STEP, whole = !!c && !!n && n[0] + STEP >= end && settledRows(c, 'reading', now) === c && settledRows(c, 'flow', now) === c, closed = got.bars.some(x => x.b + SECONDS[base] >= Math.floor(now / 1000 / SECONDS[base]) * SECONDS[base] && x.closed);
    if (whole && closed) this.lasting.set(k, { until: end + STEP, got }); else this.lasting.delete(k);
    return got;
  }

  /** the frame of (ticker, timeframe). `need`: what its alerts read of a futures indicator, null for none. Throws a BlindError when there is nothing to read */
  async frame(ticker: string, tf: string, need: ContractNeed | null, now: number, once: Map<string, Promise<unknown>>): Promise<Frame> {
    const contract = !!need, base = baseOf(tf), s = SECONDS[base], p = await this.published(ticker, base, contract, now); if (!p?.bars.t.length) throw new BlindError('no_data', `${ticker} has no published ${tf} candles.`);
    if (contract && !p.docs) throw new BlindError('no_contract', `${ticker} has no perpetual contract whose figures are recorded.`);
    const live = contract ? await this.settled(ticker, base, now, once) : await this.live(ticker, base, false, now, once), more: LiveRow[] = []; let last = p.bars.t[p.bars.t.length - 1], gap = false;
    for (const x of live?.bars ?? []) { if (x.b <= last) continue; if (x.p !== last) { gap = true; break } more.push(x); last = x.b }
    const g = `${ticker}|${base}`; if (gap) this.gaps.add(g); else this.gaps.delete(g);
    /* the contract: how far its 5 minutes are whole */
    let through = p.whole, rows: Contract5m | null = null;
    if (need && live?.contract) { rows = settledRows(live.contract, need, now); through = Math.max(through, rows.through) }
    /* whether the newest candle is the price now, else why it is not */
    let why: Blind | null = !live ? 'live_down' : gap ? 'live_gap' : null; const newest = live?.bars.at(-1), at = why ? null : await this.heard!().catch(() => null);
    if (!why && (at === null || now - at > FEED_STALE_MS || !newest || !newest.closed && now / 1000 > newest.b + s + STOPPED_S)) why = 'live_stopped';
    if (!why && need && (!live!.contract?.rows.length || now / 1000 - live!.contract.through > CONTRACT_STOPPED_S)) why = 'contract_stopped';
    const whole = (t: number, closed: boolean) => closed && (!contract || t + s <= through);
    while (contract && more.length && !whole(more[more.length - 1].b, more[more.length - 1].closed)) more.pop();
    const tail = more.at(-1), stamp = `${tf}:${p.stamp}:${p.bars.t.length}:${more.length}:${tail ? `${tail.b}:${tail.closed}:${tail.row.join()}` : ''}${contract ? `:${through}:${rows?.rows.at(-1)?.join() ?? ''}:${rows?.paid.t.at(-1) ?? ''}` : ''}${tf === '1W' || tf === '1M' ? `:${now / 1000 >= periodEndUtc(keyOf(tail?.b ?? last, '1D'), tf)}` : ''}`;
    const make = () => {
      const b = p.bars, col = (k: 'O' | 'H' | 'L' | 'C' | 'V', i: number) => [...b[k], ...more.map(x => x.row[i])], t = [...b.t, ...more.map(x => x.b)];
      let r = { t, dates: t.map(x => keyOf(x, base)), O: col('O', 0), H: col('H', 1), L: col('L', 2), C: col('C', 3), V: col('V', 4), closeMs: t.map((x, i) => i >= b.t.length && !more[i - b.t.length].closed ? null : (x + s) * 1000) as (number | null)[] };
      if (contract && !more.length) { let n = r.t.length; while (n && !whole(r.t[n - 1], true)) n--; if (n < r.t.length) r = Object.fromEntries(Object.entries(r).map(([k, v]) => [k, (v as unknown[]).slice(0, n)])) as unknown as typeof r }
      let until = Infinity;                                     // the running week or month is no part of the last one that closed (ERRORS M1766)
      if (tf === '1W' || tf === '1M') {
        const days = r, agg = aggregateRows(days.dates.map((d, i) => ({ d, o: days.O[i], h: days.H[i], l: days.L[i], c: days.C[i], v: days.V[i] })), tf === '1W' ? 'W' : 'M'), lastDay = days.t.length - 1, end = days.t.length ? days.closeMs[lastDay] === null ? days.t[lastDay] : days.t[lastDay] + DAY : 0;
        r = { t: agg.map(x => Date.parse(`${x.d}T00:00:00Z`) / 1000), dates: agg.map(x => x.d), O: agg.map(x => x.o), H: agg.map(x => x.h), L: agg.map(x => x.l), C: agg.map(x => x.c), V: agg.map(x => x.v) as number[], closeMs: agg.map(x => { const e = periodEndUtc(x.d, tf); return e <= end ? e * 1000 : null }) };
        if (contract && r.closeMs.at(-1) === null) { until = r.t.at(-1)!; r = Object.fromEntries(Object.entries(r).map(([k, v]) => [k, (v as unknown[]).slice(0, -1)])) as unknown as typeof r }
      }
      const calc = new Calc({ O: r.O, H: r.H, L: r.L, C: r.C, V: r.V }, undefined, { ticker, dates: r.dates });
      if (contract) { const R = new Rows(s); for (const d of p.docs!) R.addFile(unpack(d)); if (rows) R.addLive(rows.rows, rows.paid); const fold = tf === '1W' || tf === '1M';
        holdContract(calc, { ...R.on(r.t, fold, until), step: tf === '1W' ? 7 * DAY : tf === '1M' ? 30 * DAY : s, lsBefore: fold || !r.t.length ? [] : R.ratiosBefore(r.t[0]), quiet: R.quiet() } as Figures) }
      return { r, calc };
    };
    let made: ReturnType<typeof make> | undefined; const get = () => made ??= make(), w = whats(() => get().r.C, C => { const { r } = get(); return new Calc({ O: r.O, H: r.H, L: r.L, C, V: r.V }, undefined, { ticker, dates: r.dates }) });
    return { get keys() { return get().r.dates }, get closeMs() { return get().r.closeMs }, get calc() { return get().calc }, stamp, live: !!live, why, what: w.what, built: () => [...(made ? [made.calc] : []), ...w.others.values()], ...(p.pair ? { pair: p.pair } : {}) };
  }
}
