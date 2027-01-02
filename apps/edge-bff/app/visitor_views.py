"""EXEC-VISITOR-LIVE (the user 2027-01-02): what each page of EDGE is given for a visitor and for the Free plan, made from its publication: the files of what the page shows them, cut to it, and where the page shows a name closed, closed
(app/closed.py). `make(tab, reader, seed, docs)` -> [(path, document, rows)]: the path as the page asks it under /api/v1/visitor/<tab>/, `file/<name>` for a file of its index. What may be pressed stands in catalog/visitor_rules.json.

Run as a process that ends (`python -S -m app.visitor_views make`, app/aside.py): a publication is some tens of megabytes of JSON. Standard library alone."""
import gzip
import hashlib
import json
import re
import sys

from .closed import Closed, columns_in_order, keys_in_order, order
from .strict_json import frame, unframe

GUEST, FREE = 'guest', 'free'
PERIOD = '3M'                        # Broker P&L opens on it, and its choice of periods asks
BLANK = '\u200b'                     # a company's place on a page that shows the code where there is none: nothing is seen
ROWS = 25                            # the rows of a ready-made screen


def overview(reader, docs, closed):
    """Free: every period of the newest day. (A visitor's is app/examples.py's cut of the same publication: 1D alone.)"""
    meta, series, day = docs['overview-meta'], docs['overview-series'], next(v for k, v in docs.items() if k.startswith('overview-day-'))
    meta = {**meta, 'dates': [day['date']]}
    return [('file/overview-meta', meta, len(meta['stocks']['ticker'])), ('file/overview-series', series, len(series['dates'])),
            (f'file/overview-day-{day["date"]}', day, len(day['stocks']['i'])), ('file/overview-stocks', docs['overview-stocks'], len(docs['overview-stocks']['ticker']))]


def sector(reader, docs, closed):
    """The newest day and the lines of every sector's stocks, which the large panels draw."""
    meta, day = docs['sector-meta'], next(v for k, v in docs.items() if k.startswith('sector-day-'))
    return [('file/sector-meta', {**meta, 'dates': [day['date']]}, len(meta['stocks']['ticker'])), ('file/sector-series', docs['sector-series'], len(docs['sector-series']['dates'])),
            (f'file/sector-day-{day["date"]}', day, len(day['stocks']['i'])),
            *((f'file/{k}', v, 1) for k, v in docs.items() if k.startswith('sector-stocks-'))]


def watchlist(reader, docs, closed):
    """The list of the LQ45 (app/examples.py watchlist_view) with every stock's name beside it: one may search and add in the window Add stocks. The indicators are those of the list's stocks alone; the last price and its day's change, which the window shows, are every stock's (the Market Overview shows a visitor the same)."""
    x, stocks = docs['example-stocks'], docs['watchlist-stocks']
    at = {t: i for i, t in enumerate(x['ticker'])}
    pick = lambda column: [column[at[t]] if t in at and isinstance(column, list) else None for t in stocks['ticker']]
    out = {**x, 'ticker': stocks['ticker'], 'name': stocks['name'], 'sector': stocks['sector'], 'last': stocks['last'], 'r1d': stocks['r1d'], **{k: pick(x[k]) for k in ('r1m', 'trend')}, 'values': {k: pick(v) for k, v in x['values'].items()}}
    return [('file/watchlist-stocks', out, len(out['ticker'])), ('file/watchlist-lists', docs['example-lists'], 1), ('lists', docs['example-lists'], 1)]


def radar(reader, docs, closed):
    """The newest board and each filter's own page, every stock closed."""
    meta = closed.doc(docs['radar-meta'])
    meta = {**meta, 'names': keys_in_order({k: '' for k in meta['names']}), 'lists': [{**x, 'members': sorted(x['members'])} for x in meta['lists']]}
    out = [('file/radar-meta', meta, len(meta['names'])), ('file/radar-days', docs['radar-days'], len(docs['radar-days']['dates']))]
    for name, doc in docs.items():
        if name.startswith('radar-board-'):
            d = closed.doc(doc)
            stocks, to = columns_in_order(d['stocks'], 'ticker')
            rows = {**d['rows'], 'stock': [to[i] for i in d['rows']['stock']]}
            values = d['measures']['values']
            at = sorted(to, key=to.get)
            out.append((f'file/{name}', {**d, 'stocks': stocks, 'rows': rows, 'measures': {**d['measures'], 'values': [values[i] for i in at]}}, len(stocks['ticker'])))
        elif name.startswith('radar-f-'):
            d = closed.doc(doc)
            stocks, to = columns_in_order(d['stocks'], 'ticker')
            out.append((f'file/{name}', {**d, 'stocks': stocks, **{k: {**d[k], 'stock': [to[i] for i in d[k]['stock']]} for k in ('hits', 'left') if k in d}}, len(stocks['ticker'])))
    return out


def corp_actions(reader, docs, closed):
    """Every event without its stock: no code, no company, no place of a meeting and no name of a warrant, which tell it (that it is a structured warrant stays: the page counts them apart)."""
    out = []
    for name, doc in docs.items():
        d = closed.doc({k: v for k, v in doc.items() if k not in ('venue', 'left_out')} | {'ins': ['W' if x else None for x in doc['ins']]})
        n = len(d['t'])
        d = {**d, 'venue': [None] * n}
        if 'stocks' in d:
            d.update(stocks=keys_in_order({k: ['', v[1]] for k, v in d['stocks'].items()}), outside=sorted(d['outside']), left_out=[], closes=keys_in_order(d['closes']))
        out.append((f'file/{name}', d, n))
    return out


def broker_pnl(reader, docs, closed):
    """The period the page opens on, no stock and no broker named. A broker-side is written CODE-D or CODE-F."""
    side = lambda s: f'{closed.broker.get(s[:2], s[:2])}{s[2:]}'
    m = closed.doc(docs['broker_pnl-meta'])
    prof = m.get('broker_profile') or {}
    at = order([closed.broker.get(b, b) for b in m['brokers']])
    m = {**m, 'stocks': sorted(({**s, 'name': BLANK} for s in m['stocks']), key=lambda s: s['t']), 'brokers': [closed.broker.get(m['brokers'][i], m['brokers'][i]) for i in at],
         'broker_profile': {k: ['' for _ in at] if k == 'name' else [v[i] for i in at] for k, v in prof.items()},
         'period_sides': {k: sorted(side(s) for s in v) for k, v in (m.get('period_sides') or {}).items()}}
    if isinstance(m.get('basis'), dict) and 't' in (m['basis'].get('columns') or []):
        j = m['basis']['columns'].index('t')
        m['basis'] = {**m['basis'], 'rows': sorted(m['basis']['rows'], key=lambda r: r[j])}
    out = [('file/broker_pnl-meta', m, len(m['stocks']))]
    r = closed.doc(docs['broker_pnl-returns'])
    out.append(('file/broker_pnl-returns', {**r, 'rows': sorted(r['rows'], key=lambda x: x[0])}, len(r['rows'])))
    p = PERIOD.lower()
    s = closed.doc(docs[f'broker_pnl-stocks-{p}'])
    j = s['columns'].index('ticker')
    out.append((f'file/broker_pnl-stocks-{p}', {**s, 'rows': sorted(s['rows'], key=lambda x: x[j])}, len(s['rows'])))
    d = docs[f'broker_pnl-sides-{p}']
    t, b = d['columns'].index('ticker'), d['columns'].index('broker')
    rows = [[closed.stock.get(v, v) if i == t else closed.broker.get(v, v) if i == b else v for i, v in enumerate(x)] for x in d['rows']]
    out.append((f'file/broker_pnl-sides-{p}', {**d, 'rows': sorted(rows, key=lambda x: (x[t], x[b]))}, len(rows)))
    return [*out, ('criteria', docs['criteria'], 1)]


def leaderboard(reader, docs, closed):
    """The page names its stocks in the lists and maps of most of its panels (the user: "buka saja"), so the files hold them; where a panel stands closed the page closes it (static/edge-visitor-leaderboard.js)."""
    out = [(f'file/{k}', v, 1) for k, v in docs.items() if k.startswith('leaderboard-')]
    return [*out, *((f'overview/file/{k}', v, 1) for k, v in docs.items() if k.startswith('overview-') and not k.startswith('overview-day-'))]


def coarse(v):
    """A figure cut to its first digit: enough for the filter Liquidity, whose column stands closed."""
    if not v or v < 0:
        return v
    step = 10 ** (len(str(int(v))) - 1)
    return int(v) // step * step


def pattern_scan(reader, docs, closed):
    """The stored scan, no stock named; the chart asks a stock's candles by its other code (app/visitor.py)."""
    d = docs['stored']
    rows = [{**r, 'ticker': closed.stock.get(r['ticker'], r['ticker']), 'name': '', 'value20': coarse(r['value20'])} for r in d['result']['patterns']]
    frames = {k: {**v, 'skipped': []} for k, v in d['result']['timeframes'].items()}
    return [('stored', {**d, 'result': {**d['result'], 'timeframes': frames, 'patterns': sorted(rows, key=lambda r: (r['ticker'], r['tf'], r['id']))}}, len(rows))]


def screener2(reader, docs, closed):
    """The ready-made screens with their stocks closed: a row is its sector and its figures. `screens`: {the place of the preset: the service's answer}."""
    screens = {}
    for k, a in docs['screens'].items():
        screens[k] = {**a, 'rows': [{**closed.doc(r), 'name': ''} for r in a['rows'][:ROWS]]}
    return [('catalog', docs['catalog'], 1), ('meta', docs['meta'], 1), ('screens', screens, len(screens))]


VIEWS = {f.__name__: f for f in (overview, sector, watchlist, radar, corp_actions, broker_pnl, leaderboard, pattern_scan, screener2)}
OPEN = {'overview', 'sector', 'watchlist', 'leaderboard'}        # their names are shown


def named(tab, docs):
    """(the stock codes, the companies, the brokers) the publication of `tab` holds."""
    if tab == 'radar':
        m = docs['radar-meta']
        codes = set(m['names']) | {t for x in m['lists'] for t in x['members']}
        for k, v in docs.items():
            if k.startswith(('radar-board-', 'radar-f-')):
                codes |= set(v['stocks']['ticker'])
        return codes, m['names'].values(), ()
    if tab == 'corp_actions':
        codes, firms = set(), []
        for v in docs.values():
            codes |= set(v['t']) | set(v.get('stocks') or ()) | set(v.get('outside') or ())
            firms += [x[0] for x in (v.get('stocks') or {}).values()]
        return codes, firms, ()
    if tab == 'broker_pnl':
        m = docs['broker_pnl-meta']
        return {s['t'] for s in m['stocks']} | {r[0] for r in docs['broker_pnl-returns']['rows']}, [s.get('name') for s in m['stocks']], m['brokers']
    if tab == 'pattern_scan':
        rows = docs['stored']['result']['patterns']
        return {r['ticker'] for r in rows} | set(docs.get('tickers') or ()), [r['name'] for r in rows], ()
    if tab == 'screener2':
        rows = [r for a in docs['screens'].values() for r in a['rows']]
        return {r['t'] for r in rows} | set(docs.get('tickers') or ()), [r['name'] for r in rows], ()
    return (), (), ()


def make(tab, reader, seed, docs):
    """[(path, document, rows)] of the page for this reader, and the codes for what it asks later: `real` {another code: the stock}, `brokers` {a broker: its other code}."""
    closed = Closed(seed, *named(tab, docs)) if tab not in OPEN else Closed(seed)
    return VIEWS[tab](reader, docs, closed), {'real': closed.real, 'brokers': closed.broker}


def encode(doc):
    """As the publisher's (apps/terminal-publisher/publisher.py encode): compact JSON, gzip, mtime 0."""
    body = gzip.compress(json.dumps(doc, separators=(',', ':'), allow_nan=False).encode(), compresslevel=6, mtime=0)
    return body, hashlib.sha256(body).hexdigest()


def main():
    meta, blobs = unframe(sys.stdin.buffer.read())
    docs = {}
    for name, b in zip(meta['names'], blobs):
        docs[name] = json.loads(gzip.decompress(b) if b[:2] == b'\x1f\x8b' else b)
    del blobs
    made, codes = make(meta['tab'], meta['reader'], bytes.fromhex(meta['seed']), docs)
    out, parts = [], []
    for path, doc, rows in made:
        body, sha = encode(doc)
        out.append([path, sha, rows])
        parts.append(body)
    sys.stdout.buffer.write(frame({'answers': out, **codes}, parts))


if __name__ == '__main__':
    main()
