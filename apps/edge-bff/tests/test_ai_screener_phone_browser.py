"""EXEC-MOBILE-LOOK stage 4 (the user 2026-12-31: "bagian AI screen juga terlalu sempit"): the AI Screener on a phone, in a frame of a page that says, as EDGE
does, that its bar draws the head (data-phone-bar); the answers invented (test_ai_screener_browser.py). At 390 px in the light theme and 360 px in the dark one.
AI_PHONE_SHOTS=<dir> keeps pictures. Needs Playwright with EDGE_TEST_CHROMIUM and the built page (cd apps/edge-bff/ai_screener && npm run build)."""
import os
from pathlib import Path

import pytest

playwright = pytest.importorskip('playwright.sync_api')

import test_ai_screener_browser as answers  # noqa: E402
from e2e_people import CHROMIUM  # noqa: E402

BAR, SHOTS = 52, os.environ.get('AI_PHONE_SHOTS')
HOST = f"""<!doctype html><html data-phone-bar><meta name="viewport" content="width=device-width"><style>body{{margin:0}}iframe{{position:fixed;inset:{BAR}px 0 0;width:100%;height:calc(100% - {BAR}px);border:0}}</style>
<script>addEventListener('message', e => {{ if (e.data?.type === 'edge-head') window.head = e.data.head }})</script><iframe src="/ai_screener-app/"></iframe>"""


def serve(route):
    if route.request.url.endswith('/host'):
        return route.fulfill(body=HOST, content_type='text/html')
    return answers.serve(route)


@pytest.fixture(params=[(390, 716, 'light'), (360, 640, 'dark')], ids=['390', '360'])
def page(request):
    if not (answers.STATIC / 'ai_screener-app/index.html').is_file():
        pytest.skip('the page is not built (cd apps/edge-bff/ai_screener && npm run build)')
    width, height, theme = request.param
    with playwright.sync_playwright() as pw:
        browser = pw.chromium.launch(executable_path=CHROMIUM, headless=True)
        try:
            p = browser.new_page(viewport={'width': width, 'height': height}, is_mobile=True, has_touch=True, device_scale_factor=2 if SHOTS else 1)
            p.set_default_timeout(8000)
            errors = []
            p.on('pageerror', lambda e: errors.append(str(e)))
            p.add_init_script(f"localStorage.setItem('edge-auth-monitor-theme', '{theme}')")
            p.route('**/*', serve)
            p.goto('http://edge.test/host')
            p.frames[-1].wait_for_selector('body[data-ready]')
            p.wait_for_function('window.head')
            yield p
            assert not errors, errors
        finally:
            browser.close()


def shot(p, name):
    if SHOTS:
        p.wait_for_timeout(300)
        p.screenshot(path=str(Path(SHOTS) / f'ai_{p.viewport_size["width"]}_{name}.png'))


def told(p, act):
    p.evaluate("id => document.querySelector('iframe').contentWindow.postMessage({ source: 'edge', type: 'head-act', id }, location.origin)", act)


def box(f, css):
    return f.evaluate("s => { const r = document.querySelector(s).getBoundingClientRect(); return { x: r.left, y: r.top, right: r.right, bottom: r.bottom, w: r.width, h: r.height } }", css)


OUT = """() => [...document.querySelectorAll('.ai-t > *, .an > *, .cp, .cp button, .ps *')].filter(e => { const r = e.getBoundingClientRect(); return r.width > 1 && (r.left < -.5 || r.right > innerWidth + .5) }).map(e => e.className || e.tagName).slice(0, 5)"""


def test_the_conversation_has_the_whole_screen_and_the_box_one_line(page):
    f, w, h = page.frames[-1], page.viewport_size['width'], page.viewport_size['height'] - BAR
    head = page.evaluate('window.head')
    assert [d['short'] for d in head['dates']] == ['Prices 23 Dec', 'Broker 23 Dec'] and [(a['id'], a.get('bar')) for a in head['acts']] == [('new', True), ('history', None)]
    shot(page, 'open')
    assert not f.locator('.ai-h').is_visible() and not f.locator('.cp-n').is_visible() and 'a typo can be read' in head['about']
    card, first = box(f, '#card'), box(f, '.cp')
    assert (card['x'], card['y'], card['w'], card['h']) == (0, 0, w, h)
    assert first['h'] <= 50 and first['bottom'] <= h
    answers.ask(f, 'RSI di bawah 40')
    page.wait_for_timeout(400)
    shot(page, 'answer')
    assert box(f, '.cp')['h'] == first['h']                                      # the box is the same before and after
    table = box(f, '.an .rt')
    assert (table['x'], table['w']) == (0, w)                                    # from edge to edge, its words under those of the answer
    left = f.evaluate("""() => { const at = e => { const g = document.createRange(); g.selectNodeContents(e); return g.getBoundingClientRect().left }; return [at(document.querySelector('.an > p')), at(document.querySelector('.an thead th')), document.querySelector('.an .uc').getBoundingClientRect().left] }""")
    assert max(left) - min(left) <= 1 and f.evaluate(OUT) == [] and f.evaluate('document.documentElement.scrollWidth <= innerWidth && document.documentElement.scrollHeight <= innerHeight')
    assert f.evaluate("""() => [...document.querySelectorAll('.cp [type=submit], .cp .mt0')].map(e => e.offsetHeight)""") == [40, 40]
    assert f.locator('.un > span').first.evaluate('e => [e.textContent, e.getBoundingClientRect().width]') == ['Understood as', 1]        # there for a reader of the screen


def test_the_box_grows_with_its_words_and_by_its_bar(page):
    f = page.frames[-1]
    one = box(f, '.cp')
    f.fill('.cp textarea', 'saham bank yang RSI-nya di bawah 40 dan asing beli bersih lima hari berturut-turut, urutkan dari yang terbesar')
    three, send = box(f, '.cp'), box(f, '.cp [type=submit]')
    shot(page, 'long')
    assert three['h'] >= one['h'] + 40 and three['bottom'] == one['bottom'] and abs(send['bottom'] - (three['bottom'] - 4)) <= 1
    f.fill('.cp textarea', '')
    assert box(f, '.cp')['h'] == one['h']
    g = f.locator('.gr').bounding_box()
    assert f.evaluate("getComputedStyle(document.querySelector('.gr'), '::after').opacity") == '1'
    page.mouse.move(g['x'] + 44, g['y'] + 22)
    page.mouse.down()
    page.mouse.move(g['x'] + 44, g['y'] - 60, steps=5)
    page.mouse.up()
    assert box(f, '.cp')['h'] >= one['h'] + 60


def test_the_models_come_from_below_and_the_page_stays_their_owner(page, monkeypatch):
    f = page.frames[-1]
    f.locator('.mt0').tap()
    f.locator('.ps .lv0 button').first.wait_for()
    page.wait_for_timeout(300)
    shot(page, 'model')
    sheet = box(f, '.ps')
    assert sheet['bottom'] == page.viewport_size['height'] - BAR and sheet['w'] == page.viewport_size['width'] and f.evaluate(OUT) == []
    # the chosen reasoning is marked, in the sheet as over the box
    assert f.locator('.ps .lv0 [aria-checked=true]').evaluate("e => getComputedStyle(e).backgroundColor === getComputedStyle(document.body).color")
    f.locator('.ps .lv0 button').first.tap()                                     # a choice leaves the list open, as it did
    assert f.locator('.ps').is_visible() and f.locator('.mt0').get_attribute('aria-expanded') == 'true'
    f.locator('.ps .ps-h strong').tap()
    assert f.locator('.ps').is_visible()
    f.locator('.ps-x').tap()
    assert not f.locator('.ps').count() and not f.locator('#models').is_visible() and f.locator('.mt0').get_attribute('aria-expanded') == 'false'
    f.locator('.mt0').tap()
    f.locator('.ps').wait_for()
    page.keyboard.press('Escape')
    assert not f.locator('.ps').count() and f.locator('.mt0').get_attribute('aria-expanded') == 'false'


def test_new_question_and_the_history_are_the_bars(page):
    f = page.frames[-1]
    answers.ask(f, 'support AAXX')
    page.wait_for_timeout(300)
    shot(page, 'card')
    assert f.evaluate(OUT) == []
    told(page, 'history')
    f.locator('#hist .hy-r').first.wait_for()
    shot(page, 'history')
    assert box(f, '#hist')['h'] == page.viewport_size['height'] - BAR and box(f, '#hist')['w'] == page.viewport_size['width']
    told(page, 'history')                                                        # asked for twice it stays
    page.wait_for_timeout(100)
    assert f.locator('#hist').is_visible()
    told(page, 'new')
    f.locator('.hello').wait_for()
    assert not f.locator('#hist').is_visible() and not f.locator('.me').count() and f.evaluate("!document.querySelector('#card').inert")


@pytest.mark.parametrize('q', ['banyak angka', 'institusi beli bank per hari', 'net asing per sektor', 'tren', 'kolom', 'volume per minggu', 'panel AAXX', 'berchart satu saham', 'P/E BBCA berapa?', 'uji AAXX', 'broker AAXX', 'bullish flag'])
def test_every_kind_of_answer_stays_on_the_screen(page, q):
    f = page.frames[-1]
    answers.ask(f, q)
    page.wait_for_timeout(500)
    shot(page, 'kind_' + q.split()[0].replace('/', '') + q.split()[-1][:4].replace('?', ''))
    assert f.evaluate(OUT) == [] and f.evaluate('document.documentElement.scrollWidth <= innerWidth')


def test_without_edges_bar_it_is_the_page_of_before(page):
    f = page.frames[-1]
    page.evaluate("document.documentElement.removeAttribute('data-phone-bar')")
    f.locator('.ai-h').wait_for()
    assert box(f, '#card')['x'] == 12 and f.locator('.cp-n').is_visible() and f.locator('.cp textarea').get_attribute('placeholder').startswith('Ask in your own words')
    f.locator('.mt0').tap()
    f.locator('#models:not([hidden]) .lv0').wait_for()
    assert not f.locator('.ps').count()


def test_the_page_keeps_its_own_head_when_the_file_for_a_phone_does_not_come(page):
    page.route('**/phone-*.js', lambda r: r.abort())
    page.reload()
    f = page.frames[-1]
    f.locator('.ai-h').wait_for()
    assert f.locator('.ai-h [data-a=new]').is_visible() and f.locator('.ai-h [data-a=hist]').is_visible()
