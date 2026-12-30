"""ERRORS M1257: the new Screener's calculation failed, or could not read its data, and nobody was told: app/table_health.py.

One warning when the service has said twice that it is not well, one when it does not answer three times, again only after six
hours, one "normal" when it is well again; never from the live site; every message in the shape telegram-monitor takes."""
import asyncio
import importlib.util
import json
import sys
from datetime import date, datetime, timezone
from pathlib import Path
from types import SimpleNamespace

import httpx

from app import table_health as H

T0 = datetime(2026, 12, 28, 11, 0, tzinfo=timezone.utc).timestamp()          # 18:00 WIB
WELL = {'ok': True, 'table': '2026-12-28-ae9ef50f5d1e', 'failures': 0, 'behind_s': 0, 'checked_at': '2026-12-28T11:00:00.000Z', 'last_error': None}
ILL = {**WELL, 'ok': False, 'why': ['3 rounds in a row failed'], 'table': '2026-12-23-ae9ef50f5d1e', 'failures': 3, 'behind_s': 3120, 'last_error': 'secret place'}


def monitor():
    """telegram-monitor's own module: the shape it takes and the words it sends."""
    path = Path(__file__).resolve().parents[2] / 'telegram-monitor' / 'telegram_monitor.py'
    spec = importlib.util.spec_from_file_location('telegram_monitor_for_table', path)
    module = importlib.util.module_from_spec(spec); sys.modules[spec.name] = module; spec.loader.exec_module(module)
    return module


def play(answers, site='beta', step=300, start=T0, market=None, live=False):
    """The watcher over these answers of /health, one every five minutes: what it posted."""
    posts, clock, asked = [], [start], []

    def service(request):
        asked.append(str(request.url)); a = answers[len(asked) - 1]
        if a is None:
            raise httpx.ConnectError('down', request=request)
        return httpx.Response(200, json=a)

    def telegram(request):
        posts.append(json.loads(request.content)); assert request.headers['x-notify-secret'] == 's' * 40
        return httpx.Response(200)
    s = SimpleNamespace(site=site, screener_table_url='http://screener-table.invalid:8080', telegram_notify_url='http://tm.invalid/notify', telegram_support_secret='s' * 40)
    w = H.Watch(s, httpx.MockTransport(service), httpx.MockTransport(telegram), clock=lambda: clock[0], traded=market, **({'site': 'live', 'url': 'http://screener-table-live.invalid:8080'} if live else {}))

    async def go():
        for _ in answers:
            await w.tick(); clock[0] += step
        await w.aclose()
    asyncio.run(go())
    assert all(u == f'http://screener-table{"-live" if live else ""}.invalid:8080/health' for u in asked)
    return w, posts


def test_a_calculation_that_fails_is_told_once_and_its_end_too():
    tm = monitor()
    _, posts = play([WELL, ILL, ILL, ILL, ILL, WELL, WELL])
    assert [p['details']['event'] for p in posts] == ['failing', 'normal']
    for p in posts:
        assert p['source_table'] == tm.SCREENER_TABLE_SOURCE and 'secret' not in json.dumps(p['details'])
        text = tm.build_screener_table_message(tm.parse_screener_table_health(p['execution_id'], p['details']))
        assert 'Screener baru' in text
    assert posts[0]['details'] == {'event': 'failing', 'site': 'beta', 'at': '2026-12-28 18:10:00', 'table_day': '2026-12-23', 'failures': 3,
                                   'behind_minutes': 52, 'unread_minutes': 10, 'minutes': None}


def test_one_bad_answer_is_not_told_and_a_lasting_one_again_after_six_hours():
    assert play([WELL, ILL, WELL, ILL, WELL])[1] == []
    _, posts = play([ILL] * 80)
    assert [p['details']['event'] for p in posts] == ['failing', 'failing']


def test_a_service_away_is_told_after_a_quarter_hour():
    tm = monitor()
    _, posts = play([None, None, WELL, None, None, None, None, WELL])
    assert [p['details']['event'] for p in posts] == ['down', 'normal'] and posts[0]['details']['minutes'] == 15
    assert 'tidak menjawab' in tm.build_screener_table_message(tm.parse_screener_table_health(posts[0]['execution_id'], posts[0]['details']))


def test_an_answer_of_a_service_before_this_release_is_read_as_well():
    assert play([{'ok': True, 'table': None, 'failures': 0}] * 4)[1] == []


def test_the_live_site_and_a_site_without_the_service_do_not_watch():
    w, _ = play([WELL], site='live')
    assert not w.ready and play([WELL])[0].ready


def test_each_site_has_an_engine_and_both_are_watched_from_the_beta():
    """ERRORS M1659: since the beta reads a copy, nobody watched the live site's engine. Its address is the copy's without the ending."""
    s = lambda site, url: SimpleNamespace(site=site, screener_table_url=url, telegram_notify_url='http://tm.invalid/notify', telegram_support_secret='s' * 40)        # noqa: E731
    two = H.watches(s('beta', 'http://screener-table-beta.railway.internal:8080'))
    assert [(w.site, w.url, w.ready) for w in two] == [('beta', 'http://screener-table-beta.railway.internal:8080', True), ('live', 'http://screener-table.railway.internal:8080', True)]
    assert len(H.watches(s('beta', 'http://screener-table.railway.internal:8080'))) == 1, 'one engine for both sites is read once'
    assert not any(w.ready for w in H.watches(s('live', 'http://screener-table.railway.internal:8080'))), 'the live site watches nothing'
    tm = monitor()
    _, posts = play([ILL, ILL], live=True)
    assert [p['details']['site'] for p in posts] == ['live']
    assert 'situs live' in tm.build_screener_table_message(tm.parse_screener_table_health(posts[0]['execution_id'], posts[0]['details']))


def test_prices_of_the_day_that_did_not_come_are_told_once_after_eight_in_the_evening():
    """UD1016: only on a day the market traded, only after 20:00 WIB, once a day, and its end when that day's prices are in."""
    tm, at = monitor(), lambda day, hour: datetime(2026, 12, day, hour - 7, 0, tzinfo=timezone.utc).timestamp()
    asked = []

    def market(day):
        async def read():
            asked.append(day)
            if day is None:
                raise ConnectionError('Redis is away')
            return date(2026, 12, day)
        return read
    old, new = {**WELL, 'table': '2026-12-23-ae9ef50f5d1e'}, WELL
    _, posts = play([old] * 40 + [new] * 3, start=at(28, 19), market=market(28))          # 19:00 to 22:30
    assert [(p['details']['event'], p['details']['at'][11:16]) for p in posts] == [('late', '20:00'), ('normal', '22:20')]
    assert len(asked) == 1, 'the day the market traded is read once in an evening'
    text = tm.build_screener_table_message(tm.parse_screener_table_health(posts[0]['execution_id'], posts[0]['details']))
    assert 'Harga saham hari ini belum masuk' in text and '23 Dec 2026' in text
    # past midnight the day before is still missing: nothing is told twice, and it is not called normal
    assert [p['details']['event'] for p in play([old] * 80, start=at(28, 20), market=market(28))[1]] == ['late']
    # a holiday, prices that came, live prices that cannot be read, a reader that is not asked to tell it, an engine without a table yet
    for answer, day in ((old, 23), (new, 28), (old, None)):
        assert play([answer] * 12, start=at(28, 20), market=market(day))[1] == []
    assert play([old] * 12, start=at(28, 20))[1] == [] and play([{**WELL, 'table': None}] * 12, start=at(28, 20), market=market(28))[1] == []


def test_an_evening_nobody_read_is_made_good_the_next_morning_and_old_prices_are_told_once():
    """ERRORS M1675: edge-bff away from 20:00 to midnight left a day's missing prices untold for ever, and a live feed that died with the price load made every day look like a holiday."""
    tm, at = monitor(), lambda day, hour: datetime(2026, 12, day, hour - 7, 0, tzinfo=timezone.utc).timestamp()

    def market(day):
        async def read():
            return day and date(2026, 12, day)
        return read
    old = {**WELL, 'table': '2026-12-23-ae9ef50f5d1e'}
    _, posts = play([old] * 6, start=at(29, 8), market=market(28))
    assert [(p['details']['event'], p['details']['at'][11:16]) for p in posts] == [('late', '08:00')]
    # the day of today is not judged before the evening, nor a day whose prices are there
    assert play([old] * 6, start=at(28, 15), market=market(28))[1] == [] and play([WELL] * 6, start=at(29, 8), market=market(28))[1] == []
    # a week without a newer day, from either source: told once, and it says that a holiday looks the same
    for day in (23, None):
        _, posts = play([old] * 12, start=at(30, 20), market=market(day))
        assert [p['details']['event'] for p in posts] == ['old']
        text = tm.build_screener_table_message(tm.parse_screener_table_health(posts[0]['execution_id'], posts[0]['details']))
        assert '7 hari tidak bertambah' in text and 'libur panjang' in text


def test_what_is_missing_is_named_with_the_log_that_says_why():
    """ERRORS M1675: the broker sums or the daily prices missing read "layanannya melapor tidak sehat", with the names of another failure's log lines."""
    tm = monitor()
    _, posts = play([{**WELL, 'ok': False, 'missing': ['prices', 'files', 'something else']}] * 3)
    text = tm.build_screener_table_message(tm.parse_screener_table_health(posts[0]['execution_id'], posts[0]['details']))
    assert posts[0]['details']['missing'] == ['prices', 'files'] and 'harga harian sejak 2018' in text and 'PRICES_FAILED' in text and 'ROUND_FAILED' not in text
    for bad in ('prices', ['another'], [1]):
        try:
            tm.parse_screener_table_health(posts[0]['execution_id'], {**posts[0]['details'], 'missing': bad})
        except ValueError:
            continue
        raise AssertionError(bad)
