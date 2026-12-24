# pattern-worker: what it promises edge-bff

EXEC-CHART-PATTERNS CP55 B (the user 2026-12-17: "B — Worker hanya untuk halaman Pattern Scan; I68 hanya di Terminal").
The routes, the result and the rows are `verification/pattern_scan/CONTRACT.md` section 2 (with its "As built" notes);
this file holds the rules of the service around them. A change here is a change of the contract: edge-bff
(`apps/edge-bff/app/pattern_scan.py`) and its tests change with it in the same commit.

## 1. The caller and the key

- edge-bff is the only caller, on the private network (`PATTERN_WORKER_URL`, `http://pattern-worker.railway.internal:8080`).
  Every route but `/health` and `/ready` needs `x-pattern-worker-key: $PATTERN_WORKER_KEY` (constant-time compare; else
  `401 UNAUTHORIZED`). No owner header: a scan is the market's, shared by every caller, never a person's.
- A body is at most `PATTERN_MAX_REQUEST_BYTES` (`413 REQUEST_TOO_LARGE`, field `body`); a body is read to its end before
  the answer, and the body of a caller without the key is dropped unread.
- Refusals are `{error: {code, field?, message?, details?}}`: the screener-worker's error module (`errors.ts`), its
  statuses (`422 INVALID_INPUT`, `400 TIMEFRAME_UNAVAILABLE`, `404 NOT_FOUND`, `424 DATA_*`, `503 SCREENER_NOT_READY` with
  `Retry-After`, `500 INTERNAL_ERROR` without its message). `SCREENER_NOT_READY` keeps the shared workers' code, so
  edge-bff's worker client reads it as it does for the screener-worker (`app/screener.py` `WorkerNotReady`).

## 2. The publication it answers from

- One publication at a time, the newest it loaded (the screener-worker's refresh rules, bars only: `price`, `actions`,
  `ref/tickers`, every ticker checked against its `/manifest`). A scan's key names its publication; a swap stops the older
  publication's scans and drops it at once (their keys `404 NOT_FOUND`, field `key`): no request is pinned to a version.
- Every result names the chart pattern engine's identity, `engine` (`version.ts` `CHART_PATTERNS_VERSION`, CP71 A: `cp-`
  and 16 hex, derived from the engine's files, never raised by hand); edge-bff stores the results by it and takes a result
  of another engine for stale (CP60 B). Each scan here is keyed by it and the profile's `configHash`.
- Every timeframe of a result carries `data_version` (`patterns.ts` `dataVersion`: the first 32 hex of sha256 of
  `<tf>|<price file sha256>|<intraday-{tf} file sha256, empty for 1D>`). edge-bff derives it from terminal-api's
  `/state` by the same rule; the vectors in `tests/server.test.ts` and edge-bff's `tests/test_pattern_scan.py` are the same.
- A publication whose daily files are the same advances (its `published_at` and its intraday files follow it): a 4h, 1h or
  15m file that changed is another data version and another scan; nothing is rebuilt.
- After a sleep (Railway puts it to sleep once its `/state` poll pauses, `PATTERN_IDLE_POLL_S`) or a restart, the first
  call finds no publication loaded: `503 SCREENER_NOT_READY` with `Retry-After` until it is (seconds to a minute).

## 3. What it never does

- No database credential, no write but its disk cache by sha256, no call but to terminal-api and presigned bucket URLs on
  `PATTERN_FILE_ORIGIN`.
- No Screener work: no route of the screener-worker (`/v1/run`, `/v1/catalog`, ...), no indicator pre-warmed, no broker
  day, no optional file. The screener-worker computes no pattern for the Pattern Scan page.
- No key, header, body or presigned URL in a log line.
