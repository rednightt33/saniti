"""Run job.py while declaring it to the database (EXEC-PG-EVICT, ERRORS M443; the user 2026-12-12: "Should take into
M443 to ensure that restart tidak beririsan dengan trigger masalah M443").

A long job is idle for seconds between its statements, so a guard that only counts running statements cannot see it
(M443). Every run_job.sh job therefore declares itself: this wrapper opens one separate connection that holds the shared
advisory lock `db_long_job` for as long as job.py runs. postgres-memory-cron (scripts/restart_postgres.py) neither
restarts Postgres nor drops its cache while any client session holds an advisory lock, and public.evict_file_cache()
refuses too. The lock is shared, so jobs never wait on each other; it goes with the connection, so a job that crashes
or is stopped never leaves it behind.

No DATABASE_URL, or a connection that fails: the job still runs, and the line JOB_NOT_DECLARED says it was not declared.
The job's exit code is returned unchanged (the image's wrapper prints JOB_EXIT after it, ERRORS M322).
"""
import os
import subprocess
import sys

LOCK = 'db_long_job'


def declare(url):
    """A connection holding the shared lock, or None (the reason printed)."""
    if not url:
        print('JOB_NOT_DECLARED no DATABASE_URL', flush=True)
        return None
    try:
        import psycopg
        conn = psycopg.connect(url, autocommit=True, connect_timeout=30, application_name='run_job declared')
        conn.execute('SELECT pg_advisory_lock_shared(hashtext(%s))', (LOCK,))
    except Exception as e:                           # noqa: BLE001  (the job runs anyway)
        print(f'JOB_NOT_DECLARED {type(e).__name__}', flush=True)
        return None
    print(f'JOB_DECLARED {LOCK}', flush=True)
    return conn


def main(argv=None):
    cmd = argv or [sys.executable, '-u', 'job.py']
    conn = declare(os.environ.get('DATABASE_URL'))
    try:
        return subprocess.call(cmd)
    finally:
        if conn is not None:
            try:
                conn.close()                         # the lock goes with the connection
            except Exception:                        # noqa: BLE001
                pass


if __name__ == '__main__':
    raise SystemExit(main(sys.argv[1:] or None))
