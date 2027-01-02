"""The strategies the owner put on the Setups table beside the engine's own (EXEC-STRATEGY-ENGINE): those of the AI traders (ai_; UD1120, the user 2026-12-31; migration 20261231_150) and those of the owner's own research (rp_, from a file of
scripts/strategy/rules; UD1170, the user 2027-01-01; migration 20270101_120). A row of edge_bff.strategy_added is one version of a strategy as it was when it was chosen:
its entry rule, the coins it is watched on, and what EDGE counted of it there. What its AI writes later does not change it, and its own account is not touched.

Who judges them is the asset-indicator-worker (INDICATOR_WORKER_URL, INDICATOR_WORKER_KEY; its src/setups.ts), with the judge the AI traders' rules have; `Rules.exchange` asks it as app/strategy.py asks the strategy-worker, and the answer
has the same shape: tickers, setups, rows, signals, trades. From there on they are setups like the others: stored signals, paper trades, limits, switches and messages are app/strategy.py's.

Routes (the tab strategy_monitor; writes with the CSRF header):
  GET    /api/strategy/v1/added/offer   ?trader=&name=: a strategy as it can be added or changed: its rule in figures, what was counted on each coin, and what it is on the table now
  GET    /api/strategy/v1/added/count   ?trader=&name=&ticker=: the count of one coin EDGE has not counted yet (some seconds; the worker's POST /v1/replay)
  POST   /api/strategy/v1/added         {trader, name, version, coins, title, risk_pct, mode}: puts it on the table, or changes what stands there
  DELETE /api/strategy/v1/added         ?setup=: takes it off; its open trades keep their stop and target"""
import json
import logging
import re
import time

import httpx
from psycopg.types.json import Jsonb

from .counted import count, pooled, sums, tier
from .layouts import LayoutError, invalid

logger = logging.getLogger('edge_bff.strategy')
KEY_HEADER = 'x-indicator-worker-key'
PAPER = {'risk_pct': 2, 'max_leverage': 3}      # of one just added whose AI named no risk; the owner's to change
COST_PCT, LEAST_REWARD = 0.1, 1.2               # as EDGE counts every strategy (apps/ai-gateway app/engine/replay.py)
# the window that adds one ("+ Setups" on the AI Trader tab, mockup v13) is built and stays shut until its phase comes (the user 2026-12-31: "Untuk menambah strategi otomatis, I think itu fase selanjutnya"). Until then an agent adds one the
# owner asked for: scripts/strategy/ai_strategy.sh, apps/strategy-worker/README.md "A strategy of an AI trader"
WINDOW = False
TITLE_MOST, COINS_MOST = 18, 20
MOST_ROWS = 60                                  # a row a coin of each strategy: what the engine holds of them is of a memory every coin and every AI trader shares (apps/asset-indicator-worker/src/setups.ts, the same number)
ENTERS_AFTER = 300                              # seconds after a close: the first candle a trade may go in at opens 5 minutes later, as in the count of its past
COUNT_SECONDS, KEEP_COUNTED = 150, 24 * 3600
COLUMNS = 'setup, trader, name, version, title, side, timeframe, hold_hours, entry, coins, figures, removed_at, remark'
ADDED, OWN, REMARK_MOST = ('ai_', 'rp_'), 'rp_', 60
# the fields of a condition an engine reads that does not say which it knows (before UD1170). It passes over any other, and the rule would go on as another one
FIELDS_BEFORE = {'indicator', 'output', 'compare', 'op', 'level', 'timeframe', 'ticker', 'over', 'than', 'within', 'times', 'or'}
# what the entry of a strategy from a file holds, and the least and the most risk of a trade (app/strategy.py LIMITS, the same)
# and the longest a trade is held, in hours (apps/ai-gateway/app/alarms.py, the same)
MOST_HOURS = 720
ENTRY, TIMEFRAMES, RISK = {'side', 'timeframe', 'match', 'conditions', 'setup', 'stop_atr', 'target_atr', 'risk_pct', 'one_at_a_time'}, ('5m', '15m', '1h', '4h', '1D'), (0.1, 10)


def is_added(setup):
    return setup.startswith(ADDED)


def fields_of(rule):
    """every field the conditions of a rule use, those of its setup and of `or` among them"""
    found = {k for c in rule.get('conditions') or [] for x in (c, *(c.get('or') or [])) for k in x}
    return found | fields_of(rule['setup']) if rule.get('setup') else found


def too_many(others):
    return invalid('coins', f'Setups holds at most {MOST_ROWS} rows of added strategies, one a coin. {others} others stand on it now: choose fewer coins, or remove a strategy first.')


def title_of(name):
    """a first name for the table: the strategy's own, as many of its words as fit"""
    out = ''
    for w in name.split('_'):
        if len(out) + 1 + len(w) > TITLE_MOST:
            break
        out = f'{out} {w}'.strip()
    return (out or name[:TITLE_MOST]).capitalize()


class AddedStore:
    def __init__(self, store):
        self.store = store

    def watched(self):
        """those on the table, and those off it whose trades still run (watched on no coin)"""
        with self.store.connect() as c:
            return c.execute(f"""SELECT {COLUMNS} FROM edge_bff.strategy_added a WHERE removed_at IS NULL OR EXISTS (SELECT 1 FROM edge_bff.strategy_trades t WHERE t.setup = a.setup AND t.status IN ('entering', 'open'))
                ORDER BY added_at, setup""").fetchall()

    def one(self, setup):
        with self.store.connect() as c:
            return c.execute(f'SELECT {COLUMNS} FROM edge_bff.strategy_added WHERE setup = %s', (setup,)).fetchone()

    def offer(self, trader, name):
        """(what stands on the table of this strategy, its newest version in force): either may be None"""
        with self.store.connect() as c:
            now = c.execute(f'SELECT {COLUMNS} FROM edge_bff.strategy_added WHERE trader = %s AND name = %s AND removed_at IS NULL', (trader, name)).fetchone()
            new = c.execute('SELECT strategy_id, trader, name, version, status, entry, hold_hours, coins FROM edge_bff.ai_trader_rules WHERE trader = %s AND name = %s ORDER BY version DESC LIMIT 1', (trader, name)).fetchone()
        return now, new if new and new['status'] == 'active' else None

    def put(self, rule, coins, title, figures):
        """the strategy on the table with these coins and this name; one taken off before comes back"""
        with self.store.connect() as c:
            c.execute("SELECT pg_advisory_xact_lock(hashtext('edge_bff.strategy_added'))")          # two at once would each count the rows without the other's, and the engine refuses a table that is too long as a whole (ERRORS M1925)
            others = c.execute('SELECT coalesce(sum(cardinality(coins)), 0) AS n FROM edge_bff.strategy_added WHERE removed_at IS NULL AND setup <> %s', (rule['setup'],)).fetchone()['n']
            if others + len(coins) > MOST_ROWS:
                raise too_many(others)
            return c.execute(f"""INSERT INTO edge_bff.strategy_added(setup, trader, name, version, title, side, timeframe, hold_hours, entry, coins, figures, remark) VALUES (%s,%s,%s,%s,%s,%s,%s,%s,%s,%s,%s,%s)
                ON CONFLICT (setup) DO UPDATE SET title = excluded.title, coins = excluded.coins, figures = excluded.figures, remark = excluded.remark, changed_at = now(), removed_at = NULL RETURNING {COLUMNS}""",
                             (rule['setup'], rule['trader'], rule['name'], rule['version'], title, rule['entry']['side'], rule['entry']['timeframe'], rule['hold_hours'], Jsonb(rule['entry']), coins, Jsonb(figures), rule.get('remark'))).fetchone()

    def remove(self, setup):
        with self.store.connect() as c:
            return c.execute('UPDATE edge_bff.strategy_added SET removed_at = now(), changed_at = now() WHERE setup = %s AND removed_at IS NULL RETURNING setup', (setup,)).fetchone()


def rule_of(row):
    """a stored strategy as the worker judges it"""
    return {'id': row['setup'], 'version': row['version'], 'name': row['title'], 'coins': [] if row['removed_at'] else list(row['coins']), 'entry': row['entry'], 'hours': row['hold_hours']}


def paper_of(entry):
    """what paper starts with: the risk its AI chose for it (ERRORS M1920)"""
    return {**PAPER, 'risk_pct': entry.get('risk_pct') or PAPER['risk_pct']}


def setup_of(row):
    """a stored strategy as one of the engine's setups (app/strategy.py). `risks`: the coins its AI puts another risk on, in percent beside that of `paper`. `outs`: what ends a trade of it"""
    coins, paper = [] if row['removed_at'] else list(row['coins']), paper_of(row['entry'])
    risks = {t: v for t, v in (row['entry'].get('risks') or {}).items() if t in coins and v and v != paper['risk_pct']}
    outs = {'timeframe': row['entry']['timeframe'], 'stop_atr': row['entry']['stop_atr'], 'target_atr': row['entry']['target_atr'], 'hours': row['hold_hours']}
    return {'id': row['setup'], 'name': row['title'], 'version': row['version'], 'side': row['side'], 'outs': outs, 'overshoot': 1, 'max_pct': None, 'watched': coins, 'paper': paper, 'risks': risks, 'backtest': pooled(row['figures'], coins), 'enters_after': ENTERS_AFTER,
            **({'own': {'version': row['version'], 'remark': row['remark']}} if row['setup'].startswith(OWN) else {'ai': {'trader': row['trader'], 'key': row['name'], 'version': row['version']}}), 'figures': {t: {'since': f['since'], 'all': f['all']} for t, f in row['figures'].items() if t in coins}}


class Rules:
    """The asset-indicator-worker as the engine of the strategies added."""

    def __init__(self, settings, store, transport=None, clock=time.time):
        self.url, self.key, self.transport, self.store, self.clock = settings.indicator_worker_url, settings.indicator_worker_key, transport, AddedStore(store), clock
        self.fields = None                          # of a condition, those the engine judged at the last exchange; None: it was not asked yet
        self.coins, self.counted = [], {}           # the coins it reads; {(setup, ticker): (when, figures)} of counts made for a window

    @property
    def ready(self):
        return bool(self.url)

    @property
    def adds(self):
        """whether the page may add one"""
        return self.ready and WINDOW

    def post(self, path, body, timeout=10):
        with httpx.Client(transport=self.transport, timeout=timeout) as h:
            return h.post(self.url + path, json=body, headers={KEY_HEADER: self.key})

    def unfit(self, rows, known):
        """the rows whose rule an engine with these fields would judge as another one: that of an older version, put back or not renewed yet"""
        return {(t, q['setup']) for q in rows if not q['removed_at'] and not fields_of(q['entry']) <= known for t in q['coins']}

    def exchange(self, since, trades):
        """the answer of the engine for every strategy on the table, in the shape of the strategy-worker's"""
        rows = self.store.watched()
        r = self.post('/v1/setups', {'since': since, 'rules': [rule_of(q) for q in rows], 'trades': trades}, 60)         # strategy.LONGEST_SECONDS
        r.raise_for_status()
        got = r.json()
        self.coins = got['coins']
        for k, why in got['errors'].items():
            logger.warning(json.dumps({'event': 'strategy_rule_unread', 'row': k, 'why': str(why)[:200]}))
        self.fields = set(got.get('fields') or FIELDS_BEFORE)
        if unfit := self.unfit(rows, self.fields):
            logger.warning(json.dumps({'event': 'strategy_engine_too_old', 'rows': sorted('|'.join(k) for k in unfit)[:40]}))
        fit = lambda x: (x['ticker'], x['setup']) not in unfit      # noqa: E731
        return {'tickers': got['tickers'], 'setups': [setup_of(q) for q in rows], 'rows': [*filter(fit, got['rows'])], 'signals': [*filter(fit, got['signals'])], 'trades': got['trades'], 'unread': {tuple(k.split('|')) for k in got['errors']} | unfit}

    def candles(self, path, ticker, setup, to, signal):
        """its answer to a chart: the candles of a coin, or the panes of a setup on it; `signal`: of a trade, the close its signal came at"""
        row = self.store.one(setup) if setup else None
        return self.post('/v1/setups' + path, {'ticker': ticker, 'to': to, **({'rule': rule_of({**row, 'removed_at': None}), 'trade': signal is not None, **({'signal': signal} if signal is not None else {})} if row else {})})

    # -- the window that adds one --

    def current(self, trader, name):
        """(what stands on the table, the rule a change is of, its figures by coin). What stands there keeps its version"""
        now, new = self.store.offer(trader, name)
        if now is None and new is None:
            raise LayoutError(404, {'code': 'NOT_FOUND', 'message': 'This strategy is not in force any more, or has no entry rule EDGE can follow.'})
        if now:
            rule, figures = {k: now[k] for k in ('setup', 'trader', 'name', 'version', 'entry', 'hold_hours')}, dict(now['figures'])
        else:
            rule = {'setup': f'ai_{new["strategy_id"]}', **{k: new[k] for k in ('trader', 'name', 'version', 'entry', 'hold_hours')}}
            # what its AI had counted stands only where it was counted as paper trades it, one trade a coin at a time; else each coin is counted for the table (ERRORS M1906)
            figures = {t: {**f, 'tier': tier(f['all'], f['sums'])} for t, f in (new['coins'] or {}).items()} if new['entry'].get('one_at_a_time') else {}
        for (setup, ticker), (at, f) in list(self.counted.items()):
            if self.clock() - at > KEEP_COUNTED:
                self.counted.pop((setup, ticker))
            elif setup == rule['setup']:
                figures.setdefault(ticker, f)
        return now, new, rule, figures

    def own(self, rule):
        """the strategy of a file, as it stands there. Refused where it is not whole, or where its number stands for another rule already: a stored signal belongs to the rule that gave it"""
        kinds = {'setup': str, 'trader': str, 'name': str, 'version': int, 'title': str, 'hold_hours': (int, float), 'entry': dict, 'coins': list, 'remark': str}
        if set(rule) != set(kinds) or any(not isinstance(rule[k], t) or isinstance(rule[k], bool) for k, t in kinds.items()) or not re.fullmatch(OWN + '[0-9]{1,12}', rule['setup']) or not 1 <= len(rule['remark']) <= REMARK_MOST or rule['version'] < 1:
            raise invalid('rule', f'The file of a strategy has {", ".join(kinds)}: setup is {OWN} and a number, remark 1 to {REMARK_MOST} letters.')
        e, number = rule['entry'], lambda v, low, high: not isinstance(v, bool) and isinstance(v, (int, float)) and low <= v <= high      # noqa: E731
        wrong = [f'{k} is nothing an entry has' for k in sorted(set(e) - ENTRY)] + [f'{k} {words}' for k, fits, words in (
            ('side', e.get('side') in ('long', 'short'), 'is long or short'), ('timeframe', e.get('timeframe') in TIMEFRAMES, f'is one of {", ".join(TIMEFRAMES)}'), ('one_at_a_time', e.get('one_at_a_time') in ('strategy', 'coin'), 'is strategy or coin'),
            ('risk_pct', number(e.get('risk_pct'), *RISK), f'is from {RISK[0]} to {RISK[1]}'), ('stop_atr', number(e.get('stop_atr'), .01, 100), 'is a number above 0'), ('target_atr', number(e.get('target_atr'), .01, 100), 'is a number above 0'), ('hold_hours', number(rule['hold_hours'], 1, MOST_HOURS), f'is from 1 to {MOST_HOURS}')) if not fits]
        if wrong:
            raise invalid('entry', f'The entry of {rule["setup"]}: {"; ".join(wrong)}.')
        had = self.store.one(rule['setup'])
        if had and any(had[k] != rule[k] for k in ('trader', 'name', 'version', 'entry', 'hold_hours')):
            raise invalid('setup', f'{rule["setup"]} is another rule already. A rule that changes takes a new number and the next version; take the old one off the table first.')
        return rule

    def counted_on(self, rule, ticker):
        """what the rule made on a coin on every candle EDGE has"""
        try:
            r = self.post('/v1/replay', {'ticker': ticker, 'timeframe': rule['entry']['timeframe'], 'cost_pct': COST_PCT, 'least_reward': LEAST_REWARD, 'grid': {'stops': [1], 'times': [1.2]}, 'rules': [{'id': '1', 'entry': {'one_at_a_time': 'coin', **rule['entry']}, 'hours': rule['hold_hours']}]}, COUNT_SECONDS)
            r.raise_for_status()
            got, = r.json()['rules']
        except (httpx.HTTPError, ValueError, KeyError) as e:
            raise LayoutError(503, {'code': 'NOT_COUNTED', 'message': f'{ticker.split(":")[1]} could not be counted right now. Try again in a minute.'}) from e
        if 'error' in got:
            raise LayoutError(503, {'code': 'NOT_COUNTED', 'message': f'{ticker.split(":")[1]} could not be counted: {got["error"][:200]}'})
        net = [v for _, v in got['trades']]
        all_, s = count(net), sums([g[-1] for g in got['grid'] if g[-1] is not None], net)
        return {'since': got['since'], 'all': all_, 'sums': s, 'tier': tier(all_, s)}

    def offer(self, trader, name, settings):
        now, new, rule, figures = self.current(trader, name)
        e, mine = rule['entry'], (settings['setups'].get(rule['setup']) if settings else None) or {'mode': 'paper', **paper_of(rule['entry'])}
        return {'setup': rule['setup'], 'trader': trader, 'name': name, 'version': rule['version'], 'newest': new['version'] if new else None, 'side': e['side'], 'timeframe': e['timeframe'], 'hours': rule['hold_hours'], 'stop_atr': e['stop_atr'], 'target_atr': e['target_atr'],
                'title': now['title'] if now else title_of(name), 'on': list(now['coins']) if now else None, 'risk_pct': mine['risk_pct'], 'mode': mine['mode'],
                'coins': [{'ticker': t, **({k: figures[t][k] for k in ('since', 'all', 'tier')} if t in figures else {'all': None})} for t in sorted({*self.coins, *figures})]}

    def count(self, trader, name, ticker):
        """the count of one coin that has none: as EDGE counts every strategy, on every candle it has"""
        _, _, rule, figures = self.current(trader, name)
        if ticker not in figures:
            if self.coins and ticker not in self.coins:
                raise LayoutError(404, {'code': 'NOT_FOUND', 'message': 'EDGE does not read this coin.'})
            figures[ticker] = self.counted_on(rule, ticker)
            self.counted[rule['setup'], ticker] = (self.clock(), figures[ticker])
        return {'ticker': ticker, **{k: figures[ticker][k] for k in ('since', 'all', 'tier')}}

    def formed(self, coins, title):
        if not isinstance(coins, list) or not 1 <= len(coins) <= COINS_MOST or not all(isinstance(c, str) for c in coins) or len(set(coins)) != len(coins):
            raise invalid('coins', f'Choose 1 to {COINS_MOST} coins.')
        title = ' '.join(title.split()) if isinstance(title, str) else ''
        if not 1 <= len(title) <= TITLE_MOST:
            raise invalid('title', f'Give it a name of 1 to {TITLE_MOST} letters.')
        return coins, title

    def add(self, value):
        """(the strategy as it stands on the table now, its paper settings) of what the window sent"""
        trader, name, coins, title, mode = (value.get(k) for k in ('trader', 'name', 'coins', 'title', 'mode'))
        if not isinstance(trader, str) or not isinstance(name, str):
            raise invalid('name', 'trader and name say which strategy.')
        coins, title = self.formed(coins, title)
        if mode not in ('paper', 'signals'):
            raise invalid('mode', 'mode is paper or signals.')
        _, _, rule, figures = self.current(trader, name)
        if value.get('version') != rule['version']:
            raise LayoutError(409, {'code': 'REVISION_CONFLICT', 'message': 'This strategy has another version now. Open the window again to see it, then add it.'})
        return self.fits(rule, coins, title, figures)

    def add_own(self, rule):
        """the same of a strategy from a file: each of its coins is counted anew, for the figures are of the rule as the file has it"""
        coins, title = self.formed(self.own(rule)['coins'], rule['title'])
        if self.fields is None:
            self.exchange(int(self.clock()), [])
        if strange := fields_of(rule['entry']) - self.fields:
            raise LayoutError(503, {'code': 'ENGINE_TOO_OLD', 'message': f'The engine that runs knows no {", ".join(sorted(strange))} of a condition and would count another rule than {rule["setup"]}. If it is a slip, correct it in the file; if it is a field of a newer engine, deploy that asset-indicator-worker first.'})
        return self.fits(rule, coins, title, {c: self.counted_on(rule, c) for c in coins})

    def fits(self, rule, coins, title, figures):
        """whether the table can hold it and the engine follow it"""
        if rule['entry'].get('enter') or rule['entry'].get('stop_at') or rule['entry'].get('target_at'):
            raise invalid('name', 'It goes in by a waiting order, or its stop or target follows a line. Setups cannot follow that yet.')
        for c in coins:
            if c not in figures or figures[c]['tier'] < 0:
                raise invalid('coins', f'{c.split(":")[-1]} has too few trades on past candles, or is not counted yet.')
        others = sum(len(q['coins']) for q in self.store.watched() if q['setup'] != rule['setup'] and not q.get('removed_at'))
        if others + len(coins) > MOST_ROWS:
            raise too_many(others)
        return rule, coins, title, figures
