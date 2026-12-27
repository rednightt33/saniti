/* EXEC UD601 steps 2 and 3 (the user 2026-12-24: "cek kira-kira proses yang bisa diefisiensikan dari sisi bagaimana site di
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
/** UD647: the pages whose last opening is kept beside the tabs' (a page's entry is named by its frame document's path) */
const PAGES = 16;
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
  const next = [...(body.length > TEXT ? [] : [[tab, body, reads] as Kept[number]]), ...all.filter(a => a[0] !== tab)];
  return JSON.stringify({ v:1, ...(TOKEN.test(token) ? { token } : {}), asks:[...next.filter(a => !isPage(a[0])).slice(0, TABS), ...next.filter(a => isPage(a[0])).slice(0, PAGES)] });
}

/* ---------------- any page's reads of an opening (UD647, the user 2026-12-25: "Usulan 1 saja") ----------------
   Measured on the beta 2026-12-25 (PAGE_PERFORMANCE.md section 5): a page opened in a tab waits for its document, then its
   index, then its files, one after another, and each wait is the way to the server and back (0.27 s from Indonesia): 0.9 s on
   the lightest page, whatever it draws. What the Terminal does since UD601 holds for every page: the reads a page made at its
   last opening leave with the click that opens it, so they travel while its document does, and the page takes each answer
   when it asks for exactly that address.
   - Reads only (a GET of this site's API): nothing is sent ahead that a read would not do. A POST is never repeated here.
   - Nothing names a page, a file or an address: a page's entry is kept under the path of its frame's document (the shell
     finds it from the address it is about to open), and holds what that page itself asked, from its first read until its
     reads rested or the person touched it. A page that would ask something else (a newer publication, another view) asks
     itself, and that is what the next opening sends.
   - The frame's document is asked with AHEAD, so the server leaves its own hints out (app/main.py page_app): a read is
     asked once, by the shell or by the document, never by both. */
const isPage = (key: string) => key.startsWith('@');
/** the entry of the page whose frame document is `src` (an address or a path) */
export function pageKey(src: string): string {
  // by text, not by `new URL` with a made-up base: a page's bundle names no host but this site's (ERRORS M1147)
  const path = src.replace(/^(?:[a-z][a-z0-9+.-]*:)?\/\/[^/?#]*/i, '').split(/[?#]/)[0];
  return path.startsWith('/') ? '@' + path : '';
}
/** the frame document's address that tells the server its first reads are on their way already */
export const AHEAD = 'ahead';
export const withAhead = (src: string) => `${src}${src.includes('?') ? '&' : '?'}${AHEAD}=1`;
/** the reads the page of frame document `src` asked at its last opening */
export function keptReads(raw: string | null, src: string): string[] {
  const key = pageKey(src);
  return key ? keptOf(raw).find(a => a[0] === key)?.[2] ?? [] : [];
}
/** the same, read from this browser (the shell's side); none where its storage is off */
export function keptHere(src: string, w: any = typeof window === 'undefined' ? null : window): string[] {
  try { return keptReads(w.localStorage.getItem(OPENING_KEY), src) } catch { return [] }
}

/* ---------------- the shell ---------------- */

interface Held { answer: Promise<Response | null>; at: number; end: () => void }
const held = new Map<string, Held>();                        // by the /bundle's text, or by the address of a read
/** sends what the page asked at its last opening, as the page would; an answer that is no success is nobody's (the page asks
    itself and says why). What nobody took by then is given back after HOLD_MS (a stream would stay open) */
const sendHeld = (what: string, url: string, init: RequestInit, f: typeof fetch, now: () => number) => {
  const ctl = new AbortController();
  held.get(what)?.end();                                     // asked again before anybody took it: the newer one is the page's
  held.set(what, { at:now(), end:() => ctl.abort(), answer:f(url, { credentials:'same-origin', signal:ctl.signal, ...init }).then(r => r.ok ? r : null, () => null) });
};
export function askOpening(ask: Ask, csrf: string, f: typeof fetch = (...a) => fetch(...a), now: () => number = () => Date.now()) {
  dropOpening();
  sendHeld(ask.body, OPENING_URL, { method:'POST', body:ask.body, headers:{ 'Content-Type':'application/json', 'X-CSRF-Token':csrf } }, f, now);
  for (const url of readsOf(ask.reads)) sendHeld(url, url, {}, f, now);
  setTimeout(() => dropOpening(now() - HOLD_MS), HOLD_MS + 100);
}
/** UD647: sends the reads a page asked at its last opening, as its frame starts; what another opening still holds stays (two
    tabs may start one after the other). True when something left */
export function askReads(reads: string[], f: typeof fetch = (...a) => fetch(...a), now: () => number = () => Date.now()): boolean {
  const urls = readsOf(reads);
  for (const url of urls) sendHeld(url, url, {}, f, now);
  if (urls.length) setTimeout(() => dropOpening(now() - HOLD_MS), HOLD_MS + 100);
  return urls.length > 0;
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
/** ERRORS M1145: what the shell sent for an opening and the page did not ask is nobody's once that opening is over (the page
    holds that file from an earlier visit, shows something else, or asked it itself after a write), so its request ends then
    instead of staying open until HOLD_MS. A taker gives an answer back by taking it with a signal that has ended
    (takeOpening); what the page did take is no longer held, so naming everything that was sent ends only the rest. */
function endUntaken(sent: string[], w: any) {
  if (!sent.length) return;
  const gone = new AbortController(); gone.abort();
  try { for (const what of sent) w.parent.EdgeWorkspace.takeOpening?.(what, gone.signal) } catch { /* no shell here: nothing was sent */ }
}
function keep(part: Partial<Ask>, w: any, key?: string) {
  const tab = ownTab(w) === null ? null : key ?? ownTab(w);
  if (tab === null) return;
  try {
    const was = w.localStorage.getItem(OPENING_KEY), next = withAsk(was, tab, part, w.parent.Edge?.auth?.csrf_token || undefined);
    if (next !== was) w.localStorage.setItem(OPENING_KEY, next);
    const asked = keptOf(was).find(a => a[0] === tab)?.[1];
    if (part.body !== undefined && asked && asked !== part.body) endUntaken([asked], w);   // the page asks another /bundle now: the answer to the kept one is not its
  } catch { /* storage off: the page asks as before */ }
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
  if (!reads) return;
  let sent: string[] = [];
  try { sent = keptOf(w.localStorage.getItem(OPENING_KEY)).find(a => a[0] === ownTab(w))?.[2] ?? [] } catch { /* storage off: nothing was sent */ }
  keep({ reads }, w);
  endUntaken(sent, w);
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

/* ---------------- a page's own door (UD647) ----------------
   Every read a page makes while it opens passes pageRead (a plain fetch) or the session client's `ahead` (pageAhead): it takes
   the shell's answer when the shell sent that address, and the address is noted. The opening is over when the page's reads
   have rested for QUIET_MS (a read asked after the one before it answered is still the opening: the index, then its files), at
   the person's first press or key (what they ask for is not the opening), or after NOTING_MS; what was noted is what the shell
   sends at the page's next opening. Outside the shell (a page opened alone, a test) it is a plain fetch and nothing is kept.
   A write the page makes while it opens (any request that is no GET) may change what a read of the same part of the site
   answers, and the shell's answer was asked before it: from that write on the page asks the reads of that part itself (`wrote`;
   a part is the address up to its third name, /api/v1/alerts). They are still noted: the next opening sends them.
   When the opening is over, what the shell sent for it and the page did not take is ended (endUntaken, ERRORS M1145): a page
   that holds a file from an earlier visit does not ask for it again, and an answer nobody reads would stay open for HOLD_MS. */
const QUIET_MS = 400, NOTING_MS = 10_000;
let page: { flying: number; rest: ReturnType<typeof setTimeout> | 0; over: boolean; written: Set<string> } | null = null;
/** the part of the site an address belongs to: /api/v1/alerts/log?x=1 -> /api/v1/alerts */
export const partOf = (url: string) => url.split(/[?#]/)[0].split('/').slice(0, 4).join('/');
const win = () => (typeof window === 'undefined' ? null : window) as any;
function pageOver(w: any, p = page) {
  if (!p || p !== page || p.over) return;
  p.over = true; clearTimeout(p.rest);
  const reads = noted; noted = null;
  const sent = keptHere(w.location.pathname, w);             // what the shell sent for this opening: read before it is replaced
  if (reads) keep({ reads }, w, pageKey(w.location.pathname));
  endUntaken(sent, w);
}
/** the opening's state, started at the page's first read; null outside the shell and once the opening is over */
function pageOpening(w: any) {
  if (page) return page.over ? null : page;
  if (!w || ownTab(w) === null) return null;
  const p = page = { flying:0, rest:0, over:false, written:new Set<string>() }; noted = [];
  const end = () => pageOver(w, p);
  w.addEventListener('pointerdown', end, { capture:true, once:true }); w.addEventListener('keydown', end, { capture:true, once:true });
  setTimeout(end, NOTING_MS);
  return page;
}
function pageTake(url: string, signal: AbortSignal | null | undefined, w: any): Promise<Response | null> | null {
  const p = pageOpening(w);
  if (!p) return null;
  p.flying++; clearTimeout(p.rest);
  if (!p.written.has(partOf(url))) return readAhead(url, signal, w);
  if (noted && !noted.includes(url)) noted.push(url);       // written to since the shell asked: noted, and asked by the page
  return null;
}
/** a write is the opening's too, even as the page's first request: the reads after it are the page's own */
function pageWrote(url: string, w: any) { pageOpening(w)?.written.add(partOf(url)) }
function pageDone(w: any) {
  const p = page;
  if (!p || p.over || p.flying === 0) return;
  if (--p.flying === 0) p.rest = setTimeout(() => pageOver(w, p), QUIET_MS);
}
/** a page's read by a plain fetch: the shell's answer when it sent this address ahead, else asked here */
export function pageRead(url: string, init?: RequestInit, w: any = win()): Promise<Response> {
  if ((init?.method ?? 'GET').toUpperCase() !== 'GET') { pageWrote(url, w); return fetch(url, init) }
  const own = () => fetch(url, init), counted = !!pageOpening(w), sent = pageTake(url, init?.signal, w);
  const got = (sent ? sent.then(r => r ?? own()) : own()).then(r => { if (!r.ok) readRefused(url); return r });
  if (counted) { const done = () => pageDone(w); got.then(done, done) }
  return got;
}
/** the same door for a page that reads through the session client (shared/edge-session.ts `ahead`) */
export function pageAhead(w: any = win()) {
  const counted = new Map<string, number>();                 // the same address may be on its way twice
  return { take: (url: string, signal?: AbortSignal | null) => { if (pageOpening(w)) counted.set(url, (counted.get(url) ?? 0) + 1); return pageTake(url, signal, w) },
    refused: readRefused, wrote: (url: string) => pageWrote(url, w),
    done: (url: string) => { const n = counted.get(url); if (!n) return; if (n > 1) counted.set(url, n - 1); else counted.delete(url); pageDone(w) } };
}
/** a test starts a page's opening again */
export function forgetPageOpening() { if (page) clearTimeout(page.rest); page = null; noted = null }
