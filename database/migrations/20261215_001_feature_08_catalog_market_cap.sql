-- EXEC-MCAP M5-3 (the user 2026-12-14 MC2 "2A"; 2026-12-15 MC14: "Dihitung ulang sejak tanggal 2021, tapi onward hanya
-- 300 sesi terbaru yang dipakai. Go"): the catalog of Feature_08_Group_Daily follows its weights to market cap.
-- Migration 20261214_005 made public.feature_08_weight(date) = public.stock_market_cap(date) (basis market_cap) and the
-- backfill job recomputed every date from 2021-01-25 on it (DATABASE_CHANGELOG 2026-12-15), but the catalog still named
-- the 20-day average traded value. DATABASE_CATALOG.md rule 3: a changed formula is a new semantic version in
-- Feature_Catalog, the generic Column_Catalog entry reconciled. Changed: weight_basis, weight_sum, ret_1d_w (their
-- weights) and index_level (chained over ret_1d_w), v1 -> v2; the other 14 columns keep v1. Metadata only: no data row
-- and no function changes.

BEGIN;

UPDATE public."Table_Catalog"
SET definition = replace(definition, 'the sum of the members'' weights (20-day average traded value today)',
                         'the sum of the members'' weights (market capitalisation since 2026-12-15: feature_08_weight = stock_market_cap, every date recomputed)'),
    update_rule = update_rule || ' Since 2026-12-15 the weights are market capitalisation (migration 20261214_005); every date from 2021-01-25 was recomputed on them (DATABASE_CHANGELOG 2026-12-15).',
    related_functions = CASE WHEN 'stock_market_cap(date)' = ANY (related_functions) THEN related_functions
                             ELSE array_append(related_functions, 'stock_market_cap(date)') END,
    source_code_paths = source_code_paths || ARRAY['database/migrations/20261214_005_sector_weight_market_cap.sql',
                                                   'database/migrations/20261215_001_feature_08_catalog_market_cap.sql']::text[],
    updated_at = CURRENT_TIMESTAMP
WHERE table_schema = 'public' AND table_name = 'Feature_08_Group_Daily';

UPDATE public."Column_Catalog"
SET definition = CASE column_name
        WHEN 'weight_basis' THEN 'The weight basis of feature_08_weight on the date: market_cap (market capitalisation, stock_market_cap) since 2026-12-15 on every date; adv20_value (20-session average traded value) before.'
        WHEN 'weight_sum' THEN 'Sum of the members'' weights on the date (feature_08_weight; for market_cap the members'' market capitalisation in IDR).'
        ELSE definition END,
    source_code_paths = source_code_paths || ARRAY['database/migrations/20261215_001_feature_08_catalog_market_cap.sql']::text[],
    updated_at = CURRENT_TIMESTAMP
WHERE table_schema = 'public' AND table_name = 'Feature_08_Group_Daily' AND column_name IN ('weight_basis', 'weight_sum');

-- one active definition per column (Feature_Catalog_one_active_definition_idx): v1 off first, v2 copied from it
UPDATE public."Feature_Catalog" SET is_active = false, updated_at = CURRENT_TIMESTAMP
WHERE feature_table = 'Feature_08_Group_Daily' AND version = 'v1'
  AND feature_column IN ('weight_basis', 'weight_sum', 'ret_1d_w', 'index_level');

WITH c(feature_column, calculation, source_columns, lookback, interpretation, use, misuse) AS (VALUES
 ('weight_basis', 'feature_08_weight(date).weight_basis (market_cap since 2026-12-15)', 'stock_market_cap(date)', '20 sessions',
  'Names what the weights are, so a page labels them: market_cap on every date since the recompute of 2026-12-15.',
  'Check it before comparing weight_sum or ret_1d_w across dates: a new basis changes both.',
  'NULL when no member has a market cap on the date (a stock without a TradingView share count has none: Consumer Electronics, one member, DOSS).'),
 ('weight_sum', 'sum(feature_08_weight(date).weight) over the members', 'Price_Stock_Indonesia_IDX.market_cap (stock_market_cap: the newest final daily row with one within the market''s 20 sessions)', '20 market sessions',
  'The group''s total market capitalisation on the date (members with a market cap).',
  'Use for the group''s share of the market (weight_sum / the MARKET row''s).',
  'Not free-float capitalisation and not traded value; a member without a market cap adds nothing; never sum over dates.'),
 ('ret_1d_w', '100 x sum(w(t-1) x (close(t) / previous close - 1)) / sum(w(t-1)) over members with both closes and a market cap on the previous market date', 'Price_Stock_Indonesia_IDX.close; feature_08_weight(previous market date) = stock_market_cap', '1 session (weights: 20 sessions)',
  'The group''s market-cap weighted price move of the day, weights fixed at the previous date.',
  'Chain over dates with index_level; compare groups on the same date.',
  'Weighted by full market capitalisation, not free-float capitalisation: it can differ from the IDX sector index of the same name. A group whose members have no market cap has none. Do not add returns across dates; compound them.'),
 ('index_level', '100 on the group''s first row; then the last non-NULL level x (1 + ret_1d_w / 100)', 'ret_1d_w (market-cap weights)', 'every session since the group''s first row',
  'A market-cap weighted price index of the group built by EDGE from its members (the industries have no exchange index).',
  'Use ratios of two dates for a period return (level(e) / level(b) - 1).',
  'Starts at 100 on the group''s first date (2021-01-25), not comparable as a level across groups; current membership (survivorship bias); NULL for a group whose members never have a market cap (Consumer Electronics since 2025).'))
INSERT INTO public."Feature_Catalog" (feature_table, feature_column, grain, feature_category, definition, calculation,
    source_tables, source_columns, lookback_window, minimum_history, unit, null_rule, refresh_trigger, dependency_rule,
    version, is_active, semantic_role, allowed_aggregations, ranking_interpretation, is_filterable, is_groupable,
    availability_rule, point_in_time_safe, historical_metadata_warning, analytical_interpretation, recommended_use,
    misuse_warning, semantic_review_status, validation_evidence)
SELECT f.feature_table, f.feature_column, f.grain, f.feature_category, k.definition, c.calculation,
       f.source_tables, c.source_columns, c.lookback, c.lookback, f.unit, f.null_rule, f.refresh_trigger, f.dependency_rule,
       'v2', true, f.semantic_role, f.allowed_aggregations, f.ranking_interpretation, f.is_filterable, f.is_groupable,
       f.availability_rule, f.point_in_time_safe, f.historical_metadata_warning, c.interpretation, c.use, c.misuse,
       'CALCULATION_VERIFIED',
       f.validation_evidence || ARRAY['database/migrations/20261214_005_sector_weight_market_cap.sql',
                                      'verification/mcap/m54_f08_apply.log', 'verification/mcap/m53_rehearsal.log']::text[]
FROM public."Feature_Catalog" AS f
JOIN c ON c.feature_column = f.feature_column
JOIN public."Column_Catalog" AS k
  ON k.table_schema = 'public' AND k.table_name = f.feature_table AND k.column_name = f.feature_column
WHERE f.feature_table = 'Feature_08_Group_Daily' AND f.version = 'v1';

DO $verify$
DECLARE n_active int; n_v2 int; n_stale int;
BEGIN
    SELECT count(*), count(*) FILTER (WHERE version = 'v2') INTO n_active, n_v2
    FROM public."Feature_Catalog" WHERE feature_table = 'Feature_08_Group_Daily' AND is_active;
    IF n_active <> 18 OR n_v2 <> 4 THEN
        RAISE EXCEPTION 'expected 18 active rows of Feature_08_Group_Daily, 4 of them v2; found % and %', n_active, n_v2;
    END IF;
    SELECT count(*) INTO n_stale FROM public."Feature_Catalog"
    WHERE feature_table = 'Feature_08_Group_Daily' AND is_active
      AND (calculation ILIKE '%adv20_value today%' OR misuse_warning ILIKE '%Weighted by traded value%');
    IF n_stale > 0 THEN RAISE EXCEPTION '% active rows still name the traded-value weights', n_stale; END IF;
    IF NOT EXISTS (SELECT 1 FROM public."Table_Catalog" WHERE table_schema = 'public' AND table_name = 'Feature_08_Group_Daily'
                   AND definition LIKE '%market capitalisation since 2026-12-15%' AND 'stock_market_cap(date)' = ANY (related_functions)) THEN
        RAISE EXCEPTION 'Table_Catalog of Feature_08_Group_Daily not updated';
    END IF;
END $verify$;

COMMIT;
