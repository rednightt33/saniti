"""EXEC-CHART-PATTERNS F3 (the user's go 2026-12-17: "Gas both."): the Pattern Scan page (apps/edge-bff/pattern_scan ->
static/pattern_scan-app) and the shell's Pattern Scan tab, as tests/test_watchlist_page.py does for the Watchlist: the page's
route and policy (the Watchlist's: the Terminal's issuer logos), its stage (catalog/releases.json: at the lab stage the page
and its assets go to the beta's admin only, never to the live site), the tab after the Leaderboard in the rail with its
icon, words and route, and in Chromium the tab opening its frame and the frame's edge-nav. The page's own checks are its
vitest suite and tests/look/check.mjs; its API routes are the relay's (verification/pattern_scan/CONTRACT.md section 3).
Needs EDGE_TEST_POSTGRES_URL, as the others."""
import dataclasses
import os

import pytest
from fastapi.testclient import TestClient

from app import main, releases
from app.main import create_app
from conftest import FakeOrc
from test_beta_live_site import live_of

ORIGIN = {'Origin': 'http://testserver'}
CHROMIUM = os.environ.get('EDGE_TEST_CHROMIUM', '/usr/bin/chromium')
LAB = releases.tab_stage('pattern_scan') == releases.LAB


def login(c):
    r = c.post('/api/v1/auth/sign-in', headers=ORIGIN, json={'login': 'owner', 'password': 'local-test-password'})
    assert r.status_code == 200, r.text
    return {**ORIGIN, 'X-CSRF-Token': r.json()['csrf_token']}


@pytest.fixture
def frame(monkeypatch, tmp_path):
    (tmp_path / 'assets').mkdir()
    (tmp_path / 'index.html').write_text('<!doctype html><title>Pattern Scan frame</title><button id="go">Open in Terminal</button>'
                                         '<script src="/pattern_scan-app/assets/probe-1.js"></script>')
    (tmp_path / 'assets' / 'probe-1.js').write_text(
        "document.getElementById('go').onclick = () => parent.postMessage({type: 'edge-nav', route: 'terminal'}, location.origin);"
        "document.body.dataset.ready = '1';")
    monkeypatch.setattr(main, 'PATTERN_SCAN_APP', tmp_path)
    return tmp_path


def test_the_page_its_policy_and_its_stage(settings, store, frame):
    with TestClient(create_app(settings, store, FakeOrc())) as c:
        assert c.get('/pattern_scan').status_code == 200                           # the shell's route
        if LAB:                                                                     # a lab tab: the beta's admin only (3f)
            assert c.get('/pattern_scan-app/').status_code == 404
            assert c.get('/pattern_scan-app/assets/probe-1.js').status_code == 404
        login(c)
        page = c.get('/pattern_scan-app/')
        assert page.status_code == 200 and 'Pattern Scan frame' in page.text
        # the Watchlist's policy: no inline script, the bucket only for the logo list (the Terminal's issuer logos)
        csp = page.headers['content-security-policy']
        assert csp == main.WATCHLIST_CSP and "script-src 'self';" in csp and 'connect-src' in csp
        asset = c.get('/pattern_scan-app/assets/probe-1.js')
        assert asset.status_code == 200 and asset.headers['cache-control'] == ('private' if LAB else 'public') + ', max-age=31536000, immutable'
    if LAB:
        live = dataclasses.replace(live_of(settings), environment='local')
        with TestClient(create_app(live, store, FakeOrc())) as c:
            c.post('/api/v1/auth/sign-in', headers=ORIGIN, json={'login': 'owner', 'password': 'local-test-password'})
            assert c.get('/pattern_scan-app/').status_code == 404                  # never on the live site, '*' included


def test_the_shell_names_the_tab_after_the_leaderboard():
    page = (main.STATIC / 'index.html').read_text() + (main.STATIC / 'edge-app.js').read_text()
    labels = (main.STATIC / 'edge-labels.js').read_text()
    assert '"pattern_scan": { nav:"Pattern Scan", frameTitle:"Pattern Scan" }' in labels and '"pattern_scan":"EDGE — Pattern Scan"' in labels
    assert '[EdgeLabels.leaderboard.nav, "leaderboard"], [EdgeLabels["pattern_scan"].nav, "pattern_scan"]];' in page
    assert '{path:"/pattern_scan", names:["pattern_scan"], auth:true, title:"pattern_scan"}' in page
    assert '"/pattern_scan":"pattern_scan"' in page and 'shown === "/pattern_scan" ? element(PatternScanPage,{go})' in page
    assert 'src: "/pattern_scan-app/", title: EdgeLabels["pattern_scan"].frameTitle' in page
    assert '"navPattern_scan":' in page                                          # the rail's icon (nav<Key>)
    assert '"pattern_scan"' not in page.split('const OWNER_PAGES = ')[1].split(';')[0]   # its data is the worker's, not terminal-api's


def test_the_shell_opens_the_pattern_scan_frame(settings, store, frame):
    """The real shell in Chromium: the admin's rail ends with Pattern Scan; the tab opens /pattern_scan with the page's frame
    and title; the page's edge-nav message (Open in Terminal) switches the shell to the Terminal; the address opens it."""
    playwright = pytest.importorskip('playwright.sync_api')
    from test_screener import serve
    local, stop = serve(settings, store)
    try:
        with playwright.sync_playwright() as pw:
            browser = pw.chromium.launch(executable_path=CHROMIUM, headless=True, args=['--no-sandbox'])
            try:
                page = browser.new_page()
                page.route('https://fonts.*/*', lambda route: route.abort())
                page.goto(local.origin + '/monitor')
                page.locator('#auth-login').fill('owner')
                page.locator('#auth-password').fill('local-test-password')
                page.get_by_role('button', name='Sign In', exact=True).click()
                tabs = page.locator('.side-nav > button[class*="nav-"]')
                tabs.first.wait_for()
                labels = [tabs.nth(k).get_attribute('aria-label') for k in range(tabs.count())]
                assert labels[-1] == 'Pattern Scan', labels
                assert page.locator('.side-nav button.nav-pattern_scan svg').count() == 1          # its icon is drawn
                page.locator('.side-nav button.nav-pattern_scan').click()
                page.wait_for_url(local.origin + '/pattern_scan')
                frame_el = page.locator('iframe.terminal-frame')
                assert frame_el.get_attribute('src').endswith('/pattern_scan-app/') and frame_el.get_attribute('title') == 'Pattern Scan'
                assert page.title() == 'EDGE — Pattern Scan'
                assert page.locator('.side-nav button.nav-pattern_scan').get_attribute('aria-current') == 'page'
                page.frame_locator('iframe.terminal-frame').locator('body[data-ready="1"]').wait_for()
                page.frame_locator('iframe.terminal-frame').locator('#go').click()
                page.wait_for_url(local.origin + '/terminal')
                page.goto(local.origin + '/pattern_scan')
                page.locator('iframe.terminal-frame[src$="/pattern_scan-app/"]').wait_for()
                assert page.title() == 'EDGE — Pattern Scan'
            finally:
                browser.close()
    finally:
        stop()
