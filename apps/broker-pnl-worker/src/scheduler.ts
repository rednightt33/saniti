/* Who computes next (the screener-worker's admission and owner lanes, apps/screener-worker/CONTRACT.md section 4,
   sized for this worker's two kinds of work). Before a request reaches here the server answered it from a cache when it
   could, or joined it to the same computation already waiting or running (server.ts).

   1. The queue: at most BROKER_PNL_QUEUE requests wait on the replica, and at most BROKER_PNL_OWNER_QUEUE of one owner
      tag (x-broker-pnl-owner, the HMAC edge-bff computes: the worker never learns the owner); beyond either, 429 busy
      with retry_after_s (terminal-api's answer, which edge-bff relays as LIMIT_REACHED and the page waits out).
   2. The lanes: each owner tag waits in its own lane; at most BROKER_PNL_OWNER_INFLIGHT of its requests compute at once.
      A free slot (BROKER_PNL_RUNNING on the replica, BROKER_PNL_CUSTOM_RUNNING of them for Custom ranges, each of which
      holds an answer of up to MAX_CUSTOM_BYTES) goes to the lane served least recently (a lane new to the queue first),
      its oldest request that may start; so one person asking many ranges slows only themself.
   3. The deadline from arrival, queue included (BROKER_PNL_AGGREGATE_DEADLINE_MS, BROKER_PNL_CUSTOM_DEADLINE_MS): a
      request still waiting answers 504 broker_pnl_too_slow; a running one is asked to stop (Signal) and answers the same.
      A caller that leaves is treated the same way, without an answer. */
import { Refused, busy, refusal } from './answers.ts';

export type Kind = 'aggregate' | 'custom';
export const BUSY_RETRY_S: Record<Kind, number> = { aggregate: 5, custom: 10 };   // terminal-api AGGREGATE_GATE, CUSTOM_GATE waits

/** A running request's stop flag: work checks it between its steps (Signal.check throws Stopped once set). */
export class Stopped extends Error { reason: 'deadline' | 'gone'; constructor(reason: 'deadline' | 'gone') { super(`stopped: ${reason}`); this.name = 'Stopped'; this.reason = reason } }
export class Signal {
  stopped: 'deadline' | 'gone' | null = null;
  check(): void { if (this.stopped) throw new Stopped(this.stopped) }
}
export const tooSlow = (kind: Kind, ms: number): Refused =>
  refusal(504, 'broker_pnl_too_slow', `The Broker P&L ${kind} query ran longer than ${Math.round(ms / 1000)}s and was stopped. Fix: ask for fewer brokers or a shorter range, or try again shortly.`);

interface Job { kind: Kind; owner: string; run: (s: Signal) => Promise<unknown>; signal: Signal; resolve(v: unknown): void; reject(e: unknown): void; timer: NodeJS.Timeout | null; state: 'waiting' | 'running' | 'done'; arrived: number }
export interface Limits { queue: number; owner_queue: number; owner_inflight: number; running: number; custom_running: number; aggregate_deadline_ms: number; custom_deadline_ms: number }
export interface Ticket<T> { done: Promise<T>; leave(): void; waited(): number }

export class Scheduler {
  private lanes = new Map<string, Job[]>(); private ring: string[] = []; private served = new Map<string, number>(); private tick = 0;
  private waiting = 0; private running = 0; private customRunning = 0; private owned = new Map<string, number>();
  private l: Limits;
  stats = { started: 0, refused_busy: 0, timed_out: 0, left: 0 };
  constructor(l: Limits) { this.l = l }
  get load(): { waiting: number; running: number; custom_running: number; lanes: number } { return { waiting: this.waiting, running: this.running, custom_running: this.customRunning, lanes: this.ring.length } }

  /** Queue `run` in the owner's lane; Refused (429 busy) at once when the queue or the lane is full. */
  submit<T>(kind: Kind, owner: string, run: (s: Signal) => Promise<T>): Ticket<T> {
    const lane = this.lanes.get(owner) ?? [];
    if (this.waiting >= this.l.queue) { this.stats.refused_busy++; throw busy(kind, BUSY_RETRY_S[kind], 'its queue is full', 'all') }
    if (lane.length >= this.l.owner_queue) { this.stats.refused_busy++; throw busy(kind, BUSY_RETRY_S[kind], 'this account already has requests waiting', 'account') }
    const deadline = kind === 'custom' ? this.l.custom_deadline_ms : this.l.aggregate_deadline_ms;
    let job!: Job;
    const done = new Promise<T>((resolve, reject) => {
      job = { kind, owner, run, signal: new Signal(), resolve: resolve as (v: unknown) => void, reject, timer: null, state: 'waiting', arrived: performance.now() };
    });
    job.timer = setTimeout(() => this.stop(job, 'deadline', deadline), deadline);
    job.timer.unref?.();
    if (!lane.length) { this.lanes.set(owner, lane); this.ring.push(owner) }
    lane.push(job); this.waiting++;
    this.pump();
    return { done, leave: () => this.stop(job, 'gone', deadline), waited: () => performance.now() - job.arrived };
  }

  private stop(job: Job, why: 'deadline' | 'gone', ms: number): void {
    if (job.state === 'done') return;
    if (why === 'deadline') this.stats.timed_out++; else this.stats.left++;
    if (job.state === 'waiting') {
      this.remove(job);
      job.state = 'done';
      if (job.timer) clearTimeout(job.timer);
      job.reject(why === 'deadline' ? tooSlow(job.kind, ms) : new Stopped('gone'));
      this.pump();
      return;
    }
    job.signal.stopped = why;                       // running: it stops at its next check
  }
  private remove(job: Job): void {
    const lane = this.lanes.get(job.owner);
    if (!lane) return;
    const k = lane.indexOf(job);
    if (k >= 0) { lane.splice(k, 1); this.waiting-- }
    if (!lane.length) { this.lanes.delete(job.owner); this.ring.splice(this.ring.indexOf(job.owner), 1); this.forget(job.owner) }
  }
  private startable(job: Job): boolean {
    return (this.owned.get(job.owner) ?? 0) < this.l.owner_inflight && (job.kind !== 'custom' || this.customRunning < this.l.custom_running);
  }
  /** An owner with nothing waiting and nothing running starts afresh next time. */
  private forget(owner: string): void { if (!this.lanes.has(owner) && !this.owned.has(owner)) this.served.delete(owner) }
  private pump(): void {
    while (this.running < this.l.running && this.ring.length) {
      let picked: Job | null = null, at = Infinity;
      for (const owner of this.ring) {
        const when = this.served.get(owner) ?? 0;
        if (when >= at) continue;
        const job = (this.lanes.get(owner) as Job[]).find(j => this.startable(j));
        if (job) { picked = job; at = when }
      }
      if (!picked) return;
      this.remove(picked);
      this.served.set(picked.owner, ++this.tick);           // after remove, which forgets an owner it leaves idle
      this.start(picked);
    }
  }
  private start(job: Job): void {
    job.state = 'running'; this.running++; this.stats.started++;
    if (job.kind === 'custom') this.customRunning++;
    this.owned.set(job.owner, (this.owned.get(job.owner) ?? 0) + 1);
    const deadline = job.kind === 'custom' ? this.l.custom_deadline_ms : this.l.aggregate_deadline_ms;
    // one event-loop turn first: a run of synchronous aggregates never holds the loop for more than one at a time
    setImmediate(() => {
      Promise.resolve().then(() => { job.signal.check(); return job.run(job.signal) }).then(v => job.resolve(v), e => {
        job.reject(e instanceof Stopped && e.reason === 'deadline' ? tooSlow(job.kind, deadline) : e);
      }).finally(() => {
        job.state = 'done';
        if (job.timer) clearTimeout(job.timer);
        this.running--;
        if (job.kind === 'custom') this.customRunning--;
        const n = (this.owned.get(job.owner) ?? 1) - 1;
        if (n) this.owned.set(job.owner, n); else { this.owned.delete(job.owner); this.forget(job.owner) }
        this.pump();
      });
    });
  }
}
