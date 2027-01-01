# The mock-up of Trapped Buyers for shares (EXEC UD1157, 2026-12-31)

The user: "Do you think kamu bisa buat juga indikator serupa untuk saham?" (of the futures' Long/Short Trap), "Buat mockup pembeli nyangkut dulu ya". The Terminal itself in a copy of its own, with one entry more, FL904. Built the same day (`apps/edge-bff/terminal/src/app/lab/shares/trapped.ts`, `trappedLook.ts`), the panes the mock-up's to the pixel. The pictures hold market data and stay out of Git.

- `terminal.patch`: what the copy has more: the rule (`lab/shares/trapped.ts`), how it is drawn and what it says (`trappedLook.ts`), its entry in `lab/shares/registry.json`.
- `count.mjs` (the rule itself; `WT=<the copy> DATA=<a folder per share> N=60`, run from `apps/alert-worker` with the loader) and `plain.py` (the same counted another way, `DATA`, `N`): the newest day of ANTM 98%, MDKA 95%, BBCA 59% and TLKM 16% over 20 days in both.
- Measured on 17 shares, 2023 to 2026-12-23: over 20 / 60 / 120 days it moves 16.6 / 10.7 / 8.2 points a day and crosses 50% every 5.4 / 8.8 / 11.0 days; 90% and more on 19 to 20% of the days; foreign and domestic buyers are 30 points or more apart on 10 / 9 / 7% of the days (correlation 0.86).
- Settled in the build: the price basis of a stock after a split (the broker lots are on another one), a week and an intraday chart, the alerts, the Screener (its 160 broker days hold a window of 60), and the speed: the slowest share takes 0.16 s over 60 days (0.3 s here).
