# EDGE Broker P&L — final QA and plug-and-play readiness report

Baseline: `edge-broker-pnl (33).html` (v33). Release: `edge-broker-pnl-final.html`.
Status labels: VERIFIED EXISTING · VERIFIED DEFECT · IMPLEMENTED FIX · PROPOSED · UNVERIFIED · BLOCKED.

## 1. Executive summary

| Readiness level | Result | Evidence |
|---|---|---|
| L1 Frontend QA passed | **Achieved** | 64 automated checks PASS, 0 FAIL (tests/out/results.md); fixture stock table identical to v33; no console errors in fixture, external and functional runs |
| L2 Backend plug-and-play ready | **Achieved (frontend side)** | contract v1.0 + validator; one entry point (`EdgeBrokerPnl`); external mode with no synthetic fallback; async states; provider substitution gives identical results (PAR-01) |
| L3 Backend integration verified | **Not claimed — BLOCKED** | no access to the EDGE backend (BE-01) |
| L4 Production ready | **Not claimed** | depends on L3 and on open decisions D-1, D-7, D-8 |

Main points:
- One calculation defect fixed (P0): a broker-side with no net activity in the period was listed and labelled "Add on dip".
- The page now has a real data boundary. External data is validated, missing values stay missing (never 0), and synthetic OHLC / value traded are never shown as real.
- Selected days in the matrix are now kept by date, so changing the period no longer moves them to other days.
- Faster: period change is 112 → 71 ms median, row click 48 → 41 ms (measured in headless Chrome, 1440 px, same machine).

## 2. Feature inventory (all VERIFIED EXISTING in v33 and preserved)

Header pills and period control (20D / 1M / 3M / 6M / YTD / Custom) · Investor (All / Domestic / Foreign) · Client · Broker picker · Behaviour and Show filters · stock table (sortable, search, sector / industry columns) · side panel · scatter · detail stock window (full page) with candle chart, net-lots histogram, cumulative net, cost lines, big-day arrows, Alt+B period selection, zoom/reset, Shift+wheel horizontal scroll · Broker P&L table and Brokers × last 10 sessions matrix (collapsible, resizable horizontally and vertically) · user groups (create, ribbon, group line, group selection bar) · selected-line highlight · dark theme · route `#/stock/X`.
Defaults confirmed: period 3M; Big-day arrows OFF, Cumulative net ON, Cost lines OFF (VIS-DEF).

## 3. Issue register

| ID | Sev | Area | Finding | Status | Evidence / test |
|---|---|---|---|---|---|
| I-01 | P0 | Calculation | Broker-side with zero net activity in the period was listed, counted, and classified "Add on dip" (all behaviour counters 0 → first rule won) | VERIFIED DEFECT → IMPLEMENTED FIX (skip sides with no buys and no sells in the period) | CALC-ZERO |
| I-02 | P1 | State | Selected matrix days were stored as positions relative to the period end, so a period change moved them to different dates | IMPLEMENTED FIX (ISO dates) | STATE-01 |
| I-03 | P1 | Interaction | Ctrl-click on a matrix cell (multi-day selection) also added the broker to the group selection | IMPLEMENTED FIX | FUNC-GSEL, FUNC-BSEL |
| I-04 | P1 | Visual | Group selection bar (#bgbar) rendered behind the full-page window (z-index 60 < window) | IMPLEMENTED FIX | screen ext-hand-window-group.png |
| I-05 | P1 | Integration | No data boundary: data was generated inside the page, no status states, no validation | IMPLEMENTED FIX (contract, validator, provider API, statuses) | INT-*, DC-*, ASY-* |
| I-06 | P1 | Data truth | Candles (OHLC) were always synthesized from close; with real data they would be invented | IMPLEMENTED FIX (OHLC only from data, else close line) | DATA-OHLC, DC-10 |
| I-07 | P1 | Formatting | NaN printed as "NaN" or "Rp 0" | IMPLEMENTED FIX ("—") | CALC-TV, EDGE-01 |
| I-08 | P2 | Visual | Selected group / broker line outside the price-axis range was invisible | IMPLEMENTED FIX (selected line kept in autoscale) | FUNC-GSEL |
| I-09 | P2 | Visual | Line tags could stack outside the chart pane | IMPLEMENTED FIX (clamp) | VIS-DARK screens |
| I-10 | P2 | Labelling | Matrix read as "net lots" but shows change in lots held | IMPLEMENTED FIX (subtitle) | REC-03 |
| I-11 | P2 | Security | Sector / industry text inserted without escaping in the card subtitle | IMPLEMENTED FIX | SEC-01 |
| I-12 | P2 | Calculation | Net ÷ value and accumulation filters treated missing value traded as 0 | IMPLEMENTED FIX (n/a, excluded) | CALC-TV, CALC-ACC |
| I-13 | P3 | Performance | `compute()` ran several times per render | IMPLEMENTED FIX (memo) | perf numbers §1 |
| I-14 | P3 | Lifecycle | Charts, timers and document listeners were never released | IMPLEMENTED FIX (registry + dispose) | LIFE-01, LIFE-02 |
| I-15 | P3 | Code | `costChart()` had no callers | IMPLEMENTED FIX (removed) | grep: 0 references |
| I-16 | P2 | Methodology | Opening inventory 0 at period start | PROPOSED decision D-1 (not changed) | calc spec §6 |
| I-17 | P2 | Data | Value traded in preview is synthetic | PROPOSED (backend must send `tradedValue`, D-7) | pill "Dummy data" |
| I-18 | P2 | Data | Corporate actions not adjusted | PROPOSED (D-8) | — |
| I-19 | P3 | Integration | `#/stock/X` route is handled at fixture boot only; external mode opens the list first | PROPOSED (host calls `setContext({ticker})` after load) | — |
| I-20 | P3 | Integration | Context changes are computed locally from the snapshot; no re-fetch per context | PROPOSED (`refetchOnContext`, not implemented) | — |
| I-21 | — | Backend | Real backend integration | BLOCKED | BE-01 |

## 4. Reconciliation matrix (same figure, different places)

| Figure | Place A | Place B | Rule | Test |
|---|---|---|---|---|
| Avg cost per broker-side | Broker P&L table | cost line label in the chart | identical | REC-01 |
| Cumulative net | chart legend (last day) | Σ netLots in the period | identical | REC-02 |
| Matrix cell | Brokers × 10 sessions | inventory change of that side | change in lots held, sells beyond holdings not counted | REC-03 |
| Group avg | group row | Σ(inv·avg)/Σinv of members | identical | REC-04, CALC-GAVG |
| All figures | fixture provider | external provider, same snapshot | identical | PAR-01 |
| All figures after reload | snapshot 1 | snapshot 2 | nothing left from snapshot 1 | PAR-02 |

## 5. State transition matrix (status of the module)

| From \ event | load ok | load invalid | provider pending | provider error / timeout | refresh | dispose |
|---|---|---|---|---|---|---|
| idle / waiting | ready (or empty) | error card | loading | error card + Retry | — | disposed |
| ready | ready (new data) | ready + banner "invalid, previous data kept" | refreshing (old data, labelled) | ready + banner + Retry | refreshing | disposed |
| error | ready | error | loading | error | loading | disposed |
| disposed | ignored | ignored | ignored | ignored | ignored | — |
A later answer to an older request is always dropped (ASY-02).

## 6. QA by area

- **Visual** — defaults, dark theme, 1280 px no sideways scroll, toggles in all 8 combinations, group bar above the window, tags inside the pane. Screens in `tests/out/screens/`.
- **Functional** — every period, custom dates snapping to sessions, sort / search not touching the financial scope, collapse / expand both tables, both dividers, zoom and reset, broker and group selection.
- **State** — selected days kept by date; sort and search independent from filters.
- **Contract** — 13 validation cases (DC-01…13) plus edge cases with no stocks and too few sessions.
- **Security** — data text rendered as text (SEC-01); no `eval`; identifiers checked by pattern.
- **Lifecycle / performance** — no orphan charts or listeners after 6 open/close and 6 theme cycles; `dispose()` releases everything.

## 7. Not verified / blockers

- Real backend response, size and speed (BE-01) — BLOCKED.
- Screen readers and keyboard-only use were not audited in this pass — UNVERIFIED.
- Browsers other than headless Chromium (Safari, Firefox) — UNVERIFIED.
- Very large real payloads (e.g. 900 stocks × 250 sessions) — UNVERIFIED; the fixture is 43 stocks.

## 8. Verdict

Frontend QA passed (L1) and the frontend is ready to receive a backend through the documented contract (L2). Integration and production readiness (L3, L4) stay open until the backend exists and decisions D-1, D-7 and D-8 are made.
