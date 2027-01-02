"""The AI Screener's search history, each person's own (EXEC-SCREENER-SIMPLE UD938; the user 2026-12-27: "untuk setiap user [...] dibuat
search history-nya juga"). edge_bff.ai_screener_history (migration 20261227_080) holds one row per conversation: its questions, each with what
it was read as (the conditions, or the one stock), how many stocks were found and up to three of their codes; no list of stocks, no figure.

A question is written down after its answer has gone out, so the history never holds an answer back, and one that cannot be written is told in
the log only. Every statement names the owner. What is past its time (90 days after the last question; an hour after its removal) is
deleted at the next question anyone asks.

Rewind and branch (EXEC UD1150): an older answer is gone on from, in its own conversation without what came after it, or in a new one that
holds the questions up to it. What a rewind took away waits beside it as a removed conversation does, an hour, for Undo. A question that was
copied into a branch says which conversation it is from (`branch`), and no column was added for it."""
import gzip
import json
import logging
import re
import uuid

import psycopg
from psycopg.types.json import Jsonb

from .screener2 import Screener2Error, failure

logger = logging.getLogger('edge_bff')
ID = re.compile(r'ais_[0-9a-f]{32}\Z')
TICKER, STAMP = re.compile(r'[A-Za-z0-9][A-Za-z0-9:._-]{0,39}\Z'), re.compile(r'\d{4}-\d\d-\d\d(T\d\d:\d\d)?\Z')
DAYS, HOURS, MOST, TURNS, SHOWN = 90, 1, 500, 40, 6      # kept days, hours to put a removed one back, conversations an owner, questions of one, questions shown again
KINDS = ('screen', 'table', 'days', 'stock', 'test', 'measure')     # answers with a request the service works out again
WORDS = {'cannot': ('missing', 'note', 'next'), 'ask': ('question', 'choices'), 'explain': ('items', 'plain', 'used'), 'unread': ()}      # answers that are words: kept as they were said
VERSION = ('ask', 'table', 'measure', 'note', 'n', 'top')      # what of an answer is another once a part of it is changed by hand (EXEC UD1174)
OLD, GONE = f"asked_at < now() - interval '{DAYS} days'", f"removed_at < now() - interval '{HOURS} hours'"


def chart_of(over):
    """The chart of the Terminal a question was asked beside (UD1057): its ticker, its candles and the days picked on it; None where it was none."""
    if not isinstance(over, dict) or not isinstance(over.get('t'), str) or not TICKER.match(over['t']):
        return None
    days = {k: over[k] for k in ('from', 'to') if isinstance(over.get(k), str) and STAMP.match(over[k])}
    return {'t': over['t'], **({'tf': over['tf']} if isinstance(over.get('tf'), str) and len(over['tf']) <= 10 else {}), **(days if len(days) == 2 else {})}


def turn_of(question, answer):
    """What is kept of one answer of the service, or None: the request it checked itself and the sentence for what it took for granted or left out, never the stocks with their figures."""
    if not isinstance(answer, dict) or answer.get('kind') not in (*KINDS, *WORDS) or not isinstance(question, str) or not question.strip():
        return None
    if answer.get('need'):                               # its page asks once more, with what only its chart has: that answer is the one kept (UD1052)
        return None
    turn = {'q': ' '.join(question.split())[:600], 'kind': answer['kind'], 'language': 'en' if answer.get('language') == 'en' else 'id'}
    if isinstance(answer.get('note'), str) and answer['note']:
        turn['note'] = answer['note'][:300]              # a part of the question that is not in the data stays said (ERRORS M1510)
    if type(answer.get('above')) is int and 0 <= answer['above'] < 10_000:      # which answer above it went on from, 0 for none, and the link to the other reading beside its chips (EXEC UD1163)
        turn['above'] = answer['above']
        if isinstance(answer.get('other'), dict):
            turn['other'] = {k: str(answer['other'].get(k) or '')[:60] for k in ('t', 'id', 'en')}
    if answer['kind'] in WORDS:                          # a question that found nothing is the person's to find again as well (ERRORS M1595)
        turn['said'] = {k: clipped(answer.get(k)) for k in WORDS[answer['kind']] if k in answer}
        if answer['kind'] == 'explain' and isinstance(answer.get('own'), dict) and isinstance(answer['own'].get('of'), dict):
            turn['own'] = clipped(answer['own']['of'])       # what a figure said of one stock: its request, and no figure (EXEC UD1159)
        return turn
    if answer['kind'] != 'stock':
        turn['ask'] = answer.get('ask')
    if answer['kind'] == 'table':
        turn.update(table=answer.get('table'), top=named(answer.get('data') or {}))
        return turn
    if answer['kind'] == 'measure':                      # the calculator: the parts of its question (EXEC UD1087)
        of = (answer.get('measure') or {}).get('of') or []
        turn.update(measure=answer.get('measure'), top=[t for t in of if t != 'IHSG'][:3])
        return turn
    if answer['kind'] == 'test':
        only = ((answer.get('ask') or {}).get('uni') or {}).get('only') or []
        turn.update(test=answer.get('test'), top=only[:3])
        return turn
    if answer['kind'] != 'screen':
        turn.update(stock=answer.get('stock'), top=[answer.get('stock')], **{k: answer[k] for k in ('part', 'over') if isinstance(answer.get(k), str)})
        if isinstance(answer.get('alike'), dict):
            turn['alike'] = {k: v for k, v in answer['alike'].items() if k in ('from', 'to', 'after', 'ids')}       # the times like the days picked on the Terminal's chart (UD1034)
        if isinstance(answer.get('term'), dict):
            turn['term'] = {k: v for k, v in answer['term'].items() if k in ('w', 'at', 'i', 'near', 'st', 'n')}       # a trader's word and the indicator it was taken for (UD1052)
        if isinstance(answer.get('seek'), dict):
            turn['seek'] = {k: v for k, v in answer['seek'].items() if k in ('big', 'any', 'from', 'to', 'named', 'who', 'test', 'levels', 'now')}       # its big days, a broker's trail, or what came after: worked out on that chart (stage 2); a coin's levels and figures too (UD1045)
        return turn
    found, like = answer.get('answer') or {}, (answer.get('words') or {}).get('like') or {}
    rows = [r for r in found.get('rows') or [] if r.get('t') != like.get('t')]
    turn.update(n=found.get('match'), top=[r['t'] for r in sorted(rows, key=lambda r: -(r.get('adv') or 0))[:3]])
    return turn


def clipped(x, depth=7):
    """Words as they are kept: no longer than an answer needs, a list of twenty at most: a screen has up to twenty conditions, and one cut here was reopened as if there were no more (ERRORS M1614)."""
    if isinstance(x, str):
        return x[:600]
    if isinstance(x, list):
        return [clipped(y, depth - 1) for y in x[:20]] if depth else []
    if isinstance(x, dict):
        return {str(k)[:40]: clipped(v, depth - 1) for k, v in list(x.items())[:40]} if depth else {}
    return x if x is None or isinstance(x, (bool, int, float)) else None


def replies(turns, worked):
    """The answers of a conversation opened again, in its order: those of KINDS as the service worked them out (`worked`, in the same order), the others as they were said."""
    left = iter(worked)

    def words(t):
        own = (next(left) or {}).get('own') if t.get('own') else None
        return {'kind': t['kind'], **{k: [] if k in ('missing', 'choices', 'items') else '' for k in WORDS[t['kind']] if k not in ('used', 'next')}, **(t.get('said') or {}), **({'own': own} if own else {})}
    return [words(t) if t['kind'] in WORDS else next(left) for t in turns]


def named(data):
    """Up to three stocks a table names first (ai_screener/src/tables.ts named): those of its first row, or of its first rows."""
    rows = data.get('rows') or []
    if data.get('shape') == 'groups':
        return [x[0] for x in (rows[0].get('first') or [] if rows else [])][:3]
    if data.get('kind'):                                        # rows of days, of sectors or of brokers (EXEC UD1092): no stock is named by them
        return []
    return (data.get('names') or [r['t'] for r in rows or data.get('stocks') or []])[:3]


def said(response):
    """The JSON of an answer as it goes to the page (screener2.ask: the service's own bytes, gzip as they came)."""
    raw = response.body
    return json.loads(gzip.decompress(raw) if response.headers.get('content-encoding') == 'gzip' else raw)


class History:
    def __init__(self, store):
        self.store = store

    def connect(self):
        return self.store.connect()

    def write(self, owner, history_id, question, response, began=None, over=None):
        """After the answer (a background task): one question more of a conversation, its first one makes the row. `began`: when it was asked; `over`: the chart beside it. A conversation removed while its answer was on the way stays
        removed; one asked on in after its removal (another tab) begins anew, without what was removed (ERRORS M1615)."""
        try:
            turn = turn_of(question, said(response))
            if turn is None:
                return
            if chart_of(over):
                turn['on'] = chart_of(over)
            with self.connect() as c:
                c.execute(f'DELETE FROM edge_bff.ai_screener_history WHERE {OLD} OR {GONE}')
                # another owner's id: no row is touched (the WHERE of the update), and nothing says so
                c.execute(f'''INSERT INTO edge_bff.ai_screener_history AS h (history_id, owner_key, turns)
                    VALUES (%(id)s, %(owner)s, jsonb_build_array(%(turn)s::jsonb || jsonb_build_object('at', now())))
                    ON CONFLICT (history_id) DO UPDATE SET asked_at = now(), removed_at = NULL,
                        turns = CASE WHEN h.removed_at IS NOT NULL THEN '[]'::jsonb WHEN jsonb_array_length(h.turns) >= {TURNS} THEN h.turns - 0 ELSE h.turns END || EXCLUDED.turns
                    WHERE h.owner_key = EXCLUDED.owner_key AND (h.removed_at IS NULL OR %(began)s::timestamptz IS NULL OR h.removed_at < %(began)s)''',
                          {'id': history_id, 'owner': owner, 'turn': Jsonb(turn), 'began': began})
                c.execute('''DELETE FROM edge_bff.ai_screener_history WHERE owner_key = %s AND history_id IN (SELECT history_id
                    FROM edge_bff.ai_screener_history WHERE owner_key = %s ORDER BY asked_at DESC OFFSET %s)''', (owner, owner, MOST))
        except (psycopg.Error, ValueError, KeyError, TypeError, OSError) as e:
            logger.warning(json.dumps({'event': 'ai_screener_history_not_written', 'error': type(e).__name__}))

    def rows(self, owner):
        """The list: what a line shows and is found by, no request. A table not there yet (before its migration) is an empty history. A branch is called by the first question of its own, and says whose branch it is (`of`)."""
        try:
            with self.connect() as c:
                found = c.execute(f'''SELECT history_id, asked_at, jsonb_path_query_array(turns, '$[*].q') AS qs, turns->-1 AS last, turns->0->'branch'->>'of' AS of,
                        jsonb_array_length(jsonb_path_query_array(turns, '$[*].branch')) AS copied FROM edge_bff.ai_screener_history
                    WHERE owner_key = %s AND removed_at IS NULL AND NOT {OLD} ORDER BY asked_at DESC LIMIT {MOST}''', (owner,)).fetchall()
        except psycopg.errors.UndefinedTable:
            return []
        out = []
        for r in found:
            at = r['copied'] if r['of'] and r['copied'] < len(r['qs']) else 0
            out.append({'id': r['history_id'], 'at': r['asked_at'].isoformat(), 'q': r['qs'][at], 'more': ' '.join(r['qs'][:at] + r['qs'][at + 1:])[:600], 'n': r['last'].get('n'),
                        'top': [t for t in r['last'].get('top') or [] if t], **({'of': r['of'], 'bare': r['copied'] >= len(r['qs'])} if r['of'] else {})})
        return out

    def last(self, owner, ticker):
        """The conversation asked in last that holds a question beside this ticker's chart; None where there is none."""
        if not TICKER.match(ticker):
            raise failure(422, 'INVALID_INPUT', 'on must be the ticker of the chart, for example on=INDY.', 'on')
        try:
            with self.connect() as c:
                row = c.execute(f'''SELECT history_id FROM edge_bff.ai_screener_history WHERE owner_key = %s AND removed_at IS NULL AND NOT {OLD}
                    AND turns @> %s ORDER BY asked_at DESC LIMIT 1''', (owner, Jsonb([{'on': {'t': ticker}}]))).fetchone()
        except psycopg.errors.UndefinedTable:
            return None
        return row and row['history_id']

    def turns(self, owner, history_id):
        with self.connect() as c:
            row = c.execute('''SELECT turns FROM edge_bff.ai_screener_history WHERE owner_key = %s AND history_id = %s AND removed_at IS NULL''',
                            (owner, history_id)).fetchone() if ID.match(history_id) else None
        if not row:
            raise failure(404, 'NOT_FOUND', 'This search is no longer in your history.')
        return row['turns'][-SHOWN:], max(0, len(row['turns']) - SHOWN)

    def cut(self, c, owner, history_id, body):
        """The questions of a conversation up to an answer, and all of them; None where it holds none. The page sends the question of that answer (`of`), those answered after it (`later`), and those whose answer never
        came to it (`lost`: stopped, or the connection fell), which may be written down here all the same and then go with the others. So a conversation that another tab asked on in is not cut at the wrong place."""
        of, later, lost = ([body.get(k)] if k == 'of' else body.get(k, [] if k == 'lost' else None) for k in ('of', 'later', 'lost')) if isinstance(body, dict) else (None,) * 3
        if any(not isinstance(xs, list) or len(xs) > TURNS + 1 or any(not isinstance(q, str) for q in xs) for xs in (of, later, lost)):
            raise failure(422, 'INVALID_INPUT', f'of must be the question of the answer, later the questions answered after it and lost those without an answer, each a list of at most {TURNS + 1}, for example {{"of": "RSI BBCA?", "later": []}}.', 'later')
        row = c.execute('SELECT turns FROM edge_bff.ai_screener_history WHERE owner_key = %s AND history_id = %s AND removed_at IS NULL FOR UPDATE',
                        (owner, history_id)).fetchone() if ID.match(history_id) else None
        if not row:
            return None
        turns, (of, later, lost) = row['turns'], ([' '.join(q.split())[:600] for q in xs] for xs in (of, later, lost))
        at, found = len(turns), None
        while at:
            q = turns[at - 1]['q']
            if not later and q == of[0]:
                found = at
            if later and q == later[-1]:
                later.pop()
            elif q in lost:
                lost.remove(q)
            else:
                break
            at -= 1
        if found is None and at:
            raise failure(409, 'CHANGED', 'This conversation has changed in another tab. Open it again from the history.')
        return turns[:found or 0], turns               # none left: all that is kept came after that answer (over 40 questions, or a conversation deleted and asked on in)

    def alter(self, owner, history_id, body, response):
        """After a part of an answer was changed by hand (a background task): the answer is kept as it stands now, with what was changed (`hand`), how many answers stood under it then (`under`) and its first version for Reset, which is put
        back once nothing differs from it. Found by its question and those after it, as a rewind finds it; a conversation that is not there, or that another tab asked on in, is left as it is."""
        try:
            answer = said(response)
            new, hand = turn_of('x', answer), answer.get('hand') if isinstance(answer, dict) else None
            if new is None or not isinstance(hand, list):
                return
            with self.connect() as c:
                left, whole = self.cut(c, owner, history_id, body) or ([], [])
                if not left:
                    return
                old = left[-1]
                first, rest = old.get('first') or {k: old[k] for k in VERSION if k in old}, {k: v for k, v in old.items() if k not in (*VERSION, 'first', 'hand', 'under')}
                turn = {**rest, **{k: new[k] for k in VERSION if k in new and k != 'note'}, 'first': first, 'hand': clipped(hand), 'under': len(whole) - len(left)} if hand else {**rest, **first}
                c.execute('UPDATE edge_bff.ai_screener_history SET turns = %s WHERE owner_key = %s AND history_id = %s', (Jsonb([*left[:-1], turn, *whole[len(left):]]), owner, history_id))
        except (psycopg.Error, Screener2Error, ValueError, KeyError, TypeError, OSError) as e:
            logger.warning(json.dumps({'event': 'ai_screener_history_not_changed', 'error': type(e).__name__}))

    def rewind(self, owner, history_id, body):
        """A conversation goes back to an answer; the id under which the whole of it waits for Undo, None where nothing had to go."""
        with self.connect() as c:
            left, whole = self.cut(c, owner, history_id, body) or ([], [])
            if len(left) == len(whole):
                return None
            if not left:                                 # out of the history as a whole, and back with Undo; what is asked next begins anew
                c.execute('UPDATE edge_bff.ai_screener_history SET removed_at = now() WHERE owner_key = %s AND history_id = %s', (owner, history_id))
                return history_id
            kept = 'ais_' + uuid.uuid4().hex
            c.execute('INSERT INTO edge_bff.ai_screener_history (history_id, owner_key, turns, removed_at) VALUES (%s, %s, %s, now())', (kept, owner, Jsonb(whole)))
            c.execute('UPDATE edge_bff.ai_screener_history SET turns = %s WHERE owner_key = %s AND history_id = %s', (Jsonb(left), owner, history_id))
        return kept

    def unwind(self, owner, history_id, kept):
        """Undo: the conversation as it was before its rewind, as long as nothing was asked since. Looked at and written in one statement: a question another tab is writing down is waited for, and not written over."""
        fresh, done = f"removed_at >= now() - interval '{HOURS} hours'", None
        with self.connect() as c:
            if isinstance(kept, str) and ID.match(kept) and ID.match(history_id):
                done = c.execute(f'UPDATE edge_bff.ai_screener_history SET removed_at = NULL WHERE owner_key = %s AND history_id = %s AND {fresh} RETURNING history_id', (owner, history_id)).fetchone() if kept == history_id else \
                    c.execute(f'''UPDATE edge_bff.ai_screener_history h SET turns = k.turns FROM edge_bff.ai_screener_history k WHERE h.owner_key = %(o)s AND h.history_id = %(id)s AND h.removed_at IS NULL AND k.owner_key = h.owner_key
                        AND k.history_id = %(k)s AND k.{fresh} AND k.turns @> h.turns AND jsonb_array_length(k.turns) > jsonb_array_length(h.turns) RETURNING k.history_id''', {'o': owner, 'k': kept, 'id': history_id}).fetchone()
            if not done:
                raise failure(409, 'CHANGED', 'This can no longer be undone.')
            if kept != history_id:
                c.execute('DELETE FROM edge_bff.ai_screener_history WHERE owner_key = %s AND history_id = %s', (owner, kept))

    def branch(self, owner, history_id, body):
        """A new conversation with the questions up to an answer; the one it is from stays whole."""
        with self.connect() as c:
            left, whole = self.cut(c, owner, history_id, body) or (None, None)
            if whole is None:
                raise failure(404, 'NOT_FOUND', 'This search is no longer in your history.')
            if not left:
                raise failure(409, 'NOT_KEPT', f'The history no longer holds this answer, so a new chat cannot start from it. It keeps the last {TURNS} questions of a chat.')
            new, own = 'ais_' + uuid.uuid4().hex, next((t['q'] for t in whole if not t.get('branch')), whole[0]['q'])
            c.execute('INSERT INTO edge_bff.ai_screener_history (history_id, owner_key, turns) VALUES (%s, %s, %s)',
                      (new, owner, Jsonb([{**t, 'branch': {'of': history_id, 'q': own[:200]}} for t in left])))
        return {'id': new, 'from': own[:200]}

    def remove(self, owner, history_id=None):
        """One conversation, or all; the ids removed, which `put_back` takes within the hour."""
        with self.connect() as c:
            gone = c.execute('''UPDATE edge_bff.ai_screener_history SET removed_at = now() WHERE owner_key = %(o)s AND removed_at IS NULL
                AND (%(id)s::text IS NULL OR history_id = %(id)s) RETURNING history_id''', {'o': owner, 'id': history_id}).fetchall()
        if history_id is not None and not gone:
            raise failure(404, 'NOT_FOUND', 'This search is no longer in your history.')
        return [r['history_id'] for r in gone]

    def put_back(self, owner, ids):
        if not isinstance(ids, list) or len(ids) > MOST or any(not isinstance(i, str) or not ID.match(i) for i in ids):
            raise failure(422, 'INVALID_INPUT', f'ids must be a list of at most {MOST} ids of your history.', 'ids')
        with self.connect() as c:
            return c.execute(f'''UPDATE edge_bff.ai_screener_history SET removed_at = NULL WHERE owner_key = %s AND history_id = ANY(%s)
                AND removed_at >= now() - interval '{HOURS} hours' ''', (owner, ids)).rowcount
