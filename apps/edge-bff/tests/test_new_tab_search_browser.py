"""UD715 b (the user 2026-12-26: "Kerjakan pencarian koin"): a coin is found and opened from the search of a new tab, in the real shell with a real
edge-bff and its database. The rule both searches share is terminal/tests/data/instruments.test.ts. Here:
- the administrator of the beta finds a coin by its symbol and its name, with its pair, its logo, its exchange and its market, a stock beside it as before;
  every list leaves with the first letter and once only; the chosen coin stands in its tab, in the loading words and in Recently opened by its pair from the
  first frame (never BTC, then BTCUSDT; KNOWN SLOP KS-33), and its Terminal draws it;
- a paid account of the live site, where nobody holds the asset door (lab), asks for none of its lists and finds the stocks as before.
Needs EDGE_TEST_POSTGRES_URL, Playwright with EDGE_TEST_CHROMIUM and the built Terminal, Screener and Radar pages."""
import dataclasses
import re

import pytest

from e2e_people import PINNED_ROOM, Live, browser_context, sign_in
from test_principal import make_user
from test_workspace_tabs_browser import beta_chromium, needs_builds

playwright = pytest.importorskip('playwright.sync_api')
ROWS = '''() => [...document.querySelectorAll('.ws-res .ws-row')].map(r => ({ t:r.querySelector('.ws-ticker').innerText, n:r.querySelector('.ws-company')?.innerText,
  s:r.querySelector('.ws-sector')?.innerText, m:r.querySelector('.ws-market')?.innerText, logo:r.querySelector('img')?.getAttribute('src') || null, drawn:!!r.querySelector('img')?.naturalWidth }))'''
# every text the active tab and the loading words had, frame by frame
SEEN = '''() => { const seen = window.__seen = []; const look = () => { const t = document.querySelector('.ws-tab.on b')?.innerText, l = document.querySelector('.ws-load:not([hidden])')?.innerText;
  for (const x of [t && 'tab ' + t, l && 'load ' + l]) if (x && !seen.includes(x)) seen.push(x); requestAnimationFrame(look) }; look() }'''


@pytest.fixture
def site(request, settings, store, monkeypatch):
    needs_builds()
    change = dict(request.param)
    live = Live(dataclasses.replace(settings, **change.pop('settings', {})), store, monkeypatch, **change)
    live.terminal.asset_shelf('BTC', 'BBX', 'BBY', 'BBZ', 'BBV', 'BBW')
    yield live
    live.close()


@pytest.fixture
def page(site):
    with playwright.sync_playwright() as pw:
        browser = pw.chromium.launch(executable_path=beta_chromium(), headless=True, args=site.terminal.browser_args())
        ctx = browser_context(browser)
        ctx.add_init_script(PINNED_ROOM)
        page = ctx.new_page()
        page.lists, page.errors = [], []
        page.on('request', lambda r: page.lists.append(r.url.split('/reference/')[1]) if '/reference/' in r.url and r.frame == page.main_frame else None)
        page.on('pageerror', lambda e: page.errors.append(str(e)))
        yield page
        browser.close()


def new_tab(page, typed):
    page.wait_for_selector('.edge-ws[data-ws="on"] .ws-tab', timeout=20000)
    page.locator('.ws-add').click(timeout=5000)
    page.locator('.ws-ntp input').press_sequentially(typed, delay=30)


def found(page, first):
    page.wait_for_function('t => document.querySelector(".ws-res .ws-row .ws-ticker")?.innerText === t', arg=first, timeout=15000)
    return page.evaluate(ROWS)


@pytest.mark.parametrize('site', [{'multiuser': False}], indirect=True)
def test_a_coin_is_found_and_opened_from_a_new_tab(site, page):
    page.goto(site.origin + '/monitor')
    page.locator('#auth-login').fill('owner'); page.locator('#auth-password').fill('local-test-password')
    page.get_by_role('button', name='Sign In', exact=True).click()
    page.wait_for_function('() => window.Edge && Edge.auth !== null')
    page.goto(site.origin + '/radar')
    new_tab(page, 'btc')
    rows = found(page, 'BTCUSDT')
    assert [(r['t'], r['n'], r['s'], r['m']) for r in rows] == [('BTCUSDT', 'Coin BTC', 'Binance', 'Crypto')], rows
    assert re.fullmatch(r'/api/terminal/v1/logo/CRYPTO%3ABTC\?v=[0-9a-f]{12}', rows[0]['logo']), rows
    page.wait_for_function(f'() => ({ROWS})()[0].drawn', timeout=5000)
    assert sorted(page.lists) == ['asset_logos', 'assets', 'fixed_income', 'logos', 'tickers'], 'each list once, for three letters typed'

    # a stock and a coin stand in one list, a stock written as before
    page.locator('.ws-ntp input').fill('bb')
    rows = found(page, 'BBCA')
    assert [r['t'] for r in rows] == ['BBCA', 'BBRI', 'BBXUSDT', 'BBYUSDT', 'BBZUSDT', 'BBVUSDT', 'BBWUSDT'] and rows[0]['m'] == 'IDX · Equity', rows
    # the list at rest ends between two rows (UI_TABLES_LAYOUT.md T2), and no row's text is cut by its height
    cut = page.evaluate('''() => { const b = document.querySelector('.ws-res'), r = b.getBoundingClientRect(), end = r.top + b.clientTop + b.clientHeight;
        const rows = [...b.querySelectorAll('.ws-row')]; return { over:b.scrollHeight > b.clientHeight, cut:rows.filter(x => { const q = x.getBoundingClientRect(); return q.top < end - .5 && q.bottom > end + .5 }).length,
          whole:rows.filter(x => x.getBoundingClientRect().bottom <= end).length, tight:rows.filter(x => x.scrollHeight > x.clientHeight).length } }''')
    assert cut == {'over': True, 'cut': 0, 'whole': 6, 'tight': 0}, cut
    page.locator('.ws-ntp input').fill('coin btc')
    found(page, 'BTCUSDT')

    page.evaluate(SEEN)
    page.keyboard.press('Enter')
    page.wait_for_function("() => decodeURIComponent(location.pathname + location.search) === '/terminal?s=CRYPTO:BTC'")
    page.wait_for_function('''() => { const w = document.querySelector('.ws-frame.on')?.contentWindow;
        return w?.document.getElementById('symText')?.textContent === 'BTCUSDT' && !w.document.querySelector('.ml-boot') }''', timeout=30000)
    page.wait_for_function("() => document.querySelector('.ws-tab.on .ws-px') && document.querySelector('.ws-load')?.hidden !== false", timeout=10000)
    names = [x for x in page.evaluate('__seen') if 'New tab' not in x]
    assert set(names) == {'tab BTCUSDT', 'load Loading BTCUSDT'}, names
    assert page.locator('.ws-tab.on img.ws-tab-logo').count() == 1

    new_tab(page, 'x')
    page.locator('.ws-ntp input').fill('')
    assert page.locator('.ws-rc b', has_text='BTCUSDT').count() == 1 and page.locator('.ws-rc img').count() == 1
    assert len(page.lists) == 5, page.lists
    assert page.errors == []


@pytest.mark.parametrize('site', [{'workspace_tabs': True, 'settings': {'site': 'live', 'orc_url': '', 'orc_key': '', 'prelaunch_enabled': False}}], indirect=True)
def test_an_account_without_the_asset_door_asks_for_none_of_it(site, page):
    make_user(site.store, 'paid_user', 'a long enough password')
    site.subscribe('paid_user', 'paid')
    sign_in(page, site, 'paid_user', 'a long enough password')
    page.wait_for_function('() => window.Edge && Edge.auth?.access?.capabilities?.includes("terminal.view")')
    new_tab(page, 'bb')
    assert [r['t'] for r in found(page, 'BBCA')] == ['BBCA', 'BBRI']
    page.locator('.ws-ntp input').fill('btc')
    page.wait_for_selector('.ws-res .ws-empty')
    assert not [x for x in page.lists if 'asset' in x] and 'tickers' in page.lists, page.lists
    assert page.errors == []
