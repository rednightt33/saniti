/* The traders' words of a question that is asked over no chart (EXEC UD1057, the user 2026-12-30: "jadi kalo huruf rada ambigu ai has ideas juga tahu whar indicstor use to screen"): the words of terms.json that the rules and the topics
   of the model's own text say nothing of, each with a filter of the table that answers it, told right before the question. What the rules say of a word goes before this list, and an indicator the question names goes before both. */
import { itemOf, namesIt, plainState, plainWords, stateFor, wordsIn, type Term } from './marks.ts';
import { withoutContext } from './context.ts';
import { isBare } from './no-figure.ts';
import { TOPICS } from './topics.ts';
import { Refused, type Ask, type Screener } from './screen.ts';
import type { SaidCond } from './chat.ts';

/** a word as it stands in the question, and what of the table tells it, the nearest first. One there is no figure of is no word of these (no-figure.ts) */
export interface Word { said: string; t: Term; xs: { i: string; n: string; c: Partial<SaidCond> }[]; /** the question itself says whose buying it is: nothing is left to tell of how the word was read */ whose?: 1 }
type Cat = { indicators: any[] };

/* what the model's text says already: a word that stands in it, or whose every part stands in one line of what the words usually mean ("volume ... meledak"). Read from the text itself, so a rule added there takes its word from here */
const FROM = '# What the words usually mean', DICTIONARY = '# Dictionary'; let read: { of: string; has: (w: string) => boolean } | null = null;
function inRules(whole: string): (w: string) => boolean {
  if (read?.of === whole) return read.has; const prompt = withoutContext(whole), end = prompt.indexOf(DICTIONARY), a = prompt.indexOf(FROM), b = prompt.indexOf('\n#', a + 1), rules = plainWords(end < 0 ? prompt : prompt.slice(0, end)), topics = plainWords(Object.values(TOPICS).map(t => `${t.words}, ${t.levels.map(l => `${l[0]}, ${l[1]}`).join(', ')}`).join(', '));
  const lines = a < 0 ? [] : prompt.slice(a, b < 0 ? undefined : b).split('\n').slice(1).map(plainWords); read = { of: whole, has: w => rules.includes(` ${w} `) || topics.includes(` ${w} `) || lines.some(l => w.includes(' ') && w.split(' ').every(x => l.includes(` ${x} `))) }; return read.has;
}
/** whether the table takes a filter; one whose side the question says is tried with any */
type Takes = (c: Partial<SaidCond>) => boolean;
const whole = (c: Partial<SaidCond>, kind: string, takes: Takes) => takes(c.op ? c : { ...c, op: 'above', v: kind === 'number' ? 0 : null });
/** the filter of the table for one of a word's indicators; null where the table has none for it */
function filterOf(t: Term, x: ReturnType<typeof itemOf>, S: Screener, takes: Takes): Word['xs'][number] | null {
  if (!S.has(x.id)) return null; const i = S.ind(x.id) as any, own = t.s || x.side || x.sig || x.turn ? stateFor(t, x, null) : null, f = i.f.find((y: any) => y.k === (x.f ?? i.f.find((z: any) => z.kind === (own === 'on' ? 'signal' : 'number') && !z.two)?.k ?? i.f[0].k)); if (!f) return null;
  const base = { i: i.id, f: f.k, ...(x.set ? { set: x.set.map(y => y.join('=')) } : {}) }, of = (c: Partial<SaidCond>) => whole(c, f.kind, takes) ? { i: i.id, n: i.n as string, c } : null;
  if (!own) return of(base); if (own === 'on') return f.kind === 'signal' ? of({ ...base, op: 'is', ...(f.pick ? { pick: x.pick ?? f.pick[0].v } : {}) }) : null;
  try { const c = plainState(i, { ...base, op: own, v: null, v2: null, pick: x.pick ?? null } as unknown as SaidCond, '', { priced: S.priced(i.id, f.k), range: S.range(i.id, f.k) }); return of(Object.fromEntries(Object.entries(c).filter(([k, v]) => v !== null && v !== undefined && !(k === 'change' && !v))) as Partial<SaidCond>) } catch (e) { if (e instanceof Refused) return null; throw e }
}
let made: { of: string; by: Map<Term, Word['xs']> } | null = null;
/** the words of the question the model's own text does not hold */
/* A word of buying or selling says only the side; whose it is the question says. A hint that stands for a figure which cannot be of that buyer ("domestik lagi buang", told as aggressive selling, of nobody by name) led away from the one asked about (EXEC UD1082). Read from the catalog:
   which choices its settings offer. A word that no figure of a buyer stands for ("sideways") is not of buying, and stays */
const BUYERS: [RegExp, RegExp][] = [[/\b(?:asing(?:nya)?|foreign(?:ers?)?)\b/i, /^Foreign/], [/\b(?:domestik|lokal|domestic|local)\b/i, /^Domestic/], [/\b(?:institusi|insti|institutions?|institutional)\b/i, /^Institutions/], [/\b(?:ritel|retail|retel)\b/i, /^Retail/]];
const ANY = [...BUYERS.map(([, of]) => of), /^One broker/];
const offers = (i: any, of: RegExp): boolean => !!i?.p.some((p: any) => p.o.some((o: any) => of.test(o.t)));
function buyersIn(q: string, S: Screener): RegExp[] { const codes = new Set(((S.table.file.meta as any).brokers ?? []).map((b: any) => b.code)); return [...BUYERS.filter(([w]) => w.test(q)).map(([, of]) => of), ...((q.match(/\b[A-Z]{2}\b/g) ?? []).some(x => codes.has(x)) ? [ANY.at(-1)!] : [])] }
export function heardIn(q: string, prompt: string, S: Screener, cat: Cat, takes: Takes): Word[] {
  const whose = buyersIn(q, S), ofBuyers = (id: string) => { const i = at(id); return ANY.some(of => offers(i, of)) || /^Foreign\b/.test(i?.n ?? '') }, settled = (w: string, t: Term, id: string) => { const ids = (t.i ?? []).map(x => itemOf(x)), me = BUYERS.find(([x]) => x.test(w)); return !!whose.length && (me ? offers(at(id), me[1]) : (!!t.s || ids.some(x => x.side)) && 2 * ids.filter(x => ofBuyers(x.id)).length >= ids.length) }, at = (id: string) => cat.indicators.find(y => y.id === id), away = (t: Term, id: string) => whose.some(of => !offers(at(id), of)) && (t.i ?? []).some(x => ANY.some(of => offers(at(itemOf(x).id), of)));
  const held = inRules(prompt), names = (t: Term) => (t.i ?? []).some(x => { const i = cat.indicators.find(y => y.id === itemOf(x).id); return i && namesIt(q, i) }); if (made?.of !== prompt) made = { of: prompt, by: new Map() }; const by = made.by;
  return wordsIn(q, t => S.at(t) >= 0).filter(([w, t]) => t.k !== 'list' && !isBare(t) && !held(w) && !names(t)).map(([said, t]) => { let xs = by.get(t); if (!xs) { const l = t.l as Partial<SaidCond> | undefined; xs = l && S.has(l.i!) && whole(l, S.ind(l.i!).f.find(x => x.k === l.f)?.kind ?? '', takes) ? [{ i: l.i!, n: S.ind(l.i!).n, c: l }] : []; for (const y of (t.i ?? []).map(itemOf)) { const f = filterOf(t, y, S, takes); if (f && !xs.some(z => z.i === f.i)) xs.push(f) } by.set(t, xs) } return { said, t, xs, ...(xs.length && settled(said, t, xs[0].i) ? { whose: 1 as const } : {}) } }).filter(x => x.xs.length && !away(x.t, x.xs[0].i));
}
/** what the model is told of them */
export function toldHeard(xs: readonly Word[]): string {
  if (!xs.length) return ''; const say = (x: Word) => `"${x.said}": ${JSON.stringify(x.xs[0].c)}${x.t.s || x.xs[0].c.op ? '' : ', the side and the number as the question says'}`;
  return `[Traders' words in the question, where it screens by them: ${xs.slice(0, 6).map(say).join('; ')}. A side, a number, days or an indicator the question itself says goes before these.]\n`;
}
/** What the person is told of the words the list was made by: which reading was taken, and of a word that has several the others by name. A word that is the indicator's own name says nothing, one that has a sentence of its own says that (ERRORS M1748: "belum naik" was read as behind the IHSG, and only the other word was told) */
export function readings(xs: readonly Word[], a: Ask, language: 'id' | 'en', named: (i: string) => string): { note: string; next?: { id: string[]; en: string[] } } | null {
  const id = language === 'id', name = (i: string) => named(i).replace(/, (?:%|Rp)$/, ''), used = new Set(a.conds.map(c => c.i)), ws = xs.filter(x => !x.whose && x.xs.some(y => used.has(y.i))), out: string[] = [], next: string[] = [];
  for (const w of ws.slice(0, 3)) {
    const own = w.xs.find(y => used.has(y.i))!; if (w.t.say) { out.push(w.t.say[language].replace('{w}', w.said)); continue } const n = name(own.i), rest = w.t.k === 'clear' ? [] : w.xs.filter(y => y.i !== own.i && !used.has(y.i)).slice(0, 3).map(y => name(y.i)), or = rest.length > 1 ? `${rest.slice(0, -1).join(', ')} ${id ? 'atau' : 'or'} ${rest.at(-1)}` : rest[0];
    if (!or && (plainWords(n).includes(` ${w.said} `) || plainWords(w.said).includes(plainWords(n)))) continue; out.push(`${id ? `"${w.said}" dibaca sebagai ${n}` : `"${w.said}" is read as ${n}`}${or ? id ? `; bisa juga ${or}` : `; it can also be ${or}` : ''}.`); if (!next.length) next.push(...rest.slice(0, 2));
  }
  return out.length ? { note: out.join(' '), ...(next.length ? { next: { id: next.map(n => `Pakai ${n} saja`), en: next.map(n => `Use ${n} instead`) } } : {}) } : null;
}
