-- FUTURE_PLAN EDGE-ALGO-FLOW (the user 2026-12-15: "a1-a3 + a5 / ini akan menambah line flow timeline. ada toggle mau
-- tambah edge algo atau tidak"; UD274 A: the member pick in SQL, a step in the publisher's existing run; UD275 A; UD276:
-- one toggle that adds lines; UD285: a members table and its SQL function as a forward migration, a publisher step, the
-- gates of at least 120 sessions of broker history and 3 qualifying members, else "not available" with its reason).
--
-- What it holds (rule version 1; every value of session t reads data up to t only; Regular board; a member is one broker
-- on one investor side, broker x investor type, the client's identity, not the broker's domicile):
--   edge_algo_pick    one row per stock and pick: the first session of each calendar month in the stock's own sessions.
--                     The pick reads the (at most) 250 sessions strictly before it and holds for the sessions from it to
--                     the next pick, so a past line never changes. status ok, short_history (fewer than 120 sessions
--                     before it) or few_members (fewer than 3 followers); a, b and the residual SD of the followers' sum
--                     against the return over the same window (A3).
--   edge_algo_member  the members of each pick: F followers (A1), A absorbers (A2), S style-switch candidates (A5), each
--                     with its rank, its Corr. over the window and its share of the window's activity.
--   edge_algo_day     one row per stock and session: the adjusted return, the traded value, the followers' and the
--                     absorbers' net value, the value the price explains (A3: (a + b x return) x traded value), the
--                     10-session gap in SD units and its mark, the 20-session price move in SD units, the style-switch
--                     share and its mark (A5) with the members that switched; the 10-session price move in SD units,
--                     the correlation break (A4: the two correlations, the Fisher z and its mark), the members below their
--                     own cost (A6: only on a marked session, the members, their share and their cost) and the valley
--                     divergence (A7: only on a marked session, the two lows, the move between them and the followers'
--                     net between them).
--
-- A4, A6, A7 (the user 2026-12-16, UD309: "possible kalau kita build langsung ketujunya, jadi saya bisa liat visually which
-- yang works?" and "Ya, jalankan semua"): extra lab lines beside A1, A2, A3, A5, in this same migration (not applied yet).
--
-- The rule (FUTURE_PLAN EDGE-ALGO-FLOW, the study of 2026-12-15 and the approved mockup's values):
--   * Sessions: the dates with Regular broker rows of the stock (traded value > 0) and a final Daily close.
--   * Return of session t: (close_t x m + D) / previous final close - 1, on the stored closes (split-adjusted) with the
--     corporate-action basis the database already uses (corporate_action_price_basis()): m the factor of a share-count
--     action the stored history does not carry (not_carried) on the span, D a cash dividend per share on the stored scale
--     (divided by the factors of the later carried actions). An action whose basis is uncertain (unverified, ambiguous,
--     no_terms, no_price), two dividends on one ex date, a dividend and a share-count action on one span, or a dividend
--     not in IDR leave the return empty (note 'basis'). FUTURE_PLAN's ADRO 2024-11-28 (dividend Rp 1,358.18, close 3,670
--     to 2,760): +12.2 % instead of -24.8 %.
--   * Limit-like sessions (no ARA/ARB rule table exists, LEADERBOARD_SPEC.md:48): the return at least 6.5 % with the close
--     at the high, or at most -6.5 % with the close at the low (note 'limit'): left out of every Corr. and fit (the flow
--     is truncated there), kept in the price moves.
--   * Member flow y = net value / the session's traded value (Broker P&L's normalisation; 0 on a session it did not trade).
--   * Pick (A1, A2): pool = the 40 members with the largest gross over the window among those active (gross > 0) on at
--     least half its sessions; Corr. = Pearson(y, return) over the window's sessions without a note. Followers: up to 15
--     by Corr.; a new one needs Corr. >= 0.10, a member of the previous pick stays while it ranks in the top 22 with Corr.
--     >= 0.05. Absorbers: the same on the other side (Corr. <= -0.10 to enter, <= -0.05 and the bottom 22 to stay).
--   * Gates: fewer than 120 sessions before the pick: short_history; fewer than 3 followers: few_members (no line).
--   * Fit (A3): OLS of the followers' summed y on the return over the window: a, b, residual SD (population).
--   * Day (A3): resid = (followers' y - a - b x return) / SD; gap_z = the sum of the last 10 resid / sqrt(10) (all 10
--     present); mark when gap_z >= 1.5, the 10-session log price move <= ln 0.95 and the followers net buyers over them.
--   * Style switch (A5): candidates of a pick = of the 120 sessions before it, the 40 largest by gross active on at least
--     60 % of them, long Corr. >= 0.15. On session t, a candidate switched when over the 20 sessions to t its Corr. is
--     <= -0.10 (at least 15 sessions without a note), its net over the traded value is > 0 and |net| / gross >= 0.10;
--     share S = the sum of the switchers' net over the traded value; pz = the 20-session log move / (the population SD of
--     the 120 daily log returns to t x sqrt(20)); mark when pz <= -1 and S >= 0.02.
--   * Price move over 10 sessions (A4, A6): pz10 = the 10-session log move / (the same 120-session SD x sqrt(10)); a fall
--     is pz10 <= -1 (the study's advisor 1 and advisor 6 price-down episode).
--   * Correlation break (A4; the study's advisor 1, FUTURE_PLAN A4): the members are the followers of the pick in force 79
--     sessions before t, so they were chosen before both windows. Their summed flow y over the 80 sessions to t: r20 =
--     Corr.(y, return) over the last 20 sessions (at least 18 without a note), r60 = over the 60 before them (at least 58);
--     z = (atanh r20 - atanh r60) / sqrt(1 / (n20 - 3) + 1 / (n60 - 3)), the correlations clipped to +-0.999. Mark when
--     z <= -2, r20 < 0, those members net buyers over the last 10 sessions and pz10 <= -1. Stored: z on every session it is
--     computed (the legend); the two Corr. and the pick on a marked session only.
--   * Below their own cost (A6; the study's advisor 6, "ADshare", FUTURE_PLAN A6): on a fall (pz10 <= -1), of the 40
--     members with the largest gross over the 60 sessions to t, those with net lots bought over the 60 sessions > 0, net
--     lots bought over the last 10 > 0 and the close below their own average buy price over the 60 sessions (buy value /
--     (buy lots x 100), less the cash dividends that went ex after each buy). share = their net value over the last 10
--     sessions / the traded value of those sessions; mark when share >= 0.22 (the top third of the study's falls). Only a
--     window on one basis: no share-count action and no uncertain basis in it, and the broker prices on the closes' scale
--     (the mean of ln(VWAP / close) over the 60 sessions within ln 1.04, the publisher's BASIS_TOLERANCE). Stored on a
--     marked session only: the share, the members' combined cost and each member with its cost.
--   * Valley divergence (A7; the study's advisor 4 "PLD", FUTURE_PLAN A7): a swing low is a session whose adjusted log
--     price is the lowest of the 3 sessions either side; it is known 3 sessions later. On session t the swing low of t - 3
--     is a valley when the previous swing low is 10 to 60 sessions before it, the adjusted log price at least 0.03 lower and
--     the followers' net value between them (each session's own pick) positive on every session counted (a line on each).
--     Mark on t; stored on the marked session: both lows, the move and the followers' net between them.
--   Not a signal: the study found no proven buy edge (FUTURE_PLAN; UD275: the marks stay lab until the large test; A4-A7
--   are unproven, UD305: a description, not a signal).
--
-- Functions:
--   edge_algo_return_basis()               per stock and ex date the return adjustment (from corporate_action_price_basis
--                                          and the cash dividends); read-only. edge_algo_tag() its text on a session
--                                          (edge_algo_day.ret_basis): the daily refresh rewrites a stock from a session
--                                          whose stored adjustment is not the one of the day (a dividend recorded late, a
--                                          history pulled again after a split).
--   edge_algo_ticker(ticker, from, through) rewrites one stock from session `from` (NULL: from its first session) to
--                                          `through`; the picks before `from` are kept (their windows end before it). Used
--                                          by refresh_edge_algo only.
--   refresh_edge_algo(through, mode, recompute, tickers) SECURITY DEFINER, executed through the NOLOGIN role
--                                          edge_algo_refresher granted to terminal_publisher_login. mode 'daily': every
--                                          stock with Regular sessions after its last stored one (seconds; on the first
--                                          session of a month every stock reads its 250-session window, about 6.5 M rows,
--                                          1-2 minutes, measured 2026-12-15), plus `recompute` {"TICKER": "YYYY-MM-DD"}
--                                          (old data corrected: from that date), a new listing (broker rows within 400
--                                          days) from its first session; an older stock without rows is answered
--                                          not_built; nothing before the first full build. mode 'full': every stock (or `tickers`) from its first
--                                          session: the first build, a large job (AGENTS.md "Postgres memory after large
--                                          updates": a declared job, the cache drop after).
--
-- Size (estimate from the study, to be measured by the first full build): day rows one per stock and session since 2018
-- (about 1.9 M for 860 stocks), picks about 110 k, members about 1.5-3 M; A4-A7 make a day row about 30 % larger (A4's z
-- and the 10-session move on most sessions, A6's members on about 3 % of them: measured 188 against 130 bytes a row on a
-- local extract of 6 stocks, 2026-12-16), about 0.6-0.8 GB in all. Indexes: the primary keys (every reader
-- filters by ticker first: the publisher reads one stock's rows, refresh probes a stock's last session) and a partial
-- index of the sessions with an adjusted return (about 6,000 rows: the daily basis check).
-- Catalog: Table_Catalog and Column_Catalog rows below (category Derived, PARTIAL: verified on a local extract only); not a
-- Feature table and not exposed to the AI (no Feature_Catalog or AI_* rows, no grant to market_ai_sql_reader).
-- Grants: SELECT on the three tables and EXECUTE of edge_algo_return_basis to terminal_market_reader and pgweb_reader;
-- edge_algo_ticker to nobody (the owner; refresh calls it); refresh_edge_algo to edge_algo_refresher only.
-- Expand-only: three new tables, three functions and one NOLOGIN role; nothing the live site's code reads changes.
-- Rollback (forward-only): DROP FUNCTION refresh_edge_algo, edge_algo_ticker, edge_algo_return_basis; DROP TABLE
-- edge_algo_day, edge_algo_member, edge_algo_pick; DROP ROLE edge_algo_refresher; DELETE the catalog rows below.
BEGIN;
SET LOCAL lock_timeout = '10s';
SET LOCAL statement_timeout = '5min';

DO $preflight$
BEGIN
    IF to_regclass('public.edge_algo_pick') IS NOT NULL OR to_regclass('public.edge_algo_member') IS NOT NULL
       OR to_regclass('public.edge_algo_day') IS NOT NULL THEN
        RAISE EXCEPTION 'an edge_algo_* table already exists: reconcile before applying';
    END IF;
    IF EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'edge_algo_refresher') THEN
        RAISE EXCEPTION 'role edge_algo_refresher already exists: reconcile before applying';
    END IF;
    IF to_regclass('public."Feature_05_Foreign_Domestic_Broker_Detail"') IS NULL OR to_regclass('public."Price_Stock_Indonesia_IDX"') IS NULL
       OR to_regclass('public.idx_event_annotation') IS NULL THEN
        RAISE EXCEPTION 'Feature 05, the price table and idx_event_annotation are required first';
    END IF;
    -- A6 reads the lots (a member's average buy price): the columns must be there before the function runs
    IF (SELECT count(*) FROM information_schema.columns WHERE table_schema = 'public'
          AND table_name = 'Feature_05_Foreign_Domestic_Broker_Detail' AND column_name IN ('buy_lots', 'sell_lots')) <> 2 THEN
        RAISE EXCEPTION 'Feature_05_Foreign_Domestic_Broker_Detail.buy_lots and sell_lots are required (A6 reads them)';
    END IF;
    IF to_regprocedure('public.corporate_action_price_basis()') IS NULL OR to_regprocedure('public.feature_09_universe()') IS NULL THEN
        RAISE EXCEPTION 'apply 20261130_002 (corporate_action_price_basis) and 20261206_001 (feature_09_universe) first';
    END IF;
    IF NOT EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'terminal_market_reader')
       OR NOT EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'pgweb_reader')
       OR NOT EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'terminal_publisher_login') THEN
        RAISE EXCEPTION 'roles terminal_market_reader, pgweb_reader and terminal_publisher_login are required';
    END IF;
    IF (SELECT tableowner FROM pg_tables WHERE schemaname = 'public' AND tablename = 'Feature_05_Foreign_Domestic_Broker_Detail')
       IS DISTINCT FROM current_user THEN
        RAISE EXCEPTION 'apply this migration as the owner of the Feature tables (Feature_05_Foreign_Domestic_Broker_Detail): refresh_edge_algo runs with its rights';
    END IF;
END
$preflight$;

CREATE ROLE edge_algo_refresher NOLOGIN;
COMMENT ON ROLE edge_algo_refresher IS
    'FUTURE_PLAN EDGE-ALGO-FLOW: may run public.refresh_edge_algo (SECURITY DEFINER) and nothing else; granted to terminal_publisher_login.';

-- TABLES-BEGIN (apps/terminal-publisher/tests/test_edge_algo_sql.py loads the text between these markers)
CREATE TABLE public.edge_algo_pick (
    ticker text NOT NULL,
    rule_version smallint NOT NULL,
    valid_from date NOT NULL,
    window_from date,
    window_to date,
    sessions integer NOT NULL,
    pool integer NOT NULL,
    followers smallint NOT NULL,
    absorbers smallint NOT NULL,
    candidates smallint NOT NULL,
    status text NOT NULL,
    fit_a double precision,
    fit_b double precision,
    fit_sd double precision,
    fit_n integer,
    calculated_at timestamp with time zone NOT NULL DEFAULT clock_timestamp(),
    CONSTRAINT edge_algo_pick_pkey PRIMARY KEY (ticker, rule_version, valid_from),
    CONSTRAINT edge_algo_pick_status_check CHECK (status = ANY (ARRAY['ok', 'short_history', 'few_members'])
                                                  AND (status = 'ok') = (followers >= 3 AND sessions >= 120)),
    CONSTRAINT edge_algo_pick_window_check CHECK (sessions >= 0 AND pool >= 0 AND followers >= 0 AND absorbers >= 0 AND candidates >= 0
                                                  AND (sessions = 0) = (window_from IS NULL) AND (window_from IS NULL) = (window_to IS NULL)
                                                  AND (window_to IS NULL OR (window_from <= window_to AND window_to < valid_from))),
    CONSTRAINT edge_algo_pick_text_check CHECK (ticker ~ '^[A-Z0-9-]{1,12}$' AND rule_version >= 1)
);
COMMENT ON TABLE public.edge_algo_pick IS
 'FUTURE_PLAN EDGE-ALGO-FLOW: one row per stock and pick (the first session of each calendar month of the stock''s own '
 'sessions), read from the 250 sessions strictly before it; it holds for the sessions to the next pick. status ok, '
 'short_history (fewer than 120 sessions) or few_members (fewer than 3 followers); the followers'' fit a, b, residual SD '
 '(A3). Written by refresh_edge_algo(date, text, jsonb, text[]) through terminal-publisher.';

CREATE TABLE public.edge_algo_member (
    ticker text NOT NULL,
    rule_version smallint NOT NULL,
    valid_from date NOT NULL,
    role text NOT NULL,
    broker text NOT NULL,
    investor_type text NOT NULL,
    rank smallint NOT NULL,
    corr double precision NOT NULL,
    gross_share double precision NOT NULL,
    CONSTRAINT edge_algo_member_pkey PRIMARY KEY (ticker, rule_version, valid_from, role, broker, investor_type),
    CONSTRAINT edge_algo_member_pick_fkey FOREIGN KEY (ticker, rule_version, valid_from)
        REFERENCES public.edge_algo_pick (ticker, rule_version, valid_from) ON DELETE CASCADE,
    CONSTRAINT edge_algo_member_role_check CHECK (role = ANY (ARRAY['F', 'A', 'S'])
                                                  AND investor_type = ANY (ARRAY['Foreign', 'Domestic']) AND btrim(broker) <> ''),
    CONSTRAINT edge_algo_member_value_check CHECK (rank >= 1 AND corr BETWEEN -1 AND 1 AND gross_share BETWEEN 0 AND 1
                                                   AND (role <> 'F' OR corr >= 0.05) AND (role <> 'A' OR corr <= -0.05)
                                                   AND (role <> 'S' OR corr >= 0.15))
);
COMMENT ON TABLE public.edge_algo_member IS
 'FUTURE_PLAN EDGE-ALGO-FLOW: the members of each pick of edge_algo_pick: F followers (A1, Corr. with the return high), '
 'A absorbers (A2, Corr. low), S style-switch candidates (A5, Corr. over the 120 sessions before the pick >= 0.15); a '
 'member is one broker on one investor side (Regular board). Written with its pick by refresh_edge_algo.';

CREATE TABLE public.edge_algo_day (
    ticker text NOT NULL,
    rule_version smallint NOT NULL,
    trade_date date NOT NULL,
    ret double precision,
    ret_note text,
    ret_from date,
    ret_basis text,
    traded_value double precision NOT NULL,
    pick_from date,
    followers_value double precision,
    absorbers_value double precision,
    expected_value double precision,
    resid double precision,
    gap_z double precision,
    gap_mark boolean NOT NULL,
    price_z20 double precision,
    switch_share double precision,
    switch_mark boolean NOT NULL,
    switch_members jsonb,
    price_z10 double precision,
    break_pick date,
    break_r20 double precision,
    break_r60 double precision,
    break_z double precision,
    break_mark boolean NOT NULL,
    under_share double precision,
    under_cost double precision,
    under_mark boolean NOT NULL,
    under_members jsonb,
    valley_mark boolean NOT NULL,
    valley_low1 date,
    valley_low2 date,
    valley_move double precision,
    valley_net double precision,
    CONSTRAINT edge_algo_day_pkey PRIMARY KEY (ticker, rule_version, trade_date),
    CONSTRAINT edge_algo_day_note_check CHECK ((ret_note IS NULL OR ret_note = ANY (ARRAY['basis', 'limit', 'none']))
                                               AND (ret IS NULL) = (ret_note IS DISTINCT FROM NULL AND ret_note <> 'limit')
                                               AND traded_value > 0 AND (pick_from IS NULL OR pick_from <= trade_date)
                                               AND (ret_from IS NULL OR ret_from < trade_date)),
    CONSTRAINT edge_algo_day_marks_check CHECK ((NOT gap_mark OR gap_z >= 1.5) AND (NOT switch_mark OR (price_z20 <= -1 AND switch_share >= 0.02))
                                                AND (switch_mark = (switch_members IS NOT NULL))),
    -- A4: z on every session it is computed; on a mark (a fall with a negative break) the two Corr. and the pick its members
    -- came from, earlier than the session
    CONSTRAINT edge_algo_day_break_check CHECK (break_mark = (break_pick IS NOT NULL) AND break_mark = (break_r20 IS NOT NULL)
                                                AND break_mark = (break_r60 IS NOT NULL)
                                                AND (NOT break_mark OR (break_z <= -2 AND break_r20 < 0 AND price_z10 <= -1
                                                                        AND break_pick < trade_date))),
    -- A6 and A7 keep their details on a marked session only
    CONSTRAINT edge_algo_day_under_check CHECK (under_mark = (under_members IS NOT NULL) AND under_mark = (under_share IS NOT NULL)
                                                AND under_mark = (under_cost IS NOT NULL)
                                                AND (NOT under_mark OR (price_z10 <= -1 AND under_share >= 0.22 AND under_cost > 0))),
    CONSTRAINT edge_algo_day_valley_check CHECK (valley_mark = (valley_low1 IS NOT NULL) AND valley_mark = (valley_low2 IS NOT NULL)
                                                 AND valley_mark = (valley_move IS NOT NULL) AND valley_mark = (valley_net IS NOT NULL)
                                                 AND (NOT valley_mark OR (valley_low1 < valley_low2 AND valley_low2 < trade_date
                                                                          AND valley_move < 0 AND valley_net > 0)))
);
-- the sessions whose return carries a corporate-action adjustment (refresh_edge_algo compares them with the basis of the day)
CREATE INDEX edge_algo_day_basis_idx ON public.edge_algo_day (ticker, trade_date) WHERE ret_basis IS NOT NULL;
COMMENT ON TABLE public.edge_algo_day IS
 'FUTURE_PLAN EDGE-ALGO-FLOW: one row per stock and session (Regular broker rows and a final Daily close): the adjusted '
 'return, the traded value, the net value of the followers and the absorbers of the pick in force, the value the price '
 'explains (A3), the 10-session gap and its mark, the 20-session price move in SD units, the style-switch share and its '
 'mark (A5), the 10-session price move in SD units, the correlation break (A4), the members below their own cost (A6) and '
 'the valley divergence (A7), the last two with their details on a marked session only. Every value of a session reads '
 'data up to that session. Written by refresh_edge_algo.';
-- TABLES-END

-- FUNCTIONS-BEGIN (apps/terminal-publisher/tests/test_edge_algo_sql.py loads the text between these markers)
CREATE FUNCTION public.edge_algo_tag(p_mult double precision, p_add double precision, p_uncertain boolean)
RETURNS text
LANGUAGE sql IMMUTABLE PARALLEL SAFE
AS $function$
    -- the adjustment a session's return carries, as stored in edge_algo_day.ret_basis (NULL: none); the daily refresh
    -- compares it with the basis of the day, so a dividend recorded late or a history pulled again rewrites the stock
    SELECT CASE WHEN p_uncertain THEN 'uncertain'
                WHEN p_mult IS NULL AND p_add IS NULL THEN NULL
                ELSE 'm' || round(coalesce(p_mult, 1)::numeric, 9) || ' a' || round(coalesce(p_add, 0)::numeric, 6) END
$function$;
COMMENT ON FUNCTION public.edge_algo_tag(double precision, double precision, boolean) IS
    'FUTURE_PLAN EDGE-ALGO-FLOW: the text of a return''s corporate-action adjustment (edge_algo_day.ret_basis): uncertain, or m<factor> a<amount>; NULL without one.';

CREATE FUNCTION public.edge_algo_return_basis()
RETURNS TABLE (ticker text, ex_date date, mult double precision, add_amount double precision, uncertain boolean)
LANGUAGE sql STABLE
SET search_path = pg_catalog, public
AS $function$
    -- the share-count actions with the database's own decision whether the stored history carries them; a not carried
    -- one moves the stored close by its factor on its ex date, an undecided one makes that return unknown
    WITH b AS MATERIALIZED (
        SELECT x.ticker, x.ex_date, x.factor::double precision AS factor, x.decision, x.factor_before::double precision AS factor_before,
               x.uncertain_before
        FROM public.corporate_action_price_basis() AS x
    ), share AS (
        SELECT b.ticker, b.ex_date, CASE WHEN b.decision = 'not_carried' THEN b.factor ELSE 1 END AS mult,
               0::double precision AS add_amount, b.decision NOT IN ('carried', 'not_carried') AS uncertain, 1 AS kind
        FROM b
    ), div AS (
        SELECT e.ticker, e.ex_date::date AS ex_date, sum(e.amount_per_share)::double precision AS amount,
               count(*) > 1 OR bool_or(e.amount_per_share IS NULL OR e.amount_per_share <= 0 OR e.currency IS DISTINCT FROM 'IDR') AS bad
        FROM public.idx_event_annotation AS e
        WHERE e.event_family = 'CORPORATE_ACTION' AND e.event_type = 'DIVIDEND' AND e.ex_date IS NOT NULL
        GROUP BY e.ticker, e.ex_date::date
    ), divs AS (
        -- the amount on the stored scale: divided by the factors of the carried actions after the ex date (the stored
        -- closes before them are divided by them); uncertain when one of them is
        SELECT d.ticker, d.ex_date, 1::double precision AS mult,
               CASE WHEN d.bad THEN 0 ELSE d.amount / coalesce(nx.factor_before, 1) END AS add_amount,
               d.bad OR coalesce(nx.uncertain_before, false) AS uncertain, 2 AS kind
        FROM div AS d
        LEFT JOIN LATERAL (SELECT b.factor_before, b.uncertain_before FROM b
                           WHERE b.ticker = d.ticker AND b.ex_date > d.ex_date ORDER BY b.ex_date LIMIT 1) AS nx ON true
    )
    SELECT a.ticker, a.ex_date, max(a.mult), sum(a.add_amount), bool_or(a.uncertain) OR count(DISTINCT a.kind) > 1
    FROM (SELECT * FROM share UNION ALL SELECT * FROM divs) AS a
    GROUP BY a.ticker, a.ex_date
$function$;
COMMENT ON FUNCTION public.edge_algo_return_basis() IS
    'FUTURE_PLAN EDGE-ALGO-FLOW: per stock and ex date the adjustment of the daily return on the stored closes: mult the factor of a share-count action the stored history does not carry (corporate_action_price_basis decision not_carried), add_amount a cash dividend per share on the stored scale; uncertain when the basis is undecided, two dividends share an ex date, a dividend is not in IDR, or a dividend and a share-count action share it. Read-only, about 5 s (corporate_action_price_basis).';

CREATE FUNCTION public.edge_algo_ticker(p_ticker text, p_from date, p_through date)
RETURNS TABLE (changed_from date, sessions integer, picks integer, last_status text)
LANGUAGE plpgsql
SET search_path = pg_catalog, public
AS $function$
#variable_conflict use_column
DECLARE
    c_rule constant smallint := 1;
    c_window constant integer := 250;            -- sessions a pick reads (at most)
    c_min_sessions constant integer := 120;      -- gate: sessions of broker history before a pick
    c_pool constant integer := 40;               -- the most active members
    c_active constant double precision := 0.5;   -- active (gross > 0) on at least half the window's sessions
    c_k constant integer := 15;                  -- followers, absorbers per pick (at most)
    c_keep constant integer := 22;               -- a member of the previous pick stays within this rank
    c_enter constant double precision := 0.10;   -- |Corr.| for a new member
    c_stay constant double precision := 0.05;    -- |Corr.| to stay
    c_min_members constant integer := 3;         -- gate: followers a line needs
    c_sw_window constant integer := 120;         -- A5: sessions of the long Corr.
    c_sw_active constant double precision := 0.6;
    c_sw_long constant double precision := 0.15;
    c_limit constant double precision := 0.065;  -- a limit-like session: a move at least this large closing at its extreme
    c_back constant integer := 79;               -- sessions before the first written one the rolling windows read (A4's 80)
    c_brk_short constant integer := 20;          -- A4: the last sessions of the break test ...
    c_brk_long constant integer := 60;           -- ... against the sessions before them
    c_brk_z constant double precision := -2;     -- A4: Fisher z of a break
    c_ad_window constant integer := 60;          -- A6: sessions of a member's position and average buy price
    c_ad_recent constant integer := 10;          -- A6: sessions of "still buying"
    c_ad_share constant double precision := 0.22;  -- A6: their net over the traded value of a mark
    c_ad_basis constant double precision := ln(1.04);  -- A6: broker prices on the closes' scale (BASIS_TOLERANCE)
    c_vl_side constant integer := 3;             -- A7: sessions either side of a swing low
    c_vl_min constant integer := 10;             -- A7: sessions between two lows, at least ...
    c_vl_max constant integer := 60;             -- ... and at most
    c_vl_drop constant double precision := 0.03; -- A7: the second low lower by this much (log price)
    v_from date := p_from;
    v_full boolean;
    v_first integer;                             -- the first session (index) written
    v_mlo integer;                               -- the first session whose broker rows are read
    v_need_pick boolean;
    v_p record;
    v_a integer;
    v_b integer;
    v_n integer;
    v_gtot double precision;
    v_prev date;
    v_nf integer;
    v_na integer;
    v_ns integer;
    v_pool integer;
    v_fa double precision;
    v_fb double precision;
    v_fsd double precision;
    v_fn integer;
    v_picks integer := 0;
    v_sessions integer;
    v_status text;
BEGIN
    IF p_ticker IS NULL OR p_through IS NULL THEN
        RAISE EXCEPTION 'edge_algo_ticker: a ticker and a through date are required';
    END IF;
    -- incremental only when sessions before `from` are stored; else the stock is rebuilt from its first session
    IF v_from IS NOT NULL AND NOT EXISTS (SELECT 1 FROM public.edge_algo_day AS d WHERE d.ticker = p_ticker
                                          AND d.rule_version = c_rule AND d.trade_date < v_from) THEN
        v_from := NULL;
    END IF;
    v_full := v_from IS NULL;
    IF v_full THEN
        DELETE FROM public.edge_algo_day AS d WHERE d.ticker = p_ticker AND d.rule_version = c_rule;
        DELETE FROM public.edge_algo_pick AS p WHERE p.ticker = p_ticker AND p.rule_version = c_rule;
    ELSE
        DELETE FROM public.edge_algo_day AS d WHERE d.ticker = p_ticker AND d.rule_version = c_rule AND d.trade_date >= v_from;
        DELETE FROM public.edge_algo_pick AS p WHERE p.ticker = p_ticker AND p.rule_version = c_rule AND p.valid_from >= v_from;
    END IF;

    -- sessions: the stored ones before `from` (the 250 a pick may read back), then the new ones from the broker rows; the
    -- index i runs over this list, a window is a range of i
    CREATE TEMP TABLE IF NOT EXISTS ea_s (i integer, d date, pd date, pc double precision, c double precision,
        h double precision, l double precision, r double precision, ok boolean, note text, tv double precision,
        ms boolean, tag text, lots double precision, sh boolean, dv double precision, la double precision,
        lp double precision, nb bigint, cd double precision) ON COMMIT DROP;
    TRUNCATE ea_s;
    INSERT INTO ea_s (i, d, ms)
    SELECT row_number() OVER (ORDER BY x.d), x.d,
           lag(x.d) OVER (ORDER BY x.d) IS NULL OR date_trunc('month', x.d) <> date_trunc('month', lag(x.d) OVER (ORDER BY x.d))
    FROM (SELECT o.trade_date AS d FROM (SELECT d.trade_date FROM public.edge_algo_day AS d
                                         WHERE NOT v_full AND d.ticker = p_ticker AND d.rule_version = c_rule AND d.trade_date < v_from
                                         ORDER BY d.trade_date DESC LIMIT c_window) AS o
          UNION ALL
          SELECT f.trade_date FROM public."Feature_05_Foreign_Domestic_Broker_Detail" AS f
          WHERE f.ticker = p_ticker AND f.market_board = 'Regular' AND f.trade_date <= p_through
            AND (v_full OR f.trade_date >= v_from)
            -- a full build reads no broker row before the stock's first final close (the prices start in 2018)
            AND f.trade_date >= coalesce((SELECT min(q.date) FROM public."Price_Stock_Indonesia_IDX" AS q
                                          WHERE q.ticker = p_ticker AND q.timeframe = 'Daily' AND q.is_final), p_through)
            AND EXISTS (SELECT 1 FROM public."Price_Stock_Indonesia_IDX" AS p WHERE p.ticker = p_ticker AND p.date = f.trade_date
                        AND p.timeframe = 'Daily' AND p.is_final)
          GROUP BY f.trade_date HAVING sum(f.buy_value) > 0) AS x;
    SELECT min(s.i) INTO v_first FROM ea_s AS s WHERE v_full OR s.d >= v_from;
    IF v_first IS NULL THEN
        changed_from := NULL; sessions := 0; picks := 0;
        SELECT p.status INTO last_status FROM public.edge_algo_pick AS p WHERE p.ticker = p_ticker AND p.rule_version = c_rule
        ORDER BY p.valid_from DESC LIMIT 1;
        RETURN NEXT;
        RETURN;
    END IF;
    SELECT count(*) INTO v_sessions FROM ea_s AS s WHERE s.i >= v_first;

    -- closes and the adjusted return (the price before the first session listed is read too)
    UPDATE ea_s AS s SET pd = x.pd, pc = x.pc, c = x.c, h = x.h, l = x.l
    FROM (SELECT p.date, p.close::double precision AS c, p.high::double precision AS h, p.low::double precision AS l,
                 lag(p.close::double precision) OVER w AS pc, lag(p.date) OVER w AS pd
          FROM public."Price_Stock_Indonesia_IDX" AS p
          WHERE p.ticker = p_ticker AND p.timeframe = 'Daily' AND p.is_final AND p.date <= p_through
            AND p.date >= coalesce((SELECT max(q.date) FROM public."Price_Stock_Indonesia_IDX" AS q
                                    WHERE q.ticker = p_ticker AND q.timeframe = 'Daily' AND q.is_final
                                      AND q.date < (SELECT min(s2.d) FROM ea_s AS s2)), (SELECT min(s2.d) FROM ea_s AS s2))
          WINDOW w AS (ORDER BY p.date)) AS x
    WHERE x.date = s.d;
    UPDATE ea_s AS s SET
        r = CASE WHEN s.pc IS NULL OR s.pc <= 0 OR b.unc THEN NULL
                 ELSE (s.c * coalesce(b.mult, 1) + coalesce(b.add_amount, 0)) / s.pc - 1 END,
        note = CASE WHEN s.pc IS NULL OR s.pc <= 0 THEN 'none' WHEN b.unc THEN 'basis' END,
        tag = CASE WHEN s.pd IS NOT NULL THEN public.edge_algo_tag(b.mult, b.add_amount, b.unc) END,
        -- A6: a share-count action (a basis row without a dividend) or an uncertain basis on the span; else the cash
        -- dividend per share on the stored scale. A7: the log of the adjustment the return adds to the stored close
        sh = coalesce(b.sh, false) OR b.unc,
        dv = CASE WHEN NOT (coalesce(b.sh, false) OR b.unc) THEN b.add_amount END,
        la = CASE WHEN b.mult IS NOT NULL AND NOT b.unc AND s.c > 0 AND s.c * b.mult + b.add_amount > 0
                  THEN ln((s.c * b.mult + b.add_amount) / s.c) END
    FROM (SELECT s2.i, exp(sum(ln(x.mult))) AS mult, sum(x.add_amount) AS add_amount,
                 bool_or(x.uncertain) OR count(*) > 1 AS unc, bool_or(x.add_amount = 0) AS sh
          FROM ea_s AS s2 JOIN pg_temp.ea_basis AS x ON x.ticker = p_ticker AND x.ex_date > s2.pd AND x.ex_date <= s2.d
          GROUP BY s2.i
          UNION ALL
          SELECT s3.i, NULL, NULL, false, false FROM ea_s AS s3
          WHERE NOT EXISTS (SELECT 1 FROM pg_temp.ea_basis AS x WHERE x.ticker = p_ticker AND x.ex_date > s3.pd AND x.ex_date <= s3.d)) AS b
    WHERE b.i = s.i;
    UPDATE ea_s AS s SET r = CASE WHEN s.r <= -1 THEN NULL ELSE s.r END,
                         note = CASE WHEN s.r <= -1 THEN 'basis'
                                     WHEN s.note IS NULL AND ((s.r >= c_limit AND s.c >= s.h) OR (s.r <= -c_limit AND s.c <= s.l)) THEN 'limit'
                                     ELSE s.note END;
    UPDATE ea_s AS s SET ok = s.r IS NOT NULL AND s.note IS NULL;
    -- A7: the adjusted log price (the stored close's log plus the adjustments so far: two sessions without an action
    -- between them compare their closes exactly) and the sessions without a return so far (a comparison across one is not
    -- made); A6: the cash dividends so far (the difference of two sessions' is the dividend between them)
    UPDATE ea_s AS s SET lp = ln(s.c) + x.cla, nb = x.nb, cd = x.cd
    FROM (SELECT s2.i, sum(coalesce(s2.la, 0)) OVER w AS cla, count(*) FILTER (WHERE s2.r IS NULL) OVER w AS nb,
                 sum(coalesce(s2.dv, 0)) OVER w AS cd
          FROM ea_s AS s2 WINDOW w AS (ORDER BY s2.i)) AS x
    WHERE x.i = s.i AND s.c > 0;

    -- the broker rows read: back to the window of the first pick to compute, else the 79 sessions the rolling windows need
    -- (A4's 80 sessions; A6's 60; A7's 63; the 20-session A5 test and the 10-session gap)
    SELECT EXISTS (SELECT 1 FROM ea_s AS s WHERE s.ms AND s.i >= v_first) INTO v_need_pick;
    SELECT greatest(1, CASE WHEN v_need_pick THEN least((SELECT min(s.i) FROM ea_s AS s WHERE s.ms AND s.i >= v_first) - c_window, v_first - c_back)
                            ELSE v_first - c_back END) INTO v_mlo;
    CREATE TEMP TABLE IF NOT EXISTS ea_m (i integer, b text, v text, net double precision, gross double precision,
        buy double precision, bl double precision, nl double precision) ON COMMIT DROP;
    CREATE INDEX IF NOT EXISTS ea_m_i ON ea_m (i);
    TRUNCATE ea_m;
    INSERT INTO ea_m (i, b, v, net, gross, buy, bl, nl)
    SELECT s.i, f.broker, f.investor_type, (f.buy_value - f.sell_value)::double precision, (f.buy_value + f.sell_value)::double precision,
           f.buy_value::double precision, f.buy_lots::double precision, (f.buy_lots - f.sell_lots)::double precision
    FROM public."Feature_05_Foreign_Domestic_Broker_Detail" AS f JOIN ea_s AS s ON s.d = f.trade_date
    WHERE f.ticker = p_ticker AND f.market_board = 'Regular' AND s.i >= v_mlo
      AND f.trade_date >= (SELECT s2.d FROM ea_s AS s2 WHERE s2.i = v_mlo) AND f.trade_date <= p_through;
    IF v_need_pick THEN
        ANALYZE ea_m;
    END IF;
    UPDATE ea_s AS s SET tv = x.tv, lots = x.lots
    FROM (SELECT m.i, sum(m.buy ORDER BY m.b, m.v) AS tv, sum(m.bl ORDER BY m.b, m.v) AS lots FROM ea_m AS m GROUP BY m.i) AS x
    WHERE x.i = s.i;

    CREATE TEMP TABLE IF NOT EXISTS ea_c (b text, v text, g double precision, corr double precision) ON COMMIT DROP;
    -- the picks, in order (a pick keeps members of the one before it)
    FOR v_p IN SELECT s.i, s.d FROM ea_s AS s WHERE s.ms AND s.i >= v_first ORDER BY s.i LOOP
        v_a := greatest(1, v_p.i - c_window);
        v_b := v_p.i - 1;
        v_n := greatest(0, v_b - v_a + 1);
        v_picks := v_picks + 1;
        IF v_n < c_min_sessions THEN
            INSERT INTO public.edge_algo_pick (ticker, rule_version, valid_from, window_from, window_to, sessions, pool,
                                               followers, absorbers, candidates, status)
            VALUES (p_ticker, c_rule, v_p.d, (SELECT s.d FROM ea_s AS s WHERE s.i = v_a AND v_n > 0),
                    (SELECT s.d FROM ea_s AS s WHERE s.i = v_b AND v_n > 0), v_n, 0, 0, 0, 0, 'short_history');
            CONTINUE;
        END IF;
        SELECT max(p.valid_from) INTO v_prev FROM public.edge_algo_pick AS p
        WHERE p.ticker = p_ticker AND p.rule_version = c_rule AND p.valid_from < v_p.d;
        SELECT sum(m.gross ORDER BY m.i, m.b, m.v) INTO v_gtot FROM ea_m AS m WHERE m.i BETWEEN v_a AND v_b;
        INSERT INTO public.edge_algo_pick (ticker, rule_version, valid_from, window_from, window_to, sessions, pool,
                                           followers, absorbers, candidates, status)
        VALUES (p_ticker, c_rule, v_p.d, (SELECT s.d FROM ea_s AS s WHERE s.i = v_a), (SELECT s.d FROM ea_s AS s WHERE s.i = v_b),
                v_n, 0, 0, 0, 0, 'few_members');
        -- the pool and each member's Corr. over the window's sessions without a note (0 where it did not trade)
        TRUNCATE ea_c;
        INSERT INTO ea_c (b, v, g, corr)
        WITH m AS (SELECT e.b, e.v, sum(e.gross ORDER BY e.i) AS g, count(*) FILTER (WHERE e.gross > 0) AS act
                   FROM ea_m AS e WHERE e.i BETWEEN v_a AND v_b GROUP BY e.b, e.v),
             pool AS (SELECT m.b, m.v, m.g FROM m WHERE m.act >= c_active * v_n ORDER BY m.g DESC, m.b, m.v LIMIT c_pool),
             grid AS (SELECT pl.b, pl.v, s.i, s.r, coalesce(e.net, 0) / s.tv AS y
                      FROM pool AS pl CROSS JOIN ea_s AS s
                      LEFT JOIN ea_m AS e ON e.i = s.i AND e.b = pl.b AND e.v = pl.v AND e.i BETWEEN v_a AND v_b
                      WHERE s.i BETWEEN v_a AND v_b AND s.ok)
        SELECT pl.b, pl.v, pl.g, c.corr
        FROM pool AS pl LEFT JOIN (SELECT g.b, g.v, corr(g.y, g.r ORDER BY g.i) AS corr FROM grid AS g GROUP BY g.b, g.v) AS c
             ON c.b = pl.b AND c.v = pl.v;
        SELECT count(*) INTO v_pool FROM ea_c;
        -- followers (sign +1) and absorbers (sign -1): the previous pick's members stay within rank 22 at |Corr.| 0.05,
        -- new ones fill to 15 at |Corr.| 0.10
        INSERT INTO public.edge_algo_member (ticker, rule_version, valid_from, role, broker, investor_type, rank, corr, gross_share)
        SELECT p_ticker, c_rule, v_p.d, x.role, x.b, x.v,
               row_number() OVER (PARTITION BY x.role ORDER BY x.sg * x.corr DESC, x.b, x.v), x.corr, x.g / v_gtot
        FROM (WITH sides(role, sg) AS (VALUES ('F', 1::double precision), ('A', -1::double precision)),
                   r AS (SELECT sd.role, sd.sg, c.b, c.v, c.g, c.corr,
                                row_number() OVER (PARTITION BY sd.role ORDER BY sd.sg * c.corr DESC, c.b, c.v) AS rk
                         FROM ea_c AS c CROSS JOIN sides AS sd WHERE c.corr IS NOT NULL),
                   inc AS (SELECT r.* FROM r JOIN public.edge_algo_member AS pm
                               ON pm.ticker = p_ticker AND pm.rule_version = c_rule AND pm.valid_from = v_prev AND pm.role = r.role
                              AND pm.broker = r.b AND pm.investor_type = r.v
                           WHERE r.rk <= c_keep AND r.sg * r.corr >= c_stay),
                   fresh AS (SELECT r.*, row_number() OVER (PARTITION BY r.role ORDER BY r.rk) AS n
                             FROM r WHERE r.sg * r.corr >= c_enter
                               AND NOT EXISTS (SELECT 1 FROM inc WHERE inc.role = r.role AND inc.b = r.b AND inc.v = r.v))
              SELECT inc.role, inc.sg, inc.b, inc.v, inc.g, inc.corr FROM inc
              UNION ALL
              SELECT f.role, f.sg, f.b, f.v, f.g, f.corr FROM fresh AS f
              WHERE f.n <= c_k - (SELECT count(*) FROM inc WHERE inc.role = f.role)) AS x;
        SELECT count(*) FILTER (WHERE m.role = 'F'), count(*) FILTER (WHERE m.role = 'A') INTO v_nf, v_na
        FROM public.edge_algo_member AS m WHERE m.ticker = p_ticker AND m.rule_version = c_rule AND m.valid_from = v_p.d;
        -- A5 candidates: the 120 sessions before the pick
        WITH m AS (SELECT e.b, e.v, sum(e.gross ORDER BY e.i) AS g, count(*) FILTER (WHERE e.gross > 0) AS act
                   FROM ea_m AS e WHERE e.i BETWEEN v_p.i - c_sw_window AND v_b GROUP BY e.b, e.v),
             tot AS (SELECT sum(m.g ORDER BY m.b, m.v) AS g FROM m),
             pool AS (SELECT m.b, m.v, m.g FROM m WHERE m.act >= c_sw_active * c_sw_window ORDER BY m.g DESC, m.b, m.v LIMIT c_pool),
             grid AS (SELECT pl.b, pl.v, s.i, s.r, coalesce(e.net, 0) / s.tv AS y
                      FROM pool AS pl CROSS JOIN ea_s AS s
                      LEFT JOIN ea_m AS e ON e.i = s.i AND e.b = pl.b AND e.v = pl.v AND e.i BETWEEN v_p.i - c_sw_window AND v_b
                      WHERE s.i BETWEEN v_p.i - c_sw_window AND v_b AND s.ok),
             c AS (SELECT g.b, g.v, corr(g.y, g.r ORDER BY g.i) AS corr FROM grid AS g GROUP BY g.b, g.v)
        INSERT INTO public.edge_algo_member (ticker, rule_version, valid_from, role, broker, investor_type, rank, corr, gross_share)
        SELECT p_ticker, c_rule, v_p.d, 'S', c.b, c.v, row_number() OVER (ORDER BY c.corr DESC, c.b, c.v), c.corr,
               pl.g / (SELECT tot.g FROM tot)
        FROM c JOIN pool AS pl ON pl.b = c.b AND pl.v = c.v WHERE c.corr >= c_sw_long;
        GET DIAGNOSTICS v_ns = ROW_COUNT;
        v_fa := NULL; v_fb := NULL; v_fsd := NULL; v_fn := NULL;
        IF v_nf >= c_min_members THEN
            -- A3: the followers' summed flow against the return over the window's sessions without a note
            WITH f AS (SELECT s.i, s.r, coalesce(sum(e.net ORDER BY e.b, e.v), 0) / s.tv AS f
                       FROM ea_s AS s
                       LEFT JOIN (ea_m AS e JOIN public.edge_algo_member AS mb
                                  ON mb.ticker = p_ticker AND mb.rule_version = c_rule AND mb.valid_from = v_p.d AND mb.role = 'F'
                                 AND mb.broker = e.b AND mb.investor_type = e.v AND e.i BETWEEN v_a AND v_b) ON e.i = s.i
                       WHERE s.i BETWEEN v_a AND v_b AND s.ok GROUP BY s.i, s.r, s.tv)
            SELECT regr_slope(f.f, f.r ORDER BY f.i), regr_intercept(f.f, f.r ORDER BY f.i), count(*)::integer
            INTO v_fb, v_fa, v_fn FROM f;
            WITH f AS (SELECT s.i, s.r, coalesce(sum(e.net ORDER BY e.b, e.v), 0) / s.tv AS f
                       FROM ea_s AS s
                       LEFT JOIN (ea_m AS e JOIN public.edge_algo_member AS mb
                                  ON mb.ticker = p_ticker AND mb.rule_version = c_rule AND mb.valid_from = v_p.d AND mb.role = 'F'
                                 AND mb.broker = e.b AND mb.investor_type = e.v AND e.i BETWEEN v_a AND v_b) ON e.i = s.i
                       WHERE s.i BETWEEN v_a AND v_b AND s.ok GROUP BY s.i, s.r, s.tv)
            SELECT sqrt(avg((f.f - v_fa - v_fb * f.r) ^ 2 ORDER BY f.i)) INTO v_fsd FROM f;
        END IF;
        UPDATE public.edge_algo_pick AS p
        SET pool = v_pool, followers = v_nf, absorbers = v_na, candidates = v_ns,
            status = CASE WHEN v_nf >= c_min_members AND v_fb IS NOT NULL AND v_fsd > 0 THEN 'ok' ELSE 'few_members' END,
            fit_a = CASE WHEN v_fsd > 0 THEN v_fa END, fit_b = CASE WHEN v_fsd > 0 THEN v_fb END,
            fit_sd = CASE WHEN v_fsd > 0 THEN v_fsd END, fit_n = CASE WHEN v_fsd > 0 THEN v_fn END
        WHERE p.ticker = p_ticker AND p.rule_version = c_rule AND p.valid_from = v_p.d;
    END LOOP;

    -- the sessions' rows: the pick in force, the members' net, the gap (A3) and the style switch (A5); the 79 sessions
    -- before the first written one are computed too (the rolling windows read them) and not written
    CREATE TEMP TABLE IF NOT EXISTS ea_d (i integer, d date, pd date, tag text, r double precision, ok boolean, note text, tv double precision,
        pick date, st text, fa double precision, fb double precision, fsd double precision, nab smallint,
        fol double precision, abs double precision, exp double precision, res double precision) ON COMMIT DROP;
    TRUNCATE ea_d;
    INSERT INTO ea_d (i, d, pd, tag, r, ok, note, tv, pick, st, fa, fb, fsd, nab, fol, abs)
    WITH pk AS (SELECT s.i, s.d, s.pd, s.tag, s.r, s.ok, s.note, s.tv, p.valid_from, p.status, p.fit_a, p.fit_b, p.fit_sd, p.absorbers
                FROM ea_s AS s
                LEFT JOIN LATERAL (SELECT q.valid_from, q.status, q.fit_a, q.fit_b, q.fit_sd, q.absorbers FROM public.edge_algo_pick AS q
                                   WHERE q.ticker = p_ticker AND q.rule_version = c_rule AND q.valid_from <= s.d
                                   ORDER BY q.valid_from DESC LIMIT 1) AS p ON true
                WHERE s.i >= v_first - c_back AND s.i >= v_mlo),
         mv AS (SELECT pk.i, sum(e.net ORDER BY e.b, e.v) FILTER (WHERE m.role = 'F') AS fol,
                       sum(e.net ORDER BY e.b, e.v) FILTER (WHERE m.role = 'A') AS abs
                FROM pk JOIN public.edge_algo_member AS m
                  ON m.ticker = p_ticker AND m.rule_version = c_rule AND m.valid_from = pk.valid_from AND m.role IN ('F', 'A')
                JOIN ea_m AS e ON e.i = pk.i AND e.b = m.broker AND e.v = m.investor_type
                GROUP BY pk.i)
    SELECT pk.i, pk.d, pk.pd, pk.tag, pk.r, pk.ok, pk.note, pk.tv, pk.valid_from, pk.status, pk.fit_a, pk.fit_b, pk.fit_sd, pk.absorbers, mv.fol, mv.abs
    FROM pk LEFT JOIN mv ON mv.i = pk.i;
    UPDATE ea_d AS d SET
        fol = CASE WHEN d.st = 'ok' THEN coalesce(d.fol, 0) END,
        abs = CASE WHEN d.st = 'ok' AND d.nab > 0 THEN coalesce(d.abs, 0) END,
        exp = CASE WHEN d.st = 'ok' AND d.r IS NOT NULL THEN (d.fa + d.fb * d.r) * d.tv END,
        res = CASE WHEN d.st = 'ok' AND d.ok THEN (coalesce(d.fol, 0) / d.tv - d.fa - d.fb * d.r) / d.fsd END;

    -- the price moves over the whole list (the 120-session SD reaches back before the first written session): pz over 20
    -- sessions (A5), pz10 over 10 (A4, A6)
    CREATE TEMP TABLE IF NOT EXISTS ea_px (i integer PRIMARY KEY, m10 double precision, nr10 bigint, n10 bigint,
        pz double precision, pz10 double precision) ON COMMIT DROP;
    TRUNCATE ea_px;
    INSERT INTO ea_px (i, m10, nr10, n10, pz, pz10)
    SELECT x.i, x.m10, x.nr10, x.n10,
           CASE WHEN x.n20 = 20 AND x.nr20 = 20 AND x.n120 = 120 AND x.nr120 >= 100 AND x.sg > 0 THEN x.m20 / (x.sg * sqrt(20)) END,
           CASE WHEN x.n10 = 10 AND x.nr10 = 10 AND x.n120 = 120 AND x.nr120 >= 100 AND x.sg > 0 THEN x.m10 / (x.sg * sqrt(10)) END
    FROM (SELECT s.i, sum(ln(1 + s.r)) OVER w10 AS m10, count(s.r) OVER w10 AS nr10, count(*) OVER w10 AS n10,
                 sum(ln(1 + s.r)) OVER w20 AS m20, count(s.r) OVER w20 AS nr20, count(*) OVER w20 AS n20,
                 stddev_pop(ln(1 + s.r)) OVER w120 AS sg, count(s.r) OVER w120 AS nr120, count(*) OVER w120 AS n120
          FROM ea_s AS s
          WINDOW w10 AS (ORDER BY s.i ROWS 9 PRECEDING), w20 AS (ORDER BY s.i ROWS 19 PRECEDING),
                 w120 AS (ORDER BY s.i ROWS 119 PRECEDING)) AS x;

    -- A4, A6, A7 of the written sessions
    CREATE TEMP TABLE IF NOT EXISTS ea_x (i integer PRIMARY KEY, bq date, br20 double precision, br60 double precision,
        bz double precision, bm boolean, us double precision, uc double precision, umem jsonb, v1 date, v2 date,
        vmove double precision, vnet double precision) ON COMMIT DROP;
    TRUNCATE ea_x;
    INSERT INTO ea_x (i) SELECT s.i FROM ea_s AS s WHERE s.i >= v_first;

    -- A4: the followers of the pick in force c_back (79) sessions before each written session t (chosen before both
    -- windows), their summed flow over the 80 sessions to t; one partition per pick, every session of it listed, so a frame
    -- of rows is a frame of sessions
    CREATE TEMP TABLE IF NOT EXISTS ea_b (q date, i integer, y double precision, net double precision, r double precision,
        ok boolean) ON COMMIT DROP;
    TRUNCATE ea_b;
    INSERT INTO ea_b (q, i, y, net, r, ok)
    WITH tq AS (SELECT d.i AS ti, p.pick AS q FROM ea_d AS d JOIN ea_d AS p ON p.i = d.i - c_back
                WHERE d.i >= v_first AND p.st = 'ok'),
         rg AS (SELECT tq.q, min(tq.ti) - c_back AS lo, max(tq.ti) AS hi FROM tq GROUP BY tq.q),
         fm AS (SELECT rg.q, rg.lo, rg.hi, m.broker AS b, m.investor_type AS v FROM rg JOIN public.edge_algo_member AS m
                  ON m.ticker = p_ticker AND m.rule_version = c_rule AND m.valid_from = rg.q AND m.role = 'F'),
         nt AS (SELECT fm.q, e.i, sum(e.net ORDER BY e.b, e.v) AS net FROM fm JOIN ea_m AS e
                  ON e.b = fm.b AND e.v = fm.v AND e.i BETWEEN fm.lo AND fm.hi GROUP BY fm.q, e.i)
    SELECT rg.q, s.i, coalesce(nt.net, 0) / s.tv, coalesce(nt.net, 0), s.r, s.ok
    FROM rg JOIN ea_s AS s ON s.i BETWEEN rg.lo AND rg.hi LEFT JOIN nt ON nt.q = rg.q AND nt.i = s.i;
    -- the Corr. over the last 20 sessions (c_brk_short) against the 60 before them (c_brk_long), at most 2 of each without
    -- a usable return (the study's rule); Fisher z; the mark on a fall with those members net buyers over 10 sessions
    UPDATE ea_x AS x SET bq = k.q, br20 = k.r20, br60 = k.r60, bz = k.z,
                         bm = k.z <= c_brk_z AND k.r20 < 0 AND k.c10 = 10 AND k.f10 > 0 AND coalesce(p.pz10 <= -1, false)
    FROM (SELECT w.i, w.q, w.r20, w.r60, w.f10, w.c10,
                 (atanh(greatest(-0.999, least(0.999, w.r20))) - atanh(greatest(-0.999, least(0.999, w.r60))))
                   / sqrt(1 / (w.n20 - 3)::double precision + 1 / (w.n60 - 3)::double precision) AS z
          FROM (SELECT b.q, b.i, corr(b.y, b.r) FILTER (WHERE b.ok) OVER w20 AS r20, count(*) FILTER (WHERE b.ok) OVER w20 AS n20,
                       count(*) OVER w20 AS c20,
                       corr(b.y, b.r) FILTER (WHERE b.ok) OVER w60 AS r60, count(*) FILTER (WHERE b.ok) OVER w60 AS n60,
                       count(*) OVER w60 AS c60, sum(b.net) OVER w10 AS f10, count(*) OVER w10 AS c10
                FROM ea_b AS b
                WINDOW w20 AS (PARTITION BY b.q ORDER BY b.i ROWS 19 PRECEDING),
                       w60 AS (PARTITION BY b.q ORDER BY b.i ROWS BETWEEN 79 PRECEDING AND 20 PRECEDING),
                       w10 AS (PARTITION BY b.q ORDER BY b.i ROWS 9 PRECEDING)) AS w
          JOIN ea_d AS dq ON dq.i = w.i - c_back AND dq.pick = w.q
          WHERE w.i >= v_first AND w.c20 = c_brk_short AND w.c60 = c_brk_long AND w.n20 >= c_brk_short - 2
            AND w.n60 >= c_brk_long - 2 AND w.r20 IS NOT NULL AND w.r60 IS NOT NULL) AS k
    LEFT JOIN ea_px AS p ON p.i = k.i
    WHERE x.i = k.i;

    -- A6: on a fall, of the 40 members with the largest gross over the 60 sessions to t, those with a net position bought
    -- over the 60 sessions, still net buyers over the last 10 and the close below their own average buy price (buy value
    -- over bought shares, less each cash dividend that went ex after a buy); only a window on one basis
    UPDATE ea_x AS x SET us = u.share, uc = u.cost, umem = u.members
    FROM (WITH g AS (SELECT s.i, count(*) OVER w60 AS n60,
                            count(*) FILTER (WHERE s.tv > 0 AND s.lots > 0 AND s.c > 0) OVER w60 AS nl60,
                            avg(ln(s.tv / (s.lots * 100) / s.c)) FILTER (WHERE s.tv > 0 AND s.lots > 0 AND s.c > 0) OVER w60 AS bas,
                            count(*) FILTER (WHERE s.sh OR s.note = 'basis') OVER w59 AS nsh, sum(s.tv) OVER w10 AS tv10
                     FROM ea_s AS s
                     WINDOW w60 AS (ORDER BY s.i ROWS 59 PRECEDING), w59 AS (ORDER BY s.i ROWS 58 PRECEDING),
                            w10 AS (ORDER BY s.i ROWS 9 PRECEDING)),
               el AS (SELECT g.i AS ti, g.tv10 FROM g JOIN ea_px AS p ON p.i = g.i
                      WHERE g.i >= v_first AND p.pz10 <= -1 AND g.n60 = c_ad_window AND g.nl60 = c_ad_window AND g.nsh = 0
                        AND abs(g.bas) <= c_ad_basis),
               ag AS (SELECT el.ti, e.b, e.v, sum(e.gross ORDER BY e.i) AS g60, sum(e.buy ORDER BY e.i) AS bv,
                             sum(e.bl ORDER BY e.i) AS bl, sum(e.bl * (st.cd - s.cd) ORDER BY e.i) AS bld, sum(e.nl ORDER BY e.i) AS nl,
                             sum(e.nl ORDER BY e.i) FILTER (WHERE e.i > el.ti - c_ad_recent) AS nl10,
                             sum(e.net ORDER BY e.i) FILTER (WHERE e.i > el.ti - c_ad_recent) AS nv10
                      FROM el JOIN ea_s AS st ON st.i = el.ti
                      JOIN ea_m AS e ON e.i BETWEEN el.ti - (c_ad_window - 1) AND el.ti JOIN ea_s AS s ON s.i = e.i
                      GROUP BY el.ti, e.b, e.v),
               pl AS (SELECT ag.*, row_number() OVER (PARTITION BY ag.ti ORDER BY ag.g60 DESC, ag.b, ag.v) AS rk FROM ag),
               bel AS (SELECT pl.ti, pl.b, pl.v, pl.bv, pl.bl, pl.bld, pl.nv10, pl.bv / (pl.bl * 100) - pl.bld / pl.bl AS cost
                       FROM pl JOIN ea_s AS st ON st.i = pl.ti
                       WHERE pl.rk <= c_pool AND pl.nl > 0 AND pl.bl > 0 AND pl.nl10 > 0
                         AND st.c < pl.bv / (pl.bl * 100) - pl.bld / pl.bl)
          SELECT bel.ti AS i, sum(bel.nv10 ORDER BY bel.b, bel.v) / el.tv10 AS share,
                 (sum(bel.bv ORDER BY bel.b, bel.v) - 100 * sum(bel.bld ORDER BY bel.b, bel.v)) / (100 * sum(bel.bl ORDER BY bel.b, bel.v)) AS cost,
                 jsonb_agg(jsonb_build_array(bel.b, bel.v, round(bel.cost::numeric, 2), round((bel.nv10 / el.tv10)::numeric, 5))
                           ORDER BY bel.nv10 DESC, bel.b, bel.v) AS members
          FROM bel JOIN el ON el.ti = bel.ti GROUP BY bel.ti, el.tv10) AS u
    WHERE x.i = u.i AND u.share >= c_ad_share;

    -- A7: the swing lows (the lowest adjusted log price of the 3 sessions either side, no session without a return among
    -- them), each with the swing low before it; on the session 3 after a swing low, a valley when the one before is 10 to
    -- 60 sessions earlier, 0.03 higher in log price, and the followers net buyers between them with a line on each session
    UPDATE ea_x AS x SET v1 = v.d1, v2 = v.d2, vmove = v.mv, vnet = v.net
    FROM (WITH lw AS (SELECT s.i, s.d, s.lp, s.nb, min(s.lp) OVER w7 AS mn, count(s.lp) OVER w7 AS n7, count(*) OVER w7 AS c7,
                             first_value(s.nb) OVER w7 AS nbf, last_value(s.nb) OVER w7 AS nbl
                      FROM ea_s AS s WINDOW w7 AS (ORDER BY s.i ROWS BETWEEN 3 PRECEDING AND 3 FOLLOWING)),
               sl AS (SELECT lw.i, lw.d, lw.lp, lw.nb, lag(lw.i) OVER o AS i1, lag(lw.d) OVER o AS d1, lag(lw.lp) OVER o AS lp1,
                             lag(lw.nb) OVER o AS nb1
                      FROM lw WHERE lw.c7 = 2 * c_vl_side + 1 AND lw.n7 = lw.c7 AND lw.nbf = lw.nbl AND lw.lp <= lw.mn
                      WINDOW o AS (ORDER BY lw.i))
          SELECT sl.i + c_vl_side AS i, sl.d1, sl.d AS d2, exp(sl.lp - sl.lp1) - 1 AS mv, f.net
          FROM sl CROSS JOIN LATERAL (SELECT sum(d.fol ORDER BY d.i) AS net, count(d.fol) AS nf FROM ea_d AS d
                                      WHERE d.i > sl.i1 AND d.i <= sl.i) AS f
          WHERE sl.i + c_vl_side >= v_first AND sl.i - sl.i1 BETWEEN c_vl_min AND c_vl_max AND sl.nb = sl.nb1
            AND sl.lp - sl.lp1 <= -c_vl_drop AND f.nf = sl.i - sl.i1 AND f.net > 0) AS v
    WHERE x.i = v.i;

    INSERT INTO public.edge_algo_day (ticker, rule_version, trade_date, ret, ret_note, ret_from, ret_basis, traded_value, pick_from,
                                      followers_value, absorbers_value, expected_value, resid, gap_z, gap_mark, price_z20,
                                      switch_share, switch_mark, switch_members, price_z10, break_pick, break_r20, break_r60,
                                      break_z, break_mark, under_share, under_cost, under_mark, under_members, valley_mark,
                                      valley_low1, valley_low2, valley_move, valley_net)
    WITH gp AS (
             SELECT d.*, sum(d.res) OVER w AS rs10, count(d.res) OVER w AS nres, count(*) OVER w AS n,
                    sum(d.fol) OVER w AS f10, count(d.fol) OVER w AS nf
             FROM ea_d AS d WINDOW w AS (ORDER BY d.i ROWS 9 PRECEDING)),
         cand AS (
             SELECT d.i AS ti, m.broker AS b, m.investor_type AS v, m.corr AS rl
             FROM ea_d AS d JOIN public.edge_algo_member AS m
               ON m.ticker = p_ticker AND m.rule_version = c_rule AND m.valid_from = d.pick AND m.role = 'S'
             WHERE d.i >= v_first),
         w AS (
             SELECT c.ti, c.b, c.v, c.rl, s.i, s.r, s.ok, s.tv, coalesce(e.net, 0) AS net, coalesce(e.gross, 0) AS gross
             FROM cand AS c JOIN ea_s AS s ON s.i BETWEEN c.ti - 19 AND c.ti
             LEFT JOIN ea_m AS e ON e.i = s.i AND e.b = c.b AND e.v = c.v),
         a AS (
             SELECT w.ti, w.b, w.v, w.rl, count(*) AS n, count(*) FILTER (WHERE w.ok) AS nok,
                    corr(w.net / w.tv, w.r ORDER BY w.i) FILTER (WHERE w.ok) AS rs,
                    sum(w.net ORDER BY w.i) AS sn, sum(w.tv ORDER BY w.i) AS st, sum(w.gross ORDER BY w.i) AS sgr
             FROM w GROUP BY w.ti, w.b, w.v, w.rl),
         sw AS (
             SELECT a.ti, sum(CASE WHEN a.n = 20 AND a.nok >= 15 AND a.rs <= -0.10 AND a.sn > 0
                                        AND abs(a.sn) / nullif(a.sgr, 0) >= 0.10 THEN a.sn / a.st ELSE 0 END ORDER BY a.b, a.v) AS share,
                    jsonb_agg(jsonb_build_array(a.b, a.v, round(a.rl::numeric, 4), round(a.rs::numeric, 4), round((a.sn / a.st)::numeric, 5))
                              ORDER BY a.sn / a.st DESC, a.b, a.v)
                      FILTER (WHERE a.n = 20 AND a.nok >= 15 AND a.rs <= -0.10 AND a.sn > 0 AND abs(a.sn) / nullif(a.sgr, 0) >= 0.10) AS members
             FROM a GROUP BY a.ti),
         z AS (
             SELECT gp.*, CASE WHEN gp.n = 10 AND gp.nres = 10 THEN gp.rs10 / sqrt(10) END AS gz,
                    px.pz, px.pz10, px.m10, px.nr10, px.n10, sw.share, sw.members
             FROM gp JOIN ea_px AS px ON px.i = gp.i LEFT JOIN sw ON sw.ti = gp.i
             WHERE gp.i >= v_first)
    SELECT p_ticker, c_rule, z.d, z.r, z.note, z.pd, z.tag, z.tv, z.pick, z.fol, z.abs, z.exp, z.res, z.gz,
           coalesce(z.gz >= 1.5 AND z.n10 = 10 AND z.nr10 = 10 AND z.m10 <= ln(0.95) AND z.nf = 10 AND z.f10 > 0, false),
           z.pz, z.share,
           coalesce(z.pz <= -1 AND z.share >= 0.02, false),
           CASE WHEN coalesce(z.pz <= -1 AND z.share >= 0.02, false) THEN z.members END,
           z.pz10, CASE WHEN x.bm THEN x.bq END, CASE WHEN x.bm THEN x.br20 END, CASE WHEN x.bm THEN x.br60 END, x.bz,
           coalesce(x.bm, false), x.us, x.uc, x.us IS NOT NULL, x.umem,
           x.v1 IS NOT NULL, x.v1, x.v2, x.vmove, x.vnet
    FROM z JOIN ea_x AS x ON x.i = z.i ORDER BY z.i;

    changed_from := (SELECT s.d FROM ea_s AS s WHERE s.i = v_first);
    sessions := v_sessions;
    picks := v_picks;
    SELECT p.status INTO v_status FROM public.edge_algo_pick AS p WHERE p.ticker = p_ticker AND p.rule_version = c_rule
    ORDER BY p.valid_from DESC LIMIT 1;
    last_status := v_status;
    RETURN NEXT;
END
$function$;
COMMENT ON FUNCTION public.edge_algo_ticker(text, date, date) IS
    'FUTURE_PLAN EDGE-ALGO-FLOW: rewrites one stock''s picks, members and session rows from session p_from (NULL: from its first session) to p_through; the picks before p_from are kept (their windows end before it). Needs the temporary table ea_basis (refresh_edge_algo makes it from edge_algo_return_basis()). Called by refresh_edge_algo only.';

CREATE FUNCTION public.refresh_edge_algo(p_through date, p_mode text DEFAULT 'daily', p_recompute jsonb DEFAULT NULL,
                                         p_tickers text[] DEFAULT NULL)
RETURNS TABLE (ticker text, changed_from date, sessions integer, picks integer, last_status text, milliseconds integer)
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = pg_catalog, public
AS $function$
#variable_conflict use_column
DECLARE
    c_rule constant smallint := 1;
    v_bad integer;
    v_t timestamp with time zone;
    v_row record;
    v_res record;
BEGIN
    IF p_through IS NULL THEN
        RAISE EXCEPTION 'refresh_edge_algo: a broker date is required (the publisher passes state.json broker_through)';
    END IF;
    IF p_mode IS NULL OR p_mode NOT IN ('daily', 'full') THEN
        RAISE EXCEPTION 'refresh_edge_algo: mode must be daily (the publisher''s run: new sessions and p_recompute) or full (every stock from its first session: the first build, a large job), not %', coalesce(p_mode, 'NULL');
    END IF;
    IF p_recompute IS NOT NULL THEN
        IF jsonb_typeof(p_recompute) <> 'object' THEN
            RAISE EXCEPTION 'refresh_edge_algo: p_recompute must be a JSON object {"BBCA": "2026-01-02"} (a stock and the first date whose data changed), or NULL';
        END IF;
        SELECT count(*) INTO v_bad FROM jsonb_each(p_recompute) AS e(k, v)
        WHERE e.k !~ '^[A-Z0-9-]{1,12}$' OR jsonb_typeof(e.v) <> 'string' OR (e.v #>> '{}') !~ '^[0-9]{4}-[0-9]{2}-[0-9]{2}$';
        IF v_bad > 0 THEN
            RAISE EXCEPTION 'refresh_edge_algo: % entries of p_recompute are not "TICKER": "YYYY-MM-DD"; right: {"BBCA": "2026-01-02"}, wrong: {"bbca": 20260102}', v_bad;
        END IF;
    END IF;
    -- one refresh at a time (the publisher runs one at a time; a manual call waits for it)
    PERFORM pg_advisory_xact_lock(hashtext('edge_algo_refresh'));
    IF NOT EXISTS (SELECT 1 FROM public."Feature_05_Foreign_Domestic_Broker_Detail" AS b WHERE b.trade_date = p_through) THEN
        RAISE EXCEPTION 'refresh_edge_algo(%): not a broker date: Feature_05_Foreign_Domestic_Broker_Detail has no row on it; pass the newest trade_date of the broker data (the publisher passes state.json broker_through)', p_through;
    END IF;
    CREATE TEMP TABLE IF NOT EXISTS ea_basis (ticker text, ex_date date, mult double precision, add_amount double precision,
        uncertain boolean) ON COMMIT DROP;
    TRUNCATE ea_basis;
    INSERT INTO ea_basis SELECT * FROM public.edge_algo_return_basis();
    CREATE TEMP TABLE IF NOT EXISTS ea_todo (ticker text PRIMARY KEY, d date) ON COMMIT DROP;
    TRUNCATE ea_todo;
    IF p_mode = 'full' THEN
        INSERT INTO ea_todo (ticker, d)
        SELECT u.ticker, NULL FROM public.feature_09_universe() AS u
        WHERE (p_tickers IS NULL OR u.ticker = ANY (p_tickers))
          AND EXISTS (SELECT 1 FROM public."Feature_05_Foreign_Domestic_Broker_Detail" AS f
                      WHERE f.ticker = u.ticker AND f.market_board = 'Regular' AND f.trade_date <= p_through);
    ELSIF EXISTS (SELECT 1 FROM public.edge_algo_day AS d WHERE d.rule_version = c_rule) THEN
        -- every stock with Regular sessions after its last stored one (one probe of the primary keys per stock), a new
        -- listing (no row yet, broker rows only within the last 400 days) from its first session, and the corrections; a
        -- stock with a longer history and no row is not built here (a full build of it is a large job of its own) and
        -- is answered with last_status not_built
        INSERT INTO ea_todo (ticker, d)
        SELECT u.ticker, CASE WHEN l.last IS NULL THEN NULL ELSE l.last + 1 END
        FROM public.feature_09_universe() AS u
        CROSS JOIN LATERAL (SELECT max(d.trade_date) AS last FROM public.edge_algo_day AS d
                            WHERE d.ticker = u.ticker AND d.rule_version = c_rule) AS l
        WHERE (p_tickers IS NULL OR u.ticker = ANY (p_tickers))
          AND EXISTS (SELECT 1 FROM public."Feature_05_Foreign_Domestic_Broker_Detail" AS f
                      WHERE f.ticker = u.ticker AND f.market_board = 'Regular' AND f.trade_date <= p_through
                        AND f.trade_date > coalesce(l.last, '-infinity'::date))
          AND (l.last IS NOT NULL
               OR NOT EXISTS (SELECT 1 FROM public."Feature_05_Foreign_Domestic_Broker_Detail" AS f
                              WHERE f.ticker = u.ticker AND f.market_board = 'Regular' AND f.trade_date < p_through - 400));
        IF p_recompute IS NOT NULL THEN
            INSERT INTO ea_todo (ticker, d)
            SELECT e.k, (e.v #>> '{}')::date FROM jsonb_each(p_recompute) AS e(k, v)
            WHERE e.k IN (SELECT u.ticker FROM public.feature_09_universe() AS u)
              AND EXISTS (SELECT 1 FROM public.edge_algo_day AS d WHERE d.ticker = e.k AND d.rule_version = c_rule)
            ON CONFLICT ON CONSTRAINT ea_todo_pkey DO UPDATE
                SET d = CASE WHEN ea_todo.d IS NULL OR excluded.d IS NULL THEN NULL ELSE least(ea_todo.d, excluded.d) END;
        END IF;
        -- a stored return whose corporate-action adjustment is not the one of the day (a dividend recorded after its ex
        -- date, a history pulled again after a split, a decided basis): the stock from that session
        INSERT INTO ea_todo (ticker, d)
        SELECT c.ticker, min(c.trade_date)
        FROM (SELECT s.ticker, s.trade_date, s.ret_from, s.ret_basis FROM ea_basis AS x
              CROSS JOIN LATERAL (SELECT d.ticker, d.trade_date, d.ret_from, d.ret_basis FROM public.edge_algo_day AS d
                                  WHERE d.ticker = x.ticker AND d.rule_version = c_rule AND d.trade_date >= x.ex_date
                                  ORDER BY d.trade_date LIMIT 1) AS s
              UNION
              SELECT d.ticker, d.trade_date, d.ret_from, d.ret_basis FROM public.edge_algo_day AS d
              WHERE d.rule_version = c_rule AND d.ret_basis IS NOT NULL) AS c
        WHERE (p_tickers IS NULL OR c.ticker = ANY (p_tickers)) AND c.ret_from IS NOT NULL
          AND c.ret_basis IS DISTINCT FROM (SELECT public.edge_algo_tag(exp(sum(ln(x.mult))), sum(x.add_amount),
                                                                         bool_or(x.uncertain) OR count(*) > 1)
                                            FROM ea_basis AS x WHERE x.ticker = c.ticker AND x.ex_date > c.ret_from
                                              AND x.ex_date <= c.trade_date HAVING count(*) > 0)
        GROUP BY c.ticker
        ON CONFLICT ON CONSTRAINT ea_todo_pkey DO UPDATE
            SET d = CASE WHEN ea_todo.d IS NULL OR excluded.d IS NULL THEN NULL ELSE least(ea_todo.d, excluded.d) END;
        FOR v_row IN SELECT u.ticker FROM public.feature_09_universe() AS u
                     WHERE (p_tickers IS NULL OR u.ticker = ANY (p_tickers))
                       AND NOT EXISTS (SELECT 1 FROM ea_todo AS t WHERE t.ticker = u.ticker)
                       AND NOT EXISTS (SELECT 1 FROM public.edge_algo_day AS d WHERE d.ticker = u.ticker AND d.rule_version = c_rule)
                       AND EXISTS (SELECT 1 FROM public."Feature_05_Foreign_Domestic_Broker_Detail" AS f
                                   WHERE f.ticker = u.ticker AND f.market_board = 'Regular' AND f.trade_date <= p_through)
                     ORDER BY u.ticker LOOP
            ticker := v_row.ticker; changed_from := NULL; sessions := 0; picks := 0; last_status := 'not_built';
            milliseconds := 0;
            RETURN NEXT;
        END LOOP;
    END IF;
    -- (daily before the first full build: nothing; the publisher says so and the full build is a separate job)
    FOR v_row IN SELECT t.ticker, t.d FROM ea_todo AS t ORDER BY t.ticker LOOP
        v_t := clock_timestamp();
        SELECT * INTO v_res FROM public.edge_algo_ticker(v_row.ticker, v_row.d, p_through);
        ticker := v_row.ticker;
        changed_from := v_res.changed_from;
        sessions := v_res.sessions;
        picks := v_res.picks;
        last_status := v_res.last_status;
        milliseconds := round(extract(epoch FROM clock_timestamp() - v_t) * 1000)::integer;
        RETURN NEXT;
    END LOOP;
END
$function$;
COMMENT ON FUNCTION public.refresh_edge_algo(date, text, jsonb, text[]) IS
    'FUTURE_PLAN EDGE-ALGO-FLOW: writes edge_algo_pick, edge_algo_member and edge_algo_day. mode daily: every common stock with Regular broker sessions after its last stored one (a new listing, broker rows within 400 days, from its first session; an older stock without rows answered not_built), plus p_recompute {"TICKER": "YYYY-MM-DD"} from that date; nothing before the first full build. mode full: every stock (or p_tickers) from its first session, a large job. Returns per stock the first date written, the sessions written, the picks computed, the newest pick''s status and the milliseconds. Refuses a date without Feature 05 rows. SECURITY DEFINER; EXECUTE to edge_algo_refresher (terminal-publisher).';
-- FUNCTIONS-END

-- ---------------------------------------------------------------------------------------------------------------
-- grants (not exposed to the AI roles: nothing to PUBLIC, nothing to market_ai_sql_reader)
REVOKE ALL ON FUNCTION public.edge_algo_return_basis(), public.edge_algo_ticker(text, date, date),
    public.refresh_edge_algo(date, text, jsonb, text[]), public.edge_algo_tag(double precision, double precision, boolean) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.edge_algo_return_basis(), public.edge_algo_tag(double precision, double precision, boolean)
    TO terminal_market_reader, pgweb_reader;
GRANT EXECUTE ON FUNCTION public.refresh_edge_algo(date, text, jsonb, text[]) TO edge_algo_refresher;
GRANT edge_algo_refresher TO terminal_publisher_login;
GRANT SELECT ON public.edge_algo_pick, public.edge_algo_member, public.edge_algo_day TO terminal_market_reader, pgweb_reader;

-- ---------------------------------------------------------------------------------------------------------------
-- catalog (category Derived, PARTIAL: verified on a local extract of dev, not end-to-end; not a Feature table)
WITH t(table_name, definition, grain, pk) AS (VALUES
 ('edge_algo_pick',
  'EDGE algo picks (FUTURE_PLAN EDGE-ALGO-FLOW): per common stock, on the first session of each calendar month, the members chosen from the 250 sessions before it (Regular board) to follow the price, with the gate status (ok, short_history under 120 sessions, few_members under 3 followers) and the followers'' fit against the return (a, b, residual SD).',
  'One row per stock, rule version and pick session', ARRAY['ticker', 'rule_version', 'valid_from']),
 ('edge_algo_member',
  'EDGE algo members (FUTURE_PLAN EDGE-ALGO-FLOW): the brokers on one investor side chosen by each pick: followers (their net buying moves with the price), absorbers (against it) and style-switch candidates, each with its rank, Corr. and share of activity.',
  'One row per pick, role and member (broker and investor type)', ARRAY['ticker', 'rule_version', 'valid_from', 'role', 'broker', 'investor_type']),
 ('edge_algo_day',
  'EDGE algo per session (FUTURE_PLAN EDGE-ALGO-FLOW): the adjusted return, the traded value, the net value of the followers and absorbers of the pick in force, the value the price explains, the 10-session gap, the style switch, the correlation break, the members below their own cost and the valley divergence with their marks. Descriptive lines of the Terminal''s Flow Timeline, not signals.',
  'One row per stock, rule version and session', ARRAY['ticker', 'rule_version', 'trade_date']))
INSERT INTO public."Table_Catalog" (table_schema, table_name, category, definition, grain, primary_key_columns,
    source_system, source_tables, source_code_paths, update_rule, related_functions, documentation_status,
    readiness_mode, readiness_date_column, observation_date_column, availability_rule, point_in_time_status)
SELECT 'public', t.table_name, 'Derived', t.definition, t.grain, t.pk,
       'Derived from Feature 05 (Regular board), the final daily prices, the corporate actions and the common stock list',
       ARRAY['Feature_05_Foreign_Domestic_Broker_Detail', 'Price_Stock_Indonesia_IDX', 'idx_event_annotation', 'IDX_Stock_Universe'],
       ARRAY['database/migrations/20261215_100_edge_algo.sql', 'apps/terminal-publisher/edge_algo.py', 'apps/terminal-publisher/publisher.py'],
       'refresh_edge_algo(date, text, jsonb, text[]) by terminal-publisher after the broker data is in: the new sessions of each stock (a new pick on the first session of a month), a corrected stock from the corrected date; the first build in mode full.',
       ARRAY['refresh_edge_algo(date, text, jsonb, text[])', 'edge_algo_ticker(text, date, date)', 'edge_algo_return_basis()',
             'edge_algo_tag(double precision, double precision, boolean)'],
       'PARTIAL', 'NOT_APPLICABLE', NULL, CASE WHEN t.table_name = 'edge_algo_day' THEN 'trade_date' ELSE 'valid_from' END,
       'A pick valid from session p reads sessions before p only; a session row reads data up to its session.',
       'AVAILABLE'
FROM t
ON CONFLICT (table_schema, table_name) DO NOTHING;

WITH d(table_name, column_name, definition, unit, null_rule) AS (VALUES
 ('edge_algo_pick', 'ticker', 'Stock code (a common stock of IDX_Stock_Universe).', 'code', 'Never NULL.'),
 ('edge_algo_pick', 'rule_version', 'Version of the EDGE algo rule that made the row (1: FUTURE_PLAN EDGE-ALGO-FLOW, 2026-12-15).', 'version', 'Never NULL.'),
 ('edge_algo_pick', 'valid_from', 'The pick session: the first session of a calendar month of the stock; the members hold from it to the next pick.', 'date', 'Never NULL.'),
 ('edge_algo_pick', 'window_from', 'First session of the window read (at most 250 sessions before valid_from).', 'date', 'NULL when no session precedes the pick.'),
 ('edge_algo_pick', 'window_to', 'Last session of the window read (the session before valid_from).', 'date', 'NULL when no session precedes the pick.'),
 ('edge_algo_pick', 'sessions', 'Sessions in the window.', 'sessions', 'Never NULL.'),
 ('edge_algo_pick', 'pool', 'Members in the pool (the 40 largest by gross among those active on half the sessions).', 'members', 'Never NULL; 0 when short_history.'),
 ('edge_algo_pick', 'followers', 'Followers chosen (A1).', 'members', 'Never NULL.'),
 ('edge_algo_pick', 'absorbers', 'Absorbers chosen (A2).', 'members', 'Never NULL.'),
 ('edge_algo_pick', 'candidates', 'Style-switch candidates (A5).', 'members', 'Never NULL.'),
 ('edge_algo_pick', 'status', 'ok, short_history (under 120 sessions before the pick) or few_members (under 3 followers): no line without ok.', 'code', 'Never NULL.'),
 ('edge_algo_pick', 'fit_a', 'A3: intercept of the followers'' summed flow (net / traded value) against the return over the window.', 'ratio', 'NULL unless status ok.'),
 ('edge_algo_pick', 'fit_b', 'A3: slope of the followers'' summed flow against the return.', 'ratio per return', 'NULL unless status ok.'),
 ('edge_algo_pick', 'fit_sd', 'A3: population SD of the fit''s residual.', 'ratio', 'NULL unless status ok.'),
 ('edge_algo_pick', 'fit_n', 'A3: sessions of the fit (the window''s sessions without a return note).', 'sessions', 'NULL unless status ok.'),
 ('edge_algo_pick', 'calculated_at', 'When the row was written.', 'timestamp', 'Never NULL.'),
 ('edge_algo_member', 'ticker', 'Stock code.', 'code', 'Never NULL.'),
 ('edge_algo_member', 'rule_version', 'Rule version of the pick.', 'version', 'Never NULL.'),
 ('edge_algo_member', 'valid_from', 'The pick session (edge_algo_pick).', 'date', 'Never NULL.'),
 ('edge_algo_member', 'role', 'F follower (A1), A absorber (A2), S style-switch candidate (A5).', 'code', 'Never NULL.'),
 ('edge_algo_member', 'broker', 'Two-character broker code.', 'code', 'Never NULL.'),
 ('edge_algo_member', 'investor_type', 'Foreign or Domestic: the clients'' identity of the member''s trades (Feature 05), not the broker''s domicile.', 'code', 'Never NULL.'),
 ('edge_algo_member', 'rank', 'Position in its role by Corr. (1 = the highest for F and S, the lowest for A).', 'rank', 'Never NULL.'),
 ('edge_algo_member', 'corr', 'Pearson correlation of the member''s daily net / traded value with the daily return over the pick''s window (S: the 120 sessions before the pick).', 'correlation', 'Never NULL.'),
 ('edge_algo_member', 'gross_share', 'The member''s buy plus sell value over the window as a share of every member''s.', 'ratio', 'Never NULL.'),
 ('edge_algo_day', 'ticker', 'Stock code.', 'code', 'Never NULL.'),
 ('edge_algo_day', 'rule_version', 'Rule version of the row.', 'version', 'Never NULL.'),
 ('edge_algo_day', 'trade_date', 'Session date (Regular broker rows and a final Daily close).', 'date', 'Never NULL.'),
 ('edge_algo_day', 'ret', 'Return from the previous final close, adjusted for a cash dividend and a share-count action the stored history does not carry (edge_algo_return_basis).', 'ratio', 'NULL when ret_note is basis or none.'),
 ('edge_algo_day', 'ret_note', 'basis (the corporate-action basis of the span is uncertain), limit (a limit-like session, left out of Corr. and fits), none (no earlier close).', 'code', 'NULL on an ordinary session.'),
 ('edge_algo_day', 'ret_from', 'Date of the previous final close the return is measured from.', 'date', 'NULL on the stock''s first close.'),
 ('edge_algo_day', 'ret_basis', 'The corporate-action adjustment the return carries (edge_algo_tag: uncertain, or m<factor> a<amount>); the daily refresh rewrites the stock from a session whose adjustment changed.', 'code', 'NULL without one.'),
 ('edge_algo_day', 'traded_value', 'Sum of the Regular board buy value of every member.', 'IDR', 'Never NULL.'),
 ('edge_algo_day', 'pick_from', 'The pick in force (edge_algo_pick.valid_from).', 'date', 'NULL before the stock''s first pick.'),
 ('edge_algo_day', 'followers_value', 'Net value (buy - sell) of the followers of the pick in force.', 'IDR', 'NULL unless the pick''s status is ok.'),
 ('edge_algo_day', 'absorbers_value', 'Net value of the absorbers of the pick in force.', 'IDR', 'NULL unless the pick is ok and has absorbers.'),
 ('edge_algo_day', 'expected_value', 'A3: the followers'' net value the session''s return explains, (fit_a + fit_b x ret) x traded_value.', 'IDR', 'NULL unless the pick is ok and ret is known.'),
 ('edge_algo_day', 'resid', 'A3: (followers'' net / traded value - fit_a - fit_b x ret) / fit_sd.', 'SD', 'NULL unless the pick is ok and the session has no return note.'),
 ('edge_algo_day', 'gap_z', 'A3: sum of the last 10 resid / sqrt(10).', 'SD', 'NULL unless all 10 are present.'),
 ('edge_algo_day', 'gap_mark', 'A3 mark: gap_z >= 1.5, the 10-session log price move <= ln 0.95 and the followers net buyers over the 10 sessions. Description, not a signal.', 'flag', 'Never NULL.'),
 ('edge_algo_day', 'price_z20', 'A5: the 20-session log price move over (the population SD of the last 120 daily log returns x sqrt 20).', 'SD', 'NULL without 120 sessions or with a missing return in the last 20.'),
 ('edge_algo_day', 'switch_share', 'A5: sum of the switched candidates'' net / traded value over the 20 sessions (0 when none switched).', 'ratio', 'NULL when the pick has no candidate.'),
 ('edge_algo_day', 'switch_mark', 'A5 mark: price_z20 <= -1 and switch_share >= 0.02. Description, not a signal (UD275: lab until the large test).', 'flag', 'Never NULL.'),
 ('edge_algo_day', 'switch_members', 'A5: [broker, investor type, long Corr., 20-session Corr., net / traded value] of each switched member on a marked session.', 'json', 'NULL unless switch_mark.'),
 ('edge_algo_day', 'price_z10', 'A4, A6: the 10-session log price move over (the population SD of the last 120 daily log returns x sqrt 10); a fall is -1 or less.', 'SD', 'NULL without 120 sessions or with a missing return in the last 10.'),
 ('edge_algo_day', 'break_pick', 'A4: the pick whose followers the correlation break reads (the pick in force 79 sessions before, chosen before both windows).', 'date', 'NULL unless break_mark.'),
 ('edge_algo_day', 'break_r20', 'A4: Corr. of those followers'' summed flow (net / traded value) with the daily return over the last 20 sessions.', 'correlation', 'NULL unless break_mark.'),
 ('edge_algo_day', 'break_r60', 'A4: the same Corr. over the 60 sessions before those 20.', 'correlation', 'NULL unless break_mark.'),
 ('edge_algo_day', 'break_z', 'A4: Fisher z of the change, (atanh break_r20 - atanh break_r60) / sqrt(1 / (n20 - 3) + 1 / (n60 - 3)).', 'z', 'NULL without an ok pick 79 sessions before, or with more than 2 sessions without a usable return in either window.'),
 ('edge_algo_day', 'break_mark', 'A4 mark: break_z <= -2, break_r20 < 0, the followers net buyers over the last 10 sessions and price_z10 <= -1. Description, not a signal (lab, unproven).', 'flag', 'Never NULL.'),
 ('edge_algo_day', 'under_share', 'A6: the net value over the last 10 sessions of the members below their own cost, over the traded value of those sessions.', 'ratio', 'NULL unless under_mark.'),
 ('edge_algo_day', 'under_cost', 'A6: those members'' combined average buy price over the 60 sessions (buy value over bought shares, less the cash dividends that went ex after each buy), on the stored closes'' scale.', 'IDR per share', 'NULL unless under_mark.'),
 ('edge_algo_day', 'under_mark', 'A6 mark: on a fall (price_z10 <= -1), members of the 40 most active over 60 sessions with a net position bought, still net buyers over 10 sessions and the close below their own average buy price, together under_share >= 0.22. Description, not a signal (lab, unproven).', 'flag', 'Never NULL.'),
 ('edge_algo_day', 'under_members', 'A6: [broker, investor type, own average buy price, net over the last 10 sessions / traded value] of each member below its cost on a marked session.', 'json', 'NULL unless under_mark.'),
 ('edge_algo_day', 'valley_mark', 'A7 mark: the swing low of 3 sessions before is at least 0.03 lower in log price than the previous swing low 10 to 60 sessions earlier, and the followers were net buyers between them. Description, not a signal (lab, unproven).', 'flag', 'Never NULL.'),
 ('edge_algo_day', 'valley_low1', 'A7: the earlier swing low.', 'date', 'NULL unless valley_mark.'),
 ('edge_algo_day', 'valley_low2', 'A7: the later, lower swing low (3 sessions before the session).', 'date', 'NULL unless valley_mark.'),
 ('edge_algo_day', 'valley_move', 'A7: the adjusted price move from the first low to the second.', 'ratio', 'NULL unless valley_mark.'),
 ('edge_algo_day', 'valley_net', 'A7: the followers'' net value (each session''s own pick) from the session after the first low to the second low.', 'IDR', 'NULL unless valley_mark.'))
INSERT INTO public."Column_Catalog" (table_schema, table_name, column_name, ordinal_position, data_type, is_nullable,
    default_expression, is_primary_key, definition, source_column_or_expression, unit, null_rule, source_code_paths,
    documentation_status)
SELECT 'public', d.table_name, d.column_name, c.ordinal_position, c.data_type, c.is_nullable = 'YES', c.column_default,
       d.column_name = ANY (tc.primary_key_columns), d.definition, 'refresh_edge_algo', d.unit, d.null_rule,
       ARRAY['database/migrations/20261215_100_edge_algo.sql'], 'PARTIAL'
FROM d
JOIN information_schema.columns AS c ON c.table_schema = 'public' AND c.table_name = d.table_name AND c.column_name = d.column_name
JOIN public."Table_Catalog" AS tc ON tc.table_schema = 'public' AND tc.table_name = d.table_name
ON CONFLICT (table_schema, table_name, column_name) DO NOTHING;

DO $check$
DECLARE v_n integer;
BEGIN
    SELECT count(*) INTO v_n FROM public."Column_Catalog" WHERE table_schema = 'public'
       AND table_name IN ('edge_algo_pick', 'edge_algo_member', 'edge_algo_day');
    IF v_n <> 59 THEN
        RAISE EXCEPTION 'catalog: % Column_Catalog rows for the edge_algo tables, 59 expected', v_n;
    END IF;
END
$check$;

COMMIT;
