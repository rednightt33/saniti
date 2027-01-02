/* A kept file as it is read (flows.ts, prices.ts). What was read of it stays in the system's file cache, and Railway counts that as the memory of the service: one question for the top brokers left 0.9 GB standing for 17 minutes (ERRORS M2082). So every reading goes through here, and the cache is given back in the middle of a
   long one and a while after the last: no question, old or new, has to think of it. */
import { spawn } from 'node:child_process'; import fs from 'node:fs'; import { promisify } from 'node:util';

const readAt = promisify(fs.read) as (fd: number, into: Uint8Array, at: number, size: number, from: number) => Promise<{ bytesRead: number }>;
const bytes = (x: ArrayBufferView) => new Uint8Array(x.buffer, x.byteOffset, x.byteLength);
/** what the system holds in memory of a file given back, without waiting for it (table.ts dropCache waits) */
export const giveBack = (file: string): void => { spawn('dd', [`if=${file}`, 'iflag=nocache', 'count=0'], { stdio: 'ignore' }).on('error', () => undefined).unref() };
export class KeptFile {
  private readonly file: string; private readonly fd: number; private readonly most: number; private readonly quiet: number; private took = 0; private rest: NodeJS.Timeout | null = null;
  /** `most`: so many bytes and it is given back while the reading goes on; `quiet`: so many ms after the last piece, which the next question of the same conversation still finds there */
  constructor(file: string, most = 48e6, quiet = 20_000) { this.file = file; this.fd = fs.openSync(file, 'r'); this.most = most; this.quiet = quiet }
  close(): void { if (this.rest) clearTimeout(this.rest); this.rest = null; fs.closeSync(this.fd) }
  release(): void { this.took = 0; giveBack(this.file) }
  /** the whole service waits for it: a piece costs a millisecond or more on its disk, however small it is (ERRORS M2077). `later` is the same while others are answered */
  read(into: ArrayBufferView, at: number): void { const b = bytes(into); let n = 0; while (n < b.length) { const k = fs.readSync(this.fd, b, n, b.length - n, at + n); if (!k) throw new Error(`${this.file} ends early`); n += k } this.count(n) }
  async later(into: ArrayBufferView, at: number): Promise<void> { const b = bytes(into); let n = 0; while (n < b.length) { const { bytesRead } = await readAt(this.fd, b, n, b.length - n, at + n); if (!bytesRead) throw new Error(`${this.file} ends early`); n += bytesRead } this.count(n) }
  private count(n: number): void { this.took += n; if (this.took > this.most) return this.release(); if (this.rest) return void this.rest.refresh(); this.rest = setTimeout(() => { this.rest = null; if (this.took) this.release() }, this.quiet); this.rest.unref() }
}
