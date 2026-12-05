/* The thread that reads broker day files (publication.ts DayReader, in production): for each granted file it downloads
   and checks the bytes (TerminalClient.file: sha256, size, inflated under BROKER_PNL_MAX_INFLATED_BYTES), checks the
   document (the screener-worker's decodeBrokerDay), keeps its Regular rows (data.ts rawDay) and hands them back as
   transferred arrays, one message per day; then it ends. Each file's JSON (about 4 MB, 24,500 rows) is parsed in this
   thread's heap (BROKER_PNL_PRICE_HEAP_MB), released when it ends: the service keeps only the compact days. */
import { parentPort, workerData } from 'node:worker_threads';
import { TerminalClient } from '../../backtest-worker/src/terminal.ts';
import { decodeBrokerDay } from '../../screener-worker/src/broker.ts';
import { rawBuffers, rawDay } from './data.ts';

const { files, options } = workerData as { files: { name: string; url: string; sha256: string; bytes: number }[]; options: ConstructorParameters<typeof TerminalClient>[0] };
const client = new TerminalClient(options);
try {
  // TerminalClient's own gate keeps BROKER_PNL_DOWNLOAD_CONCURRENCY requests in flight
  await Promise.all(files.map(async f => {
    const { doc } = await client.file({ url: f.url, sha256: f.sha256, bytes: f.bytes }, `The ${f.name} broker file`, f.name);
    const raw = rawDay(decodeBrokerDay(doc, f.name, f.sha256));
    parentPort?.postMessage({ type: 'day', raw }, rawBuffers(raw));
  }));
  parentPort?.postMessage({ type: 'done', stats: client.stats });
} catch (e) {
  const x = e as { name?: string; code?: string; message?: string; field?: string; details?: unknown };
  parentPort?.postMessage({ type: 'error', error: { name: x?.name ?? 'Error', code: x?.code ?? null, message: x?.message ?? String(e), field: x?.field ?? null, details: x?.details ?? null } });
}
