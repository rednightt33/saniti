"""The Screener as a connector of Claude (UD979; the user 2026-12-28: "menurutmu kita bisa buat connector yang diperuntukan untuk new screener"; "untuk saya dulu, for now."; "arsitektuir dibuat demikian saja agar
ready apabila for multiuser nanti"; "connector ini harus berubah selaras dengan kemampuan AI kita di new screener menjawab").

  POST /mcp/screener        the Model Context Protocol over Streamable HTTP, without sessions; the header `Authorization: Bearer <key>`

What it can do is what the AI Screener can do, read from the service at every use and written nowhere here: the form (its JSON schema), the rules, the names, the texts (screener-table's src/said.ts, which takes
them from the AI Screener's own prompt). Claude writes the form the AI Screener's model writes; no model is asked, so a question here costs nothing. A new field, rule, indicator or list is there by itself; a new
kind of answer has a route in `answers` there and needs its tool in TOOLS (tests/test_screener_connector.py fails without it).

Who asks comes from the key alone (`Door`): a key stands for an account's owner key, today one key (SCREENER_CONNECTOR_KEY) for the configured owner. That account's principal is read at every call and is held to
the same rights as on the pages: the tab of the AI Screener (AI), its questions through Screener2.allowed, its rows through screener2_rights.cut, its indicators by the list it gets. For more accounts there is to
build: where keys are made and kept (Door's `owner_of`), and a plan's calls a day, counted in `Connector.tool` beside the log line of each call. Off where no key is set: the address is then one the site has not."""
import asyncio
import hashlib
import hmac
import json
import logging
import re
import time
from collections import defaultdict, deque
from contextvars import ContextVar
from urllib.parse import urlencode

import mcp_types as types
from mcp.server.lowlevel import Server
from mcp.server.transport_security import TransportSecuritySettings

from . import logs, screener2_rights as rights, served
from .errors import Refusal, words
from .screener2 import Screener2Error

PATH, AI = '/mcp/screener', 'ai_screener.view'
WINDOW_S, CALLS, WRONG, MOST_ADDRESSES, MOST_BODY = 60, 120, 20, 10_000, 64 * 1024        # a minute: calls of one key, wrong keys of one address
ROWS, MOST_ROWS = 25, 100                                                                  # stocks shown; screener-table's said.ts MOST_STOCKS
log = logging.getLogger('edge_bff.screener_connector')
if not log.hasHandlers():                                                                  # the rule of app/backtest.py: uvicorn sets up only its own loggers
    log.addHandler(logs.handler())
    log.setLevel(logging.INFO)
owner_of_request: ContextVar[str] = ContextVar('screener_connector_owner')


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


def key_of(settings, configured_owner):
    """The keys of this site: a digest -> the owner key it stands for."""
    held = hashlib.sha256(settings.screener_connector_key.encode()).digest()

    def owner_of(digest):
        return configured_owner() if hmac.compare_digest(digest, held) else None
    return owner_of


class Door:
    """Stands before the site for its one address, so nothing is read, parsed or looked up for a caller without a key: no cookie is taken there and no page's Origin is asked for."""
    def __init__(self, app, inner, owner_of, clock=time.monotonic):
        self.app, self.inner, self.owner_of = app, inner, owner_of
        self.calls, self.wrong = Pace(CALLS, clock), Pace(WRONG, clock)

    async def __call__(self, scope, receive, send):
        if scope['type'] != 'http' or scope['path'] != PATH:
            return await self.app(scope, receive, send)
        given = [v for k, v in scope['headers'] if k == b'authorization']
        owner = self.owner_of(hashlib.sha256(given[0][7:].strip()).digest()) if len(given) == 1 and given[0][:7].lower() == b'bearer ' else None
        if owner is None:
            # the last entry is the one a caller cannot write; behind one hop wrong keys share a count, which harms nobody: a right key is let in before it is read
            forwarded = [v.decode('latin-1') for k, v in scope['headers'] if k == b'x-forwarded-for']
            ip = (forwarded[-1].split(',')[-1].strip() if forwarded else '') or (scope.get('client') or ('?',))[0]
            if self.wrong.full(ip):
                return await refuse(send, 429, 'TOO_MANY', 'Too many wrong keys. Wait a minute.')
            self.wrong.add(ip)
            return await refuse(send, 401, 'UNAUTHORIZED', 'The key is missing or wrong. The connector sends it as the header "Authorization: Bearer <key>".')
        if self.calls.full(owner):
            return await refuse(send, 429, 'TOO_MANY', f'More than {CALLS} calls in a minute. Wait a minute.')
        self.calls.add(owner)
        token = owner_of_request.set(owner)
        try:
            await self.inner(scope, receive, send)
        finally:
            owner_of_request.reset(token)


async def refuse(send, status, code, message):
    body = json.dumps({'error': {'code': code, 'message': message}}).encode()
    headers = [(b'content-type', b'application/json'), (b'content-length', str(len(body)).encode()), (b'cache-control', b'no-store'), *([(b'retry-after', str(WINDOW_S).encode())] if status == 429 else [])]
    await send({'type': 'http.response.start', 'status': status, 'headers': headers})
    await send({'type': 'http.response.body', 'body': body})


class Said(Exception):
    """A refusal in words for the caller."""


# ---- the answers as text: what the pages show, in few characters
def headed(name, w):
    """The head of a column with its unit, said once, and its candles where they are not the day's."""
    unit = w.get('unit') or ''
    return f'{name}{f", {unit}" if unit and unit not in name else ""}{"" if w.get("tf", "daily") == "daily" else " " + w["tf"]}'


def number(v):
    if v is None or v != v:
        return ''
    text = f'{v:,.0f}' if abs(v) >= 1000 else f'{v:.4g}'
    # what arithmetic leaves of nothing (-9.3e-14) is 0, and no figure is written in powers of ten (ERRORS M1638)
    return (f'{v:.6f}'.rstrip('0').rstrip('.').replace('-0', '0') if abs(v) < 5e-7 else f'{v:.7f}'.rstrip('0').rstrip('.')) if 'e' in text else text


def signed(v):
    return '' if v is None else f'{v:+.2f}%'


def table(head, rows):
    return '\n'.join(' | '.join(str(x) for x in r) for r in [head, *rows])


def dated(d, patterns=()):
    text = days_of(d, patterns)
    # a week or a month that has just begun holds a few days: its volume is not that of a whole one
    for k, r in (d.get('candles') or {}).items():
        text += f' The newest {k} candle holds {r["sessions"]} trading day{"" if r["sessions"] == 1 else "s"}, {r["from"]} to {r["to"]}.'
    return text


def not_yet(day, s):
    """A day asked for that the data does not have yet is said, never answered as if it were there."""
    return f'There is no {day} here yet: the newest day is {s["dates"]["price"]}, and this is of that day.\n' if day and not s['ask'].get('as_of') and str(day) > s['dates']['price'] else ''


def left_out(xs, now, every=False):
    """The stocks left out (the service's `aside`), and why; `every`: all of them, not those alone that would have stood in the answer."""
    if not xs:
        return []
    most = 4 if every else 12
    some = lambda ys, f: ', '.join(map(f, ys[:most])) + (f' and {len(ys) - most} more' if len(ys) > most else '')        # noqa: E731
    idle, torn = [x for x in xs if x['why'] == 'trade'], [x for x in xs if x['why'] in ('price', 'lots')]
    return ['Left out' + ('' if every else ', though the figure they have would match') + ': ' + '; '.join(
        [*([f'no trade on {now}: ' + some(idle, lambda x: f'{x["t"]} (last {x["day"]})')] if idle else []), *(['the price is not adjusted for a split, bonus or rights issue: ' + some(torn, lambda x: f'{x["t"]} ({x["day"]})')] if torn else [])]) + '.']


# a past day is worked out with what is known of the stocks now
THEN = 'Sectors, indices, owner groups, broker types and share counts are those of today; stocks that have left the exchange since are not in it.'


def days_of(d, patterns=()):
    late = [f'{"1D" if tf == "daily" else tf} to {d["patterns"][tf]["as_of"]}' for tf in dict.fromkeys(patterns) if d['patterns'].get(tf)]
    head = f'Prices to {d["price"]}, broker data to {d["broker"]}' if d['broker'] else f'Prices to {d["price"]}; there is no broker data of that day, it starts later'
    return head + (f', trade data to {d["trade"]}' if d.get('trade') else '') + (f', chart patterns on {", ".join(late)}' if late else '') + '.'


def asked(ask, told):
    """What the screen asks, as the pages say it: conditions with one letter are joined with one another, the other way than the screen."""
    inner, parts = (' and ' if ask['logic'] == 'any' else ' or '), {}
    for c, w in zip(ask['conds'], told['conds']):
        parts.setdefault(c.get('g') or c['id'], []).append(w['text'])
    parts = [p[0] if len(p) == 1 else f'({inner.join(p)})' for p in parts.values()]
    how = {'all': ' and ', 'any': ' or '}.get(ask['logic'])
    text = how.join(parts) if how else f'at least {ask["need"]} of: ' + '; '.join(parts)
    return '; '.join(x for x in (text, (told.get('rank') or {}).get('text'), (told.get('like') or {}).get('text'), ', '.join(p['text'] for p in told.get('topics') or []), ', '.join(p['text'] for p in told['stocks'])) if x) or 'every stock'


STAGES = ('awaiting', 'forming', 'confirmed', 'reached')


def ordered(s):
    """The order of the AI Screener's table (ai_screener/src/view.ts `ordered`)."""
    rows, told = s['answer']['rows'], s['words']['conds']
    if s['words'].get('rank') or s['words'].get('like') or s['answer'].get('topics'):
        return rows
    if any(w['kind'] == 'pattern' for w in told):
        def near(r):
            pats = [r['cells'][w['id']]['pat'][0] for w in told if w['kind'] == 'pattern' and r['cells'].get(w['id'], {}).get('pat')]
            return (STAGES.index(pats[0]['st']), abs(pats[0].get('to') or 0)) if pats and pats[0]['st'] in STAGES else (len(STAGES), 0)
        return sorted(rows, key=near)
    first = next((w['id'] for w in told if w['kind'] == 'number'), None)
    if first is None:
        return sorted(rows, key=lambda r: -(r['adv'] or 0))
    up = 1 if next(c['op'] for c in s['ask']['conds'] if c['id'] == first) in ('lt', 'be') else -1
    return sorted(rows, key=lambda r: (v := r['cells'].get(first, {}).get('v')) is None and (1, 0) or (0, v * up))


def cell(c, w, names):
    if not c:
        return ''
    if w.get('of') and c.get('held') is not None:
        return f'{c["held"]} of {w["of"]}'
    if w['kind'] == 'pattern':
        return ', '.join(f'{names.get("cp_" + p["k"], p["k"])} {p["st"]}, breakout {number(p["b"])}, target {number(p["g"])}' for p in c.get('pat') or []) or '-'
    if w['kind'] == 'signal':
        n = c.get('ago')
        return ('yes' if c['ok'] else 'no') if n is None or w.get('st') or w.get('not') else 'newest candle' if n == 0 else ago(n)
    if c.get('v') is None:
        return NONE
    # a figure that is not the newest one: the condition held some candles ago. How far apart two lines are is known of the newest candle alone
    then = f' ({"now; it held " if w["kind"] == "line" else ""}{ago(c["ago"])})' if c.get('ago') else ''
    return number(c['v']) + (f' (no. {c["at"]})' if c.get('at') else '') + then


# an empty cell, said under the table
NONE = 'n/a'
WHY_NONE = 'n/a: there is no figure. The stock was not listed or did not trade in those days, its data is not there, or the figure would be divided by nothing or less.'


def ago(n):
    return f'{n} candle{"" if n == 1 else "s"} ago'


def figure(v):
    """One figure, or the figures of several candles in one cell, the newest first."""
    return ', '.join('-' if x is None else number(x) for x in v) if isinstance(v, list) else NONE if v is None else number(v)


# why a cell of a named broker is empty (screener-table CONTRACT.md "Broker data given out")
FEW = 'Under 5 trading days a named broker is told for one stock at a time.'


def each(w):
    """Which candles a figure is told of, said once above the table."""
    days = w.get('days') or []
    if w.get('every'):
        return f'{w["text"]}: each {w["every"]}, the newest first: {", ".join(days)}.' + (f' {FEW}' if w.get('few') else '')
    if len(days) > 1:
        return f'{w["text"]}: each day, the newest first: {", ".join([days[0], *(d[5:] for d in days[1:])])}.'
    return f'{w["text"]}: the last {w["last"]} candles, the newest first' + (f' (of {days[0]})' if days else '') + '.'


def screened(s, most, names, more):
    """A screen with its stocks; `more`: figures asked for beside them."""
    a, told, rows = s['answer'], s['words'], [r for r in ordered(s) if not r.get('near')]
    columns = [*told['conds'], *([{**told['rank'], 'id': 'rank'}] if told.get('rank') else []), *((told.get('like') or {}).get('figures') or [])]
    columns = [w for k, w in enumerate(columns) if w['kind'] != 'signal' or not w.get('st') and not w.get('not')]
    # a condition on the very figure the ranking goes by is not a column of its own beside it
    same = lambda c: [c.get(k) for k in ('i', 'f', 'p', 'br', 'dates', 'tf', 'sh', 'place', 'past', 'with')]        # noqa: E731
    twice = {c['id'] for c in s['ask']['conds'] if (s['ask'].get('rank') or {}).get('c') and same(c) == same(s['ask']['rank']['c']) and not any(c.get(k) for k in ('w', 'times', 'avg', 'ref'))}
    # a named broker's few days: the figure is left out by the rule on it, not because there is none (ERRORS M1671)
    held = set((s.get('brief') or {}).get('of') or [])
    columns = [w for w in columns if w['id'] not in twice | held]
    then = s['ask'].get('as_of')
    out = [f'Screen{f" as it was on {then}" if then else ""}: {asked(s["ask"], told)}', dated(s['dates'], [w['tf'] for w in told['conds'] if w['kind'] == 'pattern'])]
    if then:
        out.append(THEN)
    if told.get('like'):
        out.append(f'Nearest of {a["like"]["of"]} stocks with these figures; likeness 100 is the same.')
    else:
        out.append(f'The first {a["match"]} of the {a["rank"]["of"]} stocks {"that match" if s["ask"]["conds"] else "ranked"}.' if a.get('rank') else f'{a["match"]} of {a["total"]} stocks match' + (f' ({a["eligible"]} are left by the narrowing)' if a['eligible'] < a['total'] else '') + '.')
    if topics := a.get('topics'):
        out += [x for x in (re.sub(r'</?b>', '', topics['says']['en']), topics.get('far'), topics['tell']) if x]
    out += s.get('under') or []
    if a.get('blank'):
        out.append('1 stock has no figure here, usually for too short a history: it is not judged and not in the count.' if a['blank'] == 1 else f'{a["blank"]} stocks have no figure here, most of them for too short a history: they are not judged and not in the count.')
    if not a['match']:
        out += [f'Without "{x["text"]}": {x["n"]} stocks.' for x in a.get('loose') or []] + ([f'"{a["alone"]["text"]}" alone: {a["alone"]["n"]} stocks.'] if a.get('alone') else [])
    shown, lists = rows[:most], {x['id']: x['n'] for p in told['stocks'] for x in p.get('lists') or []}
    if shown:
        note = lambda r: '' if (r.get('note') or '').startswith('Broker lots') and not s['dates'].get('flow') else r.get('note') or ''        # noqa: E731 - of broker data alone
        noted = any(map(note, shown))
        head = ['stock', 'company', 'sector', 'price Rp' + (' (adjusted for later splits)' if then else ''), '1 day', *(['price since then'] if then else []), *(['likeness'] if told.get('like') else []), *(f'{c["h"]} {c["s"]}'.strip() for c in (topics or {}).get('cols', [])), *(w['head'] if w.get('of') else headed(w['head'], w) for w in columns), *(headed(w['text'], w) for w in more['of']), *(['in Radar lists'] if lists else []), *(['note'] if noted else [])]
        line = lambda r: [r['t'], r['name'], r['sector'] or '', number(r['last']), signed(r['chg']), *([signed(r.get('since'))] if then else []), *([number(r['cells']['like']['v'])] if 'like' in r['cells'] else []), *((f'{t} ({u})' if t and u else t or NONE).replace('−', '-') for t, u, *_ in r.get('topics') or []), *(cell(r['cells'].get(w['id']), w, names) for w in columns), *map(figure, more['rows'].get(r['t'], [])), *([', '.join(n for i, n in lists.items() if r['radar'].get(i))] if lists else []), *([note(r)] if noted else [])]        # noqa: E731
        out += ([''] if any(w.get('last') for w in more['of']) else []) + [each(w) for w in more['of'] if w.get('last')]
        text = table(head, [line(r) for r in ([a['like']['row']] if told.get('like') else []) + shown])
        out += ['', text]
        if NONE in text:
            out.append(WHY_NONE)
        # what the figures count, said once: a stock's days are those it traded on, and broker figures are of one market (ERRORS M1629, M1639)
        out.append('Days are the days a stock itself traded.' + (' Broker and foreign figures are of the regular market, where a setting does not say another.' if s['dates'].get('flow') else ''))
        if s['dates'].get('flow') and (s['dates'].get('broker') or '') < s['dates']['price']:
            out.append(f'Broker figures end on {s["dates"]["broker"]}, and a gap to a broker\'s price is measured at the close of that day, not at the price shown.')
        # a stock that did not trade on that day has them of an older one: said, where its row does not (ERRORS M1684)
        if s['dates'].get('flow') and (own := [f'{r["t"]} ({r["late"]["broker"]})' for r in shown if (r.get('late') or {}).get('broker') and 'Its broker data' not in (r.get('note') or '')]):
            out.append(f'Of these, with an older last day of broker figures: {", ".join(own)}.')
        if s.get('brief'):                          # the service left them out (screener-table src/given.ts): said, or an empty cell reads as no figure
            out.append(f'One broker over fewer than {s["brief"]["days"]} days: the names of at most {s["brief"]["names"]} stocks are told here, without the figure. With a window of {s["brief"]["days"]} days or more, or for one stock, the figure is told too.')
        if (a.get('rank') or {}).get('tied'):
            out.append(f'{a["rank"]["tied"]} stocks have the very figure of the last one; of those the first by code are shown.')
        left = a['match'] - len(shown)
        if left > 0:
            out.append(f'{left} more are not shown here' + (f'; ask again with rows up to {MOST_ROWS}, or with a rank.' if most < min(MOST_ROWS, len(rows)) else '; narrow the screen or give it a rank.'))
    return '\n'.join(out + left_out(a.get('aside'), s['dates']['price']))


def in_groups(g, most):
    """Groups of stocks: how many of each match, and the figures of those (the service's groups.ts)."""
    ask, told, by, cross = g['ask'], g['words'], g['by'], 'of' in g or len(g['by']) > 1
    then = f'As it was on {ask["as_of"]}. ' if ask.get('as_of') else ''
    out = [f'{then}{"All together" if by == ["all"] else "Groups by " + " and ".join(by)}: {asked(ask, told)}', dated(g['dates']), f'{g["match"]} of {g["eligible"]} stocks match the conditions. The figures count those that match alone.' if ask['conds'] else f'{g["match"]} stocks.']
    if ask.get('as_of'):
        out.append(THEN)
    if g.get('many'):
        out.append('A stock may be in several of these groups: they do not add up to all of them.')
    if cross:
        out.append(f'In the cells: {headed(g["of"]["text"], g["of"])}.' if g['of'] else 'In the cells: how many stocks match.')
    if g.get('few'):
        out.append(FEW)
    who, narrow = by[0] == 'investor', bool(ask['conds'])
    if 'investor' in by:
        out.append('Investors are told by the type of broker they trade through, as it is today, and whether they are foreign or domestic: "Foreign via retail brokers" is foreign money at brokers whose clients are mostly small investors.')
    heads = [c['text'] if cross else headed(c['text'], c) for c in g['cols']]
    named = any('first' in r for r in g['rows'])
    head = [by[0], *([] if who else ['match', 'of', '%'] if narrow else ['stocks']), *heads, *(['first, by what each adds to it in points' if g.get('pull') else 'first'] if named else [])]

    def line(r):
        count = [] if who else [r['stocks'], r['of'], number(100 * r['stocks'] / r['of']) if r['of'] else ''] if narrow else [r['stocks']]
        return [r['name'], *count, *('-' if v is None else number(v) for v in r['v']), *([', '.join(f'{t} {number(v)}' for t, v in r.get('first') or [])] if named else [])]
    out += ['', table(head, [line(r) for r in [*g['rows'][:most], *([g['all']] if g.get('all') else [])]])]
    if len(g['rows']) > most:
        out.append(f'{len(g["rows"]) - most} more groups are not shown here; ask again with rows up to {MOST_ROWS}.')
    return '\n'.join(out + left_out(g.get('aside'), g['dates']['price'], True))


def out_of_the_ordinary(u):
    """The market without a condition: how far figures stand from their own usual, and the signals few stocks gave (the service's unusual.ts)."""
    out = [f'Out of the ordinary among {asked(u["ask"], u["words"])}' + (' (the usual limits, for a stock hardly traded has no usual; give stocks to change them)' if u.get('usual') else ''), dated(u['dates']),
           f'{u["count"]} of {u["of"]} stocks have a figure 3 standard deviations or more from its own average of 120 days. More kinds of figures first; of each kind the furthest.']
    if u['stocks']:
        def mark(m):
            return f'{headed(m["text"], m)} {number(m["v"])} ({m["sd"]:+.1f} SD)'
        out += ['', table(['stock', 'company', 'sector', 'price Rp', '1 day', 'what is unusual'], [[x['t'], x['name'], x['sector'] or '', number(x['last']), signed(x['chg']), '; '.join(map(mark, x['marks'])) + (f'; {x["more"]} more' if x['more'] else '')] for x in u['stocks']])]
        if u['count'] > len(u['stocks']):
            out.append(f'{u["count"] - len(u["stocks"])} more are not shown here' + (f'; ask again with rows up to {MOST_ROWS}.' if len(u['stocks']) < MOST_ROWS else '.'))
    if u['signals']:
        out += ['', 'Signals few of them gave on the newest day:', *(f'- {x["text"]}: {", ".join(x["stocks"])}' + (f' and {x["count"] - len(x["stocks"])} more' if x['count'] > len(x['stocks']) else '') for x in u['signals'])]
    return '\n'.join(out + left_out(u.get('aside'), u['dates']['price'], True))


def pct(v):
    return '-' if v is None else f'{v:+.2f}'


USUAL = ' (the usual limits; give stocks to change them)'


def numbered(v):
    """A number written as text ("10"), as a caller with an older list of the tools sends it."""
    try:
        return float(v) if isinstance(v, str) and re.fullmatch(r'\s*\d+(\.\d+)?\s*', v) else v
    except ValueError:
        return v


def with_a_stop(w):
    """A target beside a stop, whichever came first (the service's after.ts Way)."""
    if not w:
        return []
    out = ['', f'Sold at +{w["target"]:g}% (target) or -{w["stop"]:g}% (stop), whichever came first, else after {w["most"]} trading days: {w["n"]:,} signals.']
    if w['n']:
        out += [table(['target first %', 'stop first %', 'neither %', 'average % (expectancy)', 'average gain %', 'average loss %', 'profit factor', 'of those that reached either, at the target %', 'needed of those to break even %', 'half had ended by day'],
                      [[number(w['hit']), number(w['stopped']), number(w['neither']), pct(w['avg']), pct(w['up']), pct(w['down']), '-' if w['factor'] is None else number(w['factor']), '-' if w.get('had') is None else number(w['had']), number(w['even']), w['half']]]),
                f'On {number(w["both"])}% of them both were reached on one day; daily prices do not tell which came first, so those count as the stop. A day that opens past either is sold at that open.']
    return out


def in_common(a):
    """What the signals that worked had in common, trait by trait (the service's apart.ts; the user 2026-12-29: "tidak apa, asal fact based")."""
    if not a:
        return []
    third = lambda t, u: f'{number(t["from"])} to {number(t["to"])}{"" if u in ("", "×") else " " + u}{u if u == "×" else ""}'        # noqa: E731
    out = ['', f'What the signals that worked had in common. Worked: up {a["goal"]:g}% or more after {a["days"]} trading days, {number(a["reached"])}% of {a["n"]:,} signals. Each trait is as it was on the day of the signal: the third of the signals with the lowest value beside the third with the highest.',
           table(['trait', 'lowest third', 'worked %', 'profit factor', 'highest third', 'worked %', 'profit factor', 'difference (points)', f'before {a["half"]}', 'since then', 'holds in both halves'],
                 [[t['n'], third(t['low'], t['u']), number(t['low']['reached']), '-' if t['low']['factor'] is None else number(t['low']['factor']), third(t['high'], t['u']), number(t['high']['reached']), '-' if t['high']['factor'] is None else number(t['high']['factor']), pct(t['gap']), pct(t['early']), pct(t['late']), 'yes' if t['holds'] else 'no'] for t in a['traits']])]
    held = [t['n'] for t in a['traits'] if t['holds']]
    out.append((f'{len(held)} of {len(a["traits"])} traits hold: the same side did better by 3 points or more in both halves of the time.' if held else f'None of the {len(a["traits"])} traits holds in both halves of the time: nothing here sets the signals that worked apart.')
               + ' With so many compared, one or two differ by chance: tell a trait marked "no" as not proven. Counted from prices and volume alone; what held before need not go on.')
    return out


def tested(t):
    """What prices did after a condition came true, over every stock and year there is (the service's after.ts)."""
    days = lambda n: f'{n} day{"" if n == 1 else "s"}'        # noqa: E731
    out = ['Test: ' + re.sub(r', today\b', '', asked(t['ask'], t['words'])) + (USUAL if t.get('usual') else ''),
           f'{t["from"]} to {t["to"]}: {t["signals"]:,} signals in {t["stocks"]} of {t["of"]} stocks, on {t["days"]:,} trading days. A signal is the first day on which everything holds.',
           "Bought at the open of the stock's next trading day, sold at the close of the day named, before costs. Stocks that have left the exchange are not in it." + (f' The list of stocks is that of today ({t["lists"]}), not of then: one that has left it since is not counted.' if t.get('lists') else ' Sectors are those of today.')]
    if t.get('torn'):
        out.append(f'{t["torn"]["n"]} signals of {", ".join(t["torn"]["stocks"][:8])} are left out: the price was split or changed shortly before and is not adjusted for it.')
    if t.get('since'):
        out.append(f'It starts on {t["since"]}, not on the day asked for: net buying is known from then on.')
    if not t['signals']:
        return '\n'.join(out)
    late = [h['days'] for h in t['held'] if not h['n']]
    if late:
        out.append(f'No signal has been held for {" or ".join(map(days, late))} yet.')
    few = [h for h in t['held'] if 0 < h['n'] < FEWEST]
    if few:
        out.append(f'Fewer than {FEWEST} signals' + (f' held for {" or ".join(days(h["days"]) for h in few)}' if len(few) < len(t['held']) else '') + ': too few to conclude anything from.')
    out += [] if len(late) == len(t['held']) else ['', table(['held', 'signals', 'rose %', 'unchanged %', 'average % (expectancy)', 'median %', 'average gain %', 'average loss %', 'profit factor', 'best %', 'worst %', 'IHSG the same days %', 'same stocks on any day %'],
                      [[days(h['days']), f'{h["n"]:,}', number(h['win']), number(h['flat']), pct(h['avg']), pct(h['median']), pct(h['up']), pct(h['down']), '-' if h['factor'] is None else number(h['factor']), pct(h['best']), pct(h['worst']), pct(h['ihsg']), f'{pct(h["any"]["avg"])} (rose {number(h["any"]["win"])})'] for h in t['held'] if h['n']])]
    up = f'{t["least"]:g}' if t.get('least') else None
    if up and all('ends' in h for h in t['held']):
        out += ['', f'A rise of {up}% or more:', table(['held', f'closed up {up}% or more %', 'touched it on the way %', 'half of those by day', f'closed down {up}% or more %'], [[days(h['days']), number(h['ends'][3]), number(h['touch']['pct']), h['touch']['day'] or '-', number(h['ends'][0])] for h in t['held'] if h['n']])]
    out += [*with_a_stop(t.get('way')), *in_common(t.get('apart'))]
    if len(t['years']) > 1:
        out += ['', f'By year, held {days(t["main"])}:', table(['year', 'signals', 'rose %', 'average %', 'IHSG %'], [[y['year'], f'{y["n"]:,}', number(y['win']), pct(y['avg']), pct(y['ihsg'])] for y in t['years']])]
    out += ['', 'The newest signals:', table(['stock', 'day', *(f'after {days(h["days"])} %' for h in t['held'])], [[x['t'], x['day'], *map(pct, x['ret'])] for x in t['newest']])]
    return '\n'.join(out)


MONTHS = ('January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December')


def by_month(s, low=False):
    """What prices did in each month of the year (the service's seasons.ts)."""
    who, year = 'IHSG' if s.get('index') else asked(s['ask'], s['words']) + (USUAL if s.get('usual') else ''), lambda x: f'{pct(x[0])} ({x[1]})'        # noqa: E731
    told = lambda x: '-' if x is None else f'{x["up"]} of {x["n"]}, {pct(x["avg"])}'        # noqa: E731
    out = [f'{MONTHS[s["month"] - 1] if s.get("month") else "The months of the year"}: {who}' + (f'. Those that {"fell" if low else "rose"} in the largest share of their years first' if s.get('month') else ''), f'Months from {s["from"]} to {s["to"]}, each the last close against that of the month before; the month that runs is not counted. A few years are few: read the count first.']
    if s.get('index'):
        return '\n'.join([*out, '', table(['month', 'years it rose', 'years it fell', 'average %', 'median %', 'best %', 'worst %'], [[MONTHS[m['month'] - 1], f'{x["up"]} of {x["n"]}', f'{x["down"]} of {x["n"]}', pct(x['avg']), pct(x['median']), year(x['best']), year(x['worst'])] for m in s['months'] if (x := m['ihsg'])])])
    if not s.get('names') and not (s['ask']['uni'].get('only')):
        out.append('These are the stocks as they trade today: those that grew are among them, so their past is better than one could have known then.')
    if s.get('month'):
        row = lambda name, x, *more: [name, *more, f'{x["up"]} of {x["n"]}', f'{x["down"]} of {x["n"]}', pct(x['avg']), pct(x['median']), year(x['best']), year(x['worst'])]        # noqa: E731
        out += ['', table(['stock', 'company', 'sector', 'years it rose', 'years it fell', 'average %', 'median %', 'best %', 'worst %'], [*([row('IHSG', s['ihsg'], 'the index', '')] if s['ihsg'] else []), *(row(x['t'], x, x['name'], x['sector'] or '') for x in s['stocks'])])]
        if s['count'] > len(s['stocks']):
            out.append(f'{s["count"] - len(s["stocks"])} more are not shown here' + (f'; ask again with rows up to {MOST_ROWS}.' if len(s['stocks']) < MOST_ROWS else '.'))
    else:
        out += ['In the cells: in how many of the years it rose, and the average %.' + ('' if s.get('names') else ' Of the stocks together every year of every stock is counted by itself.'), '', table(['month', 'IHSG', *(s.get('names') or [f'the {s["of"]} stocks, every year of each'])], [[MONTHS[m['month'] - 1], told(m['ihsg']), *(map(told, m['each']) if 'each' in m else [told(m['all'])])] for m in s['months']])]
    return '\n'.join(out)


def on_days(s, most):
    f, told = s['found'], s['words']['conds']
    if not f['of']:
        return '\n'.join([f'{f["t"]} ({f["name"]}): {asked(s["ask"], s["words"])}', dated(s['dates']), 'It has no figure of this on any of the newest days: its prices (or its broker data) do not go back far enough for it, or start again after a long suspension. Take a shorter length.'])
    out = [f'{f["t"]} ({f["name"]}): {asked(s["ask"], s["words"])}', dated(s['dates']), f'True on {len(f["days"])} of the {f["of"]} trading days searched, {f["from"]} to {f["to"]}.']
    if f.get('idle'):
        out.append(f'{f["t"]} last traded on {f["idle"]}: it has not traded since, so "since then" ends there.')
    if f.get('torn'):
        out.append(f'Its price was split or changed on {", ".join(f["torn"])} and the prices before are not adjusted for it: a change over that day, and figures worked out over it, are not true.')
    if not f['days'] and f.get('best'):
        out.append(f'The nearest it came: {number(f["best"]["v"])} on {f["best"]["day"]}.')
    if f['days']:
        out += ['', table(['day', 'change that day', 'change since then', *(headed(w['head'], w) for w in told)], [[d['day'], signed(d['chg']), signed(d['since']), *(number(d['v'].get(w['id'])) for w in told)] for d in f['days'][:most]])]
        if len(f['days']) > most:
            out.append(f'{len(f["days"]) - most} earlier days are not shown here.')
    return '\n'.join(out)


def over_time(r):
    out = [f'Read as: {", ".join(r["parts"])}', dated(r['dates']), r['says']]
    if r['rows']:
        out += ['', table(r['heads'], r['rows'])]
        if r['of'] > len(r['rows']):
            out.append(f'{r["of"] - len(r["rows"])} more are not shown here.')
    return '\n'.join([*out, *(['', *r['notes']] if r['notes'] else [])])


def named_brokers(r):
    """The brokers that bought or sold each stock most, by name (screener-table src/given.ts mayName says how far)."""
    out = [dated(r['dates']), r['says'], '', f'{r["over"]}. Each broker with what it traded on balance:', table(r['heads'], r['rows'])]
    if r['of'] > len(r['rows']):
        out.append(f'{r["of"] - len(r["rows"])} more stocks are not shown here.')
    return '\n'.join([*out, '', 'Brokers: ' + '; '.join(f'{c} {n}' for c, n in r['who'].items()) + '.', *r['notes']])


def one_stock(a, d):
    size = lambda x: f' ({x["count"]} of {a["of"]} stocks)'        # noqa: E731
    parts = {
        'In these ready-made screens and Radar lists, the rarest first': [f'{"Radar: " if x["k"] == "radar" else ""}{x["n"]}{size(x)}: {x["why"]}' for x in sorted(a['filters'], key=lambda x: x['count'])],
        'One condition short of': [f'{x["n"]}: lacks {"; ".join(x["lacks"])}' for x in a['near']],
        'Chart patterns': [f'{x["n"]} on {"1D" if x["tf"] == "daily" else x["tf"]}, {x["st"]}, breakout {number(x["b"])}, target {number(x["g"])}' for x in a['patterns']],
        'Signals of the newest day': [f'{x["text"]}{size(x)}' for x in a['signals']],
        'Figures at the edge of the market': [f'{x["text"]}: {number(x["v"])}{" " + x["unit"] if x["unit"] else ""}, above {x["above"]}% of the stocks' for x in a['edges']]}
    of = ', '.join(x for x in (a['sector'], a['industry']) if x)
    top = f'{a["t"]}, {a["name"]}{f" ({of})" if of else ""}: Rp {number(a["last"])}, {signed(a["chg"])} in a day, {signed(a["d5"])} in 5 days; Rp {number((a["adv"] or 0) / 1e9)} B traded a day; market cap {"not known" if a["cap"] is None else f"Rp {number(a['cap'] / 1e12)} T"}.'
    return '\n'.join([top, *([a['note'] + ('. Everything below is of that day, "newest" and "today" included' if a['note'].startswith('Last traded') else '')] if a['note'] else []), dated(d), *(f'\n{k}:\n' + '\n'.join(f'- {x}' for x in v) for k, v in parts.items() if v)])


# the sides of one stock the AI Screener tells (screener-table src/facts.ts). Not its fifth, who bought most: that is the tool top_brokers, three names and no single day (the user 2026-12-29 and 2026-12-30)
SIDES = ('levels', 'why', 'sides')
CANDLES = ('daily', '4h', '1h', '15m', 'weekly', 'monthly')        # those the levels can be read on (the service's facts.ts CANDLES)


def one_side(f, d):
    """One side of one stock in words and a table: the same figures as the AI Screener's card."""
    out = [re.sub(r'</?b>', '', f['says']['en'])]
    if f['part'] == 'levels':
        out.append(table(['level', 'price Rp', 'from the last price'], [[x['n'] + (' (broken)' if x.get('broken') else ''), number(x['v']), signed(x['off'])] for x in f['levels']]))
        if f.get('range'):
            out.append(f'Usual range of one of these candles (ATR): Rp {number(f["range"]["rp"])}, {number(f["range"]["pct"])}% of the price.')
    elif f['part'] == 'why':
        said = lambda x: x['n'] + (f' ({x["small"]})' if x['small'] else '')        # noqa: E731
        out += [table(['the same day', 'change %'], [[said(x), pct(x['v'])] for x in f['same']]), '', table(['its own trading', 'that day', 'reading'], [[said(x), x['text'], x['word']] for x in f['own']])]
    else:
        out.append(table(['side', 'from 1 (weak) to 5 (good)', 'reading', 'figures'], [[x['n'], '-' if x['at'] is None else x['at'] + 1, x['word'], x['text']] for x in f['sides']]))
    return '\n'.join([*out, f['note'], dated(d)])


INSTRUCTIONS = """EDGE's stock screener for the Indonesian exchange (IDX): about 860 stocks, some 180 indicators (prices, broker flow, foreigners, trade flow, chart patterns, sectors), the Radar's lists and ready-made screens. It only reads; nothing here places an order.

Read how_to_ask once before the first screen of a conversation: it holds the form and what people's words usually mean. Then find_indicators for the ids, everything the question needs in one call, list_names for a name you are not sure of, screen for the stocks, compare_groups for sectors, industries, owners or kinds of investors, test_condition for whether a condition has worked, measure_over_time for what a few stocks, IHSG or each stock of a kind did over time (how low, how long, how often, when), top_brokers for the brokers that bought or sold stocks most, seasonality for months of the year, and whats_unusual when nothing particular is looked for. A question may need several calls: do them.
Answer in the person's language. Say which conditions you used and the day of the data: the figures are of the last trading day that is closed, never live. Give only figures that stand in an answer. What is not in the data (P/E, news, a forecast) is said to be not there, not guessed; whether to buy is the person's to decide."""
CALL_S = 90                    # seconds a whole call may take, however many times it asks the service
TEST_S = 60                    # seconds: tests wait for one another in the service (one at a time, a second or two each)
MOST_WORDS, EACH, FEWEST = 6, 4, 30        # texts looked up in one call, and how many indicators are told of each
# the kinds of names, by how the service heads their part of the text
KINDS = {'topics': 'Topics', 'radar': 'Radar lists', 'sectors': 'stocks.sectors', 'industries': 'stocks.industries', 'indices': 'stocks.indices', 'groups': 'stocks.groups', 'brokers': 'Brokers', 'missing': 'Not in the data', 'days': 'Days of the data', 'screens': 'Ready-made screens'}
ONE = 'The same form as a screen; only conditions on daily numbers count here.'
# what a comparison of groups takes of the service's form: its own fields are the service's `groups`
GROUPS = ('by', 'figures', 'first', 'order', 'conditions', 'logic', 'need', 'where', 'stocks', 'preset', 'as_of')
STOCK = {'stock': {'type': 'string', 'description': "The stock's code, for example BBCA"}}
SHOWN = {'rows': {'type': 'integer', 'minimum': 1, 'maximum': MOST_ROWS, 'description': f'How many to show; {ROWS} when left out'}}
# name: (title, what it does, its own fields, the fields of the service's form it takes besides (None: all), which are required, the route of the service that answers)
TOOLS = {
    'how_to_ask': ('Read how to ask', "The rules of the screen's form, as EDGE's own AI Screener reads them: how a condition is written, how stocks are narrowed and ranked, what people's words usually mean. Read it once in a conversation, before the first screen.", {}, (), (), '/v1/said/form'),
    'find_indicators': ('Find indicators', 'Indicators by words ("foreign net buying", "RSI", "flag"): id, what it is, its filters with their kind and usual range, its settings. Without words: every indicator by part, ids and names only.',
                        {'words': {'type': ['array', 'string'], 'items': {'type': 'string', 'maxLength': 80}, 'maxItems': MOST_WORDS, 'description': f'English words of its name or what it measures; up to {MOST_WORDS} things at once: ["foreign net buying", "stochastic"]'}}, (), (), '/v1/said/find'),
    'list_names': ('List names', 'The names a form can hold, of one kind or of all: Radar lists with their levels, sectors, industries, indices, groups of owners, brokers, ready-made screens; what is not in the data; the trading days there are.', {'kind': {'type': 'string', 'enum': list(KINDS), 'description': 'Only these; left out: all of them (long)'}}, (), (), '/v1/said/lists'),
    'explain': ('Explain a term', "What an indicator, a Radar list, a ready-made screen or a broker is, in EDGE's own words, for a question such as \"what does net buying % mean?\".", {'ids': {'type': 'array', 'items': {'type': 'string'}, 'minItems': 1, 'maxItems': 3, 'description': 'Ids or names, for example I13, S1, YP'}}, (), ('ids',), '/v1/said/explain'),
    'screen': ('Screen stocks', 'The stocks that meet conditions, a ranking, or the stocks most like one stock, with the figures asked about. "topics" tell a side of them (trend, momentum, volume, foreign flow, ...) or pick by it, when no figure is named. "preset" starts from a ready-made screen; what else is given comes on top. "figures" adds columns and filters nothing; with "last" a figure is told for each of the last so many days or candles, up to 21, of one broker for one stock at a time. Net buying and the price change take "dates", two days in place of a window, and "every" week or month between them. "minus" and "per" set a figure against another one; "as_of" is the screen of a past day, with what each price did since. For the figures of named stocks: stocks.only with figures or a rank, no condition.', SHOWN, None, (), '/v1/said/screen'),
    'compare_groups': ('Compare groups', 'Groups of stocks beside one another: how many stocks of each sector, industry, index, owner\'s group or size match conditions, with figures of them added up, on average, as a share of the whole or spread out; the first stocks of each; two groupings as a cross table; kinds of your own ("oversold", "overbought": case) as rows or counted side by side; only the groups whose figure is above or below a number; and net buying by type of broker and whose clients. The stocks and conditions are written as for a screen; without conditions every stock counts.', SHOWN, GROUPS, ('by',), '/v1/said/groups'),
    'whats_unusual': ('Find what is unusual', 'What is out of the ordinary in the market on the newest day, without a condition: the stocks whose figures stand furthest from their own usual (trades, broker flow, foreigners, concentration), and the signals few stocks gave. "stocks" narrows it, as in a screen.', SHOWN, ('stocks',), (), '/v1/said/unusual'),
    'test_condition': ('Test a condition', 'What prices did after conditions came true, over every stock and every day since 2018 (net buying since the broker data starts; the answer says from which day): how often they rose, average, median, gain, loss and profit factor after some trading days, beside IHSG and the same stocks on any day, by year. For "does this work?", "setelah syarat ini, 5 hari kemudian naik berapa?", a rise of at least so much (least), a target with a stop, and what the signals that worked had in common (worked). Conditions are of daily prices, price indicators and net buying.',
                       {'days': {'type': 'array', 'items': {'type': 'integer', 'minimum': 1, 'maximum': 250}, 'maxItems': 6, 'description': 'How many trading days it is held; [1, 5, 10, 20, 60] when left out'}, 'from': {'type': 'string', 'description': 'The first day of signals, "2024-01-01"; all there are when left out'}, 'to': {'type': 'string', 'description': 'The last day of signals'},
                        'least': {'type': 'number', 'description': 'A rise in % to count: how many closed up that much or more, and how many touched it on the way; 5 when left out'},
                        'target': {'type': 'number', 'description': 'Sold at this rise in %, with stop: which of the two came first. Held as long as the longest of days, 20 when left out'}, 'stop': {'type': 'number', 'description': 'Sold at this fall in %, a number above 0; goes with target'},
                        'worked': {'type': 'number', 'description': 'The rise in % that counts as having worked, for example 10: adds what those signals had in common against the others (RSI, distance from averages, volume, IHSG before, ...), told as holding only where both halves of the time agree. One number in days then, [20] when left out'}},
                       ('logic', 'need', 'where', 'conditions', 'stocks'), ('conditions',), '/v1/said/after'),
    'seasonality': ('See the months of the year', 'What prices did in each month of the year since 2018. With "month": the stocks that rose in the most years of it. Without: all twelve months of IHSG beside up to 5 stocks named, or the stocks of a sector, an industry or an index together; stocks.only ["IHSG"] is the index alone.',
                    {'month': {'type': 'integer', 'minimum': 1, 'maximum': 12, 'description': '1 is January'}, 'order': {'type': 'string', 'enum': ['highest', 'lowest'], 'description': 'lowest: the stocks that fell in the most years first'}, **SHOWN}, ('stocks',), (), '/v1/said/seasons'),
    'when_did_it_pass': ('Find the days', f'On which of the last trading days one stock met conditions, and what its price did since. {ONE}', {**STOCK, **SHOWN}, ('logic', 'need', 'where', 'conditions'), ('stock', 'conditions'), '/v1/ask/days'),
    'measure_over_time': ('Measure over time', 'What a figure of 1 to 10 named stocks, or of IHSG, was over time: how low, high or long it was each time, how often, on average, in total, when it happened last, by week, month, year or day of the week, or how two move together. With measure.by the same of every stock that "stocks" leaves, one row each, or by sector, industry, index: "bank mana paling lama di atas MA50?", "sektor mana paling sering naik saat IHSG turun?". For "berapa lama turun beruntun paling lama?", "serendah apa RSI tiap di bawah 30?", "kapan golden cross terakhir?", "hari apa paling sering naik?", "volume minggu ini dibanding minggu lalu". Prices since 2018, broker and trade data as far as they go. Its parts are told in how_to_ask under "measure".',
                          SHOWN, ('conditions', 'logic', 'need', 'where', 'stocks', 'measure'), ('measure',), '/v1/said/measure'),
    'top_brokers': ('Name the brokers that bought most', 'The three brokers that bought, or sold, each stock most on balance, by name and amount, over 5 trading days or more in the regular market: of the stocks named, or of those that meet the conditions, the ranking or the lists of the form. For "siapa yang ngumpulin BREN?", "top 3 broker tiap saham healthcare, investor domestik". A broker trades for its clients. Not its days one by one, and not the whole list of a stock.',
                    {'side': {'type': 'string', 'enum': ['buyers', 'sellers'], 'description': 'buyers when left out'}, 'clients': {'type': 'string', 'enum': ['Foreign', 'Domestic'], 'description': 'whose trades through the brokers; everybody when left out'},
                     'type': {'type': 'string', 'enum': ['Institutions', 'Retail', 'Mixed', 'Niche'], 'description': 'one type of broker alone'}, 'days': {'type': 'integer', 'minimum': 5, 'maximum': 250, 'description': 'the last so many trading days; 5 when left out'},
                     'dates': {'type': 'string', 'description': 'between two days, in place of days: "2026-12-01..2026-12-23"'}, 'count': {'type': 'integer', 'minimum': 1, 'maximum': 3, 'description': 'brokers of each stock; 3 when left out'}, **SHOWN}, ('stocks', 'conditions', 'logic', 'need', 'rank', 'preset'), (), '/v1/said/brokers'),
    'look_at_stock': ('Look at one stock', 'One stock through every filter there is: the ready-made screens and Radar lists it is in and nearly in, its chart patterns, the signals of its newest day, and the figures at which it stands at the edge of the market. Or one side of it: its support, resistance and averages; what moved with it on its newest day, for "kenapa naik/turun?"; or trend, momentum, volume, foreign flow, big brokers and price position each from weak to good, for "layak beli?".',
                      {**STOCK, 'side': {'type': 'string', 'enum': ['all', *SIDES], 'description': 'all: every filter, when left out. levels: support, resistance, averages, 52-week high and low. why: the market, its sector and group on the same day, foreigners, volume, its usual range; no news is in the data, so no cause. sides: six sides from weak to good, no advice'},
                                'candles': {'type': 'string', 'enum': [*CANDLES], 'description': 'with side levels: the candles they are read on, for "support BBCA di 1 jam"; daily when left out'}}, (), ('stock',), '/v1/ask/again'),
}


class Connector:
    def __init__(self, settings, screener2, auth):
        self.screener2, self.auth = screener2, auth
        self.form = None                                        # the form as it was last read
        self.server = Server('edge-screener', title='EDGE Screener', instructions=INSTRUCTIONS, on_list_tools=self.list_tools, on_call_tool=self.call_tool)
        self.app = self.server.streamable_http_app(streamable_http_path=PATH, stateless_http=True, json_response=True, max_request_body_size=MOST_BODY,
                                                   transport_security=TransportSecuritySettings(enable_dns_rebinding_protection=False))        # the key is the check, before this is reached
        self.owner_of = key_of(settings, auth.configured_owner)

    def run(self):
        """What serves the calls; entered once in the site's lifespan."""
        return self.server.session_manager.run()

    async def reader(self):
        p = await asyncio.to_thread(self.auth.owner_principal, owner_of_request.get())
        if not p.can(AI):
            raise p.refusal(AI)
        return p

    async def list_tools(self, ctx, params):
        try:
            told = self.form = await self.screener2.data(await self.reader(), 'GET', '/v1/said/form')
            form, groups = told['schema'], {**told['schema'], **told['groups']}
        except (Screener2Error, Refusal) as e:
            told = None if isinstance(e, Refusal) else self.form                              # the last one read, while the service is away
            form, groups = (told['schema'], {**told['schema'], **told['groups']}) if told else ({}, {})
        if not form:
            form = groups = {}                              # the tools are named all the same; a call says why it cannot be answered
        ro = types.ToolAnnotations(read_only_hint=True, open_world_hint=False)
        return types.ListToolsResult(tools=[types.Tool(name=n, title=title, description=what, annotations=ro, input_schema={
            'type': 'object', 'properties': {**own, **{k: v for k, v in (groups if takes is GROUPS else {**form, 'measure': (told or {}).get('measure', {})} if takes else form).items() if takes is None or k in takes}}, **({'required': list(must)} if must else {})}) for n, (title, what, own, takes, must, _) in TOOLS.items()])

    async def call_tool(self, ctx, params):
        began, refused, text = time.monotonic(), None, ''
        try:
            if params.name not in TOOLS:
                raise Said(f'There is no tool {params.name[:40]!r}. There are: {", ".join(TOOLS)}.')
            async with asyncio.timeout(CALL_S):
                text = await self.tool(await self.reader(), params.name, dict(params.arguments or {}))
        except Said as e:
            refused, text = 'SAID', str(e)
        except Screener2Error as e:
            # told by the names this caller writes (ERRORS M1597)
            field, message = e.error.get('field') or '', e.error['message']
            if field == 'goal':
                field, message = 'worked', re.sub(r'^goal\b', 'worked', message)
            refused, text = e.error['code'], (f'{field.replace("conds[", "conditions[")}: ' if field else '') + message
        except Refusal as e:
            refused, text = e.code, e.message or words(e.code, e.status, e.details)
        except TimeoutError:
            refused, text = 'TIMEOUT', f'The Screener did not finish within {CALL_S} seconds. Nothing was changed: ask again, or ask for less at once.'
        except Exception as e:                                   # noqa: BLE001 - what was not foreseen is told in words, its kind in the log (ERRORS M1613)
            log.exception(json.dumps({'event': 'screener_connector_failed', 'tool': params.name[:40], 'error': type(e).__name__}))
            refused, text = 'FAILED', 'This call could not be worked out: one of its fields is written in a way this tool does not know. Read how_to_ask for the form, and send it again with plain texts, numbers and lists.'
        log.info(json.dumps({'event': 'screener_connector_call', 'tool': params.name[:40], 'ms': round(1000 * (time.monotonic() - began)), 'characters': len(text), **({'refused': refused} if refused else {})}))
        return types.CallToolResult(content=[types.TextContent(type='text', text=text)], is_error=refused is not None)

    async def tool(self, p, name, given):
        """One call of one reader. The place where a plan's calls a day are counted, when plans have them."""
        ask, route = (lambda method, path, body=None, **more: self.screener2.data(p, method, path, body, **more)), TOOLS[name][5]
        _, _, own, takes, must, _ = TOOLS[name]
        odd = None if takes is None else next((k for k in given if k not in own and k not in takes), None)
        if odd:
            raise Said(f'There is no {odd[:40]!r} here. It takes {", ".join([*own, *takes]) or "nothing"}.')
        if lost := next((k for k in must if not given.get(k)), None):
            raise Said(f'{lost} is missing. {own.get(lost, {}).get("description", "The rules in how_to_ask tell how it is written.")}')
        most = given.pop('rows', None)
        most = ROWS if most is None else most
        if not isinstance(most, int) or isinstance(most, bool) or not 1 <= most <= MOST_ROWS:
            raise Said(f'rows is a whole number, 1 to {MOST_ROWS}.')
        if name == 'screen' and given.get('stock') is not None:
            raise Said(f'A screen is of many stocks and takes no stock. For {str(given["stock"])[:20]} alone write "stocks": {{"only": [{json.dumps(str(given["stock"])[:20])}]}}; one stock through every filter is the tool look_at_stock.')
        if name == 'screen' and 'by' in given:
            raise Said('A screen tells of stocks. By sector, industry, index, owner\'s group, size or kind of investor is the tool compare_groups: the same form, with by.')
        whole = served.holds_originals(p)
        cat = await self.screener2.catalog() if whole else rights.view_of(p, await self.screener2.catalog())
        names, held = {i['id']: i['n'] for i in cat['indicators']}, (lambda i: whole or i in names)
        if name == 'how_to_ask':
            r = await ask('GET', route)
            return ("These are the rules of EDGE's own AI Screener for its form; you fill the same form in the tool screen. What they put in \"note\" you say to the person, and what they call \"cannot\" you tell them is not there. A field left out takes its usual value.\n\n" + r['rules'])
        if name == 'list_names':
            text, kind = (await ask('GET', route))['text'], given.get('kind')
            if kind is None:
                return text
            if not isinstance(kind, str) or kind not in KINDS:
                raise Said(f'kind is {str(kind)[:40]!r}. It is one of {", ".join(KINDS)}, or left out for all.')
            return next((f'## {x}' for x in text.removeprefix('## ').split('\n## ') if x.startswith(KINDS[kind])), f'There is nothing of the kind {kind} now.')
        if name == 'find_indicators':
            words = given.get('words') or ''
            words = [words] if isinstance(words, str) else words
            if not isinstance(words, list) or len(words) > MOST_WORDS or not all(isinstance(x, str) for x in words):
                raise Said(f'words is a text, or a list of up to {MOST_WORDS} texts, for example ["foreign net buying", "stochastic"].')
            words = [x[:80] for x in words if x.strip()]
            if not words:
                r = await ask('GET', route)
                return '\n'.join(f'{x["part"]}: ' + '; '.join(f'{i} {n}' for i, n in x['indicators'] if held(i)) for x in r['parts'])
            out, told = ['id | name | what it is | filters | settings (* is the usual one)'], set()
            for w in words:
                r = await ask('GET', f'{route}?{urlencode({"q": w})}')
                found = [x for x in r['found'] if held(x['id'])]
                more = (r.get('more') or 0) + max(0, len(found) - (EACH if len(words) > 1 else len(found)))
                found = found[:EACH] if len(words) > 1 else found
                if len(words) > 1:
                    out.append(f'"{w}":' + ('' if found else ' nothing is called that. Use other words.'))
                elif not found:
                    return 'Nothing is called that. Use other words, or none to see every indicator by part.'
                # one that fits two of the texts is told once
                out += [f'{x["id"]}: above' if x['id'] in told else x['line'] + (f'\n  How to read it: {x["how"]}' if x.get('how') else '') for x in found]
                told |= {x['id'] for x in found}
                if more:
                    out.append(f'{more} more fit: use more words.')
            return '\n'.join(out)
        if name == 'explain':
            ids = given['ids'] if isinstance(given['ids'], list) else [given['ids']]
            r = await ask('GET', f'{route}?{urlencode([("id", str(x)[:40]) for x in ids[:10]])}')
            if not whole and any(x['id'] not in names and x['id'] not in {y['id'] for k in ('radar', 'presets') for y in cat[k]} for x in r['things']):
                raise p.refusal(AI)
            return '\n\n'.join(f'{x["n"]}\n' + '\n'.join(x['facts']) for x in r['things'])
        if name == 'whats_unusual':
            if not whole:
                raise p.refusal(AI)                         # it names every indicator there is
            # every stock that is left is looked at: the form of all of them as one group
            return out_of_the_ordinary(await ask('POST', route, {'ask': (await ask('POST', '/v1/said', {'by': ['all'], **given}))['ask'], 'rows': most}))
        if name == 'seasonality':
            if not whole:
                raise p.refusal(AI)                         # a list of the whole market, until a plan says how much of it
            own_ = {k: given.pop(k) for k in ('month', 'order') if k in given}
            only = (given.get('stocks') or {}).get('only') if isinstance(given.get('stocks'), dict) else None
            only = [only] if isinstance(only, str) else only
            if isinstance(only, list) and len(rest := [x for x in only if str(x).strip().upper() != 'IHSG']) < len(only) and rest:        # it stands beside the stocks in every answer
                given = {**given, 'stocks': {**given['stocks'], 'only': rest}}
            elif isinstance(only, list) and only and not rest:        # the index is no stock of the form
                given, own_ = {k: v for k, v in given.items() if k != 'stocks'}, {**own_, 'index': True}
            return by_month(await ask('POST', route, {'ask': (await ask('POST', '/v1/said', {'by': ['all'], **given}))['ask'], 'rows': most, **own_}), str(own_.get('order')).lower() == 'lowest')
        top = {k: given.pop(k) for k in ('side', 'clients', 'type', 'days', 'dates', 'count') if k in given} if name == 'top_brokers' else {}
        if name == 'top_brokers' and not any(given.get(k) for k in ('stocks', 'conditions', 'rank', 'preset')):
            raise Said('Of which stocks? Write "stocks", for example {"only": ["BREN"]} or {"sectors": ["Healthcare"]}, or conditions, a rank or a ready-made screen.')
        over = {'goal' if k == 'worked' else k: given.pop(k) for k in ('days', 'from', 'to', 'least', 'target', 'stop', 'worked') if k in given} if name == 'test_condition' else {}
        side = (given.pop('side', None) or 'all') if name == 'look_at_stock' else 'all'
        if side not in ('all', *SIDES):
            raise Said(f'side is {str(side)[:40]!r}. It is all, {", ".join(SIDES)}. Which brokers bought or sold a stock most is the tool top_brokers.')
        candles = (given.pop('candles', None) or CANDLES[0]) if name == 'look_at_stock' else CANDLES[0]
        if candles not in CANDLES or candles != CANDLES[0] and side != 'levels':
            raise Said(f'candles is {str(candles)[:40]!r}. It is one of {", ".join(CANDLES)}, and goes with side levels alone: everything else about a stock is read on daily ones. For a figure on other candles use screen with tf.')
        form = await ask('POST', '/v1/said', given)
        if name == 'look_at_stock':
            if not whole:
                raise p.refusal(AI)                         # it names every indicator there is
            r = (await ask('POST', route, {'turns': [{'kind': 'stock', 'stock': form['stock'], **({'part': side} if side != 'all' else {}), **({'over': candles} if candles != CANDLES[0] else {})}]}))['answers'][0]
            if side != 'all':
                return one_side(r['facts'], r['dates'])
            return one_stock(r['about'], r['dates'])
        if name == 'measure_over_time':
            if form.get('table'):
                if not whole:
                    raise p.refusal(AI)                     # every stock of a kind, until a plan says how many
                return over_time(await ask('POST', route, {'ask': form['ask'], 'table': form['table'], 'rows': most}))
            fig = form['measure']['fig']
            a, = await self.screener2.allowed(p, [{**form['ask'], **({} if 'own' in fig else {'figures': [fig]})}])
            return over_time(await ask('POST', route, {'ask': {k: v for k, v in a.items() if k != 'figures'}, 'measure': form['measure'], 'rows': most}))
        q, = await self.screener2.allowed(p, [{**form['ask'], **({'figures': form['figures']} if form.get('figures') else {})}])
        q = {k: v for k, v in q.items() if k != 'figures'}
        if name == 'top_brokers':
            if not whole:
                raise p.refusal(AI)                         # up to 40 stocks with their brokers, until a plan says how many
            return named_brokers(await ask('POST', route, {'ask': q, 'top': top, 'rows': most}))
        if name == 'compare_groups':
            if not whole:
                raise p.refusal(AI)                         # its first stocks of every group are more than a plan's number of stocks, until a plan says how many
            if form.get('table'):                       # kinds of the question's own, or a limit on a row's figure: the one table tells it (screener-table src/said.ts ofKinds)
                return over_time(await ask('POST', TOOLS['measure_over_time'][-1], {'ask': form['ask'], 'table': form['table'], 'rows': most}))
            g = await ask('POST', route, {'ask': q, **{k: form[k] for k in ('by', 'figures', 'first', 'order') if form.get(k)}})
            return not_yet(given.get('as_of'), g) + in_groups(g, most)
        if name == 'test_condition':
            if not whole:
                raise p.refusal(AI)                         # a second or two of the engine a call, until a plan says how many
            return tested(await ask('POST', route, {'ask': q, **{k: numbered(v) for k, v in over.items()}}, timeout=TEST_S))
        if name == 'when_did_it_pass':
            return on_days(await ask('POST', route, {'stock': form['stock'], 'ask': q}), most)
        s = await ask('POST', route, q)
        newest = not_yet(given.get('as_of'), s)
        s['answer'] = rights.cut(p, s['answer'])
        shown = [r['t'] for r in ordered(s) if not r.get('near')][:most]
        more = await ask('POST', '/v1/figures', {'stocks': shown, 'of': form['figures'], **({'as_of': q['as_of']} if q.get('as_of') else {})}) if form.get('figures') and shown else {'of': [], 'rows': {}}
        s['dates'] = {**s['dates'], **({'candles': {**(s['dates'].get('candles') or {}), **more['candles']}} if more.get('candles') else {}), **({'flow': True} if more.get('flow') else {})}
        return newest + screened(s, most, names, more)
