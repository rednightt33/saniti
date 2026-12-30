/* Figures of net buying with any setting, for every stock (EXEC UD1052 step 3; the user 2026-12-30: "Kemudian bagaimana kalau menggunakan settingan yang diatur oleh user, dia minta untuk screen saham"): institutional net over 13 days, of foreigners alone, in the nego market; the top 4 brokers over 17 days.

   What is read is the running broker sums on the disk (flows.ts); what works a figure out is the Terminal's own formula (terminal/src/calc/flow.ts), so a figure of a list is the one its chart draws. The formula is given a stock's days as rows of a few brokers that stand for all: of each broker, or of each class of brokers, what it bought less
   what it sold, and one more that bought and sold the rest. Whatever is made of net buying and of the value traded comes out the same; what is made of anything else (lots, transactions, how much one broker bought before it sold) does not, and is not told. Which is which is no list of indicators: every indicator with its settings is tried once on
   made-up brokers, whole and in that short form (`needOf`), so a new one of either kind finds its place by itself. */
import { computeFlow, flowDefaults, type FlowParams, type FlowRows } from '../../edge-bff/terminal/src/calc/flow.ts';
import type { SeriesDef } from './calc.ts';
import type { Flows, OwnDays } from './flows.ts';
import { PAST_WHEN, type PastKind } from './keys.ts';
import { pastInto } from './past.ts';
import { BOARDS_KEPT, LEAST_DAYS, SIDES, buyOf, rowOf, sideOf, type Board } from './sums.ts';

/** a flow indicator's series: which, which of its outputs, and its settings by the Terminal's names */
export interface FlowRef { kind: 'flow'; metric: string; output: string; params?: Record<string, unknown> }
/** what it takes: every broker apart, or their classes with those it names apart; the markets it is of; how many days before a day its figure reads, that day too; Infinity where it is as many as there are (days in a row) */
export interface NetNeed { every: boolean; named: string[]; boards: Board[]; days: number }
type Row = readonly [day: number, broker: string, side: 0 | 1, board: number, bv: number, sv: number, other?: number];
const REST = '~', NONE = '?', /** the Terminal's order: 0 foreign, 1 domestic */ sideAt = (side: 0 | 1) => side ? 'D' as const : 'F' as const;

function rowsOf(xs: readonly Row[], N: number, has?: Uint8Array): FlowRows {
  const n = xs.length, brokers = [...new Set(xs.map(r => r[1]))].sort(), at = new Map(brokers.map((b, k) => [b, k])), f = () => new Float64Array(n), R: FlowRows = { n, N, t: new Int32Array(n), b: new Uint16Array(n), inv: new Uint8Array(n), brd: new Uint8Array(n), bv: f(), sv: f(), bl: f(), sl: f(), bf: f(), sf: f(), brokers, has: has ?? new Uint8Array(N) };
  xs.forEach(([t, b, i, m, bv, sv, other], k) => { R.t[k] = t; R.b[k] = at.get(b)!; R.inv[k] = i; R.brd[k] = m; R.bv[k] = bv; R.sv[k] = sv; if (other !== undefined) { R.bl[k] = bv / other; R.sl[k] = sv / (other * 1.1); R.bf[k] = 1 + other % 7; R.sf[k] = 1 + other % 5 } if (!has) R.has[t] = 1 }); return R;
}
/** the figure on each day, null where it has none; `close` only where it is tried: what reads the prices is no figure of net buying */
const figure = (r: FlowRef, rows: FlowRows, classes: Record<string, string>, close: number[] = []): (number | null)[] => (computeFlow(r.metric, { rows, dates: Array.from({ length: rows.N }, (_, k) => new Date(Date.UTC(2020, 0, 1) + k * 864e5).toISOString().slice(0, 10)), close, volume: close.map(x => x * 1e5), insider: [], classification: classes } as never, (r.params ?? {}) as FlowParams) as Record<string, (number | null)[]>)[r.output] ?? [];

/* ---- what a figure takes, tried on brokers that are not there ---- */
const CLASSES = ['Institutional-heavy', 'Retail-heavy', 'Mixed', 'Niche'], CODE = /\b[A-Z]{2}\b/g; const needs = new Map<string, NetNeed | null>();
/** the brokers a setting names */
const namedIn = (p: Record<string, unknown>, classes: Record<string, string>): string[] => [...new Set(Object.entries(p).filter(([k]) => /broker|inst|retail|list/.test(k)).flatMap(([, v]) => [v].flat().flatMap(x => String(x).match(CODE) ?? [])))].filter(b => b in classes);
/** rows in their short form (the made-up ones; netFigure writes the same into its arrays): what `keep` says stays by its name, the others by their class */
function short(xs: readonly Row[], cls: Record<string, string>, keep: (b: string) => boolean): Row[] {
  const by = new Map<string, Row[]>(); for (const r of xs) { const k = `${r[0]} ${r[2]} ${r[3]}`; (by.get(k) ?? by.set(k, []).get(k)!).push(r) } const out: Row[] = [];
  for (const g of by.values()) { const [t, , i, m] = g[0], net = new Map<string, number>(); let buy = 0; for (const [, b, , , bv, sv] of g) { const n = keep(b) ? b : cls[b] ?? NONE; net.set(n, (net.get(n) ?? 0) + bv - sv); buy += bv } out.push(...inShort(t, i, m, net, buy)) } return out;
}
/** one side of one market on a day: each net as a purchase or a sale, and the rest of what was bought beside them */
function* inShort(t: number, i: 0 | 1, m: number, net: Iterable<readonly [string, number]>, buy: number): Generator<Row> { let up = 0; for (const [b, v] of net) { if (!v) continue; if (v > 0) up += v; yield [t, b, i, m, Math.max(v, 0), Math.max(-v, 0)] } const rest = Math.max(0, buy - up); yield [t, REST, i, m, rest, rest] }

/** What a figure with these settings takes of the sums; null where it is made of more than net buying and the value traded, or names one broker over fewer days than such a figure is told of (CONTRACT.md "Broker data given out") */
export function needOf(r: FlowRef, classes: Record<string, string>): NetNeed | null {
  const p = { ...flowDefaults(r.metric), ...r.params } as Record<string, unknown>, id = JSON.stringify([r.metric, r.output, p]), had = needs.get(id); if (had !== undefined) return had; const got = tried({ ...r, params: p }, p, classes); if (needs.size > 500) needs.clear(); needs.set(id, got); return got;
}
/** brokers that are not there and their trades on `n` days */
function sampleOf(p: Record<string, unknown>, classes: Record<string, string>, named: readonly string[], N: number): { cls: Record<string, string>; made: (kind: number) => { rows: Row[]; close: number[] } } {
  // of every class some more brokers than a "top" of them takes on either side, those named among them, one without a class. In the last sample the same brokers buy the most on every day there is, for what counts days in a row
  const most = Math.max(3, ...Object.entries(p).map(([k, v]) => /top/.test(k) && typeof v === 'number' ? v : 0)), per = Math.min(16, Math.ceil(most * .9) + 1), list: (readonly [string, string])[] = [...named.map(b => [b, classes[b]] as const), ...CLASSES.flatMap((c, k) => Array.from({ length: per }, (_, n) => [`${k}${String.fromCharCode(65 + n)}`, c] as const)), ['0~', ''] as const], cls = Object.fromEntries(list.filter(x => x[1]));
  const made = (kind: number): { rows: Row[]; close: number[] } => { let s = 7919 * (kind + 1); const rnd = () => (s = s * 16807 % 2147483647) / 2147483647, rows: Row[] = [], close = [1000];
    for (let t = 0; t < N; t++) { close[t] = Math.max(50, (close[t - 1] ?? 1000) * (.97 + .06 * rnd())); for (const [j, [b]] of list.entries()) for (const i of [0, 1] as const) for (const m of [0, 1, 2]) { if (!kind && rnd() < .4 && t) continue; const x = kind ? 1e7 * (j + 2) + 1e3 * Math.floor(rnd() * 900) : 1e6 * (1 + Math.floor(rnd() * 900)), y = kind ? 1e6 * (j + 2) : 1e6 * (1 + Math.floor(rnd() * 900)); rows.push([t, b, i, m, x, y, 500 + Math.floor(rnd() * 900)]) } } return { rows, close } }; return { cls, made };
}
/** Of settings given by their names those the figure differs by, on the made-up brokers: how a line is drawn, or what is told beside it, is none of them */
export function matters(r: FlowRef, as: Record<string, unknown>, classes: Record<string, string>): Record<string, unknown> {
  const p = { ...flowDefaults(r.metric), ...r.params, ...as }, id = JSON.stringify([r.metric, r.output, p, Object.keys(as)]), had = kept.get(id); if (had) return had; const N = 14 + lengths(p), { cls, made } = sampleOf(p, classes, namedIn(p, classes), Math.min(420, N)), x = made(0), rows = rowsOf(x.rows, Math.min(420, N)), of = (q: Record<string, unknown>) => JSON.stringify(figure({ ...r, params: q }, rows, cls, x.close)), all = of(p);
  const usual = { ...flowDefaults(r.metric), ...r.params } as Record<string, unknown>, out = Object.fromEntries(Object.entries(as).filter(([k]) => of({ ...p, [k]: usual[k] }) !== all)); if (kept.size > 500) kept.clear(); kept.set(id, out); return out;
}
const kept = new Map<string, Record<string, unknown>>(), /** the days its lengths come to together, whichever they are */ lengths = (p: Record<string, unknown>): number => Object.values(p).reduce((s: number, v) => s + (typeof v === 'number' && Number.isInteger(v) && v > 1 && v <= 400 ? v : 0), 0);
function tried(r: FlowRef, p: Record<string, unknown>, classes: Record<string, string>): NetNeed | null {
  const boards = (() => { const v = p.boards, xs = v === undefined || v === null || Array.isArray(v) && !v.length ? BOARDS_KEPT : [v].flat().flatMap(x => String(x).split(',')).map(x => x.trim()); return BOARDS_KEPT.filter(b => (xs as string[]).includes(b)) })(), named = namedIn(p, classes), N = Math.min(420, 14 + lengths(p)); if (!boards.length) return null;
  const { cls, made } = sampleOf(p, classes, named, N), samples = [0, 1].map(made);
  const same = (a: (number | null)[], b: (number | null)[], varied: boolean) => { let n = 0; for (let k = 0; k < N; k++) { const x = a[k], y = b[k]; if (typeof x !== 'number' || !Number.isFinite(x)) { if (typeof y === 'number' && Number.isFinite(y)) return false; continue } if (typeof y !== 'number' || Math.abs(x - y) > 1e-6 * Math.max(1, Math.abs(x))) return false; n++ } return n > 5 && (!varied || new Set(a.filter(x => x !== null)).size > 1) };
  const whole = samples.map(x => figure(r, rowsOf(x.rows, N), cls, x.close)), c = { ...cls, ...Object.fromEntries(CLASSES.map(c => [c, c])) };
  // the runs of the last sample are one long run: only that they are the same is asked of it
  const own = (every: boolean) => { const keep = (b: string) => every ? true : named.includes(b), xs: Row[][] = []; for (const [k, x] of samples.entries()) { xs[k] = short(x.rows, cls, keep); if (!same(whole[k], figure(r, rowsOf(xs[k], N), c), !k)) return null } return { xs, c } };
  const g = own(false), form = g ?? own(true); if (!form) return null; const every = !g; if ((every || named.length) && boards.join() !== 'Regular') return null /* brokers by their names are kept of the regular market alone */;
  // how far back a day's figure reads: the fewest days with which the last one is still what it is with all of them
  const last = (k: number, n: number) => { const x = form.xs[k].filter(q => q[0] >= N - n).map(q => [q[0] - (N - n), ...q.slice(1)] as unknown as Row); return figure(r, rowsOf(x, n), form.c).at(-1) ?? null }, fits = (n: number) => whole.every((w, k) => { const x = w.at(-1) ?? null, y = last(k, n); return x === null ? y === null : y !== null && Math.abs(x - y) <= 1e-6 * Math.max(1, Math.abs(x)) });
  let a = 1, z = N; if (!fits(z)) return null; while (a < z) { const m = a + z >> 1; if (fits(m)) z = m; else a = m + 1 } return named.length && z < LEAST_DAYS ? null : { every, named, boards, days: z > N - 5 ? Infinity : z };
}

/* ---- the figure of every stock ---- */
export interface NetFrom { flows: Flows; own: OwnDays; classes: Record<string, string>; /** where a stock of the sums stands among the stocks asked for */ place: (ticker: string) => number | undefined }
/** the most a slice of the stocks holds in memory while it is worked out */
const SLICE = 6e6;
/** The figure of every stock on its newest `days` days, the newest first, or against its own past: [day][stock] as the table's blocks are. `rest` gives others their turn.
    What it reads from the disk and what it gives the formula are arrays filled again and again: made anew each time, those of ninety brokers stood at 200 MB before they were cleared away (measured 2026-12-30) */
export async function netFigure(r: FlowRef, need: NetNeed, from: NetFrom, days: number, past: readonly [PastKind, number] | undefined, rest: () => Promise<void>): Promise<{ t: Uint16Array; v: Float32Array; n: number; days: number } | null> {
  const { flows: F, own, classes } = from, kept = F.sessions, wide = past ? PAST_WHEN : days, least = Math.min(kept, need.days + (past ? PAST_WHEN + past[1] : days) - 1), stocks = F.stocks.flatMap((t, s) => { const k = from.place(t); return k === undefined ? [] : [[s, k] as const] }), cls = [...new Set(Object.values(classes))], codes = need.every ? F.codes() : need.named;
  // who stands in the short form, in the order the formula has its brokers in, and of each market and side: what was bought, the net of all, of each class and of each broker kept apart
  const names = [...codes, ...(need.every ? [] : cls), NONE, REST].sort(), label = new Map(names.map((n, k) => [n, k])), other = label.get(NONE)!, still = label.get(REST)!, parts = need.boards.flatMap(b => ([0, 1] as const).map(i => { const S = sideAt(i); return { m: BOARDS_KEPT.indexOf(b), i, buy: buyOf(b, S), net: rowOf(b, S), of: [...codes.map(c => [c, sideOf(c, S), need.every ? undefined : classes[c]] as const), ...(need.every ? [] : cls.map(c => [c, rowOf(b, sideOf(c, S)), undefined] as const))].filter(x => F.has(x[1])) } }));
  const lines = [...new Set([...parts.flatMap(x => [x.buy, x.net, ...x.of.map(y => y[1])]), ...BOARDS_KEPT.flatMap(b => SIDES.map(s => buyOf(b, s)))])].filter(n => F.has(n)), at = new Map(lines.map((n, k) => [n, k])), any = BOARDS_KEPT.flatMap(b => SIDES.flatMap(s => at.get(buyOf(b, s)) ?? [])), P = parts.map(q => ({ i: q.i, m: q.m, buy: at.get(q.buy) ?? -1, net: at.get(q.net) ?? -1, of: q.of.map(([n, row, c]) => ({ to: label.get(n)!, row: at.get(row)!, less: c === undefined ? -1 : label.get(c)! })) }));
  const known = { ...classes, ...Object.fromEntries(cls.map(c => [c, c])) }, rf: FlowRef = { ...r, params: { ...flowDefaults(r.metric), ...r.params } }, L = lines.length, sum = new Float64Array(names.length), used = new Int16Array(names.length), found: [number, Float32Array][] = []; let late: (readonly [number, number])[] = [], room = 0, t!: Int32Array, b!: Uint16Array, inv!: Uint8Array, brd!: Uint8Array, bv!: Float64Array, sv!: Float64Array, none!: Float64Array;
  const over = async (xs: readonly (readonly [number, number])[], D: number, final: boolean): Promise<void> => {
    const top = D * parts.length * (names.length + 1); if (top > room) { room = top; t = new Int32Array(top); b = new Uint16Array(top); inv = new Uint8Array(top); brd = new Uint8Array(top); bv = new Float64Array(top); sv = new Float64Array(top); none = new Float64Array(top) }
    const most = Math.max(1, Math.floor(SLICE / (8 * (D + 2) * L))), x = new Float64Array(Math.min(most, xs.length) * (D + 2) * L); for (let a = 0; a < xs.length; a += most) {
      const part = xs.slice(a, a + most), W = part.length; F.byDay(lines, D, part.map(y => y[0]), x);
      for (const [w, [s, k]] of part.entries()) { await rest(); const on = own.get(s), has: number[] = []; let c = 0, n = 0, some = false; used.fill(-1);
        for (let d = 0; d < D; d++) { if (on && !on[kept - D + d]) continue; const v = (j: number) => j < 0 ? 0 : x[(d * L + j) * W + w]; let traded = 0; for (const j of any) traded += v(j); has.push(traded ? 1 : 0); if (traded) { some = true;
          for (const q of P) { const buy = v(q.buy), whole = v(q.net); if (!buy && !whole) continue; sum.fill(0); let told = 0, up = 0; for (const y of q.of) { const z = v(y.row); if (!z) continue; sum[y.to] += z; if (y.less >= 0) sum[y.less] -= z; else told += z } if (!need.every && Math.abs(whole - told) >= 1) sum[other] = whole - told;
            const put = (j: number, buys: number, sells: number) => { t[n] = c; b[n] = j; used[j] = 1; inv[n] = q.i; brd[n] = q.m; bv[n] = buys; sv[n] = sells; n++ }; for (let j = 0; j < sum.length; j++) { const z = sum[j]; if (!z || j === still) continue; if (z > 0) up += z; put(j, Math.max(z, 0), Math.max(-z, 0)) } const left = Math.max(0, buy - up); put(still, left, left) } } c++ }
        if (!final && (!some || c < least)) { late.push([s, k]); continue } if (!some) continue;
        const brokers: string[] = []; for (let j = 0; j < used.length; j++) if (used[j] > 0) { used[j] = brokers.length; brokers.push(names[j]) } for (let q = 0; q < n; q++) b[q] = used[b[q]]; const z = none.subarray(0, n), v = figure(rf, { n, N: c, t: t.subarray(0, n), b: b.subarray(0, n), inv: inv.subarray(0, n), brd: brd.subarray(0, n), bv: bv.subarray(0, n), sv: sv.subarray(0, n), bl: z, sl: z, bf: z, sf: z, brokers, has: Uint8Array.from(has) }, known), y = new Float32Array(wide).fill(NaN);
        if (past) pastInto(v, [past[0], past[1]], c - 1, y, 0); else for (let d = 0; d < days && d < c; d++) { const q = v[c - 1 - d]; if (typeof q === 'number' && Number.isFinite(q)) y[d] = q } if (y.some(q => !Number.isNaN(q))) found.push([k, y]) } } };
  // most stocks trade every day; those that have missed some are looked for further and further back
  for (let D = Math.min(kept, least + 4), xs = stocks; xs.length; D = Math.min(kept, D * 3)) { late = []; await over(xs, D, D === kept); xs = late }
  const n = found.length; if (!n) return null; found.sort((a, b) => a[0] - b[0]); const v = new Float32Array(n * wide); found.forEach(([, y], q) => { for (let d = 0; d < wide; d++) v[d * n + q] = y[d] }); return { t: Uint16Array.from(found, x => x[0]), v, n, days: wide };
}
/** the reference of a series, where it is a flow indicator's figure */
export const flowRef = (d: SeriesDef | undefined): FlowRef | null => { const r = (d as unknown as { ref?: FlowRef } | undefined)?.ref; return d?.group === 'flow' && d.kind === 'num' && r?.kind === 'flow' && typeof r.metric === 'string' ? r : null };
