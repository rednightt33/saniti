"""EXEC-STRATEGY-ENGINE S2: the Strategy Monitor as the admin on the beta opens it, in Chromium: the real shell, the built page, edge-bff with its
loop and database, and the real strategy-worker on made-up candles. A signal appears by itself, paper buys it, and the trade's chart opens.
(Every gesture, state and width of the page alone: strategy_monitor/tests/look/check.mjs.)
Needs Playwright with EDGE_TEST_CHROMIUM, node and the built page (cd apps/edge-bff/strategy_monitor && npm run build)."""
from pathlib import Path
import dataclasses
import json
import time

import httpx
import pytest

from app import strategy as S
from test_beta_live_site import db
from test_strategy import KEY, real_worker, watched_since

playwright = pytest.importorskip('playwright.sync_api')
STATIC = Path(__file__).resolve().parents[1] / 'static'


def test_the_admin_opens_the_tab_and_a_signal_becomes_a_trade_before_their_eyes(settings, store, monkeypatch):
    from e2e_people import CHROMIUM
    from test_screener import serve
    if not all((STATIC / f'strategy_monitor-app{x}/index.html').is_file() for x in ('', '-lab')):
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
                    watched_since(store, start - 86400)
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
                    # the directions, then a row: the real server keeps both, and the open trade goes on
                    f.locator('#pause').click()
                    f.locator('#pmenu label', has_text='Long').click()
                    f.locator('#pz', has_text='Long paused').wait_for()
                    f.locator('#tabs [data-t=setups]').click()
                    f.locator('tr[data-id$="|merah_a"] .swl').click()
                    f.locator('#toast', has_text='Merah A: signals only').wait_for()
                    kept = db(store, 'SELECT settings, paused FROM edge_bff.strategy_settings')[0]
                    assert (kept['settings']['sides'], kept['settings']['setups']['merah_a']['mode'], kept['paused']) == ({'long': False, 'short': True}, 'signals', False)
                    assert db(store, 'SELECT status FROM edge_bff.strategy_trades')[0]['status'] == 'open'
                    # EXEC-INDICATOR-BOARD stage 3: the admin's build has the Indicators tab, and its Web Worker starts under the page's real rules (CSP) and asks through the page's
                    # session: here no terminal-api answers, so what it says is that the history could not be read
                    f.locator('#tabs [data-t=ind]').click()
                    f.locator('#indT tbody tr').nth(10).wait_for()
                    f.locator('#indW', has_text='could not be read').wait_for(timeout=15000)
                    assert f.locator('#indT thead th.ic_').count() == 17 and f.locator('#indP').inner_text() == 'Loading'
                    assert not errors, errors
                finally:
                    browser.close()
        finally:
            stop()


def test_the_table_of_the_indicators_tab_is_the_account_s_on_every_device(settings, store):
    """EXEC-INDICATOR-BOARD stage 4: two devices of one account through the real shell, server and database. What one changes the other opens with; what both change while they are open stays from both
    (shared/edge-session.ts mergeById): the later write meets the newer version and puts the two together."""
    from e2e_people import CHROMIUM
    from test_screener import serve
    if not all((STATIC / f'strategy_monitor-app{x}/index.html').is_file() for x in ('', '-lab')):
        pytest.skip('the page is not built (cd apps/edge-bff/strategy_monitor && npm run build)')
    local, stop = serve(settings, store)

    def kept():
        rows = db(store, "SELECT value #>> '{}' AS value, version FROM edge_bff.user_preferences WHERE pref_key = 'edge.board'")
        return ([i['id'] for i in json.loads(rows[0]['value'])], rows[0]['version']) if rows else ([], 0)

    def until(check):
        end = time.time() + 15
        while not check():
            assert time.time() < end, kept()
            time.sleep(.2)

    def device(browser):
        page = browser.new_context(viewport={'width': 1440, 'height': 900}).new_page()
        page.goto(local.origin + '/monitor')
        page.locator('#auth-login').fill('owner')
        page.locator('#auth-password').fill('local-test-password')
        page.get_by_role('button', name='Sign In', exact=True).click()
        page.locator('.side-nav button.nav-strategy_monitor').click()
        f = page.frame_locator('iframe.terminal-frame[src*="/strategy_monitor-app/"]')
        f.locator('#tabs [data-t=ind]').click()
        f.locator('#indT tbody tr').first.wait_for()
        return f

    def remove(f, where, act='del'):
        where.click(button='right')
        f.locator(f'.ind-menu [data-a="{act}"]').click()
    try:
        with playwright.sync_playwright() as pw:
            browser = pw.chromium.launch(executable_path=CHROMIUM, headless=True, args=['--no-sandbox'])
            try:
                a = device(browser)
                assert a.locator('#indT th.ic_').count() == 17 and kept() == ([], 0)
                remove(a, a.locator('#indT th.ic_').nth(0))
                until(lambda: kept()[1] == 1 and 'f1' not in kept()[0])
                b = device(browser)
                assert b.locator('#indT th.ic_').count() == 16 and b.locator('#indT tbody tr').count() == 11
                remove(b, b.locator('#indT tr[data-t="CRYPTO:CVX"] td.s1'))
                until(lambda: kept()[1] == 2 and 't:CRYPTO:CVX' not in kept()[0])
                # the first device still stands on version 1: its own change and the other's both stay
                remove(a, a.locator('#indT th.ic_').nth(15))
                until(lambda: kept()[1] == 3)
                ids, _ = kept()
                assert 'f17' not in ids and 't:CRYPTO:CVX' not in ids and len(ids) == 1 + 10 + 15, ids
                a.locator('#indT tr[data-t="CRYPTO:CVX"]').wait_for(state='detached')
                assert a.locator('#indT th.ic_').count() == 15

                # layouts (the user 2026-12-30: "minta opsi untuk save layout. Layout isinya table-table saja"): one saved on a device is in the menu of the other, Main keeps its place, and what
                # both change of it stays from both. One deleted while another device shows it: that one is told, and shows Main
                def layouts():
                    rows = db(store, "SELECT value #>> '{}' AS value FROM edge_bff.user_preferences WHERE pref_key = 'edge.board_layouts'")
                    return json.loads(rows[0]['value']) if rows else []

                def name(f, act, to):
                    f.locator('#indLy').click()
                    f.locator(f'.ind-menu [data-a="{act}"]').click()
                    f.locator('.ind-nam input').fill(to)
                    f.locator('.ind-nam [data-ok]').click()
                main = kept()
                name(a, 'copy', 'Liquidations')
                until(lambda: any(i.get('name') == 'Liquidations' for i in layouts()))
                remove(a, a.locator('#indT th.ic_').nth(0))
                until(lambda: len(layouts()) == 1 + 1 + 10 + 14)
                c = device(browser)
                assert c.locator('#indLy b').inner_text() == 'Main' and c.locator('#indT th.ic_').count() == 15
                c.locator('#indLy').click()
                c.locator('.ind-menu .lys button', has_text='Liquidations').click()
                assert c.locator('#indLy b').inner_text() == 'Liquidations' and c.locator('#indT th.ic_').count() == 14
                remove(c, c.locator('#indT tr[data-t="CRYPTO:DATA"] td.s1'))
                until(lambda: len(layouts()) == 1 + 1 + 9 + 14)
                remove(a, a.locator('#indT th.ic_').nth(0))
                until(lambda: len(layouts()) == 1 + 1 + 9 + 13)
                a.locator('#indT tr[data-t="CRYPTO:DATA"]').wait_for(state='detached')
                assert kept() == main, 'a layout is not Main'
                remove(c, c.locator('#indT th.ic_').nth(5))
                until(lambda: len(layouts()) == 1 + 1 + 9 + 12)
                c.locator('#indLy').click()
                c.locator('.ind-menu [data-a="del"]').click()
                until(lambda: layouts() == [])
                a.locator('#indLy').click()
                a.locator('.ind-menu [data-a="name"]').click()                # it still shows what the other deleted: a new name for it meets the newer version, and is told that it is gone
                a.locator('.ind-nam input').fill('Mine')
                a.locator('.ind-nam [data-ok]').click()
                a.locator('#toast', has_text='was deleted on another device').wait_for()
                assert a.locator('#indLy b').inner_text() == 'Main' and a.locator('#indT th.ic_').count() == 15 and kept() == main
            finally:
                browser.close()
    finally:
        stop()
