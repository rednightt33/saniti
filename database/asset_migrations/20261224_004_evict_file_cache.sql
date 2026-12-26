-- EXEC-ASSET-DOOR UD562 A (the user 2026-12-24: "Lanjut dengan keduanya"): the page cache a load leaves behind, which Railway bills as
-- this Postgres's memory (1.89 GB of 2 GB the day of the backfill), dropped without a restart. The function is the IDX Postgres's own
-- (database/migrations/20261212_050_evict_file_cache.sql, EXEC-PG-EVICT), word for word: posix_fadvise(DONTNEED) on the data directory,
-- refused while another statement, an autovacuum worker or a session holding an advisory lock runs. The loader calls it after its steps
-- (apps/asset-price-loader/loader.py evict), as the owner; no other role may.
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
    'Drops the page cache of the data directory (no restart, data untouched); refuses while other work runs. Called by the asset loader after its steps.';
