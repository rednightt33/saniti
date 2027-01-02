/* Why a trade ended as it did, by its own AI, and what it wrote of it (the user 2027-01-02: "apakah untuk setiap trade failed sudah ada reherasal/ refleksi kenapa itu gagal? ada dimana refleksinya?"; the agreed mock-up is
   verification/ai_trader/lessons/). The cause comes with the list; the words with the answer a trade is opened with (/ai/entry). The causes are those of apps/ai-gateway app/cases.py CAUSES. */
import type { AiEntry, AiLesson, AiTrade } from './ai-types.ts';
import { stamp } from './model.ts';
import { esc } from './tables.ts';

/** in the list, and whole */
const CAUSE: Record<string, [string, string]> = { as_planned: ['As planned', 'It went as the idea said'], luck: ['Luck', 'It won for another reason than the idea'], direction: ['Wrong direction', 'The direction was wrong'], stop_too_near: ['Stop too near', 'Right in the end, but the stop stood too near'],
  target_too_far: ['Target too far', 'It went the right way and turned before the target'], market: ['Whole market', 'The whole market moved together'], too_late: ['Entered late', 'Most of the move was over at the entry'], other: ['Other', 'Another reason'] };
/** a cause this page does not know yet is shown by its own name */
export const causeSaid = (c: string): [string, string] => CAUSE[c] ?? (w => [w, w] as [string, string])(c.charAt(0).toUpperCase() + c.slice(1).replace(/_/g, ' '));
/** under the result in the list; nothing where the engine does not say it */
export const causeOf = (x: AiTrade): string => x.learned === undefined ? '' : `<small class="cse${x.learned ? '' : ' no0'}">${x.learned ? esc(causeSaid(x.learned.cause)[0]) : 'No reflection'}</small>`;
/** under a trade that ended; `text`: how its words are drawn there; `last`: the newest alone */
export function onLessons(x: AiTrade, got: AiEntry | null | undefined, paused: boolean, text: (s: string) => string, last = false): string {
  if (x.status !== 'closed' || x.learned === undefined) return ''; const say = (s: string) => `<h4>What its AI learned</h4>${s}`, L = got?.lessons ?? [];
  if (!x.learned) return say(`<p>${paused ? 'Nothing yet. Its AI was paused before it was called again.' : 'Nothing yet. Its AI writes it before it hands over.'}</p>`);
  if (!L.length) return say(`<p>${got === undefined ? 'It is being read.' : 'It could not be read right now.'}</p>`);
  const one = (l: AiLesson, when: string) => `<p class="lrn"><b>${esc(causeSaid(l.cause)[1])}</b><small>${when}</small></p>${text(l.text)}`;
  return say(last ? one(L.at(-1)!, stamp(L.at(-1)!.at) + (L.length > 1 ? ', looked at again' : '')) : L.map((l, i) => one(l, `${i ? 'Looked at again' : 'Written'} ${stamp(l.at)}`)).join(''));
}
