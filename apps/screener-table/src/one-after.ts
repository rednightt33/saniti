/* A question about days that goes on from the days above, and things that came one after the other (ERRORS M2018). "Remark tradeflow BBRI beralih dari negatif ke positif", then "sekarang hanya remark ketika sebelumnya BBRI baru tembus EMA26": the first condition was dropped and
   every day of the second was marked, for the rules called "sekarang ..." a new question, "same" was known of lists alone, and the days of one stock knew no order.
   Which of the two a question is stays the model's to say (`same`). Two things are no matter of judgement and are held here: an order needs two events, so "sebelumnya X" with X alone in the form is of the days above; and which of two came first is said by where the words stand. */
import type { Cat, Said, SaidCond, Turn } from './chat.ts';
import { inDigits } from './said-in.ts';
import { namesIt, termsIn } from './marks.ts';

const UNIT = '(?:hari|candle|bar|minggu|pekan|bulan|tahun|jam|menit|sesi|days?|candles?|bars?|weeks?|months?|years?|hours?|sessions?)';
/** how long ago, or how long after: no order of two events ("3 candle lalu", "minggu lalu", "5 hari kemudian", "hari sebelumnya", "setelah 5 hari") */
const TIME = new RegExp(`\\b\\d+\\s*${UNIT}\\s+(?:yang\\s+|yg\\s+)?(?:lalu|kemudian|berikutnya|sebelum(?:nya)?|se(?:sudah|telah)(?:nya)?|later|after(?:wards)?|before|earlier|ago)\\b|\\b${UNIT}\\s+(?:lalu|sebelumnya|earlier|ago)\\b|\\b(?:setelah|sesudah|dalam|after|within)\\s+\\d+\\s*${UNIT}\\b|\\b(?:penutupan|close|high|low|puncak|harga)\\s+sebelumnya\\b`, 'gi');
/** a word as it is typed in haste, a letter twice ("sebelummnya") */
const hasty = (xs: string[]): string => xs.map(x => x.split('|')[0].replace(/[a-z]/g, '$&+').replace(/ /g, '\\s+') + (x.split('|')[1] ? `(?!\\s?(?:${x.split('|').slice(1).map(y => y.replace(/[a-z]/g, '$&+')).join('|')})\\b)` : '')).join('|');
/** what stands behind it came first; what stands behind it came later. After a bar: not where that follows, for then it is another word */
const FIRST = new RegExp(`\\b(?:${hasty(['sebelumnya', 'sebelum itu', 'before that', 'before it', 'beforehand', 'previously', 'setelah|itu|nya', 'sesudah|itu|nya', 'sehabis|itu|nya', 'habis|itu|nya', 'abis|itu|nya', 'pasca', 'after|that|this|it|wards'])})\\b`, 'gi');
const LATER = new RegExp(`\\b(?:${hasty(['setelah itu', 'setelahnya', 'sesudah itu', 'sesudahnya', 'habis itu', 'abis itu', 'lalu', 'kemudian', 'dulu baru', 'after that', 'after this', 'afterwards', 'then', 'sebelum|itu', 'before|that|it|this'])})\\b`, 'gi');
/** the words on both sides of the one word of order in a question; null without one, or where there are several. Of "setelah breakout, asing net buy" what came first ends with the comma */
export function orderIn(q0: string): { behind: string; front: string; first: 'behind' | 'front' } | null {
  const q = inDigits(q0).replace(/\bdulu(?:an)?\s*,\s*baru\b/gi, x => 'dulu baru'.padEnd(x.length)).replace(TIME, x => ' '.repeat(x.length)), f = [...q.matchAll(FIRST)], l = [...q.matchAll(LATER)]; if (f.length + l.length !== 1) return null;
  const m = (f[0] ?? l[0])!, at = m.index! + m[0].length, rest = q.slice(at), cut = f.length ? /,|;|\b(?:maka|terus|dan kemudian)\b/i.exec(rest) : null, sep = cut && cut.index > 2 ? cut.index : rest.length; return { behind: rest.slice(0, sep), front: `${q.slice(0, m.index)} ${rest.slice(sep)}`, first: f.length ? 'behind' : 'front' };
}
/** whether a condition of a form stands in an order with another one: its "within" says how far apart they may lie, and no other meaning is given to it */
export const linked = (xs: readonly { after?: number | string | null }[], k: number): boolean => { const n = (x: unknown) => x === null || x === undefined || x === '' ? 0 : Number(x); return n(xs[k]?.after) > 0 || xs.some(x => n(x?.after) === k + 1) };
/** the same condition written twice: a setting counts, and the usual one is the same written out or left out. "Di atas SMA 9, dan di atas SMA 12" are two */
const setOf = (c: SaidCond, cat: Cat): string => { const i = cat.indicators.find(i => i.id === c.i) as any, low = (x: unknown) => String(x ?? '').toLowerCase().replace(/\s*\*$/, '').trim(); return (Array.isArray(c.set) ? c.set : []).map(y => String(y).split('=').map(low)).filter(([k, v]) => v !== low(i?.p?.find((q: any) => low(q.k) === k)?.o[i.p.find((q: any) => low(q.k) === k).d]?.t)).map(x => x.join('=')).sort().join() };
const same = (a: SaidCond, b: SaidCond, cat: Cat): boolean => a.i === b.i && a.f === b.f && a.op === b.op && (['v', 'broker', 'second', 'pick', 'past', 'dates'] as const).every(k => String(a[k] ?? '') === String(b[k] ?? '')) && (a.tf ?? '') === (b.tf ?? '') && setOf(a, cat) === setOf(b, cat);
/** The form with the conditions of the days above beside its own, where it goes on from them, and with the order its words say */
export function followed(said: Said, q: string, now: Turn | undefined, above: readonly SaidCond[], cat: Cat, onStock: string, isStock: (t: string) => boolean): Said {
  if (said.answer !== 'days' && said.answer !== 'measure' && said.answer !== 'test' || said.like) return said; let cs = Array.isArray(said.conditions) ? said.conditions : []; if (!cs.length || cs.some(c => !c || typeof c !== 'object')) return said;
  const o = orderIn(q), by = (id: string) => cat.indicators.find(i => i.id === id), apart = (x: string) => x.replace(/([a-z])(\d)/gi, '$1 $2') /* "EMA26" */, names = (text0: string, c: SaidCond): boolean => { const i = by(c.i), text = apart(text0); return !!i && (namesIt(text, i as never) || termsIn(text, isStock).some(t => [...t.i ?? [], ...t.c ?? []].some(x => /^[A-Za-z0-9_]+/.exec(x)?.[0] === c.i))) };
  const t = String(said.stock || said.stocks?.only?.[0] || onStock).trim().toUpperCase(), its = now?.stock ?? now?.measure?.of?.[0] ?? now?.ask?.uni.only[0], bare = (x: string) => !termsIn(x, isStock).length && !cat.indicators.some(i => namesIt(apart(x), i as never)), /* one event alone, and nothing of another before the word: what it points to stands above */ lone = !!o && cs.length === 1 && cs[0].after == null && /[a-z]{3}/i.test(o.behind) && bare(o.front);
  const joins = above.length > 0 && (!t || !its || t === its) && (said.same === true || lone) && !above.every(a => cs.some(c => same(a, c, cat))), n = joins ? above.length : 0; if (joins) cs = [...above, ...cs.filter(c => !above.some(a => same(a, c, cat))).map(c => c.after == null ? c : { ...c, after: c.after + n })];
  if (o && cs.length > 1 && cs.every((c, k) => c.after == null || k < n) && (said.logic !== 'any' && said.logic !== 'some' || n > 0)) {
    // the ones behind the word and the ones before it: by their names, those above as what the word points back to, and the last one by what is left
    const side = cs.map((c, k): '' | 'behind' | 'front' => k < n ? 'front' : names(o.behind, c) ? names(o.front, c) ? '' : 'behind' : names(o.front, c) ? 'front' : ''); if (side.filter(x => !x).length === 1) { const k = side.indexOf(''), has = (s: 'behind' | 'front') => side.includes(s); side[k] = has('behind') && !has('front') ? 'front' : has('front') && !has('behind') ? 'behind' : '' }
    // what came first ends with the last of it; several that held on one day are tied to that day ("within" 0), and what comes later waits for all of them
    const first = side.flatMap((s, k) => s === o.first ? [k] : []), ends = first.filter(k => !first.some(j => cs[j].after === k + 1)), plain = ends.filter(k => cs[k].after == null), last = ends.find(k => cs[k].after != null) ?? ends.at(-1);
    if (side.every(Boolean) && last !== undefined && first.length < cs.length && plain.length >= ends.length - 1) { const tie = [...plain.filter(k => k !== last)]; cs = cs.map((c, k) => { const t = tie.indexOf(k); return t >= 0 ? { ...c, after: (tie[t + 1] ?? last) + 1, within: 0 } : !first.includes(k) && c.after == null ? { ...c, after: (tie[0] ?? last) + 1 } : c }) }
  }
  return cs === said.conditions ? said : { ...said, conditions: cs, ...(joins ? { logic: 'all' as const, need: 1 } : {}) };
}
