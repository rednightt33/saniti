"""EXEC-BROKER-PNL, CONTRACT.md section 4 ("The page's TypeScript walk (stock window, Custom) is tested against the SQL
rows of one stock on dev"): read-only. For a few real stocks, this job reads from dev what the page's stock window reads
(the final daily prices and the Regular-board broker rows of Feature 05 since 2025-01-02, the same table the Terminal's
broker files come from) and the rows refresh_feature_09 stored (Feature_09_Broker_Position for each broker-side,
Feature_09_Broker_Stock for the stock, investor all and show all), then runs the page's own model (model.mjs, bundled
from apps/edge-bff/broker_pnl/src/model.ts by run.sh) over the same inputs in node (check.mjs) and prints the largest
differences. One READ ONLY transaction; nothing is written. Prints OUT <name> <json> and VERDICT."""
import json
import os
import subprocess

import psycopg

P = json.load(open('params.json'))
TICKERS, PERIODS = P.get('tickers', ['BBCA', 'GOTO', 'TLKM', 'ANTM']), P.get('periods', ['3M', 'YTD'])
FROM = '2025-01-02'


def out(name, value):
    print('OUT ' + name + ' ' + json.dumps(value, default=str, ensure_ascii=False), flush=True)


with psycopg.connect(os.environ['DATABASE_URL'], connect_timeout=30, application_name='broker-pnl-walk-check') as c:
    c.execute('SET TRANSACTION READ ONLY')
    c.execute("SET statement_timeout = '120s'")
    as_of = c.execute('SELECT max(as_of) FROM public."Feature_09_Broker_Position"').fetchone()[0]
    out('as_of', as_of)
    docs = []
    for t in TICKERS:
        price = c.execute('SELECT date::text, open::float8, high::float8, low::float8, close::float8 FROM public."Price_Stock_Indonesia_IDX" '
                          "WHERE ticker = %s AND timeframe = 'Daily' AND is_final AND date BETWEEN %s AND %s ORDER BY date",
                          (t, FROM, as_of)).fetchall()
        broker = c.execute('SELECT trade_date::text, broker, investor_type, buy_value::float8, sell_value::float8, buy_lots::float8, '
                           'sell_lots::float8 FROM public."Feature_05_Foreign_Domestic_Broker_Detail" '
                           "WHERE ticker = %s AND market_board = 'Regular' AND trade_date BETWEEN %s AND %s "
                           'ORDER BY trade_date, broker, investor_type', (t, FROM, as_of)).fetchall()
        per = {}
        for k in PERIODS:
            pos = c.execute('SELECT period_start::text, broker, investor_type, inv_lots, avg_cost, buy_lots, buy_value, sell_lots, sell_value, '
                            'realized_value, dip_buy, dip_sell, rally_buy, rally_sell, net_value, status, behaviour, unrealized_value '
                            'FROM public."Feature_09_Broker_Position" WHERE as_of = %s AND period_key = %s AND ticker = %s',
                            (as_of, k, t)).fetchall()
            stock = c.execute('SELECT period_start::text, sides, n_uw, n_pf, uw_loss, uw_cost, pf_gain, pf_cost, realized, nearest_cost, '
                              'held_lots, held_cost, unrealized, group_net_lots, net_value, traded_value, up_share, corr, price_change, last_close '
                              'FROM public."Feature_09_Broker_Stock" WHERE as_of = %s AND period_key = %s AND ticker = %s '
                              "AND investor_key = 'all' AND show_key = 'all'", (as_of, k, t)).fetchone()
            per[k] = {'positions': pos, 'stock': stock}
        out('read_' + t, {'prices': len(price), 'broker_rows': len(broker), **{k: len(v['positions']) for k, v in per.items()}})
        docs.append({'ticker': t, 'price': price, 'broker': broker, 'periods': per})
json.dump({'as_of': str(as_of), 'stocks': docs}, open('input.json', 'w'), default=str)
r = subprocess.run(['node', 'check.mjs', 'input.json'], capture_output=True, text=True, timeout=600)
print(r.stdout, flush=True)
if r.returncode:
    print('ERR node ' + r.stderr[-2000:], flush=True)
print('JOB_DONE WALK_CHECK', flush=True)
