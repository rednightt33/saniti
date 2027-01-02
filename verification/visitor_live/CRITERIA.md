# When is this install "working"? Written before it, 2027-01-02 19:30 UTC

What is installed (EXEC-VISITOR-LIVE, the user 2027-01-02: "pakai yang ini", "ini langsung di pasang ke live", "Once sudah, langsung deploy saja. Kemudian apply"): the two boxes (Guest: sign in; Free: money flow and the plans) over the blurred page,
and the eleven pages themselves for a visitor and the Free plan, with the names they show closed never sent. `edge-bff-live` and `terminal-api-live` (branch `live`), `edge-bff` (branch `main`, the same code), migration `20270103_010`. The user's two texts
"Feature Success Validation" and "System-Wide Impact Discovery" are the gate: a line that cannot be read stays INCONCLUSIVE or NOT TESTED, and the feature is not called validated before the mandatory lines (M) pass.

Read before: the plan and EXEC.md UD1047 (the rules per module), `docs/known-slop/KNOWN_SLOP.md` and `CHECKLIST.md` (the repository's SLOP.md), `PAGE_PERFORMANCE.md` section 1, ERRORS M1715 (the memory of `edge-bff-live`), M1490 (an example waits for its data), M527 (the example
mode), M514 and M779 (how `live` deploys), M1158 (generated files after a merge). Not available: an account of the Paid or the Free plan on the live site (nobody gave one), Firefox and WebKit in this container.

## What the change can reach (read in the code, not assumed)

| Shared thing | Who else uses it | What could go wrong | Line |
|---|---|---|---|
| `app/terminal_access.py` `capabilities`, `check` | the Terminal of every plan, Broker P&L's stock window, `live_prices.py` (hourly and live candles), `pattern_scan.py` (candles), the alerts' charts | another header for Paid or the admin; a refusal where there was none | R1, R2 |
| `app/principal.py` `beta_only` | every capability on the live site | a tab that vanishes | R1, R3 |
| `app/main.py` `page()` | the document of every page of every reader | the layer in a page of Paid | R2 |
| `app/aside.py` | Pattern Scan's stored results and the Screener's pattern table | a process that does not end, more memory | P3, R5 |
| terminal-api `cut.py`, `refcut.py`, `entitlements.py` | every capped plan's candles and lists; Broker P&L's stock window; the alert-worker and the publisher do not pass here (they use the beta's `terminal-api`, which is not deployed) | a cut of other rows | R4 |
| `static/edge-app.js`, `edge-labels.js`, `edge-client.js` | the shell of everyone, both sites | the landing page, `/login`, registration, the admin's pages | R3, R6 |
| `leaderboard`, `broker_pnl`, `watchlist`, `terminal` bundles | Paid and the admin | a page that looks or answers otherwise | R2 |
| plan rows in `edge_bff.plan_capabilities` | both sites (one database); the admin page of plans | another plan changed | R1 |
| the bucket, the Screener's engine, the pattern-worker | every reader; asked by `keep_ready` once per publication and a minute's tick | load on the engines, a service kept awake | P4, R5 |
| background work: the publisher's daily run, alerts, the scheduled scans, Telegram | none of them is touched | none expected | R5 |

## Criteria

M: mandatory. Baseline: measured 2027-01-02 between 18:00 and 19:30 UTC on `live` `f2f7c047d`.

| # | M | Metric | Baseline | Target (its source) | Method |
|---|---|---|---|---|---|
| F1 | M | the right version | live `f2f7c047d`, beta `46fa3bb46` | the two commits of this install, SUCCESS | `/version` of both sites; Railway's deployments |
| F2 | M | the eleven pages open for a visitor | 6 open as an example or BBCA without its broker data, 5 are a lock card | 11 of 11 show the page with real data, no error in the browser (the user: "Semua sekaligus") | `verification/visitor_live/open_live.cjs` on app.edgefinance.id |
| F3 | M | a press on what is closed asks; a press on what is open answers; an empty spot does nothing | every press asked | the click tests of the agreed HTML pass on the site's own code; on live a sample of each page | the click tests before the install; `open_live.cjs` after it |
| F4 | M | the box closes by X, Escape and the page stands as before | the old box | as agreed; focus and scroll return | `test_visitor_gate_browser.py`; live |
| F5 | M | registration stays closed, the plans page says Coming soon | closed | "Registration opens soon"; no way to register; no price (the user's answers) | live |
| C1 | M | closed names sent | not applicable | 0 stock codes, companies or brokers in any answer of the five closed pages; 0 brokers and 0 days before 2025-09-01 in BBCA's (the plan: "nama tertutup tidak dikirim") | `leak_live.py` on live, against the real lists |
| C2 | M | the figures are the publication's | the same files | the same numbers as the files they were cut from | `tests/test_visitor.py`; the count of rows on live |
| P1 | M | a page opens for a visitor | Terminal 0.5 to 3.3 s, Overview 1.2 to 1.6, Sector 1.1 to 1.6, Watchlist 0.9 to 1.0, Radar 1.1 to 1.2, Screener 1.0 | no page of the six more than 1 s slower; the five new ones within 2.5 s ("one stock opened for the first time", PAGE_PERFORMANCE.md section 1) | `base.cjs`, the same machine and steps before and after |
| P2 |  | `edge-bff-live`, 95 of 100 answers within | 34 ms in 24 h | no more than 100 ms in the hour after | Railway's http log |
| P3 | M | memory of `edge-bff-live` | 141 MiB, at most 143 in 24 h | at most 400 MiB at rest 20 minutes after the start (the user asked on 2026-12-28 why it stood at 800 MB) | Railway's metrics |
| P4 |  | memory of `terminal-api-live`; the engines | 354 MiB; `screener-table` 100 MiB | `terminal-api-live` at most 450 MiB; no engine grows by more than a tenth | Railway's metrics |
| R1 | M | the rights of the other plans | snapshot `plan_rights.json` | Paid and admin: no row changed (the plan: "Paid dan admin tidak melihat perubahan apa pun") | the migration's own verify, the snapshot's diff, `test_tab_states.py` |
| R2 | M | what Paid and the admin see | the build of `f2f7c047d` | the same pixels and the same text, and no `edge-visitor` in their documents | `same.mjs` (old build beside new); `test_visitor.py`; the site's tests |
| R3 | M | the way in and the addresses | as they are | `/`, `/login`, `/privacy`, a wrong password's words, the tabs' addresses as before | the site's tests; live without an account |
| R4 | M | BBCA's candles of a visitor | the published price rows | the same open, high, low, close from 2025-09-01 on | `leak_live.py` |
| R5 | M | new errors | 0 answers of 500 or more in 24 h on the live site | none of this work's in the hour after; no restart | Railway's logs of the three services and the engines |
| R6 | M | the suites | the branch's earlier run | no check red by this work, on the branch and on `main` | GitHub, read once at the end |
| K1 |  | known slop | not applicable | each line of CHECKLIST.md that fits: pass, mended or named | `RESULT.md` |

Put back at once: F1, F2 or C1 fails, or Paid is touched (R1, R2). How: `EDGE_VISITOR_VIEW=old` on `edge-bff-live` gives the old boxes and cards back without a new build; else `live` back to `f2f7c047d` and the migration's rollback block.
