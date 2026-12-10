# Screener intraday frame: memory measured (EXEC-MULTI-TIMEFRAME F3, 2026-12-07)

The F3 plan in EXEC.md says "Memori (diukur dulu, angka disetujui sebelum dibangun penuh)": the frame's memory is
measured first, and the user approves the numbers before the worker is wired in full. This file holds that measurement.
The user's answer is register entry UD177 (EXEC.md, EXEC-MU-ACCOUNTS "Pending decisions").

## Method

- Script: `measure.ts` in this folder. Run it from the repository root:
  `node --experimental-strip-types --no-warnings=ExperimentalWarning --expose-gc --import ./apps/backtest-worker/loader/register.mjs verification/screener/intraday_memory/measure.ts <tf> 845 1500`.
- Data: a synthetic `intraday-{tf}` file shaped as `publisher.py intraday_xsection_doc` writes it.
  - 845 stocks plus IHSG: the dev publication of 2026-11-01 had 845 tickers, of which 840 had intraday files
    (`verification/intraday_publish/pub_full.log`).
  - 1,500 bars each, the publisher's `INTRADAY_XSECTION_BARS`. Every ticker is full, so this is the upper bound.
  - Prices: a random walk with IDX tick sizes. Volumes: whole lots.
- Code: the worker's own path, each step in a worker thread under `SCREENER_THREAD_HEAP_MB` 512:
  - `decodeColumnar` (as the refresh decodes), then `src/intraday.ts buildFrame`, on the builder thread;
  - `FrameView`, then four series per stock through `metrics.ts series` (RSI 14, SMA 20, EMA 200, MACD), on a
    compute thread.
  - A view is held until the request ends, as the planner holds survivors; the Calc is released after each stock.
- Machine: the build sandbox (Node 22.23), not the Railway service.
- The real file is measured in F5, after the publisher deploy, with the user's confirmation.

## Results (each timeframe holds the same 1,269,000 bars at this window)

| Measure | 5m | 15m | 1h | 4h | Limit or reference |
|---|---|---|---|---|---|
| file, gzip bytes | 6,239,745 | 6,241,914 | 6,241,284 | 6,242,055 | `SCREENER_MAX_FILE_BYTES` 24,000,000 |
| file, inflated bytes | 60,086,754 | 60,086,755 | 60,086,753 | 60,086,752 | `SCREENER_MAX_INFLATED_BYTES` 150,000,000 |
| builder: decode | 647 ms | 661-784 ms | 688 ms | 732 ms | |
| builder: build | 1,007 ms | 1,036-1,139 ms | 1,040 ms | 1,121 ms | |
| builder: heap peak (sampled) | 310 MB | 250-315 MB | 310 MB | 254 MB | thread heap 512 MB; the daily build stayed at or under 354 MB (README) |
| builder: heap after the build | 8.6 MB | 8.9 MB | 8.6 MB | 8.6 MB | nothing kept on the builder's heap |
| frame, shared buffers (one per replica) | 53.3 MB | 53.3 MB | 53.3 MB | 53.3 MB | 44 bytes a bar |
| compute thread: during a whole-market request | +60 MB (peak +74) | +60 MB | +60 MB | +60 MB | freed when the request ends |
| compute thread: kept after the request | +11 MB | +11 MB | +11 MB | +11 MB | stock dates and IHSG, for the frame's life |
| series tails in the thread's LRU | 3.6 MB | 3.6 MB | 3.6 MB | 3.6 MB | inside `SCREENER_CACHE_BYTES`, not added |
| four series, whole market, one thread | 511 ms | 567-590 ms | 547 ms | 485 ms | the same request from the LRU: 6 ms |

## What this means for one replica (K = 2 compute threads)

- Baseline: the README measured 1.81 GB with both caches full (512 MiB) and the previous snapshot in its grace. The
  replica limit is 2.75 GB, set as 1.5 × that peak (`apps/screener-worker/README.md:230`).
- Each frame adds:
  - 53 MB of shared bars;
  - 22 MB kept by the two compute threads (11 MB each);
  - up to 120 MB while a whole-market request reads it (60 MB on each thread, freed after the request).
- The series cache adds nothing: a frame writes into the thread's one LRU (`FrameView.cache`). Its entries are never
  pinned, so the LRU evicts them first.
- The builder adds nothing at its peak if frame builds wait behind the daily build on the one builder thread (310 MB
  against the daily build's 354 MB). At a publication change, the old frame stays until its last request ends, as the
  daily snapshot does: +53 MB for each frame in use at that moment.

| Frames held at once | Shared + kept | Requests in flight (worst) | Estimated peak | Margin to 2.75 GB |
|---|---|---|---|---|
| 1 | 0.08 GB | 0.12 GB | about 2.0 GB | 1.37 × |
| 2 | 0.15 GB | 0.24 GB (a request reading two frames) | about 2.2 GB | 1.25 × |
| 4 | 0.30 GB | 0.24 GB | about 2.35 GB | 1.17 × |

Every row sits below the 1.5 × rule the limit was set by. None reaches the limit.
