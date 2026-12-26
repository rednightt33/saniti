/* ERRORS M1171 (the user 2026-12-26: "switcihg tabs, tambah tabs jadi lebh lama juga"): whether a person sees this page now, and
   when that changes. The browser says only whether its own tab is in front (document.visibilityState). A tab of EDGE that is
   not shown is a frame the shell puts away (`inert`, shared/workspace-tabs.ts) inside a document the browser calls visible, and
   every frame shares one thread: what a page does by a clock or a stream while nobody sees it is taken from the page that is
   seen. So whatever repeats asks here, not the document: it rests while the page is away and catches up when it is back.

   The frames around the page are read up to the top one: a chart of the multi-chart is a frame inside the Terminal's. */

const frames = (): Element[] => {
  const out: Element[] = [];
  try { for (let w: Window = window; w !== w.parent; w = w.parent) { const f = w.frameElement; if (!f) break; out.push(f) } } catch { /* another origin holds the page: only the browser's word counts */ }
  return out;
};
let around: Element[] | null = null;
const holders = () => around ??= typeof window === 'undefined' ? [] : frames();

/** whether the page is seen: the browser's tab in front, and no frame around it put away */
export function seen(): boolean {
  return typeof document === 'undefined' || document.visibilityState !== 'hidden' && !holders().some(f => f.hasAttribute('inert'));
}

const listeners = new Set<(on: boolean) => void>();
let was = true, watching = false;
function look() {
  const on = seen();
  if (on === was) return;
  was = on;
  for (const fn of [...listeners]) try { fn(on) } catch (e) { console.error('a page shown again or put away', e) }
}
/** `fn` at every change, with the new state; the state now is seen()'s. Returns the end of it */
export function onSeen(fn: (on: boolean) => void): () => void {
  if (!watching && typeof document !== 'undefined') {
    watching = true; was = seen();
    document.addEventListener('visibilitychange', look);
    if (typeof MutationObserver !== 'undefined') for (const f of holders()) new MutationObserver(look).observe(f, { attributes:true, attributeFilter:['inert'] });
  }
  listeners.add(fn);
  return () => { listeners.delete(fn) };
}

/** `fn` every `ms` while the page is seen; a turn that came due while it was away is taken once, when it is seen again. Returns
    the end of it */
export function everySeen(ms: number, fn: () => void): () => void {
  let due = false;
  const timer = setInterval(() => { if (seen()) fn(); else due = true }, ms);
  const off = onSeen(on => { if (on && due) { due = false; fn() } });
  return () => { clearInterval(timer); off() };
}
