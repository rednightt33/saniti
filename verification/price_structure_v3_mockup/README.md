# Mock-up: EDGE Price Structure V3

The user 2027-01-01: "Which nama indikatornya adalah price structure V3. Dasarnya adalah H price structure V2 yang membedakan adalah ... kita akan meremark yang namanya retest, support, dan resistant dengan lebih rapi lagi dan lebih cantik. Kamu bisa pakai
komponen yang ada di breakout V2 ... tapi yang membedakan adalah dia mengambil komponen broker summary, sehingga tidak bisa diturunkan ke time frame yang lebih rendah ... Jika sudah jelas, langsung kasih mockup saja" (EXEC UD1160).

- `terminal.patch`: on `48b62210a`, the Terminal's own build with the indicator drawn (`src/app/structureMarks.ts`); `entry.json`: its entry for `indRegistry.json` (I69 there; the id is given at the build). Nothing of it stands in `apps/`.
- **The swings and the breaks are V2's**, number for number (`structureV2`, the same settings); held or failed and the retest are Breakout Quality's rules (`lab/deriv/breakout.ts` with V2's levels), without its supports: the prices alone, so every timeframe, a share, a coin
  or an index.
- **Drawn:** a dot and HH, HL, LH or LL in place of V2's boxes, `?` while a swing is not confirmed; a thin grey line from swing to swing; a triangle at a breakout; the broken level, coloured with a tick where it held, grey with a cross where the price came back inside or
  lost the retest; a ring and its word at the retest, clear of the candles; the next resistance and support dotted, with a chip at the right edge. The title tells the structure, and "broken" where the price has closed beyond the level since.
- **For the build:** the words keep off the legend by reading its boxes from the page (here at every paint: to be kept between two layouts); a phone hides two swings under its legend, as V2 does; the Breakout's own lines begin at the nearest candle of that price and not at
  the swing (BBRI, 15 minutes), which V3 puts right.
- Pictures: ANTM daily and BBRI 15 minutes on real prices; the coin's candles are the test bench's own, made up.
- **Since UD1165 (2027-01-01: "opsi A dengan keterangan held dan failed", "either held or failed")** the ticks, the crosses and the words "Retest ✓" / "Retest ✕" of this mock-up are one word at each broken level, Held or Failed, with a ring at a retest and a dot without one: the patch here is the look before it.
