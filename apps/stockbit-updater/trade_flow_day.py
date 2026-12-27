"""The daily step of public."IDX_Stock_Flow_Daily" (EXEC-STOCKBIT-FLOW F4, UD640; the user 2026-12-24: "nanti harus di update
dengan stockbit runner juga", 2026-12-27: "Kerjakan ketiganya"): trade flow buy and trade flow sell of every code, one row a
code and date, the Regular board, the whole day. No split by investor type (the user 2026-12-27).

Runs in a round after the broker load, on the same token: about 15 asks and 3 seconds a date.
- What to load is derived: the dates the broker table holds (broker_summary_date_quality, one row a date) from the table's
  first date on that have no flow row. A date missed by a failed round is taken by the next one; a date held is never asked.
- Source: GET /order-trade/top-stock, one date for every code, two lists (buy, sell) in pages of 100. A date counts only when
  every page answered for that date and page, no code stands twice in a list and each list ended on a short page.
- Check before the write: buy + sell of a code is its Regular traded value (each trade has one aggressor), so the date is set
  against the broker rows just loaded. More than GAP_LIMIT of the date's value apart: the source is not whole yet and nothing
  is stored. Measured on the 792 dates of the history: equal on every code but one after 2024-02-06.
- One transaction a date, read back equal. The figures are written as the history's (verification/stockbit_intraday_flow/
  load_full_day.py): whole rupiah and lots, a side without a trade 0, a count the source leaves out NULL.
- A failure is a warning of the round, never its end (as the stock lists and the Radar): the date stays missing and is asked
  again by the next round."""
from __future__ import annotations

import time
from concurrent.futures import ThreadPoolExecutor
from datetime import datetime, timezone
from decimal import Decimal, InvalidOperation
from urllib.parse import urlencode

TABLE = 'public."IDX_Stock_Flow_Daily"'
BROKER = 'public."IDX_Broker_Summary"'
BOARD = 'Regular'
PATH = '/order-trade/top-stock'
PAGE = 100                        # rows a list and page
WORKERS = 3                       # pages asked at once, as the history was pulled (10,327 asks without a refusal)
WAITS = (3, 8, 20, 45)            # seconds before a page is asked again when the answer is not its date and page
MAX_PAGES = 60
GAP_LIMIT = Decimal('0.001')      # the share of a date's Regular value the two sources may differ by
MAX_DATES = 60                    # dates a round takes, oldest first (the rest wait for the next round)
MAX_FAILED = 3                    # dates in a row that fail before the step ends
FIGURES = ('buy_value', 'sell_value', 'buy_lots', 'sell_lots', 'buy_freq', 'sell_freq')


class TradeFlowError(ValueError):
    pass


def whole(item, field: str, where: str, required: bool = True) -> int | None:
    """The whole number of a row's field ({"raw": ...}), or None when the source leaves it out."""
    raw = (item.get(field) or {}).get('raw') if isinstance(item.get(field), dict) else None
    if raw in (None, ''):
        if required:
            raise TradeFlowError(f'{where}: no {field}')
        return None
    try:
        v = Decimal(str(raw))
    except InvalidOperation as exc:
        raise TradeFlowError(f'{where}: {field} is not a number: {raw!r}') from exc
    if not v.is_finite() or v < 0:
        raise TradeFlowError(f'{where}: {field} is {raw!r}')
    return int(v)


def fetch(get_json, day: str, sleep=time.sleep) -> list[tuple]:
    """[(code, buy_value, sell_value, buy_lots, sell_lots, buy_freq, sell_freq)] of every code of `day`, by code."""
    def page(n: int) -> dict:
        path = f'{PATH}?' + urlencode({'start': day, 'end': day, 'investor_type': 'INVESTOR_TYPE_ALL',
                                       'market_type': 'MARKET_TYPE_REGULER', 'value_type': 'VALUE_TYPE_GROSS', 'page': n})
        for wait in (0, *WAITS):
            if wait:
                sleep(wait)
            data = (get_json(path) or {}).get('data') or {}
            info = data.get('response_info') or {}
            if str(info.get('start_date')) == day and str(info.get('end_date')) == day and info.get('page') == n:
                return data
        raise TradeFlowError(f'{day} page {n}: no answer for that date and page after {len(WAITS) + 1} asks')

    sides, sizes, n = {'top_buy': {}, 'top_sell': {}}, {'top_buy': [], 'top_sell': []}, 1
    with ThreadPoolExecutor(WORKERS) as pool:
        while True:
            answers, ended = list(pool.map(page, range(n, n + WORKERS))), False
            for at, data in enumerate(answers, n):
                for side, held in sides.items():
                    items = data.get(side) or []
                    sizes[side].append(len(items))
                    for item in items:
                        code = str(item.get('code') or '').strip().upper()
                        where = f'{day}/{side}/{code or "?"}'
                        if not code:
                            raise TradeFlowError(f'{where}: a row without a code on page {at}')
                        if code in held:
                            raise TradeFlowError(f'{where}: twice in the list')
                        held[code] = (whole(item, 'value', where), whole(item, 'lot', where), whole(item, 'frequency', where, required=False))
                ended = ended or not (data.get('top_buy') or data.get('top_sell'))
            if ended:
                break
            n += WORKERS
            if n > MAX_PAGES:
                raise TradeFlowError(f'{day}: more than {MAX_PAGES} pages')
    for side, z in sizes.items():
        first_short = next(k for k, v in enumerate(z) if v < PAGE)
        if any(z[first_short + 1:]):
            raise TradeFlowError(f'{day}/{side}: rows after a short page {z}')
        if z[first_short] == 0 and first_short and page(first_short + 1).get(side):   # ended on a full page: asked once more
            raise TradeFlowError(f'{day}/{side}: page {first_short + 1} was empty once')
        if not sides[side]:
            raise TradeFlowError(f'{day}: an empty {side} list')
    none = (0, 0, 0)
    rows = []
    for code in sorted(sides['top_buy'].keys() | sides['top_sell'].keys()):
        b, s = sides['top_buy'].get(code, none), sides['top_sell'].get(code, none)
        rows.append((code, b[0], s[0], b[1], s[1], b[2], s[2]))
    return rows


def pending_dates(pg) -> list[str]:
    return [r[0] for r in pg.execute(f"""SELECT q.trade_date::text FROM public.broker_summary_date_quality q
        WHERE q.trade_date >= (SELECT min(trade_date) FROM {TABLE})
          AND NOT EXISTS (SELECT 1 FROM {TABLE} f WHERE f.trade_date = q.trade_date) ORDER BY 1""").fetchall()]


def against_broker(pg, day: str, rows: list[tuple]) -> dict:
    """{codes, differ, gap (the share of the date's value), not_in_broker}; raises when the date is not whole."""
    broker = {t: v for t, v in pg.execute(f"""SELECT "Symbol", sum("Buy Value") FROM {BROKER}
        WHERE "Date" = %s AND "Market Board" = %s GROUP BY 1 HAVING sum("Buy Value") > 0""", (day, BOARD)).fetchall()}
    total = sum(broker.values(), Decimal(0))
    if not total:
        raise TradeFlowError(f'{day}: the broker table has no {BOARD} trade to check against')
    flow = {r[0]: r[1] + r[2] for r in rows}
    apart = {t: abs(flow.get(t, 0) - v) for t, v in broker.items() if abs(flow.get(t, 0) - v) >= 1}
    gap = sum(apart.values(), Decimal(0)) / total
    if gap > GAP_LIMIT:
        worst = ', '.join(sorted(apart, key=apart.get, reverse=True)[:3])
        raise TradeFlowError(f'{day}: {len(apart)} codes and {100 * gap:.2f} % of the value apart from the broker data ({worst}): not stored')
    return {'codes': len(rows), 'differ': len(apart), 'gap': float(round(gap, 8)), 'not_in_broker': sorted(flow.keys() - broker.keys())}


def store(pg, day: str, rows: list[tuple], fetched_at: datetime) -> None:
    cols = ', '.join(FIGURES)
    with pg.transaction():
        pg.execute("SET LOCAL lock_timeout = '20s'")
        pg.execute("SET LOCAL statement_timeout = '2min'")
        pg.execute(f'CREATE TEMP TABLE flow_day (ticker text, {", ".join(f"{c} numeric" for c in FIGURES)}) ON COMMIT DROP')
        with pg.cursor() as cur:
            with cur.copy(f'COPY flow_day (ticker, {cols}) FROM STDIN') as copy:
                for r in rows:
                    copy.write_row(r)
        pg.execute(f"""INSERT INTO {TABLE} (trade_date, ticker, market_board, {cols}, source_fetched_at)
            SELECT %s, ticker, %s, {', '.join(c if not c.endswith('_freq') else f'{c}::bigint' for c in FIGURES)}, %s FROM flow_day""",
                   (day, BOARD, fetched_at))
        held, equal = pg.execute(f"""SELECT count(*), count(*) FILTER (WHERE ({', '.join('t.' + c for c in FIGURES)})
            IS NOT DISTINCT FROM ({', '.join('i.' + c for c in FIGURES)})) FROM {TABLE} t LEFT JOIN flow_day i USING (ticker)
            WHERE t.trade_date = %s AND t.market_board = %s""", (day, BOARD)).fetchone()
        if held != len(rows) or equal != len(rows):
            raise TradeFlowError(f'{day}: {held} rows stored, {equal} equal, {len(rows)} read; rolled back')


def run(pg, get_json, emit, sleep=time.sleep) -> dict:
    """{'dates': [stored], 'rows', 'failed': {date: why}, 'waiting': dates left, 'not_in_broker': {date: codes}}."""
    if pg.execute('SELECT to_regclass(%s)', (TABLE,)).fetchone()[0] is None:
        return {'skipped': 'the table is not in this database'}
    dates = pending_dates(pg)
    out = {'dates': [], 'rows': 0, 'failed': {}, 'waiting': max(0, len(dates) - MAX_DATES), 'not_in_broker': {}}
    in_a_row = 0
    for day in dates[:MAX_DATES]:
        t0 = time.monotonic()
        try:
            fetched_at = datetime.now(timezone.utc)
            rows = fetch(get_json, day, sleep)
            seen = against_broker(pg, day, rows)
            store(pg, day, rows, fetched_at)
        except Exception as exc:  # noqa: BLE001 - a date that fails is asked again by the next round
            out['failed'][day] = f'{type(exc).__name__}: {exc}'[:300]
            emit('trade_flow_failed', date=day, error=out['failed'][day])
            in_a_row += 1
            if in_a_row == MAX_FAILED:
                out['waiting'] += len(dates[:MAX_DATES]) - len(out['dates']) - len(out['failed'])
                break
            continue
        in_a_row = 0
        out['dates'].append(day)
        out['rows'] += len(rows)
        if seen['not_in_broker']:
            out['not_in_broker'][day] = seen['not_in_broker'][:50]
        emit('trade_flow_stored', date=day, seconds=round(time.monotonic() - t0, 1), **seen)
    return out
