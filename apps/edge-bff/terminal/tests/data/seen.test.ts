// @ts-expect-error node builtins have no types in this project (the test runs in node)
import { readdirSync, readFileSync } from 'node:fs';
/* ERRORS M1171: whether a person sees the page (shared/seen.ts), and the feed's rest while nobody does (data/liveFeed.ts hold) */
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { LiveFeed, type LiveBar } from '../../src/data/liveFeed';

/** a page inside `n` frames, the browser's document and an observer that is told by hand */
function world(n: number) {
  const frames = Array.from({ length:n }, () => ({ away:false, hasAttribute(a: string) { return a === 'inert' && this.away } }));
  const told: (() => void)[] = [], visible: (() => void)[] = [];
  const doc = { visibilityState:'visible', addEventListener:(_: string, fn: () => void) => visible.push(fn) };
  let w: any = {}; w.parent = w;
  for (let k = n - 1; k >= 0; k--) w = { parent:w, frameElement:frames[k] };
  vi.stubGlobal('window', w); vi.stubGlobal('document', doc);
  vi.stubGlobal('MutationObserver', class { constructor(private fn: () => void) {} observe() { told.push(this.fn) } });
  return { frames, doc, put:(k: number, away: boolean) => { frames[k].away = away; told.forEach(fn => fn()) }, browser:(v: string) => { doc.visibilityState = v; visible.forEach(fn => fn()) } };
}
beforeEach(() => { vi.resetModules() });
afterEach(() => { vi.unstubAllGlobals() });

describe('whether the page is seen', () => {
  it('not in an EDGE tab that is put away, nor behind another tab of the browser; told once per change', async () => {
    const w = world(1), m = await import('../../../shared/seen'), log: boolean[] = [];
    m.onSeen(on => log.push(on));
    expect(m.seen()).toBe(true);
    w.put(0, true); expect(m.seen()).toBe(false);
    w.browser('hidden'); w.put(0, false); expect(m.seen()).toBe(false);
    w.browser('visible'); expect(m.seen()).toBe(true);
    expect(log).toEqual([false, true]);
  });
  it('a chart of the multi-chart is a frame inside the Terminal\'s: the outer one put away counts', async () => {
    const w = world(2), m = await import('../../../shared/seen');
    m.onSeen(() => {}); w.put(1, true); expect(m.seen()).toBe(false); w.put(1, false); expect(m.seen()).toBe(true);
  });
  it('a page alone in the browser follows the browser only, and a listener that left is not told', async () => {
    const w = world(0), m = await import('../../../shared/seen'), log: boolean[] = [], off = m.onSeen(on => log.push(on));
    w.browser('hidden'); off(); w.browser('visible');
    expect(log).toEqual([false]);
  });
});

describe('the feed while nobody sees the page', () => {
  const bar = (seq: number, c: number, b = 86400): LiveBar => ({ tf:'D', t:'CRYPTO:BTC', b, o:1, h:9, l:1, c, v:1, st:'live', seq, p:b - 86400, e:b + 86400 });
  /** a feed whose stream answers what is pushed */
  function feed() {
    let send!: (event: string, data: unknown) => void, opened = 0;
    const f = new LiveFeed({ fetch:async () => { opened++;
      return new Response(new ReadableStream({ start(c) { send = (event, data) => c.enqueue(new TextEncoder().encode(`event: ${event}\ndata: ${JSON.stringify(data)}\n\n`)) } })) } });
    const bars: LiveBar[][] = [], states: string[] = [];
    f.onBars(b => bars.push(b)); f.onState(s => states.push(s.status));
    return { f, bars, states, opened:() => opened, push:async (event: string, data: unknown) => { send(event, data); await new Promise(r => setTimeout(r, 5)) } };
  }
  it('gives nothing, keeps the newest of each bar, and gives them in one piece when the page is seen again; the stream stays', async () => {
    const x = feed(); x.f.chart('D', 'CRYPTO:BTC', null); await new Promise(r => setTimeout(r, 5));
    await x.push('snapshot', { bars:[bar(1, 5)], worker:true, live:true, delay_s:{ 'CRYPTO:BTC':0 } });
    expect(x.bars.length).toBe(1); const said = x.states.length;
    x.f.hold(true);
    for (let k = 2; k <= 40; k++) await x.push('bars', [bar(k, k)]);
    await x.push('bars', [bar(41, 3, 2 * 86400)]);
    expect([x.bars.length, x.states.length]).toEqual([1, said]);
    x.f.hold(false);
    expect(x.bars.length).toBe(2);
    expect(x.bars[1].map(b => [b.b, b.c])).toEqual([[86400, 40], [2 * 86400, 3]]);         // oldest first
    expect(x.opened()).toBe(1);
    await x.push('bars', [bar(42, 4, 2 * 86400)]); expect(x.bars.length).toBe(3);           // and as before
    x.f.stop();
  });
  it('a state that changed meanwhile is said once, and nothing is given when nothing came', async () => {
    const x = feed(); x.f.chart('D', 'CRYPTO:BTC', null); await new Promise(r => setTimeout(r, 5));
    await x.push('snapshot', { bars:[bar(1, 5)], worker:true, live:true });
    const said = x.states.length; x.f.hold(true); x.f.hold(false); expect(x.states.length).toBe(said);
    x.f.hold(true); await x.push('ping', { worker:false, live:true }); await x.push('ping', { worker:true, live:true }); await x.push('ping', { worker:false, live:true });
    expect(x.states.length).toBe(said); x.f.hold(false);
    expect(x.states.slice(said)).toEqual(['paused']); expect(x.bars.length).toBe(1);
    x.f.stop();
  });
});

/* ERRORS M1174: the Terminal builds itself again at every ticker and timeframe, and this list lives as long as the page: one listener left
   in it kept every ended build whole (some 80 MB of a stock). A part of a build ends its own; ticker_switch_check.mjs path 8 weighs it */
describe('a part of the page that is built again', () => {
  it('ends what it asks of the page\'s being seen, with its build or with its own signal', () => {
    const root = new URL('../../src/app/', import.meta.url), calls: string[] = [];
    for (const f of readdirSync(root, { recursive:true }) as string[]) if (f.endsWith('.ts'))
      for (const line of readFileSync(new URL(f, root), 'utf8').split('\n')) if (/\b(onSeen|everySeen)\(/.test(line) && !/^\s*(import|\/\/|\*)/.test(line)) calls.push(`${f}: ${line.trim()}`);
    expect(calls.length).toBeGreaterThan(2);
    expect(calls.filter(c => !/onDispose\((onSeen|everySeen)\(/.test(c) && !/signal\.addEventListener\('abort'/.test(c))).toEqual([]);
  });
});
