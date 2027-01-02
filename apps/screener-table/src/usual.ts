/* The stretch a question about brokers is answered over where it names none: three months, the same for who bought, what they paid and what they still hold (EXEC UD1184, the user 2027-01-03). Before, who bought and at what price was told of 10 days and what was left of 3 months, so the three could contradict one another.
   Its first day is that of the Broker P&L page's own three months, so what stands there and here is of the same days. */
import type { Range } from './flows.ts';
import type { Screener } from './screen.ts';

const DAYS = 63, MONTHS = '3m';
export function usualRange(S: Screener): Range { const W = S.flows!, from = (S.table.file.meta as { held?: Record<string, string | null> }).held?.[MONTHS]; return (from && from >= W.first ? W.range(from, W.last) : null) ?? W.ending(0, DAYS) ?? W.range(W.first, W.last)! }
/** how many broker days that is */
export const usualDays = (S: Screener): number => S.flows ? usualRange(S).sessions : DAYS;
