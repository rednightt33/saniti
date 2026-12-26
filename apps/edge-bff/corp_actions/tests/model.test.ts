/* EXEC-CORP-ACTION F5: the page's rules on the made-up document (tests/fixture/make.mjs), "today" fixed: the status from
   today in WIB, the Remarks figure each status picks and the reasons of the hidden ones, the filters and their scope while
   searching (D4), the one-column sort with blanks last (D5), the tickers outside EDGE's list, a type the page does not know
   (D9), the "New" mark, the history (D6, D14) and the meetings of one day (D11). */
import { describe, expect, it } from 'vitest';
import * as M from '../src/model.ts';
import type { CorpDoc } from '../src/types.ts';
import { W } from '../src/words.ts';
// @ts-ignore: a plain module of the tests
import { makeDoc, makeParts, rel } from './fixture/make.mjs';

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
      upcoming: /has not come yet/, before_first_price: /2 January 2018/, no_price: /within 10 days before it.*prices stop before it/, no_date: /no reference date/, basis_uncertain: /could not be confirmed/,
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
  it('UD104 B: a tender discount below -80 % says "check the terms"; at -80 % or above it does not', () => {
    const d = makeDoc({ today: T, filler: 0 }) as CorpDoc, i = d.t.findIndex((t, k) => t === 'GGGG' && d.type[k] === 'TENDER_OFFER' && d.d[k] === rel(T, -80));
    d.day_v[i] = -98.15;
    const deep = M.remarkOf(d, i, 'TENDER_OFFER', 'past', false)!;
    expect(deep).toMatchObject({ check: true, main: '−98.2% discount', hidden: false });
    expect(deep.tip).toContain('check the offer');
    d.day_v[i] = -80;
    expect(M.remarkOf(d, i, 'TENDER_OFFER', 'past', false)!.check).toBeUndefined();
    expect(M.TENDER_CHECK_BELOW).toBe(-80);
  });
  it('an upcoming figure stands on the market\'s last close, never on one of a stock whose prices stopped (check round 2026-12-26, B6-F1)', () => {
    const d = makeDoc({ today: T, filler: 0 }) as CorpDoc, i = d.t.findIndex((_, k) => d.type[k] === 'DIVIDEND' && (d as any).last_s[k] === 'ok' && d.d[k] > T);
    expect(i).toBeGreaterThanOrEqual(0); d.prices_through = T; (d as any).last_d[i] = rel(T, -M.STALE_DAYS); expect(M.remarkOf(d, i, 'DIVIDEND', 'upcoming', false)!.hidden).toBe(false);
    (d as any).last_d[i] = rel(T, -M.STALE_DAYS - 1); expect(M.remarkOf(d, i, 'DIVIDEND', 'upcoming', false)).toMatchObject({ hidden: true, sub: 'no price', v: null });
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

const newOf = (d: CorpDoc) => M.buildRows(d, T).filter(e => e.isNew).map(e => e.i);
describe('the "New" mark', () => {
  it('is on the rows the file marks new, and only there', () => {
    const marked = rows.filter(e => e.isNew).map(e => `${e.t}:${e.kind}`).sort();
    expect(marked).toEqual(['AAAA:DIVIDEND', 'DDDD:RIGHT_ISSUE', 'FFFF:TENDER_OFFER', 'GGGG:RUPS', 'HHHH:BONUS_SHARE']);
  });
  it('the header names the latest committed round\'s end in WIB (ca-check1 B-1), else the round that added events, else the load date', () => {
    expect(M.eventsTo(doc)).toEqual({ d: rel(T, -7), src: 'loaded' });          // a later round that added nothing
    expect(M.eventsTo({ ...doc, loaded_round: undefined })).toEqual({ d: rel(T, -21), src: 'round' });   // a file before it
    expect(M.eventsTo({ ...doc, loaded_round: null, round: null })).toEqual({ d: rel(T, -21), src: 'file' });
    expect(newOf(makeDoc({ today: T, loaded: false }) as CorpDoc)).toEqual(newOf(doc));    // the New mark keeps the round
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

describe('the sort: multiple columns (T9 multiple, UI-ENHANCE-BATCH 8; the shared rule of shared/table-sort.ts)', () => {
  it('a click adds a column, a second reverses it, a third takes it out; no column is the default order', () => {
    let s: M.Sort[] = [];
    expect(M.isDefaultSort(s)).toBe(true); expect(M.shownSort(s)).toEqual([M.DEFAULT_SORT]);
    s = M.sortBy(s, 'rmk'); expect(s).toEqual([{ k: 'rmk', dir: -1 }]);
    s = M.sortBy(s, 'tk'); expect(s).toEqual([{ k: 'rmk', dir: -1 }, { k: 'tk', dir: 1 }]);
    s = M.sortBy(s, 'rmk'); expect(s).toEqual([{ k: 'rmk', dir: 1 }, { k: 'tk', dir: 1 }]);
    s = M.sortBy(s, 'rmk'); expect(s).toEqual([{ k: 'tk', dir: 1 }]);
    s = M.sortBy(s, 'tk'); s = M.sortBy(s, 'tk'); expect(M.isDefaultSort(s)).toBe(true);
    // the default column turns round on its first click (its default order is its first)
    expect(M.sortBy([], 'key')).toEqual([{ k: 'key', dir: 1 }]);
    expect(M.sortBy([{ k: 'key', dir: 1 }], 'key')).toEqual([]);
  });
  it('two keys: the second orders the rows the first leaves tied', () => {
    const out = M.sortRows(rows, [{ k: 'stat', dir: 1 }, { k: 'tk', dir: 1 }]);
    for (let i = 1; i < out.length; i++) if (out[i].status === out[i - 1].status) expect(out[i - 1].t.localeCompare(out[i].t)).toBeLessThanOrEqual(0);
  });
  it('blanks stand last in both directions', () => {
    for (const k of ['rmk', 'val', 'pay', 'per', 'cum'] as M.SortKey[]) for (const d of [1, -1] as const) {
      const out = M.sortRows(rows, { k, dir: d }), key = (e: M.Ev) => (k === 'rmk' ? (e.remark && !e.remark.hidden ? 1 : 0) : k === 'val' ? (e.value[0] ? 1 : 0) : (k === 'per' ? e.st : (e as any)[k]) ? 1 : 0);
      const flags = out.map(key);
      expect(flags.every((f, i) => !i || f <= flags[i - 1]), `${k} ${d}`).toBe(true);
    }
  });
  it('Remarks compare within one figure: yields, then premiums, then bonus shares, each in the direction', () => {
    for (const d of [1, -1] as const) {
      const shown = M.sortRows(rows, { k: 'rmk', dir: d }).filter(e => e.remark && !e.remark.hidden);
      const g = shown.map(e => e.remark!.g);
      expect(g.every((x, i) => !i || x >= g[i - 1])).toBe(true);
      const y = shown.filter(e => e.remark!.g === 1).map(e => e.remark!.v as number);
      expect(y.every((v, i) => !i || (d === 1 ? v >= y[i - 1] : v <= y[i - 1]))).toBe(true);
    }
  });
  it('a key-date tie goes to the ticker, and the default is the newest key date first', () => {
    const out = M.sortRows(rows, M.DEFAULT_SORT);
    expect(out.every((e, i) => !i || e.d <= out[i - 1].d)).toBe(true);
    const tie = M.sortRows(rows, { k: 'stat', dir: 1 });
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
    // rule 7, shared/fmt.ts: the percent, the price, a count; a figure with its own decimals (dec) keeps at most dp of them
    expect(M.pct(-35.6322, 1)).toBe('−35.6%');
    expect(M.price(2150)).toBe('2,150');
    expect(M.count(1250000)).toBe('1,250,000');
    expect([M.dec(5, 4), M.dec(2.5, 4), M.dec(0.0125, 4), M.dec(1234.5, 2), M.dec(-3.25, 2), M.dec(null)]).toEqual(['5', '2.5', '0.0125', '1,234.5', '−3.25', '']);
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
  it('the last close: the file\'s closes of every stock (ca-check1 I-4), else the payout rows of a file before them', () => {
    expect(M.lastClose(doc, rows, 'AAAA')).toEqual({ c: doc.closes!.AAAA[1], d: rel(T, -3) });
    expect(M.lastClose(doc, rows, 'GGGG')).toEqual({ c: doc.closes!.GGGG[1], d: rel(T, -3) });   // a stock with a meeting only too
    expect(M.lastClose(doc, rows, 'HHHH')).toBeNull();                                            // no stored price
    expect(M.lastClose(doc, rows, 'ZZZZ')).toBeNull();                                            // outside the list
    const old = makeDoc({ today: T, closes: false }) as CorpDoc, oldRows = M.buildRows(old, T);
    expect(M.lastClose(old, oldRows, 'AAAA')).toEqual({ c: 2150, d: rel(T, -3) });
    expect(M.lastClose(old, oldRows, 'HHHH')).toBeNull();
  });
});

describe('ca-check1 fixes of the model', () => {
  it('I-1: a search equal to a ticker shows that ticker only; a name search ignores "PT" and "Tbk"', () => {
    const got = M.filterRows(rows, all({ q: 'aaaa' }), T);
    expect(got.length).toBeGreaterThan(0);
    expect(new Set(got.map(e => e.t))).toEqual(new Set(['AAAA']));
    // a name that holds another ticker's letters is not found by an exact ticker search
    const named = [{ ...rows[0], t: 'XYZW', nameU: M.nameKey('PT Aaaa Makmur Tbk'), i: 99999 } as M.Ev, ...rows];
    expect(M.filterRows(named, all({ q: 'AAAA' }), T).some(e => e.t === 'XYZW')).toBe(false);
    expect(M.filterRows(named, all({ q: 'makmur' }), T).map(e => e.t)).toEqual(['XYZW']);
    // "PT" or "Tbk" alone matches no company by its name (tickers holding the letters still match)
    expect(M.filterRows(rows, all({ q: 'PT' }), T)).toEqual([]);
    expect(M.filterRows(rows, all({ q: 'Tbk' }), T)).toEqual([]);
    expect(M.nameKey('PT Bank Rakyat Indonesia (Persero) Tbk')).toBe('BANK RAKYAT INDONESIA');
    expect(M.exactTicker(' bbbb ', M.tickersOf(rows))).toBe('BBBB');
    expect(M.exactTicker('BBB', M.tickersOf(rows))).toBeNull();
    // the status counts and the hidden-by-type count follow the same rule
    const c = M.statusCounts(rows, all({ q: 'AAAA' }), T);
    expect(c.up + c.run + c.past).toBe(got.length);
  });
  it('I-2: a blank Period sorts last in both directions (meetings have a start date the cell does not show)', () => {
    for (const d of [1, -1] as const) {
      const out = M.sortRows(rows, { k: 'per', dir: d }).map(e => (e.period[0] ? 1 : 0));
      expect(out.every((f, i) => !i || f <= out[i - 1]), `per ${d}`).toBe(true);
      expect(M.sortRows(rows, { k: 'per', dir: d }).filter(e => e.kind === 'RUPS').every(e => !e.period[0])).toBe(true);
    }
  });
  it('I-2: the Value key is what the cell shows: a ratio for a split or bonus share, the amount else, blank last', () => {
    for (const d of [1, -1] as const) {
      const out = M.sortRows(rows, { k: 'val', dir: d }).map(e => (e.value[0] ? 1 : 0));
      expect(out.every((f, i) => !i || f <= out[i - 1]), `val ${d}`).toBe(true);
    }
  });
  it('I-20: an amount of 0 is the source\'s "none": a dash, sorted last', () => {
    const z = find('EEEE', 'DIVIDEND', e => e.amt === 0);
    expect(z.value).toEqual(['', '']);
    expect(z.detail).toBe('');
    expect(M.sortRows(rows, { k: 'val', dir: 1 }).findIndex(e => e === z)).toBeGreaterThan(M.sortRows(rows, { k: 'val', dir: 1 }).findIndex(e => !e.value[0]) - 1);
    expect(z.remark).toMatchObject({ hidden: true, sub: 'no amount' });
  });
  it('I-5, D-2: the tooltip names the session the figure used when it is not the cum date or the offer period\'s end', () => {
    const before = find('CCCC', 'DIVIDEND', e => e.d === rel(T, -100));
    expect(before.remark).toMatchObject({ main: 'Yield 2.00%', sub: `vs close ${M.fd(rel(T, -104))}` });
    expect(before.remark!.tip).toBe(`Rp 8 ÷ 400, the price traded at the close of ${M.fdl(rel(T, -104))} (the last close before the cum date, ${M.fdl(rel(T, -101))}) = 2.00%.`);
    const on = find('AAAA', 'DIVIDEND', e => e.status === 'past');
    expect(on.remark!.tip).toContain('(the cum date)');
    const t = find('FFFF', 'TENDER_OFFER', e => e.status === 'past');
    expect(t.remark!.tip).toContain(`(the last close before the offer period's end, ${M.fdl(rel(T, -110))})`);
    expect(find('GGGG', 'TENDER_OFFER', e => e.d === rel(T, -80)).remark!.tip).toContain("(the offer period's end)");
  });
  it('no_date: a tender without its end date says so; D-1: a past figure an older file calls upcoming is "no price"', () => {
    expect(find('GGGG', 'TENDER_OFFER', e => e.d === rel(T, -160)).remark).toMatchObject({ hidden: true, sub: 'no date' });
    const stale = find('FFFF', 'DIVIDEND', e => e.d === rel(T, -130));
    expect(stale.status).toBe('past');
    expect(stale.remark).toMatchObject({ hidden: true, sub: 'no price' });
    expect(stale.remark!.tip).toMatch(/prices stop before it/);
  });
  it('figures with six decimals are rounded once, at display (D-3)', () => {
    const d = makeDoc({ today: T, filler: 0 }) as CorpDoc, i = d.t.findIndex((t, k) => t === 'AAAA' && d.type[k] === 'DIVIDEND' && d.d[k] === rel(T, -40));
    d.day_v[i] = 1.714985;
    expect(M.buildRows(d, T).find(e => e.i === i)!.remark!.main).toBe('Yield 1.71%');
  });
  it('I-19: the time to the next midnight in WIB', () => {
    expect(M.msToMidnightWIB(new Date('2026-11-30T16:59:00Z'))).toBe(60e3);
    expect(M.msToMidnightWIB(new Date('2026-11-30T17:00:00Z'))).toBe(86400e3);
  });
});

describe('the file\'s shape', () => {
  it('a document without its columns is refused before the page reads it', () => {
    expect(M.shapeOk(doc)).toBe(true);
    expect(M.shapeOk({ t: ['A'], type: [], d: ['2026-01-01'], stocks: {} })).toBe(false);
    expect(M.shapeOk(null)).toBe(false);
  });
});

/* ERRORS M653 item 5: the page draws from the recent part of the file and joins the older part after */
describe('the two parts of the file', () => {
  const { recent, older } = makeParts(doc) as { recent: CorpDoc; older: CorpDoc }, from = recent.part!.from;
  const strip = (e: M.Ev) => ({ ...e, i: -1 });
  it('the recent part alone answers the default view and every window that starts inside it', () => {
    expect(from).toBe('2026-08-01');                                        // three months before the month of the last close
    expect(M.coveredBy(from, filters(), T)).toBe(true);                     // 3M, the page's default
    expect(M.coveredBy(from, filters({ period: '1m' }), T)).toBe(true);
    expect(M.coveredBy(from, filters({ period: 'custom', from, to: '' }), T)).toBe(true);
    // the same rows either way: the default view of the recent part is the default view of the whole file
    const part = M.buildRows(recent, T), key = (e: M.Ev) => `${e.t}|${e.kind}|${e.d}|${e.value[0]}`;
    for (const f of [filters(), filters({ period: '1m' })])
      expect(M.filterRows(part, f, T).map(key).sort()).toEqual(M.filterRows(rows, f, T).map(key).sort());
    expect(M.statusCounts(part, filters(), T)).toEqual(M.statusCounts(rows, filters(), T));
    // any later day too: the window only moves forward
    expect(M.coveredBy(from, filters(), rel(T, 400))).toBe(true);
  });
  it('a search, a longer period, every date or a window that starts before the part wait for the older part', () => {
    for (const f of [filters({ period: '1y' }), filters({ period: 'all' }), filters({ q: 'AAAA' }), filters({ kw: 'meeting' }),
      filters({ period: 'custom', from: rel(from, -1), to: '' }), filters({ period: 'custom', from: '', to: T })])
      expect(M.coveredBy(from, f, T), JSON.stringify([f.period, f.from, f.q, f.kw])).toBe(false);
    // with every row held (the whole file, or both parts joined) nothing waits
    expect(M.coveredBy(null, filters({ period: 'all', q: 'AAAA' }), T)).toBe(true);
  });
  it('joined, the two parts give the whole file\'s rows: the recent rows keep their place, the older ones follow', () => {
    expect(M.olderOk(older, recent)).toBe(true);
    const part = M.buildRows(recent, T), joined = M.withOlder(recent, older);
    const both = part.concat(M.buildRows(joined, T, recent.t.length));
    expect(joined.part).toBeUndefined();
    expect(both).toHaveLength(rows.length);
    expect(both.slice(0, part.length)).toEqual(M.buildRows(joined, T).slice(0, part.length));      // row i stays row i
    expect(both.map(strip).map(e => JSON.stringify(e)).sort()).toEqual(rows.map(strip).map(e => JSON.stringify(e)).sort());
    expect(both.map(e => e.i)).toEqual(both.map((_, i) => i));
    // built in slices, the older rows are the same
    const sliced: M.Ev[] = [];
    for (let i = recent.t.length; i < joined.t.length; i += 7) sliced.push(...M.buildRows(joined, T, i, i + 7));
    expect(part.concat(sliced)).toEqual(both);
    // the figures read by row number (the Remarks, the last close) are the whole file's
    const whole = new Map(rows.map(e => [`${e.t}|${e.kind}|${e.d}|${e.ins}|${e.amt}`, e.remark]));
    for (const e of both) expect(e.remark, `${e.t} ${e.d}`).toEqual(whole.get(`${e.t}|${e.kind}|${e.d}|${e.ins}|${e.amt}`));
    expect(M.kindsOf(joined, both)).toEqual(groups);
    for (const t of ['AAAA', 'BBBB']) expect(M.historyOf(both, t, null).map(g => [g.label, g.items.length])).toEqual(M.historyOf(rows, t, null).map(g => [g.label, g.items.length]));
  });
  it('the footnote\'s totals are the publication\'s before the older part arrives and the same after', () => {
    const part = M.buildRows(recent, T), after = M.totals(doc, rows, true);
    expect(M.totals(recent, part, false)).toEqual(after);
    expect(M.totals(recent, part, true).events).toBe(part.length);           // counted from the rows once they are all held
    expect(after.events).toBe(rows.length);
  });
  it('an older part of another publication, of another window or with short columns is refused', () => {
    expect(M.olderOk({ ...older, part: { ...older.part, set: 'another' } }, recent)).toBe(false);
    expect(M.olderOk({ ...older, part: { ...older.part, from: '2020-01-01' } }, recent)).toBe(false);
    expect(M.olderOk({ ...older, part: { ...older.part, of: 'recent' } }, recent)).toBe(false);
    expect(M.olderOk({ ...older, d: older.d.slice(1) }, recent)).toBe(false);
    expect(M.olderOk(null, recent)).toBe(false);
    expect(M.olderOk(older, doc)).toBe(false);                               // the whole file has no older part
  });
});

/* The check of 2026-12-23 (KNOWN SLOP KS-01): a ratio filed in whole share counts was wider than its cell and cut */
describe('a ratio is never cut', () => {
  it('whole share counts read per one share of the smaller side, the counts in the tooltip', () => {
    expect(M.ratio(691_000_000_000, 2_397_134_055)).toBe('288.2609 : 1'); expect(M.ratioCounts(691_000_000_000, 2_397_134_055)).toBe('691,000,000,000 : 2,397,134,055');
    expect(M.ratio(1_000_000, 4_200_000)).toBe('1 : 4.2');
    expect(M.ratio(450_721, 453_538)).toBe('450,721 : 453,538'); expect(M.ratioCounts(450_721, 453_538)).toBe('');
    expect(M.ratio(1, 5)).toBe('1 : 5'); expect(M.ratio(2.5, 1)).toBe('2.5 : 1'); expect(M.ratio(null, 5)).toBe(''); expect(M.ratio(0, 5_000_000)).toBe('0 : 5,000,000');
  });
});
