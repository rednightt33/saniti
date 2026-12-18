/* EXEC-MCAP M5-4: the Market cap universe filter (user 2026-12-14, MC7: "pakai batas prototipe"): the prototype's Min
   and Max in Rp T and its buckets (CAPB: Mega, Big, Mid, Small, Micro). It is one metric filter of the universe on the
   catalog's `cap` entry, a VALUE test on the row's market cap (core universe.ts applies it with the other attribute
   filters; a stock without a market cap fails it), so a saved screen, a preset, the definition hash and the worker read
   it as every metric filter: nothing of its own on the wire. The quick filter, its More filters group and its chip edit
   that card; Metric filters lists the others. Whether it can be used is the catalog's: the entry's availability (the
   publication carries the mcap file, core validate.ts), never a list on the page.
   Bounds: a card of an IDR metric holds its values in Rp B (forms.ts displayScale), the filter in Rp T. Min and Max is
   `between` (both inclusive), Min alone `gt`, Max alone `lt` (the operators a metric card offers, entries.ts
   metricEntry), so a card edited in Metric filters and the filter read each other. */
import type { Entry } from './entries.ts';
import { nf } from './format.ts';
import { newCard, type Card } from './forms.ts';
import { ctx } from './state.ts';
import { T } from './texts.ts';

export const CAP_ENTRY = 'cap';
/** Rp T; null = open */
export interface CapRange { min: number | null; max: number | null }
/** the prototype's buckets (CAPB), Rp T */
export const CAP_BUCKETS: readonly ({ name: string } & CapRange)[] = [
  { name:'Mega', min:200, max:null }, { name:'Big', min:50, max:200 }, { name:'Mid', min:10, max:50 },
  { name:'Small', min:1, max:10 }, { name:'Micro', min:null, max:1 },
];
const B_PER_T = 1000;
const OP_OF = (o: string) => o.split('|')[2];

/** the catalog's market-cap entry, when the catalog has one */
export const capEntry = (): Entry | undefined => ctx.byKey.get(CAP_ENTRY);
/** market cap can be filtered on: the catalog offers its entry (the publication carries the market caps) */
export const capOn = () => !!capEntry()?.available;
/** why it cannot, in the catalog's words */
export const capReason = () => capEntry()?.reason || T.noCap;
/** a card the filter reads: the cap entry on a plain value test (not a raw card, not an operator) */
export const isCapCard = (c: Card) => c.entry === CAP_ENTRY && !c.raw && !c.op && ['gt', 'lt', 'between'].includes(OP_OF(c.opt));
/** the card the filter edits: the first market-cap card of the universe's filters, or -1 */
export const capIndex = (filters: readonly Card[]) => filters.findIndex(isCapCard);

// rounded to a rupiah (1e-12 T): enough to undo float noise (1.1 x 1000), never enough to make 199.9999999T read 200T (D-06)
const toT = (v: number | '') => v === '' || !Number.isFinite(v) ? null : Math.round(v / B_PER_T * 1e12) / 1e12;
const toB = (v: number) => Math.round(v * B_PER_T * 1e9) / 1e9;
/** the range a card holds (Rp T) */
export function capRange(c: Card | undefined): CapRange {
  if (!c) return { min:null, max:null };
  const op = OP_OF(c.opt);
  return op === 'between' ? { min:toT(c.value), max:toT(c.value2) } : op === 'gt' ? { min:toT(c.value), max:null } : op === 'lt' ? { min:null, max:toT(c.value) } : { min:null, max:null };
}
/** the range the universe filters by now */
export const capRangeOf = (filters: readonly Card[]) => capRange(filters[capIndex(filters)]);
/** the filters with the range set on the market-cap card (made when missing, removed when the range is open) */
export function withCapRange(filters: readonly Card[], r: CapRange, e: Entry | undefined = capEntry()): Card[] {
  const i = capIndex(filters);
  if (r.min == null && r.max == null) return filters.filter((_, k) => k !== i);
  const op = r.min != null && r.max != null ? 'between' : r.min != null ? 'gt' : 'lt';
  const v = { opt:`metric|value|${op}`, value:toB((r.min ?? r.max)!), value2:(op === 'between' ? toB(r.max!) : '') as number | '' };
  if (i >= 0) return filters.map((f, k) => k === i ? { ...f, ...v, on:true } : f);
  if (!e) return [...filters];
  return [...filters, newCard(e, filters.map(f => f.id), v)];
}
/** the bucket a range is, or null */
export const bucketOf = (r: CapRange) => CAP_BUCKETS.find(b => b.min === r.min && b.max === r.max)?.name ?? null;
/** a bound in Rp T as typed (EXEC-MCAP check D-06: 0.0005T read "0.00T"): the fewest decimals (at most 9) that write it exactly, so 0.0005 stays 0.0005 and 0.25 stays 0.25 */
const tn = (v: number) => { let d = 0; while (d < 9 && Number(v.toFixed(d)) !== v) d++; return nf(v, d) };
/** a range in words: "10–50T", "> 200T", "< 1T"; "All" when open */
export const capRangeText = (r: CapRange) => r.min != null && r.max != null ? `${tn(r.min)}–${tn(r.max)}T` : r.min != null ? `> ${tn(r.min)}T` : r.max != null ? `< ${tn(r.max)}T` : 'All';
/** the quick filter's value: the bucket's name, else the range */
export const capVal = (filters: readonly Card[]) => { const r = capRangeOf(filters); return bucketOf(r) ?? capRangeText(r) };
/** a bucket's tooltip: its name and bounds in words */
export const bucketTitle = (b: CapRange & { name: string }) => `${b.name}: market cap ${b.min != null && b.max != null ? `from Rp ${tn(b.min)}T to Rp ${tn(b.max)}T` : b.min != null ? `above Rp ${tn(b.min)}T` : `below Rp ${tn(b.max!)}T`}`;
/** a bucket click: that bucket, or no filter when it is the one set */
export function toggleBucket(filters: readonly Card[], name: string): Card[] {
  const b = CAP_BUCKETS.find(x => x.name === name); if (!b) return [...filters];
  return withCapRange(filters, bucketOf(capRangeOf(filters)) === name ? { min:null, max:null } : { min:b.min, max:b.max });
}
/** what the filter does, for its group and chip */
export const CAP_NOTE = 'Market cap (close × shares outstanding) at the evaluation date. A stock without a market cap is left out while this filter is set.';
