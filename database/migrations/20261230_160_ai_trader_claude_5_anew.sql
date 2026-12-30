-- Claude 5 begins anew as another Claude 1 (the user 2026-12-31: "Untuk Cloud 5 kita akan reset. Kita akan ganti seperti menjadi Cloud 1", "A. Reset penuh ... jalankan ini juga").
--   what it has written and done stays, under the name claude-5-old: nothing is deleted. Its strategies are retired and its alarms removed first (ai_trader.retire_all), so that nothing of it goes on.
--   claude-5 has a new account of $10,000 with what is asked of claude-1 (no extreme, no confirmation of its own entries, no Statistician), and the theme of claude-1. The engine calls it for the first time at its next look.
--   its notes of what to avoid stay readable by all AI traders, as claude-5-old's.
-- Not while it holds a position or a session of it is at work: then nothing is changed. Without a claude-5 (a new database) it does nothing.
-- Rollback: a new migration that names claude-5's rows of since then claude-5-second and claude-5-old's claude-5 again, by the same steps.
BEGIN;
SET LOCAL lock_timeout = '15s';
DO $anew$
DECLARE who constant text := 'claude-5'; old constant text := 'claude-5-old'; twin constant text := 'claude-1'; x record; n bigint; moved bigint := 0;
BEGIN
    IF NOT EXISTS (SELECT 1 FROM ai_trader.account WHERE trader = who) THEN RETURN; END IF;
    PERFORM 1 FROM ai_trader.engine WHERE trader = who FOR UPDATE;
    IF EXISTS (SELECT 1 FROM ai_trader.account WHERE trader = old) THEN RAISE EXCEPTION '% stands already', old; END IF;
    IF EXISTS (SELECT 1 FROM ai_trader.trade WHERE trader = who AND status IN ('open', 'entering')) THEN RAISE EXCEPTION '% holds a position', who; END IF;
    IF EXISTS (SELECT 1 FROM ai_trader.run WHERE trader = who AND state = 'called') THEN RAISE EXCEPTION 'a session of % is at work', who; END IF;
    RAISE NOTICE '% strategies and alarms put away', ai_trader.retire_all(who, 'Put away: its owner had Claude 5 begin anew as another Claude 1 (2026-12-31).');
    -- a row and what it points at change their name together
    FOR x IN SELECT conrelid::regclass AS t, conname FROM pg_constraint WHERE connamespace = 'ai_trader'::regnamespace AND contype = 'f' AND pg_get_constraintdef(oid) ~ '^FOREIGN KEY \(trader\M' LOOP
        EXECUTE format('ALTER TABLE %s ALTER CONSTRAINT %I DEFERRABLE INITIALLY DEFERRED', x.t, x.conname);
    END LOOP;
    FOR x IN SELECT c.table_name FROM information_schema.columns c JOIN information_schema.tables t USING (table_schema, table_name) WHERE c.table_schema = 'ai_trader' AND c.column_name = 'trader' AND t.table_type = 'BASE TABLE' LOOP
        EXECUTE format('UPDATE ai_trader.%I SET trader = %L WHERE trader = %L', x.table_name, old, who);
        GET DIAGNOSTICS n = ROW_COUNT; moved := moved + n;
    END LOOP;
    SET CONSTRAINTS ALL IMMEDIATE;
    FOR x IN SELECT conrelid::regclass AS t, conname FROM pg_constraint WHERE connamespace = 'ai_trader'::regnamespace AND contype = 'f' AND condeferrable AND pg_get_constraintdef(oid) ~ '^FOREIGN KEY \(trader\M' LOOP
        EXECUTE format('ALTER TABLE %s ALTER CONSTRAINT %I NOT DEFERRABLE', x.t, x.conname);
    END LOOP;
    INSERT INTO ai_trader.account (trader, start_balance, risk_pct, max_leverage, least_leverage, rest_minutes, calls_per_day, hold_hours, must_confirm, must_extreme, must_statistician)
        SELECT who, start_balance, risk_pct, max_leverage, least_leverage, rest_minutes, calls_per_day, hold_hours, must_confirm, must_extreme, must_statistician FROM ai_trader.account WHERE trader = twin;
    IF NOT FOUND THEN RAISE EXCEPTION 'there is no %', twin; END IF;
    INSERT INTO ai_trader.theme (trader, name, words, retired) SELECT who, name, words, false FROM ai_trader.theme WHERE trader = twin ORDER BY theme_id DESC LIMIT 1;
    RAISE NOTICE '% rows are now of %', moved, old;
END $anew$;
COMMIT;
