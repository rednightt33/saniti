"""EXEC-MCAP M2 check (the user 2026-12-14: "1A 2A 3A 4A Jalankan."): the branch's price_update.py in --dry-run on dev:
the candles and the market step of the latest completed session, nothing written (no price, no monitoring, no
Telegram, no publish lock). Its dry_run_completed line carries market_step (the reasons per stock) and its log the
market_step event. Run after the daily cron has finished (the run lock: a dry run during the cron reports busy)."""
import sys

import price_update

sys.argv = ["price_update.py", "--mode", "manual", "--dry-run"]
raise SystemExit(price_update.main())
