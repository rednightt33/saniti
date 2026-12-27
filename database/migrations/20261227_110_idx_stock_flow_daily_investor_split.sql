-- EXEC-STOCKBIT-FLOW F5 (the user 2026-12-27: "Oke, coba siapkan tabelnya ya. Yang saya remark ini juga dimasukkan ke dalam
-- tabel. kalau bisa dijadikan satu table existing saja", the remark being the passive side, "yang antre lalu dimakan pihak
-- lain"): the foreign and domestic split of the trade flow, aggressive and passive, in the table that holds the total.
-- Twelve stored and twelve computed columns; prepared, applied only with the user's go (register UD821).
--
-- One table, not two: the split has the total's grain and key (ticker, trade_date, market_board), and domestic is total minus
-- foreign, so a second table would repeat the key and could drift from the total.
--   stored    foreign_buy_*, foreign_sell_* (the foreigner's order came last), foreign_passive_buy_*, foreign_passive_sell_*
--             (the foreigner's order waited): value, lots, freq. Source: Stockbit order-trade top-stock (foreign totals) minus
--             the raw trades of order-trade/running-trade (verification/stockbit_intraday_flow/pull_investor_flow.py).
--   computed  domestic_* of the same four, GENERATED ... VIRTUAL (PostgreSQL 18): no storage, no rewrite, never out of step.
--             Every trade has one buyer and one seller: the buyers of the aggressive sells are the passive buyers, so
--             domestic_passive_buy = sell - foreign_passive_buy, domestic_passive_sell = buy - foreign_passive_sell.
-- ERRORS_AND_SOLUTIONS.md Part A: grain and key unchanged. NULL = the split was not read for that row (A3.15), never 0; the
-- pulled dates are 2025-11-27 to 2026-12-23, and the daily step of the round (trade_flow_day.py) writes the total only, so a
-- later date has NULL until a split is loaded for it. A CHECK keeps a row's split whole or absent, another keeps each foreign
-- figure between 0 and the total's side. Value, lots and counts as traded; the auctions are inside, as in the total: there
-- "came last" is the later order, not a trade that took an offer.
-- ingestion_time stays the time of the total's columns: the publisher's stamps read it (apps/terminal-publisher/trade_flow.py),
-- so a load of the split republishes nothing; the split has its own investor_ingested_at.
-- No index: read with the total, by ticker and dates (primary key) or by date. No reader uses the columns yet.
-- Needs 20261225_110 first (it checks the catalog's 11 columns). Grants: the table's SELECT covers new columns.
-- Expand-only. Rollback (forward-only): DROP the two constraints and the 25 columns; DELETE their Column_Catalog rows.
BEGIN;
SET LOCAL lock_timeout = '10s';
SET LOCAL statement_timeout = '2min';

DO $preflight$
BEGIN
    IF current_setting('server_version_num')::int < 180000 THEN
        RAISE EXCEPTION 'virtual generated columns need PostgreSQL 18';
    END IF;
    IF EXISTS (SELECT 1 FROM information_schema.columns WHERE table_schema = 'public' AND table_name = 'IDX_Stock_Flow_Daily'
               AND column_name LIKE 'foreign%') THEN
        RAISE EXCEPTION 'the split is already in the table: reconcile before applying';
    END IF;
    IF (SELECT count(*) FROM public."Table_Catalog" WHERE table_schema = 'public' AND table_name = 'IDX_Stock_Flow_Daily'
          AND definition LIKE '%From 2023-09-01 to 2024-02-06 the source holds only part of the day%') <> 1 THEN
        RAISE EXCEPTION 'apply 20261225_110 first';
    END IF;
END $preflight$;

ALTER TABLE public."IDX_Stock_Flow_Daily"
    ADD COLUMN foreign_buy_value numeric,
    ADD COLUMN foreign_buy_lots numeric,
    ADD COLUMN foreign_buy_freq bigint,
    ADD COLUMN foreign_sell_value numeric,
    ADD COLUMN foreign_sell_lots numeric,
    ADD COLUMN foreign_sell_freq bigint,
    ADD COLUMN foreign_passive_buy_value numeric,
    ADD COLUMN foreign_passive_buy_lots numeric,
    ADD COLUMN foreign_passive_buy_freq bigint,
    ADD COLUMN foreign_passive_sell_value numeric,
    ADD COLUMN foreign_passive_sell_lots numeric,
    ADD COLUMN foreign_passive_sell_freq bigint,
    ADD COLUMN investor_ingested_at timestamptz;

ALTER TABLE public."IDX_Stock_Flow_Daily"
    ADD COLUMN domestic_buy_value numeric GENERATED ALWAYS AS (buy_value - foreign_buy_value) VIRTUAL,
    ADD COLUMN domestic_buy_lots numeric GENERATED ALWAYS AS (buy_lots - foreign_buy_lots) VIRTUAL,
    ADD COLUMN domestic_buy_freq bigint GENERATED ALWAYS AS (buy_freq - foreign_buy_freq) VIRTUAL,
    ADD COLUMN domestic_sell_value numeric GENERATED ALWAYS AS (sell_value - foreign_sell_value) VIRTUAL,
    ADD COLUMN domestic_sell_lots numeric GENERATED ALWAYS AS (sell_lots - foreign_sell_lots) VIRTUAL,
    ADD COLUMN domestic_sell_freq bigint GENERATED ALWAYS AS (sell_freq - foreign_sell_freq) VIRTUAL,
    ADD COLUMN domestic_passive_buy_value numeric GENERATED ALWAYS AS (sell_value - foreign_passive_buy_value) VIRTUAL,
    ADD COLUMN domestic_passive_buy_lots numeric GENERATED ALWAYS AS (sell_lots - foreign_passive_buy_lots) VIRTUAL,
    ADD COLUMN domestic_passive_buy_freq bigint GENERATED ALWAYS AS (sell_freq - foreign_passive_buy_freq) VIRTUAL,
    ADD COLUMN domestic_passive_sell_value numeric GENERATED ALWAYS AS (buy_value - foreign_passive_sell_value) VIRTUAL,
    ADD COLUMN domestic_passive_sell_lots numeric GENERATED ALWAYS AS (buy_lots - foreign_passive_sell_lots) VIRTUAL,
    ADD COLUMN domestic_passive_sell_freq bigint GENERATED ALWAYS AS (buy_freq - foreign_passive_sell_freq) VIRTUAL;

ALTER TABLE public."IDX_Stock_Flow_Daily"
    ADD CONSTRAINT "IDX_Stock_Flow_Daily_split_whole_or_absent" CHECK (num_nulls(foreign_buy_value, foreign_buy_lots, foreign_buy_freq, foreign_sell_value, foreign_sell_lots, foreign_sell_freq, foreign_passive_buy_value, foreign_passive_buy_lots, foreign_passive_buy_freq, foreign_passive_sell_value, foreign_passive_sell_lots, foreign_passive_sell_freq, investor_ingested_at) IN (0, 13)),
    ADD CONSTRAINT "IDX_Stock_Flow_Daily_split_within_total" CHECK (
        foreign_buy_value BETWEEN 0 AND buy_value
        AND foreign_buy_lots BETWEEN 0 AND buy_lots
        AND foreign_buy_freq BETWEEN 0 AND buy_freq
        AND foreign_sell_value BETWEEN 0 AND sell_value
        AND foreign_sell_lots BETWEEN 0 AND sell_lots
        AND foreign_sell_freq BETWEEN 0 AND sell_freq
        AND foreign_passive_buy_value BETWEEN 0 AND sell_value
        AND foreign_passive_buy_lots BETWEEN 0 AND sell_lots
        AND foreign_passive_buy_freq BETWEEN 0 AND sell_freq
        AND foreign_passive_sell_value BETWEEN 0 AND buy_value
        AND foreign_passive_sell_lots BETWEEN 0 AND buy_lots
        AND foreign_passive_sell_freq BETWEEN 0 AND buy_freq);

UPDATE public."Table_Catalog" SET
    definition = definition || ' From 2025-11-27 to 2026-12-23 each row also holds the split by investor type: foreign_* and domestic_* of the aggressive buys and sells, and of the passive ones (the orders that waited and were taken). The split is NULL where it was not read.',
    source_system = source_system || '; the split: GET /order-trade/running-trade beside it, 2025-11-27 to 2026-12-23',
    source_code_paths = source_code_paths || ARRAY['database/migrations/20261227_110_idx_stock_flow_daily_investor_split.sql',
        'verification/stockbit_intraday_flow/pull_investor_flow.py', 'verification/stockbit_intraday_flow/load_investor_flow.py']::text[],
    update_rule = update_rule || ' The split by investor type comes only from pulled files (load_investor_flow.py); the round does not write it.',
    updated_at = now()
WHERE table_schema = 'public' AND table_name = 'IDX_Stock_Flow_Daily';

UPDATE public."Column_Catalog" SET
    definition = 'Database time of the insert or the last update of the total''s columns; the split has investor_ingested_at.', updated_at = now()
WHERE table_schema = 'public' AND table_name = 'IDX_Stock_Flow_Daily' AND column_name = 'ingestion_time';

WITH d(column_name, definition, unit, source) AS (VALUES
 ('foreign_buy_value', 'Value of the foreign aggressive buys (HAKA): the buyer is foreign and the buy order came last.', 'IDR', 'Stockbit order-trade/top-stock minus order-trade/running-trade'),
 ('foreign_buy_lots', 'Lots (as traded on that day) of the foreign aggressive buys (HAKA): the buyer is foreign and the buy order came last.', 'lots', 'Stockbit order-trade/top-stock minus order-trade/running-trade'),
 ('foreign_buy_freq', 'Number of the foreign aggressive buys (HAKA): the buyer is foreign and the buy order came last.', 'trades', 'Stockbit order-trade/top-stock minus order-trade/running-trade'),
 ('foreign_sell_value', 'Value of the foreign aggressive sells (HAKI): the seller is foreign and the sell order came last.', 'IDR', 'Stockbit order-trade/top-stock minus order-trade/running-trade'),
 ('foreign_sell_lots', 'Lots (as traded on that day) of the foreign aggressive sells (HAKI): the seller is foreign and the sell order came last.', 'lots', 'Stockbit order-trade/top-stock minus order-trade/running-trade'),
 ('foreign_sell_freq', 'Number of the foreign aggressive sells (HAKI): the seller is foreign and the sell order came last.', 'trades', 'Stockbit order-trade/top-stock minus order-trade/running-trade'),
 ('foreign_passive_buy_value', 'Value of the foreign passive buys: the buyer is foreign and waited on the bid, the sell order came last.', 'IDR', 'Stockbit order-trade/running-trade'),
 ('foreign_passive_buy_lots', 'Lots (as traded on that day) of the foreign passive buys: the buyer is foreign and waited on the bid, the sell order came last.', 'lots', 'Stockbit order-trade/running-trade'),
 ('foreign_passive_buy_freq', 'Number of the foreign passive buys: the buyer is foreign and waited on the bid, the sell order came last.', 'trades', 'Stockbit order-trade/running-trade'),
 ('foreign_passive_sell_value', 'Value of the foreign passive sells: the seller is foreign and waited on the offer, the buy order came last.', 'IDR', 'Stockbit order-trade/running-trade'),
 ('foreign_passive_sell_lots', 'Lots (as traded on that day) of the foreign passive sells: the seller is foreign and waited on the offer, the buy order came last.', 'lots', 'Stockbit order-trade/running-trade'),
 ('foreign_passive_sell_freq', 'Number of the foreign passive sells: the seller is foreign and waited on the offer, the buy order came last.', 'trades', 'Stockbit order-trade/running-trade'),
 ('investor_ingested_at', 'Database time of the last write of the split.', 'timestamp', 'statement_timestamp() of the load'),
 ('domestic_buy_value', 'Value of the domestic aggressive buys (HAKA): the buyer is domestic and the buy order came last. Computed on read: buy_value - foreign_buy_value.', 'IDR', 'buy_value - foreign_buy_value'),
 ('domestic_buy_lots', 'Lots (as traded on that day) of the domestic aggressive buys (HAKA): the buyer is domestic and the buy order came last. Computed on read: buy_lots - foreign_buy_lots.', 'lots', 'buy_lots - foreign_buy_lots'),
 ('domestic_buy_freq', 'Number of the domestic aggressive buys (HAKA): the buyer is domestic and the buy order came last. Computed on read: buy_freq - foreign_buy_freq.', 'trades', 'buy_freq - foreign_buy_freq'),
 ('domestic_sell_value', 'Value of the domestic aggressive sells (HAKI): the seller is domestic and the sell order came last. Computed on read: sell_value - foreign_sell_value.', 'IDR', 'sell_value - foreign_sell_value'),
 ('domestic_sell_lots', 'Lots (as traded on that day) of the domestic aggressive sells (HAKI): the seller is domestic and the sell order came last. Computed on read: sell_lots - foreign_sell_lots.', 'lots', 'sell_lots - foreign_sell_lots'),
 ('domestic_sell_freq', 'Number of the domestic aggressive sells (HAKI): the seller is domestic and the sell order came last. Computed on read: sell_freq - foreign_sell_freq.', 'trades', 'sell_freq - foreign_sell_freq'),
 ('domestic_passive_buy_value', 'Value of the domestic passive buys: the buyer is domestic and waited on the bid, the sell order came last. Computed on read: sell_value - foreign_passive_buy_value.', 'IDR', 'sell_value - foreign_passive_buy_value'),
 ('domestic_passive_buy_lots', 'Lots (as traded on that day) of the domestic passive buys: the buyer is domestic and waited on the bid, the sell order came last. Computed on read: sell_lots - foreign_passive_buy_lots.', 'lots', 'sell_lots - foreign_passive_buy_lots'),
 ('domestic_passive_buy_freq', 'Number of the domestic passive buys: the buyer is domestic and waited on the bid, the sell order came last. Computed on read: sell_freq - foreign_passive_buy_freq.', 'trades', 'sell_freq - foreign_passive_buy_freq'),
 ('domestic_passive_sell_value', 'Value of the domestic passive sells: the seller is domestic and waited on the offer, the buy order came last. Computed on read: buy_value - foreign_passive_sell_value.', 'IDR', 'buy_value - foreign_passive_sell_value'),
 ('domestic_passive_sell_lots', 'Lots (as traded on that day) of the domestic passive sells: the seller is domestic and waited on the offer, the buy order came last. Computed on read: buy_lots - foreign_passive_sell_lots.', 'lots', 'buy_lots - foreign_passive_sell_lots'),
 ('domestic_passive_sell_freq', 'Number of the domestic passive sells: the seller is domestic and waited on the offer, the buy order came last. Computed on read: buy_freq - foreign_passive_sell_freq.', 'trades', 'buy_freq - foreign_passive_sell_freq'))
INSERT INTO public."Column_Catalog" (table_schema, table_name, column_name, ordinal_position, data_type, is_nullable,
    default_expression, is_primary_key, definition, source_column_or_expression, unit, null_rule, source_code_paths, documentation_status)
SELECT 'public', 'IDX_Stock_Flow_Daily', d.column_name, c.ordinal_position, c.data_type, c.is_nullable = 'YES', c.column_default, false,
       d.definition, d.source, d.unit, 'NULL when the split was not read for the row; 0 when no such trade.',
       ARRAY['database/migrations/20261227_110_idx_stock_flow_daily_investor_split.sql'], 'PARTIAL'
FROM d
JOIN information_schema.columns AS c ON c.table_schema = 'public' AND c.table_name = 'IDX_Stock_Flow_Daily' AND c.column_name = d.column_name;

DO $verify$
BEGIN
    IF (SELECT count(*) FROM public."Column_Catalog" WHERE table_schema = 'public' AND table_name = 'IDX_Stock_Flow_Daily') <> 36
       OR (SELECT count(*) FROM information_schema.columns WHERE table_schema = 'public' AND table_name = 'IDX_Stock_Flow_Daily') <> 36
       OR (SELECT count(*) FROM pg_attribute WHERE attrelid = 'public."IDX_Stock_Flow_Daily"'::regclass AND attgenerated = 'v') <> 12 THEN
        RAISE EXCEPTION 'the columns or their catalog rows are not the 36 meant';
    END IF;
    IF NOT has_column_privilege('terminal_market_reader', 'public."IDX_Stock_Flow_Daily"', 'domestic_passive_sell_value', 'SELECT') THEN
        RAISE EXCEPTION 'terminal_market_reader cannot read the split';
    END IF;
END $verify$;
COMMIT;
