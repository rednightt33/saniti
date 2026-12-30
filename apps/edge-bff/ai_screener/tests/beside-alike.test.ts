/* What the chat beside a chart says of the times that were like the days picked, and of the stocks that look so now (src/beside-alike.ts, EXEC UD1034). */
import { describe, expect, it } from 'vitest';
import { alikeNote, alikeSaid, isLike, nameOf, periods, stocks, stocksNote, stocksSaid, type LikeScreen } from '../src/beside-alike.ts';
import type { Likeness } from '../../shared/chart-chat.ts';
const W = (v: string, w: -1 | 0 | 1 = 0) => ({ v, w }), P = (from: string, to: string, chg: number, later: number | null, ...figs: ReturnType<typeof W>[]) => ({ from, to, chg, later, figs });
const x: Likeness = { from: '2026-10-26', to: '2026-11-06', n: 10, by: [{ id: 'I13', name: 'RSI 14', color: '#f5a623' }, { id: 'FL58', name: 'Net Ratio 1D', color: '#089981' }], figs: [W('33', -1), W('−19%', 1)], hidden: ['SMA 50'], bare: ['Chart Patterns'],
  near: [P('2026-06-22', '2026-07-03', -13.3, 3.1, W('36', -1), W('−19%', 1)), P('2026-12-09', '2026-12-22', -10.8, null, W('35', -1), W('−15%', 1)), P('2026-05-25', '2026-06-10', -15.9, 11.1, W('27'), W('−19%', 1))], next: null, since: '2026-05-04', until: '2026-12-23', late: 'Net Ratio 1D', after: 5 };
const none = (at: string, went: boolean, a: ReturnType<typeof W>[]): Likeness => ({ ...x, near: [], next: { ...P('2026-09-01', '2026-09-29', 1, 2, ...a), at, went } }), text = (h: string) => h.replace(/<[^>]+>/g, '');

describe('the other times', () => {
  it('how many, and where the price stood after; the newest have no days after yet; few are said to be few', () => {
    expect(alikeSaid(x, 'INDY', true)).toBe('<b>3 periode</b> INDY serupa dengan 26 Okt – 6 Nov. Lima hari sesudahnya harganya naik di 2 dari 2, median +7,1%. Kasusnya sedikit, jadi belum bisa jadi patokan.');
    expect(alikeSaid({ ...x, near: x.near.slice(0, 1), after: 20 }, 'INDY', false)).toBe('<b>1 time</b> INDY was like 26 Oct – 6 Nov. 20 days later the price was up in 1 of 1, median +3.1%. These are few, so no yardstick yet.');
    expect(alikeSaid({ ...x, near: [x.near[1]] }, 'INDY', true)).toBe('<b>1 periode</b> INDY serupa dengan 26 Okt – 6 Nov.');
  });
  it('none: the closest is told with what parts it, its way or its average, and nothing is called alike', () => {
    expect(alikeSaid(none('RSI 14', true, [W('54', 1), W('−9%', 1)]), 'INDY', true)).toMatch(/^<b>Tidak ada periode lain<\/b> INDY yang serupa dengan 26 Okt – 6 Nov\. Yang paling dekat 1 – 29 Sep, tetapi RSI 14 naik, bukan turun\.$/);
    expect(alikeSaid(none('Net Ratio 1D', false, [W('33', -1), W('−9%', 1)]), 'INDY', true)).toMatch(/tetapi rata-rata Net Ratio 1D −9%, bukan −19%\.$/); expect(alikeSaid(none('RSI 14', true, [W('33', -1), W('−19%', 1)]), 'INDY', false)).toMatch(/but RSI 14 moved much more or less\.$/);
    expect(alikeSaid({ ...x, near: [], next: null }, 'INDY', true)).toMatch(/terlalu pendek/); expect(alikeSaid(null, 'INDY', false)).toMatch(/nothing can be compared/);
    const h = periods(none('RSI 14', true, [W('54', 1), W('−9%', 1)]), 0, false, () => ''); expect(h).not.toMatch(/Period</); expect(text(h)).toMatch(/Picked1 – 29 SepRSI 1433↘54↗Net Ratio 1D−19%↗−9%↗/);
  });
  it('the table: the closest first, the one looked at marked, its figures beside the picked ones; a year that is another is written', () => {
    const h = periods(x, 2, false, t => `[${t}]`); expect(text(h)).toMatch(/PeriodIn it5 days later122 Jun – 3 Jul−13\.3%\+3\.1%29 – 22 Dec−10\.8%not yet325 May – 10 Jun−15\.9%\+11\.1%Average, where it wentPicked3RSI 1433↘27→/); expect(h.match(/aria-current/g)).toHaveLength(1); expect(h).toMatch(/data-k="p3"[^>]*class="lk-on"/);
    const many = { ...x, near: Array.from({ length: 9 }, () => P('2025-06-22', '2025-07-03', 1, 2, W('1'), W('2'))) }; expect(periods(many, 0, false, t => `[${t}]`)).toMatch(/3 Jul 2025.*\[Show all 9\]/s); expect(periods(many, 0, true, t => `[${t}]`).match(/data-k=/g)).toHaveLength(9);
  });
  it('what was left out, and why; the days looked through and the indicator that begins last', () => { expect(alikeNote(x)).toBe('Alike: every indicator shown on the chart was close. Left out: SMA 50 (hidden), Chart Patterns (no figure to compare). Looked through 4 May – 23 Dec, where Net Ratio 1D has data.'); expect(alikeNote(none('RSI 14', true, []))).toMatch(/^Hide one of them on the chart and ask again to compare by the other alone\./); expect(alikeNote({ ...x, late: null, hidden: ['A', 'B', 'C', 'D', 'E'], bare: [] })).toMatch(/Left out: A \(hidden\), B \(hidden\), C \(hidden\), 2 more\. Looked through 4 May – 23 Dec\.$/) });
});
describe('the stocks that look so now', () => {
  const c = (i: string, k: number) => ({ id: `f${k}`, i, f: 'n1', op: 'gt', tf: 'daily' }), row = (t: string, v: number, w: number, u: number) => ({ t, name: `PT ${t}`, last: 1200, chg: 2.13, cells: { f1: { ok: true, v, ago: null, went: w }, f2: { ok: true, v: u, ago: null, went: 1 } } }), F = (text: string, unit: string) => ({ id: 'f', text, head: text, unit });
  const r = { kind: 'screen', language: 'id', note: '', dates: { price: '2026-12-23' }, ask: { conds: [], uni: { only: [], adv: 5 }, like: { t: 'INDY', d: 0, n: 50, of: [c('I13', 1), c('FL58', 2)], span: { from: '2026-10-26', to: '2026-11-06', n: 10 } } }, words: { conds: [], stocks: [], rank: null, like: { t: 'INDY', text: '', figures: [F('RSI 14', ''), F('Aggressive buys − sells (1 day)', '%')] } }, answer: { rows: [row('AKRA', 38.1, -1, -14.9)], match: 1, like: { row: row('INDY', 33.1, -1, -19.1), of: 139, v: {} } } } as unknown as LikeScreen, names = new Map([['I13', 'RSI 14'], ['FL58', 'Net Ratio 1D']]);
  it('is told apart from a list like a stock of today', () => { expect(isLike(r)).toBe(true); expect(isLike({ ...r, ask: { ...r.ask, like: { ...r.ask.like!, span: undefined } } })).toBe(false) });
  it('how many, over which candles, like what; none is said too', () => { expect(stocksSaid(r, true)).toBe('<b>1 saham</b> dalam 10 hari terakhir (sampai 23 Des) seperti INDY pada 26 Okt – 6 Nov.'); expect(stocksSaid({ ...r, answer: { ...r.answer, match: 0 } }, true)).toMatch(/^<b>Tidak ada saham<\/b> yang 10 hari terakhirnya \(sampai 23 Des\) seperti INDY/) });
  it('the day it says is the one the stocks were compared on, not the newest price', () => { const x = { ...r, dates: { price: '2026-12-29' }, answer: { ...r.answer, like: { ...r.answer.like!, until: '2026-12-23' } } } as LikeScreen; expect(stocksSaid(x, true)).toContain('(sampai 23 Des)'); expect(stocksSaid({ ...x, answer: { ...x.answer, like: { ...x.answer.like!, until: undefined } } }, false)).toContain('(to 29 Dec)'); expect(stocksNote({ ...r, chart: { daily: ['FL58'] } }, names, null)).toBe('Closest first. A press on a stock opens it in this chart. Compared by the day: Net Ratio 1D has no other candles.') });
  it('the picked days stand on top; the figures have the names of the chart, or the Screener\'s where its settings are others', () => {
    expect(text(stocks(r, names, () => '', false, () => ''))).toBe('StockLast1 dayRSI 14Net Ratio 1DINDY26 Oct – 6 Nov33↘−19%↗AKRA1,200+2.13%38↘−15%↗'); expect(nameOf({ ...r, chart: { other: ['FL58'] } }, 1, names)).toBe('Aggressive buys − sells (1 day)');
    const n = stocksNote({ ...r, chart: { other: ['I13'], bare: ['I68'] } }, new Map([['I13', 'RSI 10'], ['I68', 'Chart Patterns']]), 25); expect(n).toBe('Closest first. A press on a stock opens it in this chart. Only the newest 10 of the 25 picked are compared. RSI 10 is read here as RSI 14. Left out, for the Screener has no number of it: Chart Patterns.');
  });
});
