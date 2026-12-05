/* The thread that reads the price file (closesInThread): it downloads and checks the file (TerminalClient.file: sha256,
   size, inflated under BROKER_PNL_MAX_INFLATED_BYTES), keeps each ticker's closes from CLOSES_FROM (data.ts closesOf)
   and hands them back as transferred arrays, then ends. The whole file (about 74 MB of JSON, 1.3 M rows) is parsed in
   this thread's heap (BROKER_PNL_PRICE_HEAP_MB), which is released when it ends, so the service keeps only the closes. */
import { parentPort, workerData } from 'node:worker_threads';
import { TerminalClient } from '../../backtest-worker/src/terminal.ts';
import { closesOf } from './data.ts';

const { file, options, from } = workerData as { file: { url: string; sha256: string; bytes: number }; options: ConstructorParameters<typeof TerminalClient>[0]; from: string };
try {
  const { doc } = await new TerminalClient(options).file(file, 'The price file', 'price');
  const c = closesOf(doc, from);
  parentPort?.postMessage({ ok: true, closes: c }, [c.offsets.buffer, c.days.buffer, c.values.buffer] as ArrayBuffer[]);
} catch (e) {
  const x = e as { name?: string; code?: string; message?: string; field?: string; details?: unknown };
  parentPort?.postMessage({ ok: false, error: { name: x?.name ?? 'Error', code: x?.code ?? null, message: x?.message ?? String(e), field: x?.field ?? null, details: x?.details ?? null } });
}
