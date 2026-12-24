/* EXEC UD559 steps 2 and 3 (the user 2026-12-24: "cek kira-kira proses yang bisa diefisiensikan dari sisi bagaimana site di
   load supaya cepat tanpa ada additional cost di railway"; the go: "Bangun semuanya"): what the Terminal asks at an opening
   leaves with the shell instead of with the page. The page could ask only once its own document and script had loaded and
   run; its first picture waits for those answers (POST /bundle, where the ticker's files and the reference lists are; the
   account's reads: the drawings, the alerts, the plan's catalogs, the live prices).
   The page keeps here what it asked at its last opening, word for word and per workspace tab: the /bundle's text (keepAsk)
   and the address of every read of the account made before it was shown (readAhead, the one door those reads pass). The
   next time EDGE opens on that tab the shell sends the same with its own read of the session (with the write token that session
   had, keptToken: the answers belong to the session the browser's cookie names, whatever the shell knows), again once the
   session answered when that token is another's, and the page takes an answer when it is about to ask for exactly that. No rule about tickers, timeframes, data sets or addresses is repeated in the
   shell: when the page would ask for something else (another ticker, a plan changed, a new version of the page), it asks
   itself, as before, and what it asked is what the next opening sends.
   The texts name a ticker the account chose, so the key is the account's (shared/edge-session.ts STORAGE, `user`): gone with a
   sign-out or another account. An answer is held in memory only, for one taker and for HOLD_MS, then its request is ended. */
import { TAB_ID } from './workspace-open.ts';

export const OPENING_KEY = 'ml.open.ask';
export const OPENING_URL = '/api/terminal/v1/bundle';
/** the tabs whose last opening is kept (the shell opens 8 at most), the longest text and the most addresses kept of one */
const TABS = 8, TEXT = 2_000, READS = 10;
/** an address the shell may ask for the page: a read of this site's own API */
const READ = /^\/api\/[\w./?=&%,:~-]{1,400}$/;
/** how long the shell keeps an answer nobody took: a page that needs longer to start asks again */
export const HOLD_MS = 20_000;

export interface Ask { body: string; reads: string[] }
type Kept = [tab: string, body: string, reads: string[]][];
/** a write token of a session (security.py csrf_token), worth nothing without that session's own cookie, which no script reads */
const TOKEN = /^[\w-]{16,200}$/;
const readsOf = (v: unknown): string[] => Array.isArray(v) ? [...new Set(v)].filter((u): u is string => typeof u === 'string' && READ.test(u)).slice(0, READS) : [];
const keptOf = (raw: string | null): Kept => {
  try {
    const o = JSON.parse(raw || 'null');
    return Array.isArray(o?.asks) && o.v === 1 ? o.asks.filter((a: any) => Array.isArray(a) && typeof a[0] === 'string' && typeof a[1] === 'string')
      .map((a: any) => [a[0], a[1], readsOf(a[2])] as Kept[number]) : [];
  } catch { return [] }
};
/** what the page of tab `tab` ('' without workspace tabs) asked at its last opening, or null; `ticker`: the one the tab names now */
export function keptAsk(raw: string | null, tab: string, ticker: string | null = null): Ask | null {
  const [, body, reads] = keptOf(raw).find(a => a[0] === tab) ?? [];
  if (!body) return null;
  try { const o = JSON.parse(body); return typeof o?.ticker === 'string' && (!ticker || o.ticker === ticker) ? { body, reads:reads! } : null } catch { return null }
}
/** the write token of the session that made the kept asks, '' without one */
export function keptToken(raw: string | null): string { try { const t = JSON.parse(raw || 'null')?.token; return typeof t === 'string' && TOKEN.test(t) ? t : '' } catch { return '' } }
/** the stored value with `part` as the last opening of `tab`, the newest first, and the asking session's `token`; what is left out
    stays as it was */
export function withAsk(raw: string | null, tab: string, part: Partial<Ask>, token = keptToken(raw)): string {
  const all = keptOf(raw), was = all.find(a => a[0] === tab), body = part.body ?? was?.[1] ?? '', reads = readsOf(part.reads ?? was?.[2]);
  return JSON.stringify({ v:1, ...(TOKEN.test(token) ? { token } : {}), asks:[...(body.length > TEXT ? [] : [[tab, body, reads]]), ...all.filter(a => a[0] !== tab)].slice(0, TABS) });
}

/* ---------------- the shell ---------------- */

interface Held { answer: Promise<Response | null>; at: number; end: () => void }
const held = new Map<string, Held>();                        // by the /bundle's text, or by the address of a read
/** sends what the page asked at its last opening, as the page would; an answer that is no success is nobody's (the page asks
    itself and says why). What nobody took by then is given back after HOLD_MS (a stream would stay open) */
export function askOpening(ask: Ask, csrf: string, f: typeof fetch = (...a) => fetch(...a), now: () => number = () => Date.now()) {
  dropOpening();
  const send = (what: string, url: string, init: RequestInit) => {
    const ctl = new AbortController();
    held.set(what, { at:now(), end:() => ctl.abort(), answer:f(url, { credentials:'same-origin', signal:ctl.signal, ...init }).then(r => r.ok ? r : null, () => null) });
  };
  send(ask.body, OPENING_URL, { method:'POST', body:ask.body, headers:{ 'Content-Type':'application/json', 'X-CSRF-Token':csrf } });
  for (const url of readsOf(ask.reads)) send(url, url, {});
  setTimeout(() => dropOpening(now() - HOLD_MS), HOLD_MS + 100);
}
/** the answer to exactly `what` (a /bundle's text, a read's address), once; null when nothing like it was asked, or too long
    ago. `signal`: the taker's; its end ends the request */
export function takeOpening(what: string, signal?: AbortSignal | null, now: () => number = () => Date.now()): Promise<Response | null> | null {
  const h = held.get(what);
  if (!h || now() - h.at > HOLD_MS) return null;
  held.delete(what);
  if (signal?.aborted) h.end(); else signal?.addEventListener('abort', h.end, { once:true });
  return h.answer;
}
/** a copy of a read's answer for the shell itself, the page still takes its own; null as takeOpening */
export function copyOpening(url: string, now: () => number = () => Date.now()): Promise<Response | null> | null {
  const h = held.get(url);
  return h && now() - h.at <= HOLD_MS ? h.answer.then(r => r ? r.clone() : null) : null;
}
/** nothing asked for one account reaches another (a sign-out, another account); `before`: only what was asked until then */
export function dropOpening(before = Infinity) {
  for (const [what, h] of held) if (h.at <= before) { held.delete(what); h.end() }
}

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
/** the shell's answer to `what`, or null (none, or not this request): the page asks itself. A request of the shell does not end
    with this page, so it is ended when the page goes (a stream) or by `signal` */
export function fromShell(what: string, signal?: AbortSignal | null, w: any = typeof window === 'undefined' ? null : window): Promise<Response | null> | null {
  if (ownTab(w) === null) return null;
  try {
    const ctl = new AbortController(), got = w.parent.EdgeWorkspace.takeOpening?.(what, ctl.signal) ?? null;
    if (!got) return null;
    signal?.addEventListener('abort', () => ctl.abort(), { once:true });
    w.addEventListener?.('pagehide', () => ctl.abort(), { once:true });
    return got;
  } catch { return null }
}
function keep(part: Partial<Ask>, w: any) {
  const tab = ownTab(w);
  if (tab === null) return;
  try { const was = w.localStorage.getItem(OPENING_KEY), next = withAsk(was, tab, part, w.parent.Edge?.auth?.csrf_token || undefined); if (next !== was) w.localStorage.setItem(OPENING_KEY, next) } catch { /* storage off: the page asks as before */ }
}
/** keeps `body` as the /bundle the page of this tab asks at an opening */
export const keepAsk = (body: string, w: any = typeof window === 'undefined' ? null : window) => keep({ body }, w);

/* The account's reads of an opening: from noteReads() to keepReads() every read the page makes passes readAhead (the session
   client's `ahead`, the live prices' fetch), which takes the shell's answer when it holds one and notes the address. */
let noted: string[] | null = null;
export function noteReads() { noted = [] }
export function readAhead(url: string, signal?: AbortSignal | null, w?: any): Promise<Response | null> | null {
  if (!noted) return null;
  if (!noted.includes(url)) noted.push(url);
  return fromShell(url, signal, w);
}
/** a read the site refused is not one the next opening needs sent ahead */
export function readRefused(url: string) { noted = noted?.filter(u => u !== url) ?? null }
/** the opening is over: what was noted is what the next one sends */
export function keepReads(w: any = typeof window === 'undefined' ? null : window) {
  const reads = noted; noted = null;
  if (reads) keep({ reads }, w);
}
/** a timeframe built in place asked `reads` again (the live prices of another timeframe): each takes the place of the kept
    address of the same path; what the opening itself did not ask is not added */
export function keepAgain(w: any = typeof window === 'undefined' ? null : window) {
  const reads = noted; noted = null;
  if (!reads?.length || ownTab(w) === null) return;
  const path = (u: string) => u.split('?')[0];
  try {
    const was = keptOf(w.localStorage.getItem(OPENING_KEY)).find(a => a[0] === ownTab(w))?.[2] ?? [];
    keep({ reads:was.map(u => reads.findLast(r => path(r) === path(u)) ?? u) }, w);
  } catch { /* storage off */ }
}
