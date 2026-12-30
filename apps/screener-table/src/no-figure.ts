/* The words EDGE has no figure of (EXEC UD1060, the user 2026-12-30: "salah no saham itu udah bener, tapi dikasih keterangan saja bahwa Edge tidak mengkategorikan ... atau ya default response saja", "A", "1 saja kalimat bakunya. Pick satu
   normatif saja"): `near` and `none` of terms.json. A question that looks for stocks, or marks candles, by one of them gets the page's one fixed sentence and questions that can be answered, never the nearest indicator in its place and never the
   rest of the question alone: a list under such a question reads as the thing it asked for. What the question means is the model's to judge; that nothing stands in for the word is held here. */
import { itemOf, plainWords, wordsIn, type Term } from './marks.ts';
import { Refused } from './screen.ts';

export interface Bare { said: string; t: Term }
export const isBare = (t: Pick<Term, 'k'>): boolean => t.k === 'near' || t.k === 'none';
/** those a question holds, as they stand in it */
export const bareIn = (q: string, isStock: (t: string) => boolean): Bare[] => wordsIn(q, isStock).filter(([, t]) => isBare(t)).map(([said, t]) => ({ said, t }));
const idsOf = (t: Term, coin: boolean): string[] => ((coin ? t.c : t.i) ?? []).map(x => itemOf(x).id), quoted = (xs: readonly Bare[]) => xs.map(x => `"${x.said}"`).join(', ');
/** what the model is told of them, right before the question; `nameOf`: an indicator's name in its dictionary, for the questions offered instead */
export function toldBare(xs: readonly Bare[], nameOf: (id: string) => string | undefined, coin = false): string {
  if (!xs.length) return ''; const near = [...new Set(xs.flatMap(x => idsOf(x.t, coin)))].flatMap(i => nameOf(i) ?? []).slice(0, 4);
  return `[There is no figure of ${quoted(xs)} here. A question that looks for ${coin ? 'candles' : 'stocks or marks days'} by it is "cannot", also where other conditions stand beside it, unless it says itself what it takes the word for: it in missing, and in choices what can be asked without it${near.length ? `, for example by ${near.join(' or ')}` : ''}.]\n`;
}
const LISTS = ['screen', 'days', 'test', 'table'];
/** What the model wrote where the question holds such a word: sent back once, with the way out; written again, "cannot" where the word was only left out or its nearest indicator stands in for it, and as it was written where the word means something else there */
export function standsIn(said: { answer: string; conditions?: { i?: unknown }[] | null; rank?: { i?: unknown } | null; note?: unknown; missing?: unknown }, xs: readonly Bare[], again: boolean, /** an indicator the question names itself, which then stands in for nothing */ named: (id: string) => boolean, coin = false): Refused | 'cannot' | null {
  if (!xs.length || !LISTS.includes(said.answer)) return null;
  if (!again) return new Refused('answer', `There is no figure of ${quoted(xs)} here. Right: "answer":"cannot" with ${quoted(xs)} in missing, and in choices 2 or 3 questions without it that the dictionary answers, the rest of this question first. Wrong: the nearest indicator in its place, or the rest of the question alone. Where the question does not look for anything by it, or says itself what it takes it for, write the same answer again.`);
  const words = plainWords([said.note, ...(Array.isArray(said.missing) ? said.missing : [])].map(x => String(x ?? '')).join(' ; ')), ids = [...(said.conditions ?? []), said.rank].map(c => String(c?.i ?? ''));
  return xs.some(x => x.t.as.some(a => words.includes(` ${a} `)) || idsOf(x.t, coin).some(i => ids.includes(i) && !named(i))) ? 'cannot' : null;
}
/** The answer "cannot" as the page takes it: its words are the page's own, one sentence for every case; what goes with it is what was missing, which the next question is told, and the questions that can be asked instead */
export function cannot(missing: readonly string[], choices: unknown, text: (x: unknown, n: number) => string, isStock: (t: string) => boolean, q = ''): { kind: 'cannot'; missing: string[]; note: string; next?: { id: string[]; en: string[] } } {
  const gone = missing.map(x => plainWords(x)).filter(x => x.trim()), next = [...new Set((Array.isArray(choices) ? choices : []).map((c: any) => text(c?.title, 90)))].filter(x => x && plainWords(x) !== plainWords(q) && !gone.some(g => plainWords(x).includes(g)) && !wordsIn(x, isStock).some(([, t]) => isBare(t))).slice(0, 3);
  return { kind: 'cannot', missing: [...missing], note: '', ...(next.length ? { next: { id: next, en: next } } : {}) };
}
