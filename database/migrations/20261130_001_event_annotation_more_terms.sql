-- EXEC-CORP-ACTION F1 (the user's go 2026-11-30, UD94 "Go."; UD88 "1A": typed columns through the terms map; UD98 "A":
-- the AI reads the new columns now): the attributes the Corporate Actions page shows that lived only in
-- idx_event_annotation.source_payload (ERRORS Part A item 26, M223) become typed columns:
--   event_time      RUPS rups_time, public expose puexp_time ("10:00", "13:30:00" -> HH:MM)
--   venue           RUPS rups_venue, public expose puexp_venue
--   exercise_start  warrant wrant_exc_from          exercise_end  warrant wrant_exc_end
--   offer_pct       tender tender_percentage (percent of the capital sought)
--   offer_shares    tender tender_shares (shares sought)
--   first_seen_at   stockbit_corporate_action.first_seen_at: when EDGE's Stockbit pull first saw the action (the page's
--                   "New" mark for the actions a round adds; the source gives no announcement date)
-- Evidence, read-only job F0 (2026-11-30, RAILWAY_CHANGELOG): filled on RUPS 6,876/6,876 rups_time and 6,873 rups_venue;
-- PUBLIC_EXPOSE 4,040 puexp_time and 4,038 puexp_venue; WARRANT 2,242 wrant_exc_from/end; TENDER_OFFER 191
-- tender_percentage and 190 tender_shares. Not available at the source (always blank): rups_iqp_type (annual or
-- extraordinary), rups_iqp_agenda, dividend_fiscal_year; no column is made for them.
--
-- The map decides which payload key fills which column (one row per type and column); the function casts by the target
-- column's kind: a date only when the text is a valid ISO date, a number only when plain, a time as HH:MM when it reads
-- so, text trimmed. Expand only: seven new nullable columns, a wider CHECK, eight map rows; the live site's older code
-- reads none of them. The rebuild at the end is the one every Stockbit round runs (about 124 k rows).
-- Rollback (forward-only): a later migration restores the 20261026_002 function body; the columns stay NULL.
BEGIN;
SET LOCAL lock_timeout = '5s';
SET LOCAL statement_timeout = '10min';

DO $preflight$
BEGIN
    IF (SELECT count(*) FROM information_schema.columns WHERE table_schema = 'public'
        AND table_name = 'idx_event_annotation') <> 36 THEN
        RAISE EXCEPTION 'idx_event_annotation does not have the 36 columns of 20261026_002';
    END IF;
    IF (SELECT count(*) FROM public.idx_event_annotation_terms_map) <> 13 THEN
        RAISE EXCEPTION 'idx_event_annotation_terms_map does not hold the 13 rows of 20261026_002';
    END IF;
    IF EXISTS (SELECT 1 FROM information_schema.columns WHERE table_schema = 'public' AND table_name = 'idx_event_annotation'
               AND column_name IN ('event_time', 'venue', 'exercise_start', 'exercise_end', 'offer_pct', 'offer_shares',
                                   'first_seen_at')) THEN
        RAISE EXCEPTION 'a column of this migration already exists';
    END IF;
END
$preflight$;

ALTER TABLE public.idx_event_annotation
    ADD COLUMN event_time text,
    ADD COLUMN venue text,
    ADD COLUMN exercise_start date,
    ADD COLUMN exercise_end date,
    ADD COLUMN offer_pct numeric,
    ADD COLUMN offer_shares numeric,
    ADD COLUMN first_seen_at timestamp with time zone;

ALTER TABLE public.idx_event_annotation_terms_map DROP CONSTRAINT idx_event_annotation_terms_map_target_column_check;
ALTER TABLE public.idx_event_annotation_terms_map ADD CONSTRAINT idx_event_annotation_terms_map_target_column_check
    CHECK (target_column = ANY (ARRAY['amount_per_share','currency','ratio_old','ratio_new','event_time','venue',
                                      'exercise_start','exercise_end','offer_pct','offer_shares']));

INSERT INTO public.idx_event_annotation_terms_map (action_type, target_column, payload_key, meaning) VALUES
 ('RUPS', 'event_time', 'rups_time', 'Meeting time (WIB) as HH:MM.'),
 ('RUPS', 'venue', 'rups_venue', 'Meeting venue as Stockbit gives it.'),
 ('PUBLIC_EXPOSE', 'event_time', 'puexp_time', 'Public expose time (WIB) as HH:MM.'),
 ('PUBLIC_EXPOSE', 'venue', 'puexp_venue', 'Public expose venue or channel as Stockbit gives it.'),
 ('WARRANT', 'exercise_start', 'wrant_exc_from', 'First date the warrant can be exercised.'),
 ('WARRANT', 'exercise_end', 'wrant_exc_end', 'Last date the warrant can be exercised.'),
 ('TENDER_OFFER', 'offer_pct', 'tender_percentage', 'Shares sought as a percent of the issued capital.'),
 ('TENDER_OFFER', 'offer_shares', 'tender_shares', 'Number of shares sought.');

CREATE OR REPLACE FUNCTION public.refresh_idx_event_annotation() RETURNS bigint
LANGUAGE plpgsql AS $fn$
DECLARE n bigint;
BEGIN
 -- full rebuild from the active source rows; the caller owns the transaction
 DELETE FROM public.idx_event_annotation;
 INSERT INTO public.idx_event_annotation (event_key, event_family, event_type, ticker, instrument_code, annotation_date,
   annotation_date_role, cum_date, ex_date, record_date, pay_date, start_date, end_date, amount_per_share, currency,
   ratio_old, ratio_new, event_time, venue, exercise_start, exercise_end, offer_pct, offer_shares, first_seen_at,
   source_payload, source_endpoint, source_fetched_at)
 SELECT 'CA:' || c.corporate_action_key, 'CORPORATE_ACTION', c.action_type, c.ticker, c.instrument_code,
        c.annotation_date, c.annotation_date_role, c.cum_date, c.ex_date, c.record_date, c.pay_date, c.start_date,
        c.end_date, t.amount_per_share, t.currency, t.ratio_old, t.ratio_new, t.event_time, t.venue, t.exercise_start,
        t.exercise_end, t.offer_pct, t.offer_shares, c.first_seen_at, c.source_payload, '/corpaction/' || c.source_slug,
        c.last_seen_at
 FROM public.stockbit_corporate_action c
 LEFT JOIN LATERAL (
   -- terms from the payload keys the map names for this action type, cast by the column's kind; a value that does not
   -- read as that kind is NULL
   SELECT max(CASE WHEN m.target_column = 'amount_per_share' AND v.v ~ '^-?[0-9]+(\.[0-9]+)?$' THEN v.v::numeric END) AS amount_per_share,
          max(CASE WHEN m.target_column = 'currency' THEN regexp_replace(v.v, '^CURRENCY_', '') END) AS currency,
          max(CASE WHEN m.target_column = 'ratio_old' AND v.v ~ '^-?[0-9]+(\.[0-9]+)?$' THEN v.v::numeric END) AS ratio_old,
          max(CASE WHEN m.target_column = 'ratio_new' AND v.v ~ '^-?[0-9]+(\.[0-9]+)?$' THEN v.v::numeric END) AS ratio_new,
          max(CASE WHEN m.target_column = 'event_time'
                   THEN CASE WHEN v.v ~ '^[0-9]{1,2}[:.][0-9]{2}'
                             THEN lpad(substring(v.v FROM '^([0-9]{1,2})'), 2, '0') || ':' || substring(v.v FROM '^[0-9]{1,2}[:.]([0-9]{2})')
                             ELSE v.v END END) AS event_time,
          max(CASE WHEN m.target_column = 'venue' THEN v.v END) AS venue,
          max(CASE WHEN m.target_column = 'exercise_start' AND v.v ~ '^[0-9]{4}-[0-9]{2}-[0-9]{2}$'
                    AND pg_input_is_valid(v.v, 'date') THEN v.v::date END) AS exercise_start,
          max(CASE WHEN m.target_column = 'exercise_end' AND v.v ~ '^[0-9]{4}-[0-9]{2}-[0-9]{2}$'
                    AND pg_input_is_valid(v.v, 'date') THEN v.v::date END) AS exercise_end,
          max(CASE WHEN m.target_column = 'offer_pct' AND v.v ~ '^-?[0-9]+(\.[0-9]+)?$' THEN v.v::numeric END) AS offer_pct,
          max(CASE WHEN m.target_column = 'offer_shares' AND v.v ~ '^-?[0-9]+(\.[0-9]+)?$' THEN v.v::numeric END) AS offer_shares
   FROM public.idx_event_annotation_terms_map m
   CROSS JOIN LATERAL (SELECT nullif(btrim(c.source_payload ->> m.payload_key), '') AS v) v
   WHERE m.action_type = c.action_type
 ) t ON true
 WHERE c.source_removed_at IS NULL;
 INSERT INTO public.idx_event_annotation (event_key, event_family, event_type, ticker, annotation_date,
   annotation_date_role, action, holder_name, holder_role, holder_nationality, broker_code, shares_before, shares_after,
   shares_change, pct_after, pct_change, pct_quality_flag, price, is_estimated_price, value_idr, data_origin,
   source_payload, source_endpoint, source_fetched_at)
 SELECT insider_key, 'INSIDER', 'INSIDER_TRANSACTION', ticker, transaction_date, 'TRANSACTION_DATE', action_type,
        holder_name, NULLIF(array_to_string(holder_roles, ', '), ''), holder_nationality, broker_code, shares_before,
        shares_after, shares_change, pct_after, pct_change, pct_quality_flag, price, is_estimated_price, value_idr,
        data_origin, source_payload, '/insider/company/majorholder', last_seen_at
 FROM public.stockbit_insider_transaction WHERE source_removed_at IS NULL;
 SELECT count(*) INTO n FROM public.idx_event_annotation;
 RETURN n;
END $fn$;
COMMENT ON FUNCTION public.refresh_idx_event_annotation() IS
 'Rebuilds idx_event_annotation from the active rows of stockbit_corporate_action and stockbit_insider_transaction, with the corporate action dates and the terms named by idx_event_annotation_terms_map (amounts, ratios, event time, venue, warrant exercise period, tender share of capital and shares); returns the row count. Called by apps/stockbit-event-annotation/job.py inside its load transaction.';

SELECT public.refresh_idx_event_annotation();

UPDATE public."Table_Catalog"
SET definition = 'Corporate actions (type, dates and terms: cum, ex, record and pay dates, period start and end, amount per share, currency, old:new ratio, meeting or expose time and venue, warrant exercise period, tender share of capital and shares sought) and insider transactions (action, holder, broker, current percent, change percent, quality flag, origin IDX/KSEI) of IDX stocks; the annotation source of EDGE price charts and the event table the AI reads.',
    source_code_paths = CASE WHEN 'database/migrations/20261130_001_event_annotation_more_terms.sql' = ANY (source_code_paths)
                             THEN source_code_paths
                             ELSE array_append(source_code_paths, 'database/migrations/20261130_001_event_annotation_more_terms.sql') END,
    updated_at = CURRENT_TIMESTAMP
WHERE table_schema = 'public' AND table_name = 'idx_event_annotation';
UPDATE public."Table_Catalog"
SET definition = 'Which Stockbit corporate action payload key fills which term column of idx_event_annotation (amount_per_share, currency, ratio_old, ratio_new, event_time, venue, exercise_start, exercise_end, offer_pct, offer_shares), per action type.',
    updated_at = CURRENT_TIMESTAMP
WHERE table_schema = 'public' AND table_name = 'idx_event_annotation_terms_map';
UPDATE public."Column_Catalog"
SET definition = 'Term column of idx_event_annotation: amount_per_share, currency, ratio_old, ratio_new, event_time, venue, exercise_start, exercise_end, offer_pct, offer_shares.',
    updated_at = CURRENT_TIMESTAMP
WHERE table_schema = 'public' AND table_name = 'idx_event_annotation_terms_map' AND column_name = 'target_column';

WITH d(column_name, definition, unit, null_rule) AS (VALUES
 ('event_time','Local time (WIB) of a shareholder meeting (RUPS) or public expose, HH:MM.',NULL,'NULL for other types and insider rows; the source text kept when it does not read as a time.'),
 ('venue','Venue or channel of a shareholder meeting (RUPS) or public expose, as Stockbit gives it.',NULL,'NULL for other types, insider rows and the few meetings without one at the source.'),
 ('exercise_start','First date a warrant can be exercised (structured warrants on their underlying ticker included).',NULL,'NULL for types other than WARRANT and insider rows.'),
 ('exercise_end','Last date a warrant can be exercised.',NULL,'NULL for types other than WARRANT and insider rows.'),
 ('offer_pct','Shares sought by a tender offer as a percent of the issued capital.','percent','NULL for types other than TENDER_OFFER and insider rows.'),
 ('offer_shares','Number of shares sought by a tender offer.','shares','NULL for types other than TENDER_OFFER, insider rows, and one tender without it at the source.'),
 ('first_seen_at','When EDGE''s Stockbit pull first saw this corporate action (stockbit_corporate_action.first_seen_at); not an announcement date, which the source does not give.',NULL,'NULL for insider rows.'))
INSERT INTO public."Column_Catalog"(table_schema, table_name, column_name, ordinal_position, data_type, is_nullable,
 default_expression, is_primary_key, definition, source_column_or_expression, unit, null_rule, source_code_paths,
 documentation_status)
SELECT 'public', c.table_name, c.column_name, c.ordinal_position, c.data_type, c.is_nullable = 'YES', c.column_default,
 false, d.definition,
 CASE WHEN c.column_name = 'first_seen_at' THEN 'stockbit_corporate_action.first_seen_at'
      ELSE 'stockbit_corporate_action.source_payload via idx_event_annotation_terms_map' END, d.unit, d.null_rule,
 ARRAY['database/migrations/20261130_001_event_annotation_more_terms.sql'], 'VERIFIED'
FROM information_schema.columns c JOIN d USING (column_name)
WHERE c.table_schema = 'public' AND c.table_name = 'idx_event_annotation'
ON CONFLICT (table_schema, table_name, column_name) DO NOTHING;

-- the AI reads the new columns (UD98 "A"; the pattern of 20261026_002)
WITH r(column_name, semantic_type, aggs, description_id) AS (VALUES
 ('event_time', 'DIMENSION', ARRAY['COUNT','COUNT_DISTINCT'], 'Jam (WIB) RUPS atau public expose, format JJ:MM.'),
 ('venue', 'DIMENSION', ARRAY['COUNT','COUNT_DISTINCT'], 'Tempat atau saluran RUPS atau public expose, sesuai Stockbit.'),
 ('exercise_start', 'TIME', ARRAY['COUNT','COUNT_DISTINCT','MIN','MAX'], 'Tanggal pertama waran dapat dilaksanakan (exercise), termasuk waran terstruktur di ticker induknya.'),
 ('exercise_end', 'TIME', ARRAY['COUNT','COUNT_DISTINCT','MIN','MAX'], 'Tanggal terakhir waran dapat dilaksanakan (exercise).'),
 ('offer_pct', 'MEASURE', ARRAY['MIN','MAX','AVG'], 'Jumlah saham yang dicari tender offer, dalam persen dari modal ditempatkan.'),
 ('offer_shares', 'MEASURE', ARRAY['MIN','MAX','AVG','SUM'], 'Jumlah lembar saham yang dicari tender offer.'),
 ('first_seen_at', 'TIME', ARRAY['COUNT','COUNT_DISTINCT','MIN','MAX'], 'Waktu aksi korporasi ini pertama kali terlihat oleh penarikan Stockbit EDGE; bukan tanggal pengumuman (sumber tidak memberikannya).'))
INSERT INTO public."AI_column_catalog" (
    table_name, column_name, ordinal_position, description, data_type, semantic_type, unit, nullable, is_primary_key,
    source_column_or_expression, is_sensitive, ai_allowed, allowed_aggregations, filter_allowed, group_by_allowed,
    example_value, coverage_required, documentation_status, resample_aggregation, cross_entity_aggregation,
    value_time_basis, description_id, description_id_status, entity_name)
SELECT c.table_name, c.column_name, c.ordinal_position, k.definition || coalesce(' Null: ' || k.null_rule, ''),
       c.data_type, r.semantic_type, k.unit, c.is_nullable = 'YES', false, k.source_column_or_expression, false, true,
       r.aggs, true, r.semantic_type <> 'MEASURE', NULL, false, 'PARTIAL', NULL, NULL, 'HISTORICAL',
       r.description_id, 'DRAFT', false
FROM information_schema.columns AS c
JOIN r ON r.column_name = c.column_name
JOIN public."Column_Catalog" AS k ON k.table_schema = 'public' AND k.table_name = c.table_name AND k.column_name = c.column_name
WHERE c.table_schema = 'public' AND c.table_name = 'idx_event_annotation';

UPDATE public."AI_table_catalog"
SET description = replace(description,
      'and the ratio ratio_old:ratio_new (stock split, reverse split, saham bonus, rights issue).',
      'and the ratio ratio_old:ratio_new (stock split, reverse split, saham bonus, rights issue); event_time and venue '
      || '(RUPS, public expose; RUPS annual or extraordinary and the agenda are not in the source), exercise_start and '
      || 'exercise_end (waran), offer_pct and offer_shares (tender offer); first_seen_at = when EDGE first saw the action '
      || '(not an announcement date).'),
    updated_at = CURRENT_TIMESTAMP
WHERE table_name = 'idx_event_annotation';

DO $verify$
BEGIN
    IF (SELECT count(*) FROM information_schema.columns WHERE table_schema = 'public'
        AND table_name = 'idx_event_annotation') <> 43 THEN
        RAISE EXCEPTION 'idx_event_annotation should have 43 columns';
    END IF;
    IF (SELECT count(*) FROM public.idx_event_annotation_terms_map) <> 21 THEN
        RAISE EXCEPTION 'idx_event_annotation_terms_map should hold 21 rows';
    END IF;
    IF (SELECT count(*) FROM public."AI_column_catalog" WHERE table_name = 'idx_event_annotation' AND ai_allowed
        AND column_name IN ('event_time', 'venue', 'exercise_start', 'exercise_end', 'offer_pct', 'offer_shares',
                            'first_seen_at')) <> 7 THEN
        RAISE EXCEPTION 'Expected the 7 new columns visible in AI_column_catalog';
    END IF;
    IF EXISTS (SELECT 1 FROM public.idx_event_annotation WHERE event_family = 'CORPORATE_ACTION' AND first_seen_at IS NULL) THEN
        RAISE EXCEPTION 'A corporate action row lacks first_seen_at';
    END IF;
    IF EXISTS (SELECT 1 FROM information_schema.columns c WHERE c.table_schema = 'public'
               AND c.table_name = 'idx_event_annotation'
               AND NOT EXISTS (SELECT 1 FROM public."Column_Catalog" k WHERE k.table_schema = 'public'
                               AND k.table_name = c.table_name AND k.column_name = c.column_name)) THEN
        RAISE EXCEPTION 'A column lacks its Column_Catalog row';
    END IF;
    IF (SELECT description FROM public."AI_table_catalog" WHERE table_name = 'idx_event_annotation') NOT LIKE '%offer_shares%' THEN
        RAISE EXCEPTION 'AI_table_catalog description was not extended';
    END IF;
    -- every mapped key of this migration that holds a value in an active source row lands as a non-NULL term
    IF EXISTS (SELECT 1 FROM public.stockbit_corporate_action c
               JOIN public.idx_event_annotation_terms_map m ON m.action_type = c.action_type
               JOIN public.idx_event_annotation e ON e.event_key = 'CA:' || c.corporate_action_key
               WHERE c.source_removed_at IS NULL AND nullif(btrim(c.source_payload ->> m.payload_key), '') IS NOT NULL
                 AND m.target_column IN ('event_time', 'venue', 'exercise_start', 'exercise_end', 'offer_pct', 'offer_shares')
                 AND btrim(c.source_payload ->> m.payload_key) NOT IN ('0', '0000-00-00')
                 AND CASE m.target_column WHEN 'event_time' THEN e.event_time IS NULL
                                          WHEN 'venue' THEN e.venue IS NULL
                                          WHEN 'exercise_start' THEN e.exercise_start IS NULL
                                          WHEN 'exercise_end' THEN e.exercise_end IS NULL
                                          WHEN 'offer_pct' THEN e.offer_pct IS NULL
                                          ELSE e.offer_shares IS NULL END) THEN
        RAISE EXCEPTION 'A mapped source value did not land in its typed column';
    END IF;
END
$verify$;

COMMIT;
