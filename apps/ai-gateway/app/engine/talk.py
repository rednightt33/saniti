"""The talks of the owner with an AI, as the page shows them. What is said is written by the engine (the owner's words, main.py) and by the gateway (the AI's, tools.py answer_owner); this reads."""
from datetime import timedelta

from psycopg.types.json import Jsonb

from ..checks import WAIT_HEARD_S
from ..store import brief

TALKS, SAID = 20, 200                                      # the newest talks in the list, and the newest messages of one


def secs(t):
    return None if t is None else int(t.timestamp())


async def rows(c, statement, *args):
    return await (await c.execute(statement, args)).fetchall()


async def about(c, trader, x):
    """what the owner has open on the page, {kind: s, e or t, id}, with what it is in words for the AI -> None: this AI has no such strategy, test or trade"""
    kind, n = x['kind'], x['id']
    if kind == 's':
        r = await rows(c, 'SELECT version, status, launched FROM ai_trader.strategy WHERE trader = %s AND name = %s ORDER BY version DESC LIMIT 1', trader, n)
        said = r and f'your strategy "{n}" v{r[0]["version"]}, {"retired" if r[0]["status"] != "active" else "launched" if r[0]["launched"] else "not launched"}'
    elif kind == 't':
        r = await rows(c, 'SELECT t.ticker::text AS ticker, t.side, t.status, s.name, s.version FROM ai_trader.trade t LEFT JOIN ai_trader.strategy s USING (strategy_id) WHERE t.trader = %s AND t.trade_id::text = %s', trader, n)
        said = r and f'your trade {n}, {r[0]["side"]} {r[0]["ticker"].split(":")[-1]}, {"waiting" if r[0]["status"] == "entering" else r[0]["status"].replace("_", " ")}' + (f', by your strategy "{r[0]["name"]}" v{r[0]["version"]}' if r[0]['name'] else '')
    else:
        r = await rows(c, 'SELECT timeframe FROM ai_trader.experiment WHERE trader = %s AND experiment_id::text = %s', trader, n)
        said = r and f'your test {n}, {r[0]["timeframe"]}'
    return {'kind': kind, 'id': n, 'said': said} if r else None


async def begin(c, trader, talk, words, now, about=None):
    """the owner's words, with what they had open (`about`), in the talk named or in a new one that goes by its first line -> (talk, the number of the words), or None: this AI has no such talk"""
    if talk is None:
        first = ' '.join(words.split())
        talk = (await rows(c, 'INSERT INTO ai_trader.talk (trader, began_at, title) VALUES (%s, %s, %s) RETURNING talk_id', trader, now, first if len(first) <= 80 else first[:79].rstrip() + '…'))[0]['talk_id']
    elif not await rows(c, 'SELECT 1 AS x FROM ai_trader.talk WHERE talk_id = %s AND trader = %s', talk, trader):
        return None
    return talk, (await rows(c, "INSERT INTO ai_trader.said (talk_id, at, by, words, about) VALUES (%s, %s, 'owner', %s, %s) RETURNING said_id", talk, now, words, Jsonb([about] if about else [])))[0]['said_id']


async def shown(c, trader, talk, desk, paused):
    """the list of its talks, and the one asked for (`talk` 0: none, the newest where nothing is named): what was said, what came meanwhile, and what its session does now"""
    talks = await rows(c, '''SELECT t.talk_id, t.title, t.began_at, count(s.said_id) AS n, max(s.at) AS last FROM ai_trader.talk t JOIN ai_trader.said s USING (talk_id) WHERE t.trader = %s GROUP BY t.talk_id ORDER BY max(s.said_id) DESC LIMIT %s''', trader, TALKS)
    out = {'now': int(desk.clock()), 'talks': [{'id': t['talk_id'], 'title': t['title'], 'began': secs(t['began_at']), 'last': secs(t['last']), 'n': t['n']} for t in talks], 'talk': None}
    if talk is None:
        talk = talks[0]['talk_id'] if talks else 0
    said = (await rows(c, 'SELECT s.* FROM ai_trader.said s JOIN ai_trader.talk t USING (talk_id) WHERE t.trader = %s AND s.talk_id = %s ORDER BY s.said_id DESC LIMIT %s', trader, talk, SAID))[::-1] if talk else []
    if not said:
        return out
    runs = {s['run_id']: s['read_at'] or s['at'] for s in reversed(said) if s['run_id']}                             # {a call this talk was in: since when}
    now, last = desk.now(), await desk.one(c, "SELECT run_id, state, called_at, waits_at, session_url, EXISTS (SELECT 1 FROM ai_trader.handoff h WHERE h.trader = r.trader AND h.created_at > r.called_at) AS over FROM ai_trader.run r WHERE trader = %s AND state <> 'refused' ORDER BY run_id DESC LIMIT 1", trader)
    alive, unread = last is not None and last['state'] == 'called' and not last['over'], [s for s in said if s['by'] == 'owner' and s['read_at'] is None]
    mine = alive and last['run_id'] in runs
    waits = mine and last['waits_at'] is not None and now - last['waits_at'] < timedelta(seconds=WAIT_HEARD_S)
    state, doing, since = 'yours' if waits and not unread else 'working' if mine or alive and unread else 'opening' if unread else 'over', None, None
    if state in ('working', 'opening'):
        since = max(s['read_at'] or s['at'] for s in said)
        step = await desk.one(c, 'SELECT name, asked FROM ai_trader.call WHERE trader = %s AND created_at > %s ORDER BY call_id DESC LIMIT 1', trader, since) if state == 'working' else None
        doing = step and [step['name'], brief(step['asked'])]
    # an alarm, a trade: what came to that session while they talked
    came = [r for r in await rows(c, 'SELECT run_id, at, words FROM ai_trader.added WHERE run_id = ANY(%s) AND NOT owner ORDER BY added_id DESC LIMIT 40', list(runs)) if r['at'] >= runs[r['run_id']]]
    url = await rows(c, 'SELECT session_url FROM ai_trader.run WHERE run_id = ANY(%s) AND session_url IS NOT NULL ORDER BY run_id DESC LIMIT 1', list(runs))
    items = [{'id': s['said_id'], 'at': secs(s['at']), 'by': 'you' if s['by'] == 'owner' else 'ai', 'text': s['words'], 'waits': s['by'] == 'owner' and s['read_at'] is None, 'did': s['did'], 'about': s['about']} for s in said]
    asked = None
    for i in items:                                         # how long an answer took: from the words before it
        if i['by'] == 'ai' and asked is not None:
            i['took'] = max(0, i['at'] - asked)
        asked = i['at']
    items = sorted([*items, *({'id': 0, 'at': secs(r['at']), 'by': 'edge', 'text': r['words']} for r in came)], key=lambda i: i['at'])
    one = next(t for t in talks if t['talk_id'] == talk) if any(t['talk_id'] == talk for t in talks) else await desk.one(c, 'SELECT title, began_at FROM ai_trader.talk WHERE talk_id = %s', talk)
    out['talk'] = {'id': talk, 'title': one['title'], 'began': secs(one['began_at']), 'state': state, 'doing': doing, 'since': secs(since), 'session_url': url[0]['session_url'] if url else None, 'paused': paused, 'said': items}
    return out
