"""The ai-gateway's settings, read once from the environment and checked. A missing or invalid variable is an error that names the variable, never its value.

AI_GATEWAY_DATABASE_URL   the main database as ai_gateway_login (scripts/provision_ai_gateway_login.py): SELECT and INSERT on the schema ai_trader, nothing else
INDICATOR_WORKER_URL      asset-indicator-worker's private origin, http://asset-indicator-worker.railway.internal:8080
INDICATOR_WORKER_KEY      its key, as a reference
AI_TRADER_KEY_<NAME>      one per AI trader: its key (at least 43 characters, as `openssl rand -base64 32` or longer gives). The name after the prefix, lower case with '-' for '_', is the trader:
                          every row it writes carries it, so one AI can neither read nor write as another
AI_TRADER_MAX_RISK_PCT    the most of the paper balance one trade may lose at its stop (default 1)
AI_TRADER_LEAST_REWARD    how far the target of an entry stands at least, in times the distance of its stop (default 1.2, the user 2026-12-29: "RR minimal 1.2 deh kau set"); there is no most
AI_TRADER_LONGEST_TIMEFRAME  the longest candle an AI trader reads, tests and sets an alarm on (default 4h, the user 2026-12-29: "maksimal timeframe yg dipakai 4H saja ya"; 1D gives the daily candle back)
"""
import os
import re
from dataclasses import dataclass
from urllib.parse import urlsplit

from .reading import seconds_of

KEY_PREFIX = 'AI_TRADER_KEY_'
TRADER = re.compile(r'^[a-z0-9][a-z0-9-]{0,30}$')          # as the domain ai_trader.trader_name
KEY_LEAST = 43
EMPTY = 'empty'                                            # the value of a variable whose slot is ready to be filled


@dataclass(frozen=True)
class Settings:
    database_url: str
    worker_url: str
    worker_key: str
    traders: tuple[tuple[str, str], ...]                   # (trader, key)
    max_risk_pct: float = 3.0
    least_reward: float = 1.2                              # the target's distance over the stop's, at least
    longest: str = '4h'                                    # the longest timeframe the AI traders are given

    def __repr__(self):
        return f'Settings(traders={[t for t, _ in self.traders]}, max_risk_pct={self.max_risk_pct})'


def need(environ, name):
    value = environ.get(name, '').strip()
    if not value:
        raise ValueError(f'{name} is required')
    return value


def worker_of(environ):
    """(origin, key) of asset-indicator-worker"""
    url = need(environ, 'INDICATOR_WORKER_URL').rstrip('/')
    parts = urlsplit(url)
    if parts.scheme != 'http' or not (parts.hostname == '127.0.0.1' or (parts.hostname or '').endswith('.railway.internal')) or parts.username or parts.path:
        raise ValueError('INDICATOR_WORKER_URL must be a private origin, http://<service>.railway.internal:<port>: its key is sent there')
    key = need(environ, 'INDICATOR_WORKER_KEY')
    if len(key) < 32:
        raise ValueError('INDICATOR_WORKER_KEY must be at least 32 characters')
    return url, key


def database_of(environ, name):
    url = need(environ, name)
    if not url.startswith(('postgresql://', 'postgres://')):
        raise ValueError(f'{name} must start with postgresql://')
    return url


def load(environ=os.environ) -> Settings:
    url, worker_key = worker_of(environ)
    database_url = database_of(environ, 'AI_GATEWAY_DATABASE_URL')
    traders = []
    for name, value in sorted(environ.items()):
        if not name.startswith(KEY_PREFIX) or value.strip().lower() in ('', EMPTY):
            continue
        trader = name[len(KEY_PREFIX):].lower().replace('_', '-')
        if not TRADER.fullmatch(trader):
            raise ValueError(f'{name}: a trader is named with letters, digits and "_" after the prefix, for example {KEY_PREFIX}CLAUDE_1')
        if len(value) < KEY_LEAST:
            raise ValueError(f'{name} must be at least {KEY_LEAST} characters: this door is on the public internet')
        traders.append((trader, value))
    if not traders:
        raise ValueError(f'no {KEY_PREFIX}<NAME> is set: the gateway would let nobody in')
    if len({t for t, _ in traders}) < len(traders) or len({k for _, k in traders} | {worker_key}) <= len(traders):
        raise ValueError(f'every {KEY_PREFIX}<NAME> names another trader and holds a key of its own')
    raw = environ.get('AI_TRADER_MAX_RISK_PCT', '').strip() or '3'
    try:
        risk = float(raw)
    except ValueError:
        risk = 0
    if not 0 < risk <= 5:
        raise ValueError('AI_TRADER_MAX_RISK_PCT must be above 0 and at most 5 (percent of the balance)')
    try:
        reward = float(environ.get('AI_TRADER_LEAST_REWARD', '').strip() or '1.2')
    except ValueError:
        reward = 0
    if not 1 <= reward <= 10:
        raise ValueError('AI_TRADER_LEAST_REWARD must be from 1 to 10: a target nearer than its stop loses more than it can win')
    longest = environ.get('AI_TRADER_LONGEST_TIMEFRAME', '').strip() or '4h'
    try:
        seconds_of(longest)
    except AttributeError:
        raise ValueError('AI_TRADER_LONGEST_TIMEFRAME must be a timeframe, for example 4h or 1D') from None
    return Settings(database_url, url, worker_key, tuple(traders), risk, reward, longest)


@dataclass(frozen=True)
class EngineSettings:
    database_url: str
    worker_url: str
    worker_key: str
    key: str
    traders: tuple[str, ...]
    tasks: dict[str, tuple[str, str]]                      # {trader: (its scheduled task, the token that may call it)}
    sub_agents: tuple[str, ...] = ()                       # those whose scheduled task has them divide their research among sub-agents (task/subagents.md); told on the page
    unready: tuple[str, ...] = ()                          # variables of a slot that is filled in part: that AI is not called, the others are

    def __repr__(self):
        return f'EngineSettings(traders={list(self.traders)}, tasks={list(self.tasks)})'


TASK, TOKEN = 'AI_TRADER_TASK_', 'AI_TRADER_FIRE_TOKEN_'


def load_engine(environ=os.environ) -> EngineSettings:
    """The ai-trader-engine's (app/engine/main.py). AI_TRADERS: the slots, comma-separated, by the names their gateway keys have. A slot without a task and its token is empty: nothing is kept or shown for it. One
    that is filled in part or wrongly stops nobody else: its variable is named when the engine starts"""
    url, worker_key = worker_of(environ)
    key = need(environ, 'AI_ENGINE_KEY')
    if len(key) < 32:
        raise ValueError('AI_ENGINE_KEY must be at least 32 characters')
    traders = tuple(dict.fromkeys(t.strip() for t in need(environ, 'AI_TRADERS').split(',') if t.strip()))
    if not traders or not all(TRADER.fullmatch(t) for t in traders):
        raise ValueError('AI_TRADERS names the traders, comma-separated, for example claude-1')
    tasks, unready = {}, []
    for t in traders:
        name = t.upper().replace('-', '_')
        task, token = (environ.get(v + name, '').strip() for v in (TASK, TOKEN))
        task, token = ('' if v.lower() == EMPTY else v for v in (task, token))
        if not task and not token:
            continue
        wrong = [v + name for v, ok in ((TASK, re.fullmatch(r'trig_[A-Za-z0-9]{10,60}', task)), (TOKEN, len(token) >= 20)) if not ok]
        if wrong:
            unready += wrong
        else:
            tasks[t] = (task, token)
    return EngineSettings(database_of(environ, 'AI_ENGINE_DATABASE_URL'), url, worker_key, key, traders, tasks, tuple(t for t in traders if t in environ.get('AI_TRADER_SUB_AGENTS', '').replace(' ', '').split(',')), tuple(unready))
