/* WORKSPACE-TABS (the user 2026-12-10: "cache logo ikut dikerjakan"): shared/reference-file.ts reads a reference file by
   its announced sha256 from the Terminal's IndexedDB file cache, else downloads, checks and stores it. These tests hold:
   - the two writers of 'terminal-files' (rack.ts fileCache, reference-file.ts refCache) keep one database, one store and
     one record format, so neither reads the other's records wrongly (the code of both is compared, names aside);
   - a stored copy of the announced file is used without a download, under any URL (the presigned URL changes on every
     answer);
   - a stored copy that differs is not used; a download that differs throws and is never stored;
   - an answer without a sha256 and size is downloaded and never stored;
   - issuer-logos reads through it: screener/tests/page/logos.test.ts. */
import { afterEach, describe, expect, it, vi } from 'vitest';
import { CACHE_DB, CACHE_STORE, CACHE_VERSION, CACHE_LIMIT } from '../../src/data/rack';
import { readReferenceBytes, referenceJson, referenceRows, REF_CACHE_LIMIT, REF_DB, REF_DB_VERSION, REF_STORE, sha256Hex, type RefCache } from '../../../shared/reference-file';
import rackSource from '../../src/data/rack.ts?raw';
import sharedSource from '../../../shared/reference-file.ts?raw';

const gz = async (doc: unknown) => new Uint8Array(await new Response(new Blob([JSON.stringify(doc)]).stream().pipeThrough(new CompressionStream('gzip'))).arrayBuffer());
const memory = () => { const m = new Map<string, Uint8Array>(); const c: RefCache & { m: typeof m } = { m, get:async s => m.get(s) ?? null, put:async (s, b) => { m.set(s, b) } }; return c };
const serve = (bytes: Uint8Array) => { const urls: string[] = []; vi.stubGlobal('fetch', async (u: string) => { urls.push(u); return new Response(bytes as Uint8Array<ArrayBuffer>) }); return urls };
afterEach(() => vi.unstubAllGlobals());

describe('one cache, one format (rack.ts and reference-file.ts)', () => {
  it('names the same database, version, store and size limit', () => {
    expect([REF_DB, REF_DB_VERSION, REF_STORE, REF_CACHE_LIMIT]).toEqual([CACHE_DB, CACHE_VERSION, CACHE_STORE, CACHE_LIMIT]);
  });
  it('opens, reads and writes the records the way rack.ts does (the code of both, names aside)', () => {
    const body = (s: string, start: string) => { const a = s.indexOf(start);
      return s.slice(a, s.indexOf('\n}\n', a)).replace(/CACHE_DB|REF_DB(?!_)/g, 'DB').replace(/CACHE_VERSION|REF_DB_VERSION/g, 'VER')
        .replace(/CACHE_STORE|REF_STORE/g, 'STORE').replace(/CACHE_LIMIT|REF_CACHE_LIMIT/g, 'LIMIT').replace(/FileCache|RefCache/g, 'C')
        .replace(/fileCache|refCache/g, 'f').replace(/\/\/[^\n]*|\/\*[\s\S]*?\*\//g, '').replace(/\s+/g, ' ').replace(/\s*([{}();,:=<>|&?!+])\s*/g, '$1') };
    expect(body(sharedSource, 'export function refCache')).toBe(body(rackSource, 'export function fileCache'));
  });
});

describe('readReferenceBytes', () => {
  it('uses the stored copy of the announced file, whatever the URL', async () => {
    const bytes = await gz({ columns:['ticker'], ticker:['BBCA'] }), sha = await sha256Hex(bytes), cache = memory();
    cache.m.set(sha, bytes);
    const urls = serve(new Uint8Array([1]));
    expect(await readReferenceBytes({ url:'https://b.example/ref/x?X-Amz-Date=1', sha256:sha, bytes:bytes.byteLength }, cache)).toEqual(bytes);
    expect(urls).toEqual([]);
  });
  it('downloads, checks and stores a file not yet stored; the next read of another URL asks nothing', async () => {
    const bytes = await gz({ columns:['ticker'], ticker:['TLKM'] }), sha = await sha256Hex(bytes), cache = memory();
    const urls = serve(bytes);
    await readReferenceBytes({ url:'https://b.example/ref/x?X-Amz-Date=1', sha256:sha.toUpperCase(), bytes:bytes.byteLength }, cache);
    expect(cache.m.get(sha)).toEqual(bytes);
    await readReferenceBytes({ url:'https://b.example/ref/x?X-Amz-Date=2', sha256:sha, bytes:bytes.byteLength }, cache);
    expect(urls).toEqual(['https://b.example/ref/x?X-Amz-Date=1']);
  });
  it('does not use a stored copy that differs, and throws on a download that differs without storing it', async () => {
    const bytes = await gz({ columns:['ticker'], ticker:['ASII'] }), sha = await sha256Hex(bytes), cache = memory();
    const other = bytes.slice(); other[other.length - 3] ^= 0xff;
    cache.m.set(sha, other);
    serve(bytes);
    expect(await readReferenceBytes({ url:'u1', sha256:sha, bytes:bytes.byteLength }, cache)).toEqual(bytes);
    const fresh = memory(); serve(other);
    await expect(readReferenceBytes({ url:'u2', sha256:sha, bytes:bytes.byteLength }, fresh)).rejects.toThrow(/not the announced/);
    expect(fresh.m.size).toBe(0);
  });
  it('reads an answer without a sha256 and size as it comes and never stores it', async () => {
    const bytes = await gz({ columns:['ticker'], ticker:['GOTO'] }), cache = memory();
    serve(bytes);
    expect(await readReferenceBytes({ url:'u', sha256:null, bytes:null }, cache)).toEqual(bytes);
    expect(cache.m.size).toBe(0);
  });
  it('sends the session only to this origin\'s relayed copy, never to the bucket', async () => {
    const seen: RequestCredentials[] = [];
    vi.stubGlobal('fetch', async (_u: string, o: RequestInit) => { seen.push(o.credentials!); return new Response(new Uint8Array([123, 125])) });
    await readReferenceBytes({ url:'/api/terminal/v1/reference/tickers/cut?sha256=x' }, null);
    await readReferenceBytes({ url:'https://bucket.example/ref/tickers' }, null);
    expect(seen).toEqual(['same-origin', 'omit']);
  });
});

describe('the documents', () => {
  it('inflates gzip JSON and reads plain JSON', async () => {
    expect(await referenceJson(await gz({ a:1 }))).toEqual({ a:1 });
    expect(await referenceJson(new TextEncoder().encode('{"b":2}'))).toEqual({ b:2 });
  });
  it('turns a columnar document into rows, as the Terminal\'s rowsOf', () => {
    expect(referenceRows({ columns:['ticker', 'name'], ticker:['BBCA', 'TLKM'], name:['Bank', 'Telkom'] })).toEqual([{ ticker:'BBCA', name:'Bank' }, { ticker:'TLKM', name:'Telkom' }]);
    expect(referenceRows({ ticker:['X'] })).toEqual([]);
    expect(referenceRows(null)).toEqual([]);
  });
});
