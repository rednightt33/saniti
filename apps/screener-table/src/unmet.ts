/* A question about named stocks that the model wrote as a filter and none of them passes: "net buy asing BBRI seminggu terakhir dibanding minggu sebelumnya" came as a list of BBRI alone with two conditions, and "0 stocks" without either week's figure
   (ERRORS M1960, EXEC UD1156, the user 2027-01-01: "Perbaiki dan pasang"). The figures its conditions are about are told instead, in the table there is for figures of named stocks (figures.ts), and which conditions hold. No model is asked. A list
   that holds one of them, and one over the market, stay as they are. */
import { OWN_AS, type TableAsk } from './chat.ts';
import { DAY } from './keys.ts';
import { MAX_FIGURES, isOwn, type Ask, type Col, type Cond, type Screener } from './screen.ts';

/** as many stocks as a person names in one question */
const NAMED = 10;
/** the figure a condition is about, by itself: of a crossing or a signal the number of its indicator; null where it has none */
function bare(S: Screener, c: Cond): Cond | null {
  const fs = (S.ind(c.i) as any).f as { k: string; kind: string }[], f = fs.find(f => f.k === c.f), own = f?.kind === 'number' ? f : fs.find(f => f.kind === 'number'); if (!own) return null;
  return { id: c.id, i: c.i, f: own.k, op: 'gt', v: 0, v2: null, n: 1, p: c.p, sh: c.sh, br: c.br, two: c.two, pick: own === f ? c.pick : '', tf: c.tf, ...(c.dates ? { dates: c.dates } : {}), ...(c.x ? { x: c.x } : {}) };
}
/** a column asked for beside the list: a figure as it is, one of the list's own ("change", "value a day") as the indicator it is of; null for a word, as a sector */
function beside(S: Screener, c: Col): Cond | null {
  if ((c as { off?: 1 }).off) return null; if (!isOwn(c)) return bare(S, c); const [i, set] = OWN_AS[c.own] ?? []; if (!i || !S.has(i)) return null; const I = S.ind(i) as any, want = Object.fromEntries((set ?? []).map(t => t.split('='))), f = I.f.find((f: any) => f.kind === 'number');
  return f ? { id: c.id, i, f: f.k, op: 'gt', v: 0, v2: null, n: 1, p: Object.fromEntries(I.p.map((q: any) => [q.k, want[q.k] === undefined ? q.d : Math.max(0, q.o.findIndex((o: any) => o.t === want[q.k] || o.t.split(' ')[0] === want[q.k]))])), sh: 0, br: '', two: 0, pick: f.pick?.[0]?.v ?? '', tf: DAY } : null;
}
export interface Unmet { ask: Ask; table: TableAsk; /** the places of the conditions that hold, and of those that do not: of one stock */ met: number[]; not: number[] }
/** What is told in place of the empty list; null where the list is the answer: it holds a stock, its stocks are not the question's own, or a condition has no number to tell. Worked out within `ready` (history.ts) */
export function unmetOf(S: Screener, a: Ask, q: string): Unmet | null {
  const only = a.uni.only, cs = a.conds; if (!only.length || only.length > NAMED || !cs.length || a.topics || a.like || a.as_of || a.rank || cs.some(c => c.after !== undefined)) return null;
  if (only.length > 1 && !only.every(t => new RegExp(`(?<![\\p{L}\\d])${t}(?![\\p{L}\\d])`, 'iu').test(q)) || S.matching(a).hit.includes(1)) return null;
  const holds = (c: Cond, t: string): boolean => !!S.matching(S.ask({ conds: [c], uni: { only: [t] } })).hit[S.at(t)], met = cs.flatMap((c, k) => only.every(t => holds(c, t)) ? [k] : []), not = cs.flatMap((_, k) => met.includes(k) ? [] : [k]); if (!not.length) return null /* something else left them out: no trade for weeks, a size */;
  const figs: Cond[] = [], had = new Set<string>(); for (const x of [...cs.flatMap(c => [bare(S, c), ...(c.with ? [bare(S, c.with.c)] : [])]), ...(a.cols ?? []).map(c => beside(S, c))]) { if (!x) continue; const { id: _, ...own } = x, key = JSON.stringify(own); if (!had.has(key)) { had.add(key); figs.push(x) } } if (!figs.some(f => cs.some(c => c.i === f.i || c.with?.c.i === f.i))) return null;
  const rows = [...new Set([...only, ...cs.flatMap(c => c.ref && !c.ref.d ? [c.ref.t] : [])])] /* the stock it is held against stands beside it */;
  return { ask: S.ask({ conds: [], uni: { only: rows } }), table: { shape: 'figures', figures: figs.slice(0, MAX_FIGURES).map((f, k) => ({ ...f, id: `f${k + 1}` })) }, met, not };
}
/** which of them hold, in the words of the conditions */
export function unmetT(x: Pick<Unmet, 'met' | 'not'>, only: readonly string[], words: readonly string[], id: boolean): string {
  const said = (ks: readonly number[]) => { const ws = ks.map(k => `"${words[k]}"`); return ws.length < 2 ? ws.join('') : `${ws.slice(0, -1).join(', ')} ${id ? 'dan' : 'and'} ${ws.at(-1)}` };
  if (only.length > 1) return id ? `Tidak satu pun dari ${only.length} saham ini memenuhi ${words.length > 1 ? 'semua syaratnya' : said([0])}.` : `None of these ${only.length} stocks meets ${words.length > 1 ? 'all of the conditions' : said([0])}.`;
  return `${only[0]} ${id ? `tidak memenuhi ${said(x.not)}` : `does not meet ${said(x.not)}`}${x.met.length ? id ? `; yang dipenuhi ${said(x.met)}` : `; it meets ${said(x.met)}` : ''}.`;
}
