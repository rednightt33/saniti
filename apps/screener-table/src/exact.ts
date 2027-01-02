/* A setting as it was asked for, where the table has only some ("RSI 10" where it holds 7, 9, 14, 21 and 28): read exactly over one chart, whose candles the page has (EXEC UD1034 stage 2); a list of stocks still takes the nearest, for the table is
   worked out before anybody asks. `Cond.x` holds the number under the setting's name; `Cond.p` stays the nearest choice, so all that reads a choice (a unit, a word) goes on as before.

   Which numbers of a series a setting stands for is read off the catalog itself: the series of two of its choices are laid side by side, and the setting is what differs. No indicator is named here. */
import type { SeriesDef } from './calc.ts';
import type { Ind } from './keys.ts';
import { BY_ID, resolveParams } from '../../edge-bff/backtest/src/core/registry.ts';

import { wordAs, type Setting as Own } from './payers.ts';

export type Exact = Record<string, number>;
/** What any figure of prices may be held against, where the catalog has no comparison of its own for it: the Terminal's usual band, so many standard deviations from its average of the 120 days before (EXEC UD1052) */
export const USUAL_PAST: { sd: [number, number] } = { sd: [1, 120] };
type Choice = { t: string; s: Record<string, unknown> }; type Setting = Ind['p'][number] & { o: Choice[] };
/** the one number a choice stands for; null where it is a word, or several numbers */
export const numberOf = (o: Choice): number | null => { const xs = Object.values(o.s); return xs.length === 1 && typeof xs[0] === 'number' ? xs[0] : null };
const numbers = (q: Setting): number[] | null => { const xs = q.o.map(numberOf); return xs.length > 1 && xs.every((x): x is number => x !== null) ? xs : null }, DAYS: [RegExp, number][] = [[/^(?:days?|hari|candles?|bars?)$/i, 1], [/^(?:weeks?|minggu|pekan)$/i, 5], [/^(?:months?|bulan)$/i, 21], [/^(?:years?|tahun)$/i, 252]];
/** the number a setting is asked for by ("10", "7 days", "2 months"), where it is none of its choices: null where it is one, or no number of this setting */
export function askedFor(q0: Ind['p'][number], word: string): number | null {
  const q = q0 as Setting, xs = numbers(q), m = /^(?:top\s+|last\s+)?(\d+(?:[.,]\d+)?)\s*([a-z]*)$/i.exec(String(word).trim()); if (!xs || !m) return null; const unit = m[2] ? DAYS.find(([x]) => x.test(m[2]))?.[1] : 1; if (unit === undefined) return null;
  const v = Number(m[1].replace(',', '.')) * unit; return v > 0 && Number.isFinite(v) && !xs.includes(v) ? v : null;
}
/** a condition with the settings of a chart: its numbers as numbers asked for, for the words that tell them */
export function withNumbers<C extends { p?: Record<string, number>; x?: Exact; as?: Record<string, unknown> }>(i: { p: Ind['p'] }, c: C): C {
  if (!c.as || !c.p) return c; const x = Object.fromEntries((i.p as Setting[]).flatMap(q => { const o = q.o[c.p![q.k]], ks = o ? Object.keys(o.s) : [], v = c.as![ks[0]]; return ks.length === 1 && typeof v === 'number' && numbers(q) && numberOf(o) !== v ? [[q.k, v]] : [] })); return Object.keys(x).length ? { ...c, x: { ...c.x, ...x } } : c;
}
/** its choice nearest to a number, by how many times one is the other */
/** a number of a chart in the words of the catalog: the choice it is, or the nearest one with the number beside it. Null where the setting is no number */
export function settingOf(q: Ind['p'][number], v: unknown): { p: number; x?: number } | null { const xs = numbers(q as Setting); if (!xs || typeof v !== 'number' || !(v > 0)) return null; const k = xs.indexOf(v); return k >= 0 ? { p: k } : { p: nearestOf(q, v), x: v } }
export const nearestOf = (q: Ind['p'][number], v: number): number => numbers(q as Setting)!.reduce((b, x, k, xs) => Math.abs(Math.log(x / v)) < Math.abs(Math.log(xs[b] / v)) ? k : b, 0);
/** the number in the words of its choices: "10", "7 days", "Top 4" */
export function wordOf(q0: Ind['p'][number], v: number): string { const q = q0 as Setting, n = v % 1 ? String(v) : v.toFixed(0), its = q.o.find(o => numberOf(o) === v); if (its) return its.t; if (q.o.some(o => /^\D+ \(/.test(o.t))) return n /* "Normal (2)": the word is of that number alone */; const like = q.o.find(o => new RegExp(`(?<![\\d.])${numberOf(o)}(?![\\d.])`).test(o.t)); return like ? like.t.replace(new RegExp(`(?<![\\d.])${numberOf(like)}(?![\\d.])`), n).replace(/^1 (day|candle)s$/, '1 $1').replace(/^([2-9]|\d\d+) (day|candle)$/, '$1 $2s') : `${n} days` }
/** an indicator whose choices are told as asked, for the words of a condition */
export function asAsked<T extends { p: any[] }>(i: T, c: { p: Record<string, number>; x?: Exact }): T { return !c.x ? i : { ...i, p: i.p.map(q => c.x![q.k] === undefined ? q : { ...q, o: q.o.map((o: Choice, k: number) => k === c.p[q.k] ? (q as Own).any ? { ...o, t: wordAs(q as Own, k, c.x![q.k]), s: { ...o.s, [(q as Own).any![0]]: c.x![q.k] } } : { t: wordOf(q, c.x![q.k]), s: { [Object.keys(o.s)[0]]: c.x![q.k] } } : o) }) } }

/** where two series differ, by the way to it, with what stands there in each; null where they differ in more than numbers */
function apart(a: any, b: any, at: string[] = []): { at: string[]; a: unknown; b: unknown }[] | null {
  if (a === b) return []; const obj = (x: any) => x === undefined || !!x && typeof x === 'object'; if (!obj(a) || !obj(b)) return [{ at, a, b }];
  const out: { at: string[]; a: unknown; b: unknown }[] = []; for (const k of new Set([...Object.keys(a ?? {}), ...Object.keys(b ?? {})])) { if (!at.length && k === 'key') continue; const xs = apart(a?.[k], b?.[k], [...at, k]); if (!xs) return null; out.push(...xs) } return out;
}
/** The series of a condition with its settings as asked: `of` gives the series of a choice of settings. Null where a setting is not one number of the series, or none the formula takes */
export function exactly(i: Ind, p: Record<string, number>, x: Exact, of: (p: Record<string, number>) => SeriesDef | undefined): SeriesDef | null {
  const own = of(p); if (!own) return null; const out = structuredClone(own) as any;
  for (const [k, v] of Object.entries(x)) {
    const q = i.p.find(y => y.k === k) as Setting | undefined, xs = q && numbers(q); if (!q || !xs) return null; const other = q.o.findIndex((_, n) => n !== p[k] && !!of({ ...p, [k]: n })), diff = other < 0 ? null : apart(own, of({ ...p, [k]: other })); if (!diff?.length || diff.some(d => d.a !== xs[p[k]] && d.a !== undefined || d.b !== xs[other] && d.b !== undefined)) return null;
    for (const d of diff) { let y = out; for (const s of d.at.slice(0, -1)) y = y[s] ??= {}; y[d.at.at(-1)!] = v }
  }
  return takes(out) ? out : null;
}
/** whether the formulas take its numbers: an indicator's own limits, and a length of whole candles for the others */
function takes(x: any): boolean {
  if (!x || typeof x !== 'object') return true; if (x.kind === 'indicator') try { resolveParams(BY_ID[x.indicator], x.params ?? {}) } catch { return false }
  const most = x.kind === 'indicator' ? 500 : 252; for (const [k, v] of Object.entries({ ...x.params, ...x.args })) if (typeof v === 'number' && /length|window|lookback|period|sessions|baseline|^top$/i.test(k) && !(Number.isInteger(v) && v >= 1 && v <= most)) return false; return Object.values(x).every(takes);
}
