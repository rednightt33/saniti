/* EXEC-EXHAUSTION, shares: each sign against a plain count written another way, the filters, what cannot be known, who took it, and what is said (app/lab/shares) */
import { describe, expect, it } from 'vitest';
import { flowRows, tradeFlow } from '../../../src/calc/flow';
import '../../../src/app/lab/deriv/index';
import { flowLab } from '../../../src/app/flowLab';
import { firstValueAt, FLOW_REG, flowRegWithLab, historyNeed } from '../../../src/app/flowIndicators';
import { ON, shareExhaustion } from '../../../src/app/lab/shares/exhaustion';
import { compute, OUTS, outsFor, said } from '../../../src/app/lab/shares/index';

const N = 420, rnd = (() => { let s = 41; return () => (s = s * 16807 % 2147483647) / 2147483647 })(), g = () => Math.sqrt(-2 * Math.log(rnd() || 1e-9)) * Math.cos(6.2832 * rnd());
const day = (i: number) => new Date(Date.UTC(2024, 0, 1 + i)).toISOString().slice(0, 10), CODES = ['AK', 'BK', 'CC', 'YP', 'ZP', 'XL', 'OD'];
const close: number[] = []; let px = 4000; for (let i = 0; i < N; i++) { px *= Math.exp(g() * .012 + Math.sin(i / 17) * .007); close.push(Math.round(px / 10) * 10) }
const high = close.map(c => c + 10 * Math.floor(rnd() * 5)), low = close.map(c => c - 10 * Math.floor(rnd() * 5)), volume = close.map(() => Math.round(2e7 * Math.exp(g() * .5)));
const trade = close.map((c, i) => { const net = Math.round((i ? (c / close[i - 1] - 1) * 9e12 : 0) + g() * 4e10), all = 4e11; return { d:day(i), bv:(all + net) / 2, sv:(all - net) / 2, bl:1, sl:1 } });
/* every buy has its seller, as on the exchange */
const deals = close.flatMap((_, i) => Array.from({ length:30 }, () => { const v = Math.round(rnd() * 5e9), m = rnd() < .85 ? 'Regular' : 'Nego', one = () => ({ b:CODES[Math.floor(rnd() * CODES.length)], i:rnd() < .4 ? 'Foreign' : 'Domestic' }); return [{ d:day(i), ...one(), m, bv:v, sv:0, bl:1, sl:0 }, { d:day(i), ...one(), m, bv:0, sv:v, bl:0, sl:1 }] }).flat());
const at = (d: string) => (Date.parse(d) - Date.UTC(2024, 0, 1)) / 864e5, days = (rows = deals, flow = trade, n = N) => ({ rows:flowRows(rows, n, d => at(d) < n ? at(d) : -1), close:close.slice(0, n), high:high.slice(0, n), low:low.slice(0, n), volume:volume.slice(0, n), trade:tradeFlow(flow, n, d => at(d) < n ? at(d) : -1), classification:{ AK:'Institutional-heavy', BK:'Institutional-heavy', YP:'Retail-heavy' } });
const ROW = flowLab.entries![0], P: any = Object.fromEntries(ROW.params.filter((q: any) => q.default !== undefined).map((q: any) => [q.key, q.default])), run = (p: any = {}, c: any = days()): any => shareExhaustion(c, { ...P, ...p }), base = run();

/** a broker's (a filter's) net of the window that ends on day t, the slow way */
const ofDay: any[][] = Array.from({ length:N }, () => []); for (const r of deals) ofDay[at(r.d)].push(r);
const netOf = (t: number, W: number, keep: (r: any) => boolean) => { const by = new Map<string, number>(); for (let i = Math.max(0, t - W + 1); i <= t; i++) for (const r of ofDay[i]) { if (keep(r)) by.set(r.b, (by.get(r.b) ?? 0) + r.bv - r.sv) } return by };
const REG = (r: any) => r.m === 'Regular', edge = (w: number[], q: number) => { const s = [...w].sort((a, b) => a - b), f = (s.length - 1) * q / 100, k = Math.floor(f); return s[k] + ((s[k + 1] ?? s[k]) - s[k]) * (f - k) };
function plain(t: number, s: 1 | -1, brokers: (i: number) => number) {
  const net = (i: number) => trade[i].bv - trade[i].sv, five = (i: number, f = net) => [0, 1, 2, 3, 4].reduce((a, k) => a + f(i - k), 0), win = Array.from({ length:20 }, (_, k) => t - 19 + k), ext = (i: number) => s > 0 ? high[i] : -low[i], fresh = Math.max(...win.slice(-5).map(ext)) >= Math.max(...win.map(ext));
  const fades = (f: (i: number) => number) => { const best = Math.max(...win.map(i => s * f(i))); return fresh && best > 0 && s * f(t) <= best / 2 }, ret = (i: number) => close[i] / close[i - 1] - 1;
  const took = (i: number) => { const w = Array.from({ length:120 }, (_, k) => i - 120 + k), b = w.reduce((a, k) => a + net(k) * ret(k), 0) / w.reduce((a, k) => a + net(k) ** 2, 0), usual = b * net(i); return b > 0 && Math.abs(net(i)) > edge(w.map(k => Math.abs(net(k))), 90) && ret(i) / usual < .5 && s * net(i) > 0 };
  const full = (i: number) => { const w = Array.from({ length:120 }, (_, k) => close[i - 119 + k] * volume[i - 119 + k]); return w[119] > edge(w, 95) && s * (close[i] - close[i - 5]) > 0 }, last5 = (f: (i: number) => boolean) => [0, 1, 2, 3, 4].some(k => f(t - k));
  return [fades(five), last5(took), last5(full), fades(brokers), fades(i => [...netOf(i, 5, r => REG(r) && r.i === 'Foreign').values()].reduce((a, b) => a + b, 0))];
}

describe('the signs of a share', () => {
  it('are the five of a plain count, on both sides', () => {
    const memo = new Map<string, number>(), top = (s: number) => (i: number) => { const k = `${s}|${i}`; if (!memo.has(k)) memo.set(k, s * [...netOf(i, 5, REG).values()].map(v => s * v).filter(v => v > 0).sort((a, b) => b - a).slice(0, 3).reduce((a, b) => a + b, 0)); return memo.get(k)! }, met = [0, 0, 0, 0, 0];
    for (let t = 200; t < N; t += 1) for (const s of [1, -1] as const) { const want = plain(t, s, top(s)), bits = (s > 0 ? base.signs_b : base.signs_s)[t]; expect(want, `side ${s} day ${t}`).toEqual([0, 1, 2, 3, 4].map(k => !!(bits >> k & 1))); want.forEach((x, k) => met[k] += +x) } expect(Math.min(...met), `each sign was met: ${met}`).toBeGreaterThan(1);
  }, 60_000);
  it('read the filters: the investor type, the board, N, all of them, and a chosen list with a type of its own', () => {
    const own = (p: any) => [...run(p).signs_b, ...run(p).signs_s].map(b => b === null ? null : b >> 3 & 1), was = own({}); for (const p of [{ investors:['Foreign'] }, { boards:['Nego'] }, { top:1 }, { scope:'all', investors:['Domestic'] }, { scope:'selected', brokers:['AK'] }, { scope:'selected', brokers:['AK:F'] }]) expect(own(p), JSON.stringify(p)).not.toEqual(was);
    expect(own({ scope:'selected', brokers:['AK:F'] })).toEqual(own({ scope:'selected', brokers:['AK'], investors:['Foreign'] })); expect(own({ scope:'selected', brokers:['AK', 'BK'] })).toEqual(own({ scope:'selected', brokers:['@inst:FD'] }));
    const rest = (p: any) => [...run(p).signs_b, ...run(p).signs_s].map(b => b === null ? null : b & ~8); expect(rest({ investors:['Foreign'], top:9 })).toEqual(rest({}));      // the filters move the brokers' sign alone
  });
  it('all brokers of both investor types are both sides of every trade: not known, never "no"', () => { const o = run({ scope:'all' }); expect(o.miss.slice(200).every((m: number) => m & 8)).toBe(true); expect(o.signs_b.slice(200).every((b: number) => !(b & 8))).toBe(true) });
  it('a day without its broker rows, or without its trade flow, is not known on it; nothing reads a later day', () => {
    const late = run({}, days(deals.filter(r => at(r.d) < N - 1))); expect(late.miss[N - 1] & 24).toBe(24); expect(late.miss[N - 2] & 24).toBe(base.miss[N - 2] & 24); const quiet = run({}, days(deals, trade.filter((_, i) => i !== 300))); expect(quiet.miss[300] & 1).toBe(1);
    const cut = run({}, days(deals.filter(r => at(r.d) < 330), trade.slice(0, 330), 330)); for (const k of ['buy', 'sell', 'signs_b', 'signs_s', 'miss', 'dot']) expect(cut[k], k).toEqual(base[k].slice(0, 330));
  });
  it('a chart with too few candles has no number, and with enough for three signs says which two it cannot tell', () => {
    const o = run({}, days(deals, trade, 45)), more = run({}, days(deals, trade, 70)); expect(o.buy.every((x: any) => x === null) && o.sell.every((x: any) => x === null)).toBe(true); expect([more.buy[69] !== null, more.miss[69] & 31]).toEqual([true, 6]);
    expect([firstValueAt(base), historyNeed(ROW.id, P), historyNeed(ROW.id, { ...P, avg_len:30 })]).toEqual([49, 50, 30]);      // a new listing is told how many days it takes
    expect(run({ on_fade:false }, days(deals, trade, 70)).buy.every((x: any) => x === null)).toBe(true);
  });
});

describe('what is said and shown', () => {
  const text = (i: number, o = base, p: any = {}) => said(i, o, { ...P, ...p }).replace(/<[^>]*>/g, '');
  it('an absorption names the flow, the price against the usual, and its three largest on the other side among the brokers of the filters', () => {
    const i = base.net.findIndex((x: any, k: number) => k > 200 && x !== null && (x > 0 ? base.signs_b[k] & 2 && !(base.past_b[k] & 2) : base.signs_s[k] & 2 && !(base.past_s[k] & 2))); expect(i).toBeGreaterThan(200); const up = base.net[i] > 0, s = up ? -1 : 1, by = [...netOf(i, 1, REG)].filter(([, v]) => s * v > 0).sort((a, b) => s * (b[1] - a[1])).slice(0, 3).map(([b]) => b);
    expect(text(i)).toMatch(new RegExp(`${up ? 'Buying absorbed: net HAKA' : 'Selling absorbed: net HAKI'} Rp [\\d.]+[TBM], price [+−][\\d.]+%, usually [+−][\\d.]+% · ${up ? 'sold' : 'bought'} by ${by.map(b => `${b} Rp [\\d.]+[TBM]`).join(', ')}$`)); expect(base._took(i, up ? 1 : -1).map((x: any) => x[0])).toEqual(by);
    expect(text(i)).not.toMatch(/(buying|selling) absorbed ·/); const near = base.far.findIndex((f: any, k: number) => k > 200 && f === 0 && !text(k).includes('absorbed')); expect(text(near)).toBe('Price is near its average');
  });
  it('is on an intraday chart asked by the day of the candle', () => { const i = base.net.findIndex((x: any, k: number) => k > 200 && text(k).includes('absorbed:')), twice = Object.fromEntries(Object.entries(base).map(([k, v]: any) => [k, Array.isArray(v) ? v.flatMap(x => [x, x]) : v])); expect(text(2 * i + 1, twice as any)).toBe(text(i)) });
  it('stands beside the Flow indicators in the lab build and not in their registry; it has the marks of the coin\'s, its own names, and an alert', () => {
    expect([FLOW_REG.indicators.some(r => r.id === ROW.id), flowRegWithLab().indicators.some(r => r.id === ROW.id)]).toEqual([false, true]); expect(compute(days(), P).buy).toEqual(base.buy); expect(OUTS.filter(o => /^r\d$/.test(o.k)).map(o => o.label)).toEqual(['HAKA/HAKI fading', 'Buying/selling absorbed', 'Unusual volume', 'Brokers fading', 'Foreign fading']);
    const def: any = flowLab.def!(ROW, { reg:{}, inputs:[], note:() => 'why', meaning:() => 0 }), kinds = (p: any) => outsFor({ ...P, ...p }).filter(o => o.r !== 'state').map(o => o.k); expect([def.noAlert, def.markOf({ ...P, on_vol:false }), def.note(0, base, P), 'meaning' in def]).toEqual([undefined, 4, 'why', false]);
    expect([kinds({}), kinds({ marks:false }), kinds({ show:'signs' })]).toEqual([['buy', 'sell', 'up', 'lo', 'dot'], ['buy', 'sell', 'up', 'lo'], ['r0', 'r1', 'r2', 'r3', 'r4', 'dot']]); expect(OUTS.find(o => o.k === 'dot').every).toBeUndefined();
    const style = ROW.params.find((q: any) => q.key === 'mark_style'); expect([style.options.map((o: any) => o[0]), style.default, style.segment]).toEqual([['Badge', 'Boxes'], 'Badge', true]); expect(ON.every(k => ROW.params.some((q: any) => q.key === k && q.default === true))).toBe(true);
  });
});
