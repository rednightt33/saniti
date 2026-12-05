# EDGE Broker P&L — component-to-data mapping

Calculation owner for every metric below: **frontend `compute()`** (reference implementation, see calculation spec §7) unless marked *presentation*. "Contract" = field of the normalized snapshot (`broker-pnl-data-contract.json`). Verification = regression test id (`tests/run_tests.py`).

| Component | Metric | Required input (contract) | Derivation | Calculation owner | Data consumer | Verification |
|---|---|---|---|---|---|---|
| Header pills | Data source, prices/broker as-of, data notes | `meta.source/synthetic/priceAsOf/brokerAsOf`, validation warnings | as sent; notes = warnings + stocks skipped + short history | presentation | `pills()` | PAR-02, INT-02 |
| Filter bar · Period | Calculation period | `sessions` | §2 of spec (`perRange`) | frontend | every card, table, window | FUNC-PER-*, FUNC-CUS |
| Filter bar · Show / Behaviour / Investor / Client / Broker / Ticker / Accumulation | Visible broker-sides and stocks | `activity.investorType/clientType`, `tradedValue` (accumulation) | `matchBase`, behaviour (§3), `ACC_T` (§4) | frontend | `compute()` | CALC-CLS, CALC-ACC |
| Broker picker | Broker-side list | `activity.broker + investorType` | union of keys in the snapshot (`ACCTS`) | presentation | `pickItems('brk')` | INT-02 |
| Ticker picker / stock switcher | Stock list | `stocks.ticker/name/sector` | as sent | presentation | `pickItems('tk')`, `openTickJump` | INT-02 |
| Card "Close and avg cost" (card B) | Price bars, cost lines, links to rows | `close` (+ `open/high/low` for candles), `activity` | `inv`, `avg` per broker-side; collapsed group = `bgAgg` | frontend (metrics), presentation (lines) | `renderTrap` → `lwChart` | REC-01, LIFE-01 |
| Card "Who holds the inventory" | Lots held per session, share, avg, vs cost | `activity`, `close` | `invS[d]`, `inv`, `avg`, `pct` | frontend | `renderInv`, `invSplit` | screenshots |
| Card "Depth vs size" / "Gain vs size" | x = depth (or gain %), y = loss (or gain) | `activity`, `close` | `depth`, `uwLoss` / `gainPct`, `pfGain` | frontend | `drawScatter` | screenshots |
| Stock table | Close, Price chg, Group net lots, Net ÷ value, Corr., Avg cost, Close vs cost, Unrealized P&L, Underwater | `close`, `activity`, `tradedValue` | `last`, `chg`, `netL`, `netF`, `corr`, `gCost`, `gDist`, `val`, `n/held` | frontend | `mainTable` | PAR-01, CALC-TV |
| Side panel | Loss/gain, underwater count, depth, nearest cost, behaviour mix, D/F split | `activity`, `close` | `uwLoss`, `nUW`, `depth`, `near`, `beh`, `lossD/lossF` | frontend | `sidePanel`, `lossSpark` | screenshots |
| Stock window · chart | Candles or close line (history grey outside the period) | `close`, `open/high/low` (optional) | as sent; no OHLC → close line | presentation | `lwChart` | DATA-OHLC |
| Stock window · Big-day arrows | Runs of big group-net sessions | `activity.netLots` | §5 of spec | frontend (chart code) | `lwChart` (mk `runs`) | FUNC-TGL |
| Stock window · Cumulative net | Running Σ group net lots | `activity.netLots` | §5 | frontend | `lwChart` (mk `cum`), legend | REC-02 |
| Stock window · Cost lines / selection / group line | avg cost per broker-side / group | `activity`, `close` | `avg`, `bgAgg` | frontend | `lwChart.show/glow/grpLine` | REC-01, REC-04, FUNC-BSEL, FUNC-GSEL |
| Stock window · Group net lots pane | net lots per session | `activity.netLots` | Σ n[d] | frontend | `lwChart` histogram | REC-02 |
| Stock window · Session detail card | lots and price per broker-side over selected sessions | `activity.netLots/avgPrice` | Σ n, lots-weighted price | frontend | `lwChart.showDet` | STATE-01 |
| Broker P&L table | Behaviour, Lots, Avg cost, %, Potential unrealized/realized; group rows | `activity`, `close` | §3; group rows = `bgAgg` | frontend | `fwTable('stockL')` | CALC-*, REC-04 |
| Brokers × last 10 sessions | change in estimated lots held per session | `activity` | `invS[d]−invS[d−1]` | frontend | `fwTable('stockM')` | REC-03 |
| Windows "Close and avg cost", "Who holds", "Depth vs size" | same metrics as the cards, larger | same | same | frontend | `FWDRAW.trap/inv/depth` | LIFE-01 |
| Status card / banner | loading, waiting, error, empty, refreshing, stale | provider state | — | presentation | `renderStatus`, `statusBanner` | ASY-01…06, EDGE-01/02, DC-13 |

## Inputs not consumed (deliberately not required)
`brokers[].name` (no broker-name display today), gross buy/sell lots and values (net model, spec §1.2), index (IHSG) series (only used by the synthetic generator).

## Fixture-only data (preview mode only, never used in external mode)
Seeded prices, broker activity, client types, synthetic open/high/low, synthetic value traded (sum of simulated net buys). Isolated in `fixtureSnapshot()`; `EdgeBrokerPnl._test.fixtureCalls()` stays 0 in external mode (tests INT-01, PAR-01, ASY-06).
