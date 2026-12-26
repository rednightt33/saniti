/* The new Screener takes no typed number (the user 2026-12-25: "Untuk length, coba siapkan yang umum saja deh ... Kita buat
   parameterize saja semua"): every number field of the page and of its two windows is drawn as a list of prepared values. One
   place for all of them: the page's own modules draw their number inputs as before, and the markup is changed on its way in. The
   values of a limit come from the ready choices of the same measure (ready.json), filled up with the round numbers around them. */
import { displayScale, flowBudget, type Entry } from '../../../../apps/edge-bff/screener/src/entries.ts';
import type { Card } from '../../../../apps/edge-bff/screener/src/forms.ts';
import { CAP_BUCKETS } from '../../../../apps/edge-bff/screener/src/cap-filter.ts';
import * as Fo from '../../../../apps/edge-bff/screener/src/forms.ts';
import { S, ctx, entryOf } from '../../../../apps/edge-bff/screener/src/state.ts';
import { choiceCards } from './new.ts';

const SESS = [1, 2, 3, 5, 10, 20, 40, 60], BACK = [5, 10, 20, 40, 60, 120, 252], MONEY = [1, 5, 10, 20, 50, 100], CAPS = [.5, 5, 25, 100, 500, ...CAP_BUCKETS.flatMap(b => [b.min, b.max]).filter((x): x is number => x != null)];
const both = (xs: number[]) => [...xs.map(x => -x), 0, ...xs];
/** by unit, for a measure with too few ready choices of its own */
const UNIT: Record<string, number[]> = { '%': both([1, 2, 3, 5, 10, 20]), pts: both([1, 2, 3, 5, 10, 20]), x: [.5, .8, 1, 1.25, 1.5, 2, 3, 5, 10], rank: [], '0-100': [], '-1..1': both([.1, .2, .3, .5, .8]), '0-1': [.1, .15, .2, .25, .3, .5, .75], diff: both([.03, .05, .1, .2]), idr: both(MONEY), 'idr/tx': [5e6, 1e7, 2.5e7, 5e7, 1e8], lot: both([1e3, 1e4, 1e5, 1e6]), brokers: both([1, 2, 3, 5, 10]), days: both([1, 2, 3, 5, 8, 10]), sessions: [60, 126, 252, 504, 756], flag: [0, 1], 'idr per share': [50, 100, 200, 500, 1000, 2000, 5000, 10000],
  price_change: both([1, 5, 10, 25, 50, 100]), volume: both([1e6, 5e6, 1e7, 5e7, 1e8]), price_x_volume: both([1e9, 5e9, 1e10, 5e10]), other: both([1, 5, 10, 50, 100]) };
const tens = Array.from({ length: 19 }, (_, i) => (i + 1) * 5), r6 = (x: number) => Number(x.toPrecision(6));
/** the round numbers around a set of values: 5 to 95 for a 0 to 100 scale, else 1, 1.5, 2, 3, 5 of each power of ten */
export function around(v: number[], scale = true): number[] {
  const nz = v.filter(Boolean).map(Math.abs); if (!nz.length) return v; const lo = Math.min(...nz), hi = Math.max(...nz), pos = v.some(x => x > 0), neg = v.some(x => x < 0);
  if (scale && hi <= 100 && hi >= 60 && lo >= 5 && pos !== neg) return tens.map(x => neg ? -x : x);
  const xs: number[] = []; for (let p = Math.floor(Math.log10(lo)) - 1; p <= Math.ceil(Math.log10(hi)); p++) for (const m of [1, 1.5, 2, 3, 5]) { const x = r6(m * 10 ** p); if (x >= lo / 2 && x <= hi * 2) xs.push(x) }
  return [...(pos ? xs : []), ...(neg ? xs.map(x => -x) : []), ...(pos && neg ? [0] : [])];
}
/** averages of a volume or a value: never below zero */
const PLUS = new Set(['adv20_idr', 'I35', 'I36']);
const memo = new Map<string, number[]>(), nums = (c: Card) => [c.value, c.value2].filter((x): x is number => typeof x === 'number' && Number.isFinite(x));
/** the values of a condition's limit */
export function limits(e: Entry, opt: string | undefined): number[] {
  const o = e.opts.find(x => x.key === opt), unit = (o?.unit || '').toLowerCase(), band = o?.form === 'value_band_position', k = [e.key, unit, band, o?.form === 'gap'].join('|'), had = memo.get(k); if (had) return had;
  if (o?.form === 'gap') return [0, .5, 1, 1.5, 2, 3, 5, 10, 20, 50];
  const alone = new Set(e.opts.filter(x => x.value === 'input' && x.form !== 'gap').map(x => x.unit)).size < 2;
  let v = choiceCards(e.key).flatMap(c => { if (c.op) return c.op.measure === 'none' && !band && (alone || e.opts.some(x => x.output === c.op!.output && (x.unit || '').toLowerCase() === unit)) ? [c.op.value, c.op.value2].filter((x): x is number => typeof x === 'number' && Number.isFinite(x)).map(x => r6(x / displayScale(o?.unit))) : []; const q = Fo.optOf(e, c); return q?.value === 'input' && (q.unit || '').toLowerCase() === unit && (q.form === 'value_band_position') === band ? nums(c) : [] });
  { const z = v.filter(Boolean).map(Math.abs); if (z.length && Math.max(...z) / Math.min(...z) > 1e4) v = [] }   // two units under one name
  const xs = [...v, ...around(v, unit !== 'idr'), ...(new Set(v).size < 3 ? unit === 'rank' || unit === '0-100' ? tens : (UNIT[unit] ?? both([.1, .5, 1, 5, 10, 20])).filter(x => x >= 0 || !v.some(y => y > 0) || v.some(y => y < 0)) : []), ...(v.some(x => x < 0) ? [0] : [])];
  const ys = PLUS.has(e.key) ? xs.filter(x => x > 0) : xs; memo.set(k, ys); return ys;
}
/** "within" on a flow indicator: no more than the broker sessions its setup leaves */
const left = (e: Entry | undefined, params?: any) => e?.flow ? Math.max(1, flowBudget(e, params ?? Object.fromEntries(e.params.map(p => [p.key, p.default]))) ?? 60) : Infinity;
export const fitWithin = (e: Entry, c: Card) => { if (typeof c.within === 'number' && c.within >= left(e, c.params)) c.within = Math.max(1, ...SESS.filter(x => x < left(e, c.params))) };
/** another condition picked: its limits stand on their own list, the lower under the upper */
export function fit(e: Entry, c: Pick<Card, 'opt' | 'value' | 'value2' | 'params'>) {
  const o = e.opts.find(x => x.key === c.opt); if (!o) return;
  const lost = () => /drawn only with/.test(Fo.cardErrors(e, { id: 'x', on: true, entry: e.key, second: {}, within: 5, ...c } as Card, 60).op ?? '');
  if (lost()) out: for (const p of e.params) if (p.type === 'enum') { const was = c.params[p.key]; for (const v of p.options ?? []) { c.params[p.key] = v; if (!lost()) break out } c.params[p.key] = was }   // a line the setup does not draw: the setup follows
  if (o.value !== 'input') return; const xs = [...new Set(limits(e, c.opt))].sort((a, b) => a - b), n = xs.length, d = e.def.value, ok = (v: unknown) => typeof v === 'number' && xs.includes(v);
  if (!ok(c.value)) c.value = o.between && n > 1 ? xs[Math.floor(n / 4)] : ok(d) ? d as number : xs[Math.floor(n / 2)];
  if (o.between && n > 1) { if (c.value === xs[n - 1]) c.value = xs[Math.floor(n / 4)]; if (!ok(c.value2) || (c.value2 as number) <= (c.value as number)) c.value2 = xs[Math.min(n - 1, Math.max(xs.indexOf(c.value as number) + 1, Math.floor(n * 3 / 4)))] }
}
/** the values of a limit on another measure of the indicator (its percentile, its change) */
const opLimits = (e: Entry, measure: string) => { const v = [...choiceCards(e.key), ...(ctx.entries ?? []).flatMap(x => choiceCards(x.key))].filter(c => c.op?.measure === measure).flatMap(c => [c.op!.value, c.op!.value2]).filter((x): x is number => typeof x === 'number' && Number.isFinite(x)); return v.length ? [...v, ...around(v)] : UNIT['%'] };

function valuesOf(d: DOMStringMap, el: Element): number[] {
  if (d.u) return d.u === 'adv' ? MONEY : d.u === 'price' ? [50, 100, 200, 500, 1000, 2000, 5000] : CAPS;
  if (el.id === 'atl') return SESS.concat([4, 6, 7, 8, 9]);
  const k = d.k ?? d.af ?? d.fk ?? d.o ?? d.ao, c = d.c ? S.cards.find(x => x.id === d.c) : d.f != null ? S.universe.filters[Number(d.f)] : undefined, e = c ? entryOf(c) : ctx.byKey.get(d.ent || '');
  if (d.oa || d.aoa) return BACK;
  if (k === 'k') return [1, 2, 3, 4, 5, 10]; if (k !== 'value' && k !== 'value2') return k === 'within' ? SESS.filter(x => x < left(e, c?.params) || x === 1) : SESS;
  return !e ? [0] : d.o || d.ao ? opLimits(e, c?.op?.measure ?? d.ms ?? '') : limits(e, c?.opt ?? d.opt);
}
const text = (x: number) => { const a = Math.abs(x), s = a >= 1e9 ? r6(a / 1e9) + 'B' : a >= 1e6 ? r6(a / 1e6) + 'M' : a.toLocaleString('en-US', { maximumFractionDigits: 4 }); return (x < 0 ? '−' : '') + s };
const DROP = new Set(['type', 'min', 'max', 'step', 'value', 'style', 'class', 'placeholder']), isEnd = (d: DOMStringMap) => (d.k ?? d.af ?? d.fk ?? d.o ?? d.ao) || '';
/** a list in place of a number field */
function toList(i: HTMLInputElement, root: ParentNode) {
  const v = i.getAttribute('value') ?? '', min = i.min === '' ? -Infinity : Number(i.min), max = i.max === '' ? Infinity : Number(i.max), d = i.dataset, end = isEnd(d);
  const mate = end === 'value' || end === 'value2' ? [...root.querySelectorAll<HTMLElement>('input[type="number"],select[data-was]')].find(x => x !== i && isEnd(x.dataset) === (end === 'value' ? 'value2' : 'value') && ['c', 'ai', 'f'].every(q => x.dataset[q] === d[q])) : null, mv = mate ? Number(mate.dataset.was ?? mate.getAttribute('value')) : NaN;
  const s = document.createElement('select'); s.className = 'sel num'; for (const a of [...i.attributes]) if (!DROP.has(a.name)) s.setAttribute(a.name, a.value); s.dataset.was = v;
  const xs = [...new Set([...valuesOf(d, i).filter(x => x >= min && x <= max && (Number.isNaN(mv) || (end === 'value' ? x < mv : x > mv))), ...(v === '' ? [] : [Number(v)])])].sort((a, b) => a - b);
  s.innerHTML = (v === '' || i.placeholder ? `<option value=""${v === '' ? ' selected' : ''}>${i.placeholder ? i.placeholder[0].toUpperCase() + i.placeholder.slice(1) : '—'}</option>` : '') + xs.map(x => `<option value="${x}"${v !== '' && x === Number(v) ? ' selected' : ''}>${text(x)}</option>`).join('');
  i.replaceWith(s);
}
/** every markup the page draws passes here */
export function install() {
  const P = Element.prototype, I = Object.getOwnPropertyDescriptor(P, 'innerHTML')!, O = Object.getOwnPropertyDescriptor(P, 'outerHTML')!, A = P.insertAdjacentHTML;
  const conv = (h: any) => { const t = String(h); if (!t.includes('type="number"')) return h; const b = document.createElement('template'); I.set!.call(b, t); b.content.querySelectorAll<HTMLInputElement>('input[type="number"]').forEach(i => toList(i, b.content)); return I.get!.call(b) };
  Object.defineProperty(P, 'innerHTML', { ...I, set(h) { I.set!.call(this, conv(h)) } }); Object.defineProperty(P, 'outerHTML', { ...O, set(h) { O.set!.call(this, conv(h)) } });
  P.insertAdjacentHTML = function (w, h) { A.call(this, w, conv(h)) };
}
