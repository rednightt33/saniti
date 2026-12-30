/* A text/event-stream read by fetch (EventSource gives no status, so a refusal cannot be told from a pause): its events and the wait a
   429 names. One reader for the Terminal's live candles (terminal/src/data/liveFeed.ts) and the tabs' strip (strip-live.ts), and the board of the Strategy Monitor (terminal/src/app/lab/board/door.ts). */
export interface SseEvent { event: string; data: string; id?: string }
/** the complete events of a text/event-stream buffer and the unfinished rest (the HTML standard's parsing, trimmed to
    what the gateway sends: event, data, id, retry, comments) */
export function sseEvents(buffer: string): { events: SseEvent[]; rest: string } {
  const events: SseEvent[] = [];
  const text = buffer.replace(/\r\n?/g, '\n');
  let start = 0, end: number;
  while ((end = text.indexOf('\n\n', start)) >= 0) {
    let event = 'message', id: string | undefined;
    const data: string[] = [];
    for (const line of text.slice(start, end).split('\n')) {
      if (!line || line.startsWith(':')) continue;
      const at = line.indexOf(':'), name = at < 0 ? line : line.slice(0, at);
      const value = at < 0 ? '' : line.slice(at + 1).replace(/^ /, '');
      if (name === 'event') event = value; else if (name === 'data') data.push(value); else if (name === 'id') id = value;
    }
    if (data.length) events.push({ event, data:data.join('\n'), ...(id !== undefined ? { id } : {}) });
    start = end + 2;
  }
  return { events, rest:text.slice(start) };
}
/** what a refused stream waits when nothing says how long */
export const LIMITED_MS = 30_000;
/** the wait a 429 names (Retry-After, in seconds: the gateway owns its limits), else LIMITED_MS; kept within 1 s and 10 minutes */
export function retryAfterMs(res: { headers: { get(name: string): string | null } }): number {
  const s = Number(res.headers.get('Retry-After'));
  return Number.isFinite(s) && s > 0 ? Math.min(600_000, Math.max(1000, s * 1000)) : LIMITED_MS;
}
/** the server says something every 15 s at least (live_prices.py PING_SECONDS): a stream silent for three of them is dead, whatever its socket says, and is opened again
    (a badge that went on saying "Live", ERRORS M1523) */
export const SILENT_MS = 50_000;
export function heardWithin<T>(p: Promise<T>, ms: number): Promise<T> {
  return new Promise((ok, no) => { const t = setTimeout(() => no(new Error('the live stream is silent')), ms); p.then(v => { clearTimeout(t); ok(v) }, e => { clearTimeout(t); no(e) }) });
}
