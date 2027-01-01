"""The gateway as it runs: a real server on a port, a real PostgreSQL with the repository's own migration and a login like ai_gateway_login, and a made-up indicator service that answers in the
real one's form (tests/fake_worker.py). AI_TRADER_TEST_POSTGRES_URL names a server where databases and roles may be made; without it the tests that need it are skipped."""
import os
import secrets
import socket
import sys
import threading
import time
from pathlib import Path

import pytest

sys.path.insert(0, str(Path(__file__).resolve().parents[1]))
sys.path.insert(0, str(Path(__file__).resolve().parent))
# one that changes rows of dev's AIs alone and refuses where they are not there (applied files are never edited). The next of its kind lets an empty database pass, as 20261231_140 does
ROWS_OF_DEV = {'20270101_100_ai_trader_five_rest.sql'}
MIGRATIONS = [m for m in sorted((Path(__file__).resolve().parents[3] / 'database' / 'migrations').glob('*_ai_trader_*.sql')) if m.name not in ROWS_OF_DEV]
KEYS = {f'claude-{n}': secrets.token_urlsafe(40) for n in ('1', 'point', 'weighs', 'extreme', 'least', 'proof', '2', 'lane', 'ten', 'rung', 'rules', 'close', 'signal', 'holds', 'report', 'order', 'session', 'steps', 'beside', 'keeps', 'finds', 'versions', 'seeks', 'angle')}


@pytest.fixture(scope='module')
def database():
    """one for each file of tests: 1,800 trades one file made up pushed another's one out of the 200 newest that read_cases reads (ERRORS M1702)"""
    admin = os.environ.get('AI_TRADER_TEST_POSTGRES_URL')
    if not admin:
        if os.environ.get('AI_TRADER_TEST_REQUIRE_POSTGRES'):
            pytest.fail('AI_TRADER_TEST_POSTGRES_URL is not set')
        pytest.skip('AI_TRADER_TEST_POSTGRES_URL is not set')
    import psycopg
    from psycopg.conninfo import conninfo_to_dict
    from urllib.parse import quote
    name, login, engine, password = f'ai_trader_{secrets.token_hex(4)}', f'gw_{secrets.token_hex(4)}', f'en_{secrets.token_hex(4)}', secrets.token_hex(16)
    with psycopg.connect(admin, autocommit=True) as c:
        c.execute(f'CREATE DATABASE {name}')
    p = conninfo_to_dict(admin)
    owner = f'postgresql://{quote(p.get("user", "postgres"))}:{quote(p.get("password", "x"))}@{p.get("host", "127.0.0.1")}:{p.get("port", 5432)}/{name}'
    with psycopg.connect(owner, autocommit=True) as c:
        for m in MIGRATIONS:
            c.execute(m.read_text())
        c.execute('ALTER TABLE ai_trader.account ALTER COLUMN must_extreme SET DEFAULT false, ALTER COLUMN must_statistician SET DEFAULT false, ALTER COLUMN must_prove SET DEFAULT false, ALTER COLUMN must_seek SET DEFAULT false')       # asked for where it is tested (test_an_extreme_..., test_the_statistician_...)
        c.execute(f"CREATE ROLE {login} LOGIN PASSWORD '{password}' IN ROLE ai_trader_runtime")
        c.execute(f"CREATE ROLE {engine} LOGIN PASSWORD '{password}' IN ROLE ai_trader_engine")
    at = f'{p.get("host", "127.0.0.1")}:{p.get("port", 5432)}/{name}'
    yield {'owner': owner, 'url': f'postgresql://{login}:{password}@{at}', 'engine': f'postgresql://{engine}:{password}@{at}'}
    with psycopg.connect(admin, autocommit=True) as c:
        c.execute(f'DROP DATABASE {name} WITH (FORCE)')
        for role in (login, engine, 'ai_trader_runtime', 'ai_trader_engine'):
            c.execute(f'DROP ROLE {role}')


def serve(app):
    import uvicorn
    with socket.socket() as s:
        s.bind(('127.0.0.1', 0))
        port = s.getsockname()[1]
    server = uvicorn.Server(uvicorn.Config(app, host='127.0.0.1', port=port, log_level='warning', proxy_headers=False))
    thread = threading.Thread(target=server.run, daemon=True)
    thread.start()
    for _ in range(200):
        if server.started:
            return f'http://127.0.0.1:{port}', lambda: (setattr(server, 'should_exit', True), thread.join(10))
        time.sleep(.02)
    raise RuntimeError('the server did not start')


@pytest.fixture(scope='session')
def fake():
    from fake_worker import FakeWorker
    return FakeWorker()


@pytest.fixture(scope='module')
def gateway(database, fake):
    from app import door
    from app.config import Settings
    from app.main import create_app
    from app.worker import Worker
    # the whole file asks as one trader within seconds; the pace itself is tested in test_checks.py
    with pytest.MonkeyPatch.context() as m:
        m.setattr(door, 'CALLS', 100_000)
        app = create_app(Settings(database['url'], 'http://127.0.0.1:1', 'w' * 32, tuple(KEYS.items())), worker=Worker('http://worker', 'w' * 32, transport=fake.transport, longest='4h'))
    url, stop = serve(app)
    yield url
    stop()
