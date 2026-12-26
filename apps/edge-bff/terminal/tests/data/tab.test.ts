/* WORKSPACE-TABS decision 2 (the user 2026-12-10): in an EDGE tab the Terminal opens on the tab's own ticker (?s=), a
   choice in one tab moves only that tab's address, and the shell is told the ticker; outside a tab, ml.symbol as before. */
import { afterEach, describe, expect, it, vi } from 'vitest';
import { followTab, symbolNow, tabSymbol, tellTab } from '../../src/app/tab';
import searchSource from '../../src/app/search.ts?raw';
import pickSource from '../../src/app/pick.ts?raw';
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
    expect(tabSymbol('?s=bbri')).toBe('BBRI');               // typed by hand (ERRORS M1106)
    for (const bad of ['?s=BB%20RI', '?s=' + 'A'.repeat(13), '?s=<x>']) expect(tabSymbol(bad)).toBeNull();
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
    // one door for another ticker (app/pick.ts, ERRORS M1086): stored and told to the tab before the page is built on it
    expect(searchSource).toMatch(/if\(r\) pickTicker\(r\[0\], SYMBOL\)/);
    expect(pickSource).toMatch(/store\.set\('ml\.symbol', ticker\); followTab\(ticker\);\n  going = ticker;\n  if \(build\?\.\(ticker, tf\)\) return;/);
    // the boot, the switch, and the timeframe buttons before the data (the class of the ticker's code: EXEC-CRYPTO-PAGES T2)
    expect(mainSource.match(/symbolNow\(\(\) => store\.get\('ml\.symbol'\)\)/g)).toHaveLength(3);
    expect(mainSource).not.toMatch(/=\s*store\.get\('ml\.symbol'\)/);
    expect(mainSource).toMatch(/tellTab\(M\.symbol, quoteOf\(M\), faceOf\(M\)\)/);
  });
});

/* UD194 (shape C6): the last close and the one before it, sent with the ticker; no read of its own */
import { quoteOf } from '../../src/app/tab';
describe("the tab's price: the last two daily closes the Terminal holds", () => {
  it('reads the daily sessions behind an intraday chart first, then the daily closes, then a daily chart\'s candles', () => {
    expect(quoteOf({ intraday:{ days:['2026-12-09', '2026-12-10'], daily:[{ c:100 }, { c:105 }] }, dailyClose:{ d:['x'], c:[1] } }))
      .toEqual({ d:'2026-12-10', c:105, pd:'2026-12-09', pc:100 });
    expect(quoteOf({ dailyClose:{ d:['2026-12-08', '2026-12-09', '2026-12-10'], c:[90, 95, 93] }, tf:'W' }))
      .toEqual({ d:'2026-12-10', c:93, pd:'2026-12-09', pc:95 });
    expect(quoteOf({ ohlc:[{ time:'2026-12-09', close:10 }, { time:'2026-12-10T00:00', close:11 }] }))
      .toEqual({ d:'2026-12-10', c:11, pd:'2026-12-09', pc:10 });
  });
  it('skips a session without a close, and sends nothing for a bond, a weekly candle list or one session', () => {
    expect(quoteOf({ dailyClose:{ d:['2026-12-08', '2026-12-09', '2026-12-10'], c:[90, NaN, 93] } })).toEqual({ d:'2026-12-10', c:93, pd:'2026-12-08', pc:90 });
    expect(quoteOf({ fixedIncome:{}, dailyClose:{ d:['2026-12-09', '2026-12-10'], c:[1, 2] } })).toBeNull();
    expect(quoteOf({ ohlc:[{ time:'2026-12-04', close:10 }, { time:'2026-12-11', close:11 }], tf:'W' })).toBeNull();
    expect(quoteOf({ dailyClose:{ d:['2026-12-10'], c:[93] } })).toBeNull();
  });
});
