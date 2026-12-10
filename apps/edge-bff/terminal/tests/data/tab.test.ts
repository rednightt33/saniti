/* WORKSPACE-TABS decision 2 (the user 2026-12-10): in an EDGE tab the Terminal opens on the tab's own ticker (?s=), a
   choice in one tab moves only that tab's address, and the shell is told the ticker; outside a tab, ml.symbol as before. */
import { afterEach, describe, expect, it, vi } from 'vitest';
import { followTab, symbolNow, tabSymbol, tellTab } from '../../src/app/tab';
import searchSource from '../../src/app/search.ts?raw';
import mainSource from '../../src/main.ts?raw';

const page = (href: string, framed = true) => {
  const sent: unknown[] = [], urls: string[] = [];
  const loc = new URL(href);
  const win: any = {};
  vi.stubGlobal('location', { get search() { return loc.search }, get href() { return loc.href }, origin:loc.origin });
  vi.stubGlobal('history', { state:null, replaceState:(_s: unknown, _t: string, u: string) => { urls.push(u); const n = new URL(u); loc.search = n.search } });
  vi.stubGlobal('window', win);
  vi.stubGlobal('parent', framed ? { postMessage:(m: unknown, o: string) => sent.push([m, o]) } : win);
  return { sent, urls };
};
afterEach(() => vi.unstubAllGlobals());

describe('the tab\'s own ticker', () => {
  it('reads s= when it is a ticker, else nothing', () => {
    expect(tabSymbol('?in=edge&s=BBRI')).toBe('BBRI');
    expect(tabSymbol('?in=edge')).toBeNull();
    for (const bad of ['?s=bbri', '?s=BB%20RI', '?s=' + 'A'.repeat(13), '?s=<x>']) expect(tabSymbol(bad)).toBeNull();
  });
  it('opens on the tab\'s ticker first, on ml.symbol outside a tab', () => {
    page('https://e.example/terminal-app/?in=edge&s=TLKM');
    expect(symbolNow(() => 'BBCA')).toBe('TLKM');
    page('https://e.example/terminal-app/?in=edge');
    expect(symbolNow(() => 'BBCA')).toBe('BBCA');
  });
});

describe('a choice in a tab', () => {
  it('moves the tab\'s address to the new ticker and tells the shell, this origin only', () => {
    const { sent, urls } = page('https://e.example/terminal-app/?in=edge&s=TLKM');
    followTab('ASII');
    expect(urls).toEqual(['https://e.example/terminal-app/?in=edge&s=ASII']);
    expect(tabSymbol()).toBe('ASII');
    expect(sent).toEqual([[{ source:'terminal', type:'symbol', symbol:'ASII' }, 'https://e.example']]);
  });
  it('leaves the address of a Terminal outside a tab alone', () => {
    const { sent, urls } = page('https://e.example/terminal-app/?in=edge');
    followTab('ASII');
    expect(urls).toEqual([]);
    expect(sent).toHaveLength(1);
  });
  it('tells nothing when not framed', () => {
    const { sent } = page('https://e.example/terminal-app/', false);
    tellTab('ASII');
    expect(sent).toEqual([]);
  });
  it('is what the search\'s choice, the boot and the timeframe switch use', () => {
    expect(searchSource).toMatch(/store\.set\('ml\.symbol', r\[0\]\); followTab\(r\[0\]\); location\.reload\(\)/);
    expect(mainSource.match(/symbolNow\(\(\) => store\.get\('ml\.symbol'\)\)/g)).toHaveLength(2);
    expect(mainSource).not.toMatch(/=\s*store\.get\('ml\.symbol'\)/);
    expect(mainSource).toMatch(/tellTab\(M\.symbol\)/);
  });
});
