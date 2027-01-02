"""EXEC-VISITOR-LIVE (the user 2027-01-02): what a visitor and the Free plan are given of a page whose names stand closed. A name the page does not show is not sent: a stock's code gives way to another of four letters that no stock has, its
company to nothing, a broker's code to another of two letters, and every list is put in the order of the new codes, so that a place in it tells no name either. The figures stay as they are: the page shows them (the user: "hide 2 ... Nama
company-nya di-hide", every row and figure readable), and who knows a stock by its price knows it here too.

Standard library alone: it runs in a process of its own that ends (app/aside.py), `python -S -m app.visitor_views`."""
import hashlib
import random
import re

LETTERS = 'ABCDEFGHJKLMNPQRSTUVWXYZ'
TOKEN = re.compile(r'(?<![A-Za-z0-9])[A-Z]{4}(?![A-Za-z0-9])')


class Closed:
    """The codes of one publication of one page: `stocks`, every code that may not be told; `seed`, the site's secret and the publication, so the codes are the same after a restart and cannot be counted back without it."""

    def __init__(self, seed: bytes, stocks=(), companies=(), brokers=()):
        taken = set(stocks)
        rng = random.Random(hashlib.sha256(seed + b'|stocks').digest())
        self.stock = {}
        for t in sorted(taken):
            while True:
                code = ''.join(rng.choice(LETTERS) for _ in range(4))
                if code not in taken:
                    break
            taken.add(code)
            self.stock[t] = code
        names = sorted(set(brokers))
        rng = random.Random(hashlib.sha256(seed + b'|brokers').digest())
        pool = [a + b for a in LETTERS for b in LETTERS if a + b not in set(names)]
        self.broker = dict(zip(names, rng.sample(pool, len(names))))
        self.companies = {c.strip().lower() for c in companies if c and c.strip()}
        self.real = {code: t for t, code in self.stock.items()}

    def text(self, s):
        """A text without a closed name: a code alone gives way to its other, a company to nothing, a text that names one among other words to nothing."""
        code = self.stock.get(s)
        if code is not None:
            return code
        if len(s) > 4:
            if s.strip().lower() in self.companies:
                return ''
            if any(t in self.stock for t in TOKEN.findall(s)):
                return ''
        return s

    def doc(self, x):
        """A JSON value with no closed stock or company in it, at every depth, in keys and values."""
        if isinstance(x, str):
            return self.text(x)
        if isinstance(x, list):
            return [self.doc(v) for v in x]
        if isinstance(x, dict):
            return {self.stock.get(k, k): self.doc(v) for k, v in x.items()}
        return x


def order(codes):
    """The places of `codes` in the order of the codes themselves."""
    return sorted(range(len(codes)), key=lambda i: str(codes[i]))


def columns_in_order(block, by, among=None):
    """A block of columns of one length, put in the order of its column `by` -> (the block, {old place: new place})."""
    at = order(block[by])
    n = len(at)
    out = {k: ([v[i] for i in at] if isinstance(v, list) and len(v) == n and (among is None or k in among) else v) for k, v in block.items()}
    return out, {old: new for new, old in enumerate(at)}


def keys_in_order(d):
    return {k: d[k] for k in sorted(d)}


def told(x, names, companies=frozenset()):
    """Every name of `names` (codes) or `companies` (lower case) a JSON value holds anywhere, as a set: what the leak test reads (tests/test_visitor.py)."""
    found, stack = set(), [x]
    while stack:
        v = stack.pop()
        if isinstance(v, str):
            if len(v) >= 4:
                found |= {t for t in TOKEN.findall(v) if t in names}
                if v.strip().lower() in companies:
                    found.add(v)
        elif isinstance(v, list):
            stack.extend(v)
        elif isinstance(v, dict):
            stack.extend(v.values())
            stack.extend(v)
    return found
