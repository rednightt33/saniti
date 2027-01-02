"""The gateway from outside, through the library Claude's side speaks too: both forms of the protocol, two traders, a real database."""
import json
import re
from datetime import datetime, timezone
import asyncio
import contextlib
import time

import httpx
import httpx2
import psycopg
from psycopg.rows import dict_row
from psycopg.types.json import Jsonb
import pytest
from mcp import Client
from mcp.client.streamable_http import streamable_http_client

from conftest import KEYS

BTC = 'CRYPTO:BTC'
IDEA = dict(hypothesis='A crowd of longs at a loss sells into weakness.', rules='Go short at the next open when rsi closes below 40; out after 12 candles.', tickers=[BTC], timeframe='1h', indicators=['rsi', 'macd'])
def one(ticker, trades=5, won=60, net=.3, **more):
    w = won / 100                                           # an average win and loss that give that average
    row = {**dict(ticker=ticker, trades=trades, **(dict(win_rate_pct=won, average_net_pct=net, average_win_pct=round((net + 3 * (1 - w)) / w, 4) if w else None, average_loss_pct=-3 if w < 1 else None) if trades else {})), **more}
    # the same in R, at a stop that loses 2%; an interval nobody gave reaches far below 0
    half = lambda k, other=None: round(row[k] / 2, 6) if row.get(k) is not None else other      # noqa: E731
    return {**(dict(average_r=half('average_net_pct'), ci_low_r=half('ci_low_pct', net / 2 - 9) if trades >= 5 else None, without_signal_r=half('without_signal_pct')) if trades else {}), **row}


def results(*coins, rule='A'):
    return [dict(rule=rule, coins=list(coins))]


WHY = 'Selling pressure is fading while funding is negative; wrong if 98 breaks.'
WEIGHED = dict(by='myself', cases_needed=20, why='The results swing widely from case to case.', tried=3, verdict='Worth the least risk: it held on both coins.')
MADE = [24, 33.33, 3.49, -1.87, -.09, -1.2, 1.1, .93]      # what EDGE counted: trades, won, average win and loss, a trade, its 95% interval, profit factor
FIGURES = dict(coins={t: dict(since=1, all=MADE, r=[-.11, -.55, .33], after=[0] + [None] * 7) for t in (BTC, 'CRYPTO:HYPE')}, all=MADE, r=[-.11, -.55, .33], after=[0] + [None] * 7, picked=1, since=1)


def point(database, trader, side='long', stop=1, target=3, hold=168, figures=FIGURES, conditions=None, **more):
    """a point EDGE has counted, as the engine leaves one (tests/test_engine.py) -> its number. At a price of 100 and an ATR of 2 its stop is 98 and its target 106"""
    e = {'side': side, 'timeframe': '1h', 'coins': None, 'conditions': conditions or [dict(indicator='rsi', output='rsi', compare='value', op='above', level=50)], 'stop_atr': stop, 'target_atr': target, **more}
    with psycopg.connect(database['owner'], autocommit=True) as c:
        return c.execute('INSERT INTO ai_trader.point (trader, ticker, entry, hold_hours, tried_at, counted_at, figures) VALUES (%s, %s, %s, %s, now(), now(), %s) RETURNING point_id', (trader, BTC, json.dumps(e), hold, figures and json.dumps(figures))).fetchone()[0]


def opens(database, trader, **given):
    """what an entry of its own gives, on a point of the same trader"""
    of = {k: given.pop(k) for k in ('side', 'stop', 'target', 'hold', 'conditions', 'enter', 'target_at') if k in given}
    return dict(trader=trader, action='open', reasons=WHY, weighed=WEIGHED, confirmed_by=[dict(indicator='rsi', timeframe='1h')], point=point(database, trader, **of), **given)


def counted(database, trader, name):
    """EDGE has counted the newest version of a strategy: it may be launched"""
    with psycopg.connect(database['owner'], autocommit=True) as c:
        c.execute("INSERT INTO ai_trader.replay (strategy_id, tried_at, counted_at, figures) SELECT strategy_id, now(), now(), %s FROM ai_trader.strategy WHERE trader = %s AND name = %s ORDER BY version DESC LIMIT 1 ON CONFLICT DO NOTHING", (json.dumps(FIGURES), trader, name))
    return dict(launch=True, weighed=WEIGHED)


@contextlib.asynccontextmanager
async def desk(url, trader='claude-1', mode='auto'):
    async with httpx2.AsyncClient(headers={'Authorization': f'Bearer {KEYS[trader]}'}, timeout=20) as http:
        async with Client(streamable_http_client(f'{url}/mcp', http_client=http), mode=mode) as c:
            yield c


def call(url, tool, /, trader='claude-1', mode='auto', **given):
    given = given if tool.startswith(('read_', 'list_')) else {'call': 0, **given}      # what writes says which call it is; nobody was called: 0

    async def run():
        async with desk(url, trader, mode) as c:
            r = await c.call_tool(tool, given)
            return bool(r.is_error), r.content[0].text
    return asyncio.run(run())


def says(url, tool, /, **given):
    bad, text = call(url, tool, **given)
    assert not bad, text
    return text


def refuses(url, tool, said, /, **given):
    bad, text = call(url, tool, **given)
    assert bad and said in text, text
    return text


def rows(database, statement):
    with psycopg.connect(database['owner']) as c:
        return c.execute(statement).fetchall()


@pytest.mark.parametrize('mode', ['legacy', 'auto'])
def test_the_tools_say_what_they_do(gateway, mode):
    async def run():
        async with desk(gateway, mode=mode) as c:
            return (await c.list_tools()).tools, c.instructions
    tools, words = asyncio.run(run())
    assert 'You remember nothing' in words
    # the words told what a launch refuses since 2026-12-31 (the user: "Boleh.")
    assert 'untested one may be launched' not in words and 'EDGE refuses it where none does: save it with launch false' in words
    reads = {t.name for t in tools if t.annotations.read_only_hint}
    assert reads == {'read_market', 'read_unusual', 'read_sheet', 'list_indicators', 'read_recent', 'read_journal', 'read_account', 'read_cases'} and len(tools) == 20
    for t in tools:
        assert t.title and t.description and len(t.name) <= 64 and t.annotations.destructive_hint is not True
        assert 'trader' not in t.input_schema['properties'], 'who writes comes from the key'


def test_nothing_is_answered_without_a_key(gateway, database):
    before = rows(database, 'SELECT count(*) FROM ai_trader.call')
    ask = {'jsonrpc': '2.0', 'id': 1, 'method': 'tools/list', 'params': {}}
    for h in ({}, {'Authorization': 'Bearer nope'}, {'Authorization': 'Bearer ' + 'w' * 32}):
        for r in (httpx.post(f'{gateway}/mcp', json=ask, headers=h), httpx.get(f'{gateway}/data/history.csv?experiment=1&ticker={BTC}', headers=h), httpx.get(f'{gateway}/docs', headers=h)):
            assert r.status_code == 401 and 'tools' not in r.text
    h = httpx.get(f'{gateway}/health')
    assert h.status_code == 200 and h.json() == {'ok': True} and rows(database, 'SELECT count(*) FROM ai_trader.call') == before
    assert httpx.post(f'{gateway}/mcp', content=b'x' * 300_000, headers={'Authorization': f'Bearer {KEYS["claude-1"]}', 'content-type': 'application/json', 'accept': 'application/json, text/event-stream'}).status_code == 413


def test_a_key_in_the_connector_of_another_is_refused(gateway, database):
    """one address per connector (Claude refuses a second one with the same, 2026-12-28), so the address names its AI"""
    ask = lambda n, key: httpx.post(f'{gateway}/mcp?trader={n}', json={'jsonrpc': '2.0', 'id': 1, 'method': 'tools/list', 'params': {}}, headers={'Authorization': f'Bearer {KEYS[key]}', 'accept': 'application/json, text/event-stream'})      # noqa: E731
    assert ask('claude-2', 'claude-2').status_code == 200 and ask('claude-1', 'claude-1').status_code == 200
    wrong = ask('claude-2', 'claude-1')
    assert wrong.status_code == 403 and 'Put the key of claude-2' in wrong.text and not any(k in wrong.text for k in KEYS.values())


@pytest.mark.parametrize('mode', ['legacy', 'auto'])
def test_reading(gateway, fake, mode):
    assert 'All coins' in says(gateway, 'read_market', mode=mode)
    assert '1h,4h' in says(gateway, 'read_sheet', ticker=BTC, timeframes=['1h', '4h', '1h'], mode=mode)
    all_, one, futures = (says(gateway, 'list_indicators', mode=mode, **k) for k in ({}, {'indicator': 'supertrend'}, {'family': 'Contract'}))
    assert 'What CVD Futures is.\nHigh: much. Low: little.\nCounted from: futures taker flow.' in futures and 'deviations and percentile of its last 300' in futures and 'draws a line on delta at 2 standard deviations' in futures
    assert '- futures taker flow: Absorption Bubbles, CVD Futures' in futures and 'one piece of evidence' in futures and 'SUPERTREND' not in futures
    assert 'macd (MACD): macd, signal' in all_ and 'dv_bubbles' not in all_ and 'direction: Direction (state). 1 up trend' in one
    text = says(gateway, 'read_recent', ticker=BTC, timeframe='5m', indicators=['rsi', 'macd'], candles=3, mode=mode).splitlines()
    assert text[1] == 'time UTC,open,high,low,close,rsi.rsi,macd.macd,macd.signal' and len(text) == 4 and text[2].endswith(',1,3,0.5,2,,,') and text[3].endswith(',2,4,1,3,5.5,5.5,5.5'), 'a stop and a target are met by the high and the low'
    assert 'dv_ls_top.top is not in it' in says(gateway, 'read_recent', ticker=BTC, timeframe='1h', indicators=['dv_ls_top'], mode=mode).splitlines()[0]
    assert len(says(gateway, 'read_recent', ticker=BTC, timeframe='5m', candles=2, mode=mode).splitlines()[1].split(',')) == 5


def test_a_wrong_question_is_answered_with_what_is_right(gateway, fake):
    refuses(gateway, 'read_sheet', '5m, 15m, 1h', ticker=BTC, timeframes=['2h'])
    refuses(gateway, 'read_sheet', 'Held: CRYPTO:BTC', ticker='CRYPTO:NO', timeframes=['1h'])
    refuses(gateway, 'read_sheet', 'at most 3', ticker=BTC, timeframes=['5m', '15m', '1h', '4h'])
    refuses(gateway, 'list_indicators', 'Known: Momentum, Contract', family='Futures')
    refuses(gateway, 'read_recent', 'list_indicators', ticker=BTC, timeframe='1h', indicators=['nope'])
    fake.long = True
    try:
        refuses(gateway, 'read_sheet', 'Ask for less', ticker=BTC, timeframes=['1h'])
    finally:
        fake.long = False
    fake.down = True
    try:
        refuses(gateway, 'read_market', 'decide nothing on old figures')
        assert 'You have no account yet' in says(gateway, 'read_account'), 'the account is read without the indicators'
    finally:
        fake.down = False


def fetch(text, n=0):
    """what the shell of a session does with an address it was given: no key goes with it"""
    return re.findall(r"https?://[^\s']+", text)[n]


def data(url, n, ticker=BTC, trader='claude-1'):
    return httpx.get(f'{url}/data/history.csv', params={'experiment': n, 'ticker': ticker}, headers={'Authorization': f'Bearer {KEYS[trader]}'})


def test_past_data_only_for_an_open_experiment_of_ones_own(gateway, database, fake):
    text = says(gateway, 'register_experiment', **IDEA)
    n = int(text.split()[1])
    assert f', {BTC}, 1h)' in says(gateway, 'read_journal')
    assert re.search(re.escape(f'{gateway}/data/history.csv?experiment={n}&ticker={BTC}&by=claude-1&until=') + r'\d+&sig=[\w-]{43} \(2,160 candles, 90 days\)', text) and 'day after its candle' not in text
    assert httpx.get(fetch(text)).text == data(gateway, n).text, 'the address alone is enough'
    assert 'dv_ls_top.top is not in it: it is known a day after its candle' in says(gateway, 'register_experiment', trader='claude-2', **{**IDEA, 'indicators': ['dv_ls_top', 'rsi'], 'tickers': ['CRYPTO:HYPE']})
    r = data(gateway, n)
    link = fetch(text)
    assert r.status_code == 200 and r.headers['content-type'].startswith('text/csv')
    assert r.text.splitlines() == ['time,open,high,low,close,volume,atr.atr,rsi.rsi,macd.macd,macd.signal', '2026-12-27T19:35:00Z,1,3,0.5,2,10,,,,', '2026-12-27T19:40:00Z,2,4,1,3,0,5.5,5.5,5.5,5.5'], 'the ATR is always there: stops are laid in it'
    packed = httpx.get(link, headers={'accept-encoding': 'identity'})
    assert r.headers['content-encoding'] == 'gzip' and 'content-encoding' not in packed.headers and packed.text == r.text, 'compressed for one that reads it, plain for one that does not'
    fake.busy = True
    try:
        assert data(gateway, n).status_code == 503 and 'Try again in a minute' in data(gateway, n).text
    finally:
        fake.busy = False
    # a coin is one of the list, not a piece of its text (found by eye, 2026-12-28: the list came as one string)
    assert data(gateway, n, 'CRYPTO:BT').status_code == 422 and data(gateway, n, 'CRYPTO:HYPE').status_code == 422 and data(gateway, n, trader='claude-2').status_code == 422 and data(gateway, n + 1000).status_code == 422 and data(gateway, "1' or 1=1").status_code == 422
    refuses(gateway, 'finish_experiment', 'no experiment', trader='claude-2', experiment_id=n, results=results(one(BTC)), note='It is not mine at all to finish.')
    end = dict(experiment_id=n, results=results(one(BTC, 41, 43.9, -.12)), note='No better than going in at random hours.')
    says(gateway, 'finish_experiment', **end)
    refuses(gateway, 'finish_experiment', 'has a result already', **end)
    assert data(gateway, n).status_code == 422 and httpx.get(link).status_code == 422
    asked = rows(database, "SELECT ok, characters > 0 FROM ai_trader.call WHERE name = 'history.csv' AND trader LIKE 'claude-%' ORDER BY call_id")
    assert asked == [(True, True)] * 4 + [(False, False)] * 9


def test_the_past_goes_back_as_far_as_the_owner_of_the_address_asks(gateway, database, fake):
    """the owner 2026-12-30: "yang ada di database harus ada juga di AI", price and futures together: the older files by a day written behind the address"""
    begin = 1578441600                                          # 2020-01-08
    fake.reach = {'from': begin, 'begins': {'c': begin, 'oi': begin + 230 * 86400, 'ls': begin + 3 * 86400}}
    try:
        text = says(gateway, 'register_experiment', **IDEA)
    finally:
        fake.reach = None
    # a contract younger than the coin: a day behind the address gives nothing more there, and from when its figures are there is said (claude-1, 2026-12-30)
    fake.reach = {'from': int(time.time()) - 2160 * 3600, 'begins': {'c': 1798000000, 'oi': 1798000000}}
    try:
        young = says(gateway, 'register_experiment', **IDEA)
    finally:
        fake.reach = None
    assert '(2,160 candles, 90 days; its futures figures from 2026-12-23)' in young and '&from=' not in young
    line = next(x for x in text.split('\n') if 'history.csv' in x)
    assert re.search(r'\(2,160 candles, 90 days; from 2020-01-08: [\d,]+ candles, open interest from 2020-08-25\)$', line) and 'put &from=2022-01-01 behind an address' in text
    link = fetch(text)
    asked = lambda: [q for path, q in fake.asked if path == '/v1/past'][-1]  # noqa: E731
    assert httpx.get(link).status_code == 200 and not {'since', 'until'} & set(asked())
    assert httpx.get(link + '&from=2020-01-08').status_code == 200 and asked()['since'] == '2020-01-08' and 'until' not in asked()
    # the 5 minutes a count follows trades on: from where that count begins to read them, unless a day is named (ERRORS M2069: they began a month back, the count's a year)
    assert httpx.get(link + '&fine=1').status_code == 200 and (asked()['tf'], asked()['since']) == ('5m', 'count') and 'until' not in asked()
    assert httpx.get(link + '&fine=1&from=2021-01-01&to=2021-12-31').status_code == 200 and (asked()['tf'], asked()['since'], asked()['until']) == ('5m', '2021-01-01', '2021-12-31')
    assert httpx.get(link + '&from=2021-01-01&to=2021-12-31').status_code == 200 and (asked()['since'], asked()['until']) == ('2021-01-01', '2021-12-31')
    for wrong in ('&from=2020', '&from=2020-13-01', '&to=yesterday'):
        assert httpx.get(link + wrong).status_code == 422 and 'is a day' in httpx.get(link + wrong).text
    from app.links import Links
    whose, query = Links([('claude-1', KEYS['claude-1'])]), link.split('?')[1]
    assert whose.trader('GET', '/data/history.csv', query + '&from=2020-01-08') == 'claude-1'
    assert [whose.trader('GET', '/data/history.csv', query + x) for x in ('&from=2020-01-08&experiment=1', '&ticker=CRYPTO:HYPE', '&x=1', '&from=2020-01-08&from=2021-01-08')] == [None] * 4, 'nothing else may be changed'
    assert rows(database, "SELECT asked->>'from', asked->>'to' FROM ai_trader.call WHERE name = 'history.csv' AND ok AND asked ? 'to' ORDER BY call_id DESC LIMIT 1") == [('2021-01-01', '2021-12-31')]
    assert '; from ' not in says(gateway, 'register_experiment', **IDEA), 'where nothing further back is published nothing is said'
    # from when on it was given the past, for EDGE's own count of the same dates (replayed.py): the usual one, from a day, and from where there is something at all
    fake.reach = {'from': begin, 'begins': {}}
    try:
        for q in ('', '&from=2021-01-01&to=2021-12-31', '&from=2019-01-01'):
            assert httpx.get(link + q).status_code == 200
    finally:
        fake.reach = None
    assert rows(database, "SELECT (asked->>'begins')::float FROM ai_trader.call WHERE name = 'history.csv' AND ok ORDER BY call_id DESC LIMIT 3") == [(begin,), (1609459200,), (1790600400,)]


def test_the_journal_says_what_edge_counted_beside_its_own_test(gateway, database):
    """the user 2026-12-30: "AI juga bisa melihat hasil hitungan edge. Kemudian kalau ada anomali kan dia bisa share di error handoff-nya"; and 2027-01-02, which of the two a launch goes by: "bisa diproceed kalau menurut statistik edge sudah pass" """
    import psycopg
    from psycopg.types.json import Jsonb
    from app.replayed import HEAD
    rule = {'side': 'long', 'timeframe': '1h', 'coins': [BTC], 'stop_atr': 2, 'target_atr': 3, 'conditions': [{'indicator': 'rsi', 'output': 'rsi', 'compare': 'value', 'op': 'above', 'level': 50}]}
    with psycopg.connect(database['owner'], autocommit=True) as c:
        ids = [c.execute("INSERT INTO ai_trader.strategy (trader, name, version, status, rules, reason, entry) VALUES ('claude-beside', %s, 1, 'active', 'rules of twenty letters', 'reason of twenty letters', %s) RETURNING strategy_id", (n, e and Jsonb(e))).fetchone()[0] for n, e in (('no_rule', None), ('fresh', rule), ('away', rule), ('both', rule))]
        n = c.execute("INSERT INTO ai_trader.experiment (trader, hypothesis, rules, tickers, timeframe, indicators) VALUES ('claude-beside', 'an idea of twenty letters', 'rules of twenty letters', %s, '1h', '{}') RETURNING experiment_id", ([BTC],)).fetchone()[0]
        c.execute("INSERT INTO ai_trader.experiment_result (experiment_id, trader, verdict, trades, note) VALUES (%s, 'claude-beside', 'unclear', 1, 'a note of twenty letters')", (n,))
        c.execute("INSERT INTO ai_trader.experiment_coin (experiment_id, trader, rule, ticker, verdict, trades, win_rate_pct, average_net_pct) VALUES (%s, 'claude-beside', 'A', %s, 'unclear', 52, 50, .76)", (n, BTC))
        made = {'test': [n, 'A'], 'since': 1, 'all': [89, 41.57, 7.02, -5.43, -.26, -1.65, 1.18, .92], 'same': [89, 41.57, 7.02, -5.43, -.26, -1.65, 1.18, .92], 'from': 1}
        c.execute('INSERT INTO ai_trader.replay VALUES (%s, now(), now(), %s, NULL), (%s, now(), NULL, NULL, %s)', (ids[3], Jsonb({**made, 'coins': {BTC: {k: v for k, v in made.items() if k != 'test'}}}), ids[2], 'BTC: no files'))
    j = says(gateway, 'read_journal', trader='claude-beside')
    assert '# Strategies, the newest version of each: those with an open position' in j and HEAD in j and 'What is launched is judged by EDGE\'s count, in R, and your own is there to find it with.' in HEAD
    assert 'Counted by EDGE: 89 trades, 42% won, -0.26% a trade (95% CI -1.65 to +1.18, profit factor 0.92, average win +7.02%, average loss -5.43%). On the data you fetched for your test ' + f'{n} it goes in 89 times (-0.26% a trade), you counted 52 (+0.76%). THEY DIFFER, most on BTC 89 for 52.' in j
    assert j.count('EDGE has not counted it yet.') == 1 and 'EDGE could not count it: BTC: no files' in j, 'of one without an entry rule nothing is said'
    one_ = says(gateway, 'read_journal', trader='claude-beside', strategy='both')
    assert f'most on BTC 89 for 52.\n- BTC: 89 trades, 42% won, -0.26% a trade' in one_ and '; on the data you fetched for your test 89 trades, you counted 52' in one_
    assert HEAD not in says(gateway, 'read_journal', trader='claude-ten')


def test_the_journal_shows_what_runs_first_and_says_it_from_the_rule(gateway, database):
    """audit 2026-12-30: twelve strategies in the order of their names hid eight launched ones; their words said LAUNCHED, another risk or another number of hours than EDGE had; the coins of a test were read as those of the strategy; and a rule that was
    launched was told as one that nobody had"""
    import psycopg
    from psycopg.types.json import Jsonb
    t, hype, rule = 'claude-beside', 'CRYPTO:HYPE', lambda **k: Jsonb({'side': 'short', 'timeframe': '1h', 'coins': [BTC], 'stop_atr': 2, 'target_atr': 3, 'conditions': [{'indicator': 'rsi', 'output': 'rsi', 'compare': 'value', 'op': 'above', 'level': 50}], **k})
    with psycopg.connect(database['owner'], autocommit=True) as c:
        c.execute("INSERT INTO ai_trader.account (trader) VALUES (%s) ON CONFLICT DO NOTHING", (t,))
        tests = []
        for _ in range(2):                                  # the same rule tested twice
            n = c.execute("INSERT INTO ai_trader.experiment (trader, hypothesis, rules, tickers, timeframe, indicators) VALUES (%s, 'an idea of twenty letters', 'rules of twenty letters', %s, '1h', '{}') RETURNING experiment_id", (t, [BTC, hype])).fetchone()[0]
            c.execute("INSERT INTO ai_trader.experiment_result (experiment_id, trader, verdict, trades, note) VALUES (%s, %s, 'supported', 1, 'a note of twenty letters')", (n, t))
            for coin, net in ((BTC, 1.23), (hype, 2.34)):
                c.execute("INSERT INTO ai_trader.experiment_coin (experiment_id, trader, rule, ticker, verdict, trades, win_rate_pct, average_net_pct, without_signal_pct, ci_low_pct) VALUES (%s, %s, 'Z', %s, 'supported', 44, 50, %s, 0, .5)", (n, t, coin, net))
            tests.append(n)
        add = lambda name, version, launched, entry, words='Rules of twenty letters.', exps=(), hold=None: c.execute("INSERT INTO ai_trader.strategy (trader, name, version, status, rules, reason, entry, launched, experiments, experiment_rules, hold_hours) VALUES (%s, %s, %s, 'active', %s, 'reason of twenty letters', %s, %s, %s, %s, %s) RETURNING strategy_id",  # noqa: E731
                                                                                                                                                   (t, name, version, words, entry, launched, list(exps), ['Z'] * len(exps), hold)).fetchone()[0]
        for i in range(12):
            add(f'aa_{i:02d}', 1, False, None)
        old = add('zz_runs', 1, True, rule(), exps=tests[:1])
        add('zz_runs', 2, True, rule(risk_pct=1.0, one_at_a_time='strategy'), 'Risk 2% of the balance, 72 hours.', exps=tests[:1], hold=200)
        add('zz_withdrawn', 1, False, rule(), 'LAUNCHED: EDGE goes in by itself.', exps=tests[:1])
        d = c.execute("INSERT INTO ai_trader.decision (trader, action, ticker, side, strategy_id, price, candle_closed_at, stop, target, risk_pct, reasons) VALUES (%s, 'open', %s, 'short', %s, 100, now(), 105, 90, 1, 'reasons of twenty letters') RETURNING decision_id", (t, BTC, old)).fetchone()[0]
        c.execute("INSERT INTO ai_trader.trade (tested, trader, decision_id, ticker, side, strategy_id, status, risk_pct, stop, first_stop, target, entry, entry_at, quantity, risk_usd, leverage, price, read_to) VALUES (false, %s, %s, %s, 'short', %s, 'open', 1, 106, 106, 91, 101, now(), 1, 1, 1, 100, now())", (t, d, BTC, old))
    j = says(gateway, 'read_journal', trader=t)
    part = j[j.index('# Strategies, the newest'):].split('\n\n')[0]
    mine = {x.split(' ')[0]: x for x in part.split('\n- ')[1:]}
    assert list(mine)[0] == 'zz_runs' and 'zz_withdrawn' in part and re.search(r'\n\d more are in use and not launched', part) and 'aa_00' in part.split('more are in use')[1]
    runs = mine['zz_runs']
    assert runs.startswith('zz_runs v2 (LAUNCHED, ') and 'EDGE runs: short BTC at the 1h close where all of this is true: RSI: above 50. Stop 2 ATR, target 3 ATR from the entry, 1% at risk, more where the least position risks more. Goes in one position of it on a coin at a time. Closed after 168 hours at the latest.' in runs
    assert 'Your words: Risk 2% of the balance, 72 hours.' in runs and 'where your words say otherwise, they are out of date' in part
    assert 'Tested coin by coin as Z: held on BTC +1.23% a trade in 44. On 1 other coin of that test it does not run on, 1 held; over all 2 coins together +1.78% a trade in 88.' in runs and 'HYPE' not in runs and 'Open: trade ' in runs, 'the trade of the version before too'
    assert mine['zz_withdrawn'].startswith('zz_withdrawn v1 (NOT LAUNCHED, ') and 'the least position there may be' in mine['zz_withdrawn'] and 'a second one beside it' in mine['zz_withdrawn']
    # one that came here from another AI stands on the tests of that one, and they are told (the user 2026-12-31: those of claude-4 went to claude-7)
    with psycopg.connect(database['owner'], autocommit=True) as c:
        c.execute("INSERT INTO ai_trader.strategy (trader, name, version, status, rules, reason, entry, experiments, experiment_rules) VALUES ('claude-ten', 'came_over', 1, 'active', 'rules of twenty letters', 'reason of twenty letters', %s, %s, '{Z}')", (rule(), tests[:1]))
    assert 'Tested coin by coin as Z: held on BTC +1.23% a trade in 44.' in says(gateway, 'read_journal', trader='claude-ten')
    held = j[j.index("# MEETS YOUR OWNER'S TWO FIGURES"):].split('\n\n')[0]
    assert held.count(', rule Z, ') == 1 and f'Experiment {tests[1]}, rule Z, HYPE' in held and 'BTC' not in held, 'BTC is launched, under the number of the other test; HYPE is told once'
    assert 'its stop 106 and target 91 are laid from there' in j
    one_ = says(gateway, 'read_journal', trader=t, strategy='zz_runs')
    assert one_.index('v2 (active, launched, ') < one_.index('Your words: Risk 2%') < one_.index('v1 (active, launched, ')
    gone = says(gateway, 'save_strategy', trader=t, name='zz_runs', rules='Rules of twenty letters.', reason='It stopped working in the last weeks.', retired=True)
    assert 'is saved as retired. What it began goes on: trade ' in gone and '(short CRYPTO:BTC). Close it with submit_decision' in gone


def test_a_new_version_keeps_the_test_of_its_rule(gateway, database):
    """seven launched strategies stood as never tested, and their rules as not launched: the version that changed their risk named no test"""
    t = 'claude-keeps'
    rule = dict(side='long', timeframe='1h', conditions=[dict(indicator='rsi', op='above', level=50)], stop_atr=2, target_atr=3, tickers=[BTC])
    n = int(re.search(r'experiment (\d+)', says(gateway, 'register_experiment', trader=t, hypothesis='Longs above the middle of RSI.', rules='Long above RSI 50, stop 2 ATR.', tickers=[BTC], timeframe='1h', indicators=['rsi']), re.I)[1])
    says(gateway, 'finish_experiment', trader=t, experiment_id=n, results=[dict(rule='A', coins=[dict(ticker=BTC, trades=40, win_rate_pct=55, average_net_pct=.8, average_win_pct=2.7, average_loss_pct=-1.5, without_signal_pct=.1, ci_low_pct=.3, average_r=.4, ci_low_r=.15, without_signal_r=.05)])], note='It holds on BTC, in both kinds of market.')
    save = lambda **k: says(gateway, 'save_strategy', trader=t, name='middle', reason='Longs above the middle of RSI.', **k)          # noqa: E731
    save(rules='Long above RSI 50, stop 2 ATR.', entry=rule, experiments=[dict(experiment=n, rule='A')])
    of = lambda: _rows(database, "SELECT experiments, experiment_rules FROM ai_trader.strategy WHERE trader = %s ORDER BY version DESC LIMIT 1", t)          # noqa: E731
    refuses(gateway, 'save_strategy', 'EDGE must have counted this very rule', trader=t, name='middle', reason='Longs above the middle of RSI.', launch=True)
    go = counted(database, t, 'middle')
    refuses(gateway, 'save_strategy', 'also give weighed', trader=t, name='middle', reason='Longs above the middle of RSI.', launch=True)
    launched = save(**go)
    assert _rows(database, 'SELECT weighed FROM ai_trader.strategy WHERE trader = %s ORDER BY version DESC LIMIT 1', t) == (WEIGHED,)
    assert 'no test' not in launched and of() == ([n], ['A']) and 'EDGE does not go in there now: it waits until the rule has stopped being true and comes true again.' in launched
    assert 'no test' not in save(entry=dict(risk_pct=2.0)) and of() == ([n], ['A']), 'how much is risked is no part of a test'
    assert f'It stands on no test: experiment {n} of the version before was of another rule' in save(entry=dict(stop_atr=3, target_atr=4.5), launch=False) and of() == ([], [])


def _rows(database, statement, *args):
    import psycopg
    with psycopg.connect(database['owner']) as c:
        return c.execute(statement, args).fetchone()


def test_two_counts_are_the_same_only_when_a_trade_made_the_same_too():
    """40 trades at -1.80% beside 40 at +2.10% were "the same"; so were a coin 60 for 30 beside one 1 for 31"""
    from app.replayed import beside, count, match_said
    two = lambda edge, own: match_said(beside({'test': [7, 'A'], 'coins': {t: {'since': 1, 'all': count(v), 'same': count(v), 'from': 1} for t, v in edge.items()}}, [{'ticker': t, 'trades': n, 'win_rate_pct': 50., 'average_net_pct': v} for t, (n, v) in own.items()]))         # noqa: E731
    assert two({BTC: [1.2] * 40}, {BTC: (40, 1.21)}).endswith('it goes in 40 times (+1.20% a trade), you counted 40 (+1.21%): the same.')
    assert two({BTC: [-1.8] * 40}, {BTC: (40, 2.1)}).endswith('you counted 40 (+2.10%). AS OFTEN, WITH ANOTHER RESULT.')
    assert two({BTC: [1.2] * 41}, {BTC: (40, 1.21)}).endswith(': nearly the same.') and two({BTC: [1.2] * 60, 'CRYPTO:HYPE': [1.2]}, {BTC: (30, 1.2), 'CRYPTO:HYPE': (31, 1.2)}).endswith(': the same, but not on BTC 60 for 30, HYPE 1 for 31.')


def test_what_stands_beside_a_count_is_told_and_nothing_more(gateway, database):
    """the user 2026-12-30: "point 2 catat saya setuju": the dates its first test had not seen, all the coins of its test, and how much of it another AI goes in for too"""
    import psycopg
    from psycopg.types.json import Jsonb

    from app.replayed import count, shared
    day = 86400
    mine, theirs = {'side': 'long', 'at': {BTC: [day * i for i in range(10)], 'CRYPTO:HYPE': [day * 40]}}, lambda side, *at: {'trader': 'claude-1', 'name': 'x', 'side': side, 'at': {BTC: list(at)}}                # noqa: E731
    assert shared(mine, [theirs('short', *mine['at'][BTC])]) == (0, []) and shared({'side': 'long', 'at': {}}, []) is None
    assert shared(mine, [theirs('long', day)])[0] == pytest.approx(300 / 11), 'a day before, that moment and a day after'
    assert shared(mine, [theirs('long', day * 1.5), {**theirs('long', day * 1.5), 'trader': 'claude-2'}])[0] == pytest.approx(200 / 11), 'one trade is counted once, whoever has it'
    rule = {'side': 'long', 'timeframe': '1h', 'coins': [BTC], 'stop_atr': 2, 'target_atr': 3, 'conditions': [{'indicator': 'rsi', 'output': 'rsi', 'compare': 'value', 'op': 'above', 'level': 50}]}
    figures = lambda at: {'test': None, 'coins': {BTC: {'since': 1, 'all': count([1.] * len(at))}}, 'since': 1, 'all': count([1.] * len(at)), 'at': {BTC: at}, 'first': {'tests': [7], 'changed': True, 'in': count([1.36] * 6), 'out': count([-.26] * 4), 'from': day * 3, 'to': day * 9}}       # noqa: E731
    with psycopg.connect(database['owner'], autocommit=True) as c:
        for t, name, launched, at in (('claude-keeps', 'overlaps', False, [day * i for i in range(10)]), ('claude-ten', 'the_same_bet', True, [day * i for i in range(0, 10, 4)]), ('claude-ten', 'only_a_draft', False, [day * i for i in range(10)])):
            c.execute("INSERT INTO ai_trader.account (trader) VALUES (%s) ON CONFLICT DO NOTHING", (t,))
            i = c.execute("INSERT INTO ai_trader.strategy (trader, name, version, status, rules, reason, entry, launched) VALUES (%s, %s, 1, 'active', 'rules of twenty letters', 'reason of twenty letters', %s, %s) RETURNING strategy_id", (t, name, Jsonb(rule), launched)).fetchone()[0]
            c.execute('INSERT INTO ai_trader.replay VALUES (%s, now(), now(), %s, NULL)', (i, Jsonb(figures(at))))
    j = says(gateway, 'read_journal', trader='claude-keeps')
    assert 'Dates its first test (7) had seen: 6 trades, +1.36% a trade; dates outside of them: 4 trades, -0.26% a trade, 3 of them before 04 Jan 1970 and 1 since 10 Jan 1970 (its rule was changed since).' in j
    assert 'Also gone in for by a launched strategy of another AI: 80% of its trades (claude-ten the_same_bet 80%).' in j and 'only_a_draft' not in j and 'RSI' not in j.split('the_same_bet')[1][:40]
    with psycopg.connect(database['owner'], autocommit=True) as c:
        c.execute("DELETE FROM ai_trader.replay WHERE strategy_id IN (SELECT strategy_id FROM ai_trader.strategy WHERE name IN ('overlaps', 'the_same_bet', 'only_a_draft'))")


def test_every_count_there_can_be_is_said():
    """audit 2026-12-30: a strategy with one trade, or one that never lost, has figures that are none, and saying them closed the whole journal of its AI"""
    from app.replayed import beside, count, count_said, figures, said
    for v in ([], [1.], [-1.], [0.], [1., 2., 3.], [-1.] * 7, [2.] * 7, [0.] * 6, [1., -1., 2., -3., 1.]):
        words = count_said(count(v))
        assert 'None' not in words and (words == 'no trade' or words.startswith(f'{len(v)} trade')), v
        told = {BTC: {'since': 1, 'until': 9, 'trades': [[i, x] for i, x in enumerate(v)]}, 'CRYPTO:HYPE': {'error': 'no files'}, 'CRYPTO:ETH': {'since': None, 'until': 9, 'trades': []}}
        for test, given in ((None, {}), ([1, 'A'], {}), ([1, 'A'], {BTC: (0, 5)}), ([1, 'A'], {BTC: (0, 0), 'CRYPTO:ETH': (0, 5)})):
            for own in ([], [{'ticker': BTC, 'trades': 0, 'win_rate_pct': None, 'average_net_pct': None}], [{'ticker': BTC, 'trades': 4, 'win_rate_pct': 50., 'average_net_pct': None}]):
                f = figures(told, test, given, [None, {'tests': [1], 'changed': False, 'given': {}}, {'tests': [1, 2], 'changed': True, 'given': {BTC: (0, 2)}}][len(v) % 3])
                beside(f, own)
                for wrong in (None, 'HYPE: no files'):
                    for coins in (False, True):
                        line = said({'figures': f, 'wrong': wrong}, own, [None, (0, []), (50., [('claude-2', 'x', 50.)])][len(v) % 3], coins=coins)
                        assert line.startswith('Counted by EDGE: ') and 'None' not in line and 'could not be shown' not in line, line
    assert said({'figures': {'rubbish': 1}, 'wrong': None}) == "EDGE's own count could not be shown (KeyError)."


@pytest.mark.parametrize('how', ['rubbish', 'away'])
def test_the_journal_opens_without_edges_count(gateway, database, how):
    """the count is there to be read beside the AI's own; where it cannot be, the memory of the AI is whole without it"""
    import psycopg
    before = says(gateway, 'read_journal', trader='claude-beside')
    with psycopg.connect(database['owner'], autocommit=True) as c:
        if how == 'rubbish':
            c.execute("UPDATE ai_trader.replay SET figures = '{\"rubbish\": 1}' WHERE figures IS NOT NULL")
        else:
            c.execute('ALTER TABLE ai_trader.replay RENAME TO replay_away')
        try:
            j, one_ = says(gateway, 'read_journal', trader='claude-beside'), says(gateway, 'read_journal', trader='claude-beside', strategy='both')
        finally:
            if how == 'away':
                c.execute('ALTER TABLE ai_trader.replay_away RENAME TO replay')
    assert '# Strategies, the newest version of each' in j and 'both' in j and 'rules of twenty letters' in one_ and '# Strategies' in before
    assert ('could not be shown' in one_) == (how == 'rubbish')


def test_a_count_is_asked_of_the_indicator_service():
    import asyncio
    import json as js
    from app.worker import Unavailable, Worker
    got = []

    def answer(r):
        got.append((r.url.path, js.loads(r.content)))
        if len(got) == 3:
            return httpx.Response(404, json={'error': {'code': 'STARTING', 'message': 'CRYPTO:BTC is still being read.'}})
        if len(got) == 4:
            raise httpx.ConnectError('gone', request=r)
        return httpx.Response(200, json={'rules': [{'id': '1', 'error': 'x'}]}) if len(got) == 1 else httpx.Response(503, json={'error': {'code': 'NOT_COUNTED', 'message': 'The past of CRYPTO:BTC 1h could not be counted: no files'}})

    async def run():
        w = Worker('http://w', 'w' * 32, httpx.MockTransport(answer))
        assert await w.replay(BTC, '1h', [{'id': '1', 'entry': {}, 'hours': 48}], .1, 1.2) == [{'id': '1', 'error': 'x'}]
        with pytest.raises(Unavailable, match='could not be counted: no files') as e:
            await w.replay(BTC, '1h', [], .1, 1.2)
        assert not e.value.soon
        with pytest.raises(Unavailable, match='still being read') as e:
            await w.replay(BTC, '1h', [], .1, 1.2)
        assert e.value.soon
        with pytest.raises(Unavailable, match='does not answer') as e:
            await w.replay(BTC, '1h', [], .1, 1.2)
        assert e.value.soon
    asyncio.run(run())
    assert got[0] == ('/v1/replay', {'ticker': BTC, 'timeframe': '1h', 'rules': [{'id': '1', 'entry': {}, 'hours': 48}], 'cost_pct': .1, 'least_reward': 1.2})


def test_a_strategy_changes_by_a_new_version_and_a_trade_stands_on_one(gateway, database, fake):
    text = says(gateway, 'register_experiment', **IDEA)
    n = int(text.split()[1])
    s = dict(name='fading_sellers', rules='Long at the next open when rsi crosses above 40 on 1h.', reason='The first version, from the test.')
    refuses(gateway, 'save_strategy', 'no result yet', **s, experiments=[dict(experiment=n)])
    says(gateway, 'finish_experiment', experiment_id=n, results=results(one(BTC, 60, 51, .2, without_signal_pct=-.1, ci_low_pct=.05)), note='Better than chance, though in one month only.')
    assert 'v1' in says(gateway, 'save_strategy', **s, experiments=[dict(experiment=n)]), 'one rule needs no name'
    n = point(database, 'claude-1')
    trade = dict(action='open', ticker=BTC, strategy='fading_sellers', point=n, weighed=WEIGHED, risk_pct=1.0, reasons=WHY)
    refuses(gateway, 'submit_decision', 'You have no strategy', trader='claude-2', **trade)
    refuses(gateway, 'submit_decision', 'also give: point, weighed. An entry stands on a point EDGE has counted (count_entry) and on how you weighed it, also one your owner asks for', **{k: v for k, v in trade.items() if k not in ('point', 'weighed')})
    refuses(gateway, 'submit_decision', 'the stop and the target are those of the point', **trade, stop=98.)
    refuses(gateway, 'submit_decision', 'You have no point 999999', **{**trade, 'point': 999999})
    refuses(gateway, 'submit_decision', f'You have no point {point(database, "claude-2")}', **{**trade, 'point': point(database, 'claude-2') - 1})
    refuses(gateway, 'submit_decision', 'it is still being counted', **{**trade, 'point': point(database, 'claude-1', figures=None)})
    refuses(gateway, 'submit_decision', 'is not counted for CRYPTO:HYPE: no contract', **{**trade, 'ticker': 'CRYPTO:HYPE', 'point': point(database, 'claude-1', figures={**FIGURES, 'coins': {**FIGURES['coins'], 'CRYPTO:HYPE': {'error': 'no contract'}}})})
    refuses(gateway, 'submit_decision', 'Risk Reward is 1.00', **{**trade, 'point': point(database, 'claude-1', target=1)})
    refuses(gateway, 'submit_decision', 'ticker', **{k: v for k, v in trade.items() if k != 'ticker'})
    fake.now = (False, 41)
    try:
        refuses(gateway, 'submit_decision', f'Point {n} is not true for CRYPTO:BTC now, so its figures do not speak for this moment. Not true at the last 1h close: RSI: above 50 (41 now).', **trade, confirmed_by=[dict(indicator='rsi', timeframe='1h')])
        fake.now = (True, 1)
        fake.fresh = False
        refuses(gateway, 'submit_decision', 'late', **trade)
    finally:
        fake.fresh, fake.now = True, (True, 1)
    refuses(gateway, 'submit_decision', 'no open position in CRYPTO:HYPE', action='close', ticker='CRYPTO:HYPE', reasons=WHY, by_rule=False)
    refuses(gateway, 'submit_decision', 'also give by_rule', action='close', ticker='CRYPTO:HYPE', reasons=WHY)
    refuses(gateway, 'submit_decision', 'by_rule belongs to a close', **trade, by_rule=True)
    refuses(gateway, 'submit_decision', 'at least one technical indicator that confirms the entry', **trade)
    refuses(gateway, 'submit_decision', 'CVD_FUTURES is a futures or spot figure'.lower().replace('cvd_futures is', 'dv_cvd_futures is'), **trade, confirmed_by=[dict(indicator='dv_cvd_futures', output='delta', timeframe='1h')])
    refuses(gateway, 'submit_decision', 'SMA on 4h, the price\'s distance from it has no reading now', **trade, confirmed_by=[dict(indicator='sma', timeframe='4h')])
    refuses(gateway, 'submit_decision', 'not a timeframe', **trade, confirmed_by=[dict(indicator='rsi', timeframe='2h')])
    refuses(gateway, 'submit_decision', 'belong to an entry', action='close', ticker=BTC, reasons=WHY, by_rule=True, confirmed_by=[dict(indicator='rsi', timeframe='1h')])
    text = says(gateway, 'submit_decision', **trade, confirmed_by=[dict(indicator='rsi', timeframe='1h'), dict(indicator='macd', output='signal', timeframe='4h')])
    assert 'nothing is traded on it yet' in text and 'at 100' in text and 'End this call with hand_over' in text and 'Risk Reward 3.00.' in text
    [(reasons, given, hours, of)] = rows(database, "SELECT reasons, weighed, hold_hours, point_id FROM ai_trader.decision WHERE trader = 'claude-1' AND action = 'open'")
    assert reasons == f'{WHY}\nPoint {n}, counted by EDGE. BTC: 24 cases, 33% won (35% needed to break even), average win +3.49%, average loss -1.87% (1.9x), profit factor 0.93, -0.09% a trade (-0.11 R, 90% interval -0.55 to +0.33). All 2 coins together: 24 cases, 33% won (35% needed to break even), average win +3.49%, average loss -1.87% (1.9x), profit factor 0.93, -0.09% a trade (-0.11 R, 90% interval -0.55 to +0.33).'
    assert (given, hours, of) == (WEIGHED, 168, n), 'an average below zero is told and holds nothing up: it is its AI that decides'
    [(stood,)] = rows(database, "SELECT confirmed_by FROM ai_trader.decision WHERE trader = 'claude-1' AND action = 'open'")
    assert stood == [{'ticker': BTC, 'timeframe': '1h', 'indicator': 'rsi', 'output': 'rsi', 'v': 55, 'pct': 60}, {'ticker': BTC, 'timeframe': '4h', 'indicator': 'macd', 'output': 'signal', 'v': 1, 'pct': 50}], 'EDGE reads the values, the AI names the indicator'
    assert 'v2 is saved as retired' in says(gateway, 'save_strategy', **{**s, 'reason': 'It stopped working in the last weeks.'}, retired=True)
    refuses(gateway, 'submit_decision', 'retired', **trade, confirmed_by=[dict(indicator='rsi', timeframe='1h')])
    [(price, version)] = rows(database, "SELECT price, s.version FROM ai_trader.decision d JOIN ai_trader.strategy s USING (strategy_id) WHERE d.action = 'open' AND d.trader = 'claude-1'")
    assert price == 100 and version == 1
    refuses(gateway, 'submit_decision', 'open', action='wait', ticker=BTC, reasons='Nothing stands out on any coin right now.')


ALARM = dict(name='Longs give up', timeframe='1h', reason='Forced sellers may be done.', conditions=[dict(indicator='dv_liquidations', output='short', compare='percentile', op='above', level=97), dict(indicator='dv_cvd_futures', output='delta', compare='sd', op='below', level=-2)])


def test_an_alarm_is_tried_on_the_past_set_changed_and_removed(gateway, database, fake):
    tried = says(gateway, 'save_alarm', **ALARM, try_only=True)
    assert tried.startswith('Not set.') and '93 days it would have called you at 130 closes, 1.4 a day; as several coins may share a close, 135 times counted coin by coin (HYPE 90, BTC 45)' in tried and 'true already for HYPE' in tried and rows(database, "SELECT count(*) FROM ai_trader.alarm WHERE trader = 'claude-1'") == [(0,)]
    said = says(gateway, 'save_alarm', **ALARM)
    assert '"Longs give up" v1 is set: all of Liquidations, shorts liquidated: above percentile 97; CVD Futures, taker buy minus sell, futures: below -2 standard deviations (every coin, 1h).' in said and '1.4 a day' in said
    assert fake.rehearsed == {'alarm': {'id': 'new', 'tickers': None, 'timeframe': '1h', 'match': 'all', 'conditions': [{**ALARM['conditions'][0]}, {**ALARM['conditions'][1]}]}, 'quiet_seconds': 14400}
    assert 'v2 is set: any of' in says(gateway, 'save_alarm', **{**ALARM, 'match': 'any', 'tickers': [BTC, BTC], 'quiet_minutes': 60})
    mine, other = says(gateway, 'read_account'), says(gateway, 'read_account', trader='claude-2')
    assert 'You have no account yet' in mine
    refuses(gateway, 'save_alarm', 'not a coin', **{**ALARM, 'tickers': ['CRYPTO:NO']})
    refuses(gateway, 'save_alarm', '5m, 15m, 1h', **{**ALARM, 'timeframe': '2h'})
    refuses(gateway, 'save_alarm', 'has several outputs', **{**ALARM, 'conditions': [dict(indicator='macd', op='above', level=0)]})
    refuses(gateway, 'remove_alarm', 'Yours: none', trader='claude-2', name='Longs give up', reason='Not mine at all.')
    for n in range(12):                                    # no most number of them (2026-12-29: "Oke, hapus")
        says(gateway, 'save_alarm', **{**ALARM, 'name': f'Number {n}'})
    assert 'v2 is set' in says(gateway, 'save_alarm', **{**ALARM, 'name': 'Number 0'}) and 'removed' in says(gateway, 'remove_alarm', name='Number 1', reason='It rings for nothing.')
    # an anomaly counted from several candles, beside its own past
    own = dict(indicator='dv_liquidations', output='short', compare='percentile', op='above', level=95, over=dict(how='sum', n=6))
    assert 'shorts liquidated, the sum of 6 candles: above percentile 95' in says(gateway, 'save_alarm', **{**ALARM, 'name': 'Six candles of shorts', 'conditions': [own]}) and fake.rehearsed['alarm']['conditions'] == [own]
    for wrong, said in ((dict(level=101), 'from 0 to 100'), (dict(level=None), 'give a level, or than'), (dict(level=None, than=dict(indicator='rsi')), 'than compares the value')):
        refuses(gateway, 'save_alarm', said, **{**ALARM, 'conditions': [{**own, **wrong}]})
    fake.past = {'days': 0, 'calls': 0, 'per_day': None, 'coins': [], 'without': [BTC], 'now': []}
    try:
        assert 'not enough past' in says(gateway, 'save_alarm', **ALARM, try_only=True)
    finally:
        from fake_worker import PAST
        fake.past = PAST
    assert rows(database, "SELECT version, status, cardinality(tickers), quiet_minutes, past->>'per_day' FROM ai_trader.alarm WHERE name = 'Longs give up' ORDER BY 1") == [(1, 'active', None, 240, '1.4'), (2, 'active', 1, 60, '1.4')]
    assert other.split('# Your report')[0] == mine.split('# Your report')[0]


def test_no_ai_trader_is_given_a_candle_longer_than_four_hours(gateway):
    """the user 2026-12-29: "maksimal timeframe yg dipakai 4H saja ya". One list decides it (worker.py catalog), so every way in refuses it"""
    market = says(gateway, 'read_market')
    assert '4h: nothing unusual' in market and '1D: ' not in market and 'Timeframes: 5m, 15m, 1h, 4h. ' in says(gateway, 'list_indicators')
    said = '5m, 15m, 1h, 4h'
    refuses(gateway, 'read_sheet', said, ticker=BTC, timeframes=['4h', '1D'])
    refuses(gateway, 'read_recent', said, ticker=BTC, timeframe='1D', indicators=['rsi'])
    refuses(gateway, 'register_experiment', said, hypothesis='The daily trend decides.', rules='Long above the SMA of the day.', tickers=[BTC], timeframe='1D', indicators=['sma'])
    refuses(gateway, 'hand_over', said, saw='Nothing stands out.  Really.', watch=[dict(ticker=BTC, indicator='rsi', timeframe='1D')])
    alarm = dict(name='day', timeframe='1D', conditions=[dict(indicator='rsi', op='above', level=70)], reason='A daily close decides it.', try_only=True)
    refuses(gateway, 'save_alarm', said, **alarm)
    refuses(gateway, 'save_alarm', said, **{**alarm, 'timeframe': '1h', 'conditions': [dict(indicator='rsi', op='above', level=70, timeframe='1D')]})


def test_what_a_call_hands_over_is_the_first_the_next_one_reads(gateway, database, fake):
    """the user 2026-12-28: "informasi apa yang ada yang akan di-hand off ke sesi selanjutnya" """
    assert says(gateway, 'read_journal', trader='claude-2').split('\n\n')[1].startswith('# What your last call handed over\nNothing')
    watch = [dict(ticker='CRYPTO:HYPE', indicator='rsi', timeframe='1h'), dict(ticker=BTC, indicator='price', timeframe='4h'), dict(ticker=BTC, indicator='sma', timeframe='15m')]
    refuses(gateway, 'hand_over', 'not a coin', saw='Nothing stands out.  Really.', watch=[{**watch[0], 'ticker': 'CRYPTO:NO'}])
    refuses(gateway, 'hand_over', 'has several outputs', saw='Nothing stands out.  Really.', watch=[{**watch[0], 'indicator': 'macd'}])
    assert 'by 0 alarms' in says(gateway, 'hand_over', trader='claude-2', saw='The first look: nothing.  ' * 40, waiting_for='HYPE under 90.')
    text = says(gateway, 'hand_over', trader='claude-2', saw='HYPE fell 4% on no volume.', waiting_for='Longs that give up on HYPE.', ruled_out='BTC: nothing moves.', watch=watch, next_check_minutes=90)
    assert 'in 90 minutes at the latest' in text
    fake.price = 90.0
    try:
        mine = says(gateway, 'read_journal', trader='claude-2')
    finally:
        fake.price = 100.0
    assert '# What your last call handed over, 20' in mine and 'What it saw: HYPE fell 4% on no volume.\nWaiting for: Longs that give up on HYPE.\nLooked at and ruled out: BTC: nothing moves.\n' in mine
    assert 'figure,then,p then,now,p now\n"RSI of HYPE on 1h",55,p60,55,p60\n"Price of BTC on 4h",100,,90,\n"SMA of BTC on 15m, the price\'s distance from it",,,,' in mine
    before = mine[mine.index('# The calls before it'):].splitlines()[1]
    assert len(before) < 500 and before.endswith('… Waiting for: HYPE under 90.') and 'HYPE fell' not in says(gateway, 'read_journal')
    fake.down = True                                       # what it was told is there though nothing can be read now
    try:
        assert '"RSI of HYPE on 1h",55,p60,,' in says(gateway, 'read_journal', trader='claude-2')
    finally:
        fake.down = False


def test_a_file_is_kept_for_ones_next_call(gateway, database):
    """the user 2026-12-28: "mungkin dia bisa gambar atau mungkin dia bisa kasih export Excel" """
    refuses(gateway, 'keep_file', 'pattern', name='../x', about='a way out')
    text = says(gateway, 'keep_file', name='trap_test.py', about='Tests long traps & what came after; 100% of coins.')
    to = fetch(text)
    body = bytes(range(256)) * 40
    assert httpx.put(to, content=body, headers={'Authorization': f'Bearer {KEYS["claude-2"]}'}).json() == {'kept': 'trap_test.py', 'bytes': 10240}, 'the address says whose it is, whatever key came with it'
    assert rows(database, "SELECT trader, name, about, size FROM ai_trader.file WHERE trader LIKE 'claude-%'") == [('claude-1', 'trap_test.py', 'Tests long traps & what came after; 100% of coins.', 10240)]
    mine, other = says(gateway, 'read_journal'), says(gateway, 'read_journal', trader='claude-2')
    assert '- trap_test.py (' in mine and '10 KB): Tests long traps' in mine and 'trap_test' not in other
    link = fetch(mine[mine.index('- trap_test.py'):])
    r = httpx.get(link)
    assert r.content == body and r.headers['content-disposition'] == 'attachment; filename="trap_test.py"' and r.headers['x-content-type-options'] == 'nosniff'
    # nothing about an address can be changed: whose, which, until when, what for
    for a, b in (('by=claude-1', 'by=claude-2'), ('id=', 'id=1'), ('until=1', 'until=2'), ('until=1', 'until=1&until=2'), ('/data/file', '/data/history.csv'), ('sig=', 'sig=x')):
        assert httpx.get(link.replace(a, b, 1)).status_code == 401, (a, b)
    assert httpx.put(link, content=b'x').status_code == 401 and httpx.get(to).status_code == 401 and httpx.get(link.split('&sig=')[0]).status_code == 401
    assert httpx.get(f'{gateway}/data/file?id=1', headers={'Authorization': f'Bearer {KEYS["claude-1"]}'}).status_code == 422
    assert httpx.put(to, content=b'x' * (2 * 1024 * 1024 + 1)).status_code == 422 and httpx.put(to, content=b'').status_code == 422
    for _ in range(4):
        assert httpx.put(to, content=b'x').status_code == 200
    assert httpx.put(to, content=b'x').status_code == 422
    refuses(gateway, 'keep_file', '5 files since you were called', name='six.txt', about='one too many')
    from app.links import Links
    late = Links(tuple(KEYS.items()), clock=lambda: time.time() - 7 * 3600)
    assert httpx.get(late.make(gateway, 'claude-1', 'GET', '/data/file', 360, id=1)).status_code == 401


def test_what_the_owner_said_stays_in_the_journal(gateway, database):
    with psycopg.connect(database['owner'], autocommit=True) as c:
        for words, owner in (('Your owner asks for this call: Jangan short koin yang "baru" naik 20%.', True), ('Your owner asks for this call', True), ('Your last call ended without a handoff', False)):
            c.execute("INSERT INTO ai_trader.run (trader, called_at, reasons, owner, state) VALUES (%s, now(), %s, %s, 'answered')", ('claude-1', json.dumps([words, 'the price moved']), owner))
        n = c.execute("INSERT INTO ai_trader.run (trader, called_at, reasons, state) VALUES ('claude-1', now(), %s, 'answered') RETURNING run_id", (json.dumps(['30 minutes have passed']),)).fetchone()[0]
        c.execute("INSERT INTO ai_trader.added (run_id, words, owner, told_at) VALUES (%(n)s, 'Your owner asks for this call: Lihat PEPE juga.', true, now()), (%(n)s, 'Your owner asks for this call: not from the owner', false, now())", {'n': n})
    says(gateway, 'hand_over', call=n, saw='The owner was answered in full.')
    mine = says(gateway, 'read_journal')
    said = mine[mine.index('# What your owner told you, newest first'):].split('\n\n')[0].splitlines()
    assert len(said) == 3 and any(x.endswith('UTC: Jangan short koin yang "baru" naik 20%.') for x in said[1:]) and any(x.endswith('UTC: Lihat PEPE juga.') for x in said[1:]), 'also what was said while it worked'
    assert 'owner told you' not in says(gateway, 'read_journal', trader='claude-2')


def test_the_journal_is_ones_own_and_holds_what_was_done(gateway):
    says(gateway, 'write_note', kind='lesson', text='Funding flips are late by a candle.', ticker=BTC)
    mine, other = says(gateway, 'read_journal'), says(gateway, 'read_journal', trader='claude-2')
    for word in ('# Retired strategies', 'fading_sellers v2', 'registered', 'the two figures hold on 0 of 1 (a rule on a coin). 41 trades', 'open long CRYPTO:BTC by fading_sellers v1', 'Funding flips are late'):
        assert word in mine, word
    assert 'fading' not in other and 'None yet' in other and '1 registered, 0 finished' in other
    assert len(says(gateway, 'read_journal', newest=1)) < len(mine)
    whole = says(gateway, 'read_journal', strategy='fading_sellers')
    assert whole.index('v2 (retired') < whole.index('v1 (active') and 'when rsi crosses above 40' in whole
    refuses(gateway, 'read_journal', 'You have no strategy', trader='claude-2', strategy='fading_sellers')


def test_a_long_strategy_is_read_whole(gateway):
    """the next version is written from it: cut, its last rules would be lost (found by the second reading of 2026-12-28)"""
    rules = 'Go long when rsi crosses above 40. ' * 165 + 'And never on a Sunday.'
    says(gateway, 'save_strategy', trader='claude-2', name='long_one', rules=rules, reason='w' * 1900)
    assert rules in says(gateway, 'read_journal', trader='claude-2', strategy='long_one')


def test_what_a_tool_does_not_have_is_refused_by_name_and_so_is_a_number_that_is_none(gateway, database):
    """dropped without a word, a condition's own timeframe made an alarm on another one, and an infinite stop froze the account (2026-12-28)"""
    one = ALARM['conditions'][0]
    refuses(gateway, 'save_alarm', 'candles_back', **{**ALARM, 'name': 'Two of them', 'conditions': [{**one, 'candles_back': 3}]})
    before = rows(database, 'SELECT count(*) FROM ai_trader.decision')
    refuses(gateway, 'submit_decision', 'wake_when', action='close', ticker=BTC, reasons=WHY, wake_when=[])
    for wrong in ({'stop': 'Infinity'}, {'stop': '1e999'}, {'target': 'inf'}, {'target': 'nan'}, {'risk_pct': 5e-324}, {'risk_pct': .001}):
        assert call(gateway, 'submit_decision', action='open', ticker=BTC, reasons=WHY, **wrong)[0], wrong
    for level in ('1e999', 'nan'):
        assert call(gateway, 'save_alarm', **{**ALARM, 'conditions': [{**one, 'compare': 'value', 'level': level}]})[0]
    assert rows(database, 'SELECT count(*) FROM ai_trader.decision') == before


def test_an_alarm_says_what_it_measures_of_a_line_and_of_a_running_sum(gateway):
    on = lambda **c: says(gateway, 'save_alarm', **{**ALARM, 'name': 'Longs give up', 'conditions': [c]})     # noqa: E731
    assert "SMA, the price's distance from it: crosses above 0% (every coin" in on(indicator='sma', op='crosses_above', level=0).replace('Simple Moving Average', 'SMA')
    assert 'its change over 20 candles: above 5000' in on(indicator='dv_cvd_futures', output='cvd', op='above', level=5000)
    refuses(gateway, 'save_alarm', 'means 48500%', **{**ALARM, 'conditions': [dict(indicator='sma', op='above', level=48500)]})


def test_an_alarm_may_read_a_longer_timeframe_and_another_coin(gateway, fake):
    mixed = {**ALARM, 'name': 'Longs give up', 'timeframe': '5m', 'conditions': [dict(indicator='rsi', op='crosses_above', level=40), dict(indicator='rsi', op='above', level=50, timeframe='4h'), dict(indicator='price', op='above', level=48000, ticker=BTC, timeframe='1h')]}
    assert 'all of RSI: crosses above 40; RSI on 4h: above 50; Price of BTC on 1h: above 48000 (every coin, 5m).' in says(gateway, 'save_alarm', **mixed)
    assert [c.get('timeframe') for c in fake.rehearsed['alarm']['conditions']] == [None, '4h', '1h'] and fake.rehearsed['alarm']['conditions'][2]['ticker'] == BTC and 'ticker' not in fake.rehearsed['alarm']['conditions'][0]
    refuses(gateway, 'save_alarm', 'give the alarm the shortest timeframe', **{**mixed, 'timeframe': '1h', 'conditions': [dict(indicator='rsi', op='above', level=50, timeframe='5m')]})
    refuses(gateway, 'save_alarm', 'not a timeframe', **{**mixed, 'conditions': [dict(indicator='rsi', op='above', level=50, timeframe='2h')]})
    refuses(gateway, 'save_alarm', 'not a coin that is read', **{**mixed, 'conditions': [dict(indicator='rsi', op='above', level=50, ticker='CRYPTO:NO')]})


def test_a_position_whose_coin_left_the_list_can_be_closed(gateway, database):
    with psycopg.connect(database['owner'], autocommit=True) as c:
        n = c.execute("INSERT INTO ai_trader.strategy (trader, name, version, status, rules, reason) VALUES ('claude-2', 'gone_coin', 1, 'active', 'rules of twenty letters', 'reason of twenty letters') RETURNING strategy_id").fetchone()[0]
        d = c.execute("INSERT INTO ai_trader.decision (trader, action, ticker, side, strategy_id, price, candle_closed_at, stop, risk_pct, reasons, confirmed_by) VALUES ('claude-2', 'open', 'CRYPTO:GONE', 'long', %s, 100, now(), 95, 1, 'reasons of twenty letters', %s) RETURNING decision_id", (n, json.dumps([dict(ticker='CRYPTO:GONE', timeframe='1h', indicator='rsi', output='rsi', v=31, pct=4)]))).fetchone()[0]
        c.execute("INSERT INTO ai_trader.account (trader) VALUES ('claude-2') ON CONFLICT DO NOTHING")
        c.execute("INSERT INTO ai_trader.trade (trader, decision_id, created_at, ticker, side, strategy_id, tested, status, risk_pct, stop, first_stop, entry, entry_at, quantity, risk_usd, leverage, price, read_to) VALUES "
                  "('claude-2', %s, now(), 'CRYPTO:GONE', 'long', %s, false, 'open', 1, 95, 95, 100, now(), 10, 50, 1, 102, now() - interval '3 hours')", (d, n))
    mine = says(gateway, 'read_account', trader='claude-2')
    assert 'NO CANDLE OF IT SINCE' in mine and '\n  Why you opened it: reasons of twenty letters\n  Confirmed by: RSI on 1h 31' in mine, 'however long ago that was'
    refuses(gateway, 'hand_over', 'You hold GONE: say in positions', trader='claude-2', saw='The coin is gone from the list.')
    refuses(gateway, 'hand_over', 'You hold GONE', trader='claude-2', saw='The coin is gone from the list.', positions='All is well with it.')
    says(gateway, 'hand_over', trader='claude-2', saw='The coin is gone from the list.', positions='GONE: nothing can be read of it, close it.')
    assert 'close CRYPTO:GONE at 102' in says(gateway, 'submit_decision', trader='claude-2', action='close', ticker='CRYPTO:GONE', reasons=WHY, by_rule=False)
    refuses(gateway, 'submit_decision', 'not a coin that is read', trader='claude-2', action='adjust', ticker='CRYPTO:GONE', stop=101.0, reasons=WHY)


def test_what_is_written_cannot_be_changed(database):
    with psycopg.connect(database['url'], autocommit=True) as c:
        for table in ('experiment', 'experiment_result', 'strategy', 'decision', 'note', 'call', 'alarm', 'handoff', 'file'):
            assert c.execute(f'SELECT count(*) > 0 FROM ai_trader.{table}').fetchone()[0]
            for statement in (f"UPDATE ai_trader.{table} SET trader = 'x'", f'DELETE FROM ai_trader.{table}', f'TRUNCATE ai_trader.{table}', f'DROP TABLE ai_trader.{table}'):
                with pytest.raises(psycopg.errors.InsufficientPrivilege):
                    c.execute(statement)


def test_every_use_is_written_down_and_no_key_with_it(gateway, database):
    got = rows(database, "SELECT trader, name, asked::text, ok, refused FROM ai_trader.call WHERE trader LIKE 'claude-%'")
    assert {'claude-1', 'claude-2'} <= {r[0] for r in got} <= set(KEYS) and any(not ok and 'below' in (why or '') for *_, ok, why in got)
    assert not any(k in str(got) for k in KEYS.values())


def test_a_failure_inside_says_nothing_of_the_inside(gateway, monkeypatch, database):
    with psycopg.connect(database['owner'], autocommit=True) as c:
        c.execute('ALTER TABLE ai_trader.note RENAME TO note_gone')
        try:
            bad, text = call(gateway, 'write_note', kind='plan', text='It should not be kept.')
            assert bad and 'note_gone' not in text and 'relation' not in text and 'ai_trader' not in text
            time.sleep(5.1)                                # the answer before is kept for 5 seconds
            assert httpx.get(f'{gateway}/health').status_code == 503
        finally:
            c.execute('ALTER TABLE ai_trader.note_gone RENAME TO note')
    time.sleep(5.1)
    assert httpx.get(f'{gateway}/health').status_code == 200


def test_a_test_is_written_down_coin_by_coin_and_told_where_the_strategy_is_used(gateway, database):
    """the user 2026-12-29: "backtest on PER coin instead of ALL coin ... Setiap coin ada strateginya masing2"; a coin it lost on is told, not refused: "sifatnya advice" """
    both = {**IDEA, 'tickers': [BTC, 'CRYPTO:HYPE']}
    n = int(says(gateway, 'register_experiment', trader='claude-2', **both).split()[1])
    end = dict(trader='claude-2', experiment_id=n, note='It holds on one of the two coins only.')
    refuses(gateway, 'finish_experiment', 'Missing: CRYPTO:HYPE', **end, results=results(one(BTC)))
    refuses(gateway, 'finish_experiment', 'Not in it: CRYPTO:PEPE', **end, results=results(one(BTC), one('CRYPTO:HYPE'), one('CRYPTO:PEPE')))
    refuses(gateway, 'finish_experiment', 'one result for each coin', **end, results=results(one(BTC), one(BTC), one('CRYPTO:HYPE')))
    refuses(gateway, 'finish_experiment', 'with trades it needs win_rate_pct', **end, results=results(one(BTC), dict(ticker='CRYPTO:HYPE', trades=3)))
    refuses(gateway, 'finish_experiment', 'trades', **end, results=results(one(BTC), one('CRYPTO:HYPE')), trades=9)
    refuses(gateway, 'finish_experiment', 'first_half_pct', **end, results=results(one(BTC, first_half_pct=.5), one('CRYPTO:HYPE')))
    assert rows(database, f'SELECT count(*) FROM ai_trader.experiment_result WHERE experiment_id = {n}') == [(0,)]
    assert 'is finished: the two figures hold on 1 of 2 (a rule on a coin). A trade over all its coins together: A +0.05 R (+0.10%) in 40, average win 1.1x the average loss. Both hold for A on BTC. Of many tried some do by chance. This is your own test: what decides is EDGE\'s count of the rule, in R, so have the best of them counted with count_entry. Whether to launch it then is yours to decide.' in says(gateway, 'finish_experiment', **end, results=results(one(BTC, 30, 60, .4, without_signal_pct=-.1, ci_low_pct=.2), one('CRYPTO:HYPE', 10, 20, -.8)))
    assert rows(database, f'SELECT trades, win_rate_pct, round(average_net_pct::numeric, 3)::text FROM ai_trader.experiment_result WHERE experiment_id = {n}') == [(40, 50.0, '0.100')], 'the whole is counted from the coins'
    says(gateway, 'save_strategy', trader='claude-2', name='only_btc', rules='Long at the next open when rsi crosses above 40 on 1h.', reason='It held on BTC in the test.', experiments=[dict(experiment=n, rule='A')])
    assert 'Tested coin by coin as A: held on BTC +0.20 R (+0.40%) a trade in 30; lost, or did no better than without the signal, on HYPE -0.40 R (-0.80%) a trade in 10.' in says(gateway, 'read_journal', trader='claude-2')
    says(gateway, 'save_strategy', trader='claude-2', name='only_btc', rules='Long at the next open when rsi crosses above 41 on 1h.', reason='A second version without a test of its own.')
    assert 'Never tested coin by coin.' in says(gateway, 'read_journal', trader='claude-2')


def test_the_figures_of_a_test_come_as_a_file_from_the_code_that_counted_them(gateway, database):
    """Claude 7 and 10 (2026-12-30): every figure had to be typed again into finish_experiment, a rule on a coin a row, up to 132 of them"""
    t, coins = 'claude-rules', [BTC, 'CRYPTO:HYPE']
    text = says(gateway, 'register_experiment', trader=t, **{**IDEA, 'tickers': coins})
    n, to, note = int(text.split()[1]), next(u for u in re.findall(r"https?://[^\s']+", text) if '/data/figures.json' in u), 'Forty-five rules, one of them holds on BTC.'
    whole = dict(note=note, results=[dict(rule=f'R{i}', coins=[one(BTC, 40, 60, 1, without_signal_pct=-.1, ci_low_pct=.2 if i == 7 else -.9), one('CRYPTO:HYPE', 0)]) for i in range(45)])
    def wrong(said, body, address=to):
        r = httpx.put(address, content=body if isinstance(body, (str, bytes)) else json.dumps(body))
        assert r.status_code == 422 and said in r.text, r.text
    wrong('Nothing is written down. 1 thing is wrong: the file: Invalid JSON', '{"note": ')
    wrong('results.0.coins.0.trades: Field required', {**whole, 'results': [dict(rule='A', coins=[dict(ticker=BTC)])]})
    wrong('average_net_pct', json.dumps({**whole, 'results': [dict(rule='A', coins=[{**one(BTC), 'average_net_pct': float('nan')}])]}))    # what a script writes where it divided by nothing
    wrong('Missing: CRYPTO:HYPE', {**whole, 'results': results(one(BTC))})
    wrong('note: Field required', {'results': whole['results']})
    wrong('The file is empty', '')
    assert httpx.put(f'{gateway}/data/figures.json?experiment={n}', content='{}', headers={'Authorization': f'Bearer {KEYS[t]}'}).status_code == 422
    assert rows(database, f'SELECT count(*) FROM ai_trader.experiment_result WHERE experiment_id = {n}') == [(0,)], 'nothing of a file that is wrong is kept'
    again = says(gateway, 'finish_experiment', trader=t, experiment_id=n)
    assert '/data/figures.json?' in again and f'experiment={n}' in again, 'a later session gets the address too'
    refuses(gateway, 'finish_experiment', 'results and note together', trader=t, experiment_id=n, note=note)
    r = httpx.put(to, content=json.dumps(whole))
    assert r.status_code == 200 and 'the two figures hold on 1 of 90 (a rule on a coin)' in r.text and 'Both hold for R7 on BTC' in r.text, r.text
    assert rows(database, f'SELECT count(*), count(DISTINCT rule) FROM ai_trader.experiment_coin WHERE experiment_id = {n}') == [(90, 45)]
    assert rows(database, f'SELECT note FROM ai_trader.experiment_result WHERE experiment_id = {n}') == [(note,)]
    wrong('has a result already', whole)
    refuses(gateway, 'finish_experiment', 'has a result already', trader=t, experiment_id=n)
    refuses(gateway, 'finish_experiment', 'no experiment', trader='claude-2', experiment_id=n)
    # a session that is over writes nothing this way either
    m = says(gateway, 'register_experiment', trader=t, **{**IDEA, 'tickers': [BTC]})
    to = next(u for u in re.findall(r"https?://[^\s']+", m) if '/data/figures.json' in u)
    with psycopg.connect(database['owner'], autocommit=True) as c:
        run = c.execute("INSERT INTO ai_trader.run (trader, called_at, reasons, state) VALUES (%s, now(), '[]', 'answered') RETURNING run_id", (t,)).fetchone()[0]
    try:
        wrong('one session of you works at a time', dict(note=note, results=results(one(BTC))), to)
    finally:
        with psycopg.connect(database['owner'], autocommit=True) as c:
            c.execute('DELETE FROM ai_trader.run WHERE run_id = %s', (run,))


def test_each_rule_of_a_test_keeps_its_own_figures_and_a_strategy_follows_one(gateway, database):
    """Two strategies from one test both showed the figures of its first rule: "lost on BTC" stood at a long that had won there (found 2026-12-29 on claude-7 and claude-8; the user: "OK B")"""
    t, coins = 'claude-rules', [BTC, 'CRYPTO:HYPE']
    n = int(says(gateway, 'register_experiment', trader=t, **{**IDEA, 'tickers': coins}).split()[1])
    end = dict(trader=t, experiment_id=n, note='The long holds, the short does not.')
    short, long = results(one(BTC, 24, 40, -.7), one('CRYPTO:HYPE', 34, 55, 1.5), rule='A short'), results(one(BTC, 40, 60, 3.8, without_signal_pct=-.2, ci_low_pct=1.1), one('CRYPTO:HYPE', 8, 60, 1.9, without_signal_pct=2), rule='B long')
    refuses(gateway, 'finish_experiment', 'a name of its own', **end, results=short + short)
    said = says(gateway, 'finish_experiment', **end, results=short + long)
    assert 'the two figures hold on 1 of 4 (a rule on a coin)' in said and 'Both hold for B long on BTC. Of' in said and 'One is missing' not in said, 'the verdict is counted, the AI gives none'
    assert dict(rows(database, f"SELECT rule || ' ' || ticker, verdict FROM ai_trader.experiment_coin WHERE experiment_id = {n}")) == {'A short CRYPTO:BTC': 'rejected', 'A short CRYPTO:HYPE': 'unclear', 'B long CRYPTO:BTC': 'supported', 'B long CRYPTO:HYPE': 'rejected'}
    journal = says(gateway, 'read_journal', trader=t)
    assert '# MEETS YOUR OWNER\'S TWO FIGURES, NOT LAUNCHED' in journal and f'- Experiment {n}, rule B long, BTC 1h: 40 trades, +1.90 R (+3.80%) a trade, -0.10 R without the signal, +0.55 R at its lower end, 60% won, average win 2.8x the average loss' in journal
    assert rows(database, f'SELECT trades FROM ai_trader.experiment_result WHERE experiment_id = {n}') == [(58,)], 'the whole is its first rule\'s, not a sum of them all'
    s = dict(trader=t, rules='Long at the next open when rsi crosses above 40 on 1h.', reason='The long half of the test.')
    refuses(gateway, 'save_strategy', 'tested A short, B long: say in rule which', **s, name='the_long', experiments=[dict(experiment=n)])
    refuses(gateway, 'save_strategy', 'tested A short, B long: say in rule which', **s, name='the_long', experiments=[dict(experiment=n, rule='C')])
    says(gateway, 'save_strategy', **s, name='the_long', experiments=[dict(experiment=n, rule='B long')])
    says(gateway, 'save_strategy', **s, name='the_short', experiments=[dict(experiment=n, rule='A short')])
    journal = says(gateway, 'read_journal', trader=t)
    assert 'Tested coin by coin as B long: held on BTC +1.90 R (+3.80%) a trade in 40; lost, or did no better than without the signal, on HYPE +0.95 R (+1.90%) a trade in 8.' in journal and 'Tested coin by coin as A short: lost, or did no better than without the signal, on BTC -0.35 R (-0.70%) a trade in 24; unclear on HYPE' in journal
    assert 'By rule: A short 58 trades +0.29 R (+0.59%), B long 48 trades +1.74 R (+3.48%). The long holds' in journal and 'before rules had names' not in journal and 'NOT LAUNCHED (an average above 0 after costs, with at least 80% of its 90% confidence interval above 0 and at least 5 trades; and more than without the signal)' in journal, 'it stands on the test, and is not launched'
    # a test from before rules had names says so wherever its figures are shown
    old = int(says(gateway, 'register_experiment', trader=t, **IDEA).split()[1])
    with psycopg.connect(database['owner'], autocommit=True) as c:
        c.execute("INSERT INTO ai_trader.experiment_result (experiment_id, trader, verdict, trades, note) VALUES (%s, %s, 'rejected', 9, 'a note of twenty letters')", (old, t))
        c.execute("INSERT INTO ai_trader.experiment_coin (experiment_id, trader, ticker, verdict, trades, win_rate_pct, average_net_pct) VALUES (%s, %s, %s, 'rejected', 9, 40, -1)", (old, t, BTC))
    refuses(gateway, 'save_strategy', 'before rules had names: leave rule out', **s, name='of_old', experiments=[dict(experiment=old, rule='A')])
    says(gateway, 'save_strategy', **s, name='of_old', experiments=[dict(experiment=old)])
    assert "Tested coin by coin: lost, or did no better than without the signal, on BTC -1.00% a trade in 9. (That test is from before rules had names" in says(gateway, 'read_journal', trader=t)


def test_a_close_says_whether_the_strategy_asked_for_it(gateway, database):
    """the first trade an AI closed itself followed no rule it had written down, so what the strategy makes could not be read from its trades (trade 2, 2026-12-29)"""
    t = 'claude-close'
    says(gateway, 'save_strategy', trader=t, name='leaving', rules='PERCOBAAN. Long when shorts close; out after 48 hours.', reason='An idea that was never tested so far.')
    traded(database, t, strategy_of(database, t, 'leaving'))
    refuses(gateway, 'submit_decision', 'also give by_rule', trader=t, action='close', ticker=BTC, reasons=WHY)
    says(gateway, 'submit_decision', trader=t, action='close', ticker=BTC, reasons=WHY, by_rule=False)
    assert 'close CRYPTO:BTC, outside its rules' in says(gateway, 'read_journal', trader=t) and rows(database, f"SELECT by_rule FROM ai_trader.decision WHERE trader = '{t}' AND action = 'close'") == [(False,)]
    with psycopg.connect(database['owner'], autocommit=True) as c:         # as the engine does it (tests/test_engine.py)
        c.execute("UPDATE ai_trader.trade SET status = 'closed', ended_at = now(), exit = 99, ended_by = 'ai', by_rule = false, result_usd = -12, result_r = -0.5, fees_usd = 0 WHERE trader = %s", (t,))
    account = says(gateway, 'read_account', trader=t)
    assert 'closed by you, outside its rules, -$12.00' in account and '1 trades, 0 won, -0.50 R a trade, -$12.00, 1 closed outside its rules' in account


def case(database, trader, r, frames, after=True, ticker='CRYPTO:HYPE'):
    """a trade that ended and what the engine measured of it (tests/test_engine.py measures one)"""
    with psycopg.connect(database['owner'], autocommit=True) as c:
        s = c.execute("INSERT INTO ai_trader.strategy (trader, name, version, status, rules, reason) SELECT %(t)s::text, 'cases', coalesce(max(version), 0) + 1, 'active', repeat('r', 20), repeat('r', 20) FROM ai_trader.strategy WHERE trader = %(t)s AND name = 'cases' RETURNING strategy_id", {'t': trader}).fetchone()[0]
        d = c.execute("INSERT INTO ai_trader.decision (trader, action, ticker, side, strategy_id, price, candle_closed_at, stop, target, risk_pct, reasons) VALUES (%s, 'open', %s, 'long', %s, 100, now(), 98, 106, 1, 'Shorts were trapped below the price.') RETURNING decision_id", (trader, ticker, s)).fetchone()[0]
        n = c.execute("INSERT INTO ai_trader.trade (trader, decision_id, ticker, side, strategy_id, tested, status, risk_pct, stop, target, first_stop, entry_at, entry, quantity, risk_usd, leverage, price, ended_at, exit, ended_by, result_usd, result_r, fees_usd, read_to) "
                      "VALUES (%s, %s, %s, 'long', %s, false, 'closed', 1, 98, 106, 98, now() - interval '5 days', 100, 1, 2, 0.1, 100, now() - interval '4 days', %s, %s, %s, %s, 0, now()) RETURNING trade_id", (trader, d, ticker, s, 106 if r > 0 else 98, 'target' if r > 0 else 'stop', r * 2, r)).fetchone()[0]
        way = {'hours': 24.0, 'best_r': 1.2, 'worst_r': -1.0, 'coin_pct': -2.0, 'others_pct': -1.9, 'btc_pct': -1.5}
        for moment, f in (('entry', {'frames': frames}), ('exit', {'frames': frames, 'way': way}), *((('after', {'h24': 1.0, 'h48': 2.5, 'h72': 6.5, 'best_r': 3.4, 'worst_r': -1.1, 'target_hours': 61.0}),) if after else ())):
            c.execute('INSERT INTO ai_trader.trade_moment (trade_id, moment, at, figures) VALUES (%s, %s, now(), %s)', (n, moment, Jsonb(f)))
    return n


def test_a_trade_that_ended_becomes_a_case_and_what_follows_from_it_is_read_by_all(gateway, database):
    """the user 2026-12-29: "yang gagal itu dijadikan case study, trading ideas" """
    n = case(database, 'claude-1', -1.0, {'1h': {'rsi.rsi': {'v': 81.5, 'pct': 99.0}, 'macd.macd': {'v': 1.0, 'pct': 50.0}}})
    early = case(database, 'claude-1', -1.0, {}, after=False)
    mine = says(gateway, 'read_journal')
    assert f'Trade {n}: long CRYPTO:HYPE, stop, -1.00 R. Between entry and exit, 24.0 hours: at best +1.20 R, at worst -1.00 R. HYPE moved -2.0%, the middle of the other coins -1.9%, BTC -1.5%.' in mine and 'The target was reached 61 hours after the exit.' in mine
    assert f'- Its three days after are known. Trade {n}: ' in mine and f'- Trade {early}: ' in mine and 'Trades to judge' not in says(gateway, 'read_journal', trader='claude-2'), 'one that ended just now waits for a word as well, and only its own'
    # the user 2026-12-31: the AI itself says why, and a handover waits for it; another's trades hold nobody up, and neither do the three days after
    held = refuses(gateway, 'hand_over', f'trade {n} (long HYPE), trade {early} (long HYPE), which ended', saw='A call that says nothing of its trades.')
    assert 'where the fault lay (the strategy, the moment you went in, the stop or the target' in held and 'Handed over' in says(gateway, 'hand_over', trader='claude-2', saw='One whose own trades have not ended.', positions='GONE goes on as it was.')
    says(gateway, 'write_note', kind='lesson', trade=early, cause='target_too_far', text='It was half way there and turned.')
    assert f'trade {n} (long HYPE), which ended' in refuses(gateway, 'hand_over', 'You said nothing yet of', saw='A call that says something of one of them.')
    assert f'Trade {early}: ' not in says(gateway, 'read_journal'), 'said once, it is asked again only when its three days after are known'
    whole = says(gateway, 'read_cases', trader='claude-2', trade=n)
    assert 'Why it was opened: Shorts were trapped below the price.' in whole and '- RSI on 1h: 81.5 (p99)' in whole and 'MACD' not in whole
    refuses(gateway, 'read_cases', 'no trade 999999', trade=999999)
    refuses(gateway, 'write_note', 'You have no trade', trader='claude-2', kind='lesson', trade=n, cause='market', text='Not mine to judge.')
    for wrong in (dict(kind='lesson', trade=n), dict(kind='lesson', cause='market'), dict(kind='plan', trade=n, cause='market')):
        refuses(gateway, 'write_note', 'gives both', text='Half of it is missing.', **wrong)
    refuses(gateway, 'write_note', 'cause', kind='lesson', trade=n, cause='bad luck', text='No such cause.')
    says(gateway, 'write_note', kind='lesson', trade=n, cause='stop_too_near', text='Two ATR would have held; the target came 61 hours later.')
    assert 'Trades to judge' not in says(gateway, 'read_journal') and 'right in the end, the stop stood too near. Two ATR would have held' in says(gateway, 'read_cases', trade=n)
    assert 'Handed over' in says(gateway, 'hand_over', saw='Both trades that ended are judged.')
    # what follows from it is every AI trader's, until a later one corrects it
    said = says(gateway, 'write_note', kind='avoid', ticker='CRYPTO:HYPE', text=f'Long HYPE with RSI 1h above p95 (trade {n}).')
    first = int(said.split()[1])
    assert 'every AI trader reads it' in said and f'- {first} avoid, CRYPTO:HYPE (claude-1, ' in says(gateway, 'read_journal', trader='claude-2')
    refuses(gateway, 'write_note', 'There is no 999999', kind='avoid', replaces=999999, text='It corrects nothing.')
    refuses(gateway, 'write_note', 'fits in 600', kind='avoid', text='x' * 601)
    refuses(gateway, 'write_note', 'belongs to an avoid', kind='plan', replaces=first, text='A plan corrects nothing.')
    says(gateway, 'write_note', trader='claude-2', kind='avoid', replaces=first, text='Above p95 it is fine while the shorts are trapped: only without them it fails, in both halves of the data.')
    said = says(gateway, 'write_note', trader='claude-2', kind='idea', text='Long HYPE where shorts are trapped: worth a test.')
    assert 'every AI trader' not in said and 'worth a test' in says(gateway, 'read_journal', trader='claude-2')
    seen = says(gateway, 'read_journal')
    assert 'worth a test' not in seen, 'an idea stays with the AI that had it (the user 2026-12-29: "both a")'
    assert 'in both halves of the data. (It speaks of halves of the data: what counts is what it says of all of it)' in seen
    assert 'Above p95 it is fine' in seen and f'(trade {n}).' not in seen.split('# What the AI traders say to avoid')[1].split('\n# ')[0]
    every = says(gateway, 'read_cases')
    assert '- right in the end, the stop stood too near: 1 trades, -1.00 R together' in every and 'Too few to compare: it begins at 8 of each.' in every
    # with enough of both, what stood apart is named, with what chance alone would show
    for i in range(9):
        case(database, 'claude-2', 1.5, {'1h': {'rsi.rsi': {'v': 30.0 + i, 'pct': 10.0 + i}, 'macd.macd': {'v': 1.0, 'pct': 40.0 + 5 * i}}, '1D': {'rsi.rsi': {'v': 30.0 + i, 'pct': 10.0 + i}}})
        case(database, 'claude-2', -1.0, {'1h': {'rsi.rsi': {'v': 70.0 + i, 'pct': 90.0 + i}, 'macd.macd': {'v': 1.0, 'pct': 42.0 + 5 * i}}, '1D': {'rsi.rsi': {'v': 70.0 + i, 'pct': 90.0 + i}}})  # what was kept of the daily candle is not compared
    every = says(gateway, 'read_cases')
    assert 'the longs of all AI traders: 9 won, 10 lost' in every and 'the shorts of all AI traders: 0 won, 0 lost' in every
    assert '- RSI on 1h: middle of the winners p14, of the losers p94' in every and '- MACD' not in every and '2 readings were compared; about 0 would differ this much by chance alone, and 1 do.' in every


def test_longs_and_shorts_are_never_compared_together():
    """a high RSI that carried the longs hurt the shorts: mixed, nothing would stand out, or the wrong thing"""
    from app import cases
    made = [{'side': side, 'result_r': 1. if won else -1., 'frames': {'1h': {'rsi.rsi': {'v': 50., 'pct': (80. if won == (side == 'long') else 20.) + i}}}} for side in ('long', 'short') for won in (True, False) for i in range(9)]
    said = cases.compared_text(made, None).split('\n\n')
    assert len(said) == 2 and 'the longs' in said[0] and 'middle of the winners p84, of the losers p24' in said[0] and 'the shorts' in said[1] and 'middle of the winners p24, of the losers p84' in said[1]


def strategy_of(database, trader, name):
    [(s,)] = rows(database, f"SELECT strategy_id FROM ai_trader.strategy WHERE trader = '{trader}' AND name = '{name}' ORDER BY version DESC LIMIT 1")
    return s


def traded(database, trader, strategy, ticker='CRYPTO:BTC', opened='30 hours', ended=None, r=-.5):
    """a position, or one that ended so long ago"""
    with psycopg.connect(database['owner'], autocommit=True) as c:
        c.execute('INSERT INTO ai_trader.account (trader) VALUES (%s) ON CONFLICT DO NOTHING', (trader,))
        d = c.execute("INSERT INTO ai_trader.decision (trader, action, ticker, side, strategy_id, price, candle_closed_at, stop, target, risk_pct, reasons) VALUES (%s, 'open', %s, 'long', %s, 100, now(), 98, 106, 0.25, 'Shorts were trapped below the price.') RETURNING decision_id",
                      (trader, ticker, strategy)).fetchone()[0]
        over = (f"now() - interval '{ended}'", '99', "'stop'", str(25 * r), str(r), '0') if ended else ('NULL',) * 6
        return c.execute(f"""INSERT INTO ai_trader.trade (trader, decision_id, ticker, side, strategy_id, tested, status, risk_pct, stop, target, first_stop, entry_at, entry, quantity, risk_usd, leverage, price, ended_at, exit, ended_by, result_usd, result_r, fees_usd, read_to)
            VALUES (%s, %s, %s, 'long', %s, false, '{'closed' if ended else 'open'}', 0.25, 98, 106, 98, now() - interval '{opened}', 100, 1, 25, 0.1, 100, {', '.join(over)}, now()) RETURNING trade_id""", (trader, d, ticker, strategy)).fetchone()[0]


def test_what_holds_is_told_until_it_is_traded_and_what_almost_does_too(gateway, database):
    """the user 2026-12-29: "strategi itu harus AI yang menentukan boleh diluncurkan atau tidak": told, no more; of ideas that lack one thing: "Tapi ide lama kan bisa diganti sedikit" """
    t = 'claude-holds'
    n = int(says(gateway, 'register_experiment', trader=t, **{**IDEA, 'tickers': [BTC, 'CRYPTO:HYPE']}).split()[1])
    good = dict(without_signal_pct=.1, ci_low_pct=.2)
    said = says(gateway, 'finish_experiment', trader=t, experiment_id=n, note='It holds on BTC and nearly on HYPE.', results=results(one(BTC, 21, 55, .6, **good), one('CRYPTO:HYPE', 44, 60, .9, **{**good, 'ci_low_pct': -1.})))
    assert 'Both hold for A on BTC' in said and 'One is missing for A on HYPE (73% of the interval is above 0, not 80%): one thing changed may be worth another test.' in said
    journal = says(gateway, 'read_journal', trader=t)
    assert f'- Experiment {n}, rule A, BTC 1h: 21 trades' in journal.split('# MEETS YOUR')[1].split('\n#')[0] and f'- Experiment {n}, rule A, HYPE 1h: 44 trades' in journal.split('# ALMOST')[1].split('\n#')[0]
    s = dict(trader=t, name='it_holds', rules='Long at the next open when rsi crosses above 40 on 1h.', reason='The test held on BTC.', experiments=[dict(experiment=n, rule='A')])
    says(gateway, 'save_strategy', **s, entry={**RULE, 'side': 'long', 'tickers': ['CRYPTO:HYPE']})
    says(gateway, 'save_strategy', **s, **counted(database, t, 'it_holds'))
    assert '# MEETS YOUR' in says(gateway, 'read_journal', trader=t), 'another coin than the one it holds on'
    says(gateway, 'save_strategy', **s, launch=False, entry={**RULE, 'side': 'long', 'tickers': [BTC]})
    assert '# MEETS YOUR' in says(gateway, 'read_journal', trader=t), 'its AI doubts it still'
    says(gateway, 'save_strategy', **s, **counted(database, t, 'it_holds'))
    journal = says(gateway, 'read_journal', trader=t)
    assert '# MEETS YOUR' not in journal and '# ALMOST' in journal


def test_the_account_says_the_limits_and_each_trade_by_its_number(gateway, database):
    """2026-12-29, "Hanya syart ini ya" """
    t = 'claude-lane'
    s = dict(trader=t, name='covering', rules='Long when shorts close and the price is above EMA 20.', reason='An idea that was never tested so far.')
    refuses(gateway, 'save_strategy', 'hold_hours', **s, hold_hours=0)
    refuses(gateway, 'save_strategy', 'no trade 999999 that has ended', **s, trades=[999999])
    says(gateway, 'save_strategy', **s, hold_hours=48)
    n = traded(database, t, strategy_of(database, t, 'covering'))
    account = says(gateway, 'read_account', trader=t)
    assert ('What holds for a trade, and nothing else does: at most 3% of the balance at risk; worth at least 1x the balance, unless that would risk more; all together at most 25x; closed by EDGE after 168 hours at the latest. Any number of positions, also of one coin. 30 calls a day') in account
    assert f'- Trade {n}: long CRYPTO:BTC by covering v1, in at 100' in account and 'open 30 h of at most 48' in account and 'untested' not in account and 'trial' not in account
    entry = opens(database, t, strategy='covering')
    says(gateway, 'submit_decision', **entry, ticker=BTC, risk_pct=.25)
    says(gateway, 'submit_decision', **entry, ticker=BTC)
    assert [round(r, 3) for r, in rows(database, f"SELECT risk_pct FROM ai_trader.decision WHERE trader = '{t}' ORDER BY decision_id DESC LIMIT 2")] == [2.198, .25], 'none named: that of the least position, 2 % to the stop and the costs'
    refuses(gateway, 'submit_decision', 'at most 3%', **entry, ticker=BTC, risk_pct=3.1)
    refuses(gateway, 'submit_decision', 'The price itself confirms nothing', **{**entry, 'confirmed_by': [dict(indicator='price', timeframe='1h')]}, ticker=BTC)
    late = traded(database, t, strategy_of(database, t, 'covering'), opened='50 hours')
    assert 'open 50 h of at most 48' not in (account := says(gateway, 'read_account', trader=t)) and 'ITS TIME IS OVER' in account
    move = dict(trader=t, action='adjust', ticker=BTC, stop=99., reasons=WHY)
    with psycopg.connect(database['owner'], autocommit=True) as c:
        c.execute('UPDATE ai_trader.trade SET quantity = 100 WHERE trade_id = %s', (n,))
    refuses(gateway, 'submit_decision', 'At a stop of 97 this trade would lose more than 3% of the balance. The farthest its stop may stand is 97.197', **{**move, 'stop': 97.}, trade_id=n)
    says(gateway, 'submit_decision', **{**move, 'stop': 97.5}, trade_id=n)
    refuses(gateway, 'submit_decision', 'belong to an entry or an adjust', **{k: v for k, v in move.items() if k != 'stop'} | dict(action='close', by_rule=False, near_stop_pct=1), trade_id=n)
    refuses(gateway, 'submit_decision', 'adjust needs a new stop, a new target, near_stop_pct', **{k: v for k, v in move.items() if k != 'stop'}, trade_id=n)
    refuses(gateway, 'submit_decision', f'You hold 2 of CRYPTO:BTC: say which in trade_id. {n}, long by covering; {late}, long by covering.', **move)
    refuses(gateway, 'submit_decision', 'You hold no trade 999999 in CRYPTO:BTC', **move, trade_id=999999)
    refuses(gateway, 'submit_decision', 'an entry gets its own', **entry, ticker=BTC, trade_id=n)
    says(gateway, 'submit_decision', **move, trade_id=n, near_target_pct=1.5)
    assert rows(database, f"SELECT trade_id, near_stop_pct, near_target_pct FROM ai_trader.decision WHERE trader = '{t}' AND action = 'adjust' ORDER BY decision_id DESC LIMIT 1") == [(n, None, 1.5)]
    with psycopg.connect(database['owner'], autocommit=True) as c:
        c.execute("UPDATE ai_trader.trade SET status = 'closed', ended_at = now(), exit = 98, ended_by = 'time', result_usd = -25, result_r = -1, fees_usd = 0 WHERE trade_id = ANY(%s)", ([n, late],))
    says(gateway, 'save_strategy', **{**s, 'reason': 'Both were stopped while BTC fell.'}, trades=[n, late], hold_hours=24)
    assert f'Why this version (after trade {n}, {late}): Both were stopped' in says(gateway, 'read_journal', trader=t) and 'v2 (active' in says(gateway, 'read_journal', trader=t, strategy='covering') and 'Closed after 24 hours at the latest' in says(gateway, 'read_journal', trader=t, strategy='covering')
    account = says(gateway, 'read_account', trader=t)
    assert '- covering v1: 2 trades' in account and 'covering v2' not in account and 'its time was over' in account, 'what an earlier version made is not the new one\'s'


def test_a_test_may_ask_for_every_indicator(gateway):
    """which of them matter most can only be asked of all; it was 12 at most, a limit nobody had been told of (2026-12-29)"""
    n = int((text := says(gateway, 'register_experiment', trader='claude-ten', **{**IDEA, 'indicators': ['all']})).split()[1])
    from fake_worker import OUTS
    assert set(httpx.get(fetch(text)).text.splitlines()[0].split(',')) == {'time', 'open', 'high', 'low', 'close', 'volume', *(f'{k}.{o["k"]}' for k, outs in OUTS.items() for o in outs if not o.get('late'))}
    many = [dict(rule=f'rule {i}', coins=[one(BTC, 41, 43.9, -.12)]) for i in range(30)]
    assert 'is finished: the two figures hold on 0 of 30 (a rule on a coin). ' in says(gateway, 'finish_experiment', trader='claude-ten', experiment_id=n, results=many, note='Thirty distances of the stop side by side.')


def test_the_report_holds_every_signal_and_trade_with_what_stood_at_the_entry(gateway, database):
    """the user 2026-12-29: "Ini kan semuanya harus ditinjau dan direview kembali. Untuk biar bisa belajar AI-nya", drafts too"""
    import csv
    import io
    t = 'claude-report'
    says(gateway, 'save_strategy', trader=t, name='the_draft', rules='Short the second push once longs were liquidated.', reason='Shorts that were trapped have closed.')
    s = strategy_of(database, t, 'the_draft')
    old, held = traded(database, t, s, opened='80 hours', ended='70 hours', r=1.5), traded(database, t, s, 'CRYPTO:HYPE')
    frames = lambda v: json.dumps({'frames': {'15m': {'rsi.rsi': {'v': v, 'pct': 91.5}, 'dv_trap.bar_l': {'on': True}, 'sma.sma': {'v': -8.1, 'pct': 3}}}, 'btc': {'15m': {'rsi.rsi': {'v': 50}}}})          # noqa: E731
    with psycopg.connect(database['owner'], autocommit=True) as c:
        c.execute("INSERT INTO ai_trader.trade_moment (trade_id, moment, at, figures) VALUES (%s, 'entry', now(), %s), (%s, 'exit', now(), %s), (%s, 'after', now(), %s)",
                  (old, frames(31), old, json.dumps({'frames': {}, 'way': {'hours': 10, 'best_r': 2.1, 'worst_r': -.4}}), old, json.dumps({'frames': {}, 'h24': 3.5, 'best_r': 4})))
        c.execute("INSERT INTO ai_trader.signal (trader, strategy_id, ticker, side, timeframe, at, answer, answered_at, decision_id, figures, figures_at) SELECT %s, %s, 'CRYPTO:HYPE', 'long', '15m', now(), 'taken', now(), decision_id, %s, now() FROM ai_trader.trade WHERE trade_id = %s", (t, s, frames(40), held))
        c.execute("INSERT INTO ai_trader.signal (trader, strategy_id, ticker, side, timeframe, at, answer, why_not, answered_at, figures, figures_at, entry, exit, ended_by, ended_at, result_r) VALUES (%s, %s, 'CRYPTO:BTC', 'short', '15m', now(), 'passed', 'not_launched', now(), %s, now(), 100, 97, 'target', now(), 1.2)", (t, s, frames(66)))
    account = says(gateway, 'read_account', trader=t)
    assert '- the_draft v1, NOT LAUNCHED: 2 signals, 1 ended, 1 of them won (100%), +1.20 R each; 1 gone in for, 1 not (+1.20 R)' in account and '# Your report, to learn from' in account
    link = fetch(account)
    got = list(csv.DictReader(io.StringIO(httpx.get(link).text)))
    assert [(r['status'], r['ticker'], r['strategy'], r['15m.rsi.rsi'], r['15m.rsi.rsi.pct30d'], r['15m.dv_trap.bar_l'], r['btc.15m.rsi.rsi']) for r in got] == [
        ('closed', 'CRYPTO:BTC', 'the_draft', '31', '91.5', '1', ''), ('open', 'CRYPTO:HYPE', 'the_draft', '40', '91.5', '1', '50'), ('draft', 'CRYPTO:BTC', 'the_draft', '66', '91.5', '1', '50')]
    assert got[0]['15m.sma.sma.away_pct'] == '-8.1' and '15m.sma.sma' not in got[0], 'the distance from a line is not named as the line, which history.csv gives'
    assert (got[0]['result_r'], got[0]['way_best_r'], got[0]['after_h24'], got[2]['rule_result_r'], got[2]['why_not'], got[1]['trade_id']) == ('1.5', '2.1', '3.5', '1.2', 'not_launched', str(held))
    assert httpx.get(link, headers={'accept-encoding': 'gzip'}).headers['content-encoding'] == 'gzip' and httpx.get(link.replace('by=' + t, 'by=claude-1')).status_code == 401
    assert httpx.get(fetch(says(gateway, 'read_account', trader='claude-lane'))).status_code == 200, 'also where nothing came of anything yet'


def test_what_is_unusual_is_told_with_the_condition_to_write(gateway):
    said = says(gateway, 'read_unusual')
    assert 'at the 15m closes' in said and 'Liquidations, unusually many longs liquidated' in said and '(dv_liquidations.bar_l, value crosses_above 0.5), 15.4 a day. NOW: HYPE' in said and '(rsi.rsi, value crosses_below 30)' in said
    refuses(gateway, 'read_unusual', 'not a timeframe', timeframe='2h')


def test_a_strategy_is_judged_after_ten_trades_and_after_twenty(gateway, database):
    t = 'claude-ten'
    says(gateway, 'save_strategy', trader=t, name='often', rules='PERCOBAAN. Long when shorts close and the price is above EMA 20.', reason='An idea that was never tested so far.')
    s = strategy_of(database, t, 'often')
    for i in range(9):
        traded(database, t, s, opened='90 hours', ended=f'{60 - i} hours')
    judge = lambda: 'Strategies to judge' in says(gateway, 'read_journal', trader=t)  # noqa: E731
    assert not judge()
    traded(database, t, s, opened='90 hours', ended='20 hours')
    assert '- often v1: 10 trades, 0 won, -0.50 R a trade, -$125.00' in says(gateway, 'read_journal', trader=t)
    says(gateway, 'write_note', trader=t, kind='observation', text='The market is quiet.')
    assert judge(), 'a note about something else settles nothing'
    says(gateway, 'write_note', trader=t, kind='lesson', text='often after 10 trades: it goes in too late.')
    assert not judge()
    for i in range(10):
        traded(database, t, s, opened='90 hours', ended='0 seconds')
    assert judge(), 'the twentieth asks again'
    says(gateway, 'save_strategy', trader=t, name='often', rules='PERCOBAAN. Long when shorts close, two candles earlier.', reason='Twenty trades lost: it goes in earlier.')
    assert not judge(), 'a new version begins its own count'


def test_what_the_price_did_after_a_ring_nobody_traded_is_told(gateway, database):
    t = 'claude-rung'
    says(gateway, 'save_alarm', trader=t, **ALARM)
    with psycopg.connect(database['owner'], autocommit=True) as c:
        c.execute('INSERT INTO ai_trader.account (trader) VALUES (%s) ON CONFLICT DO NOTHING', (t,))
        a = c.execute('SELECT alarm_id FROM ai_trader.alarm WHERE trader = %s', (t,)).fetchone()[0]
        for ticker in ('CRYPTO:HYPE', 'CRYPTO:BTC'):
            r = c.execute("INSERT INTO ai_trader.alarm_ring (alarm_id, trader, at, tickers, words, run_id) VALUES (%s, %s, now() - interval '4 days', ARRAY[%s]::text[]::ai_trader.ticker[], 'x', NULL) RETURNING ring_id", (a, t, ticker)).fetchone()[0]
            c.execute('INSERT INTO ai_trader.ring_after (ring_id, ticker, h24_pct, h48_pct, h72_pct, high_pct, low_pct) VALUES (%s, %s, 2.14, NULL, -3.3, 4, -5)', (r, ticker))
    assert 'Rings you did not trade, and the price after: BTC ' in (said := says(gateway, 'read_account', trader=t)) and '+2.1% after 24 h, -3.3% after 72 h (between -5.0% and +4.0%)' in said
    says(gateway, 'save_alarm', trader=t, **{**ALARM, 'reason': 'The same, said better.'})
    assert 'Rings you did not trade' in says(gateway, 'read_account', trader=t), 'a new version of the alarm forgets nothing'


RULE = dict(side='short', timeframe='1h', tickers=['CRYPTO:HYPE'], stop_atr=3, target_atr=3.9, conditions=[dict(indicator='price', op='above', than=dict(indicator='price', output='high', over=dict(how='max', n=3), before=1)), dict(indicator='rsi', op='above', level=50, within=24)],
            setup=dict(within=6, conditions=[dict(indicator='dv_liquidations', output='bar_l', op='above', level=0)]))


def test_the_entry_rule_of_a_strategy_is_saved_for_edge_to_go_in_by(gateway, database, fake):
    """the user 2026-12-29: "Kalau Edge sudah mendeteksi syaratnya dipakai oleh AI, nanti langsung masuk" """
    t = 'claude-signal'
    s = dict(trader=t, name='second_push', rules='Short the second push once longs were liquidated.', reason='Shorts that were trapped have closed.')
    with psycopg.connect(database['owner'], autocommit=True) as c:
        c.execute('INSERT INTO ai_trader.account (trader) VALUES (%s) ON CONFLICT DO NOTHING', (t,))
    refuses(gateway, 'save_strategy', 'To launch it give entry', **s, launch=True)
    said = says(gateway, 'save_strategy', **s)
    assert 'without an entry rule' in said and 'NO ENTRY RULE' in says(gateway, 'read_journal', trader=t)
    refuses(gateway, 'save_strategy', 'Risk Reward is 1.00', **s, entry={**RULE, 'target_atr': 3})
    refuses(gateway, 'save_strategy', 'reads the candle of the step before', **s, entry={**RULE, 'setup': None, 'conditions': [dict(indicator='price', op='above', than=dict(indicator='price', output='high', setup=True))]})
    refuses(gateway, 'save_strategy', 'may lose at most 3%', **s, entry={**RULE, 'risk_pct': 4})
    refuses(gateway, 'save_strategy', 'may lose at most 3%', **s, entry={**RULE, 'risks': {'CRYPTO:HYPE': 9}})
    refuses(gateway, 'save_strategy', 'not a coin of this rule', **s, entry={**RULE, 'risks': {BTC: 1}})
    said = says(gateway, 'save_strategy', **s, entry={**RULE, 'risk_pct': 1.5, 'risks': {'CRYPTO:HYPE': 2.5}, 'near_stop_pct': 1, 'near_target_pct': 0}, hold_hours=72)
    assert ('short HYPE at the 1h close where all of this is true: Price: above Price, high, the highest of 3 candles, 1 candle before; RSI: above 50 (at one of the last 24 candles); '
            'first, on one of the 6 candles before: Liquidations, unusually many longs liquidated: above 0. Stop 3 ATR, target 3.9 ATR from the entry, 1.5% at risk, more where the least position risks more (HYPE 2.5%), calls you 1% from its stop. NOT LAUNCHED: its signals are written down and followed, nothing is traded.') in said and 'it would have come true at 130 closes, 1.4 a day; ' in said, said
    assert 'true already for HYPE: that is no new signal; the next one is written down when it comes true again.' in said
    assert fake.rehearsed['quiet_seconds'] == 300 and fake.rehearsed['alarm']['setup'] == {'within': 6, 'conditions': [dict(indicator='dv_liquidations', output='bar_l', compare='value', op='above', level=0)]}
    assert fake.rehearsed['alarm']['conditions'][0] == dict(indicator='price', output=None, compare='value', op='above', level=None, than=dict(indicator='price', output='high', over=dict(how='max', n=3), before=1))
    account = says(gateway, 'read_account', trader=t)
    assert 'NO ENTRY RULE' not in says(gateway, 'read_journal', trader=t) and '"second_push" v2 (HYPE, 1h; all of: Price: above' in account and 'The entry rule of a strategy that is NOT LAUNCHED: its signals are written down, nothing is traded. Not true yet since it was set' in account
    refuses(gateway, 'remove_alarm', 'is the entry rule of your strategy', trader=t, name='second_push', reason='It rings too much.')
    refuses(gateway, 'save_alarm', 'change it with save_strategy', trader=t, name='second_push', timeframe='1h', conditions=[dict(indicator='rsi', op='above', level=70)], reason='Another one.')
    said = says(gateway, 'save_strategy', **s, **counted(database, t, 'second_push'))
    assert 'with the entry rule of the version before' in said and 'LAUNCHED: EDGE goes in by itself whenever it comes true. ' in said and 'EDGE does not go in there now: it waits' in said, 'a version without one keeps it'
    assert 'EDGE goes in by itself' in says(gateway, 'save_strategy', **s) and 'second_push v4 (LAUNCHED' in says(gateway, 'read_journal', trader=t) and 'The entry rule of that strategy: EDGE goes in by itself.' in says(gateway, 'read_account', trader=t), 'one that says nothing of it stays launched'
    # an entry of its own on a point: the distances are the engine's to lay from the price it goes in at, the risk is that of its strategy, and it names what confirms it
    own = opens(database, t, side='short', stop=3, target=3.9, ticker='CRYPTO:HYPE', strategy='second_push')
    refuses(gateway, 'submit_decision', 'at least one technical indicator', **{**own, 'confirmed_by': []})
    said = says(gateway, 'submit_decision', **own)
    assert 'open short CRYPTO:HYPE at 100' in said and 'Risk Reward 1.30' in said and 'move with the price it goes in at' in said, said
    with psycopg.connect(database['owner'], row_factory=dict_row) as c:
        d = c.execute('SELECT * FROM ai_trader.decision WHERE trader = %s ORDER BY decision_id DESC LIMIT 1', (t,)).fetchone()
        assert (d['stop'], round(d['target'], 6), d['stop_distance'], round(d['target_distance'], 6), d['timeframe'], d['risk_pct'], d['by_edge'], d['signal_id'], d['near_stop_pct']) == (106, 92.2, 6, 7.8, '1h', 2.5, False, None, 1)
    # a chance the AI saw and left
    refuses(gateway, 'pass_signals', 'side', trader=t, passes=[dict(ticker=BTC, why_not='ran', reasons='It had gone two ATR before I saw it.')])
    said = says(gateway, 'pass_signals', trader=t, passes=[dict(ticker=BTC, side='long', timeframe='1h', why_not='ran', reasons='It had gone two ATR before I saw it.')])
    assert said.startswith('1 written down as left: long BTC (ran).')
    with psycopg.connect(database['owner'], row_factory=dict_row) as c:
        [b] = c.execute("SELECT * FROM ai_trader.decision WHERE trader = %s AND action = 'pass' ORDER BY decision_id", (t,)).fetchall()
        assert b['signal_id'] is None and (b['stop_distance'], b['target_distance']) == (5, 6), 'followed with the usual plan where none is named'
    assert 'Handed over' in says(gateway, 'hand_over', trader=t, saw='Nothing holds a handoff back.', positions='HYPE short goes in at the next candle.')
    assert '(ran)' not in says(gateway, 'read_journal', trader=t), 'what was left stands in the account, not among the decisions'
    assert 'is saved as retired' in says(gateway, 'save_strategy', **s, retired=True) and 'second_push' not in says(gateway, 'read_account', trader=t).split('# Your alarms')[1], 'its entry rule goes with it'


def test_one_session_of_an_ai_works_at_a_time(gateway, database):
    """the user 2026-12-30: "Beresin aja di 1 sesi": a session that had handed over worked on beside the next one, and its second handoff was booked as the answer to the owner"""
    t, note = 'claude-session', dict(kind='observation', text='Longs give up on HYPE.')
    with psycopg.connect(database['owner'], autocommit=True) as c:
        run = lambda: c.execute("INSERT INTO ai_trader.run (trader, called_at, reasons) VALUES (%s, clock_timestamp(), '[]') RETURNING run_id", (t,)).fetchone()[0]     # noqa: E731
        came = lambda n, words: c.execute('INSERT INTO ai_trader.added (run_id, words) VALUES (%s, %s)', (n, words))      # noqa: E731
        says(gateway, 'write_note', trader=t, call=0, **note)
        first = run()
        for wrong in (0, first - 1, first + 1):
            refuses(gateway, 'write_note', f'Call {first}, woken at ', trader=t, call=wrong, **note)
        refuses(gateway, 'write_note', f'If you are the one it woke, give call {first}. If not, stop here', trader=t, call=0, **note)
        assert 'NEW' not in says(gateway, 'write_note', trader=t, call=first, **note)
        # what comes meanwhile stands under the next answer, of a reading once, and is given for sure with what the session itself writes
        came(first, 'Your alarm "near" rang.')
        read = says(gateway, 'read_journal', trader=t)
        assert read.endswith(f'# NEW since call {first} began\n- Your alarm "near" rang.') and 'NEW since' not in says(gateway, 'read_journal', trader=t)
        came(first, 'Your owner asks for this call: lihat PEPE')
        assert says(gateway, 'read_account', trader=t).endswith('began\n- Your owner asks for this call: lihat PEPE'), 'only what is new since'
        refuses(gateway, 'hand_over', 'Not yet: see to this first, or say in saw why you leave it. Then hand over again.', trader=t, call=first, saw='Nothing stands out on any coin.')
        assert c.execute('SELECT count(*) FROM ai_trader.added WHERE run_id = %s AND told_at IS NULL', (first,)).fetchone()[0] == 0 and not c.execute('SELECT 1 FROM ai_trader.handoff WHERE trader = %s', (t,)).fetchall()
        came(first, 'Trade 9 ended.')
        assert says(gateway, 'write_note', trader=t, call=first, **note).endswith(f'# NEW since call {first} began\n- Trade 9 ended.')
        assert 'Handed over' in says(gateway, 'hand_over', trader=t, call=first, saw='PEPE was looked at as well.')
        # over is over: the same session writes nothing more, whether or not the next one is at work; one its owner began by hand may, while none is
        for tool, given in (('write_note', note), ('hand_over', dict(saw='A second handoff of the same session.'))):
            refuses(gateway, tool, f'Call {first} is over: it handed over', trader=t, call=first, **given)
        says(gateway, 'write_note', trader=t, call=0, **note)
        second = run()
        refuses(gateway, 'hand_over', f'Call {second}, woken at ', trader=t, call=first, saw='A second handoff of the same session.')
        assert 'Handed over' in says(gateway, 'hand_over', trader=t, call=second, saw='The answer to what this one was called for.')
        assert [h[0] for h in c.execute('SELECT saw FROM ai_trader.handoff WHERE trader = %s ORDER BY handoff_id', (t,))] == ['PEPE was looked at as well.', 'The answer to what this one was called for.']


def test_a_rule_of_several_steps_with_a_choice_and_a_change_in_percent(gateway, database, fake):
    """what the AIs said stood in their way (2026-12-30): a pattern of three steps, a change in percent, "or", one position a coin"""
    t, high = 'claude-steps', dict(indicator='price', output='high', setup=True)
    with psycopg.connect(database['owner'], autocommit=True) as c:
        c.execute('INSERT INTO ai_trader.account (trader) VALUES (%s) ON CONFLICT DO NOTHING', (t,))
    fall, flush, weak = dict(indicator='price', op='below', level=-5, over=dict(how='change_pct', n=72)), dict(indicator='dv_liquidations', output='bar_l', op='above', level=0), dict(indicator='rsi', op='below', level=30)
    rule = dict(side='short', timeframe='1h', stop_atr=3, target_atr=4.5, one_at_a_time='coin', near_stop_pct=1, conditions=[dict(indicator='price', op='below', than=dict(indicator='price', output='low', setup=True, before=2))],
                setup=[dict(within=12, conditions=[{**flush, 'or': [weak, fall]}]), dict(within=6, conditions=[dict(indicator='price', op='above', than=high)])])
    s = dict(trader=t, name='failed_bounce', reason='The bounce after a flush is sold.')
    refuses(gateway, 'save_strategy', 'Give rules: there is no earlier version', **s, entry=rule)
    said = says(gateway, 'save_strategy', **s, rules='A flush, a bounce, and its failure.', entry=rule)
    assert ('Price: below Price, low 2 candles before the candle of the setup; first, on one of the 6 candles before: Price: above Price, high at the candle of the setup; and before that first, on one of the 12 candles before: '
            'Liquidations, unusually many longs liquidated: above 0, OR RSI: below 30, OR Price, its change over 72 candles in %: below -5%') in said, said
    price = lambda **k: {'indicator': 'price', 'output': None, 'compare': 'value', **k}      # noqa: E731
    asked = fake.rehearsed['alarm']
    assert asked['conditions'] == [price(op='below', level=None, than={'indicator': 'price', 'output': 'low', 'before': 2, 'setup': True})] and asked['setup'] == {'within': 6, 'conditions': [price(op='above', level=None, than={'indicator': 'price', 'output': 'high', 'setup': True})],
        'setup': {'within': 12, 'conditions': [{'indicator': 'dv_liquidations', 'output': 'bar_l', 'compare': 'value', 'op': 'above', 'level': 0, 'or': [{'indicator': 'rsi', 'output': 'rsi', 'compare': 'value', 'op': 'below', 'level': 30}, price(op='below', level=-5, over={'how': 'change_pct', 'n': 72})]}]}}
    refuses(gateway, 'save_strategy', 'reads the candle of the step before', **s, entry={**rule, 'setup': [dict(within=12, conditions=[dict(indicator='price', op='above', than=high)])]})
    refuses(gateway, 'save_strategy', '9 conditions, those of setup and of or among them: at most 8', **s, entry={**rule, 'setup': None, 'conditions': [{**weak, 'or': [weak, weak]}] * 3})
    # one value alone: all else stays, in the words too, and the whole of it can be read back in the form it is given in
    said = says(gateway, 'save_strategy', **s, entry=dict(risk_pct=1.5, tickers=['CRYPTO:HYPE'], setup=None))
    assert 'v2 is saved, with the conditions of the version before, changed: tickers none -> HYPE; risk_pct none -> 1.5: short HYPE at the 1h close' in said and '1.5% at risk, more where the least position risks more, calls you 1% from its stop' in said and fake.rehearsed['alarm']['setup'] == asked['setup'], said
    whole = says(gateway, 'read_journal', trader=t, strategy='failed_bounce')
    assert 'A flush, a bounce, and its failure.\nv2: tickers none -> HYPE; risk_pct none -> 1.5.' in whole
    again = json.loads(whole.split('in the form save_strategy takes\n')[1])
    assert again['one_at_a_time'] == 'coin' and [x['within'] for x in again['setup']] == [12, 6]
    says(gateway, 'save_strategy', **s, entry=again)
    with psycopg.connect(database['owner'], row_factory=dict_row) as c:
        one, two, three = (r['entry'] for r in c.execute('SELECT entry FROM ai_trader.strategy WHERE trader = %s ORDER BY version', (t,)))
        assert two == three == {**one, 'coins': ['CRYPTO:HYPE'], 'risk_pct': 1.5}, 'what is read back and given again is the same rule'
    says(gateway, 'save_strategy', **s, entry=dict(near_stop_pct=0))
    refuses(gateway, 'save_strategy', 'Risk Reward is 1.00', **s, entry=dict(target_atr=3))
    refuses(gateway, 'save_strategy', 'belong to the conditions', **s, entry=dict(timeframe='4h'))
    refuses(gateway, 'save_strategy', 'there is no entry rule of an earlier version', trader=t, name='another_one', rules='A rule of twenty letters.', reason='A reason of twenty letters.', entry=dict(risk_pct=1))
    refuses(gateway, 'save_strategy', 'With conditions also give side, stop_atr', **s, entry=dict(timeframe='1h', target_atr=3, conditions=[weak]))


def test_a_wrong_name_is_answered_with_the_one_it_was_meant_for(gateway):
    """17 refusals of 2026-12-29 were guessed names, and none said which was right"""
    alarm = lambda name: dict(trader='claude-steps', name='guessed', timeframe='1h', reason='To look at it.', conditions=[dict(indicator=name, op='above', level=1)])      # noqa: E731
    for wrong, right in (('dv_liquidation', 'dv_liquidations'), ('cvd', 'dv_cvd_futures'), ('RSI14', 'rsi'), ('absorption', 'dv_bubbles'), ('liquidations_long', 'dv_liquidations')):
        refuses(gateway, 'save_alarm', f'{wrong!r} is not an indicator. Do you mean {right}', **alarm(wrong))
    refuses(gateway, 'save_alarm', "'zzz' is not an indicator. list_indicators without a name gives all of them", **alarm('zzz'))
    # every tool that is given one answers alike (claude-6, 2026-12-30: bollinger_percent_b, refused by register_experiment without the right one)
    meant = "'dv_liquidation' is not an indicator. Do you mean dv_liquidations"
    refuses(gateway, 'read_recent', meant, ticker=BTC, timeframe='1h', indicators=['dv_liquidation'])
    refuses(gateway, 'register_experiment', meant, hypothesis='Forced sellers are done there.', rules='Long at the next open, out after a day.', tickers=[BTC], timeframe='1h', indicators=['rsi', 'dv_liquidation'])
    refuses(gateway, 'list_indicators', meant, indicator='dv_liquidation')


def test_a_condition_beside_another_coin(gateway, fake):
    """the user 2026-12-30: "Membandingkan 2 coin ok"; the hour and the day were turned down: they are shown, and no condition"""
    s = dict(trader='claude-beside', name='weaker', rules='Short a coin that falls faster than BTC.', reason='Its buyers left while BTC stood.')
    pct = lambda n: dict(how='change_pct', n=n)      # noqa: E731
    weaker = dict(indicator='price', over=pct(72), op='below', level=-5, than=dict(indicator='price', over=pct(72), ticker=BTC))
    said = says(gateway, 'save_strategy', **s, entry=dict(side='short', timeframe='1h', stop_atr=2, target_atr=3, tickers=['CRYPTO:HYPE'], conditions=[weaker]))
    assert 'Price, its change over 72 candles in %: below Price of BTC, its change over 72 candles in %' in said, said
    assert fake.rehearsed['alarm']['conditions'] == [dict(indicator='price', output=None, compare='value', op='below', level=-5, over=pct(72), than=dict(indicator='price', output=None, over=pct(72), ticker=BTC))]
    refuses(gateway, 'save_strategy', "'CRYPTO:NO' is not a coin that is read", **s, entry=dict(side='short', timeframe='1h', stop_atr=2, target_atr=3, conditions=[{**weaker, 'than': dict(indicator='price', ticker='CRYPTO:NO')}]))
    for output in ('hour', 'weekday'):
        refuses(gateway, 'save_strategy', f'The price is its close, open, high, low, volume, not {output!r}', **s, entry=dict(side='short', timeframe='1h', stop_atr=2, target_atr=3, conditions=[dict(indicator='price', output=output, op='above', level=13)]))
    assert 'more than 90% of the others in the window are lower' in says(gateway, 'list_indicators', indicator='rsi')


def test_whatever_was_ever_written_can_be_found(gateway, database):
    """45 notes to avoid stood nowhere (claude-1, 2026-12-29), and older tests, decisions and handovers were cut off"""
    t, words = 'claude-finds', 'Long PUMP after 3 red days loses 0.4% a trade'
    with psycopg.connect(database['owner'], autocommit=True) as c:
        first = c.execute("INSERT INTO ai_trader.note (trader, created_at, kind, ticker, text) VALUES (%s, now() - interval '9 days', 'avoid', 'CRYPTO:HYPE', %s) RETURNING note_id", (t, words + ' (100%_sure).')).fetchone()[0]
        c.execute("INSERT INTO ai_trader.note (trader, kind, text) SELECT %s, 'avoid', 'Absorption number ' || n || ' leads nowhere: ' || repeat('it was tried coin by coin. ', 18) FROM generate_series(1, 50) n", (t,))
        c.execute("INSERT INTO ai_trader.handoff (trader, created_at, saw) VALUES (%s, now() - interval '9 days', 'The basis of PUMP stood at its lowest.'), (%s, now(), 'Nothing new was seen this time.')", (t, t))
    try:
        journal = says(gateway, 'read_journal', trader='claude-2')
        assert f'\n{first} HYPE: {words}' in journal and 'Before them, what each begins with: read_journal with find opens any of them' in journal and '100%_sure' in journal, 'every one of them is named at least'
        found = says(gateway, 'read_journal', trader='claude-2', find='pump RED')
        assert f'- {first} avoid, CRYPTO:HYPE ({t}, ' in found and '(100%_sure).' in found and found.startswith("What holds 'pump RED', newest first\n\n# What the AI traders say to avoid, 1\n"), found
        assert says(gateway, 'read_journal', trader='claude-2', find=str(first)).count('\n- ') >= 1 and 'basis of PUMP' not in found, 'the handovers of another AI are its own'
        assert 'basis of PUMP' in says(gateway, 'read_journal', trader=t, find='basis')
        # a sign that means "anything" to the database is only a sign here
        assert '100%_sure' in says(gateway, 'read_journal', trader=t, find='100%_s') and 'Nothing holds all of' in says(gateway, 'read_journal', trader=t, find='100%zzz')
        many = says(gateway, 'read_journal', trader=t, find='absorption')
        assert '# What the AI traders say to avoid, 50\n' in many and 'older ones are left out' not in many and len(many) < 50_000
        refuses(gateway, 'read_journal', 'stands by itself', trader=t, find='absorption', strategy='x')
        refuses(gateway, 'read_journal', 'stands by itself', trader=t, find='  ')
    finally:
        with psycopg.connect(database['owner'], autocommit=True) as c:
            c.execute('ALTER TABLE ai_trader.note DISABLE TRIGGER USER')
            c.execute('DELETE FROM ai_trader.note WHERE trader = %s', (t,))
            c.execute('ALTER TABLE ai_trader.note ENABLE TRIGGER USER')


def test_an_account_names_the_version_a_signal_is_of_and_the_chances_still_on_their_way(gateway, database):
    """claude-6, 2026-12-30: "NOT LAUNCHED: 1 signals" of a version that was replaced, while the one in use is launched; and what was left showed only once it had ended"""
    t = 'claude-versions'
    s = dict(trader=t, name='flush', rules='Long where forced sellers are done.', reason='They have to sell, and then nobody does.')
    with psycopg.connect(database['owner'], autocommit=True) as c:
        c.execute('INSERT INTO ai_trader.account (trader) VALUES (%s) ON CONFLICT DO NOTHING', (t,))
        says(gateway, 'save_strategy', **s, entry=RULE)
        says(gateway, 'save_strategy', **s, **counted(database, t, 'flush'))
        ids = [r[0] for r in c.execute('SELECT strategy_id FROM ai_trader.strategy WHERE trader = %s ORDER BY version', (t,))]
        c.execute("INSERT INTO ai_trader.signal (trader, strategy_id, ticker, side, timeframe, at, stop_distance, target_distance, hold_hours, answer, why_not) VALUES (%s, %s, 'CRYPTO:HYPE', 'short', '1h', now() - interval '20 hours', 2, 3, 48, 'passed', 'not_launched')", (t, ids[0]))
        c.execute("INSERT INTO ai_trader.signal (trader, strategy_id, ticker, side, timeframe, at, stop_distance, target_distance, hold_hours, answer, why_not, entry, best_r, worst_r, read_to) VALUES (%s, %s, 'CRYPTO:HYPE', 'short', '1h', now() - interval '3 hours', 2, 3, 48, 'passed', 'ran', 100, 0.8, -0.25, '2026-12-30 03:00+00')", (t, ids[1]))
        c.execute("INSERT INTO ai_trader.signal (trader, ticker, side, timeframe, at, stop_distance, target_distance, hold_hours, answer, why_not) VALUES (%s, 'CRYPTO:BTC', 'long', '1h', now(), 2, 3, 48, 'passed', 'condition')", (t,))
        c.execute("INSERT INTO ai_trader.signal (trader, strategy_id, ticker, side, timeframe, at, stop_distance, target_distance, hold_hours, answer, why_not, entry, exit, ended_at, ended_by, result_r, best_r, worst_r) VALUES (%s, %s, 'CRYPTO:BTC', 'short', '1h', now() - interval '30 hours', 2, 3, 48, 'passed', 'ran', 100, 97, now(), 'target', 1.4, 1.5, -0.1)", (t, ids[1]))
    mine = says(gateway, 'read_account', trader=t)
    assert '- flush v1, since replaced by v2: 1 signals, 0 ended' in mine and '- flush v2: 2 signals, 1 ended' in mine and 'NOT LAUNCHED' not in mine.split('# What your entry rules make')[1].split('\n\n')[0], mine
    left = mine.split('# Chances that were left, and how each goes by the rule\n')[1].split('\n\n')[0].split('\n')
    assert len(left) == 3 and 'long BTC' in left[0] and left[0].endswith('; STILL FOLLOWED') and left[1].endswith('; STILL FOLLOWED: at best +0.80 R, at worst -0.25 R until 2026-12-30 03:00 UTC') and left[2].endswith('; target, +1.40 R'), left


def test_an_entry_that_waits_for_its_price(gateway, database, fake):
    """the user 2026-12-30: "di ticker yang sama, dia juga buat limit sell di atas": the owner's list is counted from the price it waits for, not from the one of the moment"""
    t, coin = 'claude-order', 'CRYPTO:HYPE'
    s = dict(trader=t, name='after_the_bounce', rules='Short where the bounce ends.', reason='Forced buyers are done there.', entry=RULE)
    says(gateway, 'save_strategy', **s)
    with psycopg.connect(database['owner'], row_factory=dict_row, autocommit=True) as c:
        c.execute('INSERT INTO ai_trader.account (trader) VALUES (%s) ON CONFLICT DO NOTHING', (t,))
        c.execute('INSERT INTO ai_trader.engine (trader, ticked_at) VALUES (%s, now())', (t,))
        way = lambda **w: opens(database, t, side='short', stop=3, target=3.9, ticker=coin, strategy='after_the_bounce', enter=w)         # noqa: E731
        fake.at = int(time.time()) // 3600 * 3600              # the close its point is true at: the order is counted from there
        said = says(gateway, 'submit_decision', **way(away_atr=2, within=6))
        until = datetime.fromtimestamp(fake.at + 6 * 3600, timezone.utc)
        assert f'open short CRYPTO:HYPE at 100. It waits for 104, 4.00% above the price of now, until {until:%Y-%m-%d %H:%M} UTC; read_account shows it. Risk Reward 1.30.' in said, said
        d = c.execute('SELECT * FROM ai_trader.decision WHERE trader = %s ORDER BY decision_id DESC LIMIT 1', (t,)).fetchone()
        assert (d['price'], d['enter_at'], d['stop'], round(d['target'], 6), d['stop_distance'], d['enter_until']) == (100, 104, 110, 96.2, 6, until)
        # at a line, and so far from it
        fake.lines = {'sma': {'sma': {'kind': 'line', 'v': 103., 'away': -2.9, 'pct': 50, 'run': 1}}}
        line = {'indicator': 'sma', 'output': 'sma', 'timeframe': '4h'}
        assert 'It waits for 102, 2.00% above' in says(gateway, 'submit_decision', **way(line=line, away_atr=-.5, within=6))
        fake.lines = {}
        refuses(gateway, 'submit_decision', 'The line of its order, SMA on 4h, has no reading now', **way(line=line, within=6))
        fake.at -= 7 * 3600
        refuses(gateway, 'submit_decision', 'would have been taken back by now', **way(away_atr=2, within=6))
        fake.at = None
        refuses(gateway, 'submit_decision', 'at most 3%', **{**way(away_atr=2, within=300), 'risk_pct': 4})
        refuses(gateway, 'submit_decision', 'at least one technical indicator', **{**way(away_atr=2, within=300), 'confirmed_by': []})
        # as the engine keeps it: no position, shown apart, taken back without naming a rule, not moved
        n = c.execute("""INSERT INTO ai_trader.trade (trader, decision_id, created_at, ticker, side, strategy_id, tested, status, risk_pct, stop, first_stop, target, enter_at, enter_until, price) SELECT trader, decision_id, created_at, ticker, side, strategy_id, false, 'entering', 2, stop, stop, target, enter_at, enter_until, 101
            FROM ai_trader.decision WHERE decision_id = %s RETURNING trade_id""", (d['decision_id'],)).fetchone()['trade_id']
        account = says(gateway, 'read_account', trader=t)
        assert '# Open positions, 0\nNone.' in account and f'# Orders that wait for their price, 1\n- Trade {n}: short CRYPTO:HYPE by after_the_bounce v1 waits for 104, now 101, stop 110, target 96.2, until ' in account and 'Why you placed it: ' in account, account
        order = dict(trader=t, ticker=coin, reasons=WHY)
        refuses(gateway, 'submit_decision', 'An order goes in as it was counted', **order, action='adjust', stop=108., target=99.)
        says(gateway, 'submit_decision', **order, action='adjust', near_target_pct=1)
        assert 'Handed over' in says(gateway, 'hand_over', trader=t, saw='The bounce goes on for now.'), 'an order need not be named among the positions'
        assert 'unless the price touched it before' in says(gateway, 'submit_decision', **order, action='close')
        x = c.execute('SELECT action, trade_id, by_rule FROM ai_trader.decision WHERE trader = %s ORDER BY decision_id DESC LIMIT 1', (t,)).fetchone()
        assert (x['action'], x['trade_id'], x['by_rule']) == ('close', n, None)


def test_a_target_may_stand_at_a_line_of_the_rule(gateway, database, fake):
    """the user 2026-12-29: "A", to a target that stands before the last swing where its AI chooses so"""
    t = 'claude-signal'
    s = dict(trader=t, name='before_the_line', rules='Short the push, out before the average.', reason='Buyers wait at the average.', entry={**RULE, 'target_at': dict(indicator='sma', timeframe='4h', gap_atr=.1)})
    refuses(gateway, 'save_strategy', 'is not a price line', **{**s, 'entry': {**RULE, 'target_at': dict(indicator='rsi')}})
    says(gateway, 'save_strategy', **s)
    said = says(gateway, 'save_strategy', **{**s, 'entry': None}, **counted(database, t, 'before_the_line'))
    assert 'Stop 3 ATR, target 3.9 ATR, or 0.1 ATR before SMA on 4h where that is nearer from the entry' in said, said
    with psycopg.connect(database['owner'], row_factory=dict_row, autocommit=True) as c:
        c.execute('INSERT INTO ai_trader.account (trader) VALUES (%s) ON CONFLICT DO NOTHING', (t,))
        x = c.execute("SELECT strategy_id, entry FROM ai_trader.strategy WHERE trader = %s AND name = 'before_the_line' ORDER BY version DESC LIMIT 1", (t,)).fetchone()
        assert x['entry']['target_at'] == {'indicator': 'sma', 'output': 'sma', 'timeframe': '4h', 'gap_atr': .1} and 'stop_at' not in x['entry']
        # by the plan of its rule: the target stays at the line, the stop moves with the price it goes in at
        own = opens(database, t, side='short', stop=3, target=3.9, target_at=x['entry']['target_at'], ticker='CRYPTO:HYPE', strategy='before_the_line')
        fake.lines = {'sma': {'sma': {'kind': 'line', 'v': 92.5, 'away': 8.1, 'pct': 50, 'run': 1}}}
        assert 'Risk Reward 1.22' in says(gateway, 'submit_decision', **own)
        d = c.execute('SELECT * FROM ai_trader.decision WHERE trader = %s ORDER BY decision_id DESC LIMIT 1', (t,)).fetchone()
        assert (d['stop'], round(d['target'], 6), d['stop_distance'], d['target_distance']) == (106, 92.7, 6, None)
        fake.price = 99.
        refuses(gateway, 'submit_decision', 'leaves less than 1.2 times the stop', **own)
        fake.price, fake.lines = 100., {}
        # two signals of it that ended, and one the line kept EDGE out of: counted apart
        for r, why in ((1.2, 'ran'), (-1., 'ran'), (-1., 'no_room')):
            c.execute("INSERT INTO ai_trader.signal (trader, strategy_id, ticker, side, timeframe, at, answer, why_not, answered_at, figures, figures_at, entry, exit, ended_by, ended_at, result_r) VALUES (%s, %s, 'CRYPTO:HYPE', 'short', '1h', now(), 'passed', %s, now(), '{}', now(), 100, 99, 'time', now(), %s)", (t, x['strategy_id'], why, r))
    account = says(gateway, 'read_account', trader=t)
    assert '- before_the_line v2: 2 signals, 2 ended, 1 of them won (50%), +0.10 R each; besides, 1 not gone in for since a line stood too near (-1.00 R), by the distances in ATR' in account, account
    says(gateway, 'save_strategy', trader=t, name='before_the_line', rules='Short the push, out before the average.', reason='Done with it, the test is over.', retired=True)


@pytest.mark.parametrize('table', ['account', 'strategy', 'note'])
def test_a_table_that_changes_does_not_stop_the_gateway(gateway, database, table):
    """2026-12-29 (ERRORS M1697), for the engine; the gateway reads whole rows too"""
    read = lambda: [says(gateway, what, trader='claude-signal') for what in ('read_account', 'read_journal') for _ in range(8)]          # noqa: E731
    with psycopg.connect(database['owner'], autocommit=True) as c:
        c.execute("INSERT INTO ai_trader.account (trader) VALUES ('claude-signal') ON CONFLICT DO NOTHING")
        read()
        c.execute(f'ALTER TABLE ai_trader.{table} ADD COLUMN later integer')
        read()
        c.execute(f'ALTER TABLE ai_trader.{table} DROP COLUMN later')
        read()


def test_an_ai_answers_its_owner_and_waits(gateway, database, monkeypatch):
    """the owner 2026-12-30, "E2 ok": what is said on the page reaches the session, its answer the page, and the session waits for the next word at an address"""
    from app import main, tools
    monkeypatch.setattr(main, 'WAIT_S', .5)
    monkeypatch.setattr(main, 'WAIT_LOOK_S', .1)
    t = 'claude-session'
    with psycopg.connect(database['owner'], autocommit=True, row_factory=dict_row) as c:
        one = lambda q, *a: c.execute(q, a).fetchone()      # noqa: E731
        run = one("INSERT INTO ai_trader.run (trader, called_at, reasons) VALUES (%s, clock_timestamp(), '[]') RETURNING run_id", t)['run_id']
        c.execute('INSERT INTO ai_trader.account (trader) VALUES (%s) ON CONFLICT DO NOTHING', (t,))
        refuses(gateway, 'answer_owner', 'Your owner began no talk in this call', trader=t, call=run, text='Halo')
        talk = one("INSERT INTO ai_trader.talk (trader, title) VALUES (%s, 'Short') RETURNING talk_id", t)['talk_id']
        ask = lambda words, about='[]': one("INSERT INTO ai_trader.said (talk_id, by, words, about) VALUES (%s, 'owner', %s, %s) RETURNING said_id", talk, words, about)['said_id']      # noqa: E731
        waits = lambda: one('SELECT waits_at FROM ai_trader.run WHERE run_id = %s', run)['waits_at']      # noqa: E731
        # it is shown under a reading once, and given with a writing
        first = ask('Cari short.')
        assert f'YOUR OWNER SAYS (talk {talk}): Cari short.' in says(gateway, 'read_market', trader=t) and 'YOUR OWNER SAYS' not in says(gateway, 'read_market', trader=t)
        refuses(gateway, 'hand_over', 'Not yet: see to this first', trader=t, call=run, saw='Nothing at all stands out.')
        assert one('SELECT run_id FROM ai_trader.said WHERE said_id = %s', first)['run_id'] == run, 'a refusal shows them, so it has them'
        refuses(gateway, 'answer_owner', 'You have no experiment 999999', trader=t, call=run, text='Ini.', about=['experiment 999999'])
        assert 'Go on' in says(gateway, 'answer_owner', trader=t, call=run, text='Saya cari dulu.', more=True) and waits() is None
        says(gateway, 'read_sheet', trader=t, ticker=BTC, timeframes=['1h'])
        says(gateway, 'save_strategy', trader=t, call=run, name='talked_about', rules='Short what the crowd bought late, one position a coin.', reason='From the talk with my owner today.')
        text = says(gateway, 'answer_owner', trader=t, call=run, text='Sudah: **satu** ide.\n\n- short', about=['strategy talked_about'])
        said = one("SELECT * FROM ai_trader.said WHERE talk_id = %s AND by = 'ai' ORDER BY said_id DESC LIMIT 1", talk)
        assert [n for n, _ in said['did']] == ['read_sheet', 'save_strategy'] and 'CRYPTO:BTC' in said['did'][0][1] and said['about'] == [{'kind': 's', 'id': 'talked_about'}] and waits() is not None
        assert 'run_in_background true and timeout 4500000' in text and 'claude-session' in text
        address = re.search(r"'(http[^']+/data/wait[^']+)'", text)[1]
        assert httpx.get(address).text == '' and httpx.get(address.replace(f'call={run}', f'call={run - 1}')).status_code in (401, 429), 'the address is of this call alone'
        # the next word ends the waiting, once; the session is at work again
        ask('Bagus. Uji sejak 2020.')
        came = httpx.get(address).text
        assert came.startswith(f'# NEW since call {run} began') and 'Uji sejak 2020.' in came and f'answer_owner (call {run})' in came and waits() is None
        assert httpx.get(address).text == '' and waits() is not None
        # it works although it said it would wait
        says(gateway, 'read_market', trader=t)
        assert waits() is None
        # an hour without a word
        monkeypatch.setattr(tools, 'WAIT_MINUTES', 0)
        says(gateway, 'answer_owner', trader=t, call=run, text='Selesai.')
        assert httpx.get(address).text.startswith('Your owner has said nothing for 0 minutes. Hand over now')
        assert 'your last talks' in says(gateway, 'read_journal', trader=t) and 'you: Selesai.' in says(gateway, 'read_journal', trader=t)
        says(gateway, 'hand_over', trader=t, call=run, saw='We talked about shorts and one idea.')
        assert httpx.get(address).text.startswith('This session is over')


# ---- extremes, proofs and the week (the user 2026-12-30)

SPIKE = dict(indicator='dv_liquidations', output='bar_l', op='above', level=.5)


def rule_of(*conditions, **more):
    return {'side': 'long', 'timeframe': '1h', 'conditions': list(conditions), 'stop_atr': 2, 'target_atr': 5, **more}


@pytest.fixture
def held_to(database):
    """an AI whose owner asks for an extreme of a derivative"""
    t = 'claude-extreme'
    with psycopg.connect(database['owner'], autocommit=True) as c:
        c.execute('INSERT INTO ai_trader.account (trader, must_extreme, must_confirm) VALUES (%s, true, false) ON CONFLICT DO NOTHING', (t,))
    return t


def test_a_strategy_is_launched_with_an_extreme_of_a_derivative_among_its_conditions(gateway, database, held_to):
    """"wajib paling tidak mengikutsertakan 1 kondisi ekstrim on why it went in", "angka di indikator derivatif", and for what runs already: "A" """
    save = lambda name, *cs, **k: dict(trader=held_to, name=name, rules='Long after longs were liquidated, stop 2 ATR, target 5 ATR.', reason='The forced sellers are done.', entry=rule_of(*cs, **k))       # noqa: E731
    rsi, delta = dict(indicator='rsi', op='above', level=95, compare='percentile'), lambda level, compare='percentile', op='above', **k: dict(indicator='dv_cvd_futures', output='delta', op=op, level=level, compare=compare, **k)
    assert 'NOT LAUNCHED' in says(gateway, 'save_strategy', **save('plain', rsi)), 'written down and followed it may be'
    for cs in ([rsi], [rsi, delta(90)], [rsi, delta(95, op='crosses_below')], [delta(1.9, 'sd')], [rsi | {'or': [SPIKE]}], [SPIKE | {'or': [rsi]}], [SPIKE | {'op': 'below'}], [delta(0, 'value')]):
        said = refuses(gateway, 'save_strategy', 'at least one extreme among its conditions, those of setup too', **save('plain', *cs), launch=True)
    assert 'at percentile 95 and above or 5 and below, or 2 standard deviations or more from its mean, or one EDGE marks itself (Liquidations, unusually many longs liquidated)' in said
    far_ = lambda name, *cs, **k: says(gateway, 'save_strategy', **save(name, *cs, **k)) and counted(database, held_to, name)       # noqa: E731
    for i, cs in enumerate(([SPIKE], [rsi, delta(95)], [delta(5, op='below')], [delta(-2, 'sd', 'crosses_below')], [SPIKE | {'or': [delta(97)]}], [SPIKE | {'level': 0, 'over': {'how': 'sum', 'n': 6}}], [delta(96, over={'how': 'sum', 'n': 6})])):
        assert 'LAUNCHED: EDGE goes in' in says(gateway, 'save_strategy', **save(f'far_{i}', *cs), **far_(f'far_{i}', *cs)), cs
    assert 'LAUNCHED: EDGE goes in' in says(gateway, 'save_strategy', **save('before', rsi, setup={'conditions': [SPIKE], 'within': 6}), **far_('before', rsi, setup={'conditions': [SPIKE], 'within': 6}))
    # one that was launched before it was asked for goes on, whatever is changed beside its conditions; with other conditions it needs one
    with psycopg.connect(database['owner'], autocommit=True) as c:
        c.execute("UPDATE ai_trader.strategy SET launched = true WHERE trader = %s AND name = 'plain'", (held_to,))
    said = says(gateway, 'save_strategy', trader=held_to, name='plain', reason='HYPE lost in every test.', entry={'tickers': [BTC], 'risk_pct': 1})
    assert ' LAUNCHED: EDGE goes in' in said and 'None of its conditions is an extreme' in said
    refuses(gateway, 'save_strategy', 'at least one extreme', **save('plain', rsi | {'level': 96}))
    assert 'A strategy you launch and a point you go in by hold at least one extreme among their conditions' in says(gateway, 'read_account', trader=held_to)


def test_an_entry_of_its_own_stands_on_a_point_with_an_extreme(gateway, database, held_to):
    says(gateway, 'save_strategy', trader=held_to, name='by_hand', rules='Long after longs were liquidated, when I see it.', reason='The forced sellers are done.')
    refuses(gateway, 'submit_decision', 'Your owner asks for at least one extreme that speaks for an entry, and none of the conditions of point', **opens(database, held_to, ticker=BTC, strategy='by_hand'))
    says(gateway, 'submit_decision', **opens(database, held_to, ticker=BTC, strategy='by_hand', conditions=[SPIKE | {'compare': 'value', 'within': 3}]))


def test_a_stop_or_a_target_of_an_open_trade_moves_with_proof_or_at_its_owners_word(gateway, database):
    """"C - dengan reasoning yang jelas dan harus statistically proven menggeser TP/ SL dapat membantu trade" """
    t = 'claude-proof'
    says(gateway, 'save_strategy', trader=t, name='shown', rules='Long after longs were liquidated, stop 2 ATR.', reason='The forced sellers are done.')
    with psycopg.connect(database['owner'], autocommit=True) as c:
        c.execute('INSERT INTO ai_trader.account (trader) VALUES (%s) ON CONFLICT DO NOTHING', (t,))
        s = c.execute("SELECT strategy_id FROM ai_trader.strategy WHERE trader = %s", (t,)).fetchone()[0]
        d = c.execute("INSERT INTO ai_trader.decision (trader, action, ticker, side, strategy_id, price, candle_closed_at, stop, target, risk_pct, reasons) VALUES (%s, 'open', %s, 'long', %s, 100, now(), 95, 110, 1, 'reasons of twenty letters') RETURNING decision_id", (t, BTC, s)).fetchone()[0]
        c.execute("INSERT INTO ai_trader.trade (tested, trader, decision_id, ticker, side, strategy_id, status, risk_pct, stop, first_stop, target, entry, entry_at, quantity, risk_usd, leverage, price, read_to) VALUES (false, %s, %s, %s, 'long', %s, 'open', 1, 95, 95, 110, 100, now(), 1, 5, 1, 100, now())", (t, d, BTC, s))
        run = c.execute("INSERT INTO ai_trader.run (trader, called_at, reasons, owner, state) VALUES (%s, now(), '[]', false, 'called') RETURNING run_id", (t,)).fetchone()[0]
    move, good = dict(trader=t, call=run, action='adjust', ticker=BTC, reasons=WHY), dict(cases=495, left_r=-.03, changed_r=.1, low_r=.02)
    # the risk told is that of its stop as it stands (Claude 1, 2026-12-31: 3.0% stood there after the stop was moved half the way)
    told = lambda: re.search(r'open 0 h[^,]*, (.*?), 1.0x', says(gateway, 'read_account', trader=t))[1]       # noqa: E731
    assert told() == '1.0% at risk'
    for stop, said in ((97.4, '0.5% at risk at its stop of now (1.0% when it went in)'), (103, 'nothing at risk at its stop of now (1.0% when it went in)'), (95, '1.0% at risk')):
        with psycopg.connect(database['owner'], autocommit=True) as c:
            c.execute('UPDATE ai_trader.trade SET stop = %s WHERE trader = %s', (stop, t))
        assert told() == said
    refuses(gateway, 'submit_decision', 'also give proof: what it made in cases like it of the past', **move, target=105.)
    for bad, said in ((dict(changed_r=-.03, low_r=0), 'no better than left as it is'), (dict(low_r=0), 'interval of the difference is not above 0'), (dict(low_r=.2), 'above the difference itself')):
        refuses(gateway, 'submit_decision', said, **move, target=105., proof=good | bad)
    says(gateway, 'submit_decision', **move, near_stop_pct=1)                                  # what calls it is no way out
    says(gateway, 'submit_decision', **move, stop=95., target=110.)                            # as it stands
    says(gateway, 'submit_decision', **move, target=104., proof=good | dict(cases=9))         # how many are enough is the AI's to judge (the user 2026-12-31: "Hapus batas minimal 30 kejadian untuk menggeser stop dan target")
    says(gateway, 'submit_decision', **move, target=105., proof=good)
    [(reasons,)] = rows(database, f"SELECT reasons FROM ai_trader.decision WHERE trader = '{t}' ORDER BY decision_id DESC LIMIT 1")
    assert reasons == f'{WHY}\nProof: 495 cases like it with the same time left: left as it is -0.03 R, changed +0.10 R; the difference is +0.02 R at least (90%).'
    refuses(gateway, 'submit_decision', 'proof belongs to an adjust', **(move | dict(action='close', by_rule=False)), proof=good)
    with psycopg.connect(database['owner'], autocommit=True) as c:                             # its owner asks for the move in this call
        talk = c.execute('INSERT INTO ai_trader.talk (trader, title) VALUES (%s, %s) RETURNING talk_id', (t, 'target')).fetchone()[0]
        c.execute("INSERT INTO ai_trader.said (talk_id, by, words, run_id, read_at) VALUES (%s, 'owner', 'turunkan targetnya', %s, now())", (talk, run))
    says(gateway, 'submit_decision', **move, target=106.)
    says(gateway, 'submit_decision', **move, target=107., proof=good | dict(cases=12))


def test_a_test_says_what_it_won_and_lost_a_trade(gateway):
    t = 'claude-extreme'
    n = int(re.search(r'Experiment (\d+)', says(gateway, 'register_experiment', trader=t, hypothesis='Forced sellers are done after a spike.', rules='A: long after the spike, out at the target.', tickers=[BTC], timeframe='1h'))[1])
    end = dict(trader=t, experiment_id=n, note='Counted on all of its data, coin by coin.')
    whole = dict(ticker=BTC, trades=60, win_rate_pct=40, average_net_pct=.8, average_win_pct=5., average_loss_pct=-2., without_signal_pct=.1, ci_low_pct=.1, average_r=.4, ci_low_r=.05, without_signal_r=.05)
    refuses(gateway, 'finish_experiment', 'give average_win_pct and average_loss_pct too', **end, results=results({k: v for k, v in whole.items() if k not in ('average_win_pct', 'average_loss_pct')}))
    for k in ('ci_low_pct', 'ci_low_r'):
        refuses(gateway, 'finish_experiment', 'lower end of the interval (0.9) is above the average', **end, results=results(whole | {k: .9}))
    for gone in ('average_r', 'ci_low_r'):                 # a launch is judged in R (the user 2027-01-02): one told in percent alone is sent for the calculator, whose address stands there
        refuses(gateway, 'finish_experiment', 'a launch is judged in R and no longer in percent', **end, results=results({k: v for k, v in whole.items() if k != gone}))
        refuses(gateway, 'finish_experiment', "gives the whole row from your trades. curl -sS -o edge_stat.py 'http", **end, results=results({k: v for k, v in whole.items() if k != gone}))
    said = says(gateway, 'finish_experiment', **end, results=[*results(whole), *results(whole | dict(average_net_pct=2.), rule='B'), *results(whole | dict(ci_low_r=-.4), rule='C'), *results(dict(ticker=BTC, trades=3, win_rate_pct=100, average_net_pct=1., average_win_pct=1., average_r=.5), rule='D')])
    assert 'the two figures hold on 2 of 4' in said and 'A +0.40 R (+0.80%) in 60, average win 2.5x the average loss' in said and 'D +0.50 R (+1.00%) in 3' in said and 'what decides is EDGE\'s count of the rule, in R' in said
    assert 'CHECK YOUR FIGURES: the win rate with the average win and loss of B on BTC gives +0.80%, not +2.00%' in said and 'One is missing for C on BTC (75% of the interval is above 0' in said


def test_an_ai_is_told_how_edge_will_judge_a_rule_and_given_what_edge_measures_with(gateway, database):
    """the user 2027-01-02: "AI harus tahu kriteria edge agar ketika dia craft strategy take into account bagaimana edge menilai strategi tersebut pass atau tidak" """
    from app import edge_stat, replayed
    t, ask = 'claude-extreme', dict(hypothesis='Forced sellers are done after a spike.', rules='A: long after the spike, out at the target.', tickers=[BTC], timeframe='1h')
    WORDS = ("decided by EDGE's own count of the rule (count_entry), in R and not in percent", '3% made with a stop 2% away is +1.4 R, with a stop 5% away +0.6 R', 'To pass it needs: at least one extreme among its conditions', 'a target at least 1.2 times as far away as the stop', '168 hours at most')
    def account(extreme, hours, prove):
        with psycopg.connect(database['owner'], autocommit=True) as c:
            c.execute('UPDATE ai_trader.account SET must_extreme = %s, hold_hours = %s, must_prove = %s WHERE trader = %s', (extreme, hours, prove, t))
    was = rows(database, f"SELECT must_extreme, hold_hours, must_prove FROM ai_trader.account WHERE trader = '{t}'")[0]
    try:                                                    # read where EDGE reads it: another figure there is another word here
        account(True, 168, False)
        said = says(gateway, 'register_experiment', trader=t, **ask)
        for words in WORDS:
            assert words in said, words
        account(False, 48, True)
        other = says(gateway, 'register_experiment', trader=t, **ask)
        assert f'To pass it needs: {replayed.LEAST_SAID}, on each coin by itself: it is launched on the coins that meet this; a target at least' in other and 'one extreme among its conditions' not in other and '48 hours at most' in other
    finally:
        account(*was)
    at = re.search(r"curl -sS -o edge_stat.py '(\S+)'", said)[1]
    got = httpx.get(at)
    assert got.status_code == 200 and got.headers['content-type'].startswith('text/x-python') and got.content == open(edge_stat.__file__, 'rb').read(), 'the very file EDGE counts with'
    assert {httpx.get(x).status_code for x in (at.replace('sig=', 'sig=x'), at.split('?')[0])} <= {401, 429}, 'nobody else gets it'
    past = re.search(r"https?://\S+/data/history.csv[^\s']+", said)[0]
    before = rows(database, "SELECT count(*) FILTER (WHERE name = 'history.csv'), count(*) FILTER (WHERE name = 'fine.csv') FROM ai_trader.call")[0]
    fine = httpx.get(past + '&fine=1')
    assert fine.status_code == 200 and fine.text.splitlines()[0] == 'time,open,high,low,close,volume,atr.atr' and 'the same address with &fine=1' in said
    assert rows(database, "SELECT count(*) FILTER (WHERE name = 'history.csv'), count(*) FILTER (WHERE name = 'fine.csv') FROM ai_trader.call")[0] == (before[0], before[1] + 1), 'they are not the past its test was made on'
    alone = {}
    exec(got.text, alone)                                   # noqa: S102 - it runs by itself, without this service beside it
    assert alone['LEAST_ABOVE'] == replayed.LEAST_ABOVE and alone['said'](alone['figures'](BTC, [{'pct': 1, 'r': .5}] * 6, [{'pct': 0, 'r': 0}])).startswith('CRYPTO:BTC: MET')


def test_the_week_and_a_time_that_stays_with_what_was_tested(gateway, database):
    """"batas trade maks hold 48 jam tolong dihilangkan juga ya, ganti dengan seminggu" """
    t = 'claude-extreme'
    save = lambda **k: says(gateway, 'save_strategy', trader=t, name='weekly', rules='Long after longs were liquidated, stop 2 ATR.', reason='The forced sellers are done.', **k)       # noqa: E731
    held = lambda: rows(database, f"SELECT hold_hours, experiments FROM ai_trader.strategy WHERE trader = '{t}' AND name = 'weekly' ORDER BY version DESC LIMIT 1")[0]       # noqa: E731
    n = rows(database, f"SELECT max(experiment_id) FROM ai_trader.experiment_result WHERE trader = '{t}'")[0][0]
    save(entry=rule_of(SPIKE), experiments=[dict(experiment=n, rule='A')])
    assert held() == (168, [n])
    save(hold_hours=30, experiments=[dict(experiment=n, rule='A')])
    save(entry={'tickers': [BTC], 'risk_pct': 1})
    assert held() == (30, [n]), 'the time and the tests stay, also with other coins'
    assert 'It stands on no test' in save(hold_hours=700) and held() == (168, []), 'a longer time is another test'


def test_the_statistician_weighs_what_is_launched_and_gone_in_by(gateway, database):
    """the user 2026-12-31: "Oke, wajib lah untuk statistician", of Claude 2 to 10"""
    t = 'claude-weighs'
    with psycopg.connect(database['owner'], autocommit=True) as c:
        c.execute('INSERT INTO ai_trader.account (trader, must_statistician) VALUES (%s, true) ON CONFLICT DO NOTHING', (t,))
    s = dict(trader=t, name='weighed_rule', rules='Short the second push, stop 3 ATR.', reason='Forced buyers are done there.')
    says(gateway, 'save_strategy', **s, entry=RULE)
    go, own = counted(database, t, 'weighed_rule'), opens(database, t, ticker=BTC, strategy='weighed_rule')
    refuses(gateway, 'save_strategy', 'Your owner asks that your Statistician', **s, **go)
    refuses(gateway, 'submit_decision', 'Your owner asks that your Statistician', **own)
    his = dict(weighed={**WEIGHED, 'by': 'statistician'})
    assert 'LAUNCHED: EDGE goes in' in says(gateway, 'save_strategy', **s, **{**go, **his})
    says(gateway, 'submit_decision', **{**own, **his})
    assert 'LAUNCHED: EDGE goes in' in says(gateway, 'save_strategy', **s, entry=dict(risk_pct=1)), 'a change of the risk alone asks for no new judgement'


def proven_by(**coins):
    """what EDGE counted, with what a proof is made of. `coins`: of each, how many trades made 2 R and how many lost 1 R; None: counted before there were such sums"""
    def of(v):
        return dict(since=1, all=MADE, r=[-.11, -.55, .33], after=[0] + [None] * 7, **({'sums': [sum(v), 2. * v[0] - v[1], 4. * v[0] + v[1], 3. * v[0], 1.5 * v[1]]} if v else {}))
    return {**FIGURES, 'coins': {f'CRYPTO:{t}': of(v) for t, v in coins.items()}}


def test_the_longest_time_is_taken_where_either_form_has_it(gateway, database):
    """count_entry took hold_hours in entry and save_strategy refused it there (Claude 2, 7, 8 and 9, 2027-01-01)"""
    s = dict(trader='claude-weighs', name='of_hours', rules='Long after longs were liquidated, stop 2 ATR.', reason='The forced sellers are done.')
    kept = lambda: rows(database, "SELECT hold_hours, entry ? 'hold_hours' FROM ai_trader.strategy WHERE trader = 'claude-weighs' AND name = 'of_hours' ORDER BY version DESC LIMIT 1")[0]       # noqa: E731
    says(gateway, 'save_strategy', **s, entry={**rule_of(SPIKE), 'hold_hours': 24})
    assert kept() == (24, False), 'it is no part of the rule that is stored'
    says(gateway, 'save_strategy', **s, entry=dict(risk_pct=1))
    assert kept() == (24, False), 'as the version before'
    says(gateway, 'save_strategy', **s, entry=dict(hold_hours=36))
    assert kept() == (36, False)
    says(gateway, 'save_strategy', **s, entry=rule_of(SPIKE), hold_hours=12)
    assert kept() == (12, False)
    refuses(gateway, 'save_strategy', 'hold_hours stands twice with two values, 12 and in entry 24', **s, entry={**rule_of(SPIKE), 'hold_hours': 24}, hold_hours=12)
    says(gateway, 'save_strategy', **s, entry={**rule_of(SPIKE), 'hold_hours': 12}, hold_hours=12)


def test_what_is_new_meets_the_least_figures_of_its_owner(gateway, database):
    """the user 2026-12-31: "Ini akan dijadikan gate untuk seekers"; "syarat 1-3 juga berlaku untuk trade yang AI buka sendiri"; "trade yang diminta oleh pemilik juga harus direview" """
    t = 'claude-least'
    with psycopg.connect(database['owner'], autocommit=True) as c:
        c.execute('INSERT INTO ai_trader.account (trader, must_prove) VALUES (%s, true) ON CONFLICT (trader) DO UPDATE SET must_prove = true', (t,))
    s = dict(trader=t, name='must_be_proven', rules='Long after longs were liquidated, stop 2 ATR.', reason='The forced sellers are done.')
    says(gateway, 'save_strategy', **s, entry=rule_of(SPIKE, tickers=[BTC, 'CRYPTO:HYPE']))

    def count(figures):
        with psycopg.connect(database['owner'], autocommit=True) as c:
            c.execute("INSERT INTO ai_trader.replay (strategy_id, tried_at, counted_at, figures) SELECT strategy_id, now(), now(), %s FROM ai_trader.strategy WHERE trader = %s AND name = 'must_be_proven' ORDER BY version DESC LIMIT 1 "
                      "ON CONFLICT (strategy_id) DO UPDATE SET figures = excluded.figures, counted_at = now()", (json.dumps(figures), t))
    go = dict(launch=True, weighed=WEIGHED)
    held = lambda: rows(database, f"SELECT launched, launched_on FROM ai_trader.strategy WHERE trader = '{t}' AND name = 'must_be_proven' ORDER BY version DESC LIMIT 1")[0]      # noqa: E731
    for figures, said in ((proven_by(BTC=(36, 64), HYPE=(4, 6)), 'BTC (66% of the interval is above 0, not 80%'), (proven_by(BTC=(2, 1), HYPE=None), 'BTC (3 trades, too few'), (FIGURES, 'BTC (not counted there with these sums')):
        count(figures)
        assert 'launch' in refuses(gateway, 'save_strategy', said, **s, **go) and held() == (False, None)
    # by itself, whatever they made together: the one that meets them is launched, and of the other its signals are only written down
    count(proven_by(BTC=(60, 60), HYPE=(10, 90)))
    said = says(gateway, 'save_strategy', **s, **go)
    assert 'LAUNCHED on BTC, NOT on HYPE (' in said and 'MET on BTC. NOT MET on HYPE (the expectancy is not above 0' in said and held() == (True, [BTC]), said
    assert 'must_be_proven v2 (LAUNCHED on BTC, NOT on HYPE (' in says(gateway, 'read_journal', trader=t) and 'launched on BTC, NOT on HYPE (' in says(gateway, 'read_account', trader=t)
    count(proven_by(BTC=(10, 90), HYPE=(1, 10)))
    said = says(gateway, 'save_strategy', **s, entry=dict(risk_pct=1))
    assert 'LAUNCHED on BTC, NOT on HYPE' in said and held() == (True, [BTC]), 'what is launched goes on'
    assert 'asked only of the coins it was not launched on before: the others go on as they were: MET on none. NOT MET on HYPE' in said, 'beside LAUNCHED on BTC the bare "MET on none" read as its contrary (claude-5, 2027-01-01)'
    # its count of a later day falls short on the coin it is launched on: it is told wherever the strategy is, and of the next version too, which is not counted yet
    count({**proven_by(BTC=(1, 0), HYPE=(1, 10)), 'short': {BTC: ['1 trade, too few'], 'CRYPTO:HYPE': ['the expectancy is not above 0']}})
    back = 'on no coin now, NOT on HYPE (the least figures are not met: signals only written down), HELD BACK on BTC (1 trade, too few)'
    for tool, more in (('read_journal', {}), ('read_journal', dict(strategy='must_be_proven')), ('read_account', {}), ('save_strategy', dict(s, entry=dict(risk_pct=2))), ('read_journal', {})):
        words = says(gateway, tool, **{'trader': t, **more})
        assert back in words and words.count('HELD BACK on') == 1, words
    assert held() == (True, [BTC])
    says(gateway, 'save_strategy', **s, entry=dict(risk_pct=1))
    # a coin that is new to a launched rule is judged as a new rule is, and one that has come to meet them joins when its AI saves it again
    says(gateway, 'save_strategy', **s, entry=dict(tickers=[BTC]))
    count(proven_by(BTC=(10, 90), HYPE=(30, 70)))
    says(gateway, 'save_strategy', **s, entry=dict(tickers=[BTC, 'CRYPTO:HYPE']))
    assert held() == (True, [BTC])
    count(proven_by(BTC=(10, 90), HYPE=(60, 60)))
    says(gateway, 'save_strategy', **s, entry=dict(risk_pct=1))
    assert held() == (True, [BTC, 'CRYPTO:HYPE'])
    # one that passes and is not launched says who holds it and why (the user 2027-01-02: "harus di-remark bahwa strategi ini di hold oleh AI atau tidak"); the next version of the same rule keeps it
    whose = lambda: rows(database, f"SELECT launched, held_by, held_because FROM ai_trader.strategy WHERE trader = '{t}' AND name = 'must_be_proven' ORDER BY version DESC LIMIT 1")[0]      # noqa: E731
    refuses(gateway, 'save_strategy', "By EDGE's count this rule passes on HYPE. Launch it there, or say in held_because why you hold it", **s, launch=False)
    why = 'Mungkin kebetulan: p 0,31 sesudah 187 percobaan.'
    says(gateway, 'save_strategy', **s, launch=False, held_because=why)
    assert whose() == (False, 'ai', why) and f'(NOT LAUNCHED, HELD BY YOU: {why}, ' in says(gateway, 'read_journal', trader=t)
    says(gateway, 'save_strategy', **s, entry=dict(risk_pct=2))
    assert whose() == (False, 'ai', why), 'the same rule is held as before'
    with psycopg.connect(database['owner'], autocommit=True) as c:
        c.execute("UPDATE ai_trader.strategy SET held_by = 'owner', held_because = 'Stopped by you.' WHERE strategy_id = (SELECT max(strategy_id) FROM ai_trader.strategy WHERE trader = %s AND name = 'must_be_proven')", (t,))
    assert 'NOT LAUNCHED, STOPPED BY YOUR OWNER: Stopped by you.' in says(gateway, 'read_journal', trader=t)
    says(gateway, 'save_strategy', **s, entry=dict(risk_pct=1))
    assert whose() == (False, 'owner', 'Stopped by you.')
    with psycopg.connect(database['owner'], autocommit=True) as c:
        c.execute("UPDATE ai_trader.strategy SET held_by = NULL, held_because = NULL WHERE trader = %s", (t,))
    count(proven_by(BTC=(10, 90), HYPE=(60, 60)))
    assert "NOT LAUNCHED, PASSES by EDGE's count on HYPE: launch it there, or say why you hold it (save_strategy, held_because)" in says(gateway, 'read_journal', trader=t), 'saved before it was counted: its journal asks'
    assert held() == (False, None)
    # an entry of its own: the coin it is for, whatever the others made
    def own(figures):
        return {**opens(database, t, ticker=BTC, strategy='must_be_proven'), 'point': point(database, t, figures=figures)}
    bad, good = own(proven_by(BTC=(36, 64), HYPE=(90, 60))), own(proven_by(BTC=(60, 60), HYPE=(1, 60)))
    with psycopg.connect(database['owner'], autocommit=True) as c:
        run = c.execute("INSERT INTO ai_trader.run (trader, called_at, reasons, owner, state) VALUES (%s, now(), '[]', false, 'called') RETURNING run_id", (t,)).fetchone()[0]
    assert 'on CRYPTO:BTC, as EDGE counted point' in refuses(gateway, 'submit_decision', 'NOT MET (66% of the interval', **bad, call=run)
    refuses(gateway, 'submit_decision', 'have it counted again', **own(FIGURES), call=run)
    says(gateway, 'submit_decision', **good, call=run)

    def last():
        return rows(database, f"SELECT reasons FROM ai_trader.decision WHERE trader = '{t}' ORDER BY decision_id DESC LIMIT 1")[0][0]
    assert 'The least figures of its owner, MET: expectancy +0.50 R after costs' in last()
    with psycopg.connect(database['owner'], autocommit=True) as c:                             # its owner asks for the trade: told, and theirs to decide
        talk = c.execute('INSERT INTO ai_trader.talk (trader, title) VALUES (%s, %s) RETURNING talk_id', (t, 'long')).fetchone()[0]
        c.execute("INSERT INTO ai_trader.said (talk_id, by, words, run_id, read_at) VALUES (%s, 'owner', 'long BTC sekarang', %s, now())", (talk, run))
    says(gateway, 'submit_decision', **{**bad, 'point': point(database, t, figures=proven_by(BTC=(36, 64)))}, call=run)
    assert 'NOT MET (' in last() and last().endswith('Opened at the word of its owner.')
    n = point(database, t, figures=proven_by(BTC=(60, 60), HYPE=(10, 90)))
    said = says(gateway, 'count_entry', trader=t, ticker=BTC, point=n, call=run)
    assert 'BTC: MET: expectancy +0.50 R' in said and 'Each coin by itself: MET on BTC. NOT MET on HYPE (' in said
    assert 'meet the least figures of your owner' in says(gateway, 'read_account', trader=t) and 'least figures' not in says(gateway, 'read_account', trader='claude-1')
    assert 'LEAST FIGURES' not in says(gateway, 'count_entry', trader='claude-rules', ticker=BTC, point=point(database, 'claude-rules'))


def test_edge_counts_the_very_way_an_ai_means_to_go_in(gateway, database, monkeypatch):
    """the user 2026-12-31: "historical kalau entry pada kondisi yang konstelasi demikian akan menghasilkan statistik yang demikian pula" """
    from app import tools
    monkeypatch.setattr(tools, 'COUNT_S', 0)
    t = 'claude-point'
    way = dict(side='short', timeframe='15m', conditions=[SPIKE | {'within': 4}, dict(indicator='rsi', op='above', level=95, compare='percentile')], stop_atr=2, target_atr=4, enter=dict(line=dict(indicator='sma'), away_atr=.5, within=16), hold_hours=48, risk_pct=2, tickers=[BTC])
    ask = lambda **k: says(gateway, 'count_entry', trader=t, ticker=BTC, **k)       # noqa: E731
    for wrong, said in ((dict(), 'Give one of entry, strategy and point'), (dict(entry=way, point=1), 'Give one of'), (dict(entry={**way, 'conditions': None}), 'Give conditions'), (dict(entry={**way, 'enter': dict(within=3)}), 'An order stands at a line'), (dict(entry={**way, 'enter': dict(line=dict(indicator='rsi'), within=3)}), 'is not a price line'),
                        (dict(entry={**way, 'target_atr': 2}), 'Risk Reward is 1.00'), (dict(strategy='nobody'), 'with an entry rule'), (dict(point=999999), 'You have no point')):
        refuses(gateway, 'count_entry', said, trader=t, ticker=BTC, **wrong)
    said = ask(entry=way)
    n = int(re.search(r'Point (\d+)', said)[1])
    assert said.startswith(f'Point {n}: short at the 15m close where all of this is true: Liquidations, unusually many longs liquidated: above 0.5 (at one of the last 4 candles); RSI: above percentile 95. Goes in by an order 0.5 ATR above SMA on 15m, which waits 16 candles. Stop 2 ATR, target 4 ATR, 48 hours at most.\nIt is being counted'), said
    [(entry, hours, ticker)] = rows(database, f'SELECT entry, hold_hours, ticker FROM ai_trader.point WHERE point_id = {n}')
    assert (entry['coins'], entry['enter'], hours, ticker) == (None, {'line': {'indicator': 'sma', 'output': 'sma', 'timeframe': '15m'}, 'away_atr': .5, 'within': 16}, 48, BTC) and not {'risk_pct', 'one_at_a_time'} & set(entry), 'coins and risk are no part of it'
    grid = {'stops': [1, 2], 'times': [1.2, 2], 'cells': [[40, 45., 1., -1., .1, -.1], [40, 40., 1.8, -1., .3, .1], [40, 50., 1.1, -1., 0., -.2], [40, 30., 1.9, -1., -.1, -.3], [40, 33., 1.9, -1., -.11, -.55]]}
    with psycopg.connect(database['owner'], autocommit=True) as c:
        c.execute('UPDATE ai_trader.point SET counted_at = now(), tried_at = now(), figures = %s WHERE point_id = %s', (json.dumps({**FIGURES, 'sums': [1, 1., 1., 1., 0.], 'signals': 80, 'grid': grid, 'after': [1, 100., 2., None, 2., None, None, None]}), n))
    said = ask(entry=way)
    assert f'Point {n}: ' in said and rows(database, f"SELECT count(*) FROM ai_trader.point WHERE trader = '{t}'") == [(1,)], 'the very same one is not counted twice'
    assert 'BTC: 24 cases, 33% won (35% needed to break even)' in said and 'It came true 80 times; the others are orders that were not reached' in said and 'Since it was picked: 1 case, 100% won, average win +2.00%, +2.00% a trade.' in said
    assert 'Best of 4 stops and targets on the same entries: stop 1 ATR, target 2 times that: +0.30 R a trade' in said and 'You had 1 way of going in counted in the last day' in said and f'open it with submit_decision, point {n}, while it is true' in said
    assert f'- Point {n} (' in says(gateway, 'read_journal', trader=t)
    # the rule of a strategy, as it is: its coins, its risk and when it calls are no part of what is counted
    says(gateway, 'save_strategy', trader=t, name='by_rule', rules='Long after longs were liquidated, stop 2 ATR.', reason='The forced sellers are done.', entry=rule_of(SPIKE, tickers=[BTC], risk_pct=2, near_stop_pct=1), hold_hours=30)
    m = int(re.search(r'Point (\d+)', ask(strategy='by_rule'))[1])
    refuses(gateway, 'save_strategy', 'EDGE must have counted this very rule', trader=t, name='by_rule', reason='The forced sellers are done.', launch=True, weighed=WEIGHED)
    with psycopg.connect(database['owner'], autocommit=True) as c:
        c.execute('UPDATE ai_trader.point SET counted_at = now(), figures = %s WHERE point_id = %s', (json.dumps(FIGURES), m))
    refuses(gateway, 'save_strategy', 'one position at a time, as count_entry does, and without one_at_a_time its positions stack', trader=t, name='by_rule', reason='The forced sellers are done.', launch=True, weighed=WEIGHED)
    assert 'LAUNCHED: EDGE goes in' in says(gateway, 'save_strategy', trader=t, name='by_rule', reason='The forced sellers are done.', launch=True, weighed=WEIGHED, entry=dict(one_at_a_time='strategy')), 'a point of the same rule is its count, where it goes in as the point was counted'
    refuses(gateway, 'save_strategy', 'EDGE must have counted this very rule', trader=t, name='by_rule', reason='The forced sellers are done.', hold_hours=60)
    assert 'LAUNCHED: EDGE goes in' in says(gateway, 'save_strategy', trader=t, name='by_rule', reason='The forced sellers are done.', entry=dict(risk_pct=1, tickers=[])), 'risk and coins are changed as before'


def test_the_handover_says_what_the_three_seekers_brought(gateway, database):
    """the user 2026-12-31: three Seekers in every call of Claude 2 to 4 and 6 to 10, each from its own side of the theme; what they brought is where the next call begins"""
    t = 'claude-seeks'
    with psycopg.connect(database['owner'], autocommit=True) as c:
        c.execute('INSERT INTO ai_trader.account (trader, must_seek) VALUES (%s, true) ON CONFLICT (trader) DO UPDATE SET must_seek = true', (t,))
    one = lambda n: dict(seeker=n, idea=f'Shorts that pay close late, guess {n}.', tried=12, rounds=3, best='BTC: 60 trades, 55% won, +0.31 R (+0.02 to +0.60), profit factor 1.7.', why='Forced buyers are gone after a day.', next=f'Lead {n}: hold it for 72 hours.')          # noqa: E731
    saw = dict(trader=t, saw='The routine call: nothing new on any coin.')
    refuses(gateway, 'hand_over', 'says nothing of Seeker 1 (the start of the theme) and Seeker 2 (a new angle) and Seeker 3 (what follows)', **saw)
    refuses(gateway, 'hand_over', 'says nothing of Seeker 2 (a new angle).', **saw, research=[one(1), one(3), one(3)])
    says(gateway, 'hand_over', **saw, research=[one(3), one(1), one(2)])
    mine = says(gateway, 'read_journal', trader=t)
    assert [mine.index(f'Next: Lead {n}: hold it') for n in (1, 2, 3)] == sorted(mine.index(f'Next: Lead {n}: hold it') for n in (1, 2, 3)) and 'Seeker 2, a new angle (12 tried in 3 rounds): Shorts that pay close late, guess 2. Best: BTC: 60 trades' in mine
    assert 'Lead 2' in says(gateway, 'read_journal', trader=t, find='guess 2')
    # a position that needs a decision at once, or the owner's own call: said, and shown to the next one
    says(gateway, 'hand_over', **saw, research_skipped='HYPE stood 0.3% from its stop and had to be judged.')
    assert 'Research left this once: HYPE stood 0.3% from its stop' in says(gateway, 'read_journal', trader=t)
    assert 'Handed over' in says(gateway, 'hand_over', trader='claude-1', saw='One that is free says nothing of Seekers.')


def test_the_journal_lists_what_no_test_named(gateway, database):
    """the user 2026-12-31: told as information, also where no Seeker is asked for"""
    t = 'claude-angle'
    with psycopg.connect(database['owner'], autocommit=True) as c:
        c.execute('INSERT INTO ai_trader.account (trader, must_statistician) VALUES (%s, true) ON CONFLICT (trader) DO UPDATE SET must_statistician = true, must_seek = false', (t,))
    listed = lambda: says(gateway, 'read_journal', trader=t).split('# NOT TRIED YET')[1].split('\n\n')[0].splitlines()          # noqa: E731
    keys = lambda line: set(re.findall(r'\b[a-z][a-z0-9_]+\b', line.split(': ', 1)[1]))                                        # noqa: E731
    says(gateway, 'register_experiment', trader='claude-1', hypothesis='Another AI looks at the average.', rules='Long above it, out below it.', tickers=[BTC], timeframe='1h', indicators=['sma'])
    head, nobody, others, frames = listed()
    assert 'for your information: nothing asks you to try them' in head and 'Seeker' not in head and 'Handed over' in says(gateway, 'hand_over', trader=t, saw='A call that ran no Seeker at all.')
    assert 'sma' in keys(others) and 'sma' not in keys(nobody) and 'rsi' in keys(nobody) | keys(others) and frames.startswith('Your tests by timeframe: ') and '1h 0' in frames
    says(gateway, 'register_experiment', trader=t, hypothesis='The strength turns first.', rules='Long above 50, out below it.', tickers=[BTC], timeframe='1h', indicators=['rsi'])
    _, nobody, others, frames = listed()
    assert 'rsi' not in keys(nobody) | keys(others) and '1h 1' in frames
    assert 'NOT TRIED YET' not in says(gateway, 'read_journal', trader='claude-1')


def test_the_label_of_a_test_and_a_launch_ask_the_same():
    """the user 2026-12-31 ("Ok"): the label asked for a lower end above 0 and no number of trades, while a launch asked for 80% of the interval. One rule now, so whatever its figures are, both say the same of them"""
    import random

    from app import cases, replayed
    dice, seen = random.Random(7), set()
    for _ in range(3000):
        n, tilt = dice.choice([1, 2, 4, 5, 6, 9, 15, 40]), dice.uniform(-.6, 1.2)
        net = [round(dice.choice([-1, -1, -.6, .8, 2, 3.5]) + tilt * dice.random(), 4) for _ in range(n)]                    # of a stop 1% away R and percent are the same number
        [_, won, gain, loss, *_], edge = replayed.count(net), sum(net) / n
        low = replayed.proof(replayed.sums([[v] for v in net], net))['low']
        told = dict(trades=n, win_rate_pct=100 * sum(v > 0 for v in net) / n, average_net_pct=edge, average_win_pct=gain and sum(v for v in net if v > 0) / sum(v > 0 for v in net), average_loss_pct=loss and sum(v for v in net if v <= 0) / sum(v <= 0 for v in net), without_signal_pct=-9., ci_low_pct=edge if low is None else low)
        launch = replayed.unproven(replayed.proof(replayed.sums([[v] for v in net], net)))
        assert cases.weak(told) == launch and (cases.judged(told) == 'supported') == (not launch), (net, launch)
        assert cases.weak({**told, 'without_signal_pct': 9.}) == [*launch, 'no better than without the signal']
        seen.add((not launch, tuple(re.sub(r'[\d.]+', 'N', w) for w in launch)))
    assert len(seen) == 5, 'met, too few (one trade or some), an average below 0, too little of the interval'
    old = dict(trades=60, win_rate_pct=60, average_net_pct=1., average_win_pct=None, average_loss_pct=None, without_signal_pct=0., ci_low_pct=None)
    assert cases.weak(old) == ['ci_low_pct is not known: count it from the same trades again'] and cases.near(old) and cases.judged(old) == 'unclear', 'a test of before the interval was asked for is not called met'
