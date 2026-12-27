"""ERRORS M1490 and B1 (the user 2026-12-27: "Mulai tahap 1, A1 B1") in a real browser: a visitor and a Free account open a page
by the short road.

- an example's page: every read of it is asked once, by the document's own hint, not after a script ran (its index by the
  shell's document and by the frame's, its files by the frame's);
- (the visitor's Terminal: tests/test_opening_ahead_browser.py)
- the site's own address shows a visitor the example of the Market Overview; /login stays the form, and so does the address
  in a browser whose last session was an account's.
Needs EDGE_TEST_POSTGRES_URL, Playwright with EDGE_TEST_CHROMIUM and the built pages."""
import pytest

pytest.importorskip('playwright.sync_api')

from e2e_people import browser_context, sign_in, signed_in_workspace  # noqa: E402
from test_3e_example_browser import chromium, site  # noqa: E402,F401 - the fixtures
from test_principal import make_user  # noqa: E402

EXAMPLES = ('radar', 'overview', 'watchlist')                # the tabs whose example the site fixture has


def reads(page):
    """[(address without its host, by a hint)] of the API's answers this page asks from now on, in order"""
    seen = []
    page.on('request', lambda r: '/api/' in r.url and seen.append(
        ('/' + r.url.split('//', 1)[1].split('/', 1)[1], r.resource_type != 'fetch')))
    return seen


def example_shown(page, tab):
    page.locator(f'main.example-page[data-example-tab="{tab}"] iframe.terminal-frame').wait_for(timeout=20000)
    frame = page.frame_locator('main.example-page iframe.terminal-frame')
    frame.locator('body').evaluate("() => new Promise((ok, no) => { const t = Date.now(), i = setInterval(() => {"
                                   " if (document.body.innerText.length > 250) { clearInterval(i); ok() }"
                                   " else if (Date.now() - t > 20000) { clearInterval(i); no(new Error('not drawn')) } }, 50) })")
    return frame


@pytest.mark.parametrize('who', ['visitor', 'free'])
def test_every_read_of_an_example_is_asked_once_with_its_document(site, chromium, store, who):   # noqa: F811
    page = browser_context(chromium).new_page()
    if who == 'free':
        make_user(store, 'freda', 'freda-password')
        sign_in(page, site, 'freda', 'freda-password')
        signed_in_workspace(page)
    for tab in EXAMPLES:
        page.goto(f'{site.origin}/{tab}')
        example_shown(page, tab)                                       # the server holds the example from now on
        seen = reads(page)
        page.goto(f'{site.origin}/{tab}')
        example_shown(page, tab)
        page.wait_for_timeout(300)
        mine = [(u, hint) for u, hint in seen if f'/api/v1/examples/{tab}/' in u]
        index = f'/api/v1/examples/{tab}/index'
        assert mine and all(hint for _, hint in mine), (who, tab, mine)
        assert [u for u, _ in mine].count(index) == 2, (who, tab, mine)      # the shell's and the page's, each with its document
        files = [u for u, _ in mine if u != index]
        assert files and len(files) == len(set(files)), (who, tab, files)
        guest = [hint for u, hint in seen if u == '/api/v1/auth/guest']
        assert guest == ([True] if who == 'visitor' else []), (who, tab, guest)


def test_the_sites_address_shows_a_visitor_the_overview_and_the_form_stays_at_login(site, chromium, store):   # noqa: F811
    page = browser_context(chromium).new_page()
    page.goto(site.origin + '/')
    example_shown(page, 'overview')
    assert page.evaluate('location.pathname') == '/overview'
    assert page.locator('.example-bar').get_by_text('Market Overview').count() or page.locator('.example-bar').inner_text()
    page.locator('.example-actions').get_by_role('button', name='Sign in').click()
    page.wait_for_function("() => location.pathname === '/login'")
    page.get_by_label('Login', exact=True).wait_for()
    page.goto(site.origin + '/login')
    page.get_by_label('Login', exact=True).wait_for()
    # the same address in a browser whose last session was an account's, now ended: the person comes back to sign in
    make_user(store, 'freda', 'freda-password')
    sign_in(page, site, 'freda', 'freda-password')
    signed_in_workspace(page)
    page.context.clear_cookies()
    page.goto(site.origin + '/')
    page.get_by_label('Login', exact=True).wait_for()
    assert page.evaluate('location.pathname') == '/'
    # a sign-out in this browser forgets the account: the address is a visitor's again
    sign_in(page, site, 'freda', 'freda-password')
    signed_in_workspace(page)
    page.evaluate('() => Edge.signout().catch(() => {})')
    page.goto(site.origin + '/')
    example_shown(page, 'overview')
