"""Addresses that work for a while without a key: past data, and the files an AI keeps. Its session's shell holds no key (a key there could write as its trader), so the address itself says whose it is and until when,
signed with a secret made from that trader's key: it changes with the key and is stored nowhere."""
import base64
import hashlib
import hmac
import time
from urllib.parse import parse_qsl, urlencode

PREFIX = '/data/'
DAYS = ('from', 'to')       # of a past
FREE = (*DAYS, 'fine')      # whoever holds the address may set them himself; fine: the 5-minute candles of that coin


class Links:
    def __init__(self, traders, clock=time.time):
        self.secrets, self.clock = {t: hashlib.sha256(b'links of ' + k.encode()).digest() for t, k in traders}, clock

    def _sig(self, trader, method, path, q):
        said = '\n'.join([method, path, *(f'{k}={q[k]}' for k in sorted(q) if k not in ('sig', *FREE))])
        return base64.urlsafe_b64encode(hmac.new(self.secrets[trader], said.encode(), hashlib.sha256).digest()).decode().rstrip('=')

    def make(self, base, trader, method, path, minutes, **q):
        q = {**{k: str(v) for k, v in q.items()}, 'by': trader, 'until': str(int(self.clock()) + 60 * minutes)}
        return f'{base}{path}?{urlencode({**q, "sig": self._sig(trader, method, path, q)}, safe=":")}'

    def trader(self, method, path, query):
        """whose address this is; None: nobody's, changed, or its time is over"""
        pairs = parse_qsl(query, keep_blank_values=True)
        q = dict(pairs)
        if len(q) < len(pairs) or q.get('by') not in self.secrets or not q.get('until', '').isdecimal() or not q['until'].isascii():
            return None
        right = hmac.compare_digest(self._sig(q['by'], method, path, q).encode(), q.get('sig', '').encode())
        return q['by'] if right and int(q['until']) > self.clock() else None
