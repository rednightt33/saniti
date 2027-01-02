/* The calculator's card (src/measure-card.ts) and what of its answer is drawn on a chart (src/beside-measure.ts): the parts as buttons, the marked row, the change of one part, and the same answer from the chart's candles as from the service (EXEC UD1087 stage 1). */
import { describe, expect, it } from 'vitest';
import { measure, type Column } from '../../shared/measure.ts';
import { drawnOf, tableHere, toldHere } from '../src/beside-measure.ts';
import { muchOf } from '../src/beside-drawings.ts';
import { changedTo, html, parts, type Measured } from '../src/measure-card.ts';
import { sayMeasured, spanT, tableM, type Pack } from '../src/measure-words.ts';

const day = (k: number) => new Date(Date.UTC(2026, 0, 5) + k * 86_400_000).toISOString().slice(0, 10), text = (h: string) => h.replace(/<[^>]+>/g, '|').replace(/\|+/g, '|');
/** a ratio that goes under 1 three times: two days, one day, and three that still go on */
const V = [1.1, .9, .8, 1.2, .95, 1.3, 1.2, .7, .6, .75], C = V.map((_, k) => 100 + k), on = V.map((v, k) => v < 1 ? k : -1).filter(k => k >= 0), dates = V.map((_, k) => day(k));
const COND = { id: 'c1', i: 'FL62', f: 'n1', op: 'lt', v: 1, p: {}, tf: 'daily' } as any, M = { of: ['BBTN'], fig: COND, per: 'period', tell: 'lowest', which: null } as any;
const PACK: Pack = { of: ['BBTN'], fig: { en: 'Ticket size (20 days)', id: 'Ticket size (20 days)', u: '×' }, state: { en: 'below 1×', id: 'di bawah 1×', chips: ['below 1×'], own: true, low: 1 } as any, per: 'period', tell: 'lowest', which: 'least', h: 5, now: day(9), tf: 'daily' };
const x = { dates, o: C, h: C, l: C, c: C, v: C.map(() => 1000) } as any, y = { on: on.map(k => ({ k, v: { c1: V[k] } })), from: 0, to: 9, fig: V } as any;
const R = (more: object = {}): Measured => ({ kind: 'measure', language: 'id', note: '', ask: { conds: [COND] }, measure: M, pack: PACK, names: toldHere(PACK, M, x, y).names, says: { id: '', en: '' }, dates: {}, next: { id: [], en: [] }, notes: [], parts: [
  { k: 'of', text: 'BBTN', t: 'BBTN', menu: [{ text: 'BBTN', t: 'BBTN', on: 1 }, { text: 'BBRI', t: 'BBRI', m: { of: ['BBRI'] } }] }, { k: 'state', text: 'below 1×', menu: [{ text: 'Below 1×', on: 1 }, { text: 'Above 1×', c: [{ ...COND, op: 'gt' }] }] }, { k: 'tell', text: 'lowest', b: 1, menu: [] }], ...more }) as unknown as Measured;

describe('the card', () => {
  it('has a button for each part that has a choice, and words for one that has none; the one asked for is bold', () => {
    const h = parts(R(), () => null); expect(h.match(/<button/g)).toHaveLength(2); expect(h).toContain('aria-haspopup="menu"'); expect(h).toContain('<span class="uc prt"><b>lowest</b></span>'); expect(h).toContain('data-k="1"');
  });
  it('a choice changes its own part alone, the conditions where it is one of them', () => {
    const r = R(); expect(changedTo(r, r.parts[0].menu[1])).toEqual({ ask: r.ask, measure: { ...M, of: ['BBRI'] } }); expect(changedTo(r, r.parts[1].menu[1])).toEqual({ ask: { conds: [{ ...COND, op: 'gt' }] }, measure: M });
  });
  it('shows five rows, then all of them; the row of the answer is marked, and a name of a stock is only text', () => {
    const many = R({ pack: { ...PACK, per: 'month', tell: 'total', which: 'newest', state: null, fig: { en: 'Volume', id: 'volume', u: 'shares', own: 'volume' } }, names: [{ t: 'BBTN', m: measure({ d: Array.from({ length: 240 }, (_, k) => day(k)), c: Array(240).fill(1), v: Array(240).fill(10), on: null, from: 0, to: 239 } as Column, { per: 'month', tell: 'total', which: null }) }] }), few = html(many, { logo: () => null }), all = html(many, { logo: () => null, all: true });
    expect(few.match(/<tr/g)).toHaveLength(6); expect(few).toContain('Show all 9'); expect(all.match(/<tr/g)).toHaveLength(10); expect(all).toContain('Show less'); expect(few.match(/class="hi"/g)).toHaveLength(1); expect(html(R({ parts: [{ k: 'of', text: '<img>', menu: [] }] }), { logo: () => null })).not.toContain('<img>');
  });
});

describe('over a chart', () => {
  it('the chart\'s own candles tell what the service would of the same days', () => {
    const here = toldHere(PACK, M, x, y), there = measure({ d: dates, c: C, v: V, on: V.map(v => +(v < 1)), from: 0, to: 9 }, { per: 'period', tell: 'lowest', which: null, h: 5 }); expect(here.names[0].m).toEqual(there); expect(here.names[0].m!.groups.map(g => [g.from, g.n, g.v])).toEqual([[day(1), 2, .8], [day(4), 1, .95], [day(7), 3, .6]]); expect(text(sayMeasured(here.pack, here.names, true))).toContain('Paling rendah 0,60×');
  });
  it('draws the periods numbered from the oldest, and the candle of the answer in the pane of its indicator', () => {
    const d = drawnOf(toldHere(PACK, M, x, y), M); expect(d.shapes.filter(s => s.kind === 'day').map(s => [s.id, (s as any).to, (s as any).n])).toEqual([[day(1), day(2), 1], [day(4), undefined, 2], [day(7), day(9), 3]]); expect(d.shapes.at(-1)).toMatchObject({ kind: 'point', at: day(8), of: 'FL62', label: 'Lowest 0.60×' }); expect(d.lead).toBe(day(7)); expect(muchOf(d.shapes, false)).toBe('3 periods');
    // a figure nobody draws a line of has no point; what is held against another stock draws nothing
    expect(drawnOf(toldHere(PACK, { ...M, fig: { own: 'volume' } }, x, y), { ...M, fig: { own: 'volume' } }).shapes.some(s => s.kind === 'point')).toBe(false); expect(drawnOf(toldHere(PACK, M, x, y), { ...M, against: 'IHSG' }).shapes).toEqual([]);
  });
  it('its table goes by time, as the numbers on the chart do; the row of the answer is marked, and stands on top where it would not be seen', () => {
    const t = toldHere(PACK, M, x, y), d = drawnOf(t, M), h = tableHere(t, d, false, s => s, {}); expect([...h.matchAll(/<i class="dot">(\d)<\/i>/g)].map(m => m[1])).toEqual(['3', '2', '1']); expect(h).toMatch(/<tr data-k="2026-01-12" tabindex="0"[^>]* class="hi">/); const short = tableHere(t, d, false, s => s, {}, 2); expect([...short.matchAll(/<i class="dot">(\d)<\/i>/g)].map(m => m[1])).toEqual(['3', '2']); expect(short).toContain('Show all 3');
    const old = toldHere(PACK, M, { ...x }, { ...y, fig: V.map((v, k) => k === 1 ? .1 : v) }); expect([...tableHere(old, drawnOf(old, M), false, s => s, {}, 2).matchAll(/<i class="dot">(\d)<\/i>/g)].map(m => m[1])).toEqual(['1', '3']);
  });
  it('days picked on the chart, and days before a split that is not adjusted for, hold', () => {
    // the question's own first day goes with the newest candle, not with the end of the days picked; of a week the candle that holds the day (ERRORS M2020)
    expect(toldHere(PACK, { ...M, from: day(3) }, x, y, [], { from: day(3), to: day(3) }).names[0].m!.groups.map(g => g.from)).toEqual([day(4), day(7)]); { const ws = ['2026-11-02', '2026-11-09', '2026-11-16', '2026-11-23'], w = toldHere(PACK, M, { ...x, dates: ws, o: C.slice(0, 4), h: C.slice(0, 4), l: C.slice(0, 4), c: C.slice(0, 4), v: [1, 1, 1, 1] }, { ...y, on: [0, 1, 2, 3].map(k => ({ k, v: {} })), from: 0, to: 3, fig: [1, 2, 3, 4] }, [], { from: '2026-11-10', to: '2026-11-20' }, 'weekly'); expect([w.names[0].m!.groups.map(g => [g.from, g.to]), w.pack.from, w.pack.to]).toEqual([[['2026-11-09', '2026-11-16']], '2026-11-10', '2026-11-20']) }
    const p = toldHere(PACK, M, x, y, [], { from: day(3), to: day(6) }); expect(p.names[0].m!.groups.map(g => g.from)).toEqual([day(4)]); const s = toldHere({ ...PACK, fig: { en: 'Price change, 1 day', id: '', u: '%', own: 'change' } }, { ...M, fig: { own: 'change' }, tell: 'highest', per: null }, x, { ...y, on: V.map((_, k) => ({ k, v: {} })) }, [day(5)]); expect(s.names[0].top!.some(t => t.at === day(5))).toBe(false);
  });
});

it('a span names its year where it is not this one, and only the first day of one that ran into this year', () => { expect([spanT('2025-12-05', '2026-01-13', false, '2026-12-30'), spanT('2025-06-03', '2025-07-01', false, '2026-12-30'), spanT('2026-03-10', '2026-04-23', false, '2026-12-30'), spanT('2024-07-10', '2024-07-11', false, '2026-12-30')]).toEqual(['5 Dec 2025 – 13 Jan', '3 Jun – 1 Jul 2025', '10 Mar – 23 Apr', '10 – 11 Jul 2024']) });
it('every head of its table has a cell in every row', () => { const t = tableM(PACK, toldHere(PACK, M, x, y).names)!; for (const r of t.rows) expect(r.cells).toHaveLength(t.heads.length) });
