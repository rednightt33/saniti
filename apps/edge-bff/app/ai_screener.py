"""The AI Screener (EXEC-SCREENER-SIMPLE UD929; the user 2026-12-27: "Mulai bangun / Model kita mulai dari DeepSeek atau Xiaomi saja."): a
question in a person's words becomes a screen. The service screener-table does all of it (apps/screener-table src/ask.ts, chat.ts: the
model writes conditions in the words of the Screener's own list, the service checks them and finds the stocks); edge-bff passes the
question on and keeps nothing of it.

  GET  /api/ai-screener/v1/start    whether it is on, the models with their reasoning levels and prices, the days of the data
  GET  /api/ai-screener/v1/names    what can be chosen with @ in a question: stocks, sectors, industries, indexes, groups, Radar lists, presets,
                                    indicators, patterns and brokers
  POST /api/ai-screener/v1/ask      {q, turns, model, level, selected, on: the chart it is asked over} -> {kind: screen | table | days | stock | ask | cannot | unread, ...}: a screen with its
                                    words and stocks, a table (by sector, through time, the months of the year, what is unusual), the days of one stock, one stock through every filter, a question back with choices, or what is
                                    not in the data; `by`: the model, the time and the cost
  POST /api/ai-screener/v1/screen   a screen of an answer with a condition taken off -> the same shape; no model is asked
  GET  /api/ai-screener/v1/patterns ?p=1h,INDY,resistance_breakout,confirmed,3010&p=...: the patterns an answer shows, up to 60 at once, as charts (UD957):
                                    their lines from the service, the candles Pattern Scan kept of the same scan (null where they are of another)
  GET  /api/ai-screener/v1/history  the person's own searches, the last first (UD938, app/ai_screener_history.py): a line's words, no request
  GET  /api/ai-screener/v1/history/last?on=INDY   the same of the last one held beside that chart of the Terminal (UD1057); no turns where there is none
  GET  /api/ai-screener/v1/history/<id>   a conversation again: each question with what was found then, and its answer worked out on the
                                    newest table; no model is asked
  DELETE /api/ai-screener/v1/history[/<id>]   one or all removed -> {removed: ids}; POST /history/restore {ids} within an hour puts them back

Access: the tab ai_screener (ai_screener.view), at the lab stage: the admin on the beta; 404 on the live site. The questions of a day may
cost what the service's SCREENER_TABLE_ASK_USD says. Refusals are app/screener2.py's, and 503 with the service's own words when the
model's key is refused (MODEL_KEY), it is busy (MODEL_BUSY), late (MODEL_TIMEOUT) or no key is set (ASK_DISABLED)."""
import asyncio
import gzip
import hashlib
import json
import re
from datetime import UTC, datetime
from urllib.parse import urlencode

from fastapi import Depends, Request
from fastapi.concurrency import run_in_threadpool
from starlette.background import BackgroundTask

from . import shell_files
from .ai_screener_history import ID, KINDS, History, replies, said
from .pattern_scan import CANDLE_TICKER, CANDLE_TICKERS, PatternScan, candles_of_plan, invalid
from .pattern_table import KEPT, PROFILE
from .principal import Principal

TAB, VIEW, BASE = 'ai_screener', 'ai_screener.view', '/api/ai-screener/v1'
# the Screener's names of Pattern Scan's timeframes
TFS = {'daily': '1D', '4h': '4h', '1h': '1h', '15m': '15m'}
PATTERN = re.compile(rf'(?:{"|".join(TFS)}),{CANDLE_TICKER.pattern},[a-z_]{{1,40}},[a-z]{{1,20}},(?:\d{{1,12}}(?:\.\d{{1,10}})?)?')
TIMEOUT = 75                                        # seconds: the service gives the model 60 in all (src/ask.ts WHOLE_MS)


def routes(app, auth, screener2, store, candles):
    reader, writer, history = auth.need(VIEW), auth.need(VIEW, write=True), History(store)
    shell_files.first_read(app, TAB, f'{BASE}/start')

    @app.get(BASE + '/start')
    async def ai_screener_start(request: Request, p: Principal = Depends(reader)):
        return await screener2.ask(request, p, 'GET', '/v1/ask')

    @app.get(BASE + '/names')
    async def ai_screener_names(request: Request, p: Principal = Depends(reader)):
        return await screener2.ask(request, p, 'GET', '/v1/ask/names')

    @app.get(BASE + '/columns')
    async def ai_screener_columns(request: Request, p: Principal = Depends(reader)):
        return await screener2.ask(request, p, 'GET', '/v1/ask/columns')

    @app.post(BASE + '/ask')
    async def ai_screener_ask(request: Request, p: Principal = Depends(writer)):
        began = datetime.now(UTC)
        body = await screener2.body(request)
        chat = body.pop('chat', None) if isinstance(body, dict) else None       # the page's id of this conversation, for the history alone
        on = body.get('on') if isinstance(body, dict) else None
        over = on.pop('over', None) if isinstance(on, dict) else None           # the chart it stands beside, for the history alone too
        if on == {}:
            body.pop('on')
        answer = await screener2.ask(request, p, 'POST', '/v1/ask', body, timeout=TIMEOUT)
        if isinstance(chat, str) and ID.match(chat):
            answer.background = BackgroundTask(history.write, p.owner_key, chat, body.get('q'), answer, began, over)
        return answer

    @app.post(BASE + '/screen')
    async def ai_screener_screen(request: Request, p: Principal = Depends(writer)):
        return await screener2.ask(request, p, 'POST', '/v1/ask/screen', await screener2.body(request))

    @app.post(BASE + '/parts')
    async def ai_screener_parts(request: Request, p: Principal = Depends(writer)):
        return await screener2.ask(request, p, 'POST', '/v1/ask/parts', await screener2.body(request))

    @app.post(BASE + '/change')
    async def ai_screener_change(request: Request, p: Principal = Depends(writer)):
        body = await screener2.body(request)
        at = body.pop('at', None) if isinstance(body, dict) else None          # which answer of which conversation it is, for the history alone
        answer = await screener2.ask(request, p, 'POST', '/v1/ask/change', body)
        if isinstance(at, dict) and isinstance(at.get('chat'), str) and ID.match(at['chat']):
            answer.background = BackgroundTask(history.alter, p.owner_key, at['chat'], at, answer)
        return answer

    @app.get(BASE + '/patterns')
    async def ai_screener_patterns(request: Request, p: Principal = Depends(reader)):
        asked = request.query_params.getlist('p')
        if not 1 <= len(asked) <= CANDLE_TICKERS:
            raise invalid('p', f'send 1 to {CANDLE_TICKERS} patterns, each as p=1h,BBCA,bullish_flag,awaiting,9150.')
        for x in asked:
            if not PATTERN.fullmatch(x) or x.split(',')[3] not in KEPT:
                raise invalid('p', f'{x[:60]!r} names no pattern: timeframe (daily, 4h, 1h, 15m), stock, kind, stage ({", ".join(KEPT)}) and breakout price '
                                   '(right: p=1h,BBCA,bullish_flag,awaiting,9150; without a price: p=1h,BBCA,bullish_flag,awaiting,).')
        found = await screener2.ask(None, p, 'GET', '/v1/patterns/shapes?' + urlencode([('p', x) for x in asked]))

        scan = {tf: v.split(':', 1)[-1] for tf, v in found['versions'].items()}       # the stored result of each timeframe (pattern_table.version_of)
        if any(str((candles.held.get((TFS[tf], PROFILE)) or (None,))[0]) != scan.get(tf) for tf in {x.split(',')[0] for x in asked}):
            candles.soon()                                                            # the first seconds after a start, or a scan of another site

        def body():
            out = []
            for x, shape in zip(asked, found['shapes']):
                tf, t = x.split(',')[:2]
                pack = candles.pack(TFS[tf], PROFILE, scan.get(tf), t) if shape and candles_of_plan(p, TFS[tf], [t]) else None
                out.append({'shape': shape, 'candles': pack} if shape else None)
            return gzip.compress(json.dumps(out, separators=(',', ':')).encode(), 5)
        gz = await asyncio.to_thread(body)
        return PatternScan.packed_response(request, gz, '"' + hashlib.sha256(gz).hexdigest() + '"')

    @app.get(BASE + '/history')
    async def ai_screener_history(p: Principal = Depends(reader)):
        return {'items': await run_in_threadpool(history.rows, p.owner_key)}

    @app.get(BASE + '/history/last')
    async def ai_screener_history_last(on: str, request: Request, p: Principal = Depends(reader)):
        history_id = await run_in_threadpool(history.last, p.owner_key, on)
        return await ai_screener_history_open(history_id, request, p) if history_id else {'id': None, 'earlier': 0, 'turns': []}

    @app.get(BASE + '/history/{history_id}')
    async def ai_screener_history_open(history_id: str, request: Request, p: Principal = Depends(reader)):
        turns, earlier = await run_in_threadpool(history.turns, p.owner_key, history_id)
        again = [{k: t[k] for k in ('kind', 'ask', 'stock', 'table', 'measure', 'part', 'over', 'test', 'alike', 'seek', 'term', 'on', 'own') if t.get(k) is not None} for t in turns if t['kind'] in KINDS or t.get('own')]
        answers = replies(turns, said(await screener2.ask(request, p, 'POST', '/v1/ask/again', {'turns': again, 'charts': True}))['answers'] if again else [])
        return {'id': history_id, 'earlier': earlier, 'turns': [{'q': t['q'], 'at': t.get('at'), 'n': t.get('n'), **({'on': t['on']} if t.get('on') else {}), **({'branch': t['branch']['q']} if t.get('branch') and not (turns[k + 1:] and turns[k + 1].get('branch')) else {}), 'answer': {**a, 'language': t['language'], 'note': t.get('note') or '', **{k: t[k] for k in ('hand', 'first', 'under') if k in t}, **({k: t[k] for k in ('above', 'other') if k in t} if not earlier else {})}}      # a number counts from the first question: with some of them left out it would name another answer
                                            for k, (t, a) in enumerate(zip(turns, answers))]}

    @app.post(BASE + '/history/{history_id}/rewind')
    async def ai_screener_history_rewind(history_id: str, request: Request, p: Principal = Depends(writer)):
        body = await screener2.body(request)
        if isinstance(body, dict) and body.get('undo') is not None:
            await run_in_threadpool(history.unwind, p.owner_key, history_id, body['undo'])
            return {}
        return {'undo': await run_in_threadpool(history.rewind, p.owner_key, history_id, body)}

    @app.post(BASE + '/history/{history_id}/branch')
    async def ai_screener_history_branch(history_id: str, request: Request, p: Principal = Depends(writer)):
        body = await screener2.body(request)
        return await run_in_threadpool(history.branch, p.owner_key, history_id, body)

    @app.delete(BASE + '/history')
    async def ai_screener_history_clear(p: Principal = Depends(writer)):
        return {'removed': await run_in_threadpool(history.remove, p.owner_key)}

    @app.delete(BASE + '/history/{history_id}')
    async def ai_screener_history_remove(history_id: str, p: Principal = Depends(writer)):
        return {'removed': await run_in_threadpool(history.remove, p.owner_key, history_id)}

    @app.post(BASE + '/history/restore')
    async def ai_screener_history_restore(request: Request, p: Principal = Depends(writer)):
        body = await screener2.body(request)
        return {'restored': await run_in_threadpool(history.put_back, p.owner_key, body.get('ids') if isinstance(body, dict) else None)}
