/* WORKSPACE-TABS (the user 2026-12-10: "cache logo ikut dikerjakan"): one reader of a published reference file (the ticker
   list, the issuer logos, the broker list, the fixed income list, later the macro and cross-asset lists) for the EDGE
   pages and the shell, by its content.

   Why: GET /api/terminal/v1/reference/<name> answers a presigned URL on the bucket that is signed anew on every call
   (X-Amz-Date differs), so the browser's own cache never holds it: measured on the beta 2026-12-10, the 39 KB logo list
   was downloaded again (0.55-0.7 s) by a page after the Terminal had already read the same bytes. The answer names the
   file's sha256 and size, so the bytes are kept by that sha256 in the Terminal's own IndexedDB file cache ('terminal-files',
   terminal/src/data/rack.ts fileCache): a file one page read is read by every other page and the shell from there, under
   whatever URL, and a new publication (a new sha256) is never hidden (PAGE_PERFORMANCE.md rule 6, "Cache by content").

   The cache is the Terminal's database, read and written in its record format ({sha, bytes, size, used}, the least
   recently used dropped above REF_CACHE_LIMIT); the pages outside the Terminal are built without terminal/ (Dockerfile),
   so the format is written here too, and terminal/tests/data/reference_file.test.ts fails when the two differ. Bytes are
   checked against the announced size and sha256 before use, from the network or the cache (rack.ts readVerified's rule);
   an answer without a valid sha256 and size is read as it comes and never stored. Every failure of the cache (no
   IndexedDB, a blocked open, a full store) only means a download. */

export const REF_DB = 'terminal-files';
export const REF_DB_VERSION = 1;
export const REF_STORE = 'files';
export const REF_CACHE_LIMIT = 50_000_000;

/** terminal-api's answer for a reference file: a presigned URL (or this origin's relayed copy) with its sha256 and size */
export interface RefAnswer { url: string; sha256?: string | null; bytes?: number | null }
export interface RefCache { get(sha: string): Promise<Uint8Array | null>; put(sha: string, bytes: Uint8Array): Promise<void> }

const idbReq = <T>(req: IDBRequest<T>) => new Promise<T>((ok, no) => { req.onsuccess = () => ok(req.result); req.onerror = () => no(req.error) });

/** the Terminal's file cache, opened lazily; `factory` is the browser's indexedDB (a test passes its own) */
export function refCache(factory: IDBFactory | undefined = globalThis.indexedDB, limit = REF_CACHE_LIMIT): RefCache {
  let db: Promise<IDBDatabase | null> | null = null;
  const open = (): Promise<IDBDatabase | null> => db ||= new Promise(ok => {
    let settled = false;
    const done = (d: IDBDatabase | null) => { if (!settled) { settled = true; ok(d) } else d?.close() };
    try {
      if (!factory) return done(null);
      const req = factory.open(REF_DB, REF_DB_VERSION);
      req.onupgradeneeded = () => req.result.createObjectStore(REF_STORE, { keyPath:'sha' }).createIndex('used', 'used');
      req.onsuccess = () => {
        const d = req.result;
        d.onversionchange = () => { d.close(); db = Promise.resolve(null) };
        done(d);
      };
      req.onerror = e => { e.preventDefault(); done(null) };
      req.onblocked = () => done(null);
    } catch { done(null) }
  });
  return {
    async get(sha) {
      const d = await open(); if (!d) return null;
      try {
        const store = d.transaction(REF_STORE, 'readwrite').objectStore(REF_STORE);
        const hit = await idbReq<any>(store.get(sha));
        if (!hit || !(hit.bytes instanceof ArrayBuffer)) return null;
        store.put({ ...hit, used:Date.now() });
        return new Uint8Array(hit.bytes);
      } catch { return null }
    },
    async put(sha, bytes) {
      const d = await open(); if (!d) return;
      try {
        const store = d.transaction(REF_STORE, 'readwrite').objectStore(REF_STORE);
        await idbReq(store.put({ sha, bytes:bytes.buffer.slice(bytes.byteOffset, bytes.byteOffset + bytes.byteLength), size:bytes.byteLength, used:Date.now() }));
        const all = await idbReq<any[]>(store.index('used').getAll());
        let total = all.reduce((t, r) => t + r.size, 0);
        for (const r of all) { if (total <= limit) break; if (r.sha === sha) continue; store.delete(r.sha); total -= r.size }
      } catch { /* a full or closed store only loses the cache */ }
    },
  };
}

export async function sha256Hex(bytes: Uint8Array): Promise<string> {
  const d = await crypto.subtle.digest('SHA-256', bytes as Uint8Array<ArrayBuffer>);
  return [...new Uint8Array(d)].map(b => b.toString(16).padStart(2, '0')).join('');
}

/** the announced sha256 in lower case, or null when the answer cannot be checked (no 64-hex sha256 or no size) */
export const announcedSha = (a: RefAnswer): string | null =>
  typeof a.sha256 === 'string' && /^[0-9a-f]{64}$/i.test(a.sha256) && Number.isSafeInteger(a.bytes) && (a.bytes as number) >= 0 ? a.sha256.toLowerCase() : null;

const canHash = () => typeof crypto !== 'undefined' && !!crypto.subtle;
const sameFile = async (bytes: Uint8Array, a: RefAnswer, sha: string) => bytes.byteLength === a.bytes && await sha256Hex(bytes) === sha;

/** this origin's relayed copy (a path) goes with the session cookie; a presigned bucket URL without any cookie (rack.ts) */
const credentialsFor = (url: string): RequestCredentials => url.startsWith('/') && !url.startsWith('//') ? 'same-origin' : 'omit';

/** The bytes of a reference file: from the cache when they are the announced file, else downloaded, checked, stored.
    An announced file whose bytes differ throws (never used, never stored); a file announced without a sha256 and size is
    downloaded and, when only a sha256 came, checked against it. */
export async function readReferenceBytes(a: RefAnswer, cache: RefCache | null = refCache()): Promise<Uint8Array> {
  // without WebCrypto (a page outside a secure context) nothing can be checked: the download is used as it comes, as the
  // logo list was before, and nothing is read from or written to the cache
  const sha = canHash() ? announcedSha(a) : null;
  if (sha && cache) {
    const hit = await cache.get(sha);
    if (hit && await sameFile(hit, a, sha)) return hit;   // a stored copy that differs is not used; the download replaces it
  }
  const r = await fetch(a.url, { credentials:credentialsFor(a.url) });
  if (!r.ok) throw new Error(`reference file: HTTP ${r.status}`);
  const bytes = new Uint8Array(await r.arrayBuffer());
  if (sha) {
    if (!await sameFile(bytes, a, sha)) throw new Error('reference file: not the announced bytes');
    if (cache) cache.put(sha, bytes);                      // not awaited: a failed store only loses the cache
  } else if (canHash() && typeof a.sha256 === 'string' && /^[0-9a-f]{64}$/i.test(a.sha256)
             && await sha256Hex(bytes) !== a.sha256.toLowerCase()) throw new Error('reference file: not the announced bytes');
  return bytes;
}

/** gzip JSON (the publisher's encoding) or plain JSON bytes → the document */
export async function referenceJson(bytes: Uint8Array): Promise<any> {
  const text = bytes[0] === 0x1f && bytes[1] === 0x8b
    ? await new Response(new Blob([bytes as Uint8Array<ArrayBuffer>]).stream().pipeThrough(new DecompressionStream('gzip'))).text()
    : new TextDecoder().decode(bytes);
  return JSON.parse(text);
}

/** a columnar reference document ({columns: [names], name: [values], ...}) as rows ({name: value}), the Terminal's rowsOf
    (terminal/src/data/worker.ts); a document without `columns` gives no rows */
export function referenceRows(doc: any): Record<string, any>[] {
  const cols: string[] = Array.isArray(doc?.columns) ? doc.columns.filter((c: unknown) => typeof c === 'string' && Array.isArray(doc[c])) : [];
  if (!cols.length) return [];
  const n = doc[cols[0]].length;
  return Array.from({ length:n }, (_, i) => Object.fromEntries(cols.map(c => [c, doc[c][i]])));
}
