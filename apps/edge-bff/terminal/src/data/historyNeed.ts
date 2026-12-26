/* How many candles a price indicator needs before its first value (ERRORS M1407, B1-F8, B2-F9): asked of its own formula on a
   long made-up price history, the same for everybody (no market data), so a new indicator and any setting are answered
   without a list of lookbacks. The Flow indicators ask theirs the same way (app/flowIndicators.ts historyNeed). */
export interface MadeBars { N: number; O: number[]; H: number[]; L: number[]; C: number[]; V: number[]; T: string[] }

const LENGTHS = [700, 2800, 11200];                        // the longest: a Length of 5,000, the field's own bound, with its smoothing
const made = new Map<number, MadeBars>();
function madeBars(n: number): MadeBars {
  const had = made.get(n); if (had) return had;
  let x = 7, last = 1000; const rnd = () => (x = (x * 16807) % 2147483647) / 2147483647;
  const b: MadeBars = { N:n, O:[], H:[], L:[], C:[], V:[], T:[] };
  for (let t = 0; t < n; t++) {
    const o = last, c = last = Math.max(100, Math.round(last * (1 + (rnd() - .5) / 20)));
    b.O.push(o); b.C.push(c); b.H.push(Math.max(o, c) + Math.round(rnd() * 12)); b.L.push(Math.min(o, c) - Math.round(rnd() * 12)); b.V.push(1000 + Math.floor(rnd() * 9000));
    b.T.push(new Date(Date.UTC(1990, 0, 1 + t)).toISOString().slice(0, 10));
  }
  made.set(n, b); return b;
}
/** the first candle with a value among the outputs `keys`, or -1 */
export function firstAt(out: Record<string, any> | null | undefined, keys: readonly string[]): number {
  let f = -1;
  for (const k of keys) { const a = out?.[k]; if (!Array.isArray(a)) continue;
    const j = a.findIndex(v => v !== null && v !== undefined && Number.isFinite(v)); if (j >= 0 && (f < 0 || j < f)) f = j }
  return f;
}
const asked = new Map<string, number>();
/** the candles `key` needs at the settings `p` for the first value of the outputs `keys`; 0 when it has none on the longest history */
export function candlesNeeded(key: string, p: unknown, keys: readonly string[], compute: (bars: MadeBars) => Record<string, any>): number {
  const id = `${key}|${keys.join()}|${JSON.stringify(p)}`, had = asked.get(id); if (had !== undefined) return had;
  let need = 0; for (const n of LENGTHS) { try { need = firstAt(compute(madeBars(n)), keys) + 1 } catch { need = 0 } if (need) break }
  if (asked.size > 200) asked.clear(); asked.set(id, need); return need;
}
