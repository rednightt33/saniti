"""EXEC-LEADERBOARD: the Leaderboard page's files (leaderboard.py), from a fake that answers its statements from small
Feature 05 tables, and through the publisher (the family's index, terminal-api's reading, the overview-stocks reader).
The SQL itself ran on dev's data of 2026-11-09 (read-only; LEADERBOARD_FORMULAS.md: BBCA's figures equal Feature 03's and
Feature 06's)."""
from __future__ import annotations

import datetime as dt
import gzip
import importlib.util
import json
import math
import re
import sys
from pathlib import Path

import pytest

sys.path.insert(0, str(Path(__file__).resolve().parents[1]))
import leaderboard as LB  # noqa: E402
import publisher as pub  # noqa: E402
from test_publisher import BROKERS, PRICES, TODAY, UNIVERSE, FakeBucket, FakeConn, no_wait, offline  # noqa: E402,F401

ROOT = Path(__file__).resolve().parents[3]


def weekdays(to, n):
    out, d = [], dt.date.fromisoformat(to)
    while len(out) < n:
        if d.weekday() < 5:
            out.append(d.isoformat())
        d -= dt.timedelta(days=1)
    return sorted(out)


SESSIONS = weekdays('2026-11-09', 30)               # the broker dates, oldest first
AS_OF = SESSIONS[-1]
PRICE_TO = '2026-12-04'
PROFILE = [('AK', 'UBS Sekuritas', 'Foreign', 'Institutional-heavy'), ('CC', 'Mandiri Sekuritas', 'Domestic', 'Mixed'),
           ('KZ', 'CLSA Sekuritas', 'Foreign', 'Institutional-heavy'), ('YP', 'Mirae Asset', 'Foreign', 'Retail-heavy'),
           ('ZZ', 'Small Sekuritas', 'Domestic', 'Niche')]
CLASSES = {c: k for c, _, _, k in PROFILE}


def regular_rows():
    """Feature 05 Regular rows (date, ticker, broker, investor type, board, bv, sv, bl, sl, bf, sf): BBCA every date with
    five brokers, TLKM only on the dates of an even index (a thin stock), ZERO never (no broker row)."""
    out = []
    for k, d in enumerate(SESSIONS):
        for j, (b, inv) in enumerate((('AK', 'Foreign'), ('KZ', 'Foreign'), ('YP', 'Domestic'), ('CC', 'Domestic'),
                                      ('ZZ', 'Domestic'))):
            bv = 1000.0 * (j + 1) * (1 + k % 3)
            sv = 900.0 * (5 - j) * (1 + k % 2)
            out.append((d, 'BBCA', b, inv, 'Regular', bv, sv, bv / 100, sv / 100, 3, 2))
        if k % 2 == 0:
            out.append((d, 'TLKM', 'YP', 'Domestic', 'Regular', 500.0, 0.0, 5.0, 0.0, 1, 0))
            out.append((d, 'TLKM', 'CC', 'Foreign', 'Regular', 0.0, 500.0, 0.0, 5.0, 0, 1))
    return out


def nonreg_rows():
    """Feature 05 non-regular rows: SMMA a broker crossing itself (Nego, one transaction each side), BMRI two buyers and
    a foreign seller over several transactions, ABCD a stock without a close, EFGH before a split (terms factor 5) and
    after a pending action."""
    d1, d2, d3 = SESSIONS[-1], SESSIONS[-2], SESSIONS[-12]
    return [(d1, 'SMMA', 'DH', 'Domestic', 'Nego', 71e9, 71e9, 61652.0, 61652.0, 1, 1),
            (d1, 'BMRI', 'AK', 'Foreign', 'Nego', 60e9, 0.0, 16000.0, 0.0, 3, 0),
            (d1, 'BMRI', 'CC', 'Domestic', 'Nego', 20e9, 0.0, 5000.0, 0.0, 1, 0),
            (d1, 'BMRI', 'AK', 'Foreign', 'Tunai', 1e6, 1e6, 3.0, 3.0, None, None),
            (d1, 'BMRI', 'KZ', 'Foreign', 'Nego', 0.0, 80e9, 0.0, 21000.0, 0, 4),
            (d2, 'ABCD', 'YP', 'Domestic', 'Nego', 5e9, 5e9, 10000.0, 10000.0, 1, 1),
            (d3, 'EFGH', 'ZZ', 'Domestic', 'Nego', 1e9, 1e9, 2000.0, 2000.0, 1, 1)]


CLOSES = {('SMMA', SESSIONS[-1]): 21400.0, ('BMRI', SESSIONS[-1]): 3710.0, ('EFGH', SESSIONS[-12]): 1000.0}
# the MARKET entity's (IHSG: every security of the broker summary) Nego and Tunai value per date (Feature 06 _INDEX): the
# stocks' rows plus a warrant's Nego (XYZW-W, no stock row) on the newest date and a fund's Tunai two dates before
WARRANT_NEGO, FUND_CASH = 3e9, 2e8


def market_rows():
    per = {}
    for d, t, b, inv, board, bv, *_ in nonreg_rows():
        per[(d, board)] = per.get((d, board), 0) + bv
    per[(SESSIONS[-1], 'Nego')] += WARRANT_NEGO
    per[(SESSIONS[-3], 'Tunai')] = per.get((SESSIONS[-3], 'Tunai'), 0) + FUND_CASH
    return sorted((d, board, v) for (d, board), v in per.items())
# the factor multiplies the lots traded before the ex date (Broker P&L factorAt): EFGH's 1:5 split has factor 5 (one old
# lot is five new lots), so its crossing at 5,000 before the split is 1,000 on the published prices' basis
BASIS = [['EFGH', SESSIONS[-6], 'STOCK_SPLIT', 5.0, 'terms', SESSIONS[-1]],
         ['WXYZ', SESSIONS[-3], 'RIGHT_ISSUE', 1.0, 'pending', None]]
INDUSTRY = {'BBCA': 'Banks', 'TLKM': 'Telecommunication Service', 'ZERO': None}   # others: Undefined
# IDLE: a common stock of the universe without any figure in the files (no broker row, no Feature 01 row, no Nego row)
LISTS = [('LQ45', 'LQ45', '2026-11-09', ['BBCA', 'IDLE', 'TLKM']), ('IDX30', 'IDX30', '2026-11-09', [])]


# EXPLAIN (FORMAT JSON) answers: through the partial index of migration 20261207_001, and without it
INDEX_PLAN = [{'Plan': {'Node Type': 'Hash Join', 'Plans': [{'Node Type': 'Index Only Scan', 'Index Name': LB.NONREG_INDEX,
                                                   'Relation Name': 'Feature_05_Foreign_Domestic_Broker_Detail'},
                                                  {'Node Type': 'Seq Scan', 'Relation Name': 'IDX_Stock_Universe'}]}}]
DATE_PLAN = [{'Plan': {'Node Type': 'Index Scan', 'Index Name': 'Feature_05_Foreign_Domestic_Broker_Detail_trade_date_idx',
                       'Relation Name': 'Feature_05_Foreign_Domestic_Broker_Detail'}}]


class LbConn(FakeConn):
    """FakeConn plus the Leaderboard's statements over regular_rows() and nonreg_rows()."""

    def __init__(self, *a, **kw):
        super().__init__(*a, **kw)
        self.sessions = list(SESSIONS)
        self.f05 = regular_rows() + nonreg_rows()
        self.price_to, self.round, self.size_ok = PRICE_TO, '2026-11-09 13:32:28+00', True
        self.closes = dict(CLOSES)
        self.nonreg_index = True                         # migration 20261207_001 applied and its index valid
        self.market = market_rows()
        self.lb_calls = []

    def _window(self, p):
        per = {}
        for d, t, b, inv, board, bv, sv, *_ in self.f05:
            if board != 'Regular' or not (p['d20'] <= d <= p['d1']) or t not in ('BBCA', 'TLKM'):
                continue
            row = per.setdefault((t, b), [None] * 16)
            for k, n in enumerate(LB.WINDOWS):
                if d >= p[f'd{n}']:
                    row[k] = (row[k] or 0) + bv - sv
                    row[4 + k] = (row[4 + k] or 0) + bv
            for k, n in enumerate(LB.WINDOWS):
                if inv == 'Foreign' and d >= p[f'd{n}']:
                    row[8 + 2 * k] = (row[8 + 2 * k] or 0) + bv
                    row[9 + 2 * k] = (row[9 + 2 * k] or 0) + sv
        return [(t, b, *v) for (t, b), v in sorted(per.items())]

    def _rows(self, sql, params):
        self.lb_calls.append((sql, params))
        stocks = ['ABCD', 'BBCA', 'BMRI', 'EFGH', 'IDLE', 'SMMA', 'TLKM', 'ZERO']
        answers = {
            LB.PROBE_SQL: lambda: [(self.size_ok,)],
            LB.BROKER_DATE_SQL: lambda: [(self.sessions[-1] if self.sessions else None,)],
            LB.SESSIONS_SQL: lambda: [(d,) for d in self.sessions[-params[0]:]],
            LB.PRICE_DATE_SQL: lambda: [(self.price_to,)],
            LB.STAMP_SQL: lambda: [(self.round, 'profile', 'stocks', 'lists', 'size', 'f01-' + params[0])],
            LB.PRICE_STAMP_SQL: lambda: [(100, '12345.0', '2026-12-04 10:00:00+00')],
            LB.STOCKS_SQL: lambda: [(t, INDUSTRY.get(t, 'Undefined')) for t in stocks],
            LB.PROFILE_SQL: lambda: list(PROFILE),
            LB.LISTS_PROBE_SQL: lambda: [(True,)],
            LB.LISTS_SQL: lambda: list(LISTS),
            LB.WINDOW_SQL: lambda: self._window(params),
            LB.DAY_SQL: lambda: [('BBCA', 5325.0, 2.4, 6.9, -10.5), ('TLKM', 2050.0, 3.5, 4.6, -10.1),
                                 ('ZERO', 100.0, 0.0, 0.0, 0.0)],
            LB.SIZE_SQL: lambda: [('BBCA', 1.9e12), ('TLKM', 7.0e11)],
            LB.NONREG_SQL: lambda: [r for r in self.f05 if r[0] in params[0] and r[4] != 'Regular'],
            LB.CLOSES_SQL: lambda: [(t, d, self.closes[(t, d)]) for t, d in zip(*params) if (t, d) in self.closes],
            pub.BASIS_SINCE_SQL: lambda: [],
            LB.NONREG_INDEX_SQL: lambda: [(self.nonreg_index,)] if self.nonreg_index is not None else [],
            LB.MARKET_NONREG_SQL: lambda: [r for r in self.market if params[0] <= r[0] <= params[1]],
            LB.NONREG_PLAN_SQL: lambda: [(json.dumps(INDEX_PLAN if self.nonreg_index else DATE_PLAN),)],
        }
        if sql in answers:
            return answers[sql]()
        return super()._rows(sql, params)

    def calls_of(self, sql):
        return [p for s, p in self.lb_calls if s == sql]


def overview_stocks(dates=None, through=AS_OF):
    """An overview-stocks document: BBCA's daily foreign net over 80 broker dates, TLKM with every other date null."""
    dates = dates or [d for d in weekdays(through, 80)]
    return {'schema': 1, 'ticker': ['BBCA', 'TLKM'], 'fnet_dates': dates,
            'fnet': [[float((k * 37) % 11 - 5) * 1e9 for k in range(len(dates))],
                     [None if k % 2 else 1e8 for k in range(len(dates))]]}


def build(conn=None, carry=None, previous=None, present=None, read=None, basis=BASIS, ov=None):
    conn = conn or LbConn(PRICES, BROKERS, UNIVERSE)
    ov = overview_stocks() if ov is None else ov
    entry = {'sha256': 'ov-' + str(len(ov.get('fnet_dates', [])))} if ov else None
    out = LB.files(conn, {}, [], carry=carry, previous=previous, present=present, read=read, basis=basis,
                   page_entry=lambda f, n: entry, page_read=lambda f, n: ov)
    return out, conn


def by_name(files):
    return {name: doc for name, doc, _, _ in files}


def stock(doc, t):
    s = doc['stocks']
    k = s['t'].index(t)
    return {c: s[c][k] for c in s}, {w: (doc['concentration'][w]['k'][k], doc['concentration'][w]['cr3'][k])
                                     for w in doc['concentration']}


# ---- the rules --------------------------------------------------------------------------------------------------------

def test_top3_ranks_by_net_breaks_ties_by_code_and_counts_fewer_than_three():
    nets = [('AK', 50.0), ('BK', 50.0), ('CC', 10.0), ('DD', -40.0), ('EE', -5.0), ('FF', 0.0), ('GG', 5.0)]
    score, buyers, sellers = LB.top3(nets, 200.0)
    assert buyers == ['AK', 'BK', 'CC'] and sellers == ['DD', 'EE']
    assert score == pytest.approx((110 - 45) / 200 * 100)
    assert LB.top3([('AK', -1.0)], 0.0) == (None, [], ['AK'])                 # no buy value: no score


def test_concentration_and_institution_minus_retail_follow_feature_03_and_fl34():
    nets = [('AK', 60.0), ('KZ', 30.0), ('YP', 10.0), ('CC', 5.0), ('ZZ', -20.0)]
    assert LB.concentration(nets) == (4, round(100 / 105, 6))
    assert LB.concentration([('AK', -1.0)]) == (0, None)
    assert LB.inst_retail(nets, CLASSES, 400.0) == pytest.approx((90 - 10) / 400 * 100)   # Mixed and Niche in no leg
    assert LB.inst_top(nets, CLASSES) == ('AK', pytest.approx(60 / 90 * 100))
    assert LB.inst_top([('AK', -3.0), ('YP', 9.0)], CLASSES) == (None, None)


def test_z_score_and_percentile_follow_the_spec_with_at_least_60_comparators():
    series = [float(k % 7) for k in range(70)]                # 66 five-session sums, 65 before now
    z, p, n = LB.zscore(series)
    past = [sum(series[j - 4:j + 1]) for j in range(4, 69)]
    now = sum(series[-5:])
    mean = sum(past) / len(past)
    sd = math.sqrt(sum((x - mean) ** 2 for x in past) / (len(past) - 1))
    assert n == 65 and z == round((now - mean) / sd, 4) and p == round(100 * sum(x < now for x in past) / 65, 2)
    assert LB.zscore(series[:64]) == (None, None, 59)          # 59 comparators: below the minimum
    gap = list(series)
    gap[30] = None                                              # five sums touch the missing day and are skipped
    assert LB.zscore(gap)[2] == 60
    assert LB.zscore(series[:-1] + [None]) == (None, None, 0)   # no sum now
    assert LB.zscore([1.0] * 80) == (None, 0.0, 75)             # every comparator equal: no SD, nothing below
    long = [float(k % 13) for k in range(400)]
    assert LB.zscore(long)[2] == 252                            # the previous 252 only


# ---- leaderboard-day -----------------------------------------------------------------------------------------------------

def expect_window(t, n):
    """The window figures of `t` over the newest n sessions, computed again from the rows (per broker net over both
    client types)."""
    days = set(SESSIONS[-n:])
    rows = [r for r in regular_rows() if r[1] == t and r[0] in days]
    nets = {}
    for _, _, b, _, _, bv, sv, *_ in rows:
        nets[b] = nets.get(b, 0) + bv - sv
    buy = sum(r[5] for r in rows)
    fb = sum(r[5] for r in rows if r[3] == 'Foreign')
    fs = sum(r[6] for r in rows if r[3] == 'Foreign')
    return nets, buy, sum(r[6] for r in rows), fb, fs


def test_leaderboard_day_holds_the_flow_figures_of_the_broker_date():
    (files, kept, carry), _ = build()
    assert [f[0] for f in files] == ['leaderboard-day', 'leaderboard-investor', 'leaderboard-nonreg', 'leaderboard-nonreg-recent'] and kept == []
    day = by_name(files)['leaderboard-day']
    assert day['broker_date'] == AS_OF and day['price_date'] == PRICE_TO and day['round'].startswith('2026-11-09')
    assert day['sessions'] == SESSIONS[-20:] and day['windows']['5'] == {'from': SESSIONS[-5], 'to': AS_OF, 'sessions': 5}
    # a stock with Regular figures (BBCA, TLKM), a Feature 01 row (ZERO) or non-regular rows only (ABCD, BMRI, EFGH, SMMA);
    # IDLE (a universe stock without any of them) is left out
    assert day['stocks']['t'] == ['ABCD', 'BBCA', 'BMRI', 'EFGH', 'SMMA', 'TLKM', 'ZERO']
    assert day['universe'] == ['ABCD', 'BBCA', 'BMRI', 'EFGH', 'IDLE', 'SMMA', 'TLKM', 'ZERO']
    f, conc = stock(day, 'BBCA')
    assert (f['close'], f['r1d'], f['size']) == (5325.0, 2.4, 1900000000000)
    for n, name in ((1, '1d'), (5, '5d'), (20, '1m')):
        nets, buy, sell, fb, fs = expect_window('BBCA', n)
        assert f[f'value_{name}'] == buy and f[f'fnet_{name}'] == fb - fs
        if n < 20:
            assert (f[f'fbuy_{name}'], f[f'fsell_{name}'], f[f'dbuy_{name}'], f[f'dsell_{name}']) == (fb, fs, buy - fb, sell - fs)
    assert f['fnv_5d'] == round(f['fnet_5d'] / f['value_5d'] * 100, 4)
    assert f['value_10d'] == expect_window('BBCA', 10)[1]           # p5 at 10D: the value of the same 10 broker dates
    assert (f['industry'], stock(day, 'TLKM')[0]['industry'], stock(day, 'ZERO')[0]['industry']) == (
        'Banks', 'Telecommunication Service', None)                 # a NULL or Undefined industry is null
    for n in (1, 5, 10):
        nets, buy, *_ = expect_window('BBCA', n)
        score, buyers, sellers = LB.top3(list(nets.items()), buy)
        assert (f[f'top3_score_{n}d'], f[f'top3_buyers_{n}d'], f[f'top3_sellers_{n}d']) == (score, buyers, sellers)
    for n in (1, 5, 20):
        nets, *_ = expect_window('BBCA', n)
        assert conc[str(n)] == LB.concentration(list(nets.items()))
    assert (f['buyers_1d'], f['cr3_1d']) == conc['1']
    nets, buy, *_ = expect_window('BBCA', 20)
    assert f['inst_retail_20d'] == LB.inst_retail(list(nets.items()), CLASSES, buy)
    assert (f['inst_top_broker_20d'], f['inst_top_share_20d']) == LB.inst_top(list(nets.items()), CLASSES)


def investor_window(t, n, side):
    """One client type's net per broker of `t` over the newest n sessions and the stock's whole buy, from the rows."""
    days = set(SESSIONS[-n:])
    rows = [r for r in regular_rows() if r[1] == t and r[0] in days]
    nets = {}
    for _, _, b, inv, _, bv, sv, *_ in rows:
        nets[b] = nets.get(b, 0) + ((bv - sv) if inv[0] == side else 0)
    return list(nets.items()), sum(r[5] for r in rows)


def test_leaderboard_investor_counts_one_client_types_trades_over_the_stocks_whole_buy():
    (files, _, _), _ = build()
    docs = by_name(files)
    inv, day = docs['leaderboard-investor'], docs['leaderboard-day']
    assert inv['broker_date'] == AS_OF and inv['t'] == day['stocks']['t']
    assert all(len(inv[i][c]) == len(inv['t']) for i in 'FD' for c in LB.INVESTOR_COLUMNS) and set(inv['F']) == set(LB.INVESTOR_COLUMNS)
    for t in ('BBCA', 'TLKM'):
        k = inv['t'].index(t)
        for side in 'FD':
            got = {c: inv[side][c][k] for c in LB.INVESTOR_COLUMNS}
            for n in (1, 5, 10):
                nets, buy = investor_window(t, n, side)
                want = LB.top3(nets, buy) if any(v for _, v in nets) else (None, None, None)
                assert (got[f'top3_score_{n}d'], got[f'top3_buyers_{n}d'], got[f'top3_sellers_{n}d']) == want, (t, side, n)
            for n, name in ((1, '1d'), (5, '5d'), (20, '1m')):
                nets, buy = investor_window(t, n, side)
                assert (got[f'k_{name}'], got[f'cr3_{name}']) == (LB.concentration(nets) if buy else (None, None)), (t, side, n)
            for n in (5, 20):
                nets, buy = investor_window(t, n, side)
                legs = [(c, v) for c, v in nets if v and CLASSES[c] in (LB.INST, LB.RETAIL)]
                assert got[f'inst_retail_{n}d'] == (LB.inst_retail(nets, CLASSES, buy) if legs else None), (t, side, n)
                assert (got[f'inst_top_broker_{n}d'], got[f'inst_top_share_{n}d']) == LB.inst_top(nets, CLASSES), (t, side, n)
    # the two client types add up to every investor: the institution minus retail score is a sum of nets over one divisor
    k = inv['t'].index('BBCA')
    assert inv['F']['inst_retail_5d'][k] + inv['D']['inst_retail_5d'][k] == pytest.approx(stock(day, 'BBCA')[0]['inst_retail_5d'], abs=2e-4)


def test_a_client_type_that_traded_nothing_has_no_score_never_zero():
    """No foreign broker traded: "nobody" is not "balanced" (0), and the page leaves the stock out of the ranking."""
    figures = LB.of_investor({n: [('AK', 0), ('YP', 0)] for n in LB.WINDOWS}, CLASSES, {n: 100.0 for n in LB.WINDOWS})
    assert figures['top3_score_5d'] is None and figures['top3_buyers_5d'] is None and figures['inst_retail_5d'] is None
    assert (figures['k_5d'], figures['cr3_5d'], figures['inst_top_broker_5d']) == (0, None, None)
    # a broker of neither class traded: a top-3 score, no institution minus retail
    figures = LB.of_investor({n: [('CC', 50.0)] for n in LB.WINDOWS}, CLASSES, {n: 100.0 for n in LB.WINDOWS})
    assert figures['top3_score_5d'] == 50.0 and figures['inst_retail_5d'] is None
    # a window without any row of the stock: nothing at all
    figures = LB.of_investor({n: [('AK', 0)] for n in LB.WINDOWS}, CLASSES, {n: None for n in LB.WINDOWS})
    assert all(v is None for v in figures.values())


def test_a_stock_without_rows_in_a_window_has_null_figures_never_zero():
    (files, _, _), _ = build()
    day = by_name(files)['leaderboard-day']
    tl, conc = stock(day, 'TLKM')                             # TLKM trades on every other date: not on the newest one?
    traded_last = (len(SESSIONS) - 1) % 2 == 0
    assert (tl['fnet_1d'] is None) is (not traded_last) and tl['fnet_5d'] is not None
    zero, zconc = stock(day, 'ZERO')                          # a Feature 01 row, no broker row
    assert zero['close'] == 100.0 and all(zero[c] is None for c in ('value_1m', 'fnet_1m', 'top3_score_10d', 'inst_retail_20d'))
    assert zconc == {'1': (None, None), '5': (None, None), '20': (None, None)}


def test_the_brokers_carry_the_four_classes_and_their_domicile_as_a_label():
    (files, _, _), _ = build()
    b = by_name(files)['leaderboard-day']['brokers']
    assert b['code'] == ['AK', 'CC', 'KZ', 'YP', 'ZZ'] and b['cls'] == ['inst', 'mixed', 'inst', 'ret', 'niche']
    assert b['type'] == ['foreign', 'domestic', 'foreign', 'foreign', 'domestic'] and b['name'][0] == 'UBS Sekuritas'
    index = by_name(files)['leaderboard-day']['index']
    # IDLE is a member of LQ45 and a common stock, but has no figure in the files: not among stocks.t, not in the list
    assert index == {'as_of': '2026-11-09', 'lists': [{'code': 'LQ45', 'name': 'LQ45', 'tickers': ['BBCA', 'TLKM']},
                                                      {'code': 'IDX30', 'name': 'IDX30', 'tickers': []}]}


def test_the_z_score_reads_overview_stocks_cut_at_the_broker_date_and_says_why_when_it_cannot():
    ov = overview_stocks(weekdays('2026-11-20', 80))          # it runs past the broker date: cut there
    (files, _, _), _ = build(ov=ov)
    day = by_name(files)['leaderboard-day']
    f, _ = stock(day, 'BBCA')
    end = ov['fnet_dates'].index(AS_OF) + 1
    assert (f['foreign_z5'], f['foreign_pctl5'], f['z5_n']) == LB.zscore(ov['fnet'][0][:end])
    assert f['domestic_pctl5'] == LB.zscore([-v for v in ov['fnet'][0][:end]])[1]
    assert stock(day, 'TLKM')[0]['foreign_z5'] is None        # every 5-session sum touches a null day
    short = overview_stocks(weekdays(SESSIONS[-2], 80))       # overview did not reach the broker date
    (files, _, _), _ = build(ov=short)
    day = by_name(files)['leaderboard-day']
    assert stock(day, 'BBCA')[0]['foreign_z5'] is None and any('not to the broker date' in n for n in day['notes'])
    (files, _, _), _ = build(ov={})
    assert any('overview-stocks is not published' in n for n in by_name(files)['leaderboard-day']['notes'])


# ---- leaderboard-nonreg -------------------------------------------------------------------------------------------------

def nonreg_row(doc, t, d=AS_OF, board='nego'):
    at = {c: k for k, c in enumerate(doc['columns'])}
    rows = [r for r in doc['rows'] if r[at['t']] == t and r[at['d']] == d and r[at['board']] == board]
    assert len(rows) == 1
    return {c: rows[0][k] for c, k in at.items()}


def test_nonreg_has_one_row_per_stock_day_and_board_with_every_buyer_and_seller():
    (files, _, _), _ = build()
    doc = by_name(files)['leaderboard-nonreg']
    assert doc['sessions'] == SESSIONS[-LB.NONREG_SESSIONS:] and doc['columns'] == list(LB.NONREG_COLUMNS)
    # UD153: leaderboard-day states the history the broker-pnl-worker holds, the same number as the nonreg window, so a
    # Custom range the Nego + Cash tab offers from these sessions is never outside the worker's dates
    day = by_name(files)['leaderboard-day']
    assert day['history'] == LB.NONREG_SESSIONS >= len(doc['sessions']) and 'history' in LB.MEANS['day']
    assert LB.NONREG_SESSIONS >= LB.Z_BASE + LB.Z_WINDOW   # the worker's z-score needs its base and window (HISTORY_MIN)
    smma = nonreg_row(doc, 'SMMA')
    assert smma['single'] is True and smma['buyers'] == [['DH', 'D', 71000000000]] == smma['sellers']
    assert smma['price'] == round(71e9 / (61652 * 100), 4) and smma['prem_pct'] == round((71e9 / 6165200 / 21400 - 1) * 100, 4)
    bmri = nonreg_row(doc, 'BMRI')
    assert bmri['value'] == 80e9 and bmri['fbuy'] == 60e9 and bmri['fsell'] == 80e9 and bmri['single'] is False
    assert bmri['buyers'] == [['AK', 'F', 60000000000], ['CC', 'D', 20000000000]] and bmri['sellers'] == [['KZ', 'F', 80000000000]]
    cash = nonreg_row(doc, 'BMRI', board='cash')
    assert cash['tx_buy'] is None and cash['single'] is None and cash['close'] == 3710.0
    abcd = nonreg_row(doc, 'ABCD', SESSIONS[-2])
    assert abcd['close'] is None and abcd['prem_pct'] is None and abcd['price'] == 5000.0   # no close that day
    assert [r[0] for r in doc['rows']] == sorted((r[0] for r in doc['rows']), reverse=True)   # newest date first


def test_the_recent_file_holds_the_newest_rows_and_series_equal_to_the_full_years_rows(monkeypatch):
    monkeypatch.setattr(LB, 'NONREG_RECENT_SESSIONS', 5)        # the fixture's rows span 12 dates: 5 keeps some out
    (files, _, _), conn = build()
    full, recent = by_name(files)['leaderboard-nonreg'], by_name(files)['leaderboard-nonreg-recent']
    assert recent['sessions'] == full['sessions'] and recent['from'] == full['sessions'][-5]
    assert recent['rows'] == [r for r in full['rows'] if r[0] >= recent['from']] and recent['columns'] == full['columns']
    assert len(recent['rows']) < len(full['rows'])                      # EFGH's row of 12 dates ago is out of the rows ...
    at = {d: i for i, d in enumerate(full['sessions'])}
    for board, name in (('nego', 'Nego'), ('cash', 'Tunai')):           # ... and in the stocks' series, equal to the rows' sums
        per = {}
        for r in full['rows']:
            if r[2] == board:
                per.setdefault(r[1], {})[at[r[0]]] = per.get(r[1], {}).get(at[r[0]], 0) + r[3]
        assert recent['daily'][board] == {t: [[i, v] for i, v in sorted(x.items())] for t, x in sorted(per.items())}
        want = [0] * len(full['sessions'])                               # the market's: the MARKET entity's rows (B04)
        for d, b, v in market_rows():
            if b == name:
                want[at[d]] += v
        assert recent['market'][board] == want
    assert recent['daily']['nego']['EFGH'] == [[at[SESSIONS[-12]], 1000000000]]
    assert len(conn.calls_of(LB.NONREG_SQL)) == 1                       # one read for both files


def test_the_premium_is_on_the_published_prices_basis_and_null_with_an_open_basis():
    (files, _, _), _ = build()
    efgh = nonreg_row(by_name(files)['leaderboard-nonreg'], 'EFGH', SESSIONS[-12])
    assert efgh['price'] == 1000.0 and efgh['prem_pct'] == 0.0 and efgh['lots'] == 2000.0   # without the basis: +400%
    raw = [[SESSIONS[-5], 'WXYZ', 'nego', 1000, 1.0, 0, 0, 1, 1, [], []], [AS_OF, 'WXYZ', 'nego', 1000, 1.0, 0, 0, 1, 1, [], []]]
    closes = {('WXYZ', SESSIONS[-5]): 10.0, ('WXYZ', AS_OF): 10.0}
    rows = {r[0]: r for r in LB.priced(raw, closes, LB.basis_by_ticker(BASIS))}
    assert rows[SESSIONS[-5]][7] is None and rows[AS_OF][7] == 0.0   # before the pending action: no premium


def test_the_published_price_and_close_give_the_premium_back():
    """C1207-B02: a close on the published prices' basis has decimals after a corporate action (BNBR 34.8936 on dev); the
    premium is computed from the price and the close as published, so (price / close - 1) x 100 of the two columns is
    prem_pct, whatever their decimals."""
    raw = [[AS_OF, 'BNBR', 'nego', 3574470, 1000.0, 0, 0, 1, 1, [], []],
           [AS_OF, 'FRAC', 'nego', 1234567, 333.0, 0, 0, 1, 1, [], []]]
    closes = {('BNBR', AS_OF): 34.893617021276, ('FRAC', AS_OF): 37.123456789}
    for r in LB.priced(raw, closes, {}):
        price, close, prem = r[5], r[6], r[7]
        assert close == round(closes[(r[1], AS_OF)], LB.PRICE_DIGITS) and price == round(r[3] / (r[4] * 100), LB.PRICE_DIGITS)
        assert prem == round((price / close - 1) * 100, 4), r


def test_every_row_and_list_member_is_a_stock_of_the_day_file():
    """C1207-A03, A04: the universe of the per-stock figures is one list. A stock with non-regular rows only (no Regular
    row in the 20 dates, no Feature 01 row: suspended on the Regular board, or trading off it only) is in stocks.t, so
    the page's Nego panels find it; a list member without any figure is left out of the list."""
    conn = LbConn(PRICES, BROKERS, UNIVERSE)
    conn.f05.append((SESSIONS[-40 + 15], 'IDLE', 'YP', 'Domestic', 'Tunai', 5e6, 5e6, 10.0, 10.0, 1, 1))   # 25 dates ago
    (files, _, _), _ = build(conn)
    docs = by_name(files)
    day, t = docs['leaderboard-day'], set(docs['leaderboard-day']['stocks']['t'])
    for name in ('leaderboard-nonreg', 'leaderboard-nonreg-recent'):
        assert {r[1] for r in docs[name]['rows']} <= t, name
    assert {s for b in docs['leaderboard-nonreg-recent']['daily'].values() for s in b} <= t
    assert 'IDLE' in t and all(set(x['tickers']) <= t for x in day['index']['lists'])
    assert day['index']['lists'][0]['tickers'] == ['BBCA', 'IDLE', 'TLKM']             # a list member once it has a row
    assert set(day['universe']) >= t


def test_the_markets_non_regular_value_covers_the_securities_of_its_denominator():
    """C1207-B04: b1 divides the market's non-regular value by overview-series series.flow's Regular turnover (the MARKET
    entity of Feature 06 _INDEX: every security of the broker summary). The numerator comes from the same table, entity
    and formula, so a warrant's Nego or a fund's Tunai (no stock row) counts in both; the stocks' series stay their
    rows'."""
    import overview as OV
    for sql in (LB.MARKET_NONREG_SQL, OV.MARKET_FLOW_SQL):
        assert 'Feature_06_Foreign_Domestic_INDEX' in sql
    # the same entity: overview.py's MARKET_SQL, the subquery of MARKET_NONREG_SQL
    assert LB.MARKET in LB.MARKET_NONREG_SQL and "entity_kind = 'MARKET'" in OV.MARKET_SQL and "entity_kind = 'MARKET'" in LB.MARKET
    assert 'foreign_buy_1d + f.domestic_buy_1d' in LB.MARKET_NONREG_SQL          # the turnover's formula (overview.py)
    (files, _, _), conn = build()
    recent = by_name(files)['leaderboard-nonreg-recent']
    at = {d: i for i, d in enumerate(recent['sessions'])}
    rows_nego = sum(r[3] for r in by_name(files)['leaderboard-nonreg']['rows'] if r[0] == AS_OF and r[2] == 'nego')
    assert recent['market']['nego'][at[AS_OF]] == rows_nego + WARRANT_NEGO
    assert recent['market']['cash'][at[SESSIONS[-3]]] == FUND_CASH
    assert conn.calls_of(LB.MARKET_NONREG_SQL)[0] == (SESSIONS[-LB.NONREG_SESSIONS:][0], AS_OF)
    # the market's rows move the stamp (the _INDEX tables are refreshed after Feature 05 in a broker round)
    before = LB.stamp(conn, BASIS)
    conn.market = [(d, b, v * 2) for d, b, v in conn.market]
    assert LB.stamp(conn, BASIS) != before


# ---- when the files are written -----------------------------------------------------------------------------------------

def published(files):
    """(previous index, present keys, read) as the publisher hands them to the next run."""
    previous, docs = {}, {}
    for name, doc, rows, as_of in files:
        previous[name] = {'key': f'v1/leaderboard/{name}.{"0" * 16}.json.gz', 'sha256': '0' * 64, 'bytes': 1, 'rows': rows,
                          'as_of': as_of}
        docs[name] = json.loads(json.dumps(doc))
    return previous, {e['key'][3:] for e in previous.values()}, docs.__getitem__


def test_a_new_price_date_alone_rewrites_the_day_file_from_the_previous_one_and_keeps_nonreg():
    (files, _, carry), conn = build()
    previous, present, read = published(files)
    conn.price_to, conn.lb_calls = '2026-12-05', []
    (again, kept, carry2), conn = build(conn, carry, previous, present, read)
    assert [f[0] for f in again] == ['leaderboard-day'] and kept == ['leaderboard-investor', 'leaderboard-nonreg', 'leaderboard-nonreg-recent']
    assert carry2 == carry
    day = again[0][1]
    assert day['price_date'] == '2026-12-05' and day['stocks'] == by_name(files)['leaderboard-day']['stocks']
    assert not conn.calls_of(LB.WINDOW_SQL) and not conn.calls_of(LB.NONREG_SQL) and not conn.calls_of(LB.DAY_SQL)
    assert LB.log_fields(again)['light'] is True


def test_a_new_broker_date_reads_every_nonreg_date_again_never_the_previous_file():
    (files, _, carry), conn = build()
    previous, present, read = published(files)
    new = weekdays('2026-11-10', 1)[0]
    conn.sessions.append(new)
    conn.f05.append((new, 'SMMA', 'DH', 'Domestic', 'Nego', 1e9, 1e9, 1000.0, 1000.0, 1, 1))
    conn.f05 = [r for r in conn.f05 if not (r[1] == 'EFGH' and r[4] == 'Nego')]       # a round rewrote an older date
    conn.lb_calls = []
    asked = []
    (again, kept, carry2), conn = build(conn, carry, previous, present, lambda n: asked.append(n) or read(n))
    assert kept == [] and carry2['main'] != carry['main'] and 'leaderboard-nonreg' not in asked   # no carry of rows
    assert sorted(d for p in conn.calls_of(LB.NONREG_SQL) for d in p[0]) == conn.sessions
    doc = by_name(again)['leaderboard-nonreg']
    assert doc['broker_date'] == new and nonreg_row(doc, 'SMMA', new)['value'] == 1e9
    assert not [r for r in doc['rows'] if r[1] == 'EFGH']                              # the rewrite is read, not carried


def test_the_nonreg_read_goes_through_the_partial_index_in_one_statement_and_says_which_plan_ran():
    conn = LbConn(PRICES, BROKERS, UNIVERSE)
    conn.sessions = weekdays('2026-11-09', 45)
    (files, _, _), conn = build(conn)
    calls = conn.calls_of(LB.NONREG_SQL)
    assert len(calls) == 1 and sorted(calls[0][0]) == conn.sessions
    assert "f.market_board <> 'Regular'" in LB.NONREG_SQL                    # the index predicate, written as it is
    assert LB.log_fields(files)['nonreg_plan'] == {'index': True, 'chunk': LB.NONREG_CHUNK, 'statements': 1,
                                                  'scans': [LB.NONREG_INDEX, 'Seq Scan on IDX_Stock_Universe']}


@pytest.mark.parametrize('state', [None, False])       # no index (migration not applied), or an invalid one (a failed build)
def test_without_the_partial_index_the_read_still_works_in_bounded_chunks(state):
    conn = LbConn(PRICES, BROKERS, UNIVERSE)
    conn.sessions = weekdays('2026-11-09', 45)
    conn.nonreg_index = state
    (files, _, _), conn = build(conn)
    calls = conn.calls_of(LB.NONREG_SQL)
    assert len(calls) == 3 and all(len(p[0]) <= LB.NONREG_CHUNK_SLOW for p in calls)
    assert sorted(d for p in calls for d in p[0]) == conn.sessions
    plan = LB.log_fields(files)['nonreg_plan']
    assert plan['index'] is state and plan['statements'] == 3 and plan['scans'] == ['Feature_05_Foreign_Domestic_Broker_Detail_trade_date_idx']
    assert by_name(files)['leaderboard-nonreg']['rows'] == by_name(build()[0][0])['leaderboard-nonreg']['rows']   # the same rows either way


def test_every_statement_names_its_schema():
    for name in dir(LB):
        sql = getattr(LB, name)
        if name.endswith('_SQL') and isinstance(sql, str) and ' FROM ' in sql:
            own = set(re.findall(r'(?:WITH(?: RECURSIVE)?|,)\s+(\w+)(?:\([\w, ]*\))?\s+AS\s+\(', sql))   # the statement's own WITH names (fnstamp's pub, dep)
            for table in re.findall(r'(?:FROM|JOIN)\s+([^\s(]+)', sql):
                assert table.startswith(('public.', 'pg_')) or table in ('d', 'unnest') or table in own, (name, table)


# ---- through the publisher ------------------------------------------------------------------------------------------------

def terminal_api_bucket():
    spec = importlib.util.spec_from_file_location('terminal_api_bucket', ROOT / 'apps/terminal-api/app/bucket.py')
    mod = importlib.util.module_from_spec(spec)
    spec.loader.exec_module(mod)
    return mod


def publish(conn=None, bucket=None, mode='backfill'):
    conn = conn or LbConn(PRICES, BROKERS, UNIVERSE)
    bucket = bucket or FakeBucket()
    p = pub.Publisher(conn, bucket, today=TODAY)
    p.run(mode)
    return p, conn, bucket


def test_the_files_are_content_keyed_and_indexed_as_terminal_api_reads_them():
    p, conn, bucket = publish()
    state = bucket.get_json('state.json')
    index = state['leaderboard']
    assert sorted(index) == ['leaderboard-day', 'leaderboard-investor', 'leaderboard-nonreg', 'leaderboard-nonreg-recent'] and p.leaderboard_failed is None
    reader = terminal_api_bucket()
    for name, e in index.items():
        assert re.fullmatch(rf'v1/leaderboard/{name}\.{e["sha256"][:16]}\.json\.gz', e['key']) and e['as_of'] == AS_OF
    assert reader.page_index(index, 'leaderboard') == index == pub.leaderboard_entries(index)
    assert tuple(pub.PAGES) == reader.PAGE_FAMILIES and list(pub.PAGES).index('leaderboard') > list(pub.PAGES).index('overview')
    assert not {'leaderboard', 'leaderboard_stamp', 'leaderboard_carry'} & set(reader.STATE_FIELDS)
    assert state['leaderboard_stamp'][0] == AS_OF and state['leaderboard_stamp'][-1] == PRICE_TO
    day = json.loads(gzip.decompress(bucket.objects[index['leaderboard-day']['key'][3:]]))
    # the Overview is not built here (its size function is absent in FakeConn): no z-score, and the file says so
    assert any('overview-stocks is not published' in n for n in day['notes'])


def test_an_unchanged_stamp_writes_nothing_and_a_new_price_date_writes_the_day_file_alone(capsys):
    _, conn, bucket = publish()
    puts = len(bucket.puts)
    publish(conn, bucket, 'daily')
    assert not [k for k in bucket.puts[puts:] if k.startswith('leaderboard/')]
    conn.price_to = '2026-12-05'
    conn.lb_calls = []
    publish(conn, bucket, 'daily')
    written = [k for k in bucket.puts[puts:] if k.startswith('leaderboard/')]
    assert len(written) == 1 and written[0].startswith('leaderboard/leaderboard-day.')
    assert not conn.calls_of(LB.WINDOW_SQL) and not conn.calls_of(LB.NONREG_SQL)


def test_the_publisher_hands_the_overview_stocks_reader_to_the_module(monkeypatch):
    seen = {}

    def spy(conn, names, lists, stream=None, carry=None, previous=None, present=None, read=None, basis=(),
            page_entry=None, page_read=None):
        seen['entry'] = page_entry('overview', 'overview-stocks')
        seen['other'] = page_entry('radar', 'radar-meta')
        return [], [], None
    monkeypatch.setattr(LB, 'files', spy)
    p, _, _ = publish()
    assert 'entry' in seen and seen['entry'] is None and seen['other'] is None   # overview not built; radar not readable


def test_before_its_sources_exist_there_is_no_leaderboard_and_nothing_else_changes(capsys):
    conn = LbConn(PRICES, BROKERS, UNIVERSE)
    conn.size_ok = False
    p, _, bucket = publish(conn)
    assert not bucket.get_json('state.json')['leaderboard'] and p.leaderboard_failed is None


def test_the_liquidity_gate_reads_traded_value_never_the_overview_size():
    # EXEC-MCAP M5-1 (MC11 "2A"): the Leaderboard's gate and card B5 need traded value; overview_stock_size is the
    # Overview's tile size, which turns to market cap (M5-2). No SQL of this module may read the size function.
    import re
    sql = [v for k, v in vars(LB).items() if k.endswith('_SQL') and isinstance(v, str)]
    assert 'stock_traded_value_20d' in LB.SIZE_SQL and 'value_20d' in LB.SIZE_SQL
    assert not [s for s in sql if re.search(r'overview_stock_size', s)], 'a Leaderboard query reads overview_stock_size'
    assert 'stock_traded_value_20d' in LB.PROBE_SQL and 'stock_traded_value_20d' in LB.STAMP_SQL
