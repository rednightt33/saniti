"""What an AI trader can do here: read the market as EDGE's indicators see it, and write down what it thinks. No tool places an order, moves money or changes an earlier row."""
import functools
import inspect
import json
import time
from datetime import datetime, timezone
from typing import Annotated, Literal

import psycopg.errors
from mcp.server import MCPServer
from mcp.server.mcpserver.exceptions import ToolError
from mcp.types import ToolAnnotations
from pydantic import Field

from .checks import FEE_PCT, Refused, Wake, known, one_wake, trade
from .door import trader_of_request
from .engine.rules import open_value, past, sign
from .reading import OPS, plain, said, value_of
from .worker import Unavailable

# an answer longer than this does not fit what a Claude session takes from one tool (25,000 tokens; figures are 2 to 3 characters a token)
MOST_CHARACTERS, MOST_FRAMES, MOST_RECENT, MOST_INDICATORS = 50_000, 3, 200, 12
READS = dict(readOnlyHint=True, openWorldHint=False)
WRITES = dict(readOnlyHint=False, destructiveHint=False, idempotentHint=False, openWorldHint=False)

INSTRUCTIONS = f"""EDGE's desk for an AI trader of crypto. Paper only: nothing here places an order.

You remember nothing between calls. Start with read_journal (your strategies, tests, decisions and notes) and read_account (your balance, positions and limits). End with submit_decision, also when you
decide to wait. One decision is one action; several in one call are fine.

You decide when you are called again: wake_when and next_check_minutes of your last decision, at most 5 calls in an hour. You are also called when a stop or a target ends a trade. Every call costs quota: ask for the
moment that could change your mind, not for the next candle.

A trade goes in at the open of the next 5-minute candle. Its stop and target work without you. Its size follows from risk_pct and the distance of the stop, so a near stop means leverage; leverage is allowed, never needed.
An open position can be closed, or adjusted: a stop only moves towards the price.

read_market shows every coin in a few lines; read_sheet every indicator of one coin beside its own last 30 days. Only closed candles are read.
What to look for is yours to find. One indicator alone is weak evidence, indicators of one family are one piece of evidence, and about one reading in 25 looks unusual by chance.

A tested idea is worth more than a guess, though a saved strategy may trade untested, and its trades are marked so: register_experiment writes an idea down and gives you the address of past candles with the indicators you named, for your own code. A value stands at its candle's
close, so a test goes in at the next candle's open. Count {FEE_PCT:g}% per side for fees and slippage. Report every test with finish_experiment, the failed ones too: of 20 ideas without any value, one looks good.
A strategy may change at any time: save_strategy keeps every version with its reason."""

Ticker = Annotated[str, Field(description='The coin as read_market names it, for example CRYPTO:BTC')]
Timeframe = Annotated[str, Field(description='For example 5m, 15m, 1h, 4h or 1D')]


def when(t):
    return t.astimezone(timezone.utc).strftime('%Y-%m-%d %H:%M UTC') if t else '?'


def catalog_text(catalog, key=None):
    items = catalog['indicators']
    if key:
        x = next((i for i in items if i['key'] == key), None)
        if x is None:
            raise Refused(f'{key!r} is not an indicator. Call list_indicators without a name for all of them.')
        outs = '\n'.join(f'- {o["k"]}: {o["label"]} ({o["kind"]}){". " + o["note"] if o["note"] else ""}' for o in x['outs']) or '- none per candle'
        params = ', '.join(f'{k} {v}' for k, v in x['params'].items() if isinstance(v, (int, float, str)) and not isinstance(v, bool)) or 'none'
        return f'{x["name"]} ({key}), {x["group"]}\n{x["about"]}\nSettings: {params}\nOutputs:\n{outs}'
    groups = {}
    for x in items:
        if x['outs']:
            groups.setdefault(x['group'], []).append(f'{x["key"]} ({x["name"]}): {", ".join(o["k"] for o in x["outs"])}')
    return '\n\n'.join(f'## {g}\n' + '\n'.join(rows) for g, rows in groups.items()) + f'\n\nTimeframes: {", ".join(catalog["timeframes"])}. key (name): outputs. list_indicators with a key explains one.'


def number(v):
    return '' if v is None else plain(v)


def journal_text(j):
    out, c = [], j['counts']
    out.append('# Strategies, the newest version of each\n' + ('\n'.join(f'- {s["name"]} v{s["version"]} ({s["status"]}, {when(s["created_at"])}): {s["rules"]}\n  Why this version: {s["reason"]}' for s in j['strategies']) or 'None yet.'))
    out.append(f'# Experiments: {c["all"]} registered, {c["finished"]} finished, {c["supported"]} supported\nWithout any value in them, about {c["finished"] / 20:.1f} of {c["finished"]} would look good by chance.')
    for e in j['experiments']:
        end = 'OPEN: no result yet' if e['verdict'] is None else f'{e["verdict"]}, {e["trades"]} trades, won {number(e["win_rate_pct"])}%, {number(e["average_net_pct"])}% a trade after costs. {e["note"]}'
        out.append(f'- {e["experiment_id"]} ({when(e["created_at"])}, {", ".join(e["tickers"])}, {e["timeframe"]}): {e["hypothesis"]}\n  Rules: {e["rules"]}\n  Result: {end}')
    out.append('# Decisions, newest first' if j['decisions'] else '# Decisions\nNone yet.')
    for d in j['decisions']:
        name = f' by {d["name"]} v{d["version"]}' if d['name'] else ''
        became = f'\n  What became of it: {d["words"]}' if d['words'] and d['action'] != 'wait' else ''
        levels = ', '.join(f'{k} {number(d[k])}' for k in ('price', 'stop', 'target', 'risk_pct') if d[k] is not None)
        out.append(f'- {d["decision_id"]} ({when(d["created_at"])}): {d["action"]}{" " + d["side"] if d["side"] else ""}{" " + d["ticker"] if d["ticker"] else ""}{name}{" (" + levels + ")" if levels else ""}. {d["reasons"]}{became}')
    out.append('# Notes, newest first\n' + ('\n'.join(f'- {when(n["created_at"])}, {n["kind"]}{", " + n["ticker"] if n["ticker"] else ""}: {n["text"]}' for n in j['notes']) or 'None yet.'))
    return '\n\n'.join(out)


def usd(v):
    return f'{"-" if v < 0 else ""}${abs(v):,.2f}'


def account_text(a, now=None):
    acc, now = a['account'], now or datetime.now(timezone.utc)
    if acc is None:
        return 'You have no account yet: the engine has not started for you.'
    balance = acc['start_balance'] + sum(m['usd'] for m in a['made'])
    running = [(t, open_value(t['side'], t['quantity'], t['entry'], t['price'], t['funding_usd'])) for t in a['open'] if t['status'] == 'open']
    out = [f'# Account (paper)\nBalance {usd(balance)}, began with {usd(acc["start_balance"])}; with the open positions {usd(balance + sum(v for _, v in running))}.'
           + (' TRADING IS PAUSED by the owner: nothing can be opened.' if acc['paused'] else '') + ('' if acc['running'] else f' THE ENGINE STANDS STILL since {when(acc["ticked_at"])}: decisions wait for it.'),
           f'Limits: {acc["risk_pct"]:g}% of the balance at risk per trade, {acc["max_open"]} positions, all together at most {acc["max_leverage"]:g}x the balance, no new trade after losing {acc["day_loss_pct"]:g}% in a day (WIB), '
           f'{acc["calls_per_hour"]} calls an hour ({a["calls"]} used).' + (' Only a strategy with a supported experiment may trade.' if acc['must_be_tested'] else '')]
    rows = [f'- {t["side"]} {t["ticker"]} by {t["name"]} v{t["version"]}{"" if t["tested"] else ", untested"}: in at {plain(t["entry"], 8)} {when(t["entry_at"])}, now {plain(t["price"], 8)}, stop {plain(t["stop"], 8)}, target {number(t["target"]) or "none"}, '
            f'{t["leverage"]:.1f}x, {usd(v)} ({v / t["risk_usd"]:+.2f} R){", closing" if t["close_from"] else ""}' for t, v in running]
    rows += [f'- {t["side"]} {t["ticker"]}: goes in at the next 5-minute candle' for t in a['open'] if t['status'] == 'entering']
    out.append('# Open positions\n' + ('\n'.join(rows) or 'None.'))
    out.append('# What your strategies made\n' + ('\n'.join(f'- {m["name"]}{"" if m["tested"] else " (untested)"}: {m["trades"]} trades, {m["won"]} won, {m["average_r"]:+.2f} R a trade, {usd(m["usd"])}' for m in a['made']) or 'No trade has ended yet.'))
    if a['closed']:
        out.append('# Last trades that ended\n' + '\n'.join(f'- {when(t["ended_at"])}: {t["side"]} {t["ticker"]} by {t["name"]} v{t["version"]}, {plain(t["entry"], 8)} to {plain(t["exit"], 8)}, {ENDS[t["ended_by"]]}, {usd(t["result_usd"])} ({t["result_r"]:+.2f} R)' for t in a['closed']))
    return '\n\n'.join(out)


ENDS = {'stop': 'stop', 'target': 'target', 'ai': 'closed by you', 'gap': 'opened past the stop'}


def build(store, worker, max_risk_pct, public_url) -> MCPServer:
    """`public_url()`: this gateway's own address as its caller wrote it"""
    server = MCPServer('edge-ai-gateway', title='EDGE AI trader desk', instructions=INSTRUCTIONS, version='1', log_level='WARNING')

    def tool(title, annotations):
        """A tool that knows its trader from the key, says a refusal in words, and is written down in ai_trader.call."""
        def wrap(fn):
            @functools.wraps(fn)
            async def run(**asked):
                trader, began, refused, text = trader_of_request.get(), time.monotonic(), None, ''
                try:
                    text = await fn(trader, **asked)
                    if len(text) > MOST_CHARACTERS:
                        raise Refused(f'The answer is {len(text):,} characters and {MOST_CHARACTERS:,} fit. Ask for less: fewer timeframes, candles or rows.')
                    return text
                except (Refused, Unavailable) as e:
                    refused = str(e)
                    raise ToolError(refused) from e
                except Exception as e:
                    refused = 'internal error'
                    print(json.dumps({'event': 'tool_failed', 'tool': fn.__name__, 'error': type(e).__name__, 'sqlstate': getattr(e, 'sqlstate', None)}), flush=True)
                    raise
                finally:
                    ms = round(1000 * (time.monotonic() - began))
                    await store.note_call(trader, fn.__name__, {k: v.model_dump() if hasattr(v, 'model_dump') else [x.model_dump() if hasattr(x, 'model_dump') else x for x in v] if isinstance(v, list) else v
                                                               for k, v in asked.items() if v is not None}, refused is None, refused, ms, len(text))
            # the trader is not a parameter an AI can see or give
            sig = inspect.signature(fn)
            run.__signature__ = sig.replace(parameters=[p for n, p in sig.parameters.items() if n != 'trader'])
            run.__annotations__ = {k: v for k, v in fn.__annotations__.items() if k != 'trader'}
            server.add_tool(run, name=fn.__name__, title=title, description=inspect.getdoc(fn), annotations=ToolAnnotations(title=title, **annotations), structured_output=False)
            return fn
        return wrap

    async def frames(timeframes):
        catalog = await worker.catalog()
        return [known(tf, catalog['timeframes'], 'timeframe') for tf in dict.fromkeys(timeframes)]

    async def items(indicators):
        by = {x['key']: x for x in (await worker.catalog())['indicators']}
        for key in indicators:
            if key not in by:
                raise Refused(f'{key!r} is not an indicator. list_indicators names them.')
            if not by[key]['outs']:
                raise Refused(f'{key} has no value per candle.')
        return list(dict.fromkeys(indicators))

    async def not_true_yet(wake):
        """A condition that is true already would call the AI back at once: it is told, with the value"""
        frames = {}
        for w in wake:
            k = (w['ticker'], w['timeframe'])
            if k not in frames:
                frames[k] = (await worker.sheet(k[0], [k[1]]))['frames'][0]
            got = value_of(frames[k], w)
            if got is None:
                raise Refused(f'{said(w)}: there is no such reading now, so nobody could tell when it comes true. Choose another one.')
            if not w['op'].startswith('crosses') and OPS[w['op']](None, got[0], w['level']):
                raise Refused(f'{said(w)} is true already: it is {plain(got[0])}. Name a level it has not reached.')

    # ---- reading
    @tool('Read the whole market', READS)
    async def read_market(trader) -> str:
        """Every coin in a few lines: its price and change, and per timeframe which indicators stand in the outer 2% of the coin's own 30 days and what happened in the last 2 candles."""
        return await worker.map_text()

    @tool('Read one coin', READS)
    async def read_sheet(trader, ticker: Ticker, timeframes: Annotated[list[str], Field(min_length=1, max_length=MOST_FRAMES, description=f'At most {MOST_FRAMES}: a timeframe is about 13,000 characters')]) -> str:
        """Every indicator of one coin, technical and derivative, on the timeframes you name: the value, the one before, its percentile in the coin's own last 30 days, how long it has risen or fallen."""
        return await worker.sheet_text(ticker, await frames(timeframes))

    @tool('List the indicators', READS)
    async def list_indicators(trader, indicator: Annotated[str | None, Field(description='A key, to have that one explained')] = None) -> str:
        """The keys of all indicators with their outputs, by family; or what one of them measures and with which settings."""
        return catalog_text(await worker.catalog(), indicator)

    @tool('Read recent candles', READS)
    async def read_recent(trader, ticker: Ticker, timeframe: Timeframe, indicators: Annotated[list[str], Field(max_length=6, description='Keys from list_indicators, at most 6; none: the close alone')] = [],
                          candles: Annotated[int, Field(ge=2, le=MOST_RECENT)] = 50) -> str:
        """The last candles of a coin with a few indicators beside the close, to see how they got here. For a test of an idea on the past use register_experiment."""
        [tf], keys = await frames([timeframe]), await items(indicators)
        got = [await worker.series(ticker, tf, k, candles) for k in keys] or [await worker.series(ticker, tf, next(x['key'] for x in (await worker.catalog())['indicators'] if x['outs']), candles)]      # any series carries the close
        columns = [(f'{k}.{o}', v) for k, s in zip(keys, got) for o, v in s['values'].items()]
        rows = [','.join(['time UTC', 'close', *(n for n, _ in columns)])]
        rows += [','.join([datetime.fromtimestamp(t, timezone.utc).strftime('%Y-%m-%d %H:%M'), f'{plain(got[0]["close"][i], 10)}', *(number(v[i]) for _, v in columns)]) for i, t in enumerate(got[0]['t'])]
        return f'{ticker} {tf}, the open of each candle and the values at its close\n' + '\n'.join(rows)

    @tool('Read your journal', READS)
    async def read_journal(trader, newest: Annotated[int, Field(ge=1, le=50, description='How many experiments, decisions and notes')] = 15) -> str:
        """All you know from before this call: your strategies in force, the experiments and what they gave, your last decisions and notes."""
        return journal_text(await store.journal(trader, newest))

    @tool('Read your account', READS)
    async def read_account(trader) -> str:
        """Your paper account now: balance, open positions, limits, what each strategy made and the last trades that ended."""
        return account_text(await store.account(trader))

    # ---- writing
    @tool('Write a note', WRITES)
    async def write_note(trader, kind: Literal['lesson', 'observation', 'plan'], text: Annotated[str, Field(min_length=5, max_length=4000)], ticker: Annotated[str | None, Field(description='The coin it is about')] = None) -> str:
        """Keep something for your next call. A note cannot be changed or taken back."""
        if ticker is not None:
            known(ticker, await worker.coins(), 'coin that is read')
        return f'Note {await store.add_note(trader, kind, ticker, text)} is kept.'

    @tool('Register an experiment', WRITES)
    async def register_experiment(trader, hypothesis: Annotated[str, Field(min_length=20, max_length=2000, description='What you expect and why it should be so')],
                                  rules: Annotated[str, Field(min_length=20, max_length=4000, description='When it goes in, when it goes out, how it is judged: exact enough for another to repeat it')],
                                  tickers: Annotated[list[str], Field(min_length=1, max_length=50)], timeframe: Timeframe,
                                  indicators: Annotated[list[str], Field(max_length=MOST_INDICATORS, description=f'The keys the rules read, at most {MOST_INDICATORS}')] = []) -> str:
        """Write an idea down before testing it, and get the address of the past data for it: every candle held with the indicators you name. One coin per file. Without an open experiment there is no past data."""
        coins, [tf], keys = await worker.coins(), await frames([timeframe]), await items(indicators)
        for t in tickers:
            known(t, coins, 'coin that is read')
        tickers = list(dict.fromkeys(tickers))
        n = await store.add_experiment(trader, hypothesis, rules, tickers, tf, keys)
        files = '\n'.join(f'{public_url()}/data/history.csv?experiment={n}&ticker={t}' for t in tickers)
        return (f'Experiment {n} is open. Its data, one CSV per coin, for your own code in this session (header "Authorization: Bearer" with the key of this connector, where the session does not add it by itself):\n{files}\n'
                f'A value stands at the close of its candle: go in at the next open. Costs {FEE_PCT:g}% per side. Finish it with finish_experiment, whatever comes out.')

    @tool('Finish an experiment', WRITES)
    async def finish_experiment(trader, experiment_id: int, verdict: Literal['supported', 'rejected', 'unclear'], trades: Annotated[int, Field(ge=0)],
                                note: Annotated[str, Field(min_length=20, max_length=4000, description='What was seen, and what speaks against it')],
                                win_rate_pct: Annotated[float | None, Field(ge=0, le=100)] = None, average_net_pct: Annotated[float | None, Field(ge=-100, le=1000, description='Percent per trade after costs')] = None) -> str:
        """Write down how an experiment ended, once. A rejected idea is worth as much as a supported one: it is not tested again."""
        e = await store.experiment(trader, experiment_id)
        if e is None:
            raise Refused(f'You have no experiment {experiment_id}.')
        if not await store.finish_experiment(trader, experiment_id, verdict, trades, win_rate_pct, average_net_pct, note):
            raise Refused(f'Experiment {experiment_id} has a result already. A new test is a new experiment.')
        return f'Experiment {experiment_id} is finished: {verdict}.'

    @tool('Save a strategy', WRITES)
    async def save_strategy(trader, name: Annotated[str, Field(pattern=r'^[a-z][a-z0-9_]{2,39}$', description='Lower case with "_"; the name of an earlier one makes its next version')],
                            rules: Annotated[str, Field(min_length=20, max_length=6000, description='All of it, not only what changed')], reason: Annotated[str, Field(min_length=20, max_length=2000, description='Why this version')],
                            experiments: Annotated[list[int], Field(max_length=20, description='The experiments it stands on')] = [], retired: Annotated[bool, Field(description='true: stop using it')] = False) -> str:
        """Save a strategy or change one: a new version, the earlier ones stay. Only a strategy that is saved can open a trade."""
        for n in experiments:
            e = await store.experiment(trader, n)
            if e is None or e['verdict'] is None:
                raise Refused(f'Experiment {n} {"is not yours or does not exist" if e is None else "has no result yet: finish it first"}.')
        try:
            s = await store.add_strategy(trader, name, 'retired' if retired else 'active', rules, reason, list(dict.fromkeys(experiments)))
        except psycopg.errors.UniqueViolation as e:
            raise Refused('Another call saved a version of it at this moment. Read your journal and try again.') from e
        return f'{name} v{s["version"]} is saved{" as retired" if retired else ""}.'

    @tool('Submit your decision', WRITES)
    async def submit_decision(trader, action: Annotated[Literal['open', 'close', 'adjust', 'wait'], Field(description='adjust: another stop or target for an open position')],
                              reasons: Annotated[str, Field(min_length=20, max_length=4000, description='The evidence for it, the evidence against it, and what would prove it wrong')],
                              ticker: Annotated[str | None, Field(description='Needed for all but wait')] = None, side: Literal['long', 'short'] | None = None,
                              strategy: Annotated[str | None, Field(description='The name of a saved strategy; needed to open')] = None, stop: Annotated[float | None, Field(gt=0)] = None, target: Annotated[float | None, Field(gt=0)] = None,
                              risk_pct: Annotated[float | None, Field(gt=0, description=f'Percent of the balance lost if the stop is hit, at most {max_risk_pct:g}')] = None,
                              wake_when: Annotated[list[Wake], Field(max_length=10, description='Call me again when any of these is true')] = [],
                              next_check_minutes: Annotated[int | None, Field(ge=5, le=10080, description='Call me again after this long at the latest')] = None) -> str:
        """One action, why, and when you want to be called again (your last decision's wake_when and next_check_minutes count). It is written down with the price of this moment and carried out on paper within seconds. The end of every call."""
        coins, catalog = await worker.coins(), await worker.catalog()
        wake = [one_wake(w, coins, catalog) for w in wake_when]
        await not_true_yet(wake)
        mine = await store.account(trader)
        acc, held = mine['account'], next((t for t in mine['open'] if t['ticker'] == ticker), None)
        chosen = None
        if strategy is not None:
            chosen = next((s for s in await store.strategies(trader) if s['name'] == strategy), None)
            if chosen is None:
                raise Refused(f'You have no strategy {strategy!r}. save_strategy writes one down.')
        price = closed = None
        if ticker is None and action != 'wait':
            raise Refused(f'Which coin? {action} needs a ticker.')
        if action == 'adjust' and stop is None and target is None:
            raise Refused('adjust needs a new stop, a new target or both.')
        if ticker is not None:
            known(ticker, coins, 'coin that is read')
            sheet = await worker.sheet(ticker, [catalog['timeframes'][0]])
            price, closed = sheet['price'], sheet['frames'][0]['closed_at']
            trade(action, side, chosen, stop, target, risk_pct, price, sheet['frames'][0]['fresh'], min(max_risk_pct, acc['risk_pct']) if acc else max_risk_pct)
            if action == 'open' and held:
                raise Refused(f'You have an open {held["side"]} in {ticker} already. Close or adjust that one.')
            if action == 'open' and acc and acc['paused']:
                raise Refused('Trading is paused by the owner: nothing can be opened. Decide "wait".')
            if action == 'open' and acc and len(mine['open']) >= acc['max_open']:
                raise Refused(f'{len(mine["open"])} positions are open, the most allowed. Close one first.')
            if action in ('close', 'adjust') and not held:
                raise Refused(f'You have no open position in {ticker}. Open: {", ".join(t["ticker"] for t in mine["open"]) or "none"}.')
            if action == 'adjust':
                new, aim = stop or held['stop'], target or held['target']
                if sign(held['side']) * (new - held['stop']) < 0:
                    raise Refused(f'A stop only moves towards the price: it is at {plain(held["stop"], 8)}, and {plain(new, 8)} would risk more.')
                if past(held['side'], price, new, aim):
                    raise Refused(f'The price is {plain(price, 8)}: that stop or target is passed already. To get out, decide "close".')
        n = await store.add_decision(trader, {'action': action, 'ticker': ticker, 'side': side, 'strategy_id': chosen and chosen['strategy_id'], 'price': price, 'candle_closed_at': closed, 'stop': stop, 'target': target,
                                              'risk_pct': risk_pct, 'reasons': reasons, 'wake': wake, 'next_check_minutes': next_check_minutes})
        after = '' if action == 'wait' else 'The engine carries it out on paper within seconds; read_account shows it.' if acc and acc['running'] else 'The engine does not run now, so nothing is traded on it yet.'
        return f'Decision {n} is written down: {action}{" " + side if side else ""}{" " + ticker if ticker else ""}{f" at {plain(price, 10)}" if price else ""}. {after}'

    return server


def history_csv(h):
    """a history of the worker as CSV: one row per candle, the time of its open in UTC, the indicators at its close"""
    names = list(h['columns'])
    yield ','.join(['time', 'open', 'high', 'low', 'close', 'volume', *names]) + '\n'
    columns = [h['columns'][n] for n in names]
    for i, t in enumerate(h['t']):
        yield ','.join([datetime.fromtimestamp(t, timezone.utc).strftime('%Y-%m-%dT%H:%M:%SZ'), *(repr(h[k][i]) for k in ('open', 'high', 'low', 'close', 'volume')), *('' if c[i] is None else repr(c[i]) for c in columns)]) + '\n'
