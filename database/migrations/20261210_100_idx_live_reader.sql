-- EXEC-IDX-REDIS-PILOT tahap 1, plan 1.3 (the user 2026-12-10: "Setuju, D-1 A, D-2 sesuai saran, lanjut tahap 1"):
-- the database role of idx-redis-worker. NOLOGIN role idx_live_reader gets USAGE on schema public and SELECT on exactly
-- the three tables the worker reads (apps/idx-redis-worker/idx_redis_worker.py):
--   IDX_Stock_Universe         its scope (UNIVERSE_SQL), read at start and daily at IDX_RELOAD_AT;
--   price_stock_idx_intraday   which indexes have intraday bars (INDEX_HAS_INTRADAY_SQL) and the daily check (5m..4h);
--   Price_Stock_Indonesia_IDX  the daily check of the D bars.
-- No write, DDL or function privilege. The login idx_redis_worker_login is created by
-- scripts/provision_idx_redis_worker_login.py and is a member of this role only; until then the worker keeps the
-- connection it has (its own transactions are read-only: READ_ONLY in the worker).
BEGIN;

SET LOCAL lock_timeout = '5s';
SET LOCAL statement_timeout = '1min';

DO $preflight$
DECLARE
    target_name text;
BEGIN
    FOREACH target_name IN ARRAY ARRAY['IDX_Stock_Universe', 'Price_Stock_Indonesia_IDX', 'price_stock_idx_intraday']
    LOOP
        IF to_regclass(format('public.%I', target_name)) IS NULL THEN
            RAISE EXCEPTION 'Required table is missing: %', target_name;
        END IF;
    END LOOP;
END
$preflight$;

DO $role$
BEGIN
    IF NOT EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'idx_live_reader') THEN
        CREATE ROLE idx_live_reader NOLOGIN;
    END IF;
END
$role$;

GRANT USAGE ON SCHEMA public TO idx_live_reader;
GRANT SELECT ON public."IDX_Stock_Universe", public."Price_Stock_Indonesia_IDX", public.price_stock_idx_intraday
TO idx_live_reader;

COMMENT ON ROLE idx_live_reader IS
 'idx-redis-worker (EXEC-IDX-REDIS-PILOT 1.3): SELECT on IDX_Stock_Universe, Price_Stock_Indonesia_IDX and price_stock_idx_intraday only; login idx_redis_worker_login (scripts/provision_idx_redis_worker_login.py).';

DO $verify$
DECLARE
    relation record;
    approved text[] := ARRAY['public.IDX_Stock_Universe', 'public.Price_Stock_Indonesia_IDX',
                             'public.price_stock_idx_intraday'];
BEGIN
    IF EXISTS (
        SELECT 1 FROM pg_roles WHERE rolname = 'idx_live_reader'
          AND (rolcanlogin OR rolsuper OR rolcreaterole OR rolcreatedb OR rolreplication OR rolbypassrls)
    ) THEN
        RAISE EXCEPTION 'idx_live_reader must be a NOLOGIN role without elevated attributes';
    END IF;
    IF EXISTS (SELECT 1 FROM pg_auth_members WHERE member = 'idx_live_reader'::regrole) THEN
        RAISE EXCEPTION 'idx_live_reader must not inherit other roles';
    END IF;
    IF has_schema_privilege('idx_live_reader', 'public', 'CREATE') THEN
        RAISE EXCEPTION 'idx_live_reader must not create objects in public';
    END IF;
    -- every relation of every schema, the grants of PUBLIC included (has_table_privilege counts them)
    FOR relation IN
        SELECT c.oid, n.nspname || '.' || c.relname AS name
        FROM pg_class AS c
        JOIN pg_namespace AS n ON n.oid = c.relnamespace
        WHERE n.nspname NOT IN ('pg_catalog', 'information_schema') AND n.nspname NOT LIKE 'pg_toast%'
          AND c.relkind IN ('r', 'p', 'v', 'm', 'f')
    LOOP
        IF has_table_privilege('idx_live_reader', relation.oid, 'INSERT,UPDATE,DELETE,TRUNCATE,REFERENCES,TRIGGER') THEN
            RAISE EXCEPTION 'idx_live_reader unexpectedly has write access to %', relation.name;
        END IF;
        IF has_table_privilege('idx_live_reader', relation.oid, 'SELECT') <> (relation.name = ANY(approved)) THEN
            RAISE EXCEPTION 'idx_live_reader SELECT on % does not match the approved list', relation.name;
        END IF;
    END LOOP;
END
$verify$;

COMMIT;
