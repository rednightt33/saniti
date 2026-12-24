# Telegram Trigger

Public, serverless Railway webhook that turns allowlisted Telegram commands into
Railway **Run Now** actions. It does not query TradingView and does not read price
monitoring results.

Commands:

- `/start` displays the two price controls and Feature04 status/retry entry.
- `/run_price` or **Run IDX Price** invokes `idx-price-cron`.
- `/run_recovery` or **Run IDX Recovery** invokes `idx-price-recovery-cron`.
- `/feature4`, `/feature04`, or **Feature04 Status / Retry** lists only actual failed or
  blocked ticker/column states. A full-ticker button replays the failed script for that
  ticker; a column button expands to the mandatory dependency bundle. Healthy work and
  expected warmup/formula NULLs cannot be retried through this menu.

- `/restart_postgres` or **Restart Postgres** invokes `postgres-memory-cron` (EXEC-PG-RESTART-CRON, EXEC-PG-EVICT): a
  manual Postgres restart behind that service's guards; it waits up to 60 minutes until no job runs (ERRORS M443); its
  result comes from telegram-monitor. The button is answered "not configured" until
  `RAILWAY_PG_RESTART_SERVICE_INSTANCE_ID` is set.
- **Postgres memori: status / auto ON-OFF** (`/pg_restart_status`, `/pg_auto_on`, `/pg_auto_off`) shows the switch,
  the schedule (every 30 minutes), Postgres's start time and the last reports, and turns the automatic cache drop on or
  off (EXEC-PG-EVICT: no scheduled restart any more). A switch is a
  `PG_AUTO_ON`/`PG_AUTO_OFF` row in `Telegram_Command_Log` (target `postgres-memory-cron:auto`, so it never blocks a
  restart through the cooldown); it never restarts anything itself.

Security and duplicate handling:

- Only `TELEGRAM_ALLOWED_CHAT_ID` is accepted.
- Telegram's webhook secret header must match `TELEGRAM_WEBHOOK_SECRET`.
- Service IDs are fixed environment variables; user input can never name an arbitrary Railway service.
- `Telegram_Command_Log.telegram_update_id` prevents Telegram webhook retries from starting a second job.
- A per-service cooldown blocks rapid distinct clicks while a recent Run Now request may still be active.
- Feature04 retry requests are inserted atomically in PostgreSQL and wake the always-on
  worker; they do not invoke Railway Run Now. `feature04_request_id` links the Telegram
  command audit to the retry execution. The bot stores the acknowledgement's Telegram
  message ID, and `telegram-monitor` edits that same message with the terminal result.
- A retry always starts at the oldest of the latest configured five final market sessions.
  It uses the compatible checkpoint immediately before that date; it never replays the
  ticker from its first historical observation.
- Feature04 failure rows and retry callbacks include `asset_type` (`equity` or `bonds`).
  PostgreSQL independently resolves universe membership before accepting a retry; the
  callback label is not trusted as classification and no ticker roster is hardcoded.

Required Railway variables:

- `DATABASE_URL`
- `ASSET_DATABASE_URL` (optional): Postgres-Assets with the login `asset_decider_login`, for the buttons `asset:move:<id>` and
  `asset:keep:<id>` under the daily crypto report (EXEC-ASSET-DOOR F3). The answer goes into `asset_silence`; the next run of
  `asset-price-cron` carries it out.
- `TELEGRAM_BOT_TOKEN`
- `TELEGRAM_ALLOWED_CHAT_ID`
- `TELEGRAM_WEBHOOK_SECRET`
- `RAILWAY_PROJECT_TOKEN`
- `RAILWAY_DAILY_SERVICE_INSTANCE_ID`
- `RAILWAY_RECOVERY_SERVICE_INSTANCE_ID`
- `RAILWAY_PG_RESTART_SERVICE_INSTANCE_ID`, `RAILWAY_PG_RESTART_SERVICE_ID` (optional; the Postgres restart controls)
- `COMMAND_COOLDOWN_SECONDS` (optional; defaults to 900)

`RAILWAY_PROJECT_TOKEN`, the bot token, and webhook secret must remain Railway secrets.
