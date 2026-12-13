/* EXEC-LEADERBOARD, check C1207 (the user's order 2026-12-07; fix round FX-B): each fix proved on a case other than the one
   the checker saw, by its mechanism (AGENTS.md "Findings and fixes" rule 1). The page's state is set from the made-up
   files of tests/fixture/make.mjs, whose worker groups hold their own 300 broker dates as in production. */
import { beforeEach, describe, expect, it } from 'vitest';
import { S, W0 } from '../src/state.ts';
import * as C from '../src/ctx.ts';
import * as P from '../src/panels.ts';
import { b1Data, b6Rows } from '../src/cards.ts';
import { placeLabel, sessAt, spaceTicks, symlog, symTicks, textW, treemap } from '../src/charts.ts';
import { answer, DataError, groupKey, readBase, readDaily, readGroup, readNonReg, refusalText } from '../src/data.ts';
import { dLong, pctNz as pct, rp, int, snum, times } from '../src/fmt.ts';
import { pct as sharedPct, rp as sharedRp, int as sharedInt } from '../../shared/fmt.ts';
import { nrMarket } from '../src/model.ts';
import { W } from '../src/words.ts';
// @ts-ignore: a plain module of the tests
import { build } from './fixture/make.mjs';

const B = build({ stocks: 80 });
const calls: Record<string, number> = {};
const never = (k: string) => () => { calls[k] = (calls[k] ?? 0) + 1; return new Promise<never>(() => {}) };
function boot() {
  for (const k of Object.keys(calls)) delete calls[k];
  S.src = { base: never('base'), daily: never('daily'), nonregRecent: never('nonregRecent'), nonreg: never('nonreg'), group: never('group'), custom: never('custom'), reset: () => {} } as never;
  S.base = { ok: readBase(B.files['overview-meta'], B.files['overview-series'], B.files['leaderboard-day']) };
  S.daily = { ok: readDaily(B.files['overview-stocks']) };
  S.nonreg = { ok: readNonReg(B.files['leaderboard-nonreg-recent']) };
  S.nonregFull = null; S.groups.clear(); S.customs.clear(); C.retryAll();
  S.daily = { ok: readDaily(B.files['overview-stocks']) }; S.nonreg = { ok: readNonReg(B.files['leaderboard-nonreg-recent']) };
  S.tab = 'flow'; S.gate = 5e8; S.uni = { sec: [], ind: [], idx: [] }; S.who = { inv: 'F', brk: 'all', sel: [], cls: 'all', bcl: '' };
  S.blk = { board: 'all', floor: 0, brk: 'all', sel: [], cls: 'all' }; S.w = { ...W0 }; S.cust = { from: '', to: '', fixed: false };
}
const BD = '2026-11-09', tick = () => new Promise(r => setTimeout(r, 0));
beforeEach(boot);

describe('E01: a window\'s figures and its chart\'s dates come from one group', () => {
  it('a worker group\'s day figures carry its own 300 dates; the page\'s carry overview-stocks\' 281; the page\'s group is untouched', () => {
    const who = { inv: 'F' as const, brk: 'sel' as const, sel: ['CC-F', 'YP-F'], cls: 'all' as const }, k = groupKey({ inv: 'F', brokers: ['CC-F', 'YP-F'], cls: 'all' });
    S.groups.set(k, { ok: readGroup(k, B.group(k)) });
    const win = P.dayFigs(who) as P.DayFig[], page = P.dayFigs() as P.DayFig[];
    expect(win[0].dates).toHaveLength(300); expect(page[0].dates).toHaveLength(281);
    for (const x of [win[0], page[0]]) { expect(x.dates[x.E]).toBe(BD); expect(x.a).toHaveLength(x.dates.length) }
    // the window's chart: 60 nets on 60 dates of the same list (the defect drew 60 nets on 41 dates of the page's list)
    const x = win[0], a = x.E - 59;
    expect(x.dates.slice(a, x.E + 1)).toHaveLength(60); expect((x.a as unknown[]).slice(a, x.E + 1)).toHaveLength(60);
    expect(S.who).toEqual({ inv: 'F', brk: 'all', sel: [], cls: 'all', bcl: '' });
  });
  it('UD165 a: a class chosen in the box asks the class with its investor types; brokers chosen with theirs', () => {
    const both = { inv: 'F' as const, brk: 'sel' as const, sel: [], cls: 'all' as const, bcl: 'niche:DF' };
    expect(C.askOf(both)).toEqual({ inv: 'all', brokers: [], cls: 'niche' });
    expect(groupKey(C.askOf(both))).toBe('all|all|||niche');
    expect(groupKey(C.askOf({ ...both, bcl: 'inst:D' }))).toBe('d|all|||inst');
    expect(groupKey(C.askOf({ ...both, bcl: '', sel: ['AK-F', 'BK-D'] }))).toBe('mix|sel||AKFBKD|all');
    expect(C.groupDesc(both)).toBe('All investors · niche brokers only');
    // a class word of another shape is not a class: the chosen brokers (none here) are asked
    expect(C.askOf({ ...both, bcl: 'gold:DF' })).toEqual({ inv: 'F', brokers: [], cls: 'all' });
  });
  it('a group\'s 10D and Custom net are summed on the group\'s own dates', () => {
    const who = { inv: 'F' as const, brk: 'all' as const, sel: [], cls: 'inst' as const }, k = groupKey({ inv: 'F', brokers: [], cls: 'inst' });
    S.groups.set(k, { ok: readGroup(k, B.group(k)) });
    const g = C.group(who), d = g.daily() as { dates: string[]; get(t: string): (number | null)[] | undefined }, s = C.base().stocks[0], a = d.get(s.t)!;
    const want = a.slice(290, 300).reduce((p: number, v) => p + (v ?? 0), 0);
    expect(g.net(s, '10')).toBeCloseTo(want, 3);
    S.cust = { from: d.dates[280], to: BD, fixed: false };
    expect(g.net(s, 'c')).toBeCloseTo(a.slice(280).reduce((p: number, v) => p + (v ?? 0), 0), 3);
  });
});

describe('E02: the per-session chart\'s session under the pointer', () => {
  it('full view and zoomed: the session of the slot under the pointer, kept inside the sessions in view', () => {
    expect(sessAt(58, 58, 600, 0, 60, 60)).toBe(0);
    expect(sessAt(58 + 599, 58, 600, 0, 60, 60)).toBe(59);
    expect(sessAt(58 + 300, 58, 600, 0, 60, 60)).toBe(30);
    expect(sessAt(58, 58, 600, 10, 20, 60)).toBe(10);                     // zoomed to sessions 10..19
    expect(sessAt(58 + 600, 58, 600, 10, 20, 60)).toBe(19);
    expect(sessAt(0, 58, 600, 10, 20, 60)).toBe(10);                      // left of the plot: the first in view
  });
});

describe('texts (E05, D09, D12, D13)', () => {
  const sentences = (t: string) => t.split(/(?<=[.;])\s+/).map(x => x.trim().replace(/[.;]$/, '')).filter(Boolean);
  it('no sentence of a panel stands in both its How to read and its Basis (E05)', () => {
    for (const p of Object.values(P.PANELS)) { const f = new Set(sentences(p.foot())); expect(sentences(p.read).filter(x => f.has(x)), p.id).toEqual([]) }
  });
  it('no subtitle repeats its title (D13)', () => {
    for (const p of Object.values(P.PANELS)) { const t = p.title().toLowerCase(), s = p.sub().toLowerCase(); if (s) expect(s.includes(t), `${p.id}: ${s}`).toBe(false) }
  });
  it('a window of 20 broker sessions is called 1M on every control (D09)', () => {
    for (const p of Object.values(P.PANELS)) for (const [v, t] of p.ctl?.opts ?? []) if (v === '20' && p.ctl!.label === W.win.label) expect(t, p.id).toBe('1M');
    S.w.f6 = '20'; S.w.p5 = '20';
    expect(P.PANELS.f6.sub()).toMatch(/· 1M ·/); expect(P.PANELS.p5.sub()).toMatch(/· 1M ·/);
  });
  it('every subtitle of a window that ends at the broker date names the date; a one-session Custom range is one date (D12)', () => {
    for (const p of Object.values(P.PANELS)) { const s = p.sub(); if (s) expect(s, p.id).toMatch(/to 9 Nov/) }
    S.cust = { from: '2026-11-06', to: '2026-11-06', fixed: false };
    expect(C.custLabel()).toBe('6 Nov');
    S.w.f1 = 'c'; expect(P.PANELS.f1.sub()).toMatch(/over 6 Nov$/);
  });
});

describe('charts (D07, D08, F10)', () => {
  it('a treemap tile shows a label only where it fits (D07)', () => {
    const row = (t: string, txt: string) => ({ t, v: 1, txt, tone: 'up' as const });
    expect(treemap([row('AMMN', '−Rp 25.3B')], 30, 60, null)).not.toMatch(/<text/);
    const mid = treemap([row('AMMN', '−Rp 25.3B')], 52, 60, null);
    expect(mid).toMatch(/class="tmt/); expect(mid).not.toMatch(/class="tmv/);             // the ticker fits, the value not
    expect(treemap([row('AMMN', '−Rp 25.3B')], 200, 100, null)).toMatch(/class="tmv/);
  });
  it('axis labels never run into each other: 0 stays, the ticks nearest it go first (D08)', () => {
    const t = symTicks(symlog(-2e12), symlog(2e12)), at = (w: number) => (u: number) => w / 2 + (u / symlog(2e12)) * (w / 2);
    const narrow = spaceTicks(t, at(240), s => textW(s, 10.5)).map(x => x[1]);
    expect(narrow).toContain('0'); expect(narrow).not.toContain('+1B'); expect(narrow).not.toContain('−1B');
    expect(spaceTicks(t, at(4000), s => textW(s, 10.5))).toHaveLength(t.length);           // room for all: every tick
    const kept = spaceTicks(t, at(500), s => textW(s, 10.5)).map(([u, s]) => [at(500)(u), textW(s, 10.5)]);
    for (let i = 1; i < kept.length; i++) expect(kept[i][0] - kept[i][1] / 2).toBeGreaterThanOrEqual(kept[i - 1][0] + kept[i - 1][1] / 2);
  });
  it('a dot\'s label goes where it fits: the top right dot gets one below left (F10)', () => {
    const plot = { L: 56, R: 1000, T: 10, B: 400 };
    expect(placeLabel(500, 200, 3, 30, plot, [])).toEqual([505, 186, 30, 11]);             // above right, as before
    const b = placeLabel(995, 12, 3, 30, plot, [])!;
    expect(b[0] + b[2]).toBeLessThanOrEqual(plot.R); expect(b[1]).toBeGreaterThanOrEqual(plot.T);
    expect(placeLabel(500, 200, 3, 30, plot, [[505, 187, 30, 11], [465, 187, 30, 11]])).toEqual([505, 204, 30, 11]);
  });
});

describe('formats (D10)', () => {
  it('a figure that is not zero never reads as zero', () => {
    expect(times(4.165e-5)).toBe('<0.001×'); expect(times(0)).toBe('0.000×'); expect(times(0.004)).toBe('0.004×');
    expect(pct(0.04)).toBe('+<0.1%'); expect(pct(-0.004, 2)).toBe('−<0.01%'); expect(pct(0.04, 1, false)).toBe('<0.1%');
    expect(pct(0)).toBe('0.0%'); expect(pct(1.26)).toBe('+1.3%');
  });
  // EXEC-UI-CONSISTENCY decision 7: the page's numbers are the shared ones (shared/fmt.ts); the page's percent adds only the
  // "<0.1%" of D10 and an unsigned share, its signed count only the sign
  it('the shared formats', () => {
    expect(rp).toBe(sharedRp); expect(int).toBe(sharedInt);
    expect(rp(8.153e12, true)).toBe('+Rp 8.15T'); expect(rp(-4.2e6)).toBe('−Rp 4.2M'); expect(rp(999.96e9)).toBe('Rp 1.00T');
    expect(pct(1.78, 2)).toBe(sharedPct(1.78, 2)); expect(pct(-0.4)).toBe(sharedPct(-0.4, 1)); expect(pct(1234.5, 1, false)).toBe('1,234.5%');
    expect(snum(-3, 0)).toBe('−3'); expect(snum(1.25, 2)).toBe('+1.25'); expect(int(1234.4)).toBe('1,234');
  });
});

describe('ranges a panel cannot answer (F03, F04) and refusals (C02 page side)', () => {
  it('b3: a Custom range starting before the 252nd session says the earliest start, without loading the year (F04)', () => {
    S.tab = 'blk'; S.w.b3 = 'c';
    const ss = (S.nonreg as { ok: { sessions: string[] } }).ok.sessions;
    S.cust = { from: ss[100], to: ss[200], fixed: false };
    const t = P.b3Dots();
    expect(typeof t).toBe('string'); expect(C.isFinal(t as string)).toBe(true);
    expect(t).toContain(dLong(ss[252])); expect(calls.nonreg ?? 0).toBe(0);
    expect(P.b3Range(ss.slice(0, 200), 199, '5')).toMatch(/no window can be compared yet/);     // a file under a year
    expect(P.b3Range(ss, ss.length - 1, '5')).toBeNull();
    expect(P.waitHtml(t as string)).toContain(W.wait.na);
    expect(P.waitHtml(t as string, true)).not.toContain('data-retry');
  });
  it('b6: a Custom range before the daily foreign net says from when; its Regular column is empty, never a part (F03)', () => {
    S.tab = 'blk'; S.w.b6 = 'c';
    const ss = (S.nonreg as { ok: { sessions: string[] } }).ok.sessions, fd = (S.daily as { ok: { fnet: { dates: string[] } } }).ok.fnet.dates;
    expect(ss[0] < fd[0]).toBe(true);
    S.cust = { from: ss[5], to: BD, fixed: false };
    expect(P.b6Note()[0]).toContain(dLong(fd[0])); expect(P.rangeNotes('b6')).toHaveLength(1);
    S.nonregFull = { ok: readNonReg(B.files['leaderboard-nonreg']) };
    const rows = b6Rows(50) as { reg: number | null }[];
    expect(rows.length).toBeGreaterThan(0); expect(rows.every(r => r.reg === null)).toBe(true);
    S.cust = { from: fd[10], to: BD, fixed: false };
    expect(P.b6Note()).toEqual([]);
    expect((b6Rows(50) as { reg: number | null }[]).some(r => r.reg !== null)).toBe(true);
  });
  it('a 400 of the worker reads as its reason, or as the field in words; never "Some fields are not valid" (C02)', async () => {
    const refused = (p: Promise<unknown>) => p.then(() => { throw new Error('answered') }, (e: DataError) => e);
    const r = (details: object) => refused(answer(new Response(JSON.stringify({ error: { code: 'INVALID_INPUT', message: 'Some fields are not valid. Check them and try again.', details } }), { status: 400, headers: { 'content-type': 'application/json' } })));
    const e1 = await r({ reason: 'invalid_request', fields: ['from'] });
    expect(e1).toBeInstanceOf(DataError); expect(e1.final).toBe(true);
    expect(e1.message).not.toMatch(/Some fields are not valid/); expect(e1.message).toMatch(/start date/i); expect(e1.message).toMatch(/Pick a later start/);
    const e2 = await r({ reason: 'on or after 2025-08-13, the first of the 300 broker dates the worker holds (the newest 300)', fields: ['from'] });
    expect(e2.message).toBe('Start date: on or after 2025-08-13, the first of the 300 broker dates the worker holds (the newest 300).');
    expect(refusalText({ fields: ['group'], reason: 'group: unknown broker code(s) ZZ: leaderboard-day brokers.code lists every broker' })).toBe('Broker group: unknown broker code(s) ZZ: leaderboard-day brokers.code lists every broker.');
    expect(refusalText({ fields: ['from'], expected: { from: 'a date YYYY-MM-DD on or after 2016-01-04' } })).toMatch(/^Start date: a date/);
    const e5 = await refused(answer(new Response(JSON.stringify({ error: { code: 'LEADERBOARD_UNAVAILABLE', message: 'x' } }), { status: 503 })));
    expect(e5.final).toBe(false);                                         // a 503 may pass on a second ask: Try again stays
  });
  it('a refused Custom range or group shows "Not available" with the reason and no Try again; a 503 keeps Try again (C02)', async () => {
    S.w.f2 = 'c'; S.cust = { from: '2026-10-27', to: BD, fixed: false };
    S.src.custom = () => Promise.reject(new DataError('INVALID_INPUT', refusalText({ fields: ['from'] }), 400, true));
    expect(C.custFig(false).wait).toBe(W.loadingCustom);
    await tick();
    const w = C.custFig(false).wait as string;
    expect(C.isFinal(w)).toBe(true); expect(w).toMatch(/start date/i);
    const html = P.waitHtml(w, true); expect(html).toContain(W.wait.na); expect(html).not.toContain('data-retry');
    S.customs.clear();
    S.src.custom = () => Promise.reject(new DataError('LEADERBOARD_NOT_CONFIGURED', 'The broker groups are not available right now; try again later.', 503));
    C.custFig(false); await tick();
    const w2 = C.custFig(false).wait as string;
    expect(C.isFinal(w2)).toBe(false); expect(P.waitHtml(w2, true)).toContain('data-retry');
    S.src.group = () => Promise.reject(new DataError('INVALID_INPUT', refusalText({ fields: ['group'] }), 400, true));
    const who = { inv: 'F' as const, brk: 'sel' as const, sel: ['ZZ'], cls: 'all' as const };
    C.group(who); await tick();
    expect(C.isFinal(C.group(who).wait as string)).toBe(true);
  });
  it('b2: a Custom range the worker refuses says so on the card instead of dropping the share silently (F02 page side)', async () => {
    S.tab = 'blk'; S.w.b2 = 'c'; S.cust = { from: '2026-10-27', to: BD, fixed: false };
    S.src.custom = () => Promise.reject(new DataError('INVALID_INPUT', refusalText({ fields: ['from'] }), 400, true));
    P.PANELS.b2.notes!(); await tick();
    expect(P.PANELS.b2.notes!()[0]).toMatch(/^No share of value for this range/);
  });
});

describe('A06: b1\'s share is of the whole market\'s value, with or without a broker filter', () => {
  it('under a broker class the share divides the class\'s value by every broker\'s value plus the Regular value', () => {
    S.tab = 'blk';
    const all = b1Data() as Exclude<ReturnType<typeof b1Data>, string>;
    S.nonregFull = { ok: readNonReg(B.files['leaderboard-nonreg']) }; S.blk.cls = 'inst';
    const f = b1Data() as Exclude<ReturnType<typeof b1Data>, string>;
    const full = (S.nonregFull as { ok: Parameters<typeof nrMarket>[0] }).ok, mk = nrMarket(full, 'all');
    const i = f.dates.length - 1, j = f.r.sessions.indexOf(f.dates[i]);
    const v = f.nego[i] + f.cash[i], m = mk.nego[j] + mk.cash[j], rg = f.reg[i] as number;
    expect(f.share[i]).toBeCloseTo((v / (m + rg)) * 100, 9);
    expect(f.share[i]!).toBeLessThanOrEqual(all.share[i]! + 1e-9);         // a part of the market's share, never more
  });
});

describe('F07: the close beside a window\'s figures names its date', () => {
  it('every ranked window\'s Close column and its tip name the broker date', () => {
    for (const p of Object.values(P.PANELS)) if (p.rank) { const c = p.rank.cols('5').find(x => x.k === 'close')!; expect(c.label).toBe('Close 9 Nov'); expect(c.tip).toMatch(/Mon 9 Nov/) }
  });
});
