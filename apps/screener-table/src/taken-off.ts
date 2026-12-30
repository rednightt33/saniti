/* What a person takes off in words goes by the name it has on the page: "remove filter big brokers" took off the net buying of institutions and left the chip "Topic: Big brokers: accumulation", for the model was told of that chip by a word of the form
   it never shows ("topic brokers accumulation"; ERRORS M1813). So the model is told the screen above in the chips' own words, and the answer is held against them: what was named is gone, and what was not named stays. The names are derived from the
   request as the page writes them (words.ts): a new indicator, topic, list or index needs nothing here. */
import { TOPICS } from './topics.ts';
import { tellWords } from './words.ts';
import { Refused, type Ask, type Screener } from './screen.ts';

/** a chip of a screen as the page writes it; `form`, where the model's form holds it; `more`, what else it is called by */
export interface Chip { text: string; form: string; more?: string }
export function chipsOn(a: Ask, cat: { indicators: any[]; radar: { id: string; n: string }[] }, S: Screener): Chip[] {
  const w = tellWords(a, new Map(cat.indicators.map(i => [i.id, i])), (S.table.file.meta.lists ?? []) as { code: string; name: string }[], cat.radar);
  return [...w.conds.map(c => ({ text: c.text, form: 'conditions' })), ...(w.rank ? [{ text: w.rank.text, form: 'rank' }] : []), ...(w.topics ?? []).map(t => ({ text: t.text, form: `topics ${t.v}`, more: TOPICS[t.v].id })), ...w.stocks.filter(p => !p.fix).map(p => ({ text: p.text, form: 'stocks' }))];
}
/* a word of taking off stands first, politeness aside: "asing buang BBRI" sells, and "tanpa bank" within a question is a condition of it. A column has a way of its own (`columns`, off) */
const POLITE = String.raw`(?:(?:ok|oke|okay|tolong|coba|please|pls|bisa|can you|now|sekarang|terus|trus|lalu)[ ,]+)*`, OFF = new RegExp(String.raw`^\s*${POLITE}(?:remove|delete|drop|take (?:off|out)|hapus(?:kan)?|buang|hilangkan|hilangin|copot|cabut|lepas(?:kan)?)\s+(?!.*\b(?:kolom|columns?)\b)(.+)$`, 'i');
const FILLER = new Set('the a filter filters syarat syaratnya kondisi condition conditions topik topic yang yg itu ini that dong ya aja saja please from dari screen indikator indicator deh nya all semua'.split(' '));
const wordsOf = (x: string): string[] => (x.toLowerCase().match(/[\p{L}\d]+/gu) ?? []).map(w => w.length > 3 ? w.replace(/s$/, '') : w);
/** the chips a question takes off, by the words of each thing it names; `whole` where it names nothing else. null where it takes nothing off that stands there by name */
export function takesOff(q: string, chips: readonly Chip[]): { named: Chip[][]; whole: boolean } | null {
  const rest = OFF.exec(q)?.[1]; if (!rest) return null; const parts = rest.split(/\s*(?:,|&|\+|\b(?:dan|and|sama)\b)\s*/i).map(p => wordsOf(p).filter(w => !FILLER.has(w))).filter(p => p.length);
  const has = (ws: string[], x: string) => { const of = new Set(wordsOf(x)); return ws.every(w => of.has(w)) }, named = parts.map(ws => { const own = chips.filter(c => has(ws, c.text)); return own.length ? own : chips.filter(c => c.more && has(ws, c.more)) });
  return named.some(x => x.length) ? { named: named.filter(x => x.length), whole: named.every(x => x.length) } : null;
}
/** The answer to such a question held against the chips above: asked for once more, a second answer stands */
export function stillOn(q: string, was: readonly Chip[], now: readonly Chip[]): Refused | null {
  const off = takesOff(q, was); if (!off) return null; const here = takesOff(q, now)?.named ?? [], left = off.named.filter(xs => here.some(ys => ys.filter(y => xs.some(x => x.form === y.form)).length >= xs.length)), all = new Set(off.named.flat()), stays = was.filter(c => !all.has(c)), gone = off.whole ? stays.filter(c => !now.some(n => n.text === c.text)) : [];
  if (!left.length && !gone.length) return null; const say = (xs: readonly Chip[]) => xs.map(c => `"${c.text}" (${c.form})`).join(', ');
  return new Refused(left[0]?.[0].form.split(' ')[0] ?? 'conditions', `The question takes off ${off.named.map(xs => say(xs)).join(' and ')}, called by the name it has on the page${left.length ? '; the answer still has it' : ''}${gone.length ? `; the answer has lost ${say(gone)}, which the question does not name` : ''}. Right: the screen above without what is named${stays.length ? `, and with ${say(stays)} as it was` : ''}. Wrong: something else taken off in its place. Where the question means something else, write the same answer again.`);
}
/** the same of two screens: the one above and the one written now */
export function stillThere(q: string, was: Ask, now: Ask, cat: { indicators: any[]; radar: { id: string; n: string }[] }, S: Screener): Refused | null { return OFF.test(q) ? stillOn(q, chipsOn(was, cat, S), chipsOn(now, cat, S)) : null }

/* the language of a sentence by its small words; null where they do not say it clearly */
const ID = new Set('yang dan di dari tidak dibaca sebagai dengan untuk hari ini itu hanya tersedia ada belum sudah bisa karena atau dihitung sampai saham jadi tetap dipakai bukan pada'.split(' ')), EN = new Set('the and of is was are were read as with for only from not stays removed days stocks this that by to on kept no in has'.split(' '));
export function tongueOf(x: string): 'id' | 'en' | null { const ws = x.toLowerCase().match(/[a-z]+/g) ?? [], a = ws.filter(w => ID.has(w)).length, b = ws.filter(w => EN.has(w)).length; return a >= 2 && a >= 3 * b ? 'id' : b >= 2 && b >= 3 * a ? 'en' : null }
