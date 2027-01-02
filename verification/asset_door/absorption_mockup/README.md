# Absorption as a percentage: the mock-up (EXEC UD1184, 2027-01-02)

**Version 2 ("B dan C digabung") is the one that stands**: one view more, Flow and %. A copy of the Terminal's own source with it in the coins' Absorption (DV16): `terminal.patch` (the formula, the look, `barWords.ts`: figures on bars), `registry_entry.json` (its entry); version 1, two views apart, is in the files that end in `_v1`. Drawn on HYPE 1h and BTC 4h of 10 June to 26 December 2026; nothing of it
runs anywhere. The pictures are market data and stay out of Git (version 1 sent to the user as `absorption_persen_v1`).

- **Where it comes from:** a message of the AI Trader session, 2027-01-02: 100 x (1 - y / e), y the candle's move, e the move the price usually makes for such a flow (`absorbed` in `formulas.ts`), not cut to 0 to 100, with the flow's place among the 300 before it. Its
  measurements are that session's and were not made again here; its own reserve: one pattern out of more than a hundred on the same data, weak in 2026. So: a figure to read, no signal, and no words that a high percentage turns the price.
- **Seen on real candles, and why quiet ones are not judged:** of the candles with a flow under the middle the percentage runs from -1,515 to +1,694 (BTC 1h, 5th and 95th), of the largest tenth from -137 to +100. The setting "Judge flows above percentile" opens at 80.
- **Version 2, Flow and %:** the bar is all of the flow (sold up, bought down, as today), the absorbed part in colour, the rest grey. On the large flows a figure: % what was absorbed (above 100: the price went the other way), × how many times its usual the price moved, grey about 0 %. Green: buyers stronger,
  red: sellers stronger. Two figures never lie on one another, the larger flow's stays; on candles closer than 5 px only the very large flows have one.
- **Views of version 1:** Absorbed (as it is today, the one it opens with), Whole flow (all of the flow in grey, the absorbed part in colour), Percent (up: absorbed; down: the price went further than usual; 100 %: all of it; drawn from -100 to 200, a dot where a figure is beyond).
  Green: buyers stronger, red: sellers stronger; pale: a flow that is large, not very large.
- **Checked:** two candles counted apart give the same (HYPE 25 December 13:00: 73 %, BTC 23 November 12:00: -1 %).
- **Open for the build:** the dark theme's grey, on a phone the % before the amount in the title, a line form, the shares' Absorption (FL903), alerts on the percentage, the indicator board and the AI traders' list, the tests.
