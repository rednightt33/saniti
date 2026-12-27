/* EXEC-DRAW-PANES (user 2026-11-07: "semua gambar harus di simpan di akun EDGE, sama seperti trading view"; "3 jalankan
   dulu"): the drawings on the EDGE account (apps/edge-bff/app/drawings.py, /api/v1/terminal/drawings; table
   edge_bff.terminal_drawings). One set per ticker and place: 'chart', 'flow', or 'pane_' and an indicator pane's id.

   The page keeps working without the account: when the account cannot be read (no connection, the table not there yet),
   a set is kept in this browser as before and moves to the account the next time it can be read. The sets kept in this
   browser before (ml.drawings.*) move to the account once, merged by drawing id with what the account holds.
   A refusal of the plan (403 CAPABILITY_REQUIRED or PLAN_EXPIRED: the plan holds no terminal.drawings) is not an outage
   (re-check R1-19): its own words are said, and nothing is kept in this browser for it (a copy there is dropped). The
   words wait for the person: the read a chart makes as it opens is refused in silence, and the first drawing the person
   makes says them (ERRORS M532; the user, 2026-11-22: "3A", the Terminal stays silent when it opens).

   EXEC-REFINE-17DEC RF36 (ERRORS M990; the user 2026-12-19, register UD500: "A Gambar per layout"): the sets follow the
   layout open in the Terminal (drawingScope): each layout keeps its own per ticker, a new layout starts empty, Save layout
   and Make a copy copy the drawings shown (app/layouts.ts, drawings_from), and with no layout open the sets kept without a
   layout are shown, as before. Every request names the open layout (`layout`, apps/edge-bff/app/drawings.py); a layout saved
   before RF36 shows the sets kept without a layout it has none of its own for (`inherited`) until its first save of one.
   The copy kept in this browser while the account is away is keyed by the layout too (drawings.ts repo.key). */
import { savedClient, sendOnLeave, primeToken, LayoutApiError } from './layoutsApi';
import { store } from '../app/context';
import { isInstrumentCode } from '../../../shared/instrument-code';
import { edge, isLastLogin, loginKey, onReset, stampedCopy } from '../../../shared/edge-session';

/* M468 (EXEC-MU-ACCOUNTS Phase 0): a copy kept in this browser is stamped with the login that wrote it,
   {"owner": login, "drawings": [...]}, and joins the account only for that login. A copy of the older form (a bare
   list, no owner) joins only when the login signed in is the one this browser signed in with last (the shell's mark,
   shared/edge-session.ts); any other copy is dropped, never shown and never written to this account. */
export function ownCopy(text: string | null, login: string): unknown[] | null {
  if (!text) return null;
  let v: any;
  try { v = JSON.parse(text) } catch { return null }
  if (Array.isArray(v)) return isLastLogin(login) ? v : null;
  if (v && typeof v === 'object' && Array.isArray(v.drawings)) return !!loginKey(login) && v.owner === loginKey(login) ? v.drawings : null;
  return null;
}
/** the text kept in this browser for `login`; null when the login is not known (nothing is kept then: a copy without
    an owner could join whichever account the browser marks next) */
export function stampCopy(text: string, login: string): string | null {
  const owner = loginKey(login);
  if (!owner) return null;
  try { return JSON.stringify({ owner, drawings:JSON.parse(text) }) } catch { return null }
}
/* the account this page opened with (its first session read), never the browser's last-login mark: that mark moves to
   another account when one signs in in another tab (C1 M2, C2 #3). Phase 1: the session's stable owner key. */
const signedIn = () => edge.identity;
const keepCopy = (local: string, text: string) => { const stamped = stampCopy(text, signedIn()); if (stamped !== null) store.set(local, stamped) };
/* C3-6's remainder: a copy stamped with another owner (an account whose session ended into a visitor here, or another
   account of this browser) is that owner's: this page neither shows, removes nor overwrites it */
const foreign = (local: string) => { const v = store.get(local); return stampedCopy(v) && ownCopy(v, signedIn()) === null };

const BASE = '/api/v1/terminal/drawings';
const call = savedClient(BASE, 'drawing', 'terminal.drawings');
/* an instrument's code: an IDX code or an asset's CLASS:CODE (shared/instrument-code.ts; app/drawings.py takes the same) */
export const TICKER = { test:(s: string) => isInstrumentCode(s) };
export const SET_ID = /^(chart|flow|pane_[0-9a-f]{16})$/;  // app/drawings.py, migration 20261107_001
export const LAYOUT_ID = /^lay_[0-9a-f]{32}$/;             // app/layouts.py, data/layoutsApi.ts newLayoutId
export const newPaneId = () => [...crypto.getRandomValues(new Uint8Array(8))].map(b => b.toString(16).padStart(2, '0')).join('');
/** the query that names the open layout (RF36); none for the sets kept without a layout */
const scoped = (layout: string | null, first: '?' | '&') => layout ? `${first}layout=${layout}` : '';

/* ---- RF36: the layout whose drawings this page shows ----
   One per page (a chart frame of a multi-chart Terminal reads its main page's: the charts of one layout share a ticker's
   drawings). Read once, where the page says (drawings.ts: the open layout's mark, ml.layout.active, while the plan holds
   layouts); then changed only by app/layouts.ts: Save layout or Make a copy (another layout, holding a copy of the drawings
   shown), the open layout deleted (none: `gone`, its drawings are deleted with it). Opening a layout reloads the page.
   `inherited`: the sets this page shows from those kept without a layout (a layout saved before RF36), so an alert made
   without a layout still marks its drawing there (reads). Register UD502 B (the user 2026-12-19: "B: alert tetap pada
   gambar lama yang tidak terikat layout, dan tandanya hilang dari layout yang sudah mengubah gambar itu."): such an alert
   stays on the set kept without a layout; once the layout holds the set as its own, its mark is gone from that layout, and
   a removal in a layout never deletes it (removes). */
export const SCOPE_MESSAGE = 'ml-drawing-layout';
type ScopeWatch = (layout: string | null, gone: boolean) => void;
export const drawingScope = (() => {
  let layout: string | null | undefined, read: () => string | null = () => null;
  let flusher: () => Promise<void> = async () => {};
  const inherited = new Set<string>(), watch = new Set<ScopeWatch>();
  // `read` is let go once it answered: it belongs to the page's first build, which it would keep in memory (ERRORS M1091)
  const at = (): string | null => { if (layout === undefined) { const v = read(); layout = typeof v === 'string' && LAYOUT_ID.test(v) ? v : null; read = () => null } return layout };
  return {
    /** the open layout's id, or null (the drawings kept without a layout) */
    layout: at,
    /** where the first read comes from (before it is made) */
    readFrom(fn: () => string | null) { if (layout === undefined) read = fn },
    /** another layout holds the drawings shown (Save layout, Make a copy), or none does (`gone`: the open one deleted) */
    set(id: string | null, gone = false) {
      const next = typeof id === 'string' && LAYOUT_ID.test(id) ? id : null;
      if (next === at()) return;
      layout = next; inherited.clear();
      watch.forEach(fn => { try { fn(next, gone) } catch { /* the others still follow */ } });
      // the chart frames of this page follow (they read this page's layout, app/drawings.ts)
      try { document.querySelectorAll('iframe').forEach(f => f.contentWindow?.postMessage({ type:SCOPE_MESSAGE, layout:next, gone }, location.origin)) } catch { /* no frames */ }
    },
    onChange(fn: ScopeWatch) { watch.add(fn); return () => { watch.delete(fn) } },
    inherit(t: string, s: string, yes: boolean) { yes ? inherited.add(`${t}/${s}`) : inherited.delete(`${t}/${s}`) },
    /** whether this page shows the set from those kept without a layout */
    isInherited: (t: string, s: string) => inherited.has(`${t}/${s}`),
    /** whether an alert's drawing reference reads a set this page shows: one naming the open layout, or one naming none
        while no layout is open or the layout shows that set from the sets kept without a layout */
    reads(ticker: string, ref: { set_id: string; layout_id?: string }) {
      const lay = at();
      return ref.layout_id ? ref.layout_id === lay : lay === null || inherited.has(`${ticker}/${ref.set_id}`);
    },
    /** whether removing the drawing on this page deletes the alert (the server's rule, apps/edge-bff/app/alerts.py
        delete_orphans): one naming the open layout; one naming none only while no layout is open (UD502 B: a layout's
        save leaves it on the set kept without a layout) */
    removes(ref: { layout_id?: string }) {
      const lay = at();
      return ref.layout_id ? ref.layout_id === lay : lay === null;
    },
    /** every change still waiting is written (Make a copy copies what the account holds) */
    flush: () => flusher(),
    flushWith(fn: () => Promise<void>) { flusher = fn }
  };
})();

interface ServerSet { ticker: string; set_id: string; drawings: unknown[]; revision: number; layout_id?: string | null; inherited?: boolean }
const listPath = (ticker: string, layout: string | null) => `?ticker=${encodeURIComponent(ticker)}${scoped(layout, '&')}`;
export const drawingsApi = {
  /** the opening ticker's sets, asked before the chart is there (main.ts askEarly) */
  prime: (ticker: string, layout: string | null) => { if (TICKER.test(ticker)) call.prime(listPath(ticker, layout)) },
  list: (ticker: string, layout: string | null = null) => call<{ sets: ServerSet[] }>('GET', listPath(ticker, layout)),
  put: (ticker: string, setId: string, drawings: unknown[], revision?: number | null, layout: string | null = null) =>
    call<ServerSet>('PUT', `/${ticker}/${setId}${scoped(layout, '?')}`, { drawings, ...(revision ? { revision } : {}) }),
  remove: (ticker: string, setId: string, layout: string | null = null) => call<void>('DELETE', `/${ticker}/${setId}${scoped(layout, '?')}`)
};

type Unsent = Map<string, { json: string; timer: any; local: string }>;
/* the changes no build of this page has sent yet. The account ended or changed (a 401, the 'cleared' broadcast): they are
   dropped, never stamped or sent. One listener for the module: one of each build kept every ended build in memory (ERRORS M1091) */
const unsent = new Set<Unsent>();
onReset(() => { unsent.forEach(waiting => { waiting.forEach(p => clearTimeout(p.timer)); waiting.clear() }); unsent.clear() });

/** keeps the stored text of every set in step with the account: load (with the one-time move of this browser's set), save
    (a short pause after the last change, then one write), remove; `say` reports a refusal in a plain sentence. RF36: the
    sets are the open layout's (drawingScope); setLayout moves to another, `taken` hears a layout's first save or removal of
    a set it showed from those kept without a layout: the set is the layout's own now, and the alerts made before RF36 on it
    stay on the kept set (UD502 B; apps/edge-bff/app/drawing_sets.py take), so their marks leave this layout */
export function accountDrawings(say: (text: string, error?: boolean) => void, SAVE_MS = 400, taken: (t: string, s: string) => void = () => {}) {
  // per ticker: its sets, null (unreachable), 'gone' (the open layout was deleted elsewhere), or the plan's refusal
  const lists = new Map<string, Promise<Map<string, ServerSet> | LayoutApiError | 'gone' | null>>();
  let locked = false;                                                        // the plan refused the drawings
  let said = false;                                                          // and its words were shown (once)
  let layout = drawingScope.layout(), gen = 0;                               // RF36: the layout; gen moves with it
  let goneSaid = false;
  const rev = new Map<string, number | null>();                              // `${ticker}/${set}` -> the revision held
  const last = new Map<string, string>();                                    // the text the account holds
  const shownInherited = new Set<string>();                                  // RF36: sets the layout shows from those without one
  const pending: Unsent = new Map();
  let warned = false;
  const k = (t: string, s: string) => `${t}/${s}`;
  const fits = (t: string, s: string) => TICKER.test(t) && SET_ID.test(s);
  const gone = (e: unknown) => e instanceof LayoutApiError && e.status === 404 && e.field === 'layout';
  const inherits = (t: string, s: string, yes: boolean) => { yes ? shownInherited.add(k(t, s)) : shownInherited.delete(k(t, s)); drawingScope.inherit(t, s, yes) };
  /* the open layout was deleted on another device or tab: nothing drawn now can be kept (in no layout), said once */
  const layoutGone = () => {
    if (goneSaid) return; goneSaid = true;
    say('This layout was deleted on another device or tab, so drawings made now are not saved. Open a layout, or use Save layout to keep this chart.', true);
  };
  const listOf = (t: string) => {
    let p = lists.get(t);
    if (!p) {
      p = drawingsApi.list(t, layout).then(r => new Map(r.sets.map(x => [x.set_id, x])),
        (e: unknown) => gone(e) ? 'gone' as const : e instanceof LayoutApiError && e.access ? e : null);
      lists.set(t, p);
    }
    return p;
  };
  const unreachable = () => {
    if (warned) return; warned = true;
    say('Your drawings could not be saved to your EDGE account just now: they are kept in this browser and move to the account when it can be reached.', true);
  };
  /* the plan's refusal: nothing of the drawings stays in this browser for it; its own words are said once, when the
     person draws (`quiet`: the read of a chart that opens, which the person did not ask for, says nothing) */
  const refused = (e: LayoutApiError, local?: string, quiet = false) => {
    if (local && !foreign(local)) store.remove(local);
    locked = true;
    if (quiet || said) return; said = true;
    say(e.message, true);
  };
  primeToken();

  /** the stored text of a set; `local` is this browser's key for it (kept, or moved to the account once) */
  async function load(t: string, s: string, local: string): Promise<string> {
    const here = store.get(local);
    if (!fits(t, s)) return here || '[]';
    const g = gen, sets = await listOf(t);
    if (g !== gen) return '[]';                                              // another layout since: its own read follows
    if (sets === 'gone') { layoutGone(); return '[]' }
    // Phase 1: the page's identity (owner:<owner key> once the session carries it, else the login), as the stamps hold
    const who = await edge.session().then(() => edge.identity, () => edge.identity);
    const mine = ownCopy(here, who);
    // M468: a copy that is not this login's is dropped, except one stamped with its owner, which waits for that owner
    // (C3-6's remainder: an account's unsynced drawings outlive its session ending into a visitor; shared/edge-session.ts)
    if (here !== null && mine === null && !stampedCopy(here)) store.remove(local);
    if (sets instanceof LayoutApiError) { refused(sets, local, true); return '[]' }
    if (!sets) { unreachable(); return mine ? JSON.stringify(mine) : '[]' }
    const got = sets.get(s);
    inherits(t, s, !!got?.inherited);
    rev.set(k(t, s), got ? got.revision : null);
    let text = got ? JSON.stringify(got.drawings) : '[]';
    last.set(k(t, s), text);
    if (mine && !mine.length) store.remove(local);
    if (mine && mine.length) {
      // the one-time move: this browser's drawings join the account's (a drawing the account has is kept as it is there)
      const ids = new Set((got?.drawings || []).map((d: any) => d && d.id).filter(Boolean));
      const merged = [...(got?.drawings || []), ...mine.filter((d: any) => !(d && d.id && ids.has(d.id)))];
      if (merged.length !== (got?.drawings || []).length) {
        text = JSON.stringify(merged);
        if (await write(t, s, text)) store.remove(local);
      } else store.remove(local);
    }
    return text;
  }

  /** one write of the set's current text; a revision another tab moved on is read again and the write repeated once
      (the newest change on screen wins); true when the account holds it, 'refused' when the plan refused it */
  async function write(t: string, s: string, text: string, again = true): Promise<boolean | 'refused'> {
    const key = k(t, s), g = gen, lay = layout;
    if (last.get(key) === text) return true;
    try {
      const r = await drawingsApi.put(t, s, JSON.parse(text), rev.get(key), lay);
      if (g !== gen) return true;                                            // another layout since: its caches are its own
      rev.set(key, r.revision); last.set(key, text);
      if (shownInherited.has(key)) { inherits(t, s, false); taken(t, s) }   // the layout's own now (UD502 B: its older alerts stay)
      return true;
    } catch (e: any) {
      if (gone(e)) { layoutGone(); return false }
      if (e instanceof LayoutApiError && again && (e.status === 409 || e.status === 404)) {
        const fresh = await drawingsApi.list(t, lay).then(r => r.sets.find(x => x.set_id === s) || null, () => undefined);
        if (g !== gen) return false;
        if (fresh !== undefined) { rev.set(key, fresh ? fresh.revision : null); inherits(t, s, !!fresh?.inherited); last.delete(key); return write(t, s, text, false) }
      }
      if (e instanceof LayoutApiError && e.access) { refused(e); return 'refused' }
      if (e instanceof LayoutApiError && e.status === 422) say(e.message, true);
      else if (e instanceof LayoutApiError && (e.status === 0 || e.status >= 500)) unreachable();
      else say(e?.message || 'Your drawings could not be saved. Try again in a minute.', true);
      return false;
    }
  }

  /** one change written now: kept in this browser if the account is away (and the layout still exists) */
  async function send(t: string, s: string, text: string, local: string) {
    const sets = await listOf(t);
    if (sets === 'gone') { layoutGone(); return }
    if (sets instanceof LayoutApiError) { refused(sets, local); return }
    if (!sets) { keepCopy(local, text); unreachable(); return }
    const wrote = await write(t, s, text);
    if (wrote === 'refused') store.remove(local);
    else if (!wrote && !goneSaid) keepCopy(local, text);       // not lost: moves to the account on the next load
  }

  /** a change: written a moment after the last one (a drag sends many); kept in this browser if the account is away */
  function save(t: string, s: string, text: string, local: string) {
    if (!fits(t, s)) { if (!foreign(local)) store.set(local, text); return }
    const key = k(t, s), was = pending.get(key);
    if (was) clearTimeout(was.timer);
    const timer = setTimeout(() => { pending.delete(key); if (!pending.size) unsent.delete(pending); send(t, s, text, local) }, SAVE_MS);
    unsent.add(pending);
    pending.set(key, { json:text, timer, local });
  }

  /** every change still waiting, written now (resolves when the account holds them, or they are kept in this browser) */
  async function flush() {
    const was = [...pending.entries()];
    was.forEach(([, p]) => clearTimeout(p.timer)); pending.clear();
    await Promise.all(was.map(([key, p]) => { const [t, s] = key.split('/'); return send(t, s, p.json, p.local) }));
  }

  /** RF36: the sets of another layout from now on. Changes still waiting go to the layout they were made in first,
      unless it was deleted (`gone`: its drawings went with it). */
  async function setLayout(next: string | null, wasGone: boolean) {
    if (wasGone) { pending.forEach(p => clearTimeout(p.timer)); pending.clear() }
    else await flush();
    gen++; layout = next; lists.clear(); rev.clear(); last.clear(); shownInherited.clear(); goneSaid = false;
  }

  /** a pane removed by the user: its set leaves the account (Undo puts it back through save) */
  async function remove(t: string, s: string) {
    const key = k(t, s), was = pending.get(key);
    if (was) { clearTimeout(was.timer); pending.delete(key) }
    if (!fits(t, s) || rev.get(key) == null) return;
    const g = gen, wasInherited = shownInherited.has(key);
    try { await drawingsApi.remove(t, s, layout) } catch { /* already gone */ }
    if (g !== gen) return;
    rev.set(key, null); last.delete(key); inherits(t, s, false);
    if (wasInherited && layout) taken(t, s);                                // a kept empty set: the layout's own now
  }

  /* a change still waiting as the page goes away is sent then (keepalive; a set over the browser's 64 KB keepalive limit
     stays in this browser and moves on the next load) */
  window.addEventListener('pagehide', () => pending.forEach(({ json, timer, local }, key) => {
    clearTimeout(timer);
    if (locked || goneSaid) return;                          // the plan refused the drawings, or the layout is gone
    const [t, s] = key.split('/'), r = rev.get(key);
    if (json.length < 60000) sendOnLeave(`${BASE}/${t}/${s}${scoped(layout, '?')}`, 'PUT', { drawings:JSON.parse(json), ...(r ? { revision:r } : {}) });
    keepCopy(local, json);
  }));

  return { load, save, remove, flush, setLayout, flushNow: () => { flush() } };
}
