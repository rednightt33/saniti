-- A test of an AI trader is told in R, which a launch is judged by, beside percent (the user 2027-01-02: "AI harus tahu kriteria edge agar ketika dia craft strategy take into account bagaimana edge menilai strategi tersebut pass atau tidak").
--   experiment_coin   + average_r, ci_low_r, without_signal_r: of a test on one coin, as percent was told of it. None: a test from before, judged by its percents; none of those is judged again.
-- R is what a trade made after costs, divided by what it would have lost at its stop, costs included (apps/ai-gateway app/edge_stat.py).
-- Applied before ai-gateway of this change; the one of before runs on it. Rollback: at the end.
BEGIN;
SET LOCAL lock_timeout = '5s';
SET LOCAL statement_timeout = '1min';
ALTER TABLE ai_trader.experiment_coin
    ADD COLUMN average_r double precision CHECK (average_r BETWEEN -1000 AND 1000),
    ADD COLUMN ci_low_r double precision CHECK (ci_low_r BETWEEN -1000 AND 1000),
    ADD COLUMN without_signal_r double precision CHECK (without_signal_r BETWEEN -1000 AND 1000);
COMMENT ON COLUMN ai_trader.experiment_coin.average_r IS 'What a trade made on average in R: after costs, divided by what it would have lost at its stop, costs included. A launch is judged in R. None: a test from before 2027-01-02, judged by its percents, or no trade.';
COMMENT ON COLUMN ai_trader.experiment_coin.ci_low_r IS 'The lower end of the 90% confidence interval of average_r. None: fewer than 5 trades, or a test from before 2027-01-02.';
COMMENT ON COLUMN ai_trader.experiment_coin.without_signal_r IS 'The average in R of going in without the signal, at every candle, with the same stop, target and time.';
DO $verify$ BEGIN
    IF NOT has_column_privilege('ai_trader_runtime', 'ai_trader.experiment_coin', 'average_r', 'INSERT') OR NOT has_column_privilege('ai_trader_runtime', 'ai_trader.experiment_coin', 'without_signal_r', 'SELECT')
       OR NOT has_column_privilege('ai_trader_engine', 'ai_trader.experiment_coin', 'ci_low_r', 'SELECT') THEN RAISE EXCEPTION 'the rights are not as meant'; END IF;
END $verify$;
COMMIT;
-- Rollback: ALTER TABLE ai_trader.experiment_coin DROP COLUMN average_r, DROP COLUMN ci_low_r, DROP COLUMN without_signal_r;
