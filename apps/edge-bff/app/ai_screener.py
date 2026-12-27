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

Access: the tab ai_screener (ai_screener.view), at the lab stage: the admin on the beta; 404 on the live site. The questions of a day may
cost what the service's SCREENER_TABLE_ASK_USD says. Refusals are app/screener2.py's, and 503 with the service's own words when the
model's key is refused (MODEL_KEY), it is busy (MODEL_BUSY), late (MODEL_TIMEOUT) or no key is set (ASK_DISABLED)."""
from fastapi import Depends, Request

from . import shell_files
from .principal import Principal

TAB, VIEW, BASE = 'ai_screener', 'ai_screener.view', '/api/ai-screener/v1'
TIMEOUT = 75                                        # seconds: the service gives the model 60 in all (src/ask.ts WHOLE_MS)


def routes(app, auth, screener2):
    reader, writer = auth.need(VIEW), auth.need(VIEW, write=True)
    shell_files.first_read(app, TAB, f'{BASE}/start')

    @app.get(BASE + '/start')
    async def ai_screener_start(request: Request, p: Principal = Depends(reader)):
        return await screener2.ask(request, p, 'GET', '/v1/ask')

    @app.get(BASE + '/names')
    async def ai_screener_names(request: Request, p: Principal = Depends(reader)):
        return await screener2.ask(request, p, 'GET', '/v1/ask/names')

    @app.post(BASE + '/ask')
    async def ai_screener_ask(request: Request, p: Principal = Depends(writer)):
        return await screener2.ask(request, p, 'POST', '/v1/ask', await screener2.body(request), timeout=TIMEOUT)

    @app.post(BASE + '/screen')
    async def ai_screener_screen(request: Request, p: Principal = Depends(writer)):
        return await screener2.ask(request, p, 'POST', '/v1/ask/screen', await screener2.body(request))
