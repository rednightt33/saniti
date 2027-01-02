"""EXEC-VISITOR-LIVE (the user 2027-01-02: "ini langsung di pasang ke live"): EDGE's pages for a visitor and for the Free plan. The page itself runs, as an account of the paid plan has it, with two differences:

- its document carries static/edge-visitor.js (and edge-visitor-<tab>.js) before its own script: what may be pressed (catalog/visitor_rules.json) and what asks (the shell's box, static/edge-gate.js), and how a closed name and a covered part look; the
  page's addresses are read from here instead of its own;
- what it reads is made here (app/visitor_views.py): the newest publication cut to what the page shows, and no name the page shows closed is in it (app/closed.py).

  GET  /api/v1/visitor/<tab>/index                the page's files as its own index names them
  GET  /api/v1/visitor/<tab>/<path>?sha=          a file (`file/<name>`) or another answer the page asks by a fixed address, gzip JSON
  GET  /api/v1/visitor/broker_pnl/stock/<code>, /api/v1/visitor/pattern_scan/candles, POST /api/v1/visitor/screener2/{screen,counts,why}: what follows a press, a stock by its other code
  GET  /api/v1/visitor/logo/<ticker>              the logo of a stock whose name is shown

Each is for who holds <tab>.example (the guest plan and the Free plan); a page's own routes still need <tab>.view. Everything is made once per publication, in a process that ends, before anyone asks (keep_ready), and answered from memory: a crowd of
visitors reads neither the database nor terminal-api. EDGE_VISITOR_VIEW=old turns it off: the pages of before come back (app/examples.py)."""
import asyncio
import gzip
import hashlib
import hmac
import json
import logging
import re
import time
from collections import OrderedDict
from datetime import date, timedelta
from pathlib import Path

from fastapi import Depends, Request
from fastapi.responses import JSONResponse, Response

from . import aside, pages as page_files, pnl_criteria, screener2_rights as rights, terminal_access
from .errors import failure_class
from .principal import guest_principal
from .screener2 import LIST, Screener2Error
from .watchlist import caps_of, limits as watchlist_limits

logger = logging.getLogger('edge_bff.visitor')

CATALOG = Path(__file__).resolve().parents[1] / 'catalog'
RULES = json.loads((CATALOG / 'visitor_rules.json').read_text(encoding='utf-8'))
ALERTS = json.loads((CATALOG / 'visitor_alerts.json').read_text(encoding='utf-8'))
GUEST, FREE = RULES['readers']['visitor'], RULES['readers']['account']      # the two readers by the names their rules stand under: no plan is named here (tests/test_plan_catalog.py)
LABELS = {'overview': 'Market Overview', 'sector': 'Sector Analysis', 'watchlist': 'Watchlist', 'radar': 'Radar', 'screener2': 'Screener', 'corp_actions': 'Corporate Actions', 'broker_pnl': 'Broker P&L', 'leaderboard': 'Leaderboard',
          'alerts': 'Alerts', 'pattern_scan': 'Pattern Scan'}
# the addresses each page reads at, and what stands in their place for a visitor
API = {tab: {f'/api/v1/{tab}/': f'/api/v1/visitor/{tab}/'} for tab in LABELS}
API['screener2'] = {'/api/screener2/v1/': '/api/v1/visitor/screener2/'}
API['pattern_scan'] = {'/api/pattern-scan/v1/': '/api/v1/visitor/pattern_scan/'}
API['alerts'] = {'/api/v1/alerts/': '/api/v1/visitor/alerts/', '/api/v1/alerts': '/api/v1/visitor/alerts/list', '/api/terminal/v1/state': '/api/v1/visitor/alerts/state'}
# the files a page's view is made of: whole names, and names that end in * (every one of them) or in + (the newest alone)
FILES = {
    'overview': ('overview-meta', 'overview-series', 'overview-day-+', 'overview-stocks'),
    'sector': ('sector-meta', 'sector-series', 'sector-day-+', 'sector-stocks-*'),
    'watchlist': ('watchlist-stocks',),
    'radar': ('radar-meta', 'radar-days', 'radar-board-+', 'radar-f-*'),
    'corp_actions': ('corp_actions-recent', 'corp_actions-older', 'corp_actions-events'),
    'broker_pnl': ('broker_pnl-meta', 'broker_pnl-returns', 'broker_pnl-stocks-3m', 'broker_pnl-sides-3m'),
    'leaderboard': ('leaderboard-day', 'leaderboard-investor', 'leaderboard-nonreg-recent', 'leaderboard-nonreg'),
}
OPENING = {'overview': 3, 'sector': 3, 'watchlist': 2, 'radar': 3, 'corp_actions': 1, 'broker_pnl': 3, 'leaderboard': 2, 'pattern_scan': 1, 'screener2': 3}       # its first answers, hinted with its document
CLOSED = {'radar', 'screener2', 'corp_actions', 'broker_pnl', 'pattern_scan'}          # no stock of theirs is named to a visitor
PAID_LISTS = {'lists': 20, 'tickers': 50}         # the room the window Add stocks counts against: the paid plan's (ACCESS_MATRIX.md)
PREPARE_SECONDS = 60
SCAN = (('15m', '1h', '4h', '1D'), 'strict')
STOCKS_KEPT, STOCKS_AT_ONCE = 48, 2         # Broker P&L: the stocks opened, kept as they were answered; how many are made at a time
LOGOS_KEPT = 1200
COUNTS_A_MINUTE = 240                       # every visitor's questions to the Screener's engine together
CODE = re.compile(r'[A-Z]{4}')
PATH = re.compile(r'[a-z0-9_-]{1,40}(?:/[a-z0-9_-]{1,64}){0,2}')
TEXT = {
    'NOT_READY': 'This page is being prepared. Try again in a minute.',
    'NOT_FOUND': 'This page has no such file. Read its index for the files it has.',
    'REPLACED': 'This page was made again. Read its index again and ask for the file with its new sha.',
    'INVALID': 'The stock is not one of this page. Ask with a code the page shows.',
    'BUSY': 'Many people are asking at once. Try again in a minute.',
}


def refused(code, status, details=None, headers=None):
    return JSONResponse(status_code=status, content={'error': {'code': f'VISITOR_{code}', 'message': TEXT[code], 'details': details or {}}}, headers=headers)


def chosen(names, wanted):
    """The names of an index a page's view is made of (FILES)."""
    out = []
    for w in wanted:
        if w[-1] in '*+':
            found = sorted(n for n in names if n.startswith(w[:-1]))
            out += found if w[-1] == '*' else found[-1:]
        elif w in names:
            out.append(w)
    return out


class NotReady(Exception):
    """The page cannot be made now: `args[0]` is a fixed word, logged."""


# a reader who holds nothing, for the Screener's list (app/screener2_rights.py view_of): what is held back is left out, the rest by its public face
NOBODY = guest_principal({'plan_key': GUEST, 'grants': {}}, '')


class Visitor:
    def __init__(self, settings, examples, families, overview, screener2, scans, broker_pnl):
        """`families`: {tab: its PageFiles}; `overview`: the Market Overview's (the Leaderboard reads it too)."""
        self.settings, self.examples, self.families, self.overview = settings, examples, families, overview
        self.screener2, self.scans, self.pnl = screener2, scans, broker_pnl
        self.owner = None                             # () -> the site's owner's principal (a blocking call), by routes
        self.auth = None
        self.made = {}                                # {(tab, reader): (key, {index, answers, real, closed})}
        self.locks = {tab: asyncio.Lock() for tab in LABELS}
        self.why = {}                                 # {tab: why it was not ready last time}
        self.stocks, self.logos = OrderedDict(), OrderedDict()
        self.making = asyncio.Semaphore(STOCKS_AT_ONCE)
        self.asked = [0.0, 0]                         # (the minute, how many questions in it)

    @property
    def on(self):
        return self.settings.multiuser and self.settings.visitor_view

    # ---- what a page is made of ------------------------------------------------------------------------------------
    async def files(self, p, family, wanted):
        """({name: gzip bytes}, the index, [(name, sha256)]) of a family's files named by `wanted`."""
        sent = terminal_access.headers(self.settings, p)
        index = await family.index(p, sent)
        if index is None:
            raise NotReady('index_unreadable')
        names = chosen(index['files'], wanted)
        if not names:
            raise NotReady('no_files')
        return index, [(n, index['files'][n].get('sha256')) for n in names]

    async def read(self, p, family, index, named):
        sent, out = terminal_access.headers(self.settings, p), {}
        for name, sha in named:
            body, failed = await family.body_of(p, sent, name, sha, index['files'][name])
            if failed is not None:
                raise NotReady('file_unreadable')
            out[name] = body
        return out

    def seed(self, tab, key):
        return hmac.new(self.settings.session_secret.encode(), f'visitor|{tab}|{key}'.encode(), hashlib.sha256).digest()

    async def parts(self, tab, reader, p):
        """(what the view depends on, a call that gives (its documents as bytes, its day, when it was published))."""
        if tab in FILES:
            family = self.families[tab]
            index, named = await self.files(p, family, FILES[tab])
            if 'corp_actions-recent' in dict(named):
                named = [x for x in named if x[0] != 'corp_actions-events']
            more = []
            if tab == 'leaderboard':
                more = await self.files(p, self.overview, ('overview-meta', 'overview-series', 'overview-stocks'))
            if tab == 'watchlist':
                example = await self.examples.sources['watchlist'].current(p)
                if example['index'] is None:
                    raise NotReady('list_unreadable')
                more = [None, [(k, v['sha256']) for k, v in example['index']['files'].items()]]

            async def read():
                docs = await self.read(p, family, index, named)
                if tab == 'leaderboard':
                    docs.update(await self.read(p, self.overview, *more))
                if tab == 'watchlist':
                    docs.update({'example-stocks': example['bodies']['watchlist-stocks'][1], 'example-lists': json.dumps({**json.loads(gzip.decompress(example['bodies']['watchlist-lists'][1])), 'limits': watchlist_limits({**caps_of(), **PAID_LISTS})}).encode()})
                if tab == 'broker_pnl':
                    c = pnl_criteria.CURRENT
                    docs['criteria'] = json.dumps({'figures': c.figures, 'criteria': c.entries()}).encode()
                day = index.get('as_of') or max(str(index['files'][n].get('as_of') or '') for n, _ in named)
                return docs, day, index.get('finished_at')
            return (named, more[1] if more else ()), read
        if tab == 'pattern_scan':
            rows = await self.scans.stored_parts(SCAN[0], SCAN[1])
            if not rows:
                raise NotReady('no_scan')
            codes = {t for (tf, prof), held in self.scans.candles.held.items() if prof == SCAN[1] for t in held[2]}

            async def read():
                parts = {tf: {'kind': 'stored', 'id': r['result_id']} for tf, r in rows.items()}
                facts = {tf: {'data_version': r['data_version'], 'finished_at': r['finished_at'].isoformat().replace('+00:00', 'Z'), 'fresh': True} for tf, r in rows.items()}
                gz, _ = await self.scans.merged(SCAN[1], parts, 'visitor', {'stored': facts})
                day = max(str(r['as_of'])[:10] for r in rows.values())
                return {'stored': gz, 'tickers': json.dumps(sorted(codes)).encode()}, day, max(r['finished_at'] for r in rows.values()).isoformat()
            return ([r['result_id'] for r in rows.values()], len(codes)), read
        if tab == 'screener2':
            s = self.screener2
            if not s.settings.screener_table_url:
                raise NotReady('no_service')
            meta = await s.data(LIST, 'GET', '/v1/meta?liquid=0')

            async def read():
                cat = rights.view_of(NOBODY, await s.data(LIST, 'GET', '/v1/catalog'))
                screens = {}
                for x in cat['presets']:
                    ask = rights.preset_ask(cat, x['id'])
                    if ask is not None:
                        screens[x['id']] = await s.data(LIST, 'POST', '/v1/screen', ask)
                seen = lambda d: json.dumps(d).encode()
                return {'catalog': seen(cat), 'meta': seen(rights.meta_of(meta, cat)), 'screens': seen(screens)}, meta.get('price'), meta.get('published')
            return (meta.get('table'), meta.get('catalog')), read
        raise NotReady('no_view')

    def alerts(self):
        """Made-up alerts around the newest market day: nobody's, and nothing watches them (the shell's note says so)."""
        at = self.made.get(('overview', FREE)) or self.made.get(('sector', FREE))
        if at is None:
            raise NotReady('no_day')
        day, back = date.fromisoformat(at[1]['index']['as_of']), lambda d, n: d - timedelta(days=n)
        before = back(day, {0: 3, 6: 2}.get(day.weekday(), 1))
        text = json.dumps(ALERTS).replace('{day}', day.isoformat()).replace('{before}', before.isoformat()).replace('{start}', back(day, 14).isoformat())
        answers = {}
        for k, v in json.loads(text).items():
            body = gzip.compress(json.dumps(v, separators=(',', ':')).encode(), mtime=0)
            answers[k] = (hashlib.sha256(body).hexdigest(), body)
        return {'index': {'finished_at': None, 'as_of': day.isoformat(), 'files': {}}, 'answers': answers, 'real': {}}

    async def current(self, tab, reader):
        """The page as it is now; made when its publication is a newer one. The last one stays while a newer cannot be made."""
        p = await asyncio.to_thread(self.owner)
        if tab == 'overview' and reader == GUEST:                         # one day and its 1D alone, as app/examples.py cuts it
            kept = await self.examples.sources['overview'].current(p)
            if kept['index'] is None:
                raise NotReady('no_files')
            return {'index': kept['index'], 'answers': {f'file/{n}': b for n, b in kept['bodies'].items()}, 'real': {}}
        slot = (tab, FREE)                                                # one view for both: what may be pressed is what differs
        if tab == 'alerts':
            return self.alerts()
        key, read = await self.parts(tab, reader, p)
        key = json.dumps(key, default=str)
        held = self.made.get(slot)
        if held is not None and held[0] == key:
            return held[1]
        async with self.locks[tab]:
            held = self.made.get(slot)
            if held is not None and held[0] == key:
                return held[1]
            docs, day, finished = await read()
            got, bodies = await aside.run('make', {'tab': tab, 'reader': reader, 'seed': self.seed(tab, key).hex(), 'names': list(docs)}, list(docs.values()), module='app.visitor_views')
            files, answers = {}, {}
            for (path, sha, rows), body in zip(got['answers'], bodies):
                answers[path] = (sha, body)
                if path.startswith('file/'):
                    files[path[5:]] = {'sha256': sha, 'bytes': len(body), 'rows': rows, 'as_of': day}
            view = {'index': {'finished_at': finished, 'as_of': day, 'files': files}, 'answers': answers, 'real': got['real'], 'brokers': got['brokers']}
            if tab == 'leaderboard':
                over = {path.split('/')[-1]: {'sha256': sha, 'bytes': len(answers[path][1]), 'rows': rows, 'as_of': day} for path, sha, rows in got['answers'] if path.startswith('overview/file/')}
                body = gzip.compress(json.dumps({'finished_at': finished, 'as_of': day, 'files': over}).encode(), mtime=0)
                answers['overview/index'] = (hashlib.sha256(body).hexdigest(), body)
            if tab == 'broker_pnl':
                self.stocks.clear()
            self.made[slot] = (key, view)
            return view

    def held(self, tab, visitor):
        """The addresses of the page's first answers as this process holds them ([] before they are made), for its document's hints."""
        if tab == 'overview' and visitor:
            now = self.examples.sources['overview'].held() if 'overview' in self.examples.sources else None
            return [f'/api/v1/visitor/overview/file/{n}?sha={f["sha256"]}' for n, f in (((now or {}).get('index') or {}).get('files') or {}).items()]
        now = self.made.get((tab, FREE))
        files = now[1]['index']['files'] if now is not None else {}
        return [f'/api/v1/visitor/{tab}/file/{n}?sha={f["sha256"]}' for n, f in list(files.items())[:OPENING.get(tab, 0)]]

    async def keep_ready(self):
        """Every page made from a new publication before anyone asks for it, one after another."""
        await asyncio.sleep(page_files.WARM_DELAY_S)
        while True:
            for tab in LABELS:
                try:
                    await self.current(tab, FREE)
                    why = None
                except NotReady as e:
                    why = e.args[0]
                except Exception as e:  # noqa: BLE001 - the class only; asked again at the next turn
                    why = failure_class(e)
                if why != self.why.get(tab, ''):
                    self.why[tab] = why
                    logger.info(json.dumps({'event': 'visitor_page_ready' if why is None else 'visitor_page_not_ready', 'tab': tab, **({'why': why} if why else {})}))
            await asyncio.sleep(PREPARE_SECONDS)

    # ---- its document ----------------------------------------------------------------------------------------------
    def head(self, tab, visitor, script):
        """What the page's document carries for this reader: what may be pressed, and the scripts that hold it (`script(name)`: a static script's tag, '' where there is none)."""
        who = GUEST if visitor else FREE
        rules = RULES[who].get(tab)
        if rules is None:
            return None
        about = {'tab': tab, 'name': LABELS.get(tab, 'Terminal'), 'who': who, 'rules': rules, 'api': API.get(tab, {}), 'closed': tab in CLOSED}
        made = self.made.get((tab, FREE))
        if tab not in CLOSED or made is not None:                # else the page asks for them before its first answer (/codes)
            about['codes'] = sorted(made[1]['real']) if tab in CLOSED else []
        about = json.dumps(about, separators=(',', ':')).replace('<', '\\u003c')
        return f'<script type="application/json" id="edge-visitor">{about}</script>{script("edge-visitor")}{script("edge-visitor-" + tab.replace("_", "-"))}'

    # ---- its answers -----------------------------------------------------------------------------------------------
    def room(self):
        """Whether the Screener's engine may be asked once more this minute."""
        now = time.monotonic()
        if now - self.asked[0] >= 60:
            self.asked = [now, 0]
        self.asked[1] += 1
        return self.asked[1] <= COUNTS_A_MINUTE

    async def stock(self, view, code):
        """Broker P&L's one stock by its other code, no broker named (app/broker_pnl.py stock_doc)."""
        t = view['real'].get(code)
        if t is None:
            return refused('INVALID', 404)
        if code not in self.stocks:
            async with self.making:
                if code not in self.stocks:
                    p = await asyncio.to_thread(self.owner)
                    answer = await self.pnl.stock(self.auth, p, t)
                    if answer.status_code != 200:
                        return refused('NOT_READY', 503)
                    self.stocks[code] = await asyncio.to_thread(self.shut_stock, view, answer.body, code)
                    while len(self.stocks) > STOCKS_KEPT:
                        self.stocks.popitem(last=False)
        self.stocks.move_to_end(code)
        return Response(self.stocks[code], media_type='application/json', headers={'Content-Encoding': 'gzip', 'Cache-Control': 'private, no-store'})

    def shut_stock(self, view, body, code):
        d, names = json.loads(gzip.decompress(body)), view['brokers']
        b = d.get('broker') or {}
        if isinstance(b.get('b'), list):
            d['broker'] = {**b, 'b': [names.get(x, 'ZZ') for x in b['b']]}
        d['ticker'] = code
        return gzip.compress(json.dumps(d, separators=(',', ':')).encode(), 6, mtime=0)

    async def candles(self, view, request):
        """Pattern Scan's candles of the stocks asked by their other codes."""
        asked, back = {}, {}
        for tf, value in request.query_params.multi_items():
            if tf in SCAN[0] and tf not in asked:
                codes = [c for c in dict.fromkeys(value.split(',')) if c in view['real']][:60]
                asked[tf] = [view['real'][c] for c in codes]
                back.update({view['real'][c]: c for c in codes})
        if any((tf, SCAN[1]) not in self.scans.candles.held for tf in asked):
            self.scans.candles.soon()
        body = json.loads(await asyncio.to_thread(self.scans.candles.body, SCAN[1], asked))
        body['candles'] = {tf: {back[t]: v for t, v in by.items()} for tf, by in body['candles'].items()}
        return Response(gzip.compress(json.dumps(body, separators=(',', ':')).encode(), 5), media_type='application/json', headers={'Content-Encoding': 'gzip', 'Cache-Control': 'private, no-store'})

    async def screen(self, view, path, request):
        """The Screener: a ready-made screen as it was made; how many stocks pass a screen being built, no stock named; why a stock of a ready-made screen passed."""
        try:
            body = json.loads(await request.body())
        except ValueError:
            return refused('INVALID', 400)
        screens = view.setdefault('screens', json.loads(gzip.decompress(view['answers']['screens'][1])))
        same = lambda ask: next((a for k, a in screens.items() if self.same_screen(view, k, ask)), None)
        if path == 'screen':
            found = same(body)
            return JSONResponse(found, headers={'Cache-Control': 'private, no-store'}) if found is not None else refused('NOT_FOUND', 403)
        if path == 'why':
            found = same((body or {}).get('ask'))
            row = next((r for r in (found or {}).get('rows', []) if r['t'] == (body or {}).get('ticker')), None)
            return JSONResponse(row, headers={'Cache-Control': 'private, no-store'})
        if not isinstance(body, list) or len(body) > 40:
            return refused('INVALID', 400)
        if not self.room():
            return refused('BUSY', 429, headers={'Retry-After': '60'})
        try:
            return JSONResponse(await self.screener2.data(LIST, 'POST', '/v1/counts', body), headers={'Cache-Control': 'private, no-store'})
        except Screener2Error as e:
            return JSONResponse(status_code=e.status, content={'error': e.error}, headers=e.headers)

    def same_screen(self, view, preset, ask):
        """Whether `ask` is the ready-made screen `preset` as the page writes it."""
        cat = view.setdefault('catalog', json.loads(gzip.decompress(view['answers']['catalog'][1])))
        by_id = view.setdefault('by_id', {i['id']: i for i in cat['indicators']})
        try:
            return isinstance(ask, dict) and rights.plain_ask(by_id, ask) == rights.plain_ask(by_id, rights.preset_ask(cat, preset))
        except (ValueError, KeyError, TypeError):
            return False

    async def logo(self, ticker):
        if not CODE.fullmatch(ticker):
            return refused('INVALID', 404)
        if ticker not in self.logos:
            p = await asyncio.to_thread(self.owner)
            r = await self.overview.terminal(terminal_access.headers(self.settings, p), 'GET', f'logo/{ticker}')
            if r.status_code not in (200, 404):                 # a failure of the moment is asked again, a stock without a logo is not
                return refused('NOT_READY', 503)
            self.logos[ticker] = (r.content, r.headers.get('content-type', 'image/png')) if r.status_code == 200 and len(r.content) < 200_000 else None
            while len(self.logos) > LOGOS_KEPT:
                self.logos.popitem(last=False)
        found = self.logos[ticker]
        return Response(found[0], media_type=found[1], headers={'Cache-Control': 'public, max-age=86400'}) if found else refused('NOT_FOUND', 404)

    def routes(self, app, auth):
        self.auth, self.owner = auth, lambda: auth.owner_principal(auth.configured_owner())

        def tab_routes(tab):
            read, write = auth.need(f'{tab}.example', guests=True), auth.need(f'{tab}.example', write=True, guests=True)

            async def view_of(p):
                if not self.on:
                    raise NotReady('switched_off')
                return await self.current(tab, GUEST if p.guest else FREE)

            async def answered(p, f):
                try:
                    return await f(await view_of(p))
                except NotReady:
                    return refused('NOT_READY', 503, {'tab': tab})
                except Exception as e:  # noqa: BLE001 - the class only; a driver's error may carry connection details
                    logger.warning(json.dumps({'event': 'visitor_answer_failed', 'tab': tab, 'error': failure_class(e)}))
                    return refused('NOT_READY', 503, {'tab': tab})

            async def get(path: str, request: Request, sha: str = '', p=Depends(read)):
                async def f(view):
                    if path == 'index':
                        return JSONResponse(view['index'], headers={'Cache-Control': 'private, no-cache'})
                    if path == 'codes':
                        return JSONResponse(sorted(view['real']) if tab in CLOSED else [], headers={'Cache-Control': 'private, no-cache'})
                    if tab == 'broker_pnl' and path.startswith('stock/'):
                        return await self.stock(view, path[6:])
                    if tab == 'pattern_scan' and path == 'candles':
                        return await self.candles(view, request)
                    found = view['answers'].get(path) if PATH.fullmatch(path) else None
                    if found is None:
                        return refused('NOT_FOUND', 404)
                    if sha and sha != found[0]:
                        return refused('REPLACED', 409, {'sha256': found[0]})
                    tag = {'ETag': f'"{found[0][:32]}"', 'Cache-Control': 'private, no-cache'}
                    if request.headers.get('if-none-match') == tag['ETag']:
                        return Response(status_code=304, headers=tag)
                    return Response(found[1], media_type='application/json', headers={**tag, 'Content-Encoding': 'gzip'})
                return await answered(p, f)

            async def post(path: str, request: Request, p=Depends(write)):
                return await answered(p, lambda view: self.screen(view, path, request) if path in ('screen', 'counts', 'why') else asyncio.sleep(0, refused('NOT_FOUND', 404)))

            app.get(f'/api/v1/visitor/{tab}/{{path:path}}', name=f'{tab}_visitor')(get)
            if tab == 'screener2':
                app.post(f'/api/v1/visitor/{tab}/{{path:path}}', name=f'{tab}_visitor_ask')(post)
        for tab in LABELS:
            tab_routes(tab)

        @app.get('/api/v1/visitor/logo/{ticker}')
        async def visitor_logo(ticker: str, p=Depends(auth.need('overview.example', guests=True))):
            return await self.logo(ticker)
