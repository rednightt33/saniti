"""What the page of the owner shows of every trader (edge-bff asks for it, /v1/state). Read only."""
from .. import alarms
from ..checks import HANDED, sought
from ..replayed import whole
from .desk import LATEST, midnight
from .rules import open_value

CLOSED, DECISIONS, SILENT, THEMES = 200, 100, 2, 30                     # SILENT: so many calls in a row that brought nothing are a trouble the owner is told of
WHY_DAYS, WHY_SHOWN = 2, 50                                 # a trade carries its reasons while it lives and this long after its end: what is told of it (edge-bff's messages) needs no list of decisions, which holds only the newest. And so many of the newest that ended: the page opens them
NOT_FOLLOWED_S = 900                                        # an open trade that is this far behind the newest candle of its coin, whatever the cause. A coin nobody trades has no newer one


def secs(t):
    return None if t is None else int(t.timestamp())


async def rows(c, statement, *args):
    return await (await c.execute(statement, args)).fetchall()


def record(closed):
    """what the closed trades made; the profit factor is None without a loss"""
    r = [t['result_r'] for t in closed]
    won, lost = sum(v for v in r if v > 0), -sum(v for v in r if v <= 0)
    return {'trades': len(r), 'won': sum(1 for v in r if v > 0), 'average_r': sum(r) / len(r) if r else None, 'profit_factor': won / lost if lost > 0 else None}


def trade_out(t, names, why, learned={}):
    out = {k: t[k] for k in ('trade_id', 'decision_id', 'ticker', 'side', 'status', 'tested', 'risk_pct', 'hold_hours', 'near_stop_pct', 'near_target_pct', 'enter_at', 'entry', 'quantity', 'risk_usd', 'leverage', 'stop', 'first_stop', 'target', 'price', 'exit', 'ended_by', 'result_usd', 'result_r')}
    out.update(strategy=names.get(t['strategy_id']), created_at=secs(t['created_at']), enter_until=secs(t['enter_until']), entry_at=secs(t['entry_at']), ended_at=secs(t['ended_at']), closing=t['close_from'] is not None, why=why.get(t['trade_id']))
    if t['status'] == 'open':
        out['result_usd'] = open_value(t['side'], t['quantity'], t['entry'], t['price'], t['funding_usd'])
        out['result_r'] = out['result_usd'] / t['risk_usd']
    if t['status'] == 'closed':
        out['learned'] = learned.get(t['trade_id'])
    return out


async def learned_of(c, trader):
    """{trade: why it ended so and when that was written, by its own AI, the newest of it}. The words are read when the trade is opened (main.py get_entry)"""
    return {r['trade_id']: {'cause': r['cause'], 'at': secs(r['created_at'])} for r in await rows(c, 'SELECT DISTINCT ON (trade_id) trade_id, cause, created_at FROM ai_trader.note WHERE trader = %s AND trade_id IS NOT NULL ORDER BY trade_id, note_id DESC', trader)}


async def lessons(c, trader, trade_id):
    """what the AI of a trade wrote of it once it had ended, the oldest first: it looks again some days later"""
    return [{'cause': r['cause'], 'text': r['text'], 'at': secs(r['created_at'])} for r in await rows(c, 'SELECT cause, text, created_at FROM ai_trader.note WHERE trader = %s AND trade_id = %s ORDER BY note_id', trader, trade_id)]


def measured(c, v, catalog):
    """what a condition reads, for a page that writes it for a person: the figure's short name, its kind and unit, all by the catalog, so an indicator that joins needs nothing here. None: the catalog does not know it, the words stand"""
    item, out = alarms.out_of(c, catalog)
    if not out and c['indicator'] != alarms.PRICE or any(c.get(k) for k in ('over', 'than', 'within', 'output' if c['indicator'] == alarms.PRICE else 'than')):
        return None                                         # a rule over candles or against another figure: its words say it
    name, kind, unit, below = 'Price', 'price', '', False
    if out:
        name, _, bracket = out['label'].partition(' (')
        bracket, contract, kind = bracket.rstrip(')'), item['group'] == 'Contract', out['kind']
        if bracket and not contract and bracket[0] != '%':
            name, bracket = out['label'], ''                # "WT1 (up)": no unit but a part of the name
        unit, below = bracket.split(', ')[0], 'written below zero' in bracket
        unit = '%' if kind in ('line', 'compound') or not unit and not contract and kind == 'figure' and item.get('unit', '').startswith('percent') else unit
        if len(item['outs']) == 1 and not contract:         # EMA 20, RSI 14: by its letters where the label is those, else by its whole name
            length = item['params'].get('length')
            name = (name if name.isalnum() and name.isupper() else item['name']) + (f' {length}' if length else '')
        elif not contract and name != item['name']:         # "Signal" says nothing without the MACD it is of; what a contract's figure is called says it all
            name = f'{item["name"]}: {name[0].lower() + name[1:] if name[1:2].islower() else name}'
    return {'name': name, 'kind': kind, 'unit': unit, 'below_zero': below, 'timeframe': c.get('timeframe'), 'compare': c['compare'], 'op': c['op'], 'level': c['level'], 'value': v}


def alarm_out(a, desk, catalog):
    """one alarm with the coin that is nearest to ringing it: the most conditions true"""
    seen = desk.checked.get(str(a['alarm_id']), {})
    coins = [{'ticker': x['ticker'], **x['closes'][-1]} for x in seen.get('coins', []) if x['closes']]
    k = max(coins, key=lambda x: sum(x['each']), default=None)
    return {**{q: a[q] for q in ('name', 'timeframe', 'match', 'quiet_minutes', 'once', 'reason', 'past', 'rings', 'trades', 'last_coins')}, 'version': a['strategy_version'] or a['version'], 'coins': a['coins'], 'at': secs(a['created_at']), 'last': secs(a['last']),
            'error': seen.get('error'), 'coin': k and k['ticker'], 'met': sum(1 for x in coins if x['met']),
            'conditions': [{'words': alarms.said(q, catalog), 'met': bool(k and k['each'][i]), 'coin': q.get('ticker'), 'now': alarms.number(p, k['now'][i], catalog) if k else None, 'is': measured(p, k and k['now'][i], catalog)}
                           for i, q in enumerate(a['conditions']) for p in [alarms.which(q, k['by'][i] if k and 'by' in k else 0)]]
            + ([{'words': alarms.first_said(a['setup'], catalog), 'met': bool(k and k['each'][-1]), 'coin': None, 'now': None, 'is': None}] if a.get('setup') else [])}


def figures(ws, catalog):
    return [f'{alarms.named(w, catalog)} {"not read" if w["v"] is None else alarms.number({**w, "compare": "value"}, w["v"], catalog)}' for w in ws or []]


async def reasons(c, trader, now, catalog, shown=()):
    """{trade: why it was opened, what confirmed it, why the AI closed it (None: it did not)}. A trade's own coin is not named again"""
    return {r['trade_id']: {'opened': r['opened'], 'confirmed_by': figures([{**w, 'ticker': None} for w in r['confirmed_by'] or []], catalog), 'closed': r['closed']} for r in await rows(c, '''SELECT t.trade_id, d.reasons AS opened, d.confirmed_by, q.reasons AS closed
        FROM ai_trader.trade t JOIN ai_trader.decision d USING (decision_id) LEFT JOIN LATERAL (SELECT reasons FROM ai_trader.decision q WHERE q.trader = t.trader AND q.trade_id = t.trade_id AND q.action = 'close'
        AND q.created_at = t.close_from LIMIT 1) q ON true WHERE t.trader = %s AND (t.status IN ('entering', 'open') OR t.status = 'closed' AND (t.ended_at > %s - make_interval(days => %s) OR t.trade_id = ANY(%s)))''', trader, now, WHY_DAYS, list(shown))}


def handed(h, catalog):
    """a handoff as one text, with the figures it named"""
    out = [*(f'{title}: {h[k]}' for k, title in HANDED if h[k]), *sought(h)]
    if h['watch']:
        out.append('Figures: ' + '; '.join(figures(h['watch'], catalog)))
    return '\n'.join(out)


# the call something came from: the newest before it, in the same hour
WOKE = """LEFT JOIN LATERAL (SELECT run_id, reasons, session_url FROM ai_trader.run r WHERE r.trader = d.trader AND r.state <> 'refused' AND r.called_at <= d.created_at AND r.called_at > d.created_at - interval '1 hour'
        ORDER BY r.run_id DESC LIMIT 1) r ON true"""


def themes_out(themes, closed):
    """the themes of an AI, newest first, each with what the trades it decided on under it made"""
    out, end = [], None
    for t in themes:
        mine = [x for x in closed if x['created_at'] >= t['created_at'] and (end is None or x['created_at'] < end)]
        out.append({'name': t['name'], 'words': t['words'], 'at': secs(t['created_at']), 'end': secs(end), 'record': {**record(mine), 'usd': sum(x['result_usd'] for x in mine)}})
        end = t['created_at']
    return out


async def known_themes(c):
    """every theme any AI ever had, by its name, in its newest words: what a new one is chosen from"""
    return await rows(c, 'SELECT name, words FROM (SELECT DISTINCT ON (name) name, words, min(theme_id) OVER (PARTITION BY name) AS first FROM ai_trader.theme ORDER BY name, theme_id DESC) t ORDER BY first')


async def wholes(c, ids):
    """{strategy: replayed.whole} of what EDGE counted of these strategies (measured 2026-12-31: 6 ms for all 140)"""
    return {r['strategy_id']: whole(r['sums'] or {}) for r in await rows(c, "SELECT r.strategy_id, (SELECT jsonb_object_agg(k, v -> 'sums') FROM jsonb_each(r.figures -> 'coins') x(k, v)) AS sums FROM ai_trader.replay r WHERE r.strategy_id = ANY(%s) AND r.figures IS NOT NULL", ids)}


def stands(s, met, extreme):
    """whether a strategy runs, and if not, what keeps it from it (the user 2027-01-02: "harus di-remark bahwa strategi ini di hold oleh AI atau tidak"). `met`: the coins it passes on by EDGE's count; `extreme`: whether it holds the extreme a launch asks for"""
    if s['status'] != 'active':
        return 'retired'
    return 'launched' if s['launched'] else 'stopped' if s['held_by'] == 'owner' else 'held' if met and extreme else 'not_passed'


def made(rows):
    """{n, ended, won, sum_r} of trades, or of signals that were followed as if they had been taken"""
    ended = [r['result_r'] for r in rows if r['result_r'] is not None]
    return {'n': len(rows), 'ended': len(ended), 'won': sum(v > 0 for v in ended), 'sum_r': round(sum(ended), 2)}


async def two_counts(c, trader, strategies, closed, alive, together, acc, catalog):
    """{the name of a strategy: how it stands, the trades it made, and what it would have made had it been launched}: the signals its rule gave while it was not, on the coins it passes on (where it passes on none: on all), each followed by
    EDGE to its stop, target or time (study.py). Of earlier versions only those with the same rule. It counts every signal as taken, whatever else stood open"""
    newest, by_id, out = {}, {s['strategy_id']: s for s in strategies}, {}
    for s in strategies:
        newest.setdefault(s['name'], s)
    left = await rows(c, "SELECT strategy_id, ticker::text AS ticker, CASE WHEN ended_by IS NOT NULL THEN result_r END AS result_r FROM ai_trader.signal WHERE trader = %s AND answer = 'passed' AND why_not = 'not_launched' AND strategy_id IS NOT NULL", trader)
    for name, s in newest.items():
        met = (together.get(s['strategy_id']) or {}).get('met') or []
        extreme = not acc['must_extreme'] or not catalog or bool(s['entry'] and alarms.extremes(s['entry'], catalog))
        how = stands(s, met, extreme)
        same = lambda i: by_id[i]['name'] == name and alarms.same_test(by_id[i]['entry'], s['entry'])      # noqa: E731, B023
        would = [g for g in left if g['strategy_id'] in by_id and same(g['strategy_id']) and (not met or g['ticker'] in met)]
        out[name] = {'stands': how, 'held_because': s['held_because'], 'no_extreme': how == 'not_passed' and bool(met) and not extreme, 'actual': made([{'result_r': t['result_r'] if t['status'] == 'closed' else None} for t in (*closed, *alive) if t['strategy_id'] in by_id and by_id[t['strategy_id']]['name'] == name]),
                     'if_launched': made(would) if how in ('held', 'stopped', 'not_passed') and s['entry'] else None}
    return out


async def of(c, trader, desk, late, catalog=None):
    acc = (await rows(c, 'SELECT * FROM ai_trader.account WHERE trader = %s', trader))
    if not acc:
        return None
    acc, now = acc[0], desk.now()
    eng = (await rows(c, 'SELECT * FROM ai_trader.engine WHERE trader = %s', trader))[0]
    strategies = await rows(c, 'SELECT strategy_id, name, version, status, launched, launched_on, rules, reason, experiments, entry, hold_hours, held_by, held_because, created_at FROM ai_trader.strategy WHERE trader = %s ORDER BY strategy_id DESC', trader)
    names = {s['strategy_id']: f'{s["name"]} v{s["version"]}' for s in strategies}
    # what the rule a strategy uses made in its tests, on the coins the strategy runs on: a test tries more coins than that, and its own figures are those of its first rule (ERRORS M1720)
    own = {}
    for r in await rows(c, '''SELECT s.strategy_id, x.experiment_id, x.rule, sum(x.trades)::int AS trades, sum(x.trades * x.win_rate_pct) / nullif(sum(x.trades), 0) AS win_rate_pct, sum(x.trades * x.average_net_pct) / nullif(sum(x.trades), 0) AS average_net_pct,
            sum(x.trades * x.without_signal_pct) / nullif(sum(x.trades) FILTER (WHERE x.without_signal_pct IS NOT NULL), 0) AS without_signal_pct, sum(x.trades * x.ci_low_pct) / nullif(sum(x.trades) FILTER (WHERE x.ci_low_pct IS NOT NULL), 0) AS ci_low_pct,
            count(*) FILTER (WHERE x.trades > 0)::int AS coins, count(*) FILTER (WHERE x.verdict = 'supported')::int AS passed
            FROM ai_trader.strategy s CROSS JOIN LATERAL unnest(s.experiments, s.experiment_rules) AS e(id, rule) JOIN ai_trader.experiment_coin x ON x.experiment_id = e.id AND x.rule = e.rule AND x.rule <> ''
            WHERE s.trader = %s AND (jsonb_typeof(s.entry -> 'coins') IS DISTINCT FROM 'array' OR s.entry -> 'coins' ? x.ticker::text) GROUP BY 1, 2, 3 ORDER BY 2 DESC''', trader):
        own.setdefault(r.pop('strategy_id'), []).append(r)
    alive = await rows(c, "SELECT * FROM ai_trader.trade WHERE trader = %s AND status IN ('entering', 'open') ORDER BY trade_id DESC", trader)
    closed = await rows(c, "SELECT * FROM ai_trader.trade WHERE trader = %s AND status = 'closed' ORDER BY ended_at DESC, trade_id DESC", trader)
    decisions = await rows(c, f'''SELECT d.*, h.done, coalesce('Not entered: ' || t.not_entered || '.', h.words) AS words, t.status AS became, r.run_id, r.reasons AS woke, r.session_url FROM ai_trader.decision d LEFT JOIN ai_trader.handled h USING (decision_id)
        LEFT JOIN ai_trader.trade t USING (decision_id) {WOKE} WHERE d.trader = %s AND d.action <> 'pass' ORDER BY d.decision_id DESC LIMIT %s''', trader, DECISIONS)
    for d in decisions:
        if d['by_edge']:                                    # no call brought it: it brought one
            d.update(run_id=None, woke=None, session_url=None)
    # a handoff stands among them under a number of its own, below zero
    decisions += [{**h, **dict.fromkeys(('ticker', 'side', 'price', 'stop', 'target', 'risk_pct', 'done', 'words', 'became', 'strategy_id')), 'decision_id': -h['handoff_id'], 'action': 'handoff', 'reasons': handed(h, catalog)}
                  for h in await rows(c, f'SELECT d.*, r.run_id, r.reasons AS woke, r.session_url FROM ai_trader.handoff d {WOKE} WHERE d.trader = %s ORDER BY d.handoff_id DESC LIMIT %s', trader, DECISIONS)]
    decisions = sorted(decisions, key=lambda d: d['created_at'], reverse=True)[:DECISIONS]
    latest = await desk.one(c, LATEST, trader)
    # the coin a call was about, for what names none: the first an alarm rang for, else the first a handoff looks at
    rang = {r['run_id']: r['coin'] for r in await rows(c, 'SELECT DISTINCT ON (run_id) run_id, tickers[1]::text AS coin FROM ai_trader.alarm_ring WHERE trader = %s AND run_id = ANY(%s) ORDER BY run_id, ring_id', trader, [d['run_id'] for d in decisions if d['run_id']])}
    today = midnight(now)
    day, thinking = await desk.used(c, trader)
    talk = await desk.one(c, "SELECT max(s.at) AS said FROM ai_trader.said s JOIN ai_trader.talk t USING (talk_id) WHERE t.trader = %s AND s.by = 'ai'", trader)
    waiting = await desk.one(c, "SELECT 1 AS x FROM ai_trader.run WHERE trader = %s AND state = 'called' AND waits_at IS NOT NULL", trader) is not None
    calls = (await rows(c, "SELECT count(*) FILTER (WHERE owner AND called_at >= %s) AS owner, max(called_at) AS last FROM ai_trader.run WHERE trader = %s AND state <> 'refused'", today, trader))[0]
    mine = await alarms.in_force(lambda statement, args: rows(c, statement, *args), trader)
    tests = await rows(c, """SELECT e.experiment_id, e.hypothesis, e.tickers::text[] AS tickers, e.timeframe, e.created_at, r.verdict, r.trades, r.win_rate_pct, r.average_net_pct, r.note, n.holds, n.pairs FROM ai_trader.experiment e CROSS JOIN LATERAL (SELECT count(*) AS pairs, count(*) FILTER (WHERE x.verdict = 'supported') AS holds FROM ai_trader.experiment_coin x WHERE x.experiment_id = e.experiment_id) n LEFT JOIN ai_trader.experiment_result r
        USING (experiment_id) WHERE e.trader = %s ORDER BY e.experiment_id DESC LIMIT 50""", trader)
    # each of its rules on each of its coins, in the order of its coins: trades, won, a trade after costs, whether it passed, without the signal, the lower end of its 90% interval; 0: not tried there
    grid, two = {}, lambda v: None if v is None else round(v, 2)
    for x in await rows(c, 'SELECT experiment_id, rule, ticker::text AS ticker, trades, win_rate_pct, average_net_pct, verdict, without_signal_pct, ci_low_pct FROM ai_trader.experiment_coin WHERE experiment_id = ANY(%s) ORDER BY experiment_id, rule', [e['experiment_id'] for e in tests]):
        grid.setdefault(x['experiment_id'], {}).setdefault(x['rule'], {})[x['ticker']] = [x['trades'], two(x['win_rate_pct']), two(x['average_net_pct']), int(x['verdict'] == 'supported'), two(x['without_signal_pct']), two(x['ci_low_pct'])]
    themes = await rows(c, 'SELECT * FROM ai_trader.theme WHERE trader = %s ORDER BY theme_id DESC LIMIT %s', trader, THEMES)
    due, free = await desk.next_check(c, acc, latest), desk.free(acc, eng, day)
    silent, _ = await desk.silent(c, trader)
    shut = None if acc['paused'] else await desk.unopened(c, trader)
    trouble = eng['trouble'] or (f'its last {silent} calls ended without a handoff' if silent >= SILENT and not acc['paused'] and desk.caller.connected(trader) else None)
    behind = [t for t in alive if t['status'] == 'open' and desk.newest.get(t['ticker'], now.timestamp()) - t['read_to'].timestamp() > NOT_FOLLOWED_S + 300]          # its candles are there and it is not followed; candles that stop coming: `late`
    balance = acc['start_balance'] + sum(t['result_usd'] for t in closed)
    why = await reasons(c, trader, now, catalog, [t['trade_id'] for t in closed[:WHY_SHOWN]])
    live, learned = [trade_out(t, names, why) for t in alive], await learned_of(c, trader)
    # the newest version of each, and beside them the ones a trade went in by: a strategy changes, and the rules of today are not those the trade was opened with
    newest, went_in = {}, {t['strategy_id'] for t in (*alive, *closed[:CLOSED])}
    for s in strategies:
        newest.setdefault(s['name'], s['strategy_id'])
    together = await wholes(c, [s['strategy_id'] for s in strategies if s['status'] == 'active' and s['strategy_id'] in newest.values()])
    # as it goes in now: the coins it is held back on are not among them; none left: an empty list, it is launched all the same
    on = {s['strategy_id']: alarms.goes_on(s, desk.held_back.get(s['strategy_id']), desk.coins) for s in strategies}
    counts = await two_counts(c, trader, strategies, closed, alive, together, acc, catalog)
    as_read = lambda s: {**(counts[s['name']] if s['strategy_id'] in newest.values() else {}), 'launched_on': on[s['strategy_id']], **{k: s[k] for k in ('name', 'version', 'status', 'launched', 'rules', 'reason', 'experiments')}, **{k: (s['entry'] or {}).get(k) for k in ('side', 'coins', 'timeframe')}, 'own': own.get(s['strategy_id'], []), 'whole': together.get(s['strategy_id']), 'at': secs(s['created_at'])}      # noqa: E731
    return {
        'trader': trader, 'paused': acc['paused'], 'connected': desk.caller.connected(trader), 'read_at': secs(eng['ticked_at']), 'trouble': trouble, 'silent': silent, 'unopened': shut and {k: secs(v) for k, v in shut.items()}, 'hold_until': secs(eng['hold_until']),
        # the coins it holds, else those it waits for: a coin that left the list hides no open trade's
        'prices_late': (late({t['ticker'] for t in alive}) or behind and {'since': secs(min(t['read_to'] for t in behind)), 'tickers': sorted({t['ticker'] for t in behind})} or None) if alive else late({t for a in mine for t in a['coins'] or []}, held=False),
        'limits': {k: acc[k] for k in ('start_balance', 'risk_pct', 'least_leverage', 'max_leverage', 'hold_hours', 'calls_per_day', 'rest_minutes')},
        # day: its own calls today (WIB); owner: those the owner asked for
        'calls': {'day': day, 'owner': calls['owner'], 'last': secs(calls['last']), 'thinking': thinking and not waiting, 'free': secs(free)}, 'talk': {'said': secs(talk['said']), 'waiting': waiting}, 'next_check': secs(due[0]),
        'alarms': [alarm_out(a, desk, catalog) for a in mine],
        'themes': themes_out(themes, closed), 'sub_agents': trader in desk.sub_agents,
        'owner_calls': [{'id': o['owner_call_id'], 'due': secs(o['due_at']), 'days': o['days'], 'message': o['message']} for o in await rows(c, "SELECT * FROM ai_trader.owner_call WHERE trader = %s AND status = 'active' ORDER BY due_at, owner_call_id", trader)],
        'balance': balance, 'value': balance + sum(t['result_usd'] for t in live if t['status'] == 'open'), 'today_usd': sum(t['result_usd'] for t in closed if t['ended_at'] >= today),
        # the last two: for a page opened before 2026-12-29 22:00 WIB, which still shows them
        'record': record(closed), 'record_tested': record([t for t in closed if t['tested']]), 'record_untested': record([t for t in closed if not t['tested']]),
        # when the account began, and BTC's price at that moment (its first row is written then, under the hour it is in): the points are of 90 days
        'began': next(([secs(acc['created_at']), p['btc']] for p in await rows(c, 'SELECT btc FROM ai_trader.equity WHERE trader = %s ORDER BY at LIMIT 1', trader)), None),
        'points': [[secs(p['at']), p['value'], p['btc']] for p in await rows(c, "SELECT at, value, btc FROM ai_trader.equity WHERE trader = %s AND at > %s - interval '90 days' ORDER BY at", trader, now)],
        'open': live, 'closed': [trade_out(t, names, why, learned) for t in closed[:CLOSED]],
        'decisions': [{**{k: d[k] for k in ('decision_id', 'action', 'ticker', 'side', 'price', 'stop', 'target', 'risk_pct', 'reasons', 'next_check_minutes', 'done', 'words', 'woke')}, 'by_edge': bool(d.get('by_edge')), 'trade': d['became'], 'at': secs(d['created_at']),
                       # a link of the page: the AI's own session and nothing else
                       'session_url': d['session_url'] if (d['session_url'] or '').startswith('https://claude.ai/') else None,
                       'strategy': names.get(d['strategy_id']), 'coin': d['ticker'] or rang.get(d['run_id']) or next((w['ticker'] for w in d.get('watch') or []), None)} for d in decisions],
        'strategies': [as_read(s) for s in strategies if s['strategy_id'] in newest.values()], 'before': [as_read(s) for s in strategies if s['strategy_id'] in went_in and s['strategy_id'] not in newest.values()],
        'experiments': [{**{k: e[k] for k in ('experiment_id', 'hypothesis', 'tickers', 'timeframe', 'verdict', 'holds', 'pairs', 'trades', 'win_rate_pct', 'average_net_pct', 'note')}, 'at': secs(e['created_at']),
                         'grid': [[rule, [on.get(t, 0) for t in e['tickers']]] for rule, on in grid.get(e['experiment_id'], {}).items()]} for e in tests]}
