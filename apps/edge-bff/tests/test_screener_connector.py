"""The Screener as a connector of Claude (UD979, app/screener_connector.py) from outside, through the library Claude's side speaks too, against a fake screener-table (tests/test_screener2.py). It checks: the door
(no key, nothing asked), both forms of the protocol, what reaches the service and as whom, the answers as text, the refusals, the rights of an account that is not the admin (what more accounts will need), and that the
connector can do every kind of answer the AI Screener has. Test documents, no market data."""
import asyncio
import contextlib
import dataclasses
import json
from pathlib import Path
import re
import socket
import threading
import time

import httpx
import httpx2
import pytest
import uvicorn
from mcp import Client
from mcp.client.streamable_http import streamable_http_client

from app import screener_connector as connector
from app.errors import Refusal
from app.main import create_app
from app.principal import Principal
from app.screener import owner_tag
from app.screener2 import Screener2, Screener2Error
from conftest import FakeOrc
from test_screener2 import KEY as SERVICE_KEY, service, with_service          # noqa: F401 - service is a fixture
from test_screener2_rights import CATALOG

KEY = 'c' * 43
SOURCE = Path(__file__).resolve().parents[2] / 'screener-table/src'
COND = {'type': 'object', 'properties': {'i': {'type': 'string'}, 'op': {'enum': ['above', 'below']}}, 'required': ['i', 'op']}
FORM = {'schema': {'logic': {'enum': ['all', 'any', 'some']}, 'need': {'type': 'integer'}, 'conditions': {'type': 'array', 'items': COND}, 'stocks': {'type': 'object'}, 'rank': {'type': 'object'}, 'like': {'type': 'object'}, 'figures': {'type': 'array'},
                   'something_new': {'type': 'string'}}, 'groups': {'by': {'type': 'array'}, 'first': {'type': 'integer'}, 'order': {'enum': ['highest', 'lowest']}, 'figures': {'type': 'array', 'items': {'how': 1}}}, 'measure': {'type': 'object', 'required': ['of', 'tell']}, 'rules': '# How a condition is written\n- i and f: an id and one of its filters.', 'answers': {}}
DATES = {'price': '2026-12-23', 'broker': '2026-12-22', 'flow': False, 'patterns': {'daily': {'as_of': '2026-12-23'}, '1h': {'as_of': '2026-12-22'}}}
RSI = {'id': 'c1', 'i': 'I13', 'f': 'n1', 'op': 'lt', 'v': 40, 'n': 1, 'p': {'period': 2}, 'tf': 'daily'}
ASK = {'logic': 'all', 'need': 1, 'conds': [RSI, {**RSI, 'id': 'c2', 'i': 'macross', 'f': 's1', 'op': 'in', 'v': None}], 'uni': {}}
FIGURE = {**RSI, 'id': 'f1', 'i': 'I17'}


def told(i, text, kind='number', unit='', **more):
    return {'id': i, 'unit': unit, 'tf': 'daily', 'kind': kind, 'head': text.split(' below')[0], 'text': text, **more}


def row(t, rsi, cap, ago=0):
    return {'t': t, 'name': f'PT {t}', 'sector': 'Energy', 'industry': 'Coal', 'last': 1250, 'chg': 1.5, 'd5': -2, 'adv': 2e9, 'cap': cap, 'met': 2, 'near': False, 'radar': {},
            'cells': {'c1': {'ok': True, 'v': rsi, 'ago': None}, 'c2': {'ok': True, 'v': None, 'ago': ago}}}


SCREEN = {'ask': ASK, 'words': {'conds': [told('c1', 'RSI 14 below 40'), told('c2', 'SMA golden cross, in the last 5 days', 'signal')], 'rank': None, 'stocks': [{'k': 'idx', 'v': 'LQ45', 'text': 'Index: LQ45'}]}, 'dates': DATES,
          'answer': {'match': 3, 'eligible': 45, 'total': 862, 'need': 2, 'pass': {}, 'rows': [row('AAAA', 35.123456, 3e12, 2), row('BBBB', 21.5, 1e12), row('CCCC', None, 2e12, 1)]}}


@pytest.fixture
def engine(service):          # noqa: F811
    service.answers.update({'/v1/catalog': (200, CATALOG, {}), '/v1/said/form': (200, FORM, {}), '/v1/said': (200, {'ask': ASK}, {}), '/v1/said/screen': (200, SCREEN, {}), '/v1/said/lists': (200, {'text': '## stocks.sectors\nEnergy'}, {}),
                            '/v1/figures': (200, {'of': [{'text': 'Price change (21 days)', 'unit': '%'}], 'rows': {'AAAA': [4.2], 'BBBB': [-1.25], 'CCCC': [None]}}, {}),
                            '/v1/said/find': (200, {'found': [{'id': 'I13', 'part': 'Momentum', 'line': 'I13 | RSI | ...', 'how': '50 is the middle.'}, {'id': 'secret', 'part': 'Momentum', 'line': 'secret | A lab one | ...'}], 'more': 2}, {})})
    return service


@pytest.fixture
def site(settings, store, engine):
    sock = socket.socket()
    sock.bind(('127.0.0.1', 0))
    s = dataclasses.replace(with_service(settings, engine), origin=f'http://127.0.0.1:{sock.getsockname()[1]}', screener_connector_key=KEY)
    server = uvicorn.Server(uvicorn.Config(create_app(s, store, FakeOrc()), log_level='critical', access_log=False))
    thread = threading.Thread(target=server.run, kwargs={'sockets': [sock]}, daemon=True)
    thread.start()
    for _ in range(300):
        if server.started:
            break
        time.sleep(0.02)
    assert server.started
    yield s
    server.should_exit = True
    thread.join(timeout=10)
    sock.close()


@contextlib.asynccontextmanager
async def desk(s, mode='auto'):
    async with httpx2.AsyncClient(headers={'Authorization': f'Bearer {KEY}'}, timeout=20) as http:
        async with Client(streamable_http_client(s.origin + connector.PATH, http_client=http), mode=mode) as c:
            yield c


def call(s, tool, /, mode='auto', **given):
    async def run():
        async with desk(s, mode) as c:
            r = await c.call_tool(tool, given)
            return bool(r.is_error), r.content[0].text
    return asyncio.run(run())


def asked(service, path):          # noqa: F811
    return [c for c in service.calls if c['path'].split('?')[0] == path]


def post(s, headers, content=b'{"jsonrpc": "2.0", "id": 1, "method": "tools/list", "params": {}}'):
    return httpx.post(s.origin + connector.PATH, content=content, headers={'content-type': 'application/json', 'accept': 'application/json, text/event-stream', **headers})


def test_nothing_is_read_or_asked_without_the_key_and_guessing_is_slowed(site, engine):
    before = len(engine.calls)
    for h in ({}, {'Authorization': 'Bearer nope'}, {'Authorization': KEY}, {'Authorization': f'Basic {KEY}'}, {'Cookie': f'edge_session={KEY}'}):
        r = post(site, h)
        assert r.status_code == 401 and r.json()['error']['code'] == 'UNAUTHORIZED' and 'tools' not in r.text
    assert httpx.get(site.origin + connector.PATH).status_code == 401 and post(site, {}, b'x' * 300_000).status_code == 401
    for _ in range(connector.WRONG):
        r = post(site, {'Authorization': 'Bearer wrong'})
    assert r.status_code == 429 and r.headers['retry-after'] == '60'
    assert not call(site, 'list_names')[0], 'the right key is let in all the same'
    assert all(KEY not in json.dumps(c) for c in engine.calls[before:]), 'the key goes no further than the door'
    # the pages stay behind their own door: the key opens nothing else
    assert httpx.get(site.origin + '/api/screener2/v1/catalog', headers={'Authorization': f'Bearer {KEY}'}).status_code == 401


def test_a_key_makes_at_most_its_calls_a_minute():
    now, seen = [0.0], []

    async def inner(scope, receive, send):
        seen.append(connector.owner_of_request.get())
    door = connector.Door(None, inner, lambda digest: 'owner-1', clock=lambda: now[0])

    async def one():
        out = []

        async def send(m):
            out.append(m)
        await door({'type': 'http', 'path': connector.PATH, 'headers': [(b'authorization', b'Bearer x')]}, None, send)
        return out[0]['status'] if out else 200
    assert [asyncio.run(one()) for _ in range(connector.CALLS + 1)] == [200] * connector.CALLS + [429] and set(seen) == {'owner-1'}
    now[0] = 61
    assert asyncio.run(one()) == 200


@pytest.mark.parametrize('mode', ['legacy', 'auto'])
def test_the_tools_are_there_in_both_forms_of_the_protocol_with_the_services_own_form(site, mode):
    async def run():
        async with desk(site, mode) as c:
            return (await c.list_tools()).tools, c.instructions
    tools, words = asyncio.run(run())
    by = {t.name: t for t in tools}
    assert list(by) == list(connector.TOOLS) and 'how_to_ask' in words
    for t in tools:
        assert t.title and t.description and t.annotations.read_only_hint is True and t.input_schema['type'] == 'object'
    # a field that is new in the service is offered by itself
    assert by['screen'].input_schema['properties'] == {**connector.SHOWN, **FORM['schema']}
    groups = by['compare_groups'].input_schema
    assert groups['required'] == ['by'] and groups['properties'] == {**connector.SHOWN, **{k: v for k, v in {**FORM['schema'], **FORM['groups']}.items() if k in connector.GROUPS}} and set(FORM['groups']) < set(groups['properties'])
    assert set(by['when_did_it_pass'].input_schema['properties']) == {'stock', 'rows', 'logic', 'need', 'conditions'} and by['when_did_it_pass'].input_schema['required'] == ['stock', 'conditions']


def test_a_screen_goes_out_as_it_was_written_and_comes_back_as_a_table(site, engine):
    given = {'conditions': [{'i': 'I13', 'op': 'below', 'v': 40}], 'something_new': 'kept'}
    engine.answers['/v1/said'] = (200, {'ask': ASK, 'figures': [FIGURE]}, {})
    bad, text = call(site, 'screen', **given)
    assert not bad and asked(engine, '/v1/said')[0]['body'] == given and asked(engine, '/v1/said/screen')[0]['body'] == ASK
    assert asked(engine, '/v1/said/screen')[0]['headers']['x-screener-owner'] == owner_tag(SERVICE_KEY, site.owner), 'the configured owner, as a tag'
    assert text.split('\n') == [
        'Screen: RSI 14 below 40 and SMA golden cross, in the last 5 days; Index: LQ45', 'Prices to 2026-12-23, broker data to 2026-12-22.', '3 of 862 stocks match (45 are left by the narrowing).', '',
        'stock | company | sector | price Rp | 1 day | RSI 14 | SMA golden cross, in the last 5 days | Price change (21 days), %',
        # the lowest first, as in the AI Screener's table; a stock without the figure last
        'BBBB | PT BBBB | Energy | 1,250 | +1.50% | 21.5 | newest candle | -1.25', 'AAAA | PT AAAA | Energy | 1,250 | +1.50% | 35.12 | 2 candles ago | 4.2', 'CCCC | PT CCCC | Energy | 1,250 | +1.50% | n/a | 1 candle ago | n/a', connector.WHY_NONE, 'Days are the days a stock itself traded.']
    assert asked(engine, '/v1/figures')[0]['body'] == {'stocks': ['BBBB', 'AAAA', 'CCCC'], 'of': [FIGURE]}
    few = call(site, 'screen', rows=1, **given)[1]
    assert 'AAAA' not in few and '2 more are not shown here; ask again with rows up to 100' in few and 'rows' not in asked(engine, '/v1/said')[-1]['body']


def test_conditions_joined_by_or_and_a_screen_without_a_stock_are_told(site, engine):
    conds = [RSI, {**RSI, 'id': 'c2', 'g': 'g1'}, {**RSI, 'id': 'c3', 'g': 'g1'}]
    engine.answers['/v1/said/screen'] = (200, {**SCREEN, 'ask': {**ASK, 'conds': conds}, 'words': {'conds': [told('c1', 'A'), told('c2', 'B'), told('c3', 'C', 'pattern')], 'rank': None, 'stocks': []}, 'answer': {
        'match': 0, 'eligible': 862, 'total': 862, 'need': 2, 'pass': {}, 'rows': [], 'loose': [{'k': 'cond', 'v': 'c1', 'text': 'A', 'n': 7}], 'alone': {'k': 'cond', 'v': 'c1', 'text': 'A', 'n': 9}}}, {})
    text = call(site, 'screen', conditions=[{}])[1]
    assert text.split('\n') == ['Screen: A and (B or C)', 'Prices to 2026-12-23, broker data to 2026-12-22, chart patterns on 1D to 2026-12-23.', '0 of 862 stocks match.', 'Without "A": 7 stocks.', '"A" alone: 9 stocks.']


def test_a_topic_comes_with_its_figures_its_sentence_and_what_it_means(site, engine):
    """UD1008: "trennya gimana" without a figure named. The stocks keep the service's order, a cell is its figure with its word, and a chip that only shows is told as well."""
    cells = lambda word, v, by: [[word, '2 of 3 up', 1, by], [v, '', 1, 1], ['n/a', '', 0, None]]        # noqa: E731
    cols = [{'h': 'Trend', 's': '', 'r': 1}, {'h': 'Price vs', 's': '50-day average'}, {'h': 'Strength', 's': 'ADX'}]
    says = {'id': 'x', 'en': '<b>2 stocks</b>: trend up, of 45 looked through.'}
    rows = [{**row('BBBB', None, 1e12), 'cells': {}, 'adv': 1, 'topics': cells('Up', '+7.4%', 5)}, {**row('AAAA', None, 3e12), 'cells': {}, 'topics': cells('Mostly up', '−0.02%', 4)}]
    screen = {'ask': {**ASK, 'conds': [], 'topics': [{'t': 'trend', 'is': ['Up']}]}, 'words': {'conds': [], 'rank': None, 'stocks': [], 'topics': [{'k': 'topic', 'v': 'trend', 'text': 'Topic: Trend is up'}]}, 'dates': DATES,
              'answer': {**SCREEN['answer'], 'match': 2, 'rows': rows, 'topics': {'cols': cols, 'tell': 'Trend is read from 3 signs.', 'far': 'BBBB is far up.', 'says': says, 'next': {}, 'of': 45}}}
    engine.answers['/v1/said/screen'] = (200, screen, {})
    bad, text = call(site, 'screen', something_new='x')
    assert not bad and text.split('\n') == [
        'Screen: Topic: Trend is up', 'Prices to 2026-12-23, broker data to 2026-12-22.', '2 of 862 stocks match (45 are left by the narrowing).', '2 stocks: trend up, of 45 looked through.', 'BBBB is far up.', 'Trend is read from 3 signs.', '',
        'stock | company | sector | price Rp | 1 day | Trend | Price vs 50-day average | Strength ADX',
        'BBBB | PT BBBB | Energy | 1,250 | +1.50% | Up (2 of 3 up) | +7.4% | n/a', 'AAAA | PT AAAA | Energy | 1,250 | +1.50% | Mostly up (2 of 3 up) | -0.02% | n/a', connector.WHY_NONE, 'Days are the days a stock itself traded.']
    assert connector.KINDS['topics'] == 'Topics' and "'## Topics" in (SOURCE / 'chat.ts').read_text()


def test_the_days_of_a_stock_and_one_stock_through_every_filter(site, engine):
    engine.answers.update({'/v1/said': (200, {'ask': ASK, 'stock': 'AAAA'}, {}), '/v1/ask/days': (200, {'stock': 'AAAA', 'ask': ASK, 'words': SCREEN['words'], 'dates': DATES, 'found': {
        't': 'AAAA', 'name': 'PT AAAA', 'of': 21, 'from': '2026-11-25', 'to': '2026-12-23', 'days': [{'day': '2026-12-22', 'ago': 1, 'chg': 2, 'since': -0.5, 'v': {'c1': 33, 'c2': None}}, {'day': '2026-12-01', 'ago': 15, 'chg': None, 'since': 4, 'v': {'c1': 31, 'c2': None}}]}}, {}),
        '/v1/ask/again': (200, {'answers': [{'kind': 'stock', 'stock': 'AAAA', 'dates': DATES, 'about': {
            **row('AAAA', 1, 3e12), 'note': '', 'of': 862, 'filters': [{'k': 'radar', 'n': 'Heavy foreign buying', 'why': 'Why.', 'count': 12}, {'k': 'preset', 'n': 'Golden Cross', 'why': 'Because.', 'count': 3}], 'near': [{'n': 'Squeeze', 'lacks': ['RSI below 30']}], 'patterns': [],
            'signals': [{'text': 'Doji, today', 'count': 20}], 'edges': [{'text': 'CCI', 'v': 156.04, 'unit': '', 'above': 96.6}]}}]}, {})})
    text = call(site, 'when_did_it_pass', stock='AAAA', conditions=[{'i': 'I13', 'op': 'below', 'v': 40}], rows=1)[1]
    assert asked(engine, '/v1/ask/days')[0]['body'] == {'stock': 'AAAA', 'ask': ASK} and 'True on 2 of the 21 trading days searched, 2026-11-25 to 2026-12-23.' in text and '2026-12-22 | +2.00% | -0.50% | 33' in text and text.endswith('1 earlier days are not shown here.')
    text = call(site, 'look_at_stock', stock='AAAA')[1]
    assert asked(engine, '/v1/ask/again')[0]['body'] == {'turns': [{'kind': 'stock', 'stock': 'AAAA'}]}
    assert text.index('- Golden Cross (3 of 862 stocks): Because.') < text.index('- Radar: Heavy foreign buying (12 of 862 stocks): Why.') and '- Squeeze: lacks RSI below 30' in text and 'Chart patterns' not in text and '- CCI: 156, above 96.6% of the stocks' in text


def test_an_indicator_is_found_with_how_its_figure_is_read(site):
    text = call(site, 'find_indicators', words='rsi')[1]
    assert 'I13 | RSI | ...\n  How to read it: 50 is the middle.\nsecret | A lab one' in text and text.endswith('2 more fit: use more words.')


def test_several_things_are_looked_up_in_one_call_and_names_of_one_kind(site, engine):
    line = lambda i: {'id': i, 'part': 'Momentum', 'line': f'{i} | name', 'how': ''}        # noqa: E731
    engine.answers['/v1/said/find'] = (200, {'found': [line(f'X{k}') for k in range(6)], 'more': 2}, {})
    text = call(site, 'find_indicators', words=['rsi', ' ', 'net buying'])[1].split('\n')
    assert [c['path'].split('?')[1] for c in asked(engine, '/v1/said/find')] == ['q=rsi', 'q=net+buying']
    # each text has its own few, and one that fits both is told once
    assert text[1:7] == ['"rsi":', 'X0 | name', 'X1 | name', 'X2 | name', 'X3 | name', '4 more fit: use more words.'] and text[7:12] == ['"net buying":', *(f'X{k}: above' for k in range(4))]
    engine.answers['/v1/said/find'] = (200, {'found': []}, {})
    assert call(site, 'find_indicators', words=['zz', 'yy'])[1].count('nothing is called that') == 2 and call(site, 'find_indicators', words='zz')[1].startswith('Nothing is called that')
    for words in (['a'] * (connector.MOST_WORDS + 1), [1], {'a': 1}):
        assert call(site, 'find_indicators', words=words)[0]
    engine.answers['/v1/said/lists'] = (200, {'text': '## stocks.sectors\nEnergy | Banks\n## Brokers\nYP Broker YP\nAK Broker AK'}, {})
    assert call(site, 'list_names', kind='brokers') == (False, '## Brokers\nYP Broker YP\nAK Broker AK') and call(site, 'list_names', kind='sectors')[1] == '## stocks.sectors\nEnergy | Banks' and 'Broker AK' in call(site, 'list_names')[1]
    assert call(site, 'list_names', kind='stocks') == (True, "kind is 'stocks'. It is one of " + ', '.join(connector.KINDS) + ', or left out for all.') and 'nothing of the kind radar' in call(site, 'list_names', kind='radar')[1]
    # every kind is one the service heads a part of its text with
    source = (SOURCE / 'chat.ts').read_text() + (SOURCE / 'said.ts').read_text()
    assert [k for k, head in connector.KINDS.items() if f'## {head}' not in source] == []


def test_a_figure_of_an_earlier_candle_says_so_and_a_figure_by_the_day_names_the_days(site, engine):
    r = json.loads(json.dumps(SCREEN))
    r['answer']['rows'][1]['cells']['c1']['ago'] = 3
    engine.answers['/v1/said/screen'] = (200, r, {})
    engine.answers['/v1/said'] = (200, {'ask': ASK, 'figures': [{**FIGURE, 'last': 3}, {**FIGURE, 'tf': '1h', 'last': 2}, FIGURE]}, {})
    engine.answers['/v1/figures'] = (200, {'of': [{'text': 'Net buying (Institutions, 1 day)', 'unit': '%', 'last': 3, 'days': ['2026-12-23', '2026-12-22', '2026-12-21']}, {'text': 'Stochastic on 1h', 'unit': '', 'last': 2, 'days': ['2026-12-23']}, {'text': 'RSI 14', 'unit': ''}],
                                           'rows': {'AAAA': [[31.25, None, -4], [12, 14], 55], 'BBBB': [[1, 2, 3], [4, 5], 6], 'CCCC': [[None, None, None], [None, None], None]}}, {})
    text = call(site, 'screen', conditions=[{}])[1]
    assert 'Net buying (Institutions, 1 day): each day, the newest first: 2026-12-23, 12-22, 12-21.\nStochastic on 1h: the last 2 candles, the newest first (of 2026-12-23).\n\nstock |' in text
    assert '21.5 (3 candles ago) |' in text and text.split('\n')[-4].endswith('| 31.25, -, -4 | 12, 14 | 55') and asked(engine, '/v1/figures')[0]['body']['of'][0]['last'] == 3


def groups(**more):
    """An answer of the service's groups, with the words and days of what was asked."""
    return (200, {'ask': ASK, 'words': {'conds': [told('c1', 'RSI 14 below 30')], 'rank': None, 'stocks': []}, 'dates': {'price': '2026-12-23', 'broker': '2026-12-23', 'patterns': {}}, 'match': 29, 'eligible': 178, **more}, {})


def test_groups_go_out_with_their_own_fields_and_come_back_as_a_table(site, engine):
    engine.answers['/v1/said'] = (200, {'ask': ASK, 'by': ['sector'], 'first': 2, 'figures': [{**FIGURE, 'how': 'share'}]}, {})
    engine.answers['/v1/said/groups'] = groups(by=['sector'], cols=[{'text': 'Position (broker RX, 5 days)', 'unit': 'Rp B'}, {'text': 'part of all above 0: Position (broker RX, 5 days)', 'unit': '%'}], rows=[
        {'name': 'Energy', 'of': 78, 'stocks': 11, 'v': [-48.08, 18.4], 'first': [['PGAS', 41.3], ['MEDC', 2]]}, {'name': 'Banks', 'of': 100, 'stocks': 18, 'v': [None, 0]}], all={'name': 'All of these', 'of': 178, 'stocks': 29, 'v': [12.2, 100]})
    bad, text = call(site, 'compare_groups', by=['sector'], first=2, conditions=[{}], figures=[{'i': 'FL23', 'how': 'share'}])
    assert not bad and asked(engine, '/v1/said')[0]['body'] == {'by': ['sector'], 'first': 2, 'conditions': [{}], 'figures': [{'i': 'FL23', 'how': 'share'}]}
    assert asked(engine, '/v1/said/groups')[0]['body'] == {'ask': ASK, 'by': ['sector'], 'first': 2, 'figures': [{**FIGURE, 'how': 'share'}]}
    assert text.split('\n') == ['Groups by sector: RSI 14 below 30', 'Prices to 2026-12-23, broker data to 2026-12-23.', '29 of 178 stocks match the conditions. The figures count those that match alone.', '',
                                'sector | match | of | % | Position (broker RX, 5 days), Rp B | part of all above 0: Position (broker RX, 5 days), % | first', 'Energy | 11 | 78 | 14.1 | -48.08 | 18.4 | PGAS 41.3, MEDC 2',
                                'Banks | 18 | 100 | 18 | - | 0 | ', 'All of these | 29 | 178 | 16.29 | 12.2 | 100 | ']
    # two groupings: what the cells hold is said once above; kinds of investors are no stocks, and a stock in several groups is told
    engine.answers['/v1/said/groups'] = groups(by=['index', 'investor'], many=1, cols=[{'text': 'Institutions, foreign', 'unit': 'Rp B'}], of={'text': 'Net buying (5 days, Regular market)', 'unit': 'Rp B'}, rows=[{'name': 'LQ45', 'of': 45, 'stocks': 9, 'v': [3.5]}])
    text = call(site, 'compare_groups', by=['index', 'investor'])[1]
    assert 'A stock may be in several of these groups' in text and 'In the cells: Net buying (5 days, Regular market), Rp B.' in text and text.endswith('index | match | of | % | Institutions, foreign\nLQ45 | 9 | 45 | 20 | 3.5')
    engine.answers['/v1/said/groups'] = groups(by=['investor'], cols=[{'text': 'Net buying (5 days, Regular market)', 'unit': 'Rp B'}], rows=[{'name': f'Kind {k}', 'of': 9, 'stocks': 9, 'v': [k]} for k in range(8)])
    text = call(site, 'compare_groups', by=['investor'], rows=2)[1]
    assert text.endswith('investor | Net buying (5 days, Regular market), Rp B\nKind 0 | 0\nKind 1 | 1\n6 more groups are not shown here; ask again with rows up to 100.')
    # `by` of an older conversation's screen is sent to where it is now, and a comparison names its groups
    assert call(site, 'screen', conditions=[{}], by='sector')[0] and 'compare_groups' in call(site, 'screen', conditions=[{}], by='sector')[1]
    assert call(site, 'compare_groups', conditions=[{}])[1].startswith('by is missing. ') and 'It takes rows, by, figures' in call(site, 'compare_groups', by=['sector'], rank={})[1]
    engine.answers['/v1/said'] = (400, {'error': {'code': 'INVALID_SCREEN', 'field': 'by', 'message': 'by is "broker".'}}, {})
    assert call(site, 'compare_groups', by=['broker']) == (True, 'by: by is "broker".')


def test_weeks_counted_days_and_what_a_stock_adds_are_told(site, engine):
    # each week in one cell, the weeks named above; why a named broker's is empty
    engine.answers['/v1/said'] = (200, {'ask': ASK, 'figures': [{**FIGURE, 'every': 'week'}]}, {})
    engine.answers['/v1/figures'] = (200, {'of': [{'text': 'Position (broker AK, 1 to 23 Dec 2026)', 'unit': 'Rp B', 'every': 'week', 'last': 2, 'days': ['21 Dec to 23 Dec', '14 Dec to 18 Dec'], 'few': 1}], 'rows': {'AAAA': [[None, 41.2]]}}, {})
    text = call(site, 'screen', conditions=[{}])[1]
    assert f'Position (broker AK, 1 to 23 Dec 2026): each week, the newest first: 21 Dec to 23 Dec, 14 Dec to 18 Dec. {connector.FEW}' in text and '| -, 41.2' in text
    assert connector.cell({'ok': True, 'v': 55.21, 'ago': None, 'held': 17}, {**told('c1', 'RSI'), 'of': 20}, {}) == '17 of 20'
    # how far apart two lines are is today's figure, whenever they stood on the side asked for (ERRORS M1584)
    assert connector.cell({'ok': True, 'v': -0.63, 'ago': 3}, {**told('c1', 'SMA'), 'kind': 'line'}, {}) == '-0.63 (now; it held 3 candles ago)'
    # one grouping with the weeks as columns; the first stocks by what they add
    engine.answers['/v1/said/groups'] = groups(by=['sector'], of={'text': 'Foreign net buying, each month', 'unit': 'Rp B'}, cols=[{'text': 'Dec 2026', 'unit': ''}, {'text': 'Nov 2026', 'unit': ''}], rows=[{'name': 'Energy', 'of': 78, 'stocks': 11, 'v': [5, -2]}])
    text = call(site, 'compare_groups', by=['sector'])[1]
    assert 'In the cells: Foreign net buying, each month, Rp B.' in text and text.endswith('sector | match | of | % | Dec 2026 | Nov 2026\nEnergy | 11 | 78 | 14.1 | 5 | -2')
    engine.answers['/v1/said/groups'] = groups(by=['sector'], pull=1, cols=[{'text': '1-day change, weighted by market cap', 'unit': '%'}], rows=[{'name': 'Energy', 'of': 78, 'stocks': 11, 'v': [-2.4], 'first': [['BREN', -2.5]]}])
    assert call(site, 'compare_groups', by=['sector'])[1].endswith('1-day change, weighted by market cap, % | first, by what each adds to it in points\nEnergy | 11 | 78 | 14.1 | -2.4 | BREN -2.5')


def test_what_is_unusual_is_asked_of_every_stock_that_is_left(site, engine):
    engine.answers['/v1/said'] = (200, {'ask': {**ASK, 'conds': []}, 'by': ['all']}, {})
    engine.answers['/v1/said/unusual'] = (200, {'ask': {**ASK, 'conds': []}, 'words': {'conds': [], 'rank': None, 'stocks': [{'k': 'adv', 'v': '', 'text': 'Value a day Rp 1B or more'}]}, 'dates': {'price': '2026-12-23', 'broker': '2026-12-23', 'patterns': {}}, 'usual': 1, 'of': 271, 'count': 71, 'stocks': [
        {'t': 'SIDO', 'name': 'PT Sido', 'sector': 'Healthcare', 'last': 510, 'chg': 2.41, 'marks': [{'text': 'Broker concentration (1 day)', 'sd': 14.06, 'v': 0.7135, 'unit': ''}, {'text': 'Net buying (1 day)', 'sd': -5.1, 'v': -89.2, 'unit': '%'}], 'more': 1}],
        'signals': [{'text': 'Three Black Crows, today', 'count': 14, 'stocks': ['AMMN', 'PCAR']}]}, {})
    bad, text = call(site, 'whats_unusual', stocks={'sectors': ['Healthcare']}, rows=1)
    assert not bad and asked(engine, '/v1/said')[0]['body'] == {'by': ['all'], 'stocks': {'sectors': ['Healthcare']}} and asked(engine, '/v1/said/unusual')[0]['body'] == {'ask': {**ASK, 'conds': []}, 'rows': 1}
    assert text.startswith('Out of the ordinary among Value a day Rp 1B or more (the usual limits') and '71 of 271 stocks have a figure 3 standard deviations' in text
    assert 'SIDO | PT Sido | Healthcare | 510 | +2.41% | Broker concentration (1 day) 0.7135 (+14.1 SD); Net buying (1 day), % -89.2 (-5.1 SD); 1 more\n70 more are not shown here' in text and text.endswith('- Three Black Crows, today: AMMN, PCAR and 12 more')
    assert 'It takes rows, stocks' in call(site, 'whats_unusual', conditions=[{}])[1]


PAST = {**ASK, 'as_of': '2026-06-30'}


def test_a_past_day_is_named_and_what_each_price_did_since(site, engine):
    engine.answers['/v1/said'] = (200, {'ask': PAST, 'figures': [FIGURE]}, {})
    kept = engine.answers['/v1/said/screen'][1]
    then = {**kept, 'ask': PAST, 'dates': {**kept['dates'], 'price': '2026-06-30', 'broker': None}, 'answer': {**kept['answer'], 'rows': [{**r, 'since': -33.0357} for r in kept['answer']['rows']]}}
    engine.answers['/v1/said/screen'] = (200, then, {})
    engine.answers['/v1/figures'] = (200, {'of': [{'text': 'Price change (1 to 30 Jun 2026)', 'unit': '%'}], 'rows': {}}, {})
    bad, text = call(site, 'screen', as_of='2026-06-30', conditions=[{'i': 'I13'}], figures=[{'i': 'I17'}])
    assert not bad and text.startswith('Screen as it was on 2026-06-30: ') and 'Prices to 2026-06-30; there is no broker data of that day, it starts later.' in text
    assert 'price Rp (adjusted for later splits) | 1 day | price since then | ' in text and connector.THEN in text and ' | -33.04% | ' in text
    # the day goes with every question of it
    assert asked(engine, '/v1/said/screen')[0]['body']['as_of'] == '2026-06-30' and asked(engine, '/v1/figures')[0]['body']['as_of'] == '2026-06-30'
    engine.answers['/v1/said'] = (200, {'ask': PAST, 'by': ['all']}, {})
    engine.answers['/v1/said/groups'] = groups(ask=PAST, by=['all'], cols=[], rows=[{'name': 'Every stock', 'of': 9, 'stocks': 2, 'v': []}])
    assert call(site, 'compare_groups', by=['all'], as_of='2026-06-30')[1].startswith('As it was on 2026-06-30. All together: ')


OUTCOME = {'days': 5, 'n': 7510, 'win': 45.806, 'flat': 5.2, 'avg': -0.32349, 'median': 0, 'up': 6.982, 'down': -6.4982, 'factor': 0.90814, 'best': 123.44, 'worst': -69.274, 'ihsg': 0.11633, 'any': {'avg': -0.1247, 'win': 41.334}}


def test_a_test_tells_the_rules_the_outcomes_and_when_there_are_too_few(site, engine):
    engine.answers['/v1/said'] = (200, {'ask': ASK}, {})
    words = {'conds': [told('c1', 'RSI 14 below 30')], 'rank': None, 'stocks': []}
    answer = {'ask': ASK, 'words': words, 'dates': {}, 'usual': 1, 'main': 5, 'from': '2018-01-29', 'to': '2026-12-23', 'signals': 7533, 'stocks': 659, 'of': 862, 'days': 1701, 'held': [OUTCOME, {**OUTCOME, 'days': 20, 'n': 0}],
              'years': [{'year': '2025', 'n': 675, 'win': 53.9, 'avg': 1.1567, 'ihsg': None}, {'year': '2026', 'n': 1553, 'win': 48.4, 'avg': 0.5, 'ihsg': 0.52}], 'newest': [{'t': 'AAAA', 'day': '2026-12-23', 'ret': [None, None]}]}
    engine.answers['/v1/said/after'] = (200, answer, {})
    bad, text = call(site, 'test_condition', conditions=[{'i': 'I13'}], days=[5, 20], **{'from': '2018-01-01'})
    assert not bad and asked(engine, '/v1/said')[0]['body'] == {'conditions': [{'i': 'I13'}]} and asked(engine, '/v1/said/after')[0]['body'] == {'ask': ASK, 'days': [5, 20], 'from': '2018-01-01'}
    assert '2018-01-29 to 2026-12-23: 7,533 signals in 659 of 862 stocks, on 1,701 trading days.' in text and 'before costs' in text and 'left the exchange' in text and 'too few' not in text
    assert '5 days | 7,510 | 45.81 | 5.2 | -0.32 | +0.00 | +6.98 | -6.50 | 0.9081 | +123.44 | -69.27 | +0.12 | -0.12 (rose 41.33)' in text and '20 days | 0' not in text
    assert 'By year, held 5 days:\nyear | signals | rose % | average % | IHSG %\n2025 | 675 | 53.9 | +1.16 | -' in text and text.endswith('stock | day | after 5 days % | after 20 days %\nAAAA | 2026-12-23 | - | -')
    engine.answers['/v1/said/after'] = (200, {**answer, 'held': [{**OUTCOME, 'n': 29}], 'years': answer['years'][:1]}, {})
    few = call(site, 'test_condition', conditions=[{'i': 'I13'}])[1]
    assert 'Fewer than 30 signals: too few to conclude anything from.' in few and 'By year' not in few
    engine.answers['/v1/said/after'] = (200, {**answer, 'signals': 0}, {})
    assert 'held |' not in call(site, 'test_condition', conditions=[{'i': 'I13'}])[1]
    assert 'conditions is missing' in call(site, 'test_condition')[1]


def test_a_figure_over_time_is_a_sentence_and_its_table_and_its_indicator_goes_by_the_readers_rights(site, engine):
    parts = {'of': ['BBTN'], 'fig': {**RSI, 'id': 'f1'}, 'tell': 'lowest', 'per': 'period', 'which': None}
    engine.answers['/v1/said'] = (200, {'ask': ASK, 'measure': parts}, {})
    engine.answers['/v1/said/measure'] = (200, {'ask': ASK, 'measure': parts, 'says': 'BBTN: 24.1 on 14 Dec 2026.', 'parts': ['BBTN', 'RSI (14)', 'below 40'], 'heads': ['Period', 'Lowest'], 'rows': [['10 – 14 Dec', '24.1']], 'of': 3, 'notes': ['Prices to 23 Dec.'], 'dates': DATES}, {})
    bad, text = call(site, 'measure_over_time', conditions=[{'i': 'I13'}], measure={'of': ['BBTN'], 'tell': 'lowest', 'per': 'period'}, rows=1)
    assert not bad and asked(engine, '/v1/said')[0]['body'] == {'conditions': [{'i': 'I13'}], 'measure': {'of': ['BBTN'], 'tell': 'lowest', 'per': 'period'}} and asked(engine, '/v1/said/measure')[0]['body'] == {'ask': ASK, 'measure': parts, 'rows': 1}
    assert text.startswith('Read as: BBTN, RSI (14), below 40\n') and 'BBTN: 24.1 on 14 Dec 2026.\n\nPeriod | Lowest\n10 – 14 Dec | 24.1\n2 more are not shown here.\n\nPrices to 23 Dec.' in text
    assert 'measure is missing' in call(site, 'measure_over_time', conditions=[{'i': 'I13'}])[1] and "no 'rank' here" in call(site, 'measure_over_time', measure={'of': ['BBTN']}, rank={})[1]


def test_a_figure_over_time_of_every_stock_of_a_kind_is_one_table(site, engine):
    """EXEC UD1092: measure.by, with which stocks in stocks."""
    one = {'shape': 'free', 'free': {'by': 'sector', 'cols': [{'over': {'tell': 'share'}}]}}
    engine.answers['/v1/said'] = (200, {'ask': ASK, 'table': one}, {})
    engine.answers['/v1/said/measure'] = (200, {'ask': ASK, 'table': one, 'says': 'Highest: Healthcare (29.1%).', 'parts': ['by sector', 'Share of days up'], 'heads': ['sector', 'stocks', '% of days'], 'rows': [['Healthcare', '38 stocks', '29.1%']], 'of': 12, 'notes': [], 'dates': DATES}, {})
    said = {'conditions': [{'i': 'chg_1d_pct'}], 'stocks': {'value_from': 1}, 'measure': {'tell': 'share', 'by': 'sector'}}
    bad, text = call(site, 'measure_over_time', **said, rows=1)
    assert not bad and asked(engine, '/v1/said')[0]['body'] == said and asked(engine, '/v1/said/measure')[0]['body'] == {'ask': ASK, 'table': one, 'rows': 1}
    assert text.startswith('Read as: by sector, Share of days up\n') and 'Highest: Healthcare (29.1%).\n\nsector | stocks | % of days\nHealthcare | 38 stocks | 29.1%\n11 more are not shown here.' in text


def test_groups_by_kinds_of_ones_own_or_past_a_number_are_told_by_the_one_table(site, engine):
    """EXEC UD1106: case, above and below in a comparison of groups. The service says which table tells it; without them the comparison stays as it was."""
    one = {'shape': 'free', 'free': {'by': 'case', 'cols': [{'n': 1}]}}
    engine.answers['/v1/said'] = (200, {'ask': ASK, 'table': one}, {})
    engine.answers['/v1/said/measure'] = (200, {'ask': ASK, 'table': one, 'says': '45 stocks: Oversold (19 stocks) and Others (26 stocks).', 'parts': ['by kind', 'Oversold: RSI 14 below 40'], 'heads': ['kind', 'stocks'], 'rows': [['Oversold', '19 stocks'], ['Others', '26 stocks']], 'of': 2, 'notes': [], 'dates': DATES}, {})
    said = {'by': ['case'], 'conditions': [{'i': 'I13', 'op': 'below', 'v': 40, 'case': 'Oversold'}]}
    bad, text = call(site, 'compare_groups', **said)
    assert not bad and asked(engine, '/v1/said')[0]['body'] == said and not asked(engine, '/v1/said/groups')
    assert text.startswith('Read as: by kind, Oversold: RSI 14 below 40\n') and 'kind | stocks\nOversold | 19 stocks\nOthers | 26 stocks' in text


def test_the_brokers_that_bought_each_stock_most_are_told_by_name(site, engine):
    """EXEC UD1089, the user 2026-12-30 of that table: "Konektor oke juga sih"."""
    engine.answers['/v1/said'] = (200, {'ask': ASK}, {})
    engine.answers['/v1/said/brokers'] = (200, {'says': 'Over the 5 days to 23 Dec, the largest domestic buyers of CARE: FS (Rp 350 million).', 'heads': ['stock', '1st', '2nd', 'top 2'], 'over': 'Domestic buyers, 5 days', 'rows': [['CARE', 'FS Rp 349.6M', 'AT Rp 26.5M', 'Rp 376.1M']],
                                                'of': 3, 'who': {'AT': 'Phintraco Sekuritas', 'FS': 'Yuanta Sekuritas Indonesia'}, 'notes': ['A broker trades for its clients.'], 'dates': DATES}, {})
    bad, text = call(site, 'top_brokers', stocks={'only': ['CARE']}, clients='Domestic', count=2, rows=1)
    assert not bad and asked(engine, '/v1/said')[0]['body'] == {'stocks': {'only': ['CARE']}} and asked(engine, '/v1/said/brokers')[0]['body'] == {'ask': ASK, 'top': {'clients': 'Domestic', 'count': 2}, 'rows': 1}
    assert 'stock | 1st | 2nd | top 2\nCARE | FS Rp 349.6M | AT Rp 26.5M | Rp 376.1M\n2 more stocks are not shown here.\n\nBrokers: AT Phintraco Sekuritas; FS Yuanta Sekuritas Indonesia.\nA broker trades' in text and 'Domestic buyers, 5 days. Each broker' in text
    assert call(site, 'top_brokers')[1].startswith('Of which stocks?') and 'It takes side, clients' in call(site, 'top_brokers', stocks={'only': ['CARE']}, like={})[1]
    assert 'top_brokers' in call(site, 'look_at_stock', stock='CARE', side='brokers')[1]


def test_a_rise_a_stop_and_what_the_ones_that_worked_had_in_common(site, engine):
    """UD1011: the same test as the AI Screener's, and package 3, which is this caller's alone."""
    engine.answers['/v1/said'] = (200, {'ask': ASK}, {})
    held = {**OUTCOME, 'days': 20, 'ends': [35.6, 24.1, 16.2, 24.1], 'touch': {'pct': 58.2, 'day': 5}}
    way = {'target': 10, 'stop': 5, 'most': 20, 'n': 2548, 'hit': 29.9, 'stopped': 67.3, 'neither': 2.8, 'both': 8.1, 'avg': -.24, 'up': 10.2, 'down': -5.2, 'factor': .93, 'win': 31, 'half': 1, 'even': 33.333, 'had': 30.8}
    third = lambda a, b, r: {'from': a, 'to': b, 'n': 850, 'reached': r, 'avg': 1, 'factor': 1.2}        # noqa: E731
    trait = lambda n, u, holds: {'n': n, 'u': u, 'low': third(8, 24.5, 31), 'high': third(40, 71, 12.5), 'gap': -18.5, 'early': -20.1, 'late': -16.2 if holds else 3, 'holds': holds}        # noqa: E731
    answer = {'ask': ASK, 'words': {'conds': [told('c1', 'Hammer')], 'rank': None, 'stocks': []}, 'dates': {}, 'main': 20, 'least': 5, 'from': '2018-01-29', 'to': '2026-12-23', 'signals': 2600, 'stocks': 589, 'of': 862, 'days': 900, 'held': [held], 'years': [], 'newest': [],
              'way': way, 'apart': {'goal': 10, 'days': 20, 'n': 2548, 'reached': 21.4, 'half': '2023-05-02', 'traits': [trait('RSI', '', True), trait('Volume against its 20-day average', '\u00d7', False)]}}
    engine.answers['/v1/said/after'] = (200, answer, {})
    bad, text = call(site, 'test_condition', conditions=[{'i': 'hammer'}], days=[20], least=5, target=10, stop=5, worked=10)
    assert not bad, text
    assert asked(engine, '/v1/said')[0]['body'] == {'conditions': [{'i': 'hammer'}]} and asked(engine, '/v1/said/after')[0]['body'] == {'ask': ASK, 'days': [20], 'least': 5, 'target': 10, 'stop': 5, 'goal': 10}
    assert 'A rise of 5% or more:\nheld | closed up 5% or more % | touched it on the way % | half of those by day | closed down 5% or more %\n20 days | 24.1 | 58.2 | 5 | 35.6' in text
    assert 'Sold at +10% (target) or -5% (stop), whichever came first, else after 20 trading days: 2,548 signals.' in text and '29.9 | 67.3 | 2.8 | -0.24 | +10.20 | -5.20 | 0.93 | 30.8 | 33.33 | 1' in text and 'On 8.1% of them both were reached on one day' in text
    assert 'Worked: up 10% or more after 20 trading days, 21.4% of 2,548 signals.' in text and 'RSI | 8 to 24.5 | 31 | 1.2 | 40 to 71 | 12.5 | 1.2 | -18.50 | -20.10 | -16.20 | yes' in text
    assert '40 to 71\u00d7' in text and '1 of 2 traits hold' in text and 'differ by chance' in text
    engine.answers['/v1/said/after'] = (200, {**answer, 'way': None, 'apart': {**answer['apart'], 'traits': [trait('RSI', '', False)]}}, {})
    none = call(site, 'test_condition', conditions=[{'i': 'hammer'}], worked=10)[1]
    assert 'None of the 1 traits holds in both halves' in none and 'whichever came first' not in none
    # an older list of the tools sends numbers as text; a refusal names the field as it is written here (ERRORS M1597)
    call(site, 'test_condition', conditions=[{'i': 'hammer'}], worked='10', target='7.5', stop='5', **{'from': '2024-01-02'})
    assert asked(engine, '/v1/said/after')[-1]['body'] == {'ask': ASK, 'goal': 10, 'target': 7.5, 'stop': 5, 'from': '2024-01-02'}
    engine.answers['/v1/said/after'] = (400, {'error': {'code': 'INVALID_REQUEST', 'field': 'goal', 'message': 'goal is "x". Write the rise in %.'}}, {})
    bad, text = call(site, 'test_condition', conditions=[{'i': 'hammer'}], worked='x')
    assert bad and text.startswith('worked: worked is "x". Write the rise in %') and 'goal' not in text


def test_the_months_of_the_year_are_told_with_how_many_there_were(site, engine):
    engine.answers['/v1/said'] = (200, {'ask': {**ASK, 'conds': []}, 'by': ['all']}, {})
    words, season = {'conds': [], 'rank': None, 'stocks': []}, {'n': 8, 'up': 3, 'down': 4, 'avg': -0.719, 'median': -0.528, 'best': [5.4641, '2019'], 'worst': [-5.7066, '2020']}
    base = {'ask': {**ASK, 'conds': []}, 'words': words, 'from': '2018-02', 'to': '2026-11', 'of': 271}
    engine.answers['/v1/said/seasons'] = (200, {**base, 'month': 1, 'ihsg': season, 'count': 196, 'stocks': [{'t': 'MEDC', 'name': 'PT Medco', 'sector': 'Energy', 'last': 1110, **season, 'up': 6}]}, {})
    bad, text = call(site, 'seasonality', month=1, order='lowest', rows=1, stocks={'sectors': ['Energy']})
    assert not bad and asked(engine, '/v1/said')[0]['body'] == {'by': ['all'], 'stocks': {'sectors': ['Energy']}} and asked(engine, '/v1/said/seasons')[0]['body'] == {'ask': {**ASK, 'conds': []}, 'rows': 1, 'month': 1, 'order': 'lowest'}
    assert text.startswith('January: every stock') and 'IHSG | the index |  | 3 of 8 | 4 of 8 | -0.72 | -0.53 | +5.46 (2019) | -5.71 (2020)\nMEDC | PT Medco | Energy | 6 of 8 | 4 of 8 | ' in text and '195 more are not shown here' in text
    engine.answers['/v1/said/seasons'] = (200, {**base, 'names': ['ASII', 'BBCA'], 'months': [{'month': 1, 'ihsg': season, 'each': [season, None]}]}, {})
    assert call(site, 'seasonality', stocks={'only': ['BBCA', 'ASII']})[1].endswith('month | IHSG | ASII | BBCA\nJanuary | 3 of 8, -0.72 | 3 of 8, -0.72 | -')
    engine.answers['/v1/said/seasons'] = (200, {**base, 'months': [{'month': 1, 'ihsg': None, 'all': {'n': 299, 'up': 121, 'down': 170, 'avg': 2.5}}]}, {})
    assert call(site, 'seasonality')[1].endswith('month | IHSG | the 271 stocks, every year of each\nJanuary | - | 121 of 299, +2.50')


def test_what_makes_an_answer_untrue_is_left_out_and_named(site, engine):
    """The check of 2026-12-28 (ERRORS M1576 to M1584): a stock without a trade, a price with a split in it, a day that is not there, a shared last place, the type of a broker taken for the kind of an investor."""
    r = json.loads(json.dumps(SCREEN))
    r['answer'] |= {'aside': [{'t': 'GAMA', 'why': 'trade', 'day': '2023-06-27'}, {'t': 'PRDA', 'why': 'price', 'day': '2026-12-18'}], 'rank': {'v': 90, 'of': 23, 'tied': 18}}
    r['answer']['rows'][0]['note'] = 'Last traded 2026-12-22'
    r['dates']['candles'] = {'monthly': {'from': '2026-12-01', 'to': '2026-12-23', 'sessions': 17}}
    engine.answers['/v1/said'], engine.answers['/v1/said/screen'] = (200, {'ask': ASK}, {}), (200, r, {})
    text = call(site, 'screen', conditions=[{}], as_of='2027-01-05')[1]
    assert text.startswith('There is no 2027-01-05 here yet: the newest day is 2026-12-23, and this is of that day.\nScreen: ') and 'The newest monthly candle holds 17 trading days, 2026-12-01 to 2026-12-23.' in text
    assert text.endswith('Left out, though the figure they have would match: no trade on 2026-12-23: GAMA (last 2023-06-27); the price is not adjusted for a split, bonus or rights issue: PRDA (2026-12-18).')
    assert '18 stocks have the very figure of the last one' in text and '| note\n' in text and '| Last traded 2026-12-22' in text
    # of groups all that are left out are counted, the first few named
    engine.answers['/v1/said'] = (200, {'ask': ASK, 'by': ['investor']}, {})
    engine.answers['/v1/said/groups'] = groups(by=['investor'], cols=[{'text': 'Net buying', 'unit': 'Rp B'}], rows=[{'name': 'Foreign via retail brokers', 'of': 1, 'stocks': 1, 'v': [890.9]}], aside=[{'t': f'S{k:03}', 'why': 'trade', 'day': '2026-12-22'} for k in range(9)])
    text = call(site, 'compare_groups', by=['investor'])[1]
    assert 'Investors are told by the type of broker they trade through' in text and text.endswith('Left out: no trade on 2026-12-23: S000 (last 2026-12-22), S001 (last 2026-12-22), S002 (last 2026-12-22), S003 (last 2026-12-22) and 5 more.')
    # IHSG is no stock of the form: its months are asked for by themselves
    s = {'n': 9, 'up': 2, 'down': 6, 'avg': -2.4, 'median': -2, 'best': [3, '2019'], 'worst': [-9, '2020']}
    engine.answers['/v1/said/seasons'] = (200, {'index': 1, 'ask': {**ASK, 'conds': []}, 'words': {'conds': [], 'rank': None, 'stocks': []}, 'from': '2018-02', 'to': '2026-11', 'of': 0, 'months': [{'month': 9, 'ihsg': s}]}, {})
    text = call(site, 'seasonality', stocks={'only': ['IHSG']})[1]
    assert asked(engine, '/v1/said')[-1]['body'] == {'by': ['all']} and asked(engine, '/v1/said/seasons')[-1]['body']['index'] is True
    assert text.startswith('The months of the year: IHSG') and text.endswith('September | 2 of 9 | 6 of 9 | -2.40 | -2.00 | +3.00 (2019) | -9.00 (2020)')


def test_a_refusal_says_where_and_how_to_go_on(site, engine):
    assert call(site, 'when_did_it_pass', conditions=[{'i': 'I13', 'op': 'below'}]) == (True, "stock is missing. The stock's code, for example BBCA")
    assert call(site, 'find_indicators', q='rsi') == (True, "There is no 'q' here. It takes words.") and call(site, 'screen', rows=101)[1] == 'rows is a whole number, 1 to 100.'
    assert 'There are: how_to_ask' in call(site, 'buy')[1]
    engine.answers['/v1/said'] = (400, {'error': {'code': 'INVALID_SCREEN', 'field': 'conditions[0].i', 'message': 'There is no indicator "RSI". For "RSI" there is: I13 RSI.'}}, {})
    assert call(site, 'screen', conditions=[{'i': 'RSI', 'op': 'below'}]) == (True, 'conditions[0].i: There is no indicator "RSI". For "RSI" there is: I13 RSI.')
    # the service gone: the tools are named all the same, a call says so
    for path in ('/v1/said', '/v1/said/form'):
        engine.answers[path] = (500, {}, {})

    async def run():
        async with desk(site) as c:
            return len((await c.list_tools()).tools)
    assert asyncio.run(run()) == len(connector.TOOLS) and call(site, 'screen', conditions=[]) == (True, 'The Screener cannot be reached. Try again in a minute.')


@pytest.fixture
def runner():
    with asyncio.Runner() as r:
        yield r


def test_an_account_that_is_not_the_admin_is_held_to_its_plan(settings, engine, runner):
    """What more accounts will need: the same rights as on the pages, by the account the key stands for."""
    class Auth:
        def configured_owner(self):
            return 'u_x'

        def owner_principal(self, owner):
            assert owner == 'u_x'
            return self.p
    auth, caps = Auth(), {'ai_screener.view', 'screener2.view', 'screener2.change_filters'}
    c = connector.Connector(dataclasses.replace(with_service(settings, engine), screener_connector_key=KEY), Screener2(with_service(settings, engine)), auth)

    def plan(held, **limits):
        auth.p = Principal(1, 'u_x', 'x', 'user', 'paid', 'active', None, True, frozenset(held), {f'screener2.{k}': v for k, v in limits.items()}, grants={k: True for k in held}, kinds={k: 'flag' for k in held})

    async def use(name, **given):
        token = connector.owner_of_request.set('u_x')
        try:
            return await c.tool(await c.reader(), name, given)
        finally:
            connector.owner_of_request.reset(token)
    plan(set())
    with pytest.raises(Refusal, match='CAPABILITY_REQUIRED'):
        runner.run(use('list_names'))
    plan(caps, rows=1)
    text = runner.run(use('screen', conditions=[{}]))
    # the plan's number of stocks, the largest first, as the page cuts them
    assert 'AAAA' in text and 'BBBB' not in text and '3 of 862 stocks match' in text and '2 more are not shown here; narrow' in text
    plan(caps, conditions=1)
    with pytest.raises(Refusal, match='LIMIT_REACHED'):
        runner.run(use('screen', conditions=[{}]))
    # an indicator the plan's list does not hold: not found, not asked with, not as a figure either
    plan(caps)
    assert 'secret' not in runner.run(use('find_indicators', words='rsi')) and 'I13' in runner.run(use('find_indicators', words='rsi'))
    engine.answers['/v1/said'] = (200, {'ask': ASK, 'figures': [{**FIGURE, 'i': 'secret'}]}, {})
    with pytest.raises(Screener2Error) as e:
        runner.run(use('screen', conditions=[{}]))
    assert e.value.error['field'] == 'figures[0]'
    with pytest.raises(Refusal, match='CAPABILITY_REQUIRED'):
        runner.run(use('look_at_stock', stock='AAAA'))
    # what looks at the whole market, or is work for the engine, is nobody's but the admin's until a plan says how much
    engine.answers['/v1/said'] = (200, {'ask': ASK, 'by': ['all']}, {})
    for name, given in (('test_condition', {'conditions': [{}]}), ('seasonality', {}), ('whats_unusual', {}), ('compare_groups', {'by': ['all']})):
        with pytest.raises(Refusal, match='CAPABILITY_REQUIRED'):
            runner.run(use(name, **given))
    assert not asked(engine, '/v1/said/after') and not asked(engine, '/v1/said/seasons')


def test_one_side_of_a_stock_and_never_who_bought_most(site, engine):
    """UD1011: levels, what moved with it and both sides, as the AI Screener tells them; its brokers are its page's alone."""
    engine.answers['/v1/said'] = (200, {'ask': {'conds': [], 'uni': {}}, 'stock': 'BREN'}, {})
    base = {'t': 'BREN', 'name': 'PT Barito', 'last': 1030, 'says': {'id': 'x', 'en': 'BREN <b>has fallen through its support</b> at 1,080.'}, 'note': 'Levels of the past.'}
    facts = {'levels': {**base, 'part': 'levels', 'range': {'rp': 44, 'pct': 4.2}, 'chart': {'c': [987654]}, 'levels': [{'n': 'Support', 'v': 1080, 'off': 4.9, 'k': 'sup', 'broken': 1}, {'n': 'Last price', 'v': 1030, 'off': None, 'k': 'last'}]},
             'why': {**base, 'part': 'why', 'same': [{'n': 'IHSG', 'small': '', 'v': .1}, {'n': 'Energy', 'small': '5 of 9 fell', 'v': -.4}], 'own': [{'n': 'Foreigners', 'small': '17th day of selling', 'text': '\u2212Rp 159.9B', 'word': 'Selling', 'tone': -2}]},
             'sides': {**base, 'part': 'sides', 'sides': [{'n': 'Trend', 'at': 0, 'word': 'Down', 'tone': -2, 'text': '-2.6% vs 200-day'}, {'n': 'Foreign flow', 'at': None, 'word': 'No data', 'tone': 0, 'text': ''}]}}
    lines = {'levels': ('Support (broken) | 1,080 | ', 'Usual range of one of these candles (ATR): Rp 44, 4.2% of the price.'), 'why': ('Energy (5 of 9 fell) | -0.40', 'Foreigners (17th day of selling) | \u2212Rp 159.9B | Selling'), 'sides': ('Trend | 1 | Down | -2.6% vs 200-day', 'Foreign flow | - | No data')}
    for side, f in facts.items():
        engine.answers['/v1/ask/again'] = (200, {'answers': [{'kind': 'stock', 'stock': 'BREN', 'part': side, 'facts': f, 'dates': {'price': '2026-12-23', 'broker': '2026-12-23', 'patterns': {}}}]}, {})
        bad, text = call(site, 'look_at_stock', stock='BREN', side=side)
        assert not bad and text.startswith('BREN has fallen through its support at 1,080.') and all(x in text for x in lines[side]) and 'Levels of the past.' in text and '987654' not in text, text
        assert asked(engine, '/v1/ask/again')[-1]['body'] == {'turns': [{'kind': 'stock', 'stock': 'BREN', 'part': side}]} and asked(engine, '/v1/said')[-1]['body'] == {'stock': 'BREN'}
    # on other candles: the levels alone (M1598)
    engine.answers['/v1/ask/again'] = (200, {'answers': [{'kind': 'stock', 'stock': 'BREN', 'part': 'levels', 'over': '1h', 'facts': facts['levels'], 'dates': {'price': '2026-12-23', 'broker': '2026-12-23', 'patterns': {}}}]}, {})
    assert not call(site, 'look_at_stock', stock='BREN', side='levels', candles='1h')[0] and asked(engine, '/v1/ask/again')[-1]['body'] == {'turns': [{'kind': 'stock', 'stock': 'BREN', 'part': 'levels', 'over': '1h'}]} and asked(engine, '/v1/said')[-1]['body'] == {'stock': 'BREN'}
    assert not call(site, 'look_at_stock', stock='BREN', side='levels', candles='daily')[0] and 'over' not in asked(engine, '/v1/ask/again')[-1]['body']['turns'][0]
    n = len(asked(engine, '/v1/ask/again'))
    for extra in ({'side': 'levels', 'candles': '5m'}, {'side': 'why', 'candles': '1h'}, {'candles': '1h'}):
        bad, text = call(site, 'look_at_stock', stock='BREN', **extra)
        assert bad and 'It is one of daily, 4h, 1h, 15m, weekly, monthly, and goes with side levels alone' in text
    for side in ('brokers', 'gossip', ['levels']):
        bad, text = call(site, 'look_at_stock', stock='BREN', side=side)
        assert bad and 'is the tool top_brokers' in text
    assert len(asked(engine, '/v1/ask/again')) == n


def test_what_the_ai_screener_can_answer_the_connector_can(settings):
    """The user 2026-12-28: "connector ini harus berubah selaras dengan kemampuan AI kita di new screener menjawab". Red: the AI Screener has a kind of answer without a tool here: add it to TOOLS."""
    said, server = (SOURCE / 'said.ts').read_text(), (SOURCE / 'server.ts').read_text()
    answers = re.search(r'export const ANSWERS[^=]*= \{(.+?)\};', said).group(1)
    routes = set(re.findall(r"'(/v1/[a-z/]+)'", answers))
    used = {t[5] for t in connector.TOOLS.values()}
    assert len(routes) == 7 and routes <= used and all(f"{path}'" in server for path in used)
    # one side of a stock: each is told here, but for who bought most (the user: "Saya tidak mau data raw broker summary bisa ditarik melalui konektor")
    parts = re.findall(r"'(\w+)'", re.search(r'export const PARTS = \[(.+?)\]', (SOURCE / 'facts.ts').read_text()).group(1))
    assert set(parts) - {'all', *connector.SIDES} == {'brokers'} and set(connector.SIDES) <= set(parts)
    # an answer that is a table (UD989 phase 2): each of its shapes is a tool's answer too; a new shape is added here with its tool
    shapes = re.findall(r"'(\w+)'", re.search(r'export const SHAPES = \[(.+?)\]', (SOURCE / 'chat.ts').read_text()).group(1))
    # figures side by side (UD1013) are here the figures of a screen; the average prices of brokers that shape has besides are not given out (screener-table tests/figures.test.ts)
    of = {'groups': '/v1/said/groups', 'time': '/v1/figures', 'figures': '/v1/figures', 'months': '/v1/said/seasons', 'unusual': '/v1/said/unusual'}
    source = Path(connector.__file__).read_text()                 # `screen` asks for the figures of days, weeks and months beside its own route
    assert set(shapes) == set(of) and all(f"'{path}'" in source and f"{path}'" in server for path in of.values())
    assert connector.MOST_ROWS == int(re.search(r'MOST_STOCKS = (\d+)', said).group(1))


def test_without_a_key_there_is_no_such_address_and_a_weak_key_is_refused(settings, store, engine):
    from fastapi.testclient import TestClient
    with TestClient(create_app(with_service(settings, engine), store, FakeOrc())) as c:
        assert c.post(connector.PATH, headers={'Authorization': f'Bearer {KEY}'}).status_code == 403          # as any address a page of this site did not send from
        assert c.post(connector.PATH, headers={'Authorization': f'Bearer {KEY}', 'Origin': settings.origin}).status_code in (404, 405)
    for bad in ({'screener_connector_key': 'short'}, {'screener_connector_key': KEY, 'screener_table_url': '', 'screener_table_key': ''}):
        with pytest.raises(ValueError, match='SCREENER_CONNECTOR_KEY'):
            dataclasses.replace(with_service(settings, engine), **bad).validate()


def test_figures_are_told_as_people_write_them_and_what_is_not_there_is_said(site, engine):
    """The audit of 2026-12-29: figures in powers of ten, empty parts written as None, a count of days that do not exist, a call that failed without a word."""
    assert [connector.number(x) for x in (None, float('nan'), -9.32e-14, 6.001e-06, -0.00001234, 0.5, 1250, -4)] == ['', '', '0', '0.000006', '-0.0000123', '0.5', '1,250', '-4']
    day = {'price': '2026-12-23', 'broker': '2026-12-22', 'patterns': {}, 'flow': False}
    about = {'t': 'AAAA', 'name': 'PT A', 'sector': None, 'industry': None, 'last': 100, 'chg': 0, 'd5': 0, 'adv': 0, 'cap': None, 'note': 'Last traded 2023-06-27', 'of': 9, 'filters': [], 'near': [], 'patterns': [], 'signals': [], 'edges': []}
    text = connector.one_stock(about, day)
    assert 'None' not in text and text.startswith('AAAA, PT A: Rp 100') and 'Everything below is of that day' in text
    found = {'ask': ASK, 'words': SCREEN['words'], 'dates': day, 'found': {'t': 'AAAA', 'name': 'PT A', 'days': [], 'of': 0, 'from': None, 'to': None}}
    assert 'no figure of this on any of the newest days' in connector.on_days(found, 25) and 'None' not in connector.on_days(found, 25)
    ranked = {**SCREEN, 'ask': {**ASK, 'conds': [], 'rank': None}, 'words': {'conds': [], 'rank': None, 'stocks': []}, 'answer': {**SCREEN['answer'], 'rank': {'v': 1, 'of': 290}, 'blank': 7}}
    text = connector.screened(ranked, 25, {}, {'of': [], 'rows': {}})
    assert 'The first 3 of the 290 stocks ranked.' in text and '7 stocks have no figure here' in text
    # a field of a kind nobody foresaw is answered in words, never with a bare error
    bad, text = call(site, 'list_names', kind=['sectors'])
    assert bad and text.startswith("kind is \"['sectors']\"")
    bad, text = call(site, 'screen', stock='AAAA', conditions=[{'i': 'I13', 'op': 'below', 'v': 40}])
    assert bad and 'write "stocks": {"only": ["AAAA"]}' in text and not asked(engine, '/v1/said')
    engine.answers['/v1/said'] = (200, {'unexpected': 1}, {})
    bad, text = call(site, 'screen', conditions=[])
    assert bad and text.startswith('This call could not be worked out')


def test_the_index_beside_stocks_in_seasonality_and_the_last_form_while_the_service_is_away(site, engine):
    engine.answers['/v1/said'] = (200, {'ask': ASK}, {})
    engine.answers['/v1/said/seasons'] = (503, {'error': {'code': 'BUSY', 'message': 'x'}}, {})
    call(site, 'seasonality', stocks={'only': ['BBCA', 'ihsg']})
    assert asked(engine, '/v1/said')[-1]['body']['stocks'] == {'only': ['BBCA']}


def test_a_broker_of_one_day_is_told_by_names_and_that_is_said(site, engine):
    """UD1020 (the user 2026-12-29: "No 1 OK dengan propose"): the service leaves the figures out; here it is said why the cells are empty."""
    kept = engine.answers['/v1/said/screen'][1]
    rows = [{**r, 'cells': {k: {'ok': True, 'v': None, 'ago': None, 'na': 1} for k in r['cells']}} for r in kept['answer']['rows'][:2]]
    engine.answers['/v1/said/screen'] = (200, {**kept, 'answer': {**kept['answer'], 'rows': rows}, 'brief': {'names': 10, 'days': 5}}, {})
    bad, text = call(site, 'screen', conditions=[{'i': 'I13', 'op': 'below', 'v': 40}])
    assert not bad and 'the names of at most 10 stocks are told here, without the figure' in text and 'window of 5 days or more' in text


def test_broker_figures_beside_a_screen_say_their_last_day_and_a_stock_with_an_older_one(site, engine):
    """ERRORS M1684: "Broker figures end on" stood only where a condition read them, and VOKS, which had not traded for 18 days, was told as of the others' day."""
    kept, more = engine.answers['/v1/said/screen'][1], {'of': [{'text': 'Net buying, % of value (Foreign, 5 days)', 'unit': '%'}], 'rows': {t: [1.5] for t in ('AAAA', 'BBBB', 'CCCC')}}
    engine.answers.update({'/v1/said': (200, {'ask': ASK, 'figures': [FIGURE]}, {}), '/v1/figures': (200, more, {})})
    rows = [{**kept['answer']['rows'][0], 'late': {'broker': '2020-01-02'}}, *kept['answer']['rows'][1:2]]
    engine.answers['/v1/said/screen'] = (200, {**kept, 'answer': {**kept['answer'], 'rows': rows}, 'dates': {**kept['dates'], 'flow': False, 'broker': '2020-01-03'}}, {})
    form = {'conditions': [{'i': 'I13', 'op': 'below', 'v': 40}], 'figures': [{'i': 'FL11'}]}
    bad, text = call(site, 'screen', **form)
    assert not bad and 'Broker figures end on' not in text and 'older last day' not in text
    engine.answers['/v1/figures'] = (200, {**more, 'flow': 1}, {})
    bad, text = call(site, 'screen', **form)
    assert not bad and 'Broker figures end on 2020-01-03' in text and f"older last day of broker figures: {rows[0]['t']} (2020-01-02)." in text
