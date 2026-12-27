"""F0: which coins, on which exchange, from when (EXEC-ASSET-DOOR R1, R3). Read only; writes one manifest file.

  python discover.py <manifest.json> [workers]

The exchange order and the accepted quotes come from the manifest's own `tiers` (written here once from TIERS below for
crypto) and from then on from the table asset_venue_tier. Every rule that decides a coin is a pure function, tested.
"""
from __future__ import annotations

import bisect
import collections
import json
import sys
import time
from concurrent.futures import ThreadPoolExecutor
from datetime import datetime, timedelta, timezone
from statistics import median

import tv

CMC = ("https://api.coinmarketcap.com/data-api/v3/cryptocurrency/listing?start=1&limit=600&sortBy=market_cap&sortType=desc"
       "&convert=USD&cryptoType=all&tagType=all&aux=tags,platform,cmc_rank,date_added,circulating_supply")
# the user's order, 2026-12-17 (EXEC-ASSET-DOOR, "Konfirmasi user")
TIERS = ["BINANCE", "BYBIT", "KUCOIN", "OKX", "GATE", "KRAKEN", "BITGET", "MEXC", "HTX", "CRYPTOCOM", "COINBASE"]
# quotes in order, per exchange. BINANCE:...USD is no Binance market but an index (its bars start on 2016-12-24, before
# Binance's first own bar of 2017-08-17; 28 symbols read 2026-12-24)
QUOTES = {v: ["USDT", "USDC"] if v == "BINANCE" else ["USDT", "USD", "USDC"] for v in TIERS}
# their traded value is nearly the same for unrelated coins (audit 2026-12-24): never chosen because they look busy
UNPROVEN = {"MEXC", "HTX"}
LATE = 3 * 86400                                              # a pair whose 4h candles begin this much after its days is used from then on
WEEK, HALF, NEAR, TENTH = 7 * 86400, 0.5, 0.02, 0.1          # traded(): the window, the share of its 5m candles, the price, the value
YEARS = 10
DAY = 86400
NAME_PRICE = 0.1
LONG_HOLE_DAYS, REUSE_RATIO, RISE_RATIO = 90, 3.0, 20.0      # own_start; measured on 4,637 pairs 2026-12-24
# coins the user wants out (2026-12-24: "drop saja coin2 itu, tidak perlu ada", UD558; "Keluarkan 6", UD559; "drop this coin", UD564; "ok drop keluarkan", UD566), cmc id -> symbol; `seed` removes their prices
DROPPED = {39683: "USDGO", 37006: "SPYX", 38067: "SPYon", 38094: "QQQon", 38093: "NVDAon", 2299: "ELF", 39042: "POWER",
           38029: "TSLAon", 37028: "INTCX", 38014: "MUon", 38001: "GOOGLon", 3330: "USDP",
           37057: "QQQX", 42398: "POD", 40175: "MUx", 28735: "UNP", 8049: "TORN", 1320: "ARDR",
           33120: "INIT", 29256: "USDY", 4041: "MX",
           40671: "OUSD", 38942: "USDsui", 42594: "SHLDx", 31379: "ZCHF", 32796: "EURCV", 39549: "FIDD", 35954: "LION",
           2982: "MVL", 36901: "SN44", 4943: "DAI", 41878: "CATE", 36288: "EDGE", 2545: "ABT", 22620: "ACX",
           2273: "UQC", 3801: "BORA", 28340: "SMART", 3957: "LEO", 32864: "AUSD", 33849: "HSK", 19891: "USDD",
           38935: "TGBP", 36896: "VANTA"}


def match(coins: list[dict], tv_coins: list[dict]) -> tuple[dict, dict]:
    """CMC id -> TradingView base_currency_id: the same ticker and a market cap within 0.5-2x, one candidate only. Else the same
    full name (or CMC slug) and a price within NAME_PRICE: a renamed coin keeps its old ticker on TradingView (Sanctum: CLOUD),
    and the two sites may count the supply differently."""
    by_symbol, by_name = collections.defaultdict(list), collections.defaultdict(list)
    for row in tv_coins:
        by_symbol[(row["d"][0] or "").upper()].append(row["d"])
        by_name[_plain(row["d"][2])].append(row["d"])
    found, refused = {}, {}
    for c in coins:
        quote = c["quotes"][0]
        cap = quote["marketCap"] or 0
        same = by_symbol.get(c["symbol"].upper(), [])
        close = [d for d in same if d[3] and cap and 0.5 <= d[3] / cap <= 2]
        named = {d[1] for name in {_plain(c["name"]), _plain(c.get("slug"))} - {""} for d in by_name.get(name, [])
                 if d[4] and quote.get("price") and abs(d[4] / quote["price"] - 1) <= NAME_PRICE}
        if len(close) == 1:
            found[c["id"]] = close[0][1]
        elif len(named) == 1:
            found[c["id"]] = named.pop()
        else:
            refused[c["id"]] = "NOT_ON_TRADINGVIEW" if not same else ("AMBIGUOUS" if close else "MARKET_CAP_DIFFERS")
    return found, refused


def _plain(name: str | None) -> str:
    return "".join(ch for ch in (name or "").lower() if ch.isalnum())


def spot_pairs(rows: list[dict], tiers: list[str], quotes: dict[str, list[str]]) -> dict[str, list[dict]]:
    """base id -> its plain spot pairs on the accepted exchanges and quotes, the preferred one first. A symbol with a suffix
    is another product under the same base id: .P a perpetual, .3L a leveraged token."""
    out: dict = collections.defaultdict(list)
    for row in rows:
        base, quote, venue, kind = row["d"][:4]
        if kind == "spot" and venue in tiers and quote in quotes[venue] and row["s"].split(":", 1)[1].isalnum():
            out[base].append({"symbol": row["s"], "venue": venue, "quote": quote})
    for pairs in out.values():
        pairs.sort(key=lambda p: (tiers.index(p["venue"]), quotes[p["venue"]].index(p["quote"])))
    return dict(out)


def own_start(bars: list[tuple], long_holes: bool = True) -> int | None:
    """The first bar of the present coin's own history, None when it is the first bar of all. The market never closes, so an
    open far from the last close that lasts (the median close of 5 bars on each side moves as much) is another coin under a
    reused ticker, or a redenomination: the history before it has another scale. A print that goes back is only a bad print. A
    hole of LONG_HOLE_DAYS or more (delisted, listed again) also starts anew, so an exchange that has the days can fill them."""
    start = None
    for i in range(1, len(bars)):
        x, y = bars[i - 1], bars[i]
        if long_holes and (y[0] - x[0]) // DAY - 1 >= LONG_HOLE_DAYS:
            start = y[0]
        elif _far(y[1], x[4]) and _far(median(b[4] for b in bars[i:i + 5]), median(b[4] for b in bars[max(0, i - 5):i])):
            start = y[0]
        elif (y[4] / x[4] > RISE_RATIO and i + 1 < len(bars)
              and median(b[4] for b in bars[i:i + 5]) / median(b[4] for b in bars[max(0, i - 5):i]) > RISE_RATIO):
            start = bars[i + 1][0]              # an exchange that carries the last close into the open: the coin changed inside the bar
    return start


def _far(a: float, b: float) -> bool:
    return max(a / b, b / a) > REUSE_RATIO


def traded(order: list[str], week: dict[str, list[tuple]], now: int, current: str | None = None) -> str | None:
    """The first pair of `order` that really trades (UD565), None when none does. Of the week's 5m candles: half hold a trade
    (Bitget fills empty ones with volume 0), the price stays within NEAR of the pairs' median (the median of its hourly
    differences: one print proves nothing), and the value is a tenth of the busiest pair's or more, and no less than `current`'s."""
    real = {s: [b for b in week.get(s) or [] if b[5] and now - WEEK <= b[0] < now] for s in order}
    value = {s: sum(b[4] * b[5] for b in bars) for s, bars in real.items()}
    hours = range(now - WEEK + DAY, now, 3600)
    close = {}
    for s, bars in real.items():
        times = [b[0] for b in bars]
        close[s] = [bars[i - 1][4] if (i := bisect.bisect_right(times, h)) else None for h in hours]
    middle = [median(x) if (x := [c[i] for c in close.values() if c[i]]) else None for i in range(len(hours))]
    trusted = [s for s in order if s.split(":")[0] not in UNPROVEN]
    top = max((value[s] for s in trusted), default=0)
    for s in trusted:
        apart = [abs(c / m - 1) for c, m in zip(close[s], middle) if c and m]
        if (len(real[s]) >= HALF * WEEK / 300 and apart and median(apart) <= NEAR and value[s] >= TENTH * top
                and value[s] >= value.get(current, 0)):
            return s
    return None


def plan_asset(pairs: list[dict], daily: dict[str, list[tuple]], added: int = 0) -> dict | None:
    """_plan() with every long hole cut; when that loses history no other exchange has, and CMC knew the coin before the hole
    (`added`), the holes are the coin's own quiet time and are kept."""
    strict = _plan(pairs, daily, True)
    whole = _plan(pairs, daily, False)
    if strict and whole:
        start = lambda p: min(x["first"] for x in p["pairs"] if x["role"] != "alternate")  # noqa: E731
        if start(whole) < start(strict) - LONG_HOLE_DAYS * DAY and added and added <= start(whole) + LONG_HOLE_DAYS * DAY:
            return whole
    return strict


def _plan(pairs: list[dict], daily: dict[str, list[tuple]], long_holes: bool) -> dict | None:
    """The stitch of one asset (R3) from the daily bars of its pairs, preferred pair first. primary = the first pair with bars;
    prefix = the pair with the oldest own history when older than the primary's (a tie goes to the preferred pair). The
    switch is 00:00 UTC of the primary's first full day, its second daily bar: the listing day itself is partial."""
    own = {}
    for p in pairs:
        bars = daily.get(p["symbol"]) or []
        start = own_start(bars, long_holes)
        bars = [b for b in bars if start is None or b[0] >= start]
        if bars:
            own[p["symbol"]] = (start, bars)
    order = [p["symbol"] for p in pairs if p["symbol"] in own]
    if not order:
        return None
    first = {s: own[s][1][0][0] for s in order}
    primary, prefix = order[0], min(order, key=lambda s: (first[s], order.index(s)))
    switch = gap = days = None
    if first[prefix] < first[primary]:
        bars = own[primary][1]
        switch = bars[1][0] if len(bars) > 1 else first[primary]
        other = {b[0]: b[4] for b in own[prefix][1]}
        gaps = sorted(abs(other[b[0]] / b[4] - 1) * 100 for b in [b for b in bars if b[0] >= switch and b[0] in other][:7])
        gap, days = (round(gaps[len(gaps) // 2], 4) if gaps else None), len(gaps)
    out = []
    for p in pairs:
        s = p["symbol"]
        if s not in own:
            continue
        role = "primary" if s == primary else "prefix" if switch and s == prefix else "alternate"
        out.append({**p, "role": role, "own_from": own[s][0], "first": first[s], "last": own[s][1][-1][0], "last_close": own[s][1][-1][4],
                    "bars": len(own[s][1]), "from": switch if role == "primary" and switch else own[s][0],
                    "to": switch if role == "prefix" else None})
    return {"pairs": out, "gap_pct": gap, "overlap_days": days}


def main() -> None:
    out, workers = sys.argv[1], int(sys.argv[2]) if len(sys.argv) > 2 else 8
    now = datetime.now(timezone.utc)
    since = int((now - timedelta(days=365.25 * YEARS)).timestamp())
    coins = tv.get_json(CMC)["data"]["cryptoCurrencyList"]
    assert len(coins) == 600 and sorted(c["cmcRank"] for c in coins) == list(range(1, 601)), len(coins)
    tv_coins = tv.scan("coin", {"columns": ["base_currency", "base_currency_id", "description", "market_cap_calc", "close"], "range": [0, 5000]})
    found, refused = match(coins, tv_coins)
    ids, rows = sorted(set(found.values())), []
    for i in range(0, len(ids), 50):
        rows += tv.scan("crypto", {"filter": [{"left": "base_currency_id", "operation": "in_range", "right": ids[i:i + 50]},
                                              {"left": "exchange", "operation": "in_range", "right": TIERS},
                                              {"left": "currency", "operation": "in_range", "right": sorted({q for v in QUOTES.values() for q in v})}],
                                   "columns": ["base_currency_id", "currency", "exchange", "type"], "range": [0, 20000]})
    pairs = spot_pairs(rows, TIERS, QUOTES)
    symbols = [p["symbol"] for ps in pairs.values() for p in ps]
    print(f"coins 600 matched {len(found)} with spot {len(pairs)} daily series to read {len(symbols)}", flush=True)

    def read(symbol):
        for attempt in range(4):
            try:
                return symbol, tv.fetch_daily(symbol, since=since, timeout=60)[0], None
            except tv.SymbolError as e:
                return symbol, [], str(e)
            except Exception as e:  # noqa: BLE001
                error = f"{type(e).__name__}: {e}"[:200]
                time.sleep(2 * attempt)
        return symbol, [], error

    daily, errors = {}, []
    with ThreadPoolExecutor(workers) as pool:
        for symbol, bars, error in pool.map(read, symbols):
            daily[symbol] = [b for b in bars if b[0] >= since]
            if error:
                errors.append({"symbol": symbol, "error": error})
            if len(daily) % 250 == 0:
                print(f"read {len(daily)}/{len(symbols)} errors {len(errors)}", flush=True)
    end = int(now.timestamp())

    def recent(symbol):
        for attempt in range(4):
            try:
                return symbol, tv.fetch_bars(symbol, "5m", since=end - WEEK, timeout=60, max_pages=1, page=2100)[0]
            except tv.SymbolError:
                return symbol, []
            except Exception:  # noqa: BLE001
                time.sleep(2 * attempt)
        return symbol, []

    with ThreadPoolExecutor(workers) as pool:
        week = dict(pool.map(recent, symbols))
    for ps in pairs.values():
        prefer(ps, traded([p["symbol"] for p in ps], week, end))

    def begins(symbol):
        for attempt in range(4):
            try:
                return symbol, tv.fetch_bars(symbol, "4h", since=since, timeout=60)
            except tv.SymbolError:
                break
            except Exception:  # noqa: BLE001
                time.sleep(2 * attempt)
        return symbol, ([], "unread")

    firsts = [next((p["symbol"] for p in ps if daily.get(p["symbol"])), None) for ps in pairs.values() if len(ps) > 1]
    with ThreadPoolExecutor(workers) as pool:
        for symbol, (four, reason) in pool.map(begins, [s for s in firsts if s]):
            daily[symbol] = from_intraday(daily[symbol], four, reason)
    json.dump(build(now, since, coins, found, refused, pairs, daily, errors), open(out, "w"), separators=(",", ":"))


def from_intraday(daily: list[tuple], four: list[tuple], reason: str) -> list[tuple]:
    """The days of a pair from where its 4h candles begin, when the source has no older ones (`server_end`) and has the days: the exchange
    before it then fills every timeframe, not only the days (TRAC on Gate: days since 2024-04, 4h since 2025-11)."""
    if not daily or not four or reason != "server_end" or four[0][0] <= daily[0][0] + LATE:
        return daily
    return [b for b in daily if b[0] >= four[0][0] - four[0][0] % DAY]


def prefer(pairs: list[dict], symbol: str | None) -> None:
    """The pair that really trades comes first; the order of the exchanges decides when none does."""
    pairs.sort(key=lambda p: p["symbol"] != symbol)


def added(coin: dict) -> int:
    return int(datetime.fromisoformat(coin["dateAdded"].replace("Z", "+00:00")).timestamp())


def build(now, since, coins, found, refused, pairs, daily, errors) -> dict:
    assets = []
    for c in coins:
        base = found.get(c["id"])
        plan = plan_asset(pairs[base], daily, added(c)) if base in pairs and c["id"] not in DROPPED else None
        skip = "DROPPED" if c["id"] in DROPPED else refused[c["id"]] if base is None else "NO_SPOT_PAIR_IN_TIERS" if base not in pairs else None if plan else "NO_DAILY_BARS"
        assets.append({"cmc_id": c["id"], "rank": c["cmcRank"], "symbol": c["symbol"], "name": c["name"], "tags": c.get("tags") or [],
                       "price": c["quotes"][0]["price"], "tv_id": base, "cmc_added": c["dateAdded"][:10], "skip": skip,
                       **(plan or {"pairs": [], "gap_pct": None, "overlap_days": None})})
    role = lambda a, r: next((p for p in a["pairs"] if p["role"] == r), None)  # noqa: E731
    print(json.dumps({"priced": sum(a["skip"] is None for a in assets), "errors": len(errors),
                      "skipped": collections.Counter(a["skip"] for a in assets if a["skip"]),
                      "primary": collections.Counter(role(a, "primary")["venue"] for a in assets if a["pairs"]),
                      "stitched": sum(bool(role(a, "prefix")) for a in assets)}), flush=True)
    return {"taken_at": now.isoformat(), "asset_class": "CRYPTO", "tiers": TIERS, "quotes": QUOTES, "years": YEARS, "since": since,
            "errors": errors, "assets": assets, "cmc": coins}


if __name__ == "__main__":
    main()
