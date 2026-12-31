"""EXEC-CHART-PATTERNS CP53 B (the user 2026-12-17: "membangun dukungan tab lab dulu"; FUTURE_PLAN.md "Before the first lab
item or tab", the shell row, 3f checker SERVE-3 and TR-13): a tab at the lab stage is named in no public file of the shell.
The server hands its rail entry (id, label, path, its own <tab>-app, its icon; app/lab_tabs.py, catalog/lab_tabs.json) in
the session answer's `lab_tabs` to the principals that hold it (auth.holds_lab_tab: the admin on the beta past the second
factor, holding the tab's own <tab>.view; the rule its page app is served by), the shell draws and routes what it is
handed (static/edge-app.js labTabs), and the tab's address answers the shell's page to those principals only (404 for
everyone else and on the live site, the admin's '*' included).

Shown here on a made-up lab tab (`newpage`, declared beside the repository's own in a monkeypatched release file and
declaration) and on the files themselves; tests/test_pattern_scan_page.py shows it on the real lab tab, its page app
included, and tests/test_3f_lab_pages.py who is served a lab tab's page app. tests/test_live_switch.py holds a lab tab's
id and name out of every public shell file. Needs EDGE_TEST_POSTGRES_URL, as the others; the browser test Chromium
(EDGE_TEST_CHROMIUM)."""
import json
import os

import pytest
from fastapi.testclient import TestClient

from app import lab_tabs, main, releases
from app.main import create_app
from conftest import FakeOrc
from test_3f_lab_pages import PAGE_TABS, admin_access_account, beta_on
from test_beta_live_site import live_of, sign_in_admin
from test_edge import ORIGIN, login
from test_live_switch import PUBLIC_SHELL, ROOT_BFF
from test_phase3a_gates import paid_user
from test_principal import make_user

CHROMIUM = os.environ.get('EDGE_TEST_CHROMIUM', '/usr/bin/chromium')
NEW = {'id': 'newpage', 'label': 'New Page', 'icon': ['M4 20h16', 'M6 16 12 6l6 10']}
ENTRY = {'id': 'newpage', 'label': 'New Page', 'path': '/newpage', 'app': '/newpage-app/', 'icon': NEW['icon']}


def made_up(monkeypatch, stage=releases.LAB):
    """The release file with the made-up tab `newpage` at `stage` beside every tab and item as they are, and its
    declaration after the repository's."""
    tabs = [{'id': t, 'stage': st} for t, st in releases.CURRENT.tabs().items()] + [{'id': NEW['id'], 'stage': stage}]
    items = [{'kind': k, 'id': e['id'], 'stage': e['stage']} for k in releases.KINDS for e in releases.entries(k)]
    monkeypatch.setattr(releases, 'CURRENT', releases.Releases({'schema_version': 1, 'items': items, 'tabs': tabs}, 'test'))
    monkeypatch.setattr(lab_tabs, 'CURRENT', lab_tabs.LabTabs({'schema_version': 1, 'tabs': [*lab_tabs.CURRENT.tabs, NEW]},
                                                              'test'))


def handed(c):
    """The session answer's lab tab ids, or its status when there is no session."""
    r = c.get('/api/v1/auth/session')
    return [t['id'] for t in r.json()['lab_tabs']] if r.status_code == 200 else r.status_code


def address(c):
    return c.get('/newpage').status_code


# ---- the declaration ---------------------------------------------------------------------------------------------------

def test_the_declaration_file_refuses_a_malformed_entry():
    good = {'id': 'x', 'label': 'X', 'icon': ['M3 3h18']}
    for data, why in (([], 'JSON object'), ({'schema_version': 2, 'tabs': []}, 'schema_version'),
                      ({'schema_version': 1, 'tabs': [], 'pages': []}, 'unknown top-level'),
                      ({'schema_version': 1, 'tabs': {}}, 'tabs must be a list'),
                      ({'schema_version': 1, 'tabs': [{'id': 'x', 'label': 'X'}]}, 'exactly id, label and icon'),
                      ({'schema_version': 1, 'tabs': [{**good, 'path': '/x'}]}, 'exactly id, label and icon'),
                      ({'schema_version': 1, 'tabs': [{**good, 'group': 'AI and signals'}]}, 'needs a group'),
                      ({'schema_version': 1, 'tabs': [{**good, 'id': 'Bad Tab'}]}, 'tab name'),
                      ({'schema_version': 1, 'tabs': [{**good, 'id': '../x'}]}, 'tab name'),
                      ({'schema_version': 1, 'tabs': [good, good]}, 'repeats'),
                      ({'schema_version': 1, 'tabs': [{**good, 'label': ''}]}, 'label'),
                      ({'schema_version': 1, 'tabs': [{**good, 'label': '<img src=x onerror=alert(1)>'}]}, 'label'),
                      ({'schema_version': 1, 'tabs': [{**good, 'label': 'x' * 41}]}, 'label'),
                      ({'schema_version': 1, 'tabs': [{**good, 'icon': []}]}, 'icon'),
                      ({'schema_version': 1, 'tabs': [{**good, 'icon': 'M3 3h18'}]}, 'icon'),
                      ({'schema_version': 1, 'tabs': [{**good, 'icon': ['M3 3"/><script>']}]}, 'icon'),
                      ({'schema_version': 1, 'tabs': [{**good, 'icon': ['M3 3h18'] * 13}]}, 'icon')):
        with pytest.raises(lab_tabs.LabTabFileError, match=why):
            lab_tabs.LabTabs(data, 'test')
    assert lab_tabs.LabTabs({'schema_version': 1, 'note': 'n', 'tabs': [good]}).ids() == ['x']
    assert lab_tabs.entry(good) == {'id': 'x', 'label': 'X', 'path': '/x', 'app': '/x-app/', 'icon': ['M3 3h18']}


def test_every_declared_tab_is_listed_at_the_lab_stage_and_has_its_own_page_app(settings, store):
    """A declaration is a lab tab's (at the release its entry moves into the shell and leaves the file, in the same
    commit as the stage change: LIVE_PROMOTION.md section 3), and every lab tab is its own <tab>-app (main.py page_app),
    whose page and assets its holders are served."""
    tabs = releases.CURRENT.tabs()
    wrong = sorted(t for t in lab_tabs.ids() if tabs.get(t) != releases.LAB)
    assert not wrong, (f'{wrong} declared in catalog/lab_tabs.json but not listed as "lab" in catalog/releases.json: a '
                       'released tab is named by the shell itself, so its entry leaves catalog/lab_tabs.json at the release')
    with TestClient(create_app(settings, store, FakeOrc())) as c:
        paths = {getattr(r, 'path', None) for r in c.app.routes}
    for tab in lab_tabs.ids():
        assert tab in PAGE_TABS, f'{tab}: no {tab.upper()}_APP page in main.py (a new tab is its own <tab>-app)'
        assert {f'/{tab}', f'/{tab}-app/', f'/{tab}-app/assets/{{name}}'} <= paths, tab


def test_the_repository_declarations_are_the_lab_tabs_and_their_words_are_in_no_public_file():
    assert set(lab_tabs.ids()) == set(releases.lab_tabs()), (lab_tabs.ids(), sorted(releases.lab_tabs()))
    texts = {f: (ROOT_BFF / f).read_text(encoding='utf-8') for f in PUBLIC_SHELL}
    for tab in lab_tabs.CURRENT.tabs:
        for f, text in texts.items():
            assert tab['id'] not in text and tab['label'].lower() not in text.lower(), (tab['id'], f)


def test_no_route_serves_the_catalog_folder(settings, store):
    """The catalog folder is copied into the image and served by no route: a declaration reaches a browser only through
    the session answer, to the tab's holders."""
    with TestClient(create_app(settings, store, FakeOrc())) as c:
        login(c)
        for path in ('/catalog/lab_tabs.json', '/lab_tabs.json', '/static/../catalog/lab_tabs.json', '/lab_tabs.js'):
            r = c.get(path)
            assert r.status_code == 404 and 'pattern_scan' not in r.text, (path, r.status_code)


# ---- who is handed a lab tab -------------------------------------------------------------------------------------------

def test_on_the_beta_with_the_switch_off_only_the_signed_in_owner_is_handed_the_tab(settings, store, monkeypatch):
    made_up(monkeypatch)
    with TestClient(create_app(settings, store, FakeOrc())) as c:
        assert handed(c) == 401 and address(c) == 404                                    # a visitor
        assert 'newpage' not in json.dumps(c.get('/api/v1/auth/config').json())
        login(c)
        answer = c.get('/api/v1/auth/session').json()
        assert ENTRY in answer['lab_tabs'] and answer['lab_tabs'][-1] == ENTRY            # after the repository's own
        page = c.get('/newpage')
        assert page.status_code == 200 and '/edge-app.js' in page.text                   # the shell's page
        assert 'newpage' not in page.text                                                # which names no lab tab either
        assert c.get('/newpage-app/').status_code == 404                                 # no page app: nothing to serve


def test_with_the_switch_on_a_free_or_paid_account_is_handed_nothing_and_the_admin_past_the_second_factor_is(
        settings, store, monkeypatch):
    made_up(monkeypatch)
    with TestClient(create_app(beta_on(settings), store, FakeOrc())) as c:
        assert handed(c) == 401 and address(c) == 404                                    # a visitor
        make_user(store, 'freda', 'freda-password')                                      # the default plan (Free)
        r = c.post('/api/v1/auth/sign-in', headers=ORIGIN, json={'login': 'freda', 'password': 'freda-password'})
        assert r.status_code == 200 and r.json()['lab_tabs'] == [], r.text               # the sign-in answer too
        assert handed(c) == [] and address(c) == 404
    with TestClient(create_app(beta_on(settings), store, FakeOrc())) as c:
        paid_user(store, 'paula')
        r = c.post('/api/v1/auth/sign-in', headers=ORIGIN, json={'login': 'paula', 'password': 'paula-password'})
        assert r.status_code == 200, r.text
        assert handed(c) == [] and address(c) == 404
    with TestClient(create_app(beta_on(settings), store, FakeOrc())) as c:
        # admin.access without the tab's own newpage.view: not the tab's holder
        admin_access_account(c, store, 'ops_newpage')
        assert 'newpage' not in handed(c) and address(c) == 404
    with TestClient(create_app(beta_on(settings), store, FakeOrc())) as c:
        r = c.post('/api/v1/auth/sign-in', headers=ORIGIN, json={'login': 'owner', 'password': 'local-test-password'})
        assert r.status_code == 403 and 'newpage' not in r.text                          # the second factor not passed
        assert address(c) == 404
        sign_in_admin(c, store)
        assert 'newpage' in handed(c) and address(c) == 200


def test_on_the_live_site_no_one_is_handed_a_lab_tab_the_admin_included(settings, store, monkeypatch):
    made_up(monkeypatch)
    with TestClient(create_app(live_of(settings), store, FakeOrc())) as c:
        assert address(c) == 404 and 'newpage' not in json.dumps(c.get('/api/v1/auth/config').json())
        sign_in_admin(c, store)
        assert handed(c) == [] and address(c) == 404                                     # '*' included


def test_a_declared_tab_at_another_stage_is_handed_to_no_one(settings, store, monkeypatch):
    """Fail closed: a declaration whose tab the release file lists as released is handed out by no answer (the tab would
    belong in the public shell then; test_every_declared_tab_is_listed_at_the_lab_stage_and_has_its_own_page_app keeps
    the repository from that state)."""
    made_up(monkeypatch, stage=releases.RELEASED)
    with TestClient(create_app(settings, store, FakeOrc())) as c:
        login(c)
        assert 'newpage' not in handed(c)


# ---- the shell ---------------------------------------------------------------------------------------------------------

def test_the_shell_draws_and_routes_only_what_the_session_hands():
    """The shell builds its rail, its phone menu, the workspace tabs' pages, its routes and its titles from the tabs it
    names and the lab tabs the session answer hands (labTabs), with no lab tab of its own."""
    app = (ROOT_BFF / 'static' / 'edge-app.js').read_text()
    labels = (ROOT_BFF / 'static' / 'edge-labels.js').read_text()
    assert 'const labTabs = () => { const list = Edge.auth?.lab_tabs;' in app
    assert app.count('railNav().filter(navShown)') == 3 and 'nav.filter(navShown)' not in app   # rail, phone menu, workspace
    assert 'labRoutes().find(' in app and 'element(LabTabPage,{go,tab:routeOf(shown).lab})' in app
    assert 'tab:"EDGE — {name}"' in labels and 'EdgeLabels.pages.tab.replace("{name}", r.lab.label)' in app
    assert 'TAB_PATHS[' not in app.replace('TAB_PATHS[path] || labTabs()', '').replace('!TAB_PATHS[t.path]', '')


def test_the_shell_draws_routes_and_titles_a_lab_tab_it_is_handed(settings, store, monkeypatch):
    """The real shell in Chromium, the owner on the beta handed the made-up lab tab: the rail ends with it, its own icon
    drawn from the path data it was handed; it opens /newpage with its frame (/newpage-app/) and title; a reload at its
    address opens it again (its route comes with the session); on a phone (no workspace tabs) the pages menu lists it and
    the shell's own frame shows it; after sign-out its address answers 404."""
    playwright = pytest.importorskip('playwright.sync_api')
    from test_screener import serve
    made_up(monkeypatch)
    local, stop = serve(settings, store)
    try:
        with playwright.sync_playwright() as pw:
            browser = pw.chromium.launch(executable_path=CHROMIUM, headless=True, args=['--no-sandbox'])
            try:
                context = browser.new_context()
                page = context.new_page()
                page.route('https://fonts.*/*', lambda route: route.abort())
                page.goto(local.origin + '/monitor')
                page.locator('#auth-login').fill('owner')
                page.locator('#auth-password').fill('local-test-password')
                page.get_by_role('button', name='Sign In', exact=True).click()
                tabs = page.locator('.side-nav > button[class*="nav-"]')
                tabs.first.wait_for()
                labels = [tabs.nth(k).get_attribute('aria-label') for k in range(tabs.count())]
                assert labels[-1] == 'New Page', labels
                assert page.locator('.side-nav button.nav-newpage svg path').count() == 2                 # its own icon
                assert page.locator('.side-nav button.nav-newpage svg path').nth(1).get_attribute('d') == 'M6 16 12 6l6 10'
                page.locator('.side-nav button.nav-newpage').click()
                page.wait_for_url(local.origin + '/newpage')
                frame = page.locator('iframe.terminal-frame[src$="/newpage-app/"]')
                frame.wait_for()
                assert frame.get_attribute('title') == 'New Page' and page.title() == 'EDGE — New Page'
                assert page.locator('.side-nav button.nav-newpage').get_attribute('aria-current') == 'page'
                page.goto(local.origin + '/newpage')                                    # a reload at its address
                page.locator('iframe.terminal-frame[src$="/newpage-app/"]').wait_for()
                assert page.title() == 'EDGE — New Page'
                assert page.locator('.side-nav button.nav-newpage').get_attribute('aria-current') == 'page'
                # a phone: no workspace tabs, the shell's own frame (LabTabPage) and the pages menu
                phone = context.new_page()
                phone.set_viewport_size({'width': 390, 'height': 844})
                phone.goto(local.origin + '/terminal')
                phone.get_by_role('button', name='Open the pages menu').click()
                item = phone.locator('.pages-menu button.pages-newpage')
                assert item.inner_text().strip() == 'New Page' and item.locator('svg path').count() == 2
                assert item.evaluate("e => e.closest('.pages-group').getAttribute('aria-label')") == 'More'      # it names no group: last, under its own title
                item.click()
                phone.wait_for_url(local.origin + '/newpage')
                phone.locator('main.terminal-page iframe.terminal-frame[src$="/newpage-app/"][title="New Page"]').wait_for()
                assert phone.title() == 'EDGE — New Page'
                # signed out, the address is no page of the shell
                context.clear_cookies()
                assert page.goto(local.origin + '/newpage').status == 404
            finally:
                browser.close()
    finally:
        stop()
