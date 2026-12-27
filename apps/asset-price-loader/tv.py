"""TradingView client of the asset door (EXEC-ASSET-DOOR): the scanner (which pairs exist) and the chart socket (bars).

The socket framing follows apps/idx-price-cron/price_update.py and the paging follows the user's history batch package
(request_more_data). TV_AUTH_TOKEN, when set, is sent only in the first frame of a socket to TradingView; it is never
logged, stored or put in an exception. Without it the session is anonymous (shorter intraday history).
"""
from __future__ import annotations

import json
import os
import random
import socket
import ssl
import string
import time
import urllib.request
from urllib.parse import unquote, urlparse

from websocket import WebSocketTimeoutException, create_connection

ORIGIN = "https://www.tradingview.com"
RESOLUTIONS = {"5m": "5", "15m": "15", "30m": "30", "1h": "60", "4h": "240", "1D": "1D", "1W": "1W", "1M": "1M"}
SECONDS = {"5m": 300, "15m": 900, "30m": 1800, "1h": 3600, "4h": 14400, "1D": 86400}
PAGE = 5000


class AuthError(RuntimeError):
    """TradingView refused the token: the whole job stops, no series is marked failed (Part A 22)."""


class SymbolError(RuntimeError):
    """The symbol does not exist or may not be read: this series alone fails."""


def token() -> str | None:
    value = os.environ.get("TV_AUTH_TOKEN", "").strip()
    return value or None


def redact(message: str) -> str:
    value = token()
    return message.replace(value, "[REDACTED]") if value else message


def frame(method: str, params: list) -> str:
    payload = json.dumps({"m": method, "p": params}, separators=(",", ":"))
    return f"~m~{len(payload)}~m~{payload}"


def parse_frames(raw) -> tuple[list[dict], list[str]]:
    if isinstance(raw, bytes):
        raw = raw.decode("utf-8", errors="replace")
    objects, beats, position = [], [], 0
    while (start := raw.find("~m~", position)) >= 0:
        end = raw.find("~m~", start + 3)
        if end < 0:
            break
        try:
            size = int(raw[start + 3:end])
        except ValueError:
            position = end + 3
            continue
        payload = raw[end + 3:end + 3 + size]
        position = end + 3 + size
        if payload.startswith("~h~"):
            beats.append(f"~m~{len(payload)}~m~{payload}")
        elif payload.startswith("{"):
            try:
                objects.append(json.loads(payload))
            except json.JSONDecodeError:
                continue
    return objects, beats


def _proxy() -> dict:
    url = os.environ.get("HTTPS_PROXY") or os.environ.get("https_proxy")
    if not url:
        return {}
    p = urlparse(url if "://" in url else "http://" + url)
    out = {"http_proxy_host": p.hostname, "http_proxy_port": p.port or 80, "proxy_type": "http"}
    if p.username:
        out["http_proxy_auth"] = (unquote(p.username), unquote(p.password or ""))
    return out


def _id(prefix: str) -> str:
    return prefix + "".join(random.choice(string.ascii_lowercase) for _ in range(12))


def fetch_bars(symbol: str, timeframe: str, *, since: int, timeout: float = 90.0, max_pages: int = 30,
               page_delay: float = 0.2, page: int = PAGE) -> tuple[list[tuple], str]:
    """Bars of one series, oldest first, as (open time in UTC seconds, open, high, low, close, volume), and why paging
    stopped. `since` (UTC seconds) ends the paging once an older bar arrived. One socket and one series per call."""
    host = "prodata" if token() else "data"
    try:
        ws = create_connection(f"wss://{host}.tradingview.com/socket.io/websocket", origin=ORIGIN, timeout=30, **_proxy())
    except Exception as e:  # noqa: BLE001
        raise ConnectionError(redact(f"{type(e).__name__}: {e}")[:200]) from None
    try:
        chart = _id("cs_")
        try:
            ws.send(frame("set_auth_token", [token() or "unauthorized_user_token"]))
        except Exception:  # noqa: BLE001 - the frame holds the token
            raise ConnectionError("the authentication frame could not be sent") from None
        ws.send(frame("chart_create_session", [chart, ""]))
        definition = "=" + json.dumps({"symbol": symbol, "adjustment": "splits", "session": "regular"}, separators=(",", ":"))
        ws.send(frame("resolve_symbol", [chart, "sym", definition]))
        ws.send(frame("create_series", [chart, "s1", "s1", "sym", RESOLUTIONS[timeframe], page]))
        bars: dict[int, tuple] = {}
        for _ in range(max_pages):
            before = len(bars)
            reason = _page(ws, bars, time.monotonic() + timeout)
            if bars and min(bars) <= since:
                return _sorted(bars), "since_reached"
            if reason in ("end", "limit"):
                return _sorted(bars), f"server_{reason}"
            if len(bars) == before:
                return _sorted(bars), "no_older_bars"
            time.sleep(page_delay)
            ws.send(frame("request_more_data", [chart, "s1", page]))
        return _sorted(bars), "max_pages"
    finally:
        try:
            ws.close()
        except Exception:  # noqa: BLE001
            pass


def _sorted(bars: dict[int, tuple]) -> list[tuple]:
    return [bars[k] for k in sorted(bars)]


def _page(ws, bars: dict, deadline: float) -> str:
    while time.monotonic() < deadline:
        ws.settimeout(max(0.2, min(5.0, deadline - time.monotonic())))
        try:
            raw = ws.recv()
        except (WebSocketTimeoutException, socket.timeout):
            continue
        objects, beats = parse_frames(raw)
        for beat in beats:
            ws.send(beat)
        reason = absorb(objects, bars)
        if reason is not None:
            return reason
    raise TimeoutError("no complete history page before the deadline")


def absorb(objects: list[dict], bars: dict) -> str | None:
    """Adds the bars of these messages; the completion reason once the page is complete, else None."""
    done = None
    for obj in objects:
        method, params = obj.get("m", ""), obj.get("p", [])
        if method in ("timescale_update", "du") and len(params) >= 2 and isinstance(params[1], dict):
            for point in params[1].get("s1", {}).get("s", []):
                v = point.get("v", [])
                if len(v) >= 5 and all(isinstance(x, (int, float)) for x in v[:5]):
                    bars[int(v[0])] = (int(v[0]), *map(float, v[1:5]), float(v[5]) if len(v) > 5 and v[5] is not None else None)
        elif method == "series_completed":
            done = next((str(x["data_completed"]) for x in reversed(params)
                         if isinstance(x, dict) and x.get("data_completed")), "page")
        elif method == "data_completed":
            done = str(params[-1]) if params else "page"
        elif method == "symbol_error":
            raise SymbolError(redact(json.dumps(params))[:200])
        elif method == "series_error":
            raise SymbolError(redact(json.dumps(params))[:200])
        elif method in ("critical_error", "protocol_error"):
            text = redact(json.dumps(params))[:200]
            raise (AuthError if any(w in text.lower() for w in ("auth", "token", "jwt")) else ConnectionError)(text)
    return done


def resolve(symbols: list[str], *, timeout: float = 30.0, per_socket: int = 60) -> dict[str, dict]:
    """What TradingView says of each symbol (its price scale, currency, delay), without a candle. A symbol it refuses or does
    not answer in time is absent."""
    found: dict[str, dict] = {}
    for i in range(0, len(symbols), per_socket):
        try:
            ws = create_connection("wss://data.tradingview.com/socket.io/websocket", origin=ORIGIN, timeout=30, **_proxy())
        except Exception as e:  # noqa: BLE001
            raise ConnectionError(f"{type(e).__name__}: {e}"[:200]) from None
        try:
            ws.send(frame("set_auth_token", ["unauthorized_user_token"]))
            waiting = {}
            for symbol in symbols[i:i + per_socket]:
                chart = _id("cs_")
                waiting[chart] = symbol
                ws.send(frame("chart_create_session", [chart, ""]))
                ws.send(frame("resolve_symbol", [chart, "sym", "=" + json.dumps({"symbol": symbol, "adjustment": "splits", "session": "regular"},
                                                                               separators=(",", ":"))]))
            deadline = time.monotonic() + timeout
            while waiting and time.monotonic() < deadline:
                ws.settimeout(max(0.2, min(5.0, deadline - time.monotonic())))
                try:
                    raw = ws.recv()
                except (WebSocketTimeoutException, socket.timeout):
                    continue
                objects, beats = parse_frames(raw)
                for beat in beats:
                    ws.send(beat)
                for obj in objects:
                    params = obj.get("p", [])
                    symbol = waiting.pop(params[0], None) if obj.get("m") in ("symbol_resolved", "symbol_error") and params else None
                    if symbol and obj["m"] == "symbol_resolved" and len(params) > 2 and isinstance(params[2], dict):
                        found[symbol] = params[2]
        finally:
            try:
                ws.close()
            except Exception:  # noqa: BLE001
                pass
    return found


def price_decimals(info: dict) -> int | None:
    """The decimals TradingView writes this symbol's price with: its pricescale is 10 to that power (UNIUSDT 1000: 4.379). None for
    a price that is not written in tenths (`fractional`: a future in 1/32) or a scale that is not a power of ten."""
    scale = info.get("pricescale")
    if type(scale) is not int or scale < 1 or info.get("fractional"):
        return None
    n = len(str(scale)) - 1
    return n if scale == 10 ** n and n <= 18 else None


def fetch_daily(symbol: str, *, since: int, **options) -> tuple[list[tuple], str]:
    """Daily bars on UTC days. An exchange whose day opens at another hour (HTX: 16:00 UTC) gets its days built from its 4h
    bars, so every asset's day is the same day. Found from the bars, not from a list of exchanges."""
    bars, reason = fetch_bars(symbol, "1D", since=since, **options)
    if not any(b[0] % 86400 for b in bars):
        return bars, reason
    if "page" in options:
        options["page"] = min(PAGE, options["page"] * 6)
    return utc_days(fetch_bars(symbol, "4h", since=since, **options)[0]), "utc_days_from_4h"


def utc_days(bars: list[tuple]) -> list[tuple]:
    days: dict[int, list] = {}
    for t, o, h, low, c, v in bars:
        d = days.setdefault(t - t % 86400, [t - t % 86400, o, h, low, c, None])
        d[2], d[3], d[4] = max(d[2], h), min(d[3], low), c
        if v is not None:
            d[5] = (d[5] or 0.0) + v
    return [tuple(days[k]) for k in sorted(days)]


def _context():
    return ssl.create_default_context(cafile=os.environ.get("WEBSOCKET_CLIENT_CA_BUNDLE") or None)


def get_json(url: str, body: dict | None = None):
    data = json.dumps(body).encode() if body is not None else None
    request = urllib.request.Request(url, data=data, headers={"Content-Type": "application/json", "User-Agent": "Mozilla/5.0"})
    with urllib.request.urlopen(request, context=_context(), timeout=120) as response:
        return json.load(response)


def scan(name: str, body: dict) -> list[dict]:
    return get_json(f"https://scanner.tradingview.com/{name}/scan", body)["data"]
