/* A row of the calculator opened (src/inside.ts), what a figure says of one stock (src/talk.ts) and a branch in the history (src/history.ts): EXEC UD1159, UD1150. */
import { describe, expect, it } from 'vitest';
import { measure } from '../../shared/measure.ts';
import { trees } from '../src/history.ts';
import { arrow, opener, turn, under, type Inside } from '../src/inside.ts';
import { html } from '../src/measure-card.ts';
import { tableM, type Pack } from '../src/measure-words.ts';
import { divider, explained } from '../src/talk.ts';

const day = (k: number) => new Date(Date.UTC(2026, 10, 2) + k * 864e5).toISOString().slice(0, 10), dates = Array.from({ length: 60 }, (_, k) => day(k)).filter(d => ![0, 6].includes(new Date(d).getUTCDay())), v = dates.map((_, k) => (k % 3 ? -1 : 2) * .1 * (1 + k % 4)), col = { d: dates, c: dates.map((_, k) => 500 + k), v, on: null, from: 0, to: dates.length - 1 };
const P: Pack = { of: ['AAXX'], fig: { en: 'Net buying', id: 'Net buying', u: 'Rp B', net: 1 } as any, state: null, per: 'week', tell: 'total', which: 'newest', h: 5, now: dates.at(-1)!, tf: 'daily', behind: dates[10] }, of = (p: Partial<Pack> = {}) => { const q = { ...P, ...p }; return tableM(q, [{ t: 'AAXX', m: measure(col, { ...q, h: 5 } as any) }])! }, text = (h: string) => h.replace(/<\/tr>/g, '\n').replace(/<[^>]+>/g, ' ').replace(/ +/g, ' ').trim();
const week = (from: string, to: string): Inside => ({ from, to, per: 'day', groups: dates.flatMap((d, k) => d >= from && d <= to ? [{ k: d, from: d, to: d, n: 1, of: 1, v: v[k], avg: v[k], lo: v[k], hi: v[k], sd: null, chg: 1, later: null }] : []), by: { from, to, rows: [{ c: 'BK', v: -.987, p: null }, { c: 'AK', v: -.844, p: null }], more: 2, regular: 1 } });

describe('which rows open', () => {
  it('a stretch of several days does, and any row once brokers are behind its figure; not on other candles, of several stocks, or where nothing is behind', () => {
    expect(of().rows.every(r => r.open?.join() === (x => [x.from, x.to].join())(measure(col, P as any).groups.find(g => g.k === r.key)!))).toBe(true); expect(of({ tf: '4h' }).rows.some(r => r.open)).toBe(false); expect(arrow(of({ tf: '4h' }))).toBe(''); expect(tableM(P, [{ t: 'AAXX', m: measure(col, P as any) }, { t: 'BBXX', m: measure(col, P as any) }])!.rows.some(r => r.open)).toBe(false);
    const way = of({ per: null, tell: 'change', moved: 1 } as any); expect(way.heads).toEqual(['', 'Day', 'Figure', 'Close']); expect(way.rows.map(r => !!r.open)).toEqual(way.rows.map(r => r.key >= P.behind!)); expect(of({ per: null, tell: 'change', moved: 1, behind: undefined } as any).rows.some(r => r.open)).toBe(false);
  });
  it('how often something was so opens no week to days that say yes or no, but a longer stretch to its weeks', () => { const on = { ...col, on: v.map(x => +(x > 0)) }, t = (per: 'week' | 'month') => { const p = { ...P, per, tell: 'share', behind: undefined, state: { en: '', id: '', chips: [''], own: false } } as any; return tableM(p, [{ t: 'AAXX', m: measure(on, p) }])!.rows.map(r => !!r.open) }; expect(t('week').some(Boolean)).toBe(false); expect(t('month').slice(0, 1)).toEqual([true]) });
});
describe('a row that stands open', () => {
  const m = of(), d = m.rows[1].open!, r = { ask: { conds: [] }, measure: { of: ['AAXX'] } };
  it('asks the service once, no model; its days stand under what was asked, and the brokers in one line', async () => {
    const asked: any[] = [], seen: string[] = [], get = async (x: any) => { asked.push(x); return week(...d) }, draw = () => seen.push(under(r, m, P, d)); await turn(r, d.join('..'), get, draw); expect(asked).toEqual([{ ask: r.ask, measure: r.measure, open: { from: d[0], to: d[1] } }]); expect(seen[0]).toContain('Reading…'); const rows = text(seen[1]).split('\n').map(x => x.trim());
    expect(rows).toHaveLength(6); expect(rows[0]).toMatch(/^Mon \d+ \w{3} [+−]\d/); expect(rows[5]).toBe('Through BK −987M , AK −844M and 2 more (regular market)'); expect(opener(r, d)).toContain('aria-expanded="true"'); for (const row of seen[1].split('</tr>').slice(0, 5)) expect(row.match(/<td/g)).toHaveLength(m.heads.length);
    await turn(r, d.join('..'), get, draw); expect(seen[2]).toBe(''); await turn(r, d.join('..'), get, draw); expect(asked).toHaveLength(1); expect(seen[3]).toBe(seen[1]); expect(JSON.stringify(r)).not.toContain('open');
  });
  it('a day of a percent has a line for each broker with its share; what cannot be read is said in its place, and tried again', async () => {
    const w = of({ per: null, tell: 'change', moved: 1, fig: { en: 'Built-up', id: 'Built-up', u: '%' } } as any), at = w.rows.at(-1)!.open!, q = { ask: {}, measure: {} }, x: Inside = { from: at[0], to: at[1], per: 'day', groups: [], by: { from: dates[40], to: at[0], rows: [{ c: 'RX', v: 7.17, p: 39 }, { c: 'DR', v: .788, p: 4.3 }], more: 0 } };
    await turn(q, at.join('..'), async () => { throw new Error('Ask again in a minute.') }, () => {}); expect(text(under(q, w, P, at))).toBe('Ask again in a minute.'); await turn(q, at.join('..'), async () => x, () => {}); await turn(q, at.join('..'), async () => x, () => {}); const h = under(q, w, P, at); expect(text(h).split('\n').map(y => y.trim())).toEqual(['RX +7.17B 39.0%', 'DR +788M 4.3%']); expect(h).toMatch(/width:100%.*width:11%/s);
  });
  it('brokers over more days than the row has say over which', async () => { const q = { ask: {}, measure: {} }, x = week(...d), far = dates[dates.indexOf(d[0]) - 19] ?? dates[0]; await turn(q, d.join('..'), async () => ({ ...x, by: { ...x.by!, from: far } }), () => {}); expect(text(under(q, m, P, d)).split('\n').at(-1)!.trim()).toMatch(/^Through BK −987M , AK −844M and 2 more, over \d+ \w{3}.* – \d+ \w{3}.* \(regular market\)$/) });
  it('the card draws it under its row', async () => { const c = { kind: 'measure', language: 'id', note: '', ask: {}, measure: {}, pack: P, names: [{ t: 'AAXX', m: measure(col, P as any) }], parts: [], notes: [], dates: {} } as any; await turn(c, d.join('..'), async () => week(...d), () => {}); const h = html(c, { logo: () => null }); expect(h.match(/class="su"/g)).toHaveLength(6); expect(h.indexOf('class="su"')).toBeGreaterThan(h.indexOf(`data-o="${d.join('..')}"`)) });
});
describe('what a figure says of one stock', () => {
  const at = (x: number, d: string) => ({ v: x, at: d }), own = { t: 'ARTO', says: { id: '<b>Untuk ARTO:</b> x', en: '<b>For ARTO:</b> x' }, u: '%', lo: at(4, '2026-11-24'), now: at(22.4, '2026-12-23'), hi: at(47.4, '2026-06-02') }, R = (more: object = {}, o: object = {}) => ({ kind: 'explain', language: 'id', plain: false, items: [{ n: 'Built-up', text: 'Makin besar <b>x</b>.' }], own: { ...own, ...o }, ...more }) as any;
  it('comes first, with its range, and what it means in general after it', () => { const t = text(explained(R())); expect(t).toBe('Untuk ARTO: x Low 4.0% Now 22.4% High 47.4% 24 Nov 2 Jun Secara umum: makin besar &lt;b&gt;x&lt;/b&gt;.'); expect(explained(R())).toContain('--at:42.4%'); expect(text(explained(R({ language: 'en', items: [{ n: '', text: 'RSI tells.' }] })))).toMatch(/^For ARTO: .* In general: RSI tells\.$/) });
  it('at an end of its range one label says both', () => { expect(text(explained(R({}, { now: own.hi })))).toContain('Low 4.0% Now, high 47.4%'); expect(text(explained(R({}, { now: own.lo })))).toContain('Now, low 4.0% High 47.4%') });
  it('of two things each stands under its name (ERRORS M1987)', () => { const t = text(explained(R({ items: [{ n: 'RSI', text: 'Satu.' }, { n: 'Built-up', text: 'Dua.' }] }))); expect(t).toMatch(/^Untuk ARTO: x .*RSI Satu\. Built-up Dua\.$/) });
  it('without a stock it is the words alone, as before', () => { expect(text(explained(R({ own: undefined })))).toBe('Built-up Makin besar &lt;b&gt;x&lt;/b&gt;.') });
});
describe('a branch in the history', () => {
  const x = (id: string, of?: string) => ({ id, ...(of ? { of } : {}), at: '', q: id, more: '', n: null, top: [] }), ids = (xs: any[]) => trees(xs).map(t => t.map(y => y.id).join('>'));
  it('stands under the conversation it is from, a branch of a branch too, the family asked in last first', () => { expect(ids([x('c', 'b'), x('z'), x('b', 'a'), x('a')])).toEqual(['a>c>b', 'z']); expect(ids([x('b', 'gone'), x('a')])).toEqual(['b', 'a']); expect(ids([x('a', 'b'), x('b', 'a')]).join()).toMatch(/a|b/) });
  it('says where it left, no more than text', () => { expect(divider('<img src=x>')).not.toContain('<img'); expect(divider('asing?').replace(/<[^>]+>/g, '').trim()).toBe('Branched from “asing?”') });
});
