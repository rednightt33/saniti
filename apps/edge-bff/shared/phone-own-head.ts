/* EXEC-MOBILE-LOOK stage 5: a page whose head is a heading, a sentence and pills ("Prices to Fri 27 Nov") says it to EDGE's bar as it stands there: a pill the
   page writes is a line of the bar without a word here. The page calls what `ownHead` gives back each time it has written its head; what is hidden is left out.
   Its own title, pills and date button carry `data-page-head` (shared/phone-head.css); buttons that belong to the work stay on the page. */
import { phoneHead, type HeadAct, type HeadDate } from './phone-head.ts';

export interface OwnHead {
  /** what the page is, in one or two sentences */
  about: () => string;
  /** the pills of the head */
  pills: () => Iterable<Element>;
  acts?: () => HeadAct[];
  on?: (id: string, value?: string) => void;
  /** the head, where the page fills it and never draws it anew: read again by itself at every change */
  watch?: HTMLElement;
}
const WEEKDAY = /^(?:Mon|Tue|Wed|Thu|Fri|Sat|Sun) /;
/** a pill's words as a line of the bar: "Broker data to Mon 9 Nov" is Broker, 9 Nov; "Live, candle 23:45 WIB" is Live, candle 23:45 WIB; anything else stands whole */
export function lineOf(text: string, tone: HeadDate['tone']): HeadDate {
  const t = text.replace(/\s+/g, ' ').trim(), to = /^(.+?)(?: data)? to (.+)$/.exec(t), cut = t.indexOf(', ');
  if (to) return { name: to[1], at: `to ${to[2]}`, short: `${to[1]} ${to[2].replace(WEEKDAY, '')}`, tone };
  return cut > 0 ? { name: t.slice(0, cut), at: t.slice(cut + 2), short: `${t.slice(0, cut)} ${t.slice(cut + 2)}`, tone } : { name: t, at: '', short: t, tone };
}
const toneOf = (c: DOMTokenList): HeadDate['tone'] => (c.contains('warn') || c.contains('neg') ? 'warn' : c.contains('info') ? undefined : 'pos');

export function ownHead(o: OwnHead): () => void {
  const say = phoneHead((id, value) => o.on?.(id, value));
  const tell = () => {
    const seen = [...o.pills()].filter(p => !p.closest('[hidden]') && p.textContent?.trim());
    // a pill with a dot says how new the data is; one word without a dot is a state ("Paper"), explained behind the name; more words are read there whole
    const words = (p: Element) => p.textContent!.replace(/\s+/g, ' ').trim(), dots = seen.filter(p => p.querySelector('.dot')), states = seen.filter(p => !dots.includes(p) && !words(p).includes(' '));
    say({ about: o.about(), dates: [...dots, ...states].map(p => lineOf(words(p), toneOf(p.classList))), acts: o.acts?.() ?? [],
      notes: seen.filter(p => !dots.includes(p)).map(p => states.includes(p) ? `${words(p)}: ${(p as HTMLElement).title}` : words(p)).map(t => t.replace(/([^.!?])$/, '$1.')) });
  };
  if (o.watch) new MutationObserver(tell).observe(o.watch, { childList: true, subtree: true, characterData: true, attributes: true, attributeFilter: ['hidden', 'class'] });
  return tell;
}
