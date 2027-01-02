/* A file of the page beside its one script (shared/files-apart.mjs makes it): asked for once, however often it is needed; one that did not come is asked for again by the next that needs it. A page made as one file (the mockup of
   the Screener) puts what the file holds on the window itself, and nothing is asked for.
   A page that stays open while a new version is put in place asks for a file of its own version, which is not there any more: asking again never helps, only the page opened again does, and `whenOld` says so (ERRORS M2084: "The menu could not be opened. Try again.", ten times over).
   `name` is a function: a file of its own that imports the list of all files knows the names of those before it alone, and reads no other. */
export interface Apart<T> { /** what it holds, once it is here */ now(): T | null; load(): Promise<T> }
let tell: (() => void) | null = null;
/** what the page says when a file of it is gone for good. It comes after the words of the press that needed the file, in their place */
export const whenOld = (say: () => void): void => { tell = say }, OLD = 'EDGE was updated while this page was open. Reload to go on.';
const gone = (src: string): void => { const stop = new AbortController(); fetch(src, { signal: stop.signal }).then(r => { stop.abort(); if (r.status === 404) tell?.() }).catch(() => undefined) };
export function apart<T>(name: () => string, as: string): Apart<T> {
  const held = () => (globalThis as unknown as Record<string, T | undefined>)[as]; let have: T | null = null, coming: Promise<T> | null = null;
  const ask = () => new Promise<T>((ok, no) => { const there = held(); if (there) return ok(there); const s = document.createElement('script'), fail = () => { s.remove(); no(new Error(as)) }; s.src = new URL(`assets/${name()}`, document.baseURI).href; s.onload = () => { const x = held(); x ? ok(x) : fail() }; s.onerror = () => { fail(); gone(s.src) }; document.head.append(s) });
  return { now: () => have, load: () => coming ??= ask().then(x => have = x, e => { coming = null; throw e }) };
}
