"""Prototype of the live-price gateway: ONE Redis subscription per process, in-memory fan-out to many SSE clients.
Snapshot first, then deltas; per-client conflation (a slow client gets only the newest state of each ticker)."""
import asyncio, json, os, time
import redis.asyncio as aioredis
from fastapi import FastAPI, Request
from fastapi.responses import StreamingResponse, JSONResponse

app = FastAPI()
STATE: dict[str, dict] = {}          # ticker -> newest message (the snapshot)
CLIENTS: set = set()
SEQ = {"n": 0}

class Client:
    def __init__(self, tickers):
        self.tickers = tickers            # None = all
        self.pending: dict[str, dict] = {}
        self.wake = asyncio.Event()

async def reader():
    """One subscription per process; on any error it re-subscribes and reloads the snapshot from the Redis hash
    (Pub/Sub is at-most-once: the hash is the truth, so a gap is repaired, not lost)."""
    while True:
        try:
            r = aioredis.Redis(port=int(os.environ.get("RPORT", 6390)), db=0)
            ps = r.pubsub(); await ps.subscribe("idx:live")
            for t, v in (await r.hgetall("idx:truth")).items():
                msg = json.loads(v); STATE[t.decode()] = msg
            while True:
                m = await ps.get_message(ignore_subscribe_messages=True, timeout=5.0)
                if m is None: continue
                msg = json.loads(m["data"]); t = msg["t"]
                STATE[t] = msg; SEQ["n"] = msg["seq"]
                for c in CLIENTS:
                    if c.tickers is None or t in c.tickers:
                        c.pending[t] = msg; c.wake.set()
        except Exception as e:
            print("READER_ERROR", type(e).__name__, e, flush=True); SEQ["errors"] = SEQ.get("errors", 0) + 1
            await asyncio.sleep(1)

@app.on_event("startup")
async def start(): asyncio.create_task(reader())

@app.get("/live")
async def live(request: Request, tickers: str = "ALL"):
    want = None if tickers == "ALL" else set(tickers.split(","))
    c = Client(want); CLIENTS.add(c)
    async def stream():
        try:
            snap = [v for k, v in STATE.items() if want is None or k in want]
            yield f"event: snapshot\ndata: {json.dumps(snap)}\n\n"
            started = time.monotonic()
            while time.monotonic() - started < float(os.environ.get("STREAM_S", 3600)):
                try: await asyncio.wait_for(c.wake.wait(), 15)
                except TimeoutError:
                    yield "event: ping\ndata: {}\n\n"; continue
                c.wake.clear(); batch = list(c.pending.values()); c.pending.clear()
                yield f"id: {batch[-1]['seq']}\nevent: bars\ndata: {json.dumps(batch)}\n\n"
        finally:
            CLIENTS.discard(c)
    return StreamingResponse(stream(), media_type="text/event-stream", headers={"Cache-Control": "no-store"})

@app.get("/poll")
async def poll(tickers: str = "ALL"):
    want = None if tickers == "ALL" else tickers.split(",")
    return JSONResponse([STATE[t] for t in (want or STATE) if t in STATE])

@app.get("/stats")
async def stats(): return {"clients": len(CLIENTS), "seq": SEQ["n"], "tickers": len(STATE), "reader_errors": SEQ.get("errors", 0)}
