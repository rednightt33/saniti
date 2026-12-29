/* A file of the page beside its one script (shared/files-apart.mjs makes it): asked for once, however often it is needed; one that did not come is asked for again by the next that needs it. A page made as one file (the mockup of
   the Screener) puts what the file holds on the window itself, and nothing is asked for.
   `name` is a function: a file of its own that imports the list of all files knows the names of those before it alone, and reads no other. */
export interface Apart<T> { /** what it holds, once it is here */ now(): T | null; load(): Promise<T> }
export function apart<T>(name: () => string, as: string): Apart<T> {
  const held = () => (globalThis as unknown as Record<string, T | undefined>)[as]; let have: T | null = null, coming: Promise<T> | null = null;
  const ask = () => new Promise<T>((ok, no) => { const there = held(); if (there) return ok(there); const s = document.createElement('script'), fail = () => { s.remove(); no(new Error(as)) }; s.src = new URL(`assets/${name()}`, document.baseURI).href; s.onload = () => { const x = held(); x ? ok(x) : fail() }; s.onerror = fail; document.head.append(s) });
  return { now: () => have, load: () => coming ??= ask().then(x => have = x, e => { coming = null; throw e }) };
}
