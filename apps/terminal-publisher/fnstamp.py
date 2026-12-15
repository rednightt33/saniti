"""The fingerprint of database functions a publication depends on, with every public function they call.

EXEC-MCAP check C-01 (ERRORS M717): a publication's stamp held md5(prosrc) of the functions it names. When such a function
became a thin wrapper (overview_stock_size and feature_08_weight call stock_market_cap since migrations 20261214_004/005),
the logic moved into a function no stamp named, so a change there would have left carried files built on the old one.
The closure is derived from the database at run time: a function's dependencies are the public functions whose name
appears in its body followed by "(", recursively. A name in a comment adds a function that does not run: a harmless
extra rebuild when it changes, never a missed one.
"""
from __future__ import annotations

import re

_NAME = re.compile(r'^[a-z_][a-z0-9_]*$')


def closure_sql(names) -> str:
    """A scalar subquery (in parentheses): md5 over 'signature:md5(body)' of the named public functions and every public
    function their bodies call, recursively. Names are plain lower-case identifiers, checked here, so the text holds no
    parameter and fits any statement's parameter style."""
    names = sorted(set(names))
    if not names or not all(_NAME.match(n) for n in names):
        raise ValueError(f'function names must be plain lower-case identifiers: {names!r}')
    listed = ', '.join(f"'{n}'" for n in names)
    return ("(WITH RECURSIVE pub AS (SELECT p.oid, p.proname, p.prosrc FROM pg_proc AS p "
            "JOIN pg_namespace AS n ON n.oid = p.pronamespace WHERE n.nspname = 'public'), "
            f"dep(oid) AS (SELECT f.oid FROM pub AS f WHERE f.proname IN ({listed}) "
            r"UNION SELECT c.oid FROM dep JOIN pub AS f ON f.oid = dep.oid JOIN pub AS c ON f.prosrc ~ ('\m' || c.proname || '\s*\(')) "
            "SELECT md5(coalesce(string_agg(p.oid::regprocedure::text || ':' || md5(p.prosrc), ',' "
            "ORDER BY p.oid::regprocedure::text), '')) FROM dep JOIN pub AS p ON p.oid = dep.oid)")


def closure_names_sql(names) -> str:
    """The same closure as a query of the signatures it holds (for a check or a log line)."""
    inner = closure_sql(names)
    return inner[1:inner.index('SELECT md5(')] + 'SELECT p.oid::regprocedure::text FROM dep JOIN pub AS p ON p.oid = dep.oid ORDER BY 1'
