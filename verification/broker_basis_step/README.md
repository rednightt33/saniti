# Broker basis step (check C1207, finding C1207-B01, 2026-12-07)

The finding as the checker wrote it (`C1207-B.json`): PBSA's Nego rows of the Leaderboard dated 2025-11-17 to 2026-08-31
carry a price about twice the published close and a premium of +67 % to +167 % (median +107.5 %). Feature 05's Regular
VWAP / close of PBSA is 1.96-2.06 on every date to 2026-08-31 and 0.98-1.02 from 2026-09-01; the split's ex date is
2026-10-14 (1:2). The publisher measured the broker basis only within 21 days of the ex date
(`publisher.py BASIS_WINDOW_DAYS`), saw one basis there, and decided `same`.

## Cause and class

- Cause: `apps/terminal-publisher/publisher.py` `broker_basis` (before this change) read the sessions of
  `ex - 21 days .. ex + 21 days` only and assumed the broker lots change basis on the ex date. Stockbit restates splits
  and bonus shares in every row it serves after the action; PBSA's broker range 2026-09-01..2026-10-23 was downloaded
  again after the split (ERRORS M450), the older rows were not, so the lots change basis 30 sessions before the ex date.
- Class: a basis change of the broker data on a session other than the ex date, for every reader of the basis decisions:
  the Leaderboard's Nego/Cash price and premium (`leaderboard.py priced`), Broker P&L (`feature_09_positions` through
  `Feature_09_Broker_Basis`, the page's `model.ts factorAt`, the broker-pnl-worker), the Backtest (`datafile.ts
  onPriceBasis`, `backtest-worker basis.ts`, `grammar.ts pointInTime`), the Screener (`universe.ts flowBasisDates`, the
  actions file's basis) and the daily Telegram report (`basis_attention`).

## Fix

`publisher.py broker_step` finds the session from the data: for a decided split, reverse split, bonus share or stock
dividend whose factor a single session shows (at least 10 %), the session that best splits the Regular VWAP / close of
the sessions from the previous price action's ex date (at most 730 days back) into the old basis (level x factor)
before it and the new one from it, confirmed by the window rule (3 sessions within 21 days on each side, the jump of
the medians within 4 % of the factor and nearer to it than to 1, and 80 % of the sessions on each side on their side).
A step before the ex date becomes a basis row of its own, keyed on the step (status `terms`, the action's factor and
`decided`, `step_of` the ex date); the action's row reads `same`. Every reader applies a `terms` row's factor to the
dates before its `ex`, so none of them changes; the readers that match rows with actions by (ex, type) skip it
(`basis_step_of`). The Screener gets the step in the actions file's new additive column `basis_step` and marks a lots
cell across it. Rights issues are not searched (Stockbit never restates them). `BASIS_DAYS_SQL` reads through the
primary key (same rows and values; dev: COCO's window 10.7 s -> 0.48 s, PBSA's 730 days 13,619 rows 124 ms, BBRI's
45,032 rows 1.9 s cold).

## Measured on dev (read-only, 2026-12-07)

`measure.py series 2025-01-01 2027-01-01` and `series 2021-01-01 2025-01-01` (splits and bonus shares only), then
`measure.py compare 33d35cf6 2026-11-09 ...`: 125 tickers with broker data, 235 price actions; the only decision that
changes is PBSA's: a step row `2026-09-01 STOCK_SPLIT 2.0 terms` (observed 2.0004, 13 sessions before, 16 from it,
decided 2026-11-04, step_of 2026-10-14) beside the unchanged `2026-10-14 same`. No other split, reverse split or bonus
share since 2021 has a step away from its ex date (PDPP 2023-11-27 shows 2 old-looking sessions 381 days before: not a
step, refused by the rule). Rights issues: the ratio before every ex date equals the window's (no restated range).
PSSI (bonus 30:1, ex 2026-11-06, still pending) has its lots restated from 2026-11-04, but its factor (1.033) is under
the 10 % a single session can show: the window rule decides it, as before.

PBSA is a recent action (within 60 days of the broker date), so the next daily publisher run measures it again with
the new rule; no events format change and no full republication are needed.

## What changes in published figures (PBSA only)

- Leaderboard (`leaderboard-nonreg`, broker date 2026-11-09): 40 Nego rows before 2026-09-01 (Rp 255.4 bn): price / 2,
  lots x 2, premium from +34.8 %..+210.8 % (median +107.5 %) to -32.6 %..+55.4 % (median +3.75 %); 2026-07-22: price
  695 -> 347.5 against the close 402.5, +72.67 % -> -13.66 %.
- Broker P&L (`measure.py pnl PBSA 2026-09-01 2 2026-11-09`, `pnl_effect_20261207.json`; the replica equals the stored
  rows): YTD 50 of 95 broker-sides change, held lots 1,940,166 -> 3,263,841, average cost Rp 802.64 -> 547.09, XA-D
  changes status; 6M 16 of 69, 1,121,907 -> 1,531,503 lots, Rp 464.32 -> 365.37; 3M 10 of 63, 793,025 -> 805,537 lots,
  Rp 334.57 -> 333.56, YB-D changes status; 1M and 20D unchanged. Custom ranges that start before 2026-09-01 change the
  same way.
- Backtest: PBSA's Flow values that read broker lots or prices of sessions before 2026-09-01 are on the price basis
  (lots x 2); the per-day guard no longer marks those sessions, and a window across 2026-09-01 is marked until
  2026-11-04 (its decision). No other stock.
- Screener: PBSA's lots cells across 2026-09-01 inside the broker window carry FLOW_BASIS_IN_LOOKBACK.

## Database

No schema or data change: the step row fits `Feature_09_Broker_Basis` (primary key ticker, ex_date, event_type) and
`refresh_feature_09` stores it as given. Migration `20261207_021_feature_09_broker_basis_step.sql` updates the catalog
text only (table comment, Table_Catalog definition and grain, Column_Catalog and Feature_Catalog of `ex_date` and
`decided`). Rehearsed locally: `verification/broker_pnl/db/rehearsal/rehearse.py <admin url> --no-oracle` (builds
`bp_rehearsal` with 20261206_001), then `rehearse_step.py <bp_rehearsal url>`: VERDICT PASS (catalog texts, a second
application refused, the step row through `refresh_feature_09`, `feature_09_positions` scales the lots before the step
only). Dev: DRYRUN with `scripts/onboarding/migration_job.py` and `params_dryrun.json`, then APPLY (the lead agent).
Order: the migration may go before or after the publisher; it changes no reader.

## Not covered

- A step older than 730 days before the ex date, or two steps of one action (an old range in the middle), is not found.
- A factor under 10 % (PSSI) is decided by the window of the ex date only.
- The Terminal's own Flow chart (it reads the lots as traded; user: "Terminal jangan disentuh").
