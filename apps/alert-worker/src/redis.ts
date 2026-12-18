/* EXEC-TERMINAL-ALERTS A5: a read-only Redis client for the live bars idx-redis-worker writes (apps/idx-redis-worker/
   README.md "Redis"), so the worker needs no npm dependency (the workers' rule). RESP2 over one TCP (redis://) or TLS
   (rediss://) connection; the URL's user and password go into AUTH, its path's number into SELECT. Commands are sent
   pipelined (`pipeline`), each answered in order; an error reply is returned as a RedisReplyError in its place, a broken
   connection rejects every waiting command and the next call connects again. The URL names the worker's read-only user
   (LIVE_REDIS_URL, as edge-bff's live_redis_url): nothing here writes. */
import net from 'node:net';
import tls from 'node:tls';

export class RedisReplyError extends Error {}
export type Reply = string | number | null | Reply[] | RedisReplyError;

/** The RESP2 parser: feed bytes, take whole replies. */
export class RespParser {
  private buf = Buffer.alloc(0);
  push(chunk: Buffer): void { this.buf = this.buf.length ? Buffer.concat([this.buf, chunk]) : chunk }
  /** The next whole reply, or undefined while more bytes are needed. */
  next(): Reply | undefined {
    const r = this.parse(0);
    if (!r) return undefined;
    this.buf = this.buf.subarray(r[1]);
    return r[0];
  }
  private line(at: number): [string, number] | null {
    const end = this.buf.indexOf('\r\n', at);
    return end < 0 ? null : [this.buf.toString('utf8', at, end), end + 2];
  }
  private parse(at: number): [Reply, number] | null {
    if (at >= this.buf.length) return null;
    const type = String.fromCharCode(this.buf[at]), l = this.line(at + 1);
    if (!l) return null;
    const [text, after] = l;
    if (type === '+') return [text, after];
    if (type === '-') return [new RedisReplyError(text), after];
    if (type === ':') return [Number(text), after];
    if (type === '$') {
      const len = Number(text);
      if (len < 0) return [null, after];
      if (this.buf.length < after + len + 2) return null;
      return [this.buf.toString('utf8', after, after + len), after + len + 2];
    }
    if (type === '*') {
      const len = Number(text);
      if (len < 0) return [null, after];
      const out: Reply[] = [];
      let p = after;
      for (let k = 0; k < len; k++) { const r = this.parse(p); if (!r) return null; out.push(r[0]); p = r[1] }
      return [out, p];
    }
    throw new Error(`Redis: an unknown reply type ${JSON.stringify(type)}.`);
  }
}

export const encode = (args: readonly (string | number)[]): string =>
  `*${args.length}\r\n` + args.map(a => { const s = String(a); return `$${Buffer.byteLength(s)}\r\n${s}\r\n` }).join('');

interface Waiter { resolve(r: Reply): void; reject(e: Error): void }

export class Redis {
  private socket: net.Socket | null = null;
  private ready: Promise<void> | null = null;
  private waiting: Waiter[] = [];
  private parser = new RespParser();
  private url: string; private timeoutMs: number;
  constructor(url: string, timeoutMs = 5000) {
    this.url = url; this.timeoutMs = timeoutMs;
    const u = new URL(url);
    if (u.protocol !== 'redis:' && u.protocol !== 'rediss:') throw new Error('LIVE_REDIS_URL must start with redis:// or rediss://.');
  }

  private connect(): Promise<void> {
    if (this.ready) return this.ready;
    const u = new URL(this.url), port = Number(u.port || 6379), host = u.hostname;
    this.parser = new RespParser();
    this.ready = new Promise<void>((resolve, reject) => {
      const s = u.protocol === 'rediss:' ? tls.connect({ host, port, servername: host }) : net.connect({ host, port });
      this.socket = s;
      s.setTimeout(this.timeoutMs);
      s.once(u.protocol === 'rediss:' ? 'secureConnect' : 'connect', () => {
        s.setTimeout(0);
        const user = decodeURIComponent(u.username), pass = decodeURIComponent(u.password), db = u.pathname.replace(/^\//, '');
        const hello: (string | number)[][] = [];
        if (pass) hello.push(user ? ['AUTH', user, pass] : ['AUTH', pass]);
        if (db && /^\d+$/.test(db) && db !== '0') hello.push(['SELECT', db]);
        if (!hello.length) { resolve(); return }
        this.send(hello).then(rs => {
          const e = rs.find(r => r instanceof RedisReplyError) as RedisReplyError | undefined;
          if (e) reject(new Error('Redis refused the login (check the user and password of LIVE_REDIS_URL).')); else resolve();
        }, reject);
      });
      s.on('data', chunk => {
        this.parser.push(chunk);
        for (let r = this.parser.next(); r !== undefined; r = this.parser.next()) this.waiting.shift()?.resolve(r);
      });
      /* ERRORS D2-01 (the re-check of 2026-12-18): a socket's events act on that socket only (the late 'close' of a refused
         one destroyed the next connection, whose promise then never settled and the worker's cycle hung for good), and a
         close before the connection is ready rejects it */
      const fail = (e: Error) => { if (this.socket === s) this.drop(e); else s.destroy(); reject(e) };
      s.once('timeout', () => fail(new Error('Redis did not answer in time.')));
      s.once('error', e => fail(new Error(`Redis connection failed (${(e as NodeJS.ErrnoException).code ?? e.name}).`)));
      s.once('close', () => fail(new Error('Redis closed the connection.')));
    });
    this.ready.catch(() => { this.ready = null });
    return this.ready;
  }
  private drop(e: Error): void {
    const w = this.waiting;
    this.waiting = []; this.ready = null;
    this.socket?.destroy(); this.socket = null;
    for (const x of w) x.reject(e);
  }
  private send(cmds: readonly (readonly (string | number)[])[]): Promise<Reply[]> {
    const s = this.socket;
    if (!s) return Promise.reject(new Error('Redis is not connected.'));
    const all = cmds.map(() => new Promise<Reply>((resolve, reject) => this.waiting.push({ resolve, reject })));
    s.write(cmds.map(encode).join(''));
    const timer = setTimeout(() => this.drop(new Error('Redis did not answer in time.')), this.timeoutMs);
    return Promise.all(all).finally(() => clearTimeout(timer));
  }
  /** The replies of the commands, in order (an error reply in its place). */
  async pipeline(cmds: readonly (readonly (string | number)[])[]): Promise<Reply[]> {
    if (!cmds.length) return [];
    await this.connect();
    return this.send(cmds);
  }
  close(): void { this.drop(new Error('closed')) }
}

/** A HGETALL reply as an object (empty when the key is gone). */
export function hashOf(r: Reply): Record<string, string> {
  const out: Record<string, string> = {};
  if (!Array.isArray(r)) return out;
  for (let k = 0; k + 1 < r.length; k += 2) if (typeof r[k] === 'string' && typeof r[k + 1] === 'string') out[r[k] as string] = r[k + 1] as string;
  return out;
}
