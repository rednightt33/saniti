# Telegram Monitor

The service listens on Railway private IPv6 networking. Telegram messages put
one blank line between the status summary, the job's `Triggered at` / `Finished
at` timestamps in Asia/Jakarta, and any `Missing:` ticker list.

Event-driven Railway service that sends Telegram notifications after a data job
commits its monitoring rows. It does not poll the database and has no cron
schedule. The IDX DAILY and RECOVERY jobs call `POST /notify` with their shared
`execution_id`; duplicate calls are suppressed by `Telegram_Notification_Log`.

The endpoint also accepts `Monitoring_Fixed_Income` and `Monitoring_Feature04`.
Fixed-income messages report expected, queried, updated, and missing ticker/metric series.
Feature04 sends one compact final message with eligible, successful, failed, and blocked
ticker counts. It shows at most ten failed ticker/column details and links back to the
failure-only retry menu. Scheduled DAILY and RECOVERY executions for the same market and
trade date share one logical delivery key; a later result edits that message. Manual and
ad-hoc executions keep their execution-level delivery key. A retry completion edits the
acknowledgement created by `telegram-trigger` instead of sending a second message. For an
automatic price run, the price delivery sets `Monitoring_Feature04.price_notification_sent_at`;
the Feature04 worker dispatches its durable outbox only after that gate is set.
The gate includes `source_monitor_table`, so independent equity and fixed-income cron
executions cannot acknowledge each other accidentally.

`Terminal_Broker_Freshness` (EXEC-TERMINAL-FRESH, user 2026-10-27) is asked by terminal-publisher after its
evening run (19:00 WIB) when broker data lags the prices. The service reads the gap itself from the tables
(Feature 05 last `trade_date`, final daily price dates after it), not from the request; nothing is sent or
logged when nothing lags, and the `execution_id` `terminal-YYYY-MM-DD` keeps it to one message a day.

`Terminal_Publisher_Health` (EXEC-PUBLISHER-SPEED, user 2026-10-29, ERRORS M303) is asked by terminal-publisher when a
publication fails, is still running after 30 minutes, is published without one of its cross-sectional or reference
files, or is missing at the check tick 30 minutes after a run time. These facts exist only in the publisher, so they
come in the request's `details`, and `parse_publisher_health` accepts them only in fixed shapes (status, run time,
stage, error class, minutes, last publication time, file names; never free text). The `execution_id`
`terminal-publish-YYYY-MM-DD-HHMM` (`-slow`, `-partial`; `manual-` for a manual run) keeps it to one message per run
time and kind; a failed run and its missing publication share one id, so only the first is sent.

`Broker_Basis_Report` (EXEC-BACKTEST-REVAMP P9.4, user 2026-11-16: "opsi A", the daily report in the log and on
Telegram) is asked by terminal-publisher's daily run when a corporate action of the last 60 days needs attention: a
published price history not pulled again after it, or a broker basis that matches neither its terms nor 1 (unresolved).
A pending action (its 21 days after the ex date not passed yet; user 2026-11-16 "A") is not listed: every new action is
pending for its window. Only the publisher measures it, so the list comes in the request's `details`, and
`parse_broker_basis` accepts it only in a fixed shape (date, total, at most 30 items of ticker, ex date, action type,
status and price state; never free text). The `execution_id` `broker-basis-YYYY-MM-DD-<digest>` carries a digest of the
list, so the same list is sent once and a changed one the same day again (Stage C2); a long list is split into messages
under Telegram's limit. The message points to `UPDATE_TABLE.md` part C.

`Fixed_Income_Consensus_Check` (EXEC-FI-DATE B, user go 2026-11-01, ERRORS M324) is the weekly fixed-income consensus
check (`apps/fixed-income-price-cron/consensus_check.py`): every series compared with three fresh source pulls, report
only. Its counts come in the request's `details`, and `parse_consensus_report` accepts them only in fixed shapes
(market, counts per kind, series codes, dates, error class; never free text). The `execution_id`
`fi-consensus-[manual-]MARKET-YYYY-MM-DD-HHMM` keeps it to one message per run; every report is sent, a clean one
included.

`Screener_Table_Health` (EXEC-SCREENER-SIMPLE, ERRORS M1257) is asked by the beta's edge-bff (`app/table_health.py`), which
reads the new Screener's service every five minutes, the beta's copy and the live site's own (ERRORS M1659): its calculation
failing or behind, the service away for a quarter of an hour, today's prices not in it after 20:00 WIB of a day the exchange was
open (once a day), and normal again. `parse_screener_table_health` accepts it only in a fixed shape (event, site, time, the day of the
prices in use, counts and minutes). It is opened by edge-bff's own secret, as `Alert_Worker_Health`.

`Audit_Queue_Health` (EXEC-M334-ALERT, user go 2026-11-02, ERRORS M334) is asked by the three audit archive queues
(market-audit-store, market-python-sandbox, market-sql-governor; their `app/queue_alarm.py`): a queue stuck longer than
its limit, items that stopped retrying, and the recovery. Only they see their queues, so the facts come in the request's
`details`, and `parse_audit_queue` accepts them only in fixed shapes (service, status, counts, minutes, error class;
never free text). The `execution_id` `audit-queue-<service>-<stuck|gaveup|recovered>-YYYY-MM-DD` keeps it to one
message per service, kind and day.

`Postgres_Restart` (EXEC-PG-RESTART-CRON, user go 2026-11-03) is asked by `postgres-memory-cron`
(`scripts/restart_postgres.py --cron`): since EXEC-PG-EVICT (user go 2026-12-12) mostly the cache dropped without a
restart (`action` "evict": evicted, refused, failed, check), and for the Telegram button a restart (manual, started,
success, failed, refused, check; it waits for running jobs, ERRORS M443). A report without `action` or with `times_wib`
is the older cron's restart. `parse_postgres_restart` accepts only fixed shapes (kind, event, mode, switch, action,
times, memory, seconds, milliseconds, HTTP code, reason codes; never free text). The `execution_id` `pg-restart-<kind>-YYYYMMDDTHHMM-<event>` keeps it to one message per
run and event; every report is sent, a success included.

`Asset_Price_Daily` (EXEC-ASSET-DOOR F3, the user 2026-12-24: "Go, cek manual") is asked by `asset-price-cron` once a day: coins updated,
new candles, failed, held and lost series, moves carried out, and the coins that stopped trading, each with the buttons
**Pindah** and **Biarkan** (answered through `telegram-trigger`). `parse_asset_daily` accepts only its fixed shape: at most 20 names per
list and 10 questions. It never starts the IDX publisher.

`Asset_Redis_Live` (EXEC-ASSET-DOOR F4, the user 2026-12-24: "Go, Redis terpisah") is asked by `asset-redis-worker` only when something is
wrong: no live price for 60 s (or an exchange with five coins or more for 15 minutes), its end, and a daily check (08:20 WIB) that
found Redis unlike the database. `parse_asset_live` accepts only its fixed shapes. A clean day sends nothing.

`Asset_Derivatives_Live` (EXEC-ASSET-DERIVATIVES, the user 2026-12-27: "Ok, setuju ini nanti sekalian") is asked by `asset-derivative-feed` when nothing came from
Binance for 2 minutes, no open interest or long/short from TradingView for 20, or nothing could be stored for 15, and by `asset-redis-worker` when that service gave no
heartbeat for 5 minutes; each once, and once more when it is back. `parse_asset_derivatives` accepts only its fixed shape.

`Asset_Publish` (EXEC-CRYPTO-PAGES, UD706, the user 2026-12-25: "Setuju semua usulan") is asked by `asset-publisher` only when its
hourly run is in trouble: `failed` (the run raised; the error's class name, since when, how many runs in a row; at most one
message in six hours), `late` (no run ended for three hours or more: it was left out or did not start), and `recovered` (it
ran again); and `prices_late` once a day when yesterday's daily candles of the coins have not come by 09:00 WIB, `prices_back` when
they have (UD964). `parse_asset_publish` accepts only its fixed shapes. A good run sends nothing. It never starts the IDX publisher.

`IDX_Redis_Check` (EXEC-IDX-REDIS-PILOT plan 1.6, the user 2026-12-10) is asked by `idx-redis-worker` after its daily
check at `IDX_CHECK_AT` (20:30 WIB): the session's closed live bars in Redis compared with the database, per timeframe
(5m, 15m, 1h, 4h, D). Only the worker sees Redis, so the counts come in the request's `details`, and `parse_redis_check`
accepts them only in fixed shapes (session date, run time, error class, the totals per timeframe, at most 25 items of
ticker, timeframe, kind, count and first time; never free text). The `execution_id` `idx-redis-check-YYYY-MM-DD` keeps the
scheduled check to one message per session, sent only for a session with a difference or a failed check; a manual run
(`--send`) is `idx-redis-check-manual-YYYY-MM-DD-HHMM` and sends every report.

`EDGE_Support` (EXEC-MU-ACCOUNTS Phase 4, the contact-support panel; the user, 2026-11-22: "Ada yang submit maka
langsung ke admin dan telegram") is asked by edge-bff after it keeps a support message (`apps/edge-bff/app/support.py`).
It is the one source with words a person typed, so it has its own secret: `TELEGRAM_SUPPORT_SECRET` opens this source
only, and `TELEGRAM_NOTIFY_SECRET` opens every other source and not this one (`secret_opens`; a request's body is read
only after one of them matched). `parse_edge_support` accepts only the fixed shape: the ticket's number (equal to the
`execution_id` `support-<number>`), the site, the issue type, the subject (one line, 1 to 120 characters, no hidden or
control character, by Unicode category), the sender's username, the plan key, the number of images (0 to 3) and the
admin page's https link to that ticket (or none). The description, the images and every address stay out: they are in
the admins' email and on the admin page. `Telegram_Notification_Log` keeps it to one message per ticket; edge-bff asks
again (at most 5 times within a day) until it is answered 200. If the support tables were ever made anew, their numbers
would start again at 1 and the log would take a new ticket for one already sent: rename the `execution_id` prefix then.

`EDGE_Account` (EXEC-SYNC-15DES step 5; the user, 2026-12-15: a registration tells the admins by Telegram and email) is
asked by edge-bff after it keeps a notice to the admins (`apps/edge-bff/app/notices.py`): a new verified account, or the
day's summary of registrations. It comes from the same service as `EDGE_Support`, so it is opened by the same secret:
`TELEGRAM_SUPPORT_SECRET` opens the sources of `EDGE_BFF_SOURCES`, `TELEGRAM_NOTIFY_SECRET` every other one
(`secret_opens`). `parse_edge_account` accepts only the fixed shape: the notice's number (equal to the `execution_id`
`account-<number>`), the site, the kind (`ACCOUNT_KINDS`), the username for a registration, the date and the counts for a
summary. No name, address or phone number is accepted or shown: they are in the admins' email. One message per notice
(`Telegram_Notification_Log`); edge-bff asks again (at most 5 times within a day) until it is answered 200.

`Alert_Worker_Health` (EXEC-ALERT-LINE-GAP step 7; the user, 2026-12-18: "waktu putaran di /health worker dan
peringatan Telegram bila melewati anggaran") is asked by the beta's edge-bff (`apps/edge-bff/app/alert_health.py`), which
reads the alert worker's `/health` every minute: `slow` when the worker's readings were over their budget three times in
a row, `live` when its live price source has failed for five minutes, `normal` when both are clear again after a warning.
It comes from edge-bff, so it is opened by the same secret as `EDGE_Support` (`EDGE_BFF_SOURCES`).
`parse_alert_worker_health` accepts only the fixed shape: the event and the site (equal to those in the `execution_id`
`alert-worker-<site>-<event>-YYYY-MM-DD-HHMMSS`, its time in WIB equal to `at`), the readings in a row over the budget,
the budget, the last reading's milliseconds, the number of alerts, whether the live source fails and when it last
answered; each event its own facts (a `slow` over its budget, a `live` failing, a `normal` with neither). One message
per id (`Telegram_Notification_Log`); edge-bff asks again (at most 5 times) until it is answered 200.

## Required Railway variables

- `DATABASE_URL`
- `TELEGRAM_BOT_TOKEN`
- `TELEGRAM_CHAT_ID`
- `TELEGRAM_NOTIFY_SECRET`
- `TELEGRAM_SUPPORT_SECRET` (optional; the secret edge-bff sends for `EDGE_Support`, different from
  `TELEGRAM_NOTIFY_SECRET`; unset: that source answers 401)
- `TELEGRAM_NOTIFY_SUCCESS` (optional, defaults to `true`)

Secrets must remain in Railway variables and must never be committed.
