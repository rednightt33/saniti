/* The thread that reads the Leaderboard's broker day files (leaderboard.ts lbInThread, in production): for each granted
   file it downloads and checks the bytes (TerminalClient.file: sha256, size, inflated under BROKER_PNL_MAX_INFLATED_BYTES),
   checks the document (the screener-worker's decodeBrokerDay), keeps its Regular rows with their buy and sell values
   (leaderboard.ts lbRaw) and hands them back as transferred arrays, one message per day; then it ends (day-thread.ts's
   rules, for the Leaderboard's columns). */
import { parentPort, workerData } from 'node:worker_threads';
import { TerminalClient } from '../../backtest-worker/src/terminal.ts';
import { decodeBrokerDay } from '../../screener-worker/src/broker.ts';
import { lbBuffers, lbRaw } from './leaderboard.ts';

const { files, options } = workerData as { files: { name: string; url: string; sha256: string; bytes: number }[]; options: ConstructorParameters<typeof TerminalClient>[0] };
const client = new TerminalClient(options);
try {
  await Promise.all(files.map(async f => {
    const { doc } = await client.file({ url: f.url, sha256: f.sha256, bytes: f.bytes }, `The ${f.name} broker file`, f.name);
    const raw = lbRaw(decodeBrokerDay(doc, f.name, f.sha256));
    parentPort?.postMessage({ type: 'day', raw }, lbBuffers(raw));
  }));
  parentPort?.postMessage({ type: 'done' });
} catch (e) {
  const x = e as { code?: string; message?: string; field?: string };
  parentPort?.postMessage({ type: 'error', error: { code: x?.code ?? null, message: x?.message ?? String(e), field: x?.field ?? null } });
}
