"""EXEC-MOBILE-LOOK (the user 2026-12-31) in a real browser, on a phone's screen: EDGE's bar holds the menu, the logo, the page's name with the dates
of its data, and the theme.

- a page that says its head (shared/phone-head.ts) gives way to the bar: one tap on its name opens what the page is, its dates and its buttons, and a
  button's choice reaches the page;
- a page that says nothing stands in the bar by its name and keeps its own head;
- the pages open from the left; the account, Contact support and Sign out stand under them; Escape, the x, a tap beside and a finger's push close it;
- the pages stand in titled groups, every page of the desktop's menu among them, the open one marked;
- a visitor finds the way in (it was hidden at every width of a phone);
- Sector Analysis itself, on its made-up data, with the bar of its tabs under their words.
- Broker P&L on its made-up data: its dates in the bar, its notes behind its name, its filters one row (verification/mobile_look/filters_check.mjs has the rest).
- the Terminal on made-up rows: the chart from edge to edge under the bar, its tools at the foot (verification/mobile_look/terminal_check.mjs has the rest).
- the AI Screener on invented answers: New question a button of the bar, its history behind its name (test_ai_screener_phone_browser.py has the rest).
- the Overview, the Watchlist and Corporate Actions on their made-up data: their own pills in the bar (verification/mobile_look/pages_check.mjs has the rest).
Needs EDGE_TEST_POSTGRES_URL, Playwright with EDGE_TEST_CHROMIUM and the pages' packages (npm ci): a page on made-up data is built here, from the code as it is (`fixture_page`)."""
import atexit
import dataclasses
import datetime
import functools
import json
import os
import shutil
import subprocess
import tempfile
from pathlib import Path

import pytest

from app import main
from test_guest import guests  # noqa: F401 - the fixture
from test_principal import on, workers  # noqa: F401 - the fixtures
from test_screener import serve
from test_sector import KEY, URL, chromium_or_skip, launch, owner_signs_in
from test_terminal_access import api  # noqa: F401 - the fixture

ROOT = Path(__file__).resolve().parents[1]
SHOTS = os.environ.get('PHONE_BAR_SHOTS')
STAND_IN = ROOT.parents[1] / 'verification/terminal_api/terminal_look/serve.mjs'     # the Terminal's data service and bucket, on made-up rows
PROBE = """<!doctype html><title>Probe</title><body data-ready="1"><h1 data-page-head>Own head</h1><script src="/sector-app/assets/probe.js"></script>"""
SAYS = """
document.documentElement.dataset.head = parent.document.documentElement.hasAttribute('data-phone-bar') ? 'bar' : 'page';
parent.postMessage({ type: 'edge-head', head: { about: 'What <b>it</b> is', dates: [{ name: 'Prices', at: 'to Wed 30 Dec', short: 'Prices 30 Dec', tone: 'pos' }],
  acts: [{ id: 'date', label: 'Choose the date', icon: 'date', value: '30 Dec', options: [{ id: 'd2', label: '30 Dec', on: true }, { id: 'd1', label: '29 Dec' }] }, { id: 'terminal', label: 'Open in Terminal', icon: 'terminal' }] } }, location.origin);
addEventListener('message', e => { if (e.data?.type === 'head-act') document.body.dataset.act = e.data.id + ':' + (e.data.value ?? ''); });
"""


@functools.cache
def fixture_page(app):
    """The page on its made-up data (`npm run build:fixture`, a second or two), built once a run into a folder of its own: never an older build, and any page
    that has the script is had by its name, with nothing to add where the tests run (ERRORS M1885)."""
    folder = ROOT / app
    if not shutil.which('npm') or not (folder / 'node_modules/vite').is_dir():
        pytest.skip(f"the page's packages are not installed (cd apps/edge-bff/{app} && npm ci)")
    out = Path(tempfile.mkdtemp(prefix=f'made-up-{app}-'))
    atexit.register(shutil.rmtree, out, True)
    run = subprocess.run(['npm', 'run', 'build:fixture', '--', '--outDir', str(out), '--emptyOutDir'], cwd=folder, capture_output=True, text=True, timeout=120)
    assert run.returncode == 0 and (out / 'index.html').is_file(), run.stdout[-1500:] + run.stderr[-1500:]
    return out


def shot(page, name):
    if SHOTS:
        page.wait_for_timeout(300)
        page.screenshot(path=f'{SHOTS}/{name}.png')


def phone(browser, width=390, height=664):
    return browser.new_page(viewport={'width': width, 'height': height}, is_mobile=True, has_touch=True, device_scale_factor=2 if SHOTS else 1)


@pytest.fixture
def site(settings, store, monkeypatch, tmp_path):
    playwright = chromium_or_skip()
    (tmp_path / 'assets').mkdir()
    (tmp_path / 'index.html').write_text(PROBE)
    (tmp_path / 'assets/probe.js').write_text(SAYS)
    (tmp_path / 'silent').mkdir()
    (tmp_path / 'silent/index.html').write_text('<!doctype html><title>Silent</title><body data-ready="1"><h1>Own head</h1>')
    monkeypatch.setattr(main, 'SECTOR_APP', tmp_path)
    monkeypatch.setattr(main, 'WATCHLIST_APP', tmp_path / 'silent')
    local, stop = serve(dataclasses.replace(settings, terminal_url=URL, terminal_proxy_key=KEY), store)
    with playwright.sync_playwright() as pw:
        browser = launch(pw)
        try:
            yield browser, local.origin, monkeypatch
        finally:
            browser.close()
            stop()


def test_the_bar_draws_the_head_a_page_says_and_hands_its_buttons_back(site):
    browser, origin, _ = site
    page = phone(browser)
    owner_signs_in(page, origin)
    page.locator('.topbar').wait_for()
    page.goto(origin + '/sector')
    name = page.locator('h1.page-name > button')
    name.wait_for()
    assert name.locator('span').inner_text() == 'Sector Analysis' and name.locator('small').inner_text() == 'Prices 30 Dec'
    assert page.locator('.topbar [aria-label^="Search"], .topbar .avatar').count() == 0
    name.tap()
    sheet = page.locator('.phone-sheet')
    sheet.wait_for()
    assert 'What <b>it</b> is' in sheet.inner_text() and 'to Wed 30 Dec' in sheet.inner_text()      # words, never markup
    assert all(b['height'] >= 44 for b in (r.bounding_box() for r in sheet.locator('.sheet-row').all()))
    shot(page, 'probe_sheet')
    sheet.locator('.sheet-row', has_text='Choose the date').tap()
    assert sheet.locator('[role=option][aria-selected=true]').inner_text() == '30 Dec'
    sheet.locator('[role=option]', has_text='29 Dec').tap()
    page.frame_locator('iframe.terminal-frame').locator('body[data-act="date:d1"]').wait_for()
    assert page.locator('.phone-sheet').count() == 0
    # a finger's push down closes it, a short one does not
    for by, left in ((40, 1), (160, 0)):
        if not page.locator('.phone-sheet').count():
            name.tap()
        page.wait_for_timeout(350)                                                                 # come in, or gone back
        b = page.locator('.phone-sheet .dialog-head').bounding_box()
        page.mouse.move(b['x'] + 60, b['y'] + 12)
        page.mouse.down()
        page.mouse.move(b['x'] + 60, b['y'] + 12 + by, steps=5)
        page.mouse.up()
        assert page.locator('.phone-sheet').count() == left, by
    # a page that says nothing: its name, no button, no head of the page before
    page.goto(origin + '/watchlist')
    page.locator('div.page-name').wait_for()
    assert page.locator('div.page-name').inner_text() == 'Watchlist' and page.locator('h1.page-name').count() == 0
    assert page.evaluate('() => document.documentElement.scrollWidth') <= 390


def test_the_pages_stand_in_groups_and_none_is_missing(site):
    """the user's option 1 of ten (2026-12-31); a page edge-app.js puts in no group comes last under More (test_lab_tabs.py)"""
    browser, origin, _ = site
    page = phone(browser, height=844)
    owner_signs_in(page, origin)
    page.locator('.topbar .pages-btn').wait_for()
    page.goto(f'{origin}/watchlist')
    page.locator('.topbar .pages-btn').tap()
    page.locator('.pages-group').first.wait_for()
    page.wait_for_timeout(350)
    shot(page, 'menu')
    groups = page.evaluate("() => [...document.querySelectorAll('.pages-group')].map(g => [g.querySelector('.pages-title').textContent, g.getAttribute('aria-label'), [...g.querySelectorAll('button')].map(b => b.textContent)])")
    assert [g[0] for g in groups] == [g[1] for g in groups] == ['Market', 'Stocks', 'Brokers', 'AI and signals']
    assert groups[0][2] == ['Overview', 'Sector Analysis', 'Corporate Actions'] and groups[1][2][:2] == ['Terminal', 'Watchlist'] and groups[3][2][0] == 'Monitor' and groups[3][2][-1] == 'Alerts'
    rail = page.evaluate("() => [...document.querySelectorAll('.side-nav > button[class*=\"nav-\"]')].map(b => b.getAttribute('aria-label'))")
    assert rail and sorted(rail) == sorted(name for g in groups for name in g[2])
    on = page.locator('.pages-group [aria-current=page]')
    assert on.inner_text() == 'Watchlist' and on.evaluate("e => getComputedStyle(e, '::before').width") == '3px'
    # the list says at which end more pages stand, and the open page is never under that mark
    marks = lambda: page.evaluate("() => { const l = document.querySelector('.pages-menu'); return [l.hasAttribute('data-less'), l.hasAttribute('data-more')] }")
    assert marks() == [False, True]
    page.locator('.pages-menu').evaluate('l => l.scrollTo(0, 9999)')
    page.wait_for_timeout(100)
    assert marks() == [True, False]


def test_the_pages_open_from_the_left_with_the_account_under_them(site):
    browser, origin, _ = site
    page = phone(browser)
    owner_signs_in(page, origin)
    button = page.locator('.topbar .pages-btn')
    button.wait_for()
    side = page.locator('.pages-side')
    button.tap()
    page.wait_for_timeout(300)
    box = side.bounding_box()
    assert box['x'] == 0 and box['y'] == 0 and box['height'] == 664 and box['width'] < 390
    assert page.locator('.pages-foot button').all_text_contents()[-2:] == ['Account', 'Sign out']
    assert page.locator('.pages-menu').get_attribute('data-more') is not None                      # more pages than the screen holds: it says so
    for _ in range(40):
        page.keyboard.press('Tab')
    assert page.evaluate('() => !!document.activeElement.closest(".pages-side")')
    page.keyboard.press('Escape')
    page.wait_for_function('() => document.activeElement.className.startsWith("pages-btn")')
    assert side.count() == 0
    button.tap()
    page.touchscreen.tap(370, 400)                                                                 # beside it
    assert side.count() == 0
    button.tap()
    page.wait_for_timeout(300)
    page.mouse.move(200, 300)
    page.mouse.down()
    page.mouse.move(60, 300, steps=5)
    page.mouse.up()
    assert side.count() == 0
    button.tap()
    page.locator('.pages-foot button', has_text='Account').tap()
    page.locator('.phone-sheet [role=menuitem]', has_text='Sign out').wait_for()
    shot(page, 'account')
    page.locator('.phone-sheet .account-settings').tap()
    page.locator('.dialog:not(.phone-sheet)').wait_for()
    page.keyboard.press('Escape')
    button.tap()
    page.locator('.pages-foot button', has_text='Sign out').tap()
    page.locator('#auth-login').wait_for()


def test_a_visitor_finds_the_way_in_on_a_phone(guests, store, monkeypatch, tmp_path):  # noqa: F811
    playwright = chromium_or_skip()
    (tmp_path / 'index.html').write_text('<!doctype html><title>x</title><body>')
    monkeypatch.setattr(main, 'SECTOR_APP', tmp_path)
    local, stop = serve(guests, store)
    try:
        with playwright.sync_playwright() as pw:
            browser = launch(pw)
            try:
                page = phone(browser, 360)
                page.goto(local.origin + '/sector')
                way = page.locator('.topbar .top-actions .btn.primary')
                way.wait_for()
                shot(page, 'visitor')
                b, name = way.bounding_box(), page.locator('.page-name').bounding_box()
                assert b['x'] + b['width'] <= 360 and name['x'] + name['width'] <= b['x'] and page.evaluate('() => document.documentElement.scrollWidth') <= 360
                page.locator('.topbar .pages-btn').tap()
                assert 'Account' not in page.locator('.pages-side').inner_text()
                page.keyboard.press('Escape')
                way.tap()
                page.wait_for_url('**/login')
            finally:
                browser.close()
    finally:
        stop()


@pytest.mark.parametrize('width', [360, 390])
def test_sector_analysis_stands_under_the_bar(site, width):
    browser, origin, monkeypatch = site
    monkeypatch.setattr(main, 'SECTOR_APP', fixture_page('sector'))
    page = phone(browser, width)
    errors = []
    page.on('pageerror', lambda e: errors.append(str(e)))
    owner_signs_in(page, origin)
    page.locator('.topbar').wait_for()
    page.goto(origin + '/sector')
    page.locator('h1.page-name small i').first.wait_for()
    f = page.frames[-1]
    f.locator('#kpis .ktile').first.wait_for()
    page.wait_for_timeout(700)
    shot(page, f'sector_{width}')
    assert not f.locator('.head').is_visible()
    seen = f.evaluate("""() => { const t = document.querySelector('#tabs [aria-selected=true]'), a = getComputedStyle(t, '::after'), v = [...document.querySelectorAll('.ktile .v')].map(e => Math.round(e.getBoundingClientRect().top)),
      l = document.querySelector('.xlg'), w = document.documentElement; return { bar: [parseFloat(a.top), parseFloat(a.height), t.offsetHeight], tabs: document.querySelector('#tabs').getBoundingClientRect().top, v, legend: l.offsetHeight, wide: w.scrollWidth } }""")
    assert seen['bar'][0] + seen['bar'][1] == seen['bar'][2], seen                                  # the bar of the open tab ends the tab: under the word
    assert seen['tabs'] <= 2 and seen['v'][0] == seen['v'][1] and seen['v'][2] == seen['v'][3] and seen['legend'] <= 32 and seen['wide'] <= width, seen
    before = page.locator('h1.page-name small').inner_text()
    page.locator('h1.page-name > button').tap()
    shot(page, f'sector_sheet_{width}')
    page.locator('.sheet-row', has_text='Choose the date').tap()
    shot(page, f'sector_dates_{width}')
    page.locator('.phone-sheet [role=option]').nth(1).tap()
    page.wait_for_function('was => document.querySelector("h1.page-name small")?.innerText !== was', arg=before, timeout=8000)
    f.locator('#tabs [data-t=rs]').tap()
    page.wait_for_timeout(500)
    shot(page, f'sector_rs_{width}')
    assert errors == []


def test_broker_pnl_stands_under_the_bar_with_its_filters_in_one_row(site):
    browser, origin, monkeypatch = site
    monkeypatch.setattr(main, 'BROKER_PNL_APP', fixture_page('broker_pnl'))
    page = phone(browser)
    errors = []
    page.on('pageerror', lambda e: errors.append(str(e)))
    owner_signs_in(page, origin)
    page.locator('.topbar').wait_for()
    page.goto(origin + '/broker_pnl')
    page.locator('h1.page-name small i').nth(1).wait_for()
    f = page.frames[-1]
    f.locator('.pf-chip').first.wait_for()
    page.wait_for_timeout(600)
    shot(page, 'pnl')
    assert not f.locator('.head').is_visible() and f.locator('.pf-row').bounding_box()['height'] <= 54
    page.locator('h1.page-name > button').tap()
    assert page.locator('.phone-sheet .sheet-date').count() == 2 and page.locator('.phone-sheet .sheet-note').count() >= 1
    shot(page, 'pnl_sheet')
    page.keyboard.press('Escape')
    f.locator('.pf-all').tap()
    f.locator('.pf-f').wait_for()
    shot(page, 'pnl_filters')
    assert errors == []


def test_a_box_comes_from_below_and_back_closes_it_before_the_page(site):
    """The phone QA of 2027-01-01 (verification/mobile_qa/REPORT.md): a box a page opens (shared/phone-box.ts) is whole on the screen with its x, the page behind it
    stands still, and the phone's Back closes what is in front (static/edge-app.js, backCloses): the box, then the menu, then the page. A box closed otherwise leaves
    nothing in the history. On the real pages' made-up data; a list higher than the screen (finding 1) is Broker P&L's."""
    browser, origin, monkeypatch = site
    monkeypatch.setattr(main, 'OVERVIEW_APP', fixture_page('overview'))
    monkeypatch.setattr(main, 'BROKER_PNL_APP', fixture_page('broker_pnl'))
    page = phone(browser)
    errors = []
    page.on('pageerror', lambda e: errors.append(str(e)))
    owner_signs_in(page, origin)
    page.locator('.topbar').wait_for()
    page.goto(origin + '/watchlist')
    page.locator('.topbar .pages-btn').tap()
    page.locator('.pages-group .pages-overview').tap()
    page.locator('h1.page-name small i').nth(1).wait_for()
    at = lambda: page.evaluate('location.pathname')  # noqa: E731
    f = page.frames[-1]
    custom = f.locator('button', has_text='Custom').first
    custom.tap()
    f.locator('.cpop .pw-x').wait_for()
    b = f.evaluate("() => { const r = document.querySelector('.cpop').getBoundingClientRect(); return [r.left, innerWidth - r.right, innerHeight - r.bottom, document.querySelectorAll('[data-pw-held]').length] }")
    assert [round(x) for x in b[:3]] == [0, 0, 0] and b[3] >= 1, b
    page.wait_for_timeout(300)
    shot(page, 'box')
    page.go_back()
    f.locator('.cpop').wait_for(state='hidden')
    assert at() == '/overview'
    page.wait_for_timeout(600)
    page.locator('.topbar .pages-btn').tap()
    page.locator('.pages-group').first.wait_for()
    page.wait_for_timeout(400)
    page.go_back()
    page.locator('.pages-group').first.wait_for(state='detached')
    assert at() == '/overview'
    page.wait_for_timeout(600)
    custom.tap()
    f.locator('.cpop .pw-x').tap()
    f.locator('.cpop').wait_for(state='hidden')
    page.wait_for_timeout(600)
    page.go_back()
    page.wait_for_function("location.pathname === '/watchlist'")
    page.goto(origin + '/broker_pnl')
    page.locator('h1.page-name small i').nth(1).wait_for()
    f = page.frames[-1]
    f.locator('.tkq-b').tap()
    f.locator('.pk .pw-x').wait_for()
    ends = f.evaluate("() => [...document.querySelectorAll('.pk .pk-no, .pk .pk-ok, .pk .pw-x')].map(e => e.getBoundingClientRect()).map(r => r.top >= 0 && r.bottom <= innerHeight)")
    assert ends == [True] * 3
    shot(page, 'box_high')
    f.locator('.pk .pk-no').tap()
    f.locator('.pk').wait_for(state='detached')
    f.get_by_label('Expand broker cost chart').tap()
    f.locator('.xw .xs-chip').first.wait_for()
    assert f.locator('.xw .fw-k').bounding_box()['height'] <= 110
    f.locator('.xw .xs-chip', has_text='Period').tap()
    f.locator('.ps .ps-li', has_text='6M').tap()
    f.locator('.xw .xs-chip', has_text='6M').wait_for()
    page.go_back()
    f.locator('.xw').wait_for(state='detached')
    assert at() == '/broker_pnl' and errors == []


def test_back_takes_one_box_at_a_time_whatever_the_page_did_to_the_history(site):
    """Three ways the phone's Back went wrong (ERRORS M1996): two quick ones over a list over a window left the page; a page with addresses of its own (the Radar) lost its
    page instead of its menu; an address replaced in place made the next Back skip a page."""
    browser, origin, monkeypatch = site
    monkeypatch.setattr(main, 'BROKER_PNL_APP', fixture_page('broker_pnl'))
    monkeypatch.setattr(main, 'RADAR_APP', fixture_page('radar'))
    page = phone(browser)
    errors = []
    page.on('pageerror', lambda e: errors.append(str(e)))
    owner_signs_in(page, origin)
    page.locator('.topbar').wait_for()
    at = lambda: page.evaluate('location.pathname')  # noqa: E731

    def menu(name):
        page.locator('.topbar .pages-btn').tap()
        page.locator(f'.pages-group .pages-{name}').tap()
    page.goto(origin + '/watchlist')
    menu('broker_pnl')
    page.locator('h1.page-name small i').nth(1).wait_for()
    f = page.frames[-1]
    f.get_by_label('Expand broker cost chart').tap()
    f.locator('.xw .xs-chip', has_text='Period').tap()
    f.locator('.ps .ps-li').first.wait_for()
    page.wait_for_timeout(300)
    page.evaluate('() => { history.back(); setTimeout(() => history.back(), 120) }')
    f.locator('.xw').wait_for(state='detached')
    page.wait_for_timeout(600)
    assert at() == '/broker_pnl' and not f.locator('.ps').count()
    page.go_back()
    page.wait_for_function("location.pathname === '/watchlist'")

    menu('radar')
    f = page.wait_for_selector('iframe[src*="/radar-app/"]').content_frame()
    page.wait_for_timeout(500)
    f.evaluate("location.replace('?data=madeup')")                  # its own made-up files; no entry of the history
    f.locator('[data-open]').first.wait_for()
    f.locator('[data-open]').first.evaluate("e => { location.hash = '#/filter/' + e.dataset.open }")
    f.wait_for_function("location.hash.startsWith('#/filter/')")
    page.locator('.topbar .pages-btn').tap()                       # a box opened and closed otherwise: its entry stays
    page.locator('.pages-group').first.wait_for()
    page.wait_for_timeout(300)
    page.touchscreen.tap(385, 400)
    page.locator('.pages-group').first.wait_for(state='detached')
    first = f.evaluate('location.hash')
    f.evaluate("location.hash += '?s=again'")
    page.wait_for_timeout(500)
    here = f.evaluate('location.hash')
    assert here != first
    f.locator('[aria-haspopup="listbox"]').first.evaluate('e => e.click()')
    f.locator('.menu.pf-win').wait_for()
    page.wait_for_timeout(400)
    page.go_back()
    f.locator('.menu.pf-win').wait_for(state='detached')
    page.wait_for_timeout(500)
    assert f.evaluate('location.hash') == here and at() == '/radar'

    page.goto(origin + '/watchlist')
    page.locator('.topbar').wait_for()
    page.locator('.topbar .pages-btn').tap()
    page.locator('.pages-group').first.wait_for()
    page.wait_for_timeout(400)
    page.touchscreen.tap(385, 400)
    page.locator('.pages-group').first.wait_for(state='detached')
    # signed in at an address with no page of its own: the frame puts the landing page's in its place (ERRORS M1084)
    page.evaluate("history.replaceState(history.state, '', '/login'); dispatchEvent(new PopStateEvent('popstate'))")
    page.wait_for_function("!['/login', '/watchlist'].includes(location.pathname)")
    landing = at()
    menu('broker_pnl')
    page.wait_for_function("location.pathname === '/broker_pnl'")
    page.wait_for_timeout(500)
    page.go_back()
    page.wait_for_timeout(700)
    assert at() == landing and errors == []


def made_up(folder):
    days = [d for d in (datetime.date(2026, 1, 5) + datetime.timedelta(n) for n in range(300)) if d.weekday() < 5]
    rows = [[str(d), 4000 + n % 40 * 10, 4060 + n % 40 * 10, 3960 + n % 40 * 10, 4020 + n % 40 * 10, 10 ** 7] for n, d in enumerate(days)]
    for ticker in ('BBRI', 'IHSG'):
        (folder / f'px_{ticker}.json').write_text(json.dumps({'rows': rows}))
    (folder / 'bk_BBRI.json').write_text(json.dumps({'rows': [[r[0], 'YP', i, 'Regular', 2e9, 1e9, 5000, 2500, False, 9, 9] for r in rows[:-5] for i in ('Domestic', 'Foreign')]}))
    return days[-1], days[-6]


def test_the_terminal_stands_from_edge_to_edge_with_its_tools_at_the_foot(site, tmp_path):
    if not (ROOT / 'static/terminal-app/index.html').is_file() or not shutil.which('node'):
        pytest.skip('the Terminal is not built (cd apps/edge-bff/terminal && npm run build)')
    data = tmp_path / 'rows'
    data.mkdir()
    prices, brokers = made_up(data)
    code = f"import {{ serve }} from {json.dumps(STAND_IN.as_uri())}; console.log((await serve({json.dumps(str(data))}, 'BBRI')).origin)"
    node = subprocess.Popen(['node', '--input-type=module', '-e', code], stdout=subprocess.PIPE, text=True)
    try:
        there = node.stdout.readline().strip()
        browser, origin, _ = site
        page = phone(browser)
        errors = []
        page.on('pageerror', lambda e: errors.append(str(e)))
        owner_signs_in(page, origin)
        page.locator('.topbar').wait_for()

        def relay(route):
            asked = route.request
            got = page.context.request.fetch(there + '/' + asked.url.split('/', 3)[3], method=asked.method, data=asked.post_data, headers={'content-type': 'application/json'})
            kept = {k: v for k, v in got.headers.items() if k.lower() not in ('content-length', 'content-encoding')}
            route.fulfill(status=got.status, headers=kept, body=got.body().replace(there.encode(), origin.encode()))
        page.route('**/api/terminal/**', relay)
        page.route('**/bucket/**', relay)
        page.goto(origin + '/terminal')
        page.locator('h1.page-name small i').nth(1).wait_for(timeout=20000)
        said = page.locator('h1.page-name').inner_text()
        assert f'Prices {prices.day} {prices:%b}' in said and f'Broker {brokers.day} {brokers:%b}' in said
        f = page.frames[-1]
        f.locator('.ph-bar').wait_for()
        page.wait_for_timeout(800)
        shot(page, 'terminal')
        left, _, right = f.evaluate("[...document.querySelector('#chart tr').children].map(e => e.offsetWidth)")
        assert left < 60 and right == 0
        assert f.evaluate("getComputedStyle(document.querySelector('.tvbar')).visibility") == 'hidden'
        assert f.evaluate("document.querySelector('.ph-bar').getBoundingClientRect().bottom") == f.evaluate('innerHeight')
        f.locator('.ph-bar button').nth(3).tap()
        assert f.locator('.ps .ph-ind').count() == 1
        assert errors == []
    finally:
        node.kill()


def test_the_ai_screener_has_new_question_in_the_bar_and_its_history_behind_its_name(site):
    import test_ai_screener_browser as answers
    if not (ROOT / 'static/ai_screener-app/index.html').is_file():
        pytest.skip('the AI Screener is not built (cd apps/edge-bff/ai_screener && npm run build)')
    browser, origin, _ = site
    for width in (390, 360):
        page = phone(browser, width)
        errors = []
        page.on('pageerror', lambda e: errors.append(str(e)))
        owner_signs_in(page, origin)
        page.locator('.topbar').wait_for()

        def session(route):
            got = route.fetch()
            route.fulfill(response=got, json={**got.json(), 'lab_tabs': [{'id': 'ai_screener', 'label': 'AI Screener', 'path': '/ai_screener', 'app': '/ai_screener-app/', 'icon': ['M4 20h16']}]})
        page.route('**/api/v1/auth/session', session)
        page.route('**/ai_screener-app/**', answers.serve)
        page.route('**/api/ai-screener/**', answers.serve)
        page.route(origin + '/ai_screener', lambda route: route.fulfill(response=route.fetch(url=origin + '/sector')))
        page.goto(origin + '/ai_screener')
        page.locator('h1.page-name small i').first.wait_for()
        f = page.frames[-1]
        f.locator('.hello').wait_for()
        f.fill('.cp textarea', 'RSI di bawah 40')
        f.press('.cp textarea', 'Enter')
        f.locator('.an .by').wait_for()
        page.wait_for_timeout(500)
        shot(page, f'ai_{width}')
        box, name = page.locator('.topbar').bounding_box(), page.locator('h1.page-name').bounding_box()
        assert box['height'] == 52 and page.evaluate('document.documentElement.scrollWidth <= innerWidth')
        # what stands in the bar is whole: a date that has no room is not there, never a part of it
        assert page.evaluate("""() => { const b = document.querySelector('h1.page-name small'), r = b.getBoundingClientRect(); return [...b.children].every(i => { const q = i.getBoundingClientRect(); return i.scrollWidth <= i.clientWidth && (q.right <= r.right + 1 && q.top < r.bottom || q.top >= r.bottom - 1) }) }""")
        new = page.locator('.top-actions button[aria-label="New question"]')
        assert new.bounding_box()['x'] >= name['x'] + name['width'] - 1
        page.locator('h1.page-name > button').tap()
        assert page.locator('.phone-sheet .sheet-row').all_inner_texts() == ['Open the history'] and 'a typo can be read as something else' in page.locator('.phone-sheet').inner_text()
        shot(page, f'ai_sheet_{width}')
        page.locator('.phone-sheet .sheet-row').tap()
        f.locator('#hist:not([hidden]) .hy-r').first.wait_for()
        new.tap()
        f.locator('.hello').wait_for()
        assert not f.locator('.me').count() and not f.locator('#hist').is_visible()
        assert errors == []
        page.close()


@pytest.mark.parametrize('tab, app, dates', [('overview', 'OVERVIEW_APP', ['Prices 27 Nov', 'Broker 27 Nov']), ('watchlist', 'WATCHLIST_APP', ['Prices 13 Nov', 'Broker 9 Nov']), ('corp_actions', 'CORP_ACTIONS_APP', None)])
def test_a_page_says_its_own_pills_in_the_bar(site, tab, app, dates):
    browser, origin, monkeypatch = site
    monkeypatch.setattr(main, app, fixture_page(tab))
    page = phone(browser)
    errors = []
    page.on('pageerror', lambda e: errors.append(str(e)))
    owner_signs_in(page, origin)
    page.locator('.topbar').wait_for()
    page.goto(f'{origin}/{tab}')
    page.locator('h1.page-name small i').nth(1).wait_for()
    f = page.frames[-1]
    page.wait_for_timeout(600)
    shot(page, tab)
    said = page.locator('h1.page-name small i').all_inner_texts()
    assert said == dates if dates else len(said) == 2 and said[0].startswith('Events ')
    assert not f.locator('h1').first.is_visible() and page.evaluate('document.documentElement.scrollWidth <= innerWidth') and f.evaluate('document.documentElement.scrollWidth <= innerWidth')
    page.locator('h1.page-name > button').tap()
    shot(page, tab + '_sheet')
    if tab == 'overview':
        was = f.locator('#kpis').inner_text()
        page.locator('.phone-sheet .sheet-row', has_text='Choose the date').tap()
        page.locator('.phone-sheet [role=option]').nth(1).tap()
        page.wait_for_function("t => document.querySelector('h1.page-name small i').textContent !== t", arg=dates[0])
        assert f.locator('#kpis').inner_text() != was
    assert errors == []
