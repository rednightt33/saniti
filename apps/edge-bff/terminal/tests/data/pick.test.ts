/* UD604, ERRORS M1086 (the user 2026-12-24: "switching tickers di terminal lambat, lebih lambat dari sebelumnya"): the one door
   of another ticker (src/app/pick.ts). It builds the page in place; a reload is only the way back. */
import { beforeEach, describe, expect, it, vi } from 'vitest';

const kept = new Map<string, string>();
beforeEach(() => {
  vi.resetModules(); kept.clear();
  const url = new URL('https://e.example/terminal-app/?in=edge&s=BBRI');
  const w: any = { location:url, localStorage:{ getItem:(k: string) => kept.get(k) ?? null, setItem:(k: string, v: string) => { kept.set(k, v) }, removeItem:(k: string) => { kept.delete(k) } } };
  const history = { state:null, replaceState:(_s: any, _t: any, u: string) => { url.href = u } };
  Object.assign(globalThis, { window:w, location:url, localStorage:w.localStorage, history, parent:w });
});
const door = async () => {
  const { buildsPicks, pickDone, pickTicker } = await import('../../src/app/pick'), log: string[] = [];
  const reload = () => { log.push(`reload ${kept.get('ml.symbol')} ${location.search}`) };
  return { buildsPicks, pickDone, log, pick:(t: string, shown: string, tf: string | null = null) => pickTicker(t, shown, tf, reload) };
};

describe('another ticker', () => {
  it('is stored and in the address before it is built, in place, without a reload', async () => {
    const d = await door();
    d.buildsPicks((t, tf) => { d.log.push(`build ${t} ${tf} ${kept.get('ml.symbol')} ${location.search}`); return true });
    d.pick('BBCA', 'BBRI');
    d.pickDone();
    d.pick('TLKM', 'BBCA', 'W');                             // an alert's chart names its timeframe
    expect(d.log).toEqual(['build BBCA null BBCA ?in=edge&s=BBCA', 'build TLKM W TLKM ?in=edge&s=TLKM']);
    expect(kept.get('ml.tf')).toBeUndefined();               // the build stores it once it stands on it
  });
  it('the one in view, or the one on its way, is nothing to do; back to the one in view while another loads is a choice', async () => {
    const d = await door();
    d.buildsPicks(t => { d.log.push(t); return true });
    d.pick('BBRI', 'BBRI'); d.pick('BBCA', 'BBRI'); d.pick('BBCA', 'BBRI');
    expect(d.log).toEqual(['BBCA']);
    d.pick('BBRI', 'BBRI');
    expect(d.log).toEqual(['BBCA', 'BBRI']);
    d.pickDone(); d.pick('BBRI', 'BBRI');
    expect(d.log).toHaveLength(2);
  });
  it('reloads on it when nothing can be built in place (no chart yet), the timeframe stored first', async () => {
    const d = await door();
    d.pick('BBCA', 'BBRI', '1h');
    d.buildsPicks(() => false);
    d.pick('TLKM', 'BBRI');
    expect(d.log).toEqual(['reload BBCA ?in=edge&s=BBCA', 'reload TLKM ?in=edge&s=TLKM']);
    expect(kept.get('ml.tf')).toBe('1h');
  });
});

/* the class: a choice made on the page is built in place. What still reloads is named here with its reason: a saved layout
   (its settings are every module's), the way back when a build in place fails, and Try again when the first load did (the phone QA of
   2027-01-01: EDGE's frame on a phone has no reload of this page alone) */
it('no part of the page reloads it but a saved layout and the ways back', async () => {
  // @ts-expect-error: the Terminal's tsconfig has no Node types; vitest runs in Node
  const { readdirSync, readFileSync } = await import('node:fs');
  const src = new URL('../../src/', import.meta.url), found: Record<string, number> = {};
  for (const f of readdirSync(src, { recursive:true }) as string[]) {
    if (!f.endsWith('.ts')) continue;
    const code = readFileSync(new URL(f, src), 'utf8').replace(/\/\*[\s\S]*?\*\//g, '').replace(/^\s*\/\/.*$/gm, '');
    const n = (code.match(/location\.reload\(/g) || []).length; if (n) found[f] = n;
  }
  expect(found).toEqual({ 'app/pick.ts':1, 'app/layouts.ts':1, 'main.ts':3 });
});
