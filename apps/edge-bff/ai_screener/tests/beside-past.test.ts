/* What the chat beside a chart tells of the past (src/past.ts, src/beside-past.ts, EXEC UD1034 stage 2): the big days, a broker's trail, a test of the past and days in a row, on small charts made by hand. */
import { describe, expect, it } from 'vitest';
import { bigDays, candlesOf, runs, tested, trail, type Series } from '../src/past.ts';
import { bigFound, noCandle, periodsOf, periodsSentence, periodsTable, spokenRp, testFound, whoFound, type At } from '../src/beside-past.ts';

const day = (k: number) => new Date(Date.UTC(2026, 0, 5) + k * 86_400_000).toISOString().slice(0, 10), text = (h: string) => h.replace(/<[^>]+>/g, '|').replace(/\|+/g, '|');
/** closes, each opened at the close before; the lows and highs are its own ends */
const px = (c: number[], more: Partial<Series> = {}): Series => { const o = c.map((_, k) => c[Math.max(0, k - 1)]); return { dates: c.map((_, k) => day(k)), o, c, h: c.map((y, k) => Math.max(y, o[k])), l: c.map((y, k) => Math.min(y, o[k])), v: c.map(() => 100), ...more } };
/** rows of brokers: [candle, broker, foreign, bought, sold, lots bought, lots sold, not the regular market] */
const rows = (brokers: string[], xs: [number, string, boolean, number, number, number, number, boolean?][]) => ({ n: xs.length, t: xs.map(x => x[0]), b: xs.map(x => brokers.indexOf(x[1])), inv: xs.map(x => x[2] ? 0 : 1), brd: xs.map(x => x[7] ? 1 : 0), bv: xs.map(x => x[3]), sv: xs.map(x => x[4]), bl: xs.map(x => x[5]), sl: xs.map(x => x[6]), brokers });
/** goes up and down by one percent, but where said */
const quiet = (n: number, at: Record<number, number> = {}) => { const c = [1000]; for (let k = 1; k < n; k++) c.push(c[k - 1] * (1 + (at[k] ?? (k % 2 ? 1 : -1)) / 100)); return c }, at = (x: Series, more: Partial<At> = {}): At => ({ t: 'INDY', daily: true, a: 0, z: x.dates.length - 1, picked: false, id: true, q: '', ...more });

describe('the big days', () => {
  const x = px(quiet(90, { 70: -8, 80: 12 }), { rows: rows(['AZ', 'BK'], [[70, 'AZ', false, 1e9, 9e9, 1, 1], [70, 'BK', true, 1e9, 4e9, 1, 1], [80, 'AZ', true, 5e9, 1e9, 1, 1], [80, 'BK', true, 6e9, 3e9, 1, 1], [80, 'BK', false, 5e10, 0, 1, 1, true]]) });
  it('a move held against the middle one of the days before; who is the greatest on its side, a broker or all foreigners, of the regular market alone', () => {
    const b = bigDays(x, 4, 0, 89); expect(b.map(y => [y.k, Math.round(y.chg), Math.round(y.times), y.who, y.net])).toEqual([[70, -8, 8, 'AZ', -8e9], [80, 12, 12, 'Foreign', 7e9]]); expect(bigDays(x, 9, 0, 89).map(y => y.k)).toEqual([80]); expect(bigDays(x, 4, 0, 75).map(y => y.k)).toEqual([70]);
    // too few candles before it to say what is usual; a stock that hardly ever moves is held against its average
    expect(bigDays(px(quiet(15, { 12: 9 })), 4, 0, 14)).toEqual([]); const still = px([...Array(40).fill(100), 110, ...Array(20).fill(110), 121]); expect(bigDays(still, 4, 0, 61).map(y => y.k)).toEqual([61]);
  });
  it('the sentence, the table and the cards; no broker data, and none at all', () => {
    const f = bigFound(x, 4, at(x)); expect(text(f.say)).toBe('|2 hari besar| INDY sejak Jan: geraknya 4 kali hari biasa atau lebih. Terbesar 26 Mar, naik 12,0% saat asing membeli Rp 7,0 miliar. Yang turun paling tajam 16 Mar, 8,0%.'); expect(text(f.own(null, false))).toMatch(/\|Day\|Move\|Vs usual\|Biggest\|Net\|2\|26 Mar\|\+12\.0%\|12\.0×\|Foreign\|\+7\.0B\|1\|16 Mar\|−8\.0%\|8\.0×\|AZ\|−8\.0B\|/);
    expect(f.shapes.map(s => [s.kind, s.id, s.tone, s.label, s.note])).toEqual([['note', 'b1', 'down', '16 Mar −8.0%', 'AZ sold Rp 8.0B'], ['note', 'b2', 'up', '26 Mar +12.0%', 'Foreign bought Rp 7.0B']]); expect(f.note).toMatch(/It says who, not why/);
    const bare = bigFound({ ...x, rows: undefined }, 4, at(x, { id: false, daily: false })); expect(text(bare.say)).toBe('|2 big candles| for INDY since Jan: a move of 4 times a usual candle or more. The biggest on 26 Mar, up 12.0%. The sharpest fall on 16 Mar, 8.0%.'); expect(bare.own(null, false)).not.toMatch(/Biggest/); expect(bare.note).toMatch(/On a 1D chart/);
    expect(text(bigFound(x, 20, at(x)).say)).toMatch(/^\|Tidak ada hari besar\| di INDY sejak Jan: geraknya belum pernah 20 kali hari biasa\.$/); expect(bigFound(x, 20, at(x))).toMatchObject({ note: 'Usual: the middle move of the 60 days before.', shapes: [] }); expect(bigFound(x, 20, at(x)).own(null, false)).toBe('');
  });
  it('one day asked about by itself is told whatever it did, with its year where that is another, and who was behind it', () => {
    const one = (k: number, more: object = {}) => bigFound(x, 4, at(x, { a: k, z: k, picked: true, ...more }), true), f = one(80); expect(text(f.say)).toBe('|INDY naik 12,0%| pada 26 Mar, 12,0 kali hari biasa, asing membeli Rp 7,0 miliar.'); expect([f.shapes.length, f.chips]).toEqual([1, ['Move of 26 Mar']]);
    const quietly = one(50), y = bigDays(x, 0, 50, 50)[0]; expect(text(quietly.say)).toMatch(new RegExp(`^\\|INDY ${y.chg < 0 ? 'turun' : 'naik'} [\\d,]+%\\| pada \\d+ \\w+, [\\d,]+ kali hari biasa[,.]`)); expect(quietly.shapes).toHaveLength(1);
    // too near the first candle to say what is usual
    expect(text(one(5).say)).toMatch(/^\|INDY (naik|turun|tidak bergerak,) [\d,]+%\| pada \d+ \w+\. Candle sebelumnya terlalu sedikit untuk tahu seberapa besar itu dibanding biasanya\.$/); expect(text(one(0).say)).toMatch(/adalah hari pertama INDY di chart ini\.$/); expect(one(0).shapes).toEqual([]);
    expect(text(one(80, { id: false }).say)).toBe('|INDY rose 12.0%| on 26 Mar, 12.0 times a usual day, foreigners bought Rp 7.0B.');
  });
});
describe('one party over time', () => {
  // buys 10 a day for five days, sells 4 a day for ten, and does nothing worth a word after
  const xs = [...Array.from({ length: 5 }, (_, k) => [10 + k, 'AZ', false, 11e9, 1e9, 110e3, 10e3]), ...Array.from({ length: 10 }, (_, k) => [15 + k, 'AZ', true, 0, 4e9, 0, 50e3]), [28, 'AZ', true, 1e9, 0, 1e4, 0], [29, 'BK', true, 1, 0, 1, 0]] as Parameters<typeof rows>[1], x = px(quiet(30), { rows: rows(['AZ', 'BK'], xs) });
  it('a period ends where it turns by a third of its largest swing; the price is what was paid, or got', () => {
    const r = trail(x, 'AZ', 0, 29)!; expect([r.from, r.to]).toEqual([10, 29]); expect(r.legs.map(l => [l.from, l.to, l.net / 1e9, l.avg])).toEqual([[10, 14, 50, 1000], [15, 24, -40, 800]]); expect(trail(x, 'BK', 0, 28)!.legs).toEqual([]); expect(trail({ ...x, rows: undefined }, 'AZ', 0, 29)).toBeNull(); expect(trail(x, 'AZ', 0, 5)).toBeNull();
    expect(trail(x, 'Foreign', 0, 29)!.legs.map(l => [l.from, l.to, l.net / 1e9])).toEqual([[10, 24, -40]]) /* the days before its first are of the same trail: nothing was let go on them */; expect(trail(x, 'Domestic', 0, 29)!.legs.map(l => l.net / 1e9)).toEqual([50]);
  });
  it('the sentence leads with what was asked: gathering, or letting go; the average is a line from there', () => {
    const f = whoFound(x, 'AZ', 'Sucor Sekuritas', at(x)); expect(text(f.say)).toMatch(/^AZ paling banyak mengumpulkan INDY pada \|15 – 19 Jan\|: beli bersih Rp 50,0 miliar, rata-rata beli \|1\.000\|\. Lalu dilepas Rp 40,0 miliar sampai 29 Jan\. Harga sekarang 1\.00\d, /); expect(f.chips).toEqual(['Broker AZ · Sucor Sekuritas']); expect(f.lead).toBe('t1'); expect(f.shapes.map(s => [s.kind, s.id, s.tone, s.label])).toEqual([['band', 't1', 'up', '+Rp 50.0B'], ['band', 't2', 'down', '−Rp 40.0B'], ['level', 'avg', 'ink', 'AZ average buy']]); expect(f.own(null, false)).toMatch(/data-k="t1"[^>]*class="lk-on"/); expect(f.own('t2', false)).toMatch(/data-k="t2"[^>]*class="lk-on"/);
    const s = whoFound(x, 'AZ', undefined, at(x, { q: 'kapan AZ jual, di harga berapa?' })); expect(text(s.say)).toMatch(/^AZ paling banyak melepas INDY pada \|20 – 29 Jan\|: jual bersih Rp 40,0 miliar, rata-rata jual \|800\|\. Harga/); expect(s.shapes.at(-1)!.label).toBe('AZ average sell');
    expect(text(whoFound(x, 'Foreign', undefined, at(x, { q: 'kapan asing akumulasi?' })).say)).toMatch(/^Asing paling banyak melepas INDY .* Sejak Jan asing hanya menjual\.$/); expect(text(whoFound(x, 'Foreign', undefined, at(x, { q: 'when did foreigners sell?', id: false })).say)).toMatch(/^Foreigners let go of INDY most over \|15 – 29 Jan\|: net selling of Rp 40\.0B, at \|800\| on average\. The price is now 1,00\d, \d+% above that average\.$/);
    expect(whoFound(x, 'AZ', undefined, at(x, { a: 0, z: 5 })).say).toMatch(/Belum ada data broker/); expect(whoFound({ ...x, rows: undefined }, 'AZ', undefined, at(x, { daily: false })).say).toMatch(/Buka chart 1D/);
  });
  it('amounts in words', () => { expect([spokenRp(1.25e12, true), spokenRp(-4.55e10, true), spokenRp(5e8, true), spokenRp(1.5e11, false)]).toEqual(['Rp 1,3 triliun', 'Rp 45,5 miliar', 'Rp 500 juta', 'Rp 150B']) });
});
describe('what came after', () => {
  const on = (...ks: number[]) => ({ on: ks.map(k => ({ k, v: {} })), from: 0, to: 29 }), up = px(Array.from({ length: 30 }, (_, k) => 100 + k));
  it('the first of days in a row is a signal, bought at the next open; the first known day is none, the newest are not over', () => {
    const r = tested(on(0, 3, 4, 5, 10, 27, 29), up, { held: 5, least: 5 }, 0, 29); expect(r.cases.map(c => [c.k, c.buy, c.sold, c.r === null ? null : +c.r.toFixed(2)])).toEqual([[3, 103, 108, 4.85], [10, 110, 115, 4.55], [27, 127, 0, null], [29, 0, 0, null]]); expect(r.any!.n).toBe(24); expect(tested(on(3, 10), up, { held: 5, least: 5 }, 8, 29).cases.map(c => c.k)).toEqual([10]);
  });
  it('a target and a stop: the first reached, the stop where a day reached both, the close where neither came; a day at the limit cannot be bought; a split is left out', () => {
    const c = Array(30).fill(100), h = Array(30).fill(101), l = Array(30).fill(99); h[12] = 112; l[15] = 94; h[15] = 111; const x = px(c, { o: Array(30).fill(100), h, l }), t = { held: 4, least: 5, target: 10, stop: 5 }, R = tested(on(10, 13, 20), x, t, 0, 29); expect(R.cases.map(y => [y.k, y.end, y.how, +y.r!.toFixed(1), y.both])).toEqual([[10, 12, 0, 10, false], [13, 15, 1, -5, true], [20, 24, 2, 0, false]]);
    const f = testFound({ ...on(10, 13, 20, 28), from: 0, to: 29 }, x, { held: [4], target: 10, stop: 5 }, ['RSI 14 below 30'], [], 0, at(x)); expect(text(f.say)).toBe('Dengan target 10% dan stop 5%, dari |3 kali| di INDY sejak Jan, |1 kena target| dan 1 kena stop duluan, 1 tidak keduanya. Rata-rata +1,7% per sinyal. 1 lagi belum genap 4 hari. Kasusnya sedikit, jadi belum bisa jadi patokan.'); expect(f.chips).toEqual(['RSI 14 below 30', 'Target +10%', 'Stop −5%']); expect(f.shapes).toHaveLength(3); expect(text(f.own(null, false))).toMatch(/\|Stop 1\|Neither 1\|Target 1\|Win rate\|33%\|Avg win\|\+10\.0%\|Avg loss\|−5\.0%\|Profit factor\|2\.00\|Signal\|Bought\|Ended\|After\|Result\|4\|2 Feb\|100\|Not yet\|—\|—\|3\|25 Jan\|100\|Neither\|4 days\|0\.0%\|2\|18 Jan\|100\|Stop\|2 days\|−5\.0%\|/);
    const shut = px(c, { o: c.map((_, k) => k === 11 ? 125 : 100), h: c.map((_, k) => k === 11 ? 125 : 101), l: c.map((_, k) => k === 11 ? 125 : 99) }); expect(tested(on(10, 20), shut, t, 0, 29)).toMatchObject({ shut: 1, cases: [{ k: 20 }] }); expect(tested(on(3, 10, 20), x, t, 0, 29, [8], 6)).toMatchObject({ torn: 1, cases: [{ k: 3 }, { k: 20 }] }); expect(tested(on(6), x, t, 0, 29, [8], 6).cases[0].r).toBeNull();
  });
  it('told by how many rose, beside any day; a rise asked for; never', () => {
    const f = testFound(on(3, 10), up, { held: [5], least: 4 }, ['A'], [], 0, at(up)); expect(text(f.say)).toBe('Sejak Jan itu terjadi |2 kali| di INDY. Dibeli di harga buka besoknya, 5 hari kemudian |2 naik dan 0 turun|, rata-rata +4,7%. Dibeli di hari apa saja +4,5%. 2 sempat naik 4% atau lebih. Kasusnya sedikit, jadi belum bisa jadi patokan.'); expect(f.chips).toEqual(['A', 'Rises 4% or more']); expect(text(f.own(null, false))).toMatch(/^\|2\|Fell 4%\+\|Fell less\|Rose less\|Rose 4%\+\|Win rate\|100%\|Avg win\|\+4\.7%\|Avg loss\|—\|Profit factor\|—\|Signal\|Bought\|Sold\|Result\|/); expect(f.shapes[0]).toMatchObject({ kind: 'box', id: 'c1', tone: 'up', from: day(4), to: day(8), buy: 103, sold: 108, label: '+4.9%' });
    expect(text(testFound(on(), up, { held: [5] }, ['A'], [], 0, at(up)).say)).toBe('Sejak Jan itu |belum pernah terjadi| di INDY.'); expect(text(testFound(on(29), up, { held: [5] }, ['A'], [], 0, at(up, { id: false })).say)).toBe('Since Jan that has happened |1 time| in INDY. None has had 5 days yet.'); expect(testFound(on(3, 10), up, { held: [5], from: day(8) }, ['A'], [], 0, at(up)).shapes).toHaveLength(1);
  });
});
describe('days in a row', () => {
  const m = (k: number, v: number, later: number | null = 1) => ({ k, at: day(k), v: { a: v }, chg: 0, later });
  it('one period with one number, its lowest or highest figure, and what came after its first day; days that stand alone stay days', () => {
    expect(runs([m(1, 1), m(2, 1), m(4, 1)]).map(r => r.length)).toEqual([2, 1]); expect(periodsOf([m(1, 9), m(4, 8)])).toBeNull(); const p = periodsOf([m(1, 29, -2), m(2, 25, 5), m(3, 27), m(9, 28, null)], { id: 'a', low: true })!; expect(p).toEqual([{ from: day(1), to: day(3), n: 3, v: 25, later: -2 }, { from: day(9), to: day(9), n: 1, v: 28, later: null }]); expect(periodsOf([m(1, 29), m(2, 31)], { id: 'a', low: false })![0].v).toBe(31);
    expect(text(periodsSentence(p, { tf: 'daily', from: day(0), to: day(20) }, true))).toBe('|2 periode| sejak Jan, 4 hari semuanya, terakhir 14 Jan. Lima hari sejak awal periode harganya naik di 0 dari 1, median −2,0%. Kasusnya sedikit, jadi belum bisa jadi patokan.'); expect(text(periodsTable(p, { head: 'RSI', text: 'RSI 10', low: true, figure: v => String(v) }, day(20), true, false))).toBe('|Period|Days|Lowest|5 days later|2|14 Jan|1|28|not yet|1|6 – 8 Jan|3|25|−2.0%|');
  });
});
describe('the candles that hold some days (ERRORS M2020)', () => {
  const days: string[] = []; for (let t = Date.UTC(2026, 9, 1); t <= Date.UTC(2026, 11, 23); t += 864e5) if (new Date(t).getUTCDay() % 6) days.push(new Date(t).toISOString().slice(0, 10)); const week = days.filter((d, k) => !k || new Date(`${d}T00:00:00Z`).getUTCDay() === 1), month = ['2026-10-01', '2026-11-02', '2026-12-01'], of = (ks: string[], tf: string, from: string, to = from) => { const [a, z] = candlesOf(ks, tf, { from, to }); return z < a ? null : [ks[a], ks[z]] };
  it('a week and a month hold each of their days; a day without trading has none of its own', () => {
    expect(of(days, 'daily', '2026-11-10')).toEqual(['2026-11-10', '2026-11-10']); expect(of(days, 'daily', '2026-11-15')).toBeNull(); expect(of(days, 'daily', '2026-11-14', '2026-11-17')).toEqual(['2026-11-16', '2026-11-17']); expect(of(days, 'daily', '2026-12-24')).toBeNull(); expect(of(days, 'daily', '2026-09-30')).toBeNull();
    for (const d of days) { expect(of(week, 'weekly', d)![0]).toBe(week.findLast(w => w <= d)); expect(of(month, 'monthly', d)![1].slice(0, 7)).toBe(d.slice(0, 7)) } expect(of(week, 'weekly', '2026-11-10', '2026-11-20')).toEqual(['2026-11-09', '2026-11-16']); expect(of(week, 'weekly', '2026-11-09', '2026-11-13')).toEqual(['2026-11-09', '2026-11-09']);
    const four = Array.from({ length: 30 }, (_, k) => new Date(Date.UTC(2026, 11, 18) + k * 4 * 36e5).toISOString().slice(0, 16)), at = '2026-12-19T14:00'; expect(of(four, '4h', at)).toEqual(['2026-12-19T12:00', '2026-12-19T12:00']); expect(of(four, '4h', '2026-12-19')).toEqual(['2026-12-19T00:00', '2026-12-19T20:00']); expect(of(['2026-12-18', '2026-12-19'], 'daily', at)).toEqual(['2026-12-19', '2026-12-19']);
  });
  it('the sentence says which candle it is of, and why there is none', () => {
    const c = quiet(90), x = { ...px(c), dates: Array.from({ length: 90 }, (_, k) => new Date(Date.UTC(2025, 2, 31) + k * 7 * 864e5).toISOString().slice(0, 10)) }, [a, z] = candlesOf(x.dates, 'weekly', { from: '2026-11-10', to: '2026-11-10' }), say = (id: boolean, tf: string) => text(bigFound(x, 4, at(x, { a, z, picked: true, id, tf, daily: false }), true).say); expect(x.dates[a]).toBe('2026-11-09');
    expect(say(true, 'weekly')).toMatch(/^\|INDY (naik|turun) 1,0%\| di minggu 9 Nov, 1,0 kali candle biasa\.$/); expect(say(false, 'weekly')).toMatch(/ in the week of 9 Nov, 1\.0 times a usual candle\.$/); expect(say(true, 'monthly')).toMatch(/ di bulan Nov 2026, /);
    const none = (from: string, to = from, id = true) => text(noCandle('INDY', days, { from, to }, id).say); expect(none('2026-11-15')).toBe('|Tidak ada perdagangan INDY| pada 15 Nov.'); expect(none('2026-11-14', '2026-11-15', false)).toBe('|INDY was not traded| on 14 Nov to 15 Nov.'); expect(none('2025-05-05')).toBe('Chart ini mulai 1 Okt, jadi |5 Mei 2025| belum ada di sini.'); expect(none('2026-12-24')).toBe('Candle terakhir di chart ini 23 Des, jadi |24 Des| belum ada di sini.');
  });
});
