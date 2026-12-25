"""EXEC-STOCKBIT-DAILY-SPEED B3 (the user 2026-12-24: "Uji indeks sekarang"): the INDEX steps' stored route (warm-up from
the stored INDEX rows and index_stage) as a dry run for IHSG and the 76 entities, compared with the public rows, with the
functions a SHADOW round calls (shadow_ihsg, shadow_entities). Nothing is written: persist_stage is replaced, so index_stage
stays as it is too, and the row count and the newest writing
transaction (xmin) of every table are read before and after.

params.json: {"from_dates": ["2026-12-23", "2026-12-16"], "connections": 2, "require_stored": true}
Prints OUT lines per date and VERDICT PASS only when every entity ran on the stored route with 0 differing rows."""
import json, os, sys, time
from datetime import date

HERE = os.path.dirname(os.path.abspath(__file__))
sys.path.insert(0, os.path.join(HERE, 'scripts'))
os.environ['INDEX_STAGE_MODE'] = 'SHADOW'
import backfill_index_entities as x  # noqa: E402
b = x.b
quiet = {'feature2_progress', 'formula_snapshot', 'raw_month_staged', 'members_staged', 'stage_recorded',
         'feature2_independent_validated', 'feature3_independent_validated', 'feature6_independent_validated',
         'accepted_sample_validated', 'bounded_source_plan', 'dry_run_validated', 'entity_validated'}
real = b.emit


def emit(event, **kw):
    if event == 'index_shadow_entity' and kw.get('equal') or event in quiet:
        return
    real(event, **kw)


b.emit = x.emit = emit


def no_persist(db, ticker):
    db.execute('DROP TABLE IF EXISTS pg_temp.index_stage_new_c,pg_temp.index_stage_new_d')


b.persist_stage = no_persist
p = json.load(open('params.json'))


def marks(db):
    out = {}
    for f, t in b.BASE.items():
        dc = 'date' if f in (1, 2, 3) else 'trade_date'
        r = db.execute(f'SELECT count(*) AS n, max(xmin::text::bigint) AS at FROM public."{t}_INDEX" WHERE {dc} >= %s',
                       (min(p['from_dates']),)).fetchone()
        out[t] = [r['n'], str(r['at'])]
    r = db.execute('SELECT (SELECT count(*) FROM index_stage.collapsed) AS c, count(*) AS d, max(xmin::text::bigint) AS at FROM index_stage.staged_date').fetchone()
    out['index_stage'] = [r['c'], r['d'], str(r['at'])]
    return out


ok = True
with x.open_connection() as db:
    before = marks(db)
    entities = x.load_entities(db, p.get('tickers'))
for text in p['from_dates']:
    since = date.fromisoformat(text)
    ihsg = b.shadow_ihsg('IHSG', date(2026, 8, 31), since)
    with x.open_connection() as db:
        ents = [dict(e) for e in entities]
        for e in ents:
            x.lock(db, e['ticker'])
        plan = x.plan(db, ents, None, since)
        rest = x.shadow_entities(db, plan['entities'], plan, 25, p['connections'], x.open_connection)
    for name, r in (('IHSG', ihsg), ('entities', rest)):
        stored = len(r['stored_warmup'])
        good = r['equal'] and (stored == r['entities'] or not p.get('require_stored'))
        ok &= good
        print('OUT ' + json.dumps({'from': text, 'what': name, 'pass': good, 'equal': r['equal'], 'entities': r['entities'],
                                   'stored_route': stored, 'raw_route': r['raw_warmup'], 'seconds': r['seconds'],
                                   'differing': r['differing'], 'errors': r['errors'], 'moved': r['moved_from_date'],
                                   'would_remove': r['would_remove_stored_rows'], 'tables': r['tables']}), flush=True)
with x.open_connection() as db:
    after = marks(db)
print('OUT ' + json.dumps({'unchanged': after == before, 'before': before, 'after': after}))
ok &= after == before
print('VERDICT ' + ('PASS' if ok else 'FAIL'))
print('JOB_DONE')
