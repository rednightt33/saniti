/* One round, in a process of its own that ends when it is done, so its memory is given back (the server keeps answering
   on the old table meanwhile): read the publication, build the table, put it in place, then the DuckDB file for the AI.
   It tells the server, by message: same (the files are those of the table in use), table, duckdb, failed. */
import fs from 'node:fs';
import path from 'node:path';
import '@edge-lab';
import { errorFields, log } from '../../screener-worker/src/log.ts';
import { ROWS, buildTable, engineOf, readSeries } from './build.ts';
import { loadConfig } from './config.ts';
import { Publication } from './publication.ts';
import { dropCache, filesUnder, readCurrent, writeCurrent } from './table.ts';

const cfg = loadConfig(), say = (m: Record<string, unknown>) => new Promise<void>(ok => { if (process.send) process.send(m, () => ok()); else ok() });
process.on('disconnect', () => process.exit(1));   // the server is gone: the next one starts its own round, never two at once
try {
  fs.mkdirSync(path.join(cfg.dir, 'tables'), { recursive: true }); const cur = readCurrent(cfg.dir), engine = engineOf(), pub = new Publication(cfg, readSeries().series, { lenient: process.argv.includes('--lenient') }), st = await pub.state();
  const { engine: was, rows: form, ...held } = cur?.files ?? {}; for (const d of fs.readdirSync(path.join(cfg.dir, 'tables'))) if (d !== cur?.id) fs.rmSync(path.join(cfg.dir, 'tables', d), { recursive: true, force: true });
  const docs = await pub.read(st, cur && was === engine && form === ROWS ? held : null); let id = cur?.id;
  if (!docs) { writeCurrent(cfg.dir, { ...cur!, published_at: st.finished_at }); await say({ type: 'same', published_at: st.finished_at }) }
  else { const b = await buildTable(docs, { dir: cfg.dir, threads: cfg.threads, engine }); id = b.id; await say({ type: 'table', id, published_at: st.finished_at }) }
  // the AI's file is made after the Screener has its table; when it fails the Screener is not touched and the next round tries again
  if (cfg.duckdb && id) try { const { writeDuck } = await import('./duck.ts'), r = await writeDuck(cfg.dir, id); if (r) { log('info', 'duckdb', r); await say({ type: 'duckdb', id }) } } catch (e) { log('error', 'DUCKDB_FAILED', errorFields(e, true)) }
  dropCache(filesUnder(cfg.dir)); process.exit(0);
} catch (e) { log('error', 'TABLE_FAILED', { keeping_previous: !!readCurrent(cfg.dir), ...errorFields(e, true) }); await say({ type: 'failed', message: String((e as Error)?.message).slice(0, 300) }); process.exit(1) }
