/* The issuer logos beside the tickers (src/logos.ts; the user 2026-12-06: "tambahkan company logo di screener dan
   backtest"): the results table's Symbol cell draws the Terminal's logo when the list has the ticker and its monogram when
   it does not, the preview's head keeps the prototype's tile where there is no logo, a ticker is markup-safe everywhere,
   and the live API reads the shared list (shared/issuer-logos.ts) and gives no logo when the read is refused (a plan
   without the Terminal). */
import { afterEach, describe, expect, it, vi } from 'vitest';
import { headLogo, logo, mono, setLogos } from '../../src/logos.ts';
import { symbolTd } from '../../src/results.ts';
import { liveApi } from '../../src/api/live.ts';
import type { Row } from '../../src/state.ts';
import { issuerLogoSrc, LOGO_KEY } from '../../../shared/issuer-logos.ts';

const row = (ticker: string, over: Partial<Row> = {}): Row => ({ ticker, name:ticker + ' Tbk', sector:'Financials', industry:'Banks', last:1000, chg_1d_pct:1.5, adv20_idr:2e9, market_cap:null,
  status:'match', met:1, need:1, remarks:[], cells:[], stale:false, last_bar_date:'2026-10-27', ...over });

afterEach(() => { setLogos({}, null); vi.unstubAllGlobals() });

describe('the Symbol cell (results.ts symbolTd, logos.ts)', () => {
  it('draws the logo when the list has the ticker, the monogram when it does not', () => {
    setLogos({ BBCA:'abc123def456' }, issuerLogoSrc);
    expect(symbolTd(row('BBCA'), 1)).toBe('<td class="l"><img class="slg" src="/api/terminal/v1/logo/BBCA?v=abc123def456" alt="" width="18" height="18" data-lg="BBCA"><span class="sym">BBCA</span></td>');
    const none = symbolTd(row('GOTO'), 1);
    expect(none).toBe(`<td class="l">${mono('GOTO')}<span class="sym">GOTO</span></td>`);
    expect(none).toContain('<span class="slg" style="width:18px;height:18px" aria-hidden="true" data-lg="GOTO">G</span>');
    expect(none).not.toContain('<img');
  });
  it('draws monograms only while no list is read (the example, a plan without the Terminal, the test builds)', () => {
    expect(symbolTd(row('BBCA'), 1)).toContain(mono('BBCA'));
    setLogos({ BBCA:'abc' }, null);                           // a list without image URLs: still no image
    expect(logo('BBCA')).toBe(mono('BBCA'));
  });
  it('keeps the remarks badge and the near-miss dot after the ticker', () => {
    setLogos({ BUKA:'v1' }, issuerLogoSrc);
    const td = symbolTd(row('BUKA', { status:'near', met:1, remarks:[{ code:'STALE', last_bar_date:'2026-10-20' }] as Row['remarks'] }), 2);
    expect(td.indexOf('<img')).toBeLessThan(td.indexOf('<span class="sym">BUKA</span>'));
    expect(td.indexOf('<span class="sym">BUKA</span>')).toBeLessThan(td.indexOf('class="rmark"'));
    expect(td).toContain('Near miss: 1 of 2 conditions met');
  });
  it('the preview head keeps the prototype\'s tile where there is no logo, and takes the logo where there is one', () => {
    expect(headLogo('GOTO')).toMatch(/^<span class="logo" style="--h:\d+" aria-hidden="true" data-lg="GOTO">GO<\/span>$/);
    setLogos({ GOTO:'v2' }, issuerLogoSrc);
    expect(headLogo('GOTO')).toBe('<img class="slg pvlg" src="/api/terminal/v1/logo/GOTO?v=v2" alt="" width="36" height="36" data-lg="GOTO">');
  });
  it('writes a ticker with markup as text in the image, the monogram, the tile and the cell', () => {
    const bad = '"\'><img src=x onerror=alert(1)>';
    setLogos({ [bad]:'v"1' }, issuerLogoSrc);
    for (const html of [logo(bad), mono(bad), headLogo(bad), symbolTd(row(bad), 1)]) expect(html).not.toMatch(/<img src=x|onerror=alert\(1\)>|"'>/);
    setLogos({}, null);
    expect(headLogo(bad)).toContain('>&quot;&#39;</span>');
  });
});

describe('the live API\'s logo list (api/live.ts)', () => {
  const answer = (status: number, body: unknown) => async () => new Response(JSON.stringify(body), { status, headers:{ 'Content-Type':'application/json' } });
  it('the images are the Terminal\'s route on this origin', () => {
    expect(liveApi({ fetchImpl:answer(200, {}) }).logoSrc!('BBCA', 'v1')).toBe('/api/terminal/v1/logo/BBCA?v=v1');
  });
  it('a refused reference read (a plan without the Terminal) is no logo, and nothing else is asked', async () => {
    vi.stubGlobal('localStorage', { getItem:() => null, setItem:() => undefined });
    const urls: string[] = [];
    const f = async (url: RequestInfo | URL) => { urls.push(String(url)); return answer(403, { error:{ code:'CAPABILITY_REQUIRED', message:'The Terminal is not in your plan.' } })() };
    await expect(liveApi({ fetchImpl:f as typeof fetch }).logos!()).resolves.toEqual({});
    expect(urls).toEqual(['/api/terminal/v1/reference/logos']);
  });
  it('reads the reference file the Terminal answers into ticker → version, under the shared key', async () => {
    const kept: Record<string, string> = {};
    vi.stubGlobal('localStorage', { getItem:(k: string) => kept[k] ?? null, setItem:(k: string, v: string) => { kept[k] = v } });
    const doc = { columns:['ticker', 'sha256'], ticker:['BBCA', 'BBRI'], sha256:['b'.repeat(64), null] };
    vi.stubGlobal('fetch', async () => new Response(JSON.stringify(doc), { status:200 }));     // the bucket's file
    const f = answer(200, { url:'https://bucket.t3.storageapi.dev/logos.json', sha256:null });
    await expect(liveApi({ fetchImpl:f as typeof fetch }).logos!()).resolves.toEqual({ BBCA:'b'.repeat(12) });
    expect(JSON.parse(kept[LOGO_KEY]).map).toEqual({ BBCA:'b'.repeat(12) });
  });
});

describe('the shared logo list read by its content (shared/reference-file.ts, WORKSPACE-TABS 2026-12-10)', () => {
  it('reads the announced bytes, checks them, and refuses other bytes (monograms)', async () => {
    const { readIssuerLogos } = await import('../../../shared/issuer-logos.ts');
    const { sha256Hex } = await import('../../../shared/reference-file.ts');
    const doc = { ticker:['BBCA', 'GOTO'], sha256:['a'.repeat(64), ''] };
    const bytes = new Uint8Array(await new Response(new Blob([JSON.stringify(doc)]).stream().pipeThrough(new CompressionStream('gzip'))).arrayBuffer());
    const sha = await sha256Hex(bytes), urls: string[] = [];
    vi.stubGlobal('localStorage', { getItem:() => null, setItem:() => undefined });
    vi.stubGlobal('fetch', async (u: string) => { urls.push(u); return new Response(bytes) });
    expect(await readIssuerLogos(async () => ({ url:'https://b.example/ref/logos?sig=1', sha256:sha, bytes:bytes.byteLength }))).toEqual({ BBCA:'a'.repeat(12) });
    expect(urls).toEqual(['https://b.example/ref/logos?sig=1']);           // vitest has no IndexedDB: no cache, one download
    await expect(readIssuerLogos(async () => ({ url:'u', sha256:'b'.repeat(64), bytes:bytes.byteLength }))).rejects.toThrow(/not the announced/);
  });
});

describe("a workspace tab's logo (shared/issuer-logos.ts issuerLogoIcon, the user 2026-12-11: Terminal tabs only)", () => {
  it('reads only the list this browser holds, whatever its age, and never the network', async () => {
    const { cachedIssuerLogos } = await import('../../../shared/issuer-logos.ts');
    const reads: string[] = [];
    vi.stubGlobal('fetch', async (u: string) => { reads.push(u); return new Response('{}') });
    vi.stubGlobal('localStorage', { getItem:() => JSON.stringify({ at:0, map:{ BBCA:'abc' } }), setItem:() => undefined });
    expect(cachedIssuerLogos()).toEqual({ BBCA:'abc' });                     // a list older than LOGO_HOURS still serves an icon
    vi.stubGlobal('localStorage', { getItem:() => 'not json', setItem:() => undefined });
    expect(cachedIssuerLogos()).toEqual({});
    vi.stubGlobal('localStorage', { getItem:() => { throw new Error('blocked') }, setItem:() => undefined });
    expect(cachedIssuerLogos()).toEqual({});
    expect(reads).toEqual([]);
  });
  it('takes the version from a known list, asks nothing for a ticker the list leaves out, and the route alone without a list', async () => {
    const { issuerLogoIcon } = await import('../../../shared/issuer-logos.ts');
    const none = new Set<string>();
    expect(issuerLogoIcon('BBCA', { BBCA:'c07b5fe6b6b6' }, none)).toBe('/api/terminal/v1/logo/BBCA?v=c07b5fe6b6b6');
    expect(issuerLogoIcon('FR0098', { BBCA:'c07b5fe6b6b6' }, none)).toBeNull();      // a known list without it: no request
    expect(issuerLogoIcon('TLKM', {}, none)).toBe('/api/terminal/v1/logo/TLKM');        // no list held yet
    expect(issuerLogoIcon('TLKM', {}, new Set(['TLKM']))).toBeNull();                    // its image failed once on this page
    expect(issuerLogoIcon('A&B', {}, none)).toBe('/api/terminal/v1/logo/A%26B');
  });
});
