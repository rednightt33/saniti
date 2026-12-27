/* UD605 (the user 2026-12-24: "page screener saat ini ada jeda load di chart ketika kita klik another ticker di table"): the
   previews the next click probably asks, read before it: the row under the pointer or the keyboard's focus, and after a
   stock is shown the two rows below it and the one above. The worker makes a preview in 3-7 ms; the wait was the way there
   and back and 120 ms the page added itself (ERRORS M1087).
   The rules that keep it harmless:
     - one request at a time, and none while the page asks a preview for a click (`free`): the server holds one preview per
       page and answers the older of two with 409 PREVIEW_REPLACED;
     - a click on another ticker ends the reading ahead (`stop`); a click on the ticker being read takes that answer (`join`);
     - an answer is used only for the same ticker, definition and publication (`key`, and `good` when it is taken again);
     - what goes wrong here is never shown: the click asks by itself. After an error nothing is read ahead for REST_MS;
     - at most KEEP answers are held (about 50 KB each), the least recently used leaves first. */
import type { PreviewResponse } from './core/contract.ts';
import { isAbort } from './api/types.ts';

export const KEEP = 40, DWELL_MS = 40, REST_MS = 10_000;

export function previewAhead(o: { key(ticker: string): string; ask(ticker: string, signal: AbortSignal): Promise<PreviewResponse>; good(a: PreviewResponse): boolean; free(): boolean }) {
  const kept = new Map<string, PreviewResponse>();
  let want: string[] = [], reading: { key: string; ctl: AbortController; done: Promise<PreviewResponse | null> } | null = null;
  let timer: ReturnType<typeof setTimeout> | undefined, rest = 0;

  const keep = (key: string, a: PreviewResponse) => { kept.delete(key); kept.set(key, a); while (kept.size > KEEP) kept.delete(kept.keys().next().value!) };
  function take(key: string): PreviewResponse | null {
    const a = kept.get(key); if (!a) return null;
    if (!o.good(a)) { kept.delete(key); return null }
    keep(key, a); return a;
  }
  async function read() {
    while (!reading && want.length && o.free() && Date.now() >= rest) {
      const tk = want.shift()!, key = o.key(tk); if (kept.has(key)) continue;
      const ctl = new AbortController(), mine = { key, ctl, done:o.ask(tk, ctl.signal).then(a => { if (!o.good(a)) { want = []; return null } keep(key, a); return a },
        e => { if (!isAbort(e)) { rest = Date.now() + REST_MS; want = [] } return null }) };
      reading = mine; await mine.done;
      if (reading === mine) reading = null; else return;                 // stopped meanwhile: the newer reading goes on
    }
  }
  return {
    keep, take,
    /** the tickers a click may ask next, the likeliest first; they replace the ones not asked yet */
    next(tickers: string[], wait = 0) { clearTimeout(timer); timer = setTimeout(() => { want = tickers; void read() }, wait) },
    /** the answer being read for this key, null when none is (or when it fails: the caller asks itself) */
    join: (key: string) => reading?.key === key ? reading.done : null,
    stop() { clearTimeout(timer); want = []; reading?.ctl.abort(); reading = null },
    clear() { this.stop(); kept.clear(); rest = 0 },
    forget: (key: string) => { kept.delete(key) },
  };
}
