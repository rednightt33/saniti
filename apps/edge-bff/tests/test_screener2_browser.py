"""EXEC-LIVE-PARITY stage 2 (the user 2026-12-27) in a real browser, on the live site's configuration: what each reader meets on the new Screener.

- the rail names it "Screener", the current Screener is not there and its address shows none;
- a visitor and a Free account: its example, one ready-made screen; any press opens the shell's box (sign in, upgrade);
- Paid: every ready-made screen as the page itself asks it, own conditions, a saved screen up to the plan's number;
- a plan without the right to change: every ready-made screen opens (the server knows the page's own question), any other control opens the box and
  asks the server nothing; a number of stocks is said under the list.
The service screener-table is verification/screener/new_screener/serve.mjs: its own code on invented data, no market data.
Needs EDGE_TEST_POSTGRES_URL, Playwright with EDGE_TEST_CHROMIUM, node and the built page (cd apps/edge-bff/screener2 && npm run build)."""
import dataclasses
import json
import os
import socket
import subprocess
from pathlib import Path

import psycopg
import pytest

playwright = pytest.importorskip('playwright.sync_api')

from app.screener2_rights import PUBLIC  # noqa: E402
from e2e_people import CHROMIUM, Live, browser_context, sign_in  # noqa: E402
from test_3e_example_browser import KEPT, browser_storage, handlers_never_run, keep_in_browser, no_title_after_hover, page_styles_still  # noqa: E402
from test_beta_live_site import db  # noqa: E402
from test_plan_catalog import subscribe  # noqa: E402
from test_principal import make_user  # noqa: E402

ROOT = Path(__file__).resolve().parents[1]
SERVE = ROOT.parents[1] / 'verification/screener/new_screener/serve.mjs'
KEY = 's' * 40
PRESETS = {p['id']: p['n'] for p in json.loads((ROOT.parent / 'screener-table/catalog.json').read_text())['presets']}
SHOTS = os.environ.get('SCREENER2_SHOTS')


@pytest.fixture(scope='module')
def service():
    with socket.socket() as s:
        s.bind(('127.0.0.1', 0))
        port = s.getsockname()[1]
    run = subprocess.Popen(['node', str(SERVE), str(port), KEY], stdout=subprocess.PIPE, stderr=subprocess.PIPE, text=True)
    if (run.stdout.readline() or '').strip() != 'READY':
        run.kill()
        pytest.skip('the invented service did not start (npm ci in apps/edge-bff/screener2 and screener): ' + (run.stderr.read() or '')[-300:])
    yield f'http://127.0.0.1:{port}'
    run.kill()


@pytest.fixture
def site(settings, store, monkeypatch, service):
    if not (ROOT / 'static/screener2-app/index.html').is_file() or not (ROOT / 'static/terminal-app/index.html').is_file():
        pytest.skip('the page is not built (cd apps/edge-bff/screener2 && npm run build)')
    on = Live(dataclasses.replace(settings, site='live', guests_enabled=True, prelaunch_enabled=False, orc_url='', orc_key='', upgrade_contact='sales@example.com',
                                  screener_table_url=service, screener_table_key=KEY), store, monkeypatch)
    kept = db(store, "SELECT plan_key, capability_key, value FROM edge_bff.plan_capabilities WHERE capability_key LIKE 'screener2.%%'")
    try:
        yield on
    finally:
        on.close()
        db(store, "DELETE FROM edge_bff.plan_capabilities WHERE capability_key LIKE 'screener2.%%'")
        for r in kept:
            put(store, r['capability_key'], r['value'], r['plan_key'])


def put(store, key, value, plan='paid'):
    db(store, 'DELETE FROM edge_bff.plan_capabilities WHERE plan_key=%s AND capability_key=%s', plan, key)
    if value is not None:
        db(store, 'INSERT INTO edge_bff.plan_capabilities(plan_key, capability_key, value) VALUES (%s,%s,%s)', plan, key, psycopg.types.json.Jsonb(value))


@pytest.fixture
def chromium(site):
    with playwright.sync_playwright() as pw:
        browser = pw.chromium.launch(executable_path=CHROMIUM, headless=True, args=site.terminal.browser_args())
        try:
            yield browser
        finally:
            browser.close()


def shot(page, name):
    if SHOTS:
        page.screenshot(path=f'{SHOTS}/{name}.png')


def opened(chromium, site, store, name=None, plan=None):
    """(page, the frame of the tab, the questions the page asked, what it said on the console) with the tab open"""
    page = browser_context(chromium).new_page()
    asked, wrong = [], []
    page.on('response', lambda r: '/api/screener2/v1/' in r.url and asked.append((r.url.rsplit('/', 1)[1].split('?')[0], r.status, r.request.post_data)))
    page.on('pageerror', lambda e: wrong.append(str(e)))
    if name:
        u = make_user(store, name, name + '-password')
        if plan:
            subscribe(store, u['user_id'], plan)
        sign_in(page, site, name, name + '-password')
        page.wait_for_function("() => window.Edge && Edge.auth !== null && location.pathname === '/terminal'", timeout=20000)
    page.goto(f'{site.origin}/screener2')
    frame = page.frame_locator('iframe.terminal-frame[src*="/screener2-app/"]')
    page.on('console', lambda m: m.type == 'error' and wrong.append('console: ' + m.text[:300]))
    try:
        frame.locator('#app[data-ready="1"]').wait_for(state='attached', timeout=9000)
    except Exception:
        frames = page.evaluate("() => [...document.querySelectorAll('iframe')].map(f => [f.src, f.contentDocument?.body?.innerText.slice(0, 300)])")
        raise AssertionError(f'not opened: {page.url} {asked} {wrong} {frames} ' + repr(page.locator('body').inner_text()[:300]))
    frame.locator('tr[data-tk]').first.wait_for(timeout=20000)
    return page, frame, asked, wrong


def rail(page):
    return [x.strip() for x in page.evaluate("() => [...document.querySelectorAll('nav [data-tip], nav button, nav a')].map(e => e.dataset.tip || e.getAttribute('aria-label') || e.textContent)")]


def box(page):
    return page.locator('.locked-dialog')


@pytest.mark.parametrize('who', ['visitor', 'free'])
def test_a_visitor_and_a_free_account_see_the_example_and_every_press_opens_the_box(site, chromium, store, who):
    page, frame, asked, wrong = opened(chromium, site, store, 'fred' if who == 'free' else None)
    assert page.locator('main.example-page[data-example-tab="screener2"]').count() == 1
    assert PRESETS[PUBLIC['example']] in frame.locator('#head').inner_text() and asked == [] and wrong == []
    names = rail(page)
    assert 'Screener' in names and 'New Screener' not in names and names.count('Screener') == 1, names
    shot(page, f'example_{who}')
    for press in ('[data-a="add"]', '[data-a="menu:presets"]', 'tr[data-tk]', '[data-a^="sort:"]'):
        frame.locator(press).first.click()
        box(page).wait_for(timeout=5000)
        words = box(page).inner_text()
        assert 'Screener' in words and ('Sign in' in words if who == 'visitor' else 'sales@example.com' in words), words
        page.keyboard.press('Escape')
        box(page).wait_for(state='detached')
        page.wait_for_timeout(450)                                    # the example asks for its box at most every 400 ms
    assert asked == [] and wrong == []
    # a view, as every example: no title, none of the page's own handlers, no style of a pointer or a focus
    no_title_after_hover(page, frame)
    handlers_never_run(page, frame, 'button:not([aria-disabled="true"]):visible')
    page_styles_still(frame, 'screener2')
    # nothing a person kept on this browser is read, and nothing is left there
    before = keep_in_browser(page, site.origin, {**KEPT, 'scrn.saved': '[{"id":"x","name":"My own screen","when":"1 Dec","d":{"cards":[],"uni":{}}}]', 'scrn.cols': '["2","industry"]'})
    page.goto(f'{site.origin}/screener2')
    frame.locator('tr[data-tk]').first.wait_for(timeout=20000)
    assert frame.locator('[data-a="tab:saved"] .cnt').count() == 0 and 'Industry' not in frame.locator('#tw thead').inner_text()
    assert browser_storage(page) == before
    # the current Screener's address is no page of this site
    assert page.request.get(f'{site.origin}/screener').status == 404


def test_paid_has_every_ready_made_screen_its_own_conditions_and_its_number_of_saved_screens(site, chromium, store):
    put(store, 'screener2.saved_screens', 2)
    put(store, 'screener2.conditions', 3)
    page, frame, asked, wrong = opened(chromium, site, store, 'pia', 'paid')
    assert rail(page).count('Screener') == 1 and 'New Screener' not in rail(page)
    assert frame.locator('.lkn').count() == 0 and frame.locator('[data-a="reset"]').count() == 1
    shot(page, 'paid')
    frame.locator('[data-a="menu:presets"]').click()
    frame.locator('.mo-pr').nth(1).wait_for()
    shot(page, 'paid_presets')
    page.keyboard.press('Escape')
    # its own condition: added, screened
    frame.locator('[data-a="reset"]').click()
    frame.locator('[data-a^="quick:"]').first.click()
    frame.locator('#head [data-a="now"]').click()
    frame.locator('#app').evaluate("() => new Promise(ok => { const i = setInterval(() => { if (!document.querySelector('#stale:not([hidden])')) { clearInterval(i); ok() } }, 50) })")
    assert all(s == 200 for _, s, _ in asked) and wrong == [], [a for a in asked if a[1] != 200]
    # two saved screens, the third is told before anything is written; saving over one by its name goes on
    def save(name):
        frame.locator('[data-a="save"]').click()
        frame.locator('#sn').fill(name)
        frame.locator('[data-a="dok"]').click()
    save('One')
    save('Two')
    save('Three')
    assert 'Your plan keeps 2 saved screens' in frame.locator('#snn').inner_text()
    shot(page, 'paid_saved_full')
    frame.locator('#sn').fill('Two')
    frame.locator('[data-a="dok"]').click()
    frame.locator('#sn').wait_for(state='detached')
    page.wait_for_timeout(1500)                                       # the account's copy goes out a second after a change
    kept = db(store, "SELECT value FROM edge_bff.user_preferences WHERE pref_key='scrn.saved' ORDER BY updated_at DESC LIMIT 1")
    assert sorted(x['name'] for x in json.loads(kept[0]['value'])) == ['One', 'Two']
    # the plan's number of conditions: the fourth opens the box
    frame.locator('#app').evaluate("() => { const p = window.__p; p.load('Three', null, { cards: ['I13', 'I01', 'I06'].map(i => p.make(p.cat.indicators.find(x => x.id === i))) }); p.go() }")
    frame.locator('[data-a^="card:"]').first.click()
    frame.locator('[data-a^="dup:"]').first.click()
    box(page).wait_for(timeout=5000)
    assert 'More conditions in a screen' in box(page).inner_text()
    assert wrong == []


def test_a_menu_comes_from_below_on_a_phone_though_its_file_failed_at_first(site, chromium, store):
    """The file of the menus (press.ts) starts the phone's boxes when it arrives, also when that is at the second asking (ERRORS M1998)."""
    page = chromium.new_context(viewport={'width': 390, 'height': 664}, is_mobile=True, has_touch=True).new_page()
    failed = []
    page.route('**/screener2-app/assets/press-*.js', lambda r: (failed.append(1), r.abort())[1] if not failed else r.continue_())
    u = make_user(store, 'phone1', 'phone1-password')
    subscribe(store, u['user_id'], 'paid')
    sign_in(page, site, 'phone1', 'phone1-password')
    page.wait_for_function("() => window.Edge && Edge.auth !== null && location.pathname === '/terminal'", timeout=20000)
    page.goto(f'{site.origin}/screener2')
    frame = page.frame_locator('iframe.terminal-frame[src*="/screener2-app/"]')
    frame.locator('tr[data-tk]').first.wait_for(timeout=20000)
    page.wait_for_timeout(500)
    assert failed
    frame.locator('[data-a="menu:presets"]:visible').first.tap()
    frame.locator('#pop .pf-win .pw-x').tap()
    frame.locator('#pop .pf-win').wait_for(state='detached')


def test_a_page_older_than_the_site_says_so(site, chromium, store):
    """ERRORS M2084: a file of the page that a deploy took away is told as that, with a Reload, in place of a press that does nothing."""
    page = chromium.new_context(viewport={'width': 1440, 'height': 900}).new_page()
    page.route('**/screener2-app/assets/press-*.js', lambda r: r.fulfill(status=404, json={'error': {'code': 'NOT_FOUND'}}))
    u = make_user(store, 'older1', 'older1-password')
    subscribe(store, u['user_id'], 'paid')
    sign_in(page, site, 'older1', 'older1-password')
    page.wait_for_function("() => window.Edge && Edge.auth !== null && location.pathname === '/terminal'", timeout=20000)
    page.goto(f'{site.origin}/screener2')
    frame = page.frame_locator('iframe.terminal-frame[src*="/screener2-app/"]')
    frame.locator('tr[data-tk]').first.wait_for(timeout=20000)
    frame.locator('[data-a="menu:presets"]:visible').first.click()
    frame.locator('#toast button').wait_for(timeout=5000)
    assert frame.locator('#toast').inner_text().split('\n')[0].startswith('EDGE was updated while this page was open. Reload to go on.') and frame.locator('#toast button').inner_text() == 'Reload'
    page.unroute('**/screener2-app/assets/press-*.js')
    frame.locator('#toast button').click()
    frame.locator('tr[data-tk]').first.wait_for(timeout=20000)
    page.wait_for_timeout(500)
    frame.locator('[data-a="menu:presets"]:visible').first.click()
    frame.locator('#pop .pf-win').wait_for(timeout=5000)


def test_a_screen_saved_from_an_answer_of_the_ai_opens_as_that_screen(site, chromium, store):
    """UD969: the AI Screener names the screen it saved; the page opens it under its name, unchanged, and one deleted since opens by its conditions."""
    page, frame, asked, wrong = opened(chromium, site, store, 'ana', 'paid')
    cond = "{ id: 'c1', i: 'I13', f: 'n1', op: 'lt', v: 100, n: 1, p: {}, br: '' }"
    for mine, want in (('s1', ['Oversold', 's1', False]), ('gone', ['From a question', None, True])):
        frame.locator('#app').evaluate("(e, mine) => { localStorage.setItem('scrn.saved', JSON.stringify([{ id: 's1', name: 'Oversold', when: '27 Dec', d: { logic: 'all', need: 1, cards: [%s], uni: { adv: 1, price: 50 } } }]));"
                                       " sessionStorage.setItem('scrn.open', JSON.stringify({ at: Date.now(), mine, name: 'From a question', logic: 'all', need: 1, conds: [%s], uni: {} })); location.reload() }" % (cond, cond), mine)
        page.wait_for_timeout(300)
        frame.locator('#app[data-ready="1"]').wait_for(state='attached', timeout=9000)
        frame.locator('#condList .cd').first.wait_for()
        assert frame.locator('#app').evaluate("() => { const S = window.__p.S; return [S.name, S.src && S.src.id, S.dirty] }") == want
        assert frame.locator('tr[data-tk]').count() > 0
    # one saved on a newer page: the condition this page does not have is left out and told (ERRORS M1546)
    frame.locator('#app').evaluate("() => { const c = (id, op) => ({ id, i: 'I13', f: 'n1', op, v: 100, n: 1, p: {}, br: '' }); window.__p.load('Newer', null, { cards: [c('c1', 'lt'), c('c2', 'later')] }); window.__p.go(); return window.__p.now() }")
    frame.locator('.toast', has_text='Newer opened without RSI').wait_for()
    assert frame.locator('#condList .cd').count() == 1
    assert wrong == []


def test_the_first_stocks_by_a_figure(site, chromium, store):
    """UD972 (the user 2026-12-28: "A"): Highest with a number of stocks is an operator; the table holds that many, in that order; the ranking is saved as one, not as the day's number; an answer of the AI brings its own."""
    page, frame, asked, wrong = opened(chromium, site, store, 'top', 'paid')
    run = lambda js: frame.locator('#app').evaluate(js)   # noqa: E731
    run("() => { const p = window.__p, c = (i, x) => p.make(p.cat.indicators.find(y => y.id === i), x); p.load('Mine', null, { cards: [c('I13', { v: 100 }), c('I17', { op: 'gt', v: -99 })] }); p.S.per = 100; p.go(); return p.now() }")

    def rows(n):
        """the answer to what the screen holds now is drawn, with n rows (any number: None)"""
        run("() => new Promise((ok, no) => { const t = Date.now(), f = () => { const p = window.__p, c = p.S.cards[1], k = document.querySelectorAll('tr[data-tk]').length;"
            " if (c && p.R.rows.some(r => r.cells[c.id]) && k > 0 && (%s)) ok(); else if (Date.now() - t > 8000) no('waited for %s rows, there are ' + k); else setTimeout(f, 50) }; f() })" % ('true' if n is None else f'k === {n}', n))
        return frame.locator('tr[data-tk]').evaluate_all('xs => xs.map(x => x.dataset.tk)')

    rows(None)
    by = run("() => { const p = window.__p, id = p.S.cards[1].id; return p.R.rows.filter(r => r.met === 2 && r.cells[id].v != null).map(r => [r.t, r.cells[id].v]).sort((a, b) => b[1] - a[1] || (a[0] < b[0] ? -1 : 1)).map(x => x[0]) }")
    card = frame.locator('#condList .cd').nth(1)
    card.locator('.nm').click()
    card.locator('[data-k="op"]').select_option('top')
    assert card.locator('input[data-k="v"]').input_value() == '10' and card.locator('.vrow').inner_text().strip() == 'stocks'
    card.locator('input[data-k="v"]').fill('3')
    frame.locator('#head [data-a="now"]').click()
    assert rows(3) == by[:3]
    assert card.locator('.ps').inner_text().strip() == f'3 of {len(by)} pass' and frame.locator('.rs-h .big').inner_text().startswith('3 match')
    # among all stocks is a condition as any other, and goes with the screen it is saved in
    card.locator('[data-k="among"]').select_option('all')
    assert run("() => window.__p.ask().conds.map(c => [c.op, c.v, c.among ?? null])") == [['lt', 100, None], ['top', 3, 'all']]
    card.locator('[data-k="op"]').select_option('gt')
    assert run("() => { const c = window.__p.S.cards[1]; return [c.op, 'among' in c] }") == ['gt', False]
    run("() => { sessionStorage.setItem('scrn.open', JSON.stringify({ at: Date.now(), name: 'From a question', logic: 'all', need: 1, uni: {}, conds: [{ id: 'c1', i: 'I13', f: 'n1', op: 'lt', v: 100, n: 1, p: {}, br: '' }, { id: 'c2', i: 'I17', f: 'n1', op: 'top', v: 2, n: 1, p: {}, br: '' }] })); location.reload() }")
    page.wait_for_timeout(300)
    frame.locator('#app[data-ready="1"]').wait_for(state='attached', timeout=9000)
    assert rows(2) == by[:2]
    shot(page, 'paid_top')
    assert wrong == []


def test_a_figure_that_held_on_one_of_the_last_days(site, chromium, store):
    """ERRORS M1555: an answer of the AI Screener brings "in the last 5 days" of a number (`w`); the card says it, its field changes it, a crossing has its own."""
    page, frame, asked, wrong = opened(chromium, site, store, 'held', 'paid')
    run = lambda js: frame.locator('#app').evaluate(js)   # noqa: E731
    run("() => { sessionStorage.setItem('scrn.open', JSON.stringify({ at: Date.now(), name: 'From a question', logic: 'all', need: 1, uni: {}, conds: [{ id: 'c1', i: 'I13', f: 'n1', op: 'lt', v: 45, n: 1, w: 5, p: {}, br: '' }] })); location.reload() }")
    page.wait_for_timeout(300)
    frame.locator('#app[data-ready="1"]').wait_for(state='attached', timeout=9000)
    sent = "() => window.__p.ask().conds.map(c => [c.op, c.n, c.w ?? null])"
    card = frame.locator('#condList .cd').nth(0)
    assert run(sent) == [['lt', 1, 5]] and 'on one of the last 5 days' in card.inner_text()
    # the answer to what the card holds now, and how many stocks pass it
    n = lambda: run("() => new Promise((ok, no) => { const t = Date.now(), f = () => { const p = window.__p, x = p.R?.pass?.[p.S.cards[0].id]; if (x != null && document.querySelector('#head [data-a=\"now\"]').getAttribute('aria-disabled') === 'true') ok(x); else if (Date.now() - t > 8000) no('no answer'); else setTimeout(f, 50) }; f() })")        # noqa: E731
    five = n()
    card.locator('.nm').click()
    card.locator('select[data-k="w"]').select_option('1')
    frame.locator('#head [data-a="now"]').click()
    assert run(sent)[0] == ['lt', 1, 1] and 0 < n() < five and 'one of the last' not in card.inner_text()
    card.locator('select[data-k="w"]').select_option('4')
    card.locator('[data-k="op"]').select_option('xu')
    assert run(sent)[0][2] is None and card.locator('select[data-k="w"]').count() == 0, 'a crossing says its time with n'
    # how far from an average (UD986): said on the card, sent, and gone with the average
    run("() => { sessionStorage.setItem('scrn.open', JSON.stringify({ at: Date.now(), name: 'From a question', logic: 'all', need: 1, uni: {}, conds: [{ id: 'c1', i: 'I13', f: 'n1', op: 'lt', v: null, n: 1, avg: { k: 'all', n: '' }, by: { v: 4, u: '' }, p: {}, br: '' }] })); location.reload() }")
    page.wait_for_timeout(300)
    frame.locator('#app[data-ready="1"]').wait_for(state='attached', timeout=9000)
    far = n()
    assert 'at least 4 below the average of every stock' in card.inner_text().lower() and run("() => window.__p.ask().conds[0].by") == {'v': 4, 'u': ''} and far > 0
    card.locator('.nm').click()
    card.locator('[data-a^="noavg"]').click()
    assert run("() => { const c = window.__p.ask().conds[0]; return [c.by ?? null, c.avg ?? null] }") == [None, None]
    assert wrong == []


def test_whose_clients_a_broker_or_a_type_of_broker_bought_for(site, chromium, store):
    """UD988: "asing lewat broker institusi" opened from an answer: the card says it, its field changes it, and it goes where it has no meaning (of the foreigners, beside the past)."""
    page, frame, asked, wrong = opened(chromium, site, store, 'whose', 'paid')
    run = lambda js: frame.locator('#app').evaluate(js)   # noqa: E731
    run("() => { sessionStorage.setItem('scrn.open', JSON.stringify({ at: Date.now(), name: 'From a question', logic: 'all', need: 1, uni: {}, conds: [{ id: 'c1', i: 'FL11', f: 'n1', op: 'gt', v: 2, n: 1, p: { who: 4 }, br: '' }, { id: 'c2', i: 'fnet', f: 'n1', op: 'gt', v: 0, n: 1, p: {}, br: '' }] })); location.reload() }")
    page.wait_for_timeout(300)
    frame.locator('#app[data-ready="1"]').wait_for(state='attached', timeout=9000)
    card, whose = frame.locator('#condList .cd').nth(0), "() => window.__p.ask().conds.map(c => c.p.clients ?? null)"
    assert run(whose) == [0, None] and 'clients' not in card.inner_text().lower()
    card.locator('.nm').click()
    field = card.locator('select[data-k="p.clients"]')
    assert field.locator('option').all_inner_texts() == ['All', 'Foreign', 'Domestic']
    field.select_option(label='Foreign')
    assert run(whose) == [1, None] and 'Institutions · Foreign clients · ' in ' '.join(card.inner_text().split())
    card.locator('select[data-k="p.who"]').select_option(label='Retail')
    assert run(whose) == [1, None]
    # one broker is kept for the regular market alone; foreigners are clients already
    card.locator('select[data-k="p.who"]').select_option(label='One broker')
    assert run(whose) == [1, None]
    card.locator('select[data-k="p.board"]').select_option(label='All')
    assert run(whose) == [0, None] and field.count() == 0
    card.locator('select[data-k="p.board"]').select_option(label='Regular')
    field.select_option(label='Domestic')
    card.locator('select[data-k="p.who"]').select_option(label='Foreign')
    assert run(whose) == [0, None] and field.count() == 0 and wrong == []


def test_the_card_of_what_brokers_paid_keeps_what_the_ai_screener_made_until_another_choice(site, chromium, store):
    """EXEC UD1175 (the user's picture 3): the same four settings on every such card; a number and days that are none of its choices stand there and are sent until another one is chosen; brokers by their codes are chosen
    in the window the Broker P&L has; what stands beside the condition goes along with it; a screen saved with "One broker" opens as the card says it now."""
    page, frame, asked, wrong = opened(chromium, site, store, 'paidcard', 'paid')
    run, sent = lambda js: frame.locator('#app').evaluate(js), []   # noqa: E731

    def made(route):                    # the invented service holds no broker's days: these questions are answered here, and kept
        body = route.request.post_data_json
        if not isinstance(body, dict) or not any(c['i'] in ('FL51', 'FL39') for c in body['conds']):
            return route.continue_()
        sent.append(body)
        cols = [{'id': f'k{n + 1}', 'text': c['f'], 'head': c['f'], 'sub': '', 'unit': ''} for n, c in enumerate(body.get('cols') or [])]
        route.fulfill(json={'table': 'invented', 'rows': [], 'match': 0, 'near': 0, 'eligible': 900, 'total': 900, 'pass': {c['id']: 0 for c in body['conds']}, 'need': 1, 'cols': cols})
    page.route('**/api/screener2/v1/screen', made)
    of = "{ i: 'FL51', p: { brokers: 3, investor: 0, top: 2, window: 2 }, x: { top: 6 }, dates: { from: '2026-11-02', to: '2026-11-27', sessions: 20 }, br: '', tf: 'daily' }"
    run("() => { const of = %s; sessionStorage.setItem('scrn.open', JSON.stringify({ at: Date.now(), name: 'From a question', logic: 'all', need: 1, uni: {}, conds: [{ id: 'c1', f: 'n1', op: 'lt', v: 2, v2: null, n: 1, sh: 0, two: 0, pick: '', ...of }],"
        " cols: [{ id: 'k1', f: 'n2', ...of }, { id: 'k2', f: 'w1', ...of }] })); location.reload() }" % of)
    page.wait_for_timeout(300)
    frame.locator('#app[data-ready="1"]').wait_for(state='attached', timeout=9000)
    card, now = frame.locator('#condList .cd').first, "() => { const c = window.__p.ask().conds[0]; return [c.p, c.x ?? null, c.dates ? c.dates.from : null, c.br] }"
    words = lambda: ' '.join(card.locator('[data-sum]').inner_text().split())   # noqa: E731
    field = lambda k: card.locator(f'select[data-k="p.{k}"]')                    # noqa: E731
    says = lambda k: field(k).evaluate('e => [e.selectedOptions[0].text, [...e.options].map(o => o.text)]')   # noqa: E731
    assert words() == 'Less than 2% · Institutions + Individual · Top 6 · 2–27 Nov' and run(now)[:3] == [{'brokers': 3, 'investor': 0, 'top': 2, 'window': 2}, {'top': 6}, '2026-11-02']
    assert [[c['i'], c['x'], c['dates']['from']] for c in sent[-1]['conds']] == [['FL51', {'top': 6}, '2026-11-02']] and [[c['f'], c['x'], c['dates']] for c in sent[-1]['cols']] == [[f, {'top': 6}, {'from': '2026-11-02', 'to': '2026-11-27'}] for f in ('n2', 'w1')]
    card.locator('.nm').click()
    assert card.locator('.pgrid .pf > span').all_inner_texts() == ['Brokers', 'Investor', 'Top', 'Over the last']
    assert says('brokers') == ['Institutions + Individual', ['All brokers', 'Institutions', 'Individual', 'Institutions + Individual', 'Mixed', 'Niche', 'Choose brokers…']] and says('investor')[1] == ['All investors', 'Foreign', 'Domestic']
    assert says('top') == ['Top 6', ['Top 6', 'Top 1', 'Top 3', 'Top 5', 'Top 10']] and says('window') == ['2–27 Nov', ['2–27 Nov', '5 days', '10 days', '20 days', '40 days']]
    # two days are one number: no change of it and no crossing until a period is chosen
    assert card.locator('select[data-k="f"] option').all_inner_texts() == ['Value now'] and 'Crosses above' not in card.locator('select[data-k="op"] option').all_inner_texts()
    field('top').select_option(label='Top 3')
    field('window').select_option(label='10 days')
    assert run(now) == [{'brokers': 3, 'investor': 0, 'top': 1, 'window': 1}, None, None, ''] and says('top')[1] == ['Top 1', 'Top 3', 'Top 5', 'Top 10'] and card.locator('select[data-k="f"] option').count() == 3
    # brokers by their codes: put back while the window stands open, and as they were when it is closed without one
    field('brokers').select_option(label='Choose brokers…')
    window = frame.get_by_role('dialog', name='Brokers')
    window.wait_for()
    assert says('brokers')[0] == 'Institutions + Individual'
    window.get_by_role('button', name='Cancel').click()
    assert run(now)[0]['brokers'] == 3
    field('brokers').select_option(label='Choose brokers…')
    window.wait_for()
    first, second = (window.locator('.bpk-r').nth(k) for k in (0, 1))
    codes = [first.get_attribute('data-code'), second.get_attribute('data-code')]
    first.get_by_role('button', name='Foreign').click()
    second.get_by_role('button', name='Foreign').click()
    second.get_by_role('button', name='Domestic').click()
    window.get_by_role('button', name='Apply').click()
    assert run(now)[0]['brokers'] == 6 and run(now)[3] == f'{codes[0]}:F+{codes[1]}' and says('brokers')[0] == f'{codes[0]} foreign + {codes[1]}' and f'Brokers {codes[0]} foreign + {codes[1]} · Top 3 · 10 days' in words()
    frame.locator('#head [data-a="now"]').click()
    page.wait_for_timeout(200)
    assert [[c['f'], c['br'], c['p']['top'], c.get('x')] for c in sent[-1]['cols']] == [[f, f'{codes[0]}:F+{codes[1]}', 1, None] for f in ('n2', 'w1')], 'the line and the names are of what the card asks now'
    # kept with the screen, and opened as it was; the columns beside it go with the condition
    run("() => { window.__p.load('Old', null, { cards: [{ id: 'o1', i: 'FL39', f: 'n1', op: 'lt', v: 2, v2: null, n: 1, sh: 0, two: 0, pick: '', tf: 'daily', on: true, br: 'AK', p: { who: 3, window: 1 } }], uni: {} }); return window.__p.now() }")
    assert words() == 'Less than 2% · Broker AK · All of them · 10 days' and run(now) == [{'brokers': 6, 'investor': 0, 'who': 5, 'window': 1}, None, None, 'AK'] and 'cols' not in sent[-1]
    assert wrong == []


def test_conditions_joined_in_part_and_stocks_left_out(site, chromium, store):
    """UD946 (the user 2026-12-27: "Bangun keduanya", "Pakai pilihan A"): the button + Or, the box of a group, Exclude in a list, None for the Radar."""
    page, frame, asked, wrong = opened(chromium, site, store, 'pio', 'paid')
    own = "() => { const p = window.__p, c = (i, x) => p.make(p.cat.indicators.find(y => y.id === i), x); p.load('Mine', null, { cards: [c('I13', { v: 100 }), c('I17', { op: 'gt', v: -99 })] }); p.go(); p.now() }"
    frame.locator('#app').evaluate(own)
    said = lambda: frame.locator('#app').evaluate("() => { const a = window.__p.ask(); return [a.logic, a.conds.map(c => c.i + (c.g ? '^' + c.g : '')), a.uni.not, a.uni.radar_min] }")   # noqa: E731
    frame.locator('.gr').wait_for(state='detached')
    assert frame.locator('#condList > .cd > .or1').all_inner_texts() == ['Or', 'Or']
    # + Or opens the window at the indicator it stands beside; the same condition again is not taken, another value is
    frame.locator('#condList > .cd').nth(1).locator('.or1').click()
    frame.locator('.qwin-h strong', has_text='enough in place of').wait_for()
    row = frame.locator('.qrow[data-ai="I17"]')
    row.locator('.qact').click()
    assert 'there already' in frame.locator('#toast').inner_text()
    row.locator('input[data-k="v"]').fill('5')
    row.locator('.qact').click()
    page.keyboard.press('Escape')
    assert said() == ['all', ['I13', 'I17^g1', 'I17^g1'], {}, None]
    assert frame.locator('.gr-h b').inner_text() == 'Any of these' and frame.locator('.gr .cd').count() == 2 and frame.locator('.jn').inner_text() == 'or'
    frame.locator('#head [data-a="now"]').click()
    frame.locator('.gr-f span b').wait_for()
    assert frame.locator('.met b').first.inner_text().endswith('/2') and frame.locator('.met').first.locator('.sq2 .sq').count() == 2
    assert frame.locator('.why2 .anyh').count() == 1 and frame.locator('.why2 .in').count() == 2
    # the words turn with Match
    frame.locator('[data-a="logic:any"]').click()
    assert frame.locator('.gr-h b').inner_text() == 'All of these' and frame.locator('.jn').inner_text() == 'and'
    frame.locator('[data-a="logic:all"]').click()
    # one taken away leaves no group, and comes back into it
    frame.locator('.gr [data-a^="del:"]').first.click()
    assert said()[1] == ['I13', 'I17'] and frame.locator('.gr').count() == 0
    frame.locator('#toast [data-a="undo"]').click()
    assert said()[1] == ['I13', 'I17^g1', 'I17^g1']
    # a sector left out, moved to the other side, and None for the Radar
    frame.locator('[data-a="menu:sec"]').click()
    frame.locator('[data-a="lmode:sec:out"]').click()
    name = frame.locator('.mo-tl b').first.inner_text()
    frame.locator('.mo-tl').first.click()
    frame.locator('.mo-tl.no').wait_for()
    assert said()[2] == {'sec': [name]} and frame.locator('.f-sec .fbt').inner_text() == f'Not {name}'
    frame.locator('[data-a="lmode:sec:in"]').click()
    frame.locator('.mo-tl').first.click()
    assert said()[2] == {} and frame.locator('.mo-tl.on').count() == 1
    frame.locator('[data-a="lclear:sec"]').click()
    page.keyboard.press('Escape')
    frame.locator('[data-a="menu:radar"]').click()
    frame.locator('[data-a="rmin:none"]').click()
    frame.locator('.radl button').nth(1).click()
    assert said()[3] == 0 and frame.locator('.f-radar .fbt').inner_text() == 'Not Radar'
    shot(page, 'paid_joined')
    assert wrong == []


def test_the_filter_bar_is_one_line_on_every_laptop(site, chromium, store):
    """UD956 (the user 2026-12-27: "kotak merah pindahkan ke sebelah tulisan 865 stocks. Ensure alignment", then "jangan sampai tumpang tindih atas
    bawah begini ya"): the filters, the count, Reset and Save screen on one line, the two at the cards' right edge, and the page's head on its own."""
    page, frame, asked, wrong = opened(chromium, site, store, 'pio', 'paid')
    for wide in (1920, 1728, 1536, 1440, 1366, 1280):
        page.set_viewport_size({'width': wide, 'height': 800})
        page.wait_for_timeout(120)
        m = frame.locator('#bar').evaluate("""bar => { const xs = [...bar.querySelectorAll('.frow button, .frow .bx-n')].filter(e => e.offsetWidth), mid = e => { const r = e.getBoundingClientRect(); return (r.top + r.bottom) / 2 },
          right = e => e.getBoundingClientRect().right; return { lines: new Set(xs.map(e => Math.round(mid(e) / 6))).size, out: right(bar.querySelector('[data-a="save"]')) - right(bar.querySelector('.frow')),
          edge: right(document.querySelector('#head [data-a="add"]')) - right(bar), words: ['reset', 'save'].map(a => bar.querySelector(`[data-a="${a}"]`).innerText.trim()).join(), count: bar.querySelector('#cnt').innerText, head: document.querySelectorAll('#head [data-a="reset"], #head [data-a="save"]').length } }""")
        assert m['lines'] == 1 and abs(m['out']) < 1 and abs(m['edge']) < 1 and m['head'] == 0, (wide, m)
        assert wide < 1366 or m['words'] == 'Reset,Save screen', (wide, m)      # the user, with a picture of the bar's end: "jadi kaya screenshot terlampir"
        assert wide < 1440 or ' of ' in m['count'], (wide, m)
    assert not wrong, wrong


def test_a_plan_that_may_not_change_opens_every_ready_made_screen_and_nothing_else(site, chromium, store):
    put(store, 'screener2.change_filters', None)
    put(store, 'screener2.rows', 5)
    page, frame, asked, wrong = opened(chromium, site, store, 'pam', 'paid')
    shot(page, 'locked')
    n = frame.locator('tr[data-tk]').count()
    match = int(frame.locator('#rsh .big').inner_text().split()[0].replace(',', ''))
    assert n == min(5, match) and (match <= 5 or f'5 of {match} stocks are shown' in frame.locator('.more').inner_text()), (n, match)
    # every ready-made screen as the page itself asks it is one the server knows
    for p in PRESETS:
        asked.clear()
        frame.locator('#app').evaluate("async (_, id) => { const p = window.__p; document.querySelector('[data-a=\"menu:presets\"]').click(); document.querySelector(`[data-a=\"preset:${id}\"]`).click(); p.now(); "
                                       "await new Promise(r => setTimeout(r, 60)); while (p.V.busy) await new Promise(r => setTimeout(r, 20)) }", p)
        page.wait_for_timeout(120)
        assert ('screen', 200) in [a[:2] for a in asked] or p == PUBLIC['opening'], (p, asked)
        assert all(s == 200 for _, s, _ in asked), (p, [a for a in asked if a[1] != 200])
    # any control that changes a screen opens the box and asks the server nothing
    asked.clear()
    for press in ('[data-a="add"]', '[data-a="save"]', '[data-a="menu:sec"]', '[data-a="menu:more"]', '[data-a="menu:radar"]', '[data-a^="on:"]', '[data-a^="del:"]', '[data-a^="card:"]', '[data-a="logic:any"]', '[data-a="ureset"]'):
        x = frame.locator(press).first
        if not x.count() or not x.is_visible():
            continue
        x.click()
        box(page).wait_for(timeout=5000)
        assert 'Your own conditions and filters' in box(page).inner_text(), press
        page.keyboard.press('Escape')
        box(page).wait_for(state='detached')
    page.keyboard.press('Escape')
    frame.locator('#app').evaluate("() => document.body.focus()")
    frame.locator('tr[data-tk]').first.focus()
    page.keyboard.press('Alt+a')
    box(page).wait_for(timeout=5000)
    assert asked == [] and wrong == []
