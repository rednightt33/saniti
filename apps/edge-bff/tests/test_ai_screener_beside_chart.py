"""The AI Screener's page as the chat of the Terminal's right panel (EXEC UD1034, ai_screener/src/beside-chart.ts), in a real browser beside a chart that is made up here (shared/chart-chat.ts ChatHost). The Terminal's own side of it is
looked at by verification/terminal_api/terminal_look/chat_check.mjs, on the built Terminal with real rows.

- a question goes with the stock in front, its candles and the days picked; another stock's answer stands in the field until × or the chart moves;
- what an answer names is drawn on its own chart alone, once, and is kept, cleared, taken off one by one; another stock's asks for a press to open it;
- the letters are of few sizes, no table is cut at any width the panel has, and a question under way can be stopped.
Needs Playwright with EDGE_TEST_CHROMIUM and the built page."""
import json

import pytest

from e2e_people import CHROMIUM
from test_ai_screener_browser import ASK, BY, DATES, SENT, STATIC, answer, playwright, serve

HOST = """<!doctype html><body style="margin:0"><iframe id="f" style="border:0;width:315px;height:820px"></iframe><script>
const said = [], hear = []; let chart = { t: 'AAXX', name: 'AAXX', tf: 'daily', tfName: '1D', to: '2026-12-23', chg: -1.4, idx: true };
const n = 60, dates = Array.from({ length: n }, (_, k) => new Date(Date.UTC(2026, 9, 25 + k)).toISOString().slice(0, 10)), c = dates.map((_, k) => 1000 + (k % 9) * 10);
window.told = said; window.move = x => { chart = { ...chart, days: undefined, ...x }; hear.forEach(f => f()) };
window.edgeChatHost = { chart: () => chart, watch: f => hear.push(f), pick: () => said.push(['pick']), unpick: () => window.move({}), open: t => said.push(['open', t]), go: r => said.push(['go', r]), key: e => said.push(['key', e.code]), fold() {},
  levels: xs => xs.map(x => ({ ...x, kind: 'level', note: 'peak of 9 Sep' })), trend: () => ({ id: 'trend', kind: 'trend', tone: 'down', label: 'Downtrend, now at', note: 'peaks of 23 Oct and 3 Dec', a: { at: dates[2], v: 1100 }, b: { at: dates[9], v: 1080 }, now: 1055 }),
  marks: ks => ks.map((k, j) => ({ id: k, kind: 'day', tone: 'ink', label: '', note: '', at: k, n: j + 1 })), show: xs => said.push(['show', xs.map(x => x.id)]), keep: xs => { said.push(['keep', xs.map(x => x.id)]); return true }, light: (id, go) => said.push(['light', id, !!go]),
  data: async () => ({ dates, o: c, h: c.map(x => x + 5), l: c.map(x => x - 5), c, v: c.map(() => 1000) }) };
document.getElementById('f').src = '/ai_screener-app/?chart=1'</script>"""
# the days on which the price closed over 1,060, as the service gives them to be read (apps/screener-table src/on-chart.ts)
READ = {'tf': 'daily', 'conds': [{'id': 'c1', 'br': '', 'def': {'key': 'x', 'group': 'tech', 'kind': 'num', 'ref': {'kind': 'indicator', 'indicator': 'I17', 'params': {'length': 1, 'source': 'close'}, 'output': 'roc'}},
                                  'how': {'kind': 'number', 'op': 'lt', 'v': 0, 'v2': None, 'n': 1, 'sh': 0, 'scale': 1, 'pct': 1}}], 'logic': 'all', 'need': 1, 'parts': [[0]], 'classes': {}}
DAYS = {'kind': 'days', 'language': 'id', 'by': BY, 'note': '', 'dates': DATES, 'stock': 'AAXX', 'ask': ASK, 'words': {'conds': [{'id': 'c1', 'text': 'Price change (1 day) below 0', 'head': 'Change', 'kind': 'number', 'unit': '%', 'tf': 'daily'}], 'rank': None, 'stocks': []},
        'found': {'t': 'AAXX', 'name': 'PT A', 'days': [], 'of': 0, 'from': None, 'to': None}, 'read': READ}


@pytest.fixture
def chat():
    if not (STATIC / 'ai_screener-app/index.html').is_file():
        pytest.skip('the page is not built (cd apps/edge-bff/ai_screener && npm run build)')
    slow = []

    def route(r):
        url = r.request.url
        if url.endswith('/host'):
            return r.fulfill(body=HOST, headers={'content-type': 'text/html'})
        if url.endswith('/ask') and r.request.post_data:
            body = json.loads(r.request.post_data)
            SENT.append(body)
            if 'lama' in body['q']:
                return slow.append(r)
            if 'tandai' in body['q']:
                return r.fulfill(json=DAYS)
            a = answer(body['q'])
            t = body['q'].split()[-1]
            return r.fulfill(json={**a, 'stock': t, 'facts': {**a['facts'], 't': t}} if t in ('ABXX', 'ACXX') and a['kind'] == 'stock' else a)
        return serve(r)
    with playwright.sync_playwright() as pw:
        browser = pw.chromium.launch(executable_path=CHROMIUM, headless=True)
        try:
            p = browser.new_page(viewport={'width': 1000, 'height': 840})
            p.errors = []
            p.on('pageerror', lambda e: p.errors.append(str(e)))
            p.route('**/*', route)
            p.goto('http://edge.test/host')
            f = p.wait_for_selector('#f').content_frame()
            f.wait_for_selector('body[data-ready]')
            yield p, f
            assert not p.errors, p.errors
        finally:
            browser.close()


def ask(f, q):
    n = f.locator('.an .by').count()
    f.fill('.cp textarea', q)
    f.press('.cp textarea', 'Enter')
    f.wait_for_function('n => document.querySelectorAll(".an .by").length > n && !document.querySelector(".an .wt")', arg=n)


def told(p, what):
    return p.evaluate('w => window.told.filter(x => x[0] === w).map(x => x[1])', what)


def test_a_question_goes_with_the_chart_in_front_and_the_days_picked(chat):
    p, f = chat
    assert f.inner_text('.cxr').split() == ['AA', 'AAXX', '1D', 'Select', 'days'] and f.get_attribute('.cp textarea', 'placeholder') == 'Ask about AAXX, or @ another stock'
    assert 'Kenapa AAXX turun?' in f.inner_text('.sg')
    ask(f, 'support')
    assert SENT[-1]['on'] == {'t': 'AAXX', 'tf': 'daily'}
    f.click('[data-c="pick"]')
    p.evaluate("window.move({ days: { from: '2026-12-01', to: '2026-12-17' } })")
    assert told(p, 'pick') and '1 – 17 Dec' in f.inner_text('.cxr') and f.get_attribute('.cp textarea', 'placeholder') == 'Ask about these days'
    ask(f, 'broker di sini')
    assert SENT[-1]['on'] == {'t': 'AAXX', 'tf': 'daily', 'from': '2026-12-01', 'to': '2026-12-17'} and f.locator('.me small').last.inner_text() == '1 – 17 Dec'
    f.click('[data-c="unpick"]')
    ask(f, 'support few')
    assert 'from' not in SENT[-1]['on']
    f.press('.cp textarea', 'Alt+b')
    assert told(p, 'key') == ['KeyB']


def test_an_instrument_that_is_no_idx_share_says_so_and_sends_no_chart(chat):
    p, f = chat
    p.evaluate("window.move({ t: 'CRYPTO:BTCUSDT', name: 'BTCUSDT', idx: false })")
    assert 'not in this chat yet' in f.inner_text('.hello')
    ask(f, 'support')
    assert 'on' not in SENT[-1] or SENT[-1]['on'] is None


def test_what_an_answer_names_is_drawn_kept_cleared_and_taken_off(chat):
    p, f = chat
    ask(f, 'support dan trennya')
    assert told(p, 'show')[-1] == ['Resistance', 'Support', '200-day average', 'trend']           # past its support: the next level under it, which the answer names
    f.click('.own tr[data-k="Support"] [data-c="off"]')
    assert told(p, 'show')[-1] == ['Resistance', '200-day average', 'trend']
    f.click('[data-c="keep"]')
    assert told(p, 'keep') == [['Resistance', '200-day average', 'trend']] and told(p, 'show')[-1] == [] and 'Kept on the chart' in f.inner_text('.kp')
    ask(f, 'support few')
    assert told(p, 'show')[-1] == ['Resistance', 'Support', '52-week low']
    f.click('.kp [data-c="clear"]')
    assert told(p, 'show')[-1] == [] and f.locator('.kp').last.inner_text() == 'Draw on chart'
    ask(f, 'tandai hari turun')
    assert f.locator('.kp').nth(1).inner_text() == 'Draw on chart'


def test_the_days_are_read_over_the_whole_chart_and_a_row_shows_its_day(chat):
    p, f = chat
    ask(f, 'tandai hari turun')
    assert f.locator('.an p').last.inner_text().startswith('6 hari sejak 3 Nov, terakhir 18 Des. Lima hari kemudian harganya naik di 6 dari 6')
    assert told(p, 'show')[-1] == ['2026-11-03', '2026-11-12', '2026-11-21', '2026-11-30', '2026-12-09', '2026-12-18']
    row = f.locator('.dy tbody tr').first
    assert (row.locator('.dot').inner_text(), row.locator('td b').first.inner_text()) == ('6', '18 Dec')
    row.click()
    assert ['light', '2026-12-18', True] in p.evaluate('window.told')
    assert f.locator('[data-c="all"]').count() == 0                                                # six rows are all of them


def test_days_picked_that_hold_none_say_so_and_nothing_is_waited_for(chat):
    p, f = chat
    p.evaluate("window.move({ days: { from: '2026-11-04', to: '2026-11-06' } })")
    ask(f, 'tandai hari turun')
    assert f.locator('.an p').last.inner_text() == 'AAXX tidak pernah mengalaminya di chart ini, 4 Nov sampai 6 Nov.'
    assert f.locator('.an .wt').count() == 0 and f.locator('.an .own').count() == 0 and told(p, 'show')[-1:] in ([], [[]])


def test_another_stock_is_never_drawn_on_this_chart(chat):
    p, f = chat
    ask(f, 'support ABXX')
    assert told(p, 'show')[-1:] in ([], [[]]) and f.inner_text('.who').split()[1:] == ['ABXX', '1D'] and 'chart: AAXX' in f.inner_text('.cxr')
    ask(f, 'dan broker')                                                                          # a question without a name goes on with it
    assert SENT[-1]['on'] == {'t': 'ABXX', 'tf': 'daily'}
    f.click('.kp [data-c="open"]')
    assert told(p, 'open') == ['ABXX'] and told(p, 'show')[-1:] in ([], [[]])
    p.evaluate("window.move({ t: 'ABXX', name: 'ABXX' })")
    assert told(p, 'show')[-1] == ['Resistance', 'Support', '200-day average'] and 'chart:' not in f.inner_text('.cxr') and 'Keep on chart' in f.inner_text('.kp >> nth=0')
    # the chart goes back: the lines leave it with their answer
    p.evaluate("window.move({ t: 'AAXX', name: 'AAXX' })")
    assert told(p, 'show')[-1] == [] and f.inner_text('.kp >> nth=0') == 'Open ABXX and draw'
    ask(f, 'support ACXX')
    f.click('[data-c="back"]')
    ask(f, 'support few')
    assert SENT[-1]['on'] == {'t': 'AAXX', 'tf': 'daily'}


def test_a_question_under_way_is_stopped(chat):
    _, f = chat
    f.fill('.cp textarea', 'lama sekali')
    f.press('.cp textarea', 'Enter')
    f.click('.cp .stop')
    assert 'Stopped.' in f.inner_text('.no0') and f.locator('.cp .stop').count() == 0
    ask(f, 'support')


LOOK = """() => { const sizes = new Set(), cut = []; for (const e of document.querySelectorAll('body *')) { const t = [...e.childNodes].some(n => n.nodeType === 3 && n.data.trim()), r = e.getBoundingClientRect(); if (!t || !r.width || getComputedStyle(e).visibility === 'hidden') continue;
  sizes.add(parseFloat(getComputedStyle(e).fontSize)); if (e.closest('.own,.cxr,.kp,.cp-b,.sg') && (r.right > innerWidth - 13 || e.scrollWidth > e.clientWidth + 1 && getComputedStyle(e).display !== 'inline')) cut.push(e.outerHTML.slice(0, 120)) }
  return { sizes: [...sizes].sort((a, b) => a - b), cut, over: document.documentElement.scrollWidth - innerWidth, thread: document.querySelector('.ai-t').scrollWidth - document.querySelector('.ai-t').clientWidth } }"""


@pytest.mark.parametrize('width', [260, 279, 315, 360, 520])
def test_the_panel_has_few_sizes_of_letters_and_nothing_is_cut(chat, width):
    p, f = chat
    p.evaluate("w => { document.getElementById('f').style.width = w + 'px' }", width)
    for q in ('support dan trennya', 'broker', 'tandai hari turun', 'support ABXX'):
        ask(f, q)
    x = f.evaluate(LOOK)
    assert not x['cut'] and x['over'] <= 0 and x['thread'] <= 0, x
    # the Terminal's own four, and those of the dots (their number, a stock's two letters)
    assert set(x['sizes']) <= {7, 8.5, 10.5, 11, 11.5, 12}, x['sizes']
