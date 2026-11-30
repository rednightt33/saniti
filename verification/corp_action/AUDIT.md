# Corporate Actions page: audit of the user's static HTML (2026-11-30)

Source: the user's file `corp_action_frontend_ready.html` (2026-11-30, 2.13 MB, 1,453 lines; title "Corporate Actions ·
EDGE"), to become a new EDGE tab (EXEC.md EXEC-CORP-ACTION). The file is not committed: it embeds market data (AGENTS.md:
market data never in Git). The audit drove it in Chromium (Playwright, 1440×900, 1180, 760 and 390 px wide, external hosts
blocked) and read its whole script. Figures below come from that run and from its embedded data (`ca-data`).

## 1. What the file is

- One page: the EDGE Radar stylesheet verbatim (design system V2 tokens), a page stylesheet scoped to `.ca-page`, a JSON
  block `ca-data` and one script.
- `ca-data` = `ev` (11,117 rows of 22 fields: type, ticker, instrument, key date, role, cum, ex, record, pay, start, end,
  amount, currency, ratio old, ratio new, exercise from, exercise end, tender %, fiscal year, RUPS type, venue, agenda),
  `names` (860 tickers: name, sector) and `px` (monthly closes of 40 stocks, 2018-01..2026-11).
- Two dates are written in the code: `extractedOn` 2026-11-09 (the pull) and `referenceDate` 2026-11-29 ("today" for the
  statuses and the period windows). The footnote says "Snapshot, not live data".

## 2. Everything that appears

| Area | Elements |
|---|---|
| Page head | Title, one-line description; three pills with tooltips: "Events to Mon 9 Nov" (pull date), "Status as of 29 Nov 2026", "Monthly prices · 40 stocks" |
| Own icon rail | 8 links (Overview, Watchlist, Monitor, Terminal, Backtest, Screener, Radar, Corporate Actions, the last marked current); each only shows a toast "outside this prototype" |
| Events card, bar 1 | "Events" + live count ("79 events · 75 stocks · 2 upcoming"); search "Ticker or company" and "Keyword", each with a clear button |
| Events card, bar 2 | Status: Upcoming, Running, Past (check buttons, at least one stays on); Period: 1M, 3M (default), 1Y, All, Custom; a note "key date ≥ 29 Aug 26" (hidden under 1500 px) |
| Type panel (left) | 10 types in 4 groups (Payout: Dividend, Bonus share; Share count: Stock split, Reverse split, Rights issue, Warrant, Structured warrant; Ownership: Tender offer; Disclosure: AGM / EGM, Public expose), "Select all · Clear"; default on: all but Structured warrant, AGM / EGM, Public expose |
| Resize handle | Between the panel and the table, 140-360 px |
| Table | 11 columns: Stock (logo, ticker, company), Event (icon, name, detail), Key date (date + its role: Ex date, Trading from, Offer starts, Meeting, Expose), Cum, Ex, Recording, Payment, Period, Value, Remarks, Status; sticky head and sticky Stock column; 200 rows, then "Show 200 more" |
| Remarks | Dividend yield ("Yield 4.12% vs 486 · close Oct 26"), tender premium or discount ("−35.6% discount vs 87 · last close Nov 26"), bonus share % ("+3.3% shares, 1 new per 30 held"); a dash without a price |
| Status tags | Upcoming (key date after the reference date), Running (key date passed; payment, trading or offer period not over), Past |
| History panel (right) | Logo, ticker, company, last monthly close; "History · N events"; Selected types / All types; "All dates · not limited by Period, Status or search"; a timeline by year with an "Upcoming" group (date, type code chip, value, the dates line, the status tag); button "Open <ticker> in Terminal" |
| Overlays | Custom period popover (Key date from / to, Cancel, Apply, error line); a toast |
| Empty states | No type selected; no event matches (both with "Reset filters"); history "No stock selected" / "No selected corporate action on record" |
| Footnote | Source, counts, "no announcement date", price coverage, "not a buy or sell signal" |

## 3. Every interaction (all exercised)

| Interaction | Behaviour seen |
|---|---|
| Hover a row | Row background `surface-2`, pointer; selected row `--pick` |
| Hover a column head | Text darkens; tooltip "Click: add to sort · again: reverse · third: remove" (+ an explanation on Key date, Value, Remarks) |
| Hover type, status, rail, clear buttons | Background `hover` |
| Hover a history line | Background `surface-2`, but nothing happens on click (D14) |
| Hover a cell | Tooltips: full dates, event + detail, period, remark text, status meaning, "Company name not in snapshot" |
| Click / Enter / Space on a row | Selects the ticker; the history panel follows; ↑ ↓ move between rows |
| Click a column head (or Enter/Space) | Adds the column as the next sort level; again reverses; a third time removes it; the level number shows (↓1, ↑2) |
| Type panel | Toggle a type; Select all; Clear (empty state + Reset filters) |
| Status | Toggle; removing the last one shows "Keep at least one status selected." |
| Period | 1M 36 rows, 3M 79, 1Y 556, All 6,374 (default types); Custom opens the popover (focus in the first date; Enter = Apply; Esc and an outside click close; a window resize closes it; "The start date is after the end date.") |
| Searches | 120 ms after typing; clear button refocuses the input |
| Show more | Appends 200 rows, keeps the scroll |
| Resize handle | Drag (pointer capture) or ← → (Shift: 40 px), Home, End |
| History scope | Selected types (12 events for ASSA) / All types |
| Open in Terminal | Dispatches `edge:open-terminal` {ticker}; unhandled here, so a toast |
| Widths | ≤1500: period note hidden; ≤1180: panels stacked (table 680 px, history 560 px); ≤760: rail hidden, type panel two columns 170 px high; the table stays 1,176 px wide (sideways scroll) |

## 4. Defects and risks found

| # | Finding | Evidence |
|---|---|---|
| D1 | Yield and tender premium divide a nominal per-share amount by a split-adjusted close: wrong for every action before a later split, bonus or rights | BBCA dividend Rp 432 ex 2021-04-08 shows "Yield 6.95%" (close 6,215 = the split-adjusted March 2021 close; BBCA split 1:5 on 2021-10-13); on the nominal close it is about 1.4%. The same mechanism is in the publisher's events file read by the Terminal (ERRORS M583) |
| D2 | Two price bases in one column: past events use the last monthly close before the ex month, running and upcoming the latest close; only 40 stocks have a price | `refPrice()`; `px` 40 tickers |
| D3 | "Today" and the pull date are written in the code (2026-11-29, 2026-11-09) | `META` |
| D4 | Searches are cut by the Period and the default types without saying so: "BBRI" in 3M gives 0 rows (27 in All); "jakarta" gives 0 (venues are on Public expose, off by default; 449 with all types) | run journal |
| D5 | A click on a column head adds a second sort level under Key date, so the first click on Value or Remarks changes nothing visible (the Screener sorts by one column) | rows unchanged after the click |
| D6 | The first stock shown in the history panel is the first with a price (ASSA), not the first row (PRDA) | `update()` |
| D7 | Logos are loaded from an outside host (assets.stockbit.com); EDGE has its own logo reference (`/api/terminal/v1/reference/logos`) | `logo()` |
| D8 | The page has its own rail; its navigation event reads `data-apprail` (undefined; the links carry `data-nav`). In EDGE the shell owns the rail | `edge:navigate` detail |
| D9 | The types are a list in the code; a type the data has and the list lacks is dropped without a word (`STOCK_DIVIDEND` is allowed by the table's CHECK) | `EV = RAW.ev.filter(r => T[r[0]] …)` |
| D10 | 121 tickers have no company name (730 events; 79 tickers with events since 2025, e.g. CANI, ARTI, SMCB, META); ETFs and funds are mixed in (R-LQ45X, XCID, XCIS) | `names` |
| D11 | 19 groups of RUPS rows look duplicated (same ticker and date): the meeting type (annual or extraordinary), venue and agenda are empty in the file, though the source has them | `rt`, `agenda` null on 2,191 of 2,191 |
| D12 | Fiscal year is 0 on all 5,325 dividends; interim or final is not shown | field 18 |
| D13 | At 1440 px the table is 1,176 px wide in a 622-800 px box: Period, Value, Remarks and Status are off screen until scrolled; on a phone only a wide table | `#tb` min-width |
| D14 | History lines highlight on hover but do nothing | CSS `.tl-i:hover` |
| D15 | 2.1 MB embedded; 5.9 s to first render locally | load timing |
| D16 | "Running" is mostly structured warrants (442 of 464 running rows at the reference date) | status counts |

## 5. Can the tables fill the page?

| Page field | Where it is now | State |
|---|---|---|
| Type, ticker, structured-warrant code, key date and its role | `idx_event_annotation` event_type, ticker, instrument_code, annotation_date, annotation_date_role | typed |
| Cum, ex, record, pay, period start and end | `idx_event_annotation` cum_date … end_date (migration 20261026_002) | typed |
| Dividend amount and currency; rights, warrant and tender price; split, bonus and rights ratio | `amount_per_share`, `currency`, `ratio_old`, `ratio_new` through `idx_event_annotation_terms_map` (13 rows) | typed |
| Warrant exercise period (from, end) | `source_payload` `wrant_exc_from`, `wrant_exc_end` | payload only |
| Tender: % of capital, shares sought | `source_payload` `tender_percentage`, `tender_shares` | payload only |
| RUPS: annual or extraordinary, time, venue, agenda | `source_payload` `rups_iqp_type`, `rups_time`, `rups_venue`, `rups_iqp_agenda` (the publisher reads them for the Terminal) | payload only |
| Public expose venue | `source_payload` (key not read by any code yet) | payload only, to confirm |
| Fiscal year, interim or final | not seen in any code; unknown whether Stockbit sends it | to confirm |
| Announcement date | not in the source; `stockbit_corporate_action.first_seen_at` is when EDGE first saw the row | not available (first-seen as a stand-in) |
| `STOCK_DIVIDEND` terms | allowed by the CHECK, no terms map row | to confirm (row count) |
| Company name, sector | `IDX_Stock_Universe` (current); delisted names in `IDX_Stock_Universe_History` and `Price_Stock_Indonesia_IDX.company_name` | available |
| Prices for Remarks | `Price_Stock_Indonesia_IDX` daily, all stocks, from 2018 (split-adjusted history, ERRORS D22) | available; basis issue D1 |
| Data freshness | `Monitoring_Stockbit_Update` (last SUCCESS round), `idx_event_annotation.source_fetched_at` | available |
| Logos | the logo reference file of the Terminal | available |
| Insider movements | `idx_event_annotation` family INSIDER | available, not on this page |

The live counts of the "to confirm" rows need one read-only query on dev (EXEC-CORP-ACTION step C0).

## 6. How the page stays current

`stockbit-updater` (Run Now with the user's token) reloads the Stockbit corporate actions and rebuilds
`idx_event_annotation` in the same transaction (`apps/stockbit-updater/updater.py` step 4). `terminal-publisher` runs at
07:00, 07:30, 08:00, 08:30, 19:00 and 19:30 WIB (`.railway/railway.ts`); its daily mode compares a digest of every
event row per ticker (`EVENT_STAMPS_SQL`, EXEC-EVENTS-STAMP) and republishes what changed (`changed_events`,
`publisher.py:2154`). A Corporate Actions file built in the same modes as the `actions` file (`XSECTION_REBUILT_BY`)
follows every round without a new mechanism; the page reads the round's date from the file, not from its code.
