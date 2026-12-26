"""ERRORS M1172 (the user 2026-12-26: "Hilangkan jeda itu"): a grant's commit does not wait for the database's disk, everything
that changes an account does."""
import os

import pytest

from app.main import API
from test_api import env, sign_in, until  # noqa: F401 - the fixture


def test_a_grant_does_not_wait_for_the_disk_and_an_account_change_does(env):  # noqa: F811
    client, store, *_ = env
    store.waited.clear()
    assert sign_in(client).status_code == 200
    assert store.waited and all(store.waited), 'a sign-in is kept before it is answered'
    store.waited.clear()
    before = len(store.access)
    assert client.post(f'{API}/bundle', json={'ticker': 'BBCA', 'datasets': ['price']}).status_code == 200
    assert len(store.access) == before + 1 and store.recorded == [False]
    store.history_rows = [{'d': '2019-01-02', 'o': 1.0, 'h': 2.0, 'l': 0.5, 'c': 1.5, 'v': 10.0}]
    assert client.get(f'{API}/history/price', params={'ticker': 'BBCA', 'from': '2019-01-01', 'to': '2019-12-31'}).status_code == 200
    assert store.access[-1]['kind'] == 'history_price' and store.recorded == [False, False]
    assert until(lambda: getattr(store, 'pruned', None) == 90)
    store.waited.clear()
    assert client.post(f'{API}/auth/sign-out').status_code in (200, 204)
    assert store.waited and all(store.waited)


def test_only_the_transaction_that_asks_for_it_and_its_rows_are_there_at_once():
    """On a real server: the setting ends with the transaction (the pool's next user waits again), and what was committed is
    seen by another connection at once, so a quota counts it."""
    url = os.environ.get('TERMINAL_TEST_POSTGRES_URL')
    if not url:
        pytest.skip('TERMINAL_TEST_POSTGRES_URL is not set')
    import psycopg

    from app.store import Store
    store = Store(url, max_size=1)
    store.open()
    said = lambda c: c.execute('SHOW synchronous_commit').fetchone()['synchronous_commit']
    try:
        with store.tx() as c:
            c.execute('CREATE TABLE IF NOT EXISTS public.grant_commit_try (n int)')
            assert said(c) == 'on'
        with store.tx(records=True) as c:
            assert said(c) == 'off'
            c.execute('INSERT INTO public.grant_commit_try VALUES (1)')
        with psycopg.connect(url) as other:
            assert other.execute('SELECT count(*) FROM public.grant_commit_try').fetchone()[0] == 1
        with store.tx() as c:
            assert said(c) == 'on'
            c.execute('DROP TABLE public.grant_commit_try')
        with pytest.raises(ValueError), store.tx(records=True):
            raise ValueError
        with store.tx() as c:
            assert said(c) == 'on'
    finally:
        store.close()
