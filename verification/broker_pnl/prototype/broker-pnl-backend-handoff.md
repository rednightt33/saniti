# EDGE Broker P&L — backend handoff guide

Audience: the engineer who connects the real EDGE backend. You should not need to read the HTML to do the job.

## 1. What already exists in the frontend (implemented and tested without a backend)

| Piece | Where | Status |
|---|---|---|
| Normalized snapshot contract v1.0 | `broker-pnl-data-contract.json` | PROPOSED, implemented |
| Validation + normalization (`validateSnapshot`) | HTML, data layer | implemented, tests DC-01…13, SEC-01 |
| Mount into the read-only view all components use (`mountSnapshot`) | HTML, data layer | implemented, PAR-01/02 |
| Two separated modes: `fixture` (preview, synthetic) and `external` | HTML, integration boundary | implemented, INT-01, ASY-06 |
| Public API `window.EdgeBrokerPnl` (load, setProvider, refresh, setContext, getContext, validate, status, on, dispose) | HTML, integration boundary | implemented, INT-*, ASY-*, LIFE-02 |
| Async provider handling: loading, refreshing (stale data labelled), timeout, error + Retry, out-of-order answers dropped | HTML | implemented, ASY-01…06 |
| No silent fallback: external mode never calls the synthetic generator | HTML | implemented, INT-01, PAR-01, ASY-06 |
| Financial calculations (reference implementation) | `compute()` | implemented, CALC-*, REC-* |

## 2. Where the backend connects

There is exactly one entry point. Pick one of the two ways:

**A. Push a snapshot** (host already has the data):
```html
<script>window.EDGE_BROKER_PNL_CONFIG={mode:'external'};</script>
<!-- edge-broker-pnl-final.html page script -->
<script>
  const report = EdgeBrokerPnl.load(snapshot);        // {ok, errors, warnings, dropped}
  if (!report.ok) console.warn(report.errors);
</script>
```

**B. Give it a provider** (the module asks when it needs data, incl. Retry):
```js
window.EDGE_BROKER_PNL_CONFIG = {
  mode: 'external',
  timeoutMs: 20000,
  provider: {
    async load(request, { signal }) {
      // request = { schemaVersion:'1.0', reason:'load'|'refresh'|'retry'|'provider', context:{ticker, period, resolvedPeriod, filters} }
      const raw = await fetch(YOUR_ENDPOINT /* host decides */, { signal, credentials: 'include' }).then(r => r.json());
      return mapToSnapshot(raw);   // ← the only code the backend side writes
    }
  }
};
```
No endpoint URL is defined by this module. Authentication, routing and caching belong to the host application.

## 3. What the backend must deliver (minimum)

| Data | Contract field | Required? | Notes |
|---|---|---|---|
| Trading calendar | `sessions` | required | ISO dates of real sessions (holidays absent). ≥ 250 sessions recommended (6M period + chart history). |
| Stock master | `stocks[].ticker/name/sector/industry` | ticker required | text is escaped by the frontend |
| Daily close (adjusted for corporate actions) | `stocks[].close` | required | null only before the first price |
| Daily OHLC | `stocks[].open/high/low` | optional | without it the chart shows a close line |
| Exchange value traded | `stocks[].tradedValue` | optional, **needed** for Net ÷ value, Corr. and 2 accumulation filters | the preview's value is synthetic |
| Broker activity per broker-side | `activity[]` (ticker, broker, investorType D/F, clientType I/R/null, netLots[], avgPrice[]) | required | 0 for no activity; null = missing (record dropped) |
| As-of dates, data version | `meta.priceAsOf/brokerAsOf/dataVersion` | recommended | shown in the header |

Calculations to preserve: see `broker-pnl-calculation-spec.md`. Do not pre-aggregate or re-define average cost, P&L, status or behaviour on the backend side unless parity with `compute()` is proven (spec §7).

## 4. Step-by-step integration

1. Read `broker-pnl-data-contract.json` and `broker-pnl-calculation-spec.md` §1 and §6.
2. Resolve the open decisions D-1 … D-10 with the business owner (spec §6). D-1 (opening inventory), D-7 (value traded) and D-8 (corporate actions) block production.
3. Write `mapToSnapshot(raw)` that turns the backend response into the contract shape.
4. Check it offline: `EdgeBrokerPnl.validate(mapToSnapshot(raw))` must return `ok:true` and no unexpected warnings.
5. Embed the page with `mode:'external'` and the provider (§2 B) or push (§2 A).
6. Run the regression suite (`tests/run_tests.py`) — it must stay green; then add the real-backend tests in §6.
7. Compare a few stocks against an independent calculation (spreadsheet) from the same raw data: inventory, avg cost, unrealized and realized P&L must match to the rupiah.
8. Switch the header pill: send `meta.source:'external'`, `synthetic:false` (the module then shows "External data").

## 5. Host-application responsibilities (not in this module)

Authentication and authorization of the data request · the endpoint URL and caching · CSP (the page uses inline script/style; embed it as a self-contained page or iframe, or move script and CSS into files) · the Inter web font (currently from Google Fonts) · logging policy (the module only logs listener errors to `console.error`, no data) · calling `EdgeBrokerPnl.dispose()` when the view is removed.

## 6. Still to verify with the real backend (Readiness level 3)

| Test | Why it cannot run now |
|---|---|
| Real response → `mapToSnapshot` → `validate` with 0 errors on a full trading day | no backend access |
| Response time / payload size for 250 sessions × all stocks × broker-sides (fixture: 43 stocks, ~1,000 broker-sides, ≈ 2.6 MB JSON) | no backend |
| Calendar holidays and suspended stocks behave as specified | needs real calendar |
| Corporate-action adjusted series | D-8 open |
| Parity of figures against an independent calculation from real data | needs real data |
