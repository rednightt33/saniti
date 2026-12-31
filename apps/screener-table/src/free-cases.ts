/* What a query has and the one table had not (EXEC UD1106; the user 2026-12-31: "pertanyaana agregasi juga bisa? denan filter in, or, not, and, case dan lain2 mirip SQl query", then "Pasang, lalu bangun"): kinds of stocks with names of the person's
   own (CASE WHEN), a limit on the figure of a row (HAVING), and brackets inside brackets (WHERE). The model writes no query: it names conditions of the form, and every figure stays one the program works out. */
import { valuesOf } from './figures.ts';
import type { Case, FreeCol } from './free-parts.ts';
import { Refused, type Ask, type Cond, type Screener } from './screen.ts';

export const MOST_CASES = 8, LONGEST = 40;
/** the two rows no name was given to: what fits none of the kinds, and what has no figure to be judged by. English in the table, as all of its heads */
export const OTHERS: [string, string] = ['Others', 'Lainnya'], UNSEEN: [string, string] = ['No figure', 'Belum ada angkanya'];

/** the kinds as a form, a page or a history sends them, checked */
export function casesOf(xs: unknown, S: Screener, at: string, bare: (x: any) => Ask): Case[] | undefined {
  if (xs == null || Array.isArray(xs) && !xs.length) return undefined; const no = (f: string, m: string): never => { throw new Refused(`${at}cases${f}`, m) }; if (!Array.isArray(xs)) return no('', 'cases is a list of kinds, each with a name and what holds of it.'); if (xs.length > MOST_CASES) no('', `${xs.length} kinds are named; at most ${MOST_CASES} in one table.`);
  const out = xs.map((x: any, k): Case => { const n = String(x?.n ?? '').replace(/\s+/g, ' ').trim(); if (!n || n.length > LONGEST) no(`[${k}].n`, `Give each kind a short name, at most ${LONGEST} letters.`); if (!x.conds?.length) no(`[${k}].conds`, `What holds of "${n}"? A kind has at least one condition.`); const a = bare(x); if (a.conds.some(c => c.op === 'top' || c.op === 'bot')) no(`[${k}].conds`, `A kind is told of each stock by itself, and the first so many are not: give "${n}" a number to be above or below.`); return { n, conds: a.conds, logic: a.logic, need: a.need } });
  const low = out.map(x => x.n.toLowerCase()), twice = low.find((n, k) => low.indexOf(n) < k || OTHERS.concat(UNSEEN).some(o => o.toLowerCase() === n)); if (twice) no('', `Two kinds are called "${twice}", or it is the name of the stocks that fit none. Give each a name of its own.`); return out;
}
export interface Placed { /** of every stock the kind it stands in, the first it fits; none of them: `cases.length`; no figure to judge it by: one more */ at: Uint8Array; /** each kind by itself, as a condition beside others counts it */ fits: Uint8Array[]; /** whether a stock can be judged by it */ seen: Uint8Array[] }
export function placed(S: Screener, cases: readonly Case[], bare: (x: any) => Ask): Placed {
  const all = Array.from({ length: S.n }, (_, k) => k), of = cases.map(x => { const a = bare(x), { hit } = S.matching(a), seen = new Uint8Array(S.n).fill(1); for (const c of a.conds) if ((S.ind(c.i) as any).f.find((f: any) => f.k === c.f)?.kind === 'number') { const v = valuesOf(S, plainOf(c), all); for (const k of all) if (!hit[k] && !Number.isFinite(v[k])) seen[k] = 0 } return { hit, seen } });
  const at = new Uint8Array(S.n); for (const k of all) { const j = of.findIndex(x => x.hit[k]); at[k] = j >= 0 ? j : of.every(x => x.seen[k]) ? cases.length : cases.length + 1 } return { at, fits: of.map(x => x.hit), seen: of.map(x => x.seen) };
}
/** the figure a condition reads, without its side */
const plainOf = (c: Cond): Cond => { const { v2: _2, past: _3, ref: _4, avg: _5, by: _6, g: _7, after: _8, times: _9, ago: _10, w: _11, among: _12, ...x } = c as any; return { ...x, op: 'gt', v: 0, v2: null, n: 1 } };
/** the name of a place in both languages, the kinds as the person wrote them */
export const nameOf = (cases: readonly Case[], at: number): [string, string] => at < cases.length ? [cases[at].n, cases[at].n] : at === cases.length ? OTHERS : UNSEEN;

/* ---- a limit on a row's figure ---- */
export const limited = (c: FreeCol): boolean => c.above !== undefined || c.below !== undefined;
/** judged as the figure is told, to seven digits: a row that shows 45 is not below 45 */
export const within = (c: FreeCol, v0: number, v = Number.isFinite(v0) ? Number(v0.toPrecision(7)) : NaN): boolean => !limited(c) || Number.isFinite(v) && (c.above === undefined || v > c.above) && (c.below === undefined || v < c.below);
/** how far a figure is from the limit it misses: what is told where no row is past it */
export const offBy = (c: FreeCol, v: number): number => !Number.isFinite(v) ? Infinity : Math.max(0, c.above === undefined ? 0 : c.above - v, c.below === undefined ? 0 : v - c.below);
export const limitT = (c: FreeCol, T: (v: number) => string, id: boolean): string => c.above !== undefined && c.below !== undefined ? `${id ? 'antara' : 'between'} ${T(c.above)} ${id ? 'dan' : 'and'} ${T(c.below)}` : c.above !== undefined ? `${id ? 'di atas' : 'above'} ${T(c.above)}` : `${id ? 'di bawah' : 'below'} ${T(c.below!)}`;

/* ---- brackets inside brackets ---- */
type Tree = { k: number; no?: 1 } | { op: 'and' | 'or'; xs: Tree[] };
/** the other side of a condition, as the form writes it; none: it has no other side in one condition */
const TURN: Record<string, string> = { above: 'below', below: 'above', between: 'outside', outside: 'between', is: 'is_not', is_not: 'is', positive: 'negative', negative: 'positive', rising: 'falling', falling: 'rising' };
const MANY = 20;
/** "((1 and 2) or 3) and not (4 and 5)" over the conditions by their numbers, as the logic and the groups the screen has: whichever of "all of these, each one of several" and "any of these, each all of several" takes the fewer conditions. The
    screen's own words and its buttons then say what was asked for, and nothing after this knows of brackets */
export function unfolded(where: string, conds: readonly any[]): { logic: 'all' | 'any'; conditions: any[] } {
  const no = (m: string): never => { throw new Refused('where', `${m} where is null, or the numbers of the conditions with and, or, not and brackets: "((1 and 2) or 3) and not (4 and 5)".`) }, ts = where.toLowerCase().replaceAll('&&', ' and ').replaceAll('||', ' or ').match(/\(|\)|and|or|not|\d+|[^\s()\d]+/g) ?? []; let at = 0;
  const lit = (k: number, neg: boolean): Tree => { if (k < 1 || k > conds.length) no(`There is no condition ${k}: ${conds.length} ${conds.length === 1 ? 'is' : 'are'} written.`); return { k: k - 1, ...(neg ? { no: 1 as const } : {}) } }, turned = (t: Tree): Tree => 'k' in t ? { k: t.k, ...(t.no ? {} : { no: 1 as const }) } : { op: t.op === 'and' ? 'or' : 'and', xs: t.xs.map(turned) };
  const one = (): Tree => { const w = ts[at++]; if (w === 'not') return turned(one()); if (w === '(') { const x = any(); if (ts[at++] !== ')') no('A bracket is not closed.'); return x } if (/^\d+$/.test(w ?? '')) return lit(Number(w), false); return no(w ? `"${w}" stands where a condition or a bracket is meant.` : 'It ends too early.') }, chain = (word: 'and' | 'or', next: () => Tree): Tree => { const xs = [next()]; while (ts[at] === word) { at++; xs.push(next()) } return xs.length > 1 ? { op: word, xs } : xs[0] }, all = () => chain('and', one), any = () => chain('or', all);
  if (!ts.length) no('It is empty.'); const tree = any(); if (at < ts.length) no(`"${ts[at]}" is one too many.`); const used = new Set<number>(), walk = (t: Tree): void => { if ('k' in t) used.add(t.k); else t.xs.forEach(walk) }; walk(tree); const left = conds.findIndex((_, k) => !used.has(k)); if (left >= 0) no(`Condition ${left + 1} does not stand in it. Name every one.`);
  // the parts of a normal form, each a set of conditions; a part that holds another says nothing more
  type Part = Map<string, { k: number; no: boolean }>; const form = (t: Tree, out: 'and' | 'or'): Part[] => { if ('k' in t) return [new Map([[`${t.no ? '-' : ''}${t.k}`, { k: t.k, no: !!t.no }]])]; const xs = t.xs.map(x => form(x, out)); const ys = t.op === out ? xs.flat() : xs.reduce((a, b) => { if (a.length * b.length > 64) no('It is too long to be read as one screen: write fewer conditions.'); return a.flatMap(p => b.map((q): Part => new Map([...p, ...q]))) }); return ys.filter((p, k) => !ys.some((q, j) => j !== k && [...q.keys()].every(x => p.has(x)) && (q.size < p.size || j < k))) };
  const size = (ps: Part[]) => ps.reduce((n, p) => n + p.size, 0), any1 = form(tree, 'or'), all1 = form(tree, 'and'), asAny = size(any1) <= size(all1), ps = asAny ? any1 : all1; if (size(ps) > MANY) no(`Written out it takes ${size(ps)} conditions, and a screen has at most ${MANY}: write fewer.`);
  const of = (x: { k: number; no: boolean }): any => { const c = conds[x.k]; if (c.after != null) no(`Condition ${x.k + 1} comes after another one, and that is not told inside brackets.`); if (!x.no) return c; const op = TURN[c.op], often = c.times != null || c.within != null && c.within > 1 && c.op !== 'is' && c.op !== 'is_not'; if (!op || often) no(`"not" before condition ${x.k + 1}: ${often ? 'one that is counted over several days' : `op "${c.op}"`} has no other side. Write the condition the other way round and leave not out.`); return { ...c, op } };
  const lone = ps.length === 1; return { logic: asAny && !lone ? 'any' : 'all', conditions: ps.flatMap((p, j) => [...p.values()].map(x => ({ ...of(x), group: p.size > 1 && !(lone && asAny) ? `w${j + 1}` : null }))) };
}
/** a model's or a caller's form with its brackets opened */
export const unbracketed = <T extends { where?: string | null; conditions?: any[]; logic?: any; need?: any }>(x: T): T => { const w = typeof x?.where === 'string' ? x.where.trim() : ''; if (!w || /^null$/i.test(w)) return x; if (!Array.isArray(x.conditions) || !x.conditions.length) throw new Refused('where', 'where joins conditions, and none is written.'); if (x.conditions.some(c => c?.case)) throw new Refused('where', 'where is of the conditions that pick stocks. What makes a kind of its own (case) has a group letter where "or" joins two of them: write where null.'); return { ...x, where: null, need: 1, ...unfolded(w, x.conditions) } };
