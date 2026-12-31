/* The files of the table, all on the service's own disk (SCREENER_TABLE_DIR):

   stocks/<group>/<TICKER>.<signature>.bin   what one stock contributes (calc.ts), named by what it was computed from: a
       file with today's signature is used again, so a new price leaves the broker figures alone, a corrected stock is
       computed alone, and a job that was stopped goes on where it was. Uint32 count of brokers, their codes (4 bytes
       each; the first is NOBODY, a broker that did not trade the stock), the plain series, then each broker's series.
   tables/<id>/table.bin                     the same figures by series, what the server reads: a series is one block, the
       stocks that have it (Uint16, padded to 4 bytes), then its values day by day (Float32: today of every stock,
       then the day before): a comparison with today's value reads the first day only
   tables/<id>/table.json                    the stocks, the dates and where each block is
   current.json                              the table in use, written last (a rename), so a reader sees a whole table or the one before

   Little-endian throughout, as every machine this runs on. */
import fs from 'node:fs';
import path from 'node:path';
import { spawnSync } from 'node:child_process';
import { NOBODY, brokerKey } from './keys.ts';

/** the layout of a stock's file: raise it when writeStock changes, so the files of before are not read as today's */
export const FORMAT = 1;
export const GROUPS = ['tech', 'mtf', 'flow', 'trade', 'past'] as const;
/** and one for each shorter timeframe: tech-4h, tech-1h, tech-15m */
export type GroupName = typeof GROUPS[number] | /** the Terminal's own indicators of a share (own.ts) */ 'own' | `tech-${string}`;
export type Block = [offset: number, stocks: number, width: number];
export interface TableFile { id: string; made_at: string; tickers: string[]; index: Record<string, Block>; meta: any }

/** every byte of it, or an error: a full disk takes a part and says so only by the count it returns */
function writeAll(fd: number, b: Uint8Array): void { let n = 0; while (n < b.length) { const k = fs.writeSync(fd, b, n, b.length - n); if (!k) throw new Error('the disk takes no more'); n += k } }

/* ---- one stock ---- */
export const stockPath = (dir: string, group: GroupName, ticker: string, sig: string): string => path.join(dir, 'stocks', group, `${ticker}.${sig}.bin`);
export function writeStock(file: string, plain: Float32Array, brokers: readonly string[], blocks: readonly Float32Array[]): void {
  const head = Buffer.alloc(4 + 4 * brokers.length); head.writeUInt32LE(brokers.length, 0); brokers.forEach((b, i) => { if (Buffer.byteLength(b) > 4) throw new Error(`broker code ${b} is longer than 4 bytes`); head.write(b, 4 + 4 * i, 'latin1') });
  const tmp = `${file}.${process.pid}.tmp`, fd = fs.openSync(tmp, 'w');
  try { try { for (const b of [head, bytes(plain), ...blocks.map(bytes)]) writeAll(fd, b) } finally { fs.closeSync(fd) } fs.renameSync(tmp, file) } catch (e) { fs.rmSync(tmp, { force: true }); throw e }
}
const bytes = (a: Float32Array): Uint8Array => new Uint8Array(a.buffer, a.byteOffset, a.byteLength);
export interface StockFile { fd: number; ticker: number; brokers: string[]; start: number }
/** An open stock file, its size checked against the series it must hold. */
export function openStock(file: string, ticker: number, plainFloats: number, brokerFloats: number): StockFile {
  const fd = fs.openSync(file, 'r'); try { const n4 = Buffer.alloc(4); fs.readSync(fd, n4, 0, 4, 0); const n = n4.readUInt32LE(0); if (n > 4096) throw new Error(`${path.basename(file)}: ${n} brokers`); const codes = Buffer.alloc(4 * n); if (n) fs.readSync(fd, codes, 0, 4 * n, 4);
    const start = 4 + 4 * n, want = start + 4 * (plainFloats + n * brokerFloats), size = fs.fstatSync(fd).size; if (size !== want) throw new Error(`${path.basename(file)} holds ${size} bytes, not ${want}`);
    return { fd, ticker, start, brokers: Array.from({ length: n }, (_, i) => codes.toString('latin1', 4 * i, 4 * i + 4).replace(/\0+$/, '')) } } catch (e) { fs.closeSync(fd); throw e }
}

/** whether a stock's file is there and whole: one cut short (a disk that was full, a machine that stopped) is made again, never used again */
export function stockWhole(file: string, plainFloats: number, brokerFloats: number): boolean { if (!fs.existsSync(file)) return false; try { fs.closeSync(openStock(file, 0, plainFloats, brokerFloats).fd); return true } catch { fs.rmSync(file, { force: true }); return false } }

/* ---- the table ---- */
const CHUNK = 16;   // series put together at a time: the memory of the turning round (about 60 MB for the broker series), not of the table
export class TableWriter {
  private fd: number; private at = 0; readonly index: Record<string, Block> = {}; figures = 0;
  constructor(file: string) { this.fd = fs.openSync(file, 'w') }
  /** a block: the stocks (ascending) and their values, `width` days each; a stock without any value is left out, unless `also` says so */
  put(key: string, width: number, tickers: ArrayLike<number>, values: Float32Array, also: (i: number) => boolean = () => false): void {
    const keep: number[] = []; for (let i = 0; i < tickers.length; i++) if (some(values, i * width, width) || also(i)) keep.push(i);
    const m = keep.length; if (!m) return; const head = (m + m % 2) * 2, buf = Buffer.alloc(head + m * width * 4), u = new Uint16Array(buf.buffer, buf.byteOffset, m), v = new Float32Array(buf.buffer, buf.byteOffset + head, m * width);
    keep.forEach((i, k) => { u[k] = tickers[i]; for (let d = 0; d < width; d++) v[d * m + k] = values[i * width + d] });
    writeAll(this.fd, buf); if (this.index[key]) throw new Error(`series ${key} twice`); this.index[key] = [this.at, m, width]; this.at += buf.length; this.figures += m * width;
  }
  /** the series of open stock files turned from stock after stock into series after series */
  turn(files: readonly StockFile[], plain: readonly { key: string; width: number }[], broker: readonly { key: string; width: number }[]): void {
    const floats = (xs: readonly { width: number }[]) => xs.reduce((a, b) => a + b.width, 0), P = floats(plain), B = floats(broker), tick = Uint16Array.from(files, f => f.ticker);
    for (let a = 0, o = 0; a < plain.length; a += CHUNK) { const part = plain.slice(a, a + CHUNK), w = floats(part), all = new Float32Array(files.length * w); files.forEach((f, i) => read(f.fd, new Uint8Array(all.buffer, i * w * 4, w * 4), f.start + 4 * o)); let q = 0; for (const s of part) { const v = new Float32Array(files.length * s.width); for (let i = 0; i < files.length; i++) v.set(all.subarray(i * w + q, i * w + q + s.width), i * s.width); this.put(s.key, s.width, tick, v); q += s.width } o += w }
    if (!broker.length) return;
    const codes = [...new Set(files.flatMap(f => f.brokers))].sort(), /* NOBODY sorts first */ at = new Map<string, [number, number][]>(codes.map(c => [c, []])); files.forEach((f, i) => f.brokers.forEach((c, k) => at.get(c)!.push([i, k])));
    for (let a = 0, o = 0; a < broker.length; a += CHUNK) { const part = broker.slice(a, a + CHUNK), w = floats(part);
      const nobody: Uint8Array[] = part.map(() => new Uint8Array(files.length));
      for (const c of codes) { const who = at.get(c)!, all = new Float32Array(who.length * w), t = Uint16Array.from(who, ([i]) => files[i].ticker); who.forEach(([i, k], n) => read(files[i].fd, new Uint8Array(all.buffer, n * w * 4, w * 4), files[i].start + 4 * (P + k * B + o))); let q = 0; part.forEach((s, x) => { const v = new Float32Array(who.length * s.width); for (let n = 0; n < who.length; n++) v.set(all.subarray(n * w + q, n * w + q + s.width), n * s.width);
          // a stock the broker traded but has no figure in is kept where NOBODY has one: else the reader would take that one for it
          if (c === NOBODY) for (let n = 0; n < who.length; n++) nobody[x][who[n][0]] = +some(v, n * s.width, s.width); this.put(brokerKey(s.key, c), s.width, t, v, n => c !== NOBODY && !!nobody[x][who[n][0]]); q += s.width }) }
      o += w }
  }
  close(): number { fs.fsyncSync(this.fd); fs.closeSync(this.fd); return this.at }
}
const some = (v: Float32Array, at: number, n: number): boolean => { for (let d = 0; d < n; d++) if (!Number.isNaN(v[at + d])) return true; return false };
function read(fd: number, into: Uint8Array, at: number): void { let n = 0; while (n < into.length) { const k = fs.readSync(fd, into, n, into.length - n, at + n); if (!k) throw new Error('a stock file ended early'); n += k } }

/** What the system still holds in memory of these files given back: Railway counts it as the service's memory. One shell
    for all of them (thousands of small files; a process started by the large one that calls this costs far more each). Best effort. */
export function dropCache(files: readonly string[]): void { spawnSync('sh', ['-c', 'while IFS= read -r f; do dd if="$f" iflag=nocache count=0 2>/dev/null; done'], { input: files.join('\n') + '\n', stdio: ['pipe', 'ignore', 'ignore'] }) }
/** every file under a folder */
export const filesUnder = (dir: string): string[] => fs.existsSync(dir) ? fs.readdirSync(dir, { recursive: true, withFileTypes: true }).filter(d => d.isFile()).map(d => path.join(d.parentPath, d.name)) : [];

export class Table {
  readonly dir: string; readonly file: TableFile; private fd: number; readonly at: Map<string, number>;
  constructor(dir: string) { this.dir = dir; this.file = JSON.parse(fs.readFileSync(path.join(dir, 'table.json'), 'utf8')); this.fd = fs.openSync(path.join(dir, 'table.bin'), 'r'); this.at = new Map(this.file.tickers.map((t, i) => [t, i])) }
  get stocks(): number { return this.file.tickers.length }
  has(key: string): boolean { return key in this.file.index }
  width(key: string): number { return this.file.index[key]?.[2] ?? 0 }
  /** the first `days` days of a series: the stocks and, day after day, their values; null when no stock has it */
  read(key: string, days: number): { t: Uint16Array; v: Float32Array; n: number; days: number } | null {
    const e = this.file.index[key]; if (!e) return null; const [off, n, w] = e, d = Math.min(days, w), head = (n + n % 2) * 2, buf = Buffer.allocUnsafeSlow(head + n * d * 4); read(this.fd, buf, off); return { t: new Uint16Array(buf.buffer, 0, n), v: new Float32Array(buf.buffer, head, n * d), n, days: d };
  }
  keys(): string[] { return Object.keys(this.file.index) }
  close(): void { fs.closeSync(this.fd) }
}
/** `bytes`: of table.bin, `stocks`: how many it holds */
export interface Current { id: string; files: Record<string, string>; published_at: string; bytes?: number; stocks?: number }
export const readCurrent = (dir: string): Current | null => { try { const c = JSON.parse(fs.readFileSync(path.join(dir, 'current.json'), 'utf8')); const t = path.join(dir, 'tables', c.id); return fs.existsSync(path.join(t, 'table.json')) && (c.bytes === undefined || fs.statSync(path.join(t, 'table.bin')).size === c.bytes) ? c : null } catch { return null } };
export function writeCurrent(dir: string, c: Current): void { const f = path.join(dir, 'current.json'), tmp = `${f}.tmp`; fs.writeFileSync(tmp, JSON.stringify(c)); fs.renameSync(tmp, f) }
