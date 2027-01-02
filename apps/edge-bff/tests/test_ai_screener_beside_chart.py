"""The AI Screener's page as the chat of the Terminal's right panel (EXEC UD1034, ai_screener/src/beside-chart.ts), in a real browser beside a chart that is made up here (shared/chart-chat.ts ChatHost). The Terminal's own side of it is
looked at by verification/terminal_api/terminal_look/chat_check.mjs, on the built Terminal with real rows.

- a question goes with the stock in front, its candles and the days picked; another stock's answer stands in the field until × or the chart moves;
- what an answer names is drawn on its own chart alone, once, and is kept, cleared, taken off one by one; another stock's asks for a press to open it;
- the letters are of few sizes, no table is cut at any width the panel has, and a question under way can be stopped.
Needs Playwright with EDGE_TEST_CHROMIUM and the built page."""
import json
import os
import re

import pytest

from e2e_people import CHROMIUM
from test_ai_screener_browser import ASK, BRANCH, BY, CUTS, DATES, SENT, STATIC, answer, playwright, serve

HOST = """<!doctype html><body style="margin:0"><iframe id="f" style="border:0;width:315px;height:820px"></iframe><script>
const said = [], hear = [], own = id => id && id.split('/').pop(); window.mine = []; window.times = 1; let chart = { t: 'AAXX', name: 'AAXX', tf: 'daily', tfName: '1D', to: '2026-12-23', chg: -1.4, idx: true };
const n = 60, dates = Array.from({ length: n }, (_, k) => new Date(Date.UTC(2026, 9, 25 + k)).toISOString().slice(0, 10)), c = dates.map((_, k) => 1000 + (k % 9) * 10);
window.told = said; window.move = x => { chart = { ...chart, days: undefined, ...x }; hear.forEach(f => f()) };
window.edgeChatHost = { chart: () => chart, watch: f => hear.push(f), pick: () => said.push(['pick']), unpick: () => window.move({}), unmark: k => { said.push(['unmark', k]); window.move({ marks: chart.marks.filter(m => m.n !== k), days: chart.days }) }, hovers: () => !!window.over, open: t => said.push(['open', t]), go: r => said.push(['go', r]), key: e => said.push(['key', e.code]), fold() {},
  levels: xs => xs.map(x => ({ ...x, kind: 'level', note: 'peak of 9 Sep' })), trend: () => ({ id: 'trend', kind: 'trend', tone: 'down', label: 'Downtrend, now at', note: 'peaks of 23 Oct and 3 Dec', a: { at: dates[2], v: 1100 }, b: { at: dates[9], v: 1080 }, now: 1055 }),
  marks: ks => ks.map((k, j) => ({ id: k.from ?? k, kind: 'day', tone: 'ink', label: '', note: '', at: k.from ?? k, n: j + 1 })), view: () => ({ from: dates[24], to: dates[n - 1] }), show: xs => { const ids = xs.map(x => x.id); window.whose = [...new Set(ids.map(i => i.split('/')[0]))]; if (JSON.stringify(ids) !== window.last) { window.last = JSON.stringify(ids); said.push(['show', ids.map(own)]) } }, keep: (xs, as) => { said.push(['keep', xs.map(x => own(x.id))]); window.mine.unshift({ ...as, day: '2026-12-23', hidden: false }); return true }, kept: () => window.mine, veil: (g, h) => { window.mine.find(x => x.g === g).hidden = h; hear.forEach(f => f()) }, drop: g => { window.mine = window.mine.filter(x => x.g !== g); hear.forEach(f => f()) }, opened: () => window.times, light: (id, go) => said.push(['light', own(id), !!go]),
  shown: () => window.seen, alike: (d, after, ids) => { said.push(['alike', d, after, ids ?? null]); return window.like && { ...window.like, after } },
  logos: () => ({ 'CRYPTO:BTC': 'v1' }), price: v => v.toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 }), now: () => window.clock,
  data: async tf => window.coin ? (said.push(['data', tf ?? null]), window.coin) : ({ dates, o: c, h: c.map(x => x + 5), l: c.map(x => x - 5), c, v: c.map(() => 1000), ...(window.rows ? { rows: window.rows } : {}) }) };
window.seen = [{ id: 'I13', params: { length: 14 }, name: 'RSI 14' }, { id: 'I68', params: {}, name: 'Chart Patterns' }];
const W = (v, w) => ({ v, w }), P = (from, to, chg, later, v) => ({ from, to, chg, later, figs: [W(v, -1)] });
window.like = { from: '2026-12-01', to: '2026-12-10', n: 10, by: [{ id: 'I13', name: 'RSI 14', color: '#f5a623' }], figs: [W('33', -1)], hidden: ['SMA 50'], bare: ['Chart Patterns'], near: [P('2026-11-02', '2026-11-11', -3.2, 1.4, '35'), P('2026-10-26', '2026-11-01', 2.1, -.6, '36')], next: null, since: '2026-10-25', until: '2026-12-23', late: null };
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
        if '/history/last?on=' in url:                    # the last chat of the chart's ticker: none, but where a test puts one
            p.asked.append(url.split('on=')[1])
            return r.fulfill(json=p.last.get(url.split('on=')[1]) or {'id': None, 'earlier': 0, 'turns': []})
        if url.endswith('/ask') and r.request.post_data:
            body = json.loads(r.request.post_data)
            SENT.append(body)
            if 'lama' in body['q']:
                return slow.append(r)
            if 'gagal' in body['q'] and p.fail:
                return r.fulfill(status=424, json={'error': {'code': 'MODEL_BUSY', 'message': 'The AI is busy. Ask again in a minute.'}})
            if body.get('on', {}).get('t') == 'CRYPTO:BTC' and 'saham' not in body['q']:
                return r.fulfill(json=coin(body['q']))
            if 'hari besar' in body['q'] or 'jejak' in body['q'] or 'uji' in body['q']:
                return r.fulfill(json={**past(body['q']), **p.more})
            if 'tandai' in body['q'] or body['q'] == 'Hanya yang baru':
                return r.fulfill(json={**DAYS, **p.more})
            if 'broker' in body['q'] and body['on'].get('marks') and 'saja' not in body['q']:
                return r.fulfill(json=over_marks(body['on']['marks'], answer(body['q'])))
            if 'broker' in body['q'] and body['on'].get('from') and ':' not in body['on']['t']:
                return r.fulfill(json={**answer(body['q']), 'over': f"{body['on']['from']}..{body['on']['to']}"})            # as the engine keeps the days picked
            if 'serupa' in body['q'] or 'seperti ini' in body['q']:
                return r.fulfill(json=alike(body['q']))
            a = answer(body['q'])
            if 'P/B' not in body['q'] and 'unused' in body['q']:
                a = {**a, 'unused': {'from': '2026-12-01', 'to': '2026-12-10'}}
            t = body['q'].split()[-1]
            return r.fulfill(json={**a, 'stock': t, 'facts': {**a['facts'], 't': t}} if t in ('ABXX', 'ACXX') and a['kind'] == 'stock' else a)
        return serve(r)
    with playwright.sync_playwright() as pw:
        browser = pw.chromium.launch(executable_path=CHROMIUM, headless=True)
        try:
            p = browser.new_page(viewport={'width': 1000, 'height': 840})
            p.errors, p.asked, p.last, p.fail, p.slow = [], [], {}, True, slow
            p.more = {}                                          # what a reply of marked days has besides
            p.on('pageerror', lambda e: p.errors.append(str(e)))
            p.route('**/*', route)
            p.goto('http://edge.test/host')
            f = p.wait_for_selector('#f').content_frame()
            f.wait_for_selector('body[data-ready]')
            f.wait_for_selector('.hello')                # no chat of this ticker before
            yield p, f
            assert not p.errors, p.errors
        finally:
            browser.close()


LIKE = {'t': 'AAXX', 'd': 0, 'n': 50, 'span': {'from': '2026-12-01', 'to': '2026-12-10', 'n': 10}, 'was': [[33.1, -2.5, 10, 9]], 'of': [{'id': 'f1', 'i': 'I13', 'f': 'n1', 'op': 'gt', 'v': 0, 'v2': None, 'n': 1, 'p': {}, 'tf': 'daily'}]}


def past(q):
    """what the chart itself works out (EXEC UD1034 stage 2): its big days, a broker's trail, what came after"""
    base = {**DAYS, 'next': {'id': ['Kalau 3 kali hari biasa?'], 'en': []}}
    if 'uji' in q:
        return {**base, 'seek': {'test': {'held': [5]}}}
    return {**{k: v for k, v in base.items() if k != 'read'}, 'ask': {**ASK, 'conds': []}, 'words': {'conds': [], 'rank': None, 'stocks': []}, 'stock': 'ABXX' if 'ABXX' in q else 'AAXX',
            **({'seek': {'who': 'AZ'}, 'whose': 'Sucor Sekuritas'} if 'jejak' in q else {'seek': {'big': 4}})}


COIN = {'name': 'BTC', 'pair': 'BTCUSDT', 'contract': True, 'spot': True, 'clock': 'UTC', 'live': True, 'logo': 'v1'}
# 400 candles of an hour that swing, with the longs closed by force on every fortieth; the newest still runs
HOURS = '''window.clock = '2026-12-30T01:08'; window.make = (n, last) => { const dates = Array.from({ length: n }, (_, k) => new Date(Date.UTC(2026, 11, 13) + k * 3600e3).toISOString().slice(0, 16)), c = dates.map((_, k) => k === n - 1 && last ? last : 48000 + 900 * Math.sin(k / 17) + 90 * Math.sin(k)), o = c.map((_, k) => c[Math.max(0, k - 1)]), z = f => dates.map((_, k) => k === n - 1 ? null : f(k));
  window.coin = { dates, o, h: c.map((y, k) => Math.max(y, o[k]) + 30), l: c.map((y, k) => Math.min(y, o[k]) - 30), c, v: c.map(() => 900), running: true, contract: { step: 3600, c: z(k => c[k]), f: z(k => k % 5 - 2), fu: z(k => (k % 5 - 2) * 4e7), s: z(() => 1), su: z(() => 4e4), oi: z(k => 1e5 + k), ls: z(() => 1.5), fr: z(() => 1e-4), paid: z(() => 1e-4), lo: z(k => k % 40 ? 0 : 210), sh: z(() => 0) } } }; window.make(400)'''


def coin(q):
    """An answer about a coin as the service gives it (apps/screener-table/src/coin.ts): what is asked, never a figure."""
    base = {**{k: v for k, v in DAYS.items() if k != 'read'}, 'stock': 'CRYPTO:BTC', 'coin': {'name': 'BTC', 'tf': '1h', 'contract': True}, 'ask': {**ASK, 'conds': [], 'uni': {'only': ['CRYPTO:BTC']}, 'tf': '1h'}, 'words': {'conds': [], 'rank': None, 'stocks': []}, 'read': {'tf': '1h', 'conds': [], 'logic': 'all', 'need': 1, 'parts': []}, 'next': {'id': ['Gambar trennya juga'], 'en': []}}
    if 'broker' in q:
        return {'kind': 'cannot', 'language': 'id', 'by': BY, 'missing': ['broker BTC'], 'note': 'BTC diperdagangkan di bursa kripto.'}
    if 'level' in q:
        return {**base, 'seek': {'levels': 1}, **({'finer': '15m'} if '15' in q else {}), **({'read': {**base['read'], 'tf': '4h'}} if '4 jam' in q else {})}
    if 'tajam' in q:
        return {**base, 'seek': {'big': 4}}
    held = {**base, 'ask': {**base['ask'], 'later': 24, 'conds': [{'id': 'c1', 'i': 'DV05.long', 'f': 'n1', 'op': 'gt', 'v': 8}]}, 'words': {'conds': [{'id': 'c1', 'text': 'Longs liquidated above $8M', 'head': 'Longs liquidated', 'kind': 'number', 'unit': 'US$ M', 'tf': 'daily'}], 'rank': None, 'stocks': []},
            'read': {'tf': '1h', 'logic': 'all', 'need': 1, 'parts': [[0]], 'conds': [{'id': 'c1', 'br': '', 'def': {'key': 'x', 'group': 'contract', 'kind': 'num', 'ref': {'key': 'dv_liquidations', 'out': 'long', 'neg': True, 'params': {'unit': 'USDT', 'roll': 1}}}, 'how': {'kind': 'number', 'op': 'gt', 'v': 8, 'v2': None, 'n': 1, 'sh': 0, 'scale': 1e6}}]}}
    if 'target' in q:
        return {**held, 'seek': {'test': {'held': [20], 'target': 3, 'stop': 2}}}
    return {**held, 'seek': {'now': 1}, 'figures': [{'id': 'c1', 'n': 'Longs liquidated', 'u': 'US$ M', 'late': True}]} if 'sekarang' in q else held


def over_marks(marks, a):
    """Brokers over the days marked with Alt+S and the period of Alt+B (EXEC UD1164), as the service gives them; the data has nothing of the days before December."""
    def side(s):
        rows = [(c, [None if m['to'] < '2026-12-01' else round(s * (1.7 * k + 0.4 * j + 0.0032), 4) for j, m in enumerate(marks)]) for k, c in enumerate(('AK', 'BK', 'ZP', 'YP', 'CC'), 1)]
        return [{'c': c, 'n': f'Broker {c}', 'v': round(sum(v or 0 for v in per), 4), 'per': per} for c, per in reversed(rows)]
    return {**a, 'over': ','.join(f"{m['n']}={m['from']}..{m['to']}" for m in marks), 'facts': {**a['facts'], 'brokers': {'days': len(marks), 'from': marks[0]['from'], 'to': marks[-1]['to'], 'buyers': 30, 'of': 70, 'marks': marks, 'buy': side(1), 'sell': side(-1)}}}


def alike(q):
    """When else it was like the days picked, which the chart finds, or the stocks that look so now, from the service."""
    base = {'language': 'id', 'by': BY, 'note': '', 'dates': DATES}
    if 'saham' not in q:
        return {**base, 'kind': 'days', 'stock': 'AAXX', 'ask': {**ASK, 'conds': [], 'uni': {**ASK['uni'], 'only': ['AAXX']}}, 'words': {'conds': [], 'rank': None, 'stocks': []}, 'found': {'t': 'AAXX', 'name': 'PT A', 'days': [], 'of': 0, 'from': None, 'to': None},
                'alike': {'from': '2026-12-01', 'to': '2026-12-10'}, 'next': {'id': ['Saham apa yang sekarang seperti ini?', 'Kalau 20 hari kemudian?'], 'en': []}}
    s, cell = answer('x'), lambda v: {'f1': {'ok': True, 'v': v, 'ago': None, 'went': -1}, 'like': {'ok': True, 'v': 80, 'ago': None}}        # noqa: E731
    rows = [{**r, 'cells': cell(34 + k)} for k, r in enumerate(s['answer']['rows'][:9])]
    return {**base, 'kind': 'screen', 'ask': {**ASK, 'conds': [], 'uni': {**ASK['uni'], 'adv': 5}, 'like': LIKE}, 'words': {'conds': [], 'rank': None, 'stocks': [{'k': 'adv', 'v': '', 'text': 'Value a day Rp 5B or more'}], 'like': {'t': 'AAXX', 'text': 'Like AAXX', 'figures': [{'id': 'f1', 'text': 'RSI 14', 'head': 'RSI', 'kind': 'number', 'unit': '', 'tf': 'daily'}]}},
            'answer': {'rows': rows, 'match': len(rows), 'eligible': 900, 'total': 900, 'like': {'row': {**rows[0], 't': 'AAXX', 'cells': cell(33.1)}, 'day': '2026-12-10', 'v': {'f1': 33.1}, 'of': 139}}, 'chart': {'bare': ['I68']}}


def ask(f, q):
    n = f.locator('.an .by').count()
    f.fill('.cp textarea', q)
    f.press('.cp textarea', 'Enter')
    f.wait_for_function('n => document.querySelectorAll(".an .by").length > n && !document.querySelector(".an .wt")', arg=n)


def asked_over():
    """The chart the last question went with, without the indicators seen on it and without the word for the history (`over`, the chart itself)."""
    return {k: v for k, v in SENT[-1]['on'].items() if k not in ('shown', 'over')}


def told(p, what):
    return p.evaluate('w => window.told.filter(x => x[0] === w).map(x => x[1])', what)


def test_a_question_goes_with_the_chart_in_front_and_the_days_picked(chat):
    p, f = chat
    assert f.inner_text('.cxr').split() == ['AA', 'AAXX', '1D', 'Select', 'days'] and f.get_attribute('.cp textarea', 'placeholder') == 'Ask about AAXX, or @ another stock'
    assert 'Kenapa AAXX turun?' in f.inner_text('.sg')
    ask(f, 'support')
    assert asked_over() == {'t': 'AAXX', 'tf': 'daily'}
    f.click('[data-c="pick"]')
    p.evaluate("window.move({ days: { from: '2026-12-01', to: '2026-12-17' } })")
    assert told(p, 'pick') and '1–17 Dec' in f.inner_text('.cxr') and f.get_attribute('.cp textarea', 'placeholder') == 'Ask about these days'
    ask(f, 'broker di sini')
    assert asked_over() == {'t': 'AAXX', 'tf': 'daily', 'from': '2026-12-01', 'to': '2026-12-17'} == SENT[-1]['on']['over'] and f.locator('.me small').last.inner_text() == 'B 1–17 Dec'
    f.click('[data-c="unpick"]')
    ask(f, 'support few')
    assert 'from' not in SENT[-1]['on']
    f.press('.cp textarea', 'Alt+b')
    assert told(p, 'key') == ['KeyB']


S1, S2, B = {'n': 'S1', 'from': '2026-11-10', 'to': '2026-11-10'}, {'n': 'S2', 'from': '2026-12-11', 'to': '2026-12-11'}, {'from': '2026-12-01', 'to': '2026-12-04'}
TABLE = '''() => { const w = [...document.querySelectorAll('.bw')].at(-1), t = w.querySelector('table'), rows = [...t.tBodies[0].rows].filter(r => r.cells.length > 1); return { head: [...t.tHead.rows[0].cells].map(c => c.innerText.replace(/\\s+/g, ' ')), first: [...rows[0].cells].map(c => c.innerText.trim()), rows: rows.length,
  tall: [...new Set(rows.map(r => Math.round(r.getBoundingClientRect().height)))], side: w.scrollWidth - w.clientWidth, page: document.documentElement.scrollWidth - innerWidth, stays: getComputedStyle(rows[0].cells[0]).position } }'''


def test_the_days_marked_on_the_chart_stand_in_the_field_and_go_with_the_question(chat):
    """EXEC UD1164: Alt+S on the chart marks a day; the field lists them with the period of Alt+B, from the left, and the answer has a column for each."""
    p, f = chat
    assert f.locator('.mks').count() == 0 and 'Alt+S' not in f.inner_text('.cp')
    p.evaluate('x => window.move(x)', {'marks': [S1, S2], 'days': B})
    assert f.inner_text('.mks').split() == ['S1', '10', 'Nov', 'B', '1–4', 'Dec', 'S2', '11', 'Dec'] and 'Alt+S day' in f.inner_text('.cxr')
    ask(f, 'broker yang paling banyak membeli')
    marks = [S1, {'n': 'B', **B}, S2]
    assert asked_over() == {'t': 'AAXX', 'tf': 'daily', **B, 'marks': marks} and SENT[-1]['on']['over'] == {'t': 'AAXX', 'tf': 'daily', **B}
    assert f.locator('.me small').last.inner_text().split() == ['S1', '10', 'Nov', 'B', '1–4', 'Dec', 'S2', '11', 'Dec']
    x = f.evaluate(TABLE)
    assert (x['head'], x['first']) == (['Broker', 'Total 3 days', 'S1 10 Nov', 'B 1–4 Dec', 'S2 11 Dec'], ['CC', '+18.2B', '—', '+8.9B', '+9.3B']) and x['rows'] == 10 and len(x['tall']) == 1 and x['side'] <= 1 and x['page'] <= 0, x
    ask(f, 'broker di S2 saja')                                     # the one that is named is the days the question is of
    assert (SENT[-1]['on']['from'], SENT[-1]['on']['to'], len(SENT[-1]['on']['marks'])) == (S2['from'], S2['to'], 3) and f.locator('.me small').last.inner_text().split() == ['S2', '11', 'Dec'] and SENT[-1]['on']['over']['from'] == S2['from']
    f.click('.mks [data-n="S1"]')
    assert told(p, 'unmark') == ['S1'] and 'S1' not in f.inner_text('.mks')
    f.click('.mks [data-n="B"]')
    assert f.inner_text('.mks').split() == ['S2', '11', 'Dec']
    # Alt+S typed in the field goes to the chart the pointer stands over, and stays here where it stands over none
    f.fill('.cp textarea', 'siapa')
    f.press('.cp textarea', 'Alt+s')
    assert told(p, 'key') == []
    p.evaluate('window.over = true')
    f.press('.cp textarea', 'Alt+s')
    assert told(p, 'key') == ['KeyS'] and f.evaluate('[document.activeElement.tagName, document.querySelector(".cp textarea").value]') == ['TEXTAREA', 'siapa']
    p.evaluate("window.move({ t: 'ABXX', marks: [] })")
    assert f.locator('.mks').count() == 0


def test_along_from_a_mark_is_not_the_day_of_the_mark(chat):
    """ERRORS M2020: "sejak S1" was read as the day of S1 alone, and the days after it were told not to be there."""
    p, f = chat
    rows = '() => [...[...document.querySelectorAll(".an")].at(-1).querySelectorAll("tbody tr")].map(r => r.dataset.k).filter(Boolean)'
    ask(f, 'tandai net buy asing')
    p.wait_for_timeout(300)
    plain = f.evaluate(rows)
    p.evaluate('x => window.move(x)', {'marks': [S1]})
    asked = {}
    for q, want in (('sejak S1', lambda d: d >= S1['from']), ('sebelum S1', lambda d: d < S1['from']), ('di S1', lambda d: d == S1['from'])):
        ask(f, 'tandai net buy asing ' + q)
        p.wait_for_timeout(300)
        asked[q] = f.evaluate(rows)
        on = SENT[-1]['on']
        assert asked[q] == [d for d in plain if want(d)], (q, asked[q], plain, on)
        assert on['marks'] == [S1] and all(want(on[k]) for k in ('from', 'to')), (q, on)
    assert len(asked['sejak S1']) > 2 and len(asked['sejak S1']) + len(asked['sebelum S1']) == len(plain) and len(plain) > 4, (plain, asked)


def test_the_headings_of_the_broker_table_are_no_rows_of_the_answer(chat):
    """ERRORS M2020: what the model is told of the table over marks counted "Top accumulators" as its first row."""
    p, f = chat
    p.evaluate('x => window.move(x)', {'marks': [S1, S2], 'days': B})
    ask(f, 'broker yang paling banyak membeli')
    ask(f, 'broker nomor 2 itu beli saham apa lagi?')
    told_of = SENT[-1]['turns'][-1]['told']
    rows = f.evaluate("[...[...document.querySelectorAll('.bw')].at(0).querySelectorAll('tbody tr')].filter(r => r.cells.length > 1).map(r => r.cells[0].innerText.trim())")
    assert told_of == f"{len(rows)} rows, from the top: {', '.join(rows)}" and rows[0] == 'CC', (told_of, rows)


@pytest.mark.parametrize('width', [260, 315, 520])
def test_ten_marks_go_on_sideways_in_their_own_box(chat, width):
    p, f = chat
    p.evaluate("w => { document.getElementById('f').style.width = w + 'px' }", width)
    ten = [{'n': f'S{k + 1}', 'from': f'2026-12-{k * 2 + 1:02d}', 'to': f'2026-12-{k * 2 + 1:02d}'} for k in range(10)]
    p.evaluate('x => window.move(x)', {'marks': ten, 'days': {'from': '2026-12-20', 'to': '2026-12-23'}})
    ask(f, 'broker di sini')
    x = f.evaluate(TABLE)
    assert len(x['head']) == 13 and x['side'] > 20 and x['page'] <= 0 and len(x['tall']) == 1 and x['stays'] == 'sticky', x
    look = f.evaluate(LOOK)
    assert look['over'] <= 0 and look['thread'] <= 0 and set(look['sizes']) <= {7, 8.5, 10.5, 11, 11.5, 12}, look
    assert f.evaluate("document.querySelector('.mks').getBoundingClientRect().height") <= 98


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


def bar(f):
    return f.inner_text('.dw').split('\n') if f.locator('.dw-h').count() else []


def lines(f):
    """The opened list: each line's name, what stands under it, and whether it is shown."""
    return f.evaluate("[...document.querySelectorAll('.dw-r')].map(r => [r.querySelector('b').innerText, r.querySelector('span').innerText.replace(/\\d\\d:\\d\\d/, 'HH:MM'), !r.classList.contains('off')])")


def test_an_eye_hides_what_an_answer_drew_and_a_later_answer_hides_those_before_it(chat):
    """UD1057, the user 2026-12-30: "tambahin logo mata deh buat hide yang ada di overlay"."""
    p, f = chat
    assert bar(f) == []                                                                             # nothing drawn: no bar
    ask(f, 'support few')
    first = ['Resistance', 'Support', '52-week low']
    eye = f.locator('.kp [data-c="eye"]')
    assert (eye.get_attribute('title'), eye.get_attribute('aria-pressed'), bar(f)) == ('Hide', 'true', ['Drawings', '1 of 1 shown'])
    eye.click()
    assert told(p, 'show')[-1] == [] and eye.get_attribute('title') == 'Show' and bar(f)[1] == '0 of 1 shown' and 'Keep on chart' in f.inner_text('.kp')
    eye.click()
    assert told(p, 'show')[-1] == first
    # an answer that draws nothing leaves them; one that does takes their place, and the first is an eye away
    ask(f, 'asing gimana P/E')
    assert told(p, 'show')[-1] == first
    ask(f, 'tandai hari turun')
    days = ['2026-11-03', '2026-11-12', '2026-11-21', '2026-11-30', '2026-12-09', '2026-12-18']
    assert told(p, 'show')[-1] == days and eye.first.get_attribute('title') == 'Show' and bar(f)[1] == '1 of 2 shown'
    eye.first.click()
    assert told(p, 'show')[-1] == first + days and len(p.evaluate('window.whose')) == 2             # both, each known by its answer
    f.locator('.own tr[data-k="Support"]').hover()
    assert p.evaluate('window.told').pop() == ['light', 'Support', False]


def test_the_bar_lists_what_is_drawn_and_kept_each_with_an_eye_and_a_cross(chat):
    """UD1057: "semacam menu terpisah kecil saja yang intinya ada drawing apa saja di overlay beserta opsi show atau hide"."""
    p, f = chat
    ask(f, 'support few')
    f.click('.kp [data-c="keep"]')
    ask(f, 'support dan trennya')
    ask(f, 'tandai hari turun')
    f.click('.dw button[data-c="dw"]')
    assert lines(f) == [['Price change (1 day) below 0', '6 days · asked HH:MM', True], ['Support and resistance, trend line', '4 lines · asked HH:MM', False], ['Support and resistance', 'Kept on the chart · 23 Dec', True]]
    assert told(p, 'keep') == [['Resistance', 'Support', '52-week low']] and p.evaluate('[window.mine[0].name, window.mine[0].much]') == ['Support and resistance', '3 lines']
    eye, cross = (lambda k: f.locator('.dw-r').nth(k).locator('[data-c="dw-eye"]')), (lambda k: f.locator('.dw-r').nth(k).locator('[data-c="dw-x"]'))
    eye(1).click()
    assert [x[2] for x in lines(f)] == [True] * 3 and len(told(p, 'show')[-1]) == 10 and f.locator('.dw-l').count() == 1        # the list stays open
    eye(2).click()
    assert p.evaluate('window.mine[0].hidden') is True and bar(f)[1] == '2 of 3 shown'
    # all of them away, and those back that were there
    f.click('.dw-f [data-c="dw-all"]')
    assert [x[2] for x in lines(f)] == [False] * 3 and told(p, 'show')[-1] == [] and 'Show all' in f.inner_text('.dw-f')
    f.click('.dw-h [data-c="dw-all"]')
    assert [x[2] for x in lines(f)] == [True, True, False]
    # a cross takes one away: its answer offers to draw it again; "Clear all" leaves what was kept
    cross(0).click()
    assert [x[0] for x in lines(f)] == ['Support and resistance, trend line', 'Support and resistance'] and f.locator('.kp').last.inner_text() == 'Draw on chart'
    f.click('.dw-f [data-c="dw-clear"]')
    assert [x[1] for x in lines(f)] == ['Kept on the chart · 23 Dec'] and told(p, 'show')[-1] == [] and f.locator('.dw-f [data-c="dw-clear"]').is_disabled()
    cross(0).click()
    assert p.evaluate('window.mine') == [] and bar(f) == [] and [k.strip() for k in f.locator('.kp').all_inner_texts()] == ['Draw on chart'] * 3     # nothing left, and the first can be drawn again
    f.locator('.kp [data-c="draw"]').first.click()
    f.click('.dw-h b')
    assert f.locator('.dw-l').count() == 1
    f.press('.dw button[data-c="dw"]', 'Escape')
    assert f.locator('.dw-l').count() == 0
    f.click('.dw-h b')
    f.click('.me >> nth=-1')
    assert f.locator('.dw-l').count() == 0                                                          # Escape and a press beside it close it


def test_the_last_chat_of_the_ticker_comes_back_with_its_drawings_as_they_were_left(chat):
    """UD1057: "kalau seandainya INDY > AI chat > close terminal > buka lagi > bisa buka latest chat di INDY? jangan new chat karena akan tertumpuk"; and, while it was built, "Kalau seandainya dari Indi pindah ke BBCA selagi chat terbuka, maka tetap Indi"."""
    p, f = chat
    assert p.asked == ['AAXX']
    ask(f, 'support few')
    ask(f, 'tandai hari turun')
    ask(f, 'support dan trennya')
    f.locator('.kp [data-c="eye"]').nth(1).click()                                                  # the days beside the lines
    f.locator('.kp [data-c="clear"]').first.click()
    shown, chat_id = told(p, 'show')[-1], SENT[-1]['chat']
    assert len(shown) == 10
    turn = lambda q, a, at, **on: {'q': q, 'at': f'2026-12-23T{at}:00+00:00', 'n': None, 'on': {'t': 'AAXX', 'tf': 'daily', **on}, 'answer': {**{k: v for k, v in a.items() if k != 'by'}, 'note': ''}}      # noqa: E731
    p.last['AAXX'] = {'id': chat_id, 'earlier': 0, 'turns': [turn('support few', answer('support few'), '07:40'), turn('tandai hari turun', DAYS, '07:41'), turn('support dan trennya', answer('support dan trennya'), '07:42')]}

    def again():
        p.reload()
        f = p.wait_for_selector('#f').content_frame()
        f.wait_for_selector('.lc')
        f.wait_for_function('!document.querySelector(".an .wt")')
        return f
    n = len(SENT)
    f = again()
    assert f.inner_text('.lc') == 'Your last chat on AAXX, 23 Dec 14:42 · New chat' and len(SENT) == n, 'no model is asked'
    assert told(p, 'show')[-1] == shown and [' '.join(k.split()) for k in f.locator('.kp').all_inner_texts()] == ['Draw on chart', 'Keep on chart Clear', 'Keep on chart Clear'] and bar(f)[1] == '2 of 2 shown'
    assert 'Dihitung ulang' not in f.inner_text('.ai-t') and f.evaluate("(([m, b]) => m.top >= b.top - 1 && m.bottom <= b.bottom)([[...document.querySelectorAll('.me')].at(-1), document.querySelector('.ai-t')].map(e => e.getBoundingClientRect()))")
    f.click('.dw button[data-c="dw"]')
    assert [x[1] for x in lines(f)] == ['4 lines · asked 23 Dec HH:MM', '6 days · asked 23 Dec HH:MM']
    f.press('.dw button[data-c="dw"]', 'Escape')
    # on a browser that does not know how it was left the newest is shown alone
    p.evaluate("localStorage.removeItem('aiscrn.drawn')")
    f = again()
    assert told(p, 'show')[-1] == ['Resistance', 'Support', '200-day average', 'trend'] and [k.get_attribute('title') for k in f.locator('.kp [data-c="eye"]').all()] == ['Show', 'Show', 'Hide']
    # another ticker while the chat stands open: the chat stays, its drawings are not of that chart; back, they are there again
    p.evaluate("window.move({ t: 'ABXX', name: 'ABXX' })")
    p.wait_for_timeout(400)
    assert p.asked[-1] == 'AAXX' and f.locator('.me').count() == 3 and told(p, 'show')[-1] == [] and 'ABXX' in f.inner_text('.cxr')
    p.evaluate("window.move({ t: 'AAXX', name: 'AAXX' })")
    assert told(p, 'show')[-1] == ['Resistance', 'Support', '200-day average', 'trend']
    # the chat closed, and opened again over another ticker: that one's own, which has none
    p.evaluate("window.move({ t: 'ABXX', name: 'ABXX' }); window.times = 2; window.move({})")
    f.wait_for_selector('.hello')
    assert p.asked[-1] == 'ABXX' and f.locator('.me').count() == 0 and 'Ask about ABXX' in f.inner_text('.hello') and bar(f) == []
    # nothing was asked over it: the greeting gives way to the last chat of the next ticker that has one
    p.evaluate("window.move({ t: 'AAXX', name: 'AAXX' })")
    f.wait_for_selector('.lc')
    # a new chat by the plus alone: it stays, and the drawings go with the old one
    f.click('.lc [data-a="new"]')
    f.wait_for_selector('.hello')
    p.wait_for_timeout(400)
    assert f.locator('.me').count() == 0 and told(p, 'show')[-1] == [] and bar(f) == []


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


def test_a_question_goes_with_the_number_of_each_answer_and_what_it_gave_and_the_other_reading_is_a_press_away(chat):
    """EXEC UD1163: the model says which answer above a question goes on from; where it read it the other way, a link beside "Understood as" puts it right."""
    p, f = chat
    ask(f, 'tandai hari turun')
    p.more = {'above': 1, 'other': {'t': 'Only the new one', 'id': 'Hanya yang baru', 'en': 'Only the new one'}}
    ask(f, 'tandai hanya hari turun yang ramai')
    first = SENT[-1]['turns'][0]
    assert (first['n'], first['told']) == (1, '6 periods, from the top: #6 2026-12-18, #5 2026-12-09, #4 2026-11-30, #3 2026-11-21, #2 2026-11-12, #1 2026-11-03')
    assert 'above' not in first and '%' not in first['told']
    link = f.locator('.an .un .ow:visible')
    assert link.count() == 1 and link.inner_text() == 'Only the new one'
    look = 'e => (s => [s.color, s.fontSize, s.cursor])(getComputedStyle(e))'
    assert link.evaluate(look)[2] == 'pointer'
    p.more = {'above': 0, 'way': 'one', 'other': {'t': 'Add the ones above', 'id': 'Gabungkan dengan syarat di atas', 'en': 'Add the ones above'}}
    n = f.locator('.an .by').count()
    link.click()
    f.wait_for_function('n => document.querySelectorAll(".an .by").length > n && !document.querySelector(".an .wt")', arg=n)
    sent = SENT[-1]
    assert (sent['q'], [t['n'] for t in sent['turns']], sent['turns'][1]['above']) == ('Hanya yang baru', [1, 2], 1)
    # of the newest answer alone: an older one has answers after it that went on from it
    assert [x.inner_text() for x in f.locator('.an .un .ow:visible').all()] == ['Add the ones above']


def test_why_of_a_numbered_day_is_of_that_day(chat):
    """"Kenapa yang nomor 1 itu naik?" under marked days (EXEC UD1163): the day that number stands for, drawn on its candle, whatever the chart shows or how large the move was."""
    p, f = chat
    ask(f, 'tandai hari turun')
    p.more = {'seek': {'big': 4, 'any': 1, 'from': '2026-11-03', 'to': '2026-11-03'}, 'above': 1}
    ask(f, 'hari besar nomor 1 itu kenapa')
    assert '#1 2026-11-03' in SENT[-1]['turns'][0]['told']
    f.wait_for_function('() => document.querySelectorAll(".an p")[document.querySelectorAll(".an p").length - 1].innerText.startsWith("AAXX turun")')
    assert re.match(r'AAXX turun [\d,]+% pada 3 Nov\. Candle sebelumnya terlalu sedikit', f.locator('.an p').last.inner_text())      # the chart of this test begins in the same month
    p.more = {'seek': {'big': 4, 'any': 1, 'from': '2026-12-18', 'to': '2026-12-18'}, 'above': 1}
    ask(f, 'hari besar nomor 6 itu kenapa')
    f.wait_for_selector('.an tr[data-k="b1"]')
    assert re.match(r'AAXX turun [\d,]+% pada 18 Des, [\d,]+ kali hari biasa', f.locator('.an p').last.inner_text())
    assert f.locator('.an').last.locator('.own tbody tr').count() == 1 and told(p, 'show')[-1] == ['b1']


def test_days_picked_that_hold_none_say_so_and_nothing_is_waited_for(chat):
    p, f = chat
    p.evaluate("window.move({ days: { from: '2026-11-04', to: '2026-11-06' } })")
    ask(f, 'tandai hari turun')
    assert f.locator('.an p').last.inner_text() == 'AAXX tidak pernah mengalaminya di chart ini, 4 Nov sampai 6 Nov.'
    assert f.locator('.an .wt').count() == 0 and f.locator('.an .own').count() == 0 and told(p, 'show')[-1:] in ([], [[]])


def test_the_times_like_the_days_picked_are_drawn_told_and_looked_at_one_by_one(chat):
    p, f = chat
    p.evaluate("window.move({ days: { from: '2026-12-01', to: '2026-12-10' } })")
    assert 'Cari kondisi serupa seperti ini' in f.inner_text('.sg')
    ask(f, 'cari kondisi serupa seperti ini')
    assert SENT[-1]['on']['shown'] == [{'id': 'I13', 'params': {'length': 14}}, {'id': 'I68', 'params': {}}]      # the indicators seen on the chart, and no others
    assert p.evaluate("window.told.filter(x => x[0] === 'alike')[0]") == ['alike', {'from': '2026-12-01', 'to': '2026-12-10'}, 5, None]
    assert f.locator('.an p').last.inner_text().startswith('2 periode AAXX serupa dengan 1 – 10 Des. Lima hari sesudahnya harganya naik di 1 dari 2')
    assert told(p, 'show')[-1] == ['p1', 'p2'] and p.evaluate("window.told.at(-1)")[:2] == ['light', 'p1']          # the closest one stands out by itself
    assert f.locator('.why2 th').last.inner_text() == '1' and 'SMA 50 (hidden), Chart Patterns (no figure to compare)' in f.inner_text('.an .dt0')
    n = len(SENT)
    ask(f, 'broker yang paling banyak beli di periode2 itu?')                                     # the periods of that answer go along, and not the days picked alone (ERRORS M1978)
    assert len(SENT) == n + 1 and SENT[-1]['on']['spans'] == [['2026-11-02', '2026-11-11'], ['2026-10-26', SENT[-1]['on']['spans'][1][1]]] and SENT[-1]['on']['from'] == '2026-12-01'
    f.click('tr[data-k="p2"]')
    assert f.locator('.why2 th').last.inner_text() == '2' and f.locator('.why2 td').last.inner_text().startswith('36') and ['light', 'p2', True] in p.evaluate('window.told') and p.evaluate("window.told.at(-1)[1]") == 'p2'
    f.press('tr[data-k="p1"]', 'Enter')
    assert f.locator('.why2 th').last.inner_text() == '1'
    f.click('.kp [data-c="keep"]')
    assert told(p, 'keep')[-1] == ['p1', 'p2'] and told(p, 'show')[-1] == []
    # none is like it: nothing to draw, and what comes after them is not offered
    p.evaluate("window.like = { ...window.like, near: [], next: { from: '2026-11-02', to: '2026-11-11', chg: 1, later: 2, figs: [{ v: '54', w: 1 }], at: 'RSI 14', went: true } }")
    ask(f, 'cari kondisi serupa')
    assert 'tetapi RSI 14 naik, bukan turun' in f.locator('.an p').last.inner_text() and f.locator('.an').last.locator('.kp').count() == 0 and f.inner_text('.sg').split('\n') == ['Saham apa yang sekarang seperti ini?']


def test_the_stocks_that_look_so_now_are_a_list_of_the_chart(chat):
    p, f = chat
    ask(f, 'saham apa yang sekarang seperti ini?')
    assert f.locator('.sk tbody tr').first.locator('td').all_inner_texts()[1:] == ['1 – 10 Dec', '33↘'] and f.locator('.sk tr.ref b').inner_text() == 'AAXX' and f.locator('.sk tr[data-t]').count() == 6
    assert f.locator('.un .uc').all_inner_texts() == ['RSI 14', 'Value a day Rp 5B or more'] and 'has no number of it: Chart Patterns' in f.inner_text('.an .dt0') and f.locator('.rt').count() == 0
    f.click('.own .al')
    n = f.locator('.sk tr[data-t]').count()
    assert n > 6
    t = f.locator('.sk tr[data-t]').nth(2).get_attribute('data-t')
    f.locator('.sk tr[data-t]').nth(2).click()
    assert told(p, 'open') == [t]


def test_days_picked_that_an_answer_leaves_out_are_said(chat):
    _, f = chat
    ask(f, 'support unused')
    assert f.inner_text('.un0') == 'The days picked on the chart, 1 – 10 Dec, are no part of this answer.'


def test_another_stock_is_never_drawn_on_this_chart(chat):
    p, f = chat
    ask(f, 'support ABXX')
    assert told(p, 'show')[-1:] in ([], [[]]) and f.inner_text('.who').split()[1:] == ['ABXX', '1D'] and 'chart: AAXX' in f.inner_text('.cxr')
    ask(f, 'dan broker')                                                                          # a question without a name goes on with it
    assert asked_over() == {'t': 'ABXX', 'tf': 'daily'}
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
    assert asked_over() == {'t': 'AAXX', 'tf': 'daily'}


def test_a_question_under_way_is_stopped(chat):
    _, f = chat
    f.fill('.cp textarea', 'lama sekali')
    f.press('.cp textarea', 'Enter')
    f.click('.cp .stop')
    assert 'Stopped.' in f.inner_text('.no0') and f.locator('.cp .stop').count() == 0
    ask(f, 'support')
    # gone back or on from an answer, the history is told of it: it may hold that question all the same (ERRORS M2012)
    f.locator('.an [data-ra="fork"]').last.click()
    f.locator('.brd').wait_for()
    assert CUTS[-1][1:] == ('branch', {'of': 'support', 'later': [], 'lost': ['lama sekali']})


def late(p, body):
    """the answer of a question that waits ("lama ...") comes now"""
    for _ in range(50):
        if p.slow:
            return p.slow.pop().fulfill(json=body)
        p.wait_for_timeout(20)
    raise AssertionError('no question waits')


def test_ask_again_asks_again_after_a_failure_and_after_stop(chat):
    """The button of the page carried the chat's own attribute, and the chat took the press for one of its own (ERRORS M1754)."""
    p, f = chat
    f.fill('.cp textarea', 'gagal dulu')
    f.press('.cp textarea', 'Enter')
    f.wait_for_selector('.no0 button')
    p.fail, n = False, len(SENT)
    f.click('.no0 button')
    f.wait_for_selector('.an .by')
    assert len(SENT) == n + 1 and SENT[-1]['q'] == 'gagal dulu' and not p.errors


def test_a_reading_that_the_chart_no_longer_gives_ends_and_begins_again_when_it_does(chat):
    """The timeframe was changed while the answer was on its way: "Reading the chart..." stayed for good, the buttons twice; back on 1D it said "Coba di 1D" for ever (ERRORS M1754)."""
    p, f = chat
    f.fill('.cp textarea', 'lama tandai')
    f.press('.cp textarea', 'Enter')
    f.wait_for_selector('.cp .stop')
    p.evaluate("window.move({ tf: '1h', tfName: '1H' })")
    late(p, {**DAYS, 'ask': {**ASK, 'conds': [{**ASK['conds'][0], 'id': 'c1', 'st': 'negative'}]}, 'read': {**READ, 'conds': [{**READ['conds'][0], 'st': {'s': 'negative', 'l': {'mid': 0}}}]}})
    f.wait_for_function("() => /Coba di 1D/.test(document.querySelector('.an p')?.innerText ?? '')")
    f.wait_for_timeout(300)
    assert f.locator('.an .wt').count() == 0 and f.locator('.an .kp').count() <= 1
    p.evaluate("window.move({ tf: 'daily', tfName: '1D' })")
    f.wait_for_function("() => /sejak Okt/.test(document.querySelector('.an p')?.innerText ?? '') && !/Coba di 1D/.test(document.querySelector('.an p').innerText)")


def test_what_does_not_load_is_not_called_a_wrong_timeframe_and_can_be_tried_again(chat):
    p, f = chat
    p.evaluate("() => { const h = window.edgeChatHost; window.was = h.data; h.data = async () => { throw new Error('gone') } }")
    ask(f, 'uji turun')
    assert 'gagal dimuat' in f.locator('.an p').last.inner_text() and '1D' not in f.locator('.an p').last.inner_text()
    p.evaluate('() => { window.edgeChatHost.data = window.was }')
    f.click('.an [data-c="retry"]')
    f.wait_for_function("() => !/gagal dimuat/.test(document.querySelector('.an p').innerText) && !document.querySelector('.an .wt')")
    p.errors.clear()


def test_marked_days_opened_again_stand_in_one_table(chat):
    """A chart and a table of the last 21 days stood under those of the whole chart (ERRORS M1754)."""
    p, f = chat
    ask(f, 'tandai hari turun')
    f.evaluate("""() => { const own = document.querySelector('.an .own'); own.insertAdjacentHTML('beforebegin', '<div class="kx">chart</div>'); own.insertAdjacentHTML('afterend', '<div class="rt"><table><tbody><tr><td>21 days</td></tr></tbody></table></div>') }""")
    p.evaluate("window.move({ tf: '4h', tfName: '4H' })")
    f.wait_for_timeout(100)
    assert f.locator('.an table').count() == 1 and f.locator('.an .kx').count() == 0


def test_an_answer_stands_whole_while_the_file_that_draws_its_card_is_on_its_way(chat):
    """The first answer read on a chart stood without its sentence, the name of the model on top, until the file of the calculator had come (ERRORS M1829)."""
    p, f = chat
    held = []
    p.route('**/measure-*.js', lambda r: held.append(r))
    p.reload()
    f = p.wait_for_selector('#f').content_frame()
    f.wait_for_selector('body[data-ready]')
    f.wait_for_selector('.hello')
    on_coin(p)
    ask(f, 'level')
    before, order = f.locator('.an').last.inner_text(), "() => [...document.querySelectorAll('.an')].at(-1).querySelectorAll('p').length + ' ' + [...document.querySelectorAll('.an')].at(-1).lastElementChild.className"
    assert held and before.startswith('Di candle 1 jam') and f.evaluate(order) == '1 by'
    for r in held:
        serve(r)
    f.wait_for_function('() => window.aiMeasure || document.querySelectorAll("script[src*=measure-]").length')
    f.wait_for_timeout(300)
    assert f.locator('.an').last.inner_text() == before and f.evaluate(order) == '1 by'


def test_an_answer_of_the_chart_that_was_left_does_not_take_the_field(chat):
    """What was typed for BBCA went to INDY, whose answer arrived meanwhile (UD1057, ERRORS M1754)."""
    p, f = chat
    f.fill('.cp textarea', 'lama tandai')
    f.press('.cp textarea', 'Enter')
    f.wait_for_selector('.cp .stop')
    p.evaluate("window.move({ t: 'ABXX', name: 'ABXX' })")
    f.fill('.cp textarea', 'support di mana')
    late(p, DAYS)
    f.wait_for_selector('.an .by')
    assert f.locator('.cxr .far').count() == 0 and f.inner_text('.cxr b') == 'ABXX'
    f.press('.cp textarea', 'Enter')
    f.wait_for_function('() => document.querySelectorAll(".an .by").length > 1')
    assert asked_over()['t'] == 'ABXX'


def test_why_over_the_days_picked_tells_those_days(chat):
    """"Kenapa turun di sini?" over some days was answered with the newest one (ERRORS M1752)."""
    p, f = chat
    p.evaluate("window.move({ days: { from: '2026-11-20', to: '2026-12-10' } })")
    f.fill('.cp textarea', 'lama kenapa turun')
    f.press('.cp textarea', 'Enter')
    f.wait_for_selector('.cp .stop')
    late(p, {**past('hari besar'), 'seek': {'big': 4, 'any': 1}})
    f.wait_for_function('() => document.querySelectorAll(".an .by").length > 0 && !document.querySelector(".an .wt")')
    assert re.match(r'AAXX (naik|turun) [\d,]+% pada 20 Nov – 10 Des\. ', f.locator('.an p').last.inner_text())


LOOK = """() => { const sizes = new Set(), cut = []; for (const e of document.querySelectorAll('body *')) { const t = [...e.childNodes].some(n => n.nodeType === 3 && n.data.trim()), r = e.getBoundingClientRect(); if (!t || !r.width || getComputedStyle(e).visibility === 'hidden') continue;
  sizes.add(parseFloat(getComputedStyle(e).fontSize)); if (e.closest('.own,.cxr,.kp,.cp-b,.sg') && (r.right > innerWidth - 13 || e.scrollWidth > e.clientWidth + 1 && getComputedStyle(e).display !== 'inline')) cut.push(e.outerHTML.slice(0, 120)) }
  return { sizes: [...sizes].sort((a, b) => a - b), cut, over: document.documentElement.scrollWidth - innerWidth, thread: document.querySelector('.ai-t').scrollWidth - document.querySelector('.ai-t').clientWidth } }"""


@pytest.mark.parametrize('width', [260, 279, 315, 360, 520])
def test_the_panel_has_few_sizes_of_letters_and_nothing_is_cut(chat, width):
    p, f = chat
    p.evaluate("w => { document.getElementById('f').style.width = w + 'px' }", width)
    for q in ('support dan trennya', 'broker', 'tandai hari turun', 'cari kondisi serupa', 'saham apa yang sekarang seperti ini?', 'support ABXX'):
        ask(f, q)
    x = f.evaluate(LOOK)
    assert not x['cut'] and x['over'] <= 0 and x['thread'] <= 0, x
    # the Terminal's own four, and those of the dots (their number, a stock's two letters)
    assert set(x['sizes']) <= {7, 8.5, 10.5, 11, 11.5, 12}, x['sizes']


def test_the_big_days_a_trail_and_a_test_are_worked_out_on_the_chart_and_drawn_there(chat):
    p, f = chat
    ask(f, 'mana hari besar?')
    f.wait_for_selector('.an .own tr[data-k="b1"]')
    # the price falls by a tenth of its climb every ninth day: four of them among the days the chart shows
    assert re.sub(r'\s+', ' ', f.inner_text('.an:not(.hello) p')).startswith('4 hari besar AAXX sejak Nov: geraknya 4 kali hari biasa atau lebih. Terbesar 21 Nov, turun 7,4%.')
    assert f.locator('.an .un .uc').all_inner_texts() == ['4× a usual day or more'] and f.locator('.an .own th').all_inner_texts() == ['Day', 'Move', 'Vs usual']
    assert p.evaluate("window.told.filter(x => x[0] === 'show').at(-1)") == ['show', ['b1', 'b2', 'b3', 'b4']]
    f.click('.an .own tr[data-k="b2"]')
    assert f.locator('.an tr.lk-on').get_attribute('data-k') == 'b2' and ['light', 'b2', True] in p.evaluate('window.told')
    f.click('.an [data-c="keep"]')
    assert p.evaluate("window.told.filter(x => x[0] === 'keep').at(-1)") == ['keep', ['b1', 'b2', 'b3', 'b4']]
    # a test: over all the chart has, each first day bought at the next open
    ask(f, 'uji 5 hari kemudian')
    f.wait_for_selector('.an .own tr[data-k="c1"]')
    last = f.locator('.an').last
    assert 'itu terjadi 6 kali di AAXX' in last.locator('p').first.inner_text() and last.locator('.mb').count() == 1 and last.locator('.own th').all_inner_texts() == ['Signal', 'Bought', 'Sold', 'Result']
    assert p.evaluate("window.told.filter(x => x[0] === 'show').at(-1)")[1] == ['c1', 'c2', 'c3', 'c4', 'c5', 'c6'] and f.locator('.sg button').first.inner_text() == 'Kalau 3 kali hari biasa?'
    # no broker data on this chart: said, and nothing drawn
    ask(f, 'jejak AZ')
    f.wait_for_function("document.querySelectorAll('.an').length > 2 && !document.querySelector('.an .wt')")
    assert 'Belum ada data broker' in f.locator('.an').last.inner_text() and f.locator('.an').last.locator('[data-c="keep"]').count() == 0
    # another stock's stands under its own name, with what opens it, and is worked out once it is there
    ask(f, 'hari besar @ABXX')
    last = f.locator('.an').last
    assert last.locator('.who').inner_text().split()[:2] == ['AB', 'ABXX'] and 'ABXX' in last.locator('p').first.inner_text() and last.locator('.own').count() == 0
    last.locator('[data-c="open"]').click()
    p.evaluate("window.move({ t: 'ABXX', name: 'ABXX' })")
    last.locator('.own tr[data-k="b1"]').wait_for(timeout=4000)
    assert p.evaluate("window.told.filter(x => x[0] === 'show').at(-1)")[1] == ['b1', 'b2', 'b3', 'b4']


def test_the_tables_of_the_past_fit_the_narrowest_panel(chat):
    p, f = chat
    p.evaluate("""() => { const n = 60, N = 2 * n; window.rows = { n: N, N: n, has: Array(n).fill(1), bf: Array(N).fill(1), sf: Array(N).fill(1), t: Array.from({ length: N }, (_, k) => k >> 1), b: Array.from({ length: N }, (_, k) => k % 2), inv: Array(N).fill(1), brd: Array(N).fill(0), brokers: ['AZ', 'BK'],
        bv: Array.from({ length: N }, (_, k) => k % 2 ? 1e8 : k < 60 ? 9e9 : 1e8), sv: Array.from({ length: N }, (_, k) => k % 2 ? 2e8 : k < 60 ? 1e8 : 7e9), bl: Array(N).fill(5e4), sl: Array(N).fill(5e4) } }""")
    for q in ('jejak AZ', 'mana hari besar?', 'uji 5 hari kemudian'):
        ask(f, q)
        f.wait_for_function("!document.querySelector('.an .wt')")
    for w in (279, 300, 315, 420):
        p.evaluate(f"document.getElementById('f').style.width = '{w}px'")
        assert f.evaluate("[...document.querySelectorAll('.own')].map(o => o.scrollWidth - o.clientWidth)") == [0, 0, 0], w
    assert f.locator('.an .own').first.locator('tr.lk-on').count() == 1 and 'rata-rata jual 1.400' in f.locator('.an:not(.hello) p').first.inner_text()


def on_coin(p, **more):
    p.evaluate(HOURS)
    p.evaluate('x => window.move(x)', {'t': 'CRYPTO:BTC', 'name': 'BTCUSDT', 'tf': '1h', 'tfName': '1H', 'idx': False, 'coin': COIN, 'stamp': 'a', **more})


def test_a_coin_has_the_chat_of_its_own(chat):
    """EXEC UD1045: the field, the first words and the suggestions are the coin's; the question goes with what there is of it."""
    p, f = chat
    on_coin(p)
    assert f.inner_text('.cxr').split() == ['BT', 'BTC', '1h', 'Select', 'candles'] and f.get_attribute('.cxr img', 'src') == '/api/terminal/v1/logo/CRYPTO%3ABTC?v=v1' and f.get_attribute('.cp textarea', 'placeholder') == 'Ask about BTC'
    assert 'Ask about BTC. Prices are live.' in f.inner_text('.hello') and f.locator('.sg button').count() == 4 and not re.search('broker|asing|IDX', f.inner_text('.hello') + f.inner_text('.sg'), re.I)
    ask(f, 'level')
    assert asked_over() == {'t': 'CRYPTO:BTC', 'tf': '1h', 'name': 'BTC', 'pair': 'BTCUSDT', 'contract': True, 'spot': True}
    p.evaluate("window.move({ days: { from: '2026-12-28T22:00', to: '2026-12-29T03:00' } })")
    assert '28 Dec 22:00 – 29 Dec 03:00' in f.inner_text('.cxr') and f.get_attribute('.cp textarea', 'placeholder') == 'Ask about these candles'
    assert f.evaluate('() => { const r = document.querySelector(".cxr").getBoundingClientRect(), x = document.querySelector(".cxr .xb").getBoundingClientRect(); return x.right <= r.right }')
    ask(f, 'tandai')
    assert asked_over()['from'] == '2026-12-28T22:00' and f.locator('.me small').last.inner_text() == 'B 28 Dec 22:00 – 29 Dec 03:00'
    ask(f, 'siapa brokernya')
    assert f.locator('.an .no0').last.inner_text().split('\n\n') == ['EDGE tidak dapat menjawab pertanyaan ini.', 'BTC diperdagangkan di bursa kripto.'], 'the one sentence of every page, and what the program knows of it (EXEC UD1060)'


def test_an_answer_of_a_coin_stands_until_it_is_updated(chat):
    """The user 2026-12-30: "A dgn tombol updaye". And ERRORS M1711: the candles were kept until the day changed; every reading takes the chart as it stands."""
    p, f = chat
    on_coin(p)
    ask(f, 'level')
    first = f.locator('.an').last.inner_text()
    assert 'As of 30 Dec 01:08 UTC' in first and re.search(r'Line, 1h\s+Price\s+From then', first)
    # a new price comes: the answer stands; pressed, it is worked out from the candles there are now, without another question
    p.evaluate("() => { window.make(401, 48777.25); window.clock = '2026-12-30T02:15'; window.move({ stamp: 'b' }) }")
    assert f.locator('.an').last.inner_text() == first
    asked = len(SENT)
    f.click('[data-c="again"]')
    f.wait_for_selector('text=As of 30 Dec 02:15 UTC')
    now = f.locator('.an').last.inner_text()
    assert '48,777.25' in now and '48,777.25' not in first and len(SENT) == asked and f.locator('.an').last.locator('.st, .bt.p').count() == 1
    # and so does the next question: three readings of the chart, one for each, also where no price came between them
    ask(f, 'yang mana sekarang')
    assert told(p, 'data').count(None) == 3 and 'As of 30 Dec 02:15 UTC' in f.locator('.an').last.inner_text()
    # longer candles come from the chart; shorter ones are said not to be there; a chart of other candles than the answer's cannot update it
    ask(f, 'level di 4 jam')
    assert told(p, 'data')[-1] == '4h'
    ask(f, 'level di 15 menit')
    assert 'Candle 15 menit tidak bisa dibaca dari chart ini' in f.locator('.an').last.inner_text()
    p.evaluate("window.move({ tf: '4h', tfName: '4H', stamp: 'c' })")
    assert 'As of' in f.locator('.an').last.inner_text() and f.locator('.an').last.locator('[data-c="again"]').count() == 0


@pytest.mark.parametrize('width', [287, 315, 420])
def test_a_coins_tables_fit_the_panel(chat, width):
    p, f = chat
    on_coin(p)
    p.evaluate('w => { document.getElementById("f").style.width = w + "px" }', width)
    for q in ('level', 'kenapa naik turun tajam', 'tandai', 'target 3 stop 2', 'berapa sekarang'):
        ask(f, q)
        cut = f.evaluate('() => [...document.querySelectorAll(".an")].at(-1).querySelectorAll(".own").length ? [...document.querySelectorAll(".own")].at(-1).scrollWidth - [...document.querySelectorAll(".own")].at(-1).clientWidth : -1')
        assert cut <= 0, (q, cut)
        assert 'As of 30 Dec' in f.locator('.an').last.inner_text(), q
    assert re.search(r'Win rate\s+\d+%\s+Avg win\s+\S+\s+Avg loss\s+\S+\s+Profit factor', f.inner_text('.ai-t'))
    assert set(f.evaluate('() => [...document.querySelectorAll(".an *, .me")].filter(e => [...e.childNodes].some(n => n.nodeType === 3 && n.data.trim())).map(e => getComputedStyle(e).fontSize)')) <= {'12px', '11.5px', '11px', '10.5px', '8.5px'}


def test_a_long_list_of_drawings_shows_whole_lines(chat):
    p, f = chat
    p.evaluate("window.mine = Array.from({ length: 14 }, (_, k) => ({ g: 'g' + k, name: k % 3 ? 'Support and resistance' : 'Institutional vs Retail Net 20D, extreme and Price change below 0', much: '3 lines', day: '2026-12-23', hidden: k > 2 })); window.move({})")
    f.click('.dw button[data-c="dw"]')
    cut = "(() => { const b = document.querySelector('.dw-b').getBoundingClientRect(), l = document.querySelector('.dw-l').getBoundingClientRect(); return [l.bottom <= innerHeight && l.right <= innerWidth, Math.min(...[...document.querySelectorAll('.dw-r')].map(r => r.getBoundingClientRect()).filter(r => r.top < b.bottom - 1).map(r => b.bottom - r.bottom))] })()"
    fits, short = f.evaluate(cut)
    assert fits and short >= -.5 and bar(f)[1] == '3 of 14 shown'


def test_a_row_opens_in_the_panel_and_what_is_gone_back_from_leaves_the_chart(chat):
    """EXEC UD1159, UD1150, in the panel beside a chart: a row opened stands open when its period is lit on the chart; Rewind takes the drawings of the later answers off the chart, Undo puts them back, and a branch goes on in a conversation of its own."""
    p, f = chat
    f.wait_for_function('window.aiTalk')
    ask(f, 'volume per minggu')
    # a long part of the question takes two lines in its box, its words never stand over the border (ERRORS M2011)
    part = f.evaluate("""() => [...document.querySelectorAll('.an .prt')].slice(0, 2).map(e => { const t = [...e.childNodes].find(n => n.nodeType === 3 && n.data.trim()) ?? e.firstChild; t.textContent = 'Net buying, % of value (broker ZP, Foreign clients, 23 Sep to 23 Dec 2026, 66 trading days)'; const r = document.createRange(), b = e.getBoundingClientRect(); r.selectNodeContents(e); const w = r.getBoundingClientRect(); return { lines: b.height > 30, in: w.right <= b.right && w.bottom <= b.bottom && w.top >= b.top, page: document.documentElement.scrollWidth <= innerWidth } })""")
    assert part and all(x == {'lines': True, 'in': True, 'page': True} for x in part), part
    row = f.locator('.own tr[data-ms="open"]').nth(1)
    row.click()
    f.locator('.own tr.su').nth(5).wait_for()
    f.wait_for_timeout(120)                                # its period is lit after the press, which writes the table again
    look = f.evaluate("""() => { const b = e => e.getBoundingClientRect(), su = [...document.querySelectorAll('.own tr.su')], up = su[0].previousElementSibling, t = su[0].closest('table'); return { n: su.length, open: up.ariaExpanded, small: b(su[0]).height < b(up).height, out: t.scrollWidth - t.parentElement.clientWidth, page: document.documentElement.scrollWidth - innerWidth } }""")
    assert look == {'n': 6, 'open': 'true', 'small': True, 'out': look['out'], 'page': 0} and look['out'] <= 0, look
    ask(f, 'support AAXX')
    lines = told(p, 'show')[-1]
    ask(f, 'tandai hari turun')
    f.wait_for_function('document.querySelectorAll(".an .by .ra").length === 3')
    both = told(p, 'show')[-1]
    assert len(both) > len(lines)
    f.locator('.an').nth(1).locator('[data-ra="back"]').click()
    f.locator('.rn').wait_for()
    f.wait_for_timeout(60)
    assert told(p, 'show')[-1] == lines and f.locator('.an').count() == 2
    f.click('.rn button')
    f.wait_for_function('document.querySelectorAll(".an").length === 3')
    f.wait_for_timeout(60)
    assert sorted(told(p, 'show')[-1]) == sorted(both)
    left = lambda: dict(f.evaluate("JSON.parse(localStorage.getItem('aiscrn.drawn') ?? '[]')"))           # noqa: E731
    chat0, was = SENT[-1]['chat'], left()
    assert was[chat0] == {'tandai hari turun#0': 'o'}, was
    f.locator('.an').nth(1).locator('[data-ra="fork"]').click()
    f.locator('.brd').wait_for()
    f.wait_for_timeout(60)
    assert told(p, 'show')[-1] == lines and CUTS[-1][1:] == ('branch', {'of': 'support AAXX', 'later': ['tandai hari turun'], 'lost': []})
    assert left()[chat0] == was[chat0] and left()[BRANCH] == {'support AAXX#0': 'o'}, 'how the drawings of the conversation it is from were left stays as it was (ERRORS M2012)'
    ask(f, 'support ABXX')
    assert SENT[-1]['chat'] == BRANCH and len(SENT[-1]['turns']) == 2


@pytest.mark.parametrize('width', [260, 315, 520])
def test_the_plus_and_its_window_keep_to_the_panel(chat, width):
    """EXEC UD1175 A in the chat beside a chart: the "+" stands in the row of the chips at their height, its window and the menu of what is added keep to the panel at every width it has, and no model is asked."""
    p, f = chat
    p.evaluate("w => { document.querySelector('#f').style.width = w + 'px' }", width)
    ask(f, 'RSI di bawah 40')
    asked = len(SENT)
    plus = f.locator('.an .un .ed-a').last
    size = plus.evaluate("e => [e.getBoundingClientRect().height, [...document.querySelectorAll('.an .uc.ed')].at(-1).getBoundingClientRect().height]")
    assert abs(size[0] - size[1]) <= 1 or size[1] > 30, size
    inside = "e => { const r = e.getBoundingClientRect(); return r.left >= 0 && r.right <= innerWidth && r.top >= 0 && r.bottom <= innerHeight && e.scrollWidth <= e.clientWidth }"
    plus.click()
    f.locator('.ed-m .ed-l button').first.wait_for()
    assert f.locator('.ed-m').evaluate(inside)
    f.locator('.ed-l button', has_text='Gap to loaders line').click() if f.locator('.ed-l button', has_text='Gap to loaders line').count() else (f.locator('.ed-s').fill('loaders'), f.locator('.ed-l button', has_text='Gap to loaders line').click())
    f.locator('.ed-m h4').wait_for()
    assert f.locator('.ed-m').evaluate(inside) and f.locator('.ed-r').count() == 4 and len(SENT) == asked
    assert f.evaluate('() => document.documentElement.scrollWidth <= innerWidth')
    if os.environ.get('EDGE_PICTURES'):
        p.screenshot(path=f"{os.environ['EDGE_PICTURES']}/panel{width}.png")
