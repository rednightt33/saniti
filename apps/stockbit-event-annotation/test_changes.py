"""EXEC-CORP-ACTION F2 (the user 2026-11-30, decision A): what a round changed, counted before the upsert (job.changes),
on a throwaway Postgres (STOCKBIT_TEST_POSTGRES_URL; skipped without it)."""
import os
import uuid

import pytest

psycopg = pytest.importorskip('psycopg')
from psycopg.types.json import Jsonb  # noqa: E402

import job  # noqa: E402

URL = os.environ.get('STOCKBIT_TEST_POSTGRES_URL')
pytestmark = pytest.mark.skipif(not URL, reason='STOCKBIT_TEST_POSTGRES_URL is not set (a throwaway Postgres)')


@pytest.fixture
def cur():
    name = 'sb_' + uuid.uuid4().hex[:10]
    with psycopg.connect(URL, autocommit=True) as admin:
        admin.execute(f'CREATE DATABASE {name}')
    conn = psycopg.connect(URL.rsplit('/', 1)[0] + '/' + name)
    c = conn.cursor()
    c.execute("""CREATE TABLE public.stockbit_corporate_action (corporate_action_key text PRIMARY KEY, action_type text,
                 ex_date date, cum_date date, source_payload jsonb)""")
    c.execute("CREATE TABLE public.idx_event_annotation_terms_map (action_type text, target_column text, payload_key text)")
    c.execute("INSERT INTO public.idx_event_annotation_terms_map VALUES ('DIVIDEND', 'amount_per_share', 'dividend_value')")
    rows = [('dividend:1', 'DIVIDEND', '2026-01-02', '2025-12-30', {'dividend_value': '25', 'lastprice': '6400'}),
            ('dividend:2', 'DIVIDEND', '2026-02-02', '2026-01-30', {'dividend_value': '10', 'lastprice': '330'}),
            ('dividend:3', 'DIVIDEND', '2026-03-02', '2026-02-27', {'dividend_value': '5', 'lastprice': '90'})]
    for r in rows:
        c.execute('INSERT INTO public.stockbit_corporate_action VALUES (%s, %s, %s, %s, %s)', (*r[:4], Jsonb(r[4])))
    c.execute('CREATE TEMP TABLE stage_ca AS SELECT * FROM public.stockbit_corporate_action WITH NO DATA')
    pulled = [('dividend:1', 'DIVIDEND', '2026-01-02', '2025-12-30', {'dividend_value': '25', 'lastprice': '6475'}),   # price only
              ('dividend:2', 'DIVIDEND', '2026-02-03', '2026-01-30', {'dividend_value': '12', 'lastprice': '330'}),    # terms
              ('dividend:3', 'DIVIDEND', '2026-03-02', '2026-02-27', {'dividend_value': '5', 'lastprice': '90'}),      # same
              ('dividend:4', 'DIVIDEND', '2026-04-01', '2026-03-31', {'dividend_value': '7'})]                         # new
    for r in pulled:
        c.execute('INSERT INTO stage_ca VALUES (%s, %s, %s, %s, %s)', (*r[:4], Jsonb(r[4])))
    yield c
    conn.close()
    with psycopg.connect(URL, autocommit=True) as admin:
        admin.execute(f'DROP DATABASE {name} WITH (FORCE)')


def test_a_round_names_the_columns_and_keys_it_changed_and_the_rows_whose_terms_changed(cur):
    out = job.changes(cur, 'public.stockbit_corporate_action', 'stage_ca', 'corporate_action_key',
                      ['action_type', 'ex_date', 'cum_date', 'source_payload'])
    assert out['changed_columns'] == {'ex_date': 1, 'source_payload': 2}          # the new row is not a change
    assert out['changed_payload_keys'] == {'dividend_value': 1, 'lastprice': 1}
    assert out['changed_terms'] == 1                      # dividend:2 (ex date and amount); a last price alone is not terms


def test_the_insider_table_has_no_terms_count(cur):
    cur.execute('CREATE TABLE public.stockbit_insider_transaction AS SELECT * FROM public.stockbit_corporate_action')
    out = job.changes(cur, 'public.stockbit_insider_transaction', 'stage_ca', 'corporate_action_key', ['action_type'])
    assert 'changed_terms' not in out and out['changed_columns'] == {}           # action_type unchanged


def test_a_changed_instrument_or_role_is_a_change_of_terms(cur):
    """ca-check1 D-8: the ticker, the instrument code and the date's role are terms too."""
    cur.execute('ALTER TABLE public.stockbit_corporate_action ADD COLUMN instrument_code text')
    cur.execute('ALTER TABLE stage_ca ADD COLUMN instrument_code text')
    cur.execute("UPDATE stage_ca SET instrument_code = 'AAAAZPCQ7A' WHERE corporate_action_key = 'dividend:3'")
    out = job.changes(cur, 'public.stockbit_corporate_action', 'stage_ca', 'corporate_action_key',
                      ['action_type', 'ex_date', 'cum_date', 'source_payload', 'instrument_code'])
    assert out['changed_columns']['instrument_code'] == 1
    assert out['changed_terms'] == 2                      # dividend:2 (dates, amount) and dividend:3 (instrument)
