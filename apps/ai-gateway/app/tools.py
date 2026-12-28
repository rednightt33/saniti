"""What an AI trader can do here: read the market as EDGE's indicators see it, and write down what it thinks. No tool places an order, moves money or changes an earlier row."""
import functools
import inspect
import json
import time
from datetime import datetime, timedelta, timezone
from typing import Annotated, Literal

import psycopg.errors
from mcp.server import MCPServer
from mcp.server.mcpserver.exceptions import ToolError
from mcp.types import ToolAnnotations
from pydantic import Field

from . import alarms
from .checks import FEE_PCT, Refused, known, trade
from .door import trader_of_request
from .engine.rules import open_value, past, sign
from .reading import plain, seconds_of
from .worker import Unavailable

# an answer longer than this does not fit what a Claude session takes from one tool (25,000 tokens; figures are 2 to 3 characters a token)
MOST_CHARACTERS, MOST_FRAMES, MOST_RECENT, MOST_INDICATORS = 50_000, 3, 200, 12
READS = dict(readOnlyHint=True, openWorldHint=False)
WRITES = dict(readOnlyHint=False, destructiveHint=False, idempotentHint=False, openWorldHint=False)

INSTRUCTIONS = f"""EDGE's desk for an AI trader of crypto. Paper only: nothing here places an order.

You remember nothing between calls. Start with read_journal (your strategies, tests, decisions and notes) and read_account (your balance, positions and limits). End with submit_decision, also when you
decide to wait. One decision is one action; several in one call are fine.

You decide when you are called again. Your alarms do it: save_alarm names conditions on any indicator, for one coin or every coin, also of a longer timeframe or another coin, and calls you when they become true. An alarm stays until you change or remove it; read_account shows
what each one brought. next_check_minutes of your last decision calls you at the latest. You are also called when a stop or a target ends a trade, and when your owner asks. An hour and a day hold only so many calls (read_account), and
every call costs quota: wait for the moment that could change your mind, not for the next candle.

A trade goes in at the open of the next 5-minute candle. Its stop and target work without you. Its size follows from risk_pct and the distance of the stop, so a near stop means leverage; leverage is allowed, never needed.
An open position can be closed, or adjusted: a stop only moves towards the price.

read_market shows every coin in a few lines; read_sheet every indicator of one coin beside its own last 30 days (1D: 180). Only closed candles are read.
What to look for is yours to find. One indicator alone is weak evidence, indicators of one family are one piece of evidence, and on an ordinary day about one candle in 15 looks unusual on a given indicator.
list_indicators explains them; with family "Contract" it says what every futures and spot figure measures, what high and low mean, and which of them are counted from the same data. All settings are fixed.

A tested idea is worth more than a guess, though a saved strategy may trade untested, and its trades are marked so: register_experiment writes an idea down and gives you the address of past candles with the indicators you named, for your own code. A value stands at its candle's
close, so a test goes in at the next candle's open. Count {FEE_PCT:g}% per side for fees and slippage. Report every test with finish_experiment, the failed ones too: of 20 ideas without any value, one looks good.
A strategy may change at any time: save_strategy keeps every version with its reason."""

Ticker = Annotated[str, Field(description='The coin as read_market names it, for example CRYPTO:BTC')]
Timeframe = Annotated[str, Field(description='For example 5m, 15m, 1h, 4h or 1D')]


def when(t):
    return t.astimezone(timezone.utc).strftime('%Y-%m-%d %H:%M UTC') if t else '?'


def explained(x):
    """one indicator: what it measures, what high and low mean, its outputs, and what its numbers are compared with"""
    m, w, line = x.get('means'), x['window'], x.get('line')
    follows = x.get('follows', [])                         # these are set by the timeframe, so the default would be a wrong one
    params = ', '.join([*(f'{k} {v}' for k, v in x['params'].items() if isinstance(v, (int, float, str)) and not isinstance(v, bool) and not k.startswith('ref') and k not in follows), *(f'{k} follows the timeframe' for k in follows)]) or 'none'
    out = [f'{x["name"]} ({x["key"]})', *([m['what'], f'High: {m["high"]}. Low: {m["low"]}.', f'Counted from: {", ".join(m["data"])}.'] if m else [x['about'], f'Settings: {params}.'])]
    out += [f'- {o["k"]}: {o["label"]} ({o["kind"]}){". " + o["note"] if o["note"] else ""}' for o in x['outs']] or ['- no value per candle']
    if any(o['kind'] == 'line' for o in x['outs']):
        out.append('Of a line the figure compared (in read_sheet, and in an alarm) is how far the price stands from it, in %.')
    if any(o['kind'] in ('running', 'compound') for o in x['outs']):
        out.append('Of a running sum the figure compared is its change over 20 candles.')
    if any(o['kind'] not in ('state', 'flag') for o in x['outs']):
        beside = {'sd': f'{line["at"]:g} standard deviations either way', 'percentile': f'percentiles {100 - line["at"]:g} and {line["at"]:g}'}[line['by']] if line else None
        out.append(f'Beside: the average of its last {w["avg"]}, deviations and percentile of its last {w["len"]}.' + (f' Its chart draws a line on {line["k"]} at {beside}.' if line else ''))
    return '\n'.join(out)


def catalog_text(catalog, key=None, family=None):
    items = catalog['indicators']
    if key:
        x = next((i for i in items if i['key'] == key), None)
        if x is None:
            raise Refused(f'{key!r} is not an indicator. Call list_indicators without a name for all of them.')
        return explained(x)
    groups = {}
    for x in items:
        if x['outs'] or family:
            groups.setdefault(x['group'], []).append(x)
    if family:
        rows = groups[known(family, groups, 'family')]
        shared = {}
        for x in rows:
            for d in (x.get('means') or {}).get('data', []):
                shared.setdefault(d, []).append(x['name'])
        same = [f'- {d}: {", ".join(v)}' for d, v in shared.items() if len(v) > 1]
        return '\n\n'.join([f'# {family}', *map(explained, rows), *(['# Counted from the same data: agreeing with each other, they are one piece of evidence\n' + '\n'.join(same)] if same else [])])
    return '\n\n'.join(f'## {g}\n' + '\n'.join(f'{x["key"]} ({x["name"]}): {", ".join(o["k"] for o in x["outs"])}' for x in rows) for g, rows in groups.items()) + \
        f'\n\nTimeframes: {", ".join(catalog["timeframes"])}. key (name): outputs. list_indicators with a key explains one, with a family every one of it.'


def number(v):
    return '' if v is None else plain(v)


# what a journal may take of an answer, so that it can be read whatever was written into it: nothing in it can ever be deleted
RULES_CHARS, SECTION_CHARS, ENTRY_CHARS, ACTIVE_SHOWN, RETIRED_SHOWN = 16_000, 8_000, 2_500, 12, 20


def cut(text, most, rest=''):
    return text if len(text) <= most else text[:most].rstrip() + '…' + rest


def section(rows, most=SECTION_CHARS, one=ENTRY_CHARS):
    """as many of the newest as fit, each at most `one` long, and how many do not"""
    out, used = [], 0
    for r in rows:
        r = cut(r, one)
        if out and used + len(r) > most:
            out.append(f'({len(rows) - len(out)} older ones are left out.)')
            break
        out.append(r)
        used += len(r)
    return '\n'.join(out)


def became(d):
    """what a decision led to, with its result once there is one"""
    if d['action'] == 'open' and d.get('status') == 'closed':
        return f'in at {plain(d["entry"], 8)}, out at {plain(d["exit"], 8)}: {ENDS[d["ended_by"]]}, {usd(d["result_usd"])} ({d["result_r"]:+.2f} R)'
    if d['action'] == 'open' and d.get('status') == 'open':
        return f'open since {when(d["entry_at"])}, in at {plain(d["entry"], 8)}'
    return d['words'] if d['action'] != 'wait' else None


def journal_text(j):
    out, c = [], j['counts']
    active, retired = [s for s in j['strategies'] if s['status'] == 'active'], [s for s in j['strategies'] if s['status'] != 'active']
    share, more = RULES_CHARS // max(1, min(ACTIVE_SHOWN, len(active))), lambda s: f' (all of it: read_journal with strategy "{s["name"]}")'
    out.append('# Strategies, the newest version of each\n' + ('\n'.join(f'- {s["name"]} v{s["version"]} (active, {when(s["created_at"])}): {cut(s["rules"], share * 3 // 4, more(s))}\n  Why this version: {cut(s["reason"], max(200, share // 4))}' for s in active[:ACTIVE_SHOWN]) or 'None in use.')
               + (cut(f'\n{len(active) - ACTIVE_SHOWN} more are active, retire what you do not use: {", ".join(s["name"] for s in active[ACTIVE_SHOWN:])}', 1000) if len(active) > ACTIVE_SHOWN else ''))
    if retired:
        retired.sort(key=lambda s: s['created_at'], reverse=True)
        out.append('# Retired strategies, newest first\n' + '\n'.join(f'- {s["name"]} v{s["version"]} ({when(s["created_at"])}): {cut(s["reason"], 160)}' for s in retired[:RETIRED_SHOWN])
                   + (f'\n({len(retired) - RETIRED_SHOWN} older ones are left out.)' if len(retired) > RETIRED_SHOWN else ''))
    out.append(f'# Experiments: {c["all"]} registered, {c["finished"]} finished, {c["supported"]} supported\nWithout any value in them, about {c["finished"] / 20:.1f} of {c["finished"]} would look good by chance.')
    tests = []
    for e in j['experiments']:
        end = 'OPEN: no result yet' if e['verdict'] is None else f'{e["verdict"]}, {e["trades"]} trades, won {number(e["win_rate_pct"])}%, {number(e["average_net_pct"])}% a trade after costs. {e["note"]}'
        tests.append(f'- {e["experiment_id"]} ({when(e["created_at"])}, {", ".join(e["tickers"])}, {e["timeframe"]}): {cut(e["hypothesis"], 500)}\n  Rules: {cut(e["rules"], 900)}\n  Result: {end}')
    if tests:
        out.append(section(tests))
    rows = []
    for d in j['decisions']:
        name = f' by {d["name"]} v{d["version"]}' if d['name'] else ''
        levels, end = ', '.join(f'{k} {number(d[k])}' for k in ('price', 'stop', 'target', 'risk_pct') if d[k] is not None), became(d)
        rows.append(f'- {d["decision_id"]} ({when(d["created_at"])}): {d["action"]}{" " + d["side"] if d["side"] else ""}{" " + d["ticker"] if d["ticker"] else ""}{name}{" (" + levels + ")" if levels else ""}. {cut(d["reasons"], 1500)}' + (f'\n  What became of it: {end}' if end else ''))
    out.append('# Decisions, newest first\n' + (section(rows) or 'None yet.'))
    out.append('# Notes, newest first\n' + (section([f'- {when(n["created_at"])}, {n["kind"]}{", " + n["ticker"] if n["ticker"] else ""}: {n["text"]}' for n in j['notes']]) or 'None yet.'))
    return '\n\n'.join(out)


def versions_text(rows):
    return '\n\n'.join([f'# {rows[0]["name"]}, every version, newest first', section([f'v{s["version"]} ({s["status"]}, {when(s["created_at"])}): {s["rules"]}\nWhy: {s["reason"]}' for s in rows], 40_000, 40_000)])      # whole: the next version is written from it


def usd(v):
    return f'{"-" if v < 0 else ""}${abs(v):,.2f}'


def alarm_text(a, catalog):
    name = f'- "{a["name"]}" v{a["version"]} ({alarms.where(a)}; {"all" if a["match"] == "all" else "any"} of: {"; ".join(alarms.said(c, catalog) for c in a["conditions"])}). '
    past = f'On {a["past"]["days"]} past days {a["past"]["per_day"]:g} times a day. ' if a['past'].get('days') else ''
    rang = f'Rang {a["rings"]} times since {when(a["created_at"])}, {a["trades"]} led to a trade, last {when(a["last"])} for {", ".join(t.split(":")[1] for t in a["last_coins"])}.' if a['rings'] else f'Has not rung since {when(a["created_at"])}.'
    return f'{name}{"Once. " if a["once"] else ""}Quiet for {a["quiet_minutes"]} minutes after a ring. {past}{rang} Why: {a["reason"]}'


NO_PRICE_MINUTES = 20


def account_text(a, now=None, catalog=None):
    acc, now = a['account'], now or datetime.now(timezone.utc)
    if acc is None:
        return 'You have no account yet: the engine has not started for you.'
    balance = acc['start_balance'] + sum(m['usd'] for m in a['made'])
    running = [(t, open_value(t['side'], t['quantity'], t['entry'], t['price'], t['funding_usd'])) for t in a['open'] if t['status'] == 'open']
    out = [f'# Account (paper)\nBalance {usd(balance)}, began with {usd(acc["start_balance"])}; with the open positions {usd(balance + sum(v for _, v in running))}.'
           + (' TRADING IS PAUSED by the owner: nothing can be opened.' if acc['paused'] else '') + ('' if acc['running'] else f' THE ENGINE STANDS STILL since {when(acc["ticked_at"])}: decisions wait for it.'),
           f'Limits: {acc["risk_pct"]:g}% of the balance at risk per trade, {acc["max_open"]} positions, all together at most {acc["max_leverage"]:g}x the balance, no new trade after losing {acc["day_loss_pct"]:g}% in a day (WIB), '
           f'{acc["calls_per_hour"]} calls an hour ({a["calls"]} used) and {acc["calls_per_day"]} a day ({a["calls_today"]} used); your owner\'s calls do not count.' + (' Only a strategy with a supported experiment may trade.' if acc['must_be_tested'] else '')]
    rows = [f'- {t["side"]} {t["ticker"]} by {t["name"]} v{t["version"]}{"" if t["tested"] else ", untested"}: in at {plain(t["entry"], 8)} {when(t["entry_at"])}, now {plain(t["price"], 8)}, stop {plain(t["stop"], 8)}, target {number(t["target"]) or "none"}, '
            f'{t["leverage"]:.1f}x, {usd(v)} ({v / t["risk_usd"]:+.2f} R){", closing" if t["close_from"] else ""}'
            + (f'. NO CANDLE OF IT SINCE {when(t["read_to"])}: its stop is not followed until one comes' if now - t['read_to'] > timedelta(minutes=NO_PRICE_MINUTES) else '') for t, v in running]
    rows += [f'- {t["side"]} {t["ticker"]}: goes in at the next 5-minute candle' for t in a['open'] if t['status'] == 'entering']
    out.append('# Open positions\n' + ('\n'.join(rows) or 'None.'))
    out.append(f'# Your alarms, {len(a["alarms"])} of at most {alarms.MOST}\n' + ('\n'.join(alarm_text(x, catalog) for x in a['alarms']) or f'None: only a trade that ends and the time call you (after {acc["rest_minutes"]} minutes where your decision names none).'))
    out.append('# What your strategies made\n' + ('\n'.join(f'- {m["name"]}{"" if m["tested"] else " (untested)"}: {m["trades"]} trades, {m["won"]} won, {m["average_r"]:+.2f} R a trade, {usd(m["usd"])}' for m in a['made']) or 'No trade has ended yet.'))
    if a['closed']:
        out.append('# Last trades that ended\n' + '\n'.join(f'- {when(t["ended_at"])}: {t["side"]} {t["ticker"]} by {t["name"]} v{t["version"]}, {plain(t["entry"], 8)} to {plain(t["exit"], 8)}, {ENDS[t["ended_by"]]}, {usd(t["result_usd"])} ({t["result_r"]:+.2f} R)' for t in a['closed']))
    return '\n\n'.join(out)


ENDS = {'stop': 'stop', 'target': 'target', 'ai': 'closed by you', 'gap': 'opened past the stop'}


def strict(tool):
    """An argument the tool does not have is refused with its name, not dropped (a condition's own timeframe was: the alarm then judged another one), and so is a number that is none"""
    model = tool.fn_metadata.arg_model
    model.model_config = {**model.model_config, 'extra': 'forbid', 'allow_inf_nan': False}
    model.model_rebuild(force=True)
    tool.parameters['additionalProperties'] = False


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
            strict(server._tool_manager.get_tool(fn.__name__))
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

    async def late(keys):
        """the outputs of these that no candle of the past can be given: they are known a day after it"""
        out = [f'{x["key"]}.{o["k"]}' for x in (await worker.catalog())['indicators'] if x['key'] in keys for o in x['outs'] if o.get('late')]
        return f'. {", ".join(out)} is not in it: it is known a day after its candle' if out else ''

    # ---- reading
    @tool('Read the whole market', READS)
    async def read_market(trader) -> str:
        """Every coin in a few lines: its price and change, and per timeframe whose figure stands in the outer 2% of the coin's own 30 days and what began in the last 2 candles."""
        return await worker.map_text()

    @tool('Read one coin', READS)
    async def read_sheet(trader, ticker: Ticker, timeframes: Annotated[list[str], Field(min_length=1, max_length=MOST_FRAMES, description=f'At most {MOST_FRAMES}')]) -> str:
        """Every indicator of one coin, technical and derivative, on the timeframes you name: the value, the one before, its percentile in the coin's own last 30 days, how long it has risen or fallen, and in [ ] its average, deviation and percentile among its last candles."""
        return await worker.sheet_text(ticker, await frames(timeframes))

    @tool('List the indicators', READS)
    async def list_indicators(trader, indicator: Annotated[str | None, Field(description='A key, to have that one explained')] = None,
                              family: Annotated[str | None, Field(description='A family, to have every one of it explained: "Contract" holds the futures and spot figures')] = None) -> str:
        """The keys of all indicators with their outputs, by family; or what one of them, or a whole family, measures, what high and low mean and what its numbers are compared with."""
        return catalog_text(await worker.catalog(), indicator, family)

    @tool('Read recent candles', READS)
    async def read_recent(trader, ticker: Ticker, timeframe: Timeframe, indicators: Annotated[list[str], Field(max_length=6, description='Keys from list_indicators, at most 6; none: the close alone')] = [],
                          candles: Annotated[int, Field(ge=2, le=MOST_RECENT)] = 50) -> str:
        """The last candles of a coin with a few indicators beside the close, to see how they got here. For a test of an idea on the past use register_experiment."""
        [tf], keys = await frames([timeframe]), await items(indicators)
        h = await worker.history(ticker, tf, keys, candles)
        rows = [','.join(['time UTC', 'close', *h['columns']])]
        rows += [','.join([datetime.fromtimestamp(t, timezone.utc).strftime('%Y-%m-%d %H:%M'), plain(h['close'][i], 10), *(number(v[i]) for v in h['columns'].values())]) for i, t in enumerate(h['t'])]
        return f'{ticker} {tf}, the open of each candle and the values at its close{await late(keys)}\n' + '\n'.join(rows)

    @tool('Read your journal', READS)
    async def read_journal(trader, newest: Annotated[int, Field(ge=1, le=50, description='How many experiments, decisions and notes')] = 15,
                           strategy: Annotated[str | None, Field(description='The name of a strategy, retired or not: every version of it whole, and nothing else')] = None) -> str:
        """All you know from before this call: your strategies in force, the experiments and what they gave, your last decisions with what became of each trade, and your notes."""
        if strategy is None:
            return journal_text(await store.journal(trader, newest))
        rows = await store.versions(trader, strategy)
        if not rows:
            raise Refused(f'You have no strategy {strategy!r}. read_journal without a name lists yours.')
        return versions_text(rows)

    @tool('Read your account', READS)
    async def read_account(trader) -> str:
        """Your paper account now: balance, open positions, limits, your alarms and what each brought, what each strategy made and the last trades that ended."""
        a = await store.account(trader)
        try:
            catalog = await worker.catalog()
        except Unavailable:                                 # the account is there without the indicators' names
            catalog = None
        return account_text(a, catalog=catalog)

    # ---- the alarms
    @tool('Set an alarm', WRITES)
    async def save_alarm(trader, name: Annotated[str, Field(min_length=3, max_length=60, description='What you call it; the name of one you have changes that one')],
                         conditions: Annotated[list[alarms.Condition], Field(min_length=1, max_length=alarms.MOST_CONDITIONS)],
                         timeframe: Annotated[str, Field(description='At whose closes it is judged, for example 5m or 1h: the shortest of its conditions')],
                         reason: Annotated[str, Field(min_length=5, max_length=1000, description='Why you want to be called for it, and what you will look at then')],
                         tickers: Annotated[list[str], Field(max_length=100, description='The coins it is judged for; none: every coin')] = [], match: Annotated[Literal['all', 'any'], Field(description='all: every condition at one close; any: one is enough')] = 'all',
                         quiet_minutes: Annotated[int, Field(ge=5, le=10080, description='After a ring it keeps quiet for that coin this long')] = 240, once: Annotated[bool, Field(description='true: it rings once and is over')] = False,
                         try_only: Annotated[bool, Field(description='true: only tell how often it would have rung, set nothing')] = False) -> str:
        """Be called when your conditions become true at the close of a candle, on every coin or those you name. A condition may read a longer timeframe or another coin than the alarm. The answer says how often it would have rung on the past candles held, so you can judge whether it is worth its calls. It stays until you change
        or remove it."""
        coins, catalog, [tf] = await worker.coins(), await worker.catalog(), await frames([timeframe])
        for t in tickers:
            known(t, coins, 'coin that is read')
        name, held = ' '.join(name.split()), await store.alarms(trader)
        if len(name) < 3:
            raise Refused('Give it a name of at least 3 characters.')
        a = {'alarm_id': 'new', 'name': name, 'coins': list(dict.fromkeys(tickers)) or None, 'timeframe': tf, 'match': match, 'conditions': [alarms.one(c, catalog, tf, coins) for c in conditions], 'quiet_minutes': quiet_minutes, 'once': once, 'reason': reason}
        mine = next((x for x in held if x['name'] == name), None)
        if mine is None and len(held) >= alarms.MOST and not try_only:
            raise Refused(f'You have {len(held)} alarms, the most allowed: {", ".join(x["name"] for x in held)}. Remove or change one.')
        p = await worker.rehearse(alarms.for_worker(a), 60 * quiet_minutes)
        short = lambda t: t.split(':')[1]                  # noqa: E731
        said = [f'On the last {p["days"]} days it would have called you {p["calls"]} times, {p["per_day"]:g} a day ({", ".join(f"{short(c["ticker"])} {c["rings"]}" for c in p["coins"][:12])}).' if p['days'] else 'There is not enough past to say how often it would have rung.']
        if p['now']:
            said.append(f'It is true already for {", ".join(map(short, p["now"]))}: there it rings when it becomes true again.')
        if p['without'] and p['days']:
            said.append(f'Too little past to judge: {", ".join(map(short, p["without"]))}.')
        if try_only:
            return ' '.join(['Not set.', *said])
        try:
            v = await store.add_alarm(trader, a, 'active', {k: p[k] for k in ('days', 'calls', 'per_day')})
        except psycopg.errors.UniqueViolation as e:
            raise Refused('Another call changed it at this moment. Read your account and try again.') from e
        return ' '.join([f'"{name}" v{v} is set: {"all" if match == "all" else "any"} of {"; ".join(alarms.said(c, catalog) for c in a["conditions"])} ({alarms.where(a)}).', *said])

    @tool('Remove an alarm', WRITES)
    async def remove_alarm(trader, name: str, reason: Annotated[str, Field(min_length=5, max_length=1000, description='Why it is not worth its calls any more')]) -> str:
        """Stop an alarm. What it was and what it brought stays written down."""
        a = next((x for x in await store.alarms(trader) if x['name'] == ' '.join(name.split())), None)
        if a is None:
            raise Refused(f'You have no alarm {name!r}. Yours: {", ".join(x["name"] for x in await store.alarms(trader)) or "none"}.')
        try:
            await store.add_alarm(trader, {**a, 'reason': reason}, 'removed', a['past'])
        except psycopg.errors.UniqueViolation as e:
            raise Refused('Another call changed it at this moment. Read your account and try again.') from e
        return f'"{a["name"]}" is removed.'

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
        held, step = await worker.past(tickers, tf), seconds_of(tf)
        files = '\n'.join(f'{public_url()}/data/history.csv?experiment={n}&ticker={t}' + (f' ({held[t]:,} candles, {held[t] * step / 86400:.0f} days)' if t in held else '') for t in tickers)
        return (f'Experiment {n} is open. Its data, one CSV per coin, for your own code in this session (header "Authorization: Bearer" with the key of this connector, where the session does not add it by itself):\n{files}\n'
                f'A value stands at the close of its candle: go in at the next open. Costs {FEE_PCT:g}% per side{await late(keys)}. '
                'Finish it with finish_experiment, whatever comes out.')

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
                              ticker: Annotated[str | None, Field(description='Needed for all but wait; with wait: the coin it is mostly about, if there is one')] = None, side: Literal['long', 'short'] | None = None,
                              strategy: Annotated[str | None, Field(description='The name of a saved strategy; needed to open')] = None, stop: Annotated[float | None, Field(gt=0)] = None,
                              target: Annotated[float | None, Field(gt=0, description='With adjust: none keeps the one there is; one far away lets the trade run')] = None,
                              risk_pct: Annotated[float | None, Field(ge=.01, description=f'Percent of the balance lost if the stop is hit, at most {max_risk_pct:g}')] = None,
                              next_check_minutes: Annotated[int | None, Field(ge=5, le=10080, description='Call me again after this long at the latest, whatever my alarms do')] = None) -> str:
        """One action, why, and when you want to be called again at the latest (your alarms call you earlier). It is written down with the price of this moment and carried out on paper at the open of the next 5-minute candle: an entry, a close, and from then on
        a moved stop or target. The end of every call."""
        coins, catalog = await worker.coins(), await worker.catalog()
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
        if action == 'close' and held and ticker not in coins:       # the coin left the list with the trade in it: it must still be possible to get out
            if held['status'] != 'open':
                raise Refused(f'{ticker} is not read any more, and your trade was not entered: it is dropped by itself.')
            price, closed = held['price'], held['read_to'].timestamp()
        elif ticker is not None:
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
                                              'risk_pct': risk_pct, 'reasons': reasons, 'wake': [], 'next_check_minutes': next_check_minutes})
        after = '' if action == 'wait' else 'It is carried out at the open of the next 5-minute candle; read_account shows it.' if acc and acc['running'] else 'The engine does not run now, so nothing is traded on it yet.'
        return f'Decision {n} is written down: {action}{" " + side if side else ""}{" " + ticker if ticker else ""}{f" at {plain(price, 10)}" if price else ""}. {after} You are called again by {len(mine["alarms"])} alarms, when a trade ends, and in {next_check_minutes or (acc or {"rest_minutes": 240})["rest_minutes"]} minutes at the latest.'.replace('.  ', '. ')

    return server


def history_csv(h):
    """a history of the worker as CSV: one row per candle, the time of its open in UTC, the indicators at its close"""
    names = list(h['columns'])
    yield ','.join(['time', 'open', 'high', 'low', 'close', 'volume', *names]) + '\n'
    columns = [h['columns'][n] for n in names]
    for i, t in enumerate(h['t']):
        yield ','.join([datetime.fromtimestamp(t, timezone.utc).strftime('%Y-%m-%dT%H:%M:%SZ'), *(repr(h[k][i]) for k in ('open', 'high', 'low', 'close', 'volume')), *('' if c[i] is None else repr(c[i]) for c in columns)]) + '\n'
