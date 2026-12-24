/* ERRORS M703 (the user's go 2026-12-14, item C): chart 2-4 of a multi-chart Terminal (`priceFirst`) downloads its broker
   and events files only after its price is read, so its candles never wait behind them; every other page starts them
   together with the price, as before (data/worker.ts runJob). */
import { describe, expect, it } from 'vitest';
import { runJob } from '../../src/data/worker';

const price = { columns:['d', 'o', 'h', 'l', 'c', 'v'], d:['2026-12-11', '2026-12-14'], o:[10, 11], h:[12, 12], l:[9, 10], c:[11, 12], v:[1, 2] };
const broker = { columns:['d', 'b', 'i', 'm', 'bv', 'sv', 'bl', 'sl'], d:['2026-12-11'], b:['YP'], i:['D'], m:['RG'], bv:[100], sv:[50], bl:[1], sl:[1] };
const events = { columns:['d', 'family'], d:['2026-12-11'], family:['CORPORATE_ACTION'] };

async function order(priceFirst: boolean) {
  const seen: string[] = [], posts: string[] = [];
  let release!: () => void; const priceGate = new Promise<void>(r => { release = r });
  const dl = async (f: any) => { seen.push(`start ${f.name}`); if (f.name === 'price') { await priceGate } seen.push(`done ${f.name}`);
    return f.name === 'price' ? price : f.name === 'events' ? events : broker };
  const job = runJob({ id:1, price:[{ name:'price' } as any], broker:[{ name:'b1' } as any], events:[{ name:'events' } as any], priceFirst },
    a => { posts.push(a.type) }, dl);
  await new Promise(r => setTimeout(r, 0));
  const beforePrice = [...seen];
  release(); await job;
  return { beforePrice, posts };
}

/* ERRORS M1080: the events are said as soon as they are read, right after the price: their rail and marks are part of the first
   view, which waits for them, not for the broker rows */
describe('the data worker: a chart frame reads its price before its broker and events files', () => {
  it('chart 2-4 (priceFirst): nothing but the price is downloading until the price is read', async () => {
    const r = await order(true);
    expect(r.beforePrice).toEqual(['start price']);
    expect(r.posts[0]).toBe('price');
    expect(r.posts.slice(1, 3).sort()).toEqual(['broker', 'events']);      // in the order they come
  });
  it('chart 1 and the Terminal of one chart: the broker and events files start beside the price, as before', async () => {
    const r = await order(false);
    expect(r.beforePrice).toContain('start b1');
    expect(r.beforePrice).toContain('start events');
    expect(r.posts.slice(0, 3)).toEqual(['price', 'events', 'broker']);
  });
  it('an events file that fails says so once, after the broker rows, which are still said', async () => {
    const posts: string[] = [];
    await runJob({ id:1, price:[{ name:'price' } as any], broker:[{ name:'b1' } as any], events:[{ name:'events' } as any], priceFirst:false },
      a => { posts.push(a.type) }, (async (f: any) => { if (f.name === 'events') throw new Error('gone'); return f.name === 'price' ? price : broker }) as any).catch(() => posts.push('thrown'));
    expect(posts.slice(0, 2)).toEqual(['price', 'broker']);
    expect(posts.filter(p => p === 'events')).toEqual([]);
    expect(posts.filter(p => p === 'error' || p === 'thrown').length).toBe(1);
  });
});
