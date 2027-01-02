"""EXEC-VISITOR-LIVE (the user 2027-01-02): a ticker's broker data and events for a plan that sees them without the brokers' names (the data set `broker_closed` of the header x-terminal-capabilities). The page shows two dots and an eye where a broker
stands, so no broker is in the answer: its code gives way to another of two letters that no broker has, its name to nothing, in the broker data (cut.py), the events (an insider's trade names the broker it went through) and the broker list
(refcut.py), one and the same everywhere; its kind and its class stay, the panels count with them. The rows are put in the order of the new codes.

Such a plan reads nothing dated before FROM, of no data set (the chart before it is frosted over): its window is the shorter of its own and the days since FROM (entitlements.Capabilities.days).

The other codes come from the broker list of the publication and the service's own key: the same after a restart, not to be counted back without the key."""
import datetime as dt
import hashlib
import random

DATASET = 'broker_closed'                       # a terminal-api that does not know it leaves it out (entitlements R2-5): the data stays locked
SERVED = ('broker', 'events')
FROM = dt.date(2025, 9, 1)
LETTERS = 'ABCDEFGHJKLMNPQRSTUVWXYZ'


class Names:
    """{a broker's code: its other code} of the broker list's codes `codes`, for `key`."""

    def __init__(self, codes, key):
        real = sorted({c for c in codes if isinstance(c, str)})
        taken = set(real)
        pool = [a + b for a in LETTERS for b in LETTERS if a + b not in taken]
        picked = random.Random(hashlib.sha256(f'{key}|brokers'.encode()).digest()).sample(pool, len(real) + 1)
        self.other, self.unknown = dict(zip(real, picked)), picked[-1]
        self.tag = hashlib.sha256('|'.join([DATASET, *picked]).encode()).hexdigest()[:16]

    def of(self, code):
        """The other code; one for every broker the list does not have."""
        return None if code is None else self.other.get(code, self.unknown)


def _ordered(doc, at):
    cols = doc['columns']
    return {**doc, **{c: [doc[c][k] for k in at] for c in cols}}


def shut(doc, dataset, names):
    """The cut document `doc` of `dataset` without a broker's name."""
    if dataset == 'broker':
        doc = {**doc, 'b': [names.of(c) for c in doc['b']]}
        rest = [doc[c] for c in ('i', 'm') if c in doc['columns']]
        return _ordered(doc, sorted(range(len(doc['d'])), key=lambda k: (doc['d'][k], doc['b'][k], *(str(c[k]) for c in rest))))
    if 'broker' in doc['columns']:
        doc = {**doc, 'broker': [None] * len(doc['d'])}
    if 'detail' in doc['columns']:
        doc = {**doc, 'detail': [[x for x in v if not (isinstance(x, list) and x and 'broker' in str(x[0]).lower())] if isinstance(v, list) else v for v in doc['detail']]}
    return doc


def shut_list(doc, names):
    """The broker list with every broker's kind and class and no name; beside it `known`, the exchange's brokers as everyone knows them {code: name}, by their codes: what a list to choose from shows, tied to no row."""
    known = dict(sorted((c, n) for c, n in zip(doc['code'], doc['name']) if isinstance(c, str)))
    doc = {**doc, 'known': known, 'code': [names.of(c) for c in doc['code']], 'name': ['' for _ in doc['code']]}
    return _ordered(doc, sorted(range(len(doc['code'])), key=lambda k: doc['code'][k]))
