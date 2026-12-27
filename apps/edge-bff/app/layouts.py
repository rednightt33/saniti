"""EDGE Terminal chart layouts (EXEC-TERMINAL-LAYOUTS, user 2026-11-06: "di akun edge. Tidak usah mengganti saham.").

The Terminal page saves its chart settings as named layouts of the signed-in owner in edge_bff.terminal_layouts
(migration 20261106_001) and opens them on whatever ticker is shown. edge-bff stores a layout's state as the page sent it:
it checks the shape (a JSON object of setting name -> string, the page's localStorage values) and the size, never the
meaning (the page drops a setting it no longer knows when it opens a layout).

EXEC-TERMINAL-MULTICHART step 1.5 (the user 2026-12-14: "lanjut simpan susunan multi-chart ke layout server"; UD235-3: a
multi-chart layout remembers each chart's ticker): a layout of a multi-chart Terminal also holds `grid` (column grid,
migration 20261214_003; null = one chart): {v: 1, a: the arrangement's id (its first character is the number of charts),
max?: Maximise, sync?: {switch: true|false}, cells: {"0".."3": {s?: ticker, state?: chart 2-4's settings, in the shape
of state}}}. `state` stays chart 1's settings, so a page that does not know `grid` opens the layout as one chart. A PUT
without `grid` leaves the stored one as it is (such a page saves chart 1 only); `grid: null` makes it a layout of one
chart. Multi-chart is a right of the plan (step 1.6, migration 20261215_055; the user 2026-12-15: "free 4, paid 4",
a visitor one chart): the capability terminal.multichart and the plan's cap terminal.charts_max, at most CHARTS_MAX.
An account without the capability is neither returned nor may save a grid (403 CAPABILITY_REQUIRED or PLAN_EXPIRED);
a grid it stored while it held the right stays stored (a save without `grid` keeps it) and comes back with the right.

EXEC-REFINE-17DEC RF36 (the user 2026-12-19, UD500: "A Gambar per layout"; migration 20261219_020, app/drawing_sets.py): a
layout keeps its own drawings per ticker. A layout this code makes inherits nothing (drawings_inherit false): a new one starts
empty; a create that names `drawings_from` (the page's Save layout and Make a copy) copies the drawings the page shows, those
of that layout (own and inherited) or, with "no_layout", the per-ticker sets, into the new layout in the same transaction.
A layout saved before (or made by the older code) inherits the per-ticker sets (app/drawings.py). Renaming keeps them;
deleting a layout deletes its drawings (the foreign key's cascade) and, when an alert reads one of them, is refused (409
LAYOUT_ALERTS, details.alerts) until it is sent again with alerts=delete, which deletes those alerts with it
(EXEC-TERMINAL-ALERTS A6: a removal of a drawing an alert reads asks first, on every path).

Routes (session; writes also with the CSRF header, as /api/v1/screener):
  GET    /api/v1/terminal/layouts               {layouts: [Layout without state], limit}, the most recently opened first
  GET    /api/v1/terminal/layouts/{layout_id}   Layout with state (and grid, with terminal.multichart)
  PUT    /api/v1/terminal/layouts/{layout_id}   {name, state, summary?, revision?, grid?, drawings_from?}: create (no
                                                revision; drawings_from only then) or replace
  PATCH  /api/v1/terminal/layouts/{layout_id}   {favorite?, opened?}: star it, or mark it opened (no revision)
  DELETE /api/v1/terminal/layouts/{layout_id}[?alerts=delete]
Errors: {"error": {code, field?, message, details?}}: 422 INVALID_INPUT (a field the API does not take, a name, summary or
state out of shape, more than STATE_KEYS settings, a grid out of shape, text PostgreSQL cannot store: NUL or an unpaired
surrogate) / LIMIT_EXCEEDED (STATE_BYTES of state, GRID_BYTES of grid, more than CHARTS_MAX charts), 403 LIMIT_REACHED
(the plan's cap of layouts, at most LAYOUT_LIMIT, or of charts in a grid, terminal.charts_max; errors.plan_cap) /
CAPABILITY_REQUIRED or PLAN_EXPIRED (a grid without terminal.multichart), 404
NOT_FOUND (field drawings_from: the layout to copy from is gone), 409 REVISION_CONFLICT (details.revision: the stored one) /
NAME_TAKEN / LAYOUT_ALERTS, 422 LIMIT_EXCEEDED (field drawings: the copy passes drawing_sets.ROWS_HARD), 503
LAYOUTS_NOT_READY (migration not applied). A body over 131,072 bytes is refused before it reaches these routes (main.py, 413 REQUEST_TOO_LARGE).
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

from .errors import plan_cap
from .principal import Principal
from .terminal_access import INSTRUMENT

TICKER = re.compile(INSTRUMENT)                     # a grid chart's instrument: an IDX code or an asset's (EXEC-CRYPTO-PAGES T2)

LAYOUT_ID = re.compile(r'lay_[0-9a-f]{32}')         # migration 20261106_001; terminal src/data/layoutsApi.ts
NO_LAYOUT = 'no_layout'                             # RF36: drawings_from naming the per-ticker sets (no layout open)
SETTING = re.compile(r'ml\.[A-Za-z0-9_.-]{1,80}')   # a stored setting name of the Terminal page (localStorage key)
NAME_MAX = 120                                      # migration 20261106_001: 1-120, trimmed
SUMMARY_MAX = 120
STATE_BYTES = 65536                                 # migration 20261106_001 (octet_length(state::text))
STATE_KEYS = 64
LAYOUT_LIMIT = 50                                   # per owner, as the screener's 50 saved screens (HARD of the plan's cap)
CAPABILITY, LIMIT_KEY = 'terminal.layouts', 'terminal.layouts_max'   # EXEC-MU-ACCOUNTS Phase 3a (CONTRACT.md 8b)
SCHEMA_VERSION = 1
# EXEC-TERMINAL-MULTICHART step 1.5: a layout's grid (module docstring)
GRID_VERSION = 1
CHARTS_MAX = 4                                      # UD240 ("paling banyak 4"): the ceiling no plan's terminal.charts_max can raise
MULTICHART, CHARTS_KEY = 'terminal.multichart', 'terminal.charts_max'   # step 1.6 (migration 20261215_055)
ARRANGEMENT = re.compile(r'([1-9])[a-z]{0,3}')      # terminal src/app/grid/arrange.ts: the number of charts, then its shape
SWITCH = re.compile(r'[a-z]{1,16}')                 # a Sync across charts switch (the page names them; never enumerated here)
SWITCHES = 8
GRID_FIELDS = {'v', 'a', 'max', 'sync', 'cells', 'sizes'}
# a whole layout fits one write (main.py WRITE_BYTES, 131,072: state, grid, and 4,096 for the name, the summary and the
# JSON around them; tests/test_layouts.py compares). The column's own ceiling is three charts of STATE_BYTES (20261214_003).
GRID_BYTES = 61440
KEEP = object()                                     # a PUT without `grid`: the stored one stays
RETRY_SECONDS = 30
FIELDS = ('layout_id', 'name', 'summary', 'schema_version', 'favorite', 'revision', 'created_at', 'updated_at', 'opened_at')

MESSAGES = {
    'INVALID_INPUT': 'The request is not a valid layout request.',
    'NOT_FOUND': 'No such layout.',
    'REVISION_CONFLICT': 'The layout changed since it was read (another tab or device saved it): read it again.',
    'NAME_TAKEN': 'Another layout has this name: choose another name.',
    'LIMIT_EXCEEDED': 'A limit was reached.',
    'LAYOUTS_NOT_READY': 'Saved layouts are not available yet on this server. Try again in a few minutes; your chart is unchanged.',
}


class LayoutError(Exception):
    def __init__(self, status, error, headers=None):
        self.status, self.error, self.headers = status, error, headers
        super().__init__(error.get('code'))


def failure(code, status, field=None, message=None, details=None, headers=None):
    return LayoutError(status, {'code': code, **({'field': field} if field else {}), 'message': message or MESSAGES[code],
                                **({'details': details} if details else {})}, headers)


def invalid(field, message):
    return failure('INVALID_INPUT', 422, field, message)


def too_large(size=None):
    return failure('LIMIT_EXCEEDED', 422, 'state', f'A layout is at most {STATE_BYTES:,} bytes of settings: remove indicators.',
                   {'limit': 'layout_bytes', 'allowed': STATE_BYTES, **({'needed': size} if size else {})})


def grid_too_large(size=None):
    return failure('LIMIT_EXCEEDED', 422, 'grid', f'The charts beside the main one hold at most {GRID_BYTES:,} bytes of settings together: '
                   'remove indicators from them.', {'limit': 'layout_grid_bytes', 'allowed': GRID_BYTES, **({'needed': size} if size else {})})


def storable(field, text):
    """Text PostgreSQL can store (QA round 3, L1: a NUL or an unpaired surrogate reached the database as a 503)"""
    if '\x00' in text or any('\ud800' <= ch <= '\udfff' for ch in text):
        raise invalid(field, f'{field} holds a character that cannot be stored (NUL or an unpaired surrogate)')
    return text


def checked_name(name):
    if not isinstance(name, str) or not name.strip():
        raise invalid('name', 'name is 1 to 120 characters')
    storable('name', name)
    name = ' '.join(name.split())
    if len(name) > NAME_MAX:
        raise invalid('name', f'name is at most {NAME_MAX} characters')
    return name


def stored_size(value):
    """The bytes PostgreSQL counts for a jsonb value (octet_length(value::text): ", " and ": " between its parts)"""
    return len(json.dumps(value, ensure_ascii=False, separators=(', ', ': ')).encode())


def checked_state(state, field='state', what='state'):
    """The page's settings: {setting name: string value}, at most STATE_KEYS of them and STATE_BYTES of JSON. `field` and
    `what` name it in a refusal (chart 1's is `state`; a chart of the grid is `grid`, "the settings of chart 2")."""
    if not isinstance(state, dict):
        raise invalid(field, f'{what} is a JSON object of setting name -> text')
    if len(state) > STATE_KEYS:
        raise invalid(field, f'{what} holds at most {STATE_KEYS} settings')
    for k, v in state.items():
        if not SETTING.fullmatch(k):
            raise invalid(field, f'{k[:40]!r} is not a Terminal setting name (ml.…)')
        if not isinstance(v, str):
            raise invalid(field, f'the value of {k} is text')
        storable(field, v)
    size = stored_size(state)
    if size > STATE_BYTES:
        raise too_large(size) if field == 'state' else grid_too_large(size)
    return state


def checked_grid(grid, charts_max=CHARTS_MAX):
    """A multi-chart layout's grid, or None (one chart). Its shape, the number of charts and its size are checked; what
    an arrangement looks like and what a switch does are the page's (never enumerated here). charts_max is the
    account's own number (Principal.capped: its plan's terminal.charts_max, at most CHARTS_MAX): more than CHARTS_MAX is
    422 LIMIT_EXCEEDED (no plan holds it), more than the plan's number 403 LIMIT_REACHED (a larger plan does)."""
    if grid is None:
        return None
    if not isinstance(grid, dict):
        raise invalid('grid', 'grid is a JSON object, or null for a layout of one chart')
    unknown = set(grid) - GRID_FIELDS
    if unknown:
        raise invalid('grid', f'{sorted(unknown)[0][:40]!r} is not a part of a grid (v, a, max, sync, cells, sizes)')
    if isinstance(grid.get('v'), bool) or grid.get('v') != GRID_VERSION:
        raise invalid('grid', f'grid.v is {GRID_VERSION}')
    shape = ARRANGEMENT.fullmatch(grid['a']) if isinstance(grid.get('a'), str) else None
    if not shape:
        raise invalid('grid', 'grid.a is the arrangement: the number of charts and up to three lowercase letters (for example "4q")')
    charts = int(shape.group(1))
    if charts < 2:
        raise invalid('grid', 'a layout of one chart has no grid: send grid null')
    if charts > CHARTS_MAX:
        raise failure('LIMIT_EXCEEDED', 422, 'grid', f'A layout holds at most {CHARTS_MAX} charts.',
                      {'limit': 'layout_charts', 'allowed': CHARTS_MAX, 'needed': charts})
    if charts > charts_max:
        code, status, message, details = plan_cap(CHARTS_KEY, charts_max, charts)
        raise failure(code, status, 'grid', message, details)
    if 'max' in grid and not isinstance(grid['max'], bool):
        raise invalid('grid', 'grid.max is true or false')
    sync = grid.get('sync', {})
    if not isinstance(sync, dict) or len(sync) > SWITCHES or any(
            not SWITCH.fullmatch(k) or not isinstance(v, bool) for k, v in sync.items()):
        raise invalid('grid', f'grid.sync is at most {SWITCHES} switches, each a lowercase name -> true or false')
    cells = grid.get('cells')
    if not isinstance(cells, dict) or any(k not in {str(i) for i in range(charts)} for k in cells):
        raise invalid('grid', f'grid.cells holds the charts "0" to "{charts - 1}" of this arrangement')
    for k, cell in cells.items():
        n = int(k) + 1
        if not isinstance(cell, dict) or set(cell) - {'s', 'state'}:
            raise invalid('grid', f'chart {n} of the grid has s (its ticker) and state (its settings) only')
        if 's' in cell and (not isinstance(cell['s'], str) or not TICKER.fullmatch(cell['s'])):
            raise invalid('grid', f'the ticker of chart {n} is 1 to 12 capital letters or digits, or an asset code such as CRYPTO:BTC')
        if 'state' in cell:
            if k == '0':
                raise invalid('grid', "the settings of chart 1 are the layout's state, not a part of the grid")
            checked_state(cell['state'], 'grid', f'the settings of chart {n}')
    checked_sizes(grid.get('sizes'))
    size = stored_size(grid)
    if size > GRID_BYTES:
        raise grid_too_large(size)
    return grid


def checked_sizes(sizes, charts_max=CHARTS_MAX):
    """UD247 (the user 2026-12-14): the shares of a grid's columns (c) and rows (r) the user dragged the borders to; each a
    list of 2 to charts_max numbers above 0 and below 1 that add up to 1. Their count against the arrangement is the
    page's (it falls back to equal shares), never enumerated here."""
    if sizes is None:
        return
    if not isinstance(sizes, dict) or not sizes or set(sizes) - {'c', 'r'}:
        raise invalid('grid', 'grid.sizes holds c (the columns\' shares) and/or r (the rows\' shares)')
    for axis, f in sizes.items():
        if (not isinstance(f, list) or not 2 <= len(f) <= charts_max
                or any(isinstance(x, bool) or not isinstance(x, (int, float)) or not 0 < x < 1 for x in f)
                or abs(sum(f) - 1) > 1e-3):
            raise invalid('grid', f'grid.sizes.{axis} is 2 to {charts_max} shares, each above 0 and below 1, adding up to 1')


def layout_of(row, with_state=False, with_grid=False):
    """with_grid: the grid beside the state (for an account that holds terminal.multichart, module docstring); a row
    read before migration 20261214_003 has none"""
    return jsonable_encoder({k: row[k] for k in FIELDS} | ({'state': row['state']} if with_state else {})
                            | ({'grid': row.get('grid')} if with_state and with_grid else {}))


class LayoutStore:
    """edge_bff.terminal_layouts through the house Store's connections. Every statement names the owner, so one owner
    never reads, replaces or deletes another's rows. A missing table is 503 LAYOUTS_NOT_READY; /ready never reads it."""

    def __init__(self, store):
        self.store = store

    @contextmanager
    def connect(self):
        try:
            with self.store.connect() as c:
                yield c
        except (psycopg.errors.UndefinedTable, psycopg.errors.UndefinedColumn) as e:
            # the table (20261106_001) or the grid column (20261214_003, written only when a page sends a grid)
            raise failure('LAYOUTS_NOT_READY', 503, headers={'Retry-After': str(RETRY_SECONDS)}) from e

    def list(self, owner):
        with self.connect() as c:
            return c.execute(f'''SELECT {", ".join(FIELDS)} FROM edge_bff.terminal_layouts WHERE owner_key=%s
                ORDER BY opened_at DESC, layout_id''', (owner,)).fetchall()

    def get(self, owner, layout_id):
        with self.connect() as c:
            row = c.execute('SELECT * FROM edge_bff.terminal_layouts WHERE owner_key=%s AND layout_id=%s',
                            (owner, layout_id)).fetchone()
        if not row:
            raise failure('NOT_FOUND', 404)
        return row

    def put(self, owner, layout_id, name, state, summary, revision, limit=LAYOUT_LIMIT, grid=KEEP, drawings_from=None):
        """Create (revision None) or replace (the revision it was read with), serialised per owner. (row, created).
        limit: the principal's cap (Principal.capped, at most LAYOUT_LIMIT); a replace is never refused by it.
        grid: KEEP (the request named none: the column is not written, so this works before migration 20261214_003 and
        a page that knows one chart only never drops a layout's other charts), None (one chart) or the checked grid.
        drawings_from (a create only, RF36): None (the new layout starts with no drawings), NO_LAYOUT (it copies the
        per-ticker sets) or a layout id (it copies that layout's drawings as it shows them)."""
        from . import drawing_sets              # imports this module: read when called
        grid_cols, grid_vals, grid_set = ('', '', '') if grid is KEEP else (',grid', ',%s', 'grid=%s,')
        grid_arg = () if grid is KEEP else (None if grid is None else Jsonb(grid),)
        with self.connect() as c:
            c.execute('SELECT pg_advisory_xact_lock(hashtextextended(%s,0))', ('layouts:' + owner,))
            row = c.execute('SELECT revision FROM edge_bff.terminal_layouts WHERE owner_key=%s AND layout_id=%s FOR UPDATE',
                            (owner, layout_id)).fetchone()
            try:
                if revision is None:
                    if row:
                        raise failure('REVISION_CONFLICT', 409, details={'revision': row['revision']})
                    held = c.execute('SELECT count(*) AS n FROM edge_bff.terminal_layouts WHERE owner_key=%s',
                                     (owner,)).fetchone()['n']
                    if held >= limit:
                        code, status, message, details = plan_cap(LIMIT_KEY, limit, held + 1)    # re-check R2-39
                        raise failure(code, status, message=message, details=details)
                    # RF36: a layout made here inherits no per-ticker drawings (migration 20261219_020; before it, the
                    # column is not there and the layout is made as before)
                    own = drawing_sets.ready(c)
                    created = c.execute(f'''INSERT INTO edge_bff.terminal_layouts(layout_id,owner_key,name,state,summary,schema_version{grid_cols}{',drawings_inherit' if own else ''})
                        VALUES (%s,%s,%s,%s,%s,%s{grid_vals}{',false' if own else ''}) ON CONFLICT (layout_id) DO NOTHING RETURNING *''',
                        (layout_id, owner, name, Jsonb(state), summary, SCHEMA_VERSION, *grid_arg)).fetchone()
                    if created is None:
                        raise failure('REVISION_CONFLICT', 409)    # another owner's id: the same answer, nothing learned
                    if own and drawings_from is not None:
                        # Save as (UD500 A): the drawings the page shows, copied with the layout, serialised with the drawings
                        c.execute('SELECT pg_advisory_xact_lock(hashtextextended(%s,0))', ('drawings:' + owner,))
                        source = None if drawings_from == NO_LAYOUT else drawings_from
                        if source is not None and drawing_sets.layout_inherits(c, owner, source) is None:
                            raise failure('NOT_FOUND', 404, 'drawings_from', 'The layout whose drawings were to be copied no longer '
                                          'exists (it was deleted on another device or tab): open the layout list again, then save.')
                        drawing_sets.copy(c, owner, source, layout_id)
                    return created, True
                if not row:
                    raise failure('NOT_FOUND', 404)
                if row['revision'] != revision:
                    raise failure('REVISION_CONFLICT', 409, 'revision', details={'revision': row['revision']})
                return c.execute(f'''UPDATE edge_bff.terminal_layouts SET name=%s,state=%s,summary=%s,schema_version=%s,{grid_set}
                        revision=revision+1,updated_at=now(),opened_at=now() WHERE owner_key=%s AND layout_id=%s RETURNING *''',
                        (name, Jsonb(state), summary, SCHEMA_VERSION, *grid_arg, owner, layout_id)).fetchone(), False
            except psycopg.errors.UniqueViolation as e:
                if e.diag.constraint_name == 'terminal_layouts_owner_name':
                    raise failure('NAME_TAKEN', 409, 'name') from e
                raise
            except psycopg.errors.CheckViolation as e:
                if e.diag.constraint_name == 'terminal_layouts_state_size':
                    raise too_large() from e
                if e.diag.constraint_name in ('terminal_layouts_grid_size', 'terminal_layouts_grid_object'):
                    raise grid_too_large() from e
                raise

    def mark(self, owner, layout_id, favorite, opened):
        sets = [*(['favorite=%s'] if favorite is not None else []), *(['opened_at=now()'] if opened else [])]
        with self.connect() as c:
            row = c.execute(f'''UPDATE edge_bff.terminal_layouts SET {", ".join(sets)} WHERE owner_key=%s AND layout_id=%s
                RETURNING {", ".join(FIELDS)}''', (*([favorite] if favorite is not None else []), owner, layout_id)).fetchone()
        if not row:
            raise failure('NOT_FOUND', 404)
        return row

    def delete(self, owner, layout_id, with_alerts=False):
        """The layout and (RF36, the foreign key's cascade) its drawings. An alert that reads one of them (any site, any
        status: it goes with its drawing, decision 5) makes it a question first: 409 LAYOUT_ALERTS with their number,
        unless with_alerts (the person said yes), which deletes them in the same transaction."""
        from . import drawing_sets              # imports this module: read when called
        with self.connect() as c:
            if c.execute('SELECT 1 FROM edge_bff.terminal_layouts WHERE owner_key=%s AND layout_id=%s FOR UPDATE',
                         (owner, layout_id)).fetchone() is None:
                raise failure('NOT_FOUND', 404)
            if drawing_sets.ready(c):
                n = drawing_sets.alerts_reading(c, owner, layout_id)
                if n and not with_alerts:
                    raise failure('LAYOUT_ALERTS', 409, 'alerts', f'The drawings or indicators of this layout are used in {n} alert{"s" if n != 1 else ""}: '
                                  f'deleting the layout deletes {"them" if n != 1 else "it"} too. Confirm to delete the layout with '
                                  f'{"those alerts" if n != 1 else "that alert"}.', {'alerts': n})
                drawing_sets.delete_alerts_reading(c, owner, layout_id)
            c.execute('DELETE FROM edge_bff.terminal_layouts WHERE owner_key=%s AND layout_id=%s', (owner, layout_id))


class Layouts:
    def __init__(self, settings, store):
        self.settings, self.store = settings, LayoutStore(store)

    @staticmethod
    async def body(request):
        raw = await request.body()           # at most 131,072 bytes: main.py refuses a larger body first (413)
        try:
            body = json.loads(raw or b'null')
        except (ValueError, RecursionError):
            raise invalid(None, 'The body is not JSON a layout can carry.')
        if not isinstance(body, dict):
            raise invalid(None, 'The body is a JSON object.')
        return body

    @staticmethod
    def layout_id(layout_id):
        if not LAYOUT_ID.fullmatch(layout_id):
            raise invalid('layout_id', 'layout_id is lay_ followed by 32 lowercase hexadecimal digits')
        return layout_id

    def routes(self, app, auth):
        store = self.store
        # EXEC-MU-ACCOUNTS Phase 3a (CONTRACT.md 8b, D5): every route, reads included, needs terminal.layouts; the cap is
        # the plan's terminal.layouts_max, at most LAYOUT_LIMIT
        reader, writer = auth.need(CAPABILITY), auth.need(CAPABILITY, write=True)
        auth.ceiling(LIMIT_KEY, LAYOUT_LIMIT)          # the session's access.limits reports the applied cap (R1-29)
        # EXEC-TERMINAL-MULTICHART step 1.6: a grid is the plan's right (module docstring), read per request
        auth.ceiling(CHARTS_KEY, CHARTS_MAX)

        @app.exception_handler(LayoutError)
        async def layout_error(_, exc):
            return JSONResponse(status_code=exc.status, content={'error': exc.error}, headers=exc.headers)

        @app.get('/api/v1/terminal/layouts')
        async def layouts(p: Principal = Depends(reader)):
            rows = await asyncio.to_thread(store.list, p.owner_key)
            return JSONResponse({'layouts': [layout_of(r) for r in rows], 'limit': p.capped(LIMIT_KEY, LAYOUT_LIMIT)})

        @app.get('/api/v1/terminal/layouts/{layout_id}')
        async def layout(layout_id: str, p: Principal = Depends(reader)):
            return JSONResponse(layout_of(await asyncio.to_thread(store.get, p.owner_key, self.layout_id(layout_id)), True, p.can(MULTICHART)))

        @app.put('/api/v1/terminal/layouts/{layout_id}')
        async def put_layout(layout_id: str, request: Request, p: Principal = Depends(writer)):
            body = await self.body(request)
            unknown = set(body) - {'name', 'state', 'summary', 'revision', 'grid', 'drawings_from'}
            if unknown:
                raise invalid(sorted(unknown)[0], 'a layout has name, state, summary, revision, grid and drawings_from only')
            grids = p.can(MULTICHART)
            if not grids and body.get('grid') is not None:
                raise p.refusal(MULTICHART)             # main.py words it: sign in, upgrade, or renew the ended plan
            summary = body.get('summary', '')
            if not isinstance(summary, str) or len(summary) > SUMMARY_MAX:
                raise invalid('summary', f'summary is text of at most {SUMMARY_MAX} characters')
            storable('summary', summary)
            revision = body.get('revision')
            if revision is not None and (isinstance(revision, bool) or not isinstance(revision, int) or revision < 1):
                raise invalid('revision', 'revision is the positive whole number the layout was read with')
            # without `grid` (and for an account without the right, which may only send null) the stored grid stays
            grid = checked_grid(body['grid'], p.capped(CHARTS_KEY, CHARTS_MAX)) if grids and 'grid' in body else KEEP
            # RF36: the drawings a new layout copies (the page's Save layout and Make a copy); a replace copies nothing
            source = body.get('drawings_from')
            if source is not None and (revision is not None or not isinstance(source, str)
                                       or not (source == NO_LAYOUT or LAYOUT_ID.fullmatch(source))):
                raise invalid('drawings_from', 'drawings_from is for a new layout only: the layout whose drawings it copies '
                              f'(lay_ and 32 lowercase hexadecimal digits) or "{NO_LAYOUT}" for the drawings kept without a layout')
            row, created = await asyncio.to_thread(store.put, p.owner_key, self.layout_id(layout_id), checked_name(body.get('name')),
                                                   checked_state(body.get('state')), summary.strip(), revision,
                                                   p.capped(LIMIT_KEY, LAYOUT_LIMIT), grid, source)
            return JSONResponse(layout_of(row, True, grids), status_code=201 if created else 200)

        @app.patch('/api/v1/terminal/layouts/{layout_id}')
        async def mark_layout(layout_id: str, request: Request, p: Principal = Depends(writer)):
            body = await self.body(request)
            favorite, opened = body.get('favorite'), body.get('opened')
            if set(body) - {'favorite', 'opened'} or (favorite is not None and not isinstance(favorite, bool)) \
                    or opened not in (None, True) or (favorite is None and not opened):
                raise invalid(None, 'send favorite (true or false) and/or opened (true)')
            return JSONResponse(layout_of(await asyncio.to_thread(store.mark, p.owner_key, self.layout_id(layout_id), favorite, bool(opened))))

        @app.delete('/api/v1/terminal/layouts/{layout_id}', status_code=204)
        async def delete_layout(layout_id: str, alerts: str = '', p: Principal = Depends(writer)):
            if alerts not in ('', 'delete'):
                raise invalid('alerts', 'alerts is "delete" (the alerts that read the layout\'s drawings go with it) or absent')
            await asyncio.to_thread(store.delete, p.owner_key, self.layout_id(layout_id), alerts == 'delete')
            return Response(status_code=204)
