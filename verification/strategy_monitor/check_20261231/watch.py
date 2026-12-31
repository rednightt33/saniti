"""Agent 2's clock (the check of 2026-12-31): reads the database once a second around the closes of 5-minute, 1h and 4h candles and says when a close was first seen as read (edge_bff.strategy_engine.candle_at), and any new trade or Telegram message.
Read only, a few rows a second. params.json: {"minutes": 25}."""
import datetime as dt, json, os, time
import psycopg
from psycopg.rows import dict_row
minutes = json.load(open('/job/params.json')).get('minutes', 20); end = time.time() + minutes * 60; was, trades, sent = {}, {}, {}
say = lambda *a: print(*a, flush=True)      # noqa: E731
with psycopg.connect(os.environ['DATABASE_URL'], options='-c default_transaction_read_only=on -c statement_timeout=5000', row_factory=dict_row, autocommit=True) as c:
    say('START', c.execute('SELECT now() AS t').fetchone()['t'], 'behind this clock by', round(time.time() - c.execute('SELECT extract(epoch FROM clock_timestamp())::float8 AS t').fetchone()['t'], 3), 's')
    while time.time() < end:
        t0 = time.time(); now = c.execute('SELECT extract(epoch FROM clock_timestamp())::float8 AS t').fetchone()['t']
        for r in c.execute('SELECT ticker, extract(epoch FROM candle_at)::float8 AS at FROM edge_bff.strategy_engine').fetchall():
            if was.get(r['ticker']) not in (None, r['at']):
                close = r['at'] + 300; say('CANDLE', r['ticker'][7:], 'close', dt.datetime.fromtimestamp(close, dt.timezone.utc).strftime('%H:%M'), 'read after', round(now - close, 1), 's')
            was[r['ticker']] = r['at']
        for r in c.execute('SELECT trade_id, setup, ticker, side, status, skipped_for, signal_at, seen_at, entry_at, entry, stop, target, ended_at, ended_by FROM edge_bff.strategy_trades ORDER BY trade_id DESC LIMIT 30').fetchall():
            k = (r['status'], r['skipped_for'])
            if trades.get(r['trade_id'], k if not trades.get('ready') else None) != k: say('TRADE', round(now, 1), json.dumps(r, default=str))
            trades[r['trade_id']] = k
        trades['ready'] = True
        for r in c.execute("SELECT outbox_id, firing_id, status, created_at, sent_at FROM edge_bff.telegram_outbox WHERE firing_id LIKE 'strategy:%' ORDER BY outbox_id DESC LIMIT 20").fetchall():
            if sent.get(r['outbox_id'], r['status'] if not sent.get('ready') else None) != r['status']: say('MESSAGE', round(now, 1), json.dumps(r, default=str))
            sent[r['outbox_id']] = r['status']
        sent['ready'] = True
        time.sleep(max(0, 1 - (time.time() - t0)))
say('JOB_DONE')
