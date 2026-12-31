/* What the page draws, from a reading: a row of the Setups table (conditions, score, time left, the trade it would make), the
   facts a signal is stored with, and the chart's panes, strips and marks. Words and values only: no formula and no setting of an
   indicator leaves the worker beyond what a condition says (UD666). Times are UTC seconds. */
import { STEP, TF_S } from './bars.ts';
import type { Bars } from './bars.ts';
import { expiry, read } from './engine.ts';
import type { Compiled, Group, Reading, Signal, Step } from './engine.ts';
import type { Cond, Nn } from './kinds.ts';
import { num, official } from './kinds.ts';
import { near, scoreAt, scores, slotNear, slotPart } from './nearness.ts';
import type { Part } from './nearness.ts';
import { atrAt, plan } from './trades.ts';
import type { Plan } from './trades.ts';

/** `n`: the number it has on the page: the triggers from 1 in their order, then the active ones */
export interface CondRow { n: number; name: string; rule: string; met: boolean; turn: boolean; near: number; now: string; needs: string; val: string; short: string; at: number | null;
  /** the indicator it reads, a shorter name, three letters; what it waits for there, on which candles */ ind: string; ind_s?: string; ind_a: string; /** its whole name in the Terminal's list, where `ind` is shorter */ ind_f?: string; ev: string; tf: string;
  /** it holds at this candle, read by itself: a condition whose turn has not come may hold and still count for nothing */ holds: boolean;
  /** no trigger: it must hold on the signal's own candle (UD991) */ active?: true;
  /** a condition of several parts (two dots, a chain of steps): how many are done, and how near the next one is */ part?: Part }
/** `stage`: the triggers met in order; of conditions that hold together, how many hold */
export interface Row { ticker: string; setup: string; name: string; side: 'long' | 'short'; order: 'sequence' | 'together'; stage: number; score: number; signal: boolean; left_s: number | null; /** the longest a trade is held */ hours: number;
  conditions: CondRow[]; scores: { t: number; v: number }[]; plan: Plan | null }
export interface Facts { from: number | null; to: number | null; marks: Mark[]; segs: Seg[]; met: { name: string; t: number }[];
  /** the conditions that were active on the signal's candle, by name; absent from a setup without one */ active?: string[] }
/** `pane`: the condition whose pane it stands in, or null: on the candles, over them or (`below`) under them */
export interface Mark { n: number; t: number; pane: number | null; v: number; below?: boolean }
export interface Seg { n: number; a: number; b: number; v: number }

const own = (s: Step) => s.cond;
const numberOf = (c: Compiled, q: number): number => { const k = c.chain.indexOf(q); return k >= 0 ? k + 1 : c.chain.length + c.active.indexOf(q) + 1 };
const says = (c: Cond, i: number) => ({ ind: c.ind[0], ...(c.ind[2] ? { ind_s: c.ind[2] } : {}), ind_a: c.ind[1], ...(c.reads ? { ind_f: official(c.reads) } : {}), ev: c.ev, tf: c.spec.tf, holds: c.met(i) });
/** the step of condition `k` that the next candle is measured against: of its chains the nearest */
function nextStep(c: Compiled, k: number, i: number, ptr: readonly number[] | null): Cond {
  const { chains } = c.slots[k]; let best = own(chains[0][Math.min(ptr?.[0] ?? 0, chains[0].length - 1)]), v = -1;
  chains.forEach((ch, q) => { const p = Math.min(ptr?.[q] ?? 0, ch.length - 1), w = (p + near(c, ch[p].cond, i)) / ch.length; if (w > v) { v = w; best = ch[p].cond } });
  return best;
}
/** the step that met trigger `k` in the group */
const metStep = (c: Compiled, g: Group, k: number): Cond => { const ch = c.slots[c.chain[k]].chains[g.via[k]]; return ch[ch.length - 1].cond };

/** the opener's event the page names: the last one before the second condition was met (each event starts the standby's hours anew; those
    after it change no condition that is met) */
function openedAt(c: Compiled, g: Group): { j: number; t: number; count: number } {
  const { spec } = c.slots[c.chain[0]].chains[0][0].cond, own = c.x.of(spec.tf), last = g.k > 1 ? own.at(g.at[1]) : Infinity, need = spec.at_least as number;
  const of = g.events.filter((e, k) => k < need || e <= last), j = of[of.length - 1]; return { j, t: own.b.t[j], count: of.length };
}

/** the 5m candle that closed candle `j` of a timeframe */
function closedBy(c: Compiled, tf: string, j: number): number { const { at } = c.x.of(tf); let a = 0, z = c.x.b.t.length - 1; while (a < z) { const m = (a + z) >> 1; if (at(m) < j) a = m + 1; else z = m } return a }
/** "3 dots", "2 times" */
const many = (q: Cond, n: number) => `${n} ${q.unit ?? 'time'}${n === 1 ? '' : 's'}`;

export function row(c: Compiled, r: Reading, ticker: string, i = c.x.b.t.length - 1): Row {
  const { setup, x, slots } = c, b = x.b, seq = setup.order === 'sequence', g = r.group, k = seq ? g?.k ?? 0 : 0, now = b.t[i] + STEP, signal = r.signals.length > 0 && r.signals[r.signals.length - 1].i === i;
  const conditions = slots.map((s, q): CondRow => {
    const base = { n: numberOf(c, q), rule: s.rule }, p0 = c.chain.indexOf(q);     // its place among the triggers, or -1
    if (seq && p0 < 0) { const cond = own(s.chains[0][0]), w = cond.say(i), on = cond.met(i); return { ...base, ...says(cond, i), active: true, name: cond.title, met: on, turn: !on, near: on ? 1 : Math.round(Math.min(.99, near(c, cond, i)) * 1000) / 1000, now: w.now, needs: w.needs, val: on ? w.now : w.val, short: on ? '✓' : w.short, at: null } }
    if (seq && g && p0 < k) {
      const cond = metStep(c, g, p0), first = p0 === 0, o = first ? openedAt(c, g) : null, w = cond.metAs(o ? closedBy(c, cond.spec.tf, o.j) : g.at[p0]);
      return { ...base, ...says(cond, i), name: cond.title, met: true, turn: false, near: 1, needs: w.needs, at: o ? o.t + TF_S[cond.spec.tf] : b.t[g.at[p0]] + STEP, now: w.val, val: o && (cond.unit || o.count > 1) ? many(cond, o.count) : w.val, short: '✓' };
    }
    const ptr = seq && g && p0 === Math.max(1, k) ? g.ptr : null, cond = nextStep(c, q, i, ptr), w = cond.say(i), name = cond.title;     // of a condition with two roads the nearer one, whose figures these are
    if (!seq && cond.met(i)) return { ...base, ...says(cond, i), name, met: true, turn: true, near: 1, now: w.now, needs: w.needs, val: 'holds', short: '✓', at: null };
    const seen = g && k === 0 ? g.count : 0, p = seq ? slotPart(c, q, i, seen, ptr) : null, v = { ...base, ...says(cond, i), name, met: false, turn: seq ? p0 === k : true, near: Math.round((seq ? slotNear(c, q, i, seen, ptr) : Math.min(.99, near(c, cond, i))) * 1000) / 1000, now: w.now, needs: w.needs, val: w.val, short: w.short, at: null, ...(p && p.of > 1 ? { part: { ...p, next: Math.round(p.next * 1000) / 1000 } } : {}) };
    // the opener with some of its events ("1 of 2"), or with one whose group gave its signal
    if (seq && p0 === 0) { const need = cond.spec.at_least as number, needs = cond.unit || need < 2 ? w.needs : `${need} times ${w.needs}`; if (g?.count) return { ...v, now: many(cond, g.count), needs, val: `${g.count} of ${need}`, short: `${g.count}/${need}` }; if (cond.met(i)) return { ...v, needs: cond.unit ? 'new dots' : 'a new start', val: 'signal already given', short: 'used' }; return { ...v, needs } }
    return v;
  });
  return { ticker, setup: setup.id, name: setup.name, side: setup.side, order: setup.order, stage: seq ? k : r.k, score: scoreAt(c, r, i), signal, left_s: seq && g && k >= 1 && !signal ? Math.max(0, expiry(c, g) - now) : null, conditions,
    hours: c.setup.hold_hours, scores: scores(c, r, i), plan: signal ? plan(c, r.signals[r.signals.length - 1].extreme, atrAt(c, i), b.c[i]) : seq && g && k >= 1 ? plan(c, g.extreme, atrAt(c, i), b.c[i]) : null };
}

/** a condition's name in a list of steps: its indicator and timeframe, as the table names it */
const called = (q: Cond) => `${q.ind[0]} ${q.spec.tf}`;
/** where a group's conditions were met, for the chart: of a row now, or stored with a signal (`given`: conditions that hold together have no group) */
export function facts(c: Compiled, g: Group | null, given = false): Facts {
  const none: Facts = { from: null, to: null, marks: [], segs: [], met: [] }; if (!g) return given && c.active.length ? { ...none, active: c.active.map(q => called(own(c.slots[q].chains[0][0]))) } : none;
  const { x, slots, setup } = c, b = x.b, long = setup.side === 'long', out: Facts = { ...none, ...(g.k ? { from: b.t[g.at[0]] + STEP, to: g.signal >= 0 ? b.t[g.signal] + STEP : expiry(c, g) } : {}) };       // the standby starts when enough events are in
  if (g.signal >= 0 && c.active.length) out.active = c.active.map(q => called(own(slots[q].chains[0][0])));
  for (let q = 0; q < g.k; q++) {
    const cond = metStep(c, g, q), o = q ? null : openedAt(c, g), i = o ? closedBy(c, cond.spec.tf, o.j) : g.at[q], pane = cond.pane?.(i), last = q === c.chain.length - 1, n = q + 1;
    if (o && pane) { out.met.push({ name: called(cond), t: o.t + TF_S[cond.spec.tf] }); out.marks.push({ n, t: o.t, pane: n, v: pane.v[o.j] as number }); continue }
    out.met.push({ name: called(cond), t: b.t[i] + STEP });
    const from = cond.from?.(i); if (from) out.segs.push({ n, a: from.at, b: b.t[i], v: from.v });
    if (pane) { const h = x.of(cond.spec.tf), j = h.at(i); out.marks.push({ n, t: h.b.t[j], pane: n, v: pane.v[j] as number }) } else { const under = long === last; out.marks.push({ n, t: b.t[i], pane: null, v: under ? b.l[i] : b.h[i], ...(under ? { below: true } : {}) }) }
  }
  return out;
}

/* ---- the chart ---- */
const cut = (v: Nn, d: number): Nn => v === null || !Number.isFinite(v) ? null : Math.round(v * 10 ** d) / 10 ** d;
/** candles `a` to `z`: the first open, the columns, and where a candle is missing ([index, how many]) */
export function barsOut(b: Bars, a: number, z: number) {
  const skip: [number, number][] = []; for (let i = a + 1; i <= z; i++) { const m = (b.t[i] - b.t[i - 1]) / STEP - 1; if (m > 0) skip.push([i - a, m]) }
  const s = (v: number[]) => v.slice(a, z + 1); return { t0: b.t[a], step: STEP, n: z - a + 1, skip, o: s(b.o), h: s(b.h), l: s(b.l), c: s(b.c) };
}
export interface ChartPane { n: number; active?: true; /** an active one: does it hold at the last candle? */ on?: boolean; name: string; /** the condition's indicator, as the table names it */ short: string; kind: 'dots' | 'line'; tf_s: number; now: string; decimals: number; below: boolean; ref: number | null; t: number[]; v: Nn[]; band: Nn[] | null; hot: (0 | 1)[] | null; met: [number, number][] }
export function chart(c: Compiled, r: Reading, a: number, z: number) {
  const { x, slots, setup } = c, b = x.b, from = b.t[a], to = b.t[z] + STEP, panes: ChartPane[] = [], lines: { name: string; tf_s: number; t: number[]; v: Nn[] }[] = [];
  slots.forEach((s, q) => { const cond = s.chains[0][0].cond, p = cond.pane?.(z);
    if (cond.line) { const h = x.of(cond.spec.tf); const j0 = Math.max(0, h.at(a)), j1 = h.at(z); const v: Nn[] = []; for (let i = a, j = -2; i <= z; i++) { const k = h.at(i); if (k !== j) { j = k; if (k >= j0) v.push(cut(cond.line.v(i), x.dec + 2)) } } lines.push({ name: cond.line.name, tf_s: TF_S[cond.spec.tf], t: h.b.t.slice(j0, j1 + 1), v }) }
    if (!p) return;
    const d = p.decimals === 0 ? 1 : x.dec + 2, own = x.of(cond.spec.tf), closed = own.at(z); let j0 = 0; while (j0 < p.t.length && p.t[j0] + p.tf_s <= from) j0++;
    const j1 = closed + 1, met: [number, number][] = [];
    for (let j = j0; j < j1; j++) { const on = p.hot ? p.hot[j] === 1 : p.v[j] !== null && (p.below ? (p.v[j] as number) < (p.ref as number) : (p.v[j] as number) > (p.ref as number)); if (!on) continue; const e = met[met.length - 1]; if (e && e[1] === p.t[j]) e[1] += p.tf_s; else met.push([p.t[j], p.t[j] + p.tf_s]) }
    panes.push({ n: numberOf(c, q), ...(c.active.includes(q) ? { active: true, on: cond.met(z) } : {}), name: p.name, short: cond.ind[0], kind: p.kind, tf_s: p.tf_s, now: p.now, decimals: p.decimals === 0 ? 0 : x.dec, below: p.below, ref: p.ref ?? null, t: p.tf_s === STEP ? [] : p.t.slice(j0, j1), v: p.v.slice(j0, j1).map(v => cut(v, d)),
      band: p.band ? p.band.slice(j0, j1).map(v => cut(v, d)) : null, hot: p.hot ? p.hot.slice(j0, j1) : null, met: met.filter(m => m[0] < to) }) });
  // the level the next candle has to cross: of the trigger in turn (the second one while no standby is open), and of the active conditions that do not hold
  panes.sort((p, q) => p.n - q.n);
  const levels: { n: number; active?: true; v: number; word: string }[] = [], seq = setup.order === 'sequence', k = r.group?.k ?? 0;
  const turn = c.chain[Math.min(c.chain.length === 1 ? k : Math.max(1, k), c.chain.length)];
  slots.forEach((s, q) => { if (seq && q !== turn && !c.active.includes(q)) return; const cond = nextStep(c, q, z, seq && q === turn ? r.group?.ptr ?? null : null); if (cond.met(z)) return; const l = cond.level?.(z); if (l && !cond.line) levels.push({ n: numberOf(c, q), ...(c.active.includes(q) ? { active: true } : {}), v: l.v, word: c.active.includes(q) ? cond.ev : l.word }) });
  return { panes, lines, levels, facts: facts(c, r.group) };
}

/** a signal as edge-bff stores it: the prices it was read from, the plan at its close, and the facts for its chart */
export function signalOut(c: Compiled, s: Signal, ticker: string) {
  const b = c.x.b, atr = atrAt(c, s.i), p = plan(c, s.extreme, atr, b.c[s.i]);
  return { ticker, setup: c.setup.id, version: c.setup.version, side: c.setup.side, t: s.t, close: b.c[s.i], extreme: s.extreme, atr, dist_pct: Math.round(p.dist_pct * 1e4) / 1e4, too_far: p.too_far, facts: facts(c, s.group, true) };
}
export { num, read };
