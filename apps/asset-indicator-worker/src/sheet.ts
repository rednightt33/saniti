/* The sheet of one coin in one timeframe: every output of the catalog as read.ts reads it at the newest closed candle, and the few that stand out. */
import { entries } from '../../edge-bff/terminal/src/app/lab/deriv/entries.ts';
import type { Rows } from '../../edge-bff/terminal/src/data/derivativeRows.ts';
import { DAY, windowOf } from './bars.ts';
import type { Bars } from './bars.ts';
import { itemOf, MARKS } from './catalog.ts';
import type { Item, Kind } from './catalog.ts';
import type { Computed, Values } from './compute.ts';
import { crossed, read, sig } from './read.ts';
import type { Cross, Flag, Reading } from './read.ts';
import { comparedOf, ownPointAt, place, pointAt } from './relative.ts';
import type { Point } from './relative.ts';

/** beside: the newest number among the ones before it (relative.ts), as `r` is the newest reading. last: that of each of the last candles of its source, the newest at the end, null where a candle has none; as many as an alarm may have
    to be judged on after its reader was away, and one more. missing: its source has a newer candle without it, though it is no output that comes late by its nature */
export interface Read { k: string; kind: Kind; r: Reading; cross?: Cross; beside: Point | null; last: (Point | null)[]; missing?: true }
export const CLOSES = 6;
export type Readings = Map<string, Read[]>;
/** `end`: the newest candle its source has: the contract may be one behind the price */
export function readOne(x: Item, v: Values, bars: Bars, tf: string, end = bars.t.length - 1): Read[] {
  const n = windowOf(tf), got: Read[] = [];
  x.outs.forEach(o => { const r = read(o.kind, v[o.k], bars.c, n); if (!r) return; const cross = o.kind === 'figure' && x.guides.length && got.every(g => g.kind !== 'figure') ? crossed(v[o.k], x.guides, n) : null; const at = comparedOf(o.kind, v[o.k], bars.c); got.push({ k: o.k, kind: o.kind, r, ...(cross ? { cross } : {}), beside: pointAt(at, end, n, x.window), last: Array.from({ length: CLOSES + 1 }, (_, k) => ownPointAt(at, end - CLOSES + k, x.window)), ...(!o.late && ((r as { late?: number }).late ?? 0) > bars.t.length - 1 - end ? { missing: true as const } : {}) }) });
  // "Outside the band" beside "Below the lower band": the wider flag of the same moment repeats the other
  const flags = got.filter(q => q.kind === 'flag' && (q.r as Flag).ago !== null), last = bars.t.length - 1;
  for (const a of flags) for (const b of flags) { const p = a.r as Flag, q = b.r as Flag; if (a === b || p.often <= q.often || p.on !== q.on || p.ago !== q.ago || p.ran !== q.ran) continue; const wide = v[a.k], one = v[b.k]; let all = true; for (let i = last; all && i >= 0 && i > last - n; i--) all = one[i] !== 1 || wide[i] === 1; if (all) p.general = true }
  return got;
}
export function readAll(items: readonly Item[], c: Computed, bars: Bars, tf: string): Readings {
  const out: Readings = new Map();
  for (const x of items) { const v = c.values.get(x.key), got = v ? readOne(x, v, bars, tf) : []; if (got.length) out.set(x.key, got) }
  return out;
}

/** very unusual: so many standard deviations from the mean, or past this percentile on either side, of its own last candles; or a flag that says itself that something is far out (catalog.ts MARKS). What calls an AI trader for a coin it
    holds (the user 2026-12-30: "harus ensure setiap pemeriksaan itu triggernya jelas. Boleh masukkan kriteria tidak biasa sebagai trigger") */
export const VERY = { sd: 3, pct: 99 };
const RAISED = new Set(MARKS.filter(m => m.compare === 'value' && m.level === .5).map(m => `${m.indicator}.${m.output}`));
const isVery = (q: Read, p: Point | null | undefined): boolean | null => !p ? null : q.kind === 'flag' ? p.x > .5 : p.sd === null || p.lo === null || p.hi === null ? null : Math.abs(p.sd) >= VERY.sd || p.lo > VERY.pct || p.hi < 100 - VERY.pct;
export interface Became { indicator: string; output: string; source: Item['source']; value: number; sd: number | null; pct: number | null }
/** the indicators that became very unusual at the newest candle and were not at the one before, each once, by its own figure or its flag */
export function became(all: Readings): Became[] {
  return [...all].flatMap(([key, reads]) => {
    const x = itemOf(key)!, q = reads.find(q => { const o = x.outs.find(o => o.k === q.k); return !!o && !o.late && !o.aside && (q.kind === 'figure' || RAISED.has(`${key}.${q.k}`)) && isVery(q, q.last[CLOSES]) === true && isVery(q, q.last[CLOSES - 1]) === false });
    if (!q) return []; const p = q.last[CLOSES]!, flag = q.kind === 'flag'; return [{ indicator: key, output: q.k, source: x.source, value: sig(p.x), sd: flag ? null : sig(p.sd!, 3), pct: flag ? null : sig(place(p)!, 3) }];
  });
}

/** a reading in the outer 2 % of its window on either side: an indicator's own figure (catalog.ts `aside`), the farthest where it has several, the most unusual first. About one candle in 15 stands here with one
    of them on an ordinary day (measured on BTC, ETH and PUMP, 2026-12-28), and indicators of one family stand here together */
export const EDGE = 2;
/** a reading older than the others of its source is not "now": the top traders' ratio comes a day late, and stood among the unusual ones of this hour (found by the first call of an AI trader, 2026-12-28). The whole
    contract may be one candle behind for a minute after a close: that is every reading's lateness, not one's. It still stands in the sheet, with its age */
function old(all: Readings): (key: string, r: Reading) => boolean {
  const least: Record<string, number> = {}, of = (key: string) => itemOf(key)?.source ?? 'price', late = (r: Reading) => (r as { late?: number }).late ?? 0;
  for (const [key, list] of all) for (const { r } of list) least[of(key)] = Math.min(least[of(key)] ?? Infinity, late(r));
  return (key, r) => late(r) > least[of(key)];
}
/** the numbers that stand outside the reference line their chart draws by default */
export interface Beyond { key: string; k: string; v: number; up: boolean; sd: number; place: number }
export function sideOfLine(x: Item, q: Read): 1 | -1 | 0 {
  const p = q.beside, l = x.line; if (!l || l.k !== q.k || !p || p.sd === null) return 0;
  return l.by === 'sd' ? p.sd > l.at ? 1 : p.sd < -l.at ? -1 : 0 : p.lo! > l.at ? 1 : p.hi! < 100 - l.at ? -1 : 0;
}
export function beyond(all: Readings): Beyond[] {
  const out: Beyond[] = [], stale = old(all);
  for (const [key, list] of all) for (const q of list) { const s = stale(key, q.r) ? 0 : sideOfLine(itemOf(key)!, q); if (s) out.push({ key, k: q.k, v: sig(q.beside!.x, 4), up: s > 0, sd: sig(q.beside!.sd!, 3), place: Math.round(place(q.beside!)!) }) }
  return out;
}
export interface Odd { key: string; k: string; pct: number }
export function odd(all: Readings): Odd[] {
  const out: Odd[] = [], stale = old(all);
  for (const [key, list] of all) {
    let best: Odd | null = null; const outs = itemOf(key)!.outs;
    for (const { k, r } of list) { const pct = 'pct' in r && !stale(key, r) && !outs.find(o => o.k === k)?.aside ? r.pct : null; if (pct === null || pct > EDGE && pct < 100 - EDGE) continue; if (!best || Math.abs(pct - 50) > Math.abs(best.pct - 50)) best = { key, k, pct } }
    if (best) out.push(best);
  }
  return out.sort((a, b) => Math.abs(b.pct - 50) - Math.abs(a.pct - 50));
}
/** what came on within the last `n` candles, one flag of each indicator: of several the one that is on least often, for the others of that moment only say it in general ("Any band"). A state that lasted and is
    over now is told as ended, never as if it had just begun; an event of one candle has happened */
export interface Just { key: string; k: string; ago: number; ended: boolean }
export function just(all: Readings, n = 2): Just[] {
  const out: Just[] = [], stale = old(all);
  for (const [key, list] of all) {
    let best: Just | null = null, often = Infinity;
    for (const { k, r } of list) {
      if (!('on' in r) || r.ago === null || stale(key, r) || !(r.on ? r.ago <= n : r.ago < n)) continue;
      const ended = !r.on && r.ran > 1; if (!best || best.ended && !ended || best.ended === ended && r.often < often) { best = { key, k, ago: r.on ? r.ago - 1 : r.ago, ended }; often = r.often }
    }
    if (best) out.push(best);
  }
  return out;
}
/** the closes of the last day, one an hour and the newest: a small line of how the price went. An hour without its candle is left out */
export function trend(b: Bars, hours = 24): number[] {
  const n = b.t.length - 1, out: number[] = []; let i = n;
  for (let h = 0; n >= 0 && h <= hours; h++) { const t = b.t[n] - h * 3600; while (i > 0 && b.t[i] > t) i--; if (b.t[i] === t) out.push(b.c[i]) }
  return out.reverse();
}
/** the change of the close over a span, in percent */
export function change(b: Bars, seconds: number): number | null {
  const n = b.t.length - 1; if (n < 1) return null; const from = b.t[n] - seconds; let i = n; while (i >= 0 && b.t[i] > from) i--;
  return i < 0 || !b.c[i] ? null : sig(100 * (b.c[n] / b.c[i] - 1), 4);
}

/** who came in over a period and at which average price (DV12 Futures & Spot Loaders), counted from the hourly rows as the Terminal counts a picked period */
export interface Loaders { days: number; longs: number | null; shorts: number | null; spot: number | null; hours_unknown: number }
export function loaders(rows: Rows, to: number, days: number): Loaders | null {
  const from = to - days * DAY, list = rows.between(from - 3600, to) as any[]; if (!list.length || rows.begins() > from) return null;
  const e = entries(list, from, to), at = (v: number | null) => v === null ? null : sig(v);
  return { days, longs: at(e.long.avg), shorts: at(e.short.avg), spot: at(e.spot.avg), hours_unknown: e.gaps };
}
