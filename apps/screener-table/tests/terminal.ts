/* A terminal-api and its bucket for the tests and the benches, serving the gzip files it is given: {xsection: {name:
   body}, refs: {name: body}, radar: {name: body}, shown: {page: {files: {name: body}, day}}}, with the shapes of apps/terminal-api/app/main.py. publish() changes them. */
import crypto from 'node:crypto';
import http from 'node:http';
import type { AddressInfo } from 'node:net';
export const KEY = 'k'.repeat(40);
export interface Files { xsection: Record<string, Buffer>; refs: Record<string, Buffer>; radar?: Record<string, Buffer>; /** the files of other EDGE pages, by the page, and the day they are of */ shown?: Record<string, { files: Record<string, Buffer>; day: string }>; state: Record<string, unknown> }
export async function startTerminal(first: Files) {
  const objects = new Map<string, Buffer>(), seen = new Map<Buffer, string>(), requests: string[] = [], broken = new Map<string, number>(); let f = first;
  const sha = (b: Buffer) => { let s = seen.get(b); if (!s) { seen.set(b, s = crypto.createHash('sha256').update(b).digest('hex')); objects.set(s, b) } return s }, entry = (b: Buffer) => ({ sha256: sha(b), bytes: b.length, rows: 1, as_of: null }), index = (x: Record<string, Buffer> = {}) => Object.fromEntries(Object.entries(x).map(([n, b]) => [n, { key: `v1/${n}`, ...entry(b) }]));
  const server = http.createServer((req, res) => { let b = ''; req.on('data', d => { b += d }); req.on('end', () => {
    const p = (req.url ?? '').split('?')[0].replace('/api/terminal/v1', ''), json = (status: number, x: unknown) => res.writeHead(status, { 'content-type': 'application/json' }).end(JSON.stringify(x)), url = (x: Buffer) => `http://127.0.0.1:${(server.address() as AddressInfo).port}/bucket/${sha(x)}`; requests.push(`${req.method} ${p}`);
    if (p.startsWith('/bucket/')) { const s = p.slice(8), n = [...Object.entries({ ...f.xsection, ...f.refs, ...f.radar, ...Object.assign({}, ...Object.values(f.shown ?? {}).map(x => x.files)) })].find(([, x]) => sha(x) === s)?.[0]; if (n && broken.has(n)) return void res.writeHead(broken.get(n)!).end(); const o = objects.get(s); return o ? void res.writeHead(200).end(o) : void res.writeHead(404).end() }
    if (req.headers['x-terminal-proxy-key'] !== KEY) return void json(401, { error: 'proxy_key_rejected' });
    if (p === '/state') return void json(200, { ...f.state, xsection: index(f.xsection) });
    const grant = (x: Record<string, Buffer>) => json(200, { finished_at: f.state.finished_at, expires_in_seconds: 120, files: (JSON.parse(b).names as string[]).map(n => ({ name: n, url: url(x[n]), ...entry(x[n]) })) });
    if (p === '/xsection') return void grant(f.xsection); if (p === '/radar' && f.radar) return void (req.method === 'POST' ? grant(f.radar) : json(200, { finished_at: f.state.finished_at, files: index(f.radar) }));
    if (broken.has(p)) return void json(broken.get(p)!, { error: 'gateway_only' });
    const page = f.shown?.[p.slice(1)]; if (page) return void (req.method === 'POST' ? grant(page.files) : json(200, { finished_at: f.state.finished_at, files: Object.fromEntries(Object.entries(index(page.files)).map(([n, e]: any) => [n, { ...e, as_of: page.day }])) }));
    const r = /^\/reference\/(\w+)$/.exec(p); if (r && f.refs[r[1]]) return void json(200, { url: url(f.refs[r[1]]), expires_in_seconds: 120, ...entry(f.refs[r[1]]) }); json(404, { error: 'unknown' }) }) });
  await new Promise<void>(ok => server.listen(0, '127.0.0.1', () => ok()));
  return { url: `http://127.0.0.1:${(server.address() as AddressInfo).port}`, requests, broken, publish(x: Files) { f = x }, close: () => new Promise<void>(ok => { server.closeAllConnections(); server.close(() => ok()) }) };
}
export const envFor = (url: string, dir: string, more: Record<string, string> = {}): Record<string, string> => ({ SCREENER_TABLE_KEY: KEY, TERMINAL_URL: url, TERMINAL_PROXY_KEY: KEY, SCREENER_TABLE_FILE_ORIGIN: url, SCREENER_TABLE_DIR: dir, SCREENER_TABLE_THREADS: '2', ...more });
