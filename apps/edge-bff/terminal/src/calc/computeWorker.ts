/* EXEC-REFINE-17DEC RF49 (UD513 A, ERRORS M1012): the Web Worker that computes the Terminal's heavy registry indicators off the
   page's main thread, so the chart keeps answering the mouse while they run (the user asked where it runs: "Di server saya?";
   in each viewer's browser, beside the page, never on the server). It holds the same formulas as the page: the calc modules and,
   in the lab build, the lab formulas ('@edge-lab', src/lab/none.ts in the public build, as the page's main.ts). One job at a
   time, in the order asked; the page drops an answer it no longer wants (app/offCompute.ts). */
import '@edge-lab';
import { computeJob, type ComputeJob } from './computeJob';

const scope = globalThis as any;
if (typeof scope.WorkerGlobalScope !== 'undefined' && scope instanceof scope.WorkerGlobalScope) {
  scope.onmessage = (e: MessageEvent<ComputeJob>) => {
    let answer;
    try { answer = computeJob(e.data) } catch (err) { answer = { id:e.data.id, error:String((err as Error)?.message || err) } }
    try { scope.postMessage(answer) }
    catch (err) { scope.postMessage({ id:e.data.id, error:'the answer could not be sent: ' + String((err as Error)?.message || err) }) }
  };
}
