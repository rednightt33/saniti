/* A column of what has no number (EXEC UD1173; the user 2027-01-01: "Tabel cadangan untuk mengakomodir 80 yang tidak punya angka tersebut ... Buat sesederhana mungkin dan versatile enough"). 80 of the catalog's indicators are an event, a state, a chart pattern or
   one line against another, and a column took numbers alone: "ada pattern apa saja" of two stocks became a filter, and one of them was gone (ERRORS M2036). One rule by the kind of the filter, so that an indicator that is new is read by itself:
   a chart pattern by its name and stage, an event by when it last happened, a state by which one it is, a line by the side it stands on. It is the screen's own reading (`Screener.column`) in words: nothing is worked out here. Beside the words stands a
   number, by which the rows are put in order, and whether the stock has it, by which several stocks are counted. */
import { DAY, WITHIN, type Filter } from './keys.ts';
import { ACTIVE, isPattern, nameOfPattern, stageOf, type Pattern } from './patterns.ts';
import { isNames } from './payers.ts';
import type { Column, Cond, Screener } from './screen.ts';

/** what one stock has: the words (null: nothing to tell), what the rows go by, and whether it counts as having it; null where every stock has one or the other, and a count says nothing */
export interface Told { w: string | null; v: number | null; has: boolean | null; /** the chart patterns themselves, for their picture */ pat?: Pattern[] }
type F = Pick<Filter, 'kind' | 'st' | 'pick'>;
export const isWord = (f: Pick<Filter, 'kind'>): boolean => f.kind !== 'number';
/** An event is looked for over all the candles that are kept, a state, a pattern and a line are of now. Which of its choices it is, the cell says: one of them stands for all */
export const asWord = (i: string, f: F) => ({ op: f.kind === 'line' ? 'ab' : 'in', v: null, v2: null, n: f.kind === 'line' || f.st ? 1 : WITHIN, pick: isPattern(i) ? ACTIVE : f.pick?.[0]?.v ?? '' });
export const wordy = (S: Screener, c: Pick<Cond, 'i' | 'f'>): boolean => isWord(S.ind(c.i).f.find(x => x.k === c.f)!);
/** whether it is an event, looked for over some candles back */
export const isEvent = (i: string, f: F): boolean => f.kind === 'signal' && !f.st && !isPattern(i);

const STEP: Record<string, string> = { [DAY]: 'd', weekly: 'w', monthly: 'mo' }, cap = (t: string) => t ? t[0].toUpperCase() + t.slice(1) : t, NONE: Told = { w: null, v: null, has: false }, ORDER = ['reached', 'confirmed', 'forming', 'awaiting'];
export const agoT = (n: number, tf: string): string => !n ? tf === DAY ? 'Today' : 'Now' : STEP[tf] ? `${n}${STEP[tf]} ago` : `${n} ${n === 1 ? 'candle' : 'candles'} ago`;
const more = (n: number) => n > 1 ? ` +${n - 1}` : '';

export function wordsAt(S: Screener, c: Cond): (k: number) => Told {
  const i = S.ind(c.i), f = i.f.find(x => x.k === c.f)!, base = { ...c, ...asWord(c.i, f) } as Cond, of = (x: Partial<Cond> = {}): Column => S.column({ ...base, ...x });
  if (isNames(f)) { const who = S.paidBy(base); return k => { const xs = who(k); return xs.length ? { w: xs.join(', '), v: xs.length, has: true } : NONE } }
  // the pattern nearest its breakout first, as Pattern Scan has them; one type names itself in the head
  if (isPattern(c.i)) { const q = of(), any = /^cp_any_/.test(c.i); return k => { const ps = q.pat?.get(S.stock(k).ticker); return ps?.length ? { w: `${any ? `${nameOfPattern(ps[0].k)} · ` : ''}${stageOf(ps[0].st)}${more(ps.length)}`, v: 1 + ORDER.indexOf(ps[0].st), has: true, pat: ps } : NONE } }
  if (f.kind === 'line') { const up = of(), down = of({ op: 'be' }); /* how far apart two lines are is in a unit of each stock's own (an OBV of millions of shares): the side alone */ return k => up.ok[k] ? { w: 'Above', v: 1, has: true } : down.ok[k] ? { w: 'Below', v: -1, has: false } : NONE }
  const qs = f.pick ? f.pick.map(p => [cap(p.t), of({ pick: p.v })] as const) : [['', of()] as const];
  if (f.st) return f.pick ? k => { const j = qs.findIndex(([, q]) => q.ok[k]); return j < 0 ? NONE : { w: qs[j][0], v: j, has: null } } : k => qs[0][1].ok[k] ? { w: 'Yes', v: 1, has: true } : Number.isNaN(qs[0][1].v[k]) ? NONE : { w: 'No', v: 0, has: false };
  return k => { let at = -1, t = ''; for (const [n, q] of qs) { const d = q.ok[k] ? q.ago[k] : -1; if (d >= 0 && (at < 0 || d < at)) { at = d; const names = q.called?.[k]; t = names ? names[0] + more(names.length) : n } } return at < 0 ? NONE : { w: [t, agoT(at, c.tf)].filter(Boolean).join(', '), v: -at, has: true } };
}
/** the words of a cell inside a sentence */
export const spokenWord = (w: string | null, id: boolean): string => w === null ? id ? 'tidak ada' : 'none' : !id ? w.replace(/(\d+)d ago$/, (_, n) => `${n} ${n === '1' ? 'day' : 'days'} ago`).replace(/^(Above|Below|Yes|No|Today|Now)$/, x => x.toLowerCase())
  : w.replace(/(\d+)(d|w|mo) ago$/, (_, n, u) => `${n} ${{ d: 'hari', w: 'minggu', mo: 'bulan' }[u as 'd']} lalu`).replace(/(\d+) candles? ago$/, '$1 candle lalu').replace(/(^|, )(Today|Now)$/, (_, a, x) => `${a}${x === 'Today' ? 'hari ini' : 'sekarang'}`).replace(/^(Above|Below|Yes|No)$/, x => ({ Above: 'di atas', Below: 'di bawah', Yes: 'ya', No: 'tidak' })[x]!);
