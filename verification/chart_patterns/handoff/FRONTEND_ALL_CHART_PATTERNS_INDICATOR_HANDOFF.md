# Frontend All Chart Patterns Indicator — Architecture & Implementation Handoff

**Status:** PROPOSED ARCHITECTURE — mandatory architecture reconciliation before implementation  
**Date:** 6 December 2026  
**Companion document:** `RESEARCH_COMPUTE_WORKER_CHART_PATTERN_HANDOFF.md`  
**Audience:** AI engineering agent with access to Terminal frontend, shared TypeScript packages, backend repositories, release configuration, CI and beta environment.

> **INSPECT BEFORE IMPLEMENTING.** This document is a frontend-specific companion to the backend handoff, not a replacement. It is based on the owner's decisions, the companion handoff (reopened and reviewed), and public TradingView/Lightweight Charts documentation. The actual frontend and backend repositories, installed library version, runtime, registry and CI have not been independently inspected by the author. Do not treat logical component names, proposed fields, or diagrams as existing contracts. Reconcile both handoffs with actual code before modifying anything. Do not force existing architecture to conform to an unverified proposal.

## 1. Executive decision

Build three selectable price-chart overlay indicators using **one shared TypeScript Chart Pattern Engine**:

- **All Chart Patterns — Bullish** (primary requested deliverable).
- **All Chart Patterns — Bearish** (complementary preset).
- **All Chart Patterns** (both directions, including direction-neutral candidates).

The three proposed indicator entries are configuration/display presets, not three independent detectors. The browser receives OHLCV from the existing Terminal data loader, calculates patterns locally and renders them on the existing price chart. It must not send ordinary chart pattern calculation to the Railway Research Compute Worker or query PostgreSQL. The same mathematical core, configuration semantics and result contract are used by Terminal, Screener and Backtest. Preserve the existing `terminal-display` delivery architecture. The backend handoff owns research data ingestion, batch jobs, persistent research results and backtest orchestration; this handoff owns frontend integration and presentation.

| Decision area | Proposed target |
|---|---|
| Indicator type | Price-pane overlay, not a separate oscillator pane |
| Calculation | Browser-side, pure shared TypeScript module |
| Data | Existing chart OHLCV in browser; reuse loader and cache |
| Renderer | Reuse compatible existing Chart Adapter/drawing layer; otherwise investigate Lightweight Charts series primitive |
| Scope | 16 pattern categories, 15m / 1h / 4h / 1D; no 5m computation |
| Primary UI | Bullish indicator, selectable in existing indicator catalogue |
| Direction | Separate structural bias, breakout direction and provisional conditional targets |
| Detection settings | Configurable, validated, versioned; same semantics as backend |
| Visual settings | Separate from detection; no recompute for display-only changes |
| History | Confirmed signals available only from causal confirmation time; emerging geometry explicitly provisional |
| Resource use | Lazy load, bounded work, cancellation/stale-result protection; Web Worker only if justified by profiling |
| Infrastructure | No frontend-specific Railway service, bucket or PostgreSQL changes |
| Release | `lab` → beta → live according to inspected `INDICATOR_BETA_TO_LIVE.md` |

All decisions remain proposed until audit and approval. The owner has agreed to the storage-first direction and shared computation, not to unverified code paths or API names.

## 2. AI agent mandate and evidence protocol

### Stage A — read-only architecture audit and reconciliation (mandatory)

Inspect current code and configuration first. Review the companion backend handoff, find its revised/approved architecture if one exists, and check whether implementation has already started. Identify the owner and version of the shared mathematical core. Produce a verified as-built architecture, contrast matrix, revised frontend plan and acceptance tests. Do not modify source, install packages, provision infrastructure, deploy, or promote release channels during this stage.

### Stage B — implementation after owner approval

Integrate with actual interfaces, reuse compatible components, and implement behind existing release gates. If the core does not exist, coordinate its creation with the backend workstream; do not create a competing detector to unblock frontend. If the core is partially implemented, report coverage accurately and keep incomplete coverage in lab. No fabricated indicator output or static hardcoded drawings to simulate functionality.

Evidence labels:

- **VERIFIED FACT:** actual repo/path/line/commit, installed dependency, runtime inspection, test output or primary documentation; attach evidence location.
- **USER-REPORTED:** owner statement, not independently confirmed.
- **INFERENCE:** conclusion grounded in specified evidence.
- **PROPOSED:** new design, contract or implementation choice.
- **UNKNOWN / BLOCKED:** insufficient evidence or access; describe next inspection.

Do not invent filenames, existing fields, service names, endpoint paths, benchmark values or runtime behavior. Proposed logical names in this document do not imply code exists. Do not expose secrets. Validate with actual OHLCV; request approval for any synthetic test fixtures, and do not present them as empirical results.

## 3. Current known state and mandatory audit

**USER-REPORTED:** Terminal consumes display-ready data from object storage via existing delivery flow; `terminal-display` is the existing display storage. Existing 20 candlestick patterns in `candle-registry.json` and `candles.ts` are calculated on demand, not persisted; chart pattern detection is new. New indicators enter `lab`, beta only, then are promoted under `INDICATOR_BETA_TO_LIVE.md`. Formula parity and confirmation-time signal semantics are mandatory; user reports CI guards against look-ahead. These statements must be verified against actual code. Lightweight Charts, shared TS library, Indicator Manager and Chart Adapter are prior architecture context, not independently confirmed implementation details.

| Audit domain | Required evidence |
|---|---|
| Repository & package topology | Frontend repository/branch/commit, package manager, TypeScript config, bundler, module resolution, library ownership, shared package versioning and browser/Node compatibility |
| Chart runtime | Installed `lightweight-charts` version from lockfile and runtime, actual chart/series instantiation, chart lifecycle, price pane, time/price scales, chart types, multi-chart and resize handling |
| Data loading | `terminal-display` lineage, delivery/authorization mechanism, normalized candle shape, timestamp/timezone/session semantics, actual timeframe coverage, price basis, volume units, candle finality, paging/warmup, revisions and dataset identity |
| Indicator Manager/registry | Existing IDs, settings schema, default values, lazy loading, overlay vs pane conventions, lifecycle interfaces, serialization, indicator removal, enable/disable and visibility |
| Existing drawings | Chart Adapter, primitives/plugins/series, hit testing, rendering layers, theme/color tokens, existing labels and markers, drawing cleanup |
| Shared core | Existing indicator APIs, whether Chart Pattern Engine exists, rule sheets, output geometry and identity, version/config normalization, browser-safe dependency boundaries |
| Screener/backtest alignment | Input normalization, timestamps, cutoffs, default profiles, engine versions, result contract, causal event semantics, actual research storage dataset equivalence |
| Performance | Real loaded bar counts, current chart latency, frame responsiveness, memory, worker/CSP support, existing resource limits and profiling tools |
| Release and CI | Inspect actual `candle-registry.json`, `candles.ts`, `INDICATOR_BETA_TO_LIVE.md`, feature flags, release manifests, build artifacts, beta/live routing and CI tests |
| User preferences | Existing indicator settings persistence, layout save/load, compatibility/migrations, auth and account-scoped settings |

Audit read-only, with minimal data retrieval; do not perform broad production scans. If access is missing, state the blocker rather than infer implementation.

### Required contrast report

Provide one row per material decision with columns: **requirement | current verified state | evidence | proposed state | compatible / gap / contradiction / unknown | impact | reconciliation | approval required**.

Explicitly inspect contradictions involving duplicate engines, chart adapter support, insufficient chart history, incompatible registry schemas, dependency version, overlay lifecycle, data parity, stale async computations, beta/live visibility, and backend result geometry. Unknown is not a contradiction. Verified code defines current state, owner-approved requirements define desired state, and CI/security constraints remain binding. Propose material deviations with evidence and request approval, rather than silently dropping requirements.

## 4. Target frontend architecture — PROPOSED

```mermaid
flowchart TD
    TD[Existing terminal-display] --> DL[Existing chart OHLCV loader]
    DL --> CS[Canonical chart data snapshot]
    IM[Existing Indicator Manager] --> CFG[Validated detection config]
    CS --> CE[Shared TypeScript Chart Pattern Engine]
    CFG --> CE
    CE --> PR[Pattern results and causal events]
    PR --> DF[Direction and display filters]
    VS[Visualization settings] --> DF
    DF --> CR[Chart Pattern Renderer / existing Chart Adapter]
    CR --> LC[Lightweight Charts price pane]
    SC[Same shared engine source and version] -.-> CE
    SC -.-> BE[Research Compute Worker: Screener and Backtest]
```

Logical components, not claims of existing files. Frontend indicator runs without the research service, research input bucket or research results bucket. The backend can be developed independently after common contracts are agreed. The browser uses the same detector on available chart data, not a separate copy of formulas. Do not introduce a second OHLC fetch by default; if the existing loader cannot satisfy the selected history/warmup profile, use its existing paging contract where possible, disclose coverage and reconcile before changing delivery. Keep regular chart and candlestick indicators working even when this indicator is unavailable or disabled.

## 5. Primary benchmark and renderer evidence

Official documentation checked for this handoff:

- [TradingView All Chart Patterns](https://www.tradingview.com/support/solutions/43000706927-all-chart-patterns/): 16 categories; status-based pattern visibility, independent target visibility, emerging detection, individual-indicator default parameters.
- [Auto chart patterns](https://www.tradingview.com/support/solutions/43000690464-auto-chart-patterns-on-tradingview/): automatic pattern search behavior; verify individual rules using linked pattern documentation. Companion handoff contains detector benchmark sources and proposed rules.
- [TradingView repainting](https://www.tradingview.com/pine-script-docs/concepts/repainting/): historical pivot placement may precede the time at which it becomes knowable.
- [Lightweight Charts plugin development](https://tradingview.github.io/lightweight-charts/docs/plugins/intro): distinguishes custom series and primitives; series primitives decorate an existing series.
- [Series primitives](https://tradingview.github.io/lightweight-charts/docs/plugins/series-primitives): pane/axis rendering, lifecycle, request updates, optional autoscale support.
- [ISeriesApi](https://tradingview.github.io/lightweight-charts/docs/api/interfaces/ISeriesApi): attach/detach primitive and series APIs.
- [Getting started](https://tradingview.github.io/lightweight-charts/docs): warns that replacing all series data for updates can hurt performance.
- [TradingView pattern alerts announcement](https://www.tradingview.com/blog/en/updated-chart-patterns-alerts-visibility-new-indicator-40555/): combined All Chart Patterns does not support alerts; individual patterns do. Alerts are not mandatory frontend V1 scope.

**Evidence boundary:** TradingView website's automatic detector is not supplied as an algorithm by Lightweight Charts. Public descriptions do not expose the full proprietary detector. Functional/visual similarity is the goal, not identical results or a claim of a superior engine. The bullish/bearish preset split, quality score, confluence, multi-scale search and extended lifecycle are proposed enhancements, not verified TradingView options. The installed chart library version is unknown; use matching version documentation and actual TypeScript definitions. Do not upgrade it just to follow latest docs without compatibility review.

## 6. Shared TypeScript core: ownership and contract

The companion backend handoff defines the algorithmic scope (sections 8–10): market structure, multi-scale pivots, candidate search, pattern validation, projection, scoring, deduplication and causal lifecycle. Follow its requirement to produce per-pattern rule sheets with sources and testable rules before implementing detector logic. This frontend handoff must not redefine those rules.

- Pure computation accepts normalized OHLCV, validated versioned config, known cutoff, and optional causal state according to the approved shared contract; returns structured patterns/events/diagnostics. No chart APIs, DOM, network, Node-only dependencies or database calls in the mathematical core.
- Terminal and server import the same approved package/version. Use existing monorepo/workspace or dependency mechanism after inspection. Do not copy source into two repositories without a controlled shared release mechanism.
- Keep per-pattern target anchors, formulas, invalidation, candidate ordering and quality calculation inside the core. Renderer must not recalculate measured move, infer direction from a line or silently round data used for logic.
- A proposed default profile may use TradingView-inspired 5/5 pivots; multi-scale profiles and all other thresholds remain configurable and uncalibrated until tested. No hardcoded detector threshold in the UI.
- Scope covers the agreed 15m, 1h, 4h, daily timeframes; gracefully mark unsupported timeframe without substituting another timeframe. Daily price data and intraday aggregation must follow verified shared data semantics.

### Logical result/geometry contract — PROPOSED (align with companion section 10)

| Category | Required semantic information |
|---|---|
| Identity | Stable pattern ID, symbol, timeframe, type/subtype, scale, config hash, engine version, dataset version/identity |
| Direction | Structural bias, confirmed breakout direction if known, provisional conditional branches for neutral patterns |
| Geometry | Ordered anchors with actual candle timestamps and prices, boundary/neckline segment definitions, optional curve/control geometry where needed, target/invalidation extents and provisional flags |
| Time | Pattern start/end, pivot occurrence and confirmation, first detected, structure confirmation, breakout confirmation, event availability, data cutoff, outcome time |
| Price | Breakout boundary/projection anchor, target(s), invalidation, measured height, current/as-of reference price, valid potential move and risk/reward metrics |
| Status | Emerging, structurally validated/awaiting breakout, breakout confirmed, reached, failed, expired, ambiguous (map to approved core enums) |
| Quality & coverage | Score only if implemented, validation diagnostics, search completeness/truncation, history and warmup coverage, outcome/expiry reason |

This is a semantic specification, not a new parallel JSON/API schema. Reuse approved exact field names/types. Never use screen pixels as persisted geometry. Distinguish projected future visual extent from actual future candle timestamps. Numeric logic uses raw canonical prices; UI uses existing formatting and tick precision. No fake values for unavailable target, quality, probability or reward/risk; omit or mark unavailable.

## 7. Indicator catalogue and direction filtering

Register three proposed entries through actual existing registry mechanism, initially `lab`. Use stable IDs following repository naming conventions after inspection. All three share the same detector and render implementation.

| Pattern (TradingView category) | Bullish preset | Bearish preset | All preset |
|---|---|---|---|
| Double Bottom | Yes | No | Yes |
| Triple Bottom | Yes | No | Yes |
| Inverse Head and Shoulders | Yes | No | Yes |
| Bullish Flag | Yes | No | Yes |
| Bullish Pennant | Yes | No | Yes |
| Falling Wedge | Yes | No | Yes |
| Cup and Handle | Yes | No | Yes |
| Double Top | No | Yes | Yes |
| Triple Top | No | Yes | Yes |
| Head and Shoulders | No | Yes | Yes |
| Bearish Flag | No | Yes | Yes |
| Bearish Pennant | No | Yes | Yes |
| Rising Wedge | No | Yes | Yes |
| Inverted Cup and Handle | No | Yes | Yes |
| Triangle | Confirmed upward or explicitly enabled provisional upside branch | Confirmed downward or explicitly enabled provisional downside branch | Both/neutral as applicable |
| Rectangle | Confirmed upward or explicitly enabled provisional upside branch | Confirmed downward or explicitly enabled provisional downside branch | Both/neutral as applicable |

Direction rules here are proposed display policy based on the approved detector's direction. A structural bullish bias is not a confirmed breakout; never mark pre-breakout geometry as confirmed bullish signal. A triangle or rectangle before breakout is direction-neutral unless an explicitly defined provisional bias exists; the bullish preset may optionally show its conditional upward target with clear conditional labeling, not a confirmed signal. Default proposed behavior: neutral unconfirmed candidates visible in All when emerging/awaiting settings allow; directional presets include them only with explicit opt-in. Do not discard bearish or neutral candidates from the core merely because the user selected the bullish preset. If presets coexist with identical data/config, reuse bounded calculation results and avoid duplicate drawings within the same indicator instance; define cross-instance visibility explicitly.

## 8. Settings and configuration management — PROPOSED

Keep detection parameters separate from presentation parameters. Use existing settings panels, controls, validation, and persistence. Expose a simple default profile and advanced settings where the actual UI supports them. Defaults must come from approved shared config, not UI-specific constants.

| Detection setting group | Fields/behaviors to map to shared configuration |
|---|---|
| Pivot/swing | Left/right bars, method, scale list, ATR/% prominence, tie policy |
| Search | Lookback, minimum/maximum duration, non-consecutive pivot search, nested patterns, candidate budget, enabled pattern families if supported |
| Geometry | Per-family symmetry, extrema tolerance, slopes, touches, convergence, flagpole, retracement, cup/handle rules |
| Confirmation | Closed-bar breakout baseline, optional buffer/confirmation bars, optional volume condition |
| Target/invalidation | Per-pattern measured move, allowed multiplier, invalidation/expiry rules |
| Quality | Approved scoring profile and validation; empirical probability not exposed unless validated |

| Presentation setting group | Proposed control |
|---|---|
| Direction/type visibility | Preset direction, optional per-type display filter, provisional neutral branch toggle |
| Pattern status | All / active / reached / failed / expired / ambiguous, with emerging toggle; optional latest active mode defined precisely |
| Target visibility | All / active / active and reached / none, independent of pattern visibility |
| Geometry layers | Lines, pivot anchors, neckline, breakout marker, target, invalidation, optional boundary fill |
| Labels | Name, status, target price, remaining move %, quality if available, compact/full detail |
| Clutter | Max visible count, min quality display threshold (if computed), overlapping/nested visibility, label collision policy |
| Appearance | Use theme-aware bullish/bearish/neutral tokens, line weights/styles, opacity; color is not sole status indicator |

TradingView offers `All`, `Awaiting and Reached`, `Only Awaiting`, `Last Awaiting` visibility and separate target settings. If offering exact labels, map statuses and define latest awaiting by geometric start, as documented by TradingView; otherwise use clear local labels. Emerging detection setting actually changes search and may require recomputation; show/hide emerging display toggle does not. Similarly, filtering already computed types is display-only; changing types searched is compute-affecting. No arbitrary unbounded lookback/candidate settings. Separate server execution limits from user-facing detector options; version and validate all semantic configs, including per-timeframe settings. Persist configuration through existing account/layout settings, migrate old settings safely, and do not mix lab/live configs. Recompute on changed detection config; redraw only for changed display config. Explain when coverage is insufficient.

## 9. Overlay visualization and chart adapter

**Recommended:** use existing renderer/adapter if it supports multi-anchor price-pane geometry and efficient lifecycle. Otherwise implement a series primitive attached to the existing price series, subject to installed version compatibility. Do not add a separate candlestick series, replace OHLC, or introduce fake time-series points to render drawings. A simple line series may be acceptable for limited geometry if proven compatible; avoid one series per segment for high pattern counts without profiling. Custom series are not the default recommendation because these are annotations on an existing price series, not a new chart data type.

### Visual layer specification

| Layer | Required behavior |
|---|---|
| Structural outline | Connect actual core anchors; per-pattern lines/curves; distinct unconfirmed segment style; avoid geometry guessed from pixels |
| Support/resistance/neckline | Render approved boundaries and actual slope, clip to relevant logical interval, show breakout boundary without extending infinitely by default |
| Pivot anchors | Optional markers at geometric occurrence; tooltip clarifies confirmation time |
| Breakout marker | Place at causal confirmation/eligible breakout time, not pattern start; distinguish retrospective geometry from signal |
| Target line | Horizontal price projection at core target, from correct confirmed anchor/conditional origin; distinct provisional style before confirmation |
| Target zone | Only if detector supplies a defined interval; do not fabricate zone width from target price |
| Invalidation | Optional separate line/label; do not represent geometric invalidation as guaranteed executable stop |
| Pattern label | Name, direction/bias, status, target price and remaining move where valid; compact layout and expanded tooltip/details |
| Outcome marker | At recorded reached/failed/expiry/ambiguous event time if enabled; no outcome shown before it becomes knowable |

Use data-space anchor timestamps/prices and convert to screen coordinates through actual chart/time/price scale APIs. For compatible versions, investigate `ISeriesPrimitive`, `attachPrimitive` / `detachPrimitive`, view invalidation and `requestUpdate`; exact interfaces must be compiled against installed definitions. Recompute coordinates on pan/zoom/resize/price scale changes, not mathematical patterns. Handle off-screen/null coordinates, clipping, device-pixel ratio, crosshair, linear/log/percentage scale, theme and axis labels. If future time coordinates are unavailable, use a bounded visual extension within supported logical space or draw target price without a fabricated future date; target is not a forecast of time to hit. Do not alter the canonical time scale with artificial candles. Use optional autoscale policy deliberately: default proposed behavior avoids a distant target forcing candles into an unreadably small range; if including targets in scale, make it explicit and test. Preserve existing user drawings and chart interaction.

Render only viewport-relevant geometry, plus relevant target labels/lines as allowed by settings. Maintain deterministic display selection and collision handling, preserve full validated inventory in engine result, and distinguish deduplication of identical patterns from UI suppression of different overlapping structures. Label overflow and selection should not change mathematical detection. Optional hit testing/tooltip should use core identity and avoid intercepting pan/zoom/crosshair unnecessarily; use safe text rendering, no unsafe HTML from result data. Accessible indicator controls and textual status complement color. On remove/dispose, detach primitives, unsubscribe listeners, remove indicator-owned markers/resources, and cancel outstanding work without altering other indicators.

## 10. Frontend execution flow and lifecycle

| Event | Proposed behavior |
|---|---|
| Indicator added/enabled | Lazy-load shared detector and renderer; snapshot current symbol/timeframe/data/config; validate input; compute; attach overlay once |
| Finalized candle appended | Incrementally update confirmed events where shared core supports proven parity; otherwise bounded causal recalculation |
| Current unfinished candle changes | Default: no new confirmed signal; optional throttled provisional preview, distinctly marked and excluded from backtest/screener confirmation |
| Historical pages loaded | Merge through canonical loader; update coverage and recalculate affected search/warmup as necessary |
| Historical correction or replacement | Invalidate affected computed results/state, rerun against revised snapshot, retain causal semantics |
| Detection config changed | Validate, cancel/obsolete previous request, recompute with new version/hash |
| Presentation config changed | Filter/restyle/redraw only; reuse current results |
| Pan/zoom/resize/theme/scale | Reproject/restyle visible geometry, no detector rerun |
| Symbol or timeframe changed | Clear old overlay immediately, cancel/obsolete previous computation, reset state, load new snapshot and compute if supported |
| Indicator disabled/removed or chart destroyed | Cancel work, release temporary resources, detach overlay, remove owned subscriptions |
| Missing/invalid input or computation failure | Keep price chart functioning; display scoped diagnostic, no stale or fabricated pattern result |

Use a per-chart/indicator instance generation or equivalent identity guard so an older calculation cannot paint into a newer symbol, timeframe, config or dataset. Guard every asynchronous completion, even if cancellation is supported. Keep actual data timestamp/cutoff visible when useful; distinguish no valid pattern, insufficient history, unsupported timeframe, disabled feature, search truncated and execution failure. No results from future candles in historical replay. Do not automatically show last successful result under an incompatible identity. In-flight updates may be coalesced only if final state and causal events remain correct.

## 11. Causality, historical display and parity

- Pivot occurrence and confirmation are distinct. A geometric line may connect prior candles after confirmation, but this is retrospective visualization, not a historical trade signal on the first anchor.
- A 5/5 fixed pivot requires five later bars; other methods use their own approved causal availability rule. A provisional pivot may move or disappear. Clearly label emerging status and render provisional geometry with a distinct style.
- Distinguish first detection, structural confirmation, breakout and outcome; use approved lifecycle enums. Breakout marker and any strategy signal must not precede first causal eligibility. If geometric breakout occurs before required pivot confirmation, follow the approved shared rule, never backdate eligibility.
- Confirmed geometry/target at event time is frozen according to companion contract. Later corrections or approved revisions are explicit versioned events. Do not use a later target or current outcome to recolor historical replay before its knowledge time.
- In chart replay or historical-as-of mode, the detector receives only available bars or an equivalent verified causal replay state; renderer must not reveal future events, confirmations, targets or outcomes. In normal latest chart view, historical completed patterns may be shown with their actual event times.
- A target is a geometric estimate, not a forecast probability or promise of returns. Remaining move is based on an explicit reference price and direction; bearish target move must not be mislabeled as bullish upside. Reward/risk is shown only when valid entry/risk definitions exist; target progress follows shared semantics. Same-bar target/invalidation ambiguity is not resolved by UI.
- Terminal, Screener and Backtest parity requires matching normalized candles, timeframes, session boundaries, price basis, warmup, cutoff, config hash and engine version. Dedicated research input storage and terminal-display are distinct datasets; same raw source alone does not guarantee equal snapshots. Audit equivalence and show coverage differences instead of claiming unconditional parity. Compare like-for-like pinned snapshots in CI.

## 12. Performance and resource controls

No default full-universe retrieval or browser-side screener/backtest batch work. Compute only the chart(s) where the indicator is enabled. The ordinary chart must remain responsive without the research worker.

- Lazy-load detector/renderer on activation and reuse existing loader data rather than fetch a second OHLC dataset. Preserve base chart first-paint performance.
- Share derived features (pivot arrays, swing structure, ATR and other required values) within the calculation. Bound temporary reuse by input size, config identity, active instances and explicit memory limits; evict or release when unused. No unbounded browser cache, no persistent indicator feature store by default.
- Cap search budgets, lookback and visible overlays; report truncated search rather than claiming exhaustive detection. Reuse valid results for display-only changes and identical preset inputs/configs. Separate display selection from research inventory.
- Profile real OHLCV and actual devices before choosing Web Worker or other off-main-thread architecture. If needed, use a browser Web Worker with the same shared TypeScript core, transferable/compact input where compatible, bounded concurrency, cancellation and stale-result guards. Do not confuse a browser Web Worker with a Railway worker service. Verify CSP, bundler and browser support. Account for structured clone cost and duplicate memory; use no permanent worker per indicator instance without evidence.
- Do not run detector on every pointer move, frame, resize or theme event. Coalesce redraws through chart rendering mechanisms and use incremental updates only when proven equivalent to causal full replay. Limit provisional intrabar preview frequency.
- Measure baseline and enabled chart first render, calculation p50/p95, main-thread blocking, memory, overlay draw cost, scroll/zoom responsiveness, repeated mount/unmount resource growth, and multi-chart behavior. Use actual recorded OHLCV, actual history lengths and supported timeframes. No invented performance threshold; owner approves explicit budgets after profiling. Fail closed for malformed/unbounded config and keep unrelated indicators usable.

## 13. Release, integration and access isolation

Follow the actual `INDICATOR_BETA_TO_LIVE.md` and existing CI/registry mechanisms after inspecting them. New indicators enter `lab`, visible/usable only in beta. Shared backend service may serve both beta/live, but this does not permit a lab detector version or lab results to be exposed through live. Verify registry discovery, saved layout restoration, configuration loading, package versions, artifact routing, feature authorization and deep links. Preserve live behavior until formal promotion; pin compatible engine/config/result versions and plan rollback. A shared dependency change must not silently change existing live indicators or research semantics. Do not change existing 20 candlestick indicators, tables or data publication behavior unnecessarily. Respect current account/layout authorization, data access and secret-handling policies. No storage credentials added to browser code; continue using approved data delivery. No new Railway compute, new storage, API or database required solely for frontend overlay if existing data is sufficient; any material exception requires audit evidence and approval.

## 14. QA, benchmarking and acceptance criteria

Use actual versioned OHLCV and capture exact symbol/timeframe/data cutoff/input snapshot, config and engine version for reproducibility. No fake pattern drawings, claimed accuracy or invented metrics. Before implementing a detector, agree on its individual rule sheet per companion handoff; benchmark against TradingView on matched actual data and manually reviewed reference charts where access permits. TradingView is a functional benchmark, not absolute ground truth. Exact proprietary agreement cannot be guaranteed. Label any deviation in rules, target anchor, cutoff, data feed or display selection. Separate detection accuracy from display correctness.

| Gate | Acceptance criterion |
|---|---|
| Architecture | Audit completed and contradictions reconciled; approved actual integration points documented |
| Shared code | One detector implementation imported in browser and backend; no Python or frontend formula copy; existing indicator interfaces preserved |
| Pattern coverage | All 16 category detectors and both directions available before full All Chart Patterns release; beta partial coverage explicitly disclosed |
| Catalogue | Bullish, Bearish, All selectable under approved registry; correct preset behavior and neutral conditional branch semantics |
| Timeframe | 15m, 1h, 4h, 1D tested; 5m/unsupported handled explicitly without accidental computation |
| Data | No redundant OHLC retrieval on normal activation; actual timestamp, price basis, finalized-bar and warmup behavior checked |
| Causality | Prefix-invariance for confirmed events, replay no future geometry/outcomes, marker at causal time, provisional state cannot become retroactive confirmed signal |
| Formula parity | Same pinned actual inputs/config/version/cutoff yield matching pattern IDs/events/geometry/target values in browser and Node within approved numerical tolerance |
| Settings | Detection settings recalculate; display settings do not; invalid values rejected; saved layout behavior verified |
| Direction & status | Correct bullish/bearish/neutral filtering; reached/failed/expired/ambiguous and emerging display semantics; no target direction mislabeling |
| Geometry | Verified pattern anchors, neckline slopes, target and invalidation prices match core; zoom/pan/log/resize/device-pixel ratio correct; no fake candles or unintended axis scaling |
| Concurrency | Rapid switch/add/remove/config changes cannot paint stale results; cancellation and errors isolated from other chart indicators |
| Performance | Profiling against baseline with agreed budgets; bounded feature cache, candidate search, render count; no recurring memory growth after cleanup |
| Regression | Existing candlestick patterns, indicators, drawings, chart data updates, layout and crosshair continue working; existing CI passes |
| Release | `lab` beta visibility, live exclusion, version pinning, approved promotion and rollback verified end-to-end |

Record benchmark artifacts: actual matched inputs, selected reference screenshots if permitted, detector result events/geometry, visual comparison, target deviation, breakout agreement, detection precision/recall against independently reviewed labels, missing/extra candidates, duplicate rate, and latency. If reference data or chart access is unavailable, label the comparison blocked; do not infer parity. Include actual test command, exit status and evidence path. Evaluate UI performance separately from worker service performance.

## 15. Implementation sequence and dependency coordination

| Phase | Deliverable / gate |
|---|---|
| 0 | Read-only audit, verified as-built map, contradiction matrix, revised architecture and approval |
| 1 | Align shared TS package owner, exact data/config/geometry/event contracts, rule sheets and versioning with backend handoff |
| 2 | Reuse or implement shared core in coordinated workstream; actual-data causal and browser/Node parity tests; confirm all agreed pattern families |
| 3 | Integrate indicator registry, presets, settings and beta gating into existing Terminal; no duplicate detector |
| 4 | Implement chart adapter/renderer, structural geometry, targets, markers, direction/status filters and cleanup |
| 5 | Connect lifecycle/data updates, replay, configuration persistence and error states; bounded computation, profile optional browser Web Worker |
| 6 | Actual-data TradingView comparison, frontend performance and regression QA, beta/live isolation; owner review |
| 7 | Promote only according to inspected release policy and CI; rollback ready |

Backend and frontend can proceed in parallel after agreeing on the shared core contract; do not require research storage provisioning or compute deployment to test the local overlay. If backend workstream owns the core, consume its approved package version. If frontend workstream is designated to implement the core first, backend must consume that same version and participate in parity tests. Record the ownership decision in the revised ADR. No competing engines. Do not treat a static display prototype as finished detection.

## 16. Required AI output before implementation

Return:

1. **BEST RECOMMENDATION:** 1–3 sentences with chosen integration approach.
2. **CURRENT VERIFIED STATE:** frontend/backend boundary, chart renderer, registry, data lineage and shared core status, with actual evidence.
3. **GAP / CONTRADICTION MATRIX:** compare this handoff, backend handoff and verified current architecture, including the latest approved decisions.
4. **BENCHMARK EVIDENCE:** primary sources, installed Lightweight Charts API compatibility and detector-specific gaps.
5. **REVISED PROPOSED ARCHITECTURE:** exact verified integration points, proposed components, shared contract ownership, data flow, overlay lifecycle, registry/preset settings, release isolation.
6. **RISKS / TRADE-OFFS:** data parity, history sufficiency, look-ahead, library compatibility, browser CPU/RAM, version drift, release isolation and rollback.
7. **NEXT ACTION:** phased implementation plan, specific QA gates, open decisions, blockers and approval request before code changes.

After approved implementation, provide exact changed files, package versions, registry/config additions, tests executed and actual results, screenshots/benchmark artifacts based on real data, known limitations, beta/live deployment and rollback status. Separate what was implemented from what was proposed; do not claim verified runtime from source review alone.

## 17. Open questions and limitations

- Actual frontend repository, framework, installed Lightweight Charts version, overlay adapter APIs, registry contracts, loader behavior and current CI are not independently verified.
- Shared Chart Pattern Engine implementation status and owner are unknown; no separate detector authorized by this handoff.
- Exact per-pattern rules, default tolerances, scoring weights, projection anchors and proprietary TradingView detection behavior need specification/verification; no claim of identical output.
- Historical data availability and equality across Terminal and research datasets need inspection; 15m/1h/4h/daily are desired scope, not proof of existing source coverage.
- UI defaults for visibility, provisional neutral branches, autoscale and resource caps in this document are recommendations; approve after compatibility and usability testing.
- No actual detector execution, backend inspection, benchmark run or code change was performed in preparing this handoff. No deployment approval is implied.

**End state:** user can activate All Chart Patterns — Bullish (or Bearish/All) from the existing Terminal indicator catalogue, obtain causal pattern detection and price targets computed locally from already loaded OHLCV, and see clean, interactive overlays on the existing price chart. The same versioned TypeScript engine powers backend research; visual controls cannot change confirmed signal semantics, and the release follows existing beta-to-live governance.
