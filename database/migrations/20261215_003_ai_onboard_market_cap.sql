-- EXEC-MCAP M5-5 (the user 2026-12-15: "jalankan both"; step 2 answered the same day, register MC24): the market cap and
-- free float columns of Price_Stock_Indonesia_IDX (migration 20261214_001) shown to the AI (NEW_TABLE_ONBOARDING_PLAN.md
-- section 4). The table itself is exposed already (AI_table_catalog BOUNDED_READ, grant to market_ai_sql_reader); a column
-- is visible only through its AI_column_catalog row (V3), and none of the four had one.
--
-- Step 2 decisions (the user 2026-12-15, the recommended choices):
-- - (1) "Terlihat": market_cap_source and free_float_source are visible too, so the AI can say where a value comes from;
-- - (2) "Pakai dengan catatan": the whole history is visible; the descriptions state its limit: before 2026-12-14 a value
--   uses the share count of a quarter or year from its period end, although the report came out 1-3 months later
--   (a slight look-ahead for a historical screen or backtest), and the AI says so when it uses history;
-- - (3) "Tambah kalimat": the router's scope and the prompt name market cap and free float (orc code, not this file);
-- - (4) "Jalankan L3".
-- Summary rules (section 2.1): market_cap adds up across stocks on one date (the total market capitalisation of the
-- stocks summed, no overlap) and resamples as a level (LAST); free_float_pct is a ratio (no sum, LAST); the sources are
-- dimensions. Units IDR and percent (0-100), as Column_Catalog.
-- Index acceptance (scripts/onboarding/measure_indexes.py, 2026-12-15, verification/mcap/recheck_20261215/main/
-- m55_index.log): the new columns add no query pattern (the same rows by ticker and date); see the migration's
-- DATABASE_CHANGELOG entry for the verdicts.
-- Rollback (forward-only): ai_allowed = false on the four rows.
BEGIN;
SET LOCAL lock_timeout = '5s';
SET LOCAL statement_timeout = '1min';

DO $preflight$
BEGIN
    IF (SELECT count(*) FROM information_schema.columns WHERE table_schema = 'public'
        AND table_name = 'Price_Stock_Indonesia_IDX'
        AND column_name IN ('market_cap', 'market_cap_source', 'free_float_pct', 'free_float_source')) <> 4 THEN
        RAISE EXCEPTION 'Price_Stock_Indonesia_IDX lacks the four columns of 20261214_001';
    END IF;
    IF (SELECT count(*) FROM public."Column_Catalog" WHERE table_schema = 'public' AND table_name = 'Price_Stock_Indonesia_IDX'
        AND column_name IN ('market_cap', 'market_cap_source', 'free_float_pct', 'free_float_source')) <> 4 THEN
        RAISE EXCEPTION 'the four columns lack their Column_Catalog rows';
    END IF;
    IF EXISTS (SELECT 1 FROM public."AI_column_catalog" WHERE table_name = 'Price_Stock_Indonesia_IDX'
               AND column_name IN ('market_cap', 'market_cap_source', 'free_float_pct', 'free_float_source')) THEN
        RAISE EXCEPTION 'a market cap column is in AI_column_catalog already: this migration ran already';
    END IF;
    IF NOT EXISTS (SELECT 1 FROM public."AI_table_catalog" WHERE table_name = 'Price_Stock_Indonesia_IDX' AND is_active
                   AND ai_access_level = 'BOUNDED_READ') THEN
        RAISE EXCEPTION 'Price_Stock_Indonesia_IDX is not exposed to the AI';
    END IF;
    IF NOT has_table_privilege('market_ai_sql_reader', 'public."Price_Stock_Indonesia_IDX"', 'SELECT') THEN
        RAISE EXCEPTION 'market_ai_sql_reader cannot read Price_Stock_Indonesia_IDX';
    END IF;
END
$preflight$;

WITH r (column_name, description, description_id, semantic_type, unit, aggs, filter_ok, group_ok, resample, cross_entity) AS (
    VALUES
    ('market_cap',
     'Market capitalisation (kapitalisasi pasar, market cap, mcap, nilai pasar saham) of the stock on this date in IDR: '
     'the close times the shares outstanding (saham beredar). Use it for the size of a company, the largest or smallest '
     'stocks, big caps and small caps, and the total market cap of a group of stocks (summed across stocks on one '
     'date). It is not the traded value (nilai transaksi = close x volume). Unchanged by splits and bonus shares. '
     'market_cap_source says where it comes from: TV_DAILY is the day''s own TradingView value (from 2026-12-14); '
     'TV_FQ_HISTORY and TV_FY_HISTORY (history before 2026-12-14) multiply the split-adjusted close by the share count '
     'of the quarter (or the year) in force since its period end, although that report was published 1-3 months '
     'later: a historical screen or backtest on it uses a share count that was not public yet (a slight look-ahead); '
     'say so when you use history. Null: no share count for the stock on that date (some stocks, indices and funds).',
     'Kapitalisasi pasar (market cap) saham pada tanggal ini dalam rupiah: harga penutupan x jumlah saham beredar. '
     'Sebelum 2026-12-14 memakai jumlah saham akhir kuartal/tahun sejak akhir periode (laporan terbit 1-3 bulan '
     'kemudian). Kosong bila jumlah saham tidak ada.',
     'MEASURE', 'IDR', ARRAY['SUM', 'AVG', 'MIN', 'MAX'], true, false, 'LAST', 'SUM'),
    ('market_cap_source',
     'Where market_cap comes from (sumber market cap): TV_DAILY (the day''s TradingView value, from 2026-12-14), '
     'TV_FQ_HISTORY (quarter-end share count from TradingView, in force since the quarter end) or TV_FY_HISTORY '
     '(year-end share count, where no quarter applies). The history values are estimates: the share count is used from '
     'the period end, before its report was published. Null exactly when market_cap is null.',
     'Asal market cap: TV_DAILY (nilai harian TradingView), TV_FQ_HISTORY (jumlah saham akhir kuartal), TV_FY_HISTORY '
     '(jumlah saham akhir tahun).',
     'DIMENSION', NULL, ARRAY['COUNT', 'COUNT_DISTINCT'], true, true, NULL, NULL),
    ('free_float_pct',
     'Free float (saham publik, porsi saham beredar di publik) of the stock on this date, in percent 0-100, as '
     'TradingView defines it: float shares / shares outstanding x 100 (it may differ from the IDX free float rule, '
     'for example where large holders below control are left out). free_float_source says where it comes from: '
     'TV_DAILY the day''s value (from 2026-12-14), TV_FY_HISTORY the year-end value in force since the year end '
     '(published later: a slight look-ahead in history). A ratio: never summed across stocks. Null: no float for the '
     'stock or a ratio outside (0, 100].',
     'Free float saham pada tanggal ini dalam persen (0-100) menurut TradingView: saham publik / saham beredar x 100. '
     'Sebelum 2026-12-14 memakai nilai akhir tahun sejak akhir tahun itu.',
     'MEASURE', 'percent', ARRAY['AVG', 'MIN', 'MAX'], true, false, 'LAST', NULL),
    ('free_float_source',
     'Where free_float_pct comes from (sumber free float): TV_DAILY (the day''s TradingView value, from 2026-12-14) or '
     'TV_FY_HISTORY (year-end value in force since the year end). Null exactly when free_float_pct is null.',
     'Asal free float: TV_DAILY (nilai harian TradingView) atau TV_FY_HISTORY (nilai akhir tahun).',
     'DIMENSION', NULL, ARRAY['COUNT', 'COUNT_DISTINCT'], true, true, NULL, NULL)
)
INSERT INTO public."AI_column_catalog" (
    table_name, column_name, ordinal_position, description, data_type, semantic_type, unit, nullable, is_primary_key,
    source_column_or_expression, is_sensitive, ai_allowed, allowed_aggregations, filter_allowed, group_by_allowed,
    example_value, coverage_required, documentation_status, resample_aggregation, cross_entity_aggregation,
    value_time_basis, description_id, description_id_status, entity_name)
SELECT c.table_name, c.column_name, c.ordinal_position, r.description, c.data_type, r.semantic_type, r.unit,
       c.is_nullable = 'YES', false, k.source_column_or_expression, false, true, r.aggs, r.filter_ok, r.group_ok, NULL,
       false, 'PARTIAL', r.resample, r.cross_entity, 'HISTORICAL', r.description_id, 'DRAFT', false
FROM information_schema.columns AS c
JOIN r ON r.column_name = c.column_name
JOIN public."Column_Catalog" AS k ON k.table_schema = 'public' AND k.table_name = c.table_name AND k.column_name = c.column_name
WHERE c.table_schema = 'public' AND c.table_name = 'Price_Stock_Indonesia_IDX';

-- the table's searchable words (V11): discover_catalog finds it by "market cap" or "kapitalisasi pasar"
UPDATE public."AI_table_catalog"
SET description = 'Daily Indonesian stock OHLCV candles sourced from TradingView, with each stock''s market '
                  'capitalisation (market cap, kapitalisasi pasar, in IDR) and free float (percent) per date.',
    updated_at = CURRENT_TIMESTAMP
WHERE table_name = 'Price_Stock_Indonesia_IDX';

UPDATE public."Table_Catalog"
SET source_code_paths = CASE WHEN 'database/migrations/20261215_003_ai_onboard_market_cap.sql' = ANY (source_code_paths)
                             THEN source_code_paths
                             ELSE array_append(source_code_paths, 'database/migrations/20261215_003_ai_onboard_market_cap.sql') END,
    updated_at = CURRENT_TIMESTAMP
WHERE table_schema = 'public' AND table_name = 'Price_Stock_Indonesia_IDX';

DO $verify$
BEGIN
    IF (SELECT count(*) FROM public."AI_column_catalog" WHERE table_name = 'Price_Stock_Indonesia_IDX' AND ai_allowed
        AND NOT is_sensitive
        AND column_name IN ('market_cap', 'market_cap_source', 'free_float_pct', 'free_float_source')) <> 4 THEN
        RAISE EXCEPTION 'Expected the four market cap columns visible';
    END IF;
    IF (SELECT unit FROM public."AI_column_catalog" WHERE table_name = 'Price_Stock_Indonesia_IDX' AND column_name = 'market_cap') <> 'IDR'
       OR (SELECT unit FROM public."AI_column_catalog" WHERE table_name = 'Price_Stock_Indonesia_IDX' AND column_name = 'free_float_pct') <> 'percent' THEN
        RAISE EXCEPTION 'market_cap must be in IDR and free_float_pct in percent';
    END IF;
    IF (SELECT cross_entity_aggregation FROM public."AI_column_catalog" WHERE table_name = 'Price_Stock_Indonesia_IDX'
        AND column_name = 'free_float_pct') IS NOT NULL THEN
        RAISE EXCEPTION 'free_float_pct is a ratio: no sum across stocks';
    END IF;
    IF (SELECT description FROM public."AI_table_catalog" WHERE table_name = 'Price_Stock_Indonesia_IDX') !~ 'market cap' THEN
        RAISE EXCEPTION 'the table description lacks its searchable words';
    END IF;
END
$verify$;
COMMIT;
