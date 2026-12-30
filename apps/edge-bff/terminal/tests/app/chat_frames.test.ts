/* Longer candles put together from a coin's chart for a question that names them (src/app/lab/chat/frames.ts, EXEC UD1045). */
import { describe, expect, it } from 'vitest';
import { longer, type Raw } from '../../src/app/lab/chat/frames';
const hours = (from: string, n: number): Raw => { const t = Date.parse(from + ':00Z'), dates = Array.from({ length:n }, (_, k) => new Date(t + k * 3600e3).toISOString().slice(0, 16)); return { dates, o:dates.map((_, k) => 100 + k), h:dates.map((_, k) => 102 + k), l:dates.map((_, k) => 99 + k), c:dates.map((_, k) => 101 + k), v:dates.map((_, k) => k === 5 ? null : 10) } };
const days = (from: string, n: number): Raw => ({ ...hours(`${from}T00:00`, n), dates:Array.from({ length:n }, (_, k) => new Date(Date.parse(from) + k * 86400e3).toISOString().slice(0, 10)) });

describe('longer candles', () => {
  it('four hours begin at 00, 04, 08; the first price opens, the last closes, the volumes add up; the newest may still run', () => {
    const x = longer(hours('2026-12-28T00:00', 10), '1h', '4h')!; expect(x).toEqual({ dates:['2026-12-28T00:00', '2026-12-28T04:00', '2026-12-28T08:00'], o:[100, 104, 108], h:[105, 109, 111], l:[99, 103, 107], c:[104, 108, 110], v:[40, 30, 20] });
  });
  it('the first is left out where the chart begins in the middle of it', () => { expect(longer(hours('2026-12-28T02:00', 10), '1h', '4h')!.dates).toEqual(['2026-12-28T04:00', '2026-12-28T08:00']); expect(longer(hours('2026-12-28T05:00', 48), '1h', 'D')!.dates).toEqual(['2026-12-29', '2026-12-30']); expect(longer(hours('2026-12-28T00:00', 30), '1h', 'D')!.dates).toEqual(['2026-12-28', '2026-12-29']) });
  it('a week begins on Monday, a month on its first day', () => { expect(longer(days('2026-12-07', 16), 'D', 'W')!.dates).toEqual(['2026-12-07', '2026-12-14', '2026-12-21']); expect(longer(days('2026-12-09', 16), 'D', 'W')!.dates).toEqual(['2026-12-14', '2026-12-21']); const m = longer(days('2026-10-01', 70), 'D', 'M')!; expect(m.dates).toEqual(['2026-10-01', '2026-11-01', '2026-12-01']); expect(m.v[1]).toBe(300) });
  it('none that are shorter, or the chart\'s own', () => { const x = hours('2026-12-28T00:00', 10); expect([longer(x, '1h', '15m'), longer(x, '1h', '1h'), longer(days('2026-12-07', 9), 'D', '4h')]).toEqual([null, null, null]) });
});
