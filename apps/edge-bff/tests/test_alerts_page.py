"""EXEC-TERMINAL-ALERTS A8: the Alerts page in the shell (apps/edge-bff/alerts -> static/alerts-app) and the shell's alert
notifications on every page: the tab in the rail after Leaderboard, its frame, the page's route and policy; and in the
browser, a firing written by edge-bff (AlertStore.apply, as the alert worker's exchange does) reaches the open shell
through GET /api/v1/alerts/stream as a toast that stays until closed, with the red dot on the Alerts tab; a muted one (out
of the schedule) shows nothing. Needs EDGE_TEST_POSTGRES_URL; the browser parts the built page and Chromium."""
import os
import time
from pathlib import Path

import pytest
from fastapi.testclient import TestClient
from psycopg.types.json import Jsonb

from app import alerts as A
from app import main
from app.main import create_app
from conftest import FakeOrc
from test_watchlist_page import CHROMIUM, configured, login, signed_in_page

ROOT = Path(__file__).resolve().parents[1]
NOTIFY = {'toast': True, 'browser': False, 'email': False, 'sound': None}


def test_the_alerts_page_its_route_its_policy_and_the_shells_tab(settings, store):
    with TestClient(create_app(configured(settings), store, FakeOrc())) as c:
        login(c)
        assert c.get('/alerts').status_code == 200                       # the shell's document
        r = c.get('/alerts-app/')
        if (ROOT / 'static/alerts-app/index.html').exists() or main.ALERTS_APP.exists():
            assert r.status_code == 200 and "connect-src 'self'" in r.headers['content-security-policy'], r.headers
        session = c.get('/api/v1/auth/session').json()
        assert session['capabilities']['alerts'] is True
    shell = (ROOT / 'static/edge-app.js').read_text()
    assert '[EdgeLabels.alerts.nav, "alerts"]' in shell and 'src: "/alerts-app/"' in shell and '"/alerts":"alerts"' in shell
    assert 'new EventSource("/api/v1/alerts/stream"' in shell


def put_alert(store, owner):
    with store.connect() as c:
        row = c.execute('''INSERT INTO edge_bff.alerts(alert_id, owner_key, site, name, message, ticker, timeframe, conditions,
                trigger, notify, status) VALUES (%s,%s,'beta','INTQ breakout','{{ticker}} at {{close}}','INTQ','1D',%s,'bar',%s,'active')
                RETURNING alert_id''', ('a_' + '7' * 20, owner, Jsonb([{'kind': 'test', 'test': {'kind': 'value'}}]), Jsonb(NOTIFY))).fetchone()
    return row['alert_id']


@pytest.mark.skipif(not os.path.exists(CHROMIUM), reason='no Chromium')
def test_a_firing_reaches_the_open_shell_as_a_toast_with_the_red_dot(settings, store, monkeypatch):
    playwright = pytest.importorskip('playwright.sync_api')
    from test_screener import serve
    monkeypatch.setattr(A, 'STREAM_POLL', 0.2)
    local, stop = serve(configured(settings), store)
    try:
        with store.connect() as c:
            c.execute('DELETE FROM edge_bff.alert_events'); c.execute('DELETE FROM edge_bff.alerts')
        with playwright.sync_playwright() as pw:
            browser = pw.chromium.launch(executable_path=CHROMIUM, headless=True, args=['--no-sandbox'])
            try:
                page = signed_in_page(browser, local)
                errors = []
                page.on('pageerror', lambda e: errors.append(str(e)))
                page.locator('.side-nav button.nav-alerts').wait_for()
                page.wait_for_timeout(1500)                                   # the stream is open
                with store.connect() as c:
                    owner = c.execute("SELECT owner_key FROM edge_bff.sessions ORDER BY created_at DESC LIMIT 1").fetchone()['owner_key']
                aid = put_alert(store, owner)
                s = A.AlertStore(store, 'beta')
                assert s.apply({'firing_id': 'f1', 'alert_id': aid, 'bar_time': '2026-12-17', 'values': {'close': 4580}}, lambda k: _Can(), 60) is not None
                toast = page.locator('.edge-alert-toast', has_text='INTQ breakout')
                toast.wait_for(timeout=15000)
                assert 'INTQ at 4,580' in toast.inner_text()
                assert toast.locator('.eat-d').inner_text() == '1D bar of Thu 17 Dec · ~10 min delayed'          # ERRORS M847: the data's date
                page.locator('.side-nav button.nav-alerts.has-new').wait_for(timeout=5000)
                toast.locator('.eat-x').click()
                assert page.locator('.edge-alert-toast').count() == 0
                # out of the schedule: logged as muted, nothing shown
                with store.connect() as c:
                    c.execute('''INSERT INTO edge_bff.alert_settings(owner_key, settings) VALUES (%s, %s)
                        ON CONFLICT (owner_key) DO UPDATE SET settings = EXCLUDED.settings''',
                              (owner, Jsonb({'schedule': {'mode': 'custom', 'days': [1], 'from': '00:00', 'to': '00:01'}})))
                s.apply({'firing_id': 'f2', 'alert_id': aid, 'values': {'close': 4590}}, lambda k: _Can(), 60)
                page.wait_for_timeout(2500)
                assert page.locator('.edge-alert-toast').count() == 0
                assert errors == []
            finally:
                browser.close()
    finally:
        stop()


def test_the_shell_stream_comes_back_after_a_failed_answer_and_misses_nothing(settings, store, monkeypatch):
    """ERRORS D-04, D-06 (the 21-item check of 2026-12-17): a stream answer that fails (a 502 while edge-bff deploys) closes
    the EventSource; the shell opens it again, and a firing made while it was away comes as a toast (the stream named the
    newest firing at its start, so the tab reconnects from it)."""
    playwright = pytest.importorskip('playwright.sync_api')
    from test_screener import serve
    monkeypatch.setattr(A, 'STREAM_POLL', 0.2)
    monkeypatch.setattr(A, 'STREAM_SECONDS', 2)
    local, stop = serve(configured(settings), store)
    try:
        with store.connect() as c:
            c.execute('DELETE FROM edge_bff.alert_events'); c.execute('DELETE FROM edge_bff.alerts'); c.execute('DELETE FROM edge_bff.alert_settings')
        with playwright.sync_playwright() as pw:
            browser = pw.chromium.launch(executable_path=CHROMIUM, headless=True, args=['--no-sandbox'])
            try:
                page = signed_in_page(browser, local)
                page.locator('.side-nav button.nav-alerts').wait_for()
                page.wait_for_timeout(1500)
                with store.connect() as c:
                    owner = c.execute("SELECT owner_key FROM edge_bff.sessions ORDER BY created_at DESC LIMIT 1").fetchone()['owner_key']
                aid = put_alert(store, owner)
                failed = []
                page.route('**/api/v1/alerts/stream*', lambda r: (failed.append(1), r.fulfill(status=502, body='bad gateway')))
                page.wait_for_timeout(4500)                                 # the stream ended and its reconnect was refused
                assert failed
                A.AlertStore(store, 'beta').apply({'firing_id': 'gap1', 'alert_id': aid, 'bar_time': '2026-12-17', 'values': {'close': 4600}},
                                                  lambda k: _Can(), 60)
                page.unroute('**/api/v1/alerts/stream*')
                page.locator('.edge-alert-toast', has_text='INTQ at 4,600').wait_for(timeout=20000)
            finally:
                browser.close()
    finally:
        stop()


class _Can:
    def can(self, key):
        return True

    def limit(self, key, default=None):
        return default
