/* What the signals that worked had in common, against those that did not (UD1009, UD1011; the user 2026-12-29: "kalau untuk mengukur kesamaan [...] yang penting ada di MCP saja"; "tidak apa, asal fact based"). The connector's alone.

   Every signal of a test (after.ts) is laid out by one trait at a time, as it was known on the day of the signal: the third of them with the lowest value beside the third with the highest, and how many of each rose as much as was asked for.
   Counted, nothing guessed; but of a dozen traits one or two look good by chance. So the signals are parted at the middle of their time too, and a trait is said to hold only where the same third did better in both halves, by 3 points at least,
   on enough signals of enough days. A trait that does not hold is told as such, and what held before need not go on. */
import { afterwards, type After, type Over } from './after.ts';
import { everyBar, reader } from './calc.ts';
import { alone, boundTo, pause, priceInput } from './history.ts';
import { DAY, type Ind } from './keys.ts';
import { INDEX } from './prices.ts';
import { Refused, type Ask, type Cond, type Screener } from './screen.ts';

export const GOAL = 10, FEW = 90, /** points of difference, signals and days of each third in each half */ LEAST = { points: 3, signals: 30, days: 15 };
export interface Third { /** the values of the trait it holds, from and to */ from: number; to: number; n: number; /** % that rose as much as was asked */ reached: number; avg: number; factor: number | null }
export interface Trait { n: string; u: string; low: Third; high: Third; /** points more of the high third than of the low one that got there: of all, of the first half of the time, of the second */ gap: number; early: number; late: number; holds: boolean }
export interface Apart { goal: number; days: number; n: number; reached: number; /** the day that parts the two halves */ half: string; traits: Trait[] }
/** prices alone, for they go back to 2018: a trait of the broker data would leave out most of the signals */
const OF: [n: string, u: string, id: string, f: string, set: Record<string, string>][] = [['RSI', '', 'I13', 'n1', { period: '14' }], ['Distance from the 50-day average', '%', 'I01', 'n1', { period: '50' }], ['Distance from the 200-day average', '%', 'I01', 'n1', { period: '200' }], ['Distance from the 52-week high', '%', 'hi52', 'n1', { period: '52 weeks' }], ['Price change over 5 days', '%', 'I17', 'n1', { period: '5' }], ['Price change over 21 days', '%', 'I17', 'n1', { period: '21' }], ['Volume against its 20-day average', '×', 'vol_ratio', 'n1', {}], ['Usual daily range (ATR)', '%', 'I31', 'n1', {}], ['Strength of the trend (ADX)', '', 'I07', 'n1', {}], ['Money Flow Index', '', 'I47', 'n1', {}]];
const MORE: [n: string, u: string][] = [['Value traded a day', 'Rp B'], ['IHSG over the 21 days before', '%'], ['IHSG over the 5 days before', '%']];
export const TRAITS = OF.length + MORE.length;
const short = (x: number) => Math.abs(x) < 1e-6 ? 0 : Number(x.toPrecision(5));

export async function apart(S: Screener, a: Ask, o: Over & { goal?: number | null }): Promise<After & { apart: Apart }> {
  const goal = o.goal ?? GOAL; if (!(typeof goal === 'number' && goal > 0 && goal <= 1000)) throw new Refused('goal', `goal is ${JSON.stringify(goal)?.slice(0, 30)}. Write the rise in % that counts as having worked, a number above 0, for example 10.`); if ((o.days ?? []).length > 1) throw new Refused('days', 'What the signals had in common is told for one length of holding. Send one number, for example [20].');
  const days = o.days?.[0] ?? 20, sig: { t: string; d: string; r: number }[] = [], test = await afterwards(S, a, { ...o, days: [days], every: (t, d, ret) => { if (ret[0] !== null) sig.push({ t, d, r: ret[0] }) } });
  if (sig.length < FEW) throw new Refused('conds', `Only ${sig.length} signals have been held for ${days} days; at least ${FEW} are needed to compare those that worked with the others. Ask for fewer conditions, or a longer time.`); return alone(async () => ({ ...test, apart: await compare(S, sig, days, goal) }));
}
async function compare(S: Screener, sig: { t: string; d: string; r: number }[], days: number, goal: number): Promise<Apart> {
  const B = S.bars!, at = new Map(B.days.map((d, k) => [d, k])), ic = B.column(INDEX, 'c'), rest = pause(), key = ([, , id, f, set]: (typeof OF)[number]): string => { const i = S.ind(id) as Ind; return S.keyOf({ id: '', i: id, f, op: 'gt', v: 0, v2: null, n: 1, p: Object.fromEntries(i.p.map(q => [q.k, set[q.k] === undefined ? q.d : q.o.findIndex(y => y.t === set[q.k])])), sh: 0, br: '', two: 0, pick: '', tf: DAY } as Cond) };
  const keys = OF.map(key), bound = new Map(boundTo([...new Set(keys)], B, B.days.length - 1).map(b => [b.def.key, b])), by = new Map<string, typeof sig>(); for (const s of sig) (by.get(s.t) ?? by.set(s.t, []).get(s.t)!).push(s);
  const rows: { k: number; r: number; x: number[] }[] = []; for (const [t, xs] of by) { await rest(); const b = B.bars(t), C = b.bars.C as number[], V = b.bars.V as (number | null)[], r = reader(priceInput(b), () => undefined), cols = keys.map(k => bound.has(k) ? everyBar(bound.get(k)!, r.t, r.full).num! : null), place = new Map(b.dates.map((d, i) => [d, i])), back = (k: number, n: number) => k >= n ? (ic[k] / ic[k - n] - 1) * 100 : NaN;
    for (const s of xs) { const i = place.get(s.d)!, k = at.get(s.d)!; let q = 0; for (let j = Math.max(0, i - 19); j <= i; j++) q += C[j] * (V[j] ?? 0); rows.push({ k, r: s.r, x: [...cols.map(c => typeof c?.[i] === 'number' ? c[i] : NaN) /* null, a figure not known yet, is no 0 (ERRORS M1609) */, i >= 19 ? q / 20e9 : NaN, back(k, 21), back(k, 5)] }) } }
  // a tie at the edge of a third is broken by the day and the return's own order in the list, the same each time
  const order = rows.map((_, j) => j).sort((p, q) => rows[p].k - rows[q].k || p - q), mid = rows[order[rows.length >> 1]].k, got = (xs: typeof rows) => xs.length ? 100 * xs.filter(y => y.r >= goal - 1e-7).length / xs.length : NaN, dayN = (xs: typeof rows) => new Set(xs.map(y => y.k)).size;
  const third = (xs: typeof rows, j: number): Third => { const up = xs.reduce((s, y) => s + Math.max(0, y.r), 0), dn = xs.reduce((s, y) => s - Math.min(0, y.r), 0); return { from: short(xs[0].x[j]), to: short(xs.at(-1)!.x[j]), n: xs.length, reached: short(got(xs)), avg: short(xs.reduce((s, y) => s + y.r, 0) / xs.length), factor: dn ? short(up / dn) : null } };
  const traits = [...OF.map(([n, u]) => [n, u]), ...MORE].flatMap(([n, u], j): Trait[] => { const xs = order.map(q => rows[q]).filter(y => Number.isFinite(y.x[j])).sort((p, q) => p.x[j] - q.x[j]), m = Math.floor(xs.length / 3); if (m < FEW / 3) return []; const lo = xs.slice(0, m), hi = xs.slice(-m), parts = [lo, hi].flatMap(z => [z.filter(y => y.k < mid), z.filter(y => y.k >= mid)]), gap = got(hi) - got(lo), early = got(parts[2]) - got(parts[0]), late = got(parts[3]) - got(parts[1]);
    return [{ n, u, low: third(lo, j), high: third(hi, j), gap: short(gap), early: short(early || 0), late: short(late || 0), holds: parts.every(z => z.length >= LEAST.signals && dayN(z) >= LEAST.days) && Math.sign(early) === Math.sign(late) && Math.min(Math.abs(early), Math.abs(late)) >= LEAST.points }] });
  return { goal, days, n: rows.length, reached: short(got(rows)), half: B.days[mid], traits: traits.sort((p, q) => +q.holds - +p.holds || Math.abs(q.gap) - Math.abs(p.gap)) };
}
