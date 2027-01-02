/* Brokers over the days marked with Alt+S and the period of Alt+B (src/marks-table.ts, EXEC UD1164): the chat's table, its dates and amounts, and the same answer on the AI Screener's own page. */
import { describe, expect, it } from 'vitest';
import type { Facts } from '../src/api.ts';
import { answer, type Carded } from '../src/cards.ts';
import { daysText, marksTable, marksText } from '../src/marks-table.ts';
const text = (h: string) => h.replace(/<[^>]*>/g, ' ').replace(/\s+/g, ' ').trim(), marks = [{ n: 'S1', from: '2026-11-10', to: '2026-11-10' }, { n: 'B', from: '2026-11-24', to: '2026-12-02' }];
const brokers = { days: 8, from: '2026-11-10', to: '2026-12-02', buyers: 34, of: 74, marks, buy: [{ c: 'BK', n: 'J.P. <b>Morgan', v: 9.39377, per: [0.249158, 9.14462] }], sell: [{ c: 'BB', n: 'Verdhana', v: -16.1345, per: [null, -16.1345] }] };

describe('the days marked on a chart', () => {
  it('are written short, a coin\'s candle with its time', () => { expect([daysText('2026-11-10', '2026-11-10'), daysText('2026-11-24', '2026-11-27'), daysText('2026-11-24', '2026-12-02'), daysText('2026-12-18T09:00', '2026-12-18T09:00'), daysText('2026-12-28T22:00', '2026-12-29T03:00'), daysText('2026-12-28T09:00', '2026-12-28T14:00')]).toEqual(['10 Nov', '24–27 Nov', '24 Nov–2 Dec', '18 Dec 09:00', '28 Dec 22:00 – 29 Dec 03:00', '28 Dec 09:00 – 14:00']); expect(text(marksText(marks))).toBe('S1 10 Nov B 24 Nov–2 Dec') });
  it('a column each beside the total; what the data has not is a dash, no trade a 0', () => { const h = marksTable(brokers, () => '<i></i>'); expect(text(h)).toBe('Broker Total 8 days S1 10 Nov B 24 Nov–2 Dec Top accumulators BK +9.4B +249M +9.1B Top distributors BB −16.1B — −16.1B'); expect(h).toContain('title="J.P. &lt;b&gt;Morgan"'); expect(h).not.toContain('<b>Morgan'); expect(text(marksTable({ ...brokers, buy: [{ c: 'X', n: 'X', v: 1234.5, per: [0, 0.0004] }], sell: [] }))).toMatch(/X \+1\.2T 0 0 Top distributors Nobody$/) });
  it('on the page too, the names of the brokers beside their codes, and one mark as it ever was', () => {
    const of = (b: object) => answer({ kind: 'stock', language: 'id', note: '', stock: 'AAAA', facts: { t: 'AAAA', name: 'PT A', last: 1, chg: 1, day: '2026-12-23', says: { id: 'x', en: 'x' }, note: 'n', part: 'brokers', brokers: b } as unknown as Facts, dates: { price: '2026-12-23', broker: '2026-12-23', patterns: {} } } as unknown as Carded, { logo: () => null, id: true, wide: true, w: 900 } as never).html;
    const h = text(of(brokers)); expect(h).toContain('S1 10 Nov B 24 Nov to 2 Dec'); expect(h).toMatch(/BK J\.P\. &lt;b&gt;Morgan \+?Rp 9\.4B \+?Rp 249\.2M \+?Rp 9\.1B|BK J\.P\. &lt;b&gt;Morgan Rp 9\.39B/); expect(h).toContain('—'); expect(of({ ...brokers, marks: marks.slice(0, 1), buy: [{ c: 'BK', n: 'x', v: 1 }], sell: [] })).toContain('kx-br');
  });
});
