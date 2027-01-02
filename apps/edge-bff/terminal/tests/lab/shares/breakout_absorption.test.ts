/* EXEC-BREAKOUT-ABSORB, shares: each support of a breakout and every absorbed day against a plain count written another way, the filters, who took it, what cannot be known, what is drawn and what is said */
import { describe, expect, it } from 'vitest';
import { flowRows, tradeFlow } from '../../../src/calc/flow';
import '../../../src/calc/edgeIndicators';
import '../../../src/app/lab/deriv/index';
import { hasAlertKind } from '../../../src/app/alertModel';
import { flowLab } from '../../../src/app/flowLab';
import { FLOW_REG, flowRegWithLab, historyNeed } from '../../../src/app/flowIndicators';
import { levels } from '../../../src/app/lab/deriv/levels';
import { shareAbsorption } from '../../../src/app/lab/shares/absorption';
import { shareBreakout, stillRuns } from '../../../src/app/lab/shares/breakout';
import { shareExhaustion } from '../../../src/app/lab/shares/exhaustion';
import { said as exhaustedSays } from '../../../src/app/lab/shares/index';
import { ABSORB_DRAWN, absorbSays, BREAK_DRAWN, breakSays, compute } from '../../../src/app/lab/shares/breakoutAbsorption';

const N = 520, rnd = (() => { let s = 97; return () => (s = s * 16807 % 2147483647) / 2147483647 })(), g = () => Math.sqrt(-2 * Math.log(rnd() || 1e-9)) * Math.cos(6.2832 * rnd());
const day = (i: number) => new Date(Date.UTC(2024, 0, 1 + i)).toISOString().slice(0, 10), CODES = ['AK', 'BK', 'CC', 'YP', 'ZP', 'XL', 'OD', 'KZ'];
const close: number[] = []; let px = 4000; for (let i = 0; i < N; i++) { px *= Math.exp(g() * .012 + Math.sin(i / 17) * .007); close.push(Math.round(px / 10) * 10) }
const high = close.map(c => c + 10 * Math.floor(rnd() * 5)), low = close.map(c => c - 10 * Math.floor(rnd() * 5)), volume = close.map(() => Math.round(2e7 * Math.exp(g() * .5)));
const trade = close.map((c, i) => { const net = Math.round((i ? (c / close[i - 1] - 1) * 5e12 : 0) + g() * 6e10), all = 6e11; return { d:day(i), bv:(all + net) / 2, sv:(all - net) / 2, bl:1, sl:1 } });
const deals = close.flatMap((_, i) => Array.from({ length:30 }, () => { const v = Math.round(rnd() * 5e9), m = rnd() < .85 ? 'Regular' : 'Nego', one = () => ({ b:CODES[Math.floor(rnd() * CODES.length)], i:rnd() < .4 ? 'Foreign' : 'Domestic' }); return [{ d:day(i), ...one(), m, bv:v, sv:0, bl:1, sl:0 }, { d:day(i), ...one(), m, bv:0, sv:v, bl:0, sl:1 }] }).flat());
const at = (d: string) => (Date.parse(d) - Date.UTC(2024, 0, 1)) / 864e5, days = (rows = deals, flow = trade, n = N) => ({ rows:flowRows(rows, n, d => at(d) < n ? at(d) : -1), close:close.slice(0, n), high:high.slice(0, n), low:low.slice(0, n), volume:volume.slice(0, n), trade:tradeFlow(flow, n, d => at(d) < n ? at(d) : -1), classification:{ AK:'Institutional-heavy', BK:'Institutional-heavy', YP:'Retail-heavy' } });
const firsts = (id: string): any => Object.fromEntries(flowLab.entries!.find((r: any) => r.id === id).params.filter((q: any) => q.default !== undefined).map((q: any) => [q.key, q.default])), PB = firsts('FL902'), PA = { ...firsts('FL903'), show:'Absorbed' } /* all of the flow: tests/lab/absorption_flow.test.ts */, brk = (p: any = {}, c: any = days()): any => shareBreakout(c, { ...PB, ...p }), abs = (p: any = {}, c: any = days()): any => shareAbsorption(c, { ...PA, ...p });
const ofDay: any[][] = Array.from({ length:N }, () => []); for (const r of deals) ofDay[at(r.d)].push(r);
const netOf = (t: number, W: number, keep: (r: any) => boolean) => { const by = new Map<string, number>(); for (let i = Math.max(0, t - W + 1); i <= t; i++) for (const r of ofDay[i]) if (keep(r)) by.set(r.b, (by.get(r.b) ?? 0) + r.bv - r.sv); return by }, REG = (r: any) => r.m === 'Regular', total = (m: Map<string, number>) => [...m.values()].reduce((a, b) => a + b, 0);
const edge = (w: number[], q: number) => { const s = [...w].sort((a, b) => a - b), f = (s.length - 1) * q / 100, k = Math.floor(f); return s[k] + ((s[k + 1] ?? s[k]) - s[k]) * (f - k) }, last120 = (t: number, f: (i: number) => number) => Array.from({ length:120 }, (_, k) => f(t - 119 + k)), net = (i: number) => trade[i].bv - trade[i].sv, begins = (o: any): number[] => o.dot.flatMap((x: any, i: number) => x === null ? [] : [i]);

describe('Breakout Quality of a share', () => {
  it('begins with the 20-day range, the top 3 brokers and the retest', () => { expect([PB.level_by, PB.len, PB.scope, PB.top, PB.retest, PB.window]).toEqual(['V1 Range', 20, 'topn', 3, true, 5]) });
  it('its five supports are those of a plain count, on both levels', () => {
    const memo = new Map<number, number>(), three = (t: number) => { if (!memo.has(t)) { const v = [...netOf(t, 5, REG).values()].sort((a, b) => b - a); memo.set(t, v.slice(0, 3).filter(x => x > 0).reduce((a, b) => a + b, 0) + v.slice(-3).filter(x => x < 0).reduce((a, b) => a + b, 0)) } return memo.get(t)! }, foreign = (t: number) => total(netOf(t, 5, r => REG(r) && r.i === 'Foreign')), met = [0, 0, 0, 0, 0];
    const tr = (i: number) => Math.max(high[i] - low[i], Math.abs(high[i] - close[i - 1]), Math.abs(low[i] - close[i - 1])), atr = (i: number) => Array.from({ length:14 }, (_, k) => tr(i - k)).reduce((a, b) => a + b, 0) / 14;
    for (const level_by of ['V1 Range', 'V2 Structure']) { const o = brk({ level_by }); for (const i of begins(o).filter(k => k > 130)) { const s = o.side[i], far = (f: (i: number) => number, q: number) => s > 0 ? f(i) > edge(last120(i, f), q) : f(i) < edge(last120(i, f), 100 - q), worth = (k: number) => close[k] * volume[k];
      const want = [far(net, 80), worth(i) > edge(last120(i, worth), 80), s * (close[i] - o.level[i]) / atr(i) >= .5 - 1e-9, far(three, 70), far(foreign, 70)]; expect(want, `${level_by} day ${i}`).toEqual([0, 1, 2, 3, 4].map(k => !!(o.bits[i] >> k & 1))); want.forEach((x, k) => met[k] += +x) } } expect(Math.min(...met), String(met)).toBeGreaterThan(1);
  }, 60_000);
  it('the filters move the brokers\' support alone; institutions are a choice of brokers; all of both investor types are nobody\'s side', () => {
    const bits = (p: any) => brk(p).bits, was = bits({}), own = (p: any, m: number) => bits(p).map((b: any) => b === null ? null : b & m); for (const p of [{ top:1 }, { investors:['Foreign'] }, { scope:'selected', brokers:['@inst:FD'] }, { scope:'selected', brokers:['YP'] }]) { expect(own(p, 8), JSON.stringify(p)).not.toEqual(own({}, 8)); expect(own(p, ~8 & 31)).toEqual(was.map((b: any) => b === null ? null : b & ~8)) }
    expect(own({ scope:'selected', brokers:['@inst:FD'] }, 8)).toEqual(own({ scope:'selected', brokers:['AK', 'BK'] }, 8)); const all = brk({ scope:'all' }); expect(all.miss.filter((x: any) => x !== null).every((x: number) => x & 8)).toBe(true); expect(own({ boards:['Nego'] }, 16)).not.toEqual(own({}, 16));
  });
  it('reads a day and the ones before it, and its retest is the coin\'s; no funding anywhere', () => {
    const cut = 400; for (const level_by of ['V1 Range', 'V2 Structure']) { const p = { level_by, show:'signs' }, whole = brk(p), part = brk(p, days(deals, trade, cut)); for (const k of Object.keys(whole)) if (k !== 'day') expect(part[k], `${level_by} ${k}`).toEqual(whole[k].slice(0, cut)) }
    const o = brk({ show:'signs' }); expect(o.re.some((x: any) => x === 1) && o.re.some((x: any) => x === -1)).toBe(true); expect(o.r5.some((x: any) => x !== null)).toBe(true); expect([...o.r6, ...o.hot, ...o.rate].every((x: any) => x === null)).toBe(true); expect(BREAK_DRAWN.some(x => ['r6', 'hot', 'rate'].includes(x.k) || x.warnFrom)).toBe(false);
  });
  it('says what it counted, in the words of a share', () => {
    const o = brk(), all = close.map((_, i) => breakSays(o, i, PB)).join('\n').replace(/<[^>]*>/g, ''); for (const t of ['HAKA large', 'top brokers buying', 'foreigners selling', 'closed beyond resistance', 'closed beyond support', 'retest of', 'No breakout · resistance']) expect(all, t).toContain(t); expect(all).not.toMatch(/NaN|undefined|null|spot|funding/);
  });
});

describe('Absorption of a share', () => {
  const o = abs(), ret = (i: number) => close[i] / close[i - 1] - 1;
  it('is a large flow that moved the price less than half of what such a flow usually does', () => {
    let n = 0; for (let i = 130; i < N; i++) { const w = Array.from({ length:120 }, (_, k) => i - 120 + k), b = w.reduce((a, k) => a + net(k) * ret(k), 0) / w.reduce((a, k) => a + net(k) ** 2, 0), usual = b * net(i), want = b > 0 && Math.abs(net(i)) > edge(w.map(k => Math.abs(net(k))), 90) && ret(i) / usual < .5; expect(o.big[i] === 1, day(i)).toBe(want); expect(o.dotted[i]).toBe(o.big[i]); if (want) { n++; expect(Math.sign(o.took_l[i] + o.took_s[i])).toBe(-Math.sign(net(i))) } } expect(n).toBeGreaterThan(5);
  });
  it('names the largest net buyers of a day whose selling was taken in, the sellers of one whose buying was, and their part of all of it', () => {
    for (const p of [{}, { top:2 }, { investors:['Foreign'] }, { roll:3 }]) { const x = abs(p), W = (p as any).roll ?? 1, inv = (p as any).investors; for (const i of x.big.flatMap((b: any, k: number) => b === 1 ? [k] : []).slice(0, 12)) { const s = x.net[i] > 0 ? -1 : 1, by = [...netOf(i, W, r => REG(r) && (!inv || inv.includes(r.i)))].map(([b, v]) => [b, s * v] as const).filter(q => q[1] > 0).sort((a, b) => b[1] - a[1]), t = x._taken(i), top = by.slice(0, (p as any).top ?? 3);
      expect(t.names, `${JSON.stringify(p)} ${day(i)}`).toEqual(top.map(q => [q[0], q[1]])); expect(t.part).toBeCloseTo(top.reduce((a, q) => a + q[1], 0) / by.reduce((a, q) => a + q[1], 0), 10) } }
  });
  it('with Bollinger Bands (UD1146) a day is marked beyond the band of its last days, on its own side of zero, and not by the two limits; before the band stands nothing is known', () => {
    expect([PA.band, PA.band_len, PA.band_sd]).toEqual(['Off', 20, 2]); expect(o.up.every((x: any) => x === null)).toBe(true);
    for (const [q, n, k] of [[{}, 20, 2], [{ band_len:10, band_sd:1.5 }, 10, 1.5]] as const) { const p = { band:'Bollinger Bands', ...q }, x = abs(p), had: number[] = [], met = [0, 0]; expect(x.took).toEqual(o.took); expect(abs({ ...p, big_pct:60, moved:90 }).big).toEqual(x.big);
      x.took.forEach((v: number | null, i: number) => { if (v === null) return; had.push(v); if (had.length < n) { expect([x.up[i], x.dotted[i]]).toEqual([null, null]); expect(absorbSays(i, x, { ...PA, ...p })).toContain(`no band yet: it needs ${n} days`); return } const w = had.slice(-n), m = w.reduce((a, b) => a + b, 0) / n, sd = Math.sqrt(w.reduce((a, b) => a + (b - m) ** 2, 0) / n), far = v > 0 ? v > m + k * sd : v < 0 && v < m - k * sd;
        for (const [a, b] of [[x.up[i], m + k * sd], [x.lo[i], m - k * sd], [x.mid[i], m]]) expect(Math.abs(a - b)).toBeLessThan(1e-9 * sd + 1e-3); expect(x.big[i] === 1, day(i)).toBe(far); expect(x.dotted[i]).toBe(x.big[i]); if (far) { met[+(v < 0)]++; expect(absorbSays(i, x, { ...PA, ...p }).replace(/<[^>]*>/g, '')).toMatch(v > 0 ? /^Selling absorbed, beyond the band · / : /^Buying absorbed, beyond the band · /) } }); expect(Math.min(...met), String(met)).toBeGreaterThan(5) }
    const cut = 400, p = { band:'Bollinger Bands' }, whole = abs(p), part = abs(p, days(deals, trade, cut)); for (const k of ['up', 'lo', 'mid', 'big', 'dotted']) expect(part[k], k).toEqual(whole[k].slice(0, cut));
  });
  it('with brokers chosen, marks the days they took it in alone, and says so of the others', () => {
    const p = { scope:'selected', brokers:['AK'] }, x = abs(p), big = o.big.flatMap((b: any, k: number) => b === 1 ? [k] : []); expect(x.big).toEqual(o.big); let some = 0, none = 0; for (const i of big) { const s = x.net[i] > 0 ? -1 : 1, took = s * (netOf(i, 1, r => REG(r) && r.b === 'AK').get('AK') ?? 0) > 0; expect(x.dotted[i] === 1, day(i)).toBe(took); took ? some++ : none++; expect(absorbSays(i, x, { ...PA, ...p }).includes('none of your brokers')).toBe(!took) } expect(Math.min(some, none)).toBeGreaterThan(0);
  });
  it('reads a day and the ones before it; a day without HAKA/HAKI has nothing; the words name the flow, the move and who took it', () => {
    const cut = 400, part = abs({}, days(deals, trade, cut)); for (const k of ['took_l', 'took_s', 'dotted', 'big', 'net', 'ret', 'usual']) expect(part[k], k).toEqual(o[k].slice(0, cut)); const gap = abs({}, days(deals, trade.filter((_, i) => i !== 300))); expect([gap.net[300], gap.took_l[300], absorbSays(300, gap, PA)]).toEqual([null, null, '']);
    const all = close.map((_, i) => absorbSays(i, o, PA)).join('\n').replace(/<[^>]*>/g, ''); for (const t of ['Selling absorbed · net HAKI Rp', 'Buying absorbed · net HAKA Rp', 'bought by', 'sold by', '% of all net', 'Price followed', 'no usual move to compare with yet']) expect(all, t).toContain(t); expect(all).not.toMatch(/NaN|undefined|null/);
  });
});

describe('the running candle of a share', () => {
  it('a day runs until 16:30 of its own day, a week until its Friday, a month until its last weekday', () => {
    const at = (t: string) => Date.parse(t + ':00+07:00'), D = ['2026-12-21', '2026-12-22', '2026-12-23', '2026-12-28', '2026-12-29'], W = ['2026-11-30', '2026-12-07', '2026-12-14', '2026-12-21', '2026-12-28'], M = ['2026-08-03', '2026-09-01', '2026-10-01', '2026-11-02', '2026-12-01'];
    expect([stillRuns(D, at('2026-12-29T16:29')), stillRuns(D, at('2026-12-29T16:30')), stillRuns(W, at('2027-01-01T16:29')), stillRuns(W, at('2027-01-01T16:31')), stillRuns(M, at('2026-12-31T16:29')), stillRuns(M, at('2026-12-31T16:31')), stillRuns([], 0)]).toEqual([true, false, true, false, true, false, false]);
  });
});

describe('on a phone', () => {
  it('each pane says one thing, short enough for the 85 px beside its filters at 360 px: 13 letters (KS-01, ERRORS M1835)', () => {
    const was = (globalThis as any).document; (globalThis as any).document = { documentElement:{ classList:{ contains:(x: string) => x === 'ind-narrow' } } }; const seen = new Set<string>();
    try { const b = brk(), a = shareAbsorption(days(), PA), e = shareExhaustion(days(), firsts('FL901')); close.forEach((_, i) => { for (const t of [breakSays(b, i, PB), absorbSays(i, a, PA), absorbSays(i, a, firsts('FL903')), exhaustedSays(i, e, firsts('FL901'))]) if (t) seen.add(t.replace(/<[^>]*>/g, '')) }) } finally { (globalThis as any).document = was }
    expect([...seen].filter(t => t.length > 13)).toEqual([]); for (const w of [/^Up \d\/\d (held|failed|open)$/, /^Dn/, /^Retest held$/, /^No breakout$/, /^Near average$/, /^(Buyers|Sellers) \d\/\d$/, /^(Buy|Sell) absorbed$/, /^(Buy|Sell) \d+% held$/, /^Small flow$/, /^Followed$/]) expect([...seen].some(t => w.test(t)), String(w)).toBe(true);
  });
});

describe('both on the beta', () => {
  it('stand beside the Flow indicators, not in their registry; the menu has a line for each; an alert is offered on each', () => {
    expect(flowLab.entries!.map((r: any) => r.id)).toEqual(['FL901', 'FL902', 'FL903', 'FL904']);      // FL905 is the net of FL58, a view there (EXEC UD1172)
    expect((FLOW_REG as any).indicators.some((r: any) => +r.id.slice(2) >= 900)).toBe(false); expect(flowRegWithLab().indicators.filter((r: any) => +r.id.slice(2) >= 900)).toHaveLength(4);
    for (const id of ['FL901', 'FL902', 'FL903', 'FL904']) { expect(flowLab.line!(id).length).toBeGreaterThan(20); const d = flowLab.def!(flowLab.entries!.find((r: any) => r.id === id), { reg:{}, inputs:[], note:() => 'why' }); expect([d.noAlert, hasAlertKind(id, true), d.note(0, {}, firsts(id))]).toEqual([undefined, true, 'why']) } expect(flowLab.line!('FL01')).toBe('');
  });
  it('Show, the marks and the switches choose what is drawn; an intraday chart of a day\'s figures draws a level from the day it broke', () => {
    const def = (id: string) => flowLab.def!(flowLab.entries!.find((r: any) => r.id === id), { reg:{}, inputs:[], note:() => '' }), drawn = (id: string, p: any) => def(id).outsOf({ ...firsts(id), ...p }).filter((x: any) => x.r !== 'state').map((x: any) => x.k);
    expect(drawn('FL902', {})).toEqual(['bar', 'up', 'lo', 'dot']); expect(drawn('FL902', { show:'signs' })).toEqual(['r0', 'r1', 'r2', 'r3', 'r4', 'r5', 'dot']); expect(drawn('FL902', { show:'signs', retest:false, marks:'Off', level:false, next:false })).toEqual(['r0', 'r1', 'r2', 'r3', 'r4']); const part = (p: any) => drawn('FL903', { show:'Absorbed', ...p }); expect([part({}), part({ mark_style:'Bubble' }), part({ marks:false })]).toEqual([['took_l', 'took_s', 'dot'], ['took_l', 'took_s', 'held'], ['took_l', 'took_s']]); expect(part({ band:'Bollinger Bands' })).toEqual(['took_l', 'took_s', 'dot', 'up', 'lo', 'mid']); expect(ABSORB_DRAWN.length).toBe(17);
    const o = brk(), twice = Object.fromEntries(Object.entries(o).map(([k, v]: any) => [k, v.flatMap((x: any) => [x, x])])), l = def('FL902').levelsOf(twice, { ...PB, next:false }), own = levels(o, { ...PB, next:false }); expect(l).toHaveLength(own.length); l.forEach((x: any, i: number) => { expect([x.price, x.from, x.to]).toEqual([own[i].price, 2 * begins(o)[i], 2 * own[i].to + 1]); if (own[i].retest) expect(x.retest.at).toBe(2 * own[i].retest!.at) });
  });
  it('a short history says how many days each needs', () => { expect(historyNeed('FL902', PB)).toBe(21); expect(historyNeed('FL902', { ...PB, len:40 })).toBe(41); expect(historyNeed('FL902', { ...PB, level_by:'V2 Structure' })).toBeGreaterThan(20); expect(compute('FL902', days(), {}).bar).toEqual(brk().bar); expect(compute('FL903', days(), {}).big).toEqual(abs().big) });
});
