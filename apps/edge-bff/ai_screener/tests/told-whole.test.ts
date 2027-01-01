/* What an answer beside a chart may not leave unsaid (the check of 2026-12-30, EXEC UD1061; ERRORS M1752 and M1753): over which days it is, all of the times it counts, on which side a figure is, and to which day its data goes. */
import { describe, expect, it } from 'vitest';
import { alike, MOST } from '../../shared/alike.ts';
import { stateOn } from '../../shared/states.ts';
import { alikeNote, alikeSaid } from '../src/beside-alike.ts';
import { span } from '../src/beside-chart.ts';
import { statesFound } from '../src/beside-marks.ts';
import { bigFound, dataTo } from '../src/beside-past.ts';
import type { OverChart } from '../src/over-days.ts';

const text = (h: string) => h.replace(/<[^>]+>/g, '|').replace(/\|+/g, '|'), day = (k: number) => new Date(Date.UTC(2026, 9, 1) + k * 864e5).toISOString().slice(0, 10), dates = Array.from({ length: 90 }, (_, k) => day(k)), at = (more: object = {}) => ({ t: 'INDY', daily: true, a: 0, z: 89, picked: false, id: true, q: '', ...more }) as any;

describe('the days an answer is of', () => {
  it('data that ends before the chart says so, and which of several is known over fewer days', () => {
    expect(dataTo(dates, { from: 0, to: 83 }, 89, ['Net'])).toEqual(['Its data goes to 23 Dec.']); expect(dataTo(dates, { from: 0, to: 89 }, 89, ['Net'])).toEqual([]); expect(dataTo(dates, { from: 0, to: 83 }, 40, ['Net'])).toEqual([]); expect(dataTo(dates, { from: 0, to: 89, each: [[0, 89], [30, 83]] }, 89, ['RSI 10', 'Net Ratio'])).toEqual(['Net Ratio is known from 31 Oct to 23 Dec; on other days it counts as not met.']);
  });
  it('a period over the turn of a year says both years', () => { expect([span('2025-12-23', '2026-01-06'), span('2024-10-09', '2025-04-29', true), span('2026-10-12', '2026-10-23', true)]).toEqual(['23 Dec 2025 – 6 Jan', '9 Okt 2024 – 29 Apr', '12 – 23 Okt']) });
  it('why it fell over the days picked: what they came to, then the big days among them, by fewer times where none moved so much', () => {
    const c = [1000]; for (let k = 1; k < 90; k++) c.push(c[k - 1] * (1 + (k === 80 ? -2.4 : k % 2 ? .5 : -1) / 100)); const x = { dates, o: c, h: c, l: c, c, v: c.map(() => 1) } as any, f = bigFound(x, 4, at({ a: 75, z: 85, picked: true }), true);
    expect(text(f.say)).toMatch(/^INDY turun \|[\d,]+%\| pada 15 – 25 Des\. \|1 hari besar\| INDY pada 15 – 25 Des: geraknya 3 kali hari biasa atau lebih\. Terbesar 20 Des, turun 2,4%/); expect(text(bigFound(x, 4, at({ a: 75, z: 85, picked: true })).say)).toMatch(/^\|Tidak ada hari besar\|/); expect(text(bigFound(x, 4, at({ a: 61, z: 61, picked: true }), true).say)).toMatch(/^\|INDY naik 0,5%\| pada 1 Des, 0,7 kali hari biasa\.$/) /* one day by itself is told whatever it did (EXEC UD1163) */;
  });
});

describe('how many, and which', () => {
  it('all the times like it are counted and the share that rose is of all of them; the closest are drawn, and that is said', () => {
    const v = Array.from({ length: 400 }, (_, k) => 50 + 20 * Math.sin(k / 3)), r = alike([{ name: 'RSI 10', v }], 390, 399, 400)!; expect(r.near.length).toBeGreaterThan(MOST); expect(r.near.every((p, k, xs) => p.far <= 1 && xs.every((q, j) => j === k || Math.abs(q.from - p.from) >= 10))).toBe(true);
    const near = Array.from({ length: 51 }, (_, k) => ({ from: day(k), to: day(k), chg: 1, later: k < 35 ? 1 : -1, figs: [] })), L = { from: day(80), to: day(89), n: 10, by: [{ id: 'I13', name: 'RSI 10', color: '#000' }], figs: [], hidden: [], bare: [], near, next: null, since: day(0), until: day(89), late: null, after: 5 } as any;
    expect(text(alikeSaid(L, 'INDY', true))).toMatch(/^\|51 periode\| INDY serupa dengan .* harganya naik di 35 dari 51/); expect(alikeNote(L)).toMatch(/^Alike: every indicator shown on the chart was close\. The 12 closest are marked on it\./); expect(alikeNote({ ...L, near: near.slice(0, 9) })).not.toMatch(/closest are marked/); expect(alikeSaid(null, 'INDY', true)).not.toMatch(/dipilih/);
  });
  const cond = (id: string, i: string) => ({ id, i, f: 'n1', op: 'gt', v: 0, st: 'extreme' }), word = (id: string, head: string) => ({ id, text: `${head} outside its band`, head, kind: 'number', unit: '%', tf: 'daily', sides: [`${head} above its band`, `${head} below its band`] }), R = (ids: string[], logic = 'all') => ({ kind: 'days', language: 'id', stock: 'INDY', ask: { logic, conds: ids.map((i, k) => cond(`c${k + 1}`, i)) }, words: { conds: ids.map((i, k) => word(`c${k + 1}`, i)) }, read: { tf: 'daily', conds: ids.map((_, k) => ({ id: `c${k + 1}`, st: { flow: 1 } })) } }) as any;
  const x = { dates, c: dates.map((_, k) => 100 + k % 7) }, find = (r: any, on: Partial<OverChart>) => statesFound(r, x, { from: 0, to: 89, signed: true, on: [], ...on } as OverChart, at(), { price: String } as any, new Set(['FL34']));
  it('over its band is the buying side only where they bought: with a net selling among them it is above, not "di sisi beli"', () => {
    expect(text(find(R(['FL34']), { on: [{ k: 3, s: 1, v: { c1: 5 } }, { k: 9, s: -1, v: { c1: -5 } }] }).say)).toMatch(/1 di sisi beli, 1 di sisi jual/); expect(text(find(R(['FL34']), { on: [{ k: 3, s: 1, v: { c1: -2.2 } }, { k: 9, s: -1, v: { c1: -5 } }] }).say)).toMatch(/1 di atas, 1 di bawah/);
  });
  it('one of two conditions: no figure of the other stands beside a period', () => { const on = { on: [{ k: 3, s: 1 as const, v: { c1: 5, c2: 1 } }] }; expect(text(find(R(['FL34', 'FL58']), on).own(null, false))).toMatch(/\|Highest\|/); expect(text(find(R(['FL34', 'FL58'], 'any'), on).own(null, false))).toMatch(/^\|Period\|Days\|5 days later\|/) });
  it('a percentile line has its mirror below: extreme is both sides, and what lies between them is usual; the furthest of its time is not decided by a rounding rest', () => {
    const v = Array.from({ length: 80 }, (_, k) => 10 * Math.sin(k * 1.7) + (k === 70 ? 40 : k === 75 ? -40 : 0)), l = { ref: { kind: 'pctl' as const, n: 60, q: 90, k: 1 } }, s = stateOn({ v }, 'extreme', l); expect([s[70], s[75]]).toEqual([1, -1]); expect([stateOn({ v }, 'normal', l)[75], stateOn({ v }, 'extreme_low', l)[75], stateOn({ v }, 'extreme_high', l)[75]]).toEqual([0, -1, 0]);
    const w = Array.from({ length: 130 }, (_, k) => k === 128 ? 90 : k === 129 ? 90 + 1e-13 : 50); expect(stateOn({ v: w }, 'highest', {}).slice(128)).toEqual([1, 0]);
  });
});
