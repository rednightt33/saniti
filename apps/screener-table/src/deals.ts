/* What each broker's foreign and domestic clients bought and sold of every stock on every day, in rupiah and in lots, of the regular market (EXEC UD1175; the user 2027-01-02: "apakah saat ini kita bisa screen saham yg loaders tipe x y z top 6 yg beli dr a-b, yg saat ini harga
   sahamnya dibawah loaders line?"). A price somebody paid is rupiah over lots, and the running sums (flows.ts) keep the rupiah of the net alone; so the days stand here as they were published, and a price is worked out of them when it is asked for (paid.ts).

     deals/deals-<n>.bin   the days, each a block of its own; a block is the parts of 96 stocks one after the other, in the order of `stocks`, and a part holds where each of its stocks' rows begin, then the rows, a column after the other
     deals/deals.json      written last, by a rename: the stocks and the brokers by their places, and of each day where its block stands, how large its parts are and the file it was made from

   An update writes only the days that differ by their own fingerprint, into room that no day of the index in use stands in, so a reader goes on with what it has. A stock or a broker that is new takes the next place, so an older day's block stays as it is. It is read a part
   at a time over the days that are asked for, each part in one piece and many at once: the service's disk is a volume over a network, where every piece costs a millisecond or more however small it is, and nobody else is served while one is waited for (ERRORS M2077: in eight pieces
   each, one after the other, twenty days took 14 seconds).

   Beside the days stand the sums of each whole month, in blocks of the same make: of every stock what each broker's foreign and domestic clients bought and sold in it, and on which of its days. What somebody paid between two days is then a few months and the days at both ends: of two years 60 blocks in place of 472, a fifth of the
   bytes (`totals`; the reading of every day took 3.4 seconds on the service, by 5.5 ms a day). They are made of the days that stand here, and again where a day of theirs differs. No day is held, and what the system keeps of the file is given back as the reading goes on (one file, or that would take a program for each day). */
import { spawn } from 'node:child_process';
import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { promisify } from 'node:util';
import type { BrokerDay } from '../../screener-worker/src/broker.ts';
import { periodsIn, type DayRef, type Range } from './flows.ts';
import { together } from './wait.ts';

const FORM = 2;
/** where a block begins, and the stocks in it; of each of its parts the rows, and the numbers too large for their column or no whole number of it */ interface Block { at: number; s: number; n: number[]; x: number[] }
interface Month extends Block { /** "2026-11", how many days it has, and what they were */ m: string; days: number; sha: string }
interface Kept { form: number; file: string; stocks: string[]; brokers: string[]; days: (DayRef & Block)[]; /** none in a file written before there were any */ months?: Month[] }
const readKept = (dir: string): Kept | null => { try { const x = JSON.parse(fs.readFileSync(path.join(dir, 'deals.json'), 'utf8')) as Kept; return x.form === FORM && fs.existsSync(path.join(dir, x.file)) ? x : null } catch { return null } };
/* A row: the rupiah bought and sold in hundreds and the shares bought and sold, whole numbers of 4 bytes, its broker and its side. Rupiah and shares come out of them as they were published, to the last digit; what does not fit (more than 429 billion of one broker in one stock on a day) stands in a list of its
   own. In doubles the days since January 2025 were 400 MB, and a price over all of them was 2 seconds of reading alone (measured 2027-01-02). */
const AMOUNTS = 4, ODD = 2 ** 32 - 1 /* stands where a number did not fit */, by = (c: number): number => c < 2 ? 1 / 100 : 100 /* rupiah in hundreds, lots as shares */;
const bytes = (x: ArrayBufferView) => new Uint8Array(x.buffer as ArrayBuffer, x.byteOffset, x.byteLength);
/** the stocks of a part, and how many parts a day's stocks are */ const TOGETHER = 96, partsOf = (stocks: number): number => Math.ceil(stocks / TOGETHER);
/** Where the columns of a part begin, those of wide numbers first so each stands on a place it can be read from: the numbers that do not fit; where a stock's rows begin (one more than there are stocks); where the numbers that do not fit belong (row and column); the amounts; the broker; 1 for a stock that was
    traded that day in any market; the side */
function layout(m: number, n: number, x: number): { start: number; where: number; v: number; b: number; has: number; i: number; size: number } { const start = 8 * x, where = start + 4 * (m + 1), v = where + 4 * x, b = v + 4 * AMOUNTS * n, has = b + 2 * n, i = has + m; return { start, where, v, b, has, i, size: Math.ceil((i + n) / 8) * 8 } }
/** behind a part of a month: of each stock its days with a trade in any market, and those with one in the regular market, a bit a day */ const MARKS = (m: number): number => 8 * m;
const inPart = (d: { s: number }, g: number): number => Math.min(TOGETHER, d.s - g * TOGETHER), sizeOf = (d: { s: number; n: number[]; x: number[]; m?: string }, until = d.n.length): number => { let size = 0; for (let g = 0; g < until; g++) size += layout(inPart(d, g), d.n[g], d.x[g]).size + (d.m ? MARKS(inPart(d, g)) : 0); return size }, /** blocks begin on these, so the newest day, made again through the day a little larger each time, finds room where it stood */ STEP = 1 << 18, roomOf = (n: number): number => Math.ceil(n / STEP) * STEP;

/** a part as it is written: where each stock's rows begin, its mark, and the rows, rupiah and lots as they were published */
function pack(start: Uint32Array, has: Uint8Array, cols: readonly ArrayLike<number>[], broker: ArrayLike<number>, side: ArrayLike<number>): { out: Uint8Array; n: number; x: number } {
  const odd: [number, number][] = [], m = has.length, n = broker.length, ints = cols.map((col, c) => Uint32Array.from(col, (v, k) => { const y = Math.round(v * by(c)); if (y < 0 || y >= ODD || (c < 2 ? y * 100 : y / 100) !== v) { odd.push([AMOUNTS * k + c, v]); return ODD } return y })), L = layout(m, n, odd.length), out = new Uint8Array(L.size);
  out.set(bytes(Float64Array.from(odd, x => x[1])), 0); out.set(bytes(start), L.start); out.set(bytes(Uint32Array.from(odd, x => x[0])), L.where); ints.forEach((c, k) => out.set(bytes(c), L.v + 4 * k * n)); out.set(bytes(Uint16Array.from(broker)), L.b); out.set(has, L.has); out.set(Uint8Array.from(side), L.i); return { out, n, x: odd.length };
}
/** a part as it is read */
function open(B: ArrayBuffer, d: Block, g: number): { m: number; start: Uint32Array; has: Uint8Array; v: Uint32Array[]; b: Uint16Array; i: Uint8Array; odd: Map<number, number>; marks: number } {
  const m = inPart(d, g), n = d.n[g], X = d.x[g], L = layout(m, n, X), odd = new Map<number, number>(); if (X) { const where = new Uint32Array(B, L.where, X), amount = new Float64Array(B, 0, X); where.forEach((y, j) => odd.set(y, amount[j])) }
  return { m, start: new Uint32Array(B, L.start, m + 1), has: new Uint8Array(B, L.has, m), v: [0, 1, 2, 3].map(c => new Uint32Array(B, L.v + 4 * c * n, n)), b: new Uint16Array(B, L.b, n), i: new Uint8Array(B, L.i, n), odd, marks: L.size };
}
/** the sums of a month, a part after the other, of its days as they stand in the file */
function monthOf(fd: number, days: readonly Block[], stocks: number): { its: Uint8Array[]; n: number[]; x: number[] } {
  const its: Uint8Array[] = [], N: number[] = [], X: number[] = [];
  for (let g = 0; g < partsOf(stocks); g++) { const m = inPart({ s: stocks }, g), sums = Array.from({ length: m }, () => new Map<number, number[]>()), any = new Uint32Array(m), dealt = new Uint32Array(m);
    for (const [q, d] of days.entries()) { if (g >= d.n.length) continue; const b = new Uint8Array(layout(inPart(d, g), d.n[g], d.x[g]).size); for (let w = 0, at = d.at + sizeOf(d, g); w < b.length;) { const k = fs.readSync(fd, b, w, b.length - w, at + w); if (!k) throw new Error('the broker days end early'); w += k } const p = open(b.buffer, d, g);
      for (let j = 0; j < p.m; j++) { if (!p.has[j]) continue; any[j] |= 1 << q; if (p.start[j + 1] > p.start[j]) dealt[j] |= 1 << q; for (let r = p.start[j]; r < p.start[j + 1]; r++) { const k = 2 * p.b[r] + p.i[r]; let y = sums[j].get(k); if (!y) sums[j].set(k, y = [0, 0, 0, 0]); for (let c = 0; c < AMOUNTS; c++) { const z = p.v[c][r]; /* whole shares, for lots are hundredths of them: then the sum is the same in whatever order */ y[c] += z === ODD ? p.odd.get(AMOUNTS * r + c)! * (c < 2 ? 1 : 100) : c < 2 ? z * 100 : z } } } }
    const start = new Uint32Array(m + 1), keys: number[] = [], cols: number[][] = [[], [], [], []]; for (let j = 0; j < m; j++) { start[j] = keys.length; for (const [k, y] of [...sums[j]].sort((a, b) => a[0] - b[0])) { keys.push(k); y.forEach((v, c) => cols[c].push(c < 2 ? v : v / 100)) } } start[m] = keys.length;
    const p = pack(start, Uint8Array.from(any, x => +!!x), cols, keys.map(k => k >> 1), keys.map(k => k & 1)), out = new Uint8Array(p.out.length + MARKS(m)); out.set(p.out); out.set(bytes(any), p.out.length); out.set(bytes(dealt), p.out.length + 4 * m); its.push(out); N.push(p.n); X.push(p.x) } return { its, n: N, x: X };
}
/** Brings the kept days to those that are published. Null when nothing differs */
export async function updateDeals(dir: string, want: readonly DayRef[], read: (days: readonly DayRef[]) => AsyncIterable<BrokerDay>): Promise<{ days: number; from: string; to: string; written: number; mb: number } | null> {
  if (!want.length) return null; fs.mkdirSync(dir, { recursive: true }); const held = readKept(dir), had = new Map((held?.days ?? []).map(d => [`${d.date} ${d.sha256}`, d])), todo = want.filter(d => !had.has(`${d.date} ${d.sha256}`)), last = want.at(-1)!.date.slice(0, 7), whole = [...new Set(want.map(d => d.date.slice(0, 7)))].filter(m => m < last).map(m => { const ds = want.filter(d => d.date.startsWith(m)); return { m, days: ds.length, sha: crypto.createHash('sha256').update(ds.map(d => `${d.date} ${d.sha256}`).join()).digest('hex').slice(0, 20) } }), kept = new Map((held?.months ?? []).map(x => [`${x.m} ${x.sha}`, x])); if (!todo.length && held!.days.length === want.length && whole.length === kept.size && whole.every(x => kept.has(`${x.m} ${x.sha}`))) return null;
  const file = held?.file ?? `deals-${Number(fs.readdirSync(dir).flatMap(f => /^deals-(\d+)\.bin$/.exec(f)?.[1] ?? []).at(-1) ?? 0) + 1}.bin`, stocks = new Map((held?.stocks ?? []).map((t, k) => [t, k])), brokers = new Map((held?.brokers ?? []).map((t, k) => [t, k])), place = (m: Map<string, number>, name: string) => { let k = m.get(name); if (k === undefined) m.set(name, k = m.size); return k };
  const taken = [...held?.days ?? [], ...held?.months ?? []].map(d => [d.at, d.at + roomOf(sizeOf(d))]).sort((a, b) => a[0] - b[0]), free = (size: number): number => { let at = 0; for (const [a, z] of taken) { if (a - at >= size) break; at = Math.max(at, z) } taken.push([at, at + roomOf(size)]); taken.sort((a, b) => a[0] - b[0]); return at };
  const fd = fs.openSync(path.join(dir, file), held ? 'r+' : 'w+'); let n = 0; const put = (its: Uint8Array[]): number => { const b = Buffer.concat(its), at = free(b.length); for (let w = 0; w < b.length;) w += fs.writeSync(fd, b, w, b.length - w, at + w); return at };
  try { for await (const d of read(todo)) { const ref = todo[n++]; if (d.date !== ref?.date || d.sha256 !== ref.sha256) throw new Error(`broker day ${ref?.date} was asked for, ${d.date} came`);
    for (const t of d.tickers) place(stocks, t); const own = new Map(d.tickers.map((t, k) => [stocks.get(t)!, k])), code = d.brokers.map(b => place(brokers, b)), S = stocks.size, its: Uint8Array[] = [], N: number[] = [], X: number[] = [];
    for (let g = 0; g < partsOf(S); g++) { const m = inPart({ s: S }, g), rows: number[] = [], start = new Uint32Array(m + 1), has = new Uint8Array(m);
      for (let j = 0; j < m; j++) { start[j] = rows.length; const k = own.get(g * TOGETHER + j); if (k === undefined) continue; has[j] = 1; for (let r = d.starts[k]; r < d.starts[k + 1]; r++) if (d.m[r] === 0) rows.push(r) } start[m] = rows.length;
      const p = pack(start, has, [d.bv, d.sv, d.bl, d.sl].map(col => Float64Array.from(rows, r => col[r])), rows.map(r => code[d.b[r]]), rows.map(r => d.i[r])); its.push(p.out); N.push(p.n); X.push(p.x) }
    had.set(`${d.date} ${d.sha256}`, { ...ref, at: put(its), s: S, n: N, x: X }) }
  if (n !== todo.length) throw new Error(`${todo.length} broker days were asked for, ${n} came`);
  for (const x of whole) { const key = `${x.m} ${x.sha}`; if (kept.has(key)) continue; const y = monthOf(fd, want.filter(d => d.date.startsWith(x.m)).map(d => had.get(`${d.date} ${d.sha256}`)!), stocks.size); kept.set(key, { ...x, at: put(y.its), s: stocks.size, n: y.n, x: y.x }) } fs.fsyncSync(fd) } finally { fs.closeSync(fd) }
  const days = want.map(d => had.get(`${d.date} ${d.sha256}`)!), tmp = path.join(dir, `deals.json.${process.pid}.tmp`); fs.writeFileSync(tmp, JSON.stringify({ form: FORM, file, stocks: [...stocks.keys()], brokers: [...brokers.keys()], days, months: whole.map(x => kept.get(`${x.m} ${x.sha}`)!) } satisfies Kept)); fs.renameSync(tmp, path.join(dir, 'deals.json'));
  for (const f of fs.readdirSync(dir)) if (f !== file && f !== 'deals.json') fs.rmSync(path.join(dir, f), { force: true });
  return { days: days.length, from: days[0].date, to: days.at(-1)!.date, written: n, mb: Math.round(fs.statSync(path.join(dir, file)).size / 1e6) };
}

/** the rows of one stock on some days, as the formulas read a broker table (flowmetrics.ts BrokerRowsLike); the arrays are filled again for the next stock */
export interface Rows { rows: number; dates: readonly string[]; brokers: readonly string[]; investor_types: readonly string[]; boards: readonly string[]; D: Uint16Array; B: Uint16Array; I: Uint8Array; M: Uint8Array; BV: Float64Array; SV: Float64Array; BL: Float64Array; SL: Float64Array; BF: Float64Array; SF: Float64Array }
const NONE = '~', /** so many parts are asked of the disk at once, each of some 60 KB */ AT_ONCE = 32, readAt = promisify(fs.read) as (fd: number, into: Uint8Array, at: number, size: number, from: number) => Promise<{ bytesRead: number }>;
/** gives a buffer back to the system at once. Left to the collector it stays for as long as the service is quiet, and a service is paid for by the memory it holds: 135 MB stood there after two years of every broker (ERRORS M2077) */
const letGo = (b: ArrayBufferLike): void => { (b as unknown as { transfer(n: number): unknown }).transfer(0) };
class Held {
  n = 0; room = 2048; D!: Uint16Array; B!: Uint16Array; I!: Uint8Array; V!: Float64Array[]; constructor() { this.make() }
  private make(): void { const o = this.all(), put = <T extends { set(x: ArrayLike<number>): void }>(x: T, k: number): T => { if (o[k]) x.set(o[k]); return x }; this.D = put(new Uint16Array(this.room), 0); this.B = put(new Uint16Array(this.room), 1); this.I = put(new Uint8Array(this.room), 2); this.V = [3, 4, 5, 6].map(k => put(new Float64Array(this.room), k)); for (const x of o) letGo(x.buffer) }
  private all(): (Uint16Array | Uint8Array | Float64Array)[] { return this.D ? [this.D, this.B, this.I, ...this.V] : [] }
  drop(): void { for (const x of this.all()) letGo(x.buffer) }
  /** room for so many more */ fit(more: number): this { if (this.n + more > this.room) { while (this.n + more > this.room) this.room *= 2; this.make() } return this }
}
/** The kept days as they are read */
export class Deals {
  private k: Kept; private fd: number; private file: string; readonly place: Map<string, number>; /** how often the disk was asked */ pieces = 0;
  constructor(dir: string) { const k = readKept(dir); if (!k?.days.length) throw new Error('there are no broker days'); this.k = k; this.file = path.join(dir, k.file); this.fd = fs.openSync(this.file, 'r'); this.place = new Map(k.stocks.map((t, n) => [t, n])) }
  close(): void { fs.closeSync(this.fd) }
  /** what the system still holds in memory of the file given back: Railway counts it as the service's (flows.ts) */
  private release(): void { spawn('dd', [`if=${this.file}`, 'iflag=nocache', 'count=0'], { stdio: 'ignore' }).on('error', () => undefined).unref() }
  /** the same days as they stood on a day; null before the first */
  until(day: string): Deals | null { const days = this.k.days.filter(d => d.date <= day); return days.length ? Object.assign(Object.create(Deals.prototype) as Deals, this, { k: { ...this.k, days, months: this.k.months?.filter(x => days.filter(d => d.date.startsWith(x.m)).length === x.days) } }) : null }
  get first(): string { return this.k.days[0].date }
  get last(): string { return this.k.days.at(-1)!.date }
  get dates(): string[] { return this.k.days.map(d => d.date) }
  get sessions(): number { return this.k.days.length }
  get brokers(): readonly string[] { return this.k.brokers }
  get id(): string { return `${this.k.days.length} ${this.k.days.at(-1)!.sha256}` }
  range(from: string, to: string): Range | null { const D = this.k.days, a = D.findIndex(d => d.date >= from), z = D.findLastIndex(d => d.date <= to); return a < 0 || z < a ? null : { from: D[a].date, to: D[z].date, sessions: z - a + 1 } }
  periods(r: Pick<Range, 'from' | 'to'>, every: 'week' | 'month'): Range[] { return periodsIn(this.dates, r, every) }
  /** What each broker bought and sold of each stock between two days, all in all: the months that lie whole between them, and the days beside. A day the stock has no candle of is left out, as the formulas leave it, and lots are counted in the shares of now: `days` says of some days of one month which of them count (a bit each), `factor` by how much the
      lots of a day are multiplied, NaN for days among which that changes. Where a month holds something else than that, its days are read for that stock. `use` is given the stock, its first and last day, and by each broker's place the rupiah and the shares bought and sold (`had` 1: it did something); they are filled again for the next stock */
  async totals(want: readonly string[], from: string, to: string, whose: Uint8Array, of: { days(t: string, days: readonly string[]): number; factor(t: string, days: readonly string[]): number }, use: (t: string, x: { first: string; last: string; had: Uint8Array; sums: Float64Array }) => void, rest: () => Promise<void>): Promise<void> {
    const D = this.k.days, a = D.findIndex(d => d.date >= from), z = D.findLastIndex(d => d.date <= to), N = this.k.brokers.length; if (a < 0 || z < a) return; const months = (this.k.months ?? []).flatMap(x => { const f = D.findIndex(d => d.date.startsWith(x.m)); return f >= a && f + x.days - 1 <= z ? [{ x, f, days: D.slice(f, f + x.days).map(d => d.date) }] : [] }), inside = new Set(months.flatMap(y => y.days.map((_, k) => y.f + k))), ends = Array.from({ length: z - a + 1 }, (_, k) => a + k).filter(k => !inside.has(k));
    const parts = new Map<number, { t: string; o: number }[]>(); for (const t of want) { const s = this.place.get(t); if (s === undefined) continue; const g = Math.floor(s / TOGETHER), xs = parts.get(g); if (xs) xs.push({ t, o: s - g * TOGETHER }); else parts.set(g, [{ t, o: s - g * TOGETHER }]) }
    const read = async (d: Block & { m?: string }, g: number): Promise<ReturnType<typeof open> & { B: ArrayBuffer }> => { const size = layout(inPart(d, g), d.n[g], d.x[g]).size + (d.m ? MARKS(inPart(d, g)) : 0), B = new ArrayBuffer(size), b = new Uint8Array(B); let n = 0; while (n < size) { this.pieces++; const { bytesRead } = await readAt(this.fd, b, n, size - n, d.at + sizeOf(d, g) + n); if (!bytesRead) throw new Error('the broker days end early'); n += bytesRead } return { ...open(B, d, g), B } };
    const sums = Array.from({ length: TOGETHER }, () => new Float64Array(AMOUNTS * N)), had = Array.from({ length: TOGETHER }, () => new Uint8Array(N)), first = new Int32Array(TOGETHER), last = new Int32Array(TOGETHER);
    const add = (p: ReturnType<typeof open>, o: number, x: Float64Array, h: Uint8Array, by1: number): void => { const [v0, v1, v2, v3] = p.v; for (let r = p.start[o]; r < p.start[o + 1]; r++) { const c = p.b[r]; if (!(whose[c] & 1 << p.i[r])) continue; h[c] = 1; const q = AMOUNTS * c, y0 = v0[r], y1 = v1[r], y2 = v2[r], y3 = v3[r]; x[q] += y0 === ODD ? p.odd.get(AMOUNTS * r)! : y0 * 100; x[q + 1] += y1 === ODD ? p.odd.get(AMOUNTS * r + 1)! : y1 * 100; x[q + 2] += (y2 === ODD ? 100 * p.odd.get(AMOUNTS * r + 2)! : y2) * by1; x[q + 3] += (y3 === ODD ? 100 * p.odd.get(AMOUNTS * r + 3)! : y3) * by1 } };
    try { for (const [g, xs] of [...parts].sort((x, y) => x[0] - y[0])) { for (const [j] of xs.entries()) { sums[j].fill(0); had[j].fill(0) } first.fill(-1); last.fill(-1); const seen = (j: number, k: number) => { if (first[j] < 0 || k < first[j]) first[j] = k; if (k > last[j]) last[j] = k };
      // the months first: they say of which stocks their days are read after all
      const by = new Map<number, number[]>(); for (const k of ends) by.set(k, [...xs.keys()]);
      await together(months.length, async q => { const { x, f, days } = months[q]; if (g >= x.n.length) return; const p = await read(x, g), any = new Uint32Array(p.B, p.marks, p.m), dealt = new Uint32Array(p.B, p.marks + 4 * p.m, p.m);
        for (const [j, { t, o }] of xs.entries()) { if (o >= p.m || !any[o]) continue; const on = of.days(t, days), its = any[o] & on; if (!its) continue; const by1 = of.factor(t, days); if (dealt[o] & ~on || Number.isNaN(by1)) { days.forEach((_, k) => { const y = by.get(f + k); if (y) y.push(j); else by.set(f + k, [j]) }); continue } seen(j, f + 31 - Math.clz32(its & -its)); seen(j, f + 31 - Math.clz32(its)); add(p, o, sums[j], had[j], by1) } letGo(p.B) }, AT_ONCE); await rest();
      const ks = [...by.keys()].filter(k => g < D[k].n.length); await together(ks.length, async q => { const k = ks[q], p = await read(D[k], g); for (const j of by.get(k)!) { const { t, o } = xs[j]; if (o >= p.m || !p.has[o]) continue; const day = [D[k].date]; if (!of.days(t, day)) continue; seen(j, k); add(p, o, sums[j], had[j], of.factor(t, day)) } letGo(p.B) }, AT_ONCE); await rest();
      for (const [j, { t }] of xs.entries()) if (first[j] >= 0) use(t, { first: D[first[j]].date, last: D[last[j]].date, had: had[j], sums: sums[j] }); await rest() } } finally { this.release() }
  }
  /** The rows of each stock asked for, over the broker days from `from` to `to`, one stock after the other. `whose`: of each broker by its place in `brokers` the sides that are counted (1 domestic, 2 foreign). A day on which the stock was traded and none of them did is there as a row of
      nothing: it is a day of the stock's all the same, and a window counts it. `rest` gives others their turn */
  async each(want: readonly { t: string; from: string; to: string }[], whose: Uint8Array, use: (t: string, r: Rows) => void, rest: () => Promise<void>): Promise<void> {
    const D = this.k.days, dates = this.dates, brokers = [...this.k.brokers, NONE], none = brokers.length - 1, xs = want.flatMap(w => { const s = this.place.get(w.t), a = D.findIndex(d => d.date >= w.from), z = D.findLastIndex(d => d.date <= w.to); return s === undefined || a < 0 || z < a ? [] : [{ t: w.t, s, a, z }] }).sort((x, y) => x.s - y.s);
    let got = 0; const rows: Held[] = [], into: ArrayBuffer[] = [], read = async (k: number, size: number, from: number): Promise<ArrayBuffer> => { if (!into[k] || into[k].byteLength < size) into[k] = new ArrayBuffer(Math.ceil(size * 1.3 / 8) * 8); const at = into[k], b = new Uint8Array(at, 0, size); let n = 0; while (n < size) { this.pieces++; const { bytesRead } = await readAt(this.fd, b, n, size - n, from + n); if (!bytesRead) throw new Error('the broker days end early'); n += bytesRead } got += n; return at };
    // what is read one after the other: so many days of the stocks that stand together, and whether they are the last of these stocks
    const loads: { g: number; part: typeof xs; days: number[]; first: boolean; end: boolean }[] = []; for (let c = 0; c < xs.length;) { const g = Math.floor(xs[c].s / TOGETHER), part: typeof xs = []; while (c < xs.length && Math.floor(xs[c].s / TOGETHER) === g) part.push(xs[c++]);
      const days: number[] = []; for (let d = Math.min(...part.map(x => x.a)); d <= Math.max(...part.map(x => x.z)); d++) if (g < D[d].n.length && part.some(x => x.a <= d && d <= x.z && x.s < D[d].s)) days.push(d); for (let q = 0; q === 0 || q < days.length; q += AT_ONCE) loads.push({ g, part, days: days.slice(q, q + AT_ONCE), first: q === 0, end: q + AT_ONCE >= days.length }) }
    const load = (k: number) => { const { g, days } = loads[k], what = days.map(d => layout(inPart(D[d], g), D[d].n[g], D[d].x[g])), parts = Promise.all(days.map((d, j) => read(k % 2 * AT_ONCE + j, what[j].size, D[d].at + sizeOf(D[d], g)))); parts.catch(() => undefined) /* told where it is waited for */; return { what, parts } };
    // the next ones are on their way while these are counted: on the service's disk both take about as long (ERRORS M2077)
    try { for (let k = 0, now = loads.length ? load(0) : null; now; k++) { const { g, part, days, first, end } = loads[k], { what } = now, parts = await now.parts; now = k + 1 < loads.length ? load(k + 1) : null; if (first) part.forEach((_, j) => { (rows[j] ??= new Held()).n = 0 });
      for (const [q, d] of days.entries()) { const L = what[q], m = inPart(D[d], g), n = D[d].n[g], X = D[d].x[g], B = parts[q], start = new Uint32Array(B, L.start, m + 1), has = new Uint8Array(B, L.has, m), [v0, v1, v2, v3] = [0, 1, 2, 3].map(c => new Uint32Array(B, L.v + 4 * c * n, n)), b = new Uint16Array(B, L.b, n), i = new Uint8Array(B, L.i, n);
        const odd = new Map<number, number>(); if (X) { const where = new Uint32Array(B, L.where, X), amount = new Float64Array(B, 0, X); where.forEach((y, j) => odd.set(y, amount[j])) }
        for (const [j, x] of part.entries()) { const o = x.s - g * TOGETHER; if (d < x.a || d > x.z || o >= m || !has[o]) continue; const from = start[o], to = start[o + 1], h = rows[j].fit(Math.max(1, to - from)), { D: hd, B: hb, I: hi, V: [bv, sv, bl, sl] } = h, was = h.n; let q1 = was;
          for (let r = from; r < to; r++) { const c = b[r], s = i[r]; if (!(whose[c] & 1 << s)) continue; hd[q1] = d; hb[q1] = c; hi[q1] = s; const y0 = v0[r], y1 = v1[r], y2 = v2[r], y3 = v3[r]; bv[q1] = y0 === ODD ? odd.get(AMOUNTS * r)! : y0 * 100; sv[q1] = y1 === ODD ? odd.get(AMOUNTS * r + 1)! : y1 * 100; bl[q1] = y2 === ODD ? odd.get(AMOUNTS * r + 2)! : y2 / 100; sl[q1] = y3 === ODD ? odd.get(AMOUNTS * r + 3)! : y3 / 100; q1++ }
          if (q1 === was) { hd[q1] = d; hb[q1] = none; hi[q1] = 0; bv[q1] = sv[q1] = bl[q1] = sl[q1] = 0; q1++ } h.n = q1 } }
      if (got > GIVE_BACK) { got = 0; this.release() } if (!end) { await rest(); continue }
      for (const [j, x] of part.entries()) { const h = rows[j]; await rest(); use(x.t, { rows: h.n, dates, brokers, investor_types: INVESTORS, boards: BOARDS1, D: h.D, B: h.B, I: h.I, M: nothing(h.room), BV: h.V[0], SV: h.V[1], BL: h.V[2], SL: h.V[3], BF: NO_TRADES, SF: NO_TRADES }) }
    }
    // after a failure a piece may still be on its way into one of them: then they are left to the collector
    rows.forEach(h => h.drop()); into.forEach(letGo) } finally { this.release() }
  }
}
/** so much read and the system's copy of it is given back, in the middle of a long reading */ const GIVE_BACK = 24e6;
const NO_TRADES = new Float64Array(0), INVESTORS = ['Domestic', 'Foreign'] as const, BOARDS1 = ['Regular'] as const; let zeros = new Uint8Array(0); const nothing = (n: number): Uint8Array => zeros.length >= n ? zeros : zeros = new Uint8Array(n);
