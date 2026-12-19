"""EDGE Terminal drawings per layout (EXEC-REFINE-17DEC RF36, ERRORS M990; the user 2026-12-19, register UD500: "A Gambar per
layout": each layout has its own drawings per ticker, a new layout starts empty, "Save as" copies them, the drawings of today
go to every layout that exists, so none is lost).

Where a set of drawings (one ticker, one place: 'chart', 'flow' or 'pane_' and 16 hexadecimal digits) is kept, and how a
reference to one resolves. The owner a set follows is the layout open in the Terminal (ERRORS M990's lesson: a store says
which owner it follows):
  - no layout (the page with no layout open, every alert made before RF36, the live site's older code): the per-ticker set,
    edge_bff.terminal_drawings (migration 20261107_001);
  - a layout: its own row in edge_bff.terminal_layout_drawings (migration 20261219_020), else, for a layout that inherits
    (terminal_layouts.drawings_inherit: every layout saved before 20261219_020, and any the older code makes), the per-ticker
    set, else none.
`resolve` is that rule, the one every reader goes through: the drawings routes, and the alerts (the check of a new alert,
the geometry the worker reads, the kinds the Alerts page names, the feed). A layout's first save of a set it inherits writes
its own row (`take`) and takes this site's alerts that read that set without naming a layout: from that layout's view the
drawings are its own now, so an alert keeps following the line the person sees and edits there.

Counting (decision RF36-4, a question to the user in verification/refine17/round5-d.md): the plan's terminal.drawings_max
counts places (a ticker with its chart, Flow Timeline or pane, the capability's own words), each once whatever the layouts
that hold it, so a copy of a layout never meets the plan's number; ROWS_HARD, the code's own ceiling, bounds what one owner
stores across both tables.

Before migration 20261219_020 is applied (`ready` false) the per-ticker sets are read and written as before and a request
that names a layout is refused (503 DRAWINGS_NOT_READY, drawings.py).
"""
from psycopg.types.json import Jsonb

from .layouts import LayoutError

SCHEMA_VERSION = 1
# the code's ceiling of sets one owner stores across both tables (the per-ticker sets and every layout's own): four times
# the plan's 5,000 places, so copies of layouts fit, while what one owner stores stays bounded (at most 100,000 bytes a set)
ROWS_HARD = 20000
FIELDS = ('ticker', 'set_id', 'drawings', 'schema_version', 'revision', 'created_at', 'updated_at')
_F = ', '.join(FIELDS)


def ready(c):
    """Migration 20261219_020 is applied (the table and the layouts' column come in one transaction)."""
    return c.execute("SELECT to_regclass('edge_bff.terminal_layout_drawings') IS NOT NULL AS ok").fetchone()['ok'] is True


def too_many_sets(needed):
    return LayoutError(422, {'code': 'LIMIT_EXCEEDED', 'field': 'drawings',
                             'message': f'Your drawings are kept in at most {ROWS_HARD:,} sets across your layouts: delete a '
                                        'layout you no longer use, or remove the drawings of places you no longer need.',
                             'details': {'limit': 'stored_sets', 'allowed': ROWS_HARD, 'needed': needed}})


def layout_inherits(c, owner, layout_id, lock=False):
    """Whether the owner's layout reads the per-ticker sets (True / False), None when the owner holds no such layout.
    lock: the layout stays until the transaction ends (FOR KEY SHARE: a delete waits, a save of its settings does not)."""
    row = c.execute('SELECT drawings_inherit FROM edge_bff.terminal_layouts WHERE owner_key=%s AND layout_id=%s'
                    + (' FOR KEY SHARE' if lock else ''), (owner, layout_id)).fetchone()
    return None if row is None else row['drawings_inherit']


def own_row(c, owner, layout_id, ticker, set_id, lock=False):
    return c.execute(f'''SELECT {_F} FROM edge_bff.terminal_layout_drawings WHERE owner_key=%s AND layout_id=%s AND ticker=%s
        AND set_id=%s''' + (' FOR UPDATE' if lock else ''), (owner, layout_id, ticker, set_id)).fetchone()


def ticker_row(c, owner, ticker, set_id, lock=False):
    return c.execute(f'''SELECT {_F} FROM edge_bff.terminal_drawings WHERE owner_key=%s AND ticker=%s AND set_id=%s'''
                     + (' FOR UPDATE' if lock else ''), (owner, ticker, set_id)).fetchone()


def resolve(c, owner, ticker, set_id, layout_id=None):
    """The drawings a reference reads now (the list), None when its set is gone: no layout, the per-ticker set; a layout,
    its own row, else (a layout that inherits) the per-ticker set. A layout deleted, or one of another owner, holds none."""
    if layout_id is None:
        row = c.execute('SELECT drawings FROM edge_bff.terminal_drawings WHERE owner_key=%s AND ticker=%s AND set_id=%s',
                        (owner, ticker, set_id)).fetchone()
        return row['drawings'] if row else None
    if not ready(c):
        return None
    return c.execute('''SELECT coalesce(
            (SELECT d.drawings FROM edge_bff.terminal_layout_drawings d
             WHERE d.owner_key=%(o)s AND d.layout_id=%(l)s AND d.ticker=%(t)s AND d.set_id=%(s)s),
            (SELECT t.drawings FROM edge_bff.terminal_drawings t
             JOIN edge_bff.terminal_layouts l ON l.owner_key=t.owner_key AND l.layout_id=%(l)s AND l.drawings_inherit
             WHERE t.owner_key=%(o)s AND t.ticker=%(t)s AND t.set_id=%(s)s)) AS drawings''',
                     {'o': owner, 'l': layout_id, 't': ticker, 's': set_id}).fetchone()['drawings']


def layout_sets(c, owner, ticker, layout_id):
    """A layout's sets of one ticker as the Terminal shows them: its own rows, then (a layout that inherits) the per-ticker
    sets it holds no row of its own for, marked inherited; ordered by place. None when the owner holds no such layout."""
    inherits = layout_inherits(c, owner, layout_id)
    if inherits is None:
        return None
    own = [{**r, 'layout_id': layout_id, 'inherited': False} for r in c.execute(
        f'SELECT {_F} FROM edge_bff.terminal_layout_drawings WHERE owner_key=%s AND layout_id=%s AND ticker=%s',
        (owner, layout_id, ticker)).fetchall()]
    if inherits:
        mine = {r['set_id'] for r in own}
        own += [{**r, 'layout_id': layout_id, 'inherited': True} for r in c.execute(
            f'SELECT {_F} FROM edge_bff.terminal_drawings WHERE owner_key=%s AND ticker=%s', (owner, ticker)).fetchall()
            if r['set_id'] not in mine]
    return sorted(own, key=lambda r: r['set_id'])


def take_alerts(c, owner, site, layout_id, ticker, set_id):
    """This site's alerts that read the per-ticker set (ticker, set_id) without naming a layout now name `layout_id` (the
    layout took the set as its own). Their revision moves on, so a page holding them as they were reads them again before
    it changes one; the other site's alerts stay as they are (its code may not know a layout in a reference yet)."""
    if c.execute("SELECT to_regclass('edge_bff.alerts') IS NOT NULL AS ok").fetchone()['ok'] is not True:
        return 0
    return c.execute('''UPDATE edge_bff.alerts a SET conditions = (
            SELECT jsonb_agg(CASE WHEN x->>'kind' = 'drawing' AND x->'drawing'->>'set_id' = %(s)s AND NOT (x->'drawing' ? 'layout_id')
                                  THEN jsonb_set(x, '{drawing,layout_id}', to_jsonb(%(l)s::text)) ELSE x END ORDER BY n)
            FROM jsonb_array_elements(a.conditions) WITH ORDINALITY AS e(x, n)),
            revision = revision + 1, updated_at = now()
        WHERE a.owner_key = %(o)s AND a.site = %(site)s AND a.ticker = %(t)s AND EXISTS (
            SELECT 1 FROM jsonb_array_elements(a.conditions) x
            WHERE x->>'kind' = 'drawing' AND x->'drawing'->>'set_id' = %(s)s AND NOT (x->'drawing' ? 'layout_id'))''',
                     {'o': owner, 'site': site, 'l': layout_id, 't': ticker, 's': set_id}).rowcount


def take(c, owner, site, layout_id, ticker, set_id, shown, drawings=None):
    """A layout's first row of the per-ticker set it inherits (`shown`, its row): the layout's own from now on, with
    `drawings` (a save) or the inherited ones (an alert made on it), its revision after the inherited one; this site's
    alerts that read the set without naming a layout take the layout (take_alerts). The new row."""
    row = c.execute('''INSERT INTO edge_bff.terminal_layout_drawings(owner_key,layout_id,ticker,set_id,drawings,schema_version,revision)
        VALUES (%s,%s,%s,%s,%s,%s,%s) RETURNING *''',
                    (owner, layout_id, ticker, set_id, Jsonb(shown['drawings'] if drawings is None else drawings),
                     shown['schema_version'] if drawings is None else SCHEMA_VERSION, shown['revision'] + 1)).fetchone()
    take_alerts(c, owner, site, layout_id, ticker, set_id)
    return row


def place_held(c, owner, ticker, set_id):
    """The owner keeps drawings for this place somewhere (the per-ticker sets or any layout)."""
    return c.execute('''SELECT EXISTS (SELECT 1 FROM edge_bff.terminal_drawings WHERE owner_key=%(o)s AND ticker=%(t)s AND set_id=%(s)s)
        OR EXISTS (SELECT 1 FROM edge_bff.terminal_layout_drawings WHERE owner_key=%(o)s AND ticker=%(t)s AND set_id=%(s)s) AS held''',
                     {'o': owner, 't': ticker, 's': set_id}).fetchone()['held']


def places_held(c, owner):
    """The places the owner keeps drawings for, each once (terminal.drawings_max counts these)."""
    return c.execute('''SELECT count(*) AS n FROM (SELECT ticker, set_id FROM edge_bff.terminal_drawings WHERE owner_key=%(o)s
        UNION SELECT ticker, set_id FROM edge_bff.terminal_layout_drawings WHERE owner_key=%(o)s) p''', {'o': owner}).fetchone()['n']


def rows_held(c, owner):
    """The sets the owner stores across both tables (ROWS_HARD bounds these)."""
    return c.execute('''SELECT (SELECT count(*) FROM edge_bff.terminal_drawings WHERE owner_key=%(o)s)
        + (SELECT count(*) FROM edge_bff.terminal_layout_drawings WHERE owner_key=%(o)s) AS n''', {'o': owner}).fetchone()['n']


def _shown_by(source):
    """The sets a copy reads: a layout's own and inherited (source a layout id), or the per-ticker sets (None)."""
    if source is None:
        return 'SELECT ticker, set_id, drawings, schema_version FROM edge_bff.terminal_drawings WHERE owner_key=%(o)s'
    return '''SELECT ticker, set_id, drawings, schema_version FROM edge_bff.terminal_layout_drawings
            WHERE owner_key=%(o)s AND layout_id=%(src)s
        UNION ALL SELECT t.ticker, t.set_id, t.drawings, t.schema_version FROM edge_bff.terminal_drawings t
            JOIN edge_bff.terminal_layouts l ON l.owner_key=t.owner_key AND l.layout_id=%(src)s AND l.drawings_inherit
            WHERE t.owner_key=%(o)s AND NOT EXISTS (SELECT 1 FROM edge_bff.terminal_layout_drawings d
                WHERE d.owner_key=t.owner_key AND d.layout_id=%(src)s AND d.ticker=t.ticker AND d.set_id=t.set_id)'''


def copy(c, owner, source, target):
    """Save as (UD500 A): the sets `source` shows (a layout's own and inherited ones; None, the per-ticker sets the page
    shows with no layout open) become the target layout's own rows, in the caller's transaction. An empty set is left
    out: the new layout inherits nothing for it to hide. Refused whole past ROWS_HARD. The number of sets copied."""
    args = {'o': owner, 'src': source, 'dst': target}
    shown = _shown_by(source)
    n = c.execute(f'SELECT count(*) AS n FROM ({shown}) s WHERE jsonb_array_length(s.drawings) > 0', args).fetchone()['n']
    if n and rows_held(c, owner) + n > ROWS_HARD:
        raise too_many_sets(rows_held(c, owner) + n)
    return c.execute(f'''INSERT INTO edge_bff.terminal_layout_drawings(owner_key, layout_id, ticker, set_id, drawings, schema_version)
        SELECT %(o)s, %(dst)s, s.ticker, s.set_id, s.drawings, s.schema_version FROM ({shown}) s
        WHERE jsonb_array_length(s.drawings) > 0''', args).rowcount


READING_LAYOUT = '''EXISTS (SELECT 1 FROM jsonb_array_elements(a.conditions) x
    WHERE x->>'kind' = 'drawing' AND x->'drawing'->>'layout_id' = %(l)s)'''


def alerts_reading(c, owner, layout_id):
    """The owner's alerts (every site, every status) that read a drawing of the layout: they go with its drawings."""
    if c.execute("SELECT to_regclass('edge_bff.alerts') IS NOT NULL AS ok").fetchone()['ok'] is not True:
        return 0
    return c.execute(f'SELECT count(*) AS n FROM edge_bff.alerts a WHERE a.owner_key = %(o)s AND {READING_LAYOUT}',
                     {'o': owner, 'l': layout_id}).fetchone()['n']


def delete_alerts_reading(c, owner, layout_id):
    if c.execute("SELECT to_regclass('edge_bff.alerts') IS NOT NULL AS ok").fetchone()['ok'] is not True:
        return 0
    return c.execute(f'DELETE FROM edge_bff.alerts a WHERE a.owner_key = %(o)s AND {READING_LAYOUT}',
                     {'o': owner, 'l': layout_id}).rowcount
