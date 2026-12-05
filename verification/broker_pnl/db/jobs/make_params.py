"""EXEC-BROKER-PNL P1: writes the params of the dev jobs of migration 20261206_001 (scripts/onboarding/migration_job.py:
DRYRUN, then APPLY; their probes are read-only and bounded: one stock, BBCA, over the 3M window ending 2026-11-09).

python verification/broker_pnl/db/jobs/make_params.py   (writes params_dryrun.json and params_apply.json beside it;
                                                         terminal-api's venv: figures_bodies.json holds its Custom SQL)
"""
import json
import re
from pathlib import Path

HERE = Path(__file__).resolve().parent
MIGRATION = '20261206_001_feature_09_broker_position.sql'
AS_OF, FROM_3M = '2026-11-09', '2026-08-11'        # the broker date and the 3M start of the P0 measurement (job e2b84afb)
F09 = "LIKE 'Feature\\_09\\_Broker\\_%'"
PROBES = [
    ['objects', None,
     "SELECT to_regclass('public.\"Feature_09_Broker_Basis\"') IS NOT NULL, to_regclass('public.\"Feature_09_Broker_Position\"') IS NOT NULL, "
     "to_regclass('public.\"Feature_09_Broker_Series\"') IS NOT NULL, to_regclass('public.\"Feature_09_Broker_Stock\"') IS NOT NULL, "
     "to_regprocedure('public.feature_09_positions(date, date, text[])') IS NOT NULL, "
     "to_regprocedure('public.feature_09_aggregate(text, text, text, text[], text)') IS NOT NULL, "
     "to_regprocedure('public.refresh_feature_09(date, jsonb)') IS NOT NULL, (SELECT count(*) FROM pg_roles WHERE rolname = 'broker_pnl_refresher')"],
    ['catalog', None,
     f'SELECT (SELECT count(*) FROM public."Table_Catalog" WHERE table_name {F09}), '
     f'(SELECT count(*) FROM public."Column_Catalog" WHERE table_name {F09}), '
     f'(SELECT count(*) FROM public."Feature_Catalog" WHERE feature_table {F09} AND is_active '
     "AND semantic_review_status = 'CALCULATION_VERIFIED')"],
    ['grants', None,
     "SELECT has_function_privilege('terminal_publisher_login', 'public.refresh_feature_09(date, jsonb)', 'EXECUTE'), "
     "has_function_privilege('terminal_market_reader', 'public.refresh_feature_09(date, jsonb)', 'EXECUTE'), "
     "has_function_privilege('terminal_api_login', 'public.feature_09_aggregate(text, text, text, text[], text)', 'EXECUTE'), "
     "has_table_privilege('terminal_api_login', 'public.\"Feature_09_Broker_Stock\"', 'SELECT'), "
     "has_table_privilege('market_ai_sql_reader', 'public.\"Feature_09_Broker_Position\"', 'SELECT'), "
     "has_function_privilege('market_ai_sql_reader', 'public.feature_09_aggregate(text, text, text, text[], text)', 'EXECUTE')"],
    ['sessions_since_2025', None,
     f"SELECT cardinality(s), s[1], s[cardinality(s)] FROM (SELECT public.feature_09_sessions('2025-01-02', '{AS_OF}') AS s) x"],
    ['presets', None,
     "SELECT s[cardinality(s) - 19], s[cardinality(s) - 20], s[cardinality(s) - 62], s[cardinality(s) - 125], "
     f"(SELECT min(d) FROM unnest(s) d WHERE d >= '2026-01-01') FROM (SELECT public.feature_09_sessions(DATE '{AS_OF}' - 400, '{AS_OF}') AS s) x"],
    ['bbca_3m_positions', None,
     "SELECT count(*), count(*) FILTER (WHERE inv_lots > 0), count(*) FILTER (WHERE status = 'uw'), count(*) FILTER (WHERE status = 'pf'), "
     "count(*) FILTER (WHERE status = 'flat'), round(sum(net_value)::numeric), round(sum(unrealized_value)::numeric), "
     f"round(sum(realized_value)::numeric), min(last_close), min(period_start) FROM public.feature_09_positions('{FROM_3M}', '{AS_OF}', ARRAY['BBCA'])"],
    ['bbca_3m_top', None,
     "SELECT broker, investor_type, inv_lots, round(avg_cost::numeric, 2), status, behaviour, round(unrealized_value::numeric) "
     f"FROM public.feature_09_positions('{FROM_3M}', '{AS_OF}', ARRAY['BBCA']) ORDER BY inv_lots DESC LIMIT 5"],
    ['bbca_3m_days', None,
     "SELECT ticker, sessions, last_close, round(price_change::numeric, 6), round(traded_value::numeric), cardinality(daily_return), "
     "(SELECT count(*) FROM unnest(daily_return) r WHERE r IS NULL) "
     f"FROM public.feature_09_stock_days('{FROM_3M}', '{AS_OF}', ARRAY['BBCA'])"],
    ['bbca_3m_as_reader', 'terminal_market_reader',
     f"SELECT count(*) FROM public.feature_09_positions('{FROM_3M}', '{AS_OF}', ARRAY['BBCA'])"],
    ['refresh_as_reader_refused', 'terminal_market_reader', f"SELECT * FROM public.refresh_feature_09('{AS_OF}', NULL)"],
]

def figures_body(period, brokers, behaviour):
    """The SQL of feature_09_stock_figures as the migration defines it, its parameters replaced by literals (EXPLAIN of a
    function call shows one Function Scan; this shows the plan of its statement)."""
    text = (HERE.parents[3] / 'database/migrations' / MIGRATION).read_text()
    body = re.search(r'CREATE FUNCTION public\.feature_09_stock_figures\(.*?AS \$function\$.*?RETURN QUERY(.*?);\s*END\s*\$function\$',
                     text, re.S).group(1)
    lit = {'p_as_of': f"DATE '{AS_OF}'", 'p_period': f"'{period}'", 'p_investors': "ARRAY['all']", 'p_shows': "ARRAY['all']",
           'p_brokers': ('ARRAY[' + ', '.join(f"'{b}'" for b in brokers) + ']::text[]') if brokers else 'NULL::text[]',
           'p_behaviour': f"'{behaviour}'"}
    body = re.sub(r'\b(p_as_of|p_period|p_investors|p_shows|p_brokers|p_behaviour)\b', lambda m: lit[m.group(1)], body)
    return '\n'.join(line.split('--')[0].rstrip() for line in body.splitlines())


# DRYRUN with the refresh: the migration and the refresh in the one rehearsal transaction (rolled back), the refresh's
# timings per period, the tables' sizes and the plans of feature_09_aggregate (a broker pick of 3; one behaviour)
REFRESH_PROBES = [
    ['work_mem', None, "SELECT set_config('work_mem', '64MB', true), set_config('statement_timeout', '900s', true)"],
    ['refresh', None, f"SELECT * FROM public.refresh_feature_09('{AS_OF}', '[]'::jsonb)"],
    ['sizes', None, "SELECT c.relname, pg_total_relation_size(c.oid), c.reltuples FROM pg_class c WHERE c.relname LIKE 'Feature\\_09\\_Broker\\_%' "
                    "AND c.relkind = 'r' ORDER BY 1"],
    ['rows', None, "SELECT period_key, count(*), count(*) FILTER (WHERE status = 'uw'), sum(cardinality(day_index)) "
                   "FROM public.\"Feature_09_Broker_Position\" GROUP BY 1 ORDER BY 1"],
    ['bbca_3m_stock', None, "SELECT investor_key, show_key, sides, n_uw, n_pf, round(uw_loss::numeric), round(net_value::numeric), "
                            "round(up_share::numeric, 4), round(corr::numeric, 4), round(price_change::numeric, 4) "
                            "FROM public.\"Feature_09_Broker_Stock\" WHERE period_key = '3M' AND ticker = 'BBCA' AND show_key = 'all'"],
    ['top_uw_3m', None, "SELECT ticker, n_uw, round(uw_loss::numeric), round((uw_loss / nullif(uw_cost, 0))::numeric, 4) "
                        "FROM public.\"Feature_09_Broker_Stock\" WHERE period_key = '3M' AND investor_key = 'all' AND show_key = 'all' "
                        "ORDER BY uw_loss LIMIT 5"],
    ['explain_call_brokers_3m', None, "EXPLAIN (ANALYZE, BUFFERS) SELECT * FROM public.feature_09_aggregate('3M', 'all', 'all', "
                                      "ARRAY['YP', 'CC', 'PD'], 'all')"],
    ['explain_call_behaviour_ytd', None, "EXPLAIN (ANALYZE, BUFFERS) SELECT * FROM public.feature_09_aggregate('YTD', 'all', 'all', "
                                         "NULL, 'dipadd')"],
    # the function's own settings (SET jit = off, enable_nestloop = off) for the statement EXPLAINed outside it
    ['fn_settings', None, "SELECT set_config('jit', 'off', true), set_config('enable_nestloop', 'off', true)"],
    ['explain_body_brokers_3m', None, 'EXPLAIN (ANALYZE, BUFFERS) ' + '{BROKERS}'],
    ['explain_body_behaviour_ytd', None, 'EXPLAIN (ANALYZE, BUFFERS) ' + '{BEHAVIOUR}'],
]

if __name__ == '__main__':
    for mode in ('DRYRUN', 'APPLY'):
        (HERE / f'params_{mode.lower()}.json').write_text(json.dumps({'mode': mode, 'migrations': [MIGRATION], 'probes': PROBES},
                                                                     indent=1) + '\n')
    body = {'{BROKERS}': figures_body('3M', ['YP', 'CC', 'PD'], 'all'), '{BEHAVIOUR}': figures_body('YTD', None, 'dipadd')}
    extra = [[n, r, s.replace('{BROKERS}', body['{BROKERS}']).replace('{BEHAVIOUR}', body['{BEHAVIOUR}'])] for n, r, s in REFRESH_PROBES]
    # the refresh job (refresh_job.py) after APPLY: its params and the statements of its EXPLAIN probes
    (HERE / 'params_refresh.json').write_text(json.dumps({'as_of': AS_OF}) + '\n')
    # terminal-api's Custom statements (apps/terminal-api/app/broker_pnl.py; run this script with terminal-api's venv)
    import sys
    sys.path.insert(0, str(HERE.parents[3] / 'apps/terminal-api'))
    from app import broker_pnl as tapi
    (HERE / 'figures_bodies.json').write_text(json.dumps({'brokers_3m': body['{BROKERS}'], 'behaviour_ytd': body['{BEHAVIOUR}'],
                                                          'custom_sides': tapi.CUSTOM_SIDES_SQL,
                                                          'custom_stocks': tapi.CUSTOM_STOCKS_SQL,
                                                          'sessions': tapi.SESSIONS_SQL}, indent=1) + '\n')
    (HERE / 'params_dryrun_refresh.json').write_text(json.dumps({'mode': 'DRYRUN', 'migrations': [MIGRATION],
                                                                 'probes': PROBES[:2] + extra}, indent=1) + '\n')
    print('written', sorted(p.name for p in HERE.glob('params_*.json')))
