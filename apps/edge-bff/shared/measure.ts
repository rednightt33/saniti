/* The one calculator of what a figure did over time (EXEC UD1087, the user 2026-12-30: "kita harus melihat dari sisi struktural", then "Ya, bangun tahap 1"). A question about the past of a stock is put together of parts: whose, which figure, while
   what held, over which time and by what it is told apart, and what is wanted of it (the lowest, the highest, how long, how often, on average ...). Each part is chosen by itself here and works with every other, so a new combination needs no code of
   its own. No reading of a question, no name of an indicator and no word stands in this file: the service gives it the days (apps/screener-table src/measure.ts), and so does the page over a chart, whose candles it holds itself. */
export const PERS = ['period', 'week', 'month', 'year', 'weekday', 'yearmonth'] as const, TELLS = ['lowest', 'highest', 'average', 'total', 'last', 'change', 'length', 'times', 'share', 'when', 'later', 'together'] as const, WHICHES = ['newest', 'most', 'least'] as const;
export type Per = (typeof PERS)[number]; export type Tell = (typeof TELLS)[number]; export type Which = (typeof WHICHES)[number];
/** what is told of days, whatever the figure is: how long, how often, on which days, and the price after them */
export const OF_DAYS: ReadonlySet<Tell> = new Set(['length', 'times', 'share', 'when', 'later']);
/** One name's days, the oldest first: its close, the figure, and whether what is asked held (null: every day counts). `from`, `to`: the first and the last day on which all of it is known; `torn`: days on which its price was split and is not adjusted */
export interface Column { d: readonly string[]; c: ArrayLike<number | null>; v: ArrayLike<number | null> | null; on: ArrayLike<number> | null; from: number; to: number; torn?: readonly string[]; /** the days that are asked about, where another name's days say so: "how often is it up while IHSG falls" is of the days IHSG fell */ base?: ArrayLike<number> }
export interface Parts { per: Per | null; tell: Tell; which: Which | null; /** days, where the question names them */ from?: string; to?: string; /** how many candles "later" is */ h?: number; /** `change` is how far the figure itself moved, from its first day to its last and in its own unit; without it the price's, in % */ moved?: 1 }
/** `n`: the days in it that count, `of`: all its days that are known; `v`: what is told of it, `at` the day of that; `chg`: the price over it, in % from the close before it; `later`: the price so many candles after it, `day`: a total by the day, `prev`: against the one before, in % */
export interface Group { k: string; from: string; to: string; n: number; of: number; v: number | null; at?: string; avg: number | null; /** its lowest and highest figure, and how far the days lie from their average */ lo: number | null; hi: number | null; sd: number | null; chg: number | null; later: number | null; day?: number | null; prev?: number | null; prevDay?: number | null; /** it still goes on */ open?: 1 }
export interface Measured { groups: Group[]; /** the places of the groups that are the answer */ hit: number[]; from: string; to: string; /** the days known, and those of them that count */ of: number; n: number; /** the figure on the last day */ now: number | null; /** what is asked, of all those days as one */ all: number | null; allAt?: string; /** the average of what is told of the groups */ mean: number | null; /** of a figure that moved: its first, highest, lowest and newest day, each once and in their order, with the close of that day */ way?: Way[] }
export interface Way { k: 'first' | 'high' | 'low' | 'last'; at: string; v: number; c: number | null }
const ok = (x: unknown): x is number => typeof x === 'number' && Number.isFinite(x), sum = (xs: readonly number[]) => xs.reduce((a, b) => a + b, 0);
/** the Monday of a day's week */
export const mondayOf = (d: string): string => { const t = Date.parse(d.slice(0, 10)); return new Date(t - (new Date(t).getUTCDay() + 6) % 7 * 864e5).toISOString().slice(0, 10) };
/** which part of the days a day is in */
export const keyOf = (d: string, per: Per): string => per === 'week' ? mondayOf(d) : per === 'month' ? d.slice(0, 7) : per === 'year' ? d.slice(0, 4) : per === 'weekday' ? String((new Date(Date.parse(d.slice(0, 10))).getUTCDay() + 6) % 7) : d.slice(5, 7);
/** whether groups by it stand one after the other, so that one has another before it */
export const inTurn = (per: Per | null): boolean => per === 'week' || per === 'month' || per === 'year';
/** what stands behind "the most" where nothing is said: the deepest of the lowest, the longest, the most often; of weeks and months in turn the newest */
export const usualWhich = (p: Pick<Parts, 'per' | 'tell' | 'which'>): Which => p.which ?? (inTurn(p.per) ? 'newest' : p.tell === 'lowest' ? 'least' : p.tell === 'when' ? 'newest' : 'most');

/** The figures of a price itself: its close, its change from the day before, what was traded in shares and in Rp B, and how far it is under its highest close so far. `cut`: candles on which it was split and is not adjusted */
export const OWN_FIGS = ['price', 'change', 'volume', 'value', 'from_peak'] as const; export type OwnFig = (typeof OWN_FIGS)[number];
export function ownFigure(k: OwnFig, c: ArrayLike<number | null>, V: ArrayLike<number | null>, cut: ReadonlySet<number> = new Set()): (number | null)[] {
  let peak = 0; return Array.from({ length: c.length }, (_, i) => { const y = c[i], z = i ? c[i - 1] : null; if (k === 'volume') return ok(V[i]) ? V[i] : null; if (!ok(y)) return null; if (k === 'price') return y; if (k === 'value') return ok(V[i]) ? y * V[i]! / 1e9 : null; if (k === 'change') return ok(z) && z && !cut.has(i) ? (y / z - 1) * 100 : null; if (cut.has(i)) peak = 0; peak = Math.max(peak, y); return (y / peak - 1) * 100 });
}

/** what is wanted of some of its days */
function told(x: Column, p: Parts, is: readonly number[], of: number): { v: number | null; at?: number } {
  const v = x.v, xs = v ? is.filter(i => ok(v[i])) : [], pick = (low: boolean) => xs.reduce((b, i) => b < 0 || (low ? v![i]! < v![b]! : v![i]! > v![b]!) ? i : b, -1);
  switch (p.tell) {
    case 'lowest': case 'highest': { const i = pick(p.tell === 'lowest'); return i < 0 ? { v: null } : { v: v![i]!, at: i } }
    case 'average': return { v: xs.length ? sum(xs.map(i => v![i]!)) / xs.length : null };
    case 'total': return { v: xs.length ? sum(xs.map(i => v![i]!)) : null };
    case 'last': return xs.length ? { v: v![xs.at(-1)!]!, at: xs.at(-1)! } : { v: null };
    case 'share': return { v: of ? 100 * is.length / of : null };
    default: return { v: is.length };
  }
}
export function measure(x: Column, p: Parts): Measured {
  let a = x.from, z = x.to; while (a <= z && p.from && x.d[a].slice(0, 10) < p.from) a++; while (z >= a && p.to && x.d[z].slice(0, 10) > p.to) z--;
  const h = p.h ?? 5, held = (i: number) => !x.on || !!x.on[i], torn = (x.torn ?? []).map(d => x.d.findIndex(y => y.slice(0, 10) >= d)).filter(k => k > 0), whole = (i: number, j: number) => !torn.some(k => k > i && k <= j), c = x.c;
  /* the price from one candle's close to another's; none over a split that is not adjusted for */
  const move = (i: number, j: number): number | null => i < 0 || j >= x.d.length || !ok(c[i]) || !ok(c[j]) || !c[i] || !whole(i, j) ? null : (c[j]! / c[i]! - 1) * 100;
  /* the first and the last of these candles that have the figure, and how far it went between them */
  const known = (is: readonly number[]): number[] => p.moved && x.v ? is.filter(i => ok(x.v![i])) : [], went = (is: readonly number[]): number | null => { const ks = known(is); return ks.length < 2 ? null : x.v![ks.at(-1)!]! - x.v![ks[0]]! };
  const days: number[] = [], all: number[] = []; for (let i = a; i <= z; i++) { if (x.base && !x.base[i] && p.per !== 'period') continue; all.push(i); if (held(i)) days.push(i) }
  const parts: { k: string; is: number[]; of: number[] }[] = [];
  if (p.per === 'period') for (const i of days) { const l = parts.at(-1); if (l && l.is.at(-1) === i - 1) { l.is.push(i); l.of.push(i) } else parts.push({ k: x.d[i], is: [i], of: [i] }) }
  else if (p.per) { const at = new Map<string, (typeof parts)[number]>(); for (const i of all) { const k = keyOf(x.d[i], p.per); let g = at.get(k); if (!g) { at.set(k, g = { k, is: [], of: [] }); parts.push(g) } g.of.push(i); if (held(i)) g.is.push(i) } if (!inTurn(p.per)) parts.sort((s, t) => s.k < t.k ? -1 : 1) }
  else if (all.length) parts.push({ k: '', is: days, of: all });
  const groups = parts.map((g): Group => {
    const i = g.of[0], j = g.of.at(-1)!, run = p.per === 'period', chg = run || !p.per || inTurn(p.per) ? move(i - 1, j) ?? (i === 0 ? move(i, j) : null) : null, after = run ? move(p.tell === 'length' ? j : i, (p.tell === 'length' ? j : i) + h) : null, w = p.tell === 'change' ? { v: p.moved ? went(g.of) : chg } : p.tell === 'later' ? { v: after } : told(x, p, g.is, g.of.length), xs = x.v ? (p.tell === 'share' && !run ? g.of : g.is).filter(y => ok(x.v![y])) : [] /* beside how often it held stands what the figure was on every day, not on those alone */;
    const ys = xs.map(y => x.v![y]!), avg = ys.length ? sum(ys) / ys.length : null;
    return { k: g.k, from: x.d[i], to: x.d[j], n: g.is.length, of: g.of.length, v: w.v, ...('at' in w && w.at !== undefined ? { at: x.d[w.at] } : {}), avg, lo: ys.length ? ys.reduce((s, y) => Math.min(s, y)) : null, hi: ys.length ? ys.reduce((s, y) => Math.max(s, y)) : null, sd: ys.length > 1 ? Math.sqrt(sum(ys.map(y => (y - avg!) ** 2)) / (ys.length - 1)) : null, chg, later: after, ...(p.tell === 'total' ? { day: w.v === null || !xs.length ? null : w.v / xs.length } : {}), ...(run && j === x.to && z === x.to ? { open: 1 as const } : {}) };
  });
  if (inTurn(p.per)) groups.forEach((g, k) => { const b = groups[k - 1], to = (s: number | null | undefined, t: number | null | undefined) => ok(s) && ok(t) && t > 0 && s >= 0 ? (s / t - 1) * 100 : null; g.prev = b ? to(g.v, b.v) : null; if (g.day !== undefined) g.prevDay = b ? to(g.day, b.day) : null });
  const vs = groups.flatMap((g, k) => ok(g.v) ? [k] : []), which = usualWhich(p), one = which === 'newest' ? groups.length - 1 : vs.reduce((b, k) => b < 0 || (which === 'most' ? groups[k].v! > groups[b].v! || groups[k].v === groups[b].v && p.per === 'period' : groups[k].v! < groups[b].v!) ? k : b, -1), whole1 = told(x, p, days, all.length);
  /* days of the week whose shares read the same are one answer: "Selasa dan Rabu" */
  const alike = p.tell === 'share' && !!p.per && !inTurn(p.per) && which !== 'newest' && one >= 0 ? vs.filter(k => Math.round(groups[k].v!) === Math.round(groups[one].v!)) : [], hit = one < 0 ? [] : alike.length > 1 && alike.length < 4 && alike.length < groups.length ? alike : [one];
  let l = z; while (x.v && l >= a && !ok(x.v[l])) l--;
  return { groups, hit, from: x.d[a] ?? '', to: x.d[z] ?? '', of: all.length, n: days.length, now: x.v && l >= a ? x.v[l]! : null, all: p.tell === 'change' ? p.moved ? went(all) : move(a - 1, z) ?? move(a, z) : whole1.v, ...('at' in whole1 && whole1.at !== undefined ? { allAt: x.d[whole1.at] } : {}), mean: vs.length ? sum(vs.map(k => groups[k].v!)) / vs.length : null, ...(p.tell === 'change' && p.moved ? { way: wayOf(known(all)) } : {}) };
  function wayOf(ks: readonly number[]): Way[] { if (ks.length < 2) return []; const far = (low: boolean) => ks.reduce((b, i) => (low ? x.v![i]! < x.v![b]! : x.v![i]! > x.v![b]!) ? i : b), at: [Way['k'], number][] = [['first', ks[0]], ['last', ks.at(-1)!], ['high', far(false)], ['low', far(true)]]; return at.filter(([, i], j) => at.findIndex(y => y[1] === i) === j).sort((s, t) => s[1] - t[1]).map(([k, i]) => ({ k, at: x.d[i], v: x.v![i]!, c: ok(c[i]) ? c[i]! : null })) }
}
/** the days that stand furthest out, the furthest first */
export function furthest(x: Column, p: Parts, low: boolean, most: number): { at: string; v: number; chg: number | null; later: number | null }[] {
  const m = measure(x, { ...p, per: null }), h = p.h ?? 5, is: number[] = []; for (let i = x.from; i <= x.to; i++) if (x.d[i] >= m.from && x.d[i] <= m.to && (!x.on || x.on[i]) && x.v && ok(x.v[i])) is.push(i);
  const move = (i: number, j: number) => i < 0 || j >= x.d.length || !ok(x.c[i]) || !ok(x.c[j]) || !x.c[i] || (x.torn ?? []).some(d => d > x.d[i] && d <= x.d[j]) ? null : (x.c[j]! / x.c[i]! - 1) * 100;
  return is.sort((i, j) => (low ? x.v![i]! - x.v![j]! : x.v![j]! - x.v![i]!) || j - i).slice(0, most).map(i => ({ at: x.d[i], v: x.v![i]!, chg: move(i - 1, i), later: move(i, i + h) }));
}
/** how two names go together over the days both have: the correlation of their figures, and on how many of those days both went the same way */
export function together(x: Column, y: Column, p: Pick<Parts, 'from' | 'to'>): { r: number | null; same: number | null; n: number; from: string; to: string } {
  const at = new Map(y.d.map((d, i) => [d, i])), ps: [number, number][] = []; let from = '', to = '';
  for (let i = x.from; i <= x.to; i++) { const d = x.d[i], j = at.get(d); if (j === undefined || j < y.from || j > y.to || p.from && d < p.from || p.to && d > p.to || x.on && !x.on[i]) continue; const a = x.v?.[i], b = y.v?.[j]; if (!ok(a) || !ok(b)) continue; ps.push([a, b]); from ||= d; to = d }
  const n = ps.length; if (n < 3) return { r: null, same: null, n, from, to }; const m = [0, 1].map(k => sum(ps.map(q => q[k])) / n), s = (f: (q: [number, number]) => number) => sum(ps.map(f)), xx = s(q => (q[0] - m[0]) ** 2), yy = s(q => (q[1] - m[1]) ** 2), way = ps.filter(q => q[0] || q[1]);
  return { r: xx && yy ? s(q => (q[0] - m[0]) * (q[1] - m[1])) / Math.sqrt(xx * yy) : null, same: way.length ? 100 * way.filter(q => q[0] * q[1] > 0).length / way.length : null, n, from, to };
}
/** where a price stands: what it did over the usual stretches, and against its averages and its highest close of a year, each in % */
export interface Standing { last: number; day: string; chg: number | null; rows: { k: '1w' | '1m' | '3m' | 'ytd' | '1y' | 's50' | 's200' | 'high'; v: number }[] }
export function standing(x: Pick<Column, 'd' | 'c' | 'torn'>, to?: string): Standing | null {
  let z = x.d.length - 1; while (z >= 0 && (!ok(x.c[z]) || to && x.d[z] > to)) z--; if (z < 1) return null; const c = x.c, last = c[z]!, tornAt = (x.torn ?? []).map(d => x.d.findIndex(y => y >= d)).filter(k => k > 0 && k <= z).at(-1) ?? 0, from = (i: number) => i >= tornAt && i >= 0 && ok(c[i]) && c[i] ? (last / c[i]! - 1) * 100 : null, on = (d: string) => { let i = z; while (i >= 0 && x.d[i] > d) i--; return i };
  const back = (n: number) => { const d = new Date(Date.parse(x.d[z])); d.setUTCMonth(d.getUTCMonth() - n); return on(d.toISOString().slice(0, 10)) }, mean = (n: number) => { if (z - n + 1 < tornAt) return null; let s = 0; for (let i = z - n + 1; i <= z; i++) { if (!ok(c[i])) return null; s += c[i]! } return (last / (s / n) - 1) * 100 }, high = () => { let h = 0; for (let i = Math.max(tornAt, z - 251); i <= z; i++) if (ok(c[i])) h = Math.max(h, c[i]!); return z - tornAt < 60 ? null : (last / h - 1) * 100 };
  const rows = ([['1w', from(z - 5)], ['1m', from(back(1))], ['3m', from(back(3))], ['ytd', from(on(`${Number(x.d[z].slice(0, 4)) - 1}-12-31`))], ['1y', from(back(12))], ['s50', mean(50)], ['s200', mean(200)], ['high', high()]] as const).flatMap(([k, v]) => v === null ? [] : [{ k, v }]); return { last, day: x.d[z], chg: from(z - 1), rows };
}
