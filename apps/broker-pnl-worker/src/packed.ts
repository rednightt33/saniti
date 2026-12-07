/* Check C1207-C01 (the coordinator's evidence of 2026-12-07: a Broker P&L Custom answer of 25-30 MB took 2.2-3.0 s even
   from the worker's cache, because it was compressed again on every request): an answer is compressed once and kept so.

   Every answer ends with a flag that differs between the first request and a cached one (`,"cached":false}` or
   `,"cached":true}`, terminal-api's shape), so what is kept is the answer without that tail, compressed as the head of a
   gzip member: the gzip header and the raw deflate of the head, ended by a full flush (byte aligned, no final block, and
   nothing after it refers back into it). A request then compresses only its tail (a few bytes, a final block) and adds
   the gzip trailer: the CRC-32 of head and tail (zlib.crc32 continued from the head's) and their length. The result is
   one ordinary gzip member that any gzip reader inflates to head + tail. */
import { promisify } from 'node:util';
import zlib from 'node:zlib';

const deflateRaw = promisify(zlib.deflateRaw) as (b: Buffer, o: zlib.ZlibOptions) => Promise<Buffer>;
const HEADER = Buffer.from([0x1f, 0x8b, 8, 0, 0, 0, 0, 0, 0, 0xff]);   // gzip, deflate, no flags, no mtime, OS unknown

export interface Packed { head: Buffer; crc: number; size: number }
/** The answer's head (the JSON without its tail), compressed once in the thread pool. */
export async function pack(head: Buffer, level: number): Promise<Packed> {
  const body = await deflateRaw(head, { level, finishFlush: zlib.constants.Z_FULL_FLUSH });
  return { head: Buffer.concat([HEADER, body]), crc: zlib.crc32(head), size: head.byteLength };
}
/** The whole gzip member of head + tail. */
export function withTail(p: Packed, tail: string): Buffer {
  const t = Buffer.from(tail), end = zlib.deflateRawSync(t), trailer = Buffer.alloc(8);
  trailer.writeUInt32LE(zlib.crc32(t, p.crc) >>> 0, 0);
  trailer.writeUInt32LE((p.size + t.byteLength) % 0x100000000, 4);
  return Buffer.concat([p.head, end, trailer]);
}
/** The bytes a packed answer holds. */
export const packedBytes = (p: Packed): number => p.head.byteLength;
