/* A setup read candle by candle (EXEC-STRATEGY-ENGINE A; HYPEUSDT_STRATEGIES.md 8.3). Everything is computed again from the
   candles at every reading, so a restart loses nothing, and the stage at a candle reads that candle and the ones before it only.

   sequence: the first condition opens a standby. Its events at most `gap` candles of its timeframe apart are one group; the
   group counts once it has `at_least` of them, and lives until standby_hours after its last event closed. In the group the
   other conditions are met one after another. A condition may be met on the candle that met the one before it only when it says
   `same_candle`. A step marked `early` may come before the group counts; a later step of its chain that comes too early takes the
   chain back to its start. A group gives one signal; groups that signal on one candle are one signal with the farther stop.
   together: a signal is the first candle on which every condition holds. */
import { HOUR, STEP, TF_S } from './bars.ts';
import type { Bars } from './bars.ts';
import { KINDS } from './kinds.ts';
import type { Cond, Series } from './kinds.ts';
import { chainsOf } from './setups.ts';
import type { Setup } from './setups.ts';

export interface Step { cond: Cond; same: boolean; early: boolean }
export interface Slot { chains: Step[][]; title: string; rule: string }
export interface Compiled { setup: Setup; x: Series; slots: Slot[] }
export function compile(setup: Setup, x: Series): Compiled {
  const slots = setup.conditions.map((c, k) => {
    const chains = chainsOf(c).map(ch => ch.map(s => ({ cond: KINDS[s.kind](x, s), same: !!s.same_candle, early: !!s.early })));
    if (k === 0 && setup.order === 'sequence' && !chains[0][0].cond.holds) throw new Error(`setup ${setup.id}: a ${chains[0][0].cond.spec.kind} cannot open a standby.`);
    const one = chains.length === 1 && chains[0].length === 1, bare = (s: Step) => s.cond.rule.replace(/, \w+$/, ''), low = (q: string) => q[0].toLowerCase() + q.slice(1);
    const rule = one ? chains[0][0].cond.rule : chains.map(ch => ch.map((s, i) => i ? bare(s) : low(bare(s))).join(' then ')).join(', or ');
    // "Breakout or Buy A 5m": what meets it, by any of its roads
    const ends = chains.map(ch => ch[ch.length - 1].cond), tf = ends.every(q => q.spec.tf === ends[0].spec.tf) ? ` ${ends[0].spec.tf}` : '';
    return { chains, title: [...new Set(ends.map(q => tf && q.title.endsWith(tf) ? q.title.slice(0, -tf.length) : q.title))].join(' or ') + tf, rule: rule[0].toUpperCase() + rule.slice(1) };
  });
  return { setup, x, slots };
}

export interface Group {
  first: number; last: number;        // the opens of the first and last event's candle, in the opener's timeframe
  count: number; events: number[];    // their indices there
  extreme: number;                    // the lowest low (long) or highest high (short) since the first event
  k: number;                          // the conditions met, in order
  at: number[]; via: number[];        // per condition met: the 5m candle, and which of its chains
  ptr: number[]; ptrAt: number[];     // how far each chain of the condition in turn has come
  signal: number;                     // the candle of its signal, or -1
}
export interface Signal { i: number; t: number; extreme: number; group: Group | null }
export interface Reading {
  signals: Signal[];
  /** the group shown at the last candle: the farthest one still alive (or the one that signalled on it) */
  group: Group | null; k: number;
  /** per candle: the conditions met of the group shown there, its events, and how far the chains of the condition in turn had come
      (only where one had: most candles have none) */
  stage: Int8Array; count: Int16Array; steps: Record<number, number[]>;
}

/** the group's end: `standby_hours` after its last event's candle closed */
export const expiry = (c: Compiled, g: Group): number => g.last + TF_S[c.slots[0].chains[0][0].cond.spec.tf] + (c.setup.standby_hours as number) * HOUR;

export function read(c: Compiled, n = c.x.b.t.length): Reading {
  return c.setup.order === 'sequence' ? sequence(c, n) : together(c, n);
}

function sequence(c: Compiled, n: number): Reading {
  const { x, slots, setup } = c, b = x.b, long = setup.side === 'long', worse = (p: number, q: number) => long ? Math.min(p, q) : Math.max(p, q), low = long ? b.l : b.h;
  const open = slots[0].chains[0][0].cond, tf = open.spec.tf, s = TF_S[tf], H: Bars = x.of(tf).b, at = x.of(tf).at, need = open.spec.at_least as number, gap = ((open.spec.gap as number) + 1) * s;
  const out: Reading = { signals: [], group: null, k: 0, stage: new Int8Array(n), count: new Int16Array(n), steps: {} };
  let live: Group[] = [], done = -1;
  /** the opener's candles closed up to `j`, known after candle `i` */
  const opened = (j: number, i: number) => {
    for (let q = done + 1; q <= j; q++) if (open.holds!(q)) {
      let g = live[live.length - 1];
      if (!g || H.t[q] - g.last > gap) { g = { first: H.t[q], last: H.t[q], count: 0, events: [], extreme: long ? H.l[q] : H.h[q], k: 0, at: [], via: [], ptr: slots[1].chains.map(() => 0), ptrAt: slots[1].chains.map(() => -1), signal: -1 }; live.push(g) }
      g.count++; g.events.push(q); g.last = H.t[q]; g.extreme = worse(g.extreme, long ? H.l[q] : H.h[q]);
      if (g.k === 0 && g.count >= need) { g.k = 1; g.at.push(i); g.via.push(0) }
    }
    done = Math.max(done, j);
  };
  for (let i = 0; i < n; i++) {
    const t = b.t[i];
    opened(i ? (H.t[at(i - 1) + 1] + s <= t ? at(i - 1) + 1 : at(i - 1)) : -1, i - 1);       // a candle of the opener whose own last 5m candle is missing ended by the clock
    live = live.filter(g => t < expiry(c, g));
    let sig: Signal | null = null;
    for (const g of live) {
      g.extreme = worse(g.extreme, low[i]);
      if (g.signal >= 0) continue;
      while (g.k < slots.length) {
        const turn = g.k >= 1, k = Math.max(1, g.k), chains = slots[k].chains; let hit = -1;
        for (let q = 0; q < chains.length && hit < 0; q++) {
          const ch = chains[q];
          while (g.ptr[q] < ch.length) {
            const step = ch[g.ptr[q]], before = g.ptr[q] ? g.ptrAt[q] : turn ? g.at[k - 1] : -1;
            if (!step.cond.met(i) || (before === i && !step.same)) break;
            if (!turn && !step.early) { g.ptr[q] = 0; break }
            g.ptr[q]++; g.ptrAt[q] = i;
          }
          if (turn && g.ptr[q] === ch.length) hit = q;
        }
        if (hit < 0) break;
        g.at.push(i); g.via.push(hit); g.k++;
        const next = slots[g.k]?.chains ?? []; g.ptr = next.map(() => 0); g.ptrAt = next.map(() => -1);
      }
      if (g.k === slots.length) { g.signal = i; if (!sig) sig = { i, t, extreme: g.extreme, group: g }; else if (worse(g.extreme, sig.extreme) === g.extreme) sig = { i, t, extreme: g.extreme, group: g } }
    }
    if (sig) out.signals.push({ ...sig, group: { ...(sig.group as Group), at: [...(sig.group as Group).at], events: [...(sig.group as Group).events] } });
    opened(at(i), i);
    // the group shown: the farthest that the next candle can still take on, or the one that signalled here
    let g: Group | null = null;
    for (const q of live) if (q.signal === i || (q.signal < 0 && t + STEP < expiry(c, q))) if (!g || q.k > g.k || (q.k === g.k && q.last >= g.last)) g = q;
    if (g) { out.stage[i] = g.k; out.count[i] = g.count; if (g.ptr.some(q => q > 0)) out.steps[i] = [...g.ptr] }
    if (i === n - 1) { out.group = g; out.k = g?.k ?? 0 }
  }
  return out;
}

function together(c: Compiled, n: number): Reading {
  const b = c.x.b, long = c.setup.side === 'long', out: Reading = { signals: [], group: null, k: 0, stage: new Int8Array(n), count: new Int16Array(n), steps: {} }, conds = c.slots.map(s => s.chains[0][0].cond);
  const back = (c.setup.stop.hours as number) * HOUR; let was = true;
  for (let i = 0; i < n; i++) {
    const k = conds.filter(q => q.met(i)).length, all = k === conds.length; out.stage[i] = k;
    if (all && !was) { let e = long ? b.l[i] : b.h[i]; for (let q = i; q >= 0 && b.t[i] - b.t[q] < back; q--) e = long ? Math.min(e, b.l[q]) : Math.max(e, b.h[q]); out.signals.push({ i, t: b.t[i], extreme: e, group: null }) }
    was = all;
  }
  out.k = n ? out.stage[n - 1] : 0;
  return out;
}
