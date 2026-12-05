-- EXEC-BROKER-PNL P1 (the user's go 2026-12-05: "setuju UD126, go P0 sampai P6"; decisions UD116-UD126; build contract
-- verification/broker_pnl/CONTRACT.md sections 2 and 4): the derived tables of the Broker P&L page.
--
-- What it holds
--   "Feature_09_Broker_Basis": the publisher's broker basis decisions (apps/terminal-publisher/publisher.py broker_basis,
--     EXEC-BACKTEST-REVAMP P9; one implementation), one row per corporate action from 2025-01-02 to the broker date. A
--     `terms` action means the published prices carry it and the broker lots do not: the lots of every date before its ex
--     date are multiplied by `factor` and the prices divided by it (the value unchanged), the Backtest's convention
--     (apps/edge-bff/backtest/src/core/datafile.ts onPriceBasis).
--   "Feature_09_Broker_Position": one row per broker-side (stock x broker x investor type D/F) per preset period (20D, 1M,
--     3M, 6M, YTD) ending on the newest broker date: the walk of CONTRACT section 4 (inventory 0 on the period's first
--     session, UD116): lots held, average cost, buys, sells, potential realized and unrealized P&L, the rupiah traded on
--     down and up days, status (underwater, in profit, flat), dominant behaviour, and the side's net value per session
--     it traded on (sparse: day_index, day_net_value).
--   "Feature_09_Broker_Series": one row per stock per preset period: the stock's last close, price change over the
--     period, and per session its daily return and traded value (the sum of the Regular board's broker buy value), the
--     inputs of Corr. under any filter (feature_09_stock_figures) without reading Feature 05 again.
--   "Feature_09_Broker_Stock": one row per stock per preset period per (investor all/D/F, show all/uw/pf): the per-stock
--     figures of the page's default filters (the prototype's compute(), AUDIT.md F-12..F-23).
--   Functions: feature_09_universe() (UD119, the common stocks), feature_09_sessions(from, to) (the broker dates),
--     feature_09_walk (the ordered walk aggregate) with its step, feature_09_product (the basis factor product),
--     feature_09_positions(from, to, tickers) (the one implementation of the walk: the refresh and terminal-api's Custom
--     route), feature_09_stock_days(from, to, tickers) (the per-stock series), feature_09_stock_figures(...) (the one
--     implementation of the per-stock figures: the refresh's Stock rows and feature_09_aggregate), feature_09_aggregate
--     (terminal-api's broker pick and behaviour route) and refresh_feature_09(as_of, basis) (the publisher's refresh,
--     SECURITY DEFINER, executed through the NOLOGIN role broker_pnl_refresher granted to terminal_publisher_login).
--
-- Conventions (CONTRACT sections 0, 2 and 4; BROKER_PNL_FORMULAS.md explains them in plain Indonesian)
--   * Sessions are the broker dates (distinct trade_date of Feature 05, any board, by a skip scan of its trade_date
--     index); a preset is the newest 20 (20D), 21 (1M), 63 (3M) or 126 (6M) sessions ending on the as-of date, or every
--     session of its calendar year (YTD), cut to the dates within 400 days (UD121: the page ends at the broker date).
--   * Regular board only (UD117); common stocks only (UD119: IDX_Stock_Universe "Security Type" = 'stock').
--   * Per broker-side row of a session with buy_lots <> sell_lots: n = (buy_lots - sell_lots) x F, px = (buy_value /
--     (buy_lots x 100)) / F on a net-buy day, (sell_value / (sell_lots x 100)) / F on a net-sell day; F = the product, in
--     ex-date order, of the factors of the `terms` actions of Feature_09_Broker_Basis whose ex_date is after the session
--     (every such action, also after the period: the stored closes carry them all); F = 1 without one.
--   * Up day: the stock's final close on the session >= its own previous final close; a session without a close, or a
--     close without an earlier one, counts as up (unchanged). The last close is the stock's latest final close on or
--     before the as-of date; a stock without any close is left out (no valuation).
--   * Sums over broker-sides run in (broker, investor_type) order and the walk in date order, so a rerun on the same
--     inputs writes the same bits.
--
-- Size and cost (P0 measurement, CONTRACT section 1; this migration's DRYRUN/APPLY jobs in DATABASE_CHANGELOG.md):
--   Position about 270,000 rows over the five presets (44k-69k each); its sparse day arrays hold one entry per traded
--   session. Stock about 40,000 rows, Series about 4,500. The refresh replaces every row in one transaction (DELETE and
--   INSERT; readers keep the old snapshot until it commits) and takes about a minute (the P0 walks: 5-22 s per preset):
--   the caller raises its statement_timeout (the publisher's login defaults to 120 s). A refresh reads every Regular
--   broker row of the newest YTD/6M window: a large read (AGENTS.md "Postgres memory after large updates").
-- Indexes: the primary keys only. Every reader filters by (as_of, period_key) first: the publisher reads a whole period,
--   feature_09_aggregate one period's rows (EXPLAIN in DATABASE_CHANGELOG.md, the APPLY job).
--
-- Catalog: Table_Catalog (category Feature, VERIFIED), Column_Catalog and Feature_Catalog v1 for every column
-- (CALCULATION_VERIFIED on the local rehearsal against the prototype's own compute(), verification/broker_pnl/db/
-- REHEARSAL.md). No Feature_Relationship_Catalog row and not exposed to the AI (no AI_* rows, no grant to
-- market_ai_sql_reader; EXECUTE of every function revoked from PUBLIC).
-- Grants: SELECT on the four tables and EXECUTE of the read functions to terminal_market_reader (the publisher and
-- terminal-api) and pgweb_reader; EXECUTE of refresh_feature_09 to broker_pnl_refresher only (and the owner).
-- Expand-only: new tables, functions and one NOLOGIN role; nothing the live site's code reads changes.
BEGIN;
SET LOCAL lock_timeout = '10s';
SET LOCAL statement_timeout = '5min';

DO $preflight$
BEGIN
    IF to_regclass('public."Feature_09_Broker_Position"') IS NOT NULL OR to_regclass('public."Feature_09_Broker_Basis"') IS NOT NULL
       OR to_regclass('public."Feature_09_Broker_Stock"') IS NOT NULL OR to_regclass('public."Feature_09_Broker_Series"') IS NOT NULL THEN
        RAISE EXCEPTION 'a Feature_09_Broker_* table already exists: reconcile before applying';
    END IF;
    IF EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'broker_pnl_refresher') THEN
        RAISE EXCEPTION 'role broker_pnl_refresher already exists: reconcile before applying';
    END IF;
    IF to_regclass('public."Feature_05_Foreign_Domestic_Broker_Detail"') IS NULL OR to_regclass('public."Price_Stock_Indonesia_IDX"') IS NULL
       OR to_regclass('public."IDX_Stock_Universe"') IS NULL THEN
        RAISE EXCEPTION 'Feature 05, the price table and IDX_Stock_Universe are required first';
    END IF;
    IF NOT EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'terminal_market_reader')
       OR NOT EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'pgweb_reader')
       OR NOT EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'terminal_publisher_login') THEN
        RAISE EXCEPTION 'roles terminal_market_reader, pgweb_reader and terminal_publisher_login are required';
    END IF;
    IF (SELECT tableowner FROM pg_tables WHERE schemaname = 'public' AND tablename = 'Feature_05_Foreign_Domestic_Broker_Detail')
       IS DISTINCT FROM current_user THEN
        RAISE EXCEPTION 'apply this migration as the owner of the Feature tables (Feature_05_Foreign_Domestic_Broker_Detail): refresh_feature_09 runs with its rights';
    END IF;
END
$preflight$;

CREATE ROLE broker_pnl_refresher NOLOGIN;
COMMENT ON ROLE broker_pnl_refresher IS
    'EXEC-BROKER-PNL: may run public.refresh_feature_09 (SECURITY DEFINER) and nothing else; granted to terminal_publisher_login.';

-- ---------------------------------------------------------------------------------------------------------------
-- tables
CREATE TABLE public."Feature_09_Broker_Basis" (
    ticker text NOT NULL,
    ex_date date NOT NULL,
    event_type text NOT NULL,
    factor double precision NOT NULL,
    status text NOT NULL,
    decided date,
    written_at timestamp with time zone NOT NULL DEFAULT clock_timestamp(),
    CONSTRAINT "Feature_09_Broker_Basis_pkey" PRIMARY KEY (ticker, ex_date, event_type),
    CONSTRAINT "Feature_09_Broker_Basis_status_check" CHECK (status = ANY (ARRAY['terms', 'same', 'pending', 'unresolved'])),
    CONSTRAINT "Feature_09_Broker_Basis_factor_check" CHECK (factor > 0 AND factor < 'Infinity'::double precision
                                                              AND (status = 'terms' OR factor = 1)),
    CONSTRAINT "Feature_09_Broker_Basis_decided_check" CHECK ((status = 'pending') = (decided IS NULL) AND (decided IS NULL OR decided >= ex_date)),
    CONSTRAINT "Feature_09_Broker_Basis_text_check" CHECK (ticker ~ '^[A-Z0-9]{1,12}$' AND btrim(event_type) <> '')
);
COMMENT ON TABLE public."Feature_09_Broker_Basis" IS
 'EXEC-BROKER-PNL: the broker basis decisions of terminal-publisher (broker_basis, EXEC-BACKTEST-REVAMP P9) for the price-'
 'affecting corporate actions from 2025-01-02 to the broker date; a terms action multiplies the broker lots of every date '
 'before its ex date by factor and divides the broker prices by it. Replaced by refresh_feature_09(date, jsonb).';

CREATE TABLE public."Feature_09_Broker_Position" (
    as_of date NOT NULL,
    period_key text NOT NULL,
    period_start date NOT NULL,
    ticker text NOT NULL,
    broker text NOT NULL,
    investor_type text NOT NULL,
    inv_lots double precision NOT NULL,
    avg_cost double precision NOT NULL,
    buy_lots double precision NOT NULL,
    buy_value double precision NOT NULL,
    sell_lots double precision NOT NULL,
    sell_value double precision NOT NULL,
    realized_value double precision NOT NULL,
    dip_buy double precision NOT NULL,
    dip_sell double precision NOT NULL,
    rally_buy double precision NOT NULL,
    rally_sell double precision NOT NULL,
    net_value double precision NOT NULL,
    last_close double precision NOT NULL,
    status text NOT NULL,
    behaviour text NOT NULL,
    unrealized_value double precision NOT NULL,
    day_index smallint[] NOT NULL,
    day_net_value double precision[] NOT NULL,
    calculated_at timestamp with time zone NOT NULL,
    CONSTRAINT "Feature_09_Broker_Position_pkey" PRIMARY KEY (as_of, period_key, ticker, broker, investor_type),
    CONSTRAINT "Feature_09_Broker_Position_period_check" CHECK (period_key = ANY (ARRAY['20D', '1M', '3M', '6M', 'YTD'])
                                                                 AND period_start <= as_of),
    CONSTRAINT "Feature_09_Broker_Position_side_check" CHECK (investor_type = ANY (ARRAY['D', 'F']) AND btrim(broker) <> ''),
    CONSTRAINT "Feature_09_Broker_Position_lots_check" CHECK (inv_lots >= 0 AND avg_cost >= 0 AND buy_lots >= 0 AND sell_lots >= 0
                                                               AND buy_value >= 0 AND sell_value >= 0 AND (buy_lots > 0 OR sell_lots > 0)
                                                               AND (inv_lots > 0 OR avg_cost = 0) AND last_close >= 0),
    CONSTRAINT "Feature_09_Broker_Position_status_check" CHECK (status = ANY (ARRAY['uw', 'pf', 'flat'])
                                                                 AND (status = 'flat') = (inv_lots = 0)),
    CONSTRAINT "Feature_09_Broker_Position_behaviour_check" CHECK (behaviour = ANY (ARRAY['dipadd', 'dipsell', 'rallyadd', 'rallysell'])),
    CONSTRAINT "Feature_09_Broker_Position_days_check" CHECK (cardinality(day_index) = cardinality(day_net_value)
                                                               AND cardinality(day_index) > 0)
);
COMMENT ON TABLE public."Feature_09_Broker_Position" IS
 'EXEC-BROKER-PNL: per broker-side (stock, broker, investor type D/F) and preset period (20D, 1M, 3M, 6M, YTD) ending on '
 'the newest broker date, the inventory walk from 0 on the period''s first session (Regular board, common stocks, broker '
 'lots and prices on the published prices'' basis): lots held, average cost, buys, sells, potential realized and '
 'unrealized P&L, rupiah on down and up days, status, dominant behaviour and the net value per traded session. Written '
 'by refresh_feature_09(date, jsonb); the rows of the previous date are replaced.';

CREATE TABLE public."Feature_09_Broker_Series" (
    as_of date NOT NULL,
    period_key text NOT NULL,
    period_start date NOT NULL,
    ticker text NOT NULL,
    sessions integer NOT NULL,
    last_close double precision NOT NULL,
    price_change double precision,
    traded_value double precision NOT NULL,
    daily_return double precision[] NOT NULL,
    daily_traded_value double precision[] NOT NULL,
    calculated_at timestamp with time zone NOT NULL,
    CONSTRAINT "Feature_09_Broker_Series_pkey" PRIMARY KEY (as_of, period_key, ticker),
    CONSTRAINT "Feature_09_Broker_Series_period_check" CHECK (period_key = ANY (ARRAY['20D', '1M', '3M', '6M', 'YTD'])
                                                               AND period_start <= as_of),
    CONSTRAINT "Feature_09_Broker_Series_days_check" CHECK (sessions > 0 AND cardinality(daily_return) = sessions
                                                             AND cardinality(daily_traded_value) = sessions
                                                             AND traded_value >= 0 AND last_close >= 0)
);
COMMENT ON TABLE public."Feature_09_Broker_Series" IS
 'EXEC-BROKER-PNL: per stock and preset period ending on the newest broker date, the last close, the price change over '
 'the period and per session the daily return and the traded value (Regular board broker buy value): the stock-level '
 'inputs of the Broker P&L figures (Corr., Net / value). Written by refresh_feature_09(date, jsonb).';

CREATE TABLE public."Feature_09_Broker_Stock" (
    as_of date NOT NULL,
    period_key text NOT NULL,
    period_start date NOT NULL,
    ticker text NOT NULL,
    investor_key text NOT NULL,
    show_key text NOT NULL,
    sides integer NOT NULL,
    n_uw integer NOT NULL,
    n_pf integer NOT NULL,
    uw_loss double precision NOT NULL,
    uw_cost double precision NOT NULL,
    pf_gain double precision NOT NULL,
    pf_cost double precision NOT NULL,
    realized double precision NOT NULL,
    nearest_cost double precision,
    loss_d double precision NOT NULL,
    loss_f double precision NOT NULL,
    gain_d double precision NOT NULL,
    gain_f double precision NOT NULL,
    held_lots double precision NOT NULL,
    held_cost double precision NOT NULL,
    unrealized double precision NOT NULL,
    group_net_lots double precision NOT NULL,
    net_value double precision NOT NULL,
    traded_value double precision NOT NULL,
    up_share double precision,
    corr double precision,
    price_change double precision,
    last_close double precision NOT NULL,
    calculated_at timestamp with time zone NOT NULL,
    CONSTRAINT "Feature_09_Broker_Stock_pkey" PRIMARY KEY (as_of, period_key, ticker, investor_key, show_key),
    CONSTRAINT "Feature_09_Broker_Stock_keys_check" CHECK (period_key = ANY (ARRAY['20D', '1M', '3M', '6M', 'YTD'])
                                                            AND investor_key = ANY (ARRAY['all', 'D', 'F'])
                                                            AND show_key = ANY (ARRAY['all', 'uw', 'pf']) AND period_start <= as_of),
    CONSTRAINT "Feature_09_Broker_Stock_counts_check" CHECK (sides > 0 AND n_uw >= 0 AND n_pf >= 0 AND n_uw + n_pf <= sides
                                                              AND uw_loss <= 0 AND pf_gain >= 0 AND uw_cost >= 0 AND pf_cost >= 0
                                                              AND held_lots >= 0 AND held_cost >= 0 AND traded_value >= 0
                                                              AND (nearest_cost IS NULL) = (n_uw = 0)
                                                              AND (up_share IS NULL OR up_share BETWEEN 0 AND 1)
                                                              AND (corr IS NULL OR corr BETWEEN -1.000001 AND 1.000001))
);
COMMENT ON TABLE public."Feature_09_Broker_Stock" IS
 'EXEC-BROKER-PNL: per stock, preset period and default filter (investor all/D/F x show all/uw/pf) on the newest broker '
 'date, the Broker P&L table figures: broker-sides underwater and in profit, their loss, gain and cost, potential '
 'realized and unrealized P&L, nearest underwater cost, domestic/foreign split, lots held and their cost, group net lots '
 'and value, traded value, up share, Corr. and the price change. Written by refresh_feature_09(date, jsonb) through '
 'feature_09_stock_figures, the function feature_09_aggregate uses for other filters.';

-- ---------------------------------------------------------------------------------------------------------------
-- functions
CREATE FUNCTION public.feature_09_universe()
RETURNS TABLE (ticker text)
LANGUAGE sql STABLE
AS $function$
    -- UD119: the common stocks of EDGE's list (no warrants, rights, funds or indices)
    SELECT s."Ticker"::text FROM public."IDX_Stock_Universe" AS s WHERE s."Security Type" = 'stock'
$function$;
COMMENT ON FUNCTION public.feature_09_universe() IS
    'EXEC-BROKER-PNL UD119: the stocks of the Broker P&L page, IDX_Stock_Universe "Security Type" stock (common stocks; warrants, rights, funds and indices out).';

CREATE FUNCTION public.feature_09_sessions(p_from date, p_to date)
RETURNS date[]
LANGUAGE sql STABLE
AS $function$
    -- the broker dates of [p_from, p_to] in order: one min(trade_date) probe of the trade_date index per date (a skip
    -- scan), never a DISTINCT over the table
    WITH RECURSIVE r(d) AS (
        SELECT min(b.trade_date) FROM public."Feature_05_Foreign_Domestic_Broker_Detail" AS b
        WHERE b.trade_date >= p_from AND b.trade_date <= p_to
        UNION ALL
        SELECT (SELECT min(b.trade_date) FROM public."Feature_05_Foreign_Domestic_Broker_Detail" AS b
                WHERE b.trade_date > r.d AND b.trade_date <= p_to)
        FROM r WHERE r.d IS NOT NULL
    )
    SELECT coalesce(array_agg(r.d ORDER BY r.d) FILTER (WHERE r.d IS NOT NULL), '{}'::date[]) FROM r
$function$;
COMMENT ON FUNCTION public.feature_09_sessions(date, date) IS
    'EXEC-BROKER-PNL: the sessions of the Broker P&L page between two dates, the distinct trade dates of Feature 05 (any board), in order.';

CREATE FUNCTION public.feature_09_walk_step(s double precision[], n double precision, px double precision, up boolean)
RETURNS double precision[]
LANGUAGE plpgsql IMMUTABLE PARALLEL SAFE
AS $function$
DECLARE
    inv double precision := s[1];
    avg double precision := s[2];
    q double precision;
    m double precision;
    v double precision;
BEGIN
    -- CONTRACT section 4, the prototype's compute() (edge-broker-pnl-final.html 1370-1374), in this order of operations:
    -- s = {1 inv, 2 avg, 3 buy_lots, 4 buy_value, 5 sell_lots, 6 sell_value, 7 realized, 8 dip_buy, 9 dip_sell,
    --      10 rally_buy, 11 rally_sell, 12 net_value}
    IF n > 0 THEN
        avg := (avg * inv + px * n) / (inv + n);
        inv := inv + n;
        s[3] := s[3] + n;
        s[4] := s[4] + n * px * 100;
    ELSIF n < 0 THEN
        q := -n;
        s[5] := s[5] + q;
        s[6] := s[6] + q * px * 100;
        m := least(q, inv);                  -- a sell beyond the lots held moves nothing past them
        s[7] := s[7] + m * (px - avg) * 100;
        inv := inv - m;
        IF inv = 0 THEN
            avg := 0;
        END IF;
    END IF;
    v := abs(n) * px * 100;
    IF n > 0 THEN
        IF up THEN s[10] := s[10] + v; ELSE s[8] := s[8] + v; END IF;
    ELSIF n < 0 THEN
        IF up THEN s[11] := s[11] + v; ELSE s[9] := s[9] + v; END IF;
    END IF;
    s[12] := s[12] + n * px * 100;
    s[1] := inv;
    s[2] := avg;
    RETURN s;
END
$function$;
COMMENT ON FUNCTION public.feature_09_walk_step(double precision[], double precision, double precision, boolean) IS
    'EXEC-BROKER-PNL: one session of the broker-side walk (the state transition of feature_09_walk).';

CREATE AGGREGATE public.feature_09_walk(double precision, double precision, boolean) (
    SFUNC = public.feature_09_walk_step,
    STYPE = double precision[],
    INITCOND = '{0,0,0,0,0,0,0,0,0,0,0,0}'
);
COMMENT ON AGGREGATE public.feature_09_walk(double precision, double precision, boolean) IS
    'EXEC-BROKER-PNL: the broker-side walk (net lots, price, up day ORDER BY session) -> {inv, avg, buy_lots, buy_value, sell_lots, sell_value, realized, dip_buy, dip_sell, rally_buy, rally_sell, net_value}.';

CREATE AGGREGATE public.feature_09_product(double precision) (
    SFUNC = float8mul,
    STYPE = double precision,
    INITCOND = '1'
);
COMMENT ON AGGREGATE public.feature_09_product(double precision) IS
    'EXEC-BROKER-PNL: the product of the broker basis factors (ORDER BY ex_date), 1 for none.';

CREATE FUNCTION public.feature_09_positions(p_from date, p_to date, p_tickers text[] DEFAULT NULL)
RETURNS TABLE (period_start date, ticker text, broker text, investor_type text, inv_lots double precision,
               avg_cost double precision, buy_lots double precision, buy_value double precision, sell_lots double precision,
               sell_value double precision, realized_value double precision, dip_buy double precision,
               dip_sell double precision, rally_buy double precision, rally_sell double precision, net_value double precision,
               last_close double precision, status text, behaviour text, unrealized_value double precision,
               day_index smallint[], day_net_value double precision[])
LANGUAGE plpgsql STABLE
SET search_path = pg_catalog, public
AS $function$
#variable_conflict use_column
DECLARE
    v_ses date[];
    v_prev date;
    v_tickers text[];
BEGIN
    IF p_from IS NULL OR p_to IS NULL OR p_from > p_to THEN
        RAISE EXCEPTION 'feature_09_positions: a period with from on or before to is required (got % to %)', p_from, p_to;
    END IF;
    v_ses := public.feature_09_sessions(p_from, p_to);
    IF cardinality(v_ses) = 0 THEN
        RETURN;
    END IF;
    -- the broker date before the period: its close is the price change's base and the first session's previous close
    SELECT max(b.trade_date) INTO v_prev FROM public."Feature_05_Foreign_Domestic_Broker_Detail" AS b
    WHERE b.trade_date < v_ses[1];
    SELECT array_agg(u.ticker ORDER BY u.ticker) INTO v_tickers FROM public.feature_09_universe() AS u
    WHERE p_tickers IS NULL OR u.ticker = ANY (p_tickers);
    IF v_tickers IS NULL THEN
        RETURN;
    END IF;
    RETURN QUERY
    WITH ses AS MATERIALIZED (
        SELECT x.d, (x.o - 1)::smallint AS i FROM unnest(v_ses) WITH ORDINALITY AS x(d, o)
    ), bf AS MATERIALIZED (       -- per stock and session: the product of the terms factors of the actions after it
        SELECT k.ticker, ses.d, public.feature_09_product(k.factor ORDER BY k.ex_date, k.event_type) AS f
        FROM public."Feature_09_Broker_Basis" AS k JOIN ses ON k.ex_date > ses.d
        WHERE k.status = 'terms' AND k.factor <> 1 AND k.ticker = ANY (v_tickers)
        GROUP BY k.ticker, ses.d
    ), cl AS MATERIALIZED (       -- each stock's last final close on or before the broker date before the period, then
        SELECT z.ticker, z.date, z.close, lag(z.close) OVER (PARTITION BY z.ticker ORDER BY z.date) AS prev
        FROM (                    -- its final closes through p_to; prev = its own previous final close
            SELECT t.ticker, s.date, s.close FROM unnest(v_tickers) AS t(ticker)
            CROSS JOIN LATERAL (SELECT p.date, p.close::double precision AS close FROM public."Price_Stock_Indonesia_IDX" AS p
                                WHERE p.ticker = t.ticker AND p.timeframe = 'Daily' AND p.is_final
                                  AND p.date <= coalesce(v_prev, v_ses[1] - 1)
                                ORDER BY p.date DESC LIMIT 1) AS s
            UNION ALL
            SELECT p.ticker::text, p.date, p.close::double precision FROM public."Price_Stock_Indonesia_IDX" AS p
            WHERE p.ticker = ANY (v_tickers) AND p.timeframe = 'Daily' AND p.is_final
              AND p.date > coalesce(v_prev, v_ses[1] - 1) AND p.date <= p_to
        ) AS z
    ), lastc AS (
        SELECT DISTINCT ON (c.ticker) c.ticker, c.close FROM cl AS c ORDER BY c.ticker, c.date DESC
    ), f AS (
        SELECT b.ticker::text AS ticker, b.broker::text AS broker,
               CASE b.investor_type WHEN 'Domestic' THEN 'D' ELSE 'F' END AS investor_type, ses.i, b.trade_date AS d,
               (b.buy_lots - b.sell_lots)::double precision * coalesce(bf.f, 1) AS n,
               CASE WHEN b.buy_lots > b.sell_lots THEN b.buy_value::double precision / (b.buy_lots::double precision * 100)
                    ELSE b.sell_value::double precision / (b.sell_lots::double precision * 100) END / coalesce(bf.f, 1) AS px,
               coalesce(c.close >= c.prev, true) AS up
        FROM public."Feature_05_Foreign_Domestic_Broker_Detail" AS b
        JOIN ses ON ses.d = b.trade_date
        LEFT JOIN bf ON bf.ticker = b.ticker AND bf.d = b.trade_date
        LEFT JOIN cl AS c ON c.ticker = b.ticker AND c.date = b.trade_date
        WHERE b.ticker = ANY (v_tickers) AND b.trade_date >= v_ses[1] AND b.trade_date <= p_to
          AND b.market_board = 'Regular' AND b.buy_lots <> b.sell_lots
    ), w AS (
        SELECT f.ticker, f.broker, f.investor_type,
               public.feature_09_walk(f.n, f.px, f.up ORDER BY f.d) AS s,
               array_agg(f.i ORDER BY f.d) AS di,
               array_agg(f.n * f.px * 100 ORDER BY f.d) AS dv
        FROM f GROUP BY f.ticker, f.broker, f.investor_type
    )
    SELECT v_ses[1], w.ticker, w.broker, w.investor_type, w.s[1], w.s[2], w.s[3], w.s[4], w.s[5], w.s[6], w.s[7], w.s[8],
           w.s[9], w.s[10], w.s[11], w.s[12], l.close,
           CASE WHEN w.s[1] > 0 THEN CASE WHEN l.close < w.s[2] THEN 'uw' ELSE 'pf' END ELSE 'flat' END,
           -- the largest of the four buckets, ties in the order dipadd, dipsell, rallyadd, rallysell
           CASE WHEN w.s[8] >= w.s[9] AND w.s[8] >= w.s[10] AND w.s[8] >= w.s[11] THEN 'dipadd'
                WHEN w.s[9] >= w.s[10] AND w.s[9] >= w.s[11] THEN 'dipsell'
                WHEN w.s[10] >= w.s[11] THEN 'rallyadd' ELSE 'rallysell' END,
           CASE WHEN w.s[1] > 0 THEN w.s[1] * 100 * (l.close - w.s[2]) ELSE 0 END,
           w.di, w.dv
    FROM w JOIN lastc AS l ON l.ticker = w.ticker
    WHERE w.s[3] > 0 OR w.s[5] > 0
    ORDER BY w.ticker, w.broker, w.investor_type;
END
$function$;
COMMENT ON FUNCTION public.feature_09_positions(date, date, text[]) IS
    'EXEC-BROKER-PNL CONTRACT section 4: the walk of every broker-side (common stocks, Regular board, lots and prices on the published prices'' basis) over the broker dates from p_from to p_to, inventory 0 on the first; p_tickers limits the stocks. The one implementation of the Broker P&L positions (refresh_feature_09 and terminal-api''s Custom route).';

CREATE FUNCTION public.feature_09_stock_days(p_from date, p_to date, p_tickers text[] DEFAULT NULL)
RETURNS TABLE (period_start date, ticker text, sessions integer, prev_close double precision, last_close double precision,
               price_change double precision, traded_value double precision, daily_return double precision[],
               daily_traded_value double precision[], daily_close double precision[])
LANGUAGE plpgsql STABLE
SET search_path = pg_catalog, public
AS $function$
#variable_conflict use_column
DECLARE
    v_ses date[];
    v_prev date;
    v_tickers text[];
BEGIN
    IF p_from IS NULL OR p_to IS NULL OR p_from > p_to THEN
        RAISE EXCEPTION 'feature_09_stock_days: a period with from on or before to is required (got % to %)', p_from, p_to;
    END IF;
    v_ses := public.feature_09_sessions(p_from, p_to);
    IF cardinality(v_ses) = 0 THEN
        RETURN;
    END IF;
    SELECT max(b.trade_date) INTO v_prev FROM public."Feature_05_Foreign_Domestic_Broker_Detail" AS b
    WHERE b.trade_date < v_ses[1];
    SELECT array_agg(u.ticker ORDER BY u.ticker) INTO v_tickers FROM public.feature_09_universe() AS u
    WHERE p_tickers IS NULL OR u.ticker = ANY (p_tickers);
    IF v_tickers IS NULL THEN
        RETURN;
    END IF;
    RETURN QUERY
    WITH ses AS MATERIALIZED (
        SELECT x.d, (x.o - 1)::integer AS i FROM unnest(v_ses) WITH ORDINALITY AS x(d, o)
    ), cl AS MATERIALIZED (       -- as feature_09_positions: the seed close, then the final closes through p_to
        SELECT z.ticker, z.date, z.close, z.seed, lag(z.close) OVER (PARTITION BY z.ticker ORDER BY z.date) AS prev
        FROM (
            SELECT t.ticker, s.date, s.close, true AS seed FROM unnest(v_tickers) AS t(ticker)
            CROSS JOIN LATERAL (SELECT p.date, p.close::double precision AS close FROM public."Price_Stock_Indonesia_IDX" AS p
                                WHERE p.ticker = t.ticker AND p.timeframe = 'Daily' AND p.is_final
                                  AND p.date <= coalesce(v_prev, v_ses[1] - 1)
                                ORDER BY p.date DESC LIMIT 1) AS s
            UNION ALL
            SELECT p.ticker::text, p.date, p.close::double precision, false FROM public."Price_Stock_Indonesia_IDX" AS p
            WHERE p.ticker = ANY (v_tickers) AND p.timeframe = 'Daily' AND p.is_final
              AND p.date > coalesce(v_prev, v_ses[1] - 1) AND p.date <= p_to
        ) AS z
    ), tv AS (                    -- the stock's traded value per session: every Regular broker row's buy value
        SELECT b.ticker::text AS ticker, b.trade_date AS d, sum(b.buy_value)::double precision AS v
        FROM public."Feature_05_Foreign_Domestic_Broker_Detail" AS b
        WHERE b.ticker = ANY (v_tickers) AND b.trade_date >= v_ses[1] AND b.trade_date <= p_to AND b.market_board = 'Regular'
        GROUP BY b.ticker, b.trade_date
    ), st AS (
        SELECT DISTINCT tv.ticker FROM tv
    ), lastc AS (
        SELECT DISTINCT ON (c.ticker) c.ticker, c.close FROM cl AS c ORDER BY c.ticker, c.date DESC
    ), seedc AS (
        SELECT c.ticker, c.close FROM cl AS c WHERE c.seed
    ), g0 AS (
        SELECT st.ticker, ses.i, ses.d, coalesce(tv.v, 0) AS v, CASE WHEN c.prev > 0 THEN c.close / c.prev - 1 END AS r,
               c.close
        FROM st CROSS JOIN ses
        LEFT JOIN tv ON tv.ticker = st.ticker AND tv.d = ses.d
        LEFT JOIN cl AS c ON c.ticker = st.ticker AND c.date = ses.d AND NOT c.seed
    ), g1 AS (                    -- the seed close (session -1) leads every stock's sessions; `k` counts the closes so far
        SELECT u.ticker, u.i, u.v, u.r, u.close, count(u.close) OVER (PARTITION BY u.ticker ORDER BY u.i) AS k
        FROM (SELECT g0.ticker, g0.i, g0.v, g0.r, g0.close FROM g0
              UNION ALL SELECT s.ticker, -1, 0, NULL, s.close FROM seedc AS s WHERE s.ticker IN (SELECT st.ticker FROM st)) AS u
    ), g AS (                     -- each session's close: the stock's last final close on or before it (forward filled)
        SELECT g1.ticker, g1.i, g1.v, g1.r, max(g1.close) OVER (PARTITION BY g1.ticker, g1.k) AS ff
        FROM g1
    )
    SELECT v_ses[1], g.ticker, cardinality(v_ses), s.close, l.close, CASE WHEN s.close > 0 THEN l.close / s.close - 1 END,
           sum(g.v ORDER BY g.i), array_agg(g.r ORDER BY g.i), array_agg(g.v ORDER BY g.i), array_agg(g.ff ORDER BY g.i)
    FROM g JOIN lastc AS l ON l.ticker = g.ticker LEFT JOIN seedc AS s ON s.ticker = g.ticker
    WHERE g.i >= 0
    GROUP BY g.ticker, l.close, s.close
    ORDER BY g.ticker;
END
$function$;
COMMENT ON FUNCTION public.feature_09_stock_days(date, date, text[]) IS
    'EXEC-BROKER-PNL: per common stock traded on the Regular board between two dates, the last close on or before the broker date before the period (prev_close), its last close, its price change (last close / prev_close - 1), its traded value (the Regular board broker buy value), and per session its daily return, traded value and close (the last final close on or before the session).';

CREATE FUNCTION public.feature_09_stock_figures(p_as_of date, p_period text, p_investors text[], p_shows text[],
                                                p_brokers text[] DEFAULT NULL, p_behaviour text DEFAULT 'all')
RETURNS TABLE (ticker text, investor_key text, show_key text, period_start date, sides integer, n_uw integer, n_pf integer,
               uw_loss double precision, uw_cost double precision, pf_gain double precision, pf_cost double precision,
               realized double precision, nearest_cost double precision, loss_d double precision, loss_f double precision,
               gain_d double precision, gain_f double precision, held_lots double precision, held_cost double precision,
               unrealized double precision, group_net_lots double precision, net_value double precision,
               traded_value double precision, up_share double precision, corr double precision,
               price_change double precision, last_close double precision)
LANGUAGE plpgsql STABLE
SET search_path = pg_catalog, public
SET jit = off
SET enable_nestloop = off
AS $function$
#variable_conflict use_column
BEGIN
    -- the prototype's compute() per stock (AUDIT.md F-12..F-23) over the Position rows of one period: the broker-sides
    -- of the brokers asked (a code: both sides; CODE-D or CODE-F: one side) and the behaviour asked, per investor key
    -- (all, D, F) and show key (all, uw, pf). The status counts, losses, gains and costs read every side of the investor
    -- key; realized, lots held, cost held, unrealized, group net lots, net value and the daily group net only the sides
    -- of the show key (all: every side). Every step is materialized once and joined on equal keys only (a side's keys
    -- come from LATERAL VALUES, not from a join on OR): on dev a plan that ran a step again per stock took 88 s. The
    -- per-side sums run in (broker, investor type) order; the daily sums are hashed (their order moves only the last bits
    -- of up share and Corr.); no JIT (its compilation cost more than the query on the local rehearsal); no nested loop
    -- but the LATERAL ones (every join here is of whole steps: a nested loop is only chosen on a wrong row estimate).
    RETURN QUERY
    WITH p AS MATERIALIZED (
        SELECT x.ticker, x.broker, x.investor_type, x.status, x.inv_lots, x.avg_cost, x.buy_lots, x.sell_lots,
               x.realized_value, x.net_value, x.unrealized_value, x.day_index, x.day_net_value
        FROM public."Feature_09_Broker_Position" AS x
        WHERE x.as_of = p_as_of AND x.period_key = p_period
          AND (p_brokers IS NULL OR cardinality(p_brokers) = 0 OR x.broker = ANY (p_brokers)
               OR x.broker || '-' || x.investor_type = ANY (p_brokers))
          AND (p_behaviour IS NULL OR p_behaviour = 'all' OR x.behaviour = p_behaviour)
    ), pk AS MATERIALIZED (       -- each side under every key pair it belongs to; `ins`: the show key reads it
        SELECT p.ticker, p.broker, p.investor_type, p.status, p.inv_lots, p.avg_cost, p.buy_lots, p.sell_lots,
               p.realized_value, p.net_value, p.unrealized_value, a.ik, b.sk, (b.sk = 'all' OR b.sk = p.status) AS ins
        FROM p CROSS JOIN LATERAL (VALUES ('all'), (p.investor_type)) AS a(ik)
        CROSS JOIN LATERAL (SELECT DISTINCT k AS sk FROM unnest(p_shows) AS k) AS b
        WHERE a.ik = ANY (p_investors)
    ), base AS MATERIALIZED (
        SELECT q.ticker, q.ik, q.sk,
               count(*)::integer AS sides,
               (count(*) FILTER (WHERE q.status = 'uw'))::integer AS n_uw,
               (count(*) FILTER (WHERE q.status = 'pf'))::integer AS n_pf,
               coalesce(sum(q.unrealized_value ORDER BY q.broker, q.investor_type) FILTER (WHERE q.status = 'uw'), 0) AS uw_loss,
               coalesce(sum(q.inv_lots * 100 * q.avg_cost ORDER BY q.broker, q.investor_type) FILTER (WHERE q.status = 'uw'), 0) AS uw_cost,
               coalesce(sum(q.unrealized_value ORDER BY q.broker, q.investor_type) FILTER (WHERE q.status = 'pf'), 0) AS pf_gain,
               coalesce(sum(q.inv_lots * 100 * q.avg_cost ORDER BY q.broker, q.investor_type) FILTER (WHERE q.status = 'pf'), 0) AS pf_cost,
               coalesce(sum(q.realized_value ORDER BY q.broker, q.investor_type) FILTER (WHERE q.ins), 0) AS realized,
               min(q.avg_cost) FILTER (WHERE q.status = 'uw') AS nearest_cost,
               coalesce(sum(q.unrealized_value ORDER BY q.broker, q.investor_type) FILTER (WHERE q.status = 'uw' AND q.investor_type = 'D'), 0) AS loss_d,
               coalesce(sum(q.unrealized_value ORDER BY q.broker, q.investor_type) FILTER (WHERE q.status = 'uw' AND q.investor_type = 'F'), 0) AS loss_f,
               coalesce(sum(q.unrealized_value ORDER BY q.broker, q.investor_type) FILTER (WHERE q.status = 'pf' AND q.investor_type = 'D'), 0) AS gain_d,
               coalesce(sum(q.unrealized_value ORDER BY q.broker, q.investor_type) FILTER (WHERE q.status = 'pf' AND q.investor_type = 'F'), 0) AS gain_f,
               coalesce(sum(q.inv_lots ORDER BY q.broker, q.investor_type) FILTER (WHERE q.ins AND q.inv_lots > 0), 0) AS held_lots,
               coalesce(sum(q.inv_lots * q.avg_cost ORDER BY q.broker, q.investor_type) FILTER (WHERE q.ins AND q.inv_lots > 0), 0) AS held_cost,
               coalesce(sum(q.unrealized_value ORDER BY q.broker, q.investor_type) FILTER (WHERE q.ins AND q.inv_lots > 0), 0) AS unrealized,
               coalesce(sum(q.buy_lots - q.sell_lots ORDER BY q.broker, q.investor_type) FILTER (WHERE q.ins), 0) AS group_net_lots,
               coalesce(sum(q.net_value ORDER BY q.broker, q.investor_type) FILTER (WHERE q.ins), 0) AS net_value
        FROM pk AS q
        GROUP BY q.ticker, q.ik, q.sk
    ), cells AS MATERIALIZED (    -- per stock, investor type, status and session: the sides' net value of that session
        SELECT p.ticker, p.investor_type, p.status, d.i::integer AS i, sum(d.v) AS v
        FROM p CROSS JOIN LATERAL unnest(p.day_index, p.day_net_value) AS d(i, v)
        GROUP BY p.ticker, p.investor_type, p.status, d.i
    ), gd AS MATERIALIZED (       -- per stock, key pair and session: the group's net value (the sides the show key reads)
        SELECT c.ticker, a.ik, b.sk, c.i, sum(c.v) AS v
        FROM cells AS c CROSS JOIN LATERAL (VALUES ('all'), (c.investor_type)) AS a(ik)
        CROSS JOIN LATERAL (VALUES ('all'), (c.status)) AS b(sk)
        WHERE a.ik = ANY (p_investors) AND b.sk = ANY (p_shows)
        GROUP BY c.ticker, a.ik, b.sk, c.i
    ), ser AS MATERIALIZED (      -- the stock's series of the period
        SELECT s.ticker, s.period_start, s.sessions, s.traded_value, s.price_change, s.last_close, s.daily_return,
               s.daily_traded_value
        FROM public."Feature_09_Broker_Series" AS s
        WHERE s.as_of = p_as_of AND s.period_key = p_period
    ), sd AS MATERIALIZED (       -- one row per stock and session: its return and traded value
        SELECT ser.ticker, (d.o - 1)::integer AS i, d.r, d.tv
        FROM ser CROSS JOIN LATERAL unnest(ser.daily_return, ser.daily_traded_value) WITH ORDINALITY AS d(r, tv, o)
    ), sx AS MATERIALIZED (       -- Corr.'s sessions (a traded value and a return) and the sums of x, per stock
        SELECT sd.ticker, count(*) AS n, sum(sd.r) AS sx, sum(sd.r * sd.r) AS sxx
        FROM sd WHERE sd.tv > 0 AND sd.r IS NOT NULL
        GROUP BY sd.ticker
    ), sy AS MATERIALIZED (       -- the sums of y = group net / traded value over those sessions, and the up days; a
        SELECT g.ticker, g.ik, g.sk,  -- session without the group's net adds 0 to every sum (the prototype's sums)
               count(*) FILTER (WHERE g.v > 0) AS up,
               sum(g.v / sd.tv) FILTER (WHERE sd.tv > 0 AND sd.r IS NOT NULL) AS sy,
               sum((g.v / sd.tv) * (g.v / sd.tv)) FILTER (WHERE sd.tv > 0 AND sd.r IS NOT NULL) AS syy,
               sum(sd.r * (g.v / sd.tv)) FILTER (WHERE sd.tv > 0 AND sd.r IS NOT NULL) AS sxy
        FROM gd AS g JOIN sd ON sd.ticker = g.ticker AND sd.i = g.i
        GROUP BY g.ticker, g.ik, g.sk
    ), st AS MATERIALIZED (       -- up share and Corr. (Pearson of the daily return and y), per stock and key pair
        SELECT b.ticker, b.ik, b.sk, coalesce(y.up, 0)::double precision / ser.sessions AS up_share, x.n, x.sx, x.sxx,
               coalesce(y.sy, 0) AS sy, coalesce(y.syy, 0) AS syy, coalesce(y.sxy, 0) AS sxy
        FROM base AS b JOIN ser ON ser.ticker = b.ticker
        LEFT JOIN sx AS x ON x.ticker = b.ticker
        LEFT JOIN sy AS y ON y.ticker = b.ticker AND y.ik = b.ik AND y.sk = b.sk
    )
    SELECT b.ticker, b.ik, b.sk, ser.period_start, b.sides, b.n_uw, b.n_pf, b.uw_loss, b.uw_cost, b.pf_gain, b.pf_cost,
           b.realized, b.nearest_cost, b.loss_d, b.loss_f, b.gain_d, b.gain_f, b.held_lots, b.held_cost, b.unrealized,
           b.group_net_lots, b.net_value, ser.traded_value, st.up_share,
           CASE WHEN st.n >= 20 AND st.sxx - st.sx * st.sx / st.n > 0 AND st.syy - st.sy * st.sy / st.n > 0
                THEN (st.sxy - st.sx * st.sy / st.n) / sqrt((st.sxx - st.sx * st.sx / st.n) * (st.syy - st.sy * st.sy / st.n)) END,
           ser.price_change, ser.last_close
    FROM base AS b JOIN ser ON ser.ticker = b.ticker
    LEFT JOIN st ON st.ticker = b.ticker AND st.ik = b.ik AND st.sk = b.sk
    ORDER BY b.ticker, b.ik, b.sk;
END
$function$;
COMMENT ON FUNCTION public.feature_09_stock_figures(date, text, text[], text[], text[], text) IS
    'EXEC-BROKER-PNL: the per-stock Broker P&L figures (AUDIT.md F-12..F-23) of one period from the Position and Series rows of p_as_of, for every investor key and show key asked, over the broker-sides of the brokers (code, or CODE-D/CODE-F) and the behaviour asked, with the stock''s period start, traded value, price change and last close. The one implementation of those figures: refresh_feature_09 writes the default filters with it, feature_09_aggregate answers the others.';

CREATE FUNCTION public.feature_09_aggregate(p_period text, p_investor text, p_show text, p_brokers text[], p_behaviour text)
RETURNS TABLE (as_of date, period_start date, ticker text, sides integer, n_uw integer, n_pf integer,
               uw_loss double precision, uw_cost double precision, pf_gain double precision, pf_cost double precision,
               realized double precision, nearest_cost double precision, loss_d double precision, loss_f double precision,
               gain_d double precision, gain_f double precision, held_lots double precision, held_cost double precision,
               unrealized double precision, group_net_lots double precision, net_value double precision,
               traded_value double precision, up_share double precision, corr double precision,
               price_change double precision, last_close double precision)
LANGUAGE plpgsql STABLE
SET search_path = pg_catalog, public
AS $function$
#variable_conflict use_column
DECLARE
    v_as_of date;
BEGIN
    IF p_period IS NULL OR p_period <> ALL (ARRAY['20D', '1M', '3M', '6M', 'YTD']) THEN
        RAISE EXCEPTION 'feature_09_aggregate: period % is not one of 20D, 1M, 3M, 6M, YTD', p_period;
    END IF;
    IF p_investor IS NULL OR p_investor <> ALL (ARRAY['all', 'D', 'F']) THEN
        RAISE EXCEPTION 'feature_09_aggregate: investor % is not one of all, D, F', p_investor;
    END IF;
    IF p_show IS NULL OR p_show <> ALL (ARRAY['all', 'uw', 'pf']) THEN
        RAISE EXCEPTION 'feature_09_aggregate: show % is not one of all, uw, pf', p_show;
    END IF;
    IF p_behaviour IS NOT NULL AND p_behaviour <> ALL (ARRAY['all', 'dipadd', 'dipsell', 'rallyadd', 'rallysell']) THEN
        RAISE EXCEPTION 'feature_09_aggregate: behaviour % is not one of all, dipadd, dipsell, rallyadd, rallysell', p_behaviour;
    END IF;
    IF cardinality(p_brokers) > 40 OR EXISTS (SELECT 1 FROM unnest(p_brokers) AS k WHERE k IS NULL OR k !~ '^[A-Z0-9]{2,6}(-[DF])?$') THEN
        RAISE EXCEPTION 'feature_09_aggregate: brokers are at most 40 broker codes (YP) or broker-sides (YP-D, YP-F)';
    END IF;
    SELECT max(x.as_of) INTO v_as_of FROM public."Feature_09_Broker_Position" AS x;
    IF v_as_of IS NULL THEN
        RETURN;
    END IF;
    RETURN QUERY
    SELECT v_as_of, f.period_start, f.ticker, f.sides, f.n_uw, f.n_pf, f.uw_loss, f.uw_cost, f.pf_gain, f.pf_cost,
           f.realized, f.nearest_cost, f.loss_d, f.loss_f, f.gain_d, f.gain_f, f.held_lots, f.held_cost, f.unrealized,
           f.group_net_lots, f.net_value, f.traded_value, f.up_share, f.corr, f.price_change, f.last_close
    FROM public.feature_09_stock_figures(v_as_of, p_period, ARRAY[p_investor], ARRAY[p_show], p_brokers,
                                         coalesce(p_behaviour, 'all')) AS f
    ORDER BY f.ticker;
END
$function$;
COMMENT ON FUNCTION public.feature_09_aggregate(text, text, text, text[], text) IS
    'EXEC-BROKER-PNL CONTRACT section 5: the per-stock Broker P&L figures of one preset period on the newest broker date for a filter beyond the stored ones (a broker pick, a behaviour), read from the Position and Series rows only (never Feature 05). terminal-api POST /broker_pnl/aggregate.';

CREATE FUNCTION public.refresh_feature_09(p_as_of date, p_basis jsonb)
RETURNS TABLE (period_key text, period_start date, sessions integer, sides integer, holding integer, stocks integer,
               stock_rows integer, milliseconds integer)
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = pg_catalog, public
AS $function$
#variable_conflict use_column
DECLARE
    v_all date[];
    v_n integer;
    v_key text;
    v_len integer;
    v_start date;
    v_t timestamp with time zone;
    v_now timestamp with time zone := clock_timestamp();
    v_bad integer;
    v_keys text[] := ARRAY['20D', '1M', '3M', '6M', 'YTD'];
    v_lens integer[] := ARRAY[20, 21, 63, 126, NULL];
    v_starts date[] := '{}';
    v_ms integer[] := '{}';
    i integer;
BEGIN
    IF p_as_of IS NULL THEN
        RAISE EXCEPTION 'refresh_feature_09: a broker date is required';
    END IF;
    -- one refresh at a time (the publisher runs one at a time; a manual call waits for it)
    PERFORM pg_advisory_xact_lock(hashtext('feature_09_broker_position_refresh'));
    IF NOT EXISTS (SELECT 1 FROM public."Feature_05_Foreign_Domestic_Broker_Detail" AS b WHERE b.trade_date = p_as_of) THEN
        RAISE EXCEPTION 'refresh_feature_09(%): not a broker date: Feature_05_Foreign_Domestic_Broker_Detail has no row on it; pass the newest trade_date of the broker data (the publisher passes state.json broker_through)', p_as_of;
    END IF;
    -- the basis decisions: the publisher passes every one it holds (2025-01-02 to the broker date), so the given set
    -- replaces the stored one; NULL keeps the stored rows
    IF p_basis IS NOT NULL THEN
        IF jsonb_typeof(p_basis) <> 'array' THEN
            RAISE EXCEPTION 'refresh_feature_09: p_basis must be a JSON array of {"ticker", "ex", "type", "factor", "status", "decided"} objects (or NULL to keep the stored decisions)';
        END IF;
        SELECT count(*) INTO v_bad FROM jsonb_array_elements(p_basis) AS e(v)
        WHERE jsonb_typeof(e.v) <> 'object' OR coalesce(e.v ->> 'ticker', '') !~ '^[A-Z0-9]{1,12}$'
           OR coalesce(e.v ->> 'ex', '') !~ '^[0-9]{4}-[0-9]{2}-[0-9]{2}$' OR btrim(coalesce(e.v ->> 'type', '')) = ''
           OR coalesce(jsonb_typeof(e.v -> 'factor'), '') <> 'number' OR (e.v ->> 'factor')::double precision <= 0
           OR coalesce(e.v ->> 'status', '') <> ALL (ARRAY['terms', 'same', 'pending', 'unresolved'])
           OR coalesce(jsonb_typeof(e.v -> 'decided'), 'null') <> ALL (ARRAY['null', 'string'])
           OR (jsonb_typeof(e.v -> 'decided') = 'string' AND (e.v ->> 'decided') !~ '^[0-9]{4}-[0-9]{2}-[0-9]{2}$');
        IF v_bad > 0 THEN
            RAISE EXCEPTION 'refresh_feature_09: % basis rows are not {"ticker": "ABCD", "ex": "YYYY-MM-DD", "type": "RIGHT_ISSUE", "factor": 1.25, "status": "terms|same|pending|unresolved", "decided": "YYYY-MM-DD" or null}', v_bad;
        END IF;
        DELETE FROM public."Feature_09_Broker_Basis";
        -- an action listed twice (two event keys) keeps its worst status, as the publisher's xsection basis column does
        INSERT INTO public."Feature_09_Broker_Basis" (ticker, ex_date, event_type, factor, status, decided, written_at)
        SELECT DISTINCT ON (x.ticker, x.ex, x.typ) x.ticker, x.ex, x.typ,
               CASE WHEN x.status = 'terms' THEN x.factor ELSE 1 END, x.status,
               CASE WHEN x.status = 'pending' THEN NULL ELSE greatest(coalesce(x.decided, x.ex + 21), x.ex) END, v_now
        FROM (SELECT e.v ->> 'ticker' AS ticker, (e.v ->> 'ex')::date AS ex, e.v ->> 'type' AS typ,
                     (e.v ->> 'factor')::double precision AS factor, e.v ->> 'status' AS status, (e.v ->> 'decided')::date AS decided
              FROM jsonb_array_elements(p_basis) AS e(v)) AS x
        ORDER BY x.ticker, x.ex, x.typ, array_position(ARRAY['unresolved', 'pending', 'terms', 'same'], x.status);
    END IF;

    -- the preset periods ending on p_as_of (UD121): the newest 20/21/63/126 broker dates, and the dates of its year
    v_all := public.feature_09_sessions(p_as_of - 400, p_as_of);
    v_n := cardinality(v_all);
    DELETE FROM public."Feature_09_Broker_Stock";
    DELETE FROM public."Feature_09_Broker_Series";
    DELETE FROM public."Feature_09_Broker_Position";
    -- the walk of every period first (Position, Series)
    FOR i IN 1 .. cardinality(v_keys) LOOP
        v_t := clock_timestamp();
        v_key := v_keys[i];
        v_len := v_lens[i];
        IF v_len IS NULL THEN
            SELECT min(d) INTO v_start FROM unnest(v_all) AS d WHERE d >= date_trunc('year', p_as_of)::date;
        ELSE
            v_start := v_all[greatest(1, v_n - v_len + 1)];
        END IF;
        v_starts := v_starts || v_start;
        INSERT INTO public."Feature_09_Broker_Position" (as_of, period_key, period_start, ticker, broker, investor_type,
            inv_lots, avg_cost, buy_lots, buy_value, sell_lots, sell_value, realized_value, dip_buy, dip_sell, rally_buy,
            rally_sell, net_value, last_close, status, behaviour, unrealized_value, day_index, day_net_value, calculated_at)
        SELECT p_as_of, v_key, x.period_start, x.ticker, x.broker, x.investor_type, x.inv_lots, x.avg_cost, x.buy_lots,
               x.buy_value, x.sell_lots, x.sell_value, x.realized_value, x.dip_buy, x.dip_sell, x.rally_buy, x.rally_sell,
               x.net_value, x.last_close, x.status, x.behaviour, x.unrealized_value, x.day_index, x.day_net_value, v_now
        FROM public.feature_09_positions(v_start, p_as_of, NULL) AS x;
        INSERT INTO public."Feature_09_Broker_Series" (as_of, period_key, period_start, ticker, sessions, last_close,
            price_change, traded_value, daily_return, daily_traded_value, calculated_at)
        SELECT p_as_of, v_key, s.period_start, s.ticker, s.sessions, s.last_close, s.price_change, s.traded_value,
               s.daily_return, s.daily_traded_value, v_now
        FROM public.feature_09_stock_days(v_start, p_as_of, NULL) AS s
        WHERE EXISTS (SELECT 1 FROM public."Feature_09_Broker_Position" AS x
                      WHERE x.as_of = p_as_of AND x.period_key = v_key AND x.ticker = s.ticker);
        v_ms := v_ms || (extract(epoch FROM clock_timestamp() - v_t) * 1000)::integer;
    END LOOP;
    -- the statistics of the new rows before the per-stock figures read them (without them, a first refresh's planner
    -- guessed one row per step: 88 s for one pick in the DRYRUN on dev)
    ANALYZE public."Feature_09_Broker_Position";
    ANALYZE public."Feature_09_Broker_Series";
    -- then the per-stock figures of the default filters of every period (Stock)
    FOR i IN 1 .. cardinality(v_keys) LOOP
        v_t := clock_timestamp();
        v_key := v_keys[i];
        v_start := v_starts[i];
        INSERT INTO public."Feature_09_Broker_Stock" (as_of, period_key, period_start, ticker, investor_key, show_key, sides,
            n_uw, n_pf, uw_loss, uw_cost, pf_gain, pf_cost, realized, nearest_cost, loss_d, loss_f, gain_d, gain_f,
            held_lots, held_cost, unrealized, group_net_lots, net_value, traded_value, up_share, corr, price_change,
            last_close, calculated_at)
        SELECT p_as_of, v_key, f.period_start, f.ticker, f.investor_key, f.show_key, f.sides, f.n_uw, f.n_pf, f.uw_loss,
               f.uw_cost, f.pf_gain, f.pf_cost, f.realized, f.nearest_cost, f.loss_d, f.loss_f, f.gain_d, f.gain_f,
               f.held_lots, f.held_cost, f.unrealized, f.group_net_lots, f.net_value, f.traded_value, f.up_share, f.corr,
               f.price_change, f.last_close, v_now
        FROM public.feature_09_stock_figures(p_as_of, v_key, ARRAY['all', 'D', 'F'], ARRAY['all', 'uw', 'pf'], NULL, 'all') AS f;
        RETURN QUERY
        SELECT v_key, v_start, (SELECT count(*) FROM unnest(v_all) AS d WHERE d >= v_start)::integer,
               count(*)::integer, (count(*) FILTER (WHERE x.inv_lots > 0))::integer, count(DISTINCT x.ticker)::integer,
               (SELECT count(*) FROM public."Feature_09_Broker_Stock" AS k WHERE k.as_of = p_as_of AND k.period_key = v_key)::integer,
               v_ms[i] + (extract(epoch FROM clock_timestamp() - v_t) * 1000)::integer
        FROM public."Feature_09_Broker_Position" AS x WHERE x.as_of = p_as_of AND x.period_key = v_key;
    END LOOP;
END
$function$;
COMMENT ON FUNCTION public.refresh_feature_09(date, jsonb) IS
    'EXEC-BROKER-PNL: replaces the broker basis decisions with p_basis (NULL keeps them), then the Position, Series and Stock rows with the five preset periods (20D, 1M, 3M, 6M, YTD) ending on the broker date p_as_of, in one transaction; returns per period its start, sessions, broker-sides, holding sides, stocks, Stock rows and milliseconds. Refuses a date without Feature 05 rows. About a minute: the caller raises its statement_timeout. SECURITY DEFINER; EXECUTE to broker_pnl_refresher (terminal-publisher).';

-- ---------------------------------------------------------------------------------------------------------------
-- grants (not exposed to the AI roles: nothing to PUBLIC, nothing to market_ai_sql_reader)
REVOKE ALL ON FUNCTION public.feature_09_universe(), public.feature_09_sessions(date, date),
    public.feature_09_walk_step(double precision[], double precision, double precision, boolean),
    public.feature_09_walk(double precision, double precision, boolean), public.feature_09_product(double precision),
    public.feature_09_positions(date, date, text[]), public.feature_09_stock_days(date, date, text[]),
    public.feature_09_stock_figures(date, text, text[], text[], text[], text),
    public.feature_09_aggregate(text, text, text, text[], text), public.refresh_feature_09(date, jsonb) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.feature_09_universe(), public.feature_09_sessions(date, date),
    public.feature_09_walk_step(double precision[], double precision, double precision, boolean),
    public.feature_09_walk(double precision, double precision, boolean), public.feature_09_product(double precision),
    public.feature_09_positions(date, date, text[]), public.feature_09_stock_days(date, date, text[]),
    public.feature_09_stock_figures(date, text, text[], text[], text[], text),
    public.feature_09_aggregate(text, text, text, text[], text) TO terminal_market_reader, pgweb_reader;
GRANT EXECUTE ON FUNCTION public.refresh_feature_09(date, jsonb) TO broker_pnl_refresher;
GRANT broker_pnl_refresher TO terminal_publisher_login;
GRANT SELECT ON public."Feature_09_Broker_Basis", public."Feature_09_Broker_Position", public."Feature_09_Broker_Series",
    public."Feature_09_Broker_Stock" TO terminal_market_reader, pgweb_reader;

-- ---------------------------------------------------------------------------------------------------------------
-- catalog
WITH t(table_name, definition, grain, pk, observation, readiness, update_rule, related, pit, method) AS (VALUES
 ('Feature_09_Broker_Basis',
  'Broker P&L broker basis: per corporate action of a stock (split, reverse split, bonus share, rights issue, stock dividend) from 2025-01-02 to the broker date, the decision of terminal-publisher''s broker_basis whether the published prices carry the action while the broker lots do not (terms, with the lot factor), or both are on one basis (same), or it is not decided yet (pending) or cannot be (unresolved).',
  'One row per stock, ex date and action type', ARRAY['ticker', 'ex_date', 'event_type'], 'ex_date', 'NOT_APPLICABLE',
  'Replaced by refresh_feature_09(date, jsonb) with every decision terminal-publisher holds after measuring the broker basis of its run (EXEC-BACKTEST-REVAMP P9); NULL keeps it.',
  ARRAY['refresh_feature_09(date, jsonb)', 'feature_09_positions(date, date, text[])'], 'PARTIAL',
  'CURRENT_STATE: the decisions as of the publisher''s last run; an action is decided once its window of 21 days after the ex date is complete.'),
 ('Feature_09_Broker_Position',
  'Broker P&L per broker-side: for every common stock, broker and investor type (domestic or foreign client) and each preset period (20D, 1M, 3M, 6M, YTD) ending on the newest broker date, the inventory walk from 0 lots on the period''s first session over the Regular board: lots held, average cost, buys, sells, potential realized and unrealized P&L at the close, rupiah traded on down and up days, status underwater or in profit, dominant behaviour (add or sell on dip or rally) and the net value per traded session. Broker holdings, broker average cost, broker profit and loss, trapped brokers.',
  'One row per as-of date, period, stock, broker and investor type', ARRAY['as_of', 'period_key', 'ticker', 'broker', 'investor_type'], 'as_of', 'DATA_DATE',
  'refresh_feature_09(date, jsonb) by terminal-publisher when the broker date, a broker round, the prices of the window or the basis decisions change; every row of the previous date is replaced.',
  ARRAY['refresh_feature_09(date, jsonb)', 'feature_09_positions(date, date, text[])', 'feature_09_walk(double precision, double precision, boolean)', 'feature_09_stock_figures(date, text, text[], text[], text[], text)', 'feature_09_aggregate(text, text, text, text[], text)'], 'PARTIAL',
  'CURRENT_STATE: the newest broker date only; current stock universe; broker lots on the basis of the stored (adjusted) prices.'),
 ('Feature_09_Broker_Series',
  'Broker P&L per stock and preset period ending on the newest broker date: the last close, the price change over the period, the traded value (Regular board broker buy value) and per session the daily return and traded value, the stock-level inputs of the Broker P&L figures.',
  'One row per as-of date, period and stock', ARRAY['as_of', 'period_key', 'ticker'], 'as_of', 'DATA_DATE',
  'refresh_feature_09(date, jsonb) with the Position rows; every row of the previous date is replaced.',
  ARRAY['refresh_feature_09(date, jsonb)', 'feature_09_stock_days(date, date, text[])', 'feature_09_stock_figures(date, text, text[], text[], text[], text)'], 'PARTIAL',
  'CURRENT_STATE: the newest broker date only; current stock universe.'),
 ('Feature_09_Broker_Stock',
  'Broker P&L per stock, preset period and default filter (investor all, domestic or foreign; show all, underwater or in profit) on the newest broker date: the brokers underwater and in profit, their loss, gain and cost, potential realized and unrealized P&L, nearest underwater cost, domestic and foreign split, lots held and their cost, group net lots and value, traded value, up share, Corr. (daily return against net value over traded value) and the price change.',
  'One row per as-of date, period, stock, investor key and show key', ARRAY['as_of', 'period_key', 'ticker', 'investor_key', 'show_key'], 'as_of', 'DATA_DATE',
  'refresh_feature_09(date, jsonb) through feature_09_stock_figures after the Position and Series rows; every row of the previous date is replaced.',
  ARRAY['refresh_feature_09(date, jsonb)', 'feature_09_stock_figures(date, text, text[], text[], text[], text)', 'feature_09_aggregate(text, text, text, text[], text)'], 'PARTIAL',
  'CURRENT_STATE: the newest broker date only; current stock universe.'))
INSERT INTO public."Table_Catalog" (table_schema, table_name, category, definition, grain, primary_key_columns,
    source_system, source_tables, source_code_paths, update_rule, related_functions, documentation_status,
    readiness_mode, readiness_date_column, observation_date_column, availability_rule, point_in_time_status,
    historical_metadata_method)
SELECT 'public', t.table_name, 'Feature', t.definition, t.grain, t.pk,
       'Derived from Feature 05 (Regular board), the final daily prices, the stock universe and terminal-publisher''s broker basis decisions',
       ARRAY['Feature_05_Foreign_Domestic_Broker_Detail', 'Price_Stock_Indonesia_IDX', 'IDX_Stock_Universe', 'idx_event_annotation'],
       ARRAY['database/migrations/20261206_001_feature_09_broker_position.sql', 'apps/terminal-publisher/broker_pnl.py',
             'apps/terminal-publisher/publisher.py', 'apps/terminal-api/app/main.py'],
       t.update_rule, t.related, 'VERIFIED', t.readiness, CASE WHEN t.readiness = 'DATA_DATE' THEN t.observation END,
       t.observation,
       'Available after terminal-publisher refreshed it for the newest broker date (after a Stockbit broker round and the price cron); prices are final daily closes up to that date.',
       t.pit, t.method
FROM t;

WITH d(table_name, column_name, pk, category, role, aggs, ranking, definition, calculation, unit, null_rule, interpretation,
       use_, misuse) AS (VALUES
 -- Feature_09_Broker_Basis
 ('Feature_09_Broker_Basis', 'ticker', true, 'Identity', 'IDENTITY', ARRAY['COUNT', 'COUNT_DISTINCT'], 'NOT_APPLICABLE',
  'Stock code of the corporate action.', 'idx_event_annotation.ticker of a price-affecting action', 'code', 'Never NULL.',
  'The stock whose broker lots the decision restates.', 'Join to the Position rows of the same ticker.',
  'Only stocks with a price-affecting action from 2025-01-02 to the broker date have rows.'),
 ('Feature_09_Broker_Basis', 'ex_date', true, 'Identity', 'IDENTITY', ARRAY['COUNT', 'MIN', 'MAX'], 'NOT_APPLICABLE',
  'Ex date of the action (its annotation date when the source has no ex date: unresolved).', 'coalesce(idx_event_annotation.ex_date, annotation_date)', 'date', 'Never NULL.',
  'The first session on the new share basis.', 'A terms factor scales the broker rows of every session before this date.',
  'Not the cum or record date.'),
 ('Feature_09_Broker_Basis', 'event_type', true, 'Identity', 'DIMENSION', ARRAY['COUNT', 'COUNT_DISTINCT'], 'NOT_APPLICABLE',
  'Action type: STOCK_SPLIT, REVERSE_SPLIT, BONUS_SHARE, RIGHT_ISSUE or STOCK_DIVIDEND.', 'idx_event_annotation.event_type', 'category', 'Never NULL.',
  'Which kind of action changed the share basis.', 'Read with status: rights issues are the usual terms actions (the broker lots are not restated for them).',
  'Cash dividends are not price actions here.'),
 ('Feature_09_Broker_Basis', 'factor', false, 'Data Quality', 'MEASURE', ARRAY['MIN', 'MAX'], 'NOT_APPLICABLE',
  'Lot factor of a terms action: broker lots of every session before ex_date are multiplied by it and broker prices divided by it (value unchanged); 1 for every other status.', 'publisher.broker_basis factor (terms_factor of the action''s terms on the published closes)', 'ratio', 'Never NULL; 1 unless status is terms.',
  'How far the broker lots before the action are from the published prices'' basis.', 'Multiply the product of the factors of the terms actions after a session into that session''s lots (feature_09_positions).',
  'Not the split ratio of the corporate action itself when status is not terms (factor 1): the broker data is already restated then.'),
 ('Feature_09_Broker_Basis', 'status', false, 'Data Quality', 'DIMENSION', ARRAY['COUNT', 'COUNT_DISTINCT'], 'NOT_APPLICABLE',
  'terms (the prices carry the action, the broker lots do not), same (one basis), pending (its 21-day window after ex is not complete), unresolved (neither can be told).', 'publisher.broker_basis status; the worst of an action listed twice', 'category', 'Never NULL.',
  'Whether broker prices and published prices are comparable across the action.', 'Count the pending and unresolved actions of a stock before trusting its average cost across the ex date.',
  'Only terms changes the walk; pending and unresolved are applied as factor 1 (not corrected).'),
 ('Feature_09_Broker_Basis', 'decided', false, 'Metadata', 'IDENTITY', ARRAY['MIN', 'MAX'], 'NOT_APPLICABLE',
  'Date the decision holds from: ex_date + 21 days.', 'ex_date + BASIS_WINDOW_DAYS (21)', 'date', 'NULL while pending.',
  'When the publisher could decide the action.', 'Operational: shows when a pending action will be decided.', 'Not a market date.'),
 ('Feature_09_Broker_Basis', 'written_at', false, 'Data Quality', 'IDENTITY', ARRAY['MIN', 'MAX', 'COUNT'], 'NOT_APPLICABLE',
  'When refresh_feature_09 wrote the row.', 'clock_timestamp() of the refresh', 'timestamp', 'Never NULL.',
  'Freshness of the decisions.', 'Operational freshness only.', 'Not when the action was announced or decided.'),
 -- Feature_09_Broker_Position
 ('Feature_09_Broker_Position', 'as_of', true, 'Identity', 'IDENTITY', ARRAY['COUNT', 'MIN', 'MAX'], 'NOT_APPLICABLE',
  'Newest broker date: the last session of every period of the row.', 'refresh_feature_09 p_as_of (a trade_date of Feature 05)', 'date', 'Never NULL.',
  'The date the positions are valued at.', 'Filter as_of = max(as_of); the table holds one date.', 'Not the newest price date: prices may run past the broker data (UD121).'),
 ('Feature_09_Broker_Position', 'period_key', true, 'Identity', 'DIMENSION', ARRAY['COUNT', 'COUNT_DISTINCT'], 'NOT_APPLICABLE',
  'Preset period: 20D (20 sessions), 1M (21), 3M (63), 6M (126) or YTD (the sessions of the as-of year).', 'refresh_feature_09 presets', 'category', 'Never NULL.',
  'Which window the walk covers.', 'Always filter one period: every side has a row per period.', 'Never sum across periods: the windows overlap.'),
 ('Feature_09_Broker_Position', 'period_start', false, 'Identity', 'IDENTITY', ARRAY['MIN', 'MAX'], 'NOT_APPLICABLE',
  'First session of the period, where every broker-side starts from 0 lots (UD116).', 'the period''s first broker date', 'date', 'Never NULL.',
  'The start of the walk.', 'Show beside every figure: holdings before it are unknown.', 'Not the broker''s true holding start: holdings before the period are ignored.'),
 ('Feature_09_Broker_Position', 'ticker', true, 'Identity', 'IDENTITY', ARRAY['COUNT', 'COUNT_DISTINCT'], 'NOT_APPLICABLE',
  'Common stock code (IDX_Stock_Universe Security Type stock).', 'Feature_05.ticker', 'code', 'Never NULL.',
  'The stock traded.', 'Group by it for per-stock figures.', 'Warrants, rights and funds are left out (UD119).'),
 ('Feature_09_Broker_Position', 'broker', true, 'Identity', 'IDENTITY', ARRAY['COUNT', 'COUNT_DISTINCT'], 'NOT_APPLICABLE',
  'Broker code.', 'Feature_05.broker', 'code', 'Never NULL.',
  'The broker of the side.', 'With investor_type it names the broker-side (YP-D).', 'A broker is two sides: its domestic and its foreign clients.'),
 ('Feature_09_Broker_Position', 'investor_type', true, 'Broker Classification', 'DIMENSION', ARRAY['COUNT', 'COUNT_DISTINCT'], 'NOT_APPLICABLE',
  'D for domestic clients, F for foreign clients of the broker.', 'Feature_05.investor_type Domestic -> D, Foreign -> F', 'category', 'Never NULL.',
  'Whose orders the broker executed (the client''s origin, not the broker''s domicile).', 'Filter for the Investor filter (UD118: the only client split).', 'Not an institutional or retail classification.'),
 ('Feature_09_Broker_Position', 'inv_lots', false, 'Smart Money', 'MEASURE', ARRAY['SUM', 'AVG', 'MIN', 'MAX'], 'HIGHER',
  'Lots held at the end of the period: net buys add, net sells take away down to 0 (a sell beyond the lots held moves nothing past them).', 'walk: n > 0 -> inv + n; n < 0 -> inv - min(-n, inv)', 'lots', 'Never NULL; 0 when flat.',
  'The lots the side bought on net in the period and still holds.', 'Sum over sides for the lots held by a group of brokers.', 'Not the broker''s true holding: the walk starts at 0 and ignores trades before the period.'),
 ('Feature_09_Broker_Position', 'avg_cost', false, 'Price', 'MEASURE', ARRAY['AVG', 'WEIGHTED_AVG', 'MIN', 'MAX'], 'CONTEXTUAL',
  'Average cost of the lots held, Rp per share; 0 when inv_lots is 0.', 'walk: on a net buy avg = (avg x inv + px x n) / (inv + n); sells keep it; 0 when inv reaches 0', 'IDR per share', 'Never NULL; 0 when flat.',
  'The price at which the side holds its lots.', 'Compare with last_close; weight by inv_lots across sides.', 'Not the broker''s full-history cost; px is the day''s net-side average price, not each trade.'),
 ('Feature_09_Broker_Position', 'buy_lots', false, 'Broker Flow', 'MEASURE', ARRAY['SUM', 'AVG', 'MAX'], 'HIGHER',
  'Lots bought on net over the net-buy sessions of the period.', 'sum of n over sessions with n > 0', 'lots', 'Never NULL.',
  'How much the side accumulated.', 'buy_value / (buy_lots x 100) is its average buy price.', 'Net per day: a day''s gross buys and sells are netted first.'),
 ('Feature_09_Broker_Position', 'buy_value', false, 'Broker Flow', 'MEASURE', ARRAY['SUM', 'AVG', 'MAX'], 'HIGHER',
  'Rupiah of the net buys: sum of n x px x 100 over the net-buy sessions.', 'sum of n x px x 100 over sessions with n > 0', 'IDR', 'Never NULL.',
  'The money the side put in on net.', 'Divide by buy_lots x 100 for the average buy price.', 'Not the gross buy value of Feature 05.'),
 ('Feature_09_Broker_Position', 'sell_lots', false, 'Broker Flow', 'MEASURE', ARRAY['SUM', 'AVG', 'MAX'], 'HIGHER',
  'Lots sold on net over the net-sell sessions of the period (also beyond the lots held).', 'sum of -n over sessions with n < 0', 'lots', 'Never NULL.',
  'How much the side distributed.', 'sell_value / (sell_lots x 100) is its average sell price.', 'Includes sells of lots bought before the period.'),
 ('Feature_09_Broker_Position', 'sell_value', false, 'Broker Flow', 'MEASURE', ARRAY['SUM', 'AVG', 'MAX'], 'HIGHER',
  'Rupiah of the net sells: sum of -n x px x 100 over the net-sell sessions.', 'sum of -n x px x 100 over sessions with n < 0', 'IDR', 'Never NULL.',
  'The money the side took out on net.', 'Divide by sell_lots x 100 for the average sell price.', 'Not the gross sell value of Feature 05.'),
 ('Feature_09_Broker_Position', 'realized_value', false, 'Historical Outcome', 'MEASURE', ARRAY['SUM', 'AVG', 'MIN', 'MAX'], 'HIGHER',
  'Potential realized P&L: over the net sells, min(lots sold, lots held) x (px - avg_cost) x 100.', 'walk: realized + m x (px - avg) x 100, m = min(-n, inv)', 'IDR', 'Never NULL.',
  'What the side made or lost on the lots it sold out of its period inventory.', 'Sum over sides; read beside unrealized_value.', 'Not the broker''s booked profit: cost and inventory are the walk''s, from 0 at the period start.'),
 ('Feature_09_Broker_Position', 'dip_buy', false, 'Broker Flow', 'MEASURE', ARRAY['SUM', 'MAX'], 'HIGHER',
  'Rupiah bought on net on down days (close below the previous close).', 'sum of |n| x px x 100 over net-buy sessions that are not up days', 'IDR', 'Never NULL.',
  'Buying into weakness.', 'Compared with the other three buckets for behaviour.', 'A day without a comparable close counts as up, not as a dip.'),
 ('Feature_09_Broker_Position', 'dip_sell', false, 'Broker Flow', 'MEASURE', ARRAY['SUM', 'MAX'], 'HIGHER',
  'Rupiah sold on net on down days.', 'sum of |n| x px x 100 over net-sell sessions that are not up days', 'IDR', 'Never NULL.',
  'Selling into weakness.', 'Compared with the other three buckets for behaviour.', 'See dip_buy for the up-day rule.'),
 ('Feature_09_Broker_Position', 'rally_buy', false, 'Broker Flow', 'MEASURE', ARRAY['SUM', 'MAX'], 'HIGHER',
  'Rupiah bought on net on up days (close at or above the previous close).', 'sum of |n| x px x 100 over net-buy up sessions', 'IDR', 'Never NULL.',
  'Buying into strength.', 'Compared with the other three buckets for behaviour.', 'An unchanged close counts as up.'),
 ('Feature_09_Broker_Position', 'rally_sell', false, 'Broker Flow', 'MEASURE', ARRAY['SUM', 'MAX'], 'HIGHER',
  'Rupiah sold on net on up days.', 'sum of |n| x px x 100 over net-sell up sessions', 'IDR', 'Never NULL.',
  'Selling into strength.', 'Compared with the other three buckets for behaviour.', 'An unchanged close counts as up.'),
 ('Feature_09_Broker_Position', 'net_value', false, 'Broker Flow', 'MEASURE', ARRAY['SUM', 'AVG', 'MIN', 'MAX'], 'CONTEXTUAL',
  'Net rupiah over the period: sum of n x px x 100 (buy_value - sell_value); positive is net buying.', 'walk: net_value + n x px x 100', 'IDR', 'Never NULL.',
  'The side''s net money flow in the period.', 'Sum over sides for a group''s net flow; divide by Series.traded_value for Net / value.', 'Not Feature 05 net_value: Regular board only, net per day at the day''s net-side price.'),
 ('Feature_09_Broker_Position', 'last_close', false, 'Price', 'MEASURE', ARRAY['AVG', 'MIN', 'MAX'], 'CONTEXTUAL',
  'The stock''s latest final daily close on or before as_of.', 'Price_Stock_Indonesia_IDX.close', 'IDR per share', 'Never NULL (a stock without a close has no rows).',
  'The price the inventory is valued at.', 'Compare with avg_cost.', 'Not today''s price when the prices run past the broker date.'),
 ('Feature_09_Broker_Position', 'status', false, 'Smart Money', 'DIMENSION', ARRAY['COUNT', 'COUNT_DISTINCT'], 'NOT_APPLICABLE',
  'uw (holds lots, last close below its average cost), pf (holds lots, close at or above cost) or flat (holds nothing).', 'inv_lots > 0 ? (last_close < avg_cost ? uw : pf) : flat', 'category', 'Never NULL.',
  'Whether the side is underwater, in profit or out.', 'Count uw sides for the Underwater column; filter for the Show filter.', 'Flat sides still carry realized P&L.'),
 ('Feature_09_Broker_Position', 'behaviour', false, 'Smart Money', 'DIMENSION', ARRAY['COUNT', 'COUNT_DISTINCT'], 'NOT_APPLICABLE',
  'dipadd, dipsell, rallyadd or rallysell: the largest of dip_buy, dip_sell, rally_buy, rally_sell (ties in that order).', 'argmax of the four buckets', 'category', 'Never NULL.',
  'How the side mostly traded the moves.', 'Filter for the Behaviour filter.', 'Dominance by rupiah, not by count of days.'),
 ('Feature_09_Broker_Position', 'unrealized_value', false, 'Historical Outcome', 'MEASURE', ARRAY['SUM', 'AVG', 'MIN', 'MAX'], 'HIGHER',
  'Potential unrealized P&L at the close: inv_lots x 100 x (last_close - avg_cost); 0 when flat.', 'inv x 100 x (last - avg)', 'IDR', 'Never NULL.',
  'What the held lots gain or lose at the last close.', 'Sum over uw sides for the underwater loss, over pf sides for the paper gain.', 'Paper figure at the walk''s cost; ignores fees and holdings before the period.'),
 ('Feature_09_Broker_Position', 'day_index', false, 'Metadata', 'IDENTITY', ARRAY['COUNT'], 'NOT_APPLICABLE',
  'Positions in the period (0 = period_start) of the sessions the side traded on net, ascending.', 'session index of each walked Feature 05 row', 'session index', 'Never NULL; at least one entry.',
  'When the side was active.', 'Unnest with day_net_value for the daily group net of any filter (feature_09_stock_figures).', 'Sparse: sessions without net trading are absent.'),
 ('Feature_09_Broker_Position', 'day_net_value', false, 'Broker Flow', 'MEASURE', ARRAY['COUNT'], 'NOT_APPLICABLE',
  'n x px x 100 of each session of day_index (same order).', 'n x px x 100 per walked session', 'IDR', 'Never NULL; aligned with day_index.',
  'The side''s daily net flow.', 'Sum per session over a group of sides for up share and Corr.', 'Only sessions with net trading; never add across periods.'),
 ('Feature_09_Broker_Position', 'calculated_at', false, 'Data Quality', 'IDENTITY', ARRAY['MIN', 'MAX', 'COUNT'], 'NOT_APPLICABLE',
  'When refresh_feature_09 wrote the row (one value per refresh).', 'clock_timestamp() at the refresh start', 'timestamp', 'Never NULL.',
  'Which refresh wrote the rows.', 'terminal-api keys its cache on as_of and calculated_at.', 'Not when the market data became available.'),
 -- Feature_09_Broker_Series
 ('Feature_09_Broker_Series', 'as_of', true, 'Identity', 'IDENTITY', ARRAY['COUNT', 'MIN', 'MAX'], 'NOT_APPLICABLE',
  'Newest broker date (the last session of the period).', 'refresh_feature_09 p_as_of', 'date', 'Never NULL.', 'The date of the series.', 'Join on as_of, period_key, ticker.', 'Not the newest price date.'),
 ('Feature_09_Broker_Series', 'period_key', true, 'Identity', 'DIMENSION', ARRAY['COUNT', 'COUNT_DISTINCT'], 'NOT_APPLICABLE',
  'Preset period: 20D, 1M, 3M, 6M or YTD.', 'refresh_feature_09 presets', 'category', 'Never NULL.', 'Which window the series covers.', 'Filter one period.', 'Never sum across periods.'),
 ('Feature_09_Broker_Series', 'period_start', false, 'Identity', 'IDENTITY', ARRAY['MIN', 'MAX'], 'NOT_APPLICABLE',
  'First session of the period (index 0 of the arrays).', 'the period''s first broker date', 'date', 'Never NULL.', 'Where the arrays start.', 'Align the arrays with the sessions from it.', 'Not a listing date.'),
 ('Feature_09_Broker_Series', 'ticker', true, 'Identity', 'IDENTITY', ARRAY['COUNT', 'COUNT_DISTINCT'], 'NOT_APPLICABLE',
  'Common stock code with Position rows in the period.', 'Feature_05.ticker', 'code', 'Never NULL.', 'The stock.', 'Join to Position and Stock.', 'Only stocks with broker-sides in the period.'),
 ('Feature_09_Broker_Series', 'sessions', false, 'Metadata', 'MEASURE', ARRAY['MIN', 'MAX'], 'NOT_APPLICABLE',
  'Number of sessions of the period (the length of both arrays).', 'cardinality of the period''s broker dates', 'sessions', 'Never NULL.', 'The period''s length.', 'Denominator of up share.', 'The same for every stock of a period.'),
 ('Feature_09_Broker_Series', 'last_close', false, 'Price', 'MEASURE', ARRAY['AVG', 'MIN', 'MAX'], 'CONTEXTUAL',
  'The stock''s latest final daily close on or before as_of.', 'Price_Stock_Indonesia_IDX.close', 'IDR per share', 'Never NULL.', 'The valuation price.', 'Show as the table''s Close.', 'May be older than as_of for a suspended stock.'),
 ('Feature_09_Broker_Series', 'price_change', false, 'Return', 'MEASURE', ARRAY['AVG', 'MEDIAN', 'MIN', 'MAX'], 'CONTEXTUAL',
  'last_close / the latest final close on or before the broker date before the period - 1.', 'last / close before the period - 1', 'ratio', 'NULL when the stock has no close before the period (a new listing) or that close is 0.',
  'The stock''s move over the period.', 'Show as the table''s Price column; the accumulation filter''s weakness test.', 'A ratio (0.05 = 5 %); prices are the stored, adjusted ones.'),
 ('Feature_09_Broker_Series', 'traded_value', false, 'Volume', 'MEASURE', ARRAY['SUM', 'AVG', 'MAX'], 'HIGHER',
  'Rupiah traded in the period on the Regular board: the sum of every broker row''s buy value.', 'sum of Feature_05.buy_value (Regular) over the period', 'IDR', 'Never NULL.',
  'How much of the stock changed hands.', 'Denominator of Net / value.', 'Regular board only; every trade has one buyer, so buy value is the traded value.'),
 ('Feature_09_Broker_Series', 'daily_return', false, 'Return', 'MEASURE', ARRAY['COUNT'], 'NOT_APPLICABLE',
  'Per session of the period: close / the stock''s previous final close - 1.', 'close(d) / previous close - 1', 'ratio', 'Array never NULL; an entry is NULL on a session without a close, without an earlier one, or after a close of 0.',
  'The stock''s daily moves.', 'The x of Corr.', 'Entries are aligned with the period''s sessions, not with calendar days.'),
 ('Feature_09_Broker_Series', 'daily_traded_value', false, 'Volume', 'MEASURE', ARRAY['COUNT'], 'NOT_APPLICABLE',
  'Per session of the period: the Regular board broker buy value of the stock (0 without trades).', 'sum of Feature_05.buy_value per session', 'IDR', 'Never NULL; 0 on a session without trades.',
  'Daily traded value.', 'The denominator of each day of Corr.', 'Aligned with the period''s sessions.'),
 ('Feature_09_Broker_Series', 'calculated_at', false, 'Data Quality', 'IDENTITY', ARRAY['MIN', 'MAX', 'COUNT'], 'NOT_APPLICABLE',
  'When refresh_feature_09 wrote the row.', 'clock_timestamp() at the refresh start', 'timestamp', 'Never NULL.', 'Which refresh wrote it.', 'Operational freshness only.', 'Not a data date.'),
 -- Feature_09_Broker_Stock
 ('Feature_09_Broker_Stock', 'as_of', true, 'Identity', 'IDENTITY', ARRAY['COUNT', 'MIN', 'MAX'], 'NOT_APPLICABLE',
  'Newest broker date.', 'refresh_feature_09 p_as_of', 'date', 'Never NULL.', 'The date the figures describe.', 'Filter as_of = max(as_of).', 'Not the newest price date.'),
 ('Feature_09_Broker_Stock', 'period_key', true, 'Identity', 'DIMENSION', ARRAY['COUNT', 'COUNT_DISTINCT'], 'NOT_APPLICABLE',
  'Preset period: 20D, 1M, 3M, 6M or YTD.', 'refresh_feature_09 presets', 'category', 'Never NULL.', 'The window.', 'Filter one period.', 'Never sum across periods.'),
 ('Feature_09_Broker_Stock', 'period_start', false, 'Identity', 'IDENTITY', ARRAY['MIN', 'MAX'], 'NOT_APPLICABLE',
  'First session of the period.', 'the period''s first broker date', 'date', 'Never NULL.', 'The walk''s start.', 'Label the period.', 'Holdings before it are ignored.'),
 ('Feature_09_Broker_Stock', 'ticker', true, 'Identity', 'IDENTITY', ARRAY['COUNT', 'COUNT_DISTINCT'], 'NOT_APPLICABLE',
  'Common stock code.', 'Feature_05.ticker', 'code', 'Never NULL.', 'The stock.', 'One row per stock per key pair.', 'Only stocks with broker-sides under the investor key.'),
 ('Feature_09_Broker_Stock', 'investor_key', true, 'Identity', 'DIMENSION', ARRAY['COUNT', 'COUNT_DISTINCT'], 'NOT_APPLICABLE',
  'Investor filter: all, D (domestic clients) or F (foreign clients).', 'Position.investor_type, or every side for all', 'category', 'Never NULL.',
  'Which broker-sides the figures read.', 'Pick the page''s Investor filter.', 'Never sum all with D and F: all already holds both.'),
 ('Feature_09_Broker_Stock', 'show_key', true, 'Identity', 'DIMENSION', ARRAY['COUNT', 'COUNT_DISTINCT'], 'NOT_APPLICABLE',
  'Show filter: all, uw (underwater sides) or pf (in-profit sides).', 'Position.status, or every side for all', 'category', 'Never NULL.',
  'Which sides the show-dependent figures read (realized, held, unrealized, group net, daily net).', 'Pick the page''s Show filter.', 'The status counts, losses and gains read every side of the investor key whatever the show key.'),
 ('Feature_09_Broker_Stock', 'sides', false, 'Metadata', 'MEASURE', ARRAY['SUM', 'AVG', 'MAX'], 'CONTEXTUAL',
  'Broker-sides of the stock under the investor key (any status).', 'count of Position rows', 'broker-sides', 'Never NULL; at least 1.', 'How many sides traded the stock.', 'Context for the counts.', 'Not the number of brokers (a broker is two sides).'),
 ('Feature_09_Broker_Stock', 'n_uw', false, 'Smart Money', 'MEASURE', ARRAY['SUM', 'AVG', 'MAX'], 'HIGHER',
  'Broker-sides underwater (holding, close below their cost).', 'count of sides with status uw', 'broker-sides', 'Never NULL.', 'How many sides are trapped.', 'Show as "n_uw of n_uw + n_pf".', 'Counts sides, not lots.'),
 ('Feature_09_Broker_Stock', 'n_pf', false, 'Smart Money', 'MEASURE', ARRAY['SUM', 'AVG', 'MAX'], 'HIGHER',
  'Broker-sides in profit (holding, close at or above their cost).', 'count of sides with status pf', 'broker-sides', 'Never NULL.', 'How many sides hold a gain.', 'n_uw + n_pf is the sides holding lots.', 'Counts sides, not lots.'),
 ('Feature_09_Broker_Stock', 'uw_loss', false, 'Historical Outcome', 'MEASURE', ARRAY['SUM', 'MIN', 'AVG'], 'LOWER',
  'Underwater loss: the sum of unrealized_value of the underwater sides (zero or negative).', 'sum of unrealized_value where status uw', 'IDR', 'Never NULL; 0 without underwater sides.',
  'How much the trapped sides lose at the close.', 'The scatter''s size; depth = uw_loss / uw_cost.', 'Paper loss at the walk''s cost.'),
 ('Feature_09_Broker_Stock', 'uw_cost', false, 'Price', 'MEASURE', ARRAY['SUM', 'AVG', 'MAX'], 'CONTEXTUAL',
  'Cost of the underwater lots: the sum of inv_lots x 100 x avg_cost of the underwater sides.', 'sum of inv x 100 x avg where status uw', 'IDR', 'Never NULL.', 'The money trapped.', 'Depth = uw_loss / uw_cost.', 'At the walk''s cost.'),
 ('Feature_09_Broker_Stock', 'pf_gain', false, 'Historical Outcome', 'MEASURE', ARRAY['SUM', 'MAX', 'AVG'], 'HIGHER',
  'Paper gain: the sum of unrealized_value of the in-profit sides (zero or positive).', 'sum of unrealized_value where status pf', 'IDR', 'Never NULL.', 'How much the in-profit sides gain at the close.', 'Gain % = pf_gain / pf_cost.', 'Paper gain at the walk''s cost.'),
 ('Feature_09_Broker_Stock', 'pf_cost', false, 'Price', 'MEASURE', ARRAY['SUM', 'AVG', 'MAX'], 'CONTEXTUAL',
  'Cost of the in-profit lots: the sum of inv_lots x 100 x avg_cost of the in-profit sides.', 'sum of inv x 100 x avg where status pf', 'IDR', 'Never NULL.', 'The money in profit.', 'Gain % = pf_gain / pf_cost.', 'At the walk''s cost.'),
 ('Feature_09_Broker_Stock', 'realized', false, 'Historical Outcome', 'MEASURE', ARRAY['SUM', 'MIN', 'MAX'], 'HIGHER',
  'Potential realized P&L of the sides of the show key.', 'sum of realized_value where show key matches', 'IDR', 'Never NULL.', 'What the group made or lost on its sells.', 'Read beside unrealized.', 'At the walk''s cost.'),
 ('Feature_09_Broker_Stock', 'nearest_cost', false, 'Price', 'MEASURE', ARRAY['MIN', 'AVG'], 'CONTEXTUAL',
  'The lowest average cost among the underwater sides.', 'min(avg_cost) where status uw', 'IDR per share', 'NULL without underwater sides.', 'The first cost level overhead (supply when the price recovers).', 'Show with nearest_cost / last_close - 1.', 'One side''s cost, not a group average.'),
 ('Feature_09_Broker_Stock', 'loss_d', false, 'Historical Outcome', 'MEASURE', ARRAY['SUM', 'MIN'], 'LOWER',
  'Underwater loss of the domestic sides.', 'sum of unrealized_value where status uw and investor D', 'IDR', 'Never NULL.', 'Domestic share of the trapped loss.', 'loss_f / (loss_d + loss_f) is the foreign share.', 'Paper loss.'),
 ('Feature_09_Broker_Stock', 'loss_f', false, 'Historical Outcome', 'MEASURE', ARRAY['SUM', 'MIN'], 'LOWER',
  'Underwater loss of the foreign sides.', 'sum of unrealized_value where status uw and investor F', 'IDR', 'Never NULL.', 'Foreign share of the trapped loss.', 'See loss_d.', 'Paper loss.'),
 ('Feature_09_Broker_Stock', 'gain_d', false, 'Historical Outcome', 'MEASURE', ARRAY['SUM', 'MAX'], 'HIGHER',
  'Paper gain of the domestic sides.', 'sum of unrealized_value where status pf and investor D', 'IDR', 'Never NULL.', 'Domestic share of the paper gain.', 'In profit view.', 'Paper gain.'),
 ('Feature_09_Broker_Stock', 'gain_f', false, 'Historical Outcome', 'MEASURE', ARRAY['SUM', 'MAX'], 'HIGHER',
  'Paper gain of the foreign sides.', 'sum of unrealized_value where status pf and investor F', 'IDR', 'Never NULL.', 'Foreign share of the paper gain.', 'In profit view.', 'Paper gain.'),
 ('Feature_09_Broker_Stock', 'held_lots', false, 'Smart Money', 'MEASURE', ARRAY['SUM', 'AVG', 'MAX'], 'HIGHER',
  'Lots held by the holding sides of the show key.', 'sum of inv_lots where inv_lots > 0 and show key matches', 'lots', 'Never NULL.', 'The group''s inventory.', 'Avg cost = held_cost / held_lots.', 'Inventory from 0 at the period start.'),
 ('Feature_09_Broker_Stock', 'held_cost', false, 'Price', 'MEASURE', ARRAY['SUM', 'MAX'], 'CONTEXTUAL',
  'Cost basis of those lots in lots x Rp per share (the prototype''s hCost): the sum of inv_lots x avg_cost.', 'sum of inv x avg where inv > 0 and show key matches', 'lots x IDR per share', 'Never NULL.', 'The group''s cost; x 100 is its money in the stock.', 'Avg cost = held_cost / held_lots; Close vs cost = last_close / avg cost - 1.', 'Not rupiah: multiply by 100 for the money (uw_cost and pf_cost are already rupiah).'),
 ('Feature_09_Broker_Stock', 'unrealized', false, 'Historical Outcome', 'MEASURE', ARRAY['SUM', 'MIN', 'MAX'], 'HIGHER',
  'Potential unrealized P&L of the holding sides of the show key.', 'sum of unrealized_value where inv > 0 and show key matches', 'IDR', 'Never NULL.', 'The group''s paper P&L.', 'The table''s Unrealized P&L (shown as missing when held_lots is 0).', 'Paper figure.'),
 ('Feature_09_Broker_Stock', 'group_net_lots', false, 'Broker Flow', 'MEASURE', ARRAY['SUM', 'MIN', 'MAX'], 'CONTEXTUAL',
  'Net lots of the sides of the show key: the sum of buy_lots - sell_lots.', 'sum of buy_lots - sell_lots where show key matches', 'lots', 'Never NULL.', 'The group''s net accumulation.', 'The table''s Group net lots.', 'Includes sells beyond the lots held.'),
 ('Feature_09_Broker_Stock', 'net_value', false, 'Broker Flow', 'MEASURE', ARRAY['SUM', 'MIN', 'MAX'], 'CONTEXTUAL',
  'Net rupiah of the sides of the show key: the sum of their net_value.', 'sum of net_value where show key matches', 'IDR', 'Never NULL.', 'The group''s net money flow.', 'Net / value = net_value / traded_value (the accumulation filter: 6 % and 3 %).', 'Regular board only.'),
 ('Feature_09_Broker_Stock', 'traded_value', false, 'Volume', 'MEASURE', ARRAY['SUM', 'AVG', 'MAX'], 'HIGHER',
  'The stock''s traded value over the period (Feature_09_Broker_Series.traded_value).', 'Series.traded_value', 'IDR', 'Never NULL.', 'Market activity in the stock.', 'Denominator of Net / value.', 'Regular board only.'),
 ('Feature_09_Broker_Stock', 'up_share', false, 'Broker Persistence', 'MEASURE', ARRAY['AVG', 'MIN', 'MAX'], 'HIGHER',
  'Share of the period''s sessions on which the group (sides of the show key) bought on net.', 'count(daily group net > 0) / sessions', 'ratio', 'NULL only without a Series row.', 'How steadily the group bought.', 'The accumulation filter''s steady buying test (>= 0.60 with net_value > 0).', 'Counts days, not size.'),
 ('Feature_09_Broker_Stock', 'corr', false, 'Smart Money', 'MEASURE', ARRAY['AVG', 'MIN', 'MAX'], 'CONTEXTUAL',
  'Pearson correlation of the daily return with the group''s daily net value / traded value, over the sessions with traded value and a return.', 'Pearson(daily_return, group net / daily_traded_value), n >= 20', 'correlation', 'NULL with fewer than 20 such sessions or no variance.',
  'Whether the group buys on up days (positive) or against the move (negative).', 'The table''s Corr.', 'Not causal; small samples are noisy.'),
 ('Feature_09_Broker_Stock', 'price_change', false, 'Return', 'MEASURE', ARRAY['AVG', 'MEDIAN', 'MIN', 'MAX'], 'CONTEXTUAL',
  'The stock''s price change over the period (Series.price_change).', 'Series.price_change', 'ratio', 'NULL for a stock without a close before the period.', 'The move the brokers traded.', 'The table''s Price column.', 'A ratio, adjusted prices.'),
 ('Feature_09_Broker_Stock', 'last_close', false, 'Price', 'MEASURE', ARRAY['AVG', 'MIN', 'MAX'], 'CONTEXTUAL',
  'The stock''s latest final close on or before as_of (Series.last_close).', 'Series.last_close', 'IDR per share', 'Never NULL.', 'The valuation price.', 'The table''s Close.', 'May be older than as_of for a suspended stock.'),
 ('Feature_09_Broker_Stock', 'calculated_at', false, 'Data Quality', 'IDENTITY', ARRAY['MIN', 'MAX', 'COUNT'], 'NOT_APPLICABLE',
  'When refresh_feature_09 wrote the row.', 'clock_timestamp() at the refresh start', 'timestamp', 'Never NULL.', 'Which refresh wrote it.', 'Operational freshness only.', 'Not a data date.')),
cc AS (
    INSERT INTO public."Column_Catalog" (table_schema, table_name, column_name, ordinal_position, data_type, is_nullable,
        default_expression, is_primary_key, definition, source_column_or_expression, unit, null_rule, source_code_paths,
        documentation_status)
    SELECT 'public', c.table_name, c.column_name, c.ordinal_position, c.data_type, c.is_nullable = 'YES', c.column_default,
           d.pk, d.definition, d.calculation, d.unit, d.null_rule,
           ARRAY['database/migrations/20261206_001_feature_09_broker_position.sql', 'verification/broker_pnl/db/REHEARSAL.md'],
           'VERIFIED'
    FROM information_schema.columns AS c JOIN d ON d.table_name = c.table_name AND d.column_name = c.column_name
    WHERE c.table_schema = 'public'
    RETURNING table_name
)
INSERT INTO public."Feature_Catalog" (feature_table, feature_column, grain, feature_category, definition, calculation,
    source_tables, source_columns, lookback_window, minimum_history, unit, null_rule, refresh_trigger, dependency_rule,
    version, is_active, semantic_role, allowed_aggregations, ranking_interpretation, is_filterable, is_groupable,
    availability_rule, point_in_time_safe, historical_metadata_warning, analytical_interpretation, recommended_use,
    misuse_warning, semantic_review_status, validation_evidence)
SELECT d.table_name, d.column_name,
       CASE d.table_name WHEN 'Feature_09_Broker_Basis' THEN 'Stock x corporate action (ex date, type)'
                         WHEN 'Feature_09_Broker_Position' THEN 'Newest broker date x preset period x stock x broker x investor type'
                         WHEN 'Feature_09_Broker_Series' THEN 'Newest broker date x preset period x stock'
                         ELSE 'Newest broker date x preset period x stock x investor key x show key' END,
       d.category, d.definition, d.calculation,
       CASE d.table_name WHEN 'Feature_09_Broker_Basis' THEN 'idx_event_annotation, Feature_05_Foreign_Domestic_Broker_Detail, Price_Stock_Indonesia_IDX (terminal-publisher broker_basis)'
                         ELSE 'Feature_05_Foreign_Domestic_Broker_Detail, Price_Stock_Indonesia_IDX, IDX_Stock_Universe, Feature_09_Broker_Basis' END,
       d.calculation,
       CASE d.table_name WHEN 'Feature_09_Broker_Basis' THEN '21 days after the ex date'
                         ELSE 'The preset period: 20, 21, 63 or 126 broker sessions, or the sessions of the year, ending on as_of' END,
       CASE d.table_name WHEN 'Feature_09_Broker_Basis' THEN '3 broker sessions on each side of the ex date'
                         ELSE '1 broker session' END,
       d.unit, d.null_rule,
       'refresh_feature_09(date, jsonb) by terminal-publisher after the broker basis of its run is measured, when the broker date, a broker round, the window''s prices or the basis decisions changed',
       'Requires Feature 05 (Regular board) of the period''s sessions, the final daily closes through as_of, IDX_Stock_Universe and the publisher''s basis decisions',
       'v1', true, d.role, d.aggs, d.ranking, true, d.role <> 'MEASURE',
       'Use the rows of the newest as_of after terminal-publisher refreshed them; the previous date''s rows are replaced.', false,
       'Current stock universe; basis decisions as of the refresh; every broker-side starts at 0 lots on the period''s first session (UD116), so holdings before the period are not known.',
       d.interpretation, d.use_, d.misuse, 'CALCULATION_VERIFIED',
       ARRAY['database/migrations/20261206_001_feature_09_broker_position.sql', 'verification/broker_pnl/db/REHEARSAL.md',
             'verification/broker_pnl/CONTRACT.md', 'BROKER_PNL_FORMULAS.md', 'DATABASE_CHANGELOG.md']
FROM d WHERE EXISTS (SELECT 1 FROM cc WHERE cc.table_name = d.table_name);

DO $check$
DECLARE
    n integer;
BEGIN
    SELECT count(*) INTO n FROM information_schema.columns AS c
    WHERE c.table_schema = 'public' AND c.table_name LIKE 'Feature\_09\_Broker\_%'
      AND (NOT EXISTS (SELECT 1 FROM public."Column_Catalog" AS k WHERE k.table_schema = 'public'
                       AND k.table_name = c.table_name AND k.column_name = c.column_name)
           OR NOT EXISTS (SELECT 1 FROM public."Feature_Catalog" AS f WHERE f.feature_table = c.table_name
                          AND f.feature_column = c.column_name AND f.is_active));
    IF n > 0 THEN
        RAISE EXCEPTION '% columns of the Feature_09_Broker_* tables lack a Column_Catalog or active Feature_Catalog row', n;
    END IF;
    IF (SELECT count(*) FROM public."Feature_Catalog" WHERE feature_table LIKE 'Feature\_09\_Broker\_%' AND is_active) <> 73
       OR (SELECT count(*) FROM public."Table_Catalog" WHERE table_name LIKE 'Feature\_09\_Broker\_%') <> 4 THEN
        RAISE EXCEPTION 'expected 73 active Feature_Catalog rows and 4 Table_Catalog rows of the Feature_09_Broker_* tables';
    END IF;
    IF NOT has_table_privilege('terminal_market_reader', 'public."Feature_09_Broker_Position"', 'SELECT')
       OR NOT has_table_privilege('terminal_market_reader', 'public."Feature_09_Broker_Stock"', 'SELECT')
       OR NOT has_table_privilege('terminal_market_reader', 'public."Feature_09_Broker_Series"', 'SELECT')
       OR NOT has_table_privilege('terminal_market_reader', 'public."Feature_09_Broker_Basis"', 'SELECT')
       OR NOT has_function_privilege('terminal_market_reader', 'public.feature_09_aggregate(text, text, text, text[], text)', 'EXECUTE')
       OR NOT has_function_privilege('terminal_market_reader', 'public.feature_09_positions(date, date, text[])', 'EXECUTE')
       OR NOT has_function_privilege('terminal_market_reader', 'public.feature_09_stock_days(date, date, text[])', 'EXECUTE')
       OR has_function_privilege('terminal_market_reader', 'public.refresh_feature_09(date, jsonb)', 'EXECUTE')
       OR has_function_privilege('public', 'public.refresh_feature_09(date, jsonb)', 'EXECUTE')
       OR has_function_privilege('public', 'public.feature_09_aggregate(text, text, text, text[], text)', 'EXECUTE')
       OR NOT has_function_privilege('terminal_publisher_login', 'public.refresh_feature_09(date, jsonb)', 'EXECUTE')
       OR has_table_privilege('terminal_publisher_login', 'public."Feature_09_Broker_Position"', 'INSERT') THEN
        RAISE EXCEPTION 'a grant of this migration is missing, or a reader may run the refresh or write the tables';
    END IF;
    IF EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'market_ai_sql_reader')
       AND has_table_privilege('market_ai_sql_reader', 'public."Feature_09_Broker_Position"', 'SELECT') THEN
        RAISE EXCEPTION 'the AI reader must not read Feature_09_Broker_Position (not exposed to the AI in this step)';
    END IF;
END
$check$;

COMMIT;

-- Rollback (only with the user's go; nothing reads the tables before the publisher's family broker_pnl is deployed):
-- BEGIN;
-- DELETE FROM public."Feature_Catalog" WHERE feature_table LIKE 'Feature\_09\_Broker\_%';
-- DELETE FROM public."Column_Catalog" WHERE table_schema = 'public' AND table_name LIKE 'Feature\_09\_Broker\_%';
-- DELETE FROM public."Table_Catalog" WHERE table_schema = 'public' AND table_name LIKE 'Feature\_09\_Broker\_%';
-- DROP FUNCTION public.refresh_feature_09(date, jsonb);
-- DROP FUNCTION public.feature_09_aggregate(text, text, text, text[], text);
-- DROP FUNCTION public.feature_09_stock_figures(date, text, text[], text[], text[], text);
-- DROP FUNCTION public.feature_09_stock_days(date, date, text[]);
-- DROP FUNCTION public.feature_09_positions(date, date, text[]);
-- DROP AGGREGATE public.feature_09_product(double precision);
-- DROP AGGREGATE public.feature_09_walk(double precision, double precision, boolean);
-- DROP FUNCTION public.feature_09_walk_step(double precision[], double precision, double precision, boolean);
-- DROP FUNCTION public.feature_09_sessions(date, date);
-- DROP FUNCTION public.feature_09_universe();
-- DROP TABLE public."Feature_09_Broker_Stock", public."Feature_09_Broker_Series", public."Feature_09_Broker_Position",
--     public."Feature_09_Broker_Basis";
-- REVOKE broker_pnl_refresher FROM terminal_publisher_login;
-- DROP ROLE broker_pnl_refresher;
-- COMMIT;
