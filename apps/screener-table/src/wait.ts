/* A question that needs many pieces of the disk does not hold everybody else up while they come. The service's disk is a volume over a network, where a piece costs a millisecond or more however small it is, and a read that is not awaited stops the whole service for as long: one question for the top brokers of a stock read 24,542
   pieces so, and nobody was answered for 18 seconds (ERRORS M2082, the same mechanism as M2077).

   What works a figure out stays as it is, without a word of waiting in it: where it meets pieces that are not there yet it throws `Wait`, with how they are fetched. `ready` (history.ts) fetches them, many at once and with everybody else answered meanwhile, and asks again; then they are there. Outside `ready` nothing is thrown and the
   pieces are read on the spot, as before. */
import { AsyncLocalStorage } from 'node:async_hooks';

export class Wait extends Error { readonly load: () => Promise<void>; constructor(load: () => Promise<void>) { super('its figures are being read'); this.load = load } }
const within = new AsyncLocalStorage<true>();
/** does some work in which `Wait` may be thrown */
export const waiting = <T>(work: () => T): T => within.run(true, work);
export const canWait = (): boolean => !!within.getStore();
/** `f` of each number below `n`, so many at once: more wait in the queue of the system's readers all the same (UV_THREADPOOL_SIZE) */
export async function together(n: number, f: (k: number) => Promise<void>, most = 32): Promise<void> { let next = 0; await Promise.all(Array.from({ length: Math.min(n, most) }, async () => { while (next < n) await f(next++) })) }
