/* One snapshot: a publication's meta, closes and broker days put on the meta's session axis, with the five preset
   periods walked once (figures.ts buildPreset), so an aggregate reads stored positions and a Custom range walks only its
   own days. A snapshot never changes; a refresh builds the next one and swaps it in whole (publication.ts).

   The session axis is the meta's `sessions` (every broker date from 2025-01-02 to as_of, the SQL's feature_09_sessions).
   Per stock of the meta's universe (feature_09_universe), on that axis:
   - own[k]: its final close on session k, NaN without one;
   - ff[k]: its last final close on or before session k (any price date), -Infinity before its first;
   - before: its last final close before the first session (-Infinity without one);
   so the close array of a range [a, b] (figures.ts closeArray) is [ff[a - 1] (before for a = 0), ff[a], ..., ff[b]]: the
   SQL's seed close (the last close on or before the broker date before the range), then per session the last close on
   or before it, ending on the SQL's lastc. A price date that is not a session (a market day without broker data) is
   counted as an anomaly: around it the SQL's previous close and the page's can differ (README "Equal to the SQL").
   - F[j]: the product of the stock's `terms` factors with an ex date after each session (model.ts factorAt over the
     meta's basis rows in (ex, type) order, the SQL's bf), or null when it has none (every factor 1). */
import { factorAt } from '../../edge-bff/broker_pnl/src/model.ts';
import type { IndexEntry } from './api.ts';
import { dayNumber } from './data.ts';
import type { BrokerRegistry, Closes, DayRecord, Meta } from './data.ts';

/** A broker day as a snapshot reads it: map[j] is the record's index of the snapshot's stock j, -1 when absent. */
export interface DayView { rec: DayRecord; map: Int32Array }
export const viewOf = (rec: DayRecord, stocks: readonly string[]): DayView =>
  ({ rec, map: Int32Array.from(stocks, t => rec.at.get(t) ?? -1) });

/** The positions of one preset period (the SQL's Feature_09_Broker_Position, without the daily values: a day's value is
    read from the broker days when an aggregate needs it), grouped by stock, each stock's in (broker, investor) order,
    and its stocks' series (Feature_09_Broker_Series). */
export interface Preset {
  key: string; a: number; b: number; W: number;
  start: Int32Array;                       // stock j's positions are [start[j], start[j + 1])
  side: Uint16Array; inv: Float64Array; avg: Float64Array; buyL: Float64Array; sellL: Float64Array;
  real: Float64Array; unreal: Float64Array; net: Float64Array; st: Uint8Array; beh: Uint8Array;
  last: Float64Array; chg: Float64Array; tv: Float64Array;   // per stock (NaN: no value)
  sides: number; holding: number; stocks: number; ms: number;
}

export interface Snapshot {
  sid: string; finished_at: string; meta: Meta; metaSha: string; priceSha: string;
  S: string[]; sIdx: Map<string, number>;
  stocks: string[]; stockAt: Map<string, number>;
  own: Float64Array[]; ff: Float64Array[]; before: Float64Array; F: (Float64Array | null)[];
  memFrom: number;                         // the first session held in memory (the earliest preset start)
  memory: (DayView | null)[];              // per session: its broker day from memFrom on
  dayEntries: Map<string, IndexEntry>;     // date -> the publication's broker day file (old days read on demand)
  reg: BrokerRegistry;
  presets: Map<string, Preset>;
  anomalies: { stocks: number; dates: number; closes_missing: number };
}

/** The snapshot's axis, closes and factors (the presets are added by figures.ts buildPreset). */
export function baseSnapshot(o: { sid: string; finished_at: string; meta: Meta; metaSha: string; priceSha: string; closes: Closes;
  days: Map<string, DayRecord>; dayEntries: Map<string, IndexEntry>; reg: BrokerRegistry }): Snapshot {
  const { meta, closes } = o;
  const S = meta.sessions, nS = S.length, sIdx = new Map(S.map((d, k) => [d, k])), sDay = Int32Array.from(S, dayNumber);
  const stocks = meta.stocks, stockAt = new Map(stocks.map((t, j) => [t, j]));
  const priceAt = new Map(closes.tickers.map((t, k) => [t, k]));
  const own: Float64Array[] = [], ff: Float64Array[] = [], before = new Float64Array(stocks.length).fill(-Infinity), F: (Float64Array | null)[] = [];
  let anomalyStocks = 0, anomalyDates = 0, missing = 0;
  stocks.forEach((t, j) => {
    const o1 = new Float64Array(nS).fill(NaN), f1 = new Float64Array(nS).fill(-Infinity);
    const k0 = priceAt.get(t);
    if (k0 === undefined) missing++;
    else {
      let r = closes.offsets[k0];
      const end = closes.offsets[k0 + 1];
      let last = -Infinity, odd = 0;
      for (; r < end && closes.days[r] < sDay[0]; r++) last = closes.values[r];
      before[j] = last;
      for (let k = 0; k < nS; k++) {
        for (; r < end && closes.days[r] <= sDay[k]; r++) {
          last = closes.values[r];
          if (closes.days[r] === sDay[k]) o1[k] = last;
          else if (k > 0) odd++;                 // a price date between two sessions: no broker data that day
        }
        f1[k] = last;
      }
      if (odd) { anomalyStocks++; anomalyDates += odd }
    }
    own.push(o1); ff.push(f1);
    const basis = meta.basis.get(t);
    F.push(basis?.length ? Float64Array.from(S, d => factorAt(basis, d)) : null);
  });
  const memFrom = Math.min(...meta.periods.map(p => sIdx.get(p.from) as number));
  const memory: (DayView | null)[] = new Array(nS).fill(null);
  for (let k = memFrom; k < nS; k++) {
    const rec = o.days.get(S[k]);
    if (!rec) throw new Error(`snapshot: the broker day ${S[k]} is not loaded`);
    memory[k] = viewOf(rec, stocks);
  }
  return { sid: o.sid, finished_at: o.finished_at, meta, metaSha: o.metaSha, priceSha: o.priceSha, S, sIdx, stocks, stockAt, own, ff, before, F,
    memFrom, memory, dayEntries: o.dayEntries, reg: o.reg, presets: new Map(), anomalies: { stocks: anomalyStocks, dates: anomalyDates, closes_missing: missing } };
}

/** The bytes the snapshot's own arrays hold (its broker days are counted apart: they may outlive it). */
export function snapshotBytes(s: Snapshot): number {
  let n = s.before.byteLength;
  for (const a of [...s.own, ...s.ff]) n += a.byteLength;
  for (const f of s.F) n += f?.byteLength ?? 0;
  for (const v of s.memory) n += v?.map.byteLength ?? 0;
  for (const p of s.presets.values())
    for (const a of [p.start, p.side, p.inv, p.avg, p.buyL, p.sellL, p.real, p.unreal, p.net, p.st, p.beh, p.last, p.chg, p.tv]) n += a.byteLength;
  return n;
}
