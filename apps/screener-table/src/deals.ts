/* What each broker's foreign and domestic clients bought and sold of every stock on every day, in rupiah and in lots, of the regular market (EXEC UD1175; the user 2027-01-02: "apakah saat ini kita bisa screen saham yg loaders tipe x y z top 6 yg beli dr a-b, yg saat ini harga
   sahamnya dibawah loaders line?"). A price somebody paid is rupiah over lots, and the running sums (flows.ts) keep the rupiah of the net alone; so the days stand here as they were published, and a price is worked out of them when it is asked for (paid.ts).

     deals/deals-<n>.bin   the days, each a block of its own: where each stock's rows begin, then its rows, a column after the other, in the order of `stocks`
     deals/deals.json      written last, by a rename: the stocks and the brokers by their places, and of each day where its block stands and the file it was made from

   An update writes only the days that differ by their own fingerprint, into room that no day of the index in use stands in, so a reader goes on with what it has. A stock or a broker that is new takes the next place, so an older day's block stays as it is. It is read a few
   stocks at a time over the days that are asked for; no day is held, and what the system keeps of the file is given back as the reading goes on (one file, or that would take a program for each day). */
import { spawn } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import type { BrokerDay } from '../../screener-worker/src/broker.ts';
import { periodsIn, type DayRef, type Range } from './flows.ts';

const FORM = 1;
interface Kept { form: number; file: string; stocks: string[]; brokers: string[]; days: (DayRef & { /** where its block begins; the stocks and the rows in it */ at: number; s: number; n: number; /** numbers in it too large for their column, or no whole number of it */ x: number })[] }
const readKept = (dir: string): Kept | null => { try { const x = JSON.parse(fs.readFileSync(path.join(dir, 'deals.json'), 'utf8')) as Kept; return x.form === FORM && fs.existsSync(path.join(dir, x.file)) ? x : null } catch { return null } };
/* A row: the rupiah bought and sold in hundreds and the shares bought and sold, whole numbers of 4 bytes, its broker and its side. Rupiah and shares come out of them as they were published, to the last digit; what does not fit (more than 429 billion of one broker in one stock on a day) stands in a list of its
   own. In doubles the days since January 2025 were 400 MB, and a price over all of them was 2 seconds of reading alone (measured 2027-01-02). */
const AMOUNTS = 4, WIDE = 4 * AMOUNTS + 2 + 1, ODD = 2 ** 32 - 1 /* stands where a number did not fit */, by = (c: number): number => c < 2 ? 1 / 100 : 100 /* rupiah in hundreds, lots as shares */;
const bytes = (x: ArrayBufferView) => new Uint8Array(x.buffer as ArrayBuffer, x.byteOffset, x.byteLength);
/** the head of a day: where a stock's rows begin (one more than there are stocks), 1 for a stock that was traded that day in any market, then what does not fit: where it belongs (row and column) and the number */
const headOf = (d: { s: number; x: number }): number => 4 * (d.s + 1) + d.s + 12 * d.x, sizeOf = (d: { s: number; n: number; x: number }): number => headOf(d) + d.n * WIDE, /** blocks begin on these, so the newest day, made again through the day a little larger each time, finds room where it stood */ STEP = 1 << 18, roomOf = (n: number): number => Math.ceil(n / STEP) * STEP;

/** Brings the kept days to those that are published. Null when nothing differs */
export async function updateDeals(dir: string, want: readonly DayRef[], read: (days: readonly DayRef[]) => AsyncIterable<BrokerDay>): Promise<{ days: number; from: string; to: string; written: number; mb: number } | null> {
  if (!want.length) return null; fs.mkdirSync(dir, { recursive: true }); const held = readKept(dir), had = new Map((held?.days ?? []).map(d => [`${d.date} ${d.sha256}`, d])), todo = want.filter(d => !had.has(`${d.date} ${d.sha256}`)); if (!todo.length && held!.days.length === want.length) return null;
  const file = held?.file ?? `deals-${Number(fs.readdirSync(dir).flatMap(f => /^deals-(\d+)\.bin$/.exec(f)?.[1] ?? []).at(-1) ?? 0) + 1}.bin`, stocks = new Map((held?.stocks ?? []).map((t, k) => [t, k])), brokers = new Map((held?.brokers ?? []).map((t, k) => [t, k])), place = (m: Map<string, number>, name: string) => { let k = m.get(name); if (k === undefined) m.set(name, k = m.size); return k };
  const taken = (held?.days ?? []).map(d => [d.at, d.at + roomOf(sizeOf(d))]).sort((a, b) => a[0] - b[0]), free = (size: number): number => { let at = 0; for (const [a, z] of taken) { if (a - at >= size) break; at = Math.max(at, z) } taken.push([at, at + roomOf(size)]); taken.sort((a, b) => a[0] - b[0]); return at };
  const fd = fs.openSync(path.join(dir, file), held ? 'r+' : 'w+'); let n = 0;
  try { for await (const d of read(todo)) { const ref = todo[n++]; if (d.date !== ref?.date || d.sha256 !== ref.sha256) throw new Error(`broker day ${ref?.date} was asked for, ${d.date} came`);
    for (const t of d.tickers) place(stocks, t); const own = new Map(d.tickers.map((t, k) => [stocks.get(t)!, k])), code = d.brokers.map(b => place(brokers, b)), S = stocks.size, rows: number[] = [], start = new Uint32Array(S + 1), has = new Uint8Array(S);
    for (let s = 0; s < S; s++) { start[s] = rows.length; const k = own.get(s); if (k === undefined) continue; has[s] = 1; for (let r = d.starts[k]; r < d.starts[k + 1]; r++) if (d.m[r] === 0) rows.push(r) } start[S] = rows.length;
    const odd: [number, number][] = [], cols = [d.bv, d.sv, d.bl, d.sl].map((col, c) => Uint32Array.from(rows, (r, k) => { const v = col[r], y = Math.round(v * by(c)); if (y < 0 || y >= ODD || (c < 2 ? y * 100 : y / 100) !== v) { odd.push([AMOUNTS * k + c, v]); return ODD } return y }));
    const b = Buffer.concat([bytes(start), has, bytes(Uint32Array.from(odd, x => x[0])), bytes(Float64Array.from(odd, x => x[1])), ...cols.map(bytes), bytes(Uint16Array.from(rows, r => code[d.b[r]])), Uint8Array.from(rows, r => d.i[r])]), at = free(b.length);
    for (let w = 0; w < b.length;) w += fs.writeSync(fd, b, w, b.length - w, at + w); had.set(`${d.date} ${d.sha256}`, { ...ref, at, s: S, n: rows.length, x: odd.length }) }
  if (n !== todo.length) throw new Error(`${todo.length} broker days were asked for, ${n} came`); fs.fsyncSync(fd) } finally { fs.closeSync(fd) }
  const days = want.map(d => had.get(`${d.date} ${d.sha256}`)!), tmp = path.join(dir, `deals.json.${process.pid}.tmp`); fs.writeFileSync(tmp, JSON.stringify({ form: FORM, file, stocks: [...stocks.keys()], brokers: [...brokers.keys()], days } satisfies Kept)); fs.renameSync(tmp, path.join(dir, 'deals.json'));
  for (const f of fs.readdirSync(dir)) if (f !== file && f !== 'deals.json') fs.rmSync(path.join(dir, f), { force: true });
  return { days: days.length, from: days[0].date, to: days.at(-1)!.date, written: n, mb: Math.round(fs.statSync(path.join(dir, file)).size / 1e6) };
}

/** the rows of one stock on some days, as the formulas read a broker table (flowmetrics.ts BrokerRowsLike); the arrays are filled again for the next stock */
export interface Rows { rows: number; dates: readonly string[]; brokers: readonly string[]; investor_types: readonly string[]; boards: readonly string[]; D: Uint16Array; B: Uint16Array; I: Uint8Array; M: Uint8Array; BV: Float64Array; SV: Float64Array; BL: Float64Array; SL: Float64Array; BF: Float64Array; SF: Float64Array }
const TOGETHER = 96, NONE = '~';
class Held {
  n = 0; room = 2048; D!: Uint16Array; B!: Uint16Array; I!: Uint8Array; V!: Float64Array[]; constructor() { this.make() }
  private make(): void { const o = [this.D, this.B, this.I, ...(this.V ?? [])] as (ArrayLike<number> | undefined)[], put = <T extends { set(x: ArrayLike<number>): void }>(x: T, k: number): T => { if (o[k]) x.set(o[k]!); return x }; this.D = put(new Uint16Array(this.room), 0); this.B = put(new Uint16Array(this.room), 1); this.I = put(new Uint8Array(this.room), 2); this.V = [3, 4, 5, 6].map(k => put(new Float64Array(this.room), k)) }
  add(d: number, b: number, i: number, bv: number, sv: number, bl: number, sl: number): void { if (this.n === this.room) { this.room *= 2; this.make() } const k = this.n++; this.D[k] = d; this.B[k] = b; this.I[k] = i; this.V[0][k] = bv; this.V[1][k] = sv; this.V[2][k] = bl; this.V[3][k] = sl }
}
/** The kept days as they are read */
export class Deals {
  private k: Kept; private fd: number; private file: string; readonly place: Map<string, number>;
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
    const D = this.k.days, dates = this.dates, brokers = [...this.k.brokers, NONE], none = brokers.length - 1, held = Array.from({ length: Math.min(TOGETHER, want.length) }, () => new Held()), xs = want.flatMap(w => { const s = this.place.get(w.t), a = D.findIndex(d => d.date >= w.from), z = D.findLastIndex(d => d.date <= w.to); return s === undefined || a < 0 || z < a ? [] : [{ t: w.t, s, a, z }] }).sort((x, y) => x.s - y.s);
    let got = 0; const read = (into: ArrayBufferView, at: number) => { const b = bytes(into); let n = 0; while (n < b.length) { const k = fs.readSync(this.fd, b, n, b.length - n, at + n); if (!k) throw new Error('the broker days end early'); n += k } got += n };
    let room = 4096, v = [0, 1, 2, 3].map(() => new Uint32Array(room)), b = new Uint16Array(room), i = new Uint8Array(room); const none1 = new Float64Array(0), x4 = new Float64Array(AMOUNTS);
    try { for (let c = 0; c < xs.length; c += TOGETHER) {
      const part = xs.slice(c, c + TOGETHER), lo = Math.min(...part.map(x => x.a)), hi = Math.max(...part.map(x => x.z)); part.forEach((_, j) => { held[j].n = 0 });
      for (let d = lo; d <= hi; d++) {
        const now = part.flatMap((x, j) => x.a <= d && d <= x.z && x.s < D[d].s ? [[x, j] as const] : []); if (!now.length) continue; const { at: at0, s: S, n: N, x: X } = D[d], s0 = now[0][0].s, s1 = now.at(-1)![0].s, start = new Uint32Array(s1 - s0 + 2), has = new Uint8Array(s1 - s0 + 1); read(start, at0 + 4 * s0); read(has, at0 + 4 * (S + 1) + s0);
        const r0 = start[0], n = start[start.length - 1] - r0; if (n > room) { room = Math.ceil(n * 1.3); v = v.map(() => new Uint32Array(room)); b = new Uint16Array(room); i = new Uint8Array(room) }
        const odd = new Map<number, number>(); if (X) { const where = new Uint32Array(X), what = new Float64Array(X); read(where, at0 + 4 * (S + 1) + S); read(what, at0 + 4 * (S + 1) + S + 4 * X); where.forEach((y, k) => odd.set(y, what[k])) }
        let at = at0 + headOf(D[d]); for (const x of [...v, b, i]) { read(x.subarray(0, n), at + r0 * x.BYTES_PER_ELEMENT); at += N * x.BYTES_PER_ELEMENT }
        for (const [x, j] of now) { const o = x.s - s0; if (!has[o]) continue; const h = held[j], was = h.n; for (let r = start[o] - r0; r < start[o + 1] - r0; r++) { if (!(whose[b[r]] & 1 << i[r])) continue; for (let c = 0; c < AMOUNTS; c++) { const y = v[c][r]; x4[c] = y === ODD ? odd.get(AMOUNTS * (r0 + r) + c)! : c < 2 ? y * 100 : y / 100 } h.add(d, b[r], i[r], x4[0], x4[1], x4[2], x4[3]) } if (h.n === was) h.add(d, none, 0, 0, 0, 0, 0) }
      }
      if (got > GIVE_BACK) { got = 0; this.release() }
      for (const [j, x] of part.entries()) { const h = held[j]; await rest(); use(x.t, { rows: h.n, dates, brokers, investor_types: INVESTORS, boards: BOARDS1, D: h.D, B: h.B, I: h.I, M: nothing(h.room), BV: h.V[0], SV: h.V[1], BL: h.V[2], SL: h.V[3], BF: none1, SF: none1 }) }
    } } finally { this.release() }
  }
}
/** so much read and the system's copy of it is given back, in the middle of a long reading */ const GIVE_BACK = 24e6;
const INVESTORS = ['Domestic', 'Foreign'] as const, BOARDS1 = ['Regular'] as const; let zeros = new Uint8Array(0); const nothing = (n: number): Uint8Array => zeros.length >= n ? zeros : zeros = new Uint8Array(n);
