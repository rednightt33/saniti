/* The search history's words (src/history.ts, UD938): the day a search stands under, what is said when it is worked out again, and the line of a conversation after one more answer (the same as the server writes down,
   app/ai_screener_history.py turn_of; tests/test_ai_screener.py). */
import { describe, expect, it } from 'vitest';
import type { Reply } from '../src/api.ts';
import { group, past, told, when } from '../src/history.ts';

const now = new Date('2026-12-27T12:00:00Z') /* 19:00 in Jakarta */, ROWS = [{ t: 'AAAA', adv: 5 }, { t: 'BBBB', adv: 50 }, { t: 'CCCC', adv: null }, { t: 'DDDD', adv: 9 }];
const screen = (n: number, x: object = {}): Reply => ({ kind: 'screen', language: 'id', note: '', answer: { match: n, rows: ROWS }, words: { conds: [] }, ...x }) as unknown as Reply;
describe('the day of a search', () => {
  it('is Jakarta\'s, not the clock\'s of the server', () => { expect(['2026-12-26T17:00:00Z', '2026-12-26T16:59:00Z', '2026-12-25T16:59:00Z', '2026-12-20T05:00:00Z', '2026-12-19T05:00:00Z', '2026-11-01T05:00:00Z'].map(t => group(t, now))).toEqual(['Today', 'Yesterday', 'Previous 7 days', 'Previous 7 days', 'Previous 30 days', 'Older']) });
  it('is said in the language of the question', () => { expect([when('2026-12-27T11:50:00Z', now, true), when('2026-12-26T09:31:00Z', now, true), when('2026-12-26T09:31:00Z', now, false), when('2026-12-23T09:31:00Z', now, false)]).toEqual(['hari ini 18:50', 'kemarin 16:31', 'yesterday 16:31', 'Wed 23 Dec']) });
});
describe('an old search worked out again', () => {
  it('says how many there were then', () => { const at = '2026-12-26T09:31:00Z'; expect(told({ at, n: 71 }, screen(64), now)).toBe('Dihitung ulang dengan data terbaru. Waktu itu (kemarin 16:31) ada 71 saham.'); expect(told({ at, n: 64 }, screen(64), now)).toBe('Dihitung ulang dengan data terbaru, jumlahnya sama seperti kemarin 16:31.');
    expect(told({ at, n: 1 }, screen(64, { language: 'en' }), now)).toBe('Worked out again on the newest data. Then (yesterday 16:31) there was 1 stock.'); expect(told({ at, n: null }, { kind: 'stock', language: 'id' } as Reply, now)).toBe('Dihitung ulang dengan data terbaru.') });
});
describe('the line of a conversation', () => {
  it('keeps its first question and takes the last answer\'s count and three most traded stocks', () => { const a = past('x', 'RSI di bawah 30', screen(4), undefined, now)!; expect(a).toEqual({ id: 'x', at: now.toISOString(), q: 'RSI di bawah 30', more: '', n: 4, top: ['BBBB', 'DDDD', 'AAAA'] });
    expect(past('x', 'yang mirip BBBB', screen(2, { words: { conds: [], like: { t: 'BBBB' } } }), a, now)).toMatchObject({ q: 'RSI di bawah 30', more: 'yang mirip BBBB', n: 2, top: ['DDDD', 'AAAA', 'CCCC'] }); expect(past('x', 'WIIM?', { kind: 'stock', stock: 'WIIM' } as Reply, undefined, now)).toMatchObject({ n: null, top: ['WIIM'] }) });
  it('is made by every question, one that found nothing too; of those no "worked out again" is said (ERRORS M1595)', () => { for (const kind of ['ask', 'cannot', 'unread', 'explain']) { expect(past('x', 'q', { kind } as Reply, undefined, now)).toEqual({ id: 'x', at: now.toISOString(), q: 'q', more: '', n: null, top: [] }); expect(told({ at: '2026-12-26T09:31:00Z', n: null }, { kind, language: 'id' } as Reply, now)).toBe('') }
    expect(past('x', 'q', { kind: 'test', ask: { uni: { only: ['BBCA'] } } } as unknown as Reply, undefined, now).top).toEqual(['BBCA']); expect(past('x', 'q', { kind: 'test', ask: { uni: {} } } as unknown as Reply, undefined, now).top).toEqual([]) });
});
