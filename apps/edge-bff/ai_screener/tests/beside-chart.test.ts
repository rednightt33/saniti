/* The page as the chat beside a chart (src/beside-chart.ts, EXEC UD1034): what is told of the days of a chart, which lines an answer draws, whose trades a broker's are. */
import { describe, expect, it } from 'vitest';
import { d1, lines, marksSentence, span, stockOf } from '../src/beside-chart.ts';
import { netBy } from '../src/broker-sides.ts';
const on = (xs: (number | null)[]) => xs.map((later, k) => ({ at: `2026-10-${String(k + 10)}`, later })), M = (xs: (number | null)[], tf = 'daily') => ({ on: on(xs), from: '2026-05-04', to: '2026-12-23', tf });
const lv = (n: string, v: number, k: string, broken?: 1) => ({ n, v, off: null, k, ...(broken ? { broken } : {}) }), f = (last: number, levels: object[]) => ({ last, levels }) as any;

describe('the days', () => {
  it('how many, since when, and where the price stood five later, in both languages; few are said to be few', () => {
    expect(marksSentence(M([5, -2, 3.7]), 'INDY', true)).toBe('<b>3 hari</b> sejak 10 Okt, terakhir 12 Okt. Lima hari kemudian harganya naik di 2 dari 3, median +3,7%. Kasusnya sedikit, jadi belum bisa jadi patokan.');
    expect(marksSentence(M([5, -2, 3.7]), 'INDY', false)).toBe('<b>3 days</b> since 10 Oct, the last on 12 Oct. Five days later the price was up in 2 of 3, median +3.7%. These are few, so no yardstick yet.');
    expect(marksSentence(M([1]), 'INDY', false)).toMatch(/^<b>1 day<\/b>, 10 Oct\. Five days later/); expect(marksSentence(M(Array(40).fill(1)), 'INDY', true)).not.toMatch(/sedikit/);
  });
  it('the newest have no five days yet and are not counted among them; none at all is said with the time looked through', () => {
    expect(marksSentence(M([5, null]), 'INDY', true)).toMatch(/naik di 1 dari 1/); expect(marksSentence(M([null]), 'INDY', true)).toBe('<b>1 hari</b>, 10 Okt.'); expect(marksSentence(M([]), 'INDY', true)).toBe('INDY tidak pernah mengalaminya di chart ini, 4 Mei sampai 23 Des.'); expect(marksSentence(M([1, 2], '1h'), 'INDY', false)).toMatch(/<b>2 candles<\/b>.*Five candles later/);
  });
  it('a day of another year says so, a candle of an hour its hour; two days of a month share it', () => { expect([d1('2025-10-19', false, '2026-12-23'), d1('2026-10-19T14:00'), span('2026-12-17', '2026-12-23'), span('2026-07-29', '2026-08-28'), span('2026-12-17', '2026-12-17')]).toEqual(['19 Oct 2025', '19 Oct 14:00', '17 – 23 Dec', '29 Jul – 28 Aug', '17 Dec']) });
});
describe('the lines of support and resistance', () => {
  it('both, red over the price and green under it', () => expect(lines(f(100, [lv('Resistance', 120, 'res'), lv('200-day average', 110, 's200'), lv('Last price', 100, 'last'), lv('Support', 90, 'sup')]))).toEqual([{ id: 'Resistance', label: 'Resistance', v: 120, tone: 'down' }, { id: 'Support', label: 'Support', v: 90, tone: 'up' }]));
  it('a price past its support has the next level under it, which the answer names; past its resistance the next one over it', () => {
    expect(lines(f(80, [lv('Resistance', 120, 'res'), lv('Support', 90, 'sup', 1), lv('Last price', 80, 'last'), lv('52-week low', 70, 'edge')])).map(x => [x.label, x.tone])).toEqual([['Resistance', 'down'], ['Broken support', 'down'], ['52-week low', 'up']]);
    expect(lines(f(130, [lv('52-week high', 150, 'edge'), lv('Resistance', 120, 'res', 1), lv('Support', 90, 'sup')])).map(x => [x.label, x.tone])).toEqual([['52-week high', 'down'], ['Broken resistance', 'up'], ['Support', 'up']]);
  });
});
it('the stock an answer is of: its card, its days, a list of it alone; none of a list of several', () => { const u = (only: string[]) => ({ ask: { uni: { only } } }); expect([{ kind: 'stock', stock: 'A' }, { kind: 'days', stock: 'B' }, { kind: 'screen', ...u(['C']) }, { kind: 'table', ...u(['D']) }, { kind: 'screen', ...u([]) }, { kind: 'screen', ...u(['A', 'B']) }, { kind: 'cannot' }].map(r => stockOf(r as any))).toEqual(['A', 'B', 'C', 'D', null, null, null]) });
it('a broker\'s net buying by its foreign and its domestic clients, of the days asked and of the regular market alone', () => {
  const rows = { n: 5, t: [0, 1, 1, 2, 1], b: [0, 0, 0, 0, 1], inv: [0, 0, 1, 0, 1], brd: [0, 0, 0, 0, 1], bv: [9, 5, 7, 9, 50], sv: [0, 2, 10, 0, 0], brokers: ['AK', 'YP'] }; expect([...netBy(rows, ['2026-12-01', '2026-12-02', '2026-12-03'], '2026-12-02', '2026-12-02')]).toEqual([['AK', { F: 3, D: -3 }], ['YP', { F: 0, D: 0 }]]);
});
