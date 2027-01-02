"""EXEC-VISITOR-LIVE (the user 2027-01-02: "pakai yang ini"): what a press on something closed opens, in a real browser (harness: tests/e2e_people.py): static/edge-gate.js over the page, blurred and out of reach behind it.

- a visitor signs in, makes an account with the emailed code, or sets a new password there, by the account pages' own steps, and stays on the page it pressed; a refusal is said in the box; registration closed shows no form of it;
- nothing in a visitor's box speaks of a plan; the Free plan's box leads to the page of the plans and back, where nothing can be chosen yet;
- X, Escape and "Not now" leave everything as it was; the mailbox and the switch (EDGE_VISITOR_VIEW=old) keep the box of before.

Needs EDGE_TEST_POSTGRES_URL, Playwright with EDGE_TEST_CHROMIUM and the built Terminal page."""
import dataclasses
import re

import pytest

playwright = pytest.importorskip('playwright.sync_api')

from e2e_people import CHROMIUM, PASSWORD, Live, browser_context, last_code, register, shell_navigate, terminal_drawn  # noqa: E402
from test_guest_browser import CONTACT, chromium, locked_box, search_and_choose  # noqa: E402,F401

WHERE = "() => [location.pathname, document.querySelectorAll('.gate').length, [...document.body.children].filter(e => e.inert).length]"
PERSON = {'first': 'Ana', 'last': 'Putri', 'user': 'ana_gate', 'email': 'ana.gate@example.com', 'phone': '0812 3456 7890', 'pass': PASSWORD, 'again': PASSWORD}


@pytest.fixture
def live(settings, store, monkeypatch):
    on = Live(dataclasses.replace(settings, guests_enabled=True, upgrade_contact=CONTACT), store, monkeypatch)
    on.terminal.apply_header = True
    try:
        yield on
    finally:
        on.close()


def gate(page, screen, seconds=10):
    box = page.locator(f'.gate[data-screen="{screen}"] .g-dlg')
    box.wait_for(timeout=seconds * 1000)
    return box


def at_terminal(page, site):
    page.goto(site.origin + '/terminal')
    drawn, text = terminal_drawn(page)
    assert drawn, text[:300]


def fill(page, **values):
    for name, value in values.items():
        page.locator(f'#gate-{name}').fill(value)


class page_of:
    """A page of a second site of the test (its own Terminal answers need that site's browser arguments)."""
    def __init__(self, browser, site):
        self.browser = browser.browser_type.launch(executable_path=CHROMIUM, headless=True, args=site.terminal.browser_args())

    def __enter__(self):
        return browser_context(self.browser).new_page()

    def __exit__(self, *_):
        self.browser.close()


def test_a_visitor_makes_an_account_in_the_box_and_stays(live, chromium):  # noqa: F811
    page = browser_context(chromium).new_page()
    at_terminal(page, live)
    search_and_choose(page, 'BBRI')
    box = gate(page, 'register')
    assert not re.search(r'paid|plan|upgrade|free', box.inner_text(), re.I)
    # the page behind is blurred, darkened and out of reach; the focus is in the box
    assert 'blur(9px)' in page.locator('.gate .g-ov').evaluate('e => getComputedStyle(e).backdropFilter')
    assert page.evaluate(WHERE)[2] >= 1 and page.evaluate("() => !!document.activeElement.closest('.gate')")
    fill(page, **{**PERSON, 'again': 'another password'})
    page.locator('.gate .g-go').click()
    assert 'not the same' in page.locator('.gate [data-f=password_repeat] small').inner_text()
    fill(page, again=PASSWORD)
    page.locator('.gate .g-go').click()
    gate(page, 'verify')
    assert '5 minutes' in page.locator('.gate .g-lead').inner_text()
    fill(page, code='000000')                                       # six digits send themselves
    page.locator('.gate .g-bad small, .gate .g-err:not([hidden])').first.wait_for(timeout=10000)
    fill(page, code=last_code(live.store, PERSON['email']))
    gate(page, 'done')
    page.get_by_role('button', name='Continue to EDGE').click()
    page.wait_for_function("() => !document.querySelector('.gate') && Edge.auth?.username === 'ana_gate'")
    assert page.evaluate(WHERE) == ['/terminal', 0, 0]


def test_a_visitor_signs_in_or_sets_a_new_password_in_the_box(live, chromium):  # noqa: F811
    register(browser_context(chromium).new_page(), live, 'gate_two', 'gate.two@example.com')
    page = browser_context(chromium).new_page()
    at_terminal(page, live)
    search_and_choose(page, 'BBRI')
    gate(page, 'register').get_by_role('button', name='Sign in').click()
    gate(page, 'signin')
    fill(page, login='gate_two', spass='not the password')
    page.locator('.gate .g-go').click()
    page.locator('.gate .g-err:not([hidden]), .gate .g-bad small').first.wait_for(timeout=10000)
    assert page.locator('#gate-login').input_value() == 'gate_two'
    page.get_by_role('button', name='Forgot password?').click()
    gate(page, 'forgot')
    fill(page, femail='gate.two@example.com')
    page.locator('.gate .g-go').click()
    gate(page, 'reset')
    fill(page, **{'code': last_code(live.store, 'gate.two@example.com'), 'pass': PASSWORD + ' new', 'again': PASSWORD + ' new'})
    page.locator('.gate .g-go').click()
    assert 'Your password was changed' in gate(page, 'signin').inner_text()
    fill(page, login='gate_two', spass=PASSWORD + ' new')
    page.locator('.gate .g-go').click()
    page.wait_for_function("() => Edge.auth?.username === 'gate_two' && !document.querySelector('.gate[data-gate]')")
    assert page.evaluate('() => location.pathname') == '/terminal'


def test_registration_closed_shows_sign_in_alone(settings, store, monkeypatch, chromium, live):  # noqa: F811
    pre = Live(dataclasses.replace(settings, guests_enabled=True, prelaunch_enabled=True), store, monkeypatch)
    pre.terminal.apply_header = True
    try:
        with page_of(chromium, pre) as page:
            at_terminal(page, pre)
            search_and_choose(page, 'BBRI')
            box = gate(page, 'signin')
            assert 'Registration opens soon' in box.inner_text() and page.locator('.gate [data-go=register]').count() == 0
    finally:
        pre.close()


def test_the_free_plans_box_leads_to_the_plans_and_back(live, chromium):  # noqa: F811
    page = browser_context(chromium).new_page()
    register(page, live, 'gate_free', 'gate.free@example.com')
    shell_navigate(page, '/terminal')
    drawn, text = terminal_drawn(page)
    assert drawn, text[:300]
    for way in ('X', 'Escape', 'Not now'):
        search_and_choose(page, 'TLKM')
        box = gate(page, 'flow')
        assert 'Illustration, not real figures' in box.inner_text() and not re.search(r'institution|retail|TLKM|Telkom', box.inner_text(), re.I)
        if way == 'Escape':
            page.keyboard.press('Escape')
        else:
            (page.locator('.gate .g-x') if way == 'X' else page.get_by_role('button', name='Not now')).click()
        page.wait_for_function("() => !document.querySelector('.gate')")
        assert page.evaluate(WHERE)[1:] == [0, 0]
        assert page.frame_locator('iframe.terminal-frame').locator('#symText').inner_text() == 'BBCA'
    search_and_choose(page, 'TLKM')
    gate(page, 'flow').get_by_role('button', name='See plans').click()
    page.wait_for_function("() => location.pathname === '/plans' && document.querySelector('.gate.g-page')")
    assert page.evaluate('() => document.title') == page.evaluate('() => EdgeLabels.pages.plans')
    table = page.locator('.gate .g-cmp')
    assert table.locator('td').count() == 1 and table.locator('td').inner_text() == 'Coming soon'
    assert page.locator('.gate .g-plan .g-primary:disabled').count() == 2 and page.locator('.gate .g-plan .g-primary').count() == 2
    # each page by its name in the rail, never by its id; on a phone the plans stand under one another, every word whole
    names = table.locator('tbody th').all_inner_texts()
    assert 'Corporate Actions' in names and not [x for x in names if re.fullmatch(r'[a-z0-9_]+', x)], names
    page.set_viewport_size({'width': 360, 'height': 740})
    cut = page.evaluate('''() => [...document.querySelectorAll('.gate .g-plan, .gate .g-plan :is(h2, p, .g-pr, .g-btn)')].filter(e => { const r = e.getBoundingClientRect(); return e.scrollWidth > e.clientWidth + 1 || r.right > innerWidth }).map(e => e.innerText)''')
    lefts = page.evaluate("() => new Set([...document.querySelectorAll('.gate .g-plan')].map(e => Math.round(e.getBoundingClientRect().left))).size")
    assert not cut and lefts == 1, (cut, lefts)
    page.locator('.gate [data-act=close]').last.click()
    page.wait_for_function("() => location.pathname === '/terminal' && !document.querySelector('.gate')")


def test_the_mailbox_and_the_switch_keep_the_box_of_before(settings, store, monkeypatch, chromium, live):  # noqa: F811
    page = browser_context(chromium).new_page()
    at_terminal(page, live)
    page.evaluate("() => document.querySelector('nav.side-nav [aria-label=\"Contact support\"]').click()")
    assert 'Sign in to contact support' in locked_box(page).inner_text() and page.locator('.gate').count() == 0
    old = Live(dataclasses.replace(settings, guests_enabled=True, visitor_view=False), store, monkeypatch)
    old.terminal.apply_header = True
    try:
        with page_of(chromium, old) as page:
            at_terminal(page, old)
            search_and_choose(page, 'BBRI')
            assert 'Sign in to open' in locked_box(page).inner_text() and page.locator('.gate').count() == 0
    finally:
        old.close()
