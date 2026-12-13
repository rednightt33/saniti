"""Prototype of the broker import's fetch by broker (EXEC-STOCKBIT-ACTIVITY, ERRORS M664; the user 2026-12-13: "buat
implementation plan dan lakukan tes dulu 1-3 sebelum kita rubah script stock bit runner").

Stockbit answers the per-symbol broker summary (`/marketdetectors/{symbol}`) about 2 times per 30 seconds per account and
every other ask "200" with no data, so the importer's 6 asks per symbol and date cannot finish. This module reads the same
rows by broker: `GET /order-trade/broker/activity` (one broker, one date, one investor type, one board, every symbol with
value, lot, average price and frequency, 1,000 a page). It returns, per symbol, the payload `BrokerImport.upload_day` and
`compare_day` read ({rows, issues, filters, checked_at}, rows in COLS order), so only the fetch changes.

Rules (the per-symbol fetch's checks, `apps/stockbit-updater/broker_import.py` fetch_symbol_once, kept):
- an answer whose data `from`/`to` is not the date was not answered (throttled): asked again after each of WAITS; still
  not answered stops the date with the filter named. An answer naming the date with empty lists is a filter with no trades.
- every row names the filter's broker and the date; the broker code is two capitals or digits; a symbol seen twice in one
  filter and side must carry the same numbers; no negative value, lot, frequency or average; frequencies whole.
- a positive value without an average is an issue (kept), as is a symbol whose buy and sell totals differ.
- rows are kept to the round's symbols, plus (long_codes) every code that is not four capitals.
"""
from __future__ import annotations

import re
import threading
import time
from concurrent.futures import ThreadPoolExecutor
from datetime import datetime, timezone
from decimal import Decimal
from urllib.parse import urlencode

INVESTORS = {'DOMESTIC': 'Domestic', 'FOREIGN': 'Foreign'}
BOARDS = {'REGULER': 'Regular', 'NEGO': 'Nego', 'TUNAI': 'Tunai'}
PAGE = 1000
WAITS = (5, 10, 20, 40, 60)            # seconds before each new ask of a throttled filter (135 s in all)
FOUR = re.compile(r'^[A-Z]{4}$')
BROKER = re.compile(r'^[A-Z0-9]{2}$')


class ActivityError(ValueError):
    pass


def number(item: dict, field: str, where: str, nullable: bool = False) -> Decimal | None:
    v = item.get(field)
    if nullable and v in (None, ''):
        return None
    try:
        d = Decimal(str(v))
    except Exception as exc:  # noqa: BLE001
        raise ActivityError(f'{where}: {field} is not a number: {v!r}') from exc
    if not d.is_finite():
        raise ActivityError(f'{where}: {field} is not finite')
    return d


class ActivityDay:
    """get_json(path) -> the decoded body (a dict); sleep and now are injectable for tests."""

    def __init__(self, get_json, workers: int = 2, waits=WAITS, sleep=time.sleep, emit=lambda event, **k: None):
        self.get_json, self.workers, self.waits, self.sleep, self.emit = get_json, workers, tuple(waits), sleep, emit
        self.lock = threading.Lock()
        self.stats = {'requests': 0, 'throttled': 0}

    def _ask(self, path: str) -> dict:
        body = self.get_json(path)
        with self.lock:
            self.stats['requests'] += 1
        if not isinstance(body, dict):
            raise ActivityError(f'{path.split("?")[0]}: the answer is not an object')
        return body

    def brokers(self) -> list[str]:
        codes, page = [], 1
        while True:
            data = self._ask('/findata-view/marketdetectors/brokers?' + urlencode({'page': page, 'limit': 200})).get('data')
            if not isinstance(data, list):
                raise ActivityError('broker directory: no data array')
            for row in data:
                code = str((row or {}).get('code') or '').upper()
                if not BROKER.match(code):
                    raise ActivityError(f'broker directory: invalid code {code!r}')
                codes.append(code)
            if len(data) < 200:
                break
            page += 1
        if len(codes) != len(set(codes)):
            raise ActivityError('broker directory: duplicate codes')
        return codes

    def _page(self, day: str, broker: str, inv: str, board: str, page: int) -> dict:
        path = '/order-trade/broker/activity?' + urlencode({
            'broker_code': broker, 'from': day, 'to': day, 'market_board': f'MARKET_TYPE_{board}',
            'transaction_type': 'TRANSACTION_TYPE_GROSS', 'investor_type': f'INVESTOR_TYPE_{inv}',
            'limit': str(PAGE), 'page': str(page)})
        for attempt in range(len(self.waits) + 1):
            data = self._ask(path).get('data')
            if isinstance(data, dict) and data.get('from') == day and data.get('to') == day:
                return data
            if attempt == len(self.waits):
                break
            with self.lock:
                self.stats['throttled'] += 1
            self.sleep(self.waits[attempt])
        raise ActivityError(f'{day}/{broker}/{inv}/{board} page {page}: not answered after {len(self.waits) + 1} asks '
                            f'(Stockbit answered without the date: throttled)')

    def fetch_filter(self, day: str, broker: str, inv: str, board: str) -> dict:
        """{(symbol, side): (value, lot, average, freq)} of one filter, every page."""
        out, page = {}, 1
        where = f'{day}/{broker}/{inv}/{board}'
        while True:
            data = self._page(day, broker, inv, board, page)
            t = data.get('broker_activity_transaction')
            if not isinstance(t, dict) or not isinstance(t.get('brokers_buy'), list) or not isinstance(t.get('brokers_sell'), list):
                raise ActivityError(f'{where}: no buy/sell arrays')
            for side, items in (('buy', t['brokers_buy']), ('sell', t['brokers_sell'])):
                for it in items:
                    if not isinstance(it, dict):
                        raise ActivityError(f'{where}: a {side} row is not an object')
                    sym = str(it.get('stock_code') or '').strip().upper()
                    if not sym or len(sym) > 32:
                        raise ActivityError(f'{where}: invalid symbol {it.get("stock_code")!r}')
                    if it.get('broker_code') != broker or str(it.get('date')) != day:
                        raise ActivityError(f'{where}: response identity mismatch ({sym})')
                    w = f'{where}/{sym}/{side}'
                    v, lot, avg = number(it, 'value', w), number(it, 'lot', w), number(it, 'avg_price', w, True)
                    freq = number(it, 'freq', w)
                    if freq != freq.to_integral_value():
                        raise ActivityError(f'{w}: fractional frequency cannot be stored without alteration')
                    if min(v, lot, freq) < 0 or (avg is not None and avg < 0):
                        raise ActivityError(f'{w}: negative source numeric conflicts with target constraints; no ABS applied')
                    rec = (v, lot, avg, int(freq))
                    seen = out.get((sym, side))
                    if seen is not None and seen != rec:
                        raise ActivityError(f'{w}: conflicting duplicate source row')
                    out[(sym, side)] = rec
            if len(t['brokers_buy']) < PAGE and len(t['brokers_sell']) < PAGE:
                return out
            page += 1
            if page > 100:
                raise ActivityError(f'{where}: more than 100 pages')

    def fetch_date(self, day: str, symbols: list[str], long_codes: bool = True, brokers: list[str] | None = None):
        """(day_symbols, payloads, stats): one payload per symbol of `symbols` (empty rows when it did not trade) and per
        long code traded that day; rows in COLS order with Decimals, as fetch_symbol_once returns them."""
        brokers = brokers or self.brokers()
        tasks = [(b, i, bd) for b in brokers for i in INVESTORS for bd in BOARDS]
        t0 = time.monotonic()
        with ThreadPoolExecutor(max_workers=self.workers) as pool:
            results = list(pool.map(lambda a: (a, self.fetch_filter(day, *a)), tasks))
        keep = set(symbols)
        rows: dict[tuple, list] = {}
        dropped = set()
        for (broker, inv, board), found in results:
            for (sym, side), (v, lot, avg, freq) in found.items():
                if sym not in keep and (FOUR.match(sym) or not long_codes):
                    dropped.add(sym)
                    continue
                key = (sym, broker, INVESTORS[inv], BOARDS[board])
                r = rows.setdefault(key, [day, *key, Decimal(0), Decimal(0), Decimal(0), Decimal(0), Decimal(0), Decimal(0),
                                          None, None, 0, 0])
                if side == 'buy':
                    r[5], r[8], r[11], r[13] = v, lot, avg, freq
                else:
                    r[6], r[9], r[12], r[14] = v, lot, avg, freq
        by_symbol: dict[str, list] = {}
        issues: dict[str, list] = {}
        for key, r in rows.items():
            r[7], r[10] = r[5] - r[6], r[8] - r[9]
            by_symbol.setdefault(key[0], []).append(tuple(r))
            for side, v, avg in (('buy', r[5], r[11]), ('sell', r[6], r[12])):
                if v > 0 and avg is None:
                    issues.setdefault(key[0], []).append({'broker': key[1], 'investor': key[2], 'board': key[3],
                                                          'issue': f'missing average on positive trade ({side})'})
        for sym, rs in by_symbol.items():
            tb, ts = sum((r[5] for r in rs), Decimal(0)), sum((r[6] for r in rs), Decimal(0))
            fb, fs = sum(r[13] for r in rs), sum(r[14] for r in rs)
            if tb != ts or fb != fs:
                issues.setdefault(sym, []).append({'issue': 'raw API aggregate imbalance retained', 'buy': tb, 'sell': ts,
                                                   'buy_freq': fb, 'sell_freq': fs})
        long = sorted(s for s in by_symbol if s not in keep)
        day_symbols = list(symbols) + long
        now = datetime.now(timezone.utc).isoformat()
        payloads = [{'rows': sorted(by_symbol.get(s, []), key=lambda r: r[2:5]), 'issues': issues.get(s, []), 'filters': 6,
                     'checked_at': now} for s in day_symbols]
        stats = {'date': day, 'brokers': len(brokers), 'filters': len(tasks), 'rows': len(rows),
                 'symbols_traded': sum(1 for s in symbols if s in by_symbol), 'long_codes': len(long),
                 'dropped_symbols': sorted(dropped), 'seconds': round(time.monotonic() - t0, 1), **self.stats}
        self.emit('activity_date_fetched', **{k: v for k, v in stats.items() if k != 'dropped_symbols'})
        return day_symbols, payloads, stats
