"""EDGE Terminal drawings on the EDGE account (EXEC-DRAW-PANES, user 2026-11-07: "semua gambar harus di simpan di akun
EDGE, sama seperti trading view"; "3 jalankan dulu").

The trend lines, rays, brush strokes and texts the signed-in owner draws, one set per ticker and place
(edge_bff.terminal_drawings, migration 20261107_001): 'chart' (the price chart), 'flow' (the Flow Timeline) or 'pane_' and
an indicator pane's 16 hexadecimal digits. edge-bff stores the drawing library's list as the page sent it: it checks the
shape (a list of objects) and the size, never the meaning.

EXEC-REFINE-17DEC RF36 (the user 2026-12-19, UD500: "A Gambar per layout"; migration 20261219_020, app/drawing_sets.py):
the drawings follow the layout open in the Terminal. Every route takes `layout` (the open layout's id; it needs
terminal.layouts as well): its sets are the layout's own, and a layout saved before RF36 (one that inherits) also shows the
per-ticker sets it holds none of its own for (`inherited` true); its first save or removal of such a set writes its own row
(an empty list for a removal, so the per-ticker set does not come back). Without `layout`, the per-ticker sets, as before
(the page with no layout open, and the live site's older page).

Routes (session; writes also with the CSRF header, as /api/v1/terminal/layouts):
  GET    /api/v1/terminal/drawings?ticker=BBRI[&layout=lay_…]   {sets: [{ticker, set_id, drawings, revision, updated_at,
                                                                 layout_id, inherited}], limits}
  PUT    /api/v1/terminal/drawings/{ticker}/{set_id}[?layout=…] {drawings, revision?}: create (no revision) or replace (the
                                                                 revision it was read with, an inherited set's too)
  DELETE /api/v1/terminal/drawings/{ticker}/{set_id}[?layout=…]
Errors: {"error": {code, field?, message, details?}} (the layouts' shape and handler): 422 INVALID_INPUT by field /
LIMIT_EXCEEDED (SET_BYTES per set; drawing_sets.ROWS_HARD sets stored), 403 LIMIT_REACHED (the plan's places cap, at most
SET_LIMIT; errors.plan_cap) / CAPABILITY_REQUIRED (a layout without terminal.layouts), 404 NOT_FOUND (field layout: no such
layout), 409 REVISION_CONFLICT, 503 DRAWINGS_NOT_READY (migration not applied; with a layout, 20261219_020). A body over
131,072 bytes is refused before the route (main.py, 413).
"""
import asyncio
from contextlib import contextmanager
import json
import re

import psycopg
from fastapi import Depends, Request, Response
from fastapi.encoders import jsonable_encoder
from fastapi.responses import JSONResponse
from psycopg.types.json import Jsonb

from . import drawing_sets as S
from .drawing_sets import SCHEMA_VERSION
from .errors import plan_cap
from .layouts import LAYOUT_ID, LayoutError, invalid, storable
from .principal import Principal
from .terminal_access import ASSET, ASSETS, DATASET, INSTRUMENT
from .alerts import delete_orphans

# the code of the instrument a set of drawings belongs to: an IDX code or an asset's CLASS:CODE (EXEC-CRYPTO-PAGES T2;
# catalog/instrument_codes.json, terminal_access.INSTRUMENT; the tables' check: migrations 20261107_001, 20261225_031)
TICKER = re.compile(INSTRUMENT)
ASSETS_KEY = f'{DATASET}:{ASSETS}'
SET_ID = re.compile(r'chart|flow|pane_[0-9a-f]{16}')     # migration 20261107_001; terminal src/data/drawingsApi.ts
SET_BYTES = 100000                                        # migration 20261107_001 (octet_length(drawings::text))
SET_LIMIT = 5000                                          # places per owner (tickers x places; HARD of the plan's cap)
CAPABILITY, LIMIT_KEY = 'terminal.drawings', 'terminal.drawings_max'   # EXEC-MU-ACCOUNTS Phase 3a (CONTRACT.md 8b)
LAYOUTS = 'terminal.layouts'                              # RF36: a layout's drawings are a part of the layout
DEPTH = 10
RETRY_SECONDS = 30
FIELDS = ('ticker', 'set_id', 'drawings', 'schema_version', 'revision', 'created_at', 'updated_at')
MESSAGES = {
    'INVALID_INPUT': 'The request is not a valid drawings request.',
    'NOT_FOUND': 'No such set of drawings.',
    'REVISION_CONFLICT': 'These drawings changed since they were read (another tab or device saved them): read them again.',
    'LIMIT_EXCEEDED': 'A limit was reached.',
    'DRAWINGS_NOT_READY': 'Saved drawings are not available yet on this server. Try again in a few minutes; your chart is unchanged.',
}


def failure(code, status, field=None, message=None, details=None, headers=None):
    return LayoutError(status, {'code': code, **({'field': field} if field else {}), 'message': message or MESSAGES[code],
                                **({'details': details} if details else {})}, headers)


def too_large(size=None):
    return failure('LIMIT_EXCEEDED', 422, 'drawings', f'The drawings of one place are at most {SET_BYTES:,} bytes: remove a few, '
                   'or a long brush stroke, and they save again.',
                   {'limit': 'set_bytes', 'allowed': SET_BYTES, **({'needed': size} if size else {})})


def checked_tree(value, depth=0):
    """Every text can be stored (no NUL, no unpaired surrogate); at most DEPTH levels deep"""
    if depth > DEPTH:
        raise invalid('drawings', f'drawings are at most {DEPTH} levels deep')
    if isinstance(value, str):
        storable('drawings', value)
    elif isinstance(value, dict):
        for k, v in value.items():
            storable('drawings', k)
            checked_tree(v, depth + 1)
    elif isinstance(value, list):
        for v in value:
            checked_tree(v, depth + 1)


def checked_drawings(drawings):
    """The drawing library's list: a list of objects, within the size"""
    if not isinstance(drawings, list) or not all(isinstance(d, dict) for d in drawings):
        raise invalid('drawings', 'drawings is a list of drawing objects')
    checked_tree(drawings)
    size = len(json.dumps(drawings, ensure_ascii=False, separators=(', ', ': ')).encode())
    if size > SET_BYTES:
        raise too_large(size)
    return drawings


def set_of(row, layout_id=None):
    """a set as the routes answer it: where it is kept (layout_id, None for the per-ticker set) and whether a layout shows
    it from the per-ticker sets (inherited)"""
    return jsonable_encoder({k: row[k] for k in FIELDS} | {'layout_id': row.get('layout_id', layout_id), 'inherited': bool(row.get('inherited'))})


def layout_gone():
    return failure('NOT_FOUND', 404, 'layout', 'That layout no longer exists (it was deleted on another device or tab): open '
                   'another layout, or save this chart as a layout, and draw again.')


class DrawingStore:
    """edge_bff.terminal_drawings (the per-ticker sets) and edge_bff.terminal_layout_drawings (a layout's own sets, RF36);
    every statement names the owner. A missing table is 503 DRAWINGS_NOT_READY."""

    def __init__(self, store):
        self.store = store

    @contextmanager
    def connect(self):
        try:
            with self.store.connect() as c:
                yield c
        except psycopg.errors.UndefinedTable as e:
            raise failure('DRAWINGS_NOT_READY', 503, headers={'Retry-After': str(RETRY_SECONDS)}) from e

    @staticmethod
    def _layouts_ready(c):
        if not S.ready(c):                                # a layout's drawings wait for migration 20261219_020
            raise failure('DRAWINGS_NOT_READY', 503, headers={'Retry-After': str(RETRY_SECONDS)})

    def list(self, owner, ticker, layout=None):
        with self.connect() as c:
            if layout is None:
                return c.execute(f'''SELECT {", ".join(FIELDS)} FROM edge_bff.terminal_drawings WHERE owner_key=%s AND ticker=%s
                    ORDER BY set_id''', (owner, ticker)).fetchall()
            self._layouts_ready(c)
            rows = S.layout_sets(c, owner, ticker, layout)
        if rows is None:
            raise layout_gone()
        return rows

    @staticmethod
    def _room(c, owner, ticker, set_id, limit, ready):
        """A new set may be stored: a place new to the owner counts against the plan's places (terminal.drawings_max, each
        place once whatever the layouts that hold it, drawing_sets), every new set against drawing_sets.ROWS_HARD. Before
        migration 20261219_020 the per-ticker sets are the places, as before."""
        if not ready:
            held = c.execute('SELECT count(*) AS n FROM edge_bff.terminal_drawings WHERE owner_key=%s', (owner,)).fetchone()['n']
            if held >= limit:
                code, status, message, details = plan_cap(LIMIT_KEY, limit, held + 1)    # re-check R2-39
                raise failure(code, status, message=message, details=details)
            return
        if not S.place_held(c, owner, ticker, set_id):
            held = S.places_held(c, owner)
            if held >= limit:
                code, status, message, details = plan_cap(LIMIT_KEY, limit, held + 1)
                raise failure(code, status, message=message, details=details)
        rows = S.rows_held(c, owner)
        if rows >= S.ROWS_HARD:
            raise S.too_many_sets(rows + 1)

    def put(self, owner, ticker, set_id, drawings, revision, limit=SET_LIMIT, layout=None):
        with self.connect() as c:
            c.execute('SELECT pg_advisory_xact_lock(hashtextextended(%s,0))', ('drawings:' + owner,))
            ready = S.ready(c)
            try:
                if layout is not None:
                    self._layouts_ready(c)
                    return self._put_layout(c, owner, ticker, set_id, drawings, revision, limit, layout)
                row = c.execute('''SELECT revision FROM edge_bff.terminal_drawings WHERE owner_key=%s AND ticker=%s AND set_id=%s
                    FOR UPDATE''', (owner, ticker, set_id)).fetchone()
                if revision is None:
                    if row:
                        raise failure('REVISION_CONFLICT', 409, details={'revision': row['revision']})
                    self._room(c, owner, ticker, set_id, limit, ready)
                    return c.execute('''INSERT INTO edge_bff.terminal_drawings(owner_key,ticker,set_id,drawings,schema_version)
                        VALUES (%s,%s,%s,%s,%s) RETURNING *''', (owner, ticker, set_id, Jsonb(drawings), SCHEMA_VERSION)).fetchone(), True
                if not row:
                    raise failure('NOT_FOUND', 404)
                if row['revision'] != revision:
                    raise failure('REVISION_CONFLICT', 409, 'revision', details={'revision': row['revision']})
                saved = c.execute('''UPDATE edge_bff.terminal_drawings SET drawings=%s,schema_version=%s,revision=revision+1,
                        updated_at=now() WHERE owner_key=%s AND ticker=%s AND set_id=%s RETURNING *''',
                        (Jsonb(drawings), SCHEMA_VERSION, owner, ticker, set_id)).fetchone()
                # EXEC-TERMINAL-ALERTS decision 5: the alerts of a drawing this save no longer holds go with it
                delete_orphans(c, owner, ticker, set_id, drawings)
                return saved, False
            except psycopg.errors.CheckViolation as e:
                if e.diag.constraint_name in ('terminal_drawings_size', 'terminal_layout_drawings_size'):
                    raise too_large() from e
                raise

    def _put_layout(self, c, owner, ticker, set_id, drawings, revision, limit, layout):
        """RF36: a set of the open layout. Its own row is replaced as a per-ticker set is; a set it inherits (an older
        layout) is replaced by its first own row (drawing_sets.take), read with the inherited set's revision; else a new set."""
        inherits = S.layout_inherits(c, owner, layout, lock=True)
        if inherits is None:
            raise layout_gone()
        own = S.own_row(c, owner, layout, ticker, set_id, lock=True)
        if own is None:
            shown = S.ticker_row(c, owner, ticker, set_id, lock=True) if inherits else None
            if shown is not None:                         # the layout shows the per-ticker set: a replace of it
                if revision != shown['revision']:
                    raise failure('REVISION_CONFLICT', 409, 'revision' if revision is not None else None,
                                  details={'revision': shown['revision']})
                saved = S.take(c, owner, layout, ticker, set_id, shown, drawings)
                delete_orphans(c, owner, ticker, set_id, drawings, layout)
                return {**saved, 'layout_id': layout}, False
            if revision is not None:
                raise failure('NOT_FOUND', 404)
            self._room(c, owner, ticker, set_id, limit, True)
            return {**c.execute('''INSERT INTO edge_bff.terminal_layout_drawings(owner_key,layout_id,ticker,set_id,drawings,schema_version)
                VALUES (%s,%s,%s,%s,%s,%s) RETURNING *''', (owner, layout, ticker, set_id, Jsonb(drawings), SCHEMA_VERSION)).fetchone()}, True
        if revision is None:
            raise failure('REVISION_CONFLICT', 409, details={'revision': own['revision']})
        if own['revision'] != revision:
            raise failure('REVISION_CONFLICT', 409, 'revision', details={'revision': own['revision']})
        saved = c.execute('''UPDATE edge_bff.terminal_layout_drawings SET drawings=%s,schema_version=%s,revision=revision+1,
                updated_at=now() WHERE owner_key=%s AND layout_id=%s AND ticker=%s AND set_id=%s RETURNING *''',
                (Jsonb(drawings), SCHEMA_VERSION, owner, layout, ticker, set_id)).fetchone()
        delete_orphans(c, owner, ticker, set_id, drawings, layout)
        return saved, False

    def delete(self, owner, ticker, set_id, layout=None):
        with self.connect() as c:
            if layout is None:
                gone = c.execute('DELETE FROM edge_bff.terminal_drawings WHERE owner_key=%s AND ticker=%s AND set_id=%s',
                                 (owner, ticker, set_id)).rowcount
                if gone:
                    delete_orphans(c, owner, ticker, set_id, [])     # EXEC-TERMINAL-ALERTS decision 5
            else:
                self._layouts_ready(c)
                c.execute('SELECT pg_advisory_xact_lock(hashtextextended(%s,0))', ('drawings:' + owner,))
                inherits = S.layout_inherits(c, owner, layout, lock=True)
                if inherits is None:
                    raise layout_gone()
                own = S.own_row(c, owner, layout, ticker, set_id, lock=True)
                shown = S.ticker_row(c, owner, ticker, set_id, lock=True) if inherits else None
                # an inheriting layout keeps an empty set where the per-ticker set would show through again
                if own is not None and shown is not None:
                    c.execute('''UPDATE edge_bff.terminal_layout_drawings SET drawings='[]', revision=revision+1, updated_at=now()
                        WHERE owner_key=%s AND layout_id=%s AND ticker=%s AND set_id=%s''', (owner, layout, ticker, set_id))
                elif own is not None:
                    c.execute('DELETE FROM edge_bff.terminal_layout_drawings WHERE owner_key=%s AND layout_id=%s AND ticker=%s AND set_id=%s',
                              (owner, layout, ticker, set_id))
                elif shown is not None:
                    S.take(c, owner, layout, ticker, set_id, shown, [])
                gone = own is not None or shown is not None
                if gone:
                    delete_orphans(c, owner, ticker, set_id, [], layout)
        if not gone:
            raise failure('NOT_FOUND', 404)


class Drawings:
    def __init__(self, settings, store):
        self.settings, self.store = settings, DrawingStore(store)

    @staticmethod
    def ticker(ticker, p=None):
        """The instrument's code, checked. An asset's (CLASS:CODE) only for a principal holding the asset shelf
        (terminal.dataset:assets, lab: on the live site nobody keeps drawings of an instrument nobody can open)."""
        if not isinstance(ticker, str) or not TICKER.fullmatch(ticker):
            raise invalid('ticker', 'ticker is 1 to 12 capital letters or digits, or an asset code such as CRYPTO:BTC')
        if p is not None and ASSET.fullmatch(ticker) and not p.can(ASSETS_KEY):
            raise p.refusal(ASSETS_KEY)
        return ticker

    @staticmethod
    def set_id(set_id):
        if not SET_ID.fullmatch(set_id):
            raise invalid('set_id', 'set_id is chart, flow, or pane_ followed by 16 lowercase hexadecimal digits')
        return set_id

    @staticmethod
    def layout(layout, p):
        """RF36: the open layout whose drawings are meant (None: the per-ticker sets); a layout's drawings are a part of the
        layout, so terminal.layouts is needed too (the page names none without it)"""
        if not layout:
            return None
        if not LAYOUT_ID.fullmatch(layout):
            raise invalid('layout', 'layout is the open layout\'s id, lay_ followed by 32 lowercase hexadecimal digits, or absent for the drawings kept without a layout')
        if not p.can(LAYOUTS):
            raise p.refusal(LAYOUTS)
        return layout

    def routes(self, app, auth):
        store = self.store      # LayoutError answers through the layouts' handler
        # EXEC-MU-ACCOUNTS Phase 3a (CONTRACT.md 8b, D5): every route needs terminal.drawings; the cap is the plan's
        # terminal.drawings_max, at most SET_LIMIT
        reader, writer = auth.need(CAPABILITY), auth.need(CAPABILITY, write=True)
        auth.ceiling(LIMIT_KEY, SET_LIMIT)             # the session's access.limits reports the applied cap (R1-29)

        @app.get('/api/v1/terminal/drawings')
        async def drawings(ticker: str = '', layout: str = '', p: Principal = Depends(reader)):
            lay = self.layout(layout, p)
            rows = await asyncio.to_thread(store.list, p.owner_key, self.ticker(ticker, p), lay)
            return JSONResponse({'sets': [set_of(r, lay) for r in rows], 'limits': {'set_bytes': SET_BYTES, 'sets': p.capped(LIMIT_KEY, SET_LIMIT)}})

        @app.put('/api/v1/terminal/drawings/{ticker}/{set_id}')
        async def put_drawings(ticker: str, set_id: str, request: Request, layout: str = '', p: Principal = Depends(writer)):
            lay = self.layout(layout, p)
            try:
                body = json.loads(await request.body() or b'null')
            except (ValueError, RecursionError):
                raise invalid(None, 'The body is not JSON drawings can carry.')
            if not isinstance(body, dict):
                raise invalid(None, 'The body is a JSON object.')
            unknown = set(body) - {'drawings', 'revision'}
            if unknown:
                raise invalid(sorted(unknown)[0], 'a set of drawings has drawings and revision only')
            revision = body.get('revision')
            if revision is not None and (isinstance(revision, bool) or not isinstance(revision, int) or revision < 1):
                raise invalid('revision', 'revision is the positive whole number the drawings were read with')
            row, created = await asyncio.to_thread(store.put, p.owner_key, self.ticker(ticker, p), self.set_id(set_id),
                                                   checked_drawings(body.get('drawings')), revision,
                                                   p.capped(LIMIT_KEY, SET_LIMIT), lay)
            return JSONResponse(set_of(row, lay), status_code=201 if created else 200)

        @app.delete('/api/v1/terminal/drawings/{ticker}/{set_id}', status_code=204)
        async def delete_drawings(ticker: str, set_id: str, layout: str = '', p: Principal = Depends(writer)):
            lay = self.layout(layout, p)
            await asyncio.to_thread(store.delete, p.owner_key, self.ticker(ticker, p), self.set_id(set_id), lay)
            return Response(status_code=204)
