/* What the page draws, from a reading: a row of the Setups table (conditions, score, time left, the trade it would make), the
   facts a signal is stored with, and the chart's panes, strips and marks. Words and values only: no formula and no setting of an
   indicator leaves the worker beyond what a condition says (UD666). Times are UTC seconds. */
import { STEP, TF_S } from './bars.ts';
import type { Bars } from './bars.ts';
import { expiry, read } from './engine.ts';
import type { Compiled, Group, Reading, Signal, Step } from './engine.ts';
import type { Cond, Nn } from './kinds.ts';
import { num } from './kinds.ts';
import { near, scoreAt, scores, slotNear, slotPart } from './nearness.ts';
import type { Part } from './nearness.ts';
import { atrAt, plan } from './trades.ts';
import type { Plan } from './trades.ts';

export interface CondRow { n: number; name: string; rule: string; met: boolean; turn: boolean; near: number; now: string; needs: string; val: string; short: string; at: number | null;
  /** the indicator it reads, a shorter name for a narrow box, what it waits for there, on which candles */ ind: string; ind_s?: string; ev: string; tf: string;
  /** it holds at this candle, read by itself: a condition whose turn has not come may hold and still count for nothing */ holds: boolean;
  /** a condition of several parts (two dots, a chain of steps): how many are done, and how near the next one is */ part?: Part }
export interface Row { ticker: string; setup: string; name: string; side: 'long' | 'short'; order: 'sequence' | 'together'; stage: number; score: number; signal: boolean; left_s: number | null;
  conditions: CondRow[]; scores: { t: number; v: number }[]; plan: Plan | null }
export interface Facts { from: number | null; to: number | null; marks: Mark[]; segs: Seg[]; met: { name: string; t: number }[] }
/** `pane`: the condition whose pane it stands in, or null: on the candles, over them or (`below`) under them */
export interface Mark { n: number; t: number; pane: number | null; v: number; below?: boolean }
export interface Seg { n: number; a: number; b: number; v: number }

const own = (s: Step) => s.cond;
const says = (c: Cond, i: number) => ({ ind: c.ind[0], ...(c.ind[1] ? { ind_s: c.ind[1] } : {}), ev: c.ev, tf: c.spec.tf, holds: c.met(i) });
/** the step of condition `k` that the next candle is measured against: of its chains the nearest */
function nextStep(c: Compiled, k: number, i: number, ptr: readonly number[] | null): Cond {
  const { chains } = c.slots[k]; let best = own(chains[0][Math.min(ptr?.[0] ?? 0, chains[0].length - 1)]), v = -1;
  chains.forEach((ch, q) => { const p = Math.min(ptr?.[q] ?? 0, ch.length - 1), w = (p + near(c, ch[p].cond, i)) / ch.length; if (w > v) { v = w; best = ch[p].cond } });
  return best;
}
/** the step that met condition `k` in the group */
const metStep = (c: Compiled, g: Group, k: number): Cond => { const ch = c.slots[k].chains[g.via[k]]; return ch[ch.length - 1].cond };

/** the opener's event the page names: the last one before the second condition was met (each event starts the standby's hours anew; those
    after it change no condition that is met) */
function openedAt(c: Compiled, g: Group): { j: number; t: number } {
  const own = c.x.of(c.slots[0].chains[0][0].cond.spec.tf), last = g.k > 1 ? own.at(g.at[1]) : Infinity, need = c.slots[0].chains[0][0].cond.spec.at_least as number;
  const j = g.events.filter((e, k) => k < need || e <= last).pop() as number; return { j, t: own.b.t[j] };
}

export function row(c: Compiled, r: Reading, ticker: string, i = c.x.b.t.length - 1): Row {
  const { setup, x, slots } = c, b = x.b, seq = setup.order === 'sequence', g = r.group, k = seq ? g?.k ?? 0 : 0, now = b.t[i] + STEP, signal = r.signals.length > 0 && r.signals[r.signals.length - 1].i === i;
  const conditions = slots.map((s, q): CondRow => {
    const base = { n: q + 1, rule: s.rule };
    if (seq && g && q < k) {
      const cond = metStep(c, g, q), first = q === 0, w = cond.metAs(g.at[q]);
      return { ...base, ...says(cond, i), name: cond.title, met: true, turn: false, near: 1, needs: w.needs, at: first ? openedAt(c, g).t + TF_S[cond.spec.tf] : b.t[g.at[q]] + STEP, now: w.val, val: first ? `${g.count} ${g.count === 1 ? 'dot' : 'dots'}` : w.val, short: '✓' };
    }
    const ptr = seq && g && q === Math.max(1, k) ? g.ptr : null, cond = nextStep(c, q, i, ptr), w = cond.say(i), name = cond.title;     // of a condition with two roads the nearer one, whose figures these are
    if (!seq && cond.met(i)) return { ...base, ...says(cond, i), name, met: true, turn: true, near: 1, now: w.now, needs: w.needs, val: 'holds', short: '✓', at: null };
    const seen = g && k === 0 ? g.count : 0, p = seq ? slotPart(c, q, i, seen, ptr) : null, v = { ...base, ...says(cond, i), name, met: false, turn: seq ? q === k : true, near: Math.round((seq ? slotNear(c, q, i, seen, ptr) : Math.min(.99, near(c, cond, i))) * 1000) / 1000, now: w.now, needs: w.needs, val: w.val, short: w.short, at: null, ...(p && p.of > 1 ? { part: { ...p, next: Math.round(p.next * 1000) / 1000 } } : {}) };
    // the opener with some of its events: "1 of 2"
    if (seq && q === 0 && g?.count) { const need = cond.spec.at_least as number; return { ...v, now: `${g.count} ${g.count === 1 ? 'dot' : 'dots'}`, val: `${g.count} of ${need}`, short: `${g.count}/${need}` } }
    return v;
  });
  return { ticker, setup: setup.id, name: setup.name, side: setup.side, order: setup.order, stage: seq ? k : r.k, score: scoreAt(c, r, i), signal, left_s: seq && g && k >= 1 && !signal ? Math.max(0, expiry(c, g) - now) : null, conditions,
    scores: scores(c, r, i), plan: seq && g && k >= 1 ? plan(c, g.extreme, atrAt(c, i), b.c[i]) : null };
}

/** where a group's conditions were met, for the chart: of a row now, or stored with a signal */
export function facts(c: Compiled, g: Group | null): Facts {
  const none: Facts = { from: null, to: null, marks: [], segs: [], met: [] }; if (!g) return none;
  const { x, slots, setup } = c, b = x.b, long = setup.side === 'long', out: Facts = { ...none, from: g.first, to: g.signal >= 0 ? b.t[g.signal] + STEP : expiry(c, g) };
  for (let q = 0; q < g.k; q++) {
    const cond = metStep(c, g, q), i = g.at[q], pane = cond.pane?.(i), last = q === slots.length - 1;
    if (q === 0) { const { j, t } = openedAt(c, g); out.met.push({ name: cond.title, t: t + TF_S[cond.spec.tf] }); out.marks.push({ n: 1, t, pane: 1, v: pane ? pane.v[j] as number : x.of(cond.spec.tf).b.c[j] }); continue }
    out.met.push({ name: cond.title, t: b.t[i] + STEP });
    const from = cond.from?.(i); if (from) out.segs.push({ n: q + 1, a: from.at, b: b.t[i], v: from.v });
    if (pane) out.marks.push({ n: q + 1, t: b.t[i], pane: q + 1, v: pane.v[x.of(cond.spec.tf).at(i)] as number }); else { const under = long === last; out.marks.push({ n: q + 1, t: b.t[i], pane: null, v: under ? b.l[i] : b.h[i], ...(under ? { below: true } : {}) }) }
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
export interface ChartPane { n: number; name: string; kind: 'dots' | 'line'; tf_s: number; now: string; decimals: number; below: boolean; ref: number | null; t: number[]; v: Nn[]; band: Nn[] | null; hot: (0 | 1)[] | null; met: [number, number][] }
export function chart(c: Compiled, r: Reading, a: number, z: number) {
  const { x, slots, setup } = c, b = x.b, from = b.t[a], to = b.t[z] + STEP, panes: ChartPane[] = [], lines: { name: string; tf_s: number; t: number[]; v: Nn[] }[] = [];
  slots.forEach((s, q) => { const cond = s.chains[0][0].cond, p = cond.pane?.(z);
    if (cond.line) { const h = x.of(cond.spec.tf); const j0 = Math.max(0, h.at(a)), j1 = h.at(z); const v: Nn[] = []; for (let i = a, j = -2; i <= z; i++) { const k = h.at(i); if (k !== j) { j = k; if (k >= j0) v.push(cut(cond.line.v(i), x.dec + 2)) } } lines.push({ name: cond.line.name, tf_s: TF_S[cond.spec.tf], t: h.b.t.slice(j0, j1 + 1), v }) }
    if (!p) return;
    const d = p.decimals === 0 ? 1 : x.dec + 2, own = x.of(cond.spec.tf), closed = own.at(z); let j0 = 0; while (j0 < p.t.length && p.t[j0] + p.tf_s <= from) j0++;
    const j1 = closed + 1, met: [number, number][] = [];
    for (let j = j0; j < j1; j++) { const on = p.hot ? p.hot[j] === 1 : p.v[j] !== null && (p.below ? (p.v[j] as number) < (p.ref as number) : (p.v[j] as number) > (p.ref as number)); if (!on) continue; const e = met[met.length - 1]; if (e && e[1] === p.t[j]) e[1] += p.tf_s; else met.push([p.t[j], p.t[j] + p.tf_s]) }
    panes.push({ n: q + 1, name: p.name, kind: p.kind, tf_s: p.tf_s, now: p.now, decimals: p.decimals === 0 ? 0 : x.dec, below: p.below, ref: p.ref ?? null, t: p.tf_s === STEP ? [] : p.t.slice(j0, j1), v: p.v.slice(j0, j1).map(v => cut(v, d)),
      band: p.band ? p.band.slice(j0, j1).map(v => cut(v, d)) : null, hot: p.hot ? p.hot.slice(j0, j1) : null, met: met.filter(m => m[0] < to) }) });
  // the level the next candle has to cross: of the condition in turn (the second one while no standby is open)
  const levels: { n: number; v: number; word: string }[] = [], seq = setup.order === 'sequence', k = r.group?.k ?? 0;
  if (seq ? k < slots.length : true) slots.forEach((s, q) => { if (seq && q !== Math.max(1, k)) return; const cond = nextStep(c, q, z, seq ? r.group?.ptr ?? null : null); if (cond.met(z)) return; const l = cond.level?.(z); if (l && !cond.line) levels.push({ n: q + 1, v: l.v, word: l.word }) });
  return { panes, lines, levels, facts: facts(c, r.group) };
}

/** a signal as edge-bff stores it: the prices it was read from, the plan at its close, and the facts for its chart */
export function signalOut(c: Compiled, s: Signal, ticker: string) {
  const b = c.x.b, atr = atrAt(c, s.i), p = plan(c, s.extreme, atr, b.c[s.i]);
  return { ticker, setup: c.setup.id, version: c.setup.version, side: c.setup.side, t: s.t, close: b.c[s.i], extreme: s.extreme, atr, dist_pct: Math.round(p.dist_pct * 1e4) / 1e4, too_far: p.too_far, facts: facts(c, s.group) };
}
export { num, read };
