"""Who may come in. The gateway stands on the public internet, so nothing is read, parsed or looked up for a caller whose key is not one of the traders': the key is checked before
the body is touched. Claude sends it as the connector's fixed header `Authorization: Bearer <key>` (claude.com/docs/connectors/building/authentication, "static headers"); a session's
sandbox has no key: what it fetches or keeps goes over an address signed for its trader (app/links.py).

The trader comes from the key or the signature alone; no tool has a parameter for it."""
import hashlib
import hmac
import json
import time
from collections import defaultdict, deque
from contextvars import ContextVar
from urllib.parse import parse_qs

from .links import PREFIX, Links

trader_of_request: ContextVar[str] = ContextVar('trader_of_request')
WINDOW_S, CALLS, WRONG = 60, 120, 20                       # per minute: calls of one trader, wrong keys of one address
MOST_ADDRESSES = 10_000


class Pace:
    """At most `most` events a minute per name."""
    def __init__(self, most, clock=time.monotonic):
        self.most, self.clock, self.seen = most, clock, defaultdict(deque)

    def full(self, name):
        q, now = self.seen[name], self.clock()
        while q and q[0] <= now - WINDOW_S:
            q.popleft()
        if not q:
            del self.seen[name]
        return len(q) >= self.most

    def add(self, name):
        if len(self.seen) >= MOST_ADDRESSES and name not in self.seen:
            self.seen.pop(next(iter(self.seen)))
        self.seen[name].append(self.clock())


def address(scope):
    """The caller, to slow down the guessing of keys: the last entry of X-Forwarded-For, the one a caller cannot write. Where that is a hop of the edge, wrong keys share one count,
    which harms nobody: a right key is let in before any count of wrong ones is read."""
    given = [v.decode('latin-1') for k, v in scope['headers'] if k == b'x-forwarded-for']
    last = given[-1].split(',')[-1].strip() if given else ''
    return last or (scope.get('client') or ('?',))[0]


class Door:
    def __init__(self, app, traders, clock=time.monotonic, links=None):
        self.links = links or Links(traders)
        self.app, self.keys = app, [(t, hashlib.sha256(k.encode()).digest()) for t, k in traders]
        self.calls, self.wrong = Pace(CALLS, clock), Pace(WRONG, clock)

    def who(self, scope):
        query = scope.get('query_string', b'').decode('latin-1')
        if scope['path'].startswith(PREFIX) and 'sig=' in query:          # whatever key came with it: the signature says whose it is
            return self.links.trader(scope['method'], scope['path'], query)
        given = [v for k, v in scope['headers'] if k == b'authorization']
        if len(given) != 1 or given[0][:7].lower() != b'bearer ':
            return None
        digest, found = hashlib.sha256(given[0][7:].strip()).digest(), None
        for trader, known in self.keys:                    # every key is compared, whichever matches
            if hmac.compare_digest(digest, known):
                found = trader
        return found

    async def __call__(self, scope, receive, send):
        if scope['type'] == 'lifespan' or scope['type'] == 'http' and scope['path'] == '/health':
            return await self.app(scope, receive, send)
        if scope['type'] != 'http':                        # a web socket: nothing here speaks it, so nobody gets past the key that way
            return await send({'type': 'websocket.close', 'code': 1008})
        trader = self.who(scope)
        if trader is None:
            ip = address(scope)
            if self.wrong.full(ip):
                return await refuse(send, 429, 'TOO_MANY', 'Too many wrong keys. Wait a minute.')
            self.wrong.add(ip)
            return await refuse(send, 401, 'UNAUTHORIZED', 'The key is missing or wrong, or the time of this address is over: ask for a new one.')
        meant = parse_qs(scope.get('query_string', b'').decode('latin-1')).get('trader')          # Claude takes one connector per address, so each AI's names it: a key put into another's is caught here, not in its journal
        if meant and meant != [trader]:
            return await refuse(send, 403, 'ANOTHER_KEY', f'This address is of {meant[0][:31]}, and the key that came with it is of another AI trader. Put the key of {meant[0][:31]} into this connector.')
        if self.calls.full(trader):
            return await refuse(send, 429, 'TOO_MANY', f'More than {CALLS} calls in a minute. Wait a minute.')
        self.calls.add(trader)
        token = trader_of_request.set(trader)
        try:
            await self.app(scope, receive, send)
        finally:
            trader_of_request.reset(token)


async def refuse(send, status, code, message):
    body = json.dumps({'error': {'code': code, 'message': message}}).encode()
    headers = [(b'content-type', b'application/json'), (b'content-length', str(len(body)).encode()), (b'cache-control', b'no-store')]
    if status == 429:
        headers.append((b'retry-after', str(WINDOW_S).encode()))
    await send({'type': 'http.response.start', 'status': status, 'headers': headers})
    await send({'type': 'http.response.body', 'body': body})
