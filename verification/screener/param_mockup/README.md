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
| `app.js`, `page.css` | the page |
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
