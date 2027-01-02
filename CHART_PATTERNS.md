# Chart patterns: how the engine works end to end, and how to add a pattern

The user, 2026-12-18 (EXEC-CHART-PATTERNS PS-D1): "to ensure bahwa how the machine works, harus well documented terkait
dengan screener ini. Arahnya adalah kalau kita menambahkan pattern baru, workflow dan lain-lain untuk build that new
pattern harus bisa dilakukan dengan cara yang sama. Sama seperti we generate current patterns yg sudah di refine." Read
this before adding, changing or removing a chart pattern (a type of the engine, a family, a threshold, a mark) or what
shows one (the Pattern Scan page, the Terminal's indicator I68, alerts, the Backtest), and update it in the same commit as
such a change. The decisions behind every rule below, in the user's words, are in `EXEC.md` EXEC-CHART-PATTERNS (CP1-CP74,
PS-R1-PS-R14); the industry standards with their sources in `verification/chart_patterns/reports/pattern_standards.md`.

`scripts/tests/test_chart_patterns_doc.py` fails when a type of the engine (`apps/edge-bff/chartpatterns/src/types.ts`
`PATTERN_TYPES`) has no row in section 4, or a row names a type the engine does not have.

## 1. What it is

One pure TypeScript engine, `apps/edge-bff/chartpatterns/src`, finds chart patterns in one stock's bars of one timeframe.
It is written once and read by every place that shows a pattern:

| Where | What it does with the engine | Stage |
|---|---|---|
| Pattern Scan page (`apps/edge-bff/pattern_scan`, tab `pattern_scan`) | the market's patterns on 15m, 1h, 4h and 1D, a heatmap, filters, a table, the chosen pattern's chart | released (EXEC-LIVE-PARITY stage 3, 2026-12-27): Paid; a visitor and Free see its lock |
| pattern-worker (`apps/pattern-worker`) | scans every stock of a timeframe for the page | private service |
| edge-bff (`apps/edge-bff/app/pattern_scan.py`) | stores every finished scan, answers a Screen from it, runs the scheduled scans (11:00, 15:00 and 20:30 WIB), the port of new patterns | both sites, one table: a slot is scanned once |
| Terminal indicator I68 "Chart Patterns" (`apps/edge-bff/terminal/src/calc/edgeIndicators.ts`) | draws the patterns on the chart of any timeframe (the types ticked in its settings, by Status); outputs `breakout_up`, `breakout_down` of the ticked types | released (EXEC-LIVE-PARITY stage 3), Terminal only (CP55 B) |
| Alerts (`apps/alert-worker`, `apps/edge-bff/shared/alert-output-kinds.json`) | none: I68's two outputs are entered as `none`, no alert (the user 2026-12-18, UD451) | closed |
| New Screener and AI Screener (`apps/screener-table/src/patterns.ts`, `apps/edge-bff/app/pattern_table.py`) | each type as a condition with its stage, read from Pattern Scan's newest Strict scans, handed over as rows; no pattern is computed there | New Screener released, AI Screener lab (the beta's admin) |
| Backtest | not yet (F5) | — |

The engine never decides what a pattern means for a trade: every name on a page says "Potential …" (the user
2026-12-17), and no score is shown (CP50 A, "Ok locked"); the only quality marks are `textbook` and `lowerTimeframe`
(section 5).

## 2. How the engine works

Entry point: `engine.ts` `scanPatterns(bars, config)`; the life cycle and the time are `core.ts`; the shapes are the
families. Pure module: no DOM, no Node API, no clock.

1. **Bars in.** `{T, O, H, L, C, V}` of one stock and one timeframe, oldest first. `T` holds each bar's key (a daily key
   `YYYY-MM-DD`, an intraday key with its time); every price that leaves the engine is a real one.
2. **Pivots** (`pivots.ts`). A pivot of scale `s` is the highest high (or lowest low) of `s` bars on each side; it is known
   only `s` bars later. The profile's scales are 2, 3, 5 and 8. The swing view alternates highs and lows per scale.
3. **Candidates** (`Detector.propose`, one file per family). At the bar a pivot becomes known, each family proposes the
   structures that end on it (its points, its lines). Every family is written once, for the side that breaks UP; `core.ts`
   runs it a second time on the mirrored bars (highs and lows swapped, prices negated inside the engine) for the side that
   breaks down. That is why every shape has an up type and a down type.
4. **Checks.** Each family's rules (`check(rule, value, op, limit)` against the profile's thresholds) pass or reject a
   candidate; rejections are kept for diagnostics.
5. **Life cycle, bar by bar** (`core.ts`): `forming` (the rules pass, the last point still moving) → `awaiting` (the
   structure has stood for its scale's bars) → `confirmed` (a close beyond the family's breakout line: the breakout, the
   target, the invalidation and the height are frozen at that bar) → `reached` (target), `failed` (invalidation),
   `expired` (no breakout in time, or no outcome within `maxOutcomeBars` 60) or `ambiguous` (target and invalidation in one
   bar). A target at or below zero is null (CP13).
   - **What every breakout keeps to** (`core.ts` `step`, for every family; CP251): the breakout line stands beyond the level that
     ends the pattern (its invalidation), else the pattern waits: a tight flag's falling line that had run past its own low gave a
     bullish breakout on a new low, 5 to 10% of the tight flags shown (ERRORS M1432). Two figures nearer than a billionth of themselves are one (`TIE`),
     so a price exactly on a line or a limit reads the same for a type and its mirror. A short continuation breaks out only when a
     bar before has shown it (`Detector.shownFirst`). `tests/consistency.test.ts` holds these on made-up walks.
   - **How a pattern ended** (`outcome.ts`, CP83, the user 2026-12-18: "reached failed expired dan not breakout mesti
     dipecah", "Setuju usulan"): `endKind` reads the stage with whether the breakout was confirmed: `reached`; `failed`
     (ambiguous too) or `expired` after the breakout; `no_breakout` when it ended before it, whatever its stage (failed: it
     broke the other way; expired: it ran out of time). `endReason` gives the engine's reason (`flags.deadReason`) in plain
     words in the pattern's direction (a bearish pattern's "lower line" in the flipped view is the chart's upper one).
     `tests/outcome.test.ts` reads every reason the engine's files give and fails when one has no words, or words outlive
     their reason. I68 and the pattern-worker (so the Pattern Scan page) read both; neither shows a target or an
     invalidation for a pattern that did not break out.
   - **The bar that ends a pattern before its breakout** is not its last low (ERRORS M959): `over()` judges the shape with
     that bar's low, and when it ends the pattern the last low, its time and the structure's completion go back to what
     they were, so the ended pattern's anchors and levels are the structure's own (SSIA daily: a falling wedge closed below
     its lower line and took that bar's low as its last low: a target of +99.8 % and an invalidation of 1,335).
6. **Causality.** At bar t the engine knows only bars up to t: a pivot is used from the bar it is known, indicator series
   are the Terminal's causal formulas (`terminal/src/calc/indicators.ts` `F`), the last point of a structure is the running
   extreme, and a breakout that happened before its structure was known ends the candidate. `causal.ts` `knownBy` is the
   one definition the tests compare (the causality probe cuts real bars at t and compares).
7. **One pattern per move.** Patterns of one family and direction that share a group (for the flags, the pole's end) are
   duplicates of the first confirmed; the others carry `duplicateOf`. Of two readings of one top that differ in the
   pole's start, the one from the farther start is shown, before the breakout as at it (CP204 (5), the user 2026-12-25;
   ERRORS M1337: before, the pole and its target could change on the breakout bar). Before a breakout, a reading that has ended
   (failed, expired) never stands before one of the same group that still lives (`core.ts` `rank`, every family; ERRORS
   M1301, M1325; the user 2026-12-25: "keluarga pola juga"). Families do not merge each other: a tight flag and a
   channel flag on the same pole are both reported (how often: not measured). A family may also name the points that make
   a reading the pattern it is (`Detector.same`, ERRORS M1311): the double and triple family (the head and shoulders
   included) names its tops or bottoms, so two shown readings of one type with the same tops or bottoms and another bar
   as a neckline point are one pattern; the earlier breakout stays shown, then the group's own order, and the other
   names it with its group. A reading already hidden in its group hides no other (EXEC CP158). The consolidation family's group is the
   pattern's last point (CP98, the user 2026-12-19: "Pilih B"): a wedge whose lines pass over swing points and a triangle
   or another wedge ending on the same last low are one structure, one pattern. Of the drawings of one wedge that break
   out at the same bar, the one shown holds the price best (`fit`, CP140): the fewest closes outside its lines from its
   first point to its last, then the most swings touching a line, then the longest; the breakout bar and the signal are
   the same whichever is drawn. A close at most `wedge.lineTol` of the width past a line stands on it (CP142: 3.1%,
   derived from the user's screenshot cases by `scripts/chart_pattern_limits.py` `line_tol`; with none, one close 1.7% past
   the line hid ANTM daily 2018, the user's wedge, behind a small one inside it).
8. **Out** (`types.ts`): per pattern its type, direction, stage, anchors (role, index, key, price, kind, when known, in
   time order; a reversal's first is `lead_in`, CP82: the start of the leg into its first bottom, for a chart to draw and
   read by no rule; `times.start` is the anchor after it), lines, levels (breakout, target, invalidation, height), times (start, first seen, complete, confirmed, outcome),
   metrics, flags (marks), fingerprint (indicator values, never a gate) and checks. `patternSignals` gives the
   Screener-style series (1 on the bar a type's breakout is confirmed).
9. **Bar length.** The engine reads the bar length from the bar keys (daily, or the usual gap between intraday keys); a
   family may need bars of a minimum length in the profile (CP68 A, the user 2026-12-18: tight flags only on bars of one
   hour or longer: "tight kita exclude untuk time frame di bawah 1 jam", "No, terminal juga tetap hide it"). A pattern
   marked Lower TF is likewise none on bars under one hour (CP214, the user 2026-12-25: "Indikator lower TF itu paling
   kecil harus 1 jam, tidak boleh di bawah 1 jam"; the profile's `minBarMinutesLowerTf`, core.ts `tooSmall`): it is not
   listed, fires no event and no signal, and hides no other reading; one that grows past the mark is listed from that bar.
10. **Time.** Every candidate is read at every bar, so the core asks `passes` (every rule passes: the rules that read few
   bars first, one list with `gates`, `Rule` in core.ts) and states the checks once, for the bar they were last read at;
   a rule that reads the whole pattern is written as a function in that list (ERRORS M1339).

The profile (`config.ts`) holds every threshold, validated (`configProblems`) and hashed (`configHash`): `FLAG_V0` is
**Strict** and `FLAG_V0_LOOSE` is **Loose** on the page and in I68.

**A stock back after a long suspension** (UD670, the user 2026-12-27: "Pasang semua saran"; ERRORS M1478): after more than 60 market days without a bar the worker hands the engine only the bars from the day the stock came back
(`apps/edge-bff/screener/src/core/restart.ts`, `patterns.ts` `runPatternChunk`), on every timeframe. The engine itself is unchanged. WSKT, one day after 3.5 years, had five Strict rows of 2022 and 2023 before it.

**The engine's identity** (CP71 A, the user 2026-12-18: "A ya") is derived, never raised by hand: the pattern-worker's
`src/version.ts` `chartPatternsVersion` hashes every file of `apps/edge-bff/chartpatterns/src` (the folder walked whole,
its subfolders too, so a new file is covered without a list) and every module outside it that those files load at run
time, followed through their own imports (today the Terminal's formula file `terminal/src/calc/indicators.ts`, whose ATR,
Bollinger, Keltner, RVOL, EMA, ADX and RSI the engine reads), in path order, each as its path, NUL, its byte length, NUL,
its bytes: `cp-` and the first 16 hex of the sha256, e.g. `cp-9f86e2d6bb487a76`. The profiles are `config.ts`, so a
threshold is covered. It is the `engine` of every result of the worker, the key edge-bff stores the results by and a part
of the worker's scan key (with the profile's `configHash`); `/health` names it `chart_patterns`. So a change of any
threshold, of the engine's code or of a formula it reads is another identity: stored scans of the old one are stale and
scanned again (CP60 B), and the Backtest tripwire (section 7) moves. It replaced `ENGINE_VERSION` of core.ts (`cp-0.2.0`,
raised by hand, which a change could forget). The engine itself carries no identity (it cannot read its files: it runs in
the browser for I68); its result's `engine` holds the profile and its `configHash`. The worker's row rules
(`apps/pattern-worker/src/patterns.ts`: which patterns are kept, the rounding, the ratios) are part of it too
(`ROW_RULES_FILE`), with what they load from edge-bff's folder (`shared/candle-pack.ts`: the candles kept with a result), so a
change of them also makes the stored results stale.

## 3. Where it runs and how a scan is shared

- **pattern-worker** loads the newest publication (terminal-api `/state`, the market-wide `price` file and the
  `intraday-{tf}` files of 15m, 1h, 4h: the newest 1,500 bars of each stock), scans one timeframe and one profile in chunks
  on its threads, and answers `POST /v1/patterns` (202 with progress, then 200 with the rows). It answers scans only: its
  route of one stock's bars for the chart was removed 2026-12-18, since the page reads the candles from the published
  files (CP70 B, below). It sleeps when idle (Railway Serverless; its `/state` poll pauses after `PATTERN_IDLE_POLL_S`).
- **Stored results** (edge-bff, `edge_bff.pattern_scan_results`): one per timeframe, profile, data version (the hash of
  the files the scan read) and engine. They are shared by every person: a Screen whose data has not changed is answered
  from them at once, without the worker (CP72 (c), option 1); a scan runs only for data the scheduled scans have not
  reached yet, or after an engine change. Scans asked at the same time are one scan (CP56).
- **Scheduled scans** (`PatternScanLoop`, PS-R13, the user 2026-12-18: "Scan juga bukan dilakukan per jam, tapi dilakukan
  setiap jam 11 dan setiap jam 3 Ini adalah jadwalnya. Di luar jadwal itu, maka kembali ke poin 1"): at 11:00, 15:00 and
  20:30 WIB, Monday to Friday (`SCHEDULE_WIB`; 20:30 since 2026-12-27 for the AI Screener, after the evening's prices, UD929), it reads `/state` and scans every timeframe the publication serves with both
  profiles, Strict first then Loose (CP72 (b) "seluruh"), each one only when its newest result is not of the newest data
  and engine, so a slot whose data did not change wakes nothing; then it stores it and writes the port's events of new
  patterns and new breakouts (`edge_bff.pattern_scan_events`, sent signed to `PATTERN_SCAN_EVENT_URL` when set, CP57).
  A slot missed while edge-bff restarted is run once when the loop starts, read from the table (`CONTRACT.md` section 4).
  Outside the schedule only a Screen scans.
- **The page** reads the stored results when it opens (`GET /stored`: PostgreSQL only, never the worker; PS-R12, the user
  2026-12-18: "visiting the pattern scan page harusnya tidak membangunkan worker. hanya melakukan klik screen now (1) yang
  akan membangunkan dan menjalankan screen"); only the Screen button reaches the worker, which a sleeping worker is woken
  by (edge-bff's wake transport); the page screens only when the person presses Screen or Alt+S, and it opens on 15m, 1h,
  4h and 1D (PS-R14). Its chart draws the candles of the pattern's own timeframe or of another
  one (Candles 15m / 1h / 4h / 1D, CP65) from the stock's published files, through terminal-api `/api/terminal/v1/bundle`,
  the Terminal's own path, decoded by the same code (`shared/price-rows.ts`; CP70 B, the user 2026-12-18: "B"), so the
  chart works while the worker sleeps. Since CP241 (2026-12-26) the scan also keeps the candles each chart's first view needs
  (`edge_bff.pattern_scan_candles`), read for the rows in view before a click, so a click draws at once; the published files
  are read once the pointer is on the chart. A row clicked shows the pattern at about a quarter of the chart's width: three times
  its length of history before it, at least 60 candles, or what the stock has (EXEC-REFINE-23DEC D5, UD516, the user
  2026-12-23: "B: Pola mengisi sekitar seperempat lebar chart, minimal 60 candle sejarah"; `pattern_scan/src/model.ts`
  `homeX`), on every timeframe; the resets give this view back. A person's own pole start is kept in the account preferences (CP62 2B; storage key
  `edge.pattern_poles`).
- **I68** runs the same engine in the browser on the chart's bars; no alert reads its two outputs (UD451). Its settings (the
  user 2026-12-18: T-R1, CP73 A and "yes"; T-R2; CP74 A; mockup `verification/pattern_scan/mockup_i68_settings_v2.html`):
  - **Show**: Every pattern (the default since CP74 A) or Recent, one per move (the three newest of the last 260 bars).
  - **Status** (a select since CP83; six did not fit the pill): All, Active (forming, awaiting, confirmed), Reached
    (target), Failed (invalidation after the breakout, ambiguous too), Expired (no outcome in time after the breakout), Not
    broken out (ended before any breakout: it broke the other way or ran out of time; no target, no invalidation on its
    card, its reason in plain words there). The drawing only: an output is known at its breakout's close, a stage only
    later (the look-ahead gate).
  - **Patterns**: the 32 types in the page's 6 families, everything ticked by default, the quick choice All · Bullish ·
    Bearish · None. An unticked type is neither drawn nor counted in the outputs (the registry's `hidden_types`, the
    unticked ones). Duplicates are left out first, as the worker does.
  - A chart saved before (Direction Bullish or Bearish; Show "Active only") reads as the matching column unticked, and as
    Recent, one per move with Status Active (the registry's `was`, `terminal/src/data/typeChoice.ts` `migrateParams`).
  - **No Textbook filter** (CP95, the user 2026-12-20: "Bagian terminal fully remove di bagian settingsnya"): every pattern shows;
    the Detection profile (Strict, Loose) stays. A chart saved with `textbook_only` on reads it as nothing (every pattern drawn
    and every breakout an output); the card no longer names the Textbook mark.
  - The legend: "Chart Patterns (Every pattern, Reached, 27 of 32, Strict)" (Status only when not All).
  - **Areas** (CP80, the user 2026-12-18, option 2: "Semua pola diberi arsiran. Continuation dan Tight flag diarsir di
    bagian koreksinya, dan pola yang tidak disorot tidak dipudarkan sekeras sekarang, misalnya tetap minimal 8%"): every
    pattern drawn but a measured move has an area, as on the Pattern Scan chart: between its two lines (triangles, wedges,
    rectangles, channels, flags, pennants; from the later of the two lines' first touches since CP90 (2), the wedges' from
    each line's own as before), else its points closed to the breakout line. A tight
    flag and a continuation wave have none since CP89 (below); their pullback's area of CP80 is withdrawn. The pattern
    clicked or under the pointer 22%, an active one 14%, a closed one 9%, none below 8% (`terminal/src/app/cpArea.ts`;
    before, another pattern in focus faded an area to 22% of its own, as little as 1%).
  - **Drawing** (CP82, the user 2026-12-18 after two reference pictures: "chart pattern masih kurang yang di terminal,
    tulisan target dll.. bandingkan dengan SS terlampir for every pattern"; mockup v1
    `verification/pattern_scan/mockup_i68_drawing_v1.html`, its recommended switches: "Pakai rekomendasi"): one colour per
    family (Flag and pennant `#e8890c`, Continuation `#7928ca`, Sideways channel `#a16207`, Triangle and
    rectangle `#2962ff`, Reversal `#0e8f7e`, Cup `#c026d3`; `terminal/src/calc/edgeIndicators.ts` `CP_FAMILIES`, the one place);
    lines 2 px, solid where the price drew them (the zigzag, a pole, two-line shapes' boundaries, a reversal's lead-in
    leg) and dotted where projected (the neckline or rim carried to the breakout bar, the leg from the last
    point to the breakout, the target); two-line shapes from their first touches to the breakout bar or the apex, their area
    from the later of the two touches (CP90 (2), the user 2026-12-19 on the before/after page: "ganti dengan your proposed
    kecuali yang diatas": a left edge from one line's first touch to the other's shaded the move into the pattern; the
    falling and rising wedge kept as they were, "keep as is"); a
    reversal's area from where its lead-in leg crosses the neckline; labels 26 px with 13 px semibold text: "Potential
    <Name>" without an arrow above the first point, "Bottom 1", "Head" ... under a low and over a high, "Target" without
    its price at the end of a 28 px run; no invalidation and no breakout dot (both levels stay in the hover card). The
    Style switch `levels` is named "Target"; the Style tab's Opacity dims every area, line and label by the same share
    (ERRORS M1412, 2026-12-25; it did nothing before). Painted by `terminal/src/app/cpDraw.ts`; tests
    `terminal/tests/calc/chart_patterns_draw.test.ts` and `chart_patterns_paint.test.ts` on 32 of the mockup's synthetic
    instances (`cp_instances.ts`). The lead-in's start is the engine's (`reversal.ts` `leadIn`, profile `leadInSpan` 1.4,
    `leadInMinBars` 5): the reading the mockup drew, near the pattern.
  - **Measured moves** (CP89, the user 2026-12-19 on the MAPA daily continuation down, with a sketch: "Opsi D tapi yang di
    draw hanya garis merah saja"; CP90 (1) the tight flags with them): a continuation wave and a tight flag are drawn as
    their pole (solid), their breakout line (dotted, from the pole's end to the breakout bar) and the target as a dotted leg
    from the breakout to the target's level, its run half the breakout line's (3 bars at least), "Target" at its end (where
    the leg leaves the plot, "Target ↑"/"↓" at the edge there). No correction line and no area: the engine keeps two points
    of the correction (`core.ts` wave), and drawn straight and closed to the breakout line it made a triangle the price did
    not draw. The pointer finds them near their lines. Before/after page (made-up bars, outside Git): scratch
    `ba/i68_sebelum_sesudah.html`; mockup `verification/pattern_scan/mockup_continuation_display_v1.html`.
  - **The price axis** (CP84 (1), the user 2026-12-19: "A. Sumbu dilebarkan sampai target", with the Pattern Scan page's
    limit, "A — Pakai aturan A2"; illustration `verification/pattern_scan/mockup_cp84_choices.html`): the auto-fitted price
    axis takes the targets of the active patterns whose breakout bar is in view (hidden and ended ones left out, and none
    with the Style switch Target off), nearer targets first, while the range with them spans at most 1.3 times the candles'
    in view (`terminal/src/app/cpDraw.ts` `cpAxis`, the page's `homeY` rule; the candles' lows and highs, their closes on a
    line or return chart, in the chart's unit). The library merges that range with the candles' inside the price series' own
    fit, so it takes the series' room (8 % above, 22 % below for the volume; `app/chart.ts` withRoom) and glides as any
    auto-fitted axis (CHART_INTERACTIONS C15); a price axis the person stretched stays as they set it. A target farther than
    that keeps the axis: its dotted line runs to the plot's edge and "Target ↑" ("Target ↓" for a bearish one) waits at the
    top (bottom) edge, 6 px before the target's x. The target labels keep clear of the chart's notes at its top right ("1H
    history … · Data through …"): the edge label a step of 30 px further in, a label in the plot on the other side of its
    line. In mockup v1's 36 card windows the limit takes 5 of the 24 targets outside the candles' range and leaves 19 at the
    edge (`terminal/tests/calc/chart_patterns_hide.test.ts`).
  - **Labels with no free place** (CP84 (2), the user 2026-12-19: "B. Dibiarkan menimpa (seperti sekarang)"): a point's
    label or the pattern's name keeps its first place over another label, an exception to C10 (`CHART_INTERACTIONS.md`,
    the I68 row). The legend at the chart's top left is no place a label avoids either (CP90 (3), the user 2026-12-19 after
    an illustration of labels that slid right past it: "ga penting sumpah, leave as is. Opsi B — Satu aturan untuk semua:
    tidak bergeser"): a pattern near the top left may have its name under the legend; it can be hidden (CP85).
  - **The selection** (CP85, the user 2026-12-19 on mockup v1: "kalau patternya di klik, maka akan on selected state for that
    pattern, which akan menghighlight warna dll dan meredupkan pattern yang tidak selected. unselected adalah kalau user klik
    area chart patternya lagi"): a click on a pattern selects it (lifted, area 22 %); every other pattern is then muted (the user
    2026-12-19: "bukan hanya warnanya tambah contrast, tapi warna lain harus termute"): grey `#a3a3a3`, area 5 %, lines at 35 %,
    no labels, no target (`terminal/src/app/cpArea.ts` `cpMuted`), while a pattern only under the pointer fades the others in
    their colours (CP80, area at least 8 %);
    the selected pattern draws a target even when it ended (CP88, the user 2026-12-19: "Pakai opsi B"): its own when it
    broke out (reached, failed, expired), the one it would have had when it never broke out, worded "Target if broken"
    (`cpDraw.ts` `cpShownTarget`; the drawing's `ifTarget`), and only that target widens the axis while it is selected;
    a click on the selected pattern clears it (Esc too); a click on another selects that one; a press dragged more than 5 px is
    a pan, never a click. CP92 (the user 2026-12-20; mockup `verification/pattern_scan/mockup_i68_select_cp92.html`): a click
    outside every pattern clears the selection ("selain klik ESC, klik ke area lain will auto deselect"; before: kept); Ctrl (⌘)
    + click adds a pattern or removes a selected one ("CTRL klik kiri ke area lain akan menambah selected state"), every
    selected pattern in its colour with its labels and target; Lock beside Hide keeps a pattern selected through a click outside
    and Esc ("tambah saja di sebelah hide ini \"lock\""), a padlock after its name, the button reading Unlock, kept with the
    chart as the hidden list, per ticker and timeframe by its key ("Simpan bersama chart": `style.cpLocked`); Unlock lets it go
    (`terminal/src/app/cpHide.ts` `cpNextSels`, `cpLock`, `cpLockedOf`). The pointer finds a pattern on a label of it (its name,
    a point's name, its target; 6 px around), then on its area or within 6 px of a line, then anywhere in its box (from its
    first point to its breakout bar, between its highest and lowest point, its labels with it), the smallest box where boxes
    overlap ("Bisa dilakukan dengan mengklik label. Atau simply just hover ke area"; `cpDraw.ts` `cpHit`). An ended pattern
    that broke out draws its target thin and grey without a label when it is not selected ("B — Tengah-tengah"; it widens no
    axis); one that never broke out draws none. CP93 B (the user 2026-12-20: "B"): the pointer on a pattern shows its card only: it lifts nothing, fades no other pattern and brings no button; the highlight, the labels of an ended pattern and Hide/Lock come with a click (before: the hover lifted it, CP80, and brought Hide, CP85). The selected, the locked and the hovered patterns are found again by their key
    when the drawing is computed again (new bars, a setting).
  - **Hide** (CP85, answers (1) A "Pola ini saja: hanya gambarnya yang hilang dari chart. Sinyal dan alert tidak berubah",
    (2) A "Tombol kecil ... Tombol itu diam di tempatnya, jadi bisa diklik", (3) B "Disimpan bersama chart"; mockup v1
    `verification/pattern_scan/mockup_i68_hide_v1.html`): the pattern under the pointer, or the selected one with no hover
    (the touch path: a tap, then Hide), has a Hide button (an eye with a stroke and "Hide", 26 px) at the end of its name
    label, before the label where the plot ends; its tooltip "Hide this pattern from the chart · signals and alerts stay on".
    On the way to the button the pointer may cross another pattern: one takes the hover from another only after the pointer
    rests on it 250 ms, and off a pattern the hover stays while the pointer moves and 220 ms after it rests (`CpHover`); the
    card goes under the pointer where it would cover the button. Hide takes the pattern's drawing off the chart and out of the
    pointer's reach at once (the outputs, the Backtest, the Screener and the alerts are untouched: the list is no parameter),
    clears its selection, and shows "<name> hidden · Undo" at the foot of the plot for 5 s.
  - **The hidden list**: the legend row's chip "N hidden" opens "Hidden on this chart  <TICKER · TF>" under the row: each
    hidden pattern with its colour, name, dates (its start to its breakout, end or newest bar) and stage ("Not drawn with
    these settings" when a Status or Patterns choice leaves it out), and Show; the footer "Saved with this chart. Signals and
    alerts stay on." with Show all; Esc or a press outside closes it. It is kept in the I68 entry's style,
    `style.cpHidden = { "<TICKER>|<TF>": [{ k, n, c, t0, t1 }] }`, saved with the chart's indicators (`ml.ind.v1`, which the
    account and a saved layout keep; never in a preset); `k` is the engine's pattern id, its type and the bar keys (dates, or
    dates and times) of its points (`double_bottom:2019-09-18:2019-10-02`), never their indices, so a pattern stays hidden
    as bars are added and the oldest leave the window. The settings window's Reset keeps the list (it is no field of that
    window; Show all is its reset).
  - Check: `verification/terminal_api/terminal_look/i68_settings_check.mjs` (synthetic rows, the lab build), and
    `i68_hide_check.mjs` beside it (the hover and its button, Hide, Undo, the list, a reload, the selection, the axis, a pan
    frame, the pictures beside mockup v1 and the CP84 illustration).

Contracts: `verification/pattern_scan/CONTRACT.md` (the worker, edge-bff's routes, the page);
`PAGE_LOAD_ARCHITECTURE.md` (the wake); `apps/pattern-worker/README.md` (variables, deploy).

## 4. The pattern types

All levels are frozen at the breakout. A down type is the up type's mirror: read "high" for "low" and "above" for
"below". Height `M` is what the target adds to the breakout line, times `targetK` (1 in both profiles), or times
`poleTargetK` (0.8 in both profiles) where the height is a pole: the flags, pennants, tight flags and continuation waves
(CP69 B, the user 2026-12-18: "Mungkin untuk yang sifatnya pole, targetnya kita potong
80% deh dari breakout. Just to be safe."; the detector's `measure` says `pole: true`). The page's own target from a
dragged pole start moves by the same factor (`pattern_scan/src/model.ts` `POLE_TARGET_FACTOR`, held to the profiles by
`scripts/tests/test_chart_patterns_doc.py`).

| Type | Family (file) | Points | Breakout | Target | Invalidation | Marks |
|---|---|---|---|---|---|---|
| `bullish_flag` | flag (`flag.ts`) | pole L0-H1, channel H1-L2-H3, last low L4 | close above the upper line (H1-H3) | line + 0.8 × pole | the channel's lowest low | `textbook` (strict standard, never from a band pole), `volumeDriesUp` kept as a neutral fact (CP49) |
| `bearish_flag` | flag (`flag.ts`) | mirror of `bullish_flag` | close below the lower line | line − 0.8 × pole | the channel's highest high | `textbook` as `bullish_flag`; no `volumeDriesUp` (the profile's `volumeDriesUpMax` names the bullish types only) |
| `bullish_pennant` | flag (`flag.ts`) | pole, then converging lines (the width shrinks by `pennantMinConverge`) | close above the upper line | line + 0.8 × pole | the pennant's lowest low | as `bullish_flag`; one of flag or pennant per pole end |
| `bearish_pennant` | flag (`flag.ts`) | mirror of `bullish_pennant` | close below the lower line | line − 0.8 × pole | the pennant's highest high | as `bearish_flag` |
| `bullish_tight_flag` | tight_flag (`tightflag.ts`) | pole, then ONE pullback (no second swing high) | close above the pullback's falling edge (least squares of its highs, raised) | line + 0.8 × pole | the pullback's low | `textbook` = a pause of 7 bars or more (CP32, CP33); none on bars under 1 hour (CP68 A) |
| `bearish_tight_flag` | tight_flag (`tightflag.ts`) | mirror of `bullish_tight_flag` | close below the pullback's rising edge | line − 0.8 × pole | the pullback's high | as `bullish_tight_flag` |
| `double_bottom` | reversal (`reversal.ts`) | (lead-in L0, drawn only) B1, neckline high N, B2; the limits are derived from the user's gallery answers and screenshot cases, never typed in (CP102: `verification/chart_patterns/labels/`, `scripts/chart_pattern_limits.py`, `src/calibration.ts`): the last two bottoms `minSeparation` bars apart or more, the last bottom past the first by at most `maxLastPast` and short of it by at most `maxLastShort`, the decline since the price was last below B1 at least `dtMinPriorTrend` heights, the height at least `dtMinHeightAtr` ATR, the breakout within `dtMaxFormationBars` of B1 and `dtMaxWaitBars` of B2; the shorter of the first and the last leg at least `dtMinLegRatio` of the longer, and the last leg at most `dtMaxLastLegAtr` bars for each ATR of height (CP132); the hump between the two bottoms at least `dtMinHumpBars` bars wide, from the first to the last bar between them whose high reaches its upper half (CP159: the user's sketch on gallery R8, with the triple's lengths below); a leg may pass over up to 2 smaller swings inside it (`maxSkip`) | close above the neckline | neckline + (neckline − lower bottom) | the last bottom (B2) | — |
| `double_top` | reversal (`reversal.ts`) | mirror of `double_bottom` | close below the neckline | neckline − height | the last top | — |
| `triple_bottom` | reversal (`reversal.ts`) | (lead-in L0, drawn only) B1, H2, B2, H4, B3; the double's derived limits, and the middle bottom within `extremumTol` of the first and of the last, the two neckline highs within `necklineTol` (both derived, CP102); the lengths of the user's sketch on gallery R8 (CP159: "panjang A B, Y dan X1 X2 juga diperhatikan, on equal footing with other fingerprint"): every two neighbouring bottoms at least `dtMinPairBars` bars apart (`minSeparation` reads the last two only), the shorter of the two distances (A, B) at least `dtMinPairRatio` of the longer, the narrower of the two humps (X1, X2) at least `dtMinHumpRatio` of the wider, the outer legs (Y) being the double's two legs; derived like the others, so a limit stays open while no refused picture lies beyond the accepted ones; in Strict an unsure answer counts against a picture (CP159, the user 2026-12-24: "Strict tolak ragu"), which set `dtMinPairBars` to 7 there (6 unsure triples at 4 to 6 bars, every accepted one at 7 or more); a triple refused that way leaves its structure to the double drawn over its middle swing; the band of the user's sketch on gallery R9 (CP160: two lines A and B around the tops, "kalau bisa titiknya sejajar jangan ada yang lebih dari A sendiri, atau lebih rendah dari B sendiri"): the three bottoms within `dtMaxBand` of the height of each other, the highest against the lowest (check `bottoms_in_band`, the fingerprint's `bottoms_spread`; the checks above read them two by two), derived like the others. Gallery R10 (CP161) showed the 20 triples accepted in R1 to R8 with the widest band again: 7 accepted again, 9 unsure, 4 named another pattern, and the user: "hanya untuk triple top/ bottom we have to be straight ... tidak boleh 1 titik lebih tinggi/ rendah dari yang lain, ataupun kalau boleh, jarkanya harus sangat strict". With those answers the script cuts at the middle bottom (`extremumTol` 0.194 to 0.162 in Strict, 0.203 to 0.164 in Loose) and leaves `dtMaxBand` open (1): the triples accepted again at 0.16 to 0.23 stand against a tighter one (ERRORS M1314). With gallery R11's answers (CP162: 14 of 24 fresh triples accepted) the cut is the band's own: `dtMaxBand` 0.179 (Strict) and 0.181 (Loose), `extremumTol` 0.179 and 0.25. The user asks for the two neckline points near each other (R11 pictures 3, 4 and 13, three textbook drawings), and accepted triples at the same difference held `necklineTol` at 0.334 while Strict kept every accepted picture. Since CP164 (the user 2026-12-24: "Aturan mayoritas") Strict follows the majority where the answers are mixed (section 6, step 6): `necklineTol` 0.308 there (7 unsure or refused triples beyond it, 3 accepted) and `dtMinPairBars` 11 (6 against 3); Loose keeps 0.4 and 1, so it still shows the six accepted triples Strict gives up. **A second way to pass (CP167, the user 2026-12-24: "Terkuat (8 gambar) ini sebenernya valid, kalau diliat di lower TF... cara how you detect it ini saja yang ditambahkan on top of existing engine").** A triple is reported when it passes every derived limit of its profile or every limit of a second set (`config.ts` `tripleSecond`, `calibration.ts` `REVERSAL_TRIPLE_SECOND`; null where the answers give none): a small or tight triple after a large move, which the first limits refuse for its size and spacing. The second set is derived by the same script and rules from every answered triple the first Strict limits refuse, each limit starting from its value in force (`chart_pattern_limits.py` `triple_second`): on today's answers the distance between tops or bottoms opens to 4 bars, the least height to 1.645 ATR and the band to 0.25, while the move before the first top or bottom must be at least 2.155 heights (the majority rule: 10 unsure or refused triples below it against 4 accepted) and the whole formation at most 68 bars. Both profiles use this one set: the answers hold no blind picture of a small triple after a weak move, so a set of Loose's own (which ignores unsure answers) would open there. The limits that end a candidate (`dtMaxFormationBars`, `dtMaxWaitBars`, `maxLastPast`) are the looser of the two sets for `over`, and the way a triple passes by states the tighter one as a check of its own (`formation_bars`, `wait_bars`, `last_bottom_not_past`); the checks of a reported triple always state the limits of the way it passed by. The rules no answer derives (`maxInnerRebound`, `containTol`, `maxSkip`, the swing scales) are the profile's for both ways, and a double never reads the second set. A triple that passes only by the second way carries the mark `lowerTimeframe` (section 5; `reversal.ts` `marks`, CP170): the user on those pictures, "valid, kalau diliat di lower TF" | close above the higher of H2 and H4 | neckline + (neckline − lowest bottom) | the last bottom (B3) | — |
| `triple_top` | reversal (`reversal.ts`) | mirror of `triple_bottom` | close below the neckline | neckline − height | the last top | — |
| `inverse_head_and_shoulders` | reversal (`reversal.ts`) | (lead-in L0, drawn only) LS, H2, head (clearly lowest), H4, RS | close above the neckline H2-H4 (may slope) | neckline at the breakout + (neckline at the head − head) | the right shoulder | — |
| `head_and_shoulders` | reversal (`reversal.ts`) | mirror of `inverse_head_and_shoulders` | close below the neckline | neckline − height | the right shoulder | — |
| `ascending_triangle_up` | consolidation (`consolidation.ts`) | level highs, rising lows (4 or 5 points) | close above the upper line | line + the smaller of the width at the first bar and the pattern's own range (`consolidation.ts` `measure`) | the lower of the last low and the lower line at the breakout | — |
| `ascending_triangle_down` | consolidation (`consolidation.ts`) | an ascending triangle that breaks down (the mirror of a descending one) | close below the lower line | line − width | the higher of the last high and the upper line | — |
| `descending_triangle_up` | consolidation (`consolidation.ts`) | falling highs, level lows, breaking up | close above the upper line | line + width | as `ascending_triangle_up` | — |
| `descending_triangle_down` | consolidation (`consolidation.ts`) | falling highs, level lows, breaking down | close below the lower line | line − width | as `ascending_triangle_down` | — |
| `symmetrical_triangle_up` | consolidation (`consolidation.ts`) | falling highs, rising lows, breaking up | close above the upper line | line + width | as `ascending_triangle_up` | — |
| `symmetrical_triangle_down` | consolidation (`consolidation.ts`) | mirror, breaking down | close below the lower line | line − width | as `ascending_triangle_down` | — |
| `rectangle_up` | consolidation (`consolidation.ts`) | level highs and level lows, breaking up | close above the upper line | line + width | as `ascending_triangle_up` | — |
| `rectangle_down` | consolidation (`consolidation.ts`) | level highs and lows, breaking down | close below the lower line | line − width | as `ascending_triangle_down` | — |
| `falling_wedge` | consolidation (`consolidation.ts`) | both lines falling and converging by at least `wedge.minConverge` (near-parallel lines are a channel, CP132; the lower one falling by more than `levelTol` of the width: a level one is a descending triangle's); every leg between two points at least `minLegBars` bars (4), the last leg (last high to last low) at least `minLastLegBars` (4 in both profiles since the limits are derived from the answers, CP109; the user's U2 "Go" named 5: re-check rc1 B1-9, B3-1, ERRORS M1335); the last low at most 20% of the height above the low before it; every rule read at the bar the close leaves the wedge through its falling line (the lines and the last low fixed there), the close above the last high within 60 bars of it and within `wedge.maxWaitShare` of the bars spent inside (CP132); no run of bars longer than `wedge.maxEmptyRun` of the bars inside leaves over `wedge.emptyOver` of the width empty on one side (CP134, CP136); the last low follows the price until the breakout; a line may pass over up to 2 swing points that stay inside it (`wedge.maxSkip`, CP96 and CP97: the upper line through the first high and a later one, the lows likewise); every wedge limit, its size, length, width, one-side and containment ones too, is the wedge's own and derived from the user's gallery answers and screenshot cases (CP109: `labels/wedge.json`, `scripts/chart_pattern_limits.py`, `src/calibration.ts` `WEDGE_LIMITS`), apart from the triangles' (`consolidation.wedge`, CP195); its size is the farthest a confirmed low stands under the upper line, the first low before the first high included (CP140) | close above the **last high**, a level (not above the falling line) | last high + width | the lower of the last low and the lower line at the bar the close left the wedge through its upper line | — |
| `rising_wedge` | consolidation (`consolidation.ts`) | the mirror of `falling_wedge` (both lines rising and converging, the same rules mirrored: the last high at most 20% of the height below the high before it, the close below the last low within 60 bars of the close that left the wedge), breaking down | close below the **last low**, a level | last low − width | the higher of the last high and the upper line at the bar the close left the wedge through its lower line | — |
| `cup_and_handle` | cup (`cup.ts`) | left lip A, round bottom B, right lip C, handle of at least 10 bars and at least `namedHandleRatio` (0.1) of the cup's bars | close above the right lip's high | lip + depth | the handle's low | — |
| `inverted_cup_and_handle` | cup (`cup.ts`) | mirror of `cup_and_handle` | close below the right lip's low | lip − depth | the handle's high | — |
| `cup_breakout` | cup (`cup.ts`) | a cup with no handle to speak of | close above the right lip's high | lip + depth | the handle's (running) low | — |
| `inverted_cup_breakout` | cup (`cup.ts`) | mirror of `cup_breakout` | close below the right lip's low | lip − depth | the running high | — |
| `cup_short_handle` | cup (`cup.ts`) | a cup with a handle of 6 to 9 bars | close above the right lip's high | lip + depth | the handle's low | — |
| `inverted_cup_short_handle` | cup (`cup.ts`) | mirror of `cup_short_handle` | close below the right lip's low | lip − depth | the handle's high | — |
| `continuation_up` | wave (`wave.ts`) | two readings since 2026-12-20 (CP129, the user: continuation "kalau pendek sbg (potentially lower TF). Sekaligus ... mendetect pattern B ... sebagai continuation main TF"). The main timeframe's, type A (CP115, `wave.box.on` 1): a pole from the start of the whole move (the lowest low since the price was last above the pole's top, at most `box.lookback` bars back, moved on to the latest low within `box.eqTol` of the pole), at least `box.minPoleAtr` ATR, the move against it before at most `box.maxPriorMove` poles; then a sideways box, every bar after the pole's top: its span X at least `box.minBoxBars` bars and `box.minBoxPole` of the pole's bars, at most `box.maxBoxBars`, its low at most `box.maxBoxDepth` of the pole under the top, the slope of its closes at most `box.maxBoxSlope` of the pole either way, its top touched at least `box.minTouchTop` times and its bottom at least `box.minTouchBottom` times (the zigzag, CP120, CP121: a bar within `wave.box.touchZone` of the box's height of the line, touches more than `wave.box.touchGap` bars apart counted apart; the limits are derived like the others: the breakout line touched at least once, the far line not asked) (leaning further is type B: the flag, tight flag and pennant, CP111); the box limits are derived from the user's gallery answers and screenshot cases (CP113: `labels/wave.json`, `scripts/chart_pattern_limits.py`, `src/calibration.ts` `WAVE_BOX_LIMITS`); one pattern per breakout bar. Beside it, main's reading (a pole of pole.ts, a correction of any shape above the pole's start, from `wave.minBars` bars to `wave.maxBars`, and with the box reading on to `box.maxBoxBars`: the user, CP173, "bisa berjalan mendatar selama tidak menembus titik terendah atau tertinggi dari polnya"; a leaning pause of more than `wave.maxBars` bars was shown by neither reading until 2026-12-25, ERRORS M1326), its id ending `:ltf`. It shows a correction only while the blade is long enough against its handle (CP177, the user: "kepala cangkul itu panjang enough, baru ke titik dia terdetek oleh filter kita"; CP179 "A: lama dan dalam"; CP182 "A: sembunyikan dulu"): the blade runs from the pole's end to the price now, its reach the correction's bars over the pole's bars and how far the last close is below the pole's end over the pole's height, as one distance (check `correction_reach`, `wave.ts` `reach()`), at least `wave.minReach`. A short correction counts once it is deep, a shallow one once it has lasted; one whose price has climbed back to the pole's end leaves the list (stage pending, "a rule fails for now") until the price pulls back, and a long level one stays by its bars alone. The bar that breaks out has no pullback left, so the breakout is judged by the furthest the blade reached on the bars before it at which the correction could be shown (from its `wave.minBars`-th bar on: a dip on the first bars after the pole, which no bar showed, names nothing; ERRORS M1327): a correction that was long enough before names the continuation, one that never was does not. The limit is derived from the user's answers to the pullback galleries P1 to P4 (`labels/pullback.json`, the pictures on a pole of this reader with the reach the engine's own check states at each cut; `scripts/chart_pattern_limits.py`, `calibration.ts` `WAVE_PULLBACK_LIMITS`; Strict 0.472, Loose 0.47). What the figure gives: 36 of the 46 clear answers of P3 and P4, the galleries around the limit (no figure measured passes about 8 in 10, CP181). The chance, internal (CP180, CP183, the user: "itu d catat saja internally di mesin agar ketika peluang butuh dikeluarin, then its ready"): both readings, each by its own counts since CP205 (3): the box reading's table is `WAVE_CHANCE.box` (0.70 under 0.1, 0.51 at 0.2 to 0.3, 0.05 over 0.9 for stocks; to go on is there a close beyond the box's highest high; `verification/chart_patterns/box_outcomes.ts` writes the outcomes, `pullback_outcome_counts.py --box-train --box-test --write` keeps the counts with the box limits they were read with, and `scripts/chart_pattern_limits.py` refuses counts of other limits; stocks from 2025 onwards within 2.5 points, Binance 2025 to 2026 within 1.9); inside the pause the fingerprint states `price_below_pole_end` (the last close's depth under the pole's end, in pole heights) and `chance_goes_on` (how often a correction shown at that depth went on, a close beyond the pole's end, in the training sets; `config.wave.chance`, the stocks' table of `calibration.ts` `WAVE_CHANCE`: 0.82 under 0.1, 0.63 at 0.2 to 0.3, 0.06 over 0.9, counted again on 2026-12-25 on the engine of `1b183211` (the pause lives to 200 bars, so it ends "too long" far less often; the hand-over is as M1329 left it; the box's shortest span is the user's new answer to gallery C8; it was 0.77, 0.53, 0.04 on `74b3ef6e`; ERRORS M1326, M1329, M1331, M1332); stocks from 2025 onwards within 1.0 point of it, Binance 2025 to 2026 within 1.8). No rule reads it and no page shows it. The table is derived by `scripts/chart_pattern_limits.py` from the counts of `verification/chart_patterns/labels/pullback_outcomes.json` (counts per band only), which `pullback_outcome_counts.py` writes from `pullback_gallery.ts --engine --around --outcomes-out` (`--part test` for the check out of sample); the counts are of the corrections Strict shows, so when the answers move `wave.minReach` the script refuses to write until the outcomes are counted again. The hand-over between the two (CP175, ERRORS M1320, the user's HYPEUSDT 15m case: "1 dan 2 harusnya ter-detect"): a correction shorter than `box.minBoxBars` is main's reading's, marked `lowerTimeframe` from the first bar it is listed, before its breakout too (potentially a flag of a lower timeframe; CP205 (2), the user 2026-12-25: "Tanda Lower TF muncul sejak sebelum breakout"); from `box.minBoxBars` on it is the box reading's at every bar that reading shows it and main's reading's at every other bar (its check `box_reading_shows_it`), without the mark, so that one of the two shows a correction that lives, whatever its shape: a correction leaning against the pole or deeper than `box.maxBoxDepth` is no box, and until CP175 main's reading ended there ('correction long enough for a box') and nobody showed it. On one breakout bar the main timeframe's reading is reported first. Three rules keep the two readings one thing to the reader (ERRORS M1329, the user 2026-12-25: "Bangun perbaikannya"): while the box reading shows the pause, a close above the pole's end that has not passed the box's own line is no breakout, and main's reading is not ended by it (`Detector.holds`): it stays behind its check and has the pause back when the box refuses it, naming the breakout then (before, that close ended it and a pause the box later refused was nobody's); of the readings of one top the earliest breakout is the main timeframe's signal and a later one names it (`wave.same`; a short reading marked potentially of a lower timeframe stays beside the box, CP129; a continued box is its own); before a breakout the boxes of one whole move are one group, read from the earliest top that lives, also when the pole reader starts their poles apart (`group` by the whole move's start). With `wave.box.on` 0, main's reading alone, any length to `wave.maxBars` | close above the box's highest high (the pole's top or a later high inside the box); the line reported and drawn before the breakout is that level (ERRORS M1328: it was the pole's end until 2026-12-25); the engine also sends the box's low as a line (`box_low`, at the invalidation's price), which neither page draws (the user 2026-12-25: "Sembunyikan"; Pattern Scan draws only the kinds in `model.ts` `DRAWN_LINES`, ERRORS M1333); main's reading: close above the pole's end | level + 0.8 × pole | the box's low (the old reading: the correction's low) | `inside` names the patterns confirmed in the box **The box reading's own pole reader (CP185 to CP188, the user 2026-12-24: "khusus untuk continuation kita build separte engine to detect pole specific for continuation"; on in both profiles since "CP188: saya pilih A + simpan abu-abu"):** the whole move is no pole when a long move against it stands inside it (`poleCuts`: an episode from a close to the next close above it lasting at least `cutShare` of the pole's bars and `cutBars` bars, its closes falling at least `cutSize` of the pole's height; the pole then starts at the lowest low of the last such episode, read again on the shorter pole). The pole is the one from the last such start when it is at least `cutMinAtr` average ranges, else the whole move. It is the pole shown and the base of every rule of the box (checks, depth, length, slope, target). The whole move stays in the fingerprint of both readings, internal like the chance (the box reading's since CP188; main's reading since CP205 (3), the user 2026-12-25: "Catatan internal dilengkapi untuk semua pola continuation; tidak ada yang berubah di halaman": the start the box's reader finds for the same top when it lies before and beyond the pole's own start, else the pole itself; `pole_whole_bars`: its start is that many bars before the pole_end anchor; `pole_whole_price`; `pole_whole_height`): no rule reads it, no page shows it. **Derived one way:** `labels/pole_cut.json` gives `WAVE_POLE_CUT` (the floor from gallery T3 alone, then the form on the judged poles and the user's named cases); `labels/wave.json` is read with that pole and gives `WAVE_BOX_LIMITS`; no limit of the box enters the pole reader, and the script refuses labels read with another reader. Main's reading keeps `pole.ts`. |
| `continuation_down` | wave (`wave.ts`) | mirror of `continuation_up` | close below the box's lowest low | level − 0.8 × pole | the box's high | as `continuation_up` |
| `resistance_breakout` | sideways (`sideways.ts`; CP221, limits from galleries SE1 to SE8 and SM1 to SM8 and the boxes the user drew) | a level box whose lines stand at the highest and the lowest candle body (a wick may stand out, no body may before the breakout); a clear zigzag: the closes come to each side at least twice (`side_swings` 4, the chart's own timeframe), stay on one side at most about half the box (`one_side`), cross its middle often; each line touched at least twice; the price turns from line to line at least four times (`turns`, the chart's own timeframe, CP227; three times for a lower one's); both parts of the box reach both lines (`halves_apart`, CP227); the tops at the breakout line level with each other (`tops_step`, Strict as level as in the boxes the user drew, CP229) and those at the other line (`bottoms_step`, CP230); starts on one of its lines; three real swings in Strict (`real_swings`: the price came to the turn and left it, CP232), a second one reaching each line (`second_touch`) and at least five prices (`price_steps`, CP233); at least 32 bars in Strict (27 in Loose and for a lower timeframe's), at most 89 (80), which rules a profile or a lower timeframe's box does not ask is in the table under section 5, 105 for a channel complete on both lines (`channel_full`: two tops and two bottoms in a row on them); any height, but a "fat" box (at least half the range around it) holds two level tops and two level bottoms (`tops_bottoms_level`, CP228); not right under a spike (a peak over the box reached from under it and left again within a few bars, CP222; `minEntryBars` in the table under section 5). Found at the breakout, looking back; the longest level, well touched box is shown | close above the upper line | line + box height | the lower line | `lowerTimeframe` = a box small on the chart: its height against the range of its bars and the 60 before them, times its bars, under `lowerTfSize` (CP224: the higher the gap between the lines, the likelier the chart's own timeframe), judged by limits of its own (`sideways.low`) |
| `support_breakdown` | sideways (`sideways.ts`) | mirror of `resistance_breakout` | close below the lower line | line − box height | the upper line | as `resistance_breakout` |

**Taken out (CP217, the user 2026-12-25: "hapus base"):** the Base family (rally-base-rally, drop-base-drop, drop-base-rally,
rally-base-drop; `base.ts`). About four in five of the bases that go on broke out together with a Continuation, and the
ones that reverse were no better than the same trade on other stocks at the same bar (`verification/chart_patterns/
overlap_study.ts`). The code is in Git up to `1c7269ffb`; the studies that name it (`base_gallery.ts`, `base_length.py`,
`gallery3.ts`, `after_pole.ts`, `overlap_study.ts`) run on that commit's engine.

The page groups the 32 types into 16 shapes and 6 families (`apps/edge-bff/pattern_scan/src/model.ts` `FAMS`, `SHAPES`,
`GLYPH`); the Terminal names them in `terminal/src/calc/edgeIndicators.ts` `CP_NAME`.

## 5. Marks, profiles and what was measured

- **Marks** come from the user's eye on the shape, never from the outcome (the method the user approved): `textbook`
  (flags, pennants: the verifiers' strict standard; tight flags: a pause of 7 bars or more), `lowerTimeframe` (a sideways box small on the chart, height times length, `sideways.lowerTfSize`; a short continuation, CP129; a triple top or
  bottom that passes only by its second way, CP170, the user 2026-12-24: "yg baru terdetect triple top pake cara barusan result
  ini masuk ke lower TF ya"; set from the first bar the pattern is listed, the other marks at its breakout, CP205 (2); no such pattern on bars under one hour, CP214; the Pattern Scan page shows the tag "Lower TF" and says why from the row itself), `tidy` (CP144, the user 2026-12-23: a confirmed
  falling or rising wedge whose three distances in bars, A to C and C to E between its lows and B to D between its highs,
  are about as long: the longest at most `wedge.tidyMax` times the shortest, 1.88, the median of the wedges the user
  accepted; fingerprint `gap_ratio`; absent where no low stands before the first high; in the engine's output only, on no
  page yet). `volumeDriesUp` stays in the output as a
  neutral fact and is never shown as quality (CP49, after it failed the final test).
- **Profiles:** Strict (`FLAG_V0`) by default; Loose (`FLAG_V0_LOOSE`) on a Screen with Loose; the scheduled scans scan
  both (CP72 (b)).
- **The wedge's rules are one set, with eight limits that differ between the profiles** (`WEDGE_V1` and `WEDGE_V1_LOOSE` from `calibration.ts` `WEDGE_LIMITS`: `minHeightAtr`, `maxBars`, `minOpenWidth`, `minConverge`, `maxOneSide`, `containTol`, `minLastLeg`, `maxEmptyRun`; the others are equal; `consolidation.wedge`; the user 2026-12-19, CP195 "Go,
  toleransi 10%"): they come from the user's eye on six galleries of the daily training set (W1 to W5, V1: 155 pictures;
  `verification/chart_patterns/wedge_gallery.ts`, the labels against every fingerprint figure in `wedge_labels.py`, the
  accepted wedges the engine still reports in `wedge_retention.ts`). The distance between the points decided nearly every
  refusal (a last leg of 3 bars or fewer: 0 yes of 11; with the distance rules and the level breakout: 46 yes of 48
  falling, 19 of 24 rising); no figure of the lines' shape separated yes from the rest, so the wedge took the loose
  profile's three shape limits in both profiles until its limits were derived from the answers (CP109, `WEDGE_LIMITS`). After the gallery of what the build adds and removes (D1, Strict, 24 pictures; CP197, "Ok coba 20%") the last point
  may be 20% of the height short of the previous one (two accepted wedges were 12% and 17% short). The first build let the
  last low move the lines until the breakout and waited without a limit; the user refused its pictures (D1, U1: "ngaco",
  "Sampe sini latest good point" on W5 and V1), so the wedge is built as those galleries were: the rules pass at the bar
  the close leaves the wedge, the lines and the last low are fixed there, and the close beyond the last high or low comes
  within 60 bars (`wedge.maxWaitBars`); 91 of the 95 accepted pictures are confirmed at the same bar, every one of W4, W5
  and V1. The limits of size, length, how open the lines
  are and how the price fills them differ between the profiles (the user on CP196: "B"; the eight named above). Not measured against random entries yet, and the final-test
  period is spent: a claim of accuracy needs a new locked period.
- **The words of both places that show a pattern** (CP253, the user 2026-12-26, "Pakai saran Anda"): before its breakout a pattern's
  target reads "Target if broken" on Pattern Scan and in the Terminal (`cpDraw.ts` `cpTargetWord`), after it "Target"; the mark Lower TF
  with its reason stands on Pattern Scan and on the pattern's card in the Terminal (`shared/lower-tf.ts`). Loose is no superset of
  Strict for cups (2 to 5 of 100 Strict cups are missing there: its wider lip tolerance takes a nearer left lip): kept, by the user.
- **The sideways channel's limits by profile** (`calibration.ts` `SIDEWAYS_LIMITS`, and `SIDEWAYS_LOW_LIMITS` for a box marked
  Lower TF, one set for both profiles but where two values stand; written by `scripts/chart_pattern_limits.py` from the answers;
  `scripts/tests/test_chart_patterns_doc.py` holds this table to them). "Not asked" is a limit no box can fail:

  | Rule (limit) | Strict | Loose | Lower TF |
  |---|---|---|---|
  | fewest bars (`minBars`) | 32 | 27 | 27 |
  | most bars (`maxBars`) | 89 | 89 | 80 |
  | bars from under the box over a spike and back, fewest (`minEntryBars`) | 7 | 6 | 6 |
  | step between two tops at the breakout line, share of the height (`maxStep`) | 0.137 | 0.384 | not asked |
  | the same at the far line (`maxFar`) | 0.218 | 0.22 | not asked |
  | real swings (`minReal`) | 3 | not asked | not asked |
  | a second swing's distance from each line (`maxSecond`) | 0.137 | not asked | not asked |
  | different prices of its bodies (`minPrices`) | 5 | not asked | not asked |

- **What was measured** (`verification/chart_patterns/reports/final_test.md`, read once on 2026-12-17 on 2025-01-01 to
  2026-12-14): support breakdown, rectangle down, all patterns together and the bearish patterns together stood above
  random entries that carry the market's drift; cup and handle and inverse head and shoulders below; the volume mark
  failed. That period has been read: it is training data now, and a new claim needs a new locked period.

## 6. How the current patterns were built: the workflow for a new one

A new pattern takes the same road the 36 of the first build took (EXEC-CHART-PATTERNS steps 1.1-1.12, the rounds and galleries of
2026-12-14 to 2026-12-17). The user decides at the marked steps (Questions to the user, AGENTS.md); nothing reaches a page
before step 9.

1. **Research the standard first** (the user 2026-12-15: "Untuk setiap pattern yg mau di tes, harus di jalankan research
   dulu agar tahu standard industry pattern tsb dikatakan valid gimana"). Write its section in
   `verification/chart_patterns/reports/pattern_standards.md` with the sources (read directly, secondary, or memory to
   check) and the rules the engine will use; mark every number without a traceable source.
2. **Plan and ask.** An EXEC.md entry: the type names (an up and a down type), the family (an existing file, or a new one),
   its points, breakout, target, invalidation and marks; the user's decisions as numbered questions with context.
3. **Write the detector.** A new family is one file with a `Detector` (`core.ts`: `propose`, `lines`, `levels`, `checks`,
   `fingerprint`, optional `marks`, `group`, `order`) written for the side that breaks up; the core mirrors it, times it and
   freezes its levels. Add its types to `types.ts` `PATTERN_TYPES`, its thresholds to both profiles in `config.ts` (with
   their validation), and the family to `engine.ts` `DETECTORS` and the profiles' `families`. A threshold the profile holds
   is never written into a caller.
4. **Test it** (`apps/edge-bff/chartpatterns/tests`, `npm test`): synthetic series that must and must not match, the mirror
   (the down type from the mirrored bars), the stages, and the causality probe on real bars
   (`verification/chart_patterns/replay.ts --profile v0 --probe 60`). CI: `.github/workflows/backtest-lookahead.yml` job
   `chartpatterns` (the look-ahead gate; a test is never skipped to pass it). When a limit or the engine's types change,
   run what reads the engine outside its folder too (ERRORS M1312, M1313): the pattern-worker's tests, the Terminal's
   `tests/calc/chart_patterns*.test.ts` and `tests/data/type_choice.test.ts`, the Pattern Scan page's tests, and the type
   check the Terminal's and the page's builds start with (`npx tsc --noEmit` in `apps/edge-bff/terminal` and
   `apps/edge-bff/pattern_scan`): Node's tests strip the types unchecked. Their made-up fixtures read the profile's
   limits; when the engine no longer shows one of the Terminal's 32 drawing instances, find another with
   `verification/pattern_scan/find_cp_instance.ts` and list the old one in `cp_instances.ts` `MOCKUP_GONE`.
5. **Replay on real bars, training set only.** `snapshot.py` (read-only, through pgweb; the datasets `idx_1d_300`,
   `idx_4h_200`, `idx_4h_300`, `idx_1h_300`), then `replay.ts --profile loose` and `--profile v0`. Outputs stay in `out/` and `data/`
   (ignored by Git: market data never goes into Git).
6. **Look with the user.** Pictures cut at the breakout (`render.ts`, `sample.ts`, `gallery.ts`, `gallery3.ts`;
   `wedge_gallery.ts` for the falling wedge, with each picture's fingerprint kept in the key file, not in the page (the user 2026-12-19)): two to
   three verifier sub-agents judge blind to the engine's scores, the jury is code (`judge.ts`, `judge2.py`), and the user
   answers a gallery (Y / N / R, one line, e.g. `R1b v029=Y/Y …`). Thresholds move only from these answers, on the training
   set, and each move is recorded with the answers it came from.
   Every "Bukan" button of a double's or triple's page (P points, L neckline, O another pattern, N no pattern) is a
   refusal, and an answer letter no set of the script holds stops the derivation (`known`, ERRORS M1315).
   An unsure answer (R) of a double or triple counts for neither side in Loose and against the picture in Strict
   (CP159), and Strict follows the majority where the answers are mixed (CP164, the user 2026-12-24: "Aturan
   mayoritas"): a limit of Strict moves in to an accepted picture when that takes out at least three more pictures
   answered unsure or refused than accepted ones, counted over what Strict shows at that moment. The moves that lose no
   accepted picture come first, so what lies beyond every accepted picture never pays for a cut among them; then the
   move with the largest margin; the count is taken again after each move. The user's screenshot cases always pass.
   Loose keeps every accepted picture its own split keeps (`scripts/chart_pattern_limits.py` `UNSURE`, `SUPPORT`). The
   wedge's and the continuation box's limits do not read unsure answers; the continuation's blade limit (`wave.minReach`)
   does, as the doubles and triples do (CP177, the agent's choice, asked in CP205). Loose does not keep every accepted
   picture: at 2026-12-25 it keeps 111 of 115 box pictures and refuses 7 accepted doubles or triples (re-check rc1 B1-9,
   B3-7).
   When a new figure meets older answers that stand against today's (ERRORS M1310, M1314), those pictures are shown
   again instead of letting the derivation slip between them: `indicator_gallery.ts --again <gallery:picture,...>` draws
   an answered picture as the engine reads it today (a double or triple with the limits of `reversal_open.ts` opened, so
   a picture refused today is still drawn), its key names the earlier picture (`again`), and `reversal_labels.ts` takes
   the newer answer in place of the older one (gallery R10, CP161).
   A length or proportion the user points at (a sketch, a mark on a screenshot) becomes a figure of the engine first: a
   check with its own limit in the profile and a fingerprint figure, the limit opened in the labels builder, its row in
   the limits script (`LIMITS` and the open value in `BASE`); the script then sets it from the answers like every other
   (the lengths of gallery R8's sketch, CP159). Measure a new figure on every picture already answered before keeping it.
   **Then test the indicators** (the plan of 2026-12-14, "Sidik jari"; ERRORS M1305: three families were refined without
   it), after every new answer set, whether or not the geometry is still moving:
   - the family's labels builder with `--indicators` writes every indicator of each answered picture
     (`verification/chart_patterns/indicator_figures.ts`: the Terminal's formulas and the candles, on the bars up to the
     one the user saw, seen from the breakout side, no price unit); `reversal_labels.ts` and `wedge_answer_labels.ts` do,
     a new family's builder calls the same function;
   - `indicator_study.py` compares accepted with refused (and with unsure) pictures of the same gallery, against shuffled
     answers and against the best of ALL the indicators in each shuffle (`p_all`: with 260 figures and a few dozen answers
     one of them always looks good), and prices each as a rule (wrong pictures refused less accepted ones lost);
   - an indicator becomes a rule or a mark only when it separates there AND holds on the final test set, with the figure,
     the direction and the test fixed before the answers (`indicator_gallery.ts`, which does not tell the user which
     pictures are which). A gallery of the final test set never sets a limit. The rest stay in the fingerprint. A
     figure found on the answers is first shown on fresh pictures of the training set, the engine's triples in three
     equal parts by it (`--thirds <figure>`: a fingerprint figure, or `ema20_e`, the close at the last top or bottom
     against its 20-bar average in ATR; gallery R11, CP162), its claim written in EXEC.md before the answers.
   - a gallery of pictures a judge other than the engine's limits chose (`indicator_gallery.ts --picks <list>`: the
     agent's own eye, gallery R12; figures alone, `--by rule`, gallery R13; CP166) answers whether that judge sees what the
     user sees. Before its answers enter the labels the derivation is run dry (`reversal_labels.ts`, then
     `chart_pattern_limits.py` without `--write`) and every limit that moves is read: such pictures carry their size and
     spacing into the limits and leave behind the condition they were chosen by, and they come without refusals beside
     them (ERRORS M1316: R12 alone would have moved `minSeparation` 12 to 4 and the least height 3.032 to 1.645 ATR for
     all four types). Such answers never enter the first derivation: the gallery's key says who chose its pictures
     (`chosen_by`: `eye`, `rule`), `reversal_labels.ts` writes it on each item as `via`, and the script derives the
     profiles' limits from the items without `via` and fails on a `via` it does not know. What those answers may set is
     a second way to pass for their own type (the triple's, CP167: `triple_second`, the pattern table), derived from
     every answered picture the first limits refuse, whatever way it came, by the same rules. A picture the engine
     itself shows by a second way is drawn with `indicator_gallery.ts --second`, marked `way: 2` in its key and `via`
     `second` in the labels, so its answer moves the second set only. A type gets a second way only when the user asks
     for one; while there is none, the answer line stays in `labels/reversal_answers.txt` as a comment (`# HELD`),
     with the reason and the register row that releases it.
   - a reading that is to be shown BEFORE its breakout (the continuation as a pullback to buy, CP173, CP174) is looked at
     in pictures cut inside the pause, not at the breakout: `pullback_gallery.ts` takes the engine's poles (both readers:
     the flags' `scanPoles` and the continuation box's, read with the box's rules opened; the reader stays in the key),
     walks the bars after the pole's end while the pause lives (no close beyond the pole's end, no low at its start) and
     draws one bar of it a picture with the two figures the user named: A, the pause's length in bars and against the
     pole's bars, and X, its depth as a share of the pole. The sample is spread evenly over A and X so that the answers
     can place a limit anywhere; that grid is the sample's design and never a limit of the engine. It reads the
     datasets `idx_1h_300`, `idx_4h_300` and `idx_1d_300`, each cut at its manifest's `test_from` (2025-01-01 for all
     three: the hourly sets are pulled with the same split as the daily one, so that no picture comes from the locked
     final-test period). With `--engine --listed` (gallery P5, CP184: the user asked what the engine of the branch
     detects) nothing is spread at all: the pictures are a random draw of what the engine lists as a Continuation,
     both readings, in proportion to how many bars each is listed (what a page shows at a random moment), 12 a class
     of market; it is the gallery that shows defects no targeted gallery looks for. With `--poles` added (gallery T1, CP185) the question is the pole alone: the listed continuations' poles, each once, spread over the pole's bars and how straight its closes run (their R2 on time), for the continuation's own pole reader. `--cm <x>` (gallery T2, CP186) spreads the poles instead around x of the largest move of the closes against the pole inside it, in average true ranges at the pole's start: the figure the answers of P5 and T1 point at for a zigzag. That figure failed on T2 (CP186). `pole_cut_gallery.ts` (gallery T3, CP187) shows, on the poles the user has judged, the old pole and one re-read by a candidate rule (the pole starts after the last long move against it), for the user to say which is right. With `--table "<the answers of T3>"` it writes `labels/pole_cut.json` (the judged poles of the box reader read by the engine's own `boxPole` under every form of the rule, and T3's answers; figures only), from which `scripts/chart_pattern_limits.py` derives `WAVE_POLE_CUT`. When the answers to T3 or the judged poles change: `pole_cut_gallery.ts --table`, `chart_pattern_limits.py --write --first` (the box labels still wait to be read with the new reader, so the plain `--write` refuses; `--first` writes the file marked PENDING with the new reader in it, and `--check` refuses that file), `wave_answer_labels.ts` (it reads each picture as drawn, the cut off, then on the same top with the cut on, and adds T3's accepted pictures), `chart_pattern_limits.py --write` again. The same two steps when pullback answers move the blade limit (`wave.minReach`): `--write --first`, then the outcomes again (`pullback_gallery.ts --engine --around --outcomes-out` on each set, `pullback_outcome_counts.py --write`), then `--write` (ERRORS M1332: before 2026-12-25 the refusal came before the write and the tools read the old values). `pullback_gallery.ts --engine --listed --kinds <cut>,<whole>,<main>` (gallery P6, CP189) draws what the engine lists by kind: the box reading on a cut pole (the whole move thin and grey beside it), the box reading on the whole move, main's reading. `--listed --redraw <tag,...>` (gallery Q1, CP204 (4)) draws the box pictures of galleries already judged again with the engine's own breakout line, only those whose line differs; its answers judge the drawing and set nothing (`set` redraw). `--listed --quads <blade over pole>,<depth>,<per cell>` (gallery T4, CP190) draws only cut poles, both poles clearly, spread over a long or short blade and a deep or shallow pullback against the red pole, and asks which pole is right. The final test period is read for two things only: the outcomes' counts (`--part test --outcomes-out`; the crypto table's check on 2025 and 2026, `labels/pullback_outcomes_crypto_2025.json`, CP191) and the final-test gallery of what the engine lists (`--part test --listed --kinds ... --tag F<n>`; gallery F2, CP191): its key and its entry in `labels/pullback.json` say set test, and `chart_pattern_limits.py` never reads its answers and stops when a tag F<n> and its set disagree. With `--engine` (gallery P2, CP176) the pictures are not a grid over poles but what the ENGINE
     itself shows inside a pause: every bar at which its events say main's reading of the continuation is shown
     (forming or awaiting), spread over the class (stocks, crypto), four lengths whose edges are the engine's own (the
     first bar it shows a correction, the first bar the engine before CP175 had dropped it, the last bar it shows one,
     and the middle of each span) and three depths; each picked picture is checked against the engine read on the bars
     up to its cut alone (the reading is listed as shown there), and `--old <checkout>` writes in the key whether the
     engine of that checkout showed it. The sets are read one a process (`--states-out`) and drawn together
     (`--states-in`).
   - crypto pictures and cases (the user 2026-12-24: the continuation is tuned on crypto too, "Kalau kripto boleh pakai
     30 menit dan 15 menjt juga. Pilih yg binance listed") are read with `binance_klines.py`: closed candles of Binance
     spot pairs from Binance's public market data (no key), keys UTC, written as a dataset of the same shape
     (`datasets/<name>/`, outside Git). Named pairs (`--symbols`, a user's screenshot case such as `hype_15m`) or the
     universe (`--top 40`: the USDT pairs Binance lists now with the largest average daily turnover over the 250 daily
     candles before the final-test split, pegged pairs left out; `--like <dataset>` gives another timeframe the same
     pairs): `binance_4h_40` (from 2021), `binance_1h_40` (from 2023), `binance_30m_40` (from 2023-07) and
     `binance_15m_40` (from 2024), all up to 2025-01-01, the split of the stock sets. It is a verification source: the
     product's crypto candles are `asset_price` in Postgres-Assets (TradingView), which a session cannot reach; pairs
     Binance no longer lists are not in the universe (the manifest's `not_covered`).
7. **Measure.** `measure_all.py` and `measure_matched.py --mode market` (random entries with the market's drift, same
   target and invalidation), per timeframe and per period. A mark is kept only if the user's eye defines it; it is never
   tuned on the outcome. Claims for a final test are written in `final_test_claims.json` before it is read, and a locked
   period is read once (`--final-test`, `final_claims.py`).
8. **What depends on the engine.** Nothing is raised by hand: the engine's identity is derived from its files (section 2,
   CP71 A), so the change itself makes every stored scan stale; they are scanned again at the first Screen after the deploy
   or the next scheduled scan (CP60 B, CP212). Run `node --experimental-strip-types scripts/build_chart_patterns_identity.mjs`
   in the same commit: it writes `apps/edge-bff/catalog/chart_patterns.json`, by which edge-bff knows the engine of its
   build (also after a change of `terminal/src/calc/indicators.ts`, `shared/candle-pack.ts` or the pattern-worker's `patterns.ts`). A new file of the folder is covered without a list; a new module the
   engine imports from outside the folder is followed too, and must be in the pattern-worker's image
   (`node scripts/check_image_imports.mjs apps/pattern-worker/Dockerfile`; `apps/pattern-worker/tests/version-sources.test.ts`).
   A change of the worker's row rules (`apps/pattern-worker/src/patterns.ts`) changes it too (`ROW_RULES_FILE` of
   `version.ts`). Re-record the Backtest
   tripwire with the user's decision (`scripts/screener/check_backtest_untouched.mjs`, records in the order release,
   screener, core, worker); the workers' version tests (`apps/backtest-worker/tests/version.test.ts`,
   `apps/screener-worker/tests/version-sources.test.ts`) must still cover every module.
9. **Show it.** The page: `pattern_scan/src/model.ts` (`SHAPES` with the shape, its family, its up and down types and
   names; `GLYPH`, a 16 px line icon in the design system's style), the heatmap and filters follow from it; its pole start
   is draggable only if it opens with a pole (`pole_start`), and its own target moves by `POLE_TARGET_FACTOR` (the profiles'
   `poleTargetK`). The Terminal: `CP_NAME` in `terminal/src/calc/edgeIndicators.ts`, and the up and down types as a row of their
   family in I68's Patterns list with their names (`terminal/src/data/indRegistry.json` I68 `hidden_types`: `groups`,
   `names`; `terminal/tests/data/type_choice.test.ts` fails when the list and the engine's types differ). Alerts:
   only if I68's outputs change (`shared/alert-output-kinds.json`). Then this file's section 4 row, `CONTRACT.md` if a field
   changes, and the page's look check.
10. **Records and release.** EXEC.md progress with the user's words; a defect found on the way goes to
    `ERRORS_AND_SOLUTIONS.md` (and `docs/known-slop/` when a checker or the user found it); a feature tested by its author
    only enters `verification/records/recheck_ledger.json` as `to_check` in the same commit (`RECHECK.md` rewritten). A new
    type reaches the live site only with the page's release (lab → released, `LIVE_PROMOTION.md`,
    `INDICATOR_BETA_TO_LIVE.md`), on the user's request.

## 7. Changing an existing pattern

The handoff for a refinement the user asks for is `verification/chart_patterns/REFINE_HANDOFF.md` (the user 2026-12-19:
what to read, which data to download and what to do with it, the rounds with the user and the gallery's format, with the
example `verification/chart_patterns/handoff/gallery_example_N1.html`). The same steps from 3 on: change the detector or the profile, test (synthetic and causality), replay the training set and
compare the counts **and the milliseconds a scan** before and after (`verification/chart_patterns/engine_compare.ts`, the engine
before against this one; ERRORS M1339), show the changed pictures to the user when the change moves what is found, then
step 8. The final-test period of 2026-12-17 cannot prove a change any more.

**Checkpoint of the wedge fine-tune (the user 2026-12-23, on gallery I6: "ini adalah checkpoint kita, kalau fallback, kita
akan fallback ke mesin yang digunakan tuk generate ini"; EXEC CP150).** The engine that drew gallery I6 is the tree
`apps/edge-bff/chartpatterns/src` of commit `a13e348` (the same tree at `8b6bea2`; the gallery was drawn between the two;
`7f70577` holds the same code and limit values with I6's answers counted). A fall back, on the user's word only, restores
from that commit the engine's `src/`, the derivation (`scripts/chart_pattern_limits.py`), the labels script
(`verification/chart_patterns/wedge_answer_labels.ts`) and `labels/wedge.json` (calibration.ts is generated from them);
the answers gathered since stay in `labels/wedge_answers.txt`. **The engine was returned to it on 2026-12-23** (the user:
"kembalikan saja mesin ke checkpoint yang tadi saya remark deh", EXEC CP153): the height limit of a wedge on a level floor (ERRORS M1310) is out, and the
answers of galleries I6 to I9 are kept but set no limit, the labels script reading the claims up to I5 as at the checkpoint.

## 8. Files

| What | Where |
|---|---|
| Engine | `apps/edge-bff/chartpatterns/src` (`README.md` lists every file) |
| Engine tests | `apps/edge-bff/chartpatterns/tests` |
| Standards | `verification/chart_patterns/reports/pattern_standards.md` |
| Studies, galleries, replays | `verification/chart_patterns/` (`README.md`), outputs in `out/`, `data/` (ignored) |
| Final test | `verification/chart_patterns/reports/final_test.md`, `final_test_claims.json` |
| Worker | `apps/pattern-worker` (`README.md`) |
| edge-bff | `apps/edge-bff/app/pattern_scan.py`, migrations `20261217_020`, `20261217_021` |
| Contract | `verification/pattern_scan/CONTRACT.md` |
| Page | `apps/edge-bff/pattern_scan` (agreed design `verification/pattern_scan/mockup_v9.html`, its layout `mockup_layout_v3.html` since 2026-12-26) |
| Terminal I68 | `apps/edge-bff/terminal/src/calc/edgeIndicators.ts` (`F.chart_patterns`, `DRAWINGS.chart_patterns`, `CP_FAMILIES`), painted by `terminal/src/app/cpDraw.ts` (CP82; the axis rule `cpAxis`, CP84 (1)); the pointer, the selection, Hide and the hidden list in `terminal/src/app/cpHide.ts` (CP85), wired by `DrawingPrim` in `terminal/src/app/indicators.ts`; its settings in `terminal/src/data/indRegistry.json` (I68), drawn by `terminal/src/app/indicators.ts` (`typesField`, `segField`) with `terminal/src/data/typeChoice.ts`; checks `verification/terminal_api/terminal_look/i68_settings_check.mjs`, `i68_hide_check.mjs` |
| A refinement's handoff | `verification/chart_patterns/REFINE_HANDOFF.md`, the gallery example `verification/chart_patterns/handoff/gallery_example_N1.html` |
| This guide's check | `scripts/tests/test_chart_patterns_doc.py` |
