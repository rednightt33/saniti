/* The issuer logos beside the tickers (src/logos.ts; the user 2026-12-06: "tambahkan company logo di screener dan
   backtest"): a ticker cell draws the Terminal's logo when the list has the ticker and its monogram when it does not, a
   ticker is markup-safe in both, and the live API reads the shared list (shared/issuer-logos.ts) and gives no logo when
   the read is refused (a plan without the Terminal). */
import { afterEach, describe, expect, it, vi } from 'vitest';
import { logo, mono, setLogos } from '../src/logos.ts';
import { tickerTd } from '../src/results/list.ts';
import { liveApi } from '../src/api/live.ts';
import { issuerLogoSrc, LOGO_KEY } from '../../shared/issuer-logos.ts';

afterEach(() => { setLogos({}, null); vi.unstubAllGlobals() });

describe('a ticker cell (logos.ts, results/list.ts tickerTd)', () => {
  it('draws the logo when the list has the ticker, the monogram when it does not', () => {
    setLogos({ BBCA:'abc123def456' }, issuerLogoSrc);
    const has = tickerTd({ tk:'BBCA', dist:[] }), none = tickerTd({ tk:'GOTO', dist:[] });
    expect(has).toBe('<td class="l"><img class="slg" src="/api/terminal/v1/logo/BBCA?v=abc123def456" alt="" width="18" height="18" data-lg="BBCA"><b>BBCA</b></td>');
    expect(none).toBe(`<td class="l">${mono('GOTO')}<b>GOTO</b></td>`);
    expect(none).toContain('<span class="slg" style="width:18px;height:18px" aria-hidden="true" data-lg="GOTO">G</span>');
    expect(none).not.toContain('<img');
  });
  it('names its ticker apart from data-t, by which the signal table finds its rows (signals.ts portTable)', () => {
    setLogos({ BBCA:'v1' }, issuerLogoSrc);
    for (const html of [logo('BBCA'), mono('GOTO'), tickerTd({ tk:'BBCA', dist:[] })]) expect(html).not.toMatch(/\sdata-t=/);
  });
  it('draws monograms only while no list is read (the example, a plan without the Terminal, the test builds)', () => {
    setLogos({}, null);
    expect(logo('BBCA')).toBe(mono('BBCA'));
    setLogos({ BBCA:'abc' }, null);                           // a list without image URLs: still no image
    expect(logo('BBCA')).toBe(mono('BBCA'));
  });
  it('keeps the distortion badges after the ticker and the size asked for', () => {
    setLogos({ BBCA:'v1' }, issuerLogoSrc);
    const td = tickerTd({ tk:'BBCA', dist:[{ kind:'anomaly', date:'2024-01-02' }] });
    expect(td.indexOf('<img')).toBeLessThan(td.indexOf('<b>BBCA</b>'));
    expect(td.indexOf('<b>BBCA</b>')).toBeLessThan(td.indexOf('Price anomaly'));
    expect(logo('BBCA', 16)).toContain('width="16" height="16"');
    expect(mono('GOTO', 16)).toContain('width:16px;height:16px');
  });
  it('writes a ticker with markup as text in the image, the monogram and the cell', () => {
    const bad = '"\'><img src=x onerror=alert(1)>';
    setLogos({ [bad]:'v"1' }, issuerLogoSrc);
    for (const html of [logo(bad), mono(bad), tickerTd({ tk:bad, dist:[] })]) expect(html).not.toMatch(/<img src=x|onerror=alert\(1\)>|"'>/);
    expect(mono(bad)).toContain('>&quot;</span>');
  });
});

describe('the live API\'s logo list (api/live.ts)', () => {
  const noStorage = () => vi.stubGlobal('localStorage', { getItem:() => null, setItem:() => undefined });
  it('the images are the Terminal\'s route on this origin', () => {
    const api = liveApi({ cache:{ get:async () => null, put:async () => {} } });
    expect(api.logoSrc!('BBCA', 'v1')).toBe('/api/terminal/v1/logo/BBCA?v=v1');
  });
  it('a refused reference read (a plan without the Terminal) is no logo, and nothing else is asked', async () => {
    noStorage();
    const urls: string[] = [];
    vi.stubGlobal('fetch', async (url: string) => { urls.push(url); return Response.json({ error:{ code:'CAPABILITY_REQUIRED', message:'The Terminal is not in your plan.' } }, { status:403 }) });
    await expect(liveApi({ cache:{ get:async () => null, put:async () => {} } }).logos!()).resolves.toEqual({});
    expect(urls).toEqual(['/api/terminal/v1/reference/logos']);
  });
  it('reads the reference file the Terminal answers into ticker → version, under the shared key', async () => {
    const kept: Record<string, string> = {};
    vi.stubGlobal('localStorage', { getItem:(k: string) => kept[k] ?? null, setItem:(k: string, v: string) => { kept[k] = v } });
    const doc = { columns:['ticker', 'sha256'], ticker:['BBCA', 'BBRI'], sha256:['a'.repeat(64), null] };
    vi.stubGlobal('fetch', async (url: string) => url === '/api/terminal/v1/reference/logos'
      ? Response.json({ url:'https://bucket.t3.storageapi.dev/logos.json', sha256:null })
      : new Response(JSON.stringify(doc), { status:200 }));
    await expect(liveApi({ cache:{ get:async () => null, put:async () => {} } }).logos!()).resolves.toEqual({ BBCA:'a'.repeat(12) });
    expect(JSON.parse(kept[LOGO_KEY]).map).toEqual({ BBCA:'a'.repeat(12) });
  });
});
