/* The numbers a question writes behind an indicator's name, "MACD 5 35 5", "ATR 21", "RSI 10", and what became of them (ERRORS M1750). The form has a place for a length that is a choice of the catalog alone, so those of a MACD went without a word, and the
   chart's stood in their place under "Mengikuti chart Anda". Beside a chart they are read as they were asked; where a list has them not, the program says which were taken, whatever the model wrote of it. */
import type { Ind } from './keys.ts';
import { nameOf, paramsOf } from './marks.ts';
import { inDigits } from './said-in.ts';
import type { Ask, Cond } from './screen.ts';
import { defaultsOf, REG } from './states.ts';

type Entry = Ind & { h: string; n: string; s?: string; y?: string[]; g: string };
const esc = (t: string) => t.replace(/[\\^$.*+?()[\]{}|/]/g, '\\$&'), NOT = String.raw`(?![\d.,]*\d|\s*(?:%|persen\b|hari|hr\b|jam|menit|minggu|pekan|bulan|tahun|candles?|bars?|x\b|kali|saham|days?|hours?|weeks?|months?|miliar|juta|triliun|sd\b))`, NUM = String.raw`\d+(?:[.,]\d+)?`;
/** the settings that are written behind its name, in the order they stand in the Terminal */
const keysOf = (i: Entry): string[] => (REG.get(i.id)?.params ?? []).map(p => p.k ?? p.key!).filter(k => typeof defaultsOf(i.id)[k] === 'number' && /length|multiplier$|^factor$|std_dev|^smooth|smoothing|^lookback$/.test(k) && !/^(?:ma_length|bb_mult|slow_window|weight_)/.test(k));
const namesOf = (i: Entry): string[] => { const r = REG.get(i.id) as { short?: string; name?: string } | undefined; return [...new Set([r?.short, r?.name, i.s, i.n.replace(/ \(.*$/, ''), ...(i.y ?? [])].flatMap(x => x && x.length > 1 ? [x.toLowerCase()] : []))].sort((a, b) => b.length - a.length) };
/** "5,35,5" are three numbers, and the comma of "20 2,5" is that of a decimal */
const rowOf = (t: string): number[] => (/^[\d.]+(?:,[\d.]+){2,}$/.test(t) ? t.split(',') : t.replace(/,\s+/g, ' ').split(/[\s/]+/)).map(x => Number(x.replace(',', '.'))).filter(x => x > 0);
/** every row of numbers behind the name of an indicator */
export function behind(i: Entry, q: string): number[][] { const ns = namesOf(i); if (!ns.length) return []; const re = new RegExp(`(?<![\\p{L}\\p{N}])(?:${ns.map(esc).join('|')})(?:nya)?\\s*\\(?\\s*(${NUM}(?:\\s*[,/ ]\\s*${NUM}){0,3})${NOT}`, 'giu'); return [...inDigits(q).matchAll(re)].map(m => rowOf(m[1])) }
/** The settings of its own the question gives an indicator, where no choice of the catalog holds them all; null where it gives none, or one that is a choice's (marks.ts namedKeys reads that) */
export function ownNumbers(i: Entry, q: string): Record<string, number> | null {
  const keys = keysOf(i), xs = behind(i, q)[0]; if (!xs || !keys.length || xs.length > keys.length) return null; if (xs.length === 1 && i.p.some(y => y.o.some(o => keys[0] in (o as { s: object }).s))) return null; return Object.fromEntries(xs.map((v, k) => [keys[k], v]));
}
/** What the person is told where a list was worked out with other numbers than the question names, and the note does not say it */
export function replaced(q: string, a: Ask, note: string, ind: (id: string) => Entry | undefined, id: boolean): string {
  const out: string[] = [], told = (n: number) => new RegExp(`(?<![\\d.,])${String(n).replace('.', '[.,]')}(?![\\d]|[.,]\\d)`).test(note), conds = [...a.conds, ...(a.rank ? [a.rank.c as Cond] : []), ...(a.like?.of ?? []) as unknown as Cond[]], all = new Set<number>(), N = inDigits(q);
  for (const c of conds) {
    const i = ind(c.i); if (!i || c.i.startsWith('cp_')) continue; const P = paramsOf(i, c), keys = keysOf(i), two = (i.f.find(f => f.k === c.f) as { two?: 1 } | undefined)?.two ? Object.values((i.p[0].o[c.two] as { s: Record<string, unknown> })?.s ?? {})[0] : undefined, w = P.window ?? P.length; if (typeof w === 'number' && /^(?:FL|fnet|I17|I18|chg)/.test(c.i)) all.add(w); if (c.w) all.add(c.w); if (c.n > 1) all.add(c.n);
    const rows = behind(i, q), miss = two !== undefined ? [...new Set(rows.flat())].filter(n => n !== P.length && n !== two) : (rows.find(xs => xs.length <= keys.length && !xs.every((v, k) => P[keys[k]] === v)) ?? []); if (!miss.length || rows.some(xs => two === undefined && xs.length <= keys.length && xs.every((v, k) => P[keys[k]] === v)) || miss.every(told)) continue;
    const nm = i.s ?? i.h ?? i.n, used = two !== undefined ? `${nm} ${P.length} ${id ? 'dan' : 'and'} ${two}` : `${nameOf(i, P).replace(/ \(.*$/, '').replace(/ [\d.]+D?$/, '')} ${keys.slice(0, miss.length).map(k => P[k]).join('/')}`, t = id ? `${nm} ${miss.join(two !== undefined ? ' dan ' : '/')} tidak ada untuk daftar ini, jadi dipakai ${used}.` : `${nm} ${miss.join(two !== undefined ? ' and ' : '/')} is not there for this list, so ${used} is used.`; if (!out.includes(t)) out.push(t);
  }
  const days = [...new Set([...N.matchAll(/(?<![\d.,])(\d{1,3})\s*(?:hari|hr|days?)\b(?!\s*(?:yang )?(?:lalu|kemudian|ke depan|lagi|berturut|beruntun|later|ago|in a row))/gi)].map(m => Number(m[1])))];
  if (all.size && !conds.some(c => c.dates) && days.length === 1 && !all.has(days[0]) && !told(days[0]) && !conds.some(c => c.v === days[0] || c.v2 === days[0] || c.v === days[0] - 1 || Math.abs(c.v ?? 0) === days[0] - 1)) { const xs = [...all].join(', '); out.push(id ? `${days[0]} hari tidak ada untuk daftar ini, jadi dipakai ${xs} hari.` : `${days[0]} days is not there for this list, so ${xs} days is used.`) }
  return out.join(' ');
}
const NOT_OFFERED = /\b(?:terdekat|nearest|closest|tidak (?:ada|tersedia)|(?:nggak|gak|ga) ada|not (?:offered|available|there)|isn't (?:offered|available))\b/i;
/** words such a sentence is made of beside names and numbers: with another one in it, it tells of another thing, and stays */
const SAYS = new Set('tidak nggak gak ga ada tersedia belum di dalam pada pilihan daftar sini untuk jadi maka sehingga dan yang dipakai digunakan pakai memakai menggunakan diambil terdekat paling dekat nilai setelan angka panjang periode hari candle candles bar adalah yaitu ditulis apa adanya persis sama tepat langsung indikator ini itu dengan not offered available there isn t is are the a an so in of for with as it was used use using taken nearest closest choice choices option options list setting value length period day days exact exactly same written'.split(' '));
/** The model's note without what it says of a setting that is taken as it was asked: "EMA 26 tidak ada di pilihan, dipakai yang terdekat: 26", where 26 is one of the choices (ERRORS M2018). Every number of such a sentence is then a setting it wrote, and one there is: a choice of the catalog, or over a chart
    any number; and every name in it is that of the indicator it wrote. "RSI 10 tidak ada, dipakai 9" names a number that it did not write, "WMA 20 tidak ada, jadi dipakai EMA 20" a thing that it did not (ERRORS M2020): both stay. The program's own sentences are not read by this */
export function takenAsAsked<T extends { note?: unknown; conditions?: unknown; rank?: unknown; columns?: unknown }>(said: T, ind: (id: string) => { p: { k: string; l?: string; o: { t: string }[] }[]; n?: string; h?: string; s?: string; y?: readonly string[] } | undefined, chart = false): T {
  const note = said.note; if (typeof note !== 'string' || !NOT_OFFERED.test(note)) return said; const numbers = (t: string) => (t.match(/\d+(?:[.,]\d+)?/g) ?? []).map(x => Number(x.replace(',', '.'))), list = (x: unknown) => Array.isArray(x) ? x : x ? [x] : [], words = (t: string) => t.toLowerCase().match(/\p{L}+/gu) ?? [], its = new Set<string>();
  const used = new Set([...list(said.conditions), ...list(said.rank), ...list(said.columns)].flatMap((c: any) => { const i = ind(String(c.i)); return !i ? [] : list(c?.set).flatMap(y => { const [, key = '', word = ''] = /^\s*([^=]+?)\s*=\s*(.*?)\s*\*?\s*$/.exec(String(y)) ?? [], q = i.p.find(q => q.k === key); if (!q || !chart && !q.o.some(o => o.t.toLowerCase() === word.toLowerCase())) return []; for (const t of [i.n, i.h, i.s, ...i.y ?? [], q.k, q.l, word]) for (const w of words(t ?? '')) its.add(w); return numbers(word) }) }));
  const kept = note.split(/(?<=[.!?;])\s+/).filter(s => { const ns = numbers(s); return !(NOT_OFFERED.test(s) && ns.length && ns.every(n => used.has(n)) && words(s).every(w => SAYS.has(w) || its.has(w))) }).join(' '); return kept === note ? said : { ...said, note: kept };
}
