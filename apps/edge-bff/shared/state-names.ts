/* The names of what an indicator's figure can be on a candle (EXEC UD1052), and the numbers they are told with. By itself, for the service reads them where no formula may stand (screen.ts, ERRORS M1710); what each of them is: states.ts. */
export const STATES = ['extreme', 'extreme_high', 'extreme_low', 'normal', 'positive', 'negative', 'rising', 'falling', 'turns', 'turns_up', 'turns_down', 'back_to_normal', 'highest', 'lowest'] as const;
export type State = (typeof STATES)[number]; export const isState = (x: unknown): x is State => (STATES as readonly unknown[]).includes(x);
/** so many candles back a figure is held against to be going up or down, and so many it is the highest or the lowest of */
export const BACK = 5, LONGEST = 120;
/** a band of its own past asked for by its number: "2 standar deviasi", "persentil 90", its average */
export type Lim = { kind: 'sd' | 'pctl' | 'avg'; n?: number; q?: number; k?: number };
