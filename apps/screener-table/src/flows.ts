/* What brokers bought minus what they sold between any two days (UD987, the user 2026-12-28: "bangun cara disk"; "datanya kalau historical harusnya tidak berubah.. dan ini yang kita backfil ... yang bergerak adalah data kedepan").

   Kept: for every broker-side (its code and whose client it is), for every group (foreign, domestic, each class of brokers with its foreign and its domestic clients apart, all trading) and for every stock, the rupiah added up since the first published broker day; one
   block a day. What happened between two days is then one block less another: nothing is added up when it is asked, and nothing is held in memory.

     flows/sums-<n>.bin   blocks of equal size, [row][stock] in Float64 (whole rupiah, exact to 9e15); a block's place (`slot`) says nothing of its day
     flows/sums.json      written last, by a rename: which file, its rows and stocks, and for each day its slot and the sha256 of the day file it was made from

   An update writes only what differs, by the days' own fingerprints:
     nothing changed (a round of prices alone, also one an hour)   nothing is read and nothing written
     a new day                                                     one block
     the newest day again (broker data during the day, one day)    one block, in a free slot, so the file does not grow with it
     an older day corrected                                        that day's block and those after it
     another class for a broker, a new form, no room left          everything, into a new file
   A slot the file in use names is never written, so a reader goes on with what it has until the new sums.json stands. An update that fails or is stopped leaves the old one whole.
   It is a file of its own beside the Screener's table, as the DuckDB file is: when it cannot be made the Screener answers as before, and a question between two days is told to wait. */
import { spawn } from 'node:child_process';
import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import type { BrokerDay } from '../../screener-worker/src/broker.ts';
import { ALL, BOARDS_KEPT, MARKETS, SIDES, buyOf, rowOf, sideOf, type Board, type Market } from './sums.ts';

/** 3: each market apart, and what foreigners and the others bought in it (UD1052 step 3); 2: a class of brokers by whose clients (UD988). A file of another form is made again, whole */
const FORM = 3;
export interface DayRef { date: string; sha256: string }
interface Kept { form: number; file: string; room: { rows: number; stocks: number }; classes: string; rows: string[]; stocks: string[]; days: (DayRef & { slot: number })[] }
export interface Updated { days: number; from: string | null; to: string | null; /** the first day that was written, and how many */ since: string | null; written: number; whole: boolean; mb: number }

const readKept = (dir: string): Kept | null => { try { const x = JSON.parse(fs.readFileSync(path.join(dir, 'sums.json'), 'utf8')) as Kept; return x.form === FORM && fs.existsSync(path.join(dir, x.file)) ? x : null } catch { return null } };
const roomFor = (n: number): number => Math.ceil(n * 1.15 / 32) * 32, print = (classes: Record<string, string>): string => crypto.createHash('sha256').update(JSON.stringify(Object.entries(classes).sort())).digest('hex').slice(0, 16);
/** the memory of an array handed on in another size; to nothing gives it back now, not whenever the next cleaning comes: some 30 MB a figure stood there else (2026-12-30) */
const moved = (x: ArrayBufferView, bytes: number): ArrayBuffer => (x.buffer as ArrayBuffer & { transfer(n: number): ArrayBuffer }).transfer(bytes);
const asBytes = (x: Float64Array) => new Uint8Array(x.buffer, x.byteOffset, x.byteLength);
function readAll(fd: number, into: Float64Array, at: number): void { const b = asBytes(into); let n = 0; while (n < b.length) { const k = fs.readSync(fd, b, n, b.length - n, at + n); if (!k) throw new Error('the broker sums end early'); n += k } }

/** the sums as an update carries them from one day to the next; rows and stocks are found by name, and a new one takes the next place */
class Sums {
  readonly row = new Map<string, number>(); readonly stock = new Map<string, number>(); private x: Float64Array; private classes: Record<string, string>; readonly room: Kept['room'];
  constructor(room: Kept['room'], classes: Record<string, string>, rows: readonly string[] = [], stocks: readonly string[] = [], x?: Float64Array) { this.room = room; this.classes = classes; rows.forEach((r, k) => this.row.set(r, k)); stocks.forEach((t, k) => this.stock.set(t, k)); this.x = x ?? new Float64Array(room.rows * room.stocks) }
  get block(): Float64Array { return this.x }
  private place(of: Map<string, number>, name: string, most: number): number { let k = of.get(name); if (k === undefined) { if (of.size >= most) throw new NoRoom(); of.set(name, k = of.size) } return k }
  add(d: BrokerDay): void {
    const { rows, stocks } = this.room, market = [...Object.entries(MARKETS).map(([m, boards]) => ({ m: m as Market | Board, holds: [0, 1, 2].map(b => (boards as readonly number[]).includes(b)) })), ...[1, 2].map(b => ({ m: BOARDS_KEPT[b] as Market | Board, holds: [0, 1, 2].map(x => x === b) }))];
    for (let t = 0; t < d.tickers.length; t++) { const s = this.place(this.stock, d.tickers[t], stocks), put = (name: string, v: number) => { if (v) this.x[this.place(this.row, name, rows) * stocks + s] += v };
      for (let r = d.starts[t]; r < d.starts[t + 1]; r++) { const code = d.brokers[d.b[r]], side = SIDES[d.i[r]], net = d.bv[r] - d.sv[r], cls = this.classes[code]; if (d.m[r] === 0) put(sideOf(code, side), net); put(buyOf(BOARDS_KEPT[d.m[r]], side), d.bv[r]);
        for (const { m, holds } of market) if (holds[d.m[r]]) { put(rowOf(m, side), net); put(rowOf(m, ALL), d.bv[r]); if (cls) put(rowOf(m, sideOf(cls, side)), net) } } }
  }
}
class NoRoom extends Error { constructor() { super('the broker sums have no room for one more broker or stock') } }

/** Brings the kept sums to the days that are published. `read` gives the day files asked for, in their order; `classes` a broker's class by its code. Null when nothing differs. */
export async function updateFlows(dir: string, want: readonly DayRef[], classes: Record<string, string>, read: (days: readonly DayRef[]) => AsyncIterable<BrokerDay>): Promise<Updated | null> {
  if (!want.length) return null; fs.mkdirSync(dir, { recursive: true }); const held = readKept(dir), same = held && held.classes === print(classes) ? held : null;
  let k = 0; if (same) while (k < want.length && k < same.days.length && want[k].date === same.days[k].date && want[k].sha256 === same.days[k].sha256) k++;
  if (same && k === want.length && k === same.days.length) return null;
  // no room for one more broker or stock: everything again, with twice the room
  try { return await write(dir, want, classes, read, same, same ? k : 0, 1) } catch (e) { if (!(e instanceof NoRoom)) throw e }
  for (let more = 2; ; more *= 2) try { return await write(dir, want, classes, read, null, 0, more) } catch (e) { if (!(e instanceof NoRoom) || more > 64) throw e }
}
async function write(dir: string, want: readonly DayRef[], classes: Record<string, string>, read: (days: readonly DayRef[]) => AsyncIterable<BrokerDay>, held: Kept | null, from: number, more: number): Promise<Updated> {
  const old = readKept(dir), days: Kept['days'] = held ? held.days.slice(0, from) : [];
  // into the same file, in slots the one in use does not name; else a new file, large enough for what is there now
  const file = held?.file ?? `sums-${Number(/\d+/.exec(old?.file ?? '')?.[0] ?? 0) + 1}.bin`, used = new Set(held?.days.map(d => d.slot)); let next = 0; const slot = () => { while (used.has(next)) next++; used.add(next); return next };
  let room = held?.room, sums: Sums | null = null, fd = -1, size = 0; const todo = want.slice(from);
  const begin = () => { size = room!.rows * room!.stocks * 8; fd = fs.openSync(path.join(dir, file), held ? 'r+' : 'w+'); if (held && days.length) { const x = new Float64Array(room!.rows * room!.stocks); readAll(fd, x, days.at(-1)!.slot * size); sums = new Sums(room!, classes, held.rows, held.stocks, x) } else sums = new Sums(room!, classes, held?.rows, held?.stocks) };
  try {
    if (room) begin(); let n = 0;
    for await (const d of read(todo)) { const ref = todo[n++]; if (d.date !== ref?.date || d.sha256 !== ref.sha256) throw new Error(`broker day ${ref?.date} was asked for, ${d.date} came`);
      if (!sums) { room = sized(d, classes, old, more); begin() }
      sums!.add(d); const s = slot(), b = asBytes(sums!.block); let w = 0; while (w < b.length) w += fs.writeSync(fd, b, w, b.length - w, s * size + w); days.push({ ...ref, slot: s }) }
    if (n !== todo.length) throw new Error(`${todo.length} broker days were asked for, ${n} came`);
    if (!sums) throw new Error('no broker day'); fs.fsyncSync(fd);
  } catch (e) { if (fd >= 0) fs.closeSync(fd); fd = -1; if (!held) fs.rmSync(path.join(dir, file), { force: true }); throw e } finally { if (fd >= 0) fs.closeSync(fd) }
  const s = sums as Sums, kept: Kept = { form: FORM, file, room: room!, classes: print(classes), rows: [...s.row.keys()], stocks: [...s.stock.keys()], days }, tmp = path.join(dir, `sums.json.${process.pid}.tmp`);
  fs.writeFileSync(tmp, JSON.stringify(kept)); fs.renameSync(tmp, path.join(dir, 'sums.json'));
  // a file no index names any more; a reader that has it open reads on until it opens the new one
  for (const f of fs.readdirSync(dir)) if (f !== file && f !== 'sums.json') fs.rmSync(path.join(dir, f), { force: true });
  return { days: days.length, from: days[0]?.date ?? null, to: days.at(-1)?.date ?? null, since: todo[0]?.date ?? null, written: todo.length, whole: !held, mb: Math.round(fs.statSync(path.join(dir, file)).size / 1e6) };
}
/** room for the brokers and stocks of a day, or of the file before where that had more, with some to spare */
const sized = (d: BrokerDay, classes: Record<string, string>, old: Kept | null, more: number): Kept['room'] => ({ rows: more * roomFor(Math.max(2 * Math.max(d.brokers.length, Object.keys(classes).length) + 4 * (3 + 2 * new Set(Object.values(classes)).size) + 6, old?.rows.length ?? 0) + 1), stocks: more * roomFor(Math.max(d.tickers.length, old?.stocks.length ?? 0) + 1) });

/** by the place of a stock in the sums: 1 for each broker day it was traded on */
export type OwnDays = Map<number, Uint8Array>;
export interface Range { /** the first and last broker day in it */ from: string; to: string; sessions: number }
/** the days `days` (the earliest first) of a stretch by their week (from Monday) or month, the newest first */
export function periodsIn(days: readonly string[], r: Pick<Range, 'from' | 'to'>, every: 'week' | 'month'): Range[] {
  const m = new Map<string, string[]>(); for (const d of days) { if (d < r.from || d > r.to) continue; const k = periodOf(d, every), xs = m.get(k); if (xs) xs.push(d); else m.set(k, [d]) } return [...m.values()].reverse().map(xs => ({ from: xs[0], to: xs.at(-1)!, sessions: xs.length }));
}
/** the week, by its Monday, or the month a day is in */
export const periodOf = (d: string, every: 'week' | 'month'): string => { if (every === 'month') return d.slice(0, 7); const x = new Date(`${d}T00:00:00Z`); x.setUTCDate(x.getUTCDate() - (x.getUTCDay() + 6) % 7); return x.toISOString().slice(0, 10) };
/** The kept sums as they are read: two rows a figure, straight from the disk. */
export class Flows {
  private k: Kept; private fd: number; private size: number; private file: string; private row: Map<string, number>; readonly stocks: readonly string[];
  constructor(dir: string) { const k = readKept(dir); if (!k?.days.length) throw new Error('there are no broker sums'); this.k = k; this.file = path.join(dir, k.file); this.fd = fs.openSync(this.file, 'r'); this.size = k.room.rows * k.room.stocks * 8; this.row = new Map(k.rows.map((r, n) => [r, n])); this.stocks = k.stocks }
  close(): void { fs.closeSync(this.fd) }
  /** what the system still holds in memory of the file given back, after much of it was read: Railway counts it as the service's memory (table.ts dropCache, here without waiting for it) */
  release(): void { spawn('dd', [`if=${this.file}`, 'iflag=nocache', 'count=0'], { stdio: 'ignore' }).on('error', () => undefined).unref() }
  /** the same sums as they stood on a day: nothing after it is there; null before the first */
  until(day: string): Flows | null { const days = this.k.days.filter(d => d.date <= day); if (!days.length) return null; const x = Object.create(Flows.prototype) as Flows; return Object.assign(x, this, { k: { ...this.k, days } }) }
  get first(): string { return this.k.days[0].date }
  get last(): string { return this.k.days.at(-1)!.date }
  get dates(): string[] { return this.k.days.map(d => d.date) }
  get id(): string { return `${this.k.file} ${this.k.days.length} ${this.k.days.at(-1)!.sha256}` }
  /** the broker days between two days, both in it; null where there is none */
  range(from: string, to: string): Range | null { const D = this.k.days, a = D.findIndex(d => d.date >= from), z = D.findLastIndex(d => d.date <= to); return a < 0 || z < a ? null : { from: D[a].date, to: D[z].date, sessions: z - a + 1 } }
  /** the places of a stretch's days among the broker days */
  places(r: Pick<Range, 'from' | 'to'>): number[] { return this.k.days.flatMap((d, k) => d.date >= r.from && d.date <= r.to ? [k] : []) }
  /** the day so many broker days before the last of a range began */
  back(to: string, n: number): string { const D = this.k.days, z = D.findLastIndex(d => d.date <= to); return D[Math.max(0, z - n + 1)].date }
  /** the broker day `d` before the newest, and the `n` days that end on it; null where there are not as many */
  day(d: number): string | null { return this.k.days.at(-1 - d)?.date ?? null }
  ending(d: number, n: number): Range | null { const from = this.day(d + n - 1), to = this.day(d); return from && to ? { from, to, sessions: n } : null }
  /** the broker days of a stretch by their week or month, the newest first */
  periods(r: Pick<Range, 'from' | 'to'>, every: 'week' | 'month'): Range[] { return periodsIn(this.k.days.map(d => d.date), r, every) }
  /** the broker days on which a stock was traded, by what `traded` says of each: of those stocks alone that missed one since their first */
  own(traded: (ticker: string, days: readonly string[]) => Uint8Array | null): OwnDays { const D = this.k.days.map(d => d.date), out: OwnDays = new Map(); this.stocks.forEach((t, s) => { const x = traded(t, D); if (x && x.includes(0)) out.set(s, x) }); return out }
  /** the rupiah of some rows added together over each stock's last `n` days before its newest `d`: its own days where it was not traded on every one, as the figures the table keeps are, and any chart. NaN where it has not as many */
  over(rows: readonly string[], d: number, n: number, own: OwnDays): Float64Array | null {
    const r = this.ending(d, n); if (!r) return null; const out = this.sum(rows, r), D = this.k.days.length, end = D - d, kept = new Map<number, Float64Array>(), ks = rows.flatMap(x => this.row.get(x) ?? []);
    const upTo = (k: number): Float64Array | null => { if (k < 0) return null; let x = kept.get(k); if (!x) { x = new Float64Array(this.k.room.stocks); for (const row of ks) { const y = this.at(k, row); for (let s = 0; s < x.length; s++) x[s] += y[s] } kept.set(k, x) } return x };
    for (const [s, on] of own) { let skip = d, left = n, v = 0, whole = true; const mine: number[] = []; for (let k = D - 1; k >= 0 && left; k--) { if (!on[k]) continue; if (skip) { skip--; continue } mine.push(k); left-- } if (left) { out[s] = NaN; continue } mine.forEach((k, j) => { whole &&= k === end - 1 - j }); if (whole) continue; for (const k of mine) v += upTo(k)![s] - (upTo(k - 1)?.[s] ?? 0); out[s] = v } return out;
  }
  /** the same over the `n` broker days that end on each day: [day][stock], NaN where there are not as many before it; of a stock that missed days over its own */
  every(rows: readonly string[], n: number, own?: OwnDays): { days: string[]; at: Map<string, number>; v: Float64Array } {
    const D = this.k.days, S = this.k.stocks.length, cum = new Float64Array(D.length * S), v = new Float64Array(D.length * S).fill(NaN); for (const name of rows) { const k = this.row.get(name); if (k !== undefined) for (let d = 0; d < D.length; d++) { const x = this.at(d, k); for (let s = 0; s < S; s++) cum[d * S + s] += x[s] } }
    for (let d = n - 1; d < D.length; d++) for (let s = 0; s < S; s++) v[d * S + s] = cum[d * S + s] - (d >= n ? cum[(d - n) * S + s] : 0);
    for (const [s, on] of own ?? []) { const run: number[] = [0]; for (let d = 0; d < D.length; d++) { v[d * S + s] = NaN; if (!on[d]) continue; run.push(run.at(-1)! + cum[d * S + s] - (d ? cum[(d - 1) * S + s] : 0)); if (run.length > n) v[d * S + s] = run.at(-1)! - run[run.length - 1 - n] } } const days = D.map(d => d.date); return { days, at: new Map(days.map((d, k) => [d, k])), v };
  }
  /** how many broker days there are, whether there is such a row, and the brokers by name with rows of their own */
  get sessions(): number { return this.k.days.length }
  has(row: string): boolean { return this.row.has(row) }
  codes(): string[] { return [...new Set([...this.row.keys()].flatMap(r => /^\w{2} [DF]$/.test(r) ? [r.slice(0, 2)] : []))] }
  /** What these rows hold on each of the newest `days` days by itself (0 the oldest of them), for every stock, wherever it is not nothing: by stock, then by day. A day is read once and in one piece where the rows lie together: read stock by stock and row by row a figure of every broker took 134,577 reads, 18 seconds on a cold disk
      with nobody else answered (2026-12-30). Most of what brokers did on a day in a stock is nothing, so little is held; of a stock nothing before `since` of it, a place among these days. `rest` gives others their turn between two days */
  async trades(rows: readonly string[], days: number, since: Uint16Array, rest: () => Promise<void>): Promise<{ /** where a stock's begin in `at`, one more than there are stocks */ start: Uint32Array; at: Uint32Array; day: Uint16Array; row: Uint16Array; v: Float64Array; /** gives their memory back at once, when they are done with */ done(): void }> {
    const S = this.k.room.stocks, D = this.k.days.length, R = rows.length, ks = rows.map(r => this.row.get(r)!), lo = Math.min(...ks), span = Math.max(...ks) + 1 - lo, whole = span <= 2 * R, line = whole ? new Float64Array(span * S) : null; let was = new Float64Array(R * S), now = new Float64Array(R * S), n = 0, room = 1 << 17, stock = new Uint16Array(room), day = new Uint16Array(room), row = new Uint16Array(room), v = new Float64Array(room);
    const read = (d: number, into: Float64Array) => { if (d < 0) return void into.fill(0); const at = this.k.days[d].slot * this.size; if (line) { readAll(this.fd, line, at + lo * S * 8); ks.forEach((k, r) => into.set(line.subarray((k - lo) * S, (k - lo + 1) * S), r * S)) } else ks.forEach((k, r) => readAll(this.fd, into.subarray(r * S, (r + 1) * S), at + k * S * 8)) };
    const more = <T extends Uint16Array | Float64Array>(x: T): T => new (x.constructor as new (b: ArrayBuffer) => T)(moved(x, room * x.BYTES_PER_ELEMENT)), N = this.k.stocks.length, start = new Uint32Array(N + 1);
    read(D - days - 1, was); for (let d = 0; d < days; d++) { await rest(); read(D - days + d, now); for (let r = 0; r < R; r++) for (let s = 0, o = r * S; s < N; s++, o++) { const x = now[o] - was[o]; if (!x || d < since[s]) continue; if (n === room) { room = Math.ceil(room * 1.4); stock = more(stock); day = more(day); row = more(row); v = more(v) } stock[n] = s; day[n] = d; row[n] = r; v[n++] = x; start[s + 1]++ } [was, now] = [now, was] }
    for (let s = 0; s < N; s++) start[s + 1] += start[s]; const next = start.slice(), at = new Uint32Array(n); for (let j = 0; j < n; j++) at[next[stock[j]]++] = j; for (const x of [was, now, stock, ...(line ? [line] : [])]) moved(x, 0); return { start, at, day, row, v, done: () => { for (const x of [at, day, row, v]) moved(x, 0) } };
  }
  private at(day: number, row: number): Float64Array { const x = new Float64Array(this.k.room.stocks); readAll(this.fd, x, this.k.days[day].slot * this.size + row * x.byteLength); return x }
  private one(day: number, row: number, stock: number): number { const x = new Float64Array(1); readAll(this.fd, x, this.k.days[day].slot * this.size + (row * this.k.room.stocks + stock) * 8); return x[0] }
  /** the rupiah of some rows added together in one stock, on each of these days by itself; null of a day that is not a broker day */
  daily(rows: readonly string[], ticker: string, days: readonly string[]): (number | null)[] {
    const s = this.stocks.indexOf(ticker), ks = rows.flatMap(r => this.row.get(r) ?? []), place = new Map(this.k.days.map((d, k) => [d.date, k])), kept = new Map<number, number>(), upTo = (d: number): number => { if (d < 0) return 0; let v = kept.get(d); if (v === undefined) kept.set(d, v = ks.reduce((x, r) => x + this.one(d, r, s), 0)); return v };
    return days.map(d => { const k = place.get(d); return k === undefined || s < 0 ? null : upTo(k) - upTo(k - 1) });
  }
  /** what each broker bought net of one stock between two broker days, for both kinds of clients together or for one, in the regular market. For one stock at a time: facts.ts, inside.ts */
  brokers(ticker: string, r: Pick<Range, 'from' | 'to'>, side: 'D' | 'F' | '' = ''): { c: string; v: number }[] {
    const s = this.stocks.indexOf(ticker), D = this.k.days, a = D.findIndex(d => d.date === r.from), z = D.findIndex(d => d.date === r.to), out = new Map<string, number>(); if (s < 0 || a < 0 || z < a) return [];
    for (const [name, k] of this.row) { const [, c, x] = /^([A-Z0-9]{2}) ([DF])$/.exec(name) ?? []; if (c && (!side || x === side)) out.set(c, (out.get(c) ?? 0) + this.one(z, k, s) - (a ? this.one(a - 1, k, s) : 0)) } return [...out].map(([c, v]) => ({ c, v }));
  }
  /** the rupiah of some rows added together between two broker days, by the place of a stock in `stocks`; NaN never: a broker that did not trade a stock is 0 */
  sum(rows: readonly string[], r: Pick<Range, 'from' | 'to'>): Float64Array {
    const D = this.k.days, a = D.findIndex(d => d.date === r.from), z = D.findIndex(d => d.date === r.to), out = new Float64Array(this.k.stocks.length); if (a < 0 || z < a) throw new Error(`no broker days from ${r.from} to ${r.to}`);
    for (const name of rows) { const k = this.row.get(name); if (k === undefined) continue; const p = this.at(z, k), q = a ? this.at(a - 1, k) : null; for (let s = 0; s < out.length; s++) out[s] += p[s] - (q ? q[s] : 0) } return out;
  }
}
