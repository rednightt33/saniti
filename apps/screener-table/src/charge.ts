/* What a request costs beside what it reads: a series that no choice of the table has is worked out for every stock when it is asked for, a past day or a test of the years is made whole. The person who asks pays for it from the units of ten seconds
   (server.ts), wherever in the answer the need for it comes up: a screen of twenty conditions with lengths of their own took eight seconds of the one maker and was charged as twenty figures read from the table (ERRORS M1755). */
import { AsyncLocalStorage } from 'node:async_hooks';

const at = new AsyncLocalStorage<(units: number) => void>();
export const A_SERIES = 150, A_DAY = 200, A_TEST = 600, A_QUESTION = 60;
/** `pay` answers for whoever asks while `work` runs */
export const paidBy = <T>(pay: (units: number) => void, work: () => T): T => at.run(pay, work);
export const charge = (units: number): void => at.getStore()?.(units);
