"""ERRORS M662 (EXEC-WAKE-FIXES, the user 2026-12-13: "(b) coba ulang ±3 menit di setiap pengirim"): every one-shot
sender to telegram-monitor tries again over about 3 minutes, with one schedule. telegram-monitor sleeps when idle and a
request can be lost while it wakes; a sender added later is caught here (it must join SENDERS or say why not)."""
import ast
import pathlib

ROOT = pathlib.Path(__file__).resolve().parents[2]
SCHEDULE = (2, 4, 8, 15, 30, 60, 60)

# a run that sends once and ends: it waits out telegram-monitor's wake with NOTIFY_RETRY_DELAYS
SENDERS = (
    'apps/terminal-publisher/publisher.py',
    'apps/idx-price-cron/price_update.py',              # also the intraday job's monitoring notice (pu.)
    'apps/idx-price-cron/intraday_update.py',           # the publish request
    'apps/fixed-income-price-cron/fixed_income_update.py',
    'apps/stockbit-updater/updater.py',
    'scripts/restart_postgres.py',
    'apps/asset-price-loader/daily.py',
    'apps/asset-publisher/publisher.py',
    'apps/asset-redis-worker/worker.py',                # long-running, but each notice is sent once
    'apps/idx-redis-worker/idx_redis_worker.py',        # the same
    'apps/asset-derivative-feed/worker.py',             # the same
)
# readers of TELEGRAM_NOTIFY_URL that do not send once and end, with the reason the schedule does not apply
EXEMPT = {
    'apps/feature-04-worker/worker.py': 'an outbox in Postgres: a failed notice is tried again every 2 minutes until sent',
    'apps/market-sql-governor/app/queue_alarm.py': 'a long-running queue: a failed alarm is tried on its next pass',
    'apps/market-audit-store/app/queue_alarm.py': 'a long-running queue: a failed alarm is tried on its next pass',
    'apps/market-python-sandbox/app/queue_alarm.py': 'a long-running queue: a failed alarm is tried on its next pass',
    'apps/edge-bff/app/config.py': 'a setting only',
    'apps/edge-bff/app/admin.py': 'shows whether the setting is present',
}


def schedule_of(path):
    tree = ast.parse((ROOT / path).read_text())
    for node in tree.body:
        if isinstance(node, ast.Assign) and any(getattr(t, 'id', None) == 'NOTIFY_RETRY_DELAYS' for t in node.targets):
            return ast.literal_eval(node.value)
    return None


def test_every_sender_has_the_one_schedule_and_uses_it():
    assert 170 <= sum(SCHEDULE) <= 190, 'about 3 minutes'
    for path in SENDERS:
        assert schedule_of(path) == SCHEDULE, f'{path}: NOTIFY_RETRY_DELAYS must be {SCHEDULE}'
        text = (ROOT / path).read_text()
        assert 'NOTIFY_RETRY_DELAYS[' in text, f'{path}: the loop must wait NOTIFY_RETRY_DELAYS between tries'
        assert 'TELEGRAM_NOTIFY_ATTEMPTS' not in text, f'{path}: the number of tries comes from the schedule'


def test_every_reader_of_the_notify_url_is_a_sender_or_says_why_not():
    found = set()
    for pattern in ('apps/**/*.py', 'scripts/**/*.py'):
        for p in ROOT.glob(pattern):
            rel = p.relative_to(ROOT).as_posix()
            if '/tests/' in rel or p.name.startswith('test_') or '/node_modules/' in rel or '/.venv' in rel:
                continue
            if 'TELEGRAM_NOTIFY_URL' in p.read_text(errors='ignore'):
                found.add(rel)
    unknown = found - set(SENDERS) - set(EXEMPT)
    assert not unknown, f'new senders to telegram-monitor: add them to SENDERS with NOTIFY_RETRY_DELAYS, or to EXEMPT with the reason: {sorted(unknown)}'
    assert set(SENDERS) <= found and set(EXEMPT) <= found, 'a listed file no longer reads TELEGRAM_NOTIFY_URL: drop it'


def test_a_sender_waits_the_schedule_and_stops_after_it(monkeypatch):
    """restart_postgres.notify as the example of the loop: a wake that answers on the last try is still reached."""
    import importlib.util
    import json
    spec = importlib.util.spec_from_file_location('restart_postgres_m662', ROOT / 'scripts/restart_postgres.py')
    rp = importlib.util.module_from_spec(spec)
    spec.loader.exec_module(rp)
    slept, calls = [], []

    class Answer:
        def read(self):
            return json.dumps({'status': 'sent'}).encode()

    def urlopen(req, timeout):
        calls.append(timeout)
        if len(calls) <= len(SCHEDULE):
            raise TimeoutError('asleep')
        return Answer()
    monkeypatch.setenv('TELEGRAM_NOTIFY_URL', 'http://monitor.invalid/notify')
    monkeypatch.setenv('TELEGRAM_NOTIFY_SECRET', 'x')
    monkeypatch.setattr(rp.urllib.request, 'urlopen', urlopen)
    monkeypatch.setattr(rp.time, 'sleep', slept.append)
    assert rp.notify('cron', 'r1', 'evicted', {'mode': 'apply'}) == 'sent'
    assert tuple(slept) == SCHEDULE and len(calls) == len(SCHEDULE) + 1
    slept.clear(); calls.clear()
    monkeypatch.setattr(rp.urllib.request, 'urlopen', lambda req, timeout: (_ for _ in ()).throw(TimeoutError('asleep')))
    assert rp.notify('cron', 'r1', 'evicted', {'mode': 'apply'}) == 'failed'
    assert tuple(slept) == SCHEDULE, 'no wait after the last try'
