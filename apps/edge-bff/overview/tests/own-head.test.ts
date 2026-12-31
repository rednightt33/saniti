/* What a pill of a page's head says in EDGE's bar on a phone (shared/phone-own-head.ts, EXEC-MOBILE-LOOK stage 5): the pills are the pages' own words. */
import { describe, expect, it } from 'vitest';
import { lineOf } from '../../shared/phone-own-head.ts';

describe('a pill as a line of the bar', () => {
  it.each([
    ['Prices to Fri 27 Nov', 'pos', 'Prices', 'to Fri 27 Nov', 'Prices 27 Nov'],
    ['Broker data to Mon 9 Nov', 'warn', 'Broker', 'to Mon 9 Nov', 'Broker 9 Nov'],
    ['Events to Sun 13 Dec', 'warn', 'Events', 'to Sun 13 Dec', 'Events 13 Dec'],
    ['Live, candle 23:45 WIB', 'pos', 'Live', 'candle 23:45 WIB', 'Live candle 23:45 WIB'],
    ['No broker data yet', 'warn', 'No broker data yet', '', 'No broker data yet'],
    ['Figures unavailable', 'warn', 'Figures unavailable', '', 'Figures unavailable'],
    ['  Paper\n ', undefined, 'Paper', '', 'Paper'],
  ] as const)('%s', (text, tone, name, at, short) => { expect(lineOf(text, tone)).toEqual({ name, at, short, tone }) });
});
