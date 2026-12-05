# EXEC-BROKER-PNL P1: local rehearsal of migration 20261206_001 (2026-12-05)

Nothing here ran on the dev database. The dev jobs (read-only probe, DRYRUNs, APPLY, the first refresh) are recorded
in `DATABASE_CHANGELOG.md` (EXEC-BROKER-PNL P1) with their ids.

## Setup
- PostgreSQL 16 (a disposable local cluster), database `bp_rehearsal` (dropped and created by the script).
- Table definitions read from dev: `verification/sector_analysis/db/rehearsal/dev_ddl.sql` (the price table,
  `IDX_Stock_Universe`, `Feature_Index_Entity`, the three catalog tables with their triggers) and `rehearsal/f05_ddl.sql`
  (Feature 05 as `DATABASE_SCHEMA.md` describes it, its primary key and trade_date index; `Monitoring_Stockbit_Update`).
  Roles `terminal_market_reader`, `pgweb_reader`, `market_ai_sql_reader` (NOLOGIN), `terminal_publisher_login` (LOGIN,
  member of terminal_market_reader, `default_transaction_read_only = on` as on dev).
- Synthetic data (seeded, `rehearsal/rehearse.py` docstring): 262 weekday sessions ending Mon 2026-11-09 with one
  weekday without any row (a holiday), 10 common stocks and a warrant, 12 brokers x D/F, Regular rows with net buys, net
  sells and n = 0 rows, Nego rows; a rights issue decided `terms` (factor 1.25), a split decided `same`, a pending and an
  unresolved action, the same action listed twice; a stock listed inside the 3M window, a suspended stock, a side with
  only n = 0 rows and a side trading only before the 20D window; HAND and HNDB, computed by hand.
- The oracle: the prototype's own `compute()` (`oracle.js`: `verification/broker_pnl/prototype/edge-broker-pnl-final.html`
  in Chromium with `?data=external`, the same rows loaded through `EdgeBrokerPnl.load` as a contract v1.0 snapshot with
  the lots and prices on the published prices' basis, every period and filter set through `setContext`).

## Results (`rehearsal/rehearse_output.txt`, VERDICT PASS, 33 checks; migration sha256 4054a5f8…, the one applied on dev)

| Check | Result |
|---|---|
| Migration | applied; its own checks passed (73 columns catalogued, 73 active Feature definitions, 4 Table_Catalog rows, the grants) |
| A second application | refused: "a Feature_09_Broker_* table already exists" |
| Sessions | the broker dates; the holiday is not one |
| The refresh as `terminal_publisher_login` | refused in a read-only transaction ("cannot execute DELETE in a read-only transaction"); runs in a READ WRITE transaction; the login cannot write a table directly |
| A date that is not a broker date | refused: "not a broker date" |
| The basis | 6 actions stored; the duplicate keeps its worst status (unresolved, factor 1); pending has no decided date |
| Preset starts | 20D 2026-10-13, 1M 2026-10-12, 3M 2026-08-13, 6M 2026-05-15, YTD 2026-01-01 (the synthetic calendar) |
| Universe and rows | a warrant has no rows; a side with only n = 0 rows, or trading only before the period, has no row |
| Hand case HAND XX-D (buy 10 @ 100, buy 30 @ 120, sell 50 @ 130: 10 beyond the lots held, buy 20 @ 110, sell 20 @ 105: sold out) | inv 0, avg 0, buy 60 lots Rp 680,000, sell 70 lots Rp 860,000, realized Rp 50,000, rally buy Rp 680,000, dip sell Rp 860,000, behaviour dipsell, net −Rp 180,000, flat; day values [100,000, 360,000, −650,000, 220,000, −210,000] |
| Hand case HNDB YY-F (rights issue `terms` factor 2, ex on the 3rd session: raw 10 @ 200 = 20 @ 100, raw 4 @ 250 = 8 @ 125, then 8 @ 90 on the ex date) | inv 20, avg 96, realized Rp 20,000, close 90: underwater, unrealized −Rp 12,000, behaviour rallyadd |
| Hand case stock days | price change 90 / 95 − 1, traded value Rp 735,500 (the n = 0 row's Rp 55,500 included, Nego left out), the five daily returns, the close before the range (95) and the close of every session [100, 110, 105, 108, 90] |
| A suspension (SUSP) | every session has a close (the last one before the suspension carried over), no return and no traded value on the suspended sessions |
| Grants | the reader aggregates and walks a Custom range but cannot refresh; the AI reader cannot read the tables |
| feature_09_aggregate without a pick | equals the stored Stock rows (45 period x investor x show combinations; within 1e-12: the daily sums are hashed) |
| A broker code | picks both of its sides (`B02` = `B02-D` + `B02-F`); an unknown period is refused with the list of periods |
| The publisher module (`apps/terminal-publisher/broker_pnl.py`), every statement as `terminal_publisher_login` | stamp, refresh, 11 files; the 3M stocks and sides files hold the tables' rows; meta periods in preset order |
| terminal-api's queries (`app/store.py` broker_pnl_aggregate, broker_pnl_custom) as the reader with search_path `terminal, pg_catalog` | a pick of B01 + B03-F, dipadd, underwater: 5 stocks; a Custom range of 5 sessions: 164 sides, 10 stocks |
| The aggregate answer (CONTRACT 5.1) | the stocks file's columns in its order (investor_key and show_key the request's, then `sides`), every figure as feature_09_aggregate's within the file's rounding |
| The Custom answer (CONTRACT 5.1) over the whole synthetic range (262 sessions) | 195 broker-sides: the sides file's columns plus one net value per session, equal to feature_09_positions' sparse day values (0 on the other sessions; PostgreSQL rounds a half away from 0, so within 0.5 rupiah); per stock the close before the range, the closes and traded values per session, equal to feature_09_stock_days |
| A Custom range past its sessions | refused before the walk (TooLong, a bound of 100 in the test), with the earliest `from` that fits with the same `to` |
| A Custom answer past its byte limit | stopped after 65 broker-sides (a 120 kB limit in the test), TooLarge raised with the sessions; the connection answers the next statement (the stream's query was cancelled) |
| **The prototype's compute() against the SQL** | **920 broker-sides** (5 presets and a Custom range of 50 sessions) **equal to the bit** on lots held, average cost, realized, unrealized, buy and sell lots, the four buckets, status and behaviour (buy value within 1e-12); **445 per-stock rows over 76 period x filter combinations** (investor x show, the four behaviours, two broker picks, one with Foreign + underwater + dipadd) within 1e-9 on every figure: n_uw, n_pf, losses, costs, gains, realized, nearest cost, D/F split, group net lots, net value, held lots and cost, unrealized, up share, Corr., price change, close, Net / value; the stocks the prototype shows are those the visibility rule shows |
| A stock listed inside the period (NEWL) | the prototype skips it (no close before the period); SQL keeps it with price change null |

`scripts/audit_feature_catalog_semantics.py` on the rehearsal database after the refresh: PASS (73 active, 73
CALCULATION_VERIFIED, 0 incomplete, coverage 7/25/11/30 definitions for 7/25/11/30 physical columns).

The per-stock figures function was first written as one SQL statement; in the DRYRUN on dev (job `a9575c67`, the tables
created and filled inside the rolled-back transaction, so without statistics) its plan for a 3-broker pick took 88 s
(16.3 M buffer hits) and for one behaviour over YTD 654 s: every step was estimated at one row, so the Corr. step ran
again for each of the 849 stocks (`loops=849`). It is now PL/pgSQL with every step materialized and joined on equal keys
(a side's keys come from LATERAL VALUES), without JIT and without nested loops but the LATERAL ones, and
refresh_feature_09 runs ANALYZE on the Position and Series rows before it computes the Stock rows. Locally, at dev's size
(850 stocks x 64 sides x 63 sessions): 0.6-0.9 s for a pick, 1.1-1.6 s for a behaviour, 6-7 s for the nine default
combinations of a period in the refresh.

The DRYRUN of that version on dev (job `855c1cf2`) showed one step still rescanned: Corr.'s sums were a merge join of the
group's daily values with the stock's daily values, rescanned per stock (31 M rows read). The step is now two
aggregates joined on (ticker, investor_key, show_key) once: the stock's sums over its sessions (n, Σx, Σx²) and the
group's (Σy, Σy², Σxy, the up sessions). Locally at dev's size after that change (2026-12-05): 0.57 s for a pick, 1.08 s
for a behaviour, 5.6 s for the nine default combinations.

## Rerun
```
python verification/broker_pnl/db/rehearsal/rehearse.py "postgresql://postgres@127.0.0.1:<port>/postgres"
```
(Python with psycopg and psycopg_pool, as terminal-api's venv; Node with Playwright and Chromium for the oracle, or
`--no-oracle`.)
