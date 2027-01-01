/* EXEC-MOBILE-LOOK (the user 2026-12-31: "kotak merah bisa nggak didesain supaya pindah kotak biru"): on a phone EDGE's bar draws a
   page's head: its name, the dates of its data and, behind one tap on the name, what the page is and its buttons. The page says
   them here, in its own words, and the shell draws what it is told (static/edge-app.js, "edge-head"), so a page joins by one call
   and one attribute and the shell holds no list of pages.

   A page:  - marks its own head with `data-page-head` (index.html) and imports shared/phone-head.css;
            - const say = phoneHead((id, value) => ...what its button does...);   say({ about, dates, acts }) whenever they change.
   `html[data-head]` says who draws the head: "bar" (the page's own is hidden) or "page" (a desktop, a page opened alone, a shell
   that does not draw it: the page's own head stands as before). */
import { exampleMode } from './example-view.ts';
import { phoneBoxes } from './phone-box.ts';

export type HeadDate = { name: string; at: string; short: string; tone?: 'pos' | 'warn' };
/** `icon`: one of the shell's (HEAD_ICONS); `options`: the choices of a button that has some (a date), asked back by their id */
export type HeadAct = { id: string; label: string; icon: 'date' | 'terminal' | 'notes' | 'history' | 'new'; value?: string; off?: boolean; /** stands in the bar itself, as its icon: what is pressed all the time (one, for the bar is narrow) */ bar?: true; options?: { id: string; label: string; on?: boolean }[] };
/** `notes`: what the page says of its data (a short period, an open split), read in full behind the name */
export type PageHead = { about: string; dates: HeadDate[]; acts: HeadAct[]; notes?: string[] };

/** the attribute the shell keeps on its document while its bar is the phone's */
const FLAG = 'data-phone-bar';
const shell = (): Document | null => { try { return parent !== window && parent.document ? parent.document : null } catch { return null } };

export function phoneHead(on: (id: string, value?: string) => void): (h: PageHead) => void {
  phoneBoxes();
  const d = shell(), root = document.documentElement;
  let last: PageHead | null = null, sent = '';
  const drawn = () => !!d?.documentElement.hasAttribute(FLAG);
  const send = () => { if (!last || !drawn()) return; const s = JSON.stringify(last); if (s === sent) return; sent = s; parent.postMessage({ type: 'edge-head', head: last }, location.origin) };
  const mark = () => { root.dataset.head = drawn() ? 'bar' : 'page'; if (!drawn()) sent = ''; send() };
  mark();
  if (d) {
    const seen = new MutationObserver(mark);
    seen.observe(d.documentElement, { attributes: true, attributeFilter: [FLAG] });
    addEventListener('pagehide', () => seen.disconnect());
    addEventListener('pageshow', e => { if (e.persisted) { seen.observe(d.documentElement, { attributes: true, attributeFilter: [FLAG] }); mark() } });
    addEventListener('message', e => {
      if (e.origin !== location.origin || e.source !== parent || e.data?.source !== 'edge' || e.data.type !== 'head-act' || typeof e.data.id !== 'string') return;
      if (exampleMode()) { document.body.click(); return }   // an example is a cover: a press on it asks for the shell's box (example-view.ts coverOnly)
      on(e.data.id, typeof e.data.value === 'string' ? e.data.value : undefined);
    });
  }
  return h => { last = h; send() };
}
