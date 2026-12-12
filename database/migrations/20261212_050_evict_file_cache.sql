-- EXEC-PG-EVICT (UD206, ERRORS M657; the user 2026-12-12: "Go bangun opsi A, restart terjadwal dimatikan"): drop the
-- Linux page cache that a large read or write leaves behind, which Railway bills as Postgres memory, without a restart.
--
--   public.evict_file_cache() -> jsonb
--     Runs one fixed command as the server's own OS user: posix_fadvise(DONTNEED) on every file of the data directory
--     (GNU dd iflag=nocache count=0, file by file). The kernel drops the clean cached pages of those files at once; the
--     data on disk, the connections and Postgres's own memory (shared_buffers) are untouched, and a later read simply
--     reads the disk again. Dirty pages are skipped (the kernel writes them within seconds), so no `sync` is called: a
--     global sync waits for the whole shared host (82 s and 28 s in the dev test, M657 item 7a).
--     Refuses, and changes nothing, while the cache would only fill again or a job is in the middle of its work:
--       busy_statements  another client statement is running
--       autovacuum       an autovacuum worker is running (it re-read a freshly loaded table within 60 s, M657 item 7b)
--       job              another client session holds an advisory lock: a declared job (the publisher's
--                        terminal_publish_run, a loader's terminal_publish_write, a run_job.sh job's db_long_job)
--     Result: {"evicted": true, "ms": <elapsed>} or {"evicted": false, "reason": <code>, "count": <sessions>}.
--
-- Measured before (dev test services, 2026-12-12, RAILWAY_CHANGELOG): 1,907 MB -> 224 MB in 1.4 s through this same
-- command, called by a role without superuser; Postgres stayed up; the role itself was refused COPY TO PROGRAM.
-- Who calls it: postgres-memory-cron (scripts/restart_postgres.py, every 30 minutes when its guards pass), as the
-- superuser of its DATABASE_URL. EXECUTE is revoked from PUBLIC, so no other role can call it.
-- What it changes where: nothing until it is called; the beta and the live site read the same database and only become
-- slower on their next read of evicted data (a full read of 3.1 GB: 49 s against 31-40 s in the test).
--
-- Expand only: one new function. Refuses a second run. Forward-only; rollback block at the end.
BEGIN;
SET LOCAL lock_timeout = '5s';
SET LOCAL statement_timeout = '1min';
DO $preflight$
BEGIN
    IF to_regprocedure('public.evict_file_cache()') IS NOT NULL THEN
        RAISE EXCEPTION 'public.evict_file_cache() exists: this migration ran already';
    END IF;
    IF NOT (SELECT rolsuper FROM pg_roles WHERE rolname = current_user) THEN
        RAISE EXCEPTION 'apply as a superuser: the function runs a program as the database server';
    END IF;
END $preflight$;

CREATE FUNCTION public.evict_file_cache() RETURNS jsonb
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
     WHERE l.locktype = 'advisory' AND l.granted AND a.backend_type = 'client backend' AND l.pid <> pg_backend_pid();
    IF n > 0 THEN
        RETURN jsonb_build_object('evicted', false, 'reason', 'job', 'count', n);
    END IF;
    EXECUTE format('COPY (SELECT 1) TO PROGRAM %L',
        'find ' || dir || ' -type f -exec dd if={} iflag=nocache count=0 status=none '';'' 2>/dev/null; exit 0');
    RETURN jsonb_build_object('evicted', true, 'ms', round(extract(epoch FROM clock_timestamp() - t0) * 1000));
END
$fn$;

REVOKE ALL ON FUNCTION public.evict_file_cache() FROM PUBLIC;
COMMENT ON FUNCTION public.evict_file_cache() IS
    'EXEC-PG-EVICT (UD206, ERRORS M657): drops the page cache of the data directory (posix_fadvise DONTNEED, no restart); '
    'refuses while another statement, an autovacuum worker or a declared job (advisory lock) runs. '
    'Called by postgres-memory-cron; EXECUTE revoked from PUBLIC.';

DO $readback$
DECLARE
    f record;
BEGIN
    SELECT p.prosecdef, p.proconfig, pg_get_userbyid(p.proowner) AS owner,
           has_function_privilege('public', p.oid, 'EXECUTE') AS public_exec
      INTO f FROM pg_proc p WHERE p.oid = 'public.evict_file_cache()'::regprocedure;
    IF NOT f.prosecdef OR f.public_exec OR f.proconfig IS NULL THEN
        RAISE EXCEPTION 'readback: evict_file_cache() is not SECURITY DEFINER with a fixed search_path and no PUBLIC execute';
    END IF;
    RAISE NOTICE 'READBACK evict_file_cache owner=% security_definer=% public_execute=%', f.owner, f.prosecdef, f.public_exec;
END $readback$;
COMMIT;

-- Rollback (by hand, with the user's approval):
--   DROP FUNCTION public.evict_file_cache();
