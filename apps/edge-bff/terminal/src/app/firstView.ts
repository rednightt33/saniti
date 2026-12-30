/* ERRORS M1080, UD600 (the user 2026-12-24, two screenshots: "sekilas atau sekelibat akan terlihat page membuka seperti
   screenshot B"; "Bangun semuanya"; KNOWN SLOP KS-33, after M821 and M1007): the page is shown once, as the person left it.

   What a page of the Terminal looks like depends on what the person holds (M821), on what this browser and the account
   keep (a maximised chart, full screen, panel widths and folds, the last right panel, the chart type ...) and on what is
   drawn on the chart (the drawings, the events' rail, the averages over broker data). M821 and M1007 drew some of those
   parts early, each by a line of its own; a state nobody had listed was drawn as the shipped markup has it and corrected
   when the chart was built. So nothing is drawn early any more: <html class="view-pending"> (index.html) keeps everything
   but the loading ring unseen while the page is loaded AND built, each part by its own module at its real size, and the
   page is shown when it is complete. A new kept state needs no line here.

   `holdView` is for a part whose first picture comes from an answer that arrives after the build: the view waits for it,
   at most HOLD_MS after the build (a slow answer never keeps the candles back; the part then joins as it did before).
   A page built again in place (a timeframe switch, a new live candle) is shown at once: the chart was on the screen. */
import { mark } from './perf';
import { seen } from '../../../shared/seen';

/** how long the built chart waits for its last parts. Measured on the beta (2026-12-24, BULL 1D, 200 ms of delay): the
    drawings 70-120 ms, the events 130-190 ms, the broker rows of the averages 250-310 ms after the build. */
export const HOLD_MS = 600;
/** how long a complete picture waits for what is still computed beside the page (RF49: the chart first, a heavy indicator when its
    answer comes). Measured (2026-12-24, BULL 1D with Chart Patterns, on a slow machine): the scan ends about 100 ms after the
    parts the answers bring are drawn, so it is in the first picture; a longer one joins it */
export const BESIDE_MS = 150;
let holds: Promise<unknown>[] | null = [];               // null: the first view was shown (or the page waits for nothing)
let computing: Promise<unknown>[] = [];                  // what is computed beside the page: waited for too, but the parts the answers ask for are drawn meanwhile
const lasts: (() => unknown)[] = [];

/** the first view is still waited for: nothing drawn now is on the screen */
export const viewWaits = () => !!holds;
export const viewPending = () => document.documentElement.classList.contains('view-pending');
/** the first view waits for `p` (settled either way); nothing to do once the page is shown or in a build in place */
export function holdView(p: Promise<unknown> | null | undefined): void { if (p && holds) holds.push(p.then(() => {}, () => {})) }
/** `p` is computed in the worker (app/offCompute.ts) and needs nothing of the page while it runs: waited for BESIDE_MS at most,
    and only when what it computes is `seen` (an indicator switched off never keeps the page back) */
export function besideView(p: Promise<unknown>, seen: boolean): void { if (holds && seen) computing.push(p.then(() => {}, () => {})) }

/** `fn` (a measure on the drawn labels, a last fit) runs once everything that holds the view is there, before the page is
    shown; false when the page is on the screen already (a build in place), where the caller runs it at its own time */
export function beforeView(fn: () => unknown): boolean { if (!holds) return false; lasts.push(fn); return true }
/** `fn` once the page is on the screen (at once when it is): a dialog that opens with the page takes the focus, which a part
    that is not visible cannot */
const afters: (() => void)[] = [];
export function afterView(fn: () => void): void { if (viewPending()) afters.push(fn); else fn() }
/** the next drawn frame; a page the browser does not draw (a background tab) has none, so a timer ends the wait too */
export const nextFrame = () => new Promise<void>(done => { requestAnimationFrame(() => done()); setTimeout(done, 60) });

/** Work put off until the chart's view rests (the cumulative lines from the first visible candle, the indicators that follow
    the view; ERRORS M538, M1006): a timer started again by every move. Nobody moves a page that is not shown, so what waits
    is run as the last step before it is shown instead of redrawing it a moment later. */
const resting = new Map<unknown, () => void>();
export const restTimers = {
  set(fn: () => void, ms: number): unknown { const id: unknown = setTimeout(() => { resting.delete(id); fn() }, ms); if (holds) resting.set(id, fn); return id },
  clear(id: unknown): void { clearTimeout(id as number); resting.delete(id) },
};
function rested(): void {
  for (let n = 0; n < 3 && resting.size; n++) {
    const now = [...resting]; resting.clear();
    for (const [id, fn] of now) { clearTimeout(id as number); try { fn() } catch (e) { console.error('Terminal: a part that follows the view failed', e) } }
  }
}

/** A redraw that an answer asks for (UD601 step 4). The answers of an opening come one after another (the insider rows, the
    brokers' classes, the recent broker years, the whole history) and each one drew the same parts again, for nobody: six
    rounds, 260-290 ms of the 600 between the built chart and the shown one (the beta's data, BULL 1D, 2026-12-24). While the
    page is not shown a part's newest redraw waits and runs once, when everything the view waits for is there, in the order
    asked; on a shown page it runs at once. `failed`: what the part says when its waiting redraw throws (ERRORS M419) */
const once = new Map<string, { fn: () => void; failed?: () => void }>();
export function drawOnce(part: string, fn: () => void, failed?: () => void): void {
  if (!holds) return fn();
  once.delete(part); once.set(part, { fn, failed });
}
/* the parts of seenOnly that asked meanwhile: whether one shows is known when what stands above it is drawn, so they come after
   the others, from the top of the page down */
const placed = new Map<Element, () => void>();
const above = (a: Element, b: Element) => a === b ? 0 : a.compareDocumentPosition?.(b) & 4 ? -1 : 1;     // 4: b follows a
function drawWaiting(): void {
  for (let n = 0; n < 5 && (once.size || placed.size); n++) {               // a redraw may ask for another part's
    const now = [...once]; once.clear();
    for (const [part, { fn, failed }] of now) { try { fn() } catch (e) { console.error(`Terminal: ${part} could not be drawn`, e); failed?.() } }
    if (once.size) continue;
    const seen = [...placed].sort((a, b) => above(a[0], b[0])); placed.clear();
    for (const [, fn] of seen) { try { fn() } catch (e) { console.error('Terminal: a part of a panel could not be drawn', e) } }
  }
}
/** `fn` once the page is on the screen and painted (at once when it is): work for what the first picture does not show */
export function whenShown(fn: () => void): void { if (holds) afters.push(() => { void nextFrame().then(nextFrame).then(() => setTimeout(fn, 0)) }); else fn() }
/** a part whose picture is right without what still loads (the recent broker years without the earlier ones) says that it loads only
    when that takes longer than LATE_MS on the shown page; under that the words came and went, a flash of a tenth of a second */
export const LATE_MS = 600;
export function sayWhenLate(still: () => boolean, say: () => void): void { whenShown(() => setTimeout(() => { if (still()) say() }, LATE_MS)) }
/** `draw`, only while `el` shows (UD601 step 4: "panel yang tidak terlihat tidak ikut dibangun di awal"): asked on a part that
    has no box (a folded panel, the right panel on Watchlist or Alerts, a folded section) it is remembered and runs when the
    part gets one, whatever opened it: the observer reports it before the next paint. A part under the window's edge (further
    down a panel that scrolls) is drawn once the page is shown */
export function seenOnly(el: Element, draw: () => void): () => void {
  let due = false, below = false;
  const place = () => {
    due = el.getClientRects().length === 0;
    if (due || below) return;
    if (holds && el.getBoundingClientRect().top >= window.innerHeight) { below = true; whenShown(() => { below = false; run() }) } else draw();
  };
  const run = () => { if (holds) placed.set(el, place); else place() };
  if (typeof ResizeObserver === 'function') new ResizeObserver(() => { if (due) run() }).observe(el);
  return run;
}

/** `draw` once in the next frame however often it is asked (a panel that follows the chart's dates). The page is not shown before a
    drawing asked for that way is made, nor before what it asks for itself (the comparison's own data) */
export function nextFrameOnce(draw: () => void): () => void {
  let raf = 0, made: (() => void) | null = null;
  return () => {
    cancelAnimationFrame(raf);
    if (holds && !made) holdView(new Promise<void>(done => { made = done }));
    raf = requestAnimationFrame(() => { try { draw() } finally { made?.(); made = null } });
  };
}

/** `fn` completes what is not seen of a picture that is right without it (the broker years behind the recent ones): drawn with the
    first picture when that is not drawn yet, else once it is on the screen, never a second round of redraws before it */
let drawn = false;
export function joinView(fn: () => void): void { if (drawn) whenShown(fn); else fn() }

/** `fn` after the next frame is painted: the parts of a longer work each run between two frames, so a frame waits for one part at most. A page nobody sees gets no frames: its parts wait */
export const betweenFrames = (fn: () => void): void => { requestAnimationFrame(() => { setTimeout(fn, 0) }) };

/** a look taken every `ms`, while the page is seen (shared/seen.ts), at something no event reports (whether a series lives on
    the right axis, an axis' width): it is also taken as the last step before the page is shown, so what it corrects is right in the first picture */
const looks: (() => void)[] = [];
export function watchEvery(look: () => void, ms: number): number { if (holds) looks.push(look); return window.setInterval(() => { if (seen()) look() }, ms) }

/** the page is shown now, as it stands */
export function showView(): void {
  drawWaiting();                                           // what came during the last frames
  holds = null; resting.clear();                           // a timer still running runs at its time
  if (!viewPending()) return;
  document.documentElement.classList.remove('view-pending');
  document.querySelector('.ml-first')?.remove();
  mark('view shown');
  for (const fn of afters.splice(0)) { try { fn() } catch (e) { console.error('Terminal: a part that opens with the page failed', e) } }
}
/** the build ended: shown when every part that holds the view is there (a part may start another while it waits) */
export async function settleView(): Promise<void> {
  if (!holds) return showView();
  holdView(document.fonts?.ready);                         // a label is measured and drawn in its own font once
  let late = false;
  const cap = new Promise<void>(done => setTimeout(() => { late = true; done() }, HOLD_MS));
  const answers = async () => { while (holds?.length && !late) { const now = holds; holds = []; await Promise.race([Promise.all(now), cap]) } };
  /* the answers first, then what they ask to draw while the worker computes (measured on the beta's data with Chart Patterns on
     the chart: the page drew for 200 ms after the worker's answer instead of during it), whose answer may bring more */
  let enough: Promise<void> | null = null, tired = false;
  const parts = async () => {
    await answers(); drawWaiting(); drawn = true;
    enough ||= new Promise<void>(done => setTimeout(() => { tired = true; done() }, BESIDE_MS));
    while ((holds?.length || computing.length) && !late && !tired) { const now = computing; computing = []; await Promise.race([Promise.all(now), cap, enough]); await answers(); drawWaiting() }
  };
  await parts();
  while (lasts.length) { const fn = lasts.shift()!; try { await Promise.race([fn(), new Promise(done => setTimeout(done, 200))]) } catch (e) { console.error('Terminal: a last measure failed', e) } }
  await nextFrame();                                       // the range those measures gave the chart is known a frame later
  rested(); await parts();
  for (const look of looks.splice(0)) { try { look() } catch (e) { console.error('Terminal: a look at the chart failed', e) } }
  // what the last answers drew in the next frame (the events' rail, a chart's new size) is in the first picture, and what that
  // asked for in turn (a narrower price axis: another width, the opening dates again, the figures of those dates)
  await nextFrame(); await nextFrame();
  if (holds?.length || computing.length || once.size || placed.size || resting.size) { rested(); await parts(); await nextFrame() }
  showView();
}
