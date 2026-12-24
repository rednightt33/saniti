-- EXEC-STOCKBIT-DAILY-SPEED B3, UD270 (the user 2026-12-15: "Setuju UD269 sampai 272"; the condition "kita tidak mau
-- mengorbankan kualitas data karena kecepatan"): the INDEX steps (IHSG and the 76 entities of Feature_Index_Entity) take
-- their warm-up window from stored rows instead of re-aggregating 18 months of IDX_Broker_Summary on every round.
--
-- Root cause (verification/stockbit_daily_speed/REPORT.md section 2.2): scripts/backfill_index_features.py stage_raw and
-- scripts/backfill_index_entities.py read_months re-stage the raw rows from the 330th session before the first date to
-- write: 253 s of IHSG's 309 s and about 22 of the entities' 41 minutes in the round of 2026-12-13.
-- Fix: the broker rows of the warm-up come from the stored Feature_05_..._INDEX rows; the rows Feature 06 needs (one row
-- per entity, date, board and investor type, with the frequency coverage counts and the strict frequency sums that
-- Feature_05_..._INDEX does not hold since 20261025_001) are kept here. Raw rows are staged from the first date to
-- write only.
--
-- index_stage.collapsed: what backfill_index_entities.READ writes into its session table hist6 (and the same sums over
--   brokers of backfill_index_features.stage_raw's bulk5 for IHSG), per entity and date. Written by the scripts after
--   the entity's feature rows of the same run were written and read back.
-- index_stage.staged_date: one row per entity and market date the scripts staged from raw: the date's
--   broker_summary_date_quality.checked_at as read in the staging snapshot (every write statement on IDX_Broker_Summary
--   stamps it, triggers idx_broker_summary_remark_insert/update/delete), and the newest member-history record visible
--   then. A warm-up date is taken from storage only while its stamp still equals the stored one; a member period
--   recorded after a date was staged, covering that date and a symbol with raw rows on it, forces the entity's full
--   re-stage (UD270). A window not covered by these rows is staged from raw as before, which fills them: no backfill.
--
-- Internal state of the round, not a data table for the AI or the pages: its own schema (as shadow), no catalog rows.
-- Expand-only: nothing existing is changed; the scripts run their raw path while these tables are missing.
BEGIN;
SET LOCAL lock_timeout = '5s';

DO $preflight$
BEGIN
    IF to_regclass('public."Feature_Index_Entity"') IS NULL OR to_regclass('public.broker_summary_date_quality') IS NULL THEN
        RAISE EXCEPTION 'Feature_Index_Entity or broker_summary_date_quality is missing';
    END IF;
    IF to_regclass('index_stage.collapsed') IS NOT NULL OR to_regclass('index_stage.staged_date') IS NOT NULL THEN
        RAISE EXCEPTION 'index_stage already exists';
    END IF;
END
$preflight$;

CREATE SCHEMA IF NOT EXISTS index_stage;
COMMENT ON SCHEMA index_stage IS
    'EXEC-STOCKBIT-DAILY-SPEED UD270: state of the INDEX steps of the stockbit-updater round (scripts/backfill_index_features.py, scripts/backfill_index_entities.py). Not exposed to the AI or the pages; emptying it only makes the next round stage from raw again.';

CREATE TABLE index_stage.collapsed (
    ticker text NOT NULL,
    trade_date date NOT NULL,
    market_board text NOT NULL,
    investor_type text NOT NULL,
    buy_value numeric NOT NULL,
    sell_value numeric NOT NULL,
    net_value numeric NOT NULL,
    buy_lots numeric NOT NULL,
    sell_lots numeric NOT NULL,
    net_lots numeric NOT NULL,
    buy_freq bigint,
    sell_freq bigint,
    source_balance_gap boolean NOT NULL,
    frequency_source_rows bigint NOT NULL,
    buy_freq_known_rows bigint NOT NULL,
    sell_freq_known_rows bigint NOT NULL,
    buy_freq_missing_rows bigint NOT NULL,
    sell_freq_missing_rows bigint NOT NULL,
    strict_buy_freq bigint,
    strict_sell_freq bigint,
    collapsed_at timestamptz NOT NULL,
    PRIMARY KEY (ticker, trade_date, market_board, investor_type)
);
COMMENT ON TABLE index_stage.collapsed IS
    'Per INDEX entity, date, board and investor type: the sums over brokers of the entity''s member rows of IDX_Broker_Summary, the frequency coverage counts and the strict frequency sums (a broker row''s frequency only when every source row of it has one), as staged from raw. The warm-up input of Feature_06_Foreign_Domestic_INDEX. Valid for a date only while index_stage.staged_date holds the date with the current raw stamp.';

CREATE TABLE index_stage.staged_date (
    ticker text NOT NULL,
    trade_date date NOT NULL,
    source_checked_at timestamptz,
    member_mark timestamptz,
    staged_at timestamptz NOT NULL,
    PRIMARY KEY (ticker, trade_date)
);
COMMENT ON TABLE index_stage.staged_date IS
    'Per INDEX entity and market date staged from IDX_Broker_Summary: source_checked_at = broker_summary_date_quality.checked_at of the date in the staging snapshot (NULL: the date had no quality row), member_mark = the newest recorded_from/recorded_to of Stock_List_Member_History and IDX_Stock_Universe_History visible in that snapshot, staged_at = when. A date without a row, or whose source_checked_at differs from the current stamp, is not taken from storage.';

DO $grant$
BEGIN
    IF EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'pgweb_reader') THEN
        GRANT USAGE ON SCHEMA index_stage TO pgweb_reader;
        GRANT SELECT ON index_stage.collapsed, index_stage.staged_date TO pgweb_reader;
    END IF;
END
$grant$;

DO $check$
BEGIN
    IF (SELECT count(*) FROM pg_attribute WHERE attrelid = 'index_stage.collapsed'::regclass AND attnum > 0 AND NOT attisdropped) <> 21
       OR (SELECT count(*) FROM pg_attribute WHERE attrelid = 'index_stage.staged_date'::regclass AND attnum > 0 AND NOT attisdropped) <> 5 THEN
        RAISE EXCEPTION 'index_stage tables do not have the expected columns';
    END IF;
END
$check$;
COMMIT;
