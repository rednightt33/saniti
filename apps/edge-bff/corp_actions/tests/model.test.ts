/* EXEC-CORP-ACTION F5: the page's rules on the made-up document (tests/fixture/make.mjs), "today" fixed: the status from
   today in WIB, the Remarks figure each status picks and the reasons of the hidden ones, the filters and their scope while
   searching (D4), the one-column sort with blanks last (D5), the tickers outside EDGE's list, a type the page does not know
   (D9), the "New" mark, the history (D6, D14) and the meetings of one day (D11). */
import { describe, expect, it } from 'vitest';
import * as M from '../src/model.ts';
import type { CorpDoc } from '../src/types.ts';
import { W } from '../src/words.ts';
// @ts-ignore: a plain module of the tests
import { makeDoc, rel } from './fixture/make.mjs';

const T = '2026-11-30';
const doc = makeDoc({ today: T }) as CorpDoc;
const rows = M.buildRows(doc, T);
const groups = M.kindsOf(doc, rows);
const filters = (o: Partial<M.Filters> = {}): M.Filters => ({ kinds: M.defaultKinds(groups), status: new Set(M.STATUSES), period: '3m', from: '', to: '', q: '', kw: '', ...o });
const all = (o: Partial<M.Filters> = {}) => filters({ kinds: new Set(groups.flatMap(([, k]) => k)), period: 'all', ...o });
const find = (t: string, kind: string, pred: (e: M.Ev) => boolean = () => true) => rows.find(e => e.t === t && e.kind === kind && pred(e)) as M.Ev;

describe('today and the status (from today in WIB)', () => {
  it('today is the date in Jakarta, UTC+7', () => {
    expect(M.todayWIB(new Date('2026-11-30T16:59:59Z'))).toBe('2026-11-30');
    expect(M.todayWIB(new Date('2026-11-30T17:00:00Z'))).toBe('2026-12-01');
    expect(M.dateWIB('2026-11-09T13:32:00+00:00')).toBe('2026-11-09');
    expect(M.dateWIB('2026-11-09T18:10:00+00:00')).toBe('2026-11-10');
    expect(M.dateWIB('2026-11-09')).toBe('2026-11-09');
  });
  it('Upcoming after today, Running while the latest of pay, end, exercise end and key date is today or later, else Past', () => {
    const e = (d: string, o: Partial<{ pay: string; en: string; ee: string }> = {}) => ({ d, pay: null, en: null, ee: null, ...o });
    expect(M.statusOf(e('2026-12-01'), T)).toBe('up');
    expect(M.statusOf(e(T), T)).toBe('run');                                     // the key date is today
    expect(M.statusOf(e('2026-11-20', { pay: T }), T)).toBe('run');              // paid today
    expect(M.statusOf(e('2026-11-20', { pay: '2026-12-05' }), T)).toBe('run');
    expect(M.statusOf(e('2026-11-20', { en: '2026-12-05' }), T)).toBe('run');
    expect(M.statusOf(e('2026-11-20', { ee: '2027-06-01', en: '2026-11-25' }), T)).toBe('run');
    expect(M.statusOf(e('2026-11-20', { pay: '2026-11-29' }), T)).toBe('past');
    expect(M.statusOf(e('2026-11-29'), T)).toBe('past');
  });
  it('the same file read the next day moves the statuses (no date written in the code, D3)', () => {
    const split = (rs: M.Ev[]) => rs.find(e => e.t === 'CCCC' && e.kind === 'STOCK_SPLIT')!.status;
    expect(split(rows)).toBe('run');
    expect(split(M.buildRows(doc, rel(T, 1)))).toBe('past');
    expect(split(M.buildRows(doc, rel(T, -1)))).toBe('up');
  });
});

describe('Remarks: the file\'s figure picked by the status (UD93), never another one', () => {
  it('a past dividend shows day_v on the cum date\'s close', () => {
    const e = find('AAAA', 'DIVIDEND', x => x.status === 'past');
    expect(e.remark).toMatchObject({ g: 1, v: 1.25, main: 'Yield 1.25%', sub: `vs close ${M.fd(rel(T, -41))}`, hidden: false });
    expect(e.remark!.tip).toContain('Rp 25 ÷ 2,000');
    expect(e.remark!.tip).toContain('cum date');
  });
  it('an upcoming and a running dividend show last_v on the last close', () => {
    const up = find('AAAA', 'DIVIDEND', x => x.status === 'up'), run = find('AAAA', 'DIVIDEND', x => x.status === 'run');
    expect(up.remark).toMatchObject({ v: 1.3953, main: 'Yield 1.40%', sub: 'vs last close 27 Nov 26' });
    expect(run.remark).toMatchObject({ v: 0.4651, main: 'Yield 0.47%', sub: 'vs last close 27 Nov 26' });   // not day_v 0.4762
  });
  it('a tender offer: past on the offer period end\'s close (premium), running on the last close (discount)', () => {
    const past = find('GGGG', 'TENDER_OFFER'), run = find('FFFF', 'TENDER_OFFER');
    expect(past.status).toBe('past');
    expect(past.remark).toMatchObject({ g: 2, v: 3.3333, main: '+3.3% premium', sub: `vs close ${M.fd(rel(T, -50))}`, tone: 'up' });
    expect(run.status).toBe('run');
    expect(run.remark).toMatchObject({ v: -35.6322, main: '−35.6% discount', sub: 'vs last close 27 Nov 26', tone: 'down' });
  });
  it('a bonus share shows its new shares per 100 held; without a ratio a dash', () => {
    expect(find('AAAA', 'BONUS_SHARE').remark).toMatchObject({ g: 3, v: 3.3333, main: '+3.3% shares', sub: '1 new per 30 held' });
    expect(find('HHHH', 'BONUS_SHARE').remark).toMatchObject({ hidden: true, main: '—', sub: 'no ratio' });
  });
  it('a status other than ok hides the figure with its reason in plain words, for every status of section 6', () => {
    const want: Record<string, RegExp> = {
      upcoming: /has not come yet/, before_first_price: /2 January 2018/, no_price: /no price within 10 days/, basis_uncertain: /could not be confirmed/,
      off_grid: /IDX price step/, action_between: /different scales/, no_amount: /no amount/, not_idr: /not paid in rupiah/,
    };
    for (const [s, re] of Object.entries(want)) {
      const [short, why] = M.reasonOf(s);
      expect(short, s).toBe(W.reasonShort[s]);
      expect(why, s).toMatch(re);
      expect(why, s).not.toMatch(/withheld/);
    }
    expect(M.reasonOf('stale_price')).toEqual(['stale price', 'the figure was withheld (stale_price).']);
    const hid = (t: string, pred: (e: M.Ev) => boolean) => rows.find(e => e.t === t && e.kind === 'DIVIDEND' && pred(e))!.remark!;
    expect(hid('BBBB', e => e.d === rel(T, -60))).toMatchObject({ hidden: true, v: null, main: '—', sub: 'price not certain' });
    expect(hid('BBBB', e => e.d === rel(T, -75)).sub).toBe('price check failed');
    expect(hid('CCCC', e => e.d === '2017-05-10').sub).toBe('before 2018');
    expect(hid('CCCC', e => e.d === rel(T, -200)).sub).toBe('no price');
    expect(hid('DDDD', e => e.status === 'up')).toMatchObject({ sub: 'split in between' });   // the last close's status
    expect(hid('DDDD', e => e.cur === 'USD').sub).toBe('not in rupiah');
    expect(hid('EEEE', e => e.amt == null).sub).toBe('no amount');
    expect(hid('EEEE', e => e.d === rel(T, -150)).tip).toContain('(stale_price)');
  });
  it('a past dividend keeps its cum-date figure though the last close is on another scale', () => {
    expect(find('BBBB', 'DIVIDEND', e => e.d === '2019-05-20').remark).toMatchObject({ main: 'Yield 2.39%', hidden: false });
  });
  it('no other event has a Remarks figure', () => {
    for (const k of ['STOCK_SPLIT', 'REVERSE_SPLIT', 'RIGHT_ISSUE', 'WARRANT', M.STRUCTURED, 'RUPS', 'PUBLIC_EXPOSE', 'STOCK_BUYBACK'])
      expect(rows.filter(e => e.kind === k).every(e => e.remark === null), k).toBe(true);
  });
  it('only the figure\'s status ok shows a number: the publisher\'s null under ok is a dash too', () => {
    const d = makeDoc({ today: T, filler: 0 }) as CorpDoc, i = d.t.findIndex((t, k) => t === 'AAAA' && d.type[k] === 'DIVIDEND' && d.d[k] === rel(T, -40));
    d.day_v[i] = null;
    expect(M.remarkOf(d, i, 'DIVIDEND', 'past', false)).toMatchObject({ hidden: true, sub: 'no figure' });
  });
});

describe('tickers outside EDGE\'s stock list', () => {
  it('are kept, marked, without a name and without a price figure', () => {
    const z = find('ZZZZ', 'DIVIDEND'), y = find('YYYY', 'RUPS');
    expect(z.outside && y.outside).toBe(true);
    expect(z.name).toBeNull();
    expect(z.remark).toMatchObject({ hidden: true, sub: 'no price' });
    expect(z.remark!.tip).toMatch(/not in EDGE's stock list/);
    expect(M.lastClose(doc, rows, 'ZZZZ')).toBeNull();
    expect(find('AAAA', 'DIVIDEND').outside).toBe(false);
  });
  it('a company name "Pt …" shows as "PT …" (UD71)', () => {
    expect(find('BBBB', 'STOCK_SPLIT').name).toBe('PT Contoh Beta Tbk');
  });
});

describe('types from the file (D9, D16)', () => {
  it('a type the page does not know shows under its own name, in Other, on at first', () => {
    const other = groups.find(([c]) => c === 'oth');
    expect(other?.[1]).toEqual(['STOCK_BUYBACK']);
    expect(M.kindInfo('STOCK_BUYBACK').label).toBe('Stock buyback');
    expect(M.defaultKinds(groups).has('STOCK_BUYBACK')).toBe(true);
    expect(M.filterRows(rows, filters(), T).some(e => e.kind === 'STOCK_BUYBACK')).toBe(true);
    expect(find('HHHH', 'STOCK_BUYBACK').value).toEqual(['Rp 100', 'amount']);
  });
  it('a warrant naming its instrument is a structured warrant on its underlying, off at first', () => {
    const sw = rows.filter(e => e.kind === M.STRUCTURED);
    expect(sw.map(e => e.t)).toEqual(['FFFF', 'FFFF']);
    expect(sw[0].detail.startsWith('FFFFSWAA6')).toBe(true);
    expect(M.defaultKinds(groups).has(M.STRUCTURED)).toBe(false);
    expect(groups.find(([c]) => c === 'shr')![1]).toEqual(['STOCK_SPLIT', 'REVERSE_SPLIT', 'RIGHT_ISSUE', 'WARRANT', M.STRUCTURED]);
  });
  it('only the types the file holds are listed (no Stock dividend here)', () => {
    expect(groups.flatMap(([, k]) => k)).not.toContain('STOCK_DIVIDEND');
    expect(groups.map(([c]) => c)).toEqual(['pay', 'shr', 'own', 'dis', 'oth']);
  });
});

describe('the "New" mark', () => {
  it('is on the rows the file marks new, and only there', () => {
    const marked = rows.filter(e => e.isNew).map(e => `${e.t}:${e.kind}`).sort();
    expect(marked).toEqual(['AAAA:DIVIDEND', 'DDDD:RIGHT_ISSUE', 'FFFF:TENDER_OFFER', 'GGGG:RUPS', 'HHHH:BONUS_SHARE']);
  });
  it('the header names the round\'s end in WIB, else the load date', () => {
    expect(M.eventsTo(doc)).toEqual({ d: rel(T, -21), round: true });
    expect(M.eventsTo({ ...doc, round: null })).toEqual({ d: rel(T, -21), round: false });
  });
});

describe('filters', () => {
  it('type, status, period', () => {
    const base = M.filterRows(rows, filters(), T);
    expect(base.every(e => M.defaultKinds(groups).has(e.kind))).toBe(true);
    expect(base.every(e => e.d >= M.addMonths(T, -3))).toBe(true);
    expect(M.filterRows(rows, filters({ kinds: new Set(['DIVIDEND']) }), T).every(e => e.kind === 'DIVIDEND')).toBe(true);
    expect(M.filterRows(rows, filters({ status: new Set(['up']) }), T).every(e => e.status === 'up')).toBe(true);
    const n = (p: M.Period) => M.filterRows(rows, filters({ period: p }), T).length;
    expect(n('1m')).toBeLessThan(n('3m')); expect(n('3m')).toBeLessThan(n('1y')); expect(n('1y')).toBeLessThan(n('all'));
    // a preset window keeps every upcoming event
    expect(M.filterRows(rows, filters({ period: '1m' }), T).filter(e => e.status === 'up').length).toBe(rows.filter(e => e.status === 'up' && M.defaultKinds(groups).has(e.kind)).length);
  });
  it('a custom range bounds the key date on both sides', () => {
    const f = filters({ period: 'custom', from: rel(T, -45), to: rel(T, -10) }), got = M.filterRows(rows, f, T);
    expect(got.length).toBeGreaterThan(0);
    expect(got.every(e => e.d >= rel(T, -45) && e.d <= rel(T, -10))).toBe(true);
    expect(M.filterRows(rows, filters({ period: 'custom', from: rel(T, 10), to: '' }), T).every(e => e.d >= rel(T, 10))).toBe(true);
  });
  it('a month back keeps the day inside the month', () => {
    expect(M.addMonths('2026-03-31', -1)).toBe('2026-02-28');
    expect(M.addMonths('2024-03-31', -1)).toBe('2024-02-29');
    expect(M.addMonths('2026-01-15', -3)).toBe('2025-10-15');
    expect(M.addMonths('2026-11-30', -12)).toBe('2025-11-30');
  });
  it('a ticker or company search shows every date of the stock, the Period paused (D4, UD92)', () => {
    const f = filters({ q: 'bbbb' });
    expect(M.scopeOf(f)).toEqual({ period: false, kinds: true });
    const got = M.filterRows(rows, f, T);
    expect(got.some(e => e.d === '2019-05-20')).toBe(true);
    expect(got.every(e => e.t === 'BBBB')).toBe(true);
    expect(M.filterRows(rows, filters({ q: 'contoh beta' }), T).length).toBe(got.length);
    // the types still apply, and what they hide is counted for the note
    expect(M.filterRows(rows, filters({ q: 'AAAA' }), T).length).toBe(4);
    expect(M.hiddenByKind(rows, filters({ q: 'AAAA' }), T)).toBe(1);
    expect(M.hiddenByKind(rows, filters(), T)).toBe(0);
  });
  it('a keyword search covers every type and date (D4): "jakarta" finds the meetings that start off', () => {
    const f = filters({ kw: 'Jakarta' });
    expect(M.scopeOf(f)).toEqual({ period: false, kinds: false });
    expect(M.filterRows(rows, f, T).map(e => e.t).sort()).toEqual(['AAAA', 'GGGG', 'GGGG', 'YYYY']);
    expect(M.filterRows(rows, filters({ kw: 'FFFFSWBB7' }), T).length).toBe(1);   // a structured warrant code, two years back
  });
  it('the status counts follow the other filters', () => {
    const c = M.statusCounts(rows, filters(), T);
    expect(c.up + c.run + c.past).toBe(M.filterRows(rows, filters(), T).length);
    expect(c.run).toBeGreaterThan(0);
  });
});

describe('the sort: one column (D5)', () => {
  it('a click sorts by that column, a second reverses, another column starts again', () => {
    let s = M.DEFAULT_SORT;
    expect(s).toEqual({ k: 'key', d: -1 });
    s = M.nextSort(s, 'rmk'); expect(s).toEqual({ k: 'rmk', d: -1 });
    s = M.nextSort(s, 'rmk'); expect(s).toEqual({ k: 'rmk', d: 1 });
    s = M.nextSort(s, 'tk'); expect(s).toEqual({ k: 'tk', d: 1 });
    s = M.nextSort(s, 'tk'); expect(s).toEqual({ k: 'tk', d: -1 });
  });
  it('blanks stand last in both directions', () => {
    for (const k of ['rmk', 'val', 'pay', 'per', 'cum'] as M.SortKey[]) for (const d of [1, -1] as const) {
      const out = M.sortRows(rows, { k, d }), key = (e: M.Ev) => (k === 'rmk' ? (e.remark && !e.remark.hidden ? 1 : 0) : k === 'val' ? (e.value[0] ? 1 : 0) : (k === 'per' ? e.st : (e as any)[k]) ? 1 : 0);
      const flags = out.map(key);
      expect(flags.every((f, i) => !i || f <= flags[i - 1]), `${k} ${d}`).toBe(true);
    }
  });
  it('Remarks compare within one figure: yields, then premiums, then bonus shares, each in the direction', () => {
    for (const d of [1, -1] as const) {
      const shown = M.sortRows(rows, { k: 'rmk', d }).filter(e => e.remark && !e.remark.hidden);
      const g = shown.map(e => e.remark!.g);
      expect(g.every((x, i) => !i || x >= g[i - 1])).toBe(true);
      const y = shown.filter(e => e.remark!.g === 1).map(e => e.remark!.v as number);
      expect(y.every((v, i) => !i || (d === 1 ? v >= y[i - 1] : v <= y[i - 1]))).toBe(true);
    }
  });
  it('a key-date tie goes to the ticker, and the default is the newest key date first', () => {
    const out = M.sortRows(rows, M.DEFAULT_SORT);
    expect(out.every((e, i) => !i || e.d <= out[i - 1].d)).toBe(true);
    const tie = M.sortRows(rows, { k: 'stat', d: 1 });
    expect(tie.map(e => e.status).every((s, i, a) => !i || ['up', 'run', 'past'].indexOf(s) >= ['up', 'run', 'past'].indexOf(a[i - 1]))).toBe(true);
  });
});

describe('the cells', () => {
  it('two meetings of one day differ by time and venue (D11); no fiscal year (D12)', () => {
    const m = rows.filter(e => e.t === 'GGGG' && e.kind === 'RUPS').map(e => e.detail);
    expect(m).toEqual(['10:00 WIB · Hotel Contoh, Jalan Contoh No. 1, Jakarta Selatan', '14:00 WIB · Gedung Contoh Lantai 5, Jakarta Pusat']);
    expect(find('HHHH', 'PUBLIC_EXPOSE').detail).toBe('09:30 WIB · Online (Zoom)');
    expect(M.timeText('09:00 - selesai')).toBe('09:00 - selesai');
    expect(rows.some(e => /fiscal|FY/i.test(e.detail + e.value.join() + e.period.join()))).toBe(false);
  });
  it('the value, the period and the exercise window', () => {
    expect(find('DDDD', 'RIGHT_ISSUE').value).toEqual(['Rp 310', '2 : 1 rights']);
    expect(find('BBBB', 'STOCK_SPLIT').value).toEqual(['1 : 5', 'old : new']);
    expect(find('FFFF', 'TENDER_OFFER').value).toEqual(['Rp 56', '10.5% of shares']);
    expect(find('FFFF', 'TENDER_OFFER').detail).toBe('Rp 56 · 1,250,000 shares sought');
    expect(find('DDDD', 'DIVIDEND', e => e.cur === 'USD').value).toEqual(['USD 0.0125', 'per share']);
    const w = find('EEEE', 'WARRANT');
    expect(w.period[0]).toBe(M.range(rel(T, -30), rel(T, 60)));
    expect(w.period[1]).toBe(`exercise ${M.range(rel(T, 10), rel(T, 300))}`);
    expect(M.range('2026-12-20', '2027-01-05')).toBe('20 Dec 26 – 5 Jan 27');
    expect(M.range('2026-11-20', '2026-12-05')).toBe('20 Nov – 5 Dec 26');
    expect(M.signed(-35.6322, 1)).toBe('−35.6%');
  });
});

describe('the history (all dates, D6, D14)', () => {
  it('groups by year with Upcoming on top, every date, the selected types or all', () => {
    const sel = M.historyOf(rows, 'AAAA', M.defaultKinds(groups)), every = M.historyOf(rows, 'AAAA', null);
    expect(sel[0].label).toBe('Upcoming');
    expect(sel.reduce((a, g) => a + g.items.length, 0)).toBe(4);
    expect(every.reduce((a, g) => a + g.items.length, 0)).toBe(5);
    expect(every.map(g => g.label)).toEqual(['Upcoming', '2026', '2025']);
  });
  it('the last close comes from the file\'s payout rows', () => {
    expect(M.lastClose(doc, rows, 'AAAA')).toEqual({ c: 2150, d: rel(T, -3) });
    expect(M.lastClose(doc, rows, 'HHHH')).toBeNull();
  });
});

describe('the file\'s shape', () => {
  it('a document without its columns is refused before the page reads it', () => {
    expect(M.shapeOk(doc)).toBe(true);
    expect(M.shapeOk({ t: ['A'], type: [], d: ['2026-01-01'], stocks: {} })).toBe(false);
    expect(M.shapeOk(null)).toBe(false);
  });
});
