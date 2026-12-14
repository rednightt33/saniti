# Live-price fan-out benchmark (EXEC-IDX-REDIS-PILOT, 2026-12-10)

A prototype, not production code: how one Python process (FastAPI + uvicorn, one worker, as edge-bff) carries the live
15m bars from Redis to 1,000 browsers, and whether every browser ends with the same values as the source (1:1).

- `publisher.py RATE SECONDS BURST_EVERY`: an IDX-like feed over the 843 IDX stocks (skewed: liquid stocks update more),
  optionally every stock at once every BURST_EVERY s (like the 16:00 close). Each message carries a sequence number and
  its publish time; the newest state of each stock is also kept in the hash `idx:truth`.
- `gateway.py`: ONE Redis subscription per process, a snapshot first and then updates, per-client conflation (a slow
  client gets only the newest state of each stock), a ping every 15 s, `/poll` for the polling comparison. Its reader
  re-subscribes and reloads the snapshot from `idx:truth` after any error: in the first version a `pubsub.listen()`
  subscription vanished without an error once 100 clients were connected (numsub 0), and the clients got only pings.
- `clients.py N sse|poll SECONDS OUT SEED`: 70 % of clients watch one stock (a chart), 25 % a 20-stock watchlist, 5 % every
  stock; delivery latency = receive time minus publish time; at the end each client's values are compared with `idx:truth`.
- `run_bench.sh NAME MODE CLIENTS RATE BURST_EVERY SECONDS`: gateway on CPU 0, clients on CPUs 1-2, publisher and Redis on
  CPU 3 (`scan.json`: TradingView's IDX scanner list; Redis on port 6390).

Results 2026-12-10 (local container, no network between the parts; `results_2026-12-10.txt`):

| Run | Feed | Delivered | Latency p50 / p99 / max | Gateway CPU (one core) avg / max | Gateway RAM | Values equal to source |
| --- | --- | --- | --- | --- | --- | --- |
| A: 1,000 SSE clients, IDX-like | 50/s + all 843 stocks every 60 s, 120 s | 613,584 updates | 5 / 241 / 263 ms (the p99 is the burst) | 21 % / 36 % | 79 MB | 49,764 of 49,764 |
| B: 1,000 SSE clients, 10x stress | 500/s + bursts, 120 s | 4,698,086 updates | 11 / 103 / 216 ms | 52 % / 68 % | 79 MB | 49,764 of 49,764 |
| C: 1,000 clients polling every 1 s | 50/s, 60 s | 64,943 responses | response 1.6 / 12 / 34 ms (data on average 0.5 s older: the poll interval) | 43 % / 64 % | 48 MB | 37,315 of 37,315 |

0 errors in every run. Both sites answer over HTTP/2 (checked 2026-12-10), so the browsers' limit of 6 SSE connections
per site (HTTP/1) does not apply.
