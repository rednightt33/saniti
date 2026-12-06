# Research Compute Worker & Chart Pattern Engine — Architecture Handoff

**Status:** PROPOSED ARCHITECTURE — belum diaudit terhadap backend aktual  
**Tanggal:** 6 Desember 2026  
**Tujuan:** handoff kepada AI engineering agent yang memiliki akses ke repository, Railway, PostgreSQL, object storage, CI, dan dokumentasi internal.

> **MANDATORY FIRST STEP: INSPECT BEFORE IMPLEMENTING.** Dokumen ini disusun dari diskusi arsitektur, catatan pemilik sistem, screenshot nama tabel, dan dokumentasi publik. Penyusunnya belum menginspeksi backend, schema database, deployment, bucket, kode frontend, ataupun CI aktual. Jangan memperlakukan proposal sebagai deskripsi implementasi existing. Lakukan architecture audit dan contrast analysis terlebih dahulu. Apabila ditemukan kontradiksi, jangan mengubah backend agar sekadar sesuai dokumen ini; rekonsiliasi proposal dengan bukti aktual dan eskalasikan perubahan keputusan material kepada pemilik sistem.

## 1. Mandat untuk AI penerima handoff

Jalankan pekerjaan dalam dua tahap yang dipisahkan secara eksplisit.

**Tahap A — Read-only discovery, audit, dan reconciliation.** Inspeksi source aktual, telusuri data lineage dan execution flow, susun current architecture, bandingkan dengan proposal, kemudian hasilkan revised target architecture, daftar gap, risiko, dependency, dan implementation plan. Jangan melakukan deployment, provisioning berbayar, perubahan schema, upload hasil, perubahan permission, atau modifikasi production dalam tahap ini. Jangan menganggap dokumen ini sebagai approval deployment.

**Tahap B — Implementation setelah review/approval pemilik sistem.** Implementasikan desain hasil rekonsiliasi secara bertahap di lingkungan yang sesuai dengan release policy existing. Reuse komponen yang terbukti kompatibel. Jangan membuat service, database, endpoint, registry, atau pipeline duplikat jika existing component sudah memenuhi kebutuhan. Jangan melewati CI, akses kontrol, maupun beta-to-live gate.

### Evidence protocol

- **VERIFIED FACT:** ditemukan langsung pada code, file, database schema/query, storage manifest, Railway deployment, CI, atau dokumentasi primer; lampirkan lokasi bukti (repo/path/line/commit, service/environment, schema/table/column, object key, atau URL). Jangan menampilkan credentials atau secrets.
- **USER-REPORTED:** informasi dari pemilik sistem; belum diverifikasi independen.
- **OBSERVED:** informasi yang tampak pada screenshot, tidak membuktikan schema/isi/runtime.
- **INFERENCE:** kesimpulan logis dari fakta yang disebutkan; jelaskan dasar inferensi.
- **PROPOSED:** keputusan atau rancangan yang belum diimplementasikan/tervalidasi. Nama komponen dan field usulan bukan kontrak existing.
- **UNKNOWN / BLOCKED:** belum dapat diverifikasi atau tidak ditemukan pada source yang diperiksa; sebutkan inspeksi selanjutnya.

Jika akses tidak tersedia, jangan mengganti hasil inspeksi dengan asumsi. Laporkan batas akses dan kerjakan bagian yang dapat dibuktikan. Jangan membuat data contoh, fake benchmark, atau mengklaim test lulus tanpa menjalankannya. Gunakan OHLCV aktual untuk validasi; jika membutuhkan fixture sintetis, minta persetujuan terpisah dan jangan perlakukan sebagai bukti empiris.

## 2. Executive decision record

| Area | Keputusan desain / status |
|---|---|
| Objective | Automatic detection, target projection, screener, historical backtest |
| Reference | TradingView All Chart Patterns sebagai functional benchmark, bukan exact clone atau ground truth |
| Computation | Shared TypeScript library; proposed Node.js runtime untuk server |
| Terminal | Browser menghitung pattern dari OHLCV yang sudah dimuat; jangan menambah fetch OHLC khusus engine jika input existing memadai |
| Backend | Satu dedicated Research Compute Worker sebagai proposed Railway service untuk chart pattern, screener, backtest; audit reuse existing compute service terlebih dahulu |
| Research input | Dedicated Research Data Storage yang terpisah dari `terminal-display`; OHLCV + supporting metadata |
| Research output | Research Results Storage terpisah; persistent pattern results/events dan screener/backtest artifacts |
| PostgreSQL | Tetap source of truth data harga; tidak menjadi jalur retrieval OHLCV untuk setiap research job |
| Job control | Reuse existing orchestration/queue; jika tidak tersedia, proposed metadata/queue pada operational PostgreSQL, subject to audit |
| Timeframe | 15m, 1h, 4h, 1D; tidak menghitung chart pattern 5m |
| Execution | Initial historical scan, event-driven incremental update setelah finalized data publish; custom screener/backtest on demand |
| Technical indicators | Hitung dari OHLCV melalui shared formulas; tidak menyalin seluruh precomputed technical indicators ke research input |
| Memory | Bounded temporary feature reuse, batch processing, memory-aware concurrency; bukan persistent unbounded cache |
| Configuration | Versioned, configurable pivot/search/validation/target rules; default profile dan custom profiles |
| Causality | Sinyal pada tanggal/waktu konfirmasi, bukan awal pattern; CI wajib mendeteksi look-ahead |
| Release | `lab` → beta → live sesuai `INDICATOR_BETA_TO_LIVE.md` setelah inspeksi; shared service tidak boleh membocorkan lab ke live |
| New PG / Redis | Tidak diusulkan sebagai default; hanya jika audit dan benchmark membuktikan kebutuhan |

Keputusan storage terbaru **menggantikan** usulan awal menggunakan `terminal-display` langsung sebagai input compute. Dua bucket research (input dan results) adalah pemisahan yang diinginkan, bukan bukti bahwa keduanya sudah ada. Nama final, akses, format dan deployment mengikuti hasil audit.

## 3. Current architecture — known evidence and gaps

### 3.1 USER-REPORTED

- Data raw tersedia di PostgreSQL, dipublikasikan melalui existing API/data pipeline ke object storage. Frontend mengonsumsi data dari storage, tidak langsung mengakses PostgreSQL.
- `terminal-display` adalah storage display-ready untuk frontend. Akses consumer sebelumnya diposisikan read-only.
- Terdapat 20 candlestick patterns dalam `candle-registry.json` dan `candles.ts`, dihitung on demand. Belum ada persistent signal inventory. Chart pattern seperti H&S, triangle, wedge belum ada. Precompute dan persist chart-pattern events akan menjadi pola arsitektur baru.
- Perhitungan harus konsisten antara Terminal/browser, Screener, Backtest. Jangan mengimplementasikan algoritma kedua dalam Python yang menyebabkan formula drift.
- Sinyal chart pattern harus jatuh pada confirmation date, bukan pattern start date. User menyebut CI gate dapat gagal apabila terjadi look-ahead; gate aktual harus diperiksa.
- Indikator baru masuk sebagai `lab`, tampil di beta, lalu dipromosikan sesuai `INDICATOR_BETA_TO_LIVE.md`. Service shared melayani beta/live; implementasi isolasi dan version routing harus diperiksa.
- Konteks diskusi sebelumnya menyebut raw dan operational PostgreSQL, shared TypeScript indicator library, Lightweight Charts, BFF/API dan rencana backtest worker. Topologi dan keberadaan komponen runtime tersebut belum diverifikasi.

### 3.2 OBSERVED — screenshot tabel

Nama yang terbaca persis:

| Nama tabel | Catatan |
|---|---|
| `price_stock_idx_intraday` | User menyatakan price data intraday digabungkan ke satu tabel. Kolom interval, granularitas, dan row coverage belum diketahui. |
| `Price_Stock_Indonesia_IDX` | Kandidat source daily; mapping dan schema perlu dikonfirmasi. |
| `Feature_04_Technical_Indicator` | Nama terlihat; isi belum diperiksa. |
| `Feature_04_Technical_Indicator_INDEX` | Nama terlihat; isi belum diperiksa. |
| `Feature_04_Technical_Indicator_Intraday` | Nama terlihat; isi dan interval belum diperiksa. |
| `Feature_04_Technical_Indicator_Intraday_15m` | Nama terlihat; isi belum diperiksa. |
| `Feature_04_Technical_Indicator_Intraday_1h` | Nama terlihat; isi belum diperiksa. |
| `Feature_04_Technical_Indicator_Intraday_4h` | Nama terlihat; isi belum diperiksa. |

Jangan menyimpulkan bahwa tabel feature adalah source OHLCV atau bahwa 15m/1h/4h sudah tersedia dalam price table hanya karena nama feature table ada. Jangan menamai kolom SQL, schema, endpoint, maupun table lain tanpa inspeksi. Jangan menghapus atau mengubah tabel technical indicator existing.

## 4. Mandatory architecture audit & contradiction analysis

Inspeksi secara read-only, dengan query agregat/terbatas; hindari full scans yang membebani production. Telusuri repository dan dokumen terlebih dahulu, lalu cocokkan dengan deployed runtime.

| Audit domain | Bukti yang harus dicari |
|---|---|
| Repo topology | Repo/branch/commit, package manager, build scripts, monorepo/package boundaries, shared TS library, indicator registry, formula implementations, existing screener/backtest |
| Release & CI | `candle-registry.json`, `candles.ts`, `INDICATOR_BETA_TO_LIVE.md`, lab visibility, CI workflows, anti-look-ahead tests, deployment mapping beta/live |
| Railway | Project/environments, service inventory, runtime/start command, jobs/cron, CPU/RAM limits, actual utilization, worker/queue existing, dependency graph, deployment/restart behavior |
| PostgreSQL | Database/schema ownership, exact DDL, types, indexes/partitioning, unique keys, timestamp/timeframe semantics, min/max timestamps, counts, missing/duplicate data, update/correction semantics |
| Data publishing | Source-to-storage lineage, API/publisher code, job cadence, completion trigger, versioning, atomic publish behavior, retry and failure handling |
| Object storage | Actual provider/buckets, permissions (without exposing secrets), object formats and sizes, prefixes, retention, manifest, historical coverage, bulk retrieval, transfer costs |
| Timeframes | Intraday aggregation source, finalized candles, exchange calendar/timezone, session break, 4h boundary and partial session rules; parity with existing charts |
| Frontend/API | OHLC loader, chart adapter, indicator manager, BFF, authorization, result retrieval paths, symbol mapping, consumer contracts |
| Screener/backtest | Existing execution model, job status, strategy contracts, time alignment, fees/slippage, history requirements, data/source versioning |
| Monitoring | Logs, metrics, job observability, error budget, service resource measurements, data freshness |

### Required audit deliverables

1. Current architecture diagram and data lineage, every box classified as verified/user-reported/unknown.
2. Evidence inventory with exact source locations and inspection limits.
3. Contrast matrix, one row per material proposal: **requirement | current verified state | evidence | proposed state | compatible/gap/contradiction/unknown | impact | reconciliation recommendation | approval required**.
4. Explicit analysis of conflicts: existing service vs proposed new worker, storage provider/permissions, shared TS compatibility, real schema/timeframe, signal persistence novelty, release/version isolation, job orchestration, and look-ahead CI.
5. Revised target architecture with minimal required changes, retained components, dependencies, migration/rollback plan, cost/resource implications based on measurements where available.
6. Proposed implementation sequence and test/acceptance criteria. Surface all blockers and decisions requiring owner approval; do not proceed past review gate until authorized.

**Resolution policy:** actual inspected architecture wins as description of current state; owner-approved requirements define target intent. Neither overrides security/CI constraints. If they cannot both be satisfied, explain alternatives and ask for a decision rather than silently discarding a requirement. Unknown is not contradiction. Existing architecture is not automatically optimal; propose changes only with concrete evidence and rationale.

## 5. Target architecture — PROPOSED

```mermaid
flowchart TD
    PG[Existing PostgreSQL] --> PUB[Existing API / data publishing pipeline]
    PUB --> TD[Existing terminal-display]
    TD --> TC[Terminal browser: shared TypeScript pattern engine]
    PUB --> RD[Dedicated Research Data Storage: OHLCV + metadata]
    RD -->|Finalized dataset / read-only| RC[Research Compute Worker: Railway]
    API[Existing API / BFF if compatible] --> JOB[Job control / queue]
    JOB --> RC
    RC -->|Publish validated results| RR[Research Results Storage]
    RR --> UI[Frontend Screener / Backtest via authorized delivery]
    RC --> JOB
```

### Responsibility boundaries

- **PostgreSQL:** source of truth, publishing source; avoid per-user/repetitive OHLC queries from compute. Existing operational PG may host job metadata/queue only if verified compatible.
- **Publishing pipeline:** prepare and validate OHLCV, publish dataset and manifest, signal completion. No consumer access to raw DB. Preserve existing `terminal-display` contract.
- **Research Data Storage:** dedicated immutable/versioned research snapshots or partitions; publisher writes, engine reads. Not a computation service.
- **Research Compute Worker:** one proposed Railway deployment, containing reusable TS modules: Chart Pattern Engine, Technical Indicator Engine, Screener Engine, Backtest Engine, job coordination, result publisher. These are logical modules, not separate services. If compatible existing compute is found, contrast reuse versus isolation before provisioning.
- **Research Results Storage:** computed pattern inventory/events, precomputed screener snapshots, private research/backtest results. Writer restricted to authorized publisher/worker; frontend read through existing authorized mechanism. Never expose write credentials to browser.
- **Terminal:** shared TS algorithms run client-side on OHLCV already loaded for chart. Backend defaults and browser results match with identical input/config/version. Visualization is separate from detection. Do not redesign frontend delivery unless audit proves necessary.
- **Job control:** asynchronous requests, status, queue, retry/cancel and concurrency coordination. Reuse existing infrastructure. No new database instance by default.

## 6. Research input dataset and publishing contract — PROPOSED

### 6.1 Scope

Transfer OHLCV and supporting metadata only. Do not depend on the `Feature_04_*` precomputed tables for pattern geometry. Compute derived features on demand in shared TS. Preserve existing indicators and candlestick behavior unchanged.

| Logical data | Requirement |
|---|---|
| Symbol / instrument identity | Stable mapping to existing instrument registry; ticker changes handled |
| Timestamp | Unambiguous bar open/close semantics, canonical timezone, ordering |
| Open, High, Low, Close | Mandatory; finite numeric prices; consistent basis |
| Volume | Include when available; explicit unit (lots/shares/etc.); missing is not zero |
| Timeframe | 15m, 1h, 4h, 1D only for V1 compute |
| Finalized status | Only completed candles eligible for confirmed detection and default scanning |
| Dataset metadata | Version/snapshot, source lineage, cutoff, coverage, schema version, checksum/identity, price adjustment basis |
| Market context | Trading calendar/session, historical universe membership, corporate action treatment; source if available, otherwise record gap |

These are logical fields, not asserted SQL/JSON schema. Resolve exact types, names, nullability, format and partition strategy after inspection.

### 6.2 Data validation

Validate chronology, unique identity, finite numeric values, high >= max(open, close, low), low <= min(open, close, high), valid volume, timeframe/session alignment, gaps vs trading calendar, completeness, consistent price basis and corporate action discontinuities. Distinguish missing, suspended/non-trading, and genuine zero volume. Do not silently forward-fill OHLC or infer missing candles. Quarantine invalid partitions, surface errors, preserve last-known-good snapshot with freshness indication.

### 6.3 Timeframe preparation

Use existing finalized 15m/1h/4h/daily OHLCV if verified. If base data requires resampling, reuse existing session-aware aggregation code or propose a single canonical implementation. Match chart semantics (exchange timezone, opening boundary, session breaks, shortened sessions, partial 4h bars). OHLC aggregation: first open, max high, min low, last close, sum volume only when complete and consistent. Do not assume the base interval or use naive wall-clock buckets. No chart-pattern compute on 5m; base 5m data may be used by publisher for aggregation only if required and validated.

### 6.4 Storage layout and publish protocol

Choose file format/partitioning from actual data volume and workload. Evaluate per-symbol/timeframe partition vs bulk partitions and columnar format if justified; no mandatory Parquet/JSON conversion before evidence. Benchmark retrieval for single-symbol, all-universe latest window, and long history. Keep enough history for configured lookback, warmup, active lifecycle, and backtest. Use a pinned snapshot identity for each job. Publish objects first, validate integrity, then atomically expose a manifest/ready marker or equivalent existing mechanism. Trigger only after successful publish; never on partially uploaded files. Corrections must identify affected ranges. Retain immutable references or other reproducible revision mechanism for research results according to approved retention policy.

## 7. Primary benchmark evidence

Public documentation reviewed for this handoff (6 December 2026):

- [TradingView All Chart Patterns](https://www.tradingview.com/support/solutions/43000706927-all-chart-patterns/): lists 16 patterns, configurable visibility and emerging pattern mode; individual indicator defaults are inherited.
- [Auto chart patterns](https://www.tradingview.com/support/solutions/43000690464-auto-chart-patterns-on-tradingview/): describes 600-point search scope.
- [Double Bottom](https://www.tradingview.com/support/solutions/43000690659-chart-pattern-double-bottom/): 5/5 pivots, depth similarity, neckline close confirmation, outcome and overlap rules, emerging second bottom.
- [Triangle](https://www.tradingview.com/support/solutions/43000653217-chart-pattern-triangle/): 5/5 pivots, converging boundaries, close-based breakout, direction-dependent targets, containment and point deviation.
- [Bullish Flag](https://www.tradingview.com/support/solutions/43000653209-chart-pattern-bullish-flag/): flagpole/channel structure, 5/5 pivots, rollback/deviation, close-based breakout and measured move.
- [Bullish Pennant](https://www.tradingview.com/support/solutions/43000653215-chart-pattern-bullish-pennant/): flagpole and converging consolidation structure.
- [How to read chart patterns](https://www.tradingview.com/support/solutions/43000759289-how-to-read-chart-patterns/): general volume context; not evidence that automated detector uses volume.
- [TradingView repainting](https://www.tradingview.com/pine-script-docs/concepts/repainting/): pivot confirmed later than geometric pivot date; historical plotting can be misleading.
- [TradingView strategies](https://www.tradingview.com/pine-script-docs/concepts/strategies/): execution and intrabar broker-emulator assumptions.
- [TradingView combined pattern alerts limitation](https://www.tradingview.com/blog/en/updated-chart-patterns-alerts-visibility-new-indicator-40555/): combined indicator lacks alerts; individual pattern indicators support alerts; Elliott Wave separate.
- [Node.js worker threads](https://nodejs.org/api/worker_threads.html): CPU-intensive computation and reusable thread pool considerations.

**Benchmark limitations:** proprietary source, exact thresholds, search/pruning, scoring and complete target anchors are not known. No direct TradingView chart replay comparison or empirical accuracy benchmark was executed. Before implementation of each detector, follow its individual official documentation linked from All Chart Patterns, extract rules and mark any unsupported formula or threshold as PROPOSED. Do not claim identical outputs or use undocumented numerical thresholds as verified defaults.

## 8. Chart Pattern Engine — detailed functional design (PROPOSED)

### 8.1 Shared library design

Pure TypeScript computation modules with deterministic inputs/outputs; avoid database/storage/network/UI dependencies inside the mathematical core. Browser and server import the same implementation and pinned version. Node.js-specific data loading, `worker_threads`, job orchestration and publishing live outside the shared core. Do not introduce independent Python detector. Inspect current indicator interfaces and naming before adding files.

Logical internal modules:

1. OHLCV normalization and validation adapter.
2. Market structure: pivots, swings, prominence, trend and volatility.
3. Candidate search across configured scales/windows.
4. Pattern detectors and geometric validation.
5. Target, breakout and invalidation projection.
6. Quality scoring, identity, deduplication and overlap classification.
7. Lifecycle and event tracking (causal).
8. Screener/backtest integration and chart geometry contract.

### 8.2 Pivot, swing and candidate search

- Baseline: configurable left/right pivot window. TradingView documents 5/5 in several individual detectors; not proof of universal implementation. High/low extremes evaluated over left/right windows. Define equal-price ties, same-bar high/low, consecutive same-type pivots and plateau policy explicitly.
- Confirmed pivot at bar i is only knowable after right-window bars close. Store pivot occurrence and confirmation separately. Provisional pivots may be exposed as emerging, never retroactively treated as confirmed signals.
- Multi-scale detection: configurable profiles for short/medium/long swings; discussed initial experimental strengths 3/3, 5/5, 10/10, 20/20 (not optimized). Baseline 600 bars may be benchmark profile; configurable historical lookback, duration and warmup.
- Proposed hybrid: local extrema plus minimum swing significance normalized by ATR or percentage. Optional alternate swing methods must use causal confirmation. Do not assume ATR normalization is a TradingView internal rule.
- Candidate search on alternating pivot structure, with bounded non-consecutive pivot search, sliding windows, per-family duration bounds, pruning invalid sequences early, candidate budget. Preserve nested and overlapping distinct patterns. Do not brute-force every OHLC combination.
- No guarantee of detecting every visually conceivable pattern. Coverage means all 16 supported types and all valid candidates within explicitly defined search constraints. Expose search truncation or budget exhaustion instead of silently claiming exhaustive coverage.

### 8.3 Feature computation

Core features: pivot high/low, swing structure, HH/HL/LH/LL, amplitude/duration, trendline geometry, range, retracement, regression/line-fit where needed, ATR/ATR%. Optional enhancement: RVOL, volume moving average/contraction, EMA/SMA, ADX, Bollinger bandwidth. RSI/MACD/SMI/WaveTrend and other existing indicators are strategy-specific, not mandatory geometric dependencies. Reuse verified shared implementations when available. Do not duplicate formula or silently change smoothing/warmup.

### 8.4 Pattern coverage and target methodology

The 16 names are verified from TradingView. The following matrix is a **proposed implementation outline**, not a complete verified per-pattern spec. Before coding, produce a detector rule sheet for every row: primary URL, exact pivot topology, candidate enumeration, trend prerequisites, tolerances/normalization, emerging state, breakout, target anchor/height, invalidation, overlap/identity, and causal confirmation. Explicitly mark deviations from benchmark.

| Pattern | Structural search / validation | Direction | Proposed measured move basis |
|---|---|---|---|
| Double Top | H-L-H, similar peak heights, prior trend, neckline | Down | Peak-to-neckline height |
| Double Bottom | L-H-L, similar trough depths, prior trend | Up | Neckline-to-bottom depth |
| Triple Top | H-L-H-L-H, aligned highs, neckline validation | Down | Top-to-neckline height |
| Triple Bottom | L-H-L-H-L, aligned lows, neckline validation | Up | Neckline-to-bottom depth |
| Head and Shoulders | H-L-H-L-H, middle head prominent, shoulder balance, sloped neckline allowed by configured rules | Down | Head-to-neckline vertical distance |
| Inverse Head and Shoulders | Mirror structure | Up | Neckline-to-head distance |
| Bullish Flag | Upward flagpole, bounded parallel correction, max rollback | Up | Flagpole height |
| Bearish Flag | Downward flagpole, mirrored correction | Down | Flagpole height |
| Bullish Pennant | Upward pole, converging consolidation | Up | Flagpole height |
| Bearish Pennant | Downward pole, converging consolidation | Down | Flagpole height |
| Rising Wedge | Upward converging boundaries, validated slope/touches | Down under baseline rules | Wedge base height; verify exact anchor |
| Falling Wedge | Downward converging boundaries | Up under baseline rules | Wedge base height; verify exact anchor |
| Triangle | Converging boundaries, containment, optional subtype (ascending/descending/symmetrical) | Both before breakout | Triangle base height |
| Rectangle | Near-horizontal parallel boundaries, repeated touches | Both before breakout | Rectangle height |
| Cup and Handle | Cup curvature, rim alignment, shallow handle, duration/depth | Up | Cup depth |
| Inverted Cup and Handle | Mirrored cup and handle | Down | Inverted cup height |

These height definitions require individual-document verification and explicit decisions about projection anchors. In particular, sloping necklines, target height at different time coordinates, and wedge geometry must not share an incorrect generic formula. Elliott Wave is out of V1 scope. Triangle subtypes are proposed extensions, not additional verified All Chart Patterns entries.

### 8.5 Geometry and validation

Apply hard validity gates before optional scoring. Define all denominators, units, signs, tolerances, window boundaries, invalid cases, and deterministic tie-breaks in the rule sheets. Proposed reusable measures:

- Normalized extremum difference: `abs(P1-P2) / patternHeight` (guard zero height; denominator can be pattern-specific).
- Line fit: `line(t)=m*t+b`; normalized residual `abs(pivotPrice-line(t))/normalizer`. Triangle benchmark specifically normalizes a deviation by boundary separation at the relevant bar; don't replace this silently with a global height.
- Convergence: `1 - widthEnd/widthStart`, requiring positive widths and valid intersection timing.
- Volatility significance: `patternHeight / ATR` with valid ATR and causal warmup.
- Retracement: `correctionDepth / poleHeight`.
- Validate trend context, temporal duration, touch count, symmetry, line slope, containment, compression, prior impulse, and pattern-specific invalidation. For cup curvature, choose and validate method against actual reference charts; don't invent optimal thresholds.

### 8.6 Target intelligence

Unified proposed measured-move representation: `T = B + d * k * M`, where B is the detector-specific breakout projection anchor, d is +1/-1, M is positive measured height, k is configurable multiplier (baseline 1 is proposed, not calibrated). Direction-neutral patterns may expose both conditional targets before breakout. Freeze confirmed geometry, target, invalidation and signal reference at confirmation; subsequent changes are new versioned events, not rewrites. Reject/flag invalid targets (non-finite, non-positive under price-domain rules, wrong direction). Store projected target as research estimate, never as guaranteed outcome.

Output metrics: target price, breakout level, invalidation, signed direction-adjusted remaining target move `d*(T-C)/C`, projected move from breakout `d*(T-B)/B`, distance to breakout (clearly signed/normalized), reward/risk using explicitly defined executable entry and valid risk distance, target progress, pattern duration, bars since confirmation/breakout. Specify percent conversion. Do not equate geometric target with realized return or probability. For emerging patterns, target and breakout levels are provisional.

### 8.7 Quality, deduplication and multiple patterns

Separate geometric quality from potential move and empirical probability. Proposed dimension scores: geometry, symmetry where applicable, containment, trend context, volatility significance, breakout quality (only when knowable). Normalize applicable dimensions; weights calibrated on historical labeled evidence and versioned. Do not invent weights/accuracy. No future outcome used as score input. For identical geometry from multiple scales, deterministic deduplication and stable identity. Preserve distinct nested/overlapping patterns, including opposing directions. Display selection is independent of research inventory. Confluence is descriptive, not independent evidence or probability multiplication. Target probability remains unavailable until validated out-of-sample with adequate samples.

## 9. Configuration architecture — PROPOSED

Versioned validated configuration, preferably aligned to existing TS registry conventions; not hardcoded detector thresholds. Proposed JSON-compatible config groups (names are logical; not existing API contracts):

| Group | Adjustable parameters |
|---|---|
| Pivot & swing | Method, left/right bars, scale list, min swing ATR/% prominence, tie handling |
| Search | Lookback, min/max duration, nested/overlap, non-consecutive pivot budget, emerging mode, max candidates |
| Per pattern | Extremum tolerances, symmetry, head prominence, slope, touches, rollback, pole height, convergence, curvature, rim/handle ratios |
| Breakout & target | Close confirmation default, optional buffer/confirmation bars, optional volume condition, multiplier, invalidation and expiry policy |
| Quality | Applicable feature definitions, thresholds, weights; separate from empirical outcome metrics |
| Execution | Batch/concurrency/memory/candidate limits, timeout, retry policy; server-side bounds, not untrusted arbitrary user settings |
| Timeframe | Independent profiles for 15m, 1h, 4h, 1D |
| Visualization (separate) | Show emerging/active/reached/failed, target/invalidations, pivots, max visible, quality filter |

Default production/beta profiles are versioned and precomputed after dataset publish; user custom config executes on demand. Canonicalize config and derive stable hash, include engine version and dataset version in result identity. Display-only filters must not trigger recomputation. Restrict custom configs to authorized supported algorithms and safe parameter limits. Changing a numerical setting requires recomputation for that configuration, not redeploying mathematical core; adding a new method requires code/test/release. Use same formula/config in browser and backend; parity conditional on identical data, warmup, cutoff, and versions. Parameter calibration and optimization are later-phase work using held-out data.

## 10. Causal lifecycle and persistent results

Proposed logical lifecycle: Emerging → Structure Validated / Awaiting Breakout → Breakout Confirmed → Reached / Failed / Expired / Ambiguous. Pre-breakout invalidation/expiry possible. Direction-neutral pattern can await either side. State/event names and mapping to existing registry must be approved. Distinguish a detected structure from a tradable breakout.

Maintain append-only/versioned events, including newly detected, provisional revision, structural confirmation, breakout confirmation, invalidation, target hit, expiry and ambiguous outcome. Store geometric start/end and pivot timestamps separately from first knowledge time, structural confirmation, breakout, and event/availability time. Historical events must not be created at the geometric start retroactively. If breakout appears before the last required pivot becomes confirmable, do not backdate a tradable signal; explicitly define detection/eligibility at the first causal time or reject under chosen rule. Preserve original event and dataset versions on data corrections.

Evaluate target/invalidation from eligible post-confirmation bars; same-bar ordering (including breakout bar) may be unknown from OHLCV. Mark ambiguous or use a documented conservative execution policy, not optimistic inference. If a pattern remains active beyond the detection search window, keep sufficient lifecycle state to update it. Never drop active patterns merely because original pivots aged out of lookback.

### Logical result contract (all PROPOSED)

| Category | Fields to resolve in contract review |
|---|---|
| Identity | Pattern ID, symbol, timeframe, pattern family/subtype, direction, scale, config hash, engine version, dataset version |
| Timing | Pattern start/end, pivot confirmations, first detected, structure confirmed, breakout confirmed, event time, data cutoff, target/invalidation hit times |
| Price | Reference current price/as-of, breakout boundary, target(s), invalidation, measured height, projected move, reward/risk, progress |
| Geometry | Ordered anchor times/prices, line/boundary definitions, projected target, provisional/confirmed flag |
| Quality/outcome | Validation flags, quality dimensions, score if defined, status, failure/expiry reason, search completeness, empirical probability only if validated |
| Provenance | Input snapshot, config, algorithm version, generation timestamp, job identity, release channel |

One row per distinct validated pattern, not one per ticker. Separate current inventory from event history and user-specific screener/backtest artifacts. Keep rejected candidates only in bounded diagnostic mode unless evidence justifies persistence. Use result manifest or equivalent existing publication contract; consumer sees only completed coherent snapshot. Research Data Storage is immutable input, Research Results Storage is derived output; do not overwrite source OHLCV from compute.

## 11. Event-driven execution, jobs and resource controls

### 11.1 Trigger modes

| Trigger | Action |
|---|---|
| Initial deployment / profile initialization | Full historical causal scan and initialize active inventory/checkpoints |
| Finalized 15m publication | Update affected symbols for 15m only |
| Finalized 1h publication | Update affected symbols for 1h only |
| Finalized 4h publication | Update affected symbols for 4h only |
| Finalized 1D publication | Update affected symbols for 1D only |
| 5m data arrival | No chart-pattern compute |
| Correction/backfill | Recompute affected history, invalidating dependent features/state as necessary; publish versioned results |
| Engine/config change | Rebuild affected profile with explicit version; don't mix old/new signals |
| Custom screen/backtest request | On-demand job pinned to dataset/config/version |
| No change | No scheduled recomputation of identical input |

Publisher completion is the preferred trigger; actual mechanism (existing orchestration, durable queue, event, scheduled manifest check) must be verified. Do not assume storage native event notifications. Handle duplicate/missing/out-of-order events, replay missed datasets, watermark/checkpoint, retries, idempotent publication keyed by input/config/engine, and recovery after interruption. Incremental does not mean reading only one candle: load sufficient history/warmup or checkpoint state, compare against full causal replay, fallback to broader recompute when correctness requires. Corrections may affect all subsequent causal events, not merely the corrected bar. Checkpoint and result publication must be recoverably consistent; advance checkpoint only after committed results or use equivalent transactional recovery.

### 11.2 Research Compute Worker performance

- Proposed Node.js/TS execution with reusable `worker_threads` pool for CPU-intensive work if profiling justifies; I/O asynchronously outside computational pool. One Railway deployment initially, not one service per symbol/timeframe/pattern.
- Process bounded symbol/timeframe batches; fetch only required partitions. Do not load entire IDX history into RAM by default. Release references and temporary features when no longer needed; GC/RSS may not drop immediately.
- Chart Pattern Engine internally reuses common pivot/ATR/swing calculations when input, cutoff and config are identical. **Do not represent “Worker Memory” as a separate architecture component.** Cache is an implementation detail, temporary/bounded, no external cache service by default. Cache keys include symbol, timeframe, data revision, cutoff/warmup, feature parameters and formula version. No reuse across incompatible revisions; no unbounded persistent indicator cache.
- Limit concurrent jobs, threads, batch size, candidate expansion, in-flight data, result buffering, and cache bytes. Monitor process RSS/heap/external buffers, CPU, queue age, per-job duration, input/output bytes, failures and OOM/restart. Avoid unbounded Promise fanout. Stream/publish bounded result chunks where supported and finalize atomically.
- Separate queue classes or capacity reservations for incremental/default screener vs user backtests; a long backtest must not starve freshness jobs. Implement retry/cancel/timeout, durable status, restart recovery, safe duplicate handling and explicit failure states. Persist only needed job metadata via existing control layer.
- CPU/RAM size, worker pool count, batch size, cache budget, target SLA and retention remain UNKNOWN pending benchmark of actual OHLCV and Railway quota/cost. No invented resource estimate. Idle deployment may still consume resources.
- Split service later only if measured resource interference/scaling requirements justify. No Redis or new PG instance by default; review if existing queue/recovery does not meet needs.

## 12. Screener & Backtest consumption

### Screener

Default precomputed inventory is updated when finalized OHLCV arrives. Frontend reads published results and filters/sorts without recalculating geometry: symbol, timeframe, type, direction, status, minimum target move, distance to breakout, age (N bars since detection/confirmation/breakout as distinct filters), quality, reward/risk, duration, target progress, confluence/conflict. Expose dataset cutoff and freshness. Custom detection parameters require on-demand computation; presentation filters alone do not. Publish results with profile/version and scope; don't overwrite default snapshot with private custom results. If existing screener already performs on-demand scans, integrate rather than replacing unrelated paths.

### Backtest

Asynchronous user job: validate strategy, pin input snapshot/config/algorithm → read research storage → causal bar-by-bar replay or proven equivalent incremental execution → evaluate entry/exit using existing backtest semantics → persist result artifact → authorized retrieval and status. Use same shared TS detector as Terminal/Screener. Include warmup data before evaluation range, no trades before eligibility. Higher-timeframe features must use last available finalized bar. Default confirmation at close means execution not earlier than the next available eligible price unless existing documented order model permits it without future information. Keep research target-hit statistics separate from tradable execution P&L. Account for missing data, historical universe/survivorship, corporate actions, liquidity, fees/slippage, gaps, same-bar ambiguity. Existing user preference not to require adjusted close does not authorize ignoring inconsistent price basis; reconcile actual policy.

Output: trades, signal/events with knowledge time, equity curve, drawdown, returns, exposure, MFE/MAE under defined execution semantics, formation count, breakout rate, hit/failure/expiry/ambiguous counts, median time to target, sample sizes and censored active cases. Define denominators and cutoff. Portfolio mode must respect chronological multi-symbol capital allocation; cannot infer feasible fills solely from a per-stock target. User-specific results require authorization and retention controls.

## 13. Release, integration and security

Inspect `INDICATOR_BETA_TO_LIVE.md` and existing registry before adding new indicator entries. User-reported requirement: new pattern indicators enter `lab`, beta only, promote using existing policy. Shared backend service serving beta/live must enforce release-channel authorization, supported config/engine versions, and artifact separation (prefix/version/manifest or equivalent verified mechanism). A beta engine change must not implicitly alter live result semantics. Use explicit version pinning, compatible reader/writer contracts, rollback to last approved version/snapshot, and promotion only after required CI/review. Do not modify existing 20 candlestick patterns or promote them differently. No secrets in source, logs, artifacts or browser. Least privilege for data publisher, worker, result readers; private results cannot be enumerated or accessed by other users. Use existing auth/BFF contracts where compatible. Audit actual bucket permission granularity; don't assume prefix-level isolation.

## 14. Verification, benchmarking and acceptance gates

Mandatory tests use actual versioned OHLCV samples; document exact data ranges, source and limitations. No fabricated accuracy or performance target. Proposed gates, to be integrated with existing CI requirements after inspection:

| Gate | Acceptance criterion |
|---|---|
| Existing behavior | Existing indicator/candlestick, screener/backtest and display contracts remain compatible; existing CI passes |
| Data integrity | All supported timeframes validated against source and existing chart session boundaries; incomplete input cannot publish confirmed results |
| Pattern coverage | All 16 rule sheets reviewed and implemented; test cases for each type, failure paths, mirrored types, emerging/confirmed |
| Causality | Prefix-invariance: run data through t alone vs longer history, confirmed events available by t agree; no retroactive confirmed signal; provisional changes explicitly tracked |
| Pivot timestamp | Confirmation at or after required right bars; no trading on geometric start date |
| Formula parity | Same pinned OHLCV/config/version/cutoff/warmup produces equivalent events, geometry and numeric output in browser/server within approved tolerance |
| Incremental parity | Incremental stream and full causal replay agree, including corrections, late arrivals, missed events, restart and aged-out active patterns |
| Determinism | Same inputs/config produce stable identities, ordering and values; parallel execution does not change output |
| Lifecycle | Correct transitions/expiry/pre-breakout failure; ambiguous intrabar outcome handled explicitly; frozen confirmed target/geometry |
| Duplicate/overlap | Identical candidates across scales deduplicate; distinct nested/opposing patterns retained |
| Target QA | Compare height/anchor/breakout/invalidation to rule sheet and actual chart reference; no invalid prices or look-ahead |
| Benchmark | Compare actual matched symbol/timeframe/cutoff/config against TradingView if access permitted. Record recall/precision against labeled review, target deviation, breakout agreement, latency, duplicate rate; TradingView disagreement is investigated, not automatic failure |
| Performance | Measure p50/p95 runtime, peak RAM/RSS, throughput, I/O, queue delay, snapshot freshness, CPU, costs using actual workloads; owner approves thresholds before production |
| Reliability | Idempotent retries, partial upload failure, stale manifests, queue restart, cancellation, bad data and budget exhaustion tested |
| Release/security | Lab hidden from live end-to-end, no cross-user result access, least privilege, rollback tested, existing release process followed |

Evaluate historical quality/target hit rate separately by timeframe, type, scale and profile, reporting sample size and selection effects. Optimize on training period only; validate out-of-sample or walk-forward. Treat same-price-series patterns as correlated, avoid claiming independent probability. No ML required for V1; later statistical ranking only after evidence proves value. Do not assert that engine is superior to TradingView without measured and reviewed evidence.

## 15. Implementation sequence (after audit approval)

| Phase | Deliverable / gate |
|---|---|
| 0 | Read-only audit, contrast matrix, revised ADR, approval |
| 1 | Canonical input data contract, timeframe alignment, dedicated research storage and publish/trigger design; validated real snapshot |
| 2 | Shared TS market structure, pivot causality, deterministic geometry, config validation; parity tests |
| 3 | Per-pattern rule sheets and baseline detectors (double/triple/H&S/triangle/rectangle); then flags, pennants, wedges, cups; complete 16 coverage before full release |
| 4 | Target/intelligence, stable identity, lifecycle/event persistence, default profile historical initialization |
| 5 | Worker/job orchestration, bounded batch/concurrency, idempotent incremental processing, results publishing |
| 6 | Screener integration, on-demand configs, backtest replay/strategy integration, Terminal geometry/registry integration without changing storage-first frontend |
| 7 | Actual-data benchmark, resource sizing, release isolation and CI; beta lab review, rollback readiness |
| 8 | Live promotion only according to inspected release policy and owner approval; later calibration/optimization if validated |

Do not preemptively create a new API, database, bucket or service before the audit identifies actual integration points and owner approves plan. Phase ordering may change based on verified dependencies; document rationale. New infrastructure proposed target: dedicated research input bucket, separate research results bucket, one compute service if no compatible existing capacity. Preserve existing display bucket/pipeline. No speculative production changes.

## 16. Required final report from AI receiving this handoff

Return, before implementation:

- **BEST RECOMMENDATION:** revised architecture decision in 1–3 sentences.
- **CURRENT VERIFIED STATE:** with source evidence and as-built diagram.
- **GAPS / CONTRADICTIONS:** explicit contrast matrix, not generic design advice.
- **BENCHMARK EVIDENCE:** primary documentation and limits, per-pattern specification plan.
- **PROPOSED CHANGE:** revised diagram, data lineage, service/storage responsibilities, exact existing integration points (verified), new components marked PROPOSED.
- **RISKS / TRADE-OFFS:** look-ahead, release, cost, storage freshness, duplicate compute, memory, schema/corrections and security.
- **NEXT ACTION:** concrete implementation sequence, tests, owners/approval gates, outstanding blockers, estimated resource requirements only if measured/grounded.

After approved implementation, report exact changed files, migrations/config/deployments, tests actually run and outcomes, benchmark artifacts, unresolved failures, rollback and release status. Distinguish completed work from proposed work. Never claim actual runtime behavior from a planned diagram.

## 17. Open decisions / unknowns

- Actual schema and source table mapping, interval granularity, volume availability/unit, historical coverage, timestamp semantics, corporate action basis and corrections.
- Existing service/queue/compute and TS package architecture, BFF contracts, CI anti-look-ahead implementation, exact beta/live isolation and promotion procedure.
- Storage provider, bucket layout/permissions, dataset format/partitioning, existing publisher completion mechanism and actual costs.
- Exact per-pattern default numerical parameters and proprietary TradingView behavior; empirical best thresholds/scales and accuracy unknown.
- CPU/RAM, throughput, freshness SLA, expected concurrency, retention and capacity needs not measured.
- Exact result contract and strategy execution policies must be reconciled against current backend before coding.

**End state:** a configurable, causal, shared TypeScript Chart Pattern Engine, capable of detecting the agreed chart pattern families and projecting targets from OHLCV; a storage-first research compute path that is measurable, reproducible, resource-bounded and compatible with existing system governance. This handoff is a design proposal, not an implementation claim or deployment authorization.
