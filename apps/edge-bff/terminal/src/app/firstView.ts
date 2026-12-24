/* ERRORS M1042, UD558 (the user 2026-12-24, two screenshots: "sekilas atau sekelibat akan terlihat page membuka seperti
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

/** how long the built chart waits for its last parts. Measured on the beta (2026-12-24, BULL 1D, 200 ms of delay): the
    drawings 70-120 ms, the events 130-190 ms, the broker rows of the averages 250-310 ms after the build. */
export const HOLD_MS = 600;
let holds: Promise<unknown>[] | null = [];               // null: the first view was shown (or the page waits for nothing)
const lasts: (() => unknown)[] = [];

export const viewPending = () => document.documentElement.classList.contains('view-pending');
/** the first view waits for `p` (settled either way); nothing to do once the page is shown or in a build in place */
export function holdView(p: Promise<unknown> | null | undefined): void { if (p && holds) holds.push(p.then(() => {}, () => {})) }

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

/** A redraw that an answer asks for (UD559 step 4). The answers of an opening come one after another (the insider rows, the
    brokers' classes, the recent broker years, the whole history) and each one drew the same parts again, for nobody: six
    rounds, 260-290 ms of the 600 between the built chart and the shown one (the beta's data, BULL 1D, 2026-12-24). While the
    page is not shown a part's newest redraw waits and runs once, when everything the view waits for is there, in the order
    asked; on a shown page it runs at once. `failed`: what the part says when its waiting redraw throws (ERRORS M419) */
const once = new Map<string, { fn: () => void; failed?: () => void }>();
export function drawOnce(part: string, fn: () => void, failed?: () => void): void {
  if (!holds) return fn();
  once.delete(part); once.set(part, { fn, failed });
}
function drawWaiting(): void {
  for (let n = 0; n < 5 && once.size; n++) {               // a redraw may ask for another part's
    const now = [...once]; once.clear();
    for (const [part, { fn, failed }] of now) { try { fn() } catch (e) { console.error(`Terminal: ${part} could not be drawn`, e); failed?.() } }
  }
}
/** `draw`, only while `el` shows (UD559 step 4: "panel yang tidak terlihat tidak ikut dibangun di awal"): asked on a part that
    has no box (a folded panel, the right panel on Watchlist or Alerts, a folded section) it is remembered and runs when the
    part gets one, whatever opened it: the observer reports it before the next paint */
export function seenOnly(el: Element, draw: () => void): () => void {
  let due = false;
  const run = () => { due = el.getClientRects().length === 0; if (!due) draw() };
  if (typeof ResizeObserver === 'function') new ResizeObserver(() => { if (due) run() }).observe(el);
  return run;
}

/** a look taken every `ms` at something no event reports (whether a series lives on the right axis, an axis' width): it is
    also taken as the last step before the page is shown, so what it corrects is right in the first picture */
const looks: (() => void)[] = [];
export function watchEvery(look: () => void, ms: number): number { if (holds) looks.push(look); return window.setInterval(look, ms) }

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
  const parts = async () => { while (holds?.length && !late) { const now = holds; holds = []; await Promise.race([Promise.all(now), cap]) } };
  await parts();
  drawWaiting(); await parts();                            // a redraw may compute in the worker, whose answer the view waits for
  while (lasts.length) { const fn = lasts.shift()!; try { await Promise.race([fn(), new Promise(done => setTimeout(done, 200))]) } catch (e) { console.error('Terminal: a last measure failed', e) } }
  await nextFrame();                                       // the range those measures gave the chart is known a frame later
  rested(); await parts();
  for (const look of looks.splice(0)) { try { look() } catch (e) { console.error('Terminal: a look at the chart failed', e) } }
  // what the last answers drew in the next frame (the events' rail, a chart's new size) is in the first picture
  await nextFrame(); await nextFrame();
  showView();
}
