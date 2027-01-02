/* One round, in a process of its own that ends when it is done, so its memory is given back (the server keeps answering
   on the old table meanwhile): read the publication, build the table, put it in place, then the bars of every day (prices.ts), the broker sums (flows.ts) and the DuckDB file for the AI.
   It tells the server, by message: same (the files are those of the table in use), table, prices, flows, duckdb, failed. */
import fs from 'node:fs';
import path from 'node:path';
import '@edge-lab';
import { errorFields, log } from '../../screener-worker/src/log.ts';
import { ROWS, buildTable, engineOf, readSeries } from './build.ts';
import { loadConfig } from './config.ts';
import { updateDeals } from './deals.ts';
import { holdsDays, updateFlows } from './flows.ts';
import { updateBars } from './prices.ts';
import { BROKER_DAYS, Publication } from './publication.ts';
import { dropCache, filesUnder, readCurrent, writeCurrent } from './table.ts';

/* what the system keeps of the files is given back however a round ends: one that failed left 1.6 GB until the next good one (measured on Railway 2026-12-27, ERRORS M1580) */
/** the space a round needs beside the table in use: a new table, every stock's file anew and the DuckDB file (a full recalculation peaked at 3.1 of 5 GB) */
const ROOM = 1.6e9;

const cfg = loadConfig(), say = (m: Record<string, unknown>) => new Promise<void>(ok => { if (process.send) process.send(m, () => ok()); else ok() });
const sums = async (pub: Publication, st: Awaited<ReturnType<Publication['state']>>): Promise<void> => { const t0 = performance.now(), r = await updateFlows(path.join(cfg.dir, 'flows'), pub.brokerDays(st), pub.classes, days => pub.readBrokerDays(st, days)); if (r) { log('info', 'flows', { ...r, ms: Math.round(performance.now() - t0) }); await say({ type: 'flows' }) } };
process.on('disconnect', () => process.exit(1));   // the server is gone: the next one starts its own round, never two at once
try {
  fs.mkdirSync(path.join(cfg.dir, 'tables'), { recursive: true }); const cur = readCurrent(cfg.dir), engine = engineOf(), pub = new Publication(cfg, readSeries().series, { lenient: process.argv.includes('--lenient') }), st = await pub.state();
  const { engine: was, rows: form, ...held } = cur?.files ?? {}; for (const d of fs.readdirSync(path.join(cfg.dir, 'tables'))) if (d !== cur?.id) fs.rmSync(path.join(cfg.dir, 'tables', d), { recursive: true, force: true });
  // what is left of a round that failed or was stopped; the stocks' files are only what a round can reuse, so on a disk almost full they go
  const stocks = path.join(cfg.dir, 'stocks'); for (const f of filesUnder(stocks)) if (f.endsWith('.tmp')) fs.rmSync(f, { force: true }); const disk = fs.statfsSync(cfg.dir), free = disk.bavail * disk.bsize; if (free < ROOM && disk.blocks * disk.bsize > 2 * ROOM) { log('warn', 'disk_almost_full', { free_mb: Math.round(free / 1e6), cleared: 'stocks' }); fs.rmSync(stocks, { recursive: true, force: true }) }
  const docs = await pub.read(st, cur && was === engine && form === ROWS ? held : null); let id = cur?.id;
  if (!docs) { writeCurrent(cfg.dir, { ...cur!, published_at: st.finished_at }); await say({ type: 'same', published_at: st.finished_at, left_out: pub.refused.length }) }
  else {
    // the table reads the days before its own 160 from the broker sums (older.ts). They stand there since the round before; on an empty disk, after an old day was corrected or a broker changed its class they are brought first
    if (cfg.flows && !holdsDays(path.join(cfg.dir, 'flows'), pub.brokerDays(st).slice(0, -BROKER_DAYS), pub.classes)) try { await sums(pub, st) } catch (e) { log('error', 'FLOWS_FAILED', errorFields(e, true)) }
    const b = await buildTable(docs, { dir: cfg.dir, threads: cfg.threads, engine }); id = b.id; await say({ type: 'table', id, published_at: st.finished_at, left_out: b.left_out + pub.refused.length });
    // every stock's file was written and read again for it, some 0.8 GB the system keeps and Railway bills: what comes next needs that room, and none of them
    dropCache(filesUnder(stocks)) }
  // every daily bar, for what a price did between two days and for figures of a past day: made again when the price file is another one, about a second
  if (cfg.flows) try { const t0 = performance.now(), sha = pub.priceSha(st); if (sha) { const r = await updateBars(path.join(cfg.dir, 'prices'), sha, () => pub.readPrices(st)); if (r) { log('info', 'prices', { ...r, ms: Math.round(performance.now() - t0) }); await say({ type: 'prices' }) } } } catch (e) { log('error', 'PRICES_FAILED', errorFields(e, true)) }
  // the broker sums between any two days, brought to the days there are: only what differs is read and written, so a round of prices alone does nothing here. The Screener has its table by now and answers whatever becomes of this
  if (cfg.flows) try { await sums(pub, st) } catch (e) { log('error', 'FLOWS_FAILED', errorFields(e, true)) }
  // what each broker's clients bought and sold on each of those days, in rupiah and lots, for what somebody paid (deals.ts): the days that differ alone
  if (cfg.flows) try { const t0 = performance.now(), r = await updateDeals(path.join(cfg.dir, 'deals'), pub.brokerDays(st), days => pub.readBrokerDays(st, days)); if (r) { log('info', 'deals', { ...r, ms: Math.round(performance.now() - t0) }); await say({ type: 'deals' }) } } catch (e) { log('error', 'DEALS_FAILED', errorFields(e, true)) }
  // the AI's file is made after the Screener has its table; when it fails the Screener is not touched and the next round tries again
  if (cfg.duckdb && id) try { const { writeDuck } = await import('./duck.ts'), r = await writeDuck(cfg.dir, id); if (r) { log('info', 'duckdb', r); await say({ type: 'duckdb', id }) } } catch (e) { log('error', 'DUCKDB_FAILED', errorFields(e, true)) }
  // switched off (UD1026): what was written before goes, or some 600 MB stay and are given out as if new
  if (!cfg.duckdb) fs.rmSync(path.join(cfg.dir, 'ai'), { recursive: true, force: true });
  dropCache(filesUnder(cfg.dir)); process.exit(0);
} catch (e) { log('error', 'TABLE_FAILED', { keeping_previous: !!readCurrent(cfg.dir), ...errorFields(e, true) }); await say({ type: 'failed', message: String((e as Error)?.message).slice(0, 300) }); try { dropCache(filesUnder(cfg.dir)) } catch { /* the disk is away */ } process.exit(1) }
