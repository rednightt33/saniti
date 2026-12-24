# Broker inventory window: the final mockup

`EDGE_mockup_broker_inventory_window_final.html` is the design the user finalized on 2026-12-17 for the Terminal's
Broker inventory panel and window (EXEC.md, EXEC-FEATURE-ADD-17DEC FA6; built from 16 rounds of the user's notes, each
recorded there). It is one self-contained page: open it in a browser (the Inter font is embedded; no server, no network).
Its data is made up by a seeded generator in the page (no market data); the ticker and broker codes only stand for the
real ones.

The build of FA6 follows this page for the look and the interactions, on the real data and the shared chart module
(`CHART_INTERACTIONS.md` C1, C4, C15, C19, C20; `UI_TABLES_LAYOUT.md` T5, T9, T12, L7, L9, L10). A copy is also kept as the
user's private claude.ai artifact "Broker inventory window mockup".

Since EXEC-REFINE-23DEC (the user 2026-12-23) the built window differs from this page on purpose, by the user's words:
the price is drawn as candles first with a Line | Candle choice, the line over a light filled area as the agreed picture has it (D22, `m5/f_line.png`); the window fills the
Terminal and the chart takes the height the table leaves, its table's columns with one gap between them (D22, D21); a picked
period (Alt+B) keeps the view, it is not zoomed into (D4). `verification/terminal_api/terminal_look/look_check11.mjs` holds the
built design (its FA6 rules).
