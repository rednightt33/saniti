/* node serve.mjs <port> <key>: the routes of the service screener-table (apps/screener-table/CONTRACT.md) on the mockup's invented data, for EDGE run
   on this machine (SCREENER_TABLE_URL, SCREENER_TABLE_KEY; apps/edge-bff/tests/test_screener2_browser.py). The answers are the service's own code
   (dummy.ts: apps/screener-table/src/screen.ts), the catalog its own page-catalog.ts. No market data. */
import fs from 'node:fs'; import http from 'node:http'; import os from 'node:os'; import path from 'node:path'; import { fileURLToPath, pathToFileURL } from 'node:url';
import { cardTf, dates, E, esbuild, rd, release } from '../old_refined_mockup/shared.mjs';
import { pageCatalog } from '../../../apps/screener-table/src/page-catalog.ts';
import { withClients } from '../../../apps/screener-table/src/sums.ts';
import { withPayers } from '../../../apps/screener-table/src/payers.ts';
import { withPast } from '../../../apps/screener-table/src/with-past.ts';
const here = path.dirname(fileURLToPath(import.meta.url)), old = path.join(here, '../old_refined_mockup'), [port = '8099', key = ''] = process.argv.slice(2);
const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'scrn-serve-')), out = path.join(tmp, 'x.mjs');
const code = ["boot } from " + JSON.stringify(path.join(old, 'interactive/pre.ts')), "sample } from " + JSON.stringify(path.join(here, 'sample.ts')), "server } from " + JSON.stringify(path.join(here, 'dummy.ts'))].map(x => `export { ${x};`).join('\n');
fs.writeFileSync(out, (await esbuild.build({ bundle: true, write: false, logLevel: 'warning', plugins: [cardTf, dates, release], loader: { '.json': 'json', '.css': 'empty' }, stdin: { contents: code, resolveDir: here, loader: 'ts' }, platform: 'node', format: 'esm' })).outputFiles[0].text);
const from = await import(pathToFileURL(out).href); fs.rmSync(tmp, { recursive: true });
const raw = withPast(JSON.parse(rd(path.join(E, '../screener-table/catalog.json')))), full = withPayers(withClients(raw)), cat = pageCatalog(full) /* the settings of the broker sums and of each broker's trades, of which there are none here: they are offered, and refused when run */, made = await from.sample(await from.boot(), raw), frame = per => ({ through: made.data.price, per_year: per, window: 1500 });
Object.assign(made.data, { day: JSON.parse(rd(path.join(E, '../screener-table/src/series.json'))).day, frames: { '4h': frame(504), '1h': frame(1765), '15m': frame(5647) } });
const api = from.server(made.data, full.indicators /* with what each choice stands for, which the page is not given */, cat.radar, '2026-12-24T00:42:21Z', cat.timeframes), named = x => ({ table: 'invented', ...x });
const answer = async (method, url, body) => {
  const q = url.searchParams, at = `${method} ${url.pathname}`;
  if (at === 'GET /v1/catalog') return cat; if (at === 'GET /v1/find') return api.find(q.get('q') ?? '');
  if (at === 'GET /v1/meta') return named({ ...await api.meta(q.get('liquid') === '1', Number(q.get('radar_day') ?? 0)), catalog: cat.id, shape: cat.shape });
  if (at === 'POST /v1/screen') return named(await api.screen(body)); if (at === 'POST /v1/counts') return api.counts(body); if (at === 'POST /v1/why') return api.why(body.ticker, body.ask);
};
http.createServer((req, res) => { let text = ''; req.on('data', x => { text += x }); req.on('end', async () => {
  const say = (status, x) => { const b = JSON.stringify(x); res.writeHead(status, { 'content-type': 'application/json', 'content-length': Buffer.byteLength(b) }); res.end(b) };
  if (key && req.headers['x-screener-table-key'] !== key) return say(401, { error: { code: 'KEY_REJECTED', message: 'no' } });
  try { const x = await answer(req.method, new URL(req.url, 'http://x'), text ? JSON.parse(text) : undefined); x === undefined ? say(404, { error: { code: 'NOT_FOUND', message: 'no such route' } }) : say(200, x) }
  catch (e) { say(e.status ?? 400, { error: { code: e.code ?? 'INVALID_SCREEN', ...(e.field ? { field: e.field } : {}), message: e.message } }) }
}) }).listen(Number(port), '127.0.0.1', () => console.log('READY'));
