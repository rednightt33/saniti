-- ERRORS M822 (the user 2026-12-16: "B lalu A", answering UD320): EDGE algo's full build reads Feature 05 once per
-- batch in storage order instead of one index walk per stock.
--
-- Why: Feature_05_Foreign_Domestic_Broker_Detail (5.75 GB, 47 M rows) is stored in date order (pg_stats correlation:
-- trade_date 0.99, ticker 0.08). edge_algo_ticker read each stock's whole history through the primary key (ticker
-- first), one page at a time; the first full build on dev (2 GB container) waited on IO/DataFileRead: 40 minutes for its
-- first 40 stocks (diagnostic job a19f7c69), about 3 minutes a batch once Postgres had 8 GB.
-- What changes (rule version 1 unchanged: the rows written are the same, tests/test_edge_algo_sql.py compares the staged
-- and the unstaged path):
--   refresh_edge_algo  stages the Regular rows of every stock of the call read from its first session (ea_todo.d NULL:
--                      the full build, a new listing, a stock rebuilt) in one statement with index walks off (a bitmap or
--                      sequential scan, prefetched, pages in storage order), into the transaction's temp table ea_src;
--   edge_algo_ticker   reads its two broker reads from ea_src; a stock not staged (the daily step, a correction) reads
--                      its own rows into ea_src first with a bitmap scan (pages read ahead in storage order), from
--                      exactly the first stored session its reads go back to: 79 sessions before `from`, or 250 when a
--                      new month starts among the new sessions (the user 2026-12-17: "perluas perbaikan A ke langkah
--                      harian juga").
-- And one correction of the input (check round agents_20261217-edgealgo-r1 A-01, A-02): a session whose adjusted return is
-- beyond the widest daily auto-rejection band of IDX (35 %) gets no return and the note 'move' (a wrong close or wrong
-- corporate-action terms; A6 treats it as an uncertain basis). The stocks it changes are recomputed from the first such
-- session after the apply (refresh_edge_algo with p_recompute), not a new rule version.
-- Grants, owner, comments and SECURITY DEFINER as in 20261215_100 (CREATE OR REPLACE keeps privileges; the definition is
-- written whole). Apply as the owner of the Feature tables (postgres). Rollback: apply the two definitions of
-- 20261215_100 again.
BEGIN;
SET LOCAL lock_timeout = '10s';
SET LOCAL statement_timeout = '5min';

DO $preflight$
BEGIN
    IF to_regprocedure('public.refresh_edge_algo(date, text, jsonb, text[])') IS NULL
       OR to_regprocedure('public.edge_algo_ticker(text, date, date)') IS NULL THEN
        RAISE EXCEPTION 'apply 20261215_100_edge_algo.sql first';
    END IF;
    IF (SELECT pg_get_userbyid(proowner) FROM pg_proc WHERE oid = 'public.refresh_edge_algo(date, text, jsonb, text[])'::regprocedure)
       IS DISTINCT FROM current_user THEN
        RAISE EXCEPTION 'apply as the owner of refresh_edge_algo (the owner of the Feature tables)';
    END IF;
END
$preflight$;

-- TABLES-BEGIN (apps/terminal-publisher/tests/test_edge_algo_sql.py loads the text between these markers)
-- ret_note may say 'move' (A-02); widening a check is expand-only (the code of 20261215_100 writes none of it)
ALTER TABLE public.edge_algo_day DROP CONSTRAINT edge_algo_day_note_check,
    ADD CONSTRAINT edge_algo_day_note_check CHECK ((ret_note IS NULL OR ret_note = ANY (ARRAY['basis', 'move', 'limit', 'none'])));
-- TABLES-END

-- FUNCTIONS-BEGIN (apps/terminal-publisher/tests/test_edge_algo_sql.py loads the text between these markers)
CREATE OR REPLACE FUNCTION public.edge_algo_ticker(p_ticker text, p_from date, p_through date)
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
    -- a session's move beyond the widest daily auto-rejection band of IDX (35 %, prices Rp 50-200) cannot come from one
    -- day's trading: a wrong close or a corporate action whose terms the data has wrong (ATIC 2018-06-25: +22,418 % from a
    -- right issue's ratio; WGSH 2026-03-31: -48 % then +97 %); its return is left out like an uncertain basis
    -- (check round agents_20261217-edgealgo-r1 A-01, A-02)
    c_move_max constant double precision := 0.35;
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
    v_last date;                                 -- the last stored session before `from`
    v_lo date;                                   -- the first broker date the reads below need
    v_idx text;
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

    -- the stock's Regular broker rows, read once (ERRORS M822): refresh_edge_algo stages every stock it reads from its
    -- first session in one set-based read of the batch; a stock it did not stage (an incremental refresh: the daily step,
    -- a correction) reads its own rows here, exactly from the first stored session the reads below go back to (v_mlo):
    -- c_back (79) stored sessions before `from` for the rolling windows, or c_window (250) when a new month starts among
    -- the new sessions (a pick reads its window). The new sessions lie after the last stored one, so a new month starts
    -- among them exactly when `through` is in a later month than that session. The read is a bitmap scan (index walks
    -- off): the stock's pages are read ahead, in storage order, instead of one at a time.
    CREATE TEMP TABLE IF NOT EXISTS ea_src ON COMMIT DROP AS
        SELECT f.ticker, f.trade_date, f.broker, f.investor_type, f.buy_value, f.sell_value, f.buy_lots, f.sell_lots FROM public."Feature_05_Foreign_Domestic_Broker_Detail" AS f WITH NO DATA;
    CREATE INDEX IF NOT EXISTS ea_src_t ON ea_src (ticker, trade_date);
    IF NOT EXISTS (SELECT 1 FROM ea_src AS e WHERE e.ticker = p_ticker) THEN
        IF NOT v_full THEN
            SELECT max(d.trade_date) INTO v_last FROM public.edge_algo_day AS d
            WHERE d.ticker = p_ticker AND d.rule_version = c_rule AND d.trade_date < v_from;
            SELECT min(o.trade_date) INTO v_lo
            FROM (SELECT d.trade_date FROM public.edge_algo_day AS d
                  WHERE d.ticker = p_ticker AND d.rule_version = c_rule AND d.trade_date < v_from
                  ORDER BY d.trade_date DESC
                  LIMIT CASE WHEN date_trunc('month', p_through) > date_trunc('month', v_last) THEN c_window ELSE c_back END) AS o;
        END IF;
        v_idx := current_setting('enable_indexscan');
        PERFORM set_config('enable_indexscan', 'off', true);
        INSERT INTO ea_src
        SELECT f.ticker, f.trade_date, f.broker, f.investor_type, f.buy_value, f.sell_value, f.buy_lots, f.sell_lots FROM public."Feature_05_Foreign_Domestic_Broker_Detail" AS f
        WHERE f.ticker = p_ticker AND f.market_board = 'Regular' AND f.trade_date <= p_through
          AND (v_full OR f.trade_date >= coalesce(v_lo, v_from));
        PERFORM set_config('enable_indexscan', v_idx, true);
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
          SELECT f.trade_date FROM ea_src AS f
          WHERE f.ticker = p_ticker AND f.trade_date <= p_through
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
    UPDATE ea_s AS s SET r = CASE WHEN s.r <= -1 OR abs(s.r) > c_move_max THEN NULL ELSE s.r END,
                         note = CASE WHEN s.r <= -1 THEN 'basis'
                                     WHEN s.note IS NULL AND abs(s.r) > c_move_max THEN 'move'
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
    FROM ea_src AS f JOIN ea_s AS s ON s.d = f.trade_date
    WHERE f.ticker = p_ticker AND s.i >= v_mlo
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
                            count(*) FILTER (WHERE s.sh OR s.note IN ('basis', 'move')) OVER w59 AS nsh, sum(s.tv) OVER w10 AS tv10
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

CREATE OR REPLACE FUNCTION public.refresh_edge_algo(p_through date, p_mode text DEFAULT 'daily', p_recompute jsonb DEFAULT NULL,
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
    v_stage text[];
    v_idx text;
    v_seq text;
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
    -- ERRORS M822: Feature 05 is stored in date order, so one index walk per stock reads its pages one at a time, and a
    -- full build waited on the disk for most of its time. The stocks read from their first session (the full build, a
    -- new listing, a stock rebuilt) are read here in one statement without the index walk: a bitmap or sequential scan
    -- reads the batch's pages once, in storage order and ahead of need. edge_algo_ticker reads its rows from ea_src.
    CREATE TEMP TABLE IF NOT EXISTS ea_src ON COMMIT DROP AS
        SELECT f.ticker, f.trade_date, f.broker, f.investor_type, f.buy_value, f.sell_value, f.buy_lots, f.sell_lots FROM public."Feature_05_Foreign_Domestic_Broker_Detail" AS f WITH NO DATA;
    CREATE INDEX IF NOT EXISTS ea_src_t ON ea_src (ticker, trade_date);
    TRUNCATE ea_src;
    SELECT array_agg(t.ticker ORDER BY t.ticker) INTO v_stage FROM ea_todo AS t WHERE t.d IS NULL;
    IF v_stage IS NOT NULL THEN
        -- a bitmap scan of the stocks' pages (index walks and the sequential scan off): measured on dev 2026-12-17, 40
        -- stocks' whole history took 90 s as a sequential scan of the table (722,199 pages read) against about 0.5 s a
        -- stock as a bitmap scan (500-800 pages)
        v_idx := current_setting('enable_indexscan'); v_seq := current_setting('enable_seqscan');
        PERFORM set_config('enable_indexscan', 'off', true); PERFORM set_config('enable_seqscan', 'off', true);
        INSERT INTO ea_src
        SELECT f.ticker, f.trade_date, f.broker, f.investor_type, f.buy_value, f.sell_value, f.buy_lots, f.sell_lots FROM public."Feature_05_Foreign_Domestic_Broker_Detail" AS f
        WHERE f.ticker = ANY (v_stage) AND f.market_board = 'Regular' AND f.trade_date <= p_through
        ORDER BY f.ticker, f.trade_date;
        PERFORM set_config('enable_indexscan', v_idx, true); PERFORM set_config('enable_seqscan', v_seq, true);
        ANALYZE ea_src;
    END IF;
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
-- FUNCTIONS-END

-- the catalog of ret_note: the new code 'move' (A-02); the tables' documentation follows the check round of 2026-12-17
UPDATE public."Column_Catalog" SET definition = 'basis (the corporate-action basis of the span is uncertain), move (the adjusted move is beyond the widest daily auto-rejection band, 35 %: a wrong close or wrong action terms), limit (a limit-like session, left out of Corr. and fits), none (no earlier close).'
WHERE table_schema = 'public' AND table_name = 'edge_algo_day' AND column_name = 'ret_note';
-- B-05: the NULL rule of the two price moves as the code has it (at least 100 returns among the 120, a positive SD)
UPDATE public."Column_Catalog" SET null_rule = 'NULL without 120 sessions, with a missing return in the last 20, with fewer than 100 returns among the 120 or a zero SD.'
WHERE table_schema = 'public' AND table_name = 'edge_algo_day' AND column_name = 'price_z20';
UPDATE public."Column_Catalog" SET null_rule = 'NULL without 120 sessions, with a missing return in the last 10, with fewer than 100 returns among the 120 or a zero SD.'
WHERE table_schema = 'public' AND table_name = 'edge_algo_day' AND column_name = 'price_z10';

DO $check$
BEGIN
    IF NOT (SELECT prosecdef FROM pg_proc WHERE oid = 'public.refresh_edge_algo(date, text, jsonb, text[])'::regprocedure) THEN
        RAISE EXCEPTION 'refresh_edge_algo lost SECURITY DEFINER';
    END IF;
    IF NOT has_function_privilege('edge_algo_refresher', 'public.refresh_edge_algo(date, text, jsonb, text[])', 'EXECUTE')
       OR has_function_privilege('public', 'public.edge_algo_ticker(text, date, date)', 'EXECUTE') THEN
        RAISE EXCEPTION 'the grants of 20261215_100 changed';
    END IF;
END
$check$;
COMMIT;
