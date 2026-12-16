"""scripts/provision_terminal_logins.py on a real PostgreSQL (TERMINAL_TEST_POSTGRES_URL, a disposable server: roles are
server-wide, so the test creates and drops its own database and logins, and the two groups when another test's
migrations have not made them already; it is skipped on a server that already holds a terminal login).

EXEC-SYNC-15DES SY8 (the user 2026-12-16: "Pisah terminal-api sekarang, pekerja menyusul"): the live site's own
terminal-api signs in as terminal_api_live_login. ERRORS M797: the script compared a login's reach with a list kept in
the script, which the groups had outgrown (40 relations against 13), so every run was refused."""
import importlib.util
import os
import pathlib
import uuid

import pytest

psycopg = pytest.importorskip('psycopg')
from psycopg.conninfo import make_conninfo  # noqa: E402
ROOT = pathlib.Path(__file__).resolve().parents[3]
PASSWORD = 'p' * 40
GROUPS = ('terminal_runtime', 'terminal_market_reader')


def script():
    spec = importlib.util.spec_from_file_location('provision_terminal_logins', ROOT / 'scripts/provision_terminal_logins.py')
    module = importlib.util.module_from_spec(spec)
    spec.loader.exec_module(module)
    return module


@pytest.fixture
def database(monkeypatch):
    admin = os.environ.get('TERMINAL_TEST_POSTGRES_URL')
    if not admin:
        pytest.skip('TERMINAL_TEST_POSTGRES_URL is not set')
    module = script()
    name = f'provision_{uuid.uuid4().hex[:12]}'
    with psycopg.connect(admin, autocommit=True) as c:
        if c.execute('SELECT 1 FROM pg_roles WHERE rolname = ANY(%s)', (list(module.LOGINS),)).fetchone():
            pytest.skip('this server already holds a terminal login: not a disposable server')
        made = [g for g in GROUPS if not c.execute('SELECT 1 FROM pg_roles WHERE rolname=%s', (g,)).fetchone()]
        for group in made:
            c.execute(f'CREATE ROLE {group} NOLOGIN')
        c.execute(f'CREATE DATABASE {name}')
    url = make_conninfo(admin, dbname=name)
    try:
        with psycopg.connect(url, autocommit=True) as c:
            c.execute('CREATE SCHEMA terminal')
            c.execute('GRANT USAGE ON SCHEMA terminal TO terminal_runtime')
            c.execute('REVOKE ALL ON SCHEMA public FROM PUBLIC')
            c.execute('GRANT USAGE ON SCHEMA public TO terminal_market_reader')
            for schema, table in sorted(module.MARKET):
                c.execute(f'CREATE TABLE {schema}."{table}" (x int)')
                c.execute(f'GRANT SELECT ON {schema}."{table}" TO terminal_market_reader')
            for schema, table in sorted(module.TERMINAL):
                c.execute(f'CREATE TABLE {schema}."{table}" (x int)')
                c.execute(f'GRANT SELECT, INSERT, UPDATE, DELETE ON {schema}."{table}" TO terminal_runtime')
            c.execute('CREATE TABLE public.other (x int)')                  # granted to nobody
        monkeypatch.setenv('DATABASE_URL', url)
        yield module, url
    finally:
        with psycopg.connect(admin, autocommit=True) as c:
            c.execute(f'DROP DATABASE IF EXISTS {name} WITH (FORCE)')
            for role in (*module.LOGINS, *made):
                c.execute(f'DROP ROLE IF EXISTS {role}')


def roles_of(url):
    with psycopg.connect(url) as c:
        return {r[0]: (r[1], r[2]) for r in c.execute(
            "SELECT u.rolname, u.rolconnlimit, (SELECT array_agg(g.rolname ORDER BY g.rolname) FROM pg_auth_members m "
            "JOIN pg_roles g ON g.oid=m.roleid WHERE m.member=u.oid) FROM pg_roles u WHERE u.rolname LIKE 'terminal%%login'")}


def test_only_one_login_is_provisioned_and_it_reaches_what_its_groups_were_granted(database, monkeypatch, capsys):
    module, url = database
    for spec in module.LOGINS.values():
        monkeypatch.delenv(spec['env'], raising=False)
    with pytest.raises(RuntimeError, match='not a terminal login. Known: .*terminal_api_live_login'):
        module.main(['--only', 'postgres'])
    with pytest.raises(RuntimeError, match='strong TERMINAL_LIVE_DB_PASSWORD required'):
        module.main(['--only', 'terminal_api_live_login'])
    assert roles_of(url) == {}
    monkeypatch.setenv('TERMINAL_LIVE_DB_PASSWORD', PASSWORD)
    module.main(['--only', 'terminal_api_live_login'])                    # the other logins' passwords are not needed
    assert roles_of(url) == {'terminal_api_live_login': (20, sorted(GROUPS))}
    assert PASSWORD not in capsys.readouterr().out
    # the groups gain a relation with a later migration (the drift of M797): a second run still passes
    with psycopg.connect(url, autocommit=True) as c:
        c.execute('CREATE TABLE public.later (x int)')
        c.execute('GRANT SELECT ON public.later TO terminal_market_reader')
    module.main(['--only', 'terminal_api_live_login'])
    out = capsys.readouterr().out
    assert f'reaches exactly the {len(module.MARKET | module.TERMINAL) + 1} relations' in out and PASSWORD not in out
    # the login works with its password, with the service's settings, and reads no relation it was not granted
    live = make_conninfo(url, user='terminal_api_live_login', password=PASSWORD)
    with psycopg.connect(live) as c:
        assert c.execute('SHOW statement_timeout').fetchone()[0] == '10s'
        assert c.execute('SELECT count(*) FROM public.later').fetchone()[0] == 0
        with pytest.raises(psycopg.errors.InsufficientPrivilege):
            c.execute('SELECT 1 FROM public.other')


def test_a_grant_to_everyone_is_a_leak_and_rolls_the_run_back(database, monkeypatch):
    module, url = database
    monkeypatch.setenv('TERMINAL_LIVE_DB_PASSWORD', PASSWORD)
    with psycopg.connect(url, autocommit=True) as c:
        c.execute('GRANT USAGE ON SCHEMA public TO PUBLIC')
        c.execute('GRANT SELECT ON public.other TO PUBLIC')
    with pytest.raises(RuntimeError, match='reaches 1 relations its groups were not granted') as e:
        module.main(['--only', 'terminal_api_live_login'])
    assert PASSWORD not in str(e.value) and roles_of(url) == {}            # rolled back: no login left behind
    with psycopg.connect(url, autocommit=True) as c:
        c.execute('REVOKE SELECT ON public.other FROM PUBLIC')
        c.execute('REVOKE SELECT ON public."IDX_Stock_Universe" FROM terminal_market_reader')
    with pytest.raises(RuntimeError, match='misses 1 of its base relations'):
        module.main(['--only', 'terminal_api_live_login'])
    assert roles_of(url) == {}
