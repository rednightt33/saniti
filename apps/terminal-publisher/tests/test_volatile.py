"""UD664: EDGE Volatile's bars (volatile.py): the Terminal's own band (volatile_fixture.json, written from its formula by
apps/edge-bff/terminal/tests/calc/volatile_served.test.ts), the levels, the market's shares and the document."""
import json
import sys
from pathlib import Path

import pytest

sys.path.insert(0, str(Path(__file__).resolve().parents[1]))
import volatile as V  # noqa: E402

FIXTURE = json.loads((Path(__file__).parent / 'volatile_fixture.json').read_text())


def test_the_band_is_the_terminals():
    got = V.excess(FIXTURE['closes'])
    assert [i for i, (a, b) in enumerate(zip(got, FIXTURE['excess'])) if (a is None) != (b is None)] == []
    assert max(abs(a - b) for a, b in zip(got, FIXTURE['excess']) if a is not None) < 1e-5


def test_a_value_reads_only_the_days_up_to_its_own():
    c = FIXTURE['closes']
    whole = V.excess(c)
    for t in (130, 205, 500, 645, 720):
        assert V.excess(c[:t + 1])[t] == pytest.approx(whole[t], abs=1e-9)


@pytest.mark.parametrize('x, want', [(None, None), (0.0, 0), (0.1, -1), (-0.1, 1), (0.184, -1), (0.2, -2), (-0.5, 3), (1.0, -4), (-9.0, 5)])
def test_below_the_band_is_up_and_the_further_the_higher(x, want):
    assert V.level(x) == want


def days(n):
    return [f'{2000 + i // 336:04d}-{i // 28 % 12 + 1:02d}-{i % 28 + 1:02d}' for i in range(n)]


def heat(tickers, volume=10_000_000):
    h, c = V.Heat(), FIXTURE['closes']
    for t in tickers:
        h.add(t, [(d, x, x, x, x, volume) for d, x in zip(days(len(c)), c)])
    return h


def test_the_markets_share_counts_liquid_stocks_and_every_stock_keeps_its_levels():
    h = heat([f'T{i:02d}' for i in range(V.LEAST_STOCKS)])
    h.add('THIN', [(d, x, x, x, x, 10) for d, x in zip(days(900), FIXTURE['closes'])])      # Rp 10 thousand a day: not in the share
    doc, rows, as_of = h.doc()
    at = {d: i for i, d in enumerate(doc['d'])}
    down = next(i for i, x in enumerate(FIXTURE['excess']) if x and x < 0)
    k = at[days(900)[down]]
    assert (doc['up'][k], doc['dn'][k], doc['n'][k]) == (100.0, 0.0, V.LEAST_STOCKS)
    assert rows == len(doc['d']) == len(doc['up']) == len(doc['dn']) == len(doc['n']) and as_of == doc['d'][-1]
    assert doc['tickers']['THIN'] == doc['tickers']['T00'] and doc['tickers']['T00']['from'] == days(900)[V.MA + V.LOOKBACK - 2]
    v = doc['tickers']['T00']['v']
    assert dict(zip(v[::2], v[1::2]))[k] == V.level(FIXTURE['excess'][down]) > 0
    assert V.log_fields([(V.FILE, doc, rows, as_of)])['liquid'] == V.LEAST_STOCKS


def test_too_few_stocks_make_no_file():
    assert heat(['A', 'B']).doc() is None and V.Heat().doc() is None
    short = V.Heat()
    short.add('NEW', [(d, 100, 100, 100, 100, 1e9) for d in days(50)])
    assert short.stocks == {}


def test_a_run_whose_prices_change_nothing_writes_nothing():
    """publish_page compares the stamp: the same bars give the same one, another close another."""
    one, again, other = (heat([f'T{i:02d}' for i in range(V.LEAST_STOCKS)]) for _ in range(3))
    other.add('X', [(d, x, x, x, x, 1) for d, x in zip(days(900), FIXTURE['closes'][::-1])])
    assert V.stamp(None, heat=one) == V.stamp(None, heat=again) != V.stamp(None, heat=other)
    (name, doc, rows, as_of), = V.files(None, {}, [], heat=one)[0]
    assert V.NAME.fullmatch(name) and rows == len(doc['d']) and as_of == doc['d'][-1]
    empty = V.Heat()
    V.stamp(None, heat=empty)
    assert V.files(None, {}, [], heat=empty) == ([], [], None)      # publish_page keeps what is published


def test_a_daily_run_publishes_it_from_its_own_prices_and_keeps_it_when_nothing_moved(monkeypatch):
    """publisher.py: the file comes out of the run that builds the `price` file, under its content key, indexed in state.json."""
    test_publisher = pytest.importorskip('test_publisher')
    pub = test_publisher.pub
    monkeypatch.setattr(V, 'LEAST_STOCKS', 1)
    monkeypatch.setattr(V, 'MA', 2)
    monkeypatch.setattr(V, 'LOOKBACK', 2)
    monkeypatch.setattr(V, 'LIQUID_VALUE', 0.0)
    prices = [('BBCA', f'2026-{m:02d}-{d:02d}', c, c, c, c, 1000.0) for (m, d), c in zip([(m, d) for m in (8, 9) for d in range(1, 28)], FIXTURE['closes'])]
    conn, bucket = test_publisher.FakeConn(prices, test_publisher.BROKERS, test_publisher.UNIVERSE), test_publisher.FakeBucket()
    run = lambda mode: pub.Publisher(conn, bucket, today=test_publisher.TODAY).run(mode)   # noqa: E731
    run('backfill')
    state = bucket.get_json('state.json')
    (name, entry), = state['volatile'].items()
    assert name == V.FILE and pub.volatile_entries(state['volatile']) == state['volatile'] and entry['as_of'] == prices[-1][1]
    before = set(bucket.objects)
    run('packs')
    assert bucket.get_json('state.json')['volatile'] == state['volatile'] and {k for k in set(bucket.objects) - before if k.startswith('volatile')} == set()
    run('events')                                                    # a run that reads no prices keeps the index
    assert bucket.get_json('state.json')['volatile'] == state['volatile']
