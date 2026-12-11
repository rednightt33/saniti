/* UD203 (the user 2026-12-11: "1. Worker tidur saat sepi, dan dibangunkan begitu halaman Broker P&L atau Leaderboard
   dibuka ... 2. Data dimuat per halaman (cara 1)"; ERRORS M656): when a part of the worker (the Broker P&L, the
   Leaderboard) is asked for, and so what it holds and whether it polls.

   - A part loads its days on the first request that names it (a keyed route, or POST /v1/warm when edge-bff serves the
     page's index), not when the process starts: a worker woken for one page holds only that page's days.
   - Its /state poll runs only while a request named it in the last idleMs (BROKER_PNL_IDLE_POLL_S): a poll is outbound
     traffic, and Railway puts a service with sleepApplication to sleep only after minutes without any (the
     screener-worker's rule, EXEC-U4-WORKERS). The next request resumes it at once with one poll.
   - It lets its days go after dropMs (BROKER_PNL_IDLE_DROP_S) without a request, whether or not the process sleeps (the
     other page may keep it awake); the next request loads them again.
   idleMs 0 is the behaviour before UD203: every part loads at start and polls all day; dropMs 0 never lets go. */
export class Demand {
  private idleMs: number; private dropMs: number; private now: () => number;
  /** when a request last named the part (0: never) */
  lastUsed = 0;
  constructor(idleMs: number, dropMs: number, now: () => number = Date.now) { this.idleMs = idleMs; this.dropMs = dropMs; this.now = now }
  /** whether the part loads only on demand (idleMs > 0) */
  get lazy(): boolean { return this.idleMs > 0 }
  /** A request named the part; true when its poll was paused (or never started): the caller polls once at once. */
  touch(): boolean { const was = !this.active(); this.lastUsed = this.now(); return was }
  /** whether the part polls: always without an idle limit, else while a request named it in the last idleMs */
  active(): boolean { return this.idleMs <= 0 || (this.lastUsed > 0 && this.now() - this.lastUsed < this.idleMs) }
  /** whether the part's days should be let go: a lazy part not asked for dropMs, its poll paused (never with dropMs 0,
      on a part never asked, or while it still polls: the poll would load them again at once) */
  expired(): boolean { return this.lazy && this.dropMs > 0 && this.lastUsed > 0 && !this.active() && this.now() - this.lastUsed >= this.dropMs }
  /** seconds since the last request (null: never asked) */
  idleFor(): number | null { return this.lastUsed ? Math.round((this.now() - this.lastUsed) / 1000) : null }
}
