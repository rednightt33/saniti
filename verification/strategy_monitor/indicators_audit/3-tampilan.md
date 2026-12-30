# Audit 3: look and handling (Indicators tab), 2026-12-30
Built page, made-up data (board-serve.mjs, port 8431), Chromium. No WebKit build installed, so nothing here ran on Safari's engine. Scripts s1..s12.cjs, lib.cjs in this folder; run `node <script>` with `node .../board-serve.mjs 8431` running.

## Raw evidence
- V1 (s9.cjs): POST /__set {"stop":true}, open at 16:09 WIB: at +2, +32 and +77 s the pill says "Loading", head "32 extreme now, 12 just before", all 187 cells filled and coloured, newest event 06:15, no warning. With live prices: 27 extreme. Cause index.ts:81 pill(): `!at ? ['', 'Loading', '']`; `priced` (coin.ts:76) counts live candles only, 0 without a stream. door.ts:37: 401/403/404 is never asked again. Real HYPE short file (…/real/): `through` 2026-12-30 00:00 UTC = 07:00 WIB. Same picture between "files read" and "live read" on every opening: 965 -> 1432 ms, 1204 -> 1815 ms (s10.cjs).
  Prices that stop AFTER they came: pill stays Live, late rule is 7 min (LATE_S=420).
- V2 (s7.cjs): overlap of list and detail pane, px: 390x844 0; 390x745 66; 390x664 83; 360x800 29; 360x640 93; 760x500 80. Cannot be pressed at 390x664: Open Interest, Funding Rate, Liquidations; tap on Funding Rate left CVD Futures chosen. Cause board.css:76/84 (.ls flex:none, height min(256px, 100vh-460px); .bd rows minmax(0,1fr) auto).
- V3 (s5.cjs): while loading, and with all 11 files failing (pill "Loading"), Latest says "Nothing was extreme in the last 24 hours." lists.ts:26 judges only an empty list.
- V4 (s12.cjs): HYPE RSI 1h, 1D pressed: line "Now 10.2 Last close 9.0 Lower than 99% of the last 300", pane under it 21.5. index.ts:73-77 detail() is the column's; head() names no timeframe.
- V5: no pointer hold in src/board; only contextmenu (index.ts:86,89). Pattern Scan has it: pattern_scan/src/chart.ts:45 HOLD_MS. CDP long touch: 0 contextmenu events (Chromium emulation, says little about Android).
- V6 (s6.cjs): finger drag, pinch, axis drag: view 452.5..532.5 before and after. chart-zoom.ts:181,622,638 leaves touch out; page scroll and tap crosshair work.
- V7 (s6.cjs): 390x664: after a tap on a cell the chart head is at y=685, plot 796 (window 664). After a Latest row: chart title at y=-314.
- V8 (s3.cjs, s9.cjs): 999 -> 99.9; -5, 0, 10 -> 50; "95,5" and "97,5" -> 99.9 (field read 975); empty -> old value; condition 70 -> 5; each "Settings saved". rule.ts:12,48,52. keep accepts 100000.
- V9: inputs and selects 13px (computed), viewport without maximum-scale.
- V10 (s3.cjs): 1st dropped on 2nd: no change; 15th on 17th lands 16th; end strip refuses; a ticker on the last row lands before it. table.ts:76 always inserts before.
- V11 (s5.cjs): press BTC 21:00 in the map: BTC chart, view 353.5..433.5 = newest candles. lists.ts:39.
- V12: see report text and pictures.
- Performance (s10.cjs, other auditors running): table filled 1.0-1.2 s, live 1.4-1.8 s; phone CPU x4 1.5-1.6 s and 2.0-2.1 s (the throttle does not slow the worker); press to chart 32-252 ms, x4 130-320 ms; menu 7-34 ms; long tasks while live in 8 s: none at x1, 1-4 of 60-252 ms at x4. 31 columns: no long task and no layout shift in 6 s.
- Contrast (s11.cjs): no text of the tab under 4.5:1, light and dark (chart price chip not measured).
