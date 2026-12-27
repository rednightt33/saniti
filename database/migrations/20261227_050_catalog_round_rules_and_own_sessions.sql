-- ERRORS M1475 (the audit of 2026-12-27, A1-1 and A1-2; the user: "setiap temuan kau audit, cek kebenaran dan fix it ya"): catalog
-- texts that say something else than the code does. Text only: no row, column, function or right of a data table changes.
-- 1. Feature 02, 03 and the six *_INDEX tables: "no automatic worker", "automatic daily routing is not enabled". Since October every
--    Stockbit round computes them (apps/stockbit-updater/refresh.py).
-- 2. Feature 06's window columns: whose sessions a window counts. They are the stock's own (feature_06_insert, `sessions`), so for a
--    stock back from a suspension "the last 5 sessions" reach back over it (WSKT on 2026-12-23: four of five lie in May 2023).
-- Rollback (forward-only): the texts of 20260914_043, 20260914_044, 20261022_004 and 20261025 again.
BEGIN;
SET LOCAL lock_timeout = '10s';
SET LOCAL statement_timeout = '1min';

UPDATE public."Table_Catalog"
SET update_rule = regexp_replace(update_rule, '^Validated full v2 backfill\. No automatic Feature 02 worker is deployed; rebuild affected tickers after Broker Summary changes\.',
      'Every Stockbit round after its broker load: refresh_feature_02_batch for each stock from its first changed date (apps/stockbit-updater/refresh.py).')
WHERE table_schema = 'public' AND table_name = 'Feature_02_Broker_Rolling';

UPDATE public."Table_Catalog"
SET update_rule = regexp_replace(update_rule, '^Full v2 rebuild after Feature 02 Investor-Type cutover\. Refresh affected date/tickers after valid Feature 02 refresh; no automatic Feature 03 worker is deployed\.',
      'Every Stockbit round after Feature 02: refresh_feature_03_stock_broker_daily for each date from the first changed one (apps/stockbit-updater/refresh.py).')
WHERE table_schema = 'public' AND table_name = 'Feature_03_Stock_Broker_Daily';

UPDATE public."Table_Catalog"
SET update_rule = 'Every Stockbit round after the stock features, from the first changed date: IHSG by scripts/backfill_index_features.py, the other indexes, sectors and groups by scripts/backfill_index_entities.py (apps/stockbit-updater/refresh.py refresh_index, refresh_index_entities).'
WHERE table_schema = 'public' AND update_rule = 'Explicit validated INDEX historical bootstrap; automatic daily routing is not enabled.'
  AND table_name IN ('Feature_01_Stock_Daily_INDEX', 'Feature_02_Broker_Rolling_INDEX', 'Feature_03_Stock_Broker_Daily_INDEX',
                     'Feature_04_Technical_Indicator_INDEX', 'Feature_05_Foreign_Domestic_Broker_Detail_INDEX', 'Feature_06_Foreign_Domestic_INDEX');

UPDATE public."Column_Catalog"
SET definition = definition || ' Sessions are the ticker''s own dates with broker data, not market days: after a suspension they reach back over it.'
WHERE table_schema = 'public' AND table_name = 'Feature_06_Foreign_Domestic'
  AND definition ~ '([0-9]+[- ]sessions?|previous [0-9]+ values)' AND definition NOT LIKE '%not market days%';

DO $check$
BEGIN
    IF (SELECT count(*) FROM public."Table_Catalog" WHERE table_schema = 'public' AND update_rule LIKE 'Every Stockbit round after%') <> 8 THEN
        RAISE EXCEPTION 'the eight update rules were not written';
    END IF;
    IF (SELECT count(*) FROM public."Column_Catalog" WHERE table_schema = 'public' AND table_name = 'Feature_06_Foreign_Domestic'
          AND definition LIKE '%not market days%') <> 50 THEN
        RAISE EXCEPTION 'Feature 06 has another number of window columns than the 50 read on 2026-12-27';
    END IF;
END
$check$;
COMMIT;
