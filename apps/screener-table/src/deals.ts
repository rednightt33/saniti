/* What each broker's foreign and domestic clients bought and sold of every stock on every day, in rupiah and in lots, of the regular market (EXEC UD1175; the user 2027-01-02: "apakah saat ini kita bisa screen saham yg loaders tipe x y z top 6 yg beli dr a-b, yg saat ini harga
   sahamnya dibawah loaders line?"). A price somebody paid is rupiah over lots, and the running sums (flows.ts) keep the rupiah of the net alone; so the days stand here as they were published, and a price is worked out of them when it is asked for (paid.ts).

     deals/deals-<n>.bin   the days, each a block of its own; a block is the parts of 96 stocks one after the other, in the order of `stocks`, and a part holds where each of its stocks' rows begin, then the rows, a column after the other
     deals/deals.json      written last, by a rename: the stocks and the brokers by their places, and of each day where its block stands, how large its parts are and the file it was made from

   An update writes only the days that differ by their own fingerprint, into room that no day of the index in use stands in, so a reader goes on with what it has. A stock or a broker that is new takes the next place, so an older day's block stays as it is. It is read a part
   at a time over the days that are asked for, each part in one piece and many at once: the service's disk is a volume over a network, where every piece costs a millisecond or more however small it is, and nobody else is served while one is waited for (ERRORS M2077: in eight pieces
   each, one after the other, twenty days took 14 seconds). No day is held, and what the system keeps of the file is given back as the reading goes on (one file, or that would take a program for each day). */
import { spawn } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import { promisify } from 'node:util';
import type { BrokerDay } from '../../screener-worker/src/broker.ts';
import { periodsIn, type DayRef, type Range } from './flows.ts';

const FORM = 2;
interface Kept { form: number; file: string; stocks: string[]; brokers: string[]; days: (DayRef & { /** where its block begins, and the stocks in it */ at: number; s: number; /** of each part the rows, and the numbers too large for their column or no whole number of it */ n: number[]; x: number[] })[] }
const readKept = (dir: string): Kept | null => { try { const x = JSON.parse(fs.readFileSync(path.join(dir, 'deals.json'), 'utf8')) as Kept; return x.form === FORM && fs.existsSync(path.join(dir, x.file)) ? x : null } catch { return null } };
/* A row: the rupiah bought and sold in hundreds and the shares bought and sold, whole numbers of 4 bytes, its broker and its side. Rupiah and shares come out of them as they were published, to the last digit; what does not fit (more than 429 billion of one broker in one stock on a day) stands in a list of its
   own. In doubles the days since January 2025 were 400 MB, and a price over all of them was 2 seconds of reading alone (measured 2027-01-02). */
const AMOUNTS = 4, ODD = 2 ** 32 - 1 /* stands where a number did not fit */, by = (c: number): number => c < 2 ? 1 / 100 : 100 /* rupiah in hundreds, lots as shares */;
const bytes = (x: ArrayBufferView) => new Uint8Array(x.buffer as ArrayBuffer, x.byteOffset, x.byteLength);
/** the stocks of a part, and how many parts a day's stocks are */ const TOGETHER = 96, partsOf = (stocks: number): number => Math.ceil(stocks / TOGETHER);
/** Where the columns of a part begin, those of wide numbers first so each stands on a place it can be read from: the numbers that do not fit; where a stock's rows begin (one more than there are stocks); where the numbers that do not fit belong (row and column); the amounts; the broker; 1 for a stock that was
    traded that day in any market; the side */
function layout(m: number, n: number, x: number): { start: number; where: number; v: number; b: number; has: number; i: number; size: number } { const start = 8 * x, where = start + 4 * (m + 1), v = where + 4 * x, b = v + 4 * AMOUNTS * n, has = b + 2 * n, i = has + m; return { start, where, v, b, has, i, size: Math.ceil((i + n) / 8) * 8 } }
const inPart = (d: { s: number }, g: number): number => Math.min(TOGETHER, d.s - g * TOGETHER), sizeOf = (d: { s: number; n: number[]; x: number[] }, until = d.n.length): number => { let size = 0; for (let g = 0; g < until; g++) size += layout(inPart(d, g), d.n[g], d.x[g]).size; return size }, /** blocks begin on these, so the newest day, made again through the day a little larger each time, finds room where it stood */ STEP = 1 << 18, roomOf = (n: number): number => Math.ceil(n / STEP) * STEP;

/** Brings the kept days to those that are published. Null when nothing differs */
export async function updateDeals(dir: string, want: readonly DayRef[], read: (days: readonly DayRef[]) => AsyncIterable<BrokerDay>): Promise<{ days: number; from: string; to: string; written: number; mb: number } | null> {
  if (!want.length) return null; fs.mkdirSync(dir, { recursive: true }); const held = readKept(dir), had = new Map((held?.days ?? []).map(d => [`${d.date} ${d.sha256}`, d])), todo = want.filter(d => !had.has(`${d.date} ${d.sha256}`)); if (!todo.length && held!.days.length === want.length) return null;
  const file = held?.file ?? `deals-${Number(fs.readdirSync(dir).flatMap(f => /^deals-(\d+)\.bin$/.exec(f)?.[1] ?? []).at(-1) ?? 0) + 1}.bin`, stocks = new Map((held?.stocks ?? []).map((t, k) => [t, k])), brokers = new Map((held?.brokers ?? []).map((t, k) => [t, k])), place = (m: Map<string, number>, name: string) => { let k = m.get(name); if (k === undefined) m.set(name, k = m.size); return k };
  const taken = (held?.days ?? []).map(d => [d.at, d.at + roomOf(sizeOf(d))]).sort((a, b) => a[0] - b[0]), free = (size: number): number => { let at = 0; for (const [a, z] of taken) { if (a - at >= size) break; at = Math.max(at, z) } taken.push([at, at + roomOf(size)]); taken.sort((a, b) => a[0] - b[0]); return at };
  const fd = fs.openSync(path.join(dir, file), held ? 'r+' : 'w+'); let n = 0;
  try { for await (const d of read(todo)) { const ref = todo[n++]; if (d.date !== ref?.date || d.sha256 !== ref.sha256) throw new Error(`broker day ${ref?.date} was asked for, ${d.date} came`);
    for (const t of d.tickers) place(stocks, t); const own = new Map(d.tickers.map((t, k) => [stocks.get(t)!, k])), code = d.brokers.map(b => place(brokers, b)), S = stocks.size, its: Uint8Array[] = [], N: number[] = [], X: number[] = [];
    for (let g = 0; g < partsOf(S); g++) { const m = inPart({ s: S }, g), rows: number[] = [], start = new Uint32Array(m + 1), has = new Uint8Array(m);
      for (let j = 0; j < m; j++) { start[j] = rows.length; const k = own.get(g * TOGETHER + j); if (k === undefined) continue; has[j] = 1; for (let r = d.starts[k]; r < d.starts[k + 1]; r++) if (d.m[r] === 0) rows.push(r) } start[m] = rows.length;
      const odd: [number, number][] = [], cols = [d.bv, d.sv, d.bl, d.sl].map((col, c) => Uint32Array.from(rows, (r, k) => { const v = col[r], y = Math.round(v * by(c)); if (y < 0 || y >= ODD || (c < 2 ? y * 100 : y / 100) !== v) { odd.push([AMOUNTS * k + c, v]); return ODD } return y })), n = rows.length, L = layout(m, n, odd.length), out = new Uint8Array(L.size);
      out.set(bytes(Float64Array.from(odd, x => x[1])), 0); out.set(bytes(start), L.start); out.set(bytes(Uint32Array.from(odd, x => x[0])), L.where); cols.forEach((c, k) => out.set(bytes(c), L.v + 4 * k * n)); out.set(bytes(Uint16Array.from(rows, r => code[d.b[r]])), L.b); out.set(has, L.has); out.set(Uint8Array.from(rows, r => d.i[r]), L.i); its.push(out); N.push(n); X.push(odd.length) }
    const b = Buffer.concat(its), at = free(b.length);
    for (let w = 0; w < b.length;) w += fs.writeSync(fd, b, w, b.length - w, at + w); had.set(`${d.date} ${d.sha256}`, { ...ref, at, s: S, n: N, x: X }) }
  if (n !== todo.length) throw new Error(`${todo.length} broker days were asked for, ${n} came`); fs.fsyncSync(fd) } finally { fs.closeSync(fd) }
  const days = want.map(d => had.get(`${d.date} ${d.sha256}`)!), tmp = path.join(dir, `deals.json.${process.pid}.tmp`); fs.writeFileSync(tmp, JSON.stringify({ form: FORM, file, stocks: [...stocks.keys()], brokers: [...brokers.keys()], days } satisfies Kept)); fs.renameSync(tmp, path.join(dir, 'deals.json'));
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
  until(day: string): Deals | null { const days = this.k.days.filter(d => d.date <= day); return days.length ? Object.assign(Object.create(Deals.prototype) as Deals, this, { k: { ...this.k, days } }) : null }
  get first(): string { return this.k.days[0].date }
  get last(): string { return this.k.days.at(-1)!.date }
  get dates(): string[] { return this.k.days.map(d => d.date) }
  get sessions(): number { return this.k.days.length }
  get brokers(): readonly string[] { return this.k.brokers }
  get id(): string { return `${this.k.days.length} ${this.k.days.at(-1)!.sha256}` }
  range(from: string, to: string): Range | null { const D = this.k.days, a = D.findIndex(d => d.date >= from), z = D.findLastIndex(d => d.date <= to); return a < 0 || z < a ? null : { from: D[a].date, to: D[z].date, sessions: z - a + 1 } }
  periods(r: Pick<Range, 'from' | 'to'>, every: 'week' | 'month'): Range[] { return periodsIn(this.dates, r, every) }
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
