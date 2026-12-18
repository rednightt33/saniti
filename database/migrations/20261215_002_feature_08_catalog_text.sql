-- EXEC-MCAP check round 2026-12-15 (the user's order of the check round: "Fix only CONFIRMED findings"), findings B-03
-- and A-03 (ERRORS M722): two texts of Feature_08_Group_Daily's catalog, written with migration 20261215_001, did not
-- state the data as it is.
--   - weight_basis (Column_Catalog and the active Feature_Catalog v2 definition) named adv20_value as the basis
--     "before", but every date from 2021-01-25 was recomputed on market cap: no row of the table holds adv20_value.
--   - weight_basis and index_level (Feature_Catalog v2 misuse_warning) said DOSS has no TradingView share count and
--     Consumer Electronics never a market cap: DOSS has a daily market cap since 2026-12-14 (TradingView gives its daily
--     count, not its quarter and year history), so the industry's level resumes with the refresh of 2026-12-15.
-- Wording only: no formula, version, function or data row changes (the formulas are those of v2, so no new version).

BEGIN;

UPDATE public."Column_Catalog"
SET definition = 'The weight basis of feature_08_weight on the date: market_cap (market capitalisation, stock_market_cap) '
                 'on every date (every date from 2021-01-25 was recomputed on it on 2026-12-15).',
    source_code_paths = source_code_paths || ARRAY['database/migrations/20261215_002_feature_08_catalog_text.sql']::text[],
    updated_at = CURRENT_TIMESTAMP
WHERE table_schema = 'public' AND table_name = 'Feature_08_Group_Daily' AND column_name = 'weight_basis';

UPDATE public."Feature_Catalog"
SET definition = 'The weight basis of feature_08_weight on the date: market_cap (market capitalisation, stock_market_cap) '
                 'on every date (every date from 2021-01-25 was recomputed on it on 2026-12-15).',
    misuse_warning = 'NULL when no member has a market cap on the date: a stock has none on the dates TradingView gives no '
                     'share count for (Consumer Electronics, one member DOSS, until 2026-12-14: DOSS has a daily count '
                     'but no quarter or year history).',
    validation_evidence = validation_evidence || ARRAY['verification/mcap/check_20261215/B.json',
                                                       'verification/mcap/check_20261215/A.json']::text[],
    updated_at = CURRENT_TIMESTAMP
WHERE feature_table = 'Feature_08_Group_Daily' AND feature_column = 'weight_basis' AND version = 'v2' AND is_active;

UPDATE public."Feature_Catalog"
SET misuse_warning = 'Starts at 100 on the group''s first date (2021-01-25), not comparable as a level across groups; '
                     'current membership (survivorship bias); NULL while none of the group''s members has a market cap '
                     '(Consumer Electronics until 2026-12-14), then it goes on from the group''s last level (100 when it '
                     'had none) at the first date with a return, so a period that starts before that date has no return.',
    validation_evidence = validation_evidence || ARRAY['verification/mcap/check_20261215/B.json']::text[],
    updated_at = CURRENT_TIMESTAMP
WHERE feature_table = 'Feature_08_Group_Daily' AND feature_column = 'index_level' AND version = 'v2' AND is_active;

DO $verify$
DECLARE n_text int; n_active int;
BEGIN
    SELECT count(*) INTO n_active FROM public."Feature_Catalog"
    WHERE feature_table = 'Feature_08_Group_Daily' AND is_active;
    IF n_active <> 18 THEN RAISE EXCEPTION 'expected 18 active rows of Feature_08_Group_Daily, found %', n_active; END IF;
    SELECT count(*) INTO n_text FROM public."Feature_Catalog"
    WHERE feature_table = 'Feature_08_Group_Daily' AND is_active
      AND (definition ILIKE '%adv20_value%' OR misuse_warning ILIKE '%without a TradingView share count%'
           OR misuse_warning ILIKE '%never have a market cap%');
    IF n_text > 0 THEN RAISE EXCEPTION '% active rows still carry the corrected texts', n_text; END IF;
    IF EXISTS (SELECT 1 FROM public."Column_Catalog" WHERE table_schema = 'public' AND table_name = 'Feature_08_Group_Daily'
               AND column_name = 'weight_basis' AND definition ILIKE '%adv20_value%') THEN
        RAISE EXCEPTION 'Column_Catalog weight_basis still names adv20_value';
    END IF;
END $verify$;

COMMIT;
