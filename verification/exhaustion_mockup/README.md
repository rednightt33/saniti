# The mock-up of Exhaustion (EXEC-EXHAUSTION, UD1090, 2026-12-30)

Drawn by the Terminal's own code from real rows of HYPE (1h) and BBRI (days); the pictures hold market data and stay out of Git. A mock-up's code: the build writes the formula in the Terminal's own modules.

- `proto.py`, `proto2.py`, `make.py`: the signs and the score. `data.py`: both instruments, the stock with four choices of its broker filters, written as `exh.json`. They read files of a session's scratch folder.
- `terminal.patch`, `registry_entries.json`: what the scratch copy of the Terminal had more (`exhMock.ts`, two entries). `exh_shot.mjs` in the patch takes the pictures, `sheet.mjs` puts them on three sheets.
- The one HTML file for coins: `exhMock.ts` counts the signs in the page; `web.py` writes the rows, `pack.mjs` packs the file, `qa.mjs` and `qa2.mjs` try it without a network, `cross.mjs` compares its count with `data.py`'s. `sheet.mjs` and `exh_shot.mjs` belong to the first pictures, which had the stock too.
- `shares/`: the mock-up for a share (2026-12-31): `exhStock.ts.txt`, `registry_entry.json` and `terminal.patch` go into a scratch copy of the Terminal; `pack.mjs` packs the file, `qa.mjs` and `qa2.mjs` use it as a person would, `cross.mjs` ran its formula. Of the built one (FL901, `lab/shares`): `rows.py` reads a share's real rows, `page.mjs` runs the Terminal's formula on them, `count.py` counts the same rules apart (2026-12-31: BBRI, BBCA, GOTO, BLTZ, FISH, 24,440 comparisons, 0 differ), `speed.mjs` times it.
- `marks/`: ten ways to mark Exhaustion on the price, drawn on the same candles (UD1096).
