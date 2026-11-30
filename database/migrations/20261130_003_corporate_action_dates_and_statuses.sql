-- EXEC-CORP-ACTION F6, the fixes of check ca-check1 (the user 2026-11-30: "jalankan pengecekan 4 agents sonnet 5.5 high,
-- visual, data integrity dll Benarkan temuannya apabila ada temuan"; ERRORS M586):
--
-- 1. Placeholder dates (ca-check1 I-3). Stockbit sends a missing date as a placeholder: 0001-01-01 (26 record dates and 8
--    payment dates), 1970-01-01 (2 tender payment dates), 1116-12-07 (one). The loader kept them as real dates
--    (stockbit_events.parse_date refused only "0000..."), so the page showed "1 Jan" and sorted them first. No IDX
--    corporate action can fall before the exchange's reopening (1977-08-10) or after 2100: such a term date is stored as
--    NULL. The loader applies the same bound from now on (stockbit_events.py PLAUSIBLE_DATES); this migration mends the
--    rows already loaded and rebuilds idx_event_annotation (refresh_idx_event_annotation, first_seen_at kept).
-- 2. The reference day's status (ca-check1 D-1, D-7). corporate_action_payout() said `upcoming` when the reference day
--    was after the stock's OWN last close, so a stock whose prices stopped (PLIN, SUPR, IBST, EDGE: 13 past events) read
--    "not yet". `upcoming` now means after the market's last session (the newest last close of any stock in the same
--    call); a reference day the market has passed but the stock's prices do not reach is `no_price`. A dividend without a
--    cum and ex date, or a tender without its end date, has no reference day: `no_date` (it was `no_price`).
-- Nothing else of the function changes (the figures of every other event are the same; test_corp_actions_sql.py).
-- Expand only: one data correction of placeholder dates, one function body replaced with the same signature (its grants
-- stay), catalog text. Rollback (forward-only): the function body of 20261130_002 in a later migration; the placeholder
-- dates are not restored (they were never dates).
BEGIN;
SET LOCAL lock_timeout = '5s';
SET LOCAL statement_timeout = '5min';

DO $preflight$
BEGIN
    IF to_regprocedure('public.corporate_action_payout()') IS NULL OR to_regprocedure('public.refresh_idx_event_annotation()') IS NULL THEN
        RAISE EXCEPTION 'corporate_action_payout() or refresh_idx_event_annotation() is missing: apply 20261130_001 and 002 first';
    END IF;
END
$preflight$;

UPDATE public.stockbit_corporate_action
SET cum_date    = CASE WHEN cum_date    BETWEEN DATE '1977-08-10' AND DATE '2100-12-31' THEN cum_date END,
    ex_date     = CASE WHEN ex_date     BETWEEN DATE '1977-08-10' AND DATE '2100-12-31' THEN ex_date END,
    record_date = CASE WHEN record_date BETWEEN DATE '1977-08-10' AND DATE '2100-12-31' THEN record_date END,
    pay_date    = CASE WHEN pay_date    BETWEEN DATE '1977-08-10' AND DATE '2100-12-31' THEN pay_date END,
    start_date  = CASE WHEN start_date  BETWEEN DATE '1977-08-10' AND DATE '2100-12-31' THEN start_date END,
    end_date    = CASE WHEN end_date    BETWEEN DATE '1977-08-10' AND DATE '2100-12-31' THEN end_date END
WHERE NOT (coalesce(cum_date, DATE '2000-01-01') BETWEEN DATE '1977-08-10' AND DATE '2100-12-31'
       AND coalesce(ex_date, DATE '2000-01-01') BETWEEN DATE '1977-08-10' AND DATE '2100-12-31'
       AND coalesce(record_date, DATE '2000-01-01') BETWEEN DATE '1977-08-10' AND DATE '2100-12-31'
       AND coalesce(pay_date, DATE '2000-01-01') BETWEEN DATE '1977-08-10' AND DATE '2100-12-31'
       AND coalesce(start_date, DATE '2000-01-01') BETWEEN DATE '1977-08-10' AND DATE '2100-12-31'
       AND coalesce(end_date, DATE '2000-01-01') BETWEEN DATE '1977-08-10' AND DATE '2100-12-31');

SELECT public.refresh_idx_event_annotation();

-- FUNCTIONS-BEGIN
CREATE OR REPLACE FUNCTION public.corporate_action_payout()
RETURNS TABLE (event_key text, ticker text, event_type text, figure text, amount numeric, ratio_old numeric,
               ratio_new numeric, bonus_pct numeric, ref_date date, day_date date, day_close_stored numeric,
               day_factor numeric, day_close numeric, day_value numeric, day_status text, last_date date,
               last_close numeric, last_value numeric, last_status text)
LANGUAGE sql STABLE
AS $function$
    WITH basis AS MATERIALIZED (
        SELECT * FROM public.corporate_action_price_basis()
    ), actd AS MATERIALIZED (     -- every share-count ex date per ticker, announced ones included
        SELECT a.ticker, array_agg(a.ex_date) AS exs FROM public.idx_event_annotation AS a
        WHERE a.event_family = 'CORPORATE_ACTION' AND a.ex_date IS NOT NULL
          AND a.event_type IN ('STOCK_SPLIT', 'REVERSE_SPLIT', 'BONUS_SHARE', 'RIGHT_ISSUE', 'STOCK_DIVIDEND')
        GROUP BY a.ticker
    ), ev AS (
        SELECT e.event_key, e.ticker, e.event_type,
               CASE e.event_type WHEN 'DIVIDEND' THEN 'dividend_yield' WHEN 'TENDER_OFFER' THEN 'tender_premium'
                                 ELSE 'bonus_shares' END AS figure,
               nullif(e.amount_per_share, 0) AS amount, e.currency, e.ratio_old, e.ratio_new,
               -- dividend: the cum date (the session before the ex date when the source gives none); tender: the end
               CASE e.event_type WHEN 'DIVIDEND' THEN coalesce(e.cum_date, e.ex_date) WHEN 'TENDER_OFFER' THEN e.end_date END
                   AS ref_date,
               e.event_type = 'DIVIDEND' AND e.cum_date IS NULL AS strict_before
        FROM public.idx_event_annotation AS e
        WHERE e.event_family = 'CORPORATE_ACTION' AND e.event_type IN ('DIVIDEND', 'TENDER_OFFER', 'BONUS_SHARE')
    ), lastpx AS MATERIALIZED (
        SELECT ev.*, l.date AS last_date, l.close AS last_close
        FROM ev
        LEFT JOIN LATERAL (SELECT p.date, p.close FROM public."Price_Stock_Indonesia_IDX" AS p
                           WHERE p.ticker = ev.ticker AND p.timeframe = 'Daily' AND p.is_final
                           ORDER BY p.date DESC LIMIT 1) AS l ON true
    ), market AS (                -- the market's last session: the newest last close of any stock read here
        SELECT max(last_date) AS last_session FROM lastpx
    ), dayx AS (
        SELECT x.*, d.date AS day_date, d.close AS day_close_stored
        FROM lastpx AS x
        LEFT JOIN LATERAL (SELECT p.date, p.close FROM public."Price_Stock_Indonesia_IDX" AS p
                           WHERE x.ref_date IS NOT NULL AND x.last_date IS NOT NULL AND x.ref_date <= x.last_date
                             AND p.ticker = x.ticker AND p.timeframe = 'Daily' AND p.is_final
                             AND (p.date < x.ref_date OR (NOT x.strict_before AND p.date = x.ref_date))
                           ORDER BY p.date DESC LIMIT 1) AS d ON true
    ), basisx AS (
        SELECT x.*, coalesce(b.factor_before, 1) AS day_factor, coalesce(b.uncertain_before, false) AS uncertain,
               (SELECT max(o.ex_date) FROM basis AS o WHERE o.ticker = x.ticker AND o.ex_date <= x.day_date) AS older_ex,
               -- a share-count action between the reference date and the last close, either way (announced ones included)
               EXISTS (SELECT 1 FROM actd AS a, unnest(a.exs) AS d(ex)
                       WHERE a.ticker = x.ticker AND d.ex > least(x.ref_date, x.last_date)
                         AND d.ex <= greatest(x.ref_date, x.last_date)) AS action_between
        FROM dayx AS x
        LEFT JOIN LATERAL (SELECT b.factor_before, b.uncertain_before FROM basis AS b
                           WHERE b.ticker = x.ticker AND b.ex_date > x.day_date
                           ORDER BY b.ex_date ASC LIMIT 1) AS b ON true
    ), gridx AS (
        SELECT x.*,
               (SELECT bool_and(public.corporate_action_on_price_grid(w.close * x.day_factor))
                FROM (SELECT p.close FROM public."Price_Stock_Indonesia_IDX" AS p
                      WHERE x.day_date IS NOT NULL AND p.ticker = x.ticker AND p.timeframe = 'Daily' AND p.is_final
                        AND p.date <= x.day_date AND (x.older_ex IS NULL OR p.date >= x.older_ex)
                      ORDER BY p.date DESC LIMIT 5) AS w) AS on_grid
        FROM basisx AS x
    )
    SELECT x.event_key, x.ticker, x.event_type, x.figure, x.amount, x.ratio_old, x.ratio_new,
           CASE WHEN x.event_type = 'BONUS_SHARE' AND x.ratio_old > 0 AND x.ratio_new > 0
                THEN x.ratio_new / x.ratio_old * 100 END AS bonus_pct,
           x.ref_date, x.day_date, x.day_close_stored, x.day_factor,
           x.day_close_stored * x.day_factor AS day_close,
           CASE WHEN s.day_status = 'ok' THEN
               CASE x.event_type WHEN 'DIVIDEND' THEN x.amount / (x.day_close_stored * x.day_factor) * 100
                                 ELSE (x.amount / (x.day_close_stored * x.day_factor) - 1) * 100 END END AS day_value,
           s.day_status, x.last_date, x.last_close,
           CASE WHEN s.last_status = 'ok' THEN
               CASE x.event_type WHEN 'DIVIDEND' THEN x.amount / x.last_close * 100
                                 ELSE (x.amount / x.last_close - 1) * 100 END END AS last_value,
           s.last_status
    FROM gridx AS x
    CROSS JOIN market AS m
    CROSS JOIN LATERAL (
        SELECT CASE WHEN x.event_type = 'BONUS_SHARE' THEN NULL
                    WHEN x.amount IS NULL THEN 'no_amount'
                    WHEN x.event_type = 'DIVIDEND' AND coalesce(x.currency, 'IDR') <> 'IDR' THEN 'not_idr'
                    WHEN x.ref_date IS NULL THEN 'no_date'
                    WHEN x.last_date IS NULL THEN 'no_price'
                    WHEN x.ref_date > m.last_session THEN 'upcoming'
                    WHEN x.ref_date > x.last_date THEN 'no_price'      -- the stock's prices stop before its reference day
                    WHEN x.day_date IS NULL THEN 'before_first_price'
                    WHEN x.day_date < x.ref_date - 10 THEN 'no_price'
                    WHEN x.uncertain THEN 'basis_uncertain'
                    WHEN NOT coalesce(x.on_grid, false) THEN 'off_grid'
                    ELSE 'ok' END AS day_status,
               CASE WHEN x.event_type = 'BONUS_SHARE' THEN NULL
                    WHEN x.amount IS NULL THEN 'no_amount'
                    WHEN x.event_type = 'DIVIDEND' AND coalesce(x.currency, 'IDR') <> 'IDR' THEN 'not_idr'
                    WHEN x.last_date IS NULL OR x.last_close IS NULL OR x.last_close <= 0 THEN 'no_price'
                    WHEN x.action_between THEN 'action_between'
                    ELSE 'ok' END AS last_status
    ) AS s
$function$;
-- FUNCTIONS-END

COMMENT ON FUNCTION public.corporate_action_payout() IS
    'EXEC-CORP-ACTION (ERRORS M583, M586): one row per cash dividend, tender offer and bonus share: dividend yield (amount / close x 100) or tender premium ((offer / close - 1) x 100) on the reference session (dividend: the cum date; tender: the offer period end), the stored close turned into the price traded that day, and on the last close; each with its status (ok; upcoming: the reference day is after the market''s last session; no_date: no reference day at the source; before_first_price; no_price: no close within 10 days before the reference day, or the stock''s prices stop before it; basis_uncertain; off_grid; action_between; no_amount; not_idr); bonus_pct = new / old x 100.';

UPDATE public."Column_Catalog"
SET null_rule = rtrim(null_rule, '.') || '. A placeholder date before the IDX''s reopening (1977-08-10) or after 2100 (Stockbit''s 0001-01-01, 1970-01-01) is stored as NULL (migration 20261130_003).',
    source_code_paths = CASE WHEN 'database/migrations/20261130_003_corporate_action_dates_and_statuses.sql' = ANY (source_code_paths)
                             THEN source_code_paths
                             ELSE array_append(source_code_paths, 'database/migrations/20261130_003_corporate_action_dates_and_statuses.sql') END,
    updated_at = CURRENT_TIMESTAMP
WHERE table_schema = 'public' AND table_name IN ('stockbit_corporate_action', 'idx_event_annotation')
  AND column_name IN ('cum_date', 'ex_date', 'record_date', 'pay_date', 'start_date', 'end_date')
  AND null_rule NOT LIKE '%placeholder date before the IDX%';

UPDATE public."Table_Catalog"
SET source_code_paths = CASE WHEN 'database/migrations/20261130_003_corporate_action_dates_and_statuses.sql' = ANY (source_code_paths)
                             THEN source_code_paths
                             ELSE array_append(source_code_paths, 'database/migrations/20261130_003_corporate_action_dates_and_statuses.sql') END,
    updated_at = CURRENT_TIMESTAMP
WHERE table_schema = 'public' AND table_name IN ('idx_event_annotation', 'stockbit_corporate_action', 'Price_Stock_Indonesia_IDX');

DO $verify$
DECLARE n bigint;
BEGIN
    SELECT count(*) INTO n FROM public.idx_event_annotation
    WHERE event_family = 'CORPORATE_ACTION'
      AND (cum_date < DATE '1977-08-10' OR ex_date < DATE '1977-08-10' OR record_date < DATE '1977-08-10'
           OR pay_date < DATE '1977-08-10' OR start_date < DATE '1977-08-10' OR end_date < DATE '1977-08-10'
           OR cum_date > DATE '2100-12-31' OR ex_date > DATE '2100-12-31' OR record_date > DATE '2100-12-31'
           OR pay_date > DATE '2100-12-31' OR start_date > DATE '2100-12-31' OR end_date > DATE '2100-12-31');
    IF n > 0 THEN
        RAISE EXCEPTION '% corporate actions still hold a placeholder date', n;
    END IF;
    IF (SELECT count(*) FROM public.idx_event_annotation WHERE event_family = 'CORPORATE_ACTION' AND first_seen_at IS NULL) > 0 THEN
        RAISE EXCEPTION 'a corporate action lost its first_seen_at in the rebuild';
    END IF;
    IF (SELECT count(*) FROM public."Column_Catalog" WHERE table_schema = 'public'
        AND table_name IN ('stockbit_corporate_action', 'idx_event_annotation')
        AND column_name IN ('cum_date', 'ex_date', 'record_date', 'pay_date', 'start_date', 'end_date')
        AND null_rule LIKE '%placeholder date before the IDX%') <> 12 THEN
        RAISE EXCEPTION 'Column_Catalog null_rule not updated for the 12 date columns';
    END IF;
END
$verify$;

COMMIT;
