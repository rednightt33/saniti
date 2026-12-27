"""EXEC-STRATEGY-ENGINE S2: the Strategy Monitor as the admin on the beta opens it, in Chromium: the real shell, the built page, edge-bff with its
loop and database, and the real strategy-worker on made-up candles. A signal appears by itself, paper buys it, and the trade's chart opens.
(Every gesture, state and width of the page alone: strategy_monitor/tests/look/check.mjs.)
Needs Playwright with EDGE_TEST_CHROMIUM, node and the built page (cd apps/edge-bff/strategy_monitor && npm run build)."""
from datetime import datetime, timezone
from pathlib import Path
import dataclasses

import httpx
import pytest

from app import strategy as S
from test_beta_live_site import db
from test_strategy import KEY, real_worker

playwright = pytest.importorskip('playwright.sync_api')
STATIC = Path(__file__).resolve().parents[1] / 'static'


def test_the_admin_opens_the_tab_and_a_signal_becomes_a_trade_before_their_eyes(settings, store, monkeypatch):
    from e2e_people import CHROMIUM
    from test_screener import serve
    if not (STATIC / 'strategy_monitor-app/index.html').is_file():
        pytest.skip('the page is not built (cd apps/edge-bff/strategy_monitor && npm run build)')
    now = {}
    monkeypatch.setattr(S, 'EXCHANGE_SECONDS', .3)
    made = S.Strategy.__init__
    monkeypatch.setattr(S.Strategy, '__init__', lambda self, *a, **k: made(self, *a, **{**k, 'clock': lambda: now['t'] + 20}))
    with real_worker() as (port, start):
        now['t'] = start
        local, stop = serve(dataclasses.replace(settings, strategy_worker_url=f'http://127.0.0.1:{port}', strategy_worker_key=KEY, worker_enabled=True), store)
        try:
            with playwright.sync_playwright() as pw:
                browser = pw.chromium.launch(executable_path=CHROMIUM, headless=True, args=['--no-sandbox'])
                try:
                    page, errors = browser.new_context(viewport={'width': 1440, 'height': 900}).new_page(), []
                    page.on('pageerror', lambda e: errors.append(str(e)))
                    page.goto(local.origin + '/monitor')
                    page.locator('#auth-login').fill('owner')
                    page.locator('#auth-password').fill('local-test-password')
                    page.get_by_role('button', name='Sign In', exact=True).click()
                    page.locator('.side-nav button.nav-strategy_monitor').click()
                    page.wait_for_url(local.origin + '/strategy_monitor')
                    f = page.frame_locator('iframe.terminal-frame[src*="/strategy_monitor-app/"]')
                    f.locator('#tw tbody tr').first.wait_for()
                    assert f.locator('#tw tbody tr').count() == 4 and page.title() == 'EDGE — Strategy Monitor'
                    f.locator('#cvw svg .met').first.wait_for(state='attached')
                    db(store, 'UPDATE edge_bff.strategy_engine SET started_at = %s', datetime.fromtimestamp(start - 86400, timezone.utc))
                    # the market moves on to the signal of Merah D and the candle after it, each candle read by the loop
                    for _ in range(26):
                        r = httpx.post(f'http://127.0.0.1:{port}/step', timeout=30).json()
                        now['t'] = r['now']
                        page.wait_for_timeout(350)
                    assert db(store, "SELECT setup, status FROM edge_bff.strategy_trades")[0] == {'setup': 'merah_d', 'status': 'open'}
                    f.locator('#cntT', has_text='1').wait_for(timeout=9000)
                    f.locator('#tabs [data-t=trades]').click()
                    f.locator('#ot tbody tr').wait_for()
                    assert 'Merah D' in f.locator('#ot').inner_text() and 'Open' in f.locator('#cS').inner_text()
                    f.locator('#cvw svg text', has_text='Stop loss').wait_for()
                    f.locator('#pause').click()
                    f.locator('#pz').wait_for()
                    assert db(store, 'SELECT paused FROM edge_bff.strategy_settings')[0]['paused'] is True
                    assert not errors, errors
                finally:
                    browser.close()
        finally:
            stop()
