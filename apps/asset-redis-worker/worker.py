"""Live prices of the asset door in Redis-Assets (EXEC-ASSET-DOOR F4 "C"; the user 2026-12-24: "Go, Redis terpisah").

One anonymous 5m series per active 24/7 asset from TradingView, on the pair the daily cron stores (asset_venue, role primary).
15m, 30m, 1h, 4h and 1D are summed from 5m on UTC days: equal to TradingView's own bars (21,914 bars, 0 price differences,
verification/asset_door/probe_5m_sums.py). Postgres-Assets is only read; asset-price-cron is its only writer.

Redis (nothing saved to disk: every (re)connect asks HISTORY 5m bars, more than the window, so TradingView's answer alone rebuilds it):
- asset:bars:{tf}:{asset_id}  hash, bar_open_s -> JSON [open, high, low, close, volume, closed 0/1, seq, prev_open_s]: today and the two
  UTC days before (cron down for a whole day leaves no gap).
- asset:venues                hash, asset_id -> the TradingView pair of its bars.
- asset:delay                 hash, asset_id -> the seconds TradingView holds that pair back (0: real time), as it said on the last connect.
- channel asset:live          JSON list of {tf, t, b, o, h, l, c, v, st, seq, p, e} as idx:live, or {t, reload: 1}: read the hashes again.
- asset:worker:heartbeat      counters every HEARTBEAT_S, gone 30 s after the last. asset:worker:epoch: gone when Redis started empty.
A reader loads the hashes after it subscribes, and again after a reconnect or a reload; per bar the newest seq wins. The sites read as
REDIS_READER_USER, whom this worker makes (READER_RULES: these keys and this channel, reading only).
"""
from __future__ import annotations

import asyncio
import ctypes
import gc
import json
import logging
import math
import os
import re
import secrets
import time
import urllib.request
from bisect import bisect_left
from dataclasses import dataclass, field
from datetime import datetime, timedelta, timezone

from websockets.asyncio.client import connect
from websockets.exceptions import WebSocketException

URL, ORIGIN = "wss://data.tradingview.com/socket.io/websocket?from=chart&type=chart", "https://www.tradingview.com"
TF = {"5m": 300, "15m": 900, "30m": 1800, "1h": 3600, "4h": 14400, "1D": 86400}
STEP, DAY = 300, 86400
WINDOW_DAYS = 2           # full UTC days kept before today
LATE_S = 3600             # a day's window moves an hour after midnight: a correction of its last bars still lands
HISTORY = 900             # 5m bars per (re)connect = 75 h; the window is at most 73 h
GRACE_S = 120             # with no later bar, a bar closes this long after its end
SWEEP_S, HEARTBEAT_S = 30, 10
SILENT_S, VENUE_SILENT_S, VENUE_MIN = 60, 900, 5
ASK_AGAIN_S = 60          # a coin without an answer is asked for again after this long, then after twice as long each time
TELL_SHARE, TELL_COIN = 0.0005, 10   # UD563: the daily check tells above this share of the candles, or this many of one coin
RELOAD_ABOVE = 50         # more changes than this for one asset: one reload instead of the bars
CHANNEL, HEARTBEAT, EPOCH, VENUES = "asset:live", "asset:worker:heartbeat", "asset:worker:epoch", "asset:venues"
DELAY = "asset:delay"
FEED = "asset:derivatives"  # the keys and the channel of asset-derivative-feed, which this worker watches: a service that is gone cannot tell
FEED_GONE_S = 300
READER_RULES = ("~asset:*", "resetchannels", f"&{CHANNEL}", f"&{FEED}", "-@all", "+@connection", "+hget", "+hmget", "+hgetall", "+hlen", "+exists",
                "+ttl", "+subscribe", "+unsubscribe")
SOURCE = "Asset_Redis_Live"
CALENDAR = "24/7 UTC"      # asset_catalog.calendar
KINDS = ("differing", "missing_in_redis", "missing_in_postgres", "not_closed")
WIB = timezone(timedelta(hours=7))
LOG = logging.getLogger("asset-redis-worker")
HEADER = re.compile(r"~m~(\d+)~m~")

Values = tuple   # open, high, low, close, volume (None: the source gave none)


def key(tf: str, asset_id: str) -> str:
    return f"asset:bars:{tf}:{asset_id}"


def day_start(now: float) -> int:
    return int(now - LATE_S) // DAY * DAY


def window_start(now: float) -> int:
    return day_start(now) - WINDOW_DAYS * DAY


@dataclass
class Line:
    """One socket: when it last said anything (its pings count, every 10 s)."""
    heard: float = 0.0


@dataclass
class Asset:
    asset_id: str
    symbol: str
    bars: dict[int, Values] = field(default_factory=dict)   # 5m bars since `start`
    start: int = 0
    before: int | None = None                               # the newest 5m bar older than `start`
    live: set = field(default_factory=set)                  # (tf, open) written as not closed
    ready: bool = False                                     # Redis holds the window
    linked: bool = False                                    # this socket's snapshot came
    line: Line = field(default_factory=Line)                # the socket it is asked on

    def known_to(self, now: float) -> float:
        """Until when everything that was traded is known: a candle is closed by this clock and not by the wall's. While the feed is away a candle stays open: closed with the
        part that had come, it was read as the hour's close (101 for a true 98) by alerts that then never read it again (the audit of 2026-12-30, ERRORS M1751)."""
        return min(now, self.line.heard) if self.linked else 0.0

    @property
    def venue(self) -> str:
        return self.symbol.split(":", 1)[0]


@dataclass(frozen=True)
class Row:
    tf: str
    asset_id: str
    t: int
    values: Values
    closed: bool
    seq: int
    prev: int | None

    def stored(self) -> str:
        return json.dumps([*self.values, int(self.closed), self.seq, self.prev], separators=(",", ":"))

    def message(self) -> dict:
        o, h, low, c, v = self.values
        return {"tf": self.tf, "t": self.asset_id, "b": self.t, "o": o, "h": h, "l": low, "c": c, "v": v,
                "st": "closed" if self.closed else "live", "seq": self.seq, "p": self.prev, "e": self.t + TF[self.tf]}


_seq = 0


def next_seq() -> int:
    global _seq
    _seq = max(_seq + 1, time.time_ns() // 1000)
    return _seq


def merge(parts: list[Values]) -> Values:
    volumes = [p[4] for p in parts]
    return (parts[0][0], max(p[1] for p in parts), min(p[2] for p in parts), parts[-1][3],
            None if None in volumes else math.fsum(volumes))


def rows_of(asset: Asset, source: dict[int, Values], touched, now: float, whole_from: int) -> list[Row]:
    """The bars of every timeframe holding the touched 5m bars, and the bars that are closed now. `whole_from`: buckets that open
    earlier may miss a part in `source`, so they are left as they are."""
    opens = sorted(source)
    if not opens:
        return []
    rows = []
    for tf, length in TF.items():
        ended = lambda t: opens[-1] >= t + length or now >= t + length + GRACE_S   # noqa: E731, B023
        buckets = {t - t % length for t in touched} | {t for f, t in asset.live if f == tf and ended(t)}
        for b in sorted(buckets):
            i, j = bisect_left(opens, b), bisect_left(opens, b + length)
            if b < whole_from or i == j:
                asset.live.discard((tf, b))
                continue
            last = opens[i - 1] if i else asset.before
            closed = ended(b)
            (asset.live.discard if closed else asset.live.add)((tf, b))
            rows.append(Row(tf, asset.asset_id, b, merge([source[t] for t in opens[i:j]]), closed, next_seq(),
                            None if last is None else last - last % length))
    return rows


def settle(asset: Asset, source: dict[int, Values], now: float) -> None:
    """Hold the bars of the current day only; the newest older one stays as the link."""
    start = max(asset.start, day_start(now))
    old = [t for t in source if t < start]
    asset.before = max(old, default=asset.before)
    asset.bars = {t: v for t, v in source.items() if t >= start} if old or source is not asset.bars else asset.bars
    asset.start = start


def push(asset: Asset, points: list[tuple[int, Values]], now: float) -> list[Row]:
    """The bars TradingView pushes on a running socket. A bar of a day already settled is left to the cron."""
    touched = [t for t, v in points if t >= asset.start and asset.bars.get(t) != v]
    if not touched:
        return []
    asset.bars.update((t, v) for t, v in points if t >= asset.start)
    rows = rows_of(asset, asset.bars, touched, now, asset.start)
    settle(asset, asset.bars, now)
    return rows


def snapshot(asset: Asset, points: list[tuple[int, Values]], now: float) -> tuple[list[Row], bool, dict]:
    """The answer to a (re)connect: (rows, whether they are the whole window, what the held bars had wrong)."""
    floor, taken = window_start(now), dict(points)
    first = not asset.ready
    whole_from = floor
    if len(points) >= HISTORY:
        whole_from = max(floor, min(taken) + 1)            # the oldest bar's bucket may have begun before it
    held, settled = asset.bars, max(asset.bars, default=0)
    audit = {"checked": 0, "missed": 0, "price": 0, "volume": 0}
    for t, v in taken.items():
        if first or t < asset.start or t >= settled:       # the newest held bar was still moving
            continue
        audit["checked"] += 1
        if t not in held:
            audit["missed"] += 1
        elif held[t][:4] != v[:4]:
            audit["price"] += 1
        elif held[t] != v:
            audit["volume"] += 1
    source = {**({} if first else held), **taken}
    if first:
        asset.live.clear()
        asset.start = 0
        asset.before = max((t for t in taken if t < floor), default=None)
        source = {t: v for t, v in source.items() if t >= floor}
        touched = list(source)
    else:
        touched = [t for t, v in taken.items() if t >= asset.start and held.get(t) != v]
    rows = rows_of(asset, source, touched, now, whole_from)
    settle(asset, source, now)
    return rows, first, audit


# ---- TradingView ----

def frame(message: str) -> str:
    return f"~m~{len(message)}~m~{message}"


def messages(packet):
    packet, at = packet.decode() if isinstance(packet, bytes) else packet, 0
    while at < len(packet):
        header = HEADER.match(packet, at)
        if header is None:
            raise ValueError("unexpected frame header")
        at = header.end() + int(header[1])
        if at > len(packet):
            raise ValueError("incomplete frame")
        yield packet[header.end():at]


def point(raw: list) -> tuple[int, Values] | None:
    """[time, open, high, low, close, volume] -> (open time, values), or None when it cannot be a bar of the grid."""
    number = lambda x: type(x) in (int, float) and math.isfinite(x)   # noqa: E731
    if len(raw) < 5 or not all(number(x) for x in raw[:5]) or raw[0] % STEP:
        return None
    o, h, low, c = map(float, raw[1:5])
    v = float(raw[5]) if len(raw) > 5 and number(raw[5]) and raw[5] >= 0 else None
    if not (0 < low <= min(o, c) and h >= max(o, c)):
        return None
    return int(raw[0]), (o, h, low, c, v)


async def subscribe(socket, sessions: dict[str, Asset], first: bool = True) -> None:
    async def send(method, params):
        await socket.send(frame(json.dumps({"m": method, "p": params}, separators=(",", ":"))))
    if first:
        await send("set_auth_token", ["unauthorized_user_token"])
    for name, asset in sessions.items():
        definition = "=" + json.dumps({"symbol": asset.symbol, "adjustment": "splits", "session": "regular"}, separators=(",", ":"))
        await send("chart_create_session", [name, ""])
        await send("resolve_symbol", [name, "sym", definition])
        await send("create_series", [name, "s1", "s1", "sym", "5", HISTORY, ""])


class Stop(Exception):
    """The feeds start again (Redis came back empty, or the scope changed)."""


class Worker:
    def __init__(self, client, redis_error, *, per_socket=50, resnapshot_s=21600, clock=time.time, reader=None) -> None:
        self.client, self.redis_error, self.clock = client, redis_error, clock
        self.per_socket, self.resnapshot_s = per_socket, resnapshot_s
        self.reader = reader                               # (user, password) of the sites' read-only user, or None
        self.assets: dict[str, Asset] = {}
        self.stats = dict(sockets_planned=0, sockets_open=0, reconnects=0, frames=0, rows=0, dropped=0, refused=0, asked_again=0, last_write_ms=0)
        self.pushed: dict[str, float] = {}                 # venue -> its last bar
        self.pruned = 0
        self.trim = asyncio.Event()                        # memory to hand back: a socket ended, or its history was read
        self.silent: dict[str, float] = {}                 # venue ("" = everything) -> since when, told
        self.feed_seen: float | None = None                # the last heartbeat of asset-derivative-feed
        self.feed_told: float | None = None                # since when it is gone, told

    # -- Redis --

    async def write(self, rows: list[Row], whole: list[str] = ()) -> None:
        """One transaction, then the news. `whole`: assets whose hashes are written anew."""
        if not rows and not whole:
            return
        fields: dict[str, dict] = {}
        count: dict[str, int] = {}
        for r in rows:
            fields.setdefault(key(r.tf, r.asset_id), {})[r.t] = r.stored()
            count[r.asset_id] = count.get(r.asset_id, 0) + 1
        async with self.client.pipeline(transaction=True) as p:
            for asset_id in whole:
                p.delete(*(key(tf, asset_id) for tf in TF))
            for name, mapping in fields.items():
                p.hset(name, mapping=mapping)
                p.expire(name, (WINDOW_DAYS + 2) * DAY)
            await p.execute()
        reload = {a for a, n in count.items() if n > RELOAD_ABOVE} | set(whole)
        news = [{"t": a, "reload": 1} for a in sorted(reload)] + [r.message() for r in rows if r.asset_id not in reload]
        await self.client.publish(CHANNEL, json.dumps(news, separators=(",", ":")))
        self.stats["rows"] += len(rows)
        self.stats["last_write_ms"] = int(self.clock() * 1000)

    async def scope(self, wanted: list[tuple[str, str]]) -> bool:
        """The assets to follow. A coin that left or changed exchange loses its bars first: two exchanges never mix."""
        new = dict(wanted)
        held = await self.client.hgetall(VENUES)
        gone = [a for a, symbol in held.items() if new.get(a) != symbol]
        changed = new != {a: x.symbol for a, x in self.assets.items()}
        async with self.client.pipeline(transaction=True) as p:
            for a in gone:
                p.delete(*(key(tf, a) for tf in TF))
                p.hdel(VENUES, a)
                p.hdel(DELAY, a)
            if new:
                p.hset(VENUES, mapping=new)
            await p.execute()
        if gone:
            await self.client.publish(CHANNEL, json.dumps([{"t": a, "reload": 1} for a in gone]))
            LOG.info("cleared %s", " ".join(gone[:20]))
        self.assets = {a: self.assets[a] if a in self.assets and self.assets[a].symbol == s else Asset(a, s) for a, s in wanted}
        return changed

    async def prune(self, now: float) -> None:
        floor = window_start(now)
        if self.pruned == floor:
            return
        names = [key(tf, a) for a in self.assets for tf in TF]
        for i in range(0, len(names), 200):
            part = names[i:i + 200]
            async with self.client.pipeline(transaction=False) as p:
                for name in part:
                    p.hkeys(name)
                found = await p.execute()
            async with self.client.pipeline(transaction=False) as p:
                for name, opens in zip(part, found):
                    old = [t for t in opens if int(t) < floor]
                    if old:
                        p.hdel(name, *old)
                await p.execute()
        self.pruned = floor

    # -- one socket --

    async def take(self, packets: list[dict], sessions: dict[str, Asset]) -> dict:
        now, rows, whole, audits, touched, delay = self.clock(), [], [], {}, [], {}
        for event in packets:
            method, params = event.get("m"), event.get("p") or []
            if method in ("critical_error", "protocol_error"):
                raise ValueError(f"TradingView: {method} {str(params)[:120]}")
            asset = sessions.get(params[0]) if params else None
            if asset is None:
                continue
            if method in ("symbol_error", "series_error"):
                self.stats["refused"] += 1
                LOG.warning("refused asset=%s symbol=%s event=%s", asset.asset_id, asset.symbol, method)
            if method == "symbol_resolved" and len(params) > 2 and isinstance(params[2], dict):
                held = params[2].get("delay", 0)           # TradingView names a delay only when there is one
                if type(held) is int and held >= 0:
                    delay[asset.asset_id] = held
            if method not in ("du", "timescale_update") or len(params) < 2 or not isinstance(params[1], dict):
                continue
            raw = (params[1].get("s1") or {}).get("s") or []
            points = [x for x in (point(b.get("v") or []) for b in raw) if x]
            self.stats["dropped"] += len(raw) - len(points)
            if not points:
                continue
            touched.append(asset)
            if asset.linked:
                rows += push(asset, points, now)
                self.pushed[asset.venue] = now
            elif method == "timescale_update":
                got, first, audit = snapshot(asset, points, now)
                asset.linked = True
                rows += got
                if first:
                    whole.append(asset.asset_id)
                for k, n in audit.items():
                    audits[k] = audits.get(k, 0) + n
        try:
            if delay:                                      # on every connect: an emptied Redis gets it again
                await self.client.hset(DELAY, mapping=delay)
            await self.write(rows, whole)
        except BaseException:
            for asset in touched:                          # Redis may hold none of it: the next snapshot writes it all
                asset.ready = False
            raise
        for asset in touched:
            asset.ready = asset.ready or asset.linked
        return audits

    async def socket(self, shard: list[Asset], life_s: float) -> None:
        sessions = {"cs_" + secrets.token_hex(6): a for a in shard}
        async with connect(URL, origin=ORIGIN, open_timeout=15, close_timeout=5, max_queue=8, max_size=4 * 1024 * 1024) as ws:
            self.stats["sockets_open"] += 1
            try:
                line = Line(self.clock())
                for a in shard:
                    a.linked, a.line = False, line
                await subscribe(ws, sessions)
                born = heard = time.monotonic()
                audit: dict[str, int] = {}
                told, ask = False, ASK_AGAIN_S
                while time.monotonic() - born < life_s:
                    if time.monotonic() - born > ask:
                        ask *= 2
                        await self.ask_again(ws, sessions)
                    try:
                        packet = await asyncio.wait_for(ws.recv(), timeout=SWEEP_S)
                    except TimeoutError:
                        if time.monotonic() - heard > 2 * SWEEP_S:
                            raise
                        continue
                    heard, line.heard = time.monotonic(), self.clock()
                    self.stats["frames"] += 1
                    events = []
                    for m in messages(packet):
                        if m.startswith("~h~"):
                            await ws.send(frame(m))
                        else:
                            events.append(json.loads(m))
                    for k, n in (await self.take(events, sessions)).items():
                        audit[k] = audit.get(k, 0) + n
                    if not told and heard - born > 20:
                        told = True
                        self.trim.set()
                        LOG.info("snapshot first=%s assets=%d answered=%d %s", shard[0].asset_id, len(shard), sum(a.linked for a in shard),
                                 " ".join(f"{k}={n}" for k, n in audit.items()))
            finally:
                self.stats["sockets_open"] -= 1

    async def ask_again(self, ws, sessions: dict[str, Asset]) -> None:
        """The coins TradingView never answered, by name and in a new chart session; the others go on undisturbed (ERRORS M1133)."""
        quiet = {name: a for name, a in sessions.items() if not a.linked}
        if not quiet:
            return
        LOG.warning("unanswered assets=%d %s", len(quiet), " ".join(a.asset_id for a in quiet.values()))
        self.stats["asked_again"] += len(quiet)
        for name in quiet:
            del sessions[name]
            await ws.send(frame(json.dumps({"m": "chart_delete_session", "p": [name]}, separators=(",", ":"))))
        fresh = {"cs_" + secrets.token_hex(6): a for a in quiet.values()}
        sessions.update(fresh)
        await subscribe(ws, fresh, first=False)

    async def keep_socket(self, number: int, shard: list[Asset]) -> None:
        await asyncio.sleep(number * 0.5)
        backoff = 2
        while True:
            born, why = time.monotonic(), "refresh"
            try:
                await self.socket(shard, self.resnapshot_s + number * 60)   # one socket at a time asks its history again
            except (OSError, TimeoutError, ValueError, WebSocketException, self.redis_error) as e:
                rcvd = getattr(e, "rcvd", None)
                why = f"{type(e).__name__} code={rcvd.code if rcvd else 'none'}"
            lived = time.monotonic() - born
            backoff = 1 if why == "refresh" else 2 if lived >= 60 else min(60, backoff * 2)
            self.stats["reconnects"] += why != "refresh"
            LOG.info("socket_ended first=%s why=%s lived_s=%d retry_in_s=%d", shard[0].asset_id, why, lived, backoff)
            self.trim.set()
            await asyncio.sleep(backoff)

    # -- beside the sockets --

    async def sweep_once(self) -> None:
        """Close by the clock what no later bar closes, and drop the day that left the window."""
        now = self.clock()
        for asset in list(self.assets.values()):
            if asset.ready and asset.live:
                before = set(asset.live)
                rows = rows_of(asset, asset.bars, (), asset.known_to(now), asset.start)
                try:
                    await self.write(rows)
                except self.redis_error:
                    asset.live = before
                    raise
        await self.prune(now)

    async def sweeper(self) -> None:
        while True:
            await asyncio.sleep(SWEEP_S)
            try:
                await self.sweep_once()
            except self.redis_error as e:
                LOG.warning("sweep_failed error=%s", type(e).__name__)

    async def heartbeat(self) -> None:
        beat = 0
        while True:
            record = {**self.stats, "assets": len(self.assets), "ready": sum(a.ready for a in self.assets.values()),
                      "ts_ms": int(self.clock() * 1000), "rss_mb": rss_mb()}
            try:
                if not await self.client.exists(EPOCH):
                    LOG.warning("redis_empty: every window is written again")
                    raise Stop
                async with self.client.pipeline(transaction=True) as p:
                    p.hset(HEARTBEAT, mapping=record)
                    p.pexpire(HEARTBEAT, int(3000 * HEARTBEAT_S))
                    await p.execute()
                if self.reader and beat % 6 == 0:          # again every minute: a Redis that restarted forgot the user
                    await grant_reader(self.client, *self.reader)
            except self.redis_error as e:
                LOG.warning("heartbeat_failed error=%s", type(e).__name__)
            if beat % 6 == 0:
                LOG.info("stats %s", " ".join(f"{k}={v}" for k, v in record.items()))
            beat += 1
            await asyncio.sleep(HEARTBEAT_S)

    async def watch(self) -> None:
        """Telegram when nothing was written for SILENT_S, or an exchange with VENUE_MIN coins sent nothing for VENUE_SILENT_S."""
        silent = self.silent
        began = self.clock()
        while True:
            await asyncio.sleep(HEARTBEAT_S)
            now = self.clock()
            await self.watch_feed(now)
            size: dict[str, int] = {}
            for a in self.assets.values():
                size[a.venue] = size.get(a.venue, 0) + 1
            last = {"": (max(began + 60, self.stats["last_write_ms"] / 1000), SILENT_S)}
            last |= {v: (max(began, self.pushed.get(v, 0)), VENUE_SILENT_S) for v, n in size.items() if n >= VENUE_MIN}
            for venue, (at, limit) in last.items():
                if venue and "" in silent:
                    continue                               # everything is silent: told once
                if (now - at > limit) == (venue in silent):
                    continue
                event = "resumed" if venue in silent else "silent"
                since = silent.pop(venue) if event == "resumed" else silent.setdefault(venue, at)
                LOG.warning("watch_%s venue=%s since=%d", event, venue or "all", since)
                await asyncio.to_thread(notify, event, now, {
                    "at": datetime.fromtimestamp(now, WIB).strftime("%Y-%m-%d %H:%M"), "venue": venue or None,
                    "silent_s": int(now - since), "sockets_open": self.stats["sockets_open"],
                    "sockets_planned": self.stats["sockets_planned"], "reconnects": self.stats["reconnects"]})

    async def watch_feed(self, now: float) -> None:
        """Telegram when asset-derivative-feed, seen before in this Redis, gives no heartbeat for FEED_GONE_S, and when it is back."""
        try:
            alive, known = await self.client.exists(f"{FEED}:heartbeat"), await self.client.exists(f"{FEED}:epoch")
        except self.redis_error:
            return
        if not alive and not known:                        # never ran here, or Redis started empty: nothing to say yet
            return
        if alive:
            self.feed_seen = now
        elif self.feed_seen is None:
            self.feed_seen = now                           # this worker started after it stopped: counted from now
        event = "resumed" if alive and self.feed_told else "silent" if now - self.feed_seen > FEED_GONE_S and not self.feed_told else None
        if event is None:
            return
        since = self.feed_told or self.feed_seen
        self.feed_told = None if event == "resumed" else self.feed_seen
        LOG.warning("feed_%s since=%d", event, since)
        await asyncio.to_thread(notify, event, now, {"what": "service", "at": datetime.fromtimestamp(now, WIB).strftime("%Y-%m-%d %H:%M"), "silent_s": int(now - since)},
                                "Asset_Derivatives_Live", "asset-derivatives-service")

    async def rescope(self, read) -> None:
        """Every hour at :05: a coin dropped, added or moved to another exchange (the cron, 00:10 and 00:50 UTC)."""
        while True:
            await asyncio.sleep(3600 - (time.time() - 300) % 3600 + 1)
            try:
                wanted = await asyncio.to_thread(read)
            except Exception as e:  # noqa: BLE001 - the feeds go on with the scope they have
                LOG.warning("scope_failed error=%s", type(e).__name__)
                continue
            if wanted and dict(wanted) != {a: x.symbol for a, x in self.assets.items()}:
                LOG.info("scope_changed assets=%d", len(wanted))
                raise Stop

    async def feeds(self, read) -> None:
        """Until a Stop: the scope, its sockets and the tasks beside them."""
        wanted = await asyncio.to_thread(read)
        if not wanted:
            raise ValueError("no active 24/7 asset in asset_catalog")
        if not await self.client.exists(EPOCH):
            for a in self.assets.values():
                a.ready = False
            await self.client.set(EPOCH, 1)
        await self.scope(wanted)
        assets = list(self.assets.values())
        shards = [assets[i:i + self.per_socket] for i in range(0, len(assets), self.per_socket)]
        self.stats.update(sockets_planned=len(shards))
        LOG.info("ready assets=%d sockets=%d", len(assets), len(shards))
        try:
            async with asyncio.TaskGroup() as group:
                for n, shard in enumerate(shards):
                    group.create_task(self.keep_socket(n, shard))
                for task in (self.sweeper(), self.heartbeat(), self.watch(), self.rescope(read), daily_check(self), reaper(self.trim)):
                    group.create_task(task)
        except* Stop:
            pass


async def grant_reader(client, user: str, password: str) -> None:
    await client.execute_command("ACL", "SETUSER", user, "reset", "on", f">{password}", *READER_RULES)


def reader_of(env) -> tuple[str, str] | None:
    """The sites' read-only user, or None when it is not set. Half of it, or a name Redis reads otherwise, stops the start."""
    user, password = env.get("REDIS_READER_USER", "").strip(), env.get("REDIS_READER_PASSWORD", "")
    if not user and not password:
        return None
    if not user or len(password) < 24:
        raise ValueError("Set REDIS_READER_USER and REDIS_READER_PASSWORD (at least 24 characters) together, or neither.")
    if user == "default" or re.fullmatch(r"[A-Za-z0-9._-]+", user) is None:
        raise ValueError("REDIS_READER_USER: letters, digits, dot, dash or underscore, and not Redis's own default user.")
    return user, password


async def reaper(trim: asyncio.Event) -> None:
    """A closed socket is freed only by a full collection, and glibc keeps the memory (ERRORS M664)."""
    while True:
        await trim.wait()
        await asyncio.sleep(5)
        trim.clear()
        gc.collect()
        try:
            ctypes.CDLL("libc.so.6").malloc_trim(0)
        except (OSError, AttributeError):
            pass


def rss_mb() -> float:
    try:
        with open("/proc/self/status") as f:
            return round(int(re.search(r"VmRSS:\s+(\d+)", f.read())[1]) / 1024, 1)
    except (OSError, TypeError):
        return 0.0


# ---- Postgres-Assets, read only ----

def pg():
    import psycopg
    return psycopg.connect(os.environ["DATABASE_URL"], connect_timeout=10, autocommit=True,
                           options="-c default_transaction_read_only=on -c statement_timeout=30000")


def read_scope() -> list[tuple[str, str]]:
    with pg() as conn:
        rows = conn.execute("""SELECT c.asset_id, v.venue_symbol, c.calendar FROM asset_catalog c
                               JOIN asset_venue v ON v.asset_key = c.asset_key AND v.role = 'primary'
                               WHERE c.status = 'active' ORDER BY c.asset_key""").fetchall()
    other = [r[0] for r in rows if r[2] != CALENDAR]         # an exchange with sessions needs its own hours: not here yet
    if other:
        LOG.warning("not_24_7 assets=%d first=%s", len(other), other[0])
    return [(a, s) for a, s, calendar in rows if calendar == CALENDAR]


def read_day(asset_ids: list[str], day: int) -> dict[tuple[str, str], dict[int, Values]]:
    out: dict = {}
    with pg() as conn:
        for tf in TF:
            for a, t, *values in conn.execute(
                    """SELECT c.asset_id, extract(epoch FROM p.bar_time)::bigint, p.open, p.high, p.low, p.close, p.volume
                       FROM asset_catalog c JOIN asset_price p USING (asset_key)
                       WHERE c.asset_id = ANY(%s) AND p.timeframe = %s AND p.bar_time >= to_timestamp(%s) AND p.bar_time < to_timestamp(%s)""",
                    (asset_ids, tf, day, day + DAY)):
                out.setdefault((tf, a), {})[t] = tuple(values)
    return out


# ---- the daily check: yesterday in Redis against what the cron stored ----

def compare(stored: dict[int, Values], live: dict[int, list]) -> dict[str, int]:
    same = lambda a, b: a is not None and b is not None and math.isclose(a, b, rel_tol=1e-9)   # noqa: E731
    out = dict.fromkeys((*KINDS, "volume_only", "bars"), 0)
    for t in stored.keys() | live.keys():
        a, b = stored.get(t), live.get(t)
        out["bars"] += 1
        if b is None:
            out["missing_in_redis"] += 1
        elif a is None:
            out["missing_in_postgres"] += 1
        elif not b[5]:
            out["not_closed"] += 1
        elif not all(same(x, y) for x, y in zip(a[:4], b[:4])):
            out["differing"] += 1
        elif a[4] != b[4] and not (None not in (a[4], b[4]) and math.isclose(a[4], b[4], rel_tol=1e-6)):
            out["volume_only"] += 1
    return out


async def check(worker: Worker, day: int, read=read_day) -> tuple[dict, bool]:
    """(the counts, whether they are worth a message). TradingView itself gives a few candles in two versions (ERRORS M1044), so some
    differences are always there (UD563 A)."""
    totals, examples, coins = dict.fromkeys((*KINDS, "volume_only", "bars"), 0), [], {}
    ids = list(worker.assets)
    for i in range(0, len(ids), 64):                       # 64 coins at a time: about 30,000 bars in memory
        part = ids[i:i + 64]
        stored = await asyncio.to_thread(read, part, day)
        names = [(tf, a) for a in part for tf in TF]
        async with worker.client.pipeline(transaction=False) as p:
            for tf, a in names:
                p.hgetall(key(tf, a))
            found = await p.execute()
        for (tf, a), row in zip(names, found):
            live = {int(t): json.loads(v) for t, v in row.items() if day <= int(t) < day + DAY}
            result = compare(stored.get((tf, a), {}), live)
            for k, n in result.items():
                totals[k] += n
            coins[a] = coins.get(a, 0) + sum(result[k] for k in KINDS)
            found_here = [{"asset": a, "tf": tf, "kind": k} for k in KINDS if result[k]][:1]
            examples += found_here
            if found_here and len(examples) <= 30:         # both sides in the log: who changed it, TradingView or us?
                old = stored.get((tf, a), {})
                for t in sorted(old.keys() | live.keys()):
                    if any(compare({t: old[t]} if t in old else {}, {t: live[t]} if t in live else {})[k] for k in KINDS):
                        LOG.info("check_bar %s %s %s stored=%s live=%s", a, tf, datetime.fromtimestamp(t, timezone.utc).strftime("%d %H:%M"),
                                 old.get(t), live.get(t) and live[t][:6])
    examples.sort(key=lambda e: -coins[e["asset"]])        # the coin with the most first
    LOG.info("check_worst_coin %s", max(coins.items(), key=lambda c: c[1], default=None))
    worth = sum(coins.values()) > TELL_SHARE * totals["bars"] or max(coins.values(), default=0) >= TELL_COIN
    return {**totals, "assets": len(ids), "examples": examples[:10], "error": None}, worth


async def daily_check(worker: Worker) -> None:
    hour, minute = map(int, os.environ.get("CHECK_AT", "01:20").split(":"))
    once = os.environ.get("CHECK_ON_START") == "true"
    while True:
        now = time.time()
        due = now // DAY * DAY + hour * 3600 + minute * 60
        await asyncio.sleep(90 if once else due - now if due > now else due + DAY - now)
        now, today = time.time(), int(time.time()) // DAY * DAY
        try:
            report, worth = await check(worker, today - DAY)
        except Exception as e:  # noqa: BLE001 - a failed check is reported, the feeds go on
            report, worth = {**dict.fromkeys((*KINDS, "volume_only", "bars"), 0), "assets": len(worker.assets), "examples": [], "error": type(e).__name__}, True
        report["day"] = datetime.fromtimestamp(today - DAY, timezone.utc).date().isoformat()
        LOG.info("check told=%s %s", worth and not once, json.dumps(report, ensure_ascii=False))
        if not once and worth:
            await asyncio.to_thread(notify, "check", now, report)
        once = False


NOTIFY_RETRY_DELAYS = (2, 4, 8, 15, 30, 60, 60)      # seconds between the tries: about 3 minutes, telegram-monitor's wake (ERRORS M662, one schedule in every sender)


def notify(event: str, now: float, details: dict, source: str = SOURCE, prefix: str = "asset-redis") -> bool:
    """One message through telegram-monitor (it wakes from sleep: the waits cover about 3 minutes, ERRORS M662)."""
    url, secret = os.environ.get("TELEGRAM_NOTIFY_URL", "").strip(), os.environ.get("TELEGRAM_NOTIFY_SECRET", "").strip()
    if not url or not secret:
        LOG.warning("notice_skipped event=%s", event)
        return False
    name = f"{prefix}-{event}-{datetime.fromtimestamp(now, timezone.utc).strftime('%Y%m%dT%H%M%S')}"
    body = json.dumps({"source_table": source, "execution_id": name, "details": {"event": event, **details}}).encode()
    for attempt in range(len(NOTIFY_RETRY_DELAYS) + 1):
        try:
            request = urllib.request.Request(url, data=body, method="POST",
                                             headers={"Content-Type": "application/json", "X-Notify-Secret": secret})
            with urllib.request.urlopen(request, timeout=20):
                LOG.info("notice_sent id=%s", name)
                return True
        except Exception as e:  # noqa: BLE001 - the class only: the request holds the secret
            LOG.warning("notice_failed event=%s error=%s", event, type(e).__name__)
            if attempt < len(NOTIFY_RETRY_DELAYS):
                time.sleep(NOTIFY_RETRY_DELAYS[attempt])
    return False


async def run() -> None:
    from redis.asyncio import Redis
    from redis.exceptions import RedisError
    async with Redis.from_url(os.environ["REDIS_URL"], decode_responses=True, socket_timeout=10, socket_connect_timeout=5) as client:
        worker = Worker(client, RedisError, per_socket=int(os.environ.get("TV_SERIES_PER_SOCKET", "50")),
                        resnapshot_s=int(os.environ.get("RESNAPSHOT_S", "21600")), reader=reader_of(os.environ))
        while True:
            await worker.feeds(read_scope)
            await asyncio.sleep(2)


if __name__ == "__main__":
    logging.basicConfig(level=logging.INFO, format="%(asctime)s %(levelname)s %(message)s")
    asyncio.run(run())
