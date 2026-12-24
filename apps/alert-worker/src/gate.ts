/* Check round r2 L-01, L-05 (run agents_20261218-alerts-r2): a source the worker reads at every reading (the live bars in
   Redis, the published files of terminal-api) that hangs or fails, rather than refusing at once, made every pair of the
   reading wait its own time limit: with Redis answering nothing, 24 tickers took 35 s and 950 would take half an hour,
   during which no alert was read; a failing terminal-api was asked again for every ticker at every reading, silently.

   A SourceGate is the source's state for the whole worker: after a failure the source is "down" for a backoff (15 s,
   doubled at each failure in a row, at most 2 minutes) and no call is made to it meanwhile (the live bars are left out,
   the kept published bars are read); the first call after the backoff tries it again. Its health (when it last answered,
   when it failed, whether it is down now) is in /health; its log says so at most once a minute. */

export interface GateHealth { ok_at: number; failed_at: number; error: string; down_until: number }

export class SourceGate {
  readonly name: string;
  private readonly minMs: number;
  private readonly maxMs: number;
  ok_at = 0;
  failed_at = 0;
  error = '';
  down_until = 0;
  private backoffMs = 0;
  private loggedAt = 0;
  constructor(name: string, minMs = 15_000, maxMs = 120_000) { this.name = name; this.minMs = minMs; this.maxMs = maxMs }
  /** whether a call may be made now (the source is not in its backoff) */
  open(now = Date.now()): boolean { return now >= this.down_until }
  ok(now = Date.now()): void { this.ok_at = now; this.backoffMs = 0; this.down_until = 0 }
  fail(e: unknown, now = Date.now(), log: (line: string) => void = l => console.warn(l)): void {
    this.failed_at = now;
    this.error = (e as Error)?.name || 'Error';
    this.backoffMs = this.backoffMs ? Math.min(this.maxMs, this.backoffMs * 2) : this.minMs;
    this.down_until = now + this.backoffMs;
    if (now - this.loggedAt > 60_000) {
      this.loggedAt = now;
      log(JSON.stringify({ event: `alert_${this.name}_unreadable`, error: this.error, retry_in_ms: this.backoffMs }));
    }
  }
  /** failing: the last call failed (no answer since); down: no call is made until down_until */
  get failing(): boolean { return this.failed_at > this.ok_at }
  health(): GateHealth { return { ok_at: this.ok_at, failed_at: this.failed_at, error: this.error, down_until: this.down_until } }
}
