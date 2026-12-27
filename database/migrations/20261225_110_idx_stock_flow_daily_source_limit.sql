-- EXEC-TRADE-FLOW-IND, ERRORS M1417 (check round agents_20261225-tf-r1, C5-F1; the user 2026-12-25: "untuk setiap temuan
-- berat dan sedang ... Jika masih relevan, feel free untuk lakukan perbaikan"): the catalog says a row is "the whole trading
-- day", and for the source's first five months it is not on some stocks. Measured on dev against the Regular value of
-- Feature 05, the published stocks: from 2023-09-01 to 2024-02-06, 2,151 stock-dates differ (335 without a row, 1,816
-- partial, 740 of those under half of the day's value), 31 to 38 stocks a month; no difference from 2024-02-07 on.
-- Only catalog text changes: no row, column or right of the table. What the indicators do with those days is the user's
-- question UD804.
BEGIN;
SET LOCAL lock_timeout = '10s';
SET LOCAL statement_timeout = '1min';

DO $preflight$
BEGIN
    IF (SELECT count(*) FROM public."Table_Catalog"
        WHERE table_schema = 'public' AND table_name = 'IDX_Stock_Flow_Daily'
          AND definition LIKE '%The whole day, the opening and closing auctions included.%'
          AND availability_rule = 'A row of date d is the whole trading day d and is known after that day''s close.') <> 1
       OR (SELECT count(*) FROM public."Column_Catalog"
           WHERE table_schema = 'public' AND table_name = 'IDX_Stock_Flow_Daily'
             AND column_name IN ('buy_value', 'sell_value', 'buy_lots', 'sell_lots', 'buy_freq', 'sell_freq')) <> 6 THEN
        RAISE EXCEPTION 'the catalog text is not the one of 20261224_100: read it before writing over it';
    END IF;
END $preflight$;

UPDATE public."Table_Catalog" SET
    definition = replace(definition, 'The whole day, the opening and closing auctions included.',
        'The whole day, the opening and closing auctions included, from 2024-02-07. From 2023-09-01 to 2024-02-06 the source holds only part of the day, or no row, for some small stocks (31 to 38 a month): buy_value + sell_value is then below the Regular traded value of Feature_05_Foreign_Domestic_Broker_Detail, and nothing in the row says so.'),
    availability_rule = 'A row of date d is known after that day''s close. It is the whole trading day d from 2024-02-07; from 2023-09-01 to 2024-02-06 it may be part of it (see definition).',
    source_code_paths = source_code_paths || ARRAY['database/migrations/20261225_110_idx_stock_flow_daily_source_limit.sql']::text[],
    updated_at = now()
WHERE table_schema = 'public' AND table_name = 'IDX_Stock_Flow_Daily';

UPDATE public."Column_Catalog" SET
    definition = regexp_replace(regexp_replace(definition, ', the whole day\.$', '.'), '\.$', '')
        || '. The whole day from 2024-02-07; before that part of the day for some small stocks (see the table''s definition).',
    updated_at = now()
WHERE table_schema = 'public' AND table_name = 'IDX_Stock_Flow_Daily'
  AND column_name IN ('buy_value', 'sell_value', 'buy_lots', 'sell_lots', 'buy_freq', 'sell_freq');

COMMENT ON TABLE public."IDX_Stock_Flow_Daily" IS
    'Daily trade flow per IDX code: aggressive buy and aggressive sell (trade flow, aggressor side, order flow, taker buy, taker sell) value, lots and trade count of the Regular board, the whole day with the opening and closing auctions (before 2024-02-07 part of the day for some small stocks). Source Stockbit order-trade top-stock, from 2023-09-01. One row per code, date and board; no row on a day without a trade.';

DO $verify$
BEGIN
    IF (SELECT count(*) FROM public."Table_Catalog" WHERE table_schema = 'public' AND table_name = 'IDX_Stock_Flow_Daily'
          AND definition LIKE '%From 2023-09-01 to 2024-02-06 the source holds only part of the day%' AND availability_rule LIKE '%2024-02-07%') <> 1
       OR (SELECT count(*) FROM public."Column_Catalog" WHERE table_schema = 'public' AND table_name = 'IDX_Stock_Flow_Daily'
             AND definition LIKE '%. The whole day from 2024-02-07; before that part of the day%') <> 6
       OR (SELECT count(*) FROM public."Column_Catalog" WHERE table_schema = 'public' AND table_name = 'IDX_Stock_Flow_Daily') <> 11 THEN
        RAISE EXCEPTION 'the catalog text was not written as meant';
    END IF;
END $verify$;

COMMIT;
