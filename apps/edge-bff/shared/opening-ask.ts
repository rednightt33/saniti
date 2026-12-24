/* EXEC UD559 steps 2 and 3 (the user 2026-12-24: "cek kira-kira proses yang bisa diefisiensikan dari sisi bagaimana site di
   load supaya cepat tanpa ada additional cost di railway"; the go: "Bangun semuanya"): the Terminal's first request leaves with
   the shell instead of with the page. An opening reads one answer before it can draw anything (POST /bundle: where the
   ticker's files and the reference lists are), and the page could ask for it only once its own document and script had
   loaded and run. The page keeps here what it asked last, word for word and per workspace tab; the next time EDGE opens on
   that tab the shell sends that same text as soon as the session is known, and the page takes the answer when it is about
   to ask for exactly that. No rule about tickers, timeframes or data sets is repeated in the shell: when the page would ask
   for something else (another ticker, a plan changed, a new version of the page), it asks itself, as before, and what it
   asked is what the next opening sends.
   The text names a ticker the account chose, so the key is the account's (shared/edge-session.ts STORAGE, `user`): gone with a
   sign-out or another account. The answer is held in memory only, for one taker and for HOLD_MS (its addresses expire). */
import { TAB_ID } from './workspace-open.ts';

export const OPENING_KEY = 'ml.open.ask';
export const OPENING_URL = '/api/terminal/v1/bundle';
/** the tabs whose last request is kept (the shell opens 8 at most) and the longest text kept */
const TABS = 8, TEXT = 2_000;
/** how long the shell keeps an answer nobody took: a page that needs longer to start asks again */
export const HOLD_MS = 20_000;

type Kept = [tab: string, body: string][];
const keptOf = (raw: string | null): Kept => {
  try {
    const o = JSON.parse(raw || 'null');
    return Array.isArray(o?.asks) && o.v === 1 ? o.asks.filter((a: any) => Array.isArray(a) && typeof a[0] === 'string' && typeof a[1] === 'string') : [];
  } catch { return [] }
};
/** the text the page of tab `tab` ('' without workspace tabs) asked with last, or null; `ticker`: the one the tab names now */
export function keptAsk(raw: string | null, tab: string, ticker: string | null = null): string | null {
  const body = keptOf(raw).find(a => a[0] === tab)?.[1];
  if (!body || body.length > TEXT) return null;
  try { const o = JSON.parse(body); return typeof o?.ticker === 'string' && (!ticker || o.ticker === ticker) ? body : null } catch { return null }
}
/** the stored value with `body` as the last request of `tab`, the newest first */
export const withAsk = (raw: string | null, tab: string, body: string): string =>
  JSON.stringify({ v:1, asks:body.length > TEXT ? keptOf(raw).filter(a => a[0] !== tab) : [[tab, body], ...keptOf(raw).filter(a => a[0] !== tab)].slice(0, TABS) });

/* ---------------- the shell ---------------- */

let held: { body: string; answer: Promise<Response | null>; at: number } | null = null;
/** sends `body` now, as the page would; an answer that is no success is nobody's (the page asks itself and says why) */
export function askOpening(body: string, csrf: string, f: typeof fetch = (...a) => fetch(...a), now: () => number = () => Date.now()) {
  held = { body, at:now(), answer:f(OPENING_URL, { method:'POST', credentials:'same-origin', body,
    headers:{ 'Content-Type':'application/json', 'X-CSRF-Token':csrf } }).then(r => r.ok ? r : null, () => null) };
}
/** the answer to exactly `body`, once; null when nothing like it was asked, or too long ago */
export function takeOpening(body: string, now: () => number = () => Date.now()): Promise<Response | null> | null {
  const h = held;
  if (!h || h.body !== body || now() - h.at > HOLD_MS) return null;
  held = null;
  return h.answer;
}
/** nothing asked for one account reaches another (a sign-out, another account) */
export const dropOpening = () => { held = null };

/* ---------------- a page started before the session is known (step 3) ----------------
   The shell may start the page's frame before its own session read answered (shared/workspace-tabs.ts openEarly), so the
   page's document and script load meanwhile. The frame is marked (HELD) and shown to nobody; its page does nothing until
   the shell lets it go: it reads no setting of the browser, asks nothing and draws nothing, because the settings may
   still change (another account signed in, the account's own settings of another device) and the session may be over. */
export const HELD = 'data-held';
const GO = 'edge-go';
/** the page: runs `fn` now, or once the shell lets a held frame go */
export function whenLetGo(fn: () => void, w: any = window) {
  let held = false;
  try { held = !!w.frameElement?.hasAttribute(HELD) } catch { /* another origin holds no page of this site */ }
  if (held) w.addEventListener(GO, fn, { once:true }); else fn();
}
/** the shell: the frame's page may start (at once when it already waits, else as its script runs) */
export function letGo(f: HTMLIFrameElement) {
  f.removeAttribute(HELD);
  try { const w = f.contentWindow as any; w.dispatchEvent(new w.Event(GO)) } catch { /* not there yet: its script finds no mark */ }
}

/* ---------------- the page ---------------- */

/** the workspace tab whose page this is, '' for the shell's frame without tabs, null outside the shell */
export function ownTab(w: any = typeof window === 'undefined' ? null : window): string | null {
  try {
    if (!w || w.parent === w || w.parent.location.origin !== w.location.origin || !w.parent.EdgeWorkspace) return null;
    const id = w.frameElement?.getAttribute('data-tab') ?? '';
    return id === '' || TAB_ID.test(id) ? id : null;
  } catch { return null }                                    // another origin
}
/** the shell's answer to `body`, or null (none, or not this request): the page asks itself */
export function fromShell(body: string, w: any = typeof window === 'undefined' ? null : window): Promise<Response | null> | null {
  if (ownTab(w) === null) return null;
  try { return w.parent.EdgeWorkspace.takeOpening?.(body) ?? null } catch { return null }
}
/** keeps `body` as what the page of this tab asks at an opening */
export function keepAsk(body: string, w: any = typeof window === 'undefined' ? null : window) {
  const tab = ownTab(w);
  if (tab === null) return;
  try { const was = w.localStorage.getItem(OPENING_KEY), next = withAsk(was, tab, body); if (next !== was) w.localStorage.setItem(OPENING_KEY, next) } catch { /* storage off: the page asks as before */ }
}
