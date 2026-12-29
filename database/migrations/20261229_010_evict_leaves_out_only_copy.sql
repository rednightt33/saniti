-- ERRORS M1592 (UD675; the user 2026-12-29: "Perbaiki pembersihnya"): public.evict_file_cache() leaves out the lock that only
-- says "I am the only copy".
--
-- Since 2026-12-28 04:52 UTC ai-trader-engine holds an advisory lock on this database for as long as it lives, so that two
-- copies never work at once. The function (and the guard of scripts/restart_postgres.py) read every advisory lock of a client
-- as "a job is working" and refused every time: Postgres kept up to 2 GB of page cache with nothing running.
--
-- An always-on service now takes its only-copy lock in a class of its own, two keys, the first hashtext('only_copy'):
--     pg_try_advisory_lock(hashtext('only_copy'), hashtext(<its name>))
-- and the function counts every other advisory lock as before: the publisher's, the loaders', a run_job.sh job's, a backtest
-- slot's. A job never takes this class.
--
-- What changes where: this one condition; the rest of the function is that of 20261212_050 to the letter. No table, no row, no
-- grant. Until ai-trader-engine runs its new version the function goes on refusing, as today.
-- Forward-only; rollback block at the end.
BEGIN;
SET LOCAL lock_timeout = '5s';
SET LOCAL statement_timeout = '1min';
DO $preflight$
BEGIN
    IF to_regprocedure('public.evict_file_cache()') IS NULL THEN
        RAISE EXCEPTION 'public.evict_file_cache() is missing: apply 20261212_050 first';
    END IF;
    IF pg_get_functiondef('public.evict_file_cache()'::regprocedure) LIKE '%only_copy%' THEN
        RAISE EXCEPTION 'this migration ran already';
    END IF;
    IF NOT (SELECT rolsuper FROM pg_roles WHERE rolname = current_user) THEN
        RAISE EXCEPTION 'apply as a superuser: the function runs a program as the database server';
    END IF;
END $preflight$;

CREATE OR REPLACE FUNCTION public.evict_file_cache() RETURNS jsonb
LANGUAGE plpgsql SECURITY DEFINER SET search_path = pg_catalog, pg_temp AS $fn$
DECLARE
    dir text := current_setting('data_directory');
    t0 timestamptz := clock_timestamp();
    n integer;
BEGIN
    -- the directory is put into a shell command: only a plain absolute path is accepted
    IF dir !~ '^/[A-Za-z0-9_./-]+$' THEN
        RAISE EXCEPTION 'evict_file_cache: unexpected data directory';
    END IF;
    SELECT count(*) INTO n FROM pg_stat_activity
     WHERE backend_type = 'client backend' AND state = 'active' AND pid <> pg_backend_pid();
    IF n > 0 THEN
        RETURN jsonb_build_object('evicted', false, 'reason', 'busy_statements', 'count', n);
    END IF;
    SELECT count(*) INTO n FROM pg_stat_activity WHERE backend_type = 'autovacuum worker';
    IF n > 0 THEN
        RETURN jsonb_build_object('evicted', false, 'reason', 'autovacuum', 'count', n);
    END IF;
    SELECT count(DISTINCT l.pid) INTO n FROM pg_locks l JOIN pg_stat_activity a ON a.pid = l.pid
     WHERE l.locktype = 'advisory' AND l.granted AND NOT (l.objsubid = 2 AND l.classid = hashtext('only_copy')::oid)
       AND a.backend_type = 'client backend' AND l.pid <> pg_backend_pid();
    IF n > 0 THEN
        RETURN jsonb_build_object('evicted', false, 'reason', 'job', 'count', n);
    END IF;
    EXECUTE format('COPY (SELECT 1) TO PROGRAM %L',
        'find ' || dir || ' -type f -exec dd if={} iflag=nocache count=0 status=none '';'' 2>/dev/null; exit 0');
    RETURN jsonb_build_object('evicted', true, 'ms', round(extract(epoch FROM clock_timestamp() - t0) * 1000));
END
$fn$;

COMMENT ON FUNCTION public.evict_file_cache() IS
    'EXEC-PG-EVICT (UD206, ERRORS M660, M1592): drops the page cache of the data directory (posix_fadvise DONTNEED, no restart); '
    'refuses while another statement, an autovacuum worker or a declared job (advisory lock) runs; the lock class only_copy, '
    'held for life by an always-on service, is no job. Called by postgres-memory-cron; EXECUTE revoked from PUBLIC.';

DO $readback$
DECLARE
    f record;
BEGIN
    SELECT p.prosecdef, p.proconfig, pg_get_userbyid(p.proowner) AS owner,
           has_function_privilege('public', p.oid, 'EXECUTE') AS public_exec, p.prosrc LIKE '%only_copy%' AS leaves_out
      INTO f FROM pg_proc p WHERE p.oid = 'public.evict_file_cache()'::regprocedure;
    IF NOT f.prosecdef OR f.public_exec OR f.proconfig IS NULL OR NOT f.leaves_out THEN
        RAISE EXCEPTION 'readback: evict_file_cache() lost its rights or its new condition';
    END IF;
    RAISE NOTICE 'READBACK evict_file_cache owner=% security_definer=% public_execute=% only_copy=%', f.owner, f.prosecdef, f.public_exec, f.leaves_out;
END $readback$;
COMMIT;

-- Rollback (by hand, with the user's approval): run the CREATE FUNCTION of 20261212_050 as CREATE OR REPLACE.
