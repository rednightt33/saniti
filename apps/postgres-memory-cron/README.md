# postgres-memory-cron

Drops the Linux page cache that Railway bills as Postgres memory, every 30 minutes and without a restart; restarts
Postgres only when the Telegram button asks, once no job runs (EXEC-PG-EVICT, user go 2026-12-12: "Go bangun opsi A,
restart terjadwal dimatikan ... Restart manual setelah that JOB besar selesai"; ERRORS M660, M443; it replaced the
scheduled restart of EXEC-PG-RESTART-CRON, 2026-11-03). Code: `scripts/restart_postgres.py --cron` (the same file agents
run by hand); the database side is `public.evict_file_cache()` (migration `20261212_050`).

## How the cache is dropped

`public.evict_file_cache()` runs one fixed command as the database server: `posix_fadvise(DONTNEED)` on every file of
the data directory (GNU `dd iflag=nocache count=0`). The kernel drops the clean cached pages at once; the data, the
connections and Postgres's own memory are untouched; a later read reads the disk again. Measured on dev test services
(2026-12-12): 1,907 MB → 224 MB in 1.4 s, Postgres up throughout. `memory.reclaim` and `drop_caches` are read-only on
Railway. No `sync` is called (it waits for the whole shared host). The function refuses while another statement, an
autovacuum worker or a declared job (an advisory lock) runs; `EXECUTE` is revoked from `PUBLIC`.

## When it runs

| Run | Starts from | Does |
|---|---|---|
| `scheduled` | the cronSchedule `15,45 * * * *` (`EVICT_SCHEDULE`, also in `railway.json` and `.railway/railway.ts`) | drops the cache when the automatic cleanup is ON, memory ≥ `PG_EVICT_MIN_GB` (0.5 GB) and every guard passes; otherwise nothing (no message), the next tick tries again |
| `manual-railway` | Railway Run Now, `scripts/restart_postgres.py --evict-now`, `run_job.sh` after a `"large_write": true` job | drops the cache now, memory and the switch ignored, waiting up to `PG_EVICT_WAIT_MINUTES` (30) for running work |
| `manual-telegram` | Telegram "🔄 Restart Postgres" or `/restart_postgres` (`RESTART_POSTGRES` in `Telegram_Command_Log` within 15 minutes, newer than Postgres's start) | restarts Postgres (about 12 s down) once every guard passes, waiting up to `PG_RESTART_WAIT_MINUTES` (60) for running work |

Guards (every run, `checks()`): no cron of another service that works on this Postgres within 45 minutes either side of a restart, or due
  within 10 minutes of a cache drop (`EVICT_AHEAD_MINUTES`, nothing behind: a drop takes seconds and cuts nothing, ERRORS M1804) (read live from Railway:
  a service one of whose variables holds this database's address; only that answer is kept, never a value; one that cannot be read counts; ERRORS M1177),
outside B6 (07:00-08:45, 19:00-20:20 WIB), the database activity readable; and no running work, waited for by a Run Now
and the button: a client statement, a session idle in a transaction, a session holding an advisory lock (the publisher,
a loader, a backtest slot, a `run_job.sh` job declared by `scripts/onboarding/declare_job.py`; not the class `only_copy`,
which an always-on service holds for life, ERRORS M1592), a Stockbit round RUNNING
(heartbeat under 10 minutes), a user run (ERRORS M340), and for the cache drop an autovacuum worker.

## The other databases

After its own database, a cache-drop run does the same for every Postgres it was given the address of (`evict_other`, ERRORS M1804): one
variable `EVICT_URL_<NAME>`, `<NAME>` being the Railway service in capitals with `_` (`EVICT_URL_POSTGRES_ASSETS`), a login that may execute
`public.evict_file_cache()` there. No code changes for one more. The same memory threshold (a Run Now too), the same switch and mode, B6, and
the crons of the services that work on *that* database; what runs there is judged by the function itself (a statement, autovacuum, a declared
job). One log line per database (`"database": "..."`), nothing in Telegram; a failure ends the run with exit 1 and leaves the first
database's outcome as it is. The Telegram button restarts the first database alone.

## Switch and status

Automatic cleanup ON/OFF is the newest `PG_AUTO_ON` / `PG_AUTO_OFF` row in `Telegram_Command_Log` (Telegram "🧠 Postgres
memori: status / auto ON-OFF", default ON). `PG_EVICT_AUTO=false` on this service turns it off regardless.

## Telegram messages (telegram-monitor source `Postgres_Restart`)

🧹 cache dropped (memory before → after) · ⚠️ refused with the reason (a Run Now or the button) · ❌ failed · 🧪 check
(mode `check`; a tick speaks only when it would act); for the button also 🔔 request received, ⏳ restart started, ✅
restart done. A tick that does nothing sends nothing (its log line `PG_RESTART {...}` says why).

## Variables (names only)

`DATABASE_URL` (`${{Postgres.DATABASE_URL}}`, read-only sessions; it calls the function), `RAILWAY_RESTART_TOKEN` (a
project token of this service only; revoke it in Project Settings → Tokens to stop it), `TELEGRAM_NOTIFY_URL` and
`TELEGRAM_NOTIFY_SECRET` (telegram-monitor), `PG_RESTART_MODE` (`check` or `apply`), optional `PG_EVICT_AUTO`,
`PG_EVICT_MIN_GB`, `EVICT_URL_<NAME>` (the other databases), `PG_EVICT_WAIT_MINUTES`, `PG_RESTART_WAIT_MINUTES`. telegram-trigger holds
`RAILWAY_PG_RESTART_SERVICE_INSTANCE_ID` (the Run Now target) and `RAILWAY_PG_RESTART_SERVICE_ID` (to read the schedule).

## Changing it

- Code: `apps/postgres-memory-cron/deploy.sh` (CLI upload; a push to `main` deploys nothing here). A cron service does
  not run on deploy, and a variable reaches it only through a new upload, not a redeploy (ERRORS M229).
- Schedule: `EVICT_SCHEDULE` in `scripts/restart_postgres.py`, `railway.json` and `.railway/railway.ts` together
  (`scripts/tests/test_restart_postgres.py` fails when they differ), then set the service's cronSchedule itself
  (Railway MCP `update-service` or the dashboard) and read it back: an upload does not change it (2026-12-13, the
  upload `165ce66e` kept `45 2,13 * * *` until the service setting was changed).
- Mode: `railway variable set PG_RESTART_MODE=apply -s postgres-memory-cron --skip-deploys`, then `deploy.sh`.
