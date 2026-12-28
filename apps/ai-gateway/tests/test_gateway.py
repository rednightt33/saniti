"""The gateway from outside, through the library Claude's side speaks too: both forms of the protocol, two traders, a real database."""
import asyncio
import contextlib
import time

import httpx
import httpx2
import psycopg
import pytest
from mcp import Client
from mcp.client.streamable_http import streamable_http_client

from conftest import KEYS

BTC = 'CRYPTO:BTC'
IDEA = dict(hypothesis='A crowd of longs at a loss sells into weakness.', rules='Go short at the next open when rsi closes below 40; out after 12 candles.', tickers=[BTC], timeframe='1h', indicators=['rsi', 'macd'])
WHY = 'Selling pressure is fading while funding is negative; wrong if 98 breaks.'


@contextlib.asynccontextmanager
async def desk(url, trader='claude-1', mode='auto'):
    async with httpx2.AsyncClient(headers={'Authorization': f'Bearer {KEYS[trader]}'}, timeout=20) as http:
        async with Client(streamable_http_client(f'{url}/mcp', http_client=http), mode=mode) as c:
            yield c


def call(url, tool, /, trader='claude-1', mode='auto', **given):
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
    reads = {t.name for t in tools if t.annotations.read_only_hint}
    assert reads == {'read_market', 'read_sheet', 'list_indicators', 'read_recent', 'read_journal', 'read_account'} and len(tools) == 13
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


@pytest.mark.parametrize('mode', ['legacy', 'auto'])
def test_reading(gateway, fake, mode):
    assert 'All coins' in says(gateway, 'read_market', mode=mode)
    assert '1h,4h' in says(gateway, 'read_sheet', ticker=BTC, timeframes=['1h', '4h', '1h'], mode=mode)
    all_, one, futures = (says(gateway, 'list_indicators', mode=mode, **k) for k in ({}, {'indicator': 'supertrend'}, {'family': 'Contract'}))
    assert 'What CVD Futures is.\nHigh: much. Low: little.\nCounted from: futures taker flow.' in futures and 'deviations and percentile of its last 300' in futures and 'draws a line on delta at 2 standard deviations' in futures
    assert '- futures taker flow: Absorption Bubbles, CVD Futures' in futures and 'one piece of evidence' in futures and 'SUPERTREND' not in futures
    assert 'macd (MACD): macd, signal' in all_ and 'dv_bubbles' not in all_ and 'direction: Direction (state). 1 up trend' in one
    text = says(gateway, 'read_recent', ticker=BTC, timeframe='5m', indicators=['rsi', 'macd'], candles=3, mode=mode).splitlines()
    assert text[1] == 'time UTC,close,rsi.rsi,macd.macd,macd.signal' and len(text) == 4 and text[2].endswith(',2,,,') and text[3].endswith(',3,5.5,5.5,5.5')
    assert 'dv_ls_top.top is not in it' in says(gateway, 'read_recent', ticker=BTC, timeframe='1h', indicators=['dv_ls_top'], mode=mode).splitlines()[0]
    assert len(says(gateway, 'read_recent', ticker=BTC, timeframe='5m', candles=2, mode=mode).splitlines()[1].split(',')) == 2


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


def data(url, n, ticker=BTC, trader='claude-1'):
    return httpx.get(f'{url}/data/history.csv', params={'experiment': n, 'ticker': ticker}, headers={'Authorization': f'Bearer {KEYS[trader]}'})


def test_past_data_only_for_an_open_experiment_of_ones_own(gateway, database):
    text = says(gateway, 'register_experiment', **IDEA)
    n = int(text.split()[1])
    assert f', {BTC}, 1h)' in says(gateway, 'read_journal')
    assert f'{gateway}/data/history.csv?experiment={n}&ticker={BTC} (2,160 candles, 90 days)' in text and 'day after its candle' not in text
    assert 'dv_ls_top.top is not in it: it is known a day after its candle' in says(gateway, 'register_experiment', trader='claude-2', **{**IDEA, 'indicators': ['dv_ls_top', 'rsi'], 'tickers': ['CRYPTO:HYPE']})
    r = data(gateway, n)
    assert r.status_code == 200 and r.headers['content-type'].startswith('text/csv')
    assert r.text.splitlines() == ['time,open,high,low,close,volume,rsi.rsi,macd.macd,macd.signal', '2026-12-27T19:35:00Z,1,3,0.5,2,10,,,', '2026-12-27T19:40:00Z,2,4,1,3,0,5.5,5.5,5.5']
    # a coin is one of the list, not a piece of its text (found by eye, 2026-12-28: the list came as one string)
    assert data(gateway, n, 'CRYPTO:BT').status_code == 422 and data(gateway, n, 'CRYPTO:HYPE').status_code == 422 and data(gateway, n, trader='claude-2').status_code == 422 and data(gateway, n + 1000).status_code == 422 and data(gateway, "1' or 1=1").status_code == 422
    refuses(gateway, 'finish_experiment', 'no experiment', trader='claude-2', experiment_id=n, verdict='supported', trades=5, note='It is not mine at all to finish.')
    end = dict(experiment_id=n, verdict='rejected', trades=41, win_rate_pct=43.9, average_net_pct=-.12, note='No better than going in at random hours.')
    says(gateway, 'finish_experiment', **end)
    refuses(gateway, 'finish_experiment', 'has a result already', **{**end, 'verdict': 'supported'})
    assert data(gateway, n).status_code == 422
    asked = rows(database, "SELECT ok, characters > 0 FROM ai_trader.call WHERE name = 'history.csv' AND trader LIKE 'claude-%' ORDER BY call_id")
    assert asked == [(True, True)] + [(False, False)] * 6


def test_a_strategy_changes_by_a_new_version_and_a_trade_stands_on_one(gateway, database, fake):
    text = says(gateway, 'register_experiment', **IDEA)
    n = int(text.split()[1])
    s = dict(name='fading_sellers', rules='Long at the next open when rsi crosses above 40 on 1h.', reason='The first version, from the test.')
    refuses(gateway, 'save_strategy', 'no result yet', **s, experiments=[n])
    says(gateway, 'finish_experiment', experiment_id=n, verdict='supported', trades=60, win_rate_pct=51, average_net_pct=.2, note='Better than chance, though in one month only.')
    assert 'v1' in says(gateway, 'save_strategy', **s, experiments=[n])
    trade = dict(action='open', ticker=BTC, side='long', strategy='fading_sellers', stop=98.0, target=106.0, risk_pct=1.0, reasons=WHY)
    refuses(gateway, 'submit_decision', 'You have no strategy', trader='claude-2', **trade)
    refuses(gateway, 'submit_decision', 'below it', **{**trade, 'stop': 101.0})
    refuses(gateway, 'submit_decision', 'needs a ticker', **{**trade, 'ticker': None})
    fake.fresh = False
    try:
        refuses(gateway, 'submit_decision', 'late', **trade)
    finally:
        fake.fresh = True
    refuses(gateway, 'submit_decision', 'no open position in CRYPTO:HYPE', action='close', ticker='CRYPTO:HYPE', reasons=WHY)
    text = says(gateway, 'submit_decision', **trade, next_check_minutes=240)
    assert 'nothing is traded on it yet' in text and 'at 100' in text and 'by 0 alarms, when a trade ends, and in 240 minutes' in text
    assert 'v2 is saved as retired' in says(gateway, 'save_strategy', **{**s, 'reason': 'It stopped working in the last weeks.'}, retired=True)
    refuses(gateway, 'submit_decision', 'retired', **trade)
    [(price, version)] = rows(database, "SELECT price, s.version FROM ai_trader.decision d JOIN ai_trader.strategy s USING (strategy_id) WHERE d.action = 'open' AND d.trader = 'claude-1'")
    assert price == 100 and version == 1
    says(gateway, 'submit_decision', action='wait', reasons='Nothing stands out on any coin right now.', next_check_minutes=60)


ALARM = dict(name='Longs give up', timeframe='1h', reason='Forced sellers may be done.', conditions=[dict(indicator='dv_liquidations', output='short', compare='percentile', op='above', level=97), dict(indicator='dv_cvd_futures', output='delta', compare='sd', op='below', level=-2)])


def test_an_alarm_is_tried_on_the_past_set_changed_and_removed(gateway, database, fake):
    tried = says(gateway, 'save_alarm', **ALARM, try_only=True)
    assert tried.startswith('Not set.') and '93 days it would have called you 130 times, 1.4 a day (HYPE 90, BTC 45)' in tried and 'true already for HYPE' in tried and rows(database, "SELECT count(*) FROM ai_trader.alarm WHERE trader = 'claude-1'") == [(0,)]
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
    for n in range(9):
        says(gateway, 'save_alarm', **{**ALARM, 'name': f'Number {n}'})
    refuses(gateway, 'save_alarm', '10 alarms, the most allowed: Longs give up, Number 0', **{**ALARM, 'name': 'One more'})
    assert 'v2 is set' in says(gateway, 'save_alarm', **{**ALARM, 'name': 'Number 0'}), 'one of them may still change'
    assert 'removed' in says(gateway, 'remove_alarm', name='Number 1', reason='It rings for nothing.') and 'v1 is set' in says(gateway, 'save_alarm', **{**ALARM, 'name': 'One more'})
    fake.past = {'days': 0, 'calls': 0, 'per_day': None, 'coins': [], 'without': [BTC], 'now': []}
    try:
        assert 'not enough past' in says(gateway, 'save_alarm', **ALARM, try_only=True)
    finally:
        from fake_worker import PAST
        fake.past = PAST
    assert rows(database, "SELECT version, status, cardinality(tickers), quiet_minutes, past->>'per_day' FROM ai_trader.alarm WHERE name = 'Longs give up' ORDER BY 1") == [(1, 'active', None, 240, '1.4'), (2, 'active', 1, 60, '1.4')]
    assert other == mine


def test_the_journal_is_ones_own_and_holds_what_was_done(gateway):
    says(gateway, 'write_note', kind='lesson', text='Funding flips are late by a candle.', ticker=BTC)
    mine, other = says(gateway, 'read_journal'), says(gateway, 'read_journal', trader='claude-2')
    for word in ('# Retired strategies, newest first\n- fading_sellers v2', 'registered', 'rejected, 41 trades', 'open long CRYPTO:BTC by fading_sellers v1', 'Funding flips are late'):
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
    refuses(gateway, 'submit_decision', 'wake_when', action='wait', reasons=WHY, wake_when=[])
    for wrong in ({'stop': 'Infinity'}, {'stop': '1e999'}, {'target': 'inf'}, {'target': 'nan'}, {'risk_pct': 5e-324}, {'risk_pct': .001}):
        assert call(gateway, 'submit_decision', action='wait', reasons=WHY, **wrong)[0], wrong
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
        d = c.execute("INSERT INTO ai_trader.decision (trader, action, ticker, side, strategy_id, price, candle_closed_at, stop, risk_pct, reasons, wake) VALUES ('claude-2', 'open', 'CRYPTO:GONE', 'long', %s, 100, now(), 95, 1, 'reasons of twenty letters', '[]') RETURNING decision_id", (n,)).fetchone()[0]
        c.execute("INSERT INTO ai_trader.account (trader) VALUES ('claude-2') ON CONFLICT DO NOTHING")
        c.execute("INSERT INTO ai_trader.trade (trader, decision_id, created_at, ticker, side, strategy_id, tested, status, risk_pct, stop, first_stop, entry, entry_at, quantity, risk_usd, leverage, price, read_to) VALUES "
                  "('claude-2', %s, now(), 'CRYPTO:GONE', 'long', %s, false, 'open', 1, 95, 95, 100, now(), 10, 50, 1, 102, now() - interval '3 hours')", (d, n))
    assert 'NO CANDLE OF IT SINCE' in says(gateway, 'read_account', trader='claude-2')
    assert 'close CRYPTO:GONE at 102' in says(gateway, 'submit_decision', trader='claude-2', action='close', ticker='CRYPTO:GONE', reasons=WHY)
    refuses(gateway, 'submit_decision', 'not a coin that is read', trader='claude-2', action='adjust', ticker='CRYPTO:GONE', stop=101.0, reasons=WHY)


def test_what_is_written_cannot_be_changed(database):
    with psycopg.connect(database['url'], autocommit=True) as c:
        for table in ('experiment', 'experiment_result', 'strategy', 'decision', 'note', 'call', 'alarm'):
            assert c.execute(f'SELECT count(*) > 0 FROM ai_trader.{table}').fetchone()[0]
            for statement in (f"UPDATE ai_trader.{table} SET trader = 'x'", f'DELETE FROM ai_trader.{table}', f'TRUNCATE ai_trader.{table}', f'DROP TABLE ai_trader.{table}'):
                with pytest.raises(psycopg.errors.InsufficientPrivilege):
                    c.execute(statement)


def test_every_use_is_written_down_and_no_key_with_it(gateway, database):
    got = rows(database, "SELECT trader, name, asked::text, ok, refused FROM ai_trader.call WHERE trader LIKE 'claude-%'")
    assert {r[0] for r in got} == {'claude-1', 'claude-2'} and any(not ok and 'below' in (why or '') for *_, ok, why in got)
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
