# Mockup of the new Screener page (SCREENER-PARAM, UD351)

Made 2026-12-24 on the user's go "Buat mockup Screener", with the design rule: "Jangan pakai tampilan screener yang lama
karena itu bukan desain Edge. Anggaplah tampilan screener yang lama tidak ada. Feel free untuk buat from scratch menggunakan
Edge design agar konsisten dengan page-page lainnya kecuali page screener."

This folder holds the code only. The page itself holds real market data (prices to 2026-12-23, broker data to 2026-12-15),
so it is never committed; it was sent to the user as a file. The scripts keep the paths of the session's scratch folder.

| file | what |
|---|---|
| `gen.py`, `tfjobs.py` | from `../param_catalog.json`: the settings of every filter and the 8,704 daily tests, and the 574 tests each for 1h and 4h |
| `run_worker.ts` | runs those tests through the screener-worker's own code on local copies of the published files |
| `extra.py` | the standard choices the worker refuses, from the direct run (ERRORS M1123 and directions the old Screener does not offer) |
| `en.txt`, `meta.py` | the English labels, names, descriptions and groups |
| `build.py`, `mkhtml.py` | the page's data, then one self-contained page (Inter, spec v1.2, canonical layer, icons, shared table code) |
| `genv.py`, `direct_v.ts`, `limits.py` | the typed numbers: one column of values per measure and setting (1,227 daily, 95 each for 4h and 1h), the 20 price measures the current Screener does not offer as a limit worked out with its own formulas, the units and names of each limit, and the closing prices |
| `app.js`, `typed.js`, `page.css` | the page; `typed.js` holds the typed limits and lengths |
| `want.py`, `walk.cjs`, `typing.cjs`, `lengths.mjs` | the checks of the typed numbers |
| `check.cjs`, `walk.cjs`, `flow.cjs`, `top.cjs` | its checks: gaps and whole rows at 14 widths; every choice of every filter against its list; the flows; every filter opened whole |
| `shot.cjs`, `pictures.py` | the pictures sent with it |

Results of 2026-12-24:

- The 872 standard choices give the numbers of `../param_catalog.json`, less four stocks whose prices stopped (ADHI, PTPP,
  VOKS, WIDI), which the page leaves out: 267 stocks.
- `walk.cjs`: 170 filters, 1,018 choices, 0 wrong. `flow.cjs`, `top.cjs`, `check.cjs`: all pass.
- `docs/known-slop/probe/slop_probe.mjs`: 0 failing at 1440, 1152, 390 and 360 px and the laptop widths, light; dark at 1440 and
  390 px; the filter sheet, the screens menu and the save dialog measured on their own.

What the mockup does not calculate (it shows a dash and says so): 15m and 5m; 1h and 4h with other settings than the
standard ones; more than two changed settings at once; a chosen broker with another changed setting; brokers outside the
12 offered; and 1,515 of the 8,704 daily tests, which the current worker refuses (directions the old Screener does not offer,
and ERRORS M1123) outside the standard settings.

## Typed numbers (2026-12-25)

The user: "lanjut mockup screener baru, angka batas dan length bisa diketik bebas" (register UD625).

- **Limits:** the page held the list of stocks that pass each ready choice; it now holds each stock's value, so any number can be
  compared. 107 filters take a typed limit on 134 measures: above or at least, below or at most, between; RSI also "rises above" and
  "falls below". "27,5", "5B", "Rp 500M" are read. A ready choice fills the boxes, so it can be adjusted.
- **Lengths:** SMA, EMA and RSI take any whole number from 1 to 250, SMA and EMA a second one for one line against the other. The mockup works the
  lines out from the closing prices; on the real page each length would be a small ready file. Typed numbers read blue.
- **Not typed:** the other indicators' periods (their lists stay); limits where only the sign compares between stocks (a line rising,
  MACD above zero) and named states; "just crossed" limits of filters other than RSI. On 4h and 1h only the standard length has figures here.
- **Checks (by the author only):** lengths against the current Screener's worker at 14 lengths: 982 tests and 10,623 values, none different
  (`lengths.mjs`). Ready limits: 4,688, of which 9 differ by one stock whose value stands exactly on the limit. `walk.cjs`: 1,021 ready
  choices and 401 typed limits, the same ties apart (5) none wrong. `typing.cjs`: all pass, 390 and 360 px included. `slop_probe`: 0 failing, light
  and dark. A keystroke redraws 260 rows in about 0.1 s.
