"""The AI Screener (EXEC-SCREENER-SIMPLE UD929; the user 2026-12-27: "Mulai bangun / Model kita mulai dari DeepSeek atau Xiaomi saja."): a
question in a person's words becomes a screen. The service screener-table does all of it (apps/screener-table src/ask.ts, chat.ts: the
model writes conditions in the words of the Screener's own list, the service checks them and finds the stocks); edge-bff passes the
question on and keeps nothing of it.

  GET  /api/ai-screener/v1/start    whether it is on, the models with their reasoning levels and prices, the days of the data
  GET  /api/ai-screener/v1/names    what can be chosen with @ in a question: stocks, sectors, industries, indexes, groups, Radar lists, presets,
                                    indicators, patterns and brokers
  POST /api/ai-screener/v1/ask      {q, turns, model, level, selected} -> {kind: screen | days | stock | ask | cannot | unread, ...}: a screen with its
                                    words and stocks, the days of one stock, one stock through every filter, a question back with choices, or what is
                                    not in the data; `by`: the model, the time and the cost
  POST /api/ai-screener/v1/screen   a screen of an answer with a condition taken off -> the same shape; no model is asked
  GET  /api/ai-screener/v1/history  the person's own searches, the last first (UD938, app/ai_screener_history.py): a line's words, no request
  GET  /api/ai-screener/v1/history/<id>   a conversation again: each question with what was found then, and its answer worked out on the
                                    newest table; no model is asked
  DELETE /api/ai-screener/v1/history[/<id>]   one or all removed -> {removed: ids}; POST /history/restore {ids} within an hour puts them back

Access: the tab ai_screener (ai_screener.view), at the lab stage: the admin on the beta; 404 on the live site. The questions of a day may
cost what the service's SCREENER_TABLE_ASK_USD says. Refusals are app/screener2.py's, and 503 with the service's own words when the
model's key is refused (MODEL_KEY), it is busy (MODEL_BUSY), late (MODEL_TIMEOUT) or no key is set (ASK_DISABLED)."""
from fastapi import Depends, Request
from fastapi.concurrency import run_in_threadpool
from starlette.background import BackgroundTask

from . import shell_files
from .ai_screener_history import ID, History, said
from .principal import Principal

TAB, VIEW, BASE = 'ai_screener', 'ai_screener.view', '/api/ai-screener/v1'
TIMEOUT = 75                                        # seconds: the service gives the model 60 in all (src/ask.ts WHOLE_MS)


def routes(app, auth, screener2, store):
    reader, writer, history = auth.need(VIEW), auth.need(VIEW, write=True), History(store)
    shell_files.first_read(app, TAB, f'{BASE}/start')

    @app.get(BASE + '/start')
    async def ai_screener_start(request: Request, p: Principal = Depends(reader)):
        return await screener2.ask(request, p, 'GET', '/v1/ask')

    @app.get(BASE + '/names')
    async def ai_screener_names(request: Request, p: Principal = Depends(reader)):
        return await screener2.ask(request, p, 'GET', '/v1/ask/names')

    @app.post(BASE + '/ask')
    async def ai_screener_ask(request: Request, p: Principal = Depends(writer)):
        body = await screener2.body(request)
        chat = body.pop('chat', None) if isinstance(body, dict) else None       # the page's id of this conversation, for the history alone
        answer = await screener2.ask(request, p, 'POST', '/v1/ask', body, timeout=TIMEOUT)
        if isinstance(chat, str) and ID.match(chat):
            answer.background = BackgroundTask(history.write, p.owner_key, chat, body.get('q'), answer)
        return answer

    @app.post(BASE + '/screen')
    async def ai_screener_screen(request: Request, p: Principal = Depends(writer)):
        return await screener2.ask(request, p, 'POST', '/v1/ask/screen', await screener2.body(request))

    @app.get(BASE + '/history')
    async def ai_screener_history(p: Principal = Depends(reader)):
        return {'items': await run_in_threadpool(history.rows, p.owner_key)}

    @app.get(BASE + '/history/{history_id}')
    async def ai_screener_history_open(history_id: str, request: Request, p: Principal = Depends(reader)):
        turns = await run_in_threadpool(history.turns, p.owner_key, history_id)
        again = [{k: t.get(k) for k in ('kind', 'ask', 'stock')} for t in turns]
        answers = said(await screener2.ask(request, p, 'POST', '/v1/ask/again', {'turns': again}))['answers']
        return {'id': history_id, 'turns': [{'q': t['q'], 'at': t.get('at'), 'n': t.get('n'), 'answer': {**a, 'language': t['language'], 'note': t.get('note') or ''}}
                                            for t, a in zip(turns, answers)]}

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
