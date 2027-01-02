"""EXEC-VISITOR-LIVE (the user 2027-01-02): what a visitor and the Free plan are sent of a page whose names stand closed (app/visitor.py, visitor_views.py, closed.py). On made-up publications of each such page: no stock, company or broker the page closes is
in any answer, in keys or values, alone or among other words; the order of a list tells no name; the figures are all there; and the rights, the switch and the closed broker data of the Terminal hold."""
import dataclasses
import json
import re

import pytest

from app import principal, releases, terminal_access, visitor, visitor_views
from app.closed import Closed, told
from app import main
from conftest import FakeOrc
from fastapi.testclient import TestClient
from test_guest import VISITOR, guests  # noqa: F401
from test_principal import on, workers  # noqa: F401
from test_terminal_access import api  # noqa: F401

STOCKS = {'BBCA': 'Bank Central Asia Tbk.', 'TLKM': 'Telkom Indonesia Tbk.', 'ADRO': 'Alamtri Resources Tbk.', 'GOTO': 'GoTo Gojek Tokopedia Tbk.', 'ZYRX': 'Zyrexindo Mandiri Buana Tbk.'}
BROKERS = {'YP': 'Mirae Asset Sekuritas', 'AK': 'UBS Sekuritas', 'ZP': 'Maybank Sekuritas'}
T, N = list(STOCKS), list(STOCKS.values())
SEED = b'a seed of this test'


def publications():
    """{tab: its documents}, each of the shape its publisher writes, small."""
    price = {t: 1000.0 + 37 * i for i, t in enumerate(T)}
    stocks = {'ticker': T, 'name': N, 'close': list(price.values())}
    return {
        'radar': {'radar-meta': {'names': STOCKS, 'lists': [{'key': 'INDEX:LQ45', 'name': 'LQ45', 'members': ['TLKM', 'BBCA']}], 'notes': ['BBCA and TLKM are in the list']}, 'radar-days': {'dates': ['2026-12-22', '2026-12-23']},
                  'radar-board-2026-12-23': {'stocks': stocks, 'rows': {'stock': [4, 0, 2], 'rank': [1, 2, 3]}, 'measures': {'keys': ['z'], 'values': [[i] for i in range(5)]}},
                  'radar-f-s1': {'stocks': stocks, 'hits': {'stock': [1, 3], 'z': [2.5, 2.1]}, 'left': {'stock': [0], 'why': ['GOTO left first']}}},
        'corp_actions': {'corp_actions-recent': {'t': ['BBCA', 'ZYRX'], 'ins': [None, 'ZYRX-W2'], 'venue': ['Menara BCA', None], 'left_out': ['GOTO'], 'kind': ['DIVIDEND', 'RUPS'], 'stocks': {t: [STOCKS[t], 'Financials'] for t in T},
                                                 'outside': ['TLKM', 'ADRO'], 'closes': price, 'notes': ['Alamtri Resources Tbk.']}},
        'broker_pnl': {'broker_pnl-meta': {'stocks': [{'t': t, 'name': STOCKS[t], 'close': price[t]} for t in T], 'brokers': list(BROKERS), 'broker_profile': {'name': list(BROKERS.values()), 'type': ['Foreign', 'Foreign', 'Domestic']},
                                           'period_sides': {'3M': ['YP-D', 'AK-F']}, 'basis': {'columns': ['t', 'f'], 'rows': [['GOTO', 2.0], ['ADRO', 1.5]]}},
                       'broker_pnl-returns': {'rows': [[t, price[t]] for t in T]}, 'broker_pnl-stocks-3m': {'columns': ['ticker', 'pnl'], 'rows': [[t, i] for i, t in enumerate(T)]},
                       'broker_pnl-sides-3m': {'columns': ['ticker', 'broker', 'side', 'pnl'], 'rows': [[t, b, 'D', i * 10 + j] for i, t in enumerate(T) for j, b in enumerate(BROKERS)]}, 'criteria': {'min': 1}},
        'pattern_scan': {'stored': {'as_of': '2026-12-30', 'result': {'timeframes': {'1D': {'done': 5, 'skipped': ['GOTO']}}, 'patterns': [{'id': f'p{i}', 'tf': '1D', 'ticker': t, 'name': STOCKS[t], 'value20': 1234567890 + i, 'confidence': 70 + i} for i, t in enumerate(T)]}}},
        'screener2': {'catalog': {'indicators': []}, 'meta': {'date': '2026-12-30'}, 'screens': {'0': {'match': 5, 'rows': [{'t': t, 'name': STOCKS[t], 'sector': 'Financials', 'v': [price[t]]} for t in T]}}},
    }


def figures(x):
    """Every number a document holds, sorted (a place in a list, `stock`, is no figure)."""
    out, stack = [], [x]
    while stack:
        v = stack.pop()
        if isinstance(v, dict):
            stack.extend(w for k, w in v.items() if k != 'stock')
        elif isinstance(v, list):
            stack.extend(v)
        elif isinstance(v, (int, float)) and not isinstance(v, bool):
            out.append(v)
    return sorted(out)


@pytest.mark.parametrize('reader', [visitor.GUEST, visitor.FREE])
@pytest.mark.parametrize('tab', sorted(visitor.CLOSED))
def test_no_closed_name_is_in_any_answer(tab, reader):
    docs = publications()[tab]
    made, codes = visitor_views.make(tab, reader, SEED, docs)
    assert made
    for path, doc, _ in made:
        text = json.dumps(doc)
        assert not told(doc, set(T), {n.lower() for n in N}), path
        # read again by the plainest means, so the test does not lean on the code it tests
        assert not [t for t in T if re.search(rf'(?<![A-Z]){t}(?![A-Z])', text)], path
        assert not [n for n in N + (list(BROKERS.values()) if tab == 'broker_pnl' else []) if n in text], path
        if tab == 'broker_pnl':
            assert not [b for b in BROKERS if re.search(rf'"{b}["-]', text)], path
    assert set(codes['real'].values()) == set(T) and not set(codes['real']) & set(T)
    before, after = figures(list(docs.values())), figures([d for _, d, _ in made])
    if tab == 'pattern_scan':                                 # the turnover is cut to its first digit: it would tell the stock
        before, after = [v for v in before if v < 1e6], [v for v in after if v < 1e6]
    assert after == before, 'a figure is gone or new'


def test_the_order_of_a_list_tells_no_name():
    made = {path: doc for path, doc, _ in visitor_views.make('broker_pnl', visitor.FREE, SEED, publications()['broker_pnl'])[0]}
    codes = [s['t'] for s in made['file/broker_pnl-meta']['stocks']]
    assert codes == sorted(codes) and [r[0] for r in made['file/broker_pnl-returns']['rows']] == codes
    brokers = made['file/broker_pnl-meta']['brokers']
    assert brokers == sorted(brokers) and len(made['file/broker_pnl-meta']['broker_profile']['type']) == 3
    board = {path: doc for path, doc, _ in visitor_views.make('radar', visitor.FREE, SEED, publications()['radar'])[0]}['file/radar-board-2026-12-23']
    names = Closed(SEED, set(T), N).stock
    of = {names[t]: i for i, t in enumerate(T)}
    assert board['stocks']['ticker'] == sorted(of) and [of[board['stocks']['ticker'][i]] for i in board['rows']['stock']] == [4, 0, 2], 'a row stays its stock\'s'
    assert [of[board['stocks']['ticker'][i]] for i in range(5)] == [v[0] for v in board['measures']['values']]


def test_the_codes_cannot_be_counted_back_without_the_seed():
    a, b, c = Closed(b'one', T, N, BROKERS), Closed(b'one', T, N, BROKERS), Closed(b'two', T, N, BROKERS)
    assert (a.stock, a.broker) == (b.stock, b.broker) and a.stock != c.stock and a.broker != c.broker
    assert not set(a.broker.values()) & set(BROKERS) and [a.stock[t] for t in sorted(T)] != sorted(a.stock.values())


# ---- who gets what -------------------------------------------------------------------------------------------------------------
def holder(ids, limits=True, **kw):
    grants = {'terminal.view': {'kind': 'flag', 'value': True}, 'terminal.dataset': {'kind': 'items', 'value': ids}, 'terminal.tickers': {'kind': 'list', 'value': ['BBCA']}}
    if limits:
        grants['terminal.history_days'] = {'kind': 'limit', 'value': 730}
    return dataclasses.replace(principal.guest_principal({'plan_key': 'guest', 'grants': grants}, ''), **kw)


def test_the_closed_broker_data_goes_with_its_rights_alone():
    sets = lambda p: terminal_access.capabilities(p)['datasets']
    assert sets(holder({'ids': ['price', 'intraday', 'broker_closed']})) == ['price', 'broker_closed'], 'the daily candles alone'
    assert sets(holder({'ids': ['price', 'broker_closed']}, limits=False)) == ['price'], 'it is a cut: without a window it is not given'
    assert 'broker_closed' not in sets(holder({'all': True})) and 'broker' in sets(holder({'all': True})) and 'intraday' in sets(holder({'all': True})), 'a plan of every data set reads the broker data itself'
    p = holder({'ids': ['price', 'broker_closed']})
    body = lambda d: json.dumps({'ticker': 'BBCA', 'datasets': d}).encode()
    for asked in (['broker'], ['events'], ['price', 'broker', 'events']):
        terminal_access.check(p, 'POST', 'bundle', {}, body(asked))
    terminal_access.check(p, 'GET', 'cut/BBCA/broker', {}, b'')
    for method, path, sent in (('POST', 'files', json.dumps({'ticker': 'BBCA', 'dataset': 'broker', 'years': [2026]}).encode()), ('GET', 'cut/BBCA/trade_flow', b''), ('GET', 'cut/BBRI/broker', b'')):
        with pytest.raises(principal.Refusal):
            terminal_access.check(p, method, path, {}, sent)
    try:
        terminal_access.set_visitor_view(False)
        assert sets(holder({'ids': ['price', 'intraday', 'broker_closed']})) == ['price', 'intraday'], 'switched off, as before'
        with pytest.raises(principal.Refusal):
            terminal_access.check(p, 'GET', 'cut/BBCA/broker', {}, b'')
    finally:
        terminal_access.set_visitor_view(True)


def test_the_switch_gives_back_the_lock_cards():
    try:
        assert not any(principal.beta_only(f'{tab}.example') for tab in principal.VISITOR_PAGES)
        principal.set_visitor_view(False)
        assert all(principal.beta_only(f'{tab}.example') for tab in principal.VISITOR_PAGES) and not principal.beta_only('radar.example')
    finally:
        principal.set_visitor_view(True)
    # the pages that only exist as a visitor's are the ones without an example of their own
    from app.examples import TABS
    assert set(principal.VISITOR_PAGES) == set(visitor.LABELS) - set(TABS)
    assert releases.tab_stage('broker_pnl') != releases.LAB


def test_every_page_has_its_rules_and_its_script():
    for who in (visitor.GUEST, visitor.FREE):
        assert set(visitor.RULES[who]) >= set(visitor.LABELS) | {'terminal'}
    static = visitor.CATALOG.parent / 'static'
    assert (static / 'edge-visitor.js').is_file() and (static / 'edge-visitor-terminal.js').is_file()
    assert {f.stem.removeprefix('edge-visitor-').replace('-', '_') for f in static.glob('edge-visitor-*.js')} <= set(visitor.LABELS) | {'terminal'}


PAGE = '<!doctype html><html><head><meta charset="utf-8"><script type="module" src="/radar-app/assets/index-abc.js"></script></head><body></body></html>'


def test_a_visitor_gets_the_page_with_its_rules_and_no_name(guests, store, tmp_path, monkeypatch):
    """A closed page's document: what may be pressed and the scripts of the layer stand before the page's own script. With the switch off it is the page as it was, and its answers are not served."""
    (tmp_path / 'index.html').write_text(PAGE)
    for folder in ('RADAR_APP', 'TERMINAL_APP'):
        monkeypatch.setattr(main, folder, tmp_path)
    for on_ in (True, False):
        with TestClient(main.create_app(dataclasses.replace(guests, visitor_view=on_), store, FakeOrc())) as c:
            assert c.get('/api/v1/auth/config').json()['visitor_view'] is on_
            for address in ('/radar-app/?visitor=1', '/terminal-app/?in=edge'):
                text = c.get(address, headers=VISITOR).text
                assert ('id="edge-visitor"' in text) is on_, address
                if on_:
                    about = json.loads(re.search(r'id="edge-visitor">(.*?)</script>', text).group(1))
                    assert about['who'] == 'guest' and about['rules']['box_at'] and text.index('edge-visitor.') < text.index('/assets/index-abc.js')
            # the shell's document asks ahead for the index its page reads, and for no other
            assert ('/api/v1/visitor/radar/index' in c.get('/radar', headers=VISITOR).text) is on_ and ('/api/v1/examples/radar/index' in c.get('/radar', headers=VISITOR).text) is not on_
            r = c.get('/api/v1/visitor/radar/index', headers=VISITOR)
            assert r.status_code == 503 and r.json()['error']['code'] == 'VISITOR_NOT_READY'      # nothing published in this test, and off: never an answer by half
            assert c.get('/api/v1/auth/guest', headers=VISITOR).json()['access']['capabilities'].count('terminal.view') == 1
