/* A figure's place among its own days (past.ts), as the table keeps it. A module of its own: the questions (screen.ts) also run in a browser, without the Terminal's registry. */
/** the lowest and the highest rank of a figure among its days, from 0, as one number kept exactly in single precision */
const STEP = 1024; export const placeCode = (lo: number, hi: number): number => lo * STEP + hi;
/** the percentiles between which a figure stands: over the line of every percentile under the first, under the line of every one over the second */
export const placeOf = (code: number, n: number): [number, number] => [100 * Math.floor(code / STEP) / (n - 1), 100 * (code % STEP) / (n - 1)];
