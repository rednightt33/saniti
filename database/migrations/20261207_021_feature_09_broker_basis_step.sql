-- Check C1207, finding C1207-B01 (2026-12-07; ERRORS M450, the re-downloaded broker range): the catalog text of
-- "Feature_09_Broker_Basis" for its broker step rows. No schema change, no data change: text only.
--
-- What changed (apps/terminal-publisher/publisher.py broker_step, broker_basis): the session on which a stock's broker
-- lots change basis is read from the data. A split, reverse split or bonus share whose broker range was downloaded
-- again after the action (Stockbit restates every row it serves after the action) has its lots on the old basis before
-- the first re-downloaded session and on the new one from it; PBSA (split 1:2, ex 2026-10-14): Regular VWAP / close
-- 1.97-2.03 to 2026-08-31, 0.98-1.01 from 2026-09-01. The publisher now writes such a step as a basis row of its own:
-- ex_date = the step's session (the first on the new basis), the action's type, status terms with the action's factor,
-- decided = the action's ex date + 21 days; the action's own row reads same. The rows reach this table through
-- refresh_feature_09(date, jsonb) unchanged (the primary key ticker, ex_date, event_type holds both rows; every reader,
-- feature_09_positions included, applies a terms row's factor to the sessions before its ex_date), so the walk puts
-- PBSA's lots before 2026-09-01 on the published prices' basis at the next refresh after the publisher deploy.
--
-- Here: the table comment, its Table_Catalog definition and grain, and the Column_Catalog and active Feature_Catalog
-- rows of ex_date and decided say what a step row holds (they said "ex date of the action" and "ex_date + 21 days").
-- Expand-only and backward compatible: nothing any code reads changes. Rehearsed locally (verification/broker_basis_step/
-- README.md); DRYRUN on dev with scripts/onboarding/migration_job.py before APPLY.
BEGIN;
SET LOCAL lock_timeout = '10s';
SET LOCAL statement_timeout = '1min';

DO $preflight$
BEGIN
    IF to_regclass('public."Feature_09_Broker_Basis"') IS NULL THEN
        RAISE EXCEPTION 'Feature_09_Broker_Basis is missing: apply 20261206_001 first';
    END IF;
    IF NOT EXISTS (SELECT 1 FROM public."Column_Catalog" WHERE table_schema = 'public' AND table_name = 'Feature_09_Broker_Basis'
                   AND column_name = 'decided' AND source_column_or_expression = 'ex_date + BASIS_WINDOW_DAYS (21)')
       OR NOT EXISTS (SELECT 1 FROM public."Feature_Catalog" WHERE is_active AND feature_table = 'Feature_09_Broker_Basis'
                      AND feature_column = 'ex_date' AND calculation = 'coalesce(idx_event_annotation.ex_date, annotation_date)') THEN
        RAISE EXCEPTION 'the catalog rows of Feature_09_Broker_Basis are not the text of 20261206_001 (changed already?)';
    END IF;
END
$preflight$;

COMMENT ON TABLE public."Feature_09_Broker_Basis" IS
 'EXEC-BROKER-PNL: the broker basis decisions of terminal-publisher (broker_basis, EXEC-BACKTEST-REVAMP P9) for the price-'
 'affecting corporate actions from 2025-01-02 to the broker date; a terms row multiplies the broker lots of every date '
 'before its ex_date by factor and divides the broker prices by it. A broker step row (check C1207 B01) has as ex_date '
 'the session on which the broker lots change basis when that is not the ex date (a range downloaded again after a split '
 'or bonus share): status terms, the action''s factor and decided date; the action''s own row then reads same. Replaced '
 'by refresh_feature_09(date, jsonb).';

UPDATE public."Table_Catalog"
SET definition = 'Broker P&L broker basis: per corporate action of a stock (split, reverse split, bonus share, rights issue, stock dividend) from 2025-01-02 to the broker date, the decision of terminal-publisher''s broker_basis whether the published prices carry the action while the broker lots do not (terms, with the lot factor), or both are on one basis (same), or it is not decided yet (pending) or cannot be (unresolved). When the broker lots of a split, reverse split or bonus share change basis on a session before its ex date (a broker range downloaded again after the action), that session has a terms row of its own with the action''s factor (a broker step row) and the action''s row reads same.',
    grain = 'One row per stock, ex date and action type; a broker step row is keyed on its step session instead of the ex date',
    source_code_paths = source_code_paths || ARRAY['database/migrations/20261207_021_feature_09_broker_basis_step.sql']::text[],
    updated_at = CURRENT_TIMESTAMP
WHERE table_schema = 'public' AND table_name = 'Feature_09_Broker_Basis';

UPDATE public."Column_Catalog"
SET definition = 'Ex date of the action (its annotation date when the source has no ex date: unresolved); on a broker step row, the session on which the stock''s broker lots change basis (the first on the new basis), before the action''s ex date.',
    source_column_or_expression = 'coalesce(idx_event_annotation.ex_date, annotation_date); a step row: publisher.broker_step (the session that splits the Regular VWAP / close of the sessions before the ex date into the old and the new basis)',
    source_code_paths = source_code_paths || ARRAY['database/migrations/20261207_021_feature_09_broker_basis_step.sql']::text[],
    updated_at = CURRENT_TIMESTAMP
WHERE table_schema = 'public' AND table_name = 'Feature_09_Broker_Basis' AND column_name = 'ex_date';

UPDATE public."Column_Catalog"
SET definition = 'Date the decision holds from: the action''s ex date + 21 days (a broker step row: its action''s, not its own ex_date + 21).',
    source_column_or_expression = 'action ex date + BASIS_WINDOW_DAYS (21)',
    source_code_paths = source_code_paths || ARRAY['database/migrations/20261207_021_feature_09_broker_basis_step.sql']::text[],
    updated_at = CURRENT_TIMESTAMP
WHERE table_schema = 'public' AND table_name = 'Feature_09_Broker_Basis' AND column_name = 'decided';

UPDATE public."Feature_Catalog"
SET definition = 'Ex date of the action (its annotation date when the source has no ex date: unresolved); on a broker step row, the session on which the stock''s broker lots change basis (the first on the new basis), before the action''s ex date.',
    calculation = 'coalesce(idx_event_annotation.ex_date, annotation_date); a step row: publisher.broker_step (the session that splits the Regular VWAP / close of the sessions before the ex date into the old and the new basis)',
    misuse_warning = 'Not the cum or record date. A row whose ex_date is no ex date of idx_event_annotation for its type is a broker step row, not a second action.',
    validation_evidence = validation_evidence || ARRAY['database/migrations/20261207_021_feature_09_broker_basis_step.sql', 'verification/broker_basis_step/README.md']::text[],
    updated_at = CURRENT_TIMESTAMP
WHERE is_active AND feature_table = 'Feature_09_Broker_Basis' AND feature_column = 'ex_date';

UPDATE public."Feature_Catalog"
SET definition = 'Date the decision holds from: the action''s ex date + 21 days (a broker step row: its action''s, not its own ex_date + 21).',
    calculation = 'action ex date + BASIS_WINDOW_DAYS (21)',
    validation_evidence = validation_evidence || ARRAY['database/migrations/20261207_021_feature_09_broker_basis_step.sql', 'verification/broker_basis_step/README.md']::text[],
    updated_at = CURRENT_TIMESTAMP
WHERE is_active AND feature_table = 'Feature_09_Broker_Basis' AND feature_column = 'decided';

DO $verify$
BEGIN
    IF (SELECT count(*) FROM public."Column_Catalog" WHERE table_schema = 'public' AND table_name = 'Feature_09_Broker_Basis'
        AND column_name IN ('ex_date', 'decided') AND definition LIKE '%broker step row%') <> 2
       OR (SELECT count(*) FROM public."Feature_Catalog" WHERE is_active AND feature_table = 'Feature_09_Broker_Basis'
           AND feature_column IN ('ex_date', 'decided') AND definition LIKE '%step row%') <> 2
       OR NOT EXISTS (SELECT 1 FROM public."Table_Catalog" WHERE table_schema = 'public' AND table_name = 'Feature_09_Broker_Basis'
                      AND grain LIKE '%broker step row%')
       OR obj_description('public."Feature_09_Broker_Basis"'::regclass) NOT LIKE '%broker step row%' THEN
        RAISE EXCEPTION 'the catalog text of the broker step rows was not written';
    END IF;
    IF (SELECT count(*) FROM public."Feature_Catalog" WHERE feature_table = 'Feature_09_Broker_Basis' AND is_active) <> 7 THEN
        RAISE EXCEPTION 'expected the 7 active Feature_Catalog rows of Feature_09_Broker_Basis';
    END IF;
END
$verify$;

COMMIT;

-- Rollback (manual, only with the user's approval): set the six texts back to those of 20261206_001 (the table comment,
-- Table_Catalog definition and grain, Column_Catalog and Feature_Catalog definition and calculation of ex_date and
-- decided, Feature_Catalog misuse_warning of ex_date) and remove this file from the arrays it was appended to. The step
-- rows themselves come from the publisher; without its broker_step they are not written.
