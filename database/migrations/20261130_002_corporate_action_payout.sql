-- EXEC-CORP-ACTION F1 (the user's go 2026-11-30, UD94 "Go."; the formula in Postgres: "B - jadi database nanti akan sudah
-- take into account yield post split right?"; ERRORS M583): the payout figures of the Corporate Actions page, one
-- formula in the database, read by the publisher and later by the AI (UD98 "A": the functions' onboarding is separate).
--
-- The stored price history (Price_Stock_Indonesia_IDX) is TradingView's split-adjusted series (ERRORS D22): every price
-- before a share-count action the history carries is divided by that action's factor. A per-share amount of the action's
-- own day (a cash dividend, a tender price) must be compared with the price traded that day, so the stored close is
-- multiplied back by the factor of every later action the history carries:
--   split, reverse split  new / old           bonus share, stock dividend  (old + new) / old
--   rights issue          from the theoretical ex-rights price: the traded cum close P = ((old + new) x A - new x
--                         exercise) / old, A the stored cum close on the scale after the newer actions; factor P / A
-- Whether the history carries an action is decided from the data, not assumed: the five sessions before its ex date
-- (after the previous action) must land on the IDX price grid with the factor (carried) or without it (not carried);
-- when both do (a whole-number split keeps a raw price on the grid), the price break at the ex date decides: a history
-- that does not carry the action falls by about its ratio there, one that carries it does not.
-- F0 (2026-11-30) found both kinds: TradingView leaves out a rights issue priced at or above the market (TOWR 2025, TRIS
-- 2019; read from the terms: the exercise price at or above the cum close), and an action after the bulk load is not
-- carried until the history is pulled again (PSSI, PPGL, BMAS Nov 2026).
-- An action whose terms are missing, or whose test is ambiguous or fails, makes every figure before it uncertain.
--
-- The IDX price grid (fractions since 2016-01-04): below Rp 200 by 1, 200-<500 by 2, 500-<2,000 by 5, 2,000-<5,000 by
-- 10, from 5,000 by 25. A recovered price is on the grid within the larger of 1e-6 x price and the smaller of
-- 0.05 % of the price and 0.4 tick (TradingView rounds its adjusted prices; FORU's TERP adjustment returns 2,560.33).
--
--   corporate_action_on_price_grid(p)   true when p is a price the exchange could trade
--   corporate_action_price_basis()      one row per ticker and ex date of share-count actions: the factor, the decision,
--                                       the cumulative factor of the closes before that ex date, and whether they are
--                                       uncertain
--   corporate_action_payout()           one row per cash dividend, tender offer and bonus share: the figure on the
--                                       reference session (dividend: the cum date; tender: the offer period's end) and on
--                                       the last close, each with its status
-- Statuses (the page shows a figure only when ok and names the reason otherwise): ok, upcoming (the reference session
-- is after the last stored close), before_first_price, no_price, basis_uncertain, off_grid, action_between (a
-- share-count action between the reference date and the last close), no_amount, not_idr.
--
-- Read-only, computed when read; no table. Expand only: three new functions; nothing else changes. EXECUTE for the
-- publisher's role and pgweb only (the AI reads them after their own onboarding, UD98).
-- Rollback (forward-only): DROP FUNCTION the three in a later migration.
BEGIN;
SET LOCAL lock_timeout = '5s';
SET LOCAL statement_timeout = '5min';

DO $preflight$
BEGIN
    IF to_regprocedure('public.corporate_action_payout()') IS NOT NULL
       OR to_regprocedure('public.corporate_action_price_basis()') IS NOT NULL
       OR to_regprocedure('public.corporate_action_on_price_grid(numeric)') IS NOT NULL THEN
        RAISE EXCEPTION 'a function of this migration already exists';
    END IF;
    IF NOT EXISTS (SELECT 1 FROM information_schema.columns WHERE table_schema = 'public'
                   AND table_name = 'idx_event_annotation' AND column_name = 'offer_pct') THEN
        RAISE EXCEPTION 'apply 20261130_001 first';
    END IF;
    IF NOT EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'terminal_market_reader') THEN
        RAISE EXCEPTION 'role terminal_market_reader is required';
    END IF;
END
$preflight$;

-- FUNCTIONS-BEGIN (the local test of verification/corp_action/ loads the text between these markers)
CREATE FUNCTION public.corporate_action_on_price_grid(p numeric)
RETURNS boolean
LANGUAGE sql IMMUTABLE PARALLEL SAFE
AS $function$
    SELECT CASE WHEN p IS NULL OR p <= 0 THEN false
                ELSE abs(p - round(p / t) * t) <= greatest(0.000001 * p, least(0.0005 * p, 0.4 * t)) END
    FROM (SELECT (CASE WHEN p < 200 THEN 1 WHEN p < 500 THEN 2 WHEN p < 2000 THEN 5 WHEN p < 5000 THEN 10 ELSE 25 END)::numeric AS t) AS g
$function$;

CREATE FUNCTION public.corporate_action_price_basis()
RETURNS TABLE (ticker text, ex_date date, event_keys text[], event_types text[], factor numeric, decision text,
               factor_before numeric, uncertain_before boolean, window_sessions integer)
LANGUAGE plpgsql STABLE
AS $function$
#variable_conflict use_column
DECLARE
    v_g record;
    v_cur text;
    v_older date;
    v_w numeric[];
    v_c numeric;
    v_f numeric;
    v_part numeric;
    v_a numeric;
    v_unc boolean;
    v_bad text;
    v_dec text;
    v_ok_c boolean;
    v_ok_n boolean;
    v_after numeric;
    v_raw numeric;
    v_r numeric;
    v_prem integer;
    v_kinds constant text[] := ARRAY['STOCK_SPLIT', 'REVERSE_SPLIT', 'BONUS_SHARE', 'RIGHT_ISSUE', 'STOCK_DIVIDEND'];
BEGIN
    -- one ordered pass over the share-count actions grouped by ticker and ex date, newest first per ticker; the previous
    -- (older) ex date by a window function and each ticker's last close read once (no per-action scan of the event table,
    -- whose insider rows share the ticker index)
    FOR v_g IN WITH acts AS (
                   SELECT e.ticker, e.ex_date, array_agg(e.event_key ORDER BY e.event_key) AS keys,
                          array_agg(e.event_type ORDER BY e.event_key) AS types,
                          array_agg(e.ratio_old ORDER BY e.event_key) AS olds,
                          array_agg(e.ratio_new ORDER BY e.event_key) AS news,
                          array_agg(e.amount_per_share ORDER BY e.event_key) AS xs
                   FROM public.idx_event_annotation AS e
                   WHERE e.event_family = 'CORPORATE_ACTION' AND e.event_type = ANY (v_kinds) AND e.ex_date IS NOT NULL
                   GROUP BY e.ticker, e.ex_date
               ), lastd AS (
                   SELECT t.ticker, (SELECT p.date FROM public."Price_Stock_Indonesia_IDX" AS p
                                     WHERE p.ticker = t.ticker AND p.timeframe = 'Daily' AND p.is_final
                                     ORDER BY p.date DESC LIMIT 1) AS last_d
                   FROM (SELECT DISTINCT a.ticker FROM acts AS a) AS t
               ), ordered AS (
                   SELECT a.*, l.last_d,
                          lead(a.ex_date) OVER (PARTITION BY a.ticker ORDER BY a.ex_date DESC) AS older_ex
                   FROM acts AS a JOIN lastd AS l ON l.ticker = a.ticker
               )
               SELECT * FROM ordered AS o WHERE o.last_d IS NOT NULL AND o.ex_date <= o.last_d
               ORDER BY o.ticker, o.ex_date DESC
    LOOP
        IF v_cur IS DISTINCT FROM v_g.ticker THEN
            v_cur := v_g.ticker;
            v_c := 1;
            v_unc := false;
        END IF;
        v_older := v_g.older_ex;
        -- the five sessions before the ex date, after the previous action (the window never crosses one)
        SELECT array_agg(x.close ORDER BY x.date DESC) INTO v_w
        FROM (SELECT p.date, p.close FROM public."Price_Stock_Indonesia_IDX" AS p
              WHERE p.ticker = v_g.ticker AND p.timeframe = 'Daily' AND p.is_final AND p.date < v_g.ex_date
                AND (v_older IS NULL OR p.date >= v_older)
              ORDER BY p.date DESC LIMIT 5) AS x;
        v_f := 1;
        v_bad := NULL;
        v_prem := 0;
        IF v_w IS NULL THEN
            v_bad := 'no_price';
        ELSE
            FOR i IN 1 .. array_length(v_g.keys, 1) LOOP
                IF v_g.olds[i] IS NULL OR v_g.news[i] IS NULL OR v_g.olds[i] <= 0 OR v_g.news[i] <= 0 THEN
                    v_bad := 'no_terms';
                    EXIT;
                END IF;
                IF v_g.types[i] IN ('STOCK_SPLIT', 'REVERSE_SPLIT') THEN
                    v_part := v_g.news[i] / v_g.olds[i];
                ELSIF v_g.types[i] IN ('BONUS_SHARE', 'STOCK_DIVIDEND') THEN
                    v_part := (v_g.olds[i] + v_g.news[i]) / v_g.olds[i];
                ELSE
                    IF v_g.xs[i] IS NULL OR v_g.xs[i] <= 0 THEN
                        v_bad := 'no_terms';
                        EXIT;
                    END IF;
                    v_a := v_w[1] * v_c * v_f;          -- the stored cum close on the scale after the newer actions
                    IF v_g.xs[i] >= v_a THEN
                        -- a rights issue at or above the market price has no theoretical drop and TradingView does
                        -- not adjust for it (F0 2026-11-30: TOWR 2025, TRIS 2019, KMTR 2019, AGRO, BNBA, BBYB, CCSI):
                        -- the exercise price at or above the stored cum close means it is at or above the traded one
                        -- too (the stored close is the traded price or the theoretical one between it and the exercise)
                        v_part := 1;
                        v_prem := v_prem + 1;
                    ELSE
                        v_part := ((v_g.olds[i] + v_g.news[i]) * v_a - v_g.news[i] * v_g.xs[i]) / v_g.olds[i] / v_a;
                        IF v_part <= 0 THEN
                            v_bad := 'no_terms';
                            EXIT;
                        END IF;
                    END IF;
                END IF;
                v_f := v_f * v_part;
            END LOOP;
        END IF;
        IF v_bad IS NOT NULL THEN
            v_dec := v_bad;
            v_unc := true;
        ELSIF v_prem = array_length(v_g.keys, 1) THEN
            v_dec := 'not_carried';                   -- rights at or above the market only
        ELSE
            v_ok_c := NOT EXISTS (SELECT 1 FROM unnest(v_w) AS w(v)
                                  WHERE NOT public.corporate_action_on_price_grid(w.v * v_c * v_f));
            v_ok_n := NOT EXISTS (SELECT 1 FROM unnest(v_w) AS w(v)
                                  WHERE NOT public.corporate_action_on_price_grid(w.v * v_c));
            IF v_ok_c AND NOT v_ok_n THEN
                v_dec := 'carried';
                v_c := v_c * v_f;
            ELSIF v_ok_n AND NOT v_ok_c THEN
                v_dec := 'not_carried';
            ELSIF v_ok_c AND v_ok_n AND abs(v_f - 1) < 0.0005 THEN
                v_dec := 'carried';                   -- indistinguishable and immaterial
                v_c := v_c * v_f;
            ELSIF v_ok_c AND v_ok_n THEN
                -- both land on the grid (a split of whole numbers keeps a raw price on it): the price break at the ex
                -- date decides. A history that does not carry the action falls by about the action's own ratio
                -- (1 / factor; for rights the ex-rights price over the cum close); one that carries it does not.
                SELECT p.close INTO v_after FROM public."Price_Stock_Indonesia_IDX" AS p
                WHERE p.ticker = v_g.ticker AND p.timeframe = 'Daily' AND p.is_final AND p.date >= v_g.ex_date
                ORDER BY p.date ASC LIMIT 1;
                v_raw := 1 / v_f;
                IF array_length(v_g.keys, 1) = 1 AND v_g.types[1] = 'RIGHT_ISSUE' THEN
                    v_a := v_w[1] * v_c;
                    v_raw := (v_g.olds[1] * v_a + v_g.news[1] * v_g.xs[1]) / ((v_g.olds[1] + v_g.news[1]) * v_a);
                END IF;
                v_r := CASE WHEN v_after > 0 AND v_w[1] > 0 THEN v_after / v_w[1] END;
                IF v_r IS NOT NULL AND v_raw > 0 AND abs(ln(v_raw)) >= 0.05 THEN
                    IF abs(ln(v_r)) < abs(ln(v_r) - ln(v_raw)) THEN
                        v_dec := 'carried';
                        v_c := v_c * v_f;
                    ELSE
                        v_dec := 'not_carried';
                    END IF;
                ELSE
                    v_dec := 'ambiguous';
                    v_unc := true;
                END IF;
            ELSE
                v_dec := 'unverified';
                v_unc := true;
            END IF;
        END IF;
        ticker := v_g.ticker;
        ex_date := v_g.ex_date;
        event_keys := v_g.keys;
        event_types := v_g.types;
        factor := v_f;
        decision := v_dec;
        factor_before := v_c;
        uncertain_before := v_unc;
        window_sessions := coalesce(array_length(v_w, 1), 0);
        RETURN NEXT;
    END LOOP;
END
$function$;

CREATE FUNCTION public.corporate_action_payout()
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
    ), lastpx AS (
        SELECT ev.*, l.date AS last_date, l.close AS last_close
        FROM ev
        LEFT JOIN LATERAL (SELECT p.date, p.close FROM public."Price_Stock_Indonesia_IDX" AS p
                           WHERE p.ticker = ev.ticker AND p.timeframe = 'Daily' AND p.is_final
                           ORDER BY p.date DESC LIMIT 1) AS l ON true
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
    CROSS JOIN LATERAL (
        SELECT CASE WHEN x.event_type = 'BONUS_SHARE' THEN NULL
                    WHEN x.amount IS NULL THEN 'no_amount'
                    WHEN x.event_type = 'DIVIDEND' AND coalesce(x.currency, 'IDR') <> 'IDR' THEN 'not_idr'
                    WHEN x.last_date IS NULL OR x.ref_date IS NULL THEN 'no_price'
                    WHEN x.ref_date > x.last_date THEN 'upcoming'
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

COMMENT ON FUNCTION public.corporate_action_on_price_grid(numeric) IS
    'EXEC-CORP-ACTION: true when p lands on the IDX price grid (fractions since 2016: <200 by 1, <500 by 2, <2,000 by 5, <5,000 by 10, else 25) within max(1e-6 p, min(0.05% of p, 0.4 tick)).';
COMMENT ON FUNCTION public.corporate_action_price_basis() IS
    'EXEC-CORP-ACTION (ERRORS M583): per ticker and ex date of share-count actions (split, reverse split, bonus, rights, stock dividend), newest first: the factor, whether the stored price history carries it (decided on the price grid of the five sessions before the ex date), the cumulative factor that turns a stored close before that ex date into the price traded that day, and whether those closes are uncertain.';
COMMENT ON FUNCTION public.corporate_action_payout() IS
    'EXEC-CORP-ACTION (ERRORS M583): one row per cash dividend, tender offer and bonus share: dividend yield (amount / close x 100) or tender premium ((offer / close - 1) x 100) on the reference session (dividend: the cum date; tender: the offer period end), the stored close turned into the price traded that day, and on the last close; each with its status (ok, upcoming, before_first_price, no_price, basis_uncertain, off_grid, action_between, no_amount, not_idr); bonus_pct = new / old x 100.';

REVOKE ALL ON FUNCTION public.corporate_action_on_price_grid(numeric), public.corporate_action_price_basis(),
    public.corporate_action_payout() FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.corporate_action_on_price_grid(numeric), public.corporate_action_price_basis(),
    public.corporate_action_payout() TO terminal_market_reader;
DO $grant$ BEGIN
    IF EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'pgweb_reader') THEN
        GRANT EXECUTE ON FUNCTION public.corporate_action_on_price_grid(numeric), public.corporate_action_price_basis(),
            public.corporate_action_payout() TO pgweb_reader;
    END IF;
    EXECUTE format('GRANT EXECUTE ON FUNCTION public.corporate_action_on_price_grid(numeric), '
                   'public.corporate_action_price_basis(), public.corporate_action_payout() TO %I', current_user);
END $grant$;

UPDATE public."Table_Catalog"
SET related_functions = (SELECT array_agg(DISTINCT f ORDER BY f) FROM unnest(coalesce(related_functions, ARRAY[]::text[])
                         || ARRAY['corporate_action_on_price_grid', 'corporate_action_price_basis', 'corporate_action_payout']) AS f),
    source_code_paths = CASE WHEN 'database/migrations/20261130_002_corporate_action_payout.sql' = ANY (source_code_paths)
                             THEN source_code_paths
                             ELSE array_append(source_code_paths, 'database/migrations/20261130_002_corporate_action_payout.sql') END,
    updated_at = CURRENT_TIMESTAMP
WHERE table_schema = 'public' AND table_name IN ('idx_event_annotation', 'Price_Stock_Indonesia_IDX');

DO $verify$
BEGIN
    IF (SELECT count(*) FROM public."Table_Catalog" WHERE table_schema = 'public'
        AND table_name IN ('idx_event_annotation', 'Price_Stock_Indonesia_IDX')
        AND 'corporate_action_payout' = ANY (related_functions)) <> 2 THEN
        RAISE EXCEPTION 'related_functions not registered';
    END IF;
    IF NOT public.corporate_action_on_price_grid(1190) OR public.corporate_action_on_price_grid(1180.98)
       OR NOT public.corporate_action_on_price_grid(2560.33) OR public.corporate_action_on_price_grid(475.5) THEN
        RAISE EXCEPTION 'the price grid does not read the known cases';
    END IF;
END
$verify$;

COMMIT;
