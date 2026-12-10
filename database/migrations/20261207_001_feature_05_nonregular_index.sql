-- EXEC-LEADERBOARD (the user 2026-12-07, option B: "B, jalankan sesuai langkah yang kamu sebutc"): a partial index on
-- Feature 05 holding only its non-regular rows (the Nego and Tunai boards).
--
-- Why (measured on dev 2026-12-07, read-only): Feature 05 holds 46.5 M rows (9.9 GB); on 2026-11-09 21,351 were Regular,
-- 255 Nego and 6 Tunai (about 1.2 % non-regular). Its only indexes are the key (ticker, trade_date, broker, investor_type,
-- market_board) and (trade_date), so a read of the non-regular rows of N dates walks every row of those dates and drops
-- the Regular ones: 20 dates read 472,866 rows to keep 5,557 (Rows Removed by Filter 467,309; 15,642 buffers), and the
-- Leaderboard's year of Nego/Cash (312 broker dates) about 6.7 M rows, a large read (AGENTS.md) the publisher had to
-- carry in its own file to avoid repeating.
-- What: the non-regular rows only (about 560,000 entries over the table's history), keyed by (trade_date, ticker), with
-- the columns the publisher's NONREG_SQL selects included, so the read is an index-only scan. Every reader of the
-- non-regular rows by date gains it (the Leaderboard's Nego + Cash tab, an AI question on Nego or Cash crossings); a
-- Regular read is unchanged (the predicate excludes it, so the planner never picks this index for it).
-- One statement, no transaction (CREATE INDEX CONCURRENTLY; it reads the whole table once: a large read, Postgres
-- restart after it). A failed build leaves an INVALID index: drop it and rerun.
-- Rollback: DROP INDEX CONCURRENTLY IF EXISTS public."Feature_05_Foreign_Domestic_Broker_Detail_nonregular_idx";
CREATE INDEX CONCURRENTLY IF NOT EXISTS "Feature_05_Foreign_Domestic_Broker_Detail_nonregular_idx"
    ON public."Feature_05_Foreign_Domestic_Broker_Detail" (trade_date, ticker)
    INCLUDE (broker, investor_type, market_board, buy_value, sell_value, buy_lots, sell_lots, buy_freq, sell_freq)
    WHERE market_board <> 'Regular';
