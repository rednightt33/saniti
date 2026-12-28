"""UD974 (the user 2026-12-28: "Yang penting workernya jangan hidup screener worker dan backtest worker. Menu harus tetap bekerja as is. Kecuali old
screener dan backtest page"): a page whose engine has no address is not offered, on either site: auth/config names it (`hidden_tabs`), its addresses
answer 404 and the rail leaves it out; with the address it is back. Every other page stays (principal.engineless_pages, hidden_pages)."""
import dataclasses

import pytest
from fastapi.testclient import TestClient

from app import main
from app.main import create_app
from app.principal import BETA_ONLY_PAGES
from conftest import FakeOrc
from e2e_people import CHROMIUM, ROOT, Live, browser_context
from test_backtest import KEY as BACKTEST_KEY
from test_screener import KEY as SCREENER_KEY

pytestmark = pytest.mark.engine_rule
BACKTEST = dict(backtest_worker_url='http://backtest.invalid', backtest_worker_key=BACKTEST_KEY, backtest_timeout_seconds=20, backtest_max_result_bytes=1000)
SCREENER = dict(screener_worker_url='http://screener.invalid', screener_worker_key=SCREENER_KEY, screener_timeout_seconds=20)
PAGES = {'backtest': BACKTEST, 'screener': SCREENER}


def offered(settings, store):
    with TestClient(create_app(settings, store, FakeOrc())) as c:
        config = c.get('/api/v1/auth/config').json()
        return config.get('hidden_tabs', []), {p: c.get(f'/{p}').status_code for p in ('backtest', 'screener', 'terminal', 'screener2', 'radar', 'alerts', 'monitor')}


@pytest.mark.parametrize('on', [(), ('backtest',), ('screener',), ('backtest', 'screener')], ids=lambda x: '+'.join(x) or 'none')
def test_the_beta_offers_a_page_only_with_its_engine(settings, store, on):
    s = dataclasses.replace(settings, **{k: v for p in on for k, v in PAGES[p].items()})
    hidden, codes = offered(s, store)
    assert hidden == sorted(set(PAGES) - set(on))
    assert {p for p, code in codes.items() if code == 404} == set(PAGES) - set(on), codes


def test_the_live_site_is_as_before(settings, store):
    live = dataclasses.replace(settings, site='live', multiuser=True, code_secret='c' * 40, mfa_key='m' * 40, orc_url='', orc_key='')
    assert offered(live, store)[0] == sorted(BETA_ONLY_PAGES)


def test_an_engine_that_is_off_starts_nothing_and_answers_in_words(settings, store):
    """No loop asks a worker that has no address, so nothing wakes it (app/wake.py); a caller of its routes is told."""
    app = create_app(settings, store, FakeOrc())
    assert app.state.backtests.loop is None and app.state.backtests.worker is None and app.state.screeners.worker is None


def test_the_rail_of_the_beta_without_the_two_engines(settings, store, monkeypatch):
    playwright = pytest.importorskip('playwright.sync_api')
    if not CHROMIUM or not (ROOT / 'static' / 'terminal-app' / 'index.html').is_file():
        pytest.skip('no Chromium (EDGE_TEST_CHROMIUM) or the Terminal page is not built')
    site = Live(settings, store, monkeypatch, multiuser=False, engines=False, screener_table_url='http://127.0.0.1:9', screener_table_key='k' * 40)
    try:
        with playwright.sync_playwright() as pw:
            browser = pw.chromium.launch(executable_path=CHROMIUM, headless=True, args=site.terminal.browser_args())
            page = browser_context(browser).new_page()
            page.goto(site.origin + '/monitor')
            page.locator('#auth-login').fill('owner')
            page.locator('#auth-password').fill('local-test-password')
            page.get_by_role('button', name='Sign In', exact=True).click()
            page.wait_for_function("() => window.Edge && Edge.auth !== null")
            page.locator('nav.side-nav').first.wait_for(timeout=20000)
            names = page.locator('nav.side-nav button, nav.side-nav a').evaluate_all('ns => ns.map(n => n.getAttribute("aria-label") || n.innerText || "")')
            labels = page.evaluate('() => ({ old: EdgeLabels.screener.nav, fresh: EdgeLabels.screener2.nav, backtest: EdgeLabels.backtest.nav })')
            assert names.count(labels['old']) == 1 and labels['fresh'] not in names and labels['backtest'] not in names, names
            assert len(names) >= 10 and 'Terminal' in names, names
            page.locator(f'nav.side-nav [aria-label="{labels["old"]}"]').first.click()
            page.wait_for_function("() => location.pathname === '/screener2'", timeout=15000)
            assert page.request.get(site.origin + '/backtest').status == 404
            browser.close()
    finally:
        site.close()
