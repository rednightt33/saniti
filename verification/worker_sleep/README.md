# Workers that are seldom used: stages 2 and 3, built and not installed (EXEC UD1183, 2027-01-02)

Stage 1 (the new Screener's engine on the beta) is installed. The two others wait for the user's go, each for itself. Their code is here as patches and not in the folders it changes, for a push to `main` that held it would
deploy `feature-01-worker`, `feature-04-worker` and `telegram-trigger` (they follow `main`).

| Patch | What | Tests, by its author only |
|---|---|---|
| `0001` | Stage 2: `feature-01-worker` and `feature-04-worker` take `--until-idle 20`, a run that ends when nothing was done for 20 minutes; the Telegram buttons that fill their queue start them | 3 of 3, 15 of 15, 21 of 21 |
| `0002` to `0004` | Stage 3: `idx-redis-worker` closes its connections outside the exchange's hours, all but one, and says in its log what its billed memory is made of | 72 of 72 |

To take them up: `git am verification/worker_sleep/000*.patch` on the newest `main`, the tests again, this folder removed in the same commit.

**Installing stage 2** (each step with the user's go): the push to `main` deploys the three services as they run now; then, in Railway, the start command `python worker.py --until-idle 20`, the cron `0 0,10,11,23 * * *` and the restart policy
NEVER on both workers, and `RAILWAY_FEATURE_WORKER_INSTANCE_IDS` on `telegram-trigger`; `.railway/railway.ts` with it. Working means: the next evening both queues are empty by 18:30 WIB, the sector figures have the day, the services have ended,
and a Retry pressed at another hour is done within minutes. Back: the start command without the option, no cron, ALWAYS.

**Stage 3 saves little** (measured with 56 encrypted connections): some 20 MB of the 206 to 250 that Railway bills, about $0.15 a month, and at most $0.25 of processor. What the other 130 MB are is not known; the line in the log would tell.
