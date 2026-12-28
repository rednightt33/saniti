"""What the page of the owner shows of every trader (edge-bff asks for it, /v1/state). Read only."""
from ..reading import WORDS, said
from .desk import WIB
from .rules import open_value

CLOSED, DECISIONS = 200, 100


def secs(t):
    return None if t is None else int(t.timestamp())


async def rows(c, statement, *args):
    return await (await c.execute(statement, args)).fetchall()


def record(closed):
    """what the closed trades made; the profit factor is None without a loss"""
    r = [t['result_r'] for t in closed]
    won, lost = sum(v for v in r if v > 0), -sum(v for v in r if v <= 0)
    return {'trades': len(r), 'won': sum(1 for v in r if v > 0), 'average_r': sum(r) / len(r) if r else None, 'profit_factor': won / lost if lost > 0 else None}


def trade_out(t, names):
    out = {k: t[k] for k in ('trade_id', 'decision_id', 'ticker', 'side', 'status', 'tested', 'risk_pct', 'entry', 'quantity', 'risk_usd', 'leverage', 'stop', 'first_stop', 'target', 'price', 'exit', 'ended_by', 'result_usd', 'result_r')}
    out.update(strategy=names.get(t['strategy_id']), created_at=secs(t['created_at']), entry_at=secs(t['entry_at']), ended_at=secs(t['ended_at']), closing=t['close_from'] is not None)
    if t['status'] == 'open':
        out['result_usd'] = open_value(t['side'], t['quantity'], t['entry'], t['price'], t['funding_usd'])
        out['result_r'] = out['result_usd'] / t['risk_usd']
    return out


async def of(c, trader, desk, late):
    acc = (await rows(c, 'SELECT * FROM ai_trader.account WHERE trader = %s', trader))
    if not acc:
        return None
    acc, now = acc[0], desk.now()
    eng = (await rows(c, 'SELECT * FROM ai_trader.engine WHERE trader = %s', trader))[0]
    strategies = await rows(c, 'SELECT strategy_id, name, version, status, rules, reason, experiments, created_at FROM ai_trader.strategy WHERE trader = %s ORDER BY strategy_id DESC', trader)
    names = {s['strategy_id']: f'{s["name"]} v{s["version"]}' for s in strategies}
    alive = await rows(c, "SELECT * FROM ai_trader.trade WHERE trader = %s AND status IN ('entering', 'open') ORDER BY trade_id DESC", trader)
    closed = await rows(c, "SELECT * FROM ai_trader.trade WHERE trader = %s AND status = 'closed' ORDER BY ended_at DESC, trade_id DESC", trader)
    decisions = await rows(c, '''SELECT d.*, h.done, h.words, r.run_id, r.reasons AS woke, r.session_url FROM ai_trader.decision d LEFT JOIN ai_trader.handled h USING (decision_id)
        LEFT JOIN LATERAL (SELECT run_id, reasons, session_url FROM ai_trader.run r WHERE r.trader = d.trader AND r.state <> 'refused' AND r.called_at <= d.created_at AND r.called_at > d.created_at - interval '1 hour'
        ORDER BY r.run_id DESC LIMIT 1) r ON true WHERE d.trader = %s ORDER BY d.decision_id DESC LIMIT %s''', trader, DECISIONS)
    latest = decisions[0] if decisions else None
    calls = (await rows(c, """SELECT count(*) FILTER (WHERE called_at > %s - interval '1 hour') AS hour, count(*) FILTER (WHERE called_at > %s - interval '1 day') AS day, max(called_at) AS last,
        coalesce(bool_or(state = 'called'), false) AS thinking FROM ai_trader.run WHERE trader = %s AND state <> 'refused'""", now, now, trader))[0]
    tests = await rows(c, 'SELECT e.experiment_id, e.hypothesis, e.tickers::text[] AS tickers, e.timeframe, e.created_at, r.verdict, r.trades, r.win_rate_pct, r.average_net_pct, r.note FROM ai_trader.experiment e LEFT JOIN ai_trader.experiment_result r '
                       'USING (experiment_id) WHERE e.trader = %s ORDER BY e.experiment_id DESC LIMIT 50', trader)
    due = await desk.next_check(c, acc, latest)
    balance = acc['start_balance'] + sum(t['result_usd'] for t in closed)
    live = [trade_out(t, names) for t in alive]
    today = now.astimezone(WIB).replace(hour=0, minute=0, second=0, microsecond=0)
    seen = eng['waiting'].get('seen', []) if latest and eng['waiting'].get('of') == latest['decision_id'] else []
    return {
        'trader': trader, 'paused': acc['paused'], 'connected': desk.caller.connected(trader), 'read_at': secs(eng['ticked_at']), 'trouble': eng['trouble'], 'hold_until': secs(eng['hold_until']),
        # the coins it holds or waits for
        'prices_late': late({t['ticker'] for t in alive} | {w['ticker'] for w in (latest['wake'] if latest else [])}),
        'limits': {k: acc[k] for k in ('start_balance', 'risk_pct', 'max_open', 'day_loss_pct', 'max_leverage', 'calls_per_hour', 'rest_minutes', 'must_be_tested')},
        'calls': {'hour': calls['hour'], 'day': calls['day'], 'last': secs(calls['last']), 'thinking': calls['thinking']}, 'next_check': secs(due[0]),
        'balance': balance, 'value': balance + sum(t['result_usd'] for t in live if t['status'] == 'open'), 'today_usd': sum(t['result_usd'] for t in closed if t['ended_at'] >= today),
        'record': record(closed), 'record_tested': record([t for t in closed if t['tested']]), 'record_untested': record([t for t in closed if not t['tested']]),
        'points': [[secs(p['at']), p['value'], p['btc']] for p in await rows(c, "SELECT at, value, btc FROM ai_trader.equity WHERE trader = %s AND at > %s - interval '90 days' ORDER BY at", trader, now)],
        'open': live, 'closed': [trade_out(t, names) for t in closed[:CLOSED]],
        'waiting': [{'words': said(w), 'ticker': w['ticker'], 'timeframe': w['timeframe'], 'op': WORDS[w['op']], 'level': w['level'], 'value': s and s['value'], 'met': bool(s and s['met'])}
                    for w, s in zip(latest['wake'] if latest else [], seen or [None] * 10)],
        'decisions': [{**{k: d[k] for k in ('decision_id', 'action', 'ticker', 'side', 'price', 'stop', 'target', 'risk_pct', 'reasons', 'next_check_minutes', 'done', 'words', 'woke')}, 'at': secs(d['created_at']),
                       # a link of the page: the AI's own session and nothing else
                       'session_url': d['session_url'] if (d['session_url'] or '').startswith('https://claude.ai/') else None,
                       'strategy': names.get(d['strategy_id']), 'wake': [said(w) for w in d['wake']]} for d in decisions],
        'strategies': [{**{k: s[k] for k in ('name', 'version', 'status', 'rules', 'reason', 'experiments')}, 'at': secs(s['created_at'])} for i, s in enumerate(strategies) if s['name'] not in {q['name'] for q in strategies[:i]}],
        'experiments': [{**{k: e[k] for k in ('experiment_id', 'hypothesis', 'tickers', 'timeframe', 'verdict', 'trades', 'win_rate_pct', 'average_net_pct', 'note')}, 'at': secs(e['created_at'])} for e in tests]}
