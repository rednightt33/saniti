"""stockbit-updater (EXEC-STOCKBIT-UPDATER, user go 2026-10-25): one round per run.

Since EXEC-STOCKBIT-CRON (user 2026-11-09) the service is a Railway cron job: a deploy (code, a variable, a platform
restore) does not run it; a round runs on the schedule or when the user presses Run Now, after replacing
STOCKBIT_TOKEN. Restart policy NEVER is set on the service instance (.railway/railway.ts, ERRORS M416).

The user replaces the Railway variable STOCKBIT_TOKEN and deploys (decision K2 A); this process then
1. checks the token's expiry (the JWT `exp`, never printed),
2. loads the IDX_Broker_Summary dates the data says are missing (broker_import.py),
2b. adds the trade flow (buy and sell) of the dates its table lacks (trade_flow_day.py, EXEC-STOCKBIT-FLOW F4); a failure of
   this step is a warning in broker.trade_flow, the round stays SUCCESS (as 4b),
3. refreshes Feature 05 -> 02 -> 03, 05 -> 06 and the INDEX tables for every date that changed (refresh.py),
4. reloads the Stockbit corporate actions, insider movements and idx_event_annotation (K4,
   apps/stockbit-event-annotation/job.py, its own full pull and reconciliation),
4b. reloads the stock groups and indices the user chose (stock_lists.py, EXEC-STOCK-CATALOG); a failure of this step is
   a warning in the stock_lists column, the round stays SUCCESS (decision D2);
   4 and 4b ask other Stockbit endpoints and read no broker row, so they run beside 2 and 3 from the round's start
   (SideSteps, EXEC-STOCKBIT-DAILY-SPEED P2) and the round waits for them before 4c,
4c. recalculates the Radar tables (Feature 07, refresh.refresh_radar, EXEC-RADAR) of the tickers and dates the data
   says are stale; a failure of this step is a warning in features.radar, the round stays SUCCESS (as 4b),
5. refreshes Database_Table_Status and records the round in Monitoring_Stockbit_Update, then asks telegram-monitor
   to send the summary (K5),
and exits. Restart policy NEVER: a failed round is not retried with the same token.

UPDATER_MODE=VERIFY with UPDATER_VERIFY_DATE fetches one stored date and compares it with the table, writing nothing
but the monitoring row. UPDATER_MODE=CHECK calls no Stockbit endpoint and writes nothing: it reports the volume, the
checkpoint, the database and the token's expiry (`check`). A secret is never printed.
"""
from __future__ import annotations

import base64
import json
import os
import signal
import subprocess
import sys
import tempfile
import threading
import time
import traceback
import uuid
from datetime import datetime, timezone
from pathlib import Path
from urllib.error import HTTPError, URLError
from urllib.request import Request, urlopen

import psycopg
from psycopg.types.json import Jsonb

sys.path[:0] = ['/app/updater', '/app/scripts']
import broker_import  # noqa: E402
import refresh  # noqa: E402
import stock_lists  # noqa: E402
import trade_flow_day  # noqa: E402

MONITOR = 'public."Monitoring_Stockbit_Update"'
EVENTS_JOB = Path('/app/events/job.py')
EVENTS_TIMEOUT = 3 * 3600
# ERRORS M413: a RUNNING row is a claim that a round is working; terminal-publisher waits while one is fresh. The round
# stamps updated_at every HEARTBEAT_SECONDS from a connection of its own (the steps run up to an hour between their own
# records), so a round whose process died stops stamping and its row goes stale within minutes. The end of a round is
# written on a new connection when the round's own died (Postgres restarted or killed for memory), retried while
# Postgres recovers, and telegram-monitor is always asked to send the summary.
HEARTBEAT_SECONDS = 60
HEARTBEAT_SQL = f"UPDATE {MONITOR} SET updated_at = now() WHERE execution_id = %s AND status = 'RUNNING'"
FINISH_WAITS = (10, 20, 40, 60, 60, 60)
# PLAN/EXEC STOCKBIT-CRON (user 2026-11-09): the service is a cron job, a round starts only by its schedule or Run Now,
# and Railway does not stop a Run Now while another round runs. A round refuses to start while another round's
# heartbeat is younger than LIVE_ROUND_MINUTES (terminal-publisher's ROUND_STALE_MINUTES).
LIVE_ROUND_MINUTES = 10
LIVE_ROUND_SQL = (f"SELECT execution_id::text FROM {MONITOR} WHERE status = 'RUNNING' "
                  "AND updated_at > now() - make_interval(mins => %s)")


class Stopped(Exception):
    """SIGTERM: Railway stops the deployment (a redeploy, a removal, a usage limit)."""


def emit(event: str, **fields) -> None:
    print(json.dumps({'time': datetime.now(timezone.utc).isoformat(), 'event': event, **fields}, default=str),
          flush=True)


def token_expiry(token: str) -> datetime:
    token = token.strip()
    if token.lower().startswith('bearer '):
        token = token[7:].strip()
    parts = token.split('.')
    if len(parts) != 3:
        raise ValueError('STOCKBIT_TOKEN is not a JWT')
    payload = parts[1] + '=' * (-len(parts[1]) % 4)
    return datetime.fromtimestamp(json.loads(base64.urlsafe_b64decode(payload))['exp'], timezone.utc)


def record(pg, execution_id: str, **fields) -> None:
    sets = ', '.join(f'{k} = %({k})s' for k in fields)
    pg.execute(f'UPDATE {MONITOR} SET {sets}, updated_at = now() WHERE execution_id = %(id)s',
               {**{k: Jsonb(v) if isinstance(v, (dict, list)) else v for k, v in fields.items()}, 'id': execution_id})


def connect(purpose: str = 'stockbit-updater', timeout_ms: int = 900000):
    return psycopg.connect(os.environ['DATABASE_URL'], autocommit=True, connect_timeout=30, application_name=purpose,
                           options=f'-c statement_timeout={timeout_ms}')


class Heartbeat:
    """Stamps the RUNNING row's updated_at every `every` seconds while the round lives (ERRORS M413). Its own
    connection, opened again after a failure, so a Postgres restart costs at most a few missed beats."""

    def __init__(self, execution_id: str, open_conn, every: float = HEARTBEAT_SECONDS):
        self.execution_id, self.open_conn, self.every = execution_id, open_conn, every
        self.done = threading.Event()
        self.thread = threading.Thread(target=self._run, name='heartbeat', daemon=True)

    def start(self) -> 'Heartbeat':
        self.thread.start()
        return self

    def stop(self) -> None:
        self.done.set()
        self.thread.join(timeout=10)

    def _run(self) -> None:
        conn = None
        while not self.done.wait(self.every):
            try:
                if conn is None or conn.closed:
                    conn = self.open_conn()
                conn.execute(HEARTBEAT_SQL, (self.execution_id,))
            except Exception as exc:  # noqa: BLE001 - a missed beat is logged; the next one reconnects
                emit('heartbeat_failed', error=type(exc).__name__)
                conn = _close(conn)
        _close(conn)


def _close(conn) -> None:
    try:
        if conn is not None:
            conn.close()
    except Exception:  # noqa: BLE001 - closing a dead connection
        pass


def finish(pg, execution_id: str, open_conn, sleep=time.sleep, **fields) -> bool:
    """Writes the round's end. When the round's connection is dead, on a new one, retried over FINISH_WAITS while
    Postgres recovers (ERRORS M413). False when every try failed; the caller still notifies."""
    try:
        record(pg, execution_id, **fields)
        return True
    except Exception as exc:  # noqa: BLE001
        emit('finish_retry', attempt=0, error=type(exc).__name__)
    for attempt, wait in enumerate(FINISH_WAITS, 1):
        try:
            conn = open_conn()
            try:
                record(conn, execution_id, **fields)
            finally:
                _close(conn)
            return True
        except Exception as exc:  # noqa: BLE001
            emit('finish_retry', attempt=attempt, error=type(exc).__name__)
            sleep(wait)
    return False


def _on_sigterm(signum, frame):
    raise Stopped('Round dihentikan: Railway menghentikan deployment (redeploy, dihapus atau batas pemakaian)')


def check(state: Path, token: str, open_conn) -> dict:
    """UPDATER_MODE=CHECK: what a round needs, without calling Stockbit and without writing data: the volume at
    STATE_DIR mounted and writable, the checkpoint readable, the database answering, the token's expiry. Prints one
    `check` line; ok is False when the volume or the database fails."""
    out = {'state_dir': str(state), 'mounted': os.path.ismount(state)}
    try:
        probe = state / '.check_probe'
        probe.write_text(datetime.now(timezone.utc).isoformat())
        out['writable'] = probe.read_text() != ''
        probe.unlink()
    except OSError as exc:
        out['writable'], out['volume_error'] = False, type(exc).__name__
    checkpoint = state / 'checkpoint.sqlite'
    out['checkpoint_exists'] = checkpoint.exists()
    if checkpoint.exists():
        import sqlite3
        with sqlite3.connect(f'file:{checkpoint}?mode=ro', uri=True) as db:
            out['checkpoint_rows'], out['checkpoint_last_day'] = db.execute(
                'SELECT count(*), max(day) FROM fetched').fetchone()
    out['before_files'] = len(list(state.glob('before_*.json.gz')))
    out['issue_files'] = len(list(state.glob('issues_*.json')))
    out['raw_days'] = len([d for d in (state / 'raw').iterdir() if d.is_dir()]) if (state / 'raw').is_dir() else 0
    try:
        conn = open_conn()
        try:
            out['live_rounds'] = len(conn.execute(LIVE_ROUND_SQL, (LIVE_ROUND_MINUTES,)).fetchall())
            out['database'] = True
        finally:
            _close(conn)
    except Exception as exc:  # noqa: BLE001
        out['database'], out['database_error'] = False, type(exc).__name__
    try:
        expires = token_expiry(token)
        out['token_expires_at'], out['token_valid'] = expires.isoformat(), expires > datetime.now(timezone.utc)
    except Exception as exc:  # noqa: BLE001 - the token is never printed
        out['token_valid'], out['token_error'] = False, type(exc).__name__
    out['ok'] = bool(out['mounted'] and out['writable'] and out['database'])
    emit('check', **out)
    return out


def run_events(token: str, started=None) -> dict:
    """The event loader's own job (full pull + reconcile + refresh_idx_event_annotation, one transaction). started(proc)
    receives the subprocess at once, so a stopped round can terminate it (SideSteps.stop; its transaction rolls back)."""
    with tempfile.TemporaryDirectory() as work:
        Path(work, 'params.json').write_text(json.dumps({'mode': 'APPLY'}))
        env = {**os.environ, 'STOCKBIT_TOKEN': token, 'PYTHONPATH': '/app/events'}
        proc = subprocess.Popen([sys.executable, '-u', str(EVENTS_JOB)], cwd=work, env=env, stdout=subprocess.PIPE,
                                stderr=subprocess.PIPE, text=True)
        if started is not None:
            started(proc)
        try:
            stdout, stderr = proc.communicate(timeout=EVENTS_TIMEOUT)
        except subprocess.TimeoutExpired:
            proc.kill()
            proc.communicate()
            raise RuntimeError(f'Event load took longer than {EVENTS_TIMEOUT // 3600} hours') from None
    keep = {}
    for line in (stdout or '').splitlines():
        if line.startswith(('OUT ', 'ERR ')):
            print(line, flush=True)
            item = json.loads(line[4:])
            if item.get('q') in ('reconcile_corporate_action', 'reconcile_insider', 'refresh_annotation', 'committed'):
                keep[item['q']] = {k: v for k, v in item.items() if k != 'q'}
            if line.startswith('ERR '):
                keep.setdefault('errors', []).append(item)
    if proc.returncode != 0 or 'committed' not in keep:
        tail = (stderr or '')[-1500:]
        raise RuntimeError(f'Event load failed (exit {proc.returncode}): {keep.get("errors") or tail}')
    return keep


class SideSteps:
    """EXEC-STOCKBIT-DAILY-SPEED P2 (the user 2026-12-15: "Langkah event dan daftar saham jalan bersamaan dengan langkah
    hitung"): the event load (4) and the stock lists (4b) ask other Stockbit endpoints than the broker fetch and read no
    broker row, so they run in one thread beside the broker fetch and the Feature and INDEX steps from the round's start.
    Measured 2026-12-15 with one token: the broker fetch and the event pulls together gave no empty answer and no
    slowdown. The Radar (4c) reads the round's events, so the round waits for them (join) before it; only the main
    thread writes the monitoring row. The stock lists use a connection of their own. A failed or stopped round stops
    them (stop): the event load's subprocess is terminated, so its one transaction rolls back, as when it never ran."""

    def __init__(self, token: str, execution_id: str, open_conn=None):
        self.token, self.execution_id = token, execution_id
        self.open_conn = open_conn or (lambda: connect('stockbit-updater-lists'))
        self.events = self.events_error = self.lists = self.proc = None
        self.seconds: dict = {}
        self.stopped = self.joined = False
        self.thread = threading.Thread(target=self._run, name='stockbit-side-steps', daemon=True)

    def start(self) -> 'SideSteps':
        emit('side_steps_started')
        self.thread.start()
        return self

    def _started(self, proc) -> None:
        self.proc = proc
        if self.stopped:
            proc.terminate()

    def _run(self) -> None:
        t0 = time.monotonic()
        try:
            self.events = run_events(self.token, started=self._started)
        except BaseException as exc:  # noqa: BLE001 - raised again by join() in the main thread
            self.events_error = exc
        self.seconds['events'] = round(time.monotonic() - t0, 1)
        if self.stopped:
            return
        t1, conn = time.monotonic(), None
        try:
            conn = self.open_conn()
            self.lists = stock_lists.run(conn, self.token, self.execution_id, emit)
        except Exception as exc:  # noqa: BLE001 - a warning of the round (decision D2), as stock_lists.run's own
            self.lists = {'failed': f'{type(exc).__name__}: {exc}'[:400]}
            emit('stock_lists_failed', error=self.lists['failed'])
        finally:
            if conn is not None:
                _close(conn)
        self.seconds['stock_lists'] = round(time.monotonic() - t1, 1)

    def join(self) -> tuple[dict, dict]:
        """(events, stock lists) once both ended; the event load's failure is raised here, failing the round as before."""
        self.thread.join()
        self.joined = True
        emit('side_steps_joined', seconds=self.seconds)
        if self.events_error is not None:
            raise self.events_error
        return self.events, self.lists

    def stop(self) -> None:
        self.stopped = True
        proc = self.proc
        if proc is not None and proc.poll() is None:
            proc.terminate()
            try:
                proc.wait(timeout=30)
            except subprocess.TimeoutExpired:
                proc.kill()
        emit('side_steps_stopped')


def refresh_table_status() -> int:
    import sync_database_schema as s
    with psycopg.connect(os.environ['DATABASE_URL']) as db:
        s.ensure_status_table(db, 'public')
        names = s.table_names(db, 'public')
        s.refresh_status(db, 'public', names, datetime.now(timezone.utc).replace(microsecond=0))
        db.commit()
    return len(names)


# ERRORS M662 (EXEC-WAKE-FIXES, the user 2026-12-13: "(b) coba ulang ±3 menit di setiap pengirim"): telegram-monitor
# sleeps when idle and a request can be lost while it wakes; the waits between tries cover about 3 minutes (179 s), the
# same in every sender (scripts/tests/test_notify_retry.py). telegram-monitor keeps each execution_id once, so a try
# that reached it before its answer was lost is not sent twice.
NOTIFY_RETRY_DELAYS = (2, 4, 8, 15, 30, 60, 60)


def notify(execution_id: str) -> None:
    url, secret = os.environ.get('TELEGRAM_NOTIFY_URL', '').strip(), os.environ.get('TELEGRAM_NOTIFY_SECRET', '').strip()
    if not url or not secret:
        emit('telegram_notify_skipped', reason='not_configured')
        return
    body = json.dumps({'source_table': 'Monitoring_Stockbit_Update', 'execution_id': execution_id}).encode()
    for attempt in range(1, len(NOTIFY_RETRY_DELAYS) + 2):
        try:
            req = Request(url, data=body, method='POST',
                          headers={'Content-Type': 'application/json', 'X-Notify-Secret': secret})
            with urlopen(req, timeout=20) as resp:
                emit('telegram_notify_accepted', attempt=attempt, status=resp.status)
                return
        except HTTPError as exc:
            emit('telegram_notify_failed', attempt=attempt, status=exc.code)
            if 400 <= exc.code < 500 and exc.code not in (408, 429):
                return
        except (URLError, TimeoutError, OSError) as exc:
            emit('telegram_notify_failed', attempt=attempt, error=type(exc).__name__)
        if attempt > len(NOTIFY_RETRY_DELAYS):
            return
        time.sleep(NOTIFY_RETRY_DELAYS[attempt - 1])


def main() -> int:
    mode = os.environ.get('UPDATER_MODE', 'APPLY').upper()
    verify_date = os.environ.get('UPDATER_VERIFY_DATE', '').strip() or None
    state = Path(os.environ.get('STATE_DIR', '/data'))
    retention = int(os.environ.get('RAW_RETENTION_DAYS', '3'))
    workers = int(os.environ.get('UPDATER_WORKERS', '6'))
    token = os.environ.get('STOCKBIT_TOKEN', '')
    if mode == 'CHECK':
        return 0 if check(state, token, lambda: connect('stockbit-updater-check', 30000))['ok'] else 1
    execution_id = str(uuid.uuid4())
    pg = connect()
    live = [r[0] for r in pg.execute(LIVE_ROUND_SQL, (LIVE_ROUND_MINUTES,)).fetchall()]
    if live:
        emit('round_refused', reason='another round is running', running=live)
        _close(pg)
        return 0
    pg.execute(f"""INSERT INTO {MONITOR} (execution_id, mode, status, started_at, deployment_id)
                   VALUES (%s, %s, 'RUNNING', now(), %s)""",
               (execution_id, mode, os.environ.get('RAILWAY_DEPLOYMENT_ID')))
    emit('round_started', execution_id=execution_id, mode=mode)
    signal.signal(signal.SIGTERM, _on_sigterm)
    beat = Heartbeat(execution_id, lambda: connect('stockbit-updater-heartbeat', 30000)).start()
    status, error, steps, side = 'SUCCESS', None, {}, None
    try:
        expires = token_expiry(token)
        record(pg, execution_id, token_expires_at=expires)
        if expires <= datetime.now(timezone.utc):
            raise RuntimeError(f'Token Stockbit kedaluwarsa sejak {expires:%Y-%m-%d %H:%M} UTC; ganti STOCKBIT_TOKEN lalu Deploy')
        loader = broker_import.BrokerImport(pg, token, state, workers, emit, retention)
        if mode == 'VERIFY':
            if not verify_date:
                raise ValueError('UPDATER_MODE=VERIFY needs UPDATER_VERIFY_DATE')
            steps['broker'] = loader.run(verify_date)
            v = steps['broker']['verify']
            if v['missing_in_fetch'] or v['new_in_fetch'] or v['different']:
                status = 'FAILED'
                error = 'VERIFY: data Stockbit berbeda dengan tabel'
            record(pg, execution_id, broker=steps['broker'])
        else:
            side = SideSteps(token, execution_id).start()
            steps['broker'] = loader.run()
            record(pg, execution_id, broker=steps['broker'], broker_dates=steps['broker']['dates'],
                   broker_rows=steps['broker']['rows'])
            # EXEC-STOCKBIT-FLOW F4 (UD640): the trade flow of the dates just loaded, about 3 seconds a date. A failure is a
            # warning of the round, as the Radar's: the next round asks the date again. Kept in `broker`.
            try:
                steps['trade_flow'] = trade_flow_day.run(pg, lambda path: loader.fetch.get_json(path)[0], emit)
            except Exception as exc:  # noqa: BLE001 - recorded and sent as a warning; the round's data steps go on
                steps['trade_flow'] = {'error': f'{type(exc).__name__}: {exc}'[:400]}
                emit('trade_flow_step_failed', error=steps['trade_flow']['error'])
            record(pg, execution_id, broker={**steps['broker'], 'trade_flow': steps['trade_flow']})
            steps['features'] = refresh.refresh_broker_features(emit)
            record(pg, execution_id, features=steps['features'])
            if refresh.index_needed(bool(steps['features']['changed_dates'])):
                steps['index'] = refresh.refresh_index(emit)
                # EXEC-INDEX-GROUP-HISTORY stage 8: the other indexes, sectors and groups after IHSG. A failure is a
                # warning of the round, as the Radar's (decision D2): IHSG is stored, and the next round continues each
                # entity from its newest stored row
                try:
                    steps['index']['entities'] = refresh.refresh_index_entities(emit)
                except Exception as exc:  # noqa: BLE001 - recorded and sent as a warning; the round's data steps go on
                    steps['index']['entities'] = {'failed': f'{type(exc).__name__}: {exc}'[:400]}
                    emit('index_entities_failed', error=steps['index']['entities']['failed'])
            else:
                steps['index'] = {'skipped': 'no changed broker date and no newer IHSG price'}
            record(pg, execution_id, index_result=steps['index'])
            steps['events'], steps['stock_lists'] = side.join()     # ran beside the steps above (SideSteps)
            record(pg, execution_id, events=steps['events'])
            record(pg, execution_id, stock_lists=steps['stock_lists'])
            # EXEC-RADAR R2: last of the data steps, so the round's events are in its outlier notes; kept in `features`.
            # A failure is a warning of the round, as the stock lists' (decision D2; QA 2026-11-14): the round stays
            # SUCCESS so the publisher still reads its changed dates, and the next round redoes what the data says is
            # stale (refresh_radar derives it from the tables)
            ca = (steps['events'] or {}).get('reconcile_corporate_action') or {}
            try:
                steps['radar'] = refresh.refresh_radar(emit, events_changed=any(ca.get(k) for k in ('new', 'changed', 'removed')))
            except Exception as exc:  # noqa: BLE001 - recorded and sent as a warning; the round's data steps are done
                steps['radar'] = {'failed': f'{type(exc).__name__}: {exc}'[:400]}
                emit('radar_failed', error=steps['radar']['failed'])
            record(pg, execution_id, features={**steps['features'], 'radar': steps['radar']})
            steps['table_status'] = {'tables': refresh_table_status()}
    except Exception as exc:  # noqa: BLE001 - every failure ends the round with a recorded, notified status
        status, error = 'FAILED', f'{type(exc).__name__}: {exc}'[:2000]
        emit('round_failed', error=error, trace=traceback.format_exc()[-3000:])
    finally:
        signal.signal(signal.SIGTERM, signal.SIG_IGN)     # the end is written and sent before Railway's SIGKILL
        if side is not None and not side.joined:
            side.stop()                                     # a failed or stopped round: the event load rolls back
        beat.stop()
    try:
        recorded = finish(pg, execution_id, lambda: connect('stockbit-updater', 30000), status=status,
                          last_error=error, finished_at=datetime.now(timezone.utc))
        emit('round_finished', execution_id=execution_id, status=status, steps=list(steps), recorded=recorded)
    finally:
        _close(pg)
        notify(execution_id)
    return 0 if status == 'SUCCESS' else 1


if __name__ == '__main__':
    sys.exit(main())
