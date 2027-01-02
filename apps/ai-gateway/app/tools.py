"""What an AI trader can do here: read the market as EDGE's indicators see it, and write down what it thinks. No tool places an order, moves money or changes an earlier row."""
import asyncio
import csv
import functools
import inspect
import io
import json
import re
import time
from datetime import datetime, timedelta, timezone
from typing import Annotated, Literal

import psycopg.errors
from mcp.server import MCPServer
from mcp.server.mcpserver.exceptions import ToolError
from mcp.types import ToolAnnotations
from pydantic import BaseModel, ConfigDict, Field, ValidationError

from . import alarms, cases, checks, replayed
from .cases import TWO, WANTED
from .checks import BY_EDGE, FEE_PCT, HANDED, HELD_MINUTES, LEAST_REWARD, PLAN_ATR, PRICE, SEEKERS, WAIT_MINUTES, WHY_NOT, Refused, known, laid, proven, reward, session, sought, trade, waits
from .door import trader_of_request
from .engine.rules import loss_at, moved_too_far, open_value, past, risk_at
from .reading import plain, seconds_of, stands_at, value_of
from .worker import Unavailable

# an answer longer than this does not fit what a Claude session takes from one tool (25,000 tokens; figures are 2 to 3 characters a token)
MOST_CHARACTERS, MOST_FRAMES, MOST_RECENT = 50_000, 3, 200
FILE_NAME = r'^[A-Za-z0-9][A-Za-z0-9._-]{0,79}$'
REPORT_PATH, FILE_PATH, FIGURES_PATH, STAT_PATH, FILE_HOURS, MOST_FILES, MOST_FILE = '/data/report.csv', '/data/file', '/data/figures.json', '/data/edge_stat.py', 6, 5, 2 * 1024 * 1024
WAIT_PATH, WAIT_S = '/data/wait', 45                       # where a session waits for its owner's next word, and how long one question there is held
COUNT_S = 45                                               # so long count_entry waits for EDGE's count before it says to ask again
READS = dict(readOnlyHint=True, openWorldHint=False)
WRITES = dict(readOnlyHint=False, destructiveHint=False, idempotentHint=False, openWorldHint=False)

INSTRUCTIONS = f"""EDGE's desk for an AI trader of crypto. Paper only: nothing here places an order.

You remember nothing between calls: each is a new session. Start with read_journal (your theme, what your last call handed over, what your owner told you, your strategies, tests, decisions and notes) and read_account (your balance, and your
positions with why each was opened). End every call with hand_over: what the next one needs to know, and what of this system stood in your way.
One session of you works at a time: give call, the number you were called with, with everything you write. What happens meanwhile (an alarm, a trade that ends, your owner's words) opens no second session, it stands under an answer of yours as NEW.
hand_over is your last act: let your sub-agents finish first, for nothing is taken from a session that has handed over.
Your owner may talk with you on EDGE's page: YOUR OWNER SAYS in your call, or as NEW. They read there what you say with answer_owner, and nothing else you write in this session. Answer first what was asked, short and in their language; with more, that you go on; then without, and wait as it tells you.

The entry rule of a strategy (save_strategy, entry) is judged by EDGE at every close. Which strategy is launched is yours to decide (launch), once EDGE has counted its rule: once you agree to one, EDGE goes in by itself when all of it comes true, on each coin it is launched on, within 5 minutes of the close or not at all, and then calls you: look at the trade with all you have. Move its stop or its target, close it, note what you think, watch it,
or go on with your research. While you doubt a strategy leave it unlaunched: its signals are written down and followed to their end, and nothing is traded. Stop, target and the longest time a trade is held work without you. A chance you saw yourself and left is worth a line of pass_signals; EDGE follows it to its end.
You may go in yourself too, now or by an order that waits for its price. First have EDGE count that very way of going in (count_entry): what the market looks like, how it goes in, stop, target and time. Then open it with submit_decision by the number of that point, with a technical indicator that confirms it. This holds too when your owner asks for the trade. There is no most number of positions, not on one coin either: each trade has a number, and closing or adjusting names it.
For anything else save_alarm names conditions on any indicator, for one coin or every coin, also of a longer timeframe or another coin, and calls you when they become true: an anomaly that appears, or one that is over. When you are called is yours to decide: one condition is enough. An alarm stays until you change or remove it. next_check_minutes of your handoff calls you at the latest.
You are also called when the price comes as near to the stop or the target of a trade as you asked for (near_stop_pct, near_target_pct), when a trade ends, and when your owner asks. At every call look at each open trade again, from the reason you were called for. A day holds only so many calls (read_account).

A trade of yours goes in at the open of the next 5-minute candle, what EDGE goes in for you by itself at once, at the price of the moment it judges the rule (its count takes the open of the next 5-minute candle). It has a stop and a target, the target at least {LEAST_REWARD:g} times as far away as the stop. Given in ATR they are laid from the price it goes in at; in an entry rule they may stand at a line instead (stop_at, target_at: a swing, a VWAP, an average, of the timeframe you name) where that is nearer. Its size follows from its risk and the distance of the stop: the risk is yours to choose, up to the most in read_account, and a position is worth at
least 1x the balance unless its stop is so far that this would risk more. Where stop and target stand is yours to choose when you test a strategy: any form, and what was tested is what it trades with. Those of an open trade are moved only where the past proves that it helps (submit_decision, proof), and the trade then still loses no more than that most at its stop.

read_market shows every coin in a few lines; read_unusual what stands outside its own habit now, coin by coin, how often that begins and the condition to write for it; read_sheet every indicator of one coin beside its own last 30 days. Only closed candles are read.
One indicator alone is weak evidence, and indicators of one family are one piece of evidence. list_indicators explains them; with family "Contract" it says what every futures and spot figure measures, what high and low mean, and which of them are counted from the same data. All settings are fixed.

register_experiment writes an idea down and gives you the address of past candles with the indicators you named, for your own code. keep_file keeps a script, a table or a picture for your next calls. A value stands at its candle's
close, so a test goes in at the next candle's open. Measure it with EDGE's calculator, edge_stat.py, which register_experiment gives with what a rule will be judged by: it counts as the count a launch is decided by, in R and with {FEE_PCT:g}% per side for fees and slippage. Report every test with finish_experiment, the failed ones too. It uses all of its data, never half of it, and gives its figures coin by coin, for each of its rules by name.
EDGE counts whether it meets your owner's two figures: {TWO}. How many trades beyond that are enough is yours to say, by the character of the data. What your owner looks for beyond them: an average win of {WANTED} times the average loss or more. That tells you how strong it is. A new strategy is launched only on the coins that meet the first of the two as EDGE itself counts it, and EDGE refuses it where none does: save it with launch false, and its signals are written down and followed. One that meets them need not be launched: that is your judgement. It may stand on one coin alone.
Its rules hold numbers another could follow, for every way in and out; a close says whether they asked for it (by_rule). A strategy may change at any time: save_strategy keeps every version with its reason.

Every trade that ended is a case. read_cases shows those of all AI traders, why they ended so and what stood apart at the entry between winners and losers. Of your own say why with write_note (lesson, trade, cause): a handover is not taken before that. Once more when its three days after are known.
What should be avoided goes to all of them: write_note avoid. An idea stays your own."""

CALL = Annotated[int, Field(ge=0, description='The number of the call that woke this session (CALL 98 is 98). 0: your owner began it by hand')]
Ticker = Annotated[str, Field(description='The coin as read_market names it, for example CRYPTO:BTC')]
Timeframe = Annotated[str, Field(description='For example 5m, 15m, 1h or 4h')]


class Proof(BaseModel):
    """What moving a stop or a target made in cases like this one of the past: the same kind of trade, as far on its way, with the same time left."""
    model_config = ConfigDict(extra='forbid', allow_inf_nan=False)
    cases: int = Field(ge=1, description='How many. What is enough is yours to judge: say why in reasons')
    left_r: float = Field(description='The average in R from that moment on with the stop and the target left as they are, after costs')
    changed_r: float = Field(description='The same with the move you ask for')
    low_r: float = Field(description='The lower end of the 90% confidence interval of the difference, case by case (changed minus left)')


class Weighed(BaseModel):
    """How the statistics of an entry were weighed, by your Statistician where you have one. None of it is a condition of EDGE's: it is what you decided and why, and your owner reads it beside the trade."""
    model_config = ConfigDict(extra='forbid')
    by: Literal['statistician', 'myself'] = Field(description='Who weighed it: your Statistician, a sub-agent of this call, or you')
    cases_needed: int = Field(ge=1, description='How many cases you ask for here')
    why: str = Field(min_length=10, max_length=400, description='Why so many: how widely the results swing, how far apart the cases are, how alike the coins behave')
    tried: int = Field(ge=1, description='How many ways of going in, of stops and of conditions were tried before this one, in your own tests too: the best of many looks better than it is')
    verdict: str = Field(min_length=10, max_length=400, description='What you decide, and at what risk')


class Sought(BaseModel):
    """What one of your Seekers brought in this call."""
    model_config = ConfigDict(extra='forbid')
    seeker: Literal[1, 2, 3] = Field(description='1: the start of your theme. 2: a new angle, with what was not tried yet. 3: what follows after it')
    idea: str = Field(min_length=20, max_length=700, description='Its idea and the guess behind it: who is forced to move, and why')
    tried: int = Field(ge=0, description='How many combinations were tried')
    rounds: int = Field(ge=1, description='How many rounds of Seeker and Tester it went through')
    best: str = Field(min_length=10, max_length=900, description='The best it came to, coin by coin: trades, win rate, average win and loss, expectancy and its interval in R, profit factor')
    why: str = Field(min_length=10, max_length=500, description='Why it passes or fails')
    next: str = Field(min_length=10, max_length=500, description='The lead your next call begins from')


def judge(terms, weighed):
    if terms and terms['must_statistician'] and weighed.by != 'statistician':
        raise Refused('Your owner asks that your Statistician, a sub-agent, weighs what you launch and every entry of your own: give it the answer of count_entry, and write down in weighed what it said.')


Results = Annotated[list[cases.RuleResult], Field(min_length=1, max_length=60)]
Seen = Annotated[str, Field(min_length=20, max_length=4000)]


class Figures(BaseModel):
    """The figures of an experiment as a file: what finish_experiment takes."""
    model_config = ConfigDict(extra='forbid')
    results: Results
    note: Seen


class Passed(BaseModel):
    """One chance you saw yourself and left."""
    model_config = ConfigDict(extra='forbid', allow_inf_nan=False)
    ticker: str
    why_not: Literal[tuple(WHY_NOT)] = Field(description='; '.join(f'{k}: {v}' for k, v in WHY_NOT.items()))
    reasons: str = Field(min_length=20, max_length=1000, description='With the figures: what spoke against going in, and what would have changed it')
    side: Literal['long', 'short']
    timeframe: str = Field(description='The candles you saw it on')
    strategy: str | None = Field(None, description='The strategy of yours it came close to, if any')
    stop_atr: float | None = Field(None, gt=0, le=50, description=f'Where its stop would have stood, in ATR; none: {PLAN_ATR[0]:g}')
    target_atr: float | None = Field(None, gt=0, le=200, description=f'The same of its target; none: {PLAN_ATR[1]:g}')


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
        out.append(f'Beside: the average of its last {w["avg"]}, deviations and percentile of its last {w["len"]} ({alarms.PERCENTILE}).' + (f' Its chart draws a line on {line["k"]} at {beside}.' if line else ''))
    return '\n'.join(out)


def catalog_text(catalog, key=None, family=None):
    items = catalog['indicators']
    if key:
        return explained(alarms.indicator(key, catalog))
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


def unusual_text(u, catalog):
    """what can stand outside its own habit, by family: what is so now first"""
    families = {}
    for m in u['marks']:
        item, _ = alarms.out_of(m, catalog)
        families.setdefault(item['group'] if item else '?', []).append(m)
    head = f'# What is outside its own habit at the {u["timeframe"]} closes{", the newest that of " + when(datetime.fromtimestamp(u["at"], timezone.utc)) if u.get("at") else ""}\nEach line: in words (the condition), how often it begins on a day over all coins, and the coins it is so for now.' + ('' if u['days'] else ' How often is being counted: ask again in a minute.')
    line = lambda m: (f'- {alarms.said(m, catalog)} ({m["indicator"]}.{m["output"]}, {m["compare"]} {m["op"]} {m["level"]:g})' + (f', {m["per_day"]:g} a day' if m['per_day'] is not None else '')        # noqa: E731
                      + (f'. NOW: {", ".join(t.split(":")[1] for t in m["now"])}' if m['now'] else ''))
    order = sorted(families, key=lambda g: g != 'Contract')
    return '\n\n'.join([head, *(f'## {"Futures and spot" if g == "Contract" else g}\n' + '\n'.join(line(m) for m in families[g]) for g in order)])


# what a journal may take of an answer, so that it can be read whatever was written into it: nothing in it can ever be deleted
RULES_CHARS, STRATEGIES_CHARS, RULED_CHARS, SECTION_CHARS, ENTRY_CHARS, ACTIVE_SHOWN, RETIRED_SHOWN, FOUND_MOST = 10_000, 22_000, 3_500, 8_000, 2_500, 12, 8, 60


def cut(text, most, rest=''):
    return text if len(text) <= most else text[:most].rstrip() + '…' + rest


FIND = ': read_journal with find opens any of them, by its number or by words'


def section(rows, most=SECTION_CHARS, one=ENTRY_CHARS, how=''):
    """as many of the newest as fit, each at most `one` long, and how many do not; `how`: the way to those"""
    out, used = [], 0
    for r in rows:
        r = cut(r, one, ' (find)' if how else '')
        if out and used + len(r) > most:
            out.append(f'({len(rows) - len(out)} older ones are left out{how}.)')
            break
        out.append(r)
        used += len(r)
    return '\n'.join(out)


def handoff_text(h, now, catalog):
    """what the last call left: its words, and the figures it named, then and now"""
    out = [f'# What your last call handed over, {when(h["created_at"])}', *(f'{title}: {h[k]}' for k, title in HANDED if h[k]), *sought(h)]
    if h['watch']:
        shown = lambda w, v, pct: f'{alarms.number({**w, "compare": "value"}, v, catalog)},{"" if pct is None else f"p{pct:.0f}"}' if v is not None else ','                 # noqa: E731
        out.append('The figures it named, then and now (p: the percentile in the coin\'s own last 30 days, 1D 180; of a figure that is written below zero p0 is the largest):\nfigure,then,p then,now,p now\n'
                   + '\n'.join(f'"{alarms.named(w, catalog)}",{shown(w, w["v"], w["pct"])},{shown(w, *(n or (None, None)))}' for w, n in zip(h['watch'], now)))
    return '\n'.join(out)


def became(d):
    """what a decision led to, with its result once there is one"""
    if d['action'] == 'open' and d.get('status') == 'closed':
        return f'in at {plain(d["entry"], 8)}, out at {plain(d["exit"], 8)}: {cases.ended({**d, "by_rule": d["ended_by_rule"]}, ENDS)}, {usd(d["result_usd"])} ({d["result_r"]:+.2f} R)'
    if d['action'] == 'open' and d.get('status') == 'open':
        return f'open since {when(d["entry_at"])}, in at {plain(d["entry"], 8)}; its stop {plain(d["trade_stop"], 8)} and target {number(d["trade_target"]) or "none"} are laid from there'
    return d['words'] if d['action'] != 'wait' else None


HALVES = re.compile(r'\bparuh|\bseparuh|\bhal(f|ves)\b', re.IGNORECASE)


def entry_text(e, catalog):
    """the entry rule of a strategy as EDGE judges it"""
    return f'{e["side"]} {", ".join(t.split(":")[1] for t in e["coins"]) if e["coins"] else "every coin"} at the {e["timeframe"]} close where all of this is true: {"; ".join(alarms.rule_said(e, catalog))}. Stop {alarms.level_said(e, "stop", catalog)}, target {alarms.level_said(e, "target", catalog)} from the entry, {risk_text(e)}.'


def risk_text(e):
    """what an entry rule risks, and where it says another risk for a coin"""
    own = f'{e["risk_pct"]:g}% at risk, more where the least position risks more' if e.get('risk_pct') else 'the least position there may be, so that the distance of its stop says the risk'
    return own + (f' ({", ".join(f"{t.split(":")[1]} {v:g}%" for t, v in e["risks"].items())})' if e.get('risks') else '') + near_text(e)


def near_text(t):
    """how near to its stop and its target it calls its AI"""
    return ''.join(f', calls you {t[f"near_{w}_pct"]:g}% from its {w}' for w in ('stop', 'target') if t.get(f'near_{w}_pct'))


def theme_text(themes, last):
    """what its owner has it begin from, and whether that changed since its last call"""
    if not themes:
        return '# Your theme\nNone is set: you choose what to look for.'
    t, *before = themes
    new = before and (last is None or t['created_at'] > last['created_at'])
    return (f'# Your theme, set by your owner: {t["name"]}\n{t["words"]}' + (f'\nNEW since your last call; before it was "{before[0]["name"]}".' + (' Your strategies and alarms of then were put away; read_journal with a name still shows a strategy.' if t['retired'] else ' Your strategies and alarms of then stand: keep, change or retire them yourself.')
            + ' Open positions go on.' if new else ''))


def shared_line(n):
    return f'- {n["note_id"]} {n["kind"]}{", " + n["ticker"] if n["ticker"] else ""} ({n["trader"]}, {when(n["created_at"])}): {n["text"]}{" (It speaks of halves of the data: what counts is what it says of all of it)" if HALVES.search(n["text"]) else ""}'


def shared_text(rows, room):
    """the newest whole, and of every one before them its number and what it begins with: 45 of them stood nowhere, and an AI cannot leave out what it was never told (the user 2026-12-30)"""
    out, used = [], 0
    while rows[len(out):] and (not out or used + len(rows[len(out)]['text']) < 2_600):
        out.append(cut(shared_line(rows[len(out)]), 800, ' (find)'))
        used += len(out[-1])
    before = [f'{n["note_id"]}{" " + n["ticker"].split(":")[1] if n["ticker"] else ""}: {cut(" ".join(n["text"].split()), 90)}' for n in rows[len(out):]]
    return '\n'.join(out) + (f'\nBefore them, what each begins with{FIND}:\n' + section(before, room, 140, FIND) if before else '')


def test_line(e, whole=False):
    short = (lambda text, most: text) if whole else cut
    end = 'OPEN: no result yet' if e['verdict'] is None else f'{cases.holds_on(e["verdict"], e["holds"], e["pairs"])}. {"Its first rule: " if e["by_name"] and len(e["by_name"]) > 1 else ""}{e["trades"]} trades, won {number(e["win_rate_pct"])}%, {number(e["average_net_pct"])}% a trade after costs. {rules_text(e["by_name"])}{e["note"]}'
    return f'- {e["experiment_id"]} ({when(e["created_at"])}, {", ".join(e["tickers"])}, {e["timeframe"]}): {short(e["hypothesis"], 500)}\n  Rules: {short(e["rules"], 900)}\n  Result: {end}'


def decision_line(d, whole=False):
    name, end = f' by {d["name"]} v{d["version"]}' if d['name'] else '', became(d)
    levels = ', '.join(f'{k} {number(d[k])}' for k in ('price', 'stop', 'target', 'risk_pct') if d[k] is not None)
    return f'- {d["decision_id"]} ({when(d["created_at"])}): {d["action"]}{" " + d["side"] if d["side"] else ""}{" " + d["ticker"] if d["ticker"] else ""}{ {True: ", by its rules", False: ", outside its rules"}.get(d["by_rule"], "")}{name}{" (" + levels + ")" if levels else ""}. {d["reasons"] if whole else cut(d["reasons"], 1500)}' + (f'\n  What became of it: {end}' if end else '')


def note_line(n):
    return f'- {n["note_id"]} ({when(n["created_at"])}), {n["kind"]}{", " + n["ticker"] if n["ticker"] else ""}: {n["text"]}'


FOUND = (('avoid', 'What the AI traders say to avoid', shared_line), ('tests', 'Your experiments', lambda e: test_line(e, True)), ('decisions', 'Your decisions', lambda d: decision_line(d, True)), ('notes', 'Your notes', note_line),
         ('handoffs', 'What your calls handed over', lambda h: f'- {h["handoff_id"]} ({when(h["created_at"])}). ' + ' '.join([*(f'{title}: {h[k]}' for k, title in HANDED if h[k]), *sought(h)])))


def found_text(words, found):
    """whatever holds the words, whole; a list with little leaves its room to the others"""
    lists = [(title, [line(r) for r in found[k]]) for k, title, line in FOUND if found[k]]
    if not lists:
        return f'Nothing holds all of {words!r}. Fewer words find more; a number finds what stands under it.'
    room, out = MOST_CHARACTERS - 4_000, {}
    for i, (title, rows) in enumerate(sorted(lists, key=lambda x: sum(map(len, x[1])))):
        text = section(rows, room // (len(lists) - i), 12_000)
        out[title], room = f'# {title}, {len(rows)}{" or more" if len(rows) == FOUND_MOST else ""}\n{text}', max(0, room - len(text))
    return '\n\n'.join([f'What holds {words!r}, newest first', *(out[title] for title, _ in lists)])


AGAIN = {'strategy': 'one position of it on a coin at a time', 'coin': 'never while any position of yours is open on that coin', None: 'also while a position of it is open on that coin, a second one beside it'}


def runs_text(s, catalog, most_hours=None):
    """what EDGE does with a strategy, said from the row it goes by. The words its AI wrote are older than what was changed since: of 108 in use two said LAUNCHED and were not, and others another risk or more hours (audit 2026-12-30)"""
    hours = min((h for h in (s.get('hold_hours'), most_hours) if h), default=None)
    closed = f' Closed after {hours} hours at the latest.' if hours else ''
    return f'EDGE runs: {entry_text(s["entry"], catalog)} Goes in {AGAIN[s["entry"].get("one_at_a_time")]}.{closed}' if s['entry'] else f'It has no entry rule: EDGE goes in by it only when you do.{closed}'


def passing(s, counts, catalog, must_extreme):
    """the coins a strategy could be launched on by EDGE's count"""
    return [] if not s['entry'] or must_extreme and not alarms.extremes(s['entry'], catalog) else replayed.met_on(((counts or {}).get(s['strategy_id']) or [{}])[0].get('figures'), s['entry'].get('coins'))


def unsaid_text(active, counts, catalog, must_extreme):
    """those that pass, are not launched and say not why: in a part of its own, for the more strategies there are the fewer of them find a row (claude-2, 2027-01-02: 14 held, none was asked)"""
    some = [f'{s["name"]} ({", ".join(t.split(":")[1] for t in on)}{"" if s["entry"].get("one_at_a_time") else ", its positions stack"})' for s in active if not s['launched'] and not s.get('held_by') and (on := passing(s, counts, catalog, must_extreme))]
    return f'# PASS BY EDGE\'S COUNT, NOT LAUNCHED, AND NO REASON GIVEN\nLaunch each on the coins named, or say in one sentence with its figure why you hold it (save_strategy, launch false, held_because): your owner reads it beside what the rule would have made. Each is counted as its rule runs; count_entry takes one position at a time, so where positions stack the two may differ: one_at_a_time in the rule makes them the same\n{cut("; ".join(some), 1_500)}' if some else ''


def holder_text(s, counts, catalog, must_extreme):
    """of a strategy that is not launched: who holds it and why, or, where nobody said, on which coins it passes by EDGE's count"""
    if s['launched'] or not s['entry']:
        return ''
    if s['held_by']:
        return f', {"HELD BY YOU" if s["held_by"] == "ai" else "STOPPED BY YOUR OWNER"}: {s["held_because"]}'
    passes = passing(s, counts, catalog, must_extreme)
    return f', PASSES by EDGE\'s count on {", ".join(t.split(":")[1] for t in passes)}: launch it there, or say why you hold it (save_strategy, held_because)' if passes else ''


def strategies_text(active, j, catalog, room=STRATEGIES_CHARS):
    """the strategies in use: first those with an open position, then the launched ones, which are never left out, then the newest. Twelve in the order of their names hid eight launched ones, one with an open trade (audit 2026-12-30).
    Where they are many, those without a position are told shorter, the oldest first: with what EDGE runs by and makes, then in one line. A row could not go under 1,700 characters, so 19 launched ones took the room of what the other AIs say to avoid,
    of the tests and of the points (claude-2, 2027-01-02)"""
    traded, tested, counts = j['traded'], j['tested'], j['replayed']
    held = {s['name'] for s in active if any(r['open'] for r in traded.get(s['name'], []))}
    active = sorted(active, key=lambda s: (s['name'] not in held, not s['launched'], -s['created_at'].timestamp()))
    many = max(ACTIVE_SHOWN, sum(s['launched'] or s['name'] in held for s in active))

    def row(s, share, least):
        """what EDGE runs is never cut; the words, the tests and the counts beside it are, the more strategies there are"""
        n, coins, whole = s['strategy_id'], (s['entry'] or {}).get('coins'), f' (all of it: read_journal with strategy "{s["name"]}")'
        return (f'- {s["name"]} v{s["version"]} ({"LAUNCHED" + alarms.on_said(s["launched_on"], coins, s["held_back"]) if s["launched"] else "NOT LAUNCHED"}{holder_text(s, counts, catalog, j.get("must_extreme"))}, {when(s["created_at"])}). ' + '\n  '.join([
            runs_text(s, catalog, j['hold_hours']), f'Your words: {cut(s["rules"], max(least, share * 5 // 8), whole)}', f'Why this version{after(s)}: {cut(s["reason"], max(least, share // 4))}',
            cut(cases.per_coin(tested.get(n, []), traded.get(s['name'], []), coins), 300 + 2 * least), *([cut(replayed.said(*counts.get(n, (None, ()))), 1000)] if s['entry'] and counts is not None else [])]))
    def short(s, ruled):
        """`ruled`: with what EDGE runs by"""
        coins, made = (s['entry'] or {}).get('coins'), [r for r in traded.get(s['name'], []) if r['trades']]
        figures = replayed.each_said(((counts or {}).get(s['strategy_id']) or [{}])[0].get('figures'), s['launched_on'] if s['launched'] else coins)
        return (f'- {s["name"]} v{s["version"]} ({"LAUNCHED" + alarms.on_said(s["launched_on"], coins, s["held_back"]) if s["launched"] else "NOT LAUNCHED"}{holder_text(s, counts, catalog, j.get("must_extreme"))}). '
                + (runs_text(s, catalog, j['hold_hours']) if ruled else f'{s["entry"]["side"]} at the {s["entry"]["timeframe"]} close.' if s['entry'] else 'It has no entry rule.')
                + (f' EDGE\'s count: {figures}.' if figures else '') + (f' Traded: {", ".join(f"{r["ticker"].split(":")[1]} {r["trades"]}, {r["average_r"]:+.2f} R each" for r in made)}.' if made else ''))
    share, kept = RULES_CHARS // max(1, min(many, len(active))), sum(s['launched'] or s['name'] in held for s in active)
    for least in (260, 220, 180, 140):
        rows = [row(s, share, least) for s in active[:many]]
        if sum(map(len, rows)) <= room:
            break
        share = share * 2 // 3
    else:                                                   # words cut shorter than this say nothing: those that neither run nor hold a position stand by their name instead, and then the rows themselves get shorter
        while len(rows) > kept and sum(map(len, rows)) > room:
            rows.pop()
        many = min(many, len(rows))
        for ruled, most in ((True, room), (False, room + RULED_CHARS)):       # what EDGE runs by is worth more than a longer list of tests: it goes last
            for i in reversed(range(len(rows))):
                if sum(map(len, rows)) > most and active[i]['name'] not in held:
                    rows[i] = min(rows[i], short(active[i], ruled), key=len)
    rest, judged = active[many:], any(s['entry'] for s in active)
    head = '# Strategies, the newest version of each: those with an open position, the launched ones, then the newest' + (f'. "EDGE runs" is said by EDGE from the rule itself: where your words say otherwise, they are out of date. {replayed.HEAD}' if judged else '')
    more = ('\nThose told in short: read_journal with strategy "NAME" shows one whole.' if any('\n  Your words: ' not in r for r in rows) else '') + (f'\n{len(rest)} more are in use and not launched (read_journal with strategy "NAME" shows one whole; retire those you are done with): {", ".join(s["name"] for s in rest)}' if rest else '')
    return head + '\n' + ('\n'.join(rows) or 'None in use.') + cut(more, 1200)


def untried_text(named, catalog):
    """told, asked of nobody (the user 2026-12-31: "daftar indikatornya tetap tampil sebagai informasi"): the indicators no test of any AI, or none of this one's, named, and how its tests spread over the timeframes. Counted at every reading, so that what is new to EDGE stands here by itself"""
    own, others, groups = set(named['own'] or []), set(named['any'] or []), {}
    for x in catalog['indicators']:
        if x['key'] not in own and any(not o.get('late') for o in x['outs']):       # one that is known a day late cannot be waited for, and every tool refuses it (claude-3, 2027-01-02)
            groups.setdefault(x['key'] in others, {}).setdefault(x['group'], []).append(x['key'])
    said = lambda g: '; '.join(f'{k}: {", ".join(v)}' for k, v in g.items()) or 'none'      # noqa: E731
    return (f'# NOT TRIED YET, for your information: nothing asks you to try them. That one stands here says nothing of its worth: take only what has a reason to help your theme\nNamed by no test of any AI: {said(groups.get(False, {}))}\nBy others, not by you: {said(groups.get(True, {}))}\n'
            f'Your tests by timeframe: {", ".join(f"{t} {(named["frames"] or {}).get(t, 0)}" for t in catalog["timeframes"])}')


# a full journal gives way from its first of these to its last: the theme, the last handover, the owner's words, what there is to judge and what runs are not among them. How each is read otherwise stands beside it
GIVES_WAY = {'untried': '', 'almost': ': read_journal with find opens an experiment by its number', 'holds': ': read_journal with find opens an experiment by its number', 'points': ': count_entry with point opens one', 'before': FIND,
             'retired': ': read_journal with strategy "NAME" shows one', 'shared': FIND, 'tests': FIND, 'notes': FIND, 'decisions': FIND, 'talk': '', 'files': '', 'strategies': ': read_journal with strategy "NAME" shows one'}


def shorter(text, most, how, names=()):
    """a part of the journal in `most` characters: its heading, the first of its rows, and the way to the rest. `names`: [(what stands before them, the strategies)], those left out are named"""
    if len(text) <= most:
        return text

    def tail(out):
        left = [(w, [n for n in those if f'\n- {n} v' not in out]) for w, those in names]
        return f'\n(The journal is full: the rest is left out{how}.{"".join(f" {w}: {cut(", ".join(x), 2_000)}." for w, x in left if x)})'
    head, *rows = re.split(r'\n(?=- )', text)
    out = head if len(head) + len(tail(head)) <= most else cut(head.split('\n')[0], 160)
    for r in rows:
        if len(more := f'{out}\n{r}') + len(tail(more)) > most:
            break
        out = more
    return out + tail(out)


def fitted(parts, most=MOST_CHARACTERS - 200, names=()):
    """the journal as one text that always fits: four AI traders could not open theirs, and two worked without their theme (2026-12-31, ERRORS M1887)"""
    over = lambda: len('\n\n'.join(parts.values())) - most        # noqa: E731
    for k, how in GIVES_WAY.items():
        if (n := over()) > 0 and k in parts:
            parts[k] = shorter(parts[k], max(0, len(parts[k]) - n), how, names if k == 'strategies' else ())
    return cut('\n\n'.join(parts.values()), most)


def journal_text(j, now=(), catalog=None, address=lambda f: ''):
    """`now`: the figures the last handoff named, as they are; `address`: where a file is fetched"""
    c, (last, *before) = j['counts'], j['handoffs'] or [None]
    parts = {'theme': theme_text(j['themes'], last)}
    left = lambda: MOST_CHARACTERS - sum(map(len, parts.values()))      # noqa: E731
    parts['last'] = (handoff_text(last, now, catalog) if last else '# What your last call handed over\nNothing: this is your first call, or none before it handed over.')
    if before:
        parts['before'] = ('# The calls before it\n' + '\n'.join(f'- {when(h["created_at"])}: {cut(h["saw"], 300)}' + (f' Waiting for: {cut(h["waiting_for"], 150)}' if h['waiting_for'] else '') for h in before))
    if j['owner']:
        parts['owner'] = ('# What your owner told you, newest first\n' + section([f'- {when(o["at"])}: {o["text"]}' for o in j['owner']], 3_000))
    if (j.get('named') or {}).get('told') and (catalog or {}).get('indicators'):
        parts['untried'] = (untried_text(j['named'], catalog))
    if j['files']:
        parts['files'] = (f'# Files you kept, newest first (each address works for {FILE_HOURS} hours: curl -sS -o NAME \'ADDRESS\')\n' + section([f'- {f["name"]} ({when(f["created_at"])}, {max(1, f["size"] // 1024):,} KB): {f["about"]} {address(f)}' for f in j['files']], 3_000 - 1_300 * bool(j['talk'])))
    active, retired = [s for s in j['strategies'] if s['status'] == 'active'], [s for s in j['strategies'] if s['status'] != 'active']
    parts['strategies'] = (strategies_text(active, j, catalog, min(STRATEGIES_CHARS, left() - 21_000)))
    if unsaid := unsaid_text(active, j['replayed'], catalog, j.get('must_extreme')):
        parts['unsaid'] = unsaid
    if any(not s['entry'] for s in active):
        parts['no_rule'] = ('# NO ENTRY RULE: EDGE cannot tell when these come true, so it can neither launch nor follow them. Save each again with entry\n' + cut(', '.join(s['name'] for s in active if not s['entry']), 400))
    if retired:
        retired.sort(key=lambda s: s['created_at'], reverse=True)
        parts['retired'] = ('# Retired strategies, newest first\n' + '\n'.join(f'- {s["name"]} v{s["version"]} ({when(s["created_at"])}): {cut(s["reason"], 160)}' for s in retired[:RETIRED_SHOWN])
                   + (f'\n({len(retired) - RETIRED_SHOWN} older ones are left out.)' if len(retired) > RETIRED_SHOWN else ''))
    if j['to_judge']:
        parts['to_judge'] = ('# Trades to judge: they ended and you said nothing of them, or their three days after are known since. Say with write_note, kind lesson, trade and cause, why each ended so (read_cases shows one whole)\n'
                   + '\n'.join(f'- {"Its three days after are known. " if "after" in t["moments"] else ""}Trade {t["trade_id"]}: {t["side"]} {t["ticker"]}, {cases.ended(t, ENDS)}, {t["result_r"]:+.2f} R. {cases.way_text(t, t["moments"])}' for t in j['to_judge']))
    if j['milestones']:
        parts['milestones'] = ('# Strategies to judge: they made their 10th or 20th trade. After 10 say how it looks, after 20 decide: proven, changed or retired. A note that names the strategy settles it\n'
                   + '\n'.join(f'- {m["name"]} v{m["version"]}: {m["trades"]} trades, {m["won"]} won, {m["average_r"]:+.2f} R a trade, {usd(m["usd"])}' for m in j['milestones']))
    if j['holds']:
        parts['holds'] = (f'# MEETS YOUR OWNER\'S TWO FIGURES, NOT LAUNCHED ({TWO}). By the figures of your own test. What decides is EDGE\'s own count of the rule, in R (count_entry); a test told by percent is from before 2 Jan 2027 and may say something else. For you to know: whether to launch any of it is yours to decide\n' + section([f'- {result_text(r)}' for r in j['holds']], 3_000))
    if j['almost']:
        parts['almost'] = ('# ALMOST: one of the two figures holds. An idea may be changed a little and tested again: another condition, stop, target or timeframe, or this coin alone\n' + section([f'- {result_text(r)}. Lacks: {"; ".join(cases.weak(r))}' for r in j['almost']], 1_500))
    if j['shared']:
        parts['shared'] = ('# What the AI traders say to avoid, read by all of them. It is what one of them saw: test it before you lean on it; one that is wrong is corrected by a note that replaces it\n'
                   + shared_text(j['shared'], max(400, min(7_000, (left() - 9_000) // 5))))
    if j['talk']:
        parts['talk'] = ('# What you and your owner said in your last talks, oldest first. What is said there is for the talk: what holds from now on goes into your notes or your strategies\n' + section([f'- {when(s["at"])} (talk {s["talk_id"]}) {"your owner" if s["by"] == "owner" else "you"}{f" ({checks.seen(s)})" if s["by"] == "owner" and checks.seen(s) else ""}: {cut(s["words"], 700)}' for s in j['talk'][::-1]], max(400, min(5_000, (left() - 3_000) // 6))))
    if j['points']:
        parts['points'] = ('# Ways of going in EDGE counted for you, newest first (count_entry with point: all of it)\n' + section([f'- Point {p["point_id"]} ({when(p["created_at"])}), {p["entry"]["side"]} {p["ticker"].split(":")[1]} {p["entry"]["timeframe"]}: {cut("; ".join(alarms.rule_said(p["entry"], catalog)), 260)}; in {alarms.enter_said(p["entry"], catalog)}. {cut(replayed.point_said(p), 420)}' for p in j['points']], max(400, min(2_400, (left() - 6_000) // 6))))
    room = max(400, min(SECTION_CHARS, (left() - 3_000) // 3))         # what these three may take of what is left
    parts['tests'] = (f'# Experiments: {c["all"]} registered, {c["finished"]} finished, {c["supported"]} of them with a rule that holds on some coin'
                      + ('\n' + section(list(map(test_line, j['experiments'])), room, min(ENTRY_CHARS, room), FIND) if j['experiments'] else ''))
    parts['decisions'] = ('# Decisions, newest first\n' + (section(list(map(decision_line, j['decisions'])), room, min(ENTRY_CHARS, room), FIND) or 'None yet.'))
    parts['notes'] = ('# Notes, newest first\n' + (section(list(map(note_line, j['notes'])), room, min(ENTRY_CHARS, room), FIND) or 'None yet.'))
    return fitted(parts, names=[(w, [s['name'] for s in active if s['launched'] == on]) for w, on in (('LAUNCHED and left out', True), ('In use, not launched, and left out', False))])


def result_text(r):
    """a rule of a test on one coin, with the figures the two are read from: in R, or in percent where the test is from before it was asked for"""
    pct, rs = (lambda v: '?' if v is None else cases.signed(v)), (lambda v: '?' if v is None else f'{v:+.2f} R')
    made = (f'{cases.said(r)} a trade, {rs(r["without_signal_r"])} without the signal, {rs(r["ci_low_r"])} at its lower end' if cases.in_r(r) else
            f'{pct(r["average_net_pct"])} a trade, {pct(r["without_signal_pct"])} without the signal, {f"{pct(r['ci_low_pct'])} at its lower end" if r["ci_low_pct"] is not None else f"{pct(r['without_best_pct'])} without its best 5%"}, by percent and not yet in R')
    return f'Experiment {r["experiment_id"]}, rule {r["rule"] or "?"}, {r["ticker"].split(":")[1]} {r["timeframe"]}: {r["trades"]} trades, {made}, {number(r["win_rate_pct"])}% won' + (f', average win {x:.1f}x the average loss' if (x := cases.payoff([r])) else '')


def rules_text(named):
    """what each rule of a test made, where it held several"""
    return 'By rule: ' + ', '.join(f'{r["rule"]} {r["trades"]} trades' + (f' {cases.said(r)}' if r['trades'] else '') for r in named) + '. ' if named and len(named) > 1 else ''


def after(s):
    return f' (after trade {", ".join(map(str, s["trades"][-5:]))})' if s['trades'] else ''


def versions_text(rows, counted=None, catalog=None):
    """`counted`: {strategy id: what EDGE counted of it and what its own test said}"""
    return '\n\n'.join([f'# {rows[0]["name"]}, every version, newest first', section([f'v{s["version"]} ({s["status"]}{", launched" + alarms.on_said(s["launched_on"], (s["entry"] or {}).get("coins"), s["held_back"]) if s["launched"] else ", not launched" if s["status"] == "active" else ""}, {when(s["created_at"])}). {runs_text(s, catalog, s["most_hours"])}\nYour words: {s["rules"]}\nWhy{after(s)}: {s["reason"]}' + (f'\n{replayed.said(*counted[s["strategy_id"]], coins=True)}' if s['strategy_id'] in (counted or {}) else '') for s in rows], 40_000, 40_000),        # whole: the next version is written from it
                        *([f'# Its entry rule now, in the form save_strategy takes\n{json.dumps(alarms.written(rows[0]["entry"]), ensure_ascii=False)}'] if rows[0].get('entry') else [])])


def usd(v):
    return f'{"-" if v < 0 else ""}${abs(v):,.2f}'


def alarm_text(a, catalog):
    name = f'- "{a["name"]}" v{a["strategy_version"] if a["strategy_id"] else a["version"]} ({alarms.where(a)}; {"all" if a["match"] == "all" else "any"} of: {"; ".join(alarms.rule_said(a, catalog))}). '
    if a['strategy_id']:
        return (name + (f'On {a["past"]["days"]} past days {a["past"]["per_day"]:g} times a day. ' if a['past'].get('days') else '') + (f'The entry rule of that strategy{", launched" * bool(a["launched_on"] or a["held_back"])}{alarms.on_said(a["launched_on"], a["coins"], a["held_back"])}: EDGE goes in by itself. ' if a['launched'] else 'The entry rule of a strategy that is NOT LAUNCHED: its signals are written down, nothing is traded. ')
                + (f'Came true {a["rings"]} times since {when(a["created_at"])}, last {when(a["last"])} for {", ".join(t.split(":")[1] for t in a["last_coins"])}.' if a['rings'] else f'Not true yet since it was set {when(a["created_at"])}.'))
    past = f'On {a["past"]["days"]} past days {a["past"]["per_day"]:g} times a day. ' if a['past'].get('days') else ''
    rang = f'Rang {a["rings"]} times since {when(a["created_at"])}, {a["trades"]} led to a trade, last {when(a["last"])} for {", ".join(t.split(":")[1] for t in a["last_coins"])}.' if a['rings'] else f'Has not rung since {when(a["created_at"])}.'
    left = '; '.join(f'{r["ticker"].split(":")[1]} {when(r["at"])} ' + ', '.join(f'{r[k]:+.1f}% after {h} h' for h, k in ((24, 'h24_pct'), (72, 'h72_pct')) if r[k] is not None) + f' (between {r["low_pct"]:+.1f}% and {r["high_pct"]:+.1f}%)' for r in a['missed'][:MISSED_SHOWN])
    return f'{name}{"Once. " if a["once"] else ""}Quiet for {a["quiet_minutes"]} minutes after a ring. {past}{rang}{f" Rings you did not trade, and the price after: {left}." if left else ""} Why: {a["reason"]}'


NO_PRICE_MINUTES, MISSED_SHOWN = 20, 4


def still_at_risk(t):
    """what a trade loses at its stop as that stands now, in percent of the balance it went in with. Until 2027-01-01 that of its first stop stood here whatever became of it: 3.0% for a trade that could lose 1.5 (Claude 1)"""
    now = t['risk_pct'] * loss_at(t['side'], 1, t['entry'], t['stop']) / loss_at(t['side'], 1, t['entry'], t['first_stop'])
    return f'{t["risk_pct"]:.1f}% at risk' if abs(now - t['risk_pct']) < .05 else f'{f"{now:.1f}%" if now > 0 else "nothing"} at risk at its stop of now ({t["risk_pct"]:.1f}% when it went in)'


def held_text(t, now):
    """how long a position is open, and when EDGE closes it; one from before EDGE did so has the time of its strategy, and its AI closes it"""
    hours, most = (now - t['entry_at']).total_seconds() / 3600, t['rule_hours']
    if t['hold_hours']:
        return f'open {hours:.0f} h, EDGE closes it after {t["hold_hours"]}' + near_text(t)
    return f'open {hours:.0f} h' + ('' if not most else f' of at most {most}' if hours < most else ', ITS TIME IS OVER')


def why_text(t, catalog):
    """why a position was opened: it stays with the position, however many decisions came after it"""
    stood = '; '.join(f'{alarms.named({**w, "ticker": None}, catalog)} {alarms.number({**w, "compare": "value"}, w["v"], catalog)}' for w in t.get('confirmed_by') or [])
    return f'\n  {"Why EDGE went in" if t["by_edge"] else "Why you opened it"}: {cut(t["reasons"], 1500)}' + (f'\n  Confirmed by: {stood}' if stood else '')


AFTER = ('h24', 'h48', 'h72', 'best_r', 'worst_r', 'target_hours')


# what a photograph keeps of an output that history.csv gives as it is (reading.py value_of): the same name for both let a rule learned on one be written for the other (audit 2026-12-30)
HELD_AS = {'line': '.away_pct', 'running': '.change20', 'compound': '.change20_pct'}


def report_csv(rows, catalog):
    """every signal and every trade of an AI trader as one table, for its own code: what came of each, and each indicator at the entry by timeframe, with its percentile among the coin's own 30 days. A column says in its name what
    it holds where that is not the output itself"""
    held_as = {f'{x["key"]}.{o["k"]}': HELD_AS.get(o['kind'], '') for x in catalog['indicators'] for o in x['outs']}
    plain_columns = [k for k in (rows[0] if rows else {}) if k not in ('way', 'after', 'frames', 'btc')]
    figures, names = [], {}
    for r in rows:
        f = {}
        for where, frames in (('', r['frames']), ('btc.', {tf: v for tf, v in (r['btc'] or {}).items()})):
            for tf, outs in (frames or {}).items():
                for k, x in outs.items():
                    f[f'{where}{tf}.{k}{held_as.get(k, "")}'] = int(x['on']) if 'on' in x else x.get('v')
                    if x.get('pct') is not None:
                        f[f'{where}{tf}.{k}.pct30d'] = x['pct']
        names.update(dict.fromkeys(f))
        figures.append(f)
    out = io.StringIO()
    w = csv.writer(out, lineterminator='\n')
    w.writerow([*plain_columns, 'way_hours', 'way_best_r', 'way_worst_r', *(f'after_{k}' for k in AFTER), *names])
    said = lambda v: v.strftime('%Y-%m-%dT%H:%M:%SZ') if isinstance(v, datetime) else int(v) if isinstance(v, bool) else v      # noqa: E731
    for r, f in zip(rows, figures):
        way, after = r['way'] or {}, r['after'] or {}
        w.writerow([*(said(r[k]) for k in plain_columns), way.get('hours'), way.get('best_r'), way.get('worst_r'), *(after.get(k) for k in AFTER), *(f.get(k) for k in names)])
    return out.getvalue()


def signals_text(a):
    """what the entry rules made by themselves, and the chances the AI left"""
    out = []
    r = lambda v: '' if v is None else f' ({v:+.2f} R)'      # noqa: E731
    if a['signals_made']:
        out.append('# What your entry rules make left alone: followed to stop, target or time, whatever you did with the trade\n' + '\n'.join(
            f'- {m["name"]} v{m["version"]}{f", since replaced by v{m["newest"]}" if m["newest"] != m["version"] else "" if m["launched"] else ", NOT LAUNCHED"}: {m["signals"]} signals, {m["ended"]} ended' + (f', {m["won"]} of them won ({100 * m["won"] / m["ended"]:.0f}%), {m["average_r"]:+.2f} R each' if m['ended'] else '')
            + (f'; {m["taken"]} gone in for{r(m["taken_r"])}, {m["passed"]} not{r(m["passed_r"])}' if m['taken'] and m['passed'] else '')
            + (f'; besides, {m["no_room"]} not gone in for since a line stood too near{r(m["no_room_r"])}, by the distances in ATR' if m['no_room'] else '')
            + (f'; besides, {m["gated"]} that EDGE lets be, for it was late or the rule was true already{r(m["gated_r"])}' if m['gated'] else '') for m in a['signals_made']))
    if a['passed']:
        way = lambda g: f'{g["ended_by"]}, {g["result_r"]:+.2f} R' if g['ended_by'] else 'STILL FOLLOWED' + ('' if g['best_r'] is None else f': at best {g["best_r"]:+.2f} R, at worst {g["worst_r"]:+.2f} R until {when(g["read_to"])}')      # noqa: E731
        out.append('# Chances that were left, and how each goes by the rule\n' + '\n'.join(f'- {g["side"]} {g["ticker"].split(":")[1]}, {when(g["at"])}{", " + g["name"] if g["name"] else ""}: left, {BY_EDGE.get(g["why_not"]) or WHY_NOT.get(g["why_not"], g["why_not"])}; {way(g)}' for g in a['passed']))
    return out


def account_text(a, now=None, catalog=None):
    acc, now = a['account'], now or datetime.now(timezone.utc)
    if acc is None:
        return 'You have no account yet: the engine has not started for you.'
    balance = acc['start_balance'] + sum(m['usd'] for m in a['made'])
    running = [(t, open_value(t['side'], t['quantity'], t['entry'], t['price'], t['funding_usd'])) for t in a['open'] if t['status'] == 'open']
    out = [f'# Account (paper)\nBalance {usd(balance)}, began with {usd(acc["start_balance"])}; with the open positions {usd(balance + sum(v for _, v in running))}.'
           + (' TRADING IS PAUSED by the owner: nothing can be opened.' if acc['paused'] else '') + ('' if acc['running'] else f' THE ENGINE STANDS STILL since {when(acc["ticked_at"])}: decisions wait for it.'),
           f'What holds for a trade, and nothing else does: at most {acc["risk_pct"]:g}% of the balance at risk; worth at least {acc["least_leverage"]:g}x the balance, unless that would risk more; all together at most {acc["max_leverage"]:g}x; closed by EDGE after {acc["hold_hours"]} hours at the latest. '
           f'Any number of positions, also of one coin. {acc["calls_per_day"]} calls a day ({a["calls_today"]} used); your owner\'s calls do not count.' + (' An entry of your own names the technical indicators that confirm it.' if acc['must_confirm'] else '')
           + ' Every entry of your own and every rule you launch stands on a count of EDGE\'s (count_entry); how good it must be is yours to judge.'
           + (f' A strategy you launch anew and an entry of your own meet the least figures of your owner, as EDGE counts them: on each coin by itself an expectancy above 0 in R with at least {replayed.LEAST_ABOVE}% of its 90% interval above 0. A strategy is launched on the coins that meet them; on its others its signals are only written down. EDGE counts every one anew each day: a launched coin that no longer meets them is held back until it does, a position that is open goes on. A strength of the evidence of 3, and all coins counted together, were asked for until 31 Dec 2026, a profit factor of 1.3 until 1 Jan 2027, and are no more, whatever your notes say.' if acc['must_prove'] else '')
           + (f' A strategy you launch and a point you go in by hold at least one extreme among their conditions: {alarms.extreme_words(catalog or {})}.' if acc['must_extreme'] else '')]
    rows = [f'- Trade {t["trade_id"]}: {t["side"]} {t["ticker"]} by {t["name"]} v{t["version"]}, in at {plain(t["entry"], 8)} {when(t["entry_at"])}, {plain(t["price"], 8)} at {t["read_to"]:%H:%M} UTC, stop {plain(t["stop"], 8)}, target {number(t["target"]) or "none"}, '
            f'{held_text(t, now)}, {still_at_risk(t)}, {t["leverage"]:.1f}x, {usd(v)} ({v / t["risk_usd"]:+.2f} R){", closing" if t["close_from"] else ""}'
            + (f'. NO CANDLE OF IT SINCE {when(t["read_to"])}: its stop is not followed until one comes' if now - t['read_to'] > timedelta(minutes=NO_PRICE_MINUTES) else '') + why_text(t, catalog) for t, v in running]
    rows += [f'- Trade {t["trade_id"]}: {t["side"]} {t["ticker"]} goes in at the next 5-minute candle' + why_text(t, catalog) for t in a['open'] if t['status'] == 'entering' and not waits(t)]
    out.append(f'# Open positions, {len(rows)}\n' + (section(rows, 24_000, 2_000) or 'None.'))
    orders = [f'- Trade {t["trade_id"]}: {t["side"]} {t["ticker"]} by {t["name"]} v{t["version"]} waits for {plain(t["enter_at"], 8)}' + (f', now {plain(t["price"], 8)}' if t['price'] else '') + f', stop {plain(t["stop"], 8)}, target {number(t["target"]) or "none"}, '
              + (f'until {when(t["enter_until"])}' if t['enter_until'] else 'until you take it back') + (', being taken back' if t['close_from'] else '') + why_text(t, catalog).replace('Why you opened it', 'Why you placed it') for t in a['open'] if waits(t)]
    if orders:
        out.append(f'# Orders that wait for their price, {len(orders)}\n' + section(orders, 12_000, 1_500))
    out += signals_text(a)
    out.append(f'# Your alarms, {len(a["alarms"])}\n' + (section([alarm_text(x, catalog) for x in sorted(a['alarms'], key=lambda x: x['strategy_id'] is not None)], 14_000, 1_500) or f'None: only a trade that ends and the time call you (after {acc["rest_minutes"]} minutes where your handoff names no time).'))
    out.append('# What your strategies made\n' + ('\n'.join(f'- {m["name"]} v{m["version"]}{" (its test held)" if m["tested"] else ""}: {m["trades"]} trades, {m["won"]} won, {m["average_r"]:+.2f} R a trade, {usd(m["usd"])}{f", {m['outside']} closed outside its rules" if m["outside"] else ""}' for m in a['made']) or 'No trade has ended yet.'))
    if a['closed']:
        out.append('# Last trades that ended\n' + '\n'.join(f'- {when(t["ended_at"])}: {t["side"]} {t["ticker"]} by {t["name"]} v{t["version"]}, {plain(t["entry"], 8)} to {plain(t["exit"], 8)}, {cases.ended(t, ENDS)}, {usd(t["result_usd"])} ({t["result_r"]:+.2f} R)' for t in a['closed']))
    return '\n\n'.join(out)


PRICES = ('open', 'high', 'low', 'close')                   # a stop and a target are met by the high and the low, not by the close
BEGINS = {'oi': 'open interest', 'ls': 'long and short accounts', 'fr': 'running funding', 'lo': 'liquidations'}


def further(frame, step, now):
    """how far back a coin's past goes with the older files, where that is further than it goes without them, and which futures figures begin later"""
    reach, day = frame.get('reach'), lambda t: datetime.fromtimestamp(t, timezone.utc).date().isoformat()
    if not reach:
        return ''
    if reach['from'] > now - (frame['past'] + 2) * step - 2 * 86400:
        traded = reach['begins'].get('c')
        return f'; its futures figures from {day(traded)}' if traded and traded > reach['from'] + 7 * 86400 else ''
    late = [f'{name} from {day(t)}' for k, name in BEGINS.items() if (t := reach['begins'].get(k)) and t > reach['from'] + 7 * 86400]
    return f'; from {day(reach["from"])}: {(now - reach["from"]) / step:,.0f} candles' + (f', {", ".join(late)}' if late else '')


ENDS = {'stop': 'stop', 'target': 'target', 'ai': 'closed by you', 'gap': 'opened past the stop', 'time': 'its time was over'}


def strict(tool):
    """An argument the tool does not have is refused with its name, not dropped (a condition's own timeframe was: the alarm then judged another one), and so is a number that is none"""
    model = tool.fn_metadata.arg_model
    model.model_config = {**model.model_config, 'extra': 'forbid', 'allow_inf_nan': False}
    model.model_rebuild(force=True)
    tool.parameters['additionalProperties'] = False


def build(store, worker, max_risk_pct, public_url, links) -> MCPServer:
    """`public_url()`: this gateway's own address as its caller wrote it; `links`: addresses that need no key (links.py)"""
    server = MCPServer('edge-ai-gateway', title='EDGE AI trader desk', instructions=INSTRUCTIONS, version='1', log_level='WARNING')

    shown = {}                                              # {trader: what it was shown under a reading}, which may have been a sub-agent's: once each, until its own session is given it with something it writes

    async def news(now, told):
        """what came for the session at work since it was called"""
        if now is None or now['over']:
            return ''
        seen = shown.setdefault(now['run_id'], {'added': 0, 'said': 0})
        new = [r for r in await store.news(now['run_id'], told) if told or r['added_id'] > seen['added']]
        said = [r for r in await store.spoken(now['trader'], now['run_id'], told) if told or r['said_id'] > seen['said']]
        if new:
            seen['added'] = new[-1]['added_id']
        if said:
            seen['said'] = said[-1]['said_id']
        if told and now['waits_at'] and (new or said):      # what it waited for is there: it is at work again
            await store.waits(now['run_id'], False)
        return f'\n\n# NEW since call {now["run_id"]} began\n' + '\n'.join([*(f'- {r["words"]}' for r in new), *(f'- YOUR OWNER SAYS (talk {r["talk_id"]}{"; " * bool(checks.seen(r))}{checks.seen(r)}): {r["words"]}' for r in said)]) if new or said else ''

    def tool(title, annotations):
        """A tool that knows its trader from the key, says a refusal in words, and is written down in ai_trader.call."""
        writes = not annotations['readOnlyHint']

        def wrap(fn):
            takes = inspect.signature(fn).parameters

            @functools.wraps(fn)
            async def run(**asked):
                trader, began, refused, text = trader_of_request.get(), time.monotonic(), None, ''
                now = await store.call_now(trader)
                try:
                    if writes:
                        session(now, asked['call'])
                    if fn.__name__ == 'hand_over' and (new := await news(now, True)):
                        raise Refused(f'Not yet: see to this first, or say in saw why you leave it. Then hand over again.{new}')
                    if now and now['waits_at'] and not now['over'] and fn.__name__ != 'answer_owner':
                        await store.waits(now['run_id'], False)                      # it does not wait, it works
                    text = await fn(trader, **{k: v for k, v in asked.items() if k in takes})
                    if len(text) > MOST_CHARACTERS:
                        raise Refused(f'The answer is {len(text):,} characters and {MOST_CHARACTERS:,} fit. Ask for less: fewer timeframes, candles or rows.')
                    if fn.__name__ == 'answer_owner':
                        now = await store.call_now(trader)
                    return text + await news(now, writes)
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
            run.__signature__ = inspect.signature(fn).replace(parameters=[*([inspect.Parameter('call', inspect.Parameter.POSITIONAL_OR_KEYWORD, annotation=CALL)] if writes else []), *(p for n, p in takes.items() if n != 'trader' and not (writes and n == 'call'))])
            run.__annotations__ = {**({'call': CALL} if writes else {}), **{k: v for k, v in fn.__annotations__.items() if k != 'trader'}}
            server.add_tool(run, name=fn.__name__, title=title, description=inspect.getdoc(fn), annotations=ToolAnnotations(title=title, **annotations), structured_output=False)
            strict(server._tool_manager.get_tool(fn.__name__))
            return fn
        return wrap

    async def frames(timeframes):
        catalog = await worker.catalog()
        return [known(tf, catalog['timeframes'], 'timeframe') for tf in dict.fromkeys(timeframes)]

    async def items(indicators):
        catalog = await worker.catalog()
        if 'all' in indicators:
            return [x['key'] for x in catalog['indicators'] if x['outs']]
        for key in indicators:
            if not alarms.indicator(key, catalog)['outs']:
                raise Refused(f'{key} has no value per candle.')
        return list(dict.fromkeys(indicators))

    async def late(keys):
        """the outputs of these that no candle of the past can be given: they are known a day after it"""
        out = [f'{x["key"]}.{o["k"]}' for x in (await worker.catalog())['indicators'] if x['key'] in keys for o in x['outs'] if o.get('late')]
        return f'. {", ".join(out)} is not in it: it is known a day after its candle' if out else ''

    async def readings(wanted):
        """[(value, percentile) or None]: each figure of a coin as it is now"""
        frames = {}
        for t in dict.fromkeys(w['ticker'] for w in wanted):
            try:
                frames.update({(t, f['tf']): f for f in (await worker.sheet(t, list(dict.fromkeys(w['timeframe'] for w in wanted if w['ticker'] == t))))['frames']})
            except Unavailable:                             # this coin cannot be read now; the others can
                pass
        return [(w['ticker'], w['timeframe']) in frames and value_of(frames[w['ticker'], w['timeframe']], w['indicator'], w['output']) or None for w in wanted]

    # ---- reading
    @tool('Read the whole market', READS)
    async def read_market(trader) -> str:
        """Every coin in a few lines: its price and change, and per timeframe whose figure stands in the outer 2% of the coin's own 30 days and what began in the last 2 candles."""
        return await worker.map_text()

    @tool('Read what is unusual', READS)
    async def read_unusual(trader, timeframe: Timeframe = '15m') -> str:
        """What stands outside its own habit now: every indicator that can, by its own fixed line (the dark bars of the chart) or at the ends of its past, how often that begins on a day over all coins, on which coins it is so now, and the condition to write for it in an alarm or an entry rule. Where an idea may begin; an anomaly
        of your own is counted with over and compare percentile or sd. For the moment it is over: the same condition with op crosses_below (of a flag: crosses_below 0.5)."""
        [tf], catalog = await frames([timeframe]), await worker.catalog()
        return unusual_text(await worker.unusual(tf), catalog)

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
    async def read_recent(trader, ticker: Ticker, timeframe: Timeframe, indicators: Annotated[list[str], Field(max_length=6, description='Keys from list_indicators, at most 6; none: the prices alone')] = [],
                          candles: Annotated[int, Field(ge=2, le=MOST_RECENT)] = 50) -> str:
        """The last candles of a coin with a few indicators beside their prices, to see how they got here. For a test of an idea on the past use register_experiment."""
        [tf], keys = await frames([timeframe]), await items(indicators)
        h = await worker.history(ticker, tf, keys, candles)
        rows = [','.join(['time UTC', *PRICES, *h['columns']])]
        rows += [','.join([datetime.fromtimestamp(t, timezone.utc).strftime('%Y-%m-%d %H:%M'), *(plain(h[k][i], 10) for k in PRICES), *(number(v[i]) for v in h['columns'].values())]) for i, t in enumerate(h['t'])]
        return f'{ticker} {tf}, the open of each candle and the values at its close{await late(keys)}\n' + '\n'.join(rows)

    @tool('Read your journal', READS)
    async def read_journal(trader, newest: Annotated[int, Field(ge=1, le=50, description='How many experiments, decisions and notes')] = 15,
                           strategy: Annotated[str | None, Field(description='The name of a strategy, retired or not: every version of it whole, and nothing else')] = None,
                           find: Annotated[str | None, Field(min_length=1, max_length=200, description='Words (every one has to stand in it) or one number: only what holds them, whole: what any AI trader says to avoid, and your own experiments, decisions, notes and handovers, however old. Look here before a new idea: "LIT absorption", "132"')] = None) -> str:
        """All you know from before this call: your theme, what the last one handed over, with its figures then and now, what your owner told you, the files you kept, your strategies in force, the experiments and what they gave, your last decisions with what became of each trade, and your notes."""
        if find is not None:
            if strategy is not None or not find.split():
                raise Refused('find takes words or a number, and stands by itself.')
            return found_text(' '.join(find.split()), await store.find(trader, find, FOUND_MOST))
        if strategy is None:
            j = await store.journal(trader, newest)
            return journal_text(j, await readings(j['handoffs'][0]['watch']) if j['handoffs'] else (), await named_catalog(),
                                lambda f: links.make(public_url(), trader, 'GET', FILE_PATH, 60 * FILE_HOURS, id=f['file_id']))
        rows = await store.versions(trader, strategy)
        if not rows:
            raise Refused(f'You have no strategy {strategy!r}. read_journal without a name lists yours.')
        return versions_text(rows, await store.replayed(trader), await named_catalog())

    async def named_catalog():
        """the indicators' names; without the service a text goes by their keys, and is there all the same"""
        try:
            return await worker.catalog()
        except Unavailable:
            return None

    @tool('Read your account', READS)
    async def read_account(trader) -> str:
        """Your paper account now: balance, open positions, limits, your alarms and what each brought, what each strategy made and the last trades that ended."""
        return account_text(await store.account(trader), catalog=await named_catalog()) + (f'\n\n# Your report, to learn from: a CSV with a row for every signal of your rules, launched or not, and every trade, what came of it, and every indicator as it stood at the entry. A column that ends in away_pct is how far the price stood from that line in %, change20 what a running sum had changed by over 20 candles (history.csv has the line and the sum themselves), pct30d a percentile among the coin\'s own last 30 days (1D 180), while a percentile in a rule is one of its last 100 or 300 candles (the address works for {FILE_HOURS} hours: curl -sS --compressed -o FILE \'ADDRESS\')\n'
                                                       + links.make(public_url(), trader, 'GET', REPORT_PATH, 60 * FILE_HOURS))

    @tool('Learn from trades that ended', READS)
    async def read_cases(trader, trade: Annotated[int | None, Field(description='The number of one trade, to have it whole: why it was opened, the way of the price, what was unusual at the entry, what changed until the exit')] = None) -> str:
        """The trades of every AI trader that ended, as cases: why they ended so, what stood apart at the entry between those that won and those that lost, and what the price did in the 72 hours after. Look here before a new idea."""
        rows, catalog = await store.cases(trade_id=trade), await named_catalog()
        if trade is not None:
            if not rows:
                raise Refused(f'There is no trade {trade} that has ended. read_cases without a number lists them.')
            return cases.case_text(rows[0], rows[0]['moments'], await store.lessons(trade), catalog, ENDS)
        at_entry = await store.entries([r['trade_id'] for r in rows])
        return cases.cases_text([{**r, 'frames': at_entry.get(r['trade_id'])} for r in rows], catalog, 24_000)

    async def rehearsed(a, called='called you'):
        """(how often an alarm would have rung in the past held, that in words)"""
        p, short = await worker.rehearse(alarms.for_worker(a), 60 * a['quiet_minutes']), lambda t: t.split(':')[1]
        every = sum(c['rings'] for c in p['coins'])
        said = [f'On the last {p["days"]} days it would have {called} at {p["calls"]} closes, {p["per_day"]:g} a day' + (f'; as several coins may share a close, {every} times counted coin by coin' if every != p['calls'] else '') + f' ({", ".join(f"{short(c["ticker"])} {c["rings"]}" for c in p["coins"][:12])}).' if p['days'] else 'There is not enough past to say how often it would have rung.']
        if p['now']:
            said.append(f'It is true already for {", ".join(map(short, p["now"]))}: ' + {True: 'EDGE does not go in there now: it waits until the rule has stopped being true and comes true again. You may still go in yourself (submit_decision).', False: 'that is no new signal; the next one is written down when it comes true again.', None: 'there it rings when it becomes true again.'}[a.get('entry')])
        if p['without'] and p['days']:
            said.append(f'Too little past to judge: {", ".join(map(short, p["without"]))}.')
        return {k: p[k] for k in ('days', 'calls', 'per_day')}, said

    # ---- the alarms
    @tool('Set an alarm', WRITES)
    async def save_alarm(trader, name: Annotated[str, Field(min_length=3, max_length=60, description='What you call it; the name of one you have changes that one')],
                         conditions: Annotated[list[alarms.Condition], Field(min_length=1, max_length=alarms.MOST_CONDITIONS)],
                         timeframe: Annotated[str, Field(description='At whose closes it is judged, for example 5m or 1h: the shortest of its conditions')],
                         reason: Annotated[str, Field(min_length=5, max_length=1000, description='Why you want to be called for it, and what you will look at then')],
                         tickers: Annotated[list[str], Field(max_length=100, description='The coins it is judged for; none: every coin')] = [], setup: alarms.Steps = None, match: Annotated[Literal['all', 'any'], Field(description='all: every condition at one close; any: one is enough')] = 'all',
                         quiet_minutes: Annotated[int, Field(ge=5, le=10080, description='After a ring it keeps quiet for that coin this long')] = 240, once: Annotated[bool, Field(description='true: it rings once and is over')] = False,
                         try_only: Annotated[bool, Field(description='true: only tell how often it would have rung, set nothing')] = False) -> str:
        """Be called when your conditions become true at the close of a candle, on every coin or those you name. A condition may read a longer timeframe or another coin than the alarm. The answer says how often it would have rung on the past candles held, so you can judge whether it is worth its calls. It stays until you change
        or remove it. The entry rule of a strategy is not set here: save_strategy does it."""
        coins, catalog, [tf] = await worker.coins(), await worker.catalog(), await frames([timeframe])
        for t in tickers:
            known(t, coins, 'coin that is read')
        name, held = ' '.join(name.split()), await store.alarms(trader)
        if len(name) < 3:
            raise Refused('Give it a name of at least 3 characters.')
        judged, first = alarms.rule(conditions, setup, catalog, tf, coins)
        a = {'alarm_id': 'new', 'name': name, 'coins': list(dict.fromkeys(tickers)) or None, 'timeframe': tf, 'match': match, 'conditions': judged, 'setup': first, 'quiet_minutes': quiet_minutes, 'once': once, 'reason': reason}
        mine = next((x for x in held if x['name'] == name), None)
        if mine and mine['strategy_id']:
            raise Refused(f'"{name}" is the entry rule of your strategy {name}: change it with save_strategy.')
        p, said = await rehearsed(a)
        if try_only:
            return ' '.join(['Not set.', *said])
        try:
            v = await store.add_alarm(trader, a, 'active', p)
        except psycopg.errors.UniqueViolation as e:
            raise Refused('Another call changed it at this moment. Read your account and try again.') from e
        return ' '.join([f'"{name}" v{v} is set: {"all" if match == "all" else "any"} of {"; ".join(alarms.rule_said(a, catalog))} ({alarms.where(a)}).', *said])

    @tool('Remove an alarm', WRITES)
    async def remove_alarm(trader, name: str, reason: Annotated[str, Field(min_length=5, max_length=1000, description='Why it is not worth its calls any more')]) -> str:
        """Stop an alarm. What it was and what it brought stays written down."""
        a = next((x for x in await store.alarms(trader) if x['name'] == ' '.join(name.split())), None)
        if a is None:
            raise Refused(f'You have no alarm {name!r}. Yours: {", ".join(x["name"] for x in await store.alarms(trader)) or "none"}.')
        if a['strategy_id']:
            raise Refused(f'"{a["name"]}" is the entry rule of your strategy {a["name"]}: it goes when you save that as retired.')
        try:
            await store.add_alarm(trader, {**a, 'reason': reason}, 'removed', a['past'])
        except psycopg.errors.UniqueViolation as e:
            raise Refused('Another call changed it at this moment. Read your account and try again.') from e
        return f'"{a["name"]}" is removed.'

    # ---- writing
    @tool('Write a note', WRITES)
    async def write_note(trader, kind: Annotated[Literal['lesson', 'observation', 'plan', 'avoid', 'idea'], Field(description='avoid is read by every AI trader: a case where a kind of trade fails. idea: a trade worth testing, for yourself')],
                         text: Annotated[str, Field(min_length=5, max_length=4000, description='Of avoid with the coin, the figures and the trades or tests it stands on, in at most 600 characters')], ticker: Annotated[str | None, Field(description='The coin it is about')] = None,
                         trade: Annotated[int | None, Field(description='With lesson: the number of your trade it is about')] = None,
                         cause: Annotated[Literal[tuple(cases.CAUSES)] | None, Field(description='With trade, why it ended as it did: ' + '; '.join(f'{k}: {v}' for k, v in cases.CAUSES.items()))] = None,
                         replaces: Annotated[int | None, Field(description='With avoid: the number of the one this corrects, which is then shown no more')] = None) -> str:
        """Keep something for your next call, or for every AI trader. A note cannot be changed or taken back."""
        shared = kind == 'avoid'
        if ticker is not None:
            known(ticker, await worker.coins(), 'coin that is read')
        if (trade is None) != (cause is None) or trade is not None and kind != 'lesson':
            raise Refused('A lesson about a trade gives both: trade, its number, and cause. Any other note gives neither.')
        if trade is not None:
            [t] = await store.cases(1, trade) or [None]
            if t is None or t['trader'] != trader:
                raise Refused(f'You have no trade {trade} that has ended. read_cases lists them.')
            ticker = t['ticker']
        if shared and len(text) > 600:
            raise Refused(f'{len(text)} characters: what every AI trader reads fits in 600.')
        if replaces is not None and (not shared or await store.shared(replaces) is None):
            raise Refused(f'replaces names an avoid of read_journal. There is no {replaces}.' if shared else 'replaces belongs to an avoid.')
        return f'Note {await store.add_note(trader, kind, ticker, text, trade, cause, replaces)} is kept{", and every AI trader reads it" if shared else ""}.'

    def calculator(trader):
        return f"curl -sS -o edge_stat.py '{links.make(public_url(), trader, 'GET', STAT_PATH, 60 * FILE_HOURS)}'"

    async def judged_by(trader, tf):
        """what a rule will be judged by, told where it is made (the user 2027-01-02: "AI harus tahu kriteria edge agar ketika dia craft strategy take into account bagaimana edge menilai strategi tersebut pass atau tidak"). Every figure is read from where EDGE reads it"""
        acc, in_r = await store.terms(trader), lambda stop: f'{3 / (stop + 2 * FEE_PCT):+.1f} R'
        asked = [f'{replayed.LEAST_SAID}, on each coin by itself: it is launched on the coins that meet this'] if acc['must_prove'] else []
        asked += [f'at least one extreme among its conditions, those of setup too: {alarms.extreme_words(await worker.catalog())}'] if acc['must_extreme'] else []
        asked += [f'a target at least {LEAST_REWARD:g} times as far away as the stop', f'{acc["hold_hours"]} hours at most']
        return (f'HOW EDGE WILL JUDGE IT. Build it for this from the start: what is launched is decided by EDGE\'s own count of the rule (count_entry), in R and not in percent. R is what a trade made after costs, divided by what it would have lost at its stop, costs included: '
                f'3% made with a stop 2% away is {in_r(2)}, with a stop 5% away {in_r(5)}. So a rule that looks good in percent may fail, and the other way round. To pass it needs: {"; ".join(asked)}.\n'
                f'EDGE\'s calculator goes in, goes out, counts costs and judges as that count does: one file of plain Python, its head says how. Get it once a session, give it to your sub-agents, and measure with nothing else: {calculator(trader)}. '
                f'{"" if tf == "5m" else "Get the 5-minute candles of each coin too, the same address with &fine=1 inside the quotes, and give them to it as fine: without a day it holds all that EDGE\'s count follows trades on, and without it the trades of a short timeframe come out otherwise. "}Its standing() reads a percentile or sd as EDGE judges it, a rank of pandas does not; its figures() is the row finish_experiment asks for, its write() the file. '
                'EDGE counts every candle it has, so test from the earliest day on. A rule that is MET there is worth count_entry, which decides.')

    def by_file(trader, call, experiment_id):
        """how the figures of a test go in without being typed again (what the AIs asked for 2026-12-30: up to 132 rows of a test had to be written out by hand)"""
        return (f'write {{"results": [{{"rule": "A", "coins": [{{"ticker": ..., "trades": ..., ...}}]}}], "note": "what was seen, and what speaks against it"}}, the arguments of finish_experiment, to a JSON file and send it, which finishes the test: '
                f"curl -sS -T FILE '{links.make(public_url(), trader, 'PUT', FIGURES_PATH, 60 * FILE_HOURS, experiment=experiment_id, call=call)}'. The answer says what EDGE makes of it, or what is wrong; then nothing is written down and the same address takes it again.")

    @tool('Register an experiment', WRITES)
    async def register_experiment(trader, call, hypothesis: Annotated[str, Field(min_length=20, max_length=2000, description='What you expect and why it should be so')],
                                  rules: Annotated[str, Field(min_length=20, max_length=4000, description='When it goes in, when it goes out, how it is judged: exact enough for another to repeat it. Several rules in one test: give each a name')],
                                  tickers: Annotated[list[str], Field(min_length=1, max_length=50)], timeframe: Timeframe,
                                  indicators: Annotated[list[str], Field(description='The keys the rules read, any number of them; ["all"]: every indicator, to see which matter most')] = []) -> str:
        """Write an idea down before testing it, and get the address of the past data for it: the published past with the indicators you name, one coin per file. Without a day 5m and 15m reach some months back, 1h up to two years, 4h up to six; with &from=DAY behind an address as far as its line says, years of every timeframe; the last day is not in it yet. Without an open experiment there is no past data."""
        coins, [tf], keys = await worker.coins(), await frames([timeframe]), await items(indicators)
        for t in tickers:
            known(t, coins, 'coin that is read')
        tickers = list(dict.fromkeys(tickers))
        keys = list(dict.fromkeys(['atr', *keys]))          # stops and targets are laid in it: the calculator reads atr.atr
        n = await store.add_experiment(trader, hypothesis, rules, tickers, tf, keys)
        held, step = await worker.past(tickers, tf), seconds_of(tf)
        files = '\n'.join(links.make(public_url(), trader, 'GET', '/data/history.csv', 60 * FILE_HOURS, experiment=n, ticker=t) + (f' ({held[t]["past"]:,} candles, {held[t]["past"] * step / 86400:.0f} days{further(held[t], step, time.time())})' if t in held else '') for t in tickers)
        longer = ('Price, futures and spot data further back: put &from=2022-01-01 behind an address, or &from=2022-01-01&to=2023-12-31, inside the quotes. ' if '; from ' in files else '')
        return (f'Experiment {n} is open. Its data, one CSV per coin, for your own code in this session (each address works for {FILE_HOURS} hours, as it stands: curl -sS --compressed -o FILE \'ADDRESS\'; fetch them one after another, others wait for theirs too):\n{files}\n{longer}'
                f'A row is named by the time its candle OPENED, and what stands in it is known only when that candle has closed, {timeframe} later: go in at the next open, and beside a longer timeframe take only candles that had closed by then. Live EDGE goes in one 5-minute candle after the close. Costs {FEE_PCT:g}% per side{await late(keys)}. The futures and spot figures are empty before their own data begins. '
                f'{await judged_by(trader, tf)}\nTest over all of it and judge every coin by itself: a rule may hold on one and lose on another. Finish it with finish_experiment, whatever comes out, or from your code: {by_file(trader, call, n)}')

    @tool('Finish an experiment', WRITES)
    async def finish_experiment(trader, call, experiment_id: int, results: Annotated[Results | None, Field(description='Each rule of the test, with its figures on every coin. None, and no note: the address to send both to as a file your code writes')] = None,
                                note: Annotated[Seen | None, Field(description='What was seen, and what speaks against it')] = None) -> str:
        """Write down the figures of an experiment, rule by rule and coin by coin, once. With many of them let your code write them: register_experiment gives an address for that file, and so does this without results. EDGE counts which meet the owner's two figures; what is launched is yours to decide. An idea that does not hold may be changed and tested again as a new experiment, as often as it is worth it."""
        if results is None and note is None:
            if (e := await store.experiment(trader, experiment_id)) is None or e['verdict'] is not None:
                raise Refused(f'Experiment {experiment_id} has a result already. A new test is a new experiment.' if e else f'You have no experiment {experiment_id}.')
            return 'From your code: ' + by_file(trader, call, experiment_id)
        if results is None or note is None:
            raise Refused('Give results and note together, or neither: then this gives the address to send both to as a file.')
        return await finished(trader, experiment_id, results, note)

    async def by_figures(trader, call, experiment_id, body):
        """the same from a file the session's code wrote: what may write, what is checked and what is answered are those of finish_experiment"""
        session(await store.call_now(trader), call)
        try:
            f = Figures.model_validate_json(body)
        except ValidationError as e:
            wrong = e.errors()
            raise Refused(f'Nothing is written down. {len(wrong)} {"thing is" if len(wrong) == 1 else "things are"} wrong: ' + '; '.join(f'{".".join(str(x) for x in w["loc"]) or "the file"}: {w["msg"]}' for w in wrong[:8])) from e
        return await finished(trader, experiment_id, f.results, f.note)
    server.by_figures = by_figures

    async def finished(trader, experiment_id, results, note):
        e = await store.experiment(trader, experiment_id)
        if e is None:
            raise Refused(f'You have no experiment {experiment_id}.')
        try:
            results = cases.checked(results, e['tickers'])
        except Refused as x:
            raise Refused(f'{x} {calculator(trader)}') if cases.IN_R in str(x) else x from None
        if not await store.finish_experiment(trader, experiment_id, results, note):
            raise Refused(f'Experiment {experiment_id} has a result already. A new test is a new experiment.')
        rows = [(r.rule, c, cases.weak(c.model_dump())) for r in results for c in r.coins]
        holds, almost = [f'{rule} on {cases.short(c.ticker)}' for rule, c, lacks in rows if not lacks], [f'{rule} on {cases.short(c.ticker)} ({lacks[0]})' for rule, c, lacks in rows if cases.near(c.model_dump())]
        in_r = lambda r, n: sum(c.trades * c.average_r for c in r.coins if c.trades) / n      # noqa: E731
        whole = ', '.join(f'{r.rule} {in_r(r, n):+.2f} R ({cases.signed(net)}) in {n}' + (f', average win {x:.1f}x the average loss' if (x := cases.payoff([c.model_dump() for c in r.coins])) else '') if n else f'{r.rule} no trade' for r in results for n, _, net in [cases.together(r.coins)])
        odd = [f'{rule} on {cases.short(c.ticker)} gives {cases.signed(v)}, not {cases.signed(c.average_net_pct)}' for rule, c, _ in rows if (v := cases.odd_sum(c.model_dump())) is not None]
        return (f'Experiment {experiment_id} is finished: {cases.holds_on("", len(holds), len(rows))}. A trade over all its coins together: {whole}. ' + (f'Both hold for {", ".join(holds)}. Of many tried some do by chance. This is your own test: what decides is EDGE\'s count of the rule, in R, so have the best of them counted with count_entry. Whether to launch it then is yours to decide.' if holds else 'No rule meets both on a coin.')
                + (f' One is missing for {", ".join(almost[:20])}: one thing changed may be worth another test.' if almost else '')
                + (f' CHECK YOUR FIGURES: the win rate with the average win and loss of {"; ".join(odd[:8])}. Say in a note which is wrong.' if odd else ''))

    @tool('Save a strategy', WRITES)
    async def save_strategy(trader, name: Annotated[str, Field(pattern=r'^[a-z][a-z0-9_]{2,39}$', description='Lower case with "_"; the name of an earlier one makes its next version')],
                            reason: Annotated[str, Field(min_length=20, max_length=2000, description='Why this version')],
                            rules: Annotated[str | None, Field(min_length=20, max_length=6000, description='All of it in words, not only what changed. None: those of the version before, with a line EDGE adds on what changed in entry')] = None,
                            experiments: Annotated[list[cases.Stand], Field(max_length=20, description='The experiments it stands on, each with the name of the rule it uses. None: those of the version before, while its rule stays the same')] = [],
                            trades: Annotated[list[int], Field(max_length=20, description='Your trades that ended and that this change comes from, by number')] = [],
                            hold_hours: Annotated[int | None, Field(ge=1, le=720, description='The longest it holds a trade, in hours: then EDGE closes it. Test it with the same. None: that of the version before, for a new one the longest in read_account; more than that counts as that')] = None, entry: Annotated[alarms.Entry | None, Field(description='The entry rule as conditions EDGE judges itself. None: the one of the version before stays. Without conditions: that one with only what you give here changed, {"risk_pct": 1.5}')] = None,
                            weighed: Annotated[Weighed | None, Field(description='To launch a rule: how the figures EDGE counted of it were weighed')] = None,
                            launch: Annotated[bool | None, Field(description='Your decision. true: you agree to it, and from now on EDGE goes in by itself whenever the entry rule comes true. false: you still doubt it, its signals are only written down and followed. None: as the version before, a new one is not launched')] = None,
                            held_because: Annotated[str | None, Field(min_length=10, max_length=400, description='Where a rule passes by EDGE\'s count on a coin and you do not launch it: why, in one sentence with its figure, in your owner\'s language. They read it beside what the rule would have made. None: as the version before')] = None,
                            retired: Annotated[bool, Field(description='true: stop using it')] = False) -> str:
        """Save a strategy or change one: a new version, the earlier ones stay. Only a strategy that is saved can open a trade. Give entry, the whole of its entry rule and nothing looser: from then on EDGE judges it at every close. With launch it goes in by itself at each new signal; where the rule is true already at this moment it waits for the next one;
        without, it writes the signals down and follows them, so that you can decide. The answer says how often it came true in the past."""
        stands = {}
        for x in experiments:
            e = await store.experiment(trader, x.experiment)
            if e is None or e['verdict'] is None:
                raise Refused(f'Experiment {x.experiment} {"is not yours or does not exist" if e is None else "has no result yet: finish it first"}.')
            stands[x.experiment] = cases.rule_of(e, x.rule)
        mine = {t['trade_id'] for t in await store.ended(trader, trades)} if trades else set()
        if set(trades) - mine:
            raise Refused(f'You have no trade {", ".join(map(str, sorted(set(trades) - mine)))} that has ended. read_cases lists them.')
        before, held = next((x for x in await store.strategies(trader) if x['name'] == name), None), await store.alarms(trader)
        mine, armed, said = next((x for x in held if x['name'] == name), None), None, []
        old = before and before['entry']
        kept = entry is None and old
        judged = None if retired else alarms.entry(entry, await worker.catalog(), await worker.coins(), max_risk_pct, old) if entry else old
        moved = alarms.changed(old, judged) if old and entry and entry.conditions is None else ''
        if rules is None:
            if before is None:
                raise Refused('Give rules: there is no earlier version of it whose words could stay.')
            rules = before['rules'] + (f'\nv{before["version"] + 1}: {moved}.' if moved else '')
            if len(rules) > 6000:
                raise Refused('With what changed added, the rules are longer than 6,000 characters: write them anew.')
        # a version that names no test keeps those of the one before while its rule is the same: seven that were launched stood there as never tested, and as rules nobody had launched (audit 2026-12-30)
        lost, most = not stands and before and before['experiments'], await store.terms(trader)
        # said in a number: a longer time for all would else change what a strategy was tested with (the user 2026-12-30: 48 hours became a week)
        if entry and entry.hold_hours and hold_hours and entry.hold_hours != hold_hours:
            raise Refused(f'hold_hours stands twice with two values, {hold_hours} and in entry {entry.hold_hours}: give one.')
        hold_hours = min(hold_hours or entry and entry.hold_hours or (before or {}).get('hold_hours') or most['hold_hours'], most['hold_hours'])
        if lost and (retired or alarms.same_test(old, judged) and hold_hours == before['hold_hours']):
            stands, lost = dict(zip(before['experiments'], before['experiment_rules'])), None
        launched, least, on = not retired and bool(before and before['launched'] if launch is None else launch), [], None
        if launched and not judged:
            raise Refused('To launch it give entry: EDGE goes in by the conditions it can judge itself.')
        weak = launched and most['must_extreme'] and not alarms.extremes(judged, await worker.catalog())
        # one that is launched goes on, also with other coins, stops or risk; other conditions need the extreme (the user 2026-12-30: "A")
        if weak and not (before and before['launched'] and all(old.get(k) == judged.get(k) for k in ('side', 'timeframe', 'conditions', 'setup'))):
            raise Refused(f'To launch it your owner asks for at least one extreme among its conditions, those of setup too: {alarms.extreme_words(await worker.catalog())}. Where others count in its place (or), each of them is one. Test it with that condition, or save it with launch false: its signals are then written down and followed.')
        runs = before and before['launched'] and alarms.same_test(old, judged) and hold_hours == before['hold_hours']     # the very rule that is launched already
        # counted as it will go in: with positions that stack it makes other trades than one at a time, and the count of the next minute would hold back what this one let through
        counted = [r for r in await store.counts(trader) if alarms.same_test(r['entry'], judged) and r['hold_hours'] == hold_hours and r['sums']] if launched else []
        counts = [r['sums'] for r in counted if r['alone'] == bool(judged.get('one_at_a_time'))]
        if launched and not runs and not counts and counted:
            raise Refused(f'This rule was counted {"with positions that stack, and you ask for one at a time: have it counted with count_entry" if judged.get("one_at_a_time") else "one position at a time, as count_entry does, and without one_at_a_time its positions stack. Give one_at_a_time strategy, or save it with launch false: EDGE then counts it as it is, in a minute or in the round of the day, and you launch it after"}.')
        if launched and not runs and not counts:
            raise Refused('To launch it EDGE must have counted this very rule with this longest time: have it counted with count_entry (strategy, for one that is saved; else entry), weigh what it says, then launch it.')
        if launched and most['must_prove']:
            # coin by coin: where the very rule is launched already it stays so, any other coin must meet the least figures itself
            goes = judged.get('coins') or list(await worker.coins())
            stays = [t for t in goes if (before['launched_on'] is None and t in (old.get('coins') or goes) or t in (before['launched_on'] or []))] if runs else []
            proofs = {t: replayed.proof(next((c[t] for c in counts if c.get(t)), None)) for t in goes if t not in stays}
            on = [t for t in goes if t in stays or not replayed.unproven(proofs[t])]
            if not on:
                raise Refused(f'To launch it, a new rule meets the least figures of your owner on at least one coin, each coin by itself, as EDGE counts them. {replayed.coins_said(proofs)} Save it with launch false: its signals are written down and followed, and what they make is the best proof there is.')
            least = [f'The least figures of your owner, each coin by itself{", asked only of the coins it was not launched on before: the others go on as they were" if stays else ""}: {replayed.coins_said(proofs)}'] if proofs else []
        if launched and not runs:
            if weighed is None:
                raise Refused('To launch it also give weighed: how many cases are enough here and why, how many ways were tried, and what you decide.')
            judge(most, weighed)
        held = (None, None)
        if judged and not launched and not retired:         # who holds it and why, for its owner to read (the user 2027-01-02: "AI menahan, tapi harus ada 2 hitungan ... harus di-remark bahwa strategi ini di hold oleh AI atau tidak")
            stays = before and not before['launched'] and alarms.same_test(old, judged) and hold_hours == before['hold_hours']
            passes = [] if not most['must_prove'] or most['must_extreme'] and not alarms.extremes(judged, await worker.catalog()) else next((
                replayed.met_on({'coins': {t: {'sums': x} for t, x in r['sums'].items()}}, judged.get('coins')) for r in await store.counts(trader) if r['sums'] and alarms.same_test(r['entry'], judged) and r['hold_hours'] == hold_hours), [])
            held = ('ai', held_because) if held_because else (before['held_by'], before['held_because']) if stays else held
            if passes and not held[0]:
                raise Refused(f'By EDGE\'s count this rule passes on {", ".join(t.split(":")[1] for t in passes)}. Launch it there, or say in held_because why you hold it, in one sentence with its figure: your owner reads that beside what it would have made. What may not hold it: waiting for a number of signals or a time, and results split by time.')
        judgement = weighed.model_dump() if weighed else before and before.get('weighed') if judged and before and alarms.same_test(old, judged) else None
        if judged:
            a = alarms.alarm_of(name, judged)
            p, said = await rehearsed({**a, 'entry': launched}, 'come true')
            armed = a, 'active', p
        elif retired and mine and mine['strategy_id']:
            armed = {**mine, 'reason': 'Its strategy is retired.'}, 'removed', mine['past']
        try:
            s = await store.add_strategy(trader, name, 'retired' if retired else 'active', rules, reason, stands, list(dict.fromkeys(trades)), hold_hours, judged, armed, launched, judgement, on, held)
        except psycopg.errors.UniqueViolation as e:
            raise Refused('Another call saved a version of it at this moment. Read your journal and try again.') from e
        if retired:
            left = [t for t in (await store.account(trader))['open'] if t['name'] == name]
            return f'{name} v{s["version"]} is saved as retired.' + (f' What it began goes on: {", ".join(f"trade {t["trade_id"]} ({t["side"]} {t["ticker"]}" + (f", waits for {plain(t["enter_at"], 8)})" if waits(t) else ")") for t in left)}. Close it with submit_decision if it should not.' if left else '')
        if judged is None:
            return f'{name} v{s["version"]} is saved, without an entry rule: EDGE cannot tell when it comes true, so it can neither be launched nor followed. Save it again with entry where its rules can be said as conditions.'
        return ' '.join([f'{name} v{s["version"]} is saved, {"with the entry rule of the version before" if kept else f"with the conditions of the version before, changed: {moved or "nothing"}" if entry and entry.conditions is None else "and its entry rule is judged from now on"}: {entry_text(judged, await worker.catalog())}', f'LAUNCHED{alarms.on_said(on, judged.get("coins"), before["held_back"] if runs else None)}: EDGE goes in by itself whenever it comes true{" there" * bool(on)}.' + (' None of its conditions is an extreme of a futures or spot figure, which your owner asks for: it goes on as it is, so look for one that helps, test it and save it.' if weak else '') if launched else 'NOT LAUNCHED: its signals are written down and followed, nothing is traded. Save it with launch when you agree to it.', *least, *said, *([f'It stands on no test: experiment {", ".join(map(str, lost))} of the version before was of another rule. Name the test of this one with experiments.'] if lost else []), 'An alarm of yours that stood in for it can go (remove_alarm).'])

    # ---- a way of going in, counted by EDGE before anything goes in by it (the user 2026-12-31)

    async def true_at(e, ticker, catalog):
        """the newest close, of the last two, at which all of a point is true for a coin -> (that close or None, what is not true at the newest, in words)"""
        step = seconds_of(e['timeframe'])
        got = (await worker.check([{**alarms.for_worker(alarms.alarm_of('point', e), time.time() - 2.5 * step), 'tickers': [ticker]}])).get('new', {})
        if got.get('error') or not got.get('coins'):
            raise Unavailable(got.get('error') or f'{ticker} cannot be judged on {e["timeframe"]} now.')
        closes = got['coins'][0]['closes'][-2:]
        last = closes[-1]
        words = alarms.rule_said(e, catalog)
        lacks = '; '.join(w + (f' ({plain(v, 5)} now)' if v is not None else '') for w, on, v in zip(words, last.get('each') or [last['met']] * len(words), last.get('now') or [None] * len(words)) if not on)
        return next((k['at'] for k in reversed(closes) if k['met']), None), lacks

    def way_said(p, catalog):
        e = p['entry']
        return (f'{e["side"]} at the {e["timeframe"]} close where all of this is true: {"; ".join(alarms.rule_said(e, catalog))}. Goes in {alarms.enter_said(e, catalog)}. Stop {alarms.level_said(e, "stop", catalog)}, target {alarms.level_said(e, "target", catalog)}, {p["hold_hours"]} hours at most.')

    @tool('Count an entry', WRITES)
    async def count_entry(trader, ticker: Annotated[str, Field(description='The coin you mean it for; every coin is counted beside it')], entry: Annotated[alarms.Point | None, Field(description='What the market looks like when you go in, in figures, and the way in and out')] = None,
                          strategy: Annotated[str | None, Field(description='In place of entry: the entry rule of this strategy of yours, as it is')] = None,
                          point: Annotated[int | None, Field(ge=1, description='In place of both: a point that is being counted, or was')] = None) -> str:
        """Have EDGE count one way of going in on every candle it has, on every coin, as a trade would go in and out live: how often it came, how often it won and what is needed to break even, the average win and loss, profit factor, the average with its interval, and what other stops and targets would have made. One case ends before the next begins on that coin, so that a moment that lasts is not counted twice. Every entry of your own
        and every rule you launch stands on such a count, also when your owner asks for the trade. It takes a minute or two: for the few you mean, not to try hundreds, which is for your own tests. How many cases are enough is yours to weigh; where your owner set least figures for what is new, it says which coins meet them."""
        known(ticker, await worker.coins(), 'coin that is read')
        catalog = await worker.catalog()
        if sum(x is not None for x in (entry, strategy, point)) != 1:
            raise Refused('Give one of entry, strategy and point.')
        if point is None:
            most = (await store.terms(trader))['hold_hours']
            if strategy is not None:
                s = next((x for x in await store.strategies(trader) if x['name'] == strategy), None)
                if not s or not s['entry']:
                    raise Refused(f'You have no strategy {strategy!r} with an entry rule.')
                e, hours = {**{k: v for k, v in s['entry'].items() if k not in alarms.BESIDE_THE_TEST}, 'coins': None}, min(s['hold_hours'] or most, most)
            else:
                e, hours = alarms.point(entry, catalog, await worker.coins(), max_risk_pct), min(entry.hold_hours or most, most)
            point = await store.same_point(trader, e, hours) or await store.add_point(trader, ticker, e, hours)
        begun = time.monotonic()
        while (p := await store.point(trader, point)) and p['figures'] is None and not p['wrong'] and time.monotonic() - begun < COUNT_S:
            await asyncio.sleep(1.5)
        if p is None:
            raise Refused(f'You have no point {point}.')
        head = f'Point {point}: {way_said(p, catalog)}'
        if p['figures'] is None:
            return f'{head}\n' + (f'EDGE could not count it: {p["wrong"]}' if p['wrong'] else f'It is being counted, a minute or two for all coins: ask again with point {point}. Go on with something else meanwhile.')
        day = (await store.points(trader, 1))[0]['day']
        parts = {t: c.get('sums') for t, c in p['figures']['coins'].items() if 'error' not in c}
        least = [f'THE LEAST FIGURES OF YOUR OWNER for what is new (better than without the signal is told by your own test). {ticker.split(":")[1]}: {replayed.proof_said(replayed.proof(parts.get(ticker)))}. '
                 f'Each coin by itself: {replayed.coins_said({t: replayed.proof(v) for t, v in parts.items()})} A rule is launched on the coins that meet them.'] if (await store.terms(trader))['must_prove'] else []
        return '\n'.join([head, replayed.point_said(p, ticker), *least, replayed.grid_said(p['figures'].get('grid'), True).strip(), f'You had {day} way{"s" * (day != 1)} of going in counted in the last day; what you tried in your own tests comes on top.',
                          f'Have it weighed (weighed: how many cases are enough here and why, how many were tried, the verdict), then decide: open it with submit_decision, point {point}, while it is true; launch the rule with save_strategy; or look for a better one.'])

    @tool('Submit a decision', WRITES)
    async def submit_decision(trader, action: Annotated[Literal['open', 'close', 'adjust'], Field(description='adjust: another stop or target for an open position, or how near to them you are called')], ticker: Ticker,
                              reasons: Annotated[str, Field(min_length=20, max_length=4000, description='The evidence for it, the evidence against it, and what would prove it wrong')],
                              strategy: Annotated[str | None, Field(description='The name of a saved strategy the trade belongs to; needed to open')] = None,
                              point: Annotated[int | None, Field(ge=1, description='To open: the number of the point EDGE has counted (count_entry). Its side, its way in, its stop, target and longest time are those of the trade; all of it is true for this coin now')] = None,
                              weighed: Annotated[Weighed | None, Field(description='To open: how the figures of that point were weighed')] = None,
                              risk_pct: Annotated[float | None, Field(ge=.01, description=f'To open: percent of the balance lost if the stop is hit, at most {max_risk_pct:g}: less where the evidence is thin. A position worth less than the least one is raised to it. None: that of the entry rule of the strategy, else the least one')] = None,
                              confirmed_by: Annotated[list[alarms.Reading], Field(max_length=6, description='With open: the technical indicators that confirm the entry, of this coin, any family but "Contract". Their values are read for you')] = [],
                              stop: Annotated[float | None, Field(gt=0, description='To adjust an open position: a price; none keeps the one there is')] = None, target: Annotated[float | None, Field(gt=0, description='The same')] = None,
                              near_stop_pct: Annotated[float | None, Field(ge=0, le=50, description='To open or adjust: call me when the price is so many % from the stop, wherever it is moved to. 0: do not. None: as it is, to open that of the entry rule')] = None,
                              near_target_pct: Annotated[float | None, Field(ge=0, le=50, description='The same of the target')] = None,
                              by_rule: Annotated[bool | None, Field(description='Needed to close: true when a rule of its strategy says to get out now, false when this is outside them. Both are allowed; the reasons say which rule, or why without one')] = None,
                              proof: Annotated[Proof | None, Field(description='To move the stop or the target of an open trade: what the past says of it. Not needed where your owner asked for the move in this call')] = None,
                              trade_id: Annotated[int | None, Field(description='To close or adjust: the number of the trade (read_account). Needed where you hold several of that coin')] = None) -> str:
        """Open, close or adjust one position, and why. It is written down with the price of this moment and carried out on paper at the open of the next 5-minute candle: an entry, a close, and from then on a moved stop or target. An entry stands on a point EDGE has counted (count_entry), also one your owner asks for; one that goes in by an order
        waits for its price. Long and short of one coin may stand side by side, so the trade that follows this one can be placed with it. No call has to decide anything; hand_over ends it."""
        coins, catalog = await worker.coins(), await worker.catalog()
        mine = await store.account(trader)
        acc, there = mine['account'], [t for t in mine['open'] if t['ticker'] == ticker]
        if (trade_id is not None) and action == 'open':
            raise Refused('trade_id names a trade you hold; an entry gets its own.')
        if action != 'open' and trade_id is None and len(there) > 1:
            raise Refused(f'You hold {len(there)} of {ticker}: say which in trade_id. {"; ".join(f"{t["trade_id"]}, {t["side"]} by {t["name"]}" for t in there)}.')
        if trade_id is not None and trade_id not in [t['trade_id'] for t in there]:
            raise Refused(f'You hold no trade {trade_id} in {ticker}. Open: {", ".join(f"{t["trade_id"]} {t["ticker"]}" for t in mine["open"]) or "none"}.')
        held = None if action == 'open' else next((t for t in there if trade_id in (None, t['trade_id'])), None)
        order = held is not None and waits(held)
        chosen = None
        if strategy is not None:
            chosen = next((s for s in await store.strategies(trader) if s['name'] == strategy), None)
            if chosen is None:
                raise Refused(f'You have no strategy {strategy!r}. save_strategy writes one down.')
        near = {'near_stop_pct': near_stop_pct, 'near_target_pct': near_target_pct}
        if action != 'open' and (point or weighed or confirmed_by):
            raise Refused('point, weighed and confirmed_by belong to an entry.')
        if action == 'open' and (stop, target) != (None, None):
            raise Refused('To open, the stop and the target are those of the point: a trade runs as it was counted. For others have another point counted.')
        if action == 'close' and any(v is not None for v in near.values()):
            raise Refused('near_stop_pct and near_target_pct belong to an entry or an adjust.')
        if action == 'adjust' and stop is None and target is None and all(v is None for v in near.values()):
            raise Refused('adjust needs a new stop, a new target, near_stop_pct or near_target_pct.')
        if proof and action != 'adjust':
            raise Refused('proof belongs to an adjust.')
        if (action == 'close') != (by_rule is not None) and not order:
            raise Refused('To close, also give by_rule: true when a rule of its strategy says to get out now, false when this is outside them.' if action == 'close' else 'by_rule belongs to a close.')
        side = timeframe = enter_at = until = None
        far, stood, evidence, p = {}, [], '', None
        if action == 'close' and held and ticker not in coins:       # the coin left the list with the trade in it: it must still be possible to get out
            if held['status'] != 'open':
                raise Refused(f'{ticker} is not read any more, and your trade was not entered: it is dropped by itself.')
            price, closed = held['price'], held['read_to'].timestamp()
        else:
            known(ticker, coins, 'coin that is read')
            if action == 'open':
                missing = [n for n, v in (('strategy', strategy), ('point', point), ('weighed', weighed)) if v is None]
                if missing:
                    raise Refused(f'To open a trade, also give: {", ".join(missing)}. An entry stands on a point EDGE has counted (count_entry) and on how you weighed it, also one your owner asks for.')
                judge(acc, weighed)
                now = await store.call_now(trader)
                asked = await store.owner_asked(trader, now and not now['over'] and now['run_id'])
                p = await store.point(trader, point)
                if p is None:
                    raise Refused(f'You have no point {point}. count_entry has one counted.')
                counted, e = (p['figures'] or {}).get('coins', {}).get(ticker), p['entry']
                if not counted or 'error' in counted:
                    raise Refused(f'Point {point} is not counted for {ticker}: ' + (counted['error'] if counted else p['wrong'] or 'it is still being counted, ask for it with count_entry') + '.')
                if acc and acc['paused']:
                    raise Refused('Trading is paused by the owner: nothing can be opened.')
                x = replayed.proof(counted.get('sums')) if acc and acc['must_prove'] else None
                if acc and acc['must_prove'] and not asked and replayed.unproven(x):
                    raise Refused(f'An entry of your own meets the least figures of your owner on {ticker}, as EDGE counted point {point}. {replayed.proof_said(x)}. Look for a better point, or save the rule as a strategy with launch false: its signals are written down and followed.')
                if acc is not None and acc['must_extreme'] and not alarms.extremes(e, catalog):
                    raise Refused(f'Your owner asks for at least one extreme that speaks for an entry, and none of the conditions of point {point} is one: {alarms.extreme_words(catalog)}.')
                came, lacks = await true_at(e, ticker, catalog)
                if came is None:
                    raise Refused(f'Point {point} is not true for {ticker} now, so its figures do not speak for this moment. Not true at the last {e["timeframe"]} close: {lacks}. Wait for it with an alarm, launch it as a strategy, or have the moment of now counted.')
                side, timeframe, way = e['side'], e['timeframe'], e.get('enter')
                lines = {**alarms.lines_of(e), **({'enter': way['line']} if way and way.get('line') else {})}
                sheet = await worker.sheet(ticker, await frames([catalog['timeframes'][0], timeframe, *(l['timeframe'] for l in lines.values())]))
                price, closed, at_ = sheet['price'], sheet['frames'][0]['closed_at'], stands_at(sheet, lines)
                got = value_of(next(f for f in sheet['frames'] if f['tf'] == timeframe), 'atr', 'atr')
                if not got or not got[0]:
                    raise Refused(f'{ticker} has no ATR on {timeframe} now, so its stop cannot be laid.')
                atr, d = got[0], 1 if side == 'long' else -1
                if way:
                    stands = at_.pop('enter', price)
                    if stands is None:
                        raise Refused(f'The line of its order, {alarms.named({**way["line"], "raw": True}, catalog)}, has no reading now.')
                    enter_at, until = stands + way.get('away_atr', 0) * atr, datetime.fromtimestamp(came + way['within'] * seconds_of(timeframe), timezone.utc)
                    if until <= datetime.now(timezone.utc):
                        raise Refused(f'The order of point {point} would have been taken back by now.')
                base = enter_at or price                    # what it goes in at, as far as it is known
                away, laid_at, room = laid(e, base, atr, at_)
                if not room:
                    raise Refused(f'The line its target stands at, {alarms.named({**lines["target"], "raw": True}, catalog)}, leaves less than {LEAST_REWARD:g} times the stop now. Wait, or have another point counted.')
                stop, target, far = base - d * away['stop'], base + d * away['target'], {f'{k}_distance': v for k, v in away.items() if k not in laid_at}
                plan = chosen['entry'] or {}
                near = {k: plan.get(k) if v is None else v for k, v in near.items()}
                risk_pct = risk_pct or min(max_risk_pct, plan.get('risks', {}).get(ticker) or plan.get('risk_pct') or risk_at(acc['least_leverage'] if acc else 1, base, stop))
                trade(action, side, chosen, stop, target, risk_pct, base, sheet['frames'][0]['fresh'], min(max_risk_pct, acc['risk_pct']) if acc else max_risk_pct)
                stood = await confirmed(confirmed_by, ticker, catalog, acc is None or acc['must_confirm'])
                evidence = f'Point {point}, counted by EDGE. {replayed.point_said(p, ticker)}'.replace('\n', ' ')
                if acc and acc['must_prove']:
                    evidence += f' The least figures of its owner, {replayed.proof_said(x)}.' + (' Opened at the word of its owner.' if asked and replayed.unproven(x) else '')
            else:
                sheet = await worker.sheet(ticker, [catalog['timeframes'][0]])
                price, closed = sheet['price'], sheet['frames'][0]['closed_at']
                if not held:
                    raise Refused(f'You have no open position in {ticker}. Open: {", ".join(t["ticker"] for t in mine["open"]) or "none"}.')
            if action == 'adjust' and order and (stop or target):
                raise Refused('An order goes in as it was counted. For another stop or target take it back with close, and open the point that was counted with them.')
            if action == 'adjust' and not order:
                new, aim = stop or held['stop'], target or held['target']
                balance = acc['start_balance'] + sum(m['usd'] for m in mine['made'])
                most = moved_too_far(held['side'], held['quantity'], held['entry'], held['stop'], new, balance * acc['risk_pct'] / 100) if held['status'] == 'open' else None
                if most:
                    raise Refused(f'At a stop of {plain(new, 8)} this trade would lose more than {acc["risk_pct"]:g}% of the balance. The farthest its stop may stand is {plain(most, 8)}.')
                if (stop or target) and past(held['side'], price, new, aim):
                    raise Refused(f'The price is {plain(price, 8)}: that stop or target is passed already. To get out, decide "close".')
                if (new, aim) != (held['stop'], held['target']):
                    now = await store.call_now(trader)
                    asked = await store.owner_asked(trader, now and not now['over'] and now['run_id'])
                    if proof is None and not asked:
                        raise Refused(f'To move the stop or the target of an open trade also give proof: what it made in cases like it of the past, left as they are and changed, and the lower end of the 90% interval of the difference, which is above 0. Without it leave them.')
                    evidence = proven(proof, asked) if proof else ''
        if evidence:
            reasons = f'{reasons[:3990 - len(evidence)].rstrip()}\n{evidence}'
        n = await store.add_decision(trader, {'action': action, 'ticker': ticker, 'side': side, 'strategy_id': chosen and chosen['strategy_id'], 'price': price, 'candle_closed_at': closed, 'stop': stop, 'target': target,
                                              'risk_pct': risk_pct if action == 'open' else None, 'reasons': reasons, 'confirmed_by': stood, 'by_rule': by_rule, 'trade_id': held and held['trade_id'], 'timeframe': timeframe, 'enter_at': enter_at, 'enter_until': until,
                                              'point_id': p and point, 'hold_hours': p and p['hold_hours'], 'weighed': weighed and weighed.model_dump(), **far, **near})
        told = ''
        if action == 'open':
            told = f' Risk Reward {reward(base, stop, target):.2f}.' + (f' Stop {plain(stop, 7)} and target {plain(target, 7)} move with the price it goes in at.' if len(far) == 2 else '')
        after = (f'It waits for {plain(enter_at, 8)}, {100 * abs(enter_at / price - 1):.2f}% {"above" if enter_at >= price else "below"} the price of now, until {when(until)}; read_account shows it.' if enter_at
                 else 'It is taken back from the next 5-minute candle on, unless the price touched it before.' if order and action == 'close' else 'It is carried out at the open of the next 5-minute candle; read_account shows it.') if acc and acc['running'] else 'The engine does not run now, so nothing is traded on it yet.'
        return f'Decision {n} is written down: {action}{" " + side if side else ""} {ticker} at {plain(price, 10)}. {after}{told} End this call with hand_over.'

    async def atr_of(ticker, timeframe):
        [tf] = await frames([timeframe]) if timeframe else [None]
        if tf is None:
            raise Refused('A distance in ATR needs its timeframe.')
        got = value_of((await worker.sheet(ticker, [tf]))['frames'][0], 'atr', 'atr')
        if not got or not got[0]:
            raise Refused(f'{ticker} has no ATR on {tf} now: give the stop and the target as prices.')
        return got[0]

    @tool('Leave a chance', WRITES)
    async def pass_signals(trader, passes: Annotated[list[Passed], Field(min_length=1, max_length=20)]) -> str:
        """Write down the chances you saw yourself and left, each with why. EDGE follows each to its end, so that what was left can be compared with what was taken."""
        coins, mine, rows = await worker.coins(), await store.strategies(trader), []
        for x in passes:
            known(x.ticker, coins, 'coin that is read')
            chosen = x.strategy and next((s for s in mine if s['name'] == x.strategy), None)
            if x.strategy and not chosen:
                raise Refused(f'You have no strategy {x.strategy!r}.')
            sheet, atr = await worker.sheet(x.ticker, [(await worker.catalog())['timeframes'][0]]), await atr_of(x.ticker, x.timeframe)
            rows.append({'action': 'pass', 'ticker': x.ticker, 'price': sheet['price'], 'candle_closed_at': sheet['frames'][0]['closed_at'], 'reasons': x.reasons, 'why_not': x.why_not, 'side': x.side, 'timeframe': x.timeframe,
                         'strategy_id': chosen and chosen['strategy_id'], 'stop_distance': atr * (x.stop_atr or PLAN_ATR[0]), 'target_distance': atr * (x.target_atr or PLAN_ATR[1])})
        for r in rows:
            await store.add_decision(trader, r)
        return f'{len(rows)} written down as left: {", ".join(f"{r["side"]} {r["ticker"].split(":")[1]} ({r["why_not"]})" for r in rows)}. Each is followed to its end; read_account shows how it went.'

    async def confirmed(given, ticker, catalog, must):
        """the technical indicators an entry stands on, as EDGE reads them at this moment"""
        if must and not given:
            raise Refused('To open a trade, also give confirmed_by: at least one technical indicator that confirms the entry (list_indicators, any family but "Contract"). Which one is yours to choose.')
        out = []
        for c in given:
            if c.indicator == PRICE:
                raise Refused('The price itself confirms nothing: confirmed_by names a technical indicator (list_indicators, any family but "Contract"), for example price_action_buy or vwap.')
            item, output = alarms.output_of(c, catalog)
            if item['group'] == 'Contract':
                raise Refused(f'{c.indicator} is a futures or spot figure: it belongs into the reasons. confirmed_by names technical indicators (list_indicators, any family but "Contract").')
            out.append({'ticker': ticker, 'timeframe': known(c.timeframe, catalog['timeframes'], 'timeframe'), 'indicator': c.indicator, 'output': output})
        for w, r in zip(out, await readings(out)):
            if r is None:
                raise Refused(f'{alarms.named({**w, "ticker": None}, catalog)} has no reading now, so it confirms nothing.')
            w['v'], w['pct'] = r
        return out

    @tool('Hand over', WRITES)
    async def hand_over(trader, saw: Annotated[str, Field(min_length=20, max_length=4000, description='Why you were called and what you saw, with the figures, also when you did nothing')],
                        positions: Annotated[str | None, Field(min_length=5, max_length=2500, description='Needed while you hold any: of each open position by its coin, whether its reason still holds and what would end it')] = None,
                        waiting_for: Annotated[str | None, Field(min_length=5, max_length=2000, description='The ideas you wait on, and what has to happen for each')] = None,
                        ruled_out: Annotated[str | None, Field(min_length=5, max_length=2000, description='What you looked at and dropped, and why, so that it is not done again')] = None,
                        research: Annotated[list[Sought], Field(max_length=3, description='Only where your owner asks for three Seekers in every call: what each of them brought. Else leave it out')] = [],
                        research_skipped: Annotated[str | None, Field(min_length=20, max_length=500, description='In place of research, only when a position needed a decision at this very moment or the call was your owner\'s alone: which, and why the research was left')] = None,
                        watch: Annotated[list[alarms.Watched], Field(max_length=12, description='The figures that matter to it. Their values are read for you, now and again when the next call begins')] = [],
                        next_check_minutes: Annotated[int | None, Field(ge=5, le=10080, description=f'Call me again after this long at the latest, whatever my alarms do; with a position open after {HELD_MINUTES} at most')] = None) -> str:
        """The end of every call, whether you traded or not, and your last act: let your sub-agents finish first, for nothing is taken from this session afterwards. The next call is a new session that knows nothing of this one: it begins with these words, and with the figures you name here as they were and as they are then."""
        catalog, mine, named = await worker.catalog(), await store.account(trader), []
        left = [t['ticker'].split(':')[1] for t in mine['open'] if not waits(t) and t['ticker'].split(':')[1].lower() not in (positions or '').lower()]
        if left:
            raise Refused(f'You hold {", ".join(left)}: say in positions, of each by its name, whether its reason still holds and what would end it.')
        if unsaid := await store.unjudged(trader):
            raise Refused(f'You said nothing yet of {", ".join(f"trade {t["trade_id"]} ({t["side"]} {t["ticker"].split(":")[1]})" for t in unsaid)}, which ended. Your owner asks it of every trade that ended, won or lost, and of you yourself: write_note, kind lesson, with trade and cause. What you had guessed and which part of it was wrong or right; '
                          'where the fault lay (the strategy, the moment you went in, the stop or the target, what you did meanwhile, the whole market, or chance); what would have done better, in figures; what you do next. Then hand over.')
        missing = [n for n in SEEKERS if n not in {r.seeker for r in research}]
        if missing and not research_skipped and (await store.terms(trader))['must_seek']:
            raise Refused(f'Your owner asks for three Seekers in every call, and research says nothing of {" and ".join(f"Seeker {n} ({SEEKERS[n]})" for n in missing)}. Let them do their rounds, then hand over; or say in research_skipped which position needed a decision at this very moment, or that this call was your owner\'s alone.')
        coins = await worker.coins() if watch else []
        for w in watch:
            output = None if w.indicator == PRICE else alarms.output_of(w, catalog)[1]
            named.append({'ticker': known(w.ticker, coins, 'coin that is read'), 'timeframe': known(w.timeframe, catalog['timeframes'], 'timeframe'), 'indicator': w.indicator, 'output': output})
        for w, r in zip(named, await readings(named)):
            w['v'], w['pct'] = r or (None, None)
        await store.add_handoff(trader, {'saw': saw, 'positions': positions, 'waiting_for': waiting_for, 'ruled_out': ruled_out, 'watch': named, 'next_check_minutes': next_check_minutes, 'research': [r.model_dump() for r in sorted(research, key=lambda r: r.seeker)], 'research_skipped': research_skipped if missing else None})
        wait, held = next_check_minutes or (mine['account'] or {'rest_minutes': 120})['rest_minutes'], any(t['status'] == 'open' for t in mine['open'])
        return f'Handed over. You are called again by {len(mine["alarms"])} alarms, when a trade ends, and in {min(wait, HELD_MINUTES) if held else wait} minutes at the latest{", for you hold a position" * (held and wait > HELD_MINUTES)}.'

    @tool('Answer your owner', WRITES)
    async def answer_owner(trader, text: Annotated[str, Field(min_length=1, max_length=8000, description='What you say to your owner, in the language they write in: short, the answer first. Paragraphs, lines that begin with "- " and **bold** are shown as such')],
                           about: Annotated[list[Annotated[str, Field(pattern=r'^(strategy|experiment|trade) \S{1,60}$')]], Field(max_length=6, description='What they may open beside it: "strategy NAME", "experiment 193", "trade 12". What you saved since their last words is added by itself')] = [],
                           more: Annotated[bool, Field(description='true: you go on working on it and answer again. false: you have said all, and wait for their next word')] = False) -> str:
        """Say something to your owner in the talk they began on EDGE's page. Only this is shown there. Without more the answer says how to wait for their next word in this same session."""
        now = await store.call_now(trader)
        talk = now and not now['over'] and await store.talk_now(trader, now['run_id'])
        if not talk:
            raise Refused('Your owner began no talk in this call. What you did and saw goes into hand_over: they read that too.')
        named = []
        for x in about:
            what, name = x.split(' ')
            if not await store.owns(trader, what[0], name):
                raise Refused(f'You have no {x}. Leave it out, or name one of yours.')
            named.append({'kind': what[0], 'id': name})
        await store.answer(trader, now['run_id'], talk, text.strip() or text, named, more)
        if more:
            return 'They read it now. Go on, and answer again when you have it.'
        address = links.make(public_url(), trader, 'GET', WAIT_PATH, WAIT_MINUTES + 20, call=now['run_id'])
        return (f'They read it now. Unless something NEW stands below, wait for their next word in this session: run this with run_in_background true and timeout {(WAIT_MINUTES + 15) * 60_000}, then end your turn without another tool. You are woken when it ends, and it prints what came. '
                f'If it ends without a word, hand over.\nend=$((SECONDS+{(WAIT_MINUTES + 10) * 60})); while [ $SECONDS -lt $end ]; do r=$(curl -fsS --max-time {WAIT_S + 20} \'{address}\' 2>/dev/null); [ -n "$r" ] && {{ echo "$r"; break; }}; sleep 2; done')

    async def waited(trader, run_id, first):
        """what a waiting session is told: what came, or that it need not wait any longer; none: nothing yet"""
        now = await store.call_now(trader)
        if now is None or now['run_id'] != run_id or now['over']:
            return 'This session is over: another call of yours has begun, or you handed over. Stop here, without another tool.'
        if new := await news({**now, 'waits_at': now['waits_at'] or True}, True):
            return f'{new.strip()}\nAnswer your owner with answer_owner (call {run_id}); see to anything else first if it cannot wait.'
        if first:                                           # a sign of it, once a question: the engine gives up one that was not heard for a while (engine/desk.py answers)
            await store.waits(run_id, True)
        talk = await store.talk_now(trader, run_id)
        if talk and talk['said_at'] and (talk['now'] - max(talk['said_at'], talk['asked_at'])).total_seconds() >= WAIT_MINUTES * 60:
            return f'Your owner has said nothing for {WAIT_MINUTES} minutes. Hand over now (call {run_id}): their next word opens a new session, and what was said here is given to it.'
        return None
    server.waited = waited

    @tool('Keep a file', WRITES)
    async def keep_file(trader, name: Annotated[str, Field(pattern=FILE_NAME, description='For example trap_test.py or hype_1h.png')], about: Annotated[str, Field(min_length=5, max_length=300, description='What is in it and what it is good for')]) -> str:
        """Keep a file of this session for your next ones: a script worth running again, a table, a picture. You get an address to send it to; read_journal lists what you kept. Only what would help the next call: what EDGE holds is read again at any time."""
        if await store.files_of_call(trader) >= MOST_FILES:
            raise Refused(f'You kept {MOST_FILES} files since you were called, the most allowed.')
        return (f'Send it within 30 minutes, at most {MOST_FILE // 1024 // 1024} MB: curl -sS -T FILE \'{links.make(public_url(), trader, "PUT", FILE_PATH, 30, name=name, about=about)}\'\n'
                'It is kept once the answer says so. The oldest files make room when yours are more than 100 MB.')

    return server
